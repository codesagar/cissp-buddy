import type { TeachingCheck } from './types';

/** Reasons a learner could find, or rule out, an answer from its wording alone. */
const words = (text: string) => text.trim().split(/\s+/).filter(Boolean);
export const plainText = (text: string) =>
  text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** A prompt tells a situation and then asks. The learner sees the two apart. */
export function splitPrompt(prompt: string): { situation: string; question: string } {
  const sentences = (prompt.match(/[^]*?[.!?][”’)]?(?=\s+[A-Z“‘]|$)/g) || [prompt]).map((s) => s.trim());
  const asks = (sentence: string) => /\?[”’)]?$/.test(sentence);
  let from = sentences.length - 1;
  if (!asks(sentences[from])) return { situation: '', question: prompt };
  while (from > 0 && asks(sentences[from - 1])) from -= 1;
  return {
    situation: sentences.slice(0, from).join(' '),
    question: sentences.slice(from).join(' '),
  };
}
const argues = /\b(?:because|since)\b/i;
const absolute =
  /\b(?:always|never|every|immediately|permanent(?:ly)?|automatically|guarantees?|proves?|solely|entire(?:ly)?|completely)\b/i;
/** A wrong option that names its own flaw, such as "even though nobody tested it". */
const confesses =
  /\b(?:even though|despite|regardless|without (?:first )?(?:check|test|validat|verif|review|resolv|map|evaluat)\w*)\b/i;
const verdict = (text: string) => /^(yes|no)\b/i.exec(text)?.[1].toLowerCase();
const parts = (text: string) => (text.match(/[,;]/g) || []).length;

/** What one question must do, whatever its lesson. Returns readable problems. */
export function questionProblems(check: TeachingCheck): string[] {
  const problems: string[] = [];
  const right = check.options.filter((o) => o.correct);
  const wrong = check.options.filter((o) => !o.correct);
  if (!check.prompt.trim().endsWith('?'))
    problems.push('the prompt states a situation but asks nothing.');
  if (right.length !== 1 || wrong.length < 2)
    return [...problems, 'it needs one right option and at least two wrong ones.'];
  const best = right[0];
  for (const { id, label } of check.options) {
    const count = words(label).length;
    if (count < 3 || count > 30)
      problems.push(`${id} has ${count} words; use 3 to 30.`);
    if (argues.test(label))
      problems.push(`${id} argues for itself with "because" or "since".`);
    if (confesses.test(label))
      problems.push(`${id} admits its own flaw ("${confesses.exec(label)?.[0]}").`);
  }
  // Cutting a sentence down to a label left the rest of it in the feedback.
  const said = best.feedback.replace(/^Correct\.\s*/, '');
  const label = best.label.replace(/\.$/, '');
  if (
    said.toLowerCase().startsWith(label.toLowerCase()) &&
    /^(?:,|\s+(?:and|or|before|against|while|through|rather)\b)/.test(
      said.slice(label.length),
    )
  )
    problems.push(`${best.id} stops in the middle of its sentence.`);
  if (wrong.every((o) => absolute.test(o.label)) && !absolute.test(best.label))
    problems.push('only the wrong options use absolute words such as "every" or "immediately".');
  if (verdict(best.label) && !wrong.some((o) => verdict(o.label) === verdict(best.label)))
    problems.push(`the right option is the only "${verdict(best.label)}".`);
  const size = (o: { label: string }) => o.label.length;
  if (size(best) > 1.35 * Math.max(...wrong.map(size)))
    problems.push('the right option is much longer than the others.');
  if (size(best) < 0.65 * Math.min(...wrong.map(size)))
    problems.push('the right option is much shorter than the others.');
  if (parts(best.label) >= 2 && wrong.every((o) => parts(o.label) === 0))
    problems.push('only the right option lists several steps.');
  return problems;
}

type Lessons = { id: string; checks: Record<string, TeachingCheck> }[];

/** What a guesser can see without knowing anything: words, word pairs, length and place. */
function clues(options: { label: string }[], index: number): Set<string> {
  const text = options[index].label.toLowerCase();
  const said = text.match(/[a-z’'-]+/g) || [];
  const sizes = options.map((o) => o.label.length).sort((a, b) => a - b);
  const rank = sizes.indexOf(text.length);
  const usual = sizes[Math.floor(sizes.length / 2)];
  return new Set([
    ...said.map((word) => `word ${word}`),
    ...said.slice(1).map((word, i) => `pair ${said[i]} ${word}`),
    `first ${said[0]}`,
    `rank ${rank === 0 ? 'shortest' : rank === sizes.length - 1 ? 'longest' : 'middle'}`,
    `size ${Math.round(6 * Math.log(text.length / usual))}`,
    `place ${index}`,
    `comma ${text.includes(',')}`,
  ]);
}

/**
 * Share of questions answered by a guesser that knows no security. It never sees a prompt. It
 * counts which clues stand in right and wrong options of nine tenths of the lessons and then
 * guesses in the rest. Luck gives about 0.33. The questions published until December 2026 gave 0.95.
 */
export function wordGuesser(lessons: Lessons): { score: number; clues: [string, number, number][] } {
  const folds = 10;
  const entries = [...lessons]
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .flatMap(({ checks }, i) =>
      Object.values(checks).map(({ options }) => ({
        fold: i % folds,
        options: options.map((o, j) => ({ correct: o.correct, clues: clues(options, j) })),
      })),
    );
  const count = (chosen: typeof entries) => {
    const seen = new Map<string, [number, number]>();
    const total: [number, number] = [0, 0];
    for (const option of chosen.flatMap((entry) => entry.options)) {
      const side = option.correct ? 1 : 0;
      total[side] += 1;
      for (const clue of option.clues) {
        const pair = seen.get(clue) || [0, 0];
        pair[side] += 1;
        seen.set(clue, pair);
      }
    }
    return { seen, total };
  };
  let right = 0;
  for (let fold = 0; fold < folds; fold += 1) {
    const { seen, total } = count(entries.filter((entry) => entry.fold !== fold));
    const weigh = (found: Set<string>) =>
      [...found].reduce((sum, clue) => {
        const [wrong, good] = seen.get(clue) || [0, 0];
        if (wrong + good < 3) return sum;
        return sum + Math.log((good + 0.5) / (total[1] + 1)) - Math.log((wrong + 0.5) / (total[0] + 1));
      }, 0);
    for (const { options } of entries.filter((entry) => entry.fold === fold)) {
      const scores = options.map((option) => weigh(option.clues));
      if (options[scores.indexOf(Math.max(...scores))].correct) right += 1;
    }
  }
  const { seen } = count(entries);
  return {
    score: entries.length ? right / entries.length : 0,
    clues: [...seen].map(([clue, [wrong, good]]) => [clue, good, wrong + good]),
  };
}

/** What the questions must do together. */
export function bankProblems(lessons: Lessons): string[] {
  const problems: string[] = [];
  const seen = new Map<string, string>();
  const kinds = new Map<string, { total: number; longest: number; places: number[] }>();
  for (const lesson of lessons)
    for (const [kind, check] of Object.entries(lesson.checks)) {
      const count = kinds.get(kind) || { total: 0, longest: 0, places: [] };
      const best = check.options.findIndex((o) => o.correct);
      const sizes = check.options.map((o) => o.label.length);
      count.total += 1;
      count.longest += sizes[best] === Math.max(...sizes) ? 1 : 0;
      count.places[best] = (count.places[best] || 0) + 1;
      kinds.set(kind, count);
      for (const option of check.options) {
        const here = `${lesson.id}/${kind}`;
        const text = plainText(option.label);
        const earlier = seen.get(text);
        if (earlier && earlier !== here)
          problems.push(`${here} repeats an option of ${earlier}: "${option.label}".`);
        seen.set(text, here);
      }
    }
  for (const [kind, { total, longest, places }] of kinds) {
    if (longest / total > 0.45)
      problems.push(`the right ${kind} option is the longest in ${longest} of ${total}.`);
    for (const [place, count] of places.entries())
      if (count / total > 0.45)
        problems.push(`the right ${kind} option is number ${place + 1} in ${count} of ${total}.`);
  }
  return problems;
}
