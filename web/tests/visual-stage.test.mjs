import '../scripts/qa-tsx-loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { gridLayout } from '../lib/course/stage-layout.ts';
import {
  closeUp,
  effectiveTeaching,
  newPosition,
  pictureIsSafe,
} from '../lib/course/learner-state.ts';
const { VisualStage, roomyGeometry: lay, placeChips } = await import(
  '../components/visual-stage.tsx'
);
/** Several tests look at the same layout, so work it out once. */
const laid = new Map();
function roomyGeometry(model, width, statuses, guided) {
  if (!laid.has(model)) laid.set(model, new Map());
  const known = laid.get(model);
  const key = JSON.stringify([width, statuses, guided]);
  if (!known.has(key)) known.set(key, lay(model, width, statuses, guided));
  return known.get(key);
}
const course = new URL('../lib/data/course/', import.meta.url);
const lessons = ['units', 'connections'].flatMap((folder) =>
  readdirSync(new URL(`${folder}/`, course)).map((file) =>
    JSON.parse(readFileSync(new URL(`${folder}/${file}`, course), 'utf8')),
  ),
);
// Lay out what the learner sees, with the arrow labels and card notes of the lesson guide.
const { withGuide } = await import('../lib/course/guide.ts');
const whole = lessons.flatMap((lesson) => {
  const guide = JSON.parse(
    readFileSync(new URL(`../guides/${lesson.id}.json`, course), 'utf8'),
  );
  const model = withGuide({ teaching: lesson.teaching || lesson.model }, guide).teaching;
  return [
    { id: lesson.id, model, states: model.states },
    ...(model.variants || []).map((v) => ({
      id: `${lesson.id}/${v.id}`,
      model: effectiveTeaching(model, v),
      states: v.states,
    })),
  ];
});
// The picture beside an answer shows only the parts its step is about.
const close = whole.flatMap(({ id, model, states }) =>
  states.map((state) => {
    const near = closeUp(model, state);
    return { id: `${id}/${state.id} close-up`, model: near.model, states: [near.state] };
  }),
);
const cases = [...whole, ...close];
const area = (a, b) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
// Phone, tablet, laptop beside the guide panel, and full-width stages.
const widths = [318, 560, 700, 900];
/** A close-up only appears below an answer: on a phone, or across the reading column. */
const widthsOf = (id, more = []) =>
  id.endsWith('close-up') ? [318, 810] : [...more, ...widths];

test('every authored entity has its own cell, inside its own lane', () => {
  for (const { id, model } of cases)
    for (const narrow of [false, true]) {
      const layout = gridLayout(model, narrow);
      const cells = [...layout.cells.values()].map((c) => `${c.col},${c.row}`);
      assert.equal(new Set(cells).size, model.nodes.length, id);
      for (const n of model.nodes) {
        const lane = layout.lanes.find((l) => l.id === n.lane);
        if (!layout.lanes.length) continue;
        const cell = layout.cells.get(n.id);
        const place = layout.laneAxis === 'col' ? cell.col : cell.row;
        assert.ok(place >= lane.from && place <= lane.to, `${id}/${n.id} lane`);
      }
    }
});

test('cards fit the stage without overlapping and arrows avoid unrelated cards', () => {
  for (const { id, model, states } of cases)
    for (const width of widthsOf(id))
      for (const state of states) {
        const g = roomyGeometry(model, width, state.statuses, state.activeEdgeIndexes);
        const boxes = [...g.boxes];
        boxes.forEach(([a, box], i) => {
          assert.ok(
            box.x >= 0 && box.x + box.w <= width && box.y >= 0 && box.y + box.h <= g.height,
            `${id}/${a} inside a ${width}px stage`,
          );
          for (const [b, other] of boxes.slice(i + 1))
            assert.equal(area(box, other), 0, `${id}: ${a} overlaps ${b}`);
        });
        model.edges.forEach((edge, i) => {
          const route = g.routes[i];
          assert.ok(route, `${id} edge ${i} is drawn`);
          for (const [n, box] of boxes)
            if (n !== edge.from && n !== edge.to)
              assert.ok(
                !route.samples.some(
                  (p) => p.x > box.x && p.x < box.x + box.w && p.y > box.y && p.y < box.y + box.h,
                ),
                `${id} edge ${i} crosses ${n} at ${width}px`,
              );
          if (edge.kind === 'blocked') {
            const to = g.boxes.get(edge.to);
            assert.ok(
              route.end.x <= to.x - 16 || route.end.x >= to.x + to.w + 16 ||
                route.end.y <= to.y - 16 || route.end.y >= to.y + to.h + 16,
              `${id} edge ${i} stops before its target`,
            );
          }
        });
      }
});

test('relationship labels for every step stay in view and never hide a card', () => {
  for (const { id, model, states } of cases)
    for (const width of widthsOf(id))
      for (const state of states) {
        const g = roomyGeometry(model, width, state.statuses, state.activeEdgeIndexes);
        const chips = placeChips(g, model.edges, state.activeEdgeIndexes || [], width);
        const list = [...chips.values()];
        list.forEach((chip, i) => {
          assert.ok(chip.x >= 0 && chip.x + chip.w <= width && chip.y >= 0 && chip.y + chip.h <= g.height);
          for (const [n, card] of g.boxes)
            assert.ok(
              area(chip, card) <= card.w * card.h * 0.12,
              `${id}/${state.id} label covers ${n} at ${width}px (${Math.round((area(chip, card) / card.w / card.h) * 100)}%)`,
            );
          for (const other of list.slice(i + 1))
            assert.ok(area(chip, other) <= chip.w * chip.h * 0.12, `${id}/${state.id} labels collide at ${width}px`);
        });
      }
});

test('a relationship label never sits on or beside another arrow', () => {
  let placed = 0,
    numbered = 0;
  for (const { id, model, states } of cases)
    for (const width of widthsOf(id))
      for (const state of states) {
        const shown = state.activeEdgeIndexes || [];
        const g = roomyGeometry(model, width, state.statuses, shown);
        const chips = placeChips(g, model.edges, shown, width);
        numbered += shown.length - chips.size;
        for (const [i, chip] of chips) {
          placed += 1;
          const inside = (route) =>
            route.samples.filter(
              (p) => p.x > chip.x && p.x < chip.x + chip.w && p.y > chip.y && p.y < chip.y + chip.h,
            ).length;
          const own = inside(g.routes[i]);
          g.routes.forEach((route, j) => {
            if (route && j !== i)
              assert.ok(inside(route) <= own, `${id}/${state.id} label ${i + 1} lies on arrow ${j + 1} at ${width}px`);
          });
        }
      }
  assert.ok(placed > numbered, 'most relationships still carry their words');
});

test('every arrow stays inside the picture, on small phones too', () => {
  for (const { id, model, states } of cases)
    for (const width of widthsOf(id, [294, 326, 358])) {
      const { routes, height } = roomyGeometry(model, width, states[0].statuses, []);
      routes.forEach((route, i) =>
        route?.samples.forEach((p) =>
          assert.ok(
            p.x >= 2 && p.x <= width - 2 && p.y >= 0 && p.y <= height,
            `${id} arrow ${i + 1} leaves the picture at ${width}px`,
          ),
        ),
      );
    }
});

test('a close-up keeps every part its step lights up', () => {
  for (const [i, { id, model, states }] of whole.flatMap((one) =>
    one.states.map((state) => ({ ...one, states: [state] })),
  ).entries()) {
    const [near] = close[i].states;
    assert.deepEqual(near.activeNodeIds, states[0].activeNodeIds, id);
    const ends = (part, state) =>
      (state.activeEdgeIndexes || []).map((e) => `${part.edges[e].from}>${part.edges[e].to}`);
    assert.deepEqual(ends(close[i].model, near), ends(model, states[0]), id);
  }
});

test('number badges never stack on top of each other', () => {
  for (const { id, model, states } of cases)
    for (const width of widthsOf(id)) {
      const { routes } = roomyGeometry(model, width, states[0].statuses, []);
      const spots = routes.filter(Boolean).map((r) => r.middle);
      spots.forEach((p, i) =>
        spots.slice(i + 1).forEach((q) =>
          assert.ok(Math.hypot(p.x - q.x, p.y - q.y) >= 20, `${id} badges overlap at ${width}px`),
        ),
      );
    }
});

test('a relationship without room for its label is spelled out beside its number', () => {
  const crowdedCase = cases.find((c) => c.id.includes('d1-o06'));
  const state = crowdedCase.states.find((s) => s.activeEdgeIndexes?.length > 1);
  const html = renderToStaticMarkup(
    React.createElement(VisualStage, { model: crowdedCase.model, state, initialWidth: 640 }),
  );
  const words = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  for (const i of state.activeEdgeIndexes)
    assert.ok(words.includes(crowdedCase.model.edges[i].label));
});

test('the stage names every entity and relationship for assistive technology', () => {
  const { model, states } = cases.find((c) => c.id === 'd5-o04-authorization-mechanisms');
  const html = renderToStaticMarkup(React.createElement(VisualStage, { model, state: states[1] }));
  assert.equal((html.match(/data-node=/g) || []).length, model.nodes.length);
  assert.equal((html.match(/aria-label="Relationship \d+:/g) || []).length, model.edges.length);
});

test('feedback pictures never reveal an unanswered changed case', () => {
  const { model } = cases.find((c) => c.model.variants?.length);
  const position = newPosition(1);
  const base = model.states[1].id,
    changed = model.variants[0].states[0].id;
  assert.equal(pictureIsSafe(position, model, base), false, 'prediction still open');
  position.checks[model.prediction.id] = {
    selected: 'x', guess: false, hintUsed: false, submittedAttemptId: 'a',
  };
  assert.equal(pictureIsSafe(position, model, base), true);
  assert.equal(pictureIsSafe(position, model, changed), false, 'transfer still open');
  assert.equal(pictureIsSafe(position, model, 'missing-state'), false);
});

test('styles for the moving dashes never reach the arrows themselves', () => {
  const css = readFileSync(new URL('../components/visual.css', import.meta.url), 'utf8');
  const kinds = new Set(cases.flatMap(({ model }) => model.edges.map((e) => e.kind || 'flow')));
  // Arrow groups are named edge-<kind>; a bare rule on that name would restyle or hide the arrow.
  for (const kind of kinds)
    assert.doesNotMatch(css, new RegExp(`\\.edge-${kind}\\s*[,{]`), `.edge-${kind} is styled directly`);
  assert.match(css, /\.edge-pulse\s*\{ display: none; \}/);
});
