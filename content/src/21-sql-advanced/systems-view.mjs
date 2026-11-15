// "Systems view" lesson for sql-advanced: how the course's SQL skills show up in
// real system design. Everything runs REAL SQLite (node:sqlite, in memory). Shards
// and replicas are SIMULATED as several separate in-memory databases owned by one
// process; the lesson text says so.
import { lesson, quiz, outputEx, codeEx, writtenEx, code } from '../_lib.mjs';
import { queryEx, scriptEx, rowsOf } from './_sql.mjs';

const ID = 'sql-advanced/transactions-upserts/systems-view';

const EVENTS_DDL = `
CREATE TABLE events (
  id INTEGER PRIMARY KEY,
  tenant TEXT NOT NULL,
  day TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('order', 'refund')),
  amount INTEGER NOT NULL CHECK (amount > 0)
);`.trim();

const EVENTS_SEED = `
${EVENTS_DDL}
INSERT INTO events (id, tenant, day, kind, amount) VALUES
  (1,  'acme',    '2024-03-01', 'order',  1200),
  (2,  'globex',  '2024-03-01', 'order',  800),
  (3,  'acme',    '2024-03-01', 'order',  500),
  (4,  'initech', '2024-03-02', 'order',  300),
  (5,  'acme',    '2024-03-02', 'refund', 500),
  (6,  'globex',  '2024-03-02', 'order',  2200),
  (7,  'globex',  '2024-03-02', 'order',  400),
  (8,  'acme',    '2024-03-03', 'order',  900),
  (9,  'initech', '2024-03-03', 'order',  1500),
  (10, 'globex',  '2024-03-03', 'refund', 400),
  (11, 'acme',    '2024-03-04', 'order',  700),
  (12, 'initech', '2024-03-04', 'order',  600),
  (13, 'globex',  '2024-03-04', 'order',  1000),
  (14, 'initech', '2024-03-04', 'refund', 300);
`.trim();

const EVENTS_MD = `
Table \`events\` — the raw, append-only source of truth (\`id INTEGER PRIMARY KEY, tenant TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('order','refund')), amount INTEGER NOT NULL CHECK (amount > 0)\`), seeded with exactly these rows:

| id | tenant | day | kind | amount |
|----|--------|-----|------|--------|
| 1 | acme | 2024-03-01 | order | 1200 |
| 2 | globex | 2024-03-01 | order | 800 |
| 3 | acme | 2024-03-01 | order | 500 |
| 4 | initech | 2024-03-02 | order | 300 |
| 5 | acme | 2024-03-02 | refund | 500 |
| 6 | globex | 2024-03-02 | order | 2200 |
| 7 | globex | 2024-03-02 | order | 400 |
| 8 | acme | 2024-03-03 | order | 900 |
| 9 | initech | 2024-03-03 | order | 1500 |
| 10 | globex | 2024-03-03 | refund | 400 |
| 11 | acme | 2024-03-04 | order | 700 |
| 12 | initech | 2024-03-04 | order | 600 |
| 13 | globex | 2024-03-04 | order | 1000 |
| 14 | initech | 2024-03-04 | refund | 300 |
`.trim();

const ROLLUP_DDL = `
CREATE TABLE daily_totals (
  tenant TEXT NOT NULL,
  day TEXT NOT NULL,
  orders INTEGER NOT NULL,
  revenue INTEGER NOT NULL,
  PRIMARY KEY (tenant, day)
);`.trim();

// The rollup query: orders = number of order events, revenue = orders minus refunds.
const ROLLUP_SELECT = `SELECT tenant, day,
       COUNT(CASE WHEN kind = 'order' THEN 1 END) AS orders,
       SUM(CASE WHEN kind = 'order' THEN amount ELSE -amount END) AS revenue
FROM events
GROUP BY tenant, day`;

const ROLLUP_ROWS = rowsOf(EVENTS_SEED, ROLLUP_SELECT + ' ORDER BY tenant, day');

const ROLLUP_SEED =
  ROLLUP_DDL +
  '\nINSERT INTO daily_totals (tenant, day, orders, revenue) VALUES\n' +
  ROLLUP_ROWS.map((r) => `  ('${r.tenant}', '${r.day}', ${r.orders}, ${r.revenue})`).join(',\n') +
  ';';

const ROLLUP_MD =
  'Table `daily_totals` — a **materialized rollup** of the raw events, one row per tenant per day (`tenant TEXT, day TEXT, orders INTEGER, revenue INTEGER, PRIMARY KEY (tenant, day)`; `revenue` is order amounts minus refunds). Seeded with exactly these rows:\n\n' +
  '| tenant | day | orders | revenue |\n|--------|-----|--------|---------|\n' +
  ROLLUP_ROWS.map((r) => `| ${r.tenant} | ${r.day} | ${r.orders} | ${r.revenue} |`).join('\n');

const ROLLUP_JSON = JSON.stringify(ROLLUP_ROWS);

// Test prelude for the JS-function exercises: a db with events + daily_totals.
const WRITER_SETUP = `
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec(${JSON.stringify(EVENTS_DDL + '\n' + ROLLUP_DDL)});
const rollup = () => db.prepare('SELECT tenant, day, orders, revenue FROM daily_totals ORDER BY tenant, day').all().map((r) => ({ ...r }));
const eventCount = () => db.prepare('SELECT COUNT(*) AS n FROM events').get().n;
`;

const SHARD_HASH = code`
  export function shardFor(tenant, shardCount) {
    let h = 0;
    for (const ch of tenant) h = (h * 31 + ch.charCodeAt(0)) % 1000003;
    return h % shardCount;
  }
`;

const SHARDS_SETUP = (n) => `
const { DatabaseSync } = await import('node:sqlite');
const shards = Array.from({ length: ${n} }, () => {
  const db = new DatabaseSync(':memory:');
  db.exec(${JSON.stringify(EVENTS_DDL)});
  return db;
});
`;

const OPEN = code`
  process.removeAllListeners('warning'); // hide node:sqlite's experimental notice
  const { DatabaseSync } = await import('node:sqlite');
`;

export default lesson(
  'systems-view',
  'Systems view: SQL at scale',
  `
## Where this course's SQL lives in a real system

Every query in this course ran against one small database. Production systems run the *same* SQL, but around it sit decisions about **where data lives** and **when work happens**. This lesson walks three of them using techniques you already own.

**1. Materialized aggregates.** In *Aggregation Deep Dive* you wrote \`GROUP BY\` with conditional \`SUM(CASE ...)\`. A dashboard that re-runs that over 400 million raw rows on every page load melts the database. The fix is to **materialize** the answer: keep a small \`daily_totals\` table, one row per tenant per day, and update it as events arrive. The upsert counter from *UPSERT: ON CONFLICT Done Right* (\`SET hits = hits + 1\`) is exactly how a rollup row is bumped, and the BEGIN/COMMIT/ROLLBACK wrapper from *Transactions & Rollback* is what keeps raw rows and rollup rows from drifting apart.

**2. Dashboard window queries.** The running totals, moving averages and top-N-per-group queries from *Window Functions* are the bread and butter of analytics dashboards — run them over the small rollup, not the raw table.

**3. Partitions and replicas.** When one machine is not enough, rows are **partitioned** (sharded) across several databases by a key, and read traffic is spread over **read replicas** that lag slightly behind the primary. In this lesson those shards and replicas are **simulated**: several separate in-memory SQLite databases in one process. The SQL is real; the network and replication are not.

### Worked example: keeping a rollup in step

\`\`\`js
db.exec('BEGIN');
try {
  db.prepare('INSERT INTO events (id, tenant, day, kind, amount) VALUES (?, ?, ?, ?, ?)').run(...);
  db.prepare(\`INSERT INTO daily_totals (tenant, day, orders, revenue) VALUES (?, ?, 1, ?)
              ON CONFLICT (tenant, day) DO UPDATE
              SET orders = orders + excluded.orders, revenue = revenue + excluded.revenue\`).run(...);
  db.exec('COMMIT');
} catch (err) { db.exec('ROLLBACK'); throw err; }
\`\`\`

Line by line: \`BEGIN\` opens one unit of work. The raw event is inserted. The upsert either creates the tenant's row for that day or adds to it — \`excluded\` is the attempted row, exactly as in the upserts lesson. \`COMMIT\` publishes both together; if either throws, \`ROLLBACK\` erases both, so a dashboard can never show revenue for an event that does not exist.

A second technique keeps the rollup honest: because \`events\` is the source of truth, you can always **rebuild** \`daily_totals\` from it with one \`INSERT ... SELECT\` — the repair path when a bug lets them drift.

### Common mistakes

- Averaging per-shard averages. Shards hold different numbers of rows; merge **sums and counts**, then divide once.
- Choosing a shard key that does not match the hot query: hash by tenant and every per-tenant query hits one shard, but every per-day query fans out to all of them.
- Reading from a replica immediately after a write and showing the user stale data. Route that user's reads to the primary for a short window (read-your-writes).
- Updating the rollup outside the transaction that writes the raw row, so a crash between the two leaves them disagreeing forever.
`,
  [
    quiz({
      slug: 'quiz-materialize-why',
      prompt:
        'An analytics page shows revenue per tenant per day. It currently runs `GROUP BY tenant, day` over a 400-million-row `events` table on every load. What is the standard fix?',
      options: [
        'Keep a small `daily_totals` rollup table updated as events arrive (or rebuilt periodically) and point the dashboard at it',
        'Add `LIMIT 100` to the GROUP BY query',
        'Run the same GROUP BY in JavaScript after a `SELECT *`, so the database itself does less of the heavy work on every single request',
        'Switch the query to a correlated subquery per tenant',
      ],
      answer: 0,
      skills: ['system-design', 'sql-aggregation'],
      hints: ['Where should the expensive work happen: once per page view, or once per event?'],
      explanation:
        'A materialized aggregate moves the work from read time to write time: each event adds a constant amount of work to one rollup row, and the dashboard reads a few hundred rows instead of scanning hundreds of millions. LIMIT runs after the aggregation, so it saves nothing. Pulling raw rows into JavaScript moves the same scan plus a huge network transfer to the app. A correlated subquery per tenant is the same scan repeated.',
    }),
    quiz({
      slug: 'quiz-shard-key',
      prompt:
        'A multi-tenant orders table is sharded across 8 databases by `hash(tenant_id)`. Which query becomes expensive?',
      options: [
        '"Total revenue across ALL tenants for 2024-03-01": every shard holds part of that day, so it must fan out to all 8',
        '"All orders for tenant acme" — it now touches all 8 shards',
        '"Insert one order for tenant globex": with 8 shards, every single write must be copied to all 8 of them to stay in sync',
        'None: sharding makes every query cheaper',
      ],
      answer: 0,
      skills: ['system-design', 'partitioning'],
      hints: ['Which queries include the shard key in their WHERE clause?'],
      explanation:
        'A query that names the shard key (tenant) is routed to exactly one shard, so per-tenant reads and single inserts stay cheap. A query that does not name it, like a per-day total across tenants, has to scatter to every shard and gather the partial results. Picking a shard key means choosing which queries stay single-shard, and it is the same reasoning as choosing the leading column of a composite index in the Indexes lesson.',
    }),
    quiz({
      slug: 'quiz-replica-lag',
      prompt:
        'Writes go to a primary; reads go to a replica that is usually 200 ms behind. A user renames a project and the page reloads showing the old name. What is a sound fix?',
      options: [
        'Read-your-writes routing: for a short window after a user writes, send that user\'s reads to the primary (or wait until the replica has caught up to their write)',
        'Wrap the read in a transaction on the replica',
        'Run the UPDATE twice so the replica gets it faster',
        'Add an index on the projects table',
      ],
      answer: 0,
      skills: ['system-design', 'consistency'],
      hints: ['The replica is not wrong, only late. Who needs to see the fresh value?'],
      explanation:
        'Replication lag is normal in a replicated system: the replica applies the primary\'s change log a moment later. The user who just wrote is the one person guaranteed to notice, so systems route that user\'s reads to the primary for a little longer than the expected lag. A transaction on the replica only makes the read atomic, and it is still old. Repeating the write or adding an index does not change replication timing.',
    }),
    quiz({
      slug: 'quiz-range-partition',
      prompt:
        'A logging table is range-partitioned by month (`events_2024_01`, `events_2024_02`, ...). Which operation becomes dramatically cheaper because of that choice?',
      options: [
        'Deleting data older than 12 months: drop whole old partitions instead of a huge `DELETE ... WHERE day < ?`',
        'Looking up one event by its id when the month is unknown, since the id alone always points at a single partition',
        'Counting events per customer across all time',
        'Adding a new column to every partition',
      ],
      answer: 0,
      skills: ['system-design', 'partitioning'],
      hints: ['Range partitioning groups rows that share a time range. Which job works on whole time ranges?'],
      explanation:
        'Range partitions line up with time-based retention: expiring a month means dropping one table, which is nearly instant, instead of a DELETE that touches millions of rows, bloats the log and fights live traffic. Queries filtered to one month also read only one partition. A lookup by id with an unknown month, or an all-time per-customer count, must check every partition, and schema changes have to be applied to each partition.',
    }),
    outputEx({
      slug: 'output-modulo-resharding',
      title: 'What modulo sharding does when you add a shard',
      prompt:
        'Simulated sharding (plain JavaScript, no databases): each customer id is assigned to `id % shardCount`. Predict exactly what this prints when the cluster grows from 3 to 4 shards.',
      code: code`
        const ids = [10, 11, 12, 13, 14, 15];
        let moved = 0;
        for (const id of ids) {
          const before = id % 3;
          const after = id % 4;
          if (before !== after) moved++;
          console.log(id + ': ' + before + ' -> ' + after);
        }
        console.log('moved ' + moved + ' of ' + ids.length);
      `,
      skills: ['system-design', 'partitioning'],
      hints: ['Work out each remainder by hand: 10 % 3 is 1, 10 % 4 is 2.'],
      explanation:
        'Changing the divisor changes many remainders, so those rows must be copied to a different shard: here 10, 11 and 15 move while 12, 13 and 14 happen to keep their remainder. Over many keys it is worse than this sample suggests: an id stays put only when id % 12 is 0, 1 or 2, so about 3 of every 4 rows move. That is why naive `id % n` sharding makes adding capacity painful. Production systems use consistent hashing or a lookup table of key ranges so that adding a shard moves only a small slice of the data.',
    }),
    outputEx({
      slug: 'output-avg-of-avgs',
      title: 'Merging averages from two shards',
      prompt:
        'Two simulated shards (separate real in-memory SQLite databases) each hold some order amounts. Predict exactly what the snippet prints.',
      code:
        OPEN +
        '\n' +
        code`
          const a = new DatabaseSync(':memory:');
          const b = new DatabaseSync(':memory:');
          for (const db of [a, b]) db.exec('CREATE TABLE orders (amount INTEGER)');
          a.exec('INSERT INTO orders VALUES (100), (200), (300)');
          b.exec('INSERT INTO orders VALUES (900)');

          const parts = [a, b].map((db) => ({ ...db.prepare('SELECT AVG(amount) AS avg, SUM(amount) AS sum, COUNT(*) AS n FROM orders').get() }));
          console.log('avg of avgs: ' + (parts[0].avg + parts[1].avg) / 2);
          const sum = parts[0].sum + parts[1].sum;
          const n = parts[0].n + parts[1].n;
          console.log('true avg: ' + sum / n);
        `,
      skills: ['system-design', 'sql-aggregation'],
      hints: ['Shard a averages 200, shard b averages 900.', 'All four amounts together sum to 1500.'],
      explanation:
        'Averaging the two averages gives (200 + 900) / 2 = 550, but shard a holds three rows and shard b only one, so that weights the single big order far too heavily. Merging the sums (1500) and counts (4) and dividing once gives the true average, 375. A scatter-gather query must send back mergeable pieces such as SUM and COUNT, MIN and MAX, never a finished AVG.',
    }),
    outputEx({
      slug: 'output-plan-before-after',
      title: 'An index changes the plan',
      prompt:
        'This snippet asks real SQLite for its query plan (`EXPLAIN QUERY PLAN`) before and after creating a composite index, and prints only the first word of the plan step. Predict exactly what it prints.',
      code:
        OPEN +
        '\n' +
        code`
          const db = new DatabaseSync(':memory:');
          db.exec('CREATE TABLE events (id INTEGER PRIMARY KEY, tenant TEXT, day TEXT, amount INTEGER)');
          const sql = 'SELECT day, amount FROM events WHERE tenant = ? AND day >= ?';
          const firstWord = () => db.prepare('EXPLAIN QUERY PLAN ' + sql).all('acme', '2024-03-01')[0].detail.split(' ')[0];
          console.log('before: ' + firstWord());
          db.exec('CREATE INDEX idx_events_tenant_day ON events (tenant, day)');
          console.log('after: ' + firstWord());
        `,
      skills: ['system-design', 'schema-design'],
      hints: ['Without a usable index SQLite reads every row. What word does it use for that?', 'With an index on (tenant, day) it can jump straight to the matching rows.'],
      explanation:
        'Before the index, the only way to answer the query is to read every row, which the plan reports as SCAN. With an index whose leading column matches the equality filter (tenant) and whose second column matches the range (day), SQLite SEARCHes the index instead. On a large table that is the difference between reading everything and reading only the matching rows, and it is why the hot queries of a system decide its indexes, as in the Indexes lesson.',
    }),
    queryEx({
      slug: 'daily-rollup-query',
      title: 'The query a rollup stores',
      prompt: `A dashboard needs one row per **day** with the number of events and the net amount (orders count positive, refunds negative). Export \`query\` returning \`day, events, net\` grouped by day, ordered by day. This is the aggregate you will later materialize instead of recomputing on every page view.\n\n${EVENTS_MD}`,
      seed: EVENTS_SEED,
      sql: `SELECT day, COUNT(*) AS events, SUM(CASE WHEN kind = 'order' THEN amount ELSE -amount END) AS net
FROM events
GROUP BY day
ORDER BY day`,
      skills: ['system-design', 'sql-aggregation'],
      hints: [
        'GROUP BY day; COUNT(*) counts every event in the group.',
        "The net amount is SUM(CASE WHEN kind = 'order' THEN amount ELSE -amount END).",
      ],
      explanation:
        'This is conditional aggregation from the Aggregation Deep Dive module: one pass over the rows, with the CASE turning each refund into a negative contribution. In a real system this exact query is what a rollup table stores the answer to, because running it over hundreds of millions of rows on every dashboard load is the expensive part.',
    }),
    scriptEx({
      slug: 'materialize-rollup',
      title: 'Materialize the rollup table',
      prompt: `Export \`migration\` — SQL that (1) creates \`daily_totals (tenant TEXT NOT NULL, day TEXT NOT NULL, orders INTEGER NOT NULL, revenue INTEGER NOT NULL, PRIMARY KEY (tenant, day))\` and (2) fills it from \`events\` with one \`INSERT INTO ... SELECT\`. \`orders\` counts the **order** events for that tenant and day (refunds do not count), and \`revenue\` is order amounts minus refund amounts. A tenant/day with only refunds gets \`orders = 0\`.\n\n${EVENTS_MD}`,
      seed: EVENTS_SEED,
      solutionSql: `${ROLLUP_DDL}
INSERT INTO daily_totals (tenant, day, orders, revenue)
${ROLLUP_SELECT};`,
      probes: [
        {
          name: 'daily_totals holds exactly one correct row per tenant per day',
          code: `const rows = db.prepare('SELECT tenant, day, orders, revenue FROM daily_totals ORDER BY tenant, day').all().map((r) => ({ ...r }));
assert.deepStrictEqual(rows, ${ROLLUP_JSON});`,
        },
        {
          name: 'the (tenant, day) primary key rejects a duplicate rollup row',
          code: `assert.throws(() => db.exec("INSERT INTO daily_totals (tenant, day, orders, revenue) VALUES ('acme', '2024-03-01', 1, 1)"), /UNIQUE|PRIMARY/i, 'a second acme/2024-03-01 row must be rejected');`,
        },
      ],
      skills: ['system-design', 'sql-aggregation'],
      hints: [
        'Two statements: CREATE TABLE with PRIMARY KEY (tenant, day), then INSERT INTO daily_totals (...) SELECT ... GROUP BY tenant, day.',
        "orders: COUNT(CASE WHEN kind = 'order' THEN 1 END) counts only order rows (CASE without ELSE yields NULL, which COUNT skips).",
      ],
      explanation:
        'INSERT ... SELECT computes the aggregate once and stores it. The composite primary key is not decoration: it is the conflict target the incremental upsert will use later, and it guarantees there can never be two competing rows for the same tenant and day. COUNT over a CASE with no ELSE counts only the order rows, which is why acme on 2024-03-02 (one refund) shows 0 orders and -500 revenue.',
    }),
    queryEx({
      slug: 'dashboard-running-revenue',
      title: 'Dashboard: running revenue per tenant',
      prompt: `The dashboard's cumulative chart needs, for each tenant and day, the day's revenue and the **running total** of that tenant's revenue so far. Export \`query\` returning \`tenant, day, revenue, running\`, ordered by tenant then day. Read from the small rollup, never from raw events.\n\n${ROLLUP_MD}`,
      seed: ROLLUP_SEED,
      sql: `SELECT tenant, day, revenue,
       SUM(revenue) OVER (PARTITION BY tenant ORDER BY day) AS running
FROM daily_totals
ORDER BY tenant, day`,
      mustMatch: [{ re: 'OVER\\s*\\(', msg: 'use a window function (SUM(...) OVER (...))' }],
      skills: ['system-design', 'sql-aggregation'],
      hints: ['SUM(revenue) OVER (PARTITION BY tenant ORDER BY day) is a running total that restarts for each tenant.'],
      explanation:
        'This is the running total from Running Totals, LAG & Shares, pointed at a rollup. PARTITION BY restarts the sum for each tenant and ORDER BY day makes it cumulative. Because daily_totals has one row per tenant per day, the window touches a handful of rows, which is the whole point of materializing first and windowing second.',
    }),
    queryEx({
      slug: 'dashboard-smoothed-revenue',
      title: 'Dashboard: two-day moving average',
      prompt: `A company-wide chart smooths daily revenue. Export \`query\` that first sums \`revenue\` across tenants per day (a CTE is natural), then returns \`day, revenue, smoothed\`, where \`smoothed\` is the average of that day and the previous day (\`ROWS BETWEEN 1 PRECEDING AND CURRENT ROW\`), rounded to 1 decimal place with \`ROUND(..., 1)\`. Order by day. The first day has no previous day, so its smoothed value is just its own revenue.\n\n${ROLLUP_MD}`,
      seed: ROLLUP_SEED,
      sql: `WITH per_day AS (
  SELECT day, SUM(revenue) AS revenue FROM daily_totals GROUP BY day
)
SELECT day, revenue,
       ROUND(AVG(revenue) OVER (ORDER BY day ROWS BETWEEN 1 PRECEDING AND CURRENT ROW), 1) AS smoothed
FROM per_day
ORDER BY day`,
      mustMatch: [{ re: 'ROWS\\s+BETWEEN\\s+1\\s+PRECEDING', msg: 'use a ROWS BETWEEN 1 PRECEDING AND CURRENT ROW frame' }],
      skills: ['system-design', 'sql-aggregation'],
      hints: [
        'WITH per_day AS (SELECT day, SUM(revenue) AS revenue FROM daily_totals GROUP BY day) ...',
        'Then AVG(revenue) OVER (ORDER BY day ROWS BETWEEN 1 PRECEDING AND CURRENT ROW), wrapped in ROUND(..., 1).',
      ],
      explanation:
        'Aggregation happens first (in the CTE), then the window slides over the per-day totals: the moving average from the Window Functions module. The explicit ROWS frame matters, because the default frame would be "everything so far" and turn the chart into a cumulative average. Dashboards compose exactly like this: rollup, then reshape, then window.',
    }),
    queryEx({
      slug: 'dashboard-top-tenant-per-day',
      title: 'Dashboard: top tenant each day',
      prompt: `A leaderboard tile shows, for each day, the tenant with the highest revenue that day. Break ties by tenant name, alphabetically. Export \`query\` returning \`day, tenant, revenue\`, one row per day, ordered by day.\n\n${ROLLUP_MD}`,
      seed: ROLLUP_SEED,
      sql: `WITH ranked AS (
  SELECT day, tenant, revenue,
         ROW_NUMBER() OVER (PARTITION BY day ORDER BY revenue DESC, tenant) AS rn
  FROM daily_totals
)
SELECT day, tenant, revenue FROM ranked WHERE rn = 1 ORDER BY day`,
      mustMatch: [{ re: 'ROW_NUMBER\\s*\\(|RANK\\s*\\(', msg: 'rank rows with a window function (ROW_NUMBER/RANK)' }],
      skills: ['system-design', 'sql-aggregation'],
      hints: [
        'ROW_NUMBER() OVER (PARTITION BY day ORDER BY revenue DESC, tenant) numbers each day\'s tenants.',
        'Window functions cannot go in WHERE, so filter rn = 1 in an outer query or CTE.',
      ],
      explanation:
        'Top-N per group from ROW_NUMBER, RANK & Top-N per Group: rank inside each day, then keep rank 1 in an outer query, because a window result does not exist yet when WHERE runs. The tenant tiebreaker makes the result deterministic, which a cached dashboard tile needs. Otherwise two refreshes could disagree about the leader.',
    }),
    scriptEx({
      slug: 'index-for-tenant-range',
      title: 'Index the hot dashboard query',
      prompt: `The hottest query in the system is \`SELECT day, amount FROM events WHERE tenant = ? AND day >= ?\` ("this tenant's recent events"). Export \`migration\` creating **one** composite index on \`events\` so that query becomes an index SEARCH instead of a full SCAN. Column order matters: the equality column first, the range column second.\n\n${EVENTS_MD}`,
      seed: EVENTS_SEED,
      solutionSql: 'CREATE INDEX idx_events_tenant_day ON events (tenant, day);',
      probes: [
        {
          name: 'an index on events covers (tenant, day) in that order',
          code: `const idx = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'events' AND sql IS NOT NULL").all();
const cols = idx.map((i) => db.prepare('SELECT name FROM pragma_index_info(?) ORDER BY seqno').all(i.name).map((c) => c.name).join(','));
assert.ok(cols.some((c) => c.startsWith('tenant,day')), 'expected an index whose columns start with tenant, day — got: ' + JSON.stringify(cols));`,
        },
        {
          name: 'the hot query now SEARCHes an index',
          code: `const plan = db.prepare('EXPLAIN QUERY PLAN SELECT day, amount FROM events WHERE tenant = ? AND day >= ?').all('acme', '2024-03-02').map((r) => r.detail).join(' | ');
assert.match(plan, /SEARCH events USING (COVERING )?INDEX/, 'plan was: ' + plan);`,
        },
      ],
      skills: ['system-design', 'schema-design'],
      hints: ['CREATE INDEX some_name ON events (tenant, day);', 'Reversing the order (day, tenant) would not let the equality on tenant narrow the search first.'],
      explanation:
        'The leftmost-prefix rule from the Indexes lesson in action: with tenant first, SQLite jumps to the acme entries and then scans only the day range inside them. At scale the hot queries decide the indexes, and every extra index taxes every write, so you add the one that serves the dominant access path, not one per column.',
    }),
    codeEx({
      slug: 'insert-sharded',
      title: 'Route a write to its shard',
      prompt: code`
        Simulated sharding: \`shards\` is an array of separate in-memory SQLite databases, each with the same \`events\` table (\`id, tenant, day, kind, amount\`). Every row for a tenant lives on the shard \`shardFor(tenant, shards.length)\`, using this hash function (provided in the starter, keep it exactly as is):

        \`\`\`js
        export function shardFor(tenant, shardCount) {
          let h = 0;
          for (const ch of tenant) h = (h * 31 + ch.charCodeAt(0)) % 1000003;
          return h % shardCount;
        }
        \`\`\`

        Write \`insertSharded(shards, event)\`: insert \`event\` (\`{ id, tenant, day, kind, amount }\`) into the correct shard with a parameterized INSERT, and **return the shard index** used.
      `,
      starter:
        SHARD_HASH +
        '\n\n' +
        code`
          // insertSharded(shards, event) -> index of the shard that received the row
          export function insertSharded(shards, event) {
            // your code here
          }
        `,
      solution:
        SHARD_HASH +
        '\n\n' +
        code`
          export function insertSharded(shards, event) {
            const i = shardFor(event.tenant, shards.length);
            shards[i]
              .prepare('INSERT INTO events (id, tenant, day, kind, amount) VALUES (?, ?, ?, ?, ?)')
              .run(event.id, event.tenant, event.day, event.kind, event.amount);
            return i;
          }
        `,
      tests: [
        {
          name: 'each event lands on exactly the shard its tenant hashes to',
          code: `
assert.equal(typeof mod.insertSharded, 'function', 'export a function named insertSharded');
${SHARDS_SETUP(3)}
const hash = (t, n) => { let h = 0; for (const ch of t) h = (h * 31 + ch.charCodeAt(0)) % 1000003; return h % n; };
const evs = [
  { id: 1, tenant: 'acme', day: '2024-03-01', kind: 'order', amount: 1200 },
  { id: 2, tenant: 'globex', day: '2024-03-01', kind: 'order', amount: 800 },
  { id: 3, tenant: 'initech', day: '2024-03-02', kind: 'order', amount: 300 },
  { id: 4, tenant: 'acme', day: '2024-03-02', kind: 'refund', amount: 500 },
  { id: 5, tenant: 'umbrella', day: '2024-03-02', kind: 'order', amount: 50 },
];
for (const e of evs) assert.equal(mod.insertSharded(shards, e), hash(e.tenant, 3), 'wrong shard index returned for ' + e.tenant);
for (let i = 0; i < 3; i++) {
  const ids = shards[i].prepare('SELECT id FROM events ORDER BY id').all().map((r) => r.id);
  const want = evs.filter((e) => hash(e.tenant, 3) === i).map((e) => e.id);
  assert.deepStrictEqual(ids, want, 'shard ' + i + ' holds the wrong rows');
}
`,
        },
        {
          name: 'the shard count is taken from the array, and the row is stored intact',
          code: `
assert.equal(typeof mod.insertSharded, 'function', 'export a function named insertSharded');
${SHARDS_SETUP(5)}
const hash = (t, n) => { let h = 0; for (const ch of t) h = (h * 31 + ch.charCodeAt(0)) % 1000003; return h % n; };
const e = { id: 9, tenant: 'globex', day: '2024-03-04', kind: 'order', amount: 1000 };
const i = mod.insertSharded(shards, e);
assert.equal(i, hash('globex', 5));
assert.deepStrictEqual({ ...shards[i].prepare('SELECT * FROM events').get() }, e);
assert.equal(shards.reduce((n, s) => n + s.prepare('SELECT COUNT(*) AS n FROM events').get().n, 0), 1, 'exactly one shard should receive the row');
`,
        },
      ],
      skills: ['system-design', 'partitioning'],
      hints: [
        'Compute i = shardFor(event.tenant, shards.length) first.',
        "Then shards[i].prepare('INSERT INTO events (id, tenant, day, kind, amount) VALUES (?, ?, ?, ?, ?)').run(...).",
      ],
      explanation:
        'Routing is a pure function of the shard key, so every writer and reader independently agrees where acme lives without asking anyone. The INSERT itself is the same parameterized statement from SQL & Data Modeling. Only the choice of connection changed. Because the index comes from shards.length, the same code works for 3 or 5 shards, though changing the count moves most tenants, as the modulo output exercise showed.',
    }),
    codeEx({
      slug: 'scatter-gather-stats',
      title: 'Scatter-gather: global order stats',
      prompt: code`
        Simulated shards again: \`shards\` is an array of in-memory SQLite databases with the \`events\` table (\`id, tenant, day, kind, amount\`). A global dashboard tile needs order statistics across **all** shards.

        Write \`globalOrderStats(shards)\` returning \`{ orders, revenue, avgOrder }\`, counting only \`kind = 'order'\` rows: \`orders\` is the count, \`revenue\` is the sum of their amounts, and \`avgOrder\` is \`Math.round(revenue / orders)\` (or \`0\` when there are no orders at all).

        Run one aggregate query **per shard** and merge the partial results in JavaScript. Shards hold different numbers of rows, so do not average the per-shard averages. Note that \`SUM\` over zero rows is \`NULL\` in SQL.
      `,
      starter: code`
        // globalOrderStats(shards) -> { orders, revenue, avgOrder }
        export function globalOrderStats(shards) {
          // scatter: one query per shard; gather: merge sums and counts
        }
      `,
      solution: code`
        export function globalOrderStats(shards) {
          let orders = 0;
          let revenue = 0;
          for (const db of shards) {
            const row = db
              .prepare("SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS total FROM events WHERE kind = 'order'")
              .get();
            orders += row.n;
            revenue += row.total;
          }
          return { orders, revenue, avgOrder: orders === 0 ? 0 : Math.round(revenue / orders) };
        }
      `,
      tests: [
        {
          name: 'uneven shards: merges sums and counts, not averages',
          code: `
assert.equal(typeof mod.globalOrderStats, 'function', 'export a function named globalOrderStats');
${SHARDS_SETUP(2)}
shards[0].exec("INSERT INTO events (id, tenant, day, kind, amount) VALUES (1,'acme','2024-03-01','order',100),(2,'acme','2024-03-01','order',200),(3,'acme','2024-03-02','order',300),(4,'acme','2024-03-02','refund',300)");
shards[1].exec("INSERT INTO events (id, tenant, day, kind, amount) VALUES (5,'globex','2024-03-01','order',901)");
assert.deepStrictEqual(mod.globalOrderStats(shards), { orders: 4, revenue: 1501, avgOrder: 375 }, 'averaging the two shard averages would give 551');
`,
        },
        {
          name: 'an empty shard contributes nothing (SUM of no rows is NULL)',
          code: `
assert.equal(typeof mod.globalOrderStats, 'function', 'export a function named globalOrderStats');
${SHARDS_SETUP(3)}
shards[2].exec("INSERT INTO events (id, tenant, day, kind, amount) VALUES (1,'initech','2024-03-01','order',50),(2,'initech','2024-03-01','order',25)");
assert.deepStrictEqual(mod.globalOrderStats(shards), { orders: 2, revenue: 75, avgOrder: 38 });
`,
        },
        {
          name: 'no orders anywhere gives zeros',
          code: `
assert.equal(typeof mod.globalOrderStats, 'function', 'export a function named globalOrderStats');
${SHARDS_SETUP(2)}
shards[0].exec("INSERT INTO events (id, tenant, day, kind, amount) VALUES (1,'acme','2024-03-01','refund',10)");
assert.deepStrictEqual(mod.globalOrderStats(shards), { orders: 0, revenue: 0, avgOrder: 0 });
`,
        },
      ],
      skills: ['system-design', 'partitioning'],
      hints: [
        "Per shard: SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS total FROM events WHERE kind = 'order'.",
        'Add up n and total across shards, then divide once at the end.',
      ],
      explanation:
        'A scatter-gather query asks each shard for mergeable partial results. COUNT and SUM add up correctly across shards, but AVG does not, because it has already thrown away how many rows stood behind it. COALESCE turns the NULL sum of an empty shard into 0 so the arithmetic stays numeric. Distributed SQL engines do exactly this rewrite internally: AVG becomes SUM and COUNT on each node and one division at the coordinator.',
    }),
    codeEx({
      slug: 'read-your-writes-router',
      title: 'Read-your-writes routing',
      prompt: code`
        Simulated replication: \`router\` is \`{ primary, replica, lagMs, lastWriteAt }\`, where \`primary\` and \`replica\` are SQLite databases (the replica may be missing recent rows), \`lagMs\` is the worst replication lag you expect, and \`lastWriteAt\` maps a userId to the millisecond time of that user's last write. Time is passed in explicitly as \`nowMs\` (no real clock).

        Write two functions:

        - \`recordWrite(router, userId, nowMs)\` returns a **new** router whose \`lastWriteAt\` has \`userId\` set to \`nowMs\`. Do not mutate the input router or its \`lastWriteAt\` object.
        - \`dbFor(router, userId, nowMs)\` returns \`router.primary\` if that user wrote less than \`lagMs\` ago (\`nowMs - lastWriteAt[userId] < lagMs\`), otherwise \`router.replica\`. Users with no recorded write read from the replica.
      `,
      starter: code`
        export function recordWrite(router, userId, nowMs) {
          // return a new router; do not mutate
        }

        export function dbFor(router, userId, nowMs) {
          // primary for recent writers, replica for everyone else
        }
      `,
      solution: code`
        export function recordWrite(router, userId, nowMs) {
          return { ...router, lastWriteAt: { ...router.lastWriteAt, [userId]: nowMs } };
        }

        export function dbFor(router, userId, nowMs) {
          const last = router.lastWriteAt[userId];
          if (last !== undefined && nowMs - last < router.lagMs) return router.primary;
          return router.replica;
        }
      `,
      tests: [
        {
          name: 'a user reads their own fresh write from the primary, then falls back to the replica',
          code: `
assert.equal(typeof mod.recordWrite, 'function', 'export a function named recordWrite');
assert.equal(typeof mod.dbFor, 'function', 'export a function named dbFor');
const { DatabaseSync } = await import('node:sqlite');
const primary = new DatabaseSync(':memory:');
const replica = new DatabaseSync(':memory:');
for (const db of [primary, replica]) db.exec("CREATE TABLE projects (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO projects VALUES (1, 'Old name');");
primary.exec("UPDATE projects SET name = 'New name' WHERE id = 1"); // replica has not caught up yet
let router = { primary, replica, lagMs: 500, lastWriteAt: {} };
router = mod.recordWrite(router, 'u1', 10000);
const nameVia = (db) => db.prepare('SELECT name FROM projects WHERE id = 1').get().name;
assert.equal(nameVia(mod.dbFor(router, 'u1', 10200)), 'New name', 'u1 wrote 200 ms ago and must see their own write');
assert.equal(nameVia(mod.dbFor(router, 'u2', 10200)), 'Old name', 'u2 never wrote: replica is fine');
assert.equal(mod.dbFor(router, 'u1', 10500), replica, 'exactly lagMs later the replica is trusted again');
`,
        },
        {
          name: 'recordWrite does not mutate the router it was given',
          code: `
assert.equal(typeof mod.recordWrite, 'function', 'export a function named recordWrite');
const before = { primary: 'P', replica: 'R', lagMs: 100, lastWriteAt: { u9: 1 } };
const after = mod.recordWrite(before, 'u1', 50);
assert.deepStrictEqual(before.lastWriteAt, { u9: 1 }, 'the original lastWriteAt must be unchanged');
assert.deepStrictEqual(after, { primary: 'P', replica: 'R', lagMs: 100, lastWriteAt: { u9: 1, u1: 50 } });
assert.equal(mod.dbFor(after, 'u9', 500), 'R');
assert.equal(mod.dbFor(after, 'u1', 149), 'P');
`,
        },
        {
          name: 'a write at time 0 counts, the newest write restarts the window, and users are independent',
          code: `
assert.equal(typeof mod.recordWrite, 'function', 'export a function named recordWrite');
assert.equal(typeof mod.dbFor, 'function', 'export a function named dbFor');
let r = { primary: 'P', replica: 'R', lagMs: 1000, lastWriteAt: {} };
r = mod.recordWrite(r, 'u0', 0);
assert.equal(mod.dbFor(r, 'u0', 10), 'P', 'a write recorded at time 0 is still a write');
r = mod.recordWrite(r, 'u1', 100);
r = mod.recordWrite(r, 'u1', 900);
assert.equal(mod.dbFor(r, 'u1', 1800), 'P', 'the window runs from the newest write (900), not the first one');
assert.equal(mod.dbFor(r, 'u1', 1900), 'R');
r = mod.recordWrite(r, 'u2', 5000);
assert.equal(mod.dbFor(r, 'u1', 5000), 'R', "another user's write does not route u1 to the primary");
assert.equal(mod.dbFor(r, 'u2', 5999), 'P');
`,
        },
      ],
      skills: ['system-design', 'consistency'],
      hints: [
        'recordWrite: spread the router and spread lastWriteAt, then set [userId]: nowMs.',
        'dbFor: look up lastWriteAt[userId]; undefined means "never wrote", so use the replica.',
      ],
      explanation:
        'The replica is eventually consistent: it will have the new name, just not yet. Routing recent writers to the primary gives them read-your-writes consistency while everyone else keeps offloading reads to the replica. Keeping the router immutable, with a new object per write, is the same discipline as the non-mutating updates you practiced in Arrays & Objects, and it makes the routing decision trivial to test with plain numbers instead of a real clock.',
    }),
    codeEx({
      slug: 'rebuild-rollup',
      title: 'Repair path: rebuild the rollup from the source of truth',
      reviewOf: `${ID}/challenge-rollup-writer`,
      prompt: code`
        A bug let \`daily_totals\` drift away from \`events\`. Because \`events\` is the source of truth, the rollup can always be recomputed.

        Write \`rebuildRollup(db)\`: inside **one transaction**, delete every row of \`daily_totals\` and refill it from \`events\` with \`INSERT INTO ... SELECT\` (orders = count of order events, revenue = order amounts minus refunds, per tenant and day). Return the number of rollup rows written. If anything fails, roll back so the old rollup survives, and rethrow.

        Tables: \`events (id, tenant, day, kind, amount)\` and \`daily_totals (tenant, day, orders, revenue, PRIMARY KEY (tenant, day))\`.
      `,
      starter: code`
        // rebuildRollup(db) -> number of daily_totals rows after the rebuild
        export function rebuildRollup(db) {
          // BEGIN; DELETE; INSERT ... SELECT; COMMIT (ROLLBACK + rethrow on error)
        }
      `,
      solution: code`
        export function rebuildRollup(db) {
          db.exec('BEGIN');
          try {
            db.exec('DELETE FROM daily_totals');
            const info = db
              .prepare(
                "INSERT INTO daily_totals (tenant, day, orders, revenue) " +
                  "SELECT tenant, day, COUNT(CASE WHEN kind = 'order' THEN 1 END), " +
                  "SUM(CASE WHEN kind = 'order' THEN amount ELSE -amount END) " +
                  'FROM events GROUP BY tenant, day'
              )
              .run();
            db.exec('COMMIT');
            return Number(info.changes);
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        {
          name: 'a drifted rollup is replaced by the true aggregate',
          code: `
assert.equal(typeof mod.rebuildRollup, 'function', 'export a function named rebuildRollup');
${WRITER_SETUP}
db.exec(${JSON.stringify(EVENTS_SEED.slice(EVENTS_DDL.length))});
db.exec("INSERT INTO daily_totals VALUES ('acme', '2024-03-01', 99, 99), ('ghost', '2024-01-01', 1, 1)");
assert.equal(mod.rebuildRollup(db), ${ROLLUP_ROWS.length});
assert.deepStrictEqual(rollup(), ${ROLLUP_JSON});
`,
        },
        {
          name: 'if the refill fails, the old rollup is kept and the connection stays usable',
          code: `
assert.equal(typeof mod.rebuildRollup, 'function', 'export a function named rebuildRollup');
${WRITER_SETUP}
db.exec("INSERT INTO events VALUES (1, 'acme', '2024-03-01', 'order', 10)");
db.exec("INSERT INTO daily_totals VALUES ('acme', '2024-03-01', 1, 10)");
db.exec("CREATE TRIGGER no_refill BEFORE INSERT ON daily_totals BEGIN SELECT RAISE(ABORT, 'refill blocked'); END;");
assert.throws(() => mod.rebuildRollup(db), /refill blocked/, 'the error must be rethrown');
assert.deepStrictEqual(rollup(), [{ tenant: 'acme', day: '2024-03-01', orders: 1, revenue: 10 }], 'the DELETE must be rolled back');
db.exec('DROP TRIGGER no_refill');
assert.equal(mod.rebuildRollup(db), 1, 'no transaction may be left open after the failure');
`,
        },
        {
          name: 'refund-only days count 0 orders, and an empty events table empties the rollup',
          code: `
assert.equal(typeof mod.rebuildRollup, 'function', 'export a function named rebuildRollup');
${WRITER_SETUP}
db.exec("INSERT INTO events VALUES (1, 'acme', '2024-03-01', 'order', 30), (2, 'acme', '2024-03-01', 'refund', 5), (3, 'beta', '2024-03-01', 'refund', 7), (4, 'acme', '2024-03-02', 'order', 4)");
db.exec("INSERT INTO daily_totals VALUES ('acme', '2024-03-01', 5, 5)");
assert.equal(mod.rebuildRollup(db), 3);
assert.deepStrictEqual(rollup(), [
  { tenant: 'acme', day: '2024-03-01', orders: 1, revenue: 25 },
  { tenant: 'acme', day: '2024-03-02', orders: 1, revenue: 4 },
  { tenant: 'beta', day: '2024-03-01', orders: 0, revenue: -7 },
]);
db.exec('DELETE FROM events');
assert.equal(mod.rebuildRollup(db), 0, 'nothing to roll up means zero rows written');
assert.deepStrictEqual(rollup(), [], 'stale rollup rows must not survive a rebuild');
`,
        },
      ],
      skills: ['system-design', 'sql-transactions'],
      hints: [
        'Shape: BEGIN; try { DELETE; INSERT ... SELECT; COMMIT } catch { ROLLBACK; throw }.',
        '.run() on the INSERT ... SELECT returns info.changes, the number of rows inserted.',
      ],
      explanation:
        'Keeping raw events as the source of truth means any derived table can be thrown away and recomputed, which is the main safety net of a materialized aggregate. Doing the DELETE and refill in one transaction means readers never see an empty rollup and a failed refill leaves the old numbers in place. The trigger in the test plays the role of an injected failure, the same technique used for the migration exercises in Transactions & Rollback.',
    }),
    codeEx({
      slug: 'challenge-rollup-writer',
      title: 'Challenge: atomic, idempotent event writer',
      difficulty: 3,
      prompt: code`
        Events arrive from a queue with **at-least-once delivery**, so the same event can be delivered twice. Write \`recordEvent(db, event)\` that keeps \`events\` and the \`daily_totals\` rollup in step:

        1. In **one transaction**, insert the raw event (\`{ id, tenant, day, kind, amount }\`) into \`events\`. If an event with that \`id\` already exists, this delivery is a duplicate: change nothing and return \`false\`. Use \`ON CONFLICT (id) DO NOTHING\` and check \`info.changes\`.
        2. Otherwise upsert the rollup row for \`(tenant, day)\`. An order adds 1 to \`orders\` and \`amount\` to \`revenue\`. A refund adds 0 to \`orders\` and subtracts \`amount\` from \`revenue\`. Then commit and return \`true\`.
        3. If **anything** fails (an invalid event violating a CHECK, or a failure while writing the rollup), roll back so neither table changes, and rethrow. The connection must remain usable.

        Tables: \`events (id INTEGER PRIMARY KEY, tenant, day, kind CHECK (kind IN ('order','refund')), amount CHECK (amount > 0))\` and \`daily_totals (tenant, day, orders, revenue, PRIMARY KEY (tenant, day))\`, both initially empty in the tests.
      `,
      starter: code`
        // recordEvent(db, event) -> true if applied, false if it was a duplicate delivery
        export function recordEvent(db, event) {
          // your code here
        }
      `,
      solution: code`
        export function recordEvent(db, event) {
          db.exec('BEGIN');
          try {
            const info = db
              .prepare('INSERT INTO events (id, tenant, day, kind, amount) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING')
              .run(event.id, event.tenant, event.day, event.kind, event.amount);
            if (Number(info.changes) === 0) {
              db.exec('COMMIT');
              return false;
            }
            const isOrder = event.kind === 'order';
            db.prepare(
              'INSERT INTO daily_totals (tenant, day, orders, revenue) VALUES (?, ?, ?, ?) ' +
                'ON CONFLICT (tenant, day) DO UPDATE SET orders = orders + excluded.orders, revenue = revenue + excluded.revenue'
            ).run(event.tenant, event.day, isOrder ? 1 : 0, isOrder ? event.amount : -event.amount);
            db.exec('COMMIT');
            return true;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        {
          name: 'orders and refunds build the rollup incrementally',
          code: `
assert.equal(typeof mod.recordEvent, 'function', 'export a function named recordEvent');
${WRITER_SETUP}
assert.equal(mod.recordEvent(db, { id: 1, tenant: 'acme', day: '2024-03-01', kind: 'order', amount: 1200 }), true);
assert.equal(mod.recordEvent(db, { id: 2, tenant: 'acme', day: '2024-03-01', kind: 'order', amount: 500 }), true);
assert.equal(mod.recordEvent(db, { id: 3, tenant: 'acme', day: '2024-03-02', kind: 'refund', amount: 500 }), true);
assert.equal(mod.recordEvent(db, { id: 4, tenant: 'globex', day: '2024-03-01', kind: 'order', amount: 800 }), true);
assert.deepStrictEqual(rollup(), [
  { tenant: 'acme', day: '2024-03-01', orders: 2, revenue: 1700 },
  { tenant: 'acme', day: '2024-03-02', orders: 0, revenue: -500 },
  { tenant: 'globex', day: '2024-03-01', orders: 1, revenue: 800 },
]);
assert.equal(eventCount(), 4);
`,
        },
        {
          name: 'a redelivered event is ignored and returns false',
          code: `
assert.equal(typeof mod.recordEvent, 'function', 'export a function named recordEvent');
${WRITER_SETUP}
const e = { id: 7, tenant: 'initech', day: '2024-03-03', kind: 'order', amount: 1500 };
assert.equal(mod.recordEvent(db, e), true);
assert.equal(mod.recordEvent(db, e), false, 'second delivery of id 7 must be detected as a duplicate');
assert.equal(mod.recordEvent(db, e), false);
assert.deepStrictEqual(rollup(), [{ tenant: 'initech', day: '2024-03-03', orders: 1, revenue: 1500 }], 'duplicates must not be counted twice');
assert.equal(eventCount(), 1);
`,
        },
        {
          name: 'an invalid event throws and changes nothing',
          code: `
assert.equal(typeof mod.recordEvent, 'function', 'export a function named recordEvent');
${WRITER_SETUP}
mod.recordEvent(db, { id: 1, tenant: 'acme', day: '2024-03-01', kind: 'order', amount: 100 });
assert.throws(() => mod.recordEvent(db, { id: 2, tenant: 'acme', day: '2024-03-01', kind: 'order', amount: 0 }), /CHECK/i);
assert.deepStrictEqual(rollup(), [{ tenant: 'acme', day: '2024-03-01', orders: 1, revenue: 100 }]);
assert.equal(mod.recordEvent(db, { id: 3, tenant: 'acme', day: '2024-03-01', kind: 'order', amount: 50 }), true, 'the connection must be usable after a failure');
`,
        },
        {
          name: 'a failure while writing the rollup rolls back the raw event too',
          code: `
assert.equal(typeof mod.recordEvent, 'function', 'export a function named recordEvent');
${WRITER_SETUP}
db.exec("CREATE TRIGGER block_rollup BEFORE INSERT ON daily_totals WHEN NEW.tenant = 'blocked' BEGIN SELECT RAISE(ABORT, 'rollup unavailable'); END;");
assert.throws(() => mod.recordEvent(db, { id: 1, tenant: 'blocked', day: '2024-03-01', kind: 'order', amount: 100 }), /rollup unavailable/);
assert.equal(eventCount(), 0, 'the raw event must not survive when its rollup write failed');
assert.equal(mod.recordEvent(db, { id: 1, tenant: 'acme', day: '2024-03-01', kind: 'order', amount: 100 }), true, 'id 1 was rolled back, so it is new again');
assert.deepStrictEqual(rollup(), [{ tenant: 'acme', day: '2024-03-01', orders: 1, revenue: 100 }]);
`,
        },
      ],
      hints: [
        'Wrap everything in BEGIN / try { ... COMMIT } catch { ROLLBACK; throw }.',
        'INSERT ... ON CONFLICT (id) DO NOTHING reports info.changes === 0 for a duplicate. Commit (nothing changed) and return false.',
        'The rollup upsert: VALUES (tenant, day, isOrder ? 1 : 0, isOrder ? amount : -amount) ON CONFLICT (tenant, day) DO UPDATE SET orders = orders + excluded.orders, revenue = revenue + excluded.revenue.',
      ],
      explanation:
        'Three ideas from this course combine into one production pattern. The primary key on events turns redelivery into a harmless no-op, which is idempotency enforced by a constraint instead of by hope. The upsert maintains the materialized aggregate in constant time per event. The transaction makes the pair atomic, so a failure in the second write erases the first. Note that ON CONFLICT DO NOTHING only absorbs uniqueness conflicts, so an invalid amount still raises its CHECK error and is rolled back.',
      skills: ['system-design', 'idempotency'],
    }),
    writtenEx({
      slug: 'review-analytics-design',
      title: 'Design review: the analytics dashboard plan',
      format: 'pr-review',
      difficulty: 2,
      prompt: code`
        A teammate posts this plan for a multi-tenant analytics dashboard. Review it.

        > "We have about 400M rows in \`events (id, tenant, day, kind, amount)\` and add about 5M a day. The dashboard shows revenue per tenant per day for the last 90 days, a running total, and a 'top tenant today' tile. Plan:
        > 1. Every page load runs \`SELECT tenant, day, SUM(...) FROM events GROUP BY tenant, day\` on the **primary**, then filters to 90 days in JavaScript.
        > 2. We'll add separate indexes on \`tenant\`, \`day\`, \`kind\` and \`amount\` 'to be safe'.
        > 3. Next quarter we'll shard \`events\` by \`hash(day)\` so each day's data is together.
        > 4. To show a merged 'average order value' across shards we'll average each shard's \`AVG(amount)\`."

        Write a review: what breaks at this scale and why, what you would do instead (name the SQL techniques from this course), and what you would measure to confirm the new design works.
      `,
      starter: 'Problems with the plan:\n\nProposed design:\n\nHow we would verify it:\n',
      solution: code`
        Problems:
        1. Full GROUP BY over 400M rows on every page load, on the primary, competes with writes and gets slower every day. Filtering to 90 days in JavaScript after aggregating everything throws away almost all of the work, so the WHERE must at least go in SQL.
        2. Four single-column indexes tax every one of the 5M daily inserts, and most will never be used. The real access path is "tenant + day range", which needs one composite index (tenant, day), with equality first and range second.
        3. Sharding by hash(day) puts each day on one shard, so every write of the current day hits the same shard (a hot spot), and the per-tenant queries the dashboard runs must fan out to every shard. Sharding by tenant matches the dominant query.
        4. Averaging per-shard averages is wrong whenever shards hold different row counts. Return SUM and COUNT per shard and divide once.

        Proposed design: a daily_totals(tenant, day, orders, revenue, PRIMARY KEY (tenant, day)) rollup, maintained by an upsert inside the same transaction as each raw insert (idempotent on event id, since delivery may repeat), plus a rebuild job (INSERT ... SELECT in one transaction) as the repair path. Dashboard queries read the rollup: running totals with SUM() OVER (PARTITION BY tenant ORDER BY day), top tenant per day with ROW_NUMBER(). Point dashboard reads at a read replica, since slight lag is acceptable for analytics.

        Verify: EXPLAIN QUERY PLAN shows SEARCH, not SCAN, on the hot query; dashboard p95 latency before and after; insert throughput after dropping the unused indexes; a nightly check that compares the rollup with a fresh aggregate for a sample of tenants and alerts on drift; replica lag metrics.
      `,
      rubric: [
        { id: 'read-time-cost', label: 'Explains that re-aggregating 400M rows per page view on the primary does not scale and proposes a materialized rollup table instead.' },
        { id: 'atomic-rollup', label: 'Keeps the rollup consistent with raw events, for example an upsert in the same transaction as the insert, idempotent on event id, or a rebuild path.' },
        { id: 'index-choice', label: 'Replaces the four single-column indexes with a composite (tenant, day) index justified by the hot query and the cost per write.' },
        { id: 'shard-key', label: 'Identifies that hash(day) creates a write hot spot and forces per-tenant queries to fan out, and recommends sharding by tenant.' },
        { id: 'merge-aggregates', label: 'Rejects averaging the averages and specifies merging SUM and COUNT per shard.' },
        { id: 'verification', label: 'Names concrete evidence: query plans, latency percentiles, write throughput, drift checks or replica lag.' },
      ],
      skills: ['system-design', 'sql-aggregation'],
      hints: [
        'For each numbered step, ask: what does this cost per page view, and what does it cost per write?',
        'Think about which queries name the shard key and which do not.',
      ],
      explanation:
        'Most SQL scaling problems are about when work happens and where data lives, not about clever syntax. Moving aggregation from read time to write time (rollups), matching indexes and shard keys to the dominant query, and merging only mergeable aggregates are the decisions this course\'s techniques make possible. A good review also says how the team will know the change worked, because performance claims without plans or measurements are guesses.',
    }),
  ]
);
