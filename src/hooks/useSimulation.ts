import { useCallback, useEffect, useRef, useState } from 'react';
import { setEnzymeActivity, stepSimulation } from '../engine';
import type { EnzymeRole, SimulationState } from '../engine';

const SAMPLE_INTERVAL_SEC = 0.4;
const PUBLISH_INTERVAL_MS = 30;

export interface SimulationController {
  state: SimulationState;
  playing: boolean;
  speed: number;
  /** تعداد نمونه‌های ثبت‌شده در نوار زمان */
  historyLength: number;
  /** اگر کاربر به گذشته برگشته باشد، ایندکس نمونهٔ جاری؛ در حالت زنده null */
  historyIndex: number | null;
  play: () => void;
  pause: () => void;
  togglePlay: () => void;
  setSpeed: (speed: number) => void;
  load: (next: SimulationState, options?: { autoPlay?: boolean }) => void;
  seek: (index: number) => void;
  toggleEnzyme: (role: EnzymeRole) => void;
  setEnzymeActive: (role: EnzymeRole, active: boolean) => void;
}

type Overrides = Partial<Record<EnzymeRole, number>>;

function deriveOverrides(state: SimulationState): Overrides {
  const overrides: Overrides = {};
  for (const [role, value] of Object.entries(state.enzymeActivity)) {
    if (value < 0.05) overrides[role as EnzymeRole] = 0;
  }
  return overrides;
}

function applyOverrides(state: SimulationState, overrides: Overrides): SimulationState {
  const entries = Object.entries(overrides) as Array<[EnzymeRole, number]>;
  if (entries.length === 0) return state;
  const activity = { ...state.enzymeActivity };
  for (const [role, value] of entries) activity[role] = value;
  return { ...state, enzymeActivity: activity };
}

/**
 * حلقهٔ اجرای شبیه‌سازی با requestAnimationFrame، کنترل سرعت،
 * نوار زمان (نمونه‌برداری دوره‌ای) و مهار/فعال‌سازی آنزیم‌ها.
 */
export function useSimulation(createInitial: () => SimulationState): SimulationController {
  const [state, setState] = useState<SimulationState>(createInitial);
  const stateRef = useRef(state);
  const [playing, setPlaying] = useState(false);
  const playingRef = useRef(false);
  const [speed, setSpeedState] = useState(1);
  const speedRef = useRef(1);
  const historyRef = useRef<SimulationState[]>([state]);
  const lastSampleRef = useRef(state.elapsedSec);
  const [historyLength, setHistoryLength] = useState(1);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const historyIndexRef = useRef<number | null>(null);
  const overridesRef = useRef<Overrides>({});

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastPublish = 0;
    let sampleDirty = false;
    let pendingPublish = false;

    const frame = (now: number) => {
      const realDt = Math.min(0.08, Math.max(0, (now - last) / 1000));
      last = now;
      let dirty = false;

      if (playingRef.current) {
        const current = stateRef.current;
        if (current.phase === 'complete') {
          playingRef.current = false;
          setPlaying(false);
          dirty = true;
        } else {
          const dt = Math.min(0.25, realDt * speedRef.current);
          if (dt > 0) {
            const next = stepSimulation(current, dt);
            stateRef.current = next;
            dirty = true;
            const phaseChanged = next.phase !== current.phase;
            if (
              next.elapsedSec - lastSampleRef.current >= SAMPLE_INTERVAL_SEC ||
              phaseChanged
            ) {
              historyRef.current.push(next);
              lastSampleRef.current = next.elapsedSec;
              sampleDirty = true;
            }
            if (next.phase === 'complete') {
              playingRef.current = false;
              setPlaying(false);
            }
          }
        }
      }

      // اگر گام آخر (مثلاً رسیدن به فاز complete) در فاصلهٔ کمتر از ۳۰ میلی‌ثانیه از انتشار قبلی
      // رخ داده باشد، باید در فریم‌های بعدی هم منتشر شود؛ وگرنه وضعیت نهایی گم می‌شود.
      if (dirty) pendingPublish = true;
      if (pendingPublish && now - lastPublish >= PUBLISH_INTERVAL_MS) {
        pendingPublish = false;
        lastPublish = now;
        setState(stateRef.current);
        if (sampleDirty) {
          sampleDirty = false;
          setHistoryLength(historyRef.current.length);
        }
      }
      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const pause = useCallback(() => {
    playingRef.current = false;
    setPlaying(false);
  }, []);

  const play = useCallback(() => {
    if (stateRef.current.phase === 'complete') return;
    if (historyIndexRef.current !== null) {
      historyRef.current = historyRef.current.slice(0, historyIndexRef.current + 1);
      lastSampleRef.current = stateRef.current.elapsedSec;
      historyIndexRef.current = null;
      setHistoryIndex(null);
      setHistoryLength(historyRef.current.length);
    }
    playingRef.current = true;
    setPlaying(true);
  }, []);

  const togglePlay = useCallback(() => {
    if (playingRef.current) pause();
    else play();
  }, [pause, play]);

  const setSpeed = useCallback((value: number) => {
    speedRef.current = value;
    setSpeedState(value);
  }, []);

  const load = useCallback((next: SimulationState, options?: { autoPlay?: boolean }) => {
    overridesRef.current = deriveOverrides(next);
    stateRef.current = next;
    historyRef.current = [next];
    lastSampleRef.current = next.elapsedSec;
    historyIndexRef.current = null;
    setHistoryIndex(null);
    setHistoryLength(1);
    setState(next);
    const shouldPlay = Boolean(options?.autoPlay) && next.phase !== 'complete';
    playingRef.current = shouldPlay;
    setPlaying(shouldPlay);
  }, []);

  const seek = useCallback((index: number) => {
    const sample = historyRef.current[index];
    if (!sample) return;
    const next = applyOverrides(sample, overridesRef.current);
    playingRef.current = false;
    setPlaying(false);
    stateRef.current = next;
    setState(next);
    historyIndexRef.current = index;
    setHistoryIndex(index);
  }, []);

  const setEnzymeActive = useCallback((role: EnzymeRole, active: boolean) => {
    const value = active ? 1 : 0;
    overridesRef.current = { ...overridesRef.current, [role]: value };
    const next = setEnzymeActivity(stateRef.current, role, value);
    stateRef.current = next;
    setState(next);
  }, []);

  const toggleEnzyme = useCallback(
    (role: EnzymeRole) => {
      const currentlyActive = stateRef.current.enzymeActivity[role] >= 0.05;
      setEnzymeActive(role, !currentlyActive);
    },
    [setEnzymeActive],
  );

  return {
    state,
    playing,
    speed,
    historyLength,
    historyIndex,
    play,
    pause,
    togglePlay,
    setSpeed,
    load,
    seek,
    toggleEnzyme,
    setEnzymeActive,
  };
}
