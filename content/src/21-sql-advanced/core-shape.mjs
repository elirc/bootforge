import { writtenEx, reviewEx, branchEx, retrieve, code } from '../_lib.mjs';

// Wave 15 core shape for Advanced SQL (c12, round 2): one explain-back per core lesson (each states one key idea and
// puts its "why" in the rubric), explicit core code picks, one core new-format item per module (review or branch),
// the retrievals that open a lesson whose basis an earlier course owns (with a two-sentence recap linking the owner
// lesson), and the systems-view trim (19 → 8). The Postgres module's lessons carry their own explain-backs.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });

export const EXPLAIN_BACKS = {
  'joins-mastery/multi-table-joins': explain({
    slug: 'explain-fan-out',
    title: 'Explain: what a one-to-many join does to your numbers',
    prompt: 'In 2–3 sentences, explain what happens to the rows when `orders` is joined to `order_items`, why an order-level `COUNT(*)` or `SUM` is then wrong, and how you keep it right.',
    solution:
      'Joining orders to order_items repeats each order once per item, so the rows are items now, not orders. COUNT(*) then counts items, and a SUM of an order column such as a shipping fee adds it once per item. Count orders with COUNT(DISTINCT o.id), or aggregate the items per order first and join that.',
    rubric: [
      { id: 'grain', label: 'Says the join repeats each order once per matching item (the row grain becomes items).' },
      { id: 'why-wrong', label: 'Says COUNT(*) and sums of order columns are inflated, so the report shows wrong numbers.' },
      { id: 'fix', label: 'Fixes it with COUNT(DISTINCT o.id) or by aggregating items per order before joining.' },
    ],
    hints: ['Picture order 1 with two items: how many rows carry its shipping fee after the join?'],
    explanation: 'Every report bug of the form "the totals are double" is a grain mistake. Before writing an aggregate, say out loud what one row means after the joins.',
    skills: ['sql-joins'],
  }),
  'joins-mastery/self-and-anti-joins': explain({
    slug: 'explain-anti-join',
    title: 'Explain: finding the rows with no match',
    prompt: 'In 2–3 sentences, explain two safe ways to list products that appear in no order item, and why `WHERE id NOT IN (SELECT product_id FROM order_items)` is a trap.',
    solution:
      'LEFT JOIN order_items and keep the rows where oi.id IS NULL, or use NOT EXISTS with a subquery correlated on p.id: both keep products with no matching item. NOT IN breaks as soon as the subquery returns a NULL, because x NOT IN (1, NULL) is unknown, never true, so the query silently returns nothing.',
    rubric: [
      { id: 'two-forms', label: 'Names LEFT JOIN ... IS NULL (on a never-NULL column of the right table) and NOT EXISTS.' },
      { id: 'why-not-in', label: 'Says one NULL in the NOT IN list makes the condition unknown for every row, so the result is empty.' },
    ],
    hints: ['Expand `5 NOT IN (1, NULL)` into comparisons joined by AND.'],
    explanation: 'Anti-joins answer "which customers never ordered", "which tasks have no assignee": common admin questions. NOT EXISTS reads like the question and has no NULL trap.',
    skills: ['sql-joins'],
  }),
  'aggregation/group-having': explain({
    slug: 'explain-count-after-join',
    title: 'Explain: counting orders when items are joined in',
    prompt: 'In 2–3 sentences, explain how a query lists customers with at least two shipped orders and their order count when it also joins `order_items`: where each filter goes and how it counts.',
    solution:
      "status = 'shipped' goes in WHERE, so cancelled orders never reach a group, and COUNT(DISTINCT o.id) >= 2 goes in HAVING because it judges whole groups. The item join repeats each order once per item, so COUNT(*) would count items; DISTINCT counts each order once and keeps the report honest.",
    rubric: [
      { id: 'where-having', label: 'Puts the status filter in WHERE and the count condition in HAVING.' },
      { id: 'distinct', label: 'Uses COUNT(DISTINCT o.id) because the item join repeats each order per item.' },
      { id: 'why-honest', label: 'Says the wrong placement or COUNT(*) silently reports the wrong customers or counts.' },
    ],
    hints: ['After the item join, how many rows does an order with three items have?'],
    explanation: 'WHERE vs HAVING comes from sql-data; the new angle here is that the joins change what COUNT counts, so the aggregate must name the entity.',
    skills: ['sql-aggregation'],
  }),
  'aggregation/conditional-aggregation': explain({
    slug: 'explain-conditional-sum',
    title: 'Explain: several report columns in one pass',
    prompt: 'In 2–3 sentences, explain how one query returns shipped and pending revenue per region as two columns, and why the average shipped order must not use `ELSE 0`.',
    solution:
      "Each column is a SUM over a CASE, such as SUM(CASE WHEN status = 'shipped' THEN total_cents ELSE 0 END), so one scan fills every column. For an average, ELSE 0 adds the other rows as zeros and drags it down; leave the ELSE out so they are NULL, which AVG skips.",
    rubric: [
      { id: 'case-sum', label: 'Builds each column as SUM (or COUNT) over a CASE on the status, in one GROUP BY region.' },
      { id: 'else-null', label: 'Says AVG needs non-matching rows to be NULL (no ELSE), because zeros are counted.' },
      { id: 'why-one-pass', label: 'Says one pass replaces several queries or a pivot in application code.' },
    ],
    hints: ['What does AVG do with a 0, and what does it do with a NULL?'],
    explanation: 'Admin dashboards are mostly conditional aggregates. The ELSE 0 / ELSE NULL choice is the bug that survives code review because both versions return a plausible number.',
    skills: ['sql-aggregation'],
  }),
  'subqueries-ctes/subqueries': explain({
    slug: 'explain-correlated-cost',
    title: 'Explain: scalar and correlated subqueries',
    prompt: 'In 2–3 sentences, explain the difference between a scalar subquery and a correlated one, and what you do when a correlated subquery makes a report slow on a big table.',
    solution:
      'A scalar subquery such as (SELECT AVG(salary) FROM employees) runs once and yields one value. A correlated one mentions the outer row (WHERE d.department = e.department), so it is logically re-run for every outer row. When that is slow, compute the per-group values once in a derived table or CTE and join, or use a window function.',
    rubric: [
      { id: 'scalar', label: 'Says a scalar subquery runs once and returns one value.' },
      { id: 'correlated', label: 'Says a correlated subquery refers to the outer row and runs per outer row.' },
      { id: 'why-rewrite', label: 'Says the per-row work grows with the table, so it is rewritten as a grouped join or a window.' },
    ],
    hints: ['How many times does the subquery run for 3 million orders?'],
    explanation: 'Correlated subqueries read like the question, which is why they are written first. Measure with EXPLAIN QUERY PLAN; the plan names the CORRELATED SCALAR SUBQUERY.',
    skills: ['sql-aggregation'],
  }),
  'subqueries-ctes/ctes': explain({
    slug: 'explain-cte-steps',
    title: 'Explain: CTEs as named steps, and recursion',
    prompt: 'In 2–3 sentences, explain why you would rewrite a nested report query as a chain of CTEs, and how a recursive CTE walks a category tree of any depth.',
    solution:
      'A WITH chain names each step (shipped orders, monthly totals, the best month), so the query reads top to bottom and each step can be run on its own. A recursive CTE has an anchor query (the root) and a step that joins the table to the rows found so far; it repeats until a step adds nothing, so it reaches any depth.',
    rubric: [
      { id: 'named-steps', label: 'Says a CTE names a step so the query reads in order (and a step can be reused or tested alone).' },
      { id: 'recursive', label: 'Describes the anchor plus a step that joins to the previous rows, stopping when no rows are added.' },
      { id: 'why-depth', label: 'Says fixed self-joins only climb a fixed number of levels, while the recursive CTE handles any depth.' },
    ],
    hints: ['What would you need to write for a tree five levels deep without recursion?'],
    explanation: 'CTEs cost nothing in readability and usually nothing in speed. Recursion is the SQL form of the base case and smaller step from functions-deep.',
    skills: ['recursion'],
  }),
  'window-functions/ranking-windows': explain({
    slug: 'explain-top-n-per-group',
    title: 'Explain: top N per group',
    prompt: 'In 2–3 sentences, explain how to return the two highest-paid employees of each department, why the filter cannot go in the same query\'s WHERE, and what ties change.',
    solution:
      'ROW_NUMBER() OVER (PARTITION BY department ORDER BY salary DESC, id) numbers each department from 1 in a CTE, and the outer query keeps rn <= 2; WHERE runs before windows are computed, so it cannot see rn. ROW_NUMBER breaks ties by the tie-breaker; RANK or DENSE_RANK keep tied salaries together.',
    rubric: [
      { id: 'partition', label: 'Uses ROW_NUMBER (or RANK) OVER (PARTITION BY department ORDER BY salary DESC) in a CTE or subquery.' },
      { id: 'why-outer', label: 'Says WHERE is evaluated before the window, so the rank is filtered in an outer query.' },
      { id: 'ties', label: 'Says ROW_NUMBER picks exactly N (ties broken by a tie-breaker) while RANK/DENSE_RANK keep ties.' },
    ],
    hints: ['In which order does SQL evaluate WHERE and the SELECT list?'],
    explanation: '"Latest order per customer" and "top 3 per category" are the same query. Decide what a tie should mean before choosing the function.',
    skills: ['sql-aggregation'],
  }),
  'window-functions/window-aggregates': explain({
    slug: 'explain-running-total',
    title: 'Explain: running totals without collapsing rows',
    prompt: 'In 2–3 sentences, explain how `SUM(amount) OVER (PARTITION BY rep ORDER BY month)` differs from `GROUP BY rep`, and what `LAG(amount)` returns on each rep\'s first month.',
    solution:
      'GROUP BY rep collapses each rep to one row; the window keeps every row and adds a column. With ORDER BY inside OVER, the frame runs from the partition\'s first row to the current one, so the column is a running total. LAG(amount) reads the previous row of the partition and is NULL on the first month, so a delta there is NULL.',
    rubric: [
      { id: 'keeps-rows', label: 'Says a window aggregate keeps every row while GROUP BY collapses them.' },
      { id: 'frame', label: 'Says ORDER BY in OVER makes the frame end at the current row (a running total).' },
      { id: 'why-lag-null', label: 'Says LAG is NULL on the first row of each partition, so month-over-month math must allow NULL.' },
    ],
    hints: ['Without ORDER BY in OVER, what does each row of the partition see?'],
    explanation: 'Running balances, month-over-month change and moving averages are all window aggregates; the frame decides which rows each value sees.',
    skills: ['sql-aggregation'],
  }),
  'schema-integrity/schema-integrity': explain({
    slug: 'explain-constraints-as-rules',
    title: 'Explain: business rules in the schema',
    prompt: 'In 2–3 sentences, explain how the schema enforces "one review per user per product" and "a price is never negative", and why these rules belong in the schema rather than only in the API.',
    solution:
      'UNIQUE (user_id, product_id) rejects a second review for the same pair, and CHECK (price_cents >= 0) rejects a negative price at insert and update time. Rules in the schema hold for every writer, including scripts, admin tools and two requests racing, which a check in one API handler cannot promise.',
    rubric: [
      { id: 'unique-check', label: 'Uses a composite UNIQUE (user_id, product_id) and a CHECK on the price.' },
      { id: 'why-schema', label: 'Says constraints hold for every writer and for concurrent requests, unlike an application check.' },
    ],
    hints: ['Who else writes to this table besides your API?'],
    explanation: 'The API still validates for friendly messages; the constraint is the guarantee, and its error maps to a 409 or 400.',
    skills: ['schema-design'],
  }),
  'schema-integrity/indexes': explain({
    slug: 'explain-partial-unique',
    title: 'Explain: an index that encodes a rule',
    prompt: 'In 2–3 sentences, explain how a partial unique index enforces "at most one active subscription per user", why a plain `UNIQUE (user_id)` is wrong, and what every index costs.',
    solution:
      "CREATE UNIQUE INDEX ... ON subscriptions (user_id) WHERE status = 'active' contains only the active rows, so a second active row for a user collides while cancelled history repeats freely. A plain UNIQUE (user_id) would forbid that history too. Every index is updated on each write, so add the ones a rule or a hot query needs.",
    rubric: [
      { id: 'partial', label: 'Says the WHERE clause limits the index (and the uniqueness) to active rows.' },
      { id: 'plain-wrong', label: 'Says UNIQUE (user_id) would also reject the cancelled history.' },
      { id: 'why-cost', label: 'Says each index slows every insert, update and delete, so indexes are added deliberately.' },
    ],
    hints: ['Which rows are inside the index, and which are not?'],
    explanation: 'Partial unique indexes are how "one default address", "one active subscription" and "one open cart" become impossible to break, even under concurrent requests.',
    skills: ['schema-design', 'data-integrity'],
  }),
  'transactions-upserts/transactions': explain({
    slug: 'explain-rollback-rethrow',
    title: 'Explain: the transaction wrapper',
    prompt: 'In 2–3 sentences, explain what BEGIN, COMMIT and ROLLBACK guarantee for a money transfer, why the catch block must both roll back and rethrow, and why the transaction must stay short.',
    solution:
      'Between BEGIN and COMMIT both updates are provisional, so if the credit fails the debit is rolled back too and no money vanishes. The catch must ROLLBACK, or the connection stays inside the open transaction, and rethrow, or the caller believes it worked. Keep it short: it holds locks, so never wait on the network inside it.',
    rubric: [
      { id: 'atomic', label: 'Says the two updates land together or not at all.' },
      { id: 'rollback-rethrow', label: 'Says a missing ROLLBACK leaves the connection in an open transaction and a missing rethrow hides the failure.' },
      { id: 'why-short', label: 'Says a transaction holds locks, so slow work (network calls) stays outside it.' },
    ],
    hints: ['What does the next BEGIN on that connection do if the last one was never closed?'],
    explanation: 'This scaffold is what withTransaction helpers and ORMs write for you; knowing what each line protects is how you review one.',
    skills: ['sql-transactions'],
  }),
  'transactions-upserts/upserts': explain({
    slug: 'explain-upsert-race',
    title: 'Explain: why the upsert, not check-then-insert',
    prompt: 'In 2–3 sentences, explain why `INSERT ... ON CONFLICT (key) DO UPDATE` is safer than "SELECT, then INSERT or UPDATE", and what the conflict target needs.',
    solution:
      'Two requests can both run the SELECT, both see no row and both INSERT, so one fails or a duplicate lands. The upsert is one statement: the UNIQUE or PRIMARY KEY named in ON CONFLICT routes it to insert or update atomically, with excluded holding the incoming row. Without such a constraint there is no conflict to catch.',
    rubric: [
      { id: 'race', label: 'Describes the race: both requests pass the SELECT before either writes.' },
      { id: 'atomic', label: 'Says the upsert decides insert or update inside one statement, using the constraint.' },
      { id: 'why-unique', label: 'Says the conflict target must be a UNIQUE or PRIMARY KEY column set.' },
    ],
    hints: ['Draw two requests on a timeline: where can they interleave?'],
    explanation: 'Settings, counters, "get or create" and sync jobs are all upserts. The unique constraint is the lock you do not have to write.',
    skills: ['sql-transactions', 'idempotency'],
  }),
};

/** Code items marked core (the lesson's entry and capstone code; the first quiz is kept in front by tiers-core). */
export const CORE = {
  'joins-mastery/multi-table-joins': ['order-totals', 'items-per-order-including-empty'],
  'joins-mastery/self-and-anti-joins': ['employee-manager-left', 'never-ordered-products', 'review-never-ordered-report'],
  'aggregation/group-having': ['distinct-customers-region', 'big-customers-having'],
  'aggregation/conditional-aggregation': ['shipped-vs-pending', 'rep-month-pivot', 'review-dashboard-aggregates'],
  'subqueries-ctes/subqueries': ['above-company-avg', 'above-dept-avg', 'debug-slow-correlated-report'],
  'subqueries-ctes/ctes': ['with-shipped', 'recursive-category-paths'],
  'window-functions/ranking-windows': ['overall-row-number', 'top-two-per-dept', 'review-latest-order-per-customer'],
  'window-functions/window-aggregates': ['running-total-one-rep', 'mom-delta'],
  'schema-integrity/schema-integrity': ['junction-enrollments', 'library-restrict-vs-cascade', 'review-schema-migration'],
  'schema-integrity/indexes': ['index-composite', 'partial-unique-active-subscription'],
  'transactions-upserts/transactions': ['transfer-rollback', 'insert-all-or-nothing'],
  'transactions-upserts/upserts': ['settings-upsert', 'contacts-upsert-returning', 'debug-duplicate-settings'],
};

/**
 * Retrieval openers: { slug: ideaId } wraps an existing item with retrieve() and moves it to the top of the lesson.
 * `core: true` keeps it as the lesson's core retrieval item. `recap` is prepended to the lesson text (two sentences
 * at most, linking the owner lesson).
 */
export const RETRIEVE = {
  'joins-mastery/multi-table-joins': {
    wraps: { 'items-per-order-including-empty': 'sql-data/queries/inner-vs-left-join' },
    recap: '> **Retrieve from course 11.** LEFT JOIN keeps parents without a match, and `COUNT(child.id)` turns them into 0 ([Joins](/lesson/sql-data/queries/joins)). This lesson adds the third and fourth table and what the fan-out does to your counts.',
  },
  'joins-mastery/self-and-anti-joins': {
    wraps: { 'quiz-not-in-null-trap': 'sql-data/queries/null-is-unknown' },
    core: ['quiz-not-in-null-trap'],
    recap: '> **Retrieve from course 11.** NULL means unknown, so any comparison with it is never true ([LIKE, IN, NULL and aggregates](/lesson/sql-data/queries/filtering-and-functions)). Here that rule decides which anti-join spelling is safe.',
  },
  'aggregation/group-having': {
    wraps: { 'quiz-where-vs-having': 'sql-data/queries/where-vs-having' },
    core: ['quiz-where-vs-having'],
    recap: '> **Retrieve from course 11.** WHERE filters rows before grouping and HAVING filters groups after the aggregates ([Grouping](/lesson/sql-data/queries/grouping)). This lesson applies it to multi-column groups and to joined tables, where COUNT must name what it counts.',
  },
  'subqueries-ctes/ctes': {
    wraps: { 'quiz-recursive-anatomy': 'functions-deep/applied-patterns/recursion-base-case' },
    core: ['quiz-recursive-anatomy'],
    recap: '> **Retrieve from course 3.** Recursion needs a base case and a smaller step each call ([Recursion](/lesson/functions-deep/applied-patterns/recursion)). A recursive CTE is that pattern in SQL: the anchor query is the base case, the recursive member is the step.',
  },
  'schema-integrity/schema-integrity': {
    wraps: { 'quiz-db-vs-app-validation': 'sql-data/mutations-and-modeling/constraints-guard-integrity' },
    core: ['quiz-db-vs-app-validation'],
    recap: '> **Retrieve from course 11.** PRIMARY KEY, FOREIGN KEY, NOT NULL, UNIQUE and CHECK are the last defence against bad data ([Constraints and integrity](/lesson/sql-data/mutations-and-modeling/constraints-and-integrity)). This lesson combines them into whole schemas: junction tables, cross-column checks and delete rules.',
  },
  'schema-integrity/indexes': {
    wraps: { 'quiz-leftmost-prefix': 'sql-data/mutations-and-modeling/index-for-the-query' },
    core: ['quiz-leftmost-prefix'],
    recap: '> **Retrieve from course 11.** Index the columns a query compares with `=` first, then the one it sorts or ranges on, and confirm with EXPLAIN QUERY PLAN ([Indexes and EXPLAIN QUERY PLAN](/lesson/sql-data/mutations-and-modeling/indexes-and-plans)). The new angle here: foreign-key columns, and UNIQUE and partial indexes that enforce rules.',
  },
  'transactions-upserts/transactions': {
    wraps: { 'quiz-why-transactions': 'fullstack-crud/data-layer/transactions-and-versions', 'quiz-forgot-rollback': 'errors-modules/errors/throw-errors-finally' },
    core: ['quiz-why-transactions'],
    recap: '> **Retrieve from course 15.** Multi-step writes go in one transaction ([Transactions and consistency](/lesson/fullstack-crud/data-layer/transactions-and-consistency)). Here you write the BEGIN / COMMIT / ROLLBACK wrapper yourself against real SQLite and prove the rollback under failure.',
  },
};

// ---------------------------------------------------------------- one core new-format item per module

/** joins-mastery: review a "simplified" clean-up report (NOT IN with NULLs, inlined input, an order without tie-breaker). */
const reviewNeverOrdered = reviewEx({
  slug: 'review-never-ordered-report',
  title: 'Review: the "simplified" never-ordered report',
  lang: 'js',
  prompt: 'The clean-up report lists products from one supplier country that appear in **no** order item, 50 per page. `order_items.product_id` is NULL on lines whose product was deleted. Review the diff: flag each line that introduces a problem and tag it.',
  before: code`
    export function neverOrdered(db, country, page) {
      return db.prepare(\`
        SELECT p.id, p.name, s.name AS supplier
        FROM products p
        JOIN suppliers s ON s.id = p.supplier_id
        WHERE s.country = ?
          AND NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.product_id = p.id)
        ORDER BY p.name, p.id
        LIMIT 50 OFFSET ?
      \`).all(country, page * 50);
    }
  `,
  after: code`
    export function neverOrdered(db, country, page) {
      return db.prepare(\`
        SELECT p.id, p.name, s.name AS supplier
        FROM products p
        JOIN suppliers s ON s.id = p.supplier_id
        WHERE s.country = '\${country}'
          AND p.id NOT IN (SELECT product_id FROM order_items)
        ORDER BY p.name
        LIMIT 50 OFFSET ?
      \`).all(page * 50);
    }
  `,
  issues: [
    { match: "s.country = '${country}'", category: 'security', note: 'The country is pasted into the SQL text: injection. Keep the placeholder and bind the value.' },
    { match: 'NOT IN (SELECT product_id', category: 'bug', note: 'order_items.product_id contains NULLs, and `x NOT IN (..., NULL)` is never true: the report comes back empty. Keep NOT EXISTS (or LEFT JOIN ... IS NULL).' },
    { match: 'ORDER BY p.name', category: 'bug', note: 'Product names are not unique, so rows with the same name can swap between pages and be shown twice or skipped. Keep the `p.id` tie-breaker.' },
  ],
  skills: ['sql-joins', 'injection-defense'],
  hints: ['Read the three changed SQL lines against the prompt: NULLs, input, pages.', 'There are three problems.'],
  explanation: 'Each change still returns rows on a tidy test database, which is why they slip through: the NULL trap needs a deleted product, the tie-breaker needs two products with one name, and the injection needs a hostile country.',
});

/** aggregation: review a dashboard query (AVG with ELSE 0, integer percentage, aggregate in WHERE). */
const reviewDashboard = reviewEx({
  slug: 'review-dashboard-aggregates',
  title: 'Review: three new dashboard columns',
  lang: 'sql',
  prompt: 'The regional dashboard gains three things: the **average shipped order**, the **shipped share in percent with one decimal**, and only regions whose total revenue is over 10000 cents. Review the diff: flag each line that is wrong and tag it.',
  before: code`
    SELECT region,
           COUNT(*) AS orders,
           SUM(CASE WHEN status = 'shipped' THEN total_cents ELSE 0 END) AS shipped_cents
    FROM orders
    GROUP BY region
    ORDER BY region;
  `,
  after: code`
    SELECT region,
           COUNT(*) AS orders,
           SUM(CASE WHEN status = 'shipped' THEN total_cents ELSE 0 END) AS shipped_cents,
           AVG(CASE WHEN status = 'shipped' THEN total_cents ELSE 0 END) AS avg_shipped_cents,
           ROUND(100 * SUM(CASE WHEN status = 'shipped' THEN 1 ELSE 0 END) / COUNT(*), 1) AS shipped_pct
    FROM orders
    WHERE SUM(total_cents) > 10000
    GROUP BY region
    ORDER BY region;
  `,
  issues: [
    { match: 'AVG(CASE', category: 'bug', note: '`ELSE 0` feeds the pending and cancelled orders to AVG as zeros, so the "average shipped order" is too low. Drop the ELSE: non-matching rows become NULL, which AVG skips.' },
    { match: 'ROUND(100 *', category: 'bug', note: 'Integer times integer divided by integer is integer division in SQLite: 2 of 3 gives 66, not 66.7. Multiply by `100.0`.' },
    { match: 'WHERE SUM(total_cents)', category: 'bug', note: 'An aggregate cannot be used in WHERE (it runs before grouping); the statement fails. The group condition goes in `HAVING SUM(total_cents) > 10000`.' },
  ],
  skills: ['sql-aggregation'],
  hints: ['For each new line, ask what happens to the rows that are not shipped.', 'There are three problems.'],
  explanation: 'Conditional aggregation is easy to write and easy to get subtly wrong: the ELSE branch, the integer arithmetic and the clause order each change the number without any error message, except the WHERE, which at least fails loudly.',
});

/** subqueries-ctes: a slow report whose correlated subquery runs per row. */
const debugCorrelated = branchEx({
  slug: 'debug-slow-correlated-report',
  title: 'Debug it: the report that takes 40 seconds',
  prompt: 'The admin report **"orders above their customer\'s average"** took 0.3 s last year. Now that `orders` holds 3 million rows it takes 40 s and times out.\n\n```sql\nSELECT o.id, o.customer_id, o.total_cents\nFROM orders o\nWHERE o.total_cents > (\n  SELECT AVG(x.total_cents) FROM orders x WHERE x.customer_id = o.customer_id\n)\nORDER BY o.id;\n```',
  resolution: 'The per-customer averages are now computed once in `WITH avg_by_customer AS (SELECT customer_id, AVG(total_cents) AS avg_cents FROM orders GROUP BY customer_id)` and joined on `customer_id`. The rewrite returns the same rows on a copy of production (checked with EXCEPT both ways), runs in 1.2 s, and a fixture test pins the result.',
  steps: [
    {
      text: 'Nothing else changed: same server, same indexes (only the primary key), ten times the data.',
      question: 'What do you look at first?',
      options: [
        { text: 'EXPLAIN QUERY PLAN for the report query', correct: true, result: 'It shows `SCAN o` and then `CORRELATED SCALAR SUBQUERY 1` with `SCAN x` inside it.' },
        { text: 'Cache the report for an hour', result: 'The first run each hour still times out, and admins now see stale numbers.' },
        { text: 'Raise the request timeout to 120 s', result: 'The report finishes, while one CPU core is busy for 40 s per run.' },
      ],
    },
    {
      text: 'For each of the 3 million outer rows, the subquery scans the orders table again to average one customer\'s orders.',
      question: 'Which change removes the repeated work while keeping the same answer?',
      options: [
        { text: 'Compute each customer\'s average once (GROUP BY customer_id in a CTE) and join it', correct: true, result: 'One grouped pass builds 40,000 averages and one join compares against them: 1.2 s.' },
        { text: 'Replace AVG with MAX so the subquery is cheaper', result: 'The subquery still runs per row, and the report now answers a different question.' },
        { text: 'Run the report on a read replica', result: 'The primary is calmer, but the report still takes 40 s on the replica.' },
      ],
    },
    {
      text: 'The rewrite runs in 1.2 s.',
      question: 'What do you do before shipping it?',
      options: [
        { text: 'Ship it; the row count looks about right', result: 'A customer with a NULL total turns up later: the rewrite treated them differently, and nobody noticed for a month.' },
        { text: 'Compare both queries on a copy of production data and add a fixture test', correct: true, result: '`old EXCEPT new` and `new EXCEPT old` are both empty, and the test pins the rows.' },
        { text: 'Delete the old query\'s tests, since the query changed', result: 'The next refactor has nothing to check against.' },
      ],
    },
  ],
  skills: ['sql-aggregation', 'debugging'],
  explanation: 'A correlated subquery is fine on small tables and quadratic-looking on big ones. Read the plan, move the per-group work into one grouped step, and prove the rewrite returns the same rows.',
});

/** window-functions: review a "latest order per customer" rewrite (RANK ties, ordered frame). */
const reviewLatest = reviewEx({
  slug: 'review-latest-order-per-customer',
  title: 'Review: latest order per customer',
  lang: 'sql',
  prompt: 'The customer list must show **exactly one** row per customer: their latest order, plus `lifetime_cents`, the sum of **all** their orders. Two orders of one customer can share a `placed_at`. Review the rewrite: flag each line that is wrong and tag it.',
  code: code`
    WITH ranked AS (
      SELECT o.customer_id, o.id, o.placed_at,
             RANK() OVER (
               PARTITION BY o.customer_id
               ORDER BY o.placed_at DESC
             ) AS rn,
             SUM(o.total_cents) OVER (PARTITION BY o.customer_id ORDER BY o.placed_at DESC) AS lifetime_cents
      FROM orders o
    )
    SELECT customer_id, id, placed_at, lifetime_cents
    FROM ranked
    WHERE rn = 1
    ORDER BY customer_id;
  `,
  issues: [
    { match: 'RANK() OVER (', category: 'bug', note: 'RANK gives both orders of a tied `placed_at` rank 1, so that customer appears twice. Use ROW_NUMBER with a unique tie-breaker: `ORDER BY o.placed_at DESC, o.id DESC`.' },
    { match: 'SUM(o.total_cents) OVER', category: 'bug', note: 'With ORDER BY inside OVER, the frame ends at the current row, so on the latest order (first in DESC order) the "lifetime" sum is just that order. Drop the ORDER BY to sum the whole partition.' },
  ],
  skills: ['sql-aggregation'],
  hints: ['What does each window see on the row that survives `rn = 1`?', 'There are two problems.'],
  explanation: 'Windows are evaluated per row, with a frame. Two questions catch most window bugs: what happens on a tie, and which rows does the frame include on the row you keep?',
});

/** schema-integrity: review a migration against its stated rules. */
const reviewMigration = reviewEx({
  slug: 'review-schema-migration',
  title: 'Review: a migration against its rules',
  lang: 'sql',
  prompt: 'Migration 0012 must enforce: **one review per user per product**, **stars from 1 to 5**, **stock never negative**, and **invoices are legal records**: an order that has an invoice must not be deletable. Reviews may go when their product is deleted. Flag each line that fails a rule and tag it.',
  code: code`
    -- migration 0012: reviews, stock, invoices
    CREATE TABLE reviews (
      id INTEGER PRIMARY KEY,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      stars INTEGER NOT NULL,
      body TEXT
    );
    CREATE TABLE stock (
      product_id INTEGER PRIMARY KEY REFERENCES products(id),
      qty INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE invoices (
      id INTEGER PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      total_cents INTEGER NOT NULL
    );
  `,
  issues: [
    { match: 'user_id INTEGER NOT NULL REFERENCES users(id)', category: 'bug', note: 'Nothing stops a second review by the same user for the same product. Add `UNIQUE (product_id, user_id)`.' },
    { match: 'stars INTEGER NOT NULL', category: 'bug', note: '0 or 9 stars insert happily. Add `CHECK (stars BETWEEN 1 AND 5)`.' },
    { match: 'qty INTEGER NOT NULL DEFAULT 0', category: 'bug', note: 'A double decrement can take stock below zero. Add `CHECK (qty >= 0)` so the second write fails instead.' },
    { match: 'REFERENCES orders(id) ON DELETE CASCADE', category: 'bug', note: 'Deleting an order would silently delete its invoices. Drop the CASCADE (the default refuses the delete while invoices exist) or use ON DELETE RESTRICT.' },
  ],
  skills: ['schema-design', 'data-integrity'],
  hints: ['Take the four rules one at a time and find the line that should carry each.', 'The CASCADE on reviews is allowed by the rules.'],
  explanation: 'A migration review is a checklist: every "must", "never" and "only one" in the requirements maps to a constraint, and every foreign key needs a deliberate delete rule.',
});

/** transactions-upserts: duplicate settings rows from check-then-insert. */
const debugDuplicates = branchEx({
  slug: 'debug-duplicate-settings',
  title: 'Debug it: the setting that has two rows',
  prompt: 'Users report that their theme **flips back** after a reload. Support finds two rows for the same `(user_id, key)` in `user_settings`. The save handler runs `SELECT value FROM user_settings WHERE user_id = ? AND key = ?`, then INSERTs when no row came back and UPDATEs otherwise. The settings page autosaves on every change.',
  resolution: 'A migration removed the older duplicates (keeping the newest row per user and key), added `UNIQUE (user_id, key)`, and the handler became one `INSERT ... ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value`. A test fires two saves in parallel and checks there is one row.',
  steps: [
    {
      text: 'The duplicates all come from users who had the settings page open in two tabs.',
      question: 'What explains a second row?',
      options: [
        { text: 'Two saves both ran the SELECT before either INSERT', correct: true, result: 'The logs show two saves 3 ms apart for user 812; both took the INSERT branch.' },
        { text: 'The ORM caches the SELECT result', result: 'Caching is off for this query, and fresh processes produce duplicates too.' },
        { text: 'The database ignored the transaction', result: 'There is no transaction around the two statements at all; the database did what it was told.' },
      ],
    },
    {
      text: 'Nothing in the schema says a user has one row per key.',
      question: 'Which fix closes the race?',
      options: [
        { text: 'Debounce the autosave to 500 ms', result: 'Collisions get rarer; two tabs still collide, so the bug is harder to reproduce, not gone.' },
        { text: 'Add UNIQUE (user_id, key) and write one INSERT ... ON CONFLICT (user_id, key) DO UPDATE', correct: true, result: 'The database now decides insert or update inside one statement.' },
        { text: 'Check again for a row right before the INSERT', result: 'The window gets smaller but stays open between the second check and the write.' },
      ],
    },
    {
      text: 'Creating the unique index fails: `UNIQUE constraint failed: user_settings.user_id, user_settings.key`.',
      question: 'What now?',
      options: [
        { text: 'Switch the handler to INSERT OR REPLACE so no index is needed', result: 'OR REPLACE also needs a unique constraint to conflict on, and it deletes and re-inserts rows.' },
        { text: 'Give up on the index and keep the check-then-insert', result: 'New duplicates keep appearing every day.' },
        { text: 'Delete the older duplicates in the same migration, then create the index', correct: true, result: 'The migration removes 214 stale rows and the index builds.' },
      ],
    },
  ],
  skills: ['sql-transactions', 'debugging'],
  explanation: 'Check-then-write is a race under any concurrency, even two tabs. The constraint makes the bad state impossible and the upsert turns the race into one atomic statement; existing bad data has to be cleaned before the constraint can exist.',
});

const ADDED = {
  'joins-mastery/self-and-anti-joins': [reviewNeverOrdered],
  'aggregation/conditional-aggregation': [reviewDashboard],
  'subqueries-ctes/subqueries': [debugCorrelated],
  'window-functions/ranking-windows': [reviewLatest],
  'schema-integrity/schema-integrity': [reviewMigration],
  'transactions-upserts/upserts': [debugDuplicates],
};

// ---------------------------------------------------------------- systems-view: at most 8 exercises (BATCH2 step 5)
// Kept: the reporting/rollup items that use this course's SQL (materialized rollups, a windowed dashboard query, an
// index for a tenant range, the average-of-averages trap, the plan before/after) and the written design review.
// Cut: sharding, replica routing and scatter-gather items (system-design-fundamentals owns them) and the rollup
// writer challenge with its alternate.
const SYSTEMS_KEEP = ['quiz-materialize-why', 'output-avg-of-avgs', 'output-plan-before-after', 'daily-rollup-query', 'materialize-rollup', 'dashboard-top-tenant-per-day', 'index-for-tenant-range', 'review-analytics-design'];

/** Applies explain-backs, core marks, retrieval openers, the new-format items and the systems-view trim (mutates the course). */
export function applyCoreShape(course) {
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    if (l.id === 'systems-view') {
      for (const slug of SYSTEMS_KEEP) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`sql-advanced: no systems-view item ${slug}`);
      l.exercises = l.exercises.filter((e) => SYSTEMS_KEEP.includes(e.id)).map((e) => {
        if (!e.reviewOf || SYSTEMS_KEEP.some((s) => e.reviewOf.endsWith(`/${s}`))) return e;
        const { reviewOf, ...rest } = e;
        return rest;
      });
      continue;
    }
    if (ADDED[key]) l.exercises = [...l.exercises, ...ADDED[key]];
    if (EXPLAIN_BACKS[key]) l.exercises = [...l.exercises, EXPLAIN_BACKS[key]];
    const r = RETRIEVE[key];
    for (const slug of [...(CORE[key] ?? []), ...(r?.core ?? [])]) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex) throw new Error(`sql-advanced: no exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    if (r) {
      for (const slug of Object.keys(r.wraps)) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`sql-advanced: no exercise ${key}/${slug} to wrap`);
      l.exercises = l.exercises.map((e) => (r.wraps[e.id] ? retrieve(r.wraps[e.id], e) : e));
      l.exercises = [...l.exercises.filter((e) => e.retrieves), ...l.exercises.filter((e) => !e.retrieves)];
      l.explanation = `${r.recap}\n\n${l.explanation.replace(/^\s*\n/, '')}`;
    }
  }
  return course;
}
