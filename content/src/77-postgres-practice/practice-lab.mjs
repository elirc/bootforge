import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { typedFlashcard } from '../_formats.mjs';

// Practice Lab for Postgres in Practice: the whole course through recall, Parsons problems, completion,
// spot-the-bug, matching and worked examples.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use this deck

The cards cover the course: Postgres types and placeholders, RETURNING, SQLSTATE codes, ON CONFLICT, partial unique indexes, jsonb and arrays, DISTINCT ON and FILTER, generate_series, keyset pagination, transactions and SKIP LOCKED. **Answer before you flip.** Retrieval is the practice.

### Worked example

Card: *What does \`EXCLUDED\` refer to in \`ON CONFLICT DO UPDATE\`?*

1. Commit: "the row I tried to insert".
2. Flip: yes, the proposed row; the table name refers to the existing row, which is why \`stock.qty + EXCLUDED.qty\` increments.
3. You had it without the second half. Got it, not Easy.

### Common mistakes

- Flipping before committing to an answer.
- Remembering syntax without the bug it prevents (an overwrite instead of an increment, a duplicate job, a skipped row at a page boundary).
- Rating recognition as recall.
`, [
  typedFlashcard({ slug: 'card-placeholder', front: 'How is the second parameter written in a Postgres query from node-postgres or PGlite?', back: '`$2`', accept: ['$2'], explanation: 'Postgres placeholders are numbered from `$1`; `?` is SQLite and MySQL style.' }),
  typedFlashcard({ slug: 'card-unique-code', front: 'Which SQLSTATE code means a unique constraint was violated?', back: '`23505`', accept: ['23505'], explanation: 'Map it to 409 Conflict; never parse the message text.' }),
  typedFlashcard({ slug: 'card-excluded', front: 'In `ON CONFLICT DO UPDATE`, which keyword names the row you tried to insert?', back: '`EXCLUDED`', accept: ['EXCLUDED', 'excluded'], explanation: 'The table name refers to the existing row.' }),
  typedFlashcard({ slug: 'card-text-arrow', front: 'Which jsonb operator returns a field as **text**?', back: "`->>`, as in `attrs ->> 'size'`.", accept: ['->>'], explanation: '`->` returns jsonb; compare text parameters with `->>`.' }),
  typedFlashcard({ slug: 'card-skip-locked', front: 'Which two words, after `FOR UPDATE`, let parallel workers claim different jobs without waiting?', back: '`SKIP LOCKED`', accept: ['SKIP LOCKED', 'skip locked'], explanation: 'Rows locked by other transactions are skipped instead of waited on.' }),
  flashcard({ slug: 'card-left-join-where', front: 'Why does a filter on the right table belong in the `ON` clause of a LEFT JOIN report?', back: 'In `WHERE`, the condition is false for the NULL rows of unmatched days, so it removes the rows the LEFT JOIN kept. In `ON`, it only limits which rows match.', explanation: 'This is the most common reason "every day" reports still have gaps.' }),
  flashcard({ slug: 'card-keyset', front: 'Why does keyset pagination need a unique tie-breaker such as `id`?', back: 'Without it, rows with equal sort values have no fixed order, so a page boundary between them skips or repeats rows. The cursor must identify exactly one position.', explanation: 'Use `ORDER BY created_at DESC, id DESC` and `(created_at, id) < ($1, $2)`.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## How to solve SQL Parsons problems

SQL has a fixed clause order, which makes these easier than they look: \`WITH\`, \`SELECT\`, \`FROM\`, \`JOIN ... ON\`, \`WHERE\`, \`GROUP BY\`, \`HAVING\`, \`ORDER BY\`, \`LIMIT\`, and for writes \`INSERT ... VALUES\`, \`ON CONFLICT\`, \`RETURNING\`. Place the skeleton by clause first, then look at what each remaining line depends on.

### Worked example

Lines: \`RETURNING qty;\`, \`INSERT INTO stock (sku, qty) VALUES ($1, $2)\`, \`ON CONFLICT (sku) DO UPDATE SET qty = stock.qty + EXCLUDED.qty\`.

1. \`INSERT\` starts the statement.
2. \`ON CONFLICT\` follows the \`VALUES\` it resolves.
3. \`RETURNING\` always comes last.

### Common mistakes

- Putting \`WHERE\` after \`GROUP BY\` (that is what \`HAVING\` is for).
- Keeping a distractor that turns an increment into an overwrite.
- Putting \`FOR UPDATE SKIP LOCKED\` on the outer \`UPDATE\`: it belongs in the subquery that picks the row.
`, [
  parsonsEx({
    slug: 'parsons-upsert',
    prompt: 'Arrange the upsert that adds to an existing quantity.',
    lines: [
      'INSERT INTO stock (sku, qty) VALUES ($1, $2)',
      'ON CONFLICT (sku) DO UPDATE',
      'SET qty = stock.qty + EXCLUDED.qty',
      'RETURNING qty;',
    ],
    distractors: ['SET qty = EXCLUDED.qty'],
    hints: ['The distractor overwrites instead of adding.'],
    explanation: '`stock.qty + EXCLUDED.qty` adds the new amount to the stored one; the distractor replaces it.',
  }),
  parsonsEx({
    slug: 'parsons-daily-report',
    prompt: 'Arrange the daily report that keeps empty days.',
    lines: [
      "SELECT to_char(d, 'YYYY-MM-DD') AS day, count(o.id)::int AS orders",
      "FROM generate_series($1::date, $2::date, interval '1 day') AS d",
      "LEFT JOIN orders o ON o.status = 'paid'",
      "  AND o.created_at >= d AND o.created_at < d + interval '1 day'",
      'GROUP BY d',
      'ORDER BY d;',
    ],
    distractors: ["WHERE o.status = 'paid'"],
    hints: ['A filter on the joined table in WHERE would remove empty days.'],
    explanation: 'The status test lives in the ON clause, so days with no paid orders still produce a row with a count of 0.',
  }),
  parsonsEx({
    slug: 'parsons-claim',
    prompt: 'Arrange the job claim.',
    lines: [
      "UPDATE jobs SET status = 'running', worker = $1",
      'WHERE id = (',
      "  SELECT id FROM jobs WHERE status = 'queued' ORDER BY run_at, id",
      '  FOR UPDATE SKIP LOCKED LIMIT 1',
      ')',
      'RETURNING id, kind;',
    ],
    hints: ['The subquery picks and locks; the UPDATE marks; RETURNING reports.'],
    explanation: 'One statement chooses, locks, marks and returns the job, so no two workers can take the same one.',
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## How to use completion problems

Read the whole statement first and say what it does. Then fill the blank the rest depends on. For SQL, check each blank against the clause order and the types: a placeholder needs a cast when Postgres cannot infer it (\`$1::jsonb\`, \`$1::int[]\`).

### Worked example

\`SELECT id FROM users WHERE id = ANY(___)\`

1. The statement finds users whose id is in a list.
2. The list is one parameter: \`$1\`.
3. Postgres may not know it is an int array, so \`$1::int[]\` is the safe spelling.

### Common mistakes

- Using \`IN ($1)\` with an array parameter.
- Forgetting the cast on jsonb and array parameters.
- Confusing \`@>\` (contains all) with \`&&\` (overlaps).
`, [
  fillEx({ slug: 'fill-any-array', prompt: 'Find users by a list of ids passed as one parameter.', template: 'SELECT id, email FROM users WHERE id = ___($1::int[]) ORDER BY id;', blanks: [['ANY', 'any']], hints: ['One keyword compares a value with every element of an array.'], explanation: '`= ANY($1)` matches when the id equals any element of the array parameter.', skills: ['injection-defense'] }),
  fillEx({ slug: 'fill-returning-update', prompt: 'Decrement stock only when enough is available, and get the new value back.', template: 'UPDATE stock SET qty = qty - $2 WHERE sku = $1 AND qty ___ $2 ___ qty;', blanks: [['>='], ['RETURNING', 'returning']], hints: ['The condition must allow taking exactly what is left.'], explanation: '`qty >= $2` allows reaching zero but not going below; `RETURNING qty` reports the result, or nothing when the condition failed.', skills: ['lost-updates'] }),
  fillEx({ slug: 'fill-keyset-where', prompt: 'Complete the keyset condition for `ORDER BY created_at DESC, id DESC`.', template: 'WHERE (created_at, id) ___ ($1, $2)', blanks: [['<']], hints: ['Descending order: the next page holds smaller values.'], explanation: 'Row comparison `(a, b) < (x, y)` matches the descending two-key order exactly.', skills: ['pagination'] }),
  fillEx({ slug: 'fill-tx-helper', prompt: 'Complete the transaction so every statement runs inside it.', template: "await db.transaction(async (___) => {\n  await ___.query('UPDATE accounts SET balance_cents = balance_cents - $2 WHERE id = $1', [from, cents]);\n});", blanks: [['tx'], ['tx']], hints: ['The callback receives the transaction client.'], explanation: 'Statements must go through the transaction client (`tx`), not the outer `db`.', skills: ['sql-transactions'] }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## How to hunt Postgres bugs

These bugs usually run without errors in a quick test and fail under real data or concurrency: an overwrite instead of an increment, a race between two statements, a missing tie-breaker, a filter in the wrong clause. For each snippet, imagine two requests at once, an empty result, or two rows with equal values, and see which line breaks.

### Worked example

~~~sql
SELECT id FROM jobs WHERE status = 'queued' LIMIT 1;   -- statement 1
UPDATE jobs SET status = 'running' WHERE id = $1;       -- statement 2
~~~

With two workers, both run statement 1 before either runs statement 2, so both take the same job. The bug is the split itself: the claim must be one statement with \`FOR UPDATE SKIP LOCKED\`.

### Common mistakes

- Testing only with one request at a time.
- Testing only with distinct timestamps.
- Clicking the line where the wrong number appears instead of the line that produced it.
`, [
  spotEx({
    slug: 'spot-offset-page',
    prompt: 'Users report seeing the same order on page 1 and page 2 when new orders arrive while they browse. Which line causes it?',
    code: code`
      export async function page(db, pageNumber) {
        const { rows } = await db.query(
          'SELECT id FROM orders ORDER BY created_at DESC, id DESC LIMIT 20 OFFSET $1',
          [(pageNumber - 1) * 20],
        );
        return rows;
      }
    `,
    bugLines: [3],
    hints: ['What happens to every position when a new row is added at the top?'],
    explanation: 'OFFSET counts positions, and a new order shifts every row down by one, so the last row of page 1 reappears as the first of page 2. Keyset pagination (`WHERE (created_at, id) < ($1, $2)`) continues from the last row seen instead.',
    skills: ['pagination'],
  }),
  spotEx({
    slug: 'spot-select-then-insert',
    prompt: 'Duplicate accounts with the same email appear a few times a week, although signup checks first. The table has no unique constraint. Which line is the real fix location?',
    code: code`
      CREATE TABLE users (
        id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        email text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `,
    bugLines: [3],
    hints: ['Which rule must hold for every writer, even two at the same moment?'],
    explanation: 'A SELECT-first check races. Line 3 needs a uniqueness guarantee: `email text NOT NULL UNIQUE` (or a unique index on `lower(email)`), with the 23505 error mapped to 409.',
    skills: ['schema-design'],
  }),
  spotEx({
    slug: 'spot-distinct-on-tiebreak',
    prompt: 'The "latest order per customer" widget flickers between two orders that were created in the same second. Which line is missing something?',
    code: code`
      SELECT DISTINCT ON (customer) customer, id, total_cents
      FROM orders
      ORDER BY customer, created_at DESC;
    `,
    bugLines: [3],
    hints: ['What decides between two rows with the same customer and created_at?'],
    explanation: 'Line 3 leaves ties unordered, so Postgres may pick either row. Add a unique tie-breaker: `ORDER BY customer, created_at DESC, id DESC`.',
    skills: ['sql-aggregation'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## How to use matching drills

Read every right-hand item first and group them (operators, error codes, clauses). Match what you are sure of, then eliminate, and check the last pair on its own merits rather than accepting it because it is what is left.

### Worked example

Left: \`23505\`, \`23503\`, \`40001\`. Right: "retry the transaction", "duplicate key", "missing referenced row".

1. Class 23 is integrity: \`23505\` is the unique violation, so "duplicate key".
2. \`23503\` is the foreign key violation: "missing referenced row".
3. \`40001\` is the serialization failure: "retry the transaction". It also fits on its own merits.

### Common mistakes

- Matching by number shape instead of meaning.
- Skipping the explanation after a correct match.
- Treating every 23xxx as the same HTTP status.
`, [
  matchEx({
    slug: 'match-feature-use',
    prompt: 'Match each Postgres feature with the job it does in a CRUD app.',
    pairs: [
      ['`RETURNING`', 'read back what a write changed'],
      ['`ON CONFLICT DO NOTHING`', 'record an event id exactly once'],
      ['partial unique index', 'one live account per email'],
      ['`DISTINCT ON`', 'latest row per group'],
      ['`generate_series`', 'rows for days with no data'],
      ['`FOR UPDATE SKIP LOCKED`', 'parallel workers claim different jobs'],
    ],
    hints: ['Each one was the centre of a lesson.'],
    explanation: 'Each feature replaces application code that would otherwise race or need several queries.',
  }),
  matchEx({
    slug: 'match-types',
    prompt: 'Match each value with the Postgres type to store it in.',
    pairs: [
      ['a price', 'integer cents or numeric(12,2)'],
      ['when an order was placed', 'timestamptz'],
      ['variable product attributes', 'jsonb'],
      ['a short list of tags', 'text[]'],
      ['a row id', 'int GENERATED ALWAYS AS IDENTITY'],
    ],
    hints: ['Money is never a float; instants carry a zone.'],
    explanation: 'Choosing the type is choosing which bugs the database prevents: float rounding, time zone shifts, and untyped strings.',
  }),
  matchEx({
    slug: 'match-pg-errors',
    prompt: 'Match each error with the HTTP response it usually becomes.',
    pairs: [
      ['`23505` unique violation', '409 Conflict'],
      ['`23514` check violation', '400 Bad Request'],
      ['`23503` foreign key violation', '422 Unprocessable Content'],
      ['`57014` statement timeout', '500 or 503'],
    ],
    hints: ['Integrity errors are the client\'s problem; timeouts are ours.'],
    explanation: 'Constraint violations describe bad requests; timeouts and connection failures are server problems and must not be reported as the client\'s fault.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## How to study a worked example

At each checkpoint, **predict the next step before you reveal it**, and write the prediction down. When a prediction is wrong, find out why before continuing. For SQL, predicting the exact rows (not just "it works") is what builds the skill.

### Worked example (of a worked example)

Step: "\`stock\` has \`('a', 5)\`. Run \`INSERT ... VALUES ('a', 3) ON CONFLICT (sku) DO UPDATE SET qty = stock.qty + EXCLUDED.qty RETURNING qty\`. What comes back?"

1. Predict: a conflict on \`a\`, so 5 + 3 = 8.
2. Reveal: 8.
3. If you said 3, you read \`EXCLUDED\` as the result rather than the proposed row. Note it.

### Common mistakes

- Revealing before predicting.
- Predicting "an error" without saying which code.
- Moving on after a wrong prediction without finding the mistake.
`, [
  stepsEx({
    slug: 'steps-upsert-trace',
    prompt: 'Trace three calls to an upsert that adds stock. `stock` starts empty.',
    steps: [
      { text: "Call 1: `addStock('a', 5)` runs `INSERT ... ON CONFLICT (sku) DO UPDATE SET qty = stock.qty + EXCLUDED.qty RETURNING qty`.", question: 'What does call 1 return?', options: ['5', '0', '10', 'null'], answer: 0 },
      { text: 'No row for `a` existed, so the insert ran: 5. Call 2: `addStock(\'a\', 3)`.', question: 'What does call 2 return?', options: ['8', '3', '5', '53'], answer: 0 },
      { text: 'The conflict path ran: 5 + 3 = 8. Call 3: `addStock(\'b\', 0)`.', question: 'What does call 3 return?', options: ['0', '8', 'null', '3'], answer: 0 },
      { text: 'A new sku with 0: the insert path, returning 0. RETURNING reports both paths the same way, so callers never need a second query.' },
    ],
    hints: ['Which path runs: insert or conflict?'],
    explanation: 'Tracing both paths of an upsert, and the boundary value 0, is how you catch an overwrite bug before production does.',
    skills: ['lost-updates'],
  }),
  stepsEx({
    slug: 'steps-transfer-rollback',
    prompt: 'Follow a transfer that fails halfway.',
    steps: [
      { text: 'Accounts: 1 has 1000, 2 has 200. `transfer(1, 99, 100)` debits account 1 inside `db.transaction`.', question: 'After the debit, what does account 1 hold inside the transaction?', options: ['900', '1000', '1100', '0'], answer: 0 },
      { text: 'Inside the transaction, 900. The credit to account 99 matches no row, so the code throws.', question: 'What does account 1 hold after the transaction ends?', options: ['1000', '900', '1100', '0'], answer: 0 },
      { text: 'The throw rolls everything back: account 1 is 1000 again and the ledger has no row. Had the code ignored the zero-row credit, the debit would have committed and 100 would have vanished.' },
    ],
    hints: ['A throw inside the callback is a ROLLBACK.'],
    explanation: 'An UPDATE that matches no row is not an error, so the code must check RETURNING (or the row count) and throw to get the rollback.',
    skills: ['sql-transactions'],
  }),
  stepsEx({
    slug: 'steps-keyset-trace',
    prompt: 'Page through orders with equal timestamps.',
    steps: [
      { text: 'Orders sorted `created_at DESC, id DESC`: 6 (16:30), 8 (15:00), 7 (15:00), 5 (15:00), 4 (10:00). Page size 2. Page 1 is [6, 8].', question: 'What is the cursor after page 1?', options: ['(15:00, 8)', '(16:30, 6)', '(15:00, 5)', '(15:00, 7)'], answer: 0 },
      { text: 'The cursor is the last row of the page: (15:00, 8). Page 2 asks for `(created_at, id) < (15:00, 8)`.', question: 'Which rows are on page 2?', options: ['[7, 5]', '[5, 4]', '[8, 7]', '[4]'], answer: 0 },
      { text: 'At 15:00 the rows with id below 8 come next: 7 and 5. A cursor on `created_at` alone (`< 15:00`) would have jumped to 4, skipping 7 and 5.' },
    ],
    hints: ['Row comparison: same time, smaller id comes next.'],
    explanation: 'Equal sort values are where pagination bugs hide; a two-column cursor with a row comparison handles them exactly.',
    skills: ['pagination'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
