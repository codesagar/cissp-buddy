import type { ReviewCard } from '../lib/study-state';

const DAY = 86400000,
  SPAN = 30;
/** When saved reviews come back: overdue on the left, the next thirty days after. */
export function ReviewHorizon({
  reviews,
  titles,
  lines,
  now,
}: {
  reviews: Record<string, ReviewCard>;
  titles: Map<string, string>;
  lines: Map<string, number>;
  now: number;
}) {
  const known = Object.entries(reviews).filter(([id]) => titles.has(id));
  if (!known.length) return null;
  const columns = new Map<number, string[]>();
  for (const [id, card] of known.sort((a, b) => a[1].dueAt - b[1].dueAt)) {
    const day =
      card.needsReview || card.dueAt <= now
        ? 0
        : Math.min(SPAN, Math.max(1, Math.ceil((card.dueAt - now) / DAY)));
    columns.set(day, [...(columns.get(day) || []), id]);
  }
  const later = known.length - (columns.get(0)?.length || 0);
  return (
    <figure className="review-horizon" aria-label={`Review schedule: ${columns.get(0)?.length || 0} due now, ${later} in the next thirty days`}>
      <div className="horizon-now">
        {(columns.get(0) || []).slice(0, 24).map((id) => (
          <i key={id} className={`line-${lines.get(id) || 0}`} title={titles.get(id)} />
        ))}
      </div>
      <div className="horizon-days">
        {Array.from({ length: SPAN }, (_, i) => (
          <div key={i}>
            {(columns.get(i + 1) || []).slice(0, 8).map((id) => (
              <i key={id} className={`line-${lines.get(id) || 0}`} title={titles.get(id)} />
            ))}
          </div>
        ))}
      </div>
      <figcaption>
        <span>Due now</span>
        <span>Tomorrow</span>
        <span>In 15 days</span>
        <span>In 30 days</span>
      </figcaption>
    </figure>
  );
}
