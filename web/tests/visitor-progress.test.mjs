import '../scripts/qa-tsx-loader.mjs';
import { registerHooks } from 'node:module';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { courseCarryOver, pilotCarryOver } from '../lib/learner/carry-over.ts';
import { clearVisitor, readVisitor, visitorKey, writeVisitor } from '../lib/learner/visitor.ts';
import {
  emptyLearnerState,
  newPosition,
  recordCourseAnswer,
  validateLearnerState,
} from '../lib/course/learner-state.ts';
import { assertCourseAnswersPreserved, assertPilotAnswersPreserved } from '../lib/learner/records.ts';
import { emptyState } from '../lib/study-state.ts';

registerHooks({
  load: (url, context, next) =>
    url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context),
});
const { signInIssue } = await import('../lib/learner/account.tsx');

const check = (id) => ({
  id,
  prompt: 'What should happen?',
  conceptIds: ['one'],
  hint: 'Compare them.',
  options: ['right', 'wrong'].map((name) => ({
    id: name,
    label: name,
    correct: name === 'right',
    feedback: 'Because.',
    repairStateId: 'case',
  })),
});
/** Answer a question the way the course does. */
function answer(state, unitId, questionId, { selected = 'right', at = 1000, kind = 'prediction' } = {}) {
  const position = state.units[unitId] || newPosition(at);
  const drafted = {
    ...state,
    lastUnitId: unitId,
    units: {
      ...state.units,
      [unitId]: {
        ...position,
        visitedAt: at,
        checks: { ...position.checks, [questionId]: { selected, guess: false, hintUsed: false } },
      },
    },
  };
  return recordCourseAnswer(drafted, unitId, check(questionId), kind, 'release', at, `${unitId}-${questionId}-${at}`);
}
const first = 'risk-prediction-v1-aaaaaaaaaaaa';
const second = 'risk-transfer-v1-bbbbbbbbbbbb';

test('answers from this browser join the account and nothing saved there changes', () => {
  const account = answer(emptyLearnerState(), 'risk', first, { selected: 'wrong', at: 1000 });
  const visitor = answer(emptyLearnerState(), 'access', first, { at: 2000 });
  const joined = courseCarryOver.join(account, visitor);
  assert.doesNotThrow(() => validateLearnerState(joined));
  assert.doesNotThrow(() => assertCourseAnswersPreserved(account, joined));
  assert.deepEqual(joined.attempts, [...account.attempts, ...visitor.attempts]);
  assert.deepEqual(joined.units.risk, account.units.risk);
  assert.deepEqual(joined.reviews.risk, account.reviews.risk);
  assert.equal(joined.lastUnitId, 'access', 'The learner stays in the lesson they are reading');
  assert.deepEqual(courseCarryOver.join(joined, visitor).attempts, joined.attempts, 'Twice adds nothing');
});

test('a question the account already answered keeps that answer, and the repeat counts as helped', () => {
  const account = answer(emptyLearnerState(), 'risk', first, { selected: 'wrong', at: 1000 });
  const visitor = answer(answer(emptyLearnerState(), 'risk', first, { at: 5000 }), 'risk', second, {
    kind: 'transfer',
    at: 6000,
  });
  const joined = courseCarryOver.join(account, visitor);
  assert.doesNotThrow(() => validateLearnerState(joined));
  assert.equal(joined.units.risk.checks[first].selected, 'wrong');
  assert.equal(joined.units.risk.checks[second].selected, 'right');
  assert.equal(joined.attempts[1].outcomeViewed, true, 'The outcome was known from the first answer');
  assert.equal(joined.attempts[2].outcomeViewed, false);
  assert.equal(joined.reviews.risk.needsReview, true, 'A mistake stays due');
  assert.ok(joined.reviews.risk.dueAt <= account.reviews.risk.dueAt);
});

test('both notes and the latest place in a lesson are kept', () => {
  const account = emptyLearnerState();
  account.units.risk = { ...newPosition(1000), stage: 'predict', note: 'Mine' };
  const visitor = emptyLearnerState();
  visitor.units.risk = { ...newPosition(2000), stage: 'review', note: 'New' };
  const joined = courseCarryOver.join(account, visitor);
  assert.equal(joined.units.risk.note, 'Mine\n\nNew');
  assert.equal(joined.units.risk.stage, 'review');
  assert.equal(courseCarryOver.join(visitor, account).units.risk.stage, 'review');
  assert.equal(courseCarryOver.started(emptyLearnerState()), false);
  assert.equal(courseCarryOver.started(account), true);
});

test('the earlier lessons follow the same rules', () => {
  const attempt = (id, questionId) => ({ id, questionId, repeated: false });
  const account = { ...emptyState(), visited: ['a'], attempts: [attempt('1', 'q1')], notes: [{ id: 'n' }] };
  const visitor = {
    ...emptyState(),
    visited: ['a', 'b'],
    attempts: [attempt('2', 'q1'), attempt('3', 'q2')],
    notes: [{ id: 'n' }, { id: 'm' }],
  };
  const joined = pilotCarryOver.join(account, visitor);
  assert.doesNotThrow(() => assertPilotAnswersPreserved(account, joined));
  assert.deepEqual(joined.visited, ['a', 'b']);
  assert.deepEqual(joined.attempts.map((a) => a.repeated), [false, true, false]);
  assert.deepEqual(joined.notes.map((n) => n.id), ['n', 'm']);
  assert.equal(pilotCarryOver.started(emptyState()), false);
  assert.equal(pilotCarryOver.started(account), true);
});

const stored = new Map();
const storage = {
  getItem: (key) => stored.get(key) ?? null,
  setItem: (key, value) => void stored.set(key, value),
  removeItem: (key) => void stored.delete(key),
};
beforeEach(() => {
  stored.clear();
  globalThis.window = { localStorage: storage };
});
test('a visitor finds the same progress again until it is cleared', () => {
  const state = answer(emptyLearnerState(), 'risk', first);
  assert.equal(readVisitor('course', validateLearnerState), null);
  assert.equal(writeVisitor('course', state), true);
  assert.deepEqual(readVisitor('course', validateLearnerState), JSON.parse(JSON.stringify(state)));
  assert.equal(readVisitor('pilot', (value) => value), null);
  clearVisitor('course');
  assert.equal(stored.size, 0);
});
test('a damaged copy is set aside and never written over', () => {
  stored.set(visitorKey('course'), '{"version":9}');
  assert.equal(readVisitor('course', validateLearnerState), null);
  writeVisitor('course', emptyLearnerState());
  assert.equal(stored.get(`${visitorKey('course')}:damaged`), '{"version":9}');
});
test('a browser that blocks storage says so instead of failing', () => {
  globalThis.window = {
    get localStorage() {
      throw new Error('Blocked');
    },
  };
  assert.equal(readVisitor('course', validateLearnerState), null);
  assert.equal(writeVisitor('course', emptyLearnerState()), false);
  assert.doesNotThrow(() => clearVisitor('course'));
});
test('closing the Google window is not reported as a problem', () => {
  assert.equal(signInIssue({ code: 'auth/popup-closed-by-user' }), '');
  assert.match(signInIssue({ code: 'auth/popup-blocked' }), /Allow pop-ups/);
  for (const error of [new Error('Firebase: Error (auth/internal-error).'), null])
    assert.doesNotMatch(signInIssue(error), /Firebase|auth\//);
});
