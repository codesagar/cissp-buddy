/** Checks that no question can be answered from its wording alone. Usage: validate-questions.mjs [lesson-id …] */
import fs from 'node:fs';
import { bankProblems, questionProblems, wordGuesser } from '../lib/course/questions.ts';
const data = new URL('../lib/data/', import.meta.url);
const lessons = ['teaching', 'connections'].flatMap((folder) =>
  fs
    .readdirSync(new URL(`${folder}/`, data))
    .sort()
    .map((file) => JSON.parse(fs.readFileSync(new URL(`${folder}/${file}`, data), 'utf8')))
    .filter((model) => model.prediction)
    .map(({ unitId, prediction, transfer, retry }) => ({
      id: unitId,
      checks: { prediction, transfer, retry },
    })),
);
const wanted = process.argv.slice(2);
const chosen = lessons.filter(({ id }) => !wanted.length || wanted.includes(id));
let total = 0;
let bad = 0;
for (const { id, checks } of chosen)
  for (const [kind, check] of Object.entries(checks)) {
    const problems = questionProblems(check);
    total += 1;
    if (!problems.length) continue;
    bad += 1;
    console.error(`${id}/${kind}\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  }
// Repeats and habits only show when all the questions are read together.
const habits = wanted.length ? [] : bankProblems(lessons);
if (!wanted.length)
  console.log(
    `A guesser that knows only words is right in ${Math.round(100 * wordGuesser(lessons).score)}% (luck: 33%).`,
  );
if (habits.length) console.error(`Together\n${habits.map((p) => `  - ${p}`).join('\n')}`);
console.log(`${total - bad} of ${total} questions keep their answer to themselves.`);
if (bad || habits.length) process.exitCode = 1;
