import { describe, expect, it } from 'vitest';
import {
  CHAPTERS,
  EUKARYOTE_PROFILE,
  PROKARYOTE_PROFILE,
  buildChromosome,
  computeOriginPositions,
  createRng,
  createSimulationState,
  getProfile,
  readBases,
  telomereMatchesRepeat,
} from './index';
import type { Nucleotide } from './index';

const DNA_ALPHABET = new Set(['A', 'T', 'G', 'C']);

describe('rng', () => {
  it('با seed یکسان دنبالهٔ یکسان و با seed متفاوت دنبالهٔ متفاوت می‌سازد', () => {
    const a = createRng(42);
    const b = createRng(42);
    const c = createRng(43);
    const seqA = Array.from({ length: 10 }, () => a());
    const seqB = Array.from({ length: 10 }, () => b());
    const seqC = Array.from({ length: 10 }, () => c());
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
  });

  it('خروجی همیشه در بازهٔ [0, 1) است', () => {
    const rand = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const value = rand();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('پروفایل گونه‌ها', () => {
  it('یوکاریوت خطی با تلومر TTAGGG و تلومراز فعال است', () => {
    expect(EUKARYOTE_PROFILE.chromosomeShape).toBe('linear');
    expect(EUKARYOTE_PROFILE.telomere?.repeat).toBe('TTAGGG');
    expect(EUKARYOTE_PROFILE.telomerase.present).toBe(true);
    expect(EUKARYOTE_PROFILE.telomerase.rnaTemplate).toBeTruthy();
  });

  it('پروکاریوت حلقوی، بدون تلومر و بدون تلومراز است', () => {
    expect(PROKARYOTE_PROFILE.chromosomeShape).toBe('circular');
    expect(PROKARYOTE_PROFILE.telomere).toBeNull();
    expect(PROKARYOTE_PROFILE.telomerase.present).toBe(false);
    expect(PROKARYOTE_PROFILE.telomerase.rnaTemplate).toBeNull();
    expect(PROKARYOTE_PROFILE.originCount).toBe(1);
  });

  it('getProfile پروفایل درست را برمی‌گرداند', () => {
    expect(getProfile('eukaryote')).toBe(EUKARYOTE_PROFILE);
    expect(getProfile('prokaryote')).toBe(PROKARYOTE_PROFILE);
  });
});

describe('ساخت کروموزوم', () => {
  it('کروموزوم یوکاریوتی خطی است و دو تلومر با تکرار TTAGGG دارد', () => {
    const chromosome = buildChromosome(EUKARYOTE_PROFILE);
    expect(chromosome.lengthBp).toBe(EUKARYOTE_PROFILE.genomeLengthBp);
    expect(chromosome.sequence).toHaveLength(chromosome.lengthBp);
    expect(chromosome.sequence.every((base) => DNA_ALPHABET.has(base))).toBe(true);
    expect(chromosome.shape).toBe('linear');
    expect(chromosome.telomeres).toHaveLength(2);
    const telomereLength = EUKARYOTE_PROFILE.telomere!.lengthBp;
    expect(chromosome.telomeres[0]).toEqual({
      start: 0,
      end: telomereLength,
      repeat: 'TTAGGG',
    });
    expect(chromosome.telomeres[1]).toEqual({
      start: chromosome.lengthBp - telomereLength,
      end: chromosome.lengthBp,
      repeat: 'TTAGGG',
    });
    for (const telomere of chromosome.telomeres) {
      expect(telomereMatchesRepeat(chromosome.sequence, telomere)).toBe(true);
    }
    expect(readBases(chromosome.sequence, 0, 6).join('')).toBe('TTAGGG');
  });

  it('مبدأهای یوکاریوت داخل ناحیهٔ داخلی و بیرون از تلومرها هستند', () => {
    const chromosome = buildChromosome(EUKARYOTE_PROFILE);
    expect(chromosome.originPositions).toHaveLength(EUKARYOTE_PROFILE.originCount);
    const pad = EUKARYOTE_PROFILE.telomere!.lengthBp;
    for (const position of chromosome.originPositions) {
      expect(position).toBeGreaterThanOrEqual(pad);
      expect(position).toBeLessThanOrEqual(chromosome.lengthBp - pad);
    }
    const sorted = [...chromosome.originPositions].sort((x, y) => x - y);
    expect(chromosome.originPositions).toEqual(sorted);
    expect(new Set(chromosome.originPositions).size).toBe(chromosome.originPositions.length);
  });

  it('کروموزوم پروکاریوتی حلقوی است، تلومر ندارد و oriC آن در ایندکس صفر است', () => {
    const chromosome = buildChromosome(PROKARYOTE_PROFILE);
    expect(chromosome.shape).toBe('circular');
    expect(chromosome.telomeres).toEqual([]);
    expect(chromosome.originPositions).toEqual([0]);
    expect(chromosome.sequence).toHaveLength(PROKARYOTE_PROFILE.genomeLengthBp);
  });

  it('توالی با seed یکسان قطعی و با seed متفاوت متمایز است', () => {
    const first = buildChromosome(EUKARYOTE_PROFILE, 99);
    const second = buildChromosome(EUKARYOTE_PROFILE, 99);
    const other = buildChromosome(EUKARYOTE_PROFILE, 100);
    expect(first.sequence).toEqual(second.sequence);
    expect(first.sequence).not.toEqual(other.sequence);
    // ناحیهٔ داخلی باید با seed عوض شود
    expect(first.sequence.slice(400, 500)).not.toEqual(other.sequence.slice(400, 500));
  });

  it('اگر طول ژنوم برای دو تلومر کافی نباشد خطا می‌دهد', () => {
    const tooShort = {
      ...EUKARYOTE_PROFILE,
      genomeLengthBp: 500,
      telomere: { repeat: 'TTAGGG', lengthBp: 300, overhangBp: 30 },
    };
    expect(() => buildChromosome(tooShort)).toThrow(RangeError);
  });

  it('readBases روی کروموزوم حلقوی از انتها به ابتدا می‌پیچد', () => {
    const sequence: Nucleotide[] = ['A', 'C', 'G', 'T'];
    expect(readBases(sequence, 2, 3, true)).toEqual(['G', 'T', 'A']);
    expect(readBases(sequence, -1, 3, true)).toEqual(['T', 'A', 'C']);
    expect(() => readBases(sequence, 2, 3, false)).toThrow(RangeError);
  });

  it('computeOriginPositions برای originCount نامعتبر خطا می‌دهد', () => {
    expect(() =>
      computeOriginPositions({ ...EUKARYOTE_PROFILE, originCount: 0 }),
    ).toThrow(RangeError);
  });
});

describe('وضعیت آغازین شبیه‌سازی', () => {
  it('یوکاریوت: سه مبدأ، شش چنگال و طول تلومر ۳۰۰ در دو سر', () => {
    const state = createSimulationState('eukaryote');
    expect(state.phase).toBe('licensing');
    expect(state.tick).toBe(0);
    expect(state.forks).toHaveLength(EUKARYOTE_PROFILE.originCount * 2);
    expect(state.telomereLengthsBp).toEqual([300, 300]);
    expect(state.generation).toBe(0);
    expect(state.events).toHaveLength(1);
    expect(state.events[0]!.type).toBe('origin_loaded');

    for (const originIndex of [0, 1, 2]) {
      const forks = state.forks.filter((fork) => fork.originIndex === originIndex);
      expect(forks).toHaveLength(2);
      expect(new Set(forks.map((fork) => fork.direction))).toEqual(
        new Set(['forward', 'reverse']),
      );
      const expectedPosition = state.chromosome.originPositions[originIndex];
      for (const fork of forks) {
        expect(fork.positionBp).toBe(expectedPosition);
        expect(fork.tension).toBe(0);
        expect(fork.stalled).toBe(false);
      }
    }
  });

  it('پروکاریوت: یک مبدأ، دو چنگال و بدون تلومر', () => {
    const state = createSimulationState('prokaryote');
    expect(state.forks).toHaveLength(2);
    expect(state.telomereLengthsBp).toBeNull();
    expect(state.forks.every((fork) => fork.positionBp === 0)).toBe(true);
    expect(state.events[0]!.messageFa).toContain('پروتئین آغازگر');
  });

  it('همهٔ آنزیم‌ها در آغاز فعالیت کامل دارند', () => {
    const state = createSimulationState('eukaryote');
    const roles = Object.keys(getProfile('eukaryote').enzymes);
    expect(Object.keys(state.enzymeActivity).sort()).toEqual(roles.sort());
    expect(Object.values(state.enzymeActivity).every((activity) => activity === 1)).toBe(true);
  });

  it('seed سفارشی روی کروموزوم و وضعیت اثر می‌گذارد', () => {
    const custom = createSimulationState('eukaryote', { seed: 7 });
    expect(custom.seed).toBe(7);
    expect(custom.chromosome.seed).toBe(7);
    expect(custom.chromosome.sequence).not.toEqual(
      createSimulationState('eukaryote').chromosome.sequence,
    );
  });

  it('خروجی برای ورودی یکسان کاملاً قطعی است', () => {
    const a = createSimulationState('prokaryote', { seed: 123 });
    const b = createSimulationState('prokaryote', { seed: 123 });
    expect(a).toEqual(b);
  });
});

describe('فصل‌های حالت داستانی', () => {
  it('یوکاریوت ۸ فصل و پروکاریوت ۶ فصل با شماره‌گذاری پیوسته دارد', () => {
    expect(CHAPTERS.eukaryote).toHaveLength(8);
    expect(CHAPTERS.prokaryote).toHaveLength(6);
    for (const species of ['eukaryote', 'prokaryote'] as const) {
      const chapters = CHAPTERS[species];
      expect(chapters.map((chapter) => chapter.number)).toEqual(
        chapters.map((_, index) => index + 1),
      );
      expect(new Set(chapters.map((chapter) => chapter.id)).size).toBe(chapters.length);
      for (const chapter of chapters) {
        expect(chapter.title.length).toBeGreaterThan(3);
        expect(chapter.summary.length).toBeGreaterThan(20);
        expect(chapter.keyPoints.length).toBeGreaterThanOrEqual(3);
        expect(chapter.players.length).toBeGreaterThan(0);
      }
    }
  });

  it('فصل تلومر در طرح یوکاریوت وجود دارد و در پروکاریوت فصلی برای تلومر نیست', () => {
    expect(CHAPTERS.eukaryote.some((chapter) => chapter.id === 'telomere')).toBe(true);
    expect(CHAPTERS.prokaryote.some((chapter) => chapter.id === 'telomere')).toBe(false);
  });
});
