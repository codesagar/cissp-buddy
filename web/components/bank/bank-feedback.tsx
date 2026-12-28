import { splitPrompt } from '../../lib/course/questions.ts';
import type { BankAttempt, BankQuestion } from '../../lib/bank/types.ts';
import { optionText, OptionVerdicts, Situation, Verdict } from '../board/question-parts.tsx';

/** Everything there is to say about an answer: right or wrong, the mix-up, what to remember, every reason, and the way to the lesson. */
export function BankFeedback({
  question,
  given,
  ideas,
  lesson,
}: {
  question: BankQuestion;
  given: BankAttempt;
  /** The names of the ideas it belongs to. */
  ideas: string[];
  lesson: { href: string; title: string };
}) {
  const asked = splitPrompt(question.stem);
  const options = question.options.map((label, i) => ({
    id: String(i),
    label,
    correct: i === question.correctIndex,
    // The mark beside the option already says that it is right.
    reason: question.explanations[i].replace(/^Correct\.\s+/, ''),
  }));
  const mixUp = question.misconceptions[given.selected];
  return (
    <>
      <output className={`board-feedback ${given.correct ? 'is-right' : ''}`} tabIndex={-1}>
        <Verdict right={given.correct} />
        {!given.correct && (
          <div className="board-right">
            <h3>The right answer:</h3>
            <p>
              <strong>{optionText(question.options[question.correctIndex])}</strong>
            </p>
          </div>
        )}
        {given.assisted && <p className="board-small">Hint used.</p>}
      </output>
      {mixUp && (
        <div className="board-why">
          <h3>The mix-up behind this choice</h3>
          <p>{mixUp}</p>
        </div>
      )}
      <div className="board-why bank-takeaway">
        <h3>What to remember</h3>
        <p>{question.takeaway}</p>
      </div>
      <div className="board-recap">
        <h3>The question</h3>
        <Situation text={asked.situation} />
        <p>{asked.question}</p>
        <OptionVerdicts options={options} chosen={String(given.selected)} />
        <p>
          <strong>What decides it:</strong> “{question.decisiveDetail}”
        </p>
      </div>
      <div className="bank-source">
        {ideas.length > 0 && <p className="board-small">This question is about: {ideas.join(' · ')}</p>}
        <a className="text-button" href={lesson.href}>
          Read the lesson: {lesson.title}
        </a>
      </div>
    </>
  );
}
