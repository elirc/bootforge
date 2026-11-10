// Step 9 checks the learner's tests, not the app. It runs their test files three ways:
// against their own app, against the reference implementation (must pass), and against copies of
// the reference with one behaviour broken (must fail).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { inWorkspace, workspace } from './_helpers.mjs';

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(projectDir, '..', '..', '..');
// Inside the repo, so `import express` resolves to the repo's node_modules.
const scratch = path.join(repo, '.tmp', 'bf-check', `task-api-${process.pid}-${Date.now()}`);
after(() => fs.rmSync(scratch, { recursive: true, force: true }));

const MIN_TESTS = 6;

/** Each bug is one text replacement in the reference source. The validator proves each still applies. */
const BUGS = [
  {
    id: 'blank-title',
    title: 'your tests notice when a blank title is accepted',
    advice: 'Add a test that sends POST /tasks with a blank title and expects a 400.',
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

function testFiles(dir, base = 'test') {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return testFiles(path.join(dir, entry.name), `${base}/${entry.name}`);
    return /\.test\.(js|mjs)$/.test(entry.name) ? [`${base}/${entry.name}`] : [];
  });
}

const files = testFiles(inWorkspace('test'));

/** Runs the learner's test files with `node --test` in `cwd` and returns the counts and failing test names. */
function runTests(cwd) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT; // Otherwise the child reports to this process instead of printing TAP.
  const result = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', '--test', '--test-reporter=tap', ...files], { cwd, env, encoding: 'utf8', timeout: 120_000 });
  const output = `${result.stdout ?? ''}`;
  const count = (name) => Number(new RegExp(`^# ${name} (\\d+)$`, 'm').exec(output)?.[1] ?? 0);
  const failed = [...output.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((match) => match[1]).filter((name) => !files.some((file) => name.endsWith(path.basename(file))));
  return { ok: result.status === 0, timedOut: result.error?.code === 'ETIMEDOUT', pass: count('pass'), fail: count('fail'), failed: [...new Set(failed)], stderr: `${result.stderr ?? ''}`.trim().slice(0, 600) };
}

const describeFailure = (run) => (run.timedOut
  ? 'the run did not finish within 2 minutes. Does every test close its server?'
  : `${run.fail || 'some'} failed${run.failed.length ? `: ${run.failed.slice(0, 5).map((name) => `"${name}"`).join(', ')}` : ''}${!run.failed.length && run.stderr ? `\n${run.stderr}` : ''}`);

/** The reference app: the starter with the solutions of steps 1 to 8 applied in order. */
function referenceSource() {
  const dir = path.join(scratch, 'reference');
  fs.cpSync(path.join(projectDir, 'starter'), dir, { recursive: true });
  const steps = fs.readdirSync(path.join(projectDir, 'solutions')).sort().filter((name) => Number(name.slice(0, 2)) <= 8);
  for (const step of steps) fs.cpSync(path.join(projectDir, 'solutions', step), dir, { recursive: true });
  return path.join(dir, 'src');
}

function patch(dir, { file, find, replace }) {
  const target = path.join(dir, file);
  const source = fs.readFileSync(target, 'utf8');
  if (source.split(find).length !== 2) throw new Error(`This check is out of date: the reference ${file} no longer contains the line it breaks. Please report this; it is not a problem with your code.`);
  fs.writeFileSync(target, source.replace(find, () => replace));
}

let reference;
/** A directory with the learner's test/ next to an implementation of src/. */
function arena(name, bug) {
  reference ??= referenceSource();
  const dir = path.join(scratch, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'task-api-check', private: true, type: 'module' }));
  fs.cpSync(reference, path.join(dir, 'src'), { recursive: true });
  fs.cpSync(inWorkspace('test'), path.join(dir, 'test'), { recursive: true });
  if (bug) {
    patch(dir, bug);
    if (bug.also) patch(dir, bug.also);
  }
  return dir;
}

const needFiles = () => assert.ok(files.length > 0, 'There are no test files yet. Put them in test/ with names that end in .test.js.');

test('test/ contains at least one *.test.js file', needFiles);

test('npm test passes against your own app', () => {
  needFiles();
  const run = runTests(workspace);
  assert.ok(run.ok, `Your tests do not pass against your own src/: ${describeFailure(run)}`);
});

test(`your tests pass against the reference implementation, and there are at least ${MIN_TESTS} of them`, () => {
  needFiles();
  const run = runTests(arena('correct'));
  assert.ok(run.ok, `Your tests fail against a correct implementation of the same API, so they depend on something this project does not promise (${describeFailure(run)}). Import only createApp from ../src/app.js and talk to the app over HTTP.`);
  assert.ok(run.pass >= MIN_TESTS, `Found ${run.pass} passing tests; write at least ${MIN_TESTS}.`);
});

for (const bug of BUGS) {
  test(bug.title, () => {
    needFiles();
    const run = runTests(arena(bug.id, bug));
    assert.ok(!run.timedOut, 'The run against a broken implementation did not finish within 2 minutes. Give every fetch an AbortSignal.timeout and close the server in finally.');
    assert.ok(!run.ok, `Your tests still pass against an implementation with this bug. ${bug.advice}`);
  });
}
