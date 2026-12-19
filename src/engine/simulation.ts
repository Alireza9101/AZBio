import type {
  Chromosome,
  EnzymeActivity,
  EnzymeRole,
  ForkStallReason,
  ForkState,
  FragmentStage,
  OkazakiFragment,
  SimulationEvent,
  SimulationState,
  SpeciesId,
  SpeciesProfile,
  TerminationBlocker,
} from './types';
import { getProfile } from './species';
import { buildChromosome, computeForkPlan, forkPositionAt } from './chromosome';

export const ENZYME_ROLES: readonly EnzymeRole[] = [
  'initiator',
  'helicase',
  'helicaseLoader',
  'ssb',
  'primase',
  'leadingPolymerase',
  'laggingPolymerase',
  'topoisomerase',
  'primerRemoval',
  'ligase',
  'telomerase',
];

const LICENSING_SECONDS = 5;
const INITIATION_SECONDS = 3;
const TERMINATION_SECONDS = 3;
const TENSION_PER_SEC = 1.8;
const TOPO_RELIEF_PER_SEC = 2.4;
const TENSION_STALL = 32;
const TENSION_RESUME = 22;
const TENSION_MAX = 100;
const SSB_MIN_ACTIVITY = 0.25;
const MIN_ACTIVITY = 0.05;

export interface SimulationOptions {
  /** seed اختیاری؛ در غیر این صورت seed پیش‌فرض گونه استفاده می‌شود */
  seed?: number;
}

export function createInitialActivity(): EnzymeActivity {
  return Object.fromEntries(ENZYME_ROLES.map((role) => [role, 1])) as EnzymeActivity;
}

const faNum = new Intl.NumberFormat('fa-IR');

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isOn(activity: number): boolean {
  return activity >= MIN_ACTIVITY;
}

/** برای هر مبدأ دو چنگال در دو جهت مخالف با فاصلهٔ کل مشخص ساخته می‌شود. */
export function createInitialForks(profile: SpeciesProfile, chromosome: Chromosome): ForkState[] {
  const forks: ForkState[] = [];
  for (const entry of computeForkPlan(profile, chromosome)) {
    for (const direction of ['forward', 'reverse'] as const) {
      forks.push({
        id: `${profile.id}-o${entry.originIndex}-${direction}`,
        originIndex: entry.originIndex,
        direction,
        positionBp: entry.originPositionBp,
        distanceBp: 0,
        totalDistanceBp: direction === 'forward' ? entry.forwardDistanceBp : entry.reverseDistanceBp,
        tension: 0,
        stalled: false,
        stallReason: null,
        activeFragmentId: null,
        laggingGapBp: 0,
        primedCount: 0,
      });
    }
  }
  return forks;
}

function initialEvent(profile: SpeciesProfile): SimulationEvent {
  const messageFa =
    profile.id === 'eukaryote'
      ? 'پروتئین‌های آغازگر مبدأهای همانندسازی را شناسایی کردند و هلیکاز روی DNA بارگذاری شد.'
      : 'پروتئین آغازگر در مبدأ همانندسازی مستقر شد و هلیکاز روی DNA بارگذاری شد.';
  return { id: 1, tick: 0, type: 'origin_loaded', messageFa };
}

/** وضعیت آغازین شبیه‌سازی را می‌سازد. خالص و قطعی است. */
export function createSimulationState(
  speciesId: SpeciesId,
  options: SimulationOptions = {},
): SimulationState {
  const profile = getProfile(speciesId);
  const seed = options.seed ?? profile.defaultSeed;
  const chromosome = buildChromosome(profile, seed);
  const telomereLengthsBp: [number, number] | null = profile.telomere
    ? [profile.telomere.lengthBp, profile.telomere.lengthBp]
    : null;

  return {
    speciesId,
    seed,
    chromosome,
    phase: 'licensing',
    phaseProgress: 0,
    tick: 0,
    elapsedSec: 0,
    forks: createInitialForks(profile, chromosome),
    fragments: [],
    nextFragmentId: 1,
    enzymeActivity: createInitialActivity(),
    telomereLengthsBp,
    telomereLossBp: 0,
    telomeraseProgress: 0,
    generation: 0,
    blockedReason: null,
    events: [initialEvent(profile)],
    eventKeys: ['origin_loaded'],
  };
}

/** کپی سطحی-عمیق کافی برای تغییرناپذیری حالت در هر گام */
function cloneState(state: SimulationState): SimulationState {
  return {
    ...state,
    forks: state.forks.map((fork) => ({ ...fork })),
    fragments: state.fragments.map((fragment) => ({ ...fragment })),
    enzymeActivity: { ...state.enzymeActivity },
    telomereLengthsBp: state.telomereLengthsBp
      ? ([...state.telomereLengthsBp] as [number, number])
      : null,
    events: state.events.slice(),
    eventKeys: state.eventKeys.slice(),
  };
}

function emit(state: SimulationState, type: string, messageFa: string): void {
  if (state.eventKeys.includes(type)) return;
  state.eventKeys.push(type);
  state.events.push({
    id: state.events.length + 1,
    tick: state.tick,
    type,
    messageFa,
  });
}

export function fragmentStage(fragment: OkazakiFragment): FragmentStage {
  if (!fragment.synthesisDone) return 'synthesizing';
  if (!fragment.primerRemoved) return 'primerRemoval';
  if (fragment.gapFilledProgress < 1) return 'gapFill';
  if (!fragment.ligated) return 'ligation';
  return 'ligated';
}

/** مجموع جفت‌بازهای همانندسازی‌شده و کسر پیشرفت کل */
export function getReplicationProgress(state: SimulationState): {
  replicatedBp: number;
  fraction: number;
} {
  const total = state.chromosome.lengthBp;
  let replicatedBp = 0;
  for (const fork of state.forks) {
    replicatedBp += Math.min(fork.distanceBp, fork.totalDistanceBp);
  }
  // روی کروموزوم خطی، مجموع فاصلهٔ چنگال‌ها برابر طول ژنوم است؛ روی حلقوی هم همین‌طور.
  return { replicatedBp: Math.round(replicatedBp), fraction: total > 0 ? clamp(replicatedBp / total, 0, 1) : 0 };
}

/** آنزیم‌هایی که در فاز جاری مسئول پیشرفت‌اند (برای نمایش «گلوگاه») */
export function activeLimitingEnzymes(state: SimulationState): EnzymeRole[] {
  const roles: EnzymeRole[] = [];
  const act = state.enzymeActivity;
  if (state.phase === 'licensing') {
    if (!isOn(act.initiator)) roles.push('initiator');
    if (!isOn(act.helicaseLoader)) roles.push('helicaseLoader');
  } else if (state.phase === 'initiation') {
    if (!isOn(act.helicase)) roles.push('helicase');
  } else if (state.phase === 'elongation') {
    for (const fork of state.forks) {
      if (fork.stalled && fork.stallReason) {
        const map: Record<ForkStallReason, EnzymeRole | null> = {
          helicase: 'helicase',
          polymerase: 'leadingPolymerase',
          ssb: 'ssb',
          tension: 'topoisomerase',
          primase: 'primase',
        };
        const role = map[fork.stallReason];
        if (role && !roles.includes(role)) roles.push(role);
      }
    }
    if (state.blockedReason === 'primerGap' && !roles.includes('primase')) roles.push('primase');
    if (state.blockedReason === 'primerRemoval' && !roles.includes('primerRemoval')) roles.push('primerRemoval');
    if (state.blockedReason === 'gapFill') {
      const role: EnzymeRole = state.speciesId === 'prokaryote' ? 'primerRemoval' : 'laggingPolymerase';
      if (!roles.includes(role)) roles.push(role);
    }
    if (state.blockedReason === 'ligation' && !roles.includes('ligase')) roles.push('ligase');
  } else if (state.phase === 'termination') {
    if (state.blockedReason === 'decatenation') roles.push('topoisomerase');
  }
  return roles;
}

function stallMessage(profile: SpeciesProfile, reason: ForkStallReason): string {
  switch (reason) {
    case 'helicase':
      return `${profile.enzymes.helicase} غیرفعال است؛ باز شدن دو رشته و حرکت چنگال متوقف شد.`;
    case 'polymerase':
      return `${profile.enzymes.leadingPolymerase} غیرفعال است؛ سنتز رشتهٔ پیشرو و حرکت چنگال متوقف شد.`;
    case 'ssb':
      return `${profile.enzymes.ssb} کافی نیست؛ DNA تک‌رشته‌ای محافظت نشده و چنگال همانندسازی متوقف شد.`;
    case 'tension':
      return 'فشار پیچش مثبت جلوی چنگال از حد گذشت و چنگال متوقف شد؛ توپوایزومراز برای کاهش تنش لازم است.';
    case 'primase':
      return `${profile.enzymes.primase} غیرفعال است؛ پرایمر تازه روی رشتهٔ پسرو گذاشته نمی‌شود.`;
  }
}

function blockedMessage(
  profile: SpeciesProfile,
  speciesId: SpeciesId,
  blocker: TerminationBlocker,
): string {
  switch (blocker) {
    case 'primerGap':
      return `${profile.enzymes.primase} غیرفعال بود؛ روی رشتهٔ پسرو شکاف‌های بدون پرایمر باقی مانده و همانندسازی کامل نمی‌شود.`;
    case 'primerRemoval':
      return speciesId === 'eukaryote'
        ? 'حذف پرایمرهای RNA غیرفعال است؛ پرایمرها باقی مانده‌اند و قطعات اوکازاکی کامل نمی‌شوند.'
        : 'DNA polymerase I غیرفعال است؛ پرایمرهای RNA حذف نشده و با DNA جایگزین نشده‌اند.';
    case 'gapFill':
      return speciesId === 'eukaryote'
        ? 'Pol δ غیرفعال است؛ شکاف بین قطعات اوکازاکی پر نمی‌شود.'
        : 'DNA polymerase I غیرفعال است؛ شکاف‌های بین قطعات اوکازاکی پر نمی‌شوند.';
    case 'ligation':
      return `${profile.enzymes.ligase} غیرفعال است؛ قطعات اوکازاکی ساخته شده‌اند اما شکاف‌های باقی‌مانده بسته نشده‌اند.`;
    case 'decatenation':
      return 'توپوایزومراز غیرفعال است؛ دو کروموزوم حلقوی درهم‌رفته از هم جدا نمی‌شوند.';
  }
}

function processLicensing(state: SimulationState, profile: SpeciesProfile, dt: number): void {
  const { initiator, helicaseLoader } = state.enzymeActivity;
  const drive = Math.min(initiator, helicaseLoader);
  if (!isOn(drive)) {
    emit(
      state,
      'stall:initiator',
      profile.id === 'eukaryote'
        ? 'پروتئین آغازگر یا بارگذارندهٔ هلیکاز غیرفعال است؛ هلیکاز روی مبدأها بارگذاری نمی‌شود.'
        : 'پروتئین آغازگر یا بارگذارندهٔ هلیکاز غیرفعال است؛ هلیکاز روی مبدأ بارگذاری نمی‌شود.',
    );
    return;
  }
  state.phaseProgress = Math.min(1, state.phaseProgress + (drive * dt) / LICENSING_SECONDS);
  if (state.phaseProgress >= 1 - 1e-9) {
    state.phase = 'initiation';
    state.phaseProgress = 0;
    emit(
      state,
      'licensed',
      profile.id === 'eukaryote'
        ? 'پروتئین‌های آغازگر مبدأها را آماده کردند و هلیکاز روی DNA بارگذاری شد؛ حالا دو رشته باید از هم باز شوند.'
        : 'پروتئین آغازگر مبدأ را باز کرد و هلیکاز روی DNA بارگذاری شد؛ حالا دو رشته باید از هم باز شوند.',
    );
  }
}

function processInitiation(state: SimulationState, profile: SpeciesProfile, dt: number): void {
  const helicase = state.enzymeActivity.helicase;
  if (!isOn(helicase)) {
    emit(state, 'stall:helicase', stallMessage(profile, 'helicase'));
    return;
  }
  state.phaseProgress = Math.min(1, state.phaseProgress + (helicase * dt) / INITIATION_SECONDS);
  if (state.phaseProgress >= 1 - 1e-9) {
    state.phase = 'elongation';
    state.phaseProgress = 0;
    emit(
      state,
      'elongation_started',
      profile.id === 'eukaryote'
        ? 'هلیکاز حباب همانندسازی را باز کرد؛ چنگال‌های همانندسازی شروع به حرکت کردند.'
        : 'هلیکاز حباب همانندسازی را در دو جهت گشود؛ چنگال‌های همانندسازی شروع به حرکت کردند.',
    );
  }
}

function processFork(
  state: SimulationState,
  fork: ForkState,
  profile: SpeciesProfile,
  dt: number,
): void {
  const act = state.enzymeActivity;
  let reason: ForkStallReason | null = null;
  if (!isOn(act.helicase)) reason = 'helicase';
  else if (!isOn(act.leadingPolymerase)) reason = 'polymerase';
  else if (act.ssb < SSB_MIN_ACTIVITY) reason = 'ssb';

  const wasTensionStall = fork.stallReason === 'tension';
  const tensionLimit = wasTensionStall ? TENSION_RESUME : TENSION_STALL;
  if (!reason && fork.tension >= tensionLimit) reason = 'tension';

  const relief = TOPO_RELIEF_PER_SEC * clamp(act.topoisomerase, 0, 1);

  if (reason) {
    const changed = !fork.stalled || fork.stallReason !== reason;
    fork.stalled = true;
    fork.stallReason = reason;
    if (fork.tension > 0 && relief > 0) {
      fork.tension = Math.max(0, fork.tension - relief * dt);
    }
    if (changed) emit(state, `stall:${reason}`, stallMessage(profile, reason));
    return;
  }

  fork.stalled = false;
  fork.stallReason = null;

  const speed =
    profile.forkSpeedBpPerSec * clamp(act.helicase, 0, 1) * clamp(act.leadingPolymerase, 0, 1);
  const oldDistance = fork.distanceBp;
  const remaining = fork.totalDistanceBp - oldDistance;
  const dx = Math.min(speed * dt, remaining);
  if (dx <= 0) return;

  fork.tension = clamp(fork.tension + (TENSION_PER_SEC - relief) * dt, 0, TENSION_MAX);

  // گذاشتن پرایمر تازه و آغاز یک قطعهٔ اوکازاکی اگر قطعهٔ فعالی وجود ندارد
  if (fork.activeFragmentId == null && isOn(act.primase)) {
    const id = state.nextFragmentId++;
    const target = Math.min(profile.okazakiFragmentBp, Math.max(1, remaining));
    const fragment: OkazakiFragment = {
      id,
      forkId: fork.id,
      originIndex: fork.originIndex,
      direction: fork.direction,
      startPositionBp: fork.positionBp,
      targetLengthBp: target,
      synthesizedBp: 0,
      synthesisDone: false,
      primerRemoved: false,
      primerRemovalProgress: 0,
      gapFilledProgress: 0,
      ligated: false,
      ligationProgress: 0,
      createdAtTick: state.tick,
    };
    state.fragments.push(fragment);
    fork.activeFragmentId = id;
    fork.primedCount += 1;
    emit(
      state,
      'priming_started',
      state.speciesId === 'eukaryote'
        ? 'پریماز پرایمر کوتاه RNA را ساخت و Pol α سنتز DNA را از آن آغاز کرد.'
        : 'پریماز نخستین پرایمر RNA را ساخت و DNA polymerase III سنتز رشته را آغاز کرد.',
    );
  }

  fork.distanceBp = Math.min(fork.totalDistanceBp, oldDistance + dx);
  const origin = state.chromosome.originPositions[fork.originIndex] ?? 0;
  fork.positionBp = forkPositionAt(state.chromosome, origin, fork.direction, fork.distanceBp);
  if (state.chromosome.shape === 'linear' && fork.distanceBp >= fork.totalDistanceBp - 1e-9) {
    fork.positionBp = fork.direction === 'forward' ? state.chromosome.lengthBp : 0;
  }

  if (fork.activeFragmentId != null) {
    const fragment = state.fragments.find((item) => item.id === fork.activeFragmentId);
    if (fragment) {
      fragment.synthesizedBp = Math.min(fragment.targetLengthBp, fragment.synthesizedBp + dx);
      if (fragment.synthesizedBp >= fragment.targetLengthBp - 1e-9) {
        fragment.synthesizedBp = fragment.targetLengthBp;
        fragment.synthesisDone = true;
        fork.activeFragmentId = null;
      }
    }
  } else if (!isOn(act.primase)) {
    fork.laggingGapBp += dx;
    emit(state, 'stall:primerGap', blockedMessage(profile, state.speciesId, 'primerGap'));
  }
}

function processFragments(state: SimulationState, dt: number): void {
  const act = state.enzymeActivity;
  const gapFillActivity =
    state.speciesId === 'prokaryote' ? act.primerRemoval : act.laggingPolymerase;
  for (const fragment of state.fragments) {
    if (!fragment.synthesisDone) continue;
    if (!fragment.primerRemoved) {
      fragment.primerRemovalProgress = clamp(
        fragment.primerRemovalProgress + 1.2 * act.primerRemoval * dt,
        0,
        1,
      );
      if (fragment.primerRemovalProgress >= 1 - 1e-9) {
        fragment.primerRemovalProgress = 1;
        fragment.primerRemoved = true;
        emit(
          state,
          'primers_removed',
          state.speciesId === 'eukaryote'
            ? 'پرایمرهای RNA حذف شدند و با DNA جایگزین شدند.'
            : 'DNA polymerase I پرایمر RNA را حذف کرد و نوکلئوتیدهای DNA را جای آن گذاشت.',
        );
      }
    } else if (fragment.gapFilledProgress < 1) {
      fragment.gapFilledProgress = clamp(
        fragment.gapFilledProgress + 1.0 * gapFillActivity * dt,
        0,
        1,
      );
    } else if (!fragment.ligated) {
      fragment.ligationProgress = clamp(
        fragment.ligationProgress + 1.4 * act.ligase * dt,
        0,
        1,
      );
      if (fragment.ligationProgress >= 1 - 1e-9) {
        fragment.ligationProgress = 1;
        fragment.ligated = true;
        emit(
          state,
          'first_ligation',
          'DNA ligase نخستین شکاف بین قطعات اوکازاکی را بست.',
        );
      }
    }
  }
}

function processElongation(state: SimulationState, profile: SpeciesProfile, dt: number): void {
  for (const fork of state.forks) {
    processFork(state, fork, profile, dt);
  }
  processFragments(state, dt);

  const allForksDone = state.forks.every(
    (fork) => fork.distanceBp >= fork.totalDistanceBp - 1e-9,
  );
  if (!allForksDone) return;

  const act = state.enzymeActivity;
  const hasGap = state.forks.some((fork) => fork.laggingGapBp > 1e-9);
  const allSynthesized = state.fragments.every((fragment) => fragment.synthesisDone);
  if (hasGap || !allSynthesized) {
    state.blockedReason = 'primerGap';
    emit(state, 'stall:primerGap', blockedMessage(profile, state.speciesId, 'primerGap'));
    return;
  }
  if (state.fragments.some((fragment) => !fragment.primerRemoved)) {
    if (!isOn(act.primerRemoval)) {
      state.blockedReason = 'primerRemoval';
      emit(
        state,
        'stall:primerRemoval',
        blockedMessage(profile, state.speciesId, 'primerRemoval'),
      );
    } else {
      state.blockedReason = null;
    }
    return;
  }
  if (state.fragments.some((fragment) => fragment.gapFilledProgress < 1)) {
    const gapFillActivity = state.speciesId === 'prokaryote' ? act.primerRemoval : act.laggingPolymerase;
    if (!isOn(gapFillActivity)) {
      state.blockedReason = 'gapFill';
      emit(state, 'stall:gapFill', blockedMessage(profile, state.speciesId, 'gapFill'));
    } else {
      state.blockedReason = null;
    }
    return;
  }
  if (state.fragments.some((fragment) => !fragment.ligated)) {
    if (!isOn(act.ligase)) {
      state.blockedReason = 'ligation';
      emit(state, 'stall:ligation', blockedMessage(profile, state.speciesId, 'ligation'));
    } else {
      state.blockedReason = null;
    }
    return;
  }

  state.blockedReason = null;
  state.phase = 'termination';
  state.phaseProgress = 0;
  state.telomeraseProgress = 0;
  emit(
    state,
    'termination_started',
    state.speciesId === 'eukaryote'
      ? 'همهٔ چنگال‌ها به هم رسیدند و قطعات اوکازاکی کامل شدند؛ حالا تلومرها و تلومراز وارد عمل می‌شوند.'
      : 'دو چنگال در ناحیهٔ پایان به هم رسیدند؛ دو کروموزوم حلقوی درهم‌رفته آمادهٔ جداسازی‌اند.',
  );
}

function processTermination(state: SimulationState, profile: SpeciesProfile, dt: number): void {
  const act = state.enzymeActivity;

  if (state.speciesId === 'eukaryote') {
    const telomeraseActivity = clamp(act.telomerase, 0, 1);
    state.phaseProgress = Math.min(1, state.phaseProgress + dt / TERMINATION_SECONDS);
    state.telomeraseProgress = Math.min(
      1,
      state.telomeraseProgress + (telomeraseActivity * dt) / TERMINATION_SECONDS,
    );
    if (isOn(telomeraseActivity)) {
      emit(
        state,
        'telomerase_acting',
        'تلومراز با استفاده از قالب RNA خود انتهای ۳′ تلومرها را بلند کرد و رشتهٔ پسرو کامل شد.',
      );
    }
    if (state.phaseProgress < 1 - 1e-9) return;

    const loss = Math.round((1 - telomeraseActivity) * profile.endReplicationLossBp);
    if (state.telomereLengthsBp) {
      state.telomereLengthsBp = [
        Math.max(0, state.telomereLengthsBp[0] - loss),
        Math.max(0, state.telomereLengthsBp[1] - loss),
      ];
    }
    state.telomereLossBp = loss;
    state.generation += 1;
    state.blockedReason = null;
    state.phase = 'complete';
    state.phaseProgress = 1;
    if (loss > 0) {
      emit(
        state,
        'telomere_shortened',
        `تلومراز کافی نبود؛ هر تلومر ${faNum.format(loss)} جفت‌باز کوتاه شد و طول تلومر به ${faNum.format(
          state.telomereLengthsBp?.[0] ?? 0,
        )} جفت‌باز رسید.`,
      );
    } else {
      emit(
        state,
        'telomere_maintained',
        'تلومراز طول تلومرها را حفظ کرد؛ کروموزوم‌های دختر با تلومر کامل ساخته شدند.',
      );
    }
    emit(
      state,
      'replication_complete',
      'همانندسازی کروموزوم خطی کامل شد؛ دو کروموزوم دختر آماده‌اند.',
    );
    return;
  }

  // پروکاریوت: جداسازی کروموزوم‌های حلقوی درهم‌رفته به توپوایزومراز وابسته است
  if (!isOn(act.topoisomerase)) {
    state.blockedReason = 'decatenation';
    state.phaseProgress = Math.min(0.85, state.phaseProgress + dt / TERMINATION_SECONDS);
    emit(state, 'stall:decatenation', blockedMessage(profile, state.speciesId, 'decatenation'));
    return;
  }
  state.blockedReason = null;
  state.phaseProgress = Math.min(1, state.phaseProgress + dt / TERMINATION_SECONDS);
  if (state.phaseProgress < 1 - 1e-9) return;

  state.generation += 1;
  state.phase = 'complete';
  state.phaseProgress = 1;
  emit(
    state,
    'chromosomes_separated',
    'توپوایزومراز دو کروموزوم حلقوی درهم‌رفته را از هم جدا کرد.',
  );
  emit(
    state,
    'replication_complete',
    'همانندسازی کروموزوم حلقوی کامل شد؛ دو کروموزوم دختر آمادهٔ تقسیم سلولی‌اند.',
  );
}

/**
 * یک گام شبیه‌سازی قاعده‌محور. تابع خالص است: حالت ورودی تغییر نمی‌کند
 * و حالت جدید برگردانده می‌شود. برای dt دلخواه (ثانیهٔ شبیه‌سازی) کار می‌کند.
 */
export function stepSimulation(state: SimulationState, dtSec: number): SimulationState {
  if (state.phase === 'complete' || dtSec <= 0) return state;
  const profile = getProfile(state.speciesId);
  const next = cloneState(state);
  next.tick += 1;
  next.elapsedSec += dtSec;

  switch (next.phase) {
    case 'licensing':
      processLicensing(next, profile, dtSec);
      break;
    case 'initiation':
      processInitiation(next, profile, dtSec);
      break;
    case 'elongation':
      processElongation(next, profile, dtSec);
      break;
    case 'termination':
      processTermination(next, profile, dtSec);
      break;
    case 'complete':
      break;
  }
  return next;
}

/**
 * شبیه‌سازی را تا رسیدن به شرط دلخواه جلو می‌برد (برای ساخت صحنه‌های فصل‌ها و تست).
 * شرط به صورت تابعی از حالت جاری بررسی می‌شود.
 */
export function simulateUntil(
  initial: SimulationState,
  predicate: (state: SimulationState) => boolean,
  options: { dt?: number; maxSeconds?: number } = {},
): SimulationState {
  const dt = options.dt ?? 0.05;
  const maxSeconds = options.maxSeconds ?? 600;
  if (predicate(initial)) return initial;
  let state = initial;
  let elapsed = 0;
  while (elapsed < maxSeconds && state.phase !== 'complete') {
    state = stepSimulation(state, dt);
    elapsed += dt;
    if (predicate(state)) return state;
  }
  return state;
}

/** اجرای شبیه‌سازی برای مدت معین (ثانیهٔ شبیه‌سازی) */
export function simulateFor(
  initial: SimulationState,
  seconds: number,
  dt = 0.05,
): SimulationState {
  let state = initial;
  const steps = Math.ceil(seconds / dt);
  for (let i = 0; i < steps; i++) {
    if (state.phase === 'complete') break;
    state = stepSimulation(state, dt);
  }
  return state;
}

/** برمی‌گرداند که آیا آنزیم در این حالت مهار شده است */
export function isEnzymeInhibited(state: SimulationState, role: EnzymeRole): boolean {
  return state.enzymeActivity[role] < MIN_ACTIVITY;
}

/** تغییر فعالیت یک آنزیم (۰ = مهار کامل، ۱ = فعال) بدون تغییر حالت قبلی */
export function setEnzymeActivity(
  state: SimulationState,
  role: EnzymeRole,
  value: number,
): SimulationState {
  return {
    ...state,
    enzymeActivity: { ...state.enzymeActivity, [role]: clamp(value, 0, 1) },
  };
}
