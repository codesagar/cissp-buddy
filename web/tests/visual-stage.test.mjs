import '../scripts/qa-tsx-loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { gridLayout } from '../lib/course/stage-layout.ts';
import {
  effectiveTeaching,
  newPosition,
  pictureIsSafe,
} from '../lib/course/learner-state.ts';
const { VisualStage, roomyGeometry, placeChips } = await import(
  '../components/visual-stage.tsx'
);
const course = new URL('../lib/data/course/', import.meta.url);
const lessons = ['units', 'connections'].flatMap((folder) =>
  readdirSync(new URL(`${folder}/`, course)).map((file) =>
    JSON.parse(readFileSync(new URL(`${folder}/${file}`, course), 'utf8')),
  ),
);
const cases = lessons.flatMap((lesson) => {
  const model = lesson.teaching || lesson.model;
  return [
    { id: lesson.id, model, states: model.states },
    ...(model.variants || []).map((v) => ({
      id: `${lesson.id}/${v.id}`,
      model: effectiveTeaching(model, v),
      states: v.states,
    })),
  ];
});
const area = (a, b) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
// Phone, tablet, laptop beside the guide panel, and full-width stages.
const widths = [318, 560, 700, 900];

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
    for (const width of widths)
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
    for (const width of widths)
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
