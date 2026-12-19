import type { Nucleotide } from './types';

/**
 * مولد اعداد شبه‌تصادفی قطعی (mulberry32).
 * خروجی برای seed یکسان همیشه یکسان است تا شبیه‌سازی و اسکراب زمان بازتولیدپذیر باشد.
 */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NUCLEOTIDES: readonly Nucleotide[] = ['A', 'T', 'G', 'C'];

/** یک باز تصادفی با توزیع یکنواخت */
export function randomNucleotide(rand: () => number): Nucleotide {
  return NUCLEOTIDES[Math.floor(rand() * NUCLEOTIDES.length)]!;
}
