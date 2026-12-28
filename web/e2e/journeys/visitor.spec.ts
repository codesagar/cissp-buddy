/** Somebody who has not signed in: every lesson is open, and signing in is an offer. */
import { visitorKey } from '../../lib/learner/visitor.ts';
import { createLearner, expect, savedRecords, signIn, signOut, test } from '../support/fixtures.ts';
import { expectSaved, goTo, Lesson, press, Whiteboard } from '../support/course.ts';

const id = 'd5-o01-physical-logical-access';
const card = 'Keep your progress';

test('a visitor opens a lesson from a link, studies it and finds it again', async ({ page }) => {
  const database: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes(':8080/')) database.push(request.url());
  });
  await page.goto(`./#/unit/${id}`);
  const lesson = new Whiteboard(page, id);
  await lesson.expectTitle();
  await expect(page.getByRole('region', { name: card }), 'A lesson is not interrupted').toBeHidden();
  await lesson.openIdeas();
  await lesson.toQuestion('prediction');
  const option = await lesson.answer('prediction', false);
  await press(lesson.next);
  await lesson.expectPage(lesson.lesson.story[lesson.asks('prediction').at + 1].id);

  await page.goto(`./#/unit/${id}/predict`);
  await page.reload();
  await lesson.expectAnswered('prediction', option.id, false);
  await goTo(page, 'Today');
  await expect(page.getByRole('link', { name: 'Resume learning' })).toBeVisible();
  expect(database, 'Nothing about a visitor reaches the database').toEqual([]);
});

test('every part of the course is open to a visitor', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  for (const name of ['Curriculum', 'Practice and review', 'Connections'] as const) {
    await goTo(page, name);
    await expect(page.locator('#course-main h1')).toBeVisible();
    await expect(page.locator('#course-main')).not.toContainText(/sign in to/i);
  }
  const shared = new Lesson(page, 'cross-operations-recovery--service-recovery');
  await shared.open();
  await expect(shared.start).toBeVisible();
  await page.goto('./pilot/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('#main-content')).not.toContainText(/sign in with google above/i);
});

test('lessons do not wait for Google', async ({ page }) => {
  // An office network or an ad blocker can leave the sign-in service without an answer.
  await page.route('**/firebase-config.json', () => new Promise(() => {}));
  await page.goto(`./#/unit/${id}`);
  const lesson = new Whiteboard(page, id);
  await lesson.expectTitle();
  await lesson.toQuestion('prediction');
  await lesson.answer('prediction', true);
});

test('without Google the lessons open and the card offers another try', async ({ page }) => {
  let blocked = true;
  // A network may answer with its own page.
  await page.route('**/firebase-config.json', (route) =>
    blocked ? route.fulfill({ contentType: 'text/html', body: '<p>Blocked</p>' }) : route.fallback(),
  );
  await page.goto('./');
  await expect(page.getByRole('link', { name: 'Start learning' })).toBeVisible();
  const invitation = page.getByRole('region', { name: card });
  await expect(invitation).toContainText('Google sign-in is currently unavailable');
  await expect(page.getByRole('alert')).toHaveCount(0);
  blocked = false;
  await press(invitation.getByRole('button', { name: 'Try again' }));
  await expect(invitation.getByRole('button', { name: 'Sign in with Google' })).toBeEnabled();
});

test('bringing the retry button into view keeps the invitation open', async ({ page }) => {
  await page.route('**/firebase-config.json', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<p>Blocked</p>' }),
  );
  await page.goto('./');
  const invitation = page.getByRole('region', { name: card });
  const retry = invitation.getByRole('button', { name: 'Try again' });
  await expect(retry).toBeVisible();
  // The mobile browser can scroll this far while bringing the button into view for a tap.
  await page.evaluate(async () => {
    window.scrollTo({ top: 113, behavior: 'instant' });
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  await expect(retry).toBeVisible();
  await page.evaluate(() => window.scrollTo({ top: 400, behavior: 'instant' }));
  await expect(invitation, 'The invitation still folds away farther down the page').toBeHidden();
});

test('bringing the Google sign-in button into view keeps the invitation open', async ({ page }) => {
  await page.goto('./');
  const invitation = page.getByRole('region', { name: card });
  const signInButton = invitation.getByRole('button', { name: 'Sign in with Google' });
  await expect(signInButton).toBeVisible();
  // The invitation can appear before the course loads and the page can scroll.
  await expect(page.getByRole('link', { name: 'Start learning' })).toBeVisible();
  await page.evaluate(async () => {
    window.scrollTo({ top: 80, behavior: 'instant' });
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  await expect(signInButton).toBeVisible();
  await page.evaluate(() => window.scrollTo({ top: 400, behavior: 'instant' }));
  await expect(invitation).toBeHidden();
});

test('a learner who is signed in is not asked to sign in while the account opens', async ({
  page,
  learner,
}) => {
  await page.goto('./');
  await signIn(page, learner);
  await expectSaved(page);
  await page.route('**/firebase-config.json', () => new Promise(() => {}));
  await page.reload();
  await expect(page.getByText('Opening your account…')).toBeAttached();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toHaveCount(0);
});

test('the invitation to sign in is small, closes and stays closed', async ({ visitor: page }) => {
  const invitation = page.getByRole('region', { name: card });
  await expect(invitation).toBeVisible();
  const [bar, box, size] = [
    await page.locator('.course-topbar').boundingBox(),
    await invitation.boundingBox(),
    page.viewportSize()!,
  ];
  expect(bar!.height, 'The top bar stays one row').toBeLessThanOrEqual(72);
  expect(box!.width).toBeLessThanOrEqual(340);
  expect(box!.height).toBeLessThanOrEqual(230);
  expect(size.width - box!.x - box!.width, 'It sits at the right').toBeLessThanOrEqual(40);
  await expect(page.getByRole('button', { name: 'Try account again' })).toHaveCount(0);

  await page.evaluate(() => window.scrollTo(0, 400));
  await expect(invitation, 'It does not follow the learner down the page').toBeHidden();
  await page.reload();
  await press(invitation.getByRole('button', { name: 'Close' }));
  await expect(invitation).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await expect(invitation).toBeHidden();
  await press(page.getByRole('button', { name: 'Sign in', exact: true }));
  await expect(invitation.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
});

test('answers given before signing in move to a new account', async ({ page, learner }) => {
  await page.goto('./');
  const lesson = new Whiteboard(page, id);
  await lesson.toQuestion('prediction');
  const option = await lesson.answer('prediction', true);
  await page.evaluate((key) => {
    const observe = new MutationObserver(() => {
      const status = document.querySelector('.account-toolbar .account-save-status');
      if (status?.textContent === 'Saved to your account' && localStorage.getItem(key) !== null) {
        document.documentElement.dataset.prematureAccountSave = 'true';
        observe.disconnect();
      }
    });
    observe.observe(document.documentElement, { childList: true, characterData: true, subtree: true });
  }, visitorKey('course'));
  await signIn(page, learner);
  await expectSaved(page);
  await lesson.expectAnswered('prediction', option.id, true);
  await expect(page.locator('html')).not.toHaveAttribute('data-premature-account-save', 'true');
  expect(await savedRecords(learner, 'courseAttempts')).toHaveLength(1);
  expect(
    await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes('visitor'))),
    'The browser keeps no second copy',
  ).toEqual([]);
});

for (const add of [true, false])
  test(`an account with progress ${add ? 'adds' : 'leaves out'} answers from this browser when asked`, async ({
    course: page,
    learner,
  }) => {
    const first = new Whiteboard(page, 'd1-o06-policy-framework');
    await first.toQuestion('prediction');
    const saved = await first.answer('prediction', true);
    await expectSaved(page);
    await page.evaluate(() => (window.location.hash = '#/backup'));
    await signOut(page);

    const second = new Whiteboard(page, id);
    await second.toQuestion('prediction');
    const option = await second.answer('prediction', false);
    await signIn(page, learner);
    const offer = page.getByRole('region', { name: 'Add the answer from this browser?' });
    await expect(offer).toBeVisible();
    expect(await savedRecords(learner, 'courseAttempts'), 'Nothing is added unasked').toHaveLength(1);
    await press(offer.getByRole('button', { name: add ? 'Add to my account' : 'Leave it out' }));
    await expect(offer).toBeHidden();
    await expectSaved(page);
    if (add) await second.expectAnswered('prediction', option.id, false);
    else {
      await second.toQuestion('prediction');
      await expect(second.result).toHaveCount(0);
      await expect(second.options.first()).toBeEnabled();
    }
    expect(await savedRecords(learner, 'courseAttempts')).toHaveLength(add ? 2 : 1);
    await first.expectAnswered('prediction', saved.id, true);
    await page.reload();
    await first.expectResult(saved.id, true);
    await expect(offer).toBeHidden();
  });

test('a Google account that cannot save here still gets every lesson', async ({ page }) => {
  await page.goto('./');
  const lesson = new Whiteboard(page, id);
  await lesson.toQuestion('prediction');
  const option = await lesson.answer('prediction', true);
  await signIn(page, await createLearner('e2e-stranger-'));
  await expect(page.getByText('cannot save here yet')).toBeVisible();
  await lesson.expectAnswered('prediction', option.id, true);
  await page.reload();
  await lesson.expectResult(option.id, true);
});
