// Step 9 checks the learner's component tests, not the app. It runs their test files against their
// own app, against the reference app (must pass), against four announced broken copies of the
// reference (each must fail) and against six unannounced ones, which only give a score.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bf, inWorkspace, projectDir, scratch, workspace } from './_helpers.mjs';

const MIN_TESTS = 6;

/** Each bug is one text replacement in the reference source (steps 1-8). Announced bugs must be caught. */
const BUGS = [
  {
    id: 'blank-title',
    title: 'your tests notice when a blank title is sent to the server',
    advice: 'Add a test that submits a blank title and expects no POST /tasks in your fake\'s list of requests.',
    file: 'src/NewTaskForm.jsx', find: 'if (!title.trim()) {', replace: 'if (false) {',
  },
  {
    id: 'no-rollback',
    title: 'your tests notice when a refused toggle is not rolled back',
    advice: 'Add a test where your fake answers the PATCH with a 500 and expect the checkbox to be unchecked again.',
    file: 'src/App.jsx', find: '      replaceTask(task);\n', replace: '',
  },
  {
    id: 'conflict-old-version',
    title: 'your tests notice when the save after a 409 still sends the old version',
    advice: 'Add a test that changes the task in your fake while the edit form is open, saves twice, and expects the second save to succeed.',
    file: 'src/EditTaskForm.jsx', find: 'setBase(latest);', replace: '',
  },
  {
    id: 'undo-local-only',
    title: 'your tests notice when Undo only puts the task back on screen',
    advice: 'Add a test that deletes a task, presses Undo, and expects POST /tasks/:id/restore (or the task restored in your fake).',
    file: 'src/App.jsx', find: 'const restored = await client.restoreTask(task.id);', replace: 'const restored = task;',
  },
];

/** Not announced in the step. `area` is the hint shown when the learner's suite misses one. */
const HIDDEN = [
  { id: 'error-as-empty', area: 'a list that fails to load (it must not look empty)', file: 'src/App.jsx', find: "if (!handled(error)) setList({ ...LOADING, phase: 'error', error: error.message });", replace: "if (!handled(error)) setList({ ...LOADING, phase: 'ready' });" },
  { id: 'ok-ignored', area: 'the client and error answers (response.ok)', file: 'src/api.js', find: 'if (!response.ok) {', replace: 'if (!response.ok && !data) {' },
  { id: 'filter-not-in-url', area: 'the filter in the address bar', file: 'src/App.jsx', find: '    writeStatus(value);\n', replace: '' },
  { id: 'load-more-replaces', area: '"Load more"', file: 'src/App.jsx', find: 'items: [...current.items, ...page.items.filter((task) => !current.items.some((item) => item.id === task.id))],', replace: 'items: page.items,' },
  { id: 'token-kept', area: 'signing out', file: 'src/api.js', find: '      } finally {\n        token = null;\n', replace: '      } finally {\n' },
  { id: 'stale-answer-wins', area: 'a slow answer for an old filter', file: 'src/App.jsx', find: 'return () => controller.abort();', replace: 'return () => {};' },
];

function testFiles(dir, base = 'test') {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return testFiles(path.join(dir, entry.name), `${base}/${entry.name}`);
    return /\.test\.(js|mjs)$/.test(entry.name) ? [`${base}/${entry.name}`] : [];
  });
}

const files = testFiles(inWorkspace('test'));
const describeFailure = (run) => (run.timedOut
  ? 'the run did not finish within 4 minutes. Does a test wait for something that never happens?'
  : `${run.fail || 'some'} failed${run.failed.length ? `: ${run.failed.slice(0, 5).map((name) => `"${name}"`).join(', ')}` : ''}${!run.failed.length && run.stderr ? `\n${run.stderr}` : ''}`);

// Temporary copies go to the system temp folder (or BOOTFORGE_SCRATCH), never into a repository.
const root = files.length ? scratch('bf-task-web-tests') : null;

/** The reference app: the starter with the solutions of steps 1 to 8 applied in order. */
function referenceSource() {
  const dir = path.join(root, 'reference');
  fs.cpSync(path.join(projectDir, 'starter'), dir, { recursive: true });
  for (const step of fs.readdirSync(path.join(projectDir, 'solutions')).sort().filter((name) => Number(name.slice(0, 2)) <= 8)) {
    fs.cpSync(path.join(projectDir, 'solutions', step), dir, { recursive: true });
  }
  return dir;
}

/** The learner's test/ (and their testing/ harness, or the starter's) next to a copy of the reference src/. */
function arena(name, reference, bug) {
  const dir = path.join(root, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'task-web-check', private: true, type: 'module' }));
  fs.cpSync(path.join(reference, 'src'), path.join(dir, 'src'), { recursive: true });
  fs.cpSync(inWorkspace('test'), path.join(dir, 'test'), { recursive: true });
  const harness = fs.existsSync(inWorkspace('testing')) ? inWorkspace('testing') : path.join(reference, 'testing');
  fs.cpSync(harness, path.join(dir, 'testing'), { recursive: true });
  if (bug) bf.applyPatch(dir, bug);
  return dir;
}

let runs = null;
if (files.length) {
  const reference = referenceSource();
  const jobs = [
    { id: 'own', dir: workspace },
    { id: 'correct' },
    ...BUGS.map((bug) => ({ id: bug.id, bug })),
    ...HIDDEN.map((bug) => ({ id: bug.id, bug, hidden: true })),
  ];
  const results = await bf.mapLimit(jobs, 4, async (job) => {
    let dir = job.dir;
    if (!dir) {
      try { dir = arena(job.id, reference, job.bug); } catch (error) { return { ...job, broken: error.message }; }
    }
    return { ...job, run: await bf.runTestSuite(dir, files, { timeout: 240_000 }) };
  });
  runs = new Map(results.map((result) => [result.id, result]));
}

const needFiles = () => assert.ok(files.length > 0, 'There are no test files yet. Put them in test/ with names that end in .test.mjs.');
const runOf = (id) => {
  const result = runs.get(id);
  if (result.broken) assert.fail(result.broken);
  return result.run;
};

test('test/ contains at least one *.test.mjs file', needFiles);

test('npm test passes against your own app', () => {
  needFiles();
  const run = runOf('own');
  assert.ok(run.ok, `Your tests do not pass against your own src/: ${describeFailure(run)}`);
});

test(`your tests pass against the reference app, and there are at least ${MIN_TESTS} of them`, () => {
  needFiles();
  const run = runOf('correct');
  assert.ok(run.ok, `Your tests fail against a correct app with the same contract, so they depend on something the steps do not promise (${describeFailure(run)}). Find elements by role and label, as the steps name them, and give the app your own fake fetch.`);
  assert.ok(run.pass >= MIN_TESTS, `Found ${run.pass} passing tests; write at least ${MIN_TESTS}.`);
});

for (const bug of BUGS) {
  test(bug.title, () => {
    needFiles();
    const run = runOf(bug.id);
    assert.ok(!run.timedOut, 'The run against a broken app did not finish within 4 minutes.');
    assert.ok(!run.ok, `Your tests still pass against an app with this bug. ${bug.advice}`);
  });
}

test('bonus: how many unannounced bugs your suite catches', (t) => {
  needFiles();
  const broken = HIDDEN.map((bug) => runs.get(bug.id)).find((result) => result.broken);
  if (broken) assert.fail(broken.broken);
  const caught = (bug) => !runs.get(bug.id).run.ok;
  const announced = BUGS.filter(caught).length;
  const hidden = HIDDEN.filter(caught).length;
  t.diagnostic(`Your suite catches ${announced + hidden} of ${BUGS.length + HIDDEN.length} bugs: ${announced} of ${BUGS.length} announced, ${hidden} of ${HIDDEN.length} unannounced.`);
  const missed = HIDDEN.filter((bug) => !caught(bug));
  if (missed.length) t.diagnostic(`Not caught yet: a bug in ${missed.map((bug) => bug.area).join('; a bug in ')}.`);
  else t.diagnostic('Every unannounced bug is caught.');
  if (process.env.BOOTFORGE_REQUIRE_ALL_MUTANTS === '1') {
    assert.equal(missed.length, 0, `The reference suite misses: ${missed.map((bug) => bug.id).join(', ')}.`);
  }
});
