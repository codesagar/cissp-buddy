import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emptyLearnerState, lessonFinished, newPosition } from '../lib/course/learner-state.ts';
import { conceptName } from '../lib/course/concept-name.ts';
import { searchCourse } from '../lib/course/search.ts';
import { unitStatuses } from '../lib/course/unit-status.ts';
const manifest = JSON.parse(
  readFileSync(new URL('../lib/data/course/manifest.json', import.meta.url), 'utf8'),
);
const now = 1_800_000_000_000;

test('map stations reflect saved visits, answers and review dates only', () => {
  const state = emptyLearnerState();
  const [a, b, c, d] = manifest.units;
  assert.ok([...unitStatuses(state, manifest, now).values()].every((s) => s === 'new'));
  state.units[a.id] = newPosition(now);
  const attempt = (unit, check, correct, extra = {}) => {
    state.units[unit.id] ||= newPosition(now);
    state.attempts.push({
      id: `${unit.id}-${check.id}`, unitId: unit.id, questionId: check.id, kind: ['prediction', 'transfer', 'retry'][unit.checks.indexOf(check)],
      selected: 'a', correct, guess: false, hintUsed: false, at: now - 1000, releaseId: 'r',
      conceptIds: check.conceptIds,
      snapshot: { id: check.id, prompt: 'p', conceptIds: check.conceptIds, hint: '', options: [] },
      ...extra,
    });
  };
  attempt(b, b.checks[0], true);
  for (const check of c.checks) attempt(c, check, true);
  for (const check of d.checks) attempt(d, check, true, { hintUsed: true });
  let status = unitStatuses(state, manifest, now);
  assert.deepEqual([a, b, c, d].map((u) => status.get(u.id)), ['visited', 'answered', 'supported', 'answered']);
  state.reviews[c.id] = { dueAt: now + 1, lastAt: now - 1000, intervalDays: 1, needsReview: false };
  assert.equal(unitStatuses(state, manifest, now).get(c.id), 'supported');
  status = unitStatuses(state, manifest, now + 1);
  assert.equal(status.get(c.id), 'due');
});

test('a lesson whose questions were rewritten after it was answered is not called unanswered', () => {
  const state = emptyLearnerState();
  const [a, b] = manifest.units;
  for (const unit of [a, b]) state.units[unit.id] = newPosition(now);
  a.checks.forEach((check, index) => {
    const id = check.id.replace(/-v\d+-[0-9a-f]{12}$/, '-0123456789ab');
    assert.notEqual(id, check.id);
    state.attempts.push({
      id: `old-${index}`, unitId: a.id, questionId: id, kind: ['prediction', 'transfer', 'retry'][index],
      selected: 'a', correct: true, guess: false, hintUsed: false, at: now - 1000, releaseId: 'r',
      conceptIds: check.conceptIds,
      snapshot: { id, prompt: 'p', conceptIds: check.conceptIds, hint: '', options: [] },
    });
  });
  const status = unitStatuses(state, manifest, now);
  assert.equal(status.get(a.id), 'answered');
  assert.equal(status.get(b.id), 'visited');
});

test('search opens units and concepts by name, best match first', () => {
  assert.deepEqual(searchCourse(manifest, '   '), []);
  assert.deepEqual(searchCourse(manifest, 'no such phrase here'), []);
  for (const unit of manifest.units) {
    const results = searchCourse(manifest, unit.title.toUpperCase(), 50);
    assert.ok(results.some((r) => r.href === `#/unit/${unit.id}`), unit.title);
  }
  const results = searchCourse(manifest, 'key', 5);
  assert.ok(results.length && results.length <= 5);
  const starts = results.map((r) => r.label.toLowerCase().startsWith('key'));
  assert.deepEqual(starts, [...starts].sort((x, y) => Number(y) - Number(x)));
});

test('concept names write acronyms the usual way without changing words', () => {
  assert.equal(conceptName('Tcp Ip Model'), 'TCP IP Model');
  assert.equal(conceptName('Conflict Of Interest'), 'Conflict of Interest');
  for (const label of manifest.units.flatMap((u) => u.conceptLabels || []))
    assert.equal(
      conceptName(label).toLowerCase().replace('wi-fi', 'wifi'),
      label.toLowerCase().replace('wi-fi', 'wifi'),
    );
});

test('an objective number finds its lesson', () => {
  for (const query of ['1.6', 'objective 1.6', ' 1.6 ']) {
    const [first] = searchCourse(manifest, query);
    assert.equal(first.unitId, 'd1-o06-policy-framework', query);
    assert.match(first.label, /^1\.6 /);
  }
  assert.ok(searchCourse(manifest, '8.').every((r) => r.domainId === 8));
});

test('a lesson is finished only when all three kinds of question were answered', () => {
  const attempt = (kind, unitId = 'd1-o06-policy-framework') => ({ kind, unitId });
  const state = (...attempts) => ({ attempts });
  const id = 'd1-o06-policy-framework';
  assert.equal(lessonFinished(state(), id), false);
  assert.equal(
    lessonFinished(state(attempt('prediction'), attempt('transfer'), attempt('retry', 'other')), id),
    false,
  );
  assert.equal(
    lessonFinished(state(attempt('prediction'), attempt('transfer'), attempt('retry')), id),
    true,
  );
});
