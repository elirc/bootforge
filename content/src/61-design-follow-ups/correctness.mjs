import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, traceStateEx, retrieve, code } from '../_lib.mjs';
import { t, has, ref, S, SH, sol, rubric, withSchema, USABLE, fnv1a } from './_fu.mjs';

const M = 'correctness';

// ---------- reference implementations ----------

function checkInvariants(state, rules) {
  const out = [];
  for (const rule of rules) {
    const rows = state[rule.table] ?? [];
    if (rule.kind === 'non-negative') {
      for (const r of rows) if (r[rule.field] < 0) out.push({ rule: rule.id, row: r.id });
    } else if (rule.kind === 'unique') {
      const seen = new Set();
      for (const r of rows) {
        if (seen.has(r[rule.field])) out.push({ rule: rule.id, row: r.id });
        else seen.add(r[rule.field]);
      }
    } else if (rule.kind === 'references') {
      const ids = new Set((state[rule.target] ?? []).map((x) => x.id));
      for (const r of rows) if (!ids.has(r[rule.field])) out.push({ rule: rule.id, row: r.id });
    } else if (rule.kind === 'sum-matches') {
      const sums = new Map();
      for (const c of state[rule.child] ?? []) sums.set(c[rule.childKey], (sums.get(c[rule.childKey]) ?? 0) + c[rule.childField]);
      for (const r of rows) if ((sums.get(r.id) ?? 0) !== r[rule.field]) out.push({ rule: rule.id, row: r.id });
    }
  }
  return out;
}

function sampleForAudit(ids, ratePct, salt) {
  return ids.filter((id) => fnv1a(salt + ':' + id) % 100 < ratePct);
}

function repairPlan(diffs, policy) {
  const actions = [];
  const seen = new Set();
  let autoCount = 0;
  let capHit = false;
  let missingInternal = false;
  for (const d of diffs) {
    if (seen.has(d.id)) continue;
    seen.add(d.id);
    let action = 'review';
    let reason;
    if (d.kind === 'missing-internal') {
      reason = 'provider has a charge we do not';
      missingInternal = true;
    } else if (d.kind === 'missing-external') {
      reason = 'we recorded a charge the provider does not have';
    } else if (d.kind === 'status-mismatch') {
      action = 'auto-fix';
      reason = 'take provider status ' + d.external;
    } else if (d.kind === 'amount-mismatch') {
      if (Math.abs(d.deltaCents) <= policy.autoFixMaxCents) {
        action = 'auto-fix';
        reason = 'small amount drift';
      } else {
        reason = 'amount differs by ' + Math.abs(d.deltaCents) + ' cents';
      }
    } else {
      reason = 'unknown diff kind';
    }
    if (action === 'auto-fix') {
      if (autoCount >= policy.maxAutoFixes) {
        action = 'review';
        reason = 'auto-fix cap reached';
        capHit = true;
      } else {
        autoCount++;
      }
    }
    actions.push({ id: d.id, action, reason });
  }
  const reviews = actions.filter((a) => a.action === 'review').length;
  const alertReason = missingInternal ? 'missing-internal' : capHit ? 'auto-fix cap reached' : reviews >= policy.alertOnReviewCount ? 'review backlog' : null;
  return { actions, alert: alertReason !== null, alertReason };
}

function chainSemantics(hops) {
  let lastRetry = -1;
  let lastDedupe = -1;
  for (let i = 0; i < hops.length; i++) {
    if (hops[i].delivery === 'at-most-once') return 'at-most-once';
    if (hops[i].delivery === 'at-least-once') lastRetry = i;
    if (hops[i].dedupe) lastDedupe = i;
  }
  return lastDedupe >= lastRetry ? 'effectively-once' : 'at-least-once';
}

function dedupeHorizonOk(retentionMs, maxRedeliveryMs) {
  return retentionMs >= maxRedeliveryMs;
}

function exactlyOnceAudit(design) {
  const semantics = chainSemantics(design.hops);
  if (semantics === 'at-most-once') {
    const hop = design.hops.find((h) => h.delivery === 'at-most-once');
    return { claim: 'at-most-once', fix: 'make ' + hop.name + ' retry and dedupe downstream' };
  }
  if (semantics === 'at-least-once') {
    let last = 0;
    design.hops.forEach((h, i) => { if (h.delivery === 'at-least-once') last = i; });
    return { claim: 'at-least-once', fix: 'dedupe at or after ' + design.hops[last].name };
  }
  if (!dedupeHorizonOk(design.dedupeRetentionMs, design.maxRedeliveryMs)) {
    return { claim: 'at-least-once', fix: 'keep dedupe keys for at least ' + design.maxRedeliveryMs + ' ms' };
  }
  return { claim: 'effectively-once', fix: null };
}

function chooseKeyScope(operations, options) {
  const keys = [];
  const warnings = [];
  const naturalOwner = new Map();
  for (const op of operations) {
    let key;
    let scope;
    let ttlMs;
    if (op.naturalKey) {
      key = 'natural:' + op.naturalKey;
      scope = 'global';
      ttlMs = null;
      if (naturalOwner.has(op.naturalKey)) warnings.push('natural key ' + op.naturalKey + ' shared by ' + naturalOwner.get(op.naturalKey) + ' and ' + op.name);
      else naturalOwner.set(op.naturalKey, op.name);
    } else {
      key = op.actor === 'system' ? 'job:' + op.name : op.repeatsAreDistinct ? 'client-key' : 'payload-hash';
      scope = op.actor;
      ttlMs = Math.min(options.maxTtlMs, Math.max(2 * op.retryWindowMs, op.effect === 'money' ? 86400000 : 0));
      if (op.retryWindowMs > ttlMs) warnings.push(op.name + ': retries outlive the dedupe window');
    }
    keys.push({ name: op.name, key, scope, ttlMs });
  }
  keys.sort((a, b) => (a.name < b.name ? -1 : 1));
  return { keys, warnings };
}

// ---------- fixtures ----------

const STATE = {
  orders: [{ id: 1, total: 1500, customer: 'c1' }, { id: 2, total: 800, customer: 'c9' }, { id: 3, total: -200, customer: 'c2' }, { id: 4, total: 0, customer: 'c2' }],
  lines: [{ id: 10, orderId: 1, amount: 1000 }, { id: 11, orderId: 1, amount: 500 }, { id: 12, orderId: 2, amount: 700 }, { id: 13, orderId: 7, amount: 50 }],
  payments: [{ id: 'p1', orderId: 1, ref: 'ch_1' }, { id: 'p2', orderId: 2, ref: 'ch_2' }, { id: 'p3', orderId: 2, ref: 'ch_2' }],
  customers: [{ id: 'c1' }, { id: 'c2' }],
};
const RULES = [
  { id: 'total-non-negative', kind: 'non-negative', table: 'orders', field: 'total' },
  { id: 'one-payment-per-charge', kind: 'unique', table: 'payments', field: 'ref' },
  { id: 'line-has-order', kind: 'references', table: 'lines', field: 'orderId', target: 'orders' },
  { id: 'order-has-customer', kind: 'references', table: 'orders', field: 'customer', target: 'customers' },
  { id: 'total-is-sum-of-lines', kind: 'sum-matches', table: 'orders', field: 'total', child: 'lines', childKey: 'orderId', childField: 'amount' },
];

const DIFFS = [
  { id: 'ch_1', kind: 'status-mismatch', internal: 'paid', external: 'refunded' },
  { id: 'ch_2', kind: 'amount-mismatch', deltaCents: 3 },
  { id: 'ch_3', kind: 'amount-mismatch', deltaCents: -4200 },
  { id: 'ch_4', kind: 'missing-external' },
  { id: 'ch_2', kind: 'amount-mismatch', deltaCents: 3 },
  { id: 'ch_5', kind: 'status-mismatch', internal: 'pending', external: 'paid' },
];

const ORDERS_SQL =
  'CREATE TABLE orders (id INTEGER PRIMARY KEY, total_cents INTEGER NOT NULL);' +
  'CREATE TABLE order_lines (id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL, amount_cents INTEGER NOT NULL);';
const REPAIR_SQL =
  'CREATE TABLE orders (id INTEGER PRIMARY KEY, total_cents INTEGER NOT NULL);' +
  'CREATE TABLE repair_log (repair_id TEXT PRIMARY KEY, order_id INTEGER NOT NULL, old_total INTEGER NOT NULL, new_total INTEGER NOT NULL, reason TEXT NOT NULL);';

const PAY_HOPS = [
  { name: 'browser', delivery: 'at-least-once', dedupe: false },
  { name: 'api', delivery: 'at-least-once', dedupe: true },
  { name: 'queue', delivery: 'at-least-once', dedupe: false },
  { name: 'worker', delivery: 'at-least-once', dedupe: true },
];

const OPS = [
  { name: 'place-order', actor: 'user', repeatsAreDistinct: true, naturalKey: null, retryWindowMs: 60000, effect: 'money' },
  { name: 'update-email', actor: 'user', repeatsAreDistinct: false, naturalKey: null, retryWindowMs: 30000, effect: 'state' },
  { name: 'monthly-invoice', actor: 'system', repeatsAreDistinct: false, naturalKey: 'tenant+period', retryWindowMs: 3600000, effect: 'money' },
  { name: 'send-receipt', actor: 'system', repeatsAreDistinct: false, naturalKey: null, retryWindowMs: 7200000, effect: 'message' },
  { name: 'webhook-retry', actor: 'tenant', repeatsAreDistinct: false, naturalKey: null, retryWindowMs: 259200000, effect: 'state' },
];

// ---------- Lesson 1: invariants and repair ----------

const invariants = lesson('invariants-repair', '"How do you know the data is right?" Invariants and repair', `
## Follow-up #4a: "How do you know the data is right?"

"It's in a transaction" is not an answer to this question, because bugs, partial deploys, manual fixes and third parties all corrupt data that every transaction wrote correctly. The answer structure:

1. **State the invariants out loud.** "Every order's total equals the sum of its lines. Every charge at the provider has exactly one payment row. No balance is negative." An invariant you can say is an invariant you can check.
2. **Enforce what the database can enforce** (NOT NULL, UNIQUE, CHECK, foreign keys) and **check the rest continuously**: a job runs the invariant queries and alerts on violations.
3. **Reconcile against external systems** (the payment provider, the email provider) on a schedule. Courses 30 (\`reconcile\` in the payments ledger) and 40 (\`reconcile-charges\`) built the diff itself; here you decide what to do with it.
4. **Repair safely**: classify each difference as auto-fix, human review or alert; cap how much an automated repair may change; make the repair job idempotent and audited.

**Recap.** A transaction does not stop every anomaly: two concurrent transactions can each read a balance, both pass the check and both debit it, unless a row lock, a constraint or a conditional update closes the gap ([isolation anomalies](/lesson/distributed-data/isolation-locking/isolation-anomalies)). A derived store (a search index, a cache, a read model) is repaired by rebuilding it from the source of truth, never by patching it by hand ([derived correctness](/lesson/distributed-data/cdc-derived/derived-correctness)). The first items retrieve both.

At scale you cannot check every row every minute, so sample deterministically: a stable hash picks the same rows each run, and a rotating salt covers everything over time.

### Worked example: an invariant as a query

\`\`\`sql
SELECT o.id, o.total_cents AS total,
       COALESCE(SUM(l.amount_cents), 0) AS lines      -- 1
FROM orders o
LEFT JOIN order_lines l ON l.order_id = o.id           -- 2
GROUP BY o.id
HAVING o.total_cents <> COALESCE(SUM(l.amount_cents), 0)   -- 3
ORDER BY o.id;
\`\`\`

Line 2 is a LEFT JOIN so orders with **no** lines still appear (an inner join would hide exactly the broken ones); line 1 turns their NULL sum into 0. Line 3 keeps only orders that break the rule. The query returns evidence (id, stored total, computed total), which is what an alert or a repair job needs.

### Mid vs senior

| a mid answer says... | a senior answer adds... |
|---|---|
| "We use transactions and constraints." | Names specific invariants and how each is checked continuously. |
| "We reconcile with Stripe nightly." | What happens to each kind of mismatch: auto-fix, review, or page. |
| "A script fixes bad rows." | Repairs that are idempotent, audited, transactional and capped. |
| Checks everything, always. | Samples deterministically at scale and rotates coverage. |

### Common mistakes

- Treating "we use transactions" as proof of correctness.
- An inner join in an invariant query, which hides rows with no children.
- Auto-repairing everything: a buggy reconciliation can mass-edit good data.
- A repair job that is not idempotent, so a retry applies the fix twice.

Invariant checks and repairs below run on **real SQLite**; the payment provider is simulated as plain data.
`, [
  retrieve('distributed-data/isolation-locking/anomaly-to-fix', quiz({
    slug: 'retrieve-negative-balance',
    title: 'Retrieve: two transactions, one balance',
    tier: 'core',
    prompt: 'Wallet withdrawals run `SELECT balance`, check `balance >= amount`, then `UPDATE ... SET balance = balance - amount`, all inside one READ COMMITTED transaction. Two 80-dollar withdrawals from a 100-dollar wallet arrive together and the balance ends at -60. What is the smallest fix?',
    options: [
      'Raise the isolation level to READ UNCOMMITTED, so each transaction sees the other one\'s debit before it commits',
      'Make the debit conditional: `UPDATE ... SET balance = balance - ? WHERE id = ? AND balance >= ?`, checking rows changed',
      'Retry each withdrawal three times with backoff, so the second one sees the first debit when it runs again',
      'Move the balance check into the application server, so one process decides every withdrawal for that wallet',
    ],
    answer: 1,
    hints: ['Both transactions passed the check before either wrote.'],
    explanation: 'This is a lost update on a check-then-act: both reads see 100. A conditional update (or `SELECT ... FOR UPDATE`, or a CHECK constraint on the balance) makes the database refuse the second debit. Dirty reads would not help, retries without the guard repeat the race, and one application process is a single point of failure that still races across deploys.',
    skills: ['concurrency', 'sql-transactions'],
  })),
  retrieve('distributed-data/cdc-derived/derived-is-rebuildable', quiz({
    slug: 'retrieve-rebuild-index',
    title: 'Retrieve: the search index disagrees',
    prompt: 'An invariant check finds 3,000 products whose search-index price differs from the catalog database after a buggy consumer deploy. The consumer is fixed. How do you repair the index?',
    options: [
      'Write a script that edits the 3,000 index documents to the database prices, and leave the rest of the index as it is',
      'Re-index from the database: a snapshot backfill plus the change stream from that position, applied by version',
      'Treat the index as the source of truth for prices from now on, and copy its values back into the database',
      'Delete the 3,000 documents from the index, so searches stop showing wrong prices until the products change again',
    ],
    answer: 1,
    hints: ['Which store is the source of truth?'],
    explanation: 'A derived store is rebuildable from the source of truth, so the safe repair is a rebuild (or a re-index of the affected range) that applies changes by version. Hand edits fix only the rows you found; reversing the direction corrupts the database; deleting documents hides products.',
    skills: ['data-integrity'],
  })),
  quiz({
    slug: 'quiz-transactions-not-enough',
    prompt: 'Interviewer: "How do you know order totals are right?" Why is "every write is in a transaction" not enough?',
    options: [
      'Transactions guarantee atomicity, not correct values: bugs, manual fixes and partial deploys still break invariants',
      'Transactions lock whole tables in most databases, so an invariant check cannot run while customers are placing orders',
      'Transactions make data eventually consistent',
      'Transactions only work inside a single region, so order totals drift as soon as rows are replicated to a second region',
    ],
    answer: 0,
    hints: ['Atomic is not the same as correct.'],
    explanation: 'A transaction guarantees all-or-nothing, not that the values are right. A bug that writes the wrong total does so atomically. That is why you state invariants and check them continuously.',
  }),
  flashcard({
    slug: 'card-repair-buckets',
    front: 'A reconciliation produced differences. What are the three buckets each one can go into?',
    back: '**Auto-fix** (safe, small, the source of truth is clear), **human review** (money or ambiguity), and **alert** (something systematic is wrong, such as charges with no order or too many diffs at once).',
    explanation: 'An automated repair needs a cap, so a broken reconciliation cannot mass-edit good data.',
  }),
  stepsEx({
    slug: 'worked-duplicate-charges',
    title: '"How do you know there are no duplicate charges?"',
    prompt: 'Interviewer: "Your checkout charges cards through a payment provider. How do you know nobody was charged twice?"',
    steps: [
      { text: 'State the invariant: "every provider charge maps to exactly one order, and every paid order has exactly one charge".',
        question: 'What enforces the internal half of that invariant?', options: ['A UNIQUE constraint on the provider charge id in the payments table', 'A nightly job that deletes the newer of any two payment rows for one charge', 'Retrying the charge until it succeeds'], answer: 0 },
      { text: 'A UNIQUE index on `provider_charge_id` makes a duplicate payment row impossible, and the idempotency key on the charge request (course 42) stops the provider from creating two charges for one retry.',
        question: 'What catches a duplicate that never reached our database, such as a charge created after our request timed out?', options: ['Reconciliation: compare the provider\'s charge list with our payments table', 'A database CHECK constraint that rejects any second payment row for the same order', 'The load balancer logs'], answer: 0 },
      { text: 'Every hour, reconcile the provider\'s charges with our payments: a charge with no order ("missing-internal") means money was taken without an order, the worst case.',
        question: 'What should happen when reconciliation finds a missing-internal charge?', options: ['Alert a human and route it to review; never auto-refund blindly', 'Delete the provider charge automatically', 'Refund it automatically right away, because the customer has no order to show for it'], answer: 0 },
      { text: 'Missing-internal diffs page the on-call and go to review; small, clear diffs such as a status the provider already changed can be auto-fixed with an audit row. Senior extension: "I would also chart diffs per hour, because a sudden jump after a deploy is the earliest signal of a new bug."' },
    ],
    hints: ['Prevent internally, detect externally, triage the differences.'],
    explanation: 'The answer combines prevention (unique constraint, idempotency key), detection (reconciliation against the provider) and response (alert on the dangerous class). Each layer catches what the previous one cannot.',
    skills: ['idempotency'],
  }),
  fnEx({
    slug: 'check-invariants',
    title: 'Check invariants stated as data',
    prompt:
      'Export `checkInvariants(state, rules)`. `state` maps table names to arrays of rows (each with an `id`). Each rule has an `id` and a `kind`:\n\n' +
      '- `non-negative`: `{ table, field }`; a row breaks it when `row[field] < 0`.\n' +
      '- `unique`: `{ table, field }`; every row whose value was already seen earlier in the table breaks it.\n' +
      '- `references`: `{ table, field, target }`; a row breaks it when no row in `target` has `id === row[field]`.\n' +
      '- `sum-matches`: `{ table, field, child, childKey, childField }`; a row breaks it when the sum of `childField` over child rows with `childKey === row.id` (0 if none) differs from `row[field]`.\n\n' +
      'Return `[{ rule, row }]` (rule id, row id) in rule order, then row order. A missing table counts as empty.',
    fn: 'checkInvariants',
    cases: [[STATE, RULES], [STATE, RULES.slice(4)], [{ orders: [] }, RULES]].map((args) => ({ args, expect: checkInvariants(...args) })),
    starter: S('checkInvariants(state, rules)'),
    solution: sol([checkInvariants]),
    hints: ['One branch per rule kind.', 'For sum-matches, build a map of sums by parent id first.'],
    explanation: 'Writing invariants as data turns "the data is right" into a list you can run and alert on. The sample state breaks all five rules: a negative total, a charge recorded twice, a line pointing at a missing order, an order with an unknown customer, and two totals that do not match their lines (order 4 has no lines, so its 0 total is fine).',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'find-broken-totals',
    title: 'The invariant as a real query',
    tier: 'core',
    prompt:
      'The tests create `orders(id INTEGER PRIMARY KEY, total_cents INTEGER NOT NULL)` and `order_lines(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL, amount_cents INTEGER NOT NULL)` in real SQLite.\n\n' +
      'Export `findBrokenTotals(db)` returning `[{ id, total, lines }]` for every order whose `total_cents` differs from the sum of its lines (an order with no lines has a sum of 0), ordered by id, as plain objects. Do it in one SQL query.',
    starter: S('findBrokenTotals(db)'),
    solution: code`
      export function findBrokenTotals(db) {
        const rows = db.prepare(
          'SELECT o.id AS id, o.total_cents AS total, COALESCE(SUM(l.amount_cents), 0) AS lines ' +
          'FROM orders o LEFT JOIN order_lines l ON l.order_id = o.id ' +
          'GROUP BY o.id HAVING o.total_cents <> COALESCE(SUM(l.amount_cents), 0) ORDER BY o.id'
        ).all();
        return rows.map((r) => ({ id: r.id, total: r.total, lines: r.lines }));
      }
    `,
    tests: [
      t('finds mismatched and line-less orders', `${withSchema(ORDERS_SQL)} ${has('findBrokenTotals')}
        db.exec('INSERT INTO orders VALUES (1, 1500), (2, 800), (3, 500), (4, 0)');
        db.exec('INSERT INTO order_lines VALUES (10, 1, 1000), (11, 1, 500), (12, 2, 700)');
        assert.deepStrictEqual(plain(mod.findBrokenTotals(db)), [{ id: 2, total: 800, lines: 700 }, { id: 3, total: 500, lines: 0 }]);`),
      t('a clean database returns nothing, then one bad edit shows up', `${withSchema(ORDERS_SQL)} ${has('findBrokenTotals')}
        db.exec('INSERT INTO orders VALUES (7, 300)'); db.exec('INSERT INTO order_lines VALUES (1, 7, 100), (2, 7, 200)');
        assert.deepStrictEqual(plain(mod.findBrokenTotals(db)), []);
        db.exec('UPDATE order_lines SET amount_cents = 250 WHERE id = 2');
        assert.deepStrictEqual(plain(mod.findBrokenTotals(db)), [{ id: 7, total: 300, lines: 350 }]);`),
    ],
    hints: ['LEFT JOIN keeps orders with no lines.', 'Filter groups with HAVING, and turn a NULL sum into 0 with COALESCE.'],
    explanation: 'An invariant that lives as a query can run on a schedule and feed an alert. The LEFT JOIN is the important detail: order 3 has no lines at all, and an inner join would silently skip it, which is precisely the corrupted row you most want to see.',
    skills: ['sql-aggregation', 'sql-joins'],
  }),
  codeEx({
    slug: 'apply-repairs',
    title: 'An idempotent, audited repair job',
    prompt:
      'The tests create `orders(id INTEGER PRIMARY KEY, total_cents INTEGER NOT NULL)` and `repair_log(repair_id TEXT PRIMARY KEY, order_id INTEGER NOT NULL, old_total INTEGER NOT NULL, new_total INTEGER NOT NULL, reason TEXT NOT NULL)` in real SQLite.\n\n' +
      'Export `applyRepairs(db, repairs)` where each repair is `{ repairId, orderId, newTotal, reason }`. In **one transaction**:\n' +
      '- skip a repair whose `repairId` is already in `repair_log` (count it as skipped);\n' +
      '- otherwise read the current total, update the order, and insert a log row with the old and new totals;\n' +
      '- if an order does not exist, roll back everything and throw an Error mentioning the order id.\n\n' +
      'Return `{ applied, skipped }`.',
    starter: S('applyRepairs(db, repairs)'),
    solution: code`
      export function applyRepairs(db, repairs) {
        let applied = 0;
        let skipped = 0;
        db.exec('BEGIN');
        try {
          for (const r of repairs) {
            if (db.prepare('SELECT 1 FROM repair_log WHERE repair_id = ?').get(r.repairId)) { skipped++; continue; }
            const row = db.prepare('SELECT total_cents FROM orders WHERE id = ?').get(r.orderId);
            if (!row) throw new Error('unknown order ' + r.orderId);
            db.prepare('UPDATE orders SET total_cents = ? WHERE id = ?').run(r.newTotal, r.orderId);
            db.prepare('INSERT INTO repair_log VALUES (?, ?, ?, ?, ?)').run(r.repairId, r.orderId, row.total_cents, r.newTotal, r.reason);
            applied++;
          }
          db.exec('COMMIT');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
        return { applied, skipped };
      }
    `,
    tests: [
      t('applies, audits, and is idempotent on rerun', `${withSchema(REPAIR_SQL)} ${has('applyRepairs')}
        db.exec('INSERT INTO orders VALUES (2, 800), (3, 500)');
        const batch = [{ repairId: 'r1', orderId: 2, newTotal: 700, reason: 'sum of lines' }, { repairId: 'r2', orderId: 3, newTotal: 0, reason: 'no lines' }];
        assert.deepStrictEqual(plain(mod.applyRepairs(db, batch)), { applied: 2, skipped: 0 });
        assert.deepStrictEqual(plain(db.prepare('SELECT * FROM orders ORDER BY id').all()), [{ id: 2, total_cents: 700 }, { id: 3, total_cents: 0 }]);
        assert.deepStrictEqual(plain(db.prepare('SELECT repair_id, old_total, new_total FROM repair_log ORDER BY repair_id').all()), [{ repair_id: 'r1', old_total: 800, new_total: 700 }, { repair_id: 'r2', old_total: 500, new_total: 0 }]);
        assert.deepStrictEqual(plain(mod.applyRepairs(db, batch)), { applied: 0, skipped: 2 });
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM repair_log').get().n, 2);`),
      t('a duplicate inside one batch is skipped', `${withSchema(REPAIR_SQL)} ${has('applyRepairs')}
        db.exec('INSERT INTO orders VALUES (5, 100)');
        const r = mod.applyRepairs(db, [{ repairId: 'x', orderId: 5, newTotal: 90, reason: 'a' }, { repairId: 'x', orderId: 5, newTotal: 80, reason: 'b' }]);
        assert.deepStrictEqual(plain(r), { applied: 1, skipped: 1 });
        assert.equal(db.prepare('SELECT total_cents AS t FROM orders WHERE id = 5').get().t, 90);`),
      t('an unknown order rolls the whole batch back', `${withSchema(REPAIR_SQL)} ${has('applyRepairs')}
        db.exec('INSERT INTO orders VALUES (1, 100)');
        assert.throws(() => mod.applyRepairs(db, [{ repairId: 'a', orderId: 1, newTotal: 50, reason: 'x' }, { repairId: 'b', orderId: 99, newTotal: 1, reason: 'y' }]), /99/);
        assert.equal(db.prepare('SELECT total_cents AS t FROM orders WHERE id = 1').get().t, 100);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM repair_log').get().n, 0);
        ${USABLE}`),
    ],
    hints: ['Check the log before touching the order.', 'Wrap the whole loop in BEGIN / COMMIT, with ROLLBACK and rethrow in the catch.'],
    explanation: 'A repair job is itself a write path, so it needs the same care as the feature it fixes: the log row makes it idempotent (a rerun skips finished repairs), records old and new values for audit and undo, and the transaction makes a half-applied batch impossible.',
    skills: ['sql-transactions', 'idempotency'],
    reviewOf: ref(M, 'invariants-repair', 'repair-plan'),
  }),
  fnEx({
    slug: 'sample-for-audit',
    title: 'Deterministic sampling at scale',
    prompt:
      'Export `sampleForAudit(ids, ratePct, salt)`. `fnv1a` (given in the starter) hashes a string to an unsigned 32-bit integer. Keep an id when `fnv1a(salt + \':\' + id) % 100 < ratePct`. Return the kept ids in input order.',
    fn: 'sampleForAudit',
    cases: [
      [['o1', 'o2', 'o3', 'o4', 'o5', 'o6', 'o7', 'o8', 'o9', 'o10'], 30, '2026-10-20'],
      [['o1', 'o2', 'o3', 'o4', 'o5', 'o6', 'o7', 'o8', 'o9', 'o10'], 30, '2026-10-21'],
      [['a', 'b', 'c'], 100, 'x'],
      [['a', 'b', 'c'], 0, 'x'],
      [['o61', 'o90', 'o1'], 30, '2026-10-20'],
    ].map((args) => ({ args, expect: sampleForAudit(...args) })),
    starter: SH([fnv1a], 'sampleForAudit(ids, ratePct, salt)'),
    solution: sol([sampleForAudit], [fnv1a]),
    hints: ['Hash the salt and the id together, then compare the remainder.'],
    explanation: 'A hash picks the same rows every time for the same salt, so a sampled audit is reproducible (you can rerun yesterday\'s check). Changing the salt daily picks a different subset, so coverage rotates across all rows. Random sampling with `Math.random` would be neither reproducible nor testable.',
    skills: ['data-transformation'],
  }),
  outputEx({
    slug: 'output-invariant-report',
    title: 'An invariant report',
    code: code`
      const orders = [{ id: 1, total: 1500 }, { id: 2, total: 800 }, { id: 3, total: 400 }];
      const lines = [{ orderId: 1, amount: 1000 }, { orderId: 1, amount: 500 }, { orderId: 2, amount: 700 }];
      const sums = new Map();
      for (const l of lines) sums.set(l.orderId, (sums.get(l.orderId) ?? 0) + l.amount);
      for (const o of orders) {
        const sum = sums.get(o.id) ?? 0;
        console.log('order ' + o.id + ': ' + (sum === o.total ? 'ok' : 'BROKEN stored=' + o.total + ' lines=' + sum));
      }`,
    hints: ['Order 3 has no lines at all.'],
    explanation: 'Order 1 sums to 1,500 and is fine. Order 2 is off by 100. Order 3 has no lines, so its sum defaults to 0 and it is reported, which is the case an inner join would hide.',
  }),
  parsonsEx({
    slug: 'parsons-sample',
    title: 'A rotating audit sample',
    prompt: 'Arrange the lines into `todaysSample(ids, ratePct, day)`: hash each id with the day as salt and keep those under the rate.',
    lines: [
      'function todaysSample(ids, ratePct, day) {',
      '  const kept = [];',
      '  for (const id of ids) {',
      "    const bucket = fnv1a(day + ':' + id) % 100;",
      '    if (bucket < ratePct) kept.push(id);',
      '  }',
      '  return kept;',
      '}',
    ],
    distractors: ['    const bucket = Math.floor(Math.random() * 100);'],
    hints: ['The sample must be the same if you rerun it today.'],
    explanation: 'The bucket comes from hashing the day and the id, so the same day always selects the same rows and a new day rotates the selection. The distractor uses `Math.random`, which gives a different sample on every run and makes an audit impossible to reproduce.',
  }),
  spotEx({
    slug: 'spot-inner-join',
    title: 'The broken order nobody sees',
    prompt: 'Order 3 has `total_cents = 500` and no lines at all, but `brokenTotals` never reports it. Orders with wrong line sums are reported correctly. Click the lines that must change.',
    code: code`
      function brokenTotals(db) {
        return db.prepare(
          'SELECT o.id, o.total_cents, SUM(l.amount_cents) AS lines ' +
          'FROM orders o JOIN order_lines l ON l.order_id = o.id ' +
          'GROUP BY o.id HAVING o.total_cents <> SUM(l.amount_cents)'
        ).all();
      }`,
    bugLines: [4, 5],
    hints: ['Which orders survive the join?', 'With a LEFT JOIN, what is SUM over no rows, and what is `500 <> NULL`?'],
    explanation: 'Line 4 uses an inner JOIN, so an order with no lines produces no joined rows at all. Switching to a LEFT JOIN is not enough on its own: the sum over no lines is NULL, and `500 <> NULL` is NULL, which HAVING treats as false. Line 5 must compare against `COALESCE(SUM(l.amount_cents), 0)`. Both lines are needed to report order 3.',
    skills: ['debugging', 'sql-joins'],
  }),
  quiz({
    slug: 'quiz-senior-correctness',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "How do you know your payment records match the provider?" Which answer is the strongest senior answer?',
    options: [
      'A unique key on charge id and idempotent requests prevent most drift; an hourly reconciliation sorts diffs into capped auto-fixes, review, and pages for charges with no order, with every repair audited.',
      'We stream every event into a data lake, run a machine-learning anomaly detector across all tables, and maintain a second ledger of every row in a separate database so that any two systems can vote on the truth.',
      'We trust the provider\'s webhooks: when they tell us a charge succeeded we mark the order as paid, and if a webhook fails it is retried by the provider, so our records end up matching theirs anyway.',
      'We run a nightly script that compares our payments table with the provider\'s settlement report and fixes any rows that do not match, then we send a summary email to the team with the number of rows fixed.',
    ],
    answer: 0,
    hints: ['Prevent, detect, triage, and cap the automation.'],
    explanation: 'The first answer layers prevention, detection and a triaged, capped, audited repair. The nightly script is a passing mid answer: it reconciles on a schedule, but it fixes everything automatically with no classification, no cap and no page for money taken without an order. Trusting webhooks ignores lost or ambiguous events. The data lake with voting ledgers is over-engineered for a reconciliation problem.',
  }),
  writtenEx({
    slug: 'written-no-double-charge',
    title: 'Mock answer: prove there are no duplicate charges',
    difficulty: 2,
    tier: 'core',
    prompt:
      '**Interviewer:** "Your subscription service charges 50,000 customers on the first of each month through a payment provider. How do you know nobody was charged twice, and nobody was missed?"\n\n' +
      'Write your answer (8-12 sentences). State the invariants, how each is enforced or checked, and what happens when a check fails.',
    starter: 'Invariants:\n\nPrevention:\n\nDetection:\n\nWhen a check fails:\n',
    solution:
      'There are two invariants: every active subscription has exactly one charge per billing period, and every provider charge maps to exactly one invoice. To prevent duplicates I would give each charge a natural key, tenant plus subscription plus period, stored with a UNIQUE constraint on the invoice table, and send the same key as the idempotency key to the provider, so a retried job cannot create a second charge. The billing job creates the invoice row first, in a transaction, and only then calls the provider, so a crash in between leaves a pending invoice that the retry completes rather than duplicates. To detect misses, after the run a query compares active subscriptions with invoices for the period; any subscription without an invoice is a miss and is retried. To detect duplicates or charges we do not know about, I reconcile the provider\'s charge list for the period against our invoices every hour on billing day. A charge with no invoice is the dangerous case, money taken without a record, so it pages the on-call and goes to human review. Small differences, such as a charge marked failed by us but succeeded at the provider, are corrected automatically with an audit row. I would also chart charges per minute and differences per hour on billing day, because a jump in differences after a deploy is the fastest signal of a new bug.',
    rubric: rubric([
      ['mid-invariants', 'Mid bar: states both invariants explicitly (no duplicates and no misses).'],
      ['mid-natural-key', 'Mid bar: prevents duplicates with a natural key, a UNIQUE constraint and a provider idempotency key.'],
      ['mid-detect-misses', 'Mid bar: has a concrete check for misses (subscriptions without an invoice).'],
      ['mid-reconcile', 'Mid bar: reconciles against the provider\'s records on a schedule.'],
      ['senior-triage', 'Senior bar: distinguishes what is auto-fixed from what pages a human, with the dangerous case named.'],
      ['senior-ordering', 'Senior bar: orders the writes (record first, then call the provider) so crashes leave a recoverable state.'],
    ]),
    hints: ['Two invariants: no duplicates, no misses.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. "Prove it" questions are answered with stated invariants, an enforcement mechanism for each, and a check that would catch the failure.',
    skills: ['idempotency'],
    reviewOf: ref(M, 'invariants-repair', 'written-mass-mismatch'),
  }),
  writtenEx({
    slug: 'written-mass-mismatch',
    title: 'Senior follow-up: 1,200 mismatches overnight',
    prompt:
      '**Interviewer:** "Your nightly reconciliation normally finds 3 or 4 mismatches. Last night it found 1,200, all amount mismatches of a few cents to a few dollars, starting right after an afternoon deploy. Your repair job is configured to auto-fix amount mismatches. What do you do?"\n\n' +
      'Write the answer (10-14 sentences): containment, diagnosis, repair, communication and the design change.',
    starter: 'First 15 minutes:\n\nDiagnosis:\n\nRepair:\n\nCommunication:\n\nDesign change:\n',
    solution:
      'First I stop the automated repair job, because 1,200 diffs after a deploy point to a systematic bug, and an auto-fix could be "repairing" correct provider data toward our wrong data, or the reverse. I would treat it as an incident and check whether the bug is still writing bad amounts: if the deploy changed tax or currency rounding, I roll it back or disable the feature flag so the count stops growing. For diagnosis I compare a sample of mismatched invoices with the deploy diff; a consistent pattern, such as every amount off by a rounding of tax, tells me which side is wrong. Then I decide the source of truth per diff: if customers were charged the correct amount and our records are wrong, the repair is internal only; if customers were overcharged, refunds are needed, which is a business decision with finance and support, not an automated fix. The repair runs as an audited, idempotent batch with old and new values logged, first on a handful of rows that a human checks, then the rest. Customers who were overcharged get a proactive email and refund, which is far better than discovering it on their statement. For the design, the repair job needs a cap: if more than, say, 20 differences appear in one run, auto-fix stops and pages a human, because a burst means a bug rather than drift. I would also add an invariant check that runs minutes after each deploy on a sample of new invoices (amounts recomputed from line items), so a bug like this is caught in an hour instead of overnight. Finally, a regression test pinning the rounding rule, and the incident write-up shared with finance so they trust the numbers again.',
    rubric: rubric([
      ['mid-stop-auto', 'Mid bar: stops the automatic repair before it acts on a systematic problem.'],
      ['mid-stop-bleeding', 'Mid bar: links the burst to the deploy and stops new bad writes (rollback or flag).'],
      ['mid-source-of-truth', 'Mid bar: decides which side is correct before repairing anything.'],
      ['senior-cap', 'Senior bar: changes the design so automated repair is capped and a burst pages a human.'],
      ['senior-customer', 'Senior bar: handles customer impact (refunds, proactive communication) with finance, not just data.'],
      ['senior-earlier-detection', 'Senior bar: adds a post-deploy invariant check so detection takes minutes, not a night.'],
    ]),
    hints: ['Is 1,200 drift, or a bug?', 'Which way would the auto-fix "correct" the data?'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior insight is that automation which repairs data must itself be protected from bugs, with caps, human checkpoints and faster detection.',
    skills: ['senior-signals', 'failure-analysis'],
  }),
  writtenEx({
    slug: 'explain-invariants',
    title: 'Explain it back: stated, checked, repaired',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: the interviewer asks "how do you know the data is right?" Why is "it is all in transactions" not the answer, and what is?',
    solution: 'A transaction makes a write atomic, not correct: bugs, manual fixes, partial deploys and third parties still break data. So I state the invariants, enforce what the database can with constraints, check the rest continuously and reconcile with providers, and repair through a capped, audited, idempotent job.',
    rubric: rubric([
      ['why', 'Gives the why: atomic is not correct; bugs and outside systems still corrupt data.'],
      ['check', 'States invariants, enforces some with constraints and checks the rest on a schedule.'],
      ['repair', 'Repairs through a capped, audited, idempotent job.'],
    ]),
    hints: ['Prevent, detect, repair.'],
    explanation: 'Correctness is a loop, not a property of one write: stated invariants, continuous checks, and repairs that cannot make things worse.',
    skills: ['data-integrity'],
  }),
  fnEx({
    slug: 'repair-plan',
    title: 'Challenge: triage reconciliation differences',
    difficulty: 3,
    prompt:
      'Export `repairPlan(diffs, policy)`. Each diff is `{ id, kind, ... }` from a reconciliation run (courses 30 and 40 build the diff itself). `policy` is `{ autoFixMaxCents, maxAutoFixes, alertOnReviewCount }`. Process diffs in order, **ignoring repeated ids** after the first:\n\n' +
      '- `missing-internal`: review, reason `\'provider has a charge we do not\'`.\n' +
      '- `missing-external`: review, reason `\'we recorded a charge the provider does not have\'`.\n' +
      '- `status-mismatch`: auto-fix, reason `\'take provider status \' + external`.\n' +
      '- `amount-mismatch`: if `|deltaCents| <= autoFixMaxCents`, auto-fix with reason `\'small amount drift\'`; else review with `\'amount differs by <|delta|> cents\'`.\n' +
      '- any other kind: review, `\'unknown diff kind\'`.\n' +
      '- An auto-fix beyond the first `maxAutoFixes` becomes review with reason `\'auto-fix cap reached\'`.\n\n' +
      'Return `{ actions, alert, alertReason }` where `actions` is `[{ id, action, reason }]` (`action` is `\'auto-fix\'` or `\'review\'`). `alertReason` is the first that applies of `\'missing-internal\'` (any such diff), `\'auto-fix cap reached\'`, `\'review backlog\'` (review count >= `alertOnReviewCount`), else `null`; `alert` is whether there is a reason.',
    fn: 'repairPlan',
    cases: [
      [DIFFS, { autoFixMaxCents: 10, maxAutoFixes: 10, alertOnReviewCount: 5 }],
      [DIFFS, { autoFixMaxCents: 10, maxAutoFixes: 1, alertOnReviewCount: 5 }],
      [[...DIFFS, { id: 'ch_9', kind: 'missing-internal' }], { autoFixMaxCents: 5000, maxAutoFixes: 10, alertOnReviewCount: 5 }],
      [DIFFS, { autoFixMaxCents: 10, maxAutoFixes: 10, alertOnReviewCount: 2 }],
      [[{ id: 'z', kind: 'mystery' }], { autoFixMaxCents: 10, maxAutoFixes: 10, alertOnReviewCount: 5 }],
      [[{ id: 'e1', kind: 'amount-mismatch', deltaCents: -3 }, { id: 'e2', kind: 'amount-mismatch', deltaCents: 4 }], { autoFixMaxCents: 3, maxAutoFixes: 10, alertOnReviewCount: 5 }],
    ].map((args) => ({ args, expect: repairPlan(...args) })),
    starter: S('repairPlan(diffs, policy)'),
    solution: sol([repairPlan]),
    hints: [
      'Decide the action and reason per kind first, then apply the cap to auto-fixes.',
      'Track three facts while you go: auto-fixes so far, whether the cap was hit, whether any missing-internal diff appeared.',
      'Compute the alert reason once, after the loop, in priority order.',
    ],
    explanation: 'This is the decision layer on top of a reconciliation. Money taken without a record always goes to a human and raises the alert, and the cap means a buggy run that suddenly produces hundreds of "auto-fixable" diffs stops and asks for help instead of rewriting good data. That cap is the detail interviewers look for when they ask how you would repair data safely.',
    skills: ['failure-analysis'],
  }),
]);

// ---------- Lesson 2: exactly-once under pressure ----------

const exactlyOnce = lesson('exactly-once', '"Is it exactly-once?" Answering under pressure', `
## Follow-up #4b: "Is it exactly-once?"

The interviewer wants to hear that you know delivery and effect are different things. The honest answer structure:

1. **"Delivery is at-least-once; the effect is exactly-once."** Networks and queues redeliver; what you control is whether a repeat changes anything.
2. **Walk the chain** and name every place a duplicate can enter: the client retries, the load balancer retries, the queue redelivers, the consumer crashes after the effect but before the ack, the provider retries its webhook.
3. **Name the dedupe point** for each: an idempotency key at the API, a processed-message table at the consumer, a natural key with a UNIQUE constraint in the database.
4. **Check the window**: dedupe keys must live at least as long as a duplicate can arrive.

**What you already know.** Course 57 (Distributed Data & Workflows, delivery-semantics lesson) owns the mechanics: \`chainSemantics\` derives the semantics of a chain from its hops, and \`dedupeHorizonOk\` checks the dedupe window against redelivery. Courses 29, 40 and 42 built idempotent consumers and keys. This lesson is about **answering the question out loud** and choosing the key, so its single drill *uses* simplified copies of 57's helpers.

**Recap.** End to end, exactly-once effects are at-least-once delivery plus idempotent processing at every hop, and the order of "record" and "send" decides which failure you keep: record-then-send can lose an effect, send-then-record can repeat it ([end-to-end semantics](/lesson/distributed-data/delivery-sagas/end-to-end-semantics)). The first item retrieves it as a trace.

### Worked example: the chain verdict

\`\`\`js
function chainSemantics(hops) {        // simplified copy of course 57's helper
  let lastRetry = -1, lastDedupe = -1;
  for (let i = 0; i < hops.length; i++) {
    if (hops[i].delivery === 'at-most-once') return 'at-most-once';  // 1
    if (hops[i].delivery === 'at-least-once') lastRetry = i;          // 2
    if (hops[i].dedupe) lastDedupe = i;                               // 3
  }
  return lastDedupe >= lastRetry ? 'effectively-once' : 'at-least-once'; // 4
}
\`\`\`

Line 1: one hop that may drop work makes the whole chain lossy. Lines 2 and 3 remember the last hop that can duplicate and the last hop that removes duplicates. Line 4: the chain is effectively-once only if a dedupe step sits at or after the last duplicating hop. A dedupe at the API does nothing about a queue that redelivers behind it.

### Mid vs senior

| a mid answer says... | a senior answer adds... |
|---|---|
| "The API takes an idempotency key, so payments are exactly-once." | Delivery is at-least-once at every hop; the *effect* is made exactly-once by dedupe at each one. |
| "The worker dedupes by order id." | Which hops that covers, and what covers the hops after it (the receipt, the webhook). |
| "Dedupe keys expire after a day." | The key's scope, and that the TTL outlasts the longest redelivery. |
| Talks about the happy path. | Walks the crash between the effect and the acknowledgment. |

### Common mistakes

- Claiming exactly-once delivery from a broker setting, without covering side effects outside it.
- A dedupe key that includes a timestamp or a random value, so retries never match.
- A dedupe window shorter than the longest redelivery delay.
- Hashing the payload for operations a user may legitimately repeat (two identical orders).
`, [
  retrieve('distributed-data/delivery-sagas/exactly-once-is-dedupe', await traceStateEx({
    slug: 'trace-record-or-send-first',
    title: 'Record first or send first?',
    tier: 'core',
    prompt: 'A worker sends a welcome email and records `done` so a redelivered message is skipped. The first attempt crashes between its two steps; the queue redelivers once. Trace both orders.',
    code: code`
      function deliver(order, state) {
        if (state.done) return 'skipped';
        if (order === 'record-first') state.done = true; else state.sent += 1;
        if (state.crashNext) { state.crashNext = false; return 'crashed'; }
        if (order === 'record-first') state.sent += 1; else state.done = true;
        return 'ok';
      }
      for (const order of ['record-first', 'send-first']) {
        const state = { sent: 0, done: false, crashNext: true };
        const first = deliver(order, state);
        const retry = deliver(order, state);
        console.log(order, first, retry, state.sent);
      }`,
    probes: { 12: ['order', 'retry', 'state.sent'] },
    ask: [{ line: 12, visit: 1 }, { line: 12, visit: 2 }],
    explanation: 'Record-first marks the email done, crashes before sending, and the redelivery is skipped: **zero** emails (at-most-once, the email is lost). Send-first sends, crashes before recording, and the redelivery sends again: **two** emails (at-least-once, a duplicate). Neither order is exactly-once on its own; you choose which failure to keep (a duplicate welcome email is usually acceptable, a lost password reset is not) or make the send itself idempotent with a provider key.',
    skills: ['delivery-semantics'],
  })),
  quiz({
    slug: 'quiz-exactly-once-claim',
    prompt: 'Interviewer: "Is your order pipeline exactly-once?" Which opening is the most accurate?',
    options: [
      '"Delivery is at-least-once; I make the effect exactly-once by deduplicating at each point a repeat can enter."',
      '"Yes: we turned on the broker\'s exactly-once setting, so every message is delivered and processed only once."',
      '"No, distributed systems cannot do anything exactly once, so duplicates are unavoidable and every consumer must live with them."',
      '"Yes, because every request is wrapped in a database transaction."',
    ],
    answer: 0,
    hints: ['Separate delivery from effect.'],
    explanation: 'Redelivery is unavoidable once anything retries, so delivery is at-least-once. The effect can still happen exactly once if every duplicate is detected before it changes anything. Broker-level guarantees stop at the broker; the email you send or the card you charge is outside them.',
  }),
  flashcard({
    slug: 'card-duplicate-entry-points',
    front: 'Name five places a duplicate can enter a typical web-to-queue-to-worker chain.',
    back: 'The **client** retries, a **load balancer or proxy** retries, the **queue** redelivers after a timeout, the **consumer** crashes after the effect but before the ack, and a **provider** retries its webhook.',
    explanation: 'Each entry point needs a dedupe point at or after it.',
  }),
  stepsEx({
    slug: 'worked-walk-the-chain',
    title: 'Walking the chain for duplicates',
    prompt: 'Interviewer: "A user taps Pay. The API enqueues a charge job; a worker charges the card and sends a receipt email. Where can duplicates come from?"',
    steps: [
      { text: 'Start at the client: a flaky mobile connection times out and the app retries the POST.',
        question: 'What dedupes the client retry?', options: ['An Idempotency-Key header the app generates once per tap, stored by the API', 'A UNIQUE index on the user\'s email address in the orders table, so a repeat order fails', 'Nothing is needed'], answer: 0 },
      { text: 'The API stores the key with the response, so the retry gets the same answer and enqueues nothing new. Next hop: the queue redelivers a job if the worker does not acknowledge within its visibility timeout.',
        question: 'The worker charged the card, then crashed before acknowledging. What happens on redelivery without protection?', options: ['A second worker charges the card again', 'The queue drops the job', 'The provider refuses automatically'], answer: 0 },
      { text: 'The worker must dedupe by job: pass the order id as the provider\'s idempotency key and record "charged" in a processed table in the same transaction as the order update. Redelivery then becomes a no-op.',
        question: 'The receipt email is sent after the charge. Is it covered?', options: ['Only if the email step also records its own key or runs from an outbox', 'Yes: the charge key covers every later step in the same job, including the receipt', 'Emails cannot be duplicated'], answer: 0 },
      { text: 'Each side effect needs its own dedupe: the email sender records `receipt:<orderId>` after a successful send (a crash between the send and the record can resend one receipt, which is acceptable; recording first would risk losing it), or the email goes through an outbox row created with the order. Answer out loud: "Delivery is at-least-once at three hops; the client key, the provider key and the receipt key make each effect happen once."' },
    ],
    hints: ['One dedupe point per place a repeat can enter.'],
    explanation: 'The walk names every entry point and the specific key that covers it. The common gap is the step after the first dedupe point, here the receipt email, which the payment key does not protect.',
    skills: ['delivery-semantics', 'idempotency'],
  }),
  stepsEx({
    slug: 'worked-under-pressure',
    title: 'Holding your ground when challenged',
    prompt: 'You said the pipeline is effectively-once. Interviewer: "What if the dedupe table is cleaned up after 1 hour and the queue redelivers a job 3 hours later?"',
    steps: [
      { text: 'Do not wave it away. Restate the claim precisely: effectively-once holds only while a duplicate can still be detected.',
        question: 'With a 1-hour dedupe window and 3-hour redelivery, what is the honest verdict?', options: ['At-least-once: a late redelivery after cleanup would apply again', 'Still effectively-once', 'At-most-once'], answer: 0 },
      { text: 'The window is shorter than the longest redelivery, so a late duplicate is not recognized. That is exactly what 57\'s `dedupeHorizonOk(retentionMs, maxRedeliveryMs)` checks.',
        question: 'What is the cheapest fix?', options: ['Keep dedupe keys at least as long as the maximum redelivery delay, or cap redelivery age', 'Turn off queue retries everywhere, so each job is delivered once and no duplicate can happen', 'Add a second queue'], answer: 0 },
      { text: 'Either retain keys for at least 3 hours (plus margin), or have the queue dead-letter messages older than the window. For money, prefer a natural key with a permanent UNIQUE constraint: a charge per order id never needs a TTL.',
        question: 'How should you close the answer?', options: ['Restate the corrected guarantee and the condition it depends on', 'Apologize and change the whole design', 'Say the interviewer\'s case is unrealistic, because queues rarely redeliver hours later'], answer: 0 },
      { text: 'Close: "So it is effectively-once as long as redelivery is capped below the dedupe window; for charges I use the order id as a permanent unique key, so that one has no window at all." Calm, precise, and stronger than before the challenge.' },
    ],
    hints: ['A guarantee has conditions; say them.'],
    explanation: 'Pressure questions test whether you know the conditions behind a guarantee. Admitting the gap, naming the check, fixing it and restating the precise claim is the strongest possible response.',
    skills: ['delivery-semantics'],
  }),
  fnEx({
    slug: 'exactly-once-audit',
    title: 'Audit an exactly-once claim with 57\'s helpers',
    tier: 'core',
    prompt:
      'The starter gives simplified copies of course 57\'s helpers: `chainSemantics(hops)` returns `\'at-most-once\'`, `\'at-least-once\'` or `\'effectively-once\'` for hops `{ name, delivery, dedupe }`, and `dedupeHorizonOk(retentionMs, maxRedeliveryMs)`. Use them; do not change them.\n\n' +
      'Export `exactlyOnceAudit(design)` where `design` is `{ hops, dedupeRetentionMs, maxRedeliveryMs }`. Return `{ claim, fix }`:\n\n' +
      '- chain `at-most-once`: `claim: \'at-most-once\'`, `fix: \'make <first at-most-once hop name> retry and dedupe downstream\'`;\n' +
      '- chain `at-least-once`: `fix: \'dedupe at or after <name of the last at-least-once hop>\'`;\n' +
      '- chain `effectively-once` but the horizon check fails: `claim: \'at-least-once\'`, `fix: \'keep dedupe keys for at least <maxRedeliveryMs> ms\'`;\n' +
      '- otherwise `{ claim: \'effectively-once\', fix: null }`.',
    fn: 'exactlyOnceAudit',
    cases: [
      [{ hops: PAY_HOPS, dedupeRetentionMs: 86400000, maxRedeliveryMs: 3600000 }],
      [{ hops: PAY_HOPS, dedupeRetentionMs: 3600000, maxRedeliveryMs: 10800000 }],
      [{ hops: [...PAY_HOPS, { name: 'emailer', delivery: 'at-least-once', dedupe: false }], dedupeRetentionMs: 86400000, maxRedeliveryMs: 3600000 }],
      [{ hops: [{ name: 'browser', delivery: 'at-least-once', dedupe: false }, { name: 'fire-and-forget-log', delivery: 'at-most-once', dedupe: false }], dedupeRetentionMs: 1, maxRedeliveryMs: 1 }],
      [{ hops: PAY_HOPS, dedupeRetentionMs: 3600000, maxRedeliveryMs: 3600000 }],
    ].map((args) => ({ args, expect: exactlyOnceAudit(...args) })),
    starter: SH([chainSemantics, dedupeHorizonOk], 'exactlyOnceAudit(design)'),
    solution: sol([exactlyOnceAudit], [chainSemantics, dedupeHorizonOk]),
    hints: ['Call `chainSemantics` first; only an effectively-once chain needs the horizon check.', 'Find the last at-least-once hop with a loop that keeps overwriting an index.'],
    explanation: 'The audit turns the spoken answer into a checklist: is any hop lossy, is every duplicating hop covered by a later dedupe, and does the dedupe window outlast redelivery? Adding an emailer that retries without its own dedupe after the worker downgrades the whole chain, which is the receipt-email gap from the worked example.',
    skills: ['delivery-semantics'],
    reviewOf: ref(M, 'exactly-once', 'choose-key-scope'),
  }),
  matchEx({
    slug: 'match-entry-dedupe',
    title: 'Duplicate source to dedupe point',
    prompt: 'Match each source of duplicates with the mechanism that neutralizes it.',
    pairs: [
      ['Mobile app retries a POST after a timeout', 'Idempotency-Key stored by the API'],
      ['Queue redelivers after the worker crashed', 'Processed-message table in the same transaction'],
      ['Provider resends a webhook', 'Unique event id recorded before handling'],
      ['Monthly billing job reruns for a period', 'Natural key with a UNIQUE constraint'],
      ['Retry of a call to the payment provider', 'Provider idempotency key derived from the order'],
    ],
    hints: ['Who repeats, and where can you recognize the repeat?'],
    explanation: 'Each entry point has a natural place to recognize a repeat: the API for client retries, the consumer for redelivery, the event id for webhooks, the business key for scheduled jobs, and the provider\'s own idempotency support for outbound calls.',
    skills: ['idempotency'],
  }),
  fillEx({
    slug: 'fill-effect-sentence',
    title: 'The precise sentence',
    mode: 'text',
    prompt: 'Fill in the sentence you would say to the interviewer.',
    template: '"Delivery is at-___-once; the ___ is exactly-once, because every hop that can repeat is followed by a ___ step, and the keys live longer than the longest ___."',
    blanks: [['least'], ['effect', 'side effect', 'side-effect'], ['dedupe', 'deduplication', 'de-dupe', 'dedup', 'deduplicate'], ['redelivery', 'redelivery delay', 'retry window']],
    hints: ['Delivery versus effect, then where and how long.'],
    explanation: 'The sentence separates delivery from effect, says where duplicates are removed, and states the time condition that the guarantee depends on.',
    skills: ['delivery-semantics'],
  }),
  spotEx({
    slug: 'spot-key-with-timestamp',
    title: 'Retries that never match',
    prompt: 'Users are charged twice when the mobile app retries a payment after a timeout, even though the API "dedupes by key". Each retry sends the same body and a fresh `receivedAt`. Click the buggy line.',
    code: code`
      function dedupeKey(req) {
        const user = req.user.id;
        const order = req.body.orderId;
        const received = req.receivedAt;
        return user + ':' + order + ':' + received;
      }`,
    bugLines: [5],
    hints: ['What differs between the first attempt and its retry?'],
    explanation: 'Line 5 puts the arrival time into the key, so every retry gets a different key and is treated as a new payment. The key must be stable across retries of the same intent: the client-generated idempotency key, or here `user + order`. Line 4 is harmless on its own; the bug is using it in the key.',
    skills: ['debugging', 'idempotency'],
  }),
  quiz({
    slug: 'quiz-senior-exactly-once',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "Is sending the welcome email exactly-once?" Which answer is the strongest senior answer?',
    options: [
      'Delivery is at-least-once. The signup writes an outbox row in its transaction, and the sender records email:<userId> after a successful send, so a redelivery is skipped. A crash between sending and recording can still duplicate one email, which we accept.',
      'We would run a two-phase commit across the database, the queue and the email provider, with a dedicated coordinator service and a recovery log, so the email and the signup always commit together or not at all, with no duplicates and no lost emails possible.',
      'Yes. The queue we use has an exactly-once delivery setting with transactional consumers, and we turned it on, so each message is delivered to the email worker one time and the worker sends exactly one email for every signup event it receives.',
      'Mostly. The email worker checks a sent table before sending, so a redelivered message is skipped, and the queue retries failures. I have not worked out what happens when the worker crashes in the middle of a send, so I would test that case before launch.',
    ],
    answer: 0,
    hints: ['Look for the outbox, a dedupe key, and an honest residual risk.'],
    explanation: 'The first answer names the mechanisms and the one window that remains (a crash between sending and recording), and accepts it explicitly for a low-stakes email. The broker-setting answer ignores the side effect outside the broker. The "mostly" answer is a passing mid answer: it has the dedupe check, but no outbox and no honest statement of the crash window. Two-phase commit with an email provider is over-engineered and not actually possible with most providers.',
  }),
  writtenEx({
    slug: 'written-exactly-once',
    title: 'Mock answer: "Is your checkout exactly-once?"',
    difficulty: 2,
    prompt:
      '**Interviewer:** "Your checkout goes browser -> API -> orders table -> outbox -> queue -> payment worker -> provider, then a webhook comes back. Is it exactly-once?"\n\n' +
      'Write your answer (8-12 sentences). Walk the chain, name each dedupe point and its key, and state the conditions.',
    starter: 'Claim:\n\nHop by hop:\n\nKeys and windows:\n\nWhat remains:\n',
    solution:
      'Delivery is at-least-once at several hops, and I make each effect happen once by deduplicating where repeats enter. The browser may retry the POST, so the app generates an Idempotency-Key per checkout attempt and the API stores it with the response for 24 hours; a retry returns the stored response. The order row and the outbox row are written in one transaction, so there is no dual-write gap. The relay may publish an outbox row twice if it crashes after publishing but before marking it sent, and the queue redelivers jobs whose worker times out, so the payment worker keeps a processed-jobs table keyed by order id and updates it in the same transaction as the order status. The charge itself uses the order id as the provider\'s idempotency key, so even a duplicate job that slips through cannot create a second charge. The provider\'s webhook can arrive more than once, so I record each webhook event id with a UNIQUE constraint before handling it. The conditions: dedupe keys must be retained longer than any redelivery, so I cap queue redelivery at a few hours and keep keys for at least a day, and for the charge I rely on the order id, which is permanent. What remains is the receipt email, where a crash between sending and recording can send a duplicate, and I accept that for an email.',
    rubric: rubric([
      ['mid-claim', 'Mid bar: opens with delivery at-least-once versus effect exactly-once.'],
      ['mid-each-hop', 'Mid bar: names a dedupe point for the client retry, the queue redelivery and the webhook.'],
      ['mid-keys', 'Mid bar: says what each key is (idempotency key, order id, event id).'],
      ['senior-window', 'Senior bar: states the time condition (key retention longer than redelivery) and how it is enforced.'],
      ['senior-residual', 'Senior bar: names the remaining window honestly and why it is acceptable.'],
    ]),
    hints: ['Delivery versus effect, then hop by hop.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Precision about where duplicates are removed, and for how long, is what makes "exactly-once" credible.',
    skills: ['delivery-semantics', 'idempotency'],
    reviewOf: ref(M, 'exactly-once', 'written-charged-twice'),
  }),
  writtenEx({
    slug: 'written-charged-twice',
    title: 'Senior follow-up: "A customer was charged twice"',
    prompt:
      '**Interviewer:** "Despite all that, a customer was charged twice yesterday. Support has the two charge ids. Walk me through how you find out how it happened, and convince me it cannot happen again."\n\n' +
      'Write the answer (10-14 sentences): investigation, the likely gaps, the fix, and the evidence that the fix works.',
    starter: 'Immediate action:\n\nInvestigation:\n\nLikely gaps:\n\nFix:\n\nEvidence it works:\n',
    solution:
      'First, refund the duplicate and tell the customer, then investigate. I would pull both charges from the provider and compare their idempotency keys: if the keys differ, two separate requests reached the provider as different intents; if they match, the provider deduplicated nothing, which would be a provider issue and unlikely. Then I trace both requests through our logs by order id: did they come from one API request or two, from one job or two, from the same worker? The likely gaps are a key that is not stable (for example built from the job id, which changes when a job is re-enqueued manually or by the outbox relay publishing twice), an admin "retry payment" button that creates a fresh job without the original key, or a second code path such as a subscription renewal that charges without the order-scoped key. Suppose the logs show the relay published the outbox row twice and the worker used the message id as the provider key: that is the bug, because the message id differs per publish. The fix is to derive the provider key from the business intent, the order id plus the attempt purpose, never from transport ids, and to add a UNIQUE constraint on (order_id, purpose) in the payments table so a second charge record cannot even be written. To convince you, I would add a test that publishes the same outbox row twice and asserts one charge, add an invariant check that counts charges per order from the provider\'s list every hour and alerts on any count above one, and search the last 90 days of provider data for other duplicates, because one reported case usually means more unreported ones. Finally, I would list every code path that can create a charge and make all of them go through one charging function that owns the key, so a new feature cannot bypass it.',
    rubric: rubric([
      ['mid-customer-first', 'Mid bar: refunds and informs the customer before investigating.'],
      ['mid-trace', 'Mid bar: compares the two charges\' keys and traces both requests through logs.'],
      ['mid-gap', 'Mid bar: names a concrete gap (unstable key, second code path, manual retry).'],
      ['senior-business-key', 'Senior bar: fixes it by deriving keys from business intent and adding a constraint, not just patching one path.'],
      ['senior-evidence', 'Senior bar: provides evidence (a regression test, an alerting invariant, a search for other cases).'],
      ['senior-single-path', 'Senior bar: consolidates every charge path behind one function that owns the key.'],
    ]),
    hints: ['Two charge ids: what do their idempotency keys tell you?', 'One reported duplicate usually means more.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. "Convince me it cannot happen again" is answered with structural fixes and evidence, not with "we fixed the bug".',
    skills: ['senior-signals', 'idempotency'],
  }),
  retrieve('distributed-data/replication-failover/quorum-overlap', quiz({
    slug: 'retrieve-dedupe-on-quorum',
    title: 'Retrieve: a dedupe table on a quorum store',
    prompt: 'The processed-messages table lives in a leaderless store with N = 3. The team writes with W = 1 and reads with R = 1 for speed. A redelivered job checks the table, finds no key, and charges again. What does the dedupe check need?',
    options: [
      'R + W > N, so the read overlaps the write, and a conditional insert, because overlap alone does not order two concurrent checks',
      'A longer TTL on the dedupe keys, because the key must have expired before the redelivery read the table',
      'W = 3 on every write, which makes the store linearizable, so two concurrent checks can never both miss',
      'Nothing in the store: the queue should simply be configured never to redeliver a job that a worker took',
    ],
    answer: 0,
    hints: ['Did the read even reach the replica that took the write?'],
    explanation: 'With W = 1 and R = 1 the check can read a replica that never saw the key. R + W > N makes read and write sets overlap, but it is not linearizability: two concurrent first attempts can both miss, so the dedupe insert must be conditional (insert-if-absent with a unique key). A TTL is not the problem here, and W = 3 alone still allows concurrent misses.',
    skills: ['consistency', 'idempotency'],
  })),
  writtenEx({
    slug: 'explain-delivery-vs-effect',
    title: 'Explain it back: delivery versus effect',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: the interviewer asks "is it exactly-once?" What do you claim, and what condition does the claim depend on?',
    solution: 'Delivery is at-least-once, because anything that retries can repeat, but the effect happens once because every hop that can repeat is followed by a dedupe point: an idempotency key, a processed table or a unique constraint. The claim holds only while the dedupe keys outlive the longest redelivery.',
    rubric: rubric([
      ['why', 'Gives the why: retries and redelivery make delivery at-least-once.'],
      ['dedupe', 'Names a dedupe point after each hop that can repeat.'],
      ['window', 'States the condition: keys outlive the longest redelivery.'],
    ]),
    hints: ['Delivery, effect, window.'],
    explanation: 'A precise claim with its condition is stronger than "yes" or "no", and it survives the interviewer\'s next question.',
    skills: ['delivery-semantics'],
  }),
  fnEx({
    slug: 'choose-key-scope',
    title: 'Challenge: choose the idempotency key for each operation',
    difficulty: 3,
    prompt:
      'Export `chooseKeyScope(operations, options)`. Each operation is `{ name, actor, repeatsAreDistinct, naturalKey, retryWindowMs, effect }` (`actor` is `\'user\'`, `\'tenant\'` or `\'system\'`; `effect` is `\'money\'`, `\'message\'` or `\'state\'`). `options` is `{ maxTtlMs }`. For each operation in order:\n\n' +
      '- With a `naturalKey`: `key = \'natural:\' + naturalKey`, `scope = \'global\'`, `ttlMs = null` (a permanent UNIQUE constraint). If an earlier operation used the same natural key, warn `\'natural key <k> shared by <earlier name> and <name>\'`.\n' +
      '- Otherwise: `key` is `\'job:\' + name` for the system actor, else `\'client-key\'` if `repeatsAreDistinct` (the client must send a key per intent), else `\'payload-hash\'`. `scope` is the actor. `ttlMs = min(maxTtlMs, max(2 * retryWindowMs, 86400000 if effect is money else 0))`. If `retryWindowMs > ttlMs`, warn `\'<name>: retries outlive the dedupe window\'`.\n\n' +
      'Return `{ keys, warnings }`: `keys` is `[{ name, key, scope, ttlMs }]` sorted by name; warnings stay in input order.',
    fn: 'chooseKeyScope',
    cases: [
      [OPS, { maxTtlMs: 172800000 }],
      [OPS, { maxTtlMs: 3600000 }],
      [[...OPS, { name: 'invoice-rerun', actor: 'system', repeatsAreDistinct: false, naturalKey: 'tenant+period', retryWindowMs: 1000, effect: 'money' }], { maxTtlMs: 172800000 }],
      [[{ name: 'sync-contacts', actor: 'tenant', repeatsAreDistinct: false, naturalKey: null, retryWindowMs: 3600000, effect: 'state' }], { maxTtlMs: 3600000 }],
    ].map((args) => ({ args, expect: chooseKeyScope(...args) })),
    starter: S('chooseKeyScope(operations, options)'),
    solution: sol([chooseKeyScope]),
    hints: [
      'Handle the natural-key branch first; it has no TTL and its own warning.',
      'Remember the first operation that claimed each natural key in a Map.',
      'Sort the keys at the end; collect warnings in the loop.',
    ],
    explanation: 'Choosing a key is choosing what "the same request" means. A user who may legitimately order the same thing twice needs a client-generated key per intent, because a payload hash would block the second real order. A setting change can use a payload hash. Scheduled money movements are best keyed by a natural business key with a permanent constraint, and a dedupe window shorter than the retry window (the 3-day webhook retry window under a 2-day store limit) is a duplicate waiting to happen.',
    skills: ['idempotency', 'delivery-semantics'],
  }),
]);

export default module_(M, 'Correctness: Is the Data Right?', [invariants, exactlyOnce]);
