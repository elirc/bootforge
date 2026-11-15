import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref, DB, PLAIN } from './_cs.mjs';

const M = 'payments-ledger';

const LEDGER_SQL =
  'CREATE TABLE accounts(id TEXT PRIMARY KEY, allow_negative INTEGER NOT NULL DEFAULT 0); ' +
  "CREATE TABLE transactions(id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, kind TEXT NOT NULL DEFAULT 'transfer', reverses TEXT UNIQUE REFERENCES transactions(id)); " +
  'CREATE TABLE entries(id INTEGER PRIMARY KEY AUTOINCREMENT, txn_id TEXT NOT NULL REFERENCES transactions(id), account_id TEXT NOT NULL REFERENCES accounts(id), amount INTEGER NOT NULL CHECK(amount <> 0));';
const PAY_SQL =
  LEDGER_SQL +
  ' CREATE TABLE idempotency_keys(key TEXT PRIMARY KEY, request_hash TEXT NOT NULL, txn_id TEXT NOT NULL, response TEXT NOT NULL); ' +
  'CREATE TABLE outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, topic TEXT NOT NULL, payload TEXT NOT NULL, published_at INTEGER);';

const LEDGER_DOC = code`
  \`\`\`sql
  CREATE TABLE accounts(id TEXT PRIMARY KEY, allow_negative INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE transactions(id TEXT PRIMARY KEY, created_at INTEGER NOT NULL,
    kind TEXT NOT NULL DEFAULT 'transfer', reverses TEXT UNIQUE REFERENCES transactions(id));
  CREATE TABLE entries(id INTEGER PRIMARY KEY AUTOINCREMENT,
    txn_id TEXT NOT NULL REFERENCES transactions(id),
    account_id TEXT NOT NULL REFERENCES accounts(id),
    amount INTEGER NOT NULL CHECK(amount <> 0));     -- cents; negative = money leaving
  \`\`\`
`;
const PAY_DOC = code`
  \`\`\`sql
  CREATE TABLE idempotency_keys(key TEXT PRIMARY KEY, request_hash TEXT NOT NULL,
    txn_id TEXT NOT NULL, response TEXT NOT NULL);       -- response is JSON
  CREATE TABLE outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, topic TEXT NOT NULL,
    payload TEXT NOT NULL, published_at INTEGER);        -- NULL = not yet published
  \`\`\`
`;

// Test preludes: schema + accounts (bank may go negative) + ana funded with 10000 cents.
const SEED =
  "db.exec(\"INSERT INTO accounts VALUES ('bank', 1), ('ana', 0), ('ben', 0), ('fees', 0); INSERT INTO transactions(id, created_at) VALUES ('t0', 0); INSERT INTO entries(txn_id, account_id, amount) VALUES ('t0', 'bank', -10000), ('t0', 'ana', 10000)\");";
const LEDGER = `${DB} ${PLAIN} db.exec(${JSON.stringify(LEDGER_SQL)}); ${SEED}`;
const PAY = `${DB} ${PLAIN} db.exec(${JSON.stringify(PAY_SQL)}); ${SEED}`;
const BAL = "const bal = (id) => db.prepare('SELECT COALESCE(SUM(amount), 0) AS b FROM entries WHERE account_id = ?').get(id).b;";
const USABLE = "db.exec('BEGIN'); db.exec('ROLLBACK');";

// ---------- Lesson 1: double-entry ledger ----------

const doubleEntry = lesson(
  'double-entry',
  'A double-entry ledger in SQLite',
  `
## What you already know

- **JavaScript Fundamentals**: \`0.1 + 0.2 !== 0.3\`. Money is stored as **integer cents**, never floats.
- **SQL & Data Modeling** and **Advanced SQL & Data Modeling**: foreign keys, \`CHECK\` constraints, \`SUM\`/\`GROUP BY\`, \`LEFT JOIN\`, and transactions with \`BEGIN\`/\`COMMIT\`/\`ROLLBACK\`.
- **Engineering Practice** (migrations): proving a failed operation leaves no partial state and a usable connection.
- **File uploads** (this course): reference counts updated in the same transaction as the rows they count. A ledger takes that discipline to its extreme.

## The system

A wallet or marketplace moves money between accounts: customers pay merchants, the platform takes a fee, refunds flow back.

**Functional:** transfer, multi-party payments (with fees), balances, history, refunds.
**Non-functional:** **correctness above everything**: no money created or destroyed, no double charges, an audit trail that is never edited. Throughput matters less than in a feed.

### Double-entry bookkeeping

Every transaction is a set of **entries** whose amounts **sum to zero**: money leaving one account (negative) arrives in others (positive). A balance is not a stored number that gets updated; it is the **sum of an account's entries**. Entries are append-only: a mistake is fixed with a new, reversing transaction, never an UPDATE.

### Estimate

1,000 payments per second x 2-3 entries x ~100 bytes is about 17-26 GB of entries per day. Ledgers grow forever, so balance queries use indexes on \`account_id\` and periodic balance snapshots rather than summing years of rows.

> These exercises run **real SQLite** (\`node:sqlite\`, in memory). The schema:

${LEDGER_DOC}

### Worked example: a transfer

\`\`\`js
function postTransfer(db, { txnId, from, to, amount, at }) {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error('invalid amount');
  db.exec('BEGIN');
  try {
    const src = db.prepare('SELECT allow_negative FROM accounts WHERE id = ?').get(from);
    const balance = db.prepare('SELECT COALESCE(SUM(amount), 0) AS b FROM entries WHERE account_id = ?').get(from).b;
    if (!src.allow_negative && balance < amount) throw new Error('insufficient funds');
    db.prepare('INSERT INTO transactions(id, created_at) VALUES (?, ?)').run(txnId, at);
    const entry = db.prepare('INSERT INTO entries(txn_id, account_id, amount) VALUES (?, ?, ?)');
    entry.run(txnId, from, -amount);
    entry.run(txnId, to, amount);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
\`\`\`

Line by line: the amount is validated as a positive integer number of cents. Inside one transaction we read the source balance (the sum of its entries) and refuse an overdraft unless the account is allowed to go negative (an external "bank" account usually is: it represents money outside the system). Then the transaction row and its two entries are written. Any error rolls everything back, so a half-written transfer can never exist.

### Common mistakes

- Floats for money, or mixing cents and dollars.
- A mutable \`balance\` column updated in place: it drifts from the history and cannot be audited.
- Checking the balance outside the transaction that writes the entries (two concurrent payments can both pass).
- Editing or deleting entries to fix mistakes instead of posting a reversal.
`,
  [
    quiz({
      slug: 'quiz-integer-cents',
      prompt: 'Why do payment systems store amounts as integer cents (or the smallest currency unit) instead of floating-point dollars?',
      options: [
        'Binary floats cannot represent most decimal fractions exactly, so sums drift (0.1 + 0.2 is 0.30000000000000004)',
        'Integers use less disk space',
        'SQL databases cannot store decimals',
        'Cents are required by law',
      ],
      answer: 0,
      hints: ['Recall the floating-point surprise from JavaScript Fundamentals.'],
      explanation:
        'Rounding errors that are invisible in one calculation accumulate across millions of entries and break reconciliation. Integer cents (or a decimal type) make every sum exact. Currencies with different minor units (JPY has none) need the unit recorded per currency.',
    }),
    quiz({
      slug: 'quiz-invariant',
      prompt: 'In a correct double-entry ledger, what is always true?',
      options: [
        'The entries of every transaction sum to zero, so the sum of all balances is zero',
        'Every account balance is positive',
        'Each transaction has exactly one entry',
        'Balances are stored in a column and updated in place on every payment that posts',
      ],
      answer: 0,
      hints: ['Money moves; it is never created or destroyed inside the ledger.'],
      skills: ['consistency'],
      explanation:
        'Because every transaction balances, the whole ledger balances, which gives you a cheap global check (the trial balance). External money is modeled as an account that may go negative, so even deposits keep the sum at zero.',
    }),
    quiz({
      slug: 'quiz-ledger-growth',
      prompt: 'A ledger records 1,000 payments per second, each with 2 entries of about 100 bytes. Roughly how much entry data accumulates per day?',
      options: ['About 17 GB', 'About 170 MB', 'About 1.7 TB', 'About 17 TB'],
      answer: 0,
      hints: ['1,000 x 2 x 100 bytes x 86,400 seconds.'],
      skills: ['capacity-estimation'],
      explanation:
        '200 KB per second x 86,400 s is about 17.3 GB per day, around 6 TB a year, kept forever. That is why balances are computed from indexed entries plus periodic snapshots, and old entries move to cheaper storage while staying queryable.',
    }),
    outputEx({
      slug: 'output-ledger-sums',
      prompt: 'This snippet runs real SQLite in memory. Predict exactly what it prints.',
      code: code`
        process.removeAllListeners('warning');
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE entries(txn TEXT, account TEXT, amount INTEGER)');
        db.exec("INSERT INTO entries VALUES ('t1','bank',-5000),('t1','ana',5000),('t2','ana',-1200),('t2','shop',1150),('t2','fees',50)");
        const rows = db.prepare('SELECT account, SUM(amount) AS bal FROM entries GROUP BY account ORDER BY account').all();
        console.log(rows.map((r) => r.account + '=' + r.bal).join(' '));
        console.log('total', db.prepare('SELECT SUM(amount) AS s FROM entries').get().s);
      `,
      difficulty: 2,
      hints: ['ana received 5000 and paid 1200.', 'Every transaction sums to zero.'],
      skills: ['sql-aggregation'],
      explanation:
        'ana ends with 3800, bank at -5000 (money from outside), shop 1150 and fees 50. The total is 0 because both transactions balance: the payment of 1200 split into 1150 for the shop and a 50 fee.',
    }),
    fnEx({
      slug: 'to-cents',
      title: 'Parse an amount into cents',
      prompt: code`
        Export \`toCents(text)\`: parse a non-negative decimal string with at most 2 fractional digits into integer cents. Return \`null\` for anything else (negative signs, more than 2 decimals, thousands separators, letters, empty).
        Do it with string parsing, not \`parseFloat(text) * 100\`.
      `,
      fn: 'toCents',
      cases: [
        { args: ['12.34'], expect: 1234 },
        { args: ['12.3'], expect: 1230 },
        { args: ['12'], expect: 1200 },
        { args: ['0.05'], expect: 5 },
        { args: ['19.99'], expect: 1999 },
        { args: ['12.345'], expect: null },
        { args: ['-1'], expect: null },
        { args: ['1,000.00'], expect: null },
        { args: ['abc'], expect: null },
        { args: [''], expect: null },
      ],
      starter: 'export function toCents(text) {\n  // your code here\n}\n',
      solution: code`
        export function toCents(text) {
          const m = /^(\\d+)(?:\\.(\\d{1,2}))?$/.exec(text);
          if (!m) return null;
          return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
        }
      `,
      hints: ['An anchored regex with an optional fractional group.', 'Pad the fraction to 2 digits: "3" means 30 cents.'],
      skills: ['crud-validation', 'regex-basics'],
      explanation:
        'parseFloat("19.99") * 100 is 1998.9999999999998, which truncates to the wrong cent. Parsing the digits as strings avoids floating point entirely. Rejecting ambiguous formats at the API edge is safer than guessing what "1,000" meant.',
    }),
    fnEx({
      slug: 'unbalanced-txns',
      title: 'Find unbalanced transactions',
      prompt: code`
        Export \`unbalancedTxns(entries)\`: \`entries\` is \`[{ txn, account, amount }]\`. Return the ids of transactions whose amounts do not sum to 0, sorted ascending.
      `,
      fn: 'unbalancedTxns',
      cases: [
        { args: [[{ txn: 't1', account: 'a', amount: -100 }, { txn: 't1', account: 'b', amount: 100 }, { txn: 't2', account: 'a', amount: -50 }, { txn: 't2', account: 'b', amount: 40 }, { txn: 't0', account: 'x', amount: 5 }]], expect: ['t0', 't2'] },
        { args: [[{ txn: 'a', account: 'x', amount: -1 }, { txn: 'a', account: 'y', amount: 1 }]], expect: [] },
        { args: [[]], expect: [] },
      ],
      starter: 'export function unbalancedTxns(entries) {\n  // your code here\n}\n',
      solution: code`
        export function unbalancedTxns(entries) {
          const sums = new Map();
          for (const e of entries) sums.set(e.txn, (sums.get(e.txn) ?? 0) + e.amount);
          return [...sums].filter(([, s]) => s !== 0).map(([id]) => id).sort();
        }
      `,
      hints: ['Sum per transaction in a Map.', "Keep the Map entries whose sum is not 0, map them to the transaction id, and sort the ids."],
      skills: ['consistency', 'data-transformation'],
      explanation:
        'This is the invariant check auditors run. In a healthy system it always returns []. Running it continuously (and alerting) catches bugs that bypass the posting code, such as a manual SQL fix.',
    }),
    codeEx({
      slug: 'ledger-schema',
      title: 'Create the ledger schema',
      prompt:
        'Export `createLedgerSchema(db)` that creates this schema on a `node:sqlite` database (foreign keys are already on):\n\n' +
        LEDGER_DOC +
        '\n\nThe tests check behavior: zero amounts, unknown accounts or transactions, and a second reversal of the same transaction must be rejected.',
      starter: 'export function createLedgerSchema(db) {\n  // your code here\n}\n',
      solution: code`
        export function createLedgerSchema(db) {
          db.exec(\`
            CREATE TABLE accounts(id TEXT PRIMARY KEY, allow_negative INTEGER NOT NULL DEFAULT 0);
            CREATE TABLE transactions(
              id TEXT PRIMARY KEY,
              created_at INTEGER NOT NULL,
              kind TEXT NOT NULL DEFAULT 'transfer',
              reverses TEXT UNIQUE REFERENCES transactions(id)
            );
            CREATE TABLE entries(
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              txn_id TEXT NOT NULL REFERENCES transactions(id),
              account_id TEXT NOT NULL REFERENCES accounts(id),
              amount INTEGER NOT NULL CHECK(amount <> 0)
            );
          \`);
        }
      `,
      tests: [
        t('accepts a valid transfer', `${DB} assert.equal(typeof mod.createLedgerSchema, 'function', 'export createLedgerSchema'); mod.createLedgerSchema(db); db.exec("INSERT INTO accounts(id) VALUES ('a'), ('b'); INSERT INTO transactions(id, created_at) VALUES ('t1', 5); INSERT INTO entries(txn_id, account_id, amount) VALUES ('t1', 'a', -100), ('t1', 'b', 100)"); assert.equal(db.prepare("SELECT kind FROM transactions").get().kind, 'transfer'); assert.equal(db.prepare("SELECT allow_negative FROM accounts WHERE id = 'a'").get().allow_negative, 0); assert.equal(db.prepare('SELECT SUM(amount) AS s FROM entries').get().s, 0);`),
        t('rejects invalid rows', `${DB} mod.createLedgerSchema(db); db.exec("INSERT INTO accounts(id) VALUES ('a'); INSERT INTO transactions(id, created_at) VALUES ('t1', 5)"); const ins = db.prepare('INSERT INTO entries(txn_id, account_id, amount) VALUES (?, ?, ?)'); assert.throws(() => ins.run('t1', 'a', 0), /CHECK/); assert.throws(() => ins.run('t1', 'ghost', 5), /FOREIGN KEY/); assert.throws(() => ins.run('nope', 'a', 5), /FOREIGN KEY/); db.exec("INSERT INTO transactions(id, created_at, kind, reverses) VALUES ('r1', 6, 'refund', 't1')"); assert.throws(() => db.exec("INSERT INTO transactions(id, created_at, kind, reverses) VALUES ('r2', 7, 'refund', 't1')"), /UNIQUE/); assert.throws(() => db.exec("INSERT INTO transactions(id) VALUES ('x')"), /NOT NULL/);`),
        t("defaults, auto ids and many unreversed transactions", `${DB} mod.createLedgerSchema(db); db.exec("INSERT INTO accounts VALUES ('ext', 1), ('a', 0); INSERT INTO transactions(id, created_at) VALUES ('t1', 1), ('t2', 2); INSERT INTO entries(txn_id, account_id, amount) VALUES ('t1', 'ext', -5), ('t1', 'a', 5)"); assert.deepStrictEqual(db.prepare('SELECT id FROM entries ORDER BY id').all().map((r) => r.id), [1, 2]); assert.equal(db.prepare("SELECT allow_negative FROM accounts WHERE id = 'ext'").get().allow_negative, 1); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM transactions WHERE reverses IS NULL").get().n, 2); assert.throws(() => db.exec("INSERT INTO accounts(id) VALUES ('a')"), /UNIQUE|PRIMARY KEY/);`),
      ],
      hints: ['One db.exec with three CREATE TABLE statements.', 'reverses is UNIQUE so each transaction can be reversed only once.'],
      skills: ['schema-design'],
      explanation:
        'The schema encodes rules the code must never break: no zero entries, no entries for unknown accounts or transactions, and at most one reversal per transaction. Constraints protect the ledger even from code paths you have not written yet, like a support tool.',
    }),
    codeEx({
      slug: 'post-transfer',
      title: 'Post a transfer atomically',
      prompt:
        'The tests create the ledger schema above, an external `bank` account (allow_negative = 1), accounts `ana`, `ben`, `fees`, and fund `ana` with 10000 cents.\n\n' +
        'Export `postTransfer(db, { txnId, from, to, amount, at })`:\n' +
        "- throw `Error('invalid amount')` unless `amount` is a positive integer, and `Error('same account')` if `from === to`;\n" +
        "- in one transaction: throw `Error('unknown account')` if either account is missing; throw `Error('insufficient funds')` if `from` may not go negative and its balance (sum of entries) is below `amount`; otherwise insert the transaction row (`created_at = at`) and entries `-amount` for `from` and `+amount` for `to`;\n" +
        '- on any error roll back and rethrow. Return `{ txnId }`.',
      starter: 'export function postTransfer(db, { txnId, from, to, amount, at }) {\n  // your code here\n}\n',
      solution: code`
        export function postTransfer(db, { txnId, from, to, amount, at }) {
          if (!Number.isInteger(amount) || amount <= 0) throw new Error('invalid amount');
          if (from === to) throw new Error('same account');
          db.exec('BEGIN');
          try {
            const src = db.prepare('SELECT allow_negative FROM accounts WHERE id = ?').get(from);
            const dst = db.prepare('SELECT 1 FROM accounts WHERE id = ?').get(to);
            if (!src || !dst) throw new Error('unknown account');
            if (!src.allow_negative) {
              const { b } = db.prepare('SELECT COALESCE(SUM(amount), 0) AS b FROM entries WHERE account_id = ?').get(from);
              if (b < amount) throw new Error('insufficient funds');
            }
            db.prepare('INSERT INTO transactions(id, created_at) VALUES (?, ?)').run(txnId, at);
            const entry = db.prepare('INSERT INTO entries(txn_id, account_id, amount) VALUES (?, ?, ?)');
            entry.run(txnId, from, -amount);
            entry.run(txnId, to, amount);
            db.exec('COMMIT');
            return { txnId };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('moves money and keeps the ledger balanced', `${LEDGER} ${BAL} assert.equal(typeof mod.postTransfer, 'function', 'export postTransfer'); assert.deepStrictEqual(mod.postTransfer(db, { txnId: 't1', from: 'ana', to: 'ben', amount: 2500, at: 10 }), { txnId: 't1' }); assert.equal(bal('ana'), 7500); assert.equal(bal('ben'), 2500); assert.deepStrictEqual(plain(db.prepare("SELECT account_id, amount FROM entries WHERE txn_id = 't1' ORDER BY id").all()), [{ account_id: 'ana', amount: -2500 }, { account_id: 'ben', amount: 2500 }]); assert.equal(db.prepare('SELECT created_at FROM transactions WHERE id = ?').get('t1').created_at, 10); assert.equal(db.prepare('SELECT SUM(amount) AS s FROM entries').get().s, 0); mod.postTransfer(db, { txnId: 't2', from: 'bank', to: 'ben', amount: 99999, at: 11 }); assert.equal(bal('bank'), -109999, 'external account may go negative');`),
        t('rejects overdrafts and bad input without partial writes', `${LEDGER} ${BAL} assert.throws(() => mod.postTransfer(db, { txnId: 't1', from: 'ana', to: 'ben', amount: 10001, at: 1 }), /insufficient funds/); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM transactions').get().n, 1); ${USABLE} for (const amount of [0, -5, 1.5, '100']) assert.throws(() => mod.postTransfer(db, { txnId: 'x', from: 'ana', to: 'ben', amount, at: 1 }), /invalid amount/); assert.throws(() => mod.postTransfer(db, { txnId: 'x', from: 'ana', to: 'ana', amount: 1, at: 1 }), /same account/); assert.throws(() => mod.postTransfer(db, { txnId: 'x', from: 'ana', to: 'ghost', amount: 1, at: 1 }), /unknown account/); ${USABLE} mod.postTransfer(db, { txnId: 't3', from: 'ana', to: 'ben', amount: 10000, at: 2 }); assert.equal(bal('ana'), 0, 'exactly the balance is allowed'); assert.throws(() => mod.postTransfer(db, { txnId: 't3', from: 'bank', to: 'ben', amount: 1, at: 3 }), /UNIQUE/, 'duplicate txn id'); assert.equal(bal('ben'), 10000); ${USABLE}`),
        t("unknown source account is not reported as insufficient funds", `${LEDGER} ${BAL} assert.throws(() => mod.postTransfer(db, { txnId: 'x', from: 'ghost', to: 'ana', amount: 5, at: 1 }), /unknown account/); db.exec('BEGIN'); db.exec('ROLLBACK'); mod.postTransfer(db, { txnId: 't1', from: 'ana', to: 'ben', amount: 4000, at: 1 }); mod.postTransfer(db, { txnId: 't2', from: 'ben', to: 'fees', amount: 4000, at: 2 }); assert.deepStrictEqual([bal('ana'), bal('ben'), bal('fees')], [6000, 0, 4000]); assert.throws(() => mod.postTransfer(db, { txnId: 't3', from: 'ben', to: 'fees', amount: 1, at: 3 }), /insufficient funds/); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM entries').get().n, 6);`),
      ],
      hints: ['Validate the amount before opening the transaction.', 'Read the balance and write the entries inside the same BEGIN/COMMIT.', 'Rollback in catch, then rethrow.'],
      skills: ['sql-transactions', 'consistency'],
      explanation:
        'Reading the balance and writing entries in one transaction is what prevents two concurrent payments from both spending the same money (SQLite serializes writers; in Postgres you would also lock the account row or use SERIALIZABLE). The duplicate-id test shows the rollback: the failed insert leaves ben\'s balance untouched.',
    }),
    codeEx({
      slug: 'balance-as-of',
      title: 'Balance as of a point in time',
      prompt:
        'The tests create the ledger schema and seed data described above. Export `balance(db, accountId, asOf = null)`: the sum of the account\'s entries (0 if none), counting only transactions with `created_at <= asOf` when `asOf` is given. Use one parameterized query joining entries to transactions.',
      starter: 'export function balance(db, accountId, asOf = null) {\n  // your code here\n}\n',
      solution: code`
        export function balance(db, accountId, asOf = null) {
          return db
            .prepare('SELECT COALESCE(SUM(e.amount), 0) AS b FROM entries e JOIN transactions t ON t.id = e.txn_id WHERE e.account_id = ? AND (? IS NULL OR t.created_at <= ?)')
            .get(accountId, asOf, asOf).b;
        }
      `,
      tests: [
        t('current and historical balances', `${LEDGER} assert.equal(typeof mod.balance, 'function', 'export balance'); db.exec("INSERT INTO transactions(id, created_at) VALUES ('t1', 100), ('t2', 200); INSERT INTO entries(txn_id, account_id, amount) VALUES ('t1', 'ana', -3000), ('t1', 'ben', 3000), ('t2', 'ben', -500), ('t2', 'fees', 500)"); assert.equal(mod.balance(db, 'ana'), 7000); assert.equal(mod.balance(db, 'ben'), 2500); assert.equal(mod.balance(db, 'ben', 150), 3000); assert.equal(mod.balance(db, 'ben', 99), 0); assert.equal(mod.balance(db, 'ana', 0), 10000); assert.equal(mod.balance(db, 'nobody'), 0); assert.equal(mod.balance(db, "ana' OR '1'='1"), 0);`),
        t("the cut-off is inclusive and per account", `${LEDGER} db.exec("INSERT INTO transactions(id, created_at) VALUES ('t1', 50); INSERT INTO entries(txn_id, account_id, amount) VALUES ('t1', 'ana', -100), ('t1', 'fees', 100)"); assert.equal(mod.balance(db, 'fees', 50), 100, 'created_at <= asOf'); assert.equal(mod.balance(db, 'fees', 49), 0); assert.equal(mod.balance(db, 'ana', 50), 9900); assert.equal(mod.balance(db, 'bank', 1000), -10000);`),
        t("accounts with no entries", `${LEDGER} assert.strictEqual(mod.balance(db, 'ben'), 0); assert.strictEqual(mod.balance(db, 'ben', 5), 0); assert.strictEqual(mod.balance(db, 'ana', null), 10000);`),
      ],
      hints: ['COALESCE(SUM(...), 0) turns "no rows" into 0.', '(? IS NULL OR t.created_at <= ?) makes asOf optional.'],
      skills: ['sql-aggregation', 'sql-joins'],
      explanation:
        'Because balances are derived from immutable entries, you can answer "what was the balance on March 1?" exactly, something a mutable balance column can never do. That is essential for statements, disputes and audits.',
    }),
    codeEx({
      slug: 'post-entries',
      title: 'Multi-leg payments with fees',
      prompt:
        'The tests create the ledger schema and seed data described above. A card payment of 1000 from `ana` might post `ana -1000, ben +970, fees +30`.\n\n' +
        'Export `postEntries(db, { txnId, at, kind = \'transfer\', legs })` where `legs` is `[{ account, amount }]`:\n' +
        "- throw `Error('unbalanced')` unless there are at least 2 legs, every amount is a non-zero integer, and they sum to 0;\n" +
        '- in one transaction insert the transaction row and every leg as an entry, then check that no account that may not go negative has a negative balance; if one does, throw `Error(\'insufficient funds\')`;\n' +
        '- roll back on any error (including unknown accounts) and rethrow. Return `{ txnId, legs: legs.length }`.',
      starter: "export function postEntries(db, { txnId, at, kind = 'transfer', legs }) {\n  // your code here\n}\n",
      solution: code`
        export function postEntries(db, { txnId, at, kind = 'transfer', legs }) {
          if (!Array.isArray(legs) || legs.length < 2 || legs.some((l) => !Number.isInteger(l.amount) || l.amount === 0) || legs.reduce((s, l) => s + l.amount, 0) !== 0)
            throw new Error('unbalanced');
          db.exec('BEGIN');
          try {
            db.prepare('INSERT INTO transactions(id, created_at, kind) VALUES (?, ?, ?)').run(txnId, at, kind);
            const ins = db.prepare('INSERT INTO entries(txn_id, account_id, amount) VALUES (?, ?, ?)');
            for (const l of legs) ins.run(txnId, l.account, l.amount);
            const check = db.prepare('SELECT a.allow_negative AS neg, COALESCE(SUM(e.amount), 0) AS b FROM accounts a LEFT JOIN entries e ON e.account_id = a.id WHERE a.id = ? GROUP BY a.id');
            for (const l of legs) {
              const r = check.get(l.account);
              if (!r.neg && r.b < 0) throw new Error('insufficient funds');
            }
            db.exec('COMMIT');
            return { txnId, legs: legs.length };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('payment with a fee', `${LEDGER} ${BAL} assert.equal(typeof mod.postEntries, 'function', 'export postEntries'); assert.deepStrictEqual(mod.postEntries(db, { txnId: 'p1', at: 5, kind: 'payment', legs: [{ account: 'ana', amount: -1000 }, { account: 'ben', amount: 970 }, { account: 'fees', amount: 30 }] }), { txnId: 'p1', legs: 3 }); assert.deepStrictEqual([bal('ana'), bal('ben'), bal('fees')], [9000, 970, 30]); assert.equal(db.prepare("SELECT kind FROM transactions WHERE id = 'p1'").get().kind, 'payment'); mod.postEntries(db, { txnId: 'p2', at: 6, legs: [{ account: 'ben', amount: -970 }, { account: 'ana', amount: 970 }] }); assert.equal(db.prepare("SELECT kind FROM transactions WHERE id = 'p2'").get().kind, 'transfer');`),
        t('rejects unbalanced or invalid legs', `${LEDGER} for (const legs of [[{ account: 'ana', amount: -10 }, { account: 'ben', amount: 9 }], [{ account: 'ana', amount: -10 }], [{ account: 'ana', amount: 0 }, { account: 'ben', amount: 0 }], [{ account: 'ana', amount: -1.5 }, { account: 'ben', amount: 1.5 }]]) assert.throws(() => mod.postEntries(db, { txnId: 'x', at: 1, legs }), /unbalanced/); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM transactions').get().n, 1);`),
        t('rolls back overdrafts and unknown accounts', `${LEDGER} ${BAL} assert.throws(() => mod.postEntries(db, { txnId: 'x1', at: 1, legs: [{ account: 'ana', amount: -20000 }, { account: 'ben', amount: 19000 }, { account: 'fees', amount: 1000 }] }), /insufficient funds/); assert.throws(() => mod.postEntries(db, { txnId: 'x2', at: 1, legs: [{ account: 'ana', amount: -5 }, { account: 'ghost', amount: 5 }] }), /FOREIGN KEY/); ${USABLE} assert.deepStrictEqual([bal('ana'), bal('ben'), bal('fees')], [10000, 0, 0]); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM transactions').get().n, 1); mod.postEntries(db, { txnId: 'x3', at: 2, legs: [{ account: 'bank', amount: -1 }, { account: 'fees', amount: 1 }] }); assert.equal(bal('fees'), 1);`),
      ],
      hints: ['Validate the legs in plain JS before touching the database.', 'Insert everything, then check balances of the touched accounts before COMMIT.'],
      skills: ['sql-transactions', 'consistency'],
      explanation:
        'Multi-leg transactions are why double entry generalizes so well: fees, taxes and splits are just more legs, and the zero-sum rule still guarantees nothing leaks. Checking balances after inserting, inside the transaction, handles legs that touch the same account more than once.',
    }),
    codeEx({
      slug: 'trial-balance',
      title: 'Trial balance',
      prompt:
        'The tests create the ledger schema and seed data described above. Export `trialBalance(db)` returning `{ accounts, total }`: `accounts` is `[{ account, balance }]` for **every** account (0 if it has no entries) ordered by account id, and `total` is the sum of all balances (0 in a healthy ledger). Return plain objects.',
      starter: 'export function trialBalance(db) {\n  // your code here\n}\n',
      solution: code`
        export function trialBalance(db) {
          const accounts = db
            .prepare('SELECT a.id AS account, COALESCE(SUM(e.amount), 0) AS balance FROM accounts a LEFT JOIN entries e ON e.account_id = a.id GROUP BY a.id ORDER BY a.id')
            .all()
            .map((r) => ({ account: r.account, balance: r.balance }));
          return { accounts, total: accounts.reduce((s, a) => s + a.balance, 0) };
        }
      `,
      tests: [
        t('every account, balanced total', `${LEDGER} assert.equal(typeof mod.trialBalance, 'function', 'export trialBalance'); db.exec("INSERT INTO transactions(id, created_at) VALUES ('t1', 1); INSERT INTO entries(txn_id, account_id, amount) VALUES ('t1', 'ana', -1000), ('t1', 'ben', 970), ('t1', 'fees', 30)"); assert.deepStrictEqual(plain(mod.trialBalance(db)), { accounts: [{ account: 'ana', balance: 9000 }, { account: 'bank', balance: -10000 }, { account: 'ben', balance: 970 }, { account: 'fees', balance: 30 }], total: 0 });`),
        t('detects a corrupted ledger', `${LEDGER} db.exec("INSERT INTO accounts(id) VALUES ('zed'); INSERT INTO transactions(id, created_at) VALUES ('bad', 1); INSERT INTO entries(txn_id, account_id, amount) VALUES ('bad', 'ben', 5)"); const tb = plain(mod.trialBalance(db)); assert.equal(tb.total, 5); assert.deepStrictEqual(tb.accounts.at(-1), { account: 'zed', balance: 0 });`),
        t("accounts without entries only", `${DB} ${PLAIN} db.exec("CREATE TABLE accounts(id TEXT PRIMARY KEY, allow_negative INTEGER NOT NULL DEFAULT 0); CREATE TABLE transactions(id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, kind TEXT NOT NULL DEFAULT 'transfer', reverses TEXT UNIQUE REFERENCES transactions(id)); CREATE TABLE entries(id INTEGER PRIMARY KEY AUTOINCREMENT, txn_id TEXT NOT NULL REFERENCES transactions(id), account_id TEXT NOT NULL REFERENCES accounts(id), amount INTEGER NOT NULL CHECK(amount <> 0)); INSERT INTO accounts(id) VALUES ('m'), ('b')"); assert.deepStrictEqual(plain(mod.trialBalance(db)), { accounts: [{ account: 'b', balance: 0 }, { account: 'm', balance: 0 }], total: 0 });`),
      ],
      hints: ['LEFT JOIN keeps accounts with no entries.', 'Sum the balances in JS (or a second query) for the total.'],
      skills: ['sql-aggregation', 'consistency'],
      explanation:
        'The trial balance is the oldest consistency check in accounting: if the total is not zero, something posted an unbalanced transaction. The LEFT JOIN matters because a brand-new account must still appear with 0, or reports silently omit it.',
    }),
  ],
);

// ---------- Lesson 2: idempotency, reconciliation and the outbox ----------

const idempotency = lesson(
  'idempotency-reconciliation',
  'Idempotency keys, the outbox and reconciliation',
  `
## What you already know

- **API Design & Data Contracts**: "The idempotency step", "Same key, different request" and "Challenge: idempotent creation". The idempotency keys from API Design are what make a payment retry safe.
- **Events, Queues & Real-Time Apps**: at-least-once delivery and idempotent consumers.
- **Lesson 1**: atomic transfers in a double-entry ledger.

## Three failure modes, three tools

1. **The client times out after the server charged the card.** The client retries. Without protection, the customer pays twice. **Idempotency key:** the client sends a unique key per logical payment; the server stores the key with the result **in the same transaction as the ledger entries**. A retry with the same key returns the stored result; the same key with a different request is rejected.
2. **The ledger commits but the "payment.posted" event is lost** (or the event is published but the commit fails). Writing to the database and a message broker are two separate systems: a "dual write". **Outbox:** insert the event into an \`outbox\` table in the same transaction; a relay process publishes unpublished rows and marks them. Delivery becomes at-least-once, so consumers must be idempotent.
3. **Your ledger and the bank disagree.** **Reconciliation:** periodically match your records against the bank's settlement file and report differences for investigation.

The schema adds two tables to lesson 1's:

${PAY_DOC}

### Worked example: the idempotency step

\`\`\`js
db.exec('BEGIN');
const prior = db.prepare('SELECT request_hash, response FROM idempotency_keys WHERE key = ?').get(key);
if (prior) {
  db.exec('COMMIT');
  if (prior.request_hash !== requestHash) throw new Error('idempotency key reused');
  return { ...JSON.parse(prior.response), replayed: true };      // same answer as the first time
}
// ... post the transfer, then, still inside the transaction:
db.prepare('INSERT INTO idempotency_keys VALUES (?, ?, ?, ?)').run(key, requestHash, txnId, JSON.stringify(response));
db.exec('COMMIT');
\`\`\`

Line by line: the key is looked up inside the transaction. A known key either replays the stored response or, if the request differs, is refused (a client bug that would otherwise silently return the wrong payment). A new key posts the transfer and records the key before committing, so "money moved" and "key recorded" happen together: there is no window where a retry could slip through.

> All of this runs on **real SQLite**; the bank file and the message broker are simulated with arrays and callback functions.

### Common mistakes

- Storing the idempotency key in a separate transaction (or a cache) from the ledger write.
- Treating the same key with a different amount as a replay.
- Publishing the event before the transaction commits.
- Marking an outbox row published **before** the publish succeeds (that loses events instead of duplicating them).
`,
  [
    quiz({
      slug: 'quiz-retry-key',
      prompt: 'A mobile app sends "pay 25.00" and the request times out. The app does not know whether the payment happened. What should it do?',
      options: [
        'Retry with the same idempotency key, so the server posts once or returns the first result',
        'Retry with a fresh idempotency key, so the server treats it as a brand new payment attempt',
        'Never retry payments',
        'Ask the user to check their bank statement first',
      ],
      answer: 0,
      hints: ['The key identifies the logical payment, not the HTTP attempt.'],
      skills: ['idempotency', 'reliability'],
      explanation:
        'Reusing the key makes the retry safe whatever happened to the first attempt: if it succeeded, the server replays the stored response; if it never arrived, the payment is posted now. A new key would risk charging twice.',
    }),
    quiz({
      slug: 'quiz-outbox',
      prompt: 'After committing a payment, the service publishes `payment.posted` to a broker. Sometimes the process crashes between the commit and the publish. Which design fixes this?',
      options: [
        'Insert the event into an outbox table in the same transaction; a relay publishes and marks rows',
        'Publish first, then commit',
        'Publish twice to be safe',
        'Wrap the broker call in try/catch inside the transaction and ignore any publish failure that occurs',
      ],
      answer: 0,
      hints: ['Make the event part of the database transaction.'],
      skills: ['reliability', 'event-driven'],
      explanation:
        'The outbox turns the dual write into a single database transaction. The relay may publish an event more than once (if it crashes after publishing but before marking), so consumers dedupe by event id. Publishing first would announce payments that may roll back.',
    }),
    fnEx({
      slug: 'request-fingerprint',
      title: 'A stable request fingerprint',
      prompt: code`
        To compare "same key, same request?" the server fingerprints the request body. Export \`requestFingerprint(value)\`: like \`JSON.stringify\`, but object keys are sorted at every level (arrays keep their order), so \`{ b: 1, a: 2 }\` and \`{ a: 2, b: 1 }\` give the same string.
      `,
      fn: 'requestFingerprint',
      cases: [
        { args: [{ b: 1, a: 2 }], expect: '{"a":2,"b":1}' },
        { args: [{ z: { y: 1, x: [{ b: 2, a: 1 }] } }], expect: '{"z":{"x":[{"a":1,"b":2}],"y":1}}' },
        { args: [[3, 1]], expect: '[3,1]' },
        { args: ['x'], expect: '"x"' },
        { args: [null], expect: 'null' },
        { args: [{ amount: 2500, currency: 'EUR', to: 'ben' }], expect: '{"amount":2500,"currency":"EUR","to":"ben"}' },
      ],
      starter: 'export function requestFingerprint(value) {\n  // your code here\n}\n',
      solution: code`
        export function requestFingerprint(value) {
          if (Array.isArray(value)) return '[' + value.map(requestFingerprint).join(',') + ']';
          if (value !== null && typeof value === 'object')
            return '{' + Object.keys(value).sort().map((k) => JSON.stringify(k) + ':' + requestFingerprint(value[k])).join(',') + '}';
          return JSON.stringify(value);
        }
      `,
      hints: ['Recurse on arrays and objects.', 'For objects: sort the keys, then join "key":value pairs.'],
      skills: ['idempotency', 'recursion'],
      explanation:
        'JSON.stringify output depends on key insertion order, so two clients (or one client after a refactor) could send the same request with different strings. A canonical form makes "same request" mean the same data. Real systems often hash this string (SHA-256) before storing it.',
    }),
    codeEx({
      slug: 'idempotent-pay',
      title: 'Idempotent payments',
      prompt:
        'The tests create the lesson 1 schema plus the two tables above, accounts `bank` (may go negative), `ana`, `ben`, `fees`, and fund `ana` with 10000.\n\n' +
        'Export `pay(db, { key, txnId, from, to, amount, at })`. The request hash is the string `from + \'|\' + to + \'|\' + amount`.\n' +
        "- In one transaction, look up `key`. If found: with the same request hash return the stored response plus `replayed: true` (ignore the new `txnId`); with a different hash throw `Error('idempotency key reused')`.\n" +
        "- Otherwise validate (`Error('invalid amount')` unless a positive integer; `Error('insufficient funds')` when `from` may not go negative and its balance is too low), insert the transaction (`created_at = at`) and its two entries, and store the key with `response = JSON.stringify({ txnId, from, to, amount })`. Return that response plus `replayed: false`.\n" +
        '- On any error roll back (no key is stored, so a later retry can succeed) and rethrow.',
      starter: 'export function pay(db, { key, txnId, from, to, amount, at }) {\n  // your code here\n}\n',
      solution: code`
        export function pay(db, { key, txnId, from, to, amount, at }) {
          const requestHash = from + '|' + to + '|' + amount;
          db.exec('BEGIN');
          try {
            const prior = db.prepare('SELECT request_hash, response FROM idempotency_keys WHERE key = ?').get(key);
            if (prior) {
              if (prior.request_hash !== requestHash) throw new Error('idempotency key reused');
              db.exec('COMMIT');
              return { ...JSON.parse(prior.response), replayed: true };
            }
            if (!Number.isInteger(amount) || amount <= 0) throw new Error('invalid amount');
            const src = db.prepare('SELECT allow_negative FROM accounts WHERE id = ?').get(from);
            if (!src) throw new Error('unknown account');
            if (!src.allow_negative) {
              const { b } = db.prepare('SELECT COALESCE(SUM(amount), 0) AS b FROM entries WHERE account_id = ?').get(from);
              if (b < amount) throw new Error('insufficient funds');
            }
            db.prepare('INSERT INTO transactions(id, created_at) VALUES (?, ?)').run(txnId, at);
            const entry = db.prepare('INSERT INTO entries(txn_id, account_id, amount) VALUES (?, ?, ?)');
            entry.run(txnId, from, -amount);
            entry.run(txnId, to, amount);
            const response = { txnId, from, to, amount };
            db.prepare('INSERT INTO idempotency_keys(key, request_hash, txn_id, response) VALUES (?, ?, ?, ?)').run(key, requestHash, txnId, JSON.stringify(response));
            db.exec('COMMIT');
            return { ...response, replayed: false };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('a retry replays instead of paying twice', `${PAY} ${BAL} assert.equal(typeof mod.pay, 'function', 'export pay'); const req = { key: 'k1', from: 'ana', to: 'ben', amount: 2500, at: 5 }; assert.deepStrictEqual(mod.pay(db, { ...req, txnId: 't1' }), { txnId: 't1', from: 'ana', to: 'ben', amount: 2500, replayed: false }); assert.deepStrictEqual(mod.pay(db, { ...req, txnId: 't2' }), { txnId: 't1', from: 'ana', to: 'ben', amount: 2500, replayed: true }); assert.equal(bal('ana'), 7500); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM transactions').get().n, 2); assert.equal(db.prepare('SELECT txn_id FROM idempotency_keys').get().txn_id, 't1'); ${USABLE}`),
        t('same key, different request is refused', `${PAY} ${BAL} mod.pay(db, { key: 'k1', txnId: 't1', from: 'ana', to: 'ben', amount: 100, at: 1 }); assert.throws(() => mod.pay(db, { key: 'k1', txnId: 't2', from: 'ana', to: 'ben', amount: 999, at: 2 }), /idempotency key reused/); assert.throws(() => mod.pay(db, { key: 'k1', txnId: 't3', from: 'ana', to: 'fees', amount: 100, at: 2 }), /idempotency key reused/); assert.equal(bal('ana'), 9900); ${USABLE}`),
        t('failures store no key, so a later retry can succeed', `${PAY} ${BAL} assert.throws(() => mod.pay(db, { key: 'k9', txnId: 't1', from: 'ben', to: 'ana', amount: 500, at: 1 }), /insufficient funds/); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM idempotency_keys').get().n, 0); ${USABLE} mod.pay(db, { key: 'fund', txnId: 't2', from: 'bank', to: 'ben', amount: 500, at: 2 }); assert.equal(mod.pay(db, { key: 'k9', txnId: 't3', from: 'ben', to: 'ana', amount: 500, at: 3 }).replayed, false); assert.equal(bal('ben'), 0); assert.throws(() => mod.pay(db, { key: 'k10', txnId: 't4', from: 'ana', to: 'ben', amount: 0, at: 4 }), /invalid amount/); ${USABLE}`),
      ],
      hints: ['Do the key lookup inside BEGIN, before anything else.', 'Insert the key in the same transaction as the entries.', 'Spread the parsed stored response and add replayed.'],
      skills: ['idempotency', 'sql-transactions'],
      explanation:
        'Recording the key and moving the money in one transaction is the whole trick: there is no moment where the money moved but the key is unknown. Not storing keys for failed attempts is a deliberate policy (the client may top up and retry the same logical payment); some APIs instead store and replay failures too, as long as the policy is consistent.',
    }),
    fnEx({
      slug: 'reconcile',
      title: 'Reconcile against the bank file',
      prompt: code`
        Export \`reconcile(ledgerRows, bankRows)\`. Both are \`[{ ref, amount }]\` (one row per ref). Return:
        \`{ matched, missingInBank, missingInLedger, amountMismatch }\` where \`matched\` lists refs present in both with equal amounts, \`missingInBank\` refs only in the ledger, \`missingInLedger\` refs only in the bank file, and \`amountMismatch\` is \`[{ ref, ledger, bank }]\`. Every list is sorted by ref.
      `,
      fn: 'reconcile',
      cases: [
        {
          args: [[{ ref: 't3', amount: 70 }, { ref: 't1', amount: 100 }, { ref: 't2', amount: 50 }], [{ ref: 't2', amount: 55 }, { ref: 't1', amount: 100 }, { ref: 't4', amount: 20 }]],
          expect: { matched: ['t1'], missingInBank: ['t3'], missingInLedger: ['t4'], amountMismatch: [{ ref: 't2', ledger: 50, bank: 55 }] },
        },
        { args: [[], []], expect: { matched: [], missingInBank: [], missingInLedger: [], amountMismatch: [] } },
        { args: [[{ ref: 'b', amount: 1 }, { ref: 'a', amount: 2 }], [{ ref: 'a', amount: 2 }, { ref: 'b', amount: 1 }]], expect: { matched: ['a', 'b'], missingInBank: [], missingInLedger: [], amountMismatch: [] } },
      ],
      starter: 'export function reconcile(ledgerRows, bankRows) {\n  // your code here\n}\n',
      solution: code`
        export function reconcile(ledgerRows, bankRows) {
          const bank = new Map(bankRows.map((r) => [r.ref, r.amount]));
          const ledger = new Map(ledgerRows.map((r) => [r.ref, r.amount]));
          const out = { matched: [], missingInBank: [], missingInLedger: [], amountMismatch: [] };
          for (const [ref, amount] of ledger) {
            if (!bank.has(ref)) out.missingInBank.push(ref);
            else if (bank.get(ref) === amount) out.matched.push(ref);
            else out.amountMismatch.push({ ref, ledger: amount, bank: bank.get(ref) });
          }
          for (const ref of bank.keys()) if (!ledger.has(ref)) out.missingInLedger.push(ref);
          const byRef = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
          out.matched.sort(byRef);
          out.missingInBank.sort(byRef);
          out.missingInLedger.sort(byRef);
          out.amountMismatch.sort((a, b) => byRef(a.ref, b.ref));
          return out;
        }
      `,
      hints: ['Index both sides by ref in Maps.', 'Walk the ledger for three of the buckets, then the bank for the fourth.'],
      skills: ['consistency', 'data-transformation'],
      explanation:
        'Reconciliation is how payment teams find the bugs and outages that every other safeguard missed: a timeout that the bank actually processed (missing in ledger), a payment that never settled (missing in bank), or a fee applied twice (amount mismatch). Each bucket feeds a different investigation queue.',
    }),
    codeEx({
      slug: 'transfer-with-outbox',
      title: 'Write the event in the same transaction',
      prompt:
        'The tests create the schema (with `outbox`) and seed data described above. Export `transferWithOutbox(db, { txnId, from, to, amount, at })`: in **one** transaction, check funds (`Error(\'insufficient funds\')` when `from` may not go negative and lacks the amount), insert the transaction and its two entries, and insert an outbox row with `topic = \'payment.posted\'`, `payload = JSON.stringify({ txnId, from, to, amount })` and `published_at = NULL`. Roll back on error. Return the outbox row id.',
      starter: 'export function transferWithOutbox(db, { txnId, from, to, amount, at }) {\n  // your code here\n}\n',
      solution: code`
        export function transferWithOutbox(db, { txnId, from, to, amount, at }) {
          db.exec('BEGIN');
          try {
            const src = db.prepare('SELECT allow_negative FROM accounts WHERE id = ?').get(from);
            const { b } = db.prepare('SELECT COALESCE(SUM(amount), 0) AS b FROM entries WHERE account_id = ?').get(from);
            if (!src || (!src.allow_negative && b < amount)) throw new Error('insufficient funds');
            db.prepare('INSERT INTO transactions(id, created_at) VALUES (?, ?)').run(txnId, at);
            const entry = db.prepare('INSERT INTO entries(txn_id, account_id, amount) VALUES (?, ?, ?)');
            entry.run(txnId, from, -amount);
            entry.run(txnId, to, amount);
            const { lastInsertRowid } = db
              .prepare('INSERT INTO outbox(topic, payload, published_at) VALUES (?, ?, NULL)')
              .run('payment.posted', JSON.stringify({ txnId, from, to, amount }));
            db.exec('COMMIT');
            return Number(lastInsertRowid);
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('event and money commit together', `${PAY} ${BAL} assert.equal(typeof mod.transferWithOutbox, 'function', 'export transferWithOutbox'); assert.equal(mod.transferWithOutbox(db, { txnId: 't1', from: 'ana', to: 'ben', amount: 300, at: 1 }), 1); assert.equal(mod.transferWithOutbox(db, { txnId: 't2', from: 'ana', to: 'fees', amount: 20, at: 2 }), 2); assert.deepStrictEqual(plain(db.prepare('SELECT id, topic, payload, published_at FROM outbox ORDER BY id').all()), [{ id: 1, topic: 'payment.posted', payload: '{"txnId":"t1","from":"ana","to":"ben","amount":300}', published_at: null }, { id: 2, topic: 'payment.posted', payload: '{"txnId":"t2","from":"ana","to":"fees","amount":20}', published_at: null }]); assert.equal(bal('ana'), 9680);`),
        t('no event for a failed transfer', `${PAY} assert.throws(() => mod.transferWithOutbox(db, { txnId: 't1', from: 'ben', to: 'ana', amount: 1, at: 1 }), /insufficient funds/); assert.throws(() => mod.transferWithOutbox(db, { txnId: 't0', from: 'bank', to: 'ana', amount: 1, at: 1 }), /UNIQUE/); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM outbox').get().n, 0); ${USABLE}`),
        t("an external account may go negative", `${PAY} ${BAL} assert.equal(mod.transferWithOutbox(db, { txnId: 't1', from: 'bank', to: 'ben', amount: 50000, at: 1 }), 1); assert.equal(bal('bank'), -60000); assert.equal(JSON.parse(db.prepare('SELECT payload FROM outbox').get().payload).amount, 50000); assert.equal(db.prepare('SELECT created_at FROM transactions WHERE id = ?').get('t1').created_at, 1);`),
      ],
      hints: ['The outbox insert goes right before COMMIT.', 'run() returns lastInsertRowid (possibly a BigInt; convert with Number).'],
      skills: ['reliability', 'sql-transactions'],
      explanation:
        'Because the event row commits or rolls back with the entries, "money moved" and "event recorded" can never disagree. The second test shows it: when the duplicate transaction id aborts the write, no event exists to announce a payment that never happened.',
    }),
    codeEx({
      slug: 'relay-outbox',
      title: 'The outbox relay',
      prompt:
        'The tests create the schema with `outbox`. Export `relayOutbox(db, publish, { limit, now })`: read up to `limit` rows with `published_at IS NULL` ordered by id; for each, call `publish({ id, topic, payload })` with `payload` parsed from JSON. If it returns normally, set that row\'s `published_at = now`; if it throws, stop. Return `{ published, failed }` (count published in this run; `failed` true if a publish threw).',
      starter: 'export function relayOutbox(db, publish, { limit, now }) {\n  // your code here\n}\n',
      solution: code`
        export function relayOutbox(db, publish, { limit, now }) {
          const rows = db.prepare('SELECT id, topic, payload FROM outbox WHERE published_at IS NULL ORDER BY id LIMIT ?').all(limit);
          const mark = db.prepare('UPDATE outbox SET published_at = ? WHERE id = ?');
          let published = 0;
          for (const row of rows) {
            try {
              publish({ id: row.id, topic: row.topic, payload: JSON.parse(row.payload) });
            } catch {
              return { published, failed: true };
            }
            mark.run(now, row.id);
            published++;
          }
          return { published, failed: false };
        }
      `,
      tests: [
        t('publishes in order and marks rows', `${PAY} assert.equal(typeof mod.relayOutbox, 'function', 'export relayOutbox'); const ins = db.prepare('INSERT INTO outbox(topic, payload) VALUES (?, ?)'); for (let i = 1; i <= 3; i++) ins.run('payment.posted', JSON.stringify({ n: i })); const sent = []; assert.deepStrictEqual(mod.relayOutbox(db, (m) => sent.push(m), { limit: 2, now: 50 }), { published: 2, failed: false }); assert.deepStrictEqual(sent, [{ id: 1, topic: 'payment.posted', payload: { n: 1 } }, { id: 2, topic: 'payment.posted', payload: { n: 2 } }]); assert.deepStrictEqual(plain(db.prepare('SELECT published_at FROM outbox ORDER BY id').all()).map((r) => r.published_at), [50, 50, null]); assert.deepStrictEqual(mod.relayOutbox(db, (m) => sent.push(m), { limit: 10, now: 60 }), { published: 1, failed: false }); assert.deepStrictEqual(mod.relayOutbox(db, () => { throw new Error('should not be called'); }, { limit: 10, now: 70 }), { published: 0, failed: false });`),
        t('stops at the first failure and retries later', `${PAY} const ins = db.prepare('INSERT INTO outbox(topic, payload) VALUES (?, ?)'); for (let i = 1; i <= 3; i++) ins.run('t', String(i)); let calls = 0; const flaky = (m) => { calls++; if (m.id === 2) throw new Error('broker down'); }; assert.deepStrictEqual(mod.relayOutbox(db, flaky, { limit: 10, now: 1 }), { published: 1, failed: true }); assert.equal(calls, 2, 'row 3 is not attempted after a failure (keeps order)'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM outbox WHERE published_at IS NULL').get().n, 2); const got = []; assert.deepStrictEqual(mod.relayOutbox(db, (m) => got.push(m.payload), { limit: 10, now: 2 }), { published: 2, failed: false }); assert.deepStrictEqual(got, [2, 3]);`),
      ],
      hints: ['Select the unpublished rows first, then loop.', 'Mark a row only after publish returns.'],
      skills: ['reliability', 'event-driven'],
      explanation:
        'Marking after a successful publish gives at-least-once delivery: a crash between publish and mark republishes that row next run, which idempotent consumers absorb. Stopping at the first failure preserves order per relay, which matters when later events depend on earlier ones.',
    }),
    codeEx({
      slug: 'idempotent-consumer',
      title: 'An idempotent event consumer',
      prompt: code`
        Restating the Events, Queues & Real-Time Apps pattern for the receiving side of the outbox: export \`createIdempotentConsumer()\` with \`handle(event, effect)\`:
        - if \`event.id\` was already processed successfully, do nothing and return \`{ applied: false }\`;
        - otherwise call \`effect(event)\`; if it throws, let the error propagate **without** remembering the id (so a redelivery can retry); if it succeeds, remember the id and return \`{ applied: true }\`.
        Also expose \`processed()\` returning the number of distinct ids applied.
      `,
      starter: 'export function createIdempotentConsumer() {\n  // your code here\n}\n',
      solution: code`
        export function createIdempotentConsumer() {
          const done = new Set();
          return {
            handle(event, effect) {
              if (done.has(event.id)) return { applied: false };
              effect(event);
              done.add(event.id);
              return { applied: true };
            },
            processed() {
              return done.size;
            },
          };
        }
      `,
      tests: [
        t('dedupes redeliveries', "assert.equal(typeof mod.createIdempotentConsumer, 'function', 'export createIdempotentConsumer'); const c = mod.createIdempotentConsumer(); let emails = 0; const send = () => { emails++; }; assert.deepStrictEqual(c.handle({ id: 1 }, send), { applied: true }); assert.deepStrictEqual(c.handle({ id: 1 }, send), { applied: false }); assert.deepStrictEqual(c.handle({ id: 2 }, send), { applied: true }); assert.equal(emails, 2); assert.equal(c.processed(), 2);"),
        t('failed effects can be retried', "const c = mod.createIdempotentConsumer(); let n = 0; assert.throws(() => c.handle({ id: 'e' }, () => { throw new Error('smtp down'); }), /smtp down/); assert.equal(c.processed(), 0); assert.deepStrictEqual(c.handle({ id: 'e' }, () => { n++; }), { applied: true }); assert.equal(n, 1);"),
        t("consumers are independent", "const a = mod.createIdempotentConsumer(); const b = mod.createIdempotentConsumer(); let n = 0; const fx = () => { n++; }; a.handle({ id: 1 }, fx); assert.deepStrictEqual(b.handle({ id: 1 }, fx), { applied: true }); assert.deepStrictEqual(a.handle({ id: 2 }, fx), { applied: true }); assert.equal(n, 3); assert.equal(a.processed(), 2); assert.equal(b.processed(), 1);"),
      ],
      hints: ['A Set of processed ids.', 'Add the id only after effect returns.'],
      skills: ['idempotency', 'event-driven'],
      explanation:
        'The outbox relay guarantees at-least-once delivery; this consumer turns it into exactly-once effects. In production the "seen" set lives in the consumer\'s database, ideally updated in the same transaction as the effect, for the same reason the payment key lives with the ledger entries.',
    }),
    codeEx({
      slug: 'payments-challenge',
      title: 'Challenge: the payments service',
      difficulty: 3,
      prompt:
        'Export `createPaymentsService(db, { now, nextId })` for an empty `node:sqlite` database with foreign keys on (`now()` and `nextId()` are injected):\n\n' +
        '- `init()`: create the five tables from this module (accounts, transactions, entries, idempotency_keys, outbox) exactly as documented.\n' +
        '- `openAccount(id, { allowNegative = false } = {})`.\n' +
        "- `pay({ key, from, to, amount })`: in **one** transaction: idempotency first (request hash `from + '|' + to + '|' + amount`; same hash replays `{ txnId, replayed: true }`, a different hash throws `Error('idempotency key reused')`); then validate (`'invalid amount'` unless a positive integer, `'same account'`, `'unknown account'`, `'insufficient funds'` unless `from` may go negative); then insert the transaction (`id = nextId()`, `created_at = now()`), two entries, the idempotency key (response JSON `{ txnId }`), and an outbox row (`topic 'payment.posted'`, payload JSON `{ txnId, from, to, amount }`). Roll back on any error. Return `{ txnId, replayed: false }`.\n" +
        '- `balance(id)`: sum of entries (0 if none).\n' +
        '- `relay(publish)`: publish unpublished outbox rows in id order as `{ id, topic, payload }` (payload parsed), marking each with `published_at = now()` after success; stop at the first throw. Return the number published.\n' +
        "- `reconcile(bankRows)`: compare `[{ ref, amount }]` (ref = txn id) with the ledger's payments, where a payment's amount is the sum of its positive entries. Return `{ matched, missingInBank, missingInLedger, amountMismatch }` as in the reconcile exercise (lists sorted by ref; mismatches as `{ ref, ledger, bank }`).",
      starter: 'export function createPaymentsService(db, { now, nextId }) {\n  // your code here\n}\n',
      solution: code`
        export function createPaymentsService(db, { now, nextId }) {
          const tx = (fn) => {
            db.exec('BEGIN');
            try {
              const result = fn();
              db.exec('COMMIT');
              return result;
            } catch (err) {
              db.exec('ROLLBACK');
              throw err;
            }
          };
          const balance = (id) => db.prepare('SELECT COALESCE(SUM(amount), 0) AS b FROM entries WHERE account_id = ?').get(id).b;

          return {
            init() {
              db.exec(\`
                CREATE TABLE accounts(id TEXT PRIMARY KEY, allow_negative INTEGER NOT NULL DEFAULT 0);
                CREATE TABLE transactions(id TEXT PRIMARY KEY, created_at INTEGER NOT NULL,
                  kind TEXT NOT NULL DEFAULT 'transfer', reverses TEXT UNIQUE REFERENCES transactions(id));
                CREATE TABLE entries(id INTEGER PRIMARY KEY AUTOINCREMENT,
                  txn_id TEXT NOT NULL REFERENCES transactions(id),
                  account_id TEXT NOT NULL REFERENCES accounts(id),
                  amount INTEGER NOT NULL CHECK(amount <> 0));
                CREATE TABLE idempotency_keys(key TEXT PRIMARY KEY, request_hash TEXT NOT NULL,
                  txn_id TEXT NOT NULL, response TEXT NOT NULL);
                CREATE TABLE outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, topic TEXT NOT NULL,
                  payload TEXT NOT NULL, published_at INTEGER);
              \`);
            },
            openAccount(id, { allowNegative = false } = {}) {
              db.prepare('INSERT INTO accounts(id, allow_negative) VALUES (?, ?)').run(id, allowNegative ? 1 : 0);
            },
            pay({ key, from, to, amount }) {
              return tx(() => {
                const requestHash = from + '|' + to + '|' + amount;
                const prior = db.prepare('SELECT request_hash, response FROM idempotency_keys WHERE key = ?').get(key);
                if (prior) {
                  if (prior.request_hash !== requestHash) throw new Error('idempotency key reused');
                  return { ...JSON.parse(prior.response), replayed: true };
                }
                if (!Number.isInteger(amount) || amount <= 0) throw new Error('invalid amount');
                if (from === to) throw new Error('same account');
                const src = db.prepare('SELECT allow_negative FROM accounts WHERE id = ?').get(from);
                const dst = db.prepare('SELECT 1 FROM accounts WHERE id = ?').get(to);
                if (!src || !dst) throw new Error('unknown account');
                if (!src.allow_negative && balance(from) < amount) throw new Error('insufficient funds');
                const txnId = nextId();
                db.prepare('INSERT INTO transactions(id, created_at) VALUES (?, ?)').run(txnId, now());
                const entry = db.prepare('INSERT INTO entries(txn_id, account_id, amount) VALUES (?, ?, ?)');
                entry.run(txnId, from, -amount);
                entry.run(txnId, to, amount);
                db.prepare('INSERT INTO idempotency_keys VALUES (?, ?, ?, ?)').run(key, requestHash, txnId, JSON.stringify({ txnId }));
                db.prepare("INSERT INTO outbox(topic, payload) VALUES ('payment.posted', ?)").run(JSON.stringify({ txnId, from, to, amount }));
                return { txnId, replayed: false };
              });
            },
            balance,
            relay(publish) {
              const rows = db.prepare('SELECT id, topic, payload FROM outbox WHERE published_at IS NULL ORDER BY id').all();
              let n = 0;
              for (const r of rows) {
                try {
                  publish({ id: r.id, topic: r.topic, payload: JSON.parse(r.payload) });
                } catch {
                  break;
                }
                db.prepare('UPDATE outbox SET published_at = ? WHERE id = ?').run(now(), r.id);
                n++;
              }
              return n;
            },
            reconcile(bankRows) {
              const ledger = new Map(
                db.prepare('SELECT txn_id AS ref, SUM(amount) AS amount FROM entries WHERE amount > 0 GROUP BY txn_id').all().map((r) => [r.ref, r.amount]),
              );
              const bank = new Map(bankRows.map((r) => [r.ref, r.amount]));
              const out = { matched: [], missingInBank: [], missingInLedger: [], amountMismatch: [] };
              for (const [ref, amount] of ledger) {
                if (!bank.has(ref)) out.missingInBank.push(ref);
                else if (bank.get(ref) === amount) out.matched.push(ref);
                else out.amountMismatch.push({ ref, ledger: amount, bank: bank.get(ref) });
              }
              for (const ref of bank.keys()) if (!ledger.has(ref)) out.missingInLedger.push(ref);
              const by = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
              out.matched.sort(by);
              out.missingInBank.sort(by);
              out.missingInLedger.sort(by);
              out.amountMismatch.sort((a, b) => by(a.ref, b.ref));
              return out;
            },
          };
        }
      `,
      tests: [
        t('pays, replays, and records events', `${DB} ${PLAIN} assert.equal(typeof mod.createPaymentsService, 'function', 'export createPaymentsService'); let n = 0; const s = mod.createPaymentsService(db, { now: () => 1000, nextId: () => 'tx' + (++n) }); s.init(); s.openAccount('bank', { allowNegative: true }); s.openAccount('ana'); s.openAccount('ben'); assert.deepStrictEqual(s.pay({ key: 'fund-ana', from: 'bank', to: 'ana', amount: 5000 }), { txnId: 'tx1', replayed: false }); assert.deepStrictEqual(s.pay({ key: 'k1', from: 'ana', to: 'ben', amount: 1200 }), { txnId: 'tx2', replayed: false }); assert.deepStrictEqual(s.pay({ key: 'k1', from: 'ana', to: 'ben', amount: 1200 }), { txnId: 'tx2', replayed: true }); assert.deepStrictEqual([s.balance('bank'), s.balance('ana'), s.balance('ben'), s.balance('nobody')], [-5000, 3800, 1200, 0]); assert.equal(db.prepare('SELECT SUM(amount) AS s FROM entries').get().s, 0); assert.deepStrictEqual(plain(db.prepare('SELECT topic, payload, published_at FROM outbox ORDER BY id').all()), [{ topic: 'payment.posted', payload: '{"txnId":"tx1","from":"bank","to":"ana","amount":5000}', published_at: null }, { topic: 'payment.posted', payload: '{"txnId":"tx2","from":"ana","to":"ben","amount":1200}', published_at: null }]); assert.equal(db.prepare('SELECT created_at FROM transactions WHERE id = ?').get('tx2').created_at, 1000);`),
        t('errors roll back everything', `${DB} let n = 0; const s = mod.createPaymentsService(db, { now: () => 1, nextId: () => 'tx' + (++n) }); s.init(); s.openAccount('bank', { allowNegative: true }); s.openAccount('ana'); s.openAccount('ben'); s.pay({ key: 'f', from: 'bank', to: 'ana', amount: 100 }); assert.throws(() => s.pay({ key: 'f', from: 'bank', to: 'ana', amount: 101 }), /idempotency key reused/); assert.throws(() => s.pay({ key: 'a', from: 'ana', to: 'ben', amount: 101 }), /insufficient funds/); assert.throws(() => s.pay({ key: 'b', from: 'ana', to: 'ben', amount: 0 }), /invalid amount/); assert.throws(() => s.pay({ key: 'c', from: 'ana', to: 'ana', amount: 1 }), /same account/); assert.throws(() => s.pay({ key: 'd', from: 'ana', to: 'ghost', amount: 1 }), /unknown account/); db.exec('BEGIN'); db.exec('ROLLBACK'); for (const [table, count] of [['transactions', 1], ['entries', 2], ['idempotency_keys', 1], ['outbox', 1]]) assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ' + table).get().n, count, table); assert.equal(s.pay({ key: 'a', from: 'ana', to: 'ben', amount: 100 }).replayed, false, 'a failed key can be retried');`),
        t('relay publishes at least once, in order', `${DB} let n = 0; let clock = 10; const s = mod.createPaymentsService(db, { now: () => clock, nextId: () => 'tx' + (++n) }); s.init(); s.openAccount('bank', { allowNegative: true }); s.openAccount('ana'); for (let i = 0; i < 3; i++) s.pay({ key: 'k' + i, from: 'bank', to: 'ana', amount: 10 + i }); const got = []; let fail = true; const flaky = (m) => { if (m.payload.txnId === 'tx2' && fail) { fail = false; throw new Error('broker down'); } got.push(m.payload.txnId); }; assert.equal(s.relay(flaky), 1); clock = 20; assert.equal(s.relay(flaky), 2); assert.equal(s.relay(flaky), 0); assert.deepStrictEqual(got, ['tx1', 'tx2', 'tx3']); assert.deepStrictEqual(db.prepare('SELECT published_at FROM outbox ORDER BY id').all().map((r) => r.published_at), [10, 20, 20]);`),
        t('reconciles with the bank file', `${DB} let n = 0; const s = mod.createPaymentsService(db, { now: () => 1, nextId: () => 'tx' + (++n) }); s.init(); s.openAccount('bank', { allowNegative: true }); s.openAccount('ana'); s.openAccount('ben'); s.pay({ key: '1', from: 'bank', to: 'ana', amount: 500 }); s.pay({ key: '2', from: 'ana', to: 'ben', amount: 200 }); s.pay({ key: '3', from: 'ana', to: 'ben', amount: 50 }); assert.deepStrictEqual(JSON.parse(JSON.stringify(s.reconcile([{ ref: 'tx1', amount: 500 }, { ref: 'tx2', amount: 210 }, { ref: 'tx9', amount: 5 }]))), { matched: ['tx1'], missingInBank: ['tx3'], missingInLedger: ['tx9'], amountMismatch: [{ ref: 'tx2', ledger: 200, bank: 210 }] });`),
      ],
      hints: [
        'Write a small tx(fn) helper that wraps BEGIN/COMMIT/ROLLBACK.',
        'In pay: idempotency lookup, validation, then all inserts (transaction, entries, key, outbox) inside the same tx.',
        'For reconcile, a payment amount is SUM(amount) over its positive entries; reuse the reconcile bucket logic.',
      ],
      skills: ['system-design', 'idempotency'],
      explanation:
        'This is the core of a real payments backend: a double-entry ledger that never goes out of balance, idempotency keys stored atomically with the money movement, an outbox that makes event publication reliable, and reconciliation as the external check. Every write path goes through one transaction helper, which is the simplest way to make "all or nothing" impossible to forget.',
    }),
    codeEx({
      slug: 'idempotent-refund',
      title: 'Idempotent refunds by reversal',
      reviewOf: ref(M, 'idempotency-reconciliation', 'payments-challenge'),
      prompt:
        'Refunds never edit history: they post a **reversing** transaction. The tests create the full schema and seed data described in this module (the `transactions.reverses` column is `UNIQUE`).\n\n' +
        'Export `refund(db, { key, originalTxnId, txnId, at })`, all in one transaction:\n' +
        "- idempotency: request hash `'refund:' + originalTxnId`. A known key with the same hash returns the stored response plus `replayed: true`; a different hash throws `Error('idempotency key reused')`;\n" +
        "- throw `Error('unknown transaction')` if the original does not exist and `Error('already refunded')` if some transaction already reverses it;\n" +
        "- insert transaction `txnId` with `kind = 'refund'`, `reverses = originalTxnId`, `created_at = at`, and one entry per original entry with the amount negated (in original entry order). Refunds are not balance-checked here;\n" +
        '- store the key with response `JSON.stringify({ txnId, reverses: originalTxnId })` and return that response plus `replayed: false`. Roll back on any error.',
      starter: 'export function refund(db, { key, originalTxnId, txnId, at }) {\n  // your code here\n}\n',
      solution: code`
        export function refund(db, { key, originalTxnId, txnId, at }) {
          const requestHash = 'refund:' + originalTxnId;
          db.exec('BEGIN');
          try {
            const prior = db.prepare('SELECT request_hash, response FROM idempotency_keys WHERE key = ?').get(key);
            if (prior) {
              if (prior.request_hash !== requestHash) throw new Error('idempotency key reused');
              db.exec('COMMIT');
              return { ...JSON.parse(prior.response), replayed: true };
            }
            if (!db.prepare('SELECT 1 FROM transactions WHERE id = ?').get(originalTxnId)) throw new Error('unknown transaction');
            if (db.prepare('SELECT 1 FROM transactions WHERE reverses = ?').get(originalTxnId)) throw new Error('already refunded');
            db.prepare("INSERT INTO transactions(id, created_at, kind, reverses) VALUES (?, ?, 'refund', ?)").run(txnId, at, originalTxnId);
            const ins = db.prepare('INSERT INTO entries(txn_id, account_id, amount) VALUES (?, ?, ?)');
            for (const e of db.prepare('SELECT account_id, amount FROM entries WHERE txn_id = ? ORDER BY id').all(originalTxnId)) ins.run(txnId, e.account_id, -e.amount);
            const response = { txnId, reverses: originalTxnId };
            db.prepare('INSERT INTO idempotency_keys(key, request_hash, txn_id, response) VALUES (?, ?, ?, ?)').run(key, requestHash, txnId, JSON.stringify(response));
            db.exec('COMMIT');
            return { ...response, replayed: false };
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('reverses a multi-leg payment once', `${PAY} ${BAL} assert.equal(typeof mod.refund, 'function', 'export refund'); db.exec("INSERT INTO transactions(id, created_at) VALUES ('p1', 5); INSERT INTO entries(txn_id, account_id, amount) VALUES ('p1', 'ana', -1000), ('p1', 'ben', 970), ('p1', 'fees', 30)"); assert.deepStrictEqual(mod.refund(db, { key: 'r-k1', originalTxnId: 'p1', txnId: 'r1', at: 9 }), { txnId: 'r1', reverses: 'p1', replayed: false }); assert.deepStrictEqual([bal('ana'), bal('ben'), bal('fees')], [10000, 0, 0]); assert.deepStrictEqual(plain(db.prepare("SELECT account_id, amount FROM entries WHERE txn_id = 'r1' ORDER BY id").all()), [{ account_id: 'ana', amount: 1000 }, { account_id: 'ben', amount: -970 }, { account_id: 'fees', amount: -30 }]); assert.deepStrictEqual(plain(db.prepare("SELECT kind, reverses, created_at FROM transactions WHERE id = 'r1'").get()), { kind: 'refund', reverses: 'p1', created_at: 9 }); assert.deepStrictEqual(mod.refund(db, { key: 'r-k1', originalTxnId: 'p1', txnId: 'r2', at: 10 }), { txnId: 'r1', reverses: 'p1', replayed: true }); assert.throws(() => mod.refund(db, { key: 'r-k2', originalTxnId: 'p1', txnId: 'r3', at: 11 }), /already refunded/); ${USABLE} assert.equal(bal('ana'), 10000);`),
        t('validation and key reuse', `${PAY} assert.throws(() => mod.refund(db, { key: 'k', originalTxnId: 'nope', txnId: 'r1', at: 1 }), /unknown transaction/); ${USABLE} mod.refund(db, { key: 'k', originalTxnId: 't0', txnId: 'r1', at: 1 }); assert.throws(() => mod.refund(db, { key: 'k', originalTxnId: 'r1', txnId: 'r2', at: 2 }), /idempotency key reused/); ${USABLE} assert.equal(db.prepare('SELECT COUNT(*) AS n FROM transactions').get().n, 2);`),
        t("a replay writes nothing and a second key cannot refund again", `${PAY} ${BAL} const first = mod.refund(db, { key: 'k1', originalTxnId: 't0', txnId: 'r1', at: 5 }); assert.deepStrictEqual(first, { txnId: 'r1', reverses: 't0', replayed: false }); const n = db.prepare('SELECT COUNT(*) AS n FROM entries').get().n; assert.deepStrictEqual(mod.refund(db, { key: 'k1', originalTxnId: 't0', txnId: 'r9', at: 6 }), { txnId: 'r1', reverses: 't0', replayed: true }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM entries').get().n, n); assert.throws(() => mod.refund(db, { key: 'k2', originalTxnId: 't0', txnId: 'r2', at: 7 }), /already refunded/); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.equal(bal('ana'), 0);`),
      ],
      hints: ['Same transaction shape as the idempotent pay exercise.', 'Read the original entries ordered by id and insert their negations.'],
      skills: ['idempotency', 'sql-transactions'],
      explanation:
        'Reversal keeps the audit trail intact: the original payment and its refund both remain visible, and their entries cancel exactly. Two independent guards stop double refunds: the idempotency key catches client retries, and the UNIQUE reverses column catches a second refund attempt with a new key, even from a different code path.',
    }),
    writtenEx({
      slug: 'review-payments-pr',
      title: 'Design review: wallet payments PR',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'idempotency'],
      prompt: code`
        A PR implements wallet-to-wallet payments:

        \`\`\`js
        async function pay(req) {
          const amount = parseFloat(req.body.amount);                  // "12.99"
          const from = await db.get('SELECT balance FROM wallets WHERE id = ?', req.body.from);
          if (from.balance < amount) throw new HttpError(402);
          await kafka.publish('payment.posted', { ...req.body });       // notify other services
          await db.run('UPDATE wallets SET balance = balance - ? WHERE id = ?', amount, req.body.from);
          await db.run('UPDATE wallets SET balance = balance + ? WHERE id = ?', amount, req.body.to);
          return { ok: true };
        }
        \`\`\`

        The mobile client retries automatically on timeouts. Support sometimes "fixes" balances with manual UPDATEs.
        Write a review: list the defects with a concrete failure scenario for each, and describe the design you would accept.
      `,
      starter: 'Defects:\n\nAccepted design:\n\nTests I would require:\n',
      solution: code`
        Defects:
        1. parseFloat on money: "12.99" becomes 12.99 in binary floating point; balances drift by fractions of a cent and reconciliation fails. Parse to integer cents and reject more than two decimals.
        2. Check-then-update outside a transaction: two concurrent payments both read balance 20 and both pay 15, leaving -10. The debit, credit and balance check must happen in one transaction (and the balance should be derived from ledger entries, not a mutable column).
        3. No transaction around the two UPDATEs: a crash between them destroys money (debited but never credited).
        4. Kafka publish before the writes: if the writes fail, other services act on a payment that never happened; if the process crashes after the writes but the publish path changes order, events can be lost. Use an outbox row in the same transaction and a relay with idempotent consumers.
        5. Automatic retries without an idempotency key: a timeout after the writes commits causes a second charge. Require an Idempotency-Key, store it with the request fingerprint and response in the same transaction, replay on retry, and reject reuse with a different body.
        6. Mutable balances plus manual support UPDATEs leave no audit trail. Use an append-only double-entry ledger (entries summing to zero) and fix mistakes with reversing transactions; run a trial balance and reconciliation against the bank file daily.
        Accepted design: POST /payments with Idempotency-Key -> one DB transaction: idempotency lookup, validate integer cents, check balance from entries, insert transaction + entries, insert key + response, insert outbox row -> commit -> relay publishes payment.posted at least once -> consumers dedupe by event id. Refunds are reversal transactions guarded by a UNIQUE reverses column.
        Tests: concurrent double-spend attempt; crash injected between legs leaves no partial state; same key replay returns the same txn; same key different amount is rejected; failed transaction emits no outbox row; trial balance total is zero.
      `,
      rubric: rubric([
        ['money-type', 'Flags float money and requires integer cents with strict parsing.'],
        ['atomicity', 'Requires the balance check, debit and credit in one transaction, explaining the double-spend and half-transfer scenarios.'],
        ['outbox', 'Moves the Kafka publish into an outbox written in the same transaction, with idempotent consumers.'],
        ['idempotency', 'Requires idempotency keys stored atomically with the payment, replay on retry, rejection on reuse with a different request.'],
        ['ledger-audit', 'Replaces mutable balances and manual UPDATEs with an append-only double-entry ledger, reversals, trial balance and reconciliation.'],
        ['tests', 'Names concrete tests for concurrency, rollback, replay and event emission.'],
      ]),
      hints: ['Run the code twice concurrently with the same balance.', 'What happens when the client times out after the second UPDATE?'],
      explanation:
        'Payments concentrate every reliability lesson in this course: exact arithmetic, atomic transactions, idempotent retries, reliable events and independent reconciliation. Each defect in the PR is prevented by a specific exercise in this module.',
    }),
  ],
);

export default module_(M, 'Case study: payments ledger', [doubleEntry, idempotency]);
