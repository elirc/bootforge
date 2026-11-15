import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, ref, S, has, P, INV, USABLE } from './_inv.mjs';

const M = 'reservations';

const RES_DOC = [
  '```sql',
  'CREATE TABLE reservations(',
  '  id         INTEGER PRIMARY KEY,',
  '  order_ref  TEXT NOT NULL,',
  '  product_id INTEGER NOT NULL REFERENCES products(id),',
  '  qty        INTEGER NOT NULL CHECK(qty > 0),',
  "  status     TEXT NOT NULL DEFAULT 'held'",
  "             CHECK(status IN ('held','fulfilled','released','expired')),",
  '  expires_at INTEGER NOT NULL,',
  '  created_at INTEGER NOT NULL,',
  '  UNIQUE(order_ref, product_id)',
  ');',
  '```',
].join('\n');

const RESERVE_SQL = "'UPDATE stock_levels SET reserved = reserved + ? WHERE product_id = ? AND on_hand - reserved >= ?'";

// ---------- Lesson 1: reserving ----------

const reserving = lesson('reserving', 'Available to Promise', `
## Promising stock you actually have

When a customer checks out, the shop must set units aside **before** payment completes, or two customers can buy the last widget. That set-aside is a **reservation**. The number you can still promise is:

\`\`\`
available to promise = on_hand - reserved
\`\`\`

The \`stock_levels.reserved\` column from the last module holds the running total, and a \`reservations\` table records each hold:

${RES_DOC}

\`UNIQUE(order_ref, product_id)\` means one hold per product per order, which later makes retries safe. \`expires_at\` lets abandoned carts give their stock back.

### The race you must not write

The obvious code reads the level, checks it in JavaScript, then writes. Between the read and the write, another request can reserve the same units. Both checks pass, both writes land, and the shop has promised stock it does not have. With the table's \`CHECK(reserved <= on_hand)\` the second write at least fails loudly, but the customer gets a crash instead of a clean "out of stock".

### Worked example: an atomic reserve

\`\`\`js
db.exec('BEGIN');
const r = db.prepare(
  'UPDATE stock_levels SET reserved = reserved + ? WHERE product_id = ? AND on_hand - reserved >= ?'
).run(qty, productId, qty);
if (r.changes === 0) { db.exec('ROLLBACK'); return { ok: false, error: 'insufficient_stock' }; }
const id = db.prepare('INSERT INTO reservations(order_ref, product_id, qty, expires_at, created_at) VALUES (?, ?, ?, ?, ?)')
  .run(orderRef, productId, qty, now + ttlMs, now).lastInsertRowid;
db.exec('COMMIT');
\`\`\`

The availability check lives in the UPDATE's \`WHERE\` clause, so checking and reserving are one step. \`changes === 0\` means "not enough free stock" (or no balance row). The reservation row is written in the same transaction, so the total in \`stock_levels.reserved\` always equals the sum of held reservations.

### Common mistakes

- Check-then-act: \`SELECT\`, compare in JavaScript, then an unconditional \`UPDATE\`.
- Updating \`reserved\` without inserting the reservation row (or the reverse), so the two drift apart.
- Counting expired holds as still reserved, so abandoned carts block real customers.
- Reserving multi-line orders line by line without a transaction, leaving half an order held after a failure.
`, [
  quiz({
    slug: 'quiz-atp',
    prompt: 'A product has `on_hand = 12` and `reserved = 9`. A new order asks for 4. What should happen?',
    options: [
      'Refuse: only 3 units are available to promise',
      'Accept: 12 units are on the shelf',
      'Accept and set reserved to 13',
      'Refuse: reserved must be 0 before new orders come in',
    ],
    answer: 0,
    hints: ['Available to promise = on_hand - reserved.'],
    explanation: 'Nine of the twelve units are already promised to other orders. Promising four more would oversell by one, which the table CHECK would also reject.',
  }),
  outputEx({
    slug: 'output-check-then-act',
    prompt: 'Two checkouts each read the stock level, then act later. Predict the output.',
    code: code`
      const level = { onHand: 5, reserved: 0 };
      const checkThenReserve = (qty) => {
        const free = level.onHand - level.reserved; // read now
        return () => {                               // act later
          if (free >= qty) { level.reserved += qty; return 'ok'; }
          return 'no';
        };
      };
      const a = checkThenReserve(4);
      const b = checkThenReserve(3);
      console.log(a(), b());
      console.log(level.reserved, level.onHand - level.reserved);
    `,
    hints: ['Both reads happen before either write.'],
    explanation: 'Both checks saw 5 free units, so both reservations went through: 7 reserved against 5 on hand, and "available" is -2. This is the check-then-act race; the atomic conditional UPDATE closes it.',
    skills: ['async-control-flow'],
  }),
  stepsEx({
    slug: 'worked-atomic-reserve',
    title: 'From race to atomic reserve',
    prompt: 'Goal: reserve 3 units for order `SO-9` without any chance of overselling, and record the hold.',
    steps: [
      { text: 'State: `on_hand = 10, reserved = 8`. Racy version: read `free = 2`, compare in JS, then `UPDATE ... SET reserved = reserved + 3`.',
        question: 'Where should the "enough free stock?" rule live instead?', options: ['In the UPDATE\'s WHERE clause', 'In a second SELECT after the update', 'In the reservations table CHECK'], answer: 0 },
      { text: 'Put the rule in the write itself:\n\n```sql\nUPDATE stock_levels SET reserved = reserved + ?\nWHERE product_id = ? AND on_hand - reserved >= ?\n```\n\nbinding `qty` for the first and last placeholder.',
        question: 'For this request (`qty = 3`, free = 2), what does `run()` return as `changes`?', options: ['0', '1', '3'], answer: 0 },
      { text: '`10 - 8 >= 3` is false, so no row matches and `changes` is 0. The code rolls back and answers `insufficient_stock` with `available: 2`. Now a request for 2.',
        question: 'After the UPDATE succeeds, what else must happen before COMMIT?', options: ['Insert the reservation row with expires_at = now + ttl', 'Insert a ship movement for the reserved units right away', 'Nothing'], answer: 0 },
      { text: 'The reservation row records who holds what and until when. Without it, the 2 units would stay reserved forever with nobody able to release them. Stock does not leave the shelf yet, so there is no movement: that happens at fulfillment.' },
    ],
    hints: ['Check and write must be one statement.'],
    explanation: 'The conditional UPDATE turns "check, then reserve" into one atomic step, and the transaction ties the total (`stock_levels.reserved`) to its details (`reservations`). No ledger movement is written, because a reservation is a promise, not a physical change.',
    skills: ['sql-transactions'],
  }),
  fnEx({
    slug: 'can-fulfill',
    title: 'Can we fill this order?',
    prompt: 'Export `canFulfill(levels, lines)`. `levels` maps product id to `{ onHand, reserved }`; `lines` is `[{ productId, qty }]` and may repeat a product (merge them). Return `{ ok: true }` if every product has enough available (`onHand - reserved`), else `{ ok: false, short: [{ productId, requested, available }] }` for the short products, ordered by product id. Unknown products have 0 available.',
    fn: 'canFulfill',
    starter: S('canFulfill(levels, lines)'),
    solution: `export function canFulfill(levels, lines) {
  const wanted = new Map();
  for (const l of lines) wanted.set(l.productId, (wanted.get(l.productId) ?? 0) + l.qty);
  const short = [];
  for (const [productId, requested] of [...wanted].sort((a, b) => a[0] - b[0])) {
    const lv = levels[productId];
    const available = lv ? lv.onHand - lv.reserved : 0;
    if (requested > available) short.push({ productId, requested, available });
  }
  return short.length ? { ok: false, short } : { ok: true };
}`,
    cases: [
      { args: [{ 1: { onHand: 10, reserved: 2 }, 2: { onHand: 5, reserved: 5 } }, [{ productId: 1, qty: 8 }]], expect: { ok: true } },
      { args: [{ 1: { onHand: 10, reserved: 2 }, 2: { onHand: 5, reserved: 5 } }, [{ productId: 2, qty: 1 }, { productId: 1, qty: 5 }, { productId: 1, qty: 4 }]], expect: { ok: false, short: [{ productId: 1, requested: 9, available: 8 }, { productId: 2, requested: 1, available: 0 }] } },
      { args: [{}, [{ productId: 7, qty: 1 }]], expect: { ok: false, short: [{ productId: 7, requested: 1, available: 0 }] } },
    ],
    hints: ['Merge lines with a Map first.', 'Sort the merged entries by product id.'],
    explanation: 'Merging first matters: two lines of 5 and 4 are a request for 9, and checking them separately against 8 available would wrongly pass. This pure check is useful for showing the customer what is short; the database write still has to re-check atomically.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'create-reservations-table',
    title: 'Create the reservations table',
    prompt: 'Export `createReservationsTable(db)`. Create `reservations` as in the lesson: `id`; `order_ref` text required; `product_id` required, references `products(id)`; `qty` integer > 0; `status` text required, default `\'held\'`, one of held/fulfilled/released/expired; `expires_at` and `created_at` required integers; and one row per `(order_ref, product_id)`.',
    starter: S('createReservationsTable(db)'),
    solution: `export function createReservationsTable(db) {
  db.exec(\`CREATE TABLE reservations(
    id INTEGER PRIMARY KEY,
    order_ref TEXT NOT NULL,
    product_id INTEGER NOT NULL REFERENCES products(id),
    qty INTEGER NOT NULL CHECK(qty > 0),
    status TEXT NOT NULL DEFAULT 'held' CHECK(status IN ('held','fulfilled','released','expired')),
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    UNIQUE(order_ref, product_id)
  )\`);
}`,
    tests: [
      t('defaults to held', `${has('createReservationsTable')} ${P(['reservations'])} mod.createReservationsTable(db); db.exec("INSERT INTO reservations(order_ref, product_id, qty, expires_at, created_at) VALUES ('SO-1', 1, 2, 100, 1)"); assert.equal(db.prepare('SELECT status FROM reservations').get().status, 'held');`),
      t('constraints', `${has('createReservationsTable')} ${P(['reservations'])} mod.createReservationsTable(db); hold('SO-1', 1, 2); assert.throws(() => hold('SO-1', 1, 1)); hold('SO-1', 2, 1); hold('SO-2', 1, 1); assert.throws(() => hold('SO-3', 1, 0)); assert.throws(() => hold('SO-4', 99, 1)); assert.throws(() => hold('SO-5', 1, 1, 100, 'lost')); assert.throws(() => db.exec("INSERT INTO reservations(order_ref, product_id, qty, created_at) VALUES ('SO-6', 1, 1, 1)"));`),
      t('every status is allowed and order_ref is required', `${has('createReservationsTable')} ${P(['reservations'])} mod.createReservationsTable(db); hold('SO-1', 1, 1, 100, 'fulfilled'); hold('SO-2', 1, 1, 100, 'released'); hold('SO-3', 1, 1, 100, 'expired'); assert.equal(count('reservations'), 3); assert.throws(() => db.exec('INSERT INTO reservations(product_id, qty, expires_at, created_at) VALUES (1, 1, 1, 1)')); assert.throws(() => db.exec("INSERT INTO reservations(order_ref, product_id, qty, expires_at) VALUES ('SO-9', 1, 1, 1)")); assert.throws(() => hold('SO-4', 1, -2));`),
    ],
    hints: ['The pair uniqueness is a table constraint: `UNIQUE(order_ref, product_id)`.', "Put `DEFAULT 'held'` and the `CHECK(status IN (...))` on the status column, and mark `order_ref`, `expires_at` and `created_at` `NOT NULL`."],
    explanation: 'The composite unique key is what will make retries safe: the same order cannot hold the same product twice. The status CHECK limits the lifecycle to four known states.',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'reserve',
    title: 'Reserve stock',
    prompt: `Export \`reserve(db, { orderRef, productId, qty, now, ttlMs })\`.

- \`qty\` must be a positive integer, else \`{ ok: false, error: 'invalid_qty' }\`.
- In one transaction, increase \`stock_levels.reserved\` with a conditional UPDATE that only applies if \`on_hand - reserved >= qty\`. If it does not apply, roll back and return \`{ ok: false, error: 'insufficient_stock', available }\` (\`available\` = on_hand - reserved, or 0 without a balance row).
- Insert a \`held\` reservation with \`expires_at = now + ttlMs\` and \`created_at = now\`, and return \`{ ok: true, id }\`.`,
    starter: S('reserve(db, { orderRef, productId, qty, now, ttlMs })'),
    solution: `export function reserve(db, { orderRef, productId, qty, now, ttlMs }) {
  if (!Number.isInteger(qty) || qty <= 0) return { ok: false, error: 'invalid_qty' };
  db.exec('BEGIN');
  try {
    const r = db.prepare(${RESERVE_SQL}).run(qty, productId, qty);
    if (r.changes === 0) {
      const lv = db.prepare('SELECT on_hand - reserved AS free FROM stock_levels WHERE product_id = ?').get(productId);
      db.exec('ROLLBACK');
      return { ok: false, error: 'insufficient_stock', available: lv ? lv.free : 0 };
    }
    const id = Number(db.prepare('INSERT INTO reservations(order_ref, product_id, qty, expires_at, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(orderRef, productId, qty, now + ttlMs, now).lastInsertRowid);
    db.exec('COMMIT');
    return { ok: true, id };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}`,
    tests: [
      t('reserves and records the hold', `${has('reserve')} ${INV} stock(1, 10); assert.deepStrictEqual(mod.reserve(db, { orderRef: 'SO-1', productId: 1, qty: 4, now: 100, ttlMs: 900 }), { ok: true, id: 1 }); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 4 }); assert.deepStrictEqual(plain(db.prepare('SELECT order_ref, product_id, qty, status, expires_at, created_at FROM reservations').get()), { order_ref: 'SO-1', product_id: 1, qty: 4, status: 'held', expires_at: 1000, created_at: 100 });`),
      t('refuses beyond available', `${has('reserve')} ${INV} stock(1, 10, 8); assert.deepStrictEqual(mod.reserve(db, { orderRef: 'SO-2', productId: 1, qty: 3, now: 1, ttlMs: 10 }), { ok: false, error: 'insufficient_stock', available: 2 }); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 8 }); assert.equal(count('reservations'), 0); ${USABLE} assert.equal(mod.reserve(db, { orderRef: 'SO-2', productId: 1, qty: 2, now: 1, ttlMs: 10 }).ok, true);`),
      t('no balance row and invalid qty', `${has('reserve')} ${INV} assert.deepStrictEqual(mod.reserve(db, { orderRef: 'SO-3', productId: 3, qty: 1, now: 1, ttlMs: 10 }), { ok: false, error: 'insufficient_stock', available: 0 }); assert.deepStrictEqual(mod.reserve(db, { orderRef: 'SO-3', productId: 3, qty: 0, now: 1, ttlMs: 10 }), { ok: false, error: 'invalid_qty' }); assert.deepStrictEqual(mod.reserve(db, { orderRef: 'SO-3', productId: 3, qty: 1.5, now: 1, ttlMs: 10 }), { ok: false, error: 'invalid_qty' }); ${USABLE}`),
      t('two orders cannot share the last units', `${has('reserve')} ${INV} stock(2, 5); const a = mod.reserve(db, { orderRef: 'A', productId: 2, qty: 4, now: 1, ttlMs: 10 }); const b = mod.reserve(db, { orderRef: 'B', productId: 2, qty: 3, now: 1, ttlMs: 10 }); assert.equal(a.ok, true); assert.deepStrictEqual(b, { ok: false, error: 'insufficient_stock', available: 1 });`),
    ],
    hints: ['Bind `qty` twice: once to add, once in the WHERE check.', 'Read the free amount for the error before rolling back.'],
    explanation: 'The conditional UPDATE is the whole oversell defense: whichever request runs second simply matches no row. The hold row is inserted in the same transaction, so the reserved total and the list of holds can never disagree.',
    skills: ['sql-transactions'],
  }),
  codeEx({
    slug: 'reserve-idempotent',
    title: 'Retry-safe reserve',
    prompt: `Checkout requests get retried when a network hiccups. Export \`reserveIdempotent(db, { orderRef, productId, qty, now, ttlMs })\`, same rules as \`reserve\`, plus:

- If a reservation for \`(orderRef, productId)\` already exists (any status) with the **same** \`qty\`, return \`{ ok: true, id, duplicate: true }\` without changing anything.
- If it exists with a **different** \`qty\`, return \`{ ok: false, error: 'idempotency_conflict' }\`.
- A new reservation returns \`{ ok: true, id, duplicate: false }\`.

Do the lookup inside the transaction.`,
    starter: S('reserveIdempotent(db, { orderRef, productId, qty, now, ttlMs })'),
    solution: `export function reserveIdempotent(db, { orderRef, productId, qty, now, ttlMs }) {
  if (!Number.isInteger(qty) || qty <= 0) return { ok: false, error: 'invalid_qty' };
  db.exec('BEGIN');
  try {
    const existing = db.prepare('SELECT id, qty FROM reservations WHERE order_ref = ? AND product_id = ?').get(orderRef, productId);
    if (existing) {
      db.exec('ROLLBACK');
      return existing.qty === qty ? { ok: true, id: existing.id, duplicate: true } : { ok: false, error: 'idempotency_conflict' };
    }
    const r = db.prepare(${RESERVE_SQL}).run(qty, productId, qty);
    if (r.changes === 0) {
      const lv = db.prepare('SELECT on_hand - reserved AS free FROM stock_levels WHERE product_id = ?').get(productId);
      db.exec('ROLLBACK');
      return { ok: false, error: 'insufficient_stock', available: lv ? lv.free : 0 };
    }
    const id = Number(db.prepare('INSERT INTO reservations(order_ref, product_id, qty, expires_at, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(orderRef, productId, qty, now + ttlMs, now).lastInsertRowid);
    db.exec('COMMIT');
    return { ok: true, id, duplicate: false };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}`,
    tests: [
      t('a retry does not double-reserve', `${has('reserveIdempotent')} ${INV} stock(1, 10); const req = { orderRef: 'SO-1', productId: 1, qty: 4, now: 1, ttlMs: 100 }; assert.deepStrictEqual(mod.reserveIdempotent(db, req), { ok: true, id: 1, duplicate: false }); assert.deepStrictEqual(mod.reserveIdempotent(db, { ...req, now: 50 }), { ok: true, id: 1, duplicate: true }); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 4 }); assert.equal(count('reservations'), 1);`),
      t('different qty is a conflict', `${has('reserveIdempotent')} ${INV} stock(1, 10); mod.reserveIdempotent(db, { orderRef: 'SO-1', productId: 1, qty: 4, now: 1, ttlMs: 100 }); assert.deepStrictEqual(mod.reserveIdempotent(db, { orderRef: 'SO-1', productId: 1, qty: 5, now: 2, ttlMs: 100 }), { ok: false, error: 'idempotency_conflict' }); assert.equal(lvl(1).reserved, 4); ${USABLE}`),
      t('finished reservations still count as the same request', `${has('reserveIdempotent')} ${INV} stock(1, 10); hold('SO-9', 1, 2, 100, 'fulfilled'); assert.deepStrictEqual(mod.reserveIdempotent(db, { orderRef: 'SO-9', productId: 1, qty: 2, now: 1, ttlMs: 100 }), { ok: true, id: 1, duplicate: true }); assert.equal(lvl(1).reserved, 0);`),
      t('still refuses oversell', `${has('reserveIdempotent')} ${INV} stock(2, 3, 3); assert.deepStrictEqual(mod.reserveIdempotent(db, { orderRef: 'SO-2', productId: 2, qty: 1, now: 1, ttlMs: 100 }), { ok: false, error: 'insufficient_stock', available: 0 });`),
    ],
    hints: ['Look up `(order_ref, product_id)` first, inside the transaction.', 'A duplicate must not touch `stock_levels`.'],
    explanation: 'The pair `(orderRef, productId)` acts as an idempotency key, and the table\'s UNIQUE constraint backs it up. Comparing the quantity catches a client that reuses an order ref for a different request, which should be an error rather than a silent success.',
    skills: ['idempotency', 'sql-transactions'],
  }),
  parsonsEx({
    slug: 'parsons-reserve',
    title: 'The atomic reserve',
    prompt: 'Arrange the lines into the core of `reserve`. The availability check must happen inside the write.',
    lines: [
      "db.exec('BEGIN');",
      'const r = reserveStmt.run(qty, productId, qty); // ... AND on_hand - reserved >= ?',
      'if (r.changes === 0) {',
      "  db.exec('ROLLBACK');",
      "  return { ok: false, error: 'insufficient_stock' };",
      '}',
      'const id = insertHold.run(orderRef, productId, qty, now + ttlMs, now).lastInsertRowid;',
      "db.exec('COMMIT');",
      'return { ok: true, id: Number(id) };',
    ],
    distractors: ['if (level.on_hand - level.reserved < qty) return { ok: false };'],
    hints: ['The write itself decides; there is no separate read.'],
    explanation: 'BEGIN, conditional UPDATE, branch on `changes`, insert the hold, COMMIT. The distractor is the check-then-act pattern: it relies on a value read earlier, which another request may already have changed.',
  }),
  spotEx({
    slug: 'spot-expired-holds',
    title: 'Abandoned carts block sales',
    prompt: 'Customers see "out of stock" for a product, but every hold on it expired an hour ago (the cart was abandoned and the sweeper has not run yet). `availableToPromise(db, 1, now)` returns 0 instead of 6. Click the faulty line.',
    code: code`
      function availableToPromise(db, productId, now) {
        const onHand = db.prepare('SELECT on_hand FROM stock_levels WHERE product_id = ?').get(productId)?.on_hand ?? 0;
        const held = db.prepare("SELECT COALESCE(SUM(qty), 0) AS n FROM reservations WHERE product_id = ? AND status = 'held'").get(productId).n;
        return Math.max(0, onHand - held);
      }`,
    bugLines: [3],
    hints: ['Which holds should still count at time `now`?'],
    explanation: 'Line 3 counts every `held` row, including ones whose `expires_at` has passed. Add `AND expires_at > ?` and bind `now`, so a hold stops blocking sales the moment it expires, even before the sweeper flips its status.',
    skills: ['debugging'],
  }),
  fillEx({
    slug: 'fill-reserve',
    title: 'Reserve statement',
    prompt: 'Complete the conditional reserve, its result check, and the expiry time.',
    template: "const r = db.prepare('UPDATE stock_levels SET reserved = reserved + ? WHERE product_id = ? AND on_hand ___ reserved >= ?').run(qty, productId, qty);\nif (r.___ === 0) return rollbackWith('insufficient_stock');\ninsertHold.run(orderRef, productId, qty, now ___ ttlMs, now);",
    blanks: [['-'], ['changes'], ['+']],
    hints: ['Free stock is on hand minus reserved.'],
    explanation: '`on_hand - reserved >= ?` is the free-stock test inside the write; `changes` reports whether it matched; the hold expires `ttlMs` after `now`.',
    skills: ['sql-transactions'],
  }),
  codeEx({
    slug: 'available-to-promise',
    title: 'Available to promise, honestly',
    prompt: 'Export `availableToPromise(db, productId, now)`. Return `on_hand` from `stock_levels` (0 without a row) minus the total `qty` of this product\'s reservations that are `held` **and** not yet expired (`expires_at > now`), never below 0. This reads the reservation rows directly, so it is correct even before expired holds are swept.',
    starter: S('availableToPromise(db, productId, now)'),
    solution: `export function availableToPromise(db, productId, now) {
  const onHand = db.prepare('SELECT on_hand FROM stock_levels WHERE product_id = ?').get(productId)?.on_hand ?? 0;
  const held = db.prepare("SELECT COALESCE(SUM(qty), 0) AS n FROM reservations WHERE product_id = ? AND status = 'held' AND expires_at > ?").get(productId, now).n;
  return Math.max(0, onHand - held);
}`,
    tests: [
      t('ignores expired and finished holds', `${has('availableToPromise')} ${INV} stock(1, 10, 9); hold('A', 1, 4, 500); hold('B', 1, 3, 100); hold('C', 1, 2, 500, 'fulfilled'); hold('D', 1, 2, 500); assert.equal(mod.availableToPromise(db, 1, 200), 4); assert.equal(mod.availableToPromise(db, 1, 50), 1); assert.equal(mod.availableToPromise(db, 1, 500), 10);`),
      t('no balance row', `${has('availableToPromise')} ${INV} assert.equal(mod.availableToPromise(db, 3, 1), 0);`),
      t('expiry is strict, other products ignored, floor at 0', `${has('availableToPromise')} ${INV} setLevel(2, 6); hold('A', 2, 2, 10); hold('B', 1, 4, 500); assert.equal(mod.availableToPromise(db, 2, 10), 6); assert.equal(mod.availableToPromise(db, 2, 9), 4); hold('C', 2, 9, 500); assert.equal(mod.availableToPromise(db, 2, 9), 0);`),
    ],
    hints: ['Two queries: on hand, then the sum of live holds.', 'The expiry test is strict: a hold expiring at exactly `now` no longer counts.'],
    explanation: 'The cached `reserved` total only drops when the sweeper runs. Reading live holds directly gives customers the true number in between. Both views have a place: the cache for the fast guarded write, this query for display and for verifying the cache.',
    skills: ['sql-aggregation'],
  }),
  codeEx({
    slug: 'reserve-order',
    title: 'Challenge: reserve a whole order',
    difficulty: 3,
    prompt: `Export \`reserveOrder(db, orderRef, lines, now, ttlMs)\`. \`lines\` is \`[{ productId, qty }]\`.

1. Every \`qty\` must be a positive integer, else \`{ ok: false, error: 'invalid_qty' }\`.
2. Merge lines for the same product and process products in ascending id order.
3. In one transaction: if this \`orderRef\` already has reservations, change nothing and return \`{ ok: true, duplicate: true, ids }\` (existing ids, ascending).
4. Otherwise reserve each product with the conditional UPDATE and insert its hold (\`expires_at = now + ttlMs\`). If any product is short, roll back **everything** and return \`{ ok: false, error: 'insufficient_stock', productId, available }\`.
5. Success: \`{ ok: true, duplicate: false, ids }\` in product order.`,
    starter: S('reserveOrder(db, orderRef, lines, now, ttlMs)'),
    solution: `export function reserveOrder(db, orderRef, lines, now, ttlMs) {
  if (lines.some((l) => !Number.isInteger(l.qty) || l.qty <= 0)) return { ok: false, error: 'invalid_qty' };
  const merged = new Map();
  for (const l of lines) merged.set(l.productId, (merged.get(l.productId) ?? 0) + l.qty);
  const items = [...merged].sort((a, b) => a[0] - b[0]);
  const bump = db.prepare(${RESERVE_SQL});
  const insert = db.prepare('INSERT INTO reservations(order_ref, product_id, qty, expires_at, created_at) VALUES (?, ?, ?, ?, ?)');
  db.exec('BEGIN');
  try {
    const existing = db.prepare('SELECT id FROM reservations WHERE order_ref = ? ORDER BY id').all(orderRef).map((r) => r.id);
    if (existing.length) {
      db.exec('ROLLBACK');
      return { ok: true, duplicate: true, ids: existing };
    }
    const ids = [];
    for (const [productId, qty] of items) {
      if (bump.run(qty, productId, qty).changes === 0) {
        const lv = db.prepare('SELECT on_hand - reserved AS free FROM stock_levels WHERE product_id = ?').get(productId);
        db.exec('ROLLBACK');
        return { ok: false, error: 'insufficient_stock', productId, available: lv ? lv.free : 0 };
      }
      ids.push(Number(insert.run(orderRef, productId, qty, now + ttlMs, now).lastInsertRowid));
    }
    db.exec('COMMIT');
    return { ok: true, duplicate: false, ids };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}`,
    tests: [
      t('reserves merged lines in product order', `${has('reserveOrder')} ${INV} stock(1, 10); stock(2, 5); const r = mod.reserveOrder(db, 'SO-1', [{ productId: 2, qty: 2 }, { productId: 1, qty: 3 }, { productId: 1, qty: 4 }], 10, 60); assert.deepStrictEqual(r, { ok: true, duplicate: false, ids: [1, 2] }); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 7 }); assert.deepStrictEqual(lvl(2), { on_hand: 5, reserved: 2 }); assert.deepStrictEqual(plain(db.prepare('SELECT product_id, qty, expires_at FROM reservations ORDER BY id').all()), [{ product_id: 1, qty: 7, expires_at: 70 }, { product_id: 2, qty: 2, expires_at: 70 }]);`),
      t('one short line rolls back the order', `${has('reserveOrder')} ${INV} stock(1, 10); stock(2, 5, 4); const r = mod.reserveOrder(db, 'SO-2', [{ productId: 1, qty: 3 }, { productId: 2, qty: 2 }], 1, 60); assert.deepStrictEqual(r, { ok: false, error: 'insufficient_stock', productId: 2, available: 1 }); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 0 }); assert.equal(count('reservations'), 0); ${USABLE}`),
      t('retry returns the existing holds', `${has('reserveOrder')} ${INV} stock(1, 10); stock(3, 500); mod.reserveOrder(db, 'SO-3', [{ productId: 3, qty: 100 }, { productId: 1, qty: 1 }], 1, 60); assert.deepStrictEqual(mod.reserveOrder(db, 'SO-3', [{ productId: 3, qty: 100 }, { productId: 1, qty: 1 }], 5, 60), { ok: true, duplicate: true, ids: [1, 2] }); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 1 }); assert.deepStrictEqual(lvl(3), { on_hand: 500, reserved: 100 });`),
      t('invalid qty', `${has('reserveOrder')} ${INV} stock(1, 10); assert.deepStrictEqual(mod.reserveOrder(db, 'SO-4', [{ productId: 1, qty: 1 }, { productId: 1, qty: -1 }], 1, 60), { ok: false, error: 'invalid_qty' }); assert.equal(lvl(1).reserved, 0);`),
      t('edge: a zero quantity is not a positive integer', `${has('reserveOrder')} ${INV} stock(1, 10); assert.deepStrictEqual(mod.reserveOrder(db, 'SO-5', [{ productId: 1, qty: 2 }, { productId: 1, qty: 0 }], 1, 60), { ok: false, error: 'invalid_qty' }); assert.equal(lvl(1).reserved, 0); assert.equal(count('reservations'), 0);`),
    ],
    hints: ['Validate and merge before opening the transaction.', 'Check for existing reservations of the order first, inside the transaction.', 'Any short product: ROLLBACK and return, so earlier lines are undone too.'],
    explanation: 'This combines everything in the lesson: merged lines (so 3 + 4 is checked as 7), atomic per-product reservations, all-or-nothing rollback, and the order ref as an idempotency key. Processing products in a fixed order is a habit from multi-connection databases, where it prevents two orders from deadlocking each other.',
    skills: ['sql-transactions', 'idempotency'],
  }),
  codeEx({
    slug: 'reserve-with-backorder',
    title: 'Reserve what you can',
    prompt: `Some shops accept partial orders. Export \`reserveWithBackorder(db, { orderRef, productId, qty, now, ttlMs })\`. In one transaction, reserve \`min(qty, available)\` units (available = on_hand - reserved, 0 without a row) and record the rest as backordered.

- If at least one unit is reserved, insert a \`held\` reservation for that amount and return \`{ reserved, backordered, id }\`.
- If none are available, insert nothing and return \`{ reserved: 0, backordered: qty, id: null }\`.`,
    starter: S('reserveWithBackorder(db, { orderRef, productId, qty, now, ttlMs })'),
    solution: `export function reserveWithBackorder(db, { orderRef, productId, qty, now, ttlMs }) {
  db.exec('BEGIN');
  try {
    const lv = db.prepare('SELECT on_hand - reserved AS free FROM stock_levels WHERE product_id = ?').get(productId);
    const take = Math.min(qty, Math.max(0, lv ? lv.free : 0));
    if (take === 0) {
      db.exec('ROLLBACK');
      return { reserved: 0, backordered: qty, id: null };
    }
    db.prepare(${RESERVE_SQL}).run(take, productId, take);
    const id = Number(db.prepare('INSERT INTO reservations(order_ref, product_id, qty, expires_at, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(orderRef, productId, take, now + ttlMs, now).lastInsertRowid);
    db.exec('COMMIT');
    return { reserved: take, backordered: qty - take, id };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}`,
    tests: [
      t('partial reservation', `${has('reserveWithBackorder')} ${INV} stock(1, 10, 7); assert.deepStrictEqual(mod.reserveWithBackorder(db, { orderRef: 'SO-1', productId: 1, qty: 5, now: 1, ttlMs: 10 }), { reserved: 3, backordered: 2, id: 1 }); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 10 }); assert.equal(db.prepare('SELECT qty FROM reservations').get().qty, 3);`),
      t('full and empty', `${has('reserveWithBackorder')} ${INV} stock(2, 5); assert.deepStrictEqual(mod.reserveWithBackorder(db, { orderRef: 'SO-2', productId: 2, qty: 5, now: 1, ttlMs: 10 }), { reserved: 5, backordered: 0, id: 1 }); assert.deepStrictEqual(mod.reserveWithBackorder(db, { orderRef: 'SO-3', productId: 2, qty: 2, now: 1, ttlMs: 10 }), { reserved: 0, backordered: 2, id: null }); assert.deepStrictEqual(mod.reserveWithBackorder(db, { orderRef: 'SO-4', productId: 3, qty: 2, now: 1, ttlMs: 10 }), { reserved: 0, backordered: 2, id: null }); assert.equal(count('reservations'), 1); ${USABLE}`),
      t('the hold row records order, amount and expiry', `${has('reserveWithBackorder')} ${INV} stock(1, 4); assert.deepStrictEqual(mod.reserveWithBackorder(db, { orderRef: 'SO-9', productId: 1, qty: 10, now: 100, ttlMs: 50 }), { reserved: 4, backordered: 6, id: 1 }); assert.deepStrictEqual(plain(db.prepare('SELECT order_ref, product_id, qty, status, expires_at, created_at FROM reservations').get()), { order_ref: 'SO-9', product_id: 1, qty: 4, status: 'held', expires_at: 150, created_at: 100 }); assert.deepStrictEqual(lvl(1), { on_hand: 4, reserved: 4 }); ${USABLE}`),
    ],
    hints: ['Here the read and the write are in one transaction on one connection, so reading the free amount first is safe.', "Take `Math.min(qty, Math.max(0, free))`. If that is 0, roll back and insert nothing; otherwise add it to `reserved` and insert a hold with `expires_at = now + ttlMs`."],
    explanation: 'Within a single-connection transaction nothing can change between the read and the write, so computing `take` first is fine. The conditional UPDATE still documents the rule and would protect you if the code ever moved to a multi-connection database.',
    skills: ['sql-transactions'],
    reviewOf: ref(M, 'reserving', 'reserve-order'),
  }),
]);

// ---------- Lesson 2: fulfillment ----------

const fulfillment = lesson('fulfillment', 'Fulfill, Release & Expire', `
## Where every hold ends up

A reservation starts \`held\` and ends in exactly one of three states:

| event | new status | \`stock_levels\` change | ledger |
|---|---|---|---|
| **fulfill** (the order ships) | \`fulfilled\` | \`on_hand -= qty\`, \`reserved -= qty\` | a \`ship\` movement of \`-qty\` |
| **release** (order cancelled) | \`released\` | \`reserved -= qty\` | nothing |
| **expire** (cart abandoned) | \`expired\` | \`reserved -= qty\` | nothing |

Only \`held\` reservations can move. A finished reservation never changes again, which is what makes retries harmless: fulfilling an already-fulfilled reservation must not ship the goods twice.

### Worked example: fulfill one reservation

\`\`\`js
db.exec('BEGIN');
const res = db.prepare('SELECT * FROM reservations WHERE id = ?').get(id);
const r = db.prepare("UPDATE reservations SET status = 'fulfilled' WHERE id = ? AND status = 'held'").run(id);
if (r.changes === 0) { db.exec('ROLLBACK'); return { ok: false, error: 'not_held' }; }
db.prepare('UPDATE stock_levels SET on_hand = on_hand - ?, reserved = reserved - ? WHERE product_id = ?')
  .run(res.qty, res.qty, res.product_id);
db.prepare("INSERT INTO stock_movements(product_id, kind, qty, ref, at) VALUES (?, 'ship', ?, ?, ?)")
  .run(res.product_id, -res.qty, res.order_ref, now);
db.exec('COMMIT');
\`\`\`

The status update is guarded by \`AND status = 'held'\`, the same compare-and-set idea as the stock guard: if anything else already finished this reservation, \`changes\` is 0 and nothing else runs. The balance update moves units off the shelf **and** out of the reserved total in one statement, and the ship movement keeps the ledger in step, with the order ref for traceability.

### Expiry is a sweep

A background job (here, a function called with \`now\`) finds held reservations whose \`expires_at <= now\`, marks them expired, and gives their units back to \`available\`. It works in small batches so a big backlog does not hold one huge transaction.

### Common mistakes

- Decrementing \`on_hand\` but not \`reserved\` at fulfillment, so available stock drops twice.
- Releasing a reservation without the \`status = 'held'\` guard, so a double-click releases twice.
- Shipping an expired hold whose units may already be promised to someone else.
- Forgetting the ledger movement, so \`reconcile\` reports drift after every shipment.
`, [
  quiz({
    slug: 'quiz-fulfill-effects',
    prompt: 'A held reservation for 3 units is fulfilled. Which change to `stock_levels` is correct?',
    options: [
      'on_hand - 3 and reserved - 3',
      'on_hand - 3 only',
      'reserved - 3 only',
      'No change; only the ledger is updated',
    ],
    answer: 0,
    hints: ['The units leave the shelf, and they are no longer a promise.'],
    explanation: 'The goods physically leave (on_hand drops) and the promise is kept (reserved drops). Available, which is on_hand - reserved, stays the same, which is right: those units were never available to anyone else.',
  }),
  flashcard({
    slug: 'card-why-expire',
    front: 'Why do holds have an `expires_at`, and what does expiry do to stock?',
    back: 'Abandoned carts and failed payments would otherwise lock stock forever. Expiry marks the hold `expired` and subtracts its qty from `reserved`, making the units available again. Nothing physical moves, so no ledger row.',
    explanation: 'A TTL turns "someone might come back" into a bounded promise.',
  }),
  matchEx({
    slug: 'match-lifecycle',
    title: 'Reservation events',
    prompt: 'Match each event on a held reservation with what it does to the data.',
    pairs: [
      ['fulfill', 'on_hand and reserved both drop; a ship movement is written'],
      ['release', 'reserved drops; status becomes released'],
      ['expire', 'sweeper finds expires_at <= now; reserved drops'],
      ['fulfill twice (retry)', 'second call changes nothing'],
      ['reserve', 'reserved rises; a held row is inserted'],
    ],
    hints: ['Only fulfillment touches the ledger.'],
    explanation: 'Every event that ends a hold lowers `reserved`; only fulfillment also lowers `on_hand` and writes a movement. Retries are harmless because the status guard only matches `held` rows.',
  }),
  stepsEx({
    slug: 'worked-fulfill',
    title: 'Fulfilling a hold',
    prompt: 'Goal: ship reservation #12 (`SO-5`, product 1, qty 3) at time `now = 900`. State: `on_hand = 10, reserved = 3`, hold expires at 1000.',
    steps: [
      { text: 'First, load the reservation and check it: it must exist, be `held`, and not be expired.',
        question: 'At `now = 900` with `expires_at = 1000`, may it be fulfilled?', options: ['Yes', 'No, it is expired'], answer: 0 },
      { text: 'It is still live. Next, flip the status with a guard: `UPDATE reservations SET status = \'fulfilled\' WHERE id = ? AND status = \'held\'`.',
        question: 'A duplicate request runs right after this one commits. What does its guarded UPDATE report?', options: ['changes = 1', 'changes = 0'], answer: 1 },
      { text: 'The duplicate matches no row and stops, so nothing ships twice. For the real request, update the balance in one statement: `on_hand = on_hand - 3, reserved = reserved - 3`.',
        question: 'What are on_hand and reserved now?', options: ['7 and 0', '7 and 3', '10 and 0'], answer: 0 },
      { text: 'Finally write the ledger row `ship, -3, ref SO-5, at 900` and COMMIT. `reconcile` stays clean because the ledger sum dropped by 3 exactly when `on_hand` did.' },
    ],
    hints: ['Expiry is strict: expires_at must be greater than now.'],
    explanation: 'Validate, compare-and-set the status, update both balance columns together, write the movement, commit. Each step protects a different invariant: no double shipping, no double counting, and a ledger that matches the cache.',
    skills: ['sql-transactions'],
  }),
  fnEx({
    slug: 'next-reservation-status',
    title: 'The lifecycle table',
    prompt: 'Export `nextReservationStatus(status, event)`. From `held`: `fulfill` → `fulfilled`, `release` → `released`, `expire` → `expired`. Every other combination (including any event on a finished reservation, or unknown events) returns `null`.',
    fn: 'nextReservationStatus',
    starter: S('nextReservationStatus(status, event)'),
    solution: `const NEXT = { held: { fulfill: 'fulfilled', release: 'released', expire: 'expired' } };

export function nextReservationStatus(status, event) {
  return Object.hasOwn(NEXT, status) && Object.hasOwn(NEXT[status], event) ? NEXT[status][event] : null;
}`,
    cases: [
      { args: ['held', 'fulfill'], expect: 'fulfilled' },
      { args: ['held', 'release'], expect: 'released' },
      { args: ['held', 'expire'], expect: 'expired' },
      { args: ['fulfilled', 'release'], expect: null },
      { args: ['expired', 'fulfill'], expect: null },
      { args: ['held', 'ship'], expect: null },
      { args: ['held', 'toString'], expect: null },
    ],
    hints: ['A nested lookup table keeps the rules in one place.', 'Use `Object.hasOwn` so inherited names like `toString` do not match.'],
    explanation: 'Only `held` has outgoing transitions; the three end states are final. A data table makes the rule easy to read and to reuse in the database code, error messages, and UI buttons.',
    skills: ['reducers'],
  }),
  codeEx({
    slug: 'release',
    title: 'Release a hold',
    prompt: 'Export `release(db, reservationId)`. In one transaction, mark the reservation `released` only if it is `held` (guarded UPDATE), and subtract its `qty` from `stock_levels.reserved`. Return `\'released\'`, `\'not_held\'` (exists but finished), or `\'not_found\'`.',
    starter: S('release(db, reservationId)'),
    solution: `export function release(db, reservationId) {
  db.exec('BEGIN');
  try {
    const res = db.prepare('SELECT product_id, qty FROM reservations WHERE id = ?').get(reservationId);
    if (!res) { db.exec('ROLLBACK'); return 'not_found'; }
    const r = db.prepare("UPDATE reservations SET status = 'released' WHERE id = ? AND status = 'held'").run(reservationId);
    if (r.changes === 0) { db.exec('ROLLBACK'); return 'not_held'; }
    db.prepare('UPDATE stock_levels SET reserved = reserved - ? WHERE product_id = ?').run(res.qty, res.product_id);
    db.exec('COMMIT');
    return 'released';
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}`,
    tests: [
      t('releases once', `${has('release')} ${INV} stock(1, 10, 4); hold('SO-1', 1, 4); assert.equal(mod.release(db, 1), 'released'); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 0 }); assert.equal(db.prepare('SELECT status FROM reservations').get().status, 'released'); assert.equal(mod.release(db, 1), 'not_held'); assert.equal(lvl(1).reserved, 0);`),
      t('finished and missing', `${has('release')} ${INV} stock(1, 10, 0); hold('SO-1', 1, 4, 100, 'fulfilled'); assert.equal(mod.release(db, 1), 'not_held'); assert.equal(mod.release(db, 9), 'not_found'); ${USABLE}`),
      t('other holds untouched', `${has('release')} ${INV} stock(1, 10, 6); hold('A', 1, 4); hold('B', 1, 2); mod.release(db, 2); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 4 }); assert.equal(count('reservations', "status = 'held'"), 1);`),
    ],
    hints: ['Load the reservation first to know its qty and product.', 'Only touch `stock_levels` when the guarded UPDATE changed a row.'],
    explanation: 'The `status = \'held\'` guard makes release idempotent: a double-click or a retried request finds nothing to change, so `reserved` is decremented exactly once.',
    skills: ['idempotency', 'sql-transactions'],
  }),
  codeEx({
    slug: 'fulfill',
    title: 'Fulfill a hold',
    prompt: `Export \`fulfill(db, reservationId, now)\`. In one transaction:

- Missing → \`{ ok: false, error: 'not_found' }\`; not \`held\` → \`'not_held'\`; \`expires_at <= now\` → \`'expired'\` (leave it for the sweeper).
- Otherwise mark it \`fulfilled\` (guarded), subtract \`qty\` from both \`on_hand\` and \`reserved\`, insert a \`ship\` movement of \`-qty\` with \`ref = order_ref\` and \`at = now\`, and return \`{ ok: true, movementId }\`.`,
    starter: S('fulfill(db, reservationId, now)'),
    solution: `export function fulfill(db, reservationId, now) {
  db.exec('BEGIN');
  try {
    const res = db.prepare('SELECT * FROM reservations WHERE id = ?').get(reservationId);
    let error = null;
    if (!res) error = 'not_found';
    else if (res.status !== 'held') error = 'not_held';
    else if (res.expires_at <= now) error = 'expired';
    if (error) { db.exec('ROLLBACK'); return { ok: false, error }; }
    db.prepare("UPDATE reservations SET status = 'fulfilled' WHERE id = ? AND status = 'held'").run(reservationId);
    db.prepare('UPDATE stock_levels SET on_hand = on_hand - ?, reserved = reserved - ? WHERE product_id = ?').run(res.qty, res.qty, res.product_id);
    const movementId = Number(db.prepare("INSERT INTO stock_movements(product_id, kind, qty, ref, at) VALUES (?, 'ship', ?, ?, ?)")
      .run(res.product_id, -res.qty, res.order_ref, now).lastInsertRowid);
    db.exec('COMMIT');
    return { ok: true, movementId };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}`,
    tests: [
      t('ships and keeps the books straight', `${has('fulfill')} ${INV} stock(1, 10, 3); hold('SO-5', 1, 3, 1000); assert.deepStrictEqual(mod.fulfill(db, 1, 900), { ok: true, movementId: 2 }); assert.deepStrictEqual(lvl(1), { on_hand: 7, reserved: 0 }); assert.deepStrictEqual(plain(db.prepare('SELECT kind, qty, ref, at FROM stock_movements WHERE id = 2').get()), { kind: 'ship', qty: -3, ref: 'SO-5', at: 900 }); assert.equal(db.prepare('SELECT SUM(qty) AS n FROM stock_movements WHERE product_id = 1').get().n, 7);`),
      t('second call ships nothing', `${has('fulfill')} ${INV} stock(1, 10, 3); hold('SO-5', 1, 3, 1000); mod.fulfill(db, 1, 900); assert.deepStrictEqual(mod.fulfill(db, 1, 901), { ok: false, error: 'not_held' }); assert.deepStrictEqual(lvl(1), { on_hand: 7, reserved: 0 }); ${USABLE}`),
      t('expired and missing', `${has('fulfill')} ${INV} stock(1, 10, 3); hold('SO-5', 1, 3, 1000); assert.deepStrictEqual(mod.fulfill(db, 1, 1000), { ok: false, error: 'expired' }); assert.deepStrictEqual(mod.fulfill(db, 2, 1), { ok: false, error: 'not_found' }); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 3 }); assert.equal(count('stock_movements'), 1);`),
    ],
    hints: ['Decide the error first, roll back once.', 'One UPDATE can change both `on_hand` and `reserved`.'],
    explanation: 'Fulfillment is the only lifecycle event with a physical effect, so it is the only one that writes to the ledger. Updating both balance columns together keeps "available" unchanged, and the order ref on the movement links the shipment back to the order.',
    skills: ['sql-transactions'],
  }),
  codeEx({
    slug: 'expire-holds',
    title: 'The expiry sweeper',
    prompt: 'Export `expireHolds(db, now, limit = 100)`. Find up to `limit` `held` reservations with `expires_at <= now`, oldest expiry first (then by id). In one transaction, mark each `expired` and subtract its `qty` from `stock_levels.reserved`. Return the array of expired ids in that order.',
    starter: S('expireHolds(db, now, limit = 100)'),
    solution: `export function expireHolds(db, now, limit = 100) {
  const due = db.prepare("SELECT id, product_id, qty FROM reservations WHERE status = 'held' AND expires_at <= ? ORDER BY expires_at, id LIMIT ?").all(now, limit);
  const mark = db.prepare("UPDATE reservations SET status = 'expired' WHERE id = ? AND status = 'held'");
  const give = db.prepare('UPDATE stock_levels SET reserved = reserved - ? WHERE product_id = ?');
  const ids = [];
  db.exec('BEGIN');
  try {
    for (const r of due) {
      if (mark.run(r.id).changes === 1) {
        give.run(r.qty, r.product_id);
        ids.push(r.id);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return ids;
}`,
    tests: [
      t('expires due holds only', `${has('expireHolds')} ${INV} stock(1, 10, 9); stock(2, 5, 2); hold('A', 1, 4, 300); hold('B', 1, 3, 100); hold('C', 2, 2, 100); hold('D', 1, 2, 999); assert.deepStrictEqual(mod.expireHolds(db, 300), [2, 3, 1]); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 2 }); assert.deepStrictEqual(lvl(2), { on_hand: 5, reserved: 0 }); assert.deepStrictEqual(mod.expireHolds(db, 300), []);`),
      t('respects the batch limit', `${has('expireHolds')} ${INV} stock(1, 10, 3); hold('A', 1, 1, 30); hold('B', 1, 1, 10); hold('C', 1, 1, 20); assert.deepStrictEqual(mod.expireHolds(db, 100, 2), [2, 3]); assert.equal(lvl(1).reserved, 1); assert.deepStrictEqual(mod.expireHolds(db, 100, 2), [1]);`),
      t('ignores finished reservations', `${has('expireHolds')} ${INV} stock(1, 10, 0); hold('A', 1, 4, 10, 'fulfilled'); hold('B', 1, 4, 10, 'released'); assert.deepStrictEqual(mod.expireHolds(db, 100), []); assert.equal(lvl(1).reserved, 0);`),
    ],
    hints: ['Select the due holds with ORDER BY and LIMIT.', 'Use the same `status = \'held\'` guard when marking them.'],
    explanation: 'Small batches keep each transaction short, and the job can simply run again until it returns `[]`. The status guard means a hold fulfilled at the last second is never expired by a sweep that read it a moment earlier.',
    skills: ['background-jobs', 'sql-transactions'],
  }),
  parsonsEx({
    slug: 'parsons-fulfill',
    title: 'Fulfill in order',
    prompt: 'Arrange the core of `fulfill` after the reservation `res` has been loaded and checked.',
    lines: [
      "const r = markFulfilled.run(id); // ... WHERE id = ? AND status = 'held'",
      'if (r.changes === 0) {',
      "  db.exec('ROLLBACK');",
      "  return { ok: false, error: 'not_held' };",
      '}',
      'shipFromLevels.run(res.qty, res.qty, res.product_id); // on_hand -= ?, reserved -= ?',
      'insertShip.run(res.product_id, -res.qty, res.order_ref, now);',
      "db.exec('COMMIT');",
    ],
    distractors: ['shipFromLevels.run(res.qty, 0, res.product_id); // on_hand -= ?, reserved -= ?'],
    hints: ['The status guard decides whether anything else runs.'],
    explanation: 'The guarded status flip comes first, so a duplicate request stops before touching stock. Both balance columns drop by `qty`. The distractor leaves `reserved` unchanged, which would make available stock fall twice.',
  }),
  spotEx({
    slug: 'spot-double-drop',
    title: 'Available drops twice',
    prompt: 'A product has 10 on hand. Reserving 3 shows 7 available, which is right. After the order ships, it shows 4 available instead of 7, and a week later reservations fail with `CHECK constraint failed`. Click the faulty line.',
    code: code`
      function fulfill(db, id, now) {
        const res = db.prepare('SELECT * FROM reservations WHERE id = ?').get(id);
        db.exec('BEGIN');
        db.prepare("UPDATE reservations SET status = 'fulfilled' WHERE id = ? AND status = 'held'").run(id);
        db.prepare('UPDATE stock_levels SET on_hand = on_hand - ? WHERE product_id = ?').run(res.qty, res.product_id);
        db.prepare("INSERT INTO stock_movements(product_id, kind, qty, ref, at) VALUES (?, 'ship', ?, ?, ?)").run(res.product_id, -res.qty, res.order_ref, now);
        db.exec('COMMIT');
      }`,
    bugLines: [5],
    hints: ['After shipping, should those 3 units still count as reserved?'],
    explanation: 'Line 5 lowers `on_hand` but leaves `reserved` at 3, so available becomes 7 - 3 = 4: the shipped units are subtracted twice. Fix: `SET on_hand = on_hand - ?, reserved = reserved - ?`. (The function also ignores the guard\'s `changes`, a second problem a retry would expose.)',
    skills: ['debugging'],
  }),
  fillEx({
    slug: 'fill-release',
    title: 'Release statements',
    prompt: 'Complete the release so it only works on live holds and gives the units back.',
    template: "const r = db.prepare(\"UPDATE reservations SET status = 'released' WHERE id = ? AND status = '___'\").run(id);\nif (r.changes === 0) return 'not_held';\ndb.prepare('UPDATE stock_levels SET ___ = reserved - ? WHERE product_id = ?').run(res.qty, res.product_id);",
    blanks: [['held'], ['reserved']],
    hints: ['Which status may still change? Which column holds promises?'],
    explanation: 'Only `held` reservations can be released, and releasing gives the units back by lowering `reserved`. `on_hand` does not change because nothing left the shelf.',
    skills: ['idempotency'],
  }),
  codeEx({
    slug: 'partial-fulfill',
    title: 'Ship part of a hold',
    prompt: `The warehouse found only some of the units. Export \`partialFulfill(db, reservationId, qty, now)\`:

- Errors as in \`fulfill\` (\`not_found\`, \`not_held\`, \`expired\`), plus \`{ ok: false, error: 'invalid_qty' }\` unless \`qty\` is an integer from 1 to the reservation's qty.
- In one transaction: ship \`qty\` (\`on_hand -= qty\`, ship movement \`-qty\` with the order ref), release the rest (\`reserved\` drops by the **full** reserved qty), and mark the reservation \`fulfilled\` with its \`qty\` set to the shipped amount.
- Return \`{ ok: true, shipped: qty, released: <rest> }\`.`,
    starter: S('partialFulfill(db, reservationId, qty, now)'),
    solution: `export function partialFulfill(db, reservationId, qty, now) {
  db.exec('BEGIN');
  try {
    const res = db.prepare('SELECT * FROM reservations WHERE id = ?').get(reservationId);
    let error = null;
    if (!res) error = 'not_found';
    else if (res.status !== 'held') error = 'not_held';
    else if (res.expires_at <= now) error = 'expired';
    else if (!Number.isInteger(qty) || qty < 1 || qty > res.qty) error = 'invalid_qty';
    if (error) { db.exec('ROLLBACK'); return { ok: false, error }; }
    db.prepare("UPDATE reservations SET status = 'fulfilled', qty = ? WHERE id = ? AND status = 'held'").run(qty, reservationId);
    db.prepare('UPDATE stock_levels SET on_hand = on_hand - ?, reserved = reserved - ? WHERE product_id = ?').run(qty, res.qty, res.product_id);
    db.prepare("INSERT INTO stock_movements(product_id, kind, qty, ref, at) VALUES (?, 'ship', ?, ?, ?)").run(res.product_id, -qty, res.order_ref, now);
    db.exec('COMMIT');
    return { ok: true, shipped: qty, released: res.qty - qty };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}`,
    tests: [
      t('ships part and releases the rest', `${has('partialFulfill')} ${INV} stock(1, 10, 5); hold('SO-1', 1, 5, 1000); assert.deepStrictEqual(mod.partialFulfill(db, 1, 3, 10), { ok: true, shipped: 3, released: 2 }); assert.deepStrictEqual(lvl(1), { on_hand: 7, reserved: 0 }); assert.deepStrictEqual(plain(db.prepare('SELECT status, qty FROM reservations').get()), { status: 'fulfilled', qty: 3 }); assert.equal(db.prepare("SELECT qty FROM stock_movements WHERE kind = 'ship'").get().qty, -3);`),
      t('full quantity works like fulfill', `${has('partialFulfill')} ${INV} stock(1, 10, 5); hold('SO-1', 1, 5, 1000); assert.deepStrictEqual(mod.partialFulfill(db, 1, 5, 10), { ok: true, shipped: 5, released: 0 }); assert.deepStrictEqual(lvl(1), { on_hand: 5, reserved: 0 });`),
      t('rejects bad quantities and states', `${has('partialFulfill')} ${INV} stock(1, 10, 5); hold('SO-1', 1, 5, 1000); for (const q of [0, 6, 2.5]) assert.deepStrictEqual(mod.partialFulfill(db, 1, q, 10), { ok: false, error: 'invalid_qty' }); assert.deepStrictEqual(mod.partialFulfill(db, 1, 1, 1000), { ok: false, error: 'expired' }); assert.deepStrictEqual(mod.partialFulfill(db, 2, 1, 10), { ok: false, error: 'not_found' }); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 5 }); ${USABLE}`),
    ],
    hints: ['`on_hand` drops by the shipped qty, `reserved` by the reserved qty.', 'Validate qty against the loaded reservation.'],
    explanation: 'Shipping and releasing are two different effects on `stock_levels`, so the two columns drop by different amounts. Recording the shipped qty on the reservation keeps order history honest about what actually went out.',
    skills: ['sql-transactions'],
    reviewOf: ref(M, 'fulfillment', 'ship-order'),
  }),
  codeEx({
    slug: 'cancel-order',
    title: 'Cancel an order',
    prompt: 'Export `cancelOrder(db, orderRef)`. In one transaction, release every `held` reservation of the order (status `released`, `reserved` decreased per product). Return `{ released: <number of reservations>, units: <total qty> }`. Finished reservations are left alone.',
    starter: S('cancelOrder(db, orderRef)'),
    solution: `export function cancelOrder(db, orderRef) {
  const out = { released: 0, units: 0 };
  db.exec('BEGIN');
  try {
    const held = db.prepare("SELECT id, product_id, qty FROM reservations WHERE order_ref = ? AND status = 'held'").all(orderRef);
    for (const r of held) {
      db.prepare("UPDATE reservations SET status = 'released' WHERE id = ? AND status = 'held'").run(r.id);
      db.prepare('UPDATE stock_levels SET reserved = reserved - ? WHERE product_id = ?').run(r.qty, r.product_id);
      out.released++;
      out.units += r.qty;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return out;
}`,
    tests: [
      t('releases the whole order', `${has('cancelOrder')} ${INV} stock(1, 10, 6); stock(2, 5, 2); hold('SO-1', 1, 4); hold('SO-1', 2, 2); hold('SO-2', 1, 2); assert.deepStrictEqual(mod.cancelOrder(db, 'SO-1'), { released: 2, units: 6 }); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 2 }); assert.deepStrictEqual(lvl(2), { on_hand: 5, reserved: 0 }); assert.deepStrictEqual(mod.cancelOrder(db, 'SO-1'), { released: 0, units: 0 });`),
      t('skips finished lines', `${has('cancelOrder')} ${INV} stock(1, 10, 1); hold('SO-1', 1, 4, 100, 'fulfilled'); hold('SO-1', 3, 1); stock(3, 5, 1); assert.deepStrictEqual(mod.cancelOrder(db, 'SO-1'), { released: 1, units: 1 }); assert.equal(db.prepare("SELECT status FROM reservations WHERE product_id = 1").get().status, 'fulfilled');`),
      t('released lines stay in the table with status released', `${has('cancelOrder')} ${INV} stock(1, 10, 5); stock(2, 8, 3); hold('SO-1', 1, 2); hold('SO-1', 2, 3); hold('SO-2', 1, 3); assert.deepStrictEqual(mod.cancelOrder(db, 'SO-1'), { released: 2, units: 5 }); assert.equal(count('reservations'), 3); assert.equal(count('reservations', "order_ref = 'SO-1' AND status = 'released'"), 2); assert.equal(count('reservations', "order_ref = 'SO-2' AND status = 'held'"), 1); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 3 }); assert.deepStrictEqual(lvl(2), { on_hand: 8, reserved: 0 }); ${USABLE}`),
    ],
    hints: ['Select the held lines of the order, then release each inside the transaction.', "For each held line, set its status to `'released'` (do not delete the row) and subtract its `qty` from that product's `reserved`, counting lines and units as you go."],
    explanation: 'Cancelling is release applied to a whole order, atomically. Calling it twice is harmless because the second call finds no held lines.',
    skills: ['sql-transactions', 'idempotency'],
  }),
  codeEx({
    slug: 'ship-order',
    title: 'Challenge: ship a whole order',
    difficulty: 3,
    prompt: `Export \`shipOrder(db, orderRef, now)\`.

- No reservations at all for the order → \`{ ok: false, error: 'not_found' }\`.
- No \`held\` ones, but some \`fulfilled\` → \`{ ok: true, duplicate: true, shipped: 0 }\` (a retry).
- No \`held\` and none \`fulfilled\` (all released/expired) → \`{ ok: false, error: 'nothing_to_ship' }\`.
- If any held line is expired (\`expires_at <= now\`) → \`{ ok: false, error: 'expired', productId }\` (the lowest such product id) and change nothing.
- Otherwise, in one transaction, fulfill every held line: status \`fulfilled\`, \`on_hand\` and \`reserved\` down by its qty, and a \`ship\` movement \`-qty\` with \`ref = orderRef\`, \`at = now\`. Return \`{ ok: true, duplicate: false, shipped: <total units> }\`.`,
    starter: S('shipOrder(db, orderRef, now)'),
    solution: `export function shipOrder(db, orderRef, now) {
  db.exec('BEGIN');
  try {
    const all = db.prepare('SELECT * FROM reservations WHERE order_ref = ? ORDER BY product_id').all(orderRef);
    const held = all.filter((r) => r.status === 'held');
    let result = null;
    if (all.length === 0) result = { ok: false, error: 'not_found' };
    else if (held.length === 0) {
      result = all.some((r) => r.status === 'fulfilled') ? { ok: true, duplicate: true, shipped: 0 } : { ok: false, error: 'nothing_to_ship' };
    } else {
      const late = held.find((r) => r.expires_at <= now);
      if (late) result = { ok: false, error: 'expired', productId: late.product_id };
    }
    if (result) { db.exec('ROLLBACK'); return result; }
    let shipped = 0;
    for (const r of held) {
      db.prepare("UPDATE reservations SET status = 'fulfilled' WHERE id = ? AND status = 'held'").run(r.id);
      db.prepare('UPDATE stock_levels SET on_hand = on_hand - ?, reserved = reserved - ? WHERE product_id = ?').run(r.qty, r.qty, r.product_id);
      db.prepare("INSERT INTO stock_movements(product_id, kind, qty, ref, at) VALUES (?, 'ship', ?, ?, ?)").run(r.product_id, -r.qty, orderRef, now);
      shipped += r.qty;
    }
    db.exec('COMMIT');
    return { ok: true, duplicate: false, shipped };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}`,
    tests: [
      t('ships every held line', `${has('shipOrder')} ${INV} stock(1, 10, 4); stock(2, 5, 2); hold('SO-1', 1, 4, 500); hold('SO-1', 2, 2, 500); assert.deepStrictEqual(mod.shipOrder(db, 'SO-1', 100), { ok: true, duplicate: false, shipped: 6 }); assert.deepStrictEqual(lvl(1), { on_hand: 6, reserved: 0 }); assert.deepStrictEqual(lvl(2), { on_hand: 3, reserved: 0 }); assert.equal(count('stock_movements', "kind = 'ship' AND ref = 'SO-1' AND at = 100"), 2);`),
      t('a retry ships nothing', `${has('shipOrder')} ${INV} stock(1, 10, 4); hold('SO-1', 1, 4, 500); mod.shipOrder(db, 'SO-1', 100); assert.deepStrictEqual(mod.shipOrder(db, 'SO-1', 101), { ok: true, duplicate: true, shipped: 0 }); assert.deepStrictEqual(lvl(1), { on_hand: 6, reserved: 0 }); assert.equal(count('stock_movements', "kind = 'ship'"), 1);`),
      t('an expired line blocks the shipment', `${has('shipOrder')} ${INV} stock(1, 10, 4); stock(2, 5, 2); hold('SO-1', 2, 2, 50); hold('SO-1', 1, 4, 500); assert.deepStrictEqual(mod.shipOrder(db, 'SO-1', 100), { ok: false, error: 'expired', productId: 2 }); assert.deepStrictEqual(lvl(1), { on_hand: 10, reserved: 4 }); assert.equal(count('reservations', "status = 'held'"), 2); ${USABLE}`),
      t('missing and nothing to ship', `${has('shipOrder')} ${INV} stock(1, 10, 0); hold('SO-2', 1, 4, 500, 'released'); assert.deepStrictEqual(mod.shipOrder(db, 'SO-9', 1), { ok: false, error: 'not_found' }); assert.deepStrictEqual(mod.shipOrder(db, 'SO-2', 1), { ok: false, error: 'nothing_to_ship' });`),
    ],
    hints: ['Load all reservations of the order (sorted by product) and decide the outcome before writing anything.', 'Distinguish "already shipped" from "cancelled" by looking for fulfilled lines.', 'Then fulfill every held line inside the same transaction.'],
    explanation: 'An order ships as a unit or not at all, so a single expired line stops the whole shipment before any stock moves. Telling "already shipped" (a safe retry) apart from "cancelled" (an error) gives the caller the right response without double shipping. Each line writes its own ledger row with the order ref, so the shipment is traceable later.',
    skills: ['sql-transactions', 'idempotency'],
  }),
]);

export default module_(M, 'Reservations & Oversell Prevention', [reserving, fulfillment]);
