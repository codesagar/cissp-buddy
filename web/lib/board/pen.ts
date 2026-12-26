import { textWidth, wrap } from './widths.ts';

/** The marker: rough lines, one flat wash, one hand font. Every drawing on the board goes through here.
    Colours are CSS variables from components/theme.css, so light, dark and faint need no redrawing. */
export const washes = ['blue', 'olive', 'plum', 'green', 'violet', 'clay', 'teal', 'rose', 'gold'] as const;
export type Wash = (typeof washes)[number];
export type Box = [x0: number, y0: number, x1: number, y1: number];
export type Point = [x: number, y: number];

export const color = (name: string) => `var(--b-${name})`;
export const INK = color('ink'), BOARD = color('board'), HAIR = color('hair'), SHADE = color('shade'), MUTED = color('muted'), TINT = color('tint'), YES = color('yes'), NO = color('no'), GREY = color('grey');
const isWash = (name?: string) => !!name && (washes as readonly string[]).includes(name);
const n1 = (n: number) => +n.toFixed(1);
const escape = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
export const place = (x: number, y: number, k = 1, rot = 0) =>
  `translate(${n1(x)} ${n1(y)})${rot ? ` rotate(${n1(rot)})` : ''}${k === 1 ? '' : ` scale(${+k.toFixed(3)})`}`;

/* ---- The wobble: the line drawing rules of rough.js (MIT, Preet Shihn), reduced to one stroke per line. */
const seedOf = (t: string) => {
  let n = 7;
  for (let i = 0; i < t.length; i++) n = (Math.imul(n, 31) + t.charCodeAt(i)) | 0;
  return (Math.abs(n) % 9973) + 1;
};
type Segment = { op: 'M' | 'L' | 'C' | 'Z'; to: number[] };
/** Absolute M L C Z from any path that uses M L H V C S Q T Z, upper or lower case. */
export function segments(d: string): Segment[] {
  const out: Segment[] = [];
  let x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0;
  for (const [, letter, rest] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const up = letter.toUpperCase(), rel = letter !== up;
    const v = (rest.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) || []).map(Number);
    if (up === 'Z') { out.push({ op: 'Z', to: [sx, sy] }); x = sx; y = sy; continue; }
    const size = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2 }[up];
    if (!size) throw new Error(`Path command ${letter} is not supported: ${d}`);
    for (let i = 0; i < v.length; i += size) {
      const p = v.slice(i, i + size), bx = rel ? x : 0, by = rel ? y : 0;
      const q = up === 'H' ? [p[0] + bx, y] : up === 'V' ? [x, p[0] + by] : p.map((n, j) => n + (j % 2 ? by : bx));
      const [ex, ey] = q.slice(-2);
      if (up === 'M' && i === 0) { out.push({ op: 'M', to: q }); sx = ex; sy = ey; }
      else if (up === 'M' || up === 'L' || up === 'H' || up === 'V') out.push({ op: 'L', to: q });
      else if (up === 'C') { out.push({ op: 'C', to: q }); [cx, cy] = [q[2], q[3]]; }
      else if (up === 'S') { out.push({ op: 'C', to: [2 * x - cx, 2 * y - cy, ...q] }); [cx, cy] = [q[0], q[1]]; }
      else {
        const [qx, qy] = up === 'Q' ? q : [2 * x - cx, 2 * y - cy];
        out.push({ op: 'C', to: [x + (2 * (qx - x)) / 3, y + (2 * (qy - y)) / 3, ex + (2 * (qx - ex)) / 3, ey + (2 * (qy - ey)) / 3, ex, ey] });
        [cx, cy] = [qx, qy];
      }
      if (!'CSQT'.includes(up)) [cx, cy] = [ex, ey];
      x = ex; y = ey;
    }
  }
  return out;
}
function rough(d: string, r: number) {
  let seed = seedOf(d);
  const random = () => ((2 ** 31 - 1) & (seed = Math.imul(48271, seed))) / 2 ** 31;
  const off = (x: number, gain = 1) => r * gain * (random() * 2 * x - x);
  const f = (...v: number[]) => v.map(n1).join(' ');
  let x = 0, y = 0, out = '';
  for (const { op, to } of segments(d)) {
    if (op === 'C') {
      const o = 2;
      out += `M${f(x, y)}C${f(to[0] + off(o), to[1] + off(o), to[2] + off(o), to[3] + off(o), to[4] + off(o), to[5] + off(o))}`;
    } else if (op !== 'M') {
      const [a, b] = to, length = Math.hypot(a - x, b - y);
      if (length > 0.5) {
        const gain = length < 200 ? 1 : length > 500 ? 0.4 : -0.0016668 * length + 1.233334;
        const o = 400 > length * length ? length / 10 : 2, turn = 0.2 + random() * 0.2;
        const mx = off((0.8 * 2 * (b - y)) / 200, gain), my = off((0.8 * 2 * (x - a)) / 200, gain), j = () => off(o, gain);
        out += `M${f(x + j(), y + j())}C${f(mx + x + (a - x) * turn + j(), my + y + (b - y) * turn + j(), mx + x + 2 * (a - x) * turn + j(), my + y + 2 * (b - y) * turn + j(), a + j(), b + j())}`;
      }
    }
    [x, y] = to.slice(-2);
  }
  return out;
}

/* ---- Shapes as path data */
export const rr = (x: number, y: number, w: number, h: number, rad = 9) => {
  const r = Math.min(rad, w / 2, h / 2);
  return `M${n1(x + r)} ${n1(y)}H${n1(x + w - r)}Q${n1(x + w)} ${n1(y)} ${n1(x + w)} ${n1(y + r)}V${n1(y + h - r)}Q${n1(x + w)} ${n1(y + h)} ${n1(x + w - r)} ${n1(y + h)}H${n1(x + r)}Q${n1(x)} ${n1(y + h)} ${n1(x)} ${n1(y + h - r)}V${n1(y + r)}Q${n1(x)} ${n1(y)} ${n1(x + r)} ${n1(y)}Z`;
};
export const ov = (cx: number, cy: number, rx: number, ry = rx) => {
  const k = 0.5523;
  return `M${n1(cx - rx)} ${n1(cy)}C${n1(cx - rx)} ${n1(cy - ry * k)} ${n1(cx - rx * k)} ${n1(cy - ry)} ${n1(cx)} ${n1(cy - ry)}C${n1(cx + rx * k)} ${n1(cy - ry)} ${n1(cx + rx)} ${n1(cy - ry * k)} ${n1(cx + rx)} ${n1(cy)}C${n1(cx + rx)} ${n1(cy + ry * k)} ${n1(cx + rx * k)} ${n1(cy + ry)} ${n1(cx)} ${n1(cy + ry)}C${n1(cx - rx * k)} ${n1(cy + ry)} ${n1(cx - rx)} ${n1(cy + ry * k)} ${n1(cx - rx)} ${n1(cy)}Z`;
};
/** A smooth line through points. */
export const flow = (pts: Point[], close = false) => {
  const q = close ? [pts.at(-1)!, ...pts, pts[0], pts[1]] : [pts[0], ...pts, pts.at(-1)!];
  let d = `M${q[1].join(' ')}`;
  for (let i = 1; i < q.length - 2; i++)
    d += `C${[q[i][0] + (q[i + 1][0] - q[i - 1][0]) / 6, q[i][1] + (q[i + 1][1] - q[i - 1][1]) / 6, q[i + 1][0] - (q[i + 2][0] - q[i][0]) / 6, q[i + 1][1] - (q[i + 2][1] - q[i][1]) / 6, ...q[i + 1]].map(n1).join(' ')}`;
  return d + (close ? 'Z' : '');
};
export const poly = (pts: Point[], close = true) => 'M' + pts.map((p) => p.map(n1).join(' ')).join('L') + (close ? 'Z' : '');

/* ---- Marks on the board */
export type Stroke = {
  /** A wash name (lies a little off, like a quick marker fill) or any colour (fills exactly). */
  f?: string;
  /** Line colour, or null for none. */
  s?: string | null;
  /** Line width. 4 is normal, 3.2 to 3.8 for detail. */
  w?: number;
  /** How rough: 0.9 is normal, 0.4 for small parts. */
  r?: number;
  /** Paper behind a closed shape, so that it covers what lies under it. */
  base?: boolean;
  dash?: string;
};
const cache = new Map<string, string>();
/** One marker shape from path data. A closed path (ending in Z) gets paper behind it. */
export function sk(d: string, o: Stroke = {}) {
  const { f, s = INK, w = 4, r = 0.9, base = /z\s*$/i.test(d), dash } = o;
  const key = [d, f, s, w, r, base, dash].join('|');
  const known = cache.get(key);
  if (known !== undefined) return known;
  let out = base ? `<path d="${d}" fill="${BOARD}"/>` : '';
  if (f) out += isWash(f) ? `<path class="b-wash" d="${d}" fill="${color(`w-${f}`)}" transform="translate(5 4)"/>` : `<path d="${d}" fill="${f}"/>`;
  if (s) out += `<path d="${rough(d, r)}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
  if (cache.size > 4000) cache.clear();
  cache.set(key, out);
  return out;
}
export const rc = (x: number, y: number, w: number, h: number, o: Stroke & { rad?: number } = {}) => sk(rr(x, y, w, h, o.rad), o);
export const el = (x: number, y: number, rx: number, ry = rx, o: Stroke = {}) => sk(ov(x, y, rx, ry), o);
/** A plain stroke without wobble, for small things. */
export const st = (d: string, w = 4, c = INK, dash = '') =>
  `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
export const dot = (x: number, y: number, r: number, c = INK) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${r}" fill="${c}"/>`;
export const fill = (d: string, c: string) => `<path d="${d}" fill="${isWash(c) ? color(`w-${c}`) : c}"/>`;
export const g = (x: number, y: number, body: string, k = 1, rot = 0) => `<g transform="${place(x, y, k, rot)}">${body}</g>`;
export const flip = (body: string) => `<g transform="scale(-1 1)">${body}</g>`;
/** Scrambled writing: a line of stars is drawn, so that it is never read out or copied as text. */
const scrambled = /^[* ?]*\*[* ?]*$/;
function stars(line: string, x: number, y: number, size: number, a: string, c: string): string {
  const all = textWidth(line, size), left = x - (a === 'start' ? 0 : a === 'end' ? all : all / 2), r = size * 0.22;
  let marks = '', rest = '';
  for (let i = 0; i < line.length; i++) {
    const at = left + textWidth(line.slice(0, i), size), cx = at + textWidth(line[i], size) / 2, cy = y - size * 0.34;
    if (line[i] === '*') marks += `M${n1(cx)} ${n1(cy - r)}v${n1(2 * r)}M${n1(cx - r * 0.87)} ${n1(cy - r / 2)}l${n1(r * 1.74)} ${n1(r)}M${n1(cx - r * 0.87)} ${n1(cy + r / 2)}l${n1(r * 1.74)} ${n1(-r)}`;
    else if (line[i] !== ' ') rest += tx(line[i], at, y, { size, a: 'start', c });
  }
  return st(marks, n1(size * 0.12), c) + rest;
}
/** Text in the hand font. y is the baseline of the first line. */
export function tx(text: string, x: number, y: number, o: { size?: number; a?: 'start' | 'middle' | 'end'; c?: string; width?: number; cls?: string } = {}) {
  const { size = 26, a = 'middle', c = INK, width, cls } = o, lines = wrap(text, size, width);
  if (scrambled.test(text)) return lines.map((l, i) => stars(l, x, y + i * size * 1.14, size, a, c)).join('');
  return `<text class="${cls || 'b-text'}" font-family="'Shantell Sans', 'Comic Neue', sans-serif" font-weight="700" font-size="${size}" fill="${c}" text-anchor="${a}">${lines.map((l, i) => `<tspan x="${n1(x)}" y="${n1(y + i * size * 1.14)}">${escape(l)}</tspan>`).join('')}</text>`;
}
/** A squiggle that stands for writing. */
export const scribble = (x: number, y: number, w: number, c = INK, sw = 3.2) => {
  let d = `M${n1(x)} ${n1(y)}`;
  const n = Math.max(1, Math.round(w / 14));
  for (let i = 0; i < n; i++) d += `q${n1(w / n / 2)} ${i % 2 ? 6 : -6} ${n1(w / n)} 0`;
  return st(d, sw, c);
};
export const tickMark = (x: number, y: number, k = 1, c = YES) => g(x, y, st('M-10 1L-3 9L12 -10', 6, c), k);
export const crossMark = (x: number, y: number, k = 1, c = NO) => g(x, y, st('M-9 -9L9 9M9 -9L-9 9', 6, c), k);
export { textWidth, wrap };
