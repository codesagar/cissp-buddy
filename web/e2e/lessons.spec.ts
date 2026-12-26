import type { Page } from '@playwright/test';
import { expect, savedRecords, test } from './support/fixtures.ts';
import {
  connectionIndex,
  expectSaved,
  Lesson,
  manifest,
  optionOf,
  plain,
  Whiteboard,
} from './support/course.ts';
import { boardPage, openingProblems, overflowing, recapProblems, walkSteps } from './support/contract.ts';
import type { Kind } from './support/course.ts';
import type { Broken } from './support/contract.ts';

const SHARDS = 4;
const wide = { width: 1280, height: 800 };
const narrow = { width: 390, height: 844 };
const placeholders = [
  'unresolved at prediction time',
  'Use the case evidence to apply this relation',
  'Repair target:',
  'Why this answer fails:',
  '[object',
];
const flat = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** E2E_LESSONS narrows the run: objective numbers or parts of lesson IDs, separated by commas. */
function lessonIds() {
  const units = manifest().units;
  const ids = [...units.map(({ id }) => id), ...connectionIndex().cases.map(({ id }) => id)];
  const wanted = process.env.E2E_LESSONS?.split(',').filter(Boolean);
  if (!wanted) return ids;
  return ids.filter((id) =>
    wanted.some(
      (part) =>
        id.includes(part) || units.find((unit) => unit.id === id)?.objectiveIds.includes(part),
    ),
  );
}

/** A unit is studied on the whiteboard, a cross-domain case in the guided view, which every unit still has as its detail. */
async function inspect(page: Page, id: string, broken: Broken[]) {
  const board = id.startsWith('cross-') ? null : new Whiteboard(page, id);
  const lesson = board || new Lesson(page, id);
  const { model, guide } = lesson.content;
  const add = (rule: string, detail: string) => broken.push({ rule, detail });
  // "undefined" is also an ordinary word, so it only counts where nobody wrote it.
  const authored = JSON.stringify([model, guide]);
  const unwritten = [
    ...placeholders,
    ...(/\bundefined\b/.test(authored) ? [] : ['undefined']),
  ];
  const checkText = (screen: string, text: string) => {
    for (const placeholder of unwritten)
      if (text.includes(placeholder)) add('placeholder text', `${screen} shows "${placeholder}"`);
    if (/\bNaN\b/.test(text)) add('placeholder text', `${screen} shows "NaN"`);
  };
  const checkScreen = async (screen: string) =>
    checkText(screen, await page.locator('#course-main').innerText());
  const resize = async (size: typeof wide) => {
    if (page.viewportSize()?.width === size.width) return;
    await page.setViewportSize(size);
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
  };
  /** Look for parts cut off at each width. The last width stays for the steps that follow. */
  const checkWidths = async (screen: string, ...sizes: (typeof wide)[]) => {
    for (const size of sizes) {
      await resize(size);
      for (const part of await page.evaluate(overflowing))
        add('too wide', `${screen} at ${size.width}px: ${part}`);
    }
  };
  const arrive = async (stage: 'understand' | 'understand/key-ideas' | 'predict' | 'transfer' | 'review') => {
    const tab =
      !board || stage === 'review'
        ? stage
        : stage === 'understand'
          ? 'memory map'
          : stage === 'understand/key-ideas'
            ? 'key ideas'
            : 'story';
    await page.waitForFunction(
      ([address, title, tab]) =>
        window.location.hash === address &&
        document.querySelector('#course-main h1')?.textContent?.includes(title) &&
        document
          .querySelector('.learning-stages [aria-current], .lesson-tabs [aria-current] strong')
          ?.textContent?.toLowerCase() === tab,
      [`#/unit/${id}/${stage}`, lesson.content.title, tab],
      { timeout: 4_000 },
    );
  };
  const visit = async (stage: 'understand' | 'understand/key-ideas' | 'transfer' | 'review') => {
    await page.evaluate((hash) => (window.location.hash = hash), `#/unit/${id}/${stage}`);
    await arrive(stage);
  };
  const seen: { screen: string; text: string }[] = [];
  /** Read the open page of the whiteboard, and go on if asked. */
  const readPage = async (expected: string, onward = false) => {
    const { id: name, text, broken: faults } = await page.evaluate(boardPage);
    if (name !== expected) throw new Error(`the whiteboard shows "${name}" instead of "${expected}"`);
    broken.push(...faults);
    checkText(`the page "${name}"`, text);
    await checkWidths(`the page "${name}"`, page.viewportSize()!);
    seen.push({ screen: `the page "${name}"`, text });
    if (!onward) return text;
    const moved = await page.evaluate(() => {
      const next = document.querySelector<HTMLButtonElement>('.board-next');
      next?.click();
      return !!next;
    });
    if (!moved) throw new Error(`no way on from "${name}"`);
    return text;
  };
  const turned = (name: string) =>
    page.waitForFunction(
      (name) => document.querySelector<HTMLElement>('.board')?.dataset.page === name,
      name,
      { timeout: 3_000, polling: 'raf' },
    );
  /** The question in the story: whole, its words explained, and no way past it. One press answers. */
  const answerOnBoard = async (kind: 'prediction' | 'transfer', correct: boolean) => {
    const { at, id: name } = board!.asks(kind),
      check = model[kind],
      step = board!.lesson.story[at];
    await turned(name);
    const text = await readPage(name);
    // The options stand here for everybody to see. What must not give the answer away is all before.
    seen.pop();
    if (!flat(text).includes(flat(check.prompt)))
      add('case beside question', `${kind}: the page does not show the whole published question`);
    if ('lead' in step && step.lead && !text.includes(plain(step.lead)))
      add('case beside question', `${kind}: nothing says who is who`);
    if (await board!.next.count()) add('question skipped', `${kind} can be passed without an answer`);
    if (await board!.area.locator('.is-best, .board-feedback').count())
      add('answer given away', `${kind} is marked before it is answered`);
    for (const option of await board!.options.allInnerTexts())
      if (option.trim().endsWith('.')) add('option ends with a full stop', `${kind}: "${option.trim()}"`);
    for (const { word } of guide.words?.[kind] || [])
      if (!(await board!.area.locator('.board-used dt', { hasText: word }).first().isVisible()))
        add('unexplained word', `${kind} does not explain "${word}" beside the question`);
    // Long options and all help must fit a phone too.
    const size = page.viewportSize()!;
    await checkWidths(`the page "${name}"`, size.width === wide.width ? narrow : wide, size);
    const picked = optionOf(check, correct);
    await board!.options.nth(check.options.indexOf(picked)).click({ timeout: 2_000 });
    await turned(`${name}!`);
    const best = optionOf(check, true).label.replace(/\.$/, '');
    const marked = await board!.recap.locator('.is-best').allInnerTexts();
    if (marked.length !== 1 || !marked[0].includes(best))
      add('best answer', `after ${kind} the page marks "${marked.join()}" as the right answer`);
    if (!correct && !(await board!.result.locator('.board-right').innerText()).includes(best))
      add('best answer', `after a wrong ${kind} nothing names the right answer`);
    return board!.result.locator('p').first().innerText({ timeout: 2_000 });
  };
  const answer = async (kind: Kind, correct: boolean) => {
    if (board && kind !== 'retry') return answerOnBoard(kind, correct);
    // Only some published options end with a full stop, which used to hint at the answer.
    for (const text of await lesson.question.locator('.assessment-option').allInnerTexts())
      if (text.trim().endsWith('.')) add('option ends with a full stop', `${kind}: "${text.trim()}"`);
    for (const { word } of guide.words?.[kind] || [])
      if (!(await lesson.question.locator('.question-words dt', { hasText: word }).first().isVisible()))
        add('unexplained word', `${kind} does not explain "${word}" beside the question`);
    const picked = optionOf(model[kind], correct);
    await lesson.option(picked.id).check({ timeout: 2_000 });
    await lesson.question.getByRole('button', { name: 'Check my reasoning' }).click({ timeout: 2_000 });
    const reason = await lesson.feedback.locator('p').first().innerText({ timeout: 2_000 });
    const best = await lesson.bestAnswer().getByRole('radio').evaluateAll((radios) =>
      radios.map((radio) => (radio as HTMLInputElement).value),
    );
    // A wrong retry comes back later, so its answer must stay hidden.
    const expected = kind === 'retry' && !correct ? '' : optionOf(model[kind], true).id;
    if (best.join() !== expected)
      add('best answer', `after ${kind} the page marks "${best.join()}" as the best answer`);
    const shows = guide.show?.[kind]?.[picked.id];
    const picture = page.locator('.answer-picture');
    if (shows === null && (await picture.isVisible()))
      add('picture after an answer', `${kind} shows a picture of something else`);
    if (shows && (await picture.count())) {
      const step = await picture.getAttribute('data-step');
      if (step !== shows)
        add('picture after an answer', `${kind} shows step "${step}" instead of "${shows}"`);
    }
    return reason;
  };

  // A first visit, opened from a link.
  await page.evaluate((hash) => (window.location.hash = hash), `#/unit/${id}`);
  await arrive('understand');
  /** Show the diagram and its steps in the place of the memory map, or the map again. */
  const showDetail = async (detail: boolean) => {
    if ((await board!.area.isVisible()) === detail) await board!.switchView.click({ timeout: 2_000 });
    await board!.area.waitFor({ state: detail ? 'detached' : 'visible', timeout: 2_000 });
  };
  /** Read the story on to a page, from the one that is open. */
  const readStory = async (from: number, to: number) => {
    for (const { id: name } of board!.lesson.story.slice(from, to)) {
      await turned(name);
      await readPage(name, true);
    }
  };
  if (board) {
    const { map: { steps }, page: whole } = board.lesson;
    const explained: { terms?: string[] }[] = whole?.ideas || steps;
    for (const conceptId of model.prediction.conceptIds)
      if (!explained.some(({ terms }) => terms?.includes(conceptId)))
        add('tested term', `the question tests "${conceptId}" but no part of the map explains it`);
    const words = await readPage(board.home);
    // Somebody with five minutes reads only the memory map, so everything stands on it.
    const both = (list: { t: string; x: string }[] = []) => list.flatMap(({ t, x }) => [t, x]);
    const parts: Record<string, string[]> = whole
      ? {
          idea: [board.lesson.idea],
          picture: [steps[0].x],
          'key ideas': both(whole.ideas),
          'easily mixed up': both(whole.mix),
          'further terms': both(whole.also),
          questions: board.lesson.end.ask,
        }
      : { idea: [board.lesson.idea], why: [board.lesson.why] };
    for (const [part, texts] of Object.entries(parts))
      for (const text of texts)
        if (!words.includes(plain(text))) add(part, `the first page does not show “${plain(text)}”`);
    if (whole) {
      const size = page.viewportSize()!;
      await checkWidths('the memory map', size.width === wide.width ? narrow : wide, size);
      await visit('understand/key-ideas');
    } else await page.evaluate(() => document.querySelector<HTMLButtonElement>('.board-next')!.click());
    for (const [i, step] of steps.entries())
      if (i) {
        await turned(step.id);
        const text = await readPage(step.id, i < steps.length - 1);
        if (!text.includes(step.t) || !text.includes(plain(step.x))) add('map', `the page "${step.id}" lacks its words`);
      }
    if (whole) await visit('understand');
    await showDetail(true);
  }
  const first = await page.evaluate(openingProblems, model.prediction.conceptIds);
  broken.push(...first);
  if (first.some(({ rule }) => rule === 'opening')) return;
  const opened = await page.locator('#course-main').innerText();
  seen.push({ screen: 'the opening', text: opened });
  checkText('the opening', opened);
  await checkWidths('the opening', wide, narrow);
  const stated = {
    situation: await lesson.opening.locator('[data-opening="situation"]').innerText(),
    facts: await lesson.opening
      .locator('[data-opening="fact"] :is(dt, dd)')
      .allInnerTexts(),
  };

  await lesson.start.first().click({ timeout: 2_000 });
  await arrive('predict');
  if (board) await readStory(0, board.asks('prediction').at);
  else {
    broken.push(...(await page.evaluate(recapProblems, stated)));
    await checkScreen('Predict');
    await checkWidths('Predict', narrow, wide);
  }
  await answer('prediction', false);
  await checkScreen('Predict after a wrong answer');

  // Everything Understand offers before Transfer, without opening a changed case.
  await visit('understand');
  if (board) await showDetail(true);
  seen.push(...(await page.evaluate(walkSteps, false)));
  await checkWidths('the explanation', wide, narrow);
  const changedCases = page.locator('.variant-switch');
  if (model.variants?.length && !/assisted/i.test(await changedCases.innerText({ timeout: 2_000 })))
    add('changed case warning', 'nothing says that a changed case shows the answer to Transfer');
  for (const { label } of model.variants || [])
    if (flat(label) !== 'changed case' && flat(await changedCases.innerText()).includes(flat(label)))
      add('Transfer answer given away', `a button is called "${label}" before Transfer is answered`);
  if (await page.locator('.reasoning-matrix').count())
    add('Transfer answer given away', 'the comparison table is open before Transfer is answered');

  await visit('transfer');
  if (board) {
    await readStory(board.asks('prediction').at + 1, board.asks('transfer').at);
    await turned(board.asks('transfer').id);
  }
  if (await lesson.assisted.isVisible())
    add('assisted by mistake', 'Transfer counts as assisted although no changed case was opened');
  await checkScreen('Transfer');
  await checkWidths('Transfer', narrow);
  const reason = await answer('transfer', true);
  await checkScreen('Transfer after a right answer');
  const label = optionOf(model.transfer, true).label;
  for (const { screen, text } of seen) {
    if (screen !== 'the opening') checkText(screen, text);
    if (flat(text).includes(flat(label)))
      add('Transfer answer given away', `${screen} contains the right option: "${label}"`);
    if (flat(text).includes(flat(reason)))
      add('Transfer answer given away', `${screen} contains its feedback: "${reason}"`);
    if (flat(text).includes(flat(guide.takeaway)))
      add('takeaway too early', `${screen} already sums the lesson up`);
    if (board && flat(text).includes(flat(board.lesson.end.x)))
      add('takeaway too early', `${screen} already says what to remember`);
  }
  if (board) {
    // Now everything is open: how the second case ends, the last page, and then every page again at the other width.
    const { map, page: whole, story, end } = board.lesson;
    await page.evaluate(() => document.querySelector<HTMLButtonElement>('.board-next')!.click());
    await readStory(board.asks('transfer').at + 1, story.length);
    await turned('~end');
    const last = await readPage('~end');
    for (const text of [end.x, ...end.ask])
      if (!last.includes(plain(text))) add('last page', `lacks "${plain(text)}"`);
    const back = async (names: string[]) => {
      for (const [i, name] of names.entries()) {
        await page.evaluate((i) => document.querySelectorAll<HTMLButtonElement>('.board-dots button')[i].click(), i);
        await turned(name);
        await readPage(name);
      }
    };
    await resize(wide);
    await back(story.map((step) => ('ask' in step ? `${step.id}!` : step.id)));
    await visit('understand');
    await showDetail(false);
    await resize(narrow);
    if (whole) {
      await readPage(board.home);
      await visit('understand/key-ideas');
    }
    await back(map.steps.slice(whole ? 1 : 0).map((step) => step.id));
    if (whole) await visit('understand');
    await showDetail(true);
  } else await visit('understand');
  for (const { screen, text } of await page.evaluate(walkSteps, true)) checkText(screen, text);
  await checkWidths('the last explanation step', narrow, wide);
  if (model.matrix && !(await page.locator('.reasoning-matrix').count()))
    add('comparison table missing', 'it does not open after Transfer is answered');

  await visit('review');
  const review = page.locator('#course-main');
  if (flat(await review.innerText()).includes(flat(guide.takeaway)))
    add('takeaway too early', 'Review shows it before the question is answered');
  await checkWidths('Review', narrow);
  await answer('retry', false);
  await checkScreen('Review after a wrong answer');
  await checkWidths('Review after a wrong answer', narrow, wide);
  if (!flat(await review.innerText()).includes(flat(guide.takeaway)))
    add('takeaway missing', 'Review does not sum the lesson up after the last answer');
}

/** One line for each rule, so a fault shared by many lessons reads as one fault. */
function report(results: Map<string, Broken[]>) {
  const rules = new Map<string, Map<string, string[]>>();
  for (const [id, broken] of results)
    for (const { rule, detail } of broken) {
      const lessons = rules.get(rule) || new Map<string, string[]>();
      lessons.set(id, [...(lessons.get(id) || []), detail]);
      rules.set(rule, lessons);
    }
  return [...rules]
    .sort((a, b) => b[1].size - a[1].size)
    .map(([rule, lessons]) =>
      [
        `${rule}: ${lessons.size} ${lessons.size === 1 ? 'lesson' : 'lessons'}`,
        ...[...lessons].slice(0, 6).map(([id, details]) => {
          const more = details.length > 1 ? ` (+${details.length - 1} more)` : '';
          return `    ${id}: ${details[0].slice(0, 200)}${more}`;
        }),
        ...(lessons.size > 6 ? [`    also ${[...lessons.keys()].slice(6).join(', ')}`] : []),
      ].join('\n'),
    )
    .join('\n');
}

for (let shard = 0; shard < SHARDS; shard++)
  test(`every lesson teaches before it asks (part ${shard + 1} of ${SHARDS})`, async ({
    course: page,
    learner,
    problems,
  }, info) => {
    // Every picture is there at once, as it is for whoever asks for less motion. The journeys watch it move.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const ids = lessonIds().filter((_, i) => i % SHARDS === shard);
    const results = new Map<string, Broken[]>();
    let lost = 0,
      pictures = 0;
    for (const id of ids) {
      const broken: Broken[] = [];
      try {
        await inspect(page, id, broken);
        lost = 0;
      } catch (error) {
        const [message] = (error as Error).message.split('\n');
        broken.push({ rule: 'lesson stopped working', detail: `${message} (${page.url()})` });
        if (pictures++ < 3)
          await info.attach(`${id}.png`, { body: await page.screenshot(), contentType: 'image/png' });
        await page.setViewportSize(wide);
        await page.goto('./');
        await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
        lost += 1;
      }
      broken.push(...problems.splice(0).map((detail) => ({ rule: 'browser error', detail })));
      if (broken.length) results.set(id, broken);
      if (lost >= 6) {
        results.set('(remaining lessons)', [
          { rule: 'lesson stopped working', detail: 'stopped after six lessons in a row failed' },
        ]);
        break;
      }
    }
    await info.attach('lesson-contract.json', {
      body: JSON.stringify(Object.fromEntries(results), null, 2),
      contentType: 'application/json',
    });
    if (results.size)
      throw new Error(
        `${results.size} of ${ids.length} lessons break the lesson contract.\n${report(results)}`,
      );
    // Every lesson's answers must also get past the database rules.
    await expectSaved(page);
    expect(await savedRecords(learner, 'courseAttempts')).toHaveLength(3 * ids.length);
  });
