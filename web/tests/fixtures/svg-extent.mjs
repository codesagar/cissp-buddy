/** How far a piece of SVG from lib/board reaches, without a browser: sample points of its paths, circles, boxes and words. */
import { segments, textWidth } from '../../lib/board/pen.ts';

const numbers = (text) => (text?.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) || []).map(Number);
const times = ([a, b, c, d, e, f], [g, h, i, j, k, l]) => [
  a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f,
];
function matrix(transform = '') {
  let m = [1, 0, 0, 1, 0, 0];
  for (const [, name, inner] of transform.matchAll(/(translate|rotate|scale)\(([^)]*)\)/g)) {
    const [x = 0, y] = numbers(inner), a = (x * Math.PI) / 180;
    if (name === 'translate') m = times(m, [1, 0, 0, 1, x, y || 0]);
    if (name === 'scale') m = times(m, [x, 0, 0, y ?? x, 0, 0]);
    if (name === 'rotate') m = times(m, [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]);
  }
  return m;
}
/** Points along a path. The arcs of the few round arrows are taken from end to end. */
function* along(d) {
  if (/a/i.test(d)) {
    let x = 0, y = 0;
    for (const [, letter, rest] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
      const v = numbers(rest), relative = letter === letter.toLowerCase();
      const size = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7 }[letter.toLowerCase()];
      for (let i = 0; size && i < v.length; i += size) {
        const [end, last] = letter.toLowerCase() === 'h' ? [v[i], relative ? 0 : y] : letter.toLowerCase() === 'v' ? [relative ? 0 : x, v[i]] : v.slice(i + size - 2, i + size);
        [x, y] = relative ? [x + end, y + last] : [end, last];
        yield [x, y];
      }
    }
    return;
  }
  let [x, y] = [0, 0];
  for (const { op, to } of segments(d)) {
    if (op === 'C')
      for (let n = 1; n <= 8; n++) {
        const t = n / 8, u = 1 - t, mix = (p, i) => u ** 3 * p + 3 * u * u * t * to[i] + 3 * u * t * t * to[i + 2] + t ** 3 * to[i + 4];
        yield [mix(x, 0), mix(y, 1)];
      }
    else yield to;
    [x, y] = to.slice(-2);
  }
}
const attributes = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name, value]) => [name, value]));

/** The words of a drawing and the box each line of them takes, and the box around everything that is drawn. */
export function extent(markup) {
  const box = [Infinity, Infinity, -Infinity, -Infinity], lines = [], stack = [[1, 0, 0, 1, 0, 0]];
  const reach = (m, x, y, more = 0) => {
    const [px, py] = [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]], r = more * Math.hypot(m[0], m[1]);
    box[0] = Math.min(box[0], px - r);
    box[1] = Math.min(box[1], py - r);
    box[2] = Math.max(box[2], px + r);
    box[3] = Math.max(box[3], py + r);
    return [px, py];
  };
  let text = null;
  for (const [, close, name, rest, empty, words] of markup.matchAll(/<(\/?)([a-z]+)([^>]*?)(\/?)>([^<]*)/g)) {
    if (close) {
      if (name === 'g' || name === 'text') stack.pop();
      continue;
    }
    const a = attributes(rest), m = times(stack.at(-1), matrix(a.transform)), half = a.stroke && a.stroke !== 'none' ? Number(a['stroke-width'] || 1) / 2 : 0;
    if (!empty && (name === 'g' || name === 'text')) stack.push(m);
    if (name === 'path') for (const [x, y] of along(a.d)) reach(m, x, y, half);
    if (name === 'circle') reach(m, +a.cx, +a.cy, +a.r + half);
    if (name === 'rect') for (const x of [0, +a.width]) for (const y of [0, +a.height]) reach(m, +(a.x || 0) + x, +(a.y || 0) + y, half);
    if (name === 'text') text = a;
    if (name === 'tspan') {
      const said = words.replace(/&lt;/g, '<').replace(/&amp;/g, '&'), size = +text['font-size'], w = textWidth(said, size);
      const x = +a.x - (text['text-anchor'] === 'middle' ? w / 2 : text['text-anchor'] === 'end' ? w : 0);
      const [p, q] = [reach(m, x, +a.y - size * 0.72), reach(m, x + w, +a.y + size * 0.06)];
      lines.push({ text: said, size: size * Math.hypot(m[0], m[1]), box: [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])] });
    }
  }
  return { box, lines };
}
