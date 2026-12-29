import '../scripts/qa-tsx-loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  emptyLearnerState,
  newPosition,
  recommendCourseUnit,
} from '../lib/course/learner-state.ts';
const { CourseToday } = await import('../components/course-today.tsx');
const json = (path) =>
  JSON.parse(
    readFileSync(new URL(`../lib/data/course/${path}`, import.meta.url)),
  );
const manifest = json('manifest.json');
const render = (state, props = {}) =>
  renderToStaticMarkup(
    React.createElement(CourseToday, { manifest, state, now: 1000, ...props }),
  );
const primaryCount = (html) =>
  (html.match(/class="course-primary"/g) || []).length;

test('new learner sees the recommended real unit and one primary action', () => {
  const state = emptyLearnerState();
  const recommendation = recommendCourseUnit(state, manifest);
  const html = render(state);
  assert.match(html, /<h1>Today<\/h1>/);
  assert.ok(html.includes(recommendation.unit.title));
  assert.ok(
    html.includes(recommendation.unit.outcome.replaceAll('&', '&amp;')),
  );
  assert.ok(html.includes(recommendation.reason));
  assert.equal(primaryCount(html), 1);
  assert.match(html, /class="course-primary" href="#\/unit\/d4-o01-layers-tunnels-planes"/);
  assert.doesNotMatch(
    html,
    /journey-preview|domain-overview|Units visited|Next unanswered unit/,
  );
});

test('round two follows the delivered order and inserts each unopened foundation', () => {
  const path = [
    ['d4-o01-following-a-message', ['d4-o01-layers-tunnels-planes']],
    ['d4-o01-finding-names-and-addresses', []],
    ['d4-o01-topology-and-service-quality', []],
    ['d4-o02-upgrading-an-office-link', ['d4-o01-finding-names-and-addresses', 'd4-o01-topology-and-service-quality']],
    ['d3-o06-shared-key-bulk-data', ['d3-o06-cryptographic-primitives']],
    ['d4-o01-wireless-capacity-and-admission', ['d4-o01-topology-and-service-quality', 'd3-o06-shared-key-bulk-data']],
    ['d7-o07-flooding-a-service', []],
    ['d7-o10-raid-and-backups', []],
    ['d8-o02-how-code-runs', []],
    ['d3-o04-keeping-programs-apart', ['d8-o02-how-code-runs']],
    ['d8-o05-malware-kinds', []],
    ['d5-o02-linking-device-to-account', ['d5-o02-identification-authentication-strategy']],
    ['d5-o02-proving-identity-with-independent-factors', ['d5-o02-identification-authentication-strategy']],
    ['d2-o06-hiding-identity-in-data', []],
    ['d1-o09-access-intent-and-persistence', []],
    ['d1-o12-pretexting-and-baiting', ['d1-o12-security-awareness']],
  ];
  const roundTwoIds = new Set(path.map(([id]) => id));
  const state = emptyLearnerState();
  for (const [id, prerequisites] of path) {
    assert.deepEqual(manifest.units.find((unit) => unit.id === id).prerequisites, prerequisites, id);
    for (const prerequisite of prerequisites) {
      if (roundTwoIds.has(prerequisite) || state.units[prerequisite]) continue;
      assert.equal(recommendCourseUnit(state, manifest).unit.id, prerequisite, id);
      state.units[prerequisite] = newPosition(100);
    }
    assert.equal(recommendCourseUnit(state, manifest).unit.id, id);
    // A past review submission completes the lesson regardless of its result or wording.
    state.attempts.push({ unitId: id, kind: 'retry', questionId: `${id}-review-v1`, correct: false });
  }
  assert.equal(recommendCourseUnit(state, manifest).unit.id, 'd1-o01-professional-ethics');
});

test('a saved stage and due review stay accessible while an earlier lesson remains pending', () => {
  const state = emptyLearnerState();
  const foundation = 'd4-o01-layers-tunnels-planes';
  const first = 'd4-o01-following-a-message';
  const later = 'd4-o01-finding-names-and-addresses';
  state.units[foundation] = newPosition(100);
  state.units[first] = newPosition(100);
  state.lastUnitId = later;
  state.units[later] = { ...newPosition(100), stage: 'transfer' };
  state.reviews[foundation] = { dueAt: 900 };
  const html = render(state);
  assert.ok(html.includes(`class="course-primary" href="#/unit/${later}/transfer"`));
  assert.match(html, /Next unanswered unit<\/small><strong>Follow a message across a network/);
  assert.match(html, /today-due" href="#\/practice"/);
  assert.match(html, /Oldest first/);
  state.attempts.push({ unitId: later, kind: 'retry', questionId: 'existing-review' });
  assert.equal(recommendCourseUnit(state, manifest).unit.id, first);
});

test('saved canonical unit remains the primary resume destination', () => {
  const state = emptyLearnerState();
  const unit = manifest.units[3];
  state.lastUnitId = unit.id;
  state.units[unit.id] = newPosition(100);
  const html = render(state);
  assert.ok(html.includes(`class="course-primary" href="#/unit/${unit.id}"`));
  assert.match(html, /Resume learning/);
  assert.equal(primaryCount(html), 1);
  assert.match(html, /Next unanswered unit/);
  // The address alone would open the memory map, so the link names the part that was open.
  state.units[unit.id].stage = 'transfer';
  assert.ok(render(state).includes(`class="course-primary" href="#/unit/${unit.id}/transfer"`));
});

test('same recommended and resumed unit does not duplicate the next action', () => {
  const state = emptyLearnerState();
  state.lastUnitId = recommendCourseUnit(state, manifest).unit.id;
  const html = render(state);
  assert.equal(primaryCount(html), 1);
  assert.doesNotMatch(html, /Next unanswered unit/);
});

test('unseen cross-domain resume shows neutral context without revealing the answer or changing assistance', () => {
  const index = json('connections-index.json');
  const connection = json(`connections/${index.cases[0].id}.json`);
  const state = emptyLearnerState();
  state.lastUnitId = connection.id;
  state.units[connection.id] = newPosition(100);
  const before = structuredClone(state);
  const html = render(state, { connection });
  assert.ok(html.includes(connection.title));
  assert.ok(html.includes(connection.model.scenario.replaceAll('&', '&amp;')));
  assert.ok(!html.includes(connection.model.takeaway.replaceAll('&', '&amp;')));
  assert.ok(
    !html.includes(connection.model.focalRelation.replaceAll('&', '&amp;')),
  );
  assert.deepEqual(state, before);
  assert.equal(state.units[connection.id].step, 0);
  assert.ok(!state.units[connection.id].exploration?.workedOutcomeVisible);
  assert.deepEqual(state.units[connection.id].checks, {});
  assert.ok(
    html.includes(`class="course-primary" href="#/unit/${connection.id}"`),
  );
  assert.equal(primaryCount(html), 1);
});

test('pending or failed cross-domain resume does not start a different unit', () => {
  const state = emptyLearnerState();
  state.lastUnitId = 'cross-governance-risk--reopen-risk';
  assert.match(render(state), /Opening your saved cross-domain case/);
  assert.equal(primaryCount(render(state)), 0);
  const html = render(state, { connectionError: 'Unavailable.' });
  assert.match(html, /Try loading your case again/);
  assert.match(html, /Your saved place is unchanged/);
  assert.ok(html.includes(`href="#/unit/${state.lastUnitId}"`));
  assert.equal(primaryCount(html), 1);
});
