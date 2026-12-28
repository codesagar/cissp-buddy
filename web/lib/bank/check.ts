import { questionProblems } from '../course/questions.ts';
import type { TeachingCheck } from '../course/types.ts';
import type { Bank, BankItem, BankQuestion } from './types.ts';

/** Everything a program can find wrong with the practice questions. Returns readable problems, none when all is well. */

type Unit = { id: string; domainId: number; objectiveIds: string[] };
type Course = { units: Unit[] };
const fields = {
  question: [
    'id', 'lessonId', 'items', 'domainId', 'objective', 'difficulty', 'tags', 'stem', 'options', 'correctIndex', 'explanations',
    'misconceptions', 'decisiveDetail', 'takeaway', 'hint', 'batch', 'version', 'status',
  ],
  item: ['id', 'name', 'domain', 'objective', 'class', 'value', 'card', 'lesson'],
};
const text = (value: unknown): value is string => typeof value === 'string' && !!value.trim();
const texts = (value: unknown, length?: number): value is string[] =>
  Array.isArray(value) && value.every(text) && (length === undefined ? value.length > 0 : value.length === length);
const whole = (value: unknown, least: number, most = Infinity) =>
  Number.isInteger(value) && (value as number) >= least && (value as number) <= most;
/** Exactly these fields, so that no working notes of the authors reach the page. */
const shape = (value: object, wanted: string[]) => [
  ...wanted.filter((key) => !(key in value)).map((key) => `"${key}" is missing.`),
  ...Object.keys(value).filter((key) => !wanted.includes(key)).map((key) => `"${key}" does not belong here.`),
];
/**
 * Words that no text here may hold: an ID of the authors' evidence register, which is an E, a dash and digits, or a
 * promise about the exam. A capital letter before the E makes it another kind of number, such as a CVE. The other
 * words count unless they are a part of a longer word. A phrase counts without its spaces, too, because an invisible
 * character may have stood in their place.
 */
const banned: [RegExp, string][] = [
  [/(?<![A-Z])E-\d{3,}/, 'names an ID of the evidence register'],
  [
    /(?<![a-z])(?:exam[- ]?read(?:y|iness)|read(?:y|iness) ?for ?the ?exam|chances? ?of ?passing|predict(?:ed)? ?score)(?![a-z])/i,
    'makes a promise about the exam',
  ],
];
/**
 * What a reader cannot see: format characters, variation selectors, the grapheme joiner, fillers, and control characters
 * other than white space.
 */
const unseen = /(?![\t\n\f\r])[\p{Cf}\p{Default_Ignorable_Code_Point}\p{Cc}]/gu;
/** All names and texts of a value, one in each line, with single spaces, and with `instead` for what cannot be seen. */
const lines = (value: unknown, instead: string): string =>
  value && typeof value === 'object'
    ? Object.entries(value).flat().map((one) => lines(one, instead)).join('\n')
    : String(value).replace(unseen, instead).replace(/[\s\p{Z}\u2800]+/gu, ' ');
/**
 * The texts as they are matched. An invisible character inside a word must not hide it, so it is taken out. One between
 * two words must not join them to a longer word that is allowed, so they are also read with a space in its place.
 */
const spoken = (value: unknown): string => `${lines(value, '')}\n${lines(value, ' ')}`;
/** A field that holds nothing but the name of a working note of the authors. */
const namesWorkingNote = (value: unknown): boolean =>
  typeof value === 'string'
    ? /^(?:evidence|decision)$/.test(lines(value, '').trim())
    : !!value && typeof value === 'object' && Object.values(value).some(namesWorkingNote);
const said = (value: unknown, noteTexts = value) => {
  const all = spoken(value);
  const problems = banned.filter(([pattern]) => pattern.test(all)).map(([, what]) => `it ${what}.`);
  if (namesWorkingNote(noteTexts)) problems.push('it contains the bare working-note word "evidence" or "decision".');
  return problems;
};

/** A practice question in the form of a course check, so that the same wording rules read both. */
const asCheck = (question: BankQuestion): TeachingCheck =>
  ({
    id: question.id,
    prompt: question.stem,
    options: question.options.map((label, i) => ({
      id: `option ${i + 1}`,
      label,
      correct: i === question.correctIndex,
      feedback: question.explanations[i],
    })),
  }) as TeachingCheck;

function checkQuestion(question: BankQuestion, units: Map<string, Unit>, items: Map<string, BankItem>): string[] {
  const problems = shape(question, fields.question);
  if (problems.length) return problems;
  const say = (wrong: boolean, problem: string) => wrong && problems.push(problem);
  const { options, explanations, misconceptions, correctIndex, stem } = question;
  say(!texts(options, 4), 'it needs four options.');
  say(!texts(explanations, 4), 'it needs a reason for each of the four options.');
  say(!whole(correctIndex, 0, 3), 'correctIndex must be 0 to 3.');
  say(!Array.isArray(misconceptions) || misconceptions.length !== 4, 'it needs one mix-up entry for each option.');
  for (const key of ['stem', 'decisiveDetail', 'takeaway', 'hint'] as const) say(!text(question[key]), `"${key}" is empty.`);
  if (problems.length) return problems;

  say(new Set(options.map((option) => option.trim().toLowerCase())).size < 4, 'two options are the same.');
  misconceptions.forEach((mixUp, i) => {
    if (i === correctIndex) say(mixUp !== null, 'the right option has a mix-up. Use null.');
    else say(!text(mixUp), `wrong option ${i + 1} names no mix-up.`);
  });
  explanations.forEach((reason, i) =>
    say(reason.startsWith('Correct.') !== (i === correctIndex), `the reason of option ${i + 1} ${i === correctIndex ? 'must begin' : 'begins'} with "Correct."`),
  );
  say(!stem.includes(question.decisiveDetail), 'the decisive detail does not stand in the stem word for word.');
  say(!['application', 'analysis'].includes(question.difficulty), `the difficulty "${question.difficulty}" is unknown.`);
  say(!texts(question.tags), 'it needs tags.');
  say(!whole(question.version, 1) || !whole(question.batch, 1), 'version and batch must be whole numbers from 1.');
  say(question.status !== 'passed', 'only questions with the status "passed" belong into the app.');

  // A question is practice for one lesson, so its lesson must be there to open.
  const unit = units.get(question.lessonId);
  if (!unit) problems.push(`its lesson ${question.lessonId} is no unit of the course.`);
  else {
    say(unit.domainId !== question.domainId, `its lesson belongs to domain ${unit.domainId}.`);
    say(!unit.objectiveIds.includes(question.objective), `its lesson does not cover objective ${question.objective}.`);
  }
  say(!texts(question.items), 'it belongs to no idea.');
  for (const id of question.items) {
    const item = items.get(id);
    if (!item) problems.push(`its idea ${id} is not in items.json.`);
    // The exam outline puts an idea in one domain, but the course may teach it in a lesson of another one.
    else if (whole(item.domain, 1, 8) && item.domain !== question.domainId && item.lesson !== question.lessonId && item.card !== question.lessonId)
      problems.push(`its idea ${id} belongs to domain ${item.domain}, and ${question.lessonId} is neither its lesson nor its card.`);
  }
  // An option here may be a bare name, such as a method, so the least length of a course option is not asked.
  const wording = questionProblems(asCheck(question)).filter((problem) => !/ has [12] words; use /.test(problem));
  // Tags are topic words. The other wording rules still check them.
  const { tags: _, ...withoutTags } = question;
  return [...problems, ...wording, ...said(question, withoutTags)];
}

function checkItem(item: BankItem, units: Map<string, Unit>): string[] {
  const problems = shape(item, fields.item);
  if (problems.length) return problems;
  if (!text(item.name)) return ['it needs a name.'];
  if (!whole(item.domain, 1, 8)) problems.push('its domain must be a whole number from 1 to 8.');
  if (!['must', 'should', 'ask', 'covered'].includes(item.class)) problems.push(`the class "${item.class}" is unknown.`);
  if (!whole(item.value, 0, 10)) problems.push('its value must be 0 to 10.');
  if (item.lesson !== null && !units.has(item.lesson)) problems.push(`its lesson ${item.lesson} is no unit of the course.`);
  if (item.card !== null && !units.has(item.card) && item.card !== `${item.lesson}--${item.id}`)
    problems.push(`its card ${item.card} is neither a unit of the course nor a line of its lesson.`);
  return [...problems, ...said(item)];
}

/** Problems of all the practice questions, each with the question or idea it is about. */
export function bankFindings(bank: Bank, course: Course): { where: string; problems: string[] }[] {
  const units = new Map(course.units.map((unit) => [unit.id, unit]));
  const items = new Map(bank.items.map((item) => [item.id, item]));
  const twice = (all: { id: string }[]) => all.map(({ id }) => id).filter((id, i, ids) => ids.indexOf(id) !== i);
  const together = [...twice(bank.questions), ...twice(bank.items)].map((id) => `the ID ${id} is used twice.`);
  if (!bank.questions.length) together.push('there are no questions.');
  // Where the answers stand must not become a habit. A few questions cannot show one.
  if (bank.questions.length >= 20)
    for (const place of [0, 1, 2, 3]) {
      const count = bank.questions.filter(({ correctIndex }) => correctIndex === place).length;
      if (count / bank.questions.length > 0.45)
        together.push(`the right option is number ${place + 1} in ${count} of ${bank.questions.length} questions.`);
    }
  return [
    ...bank.questions.map((question) => ({ where: question.id, problems: checkQuestion(question, units, items) })),
    ...bank.items.map((item) => ({ where: item.id, problems: checkItem(item, units) })),
    { where: 'Together', problems: together },
  ].filter(({ problems }) => problems.length);
}
