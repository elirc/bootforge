import { lesson, quiz, variants } from '../_lib.mjs';
import { queryEx, REVENUE_SEED, REVENUE_MD } from './_sql.mjs';

export default lesson(
  'group-having',
  'GROUP BY & HAVING, Properly',
  `
## From rows to report lines

You have grouped before; this lesson makes grouping an instrument you can aim. The mental model: **WHERE prunes rows → GROUP BY folds survivors into groups → aggregates summarize each group → HAVING prunes groups → ORDER BY/LIMIT shape the report.**

\`\`\`sql
SELECT substr(placed_at, 1, 7) AS month,
       COUNT(*)                 AS n,
       SUM(total_cents)         AS revenue_cents
FROM orders
WHERE status = 'shipped'
GROUP BY month
HAVING SUM(total_cents) >= 10000
ORDER BY month;
\`\`\`

Line by line: \`substr(placed_at, 1, 7)\` slices \`'2024-01-05'\` down to \`'2024-01'\` — deriving the grouping key from data is completely normal. WHERE runs **first**, so cancelled and pending orders never even reach a group. Each surviving month-group gets a row count and a revenue sum. Then HAVING — the only filter that may see aggregates — drops months under 10 000 cents. In SQLite the alias \`month\` is usable in GROUP BY; the aggregate in HAVING is spelled out in full.

Grouping by **several columns** gives one group per distinct combination: \`GROUP BY region, month\` is the raw material of every matrix report.

### Common mistakes

- Filtering groups in WHERE: \`WHERE SUM(total_cents) > 100\` is an error — rows are filtered before any sum exists. Aggregate conditions belong in HAVING.
- Selecting a bare column that is neither grouped nor aggregated. SQLite silently picks an arbitrary row's value; standard SQL rejects it. Treat it as a bug even when SQLite tolerates it.
- Forgetting that \`COUNT(*)\` counts rows while \`COUNT(DISTINCT customer)\` counts distinct values — reports asking "how many customers" need the latter.
`,
  [
    quiz({
      slug: 'quiz-where-vs-having',
      prompt: 'What is the actual difference between WHERE and HAVING?',
      options: [
        'WHERE filters rows before grouping and HAVING filters groups after aggregation, so only HAVING can test aggregates',
        'They are interchangeable: HAVING is only the older spelling of WHERE, kept so that legacy SQL queries still run unchanged',
        'HAVING is faster because it runs first',
        'WHERE works on numbers, HAVING on text',
      ],
      answer: 0,
      skills: ['sql-aggregation'],
      explanation:
        'The pipeline is WHERE → GROUP BY → aggregate → HAVING. A condition like SUM(x) > 100 cannot run per-row (no sum exists yet), so it must wait for HAVING; a condition like status = "shipped" should run in WHERE so unwanted rows never pollute the groups at all.',
    }),
    quiz({
      slug: 'quiz-bare-column',
      prompt:
        "`SELECT customer, region, SUM(total_cents) FROM orders GROUP BY customer` — `region` is neither grouped nor aggregated. What happens in SQLite?",
      options: [
        "It runs and returns region from an arbitrary row of each group, a latent bug once a customer spans regions",
        'It throws an error, like PostgreSQL would',
        'It returns NULL for region',
        'It quietly adds region to the GROUP BY for you, so each customer and region pair becomes its own separate row',
      ],
      answer: 0,
      skills: ['sql-aggregation'],
      explanation:
        'SQLite permissively picks some row\'s region per group; standard SQL (and PostgreSQL) reject the query outright. Each customer here happens to live in one region, so it "works" — until the data changes. Either add the column to GROUP BY or wrap it in an aggregate like MIN().',
    }),
    ...variants(
      [
        {
          slug: 'status-counts',
          title: 'Orders per status',
          task: 'Export `query` returning each `status` with `n` — how many orders have it — ordered by `status`.',
          sql: 'SELECT status, COUNT(*) AS n FROM orders GROUP BY status ORDER BY status',
          hint: 'GROUP BY status, COUNT(*) per group.',
          why: 'One group per distinct status value, one output row per group: cancelled 1, pending 3, refunded 1, shipped 7. The ORDER BY matters — group output order is otherwise unspecified.',
        },
        {
          slug: 'region-shipped-revenue',
          title: 'Shipped revenue by region',
          task: "Export `query` returning each `region` and `revenue_cents` — the SUM of `total_cents` over **shipped** orders only — ordered by `region`.",
          sql: "SELECT region, SUM(total_cents) AS revenue_cents FROM orders WHERE status = 'shipped' GROUP BY region ORDER BY region",
          hint: "The status filter goes in WHERE — prune rows before they reach the groups.",
          why: 'WHERE removes non-shipped rows first, so each region group sums only real revenue: north 27996, south 13998, west 99. Filtering in WHERE (row-level fact) versus HAVING (group-level fact) is the central discipline of reporting queries.',
        },
        {
          slug: 'monthly-revenue',
          title: 'Monthly revenue',
          task: "Export `query` returning `month` (the first 7 characters of `placed_at`, via `substr`) and `revenue_cents` — SUM of `total_cents` over shipped orders — ordered by `month`.",
          sql: "SELECT substr(placed_at, 1, 7) AS month, SUM(total_cents) AS revenue_cents FROM orders WHERE status = 'shipped' GROUP BY month ORDER BY month",
          hint: "substr(placed_at, 1, 7) turns '2024-01-05' into '2024-01' — group by that expression (or its alias).",
          why: 'The grouping key is computed, not stored: slicing ISO dates to year-month buckets is the standard time-series move. Shipped revenue lands as 2024-01: 26997, 2024-02: 12597, 2024-03: 2499.',
        },
        {
          slug: 'customer-order-stats',
          title: 'Customer order stats',
          task: 'Export `query` returning each `customer` with `n_orders` (COUNT of all their orders, any status) and `total_cents` (SUM over the same), ordered by `customer`.',
          sql: 'SELECT customer, COUNT(*) AS n_orders, SUM(total_cents) AS total_cents FROM orders GROUP BY customer ORDER BY customer',
          hint: 'Several aggregates can share one GROUP BY — just list them in SELECT.',
          why: 'One pass, two summaries per group: ada 4 orders / 36496, grace 3 / 15997, linus 3 / 3897, margaret 2 / 13498. Any mix of COUNT, SUM, AVG, MIN, MAX can ride the same grouping.',
        },
        {
          slug: 'region-month-matrix',
          title: 'Region × month',
          task: "Export `query` returning `region`, `month` (substr of `placed_at`), and `revenue_cents` (SUM over **shipped** orders), grouped by both columns, ordered by `region` then `month`.",
          sql: "SELECT region, substr(placed_at, 1, 7) AS month, SUM(total_cents) AS revenue_cents FROM orders WHERE status = 'shipped' GROUP BY region, month ORDER BY region, month",
          hint: 'GROUP BY region, month — one group per combination that actually occurs.',
          why: 'Multi-column grouping produces one row per distinct (region, month) pair present in the data — combinations with no shipped orders simply do not exist as groups. This long-format matrix is what dashboards pivot into grids.',
        },
        {
          slug: 'big-customers-having',
          reviewOf: 'sql-advanced/aggregation/group-having/challenge-repeat-shippers',
          title: 'Big customers',
          task: 'Export `query` returning `customer` and `total_cents` (SUM over all their orders) for customers whose total exceeds **15000** cents, ordered by `customer`.',
          sql: 'SELECT customer, SUM(total_cents) AS total_cents FROM orders GROUP BY customer HAVING SUM(total_cents) > 15000 ORDER BY customer',
          hint: 'The condition tests a SUM — it can only live in HAVING.',
          nudge: "WHERE runs before the groups exist; the filter here is on a group total.",
          extra: [
            { name: "a total of exactly 15000 is not over 15000", sql: "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'margaret', 'north', 'shipped', 1502, '2024-03-05');" },
            { name: "a total of 15001 is over 15000", sql: "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'margaret', 'north', 'shipped', 1503, '2024-03-05');" },
          ],
          why: 'The groups are built for all four customers, then HAVING discards linus (3897) and margaret (13498), keeping ada (36496) and grace (15997). HAVING is a filter on finished group summaries.',
        },
        {
          slug: 'busy-months',
          title: 'Busy months',
          task: "Export `query` returning each `month` (substr of `placed_at`) and `n` (COUNT) of **shipped** orders, keeping only months with **at least 2** shipped orders, ordered by `month`.",
          sql: "SELECT substr(placed_at, 1, 7) AS month, COUNT(*) AS n FROM orders WHERE status = 'shipped' GROUP BY month HAVING COUNT(*) >= 2 ORDER BY month",
          hint: 'WHERE filters to shipped rows, HAVING filters to months with enough of them — both in one query.',
          why: 'WHERE and HAVING cooperate: row-level pruning first (shipped only), then group-level pruning (n >= 2). March, with a single shipped order, is built as a group and then dropped — 2024-01 (3) and 2024-02 (3) survive.',
        },
        {
          slug: 'avg-order-value',
          title: 'Average order value',
          task: "Export `query` returning each `region` and `avg_cents` — `ROUND(AVG(total_cents))` over **shipped** orders — ordered by `region`.",
          sql: "SELECT region, ROUND(AVG(total_cents)) AS avg_cents FROM orders WHERE status = 'shipped' GROUP BY region ORDER BY region",
          hint: 'AVG inside ROUND(...) — aggregates nest in ordinary expressions.',
          why: 'AVG returns a REAL; ROUND makes the report stable and readable. North and south both average exactly 6999, west 99 — averages hide volume (north earned twice south\'s revenue), which is why reports usually pair AVG with COUNT.',
        },
        {
          slug: 'region-min-max',
          title: 'Cheapest and priciest order',
          task: 'Export `query` returning each `region` with `low` (MIN of `total_cents`) and `high` (MAX of `total_cents`) across **all** its orders, ordered by `region`.',
          sql: 'SELECT region, MIN(total_cents) AS low, MAX(total_cents) AS high FROM orders GROUP BY region ORDER BY region',
          hint: 'MIN and MAX side by side under one grouping.',
          why: 'MIN/MAX give each group\'s range: north spans 2499–15999, south 1999–8999, west 99–3499. Range plus average is often more honest than average alone.',
        },
        {
          slug: 'distinct-customers-region',
          title: 'Customers per region',
          task: 'Export `query` returning each `region` and `n_customers` — the number of **distinct** customers who placed any order there — ordered by `region`.',
          sql: 'SELECT region, COUNT(DISTINCT customer) AS n_customers FROM orders GROUP BY region ORDER BY region',
          hint: 'COUNT(DISTINCT customer) — plain COUNT would count orders.',
          why: 'north has 6 orders but only 2 distinct customers (ada, margaret); south and west are one-customer regions. DISTINCT inside the aggregate answers "how many customers", COUNT(*) answers "how many orders" — reports must be explicit about which.',
        },
      ],
      (p) =>
        queryEx({
          slug: p.slug,
          title: p.title,
          prompt: `${p.task}\n\n${REVENUE_MD}`,
          seed: REVENUE_SEED,
          sql: p.sql,
          difficulty: 2,
          hints: [p.nudge, p.hint].filter(Boolean),
          extra: p.extra,
          explanation: p.why,
          reviewOf: p.reviewOf,
          skills: ['sql-aggregation'],
        })
    ),
    queryEx({
      slug: 'param-month-threshold',
      title: 'Parameterized revenue floor',
      prompt: `Export \`query\` returning each \`month\` (substr of \`placed_at\`) and \`revenue_cents\` (SUM over **shipped** orders), keeping only months whose revenue is **at least** a \`?\` parameter, ordered by \`month\`. Tests run it with \`[20000]\` and \`[10000]\`.\n\n${REVENUE_MD}`,
      seed: REVENUE_SEED,
      sql: "SELECT substr(placed_at, 1, 7) AS month, SUM(total_cents) AS revenue_cents FROM orders WHERE status = 'shipped' GROUP BY month HAVING SUM(total_cents) >= ? ORDER BY month",
      paramSets: [[20000], [10000]],
      difficulty: 2,
      extra: [
        { name: "query with params [2499] keeps a month exactly at the threshold", sql: "", params: [2499] },
      ],
      hints: ["Build the shipped revenue per month first; the threshold then filters whole months, not rows.", 'Placeholders work in HAVING too — the comparison just happens at group level.'],
      explanation:
        'Parameters are not restricted to WHERE: binding the floor into HAVING makes one prepared statement serve every threshold the UI slider picks. At 20000 only January qualifies; at 10000, January and February.',
      skills: ['sql-aggregation', 'injection-defense', 'sql-data/queries'],
    }),
    queryEx({
      slug: 'challenge-repeat-shippers',
      title: 'Challenge: repeat-customer report',
      prompt: `Export \`query\` reporting on customers with **2 or more shipped orders**: \`customer\`, \`n\` (count of shipped orders), \`revenue_cents\` (their sum), \`first_order\` (MIN of \`placed_at\`), and \`last_order\` (MAX of \`placed_at\`) — shipped orders only throughout — ordered by \`revenue_cents\` **descending**, then \`customer\`.\n\n${REVENUE_MD}`,
      seed: REVENUE_SEED,
      sql: "SELECT customer, COUNT(*) AS n, SUM(total_cents) AS revenue_cents, MIN(placed_at) AS first_order, MAX(placed_at) AS last_order FROM orders WHERE status = 'shipped' GROUP BY customer HAVING COUNT(*) >= 2 ORDER BY revenue_cents DESC, customer",
      difficulty: 3,
      extra: [
        { name: "a second shipped order qualifies a customer", sql: "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'linus', 'west', 'shipped', 99, '2024-03-05');" },
        { name: "a newly shipped order changes the count, total and last date", sql: "UPDATE orders SET status = 'shipped', placed_at = '2024-03-20' WHERE id = 7;" },
      ],
      hints: [
        'Four aggregates over one grouping; WHERE handles shipped, HAVING handles the repeat requirement.',
        'MIN/MAX work on ISO date strings because they sort lexicographically.',
        'ORDER BY can use the SELECT alias revenue_cents, descending, with customer as tie-break.',
      ],
      explanation:
        'Every stage of the pipeline earns its keep: WHERE keeps shipped rows, GROUP BY folds per customer, four aggregates summarize each group, HAVING drops single-purchase customers (linus and margaret each shipped once), and ORDER BY ranks the survivors — ada (3 orders, 20497) above grace (2 orders, 13998). MIN/MAX on ISO-8601 strings is safe precisely because the format sorts chronologically.',
      skills: ['sql-aggregation'],
    }),
  ]
);
