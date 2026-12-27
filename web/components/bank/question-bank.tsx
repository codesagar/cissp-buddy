'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronRight } from 'lucide-react';
import type { CourseManifest, UnitSummary } from '../../lib/course/types';
import { practiceLessons, questionsOf } from '../../lib/bank/lessons.ts';
import type { BankSnapshot } from '../../lib/bank/store.ts';
import type { Bank, BankAttempt } from '../../lib/bank/types.ts';
import { useMedia } from '../use-media.ts';
import { BankQuestion } from './bank-question.tsx';
import { bankStore, practiceLink, useBank, useBankHistory } from './use-bank.ts';

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const lessonLink = (id: string) => `#/unit/${id}/understand`;

/** What these questions are, said wherever they appear. */
function Notice({ one }: { one?: boolean }) {
  return (
    <p className="bank-notice">
      {one ? 'Extra practice questions for this lesson.' : 'Extra practice questions for single lessons.'} AI wrote and checked them. No
      person with the CISSP has checked them, and they are not real exam questions. Your answers stay in this browser. They do not
      count toward {one ? 'the review of the lesson' : 'the review of a lesson'} or the numbers of the course.
    </p>
  );
}
function Unloaded({ failed, retry }: { failed: boolean; retry: () => void }) {
  return failed ? (
    <div className="course-empty compact">
      <p>The practice questions could not load. Your answers are untouched.</p>
      <button type="button" onClick={retry}>
        Try again
      </button>
    </div>
  ) : (
    <output className="course-empty compact">Opening the practice questions…</output>
  );
}
/** Said quietly: nothing is lost, but new answers do not last. */
function Unkept({ kept, crowded }: Pick<BankSnapshot, 'kept' | 'crowded'>) {
  if (crowded)
    return (
      <output className="bank-notice">
        Some saved answers cannot be read, and this browser has no space left to set them aside. All answers that can be read are here,
        and nothing was overwritten. New answers are not stored until there is space.
      </output>
    );
  return kept ? null : <output className="bank-notice">This browser does not store your answers. They last until you close this page.</output>;
}

/** The lessons with practice questions, domain by domain, each with how many it has and how many were answered. */
export function PracticeLessonList({ bank, attempts, manifest }: { bank: Bank; attempts: BankAttempt[]; manifest: CourseManifest }) {
  return (
    <>
      {practiceLessons(bank, manifest, attempts).map(({ domain, lessons }) => (
        <section key={domain.id} className={`bank-domain line-${domain.id}`} aria-labelledby={`bank-domain-${domain.id}`}>
          <h3 id={`bank-domain-${domain.id}`}>
            <span className="line-bullet">
              <span className="sr-only">Domain </span>
              {domain.id}
            </span>
            {domain.name}
          </h3>
          <div className="practice-domain-list">
            {lessons.map(({ id, title, objective, questions, answered }) => (
              <a key={id} href={practiceLink(id)}>
                <span className="bank-objective">
                  <span className="sr-only">Objective </span>
                  {objective}
                </span>
                <div>
                  <p>{title}</p>
                  <small>
                    {count(questions, 'question')} · {answered} answered
                  </small>
                </div>
                <ArrowRight size={18} aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
/** On the Practice page: closed until somebody wants it, and the questions are fetched only then. */
export function PracticeQuestions({ manifest }: { manifest: CourseManifest }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="practice-domains bank-lessons" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Extra practice questions by lesson</summary>
      <Notice />
      {open && <OpenList manifest={manifest} />}
    </details>
  );
}
function OpenList({ manifest }: { manifest: CourseManifest }) {
  const loading = useBank(),
    { history, kept, crowded } = useBankHistory();
  return (
    <>
      <Unkept kept={kept} crowded={crowded} />
      {loading.bank ? (
        <PracticeLessonList bank={loading.bank} attempts={history.attempts} manifest={manifest} />
      ) : (
        <Unloaded failed={loading.failed} retry={loading.retry} />
      )}
    </>
  );
}

/** What came of one time through the questions. It counts these answers and says nothing about the exam. */
export function RunEnd({ given, lesson, onAgain }: { given: BankAttempt[]; lesson: { href: string }; onAgain: () => void }) {
  const right = given.filter(({ correct }) => correct).length,
    assisted = given.filter((one) => one.assisted).length;
  const heading = useRef<HTMLHeadingElement>(null);
  // The button that led here is gone, so the reading place moves here.
  useEffect(() => heading.current?.focus(), []);
  return (
    <div className="course-empty compact bank-end">
      <h2 tabIndex={-1} ref={heading}>
        You answered {count(given.length, 'question')}.
      </h2>
      <p>{[`${right} right`, `${given.length - right} not right`, assisted && `${assisted} with the hint`].filter(Boolean).join(' · ')}</p>
      <p>These answers do not change the review of the lesson.</p>
      <div className="bank-ways">
        <a className="course-primary" href={lesson.href}>
          Back to the lesson
          <ArrowRight size={18} aria-hidden="true" />
        </a>
        <button type="button" className="text-button" onClick={onAgain}>
          Go through them again
        </button>
        <a className="text-button" href="#/practice">
          Practice &amp; review
        </a>
      </div>
    </div>
  );
}
type RunProps = { bank: Bank; unit: UnitSummary; snapshot: BankSnapshot; reduced: boolean; onAgain: () => void };
/** All practice questions of one lesson, one after the other, in the order of the file, whatever was answered before. */
export function LessonRun({ bank, unit, snapshot, reduced, onAgain }: RunProps) {
  const { attempts, hinted } = snapshot.history;
  const queue = questionsOf(bank.questions, unit.id);
  // The answers of this time through, and the place of the question on the page.
  const [given, setGiven] = useState<BankAttempt[]>([]),
    [at, setAt] = useState(0);
  const lesson = { href: lessonLink(unit.id), title: unit.title };
  const question = queue[at];
  if (!question) return <RunEnd given={given} lesson={lesson} onAgain={onAgain} />;
  const current = given.find(({ questionId }) => questionId === question.id) || null;
  // The answer of this time does not count as an earlier one.
  const before = attempts.some(({ id, questionId, version }) => questionId === question.id && version === question.version && id !== current?.id);
  const name = `Question ${at + 1} of ${queue.length}`;
  return (
    <BankQuestion
      question={question}
      name={name}
      note={before ? 'answered before' : undefined}
      given={current}
      hinted={hinted.includes(question.id)}
      ideas={question.items.flatMap((id) => bank.items.find((item) => item.id === id)?.name || [])}
      lesson={lesson}
      nextLabel={at + 1 < queue.length ? 'Next question' : 'Finish'}
      reduced={reduced}
      onHint={() => bankStore.openHint(question.id)}
      onAnswer={(index) => {
        if (current || !question.options[index]) return;
        const saved = bankStore.answer({
          id: crypto.randomUUID(),
          questionId: question.id,
          version: question.version,
          selected: index,
          correct: index === question.correctIndex,
        });
        setGiven((all) => [...all, saved]);
      }}
      onNext={() => current && setAt(at + 1)}
    />
  );
}
/** The page behind `#/practice/bank/<lesson>`: the practice questions of that lesson. */
export function LessonPractice({ unit, reducedMotion }: { unit: UnitSummary; reducedMotion: boolean }) {
  const loading = useBank(),
    snapshot = useBankHistory(),
    [round, setRound] = useState(0),
    system = useMedia('(prefers-reduced-motion: reduce)');
  const page = useRef<HTMLDivElement>(null);
  // The button that started another time through is gone, so the reading place moves to the first question.
  useEffect(() => {
    if (round) page.current?.querySelector<HTMLElement>('.bank-question h2')?.focus();
  }, [round]);
  const { bank } = loading;
  const has = bank ? questionsOf(bank.questions, unit.id).length : 0;
  return (
    <div className={`bank-page line-${unit.domainId}`} ref={page}>
      <div className="course-breadcrumb">
        <a href="#/practice">Practice</a>
        <ChevronRight size={16} aria-hidden="true" />
        <span>Extra practice questions</span>
      </div>
      <div className="unit-heading">
        <h1>
          <span className="line-bullet is-objective">
            <span className="sr-only">Objective </span>
            {unit.objectiveIds[0]}
          </span>
          {unit.title}
        </h1>
      </div>
      {!bank ? (
        <Unloaded failed={loading.failed} retry={loading.retry} />
      ) : !has ? (
        <div className="course-empty compact">
          <p>This lesson has no extra practice questions.</p>
          <div className="bank-ways">
            <a className="course-primary" href={lessonLink(unit.id)}>
              Open the lesson
            </a>
            <a className="text-button" href="#/practice">
              Practice &amp; review
            </a>
          </div>
        </div>
      ) : (
        <>
          <Notice one />
          <Unkept kept={snapshot.kept} crowded={snapshot.crowded} />
          <p className="bank-back">
            <a href={lessonLink(unit.id)}>Read the lesson</a>
          </p>
          <LessonRun key={round} bank={bank} unit={unit} snapshot={snapshot} reduced={reducedMotion || system} onAgain={() => setRound((n) => n + 1)} />
        </>
      )}
    </div>
  );
}
