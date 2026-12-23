type Span = { top: number; bottom: number };
/**
 * How far to scroll so the parts of a step sit in the clear band between two fixed edges.
 * Zero when they are all visible already. When they cannot all fit, show as many whole parts
 * as possible, in the middle of the band.
 */
export function revealOffset(parts: Span[], band: Span) {
  const room = band.bottom - band.top;
  const top = Math.min(...parts.map((p) => p.top)),
    bottom = Math.max(...parts.map((p) => p.bottom));
  if (top >= band.top && bottom <= band.bottom) return 0;
  if (bottom - top <= room) return top - band.top - (room - (bottom - top)) / 2;
  let best = { start: top, end: top + room, count: 0 };
  for (const start of parts.map((p) => p.top).sort((a, b) => a - b)) {
    const whole = parts.filter((p) => p.top >= start && p.bottom <= start + room);
    if (whole.length > best.count)
      best = { start, end: Math.max(...whole.map((p) => p.bottom)), count: whole.length };
  }
  return best.start - band.top - (room - (best.end - best.start)) / 2;
}
/** The shortest scroll that uncovers one part, or zero when it is already clear. */
export function nearestOffset(part: Span, band: Span) {
  if (part.top < band.top || part.bottom - part.top > band.bottom - band.top)
    return part.top - band.top;
  return Math.max(0, part.bottom - band.bottom);
}
/** The space between the sticky header and whatever is docked at the bottom edge. */
function clearBand(dock: HTMLElement | null): Span {
  const header = document.querySelector('.course-topbar');
  const covered =
    header && getComputedStyle(header).position === 'sticky'
      ? header.getBoundingClientRect().height
      : 0;
  const docked = dock && getComputedStyle(dock).getPropertyValue('--docked').trim() === 'bottom';
  return {
    top: covered + 14,
    bottom: window.innerHeight - (docked ? dock.offsetHeight : 0) - 14,
  };
}
const scroll = (top: number, still: boolean) => {
  if (Math.abs(top) >= 1) window.scrollBy({ top, behavior: still ? 'instant' : 'smooth' });
};
/** Uncover one element, such as a card that was just selected or reached by keyboard. */
export function revealPart(element: Element, dock: HTMLElement | null, still: boolean) {
  scroll(nearestOffset(element.getBoundingClientRect(), clearBand(dock)), still);
}
/** Bring the step's highlighted part of the diagram into the space the controls leave free. */
export function revealStep(lesson: HTMLElement, dock: HTMLElement | null, still: boolean) {
  const stage = lesson.querySelector('.lesson-stage');
  if (!stage) return;
  // The text version repeats the same parts; while it is closed they are not on screen.
  const shown = (selector: string) =>
    [...stage.querySelectorAll(selector)].filter((e) => !e.closest('details:not([open])'));
  const diagram = shown('.stage-node.is-active, .stage-chip, .sequence-svg .is-focused');
  const parts = diagram.length ? diagram : shown('.is-focused');
  const targets = parts.length ? parts : [stage];
  scroll(
    revealOffset(targets.map((e) => e.getBoundingClientRect()), clearBand(dock)),
    still,
  );
  // A wide sequence also moves sideways to the labels and arrowheads being explained.
  const messages = shown('.sequence-message.is-focused');
  const scroller = messages[0]?.closest('.sequence-scroll');
  if (!scroller) return;
  const view = scroller.getBoundingClientRect();
  const spans = messages.map(messageSpan);
  const all = {
    left: Math.min(...spans.map((s) => s.left)),
    right: Math.max(...spans.map((s) => s.right)),
    rightward: spans.at(-1)!.rightward,
  };
  const aim = all.right - all.left <= view.width ? all : spans.at(-1)!;
  // Spend spare room on the actor that receives the message.
  const spare = Math.max(0, Math.min(56, view.width - (aim.right - aim.left)));
  scroller.scrollBy({
    left: aim.rightward
      ? Math.min(aim.left - view.left, aim.right + spare - view.right)
      : aim.left - spare - view.left,
    behavior: still ? 'instant' : 'smooth',
  });
}
/** From a message's label to its arrowhead, leaving out the rest of a long line. */
function messageSpan(message: Element) {
  const labels = [...message.querySelectorAll('.label-mask')].map((e) => e.getBoundingClientRect());
  const line = message.querySelector('path')!.getBoundingClientRect();
  const rightward = message.getAttribute('data-toward') !== 'left';
  const tip = rightward ? line.right : line.left;
  return {
    left: Math.min(tip, ...labels.map((l) => l.left)),
    right: Math.max(tip, ...labels.map((l) => l.right)),
    rightward,
  };
}
