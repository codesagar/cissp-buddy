import { emptyDraft, newPosition, recordCourseAnswer } from '../../lib/course/learner-state.ts';
import type { AnswerDraft, LearnerState, Stage, UnitPosition } from '../../lib/course/learner-state.ts';
import type { TeachingCheck } from '../../lib/course/types.ts';
import { shownKey } from './pages.ts';
import type { Asked } from './pages.ts';

/** What the board writes into the learner's progress. It uses the course's own form, so nothing about evidence changes. */

const change = (state: LearnerState, unitId: string, now: number, patch: (position: UnitPosition) => UnitPosition): LearnerState => ({
  ...state,
  lastUnitId: unitId,
  units: { ...state.units, [unitId]: patch(state.units[unitId] || newPosition(now)) },
});
/** Changes the open answer to one question. A saved answer never changes. */
export function draftAnswer(state: LearnerState, unitId: string, checkId: string, patch: Partial<AnswerDraft>, now: number): LearnerState {
  if (state.units[unitId]?.checks[checkId]?.submittedAttemptId) return state;
  return change(state, unitId, now, (position) => ({
    ...position,
    checks: { ...position.checks, [checkId]: { ...(position.checks[checkId] || emptyDraft()), ...patch } },
  }));
}
/** Remembers the page of the map or the story, and with a story page the stage it belongs to. */
export function rememberPlace(
  state: LearnerState,
  unitId: string,
  place: { boardMap?: string; boardStep?: string },
  now: number,
  stage?: Stage,
): LearnerState {
  return change(state, unitId, now, (position) => ({
    ...position,
    ...(stage && { stage }),
    exploration: { ...position.exploration, ...place },
  }));
}
/** One press answers: it chooses the option and records it like any other answer in the course. */
export function answerQuestion(
  state: LearnerState,
  unit: { id: string; releaseId: string },
  check: TeachingCheck,
  kind: Asked,
  option: string,
  now: number,
  attemptId: string,
): LearnerState {
  if (state.units[unit.id]?.checks[check.id]?.submittedAttemptId) return state;
  const chosen = draftAnswer(state, unit.id, check.id, { selected: option }, now);
  return recordCourseAnswer(chosen, unit.id, check, kind, unit.releaseId, now, attemptId);
}
/** Shows the right answer, which counts as help and not as an answer, or hides it again so that they can answer. */
export function showAnswer(state: LearnerState, unitId: string, check: TeachingCheck, shown: boolean, now: number): LearnerState {
  if (state.units[unitId]?.checks[check.id]?.submittedAttemptId) return state;
  const seen = draftAnswer(state, unitId, check.id, { outcomeViewed: true }, now);
  return change(seen, unitId, now, (position) => ({
    ...position,
    exploration: { ...position.exploration, [shownKey(check.id)]: shown },
  }));
}
