import { useMemo } from 'react';
import {
  ENZYME_ROLES,
  activeLimitingEnzymes,
  getProfile,
  getReplicationProgress,
  isEnzymeInhibited,
} from '../engine';
import type { EnzymeRole, SimulationState, SpeciesId } from '../engine';
import { fa, faPercent } from '../lib/format';
import {
  BLOCKER_LABELS,
  ENZYME_INHIBIT_HINTS,
  ENZYME_ROLE_LABELS,
  PHASE_LABELS,
} from '../lib/labels';

interface SandboxPanelProps {
  speciesId: SpeciesId;
  state: SimulationState;
  onSetEnzyme: (role: EnzymeRole, active: boolean) => void;
}

/**
 * حالت آزمایشگاه: خاموش/روشن کردن هر آنزیم و مشاهدهٔ زندهٔ پیامد آن
 * روی چنگال، قطعات اوکازاکی، تلومر و رویدادها.
 */
export function SandboxPanel({ speciesId, state, onSetEnzyme }: SandboxPanelProps) {
  const profile = getProfile(speciesId);
  const progress = getReplicationProgress(state);
  const limiting = activeLimitingEnzymes(state);
  const maxTension = state.forks.reduce((max, fork) => Math.max(max, fork.tension), 0);
  const stalledForks = state.forks.filter((fork) => fork.stalled);

  const fragmentStats = useMemo(() => {
    const total = state.fragments.length;
    const synthesized = state.fragments.filter((fragment) => fragment.synthesisDone).length;
    const primerRemoved = state.fragments.filter((fragment) => fragment.primerRemoved).length;
    const gapFilled = state.fragments.filter((fragment) => fragment.gapFilledProgress >= 1).length;
    const ligated = state.fragments.filter((fragment) => fragment.ligated).length;
    return { total, synthesized, primerRemoved, gapFilled, ligated };
  }, [state.fragments]);

  return (
    <>
      <section className="card sandbox-card" aria-labelledby="sandbox-title">
        <div className="card-head">
          <div>
            <h3 id="sandbox-title">مهار آنزیم‌ها</h3>
            <p className="card-sub">
              هر آنزیم را خاموش کن و پیامدش را زنده روی چنگال و گزارش رویدادها ببین. دوباره روشنش
              کن تا ببینی ادامه می‌دهد یا نه.
            </p>
          </div>
        </div>

        <ul className="enzyme-toggle-list">
          {ENZYME_ROLES.map((role) => {
            const exists = role !== 'telomerase' || profile.telomerase.present;
            const active = !isEnzymeInhibited(state, role);
            return (
              <li key={role} className={`enzyme-toggle${exists && !active ? ' is-inhibited' : ''}`}>
                <div className="enzyme-toggle-text">
                  <span className="enzyme-toggle-role">{ENZYME_ROLE_LABELS[role]}</span>
                  <span className="enzyme-toggle-name" dir="ltr">
                    {profile.enzymes[role]}
                  </span>
                  <span className="enzyme-toggle-hint">
                    {exists ? ENZYME_INHIBIT_HINTS[role] : 'کروموزوم حلقوی انتهای آزاد ندارد؛ تلومراز موضوعیت ندارد.'}
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={exists && active}
                  aria-label={`${active ? 'مهار' : 'فعال‌سازی'} ${ENZYME_ROLE_LABELS[role]}`}
                  className={`switch${exists && active ? ' is-on' : ''}${!exists ? ' is-disabled' : ''}`}
                  disabled={!exists}
                  onClick={() => onSetEnzyme(role, !active)}
                >
                  <span className="switch-track" aria-hidden="true">
                    <span className="switch-thumb" />
                  </span>
                  <span className="switch-label">
                    {!exists ? 'ناموجود' : active ? 'فعال' : 'مهار'}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card readout-card" aria-labelledby="readout-title">
        <div className="card-head">
          <div>
            <h3 id="readout-title">خوانش‌های زندهٔ آزمایش</h3>
            <p className="card-sub">وضعیت لحظه‌ای موتور شبیه‌سازی</p>
          </div>
          <span className={`badge ${state.phase === 'complete' ? 'badge-done' : 'badge-phase'}`}>
            {PHASE_LABELS[state.phase]}
          </span>
        </div>

        <dl className="readout-grid">
          <div className="readout">
            <dt>پیشرفت همانندسازی</dt>
            <dd>
              {faPercent(progress.fraction)} · {fa(progress.replicatedBp)} / {fa(state.chromosome.lengthBp)} جفت‌باز
            </dd>
          </div>
          <div className="readout">
            <dt>بیشترین فشار پیچش</dt>
            <dd>
              {fa(Math.round(maxTension))} از ۱۰۰
              {maxTension >= 32 ? ' · چنگال متوقف شد' : ' · در محدودهٔ مجاز'}
            </dd>
          </div>
          <div className="readout">
            <dt>چنگال‌های متوقف</dt>
            <dd>
              {fa(stalledForks.length)} از {fa(state.forks.length)}
              {stalledForks.length > 0
                ? ` · ${stalledForks.filter((fork) => fork.laggingGapBp > 1e-6).length > 0 ? 'شکاف بدون پرایمر دارد' : 'منتظر رفع مهار'}`
                : ''}
            </dd>
          </div>
          <div className="readout">
            <dt>قطعات اوکازاکی (سنتز / حذف پرایمر / پر شدن شکاف / اتصال)</dt>
            <dd>
              {fa(fragmentStats.total)} کل · {fa(fragmentStats.synthesized)} سنتز ·{' '}
              {fa(fragmentStats.primerRemoved)} حذف پرایمر · {fa(fragmentStats.gapFilled)} پر شدن شکاف ·{' '}
              {fa(fragmentStats.ligated)} متصل
            </dd>
          </div>
          <div className="readout">
            <dt>وضعیت پایان / توقف</dt>
            <dd className={state.blockedReason ? 'is-danger-text' : ''}>
              {state.blockedReason ? BLOCKER_LABELS[state.blockedReason] : 'مانعی وجود ندارد'}
            </dd>
          </div>
          {state.telomereLengthsBp ? (
            <div className="readout">
              <dt>تلومرها (سر چپ / سر راست)</dt>
              <dd>
                {fa(state.telomereLengthsBp[0])} / {fa(state.telomereLengthsBp[1])} جفت‌باز
                {state.telomereLossBp > 0
                  ? ` · کوتاه‌شدن این دور: ${fa(state.telomereLossBp)} جفت‌باز`
                  : ' · حفظ‌شده'}
              </dd>
            </div>
          ) : (
            <div className="readout">
              <dt>تلومر</dt>
              <dd>ندارد؛ کروموزوم حلقوی است</dd>
            </div>
          )}
          <div className="readout">
            <dt>نسل همانندسازی‌شده</dt>
            <dd>{fa(state.generation)}</dd>
          </div>
        </dl>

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
      </section>
    </>
  );
}
