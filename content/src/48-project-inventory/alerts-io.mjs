import { lesson, module_, codeEx, fnEx, quiz, outputEx, parsonsEx, fillEx, spotEx, stepsEx, code } from '../_lib.mjs';
import { t, ref, S, has, P, INV, USABLE } from './_inv.mjs';

const M = 'alerts-io';

const ALERTS_DOC = [
  '```sql',
  'CREATE TABLE alerts(',
  '  id          INTEGER PRIMARY KEY,',
  '  product_id  INTEGER NOT NULL REFERENCES products(id),',
  "  status      TEXT NOT NULL CHECK(status IN ('open','resolved')),",
  '  level       INTEGER NOT NULL,   -- available stock when opened',
  '  opened_at   INTEGER NOT NULL,',
  '  resolved_at INTEGER',
  ');',
  "CREATE UNIQUE INDEX one_open_alert ON alerts(product_id) WHERE status = 'open';",
  '```',
].join('\n');

const AVAILABLE_SQL = 'SELECT p.reorder_point AS rp, COALESCE(l.on_hand - l.reserved, 0) AS available FROM products p LEFT JOIN stock_levels l ON l.product_id = p.id WHERE p.id = ?';

// ---------- Lesson 1: low-stock alerts ----------

const lowStock = lesson('low-stock', 'Low-Stock Alerts', `
## Tell someone before the shelf is empty

Each product has a **reorder point**: when available stock falls to it or below, it is time to order more. The project raises an **alert** so a buyer notices. Two rules make alerts useful instead of noisy:

1. **Measure available stock, not on-hand.** Units already reserved for orders are as good as gone. A product with 20 on hand and 18 reserved has 2 to sell.
2. **One open alert per product, with hysteresis.** Stock often wobbles around the threshold (sell one, a return comes back, sell one). Opening and closing an alert on every wobble floods the buyer. So an alert **opens** at \`available <= reorderPoint\` but only **resolves** once \`available > reorderPoint + margin\`. Between the two lines nothing changes.

${ALERTS_DOC}

The **partial unique index** is the database's version of rule 2: at most one row per product may have \`status = 'open'\`. Resolved alerts stay as history, as many as you like.

### Worked example: deciding what to do

\`\`\`js
function evaluateAlert(isOpen, available, reorderPoint, margin) {
  if (!isOpen && available <= reorderPoint) return 'open';
  if (isOpen && available > reorderPoint + margin) return 'resolve';
  return 'none';
}
\`\`\`

With a reorder point of 10 and a margin of 5: stock at 9 opens an alert; 11, 12, even 15 leave it open; 16 resolves it. The decision is a pure function, so it is trivial to test, and the database code around it only has to load the inputs and apply the answer.

### Reorder suggestions

An alert is more helpful with a number attached. A common rule: order enough to cover expected usage during the supplier's lead time plus the reorder point as safety stock, minus what is available and already on order, rounded **up** to the supplier's case size (\`reorderQty\`).

### Common mistakes

- Alerting on \`on_hand\`, so reserved stock hides a real shortage.
- Looking up "the alert for this product" without \`status = 'open'\`, so a resolved alert blocks new ones.
- Rounding reorder quantities down, which leaves you short every time.
`, [
  quiz({
    slug: 'quiz-alert-on-available',
    prompt: 'Product: `on_hand = 20`, `reserved = 18`, reorder point 5. Should a low-stock alert be open?',
    options: [
      'Yes: only 2 are available, which is at or below 5',
      'No: 20 on hand is above 5',
      'No: reserved stock still counts as stock until it ships',
      'Only if a shipment happened today',
    ],
    answer: 0,
    hints: ['What can still be sold?'],
    explanation: 'Reserved units are promised to orders, so the shop can only sell 2 more. Alerting on available stock catches the shortage before the shelf is empty.',
  }),
  outputEx({
    slug: 'output-hysteresis',
    prompt: 'An alert opens at or below the reorder point and only closes above reorder point + margin. Predict the output.',
    code: code`
      const rp = 10, margin = 5;
      let open = false;
      const log = [];
      for (const avail of [12, 9, 11, 10, 14, 16, 8]) {
        if (!open && avail <= rp) { open = true; log.push('open@' + avail); }
        else if (open && avail > rp + margin) { open = false; log.push('close@' + avail); }
      }
      console.log(log.join(' '));
    `,
    hints: ['Once open, values 11 to 15 change nothing.'],
    explanation: 'The alert opens at 9, stays open through 11, 10 and 14 (none is above 15), closes at 16, and opens again at 8. Without the margin, 9 → 11 → 10 would have opened, closed and reopened it.',
  }),
  stepsEx({
    slug: 'worked-one-open-alert',
    title: 'One open alert per product',
    prompt: 'Goal: guarantee that a product never has two open alerts, even if two code paths check stock at the same moment, while keeping resolved alerts as history.',
    steps: [
      { text: 'First idea: `UNIQUE(product_id)` on the alerts table.',
        question: 'What breaks with a plain unique key on product_id?', options: ['A product could never get a second alert, even after the first is resolved', 'Nothing'], answer: 0 },
      { text: 'History needs many rows per product. What must be unique is "open" rows only. SQLite supports **partial indexes**:\n\n```sql\nCREATE UNIQUE INDEX one_open_alert ON alerts(product_id) WHERE status = \'open\';\n```',
        question: 'A product has 3 resolved alerts. Can a new open one be inserted?', options: ['Yes', 'No'], answer: 0 },
      { text: 'Resolved rows are outside the index, so they never conflict. A second open row for the same product fails with a UNIQUE error. Now the code can make "open an alert" safe to call repeatedly.',
        question: 'Which statement opens an alert only if none is open, without an error?', options: ['`INSERT OR IGNORE INTO alerts(...)`', '`INSERT OR REPLACE INTO alerts(...)`', '`UPDATE alerts SET status = \'open\'`'], answer: 0 },
      { text: '`INSERT OR IGNORE` skips the row when the partial index would be violated, and `changes` tells you whether a new alert was actually created. (`OR REPLACE` would delete the existing open alert and lose its `opened_at`.)' },
    ],
    hints: ['Uniqueness can apply to a subset of rows.'],
    explanation: 'A partial unique index enforces "at most one open alert" in the database itself, so duplicate alerts are impossible no matter how the code is called. Resolved alerts stay as an unlimited history.',
    skills: ['schema-design'],
  }),
  fnEx({
    slug: 'stock-status',
    title: 'Stock status badge',
    prompt: 'Export `stockStatus(available, reorderPoint)` returning `\'out\'` when `available <= 0`, `\'low\'` when `available <= reorderPoint`, else `\'ok\'`.',
    fn: 'stockStatus',
    starter: S('stockStatus(available, reorderPoint)'),
    solution: `export function stockStatus(available, reorderPoint) {
  if (available <= 0) return 'out';
  if (available <= reorderPoint) return 'low';
  return 'ok';
}`,
    cases: [
      { args: [0, 10], expect: 'out' },
      { args: [10, 10], expect: 'low' },
      { args: [11, 10], expect: 'ok' },
      { args: [1, 0], expect: 'ok' },
      { args: [-2, 5], expect: 'out' },
    ],
    hints: ['Check the most severe case first.', "Both comparisons are inclusive: exactly 0 is `'out'` and exactly the reorder point is `'low'`."],
    explanation: 'Ordering the checks from most to least severe keeps each condition simple. A reorder point of 0 means "only warn when out", which the order handles naturally.',
  }),
  fnEx({
    slug: 'evaluate-alert',
    title: 'Alert decision with hysteresis',
    prompt: 'Export `evaluateAlert(isOpen, available, reorderPoint, margin)`. Return `\'open\'` if no alert is open and `available <= reorderPoint`; `\'resolve\'` if one is open and `available > reorderPoint + margin`; otherwise `\'none\'`.',
    fn: 'evaluateAlert',
    starter: S('evaluateAlert(isOpen, available, reorderPoint, margin)'),
    solution: `export function evaluateAlert(isOpen, available, reorderPoint, margin) {
  if (!isOpen && available <= reorderPoint) return 'open';
  if (isOpen && available > reorderPoint + margin) return 'resolve';
  return 'none';
}`,
    cases: [
      { args: [false, 9, 10, 5], expect: 'open' },
      { args: [false, 10, 10, 5], expect: 'open' },
      { args: [false, 11, 10, 5], expect: 'none' },
      { args: [true, 15, 10, 5], expect: 'none' },
      { args: [true, 16, 10, 5], expect: 'resolve' },
      { args: [true, 3, 10, 5], expect: 'none' },
      { args: [true, 11, 10, 0], expect: 'resolve' },
    ],
    hints: ['Two thresholds: one to open, a higher one to resolve.', "When an alert is already open and stock sits between the reorder point and `reorderPoint + margin`, nothing changes: return `'none'`."],
    explanation: 'The gap between the open and resolve thresholds absorbs small wobbles. With margin 0 the behavior collapses to a single threshold, which the last case shows.',
  }),
  codeEx({
    slug: 'create-alerts-table',
    title: 'Create the alerts table',
    prompt: 'Export `createAlertsTable(db)`. Create `alerts` as in the lesson (`id`, `product_id` referencing products, `status` open/resolved, `level` and `opened_at` required integers, nullable `resolved_at`) and the partial unique index `one_open_alert` that allows only one open alert per product.',
    starter: S('createAlertsTable(db)'),
    solution: `export function createAlertsTable(db) {
  db.exec(\`CREATE TABLE alerts(
    id INTEGER PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id),
    status TEXT NOT NULL CHECK(status IN ('open','resolved')),
    level INTEGER NOT NULL,
    opened_at INTEGER NOT NULL,
    resolved_at INTEGER
  );
  CREATE UNIQUE INDEX one_open_alert ON alerts(product_id) WHERE status = 'open';\`);
}`,
    tests: [
      t('one open alert, many resolved', `${has('createAlertsTable')} ${P(['alerts'])} mod.createAlertsTable(db); const ins = (pid, status) => db.prepare('INSERT INTO alerts(product_id, status, level, opened_at) VALUES (?, ?, 0, 1)').run(pid, status); ins(1, 'resolved'); ins(1, 'resolved'); ins(1, 'open'); assert.throws(() => ins(1, 'open')); ins(2, 'open'); assert.equal(db.prepare("SELECT COUNT(*) AS n FROM alerts").get().n, 4);`),
      t('column rules', `${has('createAlertsTable')} ${P(['alerts'])} mod.createAlertsTable(db); assert.throws(() => db.exec("INSERT INTO alerts(product_id, status, level, opened_at) VALUES (1, 'snoozed', 0, 1)")); assert.throws(() => db.exec("INSERT INTO alerts(product_id, status, level, opened_at) VALUES (99, 'open', 0, 1)")); assert.throws(() => db.exec("INSERT INTO alerts(product_id, status, opened_at) VALUES (1, 'open', 1)"));`),
      t('the named index lets a resolved product open a new alert', `${has('createAlertsTable')} ${P(['alerts'])} mod.createAlertsTable(db); assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = 'one_open_alert'").get()); db.exec("INSERT INTO alerts(product_id, status, level, opened_at) VALUES (3, 'open', 40, 1)"); db.exec("UPDATE alerts SET status = 'resolved', resolved_at = 5 WHERE product_id = 3"); db.exec("INSERT INTO alerts(product_id, status, level, opened_at) VALUES (3, 'open', 20, 6)"); assert.equal(count('alerts', 'product_id = 3'), 2); assert.throws(() => db.exec("INSERT INTO alerts(product_id, status, level) VALUES (2, 'open', 1)"));`),
    ],
    hints: ['Add `WHERE status = \'open\'` at the end of `CREATE UNIQUE INDEX`.', "Put the CHECK on `status`, `NOT NULL` on `level` and `opened_at`, and leave `resolved_at` nullable; the index is `CREATE UNIQUE INDEX one_open_alert ON alerts(product_id) ...`."],
    explanation: 'The partial index makes "at most one open alert per product" a database guarantee. Every later piece of alert code can rely on it.',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'check-low-stock',
    title: 'Check one product',
    prompt: `Export \`checkLowStock(db, productId, now, margin = 0)\`. Load the product's reorder point and available stock (\`on_hand - reserved\`, 0 without a balance row) and whether it has an open alert, then apply the hysteresis rule:

- open → insert an \`open\` alert with \`level = available\`, \`opened_at = now\`; return \`'opened'\`
- resolve → set the open alert to \`resolved\` with \`resolved_at = now\`; return \`'resolved'\`
- otherwise return \`'unchanged'\``,
    starter: S('checkLowStock(db, productId, now, margin = 0)'),
    solution: `export function checkLowStock(db, productId, now, margin = 0) {
  const p = db.prepare('${AVAILABLE_SQL}').get(productId);
  const isOpen = !!db.prepare("SELECT 1 FROM alerts WHERE product_id = ? AND status = 'open'").get(productId);
  if (!isOpen && p.available <= p.rp) {
    db.prepare("INSERT INTO alerts(product_id, status, level, opened_at) VALUES (?, 'open', ?, ?)").run(productId, p.available, now);
    return 'opened';
  }
  if (isOpen && p.available > p.rp + margin) {
    db.prepare("UPDATE alerts SET status = 'resolved', resolved_at = ? WHERE product_id = ? AND status = 'open'").run(now, productId);
    return 'resolved';
  }
  return 'unchanged';
}`,
    tests: [
      t('opens on available, not on hand', `${has('checkLowStock')} ${INV} stock(1, 20, 12); assert.equal(mod.checkLowStock(db, 1, 100), 'opened'); assert.deepStrictEqual(plain(db.prepare('SELECT product_id, status, level, opened_at, resolved_at FROM alerts').get()), { product_id: 1, status: 'open', level: 8, opened_at: 100, resolved_at: null }); assert.equal(mod.checkLowStock(db, 1, 101), 'unchanged'); assert.equal(count('alerts'), 1);`),
      t('resolves above the margin', `${has('checkLowStock')} ${INV} stock(1, 8); mod.checkLowStock(db, 1, 1, 5); setLevel(1, 15); assert.equal(mod.checkLowStock(db, 1, 2, 5), 'unchanged'); setLevel(1, 16); assert.equal(mod.checkLowStock(db, 1, 3, 5), 'resolved'); assert.deepStrictEqual(plain(db.prepare('SELECT status, resolved_at FROM alerts').get()), { status: 'resolved', resolved_at: 3 });`),
      t('a resolved alert does not block a new one', `${has('checkLowStock')} ${INV} stock(2, 1); mod.checkLowStock(db, 2, 1); setLevel(2, 50); mod.checkLowStock(db, 2, 2); setLevel(2, 2); assert.equal(mod.checkLowStock(db, 2, 3), 'opened'); assert.equal(count('alerts', 'product_id = 2'), 2);`),
      t('no balance row counts as 0', `${has('checkLowStock')} ${INV} assert.equal(mod.checkLowStock(db, 3, 1), 'opened'); assert.equal(db.prepare('SELECT level FROM alerts').get().level, 0);`),
    ],
    hints: ['LEFT JOIN stock_levels so a missing row gives 0.', 'The open-alert lookup must filter on `status = \'open\'`.'],
    explanation: 'The function is the pure `evaluateAlert` rule wrapped in a load step and an apply step. Storing `level` records how bad things were when the alert fired, which helps the buyer prioritize.',
    skills: ['sql-joins'],
    reviewOf: ref(M, 'low-stock', 'scan-alerts'),
  }),
  fnEx({
    slug: 'suggest-reorder',
    title: 'How many to order',
    prompt: 'Export `suggestReorder({ reorderPoint, reorderQty }, available, onOrder, dailyUsage, leadDays)`. Target = `ceil(dailyUsage * leadDays) + reorderPoint`. Need = target - (available + onOrder). If need <= 0 return 0. Otherwise, if `reorderQty > 0` round need **up** to a multiple of `reorderQty` (the case size); else return need.',
    fn: 'suggestReorder',
    starter: S('suggestReorder({ reorderPoint, reorderQty }, available, onOrder, dailyUsage, leadDays)'),
    solution: `export function suggestReorder({ reorderPoint, reorderQty }, available, onOrder, dailyUsage, leadDays) {
  const target = Math.ceil(dailyUsage * leadDays) + reorderPoint;
  const need = target - (available + onOrder);
  if (need <= 0) return 0;
  return reorderQty > 0 ? Math.ceil(need / reorderQty) * reorderQty : need;
}`,
    cases: [
      { args: [{ reorderPoint: 10, reorderQty: 50 }, 4, 0, 3, 7], expect: 50 },
      { args: [{ reorderPoint: 10, reorderQty: 20 }, 4, 0, 3, 7], expect: 40 },
      { args: [{ reorderPoint: 10, reorderQty: 0 }, 4, 0, 2.5, 3], expect: 14 },
      { args: [{ reorderPoint: 5, reorderQty: 20 }, 2, 30, 1, 7], expect: 0 },
      { args: [{ reorderPoint: 100, reorderQty: 500 }, 0, 0, 40, 14], expect: 1000 },
    ],
    hints: ['Round expected usage up before adding the reorder point.', '`Math.ceil(need / caseSize) * caseSize` rounds up to a whole case.'],
    explanation: 'Usage during the lead time plus safety stock is what you must have when the order arrives. Stock already on order counts, so you do not order twice. Rounding up to the case size means you never end up short because of packaging.',
  }),
  codeEx({
    slug: 'average-daily-usage',
    title: 'Average daily usage',
    prompt: 'Export `averageDailyUsage(db, productId, days, now)`. Sum the units shipped (the absolute value of `ship` movements) with `now - days * 86400000 < at <= now`, divide by `days`, and round to 2 decimals. Returns, adjustments and receipts do not count.',
    starter: S('averageDailyUsage(db, productId, days, now)'),
    solution: `const DAY = 86400000;

export function averageDailyUsage(db, productId, days, now) {
  const shipped = db.prepare("SELECT COALESCE(-SUM(qty), 0) AS n FROM stock_movements WHERE product_id = ? AND kind = 'ship' AND at > ? AND at <= ?")
    .get(productId, now - days * DAY, now).n;
  return Math.round((shipped / days) * 100) / 100;
}`,
    tests: [
      t('averages shipped units', `${has('averageDailyUsage')} ${INV} const D = 86400000; const now = 30 * D; mv(1, 'receive', 100, now - 20 * D, { cost: 1 }); mv(1, 'ship', -10, now - 5 * D); mv(1, 'ship', -11, now - D); mv(1, 'return', 2, now - D); mv(1, 'adjust', -4, now - D, { reason: 'x' }); mv(1, 'ship', -50, now - 8 * D); assert.equal(mod.averageDailyUsage(db, 1, 7, now), 3); assert.equal(mod.averageDailyUsage(db, 1, 30, now), 2.37);`),
      t('window boundaries', `${has('averageDailyUsage')} ${INV} const D = 86400000; const now = 10 * D; mv(2, 'receive', 100, 1, { cost: 1 }); mv(2, 'ship', -7, now - 7 * D); mv(2, 'ship', -7, now); assert.equal(mod.averageDailyUsage(db, 2, 7, now), 1);`),
      t('no shipments', `${has('averageDailyUsage')} ${INV} assert.strictEqual(mod.averageDailyUsage(db, 3, 7, 1000), 0);`),
    ],
    hints: ['Shipments are negative, so negate the sum.', 'Round with `Math.round(x * 100) / 100`.'],
    explanation: 'The ledger already has everything needed for demand forecasting. Counting only shipments keeps returns and corrections from distorting usage, and the half-open window means a shipment exactly `days` ago is not counted twice across consecutive windows.',
    skills: ['sql-aggregation', 'date-math'],
  }),
  parsonsEx({
    slug: 'parsons-evaluate-alert',
    title: 'The hysteresis rule',
    prompt: 'Arrange the lines into `evaluateAlert`.',
    lines: [
      'function evaluateAlert(isOpen, available, reorderPoint, margin) {',
      "  if (!isOpen && available <= reorderPoint) return 'open';",
      "  if (isOpen && available > reorderPoint + margin) return 'resolve';",
      "  return 'none';",
      '}',
    ],
    distractors: ["  if (isOpen && available > reorderPoint) return 'resolve';"],
    hints: ['The resolve threshold is higher than the open threshold.'],
    explanation: 'Open at or below the reorder point; resolve only above reorder point plus margin. The distractor drops the margin, which brings back the open/close flapping hysteresis exists to prevent.',
  }),
  spotEx({
    slug: 'spot-resolved-blocks',
    title: 'No second alert',
    prompt: 'A product dropped low in March and its alert was resolved in April. In May it is low again, but `checkLowStock` keeps returning `"unchanged"` and no new alert appears. Click the faulty line.',
    code: code`
      function checkLowStock(db, productId, now) {
        const p = loadAvailable(db, productId);
        const isOpen = !!db.prepare('SELECT 1 FROM alerts WHERE product_id = ?').get(productId);
        if (!isOpen && p.available <= p.rp) {
          openAlert(db, productId, p.available, now);
          return 'opened';
        }
        if (isOpen && p.available > p.rp) {
          resolveAlert(db, productId, now);
          return 'resolved';
        }
        return 'unchanged';
      }`,
    bugLines: [3],
    hints: ['Which alerts does the lookup on line 3 find?'],
    explanation: 'Line 3 finds the old **resolved** alert, so `isOpen` is true and no new alert opens (and the product is not above the threshold, so nothing resolves either). The lookup needs `AND status = \'open\'`.',
    skills: ['debugging'],
  }),
  fillEx({
    slug: 'fill-partial-index',
    title: 'Partial unique index',
    prompt: 'Complete the index so each product has at most one open alert, while resolved alerts are unlimited.',
    template: "CREATE ___ INDEX one_open_alert ON alerts(product_id) ___ status = 'open';",
    blanks: [['UNIQUE', 'unique'], ['WHERE', 'where']],
    hints: ['A partial index has a filter clause.'],
    explanation: '`UNIQUE` enforces the rule; `WHERE status = \'open\'` limits it to open rows, so history is not constrained.',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'low-stock-report',
    title: 'The buyer\'s report',
    prompt: 'Export `lowStockReport(db)`. Return `[{ sku, available, reorderPoint, shortBy }]` for **active** products whose available stock (`on_hand - reserved`, 0 without a balance row) is at or below their reorder point. `shortBy = reorderPoint - available`. Order by `shortBy` descending, then SKU.',
    starter: S('lowStockReport(db)'),
    solution: `export function lowStockReport(db) {
  return db.prepare(\`SELECT sku, available, reorderPoint, reorderPoint - available AS shortBy FROM (
      SELECT p.sku, COALESCE(l.on_hand - l.reserved, 0) AS available, p.reorder_point AS reorderPoint
      FROM products p LEFT JOIN stock_levels l ON l.product_id = p.id
      WHERE p.active = 1
    ) WHERE available <= reorderPoint
    ORDER BY shortBy DESC, sku\`).all().map((r) => ({ sku: r.sku, available: r.available, reorderPoint: r.reorderPoint, shortBy: r.shortBy }));
}`,
    tests: [
      t('lists low products by urgency', `${has('lowStockReport')} ${INV} stock(1, 20, 15); stock(2, 30); assert.deepStrictEqual(mod.lowStockReport(db), [{ sku: 'BOL-003', available: 0, reorderPoint: 100, shortBy: 100 }, { sku: 'WID-001', available: 5, reorderPoint: 10, shortBy: 5 }]);`),
      t('ties by sku, archived hidden, threshold inclusive', `${has('lowStockReport')} ${INV} stock(1, 10); stock(2, 5); stock(3, 500); assert.deepStrictEqual(mod.lowStockReport(db).map((r) => r.sku), ['GAD-002', 'WID-001']); db.exec('UPDATE products SET active = 0 WHERE id = 2'); assert.deepStrictEqual(mod.lowStockReport(db).map((r) => r.sku), ['WID-001']);`),
      t('reserved units reduce available stock', `${has('lowStockReport')} ${INV} stock(2, 8, 4); stock(3, 150, 60); assert.deepStrictEqual(mod.lowStockReport(db), [{ sku: 'BOL-003', available: 90, reorderPoint: 100, shortBy: 10 }, { sku: 'WID-001', available: 0, reorderPoint: 10, shortBy: 10 }, { sku: 'GAD-002', available: 4, reorderPoint: 5, shortBy: 1 }]);`),
    ],
    hints: ['Compute `available` in a subquery, then filter and sort on it.', "`COALESCE(l.on_hand - l.reserved, 0)` after a LEFT JOIN gives 0 for products with no balance row; keep `p.active = 1` in the inner query."],
    explanation: 'Sorting by how far below the reorder point each product is puts the most urgent buys first. A product with no balance row has nothing to sell, so it correctly shows up as fully short.',
    skills: ['sql-joins'],
  }),
  codeEx({
    slug: 'scan-alerts',
    title: 'Challenge: the nightly alert scan',
    difficulty: 3,
    prompt: `Export \`scanAlerts(db, now, margin = 0)\`. In **one** transaction:

- For every **active** product, apply the hysteresis rule (open with \`level = available\`, or resolve).
- Any **archived** product that still has an open alert gets it resolved (nobody reorders an archived product).
- Return \`{ opened: [skus], resolved: [skus] }\`, each sorted by SKU.

On any error, roll back everything and rethrow.`,
    starter: S('scanAlerts(db, now, margin = 0)'),
    solution: `export function scanAlerts(db, now, margin = 0) {
  const rows = db.prepare(\`SELECT p.id, p.sku, p.active, p.reorder_point AS rp,
      COALESCE(l.on_hand - l.reserved, 0) AS available,
      EXISTS(SELECT 1 FROM alerts a WHERE a.product_id = p.id AND a.status = 'open') AS isOpen
    FROM products p LEFT JOIN stock_levels l ON l.product_id = p.id
    ORDER BY p.sku\`).all();
  const open = db.prepare("INSERT INTO alerts(product_id, status, level, opened_at) VALUES (?, 'open', ?, ?)");
  const close = db.prepare("UPDATE alerts SET status = 'resolved', resolved_at = ? WHERE product_id = ? AND status = 'open'");
  const out = { opened: [], resolved: [] };
  db.exec('BEGIN');
  try {
    for (const r of rows) {
      if (!r.active) {
        if (r.isOpen) { close.run(now, r.id); out.resolved.push(r.sku); }
      } else if (!r.isOpen && r.available <= r.rp) {
        open.run(r.id, r.available, now);
        out.opened.push(r.sku);
      } else if (r.isOpen && r.available > r.rp + margin) {
        close.run(now, r.id);
        out.resolved.push(r.sku);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return out;
}`,
    tests: [
      t('opens and resolves in one pass', `${has('scanAlerts')} ${INV} stock(1, 8); stock(2, 30); stock(3, 600); assert.deepStrictEqual(mod.scanAlerts(db, 10), { opened: ['WID-001'], resolved: [] }); setLevel(1, 50); setLevel(2, 1); assert.deepStrictEqual(mod.scanAlerts(db, 20), { opened: ['GAD-002'], resolved: ['WID-001'] }); assert.deepStrictEqual(mod.scanAlerts(db, 30), { opened: [], resolved: [] }); assert.equal(count('alerts'), 2);`),
      t('margin and sorting', `${has('scanAlerts')} ${INV} stock(1, 1); stock(2, 1); stock(3, 1); assert.deepStrictEqual(mod.scanAlerts(db, 1, 5).opened, ['BOL-003', 'GAD-002', 'WID-001']); setLevel(1, 15); setLevel(2, 11); setLevel(3, 106); assert.deepStrictEqual(mod.scanAlerts(db, 2, 5), { opened: [], resolved: ['BOL-003', 'GAD-002'] });`),
      t('archived products are closed out', `${has('scanAlerts')} ${INV} stock(1, 1); stock(3, 600); stock(2, 30); mod.scanAlerts(db, 1); db.exec('UPDATE products SET active = 0 WHERE id = 1'); assert.deepStrictEqual(mod.scanAlerts(db, 2), { opened: [], resolved: ['WID-001'] }); db.exec("UPDATE products SET active = 0 WHERE id = 2"); setLevel(2, 0); assert.deepStrictEqual(mod.scanAlerts(db, 3), { opened: [], resolved: [] });`),
      t('a failure rolls back the whole scan', `${has('scanAlerts')} ${INV} stock(1, 1); stock(2, 1); db.exec("CREATE TRIGGER boom BEFORE INSERT ON alerts WHEN NEW.product_id = 2 BEGIN SELECT RAISE(ABORT, 'boom'); END"); assert.throws(() => mod.scanAlerts(db, 1), /boom/); assert.equal(count('alerts'), 0); ${USABLE}`),
    ],
    hints: ['Load every product with its available stock and an `EXISTS` flag for open alerts, sorted by SKU.', 'Handle archived products first in the loop.', 'Wrap the writes in BEGIN / COMMIT with ROLLBACK in catch.'],
    explanation: 'One query gathers the inputs, the pure rule decides, and one transaction applies all the decisions, so a crash halfway never leaves half the catalog evaluated. Closing alerts on archived products keeps the buyer\'s inbox about things that can actually be reordered.',
    skills: ['sql-transactions', 'background-jobs'],
  }),
]);

// ---------- Lesson 2: CSV import & export ----------

const PARSE_CSV = `export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i += 2; continue; }
      if (c === '"') { inQuotes = false; i++; continue; }
      field += c; i++; continue;
    }
    if (c === '"') { inQuotes = true; i++; continue; }
    if (c === ',') { row.push(field); field = ''; i++; continue; }
    if (c === '\\r' || c === '\\n') {
      row.push(field);
      field = '';
      if (!(row.length === 1 && row[0] === '')) rows.push(row);
      row = [];
      i += c === '\\r' && text[i + 1] === '\\n' ? 2 : 1;
      continue;
    }
    field += c; i++;
  }
  if (inQuotes) throw new Error('unclosed quote');
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}`;

const MAP_HEADER = `export function mapHeader(header, required, optional = []) {
  const known = [...required, ...optional];
  const index = {};
  const errors = [];
  header.forEach((raw, i) => {
    const name = raw.trim().toLowerCase();
    if (!known.includes(name)) return;
    if (name in index) errors.push('duplicate column: ' + name);
    else index[name] = i;
  });
  for (const name of required) if (!(name in index)) errors.push('missing column: ' + name);
  return errors.length ? { ok: false, errors } : { ok: true, index };
}`;

const PARSE_MONEY = `export function parseMoney(text) {
  if (typeof text !== 'string') return null;
  const s = text.trim().replace(/^\\$/, '');
  if (!/^(\\d{1,3}(,\\d{3})+|\\d+)(\\.\\d{1,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.replaceAll(',', '').split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}`;

const ROW_TO_INPUT = `export function rowToProductInput(cells, index) {
  const cell = (k) => (index[k] === undefined ? '' : (cells[index[k]] ?? '').trim());
  const out = { sku: cell('sku'), name: cell('name'), unitCostCents: parseMoney(cell('unit_cost')), priceCents: parseMoney(cell('price')) };
  for (const [col, field] of [['reorder_point', 'reorderPoint'], ['reorder_qty', 'reorderQty']]) {
    const v = cell(col);
    if (v !== '') out[field] = /^\\d+$/.test(v) ? Number(v) : v;
  }
  return out;
}`;

const NORMALIZE_SKU = `export function normalizeSku(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().toUpperCase().replace(/[\\s_]+/g, '-');
  if (s.length < 3 || s.length > 32) return null;
  return /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(s) ? s : null;
}`;

const VALIDATE_PRODUCT = `export function validateProduct(input) {
  const errors = {};
  const sku = normalizeSku(input.sku);
  if (sku === null) errors.sku = 'invalid sku';
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 1 || name.length > 120) errors.name = 'name must be 1-120 characters';
  for (const f of ['unitCostCents', 'priceCents']) {
    if (!Number.isInteger(input[f]) || input[f] < 0) errors[f] = 'must be whole cents >= 0';
  }
  const counts = {};
  for (const f of ['reorderPoint', 'reorderQty']) {
    counts[f] = input[f] ?? 0;
    if (!Number.isInteger(counts[f]) || counts[f] < 0) errors[f] = 'must be a whole number >= 0';
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { sku, name, unitCostCents: input.unitCostCents, priceCents: input.priceCents, ...counts } };
}`;

const CSV_CELL = `export function csvCell(value) {
  if (value === null || value === undefined) return '';
  let s = String(value);
  if (typeof value === 'string' && /^[=+\\-@\\t\\r]/.test(s)) s = "'" + s;
  if (/[",\\r\\n]/.test(s)) s = '"' + s.replaceAll('"', '""') + '"';
  return s;
}`;

const FORMAT_CENTS = `export function formatCents(cents) {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const dollars = String(Math.floor(abs / 100)).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ',');
  return sign + '$' + dollars + '.' + String(abs % 100).padStart(2, '0');
}`;

const csvIo = lesson('csv-io', 'CSV Import & Export', `
## Spreadsheets are the real API

Most inventory data arrives in spreadsheets: a supplier's catalog, a count sheet, last year's stock list. The project imports and exports **CSV** (comma-separated values). The format looks trivial, which is exactly why naive code breaks on real files.

### CSV in four rules

1. Fields are separated by commas and rows by line breaks (\`\\n\` or \`\\r\\n\`).
2. A field containing a comma, a quote, or a line break is wrapped in double quotes: \`"Widget, large"\`.
3. A quote inside a quoted field is doubled: \`"12"" ruler"\` means \`12" ruler\`.
4. A quoted field may span several lines.

\`line.split(',')\` breaks rule 2 immediately, so the project parses character by character with an "inside quotes" flag.

### The import pipeline

\`\`\`
text → parseCsv → rows → mapHeader → index → rowToProductInput → validateProduct → report
\`\`\`

Each stage is a small pure function you can test alone. The result is a **report**: valid products plus a list of \`{ line, errors }\`. An import never stops at the first bad row; the person fixing the file wants every problem at once, with line numbers that match their spreadsheet (the header is line 1).

### Worked example: mapping the header

\`\`\`js
mapHeader(['SKU', ' Name ', 'price', 'colour', 'unit_cost'], ['sku', 'name', 'unit_cost', 'price'])
// → { ok: true, index: { sku: 0, name: 1, price: 2, unit_cost: 4 } }
\`\`\`

Column names are trimmed and lowercased, unknown columns (\`colour\`) are ignored, and the result says where each known column lives. Rows are then read by name (\`cells[index.price]\`), so a supplier who reorders their columns does not break the import.

### Exporting safely

Exports need the reverse: quote fields that contain commas, quotes or newlines, and double inner quotes. One more rule matters because people open exports in spreadsheet programs: a cell starting with \`=\`, \`+\`, \`-\` or \`@\` can be run as a **formula**. Text cells starting with those characters get a leading \`'\` so they display as text (CSV injection defense).

### Common mistakes

- \`split(',')\` and \`split('\\n')\`.
- Reporting array indexes as line numbers (off by one because of the header).
- Writing valid rows while other rows failed, leaving a half-imported catalog.
- Exporting user-entered text without the formula guard.
`, [
  quiz({
    slug: 'quiz-report-not-throw',
    prompt: 'A 500-row supplier file has bad prices on rows 12, 87 and 340. What should the import do?',
    options: [
      'Report all three rows with line numbers and import nothing until the file is fixed',
      'Import rows 1-11, stop at row 12, and ask the user to resend the rest of the file',
      'Skip the three bad rows silently and import the other rows, so the good data is not lost',
      'Throw on row 12 with a generic error',
    ],
    answer: 0,
    hints: ['Think about the person fixing the spreadsheet.'],
    explanation: 'One report with every problem lets someone fix the file in one pass. Importing nothing keeps the catalog consistent; silently skipping rows would leave products missing without anyone noticing.',
  }),
  outputEx({
    slug: 'output-naive-split',
    prompt: 'Predict what naive splitting does to a quoted field.',
    code: code`
      const line = 'WID-001,"Widget, large",250';
      const parts = line.split(',');
      console.log(parts.length);
      console.log(parts[1]);
      console.log(parts[2]);
    `,
    hints: ['split does not know about quotes.'],
    explanation: 'The comma inside the quotes is treated as a separator, so three fields become four, the name is cut in half with its quote still attached, and every later column shifts by one.',
  }),
  stepsEx({
    slug: 'worked-parse-quotes',
    title: 'Parsing a quoted field',
    prompt: 'Goal: parse `A,"x, ""y""",B` into `["A", \'x, "y"\', "B"]` with one pass and an `inQuotes` flag.',
    steps: [
      { text: 'Read `A`, then a comma outside quotes: push `"A"` as a field. Next char is `"` and we are not in quotes.',
        question: 'What should the parser do with this opening quote?', options: ['Set inQuotes = true and not add it to the field', 'Add it to the field', 'Start a new row'], answer: 0 },
      { text: 'Inside quotes, `x`, `,` and space are plain characters, so the field becomes `x, `. Next comes `""`.',
        question: 'Inside quotes, what does `""` mean?', options: ['One literal quote character', 'End of the field', 'An empty field'], answer: 0 },
      { text: 'A doubled quote inside a quoted field is one literal `"`, so the parser adds `"` and skips both characters. After `y` comes `""` again, then a single `"`.',
        question: 'What does that final single quote (followed by a comma) do?', options: ['Closes the quoted section', 'Adds a quote to the field'], answer: 0 },
      { text: 'A single quote followed by anything other than another quote ends the quoted section. The comma after it is outside quotes, so the field `x, "y"` is pushed, and `B` follows. At a line break outside quotes, the row is finished; inside quotes, the line break would simply be part of the field.' },
    ],
    hints: ['Look one character ahead when you see a quote inside quotes.'],
    explanation: 'Two states (inside or outside quotes) and a one-character lookahead handle every CSV rule, including multi-line fields. That is why the parser walks characters instead of splitting lines.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'parse-csv',
    title: 'Parse CSV',
    prompt: `Export \`parseCsv(text)\` returning an array of rows (arrays of strings).

- Commas separate fields; \`\\n\` or \`\\r\\n\` end rows.
- Quoted fields may contain commas, line breaks, and doubled quotes (\`""\` → \`"\`).
- Completely empty lines are skipped, and a trailing line break does not add a row.
- Throw \`Error('unclosed quote')\` if the text ends inside quotes.`,
    fn: 'parseCsv',
    starter: S('parseCsv(text)'),
    solution: PARSE_CSV,
    cases: [
      { args: ['sku,name\nWID-001,Widget\n'], expect: [['sku', 'name'], ['WID-001', 'Widget']] },
      { args: ['a,"b, c",d'], expect: [['a', 'b, c', 'd']] },
      { args: ['"12"" ruler",x\r\ny,'], expect: [['12" ruler', 'x'], ['y', '']] },
      { args: ['"line1\nline2",z\n\n\nq'], expect: [['line1\nline2', 'z'], ['q']] },
      { args: [''], expect: [] },
      { args: [',\n'], expect: [['', '']] },
    ],
    hints: ['Track `row`, `field`, and `inQuotes` while walking the string.', 'Inside quotes, `""` adds one quote; a single `"` closes the section.', 'At the end, push the last field and row if anything is pending, and throw if still in quotes.'],
    explanation: 'The character loop handles quoting, escaped quotes and multi-line fields in one pass. Skipping empty lines tolerates trailing blank lines from spreadsheet exports, while a line containing only a comma is real data (two empty fields).',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'map-header',
    title: 'Map the header row',
    prompt: 'Export `mapHeader(header, required, optional = [])`. Trim and lowercase each header cell. Build `index` (column name → position) for known names (required or optional); ignore unknown columns. Collect errors: `\'duplicate column: <name>\'` for a known name seen again (in header order), then `\'missing column: <name>\'` for each absent required name (in `required` order). Return `{ ok: true, index }` or `{ ok: false, errors }`.',
    fn: 'mapHeader',
    starter: S('mapHeader(header, required, optional = [])'),
    solution: MAP_HEADER,
    cases: [
      { args: [['SKU', ' Name ', 'price', 'colour', 'unit_cost'], ['sku', 'name', 'unit_cost', 'price']], expect: { ok: true, index: { sku: 0, name: 1, price: 2, unit_cost: 4 } } },
      { args: [['sku', 'name', 'unit_cost', 'price', 'Reorder_Point'], ['sku', 'name', 'unit_cost', 'price'], ['reorder_point', 'reorder_qty']], expect: { ok: true, index: { sku: 0, name: 1, unit_cost: 2, price: 3, reorder_point: 4 } } },
      { args: [['sku', 'name', 'SKU'], ['sku', 'name', 'unit_cost', 'price']], expect: { ok: false, errors: ['duplicate column: sku', 'missing column: unit_cost', 'missing column: price'] } },
    ],
    hints: ['`name in index` tells you whether a column was already seen.', "Loop over the header once with its position: a known name already in `index` is a duplicate, otherwise record its position. Check the required names only after the loop."],
    explanation: 'Reading by column name makes the import robust to column order and extra columns. Duplicate columns are an error because there is no safe way to know which one the user meant.',
    skills: ['crud-validation'],
  }),
  fnEx({
    slug: 'row-to-product-input',
    title: 'Row to product input',
    prompt: `Export \`rowToProductInput(cells, index)\`. Include your \`parseMoney\` in the file. Read cells by name (missing → \`''\`), trimmed:

- \`{ sku, name, unitCostCents: parseMoney(unit_cost), priceCents: parseMoney(price) }\`
- \`reorder_point\` → \`reorderPoint\`, \`reorder_qty\` → \`reorderQty\`: leave the key out when the cell is empty; use \`Number(v)\` when the cell is all digits; otherwise keep the raw string (so validation reports it).`,
    fn: 'rowToProductInput',
    starter: S('rowToProductInput(cells, index)'),
    solution: `${PARSE_MONEY}

${ROW_TO_INPUT}`,
    cases: [
      { args: [['wid-001', ' Widget ', '2.50', '$5'], { sku: 0, name: 1, unit_cost: 2, price: 3 }], expect: { sku: 'wid-001', name: 'Widget', unitCostCents: 250, priceCents: 500 } },
      { args: [['GAD-002', 'Gadget', '12', '20.00', '5', ''], { sku: 0, name: 1, unit_cost: 2, price: 3, reorder_point: 4, reorder_qty: 5 }], expect: { sku: 'GAD-002', name: 'Gadget', unitCostCents: 1200, priceCents: 2000, reorderPoint: 5 } },
      { args: [['BOL-003', 'Bolt', 'free', '0.15', 'ten'], { sku: 0, name: 1, unit_cost: 2, price: 3, reorder_point: 4 }], expect: { sku: 'BOL-003', name: 'Bolt', unitCostCents: null, priceCents: 15, reorderPoint: 'ten' } },
      { args: [['NUT-4'], { sku: 0, name: 1, unit_cost: 2, price: 3 }], expect: { sku: 'NUT-4', name: '', unitCostCents: null, priceCents: null } },
    ],
    hints: ['A small `cell(name)` helper keeps the lookups readable.', 'Leave bad values in place; `validateProduct` will report them.'],
    explanation: 'This stage only translates spreadsheet text into the shape the validator expects. It does not judge: an unparseable price becomes `null` and a word in a count column stays a string, so the validator produces the same messages a form would.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'import-report',
    title: 'Challenge: the import report',
    difficulty: 3,
    prompt: `Export \`importReport(text)\` for a product CSV. Put your \`parseCsv\`, \`mapHeader\`, \`parseMoney\`, \`rowToProductInput\`, \`normalizeSku\` and \`validateProduct\` in the file. Return \`{ valid, errors }\`:

- No rows → \`errors: [{ line: 1, errors: { file: 'empty file' } }]\`.
- Header: required \`sku, name, unit_cost, price\`, optional \`reorder_point, reorder_qty\`. On header errors → \`errors: [{ line: 1, errors: { header: <the messages joined with '; '> } }]\` and no rows are read.
- Each data row (line = its position in the file, header is line 1): build the input, validate it, and either push \`{ line, errors }\` or the validated value to \`valid\`.
- A valid row whose normalized SKU already appeared in an earlier valid row → \`{ line, errors: { sku: 'duplicate sku in file' } }\`.`,
    starter: S('importReport(text)'),
    solution: `${PARSE_CSV}

${MAP_HEADER}

${PARSE_MONEY}

${ROW_TO_INPUT}

${NORMALIZE_SKU}

${VALIDATE_PRODUCT}

export function importReport(text) {
  const rows = parseCsv(text);
  if (rows.length === 0) return { valid: [], errors: [{ line: 1, errors: { file: 'empty file' } }] };
  const head = mapHeader(rows[0], ['sku', 'name', 'unit_cost', 'price'], ['reorder_point', 'reorder_qty']);
  if (!head.ok) return { valid: [], errors: [{ line: 1, errors: { header: head.errors.join('; ') } }] };
  const valid = [];
  const errors = [];
  const seen = new Set();
  for (let i = 1; i < rows.length; i++) {
    const line = i + 1;
    const result = validateProduct(rowToProductInput(rows[i], head.index));
    if (!result.ok) errors.push({ line, errors: result.errors });
    else if (seen.has(result.value.sku)) errors.push({ line, errors: { sku: 'duplicate sku in file' } });
    else { seen.add(result.value.sku); valid.push(result.value); }
  }
  return { valid, errors };
}`,
    tests: [
      t('valid file', `${has('importReport')} const csv = 'SKU,Name,Unit_Cost,Price,Reorder_Point\\r\\nwid-001,Widget,2.50,5.00,10\\r\\nGAD-002,"Gadget, deluxe",12,"1,200.00",\\r\\n'; assert.deepStrictEqual(mod.importReport(csv), { valid: [ { sku: 'WID-001', name: 'Widget', unitCostCents: 250, priceCents: 500, reorderPoint: 10, reorderQty: 0 }, { sku: 'GAD-002', name: 'Gadget, deluxe', unitCostCents: 1200, priceCents: 120000, reorderPoint: 0, reorderQty: 0 } ], errors: [] });`),
      t('row errors with spreadsheet line numbers', `${has('importReport')} const csv = 'sku,name,unit_cost,price\\nWID-001,Widget,2.50,5\\nx,Thing,1,1\\nGAD-002,,abc,2\\nwid_001,Widget again,1,1\\n'; const r = mod.importReport(csv); assert.equal(r.valid.length, 1); assert.deepStrictEqual(r.errors, [ { line: 3, errors: { sku: 'invalid sku' } }, { line: 4, errors: { name: 'name must be 1-120 characters', unitCostCents: 'must be whole cents >= 0' } }, { line: 5, errors: { sku: 'duplicate sku in file' } } ]);`),
      t('header problems', `${has('importReport')} assert.deepStrictEqual(mod.importReport('sku,name,cost,price,SKU\\nA,B,1,1\\n'), { valid: [], errors: [{ line: 1, errors: { header: 'duplicate column: sku; missing column: unit_cost' } }] }); assert.deepStrictEqual(mod.importReport('\\n\\n'), { valid: [], errors: [{ line: 1, errors: { file: 'empty file' } }] });`),
    ],
    hints: ['Stop early on an empty file or a bad header.', 'Line number = row index + 1, because row 0 is the header on line 1.', 'Only add a SKU to the "seen" set when the row is valid.'],
    explanation: 'The report is a composition of small, separately tested stages, which is why it can stay readable. Line numbers that match the spreadsheet (header = 1) are what make the report usable. Duplicate detection works on the normalized SKU, so `WID-001` and `wid_001` are caught as the same product.',
    skills: ['crud-validation', 'data-transformation'],
  }),
  fnEx({
    slug: 'parse-count-sheet',
    title: 'Read a count sheet',
    prompt: `Staff return cycle counts as CSV with columns \`sku\` and \`counted\` (any order, any case, extra columns allowed). Export \`parseCountSheet(text)\`, reusing your \`parseCsv\`, \`mapHeader\` and \`normalizeSku\`. Return \`{ counts: [{ sku, counted }], errors: [{ line, error }] }\`:

- Header errors → \`{ counts: [], errors: [{ line: 1, error: <messages joined with '; '> }] }\`.
- Per data row (header is line 1): invalid SKU → \`'invalid sku'\`; \`counted\` not all digits (after trim) → \`'invalid count'\`; a SKU already counted earlier → \`'duplicate sku in file'\`. Otherwise push \`{ sku: <normalized>, counted: <number> }\`.`,
    fn: 'parseCountSheet',
    starter: S('parseCountSheet(text)'),
    solution: `${PARSE_CSV}

${MAP_HEADER}

${NORMALIZE_SKU}

export function parseCountSheet(text) {
  const rows = parseCsv(text);
  const head = mapHeader(rows[0] ?? [], ['sku', 'counted']);
  if (!head.ok) return { counts: [], errors: [{ line: 1, error: head.errors.join('; ') }] };
  const counts = [];
  const errors = [];
  const seen = new Set();
  for (let i = 1; i < rows.length; i++) {
    const line = i + 1;
    const sku = normalizeSku(rows[i][head.index.sku] ?? '');
    const raw = (rows[i][head.index.counted] ?? '').trim();
    if (sku === null) errors.push({ line, error: 'invalid sku' });
    else if (!/^\\d+$/.test(raw)) errors.push({ line, error: 'invalid count' });
    else if (seen.has(sku)) errors.push({ line, error: 'duplicate sku in file' });
    else { seen.add(sku); counts.push({ sku, counted: Number(raw) }); }
  }
  return { counts, errors };
}`,
    cases: [
      { args: ['Counted,Aisle,SKU\n35,A4,wid-001\n0,B1,gad 002\n'], expect: { counts: [{ sku: 'WID-001', counted: 35 }, { sku: 'GAD-002', counted: 0 }], errors: [] } },
      { args: ['sku,counted\nWID-001,12\n??,4\nBOL-003,-1\nwid_001,9\nGAD-002, 7 \n'], expect: { counts: [{ sku: 'WID-001', counted: 12 }, { sku: 'GAD-002', counted: 7 }], errors: [{ line: 3, error: 'invalid sku' }, { line: 4, error: 'invalid count' }, { line: 5, error: 'duplicate sku in file' }] } },
      { args: ['sku,qty\nWID-001,1\n'], expect: { counts: [], errors: [{ line: 1, error: 'missing column: counted' }] } },
    ],
    hints: ['Same pipeline shape as the product import: parse, map header, validate each row.', "The header is line 1, so the data row at index `i` of the parsed rows is line `i + 1`. Keep a `Set` of normalized SKUs to spot duplicates, and run the checks in the order the prompt lists them."],
    explanation: 'A second file format reuses the same parser and header mapper with different row rules. The output feeds straight into `cycleCount` from the ledger module, one call per count.',
    skills: ['crud-validation'],
    reviewOf: ref(M, 'csv-io', 'import-report'),
  }),
  spotEx({
    slug: 'spot-line-numbers',
    title: 'Wrong line in the report',
    prompt: 'The import report says "line 2: bad price", but in the spreadsheet the bad price is on line 3. Line 1 is the header. Click the faulty line.',
    code: code`
      function importErrors(rows) {
        const errors = [];
        for (let i = 1; i < rows.length; i++) {
          const result = validateRow(rows[i]);
          if (!result.ok) errors.push({ line: i, errors: result.errors });
        }
        return errors;
      }`,
    bugLines: [5],
    hints: ['`rows[0]` is the header on spreadsheet line 1. Which line is `rows[2]` on?'],
    explanation: 'Array index `i` is zero-based while spreadsheet lines start at 1, so the report is off by one. Line 5 should push `line: i + 1`.',
    skills: ['debugging'],
  }),
  fnEx({
    slug: 'csv-cell',
    title: 'One safe CSV cell',
    prompt: 'Export `csvCell(value)`. `null`/`undefined` → `\'\'`. Convert to a string. If the value is a **string** starting with `=`, `+`, `-`, `@`, tab or carriage return, prefix it with `\'` (formula guard). Then, if it contains a quote, comma, `\\r` or `\\n`, wrap it in double quotes and double any inner quotes. Numbers are never prefixed.',
    fn: 'csvCell',
    starter: S('csvCell(value)'),
    solution: CSV_CELL,
    cases: [
      { args: ['Widget'], expect: 'Widget' },
      { args: ['Widget, large'], expect: '"Widget, large"' },
      { args: ['12" ruler'], expect: '"12"" ruler"' },
      { args: ['=SUM(A1:A9)'], expect: "'=SUM(A1:A9)" },
      { args: ['-5'], expect: "'-5" },
      { args: [-5], expect: '-5' },
      { args: [null], expect: '' },
      { args: ['@cmd,x'], expect: '"\'@cmd,x"' },
      { args: ['two\nlines'], expect: '"two\nlines"' },
    ],
    hints: ['Apply the formula guard before quoting.', '`replaceAll(\'"\', \'""\')` doubles quotes.'],
    explanation: 'Quoting keeps the file parseable; the guard keeps it safe to open. Product names are user-entered text, and a name like `=HYPERLINK(...)` would otherwise run as a formula in whoever opens the export. Real numbers stay numbers, so `-5` remains usable in calculations.',
    skills: ['injection-defense'],
  }),
  parsonsEx({
    slug: 'parsons-csv-cell',
    title: 'Build a CSV cell',
    prompt: 'Arrange the lines into `csvCell`. The formula guard must run before quoting.',
    lines: [
      'function csvCell(value) {',
      "  if (value === null || value === undefined) return '';",
      '  let s = String(value);',
      "  if (typeof value === 'string' && /^[=+\\-@]/.test(s)) s = \"'\" + s;",
      "  if (/[\",\\r\\n]/.test(s)) s = '\"' + s.replaceAll('\"', '\"\"') + '\"';",
      '  return s;',
      '}',
    ],
    distractors: ["  if (/[\",\\r\\n]/.test(s)) s = '\"' + s + '\"';"],
    hints: ['Quoting must also escape inner quotes.'],
    explanation: 'Handle empty values, stringify, guard formulas, then quote. If the guard ran after quoting, the cell would start with `"` and the guard would never fire. The distractor quotes without doubling inner quotes, which breaks the file on `12" ruler`.',
  }),
  fillEx({
    slug: 'fill-export-row',
    title: 'Writing rows',
    prompt: 'Complete the export: escape quotes inside quoted cells, test for the formula guard, and join rows with Windows-style line endings (type the escape sequence).',
    template: "const quoted = '\"' + s.replaceAll('\"', '___') + '\"';\nif (/^[=+\\-@]/.___(s)) s = \"'\" + s;\nconst csv = lines.join('___') + '\\r\\n';",
    blanks: [['""'], ['test'], ['\\r\\n']],
    hints: ['A quote inside a quoted field is written twice.'],
    explanation: 'Inner quotes are doubled (`""`), `regex.test(s)` checks the first character, and `\\r\\n` is the line ending spreadsheet programs expect. The export also ends with a final line break.',
    skills: ['injection-defense'],
  }),
  codeEx({
    slug: 'export-stock-csv',
    title: 'Export the stock list',
    prompt: `Export \`exportStockCsv(db)\`. Include your \`csvCell\` and \`formatCents\`. Produce CSV text with:

- header \`sku,name,on_hand,reserved,available,value\`
- one row per **active** product, ordered by SKU; \`on_hand\`/\`reserved\` from \`stock_levels\` (0 without a row), \`available = on_hand - reserved\`, \`value = formatCents(on_hand * unit_cost_cents)\`
- every cell passed through \`csvCell\`, rows joined with \`\\r\\n\`, and a final \`\\r\\n\`.`,
    starter: S('exportStockCsv(db)'),
    solution: `${CSV_CELL}

${FORMAT_CENTS}

export function exportStockCsv(db) {
  const rows = db.prepare(\`SELECT p.sku, p.name, p.unit_cost_cents AS cost,
      COALESCE(l.on_hand, 0) AS onHand, COALESCE(l.reserved, 0) AS reserved
    FROM products p LEFT JOIN stock_levels l ON l.product_id = p.id
    WHERE p.active = 1 ORDER BY p.sku\`).all();
  const lines = [['sku', 'name', 'on_hand', 'reserved', 'available', 'value'].join(',')];
  for (const r of rows) {
    lines.push([r.sku, r.name, r.onHand, r.reserved, r.onHand - r.reserved, formatCents(r.onHand * r.cost)].map(csvCell).join(','));
  }
  return lines.join('\\r\\n') + '\\r\\n';
}`,
    tests: [
      t('exports active products', `${has('exportStockCsv')} ${INV} stock(1, 600, 4); stock(2, 3); db.exec("UPDATE products SET name = 'Gadget, \\"pro\\"' WHERE id = 2"); assert.equal(mod.exportStockCsv(db), 'sku,name,on_hand,reserved,available,value\\r\\nBOL-003,Bolt,0,0,0,$0.00\\r\\nGAD-002,"Gadget, ""pro""",3,0,3,$36.00\\r\\nWID-001,Widget,600,4,596,"$1,500.00"\\r\\n');`),
      t('archived hidden and formulas guarded', `${has('exportStockCsv')} ${INV} db.exec("UPDATE products SET active = 0 WHERE id IN (2, 3)"); db.exec("UPDATE products SET name = '=HYPERLINK(1)' WHERE id = 1"); assert.equal(mod.exportStockCsv(db), "sku,name,on_hand,reserved,available,value\\r\\nWID-001,'=HYPERLINK(1),0,0,0,$0.00\\r\\n");`),
      t('available subtracts reserved, value uses on hand', `${has('exportStockCsv')} ${INV} stock(2, 10, 4); db.exec('UPDATE products SET active = 0 WHERE id IN (1, 3)'); assert.equal(mod.exportStockCsv(db), 'sku,name,on_hand,reserved,available,value\\r\\nGAD-002,Gadget,10,4,6,$120.00\\r\\n');`),
    ],
    hints: ['LEFT JOIN the balances and COALESCE missing values to 0.', 'Map every cell through `csvCell` before joining with commas.'],
    explanation: 'The export reuses the import\'s rules in reverse, so a file exported here can be re-imported cleanly. `$1,500.00` contains a comma and is therefore quoted; a product name that looks like a formula is neutralized for whoever opens it in a spreadsheet.',
    skills: ['injection-defense', 'sql-joins'],
  }),
  codeEx({
    slug: 'apply-import',
    title: 'Apply an import, with a dry run',
    prompt: `Export \`applyImport(db, report, { dryRun = false } = {})\`, where \`report\` comes from \`importReport\`.

- If \`report.errors\` is not empty → \`{ ok: false, error: 'has_errors', errorCount }\` and write nothing.
- Otherwise, in one transaction, upsert each valid product by SKU (insert new; update \`name, unit_cost_cents, price_cents, reorder_point, reorder_qty\` only when something differs) and count \`inserted\`, \`updated\`, \`unchanged\`.
- On a dry run, **roll back** at the end instead of committing, so the counts are real but nothing is saved.
- Return \`{ ok: true, dryRun, inserted, updated, unchanged }\`. On an error, roll back and rethrow.`,
    starter: S('applyImport(db, report, { dryRun = false } = {})'),
    solution: `export function applyImport(db, report, { dryRun = false } = {}) {
  if (report.errors.length) return { ok: false, error: 'has_errors', errorCount: report.errors.length };
  const find = db.prepare('SELECT name, unit_cost_cents, price_cents, reorder_point, reorder_qty FROM products WHERE sku = ?');
  const insert = db.prepare('INSERT INTO products(sku, name, unit_cost_cents, price_cents, reorder_point, reorder_qty) VALUES (?, ?, ?, ?, ?, ?)');
  const update = db.prepare('UPDATE products SET name = ?, unit_cost_cents = ?, price_cents = ?, reorder_point = ?, reorder_qty = ? WHERE sku = ?');
  const out = { ok: true, dryRun, inserted: 0, updated: 0, unchanged: 0 };
  db.exec('BEGIN');
  try {
    for (const p of report.valid) {
      const row = find.get(p.sku);
      if (!row) { insert.run(p.sku, p.name, p.unitCostCents, p.priceCents, p.reorderPoint, p.reorderQty); out.inserted++; }
      else if (row.name === p.name && row.unit_cost_cents === p.unitCostCents && row.price_cents === p.priceCents
        && row.reorder_point === p.reorderPoint && row.reorder_qty === p.reorderQty) out.unchanged++;
      else { update.run(p.name, p.unitCostCents, p.priceCents, p.reorderPoint, p.reorderQty, p.sku); out.updated++; }
    }
    db.exec(dryRun ? 'ROLLBACK' : 'COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return out;
}`,
    tests: [
      t('dry run counts but saves nothing', `${has('applyImport')} ${INV} const report = { valid: [ { sku: 'WID-001', name: 'Widget', unitCostCents: 250, priceCents: 500, reorderPoint: 10, reorderQty: 50 }, { sku: 'GAD-002', name: 'Gadget', unitCostCents: 1200, priceCents: 2100, reorderPoint: 5, reorderQty: 20 }, { sku: 'NUT-004', name: 'Nut', unitCostCents: 3, priceCents: 10, reorderPoint: 0, reorderQty: 0 } ], errors: [] }; assert.deepStrictEqual(mod.applyImport(db, report, { dryRun: true }), { ok: true, dryRun: true, inserted: 1, updated: 1, unchanged: 1 }); assert.equal(count('products'), 3); assert.equal(db.prepare('SELECT price_cents FROM products WHERE id = 2').get().price_cents, 2000); ${USABLE} assert.deepStrictEqual(mod.applyImport(db, report), { ok: true, dryRun: false, inserted: 1, updated: 1, unchanged: 1 }); assert.equal(count('products'), 4); assert.equal(db.prepare('SELECT price_cents FROM products WHERE id = 2').get().price_cents, 2100);`),
      t('refuses reports with errors', `${has('applyImport')} ${INV} assert.deepStrictEqual(mod.applyImport(db, { valid: [{ sku: 'NUT-004', name: 'Nut', unitCostCents: 3, priceCents: 10, reorderPoint: 0, reorderQty: 0 }], errors: [{ line: 3, errors: { sku: 'invalid sku' } }] }), { ok: false, error: 'has_errors', errorCount: 1 }); assert.equal(count('products'), 3);`),
      t('failure rolls back', `${has('applyImport')} ${INV} assert.throws(() => mod.applyImport(db, { valid: [ { sku: 'NUT-004', name: 'Nut', unitCostCents: 3, priceCents: 10, reorderPoint: 0, reorderQty: 0 }, { sku: 'NUT-005', name: 'x'.repeat(121), unitCostCents: 3, priceCents: 10, reorderPoint: 0, reorderQty: 0 } ], errors: [] })); assert.equal(count('products'), 3); ${USABLE}`),
    ],
    hints: ['A dry run is the same work ending in ROLLBACK instead of COMMIT.', 'Refuse before opening the transaction when the report has errors.'],
    explanation: 'Running the real writes inside a transaction and rolling back gives a dry run that is guaranteed to match what a real run would do, including constraint failures. Refusing reports with errors keeps the rule "fix the file, then import" simple and safe.',
    skills: ['sql-transactions'],
  }),
]);

export default module_(M, 'Alerts, Import & Export', [lowStock, csvIo]);
