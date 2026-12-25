import { randomUUID } from 'node:crypto';
import { expect, test as base } from '@playwright/test';
import type { BrowserContext, Page, Request, Route } from '@playwright/test';
import {
  APP_AUTH_ORIGIN,
  authEmulator,
  firestoreEmulator,
  LEARNER_PREFIX,
  PROJECT_ID,
} from './env.ts';
import { gapiStub } from './gapi-stub.ts';
import { withoutLostConnection } from './lost-connection.ts';

export { expect };
export type Learner = { uid: string; email: string; name: string };
/** Everything that went wrong in the browser, whether or not the learner could see it. */
export type Problems = string[];

const isLocal = (url: URL) =>
  !/^(https?|wss?):$/.test(url.protocol) || url.hostname === '127.0.0.1';

/** The page a request comes from. Firefox can send one before its window is known to the test. */
function asker(request: Request) {
  try {
    return request.frame().url();
  } catch {
    return request.headers().referer || '';
  }
}
/** WebKit's words for a request to the database that ended because its page was left. */
const cutOff =
  /127\.0\.0\.1:8080\/google\.firestore\.v1\.Firestore\/(Listen|Write)\/channel\S* due to access control checks\.$/;

/** Give the browser the emulator configuration and nothing outside this machine. */
export async function guard(
  context: BrowserContext,
  problems: Problems,
  ownerUid: string,
) {
  await context.route((url) => !isLocal(url), async (route: Route) => {
    const request = route.request();
    const url = request.url();
    if (url.startsWith('https://apis.google.com/js/api.js'))
      return route.fulfill({ contentType: 'text/javascript', body: gapiStub });
    // The emulator's own account chooser links decorative styles and fonts.
    if (!request.isNavigationRequest() && asker(request).startsWith(`${APP_AUTH_ORIGIN}/`))
      return route.fulfill({
        // WebKit reports a stylesheet that does not say it is one.
        contentType: request.resourceType() === 'stylesheet' ? 'text/css' : 'text/plain',
        body: '',
      });
    problems.push(`The app tried to reach ${url}`);
    return route.abort();
  });
  await context.route('**/firebase-config.json', (route) =>
    route.fulfill({
      json: {
        enabled: true,
        firebase: {
          apiKey: 'e2e-local-only',
          authDomain: `${PROJECT_ID}.firebaseapp.com`,
          projectId: PROJECT_ID,
          appId: '1:1:web:e2e',
        },
        ownerUid,
        emulators: true,
      },
    }),
  );
  context.on('page', (page) => watch(page, problems));
}
export function watch(page: Page, problems: Problems) {
  let leaving = false;
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.url().split('#')[0] === page.url().split('#')[0])
      leaving = true;
  });
  page.on('load', () => (leaving = false));
  page.on('pageerror', (error) => {
    if (leaving && cutOff.test(error.message)) return;
    problems.push(`Uncaught error at ${page.url()}: ${error.message}`);
  });
  page.on('console', (message) => {
    if (message.type() === 'error')
      problems.push(`Console error at ${page.url()}: ${message.text()}`);
  });
  page.on('response', (response) => {
    if (response.status() >= 400)
      problems.push(`HTTP ${response.status()} for ${response.url()}`);
  });
  page.on('crash', () => problems.push(`The page crashed at ${page.url()}`));
}

/** Add a Google account to the emulator. The account chooser then offers it by name. */
export async function createLearner(prefix = LEARNER_PREFIX): Promise<Learner> {
  const id = randomUUID().slice(0, 12);
  const learner = {
    uid: `${prefix}${id}`,
    email: `learner-${id}@example.test`,
    name: `Learner ${id}`,
  };
  const response = await fetch(
    `${authEmulator()}/identitytoolkit.googleapis.com/v1/projects/${PROJECT_ID}/accounts:batchCreate`,
    {
      method: 'POST',
      headers: {
        Authorization: 'Bearer owner',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        users: [
          {
            localId: learner.uid,
            email: learner.email,
            emailVerified: true,
            displayName: learner.name,
            providerUserInfo: [
              {
                providerId: 'google.com',
                rawId: id,
                email: learner.email,
                displayName: learner.name,
              },
            ],
          },
        ],
      }),
    },
  );
  const result = (await response.json()) as { error?: unknown[] };
  if (!response.ok || result.error?.length)
    throw new Error(`The Auth emulator refused an account: ${JSON.stringify(result)}`);
  return learner;
}
/** The learner's own path: the card at the top right, then the account in Google's window. */
export async function signIn(page: Page, learner: Learner) {
  const google = page.getByRole('button', { name: 'Sign in with Google' });
  const open = page.getByRole('button', { name: 'Sign in', exact: true });
  await expect(google.or(open).first()).toBeVisible();
  if (!(await google.isVisible())) await open.click();
  const chooser = page.waitForEvent('popup');
  await google.click();
  const popup = await chooser;
  const closed = popup.waitForEvent('close');
  await popup.locator('.js-reuse-account', { hasText: learner.email }).click();
  await closed;
}
/** From Settings. The page loads again, so that nothing of the account stays in it. */
export async function signOut(page: Page) {
  const loaded = page.waitForEvent('load');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await loaded;
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
}
/** Read what the database holds, independently of what the page says. */
export async function savedRecords(
  learner: Learner,
  collection: 'courseUnits' | 'courseAttempts' | 'state',
) {
  const response = await fetch(
    `${firestoreEmulator()}/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${learner.uid}/${collection}?pageSize=300`,
    { headers: { Authorization: 'Bearer owner' } },
  );
  if (!response.ok) throw new Error(`Firestore answered ${response.status}`);
  const { documents = [] } = (await response.json()) as {
    documents?: { name: string; fields: Record<string, unknown> }[];
  };
  return documents;
}

export const test = base.extend<{
  problems: Problems;
  learner: Learner;
  /** A signed-in learner on Today. */
  course: Page;
  /** Somebody who has not signed in, on Today. For what needs no account, so the test database stays out of it. */
  visitor: Page;
}>({
  // oxlint-disable-next-line no-empty-pattern -- Playwright reads which fixtures are wanted from this pattern.
  problems: async ({}, provide) => {
    const problems: Problems = [];
    await provide(problems);
    const left = withoutLostConnection(problems);
    // Stays visible in the report, so a database that keeps doing this is noticed.
    if (left.length < problems.length)
      test.info().annotations.push({ type: 'the test database lost a connection' });
    expect(left, 'Nothing failed quietly in the browser').toEqual([]);
  },
  // oxlint-disable-next-line no-empty-pattern -- As above.
  learner: async ({}, provide) => provide(await createLearner()),
  context: async ({ context, problems, learner }, provide) => {
    await guard(context, problems, learner.uid);
    await provide(context);
  },
  course: async ({ page, learner }, provide) => {
    await page.goto('./');
    await signIn(page, learner);
    await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible();
    await provide(page);
  },
  visitor: async ({ page }, provide) => {
    await page.goto('./');
    await expect(page.getByRole('heading', { name: 'Today', level: 1 })).toBeVisible();
    await provide(page);
  },
});
