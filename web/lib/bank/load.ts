import type { Bank } from './types.ts';

let opening: Promise<Bank> | null = null;
/** All practice questions and their ideas, fetched once and only when a page needs them. A failed try is not remembered. */
export function loadBank(): Promise<Bank> {
  opening ??= Promise.all([import('../data/bank/questions.json'), import('../data/bank/items.json')]).then(
    ([questions, items]) => ({ questions: questions.default, items: items.default }) as Bank,
    (error) => {
      opening = null;
      throw error;
    },
  );
  return opening;
}
