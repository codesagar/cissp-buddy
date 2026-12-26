import { BOARD, INK, MUTED, NO, SHADE, YES, crossMark, dot, el, g, ov, rc, scribble, sk, st, textWidth, tickMark, tx, wrap } from '../pen.ts';
import type { Box } from '../pen.ts';
import type { Drawings, Props } from './types.ts';
import { list, text } from './types.ts';
import { face } from './people.ts';

const wash = (p: Props) => text(p.wash) || undefined;
const around = (w: number, h: number): Box => [-w / 2, -h / 2, w / 2, h / 2];

/* ---- Words */
const packetWidth = (p: Props) => text(p.text) ? Math.max(56, textWidth(text(p.text), 26) + 30) : 78;
const bubble = (p: Props) => {
  const lines = wrap(text(p.text), 25, Number(p.width) || 220);
  return { lines, w: Math.max(70, ...lines.map((l) => textWidth(l, 25))) + 34, h: lines.length * 29 + 26 };
};
const checklist = (p: Props) => {
  const rows = list(p.rows), title = text(p.title);
  return { rows, title, w: Math.max(title ? textWidth(title, 26) + 34 : 0, ...rows.map((r) => textWidth(r, 25) + 72)), h: rows.length * 40 + 18 + (title ? 34 : 0) };
};
const written = (p: Props) => {
  const size = 28, lines = wrap(text(p.text), size, Number(p.width) || undefined);
  return { size, lines, w: Math.max(...lines.map((l) => textWidth(l, size))), h: lines.length * size * 1.14 };
};
export const words: Drawings = {
  text: { about: 'Words written straight on the board. Use sparingly: a name, a number, a rule.', props: { text: 'the words', width: 'wraps at this width', wash: 'a marker highlight behind the words' },
    box: (p) => { const { w, h } = written(p); return around(w + 8, h + 4); },
    draw: (p) => { const { size, lines, w, h } = written(p); return (p.wash ? `<rect x="${(-w / 2 - 7).toFixed(1)}" y="${(-h / 2 - 1).toFixed(1)}" width="${(w + 14).toFixed(1)}" height="${(h + 4).toFixed(1)}" rx="5" fill="var(--b-w-${text(p.wash)})"/>` : '') + tx(lines.join('\n'), 0, -h / 2 + size * 0.86, { size }); } },
  packet: { about: 'A small labeled parcel that travels: a request, a message, a payment, an update.', props: { text: 'one to three words', secret: 'true: shows scrambled signs instead of the words (encrypted)' },
    box: (p) => around(p.secret ? 96 : packetWidth(p), 48),
    draw: (p) => { const w = p.secret ? 96 : packetWidth(p); return rc(-w / 2, -24, w, 48, { rad: 12, f: wash(p) }) + (p.secret ? st('M-30 -8v16M-37 -4l14 8M-37 4l14 -8M-6 -8v16M-13 -4l14 8M-13 4l14 -8M18 -8v16M11 -4l14 8M11 4l14 -8', 3.6) : tx(text(p.text), 0, 9, { size: 26 })); } },
  bubble: { about: 'What somebody says or thinks, in at most eight words.', props: { text: 'the words', width: 'wraps at this width, normal is 220', tail: 'left, right, down or none: where the speaker is', thought: 'true: only thought, not said' },
    box: (p) => { const { w, h } = bubble(p); return [-w / 2, -h / 2, w / 2, h / 2 + (text(p.tail, 'down') === 'none' ? 0 : 16)]; },
    draw: (p) => { const { lines, w, h } = bubble(p), tail = text(p.tail, 'down'), x = tail === 'left' ? -w / 2 + 30 : tail === 'right' ? w / 2 - 30 : 0, lean = tail === 'left' ? -14 : tail === 'right' ? 14 : -8;
      return rc(-w / 2, -h / 2, w, h, { rad: 18, w: 3.6, f: wash(p), dash: p.thought ? '3 9' : undefined }) + (tail === 'none' ? '' : p.thought ? dot(x, h / 2 + 8, 5) + dot(x + lean, h / 2 + 18, 3.4) : `<path d="M${x - 9} ${h / 2 - 4}L${x + lean} ${h / 2 + 16}L${x + 11} ${h / 2 - 4}Z" fill="${BOARD}"/>` + st(`M${x - 9} ${h / 2}L${x + lean} ${h / 2 + 16}L${x + 11} ${h / 2}`, 3.6)) + tx(lines.join('\n'), 0, -h / 2 + 34, { size: 25 }); } },
  checklist: { about: 'Rows with a box each. Ticked, crossed or still open. What a gate asks for, what a rule needs, what was found.', props: { rows: 'one to five short rows', done: 'one sign per row: "yes", "no" or "" for open', title: 'a heading' },
    box: (p) => { const { w, h } = checklist(p); return around(w, h); },
    draw: (p) => { const { rows, title, w, h } = checklist(p), done = list(p.done), y0 = -h / 2 + (title ? 34 : 0); return rc(-w / 2, -h / 2, w, h, { rad: 8, f: wash(p) }) + (title ? tx(title, 0, -h / 2 + 32, { size: 26 }) : '')
      + rows.map((r, i) => rc(-w / 2 + 15, y0 + 16 + i * 40, 26, 26, { rad: 3, w: 3.4, r: 0.5 }) + tx(r, -w / 2 + 54, y0 + 38 + i * 40, { size: 25, a: 'start' }) + (done[i] === 'yes' ? tickMark(-w / 2 + 29, y0 + 27 + i * 40) : done[i] === 'no' ? crossMark(-w / 2 + 28, y0 + 29 + i * 40) : '')).join(''); } },
};

/* ---- Marks */
export const marks: Drawings = {
  yes: { about: 'Checked, allowed, correct. The only thing on the board that is always green.', box: [-24, -24, 24, 24], draw: () => sk(ov(0, 0, 21), { s: YES, r: 0.6, f: 'var(--b-w-green)' }) + tickMark(0, 0) },
  no: { about: 'Refused, stopped, wrong.', box: [-24, -24, 24, 24], draw: () => sk(ov(0, 0, 21), { s: NO, r: 0.6 }) + crossMark(0, 0) },
  ask: { about: 'Not decided or not known yet.', box: [-26, -26, 26, 26], draw: () => el(0, 0, 24, 24, { r: 0.6 }) + tx('?', 0, 11, { size: 33 }) },
  strike: { about: 'A big cross over something that is canceled or no longer counts. Put it at the same place as the thing.', props: { w: 'width, normal is 80', h: 'height, normal is 80. 40 or less: one line through words' }, box: (p) => around(Number(p.w) || 80, Number(p.h) || 80), draw: (p) => { const w = Number(p.w) || 80, h = Number(p.h) || 80; if (h <= 40) return sk(`M${-w / 2} 3L${w / 2} -3`, { s: NO, w: 6, base: false, r: 0.7 }); return sk(`M${-w / 2} ${-h / 2}L${w / 2} ${h / 2}`, { s: NO, w: 6.5, base: false, r: 0.7 }) + sk(`M${w / 2} ${-h / 2}L${-w / 2} ${h / 2}`, { s: NO, w: 6.5, base: false, r: 0.7 }); } },
  bump: { about: 'Three short lines where something hit and was stopped.', props: { flip: 'true: opens to the right' }, box: [-20, -26, 20, 26], draw: (p) => { const s = p.flip ? 1 : -1; return st(`M${-8 * s} 0h${18 * s}M${-6 * s} -14l${15 * s} -9M${-6 * s} 14l${15 * s} 9`, 4.5, MUTED); } },
  zap: { about: 'Lightning: something breaks, a shock, a power problem.', box: [-24, -38, 24, 38], draw: (p) => sk('M8 -36L-20 6L-2 6L-8 36L20 -8L2 -8Z', { f: wash(p) || 'gold', r: 0.5 }) },
  warn: { about: 'A warning triangle.', box: [-36, -34, 36, 32], draw: (p) => sk('M0 -30L33 28L-33 28Z', { f: wash(p) || 'gold', r: 0.7 }) + st('M0 -12V8', 5.5) + dot(0, 18, 3.6) },
  number: { about: 'A number or letter in a circle, to count steps or name options.', props: { text: 'the number' }, box: [-24, -24, 24, 24], draw: (p) => el(0, 0, 22, 22, { r: 0.6, f: wash(p) }) + tx(text(p.text, '1'), 0, 9, { size: 26 }) },
  arrows: { about: 'Round arrows: it goes on again and again.', props: {}, box: [-46, -46, 46, 46], draw: () => st('M-38 -8A39 39 0 0 1 30 -25M38 8A39 39 0 0 1 -30 25', 5) + st('M14 -30L31 -24L34 -42M-14 30L-31 24L-34 42', 5) },
  sparkle: { about: 'New or clean.', box: [-26, -26, 26, 26], draw: () => sk('M0 -24Q3 -3 24 0Q3 3 0 24Q-3 3 -24 0Q-3 -3 0 -24Z', { w: 3.4, r: 0.4, f: 'gold' }) },
};

/* ---- Papers */
const page = (w: number, h: number, f?: string) => sk(`M${-w / 2} ${-h / 2}H${w / 2 - 22}L${w / 2} ${-h / 2 + 22}V${h / 2}H${-w / 2}Z`, { f, r: 0.8 }) + sk(`M${w / 2 - 22} ${-h / 2}V${-h / 2 + 22}H${w / 2}`, { w: 3.4, base: false, r: 0.4 });
const inside: Record<string, (p: Props) => string> = {
  lines: () => [-6, 16, 38].map((y) => scribble(-34, y, y === 38 ? 40 : 66)).join(''),
  steps: () => [-6, 18, 42].map((y, i) => tx(String(i + 1), -34, y + 7, { size: 20 }) + scribble(-20, y, 50)).join(''),
  goal: () => st('M-22 44V-18', 4) + sk('M-22 -18L22 -6L-22 8Z', { f: 'plum', w: 3.6, r: 0.4 }) + scribble(-4, 42, 34),
  ruler: () => rc(-38, 2, 76, 24, { rad: 3, w: 3.6 }) + st('M-28 2v9M-16 2v9M-4 2v13M8 2v9M20 2v9', 3) + sk('M22 -12H34L28 -2Z', { f: INK, w: 2, r: 0.2 }),
  tip: () => sk('M-9 26C-9 16 -22 10 -22 -4C-22 -18 -11 -26 0 -26C11 -26 22 -18 22 -4C22 10 9 16 9 26Z', { f: 'gold', w: 3.6, r: 0.4 }) + st('M-8 33H8M-5 40H5', 3.4),
  sign: () => scribble(-34, -8, 66) + scribble(-34, 10, 50) + st('M-34 42c8 -22 14 -14 10 0c8 -16 14 -10 12 0c8 -8 14 -6 30 -2', 3.4),
  chart: () => st('M-34 -16V40H36', 3.8) + st('M-30 28L-12 14L4 22L30 -8', 4.4, 'var(--b-l-blue)'),
  law: () => tx('§', 0, 32, { size: 58 }),
  money: () => tx('$', 0, 32, { size: 54 }),
  code: () => st('M-14 -6L-32 12L-14 30M14 -6L32 12L14 30M6 -12L-6 36', 4),
  photo: () => rc(-30, -14, 60, 50, { rad: 3, w: 3.4 }) + el(0, 4, 9, 9, { w: 3.2, r: 0.3 }) + st('M-16 34C-14 18 14 18 16 34', 3.2),
  bug: () => el(0, 14, 14, 18, { w: 3.6, r: 0.4, f: 'clay' }) + st('M0 -4V32M-14 6L-26 -2M14 6L26 -2M-14 16H-28M14 16H28M-13 26L-25 34M13 26L25 34', 3.2),
  cipher: () => [-4, 18, 40].map((y) => tx('* * * *', 0, y + 9, { size: 26 })).join(''),
  form: () => [-10, 14, 38].map((y) => rc(-34, y - 8, 68, 17, { rad: 2, w: 3, r: 0.4 })).join(''),
  empty: () => '',
};
const stamped = (t: string) => { const c = /refus|reject|expired|void/i.test(t) ? NO : YES, k = Math.min(23, 82 / textWidth(t, 1)), w = textWidth(t, k) + 14; return g(2, 22, `<rect x="${-w / 2}" y="-17" width="${w}" height="34" fill="${BOARD}"/>` + sk(`M${-w / 2} -17H${w / 2}V17H${-w / 2}Z`, { s: c, w: 4, r: 0.5 }) + tx(t, 0, k * 0.34, { size: k, c }), 1, -12); };
export const papers: Drawings = {
  paper: { about: 'A sheet with a folded corner: policy, report, contract, form, letter. Its title is written on it.', props: { title: 'at most 11 letters, longer ones go in the label', shows: 'what is on it: ' + Object.keys(inside).join(', '), stamp: 'a word stamped across it: approved, refused, signed' }, box: [-52, -66, 56, 66],
    draw: (p) => { const t = text(p.title), body = inside[text(p.shows, 'lines')] || inside.lines; return page(102, 130, wash(p)) + (t ? tx(t, -42, textWidth(t, 23) > 58 ? -27 : -34, { size: Math.min(23, (74 / textWidth(t, 1))), a: 'start' }) : '') + g(0, t ? 0 : -14, body(p)) + (p.stamp ? stamped(text(p.stamp)) : ''); } },
  tag: { about: 'A label tied to a thing: an exception, a classification, an owner.', props: { text: 'one or two words', lines: 'more short rows below' }, box: (p) => { const L = list(p.lines), w = Math.max(96, textWidth(text(p.text), 25) + 58, ...L.map((l) => textWidth(l, 21) + 58)), h = 48 + L.length * 30; return around(w, h); },
    draw: (p) => { const L = list(p.lines), w = Math.max(96, textWidth(text(p.text), 25) + 58, ...L.map((l) => textWidth(l, 21) + 58)), h = 48 + L.length * 30, x = -w / 2, y = -h / 2; return sk(`M${x + 24} ${y}H${-x}V${-y}H${x + 24}L${x} ${-y - 18}V${y + 18}Z`, { f: wash(p) || 'clay', r: 0.7 }) + el(x + 17, 0, 5, 5, { w: 3, r: 0.2 }) + tx(text(p.text), x + 34, y + 33, { size: 25, a: 'start' }) + L.map((l, i) => tx(l, x + 34, y + 62 + i * 29, { size: 21, a: 'start' })).join(''); } },
  records: { about: 'A clipboard with rows: a record, a log, a register.', props: { title: 'at most 9 letters' }, box: [-54, -80, 58, 76], draw: (p) => rc(-50, -68, 100, 140, { rad: 6, f: wash(p) || 'olive' }) + rc(-18, -78, 36, 18, { rad: 4, w: 3.6 }) + (p.title ? tx(text(p.title), 0, -32, { size: Math.min(22, 82 / textWidth(text(p.title), 1)) }) : '') + (p.title ? [-10, 18, 46] : [-36, -4, 28]).map((y) => dot(-32, y, 4.6) + scribble(-18, y, 52)).join('') },
  certificate: { about: 'A digital certificate: a card with a name and the seal of whoever issued it.', props: { text: 'the name on it', seal: 'false: nobody has signed it yet' }, box: [-68, -46, 74, 60], draw: (p) => rc(-66, -44, 132, 86, { rad: 6, f: wash(p) || 'blue' }) + (p.text ? tx(text(p.text), -52, -8, { size: Math.min(26, 104 / textWidth(text(p.text), 1)), a: 'start' }) : st('M-50 -18H20', 4)) + scribble(-50, 18, 50) + (p.seal === false ? el(38, 18, 15, 15, { w: 3, r: 0.3, dash: '5 6' }) : sk('M30 24L25 56L38 47L50 56L45 24Z', { w: 3.4, r: 0.3 }) + el(38, 20, 16, 16, { w: 3.6, r: 0.4 }) + st('M31 20l5 6l10 -11', 3.6)) },
  badge: { about: 'An ID card with a face, or with a gear for a program.', props: { who: 'a name from the cast', gear: 'true: the login of a program' }, box: [-42, -30, 46, 32], draw: (p) => rc(-40, -28, 80, 56, { rad: 6, f: wash(p) || 'plum' }) + (p.gear ? g(-17, 1, sk('M-3 -16H3L4 -11L9 -13L13 -9L11 -4L16 -3V3L11 4L13 9L9 13L4 11L3 16H-3L-4 11L-9 13L-13 9L-11 4L-16 3V-3L-11 -4L-13 -9L-9 -13L-4 -11Z', { w: 3.2, r: 0.2 }) + el(0, 0, 4, 4, { w: 3, r: 0.2 })) : g(-17, 3, face({ who: p.who }), 0.4)) + st('M8 -8h22M8 6h15', 3.6) },
  envelope: { about: 'An email or a letter.', props: { hook: 'true: hangs on a fish hook (phishing)' }, box: (p) => [-50, p.hook ? -96 : -36, 54, 38], draw: (p) => (p.hook ? st('M0 -94V-30C0 -6 -30 -8 -26 -26', 4.4) : '') + rc(-48, -34, 96, 66, { rad: 5, f: wash(p) }) + st('M-45 -30L0 6L45 -30', 3.8) + (p.hook ? st('M0 -58V-30C0 -6 -28 -6 -26 -24l-7 7M-26 -24l7 8', 4.4, NO) : '') },
  folder: { about: 'A folder with files.', props: { text: 'a name on it' }, box: [-56, -42, 60, 44], draw: (p) => sk('M-54 40V-36Q-54 -40 -50 -40H-20L-10 -28H50Q54 -28 54 -24V40Z', { f: wash(p) || 'gold', r: 0.7 }) + (p.text ? tx(text(p.text), 0, 16, { size: Math.min(24, 92 / textWidth(text(p.text), 1)) }) : '') },
};

/* ---- Locks, keys, shields */
export const locks: Drawings = {
  lock: { about: 'A padlock. Closed: locked or encrypted. Open: anybody can get in.', props: { open: 'true: open', shape: 'round, square or star: the keyhole, so that a key can visibly fit or not' }, box: (p) => [-32, p.open ? -58 : -48, p.open ? 44 : 34, 38], draw: (p) => (p.open ? st('M14 -8V-32C14 -56 46 -54 42 -32V-26', 6) : st('M-19 -8V-24C-19 -50 19 -50 19 -24V-8', 6)) + rc(-30, -10, 60, 46, { rad: 7, f: wash(p) || 'violet' }) + hole(text(p.shape, 'round')) },
  key: { about: 'A key. The same shape as its lock.', props: { shape: 'round, square or star' }, box: [-50, -24, 50, 24], draw: (p) => { const f = wash(p) || 'violet', s = text(p.shape, 'round'); return (s === 'square' ? rc(-48, -20, 40, 40, { rad: 3, f }) : s === 'star' ? g(-28, 0, star(23, f)) : el(-28, 0, 20, 20, { f })) + el(-30, 0, 6, 6, { w: 3.4, r: 0.3 }) + sk(s === 'square' ? 'M-8 0H46M24 0V16M34 0V16M46 0V16' : s === 'star' ? 'M-8 0H46M22 0V10M46 0V18' : 'M-8 0H46M30 0V14M46 0V14', { w: 6, base: false, r: 0.4 }); } },
  shield: { about: 'Protection, a safeguard, a security team or product.', props: { mark: 'yes, no, lock or empty' }, box: [-40, -46, 44, 50], draw: (p) => sk('M0 -44C12 -34 26 -31 38 -31C40 6 28 32 0 46C-28 32 -40 6 -38 -31C-26 -31 -12 -34 0 -44Z', { f: wash(p) || 'blue', r: 0.6 }) + (p.mark === 'yes' ? tickMark(0, 0, 1.4) : p.mark === 'no' ? crossMark(0, 0, 1.4) : p.mark === 'lock' ? rc(-13, -4, 26, 21, { rad: 3, w: 3.4 }) + st('M-8 -4V-11C-8 -23 8 -23 8 -11V-4', 3.6) : '') },
  password: { about: 'A password field with dots.', props: { n: 'number of dots, normal is 6', text: 'shows readable words instead' }, box: (p) => around(p.text ? textWidth(text(p.text), 26) + 34 : (Number(p.n) || 6) * 19 + 22, 44), draw: (p) => { const n = Number(p.n) || 6, w = p.text ? textWidth(text(p.text), 26) + 34 : n * 19 + 22; return rc(-w / 2, -22, w, 44, { rad: 7, f: wash(p) }) + (p.text ? tx(text(p.text), 0, 9, { size: 26 }) : Array.from({ length: n }, (_, i) => dot(-w / 2 + 20.5 + i * 19, 0, 6.4)).join('')); } },
  code: { about: 'A one-time code on a phone or token.', props: { text: 'the code' }, box: [-28, -48, 32, 50], draw: (p) => rc(-26, -46, 52, 92, { rad: 9, f: wash(p) || 'plum' }) + rc(-19, -34, 38, 60, { rad: 3, w: 3 }) + tx(text(p.text, '491'), 0, 4, { size: 19 }) + st('M-6 36h12', 3.2) },
  finger: { about: 'A fingerprint.', box: [-28, -36, 30, 38], draw: (p) => el(0, 0, 26, 34, { f: wash(p) || 'plum', r: 0.4 }) + st('M-14 18C-18 -2 -12 -20 0 -20C13 -20 18 -4 14 18M-6 22C-10 2 -6 -9 0 -9C7 -9 9 4 6 23M0 2V20', 3) },
  seal: { about: 'A stamp: an issuer or an approver vouches for this.', box: [-44, -50, 48, 44], draw: (p) => sk('M-14 14C-10 -6 -20 -14 -20 -28C-20 -42 -10 -48 0 -48C10 -48 20 -42 20 -28C20 -14 10 -6 14 14Z', { f: wash(p), r: 0.5 }) + rc(-40, 12, 80, 28, { rad: 5, f: wash(p) || 'teal' }) },
};
function star(r: number, f?: string) {
  const pts = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * 2 * Math.PI - Math.PI / 2, q = i % 2 ? r * 0.55 : r * 1.15; return [Math.cos(a) * q, Math.sin(a) * q].map((n) => n.toFixed(1)).join(' '); });
  return sk(`M${pts.join('L')}Z`, { f, r: 0.4 });
}
function hole(shape: string) {
  return shape === 'square' ? `<rect x="-8" y="4" width="16" height="16" fill="${INK}"/>` : shape === 'star' ? `<g transform="translate(0 12)">${star(10, INK)}</g>` : dot(0, 9, 7) + st('M0 10V22', 5.5);
}

/* ---- Doors, gates, walls */
const stripes = (w: number, h: number) => { let d = ''; for (let x = 14; x < w - 8; x += 24) d += `M${x} ${h - 3}l8 ${6 - h}`; return d; };
const bar = (w: number, h = 20) => rc(-w / 2, -h / 2, w, h, { rad: 5 }) + g(-w / 2, -h / 2, st(stripes(w, h), 5));
export const gates: Drawings = {
  door: { about: 'A door in its frame: a way into a place.', props: { open: 'true: open', barred: 'true: a striped bar across it', sign: 'a short word on it', icon: 'lab, server, person or fire' }, stand: true, box: (p) => (p.open ? [-92, -194, 62, 18] : [p.barred ? -78 : -62, -194, p.barred ? 78 : 62, 2]),
    draw: (p) => { const sign = p.sign ? tx(text(p.sign), 0, -128, { size: Math.min(24, 78 / textWidth(text(p.sign), 1)) }) : p.icon === 'lab' ? g(0, -136, sk('M-8 -26V-6L-24 20Q-26 28 -16 28H16Q26 28 24 20L8 -6V-26Z', { r: 0.5, w: 3.6 }) + st('M-13 -27H13M-15 12H15', 3.6)) : p.icon === 'server' ? g(0, -136, rc(-22, -26, 44, 52, { rad: 4, w: 3.6 }) + st('M-12 -12H12M-12 2H12', 3.4) + dot(-9, 15, 3)) : p.icon === 'person' ? g(0, -128, el(0, -14, 9, 9, { w: 3.4, r: 0.3 }) + st('M-16 18C-14 -2 14 -2 16 18', 3.6)) : p.icon === 'fire' ? g(0, -132, sk('M0 -26C6 -10 20 -4 18 12C16 24 -16 24 -18 12C-20 0 -6 -4 0 -26Z', { f: 'clay', w: 3.4, r: 0.4 })) : '';
      return sk('M-58 0V-190H58V0', { base: false, w: 4.6 }) + (p.open ? `<path d="M-46 0V-178H46V0Z" fill="var(--b-tint)"/>` + sk('M46 0V-178H-46', { base: false }) + sk('M-46 -178V0L-88 16V-164Z', { f: wash(p) }) + el(-78, -76, 4.5, 6, { w: 3, r: 0.3 }) : rc(-46, -178, 92, 176, { rad: 3, f: wash(p) }) + sign + el(31, -74, 6, 6, { w: 3.6, r: 0.3 }) + (p.barred ? g(0, -84, bar(148)) : '')); } },
  gate: { about: 'A barrier across a road or a cable: a checkpoint. The bar is down or up.', props: { open: 'true: the bar is up' }, stand: true, box: [-74, -146, 78, 2], draw: (p) => rc(-70, -84, 34, 82, { rad: 5, f: wash(p) || 'clay' }) + (p.open ? g(-53, -76, g(34, 0, bar(84, 18)), 1, -58) : g(10, -62, bar(124, 20))) + el(-53, -72, 6, 6, { w: 3.4, r: 0.3 }) },
  bar: { about: 'Only the striped bar, to lay across anything that is closed.', props: { w: 'length, normal is 150' }, box: (p) => around(Number(p.w) || 150, 22), draw: (p) => bar(Number(p.w) || 150) },
  firewall: { about: 'A brick wall: a firewall that lets through only what a rule allows.', props: { gap: 'true: an open hole in the middle', flame: 'true: a small flame on top' }, stand: true, box: (p) => [-42, p.flame ? -188 : -152, 46, 4], draw: (p) => (p.flame ? g(0, -156, sk('M0 -30C8 -12 24 -8 20 8H-20C-24 -4 -14 -10 -12 -18C-8 -14 -6 -12 -5 -8C0 -14 2 -20 0 -30Z', { f: 'gold', w: 3.4, r: 0.4 })) : '') + rc(-40, -150, 80, 150, { rad: 2, f: wash(p) || 'clay' }) + st('M-40 -120H40M-40 -90H40M-40 -60H40M-40 -30H40M0 -150V-120M-20 -120V-90M20 -120V-90M0 -90V-60M-20 -60V-30M20 -60V-30M0 -30V0', 3.2) + (p.gap ? `<rect x="-46" y="-93" width="96" height="36" fill="${BOARD}"/>` + st('M-40 -93H40M-40 -57H40', 4) : '') },
  wall: { about: 'A plain thick wall between two zones.', props: { h: 'height, normal is 200' }, stand: true, box: (p) => [-12, -(Number(p.h) || 200), 16, 2], draw: (p) => { const h = Number(p.h) || 200; return rc(-10, -h, 20, h, { rad: 2, f: wash(p) }) + st(Array.from({ length: Math.floor(h / 24) }, (_, i) => `M-7 ${-12 - i * 24}l14 -10`).join(''), 3, MUTED); } },
  fence: { about: 'A fence around a site.', props: { w: 'width, normal is 220' }, stand: true, box: (p) => [-(Number(p.w) || 220) / 2, -86, (Number(p.w) || 220) / 2, 2], draw: (p) => { const w = Number(p.w) || 220, n = Math.round(w / 28); return st(`M${-w / 2} -58H${w / 2}M${-w / 2} -24H${w / 2}`, 4) + Array.from({ length: n + 1 }, (_, i) => sk(`M${(-w / 2 + (i * w) / n - 6).toFixed(1)} 0V-72L${(-w / 2 + (i * w) / n).toFixed(1)} -84L${(-w / 2 + (i * w) / n + 6).toFixed(1)} -72V0Z`, { w: 3.4, r: 0.4 })).join(''); } },
};
export { bar, page, wash, around, star };
export const frame = SHADE;
