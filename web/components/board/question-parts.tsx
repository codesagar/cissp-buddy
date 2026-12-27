'use client';
import { Mark, Marked } from './parts.tsx';

/** The parts of a question, shared by the story of a lesson and its extra practice questions. */

/** Only some published options end with a full stop, which hinted at the answer. */
export const optionText = (label: string) => label.replace(/\.$/, '');

export function Situation({ id, lead, text }: { id?: string; lead?: string; text: string }) {
  return (
    <div className="board-facts" id={id}>
      {lead && (
        <p className="board-lead">
          <Marked text={lead} />
        </p>
      )}
      {text && <p>{text}</p>}
    </div>
  );
}
/** The options to press. One press answers. */
export function OptionButtons({ options, onOption }: { options: { id: string; label: string }[]; onOption: (index: number) => void }) {
  return (
    <ol className="board-options">
      {options.map((option, i) => (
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
  );
}
export function Verdict({ right }: { right: boolean }) {
  return (
    <h2>
      <span className="board-verdict" aria-hidden="true">
        <Mark name={right ? 'yes' : 'no'} />
      </span>
      {right ? 'Yes, that’s right.' : 'Not this one.'}
    </h2>
  );
}
/** The options after the answer: which one was right, which one was chosen and, if given, why. */
export function OptionVerdicts({
  options,
  chosen,
}: {
  options: { id: string; label: string; correct: boolean; reason?: string }[];
  chosen?: string;
}) {
  return (
    <ol className="board-options">
      {options.map((option, i) => {
        const mine = option.id === chosen;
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
              {option.reason && <span className="board-reason">{option.reason}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
