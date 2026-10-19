import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab for SQL & Data Modeling: the whole course reviewed through the
// teaching-method formats (see content/CONTENT_GUIDE.md, "Practice Lab module").
// SQL text appears in Parsons, fill-in and spot-the-bug snippets; nothing here executes.

const AGG = 'sql-aggregation';
const JOINS = 'sql-joins';
const SCHEMA = 'schema-design';
const INJ = 'injection-defense';
const TX = 'sql-transactions';
// Accept a SQL keyword in upper or lower case (fill-in code blanks are case-sensitive).
const kw = (w) => [w, w.toLowerCase()];

// ---------------------------------------------------------------- recall deck
const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about this course: SELECT and its clauses, filtering and NULL, aggregates, grouping, joins, writes, schemas, constraints, safe query building, and how SQL behaves at scale. **Answer in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Why does \`WHERE email = NULL\` return no rows, even when some emails are missing?*

1. Commit to an answer first, for example "because there are no NULL emails".
2. Flip: any comparison with NULL using \`=\` gives NULL (unknown), never true, so WHERE drops every row. You need \`WHERE email IS NULL\`.
3. You were wrong, so press **Again**. Seeing the correction right after a wrong guess is one of the strongest ways to learn.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Memorizing the wording of the back. Say the idea in your own words, and picture a tiny query that shows it.
`, [
  flashcard({ slug: 'card-where-is-filter', front: 'Which JavaScript array methods do `WHERE`, the `SELECT` list, and aggregates like `SUM` correspond to?', back: '`WHERE` is `filter` (keep rows that pass a test), the `SELECT` list is `map` (shape each row), and aggregates are `reduce` (fold many rows into one value).', explanation: 'Thinking of a query as a filter, map, reduce pipeline makes each clause\'s job concrete.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-clause-order', front: 'In what order must the clauses of a SELECT statement be written?', back: '`SELECT ... FROM ... WHERE ... GROUP BY ... HAVING ... ORDER BY ... LIMIT ... OFFSET`. Any other order is a syntax error.', explanation: 'The written order is fixed even though the database logically runs FROM and WHERE before SELECT.' }),
  flashcard({ slug: 'card-string-quotes', front: 'Which quotes does SQL use for string values, and which for identifiers?', back: "Single quotes for values: `WHERE country = 'CA'`. Double quotes are for identifiers such as a column named `\"order\"`.", explanation: 'Mixing them up either breaks the query or, in SQLite, silently compares against a column instead of a value.' }),
  flashcard({ slug: 'card-limit-offset', front: 'How do you fetch page `n` (1-based) with page size `s` using LIMIT and OFFSET?', back: '`LIMIT s OFFSET (n - 1) * s`. Page 3 of size 10 is `LIMIT 10 OFFSET 20`.', explanation: 'OFFSET counts rows to skip, so page 1 skips 0 rows. Always pair paging with an ORDER BY so pages are stable.', skills: ['pagination'] }),
  flashcard({ slug: 'card-no-order-by', front: 'What order do rows come back in when a query has no `ORDER BY`?', back: 'No guaranteed order. The database returns rows however is convenient, and that can change as data or indexes change. Add `ORDER BY` whenever order matters.', explanation: 'Tests that pass on a tiny table can fail in production because the "natural" order was never promised.' }),
  flashcard({ slug: 'card-like-wildcards', front: 'What do `%` and `_` mean inside a `LIKE` pattern?', back: '`%` matches any run of characters (including none). `_` matches exactly one character. `LIKE \'Desk%\'` means "starts with Desk".', explanation: 'Without a wildcard, LIKE behaves like an equality check, which is a common reason a search finds nothing.' }),
  flashcard({ slug: 'card-null-equals', front: 'Why does `WHERE email = NULL` return no rows, even when some emails are missing?', back: 'Comparing anything to NULL with `=` gives NULL (unknown), never true, so WHERE drops every row. Use `email IS NULL` or `email IS NOT NULL`.', explanation: 'NULL means "unknown", and an unknown value is not equal to anything, not even another NULL.' }),
  flashcard({ slug: 'card-count-star-vs-column', front: 'What is the difference between `COUNT(*)` and `COUNT(phone)`?', back: '`COUNT(*)` counts rows. `COUNT(phone)` counts only rows where `phone` is not NULL.', explanation: 'Picking the wrong one silently undercounts or overcounts, especially after a LEFT JOIN.', skills: [AGG] }),
  flashcard({ slug: 'card-aggregates-null', front: 'How do `SUM`, `AVG`, and `COUNT` behave with NULLs and with zero rows?', back: '`SUM` and `AVG` skip NULLs. Over zero rows, `COUNT` returns 0 but `SUM`, `AVG`, `MIN`, and `MAX` return NULL. Use `COALESCE(SUM(x), 0)` when you need a number.', explanation: 'An empty result for SUM is NULL rather than 0, which surprises code that expects a number.', skills: [AGG] }),
  flashcard({ slug: 'card-where-vs-having', front: 'When do you filter with `WHERE` and when with `HAVING`?', back: '`WHERE` filters individual rows **before** grouping. `HAVING` filters groups **after** grouping, so it can test aggregates like `SUM(total) > 100`.', explanation: 'Aggregates do not exist yet when WHERE runs, which is why `WHERE SUM(total) > 100` is an error.', skills: [AGG] }),
  flashcard({ slug: 'card-select-list-rule', front: 'In a grouped query, what may appear in the `SELECT` list?', back: 'Columns listed in `GROUP BY`, and aggregates such as `COUNT(*)` or `SUM(total)`. Any other column has many values per group, so it has no single answer.', explanation: 'SQLite lets you break this rule and picks an arbitrary row\'s value, which hides the bug instead of reporting it.', skills: [AGG] }),
  flashcard({ slug: 'card-inner-vs-left', front: 'What is the difference between `JOIN` (inner) and `LEFT JOIN`?', back: 'An inner join keeps only rows with a match on both sides. A `LEFT JOIN` keeps every row from the left table and fills the right table\'s columns with NULL when there is no match.', explanation: 'Use LEFT JOIN whenever "rows with nothing to join" must still appear, such as users with zero posts.', skills: [JOINS] }),
  flashcard({ slug: 'card-left-join-where-trap', front: 'Why can a `WHERE` condition on the right table turn a `LEFT JOIN` into an inner join?', back: 'Unmatched left rows have NULL in every right column, so a test like `WHERE p.published = 1` is never true for them and drops them. Put that condition in the `ON` clause instead.', explanation: 'The ON clause decides which right rows match; WHERE runs afterwards and filters the joined result.', skills: [JOINS] }),
  flashcard({ slug: 'card-update-no-where', front: 'What happens if you run an `UPDATE` or `DELETE` without a `WHERE` clause?', back: 'It applies to **every row** in the table. There is no confirmation. The WHERE clause is the blast radius of a write.', explanation: 'Check `info.changes` after a write; an unexpectedly large number is the alarm bell.' }),
  flashcard({ slug: 'card-returning', front: 'What does adding `RETURNING id, status` to an INSERT, UPDATE, or DELETE do?', back: 'The write hands back the affected rows with those columns, so you do not need a second SELECT. If no rows were affected, it returns no rows.', explanation: 'RETURNING gives you generated ids and final values from the same statement that wrote them.' }),
  flashcard({ slug: 'card-omitted-column', front: 'What value does a column get when an INSERT leaves it out of the column list?', back: 'Its `DEFAULT` if the schema declares one, otherwise NULL. If the column is `NOT NULL` with no default, the INSERT fails.', explanation: 'Defaults let callers skip columns safely; NOT NULL without a default forces them to supply a value.', skills: [SCHEMA] }),
  flashcard({ slug: 'card-integer-pk', front: 'What is special about a column declared `id INTEGER PRIMARY KEY` in SQLite?', back: 'It becomes the row\'s built-in rowid. If you insert without an id, SQLite assigns the next number automatically, and lookups by id are fast.', explanation: 'That is why INSERTs in this course usually leave `id` out and read it back from `lastInsertRowid` or RETURNING.', skills: [SCHEMA] }),
  flashcard({ slug: 'card-fk-pragma', front: 'What must every SQLite connection run before foreign keys are enforced?', back: '`PRAGMA foreign_keys = ON;`. It is off by default, and without it `REFERENCES` clauses are silently ignored.', explanation: 'Many people conclude foreign keys "do not work" in SQLite when the pragma was simply never turned on.', skills: [SCHEMA] }),
  flashcard({ slug: 'card-violation-effect', front: 'When a write violates a constraint, what is left in the table?', back: 'The statement throws and writes **nothing**. Rows that were already there are untouched; there is no half-written row to clean up.', explanation: 'Constraints are all-or-nothing per statement, which makes them a safe last line of defense.', skills: [SCHEMA] }),
  flashcard({ slug: 'card-on-delete', front: 'Name the three behaviors a foreign key can have when its parent row is deleted.', back: 'Default (no clause): the delete **throws** while children exist. `ON DELETE CASCADE`: the children are deleted too. `ON DELETE SET NULL`: the child column becomes NULL (it must be nullable).', explanation: 'Choosing CASCADE should be a deliberate decision, because one delete can remove thousands of rows.', skills: [SCHEMA] }),
  flashcard({ slug: 'card-injection', front: 'What is SQL injection, and what is the structural fix?', back: 'User data being treated as SQL code, for example by gluing it into the query string. The fix: values always travel as `?` parameters, never inside the SQL text.', explanation: 'With parameters, the database receives the code and the data separately, so input like `x\' OR \'1\'=\'1` stays a plain string.', skills: [INJ] }),
  flashcard({ slug: 'card-identifiers-not-params', front: 'Why can\'t a column name in `ORDER BY` be a `?` parameter, and what do you do instead?', back: 'The database must know the query\'s shape (its columns) to plan it, so only values can be parameters. Check a user-chosen column against a **whitelist** of allowed names.', explanation: 'Unchecked identifiers are an injection door that parameters cannot close.', skills: [INJ] }),
  flashcard({ slug: 'card-index-tradeoff', front: 'What does an index speed up, and what does it cost?', back: 'It speeds up reads that filter or sort by its columns (a SEARCH instead of a full SCAN). It costs extra storage and slows every INSERT and UPDATE, which must also update the index.', explanation: 'Index the columns your real queries use, not every column "to be safe".', skills: ['scalability'] }),
  flashcard({ slug: 'card-keyset', front: 'Why is keyset pagination faster than `OFFSET` for deep pages?', back: '`OFFSET 100000` still walks past 100,000 rows to discard them. Keyset pagination (`WHERE id > ? ORDER BY id LIMIT ?`) starts right after the last row seen, so every page costs about the same.', explanation: 'With an index on the sort key, the database jumps straight to the cursor position.', skills: ['pagination'] }),
  flashcard({ slug: 'card-transaction', front: 'What does wrapping two writes in `BEGIN` ... `COMMIT` guarantee?', back: 'Both writes happen or neither does. If anything fails, `ROLLBACK` undoes the writes made since `BEGIN`.', explanation: 'Use a transaction whenever two pieces of data must stay in step, like an order and its customer\'s total.', skills: [TX] }),
]);

// ---------------------------------------------------------------- parsons
const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order. It isolates **structure**: which clause comes first, what belongs inside a block, and where values come from. You don't have to recall syntax from scratch.

SQL is a good fit for this method because clause order is strict. \`SELECT\` comes before \`FROM\`, \`WHERE\` comes before \`GROUP BY\`, and \`ORDER BY\` and \`LIMIT\` come last. Some problems here are JavaScript that builds or runs SQL, where indentation shows nesting.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: names of users from a given country, youngest first. Scrambled:

\`\`\`sql
ORDER BY age
FROM users
SELECT name
WHERE country = ?
\`\`\`

Reasoning: every query starts with \`SELECT\` and the table follows in \`FROM\`. Row filtering (\`WHERE\`) must come before sorting (\`ORDER BY\`). So the order is SELECT, FROM, WHERE, ORDER BY.

### Common mistakes

- Putting \`ORDER BY\` before \`WHERE\`, or \`HAVING\` before \`GROUP BY\`. The written order is fixed.
- Picking a distractor that looks right but breaks a rule from the course, such as \`= NULL\` or a value glued into the SQL string.
`, [
  parsonsEx({
    slug: 'parsons-select-basic', title: 'Oldest users in a country', difficulty: 1,
    prompt: 'Arrange the lines into a query that returns `name` and `age` of the 5 oldest users whose country is given by a `?` parameter. This is the first page of results.',
    lines: ['SELECT name, age', 'FROM users', 'WHERE country = ?', 'ORDER BY age DESC', 'LIMIT 5;'],
    distractors: ['LIMIT 5 OFFSET 5;'],
    hints: ['SELECT, FROM, WHERE, ORDER BY, LIMIT.', 'The first page skips no rows.'],
    explanation: 'Clauses go in their fixed order: pick columns, name the table, filter rows, sort, then cap. `DESC` puts the oldest first. The distractor skips the first 5 rows, which would be page two.',
    skills: [INJ],
  }),
  parsonsEx({
    slug: 'parsons-page-two', title: 'Second page of products', difficulty: 1,
    prompt: 'Arrange the lines into a query for **page 2** of products sorted by price (cheapest first, ties broken by id), 10 per page.',
    lines: ['SELECT id, name, price', 'FROM products', 'ORDER BY price, id', 'LIMIT 10 OFFSET 10;'],
    distractors: ['LIMIT 10 OFFSET 20;'],
    hints: ['Page n skips (n - 1) * size rows.'],
    explanation: 'Page 2 skips one page of 10 rows, so `OFFSET 10`. Sorting by `price, id` makes ties stable, so rows never jump between pages. `OFFSET 20` would be page 3.',
    skills: ['pagination'],
  }),
  parsonsEx({
    slug: 'parsons-like-null', title: 'Desk products with a price',
    prompt: 'Arrange the lines into a query that returns names of products starting with "Desk" whose `price` is known, sorted by name.',
    lines: ['SELECT name', 'FROM products', "WHERE name LIKE 'Desk%'", '  AND price IS NOT NULL', 'ORDER BY name;'],
    distractors: ['  AND price != NULL'],
    hints: ['Which wildcard means "any characters after this"?', 'Which form actually detects NULL?'],
    explanation: '`LIKE \'Desk%\'` matches any name that starts with "Desk". `IS NOT NULL` is the only correct way to test for a missing value; `!= NULL` is NULL for every row, so the distractor would return nothing.',
  }),
  parsonsEx({
    slug: 'parsons-stock-report', title: 'Category stock report',
    prompt: 'Arrange the lines into a query that returns one row with the number of products and the total units in stock for one category (a `?` parameter).',
    lines: ['SELECT', '  COUNT(*) AS products,', '  SUM(stock) AS units', 'FROM products', 'WHERE category = ?;'],
    distractors: ['  SUM(stock) AS units,'],
    hints: ['The last column in a SELECT list has no trailing comma.'],
    explanation: 'Aggregates over the filtered rows collapse them into one result row. The comma after `products` separates the two columns, and the last column has none; the distractor\'s trailing comma would be a syntax error before `FROM`.',
    skills: [AGG],
  }),
  parsonsEx({
    slug: 'parsons-group-having', title: 'Big spenders',
    prompt: 'Arrange the lines into a query that lists each customer\'s total of **paid** orders, keeping only customers whose total is over 100, biggest first.',
    lines: ['SELECT customer, SUM(total) AS spent', 'FROM orders', "WHERE status = 'paid'", 'GROUP BY customer', 'HAVING SUM(total) > 100', 'ORDER BY spent DESC;'],
    distractors: ['WHERE SUM(total) > 100'],
    hints: ['Row filter before grouping, group filter after.', 'Aggregates cannot appear in WHERE.'],
    explanation: '`WHERE` keeps only paid rows before grouping, `GROUP BY` makes one group per customer, and `HAVING` filters the groups by their sum. The distractor puts an aggregate in WHERE, which SQLite rejects as a misuse of an aggregate.',
    skills: [AGG],
  }),
  parsonsEx({
    slug: 'parsons-inner-join', title: 'Published posts with authors',
    prompt: 'Arrange the lines into a query that returns each published post\'s title with its author\'s name, sorted by title.',
    lines: ['SELECT p.title, u.name', 'FROM posts AS p', 'JOIN users AS u', '  ON u.id = p.user_id', 'WHERE p.published = 1', 'ORDER BY p.title;'],
    distractors: ['  ON u.id = p.id'],
    hints: ['The ON clause pairs a post with the user it points to.'],
    explanation: 'The join pairs each post with the user whose `id` equals the post\'s `user_id` foreign key. The distractor matches a post id to a user id, which pairs unrelated rows. WHERE then keeps only published posts.',
    skills: [JOINS],
  }),
  parsonsEx({
    slug: 'parsons-left-join-count', title: 'Post count per user, zeros included',
    prompt: 'Arrange the lines into a query that lists every user with their number of posts (0 for users with none), most posts first, then by name.',
    lines: ['SELECT u.name, COUNT(p.id) AS posts', 'FROM users AS u', 'LEFT JOIN posts AS p', '  ON p.user_id = u.id', 'GROUP BY u.id', 'ORDER BY posts DESC, u.name;'],
    distractors: ['SELECT u.name, COUNT(*) AS posts'],
    hints: ['After a LEFT JOIN, a user with no posts still produces one row.', 'Which COUNT ignores the NULL post id?'],
    explanation: 'The LEFT JOIN keeps users without posts as one row with NULL post columns. `COUNT(p.id)` skips that NULL and reports 0. `COUNT(*)` counts the row itself and would report 1.',
    skills: [JOINS, AGG],
  }),
  parsonsEx({
    slug: 'parsons-users-without-posts', title: 'Users who never posted',
    prompt: 'Arrange the lines into a query that returns the names of users who have no posts at all.',
    lines: ['SELECT u.name', 'FROM users AS u', 'LEFT JOIN posts AS p ON p.user_id = u.id', 'WHERE p.id IS NULL;'],
    distractors: ['JOIN posts AS p ON p.user_id = u.id'],
    hints: ['An inner join can never produce a row for a user with no posts.'],
    explanation: 'The LEFT JOIN produces a row with NULL post columns exactly for users without posts, and `WHERE p.id IS NULL` keeps only those. With an inner join, those users never appear, so the query would return nothing.',
    skills: [JOINS],
  }),
  parsonsEx({
    slug: 'parsons-insert-returning', title: 'Insert a task and read it back', difficulty: 1,
    prompt: 'Arrange the lines into an INSERT that adds a task with a title and priority (two `?` parameters) and returns its generated `id`, `title`, and default `status`.',
    lines: ['INSERT INTO tasks (title, priority)', 'VALUES (?, ?)', 'RETURNING id, title, status;'],
    distractors: ['VALUES (?)'],
    hints: ['One placeholder per listed column.'],
    explanation: 'The column list names two columns, so VALUES needs two placeholders. `status` is left out, so it gets its DEFAULT, and RETURNING hands back the new row without a second query.',
  }),
  parsonsEx({
    slug: 'parsons-idempotent-update', title: 'Complete a task once',
    prompt: 'Arrange the lines into an UPDATE that marks task `?` done and sets priority to 0, but changes nothing if it is already done, and returns the changed row.',
    lines: ['UPDATE tasks', "SET status = 'done', priority = 0", 'WHERE id = ?', "  AND status <> 'done'", 'RETURNING id, status;'],
    distractors: ["  OR status <> 'done'"],
    hints: ['Both conditions must hold for the row to change.'],
    explanation: 'The extra `AND status <> \'done\'` makes a second click match zero rows, so it changes nothing and returns nothing. With `OR`, the update would hit every task that is not done.',
    skills: ['idempotency'],
  }),
  parsonsEx({
    slug: 'parsons-create-posts', title: 'Posts that follow their author',
    prompt: 'Arrange the lines into a `posts` table whose `user_id` must reference an existing user, and whose posts are deleted when their user is deleted.',
    lines: ['CREATE TABLE posts (', '  id INTEGER PRIMARY KEY,', '  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE', ');'],
    distractors: ['  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE SET NULL'],
    hints: ['The last column definition has no trailing comma.', 'Which ON DELETE action removes the children?'],
    explanation: '`ON DELETE CASCADE` deletes a user\'s posts along with the user. The distractor asks for SET NULL on a NOT NULL column, so deleting a user would fail with a NOT NULL constraint error.',
    skills: [SCHEMA],
  }),
  parsonsEx({
    slug: 'parsons-build-where', title: 'buildWhere',
    prompt: 'Arrange the lines into `buildWhere(filters)`, which turns `{ status: "todo", priority: 2 }` into `{ sql: "WHERE status = ? AND priority = ?", params: ["todo", 2] }` and returns an empty clause for `{}`.',
    lines: ['function buildWhere(filters) {', '  const keys = Object.keys(filters);', '  if (keys.length === 0) return { sql: "", params: [] };', '  const sql = "WHERE " + keys.map((k) => k + " = ?").join(" AND ");', '  return { sql, params: keys.map((k) => filters[k]) };', '}'],
    distractors: ['  const sql = "WHERE " + keys.map((k) => k + " = \'" + filters[k] + "\'").join(" AND ");'],
    hints: ['Values must never be part of the SQL text.', 'The empty case returns before any SQL is built.'],
    explanation: 'Keys come from trusted code and may appear in the SQL text; every value rides in `params` in the same order as its `?`. The distractor glues values into the string, which is exactly the SQL injection pattern.',
    skills: [INJ],
  }),
  parsonsEx({
    slug: 'parsons-safe-order', title: 'Whitelisted sort column', difficulty: 1,
    prompt: 'Arrange the lines into `orderBy(requested, allowed)`, which returns `"ORDER BY <column>"` using `requested` only if it is in `allowed`, otherwise `id`.',
    lines: ['function orderBy(requested, allowed) {', '  const column = allowed.includes(requested) ? requested : "id";', '  return "ORDER BY " + column;', '}'],
    distractors: ['  return "ORDER BY " + requested;'],
    hints: ['Use the checked value, not the raw input.'],
    explanation: 'Column names cannot be parameters, so the whitelist is the defense. Returning `column` uses the checked value; the distractor returns the raw input and skips the check entirely.',
    skills: [INJ],
  }),
  parsonsEx({
    slug: 'parsons-order-tx', title: 'Order and event in one transaction',
    prompt: 'Arrange the lines into `createOrder(db, customer, cents)`: inside one transaction, insert the order, then insert an `order_events` row that references the new order id. Roll back and rethrow on any error.',
    lines: [
      'function createOrder(db, customer, cents) {',
      '  db.exec("BEGIN");',
      '  try {',
      '    const { lastInsertRowid } = db.prepare("INSERT INTO orders (customer, total_cents) VALUES (?, ?)").run(customer, cents);',
      '    db.prepare("INSERT INTO order_events (order_id, kind) VALUES (?, \'created\')").run(lastInsertRowid);',
      '    db.exec("COMMIT");',
      '  } catch (err) {',
      '    db.exec("ROLLBACK");',
      '    throw err;',
      '  }',
      '}',
    ],
    hints: ['The event row needs the id produced by the order insert.', 'COMMIT is the last thing in the try block; ROLLBACK lives in catch.'],
    explanation: 'BEGIN opens the transaction before any write. The event insert uses `lastInsertRowid` from the order insert, so it must come second. COMMIT only runs if both succeed; otherwise catch rolls back both writes and rethrows so the caller knows.',
    skills: [TX],
  }),
  parsonsEx({
    slug: 'parsons-keyset', title: 'Keyset page, newest first',
    prompt: 'Arrange the lines into a keyset-paginated query returning the next 20 orders, newest first, after the cursor `(placed_at, id)` given as two `?` parameters.',
    lines: ['SELECT id, placed_at', 'FROM orders', 'WHERE (placed_at, id) < (?, ?)', 'ORDER BY placed_at DESC, id DESC', 'LIMIT 20;'],
    distractors: ['LIMIT 20 OFFSET ?;'],
    hints: ['Keyset pagination replaces OFFSET with a WHERE condition on the sort key.'],
    explanation: 'Newest first means descending order, so the next page holds rows strictly **less** than the cursor. Including `id` breaks ties between orders with the same timestamp. No OFFSET is needed, which is the whole point.',
    skills: ['pagination'],
  }),
]);

// ---------------------------------------------------------------- fill in
const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the query

Completion problems show a nearly finished query or function with a few blanks. They sit between reading and writing: you focus on the one decision each blank represents, such as which clause, which operator, or which keyword.

Type exactly what belongs in each blank. Extra spaces don't matter, and SQL keywords are accepted in upper or lower case.

### Worked example

\`\`\`sql
SELECT customer, COUNT(*) AS orders
FROM orders
___ customer;
\`\`\`

The query mixes a plain column (\`customer\`) with an aggregate (\`COUNT(*)\`), so it must produce one row per customer. That is \`GROUP BY\`. \`ORDER BY\` would only sort and would still collapse everything into one row.

### Common mistakes

- Typing a whole clause when the blank is one keyword.
- Reaching for \`=\` when the value is NULL. Blanks next to NULL almost always want \`IS\`.
- Forgetting that string values in SQL take single quotes.
`, [
  fillEx({
    slug: 'fill-select-from-where', title: 'The basic shape', difficulty: 1,
    prompt: 'Complete the query so it returns names and emails of users in a given country.',
    template: 'SELECT name, email\n___ users\n___ country = ?;',
    blanks: [kw('FROM'), kw('WHERE')],
    hints: ['One keyword names the table, the other filters rows.'],
    explanation: '`FROM` names the table the rows come from, and `WHERE` keeps only rows that pass the condition. The `?` keeps the country value out of the SQL text.',
  }),
  fillEx({
    slug: 'fill-newest-five', title: 'Newest five', difficulty: 1,
    prompt: 'Complete the query so it returns the 5 most recently created posts.',
    template: 'SELECT title FROM posts\nORDER BY created_at ___\n___ 5;',
    blanks: [kw('DESC'), kw('LIMIT')],
    hints: ['Newest first means the largest dates first.'],
    explanation: '`DESC` sorts from the latest date down, and `LIMIT 5` keeps the first five rows of that order. Without `DESC` you would get the oldest posts.',
  }),
  fillEx({
    slug: 'fill-offset', title: 'Page three',
    prompt: 'Complete the query for page 3 of products, 10 per page.',
    template: 'SELECT id, name FROM products\nORDER BY id\nLIMIT 10 OFFSET ___;',
    blanks: [['20']],
    hints: ['Page n skips (n - 1) * size rows.'],
    explanation: 'Page 3 skips pages 1 and 2, which is 2 * 10 = 20 rows. `OFFSET 30` would start at row 31, which is page 4.',
    skills: ['pagination'],
  }),
  fillEx({
    slug: 'fill-like-prefix', title: 'Starts with A', difficulty: 1,
    prompt: 'Complete the condition so it matches names that start with the letter A.',
    template: 'SELECT name FROM users\nWHERE name LIKE ___;',
    blanks: [["'A%'"]],
    hints: ['The pattern is a string, so it needs single quotes.', '`%` stands for any run of characters.'],
    explanation: '`\'A%\'` means "A followed by anything". Without the `%`, LIKE would only match the exact name "A".',
  }),
  fillEx({
    slug: 'fill-null-checks', title: 'Testing for NULL', difficulty: 1,
    prompt: 'Complete the query: orders that have not shipped yet, but do have a tracking email.',
    template: 'SELECT id FROM orders\nWHERE shipped_at ___ NULL\n  AND email IS ___ NULL;',
    blanks: [kw('IS'), kw('NOT')],
    hints: ['`= NULL` never matches anything.'],
    explanation: '`IS NULL` and `IS NOT NULL` are the only correct NULL tests. A comparison like `shipped_at = NULL` evaluates to NULL for every row, so WHERE would drop them all.',
  }),
  fillEx({
    slug: 'fill-in-between', title: 'A set and a range',
    prompt: 'Complete the query: products whose status is one of two values and whose price falls in a range (both ends included).',
    template: 'SELECT name FROM products\nWHERE status ___ (?, ?)\n  AND price ___ ? AND ?;',
    blanks: [kw('IN'), kw('BETWEEN')],
    hints: ['One keyword tests membership in a list; the other tests an inclusive range.'],
    explanation: '`IN (?, ?)` matches either value, and `BETWEEN ? AND ?` is shorthand for `price >= ? AND price <= ?`. Both ends of BETWEEN are included.',
  }),
  fillEx({
    slug: 'fill-aggregates', title: 'Count and average',
    prompt: 'Complete the query so it returns how many products there are and their average price rounded to 2 decimals.',
    template: 'SELECT ___(*) AS products,\n       ROUND(___(price), 2) AS avg_price\nFROM products;',
    blanks: [kw('COUNT'), kw('AVG')],
    hints: ['One aggregate counts rows; the other computes a mean.'],
    explanation: '`COUNT(*)` counts every row and `AVG(price)` averages the non-NULL prices. `ROUND(..., 2)` trims the average to two decimals for display.',
    skills: [AGG],
  }),
  fillEx({
    slug: 'fill-group-having', title: 'Group, then filter groups',
    prompt: 'Complete the query: total spent per customer, keeping only customers who spent more than 100.',
    template: 'SELECT customer, SUM(total) AS spent\nFROM orders\n___ customer\n___ SUM(total) > 100;',
    blanks: [kw('GROUP BY'), kw('HAVING')],
    hints: ['The second blank filters groups, not rows.'],
    explanation: '`GROUP BY customer` makes one group per customer so `SUM` adds up each customer\'s orders. `HAVING` filters those groups by their sum; WHERE cannot see aggregates.',
    skills: [AGG],
  }),
  fillEx({
    slug: 'fill-left-join', title: 'Keep the users with nothing',
    prompt: 'Complete the query so it returns users who have no posts.',
    template: 'SELECT u.name\nFROM users AS u\n___ JOIN posts AS p ON p.user_id = u.id\nWHERE p.id IS ___;',
    blanks: [kw('LEFT'), kw('NULL')],
    hints: ['Which join keeps left rows that have no match?', 'What value do the right-side columns hold for those rows?'],
    explanation: 'A LEFT JOIN keeps every user, filling post columns with NULL when there is no matching post. Keeping only rows where `p.id IS NULL` leaves exactly the users without posts.',
    skills: [JOINS],
  }),
  fillEx({
    slug: 'fill-insert', title: 'INSERT keywords', difficulty: 1,
    prompt: 'Complete the INSERT so it adds a task with a title and status.',
    template: 'INSERT ___ tasks (title, status)\n___ (?, ?);',
    blanks: [kw('INTO'), kw('VALUES')],
    hints: ['INSERT ... INTO a table, then the values to add.'],
    explanation: '`INSERT INTO tasks (...)` names the table and columns, and `VALUES (?, ?)` supplies one placeholder per column, bound in the same order.',
  }),
  fillEx({
    slug: 'fill-update', title: 'UPDATE keywords', difficulty: 1,
    prompt: 'Complete the UPDATE so it changes the status of exactly one task.',
    template: 'UPDATE tasks\n___ status = ?\n___ id = ?;',
    blanks: [kw('SET'), kw('WHERE')],
    hints: ['Without the second keyword, every row changes.'],
    explanation: '`SET` lists the columns to change and `WHERE id = ?` limits the change to one row. Leaving out WHERE would update the whole table.',
  }),
  fillEx({
    slug: 'fill-returning', title: 'Delete and report', difficulty: 1,
    prompt: 'Complete the DELETE so it hands back the id and title of every row it removed.',
    template: 'DELETE FROM tasks\nWHERE status = ?\n___ id, title;',
    blanks: [kw('RETURNING')],
    hints: ['One keyword turns a write into a write that also reads.'],
    explanation: '`RETURNING id, title` makes the DELETE return the removed rows, so you can show the user what was deleted without a separate SELECT before it.',
  }),
  fillEx({
    slug: 'fill-schema', title: 'Keys, uniqueness, defaults',
    prompt: 'Complete the table: `id` is the auto-assigned key, `email` may not repeat, and `role` falls back to `member`.',
    template: "CREATE TABLE users (\n  id INTEGER ___ KEY,\n  email TEXT NOT NULL ___,\n  role TEXT NOT NULL ___ 'member'\n);",
    blanks: [kw('PRIMARY'), kw('UNIQUE'), kw('DEFAULT')],
    hints: ['These three are column constraints from the schema lesson.'],
    explanation: '`INTEGER PRIMARY KEY` makes `id` the auto-assigned rowid, `UNIQUE` rejects a second row with the same email, and `DEFAULT \'member\'` fills `role` when an INSERT leaves it out.',
    skills: [SCHEMA],
  }),
  fillEx({
    slug: 'fill-fk-cascade', title: 'Foreign keys that work',
    prompt: 'Make deleting a user delete their comments, and turn foreign key enforcement on for the connection.',
    template: 'PRAGMA ___ = ON;\n\nCREATE TABLE comments (\n  id INTEGER PRIMARY KEY,\n  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE ___\n);',
    blanks: [['foreign_keys'], kw('CASCADE')],
    hints: ['SQLite ignores REFERENCES until a pragma turns it on.'],
    explanation: '`PRAGMA foreign_keys = ON` makes SQLite enforce REFERENCES on this connection. `ON DELETE CASCADE` deletes a user\'s comments when the user row is deleted.',
    skills: [SCHEMA],
  }),
  fillEx({
    slug: 'fill-build-in', title: 'buildIn',
    prompt: 'Complete `buildIn` so `buildIn("status", ["todo", "doing"])` returns `{ sql: "status IN (?, ?)", params: ["todo", "doing"] }`.',
    template: 'function buildIn(column, values) {\n  const sql = column + " IN (" + values.map(() => ___).join(", ") + ")";\n  return { sql, params: ___ };\n}',
    blanks: [['"?"', "'?'"], ['values', '[...values]']],
    hints: ['Each value becomes one placeholder in the SQL text.', 'The values themselves travel separately.'],
    explanation: 'Mapping every value to `"?"` produces one placeholder per value, and the values go in `params` in the same order. No user value ever touches the SQL string.',
    skills: [INJ],
  }),
  fillEx({
    slug: 'fill-transaction', title: 'All or nothing',
    prompt: 'Complete the transaction so both writes happen or neither does.',
    template: 'db.exec("___");\ntry {\n  insertOrder.run(customer, cents);\n  bumpStats.run(cents, customer);\n  db.exec("___");\n} catch (err) {\n  db.exec("___");\n  throw err;\n}',
    blanks: [kw('BEGIN'), kw('COMMIT'), kw('ROLLBACK')],
    hints: ['Open, make permanent, undo.'],
    explanation: '`BEGIN` opens the transaction, `COMMIT` makes both writes permanent together, and `ROLLBACK` in the catch block undoes any partial work before the error is rethrown.',
    skills: [TX],
  }),
  fillEx({
    slug: 'fill-vocab-filtering', title: 'Filtering vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Rows are filtered before grouping by the ___ clause, and groups are filtered after grouping by the ___ clause. A missing or unknown value in SQL is called ___.',
    blanks: [['where'], ['having'], ['null']],
    hints: ['These come from the filtering and grouping lessons.'],
    explanation: 'WHERE runs on rows, HAVING runs on groups and can test aggregates. NULL represents an unknown value, which is why it needs `IS NULL` rather than `=`.',
    skills: [AGG],
  }),
  fillEx({
    slug: 'fill-vocab-joins', title: 'Join vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'An ___ join keeps only rows that match on both sides. A ___ join keeps every row from the first table and fills the other side with NULL. The condition that pairs rows goes in the ___ clause.',
    blanks: [['inner'], ['left'], ['on']],
    hints: ['These come from the joins lesson.'],
    explanation: 'Inner joins drop unmatched rows, left joins keep them with NULLs, and the ON clause holds the pairing condition, usually a foreign key equal to a primary key.',
    skills: [JOINS],
  }),
  fillEx({
    slug: 'fill-vocab-integrity', title: 'Integrity vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Turning user data into SQL code is called SQL ___. A rule the database checks on every write, such as UNIQUE or CHECK, is a ___. A column that points at another table\'s primary key is a ___ key.',
    blanks: [['injection'], ['constraint'], ['foreign']],
    hints: ['These come from the constraints and query-building lessons.'],
    explanation: 'Injection happens when values are glued into SQL text instead of bound as parameters. Constraints reject bad writes at the database. Foreign keys link child rows to parent rows.',
    skills: [INJ],
  }),
  fillEx({
    slug: 'fill-vocab-scale', title: 'Scale vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A sorted structure that lets the database find matching rows without reading them all is an ___. Reading every row of a table is a full table ___. The delay before a replica sees a write is replication ___.',
    blanks: [['index'], ['scan'], ['lag']],
    hints: ['These come from the systems view lesson.'],
    explanation: 'An index turns a SCAN into a SEARCH in the query plan. Replicas apply writes after the primary does, and that delay is replication lag, which is why read-your-writes routing exists.',
    skills: ['scalability'],
  }),
]);

// ---------------------------------------------------------------- spot the bug
const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a description of how it misbehaves: the rows it returns, the error it throws, or the data it damages. Read the query, trace it against the symptom, and click the line that causes the bug. Some snippets are plain SQL; others are the JavaScript that builds or runs it.

Locating a fault quickly is a separate skill from writing a query. Database bugs are often silent: a query that returns the wrong rows does not throw, so you have to reason from the symptom.

### Worked example

\`\`\`sql
SELECT u.name, COUNT(p.id) AS posts
FROM users AS u
LEFT JOIN posts AS p ON p.user_id = u.id
WHERE p.published = 1
GROUP BY u.id;
\`\`\`

Symptom: users with no published posts are missing, though the report should show them with 0. Trace a user with no posts: the LEFT JOIN gives one row with NULL post columns. Then \`WHERE p.published = 1\` tests NULL, which is not true, so the row is dropped. The bug is line 4. The condition belongs in the \`ON\` clause.

### Common mistakes

- Clicking the line where the wrong value *shows up*, such as the SELECT list, instead of the line that *causes* it.
- Assuming a query is right because it runs. Most SQL bugs return wrong rows without any error.
`, [
  spotEx({
    slug: 'spot-null-equals', title: 'No missing emails?', difficulty: 1,
    prompt: 'Two users have no email (the column is NULL), but this query returns zero rows. Click the buggy line.',
    code: code`
      SELECT name
      FROM users
      WHERE email = NULL;`,
    bugLines: [3],
    hints: ['What does any `=` comparison with NULL evaluate to?'],
    explanation: '`email = NULL` evaluates to NULL (unknown) for every row, and WHERE only keeps rows where the condition is true. Line 3 should be `WHERE email IS NULL`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-clause-order', title: 'Syntax error near WHERE', difficulty: 1,
    prompt: 'This query fails with `near "WHERE": syntax error`. Click the buggy lines.',
    code: code`
      SELECT name
      FROM users
      ORDER BY age
      WHERE country = 'CA';`,
    bugLines: [3, 4],
    hints: ['Clauses must be written in a fixed order.', 'Two lines need to trade places.'],
    explanation: 'WHERE must come before ORDER BY. Swapping lines 3 and 4 gives the valid order SELECT, FROM, WHERE, ORDER BY. Adding the semicolon to the new last line completes it.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-order-direction', title: 'Oldest news first', difficulty: 1,
    prompt: 'The home page should show the 5 newest posts, but it shows the 5 oldest. Click the buggy line.',
    code: code`
      SELECT title, created_at
      FROM posts
      ORDER BY created_at
      LIMIT 5;`,
    bugLines: [3],
    hints: ['What direction does ORDER BY use when you do not say?'],
    explanation: 'ORDER BY sorts ascending by default, so the earliest dates come first and LIMIT keeps those. Line 3 needs `ORDER BY created_at DESC`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-page-offset', title: 'Page 3 shows page 4',
    prompt: 'With 10 rows per page, the "page 3" request returns rows 31 to 40. Click the buggy line.',
    code: code`
      SELECT id, name
      FROM products
      ORDER BY id
      LIMIT 10 OFFSET 30;`,
    bugLines: [4],
    hints: ['How many rows come before page 3?'],
    explanation: 'Page 3 skips pages 1 and 2, which is (3 - 1) * 10 = 20 rows. `OFFSET 30` skips three pages, so line 4 should use `OFFSET 20`.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-and-or-precedence', title: 'Minors in the adult list',
    prompt: 'The goal is adults (18+) from Canada or the US. The result includes a 15-year-old from Canada. Click the buggy line.',
    code: code`
      SELECT name, age
      FROM users
      WHERE country = 'CA' OR country = 'US' AND age >= 18
      ORDER BY name;`,
    bugLines: [3],
    hints: ['AND binds tighter than OR.'],
    explanation: 'AND is evaluated before OR, so line 3 means `country = \'CA\' OR (country = \'US\' AND age >= 18)`: every Canadian passes regardless of age. Parentheses fix it: `WHERE (country = \'CA\' OR country = \'US\') AND age >= 18`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-count-column', title: 'Orders undercounted',
    prompt: 'The table has 12 orders, but the "total orders" figure says 7. Revenue is correct. Five orders have no coupon (NULL). Click the buggy line.',
    code: code`
      SELECT COUNT(coupon) AS total_orders,
             SUM(total) AS revenue
      FROM orders;`,
    bugLines: [1],
    hints: ['What does COUNT(column) skip?'],
    explanation: '`COUNT(coupon)` counts only rows where `coupon` is not NULL. To count every row, line 1 should use `COUNT(*)`.',
    skills: ['debugging', AGG],
  }),
  spotEx({
    slug: 'spot-aggregate-in-where', title: 'Misuse of aggregate',
    prompt: 'This query fails with `misuse of aggregate: SUM()`. The goal is customers whose orders add up to more than 100. Click the buggy line.',
    code: code`
      SELECT customer, SUM(total) AS spent
      FROM orders
      WHERE SUM(total) > 100
      GROUP BY customer;`,
    bugLines: [3],
    hints: ['When does WHERE run compared with grouping?'],
    explanation: 'WHERE filters rows before any grouping, so no sum exists yet. The condition must move out of line 3 into a `HAVING SUM(total) > 100` clause after `GROUP BY`.',
    skills: ['debugging', AGG],
  }),
  spotEx({
    slug: 'spot-group-wrong-column', title: 'Revenue per status',
    prompt: 'The report should have one row per customer, but it has one row per order status, with a customer name picked seemingly at random. Click the buggy line.',
    code: code`
      SELECT customer, SUM(total) AS revenue
      FROM orders
      GROUP BY status
      ORDER BY revenue DESC;`,
    bugLines: [3],
    hints: ['The GROUP BY column decides what one output row represents.'],
    explanation: 'Line 3 groups by `status`, so there is one row per status, and `customer` is not grouped, so SQLite shows an arbitrary one. Grouping by `customer` gives one row per customer.',
    skills: ['debugging', AGG],
  }),
  spotEx({
    slug: 'spot-left-join-where-trap', title: 'Users without published posts vanish',
    prompt: 'This should list every user with their count of published posts (0 if none). Users with no published posts are missing entirely. Click the buggy line.',
    code: code`
      SELECT u.name, COUNT(p.id) AS published
      FROM users AS u
      LEFT JOIN posts AS p ON p.user_id = u.id
      WHERE p.published = 1
      GROUP BY u.id;`,
    bugLines: [4],
    hints: ['What is `p.published` for a user with no matching post?'],
    explanation: 'Unmatched users have NULL in every `p` column, so line 4 drops them, and users with only drafts lose all their rows too. Moving the test into the join, `ON p.user_id = u.id AND p.published = 1`, keeps every user.',
    skills: ['debugging', JOINS],
  }),
  spotEx({
    slug: 'spot-zero-post-users', title: 'Zero counts missing',
    prompt: 'The report should list every user with their post count, showing 0 for users with none. Cy has no posts and is missing from the output. Fixing only that would show Cy with a count of 1. Click the buggy lines.',
    code: code`
      SELECT u.name, COUNT(*) AS posts
      FROM users AS u
      JOIN posts AS p ON p.user_id = u.id
      GROUP BY u.id;`,
    bugLines: [1, 3],
    hints: ['Which join keeps users with no posts?', 'After that join, which COUNT ignores the empty post columns?'],
    explanation: 'The inner join on line 3 drops users without posts; it must be a `LEFT JOIN`. Once Cy appears, she has one row with NULL post columns, and `COUNT(*)` on line 1 counts it as 1. `COUNT(p.id)` skips the NULL and gives 0.',
    skills: ['debugging', JOINS],
  }),
  spotEx({
    slug: 'spot-join-on-wrong', title: 'Posts with the wrong authors',
    prompt: 'Post 3 was written by Ada (user 1), but the listing shows it under user 3. Click the buggy line.',
    code: code`
      SELECT p.title, u.name
      FROM posts AS p
      JOIN users AS u ON u.id = p.id
      ORDER BY p.title;`,
    bugLines: [3],
    hints: ['Which column on a post points at its author?'],
    explanation: 'Line 3 pairs a post with the user whose id equals the **post\'s** id. The author link is the foreign key: `ON u.id = p.user_id`.',
    skills: ['debugging', JOINS],
  }),
  spotEx({
    slug: 'spot-update-no-where', title: 'Every task completed',
    prompt: '`completeTask(db, 7)` marks all 12 tasks done, and `info.changes` is 12. Click the buggy line.',
    code: code`
      function completeTask(db, id) {
        const sql = "UPDATE tasks SET status = 'done'";
        return db.prepare(sql).run();
      }`,
    bugLines: [2],
    hints: ['The function receives `id`. Is it used anywhere?'],
    explanation: 'The UPDATE on line 2 has no WHERE clause, so it applies to every row. It should be `UPDATE tasks SET status = \'done\' WHERE id = ?` with `run(id)` on line 3. Line 2 is where the blast radius is set.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-insert-count-mismatch', title: '2 values for 3 columns',
    prompt: '`addTask(db, { title: "Ship", status: "todo", priority: 2 })` throws `2 values for 3 columns`. Click the buggy line.',
    code: code`
      function addTask(db, task) {
        const sql = "INSERT INTO tasks (title, status, priority) VALUES (?, ?)";
        return db.prepare(sql).run(task.title, task.status, task.priority);
      }`,
    bugLines: [2],
    hints: ['Count the columns and the placeholders.'],
    explanation: 'The column list names three columns but VALUES has two placeholders. Line 2 needs `VALUES (?, ?, ?)`, one per column, matching the three arguments on line 3.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-missing-fk', title: 'Orphan posts accepted',
    prompt: 'With `PRAGMA foreign_keys = ON`, inserting a post with `user_id = 999` (no such user) still succeeds. Click the buggy line.',
    code: code`
      CREATE TABLE posts (
        id INTEGER PRIMARY KEY,
        user_id INTEGER NOT NULL,
        title TEXT NOT NULL
      );`,
    bugLines: [3],
    hints: ['What tells the database that `user_id` must match a user?'],
    explanation: 'Line 3 declares `user_id` as a plain integer, so nothing links it to `users`. Adding `REFERENCES users(id)` makes the database reject ids that do not exist.',
    skills: ['debugging', SCHEMA],
  }),
  spotEx({
    slug: 'spot-set-null-not-null', title: 'Cannot delete a user',
    prompt: 'Deleting a user who has comments fails with `NOT NULL constraint failed: comments.user_id`. The intent was to keep the comments as anonymous. Click the buggy line.',
    code: code`
      CREATE TABLE comments (
        id INTEGER PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE SET NULL,
        body TEXT NOT NULL
      );`,
    bugLines: [3],
    hints: ['What value does SET NULL try to write, and what does the column allow?'],
    explanation: '`ON DELETE SET NULL` writes NULL into `user_id`, but line 3 also declares it `NOT NULL`, so the delete is rejected. Dropping `NOT NULL` from `user_id` lets comments become anonymous.',
    skills: ['debugging', SCHEMA],
  }),
  spotEx({
    slug: 'spot-check-reversed', title: 'Valid events rejected',
    prompt: 'Inserting an event from 09:00 to 10:00 fails with `CHECK constraint failed`, while an event that ends before it starts is accepted. Click the buggy line.',
    code: code`
      CREATE TABLE events (
        id INTEGER PRIMARY KEY,
        starts_at TEXT NOT NULL,
        ends_at TEXT NOT NULL,
        CHECK (starts_at > ends_at)
      );`,
    bugLines: [5],
    hints: ['Read the CHECK as a sentence. Is it the rule you want?'],
    explanation: 'The CHECK on line 5 requires the start to be after the end, the opposite of the rule. It should be `CHECK (ends_at > starts_at)`.',
    skills: ['debugging', SCHEMA],
  }),
  spotEx({
    slug: 'spot-sql-injection', title: 'Every task leaks',
    prompt: '`findByStatus(db, "x\' OR \'1\'=\'1")` returns every task in the table. Click the buggy line.',
    code: code`
      function findByStatus(db, status) {
        const sql = "SELECT * FROM tasks WHERE status = '" + status + "'";
        return db.prepare(sql).all();
      }`,
    bugLines: [2],
    hints: ['Where does the user\'s text end up?'],
    explanation: 'Line 2 glues user input into the SQL text, so the input\'s quotes rewrite the WHERE clause into something always true. Use `WHERE status = ?` and pass `status` to `all(status)`.',
    skills: ['debugging', INJ],
  }),
  spotEx({
    slug: 'spot-order-by-unchecked', title: 'The whitelist that does nothing',
    prompt: '`orderClause("id; DROP TABLE tasks")` returns `"ORDER BY id; DROP TABLE tasks"`. Click the buggy line.',
    code: code`
      function orderClause(sort) {
        const allowed = ["id", "title", "priority"];
        const column = allowed.includes(sort) ? sort : "id";
        return "ORDER BY " + sort;
      }`,
    bugLines: [4],
    hints: ['The check computes a safe value. Is that value used?'],
    explanation: 'Line 3 correctly picks a whitelisted `column`, but line 4 appends the raw `sort` input instead. Returning `"ORDER BY " + column` makes the whitelist effective.',
    skills: ['debugging', INJ],
  }),
  spotEx({
    slug: 'spot-escape-like-order', title: 'Double-escaped percent',
    prompt: 'This version escapes `%` and backslashes for a LIKE search. `escapeLike("50%")` should return `50\\%` (one backslash), but it returns `50\\\\%` (two). Click the buggy lines.',
    code: code`
      function escapeLike(term) {
        return term
          .replaceAll("%", "\\\\%")
          .replaceAll("\\\\", "\\\\\\\\");
      }`,
    bugLines: [3, 4],
    hints: ['The second replacement also sees the backslash the first one added.', 'Which escape must run first?'],
    explanation: 'Line 3 adds a backslash before `%`, then line 4 doubles every backslash, including the one just added. Escaping backslashes must happen first, so lines 3 and 4 swap.',
    skills: ['debugging', INJ],
  }),
  spotEx({
    slug: 'spot-update-param-order', title: 'Status set to 7',
    prompt: 'Running the result of `buildUpdate("tasks", { status: "done" }, 7)` changes no rows, because it looks for the row whose id is `"done"` and would set status to 7. Click the buggy line.',
    code: code`
      function buildUpdate(table, changes, id) {
        const keys = Object.keys(changes);
        const sql = "UPDATE " + table + " SET " + keys.map((k) => k + " = ?").join(", ") + " WHERE id = ?";
        return { sql, params: [id, ...keys.map((k) => changes[k])] };
      }`,
    bugLines: [4],
    hints: ['Parameters bind to placeholders from left to right.'],
    explanation: 'The SET placeholders come first in the SQL and the id placeholder is last, so `params` must follow that order: `[...keys.map((k) => changes[k]), id]`. Line 4 puts the id first.',
    skills: ['debugging', INJ],
  }),
  spotEx({
    slug: 'spot-keyset-direction', title: 'Page two goes backwards',
    prompt: 'In a newest-first feed, requesting the page after cursor `(\'2026-03-10\', 41)` returns orders **newer** than the ones already shown. Click the buggy line.',
    code: code`
      SELECT id, placed_at
      FROM orders
      WHERE (placed_at, id) > (?, ?)
      ORDER BY placed_at DESC, id DESC
      LIMIT 20;`,
    bugLines: [3],
    hints: ['In descending order, the next page holds smaller values.'],
    explanation: 'The feed is sorted descending, so rows after the cursor are strictly less than it. Line 3 uses `>`, which selects rows before the cursor. It should be `(placed_at, id) < (?, ?)`.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-transaction-no-rollback', title: 'Stuck in a transaction',
    prompt: 'After one `recordOrder` call fails on its second insert, the order row from the first insert is still visible on this connection, and the next call fails with `cannot start a transaction within a transaction`. Click the buggy line.',
    code: code`
      function recordOrder(db, order) {
        db.exec("BEGIN");
        try {
          insertOrder.run(order.customer, order.cents);
          bumpStats.run(order.cents, order.customer);
          db.exec("COMMIT");
        } catch (err) {
          throw err;
        }
      }`,
    bugLines: [8],
    hints: ['When the try block fails, who ends the open transaction?'],
    explanation: 'When an insert throws, COMMIT never runs and the catch block on line 8 rethrows without ending the transaction. The first insert stays pending and the connection stays inside the transaction. Line 8 must run `db.exec("ROLLBACK")` before rethrowing.',
    skills: ['debugging', TX],
  }),
]);

// ---------------------------------------------------------------- matching
const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a clause and its job, an expression and its result, a requirement and the tool that meets it. Seeing related concepts side by side helps you tell apart things that are easy to confuse, such as \`WHERE\` and \`HAVING\`, or \`COUNT(*)\` and \`COUNT(column)\`.

### Worked example

Match each pattern with what it finds: \`LIKE 'a%'\` → starts with a; \`LIKE '%a'\` → ends with a; \`LIKE '%a%'\` → contains a.
Start with the pairs you are sure of. Each one you place narrows the remaining choices.

### Common mistakes

- Guessing early. Do the pairs you are sure of first, then reason about the rest.
- Matching on a familiar word instead of the meaning. Read the whole right-hand item before you pick it.
`, [
  matchEx({
    slug: 'match-clauses-js', title: 'SQL clauses as JavaScript',
    prompt: 'Match each SQL clause with the JavaScript step it resembles.',
    pairs: [['`WHERE`', 'filter: keep rows that pass a test'], ['`SELECT name, price`', 'map: reshape each row'], ['`GROUP BY customer`', 'bucket rows into an object by key'], ['`ORDER BY`', 'sort a copy of the array'], ['`LIMIT 5`', 'slice(0, 5)']],
    explanation: 'Each clause is a familiar step in a data pipeline. WHERE filters, the SELECT list maps, GROUP BY buckets rows by a key, ORDER BY sorts, and LIMIT keeps a slice of the front.',
    skills: ['data-transformation'],
  }),
  matchEx({
    slug: 'match-logical-order', title: 'The order the database runs clauses', difficulty: 2,
    prompt: 'The database logically evaluates a query in a different order than it is written. Match each clause with its step.',
    pairs: [['`FROM` (and joins)', 'step 1'], ['`WHERE`', 'step 2'], ['`GROUP BY`', 'step 3'], ['`HAVING`', 'step 4'], ['`SELECT` list', 'step 5'], ['`ORDER BY`', 'step 6']],
    hints: ['You need rows before you can filter them, and groups before you can filter groups.'],
    explanation: 'Rows come from FROM, WHERE filters them, GROUP BY groups them, HAVING filters groups, the SELECT list computes output columns, and ORDER BY sorts the result. That is why ORDER BY can use a SELECT alias but WHERE cannot use an aggregate.',
    skills: [AGG],
  }),
  matchEx({
    slug: 'match-filter-operators', title: 'Filter operators',
    prompt: 'Match each condition with what it matches.',
    pairs: [["`name LIKE 'a%'`", 'starts with a'], ["`name LIKE '%a'`", 'ends with a'], ["`status IN ('todo', 'doing')`", 'equals one value from a list'], ['`price BETWEEN 10 AND 20`', 'from 10 to 20, both included'], ['`phone IS NULL`', 'has no value at all']],
    explanation: 'LIKE uses `%` for any run of characters, so its position decides prefix or suffix. IN tests list membership, BETWEEN is an inclusive range, and IS NULL is the only correct test for a missing value.',
  }),
  matchEx({
    slug: 'match-aggregates', title: 'Aggregate functions',
    prompt: 'Match each aggregate with what it returns.',
    pairs: [['`COUNT(*)`', 'number of rows'], ['`COUNT(phone)`', 'number of rows where phone is not NULL'], ['`COUNT(DISTINCT customer)`', 'number of different customers'], ['`SUM(total)`', 'total of all non-NULL values'], ['`AVG(total)`', 'mean of the non-NULL values'], ['`MAX(placed_at)`', 'the latest date']],
    explanation: 'COUNT has three forms: rows, non-NULL values, and distinct values. SUM and AVG skip NULLs, and MAX on ISO date strings returns the latest date because they sort as text in date order.',
    skills: [AGG],
  }),
  matchEx({
    slug: 'match-null-results', title: 'NULL results', difficulty: 2,
    prompt: 'Match each expression with its result in SQLite.',
    pairs: [['`NULL = NULL`', 'NULL (unknown)'], ['`NULL IS NULL`', '1 (true)'], ['`COUNT(*)` over zero rows', '0'], ['`SUM(total)` over zero rows', 'NULL, not 0'], ['`AVG(x)` over 2, NULL, 4', '3'], ['`COALESCE(NULL, 0)`', '0, the first non-NULL argument']],
    hints: ['Aggregates skip NULLs; comparisons with NULL are unknown.'],
    explanation: 'Comparing NULL with `=` is unknown even against another NULL, while IS NULL gives a real true. COUNT returns 0 on no rows but SUM returns NULL, which COALESCE can replace. AVG skips the NULL and averages 2 and 4.',
    skills: [AGG],
  }),
  matchEx({
    slug: 'match-join-shapes', title: 'Join shapes', difficulty: 2,
    prompt: 'Match each join pattern with the rows it produces.',
    pairs: [['`JOIN ... ON`', 'only pairs that match on both sides'], ['`LEFT JOIN ... ON`', 'every left row, NULLs where nothing matched'], ['`LEFT JOIN ... WHERE p.id IS NULL`', 'left rows that have no match at all'], ['extra test in a LEFT JOIN `ON` clause', 'limits which right rows match but keeps all left rows'], ['extra test on right columns in `WHERE`', 'drops unmatched left rows, like an inner join']],
    hints: ['ON decides matching; WHERE filters the joined result afterwards.'],
    explanation: 'An inner join keeps only matches, and a LEFT JOIN keeps every left row. Filtering for a NULL right id finds the unmatched rows. A condition in ON narrows the matches without dropping left rows, while the same condition in WHERE removes the NULL rows.',
    skills: [JOINS],
  }),
  matchEx({
    slug: 'match-write-statements', title: 'Writing data',
    prompt: 'Match each statement or result with what it does.',
    pairs: [['`INSERT INTO ... VALUES`', 'adds new rows'], ['`UPDATE ... SET ... WHERE`', 'changes columns of matching rows'], ['`DELETE FROM ... WHERE`', 'removes matching rows'], ['`RETURNING id`', 'hands back the affected rows'], ['`info.changes` from `.run()`', 'how many rows the write touched'], ['`info.lastInsertRowid`', 'the id of the newly inserted row']],
    explanation: 'The three write statements add, change, and remove rows. RETURNING makes a write also read. The `.run()` result reports how many rows changed and the id of the last inserted row.',
  }),
  matchEx({
    slug: 'match-constraints', title: 'Column constraints',
    prompt: 'Match each constraint with the rule it enforces.',
    pairs: [['`PRIMARY KEY`', 'identifies each row; one per table'], ['`NOT NULL`', 'a value is required'], ['`UNIQUE`', 'no two rows may share the value'], ['`DEFAULT 0`', 'used when an INSERT leaves the column out'], ['`CHECK (qty >= 0)`', 'every value must pass a condition'], ['`REFERENCES users(id)`', 'the value must exist in another table']],
    explanation: 'Each constraint is a rule the database checks on every INSERT and UPDATE. DEFAULT is the exception: it does not reject anything, it fills in a value when none is given.',
    skills: [SCHEMA],
  }),
  matchEx({
    slug: 'match-on-delete', title: 'When the parent is deleted',
    prompt: 'A comment references a user. Match each foreign key declaration with what happens when that user is deleted.',
    pairs: [['`REFERENCES users(id)` with no action', 'the delete fails while comments exist'], ['`ON DELETE CASCADE`', 'the comments are deleted too'], ['`ON DELETE SET NULL`', 'the comments stay, with user_id set to NULL'], ['foreign keys pragma left off', 'the delete succeeds and leaves orphan comments']],
    explanation: 'The default blocks deleting a referenced parent. CASCADE removes children, and SET NULL keeps them anonymously. Without `PRAGMA foreign_keys = ON`, SQLite ignores the reference and orphans the comments.',
    skills: [SCHEMA],
  }),
  matchEx({
    slug: 'match-column-types', title: 'Choosing column types',
    prompt: 'Match each piece of data with the column definition used in this course.',
    pairs: [['row identifier', 'INTEGER PRIMARY KEY'], ['a price', 'INTEGER number of cents'], ['a task title', 'TEXT NOT NULL'], ['when the row was created', "TEXT in ISO 8601 form, like '2026-03-10'"], ['an is_done flag', 'INTEGER that is 0 or 1']],
    hints: ['SQLite has no separate money, date, or boolean types.'],
    explanation: 'Money is stored as integer cents so arithmetic is exact. SQLite has no date or boolean type, so dates are ISO text, which sorts correctly, and flags are 0 or 1 integers.',
    skills: [SCHEMA],
  }),
  matchEx({
    slug: 'match-safe-sql', title: 'Handling untrusted input', difficulty: 2,
    prompt: 'Match each kind of input with the safe way to use it in a query.',
    pairs: [['a value typed by the user', 'bind it as a ? parameter'], ['a sort column from the query string', 'check it against a whitelist'], ['a search term inside LIKE', 'escape % and _, then bind it'], ['a column named with a reserved word', 'wrap it in double quotes'], ['an empty list for IN', 'use the condition 1 = 0']],
    hints: ['Only values can be parameters.'],
    explanation: 'Values always travel as parameters. Identifiers cannot, so they are whitelisted or quoted. LIKE wildcards in user text are not injection but would corrupt the search, and an empty IN list is invalid SQL, so `1 = 0` stands in for "matches nothing".',
    skills: [INJ],
  }),
  matchEx({
    slug: 'match-scale-tools', title: 'Tools for scale', difficulty: 2,
    prompt: 'Match each technique with the problem it solves.',
    pairs: [['an index on the filtered column', 'avoids reading every row'], ['keyset pagination', 'deep pages cost the same as page 1'], ['a transaction', 'two writes succeed or fail together'], ['read replicas', 'spread read traffic across copies'], ['read-your-writes routing', 'a user always sees their own latest save'], ['a precomputed summary row', 'dashboards skip a big GROUP BY']],
    explanation: 'Indexes and keyset pagination keep reads fast as tables grow. Transactions keep related writes consistent. Replicas add read capacity but lag behind, which read-your-writes routing handles. Summary rows trade extra write work for cheap reads.',
    skills: ['scalability'],
  }),
]);

// ---------------------------------------------------------------- worked examples
const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem. It works best when you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively.

### Worked example

Every exercise in this lesson is a worked example. For each one:

1. Read the step and the data it describes.
2. Answer the checkpoint: what will the query return, or what should the next change be?
3. Lock it in, then compare with the next step.

For instance, a step might show a LEFT JOIN with \`COUNT(*)\` and ask what a user with no posts gets. Commit to "0" or "1" before you look. The next step explains why the answer is 1.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Reading the final query only. The value is in the wrong turns along the way, because those are the bugs you will write yourself.
`, [
  stepsEx({
    slug: 'worked-cheapest-in-stock', title: 'Three cheapest products in stock', difficulty: 1,
    prompt: 'Goal: return the `name` and `price` of the 3 cheapest products that have stock left.',
    steps: [
      { text: 'Start from the table and drop products with nothing in stock: `SELECT name, price FROM products WHERE stock > 0`.',
        question: 'Which clause puts the cheapest products first?', options: ['`ORDER BY price`', '`ORDER BY price DESC`', '`GROUP BY price`'], answer: 0 },
      { text: '`ORDER BY price` sorts ascending by default, so the cheapest come first. Two products cost the same, so add a tie-breaker: `ORDER BY price, id`. That keeps the result stable.',
        question: 'How do you keep only three rows, and where does it go?', options: ['`LIMIT 3`, at the very end', '`LIMIT 3`, right after FROM', '`WHERE id <= 3`'], answer: 0 },
      { text: 'Final query:\n\n```sql\nSELECT name, price\nFROM products\nWHERE stock > 0\nORDER BY price, id\nLIMIT 3;\n```\n\nFilter, sort, then cap. `WHERE id <= 3` would keep the first three ids, which has nothing to do with price.' },
    ],
    hints: ['Filter first, then sort, then cap.'],
    explanation: 'The clauses run as a pipeline: WHERE removes out-of-stock rows, ORDER BY sorts the rest by price with a stable tie-breaker, and LIMIT keeps the first three of that order.',
  }),
  stepsEx({
    slug: 'worked-missing-phones', title: 'Counting missing phone numbers',
    prompt: 'Goal: the `customers` table has 10 rows, and 3 have no phone number (NULL). Write a query that returns how many customers are missing a phone.',
    steps: [
      { text: 'First try: `SELECT COUNT(*) FROM customers WHERE phone = NULL;`.',
        question: 'What does this return?', options: ['0', '3', '10'], answer: 0 },
      { text: 'It returns 0. `phone = NULL` is NULL (unknown) for every row, so WHERE keeps nothing. Switch to `WHERE phone IS NULL`. Now someone suggests counting the column instead: `SELECT COUNT(phone) FROM customers WHERE phone IS NULL;`.',
        question: 'What does that version return?', options: ['0', '3'], answer: 0 },
      { text: 'Still 0. `COUNT(phone)` counts only non-NULL phones, and every row that passed the filter has a NULL phone. Count rows with `COUNT(*)` instead.',
        question: 'Without any WHERE clause, which expression counts customers who **have** a phone?', options: ['`COUNT(phone)`', '`COUNT(*)`'], answer: 0 },
      { text: 'Final query:\n\n```sql\nSELECT COUNT(*) AS missing\nFROM customers\nWHERE phone IS NULL;\n```\n\nIt returns 3. Over the whole table, `COUNT(phone)` returns 7 and `COUNT(*)` returns 10, so `COUNT(*) - COUNT(phone)` is another way to get 3.' },
    ],
    hints: ['Two different NULL rules are at work: comparisons and COUNT.'],
    explanation: 'NULL needs `IS NULL` because `=` with NULL is never true. COUNT(column) skips NULLs, so it is the right tool for counting present values and the wrong one for counting missing ones.',
    skills: [AGG],
  }),
  stepsEx({
    slug: 'worked-big-spenders', title: 'Customers who spent over 100',
    prompt: 'Goal: list customers whose **paid** orders add up to more than 100, biggest spender first.',
    steps: [
      { text: 'One row per customer with a total means grouping: `SELECT customer, SUM(total) AS spent FROM orders GROUP BY customer`.',
        question: 'Where does the "only paid orders" condition go?', options: ['In WHERE, before grouping', 'In HAVING, after grouping'], answer: 0 },
      { text: '`WHERE status = \'paid\'` removes unpaid rows before they are added up. A condition on a single row\'s column belongs in WHERE.',
        question: 'Where does `SUM(total) > 100` go?', options: ['In WHERE', 'In HAVING'], answer: 1 },
      { text: 'The sum only exists after grouping, so it goes in `HAVING SUM(total) > 100`. Putting it in WHERE is an error.',
        question: 'Can `ORDER BY` use the alias `spent` from the SELECT list?', options: ['Yes, ORDER BY runs after the SELECT list', 'No, it must repeat SUM(total)'], answer: 0 },
      { text: 'Final query:\n\n```sql\nSELECT customer, SUM(total) AS spent\nFROM orders\nWHERE status = \'paid\'\nGROUP BY customer\nHAVING SUM(total) > 100\nORDER BY spent DESC;\n```\n\nRow filter, group, group filter, sort.' },
    ],
    hints: ['Ask of each condition: is it about one row or about a whole group?'],
    explanation: 'WHERE filters individual rows before grouping, HAVING filters groups by their aggregates, and ORDER BY runs last, so it can use a SELECT alias.',
    skills: [AGG],
  }),
  stepsEx({
    slug: 'worked-posts-per-user', title: 'Post counts with zeros',
    prompt: 'Goal: list every user with their number of posts. Ada has 2 posts, Bo has 1, and Cy has none. Cy must appear with 0.',
    steps: [
      { text: 'First try: `SELECT u.name, COUNT(*) AS posts FROM users u JOIN posts p ON p.user_id = u.id GROUP BY u.id;`.',
        question: 'Does Cy appear in the result?', options: ['Yes, with 0', 'No, she is missing'], answer: 1 },
      { text: 'An inner join only produces rows for matching pairs, and Cy has no posts to match. Switch to `LEFT JOIN`, which keeps every user.',
        question: 'With `LEFT JOIN` and `COUNT(*)`, what count does Cy get?', options: ['0', '1', 'NULL'], answer: 1 },
      { text: 'The LEFT JOIN gives Cy one row with NULL post columns, and `COUNT(*)` counts that row. Count a post column instead: `COUNT(p.id)`.',
        question: 'What does Cy get with `COUNT(p.id)`?', options: ['0', '1'], answer: 0 },
      { text: 'Final query:\n\n```sql\nSELECT u.name, COUNT(p.id) AS posts\nFROM users AS u\nLEFT JOIN posts AS p ON p.user_id = u.id\nGROUP BY u.id\nORDER BY posts DESC, u.name;\n```\n\nResult: Ada 2, Bo 1, Cy 0. Group by `u.id`, not the name, so two users who share a name are not merged.' },
    ],
    hints: ['Two fixes are needed: which join, and which COUNT.'],
    explanation: 'A LEFT JOIN keeps users without posts, and `COUNT(p.id)` ignores the NULL that their single row carries. Both changes are needed to show a correct 0.',
    skills: [JOINS, AGG],
  }),
  stepsEx({
    slug: 'worked-published-counts', title: 'Published counts, the ON clause way',
    prompt: 'Goal: list every user with their number of **published** posts. Ada has 2 published posts, Bo has only a draft, and Cy has no posts. All three must appear.',
    steps: [
      { text: 'Start from the correct zero-count query (LEFT JOIN with `COUNT(p.id)`) and add `WHERE p.published = 1` before the GROUP BY.',
        question: 'What happens to Bo and Cy?', options: ['Both disappear from the result', 'Both show 0'], answer: 0 },
      { text: 'WHERE runs after the join. Cy\'s row has NULL for `p.published`, and Bo\'s only row is a draft with 0, so neither passes. Move the condition into the join instead: `LEFT JOIN posts p ON p.user_id = u.id AND p.published = 1`.',
        question: 'What does Bo get now?', options: ['0', '1', 'He is still missing'], answer: 0 },
      { text: 'Final query:\n\n```sql\nSELECT u.name, COUNT(p.id) AS published\nFROM users AS u\nLEFT JOIN posts AS p\n  ON p.user_id = u.id AND p.published = 1\nGROUP BY u.id;\n```\n\nThe draft no longer matches, so Bo gets a NULL row like Cy and counts 0. Result: Ada 2, Bo 0, Cy 0.' },
    ],
    hints: ['ON decides which right rows match. WHERE removes joined rows afterwards.'],
    explanation: 'A condition on the right table in WHERE turns a LEFT JOIN into an inner join because unmatched rows have NULLs. In the ON clause, it only narrows which posts count, and every user keeps a row.',
    skills: [JOINS],
  }),
  stepsEx({
    slug: 'worked-idempotent-complete', title: 'A double-click-safe Complete button',
    prompt: 'Goal: the "Complete" button runs an UPDATE for task `?`. The app logs a "task completed" event only when the update reports a change. A double-click must not log twice.',
    steps: [
      { text: 'First try: `UPDATE tasks SET status = \'done\', priority = 0 WHERE id = ?`. The first click changes the row and `info.changes` is 1.',
        question: 'What is `info.changes` on the second click?', options: ['1', '0'], answer: 0 },
      { text: 'SQLite counts every row the WHERE matched, even if the new values equal the old ones, so the second click also reports 1 and logs again. Add a guard: `AND status <> \'done\'`.',
        question: 'With the guard, what does the second click report?', options: ['0 changes', '1 change'], answer: 0 },
      { text: 'The guarded WHERE matches nothing once the task is done. Add `RETURNING id, status` so the app gets the changed row back, or nothing.',
        question: 'How should the app decide whether to log the event?', options: ['Log only when RETURNING gave back a row', 'Always log after the UPDATE runs'], answer: 0 },
      { text: 'Final statement:\n\n```sql\nUPDATE tasks\nSET status = \'done\', priority = 0\nWHERE id = ? AND status <> \'done\'\nRETURNING id, status;\n```\n\nThe first click returns one row and logs. Every later click returns zero rows and does nothing. That makes the operation idempotent.' },
    ],
    hints: ['A matched row counts as a change even when the values are the same.'],
    explanation: 'Putting the "not already done" condition in WHERE makes repeated requests match zero rows, so changes and RETURNING both tell the app the work was already done. This is the database version of an idempotent handler.',
    skills: ['idempotency'],
  }),
  stepsEx({
    slug: 'worked-tasks-schema', title: 'Designing a tasks table',
    prompt: 'Goal: write `CREATE TABLE tasks` for these rules. Every task has a title. Status is `todo`, `doing`, or `done`, and starts as `todo`. Priority is 0 to 3 and starts at 0. Each task belongs to a project, and deleting a project deletes its tasks.',
    steps: [
      { text: 'Start with the key and the required title: `id INTEGER PRIMARY KEY, title TEXT NOT NULL`.',
        question: 'How do you make status start as `todo` and allow only the three values?', options: ["`status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'doing', 'done'))`", '`status TEXT UNIQUE`', '`status TEXT`'], answer: 0 },
      { text: 'DEFAULT fills the starting value and CHECK rejects anything outside the set. Priority follows the same pattern: `priority INTEGER NOT NULL DEFAULT 0 CHECK (priority BETWEEN 0 AND 3)`.',
        question: 'Which ON DELETE action fits "deleting a project deletes its tasks"?', options: ['CASCADE', 'SET NULL', 'No action'], answer: 0 },
      { text: 'Add `project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE`.',
        question: 'What else must be true in SQLite for the reference to be enforced?', options: ['Each connection runs `PRAGMA foreign_keys = ON`', 'Nothing; REFERENCES always works'], answer: 0 },
      { text: 'Final schema:\n\n```sql\nCREATE TABLE tasks (\n  id INTEGER PRIMARY KEY,\n  title TEXT NOT NULL,\n  status TEXT NOT NULL DEFAULT \'todo\' CHECK (status IN (\'todo\', \'doing\', \'done\')),\n  priority INTEGER NOT NULL DEFAULT 0 CHECK (priority BETWEEN 0 AND 3),\n  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE\n);\n```\n\nEvery rule in the requirements is now enforced by the database, not just by the app.' },
    ],
    hints: ['Turn each sentence of the requirements into one constraint.'],
    explanation: 'NOT NULL, DEFAULT, CHECK, and REFERENCES each encode one business rule, so bad writes fail at the database no matter which code path sends them. SQLite only enforces REFERENCES with the foreign keys pragma on.',
    skills: [SCHEMA],
  }),
  stepsEx({
    slug: 'worked-constraints-fire', title: 'Which writes survive?',
    prompt: 'Goal: predict each write\'s outcome. The table is `items (id INTEGER PRIMARY KEY, sku TEXT NOT NULL UNIQUE, qty INTEGER NOT NULL CHECK (qty >= 0))` with one row: `(1, \'A\', 5)`.',
    steps: [
      { text: 'Write 1: `INSERT INTO items (sku, qty) VALUES (\'A\', 3);`.',
        question: 'What happens?', options: ['It fails with a UNIQUE error', 'It succeeds and adds row 2'], answer: 0 },
      { text: '`UNIQUE constraint failed: items.sku`. Nothing is written. Write 2: `UPDATE items SET qty = qty - 10 WHERE id = 1;`.',
        question: 'What happens?', options: ['It fails the CHECK and qty stays 5', 'qty becomes -5', 'qty becomes 0'], answer: 0 },
      { text: 'Constraints fire on UPDATE too: -5 fails `qty >= 0`, so the row keeps its old value. Write 3: `INSERT INTO items (qty) VALUES (1);`.',
        question: 'What happens?', options: ['It fails with a NOT NULL error on sku', 'It succeeds with an empty sku'], answer: 0 },
      { text: '`sku` was left out and has no DEFAULT, so it would be NULL, which NOT NULL rejects. After all three writes, the table still holds exactly `(1, \'A\', 5)`. A failed statement writes nothing.' },
    ],
    hints: ['Check each write against every constraint on the columns it touches.'],
    explanation: 'Each constraint is checked on every INSERT and UPDATE, and a violation rejects the whole statement. That is why the table is unchanged after three bad writes.',
    skills: [SCHEMA],
  }),
  stepsEx({
    slug: 'worked-filter-builder', title: 'Building a filtered query safely',
    prompt: 'Goal: turn `{ status: ["todo", "doing"], search: "50%", sort: "priority:desc", page: 2 }` into one `{ sql, params }` for the tasks list, with 10 rows per page.',
    steps: [
      { text: 'The status list becomes `status IN (?, ?)` with params `["todo", "doing"]`, one placeholder per value.',
        question: 'How should the search term `"50%"` be used?', options: ['Escape the % and bind the result as a parameter', 'Put it straight into the LIKE pattern in the SQL text', 'Bind it as a parameter without escaping'], answer: 0 },
      { text: 'Escaped, it becomes `50\\%`, bound with `title LIKE \'%\' || ? || \'%\' ESCAPE \'\\\'`. Without escaping, the `%` would act as a wildcard and match "50" followed by anything.',
        question: 'How should `"priority:desc"` become SQL?', options: ['Check the column against a whitelist, then append `ORDER BY priority DESC`', 'Bind the column name as a `?` parameter'], answer: 0 },
      { text: 'Identifiers cannot be parameters, so the column is whitelisted and the direction is mapped to `ASC` or `DESC`. Page 2 of 10 adds `LIMIT ? OFFSET ?` with `[10, 10]`.',
        question: 'In what order must the params be?', options: ['The order the placeholders appear, left to right', 'Alphabetical by filter name'], answer: 0 },
      { text: 'Final result:\n\n```js\n{\n  sql: "SELECT * FROM tasks WHERE status IN (?, ?) AND title LIKE \'%\' || ? || \'%\' ESCAPE \'\\\\\' ORDER BY priority DESC LIMIT ? OFFSET ?",\n  params: ["todo", "doing", "50\\\\%", 10, 10],\n}\n```\n\nEvery user value is in `params`. The SQL text contains only code you wrote and a whitelisted column name.' },
    ],
    hints: ['Values go in params; identifiers go through a whitelist.'],
    explanation: 'Each user input takes its safe path: values become parameters, LIKE terms are escaped first, and the sort column is checked against a whitelist. Params are bound by position, so their order must match the placeholders.',
    skills: [INJ],
  }),
  stepsEx({
    slug: 'worked-index-plan', title: 'Reading a query plan',
    prompt: 'Goal: speed up `SELECT * FROM orders WHERE customer = ? ORDER BY placed_at` on a table with millions of rows.',
    steps: [
      { text: '`EXPLAIN QUERY PLAN` prints `SCAN orders` and `USE TEMP B-TREE FOR ORDER BY`.',
        question: 'What does `SCAN orders` mean?', options: ['SQLite reads every row and tests the condition', 'SQLite jumps straight to the matching rows'], answer: 0 },
      { text: 'A scan touches every row. Add `CREATE INDEX idx_orders_customer ON orders (customer);`. The plan becomes `SEARCH orders USING INDEX idx_orders_customer (customer=?)`, but the temp B-tree for sorting is still there.',
        question: 'Which index would remove the sort as well?', options: ['`(customer, placed_at)`', '`(placed_at, customer)`'], answer: 0 },
      { text: 'With `(customer, placed_at)`, all of one customer\'s entries sit together, already sorted by date, so SQLite reads them in order and skips the sort.',
        question: 'Does that index make `WHERE placed_at > ?` (with no customer) fast?', options: ['No, placed_at is not the leftmost column', 'Yes, any indexed column works'], answer: 0 },
      { text: 'A composite index is sorted by its first column, then by the second within each first value, like a phone book sorted by last name then first name. Choose the column order to match `WHERE` first, then `ORDER BY`. Every index also slows INSERTs and UPDATEs, so add the ones your real queries need.' },
    ],
    hints: ['Think of a composite index as a list sorted by its first column, then its second.'],
    explanation: 'The plan shows whether SQLite scans or searches and whether it must sort. A composite index whose columns match the equality filter and then the sort key removes both costs, but it only helps queries that use its leftmost column.',
    skills: ['scalability'],
  }),
  stepsEx({
    slug: 'worked-keyset', title: 'From OFFSET to keyset pagination',
    prompt: 'Goal: the newest-first orders feed uses `LIMIT 20 OFFSET ?`, and deep pages are slow. Convert it to keyset pagination.',
    steps: [
      { text: 'Page 5,000 runs `LIMIT 20 OFFSET 99980`: the database walks past 99,980 rows only to throw them away.',
        question: 'What should the client send instead of a page number?', options: ['The sort values of the last row it received', 'The total number of rows'], answer: 0 },
      { text: 'The client sends a **cursor**, the last row\'s `placed_at` and `id`. The id is needed because several orders can share a timestamp. The query becomes `WHERE (placed_at, id) < (?, ?) ORDER BY placed_at DESC, id DESC LIMIT 20`.',
        question: 'What cursor should the first page use?', options: ["A value after every real row, like ('9999-12-31', 0)", '(NULL, NULL)'], answer: 0 },
      { text: 'Every real row is less than `(\'9999-12-31\', 0)`, so the first page starts at the newest order. A NULL cursor would compare as unknown and match nothing. The server returns the next cursor from the last row, or `null` when fewer than 20 rows came back.',
        question: 'If the final page has exactly 20 rows, what happens next?', options: ['The client asks once more and gets an empty page with a null cursor', 'The server throws an error'], answer: 0 },
      { text: 'Final query:\n\n```sql\nSELECT id, placed_at\nFROM orders\nWHERE (placed_at, id) < (?, ?)\nORDER BY placed_at DESC, id DESC\nLIMIT 20;\n```\n\nWith an index on `(placed_at, id)`, every page is a short index seek, so page 5,000 costs the same as page 1. The trade-off: clients can only go to the next page, not jump to page 400.' },
    ],
    hints: ['Keyset means "start right after the last key I saw".'],
    explanation: 'Keyset pagination replaces the skipped-row count with a condition on the sort key, so the database can seek directly to the cursor. A second column breaks ties, and a short final page signals the end.',
    skills: ['pagination'],
  }),
  stepsEx({
    slug: 'worked-read-your-writes', title: 'Routing reads after a save',
    prompt: 'Goal: writes go to the primary database and reads go to replicas. A user saves their profile and reloads the page. Make sure they see their own change.',
    steps: [
      { text: 'The save is written to the primary at log position 42. Replica `r1` has applied the log up to position 40.',
        question: 'If the reload reads from `r1`, does the user see the edit?', options: ['No, r1 has not applied position 42 yet', 'Yes, replicas are always current'], answer: 0 },
      { text: 'Replication lag means `r1` still shows the old profile. Fix: the session remembers the position of its latest write (42), and a replica may serve it only when its applied position is at least 42. The replicas are `r1` at 40 and `r2` at 43.',
        question: 'Where does the read go?', options: ['r2', 'r1', 'primary'], answer: 0 },
      { text: '`r2` has applied 43, which includes the user\'s write. If no replica had caught up, the read would go to the primary.',
        question: 'Where does a read go for a session that has never written (position 0)?', options: ['The first replica, r1', 'The primary'], answer: 0 },
      { text: 'Final routing function:\n\n```js\nfunction routeRead(sessionWritePos, replicas) {\n  const ok = replicas.find((r) => r.appliedPos >= sessionWritePos);\n  return ok ? ok.name : "primary";\n}\n```\n\nMost reads still go to replicas. Only a session that has just written waits for a caught-up copy or falls back to the primary.' },
    ],
    hints: ['Compare the session\'s last write position with each replica\'s applied position.'],
    explanation: 'Replicas lag behind the primary, so a session that just wrote must read from a copy that has applied its write. Tracking log positions gives read-your-writes consistency while keeping most traffic on replicas.',
    skills: ['consistency'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
