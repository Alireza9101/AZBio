import { useCallback, useState } from 'react';
import {
  CHAPTERS,
  SPECIES_ORDER,
  createChapterState,
  createSimulationState,
  getProfile,
} from './engine';
import type { EnzymeRole, SpeciesId } from './engine';
import { ChromosomeMap } from './components/ChromosomeMap';
import { Helix3D } from './components/Helix3D';
import { NarrativePanel } from './components/NarrativePanel';
import { SandboxPanel } from './components/SandboxPanel';
import { SimulationView } from './components/SimulationView';
import { useSimulation } from './hooks/useSimulation';
import { fa } from './lib/format';
import { ENZYME_ROLE_LABELS, PHASE_LABELS } from './lib/labels';

type Mode = 'narrative' | 'sandbox';

const INITIAL_COMPLETED: Record<SpeciesId, string[]> = {
  eukaryote: [],
  prokaryote: [],
};

const MODE_TABS: ReadonlyArray<{ id: Mode; title: string; sub: string }> = [
  { id: 'narrative', title: 'حالت داستانی', sub: 'فصل‌به‌فصل، گام‌به‌گام و با پرسش پایانی' },
  { id: 'sandbox', title: 'آزمایشگاه مهار آنزیم', sub: 'آنزیم‌ها را خاموش و روشن کن و پیامدش را ببین' },
];

export default function App() {
  const [speciesId, setSpeciesId] = useState<SpeciesId>('eukaryote');
  const [mode, setMode] = useState<Mode>('narrative');
  const [chapterId, setChapterId] = useState<string>(CHAPTERS.eukaryote[0]!.id);
  const [completed, setCompleted] = useState<Record<SpeciesId, string[]>>(INITIAL_COMPLETED);

  const controller = useSimulation(() =>
    createChapterState('eukaryote', CHAPTERS.eukaryote[0]!.id),
  );
  const loadScene = controller.load;

  const profile = getProfile(speciesId);
  const chapters = CHAPTERS[speciesId];
  const chapterIndex = Math.max(
    0,
    chapters.findIndex((item) => item.id === chapterId),
  );
  const chapter = chapters[chapterIndex]!;
  const { state } = controller;

  const handleSpeciesChange = (next: SpeciesId) => {
    if (next === speciesId) return;
    setSpeciesId(next);
    if (mode === 'narrative') {
      const first = CHAPTERS[next][0]!;
      setChapterId(first.id);
      loadScene(createChapterState(next, first.id), { autoPlay: false });
    } else {
      loadScene(createSimulationState(next), { autoPlay: false });
    }
  };

  const handleModeChange = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    if (next === 'sandbox') {
      loadScene(createSimulationState(speciesId), { autoPlay: false });
    } else {
      loadScene(createChapterState(speciesId, chapter.id), { autoPlay: false });
    }
  };

  const handleSelectChapter = (id: string) => {
    setChapterId(id);
    loadScene(createChapterState(speciesId, id), { autoPlay: false });
  };

  const handleNextChapter = () => {
    const next = chapters[chapterIndex + 1];
    if (!next) return;
    setChapterId(next.id);
    loadScene(createChapterState(speciesId, next.id), { autoPlay: false });
  };

  const handleCompleteChapter = useCallback(
    (id: string) => {
      setCompleted((previous) => {
        const list = previous[speciesId];
        if (list.includes(id)) return previous;
        return { ...previous, [speciesId]: [...list, id] };
      });
    },
    [speciesId],
  );

  const handleResetScene = () => {
    if (mode === 'narrative') {
      loadScene(createChapterState(speciesId, chapter.id), { autoPlay: false });
    } else {
      loadScene(createSimulationState(speciesId), { autoPlay: false });
    }
  };

  const handleSetEnzyme = (role: EnzymeRole, active: boolean) => {
    controller.setEnzymeActive(role, active);
  };

  const facts: Array<{ label: string; value: string }> = [
    {
      label: 'شکل کروموزوم',
      value: profile.chromosomeShape === 'linear' ? 'خطی' : 'حلقوی',
    },
    { label: 'طول ژنوم', value: `${fa(profile.genomeLengthBp)} جفت‌باز` },
    { label: 'مبدأهای همانندسازی', value: fa(profile.originCount) },
    {
      label: 'تلومر',
      value: profile.telomere
        ? `${profile.telomere.repeat} · ${fa(profile.telomere.lengthBp)} جفت‌باز در هر سر`
        : 'ندارد (کروموزوم حلقوی)',
    },
    {
      label: 'تلومراز',
      value: profile.telomerase.present ? 'فعال · دارای قالب RNA خود' : 'غایب',
    },
    { label: 'قطعهٔ اوکازاکی', value: `حدود ${fa(profile.okazakiFragmentBp)} جفت‌باز` },
    { label: 'طول پرایمر RNA', value: `${fa(profile.primerLengthNt)} نوکلئوتید` },
    { label: 'چنگال‌های آغازین', value: `${fa(state.forks.length)} چنگال` },
  ];

  const sceneLabel =
    mode === 'narrative'
      ? `فصل ${fa(chapter.number)} · ${chapter.title}`
      : `آزمایشگاه · ${profile.nameFa}`;
  const resetLabel = mode === 'narrative' ? 'بازنشانی صحنهٔ فصل' : 'آزمایش تازه';

  return (
    <div className="app-shell">
      <div className="bg-orb bg-orb-teal" aria-hidden="true" />
      <div className="bg-orb bg-orb-violet" aria-hidden="true" />

      <header className="topbar">
        <div className="brand">
          <BrandMark />
          <div>
            <h1 className="brand-name">AZBio</h1>
            <p className="brand-tagline">آزمایشگاه تعاملی همانندسازی DNA</p>
          </div>
        </div>
        <span className="version-pill">نسخهٔ کامل · ۱.۰</span>
      </header>

      <main className="page">
        <section className="hero">
          <div className="hero-text">
            <p className="eyebrow">شبیه‌سازی زیستی · یوکاریوت و پروکاریوت</p>
            <h2>از تلومر تا چنگال همانندسازی، قدم‌به‌قدم و قابل مشاهده</h2>
            <p className="lead">
              AZBio یک آزمایشگاه شبیه‌سازی همانندسازی DNA است: در حالت داستانی فصل‌ها را
              گام‌به‌گام دنبال کن، در آزمایشگاه آنزیم‌ها را مهار کن و پیامدش را ببین؛ همه‌چیز روی
              یک کروموزوم خطی (یوکاریوت) یا حلقوی (پروکاریوت).
            </p>
          </div>

          <div className="species-switch" role="group" aria-label="انتخاب گونه">
            {SPECIES_ORDER.map((id) => {
              const item = getProfile(id);
              const isActive = id === speciesId;
              return (
                <button
                  key={id}
                  type="button"
                  className={`species-button${isActive ? ' is-active' : ''}`}
                  aria-pressed={isActive}
                  onClick={() => handleSpeciesChange(id)}
                >
                  <span className="species-fa">{item.nameFa}</span>
                  <span className="species-en" dir="ltr">
                    {item.nameEn}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <nav className="mode-tabs" aria-label="حالت کار">
          {MODE_TABS.map((tab) => {
            const isActive = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={`mode-tab${isActive ? ' is-active' : ''}`}
                aria-pressed={isActive}
                onClick={() => handleModeChange(tab.id)}
              >
                <span className="mode-tab-title">{tab.title}</span>
                <span className="mode-tab-sub">{tab.sub}</span>
              </button>
            );
          })}
        </nav>

        <div className="workspace-grid">
          <SimulationView
            controller={controller}
            sceneLabel={sceneLabel}
            resetLabel={resetLabel}
            onReset={handleResetScene}
          />

          <div className="side-column">
            {mode === 'narrative' ? (
              <NarrativePanel
                speciesId={speciesId}
                profile={profile}
                chapters={chapters}
                chapter={chapter}
                chapterIndex={chapterIndex}
                completedIds={completed[speciesId]}
                onSelectChapter={handleSelectChapter}
                onNextChapter={handleNextChapter}
                onCompleteChapter={handleCompleteChapter}
              />
            ) : (
              <SandboxPanel speciesId={speciesId} state={state} onSetEnzyme={handleSetEnzyme} />
            )}
          </div>
        </div>

        <section className="overview-grid" aria-label="نقشهٔ کروموزوم و مشخصات">
          <article className="card chromosome-card" aria-labelledby="map-title">
            <div className="card-head">
              <div>
                <h3 id="map-title">نقشهٔ زندهٔ کروموزوم</h3>
                <p className="card-sub">
                  {profile.chromosomeShape === 'linear'
                    ? 'کروموزوم خطی با کلاهک‌های تلومری و چند مبدأ همانندسازی'
                    : 'کروموزوم حلقوی با یک مبدأ همانندسازی و ناحیهٔ پایان'}
                </p>
              </div>
              <span className="badge badge-phase">مرحله: {PHASE_LABELS[state.phase]}</span>
            </div>

            <ChromosomeMap
              chromosome={state.chromosome}
              speciesNameFa={profile.nameFa}
              simulation={state}
            />

            <dl className="fact-grid">
              {facts.map((fact) => (
                <div className="fact" key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          </article>

          <div className="overview-side">
            <article className="card inset-card" aria-labelledby="inset-title">
              <div className="card-head">
                <div>
                  <h3 id="inset-title">اینست سه‌بعدی مارپیچ</h3>
                  <p className="card-sub">
                    {profile.chromosomeShape === 'linear'
                      ? 'مارپیچ خطی DNA یوکاریوتی — تزئینی'
                      : 'مارپیچ حلقوی DNA پروکاریوتی — تزئینی'}
                  </p>
                </div>
              </div>
              <div className="inset-frame">
                <Helix3D speciesId={speciesId} />
              </div>
            </article>

            <article className="card enzyme-card" aria-labelledby="enzymes-title">
              <div className="card-head">
                <div>
                  <h3 id="enzymes-title">آنزیم‌ها و عوامل {profile.nameFa}</h3>
                  <p className="card-sub">نام واقعی هر نقش در این گونه</p>
                </div>
              </div>
              <ul className="enzyme-list">
                {(Object.keys(ENZYME_ROLE_LABELS) as EnzymeRole[]).map((role) => (
                  <li key={role}>
                    <span className="enzyme-role">{ENZYME_ROLE_LABELS[role]}</span>
                    <span className="enzyme-name" dir="ltr">
                      {profile.enzymes[role]}
                    </span>
                  </li>
                ))}
              </ul>
            </article>
          </div>
        </section>
      </main>

      <footer className="footer">
        <p>
          <strong>AZBio</strong> — آزمایشگاه تعاملی همانندسازی DNA · موتور قاعده‌محور و قطعی،
          محاسبات به‌صورت محلی و بدون بک‌اند
        </p>
      </footer>
    </div>
  );
}

function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0b1220" />
      <g fill="none" strokeLinecap="round" strokeWidth="4">
        <path d="M22 10c0 11 20 11 20 22s-20 11-20 22" stroke="#2dd4bf" />
        <path d="M42 10c0 11-20 11-20 22s20 11 20 22" stroke="#f472b6" />
      </g>
      <g stroke="#fbbf24" strokeWidth="3" strokeLinecap="round">
        <path d="M26 17h12" />
        <path d="M26 32h12" />
        <path d="M26 47h12" />
      </g>
    </svg>
  );
}
