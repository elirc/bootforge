import { lesson, quiz, variants } from '../_lib.mjs';
import { queryEx, EMP_SEED, EMP_MD, REVENUE_SEED, REVENUE_MD, SHOP_SEED, SHOP_MD } from './_sql.mjs';

export default lesson(
  'subqueries',
  'Scalar, Correlated & Derived',
  `
## Queries inside queries

A subquery is a SELECT used where a value, a list, or a table is expected. Three distinct species, by what they produce:

**Scalar** — one row, one column, usable anywhere a single value fits:

\`\`\`sql
SELECT name, salary
FROM employees
WHERE salary > (SELECT AVG(salary) FROM employees);
\`\`\`

The inner query runs once, yields one number (the company average, 7870 here), and the outer WHERE compares each row against it. Line by line: compute the average; scan employees; keep rows above it.

**Correlated** — the subquery references the outer row, so it conceptually re-runs **per row**:

\`\`\`sql
SELECT e.name FROM employees e
WHERE e.salary > (SELECT AVG(d.salary) FROM employees d
                  WHERE d.department = e.department);
\`\`\`

For each employee \`e\`, the inner query computes *their own department's* average. The correlation is \`e.department\` leaking inside. This answers per-row questions a plain scalar never could.

**Derived table** — a subquery in FROM acts as a temporary table: aggregate the aggregate, as in \`SELECT AVG(t) FROM (SELECT SUM(total_cents) AS t FROM orders GROUP BY customer)\`.

### Common mistakes

- A "scalar" subquery that can return multiple rows — SQLite quietly uses the first, which depends on unspecified ordering. Guarantee one row (aggregate, or LIMIT 1 with ORDER BY).
- Correlating on the wrong alias — \`WHERE d.department = d.department\` is always true and silently computes the global average.
- Using IN where EXISTS reads better and NULLs cannot bite (the NOT IN trap from the anti-join lesson applies to plain IN's negation only, but EXISTS is the safer habit).
`,
  [
    quiz({
      slug: 'quiz-scalar-vs-correlated',
      prompt: 'What makes a subquery "correlated"?',
      options: [
        'It references a column of the outer query, so its result can differ for every outer row — a plain scalar subquery runs once and yields one constant',
        'It appears in the FROM clause',
        'It returns more than one column',
        'It uses an aggregate function',
      ],
      answer: 0,
      skills: ['sql-subqueries'],
      explanation:
        'The defining feature is the reference to the outer row (e.department inside the inner query). Logically the inner query re-executes per outer row — engines optimize, but the semantics are per-row. An uncorrelated subquery is a constant computed once.',
    }),
    quiz({
      slug: 'quiz-multirow-scalar',
      prompt:
        'A subquery used as a scalar — `WHERE salary > (SELECT salary FROM employees WHERE department = ?)` — matches 4 rows. What does SQLite do?',
      options: [
        "It silently uses the first row the inner query happens to produce, so the result is effectively arbitrary",
        'Throws "subquery returned more than one row" like PostgreSQL',
        'Compares against the maximum of the four values',
        'It compares against all four values and keeps the rows that beat any one of them, exactly like an ANY comparison',
      ],
      answer: 0,
      skills: ['sql-subqueries'],
      explanation:
        'SQLite takes the first row of a multi-row scalar subquery without complaint, and with no ORDER BY that row is arbitrary — a nondeterminism bug that tests may never catch. Make scalars provably single-row: aggregate (MAX, AVG), or ORDER BY + LIMIT 1. To compare against a set, say so: IN, EXISTS, or > (SELECT MAX(...)).',
    }),
    ...variants(
      [
        {
          slug: 'above-company-avg',
          title: 'Above the company average',
          seed: 'emp',
          task: 'Export `query` returning the `name` and `salary` of every employee earning **more than the company-wide average salary**, ordered by `id`.',
          sql: 'SELECT name, salary FROM employees WHERE salary > (SELECT AVG(salary) FROM employees) ORDER BY id',
          hint: 'The company average is one number — a scalar subquery in WHERE.',
          nudge: "Compute the company average once, then compare every salary against that one number.",
          extra: [
            { name: "a new top salary raises the average", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Sales', 20000, 1);" },
            { name: "the average is recomputed from the rows that exist", sql: "DELETE FROM employees WHERE department = 'Engineering';" },
          ],
          why: 'The inner SELECT AVG runs once, producing 7870; the outer scan compares each salary to that constant. Four clear the bar: Ada, Grace, Linus, Margaret. You cannot write this with a plain WHERE because the threshold is itself computed from the data.',
        },
        {
          slug: 'gap-to-top',
          title: 'Gap to the top salary',
          seed: 'emp',
          task: 'Export `query` returning every employee\'s `name`, `salary`, and `gap` — how far below the **maximum** salary they sit (`max - salary`) — ordered by `id`.',
          sql: 'SELECT name, salary, (SELECT MAX(salary) FROM employees) - salary AS gap FROM employees ORDER BY id',
          hint: 'A scalar subquery can sit inside an arithmetic expression in SELECT.',
          nudge: "The maximum is one number for the whole table; subtract each salary from it.",
          extra: [
            { name: "a new top salary widens every gap", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Sales', 20000, 1);" },
            { name: "when the top earner takes a cut, the next salary becomes the maximum", sql: "UPDATE employees SET salary = 9000 WHERE id = 1;" },
          ],
          why: 'Scalar subqueries are expressions: (SELECT MAX(...)) - salary computes per row against the single computed ceiling of 9500. Ada shows 0, Donald and Radia 3100. The next module shows the window-function spelling of the same idea.',
        },
        {
          slug: 'manager-in-engineering',
          title: 'Managed from Engineering',
          seed: 'emp',
          task: "Export `query` returning the `name` of every employee whose **manager works in Engineering**, using `IN` with a subquery, ordered by `id`.",
          sql: "SELECT name FROM employees WHERE manager_id IN (SELECT id FROM employees WHERE department = 'Engineering') ORDER BY id",
          hint: "The subquery collects Engineering ids; the outer WHERE tests manager_id membership.",
          nudge: "First collect the ids of the Engineering employees, then keep the rows whose manager_id is one of them.",
          extra: [
            { name: "a manager who leaves Engineering stops counting", sql: "UPDATE employees SET department = 'Data' WHERE id = 1;" },
            { name: "a new report under Linus is listed", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Sales', 7000, 3);" },
          ],
          why: 'IN compares against a whole column of results: the inner query yields the Engineering ids (1, 2, 3, 10), and any employee whose manager_id is among them qualifies — Grace, Linus, Margaret, Edsger, Ken. A join would also work; IN states the membership question directly.',
          mustMatch: [{ re: '\\bIN\\s*\\(', msg: 'use IN with a subquery — that is the form being practiced' }],
        },
        {
          slug: 'above-dept-avg',
          reviewOf: 'sql-advanced/subqueries-ctes/subqueries/challenge-dept-top-earners',
          title: 'Above their own department average',
          seed: 'emp',
          task: "Export `query` returning the `name` and `department` of every employee earning **more than their own department's average**, ordered by `id`.",
          sql: 'SELECT e.name, e.department FROM employees e WHERE e.salary > (SELECT AVG(d.salary) FROM employees d WHERE d.department = e.department) ORDER BY e.id',
          hint: 'Correlate: the inner AVG is restricted to d.department = e.department.',
          nudge: "The average to beat changes with each row's department, so the inner query must refer to the outer row.",
          extra: [
            { name: "a raise lifts a department average and can add a member above it", sql: "UPDATE employees SET salary = 6900 WHERE id = 8;" },
            { name: "a new high earner changes the Data average", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Data', 10000, 4);" },
          ],
          why: "The correlation e.department makes the threshold per-row: engineers are measured against 8750, Data against 8000, Sales against 6566.67. Ada, Linus, Margaret, and Edsger beat their own rooms. A scalar 7870 would have given a different (wrong) answer for Edsger.",
        },
        {
          slug: 'exists-managers',
          title: 'Who manages anyone?',
          seed: 'emp',
          task: 'Export `query` returning the `name` of every employee that **at least one other employee reports to**, using `EXISTS`, ordered by `id`.',
          sql: 'SELECT e.name FROM employees e WHERE EXISTS (SELECT 1 FROM employees r WHERE r.manager_id = e.id) ORDER BY e.id',
          hint: 'EXISTS (SELECT 1 FROM employees r WHERE r.manager_id = e.id).',
          nudge: "For each employee ask whether any row names them in manager_id.",
          extra: [
            { name: "a new report under Barbara makes her a manager", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Data', 7000, 5);" },
            { name: "moving Edsger's reports away removes him", sql: "UPDATE employees SET manager_id = 1 WHERE id IN (8, 9);" },
          ],
          why: 'EXISTS asks only "is there at least one such row?" and stops at the first hit — the positive twin of the NOT EXISTS anti-join. Ada, Grace, Margaret, and Edsger have reports. DISTINCT after a join would find the same names; EXISTS says it without row multiplication.',
          mustMatch: [{ re: '\\bEXISTS\\s*\\(', msg: 'use EXISTS — that is the idiom being practiced' }],
        },
        {
          slug: 'avg-customer-spend',
          title: 'Aggregate of an aggregate',
          seed: 'revenue',
          task: 'Export `query` returning a single row with one column `avg_spend_cents` — the **average across customers of each customer\'s total** `total_cents` (all statuses). You need a derived table: group per customer first, then average those sums.',
          sql: 'SELECT AVG(t) AS avg_spend_cents FROM (SELECT SUM(total_cents) AS t FROM orders GROUP BY customer)',
          hint: 'AVG(SUM(...)) is illegal — nest instead: SELECT AVG(t) FROM (SELECT SUM(...) AS t ... GROUP BY customer).',
          nudge: "This is an average of per-customer totals, not of single orders, so build the totals first.",
          extra: [
            { name: "a new customer changes the average", sql: "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'nina', 'east', 'refunded', 500, '2024-03-09');" },
            { name: "merging two customers leaves three totals to average", sql: "UPDATE orders SET customer = 'ada' WHERE customer = 'linus';" },
          ],
          why: 'Aggregates cannot nest directly, so the inner query materializes one total per customer (36496, 15997, 3897, 13498) as a derived table, and the outer AVG folds those four into 17472. "Aggregate the aggregate" always means a subquery in FROM (or a CTE).',
        },
        {
          slug: 'big-spenders-derived',
          title: 'Customers above the customer average',
          seed: 'revenue',
          task: 'Export `query` returning each `customer` and `total_cents` (their SUM over all orders) for customers whose total exceeds the **average customer total**, ordered by `customer`.',
          sql: 'SELECT customer, SUM(total_cents) AS total_cents FROM orders GROUP BY customer HAVING SUM(total_cents) > (SELECT AVG(t) FROM (SELECT SUM(total_cents) AS t FROM orders GROUP BY customer)) ORDER BY customer',
          hint: 'The previous exercise\'s derived-table average becomes the HAVING threshold.',
          nudge: "Two levels: each customer's total, and the average of those totals as the bar to clear.",
          extra: [
            { name: "a small new customer lowers the bar", sql: "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'nina', 'east', 'refunded', 500, '2024-03-09');" },
            { name: "a big new order can lift a customer over the bar", sql: "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'margaret', 'north', 'shipped', 10000, '2024-03-09');" },
          ],
          why: 'Subqueries compose: the double-nested average (17472) plugs straight into HAVING, and only ada (36496) clears it. Note the two layers answer different grains — inner per customer, outer across customers — which is exactly why one flat query cannot express this.',
        },
        {
          slug: 'orders-above-month-avg',
          title: 'Orders above their month\'s average',
          seed: 'revenue',
          task: "Export `query` returning the `id`, `customer`, and `total_cents` of every order whose `total_cents` is **greater than the average of all orders placed in the same month** (same `substr(placed_at, 1, 7)`), ordered by `id`.",
          sql: 'SELECT o.id, o.customer, o.total_cents FROM orders o WHERE o.total_cents > (SELECT AVG(m.total_cents) FROM orders m WHERE substr(m.placed_at, 1, 7) = substr(o.placed_at, 1, 7)) ORDER BY o.id',
          hint: 'Correlate on the computed month: substr(m.placed_at,1,7) = substr(o.placed_at,1,7).',
          nudge: "Each order is compared with the average of its own month, so the inner query filters on the outer row's month.",
          extra: [
            { name: "one huge order lifts its month average", sql: "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'nina', 'east', 'pending', 100000, '2024-03-09');" },
            { name: "an order moved to another month changes both months", sql: "UPDATE orders SET placed_at = '2024-02-28' WHERE id = 3;" },
          ],
          why: 'Correlation works on expressions, not just raw columns — each order is compared to its own month\'s average (Jan ≈5882, Feb 7149, Mar 2999). Six orders beat their month: ids 3, 5, 6, 7, 10, 11. "Above its own group\'s average" is the signature use case for correlated subqueries.',
        },
        {
          slug: 'pricier-than-category',
          title: 'Pricier than the category',
          seed: 'shop',
          task: "Export `query` returning the `name` and `price_cents` of every product priced **above its own category's average price**, ordered by product `id`.",
          sql: 'SELECT p.name, p.price_cents FROM products p WHERE p.price_cents > (SELECT AVG(c.price_cents) FROM products c WHERE c.category = p.category) ORDER BY p.id',
          hint: 'Same shape as above-department-average, aimed at products.category.',
          nudge: "The bar is the average price of the product's own category, recomputed per row.",
          extra: [
            { name: "a new expensive product lifts its category average", sql: "INSERT INTO products (id, name, category, price_cents) VALUES (7, 'Monitor', 'electronics', 19999);" },
            { name: "a product moved to another category changes both averages", sql: "UPDATE products SET category = 'office' WHERE id = 4;" },
          ],
          why: 'One correlated comparison finds each category\'s upper half: Keyboard beats the 3499 electronics average, Desk beats furniture\'s 10999, Notebook beats office\'s 199. Learn the shape once — "row beats its group\'s aggregate" — and it transfers across every schema.',
        },
        {
          slug: 'no-cancelled-customers',
          title: 'Clean-record customers',
          seed: 'revenue',
          task: "Export `query` returning each **distinct** `customer` who has **no cancelled orders at all**, using `NOT EXISTS`, ordered by `customer`.",
          sql: "SELECT DISTINCT customer FROM orders o WHERE NOT EXISTS (SELECT 1 FROM orders c WHERE c.customer = o.customer AND c.status = 'cancelled') ORDER BY customer",
          hint: 'A self-referencing NOT EXISTS: for this row\'s customer, is there any cancelled order?',
          nudge: "A customer qualifies only if no cancelled order of theirs exists anywhere in the table.",
          extra: [
            { name: "one cancelled order removes the customer", sql: "UPDATE orders SET status = 'cancelled' WHERE id = 2;" },
            { name: "a customer whose only order is refunded is listed", sql: "INSERT INTO orders (id, customer, region, status, total_cents, placed_at) VALUES (13, 'nina', 'east', 'refunded', 500, '2024-03-09');" },
          ],
          why: 'The anti-join returns to its subquery form, correlated against the same table: linus (one cancelled order) is excluded, leaving ada, grace, margaret. DISTINCT collapses each surviving customer\'s multiple orders to one row.',
          mustMatch: [{ re: 'NOT\\s+EXISTS', msg: 'use NOT EXISTS — the anti-join spelling this course standardizes on' }],
        },
      ],
      (p) =>
        queryEx({
          slug: p.slug,
          title: p.title,
          prompt: `${p.task}\n\n${p.seed === 'emp' ? EMP_MD : p.seed === 'shop' ? SHOP_MD : REVENUE_MD}`,
          seed: p.seed === 'emp' ? EMP_SEED : p.seed === 'shop' ? SHOP_SEED : REVENUE_SEED,
          sql: p.sql,
          difficulty: 2,
          hints: [p.nudge, p.hint].filter(Boolean),
          extra: p.extra,
          explanation: p.why,
          reviewOf: p.reviewOf,
          skills: ['sql-subqueries'],
          ...(p.mustMatch ? { mustMatch: p.mustMatch } : {}),
        })
    ),
    queryEx({
      slug: 'param-above-dept-avg',
      title: 'Parameterized department benchmark',
      prompt: `Export \`query\` returning the \`name\` and \`salary\` of every employee (any department) earning **more than the average salary of the department named by a \`?\` parameter**, ordered by \`id\`. Tests run it with \`["Engineering"]\` and \`["Sales"]\`.\n\n${EMP_MD}`,
      seed: EMP_SEED,
      sql: 'SELECT name, salary FROM employees WHERE salary > (SELECT AVG(salary) FROM employees WHERE department = ?) ORDER BY id',
      paramSets: [['Engineering'], ['Sales']],
      difficulty: 2,
      extra: [
        { name: "query with params [\"Data\"] returns the expected rows", sql: "", params: ["Data"] },
      ],
      hints: ["Work out the named department's average in a subquery and compare every salary against it.", 'The parameter binds inside the scalar subquery, picking which department sets the bar.'],
      explanation:
        'The subquery stays scalar — one average per bound department — but the parameter chooses whose average. Against Engineering\'s 8750 only Ada, Linus, and Margaret qualify; against Sales\' 6566.67, everyone but Donald and Radia does. Same statement, sliding benchmark.',
      skills: ['sql-subqueries', 'injection-defense', 'sql-data/queries'],
    }),
    queryEx({
      slug: 'challenge-dept-top-earners',
      title: 'Challenge: top earner per department',
      prompt: `Export \`query\` returning each department's highest-paid employee — \`department\`, \`name\`, \`salary\` — **without window functions**, ordered by \`department\`. (Assume no salary ties within a department, which holds in this data.)\n\n${EMP_MD}`,
      seed: EMP_SEED,
      sql: 'SELECT e.department, e.name, e.salary FROM employees e WHERE e.salary = (SELECT MAX(d.salary) FROM employees d WHERE d.department = e.department) ORDER BY e.department',
      difficulty: 3,
      extra: [
        { name: "a raise changes the top earner of a department", sql: "UPDATE employees SET salary = 9900 WHERE id = 3;" },
        { name: "a new department gets its own row", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Marketing', 5000, 1);" },
      ],
      hints: [
        'For each employee, ask: is my salary equal to my department\'s maximum?',
        'Correlate a MAX subquery on department, compare with = instead of >.',
        'SELECT MAX(d.salary) FROM employees d WHERE d.department = e.department.',
      ],
      explanation:
        'The correlated pattern flipped from > to =: a row survives when it *is* the group maximum — Margaret for Data, Ada for Engineering, Edsger for Sales. This is the classic pre-window-function "greatest per group" solution and still the most portable one; the next module solves the same problem with ROW_NUMBER, which additionally handles ties and top-N.',
      skills: ['sql-subqueries'],
    }),
  ]
);
