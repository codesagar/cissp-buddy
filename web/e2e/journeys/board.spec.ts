/** The whiteboard of a lesson: one page after the other, by button, key or finger, with an answer at once. */
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { boardPage, overflowing } from '../support/contract.ts';
import { connectionIndex, expectSaved, goTo, Lesson, optionOf, plain, press, Whiteboard } from '../support/course.ts';
import { expect, savedRecords, test } from '../support/fixtures.ts';

const LESSON = 'd5-o01-physical-logical-access';
/** Another one, where somebody goes back and forth between the parts. */
const PAGED = 'd2-o02-handling-requirements';
/** People and places, a path, four models side by side. */
const three = [LESSON, PAGED, 'd3-o02-security-models'];
const motion = (lesson: Whiteboard, state: 'playing' | 'done') =>
  expect(lesson.picture).toHaveAttribute('data-motion', state, { timeout: 12_000 });

test('the arrow keys lead through the whole map and the whole story', async ({ course: page, learner }) => {
  const lesson = new Whiteboard(page, LESSON);
  const { story } = lesson.lesson;
  await lesson.open();
  await lesson.expectHome();
  await page.keyboard.press('ArrowRight');
  await lesson.expectStage('Key ideas');
  for (const [i, step] of lesson.ideas.entries()) {
    await lesson.expectPage(step.id);
    await expect(lesson.words).toContainText(plain(step.x));
    await expect(lesson.words.getByRole('heading', { level: 2 })).toHaveText(step.t);
    await expect(lesson.dots.nth(i)).toHaveAttribute('aria-current', 'step');
    await page.keyboard.press('ArrowRight');
  }
  await lesson.expectStage('Story');
  for (const step of story) {
    await lesson.expectPage(step.id);
    if ('ask' in step) {
      const { options } = lesson.content.model[step.ask],
        best = optionOf(lesson.content.model[step.ask], true);
      // No key goes past a question, and none answers it by accident.
      for (const key of ['ArrowRight', 'Enter', 'Space', '9', 'Control+1']) await page.keyboard.press(key);
      await lesson.expectPage(step.id);
      await expect(lesson.result).toHaveCount(0);
      await page.keyboard.press(String(options.indexOf(best) + 1));
      await lesson.expectPage(`${step.id}!`);
      await lesson.expectResult(best.id, true, step.ask);
    } else {
      await expect(lesson.words.getByRole('heading', { level: 2 })).toHaveText(step.t);
      await expect(lesson.words).toContainText(plain(step.x));
      // Every step says which part of the concept it shows.
      await expect(lesson.words.locator('.board-tag')).toContainText(plain(step.tag[0]));
      await expect(lesson.words.locator('.board-tag')).toContainText(plain(step.tag[1]));
    }
    await page.keyboard.press('ArrowRight');
  }
  await expect(lesson.area.getByRole('heading', { name: 'What to remember' })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await lesson.expectPage(story.at(-1)!.id);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await lesson.expectStage('Review');
  await expectSaved(page);
  expect(await savedRecords(learner, 'courseAttempts')).toHaveLength(2);
});

test('keys belong to a field, a dialog or the menu while one of them is in use', async ({ course: page }) => {
  const lesson = new Whiteboard(page, LESSON);
  await lesson.open();
  await lesson.expectPage('map');
  await press(page.getByRole('button', { name: 'Find a concept' }));
  await page.getByRole('combobox', { name: 'Search units and concepts' }).fill('risk');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('1');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await lesson.expectPage('map');
  await page.locator('#course-main').focus();
  await page.keyboard.press('ArrowRight');
  await lesson.expectPage(lesson.ideas[0].id);
});

test('a double click, a key held down and a long page do nothing by accident', async ({ course: page, learner }) => {
  const lesson = new Whiteboard(page, LESSON);
  const { story } = lesson.lesson,
    { id } = lesson.asks('prediction');
  await lesson.open();
  await lesson.openIdeas();
  // Enter on Next turns one page, however long it is held.
  await lesson.next.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await lesson.expectPage(lesson.ideas[1].id);
  await lesson.toQuestion('prediction');
  // The second half of a double click on Next.
  await lesson.options.first().dispatchEvent('click', { detail: 2 });
  await lesson.area.getByRole('button', { name: 'Not sure? Show me the answer' }).dispatchEvent('click', { detail: 2 });
  await lesson.expectPage(id);
  await expect(lesson.result).toHaveCount(0);
  await expectSaved(page);
  expect(await savedRecords(learner, 'courseAttempts')).toHaveLength(0);
  await lesson.answer('prediction', true);
  await lesson.readTo(story[lesson.asks('prediction').at + 1].id);
});

test('the last page is read out: the reading place goes to its heading', async ({ course: page }) => {
  const lesson = new Whiteboard(page, LESSON);
  await lesson.toQuestion('prediction');
  await expect(lesson.area.getByRole('heading', { level: 2 })).toBeFocused();
  await lesson.answer('prediction', true);
  await lesson.toQuestion('transfer');
  await lesson.answer('transfer', true);
  await lesson.readToEnd();
  await expect(lesson.area.getByRole('heading', { name: 'What to remember' })).toBeFocused();
});

test('one press answers, and a wrong answer hears at once what was right', async ({ course: page, learner }) => {
  const lesson = new Whiteboard(page, LESSON);
  const { at } = lesson.asks('prediction');
  await lesson.toQuestion('prediction');
  // Pages behind the question are closed and do not tell their titles.
  await expect(lesson.dots.nth(at + 1)).toBeDisabled();
  await expect(lesson.dots.nth(at + 1)).toHaveAccessibleName(/opens after the question/);
  await lesson.answer('prediction', false);
  await expect(lesson.result, 'A screen reader goes to the answer').toBeFocused();
  await expect(lesson.result).toBeInViewport();
  await expect(lesson.picture).toHaveAccessibleName(
    (lesson.lesson.story[at] as { answered: { alt: string } }).answered.alt,
  );
  await motion(lesson, 'done');
  // The next case follows, not the same one again.
  await expect(lesson.next).toBeInViewport();
  await page.keyboard.press('1');
  await press(lesson.next);
  await lesson.expectPage(lesson.lesson.story[at + 1].id);
  await expectSaved(page);
  expect(await savedRecords(learner, 'courseAttempts'), 'Nothing answers twice').toHaveLength(1);
  await goTo(page, 'Practice and review');
  await expect(page.locator('.review-queue-row')).toContainText(lesson.content.title);
});

test('somebody who is not sure can see the answer, and no answer is saved', async ({ course: page, learner }) => {
  const lesson = new Whiteboard(page, LESSON);
  const { at, id } = lesson.asks('prediction');
  const best = optionOf(lesson.content.model.prediction, true).label.replace(/\.$/, '');
  await lesson.toQuestion('prediction');
  await press(lesson.area.getByRole('button', { name: 'Show a hint' }));
  await expect(lesson.area.locator('.board-hint')).toHaveText(/\w+ \w+ \w+/);
  await press(lesson.area.getByRole('button', { name: 'Not sure? Show me the answer' }));
  await lesson.expectPage(`${id}!`);
  await expect(lesson.result.getByRole('heading', { name: 'The right answer:' })).toBeVisible();
  await expect(lesson.result.locator('strong')).toHaveText(best);
  await expect(lesson.words).toContainText('No answer was saved.');
  await expect(lesson.result).not.toContainText(/not this one|that’s right/i);
  await press(lesson.next);
  await lesson.expectPage(lesson.lesson.story[at + 1].id);
  await expectSaved(page);
  expect(await savedRecords(learner, 'courseAttempts')).toHaveLength(0);

  // It is still shown after a reload, and answering later counts as help.
  await page.reload();
  await lesson.toQuestion('prediction');
  await expect(lesson.result.locator('strong')).toHaveText(best);
  await press(lesson.area.getByRole('button', { name: 'Answer it yourself' }));
  await lesson.expectPage(id);
  await expect(lesson.assisted).toBeVisible();
  await lesson.answer('prediction', true);
  await expect(lesson.result).toContainText('Explanation read first');
  await expectSaved(page);
  expect(await savedRecords(learner, 'courseAttempts')).toHaveLength(1);
});

test('the place in the map and in the story is kept, and a link to the second half waits', async ({
  course: page,
}) => {
  const lesson = new Whiteboard(page, LESSON);
  const { story } = lesson.lesson;
  await lesson.open('transfer');
  await lesson.expectPage(story[0].id);
  await expect(page).toHaveURL(new RegExp(`#/unit/${LESSON}/predict$`));
  await lesson.readTo(story[2].id);
  await lesson.openTab('Key ideas');
  await lesson.readTo(lesson.ideas[2].id);
  await expectSaved(page);
  await page.reload();
  await lesson.expectPage(lesson.ideas[2].id);
  await lesson.openTab('Story');
  await lesson.expectPage(story[2].id);
  await press(lesson.back);
  await lesson.expectPage(story[1].id);
});

test('a picture moves, ends in its finished state and can move again', async ({ visitor: page }) => {
  const lesson = new Whiteboard(page, LESSON);
  const again = lesson.area.getByRole('button', { name: 'Play the motion again' });
  const drawn = () => lesson.picture.evaluate((picture) => picture.querySelector('g')!.innerHTML);
  await lesson.open();
  await lesson.openIdeas();
  await motion(lesson, 'playing');
  await motion(lesson, 'done');
  const finished = await drawn();
  await press(again);
  await motion(lesson, 'playing');
  await motion(lesson, 'done');
  expect(await drawn()).toBe(finished);
  await page.keyboard.press('r');
  await motion(lesson, 'playing');
  // Next does not wait for the motion.
  await press(lesson.next);
  await lesson.expectPage(lesson.ideas[1].id);
  await press(lesson.back);
  await lesson.expectPage(lesson.ideas[0].id);
  await motion(lesson, 'done');
  expect(await drawn()).toBe(finished);
});

test('with reduced motion every picture is finished at once', async ({ visitor: page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const lesson = new Whiteboard(page, LESSON);
  await lesson.open();
  await expect(lesson.area.getByRole('button', { name: 'Play the motion again' })).toHaveCount(0);
  for (const step of lesson.ideas) {
    // Read in the same moment as the press, before a frame can pass.
    const state = await page.evaluate(() => {
      document.querySelector<HTMLButtonElement>('.board-next, .memory-more button')!.click();
      return new Promise<string | null>((done) =>
        setTimeout(() => done(document.querySelector('.board-frame .board-picture')!.getAttribute('data-motion'))),
      );
    });
    expect(state).toBe('done');
    await lesson.expectPage(step.id);
  }
});

test('a finger turns the pages with a swipe, and scrolling stays scrolling', async ({ course: page }) => {
  const lesson = new Whiteboard(page, LESSON);
  const [first, second] = lesson.ideas;
  await lesson.open();
  await lesson.openIdeas();
  /** Browsers do not let a test touch the glass, so this sends what a finger would send. */
  const stroke = (from: [number, number], to: [number, number]) =>
    lesson.picture.evaluate(
      (picture, points) => {
        for (const [type, [clientX, clientY]] of Object.entries(points)) {
          const touch = [{ clientX, clientY }];
          picture.dispatchEvent(
            Object.assign(new Event(type, { bubbles: true }), {
              touches: type === 'touchstart' ? touch : [],
              changedTouches: touch,
            }),
          );
        }
      },
      { touchstart: from, touchend: to },
    );
  await stroke([300, 300], [250, 520]);
  await stroke([300, 300], [280, 300]);
  await lesson.expectPage(first.id);
  await stroke([300, 300], [150, 312]);
  await lesson.expectPage(second.id);
  await stroke([150, 300], [300, 290]);
  await lesson.expectPage(first.id);
});

test.describe(() => {
  // A phone has its size before the page opens. A phone that Chrome only plays can mix up a change of size.
  const small = { width: 360, height: 740 };
  test.use({ viewport: small });
  for (const id of three)
    test(`on a small phone ${id} fits, page by page`, async ({ visitor: page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const lesson = new Whiteboard(page, id);
      const { story } = lesson.lesson;
      const inspect = async () => {
        const { id: name, broken } = await page.evaluate(boardPage);
        expect(broken).toEqual([]);
        expect(await page.evaluate(overflowing), `${name} reaches past the edge`).toEqual([]);
        // The memory map is read by scrolling and has no pages to turn.
        if (name === 'map') return;
        // Back and Next stay under the thumb: at the lower edge, on every page.
        const bar = (await lesson.area.locator('.board-bar').boundingBox())!;
        expect(Math.abs(bar.y + bar.height - small.height), `${name}: the controls moved`).toBeLessThanOrEqual(2);
        for (const control of await lesson.area.locator('.board-bar :is(.board-back, .board-next, .board-again)').all())
          expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      };
      await lesson.open();
      await lesson.expectPage('map');
      await inspect();
      await lesson.openIdeas();
      for (const step of lesson.ideas) {
        await lesson.expectPage(step.id);
        await inspect();
        await press(lesson.next);
      }
      for (const step of story) {
        await lesson.expectPage(step.id);
        await inspect();
        if ('ask' in step) {
          await lesson.answer(step.ask, false);
          await inspect();
        }
        await press(lesson.next);
      }
      await expect(lesson.area.getByRole('heading', { name: 'What to remember' })).toBeVisible();
      await inspect();
    });
});

test('a whiteboard lesson stands in the same frame as the rest of the site', async ({ visitor: page }) => {
  /** The heading and the row beside it: the tabs of a lesson, or the stages of a cross-domain case. */
  const frame = () =>
    page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const heading = box('.unit-heading h1'),
        row = box('.lesson-tabs, .learning-stages');
      return {
        size: getComputedStyle(document.querySelector('.unit-heading h1')!).fontSize,
        left: heading.left,
        top: heading.top,
        rowLeft: row.left,
        rowWidth: row.width,
      };
    });
  const lesson = new Whiteboard(page, LESSON);
  await lesson.open();
  await lesson.expectHome();
  const mine = await frame();
  // Nothing but a small space stands between the end of the memory map and the buttons below it.
  const space = await page.evaluate(() => {
    const lowest = [...document.querySelectorAll('.memory-ideas, .memory-keep')].map((part) => part.getBoundingClientRect().bottom);
    return document.querySelector('.memory-more')!.getBoundingClientRect().top - Math.max(...lowest);
  });
  expect(space).toBeGreaterThanOrEqual(0);
  expect(space).toBeLessThanOrEqual(40);
  const guided = new Lesson(page, connectionIndex().cases[0].id);
  await guided.open();
  await guided.expectTitle();
  expect(await frame()).toEqual(mine);
});

test('the memory map tells the whole lesson on one page, and leads on', async ({ course: page }) => {
  const lesson = new Whiteboard(page, PAGED);
  const { map, page: whole, end, story } = lesson.lesson;
  // An address without a stage opens it, however far somebody has been.
  await lesson.open('predict');
  await lesson.readTo(story[1].id);
  await lesson.open();
  await lesson.expectHome();
  await expect(page).toHaveURL(new RegExp(`#/unit/${PAGED}/understand$`));
  await expect(lesson.area.locator('.memory-walk')).toHaveText(plain(map.steps[0].x));
  const ideas = lesson.area.getByRole('list', { name: 'Key ideas' }).getByRole('listitem');
  await expect(ideas).toHaveCount(whole!.ideas.length);
  for (const [i, { t, x }] of whole!.ideas.entries()) {
    await expect(ideas.nth(i).getByRole('heading', { level: 3 })).toHaveText(t);
    await expect(ideas.nth(i).locator('p')).toHaveText(plain(x));
  }
  for (const { t, x } of [...whole!.mix, ...(whole!.also || [])]) {
    await expect(lesson.area).toContainText(t);
    await expect(lesson.area).toContainText(plain(x));
  }
  for (const question of end.ask) await expect(lesson.area).toContainText(plain(question));
  // The story goes on where it was left, and the key ideas have an address of their own.
  await press(lesson.deeper.getByRole('button', { name: /^Go on with the story/ }));
  await lesson.expectPage(story[1].id);
  await page.goBack();
  await lesson.expectHome();
  await lesson.openIdeas();
  await expect(page).toHaveURL(new RegExp(`#/unit/${PAGED}/understand/key-ideas$`));
  await lesson.readTo(lesson.ideas[1].id);
  await page.goBack();
  const onward = lesson.deeper.getByRole('link', { name: /^Next memory map/ });
  const next = new Whiteboard(page, (await onward.getAttribute('href'))!.split('/')[2]);
  await press(onward);
  await next.expectTitle();
  await next.expectHome();
});

test('the map can be reached from the end of the story and from the review', async ({ course: page }) => {
  const lesson = new Whiteboard(page, LESSON);
  const small = page.getByRole('button', { name: 'See the memory map' });
  await lesson.toQuestion('prediction');
  await lesson.answer('prediction', true);
  await lesson.toQuestion('transfer');
  await lesson.answer('transfer', true);
  await lesson.readToEnd();
  await press(small);
  await lesson.expectStage('Memory map');
  await lesson.expectPage('map');
  await lesson.open('review');
  await press(small);
  await lesson.expectStage('Memory map');
});

/** Taken in the size and the colors of each device, to be looked at after a run: outputs/e2e/pictures. */
const folder = fileURLToPath(new URL('../../outputs/e2e/pictures/', import.meta.url));
async function photograph(page: Page, name: string, attach: (name: string, path: string) => Promise<void>, fullPage = false) {
  for (const theme of ['light', 'dark'] as const) {
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const path = `${folder}${name}-${theme}.png`;
    await page.screenshot({ path, animations: 'disabled', fullPage });
    await attach(`${name}-${theme}.png`, path);
    // The switch may have scrolled away. Both pictures show the same place.
    const top = await page.evaluate(() => window.scrollY);
    await press(page.getByRole('switch', { name: 'Dark mode' }));
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), top);
  }
}
test('three lessons in pictures', async ({ visitor: page }, info) => {
  test.slow();
  const attach = (name: string, path: string) => info.attach(name, { path, contentType: 'image/png' });
  for (const id of three) {
    const lesson = new Whiteboard(page, id);
    const take = async (part: string, fullPage = false) => {
      await motion(lesson, 'done');
      await photograph(page, `${id}-${info.project.name}-${part}`, attach, fullPage);
    };
    await lesson.open();
    // The words on the board are measured for this font, so it has to be the one on the page.
    const fonts = await page.evaluate(async () => (await document.fonts.load("700 25px 'Shantell Sans'", 'Next')).length);
    expect(fonts, 'The hand font is there').toBeGreaterThan(0);
    await take('1-map', true);
    await lesson.openIdeas();
    await lesson.readTo(lesson.ideas[1].id);
    await take('2-map-part');
    await lesson.open('predict');
    await lesson.expectStage('Story');
    await take('3-story');
    await lesson.toQuestion('prediction');
    await take('4-question');
    await lesson.answer('prediction', false);
    await take('5-answered');
  }
});
