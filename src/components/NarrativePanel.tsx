import { useState } from 'react';
import type { Chapter, ChapterQuiz, SpeciesId } from '../engine';
import type { SpeciesProfile } from '../engine';
import { fa } from '../lib/format';
import { TelomereLab } from './TelomereLab';

interface NarrativePanelProps {
  speciesId: SpeciesId;
  profile: SpeciesProfile;
  chapters: Chapter[];
  chapter: Chapter;
  chapterIndex: number;
  completedIds: readonly string[];
  onSelectChapter: (chapterId: string) => void;
  onNextChapter: () => void;
  onCompleteChapter: (chapterId: string) => void;
}

/**
 * ستون حالت داستانی: فهرست فصل‌ها، روایت گام‌به‌گام (نمایش تدریجی نکات کلیدی)
 * و پرسش چهارگزینه‌ای پایان فصل. با تغییر فصل، وضعیت درونی بازنشانی می‌شود.
 */
export function NarrativePanel({
  speciesId,
  profile,
  chapters,
  chapter,
  chapterIndex,
  completedIds,
  onSelectChapter,
  onNextChapter,
  onCompleteChapter,
}: NarrativePanelProps) {
  const completedCount = chapters.filter((item) => completedIds.includes(item.id)).length;
  const allDone = completedCount === chapters.length;

  return (
    <>
      <section className="card chapter-nav-card" aria-labelledby="chapter-list-title">
        <div className="card-head">
          <div>
            <h3 id="chapter-list-title">فصل‌های {profile.nameFa}</h3>
            <p className="card-sub">
              {fa(chapters.length)} فصل · {fa(completedCount)} فصل کامل‌شده
            </p>
          </div>
          <span className={`badge ${allDone ? 'badge-done' : 'badge-muted'}`}>
            {allDone ? 'همه کامل شد' : `${fa(completedCount)} از ${fa(chapters.length)}`}
          </span>
        </div>

        <ol className="chapter-list">
          {chapters.map((item) => {
            const isSelected = item.id === chapter.id;
            const isDone = completedIds.includes(item.id);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className={`chapter-item${isSelected ? ' is-active' : ''}${isDone ? ' is-done' : ''}`}
                  aria-pressed={isSelected}
                  aria-current={isSelected ? 'step' : undefined}
                  onClick={() => onSelectChapter(item.id)}
                >
                  <span className="chapter-number">{isDone ? '✓' : fa(item.number)}</span>
                  <span className="chapter-title">{item.title}</span>
                </button>
              </li>
            );
          })}
        </ol>

        {allDone ? (
          <p className="completion-note">
            همهٔ فصل‌های {profile.nameFa} را کامل کردی. حالا در حالت آزمایشگاه می‌توانی هر آنزیم را
            مهار کنی و پیامدش را ببینی.
          </p>
        ) : null}
      </section>

      <section className="card chapter-stage-card" aria-live="polite">
        <ChapterRunner
          key={`${speciesId}-${chapter.id}`}
          chapter={chapter}
          chapterIndex={chapterIndex}
          chaptersCount={chapters.length}
          isCompleted={completedIds.includes(chapter.id)}
          onCompleteChapter={onCompleteChapter}
          onNextChapter={onNextChapter}
        />
      </section>
    </>
  );
}

interface ChapterRunnerProps {
  chapter: Chapter;
  chapterIndex: number;
  chaptersCount: number;
  isCompleted: boolean;
  onCompleteChapter: (chapterId: string) => void;
  onNextChapter: () => void;
}

function ChapterRunner({
  chapter,
  chapterIndex,
  chaptersCount,
  isCompleted,
  onCompleteChapter,
  onNextChapter,
}: ChapterRunnerProps) {
  const total = chapter.keyPoints.length;
  const [revealed, setRevealed] = useState(1);
  const stepsDone = revealed >= total;
  const hasNext = chapterIndex < chaptersCount - 1;

  return (
    <>
      <p className="eyebrow">
        فصل {fa(chapter.number)} از {fa(chaptersCount)} · روایت گام‌به‌گام
      </p>
      <h3 className="chapter-stage-title">{chapter.title}</h3>
      <p className="chapter-summary">{chapter.summary}</p>

      <ol className="story-steps" aria-label="گام‌های روایت">
        {chapter.keyPoints.slice(0, revealed).map((point, index) => (
          <li
            key={point}
            className={`story-step${index === revealed - 1 ? ' is-current' : ''}`}
          >
            <span className="story-step-index">{fa(index + 1)}</span>
            <p>{point}</p>
          </li>
        ))}
      </ol>

      {!stepsDone ? (
        <div className="story-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setRevealed((count) => Math.min(total, count + 1))}
          >
            گام بعدی روایت
          </button>
          <span className="story-progress">
            گام {fa(revealed)} از {fa(total)}
          </span>
        </div>
      ) : (
        <QuizBox
          quiz={chapter.quiz}
          isCompleted={isCompleted}
          hasNext={hasNext}
          onCorrect={() => onCompleteChapter(chapter.id)}
          onNextChapter={onNextChapter}
        />
      )}

      <div className="player-chips" aria-label="عوامل کلیدی این فصل">
        {chapter.players.map((player) => (
          <span className="chip" key={player} dir="auto">
            {player}
          </span>
        ))}
      </div>

      {chapter.preset.focus === 'telomere-lab' ? <TelomereLab /> : null}
    </>
  );
}

interface QuizBoxProps {
  quiz: ChapterQuiz;
  isCompleted: boolean;
  hasNext: boolean;
  onCorrect: () => void;
  onNextChapter: () => void;
}

function QuizBox({ quiz, isCompleted, hasNext, onCorrect, onNextChapter }: QuizBoxProps) {
  const [solved, setSolved] = useState(isCompleted);
  const [wrong, setWrong] = useState<number[]>([]);
  const [picked, setPicked] = useState<number | null>(null);

  const choose = (index: number) => {
    if (solved) return;
    setPicked(index);
    if (index === quiz.correctIndex) {
      setSolved(true);
      onCorrect();
    } else if (!wrong.includes(index)) {
      setWrong((list) => [...list, index]);
    }
  };

  return (
    <div className={`quiz-box${solved ? ' is-solved' : ''}`}>
      <div className="quiz-head">
        <span className="quiz-tag">پرسش پایان فصل</span>
        {solved ? <span className="quiz-done-tag">پاسخ درست ✓</span> : null}
      </div>
      <p className="quiz-question">{quiz.question}</p>

      <div className="quiz-options">
        {quiz.options.map((option, index) => {
          const isWrong = wrong.includes(index);
          const isRight = solved && index === quiz.correctIndex;
          return (
            <button
              key={option}
              type="button"
              disabled={solved}
              className={`quiz-option${isRight ? ' is-correct' : ''}${isWrong ? ' is-wrong' : ''}${
                picked === index && !solved ? ' is-picked' : ''
              }`}
              onClick={() => choose(index)}
            >
              <span className="quiz-option-mark">{fa(index + 1)}</span>
              <span className="quiz-option-text" dir="auto">
                {option}
              </span>
            </button>
          );
        })}
      </div>

      {wrong.length > 0 && !solved ? (
        <p className="quiz-feedback is-wrong" role="status">
          این گزینه درست نیست؛ دوباره فکر کن و گزینهٔ دیگری را انتخاب کن.
        </p>
      ) : null}

      {solved ? (
        <div className="quiz-feedback is-correct" role="status">
          <p>
            <strong>توضیح:</strong> {quiz.explanation}
          </p>
          {hasNext ? (
            <button type="button" className="btn btn-primary" onClick={onNextChapter}>
              رفتن به فصل بعدی
            </button>
          ) : (
            <p className="quiz-end-note">
              این آخرین فصل این گونه بود؛ حالا در حالت آزمایشگاه آنزیم‌ها را مهار کن و پیامدش را
              ببین.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
