import { lesson, quiz, variants } from '../_lib.mjs';
import { queryEx, EMP_SEED, EMP_MD, SHOP_SEED, SHOP_MD } from './_sql.mjs';

export default lesson(
  'self-and-anti-joins',
  'Self-Joins & Anti-Joins',
  `
## Joining a table to itself — and to nothing

A **self-join** is an ordinary join where both sides happen to be the same table. It is how you query *relationships inside one table*: an \`employees\` table whose \`manager_id\` points at another employee row is a whole org chart in disguise.

\`\`\`sql
SELECT e.name AS employee, m.name AS manager
FROM employees e
JOIN employees m ON m.id = e.manager_id
ORDER BY e.id;
\`\`\`

Line by line: \`FROM employees e\` scans the table once as "the employee". \`JOIN employees m ON m.id = e.manager_id\` scans the **same table again** under a second alias, pairing each employee with the row their \`manager_id\` points at. From here on, \`e\` and \`m\` behave like two different tables that merely share data. The aliases are not optional style — without two distinct names, \`ON employees.id = employees.manager_id\` is ambiguous nonsense.

An **anti-join** asks the opposite of a join: *which rows have no match?* The workhorse spelling is LEFT JOIN + IS NULL, which you met in the SQL course; its more readable sibling is \`NOT EXISTS\`:

\`\`\`sql
SELECT p.name FROM products p
WHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.product_id = p.id);
\`\`\`

For each product the subquery asks "does any order item reference me?" and the row survives only when the answer is no.

### Common mistakes

- Forgetting the dedupe condition when self-joining for *pairs*: \`a.department = b.department\` alone returns each pair twice plus everyone paired with themselves. Add \`b.id > a.id\`.
- Reaching for \`NOT IN (SELECT ...)\` — if the subquery can ever yield a NULL, \`NOT IN\` silently returns **nothing at all**. Prefer \`NOT EXISTS\`.
- Using an INNER self-join for "employee + manager" and silently dropping the CEO (whose \`manager_id\` is NULL). LEFT JOIN when the top of the hierarchy must appear.
`,
  [
    quiz({
      slug: 'quiz-self-join-aliases',
      prompt:
        'Why does a self-join require table aliases (`FROM employees e JOIN employees m ON ...`)?',
      options: [
        'Both sides are the same table, so only two distinct names can say which copy a column reference means',
        'Aliases make the query faster by caching the table',
        'SQLite forbids using a table name twice under any circumstances',
        'Aliases are purely cosmetic; writing `employees.id = employees.manager_id` would work exactly the same way',
      ],
      answer: 0,
      skills: ['sql-joins'],
      explanation:
        'A self-join scans the same table in two roles. `employees.id = employees.manager_id` would compare each row with itself (and match almost nothing); `m.id = e.manager_id` compares the manager copy with the employee copy. Aliases are what create the two roles.',
    }),
    quiz({
      slug: 'quiz-not-in-null-trap',
      prompt:
        '`SELECT name FROM products WHERE id NOT IN (SELECT product_id FROM order_items)` — `order_items.product_id` contains one NULL. What does the query return?',
      options: [
        'No rows at all: `id NOT IN (..., NULL)` is never true, since a comparison with NULL is unknown',
        'Products that were never ordered, as intended',
        'Every product, because a NULL in the list matches nothing and so rules nothing out of the result',
        'A syntax error',
      ],
      answer: 0,
      skills: ['sql-joins'],
      explanation:
        '`x NOT IN (a, b, NULL)` expands to `x <> a AND x <> b AND x <> NULL`, and `x <> NULL` is UNKNOWN — so the whole predicate can never be TRUE and the result is empty. One stray NULL silently vaporizes the query. `NOT EXISTS` has no such trap, which is why it is the recommended anti-join spelling.',
    }),
    quiz({
      slug: 'quiz-anti-join-spellings',
      prompt: 'Which two queries both correctly return customers with no orders?',
      options: [
        '`LEFT JOIN orders o ON o.customer_id = c.id WHERE o.id IS NULL` and `WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id)`',
        '`JOIN orders o ON o.customer_id = c.id WHERE o.id IS NULL` and `WHERE o.id = NULL`',
        '`LEFT JOIN orders o ON o.customer_id = c.id` with no WHERE clause at all, and `WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id)`',
        'Only `NOT IN` can express this',
      ],
      answer: 0,
      skills: ['sql-joins'],
      explanation:
        'Both idioms keep exactly the customers whose join found nothing: the LEFT JOIN manufactures a NULL-padded row that `IS NULL` detects, and NOT EXISTS asks the question directly. An INNER join can never see non-matches, and `= NULL` is never true — NULL needs IS NULL.',
    }),
    ...variants(
      [
        {
          slug: 'employee-manager',
          title: 'Employee and manager',
          seed: 'emp',
          task: 'Export `query` returning each employee\'s name as `employee` and their manager\'s name as `manager` (employees without a manager are dropped), ordered by employee `id`.',
          sql: 'SELECT e.name AS employee, m.name AS manager FROM employees e JOIN employees m ON m.id = e.manager_id ORDER BY e.id',
          hint: 'JOIN employees to itself under two aliases: ON m.id = e.manager_id.',
          nudge: "The manager is another row of the same table, so the table appears twice in FROM under two aliases.",
          extra: [
            { name: "a changed manager_id shows the new manager", sql: "UPDATE employees SET manager_id = 3 WHERE id = 10;" },
            { name: "a new hire under Radia appears", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Sales', 7000, 9);" },
          ],
          why: 'The table is scanned twice under aliases e and m; the ON clause pairs each employee with the row its manager_id points at. Ada (manager_id NULL) matches nothing, so the INNER join drops her — 9 rows for 10 employees.',
        },
        {
          slug: 'employee-manager-left',
          title: 'Keep the CEO',
          seed: 'emp',
          task: 'Export `query` returning **every** employee\'s name as `employee` and their manager\'s name as `manager` (NULL for the top of the org), ordered by employee `id`.',
          sql: 'SELECT e.name AS employee, m.name AS manager FROM employees e LEFT JOIN employees m ON m.id = e.manager_id ORDER BY e.id',
          hint: 'Same self-join, but LEFT so the NULL-manager row survives.',
          why: 'Switching INNER to LEFT keeps Ada with a NULL manager column instead of dropping her. Everything you know about LEFT JOIN transfers unchanged to self-joins — the two "tables" just happen to share storage.',
        },
        {
          slug: 'leaf-employees',
          title: 'Employees who manage no one',
          seed: 'emp',
          task: 'Export `query` returning the `name` of every employee who manages **no one** (no other row points at them), ordered by `id`. Use the LEFT JOIN + IS NULL anti-join.',
          sql: 'SELECT e.name FROM employees e LEFT JOIN employees r ON r.manager_id = e.id WHERE r.id IS NULL ORDER BY e.id',
          hint: 'LEFT JOIN employees r ON r.manager_id = e.id — then keep rows where no report matched.',
          nudge: "An employee is a leaf when no row has their id in manager_id; look for the rows where that match is missing.",
          extra: [
            { name: "a new report under Barbara makes her a manager", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Data', 7000, 5);" },
            { name: "moving Edsger's reports away makes him a leaf", sql: "UPDATE employees SET manager_id = 1 WHERE id IN (8, 9);" },
          ],
          why: 'This is the anti-join pointed at the hierarchy itself: r is "a report of e", and employees whose join found no report keep a NULL-padded r row. Six leaves fall out: Linus, Barbara, Alan, Donald, Radia, Ken.',
        },
        {
          slug: 'report-counts',
          reviewOf: 'sql-advanced/joins-mastery/self-and-anti-joins/challenge-richer-colleagues',
          title: 'Direct-report counts',
          seed: 'emp',
          task: 'Export `query` returning every employee\'s `name` and `reports` — how many direct reports they have, **including 0** — ordered by `id`.',
          sql: 'SELECT e.name, COUNT(r.id) AS reports FROM employees e LEFT JOIN employees r ON r.manager_id = e.id GROUP BY e.id ORDER BY e.id',
          hint: 'LEFT self-join to reports, GROUP BY the employee, COUNT(r.id) not COUNT(*).',
          nudge: "Pair each employee with the rows that point at them, keeping employees with no such rows.",
          extra: [
            { name: "reports moved to Ada are counted under Ada", sql: "UPDATE employees SET manager_id = 1 WHERE id IN (8, 9);" },
            { name: "a new report under Barbara counts 1 for her and 0 for the new hire", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Data', 7000, 5);" },
          ],
          why: 'The LEFT JOIN + COUNT(child.id) idiom works when parent and child are the same table: Ada manages 3, Grace/Margaret/Edsger 2 each, everyone else 0. COUNT(r.id) skips the NULL padding; COUNT(*) would report 1 for the leaves.',
        },
        {
          slug: 'earns-more-than-manager',
          title: 'Paid more than the boss',
          seed: 'emp',
          task: 'Export `query` returning the `name` and `salary` of every employee who earns **strictly more than their own manager**, ordered by `id`.',
          sql: 'SELECT e.name, e.salary FROM employees e JOIN employees m ON m.id = e.manager_id WHERE e.salary > m.salary ORDER BY e.id',
          hint: 'After the self-join, e.salary and m.salary sit on the same row — compare them in WHERE.',
          nudge: "Put each employee's row next to their manager's row, then compare the two salaries.",
          extra: [
            { name: "a raise above the manager adds the employee", sql: "UPDATE employees SET salary = 7000 WHERE id = 9;" },
            { name: "an equal salary is not more", sql: "UPDATE employees SET salary = 8700 WHERE id = 3;" },
          ],
          why: 'The join puts employee and manager columns side by side, so the comparison is ordinary WHERE arithmetic across the two aliases. Only Linus (9200) out-earns his manager Grace (8700).',
        },
        {
          slug: 'grandboss',
          title: "The manager's manager",
          seed: 'emp',
          task: 'Export `query` returning each employee\'s name as `employee` and their manager\'s manager\'s name as `grandboss` (only employees who have one), ordered by employee `id`.',
          sql: 'SELECT e.name AS employee, g.name AS grandboss FROM employees e JOIN employees m ON m.id = e.manager_id JOIN employees g ON g.id = m.manager_id ORDER BY e.id',
          hint: 'Self-join twice: e → m via e.manager_id, then m → g via m.manager_id.',
          nudge: "Walk the manager_id link two steps, one self-join per step.",
          extra: [
            { name: "a changed manager changes the grandboss", sql: "UPDATE employees SET manager_id = 3 WHERE id = 10;" },
            { name: "a new hire under Radia has Edsger as grandboss", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Sales', 7000, 9);" },
          ],
          why: 'Nothing stops you joining the same table three times — each alias climbs one rung of the hierarchy. Employees two levels below Ada (Linus, Barbara, Alan, Donald, Radia, Ken) appear; fixed-depth climbs chain joins, arbitrary depth needs the recursive CTEs coming later in this course.',
        },
        {
          slug: 'same-dept-pairs',
          title: 'Department pairs',
          seed: 'emp',
          task: 'Export `query` returning every **pair** of employees in the same department as `name1`, `name2` — each pair once, no self-pairs: require the second `id` greater than the first — ordered by the first `id`, then the second.',
          sql: 'SELECT a.name AS name1, b.name AS name2 FROM employees a JOIN employees b ON b.department = a.department AND b.id > a.id ORDER BY a.id, b.id',
          hint: 'Join on equal department AND b.id > a.id — the inequality kills self-pairs and mirror duplicates in one stroke.',
          nudge: "Join the table to itself on the department, then find one condition that removes both self-pairs and mirrored pairs.",
          extra: [
            { name: "a transfer moves the pairs to the new department", sql: "UPDATE employees SET department = 'Sales' WHERE id = 10;" },
            { name: "a new Data hire pairs with every Data employee", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Data', 7000, 5);" },
          ],
          why: 'Joining on department alone yields (Ada, Ada) self-pairs and both (Ada, Grace) and (Grace, Ada). Requiring b.id > a.id keeps exactly one canonical ordering of each distinct pair: 6 Engineering + 3 Data + 3 Sales = 12 rows.',
        },
        {
          slug: 'salary-twins',
          title: 'Salary twins',
          seed: 'emp',
          task: 'Export `query` returning each pair of employees with the **same salary** as `name1`, `name2`, and `salary` — each pair once (second `id` greater than the first), ordered by the first `id`, then the second.',
          sql: 'SELECT a.name AS name1, b.name AS name2, a.salary FROM employees a JOIN employees b ON b.salary = a.salary AND b.id > a.id ORDER BY a.id, b.id',
          hint: 'Same pair pattern as departments, but the join condition is equal salary.',
          nudge: "This is the same-department pair query with a different join condition.",
          extra: [
            { name: "a new shared salary makes a new pair", sql: "UPDATE employees SET salary = 8700 WHERE id = 4;" },
            { name: "a changed salary breaks old pairs", sql: "UPDATE employees SET salary = 7700 WHERE id = 10;" },
          ],
          why: 'Any equality can drive a pair-finding self-join. Three employees share 7600, which yields all three pairings (Barbara-Alan, Barbara-Ken, Alan-Ken), and Donald-Radia share 6400 — four rows. The b.id > a.id guard is what keeps a 3-way tie at 3 rows instead of 9.',
        },
        {
          slug: 'never-ordered-products',
          title: 'Products nobody ordered',
          seed: 'shop',
          task: 'Export `query` returning the `name` of every product that appears in **no order item at all**, ordered by product `id`.',
          sql: 'SELECT p.name FROM products p LEFT JOIN order_items oi ON oi.product_id = p.id WHERE oi.id IS NULL ORDER BY p.id',
          hint: 'LEFT JOIN order_items on product_id and keep the rows where nothing matched.',
          nudge: "Keep every product, attach its order items if any, and look for products where nothing attached.",
          extra: [
            { name: "a product ordered for the first time drops out", sql: "INSERT INTO order_items (id, order_id, product_id, qty) VALUES (10, 6, 4, 1);" },
            { name: "a new product with no items is listed", sql: "INSERT INTO products (id, name, category, price_cents) VALUES (7, 'Lamp', 'office', 1999);" },
          ],
          why: 'The classic inventory anti-join: every product row survives the LEFT JOIN, but only Chair and Pen come back NULL-padded, and IS NULL isolates them. An INNER join could never find these rows — they are defined by the absence of a match.',
        },
        {
          slug: 'customers-no-orders',
          title: 'Customers with no orders (NOT EXISTS)',
          seed: 'shop',
          task: 'Export `query` returning the `name` of every customer who has **never placed an order**, ordered by customer `id`. Use `NOT EXISTS` with a subquery.',
          sql: 'SELECT c.name FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id) ORDER BY c.id',
          hint: 'WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id).',
          nudge: "For each customer ask: does any order row carry this customer id?",
          extra: [
            { name: "a new customer with no orders is listed", sql: "INSERT INTO customers (id, name, city) VALUES (5, 'Alan', 'Paris');" },
            { name: "even a cancelled order counts as an order", sql: "INSERT INTO orders (id, customer_id, placed_at, status) VALUES (7, 4, '2024-03-01', 'cancelled');" },
          ],
          why: 'NOT EXISTS reads as the question itself: keep customers for whom no order row exists. The subquery is correlated — it re-asks per customer — and SELECT 1 signals that only existence matters, not values. Margaret is the lone match.',
          mustMatch: [{ re: 'NOT\\s+EXISTS', msg: 'use NOT EXISTS for this one — that is the idiom being practiced' }],
        },
        {
          slug: 'never-bought-office',
          title: 'Never bought office supplies',
          seed: 'shop',
          task: "Export `query` returning the `name` of every customer who has **never ordered any product in the `'office'` category** (customers with no orders count too), ordered by `name`.",
          sql: "SELECT c.name FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o JOIN order_items oi ON oi.order_id = o.id JOIN products p ON p.id = oi.product_id WHERE o.customer_id = c.id AND p.category = 'office') ORDER BY c.name",
          hint: 'NOT EXISTS over a subquery that joins orders → order_items → products and filters the category.',
          nudge: "Ask, per customer, whether a matching office purchase exists, and keep the customers where it does not.",
          extra: [
            { name: "an office item on any order, even cancelled, counts", sql: "INSERT INTO order_items (id, order_id, product_id, qty) VALUES (10, 6, 6, 2);" },
            { name: "when the notebook is no longer office, nobody has bought office", sql: "UPDATE products SET category = 'electronics' WHERE id = 5;" },
          ],
          why: 'The subquery can be arbitrarily rich — here it walks three tables to ask "did this customer ever buy office gear?". Grace (notebooks) and Linus (notebooks) fail the test; Ada and Margaret pass. Anti-joins scale to any definition of "no match".',
          mustMatch: [{ re: 'NOT\\s+EXISTS', msg: 'use NOT EXISTS — practice the anti-join subquery spelling' }],
        },
      ],
      (p) =>
        queryEx({
          slug: p.slug,
          title: p.title,
          prompt: `${p.task}\n\n${p.seed === 'emp' ? EMP_MD : SHOP_MD}`,
          seed: p.seed === 'emp' ? EMP_SEED : SHOP_SEED,
          sql: p.sql,
          difficulty: 2,
          hints: [p.nudge, p.hint].filter(Boolean),
          extra: p.extra,
          explanation: p.why,
          reviewOf: p.reviewOf,
          skills: ['sql-joins'],
          ...(p.mustMatch ? { mustMatch: p.mustMatch } : {}),
        })
    ),
    queryEx({
      slug: 'param-products-not-bought-by',
      title: 'Parameterized anti-join',
      prompt: `Export \`query\` returning the \`name\` of every product that a given customer has **never ordered** — the customer's name arrives as a \`?\` parameter — ordered by product \`id\`. Tests run it with \`["Ada"]\` and \`["Grace"]\`.\n\n${SHOP_MD}`,
      seed: SHOP_SEED,
      sql: 'SELECT p.name FROM products p WHERE NOT EXISTS (SELECT 1 FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN customers c ON c.id = o.customer_id WHERE oi.product_id = p.id AND c.name = ?) ORDER BY p.id',
      paramSets: [['Ada'], ['Grace']],
      difficulty: 2,
      extra: [
        { name: "query with params [\"Margaret\"] returns the expected rows", sql: "", params: ["Margaret"] },
      ],
      hints: [
        'Start from products; NOT EXISTS a subquery that connects order_items → orders → customers.',
        'The ? lives inside the subquery, filtering which customer the existence test is about.',
      ],
      explanation:
        'Parameters bind inside subqueries exactly as anywhere else. For Ada (keyboard, mouse, desks) the anti-join leaves Chair, Notebook, Pen; for Grace (mice, notebooks) it leaves Keyboard, Desk, Chair, Pen. This is the "recommend what they have not tried" query shape.',
      skills: ['sql-joins', 'injection-defense', 'sql-data/queries'],
    }),
    queryEx({
      slug: 'challenge-richer-colleagues',
      title: 'Challenge: richer colleagues',
      prompt: `Export \`query\` returning **every** employee's \`name\` and \`richer_colleagues\` — how many colleagues in **their own department** earn strictly more than they do (0 when none) — ordered by employee \`id\`.\n\n${EMP_MD}`,
      seed: EMP_SEED,
      sql: 'SELECT e.name, COUNT(c.id) AS richer_colleagues FROM employees e LEFT JOIN employees c ON c.department = e.department AND c.salary > e.salary GROUP BY e.id ORDER BY e.id',
      difficulty: 3,
      extra: [
        { name: "an equal salary is not richer", sql: "UPDATE employees SET salary = 9500 WHERE id = 3;" },
        { name: "a new top earner in Sales counts for every Sales colleague", sql: "INSERT INTO employees (id, name, department, salary, manager_id) VALUES (11, 'Hedy', 'Sales', 9999, NULL);" },
      ],
      hints: [
        'Self-join each employee to the colleagues who out-earn them — both conditions go in the ON clause.',
        'Top earners must still appear with 0, so the join cannot be INNER.',
        'LEFT JOIN + GROUP BY e.id + COUNT(c.id) — the zero-count idiom, aimed at the same table.',
      ],
      explanation:
        'The join condition encodes the whole question: same department, strictly higher salary. LEFT keeps department champions (Ada, Margaret, Edsger) alive with a NULL-padded row, and COUNT(c.id) turns that padding into an honest 0 — Ken, lowest-paid of four engineers, scores 3. Self-joins plus the zero-count idiom compose without any new machinery.',
      skills: ['sql-joins'],
    }),
  ]
);
