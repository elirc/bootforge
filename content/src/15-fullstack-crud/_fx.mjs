// Shared helpers + seed datasets for the fullstack-crud capstone course.
// Mirrors the approach of 11-sql-data/_sql.mjs: expected rows are computed at
// BUILD TIME by running the reference SQL against the seed with node:sqlite,
// then baked into the test code as literals. node:sqlite rows have a null
// prototype, so tests always spread rows into plain objects before comparing.
import { codeEx } from '../_lib.mjs';
import { DatabaseSync } from 'node:sqlite';

function freshDb(seed) {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(seed);
  return db;
}

export function rowsOf(seed, sql, params = []) {
  return freshDb(seed)
    .prepare(sql)
    .all(...params)
    .map((r) => ({ ...r }));
}

const SETUP = (seed) => `
assert.equal(typeof mod.query, 'string', 'export a SQL string named query');
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = ON;');
db.exec(${JSON.stringify(seed)});
`;

/**
 * SELECT exercise: learner exports `query` (a SQL string, optionally with ?
 * placeholders). Each paramSet becomes one test that runs the query and
 * deep-equals the rows against what the reference SQL produces.
 */
export function queryEx({
  slug,
  title,
  prompt,
  seed,
  sql,
  paramSets = [[]],
  difficulty = 2,
  hints = [],
  explanation,
  xp,
}) {
  const tests = paramSets.map((params) => {
    const expected = rowsOf(seed, sql, params);
    const argList = params.map((p) => JSON.stringify(p)).join(', ');
    return {
      name: params.length
        ? `query with params [${argList}] returns the expected rows`
        : 'query returns the expected rows',
      code:
        SETUP(seed) +
        `
const rows = db.prepare(mod.query).all(${argList}).map((r) => ({ ...r }));
assert.deepStrictEqual(rows, ${JSON.stringify(expected)});
`,
    };
  });
  // A query that promises an order must not depend on the order the database happens to scan rows in.
  // PRAGMA reverse_unordered_selects makes SQLite return unordered results backwards, so a missing or
  // incomplete ORDER BY shows up as a reversed result (wave 15 mutation sweep: sql-no-order survivors).
  const ordered = /\bORDER\s+BY\b/i.test(sql);
  const multi = paramSets.find((params) => rowsOf(seed, sql, params).length > 1);
  if (ordered && multi) {
    const argList = multi.map((p) => JSON.stringify(p)).join(', ');
    tests.push({
      name: 'the stated order holds even when SQLite scans the table backwards',
      code:
        SETUP(seed) +
        `
db.exec('PRAGMA reverse_unordered_selects = ON;');
const rows = db.prepare(mod.query).all(${argList}).map((r) => ({ ...r }));
assert.deepStrictEqual(rows, ${JSON.stringify(rowsOf(seed, sql, multi))}, 'rows in a different order: the query needs an ORDER BY that fixes the order completely');
`,
    });
  }
  return codeEx({
    slug,
    title,
    prompt,
    difficulty,
    starter: 'export const query = `\n  -- your SQL here\n`;\n',
    solution: 'export const query = `\n' + sql.trimEnd() + '\n`;\n',
    tests,
    hints,
    explanation,
    xp,
  });
}

/**
 * Mutation exercise: learner's query is run with .run(params); the test then
 * re-SELECTs with `verify` to compare table state against the reference run.
 */
export function mutationEx({
  slug,
  title,
  prompt,
  seed,
  sql,
  paramSets = [[]],
  verify,
  difficulty = 2,
  hints = [],
  explanation,
  xp,
}) {
  const tests = paramSets.map((params) => {
    const db = freshDb(seed);
    const info = db.prepare(sql).run(...params);
    const expected = db
      .prepare(verify)
      .all()
      .map((r) => ({ ...r }));
    const argList = params.map((p) => JSON.stringify(p)).join(', ');
    return {
      name: params.length
        ? `run with params [${argList}], then verify table state`
        : 'run the statement, then verify table state',
      code:
        SETUP(seed) +
        `
const info = db.prepare(mod.query).run(${argList});
assert.equal(info.changes, ${info.changes}, 'expected ${info.changes} row(s) to change');
const rows = db.prepare(${JSON.stringify(verify)}).all().map((r) => ({ ...r }));
assert.deepStrictEqual(rows, ${JSON.stringify(expected)});
`,
    };
  });
  return codeEx({
    slug,
    title,
    prompt,
    difficulty,
    starter: 'export const query = `\n  -- your SQL here\n`;\n',
    solution: 'export const query = `\n' + sql.trimEnd() + '\n`;\n',
    tests,
    hints,
    explanation,
    xp,
  });
}

// ---------------------------------------------------------------------------
// Seed datasets (small, fixed) + markdown descriptions for prompts.
// ---------------------------------------------------------------------------

export const TODOS_SEED = `
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE todos (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
INSERT INTO users (id, name) VALUES (1, 'Ada'), (2, 'Grace'), (3, 'Linus');
INSERT INTO todos (id, user_id, title, done, created_at) VALUES
  (1, 1, 'Write spec',    1, '2024-01-01'),
  (2, 1, 'Build API',     0, '2024-01-02'),
  (3, 2, 'Review PR',     0, '2024-01-03'),
  (4, 2, 'Ship release',  1, '2024-01-04'),
  (5, 1, 'Fix login bug', 0, '2024-01-05'),
  (6, 3, 'Update docs',   0, '2024-01-06'),
  (7, 2, 'Write tests',   1, '2024-01-07');
`.trim();

export const TODOS_MD = `
Table \`users\` — \`id INTEGER PRIMARY KEY, name TEXT NOT NULL\`: (1, 'Ada'), (2, 'Grace'), (3, 'Linus').

Table \`todos\` — \`id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL\` (seeded with exactly these rows):

| id | user_id | title | done | created_at |
|----|---------|-------|------|------------|
| 1 | 1 | Write spec | 1 | 2024-01-01 |
| 2 | 1 | Build API | 0 | 2024-01-02 |
| 3 | 2 | Review PR | 0 | 2024-01-03 |
| 4 | 2 | Ship release | 1 | 2024-01-04 |
| 5 | 1 | Fix login bug | 0 | 2024-01-05 |
| 6 | 3 | Update docs | 0 | 2024-01-06 |
| 7 | 2 | Write tests | 1 | 2024-01-07 |
`.trim();

export const SETTINGS_SEED = `
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT INTO settings (key, value) VALUES ('theme', 'dark'), ('lang', 'en');
`.trim();

export const SETTINGS_MD = `
Table \`settings\` — \`key TEXT PRIMARY KEY, value TEXT NOT NULL\` (seeded with exactly these rows):

| key | value |
|-----|-------|
| theme | dark |
| lang | en |
`.trim();
