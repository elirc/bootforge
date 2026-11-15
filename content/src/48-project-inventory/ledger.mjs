import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, stepsEx, code } from '../_lib.mjs';
import { t, ref, S, has, P, INV, USABLE } from './_inv.mjs';

const M = 'ledger';

const MOVEMENTS_DOC = [
  '```sql',
  'CREATE TABLE stock_movements(',
  '  id              INTEGER PRIMARY KEY,',
  '  product_id      INTEGER NOT NULL REFERENCES products(id),',
  "  kind            TEXT NOT NULL CHECK(kind IN ('receive','ship','adjust','return')),",
  '  qty             INTEGER NOT NULL CHECK(qty <> 0),  -- signed: + in, - out',
  '  unit_cost_cents INTEGER,                            -- receipts only',
  '  reason          TEXT,                               -- adjustments',
  '  ref             TEXT,                               -- PO number, order ref...',
  '  at              INTEGER NOT NULL                    -- ms from the injected clock',
  ');',
  'CREATE INDEX movements_product_at ON stock_movements(product_id, at);',
  '```',
].join('\n');

const LEVELS_DOC = [
  '```sql',
  'CREATE TABLE stock_levels(',
  '  product_id INTEGER PRIMARY KEY REFERENCES products(id),',
  '  on_hand    INTEGER NOT NULL DEFAULT 0 CHECK(on_hand >= 0),',
  '  reserved   INTEGER NOT NULL DEFAULT 0,',
  '  CHECK(reserved >= 0 AND reserved <= on_hand)',
  ');',
  '```',
].join('\n');

// ---------- Lesson 1: movements ----------

const movements = lesson('movements', 'The Movement Ledger', `
## Stock is a sum, not a number you overwrite

The tempting design is a \`quantity\` column on \`products\` that you bump up and down. It works until someone asks "why do we have 37 widgets when the shelf has 35?" A bare number has no history, so nobody can answer.

This project records stock as a **ledger**: every change is an immutable row in \`stock_movements\`, and the quantity on hand is the **sum** of a product's movements.

${MOVEMENTS_DOC}

Four movement kinds cover the business:

| kind | meaning | sign of \`qty\` |
|---|---|---|
| \`receive\` | goods arrive from a supplier (records the unit cost) | + |
| \`ship\` | goods leave for a customer | - |
| \`return\` | a customer sends goods back | + |
| \`adjust\` | a correction: breakage, theft, a recount (needs a reason) | + or - |

Storing \`qty\` **signed** is the key decision. On-hand is then a single \`SUM(qty)\`, with no \`CASE kind WHEN ...\` in every query.

### Worked example: on hand from the ledger

\`\`\`js
function onHand(db, productId) {
  const row = db.prepare(
    'SELECT COALESCE(SUM(qty), 0) AS n FROM stock_movements WHERE product_id = ?'
  ).get(productId);
  return row.n;
}
\`\`\`

\`SUM\` over zero rows is \`NULL\`, not 0, so \`COALESCE(..., 0)\` turns "no movements yet" into 0. The \`(product_id, at)\` index makes this query read only the rows for one product.

### Rules for writing to the ledger

- **Append only.** A mistake is fixed with a new \`adjust\` movement, never by editing an old row. The history stays truthful.
- **Never below zero.** Before inserting an outgoing movement, check that on-hand stays at or above 0, inside the same transaction as the insert.
- **Time comes from an injected clock** (\`now\`), so tests are deterministic and "stock as of Tuesday" is a simple \`WHERE at <= ?\`.

### Common mistakes

- Storing positive quantities and a kind, then forgetting to negate shipments in one report.
- \`SUM(qty)\` without \`COALESCE\`, so a new product shows \`null\` on hand.
- Putting the time filter in \`WHERE\` after a \`LEFT JOIN\`, which drops products with no movements.
- Updating or deleting ledger rows to "fix" a count.
`, [
  quiz({
    slug: 'quiz-why-ledger',
    prompt: 'Compared with a single `quantity` column, what is the main benefit of computing stock from a movements ledger?',
    options: [
      'Every change has a who/what/when trail, and on-hand at any past moment can be recomputed',
      'Reading the current quantity gets faster, because the database keeps the history sorted by time',
      'It removes the need for transactions, since each movement is a single independent insert',
      'It uses less storage than one balance column, because each row holds only a small delta',
    ],
    answer: 0,
    hints: ['Think about the question "why do we have 37 when the shelf has 35?"'],
    explanation: 'A ledger keeps the reasons behind the number. Reads get slower as history grows, which is why the next lesson adds a cached balance, but the ledger stays the source of truth.',
  }),
  outputEx({
    slug: 'output-fold-ledger',
    prompt: 'The ledger stores signed quantities. Predict the output.',
    code: code`
      const moves = [
        { productId: 1, kind: 'receive', qty: 50 },
        { productId: 2, kind: 'receive', qty: 10 },
        { productId: 1, kind: 'ship', qty: -12 },
        { productId: 1, kind: 'adjust', qty: -3 },
        { productId: 2, kind: 'return', qty: 1 },
      ];
      const onHand = {};
      for (const m of moves) onHand[m.productId] = (onHand[m.productId] ?? 0) + m.qty;
      console.log(onHand);
      console.log(moves.filter((m) => m.qty < 0).length);
    `,
    hints: ['Signed quantities can simply be added.'],
    explanation: 'Product 1: 50 - 12 - 3 = 35. Product 2: 10 + 1 = 11. Two movements are outgoing. Because the sign lives in `qty`, a plain sum works for every kind.',
    skills: ['data-transformation'],
  }),
  stepsEx({
    slug: 'worked-signed-qty',
    title: 'Designing the movement row',
    prompt: 'Goal: one table that records receipts, shipments, returns and corrections so that on-hand is easy to compute.',
    steps: [
      { text: 'Option A stores `qty` always positive plus `kind`. On-hand then needs `SUM(CASE WHEN kind IN (\'ship\') THEN -qty ELSE qty END)`.',
        question: 'What goes wrong when a new outgoing kind (say `scrap`) is added later?', options: ['Every query with that CASE must be found and updated', 'Nothing, SQLite infers the sign', 'The CHECK constraint negates it automatically'], answer: 0 },
      { text: 'Every report repeats the sign logic, and one forgotten query gives wrong numbers. Option B stores the sign in `qty`: receive +50, ship -12, adjust -3.',
        question: 'With signed quantities, what should `CHECK` forbid on `qty`?', options: ['Negative values', 'Zero', 'Values above 1000'], answer: 1 },
      { text: 'A zero movement changes nothing and only adds noise, so `CHECK(qty <> 0)`. Adjustments can be either sign, but they must explain themselves.',
        question: 'Which extra column does an `adjust` movement need that a `ship` does not?', options: ['`reason`', '`unit_cost_cents`', '`ref`'], answer: 0 },
      { text: 'Final rules: signed `qty` (never 0), `unit_cost_cents` on receipts (for valuation later), `reason` on adjustments, optional `ref` linking to a purchase order or customer order, and `at` from the injected clock. On-hand is `COALESCE(SUM(qty), 0)`.' },
    ],
    hints: ['Where should the sign logic live: once at write time, or in every query?'],
    explanation: 'Putting the sign into the data at write time means validation happens once (in `toMovement`) and every read is a plain sum. The extra columns carry exactly what later features need: costs for valuation, reasons for audits, refs for idempotency.',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'create-movements-table',
    title: 'Create the ledger table',
    prompt: 'Export `createMovementsTable(db)`. `products` exists. Create `stock_movements` as shown in the lesson: `id`, `product_id` (required, references `products(id)`), `kind` (required, one of receive/ship/adjust/return), `qty` (required integer, not 0), nullable `unit_cost_cents`, `reason`, `ref`, required integer `at`. Also create the index `movements_product_at` on `(product_id, at)`.',
    starter: S('createMovementsTable(db)'),
    solution: `export function createMovementsTable(db) {
  db.exec(\`CREATE TABLE stock_movements(
    id INTEGER PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id),
    kind TEXT NOT NULL CHECK(kind IN ('receive','ship','adjust','return')),
    qty INTEGER NOT NULL CHECK(qty <> 0),
    unit_cost_cents INTEGER,
    reason TEXT,
    ref TEXT,
    at INTEGER NOT NULL
  );
  CREATE INDEX movements_product_at ON stock_movements(product_id, at);\`);
}`,
    tests: [
      t('accepts valid movements', `${has('createMovementsTable')} ${P(['stock_movements'])} mod.createMovementsTable(db); mv(1, 'receive', 10, 5, { cost: 250, ref: 'PO-1' }); mv(1, 'ship', -4, 6); assert.equal(db.prepare('SELECT SUM(qty) AS n FROM stock_movements').get().n, 6);`),
      t('rejects bad kind, zero qty, unknown product', `${has('createMovementsTable')} ${P(['stock_movements'])} mod.createMovementsTable(db); assert.throws(() => mv(1, 'steal', 1)); assert.throws(() => mv(1, 'adjust', 0)); assert.throws(() => mv(99, 'receive', 1)); assert.throws(() => db.prepare("INSERT INTO stock_movements(product_id, kind, qty) VALUES (1, 'receive', 1)").run());`),
      t('has the index', `${has('createMovementsTable')} ${P(['stock_movements'])} mod.createMovementsTable(db); const idx = db.prepare("PRAGMA index_info('movements_product_at')").all().map((c) => c.name); assert.deepStrictEqual(idx, ['product_id', 'at']);`),
    ],
    hints: ['Two statements in one `db.exec` string: the table, then the index.', '`CHECK(qty <> 0)` forbids zero.'],
    explanation: 'The table encodes the ledger rules: known kinds only, no zero movements, every row tied to a real product and a time. The composite index serves both "on hand for one product" and "history in time order".',
    skills: ['schema-design'],
  }),
  fnEx({
    slug: 'to-movement',
    title: 'Validate a movement',
    prompt: `Export \`toMovement(input)\`. \`input\` is \`{ kind, qty, unitCostCents?, reason?, ref? }\` with \`qty\` always given as the size of the movement. Return \`{ ok: true, value }\` or \`{ ok: false, errors }\`.

- Unknown \`kind\` → return right away with \`{ kind: 'unknown kind' }\`.
- \`receive\`, \`ship\`, \`return\`: \`qty\` must be a positive integer (\`'must be a positive whole number'\`). \`ship\` is stored negative.
- \`adjust\`: \`qty\` must be a nonzero integer, used as given (\`'must be a nonzero whole number'\`), and \`reason\` must be a non-empty string (\`'reason required for adjustments'\`).
- \`receive\` needs \`unitCostCents\` as an integer >= 0 (\`'receipts need a unit cost'\`).
- \`value\` is \`{ kind, qty, unitCostCents, reason, ref }\`: signed qty, \`unitCostCents\` only for receipts (else \`null\`), \`reason\` trimmed or \`null\`, \`ref\` or \`null\`.`,
    fn: 'toMovement',
    starter: S('toMovement(input)'),
    solution: `const KINDS = ['receive', 'ship', 'adjust', 'return'];

export function toMovement(input) {
  const { kind, qty } = input;
  if (!KINDS.includes(kind)) return { ok: false, errors: { kind: 'unknown kind' } };
  const errors = {};
  const reason = typeof input.reason === 'string' && input.reason.trim() ? input.reason.trim() : null;
  if (kind === 'adjust') {
    if (!Number.isInteger(qty) || qty === 0) errors.qty = 'must be a nonzero whole number';
    if (reason === null) errors.reason = 'reason required for adjustments';
  } else if (!Number.isInteger(qty) || qty <= 0) {
    errors.qty = 'must be a positive whole number';
  }
  if (kind === 'receive' && (!Number.isInteger(input.unitCostCents) || input.unitCostCents < 0)) {
    errors.unitCostCents = 'receipts need a unit cost';
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: {
    kind,
    qty: kind === 'ship' ? -qty : qty,
    unitCostCents: kind === 'receive' ? input.unitCostCents : null,
    reason,
    ref: input.ref ?? null,
  } };
}`,
    cases: [
      { args: [{ kind: 'receive', qty: 50, unitCostCents: 240, ref: 'PO-7' }], expect: { ok: true, value: { kind: 'receive', qty: 50, unitCostCents: 240, reason: null, ref: 'PO-7' } } },
      { args: [{ kind: 'ship', qty: 3, ref: 'SO-1', unitCostCents: 999 }], expect: { ok: true, value: { kind: 'ship', qty: -3, unitCostCents: null, reason: null, ref: 'SO-1' } } },
      { args: [{ kind: 'adjust', qty: -2, reason: '  broken in aisle 4 ' }], expect: { ok: true, value: { kind: 'adjust', qty: -2, unitCostCents: null, reason: 'broken in aisle 4', ref: null } } },
      { args: [{ kind: 'return', qty: 1 }], expect: { ok: true, value: { kind: 'return', qty: 1, unitCostCents: null, reason: null, ref: null } } },
      { args: [{ kind: 'steal', qty: 1 }], expect: { ok: false, errors: { kind: 'unknown kind' } } },
      { args: [{ kind: 'ship', qty: -3 }], expect: { ok: false, errors: { qty: 'must be a positive whole number' } } },
      { args: [{ kind: 'adjust', qty: 0, reason: ' ' }], expect: { ok: false, errors: { qty: 'must be a nonzero whole number', reason: 'reason required for adjustments' } } },
      { args: [{ kind: 'receive', qty: 2.5 }], expect: { ok: false, errors: { qty: 'must be a positive whole number', unitCostCents: 'receipts need a unit cost' } } },
    ],
    hints: ['Handle the unknown kind first and return.', 'The sign is applied only when building `value`.'],
    explanation: 'All the sign logic lives here, once. Callers send sizes; the ledger stores signed quantities. Extra fields that do not belong to a kind (a cost on a shipment) are dropped instead of stored.',
    skills: ['crud-validation'],
  }),
  fnEx({
    slug: 'on-hand-from-movements',
    title: 'Fold the ledger in memory',
    prompt: 'Export `onHandFromMovements(movements)`. Given `[{ productId, qty }]` with signed quantities, return an object mapping each product id to its total. Products whose movements cancel out still appear with 0.',
    fn: 'onHandFromMovements',
    starter: S('onHandFromMovements(movements)'),
    solution: `export function onHandFromMovements(movements) {
  const out = {};
  for (const m of movements) out[m.productId] = (out[m.productId] ?? 0) + m.qty;
  return out;
}`,
    cases: [
      { args: [[{ productId: 1, qty: 50 }, { productId: 2, qty: 10 }, { productId: 1, qty: -12 }]], expect: { 1: 38, 2: 10 } },
      { args: [[{ productId: 3, qty: 5 }, { productId: 3, qty: -5 }]], expect: { 3: 0 } },
      { args: [[]], expect: {} },
    ],
    hints: ['`(out[id] ?? 0) + qty`.', "Start from an empty object and add every movement to its product's key; a total of 0 still leaves the key in place."],
    explanation: 'This is the same computation as `SUM(qty) GROUP BY product_id`, done in JavaScript. It is handy in tests: replay a list of movements and compare the result with what the database says.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'on-hand',
    title: 'On hand from SQL',
    prompt: 'Export `onHand(db, productId)` returning the sum of the product\'s movement quantities from `stock_movements`, or 0 when it has none.',
    starter: S('onHand(db, productId)'),
    solution: `export function onHand(db, productId) {
  return db.prepare('SELECT COALESCE(SUM(qty), 0) AS n FROM stock_movements WHERE product_id = ?').get(productId).n;
}`,
    tests: [
      t('sums signed quantities', `${has('onHand')} ${INV} mv(1, 'receive', 50); mv(1, 'ship', -12); mv(2, 'receive', 7); mv(1, 'adjust', -3, 2, { reason: 'broken' }); assert.equal(mod.onHand(db, 1), 35); assert.equal(mod.onHand(db, 2), 7);`),
      t('no movements is 0', `${has('onHand')} ${INV} assert.strictEqual(mod.onHand(db, 3), 0); assert.strictEqual(mod.onHand(db, 99), 0);`),
      t('movements that cancel out give the number 0', `${has('onHand')} ${INV} mv(1, 'receive', 5); mv(1, 'return', 2); mv(1, 'ship', -7); mv(2, 'receive', 100); assert.strictEqual(mod.onHand(db, 1), 0); assert.strictEqual(mod.onHand(db, 2), 100);`),
    ],
    hints: ['`SUM` over no rows is NULL.', "Filter with `WHERE product_id = ?` and sum every kind: receipts and returns are positive, shipments and write-offs are negative."],
    explanation: '`COALESCE(SUM(qty), 0)` covers the empty case in SQL, so callers never have to null-check. The index on `(product_id, at)` keeps this fast per product.',
    skills: ['sql-aggregation'],
  }),
  spotEx({
    slug: 'spot-sum-null',
    title: 'New products have null stock',
    prompt: 'For a product that was just created, `onHand(db, id) + 5` evaluates to `5`, but the stock screen shows "null units" and `onHand(db, id) === 0` is `false`. Click the faulty line.',
    code: code`
      function onHand(db, productId) {
        const row = db.prepare('SELECT SUM(qty) AS n FROM stock_movements WHERE product_id = ?').get(productId);
        return row.n;
      }`,
    bugLines: [2],
    hints: ['What does `SUM` return when there are no rows?'],
    explanation: '`SUM` of zero rows is `NULL`, which arrives as `null`. (`null + 5` happens to be 5 in JavaScript, which hides the bug in arithmetic.) Fix it in the query on line 2 with `COALESCE(SUM(qty), 0)`.',
    skills: ['debugging', 'sql-aggregation'],
  }),
  parsonsEx({
    slug: 'parsons-record-movement',
    title: 'Record a movement safely',
    prompt: 'Arrange the lines so an outgoing movement is only recorded if on-hand stays at or above zero, checked inside the transaction.',
    lines: [
      'function recordMovement(db, productId, m, now) {',
      "  db.exec('BEGIN');",
      '  const current = onHand(db, productId);',
      '  if (current + m.qty < 0) {',
      "    db.exec('ROLLBACK');",
      "    return { ok: false, error: 'insufficient_stock', onHand: current };",
      '  }',
      '  insertMovement.run(productId, m.kind, m.qty, now);',
      "  db.exec('COMMIT');",
      '  return { ok: true, onHand: current + m.qty };',
      '}',
    ],
    distractors: ['  if (current - m.qty < 0) {'],
    hints: ['`m.qty` is already signed.'],
    explanation: 'The read, the check and the insert all happen between BEGIN and COMMIT, so nothing can change on-hand in between. Because shipments are stored negative, the check is `current + m.qty`; the distractor would subtract a negative and approve an oversell.',
  }),
  codeEx({
    slug: 'record-movement',
    title: 'Record a movement',
    prompt: `Export \`recordMovement(db, productId, m, now)\`. \`m\` is a validated value from \`toMovement\` (\`{ kind, qty, unitCostCents, reason, ref }\`, signed \`qty\`). In one transaction:

- Unknown product → \`{ ok: false, error: 'not_found' }\`.
- If on-hand (sum of the ledger) plus \`m.qty\` would go below 0 → \`{ ok: false, error: 'insufficient_stock', onHand: <current> }\`.
- Otherwise insert the movement with \`at = now\` and return \`{ ok: true, id, onHand: <new> }\`.

Leave nothing behind on the failure paths.`,
    starter: S('recordMovement(db, productId, m, now)'),
    solution: `export function recordMovement(db, productId, m, now) {
  db.exec('BEGIN');
  try {
    if (!db.prepare('SELECT 1 FROM products WHERE id = ?').get(productId)) {
      db.exec('ROLLBACK');
      return { ok: false, error: 'not_found' };
    }
    const current = db.prepare('SELECT COALESCE(SUM(qty), 0) AS n FROM stock_movements WHERE product_id = ?').get(productId).n;
    if (current + m.qty < 0) {
      db.exec('ROLLBACK');
      return { ok: false, error: 'insufficient_stock', onHand: current };
    }
    const r = db.prepare('INSERT INTO stock_movements(product_id, kind, qty, unit_cost_cents, reason, ref, at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(productId, m.kind, m.qty, m.unitCostCents, m.reason, m.ref, now);
    db.exec('COMMIT');
    return { ok: true, id: Number(r.lastInsertRowid), onHand: current + m.qty };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}`,
    tests: [
      t('records receipts and shipments', `${has('recordMovement')} ${INV} assert.deepStrictEqual(mod.recordMovement(db, 1, { kind: 'receive', qty: 20, unitCostCents: 250, reason: null, ref: 'PO-1' }, 100), { ok: true, id: 1, onHand: 20 }); assert.deepStrictEqual(mod.recordMovement(db, 1, { kind: 'ship', qty: -20, unitCostCents: null, reason: null, ref: 'SO-1' }, 101), { ok: true, id: 2, onHand: 0 }); assert.deepStrictEqual(plain(db.prepare('SELECT kind, qty, unit_cost_cents, ref, at FROM stock_movements WHERE id = 1').get()), { kind: 'receive', qty: 20, unit_cost_cents: 250, ref: 'PO-1', at: 100 });`),
      t('refuses to go negative', `${has('recordMovement')} ${INV} mv(2, 'receive', 3); assert.deepStrictEqual(mod.recordMovement(db, 2, { kind: 'ship', qty: -4, unitCostCents: null, reason: null, ref: null }, 5), { ok: false, error: 'insufficient_stock', onHand: 3 }); assert.equal(count('stock_movements'), 1); ${USABLE}`),
      t('unknown product', `${has('recordMovement')} ${INV} assert.deepStrictEqual(mod.recordMovement(db, 99, { kind: 'receive', qty: 1, unitCostCents: 1, reason: null, ref: null }, 5), { ok: false, error: 'not_found' }); assert.equal(count('stock_movements'), 0); ${USABLE}`),
      t('negative adjustment within stock', `${has('recordMovement')} ${INV} mv(3, 'receive', 10); assert.equal(mod.recordMovement(db, 3, { kind: 'adjust', qty: -10, unitCostCents: null, reason: 'lost', ref: null }, 9).onHand, 0); assert.equal(db.prepare('SELECT reason FROM stock_movements WHERE id = 2').get().reason, 'lost');`),
    ],
    hints: ['Read the current sum after BEGIN.', 'Each early return must ROLLBACK first.', 'Wrap the body in try/catch so an unexpected error also rolls back.'],
    explanation: 'Doing the check inside the transaction is what makes it trustworthy: on a single connection nothing can sneak in between the SUM and the INSERT. Every exit path ends the transaction, so the connection is always usable afterwards.',
    skills: ['sql-transactions'],
  }),
  fillEx({
    slug: 'fill-ledger-sql',
    title: 'Ledger queries',
    prompt: 'Complete the two queries: on-hand that is 0 (not NULL) without movements, and a running balance in time order.',
    template: "SELECT ___(SUM(qty), 0) AS n FROM stock_movements WHERE product_id = ?;\n\nSELECT id, qty, SUM(qty) ___ (ORDER BY at, id) AS balance\nFROM stock_movements WHERE product_id = ?;",
    blanks: [['COALESCE', 'coalesce', 'IFNULL', 'ifnull'], ['OVER', 'over']],
    hints: ['One function picks the first non-NULL argument. One keyword turns an aggregate into a window function.'],
    explanation: '`COALESCE(SUM(qty), 0)` replaces the NULL from an empty sum. `SUM(qty) OVER (ORDER BY at, id)` keeps every row and adds a running total, ordered by time with `id` as a tie-breaker.',
    skills: ['sql-aggregation'],
  }),
  codeEx({
    slug: 'movement-history',
    title: 'History with a running balance',
    prompt: 'Export `movementHistory(db, productId, { limit = 50 } = {})`. Return the product\'s **latest** `limit` movements, oldest first, as `[{ id, kind, qty, at, balance }]`, where `balance` is on-hand right after that movement, computed over the **whole** history (order by `at`, then `id`).',
    starter: S('movementHistory(db, productId, { limit = 50 } = {})'),
    solution: `export function movementHistory(db, productId, { limit = 50 } = {}) {
  const rows = db.prepare(\`SELECT * FROM (
      SELECT id, kind, qty, at, SUM(qty) OVER (ORDER BY at, id) AS balance
      FROM stock_movements WHERE product_id = ?
    ) ORDER BY at DESC, id DESC LIMIT ?\`).all(productId, limit);
  return rows.reverse().map((r) => ({ id: r.id, kind: r.kind, qty: r.qty, at: r.at, balance: r.balance }));
}`,
    tests: [
      t('running balance in order', `${has('movementHistory')} ${INV} mv(1, 'receive', 50, 10); mv(2, 'receive', 9, 11); mv(1, 'ship', -12, 20); mv(1, 'adjust', -3, 20, { reason: 'x' }); assert.deepStrictEqual(mod.movementHistory(db, 1), [ { id: 1, kind: 'receive', qty: 50, at: 10, balance: 50 }, { id: 3, kind: 'ship', qty: -12, at: 20, balance: 38 }, { id: 4, kind: 'adjust', qty: -3, at: 20, balance: 35 } ]);`),
      t('limit keeps the latest, balances from full history', `${has('movementHistory')} ${INV} mv(1, 'receive', 50, 10); mv(1, 'ship', -12, 20); mv(1, 'ship', -3, 30); mv(1, 'return', 1, 40); assert.deepStrictEqual(mod.movementHistory(db, 1, { limit: 2 }).map((r) => [r.id, r.balance]), [[3, 35], [4, 36]]);`),
      t('time order beats insert order', `${has('movementHistory')} ${INV} mv(1, 'receive', 5, 50); mv(1, 'receive', 10, 5); assert.deepStrictEqual(mod.movementHistory(db, 1).map((r) => [r.id, r.balance]), [[2, 10], [1, 15]]);`),
      t('empty', `${has('movementHistory')} ${INV} assert.deepStrictEqual(mod.movementHistory(db, 2), []);`),
    ],
    hints: ['Compute the window in a subquery so LIMIT does not cut it short.', 'Take the newest rows with `ORDER BY at DESC, id DESC LIMIT ?`, then reverse them.'],
    explanation: 'Two different orders are in play: the balance accumulates oldest to newest, while the page you want is the newest rows. The inner query computes the window over the full history; the outer query sorts newest first and applies `LIMIT`, and reversing gives reading order. Balances on the page stay correct because they were computed before anything was cut.',
    skills: ['sql-aggregation'],
  }),
  codeEx({
    slug: 'stock-as-of',
    title: 'Challenge: stock as of a moment',
    difficulty: 3,
    prompt: 'Export `stockAsOf(db, at)`. Return `[{ sku, onHand }]` for **every active** product, ordered by SKU, where `onHand` is the sum of its movements with `at <= at` (0 if none). Products with no movements, or only later movements, must still appear. Use one query.',
    starter: S('stockAsOf(db, at)'),
    solution: `export function stockAsOf(db, at) {
  return db.prepare(\`SELECT p.sku, COALESCE(SUM(m.qty), 0) AS onHand
    FROM products p
    LEFT JOIN stock_movements m ON m.product_id = p.id AND m.at <= ?
    WHERE p.active = 1
    GROUP BY p.id
    ORDER BY p.sku\`).all(at).map((r) => ({ sku: r.sku, onHand: r.onHand }));
}`,
    tests: [
      t('as of different times', `${has('stockAsOf')} ${INV} mv(1, 'receive', 50, 10); mv(1, 'ship', -12, 20); mv(2, 'receive', 5, 30); assert.deepStrictEqual(mod.stockAsOf(db, 15), [{ sku: 'BOL-003', onHand: 0 }, { sku: 'GAD-002', onHand: 0 }, { sku: 'WID-001', onHand: 50 }]); assert.deepStrictEqual(mod.stockAsOf(db, 30), [{ sku: 'BOL-003', onHand: 0 }, { sku: 'GAD-002', onHand: 5 }, { sku: 'WID-001', onHand: 38 }]);`),
      t('boundary is inclusive', `${has('stockAsOf')} ${INV} mv(3, 'receive', 100, 20); assert.equal(mod.stockAsOf(db, 20).find((r) => r.sku === 'BOL-003').onHand, 100); assert.equal(mod.stockAsOf(db, 19).find((r) => r.sku === 'BOL-003').onHand, 0);`),
      t('archived products are excluded', `${has('stockAsOf')} ${INV} mv(2, 'receive', 5, 1); db.exec('UPDATE products SET active = 0 WHERE id = 2'); assert.deepStrictEqual(mod.stockAsOf(db, 100).map((r) => r.sku), ['BOL-003', 'WID-001']);`),
    ],
    hints: ['Start from `products` and LEFT JOIN the ledger.', 'The time filter must go in the `ON` clause, not in `WHERE`.', 'Group by product and COALESCE the sum.'],
    explanation: 'A `WHERE m.at <= ?` after a LEFT JOIN throws away the NULL rows of products with no matching movements, quietly dropping them from the report. Moving the condition into `ON` keeps every product and only filters which movements join. This "as of" query is what auditors ask for at year end.',
    skills: ['sql-joins', 'sql-aggregation'],
  }),
  codeEx({
    slug: 'received-between',
    title: 'Receipts in a period',
    prompt: 'Export `receivedBetween(db, from, to)`. For movements of kind `receive` with `from <= at < to`, return `[{ sku, units, costCents }]` per product (`units` = total qty, `costCents` = total of `qty * unit_cost_cents`), ordered by SKU. Only products with receipts in the period appear.',
    starter: S('receivedBetween(db, from, to)'),
    solution: `export function receivedBetween(db, from, to) {
  return db.prepare(\`SELECT p.sku, SUM(m.qty) AS units, SUM(m.qty * m.unit_cost_cents) AS costCents
    FROM stock_movements m JOIN products p ON p.id = m.product_id
    WHERE m.kind = 'receive' AND m.at >= ? AND m.at < ?
    GROUP BY p.id
    ORDER BY p.sku\`).all(from, to).map((r) => ({ sku: r.sku, units: r.units, costCents: r.costCents }));
}`,
    tests: [
      t('totals per product', `${has('receivedBetween')} ${INV} mv(1, 'receive', 10, 5, { cost: 250 }); mv(1, 'receive', 20, 15, { cost: 240 }); mv(2, 'receive', 4, 15, { cost: 1200 }); mv(1, 'ship', -5, 15); mv(3, 'return', 2, 15); assert.deepStrictEqual(mod.receivedBetween(db, 0, 100), [{ sku: 'GAD-002', units: 4, costCents: 4800 }, { sku: 'WID-001', units: 30, costCents: 7300 }]);`),
      t('half-open period', `${has('receivedBetween')} ${INV} mv(1, 'receive', 10, 10, { cost: 250 }); mv(1, 'receive', 20, 20, { cost: 240 }); assert.deepStrictEqual(mod.receivedBetween(db, 10, 20), [{ sku: 'WID-001', units: 10, costCents: 2500 }]); assert.deepStrictEqual(mod.receivedBetween(db, 21, 30), []);`),
      t('only receive movements in the period count', `${has('receivedBetween')} ${INV} mv(3, 'receive', 100, 5, { cost: 4 }); mv(3, 'adjust', 50, 5, { cost: 4 }); mv(3, 'return', 10, 6, { cost: 4 }); mv(2, 'receive', 1, 5, { cost: 1200 }); mv(2, 'receive', 2, 99, { cost: 1000 }); assert.deepStrictEqual(mod.receivedBetween(db, 5, 99), [{ sku: 'BOL-003', units: 100, costCents: 400 }, { sku: 'GAD-002', units: 1, costCents: 1200 }]);`),
    ],
    hints: ['An inner JOIN is right here: only products with matching receipts should appear.', "Filter `kind = 'receive' AND at >= ? AND at < ?` in WHERE, `GROUP BY` the product, and sort by SKU."],
    explanation: 'This report wants the opposite of `stockAsOf`: products without receipts should disappear, so an inner join with the filter in `WHERE` is correct. Half-open periods (`>= from AND < to`) let consecutive periods tile without double counting a boundary movement.',
    skills: ['sql-aggregation'],
    reviewOf: ref(M, 'movements', 'stock-as-of'),
  }),
]);

// ---------- Lesson 2: balances ----------

const BAL = INV;

const balances = lesson('balances', 'Cached Balances & Reconciliation', `
## Fast reads without losing the truth

Summing the ledger is correct, but a busy product collects thousands of movements, and the stock screen asks for every product at once. The project adds a **cached balance** per product:

${LEVELS_DOC}

\`on_hand\` is a copy of \`SUM(qty)\` that is kept up to date on every write. \`reserved\` counts units promised to orders (the next module fills it in). The table-level \`CHECK\` is the safety net: the database itself refuses a state where more is reserved than is on the shelf, or where on-hand is negative.

The rule that keeps the copy honest: **the movement insert and the balance update happen in the same transaction.** Either both land or neither does.

### Worked example: a guarded update

\`\`\`js
db.exec('BEGIN');
db.prepare('INSERT OR IGNORE INTO stock_levels(product_id) VALUES (?)').run(productId);
const r = db.prepare(
  'UPDATE stock_levels SET on_hand = on_hand + ? WHERE product_id = ? AND on_hand + ? >= reserved'
).run(m.qty, productId, m.qty);
if (r.changes === 0) { db.exec('ROLLBACK'); return { ok: false, error: 'insufficient_stock' }; }
insertMovement.run(productId, m.kind, m.qty, now);
db.exec('COMMIT');
\`\`\`

Line 2 makes sure a balance row exists (a brand-new product starts at 0). Line 3 is a **conditional update**: it only applies if the new on-hand would still cover what is reserved. When the condition fails, \`changes\` is 0, and the code rolls back instead of writing. Check and write are one statement, so there is no gap for a second writer.

### When the copy drifts anyway

Bugs, manual SQL, or a restore from backup can make \`stock_levels\` disagree with the ledger. Two tools handle it: **reconcile** (list products where the cached value differs from the ledger sum) and **rebuild** (recompute the cache from the ledger). The ledger always wins.

### Common mistakes

- Updating the cache in a separate transaction from the movement.
- Guarding with \`on_hand >= reserved\`, which checks the old value instead of the value after the movement.
- "Fixing" drift by editing the ledger to match the cache.
`, [
  quiz({
    slug: 'quiz-cache-source',
    prompt: '`stock_levels.on_hand` says 40 for a product, but `SUM(qty)` over its movements is 37. Which number is correct, and what should you do?',
    options: [
      '37: the ledger is the source of truth, so rebuild the cached value from it and investigate the cause',
      '40: the cache was written last, so it is newer; insert a +3 adjustment so the ledger matches it',
      'Average them to 38.5, round it, and write that number to both the cache and an adjustment row',
      'Delete the old movements and restart the ledger from a single +40 opening balance row',
    ],
    answer: 0,
    hints: ['Which table is append-only history?'],
    explanation: 'The cache is derived data. When it disagrees with the ledger, the cache is wrong by definition. Rebuilding it is safe; inserting fake adjustments would corrupt the history to match a bug.',
  }),
  flashcard({
    slug: 'card-levels-invariant',
    front: 'What invariant must `stock_levels` always satisfy, and how is it kept?',
    back: '`on_hand` equals the ledger sum and `0 <= reserved <= on_hand`. Every movement updates the level in the same transaction, and a table `CHECK` rejects impossible states.',
    explanation: 'The transaction keeps the copy in sync; the CHECK constraint catches any code path that gets it wrong.',
  }),
  stepsEx({
    slug: 'worked-conditional-update',
    title: 'Check and write in one statement',
    prompt: 'Goal: ship 8 units of a product with `on_hand = 10, reserved = 4` only if the remaining stock still covers the reservations.',
    steps: [
      { text: 'Read-then-write version: `SELECT on_hand, reserved`, check in JavaScript, then `UPDATE ... SET on_hand = on_hand - 8`.',
        question: 'Is shipping 8 allowed here?', options: ['Yes, 10 >= 8', 'No, 10 - 8 = 2 is less than the 4 reserved'], answer: 1 },
      { text: 'Only 6 units are free (10 on hand minus 4 reserved). The rule is "after the movement, on_hand must still be >= reserved". As one statement:\n\n```sql\nUPDATE stock_levels SET on_hand = on_hand + ?\nWHERE product_id = ? AND on_hand + ? >= reserved\n```\n\nwith `qty = -8` bound twice.',
        question: 'What does `run()` report as `changes` for this shipment?', options: ['1', '0'], answer: 1 },
      { text: 'The WHERE clause does not match, so `changes` is 0 and nothing is written. Now ship 6 instead.',
        question: 'What is `on_hand` afterwards?', options: ['4', '6', '0'], answer: 0 },
      { text: '`10 + (-6) = 4 >= 4`, so the row updates to `on_hand = 4, reserved = 4`. Every remaining unit is promised to an order. The movement row is inserted in the same transaction, and on `changes === 0` the code rolls back instead.' },
    ],
    hints: ['Free stock is on_hand minus reserved.'],
    explanation: 'Putting the rule into the UPDATE\'s WHERE clause makes the check and the write atomic. `changes` tells you which branch happened, so the code never has to trust a value it read earlier.',
    skills: ['sql-transactions'],
  }),
  codeEx({
    slug: 'create-levels-table',
    title: 'Create the balances table',
    prompt: 'Export `createLevelsTable(db)`. Create `stock_levels` as in the lesson: `product_id` is the primary key and references `products(id)`; `on_hand` integer, required, default 0, never negative; `reserved` integer, required, default 0; and a table-level check that `reserved` is between 0 and `on_hand`.',
    starter: S('createLevelsTable(db)'),
    solution: `export function createLevelsTable(db) {
  db.exec(\`CREATE TABLE stock_levels(
    product_id INTEGER PRIMARY KEY REFERENCES products(id),
    on_hand INTEGER NOT NULL DEFAULT 0 CHECK(on_hand >= 0),
    reserved INTEGER NOT NULL DEFAULT 0,
    CHECK(reserved >= 0 AND reserved <= on_hand)
  )\`);
}`,
    tests: [
      t('defaults and one row per product', `${has('createLevelsTable')} ${P(['stock_levels'])} mod.createLevelsTable(db); db.exec('INSERT INTO stock_levels(product_id) VALUES (1)'); assert.deepStrictEqual(lvl(1), { on_hand: 0, reserved: 0 }); assert.throws(() => db.exec('INSERT INTO stock_levels(product_id) VALUES (1)')); assert.throws(() => db.exec('INSERT INTO stock_levels(product_id) VALUES (99)'));`),
      t('impossible states are rejected', `${has('createLevelsTable')} ${P(['stock_levels'])} mod.createLevelsTable(db); setLevel(1, 10, 4); assert.throws(() => db.exec('UPDATE stock_levels SET on_hand = -1, reserved = 0')); assert.throws(() => db.exec('UPDATE stock_levels SET reserved = 11')); assert.throws(() => db.exec('UPDATE stock_levels SET reserved = -1')); assert.throws(() => db.exec('UPDATE stock_levels SET on_hand = 3')); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 4 });`),
      t('fully reserved is allowed, NULL counts are not', `${has('createLevelsTable')} ${P(['stock_levels'])} mod.createLevelsTable(db); setLevel(1, 5, 5); assert.deepStrictEqual(lvl(1), { on_hand: 5, reserved: 5 }); assert.throws(() => db.exec('INSERT INTO stock_levels(product_id, on_hand) VALUES (2, NULL)')); assert.throws(() => db.exec('INSERT INTO stock_levels(product_id, reserved) VALUES (3, NULL)')); assert.equal(count('stock_levels'), 1);`),
    ],
    hints: ['A table-level CHECK goes after the columns, separated by a comma.', "Give both counts `NOT NULL DEFAULT 0`; without NOT NULL a NULL `on_hand` slips through, because a CHECK that evaluates to NULL passes."],
    explanation: 'The column CHECK keeps on-hand non-negative, and the table CHECK ties the two columns together. With these in place, an oversell bug anywhere in the code fails loudly instead of silently corrupting stock.',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'apply-movement',
    title: 'Movement plus balance',
    prompt: `Export \`applyMovement(db, productId, m, now)\`. \`m\` is \`{ kind, qty, unitCostCents, reason, ref }\` with signed \`qty\`. In one transaction:

- Unknown product → \`{ ok: false, error: 'not_found' }\`.
- Make sure a \`stock_levels\` row exists, then apply \`on_hand = on_hand + qty\` **only if** the new on-hand is still >= \`reserved\` (a conditional UPDATE). If it does not apply → \`{ ok: false, error: 'insufficient_stock', onHand: <current> }\`, nothing written.
- Insert the movement (\`at = now\`) and return \`{ ok: true, onHand: <new> }\`.`,
    starter: S('applyMovement(db, productId, m, now)'),
    solution: `export function applyMovement(db, productId, m, now) {
  db.exec('BEGIN');
  try {
    if (!db.prepare('SELECT 1 FROM products WHERE id = ?').get(productId)) {
      db.exec('ROLLBACK');
      return { ok: false, error: 'not_found' };
    }
    db.prepare('INSERT OR IGNORE INTO stock_levels(product_id) VALUES (?)').run(productId);
    const r = db.prepare('UPDATE stock_levels SET on_hand = on_hand + ? WHERE product_id = ? AND on_hand + ? >= reserved').run(m.qty, productId, m.qty);
    const onHand = db.prepare('SELECT on_hand FROM stock_levels WHERE product_id = ?').get(productId).on_hand;
    if (r.changes === 0) {
      db.exec('ROLLBACK');
      return { ok: false, error: 'insufficient_stock', onHand };
    }
    db.prepare('INSERT INTO stock_movements(product_id, kind, qty, unit_cost_cents, reason, ref, at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(productId, m.kind, m.qty, m.unitCostCents, m.reason, m.ref, now);
    db.exec('COMMIT');
    return { ok: true, onHand };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}`,
    tests: [
      t('first receipt creates the balance', `${has('applyMovement')} ${BAL} assert.deepStrictEqual(mod.applyMovement(db, 1, { kind: 'receive', qty: 10, unitCostCents: 250, reason: null, ref: 'PO-1' }, 7), { ok: true, onHand: 10 }); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 0 }); assert.deepStrictEqual(plain(db.prepare('SELECT kind, qty, at, ref FROM stock_movements').all()), [{ kind: 'receive', qty: 10, at: 7, ref: 'PO-1' }]);`),
      t('cannot dip into reserved stock', `${has('applyMovement')} ${BAL} stock(1, 10, 4); assert.deepStrictEqual(mod.applyMovement(db, 1, { kind: 'ship', qty: -7, unitCostCents: null, reason: null, ref: null }, 8), { ok: false, error: 'insufficient_stock', onHand: 10 }); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 4 }); assert.equal(count('stock_movements'), 1); ${USABLE} assert.deepStrictEqual(mod.applyMovement(db, 1, { kind: 'ship', qty: -6, unitCostCents: null, reason: null, ref: null }, 9), { ok: true, onHand: 4 });`),
      t('not found', `${has('applyMovement')} ${BAL} assert.deepStrictEqual(mod.applyMovement(db, 42, { kind: 'receive', qty: 1, unitCostCents: 1, reason: null, ref: null }, 1), { ok: false, error: 'not_found' }); assert.equal(count('stock_levels'), 0); ${USABLE}`),
      t('cache matches the ledger', `${has('applyMovement')} ${BAL} const m = (kind, qty) => ({ kind, qty, unitCostCents: kind === 'receive' ? 100 : null, reason: kind === 'adjust' ? 'r' : null, ref: null }); mod.applyMovement(db, 2, m('receive', 20), 1); mod.applyMovement(db, 2, m('ship', -5), 2); mod.applyMovement(db, 2, m('ship', -50), 3); mod.applyMovement(db, 2, m('adjust', -1), 4); assert.equal(lvl(2).on_hand, db.prepare('SELECT SUM(qty) AS n FROM stock_movements WHERE product_id = 2').get().n); assert.equal(lvl(2).on_hand, 14);`),
    ],
    hints: ['`INSERT OR IGNORE INTO stock_levels(product_id) VALUES (?)` creates the row only if missing.', 'Bind `m.qty` twice in the conditional UPDATE.', 'Read the current on-hand before rolling back so you can report it.'],
    explanation: 'This replaces `recordMovement`: the balance row now carries the check, so no `SUM` is needed on the write path. The conditional UPDATE refuses shipments that would eat into reserved stock, and the shared transaction keeps the cache and the ledger in lockstep.',
    skills: ['sql-transactions'],
  }),
  spotEx({
    slug: 'spot-stale-guard',
    title: 'CHECK constraint failed',
    prompt: 'Shipping 8 units of a product with `on_hand = 5, reserved = 0` should return `{ ok: false, error: "insufficient_stock" }`. Instead it throws `CHECK constraint failed: on_hand >= 0`. Click the faulty line.',
    code: code`
      function applyMovement(db, productId, m, now) {
        db.exec('BEGIN');
        try {
          const r = db.prepare('UPDATE stock_levels SET on_hand = on_hand + ? WHERE product_id = ? AND on_hand >= reserved').run(m.qty, productId);
          if (r.changes === 0) { db.exec('ROLLBACK'); return { ok: false, error: 'insufficient_stock' }; }
          insertMovement.run(productId, m.kind, m.qty, now);
          db.exec('COMMIT');
          return { ok: true };
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      }`,
    bugLines: [4],
    hints: ['Does the WHERE clause look at the value before or after the movement?'],
    explanation: 'Line 4 checks the **current** on-hand (5 >= 0 is true), so the update runs and tries to store -3, which the table CHECK rejects. The guard must test the new value: `AND on_hand + ? >= reserved`, binding the quantity a second time.',
    skills: ['debugging', 'sql-transactions'],
  }),
  fillEx({
    slug: 'fill-guarded-update',
    title: 'The guarded update',
    prompt: 'Complete the conditional update and the check that tells you whether it applied.',
    template: "const r = db.prepare('UPDATE stock_levels SET on_hand = on_hand ___ ? WHERE product_id = ? AND on_hand + ? >= ___')\n  .run(m.qty, productId, m.qty);\nif (r.___ === 0) { db.exec('ROLLBACK'); return { ok: false, error: 'insufficient_stock' }; }",
    blanks: [['+'], ['reserved'], ['changes']],
    hints: ['The quantity is signed.'],
    explanation: 'Adding the signed quantity handles both directions. The new value must cover `reserved`. `changes` is the number of rows the UPDATE touched, and 0 means the guard said no.',
    skills: ['sql-transactions'],
  }),
  parsonsEx({
    slug: 'parsons-reconcile-sql',
    title: 'The drift query',
    prompt: 'Arrange the SQL that lists products whose cached on-hand differs from the ledger sum. Products without a balance row count as 0.',
    lines: [
      'SELECT p.id,',
      '  COALESCE(l.on_hand, 0) AS cached,',
      '  (SELECT COALESCE(SUM(qty), 0) FROM stock_movements m WHERE m.product_id = p.id) AS ledger',
      'FROM products p',
      'LEFT JOIN stock_levels l ON l.product_id = p.id',
      'WHERE cached <> ledger',
      'ORDER BY p.id;',
    ],
    distractors: ['JOIN stock_levels l ON l.product_id = p.id'],
    hints: ['A product may have movements but no balance row yet.', 'Only the last item in the SELECT list has no trailing comma.'],
    explanation: 'The LEFT JOIN keeps products with no balance row (treated as 0), and a correlated subquery computes each ledger sum without multiplying rows. SQLite lets `WHERE` use the column aliases. An inner JOIN would hide exactly the products whose balance row is missing.',
    skills: ['sql-joins'],
  }),
  codeEx({
    slug: 'reconcile',
    title: 'Find drift',
    prompt: 'Export `reconcile(db)`. Return `[{ productId, cached, ledger }]` for every product whose `stock_levels.on_hand` (0 if it has no row) differs from the sum of its movements (0 if none), ordered by product id. Return `[]` when everything agrees.',
    starter: S('reconcile(db)'),
    solution: `export function reconcile(db) {
  return db.prepare(\`SELECT p.id AS productId,
      COALESCE(l.on_hand, 0) AS cached,
      (SELECT COALESCE(SUM(qty), 0) FROM stock_movements m WHERE m.product_id = p.id) AS ledger
    FROM products p
    LEFT JOIN stock_levels l ON l.product_id = p.id
    WHERE cached <> ledger
    ORDER BY p.id\`).all().map((r) => ({ productId: r.productId, cached: r.cached, ledger: r.ledger }));
}`,
    tests: [
      t('in sync', `${has('reconcile')} ${BAL} stock(1, 10); stock(2, 3); assert.deepStrictEqual(mod.reconcile(db), []);`),
      t('detects drift and missing rows', `${has('reconcile')} ${BAL} stock(1, 10); mv(1, 'ship', -2); mv(3, 'receive', 7); setLevel(2, 4); assert.deepStrictEqual(mod.reconcile(db), [{ productId: 1, cached: 10, ledger: 8 }, { productId: 2, cached: 4, ledger: 0 }, { productId: 3, cached: 0, ledger: 7 }]);`),
      t('every movement kind counts toward the ledger', `${has('reconcile')} ${BAL} mv(1, 'receive', 5); mv(1, 'ship', -5); setLevel(3, 2); mv(3, 'receive', 9); mv(3, 'adjust', -1); mv(3, 'return', 1); assert.deepStrictEqual(mod.reconcile(db), [{ productId: 3, cached: 2, ledger: 9 }]);`),
    ],
    hints: ['LEFT JOIN the balances; compute the ledger sum in a subquery.', "Filter on `COALESCE(l.on_hand, 0) <> ledger`, so a product with no balance row is compared as 0, and sort by product id."],
    explanation: 'Reconciliation is a read-only health check you can run nightly. Treating a missing balance row as 0 matters: a product that received stock but never got a balance row is exactly the kind of drift you want to find.',
    skills: ['sql-joins', 'sql-aggregation'],
  }),
  codeEx({
    slug: 'rebuild-levels',
    title: 'Rebuild the cache',
    prompt: 'Export `rebuildLevels(db)`. In one transaction, set every product\'s `stock_levels.on_hand` to its ledger sum, creating missing rows and keeping `reserved` as it is. Return the number of products whose value changed (including created rows with a nonzero sum). If the new on-hand would fall below `reserved`, the CHECK fails: roll back everything and rethrow.',
    starter: S('rebuildLevels(db)'),
    solution: `export function rebuildLevels(db) {
  const drift = db.prepare(\`SELECT p.id,
      (SELECT COALESCE(SUM(qty), 0) FROM stock_movements m WHERE m.product_id = p.id) AS ledger,
      COALESCE(l.on_hand, 0) AS cached
    FROM products p LEFT JOIN stock_levels l ON l.product_id = p.id
    WHERE cached <> ledger\`).all();
  const upsert = db.prepare('INSERT INTO stock_levels(product_id, on_hand) VALUES (?, ?) ON CONFLICT(product_id) DO UPDATE SET on_hand = excluded.on_hand');
  db.exec('BEGIN');
  try {
    for (const d of drift) upsert.run(d.id, d.ledger);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return drift.length;
}`,
    tests: [
      t('fixes drift and keeps reserved', `${has('rebuildLevels')} ${BAL} stock(1, 10, 3); mv(1, 'receive', 5); mv(3, 'receive', 7); stock(2, 4); assert.equal(mod.rebuildLevels(db), 2); assert.deepStrictEqual(lvl(1), { on_hand: 15, reserved: 3 }); assert.deepStrictEqual(lvl(3), { on_hand: 7, reserved: 0 }); assert.deepStrictEqual(lvl(2), { on_hand: 4, reserved: 0 }); assert.equal(mod.rebuildLevels(db), 0);`),
      t('impossible rebuild rolls back', `${has('rebuildLevels')} ${BAL} mv(3, 'receive', 7); stock(1, 10, 8); mv(1, 'ship', -5); assert.throws(() => mod.rebuildLevels(db)); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 8 }); assert.equal(lvl(3), null); ${USABLE}`),
      t('counts only real changes and never creates empty rows', `${has('rebuildLevels')} ${BAL} mv(2, 'receive', 4); mv(2, 'ship', -4); stock(1, 10, 2); mv(1, 'ship', -3); assert.equal(mod.rebuildLevels(db), 1); assert.deepStrictEqual(lvl(1), { on_hand: 7, reserved: 2 }); assert.equal(lvl(2), null); assert.equal(lvl(3), null); ${USABLE}`),
    ],
    hints: ['Find the drifting products first, then upsert them inside a transaction.', '`ON CONFLICT(product_id) DO UPDATE SET on_hand = excluded.on_hand` leaves `reserved` alone.'],
    explanation: 'The ledger is replayed into the cache, never the other way round. If the ledger says there is less stock than is reserved, that is a real problem (orders promised stock that is gone), so the rebuild refuses and leaves everything as it was for a human to look at.',
    skills: ['sql-transactions'],
  }),
  codeEx({
    slug: 'cycle-count',
    title: 'Record a cycle count',
    prompt: `Staff count the shelf and enter the number. Export \`cycleCount(db, productId, counted, now)\`. In one transaction:

- \`counted\` must be an integer >= 0, else return \`{ ok: false, error: 'invalid_count' }\` (no transaction needed).
- Ensure a balance row exists. If \`counted < reserved\` → \`{ ok: false, error: 'below_reserved', reserved }\`.
- \`delta = counted - on_hand\`. If 0, write nothing: \`{ ok: true, delta: 0, movementId: null }\`.
- Otherwise insert an \`adjust\` movement of \`delta\` with reason \`'cycle count'\`, set \`on_hand = counted\`, and return \`{ ok: true, delta, movementId }\`.`,
    starter: S('cycleCount(db, productId, counted, now)'),
    solution: `export function cycleCount(db, productId, counted, now) {
  if (!Number.isInteger(counted) || counted < 0) return { ok: false, error: 'invalid_count' };
  db.exec('BEGIN');
  try {
    db.prepare('INSERT OR IGNORE INTO stock_levels(product_id) VALUES (?)').run(productId);
    const level = db.prepare('SELECT on_hand, reserved FROM stock_levels WHERE product_id = ?').get(productId);
    if (counted < level.reserved) {
      db.exec('ROLLBACK');
      return { ok: false, error: 'below_reserved', reserved: level.reserved };
    }
    const delta = counted - level.on_hand;
    let movementId = null;
    if (delta !== 0) {
      movementId = Number(db.prepare("INSERT INTO stock_movements(product_id, kind, qty, reason, at) VALUES (?, 'adjust', ?, 'cycle count', ?)").run(productId, delta, now).lastInsertRowid);
      db.prepare('UPDATE stock_levels SET on_hand = ? WHERE product_id = ?').run(counted, productId);
    }
    db.exec('COMMIT');
    return { ok: true, delta, movementId };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}`,
    tests: [
      t('shortage becomes a negative adjustment', `${has('cycleCount')} ${BAL} stock(1, 37); assert.deepStrictEqual(mod.cycleCount(db, 1, 35, 50), { ok: true, delta: -2, movementId: 2 }); assert.deepStrictEqual(lvl(1), { on_hand: 35, reserved: 0 }); assert.deepStrictEqual(plain(db.prepare('SELECT kind, qty, reason, at FROM stock_movements WHERE id = 2').get()), { kind: 'adjust', qty: -2, reason: 'cycle count', at: 50 });`),
      t('surplus and matching counts', `${has('cycleCount')} ${BAL} stock(2, 5); assert.equal(mod.cycleCount(db, 2, 6, 1).delta, 1); assert.deepStrictEqual(mod.cycleCount(db, 2, 6, 2), { ok: true, delta: 0, movementId: null }); assert.equal(count('stock_movements'), 2);`),
      t('new product with no balance row', `${has('cycleCount')} ${BAL} assert.deepStrictEqual(mod.cycleCount(db, 3, 120, 9), { ok: true, delta: 120, movementId: 1 }); assert.deepStrictEqual(lvl(3), { on_hand: 120, reserved: 0 });`),
      t('cannot count below reserved; invalid counts', `${has('cycleCount')} ${BAL} stock(1, 10, 6); assert.deepStrictEqual(mod.cycleCount(db, 1, 5, 1), { ok: false, error: 'below_reserved', reserved: 6 }); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 6 }); assert.deepStrictEqual(mod.cycleCount(db, 1, -1, 1), { ok: false, error: 'invalid_count' }); assert.deepStrictEqual(mod.cycleCount(db, 1, 2.5, 1), { ok: false, error: 'invalid_count' }); ${USABLE}`),
    ],
    hints: ['Compute the delta from the balance row inside the transaction.', 'A zero delta still ends the transaction (COMMIT with no writes is fine).'],
    explanation: 'A count never overwrites the number silently: it becomes an adjustment with a reason, so the ledger explains every unit that went missing or turned up. Refusing a count below `reserved` flags a real problem (orders are promised stock that is not on the shelf).',
    skills: ['sql-transactions'],
  }),
  codeEx({
    slug: 'apply-batch',
    title: 'Challenge: all-or-nothing batch',
    difficulty: 3,
    prompt: `Export \`applyBatch(db, movements, now)\`. Each movement is \`{ productId, kind, qty, unitCostCents?, reason?, ref? }\` with signed \`qty\`. Apply them **in order, in one transaction**, each with the guarded balance update from this lesson (\`on_hand + qty >= reserved\`), inserting a ledger row per movement.

- Unknown product → roll back everything, return \`{ ok: false, error: 'not_found', index, productId }\`.
- A movement that fails the guard → roll back everything, return \`{ ok: false, error: 'insufficient_stock', index, productId }\`.
- Success → \`{ ok: true, onHand: { [productId]: newOnHand } }\` for every product touched.

Several movements may hit the same product; each sees the effect of the earlier ones.`,
    starter: S('applyBatch(db, movements, now)'),
    solution: `export function applyBatch(db, movements, now) {
  const exists = db.prepare('SELECT 1 FROM products WHERE id = ?');
  const ensure = db.prepare('INSERT OR IGNORE INTO stock_levels(product_id) VALUES (?)');
  const bump = db.prepare('UPDATE stock_levels SET on_hand = on_hand + ? WHERE product_id = ? AND on_hand + ? >= reserved');
  const insert = db.prepare('INSERT INTO stock_movements(product_id, kind, qty, unit_cost_cents, reason, ref, at) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const read = db.prepare('SELECT on_hand FROM stock_levels WHERE product_id = ?');
  db.exec('BEGIN');
  try {
    for (const [index, m] of movements.entries()) {
      if (!exists.get(m.productId)) {
        db.exec('ROLLBACK');
        return { ok: false, error: 'not_found', index, productId: m.productId };
      }
      ensure.run(m.productId);
      if (bump.run(m.qty, m.productId, m.qty).changes === 0) {
        db.exec('ROLLBACK');
        return { ok: false, error: 'insufficient_stock', index, productId: m.productId };
      }
      insert.run(m.productId, m.kind, m.qty, m.unitCostCents ?? null, m.reason ?? null, m.ref ?? null, now);
    }
    const onHand = {};
    for (const m of movements) onHand[m.productId] = read.get(m.productId).on_hand;
    db.exec('COMMIT');
    return { ok: true, onHand };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}`,
    tests: [
      t('applies a mixed batch', `${has('applyBatch')} ${BAL} stock(1, 10); const r = mod.applyBatch(db, [ { productId: 1, kind: 'ship', qty: -4, ref: 'SO-1' }, { productId: 2, kind: 'receive', qty: 20, unitCostCents: 1200, ref: 'PO-2' }, { productId: 1, kind: 'ship', qty: -6, ref: 'SO-1' } ], 77); assert.deepStrictEqual(r, { ok: true, onHand: { 1: 0, 2: 20 } }); assert.equal(count('stock_movements', 'at = 77'), 3); assert.equal(db.prepare('SELECT unit_cost_cents FROM stock_movements WHERE product_id = 2').get().unit_cost_cents, 1200);`),
      t('later lines see earlier ones', `${has('applyBatch')} ${BAL} stock(1, 10); const r = mod.applyBatch(db, [ { productId: 1, kind: 'ship', qty: -6 }, { productId: 1, kind: 'ship', qty: -6 } ], 5); assert.deepStrictEqual(r, { ok: false, error: 'insufficient_stock', index: 1, productId: 1 }); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 0 }); assert.equal(count('stock_movements'), 1); ${USABLE}`),
      t('respects reservations', `${has('applyBatch')} ${BAL} stock(2, 5, 5); assert.equal(mod.applyBatch(db, [{ productId: 2, kind: 'adjust', qty: -1, reason: 'broken' }], 1).error, 'insufficient_stock');`),
      t('unknown product rolls back earlier lines', `${has('applyBatch')} ${BAL} const r = mod.applyBatch(db, [ { productId: 3, kind: 'receive', qty: 100, unitCostCents: 5 }, { productId: 9, kind: 'receive', qty: 1, unitCostCents: 5 } ], 1); assert.deepStrictEqual(r, { ok: false, error: 'not_found', index: 1, productId: 9 }); assert.equal(count('stock_movements'), 0); assert.equal(count('stock_levels'), 0); ${USABLE}`),
    ],
    hints: ['Prepare the statements once, outside the loop.', 'Every early return inside the loop must ROLLBACK first.', 'Collect the final on-hand values after the loop, before COMMIT.'],
    explanation: 'A receiving dock or an order shipment touches several products, and a half-applied batch would leave the shelves and the books disagreeing. The guarded update runs per line inside one transaction, so the batch either fully succeeds or leaves no trace, and the caller learns exactly which line failed.',
    skills: ['sql-transactions'],
  }),
  codeEx({
    slug: 'receive-purchase-order',
    title: 'Receive a purchase order once',
    prompt: `Export \`receivePurchaseOrder(db, po, now)\` where \`po = { ref, lines: [{ productId, qty, unitCostCents }] }\`.

- If any ledger row already has \`ref = po.ref\`, do nothing and return \`{ ok: true, duplicate: true, received: 0 }\` (the dock scanned the same delivery twice).
- Otherwise, in one transaction, insert a \`receive\` movement per line (with \`ref\` and \`at = now\`) and add \`qty\` to the product's balance (creating the row if needed). Return \`{ ok: true, duplicate: false, received: <total units> }\`.
- On any error, roll back and rethrow.`,
    starter: S('receivePurchaseOrder(db, po, now)'),
    solution: `export function receivePurchaseOrder(db, po, now) {
  db.exec('BEGIN');
  try {
    if (db.prepare('SELECT 1 FROM stock_movements WHERE ref = ? LIMIT 1').get(po.ref)) {
      db.exec('COMMIT');
      return { ok: true, duplicate: true, received: 0 };
    }
    let received = 0;
    for (const line of po.lines) {
      db.prepare("INSERT INTO stock_movements(product_id, kind, qty, unit_cost_cents, ref, at) VALUES (?, 'receive', ?, ?, ?, ?)")
        .run(line.productId, line.qty, line.unitCostCents, po.ref, now);
      db.prepare('INSERT INTO stock_levels(product_id, on_hand) VALUES (?, ?) ON CONFLICT(product_id) DO UPDATE SET on_hand = on_hand + excluded.on_hand')
        .run(line.productId, line.qty);
      received += line.qty;
    }
    db.exec('COMMIT');
    return { ok: true, duplicate: false, received };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}`,
    tests: [
      t('receives once', `${has('receivePurchaseOrder')} ${BAL} stock(1, 5); const po = { ref: 'PO-100', lines: [{ productId: 1, qty: 50, unitCostCents: 240 }, { productId: 3, qty: 500, unitCostCents: 4 }] }; assert.deepStrictEqual(mod.receivePurchaseOrder(db, po, 9), { ok: true, duplicate: false, received: 550 }); assert.deepStrictEqual(lvl(1), { on_hand: 55, reserved: 0 }); assert.deepStrictEqual(lvl(3), { on_hand: 500, reserved: 0 }); assert.deepStrictEqual(mod.receivePurchaseOrder(db, po, 10), { ok: true, duplicate: true, received: 0 }); assert.equal(lvl(1).on_hand, 55); assert.equal(count('stock_movements', "ref = 'PO-100'"), 2);`),
      t('bad line rolls back the whole PO', `${has('receivePurchaseOrder')} ${BAL} assert.throws(() => mod.receivePurchaseOrder(db, { ref: 'PO-7', lines: [{ productId: 1, qty: 5, unitCostCents: 1 }, { productId: 99, qty: 5, unitCostCents: 1 }] }, 1)); assert.equal(count('stock_movements'), 0); assert.equal(lvl(1), null); ${USABLE} assert.equal(mod.receivePurchaseOrder(db, { ref: 'PO-7', lines: [{ productId: 1, qty: 5, unitCostCents: 1 }] }, 2).received, 5);`),
      t('ledger rows carry ref, cost and time; a new ref receives again', `${has('receivePurchaseOrder')} ${BAL} assert.deepStrictEqual(mod.receivePurchaseOrder(db, { ref: 'PO-1', lines: [{ productId: 2, qty: 3, unitCostCents: 1100 }] }, 7), { ok: true, duplicate: false, received: 3 }); assert.deepStrictEqual(mod.receivePurchaseOrder(db, { ref: 'PO-2', lines: [{ productId: 2, qty: 4, unitCostCents: 1150 }] }, 8), { ok: true, duplicate: false, received: 4 }); assert.deepStrictEqual(lvl(2), { on_hand: 7, reserved: 0 }); assert.deepStrictEqual(plain(db.prepare('SELECT product_id, kind, qty, unit_cost_cents, ref, at FROM stock_movements ORDER BY id').all()), [{ product_id: 2, kind: 'receive', qty: 3, unit_cost_cents: 1100, ref: 'PO-1', at: 7 }, { product_id: 2, kind: 'receive', qty: 4, unit_cost_cents: 1150, ref: 'PO-2', at: 8 }]);`),
    ],
    hints: ['Check the ref inside the transaction, before writing.', '`ON CONFLICT(product_id) DO UPDATE SET on_hand = on_hand + excluded.on_hand` adds to an existing balance.'],
    explanation: 'The purchase order number is a natural idempotency key: scanning the same delivery twice must not double the stock. A failed PO leaves no ref behind, so retrying after fixing the bad line works normally.',
    skills: ['idempotency', 'sql-transactions'],
    reviewOf: ref(M, 'balances', 'apply-batch'),
  }),
]);

export default module_(M, 'Stock Movements Ledger', [movements, balances]);
