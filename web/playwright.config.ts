import fs from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

/** Start these suites with scripts/run-e2e.mjs, which provides the site and the emulators. */
const ci = !!process.env.GITHUB_ACTIONS;
const preinstalled = '/opt/pw-browsers/chromium';
// Relative addresses resolve inside the course's own path, so the address must end with a slash.
const baseURL = process.env.E2E_BASE_URL?.replace(/\/*$/, '/');
// The app names its emulators by fixed address; the suite runs them on free ports. Every other
// name fails to resolve, so a request that slips past interception still cannot leave.
const port = (name: string) => process.env[name]?.split(':').at(-1);
const local = process.env.FIRESTORE_EMULATOR_HOST
  ? [
      `--host-resolver-rules=${[
        `MAP 127.0.0.1:9099 127.0.0.1:${port('FIREBASE_AUTH_EMULATOR_HOST')}`,
        `MAP 127.0.0.1:8080 127.0.0.1:${port('FIRESTORE_EMULATOR_HOST')}`,
        'MAP 127.0.0.1 127.0.0.1',
        'MAP * ~NOTFOUND',
      ].join(', ')}`,
      // A proxy would look names up itself.
      '--no-proxy-server',
    ]
  : [];
const executablePath = fs.existsSync(preinstalled) ? preinstalled : undefined;
/** Firefox and WebKit cannot remap ports, so run-e2e.mjs gives them the fixed ones the app names. */
const elsewhere = {
  launchOptions: {},
  // Nothing listens there, so a request that slips past interception cannot leave.
  proxy: { server: 'http://127.0.0.1:9', bypass: '127.0.0.1' },
};
const desktop = {
  ...devices['Desktop Chrome'],
  viewport: { width: 1280, height: 800 },
};
const phone = {
  ...devices['Pixel 7'],
  viewport: { width: 390, height: 844 },
  screen: { width: 390, height: 844 },
};

export default defineConfig({
  testDir: './e2e',
  outputDir: './outputs/e2e/results',
  fullyParallel: true,
  forbidOnly: ci,
  workers: Number(process.env.E2E_WORKERS || 2),
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 7_000 },
  reporter: [
    ['list'],
    ['html', { outputFolder: './outputs/e2e/report', open: 'never' }],
    ...(ci ? ([['github']] as const) : []),
  ],
  use: {
    baseURL,
    actionTimeout: 7_000,
    navigationTimeout: 15_000,
    trace: 'off',
    screenshot: 'only-on-failure',
    launchOptions: { executablePath, args: local },
  },
  projects: [
    { name: 'desktop', testMatch: 'journeys/**/*.spec.ts', use: desktop },
    { name: 'phone', testMatch: 'journeys/**/*.spec.ts', use: phone },
    {
      name: 'firefox',
      testMatch: 'journeys/**/*.spec.ts',
      use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 }, ...elsewhere },
    },
    // The engine inside Safari, at the size and with the touch input of an iPhone.
    {
      name: 'iphone',
      testMatch: 'journeys/**/*.spec.ts',
      use: { ...devices['iPhone 15'], ...elsewhere },
    },
    { name: 'lessons', testMatch: 'lessons.spec.ts', use: desktop, timeout: 240_000 },
    { name: 'smoke', testMatch: 'smoke.spec.ts', use: desktop },
  ],
});
