/** Checks the extra practice questions of the lessons. Usage: validate-bank.mjs */
import fs from 'node:fs';
import { bankFindings } from '../lib/bank/check.ts';
const read = (path) => JSON.parse(fs.readFileSync(new URL(`../lib/data/${path}.json`, import.meta.url), 'utf8'));
const bank = { questions: read('bank/questions'), items: read('bank/items') };
const findings = bankFindings(bank, read('course/manifest'));
for (const { where, problems } of findings) console.error(`${where}\n${problems.map((p) => `  - ${p}`).join('\n')}`);
const bad = new Set(findings.map(({ where }) => where));
const good = bank.questions.filter(({ id }) => !bad.has(id)).length;
const lessons = new Set(bank.questions.map(({ lessonId }) => lessonId)).size;
console.log(`${good} of ${bank.questions.length} practice questions for ${lessons} lessons are complete and correct.`);
if (findings.length) process.exitCode = 1;
