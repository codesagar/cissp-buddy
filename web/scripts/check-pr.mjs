/** Everything a pull request must pass. Each part also runs alone with the command shown. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = fileURLToPath(new URL('../', import.meta.url));
const logs = path.join(webRoot, 'outputs/check-pr');
const parts = [
  ['typecheck', 'types agree'],
  ['lint', 'code rules'],
  ['test', 'unit tests'],
  ['test:cloud', 'account and database rules'],
  ['qa:final', 'content, rendering and both production builds'],
  ['e2e', 'a learner can use the built course'],
];
const tail = (file, lines) => fs.readFileSync(file, 'utf8').trimEnd().split('\n').slice(-lines).join('\n');

fs.rmSync(logs, { recursive: true, force: true });
fs.mkdirSync(logs, { recursive: true });
const results = [];
for (const [script, purpose] of parts) {
  const log = path.join(logs, `${script.replace(':', '-')}.log`);
  const started = Date.now();
  process.stdout.write(`npm run ${script} (${purpose}) … `);
  const code = await new Promise((resolve) => {
    const output = fs.openSync(log, 'w');
    const child = spawn('npm', ['run', script], { cwd: webRoot, stdio: ['ignore', output, output] });
    child.on('error', () => resolve(1));
    child.on('exit', (status) => resolve(status ?? 1));
  });
  const seconds = Math.round((Date.now() - started) / 1000);
  console.log(`${code ? 'FAILED' : 'passed'} in ${seconds}s`);
  if (code) console.log(`\n${tail(log, 60)}\n`);
  results.push({ script, code, seconds, log });
}

const failed = results.filter(({ code }) => code);
console.log('\nPull request checks');
for (const { script, code, seconds } of results)
  console.log(`  ${code ? 'FAILED' : 'passed'}  npm run ${script}  (${seconds}s)`);
if (failed.length) {
  console.log(`\n${failed.length} of ${results.length} failed. Do not open the pull request yet. Full output:`);
  for (const { log } of failed) console.log(`  ${path.relative(process.cwd(), log)}`);
  process.exitCode = 1;
} else console.log('\nAll checks passed.');
