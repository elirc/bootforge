import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for Advanced SQL & Data Modeling: the whole course reviewed through the
// teaching-method formats (see content/CONTENT_GUIDE.md, "Practice Lab module").
// SQL text appears in Parsons, fill-in and spot-the-bug snippets; nothing here executes.

const AGG = 'sql-aggregation';
const JOINS = 'sql-joins';
const SCHEMA = 'schema-design';
const TX = 'sql-transactions';
// Accept a SQL keyword in upper or lower case (fill-in code blanks are case-sensitive).
const kw = (w) => [w, w.toLowerCase()];

// ---------------------------------------------------------------- recall deck
const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: multi-table and self-joins, anti-joins, grouping and conditional aggregation, subqueries and CTEs, window functions, constraints and indexes, transactions and upserts, and SQL at scale. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Why can \`WHERE id NOT IN (SELECT manager_id FROM employees)\` return no rows at all?*

1. Commit to an answer first, for example "because every employee is a manager".
2. Flip: the CEO's \`manager_id\` is NULL, so the subquery list contains a NULL. \`x NOT IN (..., NULL)\` is never true, only false or unknown, so every row is dropped. Use \`NOT EXISTS\`, or filter the NULLs out of the subquery.
3. You were wrong, so press **Again**. Seeing the correction right after a wrong guess is one of the strongest ways to learn.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing the wording of the back. Say the idea in your own words, and picture a tiny table where it matters.
`, [
  flashcard({ slug: 'card-fan-out', front: 'You join `orders` to `order_items`. What does `COUNT(*)` count now, and how do you count orders instead?', back: 'It counts **item rows**, because each order appears once per item (the join fans out). Count the parent side with `COUNT(DISTINCT o.id)`.', explanation: 'A one-to-many join multiplies parent rows, so any count or sum of parent-level data must account for the new grain.', skills: [JOINS] }),
  flashcard({ slug: 'card-ceo-left-join', front: 'An employee/manager self-join with a plain `JOIN` is missing one person. Who, and what is the fix?', back: 'The person at the top (the CEO), whose `manager_id` is NULL and so matches no row. Use `LEFT JOIN employees m ON m.id = e.manager_id` to keep them with a NULL manager.', explanation: 'An inner join drops rows that have no partner. The root of a hierarchy has no parent by definition.', skills: [JOINS] }),
  flashcard({ slug: 'card-pairs-dedupe', front: 'A self-join on `a.department = b.department` lists colleague pairs. What extra condition gives each pair exactly once?', back: '`AND b.id > a.id`. Without it you get every pair twice (A,B and B,A) plus each person paired with themselves.', explanation: 'Ordering the ids keeps one direction of each pair and excludes the self-match, since an id is never greater than itself.', skills: [JOINS] }),
  flashcard({ slug: 'card-not-in-null', front: 'Why is `NOT IN (subquery)` dangerous for anti-joins?', back: 'If the subquery returns even one NULL, `x NOT IN (...)` is never true, so the query returns **no rows**. `NOT EXISTS` has no such trap.', explanation: '`NOT IN` expands to `x <> a AND x <> b AND x <> NULL`, and the comparison with NULL is unknown, which makes the whole condition unknown.', skills: [JOINS] }),
  flashcard({ slug: 'card-anti-join-spellings', front: 'Name two ways to write an anti-join ("products nobody ordered").', back: '`LEFT JOIN order_items oi ON oi.product_id = p.id WHERE oi.id IS NULL`, or `WHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.product_id = p.id)`.', explanation: 'Both keep only the rows with no match. NOT EXISTS reads closer to the question and is safe with NULLs.', skills: [JOINS] }),
  flashcard({ slug: 'card-pipeline-order', front: 'In what logical order does a grouped query run?', back: '`FROM`/joins, then `WHERE` prunes rows, `GROUP BY` folds them into groups, aggregates summarize each group, `HAVING` prunes groups, and finally `ORDER BY` and `LIMIT` shape the report.', explanation: 'Knowing the order explains the rules: aggregates cannot appear in WHERE because no groups exist yet.', skills: [AGG] }),
  flashcard({ slug: 'card-conditional-sum', front: 'How do you get shipped revenue and pending revenue as two columns in one query?', back: "Put a CASE inside each aggregate: `SUM(CASE WHEN status = 'shipped' THEN total_cents ELSE 0 END) AS shipped_cents`, and the same for `'pending'`.", explanation: 'The CASE runs per row before aggregation, so each SUM sees only the rows it cares about. One scan answers many questions.', skills: [AGG] }),
  flashcard({ slug: 'card-avg-else-zero', front: "Why is `AVG(CASE WHEN status = 'shipped' THEN total_cents ELSE 0 END)` wrong for \"average shipped order\"?", back: 'The zeros from non-shipped rows count as data and drag the average down. Leave out the ELSE (it defaults to NULL), because aggregates skip NULLs.', explanation: 'To AVG, 0 is a value and NULL is absence. Only the NULL version averages over shipped orders alone.', skills: [AGG] }),
  flashcard({ slug: 'card-subquery-species', front: 'Name the three kinds of subquery by what they produce.', back: '**Scalar**: one value, used where a value fits. **Correlated**: references the outer row, so it is evaluated per row. **Derived table**: a subquery in FROM that acts as a table.', explanation: 'Picking the right kind is about the shape you need: a number, a per-row answer, or an intermediate table.' }),
  flashcard({ slug: 'card-correlated', front: 'What makes a subquery *correlated*?', back: 'It refers to a column of the outer query, like `WHERE d.department = e.department`. Conceptually it re-runs for each outer row.', explanation: 'Correlation lets each row be compared against its own group, such as its own department average.' }),
  flashcard({ slug: 'card-cte-why', front: 'What do you gain by writing a subquery as a CTE (`WITH name AS (...)`)?', back: 'Readability (top to bottom instead of inside out) and reuse: the main query can reference the name more than once. It is usually not a speed optimization.', explanation: 'A CTE names an intermediate result, which makes long reporting queries easier to follow and change.' }),
  flashcard({ slug: 'card-recursive-cte', front: 'What are the parts of a recursive CTE, and when does it stop?', back: 'A **base case** SELECT, then `UNION ALL`, then a **recursive step** that joins the table to the rows found so far. It stops when a step adds no new rows.', explanation: 'Each iteration walks one level further down the hierarchy, so trees of any depth are handled.', skills: ['recursion'] }),
  flashcard({ slug: 'card-window-vs-group', front: 'What is the key difference between a window function and GROUP BY?', back: 'GROUP BY collapses each group into one row. A window function computes across a set of rows but **keeps every row**, adding the result as a column.', explanation: 'That is why windows can show a rank or running total next to each original row.' }),
  flashcard({ slug: 'card-rank-functions', front: 'For salaries 9500, 7600, 7600, 6400, what do ROW_NUMBER, RANK, and DENSE_RANK give?', back: 'ROW_NUMBER: 1, 2, 3, 4. RANK: 1, 2, 2, 4 (gap after the tie). DENSE_RANK: 1, 2, 2, 3 (no gap).', explanation: 'The three functions only differ at ties. Add a tie-break column to ROW_NUMBER to make it deterministic.' }),
  flashcard({ slug: 'card-top-n-wrap', front: 'Why does `WHERE rn = 1` fail when `rn` is a ROW_NUMBER in the same query, and what do you do?', back: 'Window functions are computed after WHERE, so `rn` does not exist yet. Put the windowed query in a subquery or CTE and filter `rn` outside it.', explanation: 'This wrapper is the standard top-N-per-group recipe.' }),
  flashcard({ slug: 'card-order-in-over', front: 'How does `ORDER BY` inside `OVER` change `SUM(amount) OVER (PARTITION BY rep ...)`?', back: 'With `ORDER BY month` it is a **running total** up to the current row. Without it, every row gets the **whole partition total**.', explanation: 'An ordered window defaults to a frame that ends at the current row, so the sum grows row by row.' }),
  flashcard({ slug: 'card-lag-null', front: 'What does `LAG(amount) OVER (PARTITION BY rep ORDER BY month)` return on each rep\'s first month?', back: 'NULL, because there is no previous row in that partition. Deltas computed from it are NULL too, so handle that case.', explanation: 'Each partition starts fresh, which is exactly what keeps one rep\'s numbers from leaking into another\'s.' }),
  flashcard({ slug: 'card-junction-pk', front: 'How does a junction table like `enrollments(student_id, course_id)` stop duplicate relationships?', back: 'A **composite primary key** (or UNIQUE) on the pair: `PRIMARY KEY (student_id, course_id)`. The engine then rejects a second identical enrollment.', explanation: 'A junction table with only its own `id` and no unique pair lets duplicates creep in.', skills: [SCHEMA] }),
  flashcard({ slug: 'card-on-delete', front: 'Name the three ON DELETE behaviors for a foreign key.', back: 'No clause: the parent delete is **refused** while children exist. `CASCADE`: children are deleted too. `SET NULL`: the child column is cleared (it must be nullable).', explanation: 'CASCADE should be a deliberate choice, since one delete can remove thousands of rows.', skills: [SCHEMA] }),
  flashcard({ slug: 'card-leftmost-prefix', front: 'An index exists on `(customer_id, placed_at)`. Which filters can use it?', back: '`WHERE customer_id = ?` and `WHERE customer_id = ? AND placed_at >= ?` (or ordering by `placed_at` within one customer). Not `WHERE placed_at >= ?` alone. This is the leftmost-prefix rule.', explanation: 'The index is sorted by the first column, then the second, like a phone book sorted by last name then first name.' }),
  flashcard({ slug: 'card-index-cost', front: 'What does every extra index cost?', back: 'Disk space, and slower writes: every INSERT, UPDATE, and DELETE must also update each index on the table.', explanation: 'Index the columns your real queries filter, join, or sort on, starting with foreign keys.', skills: ['scalability'] }),
  flashcard({ slug: 'card-rollback-rethrow', front: 'In a `BEGIN` / `try` / `catch` transaction block, what two things must the catch do?', back: 'Run `ROLLBACK`, so the connection is not left inside an open transaction, and **rethrow** the error, so the caller knows the operation failed.', explanation: 'Without ROLLBACK the next BEGIN fails with "cannot start a transaction within a transaction". Without the rethrow the failure is silent.', skills: [TX] }),
  flashcard({ slug: 'card-excluded', front: 'Inside `ON CONFLICT (key) DO UPDATE SET ...`, what is `excluded`?', back: 'A pseudo-table holding the row you **tried** to insert. `excluded.value` is the incoming value; plain `value` is the one already stored.', explanation: 'Mixing them up (`SET value = value`) silently keeps the old data.', skills: ['idempotency'] }),
  flashcard({ slug: 'card-or-replace', front: 'Why is `INSERT OR REPLACE` not an upsert?', back: 'It **deletes** the conflicting row and inserts a new one: the row can get a new id, columns you did not supply are reset, and `ON DELETE CASCADE` fires on its children.', explanation: '`ON CONFLICT ... DO UPDATE` changes the existing row in place and keeps its identity.' }),
  flashcard({ slug: 'card-merge-averages', front: 'Each shard reports its average order value. How do you get the correct global average?', back: 'Do not average the averages. Collect each shard\'s **sum and count**, add them up, and divide once: `totalSum / totalCount`.', explanation: 'Shards hold different numbers of rows, so a plain mean of averages gives a small shard the same weight as a big one.', skills: ['partitioning'] }),
]);

// ---------------------------------------------------------------- parsons
const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. It isolates **structure**: which clause comes first, what belongs inside a subquery or an \`OVER (...)\`, and where a filter must sit. You don't have to recall syntax from scratch.

Advanced SQL is full of order rules. Joins must introduce an alias before an ON clause can use it. \`HAVING\` follows \`GROUP BY\`. A window result can only be filtered from an outer query. A recursive CTE puts its base case before \`UNION ALL\`. Indentation shows nesting inside parentheses.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: each employee's name next to their manager's name, keeping the CEO. Scrambled:

\`\`\`sql
ORDER BY e.id;
LEFT JOIN employees m ON m.id = e.manager_id
SELECT e.name AS employee, m.name AS manager
FROM employees e
\`\`\`

Reasoning: the query starts with \`SELECT\`, and \`FROM employees e\` must come before the join, because the join's ON clause uses \`e\`. Sorting is last. A plain \`JOIN\` distractor would drop the CEO, whose \`manager_id\` is NULL.

### Common mistakes

- Using an alias in an ON clause before the line that introduces it.
- Putting a filter on an aggregate or a window result in the wrong clause. Aggregates go in HAVING; window results are filtered outside a subquery.
`, [
  parsonsEx({
    slug: 'parsons-order-totals', title: 'Order totals across three tables', difficulty: 1,
    prompt: 'Arrange the lines into a query that returns each order\'s `order_id` and `total_cents` (the sum of `qty * price_cents` over its items), ordered by order id.',
    lines: ['SELECT o.id AS order_id, SUM(oi.qty * p.price_cents) AS total_cents', 'FROM orders o', 'JOIN order_items oi ON oi.order_id = o.id', 'JOIN products p ON p.id = oi.product_id', 'GROUP BY o.id', 'ORDER BY o.id;'],
    distractors: ['JOIN products p ON p.id = oi.order_id'],
    hints: ['Each ON clause follows one foreign key, and can only use aliases introduced above it.', 'Which column on order_items points at products?'],
    explanation: 'The joins walk the foreign keys in order: orders to order_items by `order_id`, then order_items to products by `product_id`. The products join must come second because its ON clause uses `oi`. The distractor matches a product id against an order id, which pairs items with the wrong products.',
    skills: [JOINS],
  }),
  parsonsEx({
    slug: 'parsons-employee-manager', title: 'Employee and manager, CEO included', difficulty: 1,
    prompt: 'Arrange the lines into a query that lists every employee as `employee` with their manager\'s name as `manager`. The CEO has no manager and must still appear, with a NULL manager.',
    lines: ['SELECT e.name AS employee, m.name AS manager', 'FROM employees e', 'LEFT JOIN employees m ON m.id = e.manager_id', 'ORDER BY e.id;'],
    distractors: ['JOIN employees m ON m.id = e.manager_id'],
    hints: ['Which join keeps a row that has no partner?'],
    explanation: 'The same table appears twice under two aliases: `e` for the employee and `m` for the manager. A LEFT JOIN keeps the CEO even though `manager_id` is NULL and matches no row. The inner JOIN distractor would silently drop the CEO.',
    skills: [JOINS],
  }),
  parsonsEx({
    slug: 'parsons-not-exists', title: 'Products nobody ordered',
    prompt: 'Arrange the lines into a query that returns the names of products that appear in no `order_items` row, sorted by name.',
    lines: ['SELECT p.name', 'FROM products p', 'WHERE NOT EXISTS (', '  SELECT 1 FROM order_items oi', '  WHERE oi.product_id = p.id', ')', 'ORDER BY p.name;'],
    hints: ['The inner query is correlated: it must mention the outer alias `p`.', 'The subquery closes before the ORDER BY of the outer query.'],
    explanation: 'For each product, the subquery asks whether any item references it, and `NOT EXISTS` keeps the product only when the answer is no. The subquery is correlated through `p.id`. The outer ORDER BY comes after the closing parenthesis because it sorts the outer result.',
    skills: [JOINS],
  }),
  parsonsEx({
    slug: 'parsons-department-pairs', title: 'Colleague pairs, each once',
    prompt: 'Arrange the lines into a query that lists every pair of employees in the same department exactly once (no self-pairs, no reversed duplicates).',
    lines: ['SELECT a.name AS first, b.name AS second', 'FROM employees a', 'JOIN employees b', '  ON b.department = a.department', '  AND b.id > a.id', 'ORDER BY a.id, b.id;'],
    distractors: ['  AND b.id <> a.id'],
    hints: ['`<>` removes self-pairs, but does it remove (B, A) when (A, B) is already there?'],
    explanation: 'The department match pairs colleagues, and `b.id > a.id` keeps only one direction of each pair while also excluding self-pairs. The `<>` distractor removes self-pairs but still returns every pair twice.',
    skills: [JOINS],
  }),
  parsonsEx({
    slug: 'parsons-monthly-having', title: 'Strong shipped months',
    prompt: "Arrange the lines into a query that returns each month (`substr(placed_at, 1, 7)`) with its shipped revenue, keeping only months with at least 10000 cents, in month order.",
    lines: ['SELECT substr(placed_at, 1, 7) AS month, SUM(total_cents) AS revenue_cents', 'FROM orders', "WHERE status = 'shipped'", 'GROUP BY month', 'HAVING SUM(total_cents) >= 10000', 'ORDER BY month;'],
    distractors: ['WHERE SUM(total_cents) >= 10000'],
    hints: ['Row filters go before GROUP BY, group filters after it.'],
    explanation: 'WHERE removes non-shipped rows before grouping, GROUP BY forms one group per month, and HAVING drops the groups whose sum is too small. The distractor puts an aggregate in WHERE, which is an error because no groups exist when WHERE runs.',
    skills: [AGG],
  }),
  parsonsEx({
    slug: 'parsons-avg-subset', title: 'Average shipped order per region',
    prompt: "Arrange the lines into a query returning, per region, the columns `region`, `orders` (all orders), and `avg_shipped` (the average `total_cents` of **shipped** orders only), in region order.",
    lines: ['SELECT region,', '  COUNT(*) AS orders,', "  AVG(CASE WHEN status = 'shipped' THEN total_cents END) AS avg_shipped", 'FROM orders', 'GROUP BY region', 'ORDER BY region;'],
    distractors: ["  AVG(CASE WHEN status = 'shipped' THEN total_cents ELSE 0 END) AS avg_shipped"],
    hints: ['Which value does AVG skip: 0 or NULL?', 'The last column before FROM has no trailing comma.'],
    explanation: 'A CASE with no ELSE yields NULL for non-shipped rows, and AVG skips NULLs, so it averages shipped orders only. The `ELSE 0` distractor feeds zeros into AVG and drags the average down. The column order is fixed by the commas: only the last column has none.',
    skills: [AGG],
  }),
  parsonsEx({
    slug: 'parsons-correlated', title: 'Above their own department average',
    prompt: 'Arrange the lines into a query that returns employees who earn more than the average salary of **their own** department.',
    lines: ['SELECT e.name, e.department, e.salary', 'FROM employees e', 'WHERE e.salary > (', '  SELECT AVG(d.salary)', '  FROM employees d', '  WHERE d.department = e.department', ')', 'ORDER BY e.name;'],
    distractors: ['  WHERE d.department = d.department'],
    hints: ['The inner WHERE must connect the inner alias to the outer one.'],
    explanation: 'The inner query is correlated through `e.department`, so each employee is compared with their own department\'s average. The distractor compares `d` with itself, which is always true and computes the company-wide average instead.',
  }),
  parsonsEx({
    slug: 'parsons-cte-reuse', title: 'Customers above the customer average',
    prompt: 'Arrange the lines into a query that computes each customer\'s total spend once, in a CTE named `spend`, then returns the customers whose total is above the average total, biggest first.',
    lines: ['WITH spend AS (', '  SELECT customer, SUM(total_cents) AS t', '  FROM orders', '  GROUP BY customer', ')', 'SELECT customer, t', 'FROM spend', 'WHERE t > (SELECT AVG(t) FROM spend)', 'ORDER BY t DESC;'],
    hints: ['The CTE comes first and closes before the main SELECT.', 'The main query uses `spend` twice.'],
    explanation: 'The CTE folds orders into one row per customer and names the result. The main query reads `spend` as its table and again inside a scalar subquery for the average, so the grouping logic is written only once.',
    skills: [AGG],
  }),
  parsonsEx({
    slug: 'parsons-recursive-depth', title: 'Org chart depth',
    prompt: 'Arrange the lines into a recursive CTE that returns every employee with their depth below the CEO (CEO = 0), ordered by depth then name.',
    lines: ['WITH RECURSIVE chain(id, name, depth) AS (', '  SELECT id, name, 0 FROM employees WHERE manager_id IS NULL', '  UNION ALL', '  SELECT e.id, e.name, c.depth + 1', '  FROM employees e JOIN chain c ON c.id = e.manager_id', ')', 'SELECT name, depth FROM chain', 'ORDER BY depth, name;'],
    distractors: ['  FROM employees e JOIN chain c ON c.id = e.id'],
    hints: ['The base case comes before UNION ALL.', 'The recursive step finds employees whose manager is already in `chain`.'],
    explanation: 'The base case seeds the CEO at depth 0. The recursive step finds employees whose `manager_id` points at a row already in `chain`, one level deeper each time, and the recursion stops when no new rows appear. The distractor joins each row to itself, so it re-emits the same people forever.',
    skills: ['recursion'],
  }),
  parsonsEx({
    slug: 'parsons-top-two', title: 'Top two earners per department',
    prompt: 'Arrange the lines into a query that returns the two highest-paid employees in each department (ties broken by id), ordered by department then position.',
    lines: ['SELECT name, department, salary', 'FROM (', '  SELECT name, department, salary,', '    ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC, id) AS rn', '  FROM employees', ')', 'WHERE rn <= 2', 'ORDER BY department, rn;'],
    distractors: ['WHERE ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC) <= 2'],
    hints: ['Window results do not exist yet when WHERE runs in the same query.'],
    explanation: 'The inner query numbers employees within each department, and the outer query filters on that number. A window function cannot appear in the WHERE clause of its own query, which is why the distractor is an error and the wrapper exists.',
  }),
  parsonsEx({
    slug: 'parsons-lag-delta', title: 'Month-over-month change',
    prompt: 'Arrange the lines into a query that shows each rep\'s monthly `amount` and `delta`, the change from that rep\'s previous month.',
    lines: ['SELECT rep, month, amount,', '  amount - LAG(amount) OVER (PARTITION BY rep ORDER BY month) AS delta', 'FROM sales', 'ORDER BY rep, month;'],
    distractors: ['  amount - LAG(amount) OVER (ORDER BY month) AS delta'],
    hints: ['Without a partition, whose "previous row" would a rep\'s first month see?'],
    explanation: 'Partitioning by rep makes LAG look only at the same rep\'s previous month, so each rep\'s first month gets NULL. The distractor has one window over all reps, so one rep\'s month is compared with another rep\'s numbers.',
  }),
  parsonsEx({
    slug: 'parsons-junction-table', title: 'A junction table', difficulty: 1,
    prompt: 'Arrange the lines into a `CREATE TABLE` for `enrollments`, with the columns in the order `student_id`, `course_id`. Both must point at their parent tables, neither may be NULL, and a student may enroll in many courses but in each course only once.',
    lines: ['CREATE TABLE enrollments (', '  student_id INTEGER NOT NULL REFERENCES students(id),', '  course_id INTEGER NOT NULL REFERENCES courses(id),', '  PRIMARY KEY (student_id, course_id)', ');'],
    distractors: ['  UNIQUE (student_id),'],
    hints: ['Table-level constraints come after the column definitions.', 'Which constraint allows many courses per student but no repeated pair?'],
    explanation: 'The composite primary key makes the pair the row\'s identity, so a repeated enrollment is rejected while many courses per student stay allowed. The distractor would let each student enroll in only one course. Table constraints follow the columns.',
    skills: [SCHEMA],
  }),
  parsonsEx({
    slug: 'parsons-with-transaction', title: 'A withTransaction helper',
    prompt: 'Arrange the lines into `withTransaction(db, work)`: run `work()` inside a transaction, commit and return its result on success, and on any error roll back and let the error reach the caller.',
    lines: ['function withTransaction(db, work) {', "  db.exec('BEGIN');", '  try {', '    const result = work();', "    db.exec('COMMIT');", '    return result;', '  } catch (err) {', "    db.exec('ROLLBACK');", '    throw err;', '  }', '}'],
    distractors: ['    return err;'],
    hints: ['Return only after COMMIT has run.', 'How does the caller learn that the work failed?'],
    explanation: 'BEGIN opens the transaction before any work. On success the helper commits and then returns the result; on failure it rolls back so the connection is clean, then rethrows. The distractor returns the error as if it were a result, so the caller would think the work succeeded.',
    skills: [TX, 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-upsert-counter', title: 'An upsert counter',
    prompt: 'Arrange the lines into a statement that records one visit to a page (a `?` parameter): insert the page with `hits = 1` the first time, and add 1 to `hits` on later visits.',
    lines: ['INSERT INTO visits (page, hits)', 'VALUES (?, 1)', 'ON CONFLICT (page)', 'DO UPDATE SET hits = hits + 1;'],
    distractors: ['DO UPDATE SET hits = excluded.hits;'],
    hints: ['What value does `excluded.hits` hold here?'],
    explanation: 'The insert creates the row on the first visit. When the page already exists, the conflict on its primary key runs the update on the stored row, and `hits + 1` adds to the stored count. The distractor copies the attempted value, 1, which resets the counter.',
    skills: ['idempotency'],
  }),
  parsonsEx({
    slug: 'parsons-upsert-if-better', title: 'Keep only a better high score',
    prompt: 'Arrange the lines into an upsert for `scores(player, high_score)` that inserts new players and updates an existing player only when the new score is higher.',
    lines: ['INSERT INTO scores (player, high_score)', 'VALUES (?, ?)', 'ON CONFLICT (player) DO UPDATE', 'SET high_score = excluded.high_score', 'WHERE excluded.high_score > scores.high_score;'],
    hints: ['A DO UPDATE may have its own WHERE clause.', 'The SET comes before that WHERE.'],
    explanation: 'On conflict, the SET copies the incoming score, but the WHERE clause lets the update happen only when that score beats the stored one. A lower score leaves the row untouched, so the statement is safe to run in any order.',
  }),
]);

// ---------------------------------------------------------------- fill in the blanks
const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the query

Completion problems show a nearly finished query with a few blanks. They sit between reading SQL and writing it: you focus on the one decision each blank represents, such as which keyword turns a sum into a running total, or which alias makes a subquery correlated.

Type exactly what belongs in each blank. Extra spaces don't matter. SQL keywords are accepted in upper or lower case, but column names and aliases must match the snippet.

### Worked example

\`\`\`sql
SELECT rep, month,
  SUM(amount) OVER (PARTITION BY rep ___ BY month) AS running
FROM sales;
\`\`\`

The column is called \`running\`, so each row must add up the rep's months **up to and including** itself. An ordered window does exactly that, so the blank is \`ORDER\`. Without it, every row would show the rep's whole total.

### Common mistakes

- Typing a whole clause when the blank is one keyword or one alias.
- Reading only the blank's line. The column alias, the comment, or the prompt usually tells you what the blank must achieve.
`, [
  fillEx({
    slug: 'fill-distinct-having', title: 'Repeat customers',
    prompt: 'The query joins orders to their items, so each order appears once per item. Count each customer\'s **orders**, and keep only customers with at least two.',
    template: 'SELECT c.name, COUNT(___ o.id) AS orders\nFROM customers c\nJOIN orders o ON o.customer_id = c.id\nJOIN order_items oi ON oi.order_id = o.id\nGROUP BY c.id\n___ COUNT(DISTINCT o.id) >= 2;',
    blanks: [kw('DISTINCT'), kw('HAVING')],
    hints: ['The join multiplied each order by its items.', 'Which clause filters groups by an aggregate?'],
    explanation: '`COUNT(DISTINCT o.id)` collapses the item rows back to one per order. HAVING filters the groups after aggregation, which is the only place an aggregate condition can go.',
    skills: [JOINS, AGG],
  }),
  fillEx({
    slug: 'fill-pairs', title: 'Each pair once',
    prompt: 'Complete the self-join so each pair of same-department colleagues appears exactly once and nobody is paired with themselves.',
    template: 'SELECT a.name, b.name\nFROM employees a\nJOIN employees b\n  ON b.department = a.department\n  AND b.id ___ a.id;',
    blanks: [['>', '<']],
    hints: ['`<>` removes self-pairs but keeps both (A, B) and (B, A).'],
    explanation: 'A strict comparison keeps only one ordering of each pair and excludes self-pairs, because an id is never greater (or less) than itself. Either `>` or `<` works, as long as it is strict.',
    skills: [JOINS],
  }),
  fillEx({
    slug: 'fill-left-join-null', title: 'Customers with no orders',
    prompt: 'Complete the anti-join so it returns customers who have never placed an order.',
    template: 'SELECT c.name\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.id\nWHERE o.id ___;',
    blanks: [['IS NULL', 'is null']],
    hints: ['After a LEFT JOIN, what do the right table\'s columns hold when there was no match?', '`= NULL` is never true.'],
    explanation: 'Unmatched customers get NULL in every `orders` column, so `o.id IS NULL` keeps exactly them. A comparison with `= NULL` is unknown for every row and would return nothing.',
    skills: [JOINS],
  }),
  fillEx({
    slug: 'fill-not-exists', title: 'Managers of no one',
    prompt: 'Return employees who manage nobody, in a way that is safe even though the CEO\'s `manager_id` is NULL.',
    template: 'SELECT e.name\nFROM employees e\nWHERE ___ ___ (\n  SELECT 1 FROM employees r\n  WHERE r.manager_id = e.id\n);',
    blanks: [kw('NOT'), kw('EXISTS')],
    hints: ['The subquery selects the constant 1, so only whether a row exists matters.'],
    explanation: '`NOT EXISTS` keeps an employee when the correlated subquery finds no direct report. Unlike `NOT IN`, it is not broken by a NULL in the `manager_id` column.',
    skills: [JOINS],
  }),
  fillEx({
    slug: 'fill-filter-clause', title: 'The FILTER clause',
    prompt: 'Count all orders and shipped orders per region in one pass, using the standard FILTER syntax for the second count.',
    template: "SELECT region,\n  COUNT(*) AS total,\n  COUNT(*) ___ (WHERE status = 'shipped') AS shipped\nFROM orders\nGROUP BY region;",
    blanks: [kw('FILTER')],
    hints: ['The keyword attaches a WHERE condition to one aggregate.'],
    explanation: '`COUNT(*) FILTER (WHERE ...)` counts only the rows that pass its condition, while the plain `COUNT(*)` in the same query still counts every row. It is the cleaner spelling of `SUM(CASE WHEN ... THEN 1 ELSE 0 END)`.',
    skills: [AGG],
  }),
  fillEx({
    slug: 'fill-percentage', title: 'Shipped percentage',
    prompt: 'Complete the expression so a region with 2 shipped orders out of 3 shows `66.7`, not `66`.',
    template: "SELECT region,\n  ROUND(___ * COUNT(*) FILTER (WHERE status = 'shipped') / COUNT(*), 1) AS pct_shipped\nFROM orders\nGROUP BY region;",
    blanks: [['100.0', '100.00']],
    hints: ['Dividing two integers in SQLite gives an integer.'],
    explanation: 'Multiplying by the real number `100.0` makes the whole expression real, so the division keeps its fraction and ROUND can show one decimal. With the integer `100`, `200 / 3` is floored to 66.',
    skills: [AGG],
  }),
  fillEx({
    slug: 'fill-scalar-subquery', title: 'Above the company average',
    prompt: 'Return employees who earn more than the company-wide average salary.',
    template: 'SELECT name, salary\nFROM employees\nWHERE salary > (SELECT ___(salary) FROM employees);',
    blanks: [kw('AVG')],
    hints: ['The subquery must produce one number.'],
    explanation: 'The scalar subquery runs once and yields one value, the average salary, and the outer WHERE compares each row against it.',
  }),
  fillEx({
    slug: 'fill-correlated-alias', title: 'Correlate on the right alias',
    prompt: 'Complete the correlated subquery so each order is compared with the average of **its own** customer\'s orders.',
    template: 'SELECT o.id, o.customer, o.total_cents\nFROM orders o\nWHERE o.total_cents > (\n  SELECT AVG(x.total_cents)\n  FROM orders x\n  WHERE x.customer = ___.customer\n);',
    blanks: [['o']],
    hints: ['One alias belongs to the inner query and one to the outer query. Which one makes it per-row?'],
    explanation: 'Referring to the outer alias `o` ties the subquery to the current outer row, so the average is per customer. Writing `x.customer = x.customer` would be always true and compute the overall average.',
  }),
  fillEx({
    slug: 'fill-recursive-cte', title: 'A recursive CTE',
    prompt: 'Complete the recursive CTE that lists a category and all its descendants, starting from category 2.',
    template: 'WITH ___ tree(id, name) AS (\n  SELECT id, name FROM categories WHERE id = 2\n  UNION ___\n  SELECT c.id, c.name\n  FROM categories c JOIN tree t ON c.parent_id = t.id\n)\nSELECT name FROM tree;',
    blanks: [kw('RECURSIVE'), kw('ALL')],
    hints: ['One keyword after WITH allows the CTE to reference itself.', 'Which UNION keeps every row without a dedupe step?'],
    explanation: '`WITH RECURSIVE` lets the second SELECT read from `tree` itself. `UNION ALL` appends each level\'s rows; plain `UNION` would also work here but adds a dedupe pass that a tree does not need.',
    skills: ['recursion'],
  }),
  fillEx({
    slug: 'fill-over-partition', title: 'Numbering within departments',
    prompt: 'Complete the window so numbering restarts at 1 in each department, highest salary first.',
    template: 'SELECT name, department,\n  ROW_NUMBER() ___ (___ BY department ORDER BY salary DESC, id) AS rn\nFROM employees;',
    blanks: [kw('OVER'), kw('PARTITION')],
    hints: ['A window function is followed by one keyword and a parenthesized window definition.', 'Which clause splits rows into separate windows?'],
    explanation: '`OVER (...)` turns ROW_NUMBER into a window function, and `PARTITION BY department` gives each department its own numbering. The `id` tie-break makes the numbers deterministic when salaries tie.',
  }),
  fillEx({
    slug: 'fill-dense-rank', title: 'Ranks without gaps',
    prompt: 'For scores 900, 800, 800, 700 the leaderboard must show positions 1, 2, 2, 3. Fill in the function.',
    template: 'SELECT player, score,\n  ___() OVER (ORDER BY score DESC) AS position\nFROM scores;',
    blanks: [kw('DENSE_RANK')],
    hints: ['RANK would show 1, 2, 2, 4.'],
    explanation: '`DENSE_RANK` gives tied rows the same position and continues with the next number, so there is no gap. `RANK` skips to 4 after the tie, and `ROW_NUMBER` would number the tie 2 and 3.',
  }),
  fillEx({
    slug: 'fill-lag', title: 'Previous month',
    prompt: 'Complete the window function so `delta` is this month\'s amount minus the same rep\'s previous month.',
    template: 'SELECT rep, month,\n  amount - ___(amount) OVER (PARTITION BY rep ORDER BY month) AS delta\nFROM sales;',
    blanks: [kw('LAG')],
    hints: ['One function looks back a row, its sibling looks ahead.'],
    explanation: '`LAG(amount)` reads the previous row in the window, here the same rep\'s previous month. It is NULL on each rep\'s first month, so that delta is NULL too.',
  }),
  fillEx({
    slug: 'fill-moving-average', title: 'Two-month moving average',
    prompt: 'Complete the frame so each row averages the current month and the one before it.',
    template: 'SELECT rep, month,\n  AVG(amount) OVER (\n    PARTITION BY rep ORDER BY month\n    ROWS BETWEEN 1 ___ AND CURRENT ROW\n  ) AS moving_avg\nFROM sales;',
    blanks: [kw('PRECEDING')],
    hints: ['The frame starts one row before the current row.'],
    explanation: '`ROWS BETWEEN 1 PRECEDING AND CURRENT ROW` limits the window to a sliding strip of two rows. On a rep\'s first month only one row exists, so the average is just that month.',
  }),
  fillEx({
    slug: 'fill-on-delete', title: 'Choose the delete behavior',
    prompt: 'Deleting an order must delete its line items. Deleting a sales rep must keep their customers but clear the link.',
    template: 'CREATE TABLE order_items (\n  id INTEGER PRIMARY KEY,\n  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE ___\n);\nCREATE TABLE customers (\n  id INTEGER PRIMARY KEY,\n  rep_id INTEGER REFERENCES reps(id) ON DELETE SET ___\n);',
    blanks: [kw('CASCADE'), kw('NULL')],
    hints: ['One behavior removes the children; the other clears the child column.'],
    explanation: 'Line items have no meaning without their order, so CASCADE deletes them with it. A customer outlives their rep, so `SET NULL` clears `rep_id`, which is why that column is nullable.',
    skills: [SCHEMA],
  }),
  fillEx({
    slug: 'fill-excluded', title: 'The canonical upsert',
    prompt: 'Complete the upsert so an existing setting takes the **new** value.',
    template: 'INSERT INTO settings (key, value) VALUES (?, ?)\nON CONFLICT (key) DO UPDATE SET value = ___.value;',
    blanks: [['excluded']],
    hints: ['Plain `value` is the stored value. What name refers to the row you tried to insert?'],
    explanation: '`excluded` holds the attempted row, so `excluded.value` is the incoming value. Writing `value = value` would keep the old value and make the upsert a silent no-op.',
    skills: ['idempotency'],
  }),
  fillEx({
    slug: 'fill-rollback', title: 'Clean up after a failure',
    prompt: 'Complete the catch block so a failed transfer leaves no partial changes and the caller still sees the error.',
    template: "db.exec('BEGIN');\ntry {\n  debit.run(cents, fromId);\n  credit.run(cents, toId);\n  db.exec('COMMIT');\n} catch (err) {\n  db.exec('___');\n  ___ err;\n}",
    blanks: [kw('ROLLBACK'), ['throw']],
    hints: ['One statement discards provisional changes.', 'Which keyword sends the error on to the caller?'],
    explanation: 'ROLLBACK discards every change since BEGIN, including a debit that already succeeded, and leaves the connection outside any transaction. Rethrowing tells the caller that the transfer failed.',
    skills: [TX, 'error-handling'],
  }),
  fillEx({
    slug: 'fill-vocab-joins', title: 'Join vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Joining a table to itself under two aliases is a ___-join. A query that returns the rows with no match on the other side is an ___-join. When a one-to-many join repeats each parent row once per child, we say the join fans ___.',
    blanks: [['self'], ['anti'], ['out']],
    hints: ['These terms come from the Joins Mastery module.'],
    explanation: 'Self-joins relate rows within one table, such as employees and managers. Anti-joins find unmatched rows. A one-to-many join fans out, which is why counts after it need care.',
    skills: [JOINS],
  }),
  fillEx({
    slug: 'fill-vocab-aggregation', title: 'Aggregation vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'WHERE filters rows before grouping, and ___ filters groups after it. Putting a CASE expression inside SUM or COUNT is called conditional ___. Turning one tall status column into several wide columns is called a ___.',
    blanks: [['having'], ['aggregation'], ['pivot']],
    hints: ['These terms come from the Aggregation Deep Dive module.'],
    explanation: 'HAVING sees aggregates because it runs after grouping. Conditional aggregation answers several questions in one scan, and stacking those columns pivots a tall result into a wide one.',
    skills: [AGG],
  }),
  fillEx({
    slug: 'fill-vocab-subqueries', title: 'Subquery vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A subquery that refers to a column of the outer query is ___. A subquery in the FROM clause is called a ___ table. A recursive CTE has a base case and a recursive ___ that runs until it adds no new rows.',
    blanks: [['correlated'], ['derived'], ['step', 'member', 'term']],
    hints: ['These terms come from the Subqueries & CTEs module.'],
    explanation: 'Correlated subqueries are evaluated per outer row. Derived tables act as temporary tables in FROM. The recursive step joins against the rows found so far until the result stops growing.',
  }),
  fillEx({
    slug: 'fill-vocab-schema', title: 'Schema and index vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Storing each fact in exactly one place is called ___. An index on (a, b) cannot serve WHERE b = ? alone because of the leftmost-___ rule. An index that covers only rows matching a WHERE condition is a ___ index.',
    blanks: [['normalization', 'normalisation'], ['prefix'], ['partial']],
    hints: ['These terms come from the Schema Design & Integrity module.'],
    explanation: 'Normalization prevents update anomalies. A composite index is sorted by its first column first, so it cannot be searched by the second alone. A partial index keeps only the hot subset of rows.',
    skills: [SCHEMA],
  }),
]);

// ---------------------------------------------------------------- spot the bug
const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: a wrong number, a missing row, an error message, or a query that never finishes. Read the SQL, run the example rows through it in your head, and click the line that causes the problem.

SQL bugs are often silent. A join on the wrong column still returns rows. An \`AVG\` with \`ELSE 0\` still returns a number. The skill is to ask, for each line, "what grain are the rows at here, and what does this line do to them?"

### Worked example

\`\`\`sql
SELECT c.name, COUNT(*) AS orders
FROM customers c
JOIN orders o ON o.customer_id = c.id
JOIN order_items oi ON oi.order_id = o.id
GROUP BY c.id;
\`\`\`

Symptom: Ada placed 2 orders containing 5 items, but \`orders\` shows 5. Trace it: after line 4 every row is an **item**, so \`COUNT(*)\` counts items. The joins are correct; the bug is on line 1, which should count \`COUNT(DISTINCT o.id)\`.

### Common mistakes

- Clicking the line where the wrong value *shows up* instead of the line that *causes* it.
- Assuming a query is right because it returns rows. Check the grain and the NULLs.
`, [
  spotEx({
    slug: 'spot-wrong-fk', title: 'Prices from the wrong products',
    prompt: 'Order totals come out wrong: order 1 contains two keyboards, but its total uses the price of product 1, a monitor. Click the buggy line.',
    code: code`
      SELECT o.id, SUM(oi.qty * p.price_cents) AS total_cents
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      JOIN products p ON p.id = oi.order_id
      GROUP BY o.id;`,
    bugLines: [4],
    hints: ['Which column on `order_items` points at a product?'],
    explanation: 'Line 4 matches the product id against `oi.order_id`, so every item in order 1 is priced as product 1. It should follow the real foreign key: `ON p.id = oi.product_id`. The query still returns rows, which is why this bug hides well.',
    skills: ['debugging', JOINS],
  }),
  spotEx({
    slug: 'spot-fan-out-count', title: 'Order counts that are too high',
    prompt: 'Ada placed 2 orders containing 5 items in total. The report shows `orders = 5` for her. Click the buggy line.',
    code: code`
      SELECT c.name, COUNT(*) AS orders, SUM(oi.qty) AS units
      FROM customers c
      JOIN orders o ON o.customer_id = c.id
      JOIN order_items oi ON oi.order_id = o.id
      GROUP BY c.id;`,
    bugLines: [1],
    hints: ['After the item join, what does each row represent?'],
    explanation: 'The item join fans each order out to one row per item, so `COUNT(*)` on line 1 counts items. The joins are needed for `units`, so the fix is in the SELECT list: `COUNT(DISTINCT o.id) AS orders`.',
    skills: ['debugging', JOINS],
  }),
  spotEx({
    slug: 'spot-missing-ceo', title: 'The CEO disappears', difficulty: 1,
    prompt: 'The org report should list all 8 employees with their manager, but it returns only 7 rows. The missing one is the CEO. Click the buggy line.',
    code: code`
      SELECT e.name AS employee, m.name AS manager
      FROM employees e
      JOIN employees m ON m.id = e.manager_id
      ORDER BY e.id;`,
    bugLines: [3],
    hints: ['The CEO\'s `manager_id` is NULL. Which join keeps a row with no match?'],
    explanation: 'An inner join drops any row without a partner, and the CEO\'s NULL `manager_id` matches nobody. Line 3 should be a `LEFT JOIN`, which keeps the CEO with a NULL manager.',
    skills: ['debugging', JOINS],
  }),
  spotEx({
    slug: 'spot-pairs-twice', title: 'Every pair, twice',
    prompt: 'A "colleague pairs" report lists (Ada, Grace) and (Grace, Ada), and also (Ada, Ada). Each pair should appear once, with no self-pairs. Click the buggy line.',
    code: code`
      SELECT a.name, b.name
      FROM employees a
      JOIN employees b ON b.department = a.department
      ORDER BY a.id, b.id;`,
    bugLines: [3],
    hints: ['Matching on department alone pairs everyone in a department with everyone, including themselves.'],
    explanation: 'Line 3 matches on department only, so both orderings of each pair and each self-pair survive. Adding `AND b.id > a.id` to the join condition keeps one ordering and drops self-pairs.',
    skills: ['debugging', JOINS],
  }),
  spotEx({
    slug: 'spot-not-in-null', title: 'Nobody is a non-manager',
    prompt: 'The query should list employees who manage no one, and there are five of them. It returns zero rows. The CEO\'s `manager_id` is NULL. Click the buggy line.',
    code: code`
      SELECT name FROM employees
      WHERE id NOT IN (
        SELECT manager_id FROM employees
      );`,
    bugLines: [3],
    hints: ['What does the subquery return for the CEO\'s row?', 'What is `5 NOT IN (1, 2, NULL)`?'],
    explanation: 'The subquery on line 3 returns the CEO\'s NULL `manager_id` along with the real ids, and `x NOT IN (..., NULL)` is never true, so every row is filtered out. Filter the NULLs on line 3 (`WHERE manager_id IS NOT NULL`), or rewrite the check with `NOT EXISTS`.',
    skills: ['debugging', JOINS],
  }),
  spotEx({
    slug: 'spot-bare-column', title: 'A random customer per region',
    prompt: 'The regional revenue report shows a `customer` column, and its values change when the data is reloaded. Each region has several customers. Click the buggy line.',
    code: code`
      SELECT region, customer, SUM(total_cents) AS revenue
      FROM orders
      GROUP BY region
      ORDER BY region;`,
    bugLines: [1],
    hints: ['Is `customer` grouped or aggregated?'],
    explanation: 'Line 1 selects `customer`, which is neither in GROUP BY nor inside an aggregate. Each region has many customers, so SQLite picks an arbitrary one; standard SQL would reject the query. Remove the column or group by it too.',
    skills: ['debugging', AGG],
  }),
  spotEx({
    slug: 'spot-avg-else-zero', title: 'Averages that are too low',
    prompt: 'In the north region, shipped orders average 4000 cents and pending orders average 2000 cents, but the report shows much lower numbers for both. Click the buggy lines.',
    code: code`
      SELECT region,
        AVG(CASE WHEN status = 'shipped' THEN total_cents ELSE 0 END) AS avg_shipped,
        AVG(CASE WHEN status = 'pending' THEN total_cents ELSE 0 END) AS avg_pending
      FROM orders
      GROUP BY region;`,
    bugLines: [2, 3],
    hints: ['Which rows contribute a 0 to each AVG?', 'Which value does AVG skip?'],
    explanation: 'Both AVG lines turn the other rows into zeros, and AVG counts zeros as data, so each average is diluted by every non-matching order. Drop `ELSE 0` on lines 2 and 3 so the other rows become NULL, which AVG skips.',
    skills: ['debugging', AGG],
  }),
  spotEx({
    slug: 'spot-integer-percent', title: 'Percentages without decimals',
    prompt: 'A region with 2 shipped orders out of 3 shows `pct_shipped = 66` instead of about `66.67`. Click the buggy line.',
    code: code`
      SELECT region,
        100 * COUNT(*) FILTER (WHERE status = 'shipped') / COUNT(*) AS pct_shipped
      FROM orders
      GROUP BY region;`,
    bugLines: [2],
    hints: ['What type do you get when you divide two integers in SQLite?'],
    explanation: 'Every value on line 2 is an integer, so `200 / 3` is floored to 66. Multiplying by `100.0` makes the expression real and keeps the fraction.',
    skills: ['debugging', AGG],
  }),
  spotEx({
    slug: 'spot-correlated-self', title: 'Compared with the whole company',
    prompt: 'The query should find employees above **their own department\'s** average, but the result matches "above the company average" exactly. Click the buggy line.',
    code: code`
      SELECT e.name
      FROM employees e
      WHERE e.salary > (
        SELECT AVG(d.salary)
        FROM employees d
        WHERE d.department = d.department
      );`,
    bugLines: [6],
    hints: ['Does the inner WHERE mention the outer alias at all?'],
    explanation: 'Line 6 compares `d.department` with itself, which is true for every row, so the subquery averages the whole table. It should be `d.department = e.department` to correlate with the outer row.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-scalar-first-row', title: 'Negative gaps to the top',
    prompt: '`gap` should be how far each salary is below the top salary, but most gaps are negative. Click the buggy line.',
    code: code`
      SELECT name,
        (SELECT salary FROM employees ORDER BY salary LIMIT 1) - salary AS gap
      FROM employees;`,
    bugLines: [2],
    hints: ['Which salary does `ORDER BY salary LIMIT 1` pick?'],
    explanation: 'The scalar subquery on line 2 sorts ascending, so it returns the **lowest** salary. Use `ORDER BY salary DESC LIMIT 1`, or simply `SELECT MAX(salary) FROM employees`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-recursive-loop', title: 'A query that never finishes',
    prompt: 'This org-chart query runs until it is killed, and its partial output repeats the CEO at depth 1, 2, 3, and so on. Click the buggy line.',
    code: code`
      WITH RECURSIVE chain(id, name, depth) AS (
        SELECT id, name, 0 FROM employees WHERE manager_id IS NULL
        UNION ALL
        SELECT e.id, e.name, c.depth + 1
        FROM employees e JOIN chain c ON e.id = c.id
      )
      SELECT * FROM chain;`,
    bugLines: [5],
    hints: ['The recursive step should find the people one level *below* the rows already found.'],
    explanation: 'Line 5 joins each found row to itself, so every step re-emits the same person one level deeper and the recursion never runs out of new rows. It should be `ON e.manager_id = c.id`, which walks down to direct reports and stops at the leaves.',
    skills: ['debugging', 'recursion'],
  }),
  spotEx({
    slug: 'spot-where-window', title: 'Misuse of a window function',
    prompt: 'The "top earner per department" query fails with `misuse of aliased window function rn`. Click the buggy line.',
    code: code`
      SELECT name, department,
        ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC, id) AS rn
      FROM employees
      WHERE rn = 1;`,
    bugLines: [4],
    hints: ['When are window functions computed relative to WHERE?'],
    explanation: 'Window functions run after WHERE, so `rn` has no value yet when line 4 is evaluated, and SQLite rejects the query. Move the windowed query into a subquery or CTE and apply `WHERE rn = 1` in the outer query.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-running-total', title: 'Running totals that never run',
    prompt: 'Ada sold 500, 800, 600 in January to March. The `running` column should read 500, 1300, 1900, but it shows 1900 on every row. Click the buggy line.',
    code: code`
      SELECT rep, month, amount,
        SUM(amount) OVER (PARTITION BY rep) AS running
      FROM sales
      ORDER BY rep, month;`,
    bugLines: [2],
    hints: ['What turns a windowed SUM into a running total?', 'The ORDER BY on line 4 only orders the output.'],
    explanation: 'Without ORDER BY inside OVER, the window is the whole partition, so each row gets the rep\'s total. Line 2 needs `OVER (PARTITION BY rep ORDER BY month)`. The outer ORDER BY on line 4 sorts the result rows but does not change the window.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-lag-no-partition', title: 'Grace compared with Ada',
    prompt: 'Grace\'s first month shows a delta of -300, computed from Ada\'s last month. It should be NULL. Click the buggy line.',
    code: code`
      SELECT rep, month, amount,
        amount - LAG(amount) OVER (ORDER BY rep, month) AS delta
      FROM sales
      ORDER BY rep, month;`,
    bugLines: [2],
    hints: ['How many windows does this query define?'],
    explanation: 'Line 2 uses a single window over all reps, so the row before Grace\'s first month is Ada\'s last month. `OVER (PARTITION BY rep ORDER BY month)` gives each rep a separate window, and LAG returns NULL at each rep\'s start.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-cascade-invoices', title: 'Invoices vanished',
    prompt: 'Finance rules say a customer with invoices must never be deleted. An admin deleted a customer and 40 invoices disappeared with no error. Click the buggy line.',
    code: code`
      CREATE TABLE invoices (
        id INTEGER PRIMARY KEY,
        customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
        amount_cents INTEGER NOT NULL CHECK (amount_cents > 0)
      );`,
    bugLines: [3],
    hints: ['Which ON DELETE behavior refuses the parent delete?'],
    explanation: 'Line 3 tells the database to delete children along with the parent. The rule needs the default behavior (no ON DELETE clause, or `ON DELETE RESTRICT`), which makes the customer delete fail while invoices exist.',
    skills: ['debugging', SCHEMA],
  }),
  spotEx({
    slug: 'spot-index-order', title: 'The index is ignored',
    prompt: 'The account page runs the query below. `EXPLAIN QUERY PLAN` still shows `SCAN orders` even though an index was added for it. Click the buggy line.',
    code: code`
      CREATE INDEX ix_orders_date_customer ON orders (placed_at, customer_id);

      SELECT id, placed_at FROM orders
      WHERE customer_id = ?
      ORDER BY placed_at;`,
    bugLines: [1],
    hints: ['Which column does the index sort by first?', 'Think of a phone book sorted by last name, then first name.'],
    explanation: 'The query filters on `customer_id`, but line 1 builds the index with `placed_at` first. By the leftmost-prefix rule the index cannot be searched by its second column alone. `ON orders (customer_id, placed_at)` serves both the filter and the ordering.',
    skills: ['debugging', 'scalability'],
  }),
  spotEx({
    slug: 'spot-swallowed-error', title: 'A poisoned connection',
    prompt: 'After one transfer fails on an overdraft, the caller is told nothing, and the next `transfer` call throws `cannot start a transaction within a transaction`. Click the buggy line.',
    code: code`
      function transfer(db, fromId, toId, cents) {
        db.exec('BEGIN');
        try {
          debit.run(cents, fromId);
          credit.run(cents, toId);
          db.exec('COMMIT');
        } catch (err) {
          console.error(err);
        }
      }`,
    bugLines: [8],
    hints: ['After the failure, is the transaction ever closed?', 'Does the error reach the caller?'],
    explanation: 'The catch block on line 8 only logs. It never runs ROLLBACK, so the connection stays inside the open transaction, and it never rethrows, so the caller thinks the transfer worked. Replace it with `db.exec(\'ROLLBACK\'); throw err;`.',
    skills: ['debugging', TX],
  }),
  spotEx({
    slug: 'spot-set-value-value', title: 'Settings that never change',
    prompt: 'Saving `theme = dark` reports success, but the stored theme stays `light`. Click the buggy line.',
    code: code`
      INSERT INTO settings (key, value)
      VALUES (?, ?)
      ON CONFLICT (key)
      DO UPDATE SET value = value;`,
    bugLines: [4],
    hints: ['Inside DO UPDATE, which name refers to the stored value and which to the incoming one?'],
    explanation: 'Plain `value` in line 4 is the stored value, so the update copies the old value onto itself. It should be `SET value = excluded.value`, which uses the row you tried to insert.',
    skills: ['debugging', 'idempotency'],
  }),
  spotEx({
    slug: 'spot-or-replace', title: 'Notes deleted on rename',
    prompt: 'Updating a contact\'s name by email gives the contact a new `id`, and all of its notes (which reference `contacts(id) ON DELETE CASCADE`) disappear. Click the buggy line.',
    code: code`
      INSERT OR REPLACE
      INTO contacts (email, name, updated_at)
      VALUES (?, ?, ?);`,
    bugLines: [1],
    hints: ['What does OR REPLACE do with the conflicting row?'],
    explanation: '`INSERT OR REPLACE` deletes the conflicting row and inserts a new one, so the id changes and the cascade removes the notes. A real upsert, `INSERT ... ON CONFLICT (email) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`, keeps the row and its id.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-average-of-averages', title: 'A global average that is too high',
    prompt: 'Shard A has 1 order averaging 1000 cents; shard B has 3 orders averaging 200 cents. The true average is 400, but `globalAverage` returns 600. Each shard object has `avg` and `count`. Click the buggy lines.',
    code: code`
      function globalAverage(shards) {
        let sum = 0;
        let count = 0;
        for (const s of shards) {
          sum += s.avg;
          count += s.count;
        }
        return sum / shards.length;
      }`,
    bugLines: [5, 8],
    hints: ['Each shard\'s total is its average times its count.', 'Divide by the number of orders, not the number of shards.'],
    explanation: 'Line 5 adds averages instead of totals, and line 8 divides by the number of shards, so a one-order shard weighs as much as a big one. Accumulate `s.avg * s.count` on line 5 and return `sum / count` on line 8: (1000 + 600) / 4 = 400.',
    skills: ['debugging', 'partitioning'],
  }),
]);

// ---------------------------------------------------------------- matching
const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas, such as a SQL construct and the job it does, or a window expression and the column it produces. This course has many constructs that look alike but behave differently: \`RANK\` and \`DENSE_RANK\`, \`UNION\` and \`UNION ALL\`, an upsert and \`INSERT OR REPLACE\`. Seeing them side by side is how you learn to tell them apart.

### Worked example

Match each ranking function with its output for salaries 9500, 7600, 7600, 6400:

- \`ROW_NUMBER()\` → 1, 2, 3, 4 (every row gets its own number)
- \`RANK()\` → 1, 2, 2, 4 (ties share a number, then a gap)
- \`DENSE_RANK()\` → 1, 2, 2, 3 (ties share a number, no gap)

Start with the one you are sure of. If you know \`ROW_NUMBER\` never repeats a number, only one option fits it, and the remaining two differ only in the gap.

### Common mistakes

- Guessing early. Do the pairs you are sure of first, then reason about the rest.
- Matching on a familiar word in the option instead of what the construct actually does.
`, [
  matchEx({
    slug: 'match-join-kinds', title: 'Kinds of join',
    prompt: 'Match each join pattern with what it is for.',
    pairs: [['`JOIN ... ON`', 'Keep only rows with a match on both sides'], ['`LEFT JOIN ... ON`', 'Keep every left row, with NULLs where nothing matched'], ['`employees e JOIN employees m`', 'Relate rows inside one table, like staff to manager'], ['`WHERE NOT EXISTS (...)`', 'Find rows that have no match at all']],
    hints: ['Two aliases for the same table is the giveaway for one of these.'],
    explanation: 'Inner joins keep matched pairs only; LEFT JOIN also keeps unmatched left rows. A self-join uses two aliases for one table to follow a relationship inside it, and NOT EXISTS is the safest anti-join.',
    skills: [JOINS],
  }),
  matchEx({
    slug: 'match-pipeline', title: 'The grouped-query pipeline',
    prompt: 'Match each clause with the stage it performs.',
    pairs: [['`WHERE`', 'Drops individual rows before grouping'], ['`GROUP BY`', 'Folds the surviving rows into groups'], ['`HAVING`', 'Drops whole groups using aggregates'], ['`ORDER BY`', 'Sorts the finished report'], ['`LIMIT`', 'Caps how many result rows come back']],
    explanation: 'The clauses run as a pipeline: rows are filtered, grouped, summarized, groups are filtered, and the report is sorted and capped. That order is why aggregates belong in HAVING, not WHERE.',
    skills: [AGG],
  }),
  matchEx({
    slug: 'match-conditional-agg', title: 'Conditional aggregates', difficulty: 2,
    prompt: 'Match each expression with what it computes over a group of orders.',
    pairs: [["`SUM(CASE WHEN status = 'shipped' THEN total_cents ELSE 0 END)`", 'Revenue from shipped orders'], ["`COUNT(CASE WHEN status = 'shipped' THEN 1 END)`", 'How many orders shipped'], ["`COUNT(CASE WHEN status = 'shipped' THEN 1 ELSE 0 END)`", 'How many orders there are in total'], ["`AVG(CASE WHEN status = 'shipped' THEN total_cents END)`", 'Average value of a shipped order'], ["`AVG(CASE WHEN status = 'shipped' THEN total_cents ELSE 0 END)`", 'An average diluted by zeros']],
    hints: ['COUNT counts every non-NULL value, and 0 is not NULL.', 'AVG skips NULLs but includes zeros.'],
    explanation: 'The ELSE branch decides what non-matching rows contribute. Zeros are harmless in SUM but counted by COUNT and averaged by AVG; NULLs (a missing ELSE) are skipped by both, which is what makes COUNT and AVG filter correctly.',
    skills: [AGG],
  }),
  matchEx({
    slug: 'match-subquery-kinds', title: 'Kinds of subquery',
    prompt: 'Match each subquery with its kind.',
    pairs: [['`WHERE salary > (SELECT AVG(salary) FROM employees)`', 'Scalar: one value computed once'], ['`WHERE salary > (SELECT AVG(d.salary) FROM employees d WHERE d.department = e.department)`', 'Correlated: evaluated per outer row'], ['`FROM (SELECT customer, SUM(total_cents) AS t FROM orders GROUP BY customer)`', 'Derived table: a query used as a table'], ['`WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id)`', 'Existence test: true if any row matches']],
    hints: ['Look for whether the inner query mentions an outer alias, and where the subquery sits.'],
    explanation: 'A scalar subquery yields one value. A correlated one mentions the outer row, so its answer differs per row. A subquery in FROM acts as a table, and EXISTS only asks whether at least one row comes back.',
  }),
  matchEx({
    slug: 'match-cte-parts', title: 'Parts of a recursive CTE',
    prompt: 'Match each piece of a recursive CTE with its role.',
    pairs: [['`WITH RECURSIVE chain(...) AS (`', 'Declares a CTE that may refer to itself'], ['`SELECT ... WHERE manager_id IS NULL`', 'Base case that seeds the first rows'], ['`UNION ALL`', 'Appends every new row without deduping'], ['`JOIN chain c ON c.id = e.manager_id`', 'Recursive step that walks one level down'], ['`UNION`', 'Appends rows but removes duplicates, which can stop cycles']],
    explanation: 'The base case runs once, and the recursive step repeatedly joins the table to the rows found so far until nothing new appears. UNION ALL keeps every row; UNION dedupes, which costs time but can break cycles in graph data.',
    skills: ['recursion'],
  }),
  matchEx({
    slug: 'match-ranking', title: 'Ranking functions at a tie', difficulty: 2,
    prompt: 'Salaries in one department are 9500, 7600, 7600, 6400. Match each window function with the values it produces, in that order.',
    pairs: [['`ROW_NUMBER() OVER (ORDER BY salary DESC, id)`', '1, 2, 3, 4'], ['`RANK() OVER (ORDER BY salary DESC)`', '1, 2, 2, 4'], ['`DENSE_RANK() OVER (ORDER BY salary DESC)`', '1, 2, 2, 3'], ['`NTILE(2) OVER (ORDER BY salary DESC, id)`', '1, 1, 2, 2']],
    hints: ['NTILE splits the ordered rows into that many equal buckets.'],
    explanation: 'ROW_NUMBER never repeats; RANK repeats at ties then skips; DENSE_RANK repeats without skipping. NTILE(2) puts the first half of the rows in bucket 1 and the second half in bucket 2.',
  }),
  matchEx({
    slug: 'match-window-aggs', title: 'Window aggregates', difficulty: 2,
    prompt: 'Match each expression (over the `sales` table) with the column it produces.',
    pairs: [['`SUM(amount) OVER (PARTITION BY rep ORDER BY month)`', 'Running total for each rep'], ['`SUM(amount) OVER (PARTITION BY rep)`', 'The rep\'s full total on every row'], ['`LAG(amount) OVER (PARTITION BY rep ORDER BY month)`', 'The rep\'s amount in the previous month'], ['`LEAD(amount) OVER (PARTITION BY rep ORDER BY month)`', 'The rep\'s amount in the following month'], ['`AVG(amount) OVER (PARTITION BY rep ORDER BY month ROWS BETWEEN 1 PRECEDING AND CURRENT ROW)`', 'Two-month moving average']],
    hints: ['ORDER BY inside OVER is what makes a SUM run.'],
    explanation: 'An ordered window sums up to the current row; an unordered one sums the whole partition. LAG and LEAD peek one row back or ahead, and an explicit ROWS frame turns AVG into a sliding average.',
  }),
  matchEx({
    slug: 'match-constraints', title: 'Constraints and the rules they enforce',
    prompt: 'Match each piece of DDL with the rule it enforces.',
    pairs: [['`PRIMARY KEY (student_id, course_id)`', 'The same pair can be stored only once'], ['`CHECK (price_cents > 0)`', 'A single column must stay in range'], ['`CHECK (ends_at > starts_at)`', 'One column is compared with another'], ['`NOT NULL`', 'A value must always be supplied'], ['`REFERENCES customers(id)`', 'The value must point at an existing parent'], ['`ON DELETE CASCADE`', 'Children are removed along with their parent']],
    explanation: 'Constraints move business rules into the database, where no script or admin tool can bypass them. Keys stop duplicates, CHECK enforces row rules (including cross-column ones), and foreign keys with ON DELETE decide what happens to children.',
    skills: [SCHEMA],
  }),
  matchEx({
    slug: 'match-indexes', title: 'Which index for which job',
    prompt: 'Match each index with the job it does best.',
    pairs: [['`CREATE INDEX ix_items_order ON order_items (order_id)`', 'Speeds up joins along a foreign key'], ['`CREATE INDEX ix_orders_cust_date ON orders (customer_id, placed_at)`', 'One customer\'s orders, already in date order'], ['`CREATE UNIQUE INDEX ux_users_email ON users (email)`', 'Fast lookup and a no-duplicates rule at once'], ["`CREATE INDEX ix_jobs_pending ON jobs (created_at) WHERE status = 'pending'`", 'Indexes only the small hot subset of rows']],
    hints: ['A trailing WHERE in CREATE INDEX makes it partial.'],
    explanation: 'Foreign-key columns are the first to index because every join walks them. A composite index serves its leftmost column and then orders by the next. A unique index is both a lookup structure and a constraint, and a partial index stays small by covering only the rows a hot query reads.',
    skills: ['scalability'],
  }),
  matchEx({
    slug: 'match-write-strategies', title: 'Insert strategies on a duplicate key', difficulty: 2,
    prompt: 'Match each statement with what happens when the key already exists.',
    pairs: [['`INSERT INTO ... VALUES (...)`', 'Throws a constraint error'], ['`INSERT ... ON CONFLICT (key) DO NOTHING`', 'Skips the new row silently'], ['`INSERT ... ON CONFLICT (key) DO UPDATE SET ...`', 'Updates the existing row in place'], ['`INSERT OR REPLACE INTO ...`', 'Deletes the old row and inserts a fresh one'], ['`excluded.value`', 'The value from the row you tried to insert']],
    hints: ['Only one of these changes the row\'s identity.'],
    explanation: 'A plain INSERT refuses duplicates. DO NOTHING ignores them, DO UPDATE merges into the existing row and keeps its id, and OR REPLACE deletes then reinserts, which can change the id and fire cascades. `excluded` names the attempted row inside DO UPDATE.',
    skills: ['idempotency'],
  }),
  matchEx({
    slug: 'match-transaction-steps', title: 'Transaction building blocks',
    prompt: 'Match each part of a transactional write with its purpose.',
    pairs: [["`db.exec('BEGIN')`", 'Starts a group of provisional changes'], ["`db.exec('COMMIT')`", 'Makes every change permanent together'], ["`db.exec('ROLLBACK')`", 'Discards all changes since the start'], ['`throw err` in the catch block', 'Tells the caller the operation failed'], ['`CHECK (balance_cents >= 0)`', 'Makes an overdraft throw inside the transaction']],
    explanation: 'BEGIN and COMMIT bracket the unit of work; ROLLBACK undoes it on failure and leaves the connection clean; rethrowing reports the failure. A CHECK constraint is what turns a business rule violation into an error that triggers the rollback.',
    skills: [TX],
  }),
  matchEx({
    slug: 'match-scale-terms', title: 'SQL at scale',
    prompt: 'Match each term from the systems view with its meaning.',
    pairs: [['materialized rollup', 'A small summary table updated as events arrive'], ['read replica', 'A copy that serves reads and may lag the primary'], ['shard key', 'Decides which database holds a given row'], ['scatter-gather', 'Ask every shard, then merge their answers'], ['read-your-writes routing', 'Send a user\'s reads to the primary right after they write']],
    explanation: 'A rollup moves aggregation work from read time to write time. Replicas spread read load but lag, which is why recent writers read from the primary. The shard key decides which queries hit one shard and which must scatter to all of them and gather the results.',
    skills: ['system-design'],
  }),
]);

// ---------------------------------------------------------------- worked examples
const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, and it works best when you stay active.

At each checkpoint, **predict the next step before you reveal it**. For SQL, that usually means predicting the rows: how many there are, what a column holds, or which rows a filter keeps. Write the small table down if it helps.

### Worked example

This lesson's exercises *are* the worked examples. Try this routine on each one:

1. Read the step and the sample data in the prompt.
2. Answer the checkpoint by tracing the rows yourself, for example "after this join Ada has 5 rows".
3. Lock it in, then compare with the next step.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Predicting from the query's intent instead of tracing the rows. The bugs in this course hide exactly in that gap.
`, [
  stepsEx({
    slug: 'worked-fan-out', title: 'Counting after a fan-out',
    prompt: 'Goal: one row per customer with `orders`, `shipping_cents`, and `units`. Ada has two orders, each with a 500-cent shipping fee on the `orders` row. Order 1 has 2 item rows and order 2 has 3 item rows.',
    steps: [
      { text: 'Start with `FROM customers c JOIN orders o ON o.customer_id = c.id`. Ada has 2 rows, one per order. Next, join `order_items oi ON oi.order_id = o.id` to get the units.',
        question: 'How many rows does Ada have after the item join?', options: ['2', '5', '6'], answer: 1 },
      { text: 'Ada has 2 + 3 = **5** rows, one per item. Each order\'s columns repeat on every one of its item rows.',
        question: 'What does `SUM(o.shipping_cents)` give for Ada now?', options: ['1000', '2500', '500'], answer: 1 },
      { text: 'The 500-cent fee repeats on all 5 rows, so the sum is 2500 instead of 1000. `COUNT(DISTINCT o.id)` fixes the order count (2), but the shipping sum needs a different fix.',
        question: 'Would `SUM(DISTINCT o.shipping_cents)` fix the shipping total?', options: ['Yes, it gives 1000', 'No, both fees are 500, so it gives 500'], answer: 1 },
      { text: 'DISTINCT removes equal **values**, not repeated orders, so two equal fees collapse into one. The reliable fix is to aggregate items at the order grain first, then join one row per order:\n\n```sql\nWITH per_order AS (\n  SELECT o.id, o.customer_id, o.shipping_cents, SUM(oi.qty) AS units\n  FROM orders o\n  JOIN order_items oi ON oi.order_id = o.id\n  GROUP BY o.id\n)\nSELECT c.name, COUNT(*) AS orders,\n       SUM(p.shipping_cents) AS shipping_cents, SUM(p.units) AS units\nFROM customers c\nJOIN per_order p ON p.customer_id = c.id\nGROUP BY c.id;\n```\n\nAda now gets orders 2, shipping 1000, and the correct unit total.' },
    ],
    hints: ['After a one-to-many join, every parent column repeats once per child.'],
    explanation: 'Joining through a one-to-many relationship changes the grain of the rows from orders to items, so order-level counts and sums are multiplied. Collapsing items to one row per order in a CTE restores the order grain before the customer-level aggregation.',
    skills: [JOINS, AGG],
  }),
  stepsEx({
    slug: 'worked-org-chart', title: 'Managers and direct reports',
    prompt: 'Goal: list every employee with their manager\'s name (or `(none)`) and their number of direct reports. Data: Ada (id 1, no manager), Grace (id 2, manager 1), Linus (id 3, manager 2).',
    steps: [
      { text: 'A self-join pairs each employee `e` with their manager `m`: `FROM employees e JOIN employees m ON m.id = e.manager_id`.',
        question: 'How many rows does this inner join return?', options: ['2', '3'], answer: 0 },
      { text: 'Only 2: Ada\'s `manager_id` is NULL, so she matches nobody and the inner join drops her. Switch to `LEFT JOIN employees m`.',
        question: 'What is `m.name` on Ada\'s row now?', options: ['NULL', "'Ada'", 'Her row is still missing'], answer: 0 },
      { text: 'Ada is back with a NULL manager. To print `(none)` instead, wrap the column: `COALESCE(m.name, \'(none)\')`. Now count direct reports with a second LEFT JOIN: `LEFT JOIN employees r ON r.manager_id = e.id`.',
        question: 'For Linus, who manages nobody, what do `COUNT(*)` and `COUNT(r.id)` give?', options: ['1 and 0', '0 and 0', '1 and 1'], answer: 0 },
      { text: 'Linus still has one row (the LEFT JOIN kept him), so `COUNT(*)` is 1, but `r.id` is NULL on it, so `COUNT(r.id)` is 0. Final query:\n\n```sql\nSELECT e.name,\n       COALESCE(m.name, \'(none)\') AS manager,\n       COUNT(r.id) AS reports\nFROM employees e\nLEFT JOIN employees m ON m.id = e.manager_id\nLEFT JOIN employees r ON r.manager_id = e.id\nGROUP BY e.id\nORDER BY e.id;\n```\n\nResult: Ada / (none) / 1, Grace / Ada / 1, Linus / Grace / 0.' },
    ],
    hints: ['The top of a hierarchy has no parent row to match.'],
    explanation: 'Two aliases of one table follow the manager relationship in both directions. LEFT JOINs keep the CEO and the people with no reports, and `COUNT(r.id)` counts only real matches because it skips the NULLs that unmatched rows carry.',
    skills: [JOINS],
  }),
  stepsEx({
    slug: 'worked-anti-join', title: 'Customers who never ordered',
    prompt: 'Goal: return customers with no orders. Some orders are guest checkouts whose `customer_id` is NULL.',
    steps: [
      { text: 'First attempt:\n\n```sql\nSELECT name FROM customers\nWHERE id NOT IN (SELECT customer_id FROM orders);\n```',
        question: 'Given the guest orders, what does this return?', options: ['The customers with no orders', 'No rows at all', 'Every customer'], answer: 1 },
      { text: 'The subquery list contains a NULL from the guest orders. `5 NOT IN (1, 2, NULL)` is unknown, never true, so every customer is dropped. You need a test that only asks "does a matching row exist?"',
        question: 'Which rewrite is safe?', options: ['`WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id)`', '`WHERE id NOT IN (SELECT customer_id FROM orders) OR id IS NULL`'], answer: 0 },
      { text: '`NOT EXISTS` with a correlated subquery checks each customer for a matching order. A NULL `customer_id` never equals `c.id`, so guest orders simply do not match anyone. The same question can be asked with a LEFT JOIN.',
        question: 'After `LEFT JOIN orders o ON o.customer_id = c.id`, which WHERE keeps customers with no orders?', options: ['`WHERE o.id IS NULL`', '`WHERE o.customer_id = NULL`', '`WHERE o.id IS NOT NULL`'], answer: 0 },
      { text: 'Both safe forms:\n\n```sql\nSELECT c.name FROM customers c\nWHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id);\n\nSELECT c.name FROM customers c\nLEFT JOIN orders o ON o.customer_id = c.id\nWHERE o.id IS NULL;\n```\n\nTest on `o.id`, a column that is never NULL for a real order, so NULL can only mean "no match".' },
    ],
    hints: ['Any comparison with NULL is unknown, and NOT of unknown is still unknown.'],
    explanation: '`NOT IN` breaks as soon as its list contains a NULL. `NOT EXISTS` and LEFT JOIN plus `IS NULL` only ask whether a match exists, so NULL keys cannot hide every row.',
    skills: [JOINS],
  }),
  stepsEx({
    slug: 'worked-monthly-report', title: 'A monthly revenue report',
    prompt: 'Goal: shipped revenue per month, keeping months with at least 10000 cents. Orders: Jan 5 shipped 6000, Jan 20 shipped 5000, Jan 25 pending 9000, Feb 3 shipped 4000, Feb 9 cancelled 8000, Mar 1 shipped 12000.',
    steps: [
      { text: 'The pipeline starts with the row filter: `WHERE status = \'shipped\'`.',
        question: 'How many rows survive the WHERE?', options: ['4', '6', '3'], answer: 0 },
      { text: 'Four shipped rows remain: Jan 5, Jan 20, Feb 3, Mar 1. Now group them by month with `GROUP BY substr(placed_at, 1, 7)` and sum `total_cents`.',
        question: 'What are the monthly sums?', options: ['Jan 11000, Feb 4000, Mar 12000', 'Jan 20000, Feb 12000, Mar 12000', 'Jan 6000, Feb 4000, Mar 12000'], answer: 0 },
      { text: 'January is 6000 + 5000 = 11000 (the pending order never reached a group), February 4000, March 12000. Next, filter groups with `HAVING SUM(total_cents) >= 10000`.',
        question: 'Which months remain?', options: ['January and March', 'Only March', 'All three'], answer: 0 },
      { text: 'Final query:\n\n```sql\nSELECT substr(placed_at, 1, 7) AS month,\n       COUNT(*) AS n,\n       SUM(total_cents) AS revenue_cents\nFROM orders\nWHERE status = \'shipped\'\nGROUP BY month\nHAVING SUM(total_cents) >= 10000\nORDER BY month;\n```\n\nIf the status test had been in HAVING instead, January would have included the pending 9000 and the sums would be wrong.' },
    ],
    hints: ['WHERE prunes rows, then GROUP BY, then HAVING prunes groups.'],
    explanation: 'Each clause acts on the output of the one before it. Filtering rows first keeps unwanted statuses out of every sum, and HAVING then judges whole months by their totals.',
    skills: [AGG],
  }),
  stepsEx({
    slug: 'worked-pivot', title: 'A wide status report',
    prompt: 'Goal: one row per region with `shipped_cents`, `pending_cents`, and `avg_shipped`. North has orders shipped 4000, shipped 2000, pending 3000. South has one order, pending 1000.',
    steps: [
      { text: 'Use one conditional SUM per column: `SUM(CASE WHEN status = \'shipped\' THEN total_cents ELSE 0 END) AS shipped_cents`.',
        question: 'What is north\'s `shipped_cents`?', options: ['6000', '9000', '4000'], answer: 0 },
      { text: 'North: 4000 + 2000 + 0 = 6000. The pending order contributes 0.',
        question: 'What is south\'s `shipped_cents`?', options: ['0', 'NULL', 'South has no row'], answer: 0 },
      { text: 'South still forms a group (it has an order), and its only row contributes 0, so the SUM is 0. Now the average: try `AVG(CASE WHEN status = \'shipped\' THEN total_cents ELSE 0 END)`.',
        question: 'What does that give for north?', options: ['2000', '3000'], answer: 0 },
      { text: 'It averages 4000, 2000, and the pending row\'s 0, giving 2000. The real average shipped order is 3000. Remove the ELSE so the pending row becomes NULL, which AVG skips.',
        question: 'With the ELSE removed, what is south\'s `avg_shipped`?', options: ['NULL', '0', '1000'], answer: 0 },
      { text: 'South has no shipped orders, so AVG sees only NULLs and returns NULL, which honestly means "no data". Final query:\n\n```sql\nSELECT region,\n  SUM(CASE WHEN status = \'shipped\' THEN total_cents ELSE 0 END) AS shipped_cents,\n  SUM(CASE WHEN status = \'pending\' THEN total_cents ELSE 0 END) AS pending_cents,\n  AVG(CASE WHEN status = \'shipped\' THEN total_cents END) AS avg_shipped\nFROM orders\nGROUP BY region\nORDER BY region;\n```' },
    ],
    hints: ['To SUM, 0 and NULL both add nothing. To AVG, they are very different.'],
    explanation: 'Conditional aggregation answers several questions in one scan. `ELSE 0` is fine inside SUM, but AVG and COUNT need non-matching rows to be NULL so they are skipped rather than counted.',
    skills: [AGG],
  }),
  stepsEx({
    slug: 'worked-dept-average', title: 'Above the department average',
    prompt: 'Goal: employees paid more than **their own** department\'s average. Engineering: Ada 9000, Linus 7000, Grace 8000. Sales: Bob 5000, Eve 3000.',
    steps: [
      { text: 'Start with a scalar subquery: `WHERE salary > (SELECT AVG(salary) FROM employees)`. The company average is 32000 / 5 = 6400.',
        question: 'Who does this version return?', options: ['Ada, Linus, and Grace', 'Ada only', 'Ada and Bob'], answer: 0 },
      { text: 'Every engineer beats 6400 and no salesperson does, which is not the question. Correlate the subquery with the outer row: `WHERE e.salary > (SELECT AVG(d.salary) FROM employees d WHERE d.department = e.department)`.',
        question: 'Who does the correlated version return?', options: ['Ada and Bob', 'Ada, Grace, and Bob', 'Ada only'], answer: 0 },
      { text: 'Engineering averages 8000, so only Ada (9000) is above it; Grace equals it, which is not "more than". Sales averages 4000, so Bob (5000) qualifies. The same answer can come from a derived table that computes each average once:\n\n```sql\nJOIN (SELECT department, AVG(salary) AS avg_sal\n      FROM employees GROUP BY department) d\n  ON d.department = e.department\n```',
        question: 'How many rows does that derived table contain?', options: ['2', '5'], answer: 0 },
      { text: 'One row per department, so 2. Final derived-table version:\n\n```sql\nSELECT e.name, e.department, e.salary\nFROM employees e\nJOIN (SELECT department, AVG(salary) AS avg_sal\n      FROM employees GROUP BY department) d\n  ON d.department = e.department\nWHERE e.salary > d.avg_sal\nORDER BY e.name;\n```\n\nBoth versions are correct. The correlated one reads like the question; the derived table makes the per-department averages visible.' },
    ],
    hints: ['A per-row comparison needs the subquery to mention the outer row.'],
    explanation: 'A plain scalar subquery compares everyone against one global number. Correlating on `e.department` gives each row its own benchmark, and a derived table computes the same benchmarks once and joins them in.',
  }),
  stepsEx({
    slug: 'worked-recursive-trace', title: 'Tracing a recursive CTE',
    prompt: 'Goal: trace this query on the data Ada (1, no manager), Grace (2, manager 1), Linus (3, manager 1), Margaret (4, manager 2), Ken (5, manager 4).\n\n```sql\nWITH RECURSIVE chain(id, name, depth, path) AS (\n  SELECT id, name, 0, name FROM employees WHERE manager_id IS NULL\n  UNION ALL\n  SELECT e.id, e.name, c.depth + 1, c.path || \' > \' || e.name\n  FROM employees e JOIN chain c ON c.id = e.manager_id\n)\nSELECT name, depth, path FROM chain;\n```',
    steps: [
      { text: 'The base case runs once and finds Ada at depth 0 with path `Ada`.',
        question: 'Which rows does the first recursive step add?', options: ['Grace and Linus at depth 1', 'Margaret at depth 1', 'Everyone except Ada'], answer: 0 },
      { text: 'The step joins employees to the rows found in the previous round (Ada), so it finds her direct reports: Grace and Linus at depth 1.',
        question: 'Which rows does the second step add?', options: ['Margaret at depth 2', 'Margaret and Ken at depth 2', 'Nothing'], answer: 0 },
      { text: 'Only Margaret reports to Grace or Linus, so she appears at depth 2. The third step finds Ken (reports to Margaret) at depth 3. The fourth step finds nobody who reports to Ken, so the recursion stops.',
        question: 'What is Ken\'s `path`?', options: ['`Ada > Grace > Margaret > Ken`', '`Margaret > Ken`', '`Ken`'], answer: 0 },
      { text: 'Each step appends the new name to its manager\'s path, so Ken\'s path records the full chain of command. The result has 5 rows:\n\n```\nAda       0  Ada\nGrace     1  Ada > Grace\nLinus     1  Ada > Linus\nMargaret  2  Ada > Grace > Margaret\nKen       3  Ada > Grace > Margaret > Ken\n```\n\n(Without an outer ORDER BY the row order is not guaranteed; add `ORDER BY depth, name` for a stable report.)' },
    ],
    hints: ['Each round only joins against the rows produced by the round before it.'],
    explanation: 'A recursive CTE grows level by level: the base case seeds the root, each step adds the next level by joining to the previous one, and it ends when a step adds nothing. Carrying a path column along builds the whole ancestry string as it goes.',
    skills: ['recursion'],
  }),
  stepsEx({
    slug: 'worked-top-n-ties', title: 'Top two salaries, ties included',
    prompt: 'Goal: per department, return everyone whose salary is among the top two. Engineering: Ada (id 1) 9500, Grace (id 2) 7600, Linus (id 3) 7600, Ken (id 4) 6400.',
    steps: [
      { text: 'Try `ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC, id) AS rn`.',
        question: 'What is Linus\'s `rn`?', options: ['2', '3'], answer: 1 },
      { text: 'ROW_NUMBER never repeats, so the tie is broken by id: Grace 2, Linus 3. Filtering `rn <= 2` would drop Linus even though he earns the same as Grace. Try `RANK()` instead.',
        question: 'What do Linus and Ken get from `RANK() OVER (PARTITION BY department ORDER BY salary DESC)`?', options: ['Linus 2, Ken 4', 'Linus 2, Ken 3', 'Linus 3, Ken 4'], answer: 0 },
      { text: 'RANK gives ties the same number and then skips, so Ada 1, Grace 2, Linus 2, Ken 4. Now filter. Window results are computed after WHERE, so the filter must sit outside the windowed query.',
        question: 'Which rows does `rnk <= 2` keep?', options: ['Ada, Grace, and Linus', 'Ada and Grace', 'All four'], answer: 0 },
      { text: 'Final query:\n\n```sql\nWITH ranked AS (\n  SELECT name, department, salary,\n         RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS rnk\n  FROM employees\n)\nSELECT name, department, salary\nFROM ranked\nWHERE rnk <= 2\nORDER BY department, rnk, name;\n```\n\n`DENSE_RANK` would also keep these three here (1, 2, 2, 3). They differ when you ask for the top three: DENSE_RANK would include Ken, RANK would not.' },
    ],
    hints: ['Decide what a tie should do before choosing the function.'],
    explanation: 'ROW_NUMBER is right for "exactly N rows", RANK and DENSE_RANK are right when tied rows must stay together. Either way, the window goes in a CTE or subquery and the filter goes outside it.',
  }),
  stepsEx({
    slug: 'worked-growth-rate', title: 'Month-over-month growth',
    prompt: 'Goal: for each rep, show `growth_pct`, the percent change from the previous month, to one decimal. Ada: Jan 300, Feb 400, Mar 500.',
    steps: [
      { text: 'Fetch the previous month with `LAG(amount) OVER (PARTITION BY rep ORDER BY month) AS prev`.',
        question: 'What is `prev` on Ada\'s January row?', options: ['NULL', '0', '300'], answer: 0 },
      { text: 'January has no earlier row in Ada\'s partition, so `prev` is NULL. February\'s prev is 300 and March\'s is 400. Try the growth formula `(amount - prev) * 100 / prev`.',
        question: 'What does February get with that integer formula?', options: ['33', '33.3', '33.33'], answer: 0 },
      { text: '`100 * 100 / 300` is integer division in SQLite, so it floors to 33. Use `100.0` to switch to real arithmetic and `ROUND(..., 1)` for one decimal: February becomes 33.3, March 25.0.',
        question: 'What does January get?', options: ['NULL', '0', 'An error'], answer: 0 },
      { text: 'Any arithmetic with NULL gives NULL, which correctly means "no previous month". Final query:\n\n```sql\nSELECT rep, month, amount,\n       ROUND((amount - LAG(amount) OVER w) * 100.0\n             / LAG(amount) OVER w, 1) AS growth_pct\nFROM sales\nWINDOW w AS (PARTITION BY rep ORDER BY month)\nORDER BY rep, month;\n```\n\nThe named `WINDOW w` avoids repeating the same OVER clause twice.' },
    ],
    hints: ['Watch for two traps: the first row of each partition, and integer division.'],
    explanation: 'LAG makes month-over-month comparisons a subtraction, but each partition\'s first row has no previous value, so the result must be allowed to be NULL. Multiplying by `100.0` keeps the fraction that integer division would throw away.',
  }),
  stepsEx({
    slug: 'worked-booking-schema', title: 'Designing a bookings table',
    prompt: 'Goal: a `bookings` table for meeting rooms. Each booking belongs to one room, must end after it starts, a room with bookings must not be deletable, and a room cannot have two bookings with the same start time.',
    steps: [
      { text: 'A first draft stores `room_name TEXT` on every booking.',
        question: 'What is the problem with that design?', options: ['Renaming a room means updating every booking, and a missed row leaves the data disagreeing', 'TEXT columns cannot be indexed'], answer: 0 },
      { text: 'That is an update anomaly. Store each fact once: the room name lives in `rooms`, and bookings point at it with `room_id INTEGER NOT NULL REFERENCES rooms(id)`.',
        question: 'Which ON DELETE behavior refuses to delete a room that has bookings?', options: ['No ON DELETE clause (the default)', 'ON DELETE CASCADE', 'ON DELETE SET NULL'], answer: 0 },
      { text: 'The default refuses the parent delete while children exist (with `PRAGMA foreign_keys = ON`). Next, the time rule becomes a cross-column check: `CHECK (ends_at > starts_at)`.',
        question: 'An INSERT with `ends_at` before `starts_at` fails. What does it leave in the table?', options: ['Nothing; the statement writes no row', 'A row with ends_at set to NULL'], answer: 0 },
      { text: 'Constraint violations are all-or-nothing per statement. The last rule is uniqueness on the pair, `UNIQUE (room_id, starts_at)`. Final DDL:\n\n```sql\nCREATE TABLE bookings (\n  id INTEGER PRIMARY KEY,\n  room_id INTEGER NOT NULL REFERENCES rooms(id),\n  starts_at TEXT NOT NULL,\n  ends_at TEXT NOT NULL,\n  CHECK (ends_at > starts_at),\n  UNIQUE (room_id, starts_at)\n);\n```\n\nEvery rule now lives in the database, so no script or admin tool can bypass it. (Preventing *overlapping* bookings needs more than a UNIQUE pair; that is a job for a transaction that checks for overlaps first.)' },
    ],
    hints: ['Ask of each rule: can the database enforce it, so the application does not have to?'],
    explanation: 'Normalization stores the room name once, a foreign key with the default delete behavior protects bookings from orphaning, CHECK enforces the time order across two columns, and a composite UNIQUE blocks duplicate starts. ISO-8601 text compares correctly as strings, which is why the CHECK works on TEXT columns.',
    skills: [SCHEMA],
  }),
  stepsEx({
    slug: 'worked-index-design', title: 'Choosing indexes for real queries',
    prompt: "Goal: speed up the account page query `SELECT id, total_cents FROM orders WHERE customer_id = ? AND status = 'paid' ORDER BY placed_at DESC LIMIT 20` on a table with millions of orders.",
    steps: [
      { text: 'Without an index, `EXPLAIN QUERY PLAN` shows `SCAN orders`: every row is read. Consider single-column indexes first. `status` has only a handful of distinct values, while each customer has a few dozen orders.',
        question: 'Which single-column index narrows the search the most?', options: ['customer_id', 'status', 'placed_at'], answer: 0 },
      { text: '`customer_id` jumps straight to a few dozen rows. A composite index can do even better: `CREATE INDEX ix_orders_cust_status_date ON orders (customer_id, status, placed_at)` finds that customer\'s paid orders already sorted by date.',
        question: 'Can this composite index also serve `WHERE status = \'paid\'` on its own?', options: ['No, it is sorted by customer_id first', 'Yes, any column of the index can be searched'], answer: 0 },
      { text: 'The leftmost-prefix rule: the index is ordered by `customer_id`, so it cannot be searched by `status` alone. Now a second query, the admin queue: `WHERE status = \'pending\' ORDER BY placed_at`. Only about 1% of orders are pending.',
        question: 'Which index fits the admin queue best?', options: ["A partial index: `ON orders (placed_at) WHERE status = 'pending'`", 'A full index on `(status)`', 'No index; 1% is too few rows to matter'], answer: 0 },
      { text: 'A partial index stores only the pending rows, already ordered by `placed_at`, so it stays tiny and cheap to maintain. Final plan:\n\n```sql\nCREATE INDEX ix_orders_cust_status_date ON orders (customer_id, status, placed_at);\nCREATE INDEX ix_orders_pending ON orders (placed_at) WHERE status = \'pending\';\n```\n\nEach index slows writes a little, so add them for queries that actually run often, and confirm with `EXPLAIN QUERY PLAN` that they turn `SCAN` into `SEARCH`.' },
    ],
    hints: ['Put the column you filter by equality first, and the column you sort by last.'],
    explanation: 'Composite indexes are designed around a specific query: equality columns first, then the sort column, so the engine searches and reads rows already in order. Partial indexes cover a small hot subset at a fraction of the cost of a full index.',
    skills: ['scalability'],
  }),
  stepsEx({
    slug: 'worked-idempotent-writer', title: 'An idempotent event writer',
    prompt: 'Goal: `recordEvent(db, e)` stores a raw event in `events (id PRIMARY KEY, tenant, day, amount)` and adds its amount to `daily_totals (tenant, day, revenue, PRIMARY KEY (tenant, day))`. The queue may deliver the same event twice.',
    steps: [
      { text: 'Insert the raw event first, ignoring duplicates: `INSERT INTO events (id, tenant, day, amount) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`.',
        question: 'How can the code tell whether this delivery was new?', options: ['`run()` reports `changes` as 1 for a new row and 0 for a duplicate', 'A duplicate makes `run()` throw'], answer: 0 },
      { text: '`DO NOTHING` never throws, but `changes` tells you what happened. Only when `changes === 1` should the rollup be bumped with an upsert: `INSERT INTO daily_totals (tenant, day, revenue) VALUES (?, ?, ?) ON CONFLICT (tenant, day) DO UPDATE SET revenue = revenue + excluded.revenue`.',
        question: 'Why must both writes share one transaction?', options: ['A crash between them would leave an event without its rollup update, or the other way round', 'SQLite only allows upserts inside transactions'], answer: 0 },
      { text: 'Wrap both in `BEGIN` / `COMMIT`, with `ROLLBACK` and a rethrow in the catch, so they land together or not at all.',
        question: 'Event 42 (amount 700) is delivered a second time. How much does the rollup\'s revenue change?', options: ['0', '700', '1400'], answer: 0 },
      { text: 'The second delivery inserts nothing, so `changes` is 0 and the rollup is not touched. Final function:\n\n```js\nfunction recordEvent(db, e) {\n  db.exec(\'BEGIN\');\n  try {\n    const { changes } = db.prepare(\n      \'INSERT INTO events (id, tenant, day, amount) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO NOTHING\'\n    ).run(e.id, e.tenant, e.day, e.amount);\n    if (changes === 1) {\n      db.prepare(\n        \'INSERT INTO daily_totals (tenant, day, revenue) VALUES (?, ?, ?) \' +\n        \'ON CONFLICT (tenant, day) DO UPDATE SET revenue = revenue + excluded.revenue\'\n      ).run(e.tenant, e.day, e.amount);\n    }\n    db.exec(\'COMMIT\');\n  } catch (err) {\n    db.exec(\'ROLLBACK\');\n    throw err;\n  }\n}\n```' },
    ],
    hints: ['Use the event id as the dedupe key, and let the database tell you whether the insert happened.'],
    explanation: 'The primary key on the event id turns redelivery into a no-op, and checking `changes` keeps the rollup from counting the same event twice. One transaction ties the raw row and the rollup together, so they can never disagree.',
    skills: [TX, 'idempotency'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
