import type { LearnerState } from './learner-state';
import type { CourseManifest } from './types';
import { learningEvidence } from './learning-evidence.ts';

export type UnitStatus = 'new' | 'visited' | 'answered' | 'supported' | 'due';
/** Wording describes saved evidence only; none of these states claims mastery. */
export const statusLabels: Record<UnitStatus, string> = {
  new: 'Not visited',
  visited: 'Visited, no answers yet',
  answered: 'Some checks answered',
  supported: 'All checks correct, unassisted',
  due: 'Review due',
};
export function unitStatuses(
  state: LearnerState,
  manifest: CourseManifest,
  now: number,
): Map<string, UnitStatus> {
  const { checks } = learningEvidence(state, manifest, now);
  const byUnit = new Map<string, typeof checks>();
  for (const check of checks)
    byUnit.set(check.unitId, [...(byUnit.get(check.unitId) || []), check]);
  return new Map(
    manifest.units.map((unit) => {
      const own = byUnit.get(unit.id) || [];
      const review = state.reviews[unit.id];
      const status: UnitStatus =
        review && (review.needsReview || review.dueAt <= now)
          ? 'due'
          : own.length && own.every((c) => c.status === 'correct-unassisted')
            ? 'supported'
            : // An answer to an earlier wording is still an answer in this lesson.
              own.some((c) => c.status !== 'unanswered' || c.rewritten)
              ? 'answered'
              : state.units[unit.id]
                ? 'visited'
                : 'new';
      return [unit.id, status];
    }),
  );
}
