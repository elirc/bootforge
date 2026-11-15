import { lesson, module_, codeEx, fnEx, quiz, fillEx, spotEx, stepsEx, parsonsEx, code } from '../_lib.mjs';
import { typedFlashcard } from '../_formats.mjs';
import { ref, has, S, SA, L, pgt } from './_local.mjs';

const M = 'pg-queries';

const ORDERS = "CREATE TABLE orders (id int PRIMARY KEY, customer text NOT NULL, status text NOT NULL, total_cents int NOT NULL, created_at timestamptz NOT NULL);"
  + " INSERT INTO orders VALUES"
  + " (1, 'ana', 'paid', 1200, '2026-03-01T09:00Z'), (2, 'bo', 'paid', 500, '2026-03-01T12:00Z'),"
  + " (3, 'ana', 'refunded', 300, '2026-03-02T08:00Z'), (4, 'cy', 'pending', 900, '2026-03-02T10:00Z'),"
  + " (5, 'bo', 'paid', 700, '2026-03-04T15:00Z'), (6, 'ana', 'paid', 50, '2026-03-04T16:30Z');";

// ---------------------------------------------------------------- Lesson 1: DISTINCT ON and FILTER
const reports = lesson('distinct-on-filter', 'DISTINCT ON and Aggregate FILTER', `
## Two Postgres features that replace pages of SQL

### Latest row per group: DISTINCT ON

"Each customer's most recent order" is a classic top-1-per-group query. Postgres has a direct way to say it:

~~~sql
SELECT DISTINCT ON (customer) customer, id, created_at
FROM orders
ORDER BY customer, created_at DESC, id DESC;
~~~

Line by line: \`DISTINCT ON (customer)\` keeps the **first** row of each customer group, and the \`ORDER BY\` decides which row is first: it must start with the \`DISTINCT ON\` columns, then the sort that picks the winner (newest first), then a tie-breaker so the result is deterministic. Window functions (\`row_number() OVER (PARTITION BY customer ORDER BY created_at DESC)\`) do the same, portably.

### Conditional counts: FILTER

~~~sql
SELECT count(*) FILTER (WHERE status = 'paid')     AS paid,
       count(*) FILTER (WHERE status = 'refunded') AS refunded,
       coalesce(sum(total_cents) FILTER (WHERE status = 'paid'), 0) AS paid_cents
FROM orders;
~~~

\`FILTER (WHERE ...)\` restricts which rows one aggregate sees, replacing \`sum(CASE WHEN ... THEN 1 ELSE 0 END)\`. An aggregate over no rows is \`NULL\` (except \`count\`, which is 0), so wrap sums in \`coalesce\`.

### Common mistakes

- \`DISTINCT ON\` without the matching \`ORDER BY\`: Postgres keeps an arbitrary row per group.
- No tie-breaker, so two orders at the same second flip between runs.
- Forgetting that \`count(*)\` is a \`bigint\` and \`sum\` of nothing is \`NULL\`.
`, [
  quiz({
    slug: 'quiz-distinct-on-order',
    prompt: 'Which `ORDER BY` makes `SELECT DISTINCT ON (customer) ...` return each customer\'s **newest** order deterministically?',
    options: ['`ORDER BY customer, created_at DESC, id DESC`', '`ORDER BY created_at DESC, customer, id DESC`', '`ORDER BY customer DESC, id`', '`ORDER BY created_at DESC`'],
    answer: 0,
    hints: ['The ORDER BY must start with the DISTINCT ON expressions.'],
    explanation: 'Postgres requires the ORDER BY to begin with the DISTINCT ON columns; the next key (`created_at DESC`) picks the newest row, and `id DESC` breaks ties. The second option is rejected because it does not start with `customer`.',
    skills: ['sql-aggregation'],
  }),
  codeEx({
    slug: 'latest-per-customer',
    title: 'Each customer\'s latest order',
    prompt: [
      'The table is `orders (id, customer, status, total_cents, created_at timestamptz)`.',
      '',
      'Export `async function latestPerCustomer(db)`: one row per customer, `{ customer, id }` of their most recent order (ties broken by the higher id), ordered by customer. Use `DISTINCT ON`.',
    ].join('\n'),
    starter: SA('latestPerCustomer(db)'),
    solution: L(
      'export async function latestPerCustomer(db) {',
      '  const { rows } = await db.query(',
      "    'SELECT DISTINCT ON (customer) customer, id FROM orders ORDER BY customer, created_at DESC, id DESC',",
      '  );',
      '  return rows;',
      '}',
    ),
    tests: [
      pgt('the newest order per customer', ORDERS, has('latestPerCustomer') + "assert.deepStrictEqual(await mod.latestPerCustomer(db), [{ customer: 'ana', id: 6 }, { customer: 'bo', id: 5 }, { customer: 'cy', id: 4 }]);"),
      pgt('ties at the same instant go to the higher id', ORDERS + " INSERT INTO orders VALUES (7, 'cy', 'paid', 10, '2026-03-05T00:00Z'), (8, 'cy', 'paid', 20, '2026-03-05T00:00Z');", "assert.deepStrictEqual((await mod.latestPerCustomer(db)).find((r) => r.customer === 'cy'), { customer: 'cy', id: 8 });"),
      pgt('newest by time, not by id', ORDERS + " INSERT INTO orders VALUES (9, 'dee', 'paid', 10, '2026-03-10T00:00Z'), (10, 'dee', 'paid', 20, '2026-03-09T00:00Z');", "assert.deepStrictEqual((await mod.latestPerCustomer(db)).find((r) => r.customer === 'dee'), { customer: 'dee', id: 9 }, 'an imported older order can have a higher id');"),
      pgt('a customer with one order', "CREATE TABLE orders (id int PRIMARY KEY, customer text NOT NULL, status text NOT NULL, total_cents int NOT NULL, created_at timestamptz NOT NULL); INSERT INTO orders VALUES (1, 'zed', 'paid', 5, '2026-01-01T00:00Z');", "assert.deepStrictEqual(await mod.latestPerCustomer(db), [{ customer: 'zed', id: 1 }]);"),
    ],
    hints: ['The ORDER BY must start with the DISTINCT ON column, then pick the newest, then break ties.', '`SELECT DISTINCT ON (customer) customer, id FROM orders ORDER BY customer, created_at DESC, id DESC`.'],
    explanation: 'DISTINCT ON keeps the first row of each group under the ORDER BY, so the sort is the whole specification: group key first, then newest first, then a tie-breaker. Without `id DESC`, two orders with the same timestamp could swap between runs, which shows up as flaky tests and flickering UIs.',
    skills: ['sql-aggregation'],
  }),
  codeEx({
    slug: 'status-summary',
    title: 'One-row status summary with FILTER',
    prompt: [
      'Export `async function statusSummary(db, since)`: for orders with `created_at >= since` (an ISO string parameter), return one object `{ paid, refunded, pending, paidCents }`, where the first three are counts per status and `paidCents` is the sum of `total_cents` of paid orders (0 when there are none). All four must be plain numbers. One query.',
    ].join('\n'),
    starter: SA('statusSummary(db, since)'),
    solution: L(
      'export async function statusSummary(db, since) {',
      '  const { rows } = await db.query(',
      '    `SELECT count(*) FILTER (WHERE status = \'paid\')::int AS paid,',
      '            count(*) FILTER (WHERE status = \'refunded\')::int AS refunded,',
      '            count(*) FILTER (WHERE status = \'pending\')::int AS pending,',
      '            coalesce(sum(total_cents) FILTER (WHERE status = \'paid\'), 0)::int AS "paidCents"',
      '     FROM orders WHERE created_at >= $1`,',
      '    [since],',
      '  );',
      '  return rows[0];',
      '}',
    ),
    tests: [
      pgt('counts and sums per status', ORDERS, has('statusSummary') + "assert.deepStrictEqual(await mod.statusSummary(db, '2026-03-01T00:00Z'), { paid: 4, refunded: 1, pending: 1, paidCents: 2450 });"),
      pgt('the since filter applies to every column', ORDERS, "assert.deepStrictEqual(await mod.statusSummary(db, '2026-03-02T09:00Z'), { paid: 2, refunded: 0, pending: 1, paidCents: 750 });"),
      pgt('no orders gives zeros, not null', ORDERS, "assert.deepStrictEqual(await mod.statusSummary(db, '2027-01-01T00:00Z'), { paid: 0, refunded: 0, pending: 0, paidCents: 0 });"),
      pgt('one query', ORDERS, "let n = 0;\nconst spy = { query: (text, params) => { n++; return db.query(text, params); } };\nawait mod.statusSummary(spy, '2026-03-01T00:00Z');\nassert.equal(n, 1);"),
    ],
    hints: ['`count(*) FILTER (WHERE status = \'paid\')` per column; cast with `::int`.', '`sum` over no rows is NULL: `coalesce(..., 0)`. Quote the alias `"paidCents"` to keep its capital C.'],
    explanation: 'FILTER gives each aggregate its own condition inside one scan of the table, which is clearer than `CASE` inside `sum` and much cheaper than four queries. Postgres folds unquoted identifiers to lower case, so the camelCase alias needs double quotes; and `coalesce` plus `::int` make the empty case a clean 0 instead of `null` or a bigint.',
    skills: ['sql-aggregation'],
    reviewOf: ref(M, 'time-series', 'daily-revenue'),
  }),
  fillEx({
    slug: 'fill-filter',
    prompt: 'Complete the conditional aggregate.',
    template: "SELECT count(*) ___ (WHERE status = 'paid') AS paid,\n       ___(sum(total_cents) FILTER (WHERE status = 'paid'), 0) AS paid_cents\nFROM orders;",
    blanks: [['FILTER', 'filter'], ['coalesce', 'COALESCE']],
    hints: ['One clause restricts an aggregate; one function replaces NULL.'],
    explanation: '`FILTER (WHERE ...)` limits the rows an aggregate sees, and `coalesce(x, 0)` turns the NULL sum of no rows into 0.',
    skills: ['sql-aggregation'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2: time series
const series = lesson('time-series', 'Daily Reports with generate_series', `
## Days with no data still need a row

A "signups per day" chart built from \`GROUP BY day\` skips days with zero signups, so the chart draws a straight line over the gap. Postgres can generate the full list of days and **left join** the data onto it:

~~~sql
SELECT to_char(d, 'YYYY-MM-DD') AS day, count(u.id)::int AS signups
FROM generate_series($1::date, $2::date, interval '1 day') AS d
LEFT JOIN users u ON u.created_at >= d AND u.created_at < d + interval '1 day'
GROUP BY d
ORDER BY d;
~~~

Line by line: \`generate_series\` produces one timestamp per day between the two dates (inclusive). The join condition is a **half-open range** (\`>= d\` and \`< next day\`), which includes everything on that day and nothing at midnight of the next. \`count(u.id)\` (not \`count(*)\`) counts 0 for days where the join found nothing, because \`u.id\` is NULL there.

### Time zones

\`timestamptz\` values are instants; "a day" depends on a zone. Bucketing in UTC is simplest and what these exercises use. For local business days, convert first (\`created_at AT TIME ZONE 'Europe/Paris'\`) and say so on the chart.

### Common mistakes

- \`count(*)\` in a left join, which counts 1 for empty days.
- \`created_at::date = d\`, which cannot use an index on \`created_at\` and silently uses the session time zone.
- \`BETWEEN d AND d + 1 day\`, which counts midnight twice.
`, [
  quiz({
    slug: 'quiz-count-star-left-join',
    prompt: 'In `generate_series(...) AS d LEFT JOIN users u ON ... GROUP BY d`, why use `count(u.id)` rather than `count(*)`?',
    options: [
      'Empty days get 0, while `count(*)` counts 1',
      '`count(*)` is not allowed after a LEFT JOIN',
      '`count(u.id)` is faster because it uses an index',
      'They are the same; it is only a style choice',
    ],
    answer: 0,
    hints: ['What does the joined row look like for a day with no users?'],
    explanation: 'A left join keeps each day, filling the user columns with NULL when nothing matched. `count(*)` counts that row (1); `count(u.id)` ignores NULLs (0).',
    skills: ['sql-aggregation', 'sql-joins'],
  }),
  fillEx({
    slug: 'fill-half-open',
    prompt: 'Complete the join condition so each instant falls in exactly one day.',
    template: "LEFT JOIN users u ON u.created_at ___ d AND u.created_at ___ d + interval '1 day'",
    blanks: [['>='], ['<']],
    hints: ['Include the start of the day, exclude the start of the next.'],
    explanation: 'A half-open range `[d, d + 1 day)` puts midnight in the new day only, with no gaps and no double counting.',
    skills: ['date-math'],
  }),
  codeEx({
    slug: 'signups-per-day',
    title: 'Signups per day, zeros included',
    prompt: [
      'The table is `users (id int, created_at timestamptz)`.',
      '',
      'Export `async function signupsPerDay(db, from, to)`: one row per UTC day from `from` to `to` inclusive (`YYYY-MM-DD` strings), `{ day, signups }` with `signups` a plain integer, ordered by day. Days with no signups must appear with 0.',
    ].join('\n'),
    starter: SA('signupsPerDay(db, from, to)'),
    solution: L(
      'export async function signupsPerDay(db, from, to) {',
      '  const { rows } = await db.query(',
      "    `SELECT to_char(d, 'YYYY-MM-DD') AS day, count(u.id)::int AS signups",
      "     FROM generate_series($1::date, $2::date, interval '1 day') AS d",
      "     LEFT JOIN users u ON u.created_at >= (d::date)::timestamp AT TIME ZONE 'UTC'",
      "       AND u.created_at < (d::date + 1)::timestamp AT TIME ZONE 'UTC'",
      '     GROUP BY d ORDER BY d`,',
      '    [from, to],',
      '  );',
      '  return rows;',
      '}',
    ),
    tests: [
      pgt('every day, zeros included', "CREATE TABLE users (id int PRIMARY KEY, created_at timestamptz NOT NULL); INSERT INTO users VALUES (1, '2026-05-01T08:00Z'), (2, '2026-05-01T20:00Z'), (3, '2026-05-03T00:00Z');", has('signupsPerDay') + "assert.deepStrictEqual(await mod.signupsPerDay(db, '2026-05-01', '2026-05-03'), [{ day: '2026-05-01', signups: 2 }, { day: '2026-05-02', signups: 0 }, { day: '2026-05-03', signups: 1 }]);"),
      pgt('one day only', "CREATE TABLE users (id int PRIMARY KEY, created_at timestamptz NOT NULL); INSERT INTO users VALUES (1, '2026-05-01T23:59:59Z');", "assert.deepStrictEqual(await mod.signupsPerDay(db, '2026-05-02', '2026-05-02'), [{ day: '2026-05-02', signups: 0 }]);"),
      pgt('an empty table still gives every day', 'CREATE TABLE users (id int PRIMARY KEY, created_at timestamptz NOT NULL);', "assert.deepStrictEqual((await mod.signupsPerDay(db, '2026-05-01', '2026-05-04')).map((r) => r.signups), [0, 0, 0, 0]);"),
    ],
    hints: ['Generate the days with `generate_series` and LEFT JOIN the users onto them.', 'Count `u.id`, not `*`, so empty days give 0; use a half-open range per day.'],
    explanation: 'This is the core of every "per day" chart: the generated series guarantees a row per day, the half-open range assigns each signup to one day, and `count(u.id)` turns the NULL rows of empty days into 0.',
    skills: ['sql-aggregation', 'date-math'],
    reviewOf: ref(M, 'time-series', 'daily-revenue'),
  }),
  codeEx({
    slug: 'daily-revenue',
    title: 'Revenue per day, including empty days',
    difficulty: 3,
    prompt: [
      'Export `async function dailyRevenue(db, from, to)`: one row per UTC day from `from` to `to` inclusive (both `YYYY-MM-DD` strings), `{ day: \'YYYY-MM-DD\', orders, cents }`, where `orders` counts **paid** orders created that day and `cents` sums their `total_cents` (0 for empty days). Ordered by day; both numbers plain integers. One query.',
      '',
      'Use `generate_series`, a half-open range per day, and a LEFT JOIN. Bucket in UTC.',
    ].join('\n'),
    starter: SA('dailyRevenue(db, from, to)'),
    solution: L(
      'export async function dailyRevenue(db, from, to) {',
      '  const { rows } = await db.query(',
      '    `SELECT to_char(d, \'YYYY-MM-DD\') AS day,',
      '            count(o.id)::int AS orders,',
      '            coalesce(sum(o.total_cents), 0)::int AS cents',
      "     FROM generate_series($1::date, $2::date, interval '1 day') AS d",
      "     LEFT JOIN orders o ON o.status = 'paid'",
      "       AND o.created_at >= (d::date)::timestamp AT TIME ZONE 'UTC'",
      "       AND o.created_at < (d::date + 1)::timestamp AT TIME ZONE 'UTC'",
      '     GROUP BY d ORDER BY d`,',
      '    [from, to],',
      '  );',
      '  return rows;',
      '}',
    ),
    tests: [
      pgt('every day appears, empty days are zero', ORDERS, has('dailyRevenue') + "assert.deepStrictEqual(await mod.dailyRevenue(db, '2026-03-01', '2026-03-04'), [\n  { day: '2026-03-01', orders: 2, cents: 1700 },\n  { day: '2026-03-02', orders: 0, cents: 0 },\n  { day: '2026-03-03', orders: 0, cents: 0 },\n  { day: '2026-03-04', orders: 2, cents: 750 },\n]);"),
      pgt('midnight belongs to the new day only', "CREATE TABLE orders (id int PRIMARY KEY, customer text NOT NULL, status text NOT NULL, total_cents int NOT NULL, created_at timestamptz NOT NULL); INSERT INTO orders VALUES (1, 'a', 'paid', 100, '2026-03-02T00:00:00Z'), (2, 'b', 'paid', 10, '2026-03-01T23:59:59Z');", "assert.deepStrictEqual(await mod.dailyRevenue(db, '2026-03-01', '2026-03-02'), [\n  { day: '2026-03-01', orders: 1, cents: 10 },\n  { day: '2026-03-02', orders: 1, cents: 100 },\n]);"),
      pgt('only paid orders count', ORDERS, "assert.deepStrictEqual(await mod.dailyRevenue(db, '2026-03-02', '2026-03-02'), [{ day: '2026-03-02', orders: 0, cents: 0 }]);"),
      pgt('UTC days whatever the session time zone', ORDERS, "await db.exec(\"SET TIME ZONE 'America/Los_Angeles'\");\nconst out = await mod.dailyRevenue(db, '2026-03-04', '2026-03-04');\nawait db.exec(\"SET TIME ZONE 'UTC'\");\nassert.deepStrictEqual(out, [{ day: '2026-03-04', orders: 2, cents: 750 }]);"),
    ],
    hints: ['`generate_series($1::date, $2::date, interval \'1 day\') AS d`, then LEFT JOIN with the status test inside the ON clause.', 'Build each day\'s bounds in UTC: `(d::date)::timestamp AT TIME ZONE \'UTC\'` up to the next day; count `o.id`, coalesce the sum.'],
    explanation: 'Generating the days and left-joining the data is what gives empty days a row. The status test must be in the ON clause: in WHERE it would discard the NULL rows of empty days. Building UTC bounds explicitly keeps the buckets stable even when the connection\'s time zone is not UTC, which is exactly the setting that differs between a laptop and production.',
    skills: ['sql-aggregation', 'time-zones'],
  }),
  spotEx({
    slug: 'spot-where-left-join',
    prompt: 'The daily chart skips days with no paid orders, even though it uses `generate_series` and a LEFT JOIN. Which line causes the gaps?',
    code: code`
      SELECT to_char(d, 'YYYY-MM-DD') AS day, count(o.id)::int AS orders
      FROM generate_series($1::date, $2::date, interval '1 day') AS d
      LEFT JOIN orders o
        ON o.created_at >= d AND o.created_at < d + interval '1 day'
      WHERE o.status = 'paid'
      GROUP BY d
      ORDER BY d;
    `,
    bugLines: [5],
    hints: ['What is `o.status` on the row of an empty day?'],
    explanation: 'For an empty day the joined columns are NULL, and `NULL = \'paid\'` is not true, so line 5 removes the very rows the LEFT JOIN kept. Move the condition into the ON clause: `ON o.status = \'paid\' AND ...`.',
    skills: ['sql-joins'],
  }),
  stepsEx({
    slug: 'steps-half-open',
    prompt: 'Choose day boundaries for a report.',
    steps: [
      { text: 'An order at exactly `2026-03-02T00:00:00Z` must count on 2 March only. Option A: `created_at BETWEEN d AND d + interval \'1 day\'`.', question: 'Where does option A count that order?', options: ['On 1 and 2 March', 'On 2 March only', 'On 1 March only', 'On neither of the two days'], answer: 0 },
      { text: '`BETWEEN` includes both ends, so midnight lands in both days. Option B: `created_at >= d AND created_at < d + interval \'1 day\'`.', question: 'Where does option B count it?', options: ['On 2 March only', 'On 1 and 2 March', 'On 1 March only', 'On neither day'], answer: 0 },
      { text: 'A half-open range `[start, next start)` assigns every instant to exactly one bucket. It also lets Postgres use an index on `created_at`, which `created_at::date = d` would not.' },
    ],
    hints: ['Is the upper bound included?'],
    explanation: 'Half-open ranges are the standard for time buckets, pagination by time and date-range filters: no overlap, no gap.',
    skills: ['date-math'],
  }),
]);

// ---------------------------------------------------------------- Lesson 3: keyset pagination
const keyset = lesson('keyset-pagination', 'Keyset Pagination with Row Comparisons', `
## OFFSET gets slower and less correct as you page

\`LIMIT 20 OFFSET 10000\` makes Postgres read and discard 10,000 rows, and if a new order arrives while someone pages, every later page shifts by one (a row is shown twice or skipped). **Keyset** (cursor) pagination asks for "the next rows after the last one I saw":

~~~sql
SELECT id, created_at FROM orders
WHERE (created_at, id) < ($1, $2)          -- strictly after the cursor in this sort order
ORDER BY created_at DESC, id DESC
LIMIT $3;
~~~

Walk through it: Postgres compares **row values** left to right, so \`(created_at, id) < ($1, $2)\` means "earlier time, or the same time and a smaller id", exactly the order of \`ORDER BY created_at DESC, id DESC\`. The \`id\` tie-breaker makes the order total, so no two rows share a position. An index on \`(created_at DESC, id DESC)\` lets the query jump straight to the cursor.

The client gets an opaque cursor (\`base64url\` of the last row's \`created_at\` and \`id\`) and sends it back for the next page.

### Common mistakes

- Paging on \`created_at\` alone: rows with equal timestamps are skipped or repeated at page boundaries.
- \`created_at < $1 OR id < $2\` instead of the row comparison (wrong rows).
- Exposing raw ids and timestamps as the cursor, so clients start building them by hand.
`, [
  quiz({
    slug: 'quiz-row-compare',
    prompt: 'Which rows satisfy `(created_at, id) < (\'2026-03-02T10:00Z\', 4)`?',
    options: [
      'Earlier times, plus that time with an id below 4',
      'Only the rows whose time and id are both smaller ones',
      'Earlier times, plus every id below 4',
      'Only that time with an id below 4',
    ],
    answer: 0,
    hints: ['Row values compare like words in a dictionary: first column first.'],
    explanation: 'Row comparison is lexicographic: compare `created_at` first, and only when equal compare `id`. That matches a two-key sort exactly, which is why it is the right cursor condition.',
    skills: ['pagination'],
  }),
  codeEx({
    slug: 'page-orders',
    title: 'Keyset pages of orders',
    prompt: [
      'Export `async function pageOrders(db, cursor, limit)`: orders newest first (`created_at DESC, id DESC`), at most `limit` rows, as `{ id, created_at }` with `created_at` as an ISO string (`to_char(... AT TIME ZONE \'UTC\', \'YYYY-MM-DD"T"HH24:MI:SS"Z"\')` or `created_at.toISOString()` in JS).',
      '',
      '- `cursor` is `null` for the first page, or `{ createdAt, id }` of the last row of the previous page; return only rows strictly after it in the sort order, using a **row comparison**.',
      '- Return `{ rows, next }` where `next` is `{ createdAt, id }` of the last row, or `null` when this page has fewer than `limit` rows.',
    ].join('\n'),
    starter: SA('pageOrders(db, cursor, limit)'),
    solution: L(
      'export async function pageOrders(db, cursor, limit) {',
      '  const params = [limit];',
      "  let where = '';",
      '  if (cursor) {',
      '    params.push(cursor.createdAt, cursor.id);',
      "    where = 'WHERE (created_at, id) < ($2::timestamptz, $3::int)';",
      '  }',
      '  const { rows } = await db.query(',
      "    `SELECT id, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') AS created_at",
      '     FROM orders ${where} ORDER BY created_at DESC, id DESC LIMIT $1`,',
      '    params,',
      '  );',
      '  const last = rows[rows.length - 1];',
      '  return { rows, next: rows.length === limit && last ? { createdAt: last.created_at, id: last.id } : null };',
      '}',
    ),
    tests: [
      pgt('the first page, newest first', ORDERS, has('pageOrders') + "const p = await mod.pageOrders(db, null, 2);\nassert.deepStrictEqual(p.rows, [{ id: 6, created_at: '2026-03-04T16:30:00Z' }, { id: 5, created_at: '2026-03-04T15:00:00Z' }]);\nassert.deepStrictEqual(p.next, { createdAt: '2026-03-04T15:00:00Z', id: 5 });"),
      pgt('walking every page visits each row once', ORDERS + " INSERT INTO orders VALUES (7, 'dee', 'paid', 1, '2026-03-04T15:00Z'), (8, 'eve', 'paid', 1, '2026-03-04T15:00Z');", "const seen = [];\nlet cursor = null;\nfor (let i = 0; i < 10; i++) {\n  const page = await mod.pageOrders(db, cursor, 3);\n  seen.push(...page.rows.map((r) => r.id));\n  if (!page.next) break;\n  cursor = page.next;\n}\nassert.deepStrictEqual(seen, [6, 8, 7, 5, 4, 3, 2, 1], 'equal timestamps must not be skipped or repeated');"),
      pgt('the last page has no next cursor', ORDERS, "const p = await mod.pageOrders(db, { createdAt: '2026-03-01T12:00:00Z', id: 2 }, 5);\nassert.deepStrictEqual(p.rows.map((r) => r.id), [1]);\nassert.equal(p.next, null);"),
      pgt('a row inserted ahead of the cursor does not shift later pages', ORDERS, "const first = await mod.pageOrders(db, null, 2);\nawait db.query(\"INSERT INTO orders VALUES (9, 'new', 'paid', 1, '2026-03-05T00:00Z')\");\nconst second = await mod.pageOrders(db, first.next, 2);\nassert.deepStrictEqual(second.rows.map((r) => r.id), [4, 3]);"),
    ],
    hints: ['`WHERE (created_at, id) < ($2::timestamptz, $3::int) ORDER BY created_at DESC, id DESC LIMIT $1`.', 'Only add the WHERE when there is a cursor; build `next` from the last row when the page is full.'],
    explanation: 'The row comparison matches the two-key sort exactly, so rows with equal timestamps (6, 8, 7, 5 at 15:00 here) are each returned once. Unlike OFFSET, a new row inserted at the top does not shift later pages, and with an index on `(created_at, id)` the query cost does not grow with the page number.',
    skills: ['pagination'],
  }),
  fnEx({
    slug: 'encode-cursor',
    title: 'Opaque cursors',
    prompt: [
      'Export `encodeCursor(cursor)` and `decodeCursor(text)`. `encodeCursor({ createdAt, id })` returns `base64url` of the JSON `[createdAt, id]`. `decodeCursor` reverses it and returns `{ createdAt, id }`, or `null` when the text is not a valid cursor (bad base64, not JSON, not a two-element array of a string and a positive integer).',
      '',
      'The tests call `decodeCursor(encodeCursor(x))` round trips and `decodeCursor` on bad input.',
    ].join('\n'),
    fn: 'decodeCursor',
    starter: L(S('encodeCursor(cursor)'), S('decodeCursor(text)')),
    solution: L(
      'export function encodeCursor({ createdAt, id }) {',
      "  return Buffer.from(JSON.stringify([createdAt, id])).toString('base64url');",
      '}',
      '',
      'export function decodeCursor(text) {',
      '  try {',
      "    const value = JSON.parse(Buffer.from(String(text), 'base64url').toString('utf8'));",
      "    if (Array.isArray(value) && value.length === 2 && typeof value[0] === 'string' && Number.isInteger(value[1]) && value[1] > 0) {",
      '      return { createdAt: value[0], id: value[1] };',
      '    }',
      '  } catch { /* not a cursor */ }',
      '  return null;',
      '}',
    ),
    cases: [
      { args: ['WyIyMDI2LTAzLTA0VDE1OjAwOjAwWiIsNV0'], expect: { createdAt: '2026-03-04T15:00:00Z', id: 5 } },
      { args: ['not-a-cursor'], expect: null },
      { args: ['WyJ4Iiwtm10'], expect: null, label: 'garbage bytes' },
      { args: ['WyIyMDI2IiwwXQ'], expect: null, label: 'id must be positive' },
      { args: ['eyJpZCI6NX0'], expect: null, label: 'an object instead of the pair' },
      { args: [''], expect: null, label: 'edge: empty' },
    ],
    check: (c, i) => (i === 0 ? "assert.equal(typeof mod.encodeCursor, 'function', 'export encodeCursor too');\nassert.equal(mod.encodeCursor({ createdAt: '2026-03-04T15:00:00Z', id: 5 }), 'WyIyMDI2LTAzLTA0VDE1OjAwOjAwWiIsNV0');\nassert.deepStrictEqual(mod.decodeCursor(mod.encodeCursor({ createdAt: 'x', id: 12 })), { createdAt: 'x', id: 12 });" : ''),
    hints: ['`Buffer.from(JSON.stringify([...])).toString(\'base64url\')` encodes; reverse it inside `try`.', 'Validate the decoded shape before trusting it: the cursor comes back from the client.'],
    explanation: 'An opaque cursor stops clients from depending on (or tampering with) its contents, and lets you change the sort keys later. It still comes back from the client, so decoding must validate: a cursor is untrusted input that ends up in a SQL parameter.',
    skills: ['pagination', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-keyset',
    prompt: 'Arrange the keyset page query.',
    lines: [
      'SELECT id, created_at',
      'FROM orders',
      'WHERE (created_at, id) < ($1, $2)',
      'ORDER BY created_at DESC, id DESC',
      'LIMIT $3;',
    ],
    distractors: ['OFFSET $4', 'WHERE created_at < $1'],
    hints: ['Keyset pagination needs no OFFSET, and the cursor compares both columns.'],
    explanation: 'The WHERE clause replaces OFFSET: it starts the page right after the cursor, so the database never reads and discards earlier rows. A cursor on `created_at` alone would skip rows that share a timestamp.',
  }),
  typedFlashcard({
    slug: 'card-tiebreaker',
    front: 'Paging orders by `created_at DESC` alone skips rows. Which extra sort key fixes it?',
    back: 'The primary key: `ORDER BY created_at DESC, id DESC`, with the cursor holding both values.',
    accept: ['id', 'the id', 'id desc', 'the primary key', 'primary key'],
    explanation: 'A unique tie-breaker makes the order total, so the cursor identifies exactly one position.',
  }),
]);

export default module_(M, 'Postgres Query Patterns', [reports, series, keyset]);
