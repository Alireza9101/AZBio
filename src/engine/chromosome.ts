import type { Chromosome, Nucleotide, SpeciesProfile, TelomereRegion } from './types';
import { createRng, randomNucleotide } from './rng';

/**
 * موقعیت مبدأهای همانندسازی را از روی پروفایل گونه محاسبه می‌کند.
 * - کروموزوم حلقوی: تنها oriC در ایندکس ۰.
 * - کروموزوم خطی: مبدأها به‌طور یکنواخت در ناحیهٔ داخلی (بین دو تلومر) پخش می‌شوند.
 */
export function computeOriginPositions(profile: SpeciesProfile): number[] {
  const { originCount, genomeLengthBp, chromosomeShape, telomere } = profile;
  if (originCount < 1) {
    throw new RangeError('originCount must be at least 1');
  }
  if (chromosomeShape === 'circular') {
    return [0];
  }
  const pad = telomere?.lengthBp ?? 0;
  const innerLength = genomeLengthBp - 2 * pad;
  if (innerLength <= 0) {
    throw new RangeError('genome is too short to fit telomeres at both ends');
  }
  return Array.from(
    { length: originCount },
    (_, i) => pad + Math.round((innerLength * (i + 0.5)) / originCount),
  );
}

/**
 * کروموزوم را برای یک گونه می‌سازد: توالی تصادفی قطعی + تلومرهای تکراری در دو سر (اگر خطی باشد).
 */
export function buildChromosome(
  profile: SpeciesProfile,
  seed: number = profile.defaultSeed,
): Chromosome {
  const rand = createRng(seed);
  const { genomeLengthBp, chromosomeShape, telomere } = profile;

  const sequence: Nucleotide[] = Array.from({ length: genomeLengthBp }, () =>
    randomNucleotide(rand),
  );

  const telomeres: TelomereRegion[] = [];
  if (chromosomeShape === 'linear' && telomere) {
    const repeatBases = Array.from(telomere.repeat);
    if (repeatBases.length === 0) {
      throw new RangeError('telomere repeat must not be empty');
    }
    if (telomere.lengthBp * 2 > genomeLengthBp) {
      throw new RangeError('telomere length exceeds chromosome length');
    }
    for (const start of [0, genomeLengthBp - telomere.lengthBp]) {
      for (let i = 0; i < telomere.lengthBp; i++) {
        sequence[start + i] = repeatBases[i % repeatBases.length] as Nucleotide;
      }
      telomeres.push({
        start,
        end: start + telomere.lengthBp,
        repeat: telomere.repeat,
      });
    }
  }

  return {
    shape: chromosomeShape,
    sequence,
    lengthBp: genomeLengthBp,
    originPositions: computeOriginPositions(profile),
    telomeres,
    seed,
  };
}

/** بررسی می‌کند که ناحیهٔ تلومری هنوز دقیقاً از تکرار مورد انتظار ساخته شده باشد */
export function telomereMatchesRepeat(
  sequence: readonly Nucleotide[],
  telomere: TelomereRegion,
): boolean {
  const repeatLength = telomere.repeat.length;
  for (let i = 0; i < telomere.end - telomere.start; i++) {
    if (sequence[telomere.start + i] !== telomere.repeat[i % repeatLength]) {
      return false;
    }
  }
  return true;
}

export interface ForkPlanEntry {
  originIndex: number;
  originPositionBp: number;
  /** فاصله‌ای که چنگال reverse تا محل پایان می‌پیماید */
  reverseDistanceBp: number;
  /** فاصله‌ای که چنگال forward تا محل پایان می‌پیماید */
  forwardDistanceBp: number;
}

/**
 * برای هر مبدأ، محل پایان و فاصلهٔ دو چنگال را تعیین می‌کند.
 * - خطی: چنگال‌های مجاور در میانهٔ راه به هم می‌رسند؛ چنگال‌های بیرونی تا ابتدا/انتهای کروموزوم می‌روند.
 * - حلقوی: دو چنگال در نیمهٔ مقابل کروموزوم (ناحیهٔ ter) به هم می‌رسند.
 */
export function computeForkPlan(profile: SpeciesProfile, chromosome: Chromosome): ForkPlanEntry[] {
  void profile;
  const origins = chromosome.originPositions;
  if (chromosome.shape === 'circular') {
    const half = Math.floor(chromosome.lengthBp / 2);
    return [
      {
        originIndex: 0,
        originPositionBp: origins[0] ?? 0,
        reverseDistanceBp: half,
        forwardDistanceBp: chromosome.lengthBp - half,
      },
    ];
  }
  const boundaries: number[] = [0];
  for (let i = 0; i < origins.length - 1; i++) {
    boundaries.push(Math.round((origins[i]! + origins[i + 1]!) / 2));
  }
  boundaries.push(chromosome.lengthBp);
  return origins.map((originPositionBp, i) => ({
    originIndex: i,
    originPositionBp,
    reverseDistanceBp: originPositionBp - boundaries[i]!,
    forwardDistanceBp: boundaries[i + 1]! - originPositionBp,
  }));
}

/** موقعیت چنگال پس از پیمودن فاصلهٔ مشخص؛ روی کروموزوم حلقوی modulo می‌شود */
export function forkPositionAt(
  chromosome: Chromosome,
  originPositionBp: number,
  direction: 'forward' | 'reverse',
  distanceBp: number,
): number {
  if (chromosome.shape === 'circular') {
    const length = chromosome.lengthBp;
    const raw = direction === 'forward' ? originPositionBp + distanceBp : originPositionBp - distanceBp;
    return ((raw % length) + length) % length;
  }
  return direction === 'forward' ? originPositionBp + distanceBp : originPositionBp - distanceBp;
}

/**
 * خواندن یک توالی از کروموزوم.
 * اگر circular باشد، از انتهای توالی به ابتدای آن می‌پیچد (مثل کروموزوم حلقوی باکتری).
 */
export function readBases(
  sequence: readonly Nucleotide[],
  start: number,
  length: number,
  circular = false,
): Nucleotide[] {
  const n = sequence.length;
  if (!circular && (start < 0 || start + length > n)) {
    throw new RangeError('requested slice is outside the chromosome');
  }
  const out: Nucleotide[] = [];
  for (let i = 0; i < length; i++) {
    const rawIndex = start + i;
    const index = circular ? ((rawIndex % n) + n) % n : rawIndex;
    out.push(sequence[index]!);
  }
  return out;
}
