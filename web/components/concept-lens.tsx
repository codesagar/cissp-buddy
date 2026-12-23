import { conceptName } from '../lib/course/concept-name';
import type { CourseConcept, TeachingModel } from '../lib/course/types';

/** Pick a concept to light every place it appears in the diagram. */
export function ConceptLens({
  concepts,
  model,
  selected,
  onSelect,
}: {
  concepts: CourseConcept[];
  model: TeachingModel;
  selected: string;
  onSelect: (id: string) => void;
}) {
  if (!concepts.length) return null;
  const pictured = new Set(model.nodes.flatMap((n) => n.conceptIds));
  const ordered = [...concepts].sort(
    (a, b) => Number(pictured.has(b.id)) - Number(pictured.has(a.id)),
  );
  const concept = concepts.find((c) => c.id === selected);
  return (
    <section className="concept-lens" aria-labelledby="concept-lens-title">
      <h3 id="concept-lens-title">See a concept in the picture</h3>
      <div className="concept-chips">
        {ordered.map((c) => (
          <button
            type="button"
            key={c.id}
            aria-pressed={c.id === selected}
            className={pictured.has(c.id) ? 'is-pictured' : undefined}
            onClick={() => onSelect(c.id === selected ? '' : c.id)}
          >
            {conceptName(c.label)}
          </button>
        ))}
      </div>
      <output>
        {concept && (
          <dl className="concept-card">
            <div>
              <dt>{conceptName(concept.label)}</dt>
              <dd>
                {concept.definition}
                {!pictured.has(concept.id) &&
                  ' This concept supports the case but has no card of its own in the diagram.'}
              </dd>
            </div>
            <div>
              <dt>Decision cue</dt>
              <dd>{concept.decision}</dd>
            </div>
            <div>
              <dt>Watch for</dt>
              <dd>{concept.failureExample}</dd>
            </div>
          </dl>
        )}
      </output>
    </section>
  );
}
