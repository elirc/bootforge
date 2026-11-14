// Step 11 inspects scenarios/migration: two tagged releases that rename notes.body to notes.content
// with expand, backfill, contract. Every release is read from its tag, the way a deploy would ship it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { spawnSync } from 'node:child_process';
import { checksDir, childEnv, reference, runTestsIn, same, scenario, tail } from './_helpers.mjs';

const OLD = 'v2.3.0';
const A = 'v2.4.0';
const B = 'v2.5.0';

let pending;
const repo = () => (pending ??= scenario('migration'));
const seed = () => reference('migration');

/** The files of each release, extracted once, and its modules imported from there. */
const trees = new Map();
async function release(tag) {
  const r = await repo();
  assert.ok(r.rev(tag), `There is no tag ${tag} yet. Release A is ${A} (expand), release B is ${B} (contract).`);
  if (!trees.has(tag)) trees.set(tag, r.treeAt(tag));
  const dir = trees.get(tag);
  const module = async (file) => {
    const target = path.join(dir, file);
    assert.ok(fs.existsSync(target), `${file} does not exist at ${tag}.`);
    try { return await import(pathToFileURL(target).href); } catch (error) { assert.fail(`${file} at ${tag} could not be loaded: ${error.message}`); }
  };
  return { tag, dir, module, db: () => module('src/db.js'), notes: () => module('src/notes.js') };
}

const columns = (db) => db.prepare('PRAGMA table_info(notes)').all().map((column) => column.name);
const fresh = async (rel) => { const db = new DatabaseSync(':memory:'); (await rel.db()).migrate(db); return db; };
const added = (older, newer) => newer.slice(older.length);

/** Asserts that `newer` keeps every migration of `older` unchanged and in place. */
function appendOnly(older, newer, label) {
  assert.ok(Array.isArray(newer.migrations), `${label}: src/db.js must keep exporting the migrations list.`);
  for (const [index, text] of older.migrations.entries()) {
    assert.equal(newer.migrations[index], text, `${label} changed migration ${index + 1}. Migrations that ran in production are never edited; add a new one at the end.`);
  }
}

test(`${A} and ${B} are annotated tags, in order, on top of ${OLD}, and main is at ${B}`, async () => {
  const r = await repo();
  assert.equal(r.rev(OLD), seed().main, `${OLD} moved. Published tags never move.`);
  for (const tag of [A, B]) {
    const type = r.tryGit('cat-file', '-t', `refs/tags/${tag}`);
    assert.equal(type.code, 0, `There is no tag ${tag}. Tag release A (expand) as ${A} and release B (contract) as ${B}.`);
    assert.equal(type.stdout.trim(), 'tag', `${tag} is a lightweight tag. Release tags are annotated: git tag -a ${tag} -m "...".`);
  }
  const ancestor = (older, newer) => r.tryGit('merge-base', '--is-ancestor', older, newer).code === 0;
  assert.ok(ancestor(OLD, A) && r.rev(A) !== r.rev(OLD), `${A} must be a new commit on top of ${OLD}.`);
  assert.ok(ancestor(A, B) && r.rev(B) !== r.rev(A), `${B} must come after ${A} on the same history: the contract release ships only after the expand release.`);
  assert.equal(r.rev('main'), r.rev(B), `main should be at ${B}.`);
  const busy = r.inProgress();
  assert.equal(busy, null, `${busy} is still in progress in scenarios/migration.`);
  same(r.status(), [], 'The working tree of scenarios/migration is not clean: commit or remove the leftovers.');
});

test(`release A (${A}) only adds: earlier migrations unchanged, a new content column, nothing renamed or dropped`, async () => {
  const old = await (await release(OLD)).db();
  const a = await release(A);
  const schema = await a.db();
  appendOnly(old, schema, A);
  const newOnes = added(old.migrations, schema.migrations);
  assert.ok(newOnes.length > 0, `${A} has no new migration. Release A adds the content column.`);
  for (const text of newOnes) {
    assert.doesNotMatch(text, /\bRENAME\b/i, `${A} renames in a migration. The old release still reads and writes body while ${A} rolls out, so a rename breaks it mid-deploy: add the new column instead.`);
    assert.doesNotMatch(text, /\bDROP\b/i, `${A} drops something. Expand only adds; dropping is the contract step, in a later release.`);
  }
  const cols = columns(await fresh(a));
  assert.ok(cols.includes('body') && cols.includes('content'), `After ${A}'s migrations the notes table should have both body and content. It has: ${cols.join(', ')}.`);
});

test(`the old release's tests pass against the schema after release A's migration`, async () => {
  const old = await release(OLD);
  const a = await release(A);
  // Exactly what CI's mixed-version job does: the old code, migrated by the next release.
  const run = runTestsIn(old.dir, { MIGRATE_WITH: path.join(a.dir, 'src', 'db.js') });
  assert.ok(run.ok, `${OLD}'s tests fail on a database migrated by ${A}${run.failed.length ? `: ${run.failed.map((name) => `"${name}"`).join(', ')}` : ''}. During the rollout the old instances run against that database, so they would fail in production. A new column must be nullable (or have a default) and nothing the old code uses may change.`);
  const own = runTestsIn(a.dir);
  assert.ok(own.ok, `npm test fails at ${A}${own.failed.length ? `: ${own.failed.map((name) => `"${name}"`).join(', ')}` : ''}.`);
});

test('release A writes both columns, so new notes need no backfill', async () => {
  const a = await release(A);
  const db = await fresh(a);
  const { createNote, getNote } = await a.notes();
  const note = createNote(db, { title: 'Groceries', body: 'Milk, eggs' }, 1000);
  const row = db.prepare('SELECT body, content FROM notes WHERE id = ?').get(note.id);
  assert.equal(row.body, 'Milk, eggs', `${A} must still write body: old instances read it until the rollout ends.`);
  assert.equal(row.content, 'Milk, eggs', `${A} must also write content (dual write), so the backfill only has old rows to copy.`);
  assert.equal(getNote(db, note.id).body, 'Milk, eggs');
});

/**
 * Runs release A's backfill in a child process (see _backfill-runner.mjs), so a loop that never ends
 * fails after a minute instead of hanging the check. Resolves to the runner's measurements.
 */
async function backfillRun(mode) {
  const dirs = { old: (await release(OLD)).dir, a: (await release(A)).dir, b: mode === 'rollout' ? (await release(B)).dir : null };
  const result = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(checksDir, '_backfill-runner.mjs'), JSON.stringify({ mode, ...dirs })], { env: childEnv(), encoding: 'utf8', timeout: 60_000, windowsHide: true });
  if (result.error?.code === 'ETIMEDOUT' || result.signal) assert.fail(`The backfill did not finish within a minute. Does its loop stop when a batch changes no rows, and does it only select rows that still need it (content IS NULL)?`);
  const line = (result.stdout ?? '').trim().split('\n').pop();
  let parsed = null;
  try { parsed = JSON.parse(line); } catch { /* reported below */ }
  if (!parsed) assert.fail(`Running the backfill of ${A} failed: ${tail(`${result.stderr ?? ''}${result.stdout ?? ''}`)}`);
  if (parsed.error) assert.fail(`${parsed.error} (at ${A})`);
  return parsed;
}

test('the backfill copies body into content in batches, resumes after an interruption, and is a no-op the second time', async () => {
  const run = await backfillRun('backfill');
  assert.equal(run.afterInterrupt, 20, `backfill(db, { batchSize: 10, maxBatches: 2 }) should fill exactly 20 of 25 rows (two batches of 10), then stop, as if it was interrupted. It filled ${run.afterInterrupt}.`);
  assert.equal(run.afterResume, 25, 'Running the backfill again should finish the remaining rows.');
  assert.equal(run.writesAfterResume, 25, `The second run rewrote rows the first run had already done (${run.writesAfterResume} writes for 25 rows). Select only rows that still need it (content IS NULL), so a re-run resumes instead of starting over.`);
  assert.equal(run.writesAfterThird, 25, 'A third run should change nothing: the backfill must be idempotent.');
  assert.equal(run.mismatched, 0, 'After the backfill every row has content equal to body.');
});

test(`release B (${B}) reads content and drops body in a migration of its own`, async () => {
  const a = await (await release(A)).db();
  const b = await release(B);
  const schema = await b.db();
  appendOnly(a, schema, B);
  const newOnes = added(a.migrations, schema.migrations);
  assert.ok(newOnes.some((text) => /\bDROP\s+COLUMN\s+["`]?body\b/i.test(text)), `${B} has no migration that drops the body column (ALTER TABLE notes DROP COLUMN body). Contract removes what nothing reads any more.`);
  for (const text of newOnes) {
    assert.doesNotMatch(text, /\bRENAME\b/i, `${B} renames in a migration. The data is already in content: drop body, do not rename.`);
    if (/\bDROP\b/i.test(text)) assert.doesNotMatch(text, /\bADD\b/i, `A migration of ${B} both adds and drops. Keep the drop in a migration of its own, so it is easy to see and to schedule.`);
  }
  const db = await fresh(b);
  const cols = columns(db);
  assert.ok(cols.includes('content') && !cols.includes('body'), `After ${B}'s migrations the notes table should have content and no body. It has: ${cols.join(', ')}.`);
  const { createNote, getNote } = await b.notes();
  const note = createNote(db, { title: 'Groceries', body: 'Milk, eggs' }, 1000);
  assert.equal(getNote(db, note.id).body, 'Milk, eggs', `${B} should store the body in content and still return it as the API field "body".`);
  const own = runTestsIn(b.dir);
  assert.ok(own.ok, `npm test fails at ${B}${own.failed.length ? `: ${own.failed.map((name) => `"${name}"`).join(', ')}` : ''}.`);
});

test('every note survives the rollout: written by the old release and by A, backfilled, then read by B', async () => {
  const run = await backfillRun('rollout');
  same(run.notes, [['Note 1', 'Body 1'], ['Note 2', 'Body 2'], ['Note 3', 'Body 3'], ['Note 4', 'Body 4']],
    `After the backfill and ${B}'s migration, ${B} should read every note with its body. It read: ${JSON.stringify(run.notes)}.`);
});

test('CHANGELOG.md names the migration in both releases', async () => {
  const r = await repo();
  const section = (tag, version) => {
    const text = r.show(tag, 'CHANGELOG.md') ?? '';
    const match = new RegExp(`^## \\[${version.replace(/\./g, '\\.')}\\][^\\n]*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm').exec(text);
    assert.ok(match, `CHANGELOG.md at ${tag} has no "## [${version}] - YYYY-MM-DD" section.`);
    return match[1];
  };
  const expand = section(A, '2.4.0');
  assert.match(expand, /\bcontent\b/, `The 2.4.0 entry should say that the content column is added.`);
  assert.match(expand, /backfill/i, 'The 2.4.0 entry should mention the backfill and when to run it.');
  const contract = section(B, '2.5.0');
  assert.match(contract, /\bbody\b/, 'The 2.5.0 entry should say that the body column is dropped.');
  assert.match(contract, /drop|remov/i, 'The 2.5.0 entry should say that body is dropped.');
});
