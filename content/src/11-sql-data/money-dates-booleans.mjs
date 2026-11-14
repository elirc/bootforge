// "Money, dates and booleans in SQL" (agent c05, wave 15 round 2; rv-reinforce-a gap 6), with the Postgres
// differences note the review asked for (identity columns, timestamptz, ILIKE, RETURNING, boolean).
import { lesson, quiz, outputEx, fnEx, matchEx, writtenEx, code } from '../_lib.mjs';
import { queryEx, ddlEx } from './_sql.mjs';

const ORDERS_TIME_SEED = `
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer TEXT NOT NULL,
  total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
  placed_at TEXT NOT NULL,
  paid INTEGER NOT NULL DEFAULT 0 CHECK (paid IN (0, 1))
);
INSERT INTO orders (id, customer, total_cents, placed_at, paid) VALUES
  (1, 'ada',   1999, '2026-02-28T23:59:59.999Z', 1),
  (2, 'grace', 4500, '2026-03-01T00:00:00.000Z', 1),
  (3, 'ada',   1250, '2026-03-15T12:30:00.000Z', 0),
  (4, 'linus',  899, '2026-03-31T23:59:59.999Z', 1),
  (5, 'grace', 3000, '2026-04-01T00:00:00.000Z', 1);
`.trim();

const ORDERS_TIME_MD = `
Table \`orders\` (\`placed_at\` is UTC ISO-8601 text, \`paid\` is 0 or 1), seeded with exactly these rows:

| id | customer | total_cents | placed_at | paid |
|----|----------|-------------|-----------|------|
| 1 | ada | 1999 | 2026-02-28T23:59:59.999Z | 1 |
| 2 | grace | 4500 | 2026-03-01T00:00:00.000Z | 1 |
| 3 | ada | 1250 | 2026-03-15T12:30:00.000Z | 0 |
| 4 | linus | 899 | 2026-03-31T23:59:59.999Z | 1 |
| 5 | grace | 3000 | 2026-04-01T00:00:00.000Z | 1 |
`.trim();

const ISO_UTC = String.raw`/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/`;

export default lesson(
  'money-dates-booleans',
  'Money, Dates and Booleans in SQL',
  `
## Three column types every CRUD app gets wrong once

**Money is integer cents.** \`REAL\` is a binary float, exactly like a JavaScript number: \`0.1 + 0.2\` is \`0.30000000000000004\`, so a column of REAL dollars produces totals that differ from the invoice by a cent. Store \`total_cents INTEGER\` (\`1999\` for \$19.99), add and compare integers, and format only at the edge (\`Intl.NumberFormat\` in the UI). Parse user input such as \`"19.99"\` into cents with string rules, not \`Math.round(x * 100)\` on a float.

**Instants are UTC ISO-8601 text in SQLite.** SQLite has no date type. Store an instant as \`'2026-03-02T09:00:00.000Z'\` (what \`new Date().toISOString()\` produces): every value has the same length and zone, so **text order is time order**, and \`>=\` / \`<\` work as range filters. A local time without an offset (\`'2026-03-02 10:00'\`) is ambiguous across time zones and DST. A calendar date that is not an instant (a birthday, a due date) is stored as \`'2026-03-02'\` on its own.

**Booleans are 0 or 1 with a CHECK.** SQLite stores \`true\` as \`1\`, but an INTEGER column also accepts \`2\` or \`'yes'\`, and a filter \`WHERE paid = 1\` then silently misses rows. \`paid INTEGER NOT NULL DEFAULT 0 CHECK (paid IN (0, 1))\` makes the column a real flag.

### Worked example: one table, all three rules

\`\`\`sql
CREATE TABLE orders (
  id          INTEGER PRIMARY KEY,
  total_cents INTEGER NOT NULL CHECK (total_cents >= 0 AND typeof(total_cents) = 'integer'),  -- 1
  placed_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),                   -- 2
  paid        INTEGER NOT NULL DEFAULT 0 CHECK (paid IN (0, 1))                                 -- 3
);
SELECT id, total_cents FROM orders
WHERE paid = 1 AND placed_at >= ? AND placed_at < ?                                             -- 4
ORDER BY placed_at, id;
\`\`\`

1. \`typeof(total_cents) = 'integer'\` rejects \`19.99\`, which an INTEGER column would otherwise store as a REAL. (A \`STRICT\` table does the same for every column.)
2. A parenthesised expression default: SQLite's \`CURRENT_TIMESTAMP\` is UTC too, but it looks like \`2026-03-02 09:00:00\` (a space, no \`Z\`), which does not sort with the ISO strings your app writes.
3. A flag that can only be 0 or 1, false unless set.
4. A **half-open** range, \`>= start AND < end\`, selects "March" without guessing the last millisecond of the 31st and without counting midnight on 1 April twice.

### Postgres differences (read this before your first Postgres job)

| In this course (SQLite) | In Postgres |
|---|---|
| \`id INTEGER PRIMARY KEY\` (an alias for the rowid) | \`id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY\` (or the older \`serial\`) |
| instants as UTC ISO text | \`timestamptz\` (stored as UTC, shown in the session zone); \`DEFAULT now()\` |
| 0/1 with \`CHECK (x IN (0, 1))\` | a real \`boolean\` (\`true\`/\`false\`) |
| \`LIKE\` ignores case for ASCII letters | \`LIKE\` is case-sensitive; \`ILIKE\` ignores case |
| \`RETURNING\` (SQLite 3.35+) | \`RETURNING\`, used everywhere (\`INSERT ... RETURNING id\`) |
| types are affinities unless the table is \`STRICT\` | types are enforced: \`'yes'\` in an integer column is an error |
| \`?\` placeholders | \`$1\`, \`$2\` placeholders (most drivers) |

Money in Postgres is still integer cents (\`bigint\`) or \`numeric(12, 2)\`; never \`real\` or \`double precision\`, and avoid the \`money\` type.

### Common mistakes

- \`price REAL\` "because it has decimals", then \`ROUND\` everywhere to hide the drift.
- Storing \`new Date().toString()\` (\`Mon Mar 02 2026 10:00:00 GMT+0100\`) or local times: they neither sort nor compare.
- Filtering a month with \`BETWEEN '2026-03-01' AND '2026-03-31'\`: every instant on the 31st after midnight is lost.
- Assuming \`DEFAULT\` fires for an explicit \`NULL\`: it only fires when the column is left out.
`,
  [
    quiz({
      slug: 'quiz-money-column',
      title: 'Which column holds a price',
      prompt: 'Which column definition lets order totals match the invoice to the cent, every time?',
      options: [
        'price_cents INTEGER NOT NULL CHECK (price_cents >= 0)',
        'price REAL NOT NULL',
        "price TEXT NOT NULL, holding values like '19.99'",
        'price REAL NOT NULL, read back with ROUND(price, 2) on every query',
      ],
      answer: 0,
      skills: ['schema-design'],
      hints: ['Which of these can add 0.10 and 0.20 exactly?'],
      explanation: 'Integers add exactly, so totals in cents never drift. REAL is a binary float (0.1 + 0.2 is not 0.3), and rounding on read hides the error in one place while sums and comparisons still use the drifted values. Text sorts and sums as text: \'9.99\' > \'19.99\'.',
    }),
    outputEx({
      slug: 'output-cents-and-iso',
      title: 'Floats, cents and sorted timestamps',
      difficulty: 2,
      code: code`
        const realTotal = [0.1, 0.2, 0.3].reduce((a, b) => a + b, 0);
        const centsTotal = [10, 20, 30].reduce((a, b) => a + b, 0);
        console.log(realTotal === 0.6, realTotal);
        console.log(centsTotal === 60, (centsTotal / 100).toFixed(2));
        const placed = ['2026-03-02T09:05:00Z', '2026-03-02T10:00:00+02:00', '2026-03-02T08:30:00Z'];
        console.log([...placed].sort().join(' < '));
      `,
      skills: ['schema-design'],
      hints: ['The float total is not exactly 0.6.', 'Text sorts character by character. What instant is `10:00:00+02:00` in UTC?'],
      explanation: 'The float sum is `0.6000000000000001`, so the equality fails; the integer sum is exactly 60 cents. The text sort puts `10:00:00+02:00` last, yet that instant is 08:00 UTC, the earliest of the three. Text order is time order only when every value is in the same zone and format, which is why the app writes UTC with a `Z` and nothing else.',
    }),
    quiz({
      slug: 'quiz-current-timestamp',
      title: 'What CURRENT_TIMESTAMP stores',
      prompt: 'A column is declared `created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP` in SQLite, and the app writes other timestamps with `toISOString()`. What does a default value look like?',
      options: [
        '`2026-03-02 09:00:00`: UTC, with a space and no zone marker',
        '`2026-03-02T09:00:00.000Z`: identical to toISOString()',
        '`2026-03-02 10:00:00`: the server\'s local time',
        '`1772442000`: seconds since 1970, as an integer',
      ],
      answer: 0,
      difficulty: 2,
      skills: ['schema-design'],
      hints: ['It is UTC, but is it the same format your JavaScript writes?'],
      explanation: '`CURRENT_TIMESTAMP` is UTC in SQLite but formatted `YYYY-MM-DD HH:MM:SS`. Mixed with `toISOString()` values, the space sorts before the `T`, so range filters and ORDER BY quietly misplace rows. Use `DEFAULT (strftime(\'%Y-%m-%dT%H:%M:%fZ\', \'now\'))`, or have the app always supply the value.',
    }),
    ddlEx({
      slug: 'ddl-orders-money-time',
      title: 'An orders table with cents, a UTC default and a flag',
      tier: 'core',
      skills: ['schema-design'],
      prompt: code`
        Export \`ddl\` creating \`orders(id, total_cents, placed_at, paid)\`:

        - \`id\`: assigned by the database.
        - \`total_cents\`: required, a whole number of cents, never negative. \`19.99\` (a fraction of a cent) and text such as \`'ten'\` are rejected.
        - \`placed_at\`: required text; when it is left out, it defaults to the current UTC time as an ISO-8601 string ending in \`Z\`, such as \`2026-03-02T09:00:00.000Z\` (the format of \`new Date().toISOString()\`). An explicit value is kept as given.
        - \`paid\`: a boolean stored as \`0\` or \`1\`, \`0\` unless set; any other value is rejected.
      `,
      solutionDdl: "CREATE TABLE orders (\n  id INTEGER PRIMARY KEY,\n  total_cents INTEGER NOT NULL CHECK (total_cents >= 0 AND typeof(total_cents) = 'integer'),\n  placed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),\n  paid INTEGER NOT NULL DEFAULT 0 CHECK (paid IN (0, 1))\n)",
      probes: [
        { name: 'defaults: placed_at is UTC ISO text ending in Z, paid is 0', code: `
db.prepare('INSERT INTO orders (total_cents) VALUES (?)').run(1999);
const row = { ...db.prepare('SELECT id, total_cents, placed_at, paid FROM orders').get() };
assert.equal(row.id, 1);
assert.equal(row.total_cents, 1999);
assert.equal(row.paid, 0, 'paid is 0 unless set');
assert.match(String(row.placed_at), ${ISO_UTC}, 'placed_at defaults to an ISO-8601 UTC string such as 2026-03-02T09:00:00.000Z (not CURRENT_TIMESTAMP\\'s "2026-03-02 09:00:00")');
const age = Math.abs(Date.now() - Date.parse(row.placed_at));
assert.ok(age < 60 * 60 * 1000, 'the default is the current time');
` },
        { name: 'an explicit placed_at is kept', code: `
db.prepare('INSERT INTO orders (total_cents, placed_at, paid) VALUES (?, ?, ?)').run(500, '2026-03-02T09:00:00.000Z', 1);
assert.deepStrictEqual({ ...db.prepare('SELECT placed_at, paid FROM orders').get() }, { placed_at: '2026-03-02T09:00:00.000Z', paid: 1 });
` },
        { name: 'total_cents: required, whole, never negative', code: `
const bad = (v, label) => assert.throws(() => db.prepare('INSERT INTO orders (total_cents) VALUES (?)').run(v), undefined, label + ' should be rejected');
bad(null, 'a missing total');
bad(-1, 'a negative total');
bad(19.99, '19.99 (a fraction of a cent)');
bad('ten', "the text 'ten'");
db.prepare('INSERT INTO orders (total_cents) VALUES (?)').run(0);
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM orders').get().n, 1, 'a total of 0 is fine');
` },
        { name: 'paid holds only 0 or 1', code: `
const bad = (v) => assert.throws(() => db.prepare('INSERT INTO orders (total_cents, paid) VALUES (?, ?)').run(100, v), undefined, 'paid = ' + JSON.stringify(v) + ' should be rejected');
bad(2);
bad('yes');
bad(null);
db.prepare('INSERT INTO orders (total_cents, paid) VALUES (?, ?)').run(100, 1);
db.prepare('INSERT INTO orders (total_cents, paid) VALUES (?, ?)').run(100, 0);
` },
      ],
      hints: [
        'Three columns, three rules each: required (NOT NULL), a default, and a CHECK.',
        "A computed default needs parentheses: `DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`. `typeof(x) = 'integer'` tells 19 from 19.99.",
        "`CHECK (paid IN (0, 1))` with `DEFAULT 0` makes a flag that is false unless set.",
      ],
      explanation: 'Each requirement maps to one clause: NOT NULL for required, `DEFAULT (...)` for the generated timestamp, and CHECK for the value rules. `typeof()` is needed because an INTEGER column in an ordinary SQLite table happily stores `19.99` as a REAL; a `STRICT` table is the other fix. `strftime(\'%Y-%m-%dT%H:%M:%fZ\', \'now\')` produces the same format as `toISOString()`, so database defaults and app-written values sort together. In Postgres the same table is `total_cents bigint`, `placed_at timestamptz DEFAULT now()` and `paid boolean DEFAULT false`.',
    }),
    queryEx({
      slug: 'paid-orders-in-period',
      title: 'Paid orders in a period, half-open',
      tier: 'core',
      skills: ['sql-aggregation'],
      prompt: `Export \`query\` returning \`id\`, \`customer\` and \`total_cents\` of the **paid** orders placed in a period, ordered by \`placed_at\` (then \`id\`). The period comes as two \`?\` parameters, start and end, and is **half-open**: an order exactly at the start is in, an order exactly at the end is not. The tests run it for March 2026: \`["2026-03-01T00:00:00.000Z", "2026-04-01T00:00:00.000Z"]\`.\n\n${ORDERS_TIME_MD}`,
      seed: ORDERS_TIME_SEED,
      sql: 'SELECT id, customer, total_cents FROM orders WHERE paid = 1 AND placed_at >= ? AND placed_at < ? ORDER BY placed_at, id',
      paramSets: [['2026-03-01T00:00:00.000Z', '2026-04-01T00:00:00.000Z']],
      extraRows: "INSERT INTO orders (id, customer, total_cents, placed_at, paid) VALUES (6, 'hedy', 700, '2026-03-10T08:00:00.000Z', 1), (7, 'edsger', 1200, '2026-03-10T08:00:00.000Z', 1), (8, 'frances', 250, '2026-03-20T10:00:00.000Z', 0);",
      hints: [
        'Three conditions: the flag, and a range written as two comparisons.',
        'Half-open means `>=` for the start and `<` for the end. Order by the timestamp, with the id as a tie-breaker.',
      ],
      explanation: 'Because every `placed_at` is UTC ISO text of one length, comparing strings compares instants, so the range is two plain comparisons. Half-open ranges tile: March is `[1 March, 1 April)` and April starts exactly where March ends, with no millisecond lost or counted twice. `BETWEEN` (inclusive at both ends) would include the order at midnight on 1 April. The id tie-breaker matters when two orders share a timestamp, as two of the hidden rows do.',
    }),
    fnEx({
      slug: 'price-to-cents',
      title: 'Parse a price into cents without floats',
      prompt: code`
        Export \`toCents(input)\`, which turns a price typed by a user into integer cents, or \`null\` when it is not a valid non-negative price with at most two decimals:

        - \`'19.99'\` → \`1999\`, \`'5'\` → \`500\`, \`'0.5'\` → \`50\`, \`' 7.10 '\` → \`710\` (surrounding spaces are fine);
        - \`'1.005'\`, \`'-1'\`, \`'1e3'\`, \`'abc'\`, \`''\` and \`'12.'\` → \`null\`.

        Do it with string rules: \`Math.round(Number(input) * 100)\` gets some inputs wrong.
      `,
      fn: 'toCents',
      cases: [
        { args: ['19.99'], expect: 1999 },
        { args: ['5'], expect: 500 },
        { args: ['0.5'], expect: 50 },
        { args: [' 7.10 '], expect: 710 },
        { args: ['1.005'], expect: null },
        { args: ['-1'], expect: null },
        { args: ['1e3'], expect: null },
        { args: ['abc'], expect: null },
        { args: [''], expect: null },
        { args: ['12.'], expect: null },
        { args: ['0.07'], expect: 7 },
        { args: ['1234.56'], expect: 123456 },
      ],
      starter: 'export function toCents(input) {\n  // your code here\n}\n',
      solution: code`
        export function toCents(input) {
          const match = /^(\\d+)(?:\\.(\\d{1,2}))?$/.exec(String(input).trim());
          if (!match) return null;
          const [, whole, fraction = ''] = match;
          return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
        }
      `,
      skills: ['crud-validation'],
      hints: ['Match the whole string: digits, then optionally a dot and one or two digits.', "Pad the fraction to two digits ('5' → '50') and add it to whole × 100."],
      explanation: 'Splitting the string into whole and fraction parts keeps every step in integers, so `0.07` becomes exactly 7 cents and `1.005` is refused instead of being rounded either way. This is the edge where a form value becomes a `total_cents` integer; from there on, the database and the API only ever see cents.',
    }),
    matchEx({
      slug: 'match-postgres-differences',
      title: 'SQLite in this course, Postgres at work',
      prompt: 'Match each SQLite habit from this course with its Postgres counterpart.',
      pairs: [
        ['`id INTEGER PRIMARY KEY` (a rowid alias)', 'bigint GENERATED ALWAYS AS IDENTITY'],
        ['Instants as UTC ISO-8601 text', 'timestamptz with DEFAULT now()'],
        ['0/1 with `CHECK (paid IN (0, 1))`', 'a native boolean column'],
        ['`LIKE` that ignores ASCII case', 'ILIKE (plain LIKE is case-sensitive)'],
        ['`?` placeholders', '$1, $2 numbered parameters'],
      ],
      skills: ['schema-design'],
      explanation: 'The concepts carry over unchanged (keys, UTC instants, flags, case-insensitive search, bound parameters); only the spelling differs. `RETURNING` is the one you can use as-is in both.',
    }),
    quiz({
      slug: 'quiz-postgres-ilike',
      title: 'A search that broke on Postgres',
      prompt: "After moving from SQLite to Postgres, `WHERE name LIKE '%book%'` no longer finds the product 'Bookshelf'. Why?",
      options: [
        "Postgres LIKE is case-sensitive, so 'Book' does not match 'book'",
        'Postgres needs the pattern bound as a parameter, not a literal',
        "In Postgres % matches one character, so '%book%' needs '*'",
        'Postgres only matches LIKE patterns against indexed text columns',
      ],
      answer: 0,
      skills: ['schema-design'],
      hints: ['Which product would still be found: "Notebook" or "Bookshelf"?'],
      explanation: "SQLite's LIKE ignores case for ASCII letters, Postgres's does not. Use `ILIKE`, or compare `lower(name) LIKE lower(?)`, which also lets you add an expression index on `lower(name)`.",
    }),
    writtenEx({
      slug: 'explain-money-time-types',
      title: 'Explain it: cents, UTC text and flags',
      tier: 'core',
      difficulty: 2,
      skills: ['schema-design'],
      prompt: 'In 2–3 sentences, explain why an orders table stores the total as INTEGER cents and placed_at as UTC ISO-8601 text (timestamptz in Postgres), and what goes wrong with REAL dollars or local-time strings.',
      rubric: [
        { id: 'cents', label: 'Says integer cents add and compare exactly, while REAL dollars drift (0.1 + 0.2 is not 0.3) and totals stop matching invoices.' },
        { id: 'utc-iso', label: 'Says UTC ISO-8601 text of one format sorts and compares in time order, so range filters work.' },
        { id: 'local-ambiguous', label: 'Says a local time without an offset is ambiguous across time zones and DST, and mixed formats sort wrongly.' },
      ],
      solution: 'Integer cents add and compare exactly, while REAL dollars drift: 0.1 + 0.2 is not 0.3, so totals stop matching invoices. UTC ISO-8601 text in one format (timestamptz in Postgres) sorts and compares in time order, while a local time without an offset is ambiguous across time zones and DST.',
      hints: ['Name the mechanism first, then say what goes wrong without it.'],
      explanation: 'Both rules are about making the database\'s comparisons mean what the business means: equal amounts are equal, and earlier instants sort first.',
    }),
  ],
);
