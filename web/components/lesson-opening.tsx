'use client';
import type { CSSProperties } from 'react';
import { ArrowDown, ArrowRight, RotateCcw } from 'lucide-react';
import { conceptName } from '../lib/course/concept-name';
import type { LessonGuide } from '../lib/course/guide';
import { nodeIcon } from '../lib/course/node-icon';
import type { TeachingModel } from '../lib/course/types';
import { RecoveryTimeline } from './course-recovery-timeline';
import { NodeIcon } from './node-icon';

export type Opening = Pick<LessonGuide, 'idea' | 'picture' | 'terms' | 'case'>;

/** Linked terms form the ladder or chain; terms after the first gap sit beside it. */
export function linkedTerms({ picture, terms }: Pick<Opening, 'picture' | 'terms'>) {
  const joined =
    ['levels', 'chain', 'cycle'].includes(picture.form) &&
    terms.slice(0, -1).some((t) => t.link);
  const end = joined ? terms.findIndex((t) => !t.link) : -1;
  return end < 1 ? terms.length : end + 1;
}
/** The key terms, drawn the way they relate to each other. */
export function IdeaPicture({ picture, terms }: Pick<Opening, 'picture' | 'terms'>) {
  const run = linkedTerms({ picture, terms });
  const card = (term: Opening['terms'][number], i: number, linked: boolean) => (
    <li
      key={term.concept}
      className="idea-term"
      data-concept={term.concept}
      style={{ '--i': i } as CSSProperties}
    >
      <NodeIcon name={nodeIcon(term.name)} size={24} />
      <h3>{conceptName(term.name)}</h3>
      <p>{term.means}</p>
      {linked && term.link && (
        <span className="idea-link">
          <ArrowDown size={16} aria-hidden="true" />
          {term.link}
        </span>
      )}
    </li>
  );
  const rest = terms.slice(run);
  return (
    <figure className="idea-picture" data-opening="terms" data-form={picture.form}>
      <ol
        aria-label="Key terms"
        style={{ '--count': run } as CSSProperties}
      >
        {terms.slice(0, run).map((term, i) => card(term, i, i < run - 1))}
      </ol>
      {rest.length > 0 && (
        <ul
          className="idea-beside"
          aria-label="Also needed here"
          style={{ '--count': rest.length } as CSSProperties}
        >
          {rest.map((term, i) => card(term, i, false))}
        </ul>
      )}
      <figcaption>
        {picture.form === 'cycle' && <RotateCcw size={17} aria-hidden="true" />}
        {picture.caption}
      </figcaption>
    </figure>
  );
}
function Facts({ facts }: { facts: Opening['case']['facts'] }) {
  return (
    <dl className="case-facts" style={{ '--count': facts.length } as CSSProperties}>
      {facts.map((fact) => (
        <div key={fact.label} data-opening="fact">
          <dt>{fact.label}</dt>
          <dd>{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}
/** The first screen of a lesson: the idea, then the case, then the question. */
export function LessonOpening({
  opening,
  model,
  onPredict,
  onExplain,
}: {
  opening: Opening;
  model: TeachingModel;
  onPredict: () => void;
  onExplain: () => void;
}) {
  return (
    <div className="lesson-opening" data-lesson-opening>
      <section aria-labelledby="opening-idea">
        <h2 id="opening-idea">The idea</h2>
        <p className="opening-idea" data-opening="idea">
          {opening.idea}
        </p>
        <IdeaPicture picture={opening.picture} terms={opening.terms} />
      </section>
      <section className="opening-case" aria-labelledby="opening-case">
        <h2 id="opening-case">The case</h2>
        <p data-opening="situation">{opening.case.situation}</p>
        <Facts facts={opening.case.facts} />
        {model.quantitative && <RecoveryTimeline data={model.quantitative} factual />}
      </section>
      <section className="opening-turn" aria-labelledby="opening-turn">
        <h2 id="opening-turn">Your turn</h2>
        <p className="opening-task" data-opening="task">
          {opening.case.task}
        </p>
        <div className="opening-actions">
          <button className="course-primary" onClick={onPredict}>
            Make my prediction
            <ArrowRight size={18} />
          </button>
          <button onClick={onExplain}>Explain it first</button>
        </div>
        <small>
          A wrong guess is useful here: the explanation follows either way. If
          you read it first, your answer is saved as assisted.
        </small>
      </section>
    </div>
  );
}
/** The same case beside the question, so nobody has to remember it or go back. */
export function CaseRecap({ opening }: { opening: Opening }) {
  return (
    <section className="case-recap" data-case-recap aria-label="The case">
      <p>{opening.case.situation}</p>
      <Facts facts={opening.case.facts} />
    </section>
  );
}
