import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import type {
  ConnectionDetail,
  ConnectionIndex,
  CourseManifest,
  CourseUnit,
  TeachingCheck,
  TeachingModel,
} from '../../lib/course/types';
import type { LessonGuide } from '../../lib/course/guide';
import { splitPrompt } from '../../lib/course/questions.ts';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { siteFile } from './env.ts';

export type Kind = 'prediction' | 'transfer' | 'retry';
export type Stage = 'Understand' | 'Predict' | 'Transfer' | 'Review';
export type LessonContent = {
  id: string;
  title: string;
  model: TeachingModel;
  guide: LessonGuide;
};

export const manifest = () => siteFile<CourseManifest>('content/course/manifest.json');
export const connectionIndex = () =>
  siteFile<ConnectionIndex>(`content/course/${manifest().releaseId}/connections-index.json`);
const guideOf = (id: string): LessonGuide =>
  JSON.parse(
    readFileSync(new URL(`../../lib/data/guides/${id}.json`, import.meta.url), 'utf8'),
  );
export function lessonContent(id: string): LessonContent {
  const guide = guideOf(id);
  const release = `content/course/${manifest().releaseId}`;
  if (id.startsWith('cross-')) {
    const { title, model } = siteFile<ConnectionDetail>(`${release}/connections/${id}.json`);
    return { id, title, model, guide };
  }
  const { title, teaching } = siteFile<CourseUnit>(`${release}/units/${id}.json`);
  if (!teaching) throw new Error(`${id} has no guided lesson.`);
  return { id, title, model: teaching, guide };
}
export const optionOf = (check: TeachingCheck, correct: boolean) =>
  check.options.find((option) => option.correct === correct)!;
const sorted = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(sorted)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.entries(value)
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([key, part]) => [key, sorted(part)]),
        )
      : value;
/** The question as a later release would publish it: a new version, new words and the hash of both. */
export function reworded(check: TeachingCheck, prompt: string): TeachingCheck {
  const stem = check.id.replace(/-[0-9a-f]{12}$/, '').replace(/-v\d+$/, '');
  const authored = { ...check, id: `${stem}-v99`, prompt };
  const hash = createHash('sha256')
    .update(`${JSON.stringify(sorted(authored))}\n`)
    .digest('hex');
  return { ...authored, id: `${authored.id}-${hash.slice(0, 12)}` };
}
/** Some worked cases end with a step that gives the answer to Transfer. */
export const answersTransfer = (state: { id: string; title: string }) =>
  state.id === 'changed-case' || /^Changed fact\b/.test(state.title);

/** Touch where the learner has a touch screen, click where they have a mouse. */
export async function press(target: Locator) {
  const touch = await target.page().evaluate(() => navigator.maxTouchPoints > 0);
  await (touch ? target.tap() : target.click());
}
/** Wait until the account control says that the latest change is saved. */
export const expectSaved = (page: Page) =>
  expect(page.locator('.account-toolbar .account-save-status')).toHaveText(
    'Saved to your account',
  );
export async function openMenu(page: Page) {
  const button = page.getByRole('button', { name: 'Open navigation' });
  if (await button.isVisible()) await press(button);
}
export async function goTo(page: Page, name: 'Today' | 'Curriculum' | 'Practice and review' | 'Connections') {
  await openMenu(page);
  await press(
    page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name }),
  );
}

/** Step 1 to the last step, reading as a learner does. Returns the number of steps. */
export async function readSteps(lesson: Lesson, from = 1) {
  const counter = lesson.guide.getByText(new RegExp(`^Step ${from} of \\d+$`));
  await expect(counter).toBeVisible();
  const total = Number((await counter.innerText()).split(' ').at(-1));
  for (let step = from + 1; step <= total; step++) {
    await press(lesson.guide.getByRole('button', { name: 'Next' }));
    await expect(lesson.guide.getByText(`Step ${step} of ${total}`)).toBeVisible();
  }
  return total;
}

/** One lesson as the learner sees it. Selectors live here, so a wording change needs one edit. */
export class Lesson {
  readonly page: Page;
  readonly content: LessonContent;
  readonly opening: Locator;
  readonly start: Locator;
  readonly explainFirst: Locator;
  readonly guide: Locator;
  readonly question: Locator;
  readonly feedback: Locator;
  /** From an answer to the worked steps, and from an answer to the next question. */
  readonly explain: Locator;
  readonly onward: Locator;
  readonly assisted: Locator;
  constructor(page: Page, id: string) {
    this.page = page;
    this.content = lessonContent(id);
    this.opening = page.locator('[data-lesson-opening]');
    this.start = this.opening.locator('.course-primary');
    this.explainFirst = this.opening.getByRole('button', { name: 'Explain it first' });
    this.guide = page.getByRole('complementary', { name: 'Guided explanation' });
    this.question = page.locator('.assessment');
    this.feedback = page.locator('.assessment-feedback');
    const next = page.locator('.feedback-actions').getByRole('button');
    this.explain = next.filter({ hasText: /explanation/i });
    this.onward = next.filter({ hasText: /changed case|review/i });
    this.assisted = this.question.locator('.assessment-hint', { hasText: /assisted/i });
  }
  /** The address changes as it would from a link inside the course, without loading the page again. */
  async open(stage = '') {
    await this.page.evaluate((hash) => {
      window.location.hash = hash;
    }, `#/unit/${this.content.id}${stage && `/${stage}`}`);
    await this.expectTitle();
  }
  expectTitle = () =>
    expect(this.page.getByRole('heading', { level: 1, name: this.content.title })).toBeVisible();
  expectStage = (stage: Stage) =>
    expect(
      this.page
        .getByRole('navigation', { name: 'Learning stages' })
        .getByRole('button', { name: stage }),
    ).toHaveAttribute('aria-current', 'step');
  option = (id: string) => this.question.locator(`input[type="radio"][value="${id}"]`);
  async choose(kind: Kind, correct: boolean) {
    const check = this.content.model[kind];
    const option = optionOf(check, correct);
    // The first question leads with its plain wording; the exam wording stays beside it. The
    // others tell their situation first and ask in the heading.
    const { situation, question } = splitPrompt(check.prompt);
    await expect(this.question.getByRole('heading', { level: 2 })).toHaveText(
      kind === 'prediction' ? this.content.guide.case.task : question,
    );
    const heading = this.question.locator('.assessment-heading');
    if (kind === 'prediction') await expect(heading).toContainText(check.prompt);
    else if (situation) await expect(heading.locator('.question-situation')).toHaveText(situation);
    await expect(this.question.getByRole('radio')).toHaveCount(check.options.length);
    await press(this.question.locator(`label:has(input[value="${option.id}"])`));
    await expect(this.option(option.id)).toBeChecked();
    return option;
  }
  /** Answer the question on screen and read the result. */
  async answer(kind: Kind, correct: boolean) {
    const option = await this.choose(kind, correct);
    await press(this.question.getByRole('button', { name: 'Check my reasoning' }));
    await this.expectResult(option.id, correct);
    return option;
  }
  bestAnswer = () => this.question.locator('.is-best', { hasText: 'Best answer' });
  async expectResult(optionId: string, correct: boolean) {
    await expect(this.feedback).toBeVisible();
    await expect(this.feedback).toHaveClass(correct ? /is-correct/ : /needs-repair/);
    // A verdict alone teaches nothing: the reason must be there too.
    expect((await this.feedback.locator('p').first().innerText()).split(/\s+/).length).toBeGreaterThan(4);
    await expect(this.option(optionId)).toBeChecked();
    await expect(this.option(optionId)).toBeDisabled();
  }
}
