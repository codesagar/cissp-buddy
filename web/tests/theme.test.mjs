import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { nearestOffset, revealOffset } from '../lib/course/reveal.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const css = read('components/theme.css');
const [, light, dark] = css.match(/\.course-app \{([\s\S]*?)\n\}[\s\S]*?\.course-app\.course-dark \{([\s\S]*?)\n\}/);
const parse = (block) => {
  const raw = Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]),
  );
  const value = (name) => {
    const alias = raw[name]?.match(/^var\(--([\w-]+)\)$/);
    return alias ? value(alias[1]) : raw[name];
  };
  return value;
};
const themes = { light: parse(light), dark: parse(dark) };
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const linear = (hex) => rgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const luminance = (hex) => {
  const [r, g, b] = linear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** Perceived colourfulness (OKLCH chroma): 0 is grey, a vivid red is about 0.25. */
const chroma = (hex) => {
  const [r, g, b] = linear(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b),
    m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b),
    s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return Math.hypot(
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  );
};
const lines = [1, 2, 3, 4, 5, 6, 7, 8];

for (const [name, color] of Object.entries(themes)) {
  test(`${name} theme: text stays readable on every surface it is used on`, () => {
    const pairs = [
      ...['c-paper', 'c-panel', 'c-soft', 'c-tint', 'c-warm', 'c-due-wash'].map((s) => ['c-ink', s]),
      ...['c-paper', 'c-panel', 'c-soft'].map((s) => ['c-muted', s]),
      ...['c-good', 'c-bad'].map((t) => [t, 'c-soft']),
      ['c-on-primary', 'c-primary'],
      ['c-due-ink', 'c-due'],
      ['side-ink', 'side'],
      ['side-muted', 'side'],
      ['side-on-ink', 'side-on'],
      ...lines.flatMap((n) => [
        ['c-ink', `wash-${n}`],
        [`deep-${n}`, `wash-${n}`],
        ['on-line', `line-${n}`],
      ]),
    ];
    for (const [text, surface] of pairs) {
      const ratio = contrast(color(text), color(surface));
      assert.ok(ratio >= 4.5, `${text} on ${surface} is ${ratio.toFixed(2)}:1`);
    }
  });
  test(`${name} theme: line colours are visible as marks and never loud`, () => {
    for (const n of lines) {
      const mark = contrast(color(`line-${n}`), color('c-panel'));
      assert.ok(mark >= 3, `line ${n} is ${mark.toFixed(2)}:1 on a card`);
      assert.ok(chroma(color(`line-${n}`)) <= 0.12, `line ${n} is too saturated`);
      assert.ok(chroma(color(`wash-${n}`)) <= 0.05, `wash ${n} is too saturated`);
    }
    for (const token of ['c-good', 'c-bad'])
      assert.ok(chroma(color(token)) <= 0.13, `${token} is too saturated`);
  });
}

test('the page behind the app matches the paper in both themes', () => {
  const base = read('app/base.css');
  const pages = [...base.matchAll(/--page:\s*(#[0-9a-f]{6})/g)].map((m) => m[1]);
  assert.deepEqual(pages, [themes.light('c-paper'), themes.dark('c-paper')]);
  assert.match(read('index.html'), new RegExp(`name="theme-color" content="${themes.light('c-paper')}"`));
});

test('colours are defined only in the theme file', () => {
  for (const file of ['components/visual.css', 'components/course.css'])
    assert.deepEqual(read(file).match(/#[0-9a-f]{3,8}\b(?=[^{}]*;)/gi) || [], [], file);
});

test('moving to a step scrolls only as far as its parts need', () => {
  const band = { top: 60, bottom: 460 };
  const at = (top, height = 100) => ({ top, bottom: top + height });
  assert.equal(revealOffset([at(80), at(300)], band), 0, 'already visible');
  // 200px of parts centred in a 400px band.
  assert.equal(revealOffset([at(1000), at(1100)], band), 840);
  // Too tall to fit: prefer the stretch holding the most whole parts.
  assert.equal(revealOffset([at(1000), at(1700), at(1850), at(2000)], band), 1700 - 60);
  assert.equal(revealOffset([at(1000), at(1700), at(1800)], band), 1700 - 60 - 100, 'spare room is shared');
});

test('uncovering one part takes the shortest scroll', () => {
  const band = { top: 60, bottom: 460 };
  assert.equal(nearestOffset({ top: 100, bottom: 200 }, band), 0);
  assert.equal(nearestOffset({ top: 420, bottom: 520 }, band), 60);
  assert.equal(nearestOffset({ top: 20, bottom: 120 }, band), -40);
  assert.equal(nearestOffset({ top: 300, bottom: 900 }, band), 240, 'tall parts are read from the top');
});
