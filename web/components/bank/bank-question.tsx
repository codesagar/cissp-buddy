'use client';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { splitPrompt } from '../../lib/course/questions.ts';
import { revealPart } from '../../lib/course/reveal.ts';
import type { BankAttempt, BankQuestion as Question } from '../../lib/bank/types.ts';
import { keyMove } from '../board/pages.ts';
import { Mark } from '../board/parts.tsx';
import { OptionButtons, Situation } from '../board/question-parts.tsx';
import { BankFeedback } from './bank-feedback.tsx';

export type BankQuestionProps = {
  question: Question;
  /** Such as “Question 2 of 4”. */
  name: string;
  /** Said beside the name, such as “answered before”. */
  note?: string;
  /** The saved answer. The reasons appear with it and never before. */
  given: BankAttempt | null;
  hinted: boolean;
  ideas: string[];
  lesson: { href: string; title: string };
  nextLabel: string;
  reduced: boolean;
  onHint: () => void;
  onAnswer: (index: number) => void;
  onNext: () => void;
};
/** One practice question, as in the story of a lesson: one press answers it, and the reasons follow at once. */
export function BankQuestion({
  question,
  name,
  note,
  given,
  hinted,
  ideas,
  lesson,
  nextLabel,
  reduced,
  onHint,
  onAnswer,
  onNext,
}: BankQuestionProps) {
  const root = useRef<HTMLElement>(null),
    bar = useRef<HTMLDivElement>(null);
  const asked = splitPrompt(question.stem),
    situation = `situation-${question.id}`;
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return;
      const move = keyMove(event);
      if (given) {
        // The reasons are long, and Space scrolls through them.
        if (move !== 'next' || event.key === ' ') return;
        onNext();
      } else if (move && typeof move === 'object' && move.option < question.options.length) onAnswer(move.option);
      else return;
      event.preventDefault();
    };
    // The second half of a double click lands on whatever the first half brought. It must not answer the next question,
    // open its hint, or go on past reasons that have just appeared.
    const click = (event: MouseEvent) => {
      if (event.detail > 1 && (event.target as Element).closest('button.board-option, .board-help button, .board-next')) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const area = root.current;
    window.addEventListener('keydown', press);
    area?.addEventListener('click', click, { capture: true });
    return () => {
      window.removeEventListener('keydown', press);
      area?.removeEventListener('click', click, { capture: true });
    };
  });
  // The reading place follows each step: to the reasons, then to the next question.
  const place = `${question.id}${given ? '!' : ''}`,
    last = useRef(place);
  useLayoutEffect(() => {
    if (last.current === place || !root.current) return;
    last.current = place;
    const goal = root.current.querySelector<HTMLElement>(given ? '.board-feedback' : 'h2');
    goal?.focus({ preventScroll: true });
    revealPart(given && goal ? goal : root.current, bar.current, reduced);
  }, [place, given, reduced]);

  const options = question.options.map((label, i) => ({ id: String(i), label }));
  return (
    <section className="board bank-question" aria-label={name} ref={root}>
      <p className="course-meta">
        {name}
        {note && ` · ${note}`}
      </p>
      <div className="board-words">
        {!given ? (
          <div className="board-question">
            <Situation id={situation} text={asked.situation} />
            <h2 tabIndex={-1} aria-describedby={situation}>
              {asked.question}
            </h2>
            <OptionButtons options={options} onOption={onAnswer} />
            <div className="board-help">
              <button type="button" className="text-button" aria-disabled={hinted} onClick={() => !hinted && onHint()}>
                Show a hint
              </button>
              <output>{hinted && <span className="board-hint">{question.hint}</span>}</output>
            </div>
          </div>
        ) : (
          <BankFeedback question={question} given={given} ideas={ideas} lesson={lesson} />
        )}
      </div>
      <div className="board-bar" ref={bar}>
        {given ? (
          <button type="button" className="board-next course-primary" title={`${nextLabel} (right arrow key)`} onClick={onNext}>
            {nextLabel}
            <span className="board-key">
              <Mark name="next" size={18} />
            </span>
          </button>
        ) : (
          <p className="board-wait">Choose an answer to go on.</p>
        )}
      </div>
    </section>
  );
}
