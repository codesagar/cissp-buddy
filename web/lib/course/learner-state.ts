import { scheduleReview } from '../study-state.ts';
import type { ReviewCard } from '../study-state';
import { roundTwoLessonIds } from './round-two-order.ts';
import type {
  CourseManifest,
  TeachingCheck,
  TeachingModel,
  UnitSummary,
} from './types';

export const COURSE_STORAGE_KEY = 'cissp-buddy:course:v1';
export const stages = ['understand', 'predict', 'transfer', 'review'] as const;
export type Stage = (typeof stages)[number];
export type AnswerDraft = {
  selected: string | null;
  guess: boolean;
  hintUsed: boolean;
  outcomeViewed?: boolean;
  submittedAttemptId?: string;
};
export type UnitPosition = {
  stage: Stage;
  step: number;
  variant: string;
  visitedAt: number;
  checks: Record<string, AnswerDraft>;
  note: string;
  exploration?: Record<string, string | boolean>;
};
export type CourseAttempt = {
  id: string;
  unitId: string;
  questionId: string;
  kind: 'prediction' | 'transfer' | 'retry';
  selected: string;
  correct: boolean;
  guess: boolean;
  hintUsed: boolean;
  outcomeViewed?: boolean;
  at: number;
  releaseId: string;
  conceptIds: string[];
  snapshot: TeachingCheck;
};
export type LearnerState = {
  version: 1;
  lastUnitId: string | null;
  units: Record<string, UnitPosition>;
  attempts: CourseAttempt[];
  reviews: Record<string, ReviewCard>;
  preferences: {
    pace: 'step' | 'slow';
    experience: 'new' | 'experienced';
    reducedMotion: boolean;
    theme: 'light' | 'dark';
  };
};
export function emptyLearnerState(): LearnerState {
  return {
    version: 1,
    lastUnitId: null,
    units: {},
    attempts: [],
    reviews: {},
    preferences: {
      pace: 'step',
      experience: 'new',
      reducedMotion: false,
      theme: 'light',
    },
  };
}
export function newPosition(now: number): UnitPosition {
  return {
    stage: 'understand',
    step: 0,
    variant: 'base',
    visitedAt: now,
    checks: {},
    note: '',
  };
}
export const emptyDraft = (): AnswerDraft => ({
  selected: null,
  guess: false,
  hintUsed: false,
});
/** A rewritten question keeps the start of its ID and gets a new version and hash. */
export const questionStem = (id: string) =>
  id.replace(/-[0-9a-f]{12}$/, '').replace(/-v\d+$/, '');

/** What the learner did with earlier wordings of a question. */
export function rewrittenSince(position: UnitPosition, id: string) {
  const earlier = Object.entries(position.checks)
    .filter(([other]) => other !== id && questionStem(other) === questionStem(id))
    .map(([, draft]) => draft);
  return {
    answered: earlier.some((d) => d.submittedAttemptId),
    seen: earlier.some((d) => d.submittedAttemptId || d.outcomeViewed),
  };
}

export function recordCourseAnswer(
  state: LearnerState,
  unitId: string,
  check: TeachingCheck,
  kind: CourseAttempt['kind'],
  releaseId: string,
  now: number,
  id: string,
): LearnerState {
  const position = state.units[unitId] || newPosition(now);
  const draft = position.checks[check.id];
  const option = check.options.find((o) => o.id === draft?.selected);
  if (!draft || !option || draft.submittedAttemptId) return state;
  // A new wording of a case they know the end of is help. A review is always from memory.
  const outcomeViewed =
    !!draft.outcomeViewed ||
    (kind !== 'retry' && rewrittenSince(position, check.id).seen);
  const attempt: CourseAttempt = {
    id,
    unitId,
    questionId: check.id,
    kind,
    selected: option.id,
    correct: option.correct,
    guess: draft.guess,
    hintUsed: draft.hintUsed,
    outcomeViewed,
    at: now,
    releaseId,
    conceptIds: check.conceptIds,
    snapshot: structuredClone(check),
  };
  // An unresolved mistake needs a changed retry; viewing a worked answer cannot clear it.
  const pendingRepair = state.reviews[unitId]?.needsReview && kind !== 'retry';
  const review = scheduleReview(
    state.reviews[unitId],
    option.correct && !pendingRepair,
    draft.guess || draft.hintUsed || outcomeViewed,
    now,
  );
  return {
    ...state,
    attempts: [...state.attempts, attempt],
    reviews: { ...state.reviews, [unitId]: review },
    units: {
      ...state.units,
      [unitId]: {
        ...position,
        checks: {
          ...position.checks,
          [check.id]: { ...draft, submittedAttemptId: id },
        },
      },
    },
  };
}
export function dueUnits(state: LearnerState, now: number): string[] {
  return Object.entries(state.reviews)
    .filter(([, r]) => r.needsReview || r.dueAt <= now)
    .sort((a, b) => a[1].dueAt - b[1].dueAt)
    .map(([id]) => id);
}
export function courseEvidence(state: LearnerState) {
  return {
    visited: Object.keys(state.units).length,
    attempted: new Set(state.attempts.map((a) => a.questionId)).size,
    transfers: new Set(
      state.attempts.filter((a) => a.kind === 'transfer').map((a) => a.unitId),
    ).size,
    supportedConcepts: new Set(state.attempts.flatMap((a) => a.conceptIds))
      .size,
  };
}

/** Current checks define coverage; historical answers remain evidence in their own right. */
export function currentCourseEvidence(
  state: LearnerState,
  manifest: CourseManifest,
) {
  const checks = manifest.units.flatMap((unit) => unit.checks || []);
  const currentIds = new Set(checks.map((check) => check.id));
  const attempts = state.attempts.filter((attempt) =>
    currentIds.has(attempt.questionId),
  );
  const answered = new Set(attempts.map((attempt) => attempt.questionId));
  const assisted = attempts.filter(
    (a) => a.guess || a.hintUsed || a.outcomeViewed,
  );
  const independent = new Set(
    attempts
      .filter((a) => a.correct && !a.guess && !a.hintUsed && !a.outcomeViewed)
      .map((a) => a.questionId),
  );
  const assessed = new Set(checks.flatMap((check) => check.conceptIds));
  const explained = new Set(manifest.units.flatMap((unit) => unit.conceptIds));
  return {
    unanswered: checks.filter((check) => !answered.has(check.id)).length,
    independent: independent.size,
    assisted: assisted.length,
    repeated: attempts.length - answered.size,
    noDirectCheck: [...explained].filter((id) => !assessed.has(id)).length,
  };
}

/** The review closes a lesson, whichever of its other parts somebody chose to read. This says nothing about mastery. */
export const lessonFinished = (state: LearnerState, id: string) =>
  state.attempts.some((a) => a.unitId === id && a.kind === 'retry');

type UnitRecommendation = { unit: UnitSummary; reason: string };

/** Follow the council sequence, inserting an unopened foundation when it is first needed. */
export function recommendRoundTwoUnit(
  state: LearnerState,
  manifest: CourseManifest,
): UnitRecommendation | null {
  const units = new Map(manifest.units.map((unit) => [unit.id, unit]));
  const candidate = roundTwoLessonIds
    .map((id) => units.get(id))
    .find((unit) => unit && !lessonFinished(state, unit.id));
  if (!candidate) return null;
  // Earlier round-two lessons already have a submitted review. The remaining edges
  // point to older lessons, where opening the exact lesson records prerequisite exposure.
  for (const id of candidate.prerequisites ?? []) {
    const unit = units.get(id);
    if (unit && !state.units[id] && !lessonFinished(state, id)) {
      return { unit, reason: `Study this lesson first. It prepares you for “${candidate.title}”.` };
    }
  }
  return { unit: candidate, reason: 'This is the next lesson in the round-two study order.' };
}

/** Study order and declared prerequisite exposure, never an inference of mastery. */
export function recommendCourseUnit(
  state: LearnerState,
  manifest: CourseManifest,
): UnitRecommendation | null {
  const roundTwo = recommendRoundTwoUnit(state, manifest);
  if (roundTwo) return roundTwo;
  // Rewriting a question does not undo the lesson it belongs to.
  const answered = new Set(
    state.attempts.map((attempt) => questionStem(attempt.questionId)),
  );
  const candidate = manifest.units.find(
    (unit) =>
      !lessonFinished(state, unit.id) &&
      (unit.checks || []).some((check) => !answered.has(questionStem(check.id))),
  );
  if (!candidate) return null;
  const encountered = new Set(
    manifest.units
      .filter((unit) => state.units[unit.id])
      .flatMap((unit) => unit.conceptIds),
  );
  const unitIds = new Set(manifest.units.map((unit) => unit.id));
  const missing = (candidate.prerequisites || []).filter((id) =>
    unitIds.has(id) ? !state.units[id] : !encountered.has(id),
  );
  const earlier = manifest.units.slice(0, manifest.units.indexOf(candidate));
  const prerequisite = earlier.find(
    (unit) =>
      !state.units[unit.id] &&
      (missing.includes(unit.id) ||
        unit.conceptIds.some((id) => !unitIds.has(id) && missing.includes(id))),
  );
  if (prerequisite)
    return {
      unit: prerequisite,
      reason: `This lesson explains an idea you need for “${candidate.title}”. Opening it records a visit; only answers show what you can do.`,
    };
  return {
    unit: candidate,
    reason: state.units[candidate.id]
      ? 'You have opened this lesson, but at least one of its questions is still unanswered.'
      : candidate.prerequisites?.length
        ? missing.length
          ? 'This is the next lesson you have not answered. It builds on some lessons you have not opened yet. You can still start here.'
          : 'This is the next lesson you have not answered. You have opened the lessons it builds on, which is not the same as knowing them.'
        : 'This is the next lesson in order. You do not need another lesson first.',
  };
}

const object = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === 'object' && !Array.isArray(x);
const finite = (x: unknown): x is number =>
  typeof x === 'number' && Number.isFinite(x) && x >= 0;
const strings = (x: unknown): x is string[] =>
  Array.isArray(x) && x.every((v) => typeof v === 'string');
const safeKey = (s: string) =>
  s !== '__proto__' && s !== 'constructor' && s !== 'prototype';
function validCheck(c: unknown): c is TeachingCheck {
  if (
    !object(c) ||
    typeof c.id !== 'string' ||
    typeof c.prompt !== 'string' ||
    !strings(c.conceptIds) ||
    typeof c.hint !== 'string' ||
    !Array.isArray(c.options) ||
    c.options.length < 2
  )
    return false;
  return (
    new Set(c.options.map((option) => (object(option) ? option.id : undefined)))
      .size === c.options.length &&
    c.options.every(
      (o) =>
        object(o) &&
        typeof o.id === 'string' &&
        typeof o.label === 'string' &&
        typeof o.correct === 'boolean' &&
        typeof o.feedback === 'string' &&
        typeof o.repairStateId === 'string',
    ) &&
    c.options.filter((o) => o.correct).length === 1
  );
}
/** Unknown historical IDs are retained; damaged records are rejected without replacement. */
export function validateLearnerState(input: unknown): LearnerState {
  const fail = () => {
    throw new Error(
      'This course backup is incomplete or damaged. Your current progress has not changed.',
    );
  };
  if (
    !object(input) ||
    input.version !== 1 ||
    !(input.lastUnitId === null || typeof input.lastUnitId === 'string') ||
    !object(input.units) ||
    !Array.isArray(input.attempts) ||
    !object(input.reviews) ||
    !object(input.preferences)
  )
    return fail();
  const p = input.preferences;
  if (
    !['step', 'slow'].includes(String(p.pace)) ||
    !['new', 'experienced'].includes(String(p.experience)) ||
    typeof p.reducedMotion !== 'boolean' ||
    !['light', 'dark'].includes(String(p.theme))
  )
    return fail();
  for (const [key, u] of Object.entries(input.units)) {
    if (
      !safeKey(key) ||
      !object(u) ||
      !stages.includes(u.stage as Stage) ||
      !Number.isInteger(u.step) ||
      !finite(u.step) ||
      typeof u.variant !== 'string' ||
      !finite(u.visitedAt) ||
      typeof u.note !== 'string' ||
      !object(u.checks)
    )
      return fail();
    for (const [id, d] of Object.entries(u.checks))
      if (
        !safeKey(id) ||
        !object(d) ||
        !(d.selected === null || typeof d.selected === 'string') ||
        typeof d.guess !== 'boolean' ||
        typeof d.hintUsed !== 'boolean' ||
        !(
          d.outcomeViewed === undefined || typeof d.outcomeViewed === 'boolean'
        ) ||
        !(
          d.submittedAttemptId === undefined ||
          typeof d.submittedAttemptId === 'string'
        )
      )
        return fail();
    if (
      u.exploration !== undefined &&
      (!object(u.exploration) ||
        Object.entries(u.exploration).some(
          ([k, v]) =>
            !safeKey(k) || !(typeof v === 'string' || typeof v === 'boolean'),
        ))
    )
      return fail();
  }
  const ids = new Set<string>();
  for (const a of input.attempts) {
    if (
      !object(a) ||
      typeof a.id !== 'string' ||
      ids.has(a.id) ||
      typeof a.unitId !== 'string' ||
      typeof a.questionId !== 'string' ||
      !['prediction', 'transfer', 'retry'].includes(String(a.kind)) ||
      typeof a.selected !== 'string' ||
      typeof a.correct !== 'boolean' ||
      typeof a.guess !== 'boolean' ||
      typeof a.hintUsed !== 'boolean' ||
      !(
        a.outcomeViewed === undefined || typeof a.outcomeViewed === 'boolean'
      ) ||
      !finite(a.at) ||
      typeof a.releaseId !== 'string' ||
      !strings(a.conceptIds) ||
      !validCheck(a.snapshot)
    )
      return fail();
    const chosen = a.snapshot.options.find((o) => o.id === a.selected);
    if (
      !chosen ||
      chosen.correct !== a.correct ||
      a.snapshot.id !== a.questionId ||
      JSON.stringify(a.snapshot.conceptIds) !== JSON.stringify(a.conceptIds)
    )
      return fail();
    ids.add(a.id);
  }
  for (const [key, r] of Object.entries(input.reviews))
    if (
      !safeKey(key) ||
      !object(r) ||
      !finite(r.dueAt) ||
      !finite(r.lastAt) ||
      !finite(r.intervalDays) ||
      typeof r.needsReview !== 'boolean'
    )
      return fail();
  const attemptsById = new Map(
    (input.attempts as CourseAttempt[]).map((attempt) => [attempt.id, attempt]),
  );
  for (const [unitId, unit] of Object.entries(input.units))
    for (const [questionId, draft] of Object.entries(
      (unit as UnitPosition).checks,
    )) {
      if (!draft.submittedAttemptId) continue;
      const attempt = attemptsById.get(draft.submittedAttemptId);
      if (
        !attempt ||
        attempt.unitId !== unitId ||
        attempt.questionId !== questionId ||
        attempt.selected !== draft.selected
      )
        return fail();
    }
  return structuredClone(input) as LearnerState;
}

/** Preserve both stores if one write fails during a combined import. */
export function writeProgressBackup(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
  backup: { course?: LearnerState; pilot?: unknown },
) {
  const writes: [string, string][] = [];
  if (backup.course)
    writes.push([COURSE_STORAGE_KEY, JSON.stringify(backup.course)]);
  if (backup.pilot)
    writes.push(['cissp-buddy:v1', JSON.stringify(backup.pilot)]);
  const previous = writes.map(([key]) => [key, storage.getItem(key)] as const);
  let completed = 0;
  try {
    for (const [key, value] of writes) {
      storage.setItem(key, value);
      completed += 1;
    }
  } catch (error) {
    let rollbackFailed = false;
    for (const [key, value] of previous.slice(0, completed).reverse()) {
      try {
        if (value === null) storage.removeItem(key);
        else storage.setItem(key, value);
      } catch {
        rollbackFailed = true;
      }
    }
    if (rollbackFailed)
      throw new Error(
        'Restore was interrupted and the browser also blocked recovery. Some stored records may have changed. Keep this page open and export your current progress and untouched stored records before reloading.',
      );
    throw error;
  }
}

export function repairPosition(
  model: TeachingModel,
  stateId: string,
): Pick<UnitPosition, 'step' | 'variant'> {
  const base = model.states.findIndex((s) => s.id === stateId);
  if (base >= 0) return { step: base, variant: 'base' };
  for (const variant of model.variants || []) {
    const step = variant.states.findIndex((s) => s.id === stateId);
    if (step >= 0) return { step, variant: variant.id };
  }
  return { step: 0, variant: 'base' };
}

/** Record answer exposure per check without rewriting already committed evidence. */
export function markViewedOutcomes(
  position: UnitPosition,
  model: TeachingModel,
  variantId: string,
): UnitPosition {
  const variant = model.variants?.find((item) => item.id === variantId);
  const ids = variant
    ? [
        model.transfer.id,
        ...(model.retry.options.some((option) =>
          variant.states.some((state) => state.id === option.repairStateId),
        )
          ? [model.retry.id]
          : []),
      ]
    : [model.prediction.id];
  const checks = { ...position.checks };
  for (const id of ids) {
    const draft = checks[id] || emptyDraft();
    if (!draft.submittedAttemptId)
      checks[id] = { ...draft, outcomeViewed: true };
  }
  return { ...position, checks };
}

type TeachingVariant = NonNullable<TeachingModel['variants']>[number];
/** A changed case overrides only the parts its author restated. */
export function effectiveTeaching(
  model: TeachingModel,
  variant?: TeachingVariant,
): TeachingModel {
  if (!variant) return model;
  return {
    ...model,
    nodes: variant.nodes || model.nodes,
    edges: variant.edges || model.edges,
    lanes: variant.lanes || model.lanes,
    matrix: variant.matrix || model.matrix,
    evidenceRecord: variant.evidenceRecord || model.evidenceRecord,
    spatialPlan: variant.spatialPlan || model.spatialPlan,
    quantitative: variant.quantitative || model.quantitative,
  };
}

/** Only the boxes and arrows that a step is about, so a small screen starts with what matters. */
export function closeUp(
  model: TeachingModel,
  state: TeachingModel['states'][number],
): { model: TeachingModel; state: TeachingModel['states'][number] } {
  const lit = new Set(state.activeNodeIds);
  for (const i of state.activeEdgeIndexes || []) {
    lit.add(model.edges[i].from);
    lit.add(model.edges[i].to);
  }
  if (lit.size < 2 || lit.size === model.nodes.length) return { model, state };
  const nodes = model.nodes.filter((node) => lit.has(node.id));
  const kept = model.edges.flatMap((edge, i) =>
    lit.has(edge.from) && lit.has(edge.to) ? [i] : [],
  );
  return {
    model: {
      ...model,
      nodes,
      edges: kept.map((i) => model.edges[i]),
      lanes: model.lanes?.filter((lane) => nodes.some((node) => node.lane === lane.id)),
    },
    state: {
      ...state,
      activeEdgeIndexes: (state.activeEdgeIndexes || []).map((i) => kept.indexOf(i)),
    },
  };
}

/** A picture beside feedback must not expose the outcome of a check still to be answered. */
export function pictureIsSafe(
  position: UnitPosition,
  model: TeachingModel,
  stateId: string,
): boolean {
  const known = [model, ...(model.variants || [])].some((part) =>
    part.states.some((s) => s.id === stateId),
  );
  if (!known) return false;
  const { variant } = repairPosition(model, stateId);
  const after = markViewedOutcomes(position, model, variant).checks;
  return Object.keys(after).every(
    (id) =>
      !!after[id].outcomeViewed === !!position.checks[id]?.outcomeViewed,
  );
}
