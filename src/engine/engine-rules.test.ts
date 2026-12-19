import { describe, expect, it } from 'vitest';
import {
  CHAPTERS,
  EUKARYOTE_PROFILE,
  PROKARYOTE_PROFILE,
  createChapterState,
  createSimulationState,
  getReplicationProgress,
  simulateFor,
  simulateTelomereGenerations,
  simulateUntil,
  stepSimulation,
} from './index';
import type { EnzymeRole, SimulationState } from './index';

const DT = 0.05;

function runToComplete(state: SimulationState, maxSeconds = 260): SimulationState {
  return simulateUntil(state, (s) => s.phase === 'complete', { maxSeconds, dt: DT });
}

function withInhibited(state: SimulationState, roles: EnzymeRole[]): SimulationState {
  const activity = { ...state.enzymeActivity };
  for (const role of roles) activity[role] = 0;
  return { ...state, enzymeActivity: activity };
}

function withActivity(state: SimulationState, role: EnzymeRole, value: number): SimulationState {
  return { ...state, enzymeActivity: { ...state.enzymeActivity, [role]: value } };
}

describe('موتور همانندسازی — یوکاریوت با آنزیم‌های فعال', () => {
  it('همانندسازی کامل می‌شود و همهٔ قطعات اوکازاکی رسیدگی و متصل می‌شوند', () => {
    const initial = createSimulationState('eukaryote');
    const final = runToComplete(initial, 240);
    expect(final.phase).toBe('complete');
    expect(final.generation).toBe(1);
    expect(final.telomereLossBp).toBe(0);
    expect(final.telomereLengthsBp).toEqual([
      EUKARYOTE_PROFILE.telomere!.lengthBp,
      EUKARYOTE_PROFILE.telomere!.lengthBp,
    ]);
    for (const fork of final.forks) {
      expect(fork.distanceBp).toBeCloseTo(fork.totalDistanceBp, 5);
      expect(fork.stalled).toBe(false);
      expect(fork.laggingGapBp).toBe(0);
    }
    expect(final.fragments.length).toBeGreaterThan(20);
    expect(final.fragments.every((fragment) => fragment.synthesisDone)).toBe(true);
    expect(final.fragments.every((fragment) => fragment.primerRemoved)).toBe(true);
    expect(final.fragments.every((fragment) => fragment.gapFilledProgress === 1)).toBe(true);
    expect(final.fragments.every((fragment) => fragment.ligated)).toBe(true);
    const types = final.events.map((event) => event.type);
    for (const expected of [
      'origin_loaded',
      'licensed',
      'elongation_started',
      'priming_started',
      'primers_removed',
      'first_ligation',
      'termination_started',
      'telomerase_acting',
      'telomere_maintained',
      'replication_complete',
    ]) {
      expect(types).toContain(expected);
    }
    expect(types.some((type) => type.startsWith('stall:'))).toBe(false);
    expect(final.events.every((event) => !event.messageFa.includes('غیرفعال'))).toBe(true);
    expect(getReplicationProgress(final).fraction).toBe(1);
  });

  it('طول هر قطعهٔ اوکازاکی از سقف پروفایل بیشتر نیست و مجموع سنتز با ژنوم هم‌خوان است', () => {
    const final = runToComplete(createSimulationState('eukaryote'), 240);
    expect(
      final.fragments.every(
        (fragment) =>
          fragment.targetLengthBp > 0 &&
          fragment.targetLengthBp <= EUKARYOTE_PROFILE.okazakiFragmentBp &&
          fragment.synthesizedBp === fragment.targetLengthBp,
      ),
    ).toBe(true);
    const synthesized = final.fragments.reduce((sum, fragment) => sum + fragment.synthesizedBp, 0);
    expect(synthesized).toBeGreaterThan(0);
    expect(synthesized).toBeLessThanOrEqual(final.chromosome.lengthBp);
  });

  it('گام شبیه‌سازی خالص است و حالت قبلی را تغییر نمی‌دهد', () => {
    const initial = createSimulationState('eukaryote');
    const snapshot = JSON.stringify(initial);
    const next = stepSimulation(initial, 0.5);
    expect(JSON.stringify(initial)).toBe(snapshot);
    expect(next).not.toBe(initial);
    expect(next.tick).toBe(1);
    expect(next.elapsedSec).toBeCloseTo(0.5);
  });

  it('اجرای مجدد با ورودی یکسان خروجی کاملاً یکسان می‌دهد', () => {
    const a = simulateFor(createSimulationState('prokaryote'), 22, DT);
    const b = simulateFor(createSimulationState('prokaryote'), 22, DT);
    expect(a).toEqual(b);
    expect(a.tick).toBe(b.tick);
  });
});

describe('موتور همانندسازی — پروکاریوت با آنزیم‌های فعال', () => {
  it('حباب همانندسازی کامل می‌شود و کروموزوم‌های حلقوی جدا می‌شوند', () => {
    const final = runToComplete(createSimulationState('prokaryote'), 200);
    expect(final.phase).toBe('complete');
    expect(final.generation).toBe(1);
    expect(final.telomereLengthsBp).toBeNull();
    expect(final.blockedReason).toBeNull();
    expect(final.forks).toHaveLength(2);
    for (const fork of final.forks) {
      expect(fork.distanceBp).toBeCloseTo(fork.totalDistanceBp, 5);
      expect(fork.positionBp).toBeCloseTo(PROKARYOTE_PROFILE.genomeLengthBp / 2, 5);
    }
    expect(final.fragments.length).toBeGreaterThanOrEqual(4);
    expect(final.fragments.every((fragment) => fragment.ligated)).toBe(true);
    const types = final.events.map((event) => event.type);
    expect(types).toContain('priming_started');
    expect(types).toContain('termination_started');
    expect(types).toContain('chromosomes_separated');
    expect(types).toContain('replication_complete');
    expect(types).not.toContain('telomerase_acting');
    expect(types.some((type) => type.startsWith('stall:'))).toBe(false);
    expect(final.events.every((event) => !event.messageFa.includes('غیرفعال'))).toBe(true);
  });
});

describe('مهار آنزیم‌ها در حالت آزمایشگاهی', () => {
  it('بدون پروتئین آغازگر یا بارگذارندهٔ هلیکاز، فاز آماده‌سازی مبدأ پیش نمی‌رود', () => {
    for (const role of ['initiator', 'helicaseLoader'] as const) {
      const state = withInhibited(createSimulationState('eukaryote'), [role]);
      const later = simulateFor(state, 20, DT);
      expect(later.phase).toBe('licensing');
      expect(later.phaseProgress).toBe(0);
      expect(later.events.some((event) => event.type === 'stall:initiator')).toBe(true);
    }
  });

  it('بدون هلیکاز در فاز آغاز، حباب باز نمی‌شود', () => {
    const initial = createSimulationState('eukaryote');
    const atInitiation = simulateUntil(initial, (s) => s.phase === 'initiation', {
      maxSeconds: 20,
      dt: DT,
    });
    const blocked = simulateFor(withInhibited(atInitiation, ['helicase']), 5, DT);
    expect(blocked.phase).toBe('initiation');
    expect(blocked.phaseProgress).toBe(0);
    expect(blocked.events.some((event) => event.type === 'stall:helicase')).toBe(true);
  });

  it('مهار توپوایزومراز فشار پیچش را بالا می‌برد و چنگال‌ها را متوقف می‌کند؛ با بازگشت آن ادامه می‌یابند', () => {
    const initial = withInhibited(createSimulationState('eukaryote'), ['topoisomerase']);
    const stalled = simulateUntil(initial, (s) => s.forks.some((f) => f.stallReason === 'tension'), {
      maxSeconds: 120,
      dt: DT,
    });
    expect(stalled.phase).toBe('elongation');
    expect(stalled.forks.some((fork) => fork.stallReason === 'tension')).toBe(true);
    expect(stalled.forks.filter((fork) => fork.stalled).every((fork) => fork.tension >= 32)).toBe(true);
    expect(stalled.events.some((event) => event.type === 'stall:tension')).toBe(true);

    const distancesBefore = stalled.forks.map((fork) => fork.distanceBp);
    const stillStalled = simulateFor(stalled, 4, DT);
    expect(stillStalled.forks.map((fork) => fork.distanceBp)).toEqual(distancesBefore);

    const restored = withActivity(stalled, 'topoisomerase', 1);
    const final = runToComplete(restored, 260);
    expect(final.phase).toBe('complete');
    expect(final.forks.every((fork) => fork.tension < 32)).toBe(true);
  });

  it('بدون هلیکاز یا پلیمراز پیشرو، چنگال‌های در حال حرکت متوقف می‌شوند', () => {
    const start = simulateUntil(
      createSimulationState('prokaryote'),
      (s) => s.phase === 'elongation' && getReplicationProgress(s).fraction > 0.05,
      { maxSeconds: 40, dt: DT },
    );
    for (const role of ['helicase', 'leadingPolymerase'] as const) {
      const inhibited = withInhibited(start, [role]);
      const before = inhibited.forks.map((fork) => fork.distanceBp);
      const after = simulateFor(inhibited, 2, DT);
      expect(after.forks.every((fork) => fork.stalled)).toBe(true);
      expect(after.forks.map((fork) => fork.distanceBp)).toEqual(before);
      expect(
        after.events.some((event) => event.type === `stall:${role === 'helicase' ? 'helicase' : 'polymerase'}`),
      ).toBe(true);
    }
  });

  it('بدون SSB/RPA چنگال متوقف می‌شود و با بازگشت آن دوباره حرکت می‌کند', () => {
    const moving = simulateUntil(
      createSimulationState('eukaryote'),
      (s) => s.phase === 'elongation' && getReplicationProgress(s).fraction > 0.05,
      { maxSeconds: 40, dt: DT },
    );
    const inhibited = withInhibited(moving, ['ssb']);
    const stalled = simulateFor(inhibited, 2, DT);
    expect(stalled.forks.every((fork) => fork.stallReason === 'ssb')).toBe(true);
    expect(stalled.events.some((event) => event.type === 'stall:ssb')).toBe(true);

    const restored = withActivity(stalled, 'ssb', 1);
    const resumed = simulateFor(restored, 2, DT);
    expect(resumed.forks.every((fork) => !fork.stalled)).toBe(true);
    resumed.forks.forEach((fork, index) => {
      expect(fork.distanceBp).toBeGreaterThan(stalled.forks[index]!.distanceBp);
    });
  });

  it('مهار لیگاز قطعات را نامتصل نگه می‌دارد و پس از بازگشت، همانندسازی کامل می‌شود', () => {
    const initial = withInhibited(createSimulationState('eukaryote'), ['ligase']);
    const blocked = simulateUntil(initial, (s) => s.blockedReason === 'ligation', {
      maxSeconds: 200,
      dt: DT,
    });
    expect(blocked.blockedReason).toBe('ligation');
    expect(blocked.phase).toBe('elongation');
    expect(blocked.fragments.length).toBeGreaterThan(0);
    expect(blocked.fragments.every((fragment) => fragment.synthesisDone)).toBe(true);
    expect(blocked.fragments.some((fragment) => !fragment.ligated)).toBe(true);
    expect(blocked.events.some((event) => event.type === 'stall:ligation')).toBe(true);

    const restored = withActivity(blocked, 'ligase', 1);
    const final = runToComplete(restored, 120);
    expect(final.phase).toBe('complete');
    expect(final.fragments.every((fragment) => fragment.ligated)).toBe(true);
  });

  it('مهار پریماز روی رشتهٔ پسرو شکاف می‌گذارد و حتی با بازگشت پریماز آن شکاف جبران نمی‌شود', () => {
    const initial = withInhibited(createSimulationState('prokaryote'), ['primase']);
    const blocked = simulateUntil(initial, (s) => s.blockedReason === 'primerGap', {
      maxSeconds: 150,
      dt: DT,
    });
    expect(blocked.blockedReason).toBe('primerGap');
    expect(blocked.fragments).toHaveLength(0);
    expect(blocked.forks.some((fork) => fork.laggingGapBp > 0)).toBe(true);
    expect(blocked.events.some((event) => event.type === 'stall:primerGap')).toBe(true);

    const restored = withActivity(blocked, 'primase', 1);
    const later = simulateFor(restored, 6, DT);
    expect(later.phase).not.toBe('complete');
    expect(later.blockedReason).toBe('primerGap');
  });

  it('مهار حذف پرایمر RNA یا Pol δ رسیدگی قطعات را در همان مرحله متوقف می‌کند', () => {
    const noRemoval = withInhibited(createSimulationState('eukaryote'), ['primerRemoval']);
    const blockedRemoval = simulateUntil(noRemoval, (s) => s.blockedReason === 'primerRemoval', {
      maxSeconds: 200,
      dt: DT,
    });
    expect(blockedRemoval.blockedReason).toBe('primerRemoval');
    expect(blockedRemoval.fragments.every((fragment) => !fragment.primerRemoved)).toBe(true);

    const noGapFill = withInhibited(createSimulationState('eukaryote'), ['laggingPolymerase']);
    const blockedGap = simulateUntil(noGapFill, (s) => s.blockedReason === 'gapFill', {
      maxSeconds: 200,
      dt: DT,
    });
    expect(blockedGap.blockedReason).toBe('gapFill');
    expect(blockedGap.fragments.every((fragment) => fragment.primerRemoved)).toBe(true);
    expect(blockedGap.fragments.some((fragment) => fragment.gapFilledProgress < 1)).toBe(true);
  });
});

describe('تلومر و تلومراز', () => {
  it('مهار تلومراز در یوکاریوت باعث کوتاه شدن تلومر در هر دو سر می‌شود', () => {
    const initial = withInhibited(createSimulationState('eukaryote'), ['telomerase']);
    const final = runToComplete(initial, 240);
    expect(final.phase).toBe('complete');
    expect(final.generation).toBe(1);
    expect(final.telomereLossBp).toBe(EUKARYOTE_PROFILE.endReplicationLossBp);
    const expected = EUKARYOTE_PROFILE.telomere!.lengthBp - EUKARYOTE_PROFILE.endReplicationLossBp;
    expect(final.telomereLengthsBp).toEqual([expected, expected]);
    expect(final.events.some((event) => event.type === 'telomere_shortened')).toBe(true);
    expect(final.events.some((event) => event.type === 'telomere_maintained')).toBe(false);
  });

  it('فعالیت نسبی تلومراز کوتاه‌شدن را به همان نسبت کاهش می‌دهد', () => {
    const half = withActivity(createSimulationState('eukaryote'), 'telomerase', 0.5);
    const final = runToComplete(half, 240);
    expect(final.phase).toBe('complete');
    expect(final.telomereLossBp).toBe(EUKARYOTE_PROFILE.endReplicationLossBp / 2);
    expect(final.telomereLengthsBp).toEqual([265, 265]);
  });

  it('شبیه‌سازی نسل‌های تلومر: بدون تلومراز کوتاه می‌شود و با تلومراز ثابت می‌ماند', () => {
    const off = simulateTelomereGenerations({
      initialLengthBp: 300,
      lossPerGenerationBp: 70,
      telomeraseActive: false,
      generations: 6,
    });
    expect(off.map((point) => point.lengthBp)).toEqual([300, 230, 160, 90, 20, 0, 0]);
    expect(off.map((point) => point.senescent)).toEqual([false, false, false, false, true, true, true]);

    const on = simulateTelomereGenerations({
      initialLengthBp: 300,
      lossPerGenerationBp: 70,
      telomeraseActive: true,
      generations: 6,
    });
    expect(on.every((point) => point.lengthBp === 300 && !point.senescent)).toBe(true);
  });

  it('در پروکاریوت جداسازی کروموزوم‌های حلقوی درهم‌رفته به توپوایزومراز وابسته است', () => {
    const atTermination = simulateUntil(
      createSimulationState('prokaryote'),
      (s) => s.phase === 'termination',
      { maxSeconds: 200, dt: DT },
    );
    expect(atTermination.phase).toBe('termination');
    const blocked = simulateFor(withInhibited(atTermination, ['topoisomerase']), 4, DT);
    expect(blocked.phase).toBe('termination');
    expect(blocked.blockedReason).toBe('decatenation');
    expect(blocked.events.some((event) => event.type === 'stall:decatenation')).toBe(true);

    const restored = withActivity(blocked, 'topoisomerase', 1);
    const final = runToComplete(restored, 30);
    expect(final.phase).toBe('complete');
    expect(final.events.some((event) => event.type === 'chromosomes_separated')).toBe(true);
  });
});

describe('صحنه‌های فصل‌ها', () => {
  it('هر فصل هر دو گونه صحنهٔ معتبر و قطعی می‌سازد', () => {
    for (const species of ['eukaryote', 'prokaryote'] as const) {
      for (const chapter of CHAPTERS[species]) {
        const a = createChapterState(species, chapter.id);
        const b = createChapterState(species, chapter.id);
        expect(a.speciesId).toBe(species);
        expect(a).toEqual(b);
        expect(a.events.length).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('صحنهٔ فصل‌های کلیدی در فاز درست قرار دارد', () => {
    expect(createChapterState('eukaryote', 'licensing').phase).toBe('licensing');
    expect(createChapterState('eukaryote', 'initiation').phase).toBe('initiation');
    expect(createChapterState('eukaryote', 'priming').fragments.length).toBeGreaterThan(0);
    expect(createChapterState('eukaryote', 'lagging').phase).toBe('elongation');
    expect(createChapterState('eukaryote', 'telomere').phase).toBe('termination');
    const fate = createChapterState('eukaryote', 'telomere-fate');
    expect(fate.phase).toBe('complete');
    expect(fate.telomereLossBp).toBe(EUKARYOTE_PROFILE.endReplicationLossBp);
    expect(CHAPTERS.eukaryote.find((chapter) => chapter.id === 'telomere-fate')?.preset.focus).toBe(
      'telomere-lab',
    );

    expect(createChapterState('prokaryote', 'oriC').phase).toBe('licensing');
    expect(createChapterState('prokaryote', 'theta').phase).toBe('initiation');
    expect(createChapterState('prokaryote', 'termination').phase).toBe('termination');
    expect(createChapterState('prokaryote', 'compare').phase).toBe('complete');
  });

  it('همهٔ فصل‌ها پرسش چهارگزینه‌ای معتبر دارند', () => {
    for (const species of ['eukaryote', 'prokaryote'] as const) {
      for (const chapter of CHAPTERS[species]) {
        expect(chapter.quiz.question.length).toBeGreaterThan(10);
        expect(chapter.quiz.options.length).toBeGreaterThanOrEqual(3);
        expect(chapter.quiz.correctIndex).toBeGreaterThanOrEqual(0);
        expect(chapter.quiz.correctIndex).toBeLessThan(chapter.quiz.options.length);
        expect(chapter.quiz.explanation.length).toBeGreaterThan(15);
      }
    }
  });
});
