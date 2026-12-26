import { emptyDraft, newPosition, recordCourseAnswer, rewrittenSince } from '../../lib/course/learner-state.ts';
import type { AnswerDraft, LearnerState, Stage, UnitPosition } from '../../lib/course/learner-state.ts';
import type { TeachingCheck, TeachingModel } from '../../lib/course/types.ts';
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

/** The three tabs of a lesson that are read. The review is answered, so its answers say where it stands. */
export type Reading = 'map' | 'ideas' | 'story';
/** What was read in each: true for all of it, the IDs of the screens so far, or false for opened and not read yet. */
type Marks = Partial<Record<Reading, boolean | string>>;
const readings: Reading[] = ['map', 'ideas', 'story'];
const markKey = (reading: Reading) => `boardRead:${reading}`;
type Questions = Pick<TeachingModel, Asked>;
/**
 * The marks of a lesson. Whoever learned it before it had tabs has none: the explanation then covers the memory map
 * and the key ideas, and the second question the story. The first mark writes that down, so it stays.
 */
function marksOf(position: UnitPosition | undefined, teaching: Questions): Marks {
  const saved = position?.exploration || {};
  const marks = Object.fromEntries(readings.flatMap((name) => (markKey(name) in saved ? [[name, saved[markKey(name)]]] : [])));
  if (!position || Object.keys(marks).length) return marks;
  const answered = ({ id }: TeachingCheck) =>
    !!position.checks[id]?.submittedAttemptId || rewrittenSince(position, id).answered;
  const explained = saved.workedOutcomeVisible === true || answered(teaching.prediction);
  return { ...(explained && { map: true, ideas: true }), ...(answered(teaching.transfer) && { story: true }) };
}
const seenOf = (mark: Marks[Reading]) => (typeof mark === 'string' ? mark.split(' ') : []);
/** One screen out of the ones there are, or everything at once. Neither only opens the tab. */
export type Read = { screen?: string; of?: string[]; all?: boolean };
/** Notes what was read in a tab. With the last screen that was missing the tab is done, and it stays done. */
export function markRead(
  state: LearnerState,
  unitId: string,
  teaching: Questions,
  reading: Reading,
  read: Read,
  now: number,
): LearnerState {
  const before = marksOf(state.units[unitId], teaching);
  const known = seenOf(before[reading]),
    seen = read.screen && !known.includes(read.screen) ? [...known, read.screen] : known;
  const all = before[reading] === true || !!read.all || (!!read.of?.length && read.of.every((id) => seen.includes(id)));
  const marks: Marks = { ...before, [reading]: all || seen.join(' ') || false };
  const saved = state.units[unitId]?.exploration;
  if (readings.every((name) => marks[name] === saved?.[markKey(name)])) return state;
  return change(state, unitId, now, (position) => ({
    ...position,
    exploration: {
      ...position.exploration,
      ...Object.fromEntries(readings.flatMap((name) => (marks[name] === undefined ? [] : [[markKey(name), marks[name]!]]))),
    },
  }));
}
/** How far a tab is: read or answered, begun, or not yet. */
export type TabStatus = { state: 'done' | 'begun' | 'open'; seen: number };
export function readingStatus(position: UnitPosition | undefined, teaching: Questions, reading: Reading): TabStatus {
  const mark = marksOf(position, teaching)[reading],
    seen = seenOf(mark).length;
  return { state: mark === true ? 'done' : seen || (reading === 'story' && mark === false) ? 'begun' : 'open', seen };
}
