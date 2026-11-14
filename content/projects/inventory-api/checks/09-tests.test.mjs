// Step 9 checks the learner's tests, not the app. It runs their test files against their own app,
// against the reference implementation (must pass), against copies of the reference with one announced
// bug each (must fail), and against copies with bugs the step does not name (a bonus score, as in task-api).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inWorkspace, workspace } from './_helpers.mjs';

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { applyPatch, makeScratch } = await import(pathToFileURL(path.resolve(projectDir, '..', '..', '..', 'tools', 'bf.mjs')).href);
// Temporary copies go to the system temp folder (or BOOTFORGE_SCRATCH), never into a repository. The
// scratch folder links BootForge's node_modules, so the copies can import express.
const { dir: scratch, remove } = makeScratch('bf-inventory-tests');
after(() => remove());

const MIN_TESTS = 8;

/** Each bug is one or two text replacements in the reference source. The validator proves each still applies. */
const ANNOUNCED = [
  {
    id: 'oversell',
    title: 'your tests notice when a shipment can take more than is available',
    advice: 'Add a test that ships more units than are available and expects a 409 (and unchanged stock).',
    patches: [{ file: 'src/stock.js', find: 'if (signed < 0 && have + signed < 0) throw insufficient(have, -signed);', replace: 'if (signed < 0 && have + signed < -1000000) throw insufficient(have, -signed);' }],
  },
  {
    id: 'expired-holds-count',
    title: 'your tests notice when expired reservations still hold stock',
    advice: 'Add a test that reserves everything, moves the injected clock past expiresAt, and expects another order to be able to reserve.',
    patches: [{ file: 'src/stock.js', find: "status = 'held' AND expires_at > ?\").get(productId, locationId, at).n;", replace: "status = 'held' AND ? IS NOT NULL\").get(productId, locationId, at).n;" }],
  },
  {
    id: 'double-reserve',
    title: 'your tests notice when a retried reservation reserves a second time',
    advice: 'Add a test that sends the same reservation (same orderRef) twice and expects the same id back and the stock reserved once.',
    patches: [
      { file: 'src/reservations.js', find: '      if (existing) {', replace: '      if (existing && false) {' },
      { file: 'src/db.js', find: 'CREATE UNIQUE INDEX reservations_one_hold', replace: 'CREATE INDEX reservations_one_hold' },
    ],
  },
  {
    id: 'page-boundary',
    title: 'your tests notice when paging repeats the last product of each page',
    advice: 'Add a test that pages through GET /products with a small limit and expects every product exactly once.',
    patches: [{ file: 'src/catalog.js', find: '(? IS NULL OR sku > ?)', replace: '(? IS NULL OR sku >= ?)' }],
  },
];

const HIDDEN = [
  {
    id: 'transfer-ignores-reservations',
    area: 'transfers (what a transfer may move)',
    patches: [
      { file: 'src/transfers.js', find: "import { available, insertMovement, insufficient, resolve } from './stock.js';", replace: "import { available, insertMovement, insufficient, reservedQty, resolve } from './stock.js';" },
      { file: 'src/transfers.js', find: 'const free = available(db, product.id, from.id, at);', replace: 'const free = available(db, product.id, from.id, at) + reservedQty(db, product.id, from.id, at);' },
    ],
  },
  {
    id: 'import-replay-reapplies',
    area: 'the CSV import (what a retry returns)',
    patches: [{ file: 'src/imports.js', find: '      if (stored) {', replace: '      if (stored && false) {' }],
  },
  {
    id: 'low-stock-boundary',
    area: 'the low-stock report (where the line is)',
    patches: [{ file: 'src/reports.js', find: 'WHERE on_hand <= reorder_point', replace: 'WHERE on_hand < reorder_point' }],
  },
];

function testFiles(dir, base = 'test') {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return testFiles(path.join(dir, entry.name), `${base}/${entry.name}`);
    return /\.test\.(js|mjs)$/.test(entry.name) ? [`${base}/${entry.name}`] : [];
  });
}
const files = testFiles(inWorkspace('test'));

/** Runs the learner's test files with `node --test` in `cwd`. Resolves to counts and failing test names. */
function runTests(cwd) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT; // Otherwise the child reports to this process instead of printing TAP.
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '--test', '--test-reporter=tap', ...files], { cwd, env, windowsHide: true });
    let output = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
    child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk; });
    const timer = setTimeout(() => child.kill('SIGKILL'), 240_000);
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      const count = (name) => Number(new RegExp(`^# ${name} (\\d+)$`, 'm').exec(output)?.[1] ?? 0);
      const failed = [...output.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((match) => match[1]).filter((name) => !files.some((file) => name.endsWith(path.basename(file))));
      resolve({ ok: code === 0, timedOut: signal === 'SIGKILL', pass: count('pass'), fail: count('fail'), failed: [...new Set(failed)], stderr: stderr.trim().slice(0, 600) });
    });
  });
}

const describeFailure = (run) => (run.timedOut
  ? 'the run did not finish within 4 minutes. Does every test close its server?'
  : `${run.fail || 'some'} failed${run.failed.length ? `: ${run.failed.slice(0, 5).map((name) => `"${name}"`).join(', ')}` : ''}${!run.failed.length && run.stderr ? `\n${run.stderr}` : ''}`);

/** The reference app: the starter with the solutions of steps 1 to 8 applied in order. */
let reference;
function referenceSource() {
  if (reference) return reference;
  const dir = path.join(scratch, 'reference');
  fs.cpSync(path.join(projectDir, 'starter'), dir, { recursive: true });
  for (const step of fs.readdirSync(path.join(projectDir, 'solutions')).sort().filter((name) => Number(name.slice(0, 2)) <= 8)) {
    fs.cpSync(path.join(projectDir, 'solutions', step), dir, { recursive: true });
  }
  reference = path.join(dir, 'src');
  return reference;
}

/** A folder with the learner's test/ next to a copy of the reference src/, with `bug` applied. */
function arena(name, bug) {
  const dir = path.join(scratch, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'inventory-api-check', private: true, type: 'module' }));
  fs.cpSync(referenceSource(), path.join(dir, 'src'), { recursive: true });
  fs.cpSync(inWorkspace('test'), path.join(dir, 'test'), { recursive: true });
  for (const change of bug?.patches ?? []) applyPatch(dir, change);
  return dir;
}

/** Runs every suite up front, a few at a time, so the slow part happens in parallel. */
async function runAll() {
  if (!files.length) return null;
  const jobs = [['own', () => workspace], ['correct', () => arena('correct')], ...[...ANNOUNCED, ...HIDDEN].map((bug) => [bug.id, () => arena(bug.id, bug)])];
  const results = {};
  const queue = [...jobs];
  const worker = async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const [id, prepare] = job;
      try { results[id] = await runTests(prepare()); } catch (error) { results[id] = { error: error.message }; }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return results;
}

const results = await runAll();
const result = (id) => {
  assert.ok(results, 'There are no test files yet. Put them in test/ with names that end in .test.js.');
  assert.ok(!results[id].error, results[id].error);
  return results[id];
};
const caughtBy = (bug) => !results[bug.id].error && !results[bug.id].ok && !results[bug.id].timedOut;

test('test/ contains at least one *.test.js file', () => {
  assert.ok(files.length > 0, 'There are no test files yet. Put them in test/ with names that end in .test.js.');
});

test('npm test passes against your own app', () => {
  const run = result('own');
  assert.ok(run.ok, `Your tests do not pass against your own src/: ${describeFailure(run)}`);
});

test(`your tests pass against the reference implementation, and there are at least ${MIN_TESTS} of them`, () => {
  const run = result('correct');
  assert.ok(run.ok, `Your tests fail against a correct implementation of the same API, so they depend on something this project does not promise (${describeFailure(run)}). Import only createApp from ../src/app.js and talk to the app over HTTP.`);
  assert.ok(run.pass >= MIN_TESTS, `Found ${run.pass} passing tests; write at least ${MIN_TESTS}.`);
});

for (const bug of ANNOUNCED) {
  test(bug.title, () => {
    const run = result(bug.id);
    assert.ok(!run.timedOut, 'The run against a broken implementation did not finish within 4 minutes. Give every fetch an AbortSignal.timeout and close the server in finally.');
    assert.ok(!run.ok, `Your tests still pass against an implementation with this bug. ${bug.advice}`);
  });
}

// The score never fails the step (unless BootForge's own validator asks for a full score, which proves
// that every hidden bug can be caught). It shows how far the suite reaches beyond the four named bugs.
test('bonus: how many unannounced bugs your suite catches', (t) => {
  result('correct');
  const broken = HIDDEN.find((bug) => results[bug.id].error);
  if (broken) assert.fail(results[broken.id].error);
  const announced = ANNOUNCED.filter(caughtBy).length;
  const hidden = HIDDEN.filter(caughtBy).length;
  const total = ANNOUNCED.length + HIDDEN.length;
  t.diagnostic(`Your suite catches ${announced + hidden} of ${total} bugs: ${announced} of ${ANNOUNCED.length} announced, ${hidden} of ${HIDDEN.length} unannounced.`);
  const missed = HIDDEN.filter((bug) => !caughtBy(bug));
  if (missed.length) t.diagnostic(`Not caught yet: a bug in ${missed.map((bug) => bug.area).join('; a bug in ')}.`);
  else t.diagnostic('Every unannounced bug is caught. That is a suite you can refactor behind.');
  if (process.env.BOOTFORGE_REQUIRE_ALL_MUTANTS === '1') {
    assert.equal(missed.length, 0, `The reference suite misses: ${missed.map((bug) => bug.id).join(', ')}.`);
  }
});
