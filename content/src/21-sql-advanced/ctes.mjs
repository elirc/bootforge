import { lesson, quiz, variants } from '../_lib.mjs';
import { queryEx, REVENUE_SEED, REVENUE_MD, EMP_SEED, EMP_MD, CATEGORY_SEED, CATEGORY_MD } from './_sql.mjs';

export default lesson(
  'ctes',
  'WITH & Recursive CTEs',
  `
## Naming your intermediate results

A **common table expression** (CTE) is a named subquery declared up front with \`WITH\`. Same power as a derived table, read top-to-bottom instead of inside-out — and referenceable **more than once**:

\`\`\`sql
WITH spend AS (
  SELECT customer, SUM(total_cents) AS t
  FROM orders GROUP BY customer
)
SELECT customer, t FROM spend
WHERE t > (SELECT AVG(t) FROM spend);
\`\`\`

Line by line: \`WITH spend AS (...)\` computes one total per customer and names the result. The main query then uses \`spend\` twice — as the rows being filtered *and* as the source of the average — without repeating the grouping logic. Several CTEs chain with commas, each allowed to reference the previous.

A **recursive** CTE lets a query follow a chain whose length you do not know — org charts, category trees, graphs:

\`\`\`sql
WITH RECURSIVE chain(id, name, depth) AS (
  SELECT id, name, 0 FROM employees WHERE manager_id IS NULL   -- base case
  UNION ALL
  SELECT e.id, e.name, c.depth + 1                             -- recursive step
  FROM employees e JOIN chain c ON c.id = e.manager_id
)
SELECT * FROM chain;
\`\`\`

The base case seeds the result (the CEO at depth 0). The recursive step joins the table against **the rows produced so far**, emitting each employee one level below someone already found, depth + 1. It repeats until a step adds no new rows. Fixed-depth self-joins from the joins module cannot do this; recursion handles any depth.

### Common mistakes

- A recursive step that never shrinks toward "no new rows" — infinite loop. The join must walk strictly down the hierarchy.
- Using \`UNION\` instead of \`UNION ALL\` casually: UNION dedupes (useful to stop cycles, slower otherwise); know which you mean.
- Forgetting that a CTE is usually not an optimization — it is for *clarity and reuse*. Readability is the win.
`,
  [
    quiz({
      slug: 'quiz-cte-vs-subquery',
      prompt: 'What does a CTE give you that an inline derived table does not?',
      options: [
        'A name declared up front that the main query and later CTEs can reference many times, read top-down',
        'Automatic indexing of the intermediate result, so that every later reference to it becomes an index lookup',
        'The ability to modify rows',
        'Strictly faster execution in all databases',
      ],
      answer: 0,
      skills: ['sql-subqueries'],
      explanation:
        'Semantically a CTE is a named subquery. The wins are human: logic reads in execution order, the name documents intent, and one definition can be referenced twice (rows + their average) without duplication. Performance is engine-dependent — treat WITH as a clarity tool.',
    }),
    quiz({
      slug: 'quiz-recursive-anatomy',
      prompt: 'In `WITH RECURSIVE t AS (base UNION ALL step) ...`, when does the recursion stop?',
      options: [
        'When an iteration of the recursive step produces zero new rows',
        'After a fixed limit of 100 iterations',
        'When the base case is exhausted',
        'It never stops on its own; it must be cut off manually with a LIMIT clause',
      ],
      answer: 0,
      skills: ['sql-subqueries'],
      explanation:
        'The base case seeds the working set; the step runs against the newest rows repeatedly, and the whole construct terminates when a round contributes nothing. That is why the step must move strictly along the hierarchy (child of a found node) — a step that can revisit rows loops forever unless UNION deduplication or a depth guard cuts it off.',
    }),
    ...variants(
      [
        {
          slug: 'with-shipped',
          title: 'Name the filtered set',
          seed: 'revenue',
          task: "Export `query` that defines a CTE `shipped` as all orders with `status = 'shipped'`, then returns each `region` and `revenue_cents` (SUM of `total_cents`) **from the CTE**, ordered by `region`. Your query must use a WITH clause.",
          sql: "WITH shipped AS (SELECT * FROM orders WHERE status = 'shipped') SELECT region, SUM(total_cents) AS revenue_cents FROM shipped GROUP BY region ORDER BY region",
          hint: "WITH shipped AS (SELECT * FROM orders WHERE status = 'shipped') SELECT ... FROM shipped ...",
          nudge: "Name the filtered rows once in a WITH clause, then group the CTE as if it were a table.",
          extra: [
            { name: "a newly shipped order is counted", sql: "UPDATE orders SET status = 'shipped' WHERE id = 11;" },
            { name: "a new region with a shipped order gets a row", sql: "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'nina', 'east', 'shipped', 500, '2024-03-09');" },
          ],
          why: 'The CTE separates "which rows count" from "what we compute", and the main query reads like a sentence. Results match the WHERE version exactly (north 27996, south 13998, west 99) — WITH changed the shape of the code, not the answer.',
          mustMatch: [{ re: '^\\s*WITH\\b', msg: 'start the query with a WITH clause — this drill practices CTEs' }],
        },
        {
          slug: 'two-ctes-best-month',
          title: 'Chained CTEs',
          seed: 'revenue',
          task: "Export `query` with a CTE `monthly` (each `month` = substr of `placed_at`, `revenue_cents` = SUM over **shipped** orders) and a main query returning the single best row — `month`, `revenue_cents` — ordered by revenue descending (tie-break: `month` ascending), LIMIT 1. Use WITH.",
          sql: "WITH monthly AS (SELECT substr(placed_at, 1, 7) AS month, SUM(total_cents) AS revenue_cents FROM orders WHERE status = 'shipped' GROUP BY month) SELECT month, revenue_cents FROM monthly ORDER BY revenue_cents DESC, month LIMIT 1",
          hint: 'Build the monthly report in the CTE; the outer query just sorts it and takes the top row.',
          nudge: "Let the CTE produce one row per month; the outer query only has to pick the top one.",
          extra: [
            { name: "a big new shipped order makes March the best month", sql: "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'nina', 'east', 'shipped', 30000, '2024-03-09');" },
            { name: "a tie on revenue goes to the earlier month", sql: "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'nina', 'east', 'shipped', 24498, '2024-03-09');" },
          ],
          why: 'Staging the aggregation in a CTE leaves the outer query trivially simple: sort the finished report, keep one row (2024-01 at 26997). Each layer does a single comprehensible job — that layering is the entire argument for WITH.',
          mustMatch: [{ re: '^\\s*WITH\\b', msg: 'use a WITH clause — this drill practices CTEs' }],
        },
        {
          slug: 'cte-used-twice',
          title: 'One CTE, two uses',
          seed: 'revenue',
          task: 'Export `query` with a CTE `spend` (each `customer` and `t` = SUM of `total_cents` over **all** their orders) returning `customer` and `t` as `total_cents` for customers whose `t` exceeds `(SELECT AVG(t) FROM spend)`, ordered by `customer`. The CTE must be referenced twice.',
          sql: 'WITH spend AS (SELECT customer, SUM(total_cents) AS t FROM orders GROUP BY customer) SELECT customer, t AS total_cents FROM spend WHERE t > (SELECT AVG(t) FROM spend) ORDER BY customer',
          hint: 'FROM spend ... WHERE t > (SELECT AVG(t) FROM spend) — the name is reusable.',
          nudge: "Put the per-customer totals in the CTE, then read it once for the rows and once for the average.",
          extra: [
            { name: "a small new customer lowers the average", sql: "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'nina', 'east', 'refunded', 500, '2024-03-09');" },
            { name: "a big new order can lift a customer over the average", sql: "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'margaret', 'north', 'shipped', 10000, '2024-03-09');" },
          ],
          why: 'The same grouped result serves as both the candidate rows and the benchmark — with a derived table you would paste the grouping twice and hope the copies never drift apart. Only ada (36496) beats the 17472 average. Reuse without repetition is the CTE superpower.',
          mustMatch: [{ re: '^\\s*WITH\\b', msg: 'use a WITH clause — this drill practices CTEs' }],
        },
        {
          slug: 'recursive-count-to-five',
          title: 'Recursive hello world',
          seed: 'revenue',
          task: 'Export `query` using a **recursive CTE** `n(x)` to generate the integers 1 through 5, returning one column `x` in ascending order (no table needed — but SELECT FROM the CTE).',
          sql: 'WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM n WHERE x < 5) SELECT x FROM n ORDER BY x',
          hint: 'Base: SELECT 1. Step: SELECT x + 1 FROM n WHERE x < 5. The WHERE is the brake.',
          nudge: 'A recursive CTE has two parts joined by UNION ALL: a starting row, and a step that reads the CTE itself.',
          checks: [
            { name: 'the numbers come from a recursive step, not a list of literals', code: "const plan = db.prepare('EXPLAIN QUERY PLAN ' + mod.query).all().map((r) => r.detail).join(' | ');\nassert.match(plan, /RECURSIVE STEP/, 'generate the numbers with a step that reads the CTE itself; plan: ' + plan);" },
            { name: 'the CTE is named n with one column x', code: "assert.match(mod.query, /WITH\\s+RECURSIVE\\s+n\\s*\\(\\s*x\\s*\\)/i, 'declare the CTE as n(x)');" },
          ],
          why: 'The smallest possible recursion: the base emits 1, each step emits last + 1, and the WHERE x < 5 guard makes the step eventually produce nothing — termination by construction. Every real recursive query is this skeleton with a join where the +1 is.',
          mustMatch: [{ re: 'WITH\\s+RECURSIVE', msg: 'use WITH RECURSIVE — this drill practices recursion' }],
        },
        {
          slug: 'recursive-org-depth',
          title: 'Org-chart depth',
          seed: 'emp',
          task: 'Export `query` using a recursive CTE to compute every employee\'s depth in the org chart — `id`, `name`, `depth` (0 for the top, 1 for their reports, …) — ordered by `id`.',
          sql: 'WITH RECURSIVE chain(id, name, depth) AS (SELECT id, name, 0 FROM employees WHERE manager_id IS NULL UNION ALL SELECT e.id, e.name, c.depth + 1 FROM employees e JOIN chain c ON c.id = e.manager_id) SELECT id, name, depth FROM chain ORDER BY id',
          hint: 'Base: the NULL-manager row at depth 0. Step: join employees whose manager_id is an already-found id, depth + 1.',
          nudge: "Start from the employee with no manager, then repeatedly add the people who report to someone already found.",
          extra: [
            { name: "a new hire under Radia is at depth 3", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Sales', 7000, 9);" },
            { name: "a changed manager changes the depth", sql: "UPDATE employees SET manager_id = 3 WHERE id = 10;" },
          ],
          why: "The recursion walks the hierarchy breadth-first: Ada seeds depth 0; Grace, Margaret, Edsger join at 1; their reports at 2. The fixed 'grandboss' join from the joins lesson hard-coded two levels — this version follows the chain to any depth the data holds.",
          mustMatch: [{ re: 'WITH\\s+RECURSIVE', msg: 'use WITH RECURSIVE — fixed-depth self-joins are the previous lesson' }],
        },
        {
          slug: 'recursive-subtree',
          title: 'Everyone under a manager',
          seed: 'emp',
          task: "Export `query` using a recursive CTE returning the `id` and `name` of an employee **and everyone below them** (direct and indirect reports), where the root employee's name arrives as a `?` parameter, ordered by `id`. Tests run it with `[\"Grace\"]` and `[\"Margaret\"]`.",
          sql: 'WITH RECURSIVE sub(id) AS (SELECT id FROM employees WHERE name = ? UNION ALL SELECT e.id FROM employees e JOIN sub s ON e.manager_id = s.id) SELECT e.id, e.name FROM employees e JOIN sub s ON s.id = e.id ORDER BY e.id',
          hint: 'Seed the CTE with the named employee\'s id; the step collects employees whose manager_id is already in the set. Join back to employees at the end for names.',
          nudge: "The anchor row is the named employee; each step adds the employees whose manager is already in the set.",
          extra: [
            { name: "query with params [\"Edsger\"] returns the expected rows", sql: "", params: ["Edsger"] },
            { name: "a report two levels down is included", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Engineering', 7000, 10);", params: ["Grace"] },
          ],
          why: "The CTE accumulates an id set — the subtree — and the final join decorates it with names: Grace's subtree is Grace, Linus, Ken; Margaret's is Margaret, Barbara, Alan. This is the query behind 'delete a team', 'total a manager's budget', every subtree operation.",
          paramSets: [['Grace'], ['Margaret']],
          mustMatch: [{ re: 'WITH\\s+RECURSIVE', msg: 'use WITH RECURSIVE — the subtree depth is not fixed' }],
        },
        {
          slug: 'recursive-category-subtree',
          title: 'Category subtree',
          seed: 'category',
          task: "Export `query` using a recursive CTE returning the `id` and `name` of the `'Electronics'` category **and every category nested anywhere under it**, ordered by `id`.",
          sql: "WITH RECURSIVE sub(id) AS (SELECT id FROM categories WHERE name = 'Electronics' UNION ALL SELECT c.id FROM categories c JOIN sub s ON c.parent_id = s.id) SELECT c.id, c.name FROM categories c JOIN sub s ON s.id = c.id ORDER BY c.id",
          hint: 'Identical skeleton to the org subtree — parent_id plays the role of manager_id.',
          nudge: "Begin with Electronics itself, then keep adding categories whose parent is already in the set.",
          extra: [
            { name: "a category nested three levels down is included", sql: "INSERT INTO categories (id, name, parent_id) VALUES (9, 'Gaming', 4);" },
            { name: "a category moved under Home is no longer included", sql: "UPDATE categories SET parent_id = 7 WHERE id = 6;" },
          ],
          why: 'Same recursion, different domain: Electronics seeds the set, then Computers and Audio join, then Laptops and Desktops. Category trees, comment threads, file systems — one adjacency-list pattern, one recursive query shape.',
          mustMatch: [{ re: 'WITH\\s+RECURSIVE', msg: 'use WITH RECURSIVE — the tree depth is not fixed' }],
        },
        {
          slug: 'recursive-category-paths',
          reviewOf: 'sql-advanced/subqueries-ctes/ctes/challenge-chain-of-command',
          title: 'Full category paths',
          seed: 'category',
          task: "Export `query` using a recursive CTE returning every category's `id` and its full `path` from the root, segments joined with `' > '` (e.g. `All > Electronics > Computers`), ordered by `id`.",
          sql: "WITH RECURSIVE tree(id, path) AS (SELECT id, name FROM categories WHERE parent_id IS NULL UNION ALL SELECT c.id, t.path || ' > ' || c.name FROM categories c JOIN tree t ON c.parent_id = t.id) SELECT id, path FROM tree ORDER BY id",
          hint: "Carry the path as a CTE column: base is the root's name; the step appends ' > ' || child name.",
          nudge: "Carry the path along as a column: the root starts it, and each child extends its parent's path.",
          extra: [
            { name: "a deeper category gets the longer path", sql: "INSERT INTO categories (id, name, parent_id) VALUES (9, 'Gaming', 4);" },
            { name: "a renamed category changes every path below it", sql: "UPDATE categories SET name = 'Devices' WHERE id = 2;" },
          ],
          why: "Recursive CTEs can accumulate values down the walk, not just collect ids: each step extends the parent's path string, so Laptops arrives as 'All > Electronics > Computers > Laptops'. Breadcrumbs, mail-thread subjects, and directory listings are all this accumulation trick.",
          mustMatch: [{ re: 'WITH\\s+RECURSIVE', msg: 'use WITH RECURSIVE and build the path during the walk' }],
        },
      ],
      (p) =>
        queryEx({
          slug: p.slug,
          title: p.title,
          prompt: `${p.task}\n\n${p.seed === 'emp' ? EMP_MD : p.seed === 'category' ? CATEGORY_MD : REVENUE_MD}`,
          seed: p.seed === 'emp' ? EMP_SEED : p.seed === 'category' ? CATEGORY_SEED : REVENUE_SEED,
          sql: p.sql,
          difficulty: 2,
          hints: [p.nudge, p.hint].filter(Boolean),
          extra: p.extra,
          checks: p.checks,
          explanation: p.why,
          reviewOf: p.reviewOf,
          skills: ['sql-subqueries'],
          ...(p.paramSets ? { paramSets: p.paramSets } : {}),
          ...(p.mustMatch ? { mustMatch: p.mustMatch } : {}),
        })
    ),
    queryEx({
      slug: 'challenge-chain-of-command',
      title: 'Challenge: chain of command',
      prompt: `Export \`query\` using a recursive CTE returning every employee's \`id\`, \`name\`, and \`chain\` — the names from the top of the org down to them, joined with \`' > '\` (Ada's row reads \`Ada\`; Linus's reads \`Ada > Grace > Linus\`) — ordered by \`id\`.\n\n${EMP_MD}`,
      seed: EMP_SEED,
      sql: "WITH RECURSIVE walk(id, name, chain) AS (SELECT id, name, name FROM employees WHERE manager_id IS NULL UNION ALL SELECT e.id, e.name, w.chain || ' > ' || e.name FROM employees e JOIN walk w ON w.id = e.manager_id) SELECT id, name, chain FROM walk ORDER BY id",
      difficulty: 3,
      extra: [
        { name: "a new hire under Radia gets a four-name chain", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Sales', 7000, 9);" },
        { name: "a changed manager changes the chain", sql: "UPDATE employees SET manager_id = 3 WHERE id = 10;" },
      ],
      hints: [
        'Combine the org-depth walk with the path-accumulation trick from the category exercise.',
        "The base case's chain is just the CEO's own name.",
        "Step: parent's chain || ' > ' || employee's name.",
      ],
      explanation:
        "Depth walking and string accumulation compose in one CTE: the base seeds Ada with chain 'Ada', and each recursive step extends the parent's chain with the child's name, so every row carries its complete reporting line. The ORDER BY id presentation hides the breadth-first construction order — a reminder that CTE output order is unspecified until the final ORDER BY says otherwise.",
      skills: ['sql-subqueries'],
      mustMatch: [{ re: 'WITH\\s+RECURSIVE', msg: 'use WITH RECURSIVE — the chain length varies by employee' }],
    }),
  ]
);
