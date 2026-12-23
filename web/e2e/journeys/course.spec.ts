import { createLearner, expect, guard, savedRecords, signIn, test } from '../support/fixtures.ts';
import { expectSaved, goTo, Lesson, manifest, openMenu, optionOf, press } from '../support/course.ts';

test('search finds a lesson by one of its concepts', async ({ course: page }) => {
  await press(page.getByRole('button', { name: 'Find a concept' }));
  const search = page.getByRole('combobox', { name: 'Search units and concepts' });
  await search.fill('least privilege');
  const first = page.getByRole('option').first();
  await expect(first).toContainText(/least privilege/i);
  const id = (await first.getAttribute('href'))!.split('/')[2];
  await press(first);
  await new Lesson(page, id).expectTitle();
  await expect(page.getByRole('dialog', { name: 'Find a unit or concept' })).toBeHidden();
});

for (const typed of ['1.6', 'objective 1.6'])
  test(`“${typed}” finds the lesson for that objective`, async ({ course: page }) => {
    const unit = manifest().units.find(({ objectiveIds }) => objectiveIds.includes('1.6'))!;
    await press(page.getByRole('button', { name: 'Find a concept' }));
    await page.getByRole('combobox', { name: 'Search units and concepts' }).fill(typed);
    const first = page.getByRole('option').first();
    await expect(first).toContainText(`1.6 ${unit.title}`);
    await press(first);
    await new Lesson(page, unit.id).expectTitle();

    await goTo(page, 'Curriculum');
    await page.getByRole('main').getByLabel('Search units and concepts').fill(typed);
    const cards = page.locator('.unit-card');
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText(unit.title);
  });

test('the light and dark switch repaints the page', async ({ course: page }) => {
  /** Brightness, from 0 to 255, of whatever is painted behind the lesson. */
  const paper = () =>
    page.locator('#course-main').evaluate((main) => {
      for (let part: Element | null = main; part; part = part.parentElement) {
        const [r, g, b, alpha = 1] = getComputedStyle(part)
          .backgroundColor.match(/[\d.]+/g)!
          .map(Number);
        if (alpha === 1) return (r + g + b) / 3;
      }
      return 255;
    });
  const toggle = page.getByRole('switch', { name: 'Dark mode' });
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  expect(await paper()).toBeGreaterThan(200);
  await press(toggle);
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await expect.poll(paper).toBeLessThan(80);
  await press(toggle);
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await expect.poll(paper).toBeGreaterThan(200);
});

test('progress and theme follow the learner to another device', async ({
  course: page,
  learner,
  problems,
  browser,
  contextOptions,
}) => {
  const lesson = new Lesson(page, 'd1-o06-policy-framework');
  await lesson.open('predict');
  const option = await lesson.answer('prediction', false);
  await press(page.getByRole('switch', { name: 'Dark mode' }));
  await expectSaved(page);

  const other = await browser.newContext(contextOptions);
  await guard(other, problems, learner.uid);
  const device = await other.newPage();
  await device.goto('./');
  await expect(device.locator('html')).toHaveAttribute('data-theme', 'light');
  await signIn(device, learner);
  await expect(device.locator('html')).toHaveAttribute('data-theme', 'dark');
  await press(device.getByRole('link', { name: 'Resume learning' }));
  const resumed = new Lesson(device, lesson.content.id);
  await resumed.expectStage('Predict');
  await resumed.expectResult(option.id, false);
  await other.close();
});

test('signing out hides the course and its records', async ({ course: page }) => {
  await openMenu(page);
  await press(page.getByRole('link', { name: 'Settings & account' }));
  await press(page.getByRole('button', { name: 'Sign out' }));
  await expect(page.getByRole('heading', { name: 'Sign in to learn' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
});

test('another Google account cannot open the owner’s course', async ({ page }) => {
  await page.goto('./');
  await signIn(page, await createLearner('e2e-stranger-'));
  await expect(page.getByText('This Google account is not enabled')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeHidden();
});

test('an answer is saved although the database refuses the connection that carries it', async ({
  page,
  learner,
}) => {
  await page.goto('./');
  await signIn(page, learner);
  const lesson = new Lesson(page, 'd1-o06-policy-framework');
  await lesson.open('predict');
  await expectSaved(page);
  // The next message to be saved goes to a connection that the database does not know.
  let refused = 0;
  await page.route(/\/Write\/channel\?.*SID=/, (route) => {
    const request = route.request();
    const carries = request.method() === 'POST' && request.postData()?.includes('courseAttempts');
    if (!carries || refused) return route.continue();
    refused += 1;
    return route.continue({ url: request.url().replace(/([?&]SID=)[^&]+/, '$1lost') });
  });
  await lesson.answer('prediction', true);
  await expect.poll(() => refused).toBe(1);
  await expectSaved(page);
  expect(await savedRecords(learner, 'courseAttempts')).toHaveLength(1);
  await page.reload();
  await lesson.expectResult(optionOf(lesson.content.model.prediction, true).id, true);
});

test('a dropped database connection repairs itself while the course opens', async ({
  page,
  learner,
}) => {
  // The database is asked for a connection it does not know, and refuses it itself.
  let connections = 0;
  await page.route(/\/Listen\/channel\?.*RID=rpc/, (route) =>
    route.continue(
      connections++ ? {} : { url: route.request().url().replace(/([?&]SID=)[^&]+/, '$1lost') },
    ),
  );
  await page.goto('./');
  await signIn(page, learner);
  await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible();
  const lesson = new Lesson(page, 'd1-o06-policy-framework');
  await lesson.open('predict');
  await lesson.answer('prediction', true);
  await expectSaved(page);
  expect(await savedRecords(learner, 'courseAttempts')).toHaveLength(1);
  expect(connections).toBeGreaterThan(1);
});
