import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, fillEx, code } from '../_lib.mjs';
import { queryEx, mutationEx, ORDERS_SEED, ORDERS_MD } from './_sql.mjs';

// Systems view lesson (wave 5): how the SQL from this course behaves when data and
// traffic grow. Indexes, query plans, keyset pagination, transactions and summary tables
// run on REAL in-memory SQLite (node:sqlite). Read replicas are SIMULATED as two separate
// in-memory databases kept in sync by replaying a write log.

const SD = 'system-design';
const tag = (ex, skills) => ({ ...ex, skills });

const DB_SETUP = `const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec(${JSON.stringify(ORDERS_SEED)});
const plan = (sql) => db.prepare('EXPLAIN QUERY PLAN ' + sql).all().map((r) => r.detail);`;

const STATS_SCHEMA = `CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT NOT NULL, total_cents INTEGER NOT NULL);
CREATE TABLE customer_stats (customer TEXT PRIMARY KEY, order_count INTEGER NOT NULL, total_cents INTEGER NOT NULL CHECK (total_cents >= 0));`;

const NOTES_SCHEMA = 'CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT NOT NULL);';

export default lesson(
  'systems-view',
  'Systems view: SQL & data at scale',
  `
## The same SQL, a thousand times more data

Every query in this course ran against a handful of seeded rows, so every query was instant. Production tables have millions of rows and serve hundreds of queries per second. The SQL stays the same, but four things start to matter a lot:

1. **Indexes and query plans.** Without an index, \`WHERE customer = ?\` makes the database read every row (a *scan*). An **index** is a sorted copy of one or more columns pointing back at the rows, so the database can jump straight to the matches (a *search*). SQLite tells you which it will do with \`EXPLAIN QUERY PLAN\`.
2. **Pagination.** In *Select Basics* you paged with \`LIMIT ? OFFSET ?\`, and in *Query Building in JS* you wrote \`buildLimitOffset\`. \`OFFSET 100000\` still makes the database walk past 100,000 rows to throw them away. **Keyset pagination** (\`WHERE id > ? ORDER BY id LIMIT ?\`) starts right after the last row the client saw, so page 5,000 costs the same as page 1.
3. **Transactions and denormalised data.** In *Schema Design* you normalised tables so each fact lives in one place. At scale, dashboards often keep **precomputed totals** (a summary row per customer) to avoid re-aggregating millions of rows with the \`GROUP BY\` you learned in *Grouping*. Two writes that must stay in step (the order and the total) belong in one **transaction**: \`BEGIN\`, the statements, then \`COMMIT\`, or \`ROLLBACK\` if anything fails, so either both happen or neither does.
4. **Read replicas.** One primary database takes all writes and copies them to **replicas** that serve reads. Copying takes time (*replication lag*), so a user who just saved something may read an older replica and not see it. The usual fix is **read-your-writes routing**: send a session's reads to the primary until the replica has caught up with that session's last write.

Indexes, plans, keyset queries and transactions in this lesson run on **real SQLite**. The replicas are a **simulation**: two separate in-memory databases, where "replication" means replaying a log of write statements on the second one. Real replicas ship the database's own change log, but the lag and routing problem is the same.

### Worked example: reading a query plan

\`\`\`js
const plan = (sql) => db.prepare('EXPLAIN QUERY PLAN ' + sql).all().map((r) => r.detail);

plan("SELECT * FROM orders WHERE customer = 'ada'");
// [ 'SCAN orders' ]                                   <- reads every row

db.exec('CREATE INDEX idx_orders_customer ON orders (customer)');
plan("SELECT * FROM orders WHERE customer = 'ada'");
// [ 'SEARCH orders USING INDEX idx_orders_customer (customer=?)' ]
\`\`\`

The first plan says \`SCAN\`: SQLite will visit every row and test the condition. After \`CREATE INDEX\`, the plan says \`SEARCH ... USING INDEX\`: it looks up \`'ada'\` in the sorted index and visits only matching rows. On 8 rows the difference is invisible. On 50 million rows it is the difference between microseconds and seconds. If the plan also says \`USE TEMP B-TREE FOR ORDER BY\`, SQLite has to sort the results itself; an index whose column order matches \`WHERE\` then \`ORDER BY\` removes that step.

### Common mistakes

- Indexing every column "to be safe". Each index must be updated on every INSERT and UPDATE, so writes slow down and storage grows. Index the columns your real queries filter and sort by.
- Putting composite index columns in the wrong order. An index on \`(customer, placed_at)\` serves \`WHERE customer = ? ORDER BY placed_at\` but not \`WHERE placed_at > ?\` on its own.
- Deep \`OFFSET\` pagination on large tables, and offset pages that skip or repeat rows when new rows are inserted between requests.
- Updating a summary table outside the transaction that writes the source rows, so totals drift after a crash.
- Reading from a replica right after a write and showing the user stale data.
`,
  [
    quiz({
      slug: 'quiz-index-tradeoff',
      prompt: 'A table gets 5,000 inserts per second and is read mostly by `id`. A teammate adds indexes on all 12 columns. What is the main effect?',
      options: [
        'Every query becomes faster at no cost',
        'Every write updates 12 indexes, most of which no read ever uses',
        'SQLite ignores indexes on tables with many inserts, so they only cost storage',
        'Indexes only affect DELETE statements',
      ],
      answer: 1,
      skills: [SD, 'schema-design'],
      hints: ['An index is a second sorted structure. What must happen to it on every insert?'],
      explanation:
        'Indexes are a trade: faster reads for the queries that use them, slower writes for every row change, plus extra storage. On a write-heavy table, unused indexes are pure cost. Choose indexes from the actual WHERE and ORDER BY clauses of hot queries, and check with EXPLAIN QUERY PLAN that they are used.',
    }),
    quiz({
      slug: 'quiz-offset-cost',
      prompt: 'An endpoint pages through 10 million orders with `ORDER BY id LIMIT 20 OFFSET ?`. Why does page 400,000 get slow, and what fixes it?',
      options: [
        'LIMIT is slow on large tables; remove it',
        'It still steps past 8 million rows; keyset paging seeks to the page',
        'OFFSET values above 1 million are not allowed',
        'Adding more replicas makes OFFSET constant-time',
      ],
      answer: 1,
      skills: [SD, 'pagination'],
      hints: ['How does the database find "row number 8,000,000"?'],
      explanation:
        'OFFSET is positional: the only way to find the 8,000,000th row is to count through the ones before it. A keyset condition on an indexed column becomes an index search that starts at the right place, so every page costs about the same. Keyset paging also stays correct when rows are inserted between requests, which offset paging does not.',
    }),
    quiz({
      slug: 'quiz-replica-lag',
      prompt:
        'A user edits their display name (the write goes to the primary) and the app immediately reloads the profile from a read replica that is 2 seconds behind. What do they see, and what is a common fix?',
      options: [
        'The new name; replicas are always current',
        'The old name; read from the primary for a while after a write',
        'An error, because replicas reject every read while they are lagging behind',
        'Half old and half new name',
      ],
      answer: 1,
      skills: [SD, 'consistency'],
      hints: ['The replica has not received the write yet.'],
      explanation:
        'Replication is asynchronous, so a replica can briefly serve older data. That is usually fine for other users, but people notice when their own change disappears. Read-your-writes routing sends a session\'s reads to the primary until a replica has applied that session\'s latest write, which this lesson\'s challenge builds.',
    }),
    quiz({
      slug: 'quiz-composite-order',
      prompt: 'There is an index on `orders (customer, placed_at)`. Which query can use it to SEARCH (rather than scan the whole table)?',
      options: [
        '`SELECT * FROM orders WHERE placed_at > \'2024-02-01\'`',
        '`SELECT * FROM orders WHERE customer = \'ada\' ORDER BY placed_at`',
        '`SELECT * FROM orders WHERE status = \'pending\'`',
        '`SELECT * FROM orders ORDER BY total_cents`',
      ],
      answer: 1,
      skills: [SD, 'schema-design'],
      hints: ['Think of a phone book sorted by last name, then first name.'],
      explanation:
        'A composite index is sorted by its first column, then by the second within each first-column value. A filter on `customer` jumps to Ada\'s section, and within it rows are already in `placed_at` order, so no extra sort is needed. A filter on `placed_at` alone cannot use that order, just as a phone book cannot find everyone named "Ada" without reading it all.',
    }),
    outputEx({
      slug: 'output-plan-before-after',
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT, placed_at TEXT)');
        const plan = (sql) => db.prepare('EXPLAIN QUERY PLAN ' + sql).all().map((r) => r.detail).join(' | ');
        const q = "SELECT * FROM orders WHERE customer = 'ada' ORDER BY placed_at";
        console.log(plan(q));
        db.exec('CREATE INDEX idx_customer ON orders (customer)');
        console.log(plan(q));
        db.exec('CREATE INDEX idx_customer_time ON orders (customer, placed_at)');
        console.log(plan(q));
      `,
      skills: [SD, 'schema-design'],
      hints: ['SCAN reads everything; SEARCH uses an index; TEMP B-TREE means an extra sort.'],
      explanation:
        'With no index, SQLite scans the table and sorts the matches itself. The single-column index turns the scan into a search but still needs the extra sort for ORDER BY. The composite index `(customer, placed_at)` returns Ada\'s rows already in time order, so both the scan and the sort disappear, and SQLite prefers it over the first index. It even says COVERING INDEX: this small table has no columns beyond id, customer and placed_at, so the index alone holds everything the query needs and the table is never read.',
    }),
    outputEx({
      slug: 'output-keyset-vs-offset',
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE posts (id INTEGER PRIMARY KEY, title TEXT)');
        for (let i = 1; i <= 6; i++) db.prepare('INSERT INTO posts (id, title) VALUES (?, ?)').run(i * 10, 'p' + i);
        const ids = (rows) => rows.map((r) => r.id).join(',');
        const page1 = db.prepare('SELECT id FROM posts ORDER BY id DESC LIMIT 2').all();
        console.log('page 1: ' + ids(page1));
        db.prepare('INSERT INTO posts (id, title) VALUES (?, ?)').run(70, 'new');
        console.log('offset page 2: ' + ids(db.prepare('SELECT id FROM posts ORDER BY id DESC LIMIT 2 OFFSET 2').all()));
        console.log('keyset page 2: ' + ids(db.prepare('SELECT id FROM posts WHERE id < ? ORDER BY id DESC LIMIT 2').all(page1.at(-1).id)));
      `,
      skills: [SD, 'pagination'],
      hints: ['The new post with id 70 lands at the top, shifting every offset by one.'],
      explanation:
        'Page 1 shows 60,50. A new post then arrives at the top. OFFSET 2 now counts 70,60 as the first two rows, so "page 2" starts at 50 and the user sees post 50 twice. The keyset query asks for ids below the last one seen (50), so it returns 40,30 regardless of inserts. Feeds and infinite scroll use keyset pagination for exactly this reason.',
    }),
    outputEx({
      slug: 'output-replica-lag',
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const primary = new DatabaseSync(':memory:');
        const replica = new DatabaseSync(':memory:');
        for (const db of [primary, replica]) db.exec('CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT)');
        const log = [];
        const write = (sql, params) => { primary.prepare(sql).run(...params); log.push({ sql, params }); };
        write('INSERT INTO notes (body) VALUES (?)', ['first']);
        write('INSERT INTO notes (body) VALUES (?)', ['second']);
        let applied = 0;
        const replicate = (n) => { for (const e of log.slice(applied, applied + n)) replica.prepare(e.sql).run(...e.params); applied = Math.min(log.length, applied + n); };
        const count = (db) => db.prepare('SELECT COUNT(*) AS n FROM notes').get().n;
        replicate(1);
        console.log('primary ' + count(primary) + ', replica ' + count(replica) + ', lag ' + (log.length - applied));
        replicate(5);
        console.log('primary ' + count(primary) + ', replica ' + count(replica) + ', lag ' + (log.length - applied));
      `,
      skills: [SD, 'consistency'],
      hints: ['The first replicate call applies only one of the two logged writes.'],
      explanation:
        'After two writes and one replicated entry, the replica has 1 row against the primary\'s 2: a lag of one entry. Replicating again catches it up, and the extra capacity of `n` is harmless because only pending entries are applied. Any read sent to the replica in between would have missed the second note.',
    }),
    codeEx({
      slug: 'index-for-customer',
      title: 'Add the index the query needs',
      prompt:
        'The hot query is `SELECT * FROM orders WHERE customer = ?`. Export a string `ddl` containing ONE `CREATE INDEX` statement on the `orders` table so that `EXPLAIN QUERY PLAN` shows a `SEARCH ... USING INDEX` (or `USING COVERING INDEX`) instead of `SCAN orders`. The test seeds the table below, runs your `ddl`, checks the plan, and checks that the query still returns the same rows.\n\n' +
        ORDERS_MD,
      starter: 'export const ddl = `\n  -- your CREATE INDEX statement here\n`;\n',
      solution: 'export const ddl = `\nCREATE INDEX idx_orders_customer ON orders (customer);\n`;\n',
      tests: [
        {
          name: 'plan uses an index search',
          code: `assert.equal(typeof mod.ddl, 'string', 'export a DDL string named ddl');
${DB_SETUP}
db.exec(mod.ddl);
const p = plan('SELECT * FROM orders WHERE customer = ?').join(' | ');
assert.ok(/SEARCH orders USING (COVERING )?INDEX/.test(p), 'expected an index SEARCH, got: ' + p);`,
        },
        {
          name: 'results are unchanged',
          code: `${DB_SETUP}
db.exec(mod.ddl);
const rows = db.prepare('SELECT id FROM orders WHERE customer = ? ORDER BY id').all('ada').map((r) => r.id);
assert.deepStrictEqual(rows, [1, 3, 6]);`,
        },
      ],
      skills: [SD, 'schema-design'],
      hints: ['`CREATE INDEX name ON table (column);`', 'Index the column in the WHERE clause.'],
      explanation:
        'An index on `customer` lets SQLite look up one customer\'s rows directly. Indexes never change query results, only how the database finds them, which is why the second test checks the rows are identical. Reading the plan before and after is the habit that keeps index changes honest.',
    }),
    codeEx({
      slug: 'composite-index-sort',
      title: 'Composite index that removes the sort',
      prompt:
        'A customer\'s order history page runs `SELECT * FROM orders WHERE customer = ? ORDER BY placed_at`. Export `ddl` with ONE `CREATE INDEX` statement so the plan uses an index SEARCH and does NOT contain `USE TEMP B-TREE FOR ORDER BY` (the extra sort step). A single-column index on `customer` is not enough. Same `orders` table as the previous exercise.',
      starter: 'export const ddl = `\n  -- your CREATE INDEX statement here\n`;\n',
      solution: 'export const ddl = `\nCREATE INDEX idx_orders_customer_placed ON orders (customer, placed_at);\n`;\n',
      tests: [
        {
          name: 'index search with no temp sort',
          code: `assert.equal(typeof mod.ddl, 'string', 'export a DDL string named ddl');
${DB_SETUP}
db.exec(mod.ddl);
const p = plan('SELECT * FROM orders WHERE customer = ? ORDER BY placed_at').join(' | ');
assert.ok(p.includes('SEARCH orders USING'), 'expected an index SEARCH, got: ' + p);
assert.ok(!p.includes('TEMP B-TREE'), 'the index should also deliver ORDER BY placed_at, got: ' + p);`,
        },
        {
          name: 'results are unchanged',
          code: `${DB_SETUP}
db.exec(mod.ddl);
const rows = db.prepare('SELECT id FROM orders WHERE customer = ? ORDER BY placed_at').all('grace').map((r) => r.id);
assert.deepStrictEqual(rows, [2, 5, 8]);`,
        },
      ],
      skills: [SD, 'schema-design'],
      hints: ['One index can cover two columns: `ON orders (a, b)`.', 'Equality column first, then the sort column.'],
      explanation:
        'In a composite index `(customer, placed_at)`, rows are grouped by customer and sorted by time within each group. The WHERE picks one group and the ORDER BY is already satisfied, so SQLite skips the temporary sort. Reversing the columns would produce `SCAN orders USING INDEX`, a full index scan, which is why column order is a design decision.',
    }),
    codeEx({
      slug: 'is-full-scan',
      title: 'Detect full table scans',
      prompt:
        'Export `isFullScan(db, sql)` returning `true` when SQLite\'s plan for `sql` reads a whole table. Run `db.prepare(\'EXPLAIN QUERY PLAN \' + sql).all()`; each row has a `detail` string. Return `true` if any detail starts with `\'SCAN \'` and is not `\'SCAN CONSTANT ROW\'`; otherwise `false`. A CI check like this can flag queries that will not survive production data volumes. `db` is a `node:sqlite` `DatabaseSync`.',
      starter: 'export function isFullScan(db, sql) {\n  // your code here\n}\n',
      solution: code`
        export function isFullScan(db, sql) {
          const rows = db.prepare('EXPLAIN QUERY PLAN ' + sql).all();
          return rows.some((r) => r.detail.startsWith('SCAN ') && r.detail !== 'SCAN CONSTANT ROW');
        }
      `,
      tests: [
        {
          name: 'unindexed filter is a scan; indexed one is not',
          code: `assert.equal(typeof mod.isFullScan, 'function', 'export isFullScan');
${DB_SETUP}
assert.equal(mod.isFullScan(db, "SELECT * FROM orders WHERE status = 'pending'"), true);
db.exec('CREATE INDEX idx_status ON orders (status)');
assert.equal(mod.isFullScan(db, "SELECT * FROM orders WHERE status = 'pending'"), false);`,
        },
        {
          name: 'primary-key lookups and constant selects are not scans',
          code: `${DB_SETUP}
assert.equal(mod.isFullScan(db, 'SELECT * FROM orders WHERE id = 3'), false);
assert.equal(mod.isFullScan(db, 'SELECT 1'), false);
assert.equal(mod.isFullScan(db, 'SELECT customer FROM orders ORDER BY total_cents'), true);`,
        },
        { name: 'any scanned table in a join counts', code: `${DB_SETUP}\ndb.exec('CREATE TABLE notes (id INTEGER PRIMARY KEY, order_id INTEGER, body TEXT)');\nassert.equal(mod.isFullScan(db, 'SELECT o.id FROM orders o JOIN notes n ON n.order_id = o.id WHERE o.id = 1'), true);\ndb.exec('CREATE INDEX idx_notes_order ON notes (order_id)');\nassert.equal(mod.isFullScan(db, 'SELECT o.id FROM orders o JOIN notes n ON n.order_id = o.id WHERE o.id = 1'), false);` },
      ],
      skills: [SD, 'schema-design'],
      hints: ['Map or loop over the plan rows and look at `detail`.', '`SELECT 1` produces `SCAN CONSTANT ROW`, which reads no table.'],
      explanation:
        'Query plans are data you can test. Turning "does this query scan?" into a function lets a test suite catch a missing index before the table is large enough to hurt. Lookups by INTEGER PRIMARY KEY are searches on the table\'s own B-tree, which is why `WHERE id = 3` never needs an extra index.',
    }),
    codeEx({
      slug: 'index-two-filters-and-sort',
      title: 'One index for two filters and a sort',
      prompt:
        'The "open orders" widget runs `SELECT id, total_cents FROM orders WHERE customer = ? AND status = ? ORDER BY placed_at DESC`. Export a string `ddl` with exactly ONE `CREATE INDEX` statement on `orders` so that `EXPLAIN QUERY PLAN` for that query:\n\n- is a `SEARCH ... USING INDEX` (or `USING COVERING INDEX`) whose condition uses BOTH equality columns, `customer=?` and `status=?`;\n- contains no `SCAN` and no `USE TEMP B-TREE FOR ORDER BY` (the index must also deliver the order).\n\nThe query must still return the same rows. Same `orders` table as above:\n\n' +
        ORDERS_MD,
      starter: 'export const ddl = `\n  -- your CREATE INDEX statement here\n`;\n',
      solution: 'export const ddl = `\nCREATE INDEX idx_orders_customer_status_placed ON orders (customer, status, placed_at);\n`;\n',
      tests: [
        {
          name: 'the plan searches on both equality columns',
          code: `assert.equal(typeof mod.ddl, 'string', 'export a DDL string named ddl');
${DB_SETUP}
db.exec(mod.ddl);
const p = plan('SELECT id, total_cents FROM orders WHERE customer = ? AND status = ? ORDER BY placed_at DESC').join(' | ');
assert.ok(/SEARCH orders USING (COVERING )?INDEX \\S+ \\((customer=\\? AND status=\\?|status=\\? AND customer=\\?)/.test(p), 'expected a SEARCH using both customer=? and status=?, got: ' + p);`,
        },
        {
          name: 'edge: no full scan and no extra sort step',
          code: `assert.equal(typeof mod.ddl, 'string', 'export a DDL string named ddl');
${DB_SETUP}
db.exec(mod.ddl);
const p = plan('SELECT id, total_cents FROM orders WHERE customer = ? AND status = ? ORDER BY placed_at DESC').join(' | ');
assert.ok(!p.includes('SCAN'), 'the plan still scans: put the equality columns first in the index, got: ' + p);
assert.ok(!p.includes('TEMP B-TREE'), 'SQLite still sorts the matches itself: the sort column must come right after the equality columns, got: ' + p);`,
        },
        {
          name: 'exactly one index is created and results are unchanged',
          code: `assert.equal(typeof mod.ddl, 'string', 'export a DDL string named ddl');
${DB_SETUP}
db.exec(mod.ddl);
const n = db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'index' AND tbl_name = 'orders' AND name NOT LIKE 'sqlite_%'").get().n;
assert.equal(n, 1, 'create exactly one index: every extra index slows every INSERT and UPDATE');
const rows = db.prepare('SELECT id FROM orders WHERE customer = ? AND status = ? ORDER BY placed_at DESC').all('ada', 'shipped').map((r) => r.id);
assert.deepStrictEqual(rows, [3, 1]);`,
        },
      ],
      skills: ['indexing', SD],
      hints: ['Equality columns go first in a composite index; their order between themselves does not matter here.', 'Put the ORDER BY column last: `(customer, status, placed_at)`. SQLite can read an index backwards for DESC.'],
      explanation:
        'With `(customer, status, placed_at)` SQLite jumps to the rows for one customer and one status, and inside that slice they are already sorted by time, so it reads them backwards for DESC and never sorts. `(customer, status)` finds the rows but leaves a TEMP B-TREE sort, and `(customer, placed_at)` searches on customer alone and filters status row by row. The rule of thumb is equality columns first, then the sort column, and one well-chosen index instead of several partial ones.',
    }),
    outputEx({
      slug: 'output-leftmost-prefix',
      title: 'Which queries can use the index?',
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT, status TEXT, placed_at TEXT)');
        db.exec('CREATE INDEX idx_customer_time ON orders (customer, placed_at)');
        const plan = (sql) => db.prepare('EXPLAIN QUERY PLAN ' + sql).all().map((r) => r.detail).join(' | ');
        console.log(plan("SELECT * FROM orders WHERE customer = 'ada'"));
        console.log(plan("SELECT * FROM orders WHERE placed_at > '2024-02-01'"));
        console.log(plan("SELECT * FROM orders WHERE customer = 'ada' AND placed_at > '2024-02-01'"));
        console.log(plan("SELECT id FROM orders WHERE placed_at > '2024-02-01'"));
      `,
      difficulty: 2,
      skills: ['indexing'],
      hints: ['A composite index is sorted by its first column, then by the second within each first value.', 'An index that holds every column a query needs can be read instead of the table, even when it cannot be searched.'],
      explanation:
        'Line 1 uses the leftmost column, so it is a SEARCH. Line 2 filters only on the second column, which is scattered across every customer, so SQLite scans the table. Line 3 uses the equality column and then a range on the next one, both inside the index. Line 4 is the trap: it says USING COVERING INDEX, but it is still a SCAN, because the small index holds id and placed_at and is cheaper to read end to end than the table. "USING INDEX" alone does not mean the index made the lookup fast; look for SEARCH.',
    }),
    fillEx({
      slug: 'fill-composite-column-order',
      title: 'Column order for a list query',
      prompt: 'A project page runs the query in the comment. Fill the index columns in the order that lets SQLite search and return the rows already sorted, then the first word the plan will show.',
      template: '-- SELECT * FROM tasks WHERE project_id = ? ORDER BY due_date LIMIT 20\nCREATE INDEX idx_tasks_project_due ON tasks (___, ___);\n-- EXPLAIN QUERY PLAN for the query now starts with the word: ___',
      blanks: [['project_id'], ['due_date'], ['SEARCH']],
      hints: ['The equality filter decides where the index can jump to.', 'Equality column first, then the ORDER BY column.'],
      explanation:
        'The index is sorted by project_id and, inside each project, by due_date. The WHERE jumps to one project and the rows come out in due_date order, so there is no extra sort and the LIMIT stops after 20 index entries. With the columns reversed the plan would become `SCAN tasks USING INDEX ...`, a walk over the whole index.',
      skills: ['indexing'],
    }),
    tag(
      queryEx({
        slug: 'keyset-page',
        title: 'Keyset pagination by id',
        prompt:
          'Rewrite offset paging as keyset paging. Export `query` returning `id, customer, total_cents` from `orders` for rows AFTER a cursor id, in ascending id order, at most N rows. Placeholders: first `?` is the last id the client saw (0 for the first page), second `?` is the page size.\n\n' +
          ORDERS_MD,
        seed: ORDERS_SEED,
        sql: 'SELECT id, customer, total_cents FROM orders WHERE id > ? ORDER BY id LIMIT ?',
        paramSets: [[0, 3], [3, 3], [6, 3], [8, 3]],
        hints: ['`WHERE id > ?` replaces OFFSET.', 'Keep `ORDER BY id` so "after" is well defined.'],
        explanation:
          'The cursor is the last id of the previous page, so each page starts exactly where the last one ended. Because `id` is the INTEGER PRIMARY KEY, `id > ?` is a search on the table itself, and the cost stays constant however deep the client pages. An empty result (cursor 8) tells the client it has reached the end.',
      }),
      [SD, 'pagination']
    ),
    tag(
      queryEx({
        slug: 'keyset-newest-first',
        title: 'Keyset pagination, newest first',
        prompt:
          'Feeds show newest first, and several orders can share a `placed_at`, so the cursor needs two columns. Export `query` returning `id, placed_at` from `orders`, ordered by `placed_at` DESC then `id` DESC, limited to 3 rows, containing only rows that come strictly AFTER the cursor `(placed_at, id)` in that order. Placeholders: `?` cursor placed_at, then `?` cursor id. (SQLite supports row values: `(placed_at, id) < (?, ?)`. The first page passes `\'9999-12-31\', 0`.) Same `orders` table as above.',
        seed: ORDERS_SEED,
        sql: 'SELECT id, placed_at FROM orders WHERE (placed_at, id) < (?, ?) ORDER BY placed_at DESC, id DESC LIMIT 3',
        paramSets: [['9999-12-31', 0], ['2024-02-02', 7], ['2024-01-08', 4], ['2024-01-05', 1]],
        hints: [
          '"After" in a descending order means "smaller": compare with `<`.',
          'Without row values: `placed_at < ? OR (placed_at = ? AND id < ?)` (but this exercise passes only two placeholders).',
        ],
        explanation:
          'A cursor must identify a unique position. `placed_at` alone is not unique, so ties would be skipped or repeated; adding `id` as a tie-breaker makes the order total. The row-value comparison `(placed_at, id) < (?, ?)` matches the ORDER BY exactly, which is the rule for any keyset query: the WHERE must use the same columns and directions as the ORDER BY.',
      }),
      [SD, 'pagination']
    ),
    fnEx({
      slug: 'next-cursor',
      title: 'Build the next cursor',
      prompt:
        'The API returns a cursor so the client can ask for the next page. Export `nextCursor(rows, limit)`: if `rows.length < limit` the client has reached the end, so return `null`; otherwise return `{ placedAt, id }` from the LAST row (rows have `placed_at` and `id`).',
      fn: 'nextCursor',
      cases: [
        { args: [[{ id: 8, placed_at: '2024-02-03' }, { id: 7, placed_at: '2024-02-02' }, { id: 6, placed_at: '2024-01-10' }], 3], expect: { placedAt: '2024-01-10', id: 6 } },
        { args: [[{ id: 1, placed_at: '2024-01-05' }], 3], expect: null },
        { args: [[], 3], expect: null },
        { args: [[{ id: 2, placed_at: '2024-01-06' }, { id: 1, placed_at: '2024-01-05' }], 2], expect: { placedAt: '2024-01-05', id: 1 } },
      ],
      starter: 'export function nextCursor(rows, limit) {\n  // your code here\n}\n',
      solution: code`
        export function nextCursor(rows, limit) {
          if (rows.length < limit) return null;
          const last = rows[rows.length - 1];
          return { placedAt: last.placed_at, id: last.id };
        }
      `,
      skills: [SD, 'pagination'],
      hints: ['A short page means there is nothing more.', 'The last row is `rows[rows.length - 1]`.'],
      explanation:
        'The cursor is just the sort key of the last row, which the next query plugs into its keyset WHERE clause. A full page might still be the last one (the next request then returns zero rows), which is an accepted cost of not running a separate COUNT on a huge table.',
    }),
    codeEx({
      slug: 'record-order-tx',
      title: 'Keep a summary row in step (transaction)',
      prompt: code`
        Dashboards read precomputed totals from \`customer_stats\` instead of running GROUP BY over millions of orders. Export \`recordOrder(db, order)\` where \`order\` is \`{ customer, totalCents }\` and \`db\` has this schema:

            ${STATS_SCHEMA.replace(/\n/g, '\n            ')}

        Inside ONE transaction:
        1. insert the order into \`orders\` (customer, total_cents);
        2. upsert \`customer_stats\`: \`INSERT INTO customer_stats (customer, order_count, total_cents) VALUES (?, 1, ?) ON CONFLICT (customer) DO UPDATE SET order_count = order_count + 1, total_cents = total_cents + excluded.total_cents\` (\`excluded\` is the row you tried to insert).

        Use \`db.exec('BEGIN')\` and \`db.exec('COMMIT')\`. If any statement throws, run \`db.exec('ROLLBACK')\` and rethrow the error, so neither table changes. Use \`?\` placeholders for values.
      `,
      starter: 'export function recordOrder(db, order) {\n  // your code here\n}\n',
      solution: code`
        export function recordOrder(db, order) {
          db.exec('BEGIN');
          try {
            db.prepare('INSERT INTO orders (customer, total_cents) VALUES (?, ?)').run(order.customer, order.totalCents);
            db.prepare(
              'INSERT INTO customer_stats (customer, order_count, total_cents) VALUES (?, 1, ?) ' +
                'ON CONFLICT (customer) DO UPDATE SET order_count = order_count + 1, total_cents = total_cents + excluded.total_cents'
            ).run(order.customer, order.totalCents);
            db.exec('COMMIT');
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        {
          name: 'orders and stats stay in step',
          code: `assert.equal(typeof mod.recordOrder, 'function', 'export recordOrder');
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec(${JSON.stringify(STATS_SCHEMA)});
mod.recordOrder(db, { customer: 'ada', totalCents: 500 });
mod.recordOrder(db, { customer: 'ada', totalCents: 250 });
mod.recordOrder(db, { customer: 'grace', totalCents: 100 });
const stats = db.prepare('SELECT * FROM customer_stats ORDER BY customer').all().map((r) => ({ ...r }));
assert.deepStrictEqual(stats, [{ customer: 'ada', order_count: 2, total_cents: 750 }, { customer: 'grace', order_count: 1, total_cents: 100 }]);
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 3);`,
        },
        {
          name: 'a failing stats update rolls back the order too',
          code: `const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec(${JSON.stringify(STATS_SCHEMA)});
mod.recordOrder(db, { customer: 'ada', totalCents: 100 });
assert.throws(() => mod.recordOrder(db, { customer: 'ada', totalCents: -500 }), /CHECK/);
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 1, 'the order insert must be rolled back');
assert.deepStrictEqual({ ...db.prepare('SELECT * FROM customer_stats').get() }, { customer: 'ada', order_count: 1, total_cents: 100 });
mod.recordOrder(db, { customer: 'ada', totalCents: 1 });
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 2, 'the connection must be usable after a rollback');`,
        },
      ],
      skills: [SD, 'sql-transactions'],
      hints: [
        'BEGIN, then a try block with both statements and COMMIT.',
        'In the catch: ROLLBACK first, then `throw err` so the caller still sees the failure.',
      ],
      explanation:
        'Denormalised totals are only trustworthy if they change in the same transaction as the rows they summarise. Here the order insert succeeds and the stats update fails its CHECK; without the transaction you would have an order the dashboard never counted. ROLLBACK undoes both, and rethrowing keeps the error visible. This is the normalisation trade-off from Schema Design in practice: you accept duplicated data for read speed, and pay for it with careful writes.',
    }),
    codeEx({
      slug: 'bulk-insert-tx',
      title: 'Bulk insert in one transaction',
      prompt:
        'Importing 100,000 rows one autocommitted INSERT at a time is slow and leaves half an import behind on failure. Export `bulkInsert(db, rows)` that inserts each `{ id, kind }` into `events (id INTEGER PRIMARY KEY, kind TEXT NOT NULL)` using ONE prepared statement inside ONE transaction, and returns the number of rows inserted. If any insert fails, roll back (no rows from this call remain) and rethrow.',
      starter: 'export function bulkInsert(db, rows) {\n  // your code here\n}\n',
      solution: code`
        export function bulkInsert(db, rows) {
          const stmt = db.prepare('INSERT INTO events (id, kind) VALUES (?, ?)');
          db.exec('BEGIN');
          try {
            for (const r of rows) stmt.run(r.id, r.kind);
            db.exec('COMMIT');
            return rows.length;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        {
          name: 'inserts all rows and returns the count',
          code: `assert.equal(typeof mod.bulkInsert, 'function', 'export bulkInsert');
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec('CREATE TABLE events (id INTEGER PRIMARY KEY, kind TEXT NOT NULL)');
const rows = Array.from({ length: 500 }, (_, i) => ({ id: i + 1, kind: i % 2 ? 'view' : 'click' }));
assert.equal(mod.bulkInsert(db, rows), 500);
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM events').get().n, 500);`,
        },
        {
          name: 'a duplicate id mid-batch leaves the table unchanged',
          code: `const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec('CREATE TABLE events (id INTEGER PRIMARY KEY, kind TEXT NOT NULL)');
mod.bulkInsert(db, [{ id: 1, kind: 'click' }]);
assert.throws(() => mod.bulkInsert(db, [{ id: 2, kind: 'view' }, { id: 3, kind: 'view' }, { id: 1, kind: 'dup' }]));
assert.deepStrictEqual(db.prepare('SELECT id FROM events ORDER BY id').all().map((r) => r.id), [1]);
assert.equal(mod.bulkInsert(db, [{ id: 2, kind: 'view' }]), 1);`,
        },
        { name: 'an empty batch inserts nothing and leaves no open transaction', code: "const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE events (id INTEGER PRIMARY KEY, kind TEXT NOT NULL)'); assert.equal(mod.bulkInsert(db, []), 0); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.equal(mod.bulkInsert(db, [{ id: 5, kind: 'a' }]), 1); assert.deepStrictEqual(db.prepare('SELECT id, kind FROM events').all().map((r) => ({ ...r })), [{ id: 5, kind: 'a' }]);" },
      ],
      skills: [SD, 'sql-transactions'],
      hints: ['Prepare the statement once, outside the loop.', 'Same BEGIN / try / COMMIT / catch ROLLBACK shape as the previous exercise.'],
      explanation:
        'Outside a transaction, SQLite commits (and syncs to disk) after every statement; inside one, it commits once, which is dramatically faster for bulk work. All-or-nothing also makes the import retryable: after a failure nothing from the batch remains, so running it again cannot create partial duplicates.',
    }),
    tag(
      mutationEx({
        slug: 'monthly-summary',
        title: 'Precompute a dashboard summary',
        prompt:
          'A dashboard shows shipped revenue per month. Instead of running the GROUP BY on every page view, a nightly job fills a summary table. The seed has the `orders` table above plus an empty `monthly_revenue (month TEXT PRIMARY KEY, orders INTEGER, revenue_cents INTEGER)`. Export `query`: ONE `INSERT INTO monthly_revenue (month, orders, revenue_cents) SELECT ...` statement that inserts, for shipped orders only, one row per month (`substr(placed_at, 1, 7)`) with the order count and the sum of `total_cents`.',
        seed: ORDERS_SEED + '\nCREATE TABLE monthly_revenue (month TEXT PRIMARY KEY, orders INTEGER, revenue_cents INTEGER);',
        sql: "INSERT INTO monthly_revenue (month, orders, revenue_cents)\nSELECT substr(placed_at, 1, 7), COUNT(*), SUM(total_cents)\nFROM orders\nWHERE status = 'shipped'\nGROUP BY substr(placed_at, 1, 7)",
        verify: 'SELECT * FROM monthly_revenue ORDER BY month',
        hints: ['`INSERT INTO t (cols) SELECT ...` inserts the rows a SELECT produces.', 'Filter with WHERE before grouping; group by the month expression.'],
        explanation:
          'INSERT ... SELECT runs the aggregate from the Grouping lesson once and stores the answer, so the dashboard reads two tiny rows instead of scanning every order. The cost is freshness: the summary is only as current as the last run, so it suits reports that can be a few hours old, not account balances.',
      }),
      [SD, 'sql-aggregation']
    ),
    codeEx({
      slug: 'apply-log',
      title: 'Replay a write log on a replica',
      prompt:
        'In this lesson\'s simulation, the primary records every write as `{ sql, params }` in an array, and a replica (a separate in-memory database) catches up by replaying it. Export `applyLog(replica, log, fromPos, max)`: run the entries from index `fromPos`, at most `max` of them, in order, with `replica.prepare(sql).run(...params)`. Return the new position (the index of the next unapplied entry). Never go past the end of the log.',
      starter: 'export function applyLog(replica, log, fromPos, max) {\n  // your code here\n}\n',
      solution: code`
        export function applyLog(replica, log, fromPos, max) {
          const end = Math.min(log.length, fromPos + max);
          for (let i = fromPos; i < end; i++) replica.prepare(log[i].sql).run(...log[i].params);
          return end;
        }
      `,
      tests: [
        {
          name: 'applies a bounded slice and returns the position',
          code: `assert.equal(typeof mod.applyLog, 'function', 'export applyLog');
const { DatabaseSync } = await import('node:sqlite');
const replica = new DatabaseSync(':memory:');
replica.exec(${JSON.stringify(NOTES_SCHEMA)});
const log = ['a', 'b', 'c'].map((body) => ({ sql: 'INSERT INTO notes (body) VALUES (?)', params: [body] }));
assert.equal(mod.applyLog(replica, log, 0, 2), 2);
assert.deepStrictEqual(replica.prepare('SELECT body FROM notes ORDER BY id').all().map((r) => r.body), ['a', 'b']);
assert.equal(mod.applyLog(replica, log, 2, 10), 3);
assert.deepStrictEqual(replica.prepare('SELECT body FROM notes ORDER BY id').all().map((r) => r.body), ['a', 'b', 'c']);
assert.equal(mod.applyLog(replica, log, 3, 5), 3);`,
        },
        {
          name: 'order matters: updates apply after inserts',
          code: `const { DatabaseSync } = await import('node:sqlite');
const replica = new DatabaseSync(':memory:');
replica.exec(${JSON.stringify(NOTES_SCHEMA)});
const log = [
  { sql: 'INSERT INTO notes (id, body) VALUES (?, ?)', params: [1, 'draft'] },
  { sql: 'UPDATE notes SET body = ? WHERE id = ?', params: ['final', 1] },
];
assert.equal(mod.applyLog(replica, log, 0, 2), 2);
assert.equal(replica.prepare('SELECT body FROM notes WHERE id = 1').get().body, 'final');`,
        },
      ],
      skills: [SD, 'consistency'],
      hints: ['Compute the end index with `Math.min(log.length, fromPos + max)`.', 'Loop from `fromPos` to the end index.'],
      explanation:
        'Replication is ordered replay: the replica must apply writes in the same order the primary did, or an UPDATE could run before the INSERT it modifies. The returned position is the replica\'s progress marker; the gap between it and the log length is the replication lag. Limiting each call to `max` entries is how the simulation models a replica that is behind.',
    }),
    fnEx({
      slug: 'route-read',
      title: 'Read-your-writes routing',
      prompt:
        'Each write gets a log position. A session remembers the position of its own latest write, and each replica reports how far it has applied the log. Export `routeRead(sessionWritePos, replicas)` where `replicas` is an array of `{ name, appliedPos }`. Return the `name` of the FIRST replica whose `appliedPos >= sessionWritePos` (it has the session\'s writes); if none has caught up, return `\'primary\'`.',
      fn: 'routeRead',
      cases: [
        { args: [5, [{ name: 'r1', appliedPos: 3 }, { name: 'r2', appliedPos: 7 }]], expect: 'r2' },
        { args: [5, [{ name: 'r1', appliedPos: 5 }, { name: 'r2', appliedPos: 9 }]], expect: 'r1' },
        { args: [9, [{ name: 'r1', appliedPos: 3 }, { name: 'r2', appliedPos: 8 }]], expect: 'primary' },
        { args: [0, [{ name: 'r1', appliedPos: 0 }]], expect: 'r1' },
        { args: [2, []], expect: 'primary' },
      ],
      starter: 'export function routeRead(sessionWritePos, replicas) {\n  // your code here\n}\n',
      solution: code`
        export function routeRead(sessionWritePos, replicas) {
          const ok = replicas.find((r) => r.appliedPos >= sessionWritePos);
          return ok ? ok.name : 'primary';
        }
      `,
      skills: [SD, 'consistency'],
      reviewOf: 'sql-data/mutations-and-modeling/systems-view/read-router',
      hints: ["Any replica that has applied the session's last write can serve the read; otherwise use the primary.", '`Array.prototype.find` returns the first match or undefined.'],
      explanation:
        'Comparing log positions is more precise than "use the primary for 5 seconds after a write": the session reads from a replica as soon as one has its data, and falls back to the primary only while every replica is behind. A session that never wrote (position 0) can use any replica.',
    }),
    codeEx({
      slug: 'read-router',
      title: 'Challenge: primary, replica and read-your-writes',
      difficulty: 3,
      prompt: code`
        Build the simulated replication layer. Export \`createReadRouter(primary, replica)\`, where both are \`node:sqlite\` databases with the same schema. Return an object with:

        - \`write(sql, params, session)\`: run on \`primary\` with \`prepare(sql).run(...params)\`, append \`{ sql, params }\` to an internal log, and remember that \`session\` (a string) has written up to position \`log.length\`. Return that position.
        - \`replicate(n)\`: apply at most \`n\` pending log entries to \`replica\`, in order (the \`applyLog\` rule). Return the replica's new position.
        - \`lag()\`: the number of log entries the replica has not applied yet.
        - \`read(sql, params, session)\`: if the session's last write position is greater than the replica's position, run the query on \`primary\`; otherwise on \`replica\`. A session that never wrote reads from the replica. Return \`{ source: 'primary' | 'replica', rows }\`, where \`rows\` are PLAIN objects (spread each row: \`node:sqlite\` rows have a null prototype).

        Other sessions may read stale data from the replica; that is expected. Only a session's OWN writes must always be visible to it.
      `,
      starter: code`
        export function createReadRouter(primary, replica) {
          const log = [];
          // track the replica position and each session's last write position
          return {
            write(sql, params, session) {},
            replicate(n) {},
            lag() {},
            read(sql, params, session) {},
          };
        }
      `,
      solution: code`
        export function createReadRouter(primary, replica) {
          const log = [];
          const sessions = new Map();
          let applied = 0;
          return {
            write(sql, params, session) {
              primary.prepare(sql).run(...params);
              log.push({ sql, params });
              sessions.set(session, log.length);
              return log.length;
            },
            replicate(n) {
              const end = Math.min(log.length, applied + n);
              for (let i = applied; i < end; i++) replica.prepare(log[i].sql).run(...log[i].params);
              applied = end;
              return applied;
            },
            lag() {
              return log.length - applied;
            },
            read(sql, params, session) {
              const useReplica = (sessions.get(session) ?? 0) <= applied;
              const db = useReplica ? replica : primary;
              const rows = db.prepare(sql).all(...params).map((r) => ({ ...r }));
              return { source: useReplica ? 'replica' : 'primary', rows };
            },
          };
        }
      `,
      tests: [
        {
          name: 'the writer reads its own write from the primary; others see the stale replica',
          code: `assert.equal(typeof mod.createReadRouter, 'function', 'export createReadRouter');
const { DatabaseSync } = await import('node:sqlite');
const primary = new DatabaseSync(':memory:'); const replica = new DatabaseSync(':memory:');
for (const db of [primary, replica]) db.exec(${JSON.stringify(NOTES_SCHEMA)});
const r = mod.createReadRouter(primary, replica);
assert.equal(r.write('INSERT INTO notes (body) VALUES (?)', ['hello'], 'ada'), 1);
assert.deepStrictEqual(r.read('SELECT body FROM notes', [], 'ada'), { source: 'primary', rows: [{ body: 'hello' }] });
assert.deepStrictEqual(r.read('SELECT body FROM notes', [], 'grace'), { source: 'replica', rows: [] });
assert.equal(r.lag(), 1);`,
        },
        {
          name: 'after replication the writer moves to the replica',
          code: `const { DatabaseSync } = await import('node:sqlite');
const primary = new DatabaseSync(':memory:'); const replica = new DatabaseSync(':memory:');
for (const db of [primary, replica]) db.exec(${JSON.stringify(NOTES_SCHEMA)});
const r = mod.createReadRouter(primary, replica);
r.write('INSERT INTO notes (body) VALUES (?)', ['hello'], 'ada');
assert.equal(r.replicate(5), 1);
assert.equal(r.lag(), 0);
assert.deepStrictEqual(r.read('SELECT id, body FROM notes WHERE id = ?', [1], 'ada'), { source: 'replica', rows: [{ id: 1, body: 'hello' }] });`,
        },
        {
          name: 'partial replication routes per session',
          code: `const { DatabaseSync } = await import('node:sqlite');
const primary = new DatabaseSync(':memory:'); const replica = new DatabaseSync(':memory:');
for (const db of [primary, replica]) db.exec(${JSON.stringify(NOTES_SCHEMA)});
const r = mod.createReadRouter(primary, replica);
r.write('INSERT INTO notes (body) VALUES (?)', ['a1'], 'ada');
r.write('INSERT INTO notes (body) VALUES (?)', ['g1'], 'grace');
r.write('UPDATE notes SET body = ? WHERE id = ?', ['a1-edited', 1], 'ada');
assert.equal(r.replicate(2), 2);
assert.equal(r.lag(), 1);
assert.equal(r.read('SELECT COUNT(*) AS n FROM notes', [], 'grace').source, 'replica');
const ada = r.read('SELECT body FROM notes WHERE id = 1', [], 'ada');
assert.deepStrictEqual(ada, { source: 'primary', rows: [{ body: 'a1-edited' }] });
assert.deepStrictEqual(r.read('SELECT body FROM notes WHERE id = 1', [], 'linus'), { source: 'replica', rows: [{ body: 'a1' }] });
assert.equal(r.replicate(1), 3);
assert.deepStrictEqual(r.read('SELECT body FROM notes WHERE id = 1', [], 'ada'), { source: 'replica', rows: [{ body: 'a1-edited' }] });`,
        },
        {
          name: 'rows are plain objects',
          code: `const { DatabaseSync } = await import('node:sqlite');
const primary = new DatabaseSync(':memory:'); const replica = new DatabaseSync(':memory:');
for (const db of [primary, replica]) db.exec(${JSON.stringify(NOTES_SCHEMA)});
const r = mod.createReadRouter(primary, replica);
r.write('INSERT INTO notes (body) VALUES (?)', ['x'], 's');
const { rows } = r.read('SELECT body FROM notes', [], 's');
assert.equal(Object.getPrototypeOf(rows[0]), Object.prototype);`,
        },
      ],
      skills: [SD, 'consistency'],
      hints: [
        'State to keep: the log array, the replica position, and a Map from session to last write position.',
        '`replicate` is `applyLog` with the position stored in the closure.',
        'In `read`, compare `(sessions.get(session) ?? 0)` with the replica position to choose the database.',
      ],
      explanation:
        'This is the core of read scaling with replicas: writes go to one place, an ordered log carries them to read copies, and routing decides per request whether a copy is fresh enough. Most traffic goes to the replica, which is why replicas add read capacity, while a session that just wrote is never shown data older than its own change. Other users may briefly see the old value, which is the "eventual" in eventual consistency. Real databases track positions the same way (log sequence numbers) and ship their internal change log instead of SQL text.',
    }),
    writtenEx({
      slug: 'review-reporting-at-scale',
      title: 'Design review: a reporting feature on a growing database',
      difficulty: 2,
      format: 'pr-review',
      prompt: code`
        The orders table from this course now has 50 million rows and takes 300 writes per second. A PR adds an admin reporting page:

        - \`GET /admin/orders?page=N\` runs \`SELECT * FROM orders ORDER BY placed_at DESC LIMIT 50 OFFSET (N - 1) * 50\`. Admins regularly page past page 10,000.
        - \`GET /admin/revenue\` runs \`SELECT substr(placed_at, 1, 7) AS month, SUM(total_cents) FROM orders WHERE status = 'shipped' GROUP BY month\` on every page load, against the primary.
        - To "make it fast", the PR adds 9 new single-column indexes to \`orders\`, one per column, including \`status\` (3 distinct values) and \`total_cents\`.
        - All admin queries go to the primary "so the numbers are always exact".

        Write a review. Explain what will be slow or harmful, and propose concrete changes using the techniques from this lesson. Say what evidence you want before merging.
      `,
      starter: 'Findings (problem, impact, fix):\n\n1.\n\nWhat to keep:\n\nEvidence to request:\n\nRecommendation:\n',
      solution: code`
        Request changes.

        1. Deep OFFSET: page 10,000 makes the database step over 500,000 rows for every request, and pages shift when new orders arrive (300 per second), so admins see duplicates and gaps. Switch to keyset pagination on (placed_at, id): WHERE (placed_at, id) < (?, ?) ORDER BY placed_at DESC, id DESC LIMIT 50, returning a cursor built from the last row. Support it with one composite index on (placed_at, id).
        2. Revenue on every page load scans and groups 50M rows on the primary, competing with customer writes. Precompute: a monthly_revenue summary table filled by INSERT ... SELECT on a schedule (or updated in the same transaction as each order, like customer_stats), so the page reads a few rows. Reports that can be minutes or hours old do not need live aggregation.
        3. Nine single-column indexes: each one is updated on all 300 writes per second, slowing inserts and growing storage, and most will not be used. An index on status with 3 values barely narrows anything. Add only indexes that match real WHERE/ORDER BY clauses, check them with EXPLAIN QUERY PLAN (SEARCH, no TEMP B-TREE), and drop the rest.
        4. Running all admin reads on the primary puts heavy analytical load on the one database that takes writes. Send reports to a read replica (or an analytics copy). A few seconds of lag is acceptable for reports; if an admin edits something and must see it immediately, use read-your-writes routing for that session rather than sending all reads to the primary.

        Keep: the feature itself and the month expression for grouping.
        Evidence: EXPLAIN QUERY PLAN output for each new query; latency of page 1 versus page 10,000 before and after; insert throughput with and without the new indexes; replica lag numbers under load.
      `,
      rubric: [
        { id: 'deep-offset', label: 'Explains why deep OFFSET is slow and unstable under inserts, and proposes keyset pagination with a unique tie-breaker and a matching index.' },
        { id: 'precompute', label: 'Identifies the full-table GROUP BY on every load and proposes a precomputed summary table with an acceptable freshness window.' },
        { id: 'index-cost', label: 'Explains the write and storage cost of nine indexes, notes that low-selectivity indexes like status help little, and asks for indexes based on real queries.' },
        { id: 'query-plans', label: 'Asks for EXPLAIN QUERY PLAN evidence (SEARCH instead of SCAN, no temp sort) for the proposed queries.' },
        { id: 'replica-routing', label: 'Moves reporting reads off the primary to a replica and addresses staleness with read-your-writes routing where it matters.' },
        { id: 'recommendation', label: 'Gives an explicit recommendation and lists measurable evidence (latency, write throughput, lag) to collect before merging.' },
      ],
      skills: [SD, 'schema-design'],
      hints: ['For each query, estimate how many rows it touches at 50 million rows.', 'Every index you add is extra work on each of the 300 writes per second.'],
      explanation:
        'At scale, the question is not whether a query is correct but how much work it does per request and where that work lands. Keyset pagination, summary tables, targeted indexes and replica routing each move work: from every request to a precomputation, from a scan to an index search, or from the primary to a copy. A good review names the cost, the fix, and the measurement that proves it.',
    }),
  ]
);
