import type { Box, Point } from './pen.ts';
import { BOARD, INK, MUTED, dot, flow, g, place, sk, st, textWidth, tx, wrap } from './pen.ts';
import { drawings } from './draw/index.ts';
import type { BoardLesson, Item, MapStep, Picture, Place, QuestionStep, StoryPicture, StoryStep } from './types.ts';
import { isQuestion } from './types.ts';

export const WIDTH = 800, HEIGHT = 560;
export const LABEL = 25, NOTE = 20, BADGE = 13;
/** Keys that place an item. Everything else is a prop of its drawing. */
export const placing = new Set(['id', 'draw', 'at', 'on', 'size', 'turn', 'label', 'note', 'side', 'faint', 'temp', 'wide', 'idea', 'number']);
/** Drawings that other things may stand in or on. */
export const holders = new Set(['zone', 'room', 'house', 'desk', 'onion', 'layers', 'timeline', 'floors', 'tunnel', 'water', 'castle']);

/* ---- From a lesson to finished pictures */
const changed = (items: Item[], change: Record<string, Record<string, unknown>> = {}) => items.map((i) => (change[i.id] ? ({ ...i, ...change[i.id] } as Item) : i));
const merged = (kept: Item[], own: Item[] = []) => {
  const mine = new Map(own.map((i) => [i.id, i]));
  return [...kept.map((i) => mine.get(i.id) || i), ...own.filter((i) => !kept.some((k) => k.id === i.id))];
};
export function mapPicture(map: BoardLesson['map'], step: MapStep): Picture {
  const base = changed(map.items, step.change).filter((i) => !step.hide?.includes(i.id)), focus = step.focus && new Set(step.focus);
  const end = (p?: Place) => (typeof p === 'string' ? p.split('.')[0] : '');
  const lit = (i: Item): boolean => !focus || focus.has(i.id) || (!!i.on && focus.has(i.on)) || (i.draw === 'line' && focus.has(end(i.from)) && focus.has(end(i.to)));
  return { alt: step.alt || map.alt, items: merged(base.map((i) => (lit(i) ? i : { ...i, faint: true })), step.add), play: step.play, was: step.was };
}
/** The whole map as the picture of the memory map: each thing that stands for a key idea carries its number. */
export function pagePicture({ map, page }: Pick<BoardLesson, 'map' | 'page'>): Picture {
  const picture = mapPicture(map, map.steps[0]), first = new Map((page?.ideas || []).map((idea, i) => [[idea.on].flat()[0], i + 1]));
  // The words stand beside this picture, so it needs only names.
  return { ...picture, items: picture.items.map((i) => ({ ...i, note: undefined, idea: first.get(i.id) })) };
}
function storyPicture(p: StoryPicture, before: Item[]): Picture {
  const { keep } = p, kept = keep === true ? before : before.filter((i) => keep?.includes(i.id));
  const rest = kept.filter((i) => !i.temp).map((i) => i);
  return { alt: p.alt, items: merged(changed(rest, p.change), p.items), play: p.play, was: p.was };
}
export type Shown = { key: string; step: StoryStep | QuestionStep; answered: boolean; picture: Picture };
/** Every picture of the story in order. A question has two: open and answered. */
export function storyPictures(lesson: Pick<BoardLesson, 'story'>): Shown[] {
  const out: Shown[] = [];
  let before: Item[] = [];
  for (const step of lesson.story) {
    const picture = storyPicture(step, before);
    out.push({ key: step.id, step, answered: false, picture });
    before = picture.items;
    if (isQuestion(step)) {
      const after = storyPicture(step.answered, before);
      out.push({ key: `${step.id}!`, step, answered: true, picture: after });
      before = after.items;
    }
  }
  return out;
}

/* ---- Where things are */
export type Placed = { item: Item; x: number; y: number; k: number; box: Box; /** Where the number of a key idea stands. */ badge?: Point; label?: { x: number; y: number; a: 'start' | 'middle' | 'end'; lines: string[]; notes: string[]; box: Box } };
const corners: Record<string, Point> = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0], 'top-left': [-1, -1], 'top-right': [1, -1], 'bottom-left': [-1, 1], 'bottom-right': [1, 1], middle: [0, 0], center: [0, 0] };
export const ownBox = (item: Item): Box => {
  const d = drawings[item.draw];
  if (!d) throw new Error(`${item.id}: there is no drawing called ${item.draw}.`);
  return typeof d.box === 'function' ? d.box(item) : d.box;
};
export const middle = (b: Box): Point => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
export function placed(item: Item, all: Map<string, Placed>): Placed {
  const k = item.size ?? 1, own = ownBox(item);
  let [x, y] = Array.isArray(item.at) ? item.at : [0, 0];
  if (item.on) {
    const under = all.get(item.on);
    if (!under) throw new Error(`${item.id}: it lies on ${item.on}, which must come before it in the list.`);
    const [cx, cy] = middle(under.box);
    if (typeof item.at === 'string') {
      const c = corners[item.at];
      if (!c) throw new Error(`${item.id}: ${item.at} is not a corner.`);
      x = cx + (c[0] * (under.box[2] - under.box[0])) / 2;
      y = cy + (c[1] * (under.box[3] - under.box[1])) / 2;
    } else { x += cx; y += cy; }
    // Things that lie on others are placed by their middle, whatever they are.
    const [ox, oy] = middle(own);
    x -= ox * k; y -= oy * k;
  }
  let box: Box = [x + own[0] * k, y + own[1] * k, x + own[2] * k, y + own[3] * k];
  // A thing that is turned a good way takes the space of its turned self.
  if (Math.abs(Number(item.turn) || 0) >= 45) {
    const a = (Number(item.turn) * Math.PI) / 180, c = Math.cos(a) * k, s = Math.sin(a) * k;
    const xs = [own[0], own[2]].flatMap((u) => [own[1], own[3]].map((v) => u * c - v * s)), ys = [own[0], own[2]].flatMap((u) => [own[1], own[3]].map((v) => u * s + v * c));
    box = [x + Math.min(...xs), y + Math.min(...ys), x + Math.max(...xs), y + Math.max(...ys)];
  }
  const out: Placed = { item, x, y, k, box };
  if (item.label || item.note) {
    const side = item.side || 'below', width = Number(item.wide) || 210;
    const lines = item.label ? wrap(item.label, LABEL, width) : [], notes = item.note ? wrap(item.note, NOTE, width) : [];
    const w = Math.max(...lines.map((l) => textWidth(l, LABEL)), ...notes.map((l) => textWidth(l, NOTE))), h = lines.length * LABEL * 1.14 + notes.length * NOTE * 1.2;
    const [cx, cy] = middle(box), [lx, ly]: Point = side === 'below' ? [cx, box[3] + 8] : side === 'above' ? [cx, box[1] - 8 - h] : side === 'left' ? [box[0] - 12, cy - h / 2] : [box[2] + 12, cy - h / 2];
    const a = side === 'left' ? 'end' : side === 'right' ? 'start' : 'middle', room = item.idea && !item.number && lines.length ? 2 * BADGE + 6 : 0;
    // The number stands in front of the name, and both together where the name alone would stand.
    const x = a === 'end' ? lx : a === 'start' ? lx + room : lx + room / 2, x0 = a === 'end' ? x - w : a === 'start' ? x : x - w / 2;
    out.label = { x, y: ly, a, lines, notes, box: [x0, ly, x0 + w, ly + h] };
    if (room) {
      const own = textWidth(lines[0], LABEL), start = a === 'end' ? x - own : a === 'start' ? x : x - own / 2;
      out.badge = [start - BADGE - 6, ly + LABEL * 0.57];
      out.label.box[0] = Math.min(x0, start - room);
    }
  }
  if (item.idea && !out.badge) out.badge = item.number ? [middle(box)[0] + item.number[0], middle(box)[1] + item.number[1]] : item.draw === 'text' ? [box[0] - BADGE - 4, middle(box)[1]] : [box[0] + 2, box[1] + 2];
  return out;
}
export type Route = { points: Point[]; d: string };
export type Laid = { items: Item[]; at: Map<string, Placed>; routes: Map<string, Route> };
const edge = (p: Placed, toward: Point, gap: number, side?: string): Point => {
  const [x0, y0, x1, y1] = p.box, [cx, cy] = middle(p.box);
  if (side) {
    const c = corners[side];
    if (!c) throw new Error(`${side} is not a side.`);
    // A line to somebody's side ends at their hands. One that leaves through a label starts under it.
    if (c[0] && !c[1] && p.item.draw === 'person') return [cx + c[0] * ((x1 - x0) / 2 + gap), p.y - 64 * p.k];
    const l = p.label?.box;
    if (l && !c[0] && (c[1] > 0 ? l[1] >= y1 - 1 : l[3] <= y0 + 1)) return [cx, c[1] > 0 ? l[3] + 4 : l[1] - 4];
    return [cx + c[0] * ((x1 - x0) / 2 + (c[0] ? gap : 0)), cy + c[1] * ((y1 - y0) / 2 + (c[1] ? gap : 0))];
  }
  const dx = toward[0] - cx, dy = toward[1] - cy, hw = (x1 - x0) / 2 + gap, hh = (y1 - y0) / 2 + gap;
  const t = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  if (!Number.isFinite(t) || t >= 1) return [cx, cy];
  const end: Point = [cx + dx * t, cy + dy * t], l = p.label?.box;
  // Do not run through the words under or over a thing.
  if (l && dy && Math.abs(end[0] - (l[0] + l[2]) / 2) < (l[2] - l[0]) / 2 + 6) {
    const ly = dy > 0 ? l[3] + 4 : l[1] - 4;
    const lx = cx + (dx * (ly - cy)) / dy;
    if ((dy > 0 ? ly > end[1] && l[1] >= y1 - 1 : ly < end[1] && l[3] <= y0 + 1) && lx > l[0] - 40 && lx < l[2] + 40) return [lx, ly];
  }
  return end;
};
function route(item: Item, at: Map<string, Placed>): Route {
  const read = (p: Place | undefined, name: string) => {
    if (Array.isArray(p)) return { point: p as Point };
    const [id, side] = String(p ?? '').split('.'), thing = at.get(id);
    if (!thing) throw new Error(`${item.id}: ${name} is "${p}", which is not in the picture.`);
    return { thing, side, point: middle(thing.box) };
  };
  const a = read(item.from, 'from'), b = read(item.to, 'to'), via = item.via || [], gap = 9;
  const start = a.thing ? edge(a.thing, via[0] || (b.side && b.thing ? edge(b.thing, a.point, gap, b.side) : b.point), gap, a.side) : a.point;
  const stop = b.thing ? edge(b.thing, via.at(-1) || (a.side ? start : a.point), gap, b.side) : b.point;
  const flat = (side?: string) => (side === 'left' || side === 'right' ? 'h' : side === 'top' || side === 'bottom' ? 'v' : '');
  const one = flat(a.side), two = flat(b.side), turns: Point[] = [...via];
  // With a side at both ends the line runs level and upright, like a cable.
  if (one && two && !via.length && !item.curve && Math.abs(start[0] - stop[0]) > 6 && Math.abs(start[1] - stop[1]) > 6) {
    if (one !== two) turns.push(one === 'h' ? [stop[0], start[1]] : [start[0], stop[1]]);
    else if (one === 'h') turns.push([(start[0] + stop[0]) / 2, start[1]], [(start[0] + stop[0]) / 2, stop[1]]);
    else turns.push([start[0], (start[1] + stop[1]) / 2], [stop[0], (start[1] + stop[1]) / 2]);
  }
  let points: Point[] = [start, ...turns, stop];
  if (item.curve && !via.length) {
    const [dx, dy] = [stop[0] - start[0], stop[1] - start[1]], n = Math.hypot(dx, dy) || 1, c = Number(item.curve);
    points = [0, 0.25, 0.5, 0.75, 1].map((t) => { const q = 4 * t * (1 - t) * c; return [start[0] + dx * t + (dy / n) * q, start[1] + dy * t - (dx / n) * q]; });
    return { points, d: flow(points) };
  }
  let d = `M${points[0].map((n) => n.toFixed(1)).join(' ')}`;
  points.slice(1, -1).forEach((p, i) => {
    const q = points[i], r = points[i + 2], cut = (o: Point) => { const l = Math.hypot(o[0] - p[0], o[1] - p[1]) || 1, m = Math.min(20, l / 2); return [p[0] + ((o[0] - p[0]) / l) * m, p[1] + ((o[1] - p[1]) / l) * m].map((n) => n.toFixed(1)).join(' '); };
    d += `L${cut(q)}Q${p.map((n) => n.toFixed(1)).join(' ')} ${cut(r)}`;
  });
  return { points, d: d + `L${stop.map((n) => n.toFixed(1)).join(' ')}` };
}
export function layOut(items: Item[]): Laid {
  const at = new Map<string, Placed>(), routes = new Map<string, Route>();
  for (const item of items) if (item.draw !== 'line') at.set(item.id, placed(item, at));
  for (const item of items) if (item.draw === 'line') routes.set(item.id, route(item, at));
  return { items, at, routes };
}
/** A point a share of the way along a route. */
export function along(points: Point[], share: number): Point {
  const len = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  let s = Math.max(0, Math.min(1, share)) * len.reduce((a, b) => a + b, 0), i = 0;
  while (i < len.length - 1 && s > len[i]) s -= len[i++];
  const f = len[i] ? s / len[i] : 1, a = points[i], b = points[i + 1] || a;
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}
export const lineLabel = (item: Item, r: Route) => {
  const lines = wrap(String(item.label || ''), 20, Number(item.wide) || 150), w = Math.max(...lines.map((l) => textWidth(l, 20))), h = lines.length * 23;
  const [x, y] = along(r.points, 0.5), side = item.side || 'middle';
  const [cx, cy] = side === 'above' ? [x, y - h / 2 - 9] : side === 'below' ? [x, y + h / 2 + 9] : side === 'left' ? [x - w / 2 - 12, y] : side === 'right' ? [x + w / 2 + 12, y] : [x, y];
  return { lines, box: [cx - w / 2 - 6, cy - h / 2 - 2, cx + w / 2 + 6, cy + h / 2 + 2] as Box, cx, cy, h };
};

/* ---- Marks for one item, drawn around its own position */
/** The drawing itself. A route is already in board coordinates. */
export function body(item: Item, laid: Laid): string {
  if (item.draw !== 'line') {
    const drawn = drawings[item.draw].draw(item), k = item.size ?? 1;
    // A large drawing keeps a marker's line, not a painter's brush.
    return k <= 1.5 ? drawn : drawn.replace(/stroke-width="([\d.]+)"/g, (_, w: string) => `stroke-width="${((Number(w) * 1.5) / k).toFixed(2)}"`);
  }
  const r = laid.routes.get(item.id)!, c = item.wash ? `var(--b-l-${item.wash})` : item.look === 'dots' ? MUTED : INK;
  const w = Number(item.w) || (item.look === 'dots' ? 4.4 : 4.6), dash = item.look === 'dash' ? '14 11' : item.look === 'dots' ? '1 11' : undefined;
  let out = item.look === 'dots' ? st(r.d, w, c, dash) : sk(r.d, { s: c, w, base: false, r: 0.6, dash });
  const head = (tip: Point, from: Point) => { const a = Math.atan2(tip[1] - from[1], tip[0] - from[0]), q = (t: number) => `${(tip[0] - 15 * Math.cos(a + t)).toFixed(1)} ${(tip[1] - 15 * Math.sin(a + t)).toFixed(1)}`; return st(`M${q(0.5)}L${tip.map((n) => n.toFixed(1)).join(' ')}L${q(-0.5)}`, w, c); };
  if (item.arrow) out += head(r.points.at(-1)!, r.points.at(-2)!);
  if (item.arrow === 'both') out += head(r.points[0], r.points[1]);
  if (item.label) {
    const { lines, box, cx, cy, h } = lineLabel(item, r);
    out += `<rect x="${box[0].toFixed(1)}" y="${box[1].toFixed(1)}" width="${(box[2] - box[0]).toFixed(1)}" height="${(box[3] - box[1]).toFixed(1)}" rx="6" fill="${BOARD}"/>` + tx(lines.join('\n'), cx, cy - h / 2 + 17, { size: 20, c: MUTED, cls: 'b-link' });
  }
  return out;
}
/** Name and note, in board coordinates. */
export function caption(p: Placed): string {
  const l = p.label, n = p.badge && p.item.idea ? dot(p.badge[0], p.badge[1], BADGE, INK) + tx(String(p.item.idea), p.badge[0], p.badge[1] + 6.5, { size: 19, c: BOARD, cls: 'b-number' }) : '';
  if (!l) return n;
  const top = l.y + l.lines.length * LABEL * 1.14;
  return n + (l.lines.length ? tx(l.lines.join('\n'), l.x, l.y + LABEL * 0.86, { size: LABEL, a: l.a, cls: 'b-name' }) : '') + (l.notes.length ? tx(l.notes.join('\n'), l.x, top + NOTE * 0.9, { size: NOTE, a: l.a, c: MUTED, cls: 'b-note' }) : '');
}
export const transformOf = (p: Placed) => place(p.x, p.y, p.k, p.item.turn || 0);
/** The finished picture as SVG content. Faint things stand between markers, so that tests can colour them. */
export function still(items: Item[]): string {
  const laid = layOut(items);
  return items.filter((i) => !i.temp).map((i) => {
    const p = laid.at.get(i.id), inner = body(i, laid), all = p ? `<g transform="${transformOf(p)}">${inner}</g>${caption(p)}` : inner;
    return i.faint ? `<!--faint--><g class="b-item b-faint" data-id="${i.id}">${all}</g><!--faint-->` : `<g class="b-item" data-id="${i.id}">${all}</g>`;
  }).join('');
}
export { g };
/** Some things of a picture with what lies on them, without names, and the square that holds them. */
export function glimpse(items: Item[], ids: string[]): { view: Box; drawing: string } {
  const laid = layOut(items), wanted = new Set(ids);
  const own = items.filter((i) => !i.temp && (wanted.has(i.id) || (!!i.on && wanted.has(i.on))));
  const boxes = own.flatMap((i) => (i.draw === 'line' ? laid.routes.get(i.id)!.points.map((p) => [...p, ...p] as Box) : [laid.at.get(i.id)!.box]));
  if (!boxes.length) return { view: [0, 0, 1, 1], drawing: '' };
  const [x0, y0] = [0, 1].map((n) => Math.min(...boxes.map((b) => b[n]))), [x1, y1] = [2, 3].map((n) => Math.max(...boxes.map((b) => b[n])));
  const half = Math.max(x1 - x0, y1 - y0) / 2 + 5, [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  return { view: [cx - half, cy - half, cx + half, cy + half], drawing: own.map((i) => (i.draw === 'line' ? body({ ...i, label: undefined }, laid) : `<g transform="${transformOf(laid.at.get(i.id)!)}">${body(i, laid)}</g>`)).join('') };
}
/** The part of the board that a small screen shows: everything that matters in this step, as large as it fits. */
export function closeUp(items: Item[], least = 470): Box {
  const laid = layOut(items);
  let b: Box = [Infinity, Infinity, -Infinity, -Infinity];
  const add = (q: Box) => { b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; };
  // A line in focus must not lead to nothing, so what it joins belongs into view, faint or not.
  const joined = new Set(items.flatMap((i) => (i.faint || i.draw !== 'line' ? [] : [i.from, i.to])).map((p) => (typeof p === 'string' ? p.split('.')[0] : '')));
  for (const i of items) {
    if (i.faint && !joined.has(i.id)) continue;
    const p = laid.at.get(i.id), r = laid.routes.get(i.id);
    if (p) { add(p.box); if (p.label) add(p.label.box); }
    if (r) { for (const q of r.points) add([...q, ...q] as Box); if (i.label) add(lineLabel(i, r).box); }
  }
  const pad = 22, ratio = WIDTH / HEIGHT, w0 = Math.max(least, b[2] - b[0] + 2 * pad), h0 = b[3] - b[1] + 2 * pad;
  const w = Math.min(WIDTH, Math.max(w0, h0 * ratio)), h = w / ratio, [cx, cy] = middle(b);
  const x = Math.max(0, Math.min(WIDTH - w, cx - w / 2)), y = Math.max(0, Math.min(HEIGHT - h, cy - h / 2));
  return [x, y, x + w, y + h];
}
/** Where everything is in the finished picture: drawings with their labels, and lines, in small boxes along their way. */
function* spaces(items: Item[], laid: Laid): Generator<[id: string, box: Box]> {
  for (const i of items) {
    if (i.temp) continue;
    const p = laid.at.get(i.id), r = laid.routes.get(i.id);
    if (p) { yield [i.id, p.box]; if (p.label) yield [i.id, p.label.box]; }
    if (r) { for (let n = 0; n <= 40; n++) { const [x, y] = along(r.points, n / 40); yield [i.id, [x - 2, y - 2, x + 2, y + 2]]; } if (i.label) yield [i.id, lineLabel(i, r).box]; }
  }
}
/** Faint things that a view of the board would cut in two, with whatever lies on them or leads to them. They help nobody there. */
export function cutOff(items: Item[], view: Box): Set<string> {
  const faint = new Set(items.filter((i) => i.faint).map((i) => i.id)), cut = new Set<string>();
  for (const [id, b] of spaces(items, layOut(items))) if (faint.has(id) && (b[0] < view[0] || b[1] < view[1] || b[2] > view[2] || b[3] > view[3])) cut.add(id);
  const gone = (p?: Place) => typeof p === 'string' && cut.has(p.split('.')[0]);
  for (const i of items) if (faint.has(i.id) && (gone(i.on) || gone(i.from) || gone(i.to))) cut.add(i.id);
  return cut;
}
/** A corner of the board where a square of this size covers nothing, or the first one when all are taken. */
export function freeCorner(items: Item[], size: number) {
  const taken = [...spaces(items, layOut(items))].map(([, b]) => b);
  return (['top-right', 'top-left', 'bottom-right', 'bottom-left'] as const).find((name) => {
    const x = name.endsWith('right') ? WIDTH - size : 0, y = name.startsWith('bottom') ? HEIGHT - size : 0;
    return !taken.some((b) => b[2] > x && b[0] < x + size && b[3] > y && b[1] < y + size);
  }) || 'top-right';
}
