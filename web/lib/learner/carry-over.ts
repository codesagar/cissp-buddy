import { questionStem } from '../course/learner-state.ts';
import type { AnswerDraft, LearnerState, UnitPosition } from '../course/learner-state';
import type { ReviewCard, StudyState } from '../study-state';

/** How answers given before signing in join an account. The account's own records never change. */
export type CarryOver<T> = {
  /** Has this account been used? A new one takes the visitor's progress as it is. */
  started: (account: T) => boolean;
  join: (account: T, visitor: T) => T;
};

/** With two opinions about when to look at something again, the more careful one counts. */
function joinReviews(account: Record<string, ReviewCard>, visitor: Record<string, ReviewCard>) {
  const result = { ...account };
  for (const [id, card] of Object.entries(visitor)) {
    const own = account[id];
    result[id] = own
      ? {
          needsReview: own.needsReview || card.needsReview,
          dueAt: Math.min(own.dueAt, card.dueAt),
          intervalDays: Math.min(own.intervalDays, card.intervalDays),
          lastAt: Math.max(own.lastAt, card.lastAt),
        }
      : card;
  }
  return result;
}
const missing = <T extends { id: string }>(account: T[], visitor: T[]) => {
  const known = new Set(account.map(({ id }) => id));
  return visitor.filter(({ id }) => !known.has(id));
};

function joinDrafts(own: AnswerDraft | undefined, visitor: AnswerDraft): AnswerDraft {
  if (!own) return visitor;
  if (own.submittedAttemptId) return own;
  return {
    ...own,
    ...visitor,
    guess: own.guess || visitor.guess,
    hintUsed: own.hintUsed || visitor.hintUsed,
    ...(own.outcomeViewed || visitor.outcomeViewed ? { outcomeViewed: true } : {}),
  };
}
function joinPositions(own: UnitPosition | undefined, visitor: UnitPosition): UnitPosition {
  if (!own) return visitor;
  const latest = visitor.visitedAt > own.visitedAt ? visitor : own;
  const checks = { ...own.checks };
  for (const [id, draft] of Object.entries(visitor.checks)) checks[id] = joinDrafts(own.checks[id], draft);
  const notes = [own.note, visitor.note].filter((note) => note.trim());
  return { ...latest, checks, note: [...new Set(notes)].join('\n\n') };
}

export const courseCarryOver: CarryOver<LearnerState> = {
  started: (account) => account.attempts.length > 0 || Object.keys(account.units).length > 0,
  join(account, visitor) {
    const name = (unitId: string, questionId: string) => `${unitId} ${questionStem(questionId)}`;
    const seen = new Set(account.attempts.map((a) => name(a.unitId, a.questionId)));
    for (const [unitId, position] of Object.entries(account.units))
      for (const [id, draft] of Object.entries(position.checks))
        if (draft.submittedAttemptId || draft.outcomeViewed) seen.add(name(unitId, id));
    const units = { ...account.units };
    for (const [id, position] of Object.entries(visitor.units))
      units[id] = joinPositions(account.units[id], position);
    return {
      ...account,
      lastUnitId: visitor.lastUnitId ?? account.lastUnitId,
      units,
      reviews: joinReviews(account.reviews, visitor.reviews),
      attempts: [
        ...account.attempts,
        // This person knew the outcome already, so the answer does not count as unaided. A review
        // is always from memory.
        ...missing(account.attempts, visitor.attempts).map((attempt) =>
          attempt.kind !== 'retry' && seen.has(name(attempt.unitId, attempt.questionId))
            ? { ...attempt, outcomeViewed: true }
            : attempt,
        ),
      ],
    };
  },
};

export const pilotCarryOver: CarryOver<StudyState> = {
  started: (account) =>
    account.visited.length + account.attempts.length + account.notes.length > 0 ||
    account.active !== null,
  join(account, visitor) {
    const answered = new Set(account.attempts.map((a) => a.questionId));
    return {
      ...account,
      visited: [...new Set([...account.visited, ...visitor.visited])],
      completed: [...new Set([...account.completed, ...visitor.completed])],
      attempts: [
        ...account.attempts,
        ...missing(account.attempts, visitor.attempts).map((attempt) =>
          answered.has(attempt.questionId) ? { ...attempt, repeated: true } : attempt,
        ),
      ],
      reviews: joinReviews(account.reviews, visitor.reviews),
      notes: [...account.notes, ...missing(account.notes, visitor.notes)],
      sessions: [...account.sessions, ...missing(account.sessions, visitor.sessions)],
      active: account.active ?? visitor.active,
    };
  },
};
