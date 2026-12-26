/** The whiteboard: its colours, the order of its pages, its keys, and what it writes into the learner's progress. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import {
  END,
  inSight,
  keyMove,
  lastOpen,
  mapAt,
  notesOf,
  pieces,
  settledQuestions,
  shownKey,
  storyAt,
  storyPages,
  storyPart,
  strayHit,
  swipeMove,
  tooEarly,
} from '../components/board/pages.ts';
import {
  answerQuestion,
  draftAnswer,
  markRead,
  readingStatus,
  rememberPlace,
  showAnswer,
} from '../components/board/progress.ts';
import { themes } from '../lib/board/colors.ts';
import { mapPicture } from '../lib/board/scene.ts';
import {
  emptyDraft,
  emptyLearnerState,
  newPosition,
  recordCourseAnswer,
  validateLearnerState,
} from '../lib/course/learner-state.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const json = (path) => JSON.parse(read(path));
const lessons = readdirSync(new URL('../lib/data/board/', import.meta.url))
  .filter((file) => file.endsWith('.json'))
  .map((file) => json(`lib/data/board/${file}`));
const id = 'd5-o01-physical-logical-access';
const lesson = lessons.find((one) => one.id === id);
const unit = json(`lib/data/course/units/${id}.json`);
const { prediction, transfer } = unit.teaching;
const pages = storyPages(lesson.story);
const [q1, q2] = ['prediction', 'transfer'].map((kind) => pages.findIndex((page) => page.ask === kind));
const none = { prediction: false, transfer: false },
  first = { prediction: true, transfer: false },
  both = { prediction: true, transfer: true };

test('the theme has every colour of the board, in light and dark', () => {
  const css = read('components/theme.css');
  const [, light, dark] = css.match(/\.course-app \{([\s\S]*?)\n\}[\s\S]*?\.course-app\.course-dark \{([\s\S]*?)\n\}/);
  for (const [name, block] of Object.entries({ light, dark })) {
    const tokens = Object.fromEntries([...block.matchAll(/--b-([\w-]+):\s*(#[0-9a-f]{6});/g)].map(([, token, value]) => [token, value]));
    // The page behind the board is the app's own paper.
    const { page, ...board } = themes[name];
    assert.match(block, new RegExp(`--c-paper: ${page};`));
    assert.deepEqual(tokens, board, name);
  }
  assert.match(css, /--font-hand: 'Shantell Sans',/);
});

test('the styles of the board use tokens, and a faint thing has no colour left', () => {
  const css = read('components/board/board.css');
  assert.deepEqual(css.match(/#[0-9a-f]{3,8}\b/gi) || [], []);
  const faint = css.match(/\.b-faint \{([\s\S]*?)\n\}/)[1];
  for (const token of Object.keys(themes.light).filter((name) => !['board', 'page', 'grey'].includes(name)))
    assert.match(faint, new RegExp(`--b-${token}: var\\(--b-(?:grey|board)\\);`), token);
});

test('a story runs through both questions to the last page, whatever the lesson', () => {
  for (const one of lessons.filter(({ story }) => story.filter((step) => step.ask).length === 2)) {
    const own = storyPages(one.story),
      [ask1, ask2] = ['prediction', 'transfer'].map((kind) => own.findIndex((page) => page.ask === kind));
    assert.equal(own.at(-1).id, END, one.id);
    assert.equal(new Set(own.map((page) => page.id)).size, own.length, one.id);
    assert.ok(own.every((page, i) => page.part === (i <= ask1 ? 'predict' : 'transfer')), one.id);
    // Next never passes a question that is not settled.
    assert.equal(lastOpen(own, none), ask1, one.id);
    assert.equal(lastOpen(own, first), ask2, one.id);
    assert.equal(lastOpen(own, both), own.length - 1, one.id);
  }
});

test('the story opens where somebody was, but never behind an open question', () => {
  assert.equal(storyAt(pages, undefined, 'predict', none), 0);
  assert.equal(storyAt(pages, pages[1].id, 'predict', none), 1);
  assert.equal(storyAt(pages, 'gone', 'predict', both), 0, 'a step that no longer exists');
  assert.equal(storyAt(pages, undefined, 'transfer', none), 0, 'a link to the second half comes too early');
  assert.equal(storyAt(pages, END, 'transfer', none), 0);
  assert.equal(storyAt(pages, undefined, 'transfer', first), q1 + 1);
  assert.equal(storyAt(pages, END, 'transfer', first), q2);
  assert.equal(storyAt(pages, END, 'transfer', both), pages.length - 1);
  assert.equal(storyAt(pages, END, 'predict', both), 0, 'the address decides which half');
  assert.equal(storyPart(pages, END, both), 'transfer');
  assert.equal(storyPart(pages, END, none), 'predict');
  assert.equal(storyPart(pages, undefined, both), 'predict');
  assert.equal(mapAt(lesson.map.steps, 'gone'), 0);
  assert.equal(mapAt(lesson.map.steps, lesson.map.steps.at(-1).id), lesson.map.steps.length - 1);
});

test('somebody who answered in the detailed view begins the story at its start', () => {
  assert.equal(tooEarly(pages, undefined, first), true, 'the first question is answered, but the story is new');
  assert.equal(tooEarly(pages, undefined, both), true);
  assert.equal(tooEarly(pages, 'gone', both), true, 'a step that no longer exists');
  assert.equal(tooEarly(pages, pages[q1].id, none), true);
  assert.equal(tooEarly(pages, pages[q1].id, first), false);
  assert.equal(tooEarly(pages, END, both), false);
});

test('one press records the same answer as the course always did', () => {
  const right = prediction.options.find((option) => option.correct),
    wrong = prediction.options.find((option) => !option.correct);
  const state = answerQuestion(emptyLearnerState(), unit, prediction, 'prediction', right.id, 1000, 'one');
  const before = emptyLearnerState();
  before.lastUnitId = id;
  before.units[id] = { ...newPosition(1000), checks: { [prediction.id]: { ...emptyDraft(), selected: right.id } } };
  assert.deepEqual(state, recordCourseAnswer(before, id, prediction, 'prediction', unit.releaseId, 1000, 'one'));
  assert.deepEqual(validateLearnerState(state), state);
  assert.deepEqual(settledQuestions(state.units[id], unit.teaching), first);
  // Nothing on the board changes a saved answer.
  assert.equal(answerQuestion(state, unit, prediction, 'prediction', wrong.id, 2000, 'two'), state);
  assert.equal(draftAnswer(state, id, prediction.id, { hintUsed: true }, 2000), state);
  assert.equal(showAnswer(state, id, prediction, true, 2000), state);
});

test('a shown answer is help and not an answer', () => {
  const shown = showAnswer(emptyLearnerState(), id, prediction, true, 1000);
  assert.deepEqual(validateLearnerState(shown), shown);
  assert.equal(shown.attempts.length, 0);
  assert.deepEqual(shown.reviews, {});
  assert.equal(shown.units[id].checks[prediction.id].outcomeViewed, true);
  assert.equal(shown.units[id].exploration[shownKey(prediction.id)], true);
  assert.deepEqual(settledQuestions(shown.units[id], unit.teaching), first);
  const open = showAnswer(shown, id, prediction, false, 2000);
  assert.deepEqual(settledQuestions(open.units[id], unit.teaching), none);
  const right = prediction.options.find((option) => option.correct);
  const answered = answerQuestion(open, unit, prediction, 'prediction', right.id, 3000, 'later');
  assert.equal(answered.attempts[0].outcomeViewed, true);
  assert.equal(answered.reviews[id].needsReview, true);
});

test('places are remembered next to everything that was there', () => {
  let state = emptyLearnerState();
  state.units[id] = { ...newPosition(1), note: 'mine', step: 3, exploration: { teachingView: 'explore' } };
  state = rememberPlace(state, id, { boardMap: 'ends' }, 2);
  state = rememberPlace(state, id, { boardStep: 'mistake' }, 3, 'transfer');
  assert.deepEqual(validateLearnerState(state), state);
  assert.deepEqual(state.units[id], {
    ...newPosition(1),
    note: 'mine',
    step: 3,
    stage: 'transfer',
    exploration: { teachingView: 'explore', boardMap: 'ends', boardStep: 'mistake' },
  });
});

const status = (state, reading) => readingStatus(state.units[id], unit.teaching, reading);
const mark = (state, reading, what) => markRead(state, id, unit.teaching, reading, what, 5000);
test('each part of a lesson is done once all of it was read, in any order', () => {
  let state = emptyLearnerState();
  for (const part of ['map', 'ideas', 'story']) assert.deepEqual(status(state, part), { state: 'open', seen: 0 });
  const of = ['one', 'two', 'three'];
  state = mark(state, 'ideas', { screen: 'three', of });
  assert.deepEqual(status(state, 'ideas'), { state: 'begun', seen: 1 }, 'a jump to the last screen is one screen');
  assert.equal(mark(state, 'ideas', { screen: 'three', of }), state, 'the same screen again saves nothing');
  state = mark(mark(state, 'ideas', { screen: 'one', of }), 'ideas', { screen: 'two', of });
  assert.equal(status(state, 'ideas').state, 'done');
  state = mark(state, 'ideas', { screen: 'new', of: [...of, 'new', 'newer'] });
  assert.equal(status(state, 'ideas').state, 'done', 'it stays done when the lesson gets another screen');
  // Opening is not reading.
  state = mark(state, 'map', {});
  assert.equal(status(state, 'map').state, 'open');
  state = mark(state, 'story', { all: false });
  assert.equal(status(state, 'story').state, 'begun');
  // The questions of the story do not finish what was never read.
  const right = prediction.options.find((option) => option.correct);
  state = answerQuestion(state, unit, prediction, 'prediction', right.id, 6000, 'one');
  assert.equal(status(state, 'map').state, 'open');
  state = mark(mark(state, 'map', { all: true }), 'story', { all: true });
  assert.deepEqual([status(state, 'map').state, status(state, 'story').state], ['done', 'done']);
  assert.equal(status(mark(state, 'story', { all: false }), 'story').state, 'done', 'reading it again undoes nothing');
  assert.deepEqual(validateLearnerState(state), state);
});

test('what somebody learned before the lessons had tabs still counts', () => {
  const right = (check) => check.options.find((option) => option.correct).id;
  let state = answerQuestion(emptyLearnerState(), unit, prediction, 'prediction', right(prediction), 1000, 'one');
  assert.deepEqual(['map', 'ideas', 'story'].map((part) => status(state, part).state), ['done', 'done', 'open']);
  // The first thing they open keeps it, also when it is not read to the end.
  state = mark(state, 'story', { all: false });
  assert.deepEqual(['map', 'ideas', 'story'].map((part) => status(state, part).state), ['done', 'done', 'begun']);
  const { transfer } = unit.teaching;
  const both = answerQuestion(
    answerQuestion(emptyLearnerState(), unit, prediction, 'prediction', right(prediction), 1000, 'one'),
    unit, transfer, 'transfer', right(transfer), 2000, 'two',
  );
  assert.equal(status(both, 'story').state, 'done');
  const explained = emptyLearnerState();
  explained.units[id] = { ...newPosition(1), exploration: { workedOutcomeVisible: true } };
  assert.equal(status(explained, 'ideas').state, 'done');
  assert.equal(status(mark(explained, 'map', {}), 'map').state, 'done');
});

test('keys act on the board and nowhere else', () => {
  const inside = (...selectors) => ({ closest: (list) => list.split(', ').some((one) => selectors.includes(one)) || null });
  const press = (key, more = {}) => keyMove({ key, target: inside(), ...more });
  assert.equal(press('ArrowRight'), 'next');
  assert.equal(press('ArrowLeft'), 'back');
  assert.equal(press(' '), 'next');
  assert.equal(press('Enter'), 'next');
  assert.equal(press('R'), 'again');
  assert.deepEqual(press('2'), { option: 1 });
  assert.equal(press('0'), null);
  for (const held of ['ctrlKey', 'altKey', 'metaKey', 'repeat']) assert.equal(press('ArrowRight', { [held]: true }), null, held);
  // Shift selects text or scrolls back. With a digit it is how some keyboards type that digit.
  for (const key of ['ArrowRight', 'ArrowLeft', ' ', 'Enter']) assert.equal(press(key, { shiftKey: true }), null, `Shift and ${key}`);
  assert.deepEqual(press('2', { shiftKey: true }), { option: 1 });
  for (const place of ['input', 'textarea', 'select', 'dialog', '[role="menu"]', '#course-navigation', '.account-controls'])
    assert.equal(press('ArrowRight', { target: inside(place) }), null, place);
  assert.equal(press('Enter', { target: inside('button') }), null, 'a button keeps its own keys');
  assert.equal(press('ArrowRight', { target: inside('button') }), 'next');
});

test('keys reach the board only while it is in sight', () => {
  const at = (top, height = 500) => inSight({ top, height, bottom: top + height }, 720);
  assert.equal(at(190), true, 'where a lesson opens');
  assert.equal(at(-300), true, 'scrolled a little');
  assert.equal(at(-420), false, 'reading what stands below');
  assert.equal(at(-900), false);
  assert.equal(at(-1100, 1400), true, 'a tall board on a phone');
});

test('the second half of a double click answers nothing and skips nothing', () => {
  const hit = (more) => strayHit({ on: 'answer', clicks: 1, touch: false, since: 150, justAnswered: false, ...more });
  assert.equal(hit(), false, 'one click answers, however fast');
  assert.equal(hit({ clicks: 0 }), false, 'so does a key');
  assert.equal(hit({ clicks: 2 }), true);
  assert.equal(hit({ touch: true }), true, 'a finger that is still tapping');
  assert.equal(hit({ touch: true, since: 500 }), false);
  assert.equal(hit({ on: 'next', clicks: 3 }), false, 'reading on fast is allowed');
  assert.equal(hit({ on: 'next', clicks: 2, justAnswered: true }), true, 'the reason has just appeared');
  assert.equal(hit({ on: 'next', clicks: 2, justAnswered: true, since: 2000 }), false);
  assert.equal(hit({ on: 'next', touch: true, justAnswered: true }), false, 'Next is somewhere else on a touch screen');
});

test('a swipe is quick and level, and scrolling stays scrolling', () => {
  const from = { x: 300, y: 400, at: 0 };
  const to = (x, y, time = 200) => swipeMove(from, { x, y, at: time }, 390);
  assert.equal(to(180, 410), 'next');
  assert.equal(swipeMove({ ...from, x: 100 }, { x: 220, y: 390, at: 200 }, 390), 'back');
  assert.equal(to(180, 480), null, 'steep');
  assert.equal(to(270, 400), null, 'short');
  assert.equal(to(180, 400, 900), null, 'slow');
  assert.equal(swipeMove({ ...from, x: 10 }, { x: 200, y: 400, at: 200 }, 390), null, 'from the edge of the screen');
});

test('marked terms and the notes for small screens', () => {
  assert.deepEqual(pieces('The *subject* asks.'), [
    { text: 'The ', term: false },
    { text: 'subject', term: true },
    { text: ' asks.', term: false },
  ]);
  assert.deepEqual(pieces('*Subject*'), [{ text: 'Subject', term: true }]);
  const step = { id: 'one', t: 'One part', x: 'Only this part.', focus: [lesson.map.items.find((item) => item.note).id] };
  assert.deepEqual(notesOf(mapPicture(lesson.map, step)).map((note) => note.id), step.focus);
});

test('the second question has its own answers', () => {
  const option = transfer.options.find((one) => !one.correct);
  let state = answerQuestion(emptyLearnerState(), unit, prediction, 'prediction', prediction.options[0].id, 1, 'a');
  state = answerQuestion(state, unit, transfer, 'transfer', option.id, 2, 'b');
  assert.deepEqual(state.attempts.map((attempt) => attempt.kind), ['prediction', 'transfer']);
  assert.deepEqual(settledQuestions(state.units[id], unit.teaching), both);
  assert.equal(state.reviews[id].needsReview, true);
});
