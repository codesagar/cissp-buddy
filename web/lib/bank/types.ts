/**
 * Extra practice questions for lessons. Each belongs to one unit of the course, but it is no check of that unit: its
 * answers stay apart from the course, see store.ts.
 */
export type BankQuestion = {
  id: string;
  /** The unit of the course that teaches it. */
  lessonId: string;
  /** The ideas it belongs to, as IDs of items.json. */
  items: string[];
  domainId: number;
  objective: string;
  difficulty: 'application' | 'analysis';
  tags: string[];
  /** The situation and, at its end, the question. */
  stem: string;
  options: string[];
  correctIndex: number;
  /** Why each option is right or wrong, in the order of the options. */
  explanations: string[];
  /** The mix-up behind each wrong option. Null for the right one. */
  misconceptions: (string | null)[];
  /** The words of the stem that settle the answer. */
  decisiveDetail: string;
  takeaway: string;
  hint: string;
  batch: number;
  /** Goes up when the text changes. A saved answer keeps the version it belongs to. */
  version: number;
  status: 'passed';
};
/** An idea behind the questions, as its authors listed it. The page shows only its name. */
export type BankItem = {
  id: string;
  name: string;
  domain: number;
  objective: string;
  /** How much the authors thought the idea matters. */
  class: 'must' | 'should' | 'ask' | 'covered';
  value: number;
  /** What was written for it: a unit of its own, or one line on the memory map of `lesson`, as `<lesson>--<idea>`. */
  card: string | null;
  /** The unit that taught it before. */
  lesson: string | null;
};
export type Bank = { questions: BankQuestion[]; items: BankItem[] };
/** One answer. */
export type BankAttempt = {
  id: string;
  questionId: string;
  version: number;
  /** The place of the chosen option. */
  selected: number;
  correct: boolean;
  /** The hint was open before the answer. */
  assisted: boolean;
  at: number;
};
