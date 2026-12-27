/** The extra practice questions of the lessons: the data and its checker, which lesson has which, and what is saved. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { bankFindings } from '../lib/bank/check.ts';
import { answeredCount, practiceLessons, questionsOf } from '../lib/bank/lessons.ts';
import { BANK_KEY, emptyHistory, openBankStore, readHistory } from '../lib/bank/store.ts';
import { visitorKey } from '../lib/learner/visitor.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const readJson = (path) => JSON.parse(read(`lib/data/${path}.json`));
const manifest = readJson('course/manifest');
const bank = { questions: readJson('bank/questions'), items: readJson('bank/items') };
const question = bank.questions.find(({ id }) => id === 'd1-o02-q-304');
const copy = (value) => JSON.parse(JSON.stringify(value));
const shelf = (start = {}) => {
  const held = new Map(Object.entries(start));
  return { held, getItem: (key) => held.get(key) ?? null, setItem: (key, value) => void held.set(key, String(value)) };
};
const given = (questionId, more = {}) => ({ id: `answer-${questionId}`, questionId, version: 1, selected: 0, correct: true, ...more });
const problemsOf = (change) => {
  const damaged = copy(bank);
  change(damaged);
  return bankFindings(damaged, manifest).flatMap(({ problems }) => problems).join('\n');
};

/** An ID of the evidence register and the words that no question may use, in pieces, so that neither stands in the app. */
const evidenceId = ['E', '1051'].join('-');
const promise = ['exam', 'ready'].join(' ');
const passing = ['chance', 'of', 'passing'].join(' ');

/* The data and its checker */
test('every practice question is complete and correct', () => {
  assert.deepEqual(bankFindings(bank, manifest), []);
  assert.equal(bank.questions.length, 157);
});
test('every practice question belongs to a unit of the course, and its ideas exist', () => {
  const units = new Map(manifest.units.map((unit) => [unit.id, unit]));
  const ideas = new Set(bank.items.map(({ id }) => id));
  for (const { id, lessonId, domainId, objective, items } of bank.questions) {
    const unit = units.get(lessonId);
    assert.ok(unit, `${id}: ${lessonId} is no unit`);
    assert.equal(unit.domainId, domainId, id);
    assert.ok(unit.objectiveIds.includes(objective), `${id}: objective ${objective}`);
    assert.ok(items.length > 0, `${id} has no idea`);
    for (const idea of items) assert.ok(ideas.has(idea), `${id}: ${idea} is not in items.json`);
  }
  // Six lessons were written for ideas of these questions, and their questions open with them.
  const added = [
    'd3-o06-algorithm-hardware-validity', 'd4-o01-layers-tunnels-planes', 'd4-o01-protocol-choices',
    'd4-o02-admission-roles-firewall-types', 'd6-o02-assessment-viewpoints', 'd8-o05-code-flaws-ai-risks',
  ];
  for (const id of added) assert.ok(questionsOf(bank.questions, id).length > 0, id);
});
test('the checker finds what is wrong with a question', () => {
  const count = bank.questions.length;
  const cases = [
    [(q) => q.options.pop(), /four options/],
    [(q) => (q.options[2] = q.options[0]), /two options are the same/],
    [(q) => (q.correctIndex = 4), /correctIndex/],
    [(q) => (q.correctIndex = 0), /must begin with "Correct\."/],
    [(q) => (q.explanations[0] = ''), /a reason for each/],
    [(q) => (q.misconceptions[0] = null), /names no mix-up/],
    [(q) => (q.misconceptions[1] = 'x'), /right option has a mix-up/],
    [(q) => (q.decisiveDetail = 'not in there'), /decisive detail/],
    [(q) => (q.lessonId = 'd9-o01-nowhere'), /its lesson d9-o01-nowhere is no unit of the course/],
    [(q) => (q.lessonId = 'mixed'), /is no unit of the course/],
    [(q) => (q.lessonId = 'd2-o01-inventory-classification'), /belongs to domain 2/],
    [(q) => (q.objective = '1.9'), /does not cover objective 1\.9/],
    [(q) => (q.items = ['C-999']), /not in items\.json/],
    [(q) => (q.items = []), /belongs to no idea/],
    [(q) => (q.status = 'draft'), /only questions with the status/],
    [(q) => (q.evidence = [evidenceId]), /"evidence" does not belong here/],
    [(q) => (q.hint = `See ${evidenceId}.`), /evidence register/],
    [(q) => (q.takeaway = `Now you are ${promise}.`), /promise about the exam/],
    [(q) => (q.takeaway = 'evidence'), /bare working-note word/],
    [(q) => (q.stem = q.stem.replace(/\?$/, '.')), /asks nothing/],
    [(q, all) => (q.id = all.questions.find(({ id }) => id !== q.id).id), /used twice/],
    [(_, all) => all.questions.forEach((one) => (one.correctIndex = 1)), new RegExp(`number 2 in ${count} of ${count} questions`)],
  ];
  for (const [change, expected] of cases)
    assert.match(problemsOf((all) => change(all.questions.find(({ id }) => id === question.id), all)), expected);
});
test('the checker finds what is wrong with an idea', () => {
  assert.match(problemsOf((all) => (all.items[0].lesson = 'd1-o99-none')), /its lesson d1-o99-none is no unit of the course/);
  assert.match(problemsOf((all) => (all.items[0].card = 'd1-o99-none')), /neither a unit of the course nor a line of its lesson/);
  assert.match(problemsOf((all) => (all.items[0].decision = 'keep')), /"decision" does not belong here/);
  assert.match(problemsOf((all) => (all.items[0].class = 'maybe')), /class "maybe" is unknown/);
  assert.match(problemsOf((all) => all.items.push(copy(all.items[0]))), /used twice/);
});
test('the wording check finds a forbidden word whatever stands around it, and leaves ordinary words alone', () => {
  const named = (words) => problemsOf((all) => (all.items[0].name = words));
  for (const word of [promise, promise.toUpperCase(), promise.replace(' ', '-'), ['exam', 'readiness'].join(' '), passing, ['predicted', 'score'].join(' ')])
    for (const text of [`Now ${word}`, `${word}, at last`, `Now\u00a0${word}\n`, `Now ${[...word].join('\u200b')}`, `Now ${word.replaceAll(' ', '\u2028')}`])
      assert.match(named(text), /promise about the exam/, JSON.stringify(text));
  for (const text of [`See ${evidenceId}`, `${evidenceId}.`, `(${evidenceId})`, `ref${evidenceId}`, [...evidenceId].join('\u2060')])
    assert.match(named(text), /evidence register/, JSON.stringify(text));
  // A site can be ready in four hours, a CVE has a number, and what cannot be seen is no word.
  for (const text of ['A hot site is ready within hours', 'Readiness of the recovery team', 'Patch CVE-2021-44228 first', 'CWE-1004 and its fix', 'Rules\u200b that apply'])
    assert.equal(named(text), '', text);
});

/* Which lesson has which questions */
test('the lessons with questions stand domain by domain in the order of the course, and each question counts once', () => {
  const groups = practiceLessons(bank, manifest, []);
  assert.deepEqual(groups.map(({ domain }) => domain.id), manifest.domains.map(({ id }) => id));
  const lessons = groups.flatMap(({ lessons }) => lessons);
  assert.equal(new Set(lessons.map(({ id }) => id)).size, lessons.length);
  assert.equal(lessons.reduce((sum, lesson) => sum + lesson.questions, 0), bank.questions.length);
  const order = manifest.units.map(({ id }) => id);
  for (const { domain, lessons: own } of groups) {
    assert.deepEqual(own.map(({ id }) => id), [...own].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)).map(({ id }) => id));
    for (const lesson of own) {
      assert.equal(lesson.domainId, domain.id);
      assert.equal(lesson.questions, questionsOf(bank.questions, lesson.id).length);
      assert.equal(lesson.answered, 0);
    }
  }
  assert.deepEqual(practiceLessons({ questions: questionsOf(bank.questions, question.lessonId) }, manifest, []).map(({ domain }) => domain.id), [1]);
});
test('a question counts as answered once, and only for the wording it has now', () => {
  const [first, second] = bank.questions;
  const answers = [given(first.id), given(first.id, { id: 'again', correct: false }), given(second.id, { version: second.version + 1 }), given('gone')];
  assert.equal(answeredCount([first, second], answers), 1);
  assert.equal(answeredCount([first, second], []), 0);
  const [{ lessons }] = practiceLessons(bank, manifest, answers);
  assert.equal(lessons.find(({ id }) => id === first.lessonId).answered, 1);
  assert.deepEqual(questionsOf(bank.questions, first.lessonId).map(({ id }) => id), bank.questions.filter(({ lessonId }) => lessonId === first.lessonId).map(({ id }) => id));
});

/* What is saved */
test('answers survive a reload under a key of their own, and the course is not touched', () => {
  const course = visitorKey('course');
  const disk = shelf({ [course]: '{"course":"as it was"}' });
  const store = openBankStore(() => disk, () => 5);
  assert.deepEqual([...disk.held.keys()], [course], 'looking writes nothing');
  store.answer(given('one'));
  assert.equal(disk.getItem(course), '{"course":"as it was"}');
  assert.deepEqual([...disk.held.keys()], [course, BANK_KEY]);
  const { history, kept } = openBankStore(() => disk).read();
  assert.equal(kept, true);
  assert.equal(history.version, 1);
  assert.deepEqual(history.attempts, [{ ...given('one'), assisted: false, at: 5 }]);
});
test('nothing leads from the practice questions to the course, its reviews or the account', () => {
  const files = ['lib/bank', 'components/bank'].flatMap((folder) =>
    readdirSync(new URL(`../${folder}/`, import.meta.url)).filter((name) => /\.tsx?$/.test(name)).map((name) => `${folder}/${name}`),
  );
  assert.ok(files.length >= 8);
  for (const file of files) assert.doesNotMatch(read(file), /from '[^']*(?:learner|firebase|cloud|account)/, file);
  // The course does not read the key of the practice answers either.
  for (const file of ['lib/learner/visitor.ts', 'lib/course/learner-state.ts']) assert.doesNotMatch(read(file), /question-bank/, file);
});
test('an answer after the hint is assisted, also after a reload, and only that answer', () => {
  const disk = shelf();
  openBankStore(() => disk).openHint('one');
  const store = openBankStore(() => disk);
  assert.deepEqual(store.read().history.hinted, ['one']);
  assert.equal(store.answer(given('two')).assisted, false);
  assert.equal(store.answer(given('one')).assisted, true);
  assert.equal(store.answer(given('one', { id: 'later' })).assisted, false);
  assert.deepEqual(store.read().history.hinted, []);
});
test('an answer that is saved already stays as it is', () => {
  const store = openBankStore(() => shelf(), () => 5);
  const first = store.answer(given('one'));
  assert.deepEqual(store.answer(given('one', { selected: 3, correct: false })), first);
  assert.equal(store.read().history.attempts.length, 1);
});
test('two tabs keep the answers of both', () => {
  const disk = shelf();
  let clock = 0;
  const [a, b] = [1, 2].map(() => openBankStore(() => disk, () => (clock += 1)));
  a.answer(given('one'));
  b.answer(given('two'));
  a.answer(given('three'));
  assert.deepEqual(a.read().history.attempts.map(({ questionId }) => questionId), ['one', 'two', 'three']);
  let told = 0;
  const stop = b.listen(() => (told += 1));
  b.changedElsewhere();
  assert.equal(b.read().history.attempts.length, 3);
  stop();
  b.changedElsewhere();
  assert.equal(told, 1);
});
test('a damaged copy is set aside once, and what can be read is kept', () => {
  const good = { ...given('one'), assisted: false, at: 1 };
  const raw = JSON.stringify({ version: 1, attempts: [good, { ...good, id: 'bad', selected: 9 }], hinted: [] });
  const disk = shelf({ [BANK_KEY]: raw });
  assert.deepEqual(openBankStore(() => disk, () => 7).read().history.attempts, [good]);
  assert.equal(disk.getItem(`${BANK_KEY}:damaged:7`), raw);
  openBankStore(() => disk, () => 8);
  assert.equal(disk.held.size, 2, 'the next visit finds a clean copy');
  for (const broken of ['{', 'null', '[]', '"text"', '{"version":2,"attempts":[],"hinted":[]}'])
    assert.deepEqual(readHistory(broken), { history: emptyHistory(), damaged: true }, broken);
  assert.deepEqual(readHistory(null), { history: emptyHistory(), damaged: false });
});
test('each part of a damaged copy is read on its own', () => {
  const good = { ...given('one'), assisted: false, at: 1 };
  const cases = [
    ['hinted is null', { version: 1, attempts: [good], hinted: null }, [good], []],
    ['hinted is missing', { version: 1, attempts: [good] }, [good], []],
    ['hinted is a text', { version: 1, attempts: [good], hinted: 'one' }, [good], []],
    ['hinted is an object', { version: 1, attempts: [good], hinted: { one: true } }, [good], []],
    ['attempts are null', { version: 1, attempts: null, hinted: ['two'] }, [], ['two']],
    ['attempts are an object', { version: 1, attempts: { one: good }, hinted: ['two'] }, [], ['two']],
    ['one attempt is damaged', { version: 1, attempts: [good, { ...good, at: 'x' }, null, 4], hinted: ['two', 7] }, [good], ['two']],
    ['no option was chosen', { version: 1, attempts: [good, { ...good, id: 'none', selected: null, correct: false }], hinted: ['two'] }, [good], ['two']],
    ['the version is missing', { attempts: [good], hinted: ['two'] }, [good], ['two']],
  ];
  for (const [name, value, attempts, hinted] of cases) {
    const raw = JSON.stringify(value), disk = shelf({ [BANK_KEY]: raw });
    const expected = { version: 1, attempts, hinted };
    assert.deepEqual(openBankStore(() => disk, () => 7).read().history, expected, name);
    assert.equal(disk.getItem(`${BANK_KEY}:damaged:7`), raw, `${name}: the original is set aside`);
    assert.deepEqual(JSON.parse(disk.getItem(BANK_KEY)), expected, `${name}: the clean copy`);
    const store = openBankStore(() => disk, () => 8);
    assert.equal(disk.held.size, 2, `${name}: set aside once`);
    assert.equal(store.answer(given('two')).assisted, hinted.includes('two'), `${name}: a readable hint still counts`);
    assert.equal(store.read().history.attempts.length, attempts.length + 1, name);
  }
});
test('what a copy holds beyond answers and hints is left behind without harm', () => {
  const good = { ...given('one'), assisted: false, at: 1, sure: true, run: 'lesson' };
  const disk = shelf({ [BANK_KEY]: JSON.stringify({ version: 1, attempts: [good], hinted: [], open: [{ id: 'x', questionId: 'two', version: 1, startedAt: 3 }] }) });
  const store = openBankStore(() => disk, () => 7);
  assert.deepEqual(store.read().history, { version: 1, attempts: [good], hinted: [] });
  assert.equal(disk.held.size, 1, 'nothing was damaged, so nothing is set aside');
  store.answer(given('two'));
  assert.deepEqual(Object.keys(JSON.parse(disk.getItem(BANK_KEY))), ['version', 'attempts', 'hinted']);
});
test('a browser that keeps nothing still lets them practice, and says so', () => {
  const blocked = openBankStore(() => {
    throw new Error('blocked');
  });
  blocked.openHint('one');
  assert.equal(blocked.answer(given('one')).assisted, true);
  blocked.answer(given('two'));
  assert.equal(blocked.read().kept, false);
  assert.equal(blocked.read().history.attempts.length, 2);
  // A full disk must not lose what was there, nor a damaged copy that could not be set aside.
  const held = { getItem: () => '{', setItem: () => { throw new Error('full'); } };
  const full = openBankStore(() => held);
  assert.equal(full.read().crowded, true);
  full.answer(given('one'));
  assert.deepEqual({ ...full.read(), history: null }, { history: null, kept: false, crowded: true });
  assert.equal(full.read().history.attempts.length, 1);
});
test('the practice questions bring no colours of their own', () => {
  const css = read('components/bank/bank.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgb|hsl|oklch/i);
});
