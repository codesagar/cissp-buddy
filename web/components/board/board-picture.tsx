'use client';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { at, film } from '../../lib/board/motion.ts';
import type { Moment } from '../../lib/board/motion.ts';
import { place } from '../../lib/board/pen.ts';
import type { Box } from '../../lib/board/pen.ts';
import { body, caption, closeUp, cutOff, freeCorner, glimpse, HEIGHT, still, WIDTH } from '../../lib/board/scene.ts';
import type { Placed } from '../../lib/board/scene.ts';
import type { Item, Picture } from '../../lib/board/types.ts';

const whole: Box = [0, 0, WIDTH, HEIGHT];
const viewBox = ([x0, y0, x1, y1]: Box) => [x0, y0, x1 - x0, y1 - y0].map((n) => +n.toFixed(1)).join(' ');
/** A damaged picture must not take the lesson with it: its words stay. */
function attempt<T>(draw: () => T, otherwise: T): T {
  try {
    return draw();
  } catch {
    return otherwise;
  }
}
const group = (parent: Element, name = '') => {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  if (name) g.setAttribute('class', name);
  parent.append(g);
  return g;
};
const set = (element: Element, name: string, value: string) => {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value);
};
const fade = (element: Element, share: number) => {
  set(element, 'display', share < 0.02 ? 'none' : 'inline');
  set(element, 'opacity', Math.min(1, share).toFixed(2));
};

/** One thing while the board is moving. Returns how to show it at a moment: its drawing is made again only when it changes. */
function actor(layer: Element, item: Item, home: Placed | undefined, make: (props: Item) => string) {
  const all = group(layer, item.faint ? 'b-item b-faint' : 'b-item'),
    thing = group(all),
    words = home?.label || home?.badge ? group(all) : null;
  all.setAttribute('data-id', item.id);
  if (home && words) words.innerHTML = caption(home);
  let props: Item | null = null,
    drawn = 1;
  const draw = (next: Item) => {
    thing.innerHTML = make({ ...next, at: item.at, on: item.on, size: item.size } as Item);
    props = next;
    drawn = 1;
  };
  return (m: Moment) => {
    fade(all, m.o);
    if (m.o < 0.02) return;
    if (props !== m.props || (drawn < 1 && m.drawn >= 1)) draw(m.props);
    if (home) set(thing, 'transform', place(home.x + m.dx, home.y + m.dy, home.k * m.k, (item.turn || 0) + m.rot));
    else {
      set(thing, 'transform', `translate(${m.dx} ${m.dy})`);
      // A line on its way from one end to the other.
      if (drawn !== m.drawn)
        for (const path of thing.querySelectorAll('path')) {
          set(path, 'pathLength', '1');
          set(path, 'stroke-dasharray', `${m.drawn.toFixed(2)} 2`);
        }
      drawn = m.drawn;
    }
    if (!words) return;
    set(words, 'transform', `translate(${m.dx} ${m.dy})`);
    fade(words, m.say);
  };
}
/** Sets the stage for a picture that follows `before`. */
function stage(layer: Element, picture: Picture, before: Item[] | null) {
  const reel = film(picture, before);
  if (!reel.ms) return null;
  layer.replaceChildren();
  const cast = reel.items.map((item) => ({
    id: item.id,
    play: actor(layer, item, reel.laid.at.get(item.id), (props) => body(props, reel.laid)),
  }));
  const show = (time: number) => {
    const now = at(reel, time);
    for (const { id, play } of cast) play(now.get(id)!);
  };
  show(0);
  return { ms: reel.ms, show };
}

function leaveOut(layer: Element, ids: Set<string>) {
  for (const item of layer.children) item.classList.toggle('b-off', ids.has(item.getAttribute('data-id') || ''));
}

/** A picture on the whiteboard. When it changes, it moves from the picture before into the new one. */
export function BoardPicture({
  picture,
  reduced,
  close,
  again = 0,
  lit,
}: {
  picture: Picture;
  /** Shows the finished picture at once. */
  reduced: boolean;
  /** A small screen shows only the part of the board that this picture is about. */
  close: boolean;
  /** Counts up to play the motion again. */
  again?: number;
  /** Only these things stand out; everything else becomes a light outline. */
  lit?: string[];
}) {
  const board = useRef<SVGSVGElement>(null),
    layer = useRef<SVGGElement>(null),
    shown = useRef<{ picture: Picture; before: Item[] | null } | null>(null),
    view = useRef<Box>(whole);
  const aim = useMemo(
    () => (close ? attempt(() => closeUp(picture.items), whole) : whole),
    [close, picture],
  );
  // Half a drawing at the edge of a close-up only puzzles.
  const hidden = useMemo(
    () => (close ? attempt(() => cutOff(picture.items, aim), new Set<string>()) : new Set<string>()),
    [aim, close, picture],
  );
  const out = useRef(hidden);
  useLayoutEffect(() => {
    out.current = hidden;
    if (layer.current) leaveOut(layer.current, hidden);
  }, [hidden]);
  useLayoutEffect(() => {
    const svg = board.current,
      drawing = layer.current;
    if (!svg || !drawing) return;
    if (shown.current?.picture !== picture)
      shown.current = { picture, before: shown.current?.picture.items || null };
    const { before } = shown.current;
    const finish = () => {
      drawing.innerHTML = attempt(() => still(picture.items), '');
      leaveOut(drawing, out.current);
      svg.setAttribute('data-motion', 'done');
    };
    const motion = reduced ? null : attempt(() => stage(drawing, picture, before), null);
    if (!motion) {
      finish();
      return;
    }
    leaveOut(drawing, out.current);
    svg.setAttribute('data-motion', 'playing');
    let time = 0,
      last = 0,
      frame = 0;
    const tick = (now: number) => {
      // A page in the background stands still and goes on when it is seen again.
      time += last ? Math.min(100, now - last) : 0;
      last = now;
      const moved = () => {
        motion.show(time);
        return true;
      };
      if (time < motion.ms && attempt(moved, false)) frame = requestAnimationFrame(tick);
      else finish();
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [picture, again, reduced]);
  // While something is pointed at, the rest steps back. The finished picture and a moving one look the same here.
  useLayoutEffect(() => {
    if (!lit || !layer.current) return;
    const own = new Set(lit),
      back = [...layer.current.children].filter((item) => !own.has(item.getAttribute('data-id') || '') && !item.classList.contains('b-faint'));
    for (const item of back) item.classList.add('b-faint');
    return () => {
      for (const item of back) item.classList.remove('b-faint');
    };
  }, [lit]);
  useLayoutEffect(() => {
    const svg = board.current;
    if (!svg) return;
    const from = view.current;
    const look = (share: number) => {
      const eased = 1 - (1 - share) ** 3;
      view.current = share < 1 ? (from.map((n, i) => n + (aim[i] - n) * eased) as Box) : aim;
      svg.setAttribute('viewBox', viewBox(view.current));
    };
    if (reduced || from.every((n, i) => Math.abs(n - aim[i]) < 1)) {
      look(1);
      return;
    }
    let start = 0,
      frame = 0;
    const tick = (now: number) => {
      start ||= now;
      const share = Math.min(1, (now - start) / 480);
      look(share);
      if (share < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [aim, reduced]);
  return (
    // Inline SVG needs an image role for its description.
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
    <svg ref={board} className="board-picture" viewBox={viewBox(whole)} role="img" aria-label={picture.alt}>
      <g ref={layer} />
    </svg>
  );
}

/** Where a small button covers no drawing. */
export const quietCorner = (picture: Picture) => attempt(() => freeCorner(picture.items, 56), 'top-right');

/** The finished picture alone, small, inside a button that says where it leads. */
export function BoardStill({ picture }: { picture: Picture }) {
  const drawing = useMemo(() => attempt(() => still(picture.items), ''), [picture]);
  return (
    <svg className="board-picture is-small" viewBox={viewBox(whole)} aria-hidden="true">
      <g dangerouslySetInnerHTML={{ __html: drawing }} />
    </svg>
  );
}

/** Some things of a picture alone, as a small sign beside the words about them. */
export function BoardGlimpse({ picture, ids }: { picture: Picture; ids: string[] }) {
  const { view, drawing } = useMemo(
    () => attempt(() => glimpse(picture.items, ids), { view: whole, drawing: '' }),
    [picture, ids],
  );
  return (
    <svg className="board-glimpse" viewBox={viewBox(view)} aria-hidden="true">
      <g dangerouslySetInnerHTML={{ __html: drawing }} />
    </svg>
  );
}
