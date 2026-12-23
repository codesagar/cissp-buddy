type Span = { top: number; bottom: number };
/**
 * How far to scroll so the parts of a step sit in the clear band between two fixed edges.
 * Zero when they are all visible already. When they cannot all fit, show as many whole parts
 * as possible, starting from the one nearest the top.
 */
export function revealOffset(parts: Span[], band: Span) {
  const room = band.bottom - band.top;
  const top = Math.min(...parts.map((p) => p.top)),
    bottom = Math.max(...parts.map((p) => p.bottom));
  if (top >= band.top && bottom <= band.bottom) return 0;
  if (bottom - top <= room) return top - band.top - (room - (bottom - top)) / 2;
  let best = top,
    most = -1;
  for (const start of parts.map((p) => p.top).sort((a, b) => a - b)) {
    const whole = parts.filter(
      (p) => p.top >= start && p.bottom <= start + room,
    ).length;
    if (whole > most) [best, most] = [start, whole];
  }
  return best - band.top;
}
/** Bring the step's highlighted part of the diagram into the space the controls leave free. */
export function revealStep(lesson: HTMLElement, guide: HTMLElement | null, still: boolean) {
  const parts = lesson.querySelectorAll('.stage-node.is-active, .stage-chip, .is-focused');
  const stage = lesson.querySelector('.lesson-stage');
  const visible = [...parts].map((e) => e.getBoundingClientRect()).filter((r) => r.height);
  const rects = visible.length || !stage ? visible : [stage.getBoundingClientRect()];
  if (!rects.length) return;
  const header = document.querySelector('.course-topbar');
  const top =
    header && getComputedStyle(header).position === 'sticky'
      ? header.getBoundingClientRect().height
      : 0;
  const docked = guide && getComputedStyle(guide).getPropertyValue('--docked').trim() === 'bottom';
  const offset = revealOffset(rects, {
    top: top + 14,
    bottom: window.innerHeight - (docked ? guide.offsetHeight : 0) - 14,
  });
  if (offset) window.scrollBy({ top: offset, behavior: still ? 'instant' : 'smooth' });
}
