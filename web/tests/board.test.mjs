/** Every lesson on the whiteboard: its words, its pictures and its motion. How the lesson view uses them is in board-lesson.test.mjs. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkLesson } from '../lib/board/check.ts';
import { drawings } from '../lib/board/draw/index.ts';
import { at, film } from '../lib/board/motion.ts';
import { textWidth, wrap } from '../lib/board/pen.ts';
import {
  closeUp,
  cutOff,
  freeCorner,
  glimpse,
  HEIGHT,
  LABEL,
  layOut,
  mapPicture,
  NOTE,
  ownBox,
  pagePicture,
  placed,
  placing,
  still,
  storyPictures,
  WIDTH,
} from '../lib/board/scene.ts';
import { splitPrompt } from '../lib/course/questions.ts';
import { extent } from './fixtures/svg-extent.mjs';

const read = (path) => readFileSync(new URL(`../lib/data/${path}`, import.meta.url), 'utf8');
const json = (path) => JSON.parse(read(path));
const lessons = readdirSync(new URL('../lib/data/board/', import.meta.url))
  .filter((file) => file.endsWith('.json'))
  .map((file) => json(`board/${file}`));
/** Every picture in the order a learner meets it, with the one before it. */
const pictures = lessons.flatMap((lesson) => {
  const line = (list) => list.map((one, i) => ({ ...one, before: list[i - 1]?.picture.items || null }));
  return [
    ...line(lesson.map.steps.map((step, i) => ({ name: `${lesson.id}, map ${step.id}`, whole: !i, picture: !i && lesson.page ? pagePicture(lesson) : mapPicture(lesson.map, step) }))),
    ...line(storyPictures(lesson).map(({ key, picture }) => ({ name: `${lesson.id}, story ${key}`, picture }))),
  ];
});
const inside = (box, view, spare = 0) =>
  box[0] >= view[0] - spare && box[1] >= view[1] - spare && box[2] <= view[2] + spare && box[3] <= view[3] + spare;
const none = (faults) => assert.deepEqual(faults, [], `${faults.length} faults, such as ${faults[0]}`);

test('every lesson on the board passes the check', () => {
  none(
    lessons.flatMap((lesson) =>
      checkLesson(lesson, json(`guides/${lesson.id}.json`), json(`course/units/${lesson.id}.json`).teaching).errors.map(
        (error) => `${lesson.id}: ${error}`,
      ),
    ),
  );
});

test('the check names what is missing and what belongs to no lesson', () => {
  const run = (...ids) =>
    spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/validate-board.mjs', ...ids], {
      cwd: fileURLToPath(new URL('../', import.meta.url)),
      encoding: 'utf8',
    });
  const good = run('d5-o01-physical-logical-access');
  assert.equal(good.status, 0, good.stderr);
  const bad = run('d5-o01-physical-logical-access', 'd9-o01-nothing');
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /d9-o01-nothing\n {2}- belongs to no lesson\./);
});

test('every motion ends in the finished picture, whatever was on the board before', () => {
  const faults = [];
  for (const { name, picture, before } of pictures)
    for (const from of [null, before]) {
      const reel = film(picture, from),
        end = at(reel, reel.ms);
      for (const item of picture.items) {
        const { dx, dy, k, rot, o, drawn, say, props } = end.get(item.id);
        if (item.temp ? o > 0.01 : Math.abs(dx) + Math.abs(dy) > 0.5 || Math.abs(k - 1) > 0.001 || rot || o < 0.99 || drawn < 1 || say < 0.99 || props !== item)
          faults.push(`${name}: ${item.id} ${JSON.stringify({ dx, dy, k, rot, o, drawn, say })}`);
      }
      // Something new must not stand there before its own motion starts, and nothing runs for ever.
      if (reel.ms > 8000) faults.push(`${name}: ${reel.ms} ms`);
    }
  none(faults);
});

test('drawings stay inside the box they claim', () => {
  // Hair, a pen in the hand and the brick beside an opening may hang over.
  const over = { face: 20, person: 18, crowd: 16, brickwall: 16 };
  const all = new Map(Object.keys(drawings).map((draw) => [draw, { id: draw, draw, at: [0, 0] }]));
  for (const { picture } of pictures)
    for (const item of picture.items) {
      if (item.draw === 'line') continue;
      const own = Object.entries(item).filter(([key]) => key === 'draw' || !placing.has(key));
      all.set(JSON.stringify(own), { ...Object.fromEntries(own), id: item.id, at: [0, 0] });
    }
  const faults = [];
  for (const item of all.values()) {
    const { box } = extent(drawings[item.draw].draw(item)),
      claimed = ownBox(item);
    if (!inside(box, claimed, over[item.draw] || 10))
      faults.push(`${JSON.stringify(item)} takes ${box.map(Math.round)} and claims ${claimed.map(Math.round)}`);
  }
  none(faults);
});

test('labels are measured with the width table, which knows every letter in use', () => {
  const known = JSON.parse(readFileSync(new URL('../lib/board/widths.ts', import.meta.url), 'utf8').match(/const chars =\s*(".*");/)[1]);
  const strange = new Set();
  let labels = 0;
  for (const { picture } of pictures) {
    for (const { label, item } of layOut(picture.items).at.values()) {
      // The number of a key idea stands before the first line. The test after this one looks at those.
      if (!label || item.idea) continue;
      labels += 1;
      const wide = Math.max(...label.lines.map((line) => textWidth(line, LABEL)), ...label.notes.map((line) => textWidth(line, NOTE)));
      assert.ok(Math.abs(label.box[2] - label.box[0] - wide) < 0.01);
    }
    // The page loads the Latin part of the hand font, which has no arrows and no Greek.
    for (const { text } of extent(still(picture.items)).lines)
      for (const letter of text) if (!known.includes(letter) || !/[\u0000-\u00ff\u2000-\u206f€™]/.test(letter)) strange.add(letter);
  }
  assert.ok(labels > lessons.length * 10);
  assert.deepEqual([...strange], []);
  // Shantell Sans Bold: a narrow, a wide and an ordinary word.
  assert.equal(Math.round(textWidth('ill', 1000)), 306 + 2 * 347);
  assert.ok(textWidth('Memory map', 25) > 130 && textWidth('Memory map', 25) < 175);
  const item = { id: 'one', draw: 'yes', at: [400, 200], label: 'A long name for a small thing', wide: 120 };
  const { label } = placed(item, new Map());
  assert.deepEqual(label.lines, wrap(item.label, LABEL, 120));
  assert.ok(label.lines.length > 2 && label.box[2] - label.box[0] <= 120);
});

test('no words leave the board, and none are cut off on a phone', () => {
  const faults = [];
  for (const { name, picture, whole } of pictures) {
    const markup = still(picture.items),
      view = whole ? [0, 0, WIDTH, HEIGHT] : closeUp(picture.items);
    for (const { text, box } of extent(markup).lines) if (!inside(box, [0, 0, WIDTH, HEIGHT])) faults.push(`${name}: “${text}” leaves the board`);
    // Faint things that do not fit are left out of a close-up, so only the others count.
    for (const { text, box } of extent(markup.replace(/<!--faint-->.*?<!--faint-->/gs, '')).lines)
      if (!inside(box, view)) faults.push(`${name}: “${text}” is cut off in the close-up`);
  }
  none(faults);
});

test('a close-up keeps everything in focus, and nothing in it is cut in two', () => {
  const faults = [];
  for (const { name, picture } of pictures) {
    const { items } = picture,
      view = closeUp(items),
      laid = layOut(items),
      out = cutOff(items, view);
    assert.ok(inside(view, [0, 0, WIDTH, HEIGHT], 0.01), name);
    assert.ok(Math.abs((view[2] - view[0]) / (view[3] - view[1]) - WIDTH / HEIGHT) < 0.001, `${name}: another shape`);
    for (const item of items) {
      if (item.temp) continue;
      const place = laid.at.get(item.id),
        boxes = place ? [place.box, ...(place.label ? [place.label.box] : [])] : laid.routes.get(item.id).points.map(([x, y]) => [x, y, x, y]);
      if (!out.has(item.id) && !boxes.every((box) => inside(box, view, item.faint ? 0 : 0.01))) faults.push(`${name}: ${item.id} is cut`);
      if (item.faint) continue;
      if (out.has(item.id)) faults.push(`${name}: ${item.id} is in focus and left out`);
      for (const end of [item.from, item.to]) if (typeof end === 'string' && out.has(end.split('.')[0])) faults.push(`${name}: ${item.id} leads to nothing`);
    }
  }
  none(faults);
});

test('the picture of a memory map carries the number of every key idea, and each idea has a small drawing of its own', () => {
  const faults = [];
  for (const lesson of lessons.filter(({ page }) => page)) {
    const { items } = pagePicture(lesson),
      numbers = items.map(({ idea }) => idea).filter(Boolean);
    assert.deepEqual(numbers.toSorted((a, b) => a - b), lesson.page.ideas.map((_, i) => i + 1), lesson.id);
    lesson.page.ideas.forEach((idea, i) => {
      const { view, drawing } = glimpse(items, idea.sign || [idea.on].flat());
      if (!/<path/.test(drawing)) faults.push(`${lesson.id}: idea ${i + 1} has no drawing`);
      if (!view.every(Number.isFinite) || view[2] - view[0] < 20) faults.push(`${lesson.id}: idea ${i + 1} shows ${view}`);
    });
  }
  none(faults);
});

test('the button on the picture takes a corner where nothing is drawn', () => {
  const thing = (id, x, y) => ({ id, draw: 'yes', at: [x, y] });
  assert.equal(freeCorner([], 56), 'top-right');
  assert.equal(freeCorner([thing('a', 780, 20)], 56), 'top-left');
  assert.equal(freeCorner([thing('a', 780, 20), thing('b', 20, 20)], 56), 'bottom-right');
  assert.equal(freeCorner([thing('a', 780, 20), thing('b', 20, 20), thing('c', 780, 540), thing('d', 20, 540)], 56), 'top-right');
});

test('no published question and no answer stands in a board file', () => {
  const flat = (text) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  const faults = [];
  for (const lesson of lessons) {
    const { teaching } = json(`course/units/${lesson.id}.json`),
      said = flat(JSON.stringify(lesson));
    for (const kind of ['prediction', 'transfer', 'retry']) {
      const { situation, question } = splitPrompt(teaching[kind].prompt);
      const published = [situation, question, ...teaching[kind].options.flatMap(({ label, feedback }) => [label, feedback])];
      // Two or three ordinary words can meet by chance.
      for (const text of published.filter(Boolean)) if (flat(text).split(' ').length > 5 && said.includes(flat(text))) faults.push(`${lesson.id}, ${kind}: “${text}”`);
    }
  }
  none(faults);
});
