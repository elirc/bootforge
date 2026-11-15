import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref, DB, USABLE, schema, S } from './_cc.mjs';

const M = 'admin-reporting';
const D = 86400000;

const REPORT_SQL =
  "CREATE TABLE orders(id INTEGER PRIMARY KEY, customer TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(amount_cents >= 0), status TEXT NOT NULL DEFAULT 'paid' CHECK(status IN ('paid','refunded')), created_at INTEGER NOT NULL); " +
  'CREATE INDEX orders_created ON orders(created_at); ' +
  'CREATE TABLE daily_sales(day INTEGER PRIMARY KEY, orders INTEGER NOT NULL, revenue_cents INTEGER NOT NULL); ' +
  'CREATE TABLE report_meta(key TEXT PRIMARY KEY, value INTEGER NOT NULL);';
const EXPORT_SQL =
  "CREATE TABLE export_jobs(id TEXT PRIMARY KEY, status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','done')), cursor INTEGER NOT NULL DEFAULT 0, rows_written INTEGER NOT NULL DEFAULT 0, output TEXT NOT NULL DEFAULT '');";

const REPORT_DOC = code`
  \`\`\`sql
  CREATE TABLE orders(id INTEGER PRIMARY KEY, customer TEXT NOT NULL,
    amount_cents INTEGER NOT NULL CHECK(amount_cents >= 0),
    status TEXT NOT NULL DEFAULT 'paid' CHECK(status IN ('paid','refunded')),
    created_at INTEGER NOT NULL);                       -- epoch ms, UTC
  CREATE INDEX orders_created ON orders(created_at);
  CREATE TABLE daily_sales(day INTEGER PRIMARY KEY,     -- created_at / 86400000 (UTC day number)
    orders INTEGER NOT NULL, revenue_cents INTEGER NOT NULL);   -- paid orders only
  CREATE TABLE report_meta(key TEXT PRIMARY KEY, value INTEGER NOT NULL);
  \`\`\`
`;
const EXPORT_DOC = code`
  \`\`\`sql
  CREATE TABLE export_jobs(id TEXT PRIMARY KEY,
    status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','done')),
    cursor INTEGER NOT NULL DEFAULT 0,          -- last exported order id
    rows_written INTEGER NOT NULL DEFAULT 0,
    output TEXT NOT NULL DEFAULT '');           -- the CSV built so far (a file or object store in production)
  \`\`\`
`;

// Seed: orders across days 10, 11 and 12 (day 12 is "today" in several tests).
const SEED =
  'db.exec("INSERT INTO orders(id, customer, amount_cents, status, created_at) VALUES ' +
  `(1, 'ana', 1000, 'paid', ${10 * D + 5}), (2, 'ben', 2500, 'paid', ${10 * D + 900}), (3, 'ana', 700, 'refunded', ${10 * D + 1000}), ` +
  `(4, 'cat', 4000, 'paid', ${11 * D}), (5, 'ben', 300, 'paid', ${11 * D + 50}), (6, 'ana', 1200, 'paid', ${12 * D + 7})");`;
const RP = `${DB} ${schema(REPORT_SQL)} ${SEED}`;
const RP_EMPTY = `${DB} ${schema(REPORT_SQL)}`;
const EX = `${DB} ${schema(REPORT_SQL + ' ' + EXPORT_SQL)} ${SEED}`;
const SUMMARY = "const summary = () => plain(db.prepare('SELECT day, orders, revenue_cents FROM daily_sales ORDER BY day').all());";
const SEED_DOC =
  'The tests create this schema and seed six orders: day 10: #1 ana 1000 paid, #2 ben 2500 paid, #3 ana 700 **refunded**; day 11: #4 cat 4000 paid, #5 ben 300 paid; day 12: #6 ana 1200 paid (day = `created_at / 86400000`, rounded down). `daily_sales` starts empty unless stated.';

// ---------- Lesson 1 ----------

const summaries = lesson(
  'aggregates-summaries',
  'Heavy aggregates vs incremental summary tables',
  `
## What you already know

- **Advanced SQL & Data Modeling**: *Systems view: SQL at scale* ("The query a rollup stores", "Materialize the rollup table", "Repair path: rebuild the rollup from the source of truth"), *Conditional Aggregation* and *UPSERT: ON CONFLICT Done Right*.
- **System Design Fundamentals**: "Count events per time bucket" (time bucketing) and read/write ratios.
- **Performance & Caching**: caching an expensive result; a summary table is a cache you maintain on write.
- **Dates, Time & Formatting**: "bucketStart for metrics".

## The system

The internal admin dashboard: revenue per day, top customers, refunds. It starts as \`SELECT SUM(...) GROUP BY\` straight on \`orders\`, and that is fine at first.

**Functional:** daily revenue, order counts, top customers for a date range, CSV exports, a slow-query report.
**Non-functional:** dashboards load in about a second; heavy reporting must never slow down checkout (the OLTP path).

### Estimate

2 million orders per day is 730 million rows a year. A dashboard that sums a year of orders on every load, refreshed every 30 seconds by 200 admins, scans billions of rows per minute. A **daily summary table** holds one row per day: 365 rows per year.

### Two ways to keep a summary fresh

1. **In the write transaction:** each order upserts its day's row. Always exact, but every write also touches today's summary row, a hot spot at high write rates.
2. **Incremental refresh:** a job periodically aggregates only new rows since a **watermark** (the last processed id) and folds them in. Writes stay cheap; the dashboard is a little stale.

Either way, keep a **rebuild** path (recompute from \`orders\`) and a **drift check**, because summaries are derived data and derived data drifts.

> These exercises run **real SQLite** (\`node:sqlite\`, in memory). The schema:

${REPORT_DOC}

### Worked example: maintain the summary on write

\`\`\`js
db.exec('BEGIN');
try {
  db.prepare('INSERT INTO orders(id, customer, amount_cents, created_at) VALUES (?, ?, ?, ?)').run(id, customer, amount, at);
  db.prepare(
    'INSERT INTO daily_sales(day, orders, revenue_cents) VALUES (?, 1, ?) ' +
    'ON CONFLICT(day) DO UPDATE SET orders = orders + 1, revenue_cents = revenue_cents + excluded.revenue_cents'
  ).run(Math.floor(at / 86400000), amount);
  db.exec('COMMIT');
} catch (err) { db.exec('ROLLBACK'); throw err; }
\`\`\`

Line by line: the order and its contribution to the day's totals commit together, so the summary can never count an order that does not exist. The upsert creates the day's row on its first order and increments it afterwards (the "upsert counter" from Advanced SQL).

### Common mistakes

- Running the year-long aggregate on every dashboard load.
- Updating the summary outside the order's transaction (a crash leaves it off by one forever).
- Forgetting refunds and other updates that change past days.
- No rebuild path: when the summary is wrong, nobody can fix it.
`,
  [
    quiz({
      slug: 'quiz-dashboard-load',
      prompt: 'The dashboard runs `SELECT SUM(amount_cents) FROM orders WHERE created_at >= <one year ago>` on each load. Orders grow by 2 million rows a day. What is the core problem?',
      options: [
        'Every load scans hundreds of millions of rows, competing with checkout for the same database',
        'SUM is not supported on large tables',
        'The index on created_at makes the query return wrong totals once the table grows past a million rows',
        'There is no problem as long as the query is parameterized',
      ],
      answer: 0,
      hints: ['How many rows does "one year" cover at 2 million per day?'],
      skills: ['scalability'],
      explanation:
        'An index only narrows the range; a year of orders is still about 730 million rows to sum, on every load, on the same primary that serves checkout. Pre-aggregating (or moving reporting to a replica or warehouse) turns that into reading a few hundred summary rows.',
    }),
    quiz({
      slug: 'quiz-summary-size',
      prompt: 'Orders arrive at 2 million per day. A daily summary table stores one row per day. After one year, roughly how many rows does each table hold?',
      options: ['orders about 730 million, daily_sales 365', 'orders about 73 million, daily_sales 3,650', 'Both about 730 million', 'orders about 2 million, daily_sales 365'],
      answer: 0,
      hints: ['2 million x 365.'],
      skills: ['capacity-estimation'],
      explanation:
        'The summary is about two million times smaller, which is why a dashboard reading it is fast regardless of order volume. The cost moved to the write path (or to a refresh job), which is the tradeoff to reason about.',
    }),
    quiz({
      slug: 'quiz-hot-summary-row',
      prompt: "Each order upserts today's daily_sales row inside its transaction. At 500 orders per second, what new risk appears?",
      options: [
        "Every order contends for the same summary row, so writes serialize on it and checkout latency grows",
        'The summary becomes eventually consistent, so the dashboard can show totals that are a few seconds old',
        'The orders table stops using its index',
        'Refunds can no longer be recorded',
      ],
      answer: 0,
      hints: ['How many transactions update the same row at once?'],
      skills: ['scalability', 'consistency'],
      explanation:
        'In-transaction summaries are exact but create a hot row: all concurrent orders lock and update today\'s row. Options are an incremental refresh job (slightly stale, writes stay cheap), sharded counters (several rows per day summed at read time), or a per-minute buffer. Pick by how fresh the dashboard really needs to be.',
    }),
    outputEx({
      slug: 'output-day-buckets',
      prompt: 'This snippet runs real SQLite in memory. Predict exactly what it prints.',
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE orders(id INTEGER, amount INTEGER, created_at INTEGER)');
        db.exec('INSERT INTO orders VALUES (1, 500, 172800010), (2, 700, 172800099), (3, 100, 259200000), (4, 900, 259199999)');
        const rows = db.prepare('SELECT created_at / 86400000 AS day, COUNT(*) AS n, SUM(amount) AS rev FROM orders GROUP BY day ORDER BY day').all();
        for (const r of rows) console.log('day ' + r.day + ': ' + r.n + ' orders, ' + r.rev);
      `,
      difficulty: 2,
      hints: ['Integer division by 86400000 gives the UTC day number.', '259199999 is the last millisecond of day 2.'],
      skills: ['sql-aggregation', 'date-math'],
      explanation:
        'Day 2 starts at 172800000 and day 3 at 259200000. Orders 1, 2 and 4 fall in day 2 (2100 total); order 3 starts day 3 exactly. Integer division of integer columns is SQLite\'s cheapest way to bucket timestamps.',
    }),
    codeEx({
      slug: 'daily-revenue-raw',
      title: 'Daily revenue straight from orders',
      prompt:
        SEED_DOC +
        '\n\n' +
        REPORT_DOC +
        '\n\nExport `dailyRevenue(db, { from, to })`: for **paid** orders with `from <= created_at < to`, return `[{ day, orders, revenue }]` grouped by UTC day number and ordered by day. Use one aggregate query.',
      starter: S('dailyRevenue(db, { from, to })'),
      solution: code`
        export function dailyRevenue(db, { from, to }) {
          return db
            .prepare(
              "SELECT created_at / 86400000 AS day, COUNT(*) AS orders, SUM(amount_cents) AS revenue FROM orders WHERE status = 'paid' AND created_at >= ? AND created_at < ? GROUP BY day ORDER BY day",
            )
            .all(from, to)
            .map((r) => ({ day: r.day, orders: r.orders, revenue: r.revenue }));
        }
      `,
      tests: [
        t('groups paid orders by day', `${RP} assert.equal(typeof mod.dailyRevenue, 'function', 'export dailyRevenue'); assert.deepStrictEqual(plain(mod.dailyRevenue(db, { from: 0, to: 100 * ${D} })), [{ day: 10, orders: 2, revenue: 3500 }, { day: 11, orders: 2, revenue: 4300 }, { day: 12, orders: 1, revenue: 1200 }]); assert.deepStrictEqual(plain(mod.dailyRevenue(db, { from: 11 * ${D}, to: 12 * ${D} })), [{ day: 11, orders: 2, revenue: 4300 }]); assert.deepStrictEqual(plain(mod.dailyRevenue(db, { from: 0, to: 10 * ${D} })), []);`),
        t("from is inclusive and to is exclusive, to the millisecond", `${RP} assert.deepStrictEqual(plain(mod.dailyRevenue(db, { from: 864000005, to: 950400000 })), [{ day: 10, orders: 2, revenue: 3500 }]); assert.deepStrictEqual(plain(mod.dailyRevenue(db, { from: 864000006, to: 950400001 })), [{ day: 10, orders: 1, revenue: 2500 }, { day: 11, orders: 1, revenue: 4000 }]);`),
        t("a day whose only order was refunded disappears", `${RP} db.exec("UPDATE orders SET status = 'refunded' WHERE id = 6; INSERT INTO orders VALUES (7, 'dan', 50, 'paid', 1123200000)"); assert.deepStrictEqual(plain(mod.dailyRevenue(db, { from: 1036800000, to: 1209600000 })), [{ day: 13, orders: 1, revenue: 50 }]);`),
      ],
      hints: ['created_at / 86400000 AS day, then GROUP BY day.', "Filter status = 'paid' and the half-open time range in WHERE."],
      skills: ['sql-aggregation'],
      explanation:
        'This is the query every dashboard starts with, and for small data it is the right answer: always exact, no extra tables. The orders_created index narrows the range; the cost grows with the number of orders in it, which is what the summary table removes.',
    }),
    codeEx({
      slug: 'record-order-summary',
      title: 'Record an order and its summary row',
      prompt:
        SEED_DOC +
        '\n\nExport `recordOrder(db, { id, customer, amount, at })`: in one transaction, insert a paid order (`created_at = at`) and upsert `daily_sales` for its day (`orders + 1`, `revenue_cents + amount`). Roll back on any error (an invalid amount fails the CHECK; a duplicate id fails the primary key).',
      starter: S('recordOrder(db, { id, customer, amount, at })'),
      solution: code`
        export function recordOrder(db, { id, customer, amount, at }) {
          db.exec('BEGIN');
          try {
            db.prepare('INSERT INTO orders(id, customer, amount_cents, created_at) VALUES (?, ?, ?, ?)').run(id, customer, amount, at);
            db.prepare(
              'INSERT INTO daily_sales(day, orders, revenue_cents) VALUES (?, 1, ?) ' +
                'ON CONFLICT(day) DO UPDATE SET orders = orders + 1, revenue_cents = revenue_cents + excluded.revenue_cents',
            ).run(Math.floor(at / 86400000), amount);
            db.exec('COMMIT');
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('keeps the summary in step', `${RP_EMPTY} ${SUMMARY} assert.equal(typeof mod.recordOrder, 'function', 'export recordOrder'); mod.recordOrder(db, { id: 1, customer: 'ana', amount: 1000, at: 10 * ${D} + 1 }); mod.recordOrder(db, { id: 2, customer: 'ben', amount: 500, at: 11 * ${D} - 1 }); mod.recordOrder(db, { id: 3, customer: 'cat', amount: 200, at: 11 * ${D} }); assert.deepStrictEqual(summary(), [{ day: 10, orders: 2, revenue_cents: 1500 }, { day: 11, orders: 1, revenue_cents: 200 }]); assert.equal(count('orders'), 3);`),
        t('failures change neither table', `${RP_EMPTY} ${SUMMARY} mod.recordOrder(db, { id: 1, customer: 'ana', amount: 1000, at: 5 }); assert.throws(() => mod.recordOrder(db, { id: 1, customer: 'ben', amount: 50, at: 6 }), /UNIQUE|PRIMARY/); assert.throws(() => mod.recordOrder(db, { id: 2, customer: 'ben', amount: -50, at: 6 }), /CHECK/); ${USABLE} assert.deepStrictEqual(summary(), [{ day: 0, orders: 1, revenue_cents: 1000 }]); assert.equal(count('orders'), 1);`),
        t("many orders on one day add up, and an amount of 0 is allowed", `${RP_EMPTY} ${SUMMARY} for (let i = 1; i <= 4; i++) mod.recordOrder(db, { id: i, customer: 'c' + i, amount: i * 100, at: 172800000 + i }); mod.recordOrder(db, { id: 5, customer: 'z', amount: 0, at: 0 }); assert.deepStrictEqual(summary(), [{ day: 0, orders: 1, revenue_cents: 0 }, { day: 2, orders: 4, revenue_cents: 1000 }]); assert.deepStrictEqual(plain(db.prepare('SELECT id, status, created_at FROM orders WHERE id = 3').get()), { id: 3, status: 'paid', created_at: 172800003 });`),
      ],
      hints: ['Follow the worked example.', 'Math.floor(at / 86400000) is the day.'],
      skills: ['sql-transactions', 'sql-aggregation'],
      explanation:
        'The summary is a materialized aggregate maintained on write. Because the order insert comes first, a failing insert aborts before the summary is touched, and the rollback undoes everything for failures that happen later. The upsert keeps it one statement per order.',
    }),
    codeEx({
      slug: 'refund-order-summary',
      title: 'Refunds change past days',
      prompt:
        SEED_DOC +
        ' For this exercise `daily_sales` is pre-filled to match the seed (day 10: 2 orders / 3500, day 11: 2 / 4300, day 12: 1 / 1200).\n\n' +
        "Export `refundOrder(db, id)`: in one transaction, move a `paid` order to `refunded` with a compare-and-set and subtract it from **its own day's** summary row (`orders - 1`, `revenue_cents - amount`). Return `true`; return `false` (changing nothing) if it is already refunded; throw `Error('not found')` for an unknown id.",
      starter: S('refundOrder(db, id)'),
      solution: code`
        export function refundOrder(db, id) {
          db.exec('BEGIN');
          try {
            const o = db.prepare('SELECT amount_cents, status, created_at FROM orders WHERE id = ?').get(id);
            if (!o) throw new Error('not found');
            const r = db.prepare("UPDATE orders SET status = 'refunded' WHERE id = ? AND status = 'paid'").run(id);
            if (r.changes === 0) {
              db.exec('COMMIT');
              return false;
            }
            db.prepare('UPDATE daily_sales SET orders = orders - 1, revenue_cents = revenue_cents - ? WHERE day = ?').run(o.amount_cents, Math.floor(o.created_at / 86400000));
            db.exec('COMMIT');
            return true;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('adjusts the original day once', `${RP} ${SUMMARY} db.exec('INSERT INTO daily_sales VALUES (10, 2, 3500), (11, 2, 4300), (12, 1, 1200)'); assert.equal(typeof mod.refundOrder, 'function', 'export refundOrder'); assert.equal(mod.refundOrder(db, 4), true); assert.equal(mod.refundOrder(db, 4), false); assert.equal(mod.refundOrder(db, 3), false, 'already refunded in the seed'); assert.deepStrictEqual(summary(), [{ day: 10, orders: 2, revenue_cents: 3500 }, { day: 11, orders: 1, revenue_cents: 300 }, { day: 12, orders: 1, revenue_cents: 1200 }]); assert.equal(db.prepare('SELECT status FROM orders WHERE id = 4').get().status, 'refunded'); assert.throws(() => mod.refundOrder(db, 99), /not found/); ${USABLE}`),
        t("each refund adjusts its own day only", `${RP} ${SUMMARY} db.exec('INSERT INTO daily_sales VALUES (10, 2, 3500), (11, 2, 4300), (12, 1, 1200)'); assert.equal(mod.refundOrder(db, 6), true); assert.equal(mod.refundOrder(db, 1), true); assert.deepStrictEqual(summary(), [{ day: 10, orders: 1, revenue_cents: 2500 }, { day: 11, orders: 2, revenue_cents: 4300 }, { day: 12, orders: 0, revenue_cents: 0 }]);`),
        t("a failed summary update rolls back the status change", `${RP} ${SUMMARY} db.exec('INSERT INTO daily_sales VALUES (10, 2, 3500), (11, 2, 4300), (12, 1, 1200)'); db.exec("CREATE TRIGGER no_sum BEFORE UPDATE ON daily_sales BEGIN SELECT RAISE(ABORT, 'summary locked'); END"); assert.throws(() => mod.refundOrder(db, 2), /summary locked/); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.equal(db.prepare('SELECT status FROM orders WHERE id = 2').get().status, 'paid'); db.exec('DROP TRIGGER no_sum'); assert.equal(mod.refundOrder(db, 2), true); assert.deepStrictEqual(summary()[0], { day: 10, orders: 1, revenue_cents: 1000 });`),
      ],
      hints: ['Compute the day from the order\'s created_at, not from "now".', 'CAS on status = \'paid\'; only adjust the summary when it changed a row.'],
      skills: ['sql-transactions', 'consistency'],
      explanation:
        'Updates to old rows are where summaries silently rot: a refund today must change the revenue of the day the order was placed. The compare-and-set makes the refund idempotent, so a retried request cannot subtract the same order twice.',
    }),
    codeEx({
      slug: 'rebuild-summary',
      title: 'Rebuild the summary from the source of truth',
      prompt:
        SEED_DOC +
        "\n\nExport `rebuildSummary(db)`: in one transaction, delete every `daily_sales` row and recompute it from **paid** orders with one `INSERT INTO daily_sales ... SELECT ... GROUP BY`. Return the number of day rows written.",
      starter: S('rebuildSummary(db)'),
      solution: code`
        export function rebuildSummary(db) {
          db.exec('BEGIN');
          try {
            db.exec('DELETE FROM daily_sales');
            const r = db
              .prepare(
                "INSERT INTO daily_sales(day, orders, revenue_cents) SELECT created_at / 86400000, COUNT(*), SUM(amount_cents) FROM orders WHERE status = 'paid' GROUP BY created_at / 86400000",
              )
              .run();
            db.exec('COMMIT');
            return r.changes;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('replaces drifted rows', `${RP} ${SUMMARY} db.exec('INSERT INTO daily_sales VALUES (10, 99, 99), (13, 1, 5)'); assert.equal(typeof mod.rebuildSummary, 'function', 'export rebuildSummary'); assert.equal(mod.rebuildSummary(db), 3); assert.deepStrictEqual(summary(), [{ day: 10, orders: 2, revenue_cents: 3500 }, { day: 11, orders: 2, revenue_cents: 4300 }, { day: 12, orders: 1, revenue_cents: 1200 }]); db.exec("UPDATE orders SET status = 'refunded'"); assert.equal(mod.rebuildSummary(db), 0); assert.deepStrictEqual(summary(), []);`),
        t("new orders and refunds since the last build are reflected", `${RP} ${SUMMARY} db.exec("INSERT INTO orders VALUES (7, 'dan', 50, 'paid', 1123200000); UPDATE orders SET status = 'refunded' WHERE id = 4"); assert.equal(mod.rebuildSummary(db), 4); assert.deepStrictEqual(summary(), [{ day: 10, orders: 2, revenue_cents: 3500 }, { day: 11, orders: 1, revenue_cents: 300 }, { day: 12, orders: 1, revenue_cents: 1200 }, { day: 13, orders: 1, revenue_cents: 50 }]);`),
        t("a failed refill keeps the old rows", `${RP} ${SUMMARY} db.exec('INSERT INTO daily_sales VALUES (10, 9, 9)'); db.exec("CREATE TRIGGER no_fill BEFORE INSERT ON daily_sales BEGIN SELECT RAISE(ABORT, 'fill blocked'); END"); assert.throws(() => mod.rebuildSummary(db), /fill blocked/); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.deepStrictEqual(summary(), [{ day: 10, orders: 9, revenue_cents: 9 }]);`),
      ],
      hints: ['DELETE then INSERT ... SELECT inside one transaction.', 'run().changes reports how many rows the INSERT wrote.'],
      skills: ['sql-aggregation', 'sql-transactions'],
      explanation:
        'The rebuild is the "repair path" from Advanced SQL\'s systems view: derived data must always be recomputable from the source of truth. Doing it in one transaction means dashboards never see a half-empty table. On a huge table you would rebuild day by day, which is the alternate exercise later in this module.',
    }),
    codeEx({
      slug: 'summary-drift',
      title: 'Detect summary drift',
      prompt:
        SEED_DOC +
        '\n\nExport `summaryDrift(db)`: compare each day\'s `daily_sales.revenue_cents` with the actual sum of **paid** orders for that day. Return `[{ day, summary, actual }]` for every day where they differ (a day missing on one side counts as 0 there), sorted by day. Return plain objects.',
      starter: S('summaryDrift(db)'),
      solution: code`
        export function summaryDrift(db) {
          const actual = new Map(
            db.prepare("SELECT created_at / 86400000 AS day, SUM(amount_cents) AS rev FROM orders WHERE status = 'paid' GROUP BY day").all().map((r) => [r.day, r.rev]),
          );
          const summary = new Map(db.prepare('SELECT day, revenue_cents FROM daily_sales').all().map((r) => [r.day, r.revenue_cents]));
          const days = [...new Set([...actual.keys(), ...summary.keys()])].sort((a, b) => a - b);
          const out = [];
          for (const day of days) {
            const s = summary.get(day) ?? 0;
            const a = actual.get(day) ?? 0;
            if (s !== a) out.push({ day, summary: s, actual: a });
          }
          return out;
        }
      `,
      tests: [
        t('reports mismatches on both sides', `${RP} assert.equal(typeof mod.summaryDrift, 'function', 'export summaryDrift'); db.exec('INSERT INTO daily_sales VALUES (10, 2, 3500), (11, 2, 4000), (13, 1, 50)'); assert.deepStrictEqual(plain(mod.summaryDrift(db)), [{ day: 11, summary: 4000, actual: 4300 }, { day: 12, summary: 0, actual: 1200 }, { day: 13, summary: 50, actual: 0 }]); db.exec('DELETE FROM daily_sales; INSERT INTO daily_sales VALUES (10, 2, 3500), (11, 2, 4300), (12, 1, 1200)'); assert.deepStrictEqual(plain(mod.summaryDrift(db)), []);`),
        t("a refund the summary missed shows as drift on its day", `${RP} db.exec('INSERT INTO daily_sales VALUES (10, 2, 3500), (11, 2, 4300), (12, 1, 1200)'); db.exec("UPDATE orders SET status = 'refunded' WHERE id = 5"); assert.deepStrictEqual(plain(mod.summaryDrift(db)), [{ day: 11, summary: 4300, actual: 4000 }]);`),
        t("with an empty summary every paid day drifts, sorted as numbers", `${RP} db.exec("INSERT INTO orders VALUES (7, 'dan', 5, 'paid', 172800000)"); assert.deepStrictEqual(plain(mod.summaryDrift(db)), [{ day: 2, summary: 0, actual: 5 }, { day: 10, summary: 0, actual: 3500 }, { day: 11, summary: 0, actual: 4300 }, { day: 12, summary: 0, actual: 1200 }]);`),
      ],
      hints: ['Two queries into two Maps keyed by day.', 'Walk the union of days; missing means 0.'],
      skills: ['consistency', 'observability'],
      explanation:
        'A drift check is the reporting equivalent of the ledger\'s trial balance: in a healthy system it returns [], and an alert on a non-empty result catches bugs (a code path that forgot the summary, a manual SQL fix) before finance notices. Running it on yesterday\'s data every night is cheap.',
    }),
    codeEx({
      slug: 'refresh-incremental',
      title: 'Incremental refresh with a watermark',
      prompt:
        SEED_DOC +
        "\n\nHere the order path does **not** touch `daily_sales`; a job refreshes it. Assume orders are insert-only for this job (refunds are handled elsewhere).\n\n" +
        "Export `refreshIncremental(db)`: in one transaction, read the watermark `report_meta.value` for key `'last_order_id'` (0 if missing), aggregate **paid** orders with `id >` watermark by day, fold them into `daily_sales` with an upsert (add to existing counts), and store the highest order id seen as the new watermark. Return the number of orders processed (0 and no changes when there are none).",
      starter: S('refreshIncremental(db)'),
      solution: code`
        export function refreshIncremental(db) {
          db.exec('BEGIN');
          try {
            const mark = db.prepare("SELECT value FROM report_meta WHERE key = 'last_order_id'").get()?.value ?? 0;
            const maxId = db.prepare('SELECT MAX(id) AS m FROM orders WHERE id > ?').get(mark).m;
            if (maxId === null) {
              db.exec('COMMIT');
              return 0;
            }
            const groups = db
              .prepare("SELECT created_at / 86400000 AS day, COUNT(*) AS n, SUM(amount_cents) AS rev FROM orders WHERE id > ? AND id <= ? AND status = 'paid' GROUP BY day")
              .all(mark, maxId);
            const upsert = db.prepare(
              'INSERT INTO daily_sales(day, orders, revenue_cents) VALUES (?, ?, ?) ON CONFLICT(day) DO UPDATE SET orders = orders + excluded.orders, revenue_cents = revenue_cents + excluded.revenue_cents',
            );
            let processed = 0;
            for (const g of groups) {
              upsert.run(g.day, g.n, g.rev);
              processed += g.n;
            }
            db.prepare("INSERT INTO report_meta(key, value) VALUES ('last_order_id', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(maxId);
            db.exec('COMMIT');
            return processed;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('folds in only new orders', `${RP} ${SUMMARY} assert.equal(typeof mod.refreshIncremental, 'function', 'export refreshIncremental'); assert.equal(mod.refreshIncremental(db), 5); assert.deepStrictEqual(summary(), [{ day: 10, orders: 2, revenue_cents: 3500 }, { day: 11, orders: 2, revenue_cents: 4300 }, { day: 12, orders: 1, revenue_cents: 1200 }]); assert.equal(db.prepare("SELECT value FROM report_meta WHERE key = 'last_order_id'").get().value, 6); assert.equal(mod.refreshIncremental(db), 0, 'nothing new'); db.exec("INSERT INTO orders(id, customer, amount_cents, created_at) VALUES (7, 'dan', 800, ${12 * D + 99}), (8, 'eve', 100, ${13 * D})"); assert.equal(mod.refreshIncremental(db), 2); assert.deepStrictEqual(summary().slice(2), [{ day: 12, orders: 2, revenue_cents: 2000 }, { day: 13, orders: 1, revenue_cents: 100 }]); assert.equal(db.prepare("SELECT value FROM report_meta WHERE key = 'last_order_id'").get().value, 8);`),
        t('watermark advances past unpaid rows', `${RP_EMPTY} ${SUMMARY} db.exec("INSERT INTO orders VALUES (1, 'a', 10, 'refunded', 0)"); assert.equal(mod.refreshIncremental(db), 0); assert.equal(db.prepare("SELECT value FROM report_meta WHERE key = 'last_order_id'").get().value, 1); assert.deepStrictEqual(summary(), []); ${USABLE}`),
        t("an existing watermark is respected and existing rows are added to", `${RP} ${SUMMARY} db.exec("INSERT INTO report_meta VALUES ('last_order_id', 4); INSERT INTO daily_sales VALUES (11, 1, 4000)"); assert.equal(mod.refreshIncremental(db), 2); assert.deepStrictEqual(summary(), [{ day: 11, orders: 2, revenue_cents: 4300 }, { day: 12, orders: 1, revenue_cents: 1200 }]); assert.equal(db.prepare("SELECT value FROM report_meta WHERE key = 'last_order_id'").get().value, 6);`),
      ],
      hints: ['Read the watermark and MAX(id) first, then aggregate WHERE id > mark AND id <= maxId.', 'Upsert with orders = orders + excluded.orders.', 'Store maxId even if none of the new orders were paid.'],
      skills: ['sql-aggregation', 'consistency'],
      explanation:
        'The watermark makes the job cheap (it reads only new rows) and safe to rerun: the fold and the watermark update commit together, so a crash between them is impossible. Bounding by the maxId read at the start keeps orders that arrive mid-refresh for the next run. The insert-only assumption is real: updates to old rows (refunds) need their own path, such as the in-transaction adjustment from the refund exercise.',
    }),
    fnEx({
      slug: 'bucket-start',
      title: 'Bucket a timestamp by hour, day or week',
      prompt: code`
        Export \`bucketStart(ms, granularity)\` returning the UTC start (epoch ms) of the bucket containing \`ms\`, for \`'hour'\`, \`'day'\` or \`'week'\` (weeks start on **Monday** 00:00 UTC). Throw \`Error('unknown granularity')\` otherwise. Epoch day 0 (1970-01-01) was a Thursday.
      `,
      fn: 'bucketStart',
      cases: [
        { args: [Date.UTC(2026, 9, 14, 13, 45, 10), 'hour'], expect: Date.UTC(2026, 9, 14, 13) },
        { args: [Date.UTC(2026, 9, 14, 13, 45, 10), 'day'], expect: Date.UTC(2026, 9, 14) },
        { args: [Date.UTC(2026, 9, 14, 13, 45, 10), 'week'], expect: Date.UTC(2026, 9, 12) },
        { args: [Date.UTC(2026, 9, 12, 0, 0, 0), 'week'], expect: Date.UTC(2026, 9, 12) },
        { args: [Date.UTC(2026, 9, 18, 23, 59, 59), 'week'], expect: Date.UTC(2026, 9, 12) },
        { args: [0, 'week'], expect: Date.UTC(1969, 11, 29) },
      ],
      starter: S('bucketStart(ms, granularity)'),
      solution: code`
        export function bucketStart(ms, granularity) {
          const H = 3600000;
          const DAY = 24 * H;
          if (granularity === 'hour') return Math.floor(ms / H) * H;
          if (granularity === 'day') return Math.floor(ms / DAY) * DAY;
          if (granularity === 'week') {
            const day = Math.floor(ms / DAY);
            const sinceMonday = (((day + 3) % 7) + 7) % 7;
            return (day - sinceMonday) * DAY;
          }
          throw new Error('unknown granularity');
        }
      `,
      hints: ['Hour and day: floor-divide and multiply back.', 'Day 0 is Thursday, so (day + 3) % 7 is the number of days since Monday.', 'Math.floor (not truncation) keeps negative timestamps correct.'],
      skills: ['date-math'],
      explanation:
        'Dashboards group by hour, day or week, and summary tables are keyed by these bucket starts. Weeks are the tricky one: the epoch began on a Thursday, so an offset is needed, and the week of the epoch itself starts in 1969. This is "bucketStart for metrics" from Dates, Time & Formatting, extended with weeks.',
    }),
    codeEx({
      slug: 'top-customers',
      title: 'Top customers for a range',
      prompt:
        SEED_DOC +
        '\n\nExport `topCustomers(db, { from, to, limit })`: for **paid** orders in `[from, to)`, return `[{ customer, orders, revenue }]` ordered by revenue descending, then customer ascending, at most `limit` rows. Return plain objects.',
      starter: S('topCustomers(db, { from, to, limit })'),
      solution: code`
        export function topCustomers(db, { from, to, limit }) {
          return db
            .prepare(
              "SELECT customer, COUNT(*) AS orders, SUM(amount_cents) AS revenue FROM orders WHERE status = 'paid' AND created_at >= ? AND created_at < ? GROUP BY customer ORDER BY revenue DESC, customer ASC LIMIT ?",
            )
            .all(from, to, limit)
            .map((r) => ({ customer: r.customer, orders: r.orders, revenue: r.revenue }));
        }
      `,
      tests: [
        t('ranks by revenue with a tiebreak', `${RP} assert.equal(typeof mod.topCustomers, 'function', 'export topCustomers'); assert.deepStrictEqual(plain(mod.topCustomers(db, { from: 0, to: 100 * ${D}, limit: 10 })), [{ customer: 'cat', orders: 1, revenue: 4000 }, { customer: 'ben', orders: 2, revenue: 2800 }, { customer: 'ana', orders: 2, revenue: 2200 }]); assert.deepStrictEqual(plain(mod.topCustomers(db, { from: 10 * ${D}, to: 11 * ${D}, limit: 1 })), [{ customer: 'ben', orders: 1, revenue: 2500 }]); db.exec("INSERT INTO orders VALUES (9, 'abe', 4000, 'paid', ${11 * D + 1})"); assert.deepStrictEqual(plain(mod.topCustomers(db, { from: 11 * ${D}, to: 12 * ${D}, limit: 2 })).map((r) => r.customer), ['abe', 'cat']);`),
        t("refunded orders do not count, and limit 0 returns nothing", `${RP} assert.deepStrictEqual(plain(mod.topCustomers(db, { from: 0, to: 2000000000, limit: 0 })), []); db.exec("UPDATE orders SET status = 'refunded' WHERE customer = 'cat'"); assert.deepStrictEqual(plain(mod.topCustomers(db, { from: 0, to: 2000000000, limit: 2 })), [{ customer: 'ben', orders: 2, revenue: 2800 }, { customer: 'ana', orders: 2, revenue: 2200 }]);`),
        t("a revenue tie goes to the alphabetically first customer", `${RP} db.exec("INSERT INTO orders VALUES (7, 'aaron', 2200, 'paid', 1036800000)"); assert.deepStrictEqual(plain(mod.topCustomers(db, { from: 0, to: 2000000000, limit: 4 })).map((r) => [r.customer, r.revenue]), [['cat', 4000], ['ben', 2800], ['aaron', 2200], ['ana', 2200]]);`),
      ],
      hints: ['GROUP BY customer, then ORDER BY revenue DESC, customer ASC.', 'LIMIT takes a parameter too.'],
      skills: ['sql-aggregation'],
      explanation:
        'The tiebreaker makes the ranking deterministic, which matters for exports and tests ("why did the top 10 change when nothing changed?"). For long ranges this is another candidate for a summary table keyed by (day, customer).',
    }),
    codeEx({
      slug: 'revenue-hybrid',
      title: 'Closed days from the summary, today from raw',
      prompt:
        SEED_DOC +
        ' `daily_sales` is filled by a refresh job that only covers **closed** days (days before today).\n\n' +
        "Export `revenueHybrid(db, { fromDay, toDay, now })` for the inclusive day range: days before today's day number (`Math.floor(now / 86400000)`) come from `daily_sales`; today (if in range) is computed from paid orders. Return `[{ day, revenue, source }]` ordered by day, with `source` `'summary'` or `'raw'`. Days with no data are omitted.",
      starter: S('revenueHybrid(db, { fromDay, toDay, now })'),
      solution: code`
        export function revenueHybrid(db, { fromDay, toDay, now }) {
          const today = Math.floor(now / 86400000);
          const out = db
            .prepare('SELECT day, revenue_cents FROM daily_sales WHERE day >= ? AND day <= ? AND day < ? ORDER BY day')
            .all(fromDay, toDay, today)
            .map((r) => ({ day: r.day, revenue: r.revenue_cents, source: 'summary' }));
          if (today >= fromDay && today <= toDay) {
            const r = db
              .prepare("SELECT SUM(amount_cents) AS rev FROM orders WHERE status = 'paid' AND created_at >= ? AND created_at < ?")
              .get(today * 86400000, (today + 1) * 86400000);
            if (r.rev !== null) out.push({ day: today, revenue: r.rev, source: 'raw' });
          }
          return out;
        }
      `,
      tests: [
        t('stitches summary and live data', `${RP} assert.equal(typeof mod.revenueHybrid, 'function', 'export revenueHybrid'); db.exec('INSERT INTO daily_sales VALUES (10, 2, 3500), (11, 2, 4300), (12, 9, 9999)'); assert.deepStrictEqual(plain(mod.revenueHybrid(db, { fromDay: 10, toDay: 12, now: 12 * ${D} + 500 })), [{ day: 10, revenue: 3500, source: 'summary' }, { day: 11, revenue: 4300, source: 'summary' }, { day: 12, revenue: 1200, source: 'raw' }]); assert.deepStrictEqual(plain(mod.revenueHybrid(db, { fromDay: 11, toDay: 11, now: 12 * ${D} })), [{ day: 11, revenue: 4300, source: 'summary' }]); assert.deepStrictEqual(plain(mod.revenueHybrid(db, { fromDay: 12, toDay: 20, now: 15 * ${D} })), [{ day: 12, revenue: 9999, source: 'summary' }]); assert.deepStrictEqual(plain(mod.revenueHybrid(db, { fromDay: 14, toDay: 20, now: 15 * ${D} })), []);`),
        t("today without paid orders is omitted, and a summary row for today is ignored", `${RP} db.exec('INSERT INTO daily_sales VALUES (10, 2, 3500), (11, 2, 4300), (12, 1, 1200)'); db.exec("UPDATE orders SET status = 'refunded' WHERE id = 6"); assert.deepStrictEqual(plain(mod.revenueHybrid(db, { fromDay: 11, toDay: 12, now: 1036800099 })), [{ day: 11, revenue: 4300, source: 'summary' }]);`),
        t("today is summed from every paid order of the day", `${RP} db.exec('INSERT INTO daily_sales VALUES (10, 1, 111), (11, 1, 222)'); db.exec("INSERT INTO orders VALUES (7, 'dan', 50, 'paid', 1036799999)"); assert.deepStrictEqual(plain(mod.revenueHybrid(db, { fromDay: 10, toDay: 11, now: 950400001 })), [{ day: 10, revenue: 111, source: 'summary' }, { day: 11, revenue: 4350, source: 'raw' }]); assert.deepStrictEqual(plain(mod.revenueHybrid(db, { fromDay: 10, toDay: 10, now: 2000000000 })), [{ day: 10, revenue: 111, source: 'summary' }]);`),
      ],
      hints: ['Summary rows only for day < today.', 'Today\'s revenue: SUM over [today * D, (today + 1) * D).'],
      skills: ['sql-aggregation', 'caching'],
      explanation:
        'Closed days never change (apart from rare corrections), so they are read from the cheap summary; only today, which is still moving, is aggregated live, over a small indexed range. This "lambda-style" split gives fresh numbers at the cost of one small query instead of a scan of history.',
    }),
  ],
);

// ---------- Lesson 2 ----------

const exportsLesson = lesson(
  'exports-slow-queries',
  'CSV exports as background jobs and slow-query detection',
  `
## What you already know

- **Events, Queues & Real-Time Apps**: *Retries, attempts & dead letters* ("A FIFO job queue", "Drain a queue with retries"). An export is a job.
- **API Design** and **this course**: keyset pagination (\`WHERE id > ? ORDER BY id LIMIT ?\`) instead of OFFSET.
- **System Design Fundamentals**: "Nearest-rank percentile" and "p95 latency per route" in *Structured Logs, Metrics and Percentiles*.
- **Regex & Text Processing** and **Web Security**: parsing log lines; untrusted values flowing into another format (CSV formula injection).
- **Advanced SQL**: *Indexes: Speed with a Price Tag*.

## Exports are jobs, not requests

"Export all orders as CSV" over millions of rows takes minutes and lots of memory. Inside an HTTP request it hits the load balancer's timeout and is lost on any deploy. Instead: \`POST /exports\` inserts a job row and returns 202; a worker processes it **in chunks**, saving a cursor after each chunk, so a crash resumes where it stopped; the client polls (or gets an email) for the finished file.

The job table:

${EXPORT_DOC}

## CSV is a format with rules

Fields containing commas, quotes or newlines are wrapped in double quotes with inner quotes doubled. And because spreadsheets execute cells starting with \`=\`, \`+\`, \`-\` or \`@\`, user-controlled text is prefixed with a single quote: an attacker who names themselves \`=HYPERLINK(...)\` should not get code running on the finance team's laptops.

### Worked example: one chunk with a cursor

\`\`\`js
const rows = db
  .prepare('SELECT id, customer, amount_cents FROM orders WHERE id > ? ORDER BY id LIMIT ?')
  .all(job.cursor, chunkSize);
const csv = rows.map((r) => [r.id, r.customer, r.amount_cents].map(csvField).join(',')).join('\\n');
db.prepare('UPDATE export_jobs SET cursor = ?, output = output || ? WHERE id = ?')
  .run(rows.at(-1).id, csv + '\\n', job.id);
\`\`\`

Line by line: the keyset query starts after the last exported id, so each chunk costs the same however deep the export is (OFFSET would rescan all earlier rows). The chunk's CSV and the new cursor are saved together; run that in a transaction and a crash can never duplicate or skip rows.

## Finding slow queries

The database or the app logs statements slower than a threshold. Grouping them by **fingerprint** (the query with literals replaced by \`?\`) shows which query shape costs the most total time; \`EXPLAIN QUERY PLAN\` then shows whether it scans the table or uses an index.

### Common mistakes

- Building the whole export in memory inside the request.
- OFFSET pagination for exports (quadratic cost, and rows shift under concurrent inserts).
- Naive \`join(',')\` CSV, and no formula-injection guard.
- Ranking slow queries by single worst duration instead of total time per fingerprint.
`,
  [
    quiz({
      slug: 'quiz-export-job',
      prompt: 'Why should "export all orders as CSV" run as a background job instead of inside the HTTP request?',
      options: [
        'It can run for minutes: requests time out at the load balancer, die on deploys, and hold memory; a chunked job with a saved cursor survives all of that',
        'Background jobs make the CSV smaller',
        'HTTP cannot transfer CSV files',
        'Jobs do not need database access',
      ],
      answer: 0,
      hints: ['What is a typical proxy timeout, and how long does scanning millions of rows take?'],
      skills: ['reliability', 'scalability'],
      explanation:
        'A 30- or 60-second proxy timeout kills long requests, and the work is lost. A job with a cursor checkpoint resumes after crashes and deploys, can be retried, and runs on worker capacity that does not compete with interactive traffic.',
    }),
    outputEx({
      slug: 'output-csv-fields',
      code: code`
        const field = (v) => {
          const s = v == null ? '' : String(v);
          return /[",\\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        };
        console.log(['plain', 'a,b', 'say "hi"', null, 42].map(field).join('|'));
        console.log(field('two\\nlines').length);
      `,
      hints: ['Only fields with a comma, quote or newline are quoted.', 'Inner quotes are doubled.'],
      skills: ['data-transformation'],
      explanation:
        'plain and 42 pass through, a,b is quoted, say "hi" becomes "say ""hi""" with doubled quotes, null becomes an empty field. The two-line value is wrapped in quotes, so its length is 9 + 2 = 11 characters.',
    }),
    fnEx({
      slug: 'csv-field',
      title: 'Escape a CSV field safely',
      prompt: code`
        Export \`csvField(value)\`:
        - \`null\`/\`undefined\` become \`''\`; numbers and booleans become \`String(value)\` unchanged;
        - for **strings**, first guard against formula injection: if the string starts with \`=\`, \`+\`, \`-\` or \`@\`, prefix it with a single quote \`'\`;
        - then, if the result contains a comma, a double quote, \`\\n\` or \`\\r\`, wrap it in double quotes and double every inner double quote.
      `,
      fn: 'csvField',
      cases: [
        { args: ['ana'], expect: 'ana' },
        { args: ['Acme, Inc.'], expect: '"Acme, Inc."' },
        { args: ['say "hi"'], expect: '"say ""hi"""' },
        { args: ['line1\nline2'], expect: '"line1\nline2"' },
        { args: ['=HYPERLINK("http://x")'], expect: '"\'=HYPERLINK(""http://x"")"' },
        { args: ['@cmd'], expect: "'@cmd" },
        { args: ['-5 apples'], expect: "'-5 apples" },
        { args: [-5], expect: '-5' },
        { args: [null], expect: '' },
        { args: [true], expect: 'true' },
      ],
      starter: S('csvField(value)'),
      solution: code`
        export function csvField(value) {
          if (value === null || value === undefined) return '';
          let s = String(value);
          if (typeof value === 'string' && /^[=+\\-@]/.test(s)) s = "'" + s;
          return /[",\\r\\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        }
      `,
      hints: ['Handle null first, then the formula guard (strings only), then quoting.', 'Numbers like -5 are data, not formulas; do not prefix them.'],
      skills: ['injection-defense', 'data-transformation'],
      explanation:
        'CSV export is an output encoding problem, like HTML escaping: untrusted text must be encoded for the format it lands in. Order matters: prefix first, then quote, so a quoted formula is still neutralized. Only strings get the guard, so numeric columns stay numeric in the spreadsheet.',
    }),
    fnEx({
      slug: 'to-csv',
      title: 'Rows to a CSV document',
      prompt: code`
        Export \`toCsv(columns, rows)\`: \`columns\` is \`[{ key, header }]\`. Return the header line followed by one line per row, joined with \`'\\n'\` (no trailing newline). Encode every header and cell with the rules from the previous exercise (restated: null/undefined -> empty; strings starting with \`= + - @\` get a \`'\` prefix; quote fields containing \`,\` \`"\` \`\\n\` or \`\\r\`, doubling inner quotes). Missing keys are empty cells.
      `,
      fn: 'toCsv',
      cases: [
        {
          args: [[{ key: 'id', header: 'Order' }, { key: 'customer', header: 'Customer' }, { key: 'amount', header: 'Amount, cents' }], [{ id: 1, customer: 'ana', amount: 1000 }, { id: 2, customer: 'Acme, Inc.', amount: 250 }, { id: 3, customer: '=1+1' }]],
          expect: 'Order,Customer,"Amount, cents"\n1,ana,1000\n2,"Acme, Inc.",250\n3,\'=1+1,',
        },
        { args: [[{ key: 'a', header: 'A' }], []], expect: 'A' },
        { args: [[{ key: 'note', header: 'Note "x"' }, { key: 'n', header: 'n' }], [{ note: 'say "hi"', n: -5 }, { note: 'line1\nline2', n: null }, { note: '-2', n: 0 }]], expect: '"Note ""x""",n\n"say ""hi""",-5\n"line1\nline2",\n\'-2,0', label: 'inner quotes, newlines, null cells, and only strings get the formula prefix' },
      ],
      starter: S('toCsv(columns, rows)'),
      solution: code`
        function csvField(value) {
          if (value === null || value === undefined) return '';
          let s = String(value);
          if (typeof value === 'string' && /^[=+\\-@]/.test(s)) s = "'" + s;
          return /[",\\r\\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        }
        export function toCsv(columns, rows) {
          const lines = [columns.map((c) => csvField(c.header)).join(',')];
          for (const row of rows) lines.push(columns.map((c) => csvField(row[c.key])).join(','));
          return lines.join('\\n');
        }
      `,
      hints: ['Map columns to headers for the first line.', 'For each row, map columns to encoded cells.'],
      skills: ['data-transformation'],
      explanation:
        'Driving both the header and the cells from one column list keeps them aligned when someone adds a column. Encoding headers too matters: "Amount, cents" would otherwise split into two columns and shift every value.',
    }),
    codeEx({
      slug: 'export-chunk',
      title: 'One keyset chunk',
      prompt:
        SEED_DOC +
        '\n\nExport `exportChunk(db, { afterId, limit })`: the next `limit` orders with `id > afterId` in id order, as `{ rows, nextAfterId }` where rows are `{ id, customer, amount_cents, status }` and `nextAfterId` is the last row\'s id when the chunk is full (`rows.length === limit`), else `null` (the export is finished).',
      starter: S('exportChunk(db, { afterId, limit })'),
      solution: code`
        export function exportChunk(db, { afterId, limit }) {
          const rows = db
            .prepare('SELECT id, customer, amount_cents, status FROM orders WHERE id > ? ORDER BY id LIMIT ?')
            .all(afterId, limit)
            .map((r) => ({ id: r.id, customer: r.customer, amount_cents: r.amount_cents, status: r.status }));
          return { rows, nextAfterId: rows.length === limit ? rows[rows.length - 1].id : null };
        }
      `,
      tests: [
        t('walks the table in chunks', `${RP} assert.equal(typeof mod.exportChunk, 'function', 'export exportChunk'); const a = plain(mod.exportChunk(db, { afterId: 0, limit: 4 })); assert.deepStrictEqual(a.rows.map((r) => r.id), [1, 2, 3, 4]); assert.equal(a.nextAfterId, 4); assert.deepStrictEqual(a.rows[2], { id: 3, customer: 'ana', amount_cents: 700, status: 'refunded' }); const b = plain(mod.exportChunk(db, { afterId: 4, limit: 4 })); assert.deepStrictEqual(b.rows.map((r) => r.id), [5, 6]); assert.equal(b.nextAfterId, null); assert.deepStrictEqual(plain(mod.exportChunk(db, { afterId: 3, limit: 3 })).nextAfterId, 6); assert.deepStrictEqual(plain(mod.exportChunk(db, { afterId: 6, limit: 3 })), { rows: [], nextAfterId: null });`),
        t("limit 1 walks one row at a time across id gaps", `${RP} db.exec('DELETE FROM orders WHERE id IN (2, 4)'); let c = plain(mod.exportChunk(db, { afterId: 0, limit: 1 })); assert.deepStrictEqual(c, { rows: [{ id: 1, customer: 'ana', amount_cents: 1000, status: 'paid' }], nextAfterId: 1 }); c = plain(mod.exportChunk(db, { afterId: c.nextAfterId, limit: 1 })); assert.equal(c.rows[0].id, 3); const d = plain(mod.exportChunk(db, { afterId: 3, limit: 2 })); assert.deepStrictEqual(d.rows.map((r) => r.id), [5, 6]); assert.equal(d.nextAfterId, 6, 'a full chunk always reports a cursor');`),
        t("a big limit finishes the export; a new high id is picked up", `${RP} const a = plain(mod.exportChunk(db, { afterId: 2, limit: 100 })); assert.deepStrictEqual(a.rows.map((r) => r.id), [3, 4, 5, 6]); assert.equal(a.nextAfterId, null); db.exec("INSERT INTO orders VALUES (100, 'zed', 1, 'paid', 0)"); assert.deepStrictEqual(plain(mod.exportChunk(db, { afterId: 6, limit: 1 })), { rows: [{ id: 100, customer: 'zed', amount_cents: 1, status: 'paid' }], nextAfterId: 100 });`),
      ],
      hints: ['WHERE id > ? ORDER BY id LIMIT ?', 'A short chunk means there is nothing after it.'],
      skills: ['pagination'],
      explanation:
        'Keyset chunks cost the same at row 10 million as at row 10, because the primary key index jumps straight to afterId. An exactly-full last chunk produces one extra empty fetch, a small price for not needing a COUNT(*).',
    }),
    codeEx({
      slug: 'run-export-job',
      title: 'A resumable export job',
      prompt:
        SEED_DOC +
        ' The `export_jobs` table from this lesson exists too.\n\n' +
        "Export `runExportJob(db, { jobId, chunkSize, maxChunks })`: load the job (`Error('not found')` if missing); if it is `done` return immediately. Otherwise process up to `maxChunks` chunks, **each in its own transaction**: when `cursor` is 0 and `output` is empty, first append the header line `id,customer,amount_cents,status\\n`; fetch the next chunk with keyset pagination after `cursor`; append each row as `id,customer,amount_cents,status\\n` (customer encoded as a CSV field with the quoting rule: wrap in quotes, doubling inner quotes, if it contains a comma, quote or newline); set `cursor` to the last id, add to `rows_written`, and set `status` to `'running'`, or `'done'` when the chunk had fewer than `chunkSize` rows. Return `{ status, rowsWritten }`.",
      starter: S('runExportJob(db, { jobId, chunkSize, maxChunks })'),
      solution: code`
        const field = (v) => {
          const s = String(v);
          return /[",\\r\\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        };
        export function runExportJob(db, { jobId, chunkSize, maxChunks }) {
          const load = () => db.prepare('SELECT status, cursor, rows_written, output FROM export_jobs WHERE id = ?').get(jobId);
          let job = load();
          if (!job) throw new Error('not found');
          for (let i = 0; i < maxChunks && job.status !== 'done'; i++) {
            db.exec('BEGIN');
            try {
              let text = job.cursor === 0 && job.output === '' ? 'id,customer,amount_cents,status\\n' : '';
              const rows = db.prepare('SELECT id, customer, amount_cents, status FROM orders WHERE id > ? ORDER BY id LIMIT ?').all(job.cursor, chunkSize);
              for (const r of rows) text += r.id + ',' + field(r.customer) + ',' + r.amount_cents + ',' + r.status + '\\n';
              const cursor = rows.length ? rows[rows.length - 1].id : job.cursor;
              const status = rows.length < chunkSize ? 'done' : 'running';
              db.prepare('UPDATE export_jobs SET status = ?, cursor = ?, rows_written = rows_written + ?, output = output || ? WHERE id = ?').run(status, cursor, rows.length, text, jobId);
              db.exec('COMMIT');
            } catch (err) {
              db.exec('ROLLBACK');
              throw err;
            }
            job = load();
          }
          return { status: job.status, rowsWritten: job.rows_written };
        }
      `,
      tests: [
        t('resumes chunk by chunk', `${EX} assert.equal(typeof mod.runExportJob, 'function', 'export runExportJob'); db.exec("UPDATE orders SET customer = 'Acme, Inc.' WHERE id = 5; INSERT INTO export_jobs(id) VALUES ('j1')"); assert.deepStrictEqual(mod.runExportJob(db, { jobId: 'j1', chunkSize: 2, maxChunks: 1 }), { status: 'running', rowsWritten: 2 }); assert.deepStrictEqual(mod.runExportJob(db, { jobId: 'j1', chunkSize: 2, maxChunks: 1 }), { status: 'running', rowsWritten: 4 }); assert.deepStrictEqual(mod.runExportJob(db, { jobId: 'j1', chunkSize: 2, maxChunks: 5 }), { status: 'done', rowsWritten: 6 }); assert.deepStrictEqual(mod.runExportJob(db, { jobId: 'j1', chunkSize: 2, maxChunks: 5 }), { status: 'done', rowsWritten: 6 }); const job = db.prepare("SELECT output, cursor FROM export_jobs WHERE id = 'j1'").get(); assert.equal(job.cursor, 6); assert.equal(job.output, 'id,customer,amount_cents,status\\n1,ana,1000,paid\\n2,ben,2500,paid\\n3,ana,700,refunded\\n4,cat,4000,paid\\n5,\"Acme, Inc.\",300,paid\\n6,ana,1200,paid\\n');`),
        t('short tables and missing jobs', `${EX} db.exec("INSERT INTO export_jobs(id) VALUES ('j2')"); assert.deepStrictEqual(mod.runExportJob(db, { jobId: 'j2', chunkSize: 10, maxChunks: 1 }), { status: 'done', rowsWritten: 6 }); assert.equal(db.prepare("SELECT output FROM export_jobs WHERE id = 'j2'").get().output.split('\\n').length, 8); assert.throws(() => mod.runExportJob(db, { jobId: 'nope', chunkSize: 1, maxChunks: 1 }), /not found/); ${USABLE}`),
        t("inner quotes are doubled and resuming never repeats the header", `${EX} db.prepare('UPDATE orders SET customer = ? WHERE id = 2').run('say "hi"'); db.exec("DELETE FROM orders WHERE id > 3; INSERT INTO export_jobs(id) VALUES ('j3')"); assert.deepStrictEqual(mod.runExportJob(db, { jobId: 'j3', chunkSize: 1, maxChunks: 2 }), { status: 'running', rowsWritten: 2 }); assert.deepStrictEqual(mod.runExportJob(db, { jobId: 'j3', chunkSize: 1, maxChunks: 1 }), { status: 'running', rowsWritten: 3 }); assert.deepStrictEqual(mod.runExportJob(db, { jobId: 'j3', chunkSize: 1, maxChunks: 2 }), { status: 'done', rowsWritten: 3 }); assert.equal(db.prepare("SELECT output FROM export_jobs WHERE id = 'j3'").get().output, ['id,customer,amount_cents,status', '1,ana,1000,paid', '2,"say ""hi""",2500,paid', '3,ana,700,refunded', ''].join('\\n'));`),
      ],
      hints: ['Reload the job row after each chunk; it is the checkpoint.', 'Each chunk: BEGIN, read chunk, append text, update cursor/rows/status, COMMIT.', 'output = output || ? appends in SQL.'],
      skills: ['reliability', 'pagination'],
      explanation:
        'The job row is a checkpoint: each chunk commits its CSV text and its cursor together, so a worker that dies between chunks resumes exactly at the next row with no duplicates. maxChunks bounds how long one worker turn runs, which keeps a single huge export from monopolizing the worker pool. In production the output goes to object storage, but the cursor discipline is identical.',
    }),
    fnEx({
      slug: 'parse-slow-log',
      title: 'Parse a slow-query log',
      prompt: code`
        Export \`parseSlowLog(lines)\`: each well-formed line looks like
        \`2026-10-01T10:00:00Z duration_ms=812 rows=120000 sql="SELECT * FROM orders"\`
        Return \`[{ at, durationMs, rows, sql }]\` (numbers as numbers) for well-formed lines and skip everything else. The sql is everything between the first \`sql="\` and the final \`"\` of the line.
      `,
      fn: 'parseSlowLog',
      cases: [
        {
          args: [[
            '2026-10-01T10:00:00Z duration_ms=812 rows=120000 sql="SELECT * FROM orders"',
            'garbage line',
            '2026-10-01T10:00:05Z duration_ms=95 rows=1 sql="SELECT * FROM users WHERE email = \'a\\"b\'"',
            '2026-10-01T10:00:09Z duration_ms=abc rows=1 sql="SELECT 1"',
            '',
          ]],
          expect: [
            { at: '2026-10-01T10:00:00Z', durationMs: 812, rows: 120000, sql: 'SELECT * FROM orders' },
            { at: '2026-10-01T10:00:05Z', durationMs: 95, rows: 1, sql: 'SELECT * FROM users WHERE email = \'a\\"b\'' },
          ],
        },
        { args: [[]], expect: [] },
        { args: [['2026-10-02T00:00:00Z duration_ms=5 rows=0 sql=""', '2026-10-02T00:00:04Z duration_ms=3 sql="SELECT 2"', '2026-10-02T00:00:03Z duration_ms=12 rows=40 sql="SELECT "x" FROM t"']], expect: [{ at: '2026-10-02T00:00:00Z', durationMs: 5, rows: 0, sql: '' }, { at: '2026-10-02T00:00:03Z', durationMs: 12, rows: 40, sql: 'SELECT "x" FROM t' }], label: 'an empty sql, a line without rows=, and quotes inside the sql' },
      ],
      starter: S('parseSlowLog(lines)'),
      solution: code`
        const LINE = /^(\\S+) duration_ms=(\\d+) rows=(\\d+) sql="(.*)"$/;
        export function parseSlowLog(lines) {
          const out = [];
          for (const line of lines) {
            const m = LINE.exec(line);
            if (m) out.push({ at: m[1], durationMs: Number(m[2]), rows: Number(m[3]), sql: m[4] });
          }
          return out;
        }
      `,
      hints: ['One anchored regex with four capture groups.', 'A greedy (.*) before the final quote takes everything up to the last quote.'],
      skills: ['regex-basics', 'observability'],
      explanation:
        'Logs are untrusted, messy input: skip lines that do not match instead of crashing the report. The greedy capture handles quotes inside the SQL because the pattern is anchored to the line\'s final quote.',
    }),
    fnEx({
      slug: 'sql-fingerprint',
      title: 'Fingerprint a query',
      prompt: code`
        Export \`fingerprint(sql)\` so that queries differing only in literals group together:
        1. replace single-quoted string literals (\`'...'\`, where \`''\` inside is an escaped quote) with \`?\`;
        2. replace standalone numbers (\`\\b\\d+(\\.\\d+)?\\b\`) with \`?\`;
        3. collapse \`IN (?, ?, ...)\` lists to \`IN (?)\`;
        4. collapse whitespace runs to one space, trim, and lowercase.
      `,
      fn: 'fingerprint',
      cases: [
        { args: ['SELECT * FROM orders WHERE id = 42'], expect: 'select * from orders where id = ?' },
        { args: ["SELECT *  FROM users\n WHERE email = 'ana@x.io' AND age > 30"], expect: 'select * from users where email = ? and age > ?' },
        { args: ["SELECT * FROM t WHERE name = 'O''Brien'"], expect: 'select * from t where name = ?' },
        { args: ['SELECT * FROM t WHERE id IN (1, 2, 3)'], expect: 'select * from t where id in (?)' },
        { args: ['SELECT * FROM t2 WHERE price > 9.99'], expect: 'select * from t2 where price > ?' },
      ],
      starter: S('fingerprint(sql)'),
      solution: code`
        export function fingerprint(sql) {
          return sql
            .replace(/'(?:[^']|'')*'/g, '?')
            .replace(/\\b\\d+(?:\\.\\d+)?\\b/g, '?')
            .replace(/\\bIN\\s*\\(\\s*\\?(?:\\s*,\\s*\\?)*\\s*\\)/gi, 'IN (?)')
            .replace(/\\s+/g, ' ')
            .trim()
            .toLowerCase();
        }
      `,
      hints: ["Strings first: /'(?:[^']|'')*'/g.", 'Then numbers with word boundaries (t2 keeps its 2 because it is not standalone).', 'Then IN lists, then whitespace and case.'],
      skills: ['regex-basics', 'observability'],
      explanation:
        'Without fingerprints, a slow-query report lists ten thousand "different" queries that are the same shape with different ids. Replacing strings before numbers keeps digits inside strings from being touched twice, and the word boundary protects identifiers like t2.',
    }),
    fnEx({
      slug: 'slow-query-report',
      title: 'Rank query shapes by total time',
      prompt: code`
        Export \`slowQueryReport(entries, thresholdMs)\`: \`entries\` is \`[{ fingerprint, durationMs }]\`. Using only entries with \`durationMs >= thresholdMs\`, group by fingerprint and return \`[{ fingerprint, count, p95, maxMs, totalMs }]\` sorted by \`totalMs\` descending (ties by fingerprint ascending). \`p95\` is the nearest-rank percentile (restated from System Design Fundamentals): sort durations ascending and take index \`Math.ceil(0.95 * n) - 1\`.
      `,
      fn: 'slowQueryReport',
      cases: [
        {
          args: [[
            { fingerprint: 'a', durationMs: 120 },
            { fingerprint: 'b', durationMs: 900 },
            { fingerprint: 'a', durationMs: 300 },
            { fingerprint: 'a', durationMs: 250 },
            { fingerprint: 'a', durationMs: 280 },
            { fingerprint: 'c', durationMs: 50 },
          ], 100],
          expect: [
            { fingerprint: 'a', count: 4, p95: 300, maxMs: 300, totalMs: 950 },
            { fingerprint: 'b', count: 1, p95: 900, maxMs: 900, totalMs: 900 },
          ],
        },
        { args: [[{ fingerprint: 'x', durationMs: 100 }, { fingerprint: 'w', durationMs: 100 }], 100], expect: [{ fingerprint: 'w', count: 1, p95: 100, maxMs: 100, totalMs: 100 }, { fingerprint: 'x', count: 1, p95: 100, maxMs: 100, totalMs: 100 }] },
        { args: [[{ fingerprint: 'x', durationMs: 5 }], 100], expect: [] },
      ],
      starter: S('slowQueryReport(entries, thresholdMs)'),
      solution: code`
        export function slowQueryReport(entries, thresholdMs) {
          const groups = new Map();
          for (const e of entries) {
            if (e.durationMs < thresholdMs) continue;
            if (!groups.has(e.fingerprint)) groups.set(e.fingerprint, []);
            groups.get(e.fingerprint).push(e.durationMs);
          }
          const out = [];
          for (const [fingerprint, ds] of groups) {
            ds.sort((a, b) => a - b);
            out.push({
              fingerprint,
              count: ds.length,
              p95: ds[Math.ceil(0.95 * ds.length) - 1],
              maxMs: ds[ds.length - 1],
              totalMs: ds.reduce((s, d) => s + d, 0),
            });
          }
          return out.sort((a, b) => b.totalMs - a.totalMs || (a.fingerprint < b.fingerprint ? -1 : 1));
        }
      `,
      hints: ['Group durations per fingerprint in a Map.', 'Sort each group ascending before computing p95 and max.'],
      skills: ['observability', 'data-transformation'],
      explanation:
        'Total time is what the database actually spends: a 300 ms query run a million times costs more than one 9-second report. The single 900 ms outlier ranks below the frequent shape here for the same reason. p95 per shape tells you whether it is consistently slow or occasionally unlucky.',
    }),
    codeEx({
      slug: 'query-plan',
      title: 'Read the query plan',
      prompt:
        SEED_DOC +
        '\n\nExport `queryPlan(db, sql, params = [])`: run `EXPLAIN QUERY PLAN` for the statement with those parameters and return the array of `detail` strings in order. The tests check that a filter on `customer` scans the table until an index exists, and then searches it.',
      starter: S('queryPlan(db, sql, params = [])'),
      solution: code`
        export function queryPlan(db, sql, params = []) {
          return db.prepare('EXPLAIN QUERY PLAN ' + sql).all(...params).map((r) => r.detail);
        }
      `,
      tests: [
        t('scan before, index search after', `${RP} assert.equal(typeof mod.queryPlan, 'function', 'export queryPlan'); const q = 'SELECT SUM(amount_cents) FROM orders WHERE customer = ?'; const before = mod.queryPlan(db, q, ['ana']); assert.ok(Array.isArray(before) && before.length > 0, 'returns detail strings'); assert.match(before.join(' | '), /SCAN orders/); db.exec('CREATE INDEX orders_customer ON orders(customer)'); const after = mod.queryPlan(db, q, ['ana']); assert.match(after.join(' | '), /SEARCH orders USING INDEX orders_customer/); assert.match(mod.queryPlan(db, 'SELECT * FROM orders WHERE created_at >= ?', [5]).join(' | '), /orders_created/);`),
        t("returns every detail string in order, with params defaulting to none", `${RP} assert.deepStrictEqual(mod.queryPlan(db, 'SELECT * FROM orders'), ['SCAN orders']); const q = 'SELECT id FROM orders WHERE created_at >= ? ORDER BY customer'; const p = mod.queryPlan(db, q, [0]); assert.deepStrictEqual(p, db.prepare('EXPLAIN QUERY PLAN ' + q).all(0).map((r) => r.detail)); assert.equal(p.length, 2, 'the index search and the sort step');`),
        t("a join has one line per table", `${RP} const d = mod.queryPlan(db, 'SELECT o.id FROM orders o JOIN daily_sales s ON s.day = o.created_at / 86400000 WHERE o.customer = ?', ['ana']); assert.deepStrictEqual(d, ['SCAN o', 'SEARCH s USING INTEGER PRIMARY KEY (rowid=?)']); assert.deepStrictEqual(mod.queryPlan(db, 'SELECT * FROM orders WHERE id = ?', [3]), ['SEARCH orders USING INTEGER PRIMARY KEY (rowid=?)']);`),
      ],
      hints: ["db.prepare('EXPLAIN QUERY PLAN ' + sql).all(...params)", 'Each row has a detail column.'],
      skills: ['observability', 'scalability'],
      explanation:
        'SCAN means every row is read; SEARCH ... USING INDEX means the database jumps to matching rows. Pairing a slow-query report with plans turns "the dashboard is slow" into "this fingerprint scans orders; add an index on customer". Advanced SQL\'s caveat still applies: every index slows writes, so add the ones the report proves you need.',
    }),
    codeEx({
      slug: 'reporting-challenge',
      title: 'Challenge: the reporting service',
      difficulty: 3,
      prompt:
        'Export `createReportingService(db, { now, chunkSize })` for an empty `node:sqlite` database (`now()` is a clock). Every mutation runs in one transaction and rolls back on error.\n\n' +
        '- `init()`: create `orders` (with its index), `daily_sales` and `report_meta` from lesson 1 and `export_jobs` from lesson 2, exactly as documented.\n' +
        '- `recordOrder({ id, customer, amount })`: insert a paid order at `now()` and upsert its day in `daily_sales`.\n' +
        "- `refund(id)`: as in `refundOrder` (`true`, `false` if already refunded, `'not found'`).\n" +
        '- `revenue(fromDay, toDay)`: `[{ day, orders, revenue }]` from `daily_sales` for the inclusive range, ordered by day.\n' +
        '- `verify()`: the day numbers (ascending) where `daily_sales` revenue disagrees with paid orders (missing = 0).\n' +
        "- `startExport(jobId)`: insert a queued job. `work(jobId, maxChunks)`: run it exactly as in `runExportJob` with the service's `chunkSize` (header `id,customer,amount_cents,status`, customer CSV-quoted when needed), returning `{ status, rowsWritten }`. `download(jobId)`: the CSV if the job is done, else `null` (`'not found'` for unknown jobs).",
      starter: S('createReportingService(db, { now, chunkSize })'),
      solution: code`
        const DAY = 86400000;
        const field = (v) => {
          const s = String(v);
          return /[",\\r\\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        };
        export function createReportingService(db, { now, chunkSize }) {
          const tx = (fn) => {
            db.exec('BEGIN');
            try {
              const result = fn();
              db.exec('COMMIT');
              return result;
            } catch (err) {
              db.exec('ROLLBACK');
              throw err;
            }
          };
          const job = (id) => {
            const j = db.prepare('SELECT status, cursor, rows_written, output FROM export_jobs WHERE id = ?').get(id);
            if (!j) throw new Error('not found');
            return j;
          };
          return {
            init() {
              db.exec(
                "CREATE TABLE orders(id INTEGER PRIMARY KEY, customer TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK(amount_cents >= 0), status TEXT NOT NULL DEFAULT 'paid' CHECK(status IN ('paid','refunded')), created_at INTEGER NOT NULL); " +
                  'CREATE INDEX orders_created ON orders(created_at); ' +
                  'CREATE TABLE daily_sales(day INTEGER PRIMARY KEY, orders INTEGER NOT NULL, revenue_cents INTEGER NOT NULL); ' +
                  'CREATE TABLE report_meta(key TEXT PRIMARY KEY, value INTEGER NOT NULL); ' +
                  "CREATE TABLE export_jobs(id TEXT PRIMARY KEY, status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','done')), cursor INTEGER NOT NULL DEFAULT 0, rows_written INTEGER NOT NULL DEFAULT 0, output TEXT NOT NULL DEFAULT '');",
              );
            },
            recordOrder({ id, customer, amount }) {
              tx(() => {
                const at = now();
                db.prepare('INSERT INTO orders(id, customer, amount_cents, created_at) VALUES (?, ?, ?, ?)').run(id, customer, amount, at);
                db.prepare(
                  'INSERT INTO daily_sales(day, orders, revenue_cents) VALUES (?, 1, ?) ON CONFLICT(day) DO UPDATE SET orders = orders + 1, revenue_cents = revenue_cents + excluded.revenue_cents',
                ).run(Math.floor(at / DAY), amount);
              });
            },
            refund(id) {
              return tx(() => {
                const o = db.prepare('SELECT amount_cents, created_at FROM orders WHERE id = ?').get(id);
                if (!o) throw new Error('not found');
                if (db.prepare("UPDATE orders SET status = 'refunded' WHERE id = ? AND status = 'paid'").run(id).changes === 0) return false;
                db.prepare('UPDATE daily_sales SET orders = orders - 1, revenue_cents = revenue_cents - ? WHERE day = ?').run(o.amount_cents, Math.floor(o.created_at / DAY));
                return true;
              });
            },
            revenue(fromDay, toDay) {
              return db
                .prepare('SELECT day, orders, revenue_cents FROM daily_sales WHERE day >= ? AND day <= ? ORDER BY day')
                .all(fromDay, toDay)
                .map((r) => ({ day: r.day, orders: r.orders, revenue: r.revenue_cents }));
            },
            verify() {
              const actual = new Map(
                db.prepare("SELECT created_at / 86400000 AS day, SUM(amount_cents) AS rev FROM orders WHERE status = 'paid' GROUP BY day").all().map((r) => [r.day, r.rev]),
              );
              const summary = new Map(db.prepare('SELECT day, revenue_cents FROM daily_sales').all().map((r) => [r.day, r.revenue_cents]));
              return [...new Set([...actual.keys(), ...summary.keys()])].filter((d) => (actual.get(d) ?? 0) !== (summary.get(d) ?? 0)).sort((a, b) => a - b);
            },
            startExport(jobId) {
              db.prepare('INSERT INTO export_jobs(id) VALUES (?)').run(jobId);
            },
            work(jobId, maxChunks) {
              let j = job(jobId);
              for (let i = 0; i < maxChunks && j.status !== 'done'; i++) {
                tx(() => {
                  let text = j.cursor === 0 && j.output === '' ? 'id,customer,amount_cents,status\\n' : '';
                  const rows = db.prepare('SELECT id, customer, amount_cents, status FROM orders WHERE id > ? ORDER BY id LIMIT ?').all(j.cursor, chunkSize);
                  for (const r of rows) text += r.id + ',' + field(r.customer) + ',' + r.amount_cents + ',' + r.status + '\\n';
                  const cursor = rows.length ? rows[rows.length - 1].id : j.cursor;
                  db.prepare('UPDATE export_jobs SET status = ?, cursor = ?, rows_written = rows_written + ?, output = output || ? WHERE id = ?').run(
                    rows.length < chunkSize ? 'done' : 'running',
                    cursor,
                    rows.length,
                    text,
                    jobId,
                  );
                });
                j = job(jobId);
              }
              return { status: j.status, rowsWritten: j.rows_written };
            },
            download(jobId) {
              const j = job(jobId);
              return j.status === 'done' ? j.output : null;
            },
          };
        }
      `,
      tests: [
        t('summary stays exact through refunds', `${DB} assert.equal(typeof mod.createReportingService, 'function', 'export createReportingService'); let clock = 10 * ${D}; const r = mod.createReportingService(db, { now: () => clock, chunkSize: 2 }); r.init(); r.recordOrder({ id: 1, customer: 'ana', amount: 1000 }); r.recordOrder({ id: 2, customer: 'ben', amount: 500 }); clock = 11 * ${D} + 5; r.recordOrder({ id: 3, customer: 'cat', amount: 700 }); assert.deepStrictEqual(plain(r.revenue(0, 99)), [{ day: 10, orders: 2, revenue: 1500 }, { day: 11, orders: 1, revenue: 700 }]); assert.equal(r.refund(1), true); assert.equal(r.refund(1), false); assert.throws(() => r.refund(9), /not found/); assert.deepStrictEqual(plain(r.revenue(10, 10)), [{ day: 10, orders: 1, revenue: 500 }]); assert.deepStrictEqual(r.verify(), []); assert.throws(() => r.recordOrder({ id: 3, customer: 'dup', amount: 1 }), /UNIQUE|PRIMARY/); ${USABLE} assert.deepStrictEqual(r.verify(), []); db.exec('UPDATE daily_sales SET revenue_cents = 1 WHERE day = 11'); assert.deepStrictEqual(r.verify(), [11]);`),
        t('chunked, resumable export', `${DB} let clock = 0; const r = mod.createReportingService(db, { now: () => clock, chunkSize: 2 }); r.init(); for (const [id, c] of [[1, 'ana'], [2, 'Acme, "the" Co'], [3, 'ben']]) r.recordOrder({ id, customer: c, amount: id * 100 }); r.refund(3); r.startExport('e1'); assert.equal(r.download('e1'), null); assert.deepStrictEqual(r.work('e1', 1), { status: 'running', rowsWritten: 2 }); assert.equal(r.download('e1'), null); assert.deepStrictEqual(r.work('e1', 10), { status: 'done', rowsWritten: 3 }); assert.equal(r.download('e1'), 'id,customer,amount_cents,status\\n1,ana,100,paid\\n2,\"Acme, \"\"the\"\" Co\",200,paid\\n3,ben,300,refunded\\n'); assert.throws(() => r.download('zz'), /not found/); assert.throws(() => r.work('zz', 1), /not found/);`),
        t("revenue ranges, a refund on an earlier day, and verify after drift", `${DB} let clock = 432000000; const r = mod.createReportingService(db, { now: () => clock, chunkSize: 10 }); r.init(); r.recordOrder({ id: 1, customer: 'a', amount: 100 }); clock = 518400000; r.recordOrder({ id: 2, customer: 'b', amount: 200 }); r.recordOrder({ id: 3, customer: 'c', amount: 300 }); clock = 604800000; assert.equal(r.refund(1), true); assert.deepStrictEqual(plain(r.revenue(5, 6)), [{ day: 5, orders: 0, revenue: 0 }, { day: 6, orders: 2, revenue: 500 }]); assert.deepStrictEqual(plain(r.revenue(6, 6)), [{ day: 6, orders: 2, revenue: 500 }]); assert.deepStrictEqual(r.verify(), []); db.exec("UPDATE orders SET status = 'refunded' WHERE id = 3; INSERT INTO daily_sales VALUES (2, 1, 1)"); assert.deepStrictEqual(r.verify(), [2, 6]); r.startExport('x'); assert.deepStrictEqual(r.work('x', 1), { status: 'done', rowsWritten: 3 }); assert.equal(r.download('x').split('\\n').length, 5);`),
      ],
      hints: [
        'A tx(fn) helper again; recordOrder and refund are the lesson 1 exercises inside it.',
        'verify() is summaryDrift returning only the day numbers.',
        'work() is runExportJob with chunkSize from the constructor.',
      ],
      skills: ['system-design', 'sql-aggregation'],
      explanation:
        'The service keeps the dashboard fast (summary reads), correct (writes and refunds adjust the summary atomically, verify() catches drift) and the database calm (exports run as chunked, resumable jobs instead of giant requests). These are the three moves almost every growing admin panel needs.',
    }),
    codeEx({
      slug: 'repair-day',
      title: 'Repair one day of the summary',
      reviewOf: ref(M, 'exports-slow-queries', 'reporting-challenge'),
      prompt:
        SEED_DOC +
        "\n\nThe nightly drift check flagged a day, and rebuilding the whole table would lock it for minutes. Export `repairDay(db, day)`: in one transaction, recompute that day's `daily_sales` row from **paid** orders in `[day * 86400000, (day + 1) * 86400000)`. Upsert the correct values, or delete the row if the day has no paid orders. Return `{ before, after }` where each is `{ orders, revenue }` or `null` when there is no row.",
      starter: S('repairDay(db, day)'),
      solution: code`
        export function repairDay(db, day) {
          const D = 86400000;
          db.exec('BEGIN');
          try {
            const row = db.prepare('SELECT orders, revenue_cents FROM daily_sales WHERE day = ?').get(day);
            const before = row ? { orders: row.orders, revenue: row.revenue_cents } : null;
            const a = db
              .prepare("SELECT COUNT(*) AS n, COALESCE(SUM(amount_cents), 0) AS rev FROM orders WHERE status = 'paid' AND created_at >= ? AND created_at < ?")
              .get(day * D, (day + 1) * D);
            let after = null;
            if (a.n === 0) db.prepare('DELETE FROM daily_sales WHERE day = ?').run(day);
            else {
              db.prepare(
                'INSERT INTO daily_sales(day, orders, revenue_cents) VALUES (?, ?, ?) ON CONFLICT(day) DO UPDATE SET orders = excluded.orders, revenue_cents = excluded.revenue_cents',
              ).run(day, a.n, a.rev);
              after = { orders: a.n, revenue: a.rev };
            }
            db.exec('COMMIT');
            return { before, after };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('fixes, creates and removes rows', `${RP} ${SUMMARY} assert.equal(typeof mod.repairDay, 'function', 'export repairDay'); db.exec('INSERT INTO daily_sales VALUES (10, 3, 4200), (11, 2, 4300), (13, 1, 99)'); assert.deepStrictEqual(mod.repairDay(db, 10), { before: { orders: 3, revenue: 4200 }, after: { orders: 2, revenue: 3500 } }); assert.deepStrictEqual(mod.repairDay(db, 12), { before: null, after: { orders: 1, revenue: 1200 } }); assert.deepStrictEqual(mod.repairDay(db, 13), { before: { orders: 1, revenue: 99 }, after: null }); assert.deepStrictEqual(mod.repairDay(db, 50), { before: null, after: null }); assert.deepStrictEqual(summary(), [{ day: 10, orders: 2, revenue_cents: 3500 }, { day: 11, orders: 2, revenue_cents: 4300 }, { day: 12, orders: 1, revenue_cents: 1200 }]); ${USABLE}`),
        t("refunded orders are left out and other days are untouched", `${RP} ${SUMMARY} db.exec('INSERT INTO daily_sales VALUES (10, 3, 4200), (11, 7, 7)'); db.exec("UPDATE orders SET status = 'refunded' WHERE id = 2"); assert.deepStrictEqual(mod.repairDay(db, 10), { before: { orders: 3, revenue: 4200 }, after: { orders: 1, revenue: 1000 } }); assert.deepStrictEqual(summary(), [{ day: 10, orders: 1, revenue_cents: 1000 }, { day: 11, orders: 7, revenue_cents: 7 }]);`),
        t("a day runs from its first millisecond up to the next day", `${RP} db.exec("INSERT INTO orders VALUES (7, 'x', 1, 'paid', 950399999), (8, 'y', 2, 'paid', 1036800000)"); assert.deepStrictEqual(mod.repairDay(db, 10), { before: null, after: { orders: 3, revenue: 3501 } }); assert.deepStrictEqual(mod.repairDay(db, 11), { before: null, after: { orders: 2, revenue: 4300 } });`),
      ],
      hints: ['Read the current row, aggregate the day\'s paid orders, then upsert or delete.', 'COUNT(*) = 0 means the row should not exist.'],
      skills: ['consistency', 'sql-aggregation'],
      explanation:
        'Targeted repair is the scalable version of the rebuild: one indexed day range instead of the whole history, in a short transaction that never blocks the dashboard. Returning before and after gives the on-call engineer an audit line for the incident ticket.',
    }),
    writtenEx({
      slug: 'review-dashboard-pr',
      title: 'Design review: admin dashboard PR',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'scalability'],
      prompt: code`
        The store does 1.5 million orders a day. A PR adds the new admin dashboard and export:

        \`\`\`js
        app.get('/admin/dashboard', async (req, res) => {
          const rows = await db.all(
            \`SELECT date(created_at / 1000, 'unixepoch', 'localtime') AS day, COUNT(*) AS n, SUM(amount_cents) AS revenue
             FROM orders WHERE created_at > ? GROUP BY day\`, Date.now() - 365 * 86400000);
          res.json(rows);                                   // auto-refreshes every 15 s for ~150 admins
        });

        app.get('/admin/export.csv', async (req, res) => {
          let csv = 'id,customer,amount\\n';
          for (let offset = 0; ; offset += 1000) {
            const page = await db.all('SELECT * FROM orders ORDER BY id LIMIT 1000 OFFSET ?', offset);
            if (!page.length) break;
            csv += page.map((o) => [o.id, o.customer, o.amount_cents].join(',')).join('\\n') + '\\n';
          }
          res.type('text/csv').send(csv);
        });
        \`\`\`

        Both run against the primary database that serves checkout. Write a review: defects with concrete failure scenarios, and the design you would accept.
      `,
      starter: 'Defects:\n\nAccepted design:\n\nHow I would verify it:\n',
      solution: code`
        Defects:
        1. Year-long aggregate on every load: about 550 million rows summed, every 15 seconds, for 150 admins (10 loads per second) on the checkout primary. Checkout latency will spike. Use a daily_sales summary (maintained in the order transaction or by an incremental watermark job) plus a rebuild path and a drift check; compute only today live; serve from a replica.
        2. date(..., 'localtime') buckets by the database server's time zone, so totals shift when the server moves or DST changes, and they disagree with finance. Bucket in UTC (or an explicit business zone) and convert in the UI.
        3. Refunds and other updates are ignored by any cached or summarized version unless handled; the summary must be adjusted on refund for the order's original day.
        4. Export inside the request: millions of rows take minutes, so the load balancer times out, a deploy kills it, and the whole CSV is built in memory. Make it a job: POST /exports returns 202, a worker processes chunks with a saved cursor, the client polls or gets a link.
        5. OFFSET pagination: cost grows with depth (quadratic over the export) and rows shift if orders are inserted or deleted during the export (duplicates or gaps). Use keyset pagination WHERE id > ? ORDER BY id LIMIT ?.
        6. Naive CSV: a customer named "Acme, Inc." breaks columns, and "=HYPERLINK(...)" executes in Excel. Quote fields with commas, quotes or newlines, double inner quotes, and prefix strings starting with = + - @.
        7. SELECT * pulls every column (including ones admins should not export) and no authorization check is visible on admin routes.
        Accepted design: dashboard reads daily_sales for closed days and a small indexed live query for today, from a read replica, cached for 15 s; summary maintained transactionally (refunds included) with nightly drift detection and per-day repair; exports as chunked keyset jobs writing to object storage with proper CSV encoding and column allowlists; slow-query log grouped by fingerprint with EXPLAIN plans for the top shapes.
        Verify: load-test the dashboard against the primary before and after; compare summary vs raw for 30 days; export a table with inserts happening concurrently and check no duplicates; CSV round-trips through a spreadsheet with hostile names.
      `,
      rubric: rubric([
        ['aggregate-cost', 'Quantifies the repeated year-long scan on the checkout primary and replaces it with a summary table (plus live today) or replica.'],
        ['summary-correctness', 'Covers keeping the summary correct: transactional or watermark refresh, refunds on the original day, drift check and repair.'],
        ['time-buckets', "Flags 'localtime' bucketing and requires UTC or an explicit business zone."],
        ['export-job', 'Moves the export into a chunked background job with a saved cursor, avoiding request timeouts and memory blow-up.'],
        ['keyset-csv', 'Replaces OFFSET with keyset pagination and fixes CSV quoting and formula injection.'],
        ['verification', 'Proposes concrete checks: load tests, summary-vs-raw comparison, concurrent-insert export test, hostile CSV values.'],
      ]),
      hints: ['Multiply: rows per year x loads per second.', 'What happens to OFFSET 2,000,000 when a row is deleted mid-export?'],
      explanation:
        'Admin features are where OLTP databases quietly get hurt: they look internal and low-traffic, but auto-refreshing aggregates and giant exports are some of the heaviest queries in the system. Each defect maps to an exercise in this module.',
    }),
  ],
);

export default module_(M, 'Case study: admin dashboard and reporting', [summaries, exportsLesson]);
