import type { Page } from '@playwright/test';
import { expect, savedRecords, test } from './support/fixtures.ts';
import {
  connectionIndex,
  expectSaved,
  Lesson,
  manifest,
  optionOf,
} from './support/course.ts';
import { openingProblems, overflowing, recapProblems, walkSteps } from './support/contract.ts';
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

async function inspect(page: Page, id: string, broken: Broken[]) {
  const lesson = new Lesson(page, id);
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
  /** Look for parts cut off at each width. The last width stays for the steps that follow. */
  const checkWidths = async (screen: string, ...sizes: (typeof wide)[]) => {
    for (const size of sizes) {
      if (page.viewportSize()?.width !== size.width) {
        await page.setViewportSize(size);
        await page.evaluate(
          () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
        );
      }
      for (const part of await page.evaluate(overflowing))
        add('too wide', `${screen} at ${size.width}px: ${part}`);
    }
  };
  const arrive = async (stage: 'understand' | 'predict' | 'transfer' | 'review') => {
    await page.waitForFunction(
      ([address, title, stage]) =>
        window.location.hash === address &&
        document.querySelector('#course-main h1')?.textContent?.includes(title) &&
        document
          .querySelector('.learning-stages [aria-current="step"]')
          ?.textContent?.toLowerCase() === stage,
      [`#/unit/${id}/${stage}`, lesson.content.title, stage],
      { timeout: 4_000 },
    );
  };
  const visit = async (stage: 'understand' | 'transfer' | 'review') => {
    await page.evaluate((hash) => (window.location.hash = hash), `#/unit/${id}/${stage}`);
    await arrive(stage);
  };
  const answer = async (kind: Kind, correct: boolean) => {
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
  const first = await page.evaluate(openingProblems, model.prediction.conceptIds);
  broken.push(...first);
  if (first.some(({ rule }) => rule === 'opening')) return;
  const seen = [{ screen: 'the opening', text: await page.locator('#course-main').innerText() }];
  checkText('the opening', seen[0].text);
  await checkWidths('the opening', wide, narrow);
  const stated = {
    situation: await lesson.opening.locator('[data-opening="situation"]').innerText(),
    facts: await lesson.opening
      .locator('[data-opening="fact"] :is(dt, dd)')
      .allInnerTexts(),
  };

  await lesson.start.first().click({ timeout: 2_000 });
  await arrive('predict');
  broken.push(...(await page.evaluate(recapProblems, stated)));
  await checkScreen('Predict');
  await checkWidths('Predict', narrow, wide);
  await answer('prediction', false);
  await checkScreen('Predict after a wrong answer');

  // Everything Understand offers before Transfer, without opening a changed case.
  await visit('understand');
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
  }

  await visit('understand');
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
