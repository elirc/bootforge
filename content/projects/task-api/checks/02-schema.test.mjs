import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { columnsOf, load } from './_helpers.mjs';

const COLUMNS = ['id', 'owner_id', 'title', 'description', 'status', 'priority', 'due_date', 'tags', 'version', 'created_at', 'updated_at', 'completed_at'];

async function migrated() {
  const { migrate } = await load('src/db.js');
  assert.equal(typeof migrate, 'function', 'src/db.js must export a function named migrate.');
  const db = new DatabaseSync(':memory:');
  migrate(db);
  return { db, migrate };
}

const insert = (db, extra = {}) => {
  const row = { title: 'Write report', created_at: 1, updated_at: 1, ...extra };
  const names = Object.keys(row);
  return db.prepare(`INSERT INTO tasks (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`).run(...Object.values(row));
};

test('migrate(db) creates the tasks table with every column of the model', async () => {
  const { db } = await migrated();
  const columns = columnsOf(db, 'tasks');
  assert.ok(columns.length > 0, 'After migrate(db) there should be a table named tasks.');
  for (const column of COLUMNS) assert.ok(columns.includes(column), `The tasks table is missing the column ${column}. It has: ${columns.join(', ')}.`);
});

test('a row that only gives title and timestamps gets the documented defaults', async () => {
  const { db } = await migrated();
  const { lastInsertRowid } = insert(db);
  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(lastInsertRowid);
  assert.equal(row.description, '', 'description should default to an empty string.');
  assert.equal(row.status, 'todo', "status should default to 'todo'.");
  assert.equal(row.priority, 'medium', "priority should default to 'medium'.");
  assert.equal(row.tags, '[]', "tags should default to the JSON text '[]'.");
  assert.equal(row.version, 1, 'version should default to 1.');
  assert.equal(row.due_date, null, 'due_date should allow NULL.');
  assert.equal(row.completed_at, null, 'completed_at should allow NULL.');
});

test('the database itself rejects a bad status, a bad priority and a missing title', async () => {
  const { db } = await migrated();
  assert.throws(() => insert(db, { status: 'archived' }), "Add CHECK (status IN ('todo', 'doing', 'done')) so no code path can store another status.");
  assert.throws(() => insert(db, { priority: 'urgent' }), "Add CHECK (priority IN ('low', 'medium', 'high')).");
  assert.throws(() => insert(db, { title: null }), 'title should be NOT NULL.');
  assert.throws(() => insert(db, { title: '' }), 'Add a CHECK so that title cannot be an empty string.');
});

test('migrate records what it ran in schema_migrations and is safe to run again', async () => {
  const { db, migrate } = await migrated();
  const versions = () => db.prepare('SELECT version FROM schema_migrations ORDER BY version').all().map((row) => row.version);
  const first = versions();
  assert.equal(first[0], 1, 'After the first migration, schema_migrations should hold a row with version 1.');
  insert(db);
  assert.doesNotThrow(() => migrate(db), 'Calling migrate(db) a second time must not fail. Skip migrations that schema_migrations already lists.');
  assert.deepEqual(versions(), first, 'A second migrate(db) should not add rows to schema_migrations.');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n, 1, 'A second migrate(db) must keep the existing rows.');
});

test('createApp migrates the database it is given', async () => {
  const { createApp } = await load('src/app.js');
  const db = new DatabaseSync(':memory:');
  createApp({ db, now: () => 1 });
  assert.ok(columnsOf(db, 'tasks').length > 0, 'Call migrate(db) inside createApp, so a fresh database is ready as soon as the app exists.');
});
