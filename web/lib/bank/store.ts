import type { BankAttempt } from './types.ts';

/**
 * Answers to the practice questions. They stay in this browser under a key of their own. Nothing here knows the course,
 * its reviews or the account, and nothing there reads this key, so a practice answer cannot change a review or a station.
 */
export const BANK_KEY = 'cissp-buddy:question-bank:v1';
export const BANK_VERSION = 1;
export type BankHistory = {
  version: typeof BANK_VERSION;
  /** In the order they were given. */
  attempts: BankAttempt[];
  /** Questions whose hint was opened and that wait for their answer, so that a reload does not forget it. */
  hinted: string[];
};
export const emptyHistory = (): BankHistory => ({ version: BANK_VERSION, attempts: [], hinted: [] });

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === 'string' && !!value;
const whole = (value: unknown, least: number): value is number => Number.isInteger(value) && (value as number) >= least;
/** An answer names one of the four options. Anything else that a copy holds is no answer. */
export const isAttempt = (value: unknown): value is BankAttempt =>
  object(value) &&
  text(value.id) &&
  text(value.questionId) &&
  whole(value.version, 1) &&
  whole(value.selected, 0) &&
  value.selected < 4 &&
  typeof value.correct === 'boolean' &&
  typeof value.assisted === 'boolean' &&
  typeof value.at === 'number' &&
  Number.isFinite(value.at);

/** The entries of one saved list that can be read. What is no list has none. */
function readable<T>(list: unknown, fits: (value: unknown) => value is T): { kept: T[]; damaged: boolean } {
  if (!Array.isArray(list)) return { kept: [], damaged: true };
  const kept = list.filter(fits);
  return { kept, damaged: kept.length < list.length };
}
/**
 * What was saved. Each part is read on its own, so a damaged one does not take the others with it. `damaged` says that
 * some of it could not be read; every answer that can be read is kept.
 */
export function readHistory(raw: string | null): { history: BankHistory; damaged: boolean } {
  if (raw === null) return { history: emptyHistory(), damaged: false };
  try {
    const value: unknown = JSON.parse(raw);
    // Another version number means another format. A number that cannot be read is only one more damaged part.
    if (!object(value) || (typeof value.version === 'number' && value.version !== BANK_VERSION))
      return { history: emptyHistory(), damaged: true };
    const attempts = readable(value.attempts, isAttempt),
      hinted = readable(value.hinted, text);
    return {
      history: { version: BANK_VERSION, attempts: attempts.kept, hinted: hinted.kept },
      damaged: value.version !== BANK_VERSION || attempts.damaged || hinted.damaged,
    };
  } catch {
    return { history: emptyHistory(), damaged: true };
  }
}
/** Two tabs can answer at the same time, so their answers are joined. One ID is one answer. */
export function joinAttempts(saved: BankAttempt[], mine: BankAttempt[]): BankAttempt[] {
  const known = new Set(saved.map(({ id }) => id));
  const missing = mine.filter(({ id }) => !known.has(id));
  return missing.length ? [...saved, ...missing].sort((a, b) => a.at - b.at) : saved;
}

type Shelf = Pick<Storage, 'getItem' | 'setItem'>;
/** `kept` is false when this browser does not store answers, so that the page can say so. */
export type BankSnapshot = {
  history: BankHistory;
  kept: boolean;
  /** Some of what is stored cannot be read, and there is no space to set it aside. Nothing is written over it. */
  crowded?: boolean;
};
/** The answers of this browser. `shelf` may throw: some browsers block their storage. */
export function openBankStore(shelf: () => Shelf, now: () => number = Date.now) {
  let current: BankSnapshot = { history: emptyHistory(), kept: true };
  // What the key held when it was last read or written. Undefined before the first look.
  let last: string | null | undefined;
  // A damaged copy that was read, and whether it is set aside already.
  let damagedRaw: string | null = null,
    aside = false;
  const listeners = new Set<() => void>();
  /** Takes in what is stored, also by another tab. False when the storage must not be written to. */
  const refresh = (): boolean => {
    try {
      const raw = shelf().getItem(BANK_KEY);
      if (raw === last) return true;
      // What can be read shows at once, whatever becomes of the rest. A damaged copy is read only once.
      if (raw === null || raw !== damagedRaw) {
        const { history, damaged } = readHistory(raw);
        const attempts = joinAttempts(history.attempts, current.history.attempts);
        current = { history: { ...history, attempts }, kept: current.kept };
        damagedRaw = damaged ? raw : null;
        aside = false;
        if (!damaged) {
          last = raw;
          return true;
        }
      }
      // A damaged copy is set aside before anything is written over it.
      try {
        if (!aside) shelf().setItem(`${BANK_KEY}:damaged:${now()}`, raw!);
        aside = true;
        const clean = JSON.stringify(current.history);
        shelf().setItem(BANK_KEY, clean);
        last = clean;
        damagedRaw = null;
        current = { history: current.history, kept: current.kept };
        return true;
      } catch {
        if (!current.crowded) current = { ...current, crowded: true };
        return false;
      }
    } catch {
      return false;
    }
  };
  const change = (next: (history: BankHistory) => BankHistory) => {
    let kept = refresh();
    const history = next(current.history);
    if (kept)
      try {
        const raw = JSON.stringify(history);
        shelf().setItem(BANK_KEY, raw);
        last = raw;
      } catch {
        kept = false;
      }
    current = { ...current, history, kept };
    listeners.forEach((tell) => tell());
  };
  refresh();
  return {
    /** The same object until something changes. */
    read: () => current,
    listen: (tell: () => void) => {
      listeners.add(tell);
      return () => void listeners.delete(tell);
    },
    /** Another tab has saved something. */
    changedElsewhere() {
      refresh();
      listeners.forEach((tell) => tell());
    },
    openHint: (questionId: string) =>
      change((history) =>
        history.hinted.includes(questionId) ? history : { ...history, hinted: [...history.hinted, questionId] },
      ),
    /** Saves an answer. Whether it was assisted follows from the hint. An ID that is saved already stays as it is. */
    answer(given: Omit<BankAttempt, 'assisted' | 'at'>): BankAttempt {
      let saved = { ...given, assisted: false, at: now() };
      change((history) => {
        saved.assisted = history.hinted.includes(given.questionId);
        const attempts = joinAttempts(history.attempts, [saved]);
        saved = attempts.find(({ id }) => id === given.id)!;
        return { ...history, attempts, hinted: history.hinted.filter((id) => id !== given.questionId) };
      });
      return saved;
    },
  };
}
export type BankStore = ReturnType<typeof openBankStore>;
