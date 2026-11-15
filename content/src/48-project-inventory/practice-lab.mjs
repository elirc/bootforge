import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole inventory manager, reviewed through the teaching-method formats.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question about the inventory manager you built. **Answer it in your head, or out loud, before you flip.** Pulling the answer out of memory is the practice. Rereading old solutions feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or it was wrong. The card comes back soon.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *A held reservation for 3 units is fulfilled. What happens to \`stock_levels\`?*

1. Commit to an answer first, for example "on_hand goes down by 3".
2. Flip: **both** \`on_hand\` and \`reserved\` drop by 3, and a \`ship\` movement of -3 is written.
3. You remembered half of it, so press **Again**. The missing half (reserved must drop too) is exactly the bug that makes available stock fall twice, which is why the card is worth repeating.

The cards follow the project in order: catalog, ledger, reservations, alerts and CSV, reports and audit.

### Common mistakes

- Flipping immediately. Without a committed answer there was no retrieval.
- Rating "Got it" for something you only recognized after flipping. Recognition is not recall.
- Skipping cards that feel easy. Quick, confident answers are cheap to confirm.
`, [
  flashcard({ slug: 'card-cents', front: 'Why does the project store money as integer cents, and where does it become a dollar string?', back: 'Integer arithmetic is exact, while floats drift (`19.99 * 100` is `1998.999...`). Cents become `"$19.99"` only at the display edge, in `formatCents`.', explanation: 'Every sum, product and report stays exact because nothing upstream of display ever touches a fraction.' }),
  flashcard({ slug: 'card-sku-normalize', front: 'What does `normalizeSku` do, and why is it applied before every write and lookup?', back: 'Trim, uppercase, collapse spaces/underscores into one dash, then check the shape and length. Because SKUs are stored normalized, a plain `UNIQUE` index stops duplicates like `wid-001` vs `WID_001`.', explanation: 'One canonical form makes comparisons, lookups and CSV duplicate checks agree.' }),
  flashcard({ slug: 'card-signed-qty', front: 'How is the sign of a stock movement stored, and what does that buy you?', back: 'In `qty` itself: receive and return are positive, ship is negative, adjust can be either. On-hand is then just `COALESCE(SUM(qty), 0)`.', explanation: 'Putting the sign in the data at write time means no report ever needs `CASE kind WHEN ...`.' }),
  flashcard({ slug: 'card-guarded-update', front: 'Write the guarded balance update used for every movement.', back: '`UPDATE stock_levels SET on_hand = on_hand + ? WHERE product_id = ? AND on_hand + ? >= reserved`, binding the signed qty twice. `changes === 0` means "not enough free stock".', explanation: 'The check and the write are one statement, so no other writer can slip in between.' }),
  flashcard({ slug: 'card-ledger-wins', front: 'The cached `on_hand` disagrees with the ledger sum. Which one is right, and what do you do?', back: 'The ledger. Rebuild the cache from it (`rebuildLevels`) and investigate the cause; never edit ledger rows to match the cache.', explanation: 'The cache is derived data; the append-only ledger is the source of truth.' }),
  flashcard({ slug: 'card-atp', front: 'What is "available to promise", and which reservations count against it?', back: '`on_hand - reserved`. When computed from reservation rows, only `held` holds with `expires_at > now` count.', explanation: 'Expired holds stop blocking customers the moment they expire, even before the sweeper runs.' }),
  flashcard({ slug: 'card-idempotent-reserve', front: 'What makes retrying a reservation safe?', back: '`UNIQUE(order_ref, product_id)`: a retry finds the existing hold and returns it (`duplicate: true`) instead of reserving again. A different qty for the same pair is an `idempotency_conflict`.', explanation: 'The order ref acts as an idempotency key, backed by a database constraint.' }),
  flashcard({ slug: 'card-alert-index', front: 'How does the database guarantee at most one open low-stock alert per product?', back: "A partial unique index: `CREATE UNIQUE INDEX one_open_alert ON alerts(product_id) WHERE status = 'open'`. Resolved alerts are outside the index, so history is unlimited.", explanation: 'Duplicate open alerts become impossible no matter how the alert code is called.' }),
  flashcard({ slug: 'card-csv-guard', front: 'Which exported text cells get a leading `\'`, and why?', back: 'Strings starting with `=`, `+`, `-`, `@` (or tab/CR). Spreadsheet programs would run them as formulas; the prefix makes them display as text.', explanation: 'Product names are user input, and an export opened in a spreadsheet is a place where input can execute.' }),
  flashcard({ slug: 'card-hash-chain', front: 'What does each audit row hash, and what does the chain detect?', back: "`sha256(prevHash + '|' + JSON.stringify([at, actor, action, entity, entityId, before, after]))`. Editing or deleting any row breaks its own hash or the next row's `prev_hash` link.", explanation: 'Each row vouches for all history before it; an outside copy of the latest hash also catches a full rewrite.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a working piece of the project, scrambled. You put them back in order. It isolates **structure**: which guard runs first, what belongs inside a transaction, what must be computed before it is used. You do not have to recall every bit of syntax.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: the start of \`fulfill\`. Scrambled:

\`\`\`js
if (r.changes === 0) return rollbackWith('not_held');
const res = getReservation.get(id);
const r = markFulfilled.run(id); // ... AND status = 'held'
\`\`\`

Reasoning: you need the reservation's qty and product later, so loading it comes first. The guarded status flip produces \`r\`, and the check reads \`r\`, so it must follow. Each line depends on the one before it, which gives exactly one valid order.

### Common mistakes

- Ignoring indentation. Deeper lines live inside a block.
- Putting a write before the checks that should protect it.
- Picking a distractor that "looks simpler" without checking what it changes, for example a balance update that forgets the \`reserved\` column.
`, [
  parsonsEx({
    slug: 'parsons-search', title: 'Safe catalog search',
    prompt: 'Arrange the lines into a search that treats `%` and `_` in the query as literal text and never puts user input into SQL.',
    lines: [
      'function searchProducts(db, q) {',
      "  const escaped = q.replace(/[!%_]/g, (c) => '!' + c);",
      "  const pattern = '%' + escaped + '%';",
      "  return db.prepare(\"SELECT id, sku, name FROM products WHERE name LIKE ? ESCAPE '!' ORDER BY sku\").all(pattern);",
      '}',
    ],
    distractors: ["  return db.prepare(\"SELECT id, sku, name FROM products WHERE name LIKE '\" + pattern + \"' ORDER BY sku\").all();"],
    hints: ['Escape before wrapping in wildcards.'],
    explanation: 'Escape the wildcard characters, wrap the result in `%...%`, and bind it with a placeholder. The distractor pastes the pattern into the SQL string, so a quote in the query breaks it (or injects SQL).',
    skills: ['injection-defense'],
  }),
  parsonsEx({
    slug: 'parsons-apply-movement', title: 'Movement plus balance',
    prompt: 'Arrange the core of `applyMovement` so the ledger row is only written if the guarded balance update applied.',
    lines: [
      "db.exec('BEGIN');",
      'ensureLevel.run(productId); // INSERT OR IGNORE INTO stock_levels(product_id)',
      'const r = bump.run(m.qty, productId, m.qty); // ... AND on_hand + ? >= reserved',
      'if (r.changes === 0) {',
      "  db.exec('ROLLBACK');",
      "  return { ok: false, error: 'insufficient_stock' };",
      '}',
      'insertMovement.run(productId, m.kind, m.qty, m.unitCostCents, m.reason, m.ref, now);',
      "db.exec('COMMIT');",
    ],
    hints: ['The balance row must exist before it can be updated.'],
    explanation: 'Open the transaction, make sure a balance row exists, apply the guarded update, bail out on 0 changes, then write the ledger row and commit. The cache and the ledger change together or not at all.',
    skills: ['sql-transactions'],
  }),
  parsonsEx({
    slug: 'parsons-release', title: 'Release a hold',
    prompt: 'Arrange the body of `release` (it runs inside a transaction). Only a held reservation may be released, exactly once.',
    lines: [
      'function release(db, id) {',
      '  const res = getReservation.get(id);',
      "  if (!res) return 'not_found';",
      "  const r = markReleased.run(id); // ... WHERE id = ? AND status = 'held'",
      "  if (r.changes === 0) return 'not_held';",
      '  giveBack.run(res.qty, res.product_id); // reserved = reserved - ?',
      "  return 'released';",
      '}',
    ],
    distractors: ['  giveBack.run(res.qty, res.product_id); // on_hand = on_hand + ?'],
    hints: ['A release changes promises, not shelves.'],
    explanation: 'Load, guard, flip the status, then give the units back to `available` by lowering `reserved`. The distractor raises `on_hand`, inventing stock that never arrived.',
    skills: ['idempotency'],
  }),
  parsonsEx({
    slug: 'parsons-reserve-order', title: 'Reserve a whole order',
    prompt: 'Arrange the lines that merge order lines and reserve them in product order (inside a transaction).',
    lines: [
      'const merged = new Map();',
      'for (const l of lines) merged.set(l.productId, (merged.get(l.productId) ?? 0) + l.qty);',
      'const items = [...merged].sort((a, b) => a[0] - b[0]);',
      'for (const [productId, qty] of items) {',
      '  if (bump.run(qty, productId, qty).changes === 0) return rollbackShort(productId);',
      '  insertHold.run(orderRef, productId, qty, now + ttlMs, now);',
      '}',
    ],
    distractors: ['for (const l of lines) merged.set(l.productId, l.qty);'],
    hints: ['Two lines for the same product must add up.'],
    explanation: 'Merging first means 3 + 4 units of one product are checked as 7. Sorting gives a fixed processing order. The distractor overwrites instead of adding, so it would reserve only the last line\'s quantity.',
  }),
  parsonsEx({
    slug: 'parsons-map-header', title: 'Map the CSV header',
    prompt: 'Arrange the loop that builds the column index and flags duplicate known columns.',
    lines: [
      'header.forEach((raw, i) => {',
      '  const name = raw.trim().toLowerCase();',
      '  if (!known.includes(name)) return;',
      "  if (name in index) errors.push('duplicate column: ' + name);",
      '  else index[name] = i;',
      '});',
    ],
    hints: ['Normalize the name before comparing it.', 'An `else` must directly follow its `if`.'],
    explanation: 'Normalize, skip unknown columns, then either report a duplicate or record the position. Reading rows by name afterwards makes the import robust to column order.',
  }),
  parsonsEx({
    slug: 'parsons-verify-chain', title: 'Verify the audit chain',
    prompt: 'Arrange the lines into the verification loop.',
    lines: [
      "let prev = '';",
      'for (const r of rows) {',
      '  const ok = r.prev_hash === prev && rehash(prev, r) === r.hash;',
      '  if (!ok) return { ok: false, brokenAt: r.id };',
      '  prev = r.hash;',
      '}',
      'return { ok: true, count: rows.length };',
    ],
    distractors: ['  prev = rehash(prev, r);'],
    hints: ['The chain starts from an empty string.'],
    explanation: 'Each row must link to the previous stored hash and match its own recomputed hash; the first failure is reported. Advancing with the stored hash keeps checking the chain as written.',
    skills: ['audit-trail'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished piece of the project with a few blanks. Each blank is one decision: an operator, a SQL keyword, a method name, or a word in a rule. They sit between reading code and writing it.

Type exactly what belongs in each blank. Extra spaces do not matter. Code blanks are case-sensitive (SQL keywords accept either case); prose blanks are not.

### Worked example

\`\`\`js
const r = db.prepare('UPDATE stock_levels SET reserved = reserved + ? WHERE product_id = ? AND on_hand ___ reserved >= ?')
  .run(qty, productId, qty);
if (r.___ === 0) return insufficient();
\`\`\`

The condition must describe free stock, which is on-hand minus what is already promised: the first blank is \`-\`. The second blank reads how many rows the UPDATE matched; in \`node:sqlite\` that property is \`changes\`. Zero means the guard refused the reservation.

### Common mistakes

- Typing a whole expression when the blank is one token.
- Forgetting the sign convention: shipments are stored negative.
- Choosing a comparison that is off by one at the boundary (\`<\` versus \`<=\` for expiry).
`, [
  fillEx({
    slug: 'fill-normalize-sku', title: 'Normalize a SKU',
    prompt: 'Complete the normalization: uppercase, and turn runs of spaces or underscores into one dash.',
    template: "const s = raw.trim().___().replace(/[\\s_]+/g, '___');",
    blanks: [['toUpperCase'], ['-']],
    hints: ['SKUs are stored in capitals.'],
    explanation: '`toUpperCase()` canonicalizes case and the regex replaces each whitespace/underscore run with a single `-`, so `gad  002` becomes `GAD-002`.',
  }),
  fillEx({
    slug: 'fill-signed-movement', title: 'Signed quantities',
    prompt: 'Complete the sign rule for shipments and the constraint that forbids empty movements.',
    template: "qty: kind === 'ship' ? ___qty : qty,\n-- in the schema:\nqty INTEGER NOT NULL CHECK(qty ___ 0)",
    blanks: [['-'], ['<>', '!=']],
    hints: ['Outgoing goods are negative. A zero movement changes nothing.'],
    explanation: 'Shipments are stored as `-qty`, so on-hand is a plain sum. `CHECK(qty <> 0)` keeps meaningless zero rows out of the ledger.',
  }),
  fillEx({
    slug: 'fill-as-of-join', title: 'Stock as of a moment',
    prompt: 'Complete the join so products with no movements before the given time still appear with 0.',
    template: "SELECT p.sku, ___(SUM(m.qty), 0) AS onHand\nFROM products p\nLEFT JOIN stock_movements m ON m.product_id = p.id ___ m.at <= ?\nGROUP BY p.id;",
    blanks: [['COALESCE', 'coalesce', 'IFNULL', 'ifnull'], ['AND', 'and']],
    hints: ['The time filter belongs in the join condition.'],
    explanation: 'Putting `m.at <= ?` in the ON clause (joined with `AND`) keeps every product, and `COALESCE` turns the NULL sum of no rows into 0.',
    skills: ['sql-joins'],
  }),
  fillEx({
    slug: 'fill-fulfill', title: 'Fulfillment rules',
    prompt: 'Complete the expiry check and the balance update for fulfilling a hold.',
    template: "if (res.expires_at ___ now) return { ok: false, error: 'expired' };\ndb.prepare('UPDATE stock_levels SET on_hand = on_hand - ?, ___ = reserved - ? WHERE product_id = ?')\n  .run(res.qty, res.qty, res.product_id);",
    blanks: [['<='], ['reserved']],
    hints: ['A hold expiring exactly now is already expired.'],
    explanation: 'A hold is live only while `expires_at > now`, so `<=` means expired. Fulfilling lowers both `on_hand` and `reserved`, leaving available stock unchanged.',
    skills: ['sql-transactions'],
  }),
  fillEx({
    slug: 'fill-hysteresis', title: 'Alert hysteresis',
    mode: 'text',
    prompt: 'Complete the description of the alert rule.',
    template: 'An alert opens when available stock is at or below the reorder point, and resolves only when it rises above the reorder point plus a ___. The gap between the two thresholds is called ___, and it stops alerts from flapping open and closed.',
    blanks: [['margin', 'buffer'], ['hysteresis']],
    hints: ['A word borrowed from physics and thermostats.'],
    explanation: 'The margin creates a dead zone where nothing changes. Hysteresis is the name for that behavior; thermostats use it to avoid switching on and off constantly.',
  }),
  fillEx({
    slug: 'fill-csv-rules', title: 'CSV quoting',
    mode: 'text',
    prompt: 'Complete the CSV rules the parser and exporter follow.',
    template: 'A field that contains a comma, a quote or a line break is wrapped in double ___. A quote inside such a field is written ___, so 12" ruler becomes "12"" ruler".',
    blanks: [['quotes', 'quote marks', 'quotation marks'], ['twice', 'doubled', 'double']],
    hints: ['Look at the example at the end.'],
    explanation: 'Quoting keeps separators inside a field from splitting it, and doubling inner quotes distinguishes a literal quote from the end of the field.',
  }),
  fillEx({
    slug: 'fill-fifo', title: 'FIFO in words',
    mode: 'text',
    prompt: 'Complete the description of FIFO valuation.',
    template: 'Under FIFO, shipments consume the ___ cost layers first, so the stock that remains is valued at the ___ purchase prices.',
    blanks: [['oldest', 'earliest', 'first'], ['newest', 'latest', 'most recent', 'recent']],
    hints: ['First in, first out.'],
    explanation: 'The first units received are the first shipped, so the remaining layers are the most recent receipts. When costs rise, FIFO values stock higher than a weighted average does.',
  }),
  fillEx({
    slug: 'fill-chain-hash', title: 'Chaining a hash',
    prompt: 'Complete the hash computation for an audit row.',
    template: "const hash = createHash('___').update(prev + '|' + payload).digest('___');",
    blanks: [["sha256"], ['hex']],
    hints: ['The algorithm name, then the output encoding.'],
    explanation: '`createHash("sha256")` picks the algorithm and `digest("hex")` returns a 64-character hex string, which is what `prev_hash` and `hash` store.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each problem describes a **symptom**: an input and the wrong result or error it produced. Your job is to click the line that **causes** it, which is not always the line where the error shows up.

A good routine:

1. Restate the symptom precisely: which input, what happened, what should have happened.
2. Trace the input through the code, line by line, tracking the values that matter (on_hand, reserved, the row count, the sign).
3. Stop at the first line where reality and intent diverge. That line is the cause.

### Worked example

\`\`\`js
function cancel(db, id) {
  const res = getReservation.get(id);
  markReleased.run(id);
  giveBack.run(res.qty, res.product_id); // reserved = reserved - ?
}
\`\`\`

Symptom: double-clicking "cancel" makes \`reserved\` go negative and the CHECK constraint fails. Trace the second click: the reservation is already released, yet line 3 runs again (no \`status = 'held'\` guard, and its \`changes\` is never checked), and line 4 subtracts the qty a second time. The error surfaces on line 4, but the missing guard on line 3 is the cause.

### Common mistakes

- Clicking the line where the exception is thrown instead of where the bad value was produced.
- Missing that a fix needs two lines changed (some problems here have two bug lines).
- Forgetting the project's conventions: signed quantities, cents, and "available = on_hand - reserved".
`, [
  spotEx({
    slug: 'spot-catch-all',
    title: 'Every error is a duplicate',
    prompt: 'Inserting a product with `priceCents: -1` returns `{ ok: false, error: "sku_taken" }`, even though the SKU is new. Click the faulty line.',
    code: code`
      function insertProduct(db, p) {
        try {
          const r = insert.run(p.sku, p.name, p.unitCostCents, p.priceCents, p.reorderPoint, p.reorderQty);
          return { ok: true, id: Number(r.lastInsertRowid) };
        } catch (err) {
          return { ok: false, error: 'sku_taken' };
        }
      }`,
    bugLines: [6],
    hints: ['Which errors should become "sku_taken"?'],
    explanation: 'Line 6 turns every failure, including the CHECK violation for a negative price, into "sku_taken". It should only do that when `err.message` matches the unique constraint on `products.sku`, and rethrow anything else.',
    skills: ['debugging', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-allocate-rounding',
    title: 'Freight does not add up',
    prompt: '`allocateCents(100, [1, 1, 1])` returns `[33, 33, 33]`, which adds up to 99 cents. Click the faulty line.',
    code: code`
      function allocateCents(total, weights) {
        const sum = weights.reduce((a, w) => a + w, 0);
        return weights.map((w) => Math.round((total * w) / sum));
      }`,
    bugLines: [3],
    hints: ['Rounding each share on its own loses the leftovers.'],
    explanation: 'Line 3 rounds every share independently, so the remainders are lost. Floor each share, then hand out the leftover cents one at a time to the largest remainders.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-as-of-where',
    title: 'Products vanish from the year-end report',
    prompt: 'The "stock as of" report should list every active product, but products whose first movement is after the chosen time are missing entirely instead of showing 0. Click the faulty line.',
    code: code`
      SELECT p.sku, COALESCE(SUM(m.qty), 0) AS onHand
      FROM products p
      LEFT JOIN stock_movements m ON m.product_id = p.id
      WHERE p.active = 1 AND m.at <= ?
      GROUP BY p.id
      ORDER BY p.sku;`,
    bugLines: [4],
    hints: ['What is `m.at` for a product with no matching movement?'],
    explanation: 'For products with no matching movement, the LEFT JOIN produces NULLs, and `m.at <= ?` on line 4 filters those rows out. Move `m.at <= ?` into the ON clause on line 3 (the fix touches both lines, but the WHERE condition is the cause).',
    skills: ['debugging', 'sql-joins'],
  }),
  spotEx({
    slug: 'spot-cycle-sign',
    title: 'The count goes the wrong way',
    prompt: 'The system says 37 units; staff count 35 on the shelf. `cycleCount` records an adjustment of `+2` instead of `-2`, and `reconcile` reports drift afterwards. Click the faulty line.',
    code: code`
      function cycleCount(db, productId, counted, now) {
        const level = getLevel.get(productId);
        const delta = level.on_hand - counted;
        if (delta !== 0) insertAdjust.run(productId, delta, 'cycle count', now);
        setOnHand.run(counted, productId);
        return delta;
      }`,
    bugLines: [3],
    hints: ['The adjustment should move the system number to the counted number.'],
    explanation: 'Line 3 subtracts in the wrong order. The adjustment must be `counted - on_hand` (35 - 37 = -2), so that adding it to the ledger gives the counted number. With the sign flipped, the ledger says 39 while the cache says 35.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-reserve-guard',
    title: 'Crash instead of "out of stock"',
    prompt: 'A product has `on_hand = 10, reserved = 8`. Reserving 5 more should return `insufficient_stock`, but it throws `CHECK constraint failed`. Click the faulty line.',
    code: code`
      function reserve(db, { orderRef, productId, qty, now, ttlMs }) {
        db.exec('BEGIN');
        const r = db.prepare('UPDATE stock_levels SET reserved = reserved + ? WHERE product_id = ? AND on_hand >= ?').run(qty, productId, qty);
        if (r.changes === 0) { db.exec('ROLLBACK'); return { ok: false, error: 'insufficient_stock' }; }
        insertHold.run(orderRef, productId, qty, now + ttlMs, now);
        db.exec('COMMIT');
        return { ok: true };
      }`,
    bugLines: [3],
    hints: ['Is 10 >= 5 the right question?'],
    explanation: 'Line 3 compares the request with `on_hand`, ignoring what is already reserved. The guard passes, the update tries to set reserved to 13, and the table CHECK rejects it. The condition must be `on_hand - reserved >= ?`.',
    skills: ['debugging', 'sql-transactions'],
  }),
  spotEx({
    slug: 'spot-sweeper-on-hand',
    title: 'The sweeper creates stock',
    prompt: 'After the expiry sweeper runs, `on_hand` grows by the expired quantities even though nothing was received, and `reserved` does not change. Click the faulty line.',
    code: code`
      function expireHolds(db, now) {
        const due = findDue.all(now);
        db.exec('BEGIN');
        for (const r of due) {
          if (markExpired.run(r.id).changes === 1) {
            db.prepare('UPDATE stock_levels SET on_hand = on_hand + ? WHERE product_id = ?').run(r.qty, r.product_id);
          }
        }
        db.exec('COMMIT');
      }`,
    bugLines: [6],
    hints: ['Expiry gives back a promise. Did anything physical move?'],
    explanation: 'Line 6 adds to `on_hand`, inventing stock. Expiry should lower `reserved` (`reserved = reserved - ?`), which raises available stock without touching the shelf count.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-guard-order',
    title: 'Formula slips through',
    prompt: 'A product named `=HYPERLINK("x","y")` is exported as `"=HYPERLINK(""x"",""y"")"` and runs as a formula when the file is opened in a spreadsheet. Click the two lines that cause it.',
    code: code`
      function csvCell(value) {
        if (value === null || value === undefined) return '';
        let s = String(value);
        if (/[",\r\n]/.test(s)) s = '"' + s.replaceAll('"', '""') + '"';
        if (typeof value === 'string' && /^[=+\-@]/.test(s)) s = "'" + s;
        return s;
      }`,
    bugLines: [4, 5],
    hints: ['After quoting, what is the first character of `s`?'],
    explanation: 'Lines 4 and 5 are in the wrong order. Quoting runs first, so `s` starts with `"` and the formula guard on line 5 never matches. Guard first, then quote, so the cell becomes `"\'=HYPERLINK(""x"",""y"")"`.',
    skills: ['debugging', 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-plain-average',
    title: 'Average cost too high',
    prompt: 'With 30 units at an average of 250 cents on the shelf, receiving 10 units at 290 cents should give a new average of 260. It gives 270. Click the faulty line.',
    code: code`
      function weightedAverageCost(onHand, avgCostCents, receivedQty, receivedCostCents) {
        if (onHand <= 0) return receivedCostCents;
        return Math.round((avgCostCents + receivedCostCents) / 2);
      }`,
    bugLines: [3],
    hints: ['Most of the units cost 250.'],
    explanation: 'Line 3 takes a plain average of the two costs, ignoring quantities. Weight each cost by its quantity: `(onHand * avg + qty * cost) / (onHand + qty)`.',
    skills: ['debugging'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the concepts

Matching problems show two columns. Pair each item on the left with the one on the right that fits. They train the links between names and meanings: which table holds what, which error means what, which SQL feature solves which problem.

### How to work through one

1. Read the whole right column first so you know the options.
2. Start with the pairs you are sure of; each one you place narrows the rest.
3. For the leftovers, ask what would break if you swapped two answers. The pairing that survives that test is usually right.

### Worked example

Left: \`not_held\`, \`insufficient_stock\`. Right: "the conditional UPDATE matched no row", "the reservation was already finished".

\`insufficient_stock\` comes from the stock guard: the UPDATE with \`on_hand - reserved >= ?\` matched nothing. \`not_held\` comes from the status guard: the reservation already left the \`held\` state. Both are "0 rows changed", but on different tables, which is exactly the distinction the exercise checks.

### Common mistakes

- Matching on a shared word instead of the meaning.
- Placing guesses early, which hides the pairs you actually know.
- Forgetting that every right-hand item is used exactly once.
`, [
  matchEx({
    slug: 'match-movement-kinds', title: 'Movement kinds',
    prompt: 'Match each movement kind with how it is recorded.',
    pairs: [
      ['receive', 'Positive qty with the unit cost'],
      ['ship', 'Negative qty, usually with an order ref'],
      ['return', 'Positive qty from a customer'],
      ['adjust', 'Either sign, and a reason is required'],
    ],
    hints: ['Only one kind records a cost; only one requires a reason.'],
    explanation: 'Receipts carry cost (for valuation), shipments are the only negative-by-definition kind, returns bring goods back, and adjustments correct reality with an explanation.',
  }),
  matchEx({
    slug: 'match-tables', title: 'Project tables',
    prompt: 'Match each table with the job it does in the project.',
    pairs: [
      ['`products`', 'Catalog: SKU, name, costs, reorder settings'],
      ['`stock_movements`', 'Append-only ledger of every stock change'],
      ['`stock_levels`', 'Cached on-hand and reserved totals'],
      ['`reservations`', 'Holds promised to orders, with expiry'],
      ['`alerts`', 'Low-stock warnings, one open per product'],
      ['`audit_log`', 'Hash-chained record of who changed what'],
    ],
    hints: ['Two tables are append-only.'],
    explanation: 'Each table has one responsibility. The ledger and the audit log are history; levels and reservations are current state derived from or tied to that history.',
  }),
  matchEx({
    slug: 'match-errors', title: 'Error codes',
    prompt: 'Match each error code with the situation that produces it.',
    pairs: [
      ['`insufficient_stock`', 'Guarded UPDATE on stock levels matched no row'],
      ['`not_held`', 'Reservation already fulfilled, released or expired'],
      ['`idempotency_conflict`', 'Same order and product retried with another qty'],
      ['`expired`', 'Hold time passed before fulfillment'],
      ['`sku_taken`', 'Unique index rejected the insert'],
    ],
    hints: ['Two of them come from "0 rows changed".'],
    explanation: 'Each error maps to one guard or constraint. Keeping them distinct lets the caller respond correctly: show "out of stock", treat a retry as done, or ask the user to fix their input.',
    skills: ['error-contracts'],
  }),
  matchEx({
    slug: 'match-sql-features', title: 'SQL features in the project',
    prompt: 'Match each SQL feature with the problem it solves in this project.',
    pairs: [
      ['Partial unique index', 'At most one open alert per product'],
      ['`ON CONFLICT ... DO UPDATE`', 'Insert or update a product by SKU'],
      ['`SUM(qty) OVER (ORDER BY at, id)`', 'Running balance in movement history'],
      ['Table-level `CHECK`', 'Reserved can never exceed on hand'],
      ['`BEFORE UPDATE` trigger', 'Audit rows cannot be edited'],
      ['Condition in the `LEFT JOIN ... ON`', 'Stock as of a date keeps empty products'],
    ],
    hints: ['One of them is a window function.'],
    explanation: 'Each feature moves a rule into the database: uniqueness for a subset of rows, upserts, running totals, cross-column invariants, append-only tables, and outer joins that keep every product.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Study a solution step by step

A worked example walks through a complete task from this project, one step at a time. Before each step is revealed you predict what it will show. Predicting first turns reading into practice: you find out right away whether your mental model of the system matches what the code actually does.

### How to get the most out of them

1. Read the goal and the starting state carefully. Write the numbers down (on_hand, reserved, balances).
2. At each checkpoint, commit to an answer before revealing the next step.
3. When you miss one, find the exact rule you forgot (a sign, a guard, a boundary) before moving on.

### Worked example

Goal: receive 10 widgets, then reserve 4. Starting state: no balance row.

- After the receipt: a \`receive +10\` movement and \`on_hand = 10, reserved = 0\`. Prediction check: does the receipt create the balance row? Yes, \`INSERT OR IGNORE\` makes it first.
- After the reservation: \`reserved = 4\`, a \`held\` reservation row, and **no** new movement, because nothing left the shelf.

The second point is the one people get wrong, and finding that out at a checkpoint is cheaper than finding it in a failing report.

### Common mistakes

- Revealing the next step before committing to a prediction.
- Tracking only one number when the step changes two (on_hand and reserved).
- Skipping the final step, which shows the finished code or the final numbers.
`, [
  stepsEx({
    slug: 'worked-order-lifecycle', title: 'One order, end to end',
    prompt: 'Follow product 1 through a full order. Start: no stock, no balance row. Clock values are in ms.',
    steps: [
      { text: 'At t=100 a purchase order arrives: `receivePurchaseOrder` with 10 units at 250 cents, ref `PO-1`. It writes a `receive +10` movement and creates the balance row.',
        question: 'What is the balance after the receipt?', options: ['on_hand 10, reserved 0', 'on_hand 0, reserved 10', 'on_hand 10, reserved 10'], answer: 0 },
      { text: 'Balance: `on_hand = 10, reserved = 0`. At t=200, order `SO-7` reserves 4 with a TTL of 1000 ms.',
        question: 'Which rows change because of the reservation?', options: ['stock_levels.reserved and a new reservations row', 'A ship movement and stock_levels.on_hand', 'Only the reservations table'], answer: 0 },
      { text: 'Now `on_hand = 10, reserved = 4` (6 available), plus a held reservation expiring at t=1200. The checkout retries the same request at t=210.',
        question: 'What does the idempotent reserve do with the retry?', options: ['Returns the existing hold, changes nothing', 'Reserves 4 more units for the same order ref', 'Throws a UNIQUE constraint error'], answer: 0 },
      { text: 'The `(order_ref, product_id)` pair already exists with the same qty, so it returns `duplicate: true`. At t=900 the order ships with `shipOrder`.',
        question: 'What is the balance after shipping?', options: ['on_hand 6, reserved 0', 'on_hand 6, reserved 4', 'on_hand 10, reserved 0'], answer: 0 },
      { text: 'Final state: `on_hand = 6, reserved = 0`, ledger `+10, -4` (sum 6, so `reconcile` is clean), reservation `fulfilled`. Available stock was 6 before and after shipping: the reserved units were never available to anyone else.' },
    ],
    hints: ['Reservations change promises; shipments change the shelf.'],
    explanation: 'Each stage touches a different part of the data: receipts touch the ledger and on_hand, reservations touch reserved, fulfillment touches both columns and the ledger. Tracing the numbers end to end is the fastest way to check you understand the model.',
    skills: ['sql-transactions'],
  }),
  stepsEx({
    slug: 'worked-drift-hunt', title: 'Hunting down drift',
    prompt: 'The nightly `reconcile` reports `{ productId: 2, cached: 12, ledger: 9 }`. Find out what happened and fix it.',
    steps: [
      { text: 'The ledger is the source of truth, so the real stock is 9 and the cache is 3 too high. List product 2\'s recent movements and balance changes.',
        question: 'Which bug would produce a cache that is HIGHER than the ledger?', options: ['A receipt whose ledger row was written but whose balance update was skipped', 'A shipment whose ledger row was written but whose balance update was skipped', 'A shipment counted twice in the cache'], answer: 1 },
      { text: 'A shipment of 3 wrote `ship -3` to the ledger, but the balance update was skipped (it ran in a separate transaction that failed). The ledger went down by 3, the cache did not.',
        question: 'How should the fix be applied?', options: ['Insert a +3 adjustment so the ledger matches the cache', 'Run rebuildLevels to recompute the cache from the ledger', 'Edit the ship movement to qty 0'], answer: 1 },
      { text: '`rebuildLevels` sets `on_hand` to the ledger sum (9) in a transaction, keeping `reserved`. If 10 units were reserved, the rebuild would fail the CHECK, which is correct: orders are promised stock that no longer exists, and a person must decide.',
        question: 'What prevents this drift from happening again?', options: ['Putting the movement insert and the balance update in one transaction', 'Running reconcile every few minutes so drift is fixed sooner', 'Removing the CHECK constraint so the balance update cannot fail'], answer: 0 },
      { text: 'Root cause fix: `applyMovement` does the guarded balance update and the ledger insert in **one** transaction, so they can never disagree. `reconcile` stays as a nightly safety net, and `rebuildLevels` as the repair tool.' },
    ],
    hints: ['Which direction is the difference?'],
    explanation: 'Drift tells you which side missed a write: a cache higher than the ledger means a decrease reached the ledger but not the cache. Repair by recomputing derived data from the source of truth, then remove the cause by making the two writes atomic.',
    skills: ['debugging', 'consistency'],
  }),
  stepsEx({
    slug: 'worked-csv-import', title: 'Importing a supplier file',
    prompt: 'A supplier sends this file. Walk it through the import pipeline.\n\n```\nSKU,Name,Unit_Cost,Price\nwid-001,Widget,2.40,5.00\nNUT-004,"Nut, M6",0.03,0.10\nx,Thing,1,1\n```',
    steps: [
      { text: '`parseCsv` produces 4 rows; the quoted `"Nut, M6"` stays one field. `mapHeader` lowercases the header and finds `sku, name, unit_cost, price`.',
        question: 'Which line does the report flag?', options: ['Line 4, invalid sku','Line 3, because of the comma in the name', 'Line 1, the header'], answer: 0 },
      { text: 'Line 4 fails: `x` normalizes to `X`, shorter than 3 characters, so the report holds `{ line: 4, errors: { sku: "invalid sku" } }` and `applyImport` refuses the file. The user fixes the SKU to `NUT-005` and re-runs the report: three valid rows, with `wid-001` normalized to `WID-001` and a cost of 240.',
        question: 'Before writing, the user runs `applyImport` with `dryRun: true`. What happens in the database?', options: ['The writes run inside a transaction that is rolled back', 'Nothing runs at all', 'The writes are committed and then deleted'], answer: 0 },
      { text: 'The dry run performs the real upserts and then rolls back, so its counts are exactly what a real run would do: `{ inserted: 2, updated: 1, unchanged: 0 }` (WID-001 exists with a different cost; NUT-004 and NUT-005 are new).',
        question: 'The user then runs the real import. If the NUT-005 row violated a CHECK constraint during the run, what would remain in the database?', options: ['Nothing from this import', 'WID-001 and NUT-004 only', 'Everything except NUT-005'], answer: 0 },
      { text: 'The import is one transaction, so a failure rolls back every row. Valid files commit as a unit, and the report plus the dry run let the user fix problems before anything changes.' },
    ],
    hints: ['Check each SKU with the normalization rules: 3 to 32 characters.'],
    explanation: 'The pipeline separates parsing, mapping, validation and writing, and each stage can be reasoned about alone. Line numbers that match the spreadsheet (the header is line 1) make the fix quick. Dry runs inside a rolled-back transaction give honest previews.',
    skills: ['crud-validation'],
  }),
  stepsEx({
    slug: 'worked-month-end', title: 'Month-end numbers',
    prompt: 'Compute January\'s numbers for one product. Ledger in January: receive 10 @ 200, receive 10 @ 300, ship 12, adjust -2 (breakage). Opening value on Jan 1 was 0.',
    steps: [
      { text: 'Replay under FIFO. The shipment of 12 takes 10 units @ 200 and 2 @ 300.',
        question: 'What is the cost of goods sold?', options: ['2600 cents', '3000 cents', '2400 cents'], answer: 0 },
      { text: 'COGS = 2000 + 600 = 2600 cents. The adjustment of -2 consumes 2 more units @ 300 as shrinkage (not COGS). 6 units remain @ 300.',
        question: 'What is the closing value?', options: ['1800 cents', '1200 cents', '2400 cents'], answer: 0 },
      { text: 'Closing value = 6 x 300 = 1800 cents. Average inventory = (0 + 1800) / 2 = 900 cents.',
        question: 'What is turnover for January?', options: ['2.89', '1.44', '0.35'], answer: 0 },
      { text: 'Turns = 2600 / 900 = 2.89. Days on hand = round(31 x 900 / 2600) = 11. The product sells through its average stock almost three times a month, and shrinkage (600 cents) is reported separately so it does not inflate the margin picture.' },
    ],
    hints: ['FIFO: oldest layer first.'],
    explanation: 'FIFO replay, valuation and turnover chain together: COGS comes from consumed layers, closing value from remaining layers, and turnover from both. Keeping shrinkage out of COGS makes both numbers honest.',
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
