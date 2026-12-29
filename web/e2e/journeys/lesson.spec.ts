import { expect, savedRecords, test } from '../support/fixtures.ts';
import {
  answersTransfer,
  connectionIndex,
  expectSaved,
  goTo,
  Lesson,
  lessonContent,
  manifest,
  plain,
  press,
  readSteps,
  reworded,
  Whiteboard,
} from '../support/course.ts';

const LESSON = 'd1-o06-policy-framework';

for (const right of [true, false]) {
  test(`a new learner predicts ${right ? 'correctly' : 'wrongly'}, reads on, and finds it all after a reload`, async ({
    course: page,
    learner,
  }) => {
    const start = page.getByRole('link', { name: 'Start learning' });
    const id = (await start.getAttribute('href'))!.split('/')[2];
    const lesson = new Whiteboard(page, id);
    const { story, end } = lesson.lesson;
    await press(start);
    await lesson.expectTitle();
    await lesson.expectHome();

    await lesson.openIdeas();
    await lesson.readTo(lesson.ideas.at(-1)!.id);
    await expect(lesson.next).toHaveText('Start the story');
    await press(lesson.next);
    await lesson.expectStage('Story');
    await lesson.expectPage(story[0].id);
    await lesson.readTo(lesson.asks('prediction').id);
    await expect(lesson.assisted).toBeHidden();
    const predicted = await lesson.answer('prediction', right);

    await lesson.readTo(lesson.asks('transfer').id);
    await expect(lesson.assisted).toBeHidden();
    const transferred = await lesson.answer('transfer', true);

    await lesson.readToEnd();
    await expect(lesson.area.getByRole('heading', { name: 'What to remember' })).toBeVisible();
    await expect(lesson.area).toContainText(plain(end.x));
    await expect(lesson.next).toHaveText('Review with a new case');
    await press(lesson.next);
    await lesson.expectStage('Review');
    await expect(page.getByText('2 distinct questions attempted')).toBeVisible();
    await press(page.getByRole('switch', { name: 'Dark mode' }));
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await expectSaved(page);
    expect(await savedRecords(learner, 'courseAttempts')).toHaveLength(2);
    await page.reload();

    await lesson.expectStage('Review');
    await expect(page.getByText('2 distinct questions attempted')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await lesson.expectAnswered('prediction', predicted.id, right);
    await lesson.expectAnswered('transfer', transferred.id, true);
    await goTo(page, 'Today');
    await expect(page.getByRole('link', { name: 'Resume learning' })).toHaveAttribute(
      'href',
      `#/unit/${id}/transfer`,
    );
  });
}

test('the parts of a lesson open in any order, and each shows how far it is', async ({ course: page }) => {
  const lesson = new Whiteboard(page, LESSON);
  const count = lesson.ideas.length;
  await lesson.open('review');
  await lesson.expectTabs('Not yet', 'Not yet', 'Not yet', 'Required');

  // The memory map is read at its end, not when it opens.
  await lesson.openTab('Memory map');
  await lesson.expectHome();
  await lesson.expectTabs('Not yet', 'Not yet', 'Not yet', 'Required');
  await lesson.deeper.scrollIntoViewIfNeeded();
  await lesson.expectTabs('Done', 'Not yet', 'Not yet', 'Required');

  // The key ideas are read once each of them was open, in whatever order.
  await lesson.openTab('Key ideas');
  await lesson.expectTabs('Done', `1 of ${count}`, 'Not yet', 'Required');
  await press(lesson.dots.last());
  await lesson.expectPage(lesson.ideas.at(-1)!.id);
  await lesson.expectTabs('Done', `2 of ${count}`, 'Not yet', 'Required');
  for (let i = 1; i < count - 1; i++) await press(lesson.dots.nth(i));
  await lesson.expectTabs('Done', 'Done', 'Not yet', 'Required');

  await lesson.openTab('Story');
  await lesson.expectPage(lesson.lesson.story[0].id);
  await lesson.expectTabs('Done', 'Done', 'Started', 'Required');
  await expectSaved(page);
  await page.reload();
  await lesson.expectTabs('Done', 'Done', 'Started', 'Required');
  await lesson.readTo(lesson.asks('prediction').id);
  await lesson.answer('prediction', true);
  await lesson.readTo(lesson.asks('transfer').id);
  await lesson.answer('transfer', true);
  await lesson.expectTabs('Done', 'Done', 'Started', 'Required');
  await lesson.readToEnd();
  await lesson.expectTabs('Done', 'Done', 'Done', 'Required');
  await press(lesson.next);
  await lesson.expectStage('Review');
  await lesson.answer('retry', true);
  await lesson.expectTabs('Done', 'Done', 'Done', 'Done');
});

test('a memory map and its review are enough to go on to the next lesson', async ({ course: page }) => {
  const lesson = new Whiteboard(page, LESSON);
  const units = manifest().units;
  const following = units[units.findIndex(({ id }) => id === LESSON) + 1];
  await lesson.open();
  await lesson.expectHome();
  await press(lesson.deeper.getByRole('button', { name: /^Review/ }));
  await lesson.expectStage('Review');
  await lesson.answer('retry', true);
  await lesson.expectTabs('Done', 'Not yet', 'Not yet', 'Done');

  await goTo(page, 'Today');
  await expect(page.getByRole('link', { name: 'Start next lesson' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Resume learning' })).toBeHidden();

  await lesson.open('review');
  const onward = page.getByRole('link', { name: /^Next lesson:/ });
  await expect(onward).toHaveCount(1);
  await press(onward);
  const next = new Whiteboard(page, following.id);
  await next.expectTitle();
  await next.expectHome();
});

test('Today and the round-two onward links agree around a skipped or submitted review', async ({ visitor: page }) => {
  const foundation = 'd4-o01-layers-tunnels-planes';
  const first = 'd4-o01-following-a-message';
  const second = 'd4-o01-finding-names-and-addresses';
  await expect(page.getByRole('link', { name: 'Start learning' })).toHaveAttribute('href', `#/unit/${foundation}`);
  await press(page.getByRole('link', { name: 'Start learning' }));
  await new Whiteboard(page, foundation).expectHome();
  await goTo(page, 'Today');
  await expect(page.getByRole('link', { name: 'Resume learning' })).toHaveAttribute('href', `#/unit/${foundation}`);
  await press(page.getByRole('link', { name: /Next unanswered unit/ }));
  const lesson = new Whiteboard(page, first);
  await lesson.expectTitle();
  await lesson.expectHome();
  await press(page.getByRole('link', { name: 'Choose another lesson', exact: true }));
  await expect(page.getByRole('heading', { name: 'Curriculum', level: 1 })).toBeVisible();
  await goTo(page, 'Today');
  await expect(page.getByRole('link', { name: 'Resume learning' })).toHaveAttribute('href', `#/unit/${first}`);
  await lesson.open('review');
  await expect(page.getByRole('link', { name: 'Choose another lesson', exact: true })).toHaveAttribute('href', '#/curriculum');
  await lesson.answer('retry', false);
  await expect(page.getByRole('link', { name: /^Next lesson:/ })).toHaveAttribute('href', `#/unit/${second}`);
  await goTo(page, 'Today');
  await expect(page.getByRole('link', { name: 'Start next lesson' })).toHaveAttribute('href', `#/unit/${second}`);
  await expect(page.getByRole('link', { name: /unit ready to review/ })).toBeVisible();
  await lesson.open('understand');
  await expect(page.getByRole('link', { name: /^Next memory map/ })).toHaveAttribute('href', `#/unit/${second}/understand`);
});

test('a wrong answer comes back in Practice, blank, until its retry is right', async ({
  course: page,
}) => {
  const lesson = new Whiteboard(page, LESSON);
  const queue = page.locator('.review-queue-row');
  await goTo(page, 'Practice and review');
  await expect(page.getByRole('heading', { name: 'No reviews due.' })).toBeVisible();
  await lesson.toQuestion('prediction');
  await lesson.answer('prediction', false);

  await goTo(page, 'Practice and review');
  await expect(queue).toHaveCount(1);
  await expect(queue).toContainText(lesson.content.title);
  await press(queue);
  await lesson.expectStage('Review');
  const wrong = await lesson.answer('retry', false);
  await expect(lesson.question.locator('.is-best')).toHaveCount(0);
  await expect(lesson.question.getByText('Best answer', { exact: true })).toBeHidden();

  // A later visit asks again without showing what was answered before.
  await expectSaved(page);
  await page.reload();
  // The menu closes when the lesson arrives, so it opens after that.
  await lesson.expectStage('Review');
  await goTo(page, 'Practice and review');
  await press(queue);
  await expect(page.getByRole('heading', { name: 'Time to try this one again' })).toBeVisible();
  await expect(lesson.feedback).toBeHidden();
  await expect(page.getByText(wrong.label.replace(/\.$/, '')).filter({ visible: true })).toHaveCount(0);
  await press(page.getByRole('button', { name: 'Answer it again' }));
  await expect(lesson.question.getByRole('radio')).not.toHaveCount(0);
  await expect(lesson.question.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(lesson.option(wrong.id)).toBeEnabled();
  await lesson.answer('retry', true);

  await goTo(page, 'Practice and review');
  await expect(page.getByRole('heading', { name: 'No reviews due.' })).toBeVisible();
  await expect(page.getByText('Your saved reviews are scheduled for later.')).toBeVisible();
});

test('a wrong review answer leads to the step that explains it', async ({ course: page }) => {
  const lesson = new Whiteboard(page, LESSON);
  await lesson.open('review');
  await expect(page.getByRole('button', { name: 'See the memory map' })).toBeVisible();
  const { id, repairStateId } = await lesson.answer('retry', false);
  await press(lesson.explain);
  await lesson.expectStage('Memory map');
  await expect(lesson.area).toBeHidden();
  const { model, guide } = lesson.content;
  const shown = guide.show?.retry?.[id];
  const step = model.states.findIndex((state) => state.id === (shown === undefined ? repairStateId : shown)) + 1;
  if (step) await expect(lesson.guide.getByText(`Step ${step} of`)).toBeVisible();
  await expect(lesson.guide.getByRole('heading', { level: 3 })).toBeInViewport();
  await press(lesson.switchView);
  await expect(lesson.area).toBeVisible();
});

test('in a cross-domain case a wrong answer leads to the step that explains it', async ({ course: page }) => {
  const lesson = new Lesson(page, connectionIndex().cases[0].id);
  await lesson.open('predict');
  await lesson.answer('prediction', false);
  await press(lesson.explain);
  await lesson.expectStage('Understand');
  await expect(lesson.guide.getByText(/^Step 1 of/)).toBeVisible();
  await expect(lesson.guide.getByRole('heading', { level: 3 })).toBeInViewport();

  await lesson.open('transfer');
  const { id, repairStateId } = await lesson.answer('transfer', false);
  await press(lesson.explain);
  await lesson.expectStage('Understand');
  const { model, guide } = lesson.content;
  const target = guide.show?.transfer?.[id] || repairStateId;
  const step =
    [model, ...(model.variants || [])]
      .map(({ states }) => states.findIndex((state) => state.id === target) + 1)
      .find(Boolean) || 0;
  if (step) await expect(lesson.guide.getByText(`Step ${step} of`)).toBeVisible();
  await expect(lesson.guide.getByRole('heading', { level: 3 })).toBeInViewport();
});

test('the detailed explanation can come first, and its place is kept', async ({ course: page }) => {
  const lesson = new Whiteboard(page, LESSON);
  await lesson.openDetail();
  await expect(lesson.opening).toBeVisible();
  await press(lesson.explainFirst);
  await expect(lesson.guide.getByText(/^Step 1 of/)).toBeVisible();
  await press(lesson.guide.getByRole('button', { name: 'Next' }));
  await expect(lesson.guide.getByText(/^Step 2 of/)).toBeVisible();

  await expectSaved(page);
  await page.reload();
  await lesson.openDetail();
  await readSteps(lesson, 2);
  await press(lesson.guide.getByRole('button', { name: 'Make a prediction' }));
  await lesson.expectStage('Story');
  await lesson.readTo(lesson.asks('prediction').id);
  // Reading first is allowed, and the answer is labelled for what it is.
  await expect(lesson.assisted).toBeVisible();
  await lesson.answer('prediction', true);
  await expect(lesson.result).toContainText('Explanation read first');
});

test('a rewritten question asks again and keeps the earlier answer', async ({ course: page }) => {
  const lesson = new Whiteboard(page, LESSON);
  await lesson.toQuestion('prediction');
  await lesson.answer('prediction', true);
  await expectSaved(page);

  const old = lesson.content.model.prediction;
  const next = reworded(old, 'What would you do now?');
  await page.route('**/content/course/**/*.json', async (route) => {
    const response = await route.fetch();
    const text = (await response.text())
      .replaceAll(JSON.stringify(old.id), JSON.stringify(next.id))
      .replaceAll(JSON.stringify(old.prompt), JSON.stringify(next.prompt));
    await route.fulfill({ response, body: text });
  });
  await page.reload();
  await lesson.expectStage('Story');
  // The course map and the totals must not look as if the answer were lost.
  await goTo(page, 'Today');
  await expect(page.getByText('1 question you answered has been rewritten')).toBeVisible();
  await expect(
    page.getByRole('link', { name: `${lesson.content.title}. Some checks answered` }),
  ).toBeAttached();
  await lesson.toQuestion('prediction');
  await expect(lesson.words).toContainText(next.prompt);
  await expect(lesson.words).toContainText('has been rewritten since you answered it');
  await expect(lesson.result).toHaveCount(0);
  await expect(lesson.options).toHaveCount(old.options.length);
  await press(lesson.options.first());
  await expect(lesson.result).toContainText('Explanation read first');
  await lesson.open('review');
  await press(page.getByText('Inspect your saved attempts'));
  await expect(page.locator('.saved-attempt h3')).toHaveText([old.prompt, next.prompt]);
});

test('the step that answers Transfer waits until Transfer is answered', async ({
  course: page,
}) => {
  const id = manifest()
    .units.map((unit) => unit.id)
    .find((unit) => lessonContent(unit).model.states.some(answersTransfer))!;
  const lesson = new Whiteboard(page, id);
  const all = lesson.content.model.states.length;
  const steps = page.getByRole('list', { name: 'Explanation steps' }).getByRole('listitem');
  await lesson.toQuestion('prediction');
  await lesson.answer('prediction', true);
  await lesson.openDetail();
  await expect(steps).toHaveCount(all - 1);
  expect(await readSteps(lesson)).toBe(all - 1);
  await press(lesson.guide.getByRole('button', { name: 'Try the changed case' }));
  await lesson.expectStage('Story');
  await lesson.toQuestion('transfer');
  await expect(lesson.assisted).toBeHidden();
  await lesson.answer('transfer', true);
  await lesson.openDetail();
  await expect(steps).toHaveCount(all);
});

test('opening a changed case early is allowed and marks Transfer as assisted', async ({
  course: page,
}) => {
  const lesson = new Whiteboard(page, LESSON);
  await lesson.toQuestion('prediction');
  await lesson.answer('prediction', true);
  await lesson.openDetail();
  const cases = page.getByRole('group', { name: 'Change one fact' });
  await expect(cases).toContainText(/assisted/i);
  await press(cases.getByRole('button').nth(1));
  await expect(cases.getByText('Changed fact.')).toBeVisible();
  await lesson.toQuestion('transfer');
  await expect(lesson.assisted).toBeVisible();
});

test('the full text waits for the answers, and reading it first counts as help', async ({
  course: page,
}) => {
  const lesson = new Whiteboard(page, LESSON);
  const gate = page.getByRole('region', { name: 'Go deeper' });
  const full = page.getByText(/^Go deeper: explanation/);
  await lesson.open();
  await expect(gate).toBeVisible();
  await expect(full).toBeHidden();
  // A concept opened from the finder shows its meaning and nothing that answers a question.
  const concept = lesson.content.model.prediction.conceptIds[0];
  await lesson.open(`understand/${concept}`);
  await expect(page.locator(`#concept-${concept}`)).toBeInViewport();
  await expect(page.getByText('Decision cue.')).toBeHidden();
  await expect(lesson.switchView, 'Such a link opens the detailed view').toHaveText('Back to the whiteboard');

  await lesson.toQuestion('prediction');
  await lesson.answer('prediction', true);
  await expect(gate).toBeVisible();
  await press(gate.getByRole('button', { name: 'Read it now' }));
  await expect(full).toBeVisible();
  await lesson.toQuestion('transfer');
  await expect(lesson.assisted).toBeVisible();
});

test('the full text opens without a penalty once both cases are answered', async ({
  course: page,
}) => {
  const lesson = new Whiteboard(page, LESSON);
  await lesson.toQuestion('prediction');
  await lesson.answer('prediction', true);
  await lesson.toQuestion('transfer');
  await expect(lesson.assisted).toBeHidden();
  await lesson.answer('transfer', true);
  await expect(page.getByRole('region', { name: 'Go deeper' })).toBeHidden();
  await expect(page.getByText(/^Go deeper: explanation/)).toBeVisible();
});

test('the browser’s Back button retraces the lesson', async ({ course: page }) => {
  const start = page.getByRole('link', { name: 'Start learning' });
  const lesson = new Whiteboard(page, (await start.getAttribute('href'))!.split('/')[2]);
  const { story } = lesson.lesson,
    last = lesson.ideas.at(-1)!.id;
  await press(start);
  await lesson.openIdeas();
  await lesson.readTo(last);
  await press(lesson.next);
  await lesson.expectStage('Story');
  // Pages of one view are not places to go back to: that is what the dots and Back are for.
  await lesson.readTo(story[2].id);
  await page.goBack();
  await lesson.expectStage('Key ideas');
  await lesson.expectPage(last);
  await page.goBack();
  await lesson.expectHome();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
});

test('a cross-domain case works from start to review', async ({ course: page }) => {
  await goTo(page, 'Connections');
  const card = page.locator('.connection-card').first();
  const lesson = new Lesson(page, (await card.getAttribute('href'))!.split('/')[2]);
  await press(card);
  await lesson.expectTitle();
  await expect(lesson.opening).toBeVisible();
  await press(lesson.start);
  await lesson.answer('prediction', true);
  await press(lesson.onward);
  await lesson.answer('transfer', false);
  await press(lesson.onward);
  await lesson.expectStage('Review');
  await expectSaved(page);
  await page.reload();
  await lesson.expectTitle();
  await expect(page.getByText('2 distinct questions attempted')).toBeVisible();
});

test('one cross-domain case leads to the next', async ({ course: page }) => {
  const [first, second] = connectionIndex().cases;
  const lesson = new Lesson(page, first.id);
  await lesson.open('review');
  await lesson.answer('retry', true);
  await press(page.getByRole('link', { name: /^Next case/ }));
  await new Lesson(page, second.id).expectTitle();
});

test('an interactive lab recalculates and keeps its inputs', async ({ course: page }) => {
  const lesson = new Whiteboard(page, 'd6-o03-process-data');
  await lesson.openDetail();
  const explore = page.getByRole('button', { name: 'Try it yourself' });
  await expect(lesson.opening).toBeVisible();
  await expect(explore).toBeHidden();
  await press(lesson.explainFirst);
  await press(explore);
  for (const part of ['Try this', 'Watch for'])
    await expect(page.getByText(part, { exact: true }).locator('xpath=following-sibling::dd')).toHaveText(
      /\w+ \w+ \w+/,
    );
  const lab = page.getByRole('region', { name: 'Explore the denominator' });
  const picture = lab.getByRole('img', { name: /known patched/ });
  await expect(picture).toHaveAccessibleName(/20 unknown, total 120 assets/);
  await lab.getByLabel('Verified patched').fill('5');
  await lab.getByLabel('Reporting scope').selectOption('census');
  await expect(picture).toHaveAccessibleName(/15 unknown, total 120 assets/);
  await expect(lab.getByRole('heading', { name: 'Verified patched, out of all 120' })).toBeVisible();

  await expectSaved(page);
  await page.reload();
  await lesson.openDetail();
  await expect(lab.getByLabel('Verified patched')).toHaveValue('5');
  await expect(lab.getByLabel('Reporting scope')).toHaveValue('census');
  // On a phone the number that changes must sit next to the control that changes it.
  const scope = lab.getByLabel('Reporting scope');
  await scope.selectOption('known');
  const result = lab.getByRole('heading', { name: 'Known-status report' });
  await expect(result).toBeVisible();
  const [control, number] = await Promise.all([scope.boundingBox(), result.boundingBox()]);
  expect(number!.y - (control!.y + control!.height)).toBeLessThan(200);
  await expect(picture).toHaveAccessibleName(/15 unknown, total 120 assets/);
});

test('all three clock events can be compared without scrolling sideways', async ({
  course: page,
}) => {
  const lesson = new Whiteboard(page, 'd7-o02-logging-architecture-evidence');
  await lesson.openDetail();
  await press(lesson.explainFirst);
  await press(page.getByRole('button', { name: 'Try it yourself' }));
  const plot = page.locator('.clock-canvas');
  await plot.scrollIntoViewIfNeeded();
  const wide = await plot.evaluate((box) => box.scrollWidth - box.clientWidth);
  if (page.viewportSize()!.width < 761) expect(wide).toBeLessThanOrEqual(1);
  for (const event of ['IdP authentication', 'Database query', 'Egress observation'])
    await expect(plot.locator('text', { hasText: event }).first()).toBeInViewport();
});

for (const [id, control] of [
  ['d7-o02-logging-architecture-evidence', 'Database offset evidence'],
  ['d5-o04-authorization-mechanisms', 'Current device compliance'],
])
  test(`the experiment in ${id} does not act out the changed case early`, async ({
    course: page,
  }) => {
    const lesson = new Whiteboard(page, id);
    const unknown = page.getByLabel(control).locator('option[value="unknown"]');
    await lesson.toQuestion('prediction');
    await lesson.answer('prediction', true);
    await lesson.openDetail();
    await press(page.getByRole('button', { name: 'Try it yourself' }));
    await expect(unknown).toHaveAttribute('disabled', '');
    await lesson.toQuestion('transfer');
    await expect(lesson.assisted).toBeHidden();
    await lesson.answer('transfer', true);
    await lesson.openDetail();
    await expect(unknown).not.toHaveAttribute('disabled');
  });

test('the patch experiment says what its numbers mean', async ({ course: page }) => {
  const lesson = new Whiteboard(page, 'd6-o03-process-data');
  await lesson.openDetail();
  await press(lesson.explainFirst);
  await press(page.getByRole('button', { name: 'Try it yourself' }));
  const lab = page.getByRole('region', { name: 'Explore the denominator' });
  await lab.getByLabel('Reporting scope').selectOption('census');
  await expect(lab.getByText(/not the exact rate/)).toBeVisible();
  await lab.getByLabel('Verified patched').fill('12');
  await lab.getByLabel('Verified unpatched').fill('8');
  await expect(lab.getByText(/not the exact rate/)).toBeHidden();
  await expect(lab.getByText(/this is the exact patch rate/)).toBeVisible();
  await lab.getByLabel('Verified unpatched').fill('30');
  const refusal = lab.getByText(/cannot exceed the 20/);
  await expect(refusal).toBeVisible();
  await expect(refusal).toHaveCSS('display', 'block');
});

test('answering a review question again brings the question back into view', async ({
  course: page,
}) => {
  const lesson = new Lesson(page, LESSON);
  await lesson.open('review');
  await lesson.answer('retry', true);
  await press(page.getByRole('button', { name: 'Answer it again' }));
  await expect(lesson.feedback).toBeHidden();
  await expect(lesson.question.getByRole('heading', { level: 2 })).toBeInViewport({ ratio: 1 });
});

test('picking a concept brings its place in the picture into view', async ({ course: page }) => {
  const lesson = new Whiteboard(page, LESSON);
  await lesson.openDetail();
  await press(lesson.explainFirst);
  const chips = page.locator('.concept-chips');
  await press(chips.locator('.is-pictured').last());
  await expect(page.locator('.stage-node.is-concept').first()).toBeInViewport({ ratio: 0.9 });
});

test('a question names what it checks without leading away from it', async ({ course: page }) => {
  const lesson = new Lesson(page, LESSON);
  await lesson.open('review');
  const scope = page.locator('.assessment-scope');
  await press(scope.locator('summary'));
  await expect(scope.getByRole('listitem').first()).toBeVisible();
  await expect(scope.getByRole('link')).toHaveCount(0);
  await lesson.answer('retry', true);
  await expect(scope.getByRole('link').first()).toBeVisible();
});
