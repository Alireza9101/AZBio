import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  activeLimitingEnzymes,
  getProfile,
  getReplicationProgress,
} from '../engine';
import type { SimulationEvent, SimulationState } from '../engine';
import type { SimulationController } from '../hooks/useSimulation';
import { fa, faPercent } from '../lib/format';
import { ENZYME_ROLE_LABELS, PHASE_LABELS } from '../lib/labels';
import { ForkCanvas } from './ForkCanvas';

interface SimulationViewProps {
  controller: SimulationController;
  /** عنوان کوچک بالای کارت که صحنه را توصیف می‌کند */
  sceneLabel: string;
  resetLabel: string;
  onReset: () => void;
  extraActions?: ReactNode;
}

const SPEED_OPTIONS = [0.5, 1, 2, 4] as const;

/**
 * کارت اصلی نمای دوبعدی چنگال: Canvas، نوار پیشرفت، کنترل‌های پخش،
 * نوار زمان (بازپخش قطعی) و گزارش رویدادهای مولکولی.
 */
export function SimulationView({
  controller,
  sceneLabel,
  resetLabel,
  onReset,
  extraActions,
}: SimulationViewProps) {
  const { state, playing, speed, historyLength, historyIndex } = controller;
  const originCount = state.chromosome.originPositions.length;
  const [focusOrigin, setFocusOrigin] = useState(0);

  // با تغییر گونه یا صحنه، مبدأ نمایش‌داده‌شده به اولی برمی‌گردد
  useEffect(() => {
    setFocusOrigin(0);
  }, [state.chromosome]);

  const focus = Math.min(focusOrigin, Math.max(0, originCount - 1));
  const progress = getReplicationProgress(state);
  const profile = getProfile(state.speciesId);
  const limiting = activeLimitingEnzymes(state);
  const stalled = state.forks.filter((fork) => fork.stalled);
  const maxTension = state.forks.reduce((max, fork) => Math.max(max, fork.tension), 0);
  const isComplete = state.phase === 'complete';

  const lastSampleIndex = Math.max(0, historyLength - 1);
  const scrubValue = Math.min(historyIndex ?? lastSampleIndex, lastSampleIndex);

  return (
    <section className="card sim-card" aria-labelledby="sim-title">
      <div className="card-head sim-head">
        <div>
          <p className="eyebrow">{sceneLabel}</p>
          <h3 id="sim-title">نمای نزدیک چنگال همانندسازی</h3>
        </div>
        <div className="sim-badges">
          <span className={`badge ${isComplete ? 'badge-done' : 'badge-phase'}`}>
            {PHASE_LABELS[state.phase]}
          </span>
          <span className="badge badge-muted">نسل {fa(state.generation)}</span>
        </div>
      </div>

      <div className="sim-stage">
        <ForkCanvas state={state} focusOrigin={focus} />
        <div className="sim-hud" aria-hidden="true">
          <span className="hud-chip">زمان: {fa(Math.round(state.elapsedSec))} ثانیه</span>
          <span className={`hud-chip${maxTension >= 32 ? ' is-danger' : ''}`}>
            پیچش: {fa(Math.round(maxTension))}٪
          </span>
          {stalled.length > 0 ? (
            <span className="hud-chip is-danger">{fa(stalled.length)} چنگال متوقف</span>
          ) : null}
        </div>
      </div>

      {originCount > 1 ? (
        <div className="origin-switch" role="group" aria-label="انتخاب مبدأ برای نمای نزدیک">
          <span className="origin-switch-label">مبدأ نمایش‌داده‌شده:</span>
          {state.chromosome.originPositions.map((position, index) => (
            <button
              key={position}
              type="button"
              className={`pill-button${focus === index ? ' is-active' : ''}`}
              aria-pressed={focus === index}
              onClick={() => setFocusOrigin(index)}
            >
              مبدأ {fa(index + 1)}
            </button>
          ))}
        </div>
      ) : null}

      <div className="sim-progress">
        <div className="sim-progress-head">
          <span>پیشرفت همانندسازی</span>
          <span className="sim-progress-value">
            {fa(progress.replicatedBp)} از {fa(state.chromosome.lengthBp)} جفت‌باز ·{' '}
            {faPercent(progress.fraction)}
          </span>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-label="پیشرفت همانندسازی"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress.fraction * 100)}
        >
          <span
            className="progress-fill"
            style={{ width: `${Math.max(0, Math.min(100, progress.fraction * 100))}%` }}
          />
        </div>
      </div>

      <div className="sim-controls">
        <button
          type="button"
          className="btn btn-primary"
          onClick={controller.togglePlay}
          disabled={isComplete}
        >
          {isComplete ? 'همانندسازی کامل شد' : playing ? 'توقف' : 'پخش'}
        </button>

        <div className="speed-group" role="group" aria-label="سرعت پخش">
          <span className="control-label">سرعت</span>
          {SPEED_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              className={`pill-button${speed === option ? ' is-active' : ''}`}
              aria-pressed={speed === option}
              onClick={() => controller.setSpeed(option)}
            >
              ×{fa(option)}
            </button>
          ))}
        </div>

        <div className="sim-controls-end">
          {extraActions}
          <button type="button" className="btn btn-ghost" onClick={onReset}>
            {resetLabel}
          </button>
        </div>
      </div>

      <div className="timeline">
        <div className="timeline-head">
          <span className="control-label">نوار زمان</span>
          <span className="timeline-status">
            {historyIndex === null
              ? playing
                ? 'پخش زنده'
                : 'متوقف روی صحنهٔ جاری'
              : `بازپخش نمونهٔ ${fa(historyIndex + 1)} از ${fa(historyLength)}`}
          </span>
        </div>
        <input
          className="timeline-range"
          type="range"
          dir="ltr"
          min={0}
          max={lastSampleIndex}
          step={1}
          value={scrubValue}
          disabled={lastSampleIndex === 0}
          aria-label="جابه‌جایی روی نوار زمان"
          onChange={(event) => controller.seek(Number(event.target.value))}
        />
        <div className="timeline-ticks" dir="ltr" aria-hidden="true">
          <span>آغاز</span>
          <span>پایان</span>
        </div>
      </div>

      {limiting.length > 0 ? (
        <div className="limiting-note" role="status">
          <span className="limiting-title">گلوگاه فعلی:</span>
          {limiting.map((role) => (
            <span className="chip chip-pink" key={role}>
              {ENZYME_ROLE_LABELS[role]}
            </span>
          ))}
        </div>
      ) : null}

      {state.phase === 'elongation' && !isComplete ? (
        <p className="sim-footnote">
          گونه: {profile.nameFa} · {profile.enzymes.helicase} و {profile.enzymes.leadingPolymerase}{' '}
          چنگال را پیش می‌برند؛ {profile.enzymes.laggingPolymerase} روی رشتهٔ پسرو قطعات{' '}
          {fa(profile.okazakiFragmentBp)} جفت‌بازی می‌سازد.
        </p>
      ) : null}

      <EventLog events={state.events} />
    </section>
  );
}

function EventLog({ events }: { events: SimulationEvent[] }) {
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const node = listRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [events.length]);

  const visible = events.slice(-80);
  return (
    <div className="event-log" aria-live="polite">
      <div className="event-log-head">
        <h4>گزارش رویدادهای مولکولی</h4>
        <span className="event-count">{fa(events.length)} رویداد</span>
      </div>
      <ol className="event-list" ref={listRef}>
        {visible.map((event, index) => (
          <li
            key={event.id}
            className={`event-item${index === visible.length - 1 ? ' is-latest' : ''}`}
          >
            <span className="event-tick">{fa(event.tick)}</span>
            <p>{event.messageFa}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

export type { SimulationState };
