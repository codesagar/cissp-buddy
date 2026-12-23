/**
 * Drive the built site as a learner would: production build, real sign-in and real saving, all
 * against local emulators.
 *
 *   run-e2e.mjs [journeys] [browsers] [lessons] [smoke] [--site=DIR] [Playwright options]
 *
 * With no suite named, all but `browsers` run. That one repeats the journeys in Firefox and in
 * WebKit, the engine of Safari, and needs both: npx playwright install firefox webkit. --site tests an existing build made with
 * --base=/cissp-buddy/. With E2E_BASE_URL set, only the smoke suite runs, against that address.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from './static-server.mjs';

const webRoot = fileURLToPath(new URL('../', import.meta.url));
const repositoryRoot = path.join(webRoot, '..');
const output = path.join(webRoot, 'outputs/e2e');
/** GitHub Pages serves the course under this path, so the suite does too. */
const base = '/cissp-buddy/';
const projects = {
  journeys: ['desktop', 'phone'],
  browsers: ['firefox', 'iphone'],
  lessons: ['lessons'],
  smoke: ['smoke'],
};
const require = createRequire(import.meta.url);
const packageFile = (name, file) =>
  path.join(path.dirname(require.resolve(`${name}/package.json`)), file);
const playwright = packageFile('@playwright/test', 'cli.js');
const firebase = packageFile('firebase-tools', 'lib/bin/firebase.js');

const given = process.argv.slice(2);
const live = process.env.E2E_BASE_URL;
const existing = given.find((argument) => argument.startsWith('--site='))?.slice('--site='.length);
const site = path.resolve(webRoot, existing || 'outputs/e2e/site');
const requested = given.filter((argument) => projects[argument]);
const extra = given.filter((argument) => !projects[argument] && !argument.startsWith('--site='));
const suites = requested.length ? requested : live ? ['smoke'] : ['journeys', 'lessons', 'smoke'];
if (live && suites.some((suite) => suite !== 'smoke')) {
  console.error('E2E_BASE_URL is for the smoke suite only; the other suites need the emulators.');
  process.exit(2);
}

const run = (command, args, options = {}) =>
  new Promise((resolve) => {
    const child = spawn(command, args, { cwd: webRoot, stdio: 'inherit', ...options });
    child.on('error', (error) => (console.error(error.message), resolve(1)));
    child.on('exit', (code) => resolve(code ?? 1));
  });
const freePorts = async (count) => {
  const servers = await Promise.all(
    Array.from(
      { length: count },
      () =>
        new Promise((resolve, reject) => {
          const server = net.createServer();
          server.once('error', reject);
          server.listen(0, '127.0.0.1', () => resolve(server));
        }),
    ),
  );
  const ports = servers.map((server) => server.address().port);
  await Promise.all(servers.map((server) => new Promise((done) => server.close(done))));
  return ports;
};
const quote = (value) => `'${value.replaceAll("'", "'\\''")}'`;
const test = [
  playwright,
  'test',
  ...suites.flatMap((suite) => projects[suite]).map((name) => `--project=${name}`),
  ...extra,
];

/** The published rules, with test learners approved in place of the owner. */
function writeEmulatorConfiguration([auth, firestore, websocket, hub, logging]) {
  const rules = fs.readFileSync(path.join(repositoryRoot, 'firestore.rules'), 'utf8');
  const assignment = "let approvedUid = 'OWNER_UID_NOT_CONFIGURED';";
  if (rules.split(assignment).length !== 2)
    throw new Error('firestore.rules must hold exactly one owner assignment.');
  fs.writeFileSync(
    path.join(output, 'firestore.rules'),
    rules.replace(
      assignment,
      // A function, because "$'" in a replacement string would paste in the rest of the file.
      () =>
        "let approvedUid = uid.matches('^e2e-learner-[a-z0-9-]+$') ? uid : 'OWNER_UID_NOT_CONFIGURED';",
    ),
  );
  const host = '127.0.0.1';
  const file = path.join(output, 'firebase.json');
  fs.writeFileSync(
    file,
    JSON.stringify(
      {
        firestore: { rules: 'firestore.rules' },
        emulators: {
          auth: { host, port: auth },
          firestore: { host, port: firestore, websocketPort: websocket },
          hub: { host, port: hub },
          logging: { host, port: logging },
          ui: { enabled: false },
          singleProjectMode: true,
        },
      },
      null,
      2,
    ),
  );
  return file;
}

if (live) process.exit(await run(process.execPath, test));

fs.mkdirSync(output, { recursive: true });
if (!existing) {
  const vite = packageFile('vite', 'bin/vite.js');
  const built = await run(process.execPath, [
    vite,
    'build',
    `--base=${base}`,
    `--outDir=${site}`,
    '--logLevel=warn',
  ]);
  if (built) process.exit(built);
}
const server = await startStaticServer(site, { base });
const env = { ...process.env, E2E_BASE_URL: server.baseUrl, E2E_SITE_DIR: site };
let status;
if (suites.every((suite) => suite === 'smoke')) {
  status = await run(process.execPath, test, { env });
} else {
  const java21 = '/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home';
  if (!env.JAVA_HOME && fs.existsSync(java21)) env.JAVA_HOME = java21;
  const ports = await freePorts(5);
  // Only Chromium can send the app's fixed emulator addresses to other ports.
  if (suites.includes('browsers')) ports.splice(0, 2, 9099, 8080);
  const configuration = writeEmulatorConfiguration(ports);
  status = await run(
    process.execPath,
    [
      firebase,
      'emulators:exec',
      '--project=demo-cissp-buddy',
      `--config=${configuration}`,
      '--only=auth,firestore',
      `cd ${quote(webRoot)} && ${[process.execPath, ...test].map(quote).join(' ')}`,
    ],
    // The emulator writes its own logs to the working directory.
    { cwd: output, env },
  );
}
await server.close();
process.exitCode = status;
