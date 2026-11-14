// Shared helpers + seed datasets for the sql-advanced course (sequel to sql-data).
// Expected rows are computed at BUILD TIME by running the reference SQL against
// the seed with node:sqlite, then baked into the test code as literals.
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

// `reverse_unordered_selects` makes SQLite return the rows of a SELECT without ORDER BY in reverse scan order
// (the same pragma sql-data's helper uses since wave 15). The tests run the learner's SELECT with it on, so a
// query that forgot its ORDER BY fails instead of passing on the table's storage order (review D: "SQL without
// ORDER BY passes"). At build time the reference must give the same rows with the pragma on and off, so every
// expected result has a fully determined order.
const UNORDERED = 'PRAGMA reverse_unordered_selects = ON;';
function orderedRowsOf(slug, seed, sql, params = []) {
  const plain = rowsOf(seed, sql, params);
  const db = freshDb(seed);
  db.exec(UNORDERED);
  const reversed = db.prepare(sql).all(...params).map((r) => ({ ...r }));
  if (JSON.stringify(plain) !== JSON.stringify(reversed))
    throw new Error(`sql-advanced queryEx ${slug}: the reference result order depends on scan order; add ORDER BY with a unique tie-breaker`);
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
const EXTRA_NOTE = '\n\n*The tests also run your SQL on a copy of this data with a few more rows added (values exactly on the boundaries, rows stored out of order), so write the rule the prompt states rather than one that only fits these rows.*';

/**
 * True when the SQL text has an ORDER BY outside every parenthesis (string literals and -- comments ignored), i.e.
 * one that orders the final result rather than a window or a subquery. Self-contained: its source is copied into tests.
 */
export function hasTopLevelOrderBy(query) {
  let s = String(query).replace(/'(?:[^']|'')*'/g, "''").replace(/--[^\n]*/g, ' ');
  let prev;
  do { prev = s; s = s.replace(/\([^()]*\)/g, ' '); } while (s !== prev);
  return /\border\s+by\b/i.test(s);
}

/** Drops undefined metadata (variants pass `reviewOf: p.reviewOf` whether or not it is set). */
const defined = (meta) => Object.fromEntries(Object.entries(meta).filter(([, v]) => v !== undefined));

/**
 * SELECT exercise: learner exports `query` (a SQL string, optionally with ?
 * placeholders). Each paramSet becomes one test that runs the query and
 * deep-equals the rows against what the reference SQL produces, with SQLite's
 * reverse_unordered_selects on (a missing ORDER BY fails).
 * mustMatch: optional [{ re, msg }] — case-insensitive regexes the query TEXT
 * must satisfy (e.g. require a WITH clause); keeps "use the construct" honest.
 * extraRows: optional SQL appended to the seed for a second, hidden dataset (one more test per paramSet), for
 * boundary values and answers that a query hard-coding the visible ids would miss.
 * Other fields (skills, reviewOf, tier, format, ...) pass through to codeEx.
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
  mustMatch = [],
  ...meta
}) {
  extraRows ??= EXTRA_ROWS[slug];
  // A GROUP BY or a window often returns rows already sorted by its key, so a query that dropped its ORDER BY can
  // still match today's rows; the order is part of the contract, so it must be stated at the top level.
  const ordered = hasTopLevelOrderBy(sql) && [seed, ...(extraRows ? [seed + '\n' + extraRows] : [])]
    .some((data) => paramSets.some((params) => rowsOf(data, sql, params).length > 1));
  const requireLines = [
    ...mustMatch.map((m) => `assert.ok(new RegExp(${JSON.stringify(m.re)}, 'i').test(mod.query), ${JSON.stringify(m.msg)});`),
    ...(ordered ? [`const hasTopLevelOrderBy = ${hasTopLevelOrderBy.toString()};`,
      `assert.ok(hasTopLevelOrderBy(mod.query), 'the row order is part of the answer: end the query with an ORDER BY (a GROUP BY or a window does not promise any order)');`] : []),
  ].join('\n');
  const run = (data, params, name) => {
    const expected = orderedRowsOf(slug, data, sql, params);
    const argList = params.map((p) => JSON.stringify(p)).join(', ');
    return {
      name,
      code:
        SETUP(data, { unordered: true }) +
        (requireLines ? requireLines + '\n' : '') +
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
  if (extraRows) for (const params of paramSets) {
    const argList = params.map((p) => JSON.stringify(p)).join(', ');
    tests.push(run(seed + '\n' + extraRows, params, `also correct with extra rows (boundary values, out-of-order rows)${params.length ? ` for params [${argList}]` : ''}`));
  }
  return codeEx({
    slug,
    title,
    prompt: extraRows ? prompt + EXTRA_NOTE : prompt,
    difficulty,
    ...defined(meta),
    starter: 'export const query = `\n  -- your SQL here\n`;\n',
    solution: 'export const query = `\n' + sql.trimEnd() + '\n`;\n',
    tests,
    hints,
    explanation,
    xp,
  });
}

/**
 * Mutation exercise: learner's query is run with .run(params) `times` times;
 * the test then checks info.changes of the LAST run (optional) and re-SELECTs
 * with `verify` to compare the resulting table state against the reference.
 * extraRows: optional SQL appended to the seed for a second dataset (one more test per paramSet).
 */
export function mutationEx({
  slug,
  title,
  prompt,
  seed,
  sql,
  paramSets = [[]],
  times = 1,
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
    let info;
    for (let i = 0; i < times; i++) info = db.prepare(sql).run(...params);
    const expected = db
      .prepare(verify)
      .all()
      .map((r) => ({ ...r }));
    const argList = params.map((p) => JSON.stringify(p)).join(', ');
    const changes = expectChanges === null ? info.changes : expectChanges;
    const runLine = `const info = db.prepare(mod.query).run(${argList});`;
    const runBlock =
      times === 1 ? runLine : `let info;\nfor (let i = 0; i < ${times}; i++) info = db.prepare(mod.query).run(${argList});`;
    return {
      name:
        (times === 1
          ? `run${params.length ? ` with params [${argList}]` : ''}`
          : `run ${times} times${params.length ? ` with params [${argList}]` : ''}`) +
        ', then verify table state' + (d ? ' (with extra boundary rows)' : ''),
      code:
        SETUP(data) +
        `
${runBlock}
assert.equal(info.changes, ${changes}, 'expected the last run to report ${changes} changed row(s)');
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
    ...defined(meta),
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
  ...meta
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
    starter: 'export const query = `\n  -- your SQL here\n`;\n',
    solution: 'export const query = `\n' + sql.trimEnd() + '\n`;\n',
    tests,
    hints,
    explanation,
    xp,
    ...defined(meta),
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
  ...meta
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
    starter: 'export const ddl = `\n  -- your CREATE TABLE statement(s) here\n`;\n',
    solution: 'export const ddl = `\n' + solutionDdl.trimEnd() + '\n`;\n',
    tests,
    hints,
    explanation,
    xp,
    ...defined(meta),
  });
}

/**
 * Script exercise: an existing database (seed) plus learner-exported SQL
 * (`migration`) executed with db.exec, then probed. Used for CREATE INDEX
 * and ALTER TABLE migration drills.
 */
export function scriptEx({
  slug,
  title,
  prompt,
  seed,
  solutionSql,
  probes,
  exportName = 'migration',
  difficulty = 2,
  hints = [],
  explanation,
  xp,
  ...meta
}) {
  const tests = probes.map((p) => ({
    name: p.name,
    code: `
assert.equal(typeof mod.${exportName}, 'string', 'export a SQL string named ${exportName}');
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = ON;');
db.exec(${JSON.stringify(seed)});
db.exec(mod.${exportName});
${p.code}
`,
  }));
  return codeEx({
    slug,
    title,
    prompt,
    difficulty,
    starter: `export const ${exportName} = \`\n  -- your SQL statement(s) here\n\`;\n`,
    solution: `export const ${exportName} = \`\n` + solutionSql.trimEnd() + '\n`;\n',
    tests,
    hints,
    explanation,
    xp,
    ...defined(meta),
  });
}

// ---------------------------------------------------------------------------
// Seed datasets (small, fixed) + markdown descriptions for prompts.
// ---------------------------------------------------------------------------

export const SHOP_SEED = `
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT, city TEXT);
CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, category TEXT, price_cents INTEGER);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER, placed_at TEXT, status TEXT);
CREATE TABLE order_items (id INTEGER PRIMARY KEY, order_id INTEGER, product_id INTEGER, qty INTEGER);
INSERT INTO customers (id, name, city) VALUES
  (1, 'Ada', 'London'),
  (2, 'Grace', 'New York'),
  (3, 'Linus', 'Helsinki'),
  (4, 'Margaret', 'Boston');
INSERT INTO products (id, name, category, price_cents) VALUES
  (1, 'Keyboard', 'electronics', 4999),
  (2, 'Mouse',    'electronics', 1999),
  (3, 'Desk',     'furniture',   12999),
  (4, 'Chair',    'furniture',   8999),
  (5, 'Notebook', 'office',      299),
  (6, 'Pen',      'office',      99);
INSERT INTO orders (id, customer_id, placed_at, status) VALUES
  (1, 1, '2024-01-05', 'shipped'),
  (2, 1, '2024-01-20', 'shipped'),
  (3, 2, '2024-01-22', 'pending'),
  (4, 3, '2024-02-01', 'shipped'),
  (5, 2, '2024-02-10', 'shipped'),
  (6, 1, '2024-02-14', 'cancelled');
INSERT INTO order_items (id, order_id, product_id, qty) VALUES
  (1, 1, 1, 1),
  (2, 1, 2, 2),
  (3, 2, 3, 1),
  (4, 3, 5, 10),
  (5, 3, 2, 1),
  (6, 4, 1, 1),
  (7, 4, 5, 5),
  (8, 5, 2, 1),
  (9, 6, 3, 1);
`.trim();

export const SHOP_MD = `
Four tables (seeded with exactly these rows). \`orders.customer_id\` → customers.id; \`order_items.order_id\` → orders.id; \`order_items.product_id\` → products.id.

\`customers\` — \`id, name, city\`: (1, 'Ada', 'London'), (2, 'Grace', 'New York'), (3, 'Linus', 'Helsinki'), (4, 'Margaret', 'Boston'). Margaret has never placed an order.

\`products\` — \`id, name, category, price_cents\`:

| id | name | category | price_cents |
|----|------|----------|-------------|
| 1 | Keyboard | electronics | 4999 |
| 2 | Mouse | electronics | 1999 |
| 3 | Desk | furniture | 12999 |
| 4 | Chair | furniture | 8999 |
| 5 | Notebook | office | 299 |
| 6 | Pen | office | 99 |

\`orders\` — \`id, customer_id, placed_at, status\`:

| id | customer_id | placed_at | status |
|----|-------------|-----------|--------|
| 1 | 1 | 2024-01-05 | shipped |
| 2 | 1 | 2024-01-20 | shipped |
| 3 | 2 | 2024-01-22 | pending |
| 4 | 3 | 2024-02-01 | shipped |
| 5 | 2 | 2024-02-10 | shipped |
| 6 | 1 | 2024-02-14 | cancelled |

\`order_items\` — \`id, order_id, product_id, qty\`:

| id | order_id | product_id | qty |
|----|----------|------------|-----|
| 1 | 1 | 1 | 1 |
| 2 | 1 | 2 | 2 |
| 3 | 2 | 3 | 1 |
| 4 | 3 | 5 | 10 |
| 5 | 3 | 2 | 1 |
| 6 | 4 | 1 | 1 |
| 7 | 4 | 5 | 5 |
| 8 | 5 | 2 | 1 |
| 9 | 6 | 3 | 1 |
`.trim();

export const EMP_SEED = `
CREATE TABLE employees (
  id INTEGER PRIMARY KEY,
  name TEXT,
  department TEXT,
  salary INTEGER,
  manager_id INTEGER
);
INSERT INTO employees (id, name, department, salary, manager_id) VALUES
  (1,  'Ada',      'Engineering', 9500, NULL),
  (2,  'Grace',    'Engineering', 8700, 1),
  (3,  'Linus',    'Engineering', 9200, 2),
  (4,  'Margaret', 'Data',        8800, 1),
  (5,  'Barbara',  'Data',        7600, 4),
  (6,  'Alan',     'Data',        7600, 4),
  (7,  'Edsger',   'Sales',       6900, 1),
  (8,  'Donald',   'Sales',       6400, 7),
  (9,  'Radia',    'Sales',       6400, 7),
  (10, 'Ken',      'Engineering', 7600, 2);
`.trim();

export const EMP_MD = `
Table \`employees\` (seeded with exactly these rows; \`manager_id\` points at another row of the **same table**, NULL for the top of the org):

| id | name | department | salary | manager_id |
|----|------|------------|--------|------------|
| 1 | Ada | Engineering | 9500 | NULL |
| 2 | Grace | Engineering | 8700 | 1 |
| 3 | Linus | Engineering | 9200 | 2 |
| 4 | Margaret | Data | 8800 | 1 |
| 5 | Barbara | Data | 7600 | 4 |
| 6 | Alan | Data | 7600 | 4 |
| 7 | Edsger | Sales | 6900 | 1 |
| 8 | Donald | Sales | 6400 | 7 |
| 9 | Radia | Sales | 6400 | 7 |
| 10 | Ken | Engineering | 7600 | 2 |
`.trim();

export const REVENUE_SEED = `
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer TEXT,
  region TEXT,
  status TEXT,
  total_cents INTEGER,
  placed_at TEXT
);
INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES
  (1,  'ada',      'north', 'shipped',   4999,  '2024-01-05'),
  (2,  'grace',    'south', 'pending',   1999,  '2024-01-06'),
  (3,  'ada',      'north', 'shipped',   12999, '2024-01-09'),
  (4,  'linus',    'west',  'cancelled', 299,   '2024-01-12'),
  (5,  'grace',    'south', 'shipped',   8999,  '2024-01-15'),
  (6,  'margaret', 'north', 'refunded',  5999,  '2024-01-20'),
  (7,  'ada',      'north', 'pending',   15999, '2024-02-02'),
  (8,  'linus',    'west',  'shipped',   99,    '2024-02-05'),
  (9,  'grace',    'south', 'shipped',   4999,  '2024-02-09'),
  (10, 'margaret', 'north', 'shipped',   7499,  '2024-02-14'),
  (11, 'linus',    'west',  'pending',   3499,  '2024-03-01'),
  (12, 'ada',      'north', 'shipped',   2499,  '2024-03-03');
`.trim();

export const REVENUE_MD = `
Table \`orders\` (seeded with exactly these rows):

| id | customer | region | status | total_cents | placed_at |
|----|----------|--------|--------|-------------|-----------|
| 1 | ada | north | shipped | 4999 | 2024-01-05 |
| 2 | grace | south | pending | 1999 | 2024-01-06 |
| 3 | ada | north | shipped | 12999 | 2024-01-09 |
| 4 | linus | west | cancelled | 299 | 2024-01-12 |
| 5 | grace | south | shipped | 8999 | 2024-01-15 |
| 6 | margaret | north | refunded | 5999 | 2024-01-20 |
| 7 | ada | north | pending | 15999 | 2024-02-02 |
| 8 | linus | west | shipped | 99 | 2024-02-05 |
| 9 | grace | south | shipped | 4999 | 2024-02-09 |
| 10 | margaret | north | shipped | 7499 | 2024-02-14 |
| 11 | linus | west | pending | 3499 | 2024-03-01 |
| 12 | ada | north | shipped | 2499 | 2024-03-03 |
`.trim();

export const SALES_SEED = `
CREATE TABLE sales (
  id INTEGER PRIMARY KEY,
  rep TEXT,
  region TEXT,
  month TEXT,
  amount INTEGER
);
INSERT INTO sales (id, rep, region, month, amount) VALUES
  (1,  'ada',   'north', '2024-01', 500),
  (2,  'grace', 'south', '2024-01', 700),
  (3,  'linus', 'north', '2024-01', 300),
  (4,  'ada',   'north', '2024-02', 800),
  (5,  'grace', 'south', '2024-02', 400),
  (6,  'linus', 'north', '2024-02', 900),
  (7,  'ada',   'north', '2024-03', 600),
  (8,  'grace', 'south', '2024-03', 1000),
  (9,  'linus', 'north', '2024-03', 200),
  (10, 'ada',   'north', '2024-04', 700),
  (11, 'grace', 'south', '2024-04', 650),
  (12, 'linus', 'north', '2024-04', 950);
`.trim();

export const SALES_MD = `
Table \`sales\` (seeded with exactly these rows — one row per rep per month):

| id | rep | region | month | amount |
|----|-----|--------|-------|--------|
| 1 | ada | north | 2024-01 | 500 |
| 2 | grace | south | 2024-01 | 700 |
| 3 | linus | north | 2024-01 | 300 |
| 4 | ada | north | 2024-02 | 800 |
| 5 | grace | south | 2024-02 | 400 |
| 6 | linus | north | 2024-02 | 900 |
| 7 | ada | north | 2024-03 | 600 |
| 8 | grace | south | 2024-03 | 1000 |
| 9 | linus | north | 2024-03 | 200 |
| 10 | ada | north | 2024-04 | 700 |
| 11 | grace | south | 2024-04 | 650 |
| 12 | linus | north | 2024-04 | 950 |
`.trim();

export const CATEGORY_SEED = `
CREATE TABLE categories (id INTEGER PRIMARY KEY, name TEXT, parent_id INTEGER);
INSERT INTO categories (id, name, parent_id) VALUES
  (1, 'All',         NULL),
  (2, 'Electronics', 1),
  (3, 'Computers',   2),
  (4, 'Laptops',     3),
  (5, 'Desktops',    3),
  (6, 'Audio',       2),
  (7, 'Home',        1),
  (8, 'Kitchen',     7);
`.trim();

export const CATEGORY_MD = `
Table \`categories\` (seeded with exactly these rows; \`parent_id\` points at the parent category, NULL at the root):

| id | name | parent_id |
|----|------|-----------|
| 1 | All | NULL |
| 2 | Electronics | 1 |
| 3 | Computers | 2 |
| 4 | Laptops | 3 |
| 5 | Desktops | 3 |
| 6 | Audio | 2 |
| 7 | Home | 1 |
| 8 | Kitchen | 7 |

The tree: All → (Electronics → (Computers → (Laptops, Desktops), Audio), Home → Kitchen).
`.trim();

export const SETTINGS_SEED = `
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT INTO settings (key, value) VALUES ('theme', 'light'), ('lang', 'en');
`.trim();

export const SETTINGS_MD = `
Table \`settings\` — \`key TEXT PRIMARY KEY, value TEXT NOT NULL\` (seeded with exactly these rows):

| key | value |
|-----|-------|
| lang | en |
| theme | light |
`.trim();

export const VISITS_SEED = `
CREATE TABLE visits (page TEXT PRIMARY KEY, hits INTEGER NOT NULL);
INSERT INTO visits (page, hits) VALUES ('/home', 5), ('/about', 2);
`.trim();

export const VISITS_MD = `
Table \`visits\` — \`page TEXT PRIMARY KEY, hits INTEGER NOT NULL\` (seeded with exactly these rows):

| page | hits |
|------|------|
| /about | 2 |
| /home | 5 |
`.trim();

export const CONTACTS_SEED = `
CREATE TABLE contacts (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
INSERT INTO contacts (id, email, name, updated_at) VALUES
  (1, 'ada@example.com',   'Ada',   '2024-02-01'),
  (2, 'grace@example.com', 'Grace', '2024-03-01');
`.trim();

export const CONTACTS_MD = `
Table \`contacts\` — \`id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, updated_at TEXT NOT NULL\` (seeded with exactly these rows):

| id | email | name | updated_at |
|----|-------|------|------------|
| 1 | ada@example.com | Ada | 2024-02-01 |
| 2 | grace@example.com | Grace | 2024-03-01 |
`.trim();

export const SCORES_SEED = `
CREATE TABLE scores (player TEXT PRIMARY KEY, high_score INTEGER NOT NULL);
INSERT INTO scores (player, high_score) VALUES ('ada', 900), ('grace', 1200);
`.trim();

export const SCORES_MD = `
Table \`scores\` — \`player TEXT PRIMARY KEY, high_score INTEGER NOT NULL\` (seeded with exactly these rows):

| player | high_score |
|--------|------------|
| ada | 900 |
| grace | 1200 |
`.trim();

export const STOCK_SEED = `
CREATE TABLE stock (
  id INTEGER PRIMARY KEY,
  warehouse TEXT NOT NULL,
  sku TEXT NOT NULL,
  qty INTEGER NOT NULL,
  UNIQUE (warehouse, sku)
);
INSERT INTO stock (warehouse, sku, qty) VALUES ('BER', 'KB-01', 4), ('MUC', 'KB-01', 9);
`.trim();

export const STOCK_MD = `
Table \`stock\` — \`id INTEGER PRIMARY KEY, warehouse TEXT NOT NULL, sku TEXT NOT NULL, qty INTEGER NOT NULL, UNIQUE (warehouse, sku)\` (seeded with exactly these rows):

| id | warehouse | sku | qty |
|----|-----------|-----|-----|
| 1 | BER | KB-01 | 4 |
| 2 | MUC | KB-01 | 9 |
`.trim();

// ---------------------------------------------------------------------------
// Hidden second datasets (queryEx `extraRows`, looked up by slug). Each one adds the rows the visible seed lacks:
// a value exactly on the prompt's boundary (so `>` vs `>=` matters), a second matching row (so a reversed sort
// fails), or new matches with ids a query could not have copied from the shown table (review D,
// never-ordered-products: `WHERE id IN (4, 6)` passed).
// ---------------------------------------------------------------------------
export const EXTRA_ROWS = {
  // SHOP_SEED
  'never-ordered-products': "INSERT INTO products (id, name, category, price_cents) VALUES (9, 'Stapler', 'office', 499), (7, 'Lamp', 'furniture', 2999);\nINSERT INTO order_items (id, order_id, product_id, qty) VALUES (10, 5, 4, 1);",
  'customers-no-orders': "INSERT INTO customers (id, name, city) VALUES (6, 'Alan', 'Leeds'), (5, 'Barbara', 'Paris');\nINSERT INTO orders (id, customer_id, placed_at, status) VALUES (7, 4, '2024-03-01', 'pending');",
  'pricier-than-category': "INSERT INTO products (id, name, category, price_cents) VALUES (8, 'Rake', 'garden', 1500), (7, 'Hose', 'garden', 1500);",
  // EMP_SEED
  'earns-more-than-manager': "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (12, 'Joan', 'Data', 9000, 4), (11, 'Hedy', 'Sales', 6900, 7);",
  'above-company-avg': "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Frances', 'Engineering', 7870, 2);",
  'above-dept-avg': "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (12, 'Hopper', 'Legal', 7000, 1), (11, 'Mary', 'Legal', 7000, 1);",
  'param-above-dept-avg': "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Frances', 'Data', 8750, 4);",
  // REVENUE_SEED
  'big-customers-having': "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'hedy', 'east', 'shipped', 15000, '2024-03-05');",
  'busy-months': "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (14, 'ada', 'north', 'shipped', 2000, '2024-04-09'), (13, 'hedy', 'east', 'shipped', 1000, '2024-04-02');",
  'param-month-threshold': "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'hedy', 'east', 'shipped', 10000, '2024-04-02');",
  'big-spenders-derived': "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (14, 'joan', 'west', 'shipped', 30002, '2024-03-06'), (13, 'hedy', 'east', 'shipped', 19978, '2024-03-05');",
  'cte-used-twice': "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (14, 'joan', 'west', 'shipped', 30002, '2024-03-06'), (13, 'hedy', 'east', 'shipped', 19978, '2024-03-05');",
  'two-ctes-best-month': "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (14, 'ada', 'north', 'shipped', 20000, '2024-04-09'), (13, 'hedy', 'east', 'shipped', 20000, '2024-04-02');",
  'size-buckets':"INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'hedy', 'east', 'shipped', 5000, '2024-03-05');",
  'orders-above-month-avg': "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (14, 'ada', 'north', 'pending', 3000, '2024-04-09'), (13, 'hedy', 'east', 'shipped', 3000, '2024-04-02');",
};
