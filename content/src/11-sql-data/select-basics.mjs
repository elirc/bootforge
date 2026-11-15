import { lesson, quiz, variants } from '../_lib.mjs';
import { queryEx, USERS_SEED, USERS_MD } from './_sql.mjs';
import { outputOrderLimit } from './outputs.mjs';

const CONVENTION = `
**How SQL exercises are graded here:** you export your SQL as a plain string named \`query\`:

\`\`\`js
export const query = \`
  SELECT name FROM users ORDER BY id
\`;
\`\`\`

The test harness runs it against a **real SQLite database** (Node's built-in \`node:sqlite\`), seeded with the exact rows shown in each prompt, and deep-compares the rows your query returns. When a prompt mentions \`?\` placeholders, the tests supply the parameter values — your query must use \`?\` instead of hard-coding values.
`.trim();

export default lesson(
  'select-basics',
  'SELECT, WHERE, ORDER BY, LIMIT',
  `
## Reading rows

Every CRUD app is, at its core, a pretty face in front of \`SELECT\`. The four clauses in this lesson are the skeleton of almost every query you will ever write:

\`\`\`sql
SELECT id, name          -- which columns
FROM users               -- which table
WHERE country = 'UK'     -- which rows (filter BEFORE anything else you see)
ORDER BY name ASC        -- in which order
LIMIT 10 OFFSET 20       -- how many, skipping how many
\`\`\`

Walking through it: \`SELECT id, name\` picks two columns — every result row is an object like \`{ id: 1, name: 'Ada' }\`. \`WHERE\` keeps only rows whose \`country\` is exactly \`'UK'\` (SQL string literals use **single quotes**). \`ORDER BY name ASC\` sorts the survivors (\`DESC\` for reverse). \`LIMIT 10 OFFSET 20\` returns page 3 of a 10-per-page listing.

${CONVENTION}

### Parameterized queries

Never splice user input into SQL text. Use \`?\` placeholders and pass values separately:

\`\`\`sql
SELECT id, name FROM users WHERE country = ? LIMIT ?
\`\`\`

The database treats parameters as pure values — they can never change the shape of the query.

### Common mistakes

- Double quotes for strings. In SQL, \`"name"\` is an *identifier*; \`'name'\` is a *string*.
- Forgetting \`ORDER BY\`. Without it, row order is **unspecified** — tests here always tell you what order to use.
- \`OFFSET\` without \`ORDER BY\` — pagination over an unspecified order silently shuffles pages.
`,
  [
    quiz({
      slug: 'quiz-select-shape',
      prompt:
        'What does `SELECT name, email FROM users` return?',
      options: [
        'One row per user, with only `name` and `email`',
        'All columns, but only for users that have a name and email',
        'A single row containing every name and email concatenated',
        'The whole table — column lists only affect display order',
      ],
      answer: 0,
      explanation:
        'The SELECT list controls the **columns** of the result; the WHERE clause (absent here) controls the rows. With no WHERE, you get every row, but each result row carries only the two selected columns.',
    }),
    quiz({
      slug: 'quiz-string-quotes',
      prompt:
        "Which WHERE clause correctly matches users from the UK?",
      options: [
        `WHERE country = "UK"`,
        `WHERE country = 'UK'`,
        `WHERE country = UK`,
        `WHERE country == 'UK'`,
      ],
      answer: 1,
      explanation:
        "SQL string literals use single quotes: `'UK'`. Double quotes denote identifiers (column/table names) in standard SQL, bare `UK` would be read as a column name, and SQL uses a single `=` for equality, not `==`.",
    }),
    quiz({
      slug: 'quiz-limit-offset',
      prompt:
        'You show 10 users per page, ordered by `id`. Which clause fetches **page 3**?',
      options: [
        'LIMIT 10 OFFSET 30',
        'LIMIT 10 OFFSET 20',
        'LIMIT 30 OFFSET 10',
        'LIMIT 20 OFFSET 10',
      ],
      answer: 1,
      explanation:
        'Page 1 is OFFSET 0, page 2 is OFFSET 10, page 3 is OFFSET 20 — the general formula is `OFFSET (page - 1) * pageSize`. LIMIT stays at the page size.',
    }),
    outputOrderLimit,
    ...variants(
      [
        {
          slug: 'select-all',
          title: 'Select everything',
          task: 'Export a SQL string named `query` that returns **every column of every row** of `users`, ordered by `id` ascending.',
          sql: 'SELECT * FROM users ORDER BY id',
          d: 1,
          hint: '`SELECT *` means "all columns". Add `ORDER BY id`.',
          why: '`SELECT *` grabs every column; `ORDER BY id` pins the row order so the result is deterministic. In production code you usually list columns explicitly, but `*` is fine for exploration.',
        },
        {
          slug: 'select-two-columns',
          title: 'Pick two columns',
          task: 'Export `query` returning only the `name` and `email` columns of every user, ordered by `id`.',
          sql: 'SELECT name, email FROM users ORDER BY id',
          d: 1,
          hint: 'List the two column names, comma-separated, after SELECT.',
          why: 'Listing columns explicitly keeps result rows small and makes the query self-documenting — the API handler reading this result knows exactly what shape to expect.',
        },
        {
          slug: 'where-country',
          title: 'Filter by equality',
          task: "Export `query` returning the `id` and `name` of users whose `country` is `'US'`, ordered by `id`.",
          sql: "SELECT id, name FROM users WHERE country = 'US' ORDER BY id",
          d: 2,
          hint: "WHERE country = '...' — single quotes around the string.",
          hint2: "SELECT id, name FROM users WHERE country = '<the country>' ORDER BY id",
          why: "`WHERE country = 'US'` keeps only matching rows before the SELECT list is applied. Grace, Margaret and Barbara survive; everyone else is filtered out at the database, which is far cheaper than filtering in JavaScript after fetching everything.",
        },
        {
          slug: 'where-age-over',
          title: 'Filter by comparison',
          task: 'Export `query` returning `name` and `age` of users older than 40 (`age > 40`), ordered by `id`.',
          sql: 'SELECT name, age FROM users WHERE age > 40 ORDER BY id',
          d: 2,
          hint: 'Comparison operators work like JS: >, >=, <, <=.',
          hint2: "SELECT name, age FROM users WHERE age > <the age> ORDER BY id; \"older than\" is strict >.",
          why: "Numeric comparisons filter as you'd expect. Note Barbara (age NULL) is excluded automatically: `NULL > 40` is neither true nor false but NULL, and WHERE only keeps rows where the condition is actually true.",
        },
        {
          slug: 'where-and',
          title: 'Combine conditions with AND',
          task: "Export `query` returning the `name` of users from `'UK'` who are older than 40. (Order doesn't matter — only one row qualifies.)",
          sql: "SELECT name FROM users WHERE country = 'UK' AND age > 40",
          d: 2,
          nudge: "Each row must pass both tests: the country and the age.",
          hint: 'Two conditions joined with AND — both must hold.',
          why: 'AND narrows: a row must satisfy every condition. Ada is UK but 36; Alan is UK and 41 — only Alan survives both tests.',
        },
        {
          slug: 'where-or',
          title: 'Combine conditions with OR',
          task: "Export `query` returning the `name` of users who are from `'FI'` **or** aged 50+ (`age >= 50`), ordered by `id`.",
          sql: "SELECT name FROM users WHERE country = 'FI' OR age >= 50 ORDER BY id",
          d: 2,
          nudge: "A row qualifies if it passes either test; a row passing both is still listed once.",
          hint: 'OR widens — either condition qualifies a row.',
          why: 'OR keeps a row if at least one side is true: Linus matches on country, Margaret on age. When mixing AND and OR in one WHERE, parenthesize — AND binds tighter than OR, exactly like && and || in JS.',
        },
        {
          slug: 'where-not-equal',
          title: 'Not equal',
          task: "Export `query` returning `name` and `country` of users whose country is **not** `'US'`, ordered by `id`.",
          sql: "SELECT name, country FROM users WHERE country <> 'US' ORDER BY id",
          d: 2,
          hint: 'SQL spells "not equal" as <> (or !=).',
          hint2: "WHERE country <> 'US', and remember the ORDER BY the prompt asks for.",
          why: '`<>` is the standard SQL inequality operator (SQLite also accepts `!=`). As with all comparisons, a NULL country would be dropped too — NULL is never equal *or* unequal to anything.',
        },
        {
          slug: 'order-desc',
          title: 'Sort descending',
          task: 'Export `query` returning `name` and `age` of users that have an age (`age IS NOT NULL`), ordered by `age` from oldest to youngest.',
          sql: 'SELECT name, age FROM users WHERE age IS NOT NULL ORDER BY age DESC',
          d: 2,
          nudge: "Rows without an age cannot be ranked, so filter them out before sorting.",
          hint: 'DESC after the column name reverses the sort.',
          why: '`ORDER BY age DESC` sorts high-to-low. The `IS NOT NULL` filter matters: NULLs have no meaningful position in a numeric sort (SQLite would put them last in DESC), so excluding them keeps the result well-defined.',
        },
        {
          slug: 'order-two-keys',
          title: 'Sort by two keys',
          task: 'Export `query` returning `name`, `country`, `age` of users with a non-NULL age, ordered by `country` ascending, then `age` descending within each country.',
          sql: 'SELECT name, country, age FROM users WHERE age IS NOT NULL ORDER BY country ASC, age DESC',
          d: 2,
          nudge: "The second sort key only breaks ties within the first.",
          hint: 'Comma-separate the sort keys; each gets its own ASC/DESC.',
          why: 'Multi-key sorts read left to right: rows are grouped by country alphabetically, and ties within a country are broken by age, oldest first. Each key carries its own direction.',
        },
        {
          slug: 'alias-columns',
          title: 'Rename columns with AS',
          task: 'Export `query` returning every user\'s `name` renamed to `user_name` and `created_at` renamed to `joined`, ordered by `id`.',
          sql: 'SELECT name AS user_name, created_at AS joined FROM users ORDER BY id',
          d: 2,
          hint: 'column AS new_name in the SELECT list.',
          hint2: "SELECT name AS user_name, created_at AS joined ... ORDER BY id",
          why: 'Aliases rename result columns — the rows come back keyed `user_name` and `joined`. This is how you make the database speak your API\'s vocabulary instead of leaking table column names.',
        },
        {
          slug: 'computed-column',
          title: 'Compute a column',
          task: 'Export `query` returning each user\'s `name` and a computed column `age_next_year` (their age plus one), for users with a non-NULL age, ordered by `id`.',
          sql: 'SELECT name, age + 1 AS age_next_year FROM users WHERE age IS NOT NULL ORDER BY id',
          d: 2,
          nudge: "Skip rows whose age is NULL; NULL + 1 is still NULL.",
          hint: 'An expression like age + 1 can sit in the SELECT list — give it a name with AS.',
          why: 'SELECT lists accept arbitrary expressions, not just column names. Aliasing the expression (`AS age_next_year`) is required for a sane result key — otherwise the column is literally named `age + 1`.',
        },
        {
          slug: 'limit-earliest',
          title: 'First N by date',
          task: 'Export `query` returning the `name` of the **3 earliest signups** (smallest `created_at`), in signup order.',
          sql: 'SELECT name FROM users ORDER BY created_at LIMIT 3',
          d: 2,
          nudge: "\"Earliest\" means the oldest created_at first.",
          hint: 'Sort by created_at ascending, then LIMIT 3.',
          why: '"Top N" queries are always sort-then-limit: ORDER BY defines what "first" means, LIMIT cuts the list. Without the ORDER BY, LIMIT 3 would return three *arbitrary* rows.',
        },
        {
          slug: 'limit-offset-page',
          title: 'Fixed page two',
          task: 'Export `query` returning `id` and `name` for **page 2** of users, 2 per page, ordered by `id` (i.e. skip the first 2, take the next 2).',
          sql: 'SELECT id, name FROM users ORDER BY id LIMIT 2 OFFSET 2',
          d: 2,
          nudge: "Page 2 of size 2 skips the first two rows.",
          hint: 'LIMIT is the page size; OFFSET is how many rows to skip.',
          why: 'OFFSET skips rows *after* sorting, LIMIT caps what is returned: rows 3 and 4 in id order. The pattern generalizes to `OFFSET (page - 1) * pageSize`.',
        },
        {
          slug: 'where-created-after',
          title: 'Filter on a date string',
          task: "Export `query` returning `name` and `created_at` of users who signed up on or after `'2024-02-01'`, ordered by `created_at`.",
          sql: "SELECT name, created_at FROM users WHERE created_at >= '2024-02-01' ORDER BY created_at",
          d: 2,
          hint: 'ISO date strings compare correctly with plain >= — they sort chronologically as text.',
          hint2: "WHERE created_at >= '2024-02-01' ORDER BY created_at",
          why: "Storing timestamps as ISO-8601 text makes string comparison equal chronological comparison: '2024-02-01' <= '2024-02-15' both alphabetically and in time. This is why the format is the SQLite convention — no date type needed for filtering and sorting.",
        },
        {
          slug: 'distinct-countries',
          title: 'Distinct values',
          task: 'Export `query` returning each distinct `country` exactly once, ordered alphabetically.',
          sql: 'SELECT DISTINCT country FROM users ORDER BY country',
          d: 2,
          hint: 'DISTINCT goes right after SELECT.',
          hint2: "SELECT DISTINCT country FROM users ORDER BY country",
          why: '`SELECT DISTINCT` de-duplicates whole result rows. Six users collapse into three countries. This is the quick way to build a filter dropdown from live data.',
        },
      ],
      (p) =>
        queryEx({
          slug: p.slug,
          title: p.title,
          prompt: `${p.task}\n\n${USERS_MD}`,
          seed: USERS_SEED,
          sql: p.sql,
          difficulty: p.d,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'param-country',
          title: 'Parameter: country',
          task: 'Export `query` returning `id` and `name` of users from a country supplied as a `?` parameter, ordered by `id`. The tests run it with `["UK"]` and with `["US"]`.',
          sql: 'SELECT id, name FROM users WHERE country = ? ORDER BY id',
          sets: [['UK'], ['US']],
          nudge: "The value is not written into the SQL at all; a ? marks where it goes.",
          hint: "Write `country = ?` — the test passes the actual value separately.",
          why: 'The `?` is a value slot: the database compiles the query once and binds `"UK"` or `"US"` at run time. The input can never be interpreted as SQL, which is the entire defense against injection.',
        },
        {
          slug: 'param-min-age',
          title: 'Parameter: minimum age',
          task: 'Export `query` returning the `name` of users whose `age` is at least a `?` parameter, ordered by `id`. Tests run it with `[40]` and `[30]`.',
          sql: 'SELECT name FROM users WHERE age >= ? ORDER BY id',
          sets: [[40], [30]],
          hint: 'age >= ? — parameters work with any comparison operator.',
          hint2: "SELECT name FROM users WHERE age >= ? ORDER BY id",
          why: 'Placeholders bind numbers as readily as strings. The same prepared query serves every threshold the UI can ask for — one compile, many executions.',
        },
        {
          slug: 'param-limit',
          title: 'Parameter: page size',
          task: 'Export `query` returning user `name`s ordered by `id`, limited to a `?` parameter number of rows. Tests run it with `[2]` and `[4]`.',
          sql: 'SELECT name FROM users ORDER BY id LIMIT ?',
          sets: [[2], [4]],
          nudge: "Order the rows first, then let the parameter cap how many come back.",
          hint: 'LIMIT accepts a placeholder: LIMIT ?.',
          why: 'Even LIMIT and OFFSET can be parameterized in SQLite — handy for page-size options. The clause order is fixed though: ORDER BY before LIMIT.',
        },
      ],
      (p) =>
        queryEx({
          slug: p.slug,
          title: p.title,
          prompt: `${p.task}\n\n${USERS_MD}`,
          seed: USERS_SEED,
          sql: p.sql,
          paramSets: p.sets,
          difficulty: 2,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    queryEx({
      slug: 'challenge-newest-page',
      title: 'Challenge: paginated newest-first listing',
      prompt: `Export \`query\` powering a "newest members" page: return \`id\`, \`name\`, and \`created_at\`, ordered by \`created_at\` **descending**, with the page size as the first \`?\` parameter and the number of rows to skip as the second. Tests run it with \`[2, 0]\` (first page) and \`[2, 2]\` (second page).\n\n${USERS_MD}`,
      seed: USERS_SEED,
      sql: 'SELECT id, name, created_at FROM users ORDER BY created_at DESC LIMIT ? OFFSET ?',
      paramSets: [
        [2, 0],
        [2, 2],
      ],
      difficulty: 3,
      hints: [
        'Combine ORDER BY ... DESC with LIMIT ? OFFSET ?.',
        'Parameter order matters: the first ? receives the page size, the second the offset.',
      ],
      explanation:
        'This is the production pagination idiom in one query: a deterministic sort (newest first), a parameterized page size, and a parameterized offset. Placeholders bind positionally — the first value fills the first `?` — so LIMIT ? OFFSET ? must line up with [pageSize, skip].',
    }),
  ]
);
