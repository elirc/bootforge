import { lesson, quiz, variants } from '../_lib.mjs';
import { queryEx, SALES_SEED, SALES_MD, REVENUE_SEED, REVENUE_MD, EMP_SEED, EMP_MD } from './_sql.mjs';

export default lesson(
  'window-aggregates',
  'Running Totals, LAG & Shares',
  `
## Aggregates that travel with the row

Any ordinary aggregate — SUM, AVG, COUNT, MIN, MAX — becomes a window function with an OVER clause, and what it computes depends on what you put inside:

\`\`\`sql
SELECT rep, month, amount,
       SUM(amount) OVER (PARTITION BY rep ORDER BY month) AS running
FROM sales
ORDER BY rep, month;
\`\`\`

Line by line: \`PARTITION BY rep\` gives each rep their own window. \`ORDER BY month\` inside OVER does something subtle: it turns the SUM into a **running total** — each row sums the window *up to and including itself*. Ada's months read 500 → 1300 → 1900 → 2600. Drop the ORDER BY and the same SUM becomes the **whole-partition total** (2600 on every ada row), which is how you compute a row's share: \`100.0 * amount / SUM(amount) OVER (PARTITION BY rep)\`.

Two more essentials. \`LAG(amount) OVER (PARTITION BY rep ORDER BY month)\` fetches the **previous row's** value (NULL on the first row — there is no previous month), making month-over-month deltas a subtraction. And an explicit **frame** like \`ROWS BETWEEN 1 PRECEDING AND CURRENT ROW\` restricts the window to a sliding strip — moving averages.

### Common mistakes

- Forgetting that ORDER BY inside OVER changes SUM's meaning entirely (running) versus omitting it (total). The single most-misread line in window SQL.
- Not handling LAG's NULL on each partition's first row — deltas and growth rates must expect it.
- Integer division in shares: \`amount * 100 / total\` floors; multiply by \`100.0\`.
`,
  [
    quiz({
      slug: 'quiz-order-by-in-over',
      prompt: 'What changes between `SUM(amount) OVER (PARTITION BY rep)` and `SUM(amount) OVER (PARTITION BY rep ORDER BY month)`?',
      options: [
        "Without ORDER BY each row carries the partition's grand total; with it, the sum becomes cumulative — each row totals the partition only up to itself",
        'ORDER BY merely sorts the output rows',
        'Nothing — ORDER BY inside OVER is decorative',
        'With ORDER BY the query returns one row per partition',
      ],
      answer: 0,
      skills: ['sql-window'],
      explanation:
        'ORDER BY inside OVER implicitly sets a frame from the partition start to the current row, turning a total into a running total. The output row count never changes — only the set of rows each SUM may see. Grand totals enable shares; running totals enable cumulative charts; the difference is one clause.',
    }),
    quiz({
      slug: 'quiz-lag-first-row',
      prompt: 'What does `LAG(amount) OVER (PARTITION BY rep ORDER BY month)` return on each rep\'s first month?',
      options: [
        'NULL — there is no previous row in the partition (a default can be supplied: LAG(amount, 1, 0))',
        '0 always',
        'The partition\'s last month\'s value: LAG wraps around to the end of the window when it runs off the start',
        'It throws an error',
      ],
      answer: 0,
      skills: ['sql-window'],
      explanation:
        'LAG looks one row back within the partition; the first row has nowhere to look and yields NULL, which then propagates through arithmetic (delta = amount - NULL = NULL). That NULL is honest — "no prior month" is not the same as "no change" — but LAG(amount, 1, 0) substitutes a default when the report wants one.',
    }),
    ...variants(
      [
        {
          slug: 'running-total-one-rep',
          title: 'A running total',
          seed: 'sales',
          task: "Export `query` returning `month`, `amount`, and `running` — the cumulative SUM of `amount` month by month — for **ada's rows only**, ordered by `month`.",
          sql: "SELECT month, amount, SUM(amount) OVER (ORDER BY month) AS running FROM sales WHERE rep = 'ada' ORDER BY month",
          hint: 'Filter to ada in WHERE; SUM(amount) OVER (ORDER BY month) accumulates.',
          nudge: "Filter to one rep first; the window then adds up the months in order.",
          extra: [
            { name: "a fifth month extends the running total", sql: "INSERT INTO sales (id, rep, region, month, amount) VALUES (13, 'ada', 'north', '2024-05', 100);" },
            { name: "a changed early month shifts every later total", sql: "UPDATE sales SET amount = 50 WHERE id = 1;" },
          ],
          why: 'With one rep the partition is implicit and the ORDER BY alone creates accumulation: 500, 1300, 1900, 2600. Every row keeps its own amount and gains the total-so-far — detail plus trajectory in one result, no self-join gymnastics.',
        },
        {
          slug: 'running-total-per-rep',
          title: 'Running totals for everyone',
          seed: 'sales',
          task: 'Export `query` returning `rep`, `month`, `amount`, and `running` — the cumulative SUM **within each rep** ordered by month — output ordered by `rep`, then `month`.',
          sql: 'SELECT rep, month, amount, SUM(amount) OVER (PARTITION BY rep ORDER BY month) AS running FROM sales ORDER BY rep, month',
          hint: 'Add PARTITION BY rep so each accumulation restarts.',
          nudge: "The running total must restart for each rep, so the window needs a partition as well as an order.",
          extra: [
            { name: "a new rep starts their own running total", sql: "INSERT INTO sales (id, rep, region, month, amount) VALUES (13, 'nina', 'south', '2024-02', 300);" },
            { name: "a changed early month shifts only that rep's totals", sql: "UPDATE sales SET amount = 50 WHERE id = 2;" },
          ],
          why: 'PARTITION BY resets the accumulator per rep: ada climbs to 2600, grace to 2750, linus to 2350, independently. One query produces every rep\'s cumulative curve — the loop you would write in JavaScript is implicit in the window.',
        },
        {
          slug: 'share-of-rep-total',
          title: 'Share of each rep\'s year',
          seed: 'sales',
          task: "Export `query` returning `rep`, `month`, and `pct` — the month's share of that rep's total, `ROUND(100.0 * amount / SUM(amount) OVER (PARTITION BY rep), 1)` — ordered by `rep`, then `month`.",
          sql: 'SELECT rep, month, ROUND(100.0 * amount / SUM(amount) OVER (PARTITION BY rep), 1) AS pct FROM sales ORDER BY rep, month',
          hint: 'No ORDER BY inside OVER here — you want the whole-partition total as the denominator.',
          nudge: "The denominator is the rep's whole total, the same for every one of their rows.",
          extra: [
            { name: "a changed month changes every share of that rep", sql: "UPDATE sales SET amount = 1100 WHERE id = 1;" },
            { name: "a rep with a single month has a 100.0 share", sql: "INSERT INTO sales (id, rep, region, month, amount) VALUES (13, 'nina', 'south', '2024-02', 300);" },
          ],
          why: 'The denominator is the partition grand total (no ORDER BY in the OVER), so each row divides by its rep\'s 2600/2750/2350 — ada\'s February is 30.8% of her year. This row-over-its-group-total division is impossible in one pass with GROUP BY, and routine with windows.',
        },
        {
          slug: 'mom-delta',
          reviewOf: 'sql-advanced/window-functions/window-aggregates/challenge-growth-rate',
          title: 'Month-over-month delta',
          seed: 'sales',
          task: 'Export `query` returning `rep`, `month`, `amount`, and `delta` — this month\'s amount minus the **previous** month\'s (NULL for each rep\'s first month) via `LAG` — ordered by `rep`, then `month`.',
          sql: 'SELECT rep, month, amount, amount - LAG(amount) OVER (PARTITION BY rep ORDER BY month) AS delta FROM sales ORDER BY rep, month',
          hint: 'delta = amount - LAG(amount) OVER (PARTITION BY rep ORDER BY month).',
          nudge: "LAG reads a value from the previous row of the same window; subtract it from this row's amount.",
          extra: [
            { name: "a fifth month gets a delta against April", sql: "INSERT INTO sales (id, rep, region, month, amount) VALUES (13, 'grace', 'south', '2024-05', 400);" },
            { name: "a rep with a single month has a NULL delta", sql: "INSERT INTO sales (id, rep, region, month, amount) VALUES (13, 'nina', 'south', '2024-02', 300);" },
          ],
          why: 'LAG reaches one row back along the window order, so the subtraction happens inside a single row — ada\'s February shows +300, her March −200. First months show NULL, correctly: January has no predecessor, and pretending the delta is 0 would fabricate a flat month.',
        },
        {
          slug: 'lead-next-month',
          title: 'Peeking ahead with LEAD',
          seed: 'sales',
          task: "Export `query` returning `rep`, `month`, `amount`, and `next_amount` — the **following** month's amount via `LEAD` (NULL on each rep's last month) — ordered by `rep`, then `month`.",
          sql: 'SELECT rep, month, amount, LEAD(amount) OVER (PARTITION BY rep ORDER BY month) AS next_amount FROM sales ORDER BY rep, month',
          hint: 'LEAD is LAG\'s mirror — it looks one row forward.',
          why: 'LEAD looks forward where LAG looks back; each row pairs its amount with the next month\'s, NULL at the partition\'s end. "Did the customer order again next month?", churn flags, and gap detection are all LEAD comparisons.',
        },
        {
          slug: 'moving-average',
          title: 'Two-month moving average',
          seed: 'sales',
          task: 'Export `query` returning `rep`, `month`, `amount`, and `avg2` — `ROUND(AVG(amount) OVER (PARTITION BY rep ORDER BY month ROWS BETWEEN 1 PRECEDING AND CURRENT ROW), 1)`, the average of this month and the previous one — ordered by `rep`, then `month`.',
          sql: 'SELECT rep, month, amount, ROUND(AVG(amount) OVER (PARTITION BY rep ORDER BY month ROWS BETWEEN 1 PRECEDING AND CURRENT ROW), 1) AS avg2 FROM sales ORDER BY rep, month',
          hint: 'The frame clause ROWS BETWEEN 1 PRECEDING AND CURRENT ROW restricts the window to a sliding pair.',
          nudge: "The window is per rep, in month order, but only two rows wide.",
          extra: [
            { name: "a changed month affects its own and the next average", sql: "UPDATE sales SET amount = 0 WHERE id = 4;" },
            { name: "a rep's first month averages only itself", sql: "INSERT INTO sales (id, rep, region, month, amount) VALUES (13, 'nina', 'south', '2024-02', 301);" },
          ],
          why: 'The explicit frame overrides the default start-to-current window with a two-row sliding strip, smoothing ada\'s 500-800-600-700 into 500, 650, 700, 650. On each partition\'s first row the frame simply contains one row — the average of one value — with no special-casing needed.',
        },
        {
          slug: 'record-so-far',
          title: 'Personal best so far',
          seed: 'sales',
          task: 'Export `query` returning `rep`, `month`, `amount`, and `best_so_far` — the running MAX of `amount` within the rep up to that month — ordered by `rep`, then `month`.',
          sql: 'SELECT rep, month, amount, MAX(amount) OVER (PARTITION BY rep ORDER BY month) AS best_so_far FROM sales ORDER BY rep, month',
          hint: 'MAX works as a running aggregate exactly like SUM did.',
          why: 'Any aggregate accumulates under an ordered window: linus\'s best_so_far steps 300 → 900 → 900 → 950, flagging his record months wherever amount equals best_so_far. High-water marks, personal bests, and peak trackers are MAX plus ORDER BY in the OVER.',
        },
        {
          slug: 'cumulative-order-count',
          title: 'Cumulative order count',
          seed: 'revenue',
          task: "Export `query` returning `customer`, `placed_at`, and `nth` — which number order this is for that customer (1st, 2nd, …) as a cumulative `COUNT(*)` ordered by `placed_at` — output ordered by `customer`, then `placed_at`.",
          sql: 'SELECT customer, placed_at, COUNT(*) OVER (PARTITION BY customer ORDER BY placed_at) AS nth FROM orders ORDER BY customer, placed_at',
          hint: 'COUNT(*) OVER (PARTITION BY customer ORDER BY placed_at) — counting is summing ones.',
          nudge: "Number each customer's orders by date with a running count that restarts per customer.",
          extra: [
            { name: "a new early order renumbers the later ones", sql: "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'grace', 'south', 'pending', 500, '2024-01-01');" },
            { name: "a new customer starts at 1", sql: "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'nina', 'east', 'refunded', 500, '2024-03-09');" },
          ],
          why: 'A running COUNT numbers each customer\'s orders chronologically — ada\'s fourth order is visibly her fourth. It looks like ROW_NUMBER and here equals it; they diverge on ties, where a running COUNT gives tied rows the same value and ROW_NUMBER forces distinct ones.',
        },
        {
          slug: 'salary-vs-dept-avg',
          title: 'Salary against the room',
          seed: 'emp',
          task: "Export `query` returning every employee's `name`, `department`, `salary`, and `dept_avg` — `ROUND(AVG(salary) OVER (PARTITION BY department), 1)` — ordered by `id`.",
          sql: 'SELECT name, department, salary, ROUND(AVG(salary) OVER (PARTITION BY department), 1) AS dept_avg FROM employees ORDER BY id',
          hint: 'A partitioned AVG with no ORDER BY — every row carries its department\'s average.',
          nudge: "An AVG with OVER keeps every row and attaches the group's average to it.",
          extra: [
            { name: "a raise changes the average of that department only", sql: "UPDATE employees SET salary = 10000 WHERE id = 5;" },
            { name: "a transfer changes both departments' averages", sql: "UPDATE employees SET department = 'Data' WHERE id = 10;" },
          ],
          why: 'This is the no-collapse replacement for the correlated subquery two lessons ago: each row keeps its identity and gains the department average (Engineering 8750.0, Data 8000.0, Sales 6566.7) computed once per partition rather than once per row. Same numbers, cleaner plan, every employee still visible.',
        },
      ],
      (p) =>
        queryEx({
          slug: p.slug,
          title: p.title,
          prompt: `${p.task}\n\n${p.seed === 'revenue' ? REVENUE_MD : p.seed === 'emp' ? EMP_MD : SALES_MD}`,
          seed: p.seed === 'revenue' ? REVENUE_SEED : p.seed === 'emp' ? EMP_SEED : SALES_SEED,
          sql: p.sql,
          difficulty: 2,
          hints: [p.nudge, p.hint].filter(Boolean),
          extra: p.extra,
          explanation: p.why,
          reviewOf: p.reviewOf,
          skills: ['sql-window'],
        })
    ),
    queryEx({
      slug: 'param-running-region',
      title: 'Parameterized cumulative revenue',
      prompt: `Export \`query\` returning \`placed_at\`, \`total_cents\`, and \`running_cents\` — the cumulative SUM of \`total_cents\` by \`placed_at\` — for all orders in the region given by a \`?\` parameter, ordered by \`placed_at\`. Tests run it with \`["north"]\` and \`["west"]\`.\n\n${REVENUE_MD}`,
      seed: REVENUE_SEED,
      sql: 'SELECT placed_at, total_cents, SUM(total_cents) OVER (ORDER BY placed_at) AS running_cents FROM orders WHERE region = ? ORDER BY placed_at',
      paramSets: [['north'], ['west']],
      difficulty: 2,
      extra: [
        { name: "query with params [\"south\"] returns the expected rows", sql: "", params: ["south"] },
      ],
      hints: ["Filter the rows to the region first, then let a window add up total_cents in date order.", 'WHERE filters the partition\'s raw material before the window ever sees it.'],
      explanation:
        'WHERE runs before window functions, so the parameter trims the row set and the running SUM accumulates only the chosen region — north climbs to 49994 across six orders, west to 3897 across three. Filtering feeds the window; the window never filters.',
      skills: ['sql-window', 'injection-defense', 'sql-data/queries'],
    }),
    queryEx({
      slug: 'challenge-growth-rate',
      title: 'Challenge: month-over-month growth',
      prompt: `Export \`query\` combining a CTE and a window: first total **all reps'** sales per \`month\`, then return \`month\`, \`total\`, and \`growth_pct\` — the percentage change from the previous month, \`ROUND(100.0 * (total - LAG(total) OVER (ORDER BY month)) / LAG(total) OVER (ORDER BY month), 1)\` (NULL for the first month) — ordered by \`month\`.\n\n${SALES_MD}`,
      seed: SALES_SEED,
      sql: 'WITH monthly AS (SELECT month, SUM(amount) AS total FROM sales GROUP BY month) SELECT month, total, ROUND(100.0 * (total - LAG(total) OVER (ORDER BY month)) / LAG(total) OVER (ORDER BY month), 1) AS growth_pct FROM monthly ORDER BY month',
      difficulty: 3,
      extra: [
        { name: "a bigger April changes the last growth rate", sql: "INSERT INTO sales (id, rep, region, month, amount) VALUES (13, 'nina', 'south', '2024-04', 700);" },
        { name: "a fifth month gets a growth rate against April", sql: "INSERT INTO sales (id, rep, region, month, amount) VALUES (13, 'nina', 'south', '2024-05', 1150);" },
      ],
      hints: [
        'Two stages: GROUP BY builds monthly totals, the window compares consecutive totals — stage them with a CTE.',
        'LAG(total) OVER (ORDER BY month) appears twice: once in the numerator\'s difference, once as the denominator.',
        'January\'s growth is NULL (no prior month) — let the LAG NULL propagate.',
      ],
      explanation:
        'GROUP BY and window functions operate at different grains, and the CTE is the seam between them: monthly collapses 12 rows to 4 totals (1500, 2100, 1800, 2300), then LAG walks that series to yield 40.0, −14.3, 27.8 — with January honestly NULL. Aggregate first, window second, staged by a CTE: that three-step is the skeleton of nearly every trend report.',
      skills: ['sql-window', 'sql-aggregation'],
      mustMatch: [{ re: '^\\s*WITH\\b', msg: 'stage the monthly totals in a CTE first' }],
    }),
  ]
);
