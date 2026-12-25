/** Checks every lesson on the whiteboard. Usage: validate-board.mjs [lesson-id …] */
import fs from 'node:fs';
import { checkLesson } from '../lib/board/check.ts';
const data = new URL('../lib/data/', import.meta.url);
const read = (path) => JSON.parse(fs.readFileSync(new URL(path, data), 'utf8'));
const list = (folder) =>
  fs
    .readdirSync(new URL(folder, data))
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.slice(0, -5));
// Cross-domain cases have no whiteboard: they keep the guided lesson.
const units = list('course/units/');
const boards = new Set(list('board/'));
const given = process.argv.slice(2);
const wanted = given.length ? given.map((id) => id.replace(/^.*\/|\.json$/g, '')) : units;
const missing = wanted.filter((id) => units.includes(id) && !boards.has(id));
let bad = missing.length;
if (missing.length) console.error(`No board yet:\n${missing.map((id) => `  - ${id}`).join('\n')}`);
for (const id of given.length ? wanted : [...wanted, ...boards].filter((id, i, all) => all.indexOf(id) === i)) {
  if (missing.includes(id)) continue;
  let errors, look = [];
  try {
    if (!units.includes(id)) throw new Error('belongs to no lesson.');
    ({ errors, look } = checkLesson(read(`board/${id}.json`), read(`guides/${id}.json`), read(`course/units/${id}.json`).teaching));
  } catch (error) {
    errors = [error.message];
  }
  if (errors.length) {
    bad += 1;
    console.error(`${id}\n${errors.map((text) => `  - ${text}`).join('\n')}`);
  }
  // Only for whoever works on this lesson: a program cannot tell whether these are faults.
  if (given.length && look.length) console.log(`${id}, to look at:\n${look.map((text) => `  - ${text}`).join('\n')}`);
}
const total = new Set([...wanted, ...(given.length ? [] : boards)]).size;
console.log(`${total - bad} of ${total} whiteboard lessons are complete and correct.`);
if (bad) process.exitCode = 1;
