// Shared helpers + seed datasets for the sql-data course.
// Expected rows are computed at BUILD TIME by running the reference SQL
// against the seed with node:sqlite, then baked into the test code as literals.
// NOTE: node:sqlite rows have a null prototype, so tests always spread rows
// into plain objects before deepStrictEqual.
import { codeEx, notNullProbes, sqlRowsCheck } from '../_lib.mjs';
import { DatabaseSync } from 'node:sqlite';

function freshDb(seed) {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(seed);
  return db;
}

/**
 * Wave 17 (d2+ floor): extra datasets for the same schema, so one exercise checks its query on more than one
 * set of rows (a hard-coded answer fails). Each variant appends statements to the seed that remove rows
 * (foreign keys off while deleting, back on afterwards).
 */
export function seedVariants(seed) {
  const tables = [...seed.matchAll(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?["`]?(\w+)/gi)].map((m) => m[1]);
  if (!tables.length) return [];
  const wrap = (stmts) => 'PRAGMA foreign_keys = OFF;\n' + stmts.join('\n') + '\nPRAGMA foreign_keys = ON;\n';
  const del = (pick, list) => wrap(list.map((t) => `DELETE FROM ${t} WHERE rowid = (SELECT ${pick}(rowid) FROM ${t});`));
  const parity = (rest, list) => wrap(list.map((t) => `DELETE FROM ${t} WHERE rowid % 2 = ${rest};`));
  return [
    { label: 'the last row of each table removed', sql: del('MAX', tables) },
    { label: 'the first row of each table removed', sql: del('MIN', tables) },
    { label: 'every second row removed', sql: parity(0, tables) },
    { label: 'the odd-numbered rows removed', sql: parity(1, tables) },
    { label: 'every third row removed', sql: wrap(tables.map((t) => `DELETE FROM ${t} WHERE rowid % 3 = 0;`)) },
    { label: 'only the first two rows of each table kept', sql: wrap(tables.map((t) => `DELETE FROM ${t} WHERE rowid NOT IN (SELECT rowid FROM ${t} ORDER BY rowid LIMIT 2);`)) },
    { label: 'only the last two rows of each table kept', sql: wrap(tables.map((t) => `DELETE FROM ${t} WHERE rowid NOT IN (SELECT rowid FROM ${t} ORDER BY rowid DESC LIMIT 2);`)) },
    { label: 'the second row of each table removed', sql: wrap(tables.map((t) => `DELETE FROM ${t} WHERE rowid = (SELECT rowid FROM ${t} ORDER BY rowid LIMIT 1 OFFSET 1);`)) },
    { label: 'the third row of each table removed', sql: wrap(tables.map((t) => `DELETE FROM ${t} WHERE rowid = (SELECT rowid FROM ${t} ORDER BY rowid LIMIT 1 OFFSET 2);`)) },
    { label: 'only the last row of each table kept', sql: wrap(tables.map((t) => `DELETE FROM ${t} WHERE rowid <> (SELECT MAX(rowid) FROM ${t});`)) },
    ...tables.map((t) => ({ label: `the last row of ${t} removed`, sql: del('MAX', [t]) })),
    ...tables.map((t) => ({ label: `the first row of ${t} removed`, sql: del('MIN', [t]) })),
    ...tables.map((t) => ({ label: `every second row of ${t} removed`, sql: parity(0, [t]) })),
  ];
}

/** Add variant-dataset tests until there are 3 tests with at least 2 different expected results. */
export function withVariants(tests, keys, seed, difficulty, buildFor) {
  if (difficulty < 2) return tests;
  for (const v of seedVariants(seed)) {
    if (tests.length >= 3 && new Set(keys).size >= 2) break;
    let built;
    try { built = buildFor(seed + '\n' + v.sql, v.label); } catch { continue; }
    for (const { test, key } of built) {
      if (keys.includes(key) && new Set(keys).size < 2) continue;
      tests.push(test);
      keys.push(key);
    }
  }
  return tests;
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
 * SELECT exercise: learner exports \`query\` (a SQL string, optionally with ?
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
  const buildFor = (seedX, label) => paramSets.map((params) => {
    const expected = rowsOf(seedX, sql, params);
    const argList = params.map((p) => JSON.stringify(p)).join(', ');
    const base = params.length ? `query with params [${argList}] returns the expected rows` : 'query returns the expected rows';
    return {
      key: JSON.stringify(expected),
      test: {
        name: label ? `${base} (dataset: ${label})` : base,
        code:
          SETUP(seedX) +
          sqlRowsCheck({ freshDb: () => freshDb(seedX), sql, params, call: `db.prepare(mod.query).all(${argList}).map((r) => ({ ...r }))` }),
      },
    };
  });
  const first = buildFor(seed, '');
  const tests = withVariants(first.map((b) => b.test), first.map((b) => b.key), seed, difficulty, buildFor);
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
 * checks info.changes (optional) and re-SELECTs with `verify` to compare the
 * resulting table state against what the reference SQL produces.
 */
export function mutationEx({
  slug,
  title,
  prompt,
  seed,
  sql,
  paramSets = [[]],
  verify,
  expectChanges = null,
  difficulty = 2,
  hints = [],
  explanation,
  xp,
}) {
  const buildFor = (seedX, label) => paramSets.map((params) => {
    const db = freshDb(seedX);
    const info = db.prepare(sql).run(...params);
    const expected = db
      .prepare(verify)
      .all()
      .map((r) => ({ ...r }));
    const argList = params.map((p) => JSON.stringify(p)).join(', ');
    const changeCheck =
      expectChanges === null
        ? `assert.equal(info.changes, ${info.changes}, 'expected ${info.changes} row(s) to change');`
        : `assert.equal(info.changes, ${expectChanges}, 'expected ${expectChanges} row(s) to change');`;
    const base = params.length ? `run with params [${argList}], then verify table state` : 'run the statement, then verify table state';
    return {
      key: JSON.stringify(expected),
      test: {
        name: label ? `${base} (dataset: ${label})` : base,
        code:
          SETUP(seedX) +
          `
const info = db.prepare(mod.query).run(${argList});
${changeCheck}
const rows = db.prepare(${JSON.stringify(verify)}).all().map((r) => ({ ...r }));
assert.deepStrictEqual(rows, ${JSON.stringify(expected)});
`,
      },
    };
  });
  const first = buildFor(seed, '');
  // An explicit expectChanges is a fact about the original dataset, so variants are only added without one.
  const tests = expectChanges === null
    ? withVariants(first.map((b) => b.test), first.map((b) => b.key), seed, difficulty, buildFor)
    : first.map((b) => b.test);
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
 * RETURNING exercise: like mutationEx but the statement itself returns rows,
 * so the test calls .all(params) on it and compares those rows, then verifies
 * final table state too.
 */
export function returningEx({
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
  const buildFor = (seedX, label) => paramSets.map((params) => {
    const db = freshDb(seedX);
    const returned = db
      .prepare(sql)
      .all(...params)
      .map((r) => ({ ...r }));
    const expected = db
      .prepare(verify)
      .all()
      .map((r) => ({ ...r }));
    const argList = params.map((p) => JSON.stringify(p)).join(', ');
    const base = `statement returns rows via RETURNING${params.length ? ` (params [${argList}])` : ''}`;
    return {
      key: JSON.stringify(expected),
      test: {
        name: label ? `${base} (dataset: ${label})` : base,
        code:
          SETUP(seedX) +
          `
const returned = db.prepare(mod.query).all(${argList}).map((r) => ({ ...r }));
assert.deepStrictEqual(returned, ${JSON.stringify(returned)}, 'the RETURNING clause should hand back the affected rows');
const rows = db.prepare(${JSON.stringify(verify)}).all().map((r) => ({ ...r }));
assert.deepStrictEqual(rows, ${JSON.stringify(expected)});
`,
      },
    };
  });
  const first = buildFor(seed, '');
  const tests = withVariants(first.map((b) => b.test), first.map((b) => b.key), seed, difficulty, buildFor);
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
 * DDL exercise: learner exports `ddl`. Each probe is a test snippet run after
 * `db.exec(mod.ddl)` with foreign keys ON. Probes introspect via
 * pragma_table_info / insert round-trips / assert.throws.
 */
export function ddlEx({
  slug,
  title,
  prompt,
  solutionDdl,
  probes,
  difficulty = 2,
  hints = [],
  explanation,
  xp,
}) {
  const autoProbes = notNullProbes({ ddl: solutionDdl, prompt, openDb: () => new DatabaseSync(':memory:') })
    .filter((auto) => !probes.some((p) => p.name === auto.name));
  const tests = [...probes, ...autoProbes].map((p) => ({
    name: p.name,
    code: `
assert.equal(typeof mod.ddl, 'string', 'export a DDL string named ddl');
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = ON;');
db.exec(mod.ddl);
${p.code}
`,
  }));
  return codeEx({
    slug,
    title,
    prompt,
    difficulty,
    starter: 'export const ddl = `\n  -- your CREATE TABLE statement(s) here\n`;\n',
    solution: 'export const ddl = `\n' + solutionDdl.trimEnd() + '\n`;\n',
    tests,
    hints,
    explanation,
    xp,
  });
}

// ---------------------------------------------------------------------------
// Seed datasets (small, fixed) + markdown descriptions for prompts.
// ---------------------------------------------------------------------------

export const USERS_SEED = `
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  name TEXT,
  email TEXT,
  age INTEGER,
  country TEXT,
  created_at TEXT
);
INSERT INTO users (id, name, email, age, country, created_at) VALUES
  (1, 'Ada',      'ada@example.com',      36, 'UK', '2024-01-05'),
  (2, 'Grace',    'grace@example.com',    45, 'US', '2024-01-10'),
  (3, 'Linus',    'linus@example.com',    29, 'FI', '2024-02-01'),
  (4, 'Margaret', 'margaret@example.com', 52, 'US', '2024-02-15'),
  (5, 'Alan',     'alan@example.com',     41, 'UK', '2024-03-01'),
  (6, 'Barbara',  'barbara@example.com',  NULL, 'US', '2024-03-20');
`.trim();

export const USERS_MD = `
Table \`users\` (seeded with exactly these rows):

| id | name | email | age | country | created_at |
|----|------|-------|-----|---------|------------|
| 1 | Ada | ada@example.com | 36 | UK | 2024-01-05 |
| 2 | Grace | grace@example.com | 45 | US | 2024-01-10 |
| 3 | Linus | linus@example.com | 29 | FI | 2024-02-01 |
| 4 | Margaret | margaret@example.com | 52 | US | 2024-02-15 |
| 5 | Alan | alan@example.com | 41 | UK | 2024-03-01 |
| 6 | Barbara | barbara@example.com | NULL | US | 2024-03-20 |
`.trim();

export const PRODUCTS_SEED = `
CREATE TABLE products (
  id INTEGER PRIMARY KEY,
  name TEXT,
  category TEXT,
  price_cents INTEGER,
  stock INTEGER
);
INSERT INTO products (id, name, category, price_cents, stock) VALUES
  (1, 'Keyboard', 'electronics', 4999,  12),
  (2, 'Mouse',    'electronics', 1999,  30),
  (3, 'Desk',     'furniture',   12999, 5),
  (4, 'Chair',    'furniture',   8999,  0),
  (5, 'Notebook', 'office',      299,   100),
  (6, 'Pen',      'office',      99,    250),
  (7, 'Monitor',  'electronics', 15999, 8);
`.trim();

export const PRODUCTS_MD = `
Table \`products\` (seeded with exactly these rows):

| id | name | category | price_cents | stock |
|----|------|----------|-------------|-------|
| 1 | Keyboard | electronics | 4999 | 12 |
| 2 | Mouse | electronics | 1999 | 30 |
| 3 | Desk | furniture | 12999 | 5 |
| 4 | Chair | furniture | 8999 | 0 |
| 5 | Notebook | office | 299 | 100 |
| 6 | Pen | office | 99 | 250 |
| 7 | Monitor | electronics | 15999 | 8 |
`.trim();

export const ORDERS_SEED = `
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer TEXT,
  status TEXT,
  total_cents INTEGER,
  placed_at TEXT
);
INSERT INTO orders (id, customer, status, total_cents, placed_at) VALUES
  (1, 'ada',   'shipped',   4999,  '2024-01-05'),
  (2, 'grace', 'pending',   1999,  '2024-01-06'),
  (3, 'ada',   'shipped',   12999, '2024-01-07'),
  (4, 'linus', 'cancelled', 299,   '2024-01-08'),
  (5, 'grace', 'shipped',   8999,  '2024-01-09'),
  (6, 'ada',   'pending',   15999, '2024-01-10'),
  (7, 'linus', 'shipped',   99,    '2024-02-02'),
  (8, 'grace', 'shipped',   4999,  '2024-02-03');
`.trim();

export const ORDERS_MD = `
Table \`orders\` (seeded with exactly these rows):

| id | customer | status | total_cents | placed_at |
|----|----------|--------|-------------|-----------|
| 1 | ada | shipped | 4999 | 2024-01-05 |
| 2 | grace | pending | 1999 | 2024-01-06 |
| 3 | ada | shipped | 12999 | 2024-01-07 |
| 4 | linus | cancelled | 299 | 2024-01-08 |
| 5 | grace | shipped | 8999 | 2024-01-09 |
| 6 | ada | pending | 15999 | 2024-01-10 |
| 7 | linus | shipped | 99 | 2024-02-02 |
| 8 | grace | shipped | 4999 | 2024-02-03 |
`.trim();

export const BLOG_SEED = `
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE posts (id INTEGER PRIMARY KEY, user_id INTEGER, title TEXT, published INTEGER);
CREATE TABLE comments (id INTEGER PRIMARY KEY, post_id INTEGER, user_id INTEGER, body TEXT);
INSERT INTO users (id, name) VALUES (1, 'Ada'), (2, 'Grace'), (3, 'Linus');
INSERT INTO posts (id, user_id, title, published) VALUES
  (1, 1, 'Intro to SQL', 1),
  (2, 1, 'Joins Explained', 1),
  (3, 2, 'Hello World', 0),
  (4, 2, 'Indexing Basics', 1);
INSERT INTO comments (id, post_id, user_id, body) VALUES
  (1, 1, 2, 'Nice post'),
  (2, 1, 3, 'Very clear'),
  (3, 2, 3, 'Helped a lot'),
  (4, 4, 1, 'Great tips'),
  (5, 1, 1, 'Thanks all');
`.trim();

export const BLOG_MD = `
Three tables (seeded with exactly these rows):

\`users\`: (1, 'Ada'), (2, 'Grace'), (3, 'Linus') — columns \`id, name\`. Linus has written no posts.

\`posts\` — columns \`id, user_id, title, published\` (\`user_id\` → users.id, \`published\` is 1/0):

| id | user_id | title | published |
|----|---------|-------|-----------|
| 1 | 1 | Intro to SQL | 1 |
| 2 | 1 | Joins Explained | 1 |
| 3 | 2 | Hello World | 0 |
| 4 | 2 | Indexing Basics | 1 |

\`comments\` — columns \`id, post_id, user_id, body\` (\`post_id\` → posts.id, \`user_id\` is the commenter):

| id | post_id | user_id | body |
|----|---------|---------|------|
| 1 | 1 | 2 | Nice post |
| 2 | 1 | 3 | Very clear |
| 3 | 2 | 3 | Helped a lot |
| 4 | 4 | 1 | Great tips |
| 5 | 1 | 1 | Thanks all |
`.trim();

export const TASKS_SEED = `
CREATE TABLE tasks (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'todo',
  priority INTEGER NOT NULL DEFAULT 0
);
INSERT INTO tasks (id, title, status, priority) VALUES
  (1, 'Write spec', 'done',  2),
  (2, 'Build API',  'doing', 3),
  (3, 'Add tests',  'todo',  1),
  (4, 'Deploy',     'todo',  2),
  (5, 'Write docs', 'todo',  0);
`.trim();

export const TASKS_MD = `
Table \`tasks\` — \`id INTEGER PRIMARY KEY, title TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'todo', priority INTEGER NOT NULL DEFAULT 0\` (seeded with exactly these rows):

| id | title | status | priority |
|----|-------|--------|----------|
| 1 | Write spec | done | 2 |
| 2 | Build API | doing | 3 |
| 3 | Add tests | todo | 1 |
| 4 | Deploy | todo | 2 |
| 5 | Write docs | todo | 0 |
`.trim();
