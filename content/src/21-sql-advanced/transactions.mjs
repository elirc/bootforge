import { lesson, quiz, codeEx, code } from '../_lib.mjs';
import { scriptEx } from './_sql.mjs';

const ACCOUNTS_SETUP = `
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec("CREATE TABLE accounts (id INTEGER PRIMARY KEY, owner TEXT NOT NULL, balance_cents INTEGER NOT NULL CHECK (balance_cents >= 0))");
db.exec("INSERT INTO accounts (id, owner, balance_cents) VALUES (1, 'ada', 10000), (2, 'grace', 2500)");
const balances = () => db.prepare('SELECT id, balance_cents FROM accounts ORDER BY id').all().map((r) => ({ ...r }));
`;

const CONTACTS_SETUP = `
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec("CREATE TABLE contacts (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL)");
db.exec("INSERT INTO contacts (email, name) VALUES ('ada@example.com', 'Ada')");
const emails = () => db.prepare('SELECT email FROM contacts ORDER BY email').all().map((r) => r.email);
`;

const LEDGER_SETUP = `
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec("CREATE TABLE ledger (id INTEGER PRIMARY KEY, note TEXT NOT NULL)");
`;

export default lesson(
  'transactions',
  'Transactions & Rollback',
  `
## All or nothing

A single SQL statement is already atomic — it fully happens or fully doesn't. But real operations span **several** statements: debit one account, credit another. If the process dies (or a constraint fires) between the two, money evaporates. A **transaction** extends all-or-nothing across the whole group:

\`\`\`js
export function transfer(db, fromId, toId, amountCents) {
  db.exec('BEGIN');
  try {
    db.prepare('UPDATE accounts SET balance_cents = balance_cents - ? WHERE id = ?').run(amountCents, fromId);
    db.prepare('UPDATE accounts SET balance_cents = balance_cents + ? WHERE id = ?').run(amountCents, toId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
\`\`\`

Line by line: \`BEGIN\` opens the transaction — from here, changes are provisional. The debit runs; if the account has a \`CHECK (balance_cents >= 0)\` and the amount overdraws it, this statement **throws**. Control jumps to catch, \`ROLLBACK\` discards every provisional change (including any that already succeeded), and the rethrow tells the caller. On the happy path both updates land and \`COMMIT\` makes them permanent together.

The try/catch shape is not optional decoration. Skip the ROLLBACK and the connection is **left inside an open transaction** — the next \`BEGIN\` throws \`cannot start a transaction within a transaction\`, and a connection pool would hand that poisoned connection to an unrelated request.

### Common mistakes

- No transaction at all: each statement auto-commits, and a failure midway leaves the earlier writes applied — the half-finished state transactions exist to prevent.
- Catching the error but forgetting ROLLBACK (poisoned connection) or forgetting to **rethrow** (caller believes the operation succeeded).
- Doing slow non-database work inside a transaction — keep them short; they hold locks.
`,
  [
    quiz({
      slug: 'quiz-why-transactions',
      prompt: 'A money transfer debits account A, then credits account B. Without a transaction, what can go wrong?',
      options: [
        'If the credit fails after the debit already auto-committed, the money is simply gone: a half-applied operation persists',
        'Nothing — each statement is atomic, so the pair is too',
        'The database detects that the two statements are related and quietly groups them into a single transaction automatically',
        'Only read queries can interleave incorrectly; writes are safe',
      ],
      answer: 0,
      skills: ['sql-transactions'],
      explanation:
        'Per-statement atomicity does not compose by itself: outside a transaction each statement commits the moment it finishes, so a failure between the two leaves the debit permanent and the credit absent. BEGIN...COMMIT is precisely the tool that makes "both or neither" true for a *group*.',
    }),
    quiz({
      slug: 'quiz-rollback-semantics',
      prompt: 'Inside a transaction, two UPDATEs have succeeded when the third statement throws. You run ROLLBACK. What is the state?',
      options: [
        'All three are undone: the database returns to its state at BEGIN and the connection is ready for new work',
        'The two successful updates stay; only the failed one is undone',
        'The data reverts to its state at BEGIN, but the connection is left unusable and must be closed and reopened',
        'ROLLBACK only works before any statement has succeeded',
      ],
      answer: 0,
      skills: ['sql-transactions'],
      explanation:
        'ROLLBACK discards every provisional change since BEGIN, successful statements included — that is the whole point: the transaction is the unit, not the statement. Afterwards the connection is clean and usable; nothing needs reopening. (Keeping the first two updates is what would happen with NO transaction — the failure mode, not the feature.)',
    }),
    quiz({
      slug: 'quiz-forgot-rollback',
      prompt: 'Your code runs BEGIN, a statement throws, you catch the error and return — without ROLLBACK. What happens on this connection\'s next `db.exec("BEGIN")`?',
      options: [
        "It throws 'cannot start a transaction within a transaction': the old one is still open, its changes still pending",
        'Nothing — BEGIN silently commits the previous transaction first',
        'The new BEGIN works and the old changes are auto-rolled-back',
        'SQLite detects the earlier error and rolls the failed transaction back automatically in all cases, so the new BEGIN just succeeds',
      ],
      answer: 0,
      skills: ['sql-transactions'],
      explanation:
        'A failed statement does not end the transaction — the connection stays inside it, half-applied changes pending, until an explicit COMMIT or ROLLBACK. The next BEGIN then collides. This is why the catch block must ROLLBACK before rethrowing, and why the tests in this lesson always exercise your function again after a failure.',
    }),
    codeEx({
      slug: 'transfer-rollback',
      title: 'An atomic transfer',
      prompt: code`
        Write \`transfer(db, fromId, toId, amountCents)\` for an \`accounts\` table (\`id, owner, balance_cents\`) that carries \`CHECK (balance_cents >= 0)\`.

        Contract:
        - Debit \`fromId\` by \`amountCents\`, credit \`toId\` by the same, **atomically** — wrap both UPDATEs in BEGIN/COMMIT.
        - An overdraft makes the debit UPDATE throw (the CHECK fires). ROLL BACK and rethrow: after a failed transfer, both balances must be exactly as before, and the connection must be clean enough to run another transfer.
        - On success return \`{ from, to }\` — the two new balances in cents (SELECT them after the updates, inside the transaction).

        The db is handed to you; use \`db.exec(...)\` for BEGIN/COMMIT/ROLLBACK and \`db.prepare(...).run/get\` for the rest.
      `,
      starter: code`
        // transfer(db, fromId, toId, amountCents)
        // -> { from, to } new balances on success
        // -> throws + leaves NOTHING changed on failure (rollback!)
        export function transfer(db, fromId, toId, amountCents) {
          // your code here
        }
      `,
      solution: code`
        export function transfer(db, fromId, toId, amountCents) {
          db.exec('BEGIN');
          try {
            db.prepare('UPDATE accounts SET balance_cents = balance_cents - ? WHERE id = ?').run(amountCents, fromId);
            db.prepare('UPDATE accounts SET balance_cents = balance_cents + ? WHERE id = ?').run(amountCents, toId);
            const from = db.prepare('SELECT balance_cents FROM accounts WHERE id = ?').get(fromId).balance_cents;
            const to = db.prepare('SELECT balance_cents FROM accounts WHERE id = ?').get(toId).balance_cents;
            db.exec('COMMIT');
            return { from, to };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        {
          name: 'a valid transfer moves the money and returns both new balances',
          code: `
assert.equal(typeof mod.transfer, 'function', 'export a function named transfer');
${ACCOUNTS_SETUP}
const result = mod.transfer(db, 1, 2, 4000);
assert.deepStrictEqual(result, { from: 6000, to: 6500 });
assert.deepStrictEqual(balances(), [ { id: 1, balance_cents: 6000 }, { id: 2, balance_cents: 6500 } ]);
`,
        },
        {
          name: 'an overdraft throws and leaves both balances untouched',
          code: `
assert.equal(typeof mod.transfer, 'function', 'export a function named transfer');
${ACCOUNTS_SETUP}
assert.throws(() => mod.transfer(db, 2, 1, 99999), undefined, 'overdrawing must throw');
assert.deepStrictEqual(balances(), [ { id: 1, balance_cents: 10000 }, { id: 2, balance_cents: 2500 } ], 'a failed transfer must change nothing — roll the debit back');
`,
        },
        {
          name: 'after a failure the connection is clean: a following transfer succeeds',
          code: `
assert.equal(typeof mod.transfer, 'function', 'export a function named transfer');
${ACCOUNTS_SETUP}
try { mod.transfer(db, 2, 1, 99999); } catch {}
const result = mod.transfer(db, 1, 2, 1000);
assert.deepStrictEqual(result, { from: 9000, to: 3500 }, 'the failed attempt must not leave an open transaction behind');
`,
        },
      ],
      difficulty: 2,
      hints: [
        'Shape: db.exec("BEGIN"); try { ...updates...; db.exec("COMMIT"); } catch (err) { db.exec("ROLLBACK"); throw err; }',
        'Read the two new balances with .get() between the updates and the COMMIT.',
        'The third test fails if you forget ROLLBACK — the leftover open transaction makes the next BEGIN throw.',
      ],
      explanation:
        'The CHECK constraint is the failure injector: overdrawing makes the debit throw mid-transaction, and the catch block\'s ROLLBACK discards the opened transaction so nothing persists and the connection stays clean. The rethrow matters as much as the rollback — swallowing the error would report a transfer that never happened. This BEGIN/try/COMMIT/catch/ROLLBACK/rethrow shape is the standard transactional wrapper in every driver.',
      skills: ['sql-transactions', 'data-integrity'],
    }),
    codeEx({
      slug: 'insert-all-or-nothing',
      reviewOf: 'sql-advanced/transactions-upserts/transactions/with-transaction-helper',
      title: 'All-or-nothing batch insert',
      prompt: code`
        Write \`insertAll(db, contacts)\` for a \`contacts\` table (\`id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL\`).

        \`contacts\` is an array of \`{ email, name }\`. Insert them all inside one transaction and return the number inserted. If **any** insert fails (e.g. a duplicate email — possibly duplicating a row already in the table, possibly another row of the same batch), roll back so that **none** of the batch is left behind, and rethrow.
      `,
      starter: code`
        // insertAll(db, contacts) -> count inserted (all of them, or throws with none inserted)
        export function insertAll(db, contacts) {
          // your code here
        }
      `,
      solution: code`
        export function insertAll(db, contacts) {
          db.exec('BEGIN');
          try {
            const stmt = db.prepare('INSERT INTO contacts (email, name) VALUES (?, ?)');
            for (const c of contacts) stmt.run(c.email, c.name);
            db.exec('COMMIT');
            return contacts.length;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        {
          name: 'a clean batch inserts every row and returns the count',
          code: `
assert.equal(typeof mod.insertAll, 'function', 'export a function named insertAll');
${CONTACTS_SETUP}
const n = mod.insertAll(db, [ { email: 'grace@example.com', name: 'Grace' }, { email: 'linus@example.com', name: 'Linus' } ]);
assert.equal(n, 2);
assert.deepStrictEqual(emails(), ['ada@example.com', 'grace@example.com', 'linus@example.com']);
`,
        },
        {
          name: 'a batch whose LAST row collides leaves no trace of the earlier rows',
          code: `
assert.equal(typeof mod.insertAll, 'function', 'export a function named insertAll');
${CONTACTS_SETUP}
assert.throws(() => mod.insertAll(db, [ { email: 'grace@example.com', name: 'Grace' }, { email: 'ada@example.com', name: 'Imposter' } ]), /UNIQUE/, 'the duplicate email must throw');
assert.deepStrictEqual(emails(), ['ada@example.com'], 'grace was inserted before the failure — the rollback must take her row with it');
`,
        },
        {
          name: 'after a failed batch the connection accepts a new batch',
          code: `
assert.equal(typeof mod.insertAll, 'function', 'export a function named insertAll');
${CONTACTS_SETUP}
try { mod.insertAll(db, [ { email: 'grace@example.com', name: 'Grace' }, { email: 'ada@example.com', name: 'Imposter' } ]); } catch {}
const n = mod.insertAll(db, [ { email: 'margaret@example.com', name: 'Margaret' } ]);
assert.equal(n, 1);
assert.deepStrictEqual(emails(), ['ada@example.com', 'margaret@example.com']);
`,
        },
      ],
      difficulty: 2,
      hints: [
        'Prepare the INSERT once, loop over the batch calling .run — all between BEGIN and COMMIT.',
        'The second test is the heart of it: a row that succeeded earlier in the loop must vanish when a later row fails.',
      ],
      explanation:
        'Without the transaction, the loop would commit each contact as it goes and the duplicate at position 2 would strand Grace in the table — a partially imported batch, the classic data-loading bug. The transaction converts the loop into one atomic unit: the UNIQUE violation throws, ROLLBACK erases the earlier insert, and the rethrown error carries the cause to the caller while the connection stays serviceable.',
      skills: ['sql-transactions', 'data-integrity'],
    }),
    codeEx({
      slug: 'with-transaction-helper',
      title: 'Challenge: a withTransaction helper',
      prompt: code`
        Every transactional function you have written repeats the same scaffold. Extract it: write \`withTransaction(db, fn)\` that

        - runs \`db.exec('BEGIN')\`,
        - calls \`fn(db)\`,
        - COMMITs and **returns \`fn\`'s return value** on success,
        - ROLLBACKs and rethrows the original error if \`fn\` throws.

        The function \`fn\` is a black box — it may run any statements and may throw at any point.
      `,
      starter: code`
        // withTransaction(db, fn) -> fn's return value; rolls back + rethrows on failure
        export function withTransaction(db, fn) {
          // your code here
        }
      `,
      solution: code`
        export function withTransaction(db, fn) {
          db.exec('BEGIN');
          try {
            const result = fn(db);
            db.exec('COMMIT');
            return result;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        {
          name: 'commits the callback\'s writes and returns its value',
          code: `
assert.equal(typeof mod.withTransaction, 'function', 'export a function named withTransaction');
${LEDGER_SETUP}
const out = mod.withTransaction(db, (d) => {
  d.prepare("INSERT INTO ledger (note) VALUES ('a')").run();
  d.prepare("INSERT INTO ledger (note) VALUES ('b')").run();
  return 'done';
});
assert.equal(out, 'done', 'the callback return value must pass through');
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ledger').get().n, 2);
`,
        },
        {
          name: 'rolls back everything the callback wrote before throwing, and rethrows the same error',
          code: `
assert.equal(typeof mod.withTransaction, 'function', 'export a function named withTransaction');
${LEDGER_SETUP}
const boom = new Error('midway failure');
let caught = null;
try {
  mod.withTransaction(db, (d) => {
    d.prepare("INSERT INTO ledger (note) VALUES ('a')").run();
    throw boom;
  });
} catch (err) { caught = err; }
assert.equal(caught, boom, 'the original error object must be rethrown');
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ledger').get().n, 0, "the insert before the throw must be rolled back");
`,
        },
        {
          name: 'the connection is reusable: a second withTransaction succeeds after a failed one',
          code: `
assert.equal(typeof mod.withTransaction, 'function', 'export a function named withTransaction');
${LEDGER_SETUP}
try { mod.withTransaction(db, (d) => { d.prepare("INSERT INTO ledger (note) VALUES ('a')").run(); throw new Error('x'); }); } catch {}
mod.withTransaction(db, (d) => d.prepare("INSERT INTO ledger (note) VALUES ('clean')").run());
const notes = db.prepare('SELECT note FROM ledger ORDER BY id').all().map((r) => r.note);
assert.deepStrictEqual(notes, ['clean']);
`,
        },
      ],
      difficulty: 3,
      hints: [
        'It is the transfer scaffold with fn(db) where the statements were.',
        'Capture fn\'s return value before COMMIT so you can return it after.',
        'Rethrow the caught error itself — tests check it is the same object, not a copy.',
      ],
      explanation:
        'Factoring the scaffold into a higher-order function means the BEGIN/COMMIT/ROLLBACK choreography is written once and audited once — application code shrinks to withTransaction(db, (d) => { ...intent... }). Returning fn\'s value and rethrowing the original error make the wrapper transparent: callers cannot tell it is there until something fails, which is exactly when it earns its keep. Drivers ship this exact helper (e.g. better-sqlite3\'s .transaction()).',
      skills: ['sql-transactions', 'error-handling'],
    }),
    scriptEx({
      slug: 'migration-add-column',
      title: 'A transactional migration script',
      prompt: code`
        The \`subscribers\` table (\`id INTEGER PRIMARY KEY, email TEXT NOT NULL, plan TEXT NOT NULL\`, seeded with ada@example.com/pro and grace@example.com/free) needs a \`status\` column. Export \`migration\` — a SQL script that, **inside one BEGIN...COMMIT transaction**:

        1. \`ALTER TABLE subscribers ADD COLUMN status TEXT NOT NULL DEFAULT 'active';\`
        2. Backfills: \`UPDATE subscribers SET status = 'trial' WHERE plan = 'free';\`

        Both statements between BEGIN; and COMMIT; so a failure in the backfill could never strand a half-migrated schema.
      `,
      seed: `CREATE TABLE subscribers (id INTEGER PRIMARY KEY, email TEXT NOT NULL, plan TEXT NOT NULL);\nINSERT INTO subscribers (id, email, plan) VALUES (1, 'ada@example.com', 'pro'), (2, 'grace@example.com', 'free');`,
      solutionSql:
        "BEGIN;\nALTER TABLE subscribers ADD COLUMN status TEXT NOT NULL DEFAULT 'active';\nUPDATE subscribers SET status = 'trial' WHERE plan = 'free';\nCOMMIT;",
      probes: [
        {
          name: 'the column exists with the right default and the backfill landed',
          code: `
const rows = db.prepare('SELECT id, email, status FROM subscribers ORDER BY id').all().map((r) => ({ ...r }));
assert.deepStrictEqual(rows, [
  { id: 1, email: 'ada@example.com', status: 'active' },
  { id: 2, email: 'grace@example.com', status: 'trial' },
], 'pro stays active (the DEFAULT), free is backfilled to trial');
`,
        },
        {
          name: 'the transaction is closed — new work proceeds normally',
          code: `
db.exec('BEGIN');
db.prepare("INSERT INTO subscribers (email, plan, status) VALUES ('linus@example.com', 'pro', 'active')").run();
db.exec('COMMIT');
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM subscribers').get().n, 3, 'the migration script must COMMIT — a dangling transaction would break this');
`,
        },
        {
          name: 'new rows default to active and status can never be NULL',
          code: `
db.prepare("INSERT INTO subscribers (email, plan) VALUES ('linus@example.com', 'free')").run();
assert.equal(db.prepare("SELECT status FROM subscribers WHERE email = 'linus@example.com'").get().status, 'active', 'the DEFAULT applies to new rows; the backfill ran once');
assert.throws(() => db.prepare("INSERT INTO subscribers (email, plan, status) VALUES ('ken@example.com', 'pro', NULL)").run(), /NOT NULL/, 'status must be declared NOT NULL');
`,
        },
        {
          name: 'both statements sit between BEGIN and COMMIT',
          code: `
const sql = mod.migration.replace(/--[^\\n]*/g, '').trim();
assert.match(sql, /^BEGIN\\b/i, 'start the script with BEGIN;');
assert.match(sql, /\\bCOMMIT\\s*;?$/i, 'end the script with COMMIT;');
assert.match(sql, /BEGIN[\\s\\S]*ALTER TABLE[\\s\\S]*UPDATE[\\s\\S]*COMMIT/i, 'the ALTER and the backfill UPDATE both go inside the transaction');
`,
        },
      ],
      difficulty: 2,
      hints: [
        'A SQL script version of the JS pattern: BEGIN; ...statements...; COMMIT; — semicolons between every statement.',
        "ADD COLUMN with NOT NULL requires a DEFAULT — existing rows need a value the instant the column exists.",
      ],
      explanation:
        "Schema changes are multi-statement operations too, and the same atomicity argument applies: if the backfill failed after the ALTER, a committed half-migration would leave prod and the migration ledger disagreeing. The DEFAULT is load-bearing twice — it legalizes NOT NULL on a populated table, then keeps serving rows that aren't backfilled. The second probe guards the subtle bug: a script that forgets COMMIT leaves the connection wedged inside the transaction.",
      skills: ['sql-transactions', 'schema-design'],
    }),
  ]
);
