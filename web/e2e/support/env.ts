/** Where the suite runs. scripts/run-e2e.mjs sets these; nothing here may name the real project. */
import fs from 'node:fs';
import path from 'node:path';

export const PROJECT_ID = 'demo-cissp-buddy';
/** Emulator addresses hard-coded in lib/learner/firebase.ts. Chromium maps them to the ports in use. */
export const APP_AUTH_ORIGIN = 'http://127.0.0.1:9099';
export const APP_FIRESTORE_ORIGIN = 'http://127.0.0.1:8080';
/** firestore.rules approves one account. The e2e copy approves accounts that start with this. */
export const LEARNER_PREFIX = 'e2e-learner-';

const required = (name: string) => {
  const value = process.env[name];
  if (!value)
    throw new Error(`${name} is not set. Start the suite with "npm run e2e".`);
  return value;
};
export const authEmulator = () =>
  `http://${required('FIREBASE_AUTH_EMULATOR_HOST')}`;
export const firestoreEmulator = () =>
  `http://${required('FIRESTORE_EMULATOR_HOST')}`;
/** Read the content the browser is served, so a stale checkout cannot hide a packaging mistake. */
export const siteFile = <T>(name: string): T =>
  JSON.parse(
    fs.readFileSync(path.join(required('E2E_SITE_DIR'), name), 'utf8'),
  ) as T;
