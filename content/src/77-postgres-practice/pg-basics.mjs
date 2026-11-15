import { lesson, module_, codeEx, fnEx, quiz, outputEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { typedFlashcard } from '../_formats.mjs';
import { ref, t, has, S, SA, L, pgt } from './_local.mjs';

const M = 'pg-basics';

const USERS = "CREATE TABLE users (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email text NOT NULL UNIQUE, name text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());";

// ---------------------------------------------------------------- Lesson 1: types and placeholders
const types = lesson('types-and-placeholders', 'From SQLite to Postgres: Types and Placeholders', `
## Same SQL, stricter database

You already know SQL from SQLite. Postgres speaks almost the same language, with three differences that change how you write application code.

**1. Types are enforced.** SQLite stores \`'abc'\` in an \`INTEGER\` column without complaint. Postgres rejects it with \`invalid input syntax for type integer\`. Common column types:

| Postgres type | use it for |
|---|---|
| \`int\` / \`bigint\` | counts, ids (\`GENERATED ALWAYS AS IDENTITY\`) |
| \`text\` | strings (no length penalty; add a \`CHECK\` if you need a limit) |
| \`numeric(12,2)\` or integer cents | money, never \`float8\` |
| \`timestamptz\` | moments in time (stored as UTC) |
| \`boolean\`, \`jsonb\`, \`uuid\`, arrays such as \`text[]\` | what they say |

**2. Placeholders are numbered.** node-postgres, PGlite and most drivers use \`$1, $2, ...\` instead of \`?\`. A number can be used twice, and the driver sends values separately from the SQL text, so they can never change the query.

~~~js
const { rows } = await db.query(
  'SELECT id, email FROM users WHERE email = $1 AND created_at > $2',
  [email, since],
);
~~~

**3. Arrays are values.** \`WHERE id = ANY($1)\` with \`[3, 7, 9]\` as one parameter replaces building \`IN (?, ?, ?)\` by hand.

### About this course

Every SQL exercise runs against **real Postgres**: PGlite, Postgres compiled to WebAssembly, running inside the grader. Your function receives \`db\`, whose \`query(text, params)\` returns \`{ rows }\`, the same call shape as \`pool.query\` in node-postgres. Each test starts from an empty schema.

### Common mistakes

- \`?\` placeholders, which Postgres reports as a syntax error.
- Concatenating a list into \`IN (...)\` instead of passing an array to \`= ANY($1)\`.
- Storing money in \`float8\`.
- Expecting a \`count(*)\` to be an \`int\`: it is a \`bigint\`. Cast with \`::int\` when you want a plain number.
`, [
  quiz({
    slug: 'quiz-strict-types',
    prompt: "A column is declared `qty int`. An API inserts `'12 boxes'` into it. What happens in SQLite and in Postgres?",
    options: [
      'SQLite stores the text; Postgres rejects the insert',
      'Both store 12 and drop the word boxes',
      'Both reject the insert with a type error message',
      'SQLite rejects it; Postgres stores 12',
    ],
    answer: 0,
    hints: ['SQLite uses type affinity; Postgres enforces column types.'],
    explanation: 'SQLite\'s column types are affinities, so a non-numeric string is stored as text. Postgres enforces the declared type and raises `invalid input syntax for type integer`. Code that "worked" on SQLite often finds bad data the first day on Postgres.',
    skills: ['schema-design'],
  }),
  fillEx({
    slug: 'fill-placeholders',
    prompt: 'Complete the query for node-postgres or PGlite: find active users in one organisation.',
    template: "await db.query('SELECT id FROM users WHERE org_id = ___ AND active = ___', [orgId, true]);",
    blanks: [['$1'], ['$2']],
    hints: ['Postgres placeholders are numbered from 1.'],
    explanation: 'Placeholders are `$1`, `$2` and so on, matching the order of the parameter array. The values are sent separately from the SQL text, so they cannot change the query.',
    skills: ['injection-defense'],
  }),
  codeEx({
    slug: 'create-user',
    title: 'INSERT ... RETURNING',
    prompt: [
      'The table is `users (id int identity, email text unique, name text, created_at timestamptz default now())`.',
      '',
      'Export `async function createUser(db, email, name)`: insert one user with **parameters** (`$1`, `$2`) and return `{ id, email, name }` of the new row, read from `RETURNING` (no second query). Trim `name` and lower-case `email` before inserting.',
    ].join('\n'),
    starter: SA('createUser(db, email, name)'),
    solution: L(
      'export async function createUser(db, email, name) {',
      '  const { rows } = await db.query(',
      "    'INSERT INTO users (email, name) VALUES ($1, $2) RETURNING id, email, name',",
      '    [email.toLowerCase(), name.trim()],',
      '  );',
      '  return rows[0];',
      '}',
    ),
    tests: [
      pgt('returns the new row', USERS, has('createUser') + "const u = await mod.createUser(db, 'Ada@Example.com', '  Ada ');\nassert.deepStrictEqual(u, { id: 1, email: 'ada@example.com', name: 'Ada' });"),
      pgt('ids come from the identity column', USERS, "await mod.createUser(db, 'a@x.io', 'A');\nconst b = await mod.createUser(db, 'b@x.io', 'B');\nassert.equal(b.id, 2);\nassert.deepStrictEqual(await rows('SELECT email FROM users ORDER BY id'), [{ email: 'a@x.io' }, { email: 'b@x.io' }]);"),
      pgt('values are parameters, not SQL text', USERS, "const sneaky = \"x'); DROP TABLE users; --\";\nconst u = await mod.createUser(db, 'c@x.io', sneaky);\nassert.equal(u.name, sneaky);\nassert.equal((await rows('SELECT count(*)::int AS n FROM users'))[0].n, 1);"),
    ],
    hints: ['`INSERT ... VALUES ($1, $2) RETURNING id, email, name` returns the stored row.', 'Normalise the values in JavaScript, then pass them in the parameter array.'],
    explanation: '`RETURNING` hands back the row as stored (including the generated id and any defaults) in the same round trip, which also avoids the race of "insert, then select the latest". Passing values as parameters keeps a hostile name from changing the statement.',
    skills: ['injection-defense', 'sql-transactions'],
  }),
  codeEx({
    slug: 'users-by-ids',
    title: 'Many ids, one parameter: = ANY($1)',
    prompt: [
      'Export `async function usersByIds(db, ids)`: return `{ id, email }` for every user whose id is in the array `ids`, ordered by id. Pass the whole array as **one** parameter with `= ANY($1)`; do not build `IN (...)` text. An empty array returns `[]` (and must not be a SQL error).',
    ].join('\n'),
    starter: SA('usersByIds(db, ids)'),
    solution: L(
      'export async function usersByIds(db, ids) {',
      "  const { rows } = await db.query('SELECT id, email FROM users WHERE id = ANY($1::int[]) ORDER BY id', [ids]);",
      '  return rows;',
      '}',
    ),
    tests: [
      pgt('finds the listed users in id order', USERS + " INSERT INTO users (email, name) VALUES ('a@x','A'),('b@x','B'),('c@x','C'),('d@x','D');", has('usersByIds') + "assert.deepStrictEqual(await mod.usersByIds(db, [4, 2]), [{ id: 2, email: 'b@x' }, { id: 4, email: 'd@x' }]);"),
      pgt('unknown ids are simply absent', USERS + " INSERT INTO users (email, name) VALUES ('a@x','A');", "assert.deepStrictEqual(await mod.usersByIds(db, [1, 99]), [{ id: 1, email: 'a@x' }]);"),
      pgt('an empty list returns no rows', USERS + " INSERT INTO users (email, name) VALUES ('a@x','A');", 'assert.deepStrictEqual(await mod.usersByIds(db, []), []);'),
      pgt('one statement with one array parameter', USERS + " INSERT INTO users (email, name) VALUES ('a@x','A'),('b@x','B');", "const calls = [];\nconst spy = { query: (text, params) => { calls.push({ text, params }); return db.query(text, params); } };\nawait mod.usersByIds(spy, [1, 2]);\nassert.equal(calls.length, 1, 'one query');\nassert.deepStrictEqual(calls[0].params, [[1, 2]], 'pass the array as the only parameter');\nassert.ok(!/\\bIN\\s*\\(/i.test(calls[0].text), 'use = ANY($1), not IN (...)');"),
    ],
    hints: ['`WHERE id = ANY($1::int[])` with `[ids]` as the parameter list.', 'Add `ORDER BY id`; without it Postgres may return rows in any order.'],
    explanation: '`= ANY($1)` keeps the SQL text constant whatever the list length, so the statement can be prepared once and no value is ever spliced into SQL. An empty array is valid (`ANY` of nothing matches nothing), while an empty `IN ()` is a syntax error. The `::int[]` cast tells Postgres the parameter type explicitly.',
    skills: ['injection-defense'],
  }),
  fnEx({
    slug: 'values-placeholders',
    title: 'Placeholders for a multi-row insert',
    prompt: [
      'Export `valuesPlaceholders(rowCount, columnCount)`: the `VALUES` list for a multi-row insert with numbered placeholders, rows separated by `, `.',
      '',
      '`valuesPlaceholders(2, 3)` is `($1, $2, $3), ($4, $5, $6)`. A `rowCount` or `columnCount` of 0 throws a `RangeError` (an empty `VALUES` list is not valid SQL).',
    ].join('\n'),
    fn: 'valuesPlaceholders',
    starter: S('valuesPlaceholders(rowCount, columnCount)'),
    solution: L(
      'export function valuesPlaceholders(rowCount, columnCount) {',
      "  if (rowCount < 1 || columnCount < 1) throw new RangeError('need at least one row and one column');",
      '  const rows = [];',
      '  for (let r = 0; r < rowCount; r++) {',
      '    const cols = [];',
      "    for (let c = 1; c <= columnCount; c++) cols.push('$' + (r * columnCount + c));",
      "    rows.push('(' + cols.join(', ') + ')');",
      '  }',
      "  return rows.join(', ');",
      '}',
    ),
    cases: [
      { args: [2, 3], expect: '($1, $2, $3), ($4, $5, $6)' },
      { args: [1, 1], expect: '($1)' },
      { args: [3, 2], expect: '($1, $2), ($3, $4), ($5, $6)', label: 'numbering continues across rows' },
      { args: [1, 4], expect: '($1, $2, $3, $4)', label: 'one wide row' },
    ],
    check: (c, i) => (i === 0 ? "assert.throws(() => mod.valuesPlaceholders(0, 3), RangeError);\nassert.throws(() => mod.valuesPlaceholders(2, 0), RangeError);" : ''),
    hints: ['Count placeholders across the whole statement: the parameter array is flat.', 'Placeholder number for row r (from 0) and column c (from 1) is `r * columnCount + c`.'],
    explanation: 'Numbering must continue across rows because the parameter array is flat: `[a1, b1, c1, a2, b2, c2]`. Restarting at `$1` per row is the classic bug; it inserts the first row twice. Refusing zero rows avoids generating invalid SQL at runtime.',
    skills: ['injection-defense'],
  }),
  outputEx({
    slug: 'out-flat-params',
    prompt: 'What does this print?',
    code: code`
      const rows = [{ sku: 'a', qty: 2 }, { sku: 'b', qty: 5 }];
      const params = rows.flatMap((r) => [r.sku, r.qty]);
      const values = rows.map((_, i) => '($' + (i * 2 + 1) + ', $' + (i * 2 + 2) + ')').join(', ');
      console.log('INSERT INTO stock (sku, qty) VALUES ' + values);
      console.log(JSON.stringify(params));
    `,
    hints: ['Row 0 uses $1 and $2; row 1 uses $3 and $4.'],
    explanation: 'The placeholders count across the whole statement and the parameter array is flat, so the second row uses `$3, $4` and the values are `["a",2,"b",5]`. Only the SQL shape is built from code; the values still travel as parameters.',
    skills: ['injection-defense'],
  }),
  spotEx({
    slug: 'spot-question-marks',
    prompt: 'Moving from SQLite to Postgres, this lookup fails with `syntax error at or near "AND"`. Which line is the problem?',
    code: code`
      export async function findSession(db, userId, token) {
        const { rows } = await db.query(
          'SELECT id, expires_at FROM sessions WHERE user_id = ? AND token = ?',
          [userId, token],
        );
        return rows[0] ?? null;
      }
    `,
    bugLines: [3],
    hints: ['How are placeholders written for Postgres drivers?'],
    explanation: 'Line 3 uses SQLite-style `?` placeholders. Postgres drivers use `$1` and `$2`, so the text must be `... WHERE user_id = $1 AND token = $2`.',
    skills: ['injection-defense'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2: updates that return rows
const returning = lesson('update-returning', 'UPDATE and DELETE ... RETURNING', `
## One round trip, and the truth

\`RETURNING\` works on \`UPDATE\` and \`DELETE\` too. It returns the rows **as the statement changed them**, which answers two questions at once: did anything match, and what does it look like now?

~~~js
const { rows } = await db.query(
  'UPDATE products SET price_cents = $2, updated_at = now() WHERE id = $1 RETURNING id, price_cents',
  [id, priceCents],
);
if (rows.length === 0) return res.status(404).json({ error: 'not found' });
return res.json(rows[0]);
~~~

Walk through it: the \`WHERE\` decides which rows change; \`RETURNING\` reads them after the change. An empty \`rows\` means nothing matched, so there is no need for a separate existence check (which would also be a race: the row could be deleted between the two statements).

### Updates relative to the current value

\`SET stock = stock - $2 WHERE id = $1 AND stock >= $2 RETURNING stock\` decrements atomically and refuses to go below zero, in one statement. Reading the stock in JavaScript, subtracting and writing it back loses updates when two requests interleave.

### Common mistakes

- \`SELECT\` then \`UPDATE\`: two round trips and a race.
- Read-modify-write in application code instead of \`SET x = x - $1\`.
- Treating an UPDATE that matched zero rows as success.
`, [
  quiz({
    slug: 'quiz-zero-rows',
    prompt: '`UPDATE products SET name = $2 WHERE id = $1 RETURNING id` returns `rows: []`. What does that tell the handler?',
    options: ['No product has that id: answer 404', 'The update failed and should be retried', 'The name was the same, so nothing changed', 'The transaction was rolled back'],
    answer: 0,
    hints: ['RETURNING lists the rows the statement changed.'],
    explanation: 'An empty RETURNING means the WHERE clause matched nothing, so the resource does not exist (or the caller may not see it). Postgres still "updates" a row whose value is unchanged, so a same-name update returns the row.',
    skills: ['http-semantics'],
  }),
  codeEx({
    slug: 'rename-product',
    title: 'Update and report what happened',
    prompt: [
      'The table is `products (id int primary key, name text not null, price_cents int not null)`.',
      '',
      'Export `async function renameProduct(db, id, name)`: set the name in **one** statement and return `{ id, name }` of the updated row, or `null` when no product has that id.',
    ].join('\n'),
    starter: SA('renameProduct(db, id, name)'),
    solution: L(
      'export async function renameProduct(db, id, name) {',
      "  const { rows } = await db.query('UPDATE products SET name = $2 WHERE id = $1 RETURNING id, name', [id, name]);",
      '  return rows[0] ?? null;',
      '}',
    ),
    tests: [
      pgt('returns the updated row', "CREATE TABLE products (id int PRIMARY KEY, name text NOT NULL, price_cents int NOT NULL); INSERT INTO products VALUES (1, 'pen', 120), (2, 'cup', 900);", has('renameProduct') + "assert.deepStrictEqual(await mod.renameProduct(db, 2, 'mug'), { id: 2, name: 'mug' });\nassert.deepStrictEqual(await rows('SELECT name FROM products ORDER BY id'), [{ name: 'pen' }, { name: 'mug' }]);"),
      pgt('missing ids give null', "CREATE TABLE products (id int PRIMARY KEY, name text NOT NULL, price_cents int NOT NULL); INSERT INTO products VALUES (1, 'pen', 120);", 'assert.equal(await mod.renameProduct(db, 99, \'x\'), null);'),
      pgt('one statement only', "CREATE TABLE products (id int PRIMARY KEY, name text NOT NULL, price_cents int NOT NULL); INSERT INTO products VALUES (1, 'pen', 120);", "let n = 0;\nconst spy = { query: (text, params) => { n++; return db.query(text, params); } };\nawait mod.renameProduct(spy, 1, 'ink');\nassert.equal(n, 1, 'use UPDATE ... RETURNING, not SELECT then UPDATE');"),
    ],
    hints: ['`UPDATE ... WHERE id = $1 RETURNING id, name`.', 'An empty `rows` array means nothing matched: return `null`.'],
    explanation: 'One `UPDATE ... RETURNING` both performs the change and tells you whether it happened, so the handler can answer 404 without a separate `SELECT` (and without the race between the two).',
    skills: ['http-semantics', 'lost-updates'],
  }),
  codeEx({
    slug: 'reserve-stock',
    title: 'Atomic decrement that never goes negative',
    prompt: [
      'The table is `stock (sku text primary key, qty int not null check (qty >= 0))`.',
      '',
      'Export `async function reserve(db, sku, n)`: subtract `n` from the stock in **one statement** only when at least `n` are available, and return the new quantity. Return `null` when the sku does not exist or there are not enough (and leave the row unchanged).',
    ].join('\n'),
    starter: SA('reserve(db, sku, n)'),
    solution: L(
      'export async function reserve(db, sku, n) {',
      '  const { rows } = await db.query(',
      "    'UPDATE stock SET qty = qty - $2 WHERE sku = $1 AND qty >= $2 RETURNING qty',",
      '    [sku, n],',
      '  );',
      '  return rows.length ? rows[0].qty : null;',
      '}',
    ),
    tests: [
      pgt('reserves and returns the new quantity', "CREATE TABLE stock (sku text PRIMARY KEY, qty int NOT NULL CHECK (qty >= 0)); INSERT INTO stock VALUES ('a', 5);", has('reserve') + "assert.equal(await mod.reserve(db, 'a', 2), 3);\nassert.equal(await mod.reserve(db, 'a', 3), 0);"),
      pgt('not enough stock leaves the row alone', "CREATE TABLE stock (sku text PRIMARY KEY, qty int NOT NULL CHECK (qty >= 0)); INSERT INTO stock VALUES ('a', 2);", "assert.equal(await mod.reserve(db, 'a', 3), null);\nassert.deepStrictEqual(await rows('SELECT qty FROM stock'), [{ qty: 2 }]);"),
      pgt('unknown skus give null', "CREATE TABLE stock (sku text PRIMARY KEY, qty int NOT NULL CHECK (qty >= 0));", "assert.equal(await mod.reserve(db, 'nope', 1), null);"),
      pgt('the decrement happens in SQL, in one statement', "CREATE TABLE stock (sku text PRIMARY KEY, qty int NOT NULL CHECK (qty >= 0)); INSERT INTO stock VALUES ('a', 10);", "const calls = [];\nconst spy = { query: (text, params) => { calls.push(text); return db.query(text, params); } };\nassert.equal(await mod.reserve(spy, 'a', 4), 6);\nassert.equal(calls.length, 1, 'a read followed by a write can lose updates under concurrency');\nassert.ok(/qty\\s*-/.test(calls[0]), 'subtract in the UPDATE (qty = qty - $2)');"),
    ],
    hints: ['`SET qty = qty - $2 WHERE sku = $1 AND qty >= $2`.', 'RETURNING gives the new value; no row back means the condition failed.'],
    explanation: 'Putting the check (`qty >= $2`) and the subtraction in one `UPDATE` makes them atomic: two concurrent reservations cannot both see 5 and both succeed. A read-check-write in JavaScript has exactly that race. The `CHECK` constraint is the safety net if some other code path forgets the condition.',
    skills: ['lost-updates', 'sql-transactions'],
  }),
  stepsEx({
    slug: 'steps-lost-update',
    prompt: 'Two requests reserve stock at the same time using read-then-write code.',
    steps: [
      { text: 'Stock is 5. Request A runs `SELECT qty` and gets 5. Request B runs `SELECT qty` and also gets 5. Both want 4.', question: 'Both check `5 >= 4` in JavaScript. What do they do next?', options: ['Both write `qty = 1` next', 'One waits for the other', 'B sees A\'s write and stops', 'The database rejects B'], answer: 0 },
      { text: 'A writes `UPDATE stock SET qty = 1`, then B writes `UPDATE stock SET qty = 1`. Eight items were promised from a stock of five.', question: 'Which single statement prevents this?', options: ['UPDATE ... SET qty = qty - 4 WHERE qty >= 4', 'SELECT qty ... and then UPDATE', 'UPDATE stock SET qty = 1 WHERE sku = $1 AND qty > 0', 'A unique index on the sku column'], answer: 0 },
      { text: 'The conditional decrement runs as one atomic statement: A gets `qty = 1`; B\'s `WHERE qty >= 4` no longer matches, so B gets zero rows and can answer "out of stock".' },
    ],
    hints: ['Who sees whose write in read-then-write code?'],
    explanation: 'Lost updates come from deciding in application code based on a value that is stale by the time you write. A relative, conditional `UPDATE` moves the decision into the database, where it is atomic.',
    skills: ['lost-updates'],
  }),
  typedFlashcard({
    slug: 'card-returning',
    front: 'Which clause makes an `INSERT`, `UPDATE` or `DELETE` hand back the rows it changed?',
    back: '`RETURNING`, as in `UPDATE ... RETURNING id, name`.',
    accept: ['RETURNING', 'returning'],
    explanation: 'It saves a round trip and avoids a race between the write and a follow-up read.',
  }),
]);

// ---------------------------------------------------------------- Lesson 3: error codes
const errors = lesson('error-codes', 'Constraint Errors and HTTP Status Codes', `
## Let the database say no, then say it well

Constraints are the last line of defence: a \`UNIQUE\` email, a foreign key to an organisation, a \`CHECK (qty >= 0)\`. When one fails, Postgres raises an error with a five-character **SQLSTATE code** that is stable across versions and drivers (\`err.code\` in node-postgres and PGlite):

| code | name | typical HTTP answer |
|---|---|---|
| \`23505\` | unique_violation | 409 Conflict |
| \`23503\` | foreign_key_violation | 422 (or 400) |
| \`23514\` | check_violation | 400 |
| \`23502\` | not_null_violation | 400 |

### Worked example

~~~js
try {
  const { rows } = await db.query('INSERT INTO users (email, org_id) VALUES ($1, $2) RETURNING id', [email, orgId]);
  return { status: 201, body: rows[0] };
} catch (err) {
  if (err.code === '23505') return { status: 409, body: { error: 'email_taken' } };
  if (err.code === '23503') return { status: 422, body: { error: 'unknown_org' } };
  throw err;   // anything else is a bug or an outage: let the error handler return 500
}
~~~

Walk through it: matching on \`err.code\` (not on the message text, which is localised and changes between versions) maps the expected conflicts to client errors, and everything unexpected is rethrown.

Checking "does this email exist?" with a \`SELECT\` first is **not** enough: two signups can both pass the check and race to insert. Keep the unique constraint and handle \`23505\`.

### Common mistakes

- Matching on error messages.
- Swallowing every error as a 400, so real outages look like client mistakes.
- A pre-check \`SELECT\` without the constraint behind it.
`, [
  quiz({
    slug: 'quiz-precheck-race',
    prompt: 'Signup runs `SELECT 1 FROM users WHERE email = $1` and inserts only if nothing is found. There is no unique constraint. What can still go wrong?',
    options: [
      'Two signups pass the check and both insert',
      'The SELECT locks the table for other users',
      'Postgres refuses inserts after a SELECT',
      'Nothing: the check makes duplicates impossible',
    ],
    answer: 0,
    hints: ['What happens between the SELECT and the INSERT of another request?'],
    explanation: 'Both requests can run their SELECT before either inserts, and both then insert the same email. Only a unique constraint (handled as error 23505) guarantees one row per email.',
    skills: ['crud-validation', 'lost-updates'],
  }),
  fillEx({
    slug: 'fill-catch-code',
    prompt: 'Complete the handler so a duplicate email becomes a 409 and anything unexpected still reaches the error handler.',
    template: "try {\n  await db.query('INSERT INTO users (email) VALUES ($1)', [email]);\n} catch (err) {\n  if (err.___ === '___') return res.status(409).json({ error: 'email_taken' });\n  ___ err;\n}",
    blanks: [['code'], ['23505'], ['throw']],
    hints: ['Postgres errors carry a five-character SQLSTATE.', 'Unknown errors must not be swallowed.'],
    explanation: '`err.code === \'23505\'` identifies a unique violation reliably; rethrowing everything else lets the error middleware answer 500 for real failures.',
    skills: ['error-contracts'],
  }),
  fnEx({
    slug: 'pg-error-to-http',
    title: 'Map a Postgres error to an HTTP response',
    prompt: [
      'Export `pgErrorToHttp(err)`. Return `{ status, code }` by SQLSTATE in `err.code`:',
      '',
      "- `'23505'` → `{ status: 409, code: 'conflict' }`",
      "- `'23503'` → `{ status: 422, code: 'invalid_reference' }`",
      "- `'23514'` or `'23502'` → `{ status: 400, code: 'invalid_input' }`",
      "- anything else (including errors without a code) → `{ status: 500, code: 'internal' }`",
      '',
      'Decide only by `err.code`, never by the message.',
    ].join('\n'),
    fn: 'pgErrorToHttp',
    starter: S('pgErrorToHttp(err)'),
    solution: L(
      'export function pgErrorToHttp(err) {',
      '  switch (err?.code) {',
      "    case '23505': return { status: 409, code: 'conflict' };",
      "    case '23503': return { status: 422, code: 'invalid_reference' };",
      "    case '23514':",
      "    case '23502': return { status: 400, code: 'invalid_input' };",
      "    default: return { status: 500, code: 'internal' };",
      '  }',
      '}',
    ),
    cases: [
      { args: [{ code: '23505', message: 'duplicate key value violates unique constraint "users_email_key"' }], expect: { status: 409, code: 'conflict' } },
      { args: [{ code: '23503', message: 'insert or update violates foreign key' }], expect: { status: 422, code: 'invalid_reference' } },
      { args: [{ code: '23514', message: 'violates check constraint' }], expect: { status: 400, code: 'invalid_input' }, label: 'check violations' },
      { args: [{ code: '23502', message: 'null value in column' }], expect: { status: 400, code: 'invalid_input' }, label: 'not-null violations' },
      { args: [{ code: '57014', message: 'canceling statement due to statement timeout' }], expect: { status: 500, code: 'internal' }, label: 'other codes are server errors' },
      { args: [{ message: 'duplicate key value violates unique constraint' }], expect: { status: 500, code: 'internal' }, label: 'messages are never parsed' },
      { args: [null], expect: { status: 500, code: 'internal' }, label: 'not an error object' },
    ],
    hints: ['The decision uses only `err.code`, a five-character SQLSTATE string.', 'Switch on `err?.code`; the default branch is a 500.'],
    explanation: 'SQLSTATE codes are the stable contract; message text varies with version, locale and constraint names, so a message-sniffing mapper breaks silently. Everything unexpected stays a 500, so outages (timeouts, connection loss) are not misreported as client mistakes.',
    skills: ['error-contracts'],
    reviewOf: ref(M, 'error-codes', 'signup'),
  }),
  codeEx({
    slug: 'signup',
    title: 'Signup that trusts the constraint',
    difficulty: 3,
    prompt: [
      'Tables: `orgs (id int primary key)` and `users (id int identity, email text unique not null, org_id int references orgs(id))`.',
      '',
      'Export `async function signup(db, email, orgId)` returning `{ status, body }`:',
      '',
      '- `email` is trimmed and lower-cased; an empty email is `{ status: 400, body: { error: \'email_required\' } }` without touching the database.',
      "- Insert with parameters and `RETURNING id`; success is `{ status: 201, body: { id } }`.",
      "- A duplicate email (error `23505`) is `{ status: 409, body: { error: 'email_taken' } }`; an unknown org (`23503`) is `{ status: 422, body: { error: 'unknown_org' } }`.",
      '- Any other error is rethrown.',
      '',
      'Do not run a SELECT to check for duplicates first: rely on the constraint.',
    ].join('\n'),
    starter: SA('signup(db, email, orgId)'),
    solution: L(
      'export async function signup(db, email, orgId) {',
      '  const clean = String(email ?? \'\').trim().toLowerCase();',
      "  if (!clean) return { status: 400, body: { error: 'email_required' } };",
      '  try {',
      "    const { rows } = await db.query('INSERT INTO users (email, org_id) VALUES ($1, $2) RETURNING id', [clean, orgId]);",
      '    return { status: 201, body: { id: rows[0].id } };',
      '  } catch (err) {',
      "    if (err?.code === '23505') return { status: 409, body: { error: 'email_taken' } };",
      "    if (err?.code === '23503') return { status: 422, body: { error: 'unknown_org' } };",
      '    throw err;',
      '  }',
      '}',
    ),
    tests: [
      pgt('creates users', "CREATE TABLE orgs (id int PRIMARY KEY); CREATE TABLE users (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email text NOT NULL UNIQUE, org_id int REFERENCES orgs(id)); INSERT INTO orgs VALUES (1);", has('signup') + "assert.deepStrictEqual(await mod.signup(db, ' Ada@X.io ', 1), { status: 201, body: { id: 1 } });\nassert.deepStrictEqual(await rows('SELECT email FROM users'), [{ email: 'ada@x.io' }]);"),
      pgt('duplicates are 409 by the constraint', "CREATE TABLE orgs (id int PRIMARY KEY); CREATE TABLE users (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email text NOT NULL UNIQUE, org_id int REFERENCES orgs(id)); INSERT INTO orgs VALUES (1);", "await mod.signup(db, 'a@x.io', 1);\nassert.deepStrictEqual(await mod.signup(db, 'A@x.io', 1), { status: 409, body: { error: 'email_taken' } });"),
      pgt('unknown orgs are 422', "CREATE TABLE orgs (id int PRIMARY KEY); CREATE TABLE users (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email text NOT NULL UNIQUE, org_id int REFERENCES orgs(id));", "assert.deepStrictEqual(await mod.signup(db, 'a@x.io', 42), { status: 422, body: { error: 'unknown_org' } });"),
      pgt('empty emails never reach the database', "CREATE TABLE orgs (id int PRIMARY KEY); CREATE TABLE users (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email text NOT NULL UNIQUE, org_id int REFERENCES orgs(id));", "let n = 0;\nconst spy = { query: (text, params) => { n++; return db.query(text, params); } };\nassert.deepStrictEqual(await mod.signup(spy, '   ', 1), { status: 400, body: { error: 'email_required' } });\nassert.equal(n, 0);"),
      pgt('no duplicate pre-check, other errors are rethrown', "CREATE TABLE orgs (id int PRIMARY KEY); CREATE TABLE users (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email text NOT NULL UNIQUE, org_id int REFERENCES orgs(id)); INSERT INTO orgs VALUES (1);", "const texts = [];\nconst spy = { query: (text, params) => { texts.push(text); return db.query(text, params); } };\nawait mod.signup(spy, 'b@x.io', 1);\nassert.equal(texts.length, 1, 'insert only: the constraint is the check');\nconst broken = { query: async () => { throw Object.assign(new Error('connection terminated'), { code: '08006' }); } };\nawait assert.rejects(mod.signup(broken, 'c@x.io', 1), /connection terminated/);"),
    ],
    hints: ['Wrap only the INSERT in try/catch and branch on `err.code`.', 'Rethrow anything that is not 23505 or 23503, so outages become 500s upstream.'],
    explanation: 'The unique constraint is the only check that holds under concurrency; a SELECT-first check adds a round trip and still races. Mapping by SQLSTATE turns expected conflicts into precise client errors, and rethrowing the rest keeps a lost connection from being reported as "email taken".',
    skills: ['error-contracts', 'crud-validation'],
  }),
  matchEx({
    slug: 'match-sqlstate',
    prompt: 'Match each SQLSTATE code with its meaning.',
    pairs: [
      ['`23505`', 'unique violation'],
      ['`23503`', 'foreign key violation'],
      ['`23514`', 'check constraint violation'],
      ['`23502`', 'not-null violation'],
      ['`40001`', 'serialization failure: retry the transaction'],
    ],
    hints: ['All integrity errors start with 23.'],
    explanation: 'Class 23 is integrity constraint violations; 40001 (serialization_failure) is what SERIALIZABLE transactions raise when they must be retried.',
  }),
]);

export default module_(M, 'Postgres for SQLite Users', [types, returning, errors]);
