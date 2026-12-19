import type { ChapterPreset, SimulationState, SpeciesId } from './types';
import { CHAPTERS } from './chapters';
import { createSimulationState, getReplicationProgress, simulateUntil } from './simulation';

/**
 * حالت آغازین یک فصل را با اجرای قطعی موتور تا لحظهٔ مشخص می‌سازد.
 * چون موتور خالص و قطعی است، هر بار دقیقاً یک صحنهٔ یکسان ساخته می‌شود.
 */
export function createPresetState(speciesId: SpeciesId, preset: ChapterPreset): SimulationState {
  const base = createSimulationState(speciesId);
  const initial: SimulationState = {
    ...base,
    enzymeActivity: { ...base.enzymeActivity, ...preset.inhibit },
  };

  const stop = preset.stopAt;
  const maxSeconds = preset.maxSeconds ?? 360;

  switch (stop.kind) {
    case 'start':
      return initial;
    case 'complete':
      return simulateUntil(initial, (state) => state.phase === 'complete', { maxSeconds });
    case 'firstFragment':
      return simulateUntil(initial, (state) => state.fragments.length > 0, { maxSeconds });
    case 'progress':
      return simulateUntil(
        initial,
        (state) => getReplicationProgress(state).fraction >= stop.fraction,
        { maxSeconds },
      );
    case 'phase': {
      const target = stop.phase;
      const threshold = stop.progress ?? 0.35;
      return simulateUntil(
        initial,
        (state) => {
          if (target === 'complete') return state.phase === 'complete';
          if (target === 'termination') {
            return state.phase === 'termination' && state.phaseProgress >= threshold;
          }
          if (target === 'elongation') {
            return state.phase === 'elongation';
          }
          return state.phase === target && state.phaseProgress >= threshold;
        },
        { maxSeconds },
      );
    }
  }
}

export function createChapterState(speciesId: SpeciesId, chapterId: string): SimulationState {
  const chapters = CHAPTERS[speciesId];
  const chapter = chapters.find((item) => item.id === chapterId) ?? chapters[0]!;
  return createPresetState(speciesId, chapter.preset);
}
