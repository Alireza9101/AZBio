/** یک باز آلی DNA */
export type Nucleotide = 'A' | 'T' | 'G' | 'C';

export type SpeciesId = 'eukaryote' | 'prokaryote';

export type ChromosomeShape = 'linear' | 'circular';

/** جهت حرکت چنگال: forward = افزایش مختصات، reverse = کاهش مختصات */
export type ForkDirection = 'forward' | 'reverse';

/** نقش‌های آنزیمی مشترک بین دو گونه؛ نام واقعی هر نقش در پروفایل گونه می‌آید */
export type EnzymeRole =
  | 'initiator'
  | 'helicase'
  | 'helicaseLoader'
  | 'ssb'
  | 'primase'
  | 'leadingPolymerase'
  | 'laggingPolymerase'
  | 'topoisomerase'
  | 'primerRemoval'
  | 'ligase'
  | 'telomerase';

export type EnzymeRoster = Record<EnzymeRole, string>;

export interface TelomereSpec {
  /** توالی تکراری تلومر؛ در انسان TTAGGG */
  repeat: string;
  /** طول ناحیهٔ تلومری در هر سر کروموزوم (جفت‌باز) */
  lengthBp: number;
  /** طول رشتهٔ تک‌رشته‌ای انتهای ۳′ (جفت‌باز) */
  overhangBp: number;
}

export interface TelomeraseSpec {
  present: boolean;
  /** بخش قالب RNA تلومراز (TERC) که انتهای ۳′ کروموزوم را الگو می‌گیرد */
  rnaTemplate: string | null;
}

export interface SpeciesProfile {
  id: SpeciesId;
  nameFa: string;
  nameEn: string;
  chromosomeShape: ChromosomeShape;
  originCount: number;
  genomeLengthBp: number;
  defaultSeed: number;
  telomere: TelomereSpec | null;
  telomerase: TelomeraseSpec;
  enzymes: EnzymeRoster;
  /** طول معمول هر قطعهٔ اوکازاکی (جفت‌باز) */
  okazakiFragmentBp: number;
  /** طول پرایمر RNA (نوکلئوتید) */
  primerLengthNt: number;
  /** سرعت پایهٔ حرکت هر چنگال در شبیه‌سازی (جفت‌باز بر ثانیهٔ شبیه‌سازی) */
  forkSpeedBpPerSec: number;
  /** کوتاه‌شدن تلومر در هر سر در هر نسل بدون تلومراز (جفت‌باز) */
  endReplicationLossBp: number;
}

export interface TelomereRegion {
  start: number;
  end: number;
  repeat: string;
}

export interface Chromosome {
  shape: ChromosomeShape;
  sequence: Nucleotide[];
  lengthBp: number;
  /** موقعیت مبدأها (ایندکس باز از ابتدای توالی) */
  originPositions: number[];
  /** نواحی تلومری دو سر؛ برای کروموزوم حلقوی خالی است */
  telomeres: TelomereRegion[];
  seed: number;
}

export type ReplicationPhase =
  | 'licensing'
  | 'initiation'
  | 'elongation'
  | 'termination'
  | 'complete';

export type ForkStallReason =
  | 'helicase'
  | 'polymerase'
  | 'ssb'
  | 'tension'
  | 'primase';

export type TerminationBlocker =
  | 'primerGap'
  | 'primerRemoval'
  | 'gapFill'
  | 'ligation'
  | 'decatenation';

export interface ForkState {
  id: string;
  originIndex: number;
  direction: ForkDirection;
  /** موقعیت فعلی چنگال روی توالی (جفت‌باز) */
  positionBp: number;
  /** فاصلهٔ پیموده‌شده از مبدأ (جفت‌باز) */
  distanceBp: number;
  /** فاصلهٔ کل تا محل پایان (جفت‌باز) */
  totalDistanceBp: number;
  /** فشار پیچش مثبت جلوی چنگال (۰ تا ۱۰۰) */
  tension: number;
  stalled: boolean;
  stallReason: ForkStallReason | null;
  /** شناسهٔ قطعهٔ اوکازاکی در حال سنتز روی این چنگال */
  activeFragmentId: number | null;
  /** مجموع فاصله‌ای که بدون پرایمر (وقتی پریماز مهار است) روی رشتهٔ پسرو جا مانده */
  laggingGapBp: number;
  /** تعداد پرایمرهایی که این چنگال تاکنون گذاشته */
  primedCount: number;
}

export type FragmentStage =
  | 'synthesizing'
  | 'primerRemoval'
  | 'gapFill'
  | 'ligation'
  | 'ligated';

export interface OkazakiFragment {
  id: number;
  forkId: string;
  originIndex: number;
  direction: ForkDirection;
  /** مختصات چنگال هنگام گذاشتن پرایمر (برای نمایش) */
  startPositionBp: number;
  targetLengthBp: number;
  synthesizedBp: number;
  synthesisDone: boolean;
  primerRemoved: boolean;
  primerRemovalProgress: number;
  gapFilledProgress: number;
  ligated: boolean;
  ligationProgress: number;
  createdAtTick: number;
}

export type EnzymeActivity = Record<EnzymeRole, number>;

export interface SimulationEvent {
  id: number;
  tick: number;
  /** کلید ماشین‌خوان برای تست و فیلتر */
  type: string;
  messageFa: string;
}

export interface SimulationState {
  speciesId: SpeciesId;
  seed: number;
  chromosome: Chromosome;
  phase: ReplicationPhase;
  /** پیشرفت فاز جاری (۰ تا ۱) برای فازهای licensing، initiation و termination */
  phaseProgress: number;
  tick: number;
  elapsedSec: number;
  forks: ForkState[];
  fragments: OkazakiFragment[];
  nextFragmentId: number;
  enzymeActivity: EnzymeActivity;
  /** طول تلومر دو سر [چپ، راست]؛ برای کروموزوم حلقوی null */
  telomereLengthsBp: [number, number] | null;
  /** کوتاه‌شدن اعمال‌شده در آخرین دور همانندسازی (هر سر) */
  telomereLossBp: number;
  /** پیشرفت عمل تلومراز در فاز پایان (۰ تا ۱) */
  telomeraseProgress: number;
  generation: number;
  /** دلیل توقف در فاز پایان؛ در غیر این صورت null */
  blockedReason: TerminationBlocker | null;
  events: SimulationEvent[];
  /** کلید رویدادهای یک‌بارمصرف برای جلوگیری از تکرار در لاگ */
  eventKeys: string[];
}

export interface ChapterQuiz {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

/** دستور ساخت صحنهٔ آغازین هر فصل برای موتور */
export interface ChapterPreset {
  /** شرط توقف هنگام اجرای خودکار از آغاز؛ حداکثر زمان بر حسب ثانیهٔ شبیه‌سازی */
  stopAt:
    | { kind: 'start' }
    | { kind: 'firstFragment' }
    | { kind: 'progress'; fraction: number }
    | { kind: 'phase'; phase: ReplicationPhase; progress?: number }
    | { kind: 'complete' };
  /** آنزیم‌هایی که در این صحنه مهار می‌شوند (مقدار ۰) */
  inhibit?: Partial<Record<EnzymeRole, number>>;
  /** حداکثر ثانیهٔ شبیه‌سازی برای رسیدن به شرط */
  maxSeconds?: number;
  /** تمرکز ویژهٔ رابط: آزمایشگاه تلومر */
  focus?: 'telomere-lab';
}

export interface Chapter {
  id: string;
  number: number;
  title: string;
  summary: string;
  keyPoints: string[];
  /** آنزیم‌ها/عوامل کلیدی این فصل */
  players: string[];
  /** صحنهٔ شبیه‌سازی این فصل */
  preset: ChapterPreset;
  quiz: ChapterQuiz;
}
