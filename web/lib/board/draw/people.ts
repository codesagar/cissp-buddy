import { BOARD, GREY, HAIR, INK, SHADE, YES, dot, el, flip, flow, g, ov, rc, sk, st, tx } from '../pen.ts';
import type { Drawings, Props } from './types.ts';
import { text } from './types.ts';

/* Head, shoulders, one feature. Feet on 0,0, about 190 tall. */
type Head = { back?: () => string; front?: (mood: string) => string; small?: boolean; glasses?: boolean };
const hair = (d: string, w = 3.6, r = 0.6) => sk(d, { f: HAIR, w, r });
const heads: Record<string, Head> = {
  curls: { front: () => hair(flow([[-35, -2], [-42, -15], [-35, -29], [-22, -39], [-6, -45], [11, -44], [27, -37], [38, -24], [39, -8], [31, -3], [26, -15], [13, -21], [-1, -18], [-15, -22], [-27, -14]], true)) },
  bun: { back: () => el(-4, -47, 15, 13, { f: HAIR, w: 3.6, r: 0.6 }), front: () => hair('M-33 0C-40 -28 -18 -42 2 -40C28 -40 40 -20 33 0C28 -14 18 -20 6 -22C-8 -20 -22 -18 -33 0Z') },
  bob: { back: () => hair('M-38 30C-48 -12 -34 -44 0 -43C36 -44 46 -12 38 30L20 34L-20 34Z'), front: () => hair('M-32 4C-36 -28 -16 -40 2 -39C26 -40 36 -24 32 4C28 -10 20 -20 8 -24C-4 -14 -20 -10 -32 4Z', 3, 0.5) },
  grey: { front: () => sk('M-33 4C-42 -28 -18 -44 4 -41C30 -40 40 -18 33 4C30 -8 26 -18 18 -22C2 -16 -14 -16 -24 -22C-30 -14 -30 -6 -33 4Z', { f: SHADE, w: 3.6, r: 0.6 }) },
  beard: { front: (m) => sk('M-33 2C-32 26 -14 38 0 37C16 38 32 26 33 2C26 12 14 8 2 8C-10 8 -24 12 -33 2Z', { f: HAIR, w: 3.4, r: 0.6 }) + st(m === 'worry' || m === 'shock' ? 'M-6 22q7 -7 14 0' : 'M-6 18q7 6 14 0', 3.4, BOARD) },
  scarf: { small: true, back: () => sk('M-40 40C-50 -10 -40 -46 0 -46C42 -46 50 -10 40 40C20 52 -20 52 -40 40Z', { f: SHADE, r: 0.7 }) },
  long: { back: () => hair('M-34 -4C-44 -34 -18 -46 2 -44C32 -44 42 -22 38 0C36 30 44 46 48 58L22 56L-24 56L-48 58C-42 40 -36 24 -34 -4Z'), front: () => hair('M-32 2C-36 -28 -16 -40 2 -39C26 -40 36 -24 32 2C22 -8 10 -18 2 -26C-6 -16 -20 -6 -32 2Z', 3, 0.5) },
  short: { front: () => hair('M-33 -2C-38 -30 -16 -43 4 -41C28 -41 38 -22 33 -2C31 -10 29 -17 24 -21C8 -25 -10 -25 -25 -21C-30 -16 -32 -10 -33 -2Z') },
  tail: { back: () => hair('M20 -34C44 -46 58 -26 50 -4C46 10 52 18 46 26C34 18 30 -4 22 -16Z'), front: () => hair('M-33 0C-38 -28 -18 -42 2 -40C28 -40 38 -20 33 -2C22 -20 2 -26 -12 -24C-24 -20 -30 -10 -33 0Z') },
  turban: { front: () => sk('M-37 -6C-48 -34 -22 -52 2 -51C30 -52 46 -32 36 -6C20 -20 -18 -20 -37 -6Z', { f: 'gold', r: 0.6 }) + st('M-30 -16C-12 -40 12 -42 32 -40M-22 -40C-4 -26 18 -20 34 -14', 3.2) },
};
/** The cast. A name always has the same face, in every lesson. */
export const cast: Record<string, { head: string; glasses?: boolean }> = {
  Sam: { head: 'curls' }, Alex: { head: 'bun', glasses: true }, Dana: { head: 'long' }, Omar: { head: 'beard' }, Mina: { head: 'scarf' },
  Ruth: { head: 'grey' }, Lee: { head: 'short' }, Priya: { head: 'tail' }, Jo: { head: 'bob' }, Dev: { head: 'turban' }, Max: { head: 'short', glasses: true }, Kai: { head: 'curls', glasses: true },
};
const mouths: Record<string, string> = { calm: 'M-7 14q8 5 16 0', happy: 'M-10 11q11 13 22 0', worry: 'M-8 18q9 -8 18 0', flat: 'M-7 15h16', proud: 'M-9 12q12 11 21 -2', shock: 'M-3 18a5 6 0 1 0 .1 0' };
export function face(p: Props = {}) {
  const who = cast[text(p.who)], H = heads[who?.head || text(p.head, 'short')] || heads.short, mood = text(p.mood, 'calm'), look = 4, r = H.small ? 28 : 33;
  const mouth = mood === 'shock' ? sk(ov(3, 17, 5, 7), { w: 3.2, r: 0.2 }) : st(mouths[mood] || mouths.calm, 3.6);
  return (H.back?.() || '') + sk(ov(0, 0, r, r + 1), { r: 0.7 }) + dot(-9 + look, -1, 3.9) + dot(13 + look, -1, 3.9)
    + (mood === 'worry' ? st(`M${-16 + look} -10l10 -5M${20 + look} -10l-10 -5`, 3) : mood === 'proud' ? st(`M${-15 + look} -11l11 1M${8 + look} -11l11 -3`, 3) : mood === 'shock' ? st(`M${-14 + look} -14l9 -2M${9 + look} -16l9 2`, 3) : '')
    + (H === heads.beard ? '' : `<g transform="translate(${look - 1} 0)">${mouth}</g>`)
    + (who?.glasses || p.glasses ? el(-9 + look, -1, 10, 9, { base: false, w: 3, r: 0.3 }) + el(14 + look, -1, 10, 9, { base: false, w: 3, r: 0.3 }) : '') + (H.front?.(mood) || '');
}
/* Somebody unknown: a dark hood and a mask without a face. Nobody of the cast looks like this. */
const unknownHead = () => sk('M-40 36C-46 4 -40 -22 -22 -34C-14 -42 -4 -46 4 -56C10 -44 22 -38 28 -28C42 -12 44 12 38 36Z', { f: HAIR, r: 0.7 }) + sk(ov(0, 4, 24, 25), { r: 0.5 }) + tx('?', 1, 18, { size: 38 });
type P2 = [number, number];
const arm = (side: number, [x, y]: P2) => {
  const sx = 30 * side, sy = -92;
  return sk(`M${sx} ${sy}Q${((sx + x) / 2 + 9 * side).toFixed(1)} ${((sy + y) / 2 + 9).toFixed(1)} ${x} ${y}`, { r: 0.5, base: false });
};
const hand = ([x, y]: P2, f = BOARD) => `<circle cx="${x}" cy="${y}" r="7" fill="${f}" stroke="${INK}" stroke-width="3.6"/>`;
const legs = { still: 'M-13 -42L-14 -2L1 -2M13 -42L13 -2L28 -2', walk: 'M-11 -42L-25 -5L-12 -1M11 -42L27 -4L40 -8', sit: 'M-12 -44L22 -42L22 -2L36 -2M8 -44L40 -42L40 -2L54 -2' };
const laptop = (screen: string, mirrored: boolean) => rc(-33, -46, 66, 44, { rad: 5, w: 3.8 }) + sk('M-42 6L-33 -2L33 -2L42 6Z', { w: 3.8, r: 0.4 }) + (screen === 'ok' ? st(mirrored ? 'M11 -25l-8 9l-16 -18' : 'M-11 -25l8 9l16 -18', 5, YES) : screen === 'no' ? st('M-10 -34l20 20M10 -34l-20 20', 5, 'var(--b-no)') : '');
/* What somebody holds: [left hand, right hand, drawing under the hands] */
const holds: Record<string, (p: Props) => [P2, P2, string]> = {
  laptop: (p) => [[-10, -60], [58, -62], g(24, -62, laptop(text(p.screen), !!p.flip))],
  paper: () => [[-47, -58], [44, -78], g(56, -96, rc(-22, -28, 44, 56, { rad: 3, w: 3.6 }) + st('M-12 -14h24M-12 -2h24M-12 10h14', 3.2))],
  phone: () => [[-47, -58], [46, -86], g(50, -100, rc(-11, -19, 22, 38, { rad: 5, w: 3.6 }) + st('M-3 11h6', 3))],
  call: () => [[-47, -58], [40, -140], g(38, -148, rc(-7, -17, 14, 34, { rad: 5, w: 3.4 }), 1, 12)],
  toolbox: () => [[-36, -40], [47, -58], g(-36, -36, rc(-22, 2, 44, 28, { rad: 5, w: 3.6 }) + st('M-9 0V-5Q-9 -8 -6 -8H6Q9 -8 9 -5V0M-22 14H22', 3.2))],
  box: () => [[-6, -66], [62, -66], g(30, -76, rc(-34, -26, 68, 50, { rad: 3 }) + st('M0 -25V-8M-34 -8H34', 3.2))],
  key: () => [[-47, -58], [48, -84], g(62, -84, el(0, 0, 10, 10, { w: 3.6, r: 0.4 }) + st('M10 0H38M28 0V9M37 0V11', 4))],
  pen: () => [[-47, -58], [50, -82], st('M46 -78L70 -108', 7) + st('M42 -73L46 -78', 3.4)],
  flag: () => [[-47, -58], [46, -90], st('M46 -78V-168', 4.4) + sk('M46 -168L92 -154L46 -138Z', { f: 'plum' })],
  usb: () => [[-47, -58], [48, -78], g(58, -82, rc(-10, -9, 24, 18, { rad: 3, w: 3.4 }) + rc(14, -5, 10, 10, { rad: 1, w: 3 }))],
  cup: () => [[-47, -58], [44, -74], g(52, -80, sk('M-9 -12L-6 12H7L10 -12Z', { w: 3.4, r: 0.3 }))],
  money: (p) => [[-47, -58], [46, -76], g(58, -78, rc(-24, -14, 48, 28, { rad: 3, w: 3.6, f: 'gold' }) + (p.flip ? flip(tx('$', 0, 8, { size: 22 })) : tx('$', 0, 8, { size: 22 })))],
  tray: () => [[-14, -70], [70, -70], g(30, -76, rc(-40, 0, 80, 8, { rad: 3, w: 3.4 }))],
};
const poses: Record<string, [P2, P2]> = {
  still: [[-47, -58], [47, -58]], point: [[-47, -58], [70, -98]], up: [[-47, -58], [52, -142]], cheer: [[-52, -142], [52, -142]], shrug: [[-58, -96], [58, -96]], reach: [[-20, -74], [74, -78]], stop: [[-47, -58], [60, -112]], hips: [[-26, -52], [26, -52]], think: [[-20, -62], [14, -112]],
};
const wears: Record<string, () => string> = {
  badge: () => st('M-12 -118L0 -92L13 -118', 3.2) + rc(-14, -92, 28, 34, { w: 3.2, r: 0.4, rad: 4 }) + dot(0, -80, 4.4) + st('M-7 -67h14', 3),
  tie: () => sk('M-6 -118H6L3 -108L8 -78L0 -68L-8 -78L-3 -108Z', { w: 3, r: 0.3, f: HAIR }),
  vest: () => st('M-14 -118L-18 -42M14 -118L18 -42M-31 -66H31', 4.4, GREY),
  coat: () => st('M0 -118V-42M-12 -118L0 -98L12 -118M10 -74h12', 3.2),
  star: () => sk('M0 -104L4 -95L14 -94L7 -87L9 -77L0 -82L-9 -77L-7 -87L-14 -94L-4 -95Z', { w: 3, r: 0.2, f: 'gold' }),
  cross: () => st('M0 -100V-78M-11 -89H11', 6, 'var(--b-no)'),
};
const hats: Record<string, () => string> = {
  helmet: () => sk('M-38 -14C-38 -46 -18 -56 0 -56C20 -56 40 -44 40 -14Z', { f: 'gold', r: 0.5 }) + st('M-44 -13H48M0 -56V-30', 3.8),
  cap: () => sk('M-35 -14C-35 -40 -16 -48 0 -48C18 -48 35 -38 35 -14Z', { f: 'blue', r: 0.5 }) + st('M8 -14H54', 5),
  headset: () => st('M-34 -2C-38 -48 38 -48 34 -2', 4.4) + el(-34, 4, 7, 11, { f: HAIR, w: 3 }) + el(34, 4, 7, 11, { f: HAIR, w: 3 }) + st('M34 14Q30 26 14 26', 3.2),
};
export function person(p: Props = {}) {
  const unknown = !!p.unknown, pose = text(p.pose, 'still'), held = holds[text(p.hold)]?.(p);
  const [L, R] = held || poses[pose] || poses.still;
  const over = ['laptop', 'box', 'tray'].includes(text(p.hold)) || pose === 'think' || pose === 'hips';
  const step = pose === 'walk' || p.walk ? 'walk' : p.sit ? 'sit' : 'still', skin = unknown ? HAIR : BOARD;
  const head = g(0, -151, unknown ? (p.flip ? flip(unknownHead()) : unknownHead()) : face(p) + (hats[text(p.hat)]?.() || ''));
  const body = sk(legs[step], { r: 0.4, w: 4.6, base: false })
    + sk('M-29 -40L-33 -84C-34 -110 -20 -120 0 -120C20 -120 34 -110 33 -84L29 -40Z', { f: unknown ? HAIR : text(p.wash) || undefined })
    + (unknown ? '' : wears[text(p.wear)]?.() || '') + (over ? '' : arm(-1, L)) + head + (over ? arm(-1, L) : '') + arm(1, R) + (held?.[2] || '') + hand(L, skin) + hand(R, skin);
  return p.flip ? flip(body) : body;
}
const reach = (p: Props) => {
  const h = text(p.hold), pose = text(p.pose);
  const right = h === 'flag' ? 94 : h === 'paper' ? 82 : h === 'key' ? 102 : ['laptop', 'box', 'tray', 'money', 'usb'].includes(h) ? 80 : pose === 'point' || pose === 'reach' ? 82 : 56;
  const left = pose === 'shrug' || pose === 'cheer' ? 64 : 54;
  return p.flip ? [right, left] : [left, right];
};
const how = {
  who: 'a name from the cast: ' + Object.keys(cast).join(', '), mood: 'calm, happy, worry, flat, proud, shock', hold: Object.keys(holds).join(', '), screen: 'with a laptop: ok or no', pose: Object.keys(poses).join(', ') + ', walk',
  wear: Object.keys(wears).join(', '), hat: Object.keys(hats).join(', '), flip: 'true: looks and reaches to the left', unknown: 'true: nobody knows who this is (also used for an attacker)', sit: 'true: sits',
};
export const people: Drawings = {
  person: { about: 'Somebody from the cast, head to feet. One feature each, so that a learner recognizes them.', stand: true, props: how, box: (p) => { const [l, r] = reach(p); return [-l, -200, r, 2]; }, draw: person },
  face: { about: 'Only the head of somebody from the cast. For small places, lists and rows of people.', props: { who: how.who, mood: how.mood, unknown: how.unknown }, box: [-42, -48, 44, 42], draw: (p) => (p.unknown ? unknownHead() : face(p)) },
  crowd: { about: 'Three people close together: a team, customers, the public.', stand: true, props: { who: 'three names from the cast', mood: how.mood }, box: [-92, -190, 92, 2], draw: (p) => {
    const w = Array.isArray(p.who) ? p.who : ['Lee', 'Jo', 'Omar'];
    const one = (who: unknown, x: number, k: number) => g(x, 0, sk('M-42 0C-44 -52 -26 -62 0 -62C26 -62 44 -52 42 0Z', { f: text(p.wash) || undefined, r: 0.7 }) + g(0, -92, face({ who, mood: p.mood })), k);
    return one(w[0], -48, 1.1) + one(w[2], 48, 1.1) + one(w[1], 0, 1.3);
  } },
  hand: { about: 'A flat hand that says stop.', box: [-34, -50, 38, 46], draw: (p) => sk('M-18 44C-30 24 -32 4 -30 -8C-28 -14 -20 -12 -19 -6L-17 2L-17 -36C-16 -44 -6 -44 -5 -36L-4 -8L-3 -42C-2 -50 8 -50 9 -42L9 -8L12 -36C13 -43 22 -42 22 -35L21 -6L25 -22C27 -29 36 -27 35 -20C33 4 30 28 20 44Z', { f: text(p.wash) || undefined, r: 0.5 }) },
};
