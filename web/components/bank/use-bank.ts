'use client';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { questionsOf } from '../../lib/bank/lessons.ts';
import { loadBank } from '../../lib/bank/load.ts';
import { BANK_KEY, openBankStore } from '../../lib/bank/store.ts';
import type { Bank } from '../../lib/bank/types.ts';

/** One for the page, so that answers last from view to view even where the browser keeps nothing. */
export const bankStore = openBankStore(() => window.localStorage);
/** The page with the practice questions of one lesson. */
export const practiceLink = (lessonId: string) => `#/practice/bank/${lessonId}`;
/** The saved answers, also those that another tab saves meanwhile. */
export function useBankHistory() {
  const snapshot = useSyncExternalStore(bankStore.listen, bankStore.read, bankStore.read);
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if (event.key === BANK_KEY || event.key === null) bankStore.changedElsewhere();
    };
    window.addEventListener('storage', changed);
    return () => window.removeEventListener('storage', changed);
  }, []);
  return snapshot;
}
export function useBank() {
  const [bank, setBank] = useState<Bank | null>(null),
    [failed, setFailed] = useState(false),
    [tries, setTries] = useState(0);
  useEffect(() => {
    let open = true;
    loadBank().then(
      (loaded) => open && setBank(loaded),
      () => open && setFailed(true),
    );
    return () => {
      open = false;
    };
  }, [tries]);
  const retry = () => {
    setFailed(false);
    setTries((n) => n + 1);
  };
  return { bank, failed, retry };
}
/** The way from a lesson to its practice questions. Undefined while there are none; a lesson never waits for them. */
export function usePracticeOf(lessonId: string) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let open = true;
    loadBank().then(
      ({ questions }) => open && setCount(questionsOf(questions, lessonId).length),
      () => undefined,
    );
    return () => {
      open = false;
    };
  }, [lessonId]);
  return count ? { href: practiceLink(lessonId), count } : undefined;
}
