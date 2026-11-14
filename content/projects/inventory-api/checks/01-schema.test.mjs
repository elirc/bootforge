import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { columnsOf, load } from './_helpers.mjs';

async function migrated() {
  const { migrate } = await load('src/db.js');
  assert.equal(typeof migrate, 'function', 'src/db.js must export a function named migrate.');
  const db = new DatabaseSync(':memory:');
  migrate(db);
  return { db, migrate };
}

const insert = (db, table, row) => {
  const names = Object.keys(row);
  return db.prepare(`INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`).run(...Object.values(row));
};
const productRow = (extra = {}) => ({ sku: 'WID-001', name: 'Widget', created_at: 1, ...extra });

test('migrate(db) creates the products and locations tables', async () => {
  const { db } = await migrated();
  for (const [table, columns] of [['products', ['id', 'sku', 'name', 'reorder_point', 'created_at']], ['locations', ['id', 'code', 'name', 'created_at']]]) {
    const found = columnsOf(db, table);
    assert.ok(found.length, `After migrate(db) there should be a table named ${table}.`);
    for (const column of columns) assert.ok(found.includes(column), `The ${table} table is missing the column ${column}. It has: ${found.join(', ')}.`);
  }
});

test('reorder_point defaults to 0, and the database rejects bad rows', async () => {
  const { db } = await migrated();
  const { lastInsertRowid } = insert(db, 'products', productRow());
  assert.equal(db.prepare('SELECT reorder_point FROM products WHERE id = ?').get(lastInsertRowid).reorder_point, 0, 'reorder_point should default to 0.');
  assert.throws(() => insert(db, 'products', productRow({ sku: 'WID-002', reorder_point: -1 })), 'Add CHECK (reorder_point >= 0).');
  assert.throws(() => insert(db, 'products', productRow({ name: 'Copy' })), 'sku should be UNIQUE: two rows with WID-001 must not be possible.');
  assert.throws(() => insert(db, 'products', productRow({ sku: 'wid-003' })), "Store SKUs upper-case only: add a CHECK such as sku NOT GLOB '*[^A-Z0-9-]*'.");
  assert.throws(() => insert(db, 'products', productRow({ sku: 'AB' })), 'A SKU is 3 to 32 characters: CHECK (length(sku) BETWEEN 3 AND 32).');
  assert.throws(() => insert(db, 'products', productRow({ sku: 'NAME-1', name: '' })), 'name should not be empty: CHECK (length(name) BETWEEN 1 AND 120).');
  insert(db, 'locations', { code: 'MAIN', name: 'Main', created_at: 1 });
  assert.throws(() => insert(db, 'locations', { code: 'MAIN', name: 'Again', created_at: 1 }), 'locations.code should be UNIQUE.');
  assert.throws(() => insert(db, 'locations', { code: 'x', name: 'Bad', created_at: 1 }), 'A location code is 2 to 16 upper-case letters, digits or dashes; add a CHECK.');
});

test('migrate records what it ran in schema_migrations and is safe to run again', async () => {
  const { db, migrate } = await migrated();
  const versions = () => db.prepare('SELECT version FROM schema_migrations ORDER BY version').all().map((row) => row.version);
  const first = versions();
  assert.equal(first[0], 1, 'After the first migration, schema_migrations should hold a row with version 1.');
  insert(db, 'products', productRow());
  assert.doesNotThrow(() => migrate(db), 'Calling migrate(db) a second time must not fail. Skip migrations that schema_migrations already lists.');
  assert.deepEqual(versions(), first, 'A second migrate(db) should not add rows to schema_migrations.');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM products').get().n, 1, 'A second migrate(db) must keep the existing rows.');
});

test('a migration that fails leaves nothing half-done', async () => {
  const { migrate } = await load('src/db.js');
  const db = new DatabaseSync(':memory:');
  // A table with the same name already exists, so migration 1 fails part-way.
  db.exec('CREATE TABLE locations (id INTEGER PRIMARY KEY)');
  assert.throws(() => migrate(db), 'migrate should throw when a migration fails.');
  assert.equal(columnsOf(db, 'products').length, 0, 'Migration 1 failed, but the products table it created first is still there. Run each migration and its schema_migrations row in one transaction (BEGIN ... COMMIT, ROLLBACK on error).');
  const recorded = db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'schema_migrations'").get().n
    ? db.prepare('SELECT COUNT(*) AS n FROM schema_migrations').get().n : 0;
  assert.equal(recorded, 0, 'A failed migration must not be recorded in schema_migrations.');
});

test('createApp migrates the database it is given and turns foreign keys on', async () => {
  const { createApp } = await load('src/app.js');
  const db = new DatabaseSync(':memory:');
  createApp({ db, now: () => 1 });
  assert.ok(columnsOf(db, 'products').length > 0, 'Call migrate(db) inside createApp, so a fresh database is ready as soon as the app exists.');
  assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1, 'Run PRAGMA foreign_keys = ON in migrate (or createApp). SQLite does not enforce REFERENCES without it, and the setting belongs to each connection.');
});
