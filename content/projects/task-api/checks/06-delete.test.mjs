import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { columnsOf, createTask, errorResponse, load, status, withApp } from './_helpers.mjs';

test('DELETE /tasks/:id answers 204 with an empty body', () => withApp(async ({ api }) => {
  const task = await createTask(api);
  const res = await api('DELETE', `/tasks/${task.id}`);
  status(res, 204);
  assert.equal(res.text, '', 'A 204 response has no body.');
}));

test('a deleted task is gone for every other request: GET, PATCH and a second DELETE answer 404', () => withApp(async ({ api }) => {
  const task = await createTask(api);
  await api('DELETE', `/tasks/${task.id}`);
  errorResponse(await api('GET', `/tasks/${task.id}`), 404, 'not_found');
  errorResponse(await api('PATCH', `/tasks/${task.id}`, { json: { version: 2, title: 'Ghost edit' } }), 404, 'not_found');
  errorResponse(await api('PATCH', `/tasks/${task.id}`, { json: { version: 1, title: 'Ghost edit' } }), 404, 'not_found');
  errorResponse(await api('DELETE', `/tasks/${task.id}`), 404, 'not_found');
}));

test('the delete is soft: the row stays in the table with deleted_at set from the clock', () => withApp(async ({ api, db, clock }) => {
  const task = await createTask(api);
  clock.advance(3000);
  await api('DELETE', `/tasks/${task.id}`);
  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(task.id);
  assert.ok(row, 'DELETE without ?permanent=true must keep the row.');
  assert.equal(row.deleted_at, clock(), `deleted_at should be now() (${clock()}) but was ${row.deleted_at}.`);
  assert.equal(row.title, task.title);
}));

test('POST /tasks/:id/restore brings a deleted task back with a higher version', () => withApp(async ({ api, clock }) => {
  const task = await createTask(api, { tags: ['work'] });
  await api('DELETE', `/tasks/${task.id}`);
  clock.advance(2000);
  const res = await api('POST', `/tasks/${task.id}/restore`);
  status(res, 200);
  assert.equal(res.json.id, task.id);
  assert.equal(res.json.title, task.title);
  assert.deepEqual(res.json.tags, ['work']);
  assert.ok(res.json.version > task.version, 'Deleting and restoring are changes, so the version must go up. A client holding version 1 should get a conflict.');
  assert.equal(res.json.updatedAt, clock());
  assert.deepEqual((await api('GET', `/tasks/${task.id}`)).json, res.json);
}));

test('restore answers 404 for a task that is not deleted or does not exist', () => withApp(async ({ api }) => {
  const task = await createTask(api);
  errorResponse(await api('POST', `/tasks/${task.id}/restore`), 404, 'not_found');
  errorResponse(await api('POST', '/tasks/987654/restore'), 404, 'not_found');
}));

test('DELETE ?permanent=true removes the row for good', () => withApp(async ({ api, db }) => {
  const live = await createTask(api);
  status(await api('DELETE', `/tasks/${live.id}?permanent=true`), 204);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE id = ?').get(live.id).n, 0, 'With ?permanent=true the row should be deleted from the table.');
  errorResponse(await api('POST', `/tasks/${live.id}/restore`), 404, 'not_found');

  const binned = await createTask(api);
  await api('DELETE', `/tasks/${binned.id}`);
  status(await api('DELETE', `/tasks/${binned.id}?permanent=true`), 204);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks WHERE id = ?').get(binned.id).n, 0, 'A task in the bin can be removed for good.');
  errorResponse(await api('DELETE', '/tasks/987654?permanent=true'), 404, 'not_found');
}));

test('a new migration adds deleted_at to a database created by step 2, and keeps its rows', async () => {
  const { migrate } = await load('src/db.js');
  const db = new DatabaseSync(':memory:');
  // The database as migration 1 left it, with one task in it.
  db.exec(`
    CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY);
    INSERT INTO schema_migrations (version) VALUES (1);
    CREATE TABLE tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id INTEGER,
      title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
      description TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done')),
      priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
      due_date TEXT, tags TEXT NOT NULL DEFAULT '[]', version INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, completed_at INTEGER
    );
    INSERT INTO tasks (title, created_at, updated_at) VALUES ('Written before the upgrade', 1, 1);
  `);
  assert.doesNotThrow(() => migrate(db), 'migrate(db) failed on a database that already has migration 1. Add deleted_at in a second migration; do not edit the first.');
  assert.ok(columnsOf(db, 'tasks').includes('deleted_at'), 'After migrate(db) an existing tasks table should have a deleted_at column.');
  const row = db.prepare('SELECT title, deleted_at FROM tasks').get();
  assert.equal(row?.title, 'Written before the upgrade', 'The upgrade must keep existing rows.');
  assert.equal(row.deleted_at, null, 'Existing tasks are not deleted, so deleted_at starts as NULL.');
  const versions = db.prepare('SELECT version FROM schema_migrations ORDER BY version').all().map((entry) => entry.version);
  assert.ok(versions.includes(2), 'schema_migrations should record the new migration as version 2.');
});
