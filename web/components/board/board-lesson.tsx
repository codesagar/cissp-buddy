'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { LessonGuide } from '../../lib/course/guide';
import { emptyDraft, rewrittenSince } from '../../lib/course/learner-state.ts';
import type { AnswerDraft, LearnerState, UnitPosition } from '../../lib/course/learner-state.ts';
import { splitPrompt } from '../../lib/course/questions.ts';
import { revealPart } from '../../lib/course/reveal.ts';
import type { TeachingCheck, TeachingModel } from '../../lib/course/types';
import { mapPicture, storyPictures } from '../../lib/board/scene.ts';
import { isQuestion } from '../../lib/board/types.ts';
import type { BoardLesson as Board, Picture } from '../../lib/board/types.ts';
import { useMedia } from '../use-media.ts';
import { BoardPicture, BoardStill, quietCorner } from './board-picture.tsx';
import { MemoryMap } from './memory-map.tsx';
import {
  END,
  inSight,
  keyMove,
  lastOpen,
  mapAt,
  notesOf,
  settledQuestions,
  shownKey,
  storyAt,
  storyPages,
  strayHit,
  swipeMove,
} from './pages.ts';
import type { Asked, Part, Touch } from './pages.ts';
import { readingStatus } from './progress.ts';
import type { Read, Reading } from './progress.ts';
import { Mark, Marked } from './parts.tsx';

/** From short to long: everything on one page, the ideas one by one, a case. Then the review. */
export type BoardView = 'map' | 'ideas' | 'story' | 'review';
const viewNames: Record<BoardView, string> = { map: 'Memory map', ideas: 'Key ideas', story: 'Story', review: 'Review' };
const views: BoardView[] = ['map', 'ideas', 'story', 'review'];

const says = { done: 'Done', begun: 'Started', open: 'Not yet', due: 'Required' };
/** A shape for each status besides its color: a check mark, a ring that fills, or an exclamation mark. */
function TabSign({ state, share = 0 }: { state: keyof typeof says; share?: number }) {
  return (
    <svg className="tab-sign" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle className="tab-disc" cx="12" cy="12" r="10" />
      {state === 'done' && <path d="M7 12.5l3.6 3.6L17.2 8.6" />}
      {state === 'due' && <path d="M12 6.6v6.6M12 17.1v.1" />}
      {share > 0 && <circle className="tab-share" cx="12" cy="12" r="5" strokeDasharray={`${(share * 10 * Math.PI).toFixed(1)} 99`} transform="rotate(-90 12 12)" />}
    </svg>
  );
}
/** The four parts of a lesson. Each opens at any time and shows how far it is. Only the review has to be done. */
export function LessonTabs({
  lesson,
  teaching,
  view,
  position,
  reviewed,
  onOpen,
}: {
  lesson: Pick<Board, 'page' | 'map'>;
  teaching: Pick<TeachingModel, Asked>;
  view: BoardView;
  position?: UnitPosition;
  /** The question of the review has been answered. */
  reviewed: boolean;
  onOpen: (view: BoardView) => void;
}) {
  const screens = lesson.map.steps.length - 1;
  return (
    <nav className="lesson-tabs" aria-label="Parts of the lesson">
      {views.filter((name) => name !== 'ideas' || lesson.page).map((name) => {
        const { state, seen } =
          name === 'review'
            ? { state: reviewed ? ('done' as const) : ('due' as const), seen: 0 }
            : readingStatus(position, teaching, name);
        // Screens that a new version of the lesson no longer has do not count.
        const read = name === 'ideas' ? Math.min(seen, screens - 1) : 0;
        return (
          <button
            key={name}
            type="button"
            className={`is-${state}`}
            aria-current={view === name ? 'page' : undefined}
            onClick={() => onOpen(name)}
          >
            <TabSign state={state} share={state === 'begun' ? (read ? read / screens : 0.5) : 0} />
            <strong>{viewNames[name]}</strong> <small>{state === 'begun' && read ? `${read} of ${screens}` : says[state]}</small>
          </button>
        );
      })}
    </nav>
  );
}

type Dot = { id: string; label: string; asks?: boolean; locked?: boolean };
/** One page of either view: a picture or a summary, its words, and the way back and on. */
export function BoardPage({
  name,
  id,
  picture,
  whole = false,
  instead,
  dots,
  at,
  onGo,
  onNext,
  nextLabel = 'Next',
  onOption,
  preferences,
  aside,
  children,
}: {
  name: string;
  /** Changes with everything that is a new thing to read. */
  id: string;
  picture?: Picture;
  /** Shows all of the board on a narrow screen too. */
  whole?: boolean;
  /** Stands in the place of the picture. */
  instead?: ReactNode;
  dots: Dot[];
  at: number;
  onGo: (index: number) => void;
  /** Missing while a question waits for its answer. */
  onNext?: () => void;
  nextLabel?: string;
  onOption?: (index: number) => void;
  preferences: Pick<LearnerState['preferences'], 'reducedMotion'>;
  /** Read after the words. A wide screen puts it under the picture. */
  aside?: ReactNode;
  children: ReactNode;
}) {
  const root = useRef<HTMLElement>(null),
    view = useRef<HTMLDivElement>(null),
    words = useRef<HTMLDivElement>(null),
    bar = useRef<HTMLDivElement>(null),
    moved = useRef(false),
    held = useRef(''),
    turned = useRef({ id, answered: false, at: 0 }),
    lifted = useRef(-9999),
    finger = useRef<Touch | null>(null);
  const [close, setClose] = useState(() => typeof window !== 'undefined' && window.innerWidth < 652),
    [again, setAgain] = useState(0);
  const system = useMedia('(prefers-reduced-motion: reduce)');
  const reduced = preferences.reducedMotion || system;
  // A narrow board shows each picture as a close-up and its small words below, at a size one can read.
  useEffect(() => {
    const area = root.current,
      frame = view.current;
    if (!area || !frame || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setClose(area.clientWidth < 620 || frame.clientWidth < 440));
    observer.observe(area);
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);
  const go = (index: number) => {
    if (index < 0 || index === at || dots[index]?.locked) return;
    moved.current = true;
    onGo(index);
  };
  const next = () => {
    if (!onNext) return;
    moved.current = true;
    onNext();
  };
  useEffect(() => {
    const act = (move: ReturnType<typeof keyMove>) => {
      if (move === 'next') next();
      else if (move === 'back') go(at - 1);
      else if (move === 'again') setAgain((n) => n + 1);
      else if (move && onOption) {
        moved.current = true;
        onOption(move.option);
      } else return false;
      return true;
    };
    const press = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return;
      // A key that stays down turns one page. It must not go on to scroll the page either.
      if (event.repeat) {
        const onBoard = event.key === 'Enter' && root.current?.contains(event.target as Node);
        if (event.key === held.current || onBoard) event.preventDefault();
        return;
      }
      held.current = '';
      const area = root.current?.getBoundingClientRect(),
        move = area && inSight(area, window.innerHeight) ? keyMove(event) : null;
      // While a question waits, Space still scrolls the page.
      if (move === 'next' && !onNext) return;
      if (!act(move)) return;
      held.current = event.key;
      event.preventDefault();
    };
    const point = (event: TouchEvent): Touch => {
      const { clientX, clientY } = event.changedTouches[0];
      return { x: clientX, y: clientY, at: event.timeStamp };
    };
    const start = (event: TouchEvent) => {
      // Two fingers, or one finger on an enlarged page, move the page.
      const enlarged = (window.visualViewport?.scale || 1) > 1.05;
      finger.current = event.touches.length === 1 && !enlarged ? point(event) : null;
    };
    const end = (event: TouchEvent) => {
      const from = finger.current;
      finger.current = null;
      lifted.current = event.timeStamp;
      if (from && !window.getSelection()?.toString()) act(swipeMove(from, point(event), window.innerWidth));
    };
    const click = (event: MouseEvent) => {
      const target = event.target as Element,
        on = target.closest('button.board-option, .board-help button') ? 'answer' : target.closest('.board-next') ? 'next' : null;
      const hit = {
        clicks: event.detail,
        touch: event.timeStamp - lifted.current < 700,
        since: event.timeStamp - turned.current.at,
        justAnswered: turned.current.answered,
      };
      if (on && strayHit({ on, ...hit })) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      moved.current = true;
    };
    const area = root.current;
    window.addEventListener('keydown', press);
    area?.addEventListener('click', click, { capture: true });
    area?.addEventListener('touchstart', start, { passive: true });
    area?.addEventListener('touchend', end, { passive: true });
    return () => {
      window.removeEventListener('keydown', press);
      area?.removeEventListener('click', click, { capture: true });
      area?.removeEventListener('touchstart', start);
      area?.removeEventListener('touchend', end);
    };
  });
  // Next is gone on a question, and the last page has its words in the place of the picture.
  const reads = !!dots[at].asks || !picture;
  useLayoutEffect(() => {
    if (turned.current.id !== id) turned.current = { id, answered: id === `${turned.current.id}!`, at: performance.now() };
  }, [id]);
  // After a move the picture and its words come into sight, and the reading place follows.
  useLayoutEffect(() => {
    if (!id || !moved.current || !root.current) return;
    moved.current = false;
    const answer = root.current.querySelector<HTMLElement>('.board-feedback'),
      heading = root.current.querySelector<HTMLElement>('h2[tabindex="-1"]'),
      // A button that is gone leaves the focus on the page around the board.
      lost = !document.activeElement || document.activeElement.contains(root.current);
    if (answer) answer.focus({ preventScroll: true });
    else if (lost || reads) heading?.focus({ preventScroll: true });
    const top = view.current?.getBoundingClientRect(),
      end = (answer || words.current)?.getBoundingClientRect();
    if (!top || !end) return;
    // Controls that do not stick to the edge of the screen have to come into sight as well.
    const loose = bar.current && getComputedStyle(bar.current).position !== 'sticky' ? bar.current.getBoundingClientRect().bottom : 0;
    const both = { top: top.top, bottom: Math.max(top.bottom, end.bottom, loose) } as DOMRect;
    revealPart({ getBoundingClientRect: () => both } as Element, bar.current, reduced);
  }, [id, reads, reduced]);
  const notes = picture && close ? notesOf(picture) : [];
  const noteList = notes.length > 0 && (
    <dl className="board-notes">
      {notes.map((note) => (
        <div key={note.id}>
          {note.label && <dt>{note.label}:</dt>} <dd>{note.note}</dd>
        </div>
      ))}
    </dl>
  );
  // A place where the button for the motion covers no drawing. Narrow boards show it beside the dots.
  const corner = useMemo(() => (picture ? quietCorner(picture) : undefined), [picture]);
  const keyCap = (mark: 'back' | 'next') => (
    <span className="board-key">
      <Mark name={mark} size={18} />
    </span>
  );
  return (
    <section className={`board ${close ? 'is-close' : ''}`} aria-label={name} data-page={id} ref={root}>
      <div className="board-grid">
        <div className="board-view" ref={view}>
          {picture ? (
            <div className="board-frame">
              <BoardPicture picture={picture} reduced={reduced} close={close && !whole} again={again} />
            </div>
          ) : (
            instead
          )}
          {!whole && noteList}
        </div>
        <div className="board-words" ref={words} aria-live={dots[at].asks ? undefined : 'polite'}>
          {children}
          {whole && noteList}
        </div>
        {aside && <div className="board-aside">{aside}</div>}
        <div className="board-bar" ref={bar}>
          <ol className="board-dots" aria-label={`Pages of the ${name.toLowerCase()}`}>
            {dots.map((dot, i) => (
              <li key={dot.id}>
                <button
                  type="button"
                  className={`${dot.asks ? 'is-question' : ''} ${i < at ? 'is-passed' : ''}`}
                  aria-current={i === at ? 'step' : undefined}
                  aria-label={`${i + 1} of ${dots.length}: ${dot.locked ? 'opens after the question' : dot.label}`}
                  title={dot.locked ? undefined : dot.label}
                  disabled={dot.locked}
                  onClick={() => go(i)}
                />
              </li>
            ))}
          </ol>
          {picture?.play?.length && !reduced && (
            <button
              type="button"
              className="board-again"
              data-corner={corner}
              title="Play the motion again (R)"
              aria-label="Play the motion again"
              onClick={() => setAgain((n) => n + 1)}
            >
              <Mark name="again" size={18} />
            </button>
          )}
          {/* A button that turned off under the finger would lose the keyboard's place on the page. */}
          <button
            type="button"
            className="board-back"
            aria-disabled={at === 0}
            title="Back (left arrow key)"
            onClick={() => go(at - 1)}
          >
            {keyCap('back')}
            Back
          </button>
          {onNext ? (
            <button type="button" className="board-next course-primary" title={`${nextLabel} (right arrow key)`} onClick={next}>
              {nextLabel}
              {keyCap('next')}
            </button>
          ) : (
            <p className="board-wait">Choose an answer to go on.</p>
          )}
        </div>
      </div>
    </section>
  );
}

type Question = {
  check: TeachingCheck;
  kind: Asked;
  guide: LessonGuide | null;
  /** Who in the story is who in the question. */
  lead?: string;
  position: UnitPosition;
  onOption: (index: number) => void;
  onDraft: (patch: Partial<AnswerDraft>) => void;
  /** Shows the right answer, or hides it again so that they can answer. */
  onShow?: (shown: boolean) => void;
};
/** Only some published options end with a full stop, which hinted at the answer. */
const optionText = (label: string) => label.replace(/\.$/, '');
/** One published question as the parts of a page. One press answers it, and the reason follows at once. */
export function questionPage({ check, kind, guide, lead, position, onOption, onDraft, onShow }: Question) {
  const draft = position.checks[check.id] || emptyDraft(),
    earlier = rewrittenSince(position, check.id),
    chosen = draft.submittedAttemptId ? check.options.find((o) => o.id === draft.selected) : undefined,
    shown = !chosen && position.exploration?.[shownKey(check.id)] === true,
    asked = splitPrompt(check.prompt),
    plainly = kind === 'prediction' ? '' : guide?.ask?.[kind],
    usedWords = guide?.words?.[kind] || [],
    // Knowing how the case ends counts as help.
    read = !!draft.outcomeViewed || earlier.seen;
  // The heading above a reason has already said that the answer is right.
  const reason = (option?: TeachingCheck['options'][number]) =>
    ((option && guide?.why?.[kind]?.[option.id]) || option?.feedback || '').replace(/^(?:Right|Correct)\.\s+/, '');
  const situation = `situation-${check.id}`;
  const facts = (
    <div className="board-facts" id={situation}>
      {lead && (
        <p className="board-lead">
          <Marked text={lead} />
        </p>
      )}
      {asked.situation && <p>{asked.situation}</p>}
    </div>
  );
  if (!chosen && !shown)
    return {
      children: (
        <div className="board-question">
          {facts}
          <h2 tabIndex={-1} aria-describedby={situation}>
            {asked.question}
          </h2>
          {plainly && plainly !== check.prompt && <p className="board-plainly">In plain words: {plainly}</p>}
          {(earlier.answered || read) && (
            <p className="board-small">
              {!earlier.answered
                ? 'You have read the explanation, so this answer is saved as assisted. That is a good way to learn. A later review checks it without help.'
                : 'This question has been rewritten since you answered it. Your earlier answer is kept in Review, under your saved attempts. You know how this case ends, so the new answer is saved as assisted.'}
            </p>
          )}
          {draft.guess && (
            <p className="board-small">
              You marked this question as a guess, so your answer will come back for review.{' '}
              <button type="button" className="text-button" onClick={() => onDraft({ guess: false })}>
                Take the mark off
              </button>
            </p>
          )}
          <ol className="board-options">
            {check.options.map((option, i) => (
              <li key={option.id}>
                <button type="button" className="board-option" onClick={() => onOption(i)}>
                  <span className="board-number" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span>{optionText(option.label)}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className="board-help">
            <button
              type="button"
              className="text-button"
              aria-disabled={draft.hintUsed}
              onClick={() => !draft.hintUsed && onDraft({ hintUsed: true })}
            >
              Show a hint
            </button>
            {onShow && (
              <button type="button" className="text-button" onClick={() => onShow(true)}>
                Not sure? Show me the answer
              </button>
            )}
            <output>{draft.hintUsed && <span className="board-hint">{guide?.hints?.[kind] || check.hint}</span>}</output>
          </div>
        </div>
      ),
      aside: usedWords.length > 0 && (
        <div className="board-used">
          <h3>Words used here</h3>
          <dl>
            {usedWords.map(({ word, means }) => (
              <div key={word}>
                <dt>{word}</dt>
                <dd>{means}</dd>
              </div>
            ))}
          </dl>
        </div>
      ),
    };
  const right = check.options.find((o) => o.correct);
  const help = [
    read && 'Explanation read first',
    draft.hintUsed && 'Hint used',
    draft.guess && 'Uncertainty recorded',
  ].filter(Boolean);
  return {
    children: (
      <>
        <output className={`board-feedback ${chosen?.correct ? 'is-right' : ''}`} tabIndex={-1}>
          {chosen && (
            <>
              <h2>
                <span className="board-verdict" aria-hidden="true">
                  <Mark name={chosen.correct ? 'yes' : 'no'} />
                </span>
                {chosen.correct ? 'Yes, that’s right.' : 'Not this one.'}
              </h2>
              <p>{reason(chosen)}</p>
            </>
          )}
          {!chosen?.correct && (
            <div className="board-right">
              {chosen ? <h3>The right answer:</h3> : <h2>The right answer:</h2>}
              <p>
                <strong>{optionText(right?.label || '')}</strong>
              </p>
              <p>{reason(right)}</p>
            </div>
          )}
          {chosen && help.length > 0 && (
            <p className="board-small">{help.join(' · ')}. This lesson stays in your review list.</p>
          )}
        </output>
        {shown && onShow && (
          <p className="board-small">
            No answer was saved.{' '}
            <button type="button" className="text-button" onClick={() => onShow(false)}>
              Answer it yourself
            </button>
          </p>
        )}
      </>
    ),
    aside: (
      <div className="board-recap">
        <h3>The question</h3>
        {facts}
        <p>{asked.question}</p>
        <ol className="board-options">
          {check.options.map((option, i) => {
            const mine = option === chosen;
            const verdict = option.correct
              ? mine
                ? 'Your answer, and the right one'
                : 'The right answer'
              : mine && 'Your answer, not the right one';
            return (
              <li key={option.id} className={`board-option ${option.correct ? 'is-best' : mine ? 'is-wrong' : ''}`}>
                <span className="board-number" aria-hidden="true">
                  {option.correct ? <Mark name="yes" size={16} /> : mine ? <Mark name="no" size={16} /> : i + 1}
                </span>
                <span>
                  {optionText(option.label)}{' '}
                  {verdict && <strong className="board-verdict-text">{verdict}</strong>}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    ),
  };
}

export type BoardLessonProps = {
  lesson: Board;
  guide: LessonGuide | null;
  teaching: Pick<TeachingModel, Asked>;
  view: 'map' | 'ideas' | 'story';
  /** Which half of the story the address names. */
  part: Part;
  position: UnitPosition;
  preferences: Pick<LearnerState['preferences'], 'reducedMotion'>;
  onMap: (step: string) => void;
  onStory: (step: string, part: Part) => void;
  /** Hears of every screen that was opened. It must stay the same function while the lesson does. */
  onRead: (reading: Reading, read: Read) => void;
  /** The question of the review has been answered. */
  reviewed: boolean;
  onOpen: (view: BoardView) => void;
  onAnswer: (kind: Asked, option: string) => void;
  onDraft: (kind: Asked, patch: Partial<AnswerDraft>) => void;
  onShow: (kind: Asked, shown: boolean) => void;
  /** The lesson after this one. */
  next?: { href: string; number?: string; title: string };
};
/** A lesson on the whiteboard: one page with everything, its ideas one by one, and a case that asks the two published questions. */
export function BoardLesson(props: BoardLessonProps) {
  const { lesson, view, position } = props;
  if (view === 'map' && lesson.page)
    return (
      <MemoryMap
        lesson={lesson}
        page={lesson.page}
        preferences={props.preferences}
        started={!!position.exploration?.boardStep}
        reviewed={props.reviewed}
        onRead={props.onRead}
        next={props.next}
        onOpen={props.onOpen}
      />
    );
  return view === 'story' ? <StoryView {...props} /> : <IdeasView {...props} />;
}

/** The ideas one by one, each with a picture that moves. */
function IdeasView({ lesson, position, preferences, onMap, onRead, onOpen }: BoardLessonProps) {
  const { map } = lesson,
    // The whole map has a page of its own.
    steps = useMemo(() => (lesson.page ? map.steps.slice(1) : map.steps), [lesson, map]);
  const pictures = useMemo(() => steps.map((step) => mapPicture(map, step)), [map, steps]);
  const at = mapAt(steps, position.exploration?.boardMap),
    step = steps[at],
    last = at === steps.length - 1,
    whole = step.id === 'all';
  useEffect(() => {
    onRead('ideas', { screen: step.id, of: steps.map(({ id }) => id) });
  }, [onRead, step.id, steps]);
  return (
    <BoardPage
      name={lesson.page ? viewNames.ideas : viewNames.map}
      id={step.id}
      picture={pictures[at]}
      whole={whole}
      dots={steps.map(({ id, t }) => ({ id, label: t }))}
      at={at}
      onGo={(i) => onMap(steps[i].id)}
      onNext={() => (last ? onOpen('story') : onMap(steps[at + 1].id))}
      nextLabel={!last ? undefined : position.exploration?.boardStep ? 'Back to the story' : 'Start the story'}
      preferences={preferences}
      aside={
        at === 0 && (
          <div className="board-why">
            <h3>Why it matters</h3>
            <p>
              <Marked text={lesson.why} />
            </p>
          </div>
        )
      }
    >
      <h2 tabIndex={-1}>{whole ? lesson.name : step.t}</h2>
      {whole && (
        <p className="board-idea">
          <Marked text={lesson.idea} />
        </p>
      )}
      <p>
        <Marked text={step.x} />
      </p>
    </BoardPage>
  );
}

function StoryView({
  lesson,
  guide,
  teaching,
  part,
  position,
  preferences,
  onStory,
  onRead,
  onOpen,
  onAnswer,
  onDraft,
  onShow,
}: BoardLessonProps) {
  const pages = useMemo(() => storyPages(lesson.story), [lesson]),
    pictures = useMemo(() => new Map(storyPictures(lesson).map((shown) => [shown.key, shown.picture])), [lesson]);
  const settled = settledQuestions(position, teaching),
    at = storyAt(pages, position.exploration?.boardStep, part, settled),
    open = lastOpen(pages, settled),
    page = pages[at],
    step = lesson.story.at(at),
    kind = page.ask,
    waits = !!kind && !settled[kind];
  const go = (index: number) => onStory(pages[index].id, pages[index].part);
  // A rewritten question can stand before the page they were on. Its reason is read here, not there.
  const stay = () => position.exploration?.boardStep !== page.id && go(at);
  const answer = (index: number) => {
    const option = kind && teaching[kind].options[index];
    if (!kind || !option) return;
    stay();
    onAnswer(kind, option.id);
  };
  const ending = page.id === END,
    id = kind && !waits ? `${page.id}!` : page.id;
  // The story only goes on past an answered question, so its last page comes after all the others.
  useEffect(() => {
    onRead('story', { all: ending });
  }, [onRead, ending]);
  const question =
    step && isQuestion(step)
      ? questionPage({
          check: teaching[step.ask],
          kind: step.ask,
          guide,
          lead: step.lead,
          position,
          onOption: answer,
          onDraft: (patch) => onDraft(step.ask, patch),
          onShow: (shown) => {
            stay();
            onShow(step.ask, shown);
          },
        })
      : null;
  return (
    <BoardPage
      name={viewNames.story}
      id={id}
      picture={pictures.get(id)}
      instead={
        <div className="board-end">
          <h2 tabIndex={-1}>What to remember</h2>
          <p className="board-takeaway">
            <Marked text={lesson.end.x} />
          </p>
          <h3>Three questions to ask in any case</h3>
          <ol>
            {lesson.end.ask.map((text) => (
              <li key={text}>
                <Marked text={text} />
              </li>
            ))}
          </ol>
        </div>
      }
      dots={pages.map((one, i) => ({ id: one.id, label: one.title, asks: !!one.ask, locked: i > open }))}
      at={at}
      onGo={go}
      onNext={waits ? undefined : () => (ending ? onOpen('review') : go(at + 1))}
      nextLabel={ending ? 'Review with a new case' : undefined}
      onOption={waits ? answer : undefined}
      preferences={preferences}
      aside={question?.aside}
    >
      {question ? (
        question.children
      ) : ending ? (
        <MapLink lesson={lesson} onOpen={() => onOpen('map')} />
      ) : (
        step &&
        !isQuestion(step) && (
          <>
            <h2 tabIndex={-1}>{step.t}</h2>
            <p>
              <Marked text={step.x} />
            </p>
            <p className="board-tag">
              <strong>{step.tag[0]}</strong> <Marked text={step.tag[1]} />
            </p>
          </>
        )
      )}
    </BoardPage>
  );
}

/** The whole map as a small picture that opens it. */
export function MapLink({ lesson, onOpen }: { lesson: Board; onOpen: () => void }) {
  const picture = useMemo(() => mapPicture(lesson.map, lesson.map.steps[0]), [lesson]);
  return (
    <button type="button" className="board-map-link" onClick={onOpen}>
      <BoardStill picture={picture} />
      <span>
        See the memory map
        <Mark name="next" size={18} />
      </span>
    </button>
  );
}
