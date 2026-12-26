import type { Point } from './pen.ts';
import { along, layOut, middle } from './scene.ts';
import type { Laid } from './scene.ts';
import type { Beat, Item, Picture, Place } from './types.ts';

/** How one thing looks at one moment. */
export type Moment = { dx: number; dy: number; k: number; rot: number; o: number; drawn: number; props: Item;
  /** How much of its label shows. A thing on its way carries no words across the board. */
  say: number };
type Change = { t0: number; t1: number; id: string; step: (m: Moment, q: number) => void };
export type Film = { ms: number; items: Item[]; laid: Laid; first: Map<string, Moment>; changes: Change[]; marks: { t: number; id: string; what: string }[] };

const smooth = (q: number) => (q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2);
const out = (q: number) => 1 - (1 - q) ** 3;
const back = (q: number) => 1 + 2.7 * (q - 1) ** 3 + 1.7 * (q - 1) ** 2;
const many = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const isMark = (i: Item) => ['yes', 'no', 'ask', 'strike', 'bump', 'warn', 'number', 'text', 'sparkle', 'zap'].includes(i.draw);

/** Turns a picture and its beats into a film that ends exactly in the finished picture.
    \`before\` is the picture on the board until now: things that stay move to their new place first. */
export function film(picture: Picture, before?: Item[] | null): Film {
  const { items } = picture, laid = layOut(items), first = new Map<string, Moment>(), changes: Change[] = [], marks: Film['marks'] = [];
  const known = new Map((before || []).map((i) => [i.id, i])), old = before ? layOut(before.filter((i) => !i.temp)) : null;
  const flips = new Set<string>(), enters = new Set<string>();
  const scan = (beats: Beat[] = []) => beats.forEach((b) => { many(b.now).forEach((id) => flips.add(id)); many(b.in).forEach((id) => enters.add(id)); scan(b.all); });
  scan(picture.play);
  // Something whose first beat is to travel waits for it: a new thing unseen, a known one at its old place.
  const starts = new Map<string, string>();
  const order = (beats: Beat[] = []) => beats.forEach((b) => { if (b.go && !starts.has(b.go) && !many(b.in).includes(b.go)) starts.set(b.go, 'go'); for (const id of [b.in, b.now, b.pulse, b.out, b.shake].flatMap(many)) if (!starts.has(id)) starts.set(id, 'other'); order(b.all); });
  order(picture.play);
  const landed = new Map<string, number>();
  const place = new Map<string, Point>();   // where a moving thing is, as an offset from its own place
  const find = (id: string) => { const i = items.find((x) => x.id === id); if (!i) throw new Error(`play: ${id} is not in the picture.`); return i; };
  const centre = (id: string): Point => { const p = laid.at.get(id); if (p) return middle(p.box); const r = laid.routes.get(id); if (r) return along(r.points, 0.5); throw new Error(`play: ${id} is not in the picture.`); };
  const spot = (p: Place): Point => { if (Array.isArray(p)) return p; const [id, side] = p.split('.'); if (!side) return centre(id); const q = laid.at.get(id); if (!q) throw new Error(`play: ${p} is not in the picture.`); const [x0, y0, x1, y1] = q.box, [cx, cy] = middle(q.box); return side === 'left' ? [x0, cy] : side === 'right' ? [x1, cy] : side === 'top' ? [cx, y0] : side === 'bottom' ? [cx, y1] : [cx, cy]; };

  let t = 0, arrive = 0;
  for (const i of items) {
    const was = known.get(i.id), here = laid.at.get(i.id), there = old?.at.get(i.id);
    const props = picture.was?.[i.id] ? ({ ...i, ...picture.was[i.id] } as Item) : flips.has(i.id) && was ? ({ ...was, id: i.id, draw: i.draw, at: i.at, on: i.on, size: i.size, turn: i.turn, label: i.label, note: i.note, side: i.side, wide: i.wide, faint: i.faint } as Item) : i;
    const m: Moment = { dx: 0, dy: 0, k: 1, rot: 0, o: 1, drawn: 1, props, say: 1 };
    if (enters.has(i.id)) m.o = 0;
    else if (starts.get(i.id) === 'go') {
      if (was && here && there && !was.temp) { m.dx = there.x - here.x; m.dy = there.y - here.y; m.k = there.k / here.k; place.set(i.id, [m.dx, m.dy]); }
      else m.o = 0;
    }
    else if (was && here && there && !was.temp) {
      const dx = there.x - here.x, dy = there.y - here.y, k = there.k / here.k;
      if (Math.abs(dx) + Math.abs(dy) > 1 || Math.abs(k - 1) > 0.01) {
        Object.assign(m, { dx, dy, k });
        changes.push({ t0: 0, t1: 480, id: i.id, step: (n, q) => { const e = 1 - smooth(q); n.dx = dx * e; n.dy = dy * e; n.k = 1 + (k - 1) * e; } });
        arrive = 480;
      }
    } else if (before && !was && !i.temp) {
      m.o = 0;
      changes.push({ t0: 160, t1: 440, id: i.id, step: (n, q) => { n.o = q; } });
      arrive = Math.max(arrive, 440);
    } else if (i.temp) m.o = 0;
    first.set(i.id, m);
  }
  t = before ? Math.max(arrive, picture.play?.length ? 200 : 0) : 0;

  const run = (b: Beat, t0: number): number => {
    let end = t0;
    if (b.all) return Math.max(t0, ...b.all.map((x) => run(x, t0)));
    if (b.wait) end = t0 + b.wait;
    many(b.in).forEach((id, n) => {
      const i = find(id), by = b.by || (i.draw === 'line' ? 'draw' : isMark(i) ? 'pop' : 'fade'), s = t0 + n * 170, ms = b.ms || (by === 'draw' ? 520 : by === 'pop' ? 320 : 380);
      const from: Point = by === 'left' ? [-90, 0] : by === 'right' ? [90, 0] : by === 'up' ? [0, 60] : by === 'down' ? [0, -60] : [0, 0];
      changes.push({ t0: s, t1: s + ms, id, step: (m, q) => { m.o = by === 'draw' ? 1 : Math.min(1, q * 1.8); if (by === 'draw') m.drawn = q; if (by === 'pop') m.k = 0.4 + 0.6 * back(q); m.dx = from[0] * (1 - out(q)); m.dy = from[1] * (1 - out(q)); } });
      marks.push({ t: s + ms, id, what: 'in' });
      end = Math.max(end, s + ms);
    });
    many(b.out).forEach((id) => { find(id); const ms = b.ms || 260; changes.push({ t0, t1: t0 + ms, id, step: (m, q) => { m.o = 1 - q; } }); end = Math.max(end, t0 + ms); });
    if (b.go) {
      const i = find(b.go), home = centre(i.id), start = b.from ? spot(b.from) : place.has(i.id) ? ([home[0] + place.get(i.id)![0], home[1] + place.get(i.id)![1]] as Point) : home;
      const lines = many(b.along).flatMap((id) => { const r = laid.routes.get(id); if (!r) throw new Error(`play: ${id} is not a line.`); const fine = Array.from({ length: 25 }, (_, n) => along(r.points, n / 24)); return b.back ? fine.reverse() : fine; });
      const stop = b.to ? spot(b.to) : b.along && !b.from && i.temp ? lines.at(-1)! : home;
      const path = [...(b.from || !lines.length ? [start] : []), ...lines, ...(b.via || []).map(spot), stop], length = path.slice(1).reduce((n, p, j) => n + Math.hypot(p[0] - path[j][0], p[1] - path[j][1]), 0);
      const grow = first.get(i.id)!.k, growing = starts.get(i.id) === 'go' && Math.abs(grow - 1) > 0.01; starts.delete(i.id);
      const ms = b.ms || Math.round(Math.min(1900, 480 + length * 2)), rest: Point = [stop[0] - home[0], stop[1] - home[1]];
      changes.push({ t0, t1: t0 + ms, id: i.id, step: (m, q) => { const [x, y] = along(path, smooth(q)); m.o = Math.max(m.o, Math.min(1, q * 8)); m.dx = x - home[0]; m.dy = y - home[1]; m.drawn = 1; m.say = 0; if (growing) m.k = grow + (1 - grow) * smooth(q); if (q === 1) [m.dx, m.dy] = rest; } });
      landed.set(i.id, t0 + ms); place.set(i.id, rest); marks.push({ t: t0 + ms * 0.5, id: i.id, what: 'half way' }, { t: t0 + ms, id: i.id, what: 'arrived' });
      end = Math.max(end, t0 + ms);
    }
    many(b.now).forEach((id) => {
      const i = find(id), props = b.props ? ({ ...i, ...b.props } as Item) : i;
      changes.push({ t0, t1: t0 + 1, id, step: (m) => { m.props = props; m.o = 1; } }, { t0: t0 + 1, t1: t0 + 260, id, step: (m, q) => { m.k = 1 + 0.09 * Math.sin(Math.PI * q); if (q === 1) m.k = 1; } });
      marks.push({ t: t0 + 260, id, what: 'changed' }); end = Math.max(end, t0 + 260);
    });
    if (b.shake) { const id = find(b.shake).id, [px] = place.get(id) || [0]; changes.push({ t0, t1: t0 + 380, id, step: (m, q) => { m.dx = px + (q === 1 ? 0 : Math.sin(q * Math.PI * 5) * 9 * (1 - q)); } }); end = Math.max(end, t0 + 380); }
    many(b.pulse).forEach((id) => { find(id); changes.push({ t0, t1: t0 + 520, id, step: (m, q) => { m.k = q === 1 ? 1 : 1 + 0.12 * Math.sin(Math.PI * q); } }); end = Math.max(end, t0 + 520); });
    return end;
  };
  for (const b of picture.play || []) t = run(b, t) + (b.wait ? 0 : 110);
  for (const [id, t0] of landed) changes.push({ t0, t1: t0 + 240, id, step: (m, q) => { m.say = q; } });
  // Whatever only existed for the motion leaves the board.
  for (const i of items) if (i.temp) { changes.push({ t0: t, t1: t + 240, id: i.id, step: (m, q) => { m.o = Math.min(m.o, 1 - q); } }); }
  if (items.some((i) => i.temp)) t += 240;
  const ms = Math.max(0, ...changes.map((c) => c.t1));
  return { ms, items, laid, first, changes: changes.sort((a, b) => a.t0 - b.t0), marks };
}
/** The state of everything at a time. At the end it is the finished picture. */
export function at(f: Film, time: number): Map<string, Moment> {
  const now = new Map([...f.first].map(([id, m]) => [id, { ...m }]));
  for (const c of f.changes) if (time >= c.t0) c.step(now.get(c.id)!, Math.min(1, (time - c.t0) / Math.max(1, c.t1 - c.t0)));
  return now;
}
/** Things that the beats leave in another state than the finished picture. Must be empty. */
export function loose(f: Film): string[] {
  const end = at(f, f.ms + 1), bad: string[] = [];
  for (const i of f.items) {
    const m = end.get(i.id)!;
    if (i.temp) { if (m.o > 0.01) bad.push(`${i.id} is only there for the motion but stays visible`); continue; }
    if (Math.abs(m.dx) + Math.abs(m.dy) > 0.5) bad.push(`${i.id} does not come back to its own place`);
    if (m.o < 0.99) bad.push(`${i.id} is hidden at the end`);
    if (m.say < 0.99) bad.push(`${i.id} never shows its label`);
    if (m.props !== i) bad.push(`${i.id} changes its look but never gets to its final one: add {"now": "${i.id}"}`);
  }
  return bad;
}
