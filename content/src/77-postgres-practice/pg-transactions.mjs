import { lesson, module_, codeEx, quiz, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { typedFlashcard } from '../_formats.mjs';
import { ref, has, SA, L, pgt } from './_local.mjs';

const M = 'pg-transactions';

const ACCOUNTS = "CREATE TABLE accounts (id int PRIMARY KEY, owner text NOT NULL, balance_cents int NOT NULL CHECK (balance_cents >= 0)); CREATE TABLE ledger (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, from_id int NOT NULL, to_id int NOT NULL, cents int NOT NULL CHECK (cents > 0)); INSERT INTO accounts VALUES (1, 'ana', 1000), (2, 'bo', 200);";
const JOBS = "CREATE TABLE jobs (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, kind text NOT NULL, status text NOT NULL DEFAULT 'queued', worker text, attempts int NOT NULL DEFAULT 0, run_at timestamptz NOT NULL DEFAULT now()); INSERT INTO jobs (kind, run_at) VALUES ('email', '2026-01-01T00:00Z'), ('thumbnail', '2026-01-01T00:01Z'), ('later', '2999-01-01T00:00Z');";

// ---------------------------------------------------------------- Lesson 1: transactions in code
const tx = lesson('transactions-in-code', 'Transactions from Application Code', `
## All of it, or none of it

A money transfer is two updates and a ledger insert. If the process crashes, or a constraint fails, after the first update, the money has vanished. A **transaction** makes the group atomic: \`COMMIT\` applies every change, \`ROLLBACK\` (or any error) applies none.

With node-postgres you check out one client and run \`BEGIN\` / \`COMMIT\` / \`ROLLBACK\` on it (every statement of a transaction must use the **same connection**). PGlite (and many drivers) wrap that in a helper:

~~~js
await db.transaction(async (tx) => {
  await tx.query('UPDATE accounts SET balance_cents = balance_cents - $2 WHERE id = $1', [from, cents]);
  await tx.query('UPDATE accounts SET balance_cents = balance_cents + $2 WHERE id = $1', [to, cents]);
  await tx.query('INSERT INTO ledger (from_id, to_id, cents) VALUES ($1, $2, $3)', [from, to, cents]);
});   // commits when the callback resolves, rolls back when it throws
~~~

Walk through it: every query uses \`tx\`, not \`db\` (a query on \`db\` inside the callback would run outside the transaction). If the first update drives the balance below zero, the \`CHECK (balance_cents >= 0)\` raises \`23514\`, the callback throws, and nothing is applied.

### Keep transactions short

A transaction holds locks on the rows it changed until it ends. No HTTP calls, no waiting on users, no sleeping inside one: do the slow work before, or after with an outbox.

### Common mistakes

- Using \`db\` instead of \`tx\` inside the callback.
- Catching an error inside the callback and continuing, so the transaction commits half the work.
- Calling a payment API inside a transaction that holds row locks.
`, [
  quiz({
    slug: 'quiz-tx-same-client',
    prompt: 'With node-postgres, why must `BEGIN`, the updates and `COMMIT` run on one checked-out client rather than on `pool.query`?',
    options: [
      'The pool may send each query to another connection',
      'pool.query cannot run UPDATE statements',
      'COMMIT is only valid inside a stored procedure',
      'The pool runs all statements in one transaction already',
    ],
    answer: 0,
    hints: ['What does a pool do with each query?'],
    explanation: 'Each `pool.query` may run on a different connection, and transaction state lives on a connection. `BEGIN` on one connection and the updates on another means the updates are not in the transaction at all.',
    skills: ['sql-transactions'],
  }),
  fillEx({
    slug: 'fill-pg-client-tx',
    prompt: 'Complete the node-postgres transaction on one checked-out client.',
    template: "const client = await pool.connect();\ntry {\n  await client.query('___');\n  await client.query('UPDATE accounts SET balance_cents = balance_cents - $2 WHERE id = $1', [from, cents]);\n  await client.query('___');\n} catch (err) {\n  await client.query('___');\n  throw err;\n} finally {\n  client.release();\n}",
    blanks: [['BEGIN', 'begin'], ['COMMIT', 'commit'], ['ROLLBACK', 'rollback']],
    hints: ['Start, finish, undo.'],
    explanation: 'BEGIN, COMMIT on success and ROLLBACK on any error, all on the same client, then release the client back to the pool in `finally` whatever happened.',
    skills: ['sql-transactions'],
  }),
  codeEx({
    slug: 'transfer',
    title: 'A transfer that cannot half-happen',
    difficulty: 3,
    prompt: [
      'Tables: `accounts (id, owner, balance_cents int check (balance_cents >= 0))` and `ledger (id identity, from_id, to_id, cents int check (cents > 0))`.',
      '',
      'Export `async function transfer(db, fromId, toId, cents)` using `db.transaction(async (tx) => ...)`:',
      '',
      "- debit `fromId` and credit `toId` relative to their current balances, and insert a ledger row, all in one transaction;",
      "- return `{ ok: true, balances: { [fromId]: n, [toId]: m } }` with the new balances (read from `RETURNING`);",
      "- if the sender has too little money (the CHECK fails, `23514`) return `{ ok: false, error: 'insufficient_funds' }`; if either account does not exist, return `{ ok: false, error: 'unknown_account' }`. In both cases **nothing** may change, including the ledger.",
    ].join('\n'),
    starter: SA('transfer(db, fromId, toId, cents)'),
    solution: L(
      'class UnknownAccount extends Error {}',
      '',
      'export async function transfer(db, fromId, toId, cents) {',
      '  try {',
      '    return await db.transaction(async (tx) => {',
      "      const debit = await tx.query('UPDATE accounts SET balance_cents = balance_cents - $2 WHERE id = $1 RETURNING balance_cents', [fromId, cents]);",
      "      const credit = await tx.query('UPDATE accounts SET balance_cents = balance_cents + $2 WHERE id = $1 RETURNING balance_cents', [toId, cents]);",
      '      if (debit.rows.length === 0 || credit.rows.length === 0) throw new UnknownAccount();',
      "      await tx.query('INSERT INTO ledger (from_id, to_id, cents) VALUES ($1, $2, $3)', [fromId, toId, cents]);",
      '      return { ok: true, balances: { [fromId]: debit.rows[0].balance_cents, [toId]: credit.rows[0].balance_cents } };',
      '    });',
      '  } catch (err) {',
      "    if (err instanceof UnknownAccount) return { ok: false, error: 'unknown_account' };",
      "    if (err?.code === '23514') return { ok: false, error: 'insufficient_funds' };",
      '    throw err;',
      '  }',
      '}',
    ),
    tests: [
      pgt('moves money and writes the ledger', ACCOUNTS, has('transfer') + "assert.deepStrictEqual(await mod.transfer(db, 1, 2, 300), { ok: true, balances: { 1: 700, 2: 500 } });\nassert.deepStrictEqual(await rows('SELECT from_id, to_id, cents FROM ledger'), [{ from_id: 1, to_id: 2, cents: 300 }]);"),
      pgt('insufficient funds change nothing', ACCOUNTS, "assert.deepStrictEqual(await mod.transfer(db, 2, 1, 500), { ok: false, error: 'insufficient_funds' });\nassert.deepStrictEqual(await rows('SELECT id, balance_cents FROM accounts ORDER BY id'), [{ id: 1, balance_cents: 1000 }, { id: 2, balance_cents: 200 }]);\nassert.deepStrictEqual(await rows('SELECT * FROM ledger'), []);"),
      pgt('an unknown receiver rolls back the debit', ACCOUNTS, "assert.deepStrictEqual(await mod.transfer(db, 1, 99, 100), { ok: false, error: 'unknown_account' });\nassert.deepStrictEqual(await rows('SELECT balance_cents FROM accounts WHERE id = 1'), [{ balance_cents: 1000 }], 'the debit must be rolled back');\nassert.deepStrictEqual(await rows('SELECT * FROM ledger'), []);"),
      pgt('an unknown sender changes nothing', ACCOUNTS, "assert.deepStrictEqual(await mod.transfer(db, 42, 2, 100), { ok: false, error: 'unknown_account' });\nassert.deepStrictEqual(await rows('SELECT balance_cents FROM accounts WHERE id = 2'), [{ balance_cents: 200 }]);"),
      pgt('balances are updated relative to the current value', ACCOUNTS, "await mod.transfer(db, 1, 2, 100);\nawait mod.transfer(db, 1, 2, 100);\nassert.deepStrictEqual(await rows('SELECT id, balance_cents FROM accounts ORDER BY id'), [{ id: 1, balance_cents: 800 }, { id: 2, balance_cents: 400 }]);\nassert.equal((await rows('SELECT count(*)::int AS n FROM ledger'))[0].n, 2);"),
    ],
    hints: ['Run every statement on `tx` inside `db.transaction`; throw to roll back.', 'Let the CHECK reject overdrafts (catch `23514` outside the transaction), and throw your own error when an UPDATE matched no row.'],
    explanation: 'Throwing out of the callback is the rollback: the unknown-receiver case is the important one, because the debit has already run when you find out. Letting the CHECK constraint detect overdrafts keeps the rule atomic (no read-then-decide race), and relative updates (`balance - $2`) mean concurrent transfers cannot overwrite each other\'s balance.',
    skills: ['sql-transactions', 'lost-updates'],
  }),
  codeEx({
    slug: 'create-order-tx',
    title: 'An order and its lines, atomically',
    prompt: [
      'Tables: `orders (id int identity, customer text not null)` and `order_lines (order_id int references orders(id), sku text not null, qty int not null check (qty > 0))`.',
      '',
      'Export `async function createOrder(db, customer, lines)` (lines are `{ sku, qty }`): insert the order and all its lines in **one transaction** and return the new order id. If any line is invalid (the database rejects it), throw, and leave **no** order behind. An empty `lines` array throws a `RangeError` before touching the database.',
    ].join('\n'),
    starter: SA('createOrder(db, customer, lines)'),
    solution: L(
      'export async function createOrder(db, customer, lines) {',
      "  if (lines.length === 0) throw new RangeError('an order needs at least one line');",
      '  return db.transaction(async (tx) => {',
      "    const { rows } = await tx.query('INSERT INTO orders (customer) VALUES ($1) RETURNING id', [customer]);",
      '    const orderId = rows[0].id;',
      '    for (const line of lines) {',
      "      await tx.query('INSERT INTO order_lines (order_id, sku, qty) VALUES ($1, $2, $3)', [orderId, line.sku, line.qty]);",
      '    }',
      '    return orderId;',
      '  });',
      '}',
    ),
    tests: [
      pgt('creates the order and its lines', 'CREATE TABLE orders (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, customer text NOT NULL); CREATE TABLE order_lines (order_id int NOT NULL REFERENCES orders(id), sku text NOT NULL, qty int NOT NULL CHECK (qty > 0));', has('createOrder') + "const id = await mod.createOrder(db, 'ana', [{ sku: 'a', qty: 1 }, { sku: 'b', qty: 2 }]);\nassert.equal(id, 1);\nassert.deepStrictEqual(await rows('SELECT order_id, sku, qty FROM order_lines ORDER BY sku'), [{ order_id: 1, sku: 'a', qty: 1 }, { order_id: 1, sku: 'b', qty: 2 }]);"),
      pgt('a bad line leaves no order behind', 'CREATE TABLE orders (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, customer text NOT NULL); CREATE TABLE order_lines (order_id int NOT NULL REFERENCES orders(id), sku text NOT NULL, qty int NOT NULL CHECK (qty > 0));', "await assert.rejects(mod.createOrder(db, 'bo', [{ sku: 'a', qty: 1 }, { sku: 'b', qty: 0 }]));\nassert.deepStrictEqual(await rows('SELECT * FROM orders'), []);\nassert.deepStrictEqual(await rows('SELECT * FROM order_lines'), []);"),
      pgt('empty orders are refused before any query', 'CREATE TABLE orders (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, customer text NOT NULL);', "let n = 0;\nconst spy = { query: (...a) => { n++; return db.query(...a); }, transaction: (fn) => { n++; return db.transaction(fn); } };\nawait assert.rejects(mod.createOrder(spy, 'cy', []), RangeError);\nassert.equal(n, 0);"),
    ],
    hints: ['`return db.transaction(async (tx) => { ... return orderId; })`.', 'Use `tx.query` for every insert; let errors propagate so the transaction rolls back.'],
    explanation: 'An order without its lines is corrupt data that every later query has to work around. Running the header and line inserts in one transaction, and letting the constraint error propagate, guarantees the pair is all-or-nothing.',
    skills: ['sql-transactions'],
    reviewOf: ref(M, 'transactions-in-code', 'transfer'),
  }),
  spotEx({
    slug: 'spot-db-not-tx',
    prompt: 'A failed line insert should roll back the whole order, but orders with no lines keep appearing. Which line is wrong?',
    code: code`
      export async function createOrder(db, customer, lines) {
        return db.transaction(async (tx) => {
          const { rows } = await tx.query('INSERT INTO orders (customer) VALUES ($1) RETURNING id', [customer]);
          for (const line of lines) {
            await db.query('INSERT INTO order_lines (order_id, sku, qty) VALUES ($1, $2, $3)', [rows[0].id, line.sku, line.qty]);
          }
          return rows[0].id;
        });
      }
    `,
    bugLines: [5],
    hints: ['Which client is each statement sent to?'],
    explanation: 'Line 5 uses `db` instead of `tx`, so the line inserts run outside the transaction (on a real pool, on another connection). With PGlite the call may even wait for the open transaction. Every statement in the callback must go through `tx`.',
    skills: ['sql-transactions'],
  }),
  spotEx({
    slug: 'spot-swallow-in-tx',
    prompt: 'A transfer to a closed account debits the sender but never credits anyone. Which line lets the transaction commit?',
    code: code`
      await db.transaction(async (tx) => {
        await tx.query('UPDATE accounts SET balance_cents = balance_cents - $2 WHERE id = $1', [from, cents]);
        try {
          await tx.query('UPDATE accounts SET balance_cents = balance_cents + $2 WHERE id = $1 AND open', [to, cents]);
        } catch (err) {
          log.warn('credit failed', { err: err.message });
        }
      });
    `,
    bugLines: [6],
    hints: ['How does the transaction helper decide between commit and rollback?'],
    explanation: 'The helper rolls back only when the callback throws. Line 6 logs the error and carries on, so the callback resolves and the debit commits. Also note that an UPDATE matching no row (a closed account) is not an error at all: check `rowCount` (or RETURNING) and throw.',
    skills: ['sql-transactions', 'error-handling'],
  }),
  typedFlashcard({
    slug: 'card-rollback',
    front: 'Which statement undoes every change since `BEGIN`?',
    back: '`ROLLBACK`',
    accept: ['ROLLBACK', 'rollback'],
    explanation: 'Transaction helpers issue it for you when the callback throws.',
  }),
]);

// ---------------------------------------------------------------- Lesson 2: job queues and locking
const queues = lesson('job-claims', 'Claiming Jobs with FOR UPDATE SKIP LOCKED', `
## A Postgres table as a work queue

Many apps run background jobs from a \`jobs\` table instead of a separate queue. The hard part is that several workers poll at once and must never run the same job twice. Postgres has a purpose-built tool:

~~~sql
UPDATE jobs
SET status = 'running', worker = $1, attempts = attempts + 1
WHERE id = (
  SELECT id FROM jobs
  WHERE status = 'queued' AND run_at <= now()
  ORDER BY run_at, id
  FOR UPDATE SKIP LOCKED
  LIMIT 1
)
RETURNING id, kind;
~~~

Walk through it: the subquery picks the oldest runnable job and **locks** its row (\`FOR UPDATE\`). \`SKIP LOCKED\` makes other workers skip rows already locked by someone else instead of waiting, so ten workers claim ten different jobs in parallel. The outer \`UPDATE\` marks the row as taken in the same statement, and \`RETURNING\` hands back what to run. No row back means there is nothing to do.

(PGlite runs one connection, so these exercises cannot show the parallel case, but the SQL is exactly what you run against a real Postgres server with many workers.)

### Isolation levels in one paragraph

Postgres defaults to **READ COMMITTED**: each statement sees data committed before it started. That is why single-statement patterns (conditional UPDATE, ON CONFLICT, SKIP LOCKED) are safe without extra locking. Multi-statement "read, decide, write" logic needs a row lock (\`SELECT ... FOR UPDATE\`) or **SERIALIZABLE**, which aborts one of two conflicting transactions with \`40001\`; the application must then retry it.

### Common mistakes

- \`SELECT\` a queued job, then \`UPDATE\` it in a second statement: two workers take the same job.
- \`FOR UPDATE\` without \`SKIP LOCKED\`: workers queue up behind one another.
- Forgetting \`run_at <= now()\`, so scheduled jobs run early.
`, [
  quiz({
    slug: 'quiz-skip-locked',
    prompt: 'Ten workers run the claim query at the same moment with `FOR UPDATE SKIP LOCKED`. There are 3 queued jobs. What happens?',
    options: [
      'Three get a job each; seven get no row',
      'All ten workers get the oldest job',
      'Nine workers wait until the first one commits',
      'The query fails with a deadlock error',
    ],
    answer: 0,
    hints: ['What does SKIP LOCKED do with a row another worker already locked?'],
    explanation: 'Each worker locks a different row and skips rows locked by others, so the three jobs go to three workers and the rest see an empty result immediately. Without SKIP LOCKED they would wait on each other; without FOR UPDATE they could all take the same job.',
    skills: ['background-jobs', 'db-locking'],
  }),
  codeEx({
    slug: 'claim-job',
    title: 'Claim the next runnable job',
    prompt: [
      "The table is `jobs (id identity, kind text, status text default 'queued', worker text, attempts int default 0, run_at timestamptz default now())`.",
      '',
      "Export `async function claimJob(db, worker, now)`: in **one statement**, take the oldest job (by `run_at`, then `id`) with `status = 'queued'` and `run_at <= now` (an ISO string parameter), set `status = 'running'`, `worker`, and `attempts = attempts + 1`, and return `{ id, kind, attempts }`, or `null` when there is nothing to run. Use `FOR UPDATE SKIP LOCKED` in the subquery.",
    ].join('\n'),
    starter: SA('claimJob(db, worker, now)'),
    solution: L(
      'export async function claimJob(db, worker, now) {',
      '  const { rows } = await db.query(',
      '    `UPDATE jobs SET status = \'running\', worker = $1, attempts = attempts + 1',
      '     WHERE id = (',
      "       SELECT id FROM jobs WHERE status = 'queued' AND run_at <= $2::timestamptz",
      '       ORDER BY run_at, id FOR UPDATE SKIP LOCKED LIMIT 1',
      '     )',
      '     RETURNING id, kind, attempts`,',
      '    [worker, now],',
      '  );',
      '  return rows[0] ?? null;',
      '}',
    ),
    tests: [
      pgt('claims the oldest runnable job', JOBS, has('claimJob') + "assert.deepStrictEqual(await mod.claimJob(db, 'w1', '2026-06-01T00:00Z'), { id: 1, kind: 'email', attempts: 1 });\nassert.deepStrictEqual(await rows('SELECT status, worker FROM jobs WHERE id = 1'), [{ status: 'running', worker: 'w1' }]);"),
      pgt('each claim takes a different job, then nothing', JOBS, "const a = await mod.claimJob(db, 'w1', '2026-06-01T00:00Z');\nconst b = await mod.claimJob(db, 'w2', '2026-06-01T00:00Z');\nconst c = await mod.claimJob(db, 'w3', '2026-06-01T00:00Z');\nassert.deepStrictEqual([a.id, b.id], [1, 2]);\nassert.equal(c, null, 'the job scheduled for 2999 is not runnable yet');"),
      pgt('scheduled jobs wait for their time', JOBS, "assert.equal(await mod.claimJob(db, 'w1', '2025-12-31T23:59Z'), null);\nassert.equal((await mod.claimJob(db, 'w1', '2026-01-01T00:00Z')).id, 1, 'run_at equal to now is runnable');"),
      pgt('one statement, with SKIP LOCKED', JOBS, "const texts = [];\nconst spy = { query: (text, params) => { texts.push(text); return db.query(text, params); } };\nawait mod.claimJob(spy, 'w1', '2026-06-01T00:00Z');\nassert.equal(texts.length, 1, 'a SELECT followed by an UPDATE lets two workers take the same job');\nassert.ok(/FOR\\s+UPDATE\\s+SKIP\\s+LOCKED/i.test(texts[0]));"),
    ],
    hints: ['`UPDATE jobs SET ... WHERE id = (SELECT id ... ORDER BY run_at, id FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING ...`.', 'Pass `now` as a parameter (`$2::timestamptz`) so tests and replays control the clock.'],
    explanation: 'The claim is one atomic statement: choose, lock, mark and return. On a real server with many workers, `SKIP LOCKED` lets them claim different jobs in parallel instead of blocking on the same row, and doing it in one statement removes the window where two workers both see the job as queued. Taking `now` as a parameter keeps scheduling testable.',
    skills: ['background-jobs', 'db-locking'],
  }),
  codeEx({
    slug: 'finish-job',
    title: 'Finish or retry with backoff',
    prompt: [
      "Export `async function finishJob(db, id, worker, outcome, now)`. Only a job that is `running` **and owned by `worker`** may be finished (otherwise return `'not_owner'` and change nothing).",
      '',
      "- `outcome === 'ok'`: set `status = 'done'`; return `'done'`.",
      "- `outcome === 'error'`: if `attempts < 3`, set `status = 'queued'`, clear `worker`, and set `run_at` to `now` plus `30 * 2^(attempts - 1)` seconds (30 s, 60 s, ...); return `'retry'`. Otherwise set `status = 'failed'`; return `'failed'`.",
      '',
      'Each outcome is **one** statement (use `CASE` in SQL, or branch in JS but keep the ownership check in the `WHERE`).',
    ].join('\n'),
    starter: SA('finishJob(db, id, worker, outcome, now)'),
    solution: L(
      'export async function finishJob(db, id, worker, outcome, now) {',
      "  if (outcome === 'ok') {",
      "    const { rows } = await db.query(\"UPDATE jobs SET status = 'done' WHERE id = $1 AND worker = $2 AND status = 'running' RETURNING status\", [id, worker]);",
      "    return rows.length ? 'done' : 'not_owner';",
      '  }',
      '  const { rows } = await db.query(',
      '    `UPDATE jobs SET',
      "       status = CASE WHEN attempts < 3 THEN 'queued' ELSE 'failed' END,",
      '       worker = CASE WHEN attempts < 3 THEN NULL ELSE worker END,',
      "       run_at = CASE WHEN attempts < 3 THEN $3::timestamptz + make_interval(secs => 30 * power(2, attempts - 1)) ELSE run_at END",
      "     WHERE id = $1 AND worker = $2 AND status = 'running'",
      '     RETURNING status`,',
      '    [id, worker, now],',
      '  );',
      "  if (!rows.length) return 'not_owner';",
      "  return rows[0].status === 'queued' ? 'retry' : 'failed';",
      '}',
    ),
    tests: [
      pgt('a success marks the job done', JOBS + " UPDATE jobs SET status = 'running', worker = 'w1', attempts = 1 WHERE id = 1;", has('finishJob') + "assert.equal(await mod.finishJob(db, 1, 'w1', 'ok', '2026-06-01T00:00Z'), 'done');\nassert.deepStrictEqual(await rows('SELECT status FROM jobs WHERE id = 1'), [{ status: 'done' }]);"),
      pgt('another worker cannot finish it', JOBS + " UPDATE jobs SET status = 'running', worker = 'w1', attempts = 1 WHERE id = 1;", "assert.equal(await mod.finishJob(db, 1, 'w2', 'ok', '2026-06-01T00:00Z'), 'not_owner');\nassert.equal(await mod.finishJob(db, 2, 'w1', 'ok', '2026-06-01T00:00Z'), 'not_owner', 'job 2 is not running');\nassert.equal(await mod.finishJob(db, 1, 'w2', 'error', '2026-06-01T00:00Z'), 'not_owner', 'a failure report from another worker changes nothing');\nassert.deepStrictEqual(await rows('SELECT status FROM jobs WHERE id = 1'), [{ status: 'running' }]);"),
      pgt('errors retry with exponential backoff', JOBS + " UPDATE jobs SET status = 'running', worker = 'w1', attempts = 2 WHERE id = 1;", "assert.equal(await mod.finishJob(db, 1, 'w1', 'error', '2026-06-01T00:00:00Z'), 'retry');\nassert.deepStrictEqual(await rows(\"SELECT status, worker, to_char(run_at AT TIME ZONE 'UTC', 'HH24:MI:SS') AS at FROM jobs WHERE id = 1\"), [{ status: 'queued', worker: null, at: '00:01:00' }]);"),
      pgt('the first retry waits 30 seconds', JOBS + " UPDATE jobs SET status = 'running', worker = 'w1', attempts = 1 WHERE id = 2;", "assert.equal(await mod.finishJob(db, 2, 'w1', 'error', '2026-06-01T00:00:00Z'), 'retry');\nassert.deepStrictEqual(await rows(\"SELECT to_char(run_at AT TIME ZONE 'UTC', 'HH24:MI:SS') AS at FROM jobs WHERE id = 2\"), [{ at: '00:00:30' }]);"),
      pgt('the third failure is final', JOBS + " UPDATE jobs SET status = 'running', worker = 'w1', attempts = 3 WHERE id = 1;", "assert.equal(await mod.finishJob(db, 1, 'w1', 'error', '2026-06-01T00:00Z'), 'failed');\nassert.deepStrictEqual(await rows('SELECT status, worker FROM jobs WHERE id = 1'), [{ status: 'failed', worker: 'w1' }]);"),
    ],
    hints: ['Put `worker = $2 AND status = \'running\'` in every WHERE: no row back means "not yours".', 'Backoff: `$3::timestamptz + make_interval(secs => 30 * power(2, attempts - 1))`, inside CASE expressions keyed on `attempts < 3`.'],
    explanation: 'The ownership check in the WHERE stops a slow worker whose job was reclaimed from overwriting the new owner\'s result. Computing the retry time in the same UPDATE keeps the decision atomic, and doubling the delay (30 s, 60 s) gives a struggling dependency room to recover. Keeping the worker on a failed job preserves who ran the last attempt for debugging.',
    skills: ['background-jobs', 'backoff-retry'],
  }),
  stepsEx({
    slug: 'steps-two-workers',
    prompt: 'Two workers claim jobs with a two-statement version.',
    steps: [
      { text: "Worker A runs `SELECT id FROM jobs WHERE status = 'queued' LIMIT 1` and gets job 7. Worker B runs the same query a millisecond later.", question: 'Which job does B get?', options: ['Job 7 as well', 'Job 8, the next one', 'No row: job 7 is locked', 'An error'], answer: 0 },
      { text: "Neither has updated yet, so B also sees job 7 as queued. Both run `UPDATE jobs SET status = 'running' WHERE id = 7`.", question: 'What happens to the email that job 7 sends?', options: ['It is sent twice', 'It is sent once', 'It is never sent', 'It is sent to worker B'], answer: 0 },
      { text: 'Both workers run the job: the customer gets two emails. The single-statement claim with `FOR UPDATE SKIP LOCKED` locks the row as it chooses it, so B skips job 7 and takes job 8.' },
    ],
    hints: ['A plain SELECT takes no lock.'],
    explanation: 'Check-then-act across two statements is a race under READ COMMITTED. Either do it in one statement, or lock the row as you read it.',
    skills: ['background-jobs', 'db-locking'],
  }),
  matchEx({
    slug: 'match-locking',
    prompt: 'Match each tool with what it gives you.',
    pairs: [
      ['`SELECT ... FOR UPDATE`', 'locks the rows read until the transaction ends'],
      ['`SKIP LOCKED`', 'skips rows other transactions have locked'],
      ['`SERIALIZABLE`', 'aborts one of two conflicting transactions'],
      ['`40001`', 'serialization failure: retry the transaction'],
      ['READ COMMITTED', 'each statement sees data committed before it'],
    ],
    hints: ['Two are locking clauses, one is an isolation level, one is an error code.'],
    explanation: 'Most CRUD code needs only READ COMMITTED plus single-statement patterns; reach for FOR UPDATE or SERIALIZABLE (with a retry loop on 40001) when a decision spans several statements.',
  }),
  fillEx({
    slug: 'fill-claim',
    prompt: 'Complete the claim subquery so workers never wait on, or double-claim, a job.',
    template: "SELECT id FROM jobs WHERE status = 'queued' ORDER BY run_at, id\nFOR ___ ___ LOCKED LIMIT 1",
    blanks: [['UPDATE', 'update'], ['SKIP', 'skip']],
    hints: ['Lock the row, and skip rows others hold.'],
    explanation: '`FOR UPDATE` locks the chosen row; `SKIP LOCKED` moves past rows other workers already locked.',
    skills: ['db-locking'],
  }),
]);

export default module_(M, 'Transactions and Locking', [tx, queues]);
