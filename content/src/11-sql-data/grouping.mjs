import { lesson, quiz, variants } from '../_lib.mjs';
import { queryEx, ORDERS_SEED, ORDERS_MD } from './_sql.mjs';
import { outputGroupHaving } from './outputs.mjs';

export default lesson(
  'grouping',
  'GROUP BY and HAVING',
  `
## One row per group

\`GROUP BY\` splits the table into buckets and runs aggregates **per bucket** instead of over the whole table:

\`\`\`sql
SELECT customer, COUNT(*) AS n, SUM(total_cents) AS total
FROM orders
WHERE status <> 'cancelled'     -- 1. filter ROWS first
GROUP BY customer               -- 2. bucket the survivors
HAVING SUM(total_cents) > 5000  -- 3. filter GROUPS
ORDER BY total DESC;            -- 4. sort the group rows
\`\`\`

Walking through it: WHERE discards cancelled orders *before* any grouping happens. GROUP BY then makes one bucket per distinct \`customer\`, and the aggregates in the SELECT list are computed inside each bucket. HAVING is a WHERE for *groups* — it can see aggregate values, which WHERE cannot. Finally ORDER BY sorts the one-row-per-group result.

The golden rule: **every column in the SELECT list must either be grouped by or be inside an aggregate.** \`SELECT customer, status, COUNT(*)\` with \`GROUP BY customer\` is a bug — which status would each row show? (SQLite picks one arbitrarily instead of erroring; most databases refuse outright.)

### Common mistakes

- Putting an aggregate condition in WHERE: \`WHERE COUNT(*) > 2\` is an error — rows haven't been grouped yet. Use HAVING.
- Forgetting that HAVING without GROUP BY treats the whole table as one group.
- Selecting ungrouped, unaggregated columns and trusting whatever value comes back.
`,
  [
    quiz({
      slug: 'quiz-where-vs-having',
      prompt: 'What is the difference between WHERE and HAVING?',
      options: [
        'WHERE filters rows before grouping; HAVING filters groups after it',
        'They are interchangeable; HAVING is just the older spelling',
        'HAVING filters rows before grouping; WHERE filters groups after',
        'WHERE works only on indexed columns; HAVING works on any column',
      ],
      answer: 0,
      explanation:
        'WHERE runs first, on raw rows — it cannot see aggregates because none exist yet. HAVING runs after GROUP BY, on one-row-per-group results, so it can filter on COUNT(*), SUM(...) and friends.',
    }),
    quiz({
      slug: 'quiz-group-shape',
      prompt:
        'The `orders` table has 8 rows across 3 distinct customers. How many rows does `SELECT customer, COUNT(*) FROM orders GROUP BY customer` return?',
      options: ['3 — one per distinct customer', '8 — one per order', '1 — aggregates always return one row', '24'],
      answer: 0,
      explanation:
        'GROUP BY collapses each bucket to exactly one output row. Three distinct customers → three buckets → three rows. Without GROUP BY, an aggregate query returns a single row for the whole table.',
    }),
    quiz({
      slug: 'quiz-select-list-rule',
      prompt:
        'Why is `SELECT customer, status, COUNT(*) FROM orders GROUP BY customer` considered a bug?',
      options: [
        '`status` is not grouped or aggregated, so a group has no single value',
        'COUNT(*) cannot be combined with other columns',
        'You can only SELECT the column you GROUP BY',
        'It is fine — SQL averages the statuses automatically, as it does for any text',
      ],
      answer: 0,
      explanation:
        "A group for customer 'ada' contains both shipped and pending orders — there is no single `status` for the row to show. SQLite silently picks one arbitrary value; PostgreSQL and most others reject the query. Either add `status` to the GROUP BY or wrap it in an aggregate.",
    }),
    outputGroupHaving,
    ...variants(
      [
        {
          slug: 'count-per-status',
          title: 'Count per status',
          task: 'Export `query` returning each `status` with `n`, the number of orders in that status, ordered by `status` alphabetically.',
          sql: 'SELECT status, COUNT(*) AS n FROM orders GROUP BY status ORDER BY status',
          nudge: "One output row per status value, each with how many orders have it.",
          hint: 'GROUP BY status, then COUNT(*) per bucket.',
          why: 'One bucket per distinct status, one output row per bucket: cancelled 1, pending 2, shipped 5. This exact query backs every status-tabs UI you have ever seen.',
        },
        {
          slug: 'sum-per-customer',
          title: 'Revenue per customer',
          task: 'Export `query` returning each `customer` with `total`, the sum of their `total_cents`, ordered by `customer` alphabetically.',
          sql: 'SELECT customer, SUM(total_cents) AS total FROM orders GROUP BY customer ORDER BY customer',
          hint: 'SUM(total_cents) inside, GROUP BY customer outside.',
          why: 'The aggregate runs per bucket: ada 33997, grace 15997, linus 398. Doing this in SQL returns 3 tidy rows instead of shipping all 8 orders to JavaScript to add up there.',
        },
        {
          slug: 'avg-per-customer',
          title: 'Average order per customer',
          task: 'Export `query` returning each `customer` with `avg_order`: the average `total_cents` of their orders, rounded to 2 decimals with `round(..., 2)`, ordered by `customer`.',
          sql: 'SELECT customer, round(AVG(total_cents), 2) AS avg_order FROM orders GROUP BY customer ORDER BY customer',
          nudge: "Group the orders by customer; the average is computed inside each group.",
          hint: 'round(AVG(total_cents), 2) — aggregate inside, round outside.',
          why: 'AVG folds each bucket, round cleans the float: ada 11332.33, grace 5332.33, linus 199. Function composition works the same per group as it did over the whole table.',
        },
        {
          slug: 'count-ordered-by-count',
          title: 'Busiest customers first',
          task: 'Export `query` returning each `customer` and `n` (their order count), ordered by `n` descending, then `customer` ascending to break ties.',
          sql: 'SELECT customer, COUNT(*) AS n FROM orders GROUP BY customer ORDER BY n DESC, customer ASC',
          nudge: "Sort by the count first (largest first), then by name to break ties.",
          hint: 'You can ORDER BY the alias of an aggregate.',
          why: 'ORDER BY runs last, so it can see the aggregate — and even reference it by its alias `n`. The tie-break (`customer ASC`) makes the result deterministic when counts collide, which they do here (ada and grace both have 3).',
        },
        {
          slug: 'min-max-per-customer',
          title: 'Smallest and largest order',
          task: 'Export `query` returning each `customer` with `smallest` and `largest`: their minimum and maximum `total_cents`, ordered by `customer`.',
          sql: 'SELECT customer, MIN(total_cents) AS smallest, MAX(total_cents) AS largest FROM orders GROUP BY customer ORDER BY customer',
          hint: 'Multiple aggregates can share one GROUP BY.',
          hint2: "SELECT customer, MIN(total_cents) AS smallest, MAX(total_cents) AS largest FROM orders GROUP BY customer ORDER BY customer",
          why: 'Each bucket is folded twice in the same pass — MIN and MAX per customer. Any number of aggregates can ride along on one grouping.',
        },
        {
          slug: 'where-then-group',
          title: 'Filter rows, then group',
          task: "Export `query` returning each `customer` with `shipped_total`: the sum of `total_cents` over their **shipped** orders only. Customers with no shipped orders are absent. Order by `customer`.",
          sql: "SELECT customer, SUM(total_cents) AS shipped_total FROM orders WHERE status = 'shipped' GROUP BY customer ORDER BY customer",
          nudge: "Only shipped orders count toward each customer's total.",
          hint: "WHERE status = 'shipped' comes before GROUP BY.",
          why: 'WHERE prunes pending and cancelled rows before bucketing, so the sums only ever see shipped orders: ada 17998, grace 13998, linus 99. Row filters belong in WHERE — cheaper and clearer than filtering groups later.',
        },
        {
          slug: 'having-count',
          title: 'HAVING on a count',
          task: 'Export `query` returning each `customer` with `n` (order count), but **only customers with 3 or more orders**, ordered by `customer`.',
          sql: 'SELECT customer, COUNT(*) AS n FROM orders GROUP BY customer HAVING COUNT(*) >= 3 ORDER BY customer',
          nudge: "WHERE cannot see aggregates; the condition on the count belongs after grouping.",
          hint: 'The count condition goes in HAVING, after GROUP BY.',
          why: 'The condition is about a *group property* (how many orders), so it must run after grouping — that is HAVING. linus, with 2 orders, is dropped as a whole group.',
        },
        {
          slug: 'having-sum',
          title: 'HAVING on a sum',
          task: 'Export `query` returning each `customer` and `total` (sum of `total_cents`), keeping only customers whose total exceeds 10000, ordered by `customer`.',
          sql: 'SELECT customer, SUM(total_cents) AS total FROM orders GROUP BY customer HAVING SUM(total_cents) > 10000 ORDER BY customer',
          hint: 'HAVING SUM(total_cents) > 10000.',
          hint2: "SELECT customer, SUM(total_cents) AS total FROM orders GROUP BY customer HAVING SUM(total_cents) > 10000 ORDER BY customer",
          why: 'HAVING can test any aggregate, not just COUNT. linus (398 total) is filtered out as a group. This is the "big accounts" query of every sales dashboard.',
        },
        {
          slug: 'group-two-columns',
          title: 'Group by two columns',
          task: 'Export `query` returning `customer`, `status`, and `n` (count), grouped by **both** customer and status, ordered by `customer` then `status`.',
          sql: 'SELECT customer, status, COUNT(*) AS n FROM orders GROUP BY customer, status ORDER BY customer, status',
          hint: 'GROUP BY customer, status — one bucket per distinct pair.',
          hint2: "SELECT customer, status, COUNT(*) AS n FROM orders GROUP BY customer, status ORDER BY customer, status",
          why: 'Grouping by two columns makes one bucket per distinct (customer, status) pair — a pivot-table in embryo. Both columns may now legally appear in the SELECT list because both are grouped.',
        },
        {
          slug: 'count-distinct',
          title: 'COUNT(DISTINCT ...)',
          task: 'Export `query` returning one row with the column `customers`: the number of **distinct** customers in the orders table.',
          sql: 'SELECT COUNT(DISTINCT customer) AS customers FROM orders',
          hint: 'DISTINCT goes inside the COUNT parentheses.',
          hint2: "SELECT COUNT(DISTINCT customer) AS customers FROM orders",
          why: '`COUNT(DISTINCT customer)` de-duplicates before counting: 8 orders, 3 customers. Plain COUNT(customer) would say 8. No GROUP BY needed when you want one number for the whole table.',
        },
        {
          slug: 'group-by-month',
          title: 'Group on an expression',
          task: "Export `query` returning `month` (the first 7 characters of `placed_at`, i.e. `substr(placed_at, 1, 7)`) and `n`, the number of orders in that month, ordered by `month`.",
          sql: 'SELECT substr(placed_at, 1, 7) AS month, COUNT(*) AS n FROM orders GROUP BY month ORDER BY month',
          nudge: "The month is the first seven characters of the ISO date.",
          hint: "substr(placed_at, 1, 7) turns '2024-01-05' into '2024-01'. You can GROUP BY the alias.",
          why: "You can group on a computed expression, not just raw columns — here collapsing dates to months ('2024-01': 6, '2024-02': 2). ISO date strings make this a simple substring because they sort and prefix-match chronologically.",
        },
        {
          slug: 'month-revenue',
          title: 'Monthly revenue',
          task: 'Export `query` returning `month` (first 7 chars of `placed_at`) and `revenue` (sum of `total_cents`) per month, ordered by `month`.',
          sql: 'SELECT substr(placed_at, 1, 7) AS month, SUM(total_cents) AS revenue FROM orders GROUP BY month ORDER BY month',
          hint: 'Same month bucketing as before, SUM instead of COUNT.',
          hint2: "SELECT substr(placed_at, 1, 7) AS month, SUM(total_cents) AS revenue FROM orders GROUP BY month ORDER BY month",
          why: 'Swap the aggregate and the same shape answers a different business question — the revenue chart on the admin dashboard is literally this query feeding a bar chart.',
        },
        {
          slug: 'order-groups-by-agg',
          title: 'Sort groups by their aggregate',
          task: 'Export `query` returning each `status` with `total` (sum of `total_cents`), ordered by `total` **descending**.',
          sql: 'SELECT status, SUM(total_cents) AS total FROM orders GROUP BY status ORDER BY total DESC',
          hint: 'ORDER BY the aggregate alias, DESC.',
          hint2: "SELECT status, SUM(total_cents) AS total FROM orders GROUP BY status ORDER BY total DESC",
          why: 'Sorting by the aggregate ranks the groups themselves: shipped (32095) first, then pending (17998), then cancelled (299). ORDER BY is the last clause to run, so every computed value is available to it.',
        },
        {
          slug: 'where-group-having',
          title: 'WHERE + GROUP BY + HAVING together',
          task: "Export `query` returning each `customer` with `n`: their number of **non-cancelled** orders, keeping only customers with at least 2 such orders, ordered by `customer`.",
          sql: "SELECT customer, COUNT(*) AS n FROM orders WHERE status <> 'cancelled' GROUP BY customer HAVING COUNT(*) >= 2 ORDER BY customer",
          nudge: "Cancelled orders are removed before counting; customers with fewer than two are removed after.",
          hint: 'Row filter in WHERE, group filter in HAVING — both in one query.',
          why: "Both filters, each in its right place: WHERE removes the cancelled row before counting, HAVING drops linus whose surviving count (1) is too small. Moving the status check into HAVING would work here but would count cancelled rows first and read worse — filter rows as early as possible.",
        },
      ],
      (p) =>
        queryEx({
          slug: p.slug,
          title: p.title,
          prompt: `${p.task}\n\n${ORDERS_MD}`,
          seed: ORDERS_SEED,
          sql: p.sql,
          difficulty: 2,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    queryEx({
      slug: 'param-status-counts',
      title: 'Parameterized group filter',
      prompt: `Export \`query\` returning each \`customer\` with \`n\`: the count of their orders whose \`status\` equals a \`?\` parameter, ordered by \`customer\`. Tests run it with \`["shipped"]\` and \`["pending"]\`.\n\n${ORDERS_MD}`,
      seed: ORDERS_SEED,
      sql: 'SELECT customer, COUNT(*) AS n FROM orders WHERE status = ? GROUP BY customer ORDER BY customer',
      paramSets: [['shipped'], ['pending']],
      difficulty: 2,
      hints: ['The parameter belongs in the WHERE clause; grouping is unchanged.', "SELECT customer, COUNT(*) AS n FROM orders WHERE status = ? GROUP BY customer ORDER BY customer"],
      explanation:
        'Parameters and grouping compose without ceremony: the placeholder filters rows, then the buckets form from whatever survives. Note the result only contains customers who have at least one matching order — groups are built from rows, so "zero rows" means "no group".',
    }),
    queryEx({
      slug: 'param-having-threshold',
      title: 'Parameterized HAVING',
      prompt: `Export \`query\` returning each \`customer\` and \`total\` (sum of \`total_cents\`), keeping only customers whose total is **at least** a \`?\` parameter, ordered by \`customer\`. Tests run it with \`[10000]\` and \`[30000]\`.\n\n${ORDERS_MD}`,
      seed: ORDERS_SEED,
      sql: 'SELECT customer, SUM(total_cents) AS total FROM orders GROUP BY customer HAVING SUM(total_cents) >= ? ORDER BY customer',
      paramSets: [[10000], [30000]],
      difficulty: 2,
      hints: ['Placeholders work in HAVING exactly as they do in WHERE.', "SELECT customer, SUM(total_cents) AS total FROM orders GROUP BY customer HAVING SUM(total_cents) >= ? ORDER BY customer"],
      explanation:
        'A `?` can stand anywhere a value can — including the group-filter threshold in HAVING. At 10000 both ada and grace qualify; at 30000 only ada does. Same query, slider-controlled.',
    }),
    queryEx({
      slug: 'challenge-top-spender',
      title: 'Challenge: top spender',
      prompt: `Export \`query\` returning exactly **one row** — the customer who has spent the most across all their orders — with columns \`customer\` and \`total\` (sum of \`total_cents\`).\n\n${ORDERS_MD}`,
      seed: ORDERS_SEED,
      sql: 'SELECT customer, SUM(total_cents) AS total FROM orders GROUP BY customer ORDER BY total DESC LIMIT 1',
      difficulty: 3,
      hints: [
        'Group, sum, sort descending by the sum… then keep only the first row.',
        'ORDER BY total DESC LIMIT 1 — the "top N" idiom applied to groups.',
      ],
      explanation:
        'The full pipeline: GROUP BY buckets the 8 orders into 3 customers, SUM folds each bucket, ORDER BY ranks the groups by their aggregate, and LIMIT 1 keeps the winner (ada, 33997). Sort-then-limit works on grouped results exactly as it does on raw rows — the leaderboard query in every app.',
    }),
  ]
);
