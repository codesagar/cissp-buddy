import type { Dataset } from './cloud-store';

/**
 * Progress of somebody who has not signed in, or whose account cannot save here. It stays in this
 * browser. Signing in moves it to the account; see carry-over.ts.
 */
export const visitorKey = (dataset: Dataset) => `cissp-buddy:visitor:${dataset}:v1`;

export function readVisitor<T>(dataset: Dataset, validate: (raw: unknown) => T): T | null {
  const key = visitorKey(dataset);
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return validate(JSON.parse(raw));
  } catch {
    // Set a damaged copy aside instead of writing over it.
    try {
      if (raw) {
        window.localStorage.setItem(`${key}:damaged`, raw);
        window.localStorage.removeItem(key);
      }
    } catch {
      // This browser blocks storage; progress lasts as long as the page.
    }
    return null;
  }
}
/** False when this browser does not keep anything, so the page can say so. */
export function writeVisitor(dataset: Dataset, state: unknown): boolean {
  try {
    window.localStorage.setItem(visitorKey(dataset), JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
export function clearVisitor(dataset: Dataset) {
  try {
    window.localStorage.removeItem(visitorKey(dataset));
  } catch {
    // Nothing was kept.
  }
}
