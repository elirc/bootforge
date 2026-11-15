// Shared helpers + seed datasets for the sql-advanced course (sequel to sql-data).
// Expected rows are computed at BUILD TIME by running the reference SQL against
// the seed with node:sqlite, then baked into the test code as literals.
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
 * mustMatch: optional [{ re, msg }] — case-insensitive regexes the query TEXT
 * must satisfy (e.g. require a WITH clause); keeps "use the construct" honest.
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
  skills,
  reviewOf,
  mustMatch = [],
  extra = [],
  checks = [],
}) {
  const requireLines = mustMatch
    .map((m) => `assert.ok(new RegExp(${JSON.stringify(m.re)}, 'i').test(mod.query), ${JSON.stringify(m.msg)});`)
    .join('\n');
  // extra: [{ name, sql, params? }] — more tests on the seed plus extra statements (hidden data changes),
  // so a query tuned to the printed rows fails. Expected rows still come from the reference SQL.
  const runs = [
    ...paramSets.map((params) => ({ params, data: seed, name: null })),
    ...extra.map((x) => ({ params: x.params ?? paramSets[0] ?? [], data: `${seed}\n${x.sql}`, name: x.name })),
  ];
  const tests = runs.map(({ params, data, name }) => {
    const argList = params.map((p) => JSON.stringify(p)).join(', ');
    return {
      name: name ?? (params.length
        ? `query with params [${argList}] returns the expected rows`
        : 'query returns the expected rows'),
      code:
        SETUP(data) +
        (requireLines ? requireLines + '\n' : '') +
        sqlRowsCheck({ freshDb: () => freshDb(data), sql, params, call: `db.prepare(mod.query).all(${argList}).map((r) => ({ ...r }))` }),
    };
  });
  // checks: [{ name, code }] — hand-written assertions run on the seeded db (`db`, `mod` in scope).
  for (const c of checks) tests.push({ name: c.name, code: SETUP(seed) + (requireLines ? requireLines + '\n' : '') + c.code + '\n' });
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
    ...(skills ? { skills } : {}),
    ...(reviewOf ? { reviewOf } : {}),
  });
}

/**
 * Mutation exercise: learner's query is run with .run(params) `times` times;
 * the test then checks info.changes of the LAST run (optional) and re-SELECTs
 * with `verify` to compare the resulting table state against the reference.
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
  difficulty = 2,
  hints = [],
  explanation,
  xp,
  skills,
  reviewOf,
  extra = [],
}) {
  // extra: [{ name, sql, params? }] — the same check on the seed plus extra statements.
  const runs = [
    ...paramSets.map((params) => ({ params, data: seed, label: null })),
    ...extra.map((x) => ({ params: x.params ?? paramSets[0] ?? [], data: `${seed}\n${x.sql}`, label: x.name })),
  ];
  const tests = runs.map(({ params, data: seed, label }) => {
    const db = freshDb(seed);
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
      name: label ??
        (times === 1
          ? `run${params.length ? ` with params [${argList}]` : ''}`
          : `run ${times} times${params.length ? ` with params [${argList}]` : ''}`) +
        ', then verify table state',
      code:
        SETUP(seed) +
        `
${runBlock}
assert.equal(info.changes, ${changes}, 'expected the last run to report ${changes} changed row(s)');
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
    ...(skills ? { skills } : {}),
    ...(reviewOf ? { reviewOf } : {}),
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
  skills,
  reviewOf,
  extra = [],
}) {
  const runs = [
    ...paramSets.map((params) => ({ params, data: seed, label: null })),
    ...extra.map((x) => ({ params: x.params ?? paramSets[0] ?? [], data: `${seed}\n${x.sql}`, label: x.name })),
  ];
  const tests = runs.map(({ params, data: seed, label }) => {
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
      name: label ?? `statement returns rows via RETURNING${params.length ? ` (params [${argList}])` : ''}`,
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
    ...(skills ? { skills } : {}),
    ...(reviewOf ? { reviewOf } : {}),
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
  skills,
  reviewOf,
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
    ...(skills ? { skills } : {}),
    ...(reviewOf ? { reviewOf } : {}),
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
  skills,
  reviewOf,
  format,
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
    ...(skills ? { skills } : {}),
    ...(reviewOf ? { reviewOf } : {}),
    ...(format ? { format } : {}),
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
