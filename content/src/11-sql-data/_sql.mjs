// Shared helpers + seed datasets for the sql-data course.
// Expected rows are computed at BUILD TIME by running the reference SQL
// against the seed with node:sqlite, then baked into the test code as literals.
// NOTE: node:sqlite rows have a null prototype, so tests always spread rows
// into plain objects before deepStrictEqual.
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

// `reverse_unordered_selects` makes SQLite return the rows of a SELECT without ORDER BY in reverse scan order.
// The tests run the learner's SELECT with it on, so a query that forgot its ORDER BY fails instead of passing on
// the table's insertion order (review D: "SQL without ORDER BY passes"). At build time the reference must give
// the same rows with the pragma on and off, so every expected result has a fully determined order.
const UNORDERED = 'PRAGMA reverse_unordered_selects = ON;';
function orderedRowsOf(slug, seed, sql, params = []) {
  const plain = rowsOf(seed, sql, params);
  const db = freshDb(seed);
  db.exec(UNORDERED);
  const reversed = db.prepare(sql).all(...params).map((r) => ({ ...r }));
  if (JSON.stringify(plain) !== JSON.stringify(reversed))
    throw new Error(`queryEx ${slug}: the reference result order depends on scan order; add ORDER BY with a unique tie-breaker`);
  return plain;
}

const SETUP = (seed, { unordered = false } = {}) => `
assert.equal(typeof mod.query, 'string', 'export a SQL string named query');
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = ON;');
db.exec(${JSON.stringify(seed)});
${unordered ? `db.exec(${JSON.stringify(UNORDERED)});` : ''}
`;

/** Prompt note for exercises that also run on a second dataset the learner does not see. */
const EXTRA_NOTE = '\n\n*The tests also run your SQL on a copy of this data with a few more rows added, including values exactly on the boundaries, so write the rule the prompt states rather than one that only fits these rows.*';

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
  extraRows,
  difficulty = 2,
  hints = [],
  explanation,
  xp,
  ...meta
}) {
  const run = (data, params, name) => {
    const expected = orderedRowsOf(slug, data, sql, params);
    const argList = params.map((p) => JSON.stringify(p)).join(', ');
    return {
      name,
      code:
        SETUP(data, { unordered: true }) +
        `
const rows = db.prepare(mod.query).all(${argList}).map((r) => ({ ...r }));
assert.deepStrictEqual(rows, ${JSON.stringify(expected)});
`,
    };
  };
  const tests = paramSets.map((params) => {
    const argList = params.map((p) => JSON.stringify(p)).join(', ');
    return run(seed, params, params.length ? `query with params [${argList}] returns the expected rows` : 'query returns the expected rows');
  });
  // A second dataset (seed + extra rows): boundary values and out-of-order rows the shown table lacks.
  if (extraRows) for (const params of paramSets) {
    const argList = params.map((p) => JSON.stringify(p)).join(', ');
    tests.push(run(seed + '\n' + extraRows, params, `also correct with extra rows (boundary values)${params.length ? ` for params [${argList}]` : ''}`));
  }
  return codeEx({
    slug,
    title,
    prompt: extraRows ? prompt + EXTRA_NOTE : prompt,
    difficulty,
    ...meta,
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
  extraRows,
  difficulty = 2,
  hints = [],
  explanation,
  xp,
  ...meta
}) {
  const datasets = extraRows ? [seed, seed + '\n' + extraRows] : [seed];
  const tests = datasets.flatMap((data, d) => paramSets.map((params) => {
    const db = freshDb(data);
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
    return {
      name: (params.length
        ? `run with params [${argList}], then verify table state`
        : 'run the statement, then verify table state') + (d ? ' (with extra boundary rows)' : ''),
      code:
        SETUP(data) +
        `
const info = db.prepare(mod.query).run(${argList});
${changeCheck}
const rows = db.prepare(${JSON.stringify(verify)}).all().map((r) => ({ ...r }));
assert.deepStrictEqual(rows, ${JSON.stringify(expected)});
`,
    };
  }));
  return codeEx({
    slug,
    title,
    prompt: extraRows ? prompt + EXTRA_NOTE : prompt,
    difficulty,
    ...meta,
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
  ...meta // tier, skills, format (kept like the other helpers; additive)
}) {
  const tests = paramSets.map((params) => {
    const db = freshDb(seed);
    const returned = db
      .prepare(sql)
      .all(...params)
      .map((r) => ({ ...r }));
    const expected = db
      .prepare(verify)
      .all()
      .map((r) => ({ ...r }));
    const argList = params.map((p) => JSON.stringify(p)).join(', ');
    return {
      name: `statement returns rows via RETURNING${params.length ? ` (params [${argList}])` : ''}`,
      code:
        SETUP(seed) +
        `
const returned = db.prepare(mod.query).all(${argList}).map((r) => ({ ...r }));
assert.deepStrictEqual(returned, ${JSON.stringify(returned)}, 'the RETURNING clause should hand back the affected rows');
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
    ...meta,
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
  ...meta // tier, skills, format (kept like the other helpers; additive)
}) {
  const tests = probes.map((p) => ({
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
    ...meta,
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
