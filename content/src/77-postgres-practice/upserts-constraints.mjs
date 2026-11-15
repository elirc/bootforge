import { lesson, module_, codeEx, quiz, fillEx, spotEx, stepsEx, parsonsEx, code } from '../_lib.mjs';
import { typedFlashcard } from '../_formats.mjs';
import { ref, has, SA, L, pgt } from './_local.mjs';

const M = 'upserts-constraints';

// ---------------------------------------------------------------- Lesson 1: ON CONFLICT
const upserts = lesson('on-conflict', 'Upserts with ON CONFLICT', `
## Insert, or update if it exists, atomically

\`INSERT ... ON CONFLICT\` resolves a unique-key collision inside one statement, so there is no window between "check" and "write":

~~~sql
INSERT INTO stock (sku, qty) VALUES ($1, $2)
ON CONFLICT (sku) DO UPDATE SET qty = stock.qty + EXCLUDED.qty
RETURNING qty;
~~~

Line by line: the conflict target \`(sku)\` names the unique constraint to watch. \`EXCLUDED\` is the row you tried to insert; \`stock.qty\` is the existing row. So a new sku is inserted with \`$2\`, and an existing one has \`$2\` added. \`RETURNING\` works for both paths.

### DO NOTHING

\`ON CONFLICT DO NOTHING\` skips the row silently. Combined with \`RETURNING\`, an empty result tells you nothing was inserted: the standard way to record "first view" or "first time this webhook id was seen" exactly once.

### Conditional updates

\`DO UPDATE ... WHERE\` limits when the existing row changes, such as "only accept a newer version":

~~~sql
ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, version = EXCLUDED.version
WHERE docs.version < EXCLUDED.version
~~~

### Common mistakes

- \`SET qty = EXCLUDED.qty\` when you meant to add, overwriting the existing count.
- A conflict target that is not backed by a unique index or constraint (Postgres rejects it).
- Using an upsert where a duplicate should be an error (signups): there, \`23505\` is the right answer.
`, [
  quiz({
    slug: 'quiz-excluded',
    prompt: 'In `ON CONFLICT (sku) DO UPDATE SET qty = stock.qty + EXCLUDED.qty`, what is `EXCLUDED.qty`?',
    options: ['The qty from the row you tried to insert', 'The qty that is currently stored for that sku', 'The qty after the update has finished', 'The qty of any row the UPDATE skipped'],
    answer: 0,
    hints: ['Which row was "excluded" by the conflict?'],
    explanation: '`EXCLUDED` is the proposed row that collided; the table name (`stock.qty`) refers to the existing row. Adding them increments; `SET qty = EXCLUDED.qty` would overwrite.',
    skills: ['sql-transactions'],
  }),
  codeEx({
    slug: 'add-stock',
    title: 'Upsert that adds to existing stock',
    prompt: [
      'The table is `stock (sku text primary key, qty int not null)`.',
      '',
      'Export `async function addStock(db, sku, qty)`: in **one statement**, insert the sku with `qty`, or add `qty` to the existing row, and return the resulting quantity.',
    ].join('\n'),
    starter: SA('addStock(db, sku, qty)'),
    solution: L(
      'export async function addStock(db, sku, qty) {',
      '  const { rows } = await db.query(',
      "    'INSERT INTO stock (sku, qty) VALUES ($1, $2) ON CONFLICT (sku) DO UPDATE SET qty = stock.qty + EXCLUDED.qty RETURNING qty',",
      '    [sku, qty],',
      '  );',
      '  return rows[0].qty;',
      '}',
    ),
    tests: [
      pgt('a new sku is inserted', 'CREATE TABLE stock (sku text PRIMARY KEY, qty int NOT NULL);', has('addStock') + "assert.equal(await mod.addStock(db, 'a', 3), 3);"),
      pgt('an existing sku is incremented, not overwritten', "CREATE TABLE stock (sku text PRIMARY KEY, qty int NOT NULL); INSERT INTO stock VALUES ('a', 10);", "assert.equal(await mod.addStock(db, 'a', 3), 13);\nassert.equal(await mod.addStock(db, 'a', 2), 15);\nassert.deepStrictEqual(await rows('SELECT sku, qty FROM stock'), [{ sku: 'a', qty: 15 }]);"),
      pgt('one statement, no pre-check', "CREATE TABLE stock (sku text PRIMARY KEY, qty int NOT NULL); INSERT INTO stock VALUES ('b', 1);", "const texts = [];\nconst spy = { query: (text, params) => { texts.push(text); return db.query(text, params); } };\nassert.equal(await mod.addStock(spy, 'b', 4), 5);\nassert.equal(await mod.addStock(spy, 'c', 4), 4);\nassert.equal(texts.length, 2, 'one statement per call');\nassert.ok(texts.every((s) => /ON CONFLICT/i.test(s)), 'use INSERT ... ON CONFLICT');"),
    ],
    hints: ['`ON CONFLICT (sku) DO UPDATE SET qty = stock.qty + EXCLUDED.qty`.', 'Add `RETURNING qty` so both paths report the result.'],
    explanation: 'The upsert does the existence check and the write as one atomic statement, so two concurrent "add 3" calls give +6, never +3. Referring to the existing row as `stock.qty` and the proposed one as `EXCLUDED.qty` is what makes it an increment instead of an overwrite.',
    skills: ['lost-updates', 'idempotency'],
  }),
  codeEx({
    slug: 'record-webhook',
    title: 'Process each webhook id once',
    prompt: [
      'The table is `processed_events (event_id text primary key, received_at timestamptz not null default now())`.',
      '',
      'Export `async function firstTime(db, eventId)`: record the event id and return `true` if this is the first time it was seen, `false` if it was already recorded. Use `ON CONFLICT DO NOTHING` with `RETURNING`; do not query first.',
    ].join('\n'),
    starter: SA('firstTime(db, eventId)'),
    solution: L(
      'export async function firstTime(db, eventId) {',
      '  const { rows } = await db.query(',
      "    'INSERT INTO processed_events (event_id) VALUES ($1) ON CONFLICT (event_id) DO NOTHING RETURNING event_id',",
      '    [eventId],',
      '  );',
      '  return rows.length === 1;',
      '}',
    ),
    tests: [
      pgt('true the first time, false after', 'CREATE TABLE processed_events (event_id text PRIMARY KEY, received_at timestamptz NOT NULL DEFAULT now());', has('firstTime') + "assert.equal(await mod.firstTime(db, 'evt_1'), true);\nassert.equal(await mod.firstTime(db, 'evt_1'), false);\nassert.equal(await mod.firstTime(db, 'evt_2'), true);"),
      pgt('duplicates never throw', 'CREATE TABLE processed_events (event_id text PRIMARY KEY, received_at timestamptz NOT NULL DEFAULT now());', "for (let i = 0; i < 3; i++) await mod.firstTime(db, 'evt_x');\nassert.deepStrictEqual(await rows('SELECT event_id FROM processed_events'), [{ event_id: 'evt_x' }]);"),
      pgt('one statement per call', 'CREATE TABLE processed_events (event_id text PRIMARY KEY, received_at timestamptz NOT NULL DEFAULT now());', "const texts = [];\nconst spy = { query: (text, params) => { texts.push(text); return db.query(text, params); } };\nawait mod.firstTime(spy, 'a');\nawait mod.firstTime(spy, 'a');\nassert.equal(texts.length, 2);\nassert.ok(texts.every((s) => /DO NOTHING/i.test(s)));"),
    ],
    hints: ['Let the primary key decide: try to insert, and see whether a row came back.', '`ON CONFLICT (event_id) DO NOTHING RETURNING event_id` returns a row only when it inserted.'],
    explanation: 'Webhook providers deliver at least once, so handlers must recognise repeats. The insert-or-nothing statement is the atomic "have I seen this?" check: two concurrent deliveries of the same id cannot both get `true`, which a SELECT-then-INSERT allows.',
    skills: ['idempotency', 'webhook-security'],
  }),
  codeEx({
    slug: 'newer-version-wins',
    title: 'Accept only newer versions',
    prompt: [
      'The table is `docs (id int primary key, body text not null, version int not null)`.',
      '',
      'Export `async function saveDoc(db, id, body, version)`: insert the doc, or update an existing one **only if** `version` is greater than the stored version. Return `true` when a row was written, `false` when the stored version was newer or equal (the row is then unchanged). One statement.',
    ].join('\n'),
    starter: SA('saveDoc(db, id, body, version)'),
    solution: L(
      'export async function saveDoc(db, id, body, version) {',
      '  const { rows } = await db.query(',
      "    'INSERT INTO docs (id, body, version) VALUES ($1, $2, $3) ' +",
      "    'ON CONFLICT (id) DO UPDATE SET body = EXCLUDED.body, version = EXCLUDED.version ' +",
      "    'WHERE docs.version < EXCLUDED.version RETURNING id',",
      '    [id, body, version],',
      '  );',
      '  return rows.length === 1;',
      '}',
    ),
    tests: [
      pgt('inserts a new doc', 'CREATE TABLE docs (id int PRIMARY KEY, body text NOT NULL, version int NOT NULL);', has('saveDoc') + "assert.equal(await mod.saveDoc(db, 1, 'v1', 1), true);\nassert.deepStrictEqual(await rows('SELECT body, version FROM docs'), [{ body: 'v1', version: 1 }]);"),
      pgt('a newer version replaces it', "CREATE TABLE docs (id int PRIMARY KEY, body text NOT NULL, version int NOT NULL); INSERT INTO docs VALUES (1, 'v1', 1);", "assert.equal(await mod.saveDoc(db, 1, 'v3', 3), true);\nassert.deepStrictEqual(await rows('SELECT body, version FROM docs'), [{ body: 'v3', version: 3 }]);"),
      pgt('older or equal versions are ignored', "CREATE TABLE docs (id int PRIMARY KEY, body text NOT NULL, version int NOT NULL); INSERT INTO docs VALUES (1, 'v5', 5);", "assert.equal(await mod.saveDoc(db, 1, 'stale', 4), false);\nassert.equal(await mod.saveDoc(db, 1, 'same', 5), false);\nassert.deepStrictEqual(await rows('SELECT body, version FROM docs'), [{ body: 'v5', version: 5 }]);"),
    ],
    hints: ['Add `WHERE docs.version < EXCLUDED.version` to the `DO UPDATE`.', 'When the WHERE fails, RETURNING gives no row.'],
    explanation: 'Out-of-order delivery (a retried older message arriving after a newer one) is normal in distributed systems. The `WHERE` on `DO UPDATE` makes "last version wins" atomic, so an old event can never overwrite a newer state.',
    skills: ['idempotency', 'consistency'],
  }),
  fillEx({
    slug: 'fill-upsert',
    prompt: 'Complete the upsert so an existing counter is incremented by the inserted amount.',
    template: 'INSERT INTO counters (key, n) VALUES ($1, $2)\nON ___ (key) DO UPDATE SET n = counters.n + ___.n;',
    blanks: [['CONFLICT', 'conflict'], ['EXCLUDED', 'excluded']],
    hints: ['The proposed row has a special name.'],
    explanation: '`ON CONFLICT (key)` names the unique key; `EXCLUDED.n` is the value you tried to insert.',
    skills: ['lost-updates'],
  }),
  spotEx({
    slug: 'spot-overwrite',
    prompt: 'Warehouse scans arrive in batches. After two batches of 5 for the same sku, the stock reads 5, not 10. Which line is wrong?',
    code: code`
      export async function addStock(db, sku, qty) {
        const { rows } = await db.query(
          \`INSERT INTO stock (sku, qty) VALUES ($1, $2)
           ON CONFLICT (sku) DO UPDATE SET qty = EXCLUDED.qty
           RETURNING qty\`,
          [sku, qty],
        );
        return rows[0].qty;
      }
    `,
    bugLines: [4],
    hints: ['Which side of the assignment refers to the existing row?'],
    explanation: '`SET qty = EXCLUDED.qty` replaces the stored quantity with the new batch. To add, the update must be `qty = stock.qty + EXCLUDED.qty`.',
    skills: ['lost-updates'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2: partial unique indexes and checks
const partial = lesson('partial-unique-checks', 'Partial Unique Indexes and CHECK Constraints', `
## Rules the database enforces for every code path

Application validation runs in one code path; constraints run for **every** writer: the API, a migration, an admin script, a background job.

### Partial unique indexes

Soft-deleted rows break plain unique constraints: a user who deleted their account cannot sign up again with the same email. A **partial** unique index only covers rows matching a condition, and an **expression** index can make the rule case-insensitive:

~~~sql
CREATE UNIQUE INDEX users_email_active
  ON users (lower(email))
  WHERE deleted_at IS NULL;
~~~

Walk through it: \`lower(email)\` makes \`Ada@x.io\` and \`ada@x.io\` the same key; \`WHERE deleted_at IS NULL\` means deleted rows are ignored, so any number of deleted rows may share an email but only one live row can.

### CHECK constraints

\`CHECK\` states a rule about a row: \`CHECK (ends_at > starts_at)\`, \`CHECK (qty >= 0)\`, \`CHECK (status IN ('draft', 'sent', 'paid'))\`. Violations raise \`23514\`. A CHECK sees only its own row; rules across rows need a unique index, a foreign key, an exclusion constraint or a transaction.

### Common mistakes

- A unique constraint on \`email\` alone, so \`Ada@x.io\` and \`ada@x.io\` both get accounts.
- A plain unique constraint plus soft deletes, blocking re-signup.
- Relying on the API to validate, then a backfill script writes bad rows.
`, [
  quiz({
    slug: 'quiz-partial-index',
    prompt: 'With `CREATE UNIQUE INDEX ... ON users (lower(email)) WHERE deleted_at IS NULL`, which insert fails?',
    options: [
      "A live 'ADA@x.io' while a live 'ada@x.io' exists",
      "A live 'ada@x.io' while only deleted ones exist",
      "A deleted 'ada@x.io' while a live one exists",
      "A live 'bob@x.io' while a live 'ada@x.io' exists",
    ],
    answer: 0,
    hints: ['The index covers only live rows, and compares emails lower-cased.'],
    explanation: 'Only live rows are in the index, and `lower(email)` makes the two spellings equal, so a second live `ADA@x.io` collides. Deleted rows are outside the index, so they never block anything.',
    skills: ['schema-design', 'soft-delete'],
  }),
  fillEx({
    slug: 'fill-partial-index',
    prompt: 'Complete the index: one live account per email, ignoring case.',
    template: 'CREATE ___ INDEX users_email_live ON users (___(email)) WHERE deleted_at IS ___;',
    blanks: [['UNIQUE', 'unique'], ['lower', 'LOWER'], ['NULL', 'null']],
    hints: ['The index enforces uniqueness on an expression, for some rows only.'],
    explanation: '`UNIQUE` on `lower(email)` makes case variants collide, and `WHERE deleted_at IS NULL` keeps deleted rows out of the index.',
    skills: ['schema-design', 'soft-delete'],
  }),
  codeEx({
    slug: 'migrate-users',
    title: 'Write the constraints as a migration',
    difficulty: 3,
    prompt: [
      'Export `async function migrate(db)` that creates (with `db.exec`):',
      '',
      '- `users (id int generated always as identity primary key, email text not null, deleted_at timestamptz)`;',
      '- a unique index so that **live** users (`deleted_at IS NULL`) cannot share an email **case-insensitively**, while deleted users never block anyone;',
      "- `events (id int generated always as identity primary key, user_id int not null references users(id), starts_at timestamptz not null, ends_at timestamptz not null)` with a `CHECK` that `ends_at` is after `starts_at`.",
    ].join('\n'),
    starter: L(
      'export async function migrate(db) {',
      '  await db.exec(`',
      '    CREATE TABLE users (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email text NOT NULL UNIQUE, deleted_at timestamptz);',
      '  `);',
      '}',
    ),
    solution: L(
      'export async function migrate(db) {',
      '  await db.exec(`',
      '    CREATE TABLE users (',
      '      id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,',
      '      email text NOT NULL,',
      '      deleted_at timestamptz',
      '    );',
      '    CREATE UNIQUE INDEX users_email_live ON users (lower(email)) WHERE deleted_at IS NULL;',
      '    CREATE TABLE events (',
      '      id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,',
      '      user_id int NOT NULL REFERENCES users(id),',
      '      starts_at timestamptz NOT NULL,',
      '      ends_at timestamptz NOT NULL,',
      '      CHECK (ends_at > starts_at)',
      '    );',
      '  `);',
      '}',
    ),
    tests: [
      pgt('live users cannot share an email in any case', '', has('migrate') + "await mod.migrate(db);\nawait db.query(\"INSERT INTO users (email) VALUES ('ada@x.io')\");\nawait assert.rejects(db.query(\"INSERT INTO users (email) VALUES ('ADA@x.io')\"), (e) => e.code === '23505');"),
      pgt('deleted users never block', '', "await mod.migrate(db);\nawait db.query(\"INSERT INTO users (email, deleted_at) VALUES ('ada@x.io', now()), ('Ada@x.io', now())\");\nawait db.query(\"INSERT INTO users (email) VALUES ('ada@x.io')\");\nassert.equal((await rows('SELECT count(*)::int AS n FROM users'))[0].n, 3);"),
      pgt('a deleted user can come back after deletion', '', "await mod.migrate(db);\nawait db.query(\"INSERT INTO users (email) VALUES ('bo@x.io')\");\nawait db.query(\"UPDATE users SET deleted_at = now() WHERE email = 'bo@x.io'\");\nawait db.query(\"INSERT INTO users (email) VALUES ('bo@x.io')\");\nassert.equal((await rows(\"SELECT count(*)::int AS n FROM users WHERE deleted_at IS NULL\"))[0].n, 1);"),
      pgt('events must end after they start', '', "await mod.migrate(db);\nawait db.query(\"INSERT INTO users (email) VALUES ('a@x.io')\");\nawait db.query(\"INSERT INTO events (user_id, starts_at, ends_at) VALUES (1, '2026-01-01T10:00Z', '2026-01-01T11:00Z')\");\nawait assert.rejects(db.query(\"INSERT INTO events (user_id, starts_at, ends_at) VALUES (1, '2026-01-01T10:00Z', '2026-01-01T10:00Z')\"), (e) => e.code === '23514', 'equal times must fail the CHECK');"),
      pgt('events need a real user', '', "await mod.migrate(db);\nawait assert.rejects(db.query(\"INSERT INTO events (user_id, starts_at, ends_at) VALUES (99, '2026-01-01T10:00Z', '2026-01-01T11:00Z')\"), (e) => e.code === '23503');"),
    ],
    hints: ['A unique index can be partial and on an expression: `ON users (lower(email)) WHERE deleted_at IS NULL`.', 'Put the CHECK in the table definition: `CHECK (ends_at > starts_at)`.'],
    explanation: 'The expression makes the rule case-insensitive and the `WHERE` makes it ignore deleted rows: the exact business rule "one live account per email". Writing it as a migration means every writer (API, scripts, jobs) is held to it. The CHECK catches zero-length and backwards events from any source, including the next bug in the API.',
    skills: ['schema-design', 'soft-delete'],
  }),
  codeEx({
    slug: 'soft-delete-user',
    title: 'Soft delete and re-signup',
    prompt: [
      'The table already has the partial unique index from the previous exercise: `users (id, email, deleted_at)` with live emails unique case-insensitively.',
      '',
      'Export `async function softDelete(db, id)` (set `deleted_at = now()` on a **live** user; return `true` if a row changed, `false` otherwise) and `async function liveUserByEmail(db, email)` (return `{ id, email }` of the live user with that email, compared case-insensitively, or `null`).',
    ].join('\n'),
    starter: L(SA('softDelete(db, id)'), SA('liveUserByEmail(db, email)')),
    solution: L(
      'export async function softDelete(db, id) {',
      "  const { rows } = await db.query('UPDATE users SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL RETURNING id', [id]);",
      '  return rows.length === 1;',
      '}',
      '',
      'export async function liveUserByEmail(db, email) {',
      "  const { rows } = await db.query('SELECT id, email FROM users WHERE lower(email) = lower($1) AND deleted_at IS NULL', [email]);",
      '  return rows[0] ?? null;',
      '}',
    ),
    tests: [
      pgt('soft delete marks only live users', "CREATE TABLE users (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email text NOT NULL, deleted_at timestamptz); CREATE UNIQUE INDEX u_live ON users (lower(email)) WHERE deleted_at IS NULL; INSERT INTO users (email) VALUES ('a@x.io');", has('softDelete') + "assert.equal(await mod.softDelete(db, 1), true);\nassert.equal(await mod.softDelete(db, 1), false, 'already deleted');\nassert.equal(await mod.softDelete(db, 9), false, 'no such user');"),
      pgt('lookups ignore deleted rows and case', "CREATE TABLE users (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email text NOT NULL, deleted_at timestamptz); CREATE UNIQUE INDEX u_live ON users (lower(email)) WHERE deleted_at IS NULL; INSERT INTO users (email, deleted_at) VALUES ('ada@x.io', now()); INSERT INTO users (email) VALUES ('Ada@X.io');", has('liveUserByEmail') + "assert.deepStrictEqual(await mod.liveUserByEmail(db, 'ADA@x.io'), { id: 2, email: 'Ada@X.io' });\nassert.equal(await mod.liveUserByEmail(db, 'bo@x.io'), null);"),
      pgt('after a soft delete the email is free again', "CREATE TABLE users (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email text NOT NULL, deleted_at timestamptz); CREATE UNIQUE INDEX u_live ON users (lower(email)) WHERE deleted_at IS NULL; INSERT INTO users (email) VALUES ('c@x.io');", "await mod.softDelete(db, 1);\nassert.equal(await mod.liveUserByEmail(db, 'c@x.io'), null);\nawait db.query(\"INSERT INTO users (email) VALUES ('C@x.io')\");\nassert.deepStrictEqual(await mod.liveUserByEmail(db, 'c@x.io'), { id: 2, email: 'C@x.io' });"),
    ],
    hints: ['Add `AND deleted_at IS NULL` to both the UPDATE and the SELECT.', 'Compare `lower(email) = lower($1)`, the same expression the unique index uses.'],
    explanation: 'Every query on a soft-deleted table needs the `deleted_at IS NULL` scope, or deleted users reappear in lookups. Using the same `lower(email)` expression as the index keeps lookups and the uniqueness rule in agreement (and lets Postgres use that index for the lookup).',
    skills: ['soft-delete', 'schema-design'],
    reviewOf: ref(M, 'partial-unique-checks', 'migrate-users'),
  }),
  parsonsEx({
    slug: 'parsons-partial-index',
    prompt: 'Arrange the migration: a table with a CHECK, then the partial, case-insensitive unique index.',
    lines: [
      'CREATE TABLE members (',
      '  id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,',
      '  email text NOT NULL,',
      "  role text NOT NULL CHECK (role IN ('owner', 'member')),",
      '  deleted_at timestamptz',
      ');',
      'CREATE UNIQUE INDEX members_email_live ON members (lower(email)) WHERE deleted_at IS NULL;',
    ],
    distractors: ['  email text NOT NULL UNIQUE,'],
    hints: ['A plain UNIQUE on email would block re-signup after a soft delete.'],
    explanation: 'The column-level `UNIQUE` distractor would make every email unique forever, deleted or not, and case-sensitively. The separate partial expression index states the real rule.',
  }),
  typedFlashcard({
    slug: 'card-check-code',
    front: 'Which SQLSTATE code does Postgres raise when a `CHECK` constraint fails?',
    back: '`23514` (check_violation).',
    accept: ['23514'],
    explanation: 'Map it to a 400 response: the request carried data that breaks a rule of the domain.',
  }),
  stepsEx({
    slug: 'steps-why-constraint',
    prompt: 'Decide where a rule belongs.',
    steps: [
      { text: 'Rule: "an invoice total is never negative". The API validates it. A nightly import script writes invoices directly.', question: 'Where must the rule live so the import obeys it?', options: ['In a CHECK constraint on the table', 'Only in the API request validation code', 'In the import script\'s README', 'In a code review checklist'], answer: 0 },
      { text: 'A `CHECK (total_cents >= 0)` holds for every writer. Rule: "one live account per email, ignoring case".', question: 'Which constraint states that one?', options: ['A partial unique index on lower(email)', 'A CHECK constraint on the email column', 'A foreign key from email to accounts', 'A NOT NULL constraint on the email'], answer: 0 },
      { text: 'A CHECK only sees one row, so cross-row rules need a unique index (here partial, on an expression), a foreign key, or a transaction. Keep the API validation too: it gives friendly field errors before the database has to say no.' },
    ],
    hints: ['A CHECK sees one row; uniqueness is about many rows.'],
    explanation: 'Validation in the API is for good error messages; constraints are for guarantees. Both are needed, because only constraints cover every writer.',
    skills: ['schema-design'],
  }),
]);

export default module_(M, 'Upserts and Constraints', [upserts, partial]);
