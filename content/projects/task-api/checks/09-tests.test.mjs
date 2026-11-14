// Step 9 checks the learner's tests, not the app. It runs their test files against their own app,
// against the reference implementation (must pass), against four announced broken copies of the
// reference (each must fail), and against six unannounced ones, which only give a score.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inWorkspace, workspace } from './_helpers.mjs';

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(projectDir, '..', '..', '..');
const { applyPatch, makeScratch, mapLimit, runTestSuite } = await import(pathToFileURL(path.join(repo, 'tools', 'bf.mjs')).href);

const MIN_TESTS = 6;

/** Each bug is one text replacement in the reference source. Announced bugs must be caught to pass. */
const BUGS = [
  {
    id: 'blank-title',
    title: 'your tests notice when a blank title is accepted',
    advice: 'Add a test that sends POST /tasks with a blank title and expects a 422.',
    file: 'src/validation.js',
    find: "if (typeof body.title !== 'string' || !body.title.trim()) fail('title', 'Title is required.');",
    replace: "if (typeof body.title !== 'string') fail('title', 'Title is required.');",
    // The schema's CHECK would turn the blank title into a 500, so the broken app stores a placeholder instead.
    also: { file: 'src/validation.js', find: 'else clean.title = body.title.trim();', replace: "else clean.title = body.title.trim() || '(untitled)';" },
  },
  {
    id: 'stale-version',
    title: 'your tests notice when a PATCH with an old version overwrites newer data',
    advice: 'Add a test that patches a task twice with the same version and expects the second answer to be a 409.',
    file: 'src/routes.js',
    find: 'const updated = version === current.version ? updateTask(db, ownerOf(req), current.id, version, changes, now()) : null;',
    replace: 'const updated = updateTask(db, ownerOf(req), current.id, current.version, changes, now());',
  },
  {
    id: 'no-ownership',
    title: "your tests notice when one user can read another user's task",
    advice: "Add a test with two signed-in users where the second asks for the first user's task and expects a 404.",
    file: 'src/tasks.js',
    find: "const VISIBLE = 'owner_id IS ? AND deleted_at IS NULL';",
    replace: "const VISIBLE = '(owner_id IS ? OR 1 = 1) AND deleted_at IS NULL';",
  },
  {
    id: 'deleted-listed',
    title: 'your tests notice when a deleted task still shows up in GET /tasks',
    advice: 'Add a test that deletes a task and then expects GET /tasks not to include it.',
    file: 'src/tasks.js',
    find: 'const where = [VISIBLE];',
    replace: "const where = ['owner_id IS ?'];",
  },
];

/** Not announced in the step. `area` is the hint shown when the learner's suite misses one. */
const HIDDEN = [
  {
    id: 'cursor-skips-row', area: 'cursor pages (a row goes missing between two pages)',
    file: 'src/tasks.js', find: 'const last = items.at(-1);', replace: 'const last = rows[limit] ?? items.at(-1);',
  },
  {
    id: 'null-ignored', area: 'PATCH with null (clearing a field)',
    file: 'src/validation.js', find: 'if (body.dueDate !== undefined) {', replace: 'if (body.dueDate !== undefined && body.dueDate !== null) {',
  },
  {
    id: 'version-not-bumped', area: 'versions after an update',
    file: 'src/tasks.js', find: "const sets = ['version = version + 1', 'updated_at = ?'];", replace: "const sets = ['version = version', 'updated_at = ?'];",
  },
  {
    id: 'forbidden-not-404', area: "the status code for another user's task",
    file: 'src/routes.js',
    find: 'const task = getTask(db, ownerOf(req), idOf(req));',
    replace: "const task = getTask(db, ownerOf(req), idOf(req)); if (!task && db.prepare('SELECT 1 FROM tasks WHERE id = ? AND deleted_at IS NULL').get(idOf(req))) throw new ApiError(403, 'forbidden', 'This task belongs to someone else.');",
  },
  {
    id: 'deleted-readable', area: 'reading a deleted task by its id',
    file: 'src/tasks.js', find: 'const row = db.prepare(`SELECT * FROM tasks WHERE id = ? AND ${VISIBLE}`).get(id, ownerId);', replace: "const row = db.prepare('SELECT * FROM tasks WHERE id = ? AND owner_id IS ?').get(id, ownerId);",
  },
  {
    id: 'expired-session', area: 'sessions after they expire',
    file: 'src/auth.js', find: 'if (!session || session.expires_at <= now()) {', replace: 'if (!session) {',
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

const describeFailure = (run) => (run.timedOut
  ? 'the run did not finish within 2 minutes. Does every test close its server?'
  : `${run.fail || 'some'} failed${run.failed.length ? `: ${run.failed.slice(0, 5).map((name) => `"${name}"`).join(', ')}` : ''}${!run.failed.length && run.stderr ? `\n${run.stderr}` : ''}`);

// Temporary copies go to the system temp folder (or BOOTFORGE_SCRATCH), never into a repository.
const scratch = makeScratch('bf-task-api-tests');
after(() => scratch.remove());

/**
 * The reference app: the starter with every step's solution applied in order. It includes the steps
 * after this one (projects, step 11), so a suite that later grows tests for them still passes against
 * it when `bf check` re-runs this step; the /tasks routes behave the same with or without them.
 */
function referenceSource() {
  const dir = path.join(scratch.dir, 'reference');
  fs.cpSync(path.join(projectDir, 'starter'), dir, { recursive: true });
  const steps = fs.readdirSync(path.join(projectDir, 'solutions')).sort();
  for (const step of steps) fs.cpSync(path.join(projectDir, 'solutions', step), dir, { recursive: true });
  return path.join(dir, 'src');
}

/** A directory with the learner's test/ next to an implementation of src/ (null when a patch no longer applies). */
function arena(name, reference, bug) {
  const dir = path.join(scratch.dir, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'task-api-check', private: true, type: 'module' }));
  fs.cpSync(reference, path.join(dir, 'src'), { recursive: true });
  fs.cpSync(inWorkspace('test'), path.join(dir, 'test'), { recursive: true });
  if (bug) {
    applyPatch(dir, bug);
    if (bug.also) applyPatch(dir, bug.also);
  }
  return dir;
}

// All runs start together (four at a time), and each test below waits for its own result.
let runs = null;
if (files.length) {
  const reference = referenceSource();
  const jobs = [
    { id: 'own', dir: workspace },
    { id: 'correct' },
    ...BUGS.map((bug) => ({ id: bug.id, bug })),
    ...HIDDEN.map((bug) => ({ id: bug.id, bug, hidden: true })),
  ];
  const results = await mapLimit(jobs, 4, async (job) => {
    let dir = job.dir;
    if (!dir) {
      try { dir = arena(job.id, reference, job.bug); } catch (error) { return { ...job, broken: error.message }; }
    }
    return { ...job, run: await runTestSuite(dir, files) };
  });
  runs = new Map(results.map((result) => [result.id, result]));
}

const needFiles = () => assert.ok(files.length > 0, 'There are no test files yet. Put them in test/ with names that end in .test.js.');
const runOf = (id) => {
  const result = runs.get(id);
  if (result.broken) assert.fail(result.broken);
  return result.run;
};

test('test/ contains at least one *.test.js file', needFiles);

test('npm test passes against your own app', () => {
  needFiles();
  const run = runOf('own');
  assert.ok(run.ok, `Your tests do not pass against your own src/: ${describeFailure(run)}`);
});

test(`your tests pass against the reference implementation, and there are at least ${MIN_TESTS} of them`, () => {
  needFiles();
  const run = runOf('correct');
  assert.ok(run.ok, `Your tests fail against a correct implementation of the same API, so they depend on something this project does not promise (${describeFailure(run)}). Import only createApp from ../src/app.js and talk to the app over HTTP.`);
  assert.ok(run.pass >= MIN_TESTS, `Found ${run.pass} passing tests; write at least ${MIN_TESTS}.`);
});

for (const bug of BUGS) {
  test(bug.title, () => {
    needFiles();
    const run = runOf(bug.id);
    assert.ok(!run.timedOut, 'The run against a broken implementation did not finish within 2 minutes. Give every fetch an AbortSignal.timeout and close the server in finally.');
    assert.ok(!run.ok, `Your tests still pass against an implementation with this bug. ${bug.advice}`);
  });
}

// The score never fails the step (unless BootForge's own validator asks for a full score, which proves
// that every hidden bug can be caught). It shows how far the suite reaches beyond the four named bugs.
test('bonus: how many unannounced bugs your suite catches', (t) => {
  needFiles();
  const broken = HIDDEN.map((bug) => runs.get(bug.id)).find((result) => result.broken);
  if (broken) assert.fail(broken.broken);
  const caught = (bug) => !runs.get(bug.id).run.ok;
  const announced = BUGS.filter(caught).length;
  const hidden = HIDDEN.filter(caught).length;
  const total = BUGS.length + HIDDEN.length;
  t.diagnostic(`Your suite catches ${announced + hidden} of ${total} bugs: ${announced} of ${BUGS.length} announced, ${hidden} of ${HIDDEN.length} unannounced.`);
  const missed = HIDDEN.filter((bug) => !caught(bug));
  if (missed.length) t.diagnostic(`Not caught yet: a bug in ${missed.map((bug) => bug.area).join('; a bug in ')}.`);
  else t.diagnostic('Every unannounced bug is caught. That is a suite you can refactor behind.');
  if (process.env.BOOTFORGE_REQUIRE_ALL_MUTANTS === '1') {
    assert.equal(missed.length, 0, `The reference suite misses: ${missed.map((bug) => bug.id).join(', ')}.`);
  }
});
