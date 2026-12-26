import { isQuestion } from '../../lib/board/types.ts';
import type { BoardLesson, Item, Picture } from '../../lib/board/types.ts';
import type { UnitPosition } from '../../lib/course/learner-state.ts';
import type { TeachingModel } from '../../lib/course/types.ts';

/** The order of a lesson on the board and what a key or a swipe means there. No React and no page in here. */

/** The two stages of the course that the story covers: up to and with the first question, and after it. */
export type Part = 'predict' | 'transfer';
export type Asked = 'prediction' | 'transfer';
export type Page = { id: string; part: Part; title: string; ask?: Asked };
export type Settled = Record<Asked, boolean>;
/** The page after the last step of a story, where the lesson is summed up. No step can have this ID. */
export const END = '~end';

export function storyPages(story: BoardLesson['story']): Page[] {
  let part: Part = 'predict';
  const pages: Page[] = story.map((step) => {
    if (!isQuestion(step)) return { id: step.id, part, title: step.t };
    const page: Page = { id: step.id, part, ask: step.ask, title: step.ask === 'prediction' ? 'First question' : 'Second question' };
    part = 'transfer';
    return page;
  });
  return [...pages, { id: END, part: 'transfer', title: 'What to remember' }];
}
/** Remembers that somebody had the answer to a question shown. */
export const shownKey = (questionId: string) => `boardShown:${questionId}`;
/** A question is settled once it is answered or its answer was shown. Only then does the story go on. */
export function settledQuestions(position: UnitPosition, teaching: Pick<TeachingModel, Asked>): Settled {
  const settled = (kind: Asked) => {
    const { id } = teaching[kind];
    return !!position.checks[id]?.submittedAttemptId || position.exploration?.[shownKey(id)] === true;
  };
  return { prediction: settled('prediction'), transfer: settled('transfer') };
}
/** The last page that is open: the first question that is not settled, or the end. */
export function lastOpen(pages: Page[], settled: Settled): number {
  const waiting = pages.findIndex((page) => page.ask && !settled[page.ask]);
  return waiting < 0 ? pages.length - 1 : waiting;
}
/** Which page to show: the one they were on, if it belongs to the stage in the address, or the first of that stage. */
export function storyAt(pages: Page[], remembered: unknown, part: Part, settled: Settled): number {
  const wanted: Part = settled.prediction ? part : 'predict';
  const known = pages.findIndex((page) => page.id === remembered);
  const at = pages[known]?.part === wanted ? known : pages.findIndex((page) => page.part === wanted);
  return Math.min(at, lastOpen(pages, settled));
}
/**
 * A link to the second half comes too early while the first question is open, and also for somebody who has never
 * been in the story: they answered in the detailed view and would meet people whom nobody has introduced.
 */
export const tooEarly = (pages: Page[], remembered: unknown, settled: Settled): boolean =>
  !settled.prediction || !pages.some((page) => page.id === remembered);
/** The stage that the Story tab opens. */
export function storyPart(pages: Page[], remembered: unknown, settled: Settled): Part {
  const page = pages.find(({ id }) => id === remembered);
  return page && settled.prediction ? page.part : 'predict';
}
export function mapAt(steps: { id: string }[], remembered: unknown): number {
  return Math.max(0, steps.findIndex(({ id }) => id === remembered));
}

export type Move = 'next' | 'back' | 'again' | { option: number };
type Press = Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'repeat' | 'target'>;
/** What a key does on the board, or null when it belongs to something else. */
export function keyMove(event: Press): Move | null {
  const { key } = event, target = event.target as Partial<Element> | null;
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return null;
  const inside = (selector: string) => !!target?.closest?.(selector);
  if (
    inside(
      'input, select, textarea, [contenteditable]:not([contenteditable="false"]), dialog, [role="dialog"], [role="menu"], [role="listbox"], [role="combobox"], #course-navigation, .account-controls',
    )
  )
    return null;
  // Shift with a digit is how some keyboards type it. With anything longer it selects text or scrolls back.
  if (event.shiftKey && (key === ' ' || key.length > 1)) return null;
  if (key === 'ArrowRight') return 'next';
  if (key === 'ArrowLeft') return 'back';
  if (/^[1-9]$/.test(key)) return { option: Number(key) - 1 };
  if (key === 'r' || key === 'R') return 'again';
  // Space and Enter already press whatever button has the focus.
  if ((key === ' ' || key === 'Enter') && !inside('a, button, summary, [role="button"]')) return 'next';
  return null;
}
/** Whether the board is what the learner looks at. Below it, Space and the arrows belong to the page again. */
export const inSight = (board: Pick<DOMRect, 'top' | 'bottom' | 'height'>, screen: number): boolean =>
  Math.min(board.bottom, screen) - Math.max(board.top, 0) >= Math.min(board.height, screen) * 0.3;
/** A press on the board: what it hits, how many clicks belong together, and the time since the page changed. */
export type Hit = { on: 'answer' | 'next'; clicks: number; touch: boolean; since: number; justAnswered: boolean };
/**
 * The second half of a double click lands on whatever the first half brought. It must not answer a question, show
 * its answer, or press Next over a reason that has just appeared. A finger that still taps its way through the
 * pages must not answer either.
 */
export const strayHit = ({ on, clicks, touch, since, justAnswered }: Hit): boolean =>
  on === 'answer' ? clicks > 1 || (touch && since < 400) : clicks > 1 && justAnswered && since < 800;
export type Touch = { x: number; y: number; at: number };
/** A quick, level stroke of the finger. Anything steeper is scrolling, and the edge of the screen belongs to the browser. */
export function swipeMove(from: Touch, to: Touch, width: number): 'next' | 'back' | null {
  const dx = to.x - from.x, dy = to.y - from.y;
  if (from.x < 24 || from.x > width - 24 || to.at - from.at > 700) return null;
  if (Math.abs(dx) < 56 || Math.abs(dx) < 2 * Math.abs(dy)) return null;
  return dx < 0 ? 'next' : 'back';
}

/** Text with *marked* terms, cut into plain and marked pieces. */
export const pieces = (text: string) =>
  text.split('*').map((part, i) => ({ text: part, term: i % 2 === 1 })).filter((part) => part.text);
/** The small words under labels, which a narrow screen shows below the picture. */
export const notesOf = (picture: Picture) =>
  picture.items.flatMap((item: Item) =>
    item.note && !item.faint && !item.temp ? [{ id: item.id, label: item.label || '', note: item.note }] : [],
  );
