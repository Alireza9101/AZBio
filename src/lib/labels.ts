import type {
  EnzymeRole,
  ForkStallReason,
  ReplicationPhase,
  TerminationBlocker,
} from '../engine';

export const ENZYME_ROLE_LABELS: Record<EnzymeRole, string> = {
  initiator: 'پروتئین آغازگر',
  helicase: 'هلیکاز',
  helicaseLoader: 'بارگذارندهٔ هلیکاز',
  ssb: 'پروتئین پوشانندهٔ تک‌رشته',
  primase: 'پریماز',
  leadingPolymerase: 'پلیمراز رشتهٔ پیشرو',
  laggingPolymerase: 'پلیمراز رشتهٔ پسرو',
  topoisomerase: 'توپوایزومراز',
  primerRemoval: 'حذف پرایمر RNA',
  ligase: 'لیگاز',
  telomerase: 'تلومراز',
};

export const PHASE_LABELS: Record<ReplicationPhase, string> = {
  licensing: 'آماده‌سازی مبدأ',
  initiation: 'باز شدن حباب',
  elongation: 'طویل‌شدن و سنتز',
  termination: 'پایان (تلومر / جداسازی)',
  complete: 'کامل شد',
};

export const STALL_REASON_LABELS: Record<ForkStallReason, string> = {
  helicase: 'هلیکاز غیرفعال است',
  polymerase: 'پلیمراز رشتهٔ پیشرو غیرفعال است',
  ssb: 'پوشش SSB/RPA کافی نیست',
  tension: 'فشار پیچش جلوی چنگال بالا رفته است',
  primase: 'پریماز غیرفعال است',
};

export const BLOCKER_LABELS: Record<TerminationBlocker, string> = {
  primerGap: 'شکاف بدون پرایمر روی رشتهٔ پسرو باقی مانده است',
  primerRemoval: 'پرایمرهای RNA حذف نشده‌اند',
  gapFill: 'شکاف بین قطعات اوکازاکی پر نشده است',
  ligation: 'قطعات اوکازاکی به هم متصل نشده‌اند (لیگاز غیرفعال)',
  decatenation: 'کروموزوم‌های حلقوی درهم‌رفته از هم جدا نشده‌اند',
};

/** توضیح پیامد مهار هر آنزیم برای حالت آزمایشگاهی */
export const ENZYME_INHIBIT_HINTS: Record<EnzymeRole, string> = {
  initiator: 'آماده‌سازی مبدأ متوقف می‌شود؛ هلیکاز روی مبدأ بارگذاری نمی‌شود.',
  helicase: 'حباب باز نمی‌شود و چنگال‌های همانندسازی حرکت نمی‌کنند.',
  helicaseLoader: 'هلیکاز روی مبدأ مستقر نمی‌شود؛ آماده‌سازی مبدأ پیش نمی‌رود.',
  ssb: 'DNA تک‌رشته‌ای محافظت نمی‌شود و چنگال متوقف می‌شود.',
  primase: 'روی رشتهٔ پسرو پرایمر تازه گذاشته نمی‌شود؛ شکاف بدون پرایمر باقی می‌ماند.',
  leadingPolymerase: 'سنتز رشتهٔ پیشرو و حرکت چنگال متوقف می‌شود.',
  laggingPolymerase: 'قطعات اوکازاکی ساخته می‌شوند اما شکاف بین آن‌ها پر نمی‌شود.',
  topoisomerase:
    'فشار پیچش بالا می‌رود و چنگال متوقف می‌شود؛ در پروکاریوت جداسازی کروموزوم‌های حلقوی درهم‌رفته هم انجام نمی‌شود.',
  primerRemoval: 'پرایمرهای RNA حذف نمی‌شوند و قطعات اوکازاکی کامل نمی‌شوند.',
  ligase: 'شکاف‌های نهایی بین قطعات بسته نمی‌شوند و همانندسازی کامل نمی‌شود.',
  telomerase: 'تلومر در هر نسل کوتاه‌تر می‌شود (مسئلهٔ انتهای خطی کروموزوم).',
};

/** نقش‌هایی که در حالت آزمایشگاهی برای هر گونه قابل مهار هستند */
export const SANDBOX_ROLES: readonly EnzymeRole[] = [
  'initiator',
  'helicaseLoader',
  'helicase',
  'ssb',
  'primase',
  'leadingPolymerase',
  'laggingPolymerase',
  'topoisomerase',
  'primerRemoval',
  'ligase',
  'telomerase',
];
