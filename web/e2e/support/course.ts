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
import type { BoardLesson, MapStep } from '../../lib/board/types';
import { splitPrompt } from '../../lib/course/questions.ts';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { siteFile } from './env.ts';

export type Kind = 'prediction' | 'transfer' | 'retry';
export type Stage = 'Understand' | 'Predict' | 'Transfer' | 'Memory map' | 'Key ideas' | 'Story' | 'Review';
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
export const boardOf = (id: string): BoardLesson =>
  JSON.parse(
    readFileSync(new URL(`../../lib/data/board/${id}.json`, import.meta.url), 'utf8'),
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
  const page = target.page(),
    touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  // On the board, a finger that is still tapping from the page before answers nothing.
  if (touch && (await target.evaluate((element) => !!element.closest('button.board-option, .board-help'))))
    await page.waitForTimeout(450);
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

/**
 * One guided lesson as the learner sees it: a cross-domain case, the detailed view of a unit, or its
 * review. Selectors live here, so a wording change needs one edit.
 */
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
  /** An address without a stage then gets the one that was resumed. A move before that would be undone by it. */
  async expectTitle() {
    await expect(this.page.getByRole('heading', { level: 1, name: this.content.title })).toBeVisible();
    await expect(this.page).toHaveURL(new RegExp(`#/unit/${this.content.id}/\\w+`));
  }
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

/** Marked terms carry stars in the lesson files and none on the page. */
export const plain = (text: string) => text.replace(/\*/g, '');
/** A unit on the whiteboard: its memory map, its key ideas, and its story, which asks the two published questions. */
export class Whiteboard extends Lesson {
  readonly lesson: BoardLesson;
  /** The memory map is one page, with the key ideas behind it. Without that page, the map itself has steps. */
  readonly onePage: boolean;
  /** The first page of the lesson. */
  readonly home: string;
  /** The steps after the whole map: one idea each. */
  readonly ideas: MapStep[];
  readonly ideasStage: Stage;
  /** From the memory map to the key ideas, the story and the next lesson. */
  readonly deeper: Locator;
  readonly area: Locator;
  readonly picture: Locator;
  readonly words: Locator;
  readonly next: Locator;
  readonly back: Locator;
  readonly dots: Locator;
  readonly options: Locator;
  /** The verdict, the reason and the right answer. */
  readonly result: Locator;
  /** The question again, with the marks on its options. */
  readonly recap: Locator;
  /** From the map to the detailed view and back. */
  readonly switchView: Locator;
  override readonly assisted: Locator;
  /** The parts of the lesson, each with its status. */
  readonly tabs: Locator;
  constructor(page: Page, id: string) {
    super(page, id);
    this.lesson = boardOf(id);
    this.onePage = !!this.lesson.page;
    this.home = this.onePage ? 'map' : this.lesson.map.steps[0].id;
    this.ideas = this.lesson.map.steps.slice(1);
    this.ideasStage = this.onePage ? 'Key ideas' : 'Memory map';
    this.area = page.locator('.board');
    this.picture = this.area.locator('.board-frame').getByRole('img');
    this.words = this.area.locator('.board-words');
    this.deeper = this.area.getByRole('navigation', { name: 'Go on' });
    this.next = this.area.locator('.board-next');
    this.back = this.area.getByRole('button', { name: 'Back', exact: true });
    this.dots = this.area.locator('.board-dots').getByRole('button');
    this.options = this.area.locator('button.board-option');
    this.result = this.area.locator('.board-feedback');
    this.recap = this.area.locator('.board-recap');
    this.switchView = page.locator('.board-switch');
    this.tabs = page.getByRole('navigation', { name: 'Parts of the lesson' });
    this.assisted = this.area.locator('.board-question .board-small', { hasText: /assisted/i });
  }
  tab = (stage: Stage) => this.tabs.getByRole('button', { name: stage });
  openTab = (stage: Stage) => press(this.tab(stage));
  override expectStage = (stage: Stage) => expect(this.tab(stage)).toHaveAttribute('aria-current', 'page');
  /** The word on each tab, in their order. */
  expectTabs = (...words: string[]) => expect(this.tabs.locator('small')).toHaveText(words);
  /** Each page has the ID of its step. An answered question has an exclamation mark behind it. */
  expectPage = (id: string) => expect(this.area).toHaveAttribute('data-page', id);
  /** The concept comes first: its name, what it is in plain words, and the whole map. */
  async expectHome() {
    const { name, idea, map } = this.lesson;
    await this.expectStage('Memory map');
    await this.expectPage(this.home);
    await expect(this.area.getByRole('heading', { level: 2 })).toHaveText(name);
    await expect(this.area).toContainText(plain(idea));
    await expect(this.picture).toHaveAccessibleName(map.alt);
  }
  /** From the memory map to its first idea. */
  async openIdeas() {
    await this.expectPage(this.home);
    await press(this.onePage ? this.deeper.getByRole('button', { name: /^Key ideas/ }) : this.next);
    await this.expectPage(this.ideas[0].id);
    await this.expectStage(this.ideasStage);
    // The memory map is long, and the button stands at its end. The next page starts at its own top.
    await expect(this.picture).toBeInViewport({ ratio: 0.5 });
  }
  /** The page in the story that asks a question. */
  asks(kind: 'prediction' | 'transfer') {
    const at = this.lesson.story.findIndex((step) => 'ask' in step && step.ask === kind);
    return { at, id: this.lesson.story[at].id };
  }
  /** Read on with Next until a page is there, as a learner does. */
  async readTo(id: string) {
    for (let turns = 0; turns < 30; turns++) {
      const now = await this.area.getAttribute('data-page');
      if (now === id) return;
      await press(this.next);
      await expect(this.area).not.toHaveAttribute('data-page', now!);
    }
    throw new Error(`Next never leads to ${id}.`);
  }
  /** From the answer to the second question over the end of its case to the last page. */
  readToEnd = () => this.readTo('~end');
  /** From anywhere in the course to a question of the story, answered or not. */
  async toQuestion(kind: 'prediction' | 'transfer') {
    const { at, id } = this.asks(kind);
    await this.open(kind === 'prediction' ? 'predict' : 'transfer');
    await this.expectStage('Story');
    await press(this.dots.nth(at));
    await expect(this.area).toHaveAttribute('data-page', new RegExp(`^${id}!?$`));
  }
  /** One press answers. The question on screen must be the published one, and must not tell its answer. */
  override async choose(kind: Kind, correct: boolean) {
    if (kind === 'retry') return super.choose(kind, correct);
    const check = this.content.model[kind],
      option = optionOf(check, correct),
      { situation, question } = splitPrompt(check.prompt);
    await expect(this.area.getByRole('heading', { level: 2 })).toHaveText(question);
    if (situation) await expect(this.area.locator('.board-facts')).toContainText(situation);
    await expect(this.options).toHaveText(
      check.options.map(({ label }, i) => `${i + 1}${label.replace(/\.$/, '')}`),
    );
    await expect(this.area.locator('.is-best')).toHaveCount(0);
    await expect(this.result).toHaveCount(0);
    await expect(this.next, 'Nobody goes past a question by accident').toHaveCount(0);
    await press(this.options.nth(check.options.indexOf(option)));
    return option;
  }
  override async answer(kind: Kind, correct: boolean) {
    const option = await this.choose(kind, correct);
    if (kind === 'retry') await press(this.question.getByRole('button', { name: 'Check my reasoning' }));
    await this.expectResult(option.id, correct, kind);
    return option;
  }
  /** The verdict and the reason, and after a wrong answer the right one with its reason too. */
  override async expectResult(optionId: string, correct: boolean, kind: Kind = 'prediction') {
    if (kind === 'retry') return super.expectResult(optionId, correct);
    const { options } = this.content.model[kind],
      label = (id: string) => options.find((option) => option.id === id)!.label.replace(/\.$/, ''),
      best = optionOf(this.content.model[kind], true).id;
    await expect(this.result).toBeVisible();
    await expect(this.result.getByRole('heading', { level: 2 })).toHaveText(
      correct ? 'Yes, that’s right.' : 'Not this one.',
    );
    // A verdict alone teaches nothing: the reason must be there too.
    const reasons = this.result.locator('p');
    expect((await reasons.first().innerText()).split(/\s+/).length).toBeGreaterThan(4);
    const right = this.result.locator('.board-right');
    if (correct) await expect(right).toHaveCount(0);
    else {
      await expect(right.getByRole('heading')).toHaveText('The right answer:');
      await expect(right.locator('strong')).toHaveText(label(best));
      expect((await right.locator('p').last().innerText()).split(/\s+/).length).toBeGreaterThan(4);
      await expect(this.recap.locator('.is-wrong')).toContainText(label(optionId));
      await expect(this.recap.locator('.is-wrong')).toContainText('Your answer, not the right one');
    }
    await expect(this.recap.locator('.is-best')).toHaveCount(1);
    await expect(this.recap.locator('.is-best')).toContainText(label(best));
    await expect(this.recap.locator('.is-best')).toContainText(
      correct ? 'Your answer, and the right one' : 'The right answer',
    );
    await expect(this.options, 'A saved answer cannot be changed').toHaveCount(0);
  }
  /** Go back to an answered question, from anywhere. */
  async expectAnswered(kind: 'prediction' | 'transfer', optionId: string, correct: boolean) {
    await this.toQuestion(kind);
    await this.expectResult(optionId, correct, kind);
  }
  /** The diagram, the changed cases and the labs that every unit still has. */
  async openDetail() {
    await this.open('understand');
    await expect(this.switchView).toBeVisible();
    if (await this.area.isVisible()) await press(this.switchView);
    await expect(this.switchView).toHaveText('Back to the whiteboard');
    await expect(this.area).toBeHidden();
  }
}
