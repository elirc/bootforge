import { lesson, quiz, variants } from '../_lib.mjs';
import { queryEx, REVENUE_SEED, REVENUE_MD, SALES_SEED, SALES_MD } from './_sql.mjs';

export default lesson(
  'conditional-aggregation',
  'Conditional Aggregation',
  `
## One pass, many answers

A report that needs "shipped revenue AND pending revenue, per region" does not need two queries — it needs one scan with a condition **inside** each aggregate:

\`\`\`sql
SELECT region,
       SUM(CASE WHEN status = 'shipped' THEN total_cents ELSE 0 END) AS shipped_cents,
       SUM(CASE WHEN status = 'pending' THEN total_cents ELSE 0 END) AS pending_cents
FROM orders
GROUP BY region
ORDER BY region;
\`\`\`

Walk the first SUM for one north row at a time: a shipped order contributes its \`total_cents\`; anything else contributes 0. The CASE expression is evaluated **per row, before aggregation**, so each SUM sees a filtered-then-folded column of numbers. Stack as many of these as you like — each one is an independent mini-filter — and you have pivoted a tall status column into wide report columns in a single pass.

Two refinements matter. For **AVG and COUNT**, prefer \`ELSE NULL\` (or just omit ELSE — that is the default): \`AVG(CASE WHEN status='shipped' THEN total_cents END)\` averages only shipped orders, because aggregates skip NULLs, while \`ELSE 0\` would wrongly drag the average down. And modern SQLite supports the cleaner standard spelling: \`COUNT(*) FILTER (WHERE status = 'shipped')\`.

### Common mistakes

- \`ELSE 0\` inside AVG — zeros are *data* to AVG, NULLs are *absence*. This one silently corrupts dashboards.
- Forgetting that \`SUM(CASE ... THEN 1 ELSE 0 END)\` and \`COUNT(CASE ... THEN 1 END)\` both count matches — but \`COUNT(CASE ... THEN 1 ELSE 0 END)\` counts **every** row, because 0 is not NULL.
- Pivoting with CASE when a plain \`GROUP BY status\` (tall format) was all the consumer needed.
`,
  [
    quiz({
      slug: 'quiz-else-null-avg',
      prompt:
        "What is the difference between `AVG(CASE WHEN status='shipped' THEN total_cents ELSE 0 END)` and `AVG(CASE WHEN status='shipped' THEN total_cents END)`?",
      options: [
        'ELSE 0 averages a zero for every non-shipped order; without ELSE those rows are NULL and AVG skips them',
        'They are identical because AVG ignores zeros',
        'The second is a syntax error in SQLite, because a CASE expression inside an aggregate must have an ELSE branch',
        'ELSE 0 is faster but equally correct',
      ],
      answer: 0,
      skills: ['sql-aggregation'],
      explanation:
        'Aggregates skip NULLs but dutifully include zeros. With ELSE 0, a region with 1 shipped order at 1000 and 3 pending orders averages 250 instead of 1000. Omitting ELSE (default NULL) makes the CASE act as a filter; ELSE 0 makes it act as a substitution. For SUM the two happen to agree — for AVG, COUNT, MIN they absolutely do not.',
    }),
    quiz({
      slug: 'quiz-count-case',
      prompt: 'Which expressions correctly count only the shipped orders in a group?',
      options: [
        "`SUM(CASE WHEN status='shipped' THEN 1 ELSE 0 END)`, `COUNT(CASE WHEN status='shipped' THEN 1 END)` and `COUNT(*) FILTER (WHERE status='shipped')`",
        "Only `COUNT(status = 'shipped')`",
        "`COUNT(CASE WHEN status='shipped' THEN 1 ELSE 0 END)` and `COUNT(status = 'shipped')`: COUNT skips every row where its argument is 0 or false, so both count only shipped orders",
        'None — you must use a WHERE clause and a separate query',
      ],
      answer: 0,
      skills: ['sql-aggregation'],
      explanation:
        'Summing 1-or-0, counting non-NULLs, and the standard FILTER clause are three spellings of the same conditional count. The trap is COUNT with ELSE 0: COUNT counts anything non-NULL, and 0 is non-NULL, so it counts every row in the group. `COUNT(status = \'shipped\')` has the same problem: the comparison yields 0 or 1, never NULL, for every row with a status.',
    }),
    ...variants(
      [
        {
          slug: 'shipped-vs-pending',
          title: 'Shipped vs pending columns',
          seed: 'revenue',
          task: "Export `query` returning each `region` with `shipped_cents` and `pending_cents` — SUM of `total_cents` over that region's shipped and pending orders respectively (0 when none) — ordered by `region`.",
          sql: "SELECT region, SUM(CASE WHEN status = 'shipped' THEN total_cents ELSE 0 END) AS shipped_cents, SUM(CASE WHEN status = 'pending' THEN total_cents ELSE 0 END) AS pending_cents FROM orders GROUP BY region ORDER BY region",
          hint: 'Two SUMs, each wrapping a CASE that passes total_cents through or contributes 0.',
          why: 'Each SUM applies its own row-level filter, so one scan produces both columns: north 27996/15999, south 13998/1999, west 99/3499. Without CASE this takes two queries and a join — the pivot pattern collapses that to one pass.',
        },
        {
          slug: 'status-counts-wide',
          title: 'Status counts, wide format',
          seed: 'revenue',
          task: 'Export `query` returning each `customer` with `shipped_n` and `pending_n` — how many of their orders have each status — ordered by `customer`.',
          sql: "SELECT customer, SUM(CASE WHEN status = 'shipped' THEN 1 ELSE 0 END) AS shipped_n, SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_n FROM orders GROUP BY customer ORDER BY customer",
          hint: 'Counting is summing 1s: CASE ... THEN 1 ELSE 0.',
          why: 'SUM of an indicator column is a conditional count: ada 3 shipped / 1 pending, linus 1 / 1. This 1-or-0 trick generalizes to any predicate — weekend orders, big orders, first-time orders — one column each.',
        },
        {
          slug: 'filter-clause',
          title: 'The FILTER clause',
          seed: 'revenue',
          task: "Export `query` returning each `region` with `n_shipped` — using SQLite's `COUNT(*) FILTER (WHERE status = 'shipped')` syntax — and `n_total` (plain COUNT(*)), ordered by `region`.",
          sql: "SELECT region, COUNT(*) FILTER (WHERE status = 'shipped') AS n_shipped, COUNT(*) AS n_total FROM orders GROUP BY region ORDER BY region",
          hint: "The FILTER clause attaches directly to the aggregate: COUNT(*) FILTER (WHERE ...).",
          why: 'FILTER is the standard-SQL spelling of a conditional aggregate — same semantics as the CASE trick, more declarative to read. Side by side with the unfiltered COUNT it shows each region\'s shipped share: north 4 of 6, south 2 of 3, west 1 of 3.',
          mustMatch: [{ re: 'FILTER\\s*\\(', msg: 'use the FILTER (WHERE ...) clause — that is the syntax being practiced' }],
        },
        {
          slug: 'shipped-pct',
          title: 'Shipped percentage',
          seed: 'revenue',
          task: 'Export `query` returning each `region` and `shipped_pct` — the percentage of its orders that shipped, as `ROUND(100.0 * shipped-count / COUNT(*), 1)` — ordered by `region`.',
          sql: "SELECT region, ROUND(100.0 * SUM(CASE WHEN status = 'shipped' THEN 1 ELSE 0 END) / COUNT(*), 1) AS shipped_pct FROM orders GROUP BY region ORDER BY region",
          hint: 'Conditional count divided by total count — multiply by 100.0 first to force REAL division.',
          why: 'Two aggregates combine in one expression: the conditional count over the plain count. The 100.0 literal promotes the division to REAL (integer division would floor everything to 0), and ROUND(...,1) pins the output: north and south 66.7, west 33.3.',
        },
        {
          slug: 'net-revenue',
          title: 'Net revenue with refunds',
          seed: 'revenue',
          task: "Export `query` returning each `region` and `net_cents` — shipped orders count **positive**, refunded orders count **negative**, everything else contributes 0 — ordered by `region`.",
          sql: "SELECT region, SUM(CASE WHEN status = 'shipped' THEN total_cents WHEN status = 'refunded' THEN -total_cents ELSE 0 END) AS net_cents FROM orders GROUP BY region ORDER BY region",
          hint: 'CASE takes multiple WHEN arms — one maps to +total_cents, one to -total_cents.',
          why: "CASE arms can transform, not just filter: refunds enter the sum negated, giving north 27996 - 5999 = 21997 in one aggregate. Encoding business rules ('refunds claw back revenue') as CASE arms keeps the logic in one visible place.",
        },
        {
          slug: 'size-buckets',
          title: 'Bucket by order size',
          seed: 'revenue',
          task: "Export `query` that buckets **all** orders into `size` = `'small'` (total_cents < 5000) or `'large'` (otherwise) and returns each bucket with `n` (COUNT), ordered by `size` **descending** (so 'small' prints after 'large').",
          sql: "SELECT CASE WHEN total_cents < 5000 THEN 'small' ELSE 'large' END AS size, COUNT(*) AS n FROM orders GROUP BY size ORDER BY size DESC",
          hint: 'The CASE lives in SELECT and the GROUP BY references its alias — groups can be computed.',
          why: 'Here CASE creates the grouping key itself rather than feeding an aggregate: rows are labeled small or large, then folded by label — 5 large, 7 small. Derived buckets (size tiers, age bands, score grades) all follow this shape.',
        },
        {
          slug: 'avg-shipped-only',
          title: 'Average of a subset',
          seed: 'revenue',
          task: "Export `query` returning each `region` and `avg_shipped_cents` — `ROUND(AVG(CASE WHEN status = 'shipped' THEN total_cents END))`, the average over shipped orders only, with non-shipped rows excluded via NULL (no ELSE!) — ordered by `region`.",
          sql: "SELECT region, ROUND(AVG(CASE WHEN status = 'shipped' THEN total_cents END)) AS avg_shipped_cents FROM orders GROUP BY region ORDER BY region",
          hint: 'Omit the ELSE arm — unmatched rows become NULL and AVG skips them.',
          why: 'The missing ELSE is the point: non-shipped rows become NULL and vanish from the average, yielding 6999 / 6999 / 99. With ELSE 0 the west average would have been 33 — a plausible-looking lie. ELSE-less CASE turns any aggregate into a filtered aggregate.',
        },
        {
          slug: 'rep-month-pivot',
          reviewOf: 'sql-advanced/aggregation/conditional-aggregation/challenge-monthly-status-matrix',
          title: 'Rep × month pivot',
          seed: 'sales',
          task: "Export `query` returning each `rep` with four columns `jan`, `feb`, `mar`, `apr` — their sales `amount` summed for months '2024-01' through '2024-04' — ordered by `rep`.",
          sql: "SELECT rep, SUM(CASE WHEN month = '2024-01' THEN amount ELSE 0 END) AS jan, SUM(CASE WHEN month = '2024-02' THEN amount ELSE 0 END) AS feb, SUM(CASE WHEN month = '2024-03' THEN amount ELSE 0 END) AS mar, SUM(CASE WHEN month = '2024-04' THEN amount ELSE 0 END) AS apr FROM sales GROUP BY rep ORDER BY rep",
          hint: 'One SUM(CASE ...) per month column — four conditional aggregates side by side.',
          why: 'This is the full pivot: the tall (rep, month, amount) table turns into a spreadsheet-shaped grid, one column per month, in a single scan. SQL has no dynamic column names, so each pivot column is written out — fine for fixed periods, a job for application code when columns are open-ended.',
        },
      ],
      (p) =>
        queryEx({
          slug: p.slug,
          title: p.title,
          prompt: `${p.task}\n\n${p.seed === 'sales' ? SALES_MD : REVENUE_MD}`,
          seed: p.seed === 'sales' ? SALES_SEED : REVENUE_SEED,
          sql: p.sql,
          difficulty: 2,
          hints: [p.hint],
          explanation: p.why,
          reviewOf: p.reviewOf,
          skills: ['sql-aggregation'],
          ...(p.mustMatch ? { mustMatch: p.mustMatch } : {}),
        })
    ),
    queryEx({
      slug: 'param-status-column',
      title: 'Parameterized status column',
      prompt: `Export \`query\` returning each \`region\` and \`matched_cents\` — the SUM of \`total_cents\` over orders whose \`status\` equals a \`?\` parameter (0 when none) — ordered by \`region\`. Tests run it with \`["shipped"]\` and \`["refunded"]\`.\n\n${REVENUE_MD}`,
      seed: REVENUE_SEED,
      sql: 'SELECT region, SUM(CASE WHEN status = ? THEN total_cents ELSE 0 END) AS matched_cents FROM orders GROUP BY region ORDER BY region',
      paramSets: [['shipped'], ['refunded']],
      difficulty: 2,
      hints: ['The placeholder sits inside the CASE condition — parameters work anywhere a literal would.'],
      explanation:
        'Binding into the CASE condition makes the pivot column itself configurable — the same prepared statement reports shipped revenue or refund exposure. Note the difference from WHERE status = ?: every region still appears, showing 0 instead of disappearing.',
      skills: ['sql-aggregation', 'injection-defense', 'sql-data/queries'],
    }),
    queryEx({
      slug: 'challenge-monthly-status-matrix',
      title: 'Challenge: monthly status matrix',
      prompt: `Export \`query\` returning one row per \`month\` (substr of \`placed_at\`) with four revenue columns — \`shipped_cents\`, \`pending_cents\`, \`refunded_cents\`, \`cancelled_cents\` — each the SUM of \`total_cents\` for that status (0 when none), ordered by \`month\`.\n\n${REVENUE_MD}`,
      seed: REVENUE_SEED,
      sql: "SELECT substr(placed_at, 1, 7) AS month, SUM(CASE WHEN status = 'shipped' THEN total_cents ELSE 0 END) AS shipped_cents, SUM(CASE WHEN status = 'pending' THEN total_cents ELSE 0 END) AS pending_cents, SUM(CASE WHEN status = 'refunded' THEN total_cents ELSE 0 END) AS refunded_cents, SUM(CASE WHEN status = 'cancelled' THEN total_cents ELSE 0 END) AS cancelled_cents FROM orders GROUP BY month ORDER BY month",
      difficulty: 3,
      hints: [
        'Derived grouping key (substr month) plus one SUM(CASE) per status.',
        'ELSE 0 is correct here — these are SUMs, and the report wants explicit zeros.',
        'February and March have no refunded or cancelled orders; your zeros come from the ELSE arm.',
      ],
      explanation:
        'The lesson in one query: a computed grouping key folds orders into months, and four independent conditional SUMs pivot the status dimension into columns — January reads 26997 / 1999 / 5999 / 299. Every month shows every column, zeros included, because ELSE 0 manufactures the value instead of relying on a group that may not exist. This is precisely the data a stacked-bar revenue chart consumes.',
      skills: ['sql-aggregation'],
    }),
  ]
);
