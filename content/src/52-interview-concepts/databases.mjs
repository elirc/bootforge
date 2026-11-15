import { DatabaseSync } from 'node:sqlite';
import { lesson, module_, quiz, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, writtenEx, codeEx, code, sqlRowsCheck } from '../_lib.mjs';
import { drill, tested, ref, DELAY } from './_kit.mjs';

const M = 'databases';

// ---- Real SQLite (node:sqlite, in memory). Expected rows are computed at build time
// from the reference query, then baked into the tests as literals.

const SCHEMA = `
CREATE TABLE departments (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE employees (id INTEGER PRIMARY KEY, name TEXT NOT NULL, dept_id INTEGER REFERENCES departments(id), manager_id INTEGER REFERENCES employees(id), salary INTEGER NOT NULL);
CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id), total INTEGER NOT NULL, placed_on TEXT NOT NULL);
`;

const SEED = `
INSERT INTO departments VALUES (1, 'Engineering'), (2, 'Sales'), (3, 'Support'), (4, 'Legal');
INSERT INTO employees VALUES
  (1, 'Ana', 1, NULL, 9000), (2, 'Ben', 1, 1, 7000), (3, 'Cai', 1, 1, 9500),
  (4, 'Dee', 2, NULL, 6000), (5, 'Eli', 2, 4, 6500), (6, 'Fay', 2, 4, 4000),
  (7, 'Gus', 3, NULL, 4500), (8, 'Hal', 3, 7, 4500), (9, 'Ivy', NULL, NULL, 5000);
INSERT INTO customers VALUES (1, 'Acme'), (2, 'Globex'), (3, 'Initech'), (4, 'Umbrella');
INSERT INTO orders VALUES
  (1, 1, 120, '2026-01-03'), (2, 1, 80, '2026-01-10'), (3, 2, 200, '2026-01-05'),
  (4, 1, 50, '2026-02-01'), (5, 3, 300, '2026-02-14'), (6, 2, 40, '2026-03-02');
`;

const SCHEMA_MD = `The tests run your query against a real in-memory SQLite database:

\`\`\`text
departments(id, name)                       1 Engineering, 2 Sales, 3 Support, 4 Legal (no staff)
employees(id, name, dept_id, manager_id, salary)
  1 Ana  Eng   mgr -    9000 | 2 Ben Eng   mgr Ana 7000 | 3 Cai Eng     mgr Ana 9500
  4 Dee  Sales mgr -    6000 | 5 Eli Sales mgr Dee 6500 | 6 Fay Sales   mgr Dee 4000
  7 Gus  Supp  mgr -    4500 | 8 Hal Supp  mgr Gus 4500 | 9 Ivy no dept mgr -   5000
customers(id, name)                         1 Acme, 2 Globex, 3 Initech, 4 Umbrella
orders(id, customer_id, total, placed_on)
\`\`\`

A second test adds a few rows, so the query must work in general, not just for this data. Export the SQL as a string named \`QUERY\`.`;

function runSql(sql, extra = '') {
  const d = new DatabaseSync(':memory:');
  d.exec(SCHEMA);
  d.exec(SEED);
  if (extra) d.exec(extra);
  return d.prepare(sql).all().map((r) => ({ ...r }));
}

const dbPre = (extra) => `const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec(${JSON.stringify(SCHEMA)}); db.exec(${JSON.stringify(SEED)});${extra ? ` db.exec(${JSON.stringify(extra)});` : ''}`;

/** A SQL exercise: the learner exports QUERY; tests run it on the seed and on the seed plus `extra` rows. */
function sqlEx({ slug, title, prompt, sol, extra, edge, hints, why, difficulty = 2, skills, reviewOf }) {
  const check = (name, more) => ({
    name,
    code: `assert.equal(typeof mod.QUERY, 'string', 'export a string named QUERY');\n${dbPre(more)}\n` +
      sqlRowsCheck({ freshDb: () => { const d = new DatabaseSync(':memory:'); d.exec(SCHEMA); d.exec(SEED); if (more) d.exec(more); return d; }, sql: sol, call: 'db.prepare(mod.QUERY).all().map((r) => ({ ...r }))' }),
  });
  return codeEx({
    slug, title, difficulty,
    prompt: `${prompt}\n\n${SCHEMA_MD}`,
    starter: 'export const QUERY = `\n  -- write your SQL here\n`;\n',
    solution: 'export const QUERY = `\n' + sol + '\n`;\n',
    tests: [check('returns the expected rows', ''), check('still correct after more rows are added', extra), ...(edge ? [check(edge.name, edge.sql)] : [])],
    hints, explanation: why,
    ...(skills ? { skills } : {}), ...(reviewOf ? { reviewOf } : {}),
  });
}

// ---------------------------------------------------------------- Lesson 1

const sqlQueries = lesson('sql-queries', 'SQL Query Questions', `
## The SQL questions that keep coming back

Interview SQL is a small, predictable set of patterns. If you can write these without hesitating, you can handle most screens:

- **Self-joins**: compare rows of the same table (employees vs their managers).
- **Anti-joins**: find rows with *no* match (customers who never ordered) with \`LEFT JOIN ... WHERE right.id IS NULL\` or \`NOT EXISTS\`.
- **Aggregation**: \`GROUP BY\` with \`COUNT\`, \`SUM\`, \`AVG\`, and \`HAVING\` to filter groups.
- **Nth highest / top N per group**: subqueries, or window functions such as \`DENSE_RANK() OVER (PARTITION BY ... ORDER BY ...)\`.
- **NULL logic**: \`NULL = NULL\` is not true, so use \`IS NULL\`.

### Logical order of a SELECT

\`FROM/JOIN\` → \`WHERE\` → \`GROUP BY\` → \`HAVING\` → \`SELECT\` → \`ORDER BY\` → \`LIMIT\`. This explains why \`WHERE\` cannot use an aggregate (groups do not exist yet) and why \`ORDER BY\` can use a column alias.

### Worked example: employees who earn more than their manager

\`\`\`sql
SELECT e.name AS employee, m.name AS manager
FROM employees e
JOIN employees m ON m.id = e.manager_id
WHERE e.salary > m.salary
ORDER BY e.name;
\`\`\`

1. The table appears twice with different aliases: \`e\` for the employee row, \`m\` for the manager row.
2. The join condition links each employee to the row of their manager. Employees with no manager drop out, because an inner join needs a match.
3. \`WHERE\` compares the two salaries on the joined row.
4. Always add \`ORDER BY\` when the order matters. Without it, SQL makes no promise about row order.

### Common mistakes

- \`COUNT(*)\` after a \`LEFT JOIN\`: it counts the NULL-filled row too, so an empty department shows 1. Count a column from the right table instead: \`COUNT(e.id)\`.
- Filtering an aggregate in \`WHERE\` instead of \`HAVING\`.
- Writing \`= NULL\` instead of \`IS NULL\`.
- "Second highest" with \`ORDER BY salary DESC LIMIT 1 OFFSET 1\` but no \`DISTINCT\`: ties at the top return the highest salary again.
`, [
  flashcard({
    slug: 'card-where-having', title: 'WHERE vs HAVING',
    front: 'What is the difference between `WHERE` and `HAVING`?',
    back: '`WHERE` filters **rows** before grouping and cannot use aggregates. `HAVING` filters **groups** after `GROUP BY`, so it can use `COUNT`, `SUM`, and so on.',
    explanation: 'The logical order FROM, WHERE, GROUP BY, HAVING explains it: aggregates only exist after grouping.',
  }),
  flashcard({
    slug: 'card-null-compare', title: 'Comparing with NULL',
    front: 'Why does `WHERE manager_id = NULL` return no rows, and what should you write instead?',
    back: 'Any comparison with `NULL` gives `NULL` (unknown), which `WHERE` treats as false. Use `WHERE manager_id IS NULL`.',
    explanation: 'SQL uses three-valued logic: true, false, and unknown. `NOT IN` with a NULL in the list is a related trap that returns no rows.',
  }),
  quiz({
    slug: 'quiz-left-join-count', title: 'Counting after a LEFT JOIN',
    prompt: '```sql\nSELECT d.name, COUNT(*) AS headcount\nFROM departments d\nLEFT JOIN employees e ON e.dept_id = d.id\nGROUP BY d.id;\n```\n\nLegal has no employees. What headcount does this report for Legal?',
    options: ['1', '0', 'NULL', 'Legal is missing from the result'],
    answer: '1',
    hints: ['What row does a LEFT JOIN produce for a department with no match?'],
    explanation: 'The LEFT JOIN keeps Legal with one row of NULL employee columns, and `COUNT(*)` counts rows, so it reports 1. `COUNT(e.id)` counts non-NULL values and correctly reports 0.',
    skills: ['sql-joins', 'sql-aggregation'],
  }),
  matchEx({
    slug: 'match-joins', title: 'Join types',
    pairs: [
      ['`INNER JOIN`', 'Only rows that match on both sides'],
      ['`LEFT JOIN`', 'Every left row, with NULLs where the right has no match'],
      ['`LEFT JOIN ... WHERE r.id IS NULL`', 'Left rows that have no match at all'],
      ['Self-join', 'A table joined to itself under two aliases'],
      ['`CROSS JOIN`', 'Every combination of left and right rows'],
    ],
    hints: ['The anti-join is a LEFT JOIN plus a filter.'],
    explanation: 'Most interview queries are one of these shapes. Recognizing "rows with no match" as an anti-join, or "compare to another row of the same table" as a self-join, gets you most of the way to the answer.',
  }),
  sqlEx({
    slug: 'second-salary', title: 'Second-highest salary',
    prompt: 'Write a query returning one row with one column, `salary`: the second-highest **distinct** salary among all employees.',
    sol: 'SELECT MAX(salary) AS salary\nFROM employees\nWHERE salary < (SELECT MAX(salary) FROM employees)',
    extra: "INSERT INTO employees VALUES (20, 'Zed', 1, 1, 9500);",
    edge: { name: 'one distinct salary returns NULL, not no row', sql: 'UPDATE employees SET salary = 5000;' },
    hints: ['The second highest is the highest salary that is below the maximum.', 'If you use LIMIT/OFFSET, you need DISTINCT so ties at the top do not count twice.'],
    why: 'Taking the maximum of everything below the maximum is tie-safe by construction, which the second test checks by adding another 9500 salary. It also returns NULL instead of no row when there is no second salary, a detail interviewers often ask about.',
    skills: ['sql-aggregation'],
  }),
  sqlEx({
    slug: 'more-than-manager', title: 'Earning more than the manager',
    prompt: 'Write a query listing employees who earn strictly more than their manager. Return columns `employee` and `manager` (names), ordered by `employee`.',
    sol: 'SELECT e.name AS employee, m.name AS manager\nFROM employees e\nJOIN employees m ON m.id = e.manager_id\nWHERE e.salary > m.salary\nORDER BY e.name',
    extra: "INSERT INTO employees VALUES (21, 'Jo', 3, 7, 5000), (22, 'Abe', 3, 21, 4900);",
    edge: { name: 'compares with the direct manager only', sql: 'UPDATE employees SET salary = 9600 WHERE id = 2;' },
    hints: ['Join the employees table to itself.', 'Use one alias for the employee and one for the manager.'],
    why: 'A self-join puts each employee and their manager on the same row so a plain `WHERE` can compare them. The inner join quietly drops employees without a manager, which is exactly right here. Note that Hal (equal to his manager) is correctly excluded by the strict `>`.',
    skills: ['sql-joins'],
  }),
  sqlEx({
    slug: 'dept-headcount', title: 'Headcount per department',
    prompt: 'Write a query returning every department, **including ones with no employees**, with columns `department`, `headcount`, and `avg_salary` (the average salary rounded to a whole number, or NULL when the department is empty). Order by `department`.',
    sol: 'SELECT d.name AS department, COUNT(e.id) AS headcount, CAST(ROUND(AVG(e.salary)) AS INTEGER) AS avg_salary\nFROM departments d\nLEFT JOIN employees e ON e.dept_id = d.id\nGROUP BY d.id, d.name\nORDER BY d.name',
    extra: "INSERT INTO departments VALUES (5, 'Ops'); INSERT INTO employees VALUES (23, 'Kit', 2, 4, 5001);",
    edge: { name: 'a department whose staff all left counts 0', sql: 'DELETE FROM employees WHERE dept_id = 3;' },
    hints: ['Start from departments and LEFT JOIN employees so empty departments survive.', 'Count a column from the employees side, not `*`.'],
    why: 'Starting from `departments` with a LEFT JOIN keeps Legal and the new Ops department. `COUNT(e.id)` ignores the NULL row that the join adds for empty departments, and `AVG` of no values is NULL, which is the honest answer. Rounding matters in the second test, where the Sales average is no longer a whole number.',
    skills: ['sql-joins', 'sql-aggregation'],
  }),
  stepsEx({
    slug: 'worked-running-total', title: 'A running total with a window function',
    prompt: 'Goal: for each order, show the customer\'s running total of spending in date order. Work through the window function.',
    steps: [
      { text: 'A plain `SUM(total) ... GROUP BY customer_id` collapses each customer to one row. We want to keep every order row and add a column. That is what **window functions** do: `SUM(total) OVER (...)`.',
        question: 'Which clause restarts the sum for each customer?',
        options: ['PARTITION BY customer_id', 'GROUP BY customer_id inside OVER', 'ORDER BY customer_id'], answer: 0 },
      { text: '`PARTITION BY customer_id` splits rows into one window per customer, without collapsing them.',
        question: 'What makes the sum *running* (cumulative) instead of the customer\'s grand total on every row?',
        options: ['Adding DISTINCT to the SUM inside OVER', 'Adding ORDER BY placed_on inside OVER', 'Adding LIMIT 1'], answer: 1 },
      { text: 'With `ORDER BY` inside `OVER`, the default frame runs from the first row of the partition up to the current row, so each row sums everything so far.\n\n```sql\nSELECT customer_id, placed_on, total,\n       SUM(total) OVER (PARTITION BY customer_id ORDER BY placed_on) AS running_total\nFROM orders\nORDER BY customer_id, placed_on;\n```',
        question: 'Acme (customer 1) has orders of 120, 80, and 50 in date order. What are its running totals?',
        options: ['120, 200, 250', '250, 250, 250', '120, 80, 50'], answer: 0 },
      { text: 'Acme\'s rows show 120, 200, 250. Without the inner `ORDER BY`, every Acme row would show the grand total 250. One subtlety to mention: rows with the same `placed_on` are peers and share a running total under the default frame; add a tiebreaker such as `id` to the window order if that matters.' },
    ],
    hints: ['Window functions keep rows; GROUP BY collapses them.'],
    explanation: 'Window functions answer "per row, but with context" questions: running totals, rankings, previous values with `LAG`. PARTITION BY chooses the group and ORDER BY inside OVER makes the calculation cumulative.',
    skills: ['sql-aggregation'],
  }),
  spotEx({
    slug: 'spot-where-aggregate', title: 'Filtering groups in the wrong place',
    prompt: 'This query should list customers who spent at least 250 in total, but SQLite fails with `misuse of aggregate: SUM()`. Click the line that causes it.',
    code: code`
      SELECT c.name, SUM(o.total) AS spent
      FROM customers c
      JOIN orders o ON o.customer_id = c.id
      WHERE SUM(o.total) >= 250
      GROUP BY c.id, c.name
      ORDER BY spent DESC;`,
    bugLines: [4],
    hints: ['Which clause runs before groups exist?'],
    explanation: '`WHERE` filters individual rows before grouping, so an aggregate cannot appear there. Remove line 4 and add `HAVING SUM(o.total) >= 250` after the `GROUP BY`.',
    skills: ['debugging', 'sql-aggregation'],
  }),
  fillEx({
    slug: 'fill-anti-join', title: 'Customers who never ordered',
    prompt: 'Complete the query so it lists customers with no orders at all.',
    template: 'SELECT c.name\nFROM customers c\n___ JOIN orders o ON o.customer_id = c.id\nWHERE o.id IS ___\nORDER BY c.name;',
    blanks: [['LEFT', 'left', 'LEFT OUTER', 'left outer'], ['NULL', 'null']],
    hints: ['Which join keeps customers without a match?', 'What does the right side contain for those customers?'],
    explanation: 'A LEFT JOIN keeps every customer and fills the order columns with NULL when nothing matches. Keeping only rows where `o.id IS NULL` leaves exactly the customers who never ordered. `NOT EXISTS (SELECT 1 FROM orders WHERE customer_id = c.id)` is an equivalent answer.',
    skills: ['sql-joins'],
  }),
  sqlEx({
    slug: 'top-two-per-dept', title: 'Challenge: top two salaries per department', difficulty: 3,
    prompt: 'Write a query listing, for each department, the employees whose salary is among the **two highest distinct salaries** in that department. Ties share a rank. Skip employees with no department. Return `department`, `employee`, `salary`, and `rnk` (1 for the highest distinct salary, 2 for the next), ordered by `department`, then `rnk`, then `employee`.',
    sol: 'SELECT department, employee, salary, rnk\nFROM (\n  SELECT d.name AS department, e.name AS employee, e.salary AS salary,\n         DENSE_RANK() OVER (PARTITION BY e.dept_id ORDER BY e.salary DESC) AS rnk\n  FROM employees e\n  JOIN departments d ON d.id = e.dept_id\n) ranked\nWHERE rnk <= 2\nORDER BY department, rnk, employee',
    extra: "INSERT INTO employees VALUES (24, 'Kim', 3, 7, 4000), (25, 'Lou', 3, 7, 3000), (26, 'Max', 1, 1, 9500);",
    edge: { name: 'a tie at the second rank keeps both', sql: 'UPDATE employees SET salary = 7000 WHERE id = 3;' },
    hints: ['Rank inside each department with a window function.', 'DENSE_RANK gives ties the same rank and does not skip numbers afterwards.', 'You cannot filter on a window function in WHERE directly; wrap it in a subquery.'],
    why: '`DENSE_RANK` is the right ranking function for "distinct salaries": two people tied at 4,500 both get 1, and the next salary gets 2 (`RANK` would give it 3). The subquery is necessary because window functions are computed after `WHERE`, so you filter on `rnk` one level up. The second test adds ties and lower salaries to prove the ranking holds.',
    skills: ['sql-aggregation', 'sql-joins'],
  }),
  sqlEx({
    slug: 'top-paid-per-dept', title: 'Highest paid in each department',
    prompt: 'Write a query listing the highest-paid employee in each department (all of them if tied). Skip employees with no department. Return `department`, `employee`, and `salary`, ordered by `department`, then `employee`.',
    sol: 'SELECT d.name AS department, e.name AS employee, e.salary AS salary\nFROM employees e\nJOIN departments d ON d.id = e.dept_id\nWHERE e.salary = (SELECT MAX(salary) FROM employees x WHERE x.dept_id = e.dept_id)\nORDER BY d.name, e.name',
    extra: "INSERT INTO employees VALUES (27, 'Nia', 2, 4, 6500), (28, 'Oz', 1, 1, 9600);",
    edge: { name: 'the maximum is per department, not global', sql: 'UPDATE employees SET dept_id = NULL WHERE id = 3;' },
    hints: ['Compare each employee\'s salary with the maximum in their own department.', 'A correlated subquery or a window function both work.'],
    why: 'The correlated subquery computes each department\'s maximum and keeps every employee who matches it, so ties are naturally included. This is the "top 1 per group" special case of the window-function challenge, and it is worth knowing both forms because interviewers often ask for a version without window functions.',
    skills: ['sql-aggregation'],
    reviewOf: ref(M, 'sql-queries', 'top-two-per-dept'),
  }),
  writtenEx({
    slug: 'explain-select-order', title: 'Explain how a SELECT is evaluated', difficulty: 2,
    prompt: 'An interviewer asks: "Why can I use a column alias in `ORDER BY` but not in `WHERE`? Walk me through how SQL evaluates a query." Write your spoken answer.',
    starter: 'Logical order:\n\nWhy aliases work in ORDER BY:\n\nWhy aggregates need HAVING:\n',
    solution: 'Logically, SQL evaluates a query in this order: FROM and JOINs build the combined rows, WHERE filters individual rows, GROUP BY forms groups, HAVING filters groups, SELECT computes the output columns and aliases, then ORDER BY sorts and LIMIT/OFFSET cuts.\n\nAn alias is created in SELECT, so it does not exist yet when WHERE runs, but it does exist by the time ORDER BY runs. (Some databases, including SQLite, are lenient here, but the portable rule is to repeat the expression in WHERE.)\n\nAggregates such as SUM need groups, which only exist after GROUP BY, so a filter on an aggregate goes in HAVING. The optimizer can execute the physical plan in any order it likes (using indexes, pushing filters down), but the results must match this logical order.',
    rubric: [
      { id: 'order', label: 'Lists the logical order: FROM/JOIN, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT.' },
      { id: 'alias', label: 'Explains that aliases are defined in SELECT, after WHERE but before ORDER BY.' },
      { id: 'having', label: 'Explains that aggregate filters belong in HAVING because groups exist only after GROUP BY.' },
      { id: 'logical-vs-physical', label: 'Notes that this is the logical order and the optimizer may physically execute differently.' },
    ],
    hints: ['Start from where the rows come from and end with how many are returned.'],
    explanation: 'Knowing the logical order lets you answer a whole family of "why does this error?" questions from first principles, which is exactly what the interviewer is probing.',
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const ACCOUNTS = `const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:');
db.exec("CREATE TABLE accounts (id INTEGER PRIMARY KEY, owner TEXT NOT NULL, balance INTEGER NOT NULL CHECK (balance >= 0 AND balance <= 100000)); INSERT INTO accounts VALUES (1, 'ada', 500), (2, 'bo', 100), (3, 'cy', 99990);");
const bal = (id) => db.prepare('SELECT balance FROM accounts WHERE id = ?').get(id).balance;`;

const dbConcepts = lesson('db-concepts', 'Indexes, Transactions & Access Patterns', `
## Beyond writing queries

Senior and back-end interviews move past syntax to **how databases behave**: why a query is slow, what a transaction guarantees, and how application code accidentally hammers the database.

### Indexes

An index is a sorted structure (usually a B-tree) that lets the database find rows without scanning the whole table. It speeds up reads that filter, join, or sort on the indexed columns, and costs extra storage plus slower writes, since every insert must update it. Rules worth saying out loud:

- A **composite index** on \`(last_name, first_name)\` helps queries on \`last_name\`, or on both, but not on \`first_name\` alone (the leftmost-prefix rule).
- Wrapping the column in a function, as in \`WHERE lower(email) = ?\`, prevents using a plain index on \`email\`.
- \`LIKE '%term'\` with a leading wildcard cannot use a normal index.
- Use \`EXPLAIN\` (\`EXPLAIN QUERY PLAN\` in SQLite) to check instead of guessing: \`SEARCH ... USING INDEX\` is good, \`SCAN table\` on a big table is a red flag.

### Transactions and ACID

**Atomicity** (all or nothing), **Consistency** (constraints hold), **Isolation** (concurrent transactions do not see each other's partial work, to a configurable degree), **Durability** (committed means it survives a crash).

### Worked example: a money transfer

\`\`\`js
db.exec('BEGIN');
try {
  db.prepare('UPDATE accounts SET balance = balance - ? WHERE id = ?').run(cents, from);
  db.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(cents, to);
  db.exec('COMMIT');
} catch (err) {
  db.exec('ROLLBACK');
  throw err;
}
\`\`\`

1. \`BEGIN\` starts a transaction. Nothing is permanent yet.
2. If the credit fails (say a CHECK constraint), the debit already ran but is not committed.
3. The \`catch\` rolls back both updates and rethrows so the caller knows.
4. Without the transaction, a crash between the two updates would destroy money.

### The N+1 problem

Loading 50 posts and then running one query per post for its author is 1 + 50 queries. The fixes: a JOIN, a single \`WHERE id IN (...)\` query, or a **batching loader** (the DataLoader pattern) that collects keys requested in the same tick and fetches them in one go.

### Common mistakes

- Adding an index for every column "just in case", which slows every write.
- Catching an error inside a transaction and forgetting to roll back.
- Spotting N+1 only in production because each query is fast on its own.
`, [
  flashcard({
    slug: 'card-acid', title: 'ACID',
    front: 'What do the four letters of ACID stand for, in one phrase each?',
    back: '**Atomicity**: all of a transaction or none of it. **Consistency**: constraints hold before and after. **Isolation**: concurrent transactions do not see each other\'s partial work. **Durability**: committed data survives crashes.',
    explanation: 'Interviewers often follow up on isolation, because it is the one databases relax for performance with levels such as READ COMMITTED.',
  }),
  flashcard({
    slug: 'card-index-cost', title: 'The cost of an index',
    front: 'What does an index cost, in exchange for faster reads?',
    back: 'Extra storage, and slower writes: every `INSERT`, `UPDATE` of indexed columns, and `DELETE` must also update the index. Unused indexes are pure cost.',
    explanation: 'Index the columns your real queries filter, join, and sort on, then confirm with EXPLAIN.',
  }),
  quiz({
    slug: 'quiz-composite-index', title: 'Leftmost prefix',
    prompt: 'A table has one index: `CREATE INDEX idx_name ON users(last_name, first_name)`. Which query can use it to find rows?',
    options: ["WHERE last_name = 'Hopper'", "WHERE first_name = 'Grace'", "WHERE lower(last_name) = 'hopper'", "WHERE last_name LIKE '%per'"],
    answer: 0,
    hints: ['A phone book sorted by last name, then first name.'],
    explanation: 'A composite index is sorted by its first column, then the second within ties, like a phone book. You can look up by last name, but not by first name alone. Wrapping the column in a function or starting a LIKE with a wildcard also prevents an index lookup.',
    skills: ['schema-design'],
  }),
  matchEx({
    slug: 'match-isolation', title: 'Concurrency anomalies',
    pairs: [
      ['Dirty read', 'Seeing another transaction\'s uncommitted change'],
      ['Non-repeatable read', 'Reading the same row twice and getting different values'],
      ['Phantom read', 'Re-running a range query and seeing new rows appear'],
      ['Lost update', 'Two read-modify-write cycles where one overwrites the other'],
    ],
    hints: ['Each anomaly is named after what the reader observes.'],
    explanation: 'Isolation levels are defined by which anomalies they prevent. READ COMMITTED stops dirty reads; REPEATABLE READ also stops non-repeatable reads; SERIALIZABLE stops them all. Lost updates are usually fixed with `UPDATE ... SET x = x + 1`, row locks, or optimistic version checks.',
  }),
  tested({
    slug: 'transfer', title: 'An atomic transfer',
    prompt: [
      'Export `transfer(db, fromId, toId, cents)` for a real SQLite table `accounts(id, owner, balance)` that has a CHECK keeping each balance between 0 and 100000.',
      '- If `cents` is not a positive integer, throw `RangeError("amount must be a positive integer")`.',
      '- If either account does not exist, throw `Error("account not found")`.',
      '- If the source balance is below `cents`, throw `Error("insufficient funds")`.',
      '- Otherwise debit then credit inside one transaction. If any statement fails (for example the CHECK constraint on the receiving account), roll back and rethrow so **neither** balance changes.',
    ].join('\n'),
    fn: 'transfer', params: 'db, fromId, toId, cents',
    pre: ACCOUNTS,
    sol: code`
      export function transfer(db, fromId, toId, cents) {
        if (!Number.isInteger(cents) || cents <= 0) throw new RangeError('amount must be a positive integer');
        const find = db.prepare('SELECT balance FROM accounts WHERE id = ?');
        db.exec('BEGIN');
        try {
          const from = find.get(fromId);
          const to = find.get(toId);
          if (!from || !to) throw new Error('account not found');
          if (from.balance < cents) throw new Error('insufficient funds');
          db.prepare('UPDATE accounts SET balance = balance - ? WHERE id = ?').run(cents, fromId);
          db.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?').run(cents, toId);
          db.exec('COMMIT');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      }`,
    tests: [
      ['moves money', `mod.transfer(db, 1, 2, 200); assert.equal(bal(1), 300); assert.equal(bal(2), 300);`],
      ['validates the amount and accounts', `assert.throws(() => mod.transfer(db, 1, 2, 0), { name: 'RangeError' }); assert.throws(() => mod.transfer(db, 1, 2, 1.5), { name: 'RangeError' }); assert.throws(() => mod.transfer(db, 1, 99, 10), { message: 'account not found' }); assert.equal(bal(1), 500);`],
      ['refuses overdrafts', `assert.throws(() => mod.transfer(db, 2, 1, 101), { message: 'insufficient funds' }); assert.equal(bal(2), 100); assert.equal(bal(1), 500);`],
      ['a failed credit rolls back the debit', `assert.throws(() => mod.transfer(db, 1, 3, 50)); assert.equal(bal(1), 500); assert.equal(bal(3), 99990); mod.transfer(db, 1, 2, 1); assert.equal(bal(1), 499);`],
    ],
    hints: ['Wrap the reads and both updates in `BEGIN` ... `COMMIT`.', 'In the `catch`, run `ROLLBACK` and then rethrow.', 'The CHECK constraint fails on the second update, after the first already ran.'],
    why: 'The last test is the point: the debit succeeds, the credit violates the CHECK constraint, and only the transaction makes the debit disappear again. Reading the balances inside the transaction also matters under concurrency, since a check done before `BEGIN` could be stale by the time the update runs. The final transfer proves the connection is usable after a rollback.',
    skills: ['sql-transactions', 'error-handling'],
  }),
  tested({
    slug: 'uses-index', title: 'Does this query use an index?',
    prompt: 'Export `usesIndex(db, sql)`. Run `EXPLAIN QUERY PLAN` + the query on the real SQLite database and return `true` if any plan row\'s `detail` starts with `"SEARCH"` (an index or primary-key lookup), or `false` if the plan only scans.',
    fn: 'usesIndex', params: 'db, sql',
    pre: `const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT, first_name TEXT, last_name TEXT); CREATE INDEX idx_email ON users(email); CREATE INDEX idx_name ON users(last_name, first_name);');`,
    sol: code`
      export function usesIndex(db, sql) {
        const plan = db.prepare('EXPLAIN QUERY PLAN ' + sql).all();
        return plan.some((row) => String(row.detail).startsWith('SEARCH'));
      }`,
    tests: [
      ['plain equality on an indexed column', `assert.equal(mod.usesIndex(db, "SELECT * FROM users WHERE email = 'a@b.c'"), true);`],
      ['primary key lookups', `assert.equal(mod.usesIndex(db, 'SELECT * FROM users WHERE id = 7'), true);`],
      ['functions on the column defeat the index', `assert.equal(mod.usesIndex(db, "SELECT * FROM users WHERE lower(email) = 'a@b.c'"), false);`],
      ['leftmost prefix rule', `assert.equal(mod.usesIndex(db, "SELECT * FROM users WHERE last_name = 'Hopper'"), true); assert.equal(mod.usesIndex(db, "SELECT * FROM users WHERE first_name = 'Grace'"), false);`],
      ['leading wildcards scan', `assert.equal(mod.usesIndex(db, "SELECT * FROM users WHERE email LIKE '%@b.c'"), false);`],
    ],
    hints: ['`db.prepare("EXPLAIN QUERY PLAN " + sql).all()` returns rows with a `detail` column.', "Return `plan.some((row) => String(row.detail).startsWith('SEARCH'))`. A full table scan shows up as `SCAN`, so it returns `false`."],
    why: 'The function is two lines; the tests are the lesson. They show the index rules from the explanation on a real engine: function-wrapped columns, the leftmost-prefix rule, and leading wildcards all fall back to a full scan. In an interview, "I would check the plan with EXPLAIN" is a much stronger answer than guessing.',
    skills: ['schema-design'],
  }),
  stepsEx({
    slug: 'worked-n-plus-one', title: 'Finding and fixing an N+1',
    prompt: 'A blog index page got slow. Follow the investigation.',
    steps: [
      { text: 'The query log for one page view shows:\n\n```sql\nSELECT * FROM posts ORDER BY created_at DESC LIMIT 50;\nSELECT * FROM users WHERE id = 3;\nSELECT * FROM users WHERE id = 8;\nSELECT * FROM users WHERE id = 3;\n-- ... 47 more like this\n```',
        question: 'How many queries does the page run for 50 posts?',
        options: ['1', '51', '2'], answer: 1 },
      { text: 'One query for posts plus one per post for its author: **51 queries**, the classic N+1. Each is fast, which is why it hides in development, but the round trips add up. The code looks like `for (const post of posts) post.author = await getUser(post.authorId)`.',
        question: 'Which change cuts the author lookups to a single query?',
        options: ['Add an index on users.id', 'Collect the author ids and run one WHERE id IN (...) query', 'Cache each user in memory for 5 seconds so repeat lookups are free'], answer: 1 },
      { text: 'Collect the distinct ids, fetch them in one `SELECT * FROM users WHERE id IN (3, 8, ...)`, and attach authors from a `Map`. A JOIN works too. The page now runs 2 queries no matter how many posts it shows.',
        question: 'In a GraphQL server, each resolver asks for one author on its own. How can you still batch?',
        options: ['A DataLoader that collects keys requested in the same tick and fetches them together', 'Run resolvers one at a time', 'Disable the author field'], answer: 0 },
      { text: 'A **batching loader** lets each piece of code keep calling `load(id)` independently. It waits until the current tick ends, sends one batch query for all requested ids, de-duplicates them, and caches results for the rest of the request. You will build one in this lesson\'s challenge.' },
    ],
    hints: ['Count queries per page, not per function.'],
    explanation: 'N+1 is the most common ORM performance bug. The symptom is a query count that grows with the page size; the fixes are a join, an IN query, or a batching loader.',
    skills: ['caching'],
  }),
  drill({
    slug: 'detect-n-plus-one', title: 'Detect N+1 in a query log',
    prompt: 'Export `detectNPlusOne(log, threshold = 3)`. Normalize each SQL string: replace single-quoted string literals with `?`, replace standalone numbers with `?`, collapse any parenthesized list of only `?`s (like `(?, ?, ?)`) to `(?)`, collapse runs of whitespace to one space, and trim. Return `[{ query, count }]` for normalized queries that appear at least `threshold` times, sorted by count (highest first), then by query text.',
    fn: 'detectNPlusOne', params: 'log, threshold = 3',
    sol: code`
      export function detectNPlusOne(log, threshold = 3) {
        const counts = new Map();
        for (const sql of log) {
          const q = sql
            .replace(/'(?:[^']|'')*'/g, '?')
            .replace(/\\b\\d+(?:\\.\\d+)?\\b/g, '?')
            .replace(/\\(\\s*\\?(?:\\s*,\\s*\\?)*\\s*\\)/g, '(?)')
            .replace(/\\s+/g, ' ')
            .trim();
          counts.set(q, (counts.get(q) ?? 0) + 1);
        }
        return [...counts]
          .filter(([, count]) => count >= threshold)
          .map(([query, count]) => ({ query, count }))
          .sort((a, b) => b.count - a.count || (a.query < b.query ? -1 : a.query > b.query ? 1 : 0));
      }`,
    cases: [
      [[['SELECT * FROM posts LIMIT 3', 'SELECT * FROM users WHERE id = 3', 'SELECT * FROM users WHERE id = 8', 'SELECT * FROM users  WHERE id = 12']], [{ query: 'SELECT * FROM users WHERE id = ?', count: 3 }]],
      [[["SELECT * FROM tags WHERE name = 'js'", "SELECT * FROM tags WHERE name = 'it''s'", 'SELECT * FROM tags WHERE name = \'sql\''], 2], [{ query: 'SELECT * FROM tags WHERE name = ?', count: 3 }]],
      [[['SELECT * FROM a WHERE id IN (1, 2)', 'SELECT * FROM a WHERE id IN (5,6,7)', 'SELECT * FROM b WHERE x = 1', 'SELECT * FROM b WHERE x = 2'], 2], [{ query: 'SELECT * FROM a WHERE id IN (?)', count: 2 }, { query: 'SELECT * FROM b WHERE x = ?', count: 2 }]],
      [[['SELECT 1', 'SELECT 2']], []],
      [[['SELECT * FROM t2 WHERE v = 1.5', 'SELECT * FROM t2 WHERE v = 7', 'SELECT * FROM t2 WHERE v = 0']], [{ query: 'SELECT * FROM t2 WHERE v = ?', count: 3 }]],
    ],
    hints: ['Normalize with a chain of `replace` calls in the order listed.', 'Use `\\b` word boundaries so the 2 in a table name like `t2` is kept.', 'Count with a `Map`, then filter, map, and sort.'],
    why: 'Grouping by query shape rather than exact text is how APM tools and ORM debug panels flag N+1 patterns: the same statement with different ids, repeated many times in one request. The word boundary keeps identifiers like `t2` intact, and collapsing IN-lists stops batched queries of different sizes from looking like separate statements.',
    skills: ['data-transformation', 'regex-basics'],
  }),
  parsonsEx({
    slug: 'parsons-with-transaction', title: 'A reusable transaction helper',
    prompt: 'Arrange the lines into `withTransaction(db, work)`, which runs `work()` inside a transaction, commits and returns its result on success, and rolls back and rethrows on failure.',
    lines: [
      'function withTransaction(db, work) {',
      '  db.exec("BEGIN");',
      '  try {',
      '    const result = work();',
      '    db.exec("COMMIT");',
      '    return result;',
      '  } catch (err) {',
      '    db.exec("ROLLBACK");',
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ['    return null;'],
    hints: ['COMMIT only after the work succeeded.', 'Swallowing the error would hide the failure from the caller.'],
    explanation: '`BEGIN` happens before the `try` so the `catch` only ever rolls back a transaction that started. `COMMIT` comes after the work, and the error path rolls back and rethrows. The distractor would swallow the error and return `null`, so callers would believe the work succeeded.',
    skills: ['sql-transactions', 'error-handling'],
  }),
  tested({
    slug: 'batch-loader', title: 'Challenge: a DataLoader-style batch loader', difficulty: 3,
    prompt: [
      'Export `createLoader(batchFn)`. `batchFn(keys)` returns a promise of an array of values in the same order as `keys`. Return `{ load, clear }`:',
      '- `load(key)` returns a promise. All `load` calls made in the same tick are sent to **one** `batchFn` call (schedule the dispatch with `queueMicrotask` or `Promise.resolve().then`), with duplicate keys removed and keys in first-requested order.',
      '- Results are cached by key: loading a key again returns the cached promise without another batch.',
      '- If a value in the result array is an `Error`, only that key\'s promise rejects with it.',
      '- If `batchFn` rejects, or returns an array whose length differs from the keys, every promise in that batch rejects (for the length case use `Error("batch returned N results for M keys")`), and those keys are removed from the cache so they can be retried.',
      '- `clear(key)` removes a key from the cache.',
    ].join('\n'),
    fn: 'createLoader', params: 'batchFn',
    pre: DELAY,
    sol: code`
      export function createLoader(batchFn) {
        const cache = new Map();
        let queue = [];
        function dispatch() {
          const batch = queue;
          queue = [];
          const keys = batch.map((entry) => entry.key);
          const failAll = (err) => {
            for (const entry of batch) {
              cache.delete(entry.key);
              entry.reject(err);
            }
          };
          Promise.resolve()
            .then(() => batchFn(keys))
            .then((values) => {
              if (!Array.isArray(values) || values.length !== keys.length) {
                failAll(new Error('batch returned ' + (Array.isArray(values) ? values.length : 0) + ' results for ' + keys.length + ' keys'));
                return;
              }
              batch.forEach((entry, i) => (values[i] instanceof Error ? entry.reject(values[i]) : entry.resolve(values[i])));
            }, failAll);
        }
        function load(key) {
          if (cache.has(key)) return cache.get(key);
          const promise = new Promise((resolve, reject) => {
            if (queue.length === 0) queueMicrotask(dispatch);
            queue.push({ key, resolve, reject });
          });
          cache.set(key, promise);
          return promise;
        }
        return { load, clear: (key) => { cache.delete(key); } };
      }`,
    tests: [
      ['batches loads from the same tick and removes duplicates', `const calls = []; const l = mod.createLoader(async (keys) => { calls.push(keys); return keys.map((k) => 'user' + k); }); const out = await Promise.all([l.load(3), l.load(1), l.load(3)]); assert.deepStrictEqual(out, ['user3', 'user1', 'user3']); assert.deepStrictEqual(calls, [[3, 1]]);`],
      ['caches across ticks, and clear forces a refetch', `const calls = []; const l = mod.createLoader(async (keys) => { calls.push(keys); return keys.map((k) => k * 10); }); await l.load(1); assert.equal(await l.load(1), 10); await Promise.all([l.load(1), l.load(2)]); assert.deepStrictEqual(calls, [[1], [2]]); l.clear(1); await l.load(1); assert.deepStrictEqual(calls, [[1], [2], [1]]);`],
      ['an Error value rejects only its key', `const l = mod.createLoader(async (keys) => keys.map((k) => (k === 'bad' ? new Error('no such user') : k.toUpperCase()))); const [a, b] = await Promise.allSettled([l.load('ok'), l.load('bad')]); assert.equal(a.value, 'OK'); assert.equal(b.status, 'rejected'); assert.equal(b.reason.message, 'no such user');`],
      ['a failed batch rejects all and can be retried', `let fail = true; const l = mod.createLoader(async (keys) => { if (fail) throw new Error('db down'); return keys; }); const r = await Promise.allSettled([l.load(1), l.load(2)]); assert.deepStrictEqual(r.map((x) => x.status), ['rejected', 'rejected']); assert.equal(r[0].reason.message, 'db down'); fail = false; assert.equal(await l.load(1), 1);`],
      ['a wrong-length result rejects the batch', `const l = mod.createLoader(async () => ['only one']); const r = await Promise.allSettled([l.load('a'), l.load('b')]); assert.equal(r[1].reason.message, 'batch returned 1 results for 2 keys');`],
    ],
    hints: ['Keep a queue of `{ key, resolve, reject }`; schedule one dispatch when the first entry is added.', 'Store the promise in the cache as soon as `load` creates it, so duplicate keys share it.', 'On batch failure, reject every entry and delete its key from the cache.'],
    why: 'Scheduling the dispatch with a microtask lets every resolver that runs in the current tick add its key before the batch goes out, so independent code produces one query. Caching the promise (not the value) de-duplicates keys even before the batch returns. Removing failed keys from the cache prevents one outage from poisoning the loader, which is the bug most hand-written versions have.',
    skills: ['async-control-flow', 'caching'],
  }),
  tested({
    slug: 'dedupe-in-flight', title: 'Share in-flight requests',
    prompt: 'Export `dedupeInFlight(fetcher)`. It returns `get(key)`. While a `fetcher(key)` promise for a key is still pending, further `get(key)` calls return **the same promise** instead of calling `fetcher` again. Once it settles (either way), the next `get(key)` calls `fetcher` again. Nothing is cached after settling.',
    fn: 'dedupeInFlight', params: 'fetcher',
    pre: DELAY,
    sol: code`
      export function dedupeInFlight(fetcher) {
        const pending = new Map();
        return function get(key) {
          if (pending.has(key)) return pending.get(key);
          const p = Promise.resolve()
            .then(() => fetcher(key))
            .finally(() => pending.delete(key));
          pending.set(key, p);
          return p;
        };
      }`,
    tests: [
      ['concurrent calls share one request', `let calls = 0; const get = mod.dedupeInFlight((k) => { calls++; return later(10, k + '!'); }); const a = get('x'); const b = get('x'); assert.strictEqual(a, b); assert.deepStrictEqual(await Promise.all([a, b, get('y')]), ['x!', 'x!', 'y!']); assert.equal(calls, 2);`],
      ['after settling, the next call fetches again', `let calls = 0; const get = mod.dedupeInFlight(() => later(1, ++calls)); assert.equal(await get('k'), 1); assert.equal(await get('k'), 2);`],
      ['failures are shared and not remembered', `let calls = 0; const get = mod.dedupeInFlight(() => { calls++; return calls === 1 ? later(5, 'boom', true) : later(1, 'ok'); }); const r = await Promise.allSettled([get('k'), get('k')]); assert.deepStrictEqual(r.map((x) => x.status), ['rejected', 'rejected']); assert.equal(calls, 1); assert.equal(await get('k'), 'ok');`],
    ],
    hints: ['Keep a `Map` from key to pending promise.', 'Remove the entry in `finally` so both outcomes clear it.'],
    why: 'This is the de-duplication half of the batch loader on its own: callers share one promise while work is in flight, which prevents a "thundering herd" of identical requests when many components ask at once. Clearing the entry on settle keeps the data fresh and lets failures be retried. It reviews the challenge\'s promise-caching idea with a different lifetime rule.',
    skills: ['async-control-flow', 'caching'],
    reviewOf: ref(M, 'db-concepts', 'batch-loader'),
  }),
  writtenEx({
    slug: 'explain-slow-query', title: 'Investigate a slow query', difficulty: 2,
    prompt: 'An interviewer says: "Our orders page went from 200 ms to 4 seconds after the table grew to 20 million rows. The query is `SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20`. How would you investigate and fix it?" Write your spoken answer.',
    starter: 'First I would:\n\nLikely cause:\n\nFix:\n\nHow I would verify:\n',
    solution: 'First I would reproduce it with the real parameters and look at the plan with EXPLAIN (EXPLAIN ANALYZE in Postgres) rather than guess, and check whether the slowness is the query itself or something around it (N+1 calls, connection pool waits, network).\n\nLikely cause: no suitable index, so the database scans all 20 million rows, or uses an index on customer_id but then sorts all of that customer\'s orders to find the newest 20.\n\nFix: a composite index on (customer_id, created_at DESC). It finds the customer\'s rows and returns them already in order, so LIMIT 20 can stop after 20 index entries. I would also select only the needed columns instead of *, which may allow a covering index, and consider cursor pagination for later pages instead of large OFFSETs.\n\nTrade-offs: the index costs storage and slows inserts slightly; on a big production table I would build it concurrently or online to avoid locking writes.\n\nVerify: EXPLAIN again to see an index search with no sort step, compare timings, and watch p95 latency after deploying.',
    rubric: [
      { id: 'measure-first', label: 'Starts by measuring: reproduces the query and reads the EXPLAIN plan instead of guessing.' },
      { id: 'cause', label: 'Identifies a missing or unsuitable index (full scan, or a sort of all matching rows) as the likely cause.' },
      { id: 'composite-index', label: 'Proposes a composite index on (customer_id, created_at) and explains why the column order matters for the ORDER BY and LIMIT.' },
      { id: 'tradeoffs', label: 'Mentions a cost or rollout concern such as write overhead, storage, or building the index without locking.' },
      { id: 'verify', label: 'Explains how to confirm the fix (plan shows an index search without a sort, latency metrics).' },
    ],
    hints: ['Measure, explain the cause, fix, verify.'],
    explanation: 'This question rewards process. Interviewers want to hear that you would look at the plan first, and that you understand why a composite index in the right column order removes both the scan and the sort.',
  }),
]);

export default module_(M, 'Databases & SQL', [sqlQueries, dbConcepts]);
