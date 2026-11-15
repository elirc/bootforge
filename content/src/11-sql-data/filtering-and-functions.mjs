import { lesson, quiz, variants } from '../_lib.mjs';
import { queryEx, PRODUCTS_SEED, PRODUCTS_MD, USERS_SEED, USERS_MD } from './_sql.mjs';
import { outputNullAggregates } from './outputs.mjs';

export default lesson(
  'filtering-and-functions',
  'LIKE, IN, NULL, and Aggregates',
  `
## Richer filters, first aggregates

Equality and comparison get you far; these operators get you the rest of the way:

\`\`\`sql
WHERE name LIKE 'Key%'                 -- pattern: % = any run of chars, _ = one char
WHERE category IN ('office', 'furniture')
WHERE price_cents BETWEEN 1000 AND 10000   -- inclusive on both ends
WHERE age IS NULL                      -- the ONLY way to test for NULL
\`\`\`

And **aggregate functions** collapse many rows into one answer:

\`\`\`sql
SELECT COUNT(*) AS n, SUM(stock) AS units, AVG(price_cents) AS avg_price,
       MIN(price_cents) AS cheapest, MAX(price_cents) AS priciest
FROM products
WHERE category = 'electronics';
\`\`\`

Walking through it: the WHERE filter runs first, keeping the three electronics rows. Then each aggregate folds those rows into a single value, so the whole query returns **one row** with five columns. \`COUNT(*)\` counts rows; \`COUNT(age)\` would count only rows where \`age\` is not NULL — a distinction tested below.

Scalar functions transform values per row instead: \`lower(email)\`, \`upper(name)\`, \`length(name)\`, \`round(x, 2)\`.

### Common mistakes

- \`WHERE age = NULL\` — always matches **nothing**. NULL compares as "unknown" to everything, even itself. Use \`IS NULL\` / \`IS NOT NULL\`.
- Forgetting \`%\` in LIKE: \`LIKE 'book'\` is just a slow equality test.
- Expecting \`AVG\` to include NULLs — all aggregates except \`COUNT(*)\` skip NULLs entirely.
`,
  [
    quiz({
      slug: 'quiz-like-wildcards',
      prompt:
        "In a LIKE pattern, what do `%` and `_` match, respectively?",
      options: [
        'Any run of characters, even none; exactly one character',
        'Exactly one character; any run of characters',
        'Any digit; any letter',
        'The literal % and _ characters, since LIKE has no wildcards in SQLite',
      ],
      answer: 0,
      explanation:
        "`%` matches zero or more characters, `_` matches exactly one. So `'%book%'` finds 'book' anywhere in the string, and `'______'` (six underscores) matches exactly six-character values. To match a literal % you need an ESCAPE clause.",
    }),
    quiz({
      slug: 'quiz-null-equals',
      prompt:
        'How many rows does `SELECT * FROM users WHERE age = NULL` return (one user has a NULL age)?',
      options: [
        '0 — the comparison is never true',
        '1 — the user with the NULL age',
        '5 — every user except the NULL one',
        'It throws a syntax error',
      ],
      answer: 0,
      explanation:
        '`age = NULL` evaluates to NULL ("unknown") for every row — including the row where age actually is NULL — and WHERE only keeps rows where the condition is true. The only correct spelling is `age IS NULL`.',
    }),
    quiz({
      slug: 'quiz-aggregates-null',
      prompt:
        'A table has 6 rows; the `age` column is NULL in 1 of them. What do `COUNT(*)` and `COUNT(age)` return?',
      options: ['6 and 5', '6 and 6', '5 and 5', '5 and 6'],
      answer: 0,
      explanation:
        '`COUNT(*)` counts rows regardless of content: 6. `COUNT(age)` counts rows where the expression is non-NULL: 5. The same NULL-skipping applies to SUM, AVG, MIN and MAX — they silently ignore NULLs.',
    }),
    outputNullAggregates,
    ...variants(
      [
        {
          slug: 'like-prefix',
          title: 'LIKE: prefix match',
          task: "Export `query` returning the `name` of products whose name starts with `'M'`, ordered by `id`.",
          sql: "SELECT name FROM products WHERE name LIKE 'M%' ORDER BY id",
          hint: "A prefix pattern puts the % at the end: 'M%'.",
          hint2: "SELECT name FROM products WHERE name LIKE 'M%' ORDER BY id",
          why: "`'M%'` anchors the match at the start: any name beginning with M, followed by anything (Mouse, Monitor). A pattern with a fixed prefix can even use an index; one starting with % cannot.",
        },
        {
          slug: 'like-contains',
          title: 'LIKE: contains',
          task: "Export `query` returning the `name` of products whose name contains `'book'` anywhere, ordered by `id`.",
          sql: "SELECT name FROM products WHERE name LIKE '%book%' ORDER BY id",
          hint: 'Wrap the fragment in % on both sides.',
          hint2: "SELECT name FROM products WHERE name LIKE '%book%' ORDER BY id",
          why: "`'%book%'` matches 'book' at any position — only Notebook qualifies. Note SQLite's LIKE is case-insensitive for ASCII by default, so '%BOOK%' would match too; don't rely on that in other databases.",
        },
        {
          slug: 'like-suffix',
          title: 'LIKE: suffix match',
          task: "Export `query` returning the `name` of products whose name ends with `'r'`, ordered by `id`.",
          sql: "SELECT name FROM products WHERE name LIKE '%r' ORDER BY id",
          hint: "Anchor at the end: the % goes first, the literal last.",
          why: "`'%r'` means \"anything, then r, then end of string\" — Chair and Monitor. Suffix matches are the mirror image of prefix matches, and like contains-matches they can't use an ordinary index.",
        },
        {
          slug: 'not-like',
          title: 'NOT LIKE',
          task: "Export `query` returning the `name` of products whose name does **not** contain the letter `'o'`, ordered by `id`.",
          sql: "SELECT name FROM products WHERE name NOT LIKE '%o%' ORDER BY id",
          hint: 'NOT LIKE inverts the pattern match.',
          why: "NOT LIKE keeps the rows the pattern rejects: Desk, Chair and Pen have no 'o'. Inverting a pattern is often easier than writing the complement pattern — which may not even be expressible in LIKE syntax.",
        },
        {
          slug: 'in-list',
          title: 'IN: match a set',
          task: "Export `query` returning `name` and `category` of products in the `'office'` or `'furniture'` categories, ordered by `id`.",
          sql: "SELECT name, category FROM products WHERE category IN ('office', 'furniture') ORDER BY id",
          hint: "IN takes a parenthesized, comma-separated list of values.",
          hint2: "WHERE category IN ('office', 'furniture') ORDER BY id",
          why: "`IN ('office', 'furniture')` is exactly equivalent to `category = 'office' OR category = 'furniture'`, just shorter and harder to get wrong as the list grows.",
        },
        {
          slug: 'not-in',
          title: 'NOT IN: exclude a set',
          task: 'Export `query` returning the `name` of products whose `id` is **not** 1, 2, or 3, ordered by `id`.',
          sql: 'SELECT name FROM products WHERE id NOT IN (1, 2, 3) ORDER BY id',
          hint: 'NOT IN (...) inverts the set membership test.',
          hint2: "WHERE id NOT IN (1, 2, 3) ORDER BY id",
          why: 'NOT IN excludes every listed value. One sharp edge to remember for later: if the list ever contains a NULL, NOT IN matches *nothing at all* — another consequence of NULL being "unknown".',
        },
        {
          slug: 'between-range',
          title: 'BETWEEN: a price band',
          task: 'Export `query` returning `name` and `price_cents` of products priced between 1000 and 10000 cents **inclusive**, ordered by `price_cents` ascending.',
          sql: 'SELECT name, price_cents FROM products WHERE price_cents BETWEEN 1000 AND 10000 ORDER BY price_cents',
          nudge: "BETWEEN includes both ends, so 1000 and 10000 themselves qualify.",
          hint: 'BETWEEN low AND high — both ends included.',
          why: '`BETWEEN 1000 AND 10000` is shorthand for `price_cents >= 1000 AND price_cents <= 10000`. Inclusive on both ends — the Mouse (1999), Keyboard (4999) and Chair (8999) qualify.',
        },
        {
          slug: 'is-null',
          title: 'IS NULL',
          seed: 'users',
          task: 'Export `query` returning the `name` of users whose `age` is NULL.',
          sql: 'SELECT name FROM users WHERE age IS NULL',
          hint: 'IS NULL — not = NULL.',
          hint2: "SELECT name FROM users WHERE age IS NULL",
          why: '`IS NULL` is a dedicated predicate that is true exactly when the value is missing. Barbara is the only user without an age. `= NULL` would return zero rows, silently.',
        },
        {
          slug: 'is-not-null',
          title: 'IS NOT NULL',
          seed: 'users',
          task: 'Export `query` returning `name` and `age` of users that **do** have an age, ordered by `id`.',
          sql: 'SELECT name, age FROM users WHERE age IS NOT NULL ORDER BY id',
          hint: 'The negated form is IS NOT NULL.',
          hint2: "SELECT name, age FROM users WHERE age IS NOT NULL ORDER BY id",
          why: 'Filtering out NULLs before doing arithmetic or sorting on a column is routine defensive querying — it keeps "no data" rows from masquerading as data.',
        },
        {
          slug: 'count-all',
          title: 'COUNT(*)',
          task: 'Export `query` returning a single row with one column `n`: the total number of products.',
          sql: 'SELECT COUNT(*) AS n FROM products',
          hint: 'COUNT(*) counts rows; alias it with AS n.',
          hint2: "SELECT COUNT(*) AS n FROM products",
          why: 'Aggregates collapse the whole table into one row. `COUNT(*) AS n` names the result column so your JS reads `row.n` instead of a generated name like `COUNT(*)`.',
        },
        {
          slug: 'count-filtered',
          title: 'COUNT with WHERE',
          task: "Export `query` returning one row with the column `electronics_count`: how many products are in the `'electronics'` category.",
          sql: "SELECT COUNT(*) AS electronics_count FROM products WHERE category = 'electronics'",
          hint: 'WHERE filters first, then COUNT counts the survivors.',
          hint2: "SELECT COUNT(*) AS electronics_count FROM products WHERE category = 'electronics'",
          why: 'The execution order is the key mental model: WHERE prunes the rows, *then* the aggregate folds what remains. Three electronics rows in, the number 3 out.',
        },
        {
          slug: 'count-star-vs-column',
          title: 'COUNT(*) vs COUNT(column)',
          seed: 'users',
          task: 'Export `query` returning one row with two columns from `users`: `total` (count of all rows) and `with_age` (count of non-NULL `age` values).',
          sql: 'SELECT COUNT(*) AS total, COUNT(age) AS with_age FROM users',
          nudge: "COUNT(*) counts rows; COUNT(column) skips rows where that column is NULL.",
          hint: 'Put both COUNT forms in one SELECT list, aliased.',
          why: '`COUNT(*)` counts rows (6); `COUNT(age)` counts non-NULL ages (5). The gap between the two numbers is itself useful — it is the "missing data" count.',
        },
        {
          slug: 'sum-stock',
          title: 'SUM',
          task: 'Export `query` returning one row with the column `total_stock`: the sum of `stock` across all products.',
          sql: 'SELECT SUM(stock) AS total_stock FROM products',
          hint: 'SUM(column), aliased.',
          hint2: "SELECT SUM(stock) AS total_stock FROM products",
          why: 'SUM adds every non-NULL value in the column: 12+30+5+0+100+250+8 = 405 units on hand. On an empty table SUM returns NULL, not 0 — wrap in COALESCE(SUM(x), 0) when that matters.',
        },
        {
          slug: 'avg-rounded',
          title: 'AVG with ROUND',
          task: "Export `query` returning one row with the column `avg_price`: the average `price_cents` of `'electronics'` products, rounded to 2 decimal places with `round(..., 2)`.",
          sql: "SELECT round(AVG(price_cents), 2) AS avg_price FROM products WHERE category = 'electronics'",
          nudge: "Filter to the category first; the average is computed over the remaining rows only.",
          hint: 'Nest the aggregate inside round(): round(AVG(price_cents), 2).',
          why: 'Functions compose: AVG folds the three electronics prices into 7665.666…, and round() trims it to 7665.67. Rounding in SQL keeps float noise out of your API responses.',
        },
        {
          slug: 'min-max',
          title: 'MIN and MAX',
          task: 'Export `query` returning one row with columns `cheapest` and `priciest`: the minimum and maximum `price_cents` across all products.',
          sql: 'SELECT MIN(price_cents) AS cheapest, MAX(price_cents) AS priciest FROM products',
          hint: 'Two aggregates can share one SELECT list.',
          hint2: "SELECT MIN(price_cents) AS cheapest, MAX(price_cents) AS priciest FROM products",
          why: 'MIN and MAX scan the same rows in one pass — one query, one row, both extremes (99 and 15999). Far better than two round-trips or sorting the whole table twice in JS.',
        },
        {
          slug: 'upper-column',
          title: 'Scalar function: upper',
          task: 'Export `query` returning each product\'s `name` plus the column `cat`: its `category` upper-cased, ordered by `id`.',
          sql: 'SELECT name, upper(category) AS cat FROM products ORDER BY id',
          hint: 'upper(category) AS cat in the SELECT list.',
          hint2: "SELECT name, upper(category) AS cat FROM products ORDER BY id",
          why: 'Scalar functions run once per row (unlike aggregates, which fold all rows). upper/lower are the workhorses for display formatting and case-insensitive comparisons.',
        },
        {
          slug: 'length-filter',
          title: 'Filter on length()',
          task: 'Export `query` returning the `name` of products whose name is 4 characters or shorter, ordered by `id`.',
          sql: 'SELECT name FROM products WHERE length(name) <= 4 ORDER BY id',
          hint: 'length(name) works anywhere an expression is allowed — including WHERE.',
          hint2: "WHERE length(name) <= 4 ORDER BY id",
          why: 'Functions are legal in WHERE clauses, so you can filter on computed properties of each row. Desk (4) and Pen (3) pass. Beware: a function in WHERE usually defeats index use.',
        },
        {
          slug: 'lower-email',
          title: 'Normalize with lower',
          seed: 'users',
          task: "Export `query` returning one column `email_lower` — each user's email lower-cased — for users from `'US'`, ordered by `id`.",
          sql: "SELECT lower(email) AS email_lower FROM users WHERE country = 'US' ORDER BY id",
          nudge: "Transform the column in the SELECT list and filter the rows in WHERE.",
          hint: 'lower(email) AS email_lower, plus the country filter.',
          why: 'Lower-casing emails at the query layer is the classic normalization move — logins should not depend on how the user capitalized their address. Here the data is already lower-case, so the function is a no-op, but the habit is the point.',
        },
      ],
      (p) =>
        queryEx({
          slug: p.slug,
          title: p.title,
          prompt: `${p.task}\n\n${p.seed === 'users' ? USERS_MD : PRODUCTS_MD}`,
          seed: p.seed === 'users' ? USERS_SEED : PRODUCTS_SEED,
          sql: p.sql,
          difficulty: 2,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    queryEx({
      slug: 'param-like-contains',
      title: 'Parameterized search',
      prompt: `Export \`query\` implementing a product search: return the \`name\` of products whose name contains a \`?\` parameter fragment, ordered by \`id\`. Build the pattern **inside the SQL** with string concatenation (\`'%' || ? || '%'\`) so the raw fragment stays a parameter. Tests run it with \`["board"]\` and \`["o"]\`.\n\n${PRODUCTS_MD}`,
      seed: PRODUCTS_SEED,
      sql: "SELECT name FROM products WHERE name LIKE '%' || ? || '%' ORDER BY id",
      paramSets: [['board'], ['o']],
      difficulty: 2,
      hints: [
        "You can't put ? inside a string literal — concatenate instead.",
        "SQL string concatenation is ||: '%' || ? || '%'.",
      ],
      explanation:
        "The wildcards live in the SQL; only the user's fragment travels as a parameter. This is the canonical safe search clause — building '%term%' in JavaScript and interpolating it into the SQL string would reopen the injection door.",
    }),
    queryEx({
      slug: 'param-price-band',
      title: 'Parameterized price band',
      prompt: `Export \`query\` returning \`name\` and \`price_cents\` of products priced between two \`?\` parameters (inclusive, low first), ordered by \`id\`. Tests run it with \`[0, 1000]\` and \`[1000, 10000]\`.\n\n${PRODUCTS_MD}`,
      seed: PRODUCTS_SEED,
      sql: 'SELECT name, price_cents FROM products WHERE price_cents BETWEEN ? AND ? ORDER BY id',
      paramSets: [
        [0, 1000],
        [1000, 10000],
      ],
      difficulty: 2,
      hints: ['BETWEEN ? AND ? binds two parameters positionally.', "WHERE price_cents BETWEEN ? AND ? ORDER BY id; the first parameter is the low end."],
      explanation:
        'Placeholders bind in order: the first value fills the low end, the second the high end. A price-range filter straight from a storefront sidebar, with zero injection surface.',
    }),
    queryEx({
      slug: 'challenge-stock-report',
      title: 'Challenge: stock report',
      prompt: `Export \`query\` producing a one-row stock report for products that are **in stock** (\`stock > 0\`) and in the \`'electronics'\` or \`'office'\` categories: columns \`product_count\` (how many), \`total_units\` (sum of stock), and \`cheapest\` (lowest price_cents).\n\n${PRODUCTS_MD}`,
      seed: PRODUCTS_SEED,
      sql: "SELECT COUNT(*) AS product_count, SUM(stock) AS total_units, MIN(price_cents) AS cheapest FROM products WHERE stock > 0 AND category IN ('electronics', 'office')",
      difficulty: 3,
      hints: [
        'One WHERE with two conditions (stock > 0 AND category IN (...)), then three aggregates.',
        'All three aggregates share the same filtered row set — one query, one row.',
      ],
      explanation:
        'All the lesson pieces in one query: IN narrows categories, a comparison drops out-of-stock rows, and three aggregates fold the 5 surviving rows (Keyboard, Mouse, Monitor, Notebook, Pen) into a single dashboard row. The WHERE runs once; every aggregate sees the same filtered set.',
    }),
  ]
);
