// "Postgres in Practice" (agent c12, wave 15 round 2; B-electives "add Postgres and EXPLAIN", rv-reinforce-a gap 7).
// The sandbox is SQLite (node:sqlite, SQLite 3.49), so Postgres-only syntax is taught through reading and prediction
// items (quizzes over shown plans and psql output, reviews, an estimate, a debugging session, explain-backs). Where
// SQLite has the same feature (RETURNING, ON CONFLICT with a partial-index target, JSON ->/->> and json_each,
// expression and partial indexes, EXPLAIN QUERY PLAN, STRICT tables, COLLATE NOCASE, FTS5) the items run real SQL.
import { lesson, module_, quiz, codeEx, writtenEx, reviewEx, branchEx, estimateEx, spotEx, retrieve, code } from '../_lib.mjs';
import { queryEx, mutationEx, returningEx, ddlEx, scriptEx, STOCK_SEED, STOCK_MD } from './_sql.mjs';

const PG = 'postgres';
const PERF = 'sql-performance';

const explainBack = ({ slug, title, prompt, solution, rubric, hints, explanation, skills }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });

// ============================================================================ lesson 1: from SQLite to Postgres

const ORDERS_SEED = `
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, placed_at TEXT NOT NULL, total_cents INTEGER NOT NULL);
INSERT INTO orders (id, customer_id, placed_at, total_cents) VALUES
  (1, 1, '2024-01-05', 4999),
  (2, 2, '2024-01-06', 1999),
  (3, 1, '2024-02-01', 2500),
  (4, 3, '2024-02-03', 899),
  (5, 2, '2024-03-01', 1500),
  (6, 1, '2024-02-01', 700);
`.trim();

const ORDERS_MD = `
Table \`orders\` — \`id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, placed_at TEXT NOT NULL, total_cents INTEGER NOT NULL\` (seeded with exactly these rows):

| id | customer_id | placed_at | total_cents |
|----|-------------|-----------|-------------|
| 1 | 1 | 2024-01-05 | 4999 |
| 2 | 2 | 2024-01-06 | 1999 |
| 3 | 1 | 2024-02-01 | 2500 |
| 4 | 3 | 2024-02-03 | 899 |
| 5 | 2 | 2024-03-01 | 1500 |
| 6 | 1 | 2024-02-01 | 700 |

Customer 1 placed two orders on 2024-02-01 (ids 3 and 6).
`.trim();

const fromSqlite = lesson(
  'from-sqlite-to-postgres',
  'From SQLite to Postgres',
  `
> **Retrieve from course 11.** You met the dialect table in [Money, dates and booleans in SQL](/lesson/sql-data/mutations-and-modeling/money-dates-booleans): identity columns, \`timestamptz\`, real booleans, \`$1\` placeholders. This lesson is about what *breaks* when an app that was only ever tested on SQLite meets Postgres.

## SQLite is forgiving; Postgres is strict and concurrent

Most CRUD SQL runs unchanged on both. The surprises come from four places.

**1. Types.** SQLite column types are *affinities*: an \`INTEGER\` column happily stores the text \`'12abc'\`. Postgres rejects it. SQLite can be made strict per table:

\`\`\`sql
CREATE TABLE line_items (
  id INTEGER PRIMARY KEY,
  qty INTEGER NOT NULL CHECK (qty > 0)
) STRICT;
INSERT INTO line_items (qty) VALUES ('12abc');  -- SQLite STRICT and Postgres: error
INSERT INTO line_items (qty) VALUES ('3');      -- both: stored as the integer 3
\`\`\`

Line by line: \`STRICT\` makes SQLite check every value against the declared type, as Postgres always does. \`'12abc'\` cannot become an integer, so the insert fails instead of storing text; \`'3'\` converts losslessly and is stored as a number. A STRICT table in your tests catches the type bugs Postgres would catch in production.

**2. SQLite-only syntax.** \`INSERT OR IGNORE\`, \`INSERT OR REPLACE\` and \`AUTOINCREMENT\` do not exist in Postgres: write \`ON CONFLICT ... DO NOTHING / DO UPDATE\` and \`GENERATED ALWAYS AS IDENTITY\`. SQLite also accepts *bare columns* beside an aggregate (\`SELECT customer_id, id, MAX(placed_at) ... GROUP BY customer_id\`); Postgres refuses: every selected column must be grouped or aggregated. Use a window function instead.

**3. Identifiers.** Postgres folds unquoted names to lower case. An ORM that created \`"userId"\` with quotes forces you to quote it forever; \`SELECT userId\` looks for \`userid\` and fails.

**4. Concurrency.** SQLite lets one writer in at a time, so a read-then-write in application code never races in your tests. Postgres runs requests truly concurrently under READ COMMITTED: two requests that both read \`qty = 1\` and both write \`qty = 0\` sell the last item twice. Do the arithmetic in one guarded statement (\`UPDATE stock SET qty = qty - ? WHERE ... AND qty >= ?\`) or lock the row with \`SELECT ... FOR UPDATE\`.

### Common mistakes

- Trusting a green SQLite test suite as proof the Postgres version works. Run the suite against Postgres before you ship.
- Porting \`CURRENT_TIMESTAMP\` text columns as \`text\`: use \`timestamptz\` with \`DEFAULT now()\`.
- Keeping \`WHERE email LIKE $1\` for a lookup: Postgres LIKE is case-sensitive and treats \`%\` and \`_\` in the input as wildcards.
`,
  [
    retrieve('sql-data/mutations-and-modeling/money-dates-booleans', quiz({
      slug: 'quiz-port-created-at',
      title: 'Port two columns',
      prompt: "A SQLite table has `created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` and `paid INTEGER NOT NULL DEFAULT 0 CHECK (paid IN (0, 1))`. Which Postgres columns keep the same meaning?",
      options: [
        '`created_at timestamptz NOT NULL DEFAULT now()` and `paid boolean NOT NULL DEFAULT false`',
        '`created_at timestamp NOT NULL DEFAULT now()` and `paid smallint NOT NULL DEFAULT 0 CHECK (paid IN (0, 1))`',
        "`created_at text NOT NULL DEFAULT now()::text` and `paid boolean NOT NULL DEFAULT 0`",
        '`created_at date NOT NULL DEFAULT current_date` and `paid bit NOT NULL DEFAULT 0`',
      ],
      answer: 0,
      tier: 'core',
      skills: [PG, 'schema-design'],
      hints: ['Which Postgres type stores an instant (UTC), and which stores a true/false flag?'],
      explanation: '`timestamptz` stores an instant (UTC internally) and `now()` is the transaction start time; plain `timestamp` drops the zone, `text` keeps the sorting problems, and `date` loses the time. Postgres has a real `boolean`, so the 0/1 CHECK is no longer needed (and `DEFAULT 0` is a type error for a boolean).',
    })),
    quiz({
      slug: 'quiz-bare-column-postgres',
      title: 'A query SQLite accepts',
      prompt: 'This runs on SQLite: `SELECT customer_id, id, MAX(placed_at) FROM orders GROUP BY customer_id`. What does Postgres do with it?',
      options: [
        'It rejects the query: `id` is neither grouped nor aggregated',
        "It returns the id of each customer's latest order, as SQLite does",
        'It returns an arbitrary id per customer and logs a warning',
        'It returns one row per order, because id is not grouped',
      ],
      answer: 0,
      skills: [PG, 'sql-aggregation'],
      hints: ['Postgres requires every selected column to be in GROUP BY or inside an aggregate.'],
      explanation: 'Postgres fails with "column orders.id must appear in the GROUP BY clause or be used in an aggregate function". SQLite\'s bare-column rule (take the value from the row that produced the MAX) is an extension, and with ties it picks one row without saying which. The portable query ranks rows with ROW_NUMBER and keeps rank 1.',
    }),
    ddlEx({
      slug: 'strict-line-items',
      title: 'A table as strict as Postgres',
      tier: 'core',
      skills: [PG, 'schema-design'],
      prompt: 'Postgres rejects `\'12abc\'` in an integer column; SQLite stores it as text unless the table is `STRICT`. Export `ddl` creating a **STRICT** table `line_items (id INTEGER PRIMARY KEY, sku TEXT NOT NULL, qty INTEGER NOT NULL CHECK (qty > 0), price_cents INTEGER NOT NULL)`, so your tests catch the type errors Postgres would.',
      solutionDdl: 'CREATE TABLE line_items (\n  id INTEGER PRIMARY KEY,\n  sku TEXT NOT NULL,\n  qty INTEGER NOT NULL CHECK (qty > 0),\n  price_cents INTEGER NOT NULL\n) STRICT;',
      probes: [
        { name: 'text that is not a number is rejected in an INTEGER column', code: "assert.throws(() => db.prepare(\"INSERT INTO line_items (sku, qty, price_cents) VALUES ('KB-01', '12abc', 4999)\").run(), /cannot store TEXT/, 'a STRICT table refuses text in an INTEGER column');" },
        { name: 'a fractional price is rejected too', code: "assert.throws(() => db.prepare(\"INSERT INTO line_items (sku, qty, price_cents) VALUES ('KB-01', 1, 49.99)\").run(), /cannot store REAL/, 'price_cents must be an integer number of cents');" },
        { name: "'3' is stored as the integer 3, and qty 0 fails the CHECK", code: "db.prepare(\"INSERT INTO line_items (sku, qty, price_cents) VALUES ('KB-01', '3', 4999)\").run();\nassert.deepStrictEqual({ ...db.prepare('SELECT qty, typeof(qty) AS t FROM line_items').get() }, { qty: 3, t: 'integer' });\nassert.throws(() => db.prepare(\"INSERT INTO line_items (sku, qty, price_cents) VALUES ('KB-02', 0, 100)\").run(), /CHECK/);" },
        { name: 'the table is declared STRICT', code: "const t = db.prepare(\"SELECT strict FROM pragma_table_list WHERE name = 'line_items'\").get();\nassert.ok(t, 'expected a table named line_items');\nassert.equal(t.strict, 1, 'end the CREATE TABLE with STRICT');" },
      ],
      hints: ['`STRICT` goes after the closing parenthesis of the column list.', 'Keep the CHECK on qty: STRICT checks types, not ranges.'],
      explanation: 'STRICT turns SQLite\'s type affinities into type checks: values that convert losslessly (the text `3`) are stored as integers, everything else is an error, as in Postgres. The CHECK still guards the range. Developing against STRICT tables (or against Postgres itself) moves these failures from production into your tests.',
    }),
    queryEx({
      slug: 'latest-order-portable',
      title: 'Latest order per customer, portable',
      tier: 'core',
      skills: [PG, 'sql-aggregation'],
      prompt: `Export \`query\` returning each customer's **latest** order as \`customer_id\`, \`id\`, \`placed_at\`: one row per customer, and on a tie of \`placed_at\` the **higher** \`id\` wins. Order by \`customer_id\`. Write it so Postgres accepts it too: no bare columns beside an aggregate.\n\n${ORDERS_MD}`,
      seed: ORDERS_SEED,
      sql: 'WITH ranked AS (SELECT customer_id, id, placed_at, ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY placed_at DESC, id DESC) AS rn FROM orders) SELECT customer_id, id, placed_at FROM ranked WHERE rn = 1 ORDER BY customer_id',
      extraRows: "INSERT INTO orders (id, customer_id, placed_at, total_cents) VALUES (8, 4, '2024-04-02', 300), (7, 4, '2024-04-02', 100), (9, 3, '2024-01-01', 50);",
      hints: [
        'Rank each customer\'s orders newest first in a CTE, then keep rank 1.',
        'The window needs a tie-breaker: `ORDER BY placed_at DESC, id DESC`.',
      ],
      explanation: 'ROW_NUMBER over `PARTITION BY customer_id ORDER BY placed_at DESC, id DESC` gives exactly one rank-1 row per customer, ties settled by the higher id, and the outer query keeps it. This is the same top-N pattern as in the window-functions module, and it runs on SQLite and Postgres alike (Postgres also has `SELECT DISTINCT ON (customer_id) ... ORDER BY customer_id, placed_at DESC, id DESC`, which SQLite lacks).',
    }),
    quiz({
      slug: 'quiz-quoted-identifiers',
      title: 'Quoted names from an ORM',
      prompt: 'An ORM created `CREATE TABLE "Users" ("userId" integer PRIMARY KEY, "email" text)` in Postgres. Which hand-written query fails?',
      options: [
        '`SELECT userId FROM Users`',
        '`SELECT "userId" FROM "Users"`',
        '`SELECT u."userId", email FROM "Users" AS u`',
        '`SELECT count(*) FROM "Users"`',
      ],
      answer: 0,
      skills: [PG],
      hints: ['What does Postgres do to an identifier written without quotes?'],
      explanation: 'Unquoted identifiers are folded to lower case, so `SELECT userId FROM Users` looks for column `userid` in table `users`, and neither exists. Names created with quotes keep their case and must be quoted every time; `email` was lower case to begin with, so it works either way. Prefer snake_case names that never need quotes.',
    }),
    quiz({
      slug: 'quiz-lost-update-postgres',
      title: 'Two orders for the last item',
      prompt: 'A handler reads `qty` with a SELECT, subtracts in JavaScript, then runs `UPDATE stock SET qty = ? WHERE sku = ?`. Its tests on SQLite never failed. On Postgres (default READ COMMITTED), two orders for the **last** item arrive together. What happens?',
      options: [
        'Both read 1 and both write 0: the item is sold twice',
        'The second request waits for the first COMMIT, then reads 0 and refuses the order',
        'The second UPDATE fails with a serialization error',
        'Postgres locks the whole table for the first request, as SQLite does',
      ],
      answer: 0,
      skills: [PG, 'sql-transactions'],
      hints: ['Does a plain SELECT take a lock in Postgres?'],
      explanation: 'A plain SELECT takes no lock, so both requests read 1, compute 0 and write 0: a lost update. SQLite hid it because only one writer runs at a time. Fix it in the database: `UPDATE stock SET qty = qty - 1 WHERE sku = ? AND qty >= 1` and check the changed-row count, or `SELECT ... FOR UPDATE` inside the transaction. Serialization errors only appear at SERIALIZABLE (or REPEATABLE READ) isolation.',
    }),
    mutationEx({
      slug: 'atomic-decrement',
      title: 'Decrement stock in one guarded statement',
      skills: [PG, 'sql-transactions'],
      prompt: `Export \`query\`: one UPDATE (no SELECT first) that takes an amount of stock away from one warehouse's SKU **only when enough is left**, so concurrent orders can never take it below zero. Use four \`?\` placeholders in this order: the amount, the warehouse, the SKU, the amount again: \`SET qty = qty - ?\`, then \`WHERE warehouse = ? AND sku = ? AND qty >= ?\`. The handler reads \`changes\`: 1 means reserved, 0 means "not enough stock". Tests run \`[3, "BER", "KB-01", 3]\`, \`[5, "BER", "KB-01", 5]\` (only 4 in stock: nothing changes) and \`[4, "BER", "KB-01", 4]\` (exactly enough).\n\n${STOCK_MD}`,
      seed: STOCK_SEED,
      sql: 'UPDATE stock SET qty = qty - ? WHERE warehouse = ? AND sku = ? AND qty >= ?',
      paramSets: [[3, 'BER', 'KB-01', 3], [5, 'BER', 'KB-01', 5], [4, 'BER', 'KB-01', 4]],
      verify: 'SELECT warehouse, sku, qty FROM stock ORDER BY id',
      hints: ['The guard `qty >= ?` belongs in the WHERE clause of the same UPDATE.', 'Do the subtraction in SQL (`qty = qty - ?`), not with a value read earlier.'],
      explanation: 'The database evaluates the guard and the subtraction on the current row inside one statement, and Postgres row-locks it while it does, so two concurrent decrements cannot both see the old quantity. `changes` tells the handler whether the reservation happened; 0 becomes a 409 "out of stock". Exactly enough stock (4 of 4) is allowed, which is why the guard is `>=`.',
    }),
    reviewEx({
      slug: 'review-port-to-postgres',
      title: 'Review: a schema ported unchanged',
      tier: 'core',
      lang: 'sql',
      skills: [PG, 'schema-design'],
      prompt: 'This file was copied from the SQLite version of the app into the first Postgres migration "unchanged". Signup must ignore an email that already exists, and login looks the account up by email, ignoring case. Flag each line that is wrong on Postgres and tag it.',
      code: code`
        -- 0001_users.sql (ported from SQLite, unchanged)
        CREATE TABLE users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          email TEXT NOT NULL UNIQUE,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        -- signup
        INSERT OR IGNORE INTO users (email) VALUES ($1);

        -- login lookup
        SELECT id FROM users WHERE email LIKE $1;
      `,
      issues: [
        { match: 'AUTOINCREMENT', category: 'bug', note: 'AUTOINCREMENT is SQLite syntax and fails in Postgres. Use `id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY`.' },
        { match: 'created_at TEXT', category: 'bug', note: 'A text timestamp without a zone keeps every sorting and time-zone problem. Use `created_at timestamptz NOT NULL DEFAULT now()`.' },
        { match: 'INSERT OR IGNORE', category: 'bug', note: 'Postgres has no INSERT OR IGNORE. Write `INSERT INTO users (email) VALUES ($1) ON CONFLICT (email) DO NOTHING`.' },
        { match: 'email LIKE $1', category: 'bug', note: 'Postgres LIKE is case-sensitive, and `%` or `_` in the typed email act as wildcards. Compare `lower(email) = lower($1)` with an index on `lower(email)` (or use citext).' },
      ],
      hints: ['Read each statement as Postgres would: syntax, types, then behaviour.', 'There are four problems.'],
      explanation: 'A schema port is a line-by-line review, not a copy: SQLite-only syntax fails loudly at the first migration, while the type and LIKE differences fail quietly later. Note that `UNIQUE` on `email` is case-sensitive in both databases; a case-insensitive unique email needs a unique index on `lower(email)`.',
    }),
    explainBack({
      slug: 'explain-port-sqlite-habits',
      title: 'Explain: what breaks when SQLite code meets Postgres',
      skills: [PG],
      prompt: 'In 2–3 sentences, name two SQLite habits that break on Postgres, and explain why an app whose tests all pass on SQLite can still lose updates on Postgres.',
      solution: 'SQLite accepts what Postgres rejects: text in an INTEGER column, bare columns beside an aggregate, and SQLite-only syntax such as INSERT OR IGNORE. SQLite also runs one writer at a time, so a read-then-write race never shows in its tests, while Postgres runs requests concurrently. So guard writes in one statement and run the tests on Postgres.',
      rubric: [
        { id: 'habits', label: 'Names two habits: type affinity, bare GROUP BY columns, OR IGNORE/OR REPLACE/AUTOINCREMENT, ? placeholders or case-insensitive LIKE.' },
        { id: 'why-concurrency', label: 'Says SQLite serializes writers, so read-then-write races only appear on Postgres.' },
        { id: 'fix', label: 'Says to write guarded single statements (or row locks) and to test against Postgres.' },
      ],
      hints: ['One difference is about what the database accepts; the other is about how many writers run at once.'],
      explanation: 'SQLite is an excellent test and development database as long as you know where it is more forgiving than production.',
    }),
  ],
);

// ============================================================================ lesson 2: RETURNING and ON CONFLICT

const TAGS_SEED = `
CREATE TABLE tags (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
INSERT INTO tags (id, name) VALUES (1, 'sql'), (2, 'react');
`.trim();

const TASKS_SEED = `
CREATE TABLE tasks (id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL, title TEXT NOT NULL);
INSERT INTO tasks (id, owner_id, title) VALUES (1, 1, 'Write spec'), (2, 2, 'Build API'), (3, 1, 'Add tests');
`.trim();

const SUBS_SEED = `
CREATE TABLE subscriptions (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, plan TEXT NOT NULL, status TEXT NOT NULL);
CREATE UNIQUE INDEX ux_one_active ON subscriptions (user_id) WHERE status = 'active';
INSERT INTO subscriptions (id, user_id, plan, status) VALUES (1, 1, 'free', 'cancelled'), (2, 1, 'pro', 'active'), (3, 2, 'free', 'cancelled');
`.trim();

const returningLesson = lesson(
  'returning-on-conflict',
  'RETURNING and ON CONFLICT in Postgres',
  `
> **Retrieve.** An upsert decides insert-or-update in one statement through a unique constraint ([UPSERT: ON CONFLICT done right](/lesson/sql-advanced/transactions-upserts/upserts)), and a write scoped by id and owner answers 404 when it changed nothing ([Insert, update and delete](/lesson/sql-data/mutations-and-modeling/insert-update-delete)). This lesson adds what Postgres code does with them: return the row, tell inserts from updates, and target a partial index.

## Write and read in one round trip

\`RETURNING\` works on INSERT, UPDATE and DELETE in Postgres and in SQLite 3.35+. A create endpoint gets the new id, defaults included, without a second query; a delete gets the deleted row, and **no row back means 404**:

\`\`\`sql
DELETE FROM tasks WHERE id = $1 AND owner_id = $2 RETURNING id, title;
\`\`\`

Line by line: the WHERE scopes the delete to the owner, so another user's id deletes nothing; RETURNING hands back exactly the rows the statement removed. The handler answers 200 with the row, or 404 when the array is empty. There is no window between "check" and "write" for another request to use.

### Get-or-create, and the DO NOTHING trap

\`\`\`sql
INSERT INTO tags (name) VALUES ($1)
ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
RETURNING id, name;
\`\`\`

\`ON CONFLICT DO NOTHING RETURNING id\` looks like get-or-create but returns **no row** when the tag exists, because nothing was written. A no-op \`DO UPDATE\` makes the existing row "written", so RETURNING includes it. (In Postgres that update still writes a new row version and fires triggers; on hot rows, a follow-up \`SELECT\` after DO NOTHING is the cheaper alternative.)

Postgres extras you will read in real code:

- \`RETURNING id, (xmax = 0) AS inserted\` tells inserts (\`t\`) from updates (\`f\`).
- Each attempted insert takes the next identity value **even when the conflict arm runs**, so ids have gaps. Ids are labels, not counts.
- A partial unique index is a valid conflict target only with its predicate: \`ON CONFLICT (user_id) WHERE status = 'active'\` (SQLite accepts the same syntax).
- **Writable CTEs**: \`WITH done AS (DELETE ... RETURNING *) INSERT INTO archive SELECT * FROM done\` moves rows in one statement. SQLite has no DML inside WITH; there you use a transaction.

### Common mistakes

- Running a SELECT after the INSERT to "get the id", or reading \`MAX(id)\`: another request may insert in between.
- Treating DO NOTHING + RETURNING as get-or-create.
- Assuming ids are consecutive or count anything.
`,
  [
    retrieve('sql-advanced/transactions-upserts/upsert-not-check-then-insert', quiz({
      slug: 'quiz-get-or-create-race',
      title: 'Two requests create the same tag',
      prompt: '`getOrCreateTag(name)` runs `SELECT id FROM tags WHERE name = ?` and INSERTs when no row came back. `tags.name` is UNIQUE. Two requests tag a post `sql` at the same moment, and the tag does not exist yet. What can happen?',
      options: [
        'Both see no row, and the second INSERT fails on the UNIQUE constraint',
        'The second SELECT blocks until the first request\'s INSERT commits, then sees the new row',
        'Both INSERTs succeed and the database merges the two rows',
        'Nothing: a SELECT followed by an INSERT in one handler is atomic',
      ],
      answer: 0,
      tier: 'core',
      skills: [PG, 'sql-transactions'],
      hints: ['Draw both requests on a timeline. When does each run its SELECT?'],
      explanation: 'Both SELECTs can run before either INSERT, so both decide to insert; the UNIQUE constraint rejects the second (without it, a duplicate tag would land). One `INSERT ... ON CONFLICT (name) DO UPDATE ... RETURNING id` decides inside the database and gives both requests the same id.',
    })),
    quiz({
      slug: 'quiz-do-nothing-returning',
      title: 'DO NOTHING with RETURNING',
      prompt: "`INSERT INTO tags (name) VALUES ('sql') ON CONFLICT (name) DO NOTHING RETURNING id` runs when the tag `sql` (id 1) already exists. What does the driver get back?",
      options: [
        'No rows at all',
        "The existing row's id, `1`",
        'The id the new row would have received',
        'An error: DO NOTHING cannot have RETURNING',
      ],
      answer: 0,
      skills: [PG],
      hints: ['RETURNING returns the rows the statement wrote. What did this statement write?'],
      explanation: 'RETURNING reports rows that were inserted or updated; DO NOTHING wrote nothing, so the result is empty, in Postgres and SQLite alike. Code that reads `rows[0].id` then crashes or creates a duplicate. Use a no-op `DO UPDATE SET name = EXCLUDED.name` or a follow-up SELECT.',
    }),
    returningEx({
      slug: 'get-or-create-tag',
      title: 'Get or create a tag in one statement',
      tier: 'core',
      skills: [PG, 'idempotency'],
      prompt: 'Export `query`: one statement that inserts a tag with the name `?` and **always** returns its `id` and `name`, whether the tag was new or already existed. Tests run it with `["sql"]` (existing: id 1 must come back) and `["postgres"]` (new).\n\nTable `tags` — `id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE`, seeded with (1, \'sql\') and (2, \'react\').',
      seed: TAGS_SEED,
      sql: 'INSERT INTO tags (name) VALUES (?) ON CONFLICT (name) DO UPDATE SET name = excluded.name RETURNING id, name',
      paramSets: [['sql'], ['postgres']],
      verify: 'SELECT id, name FROM tags ORDER BY id',
      hints: [
        '`DO NOTHING` returns no row for an existing tag. Which conflict arm still "writes" the row without changing it?',
        '`ON CONFLICT (name) DO UPDATE SET name = excluded.name RETURNING id, name`',
      ],
      explanation: 'The no-op update makes the conflicting row part of the statement\'s result, so RETURNING gives the existing id 1 for `sql` and the new id 3 for `postgres`, in one round trip and without a race. In Postgres the same statement runs unchanged (with `$1`); on very hot rows prefer DO NOTHING plus a SELECT to avoid rewriting the row.',
    }),
    retrieve('sql-data/mutations-and-modeling/scoped-writes', returningEx({
      slug: 'delete-returning-owned',
      title: 'Delete, and know whether anything was deleted',
      skills: [PG, 'authorization'],
      prompt: 'Export `query`: delete the task with id `?` **only if** it belongs to the owner `?`, returning the deleted row\'s `id` and `title` (the handler answers 404 when nothing comes back). Tests run it with `[3, 1]` (owner 1\'s task) and `[2, 1]` (task 2 belongs to owner 2: nothing is deleted).\n\nTable `tasks` — `id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL, title TEXT NOT NULL`, seeded with (1, 1, \'Write spec\'), (2, 2, \'Build API\'), (3, 1, \'Add tests\').',
      seed: TASKS_SEED,
      sql: 'DELETE FROM tasks WHERE id = ? AND owner_id = ? RETURNING id, title',
      paramSets: [[3, 1], [2, 1]],
      verify: 'SELECT id, owner_id, title FROM tasks ORDER BY id',
      hints: ['Both conditions go in the WHERE of the DELETE itself.', 'RETURNING comes last.'],
      explanation: 'Scoping the DELETE by id and owner makes "missing" and "not yours" the same outcome, an empty result, which is the 404 the API should give in both cases. RETURNING replaces the `changes` count with the row itself, so the response can echo what was deleted.',
    })),
    mutationEx({
      slug: 'upsert-active-subscription',
      title: 'Upsert onto a partial unique index',
      skills: [PG, 'schema-design'],
      prompt: "`subscriptions` has `CREATE UNIQUE INDEX ux_one_active ON subscriptions (user_id) WHERE status = 'active'`: at most one active row per user. Export `query`: activate plan `?` for user `?`. That is, insert an `'active'` row, or, when the user already has an active row, change its plan. A conflict target on a partial index must repeat the index's condition. Use the placeholders in the order user id, plan. Tests run `[1, \"team\"]` (user 1 has an active pro plan) and `[2, \"pro\"]` (user 2 has only a cancelled row).\n\nTable `subscriptions` — `id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, plan TEXT NOT NULL, status TEXT NOT NULL`, seeded with (1, 1, 'free', 'cancelled'), (2, 1, 'pro', 'active'), (3, 2, 'free', 'cancelled').",
      seed: SUBS_SEED,
      sql: "INSERT INTO subscriptions (user_id, plan, status) VALUES (?, ?, 'active') ON CONFLICT (user_id) WHERE status = 'active' DO UPDATE SET plan = excluded.plan",
      paramSets: [[1, 'team'], [2, 'pro']],
      verify: 'SELECT id, user_id, plan, status FROM subscriptions ORDER BY id',
      hints: [
        "`ON CONFLICT (user_id)` alone fails: no unique constraint covers all of user_id. Add the partial index's WHERE.",
        "`ON CONFLICT (user_id) WHERE status = 'active' DO UPDATE SET plan = excluded.plan`",
      ],
      explanation: "The WHERE after the conflict columns says which unique index to use: the partial one that only holds active rows. User 1's active row changes from pro to team in place (same id 2), while user 2's cancelled history does not conflict, so a new active row is inserted. Postgres uses exactly this syntax for partial unique indexes.",
    }),
    quiz({
      slug: 'quiz-xmax-inserted',
      title: 'Read the RETURNING output',
      prompt: 'In Postgres, an upsert ends with `RETURNING id, (xmax = 0) AS inserted`. psql prints:\n\n```\n id | inserted\n----+----------\n 42 | f\n```\n\nWhat did the statement do?',
      options: [
        'The existing row 42 was updated',
        'A new row with id 42 was inserted',
        'Nothing was written; `f` means it failed',
        'Row 42 was deleted and inserted again',
      ],
      answer: 0,
      skills: [PG],
      hints: ['`xmax` is 0 on a row version that no transaction has updated or deleted yet.'],
      explanation: 'A freshly inserted row has `xmax = 0`, so `inserted` is true; the version produced by the DO UPDATE arm carries the updating transaction in `xmax`, so `inserted` is `f`. It is a widely used Postgres idiom for telling 201 Created from 200 OK after an upsert. SQLite has no xmax; there you compare RETURNING output with what you sent, or run two statements in a transaction.',
    }),
    quiz({
      slug: 'quiz-sequence-gaps',
      title: 'Why the next id is 47',
      prompt: 'A Postgres `tags` table uses `id bigint GENERATED ALWAYS AS IDENTITY`. Today 3 new tags were created and 40 upserts hit tags that already existed. The next new tag gets id 47, not 7. Why?',
      options: [
        'Each attempted INSERT used up an identity value, conflict or not',
        'Postgres hands each connection a block of 40 ids at a time and discards the rest',
        'The 40 conflicting rows were deleted and re-created with new ids',
        'Identity columns also count the SELECTs that touched the table',
      ],
      answer: 0,
      skills: [PG],
      hints: ['When is the next identity value taken: before or after Postgres finds the conflict?'],
      explanation: 'The identity value is taken when the row to insert is built, before the conflict is detected, and sequences never hand a value back (not on conflict, not on rollback). So ids have gaps by design. Never use them as counts or to detect "missing" rows; use a COUNT or a separate sequence number column when you need one.',
    }),
    quiz({
      slug: 'quiz-writable-cte',
      title: 'Read a writable CTE',
      prompt: "What does this Postgres statement do?\n\n```sql\nWITH done AS (\n  DELETE FROM tasks\n  WHERE status = 'done' AND updated_at < now() - interval '90 days'\n  RETURNING *\n)\nINSERT INTO tasks_archive SELECT * FROM done;\n```",
      options: [
        'Moves the old done tasks to the archive in one atomic statement',
        'Copies the old done tasks to the archive and keeps the originals until the next VACUUM',
        'Fails: a CTE may only contain a SELECT',
        'Deletes the old done tasks, then archives the tasks that are left',
      ],
      answer: 0,
      skills: [PG, 'sql-transactions'],
      hints: ['`done` holds what the DELETE returned.'],
      explanation: 'Postgres allows INSERT, UPDATE and DELETE inside WITH when they have RETURNING; the outer INSERT reads exactly the deleted rows, and the whole statement is one transaction, so no row is lost or archived twice. SQLite does not allow DML in a CTE ("a CTE may only contain a SELECT" is true there): use `INSERT ... SELECT` then `DELETE` with the same WHERE inside one transaction.',
    }),
    explainBack({
      slug: 'explain-returning',
      title: 'Explain: RETURNING instead of a second query',
      skills: [PG],
      prompt: 'In 2–3 sentences, explain why create and delete endpoints use RETURNING, and why `ON CONFLICT DO NOTHING RETURNING id` is not a get-or-create.',
      solution: 'RETURNING hands back the rows the statement wrote (the new id with its defaults, or the deleted row) in the same round trip, so no second SELECT can see a different state, and an empty result means 404. DO NOTHING writes nothing for an existing row, so RETURNING returns nothing: use a no-op DO UPDATE or a follow-up SELECT.',
      rubric: [
        { id: 'one-trip', label: 'Says RETURNING gives back the written rows in the same statement, with no race against other requests.' },
        { id: 'empty-404', label: 'Says an empty RETURNING result from a scoped UPDATE/DELETE means missing or not yours (404).' },
        { id: 'do-nothing', label: 'Says DO NOTHING returns no row for the existing one, so get-or-create needs DO UPDATE or a SELECT.' },
      ],
      hints: ['What did the statement write when the row already existed?'],
      explanation: 'Postgres code uses RETURNING everywhere; reading it fluently, including its DO NOTHING blind spot, is part of reading any Postgres data layer.',
    }),
  ],
);

// ============================================================================ lesson 3: JSONB

const PRODUCTS_SEED = `
CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, price_cents INTEGER NOT NULL, attrs TEXT NOT NULL CHECK (json_valid(attrs)));
INSERT INTO products (id, name, price_cents, attrs) VALUES
  (1, 'Mug', 1200, '{"color": "red", "tags": ["kitchen", "sale"], "capacity_ml": 350}'),
  (2, 'Lamp', 4500, '{"color": "blue", "tags": ["wholesale"], "watts": 9}'),
  (3, 'Kettle', 3900, '{"color": "red", "tags": ["kitchen"], "capacity_ml": 1700}'),
  (4, 'Poster', 900, '{"tags": ["sale", "art"]}'),
  (5, 'Chair', 8900, '{"color": "Red", "tags": []}');
`.trim();

const PRODUCTS_MD = `
Table \`products\` — \`id INTEGER PRIMARY KEY, name TEXT NOT NULL, price_cents INTEGER NOT NULL, attrs TEXT NOT NULL CHECK (json_valid(attrs))\` (seeded with exactly these rows):

| id | name | price_cents | attrs |
|----|------|-------------|-------|
| 1 | Mug | 1200 | \`{"color": "red", "tags": ["kitchen", "sale"], "capacity_ml": 350}\` |
| 2 | Lamp | 4500 | \`{"color": "blue", "tags": ["wholesale"], "watts": 9}\` |
| 3 | Kettle | 3900 | \`{"color": "red", "tags": ["kitchen"], "capacity_ml": 1700}\` |
| 4 | Poster | 900 | \`{"tags": ["sale", "art"]}\` |
| 5 | Chair | 8900 | \`{"color": "Red", "tags": []}\` |
`.trim();

const jsonbLesson = lesson(
  'jsonb',
  'JSONB: Documents Inside Rows',
  `
## Columns for what you query, JSON for what varies

A catalog where every vendor sends different specs (watts, capacity, fabric) does not want forty nullable columns. Postgres stores such data in a **\`jsonb\`** column: parsed binary JSON with operators and indexes. SQLite stores JSON as text and offers the same operators on it, so you can practise the queries here.

\`\`\`sql
SELECT name, price_cents
FROM products
WHERE attrs ->> '$.color' = ?          -- Postgres: attrs ->> 'color' = $1
ORDER BY price_cents, id;
\`\`\`

Line by line: \`->>\` extracts the value as a plain SQL value (the text \`red\`, the integer \`350\`), so it compares with a bound string or number. Its sibling \`->\` returns **JSON** (\`"red"\` with quotes), which is what you want for nesting further (\`attrs -> 'dims' ->> 'w'\` in Postgres) but never equals \`'red'\`. A missing key gives NULL, so the Poster simply does not match.

Arrays need their own tool. SQLite unnests with \`json_each\`: \`EXISTS (SELECT 1 FROM json_each(p.attrs, '$.tags') WHERE value = ?)\`. Postgres asks with **containment**: \`attrs @> '{"tags": ["sale"]}'\`, or key existence: \`attrs -> 'tags' ? 'sale'\`.

**Indexing.** Filtering on a JSON key scans every row until you index it:

- an expression index for one key: Postgres \`CREATE INDEX ON products ((attrs ->> 'color'))\`, SQLite \`CREATE INDEX ... ON products (attrs ->> '$.color')\`. The query must use the **same expression**;
- a GIN index for containment and key tests on the whole document: \`CREATE INDEX ON products USING gin (attrs)\`.

**When to use a column instead.** Anything you filter, sort, join or constrain on most requests (price, category, owner) stays a real typed column with CHECKs and foreign keys. JSONB is for sparse attributes and raw payloads (webhook bodies, vendor specs) that you read whole or filter occasionally.

### Common mistakes

- Comparing \`attrs -> 'color'\` with a string: it is JSON, not text.
- \`attrs ->> 'tags' LIKE '%sale%'\` for array membership: it also matches \`wholesale\`.
- Moving core fields into JSONB to "avoid migrations": you lose types, constraints and simple indexes.
`,
  [
    quiz({
      slug: 'quiz-json-arrows',
      title: 'One arrow or two',
      prompt: "`attrs` holds `{\"color\": \"red\"}`. What do `attrs -> 'color'` and `attrs ->> 'color'` return? (SQLite and Postgres jsonb agree.)",
      options: [
        'JSON `"red"`, then the text `red`',
        'The text `red` both times',
        'JSON `"red"` both times; they differ only for numbers',
        "NULL, then `red`: `->` needs a `$.` path",
      ],
      answer: 0,
      skills: [PG],
      hints: ['Which one would you compare with a bound string?'],
      explanation: '`->` returns a JSON value (a string with its quotes, or a nested object you can keep navigating); `->>` returns the SQL value inside (text, number, or NULL for JSON null). Comparisons with parameters therefore use `->>`. SQLite accepts both `\'color\'` and `\'$.color\'` on the right.',
    }),
    queryEx({
      slug: 'filter-json-color',
      title: 'Filter on a JSON key',
      tier: 'core',
      skills: [PG],
      prompt: `Export \`query\` returning the \`name\` and \`price_cents\` of products whose \`attrs\` color equals the \`?\` parameter exactly (case matters), cheapest first, ties by \`id\`. Tests run it with \`["red"]\` and \`["blue"]\`.\n\n${PRODUCTS_MD}`,
      seed: PRODUCTS_SEED,
      sql: "SELECT name, price_cents FROM products WHERE attrs ->> '$.color' = ? ORDER BY price_cents, id",
      paramSets: [['red'], ['blue']],
      extraRows: `INSERT INTO products (id, name, price_cents, attrs) VALUES (7, 'Vase', 1200, '{"color": "red"}'), (6, 'Rug', 1200, '{"color": "red", "tags": ["sale"]}');`,
      hints: ['Which arrow gives a plain text value you can compare with `?`', "`attrs ->> '$.color' = ?`"],
      explanation: "`->>` extracts the color as text, so it compares with the bound value; the Chair's `Red` does not equal `red`, and the Poster, which has no color key, gives NULL and drops out. In Postgres the same query reads `attrs ->> 'color' = $1` on a jsonb column.",
    }),
    queryEx({
      slug: 'json-tag-contains',
      title: 'Products with a tag',
      skills: [PG],
      prompt: `Export \`query\` returning the \`name\` of every product whose \`tags\` array contains the \`?\` parameter as an **element** (\`wholesale\` is not \`sale\`), ordered by \`id\`. Tests run it with \`["sale"]\` and \`["kitchen"]\`.\n\n${PRODUCTS_MD}`,
      seed: PRODUCTS_SEED,
      sql: "SELECT p.name FROM products p WHERE EXISTS (SELECT 1 FROM json_each(p.attrs, '$.tags') WHERE value = ?) ORDER BY p.id",
      paramSets: [['sale'], ['kitchen']],
      hints: ["`json_each(p.attrs, '$.tags')` returns one row per array element, with the element in `value`.", 'Wrap it in `EXISTS (SELECT 1 FROM json_each(...) WHERE value = ?)`.'],
      explanation: "json_each turns the array into rows, so the test is an ordinary EXISTS over them: the Mug and the Poster carry `sale`, and the Lamp's `wholesale` is a different element. A LIKE on the array's text would also match `wholesale`. Postgres writes the same question as containment, `attrs @> '{\"tags\": [\"sale\"]}'`, which a GIN index can serve.",
    }),
    scriptEx({
      slug: 'index-json-path',
      title: 'Index the JSON key the page filters on',
      skills: [PG, PERF],
      prompt: `Every catalog page runs \`SELECT id, name FROM products WHERE attrs ->> '$.color' = ?\`. Export \`migration\`: one \`CREATE INDEX\` so that the plan for **exactly this query** searches an index instead of scanning \`products\`.\n\n${PRODUCTS_MD}`,
      seed: PRODUCTS_SEED,
      solutionSql: "CREATE INDEX ix_products_color ON products (attrs ->> '$.color');",
      probes: [
        { name: 'the color filter searches an index', code: "const plan = db.prepare(\"EXPLAIN QUERY PLAN SELECT id, name FROM products WHERE attrs ->> '$.color' = ?\").all().map((r) => r.detail);\nassert.ok(plan.some((l) => /^SEARCH products USING (COVERING )?INDEX/.test(l)), 'the plan still scans: ' + plan.join(' | '));" },
        { name: 'the rows are unchanged and the query still finds the red products', code: "assert.deepStrictEqual(db.prepare(\"SELECT name FROM products WHERE attrs ->> '$.color' = ? ORDER BY id\").all('red').map((r) => r.name), ['Mug', 'Kettle']);\nassert.equal(db.prepare('SELECT COUNT(*) AS n FROM products').get().n, 5);" },
      ],
      hints: ['An index can be built on an expression, not only on a column.', "Index the same expression the query uses: `attrs ->> '$.color'`."],
      explanation: "An expression index stores the extracted color for every row, sorted, so `attrs ->> '$.color' = ?` becomes a SEARCH. The query has to use the same expression: `json_extract(attrs, '$.color')` or `attrs ->> 'color'` mean the same thing to you, but SQLite does not match them to this index. Postgres: `CREATE INDEX ON products ((attrs ->> 'color'))`.",
    }),
    spotEx({
      slug: 'spot-json-arrow-compare',
      title: 'The color filter that finds nothing',
      skills: [PG],
      prompt: "`listProducts(db, { maxPrice: 5000 })` returns the right products, but `listProducts(db, { color: 'red' })` returns `[]` although the Mug is red. Click the line that causes it.",
      code: code`
        export function listProducts(db, { color, maxPrice } = {}) {
          const where = [];
          const params = [];
          if (color) { where.push("attrs -> '$.color' = ?"); params.push(color); }
          if (maxPrice) { where.push('price_cents <= ?'); params.push(maxPrice); }
          const sql = 'SELECT id, name FROM products' + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY id';
          return db.prepare(sql).all(...params);
        }
      `,
      bugLines: [4],
      hints: ['What exactly does `->` return for a string value?'],
      explanation: "`attrs -> '$.color'` returns JSON text, `\"red\"` with the quotes, which never equals the bound `red`. `->>` returns the plain value. The query builder itself (placeholders, optional filters joined with AND) is fine.",
    }),
    quiz({
      slug: 'quiz-gin-containment',
      title: 'Which query can the GIN index serve',
      prompt: 'Postgres: `CREATE INDEX products_attrs ON products USING gin (attrs);` on a jsonb column. Which WHERE clause can this index serve?',
      options: [
        "`attrs @> '{\"color\": \"red\"}'`",
        "`attrs ->> 'color' = 'red'`",
        "`attrs ->> 'name' LIKE 'M%'`",
        "`(attrs ->> 'capacity_ml')::int > 300`",
      ],
      answer: 0,
      skills: [PG, PERF],
      hints: ['A GIN index over jsonb indexes keys and values for containment and existence operators.'],
      explanation: 'The default jsonb GIN operator class serves `@>` (contains), `?`, `?|` and `?&` (key exists). An equality on an extracted value, a LIKE or a numeric range on `->>` needs a B-tree **expression** index on that exact expression, such as `((attrs ->> \'color\'))`. Rewriting `->> = ` as `@>` is often the cheapest fix when a GIN index already exists.',
    }),
    quiz({
      slug: 'quiz-column-or-jsonb',
      title: 'Which field deserves a real column',
      prompt: 'A catalog keeps vendor-specific specs in a jsonb `attrs` column. Every listing page filters and sorts by price, the cart totals it, and a CHECK keeps it positive. Which field should be a real column, not a key in `attrs`?',
      options: ['`price_cents`', '`fabric`', '`watts`', '`capacity_ml`'],
      answer: 0,
      skills: [PG, 'schema-design'],
      hints: ['Which value do most queries and a constraint depend on?'],
      explanation: 'Price is read, filtered, sorted and constrained on nearly every request, so it needs a type, a CHECK and an ordinary index: a column. Fabric, watts and capacity exist only for some products and are shown more often than filtered, which is what JSONB is for. Moving core fields into JSON trades away the database\'s guarantees.',
    }),
    explainBack({
      slug: 'explain-jsonb-columns',
      title: 'Explain: columns or JSONB',
      skills: [PG, 'schema-design'],
      prompt: 'In 2–3 sentences, explain which product data you keep in real columns and which in a JSONB `attrs` column, and what you add before filtering on a JSON key at scale.',
      solution: 'Fields that most queries filter, sort, join or constrain, such as price and category, stay typed columns with CHECKs. Sparse, vendor-specific specs go in attrs, which the database cannot type-check. Filtering on a JSON key scans every row until you index it: an expression index on attrs ->> \'color\', or a GIN index for @> containment.',
      rubric: [
        { id: 'columns', label: 'Keeps frequently filtered, sorted or constrained fields as real columns.' },
        { id: 'jsonb', label: 'Puts sparse or varying attributes in JSONB.' },
        { id: 'why-index', label: 'Says a JSON filter scans without an expression or GIN index, so the key used in WHERE gets one.' },
      ],
      hints: ['Think about which fields need a CHECK, a foreign key or a sort.'],
      explanation: 'JSONB is a pressure valve for variety, not a replacement for a schema.',
    }),
  ],
);

// ============================================================================ lesson 4: reading EXPLAIN

const QUEUE_SEED = `
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, status TEXT NOT NULL, placed_at TEXT NOT NULL);
CREATE INDEX ix_orders_pending ON orders (placed_at) WHERE status = 'pending';
INSERT INTO orders (id, customer_id, status, placed_at) VALUES
  (1, 7, 'shipped',   '2024-03-01T09:00:00Z'),
  (2, 3, 'pending',   '2024-03-04T10:00:00Z'),
  (3, 9, 'pending',   '2024-03-02T08:30:00Z'),
  (4, 3, 'cancelled', '2024-03-01T12:00:00Z'),
  (5, 5, 'pending',   '2024-03-02T08:30:00Z'),
  (6, 7, 'pending',   '2024-03-05T16:00:00Z');
`.trim();

const QUEUE_SETUP = `
assert.equal(typeof mod.query, 'string', 'export a SQL string named query');
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec(${JSON.stringify(QUEUE_SEED)});
db.exec('PRAGMA reverse_unordered_selects = ON;');
const plan = () => db.prepare('EXPLAIN QUERY PLAN ' + mod.query).all().map((r) => r.detail);
`;

const PG_PLAN = `
Limit  (cost=0.43..21.32 rows=20 width=16) (actual time=0.031..0.090 rows=20 loops=1)
  ->  Index Scan using orders_pending on orders  (cost=0.43..9871.10 rows=9450 width=16) (actual time=0.030..0.085 rows=20 loops=1)
Planning Time: 0.112 ms
Execution Time: 0.110 ms
`.trim();

const explainLesson = lesson(
  'reading-explain',
  'Reading EXPLAIN in Postgres',
  `
> **Retrieve from course 11.** Index the columns a query compares with \`=\` first, then the one it sorts on, and check that EXPLAIN QUERY PLAN turned a SCAN into a SEARCH ([Indexes and EXPLAIN QUERY PLAN](/lesson/sql-data/mutations-and-modeling/indexes-and-plans)). Postgres prints a richer plan; this lesson teaches you to read it.

## A plan is a tree; read it from the inside out

\`EXPLAIN\` shows the plan Postgres chose; \`EXPLAIN ANALYZE\` **runs** the query and adds what really happened. The pending-orders queue, with a partial index \`orders_pending ON orders (placed_at) WHERE status = 'pending'\`:

\`\`\`text
${PG_PLAN}
\`\`\`

Line by line: the innermost node (\`->\`, most indented) runs first. **Index Scan using orders_pending** reads the index in \`placed_at\` order, so no Sort node is needed. \`cost=0.43..9871.10\` is the planner's estimate in arbitrary units (startup..total); \`rows=9450\` is its guess of how many rows the node would produce. The \`actual\` part is measured: 0.030 ms to the first row, 0.085 ms to the last, **20 rows, 1 loop**. **Limit** stops after 20 rows, which is why only 20 were read.

Node types you will meet: \`Seq Scan\` (every row), \`Index Scan\` / \`Index Only Scan\` (the index, plus the table or not), \`Bitmap Index Scan\` + \`Bitmap Heap Scan\` (many matches), \`Nested Loop\`, \`Hash Join\`, \`Merge Join\`, \`Sort\`, \`HashAggregate\`.

**Three signals** account for most slow queries:

1. \`Seq Scan\` with a huge \`Rows Removed by Filter\`: a missing index on the filtered columns.
2. Estimated \`rows\` far from \`actual rows\` (1 vs 480,000): stale statistics, so the planner picks the wrong join or scan. Run \`ANALYZE\` on the table.
3. A large \`loops\` count on an inner node: \`actual time\` and \`rows\` are **per loop**, so multiply. 0.01 ms × 60,000 loops is 0.6 s.

**Partial indexes** are used only when the query's WHERE implies the index condition. \`status = 'pending'\` does; \`status = $1\` does not in a generic prepared plan, and SQLite never uses it for \`status = ?\`.

### Common mistakes

- Running \`EXPLAIN ANALYZE\` on an UPDATE or DELETE in production: it really executes. Wrap it in \`BEGIN; ... ROLLBACK;\`.
- Comparing costs between different queries as if they were milliseconds.
- Reading only the top line. The slow part is usually an inner node with many loops.
`,
  [
    retrieve('sql-data/mutations-and-modeling/index-for-the-query', quiz({
      slug: 'quiz-sqlite-plan-recall',
      title: 'From SCAN to SEARCH',
      prompt: 'SQLite prints `SCAN tasks` and `USE TEMP B-TREE FOR ORDER BY` for `SELECT id FROM tasks WHERE owner_id = ? ORDER BY created_at DESC LIMIT 20`. Which single index turns it into one SEARCH with no extra sort?',
      options: [
        '`tasks (owner_id, created_at)`',
        '`tasks (created_at, owner_id)`',
        '`tasks (created_at)`',
        '`tasks (owner_id)` plus a second index on `tasks (created_at)`',
      ],
      answer: 0,
      tier: 'core',
      skills: [PERF],
      hints: ['Equality column first, then the sort column.'],
      explanation: 'With `(owner_id, created_at)` one owner\'s rows sit together in the index, already in date order, so the plan becomes `SEARCH tasks USING INDEX ... (owner_id=?)` and LIMIT stops early. Two single-column indexes do not combine into that order, and `(created_at, owner_id)` scatters one owner\'s rows. Postgres shows the same fix as an Index Scan with no Sort node.',
    })),
    quiz({
      slug: 'quiz-pg-seq-scan-filter',
      title: 'Read a Seq Scan',
      prompt: 'What does this `EXPLAIN ANALYZE` output say?\n\n```text\nSeq Scan on orders  (cost=0.00..61847.00 rows=21 width=36) (actual time=0.031..412.551 rows=18 loops=1)\n  Filter: (customer_id = 4711)\n  Rows Removed by Filter: 1999982\nExecution Time: 412.602 ms\n```',
      options: [
        'It read all 2 million rows to keep 18: index customer_id',
        'The 21-row estimate is far off, so statistics are stale',
        'It is fast: the first row came back after 0.031 ms',
        'The filter used an index but re-read every table page',
      ],
      answer: 0,
      difficulty: 2,
      skills: [PG, PERF],
      hints: ['Compare the rows kept with the rows removed.'],
      explanation: 'A Seq Scan that removes 1,999,982 rows to return 18 is the signature of a missing index on the filter column (here `orders (customer_id)`). The estimate (21) is close to the actual (18), so the statistics are fine; 0.031 ms is only the time to the first row, the scan took 412 ms in total.',
    }),
    quiz({
      slug: 'quiz-pg-misestimate',
      title: 'An estimate that is way off',
      prompt: 'After a nightly import, the dashboard is slow and this node appears in its plan:\n\n```text\nIndex Scan using orders_status on orders  (cost=0.43..8.45 rows=1 width=36) (actual time=0.028..352.120 rows=480112 loops=1)\n  Index Cond: (status = \'pending\')\n```\n\nWhat do you try first?',
      options: [
        'Run `ANALYZE orders`: the planner expected 1 row and got 480,112',
        'Drop the index: an index scan is always slower than a sequential scan',
        'Add `LIMIT 1` so that the estimate becomes right',
        'Rewrite the query as a CTE, which Postgres plans separately',
      ],
      answer: 0,
      skills: [PG, PERF],
      hints: ['Compare `rows=` in the estimate with `rows=` in the actual part.'],
      explanation: 'The planner chose this path believing 1 row would match; after the import, 480,112 do, so every decision built on that estimate (index scan, nested loop above it) is wrong. `ANALYZE` refreshes the statistics and the planner can then pick a bitmap scan or a hash join. Autovacuum analyzes eventually; a big import should run ANALYZE itself.',
    }),
    estimateEx({
      slug: 'est-nested-loop-cost',
      title: 'What the inner loop costs',
      tier: 'core',
      skills: [PG, PERF, 'capacity-estimation'],
      prompt: 'Inside a Nested Loop, `EXPLAIN ANALYZE` shows:\n\n```text\n->  Index Scan using order_items_order_id on order_items  (actual time=0.009..0.011 rows=3 loops=60000)\n```\n\n**Estimate the total time, in milliseconds, spent in this inner node.**',
      unit: 'ms',
      answer: 660,
      chain: '- `actual time` is per loop: the last row arrives after about 0.011 ms each time\n- `loops=60000`, so 60,000 × 0.011 ms ≈ 660 ms\n- `rows=3` is per loop too: about 180,000 rows in total',
      decides: 'Most of the query\'s time is this loop. Cut the number of loops (filter the outer side first, or let a hash join process the batch at once) instead of tuning the single index lookup, which is already fast.',
    }),
    quiz({
      slug: 'quiz-explain-analyze-runs',
      title: 'EXPLAIN ANALYZE on a write',
      prompt: 'You want real timings for a slow `DELETE FROM sessions WHERE expires_at < now()` on the production database. How do you run `EXPLAIN ANALYZE` on it safely?',
      options: [
        'Wrap it in `BEGIN; ... ROLLBACK;`: ANALYZE really deletes',
        'Run `EXPLAIN ANALYZE DELETE ...` as is; ANALYZE only estimates',
        'Run plain `EXPLAIN`; it shows the same real timings',
        'Explain a `SELECT COUNT(*)` with the same WHERE; the plans always match',
      ],
      answer: 0,
      skills: [PG],
      hints: ['What is the difference between EXPLAIN and EXPLAIN ANALYZE?'],
      explanation: 'EXPLAIN ANALYZE executes the statement to measure it, so a DELETE deletes. Inside a transaction you roll back, keeping the timings and the rows (it still takes locks while it runs, so pick a quiet moment or a staging copy). Plain EXPLAIN only estimates, and a SELECT with the same WHERE can use a different plan.',
    }),
    codeEx({
      slug: 'queue-uses-partial-index',
      title: 'Write the queue query the partial index serves',
      tier: 'core',
      skills: [PERF],
      prompt: code`
        \`orders\` has a partial index: \`CREATE INDEX ix_orders_pending ON orders (placed_at) WHERE status = 'pending'\`.

        Export \`query\`: the \`id\` and \`placed_at\` of the **3 oldest pending** orders (the dashboard shows three), oldest first, ties by \`id\`, with no placeholders. The tests check the rows and run \`EXPLAIN QUERY PLAN\` on your query: it must use \`ix_orders_pending\` and need **no** temporary sort.

        Table \`orders(id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, status TEXT NOT NULL, placed_at TEXT NOT NULL)\` with six rows: orders 2, 3, 5 and 6 are pending, and orders 3 and 5 share the time \`2024-03-02T08:30:00Z\`.
      `,
      starter: 'export const query = `\n  -- your SQL here\n`;\n',
      solution: "export const query = `\n  SELECT id, placed_at FROM orders WHERE status = 'pending' ORDER BY placed_at, id LIMIT 3\n`;\n",
      tests: [
        { name: 'returns the pending orders, oldest first, ties by id', code: QUEUE_SETUP + `
const rows = db.prepare(mod.query).all().map((r) => ({ ...r }));
assert.deepStrictEqual(rows, [
  { id: 3, placed_at: '2024-03-02T08:30:00Z' },
  { id: 5, placed_at: '2024-03-02T08:30:00Z' },
  { id: 2, placed_at: '2024-03-04T10:00:00Z' },
]);
` },
        { name: 'the plan uses the partial index', code: QUEUE_SETUP + `
const lines = plan();
assert.ok(lines.some((l) => /ix_orders_pending/.test(l)), 'the plan does not use ix_orders_pending: ' + lines.join(' | ') + '. The WHERE must state the index condition itself.');
` },
        { name: 'no temporary sort: the index already holds the order', code: QUEUE_SETUP + `
const lines = plan();
assert.ok(!lines.some((l) => /TEMP B-TREE/.test(l)), 'the plan still sorts: ' + lines.join(' | '));
` },
      ],
      hints: [
        "The planner can use the partial index only when your WHERE implies `status = 'pending'`: write that condition literally.",
        'The index is ordered by placed_at (and then by rowid, which is id), so `ORDER BY placed_at, id` comes straight off it.',
      ],
      explanation: "A partial index holds only the rows matching its WHERE, so the planner may use it only when the query's own WHERE guarantees the same condition. `status = 'pending'` does; `status = ?` does not, because the value is unknown when the plan is made (SQLite then scans and sorts). The index is ordered by placed_at with the rowid as tie-breaker, so the ORDER BY needs no sort. Postgres behaves the same way, and with prepared statements its generic plan has the same blind spot.",
    }),
    quiz({
      slug: 'quiz-partial-index-param',
      title: 'The prepared statement that stopped using the index',
      prompt: "Postgres has `CREATE INDEX ON orders (placed_at) WHERE status = 'pending'`. The app runs `... WHERE status = $1 ORDER BY placed_at LIMIT 20` as a prepared statement, always with `$1 = 'pending'`. After a few executions the plan switches to a Seq Scan and a Sort. Why?",
      options: [
        'The generic plan must work for any `$1`, so it cannot use it',
        'Partial indexes are only used inside an explicit transaction',
        'The index becomes invalid after five uses until the next ANALYZE',
        'Postgres never uses a partial index when the query has a LIMIT',
      ],
      answer: 0,
      skills: [PG, PERF],
      hints: ['After five executions, Postgres may switch a prepared statement to a plan that ignores the parameter value.'],
      explanation: 'Postgres plans the first executions with the actual value (custom plans), then may switch to one generic plan for all values. A generic plan cannot assume `status = \'pending\'`, so it cannot use the partial index. Write the literal condition into the SQL for the queue query, or set `plan_cache_mode = force_custom_plan` for that statement.',
    }),
    branchEx({
      slug: 'debug-slow-dashboard-pg',
      title: 'Debug it: the dashboard that got slow on Postgres',
      skills: [PG, PERF, 'debugging'],
      prompt: 'The open-orders dashboard of tenant 17 takes **6 seconds** on Postgres. It runs `SELECT id, total_cents FROM orders WHERE tenant_id = $1 AND status = \'open\' ORDER BY created_at DESC LIMIT 50`. You have a staging copy of production.',
      resolution: '`EXPLAIN (ANALYZE, BUFFERS)` showed a Seq Scan removing 3.9 million rows. A composite index `orders (tenant_id, status, created_at)` made it an Index Scan with no Sort (4 ms). When a bulk import later made the estimates wrong, `ANALYZE orders` fixed the plan, and the import job now runs ANALYZE when it finishes.',
      steps: [
        {
          text: 'Nothing in the application changed this week.',
          question: 'What do you do first?',
          options: [
            { text: 'Run EXPLAIN (ANALYZE, BUFFERS) on staging with tenant 17', correct: true, result: '`Seq Scan on orders ... rows=48` with `Rows Removed by Filter: 3912044`, then a Sort.' },
            { text: 'Add an index on every column in the WHERE clause', result: 'Writes slow down by a third, and only one of the new indexes is ever used.' },
            { text: 'Raise work_mem for the database', result: 'Nothing changes: the plan has no sort or hash that spills to disk.' },
          ],
        },
        {
          text: 'The plan reads every order to keep 48 rows, then sorts them.',
          question: 'Which index do you add?',
          options: [
            { text: 'orders (status)', result: 'Status has four values; the planner still prefers the Seq Scan.' },
            { text: 'orders (tenant_id, status, created_at)', correct: true, result: '`Index Scan Backward using orders_tenant_status_created`, no Sort: 6 s becomes 4 ms.' },
            { text: 'Run VACUUM FULL on orders', result: 'The table is locked for ten minutes, and the plan is unchanged.' },
          ],
        },
        {
          text: 'A week later, after a bulk import for tenant 17, the dashboard is slow again. The plan shows `rows=40` estimated and `rows=2100000` actual, under a Nested Loop.',
          question: 'What now?',
          options: [
            { text: 'Drop and recreate the index', result: 'Same plan afterwards: the index was fine, the statistics were not.' },
            { text: 'Turn nested loops off for the whole database', result: 'This dashboard gets faster and three other queries get slower.' },
            { text: 'Run ANALYZE orders and make the import job run it too', correct: true, result: 'The estimates match again, the planner picks a hash join, and the page takes 30 ms.' },
          ],
        },
      ],
      explanation: 'Read the plan before changing anything: rows removed by a filter point at an index, and estimates far from actual rows point at statistics. Both are visible in one EXPLAIN (ANALYZE, BUFFERS).',
    }),
    explainBack({
      slug: 'explain-read-plan',
      title: 'Explain: how you read a Postgres plan',
      skills: [PG, PERF],
      prompt: 'In 2–3 sentences, explain how you read an `EXPLAIN ANALYZE` plan, which two signals point at a missing index or at stale statistics, and why it needs care on writes.',
      solution: 'Read the tree from the innermost node out; with ANALYZE each node shows estimated and actual rows, and time per loop. A Seq Scan with a huge Rows Removed by Filter points at a missing index; an estimate far from the actual rows points at stale statistics, so run ANALYZE. ANALYZE really runs the statement: wrap writes in BEGIN and ROLLBACK.',
      rubric: [
        { id: 'read', label: 'Reads from the inner nodes out, and multiplies per-loop time and rows by loops.' },
        { id: 'signals', label: 'Names Rows Removed by Filter (missing index) and estimate vs actual rows (stale statistics, ANALYZE).' },
        { id: 'why-care', label: 'Says EXPLAIN ANALYZE executes the statement, so writes go inside a rolled-back transaction.' },
      ],
      hints: ['Which numbers in a node are guesses, and which are measured?'],
      explanation: 'Plans are the evidence for every performance change: read them first, change one thing, read them again.',
    }),
  ],
);

// ============================================================================ lesson 5: Search a list

const SEARCH_SEED = String.raw`
CREATE TABLE tasks (id INTEGER PRIMARY KEY, title TEXT NOT NULL);
INSERT INTO tasks (id, title) VALUES
  (1, 'Give 50% off to beta users'),
  (2, 'Give 500 credits to new users'),
  (3, 'Rename user_id to owner_id'),
  (4, 'Rename userXid typo'),
  (5, 'Fix path C:\temp\new'),
  (6, 'Email 50% coupon');
`.trim();

const SEARCH_MD = String.raw`
Table ` + '`tasks`' + String.raw` (` + '`id INTEGER PRIMARY KEY, title TEXT NOT NULL`' + String.raw`), seeded with:

| id | title |
|----|-------|
| 1 | Give 50% off to beta users |
| 2 | Give 500 credits to new users |
| 3 | Rename user_id to owner_id |
| 4 | Rename userXid typo |
| 5 | Fix path C:\temp\new |
| 6 | Email 50% coupon |
`.trim();

const SEARCH_SETUP = `
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec(${JSON.stringify(SEARCH_SEED)});
db.exec('PRAGMA reverse_unordered_selects = ON;');
`;

const NOTES_SEED = `
CREATE VIRTUAL TABLE notes_fts USING fts5(title, body);
INSERT INTO notes_fts (rowid, title, body) VALUES
  (1, 'Login fails on Safari', 'Users cannot sign in after the update; the login cookie is dropped.'),
  (2, 'Sign-up form', 'Add a sign up link under the login button.'),
  (3, 'Signing keys rotation', 'Rotate the JWT signing keys every 90 days.'),
  (4, 'Dark mode', 'Respect prefers-color-scheme.'),
  (5, 'Logout button', 'The logout button is hidden on small screens.');
`.trim();

const searchLesson = lesson(
  'search-a-list',
  'Search a List',
  String.raw`
> **Retrieve from course 11.** User input is bound with placeholders, never concatenated into SQL ([Building queries safely in JavaScript](/lesson/sql-data/mutations-and-modeling/query-building-js)). A search box adds three more questions: what ` + '`%`' + String.raw` in the input means, whether case matters, and when LIKE is too slow.

## LIKE, escaped

Binding stops injection, but LIKE still reads ` + '`%`' + String.raw` (any run of characters) and ` + '`_`' + String.raw` (one character) **inside the bound value**. A search for ` + '`50%`' + String.raw` also finds "Give 500 credits". Escape them, and the escape character itself, then declare it:

` + '```js' + String.raw`
export function searchTasks(db, term) {
  const q = String(term ?? '').trim();
  if (!q) return [];
  const escaped = q.replace(/[\\%_]/g, (c) => '\\' + c);
  return db
    .prepare("SELECT title FROM tasks WHERE title LIKE '%' || ? || '%' ESCAPE '\\' ORDER BY id")
    .all(escaped)
    .map((r) => r.title);
}
` + '```' + String.raw`

Line by line: a blank term returns nothing instead of every row. The regex puts a backslash before each ` + '`\\`, `%` and `_`' + String.raw`, so ` + '`50%`' + String.raw` becomes ` + '`50\\%`' + String.raw`. The SQL adds its own ` + '`%`' + String.raw` wildcards around the bound term, and ` + "`ESCAPE '\\'`" + String.raw` tells LIKE that a backslash makes the next character literal. Any escape character works (` + "`ESCAPE '!'`" + String.raw` saves doubling backslashes in JavaScript strings), as long as you escape that character too.

## Case

SQLite's LIKE ignores case for **ASCII letters only**, and so does ` + '`COLLATE NOCASE`' + String.raw` (` + "`'Émile' = 'émile' COLLATE NOCASE`" + String.raw` is false). Postgres LIKE is case-sensitive: use ` + '`ILIKE`' + String.raw`, or ` + '`lower(title) LIKE lower($1)`' + String.raw` with an index on ` + '`lower(title)`' + String.raw`, or the ` + '`citext`' + String.raw` type. Declare a column ` + '`COLLATE NOCASE`' + String.raw` in SQLite (or a unique index on ` + '`lower(email)`' + String.raw` in Postgres) when uniqueness should ignore case, as for emails.

## When LIKE is not enough

A B-tree index serves a **prefix** pattern (` + "`LIKE 'ren%'`" + String.raw`, with a matching collation), never a leading wildcard: ` + "`'%term%'`" + String.raw` reads every row on every keystroke. Past a few hundred thousand rows, or when users expect word matches and the best match first, use a **search index**: SQLite FTS5 (` + '`CREATE VIRTUAL TABLE notes_fts USING fts5(title, body)`' + String.raw`, ` + '`WHERE notes_fts MATCH ? ORDER BY rank`' + String.raw`), Postgres full-text search (` + "`to_tsvector('english', title) @@ websearch_to_tsquery($1)`" + String.raw` with a GIN index), or trigrams (` + '`pg_trgm`' + String.raw`) to keep ` + '`ILIKE \'%term%\'`' + String.raw` fast.

### Common mistakes

- Binding the term but not escaping ` + '`%` and `_`' + String.raw`.
- Escaping without an ` + '`ESCAPE`' + String.raw` clause: SQLite then treats the backslash as an ordinary character.
- Expecting FTS5 to match substrings: it matches words and prefixes (` + "`sign*`" + String.raw`); ` + '`login`' + String.raw` does not find "Logout".
`,
  [
    retrieve('sql-data/mutations-and-modeling/parameterize-allowlist', quiz({
      slug: 'quiz-underscore-in-search',
      title: 'A search for user_id',
      prompt: "The task search runs `title LIKE '%' || ? || '%'` with the user's text bound as the parameter. A user searches for `user_id`. Which titles match?",
      options: [
        '`Rename user_id to owner_id` and also `Rename userXid typo`',
        'Only titles that contain `user_id`, because the value is bound',
        'None: `_` is not allowed inside a bound LIKE value',
        'The query fails, because binding blocks wildcards',
      ],
      answer: 0,
      tier: 'core',
      skills: ['injection-defense'],
      hints: ['Binding keeps the text out of the SQL. Does it stop LIKE from reading `_`?'],
      explanation: 'The placeholder prevents injection, but LIKE still interprets `%` and `_` inside the value: `_` matches any one character, so `userXid` matches too. Escape `\\`, `%` and `_` in the term and add an ESCAPE clause.',
    })),
    queryEx({
      slug: 'escaped-like-sql',
      title: 'The LIKE clause with ESCAPE',
      skills: ['injection-defense'],
      prompt: `The handler has already escaped the user's text with \`!\` as the escape character (each \`!\`, \`%\` and \`_\` gets a \`!\` in front) and binds it as \`?\`. Export \`query\`: the \`id\` and \`title\` of tasks whose title **contains** the term, ordered by \`id\`, with \`!\` declared as the escape character. Tests run it with \`["50!%"]\` (the user typed \`50%\`) and \`["user!_id"]\` (the user typed \`user_id\`).\n\n${SEARCH_MD}`,
      seed: SEARCH_SEED,
      sql: "SELECT id, title FROM tasks WHERE title LIKE '%' || ? || '%' ESCAPE '!' ORDER BY id",
      paramSets: [['50!%'], ['user!_id']],
      hints: ["Put your own `%` wildcards around the bound term with `||`.", "End the LIKE with `ESCAPE '!'`."],
      explanation: "`ESCAPE '!'` makes `!%` a literal percent sign and `!_` a literal underscore, so `50%` finds the two 50% tasks but not the 500 credits, and `user_id` no longer matches `userXid`. The wildcards you concatenate in the SQL stay wildcards. Without the ESCAPE clause, `!` is an ordinary character and nothing matches.",
    }),
    codeEx({
      slug: 'search-tasks-fn',
      title: 'A task search that means what the user typed',
      tier: 'core',
      skills: ['injection-defense'],
      prompt: String.raw`Write ` + '`searchTasks(db, term)`' + String.raw` for the ` + '`tasks`' + String.raw` table below. It returns the titles (ordered by ` + '`id`' + String.raw`) that **contain** the trimmed term, ignoring ASCII case. ` + '`%`, `_` and `\\`' + String.raw` in the term are literal characters, not wildcards: escape them with a backslash and declare ` + "`ESCAPE '\\'`" + String.raw`. A blank term returns ` + '`[]`' + String.raw`. Bind the term as a parameter; the tests also send hostile text and check the SQL never contains it.

` + SEARCH_MD,
      starter: String.raw`// searchTasks(db, term) -> titles (ordered by id) that contain the term, ignoring ASCII case.
// %, _ and \ in the term are literal characters. A blank term -> [].
export function searchTasks(db, term) {
  // your code here
}
`,
      solution: String.raw`export function searchTasks(db, term) {
  const q = String(term ?? '').trim();
  if (!q) return [];
  const escaped = q.replace(/[\\%_]/g, (c) => '\\' + c);
  return db
    .prepare("SELECT title FROM tasks WHERE title LIKE '%' || ? || '%' ESCAPE '\\' ORDER BY id")
    .all(escaped)
    .map((r) => r.title);
}
`,
      tests: [
        { name: '% and _ are literal characters', code: String.raw`assert.equal(typeof mod.searchTasks, 'function', 'export a function named searchTasks');
${SEARCH_SETUP}
assert.deepStrictEqual(mod.searchTasks(db, '50%'), ['Give 50% off to beta users', 'Email 50% coupon'], '"50%" must not match "500 credits"');
assert.deepStrictEqual(mod.searchTasks(db, 'user_id'), ['Rename user_id to owner_id'], '"_" must not match the X in userXid');`.replace('${SEARCH_SETUP}', SEARCH_SETUP) },
        { name: 'a backslash is literal too, and case is ignored', code: String.raw`assert.equal(typeof mod.searchTasks, 'function', 'export a function named searchTasks');
${SEARCH_SETUP}
assert.deepStrictEqual(mod.searchTasks(db, 'C:\\temp'), ['Fix path C:\\temp\\new']);
assert.deepStrictEqual(mod.searchTasks(db, '\\'), ['Fix path C:\\temp\\new'], 'a lone backslash is a character to find');
assert.deepStrictEqual(mod.searchTasks(db, 'GIVE'), ['Give 50% off to beta users', 'Give 500 credits to new users']);`.replace('${SEARCH_SETUP}', SEARCH_SETUP) },
        { name: 'a blank term returns nothing; the term is trimmed', code: String.raw`assert.equal(typeof mod.searchTasks, 'function', 'export a function named searchTasks');
${SEARCH_SETUP}
assert.deepStrictEqual(mod.searchTasks(db, '   '), []);
assert.deepStrictEqual(mod.searchTasks(db, ''), []);
assert.deepStrictEqual(mod.searchTasks(db, '  coupon '), ['Email 50% coupon']);`.replace('${SEARCH_SETUP}', SEARCH_SETUP) },
        { name: 'hostile text is bound, never pasted into the SQL', code: String.raw`assert.equal(typeof mod.searchTasks, 'function', 'export a function named searchTasks');
${SEARCH_SETUP}
const seen = [];
const spy = { prepare: (sql) => { seen.push(sql); return db.prepare(sql); } };
const hostile = "%' OR 1=1 --";
assert.deepStrictEqual(mod.searchTasks(spy, hostile), [], 'no title contains that text');
assert.ok(seen.length > 0 && seen.every((sql) => !sql.includes('OR 1=1')), 'the search text must be a bound parameter, not part of the SQL');`.replace('${SEARCH_SETUP}', SEARCH_SETUP) },
      ],
      hints: [
        'Escape first, then bind: `q.replace(/[\\\\%_]/g, (c) => ...)` puts a backslash before each special character.',
        "In a JavaScript string, the SQL text `ESCAPE '\\'` is written `\"ESCAPE '\\\\'\"`.",
        'Trim the term and return `[]` before querying when nothing is left.',
      ],
      explanation: "The term is bound (no injection), escaped (so `%`, `_` and `\\` mean themselves) and wrapped in the SQL's own `%` wildcards; the ESCAPE clause makes the backslashes meaningful. SQLite's LIKE ignores case for ASCII letters, which gives the case-insensitive match; on Postgres the same function needs `ILIKE` or `lower()` on both sides.",
    }),
    spotEx({
      slug: 'spot-missing-escape-clause',
      title: 'Escaping that made things worse',
      skills: ['injection-defense'],
      prompt: 'Before `escapeLike` was added, searching `50%` returned too much. Now it returns **nothing**, although "Give 50% off to beta users" exists. Click the line to fix.',
      code: String.raw`const escapeLike = (s) => s.replace(/[\\%_]/g, (c) => '\\' + c);

export function searchTasks(db, term) {
  return db
    .prepare("SELECT title FROM tasks WHERE title LIKE '%' || ? || '%' ORDER BY id")
    .all(escapeLike(term))
    .map((r) => r.title);
}`,
      bugLines: [5],
      hints: ['How does SQLite know that the backslash is an escape character?'],
      explanation: "The term is now `50\\%`, but without `ESCAPE '\\'` SQLite treats the backslash as an ordinary character, so the pattern looks for a literal backslash and finds nothing. Add the ESCAPE clause to the LIKE on line 5; the escaping on line 1 is right.",
    }),
    quiz({
      slug: 'quiz-nocase-ascii',
      title: 'What NOCASE folds',
      prompt: "SQLite: `SELECT 'Émile' = 'émile' COLLATE NOCASE, 'ADA' LIKE 'ada';` What does it return?",
      options: [
        '`0` and `1`: NOCASE and LIKE fold only ASCII letters',
        '`1` and `1`: both ignore case for every letter',
        '`0` and `0`: LIKE is case-sensitive in SQLite',
        '`1` and `0`: NOCASE knows Unicode but LIKE does not',
      ],
      answer: 0,
      skills: [PG],
      hints: ['Is É an ASCII letter?'],
      explanation: "SQLite's NOCASE collation and its default LIKE fold only the 26 ASCII letters, so `É` and `é` stay different while `ADA` matches `ada`. For real Unicode case folding, store a normalized lower-case column in the application, or use Postgres (`ILIKE`, `lower()`, ICU collations).",
    }),
    ddlEx({
      slug: 'nocase-unique-email',
      title: 'An email column that ignores case',
      skills: ['schema-design'],
      prompt: 'Export `ddl` creating `accounts (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE)`, so that `Ada@Example.com` and `ada@example.com` cannot both exist and an `=` lookup ignores ASCII case, through the same unique index.',
      solutionDdl: 'CREATE TABLE accounts (\n  id INTEGER PRIMARY KEY,\n  email TEXT NOT NULL UNIQUE COLLATE NOCASE\n);',
      probes: [
        { name: 'the same email in another case is a duplicate', code: "db.prepare(\"INSERT INTO accounts (email) VALUES ('Ada@Example.com')\").run();\nassert.throws(() => db.prepare(\"INSERT INTO accounts (email) VALUES ('ada@example.com')\").run(), /UNIQUE/, 'emails that differ only in case must collide');" },
        { name: 'a lookup in any case finds the account, through the index', code: "db.prepare(\"INSERT INTO accounts (email) VALUES ('Ada@Example.com')\").run();\nassert.equal(db.prepare('SELECT id FROM accounts WHERE email = ?').get('ADA@EXAMPLE.COM')?.id, 1);\nconst plan = db.prepare('EXPLAIN QUERY PLAN SELECT id FROM accounts WHERE email = ?').all().map((r) => r.detail);\nassert.ok(plan.some((l) => /^SEARCH accounts USING (COVERING )?INDEX/.test(l)), 'the lookup should search the unique index: ' + plan.join(' | '));" },
        { name: 'different emails still insert', code: "db.prepare(\"INSERT INTO accounts (email) VALUES ('ada@example.com')\").run();\ndb.prepare(\"INSERT INTO accounts (email) VALUES ('grace@example.com')\").run();\nassert.equal(db.prepare('SELECT COUNT(*) AS n FROM accounts').get().n, 2);" },
      ],
      hints: ['A collation can be declared on the column itself, after its type and constraints.', 'The UNIQUE index then uses that collation too.'],
      explanation: 'Declaring the column `COLLATE NOCASE` makes every comparison on it, including the automatic UNIQUE index, ignore ASCII case: duplicates in another case are rejected and `=` lookups search the index. Postgres has no NOCASE collation by default: use the `citext` type or `CREATE UNIQUE INDEX ON accounts (lower(email))` and look up with `lower(email) = lower($1)`.',
    }),
    queryEx({
      slug: 'fts-ranked-search',
      title: 'Full-text search with FTS5',
      skills: [PERF],
      prompt: `Notes are indexed in an FTS5 table: \`CREATE VIRTUAL TABLE notes_fts USING fts5(title, body)\`, with rows 1–5: "Login fails on Safari", "Sign-up form", "Signing keys rotation", "Dark mode", "Logout button" (each with a body). Export \`query\`: the \`title\` of every note matching the full-text query \`?\`, best match first (\`ORDER BY rank\`), ties by \`rowid\`. Tests run it with \`["login"]\` and \`["sign*"]\` (a prefix query).`,
      seed: NOTES_SEED,
      sql: 'SELECT title FROM notes_fts WHERE notes_fts MATCH ? ORDER BY rank, rowid',
      paramSets: [['login'], ['sign*']],
      hints: ['An FTS5 table is searched with `WHERE notes_fts MATCH ?`.', '`rank` is the built-in relevance (bm25); smaller is better, so ascending order puts the best first.'],
      explanation: '`MATCH` searches the word index of both columns: `login` finds the two notes that contain the word login (in a title or a body) but not "Logout", and `sign*` finds words starting with sign. `rank` orders by relevance. This is word search, not substring search; a trigram tokenizer (`tokenize=\'trigram\'`) gives substrings. Postgres offers the same with `tsvector` and a GIN index.',
    }),
    quiz({
      slug: 'quiz-ilike-trigram',
      title: 'An index for ILIKE with a leading wildcard',
      prompt: "Postgres, 5 million products: `WHERE name ILIKE '%lamp%'` takes 2 s. Which index can serve this condition?",
      options: [
        'A trigram GIN index (pg_trgm)',
        'A B-tree index on `name`',
        'A B-tree index on `lower(name)`',
        'A B-tree on `name text_pattern_ops`',
      ],
      answer: 0,
      skills: [PG, PERF],
      hints: ['A B-tree is sorted from the first character. Where does `%lamp%` start?'],
      explanation: 'B-tree indexes serve equality and prefixes (`text_pattern_ops` exists for `LIKE \'lamp%\'`), but a leading wildcard has no starting point in the sort order. A trigram index (`CREATE INDEX ON products USING gin (name gin_trgm_ops)`) splits strings into three-letter pieces and serves LIKE and ILIKE anywhere in the string.',
    }),
    estimateEx({
      slug: 'est-like-scan-search',
      title: 'Search-as-you-type on a big table',
      skills: [PERF, 'capacity-estimation'],
      prompt: "The product search runs `WHERE name LIKE '%' || ? || '%'` over 3,000,000 rows; on this server SQLite scans about 6 million such rows per second. At peak, 40 users type in the box at once, and each sends about 5 requests per second (one per keystroke). **Estimate how many seconds of database work each second of peak traffic needs.**",
      unit: 's of work per s',
      answer: 100,
      chain: '- one search scans every row: 3,000,000 ÷ 6,000,000 rows/s = 0.5 s\n- 40 users × 5 requests/s = 200 searches per second\n- 200 × 0.5 s = 100 s of scanning per second of traffic',
      decides: 'One core supplies 1 s of work per second, so a leading-wildcard scan cannot keep up by two orders of magnitude. Add a search index (FTS5 here, tsvector or pg_trgm on Postgres) and debounce the box.',
    }),
    explainBack({
      slug: 'explain-search-index',
      title: 'Explain: a search box done right',
      skills: ['injection-defense', PERF],
      prompt: 'In 2–3 sentences, explain how a list search treats `%` and `_` in the user\'s text, and when a plain `LIKE \'%term%\'` stops being good enough.',
      solution: "Bind the text as a parameter, but escape \\, % and _ first and declare the escape character with ESCAPE, or a search for 50% also finds 500. A LIKE with a leading % cannot use a B-tree index, so it scans every row per keystroke; on big tables, or when users want word matches ranked, add a search index such as FTS5, tsvector or trigrams.",
      rubric: [
        { id: 'escape', label: 'Escapes %, _ and the escape character in the input and declares ESCAPE, while still binding the value.' },
        { id: 'why-scan', label: 'Says a leading wildcard cannot use a B-tree index, so every search scans the table.' },
        { id: 'index', label: 'Names a search index (FTS5, Postgres full text, or trigrams) for large tables or ranked word search.' },
      ],
      hints: ['What does LIKE do with a % that came from the user?'],
      explanation: 'A search box looks like the simplest feature in a CRUD app; it is where escaping, collation and indexing all show up at once.',
    }),
  ],
);

// Each lesson opens with its retrieval items (owner rule).
const lessons = [fromSqlite, returningLesson, jsonbLesson, explainLesson, searchLesson]
  .map((l) => ({ ...l, exercises: [...l.exercises.filter((e) => e.retrieves), ...l.exercises.filter((e) => !e.retrieves)] }));

export default module_('postgres-in-practice', 'Postgres in Practice', lessons);
