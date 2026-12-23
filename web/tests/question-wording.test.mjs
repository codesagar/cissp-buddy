import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bankProblems, questionProblems, splitPrompt, wordGuesser } from '../lib/course/questions.ts';

const data = new URL('../lib/data/', import.meta.url);
const lessons = ['teaching', 'connections'].flatMap((folder) =>
  fs
    .readdirSync(new URL(`${folder}/`, data))
    .map((file) => JSON.parse(fs.readFileSync(new URL(`${folder}/${file}`, data), 'utf8')))
    .filter((model) => model.prediction)
    .map(({ unitId, prediction, transfer, retry }) => ({
      id: unitId,
      checks: { prediction, transfer, retry },
    })),
);

test('no question can be answered from its wording alone', () => {
  assert.equal(lessons.length, 101);
  for (const { id, checks } of lessons)
    for (const [kind, check] of Object.entries(checks))
      assert.deepEqual(questionProblems(check), [], `${id}/${kind}`);
});

test('every prompt splits into a situation and the question it asks', () => {
  assert.deepEqual(splitPrompt('Build 419 uses version 3.5. Nobody tested it. What is missing?'), {
    situation: 'Build 419 uses version 3.5. Nobody tested it.',
    question: 'What is missing?',
  });
  assert.deepEqual(splitPrompt('What is missing?'), { situation: '', question: 'What is missing?' });
  assert.equal(splitPrompt('It broke. Who decides? And when?').question, 'Who decides? And when?');
  // Answers saved before December 2026 can hold a prompt that asks nothing. It stays whole.
  assert.deepEqual(splitPrompt('It broke. The key is lost.'), { situation: '', question: 'It broke. The key is lost.' });
  for (const { id, checks } of lessons)
    for (const [kind, { prompt }] of Object.entries(checks)) {
      const { situation, question } = splitPrompt(prompt);
      assert.equal(`${situation} ${question}`.trim(), prompt.trim(), `${id}/${kind}`);
      assert.match(question, /\?$/, `${id}/${kind}`);
      const size = question.split(/\s+/).length;
      assert.ok(size >= 3 && size <= 20, `${id}/${kind} asks in ${size} words: ${question}`);
    }
});

test('the questions together share no options and have no habit that points at the answer', () => {
  assert.deepEqual(bankProblems(lessons), []);
});

test('a guesser that knows only words cannot find the answers', () => {
  // Luck gives 0.33. The questions published until December 2026 gave 0.95.
  const { score } = wordGuesser(lessons);
  assert.ok(score < 0.65, `it is right in ${Math.round(100 * score)}%`);
  // The guesser itself works: one habit in every right option is enough for it.
  const marked = structuredClone(lessons);
  for (const { checks } of marked)
    for (const check of Object.values(checks))
      check.options.find((o) => o.correct).label += ' with an owner and an end date';
  assert.ok(wordGuesser(marked).score > 0.95);
});

const good = {
  id: 'example-transfer-v2',
  prompt: 'The same emergency patch has been applied six times. What should the owner do next?',
  conceptIds: ['emergency-change'],
  hint: 'What is not being fixed?',
  options: [
    { id: 'faster', label: 'Approve the patch in advance so that the next one goes in faster', correct: false },
    { id: 'cause', label: 'Find out why the problem returns and plan a lasting change', correct: true },
    { id: 'records', label: 'Review the six records and confirm each approval was in time', correct: false },
  ].map((option) => ({ ...option, feedback: 'A reason.', repairStateId: 'step' })),
};
const changed = (change) => {
  const check = structuredClone(good);
  change(check, check.options);
  return check;
};

test('the checker rejects the ways wording has given answers away', () => {
  assert.deepEqual(questionProblems(good), []);
  const breaks = (change, expected) =>
    assert.match(questionProblems(changed(change)).join('\n'), expected);
  breaks((q) => (q.prompt = 'The same patch has been applied six times.'), /asks nothing/);
  breaks((q, o) => (o[0].label += ' because it worked'), /argues for itself/);
  breaks((q, o) => (o[0].label = 'Approve the patch even though its cause is unknown'), /admits its own flaw/);
  // Published until December 2026: labels that were cut out of a longer sentence.
  breaks((q, o) => (o[1].feedback = `Correct. ${o[1].label}, and improve testing.`), /middle of its sentence/);
  breaks((q, o) => {
    o[0].label = 'Immediately approve the patch for the next time';
    o[2].label = 'Review every record and confirm each approval';
  }, /absolute words/);
  breaks((q, o) => (o[1].label += ' that names an owner, a date and a way to undo it'), /much longer/);
  breaks((q, o) => (o[1].label = 'Find the cause'), /much shorter/);
  breaks((q, o) => (o[1].label = 'Find the cause, plan a change, test it, and watch it'), /lists several steps/);
  breaks((q, o) => {
    o[0].label = `Yes, ${o[0].label}`;
    o[1].label = `No, ${o[1].label}`;
    o[2].label = `Yes, ${o[2].label}`;
  }, /the only "no"/);
});

test('the checker rejects habits that only show across questions', () => {
  const lesson = (id, place, size) => ({
    id,
    checks: {
      transfer: changed((q, o) => {
        for (const option of o) option.label += ` in ${id}`;
        if (size === 'longest') o[1].label += ' for the whole team here';
        o.splice(place, 0, ...o.splice(1, 1));
      }),
    },
  });
  const varied = [lesson('a', 0), lesson('b', 1, 'longest'), lesson('c', 2)];
  assert.deepEqual(bankProblems(varied), []);
  assert.match(bankProblems([lesson('a', 1), lesson('b', 1), lesson('c', 1)]).join('\n'), /is number 2 in 3 of 3/);
  assert.match(
    bankProblems([lesson('a', 0, 'longest'), lesson('b', 1, 'longest'), lesson('c', 2, 'longest')]).join('\n'),
    /the longest in 3 of 3/,
  );
  varied[1].checks.transfer.options[0].label = varied[0].checks.transfer.options[1].label;
  assert.match(bankProblems(varied).join('\n'), /b\/transfer repeats an option of a\/transfer/);
});
