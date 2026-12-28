/** The pages of the extra practice questions: what shows before and after an answer, and what the Practice page lists. */
import '../scripts/qa-tsx-loader.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { questionsOf } from '../lib/bank/lessons.ts';
import { emptyHistory } from '../lib/bank/store.ts';

const { LessonRun, PracticeLessonList, PracticeQuestions, RunEnd } = await import('../components/bank/question-bank.tsx');
const { BankQuestion } = await import('../components/bank/bank-question.tsx');
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const readJson = (path) => JSON.parse(read(`lib/data/${path}.json`));
const manifest = readJson('course/manifest');
const bank = { questions: readJson('bank/questions'), items: readJson('bank/items') };
const question = bank.questions.find(({ id }) => id === 'd1-o02-q-304');
const html = (component, props) => renderToStaticMarkup(React.createElement(component, props));
const plain = (markup) =>
  markup.replace(/<[^>]*>/g, ' ').replaceAll('&#x27;', "'").replaceAll('&quot;', '"').replaceAll('&amp;', '&').replace(/\s+/g, ' ');
const answer = (selected, more = {}) => ({
  id: 'an-answer', questionId: question.id, version: question.version, selected, correct: selected === question.correctIndex, assisted: false, at: 1, ...more,
});
const lesson = { href: '#/unit/x/understand', title: 'X' };
const show = (more = {}) =>
  html(BankQuestion, {
    question, name: 'Question 1 of 1', given: null, hinted: false, ideas: ['An idea'], lesson, nextLabel: 'Finish', reduced: true,
    onHint() {}, onAnswer() {}, onNext() {}, ...more,
  });
const reasons = question.explanations.map((text) => text.replace(/^Correct\. /, ''));

test('nothing about the answer shows before it is given', () => {
  const secrets = [...reasons, ...question.misconceptions.filter(Boolean), question.takeaway];
  for (const step of [{}, { hinted: true }, { note: 'answered before' }]) {
    const markup = show(step), text = plain(markup);
    for (const secret of secrets) assert.ok(!text.includes(secret), secret);
    assert.equal(text.includes(question.hint), !!step.hinted);
    assert.doesNotMatch(markup, /is-best|is-wrong|board-feedback|An idea|Read the lesson|What decides it/);
    assert.equal(markup.match(/<button[^>]*class="board-option"/g).length, 4);
    assert.match(text, /Choose an answer to go on\./);
  }
  assert.match(plain(show({ note: 'answered before' })), /Question 1 of 1 · answered before/);
});
test('after the answer come right or wrong, every reason, the mix-up, the takeaway and the way to the lesson', () => {
  const wrong = plain(show({ given: answer(0, { assisted: true }) }));
  assert.match(wrong, /Not this one\..*The right answer:.*Hint used\./);
  for (const text of [...reasons, question.misconceptions[0], question.takeaway, question.decisiveDetail, 'An idea', 'Read the lesson: X', 'Finish'])
    assert.ok(wrong.includes(text), text);
  assert.ok(!wrong.includes(question.misconceptions[2]), 'only the mix-up of the chosen option');
  assert.doesNotMatch(show({ given: answer(0) }), /<button[^>]*class="board-option"/, 'an answer cannot be changed');
  const right = show({ given: answer(question.correctIndex) });
  assert.match(plain(right), /Yes, that’s right\./);
  assert.doesNotMatch(plain(right), /mix-up|Not this one|Hint used/);
  assert.match(right, /href="#\/unit\/x\/understand"/);
});
test('a lesson offers all its questions from the first, whatever was answered before, and says which were', () => {
  const run = (unit, attempts) =>
    plain(html(LessonRun, { bank, unit, reduced: true, onAgain() {}, snapshot: { kept: true, history: { ...emptyHistory(), attempts } } }));
  for (const unit of manifest.units) {
    const own = questionsOf(bank.questions, unit.id);
    if (!own.length) continue;
    const first = own[0].options[0].replace(/\.$/, '');
    for (const answered of [[], own.slice(0, 1), own.slice(1), own]) {
      const text = run(unit, answered.map(({ id, version }) => ({ id: `a-${id}`, questionId: id, version, selected: 0, correct: false, assisted: false, at: 1 })));
      assert.ok(text.includes(`Question 1 of ${own.length}`), unit.id);
      assert.ok(text.includes(first), `${unit.id} starts with its first question`);
      assert.equal(text.includes('answered before'), answered.includes(own[0]), unit.id);
      assert.ok(!text.includes(own[0].takeaway), `${unit.id}: an earlier answer shows no reason`);
    }
  }
});
test('the Practice page lists every lesson with questions under its domain, and leads only to lessons', () => {
  const [first] = bank.questions;
  const attempts = [{ id: 'a', questionId: first.id, version: first.version, selected: 0, correct: false, assisted: false, at: 1 }];
  const list = html(PracticeLessonList, { bank, attempts, manifest });
  const links = [...list.matchAll(/href="([^"]+)"/g)].map(([, href]) => href);
  const ids = links.map((href) => href.replace('#/practice/bank/', ''));
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.ok(manifest.units.some((unit) => unit.id === id), id);
  assert.equal(ids.reduce((sum, id) => sum + questionsOf(bank.questions, id).length, 0), bank.questions.length);
  for (const { name } of manifest.domains) assert.ok(plain(list).includes(name), name);
  const own = questionsOf(bank.questions, first.lessonId).length;
  assert.ok(plain(list).includes(`${own} question${own === 1 ? '' : 's'} · 1 answered`));
  assert.equal(plain(list).match(/ · 0 answered/g).length, ids.length - 1);
  // It stays closed until somebody opens it, and says what the questions are.
  const fold = html(PracticeQuestions, { manifest });
  assert.match(fold, /^<details class="practice-domains bank-lessons"><summary>Extra practice questions by lesson<\/summary>/);
  assert.doesNotMatch(fold, /href=/);
});
test('the pages say what the questions are, and make no promise', () => {
  const end = plain(html(RunEnd, { given: [answer(0), answer(question.correctIndex, { id: 'b', assisted: true })], lesson, onAgain() {} }));
  assert.match(end, /You answered 2 questions\. 1 right · 1 not right · 1 with the hint These answers do not change the review of the lesson\./);
  const source = ['question-bank', 'bank-question', 'bank-feedback'].map((name) => read(`components/bank/${name}.tsx`)).join('\n');
  for (const text of [end, source, plain(html(PracticeQuestions, { manifest }))])
    assert.doesNotMatch(text, /\bread(?:y|iness)\b|\bmaster|out of 1000|chance of passing|predicted|score|%/i);
  const notice = plain(html(PracticeQuestions, { manifest }));
  for (const words of [/AI wrote and checked them\./, /No person with the CISSP has checked them/, /not real exam questions/, /do not count toward the review of a lesson or the numbers of the course/])
    assert.match(notice, words);
});
