/** Checks that every lesson teaches before it asks. Usage: validate-guides.mjs [lesson-id …] */
import fs from 'node:fs';
import { guideProblems } from '../lib/course/guide.ts';
const data = new URL('../lib/data/', import.meta.url);
const read = (path) => JSON.parse(fs.readFileSync(new URL(path, data), 'utf8'));
const list = (kind) =>
  fs
    .readdirSync(new URL(`course/${kind}/`, data))
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({ id: f.slice(0, -5), path: `course/${kind}/${f}` }));
const lessons = [...list('units'), ...list('connections')];
const wanted = process.argv.slice(2).filter((a) => !a.startsWith('--'));
let bad = 0;
const seen = new Map();
for (const { id, path } of lessons) {
  if (wanted.length && !wanted.includes(id)) continue;
  let problems;
  try {
    const guide = read(`guides/${id}.json`);
    problems = guideProblems(guide, read(path));
    // The same sentence in two lessons is a sign of a template, not teaching.
    for (const text of [guide.idea, guide.takeaway, guide.case.situation, ...Object.values(guide.steps).map((s) => s.text)]) {
      if (seen.has(text) && seen.get(text) !== id)
        problems.push(`repeats a sentence from ${seen.get(text)}: "${text.slice(0, 50)}…"`);
      seen.set(text, id);
    }
  } catch (error) {
    problems = [error.code === 'ENOENT' ? 'has no guide.' : error.message];
  }
  if (problems.length) {
    bad += 1;
    console.error(`${id}\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  }
}
const known = new Set(lessons.map((l) => l.id));
for (const file of fs.readdirSync(new URL('guides/', data)))
  if (!known.has(file.slice(0, -5))) {
    bad += 1;
    console.error(`guides/${file} belongs to no lesson.`);
  }
const total = wanted.length || lessons.length;
console.log(`${total - bad} of ${total} lesson guides teach before they ask.`);
if (bad) process.exitCode = 1;
