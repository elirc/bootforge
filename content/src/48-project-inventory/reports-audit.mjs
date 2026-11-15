import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, ref, S, has, P, INV, USABLE } from './_inv.mjs';

const M = 'reports-audit';

const DAY = 86400000;

// ---------- Lesson 1: reports ----------

const reports = lesson('reports', 'Valuation & Turnover Reports', `
## What is the stock worth, and is it moving?

Owners ask two questions of an inventory system: **how much money is sitting on the shelves** (valuation) and **how fast it sells** (turnover). Both come from data you already have: balances, unit costs, and the ledger.

### Three ways to put a cost on a unit

- **Standard cost**: every unit is worth the product's current \`unit_cost_cents\`. Simple, and what the stock screen uses.
- **Weighted average**: after each receipt, the unit cost becomes the average of old and new stock, weighted by quantity.
- **FIFO** (first in, first out): stock is a queue of **cost layers**, one per receipt. Shipments consume the oldest layers first, so remaining stock is valued at the most recent prices.

### Worked example: consuming FIFO layers

\`\`\`js
function fifoConsume(layers, qty) {
  let need = qty, cost = 0;
  const left = [];
  for (const l of layers) {
    const take = Math.min(l.qty, need);
    cost += take * l.costCents;
    need -= take;
    if (l.qty > take) left.push({ qty: l.qty - take, costCents: l.costCents });
  }
  if (need > 0) throw new Error('insufficient layers');
  return { costCents: cost, layers: left };
}
\`\`\`

With layers \`[{ qty: 10, costCents: 200 }, { qty: 5, costCents: 260 }]\` and a shipment of 12: the first layer gives all 10 units (2000 cents), the second gives 2 (520 cents). The cost of goods sold is 2520 cents and 3 units remain at 260. The input array is never mutated; new layer objects are returned.

### Turnover

**Inventory turnover** = cost of goods sold in a period / average inventory value in that period (average of opening and closing value). Six turns a year means the average unit sits about 61 days (\`365 / 6\`), which is **days on hand**. **ABC analysis** ranks products by how much value they move: the few "A" items that make up most of the value deserve the closest attention.

### Common mistakes

- Valuing stock in floating-point dollars. Keep cents and round once.
- Joining two one-to-many tables in one aggregate query, which multiplies rows and inflates sums.
- Dividing by an average inventory of zero.
- Mutating the layer array while consuming it, so a second report sees different data.
`, [
  quiz({
    slug: 'quiz-fifo-vs-average',
    prompt: 'Costs are rising: you bought 10 units at $2.00, then 10 at $3.00, and sold 10. Under FIFO, what are the remaining 10 units valued at?',
    options: ['$30.00 (the newer layer)', '$20.00 (the older layer)', '$25.00 (the average)', '$50.00 (everything ever bought)'],
    answer: 0,
    hints: ['First in, first out: which units left?'],
    explanation: 'FIFO ships the oldest units first, so the $2.00 layer is consumed and the remaining stock carries the newest cost. Weighted average would value it at $2.50 per unit, $25.00 in total.',
  }),
  outputEx({
    slug: 'output-fifo-layers',
    prompt: 'Predict the cost of goods sold and the remaining layer quantities.',
    code: code`
      const layers = [{ qty: 10, cost: 200 }, { qty: 5, cost: 260 }];
      let need = 12;
      let cogs = 0;
      for (const l of layers) {
        const take = Math.min(l.qty, need);
        cogs += take * l.cost;
        l.qty -= take;
        need -= take;
        if (need === 0) break;
      }
      console.log(cogs);
      console.log(layers.map((l) => l.qty).join(','));
    `,
    hints: ['The first layer is used up completely.'],
    explanation: '10 units at 200 plus 2 units at 260 is 2520. The first layer drops to 0 and the second to 3. (This snippet mutates its layers for brevity; the project version returns new ones.)',
    skills: ['data-transformation'],
  }),
  stepsEx({
    slug: 'worked-weighted-average',
    title: 'Weighted average after a receipt',
    prompt: 'Goal: update a product\'s average unit cost when a delivery arrives. Before: 30 units at an average of 250 cents. Delivery: 10 units at 290 cents.',
    steps: [
      { text: 'The value already on the shelf is `30 * 250 = 7500` cents.',
        question: 'What is the value of the delivery?', options: ['2900 cents', '290 cents', '10400 cents'], answer: 0 },
      { text: 'The delivery is worth `10 * 290 = 2900` cents. Together: `7500 + 2900 = 10400` cents for 40 units.',
        question: 'What is the new average unit cost?', options: ['260 cents', '270 cents', '250 cents'], answer: 0 },
      { text: '`10400 / 40 = 260`. A plain average of 250 and 290 would give 270, which ignores that most units cost 250.',
        question: 'Before the delivery the product had 0 units (average 250). What is the average after receiving 10 at 290?', options: ['290', '270', '0'], answer: 0 },
      { text: 'With nothing on the shelf, the old average carries no weight and the new cost is simply 290. The formula: `round((onHand * avg + qty * cost) / (onHand + qty))`, with the empty-shelf case returning the receipt cost.' },
    ],
    hints: ['Weight each cost by its quantity.'],
    explanation: 'A weighted average multiplies each cost by its quantity before dividing. Rounding once at the end keeps the result in whole cents without accumulating error.',
  }),
  fnEx({
    slug: 'weighted-average-cost',
    title: 'Weighted average cost',
    prompt: 'Export `weightedAverageCost(onHand, avgCostCents, receivedQty, receivedCostCents)`. Return the new average in whole cents: `Math.round((onHand * avg + qty * cost) / (onHand + qty))`. If `onHand <= 0`, return `receivedCostCents`.',
    fn: 'weightedAverageCost',
    starter: S('weightedAverageCost(onHand, avgCostCents, receivedQty, receivedCostCents)'),
    solution: `export function weightedAverageCost(onHand, avgCostCents, receivedQty, receivedCostCents) {
  if (onHand <= 0) return receivedCostCents;
  return Math.round((onHand * avgCostCents + receivedQty * receivedCostCents) / (onHand + receivedQty));
}`,
    cases: [
      { args: [30, 250, 10, 290], expect: 260 },
      { args: [10, 200, 10, 300], expect: 250 },
      { args: [0, 250, 5, 260], expect: 260 },
      { args: [3, 250, 7, 240], expect: 243 },
      { args: [1, 100, 2, 101], expect: 101 },
    ],
    hints: ['Multiply each cost by its quantity, then divide by the total quantity.', "Guard `onHand <= 0` first and return the received cost; otherwise round only once, after dividing by the total quantity."],
    explanation: 'Weighting by quantity reflects what the stock actually cost. The empty-shelf rule avoids letting a stale average leak into fresh stock.',
  }),
  fnEx({
    slug: 'fifo-consume',
    title: 'Consume FIFO layers',
    prompt: 'Export `fifoConsume(layers, qty)`. `layers` is `[{ qty, costCents }]`, oldest first. Take `qty` units from the oldest layers. Return `{ costCents, layers }` where `layers` holds the remaining (non-empty) layers as **new** objects. Throw `Error(\'insufficient layers\')` if there are not enough units. Do not mutate the input.',
    fn: 'fifoConsume',
    starter: S('fifoConsume(layers, qty)'),
    solution: `export function fifoConsume(layers, qty) {
  let need = qty;
  let cost = 0;
  const left = [];
  for (const l of layers) {
    const take = Math.min(l.qty, need);
    cost += take * l.costCents;
    need -= take;
    if (l.qty > take) left.push({ qty: l.qty - take, costCents: l.costCents });
  }
  if (need > 0) throw new Error('insufficient layers');
  return { costCents: cost, layers: left };
}`,
    cases: [
      { args: [[{ qty: 10, costCents: 200 }, { qty: 5, costCents: 260 }], 12], expect: { costCents: 2520, layers: [{ qty: 3, costCents: 260 }] } },
      { args: [[{ qty: 10, costCents: 200 }, { qty: 5, costCents: 260 }], 4], expect: { costCents: 800, layers: [{ qty: 6, costCents: 200 }, { qty: 5, costCents: 260 }] } },
      { args: [[{ qty: 2, costCents: 100 }], 2], expect: { costCents: 200, layers: [] } },
      { args: [[{ qty: 2, costCents: 100 }], 0], expect: { costCents: 0, layers: [{ qty: 2, costCents: 100 }] } },
    ],
    hints: ['Take `Math.min(layer.qty, need)` from each layer.', 'Only keep layers with units left over.'],
    explanation: 'FIFO is a queue: the loop drains the oldest layers until the request is met. Returning fresh objects means the caller\'s layers stay intact, so the same data can feed several reports.',
    skills: ['immutability', 'data-transformation'],
  }),
  codeEx({
    slug: 'fifo-valuation',
    title: 'Replay the ledger under FIFO',
    prompt: `Export \`fifoValuation(movements)\`. Movements come in time order as \`{ kind, qty, unitCostCents }\` with signed \`qty\`. A positive \`qty\` adds a new layer at its \`unitCostCents\`; a negative \`qty\` consumes FIFO layers. Return \`{ units, valueCents, cogsCents }\`: units and value of the remaining layers, and the cost consumed by **\`ship\`** movements only (negative adjustments consume layers but are shrinkage, not cost of goods sold). Throw if stock would go negative.`,
    starter: S('fifoValuation(movements)'),
    solution: `export function fifoValuation(movements) {
  let layers = [];
  let cogsCents = 0;
  for (const m of movements) {
    if (m.qty > 0) {
      layers.push({ qty: m.qty, costCents: m.unitCostCents });
      continue;
    }
    let need = -m.qty;
    let cost = 0;
    const left = [];
    for (const l of layers) {
      const take = Math.min(l.qty, need);
      cost += take * l.costCents;
      need -= take;
      if (l.qty > take) left.push({ qty: l.qty - take, costCents: l.costCents });
    }
    if (need > 0) throw new Error('insufficient layers');
    layers = left;
    if (m.kind === 'ship') cogsCents += cost;
  }
  return {
    units: layers.reduce((a, l) => a + l.qty, 0),
    valueCents: layers.reduce((a, l) => a + l.qty * l.costCents, 0),
    cogsCents,
  };
}`,
    tests: [
      t('receipts, shipments, shrinkage', `${has('fifoValuation')} assert.deepStrictEqual(mod.fifoValuation([ { kind: 'receive', qty: 10, unitCostCents: 200 }, { kind: 'receive', qty: 10, unitCostCents: 300 }, { kind: 'ship', qty: -12, unitCostCents: null }, { kind: 'adjust', qty: -2, unitCostCents: null } ]), { units: 6, valueCents: 1800, cogsCents: 2600 });`),
      t('returns add a layer at their cost', `${has('fifoValuation')} assert.deepStrictEqual(mod.fifoValuation([ { kind: 'receive', qty: 5, unitCostCents: 100 }, { kind: 'ship', qty: -5, unitCostCents: null }, { kind: 'return', qty: 1, unitCostCents: 100 }, { kind: 'receive', qty: 4, unitCostCents: 150 }, { kind: 'ship', qty: -2, unitCostCents: null } ]), { units: 3, valueCents: 450, cogsCents: 750 });`),
      t('empty and overdrawn', `${has('fifoValuation')} assert.deepStrictEqual(mod.fifoValuation([]), { units: 0, valueCents: 0, cogsCents: 0 }); assert.throws(() => mod.fifoValuation([{ kind: 'receive', qty: 1, unitCostCents: 5 }, { kind: 'ship', qty: -2, unitCostCents: null }]));`),
    ],
    hints: ['Keep an array of layers and reuse your `fifoConsume` logic for negative movements.', 'Add to COGS only when `kind === "ship"`.'],
    explanation: 'Replaying the ledger through FIFO turns the movement history into a valuation, which is exactly why the ledger records a unit cost on every receipt. Separating shrinkage from cost of goods sold keeps margins honest: lost stock is a real cost, but not a cost of selling.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'valuation-report',
    title: 'Stock valuation report',
    prompt: 'Export `valuationReport(db)` at standard cost. For **active** products with `on_hand > 0`, return `rows: [{ sku, onHand, unitCostCents, valueCents }]` ordered by `valueCents` descending, then SKU, plus `totalCents` (the sum of all row values).',
    starter: S('valuationReport(db)'),
    solution: `export function valuationReport(db) {
  const rows = db.prepare(\`SELECT p.sku, l.on_hand AS onHand, p.unit_cost_cents AS unitCostCents,
      l.on_hand * p.unit_cost_cents AS valueCents
    FROM products p JOIN stock_levels l ON l.product_id = p.id
    WHERE p.active = 1 AND l.on_hand > 0
    ORDER BY valueCents DESC, p.sku\`).all().map((r) => ({ sku: r.sku, onHand: r.onHand, unitCostCents: r.unitCostCents, valueCents: r.valueCents }));
  return { rows, totalCents: rows.reduce((a, r) => a + r.valueCents, 0) };
}`,
    tests: [
      t('values and sorts', `${has('valuationReport')} ${INV} stock(1, 40); stock(2, 5); stock(3, 2000, 100); assert.deepStrictEqual(mod.valuationReport(db), { rows: [ { sku: 'BOL-003', onHand: 2000, unitCostCents: 5, valueCents: 10000 }, { sku: 'WID-001', onHand: 40, unitCostCents: 250, valueCents: 10000 }, { sku: 'GAD-002', onHand: 5, unitCostCents: 1200, valueCents: 6000 } ], totalCents: 26000 });`),
      t('skips empty and archived', `${has('valuationReport')} ${INV} stock(1, 0); stock(2, 5); db.exec('UPDATE products SET active = 0 WHERE id = 2'); assert.deepStrictEqual(mod.valuationReport(db), { rows: [], totalCents: 0 });`),
      t('fully reserved stock is still valued at current cost', `${has('valuationReport')} ${INV} stock(2, 5, 5); stock(3, 0); db.exec('UPDATE products SET unit_cost_cents = 300 WHERE id = 1'); stock(1, 1); assert.deepStrictEqual(mod.valuationReport(db), { rows: [{ sku: 'GAD-002', onHand: 5, unitCostCents: 1200, valueCents: 6000 }, { sku: 'WID-001', onHand: 1, unitCostCents: 300, valueCents: 300 }], totalCents: 6300 });`),
    ],
    hints: ['An inner JOIN with `on_hand > 0` keeps only products with stock.', 'Reserved units are still owned, so they count toward value.'],
    explanation: 'Valuation counts everything the business owns, including reserved units that have not shipped yet. Multiplying integers in SQL keeps values exact, and the secondary sort by SKU makes ties deterministic.',
    skills: ['sql-aggregation'],
  }),
  fnEx({
    slug: 'turnover',
    title: 'Turns and days on hand',
    prompt: 'Export `turnover(cogsCents, openingValueCents, closingValueCents, periodDays)`. Average inventory = (opening + closing) / 2. If it is 0, return `{ turns: null, daysOnHand: null }`. Otherwise `turns = cogs / average` rounded to 2 decimals, and `daysOnHand = Math.round(periodDays * average / cogs)`, or `null` when cogs is 0.',
    fn: 'turnover',
    starter: S('turnover(cogsCents, openingValueCents, closingValueCents, periodDays)'),
    solution: `export function turnover(cogsCents, openingValueCents, closingValueCents, periodDays) {
  const avg = (openingValueCents + closingValueCents) / 2;
  if (avg === 0) return { turns: null, daysOnHand: null };
  return {
    turns: Math.round((cogsCents / avg) * 100) / 100,
    daysOnHand: cogsCents === 0 ? null : Math.round((periodDays * avg) / cogsCents),
  };
}`,
    cases: [
      { args: [120000, 30000, 10000, 365], expect: { turns: 6, daysOnHand: 61 } },
      { args: [10000, 4000, 2000, 90], expect: { turns: 3.33, daysOnHand: 27 } },
      { args: [0, 500, 500, 30], expect: { turns: 0, daysOnHand: null } },
      { args: [5000, 0, 0, 30], expect: { turns: null, daysOnHand: null } },
    ],
    hints: ['Guard the zero average before dividing.', 'Days on hand is the period scaled by average / cogs.'],
    explanation: 'Turns say how many times the average stock sold through in the period; days on hand turns that into "how long a unit sits". Both are undefined with no inventory, and days on hand is undefined when nothing sold, so `null` is more honest than `Infinity`.',
  }),
  parsonsEx({
    slug: 'parsons-shipped-units',
    title: 'Shipped units per product',
    prompt: 'Arrange the SQL that lists units shipped per product in a period, best sellers first.',
    lines: [
      'SELECT p.sku, -SUM(m.qty) AS units',
      'FROM stock_movements m',
      'JOIN products p ON p.id = m.product_id',
      "WHERE m.kind = 'ship' AND m.at >= ? AND m.at < ?",
      'GROUP BY p.id',
      'ORDER BY units DESC, p.sku;',
    ],
    distractors: ['GROUP BY m.kind'],
    hints: ['One row per product.'],
    explanation: 'Filter to shipments in the period, group by product, negate the sum (shipments are negative), and sort. Grouping by `kind` would collapse every product into one row.',
    skills: ['sql-aggregation'],
  }),
  spotEx({
    slug: 'spot-join-fanout',
    title: 'Shipped numbers are inflated',
    prompt: 'A product shipped 10 units in 2 shipments and currently has 3 held reservations. This report shows `shipped = 30` for it. Click the line that causes the inflation.',
    code: code`
      SELECT p.sku, -SUM(m.qty) AS shipped, SUM(r.qty) AS heldQty
      FROM products p
      JOIN stock_movements m ON m.product_id = p.id AND m.kind = 'ship'
      LEFT JOIN reservations r ON r.product_id = p.id AND r.status = 'held'
      GROUP BY p.id;`,
    bugLines: [4],
    hints: ['How many rows exist per product after both joins?'],
    explanation: 'Joining reservations (line 4) pairs every shipment row with every reservation row: 2 x 3 = 6 rows, so each shipment is summed three times. Compute held quantities in a separate subquery (or a second query) instead of a second one-to-many join.',
    skills: ['debugging', 'sql-joins'],
  }),
  matchEx({
    slug: 'match-metrics',
    title: 'Inventory metrics',
    prompt: 'Match each metric with what it measures.',
    pairs: [
      ['Valuation', 'Money tied up in stock right now'],
      ['Turnover', 'Cost of goods sold divided by average stock value'],
      ['Days on hand', 'How long an average unit sits before selling'],
      ['ABC class A', 'The few products that move most of the value'],
      ['Shrinkage', 'Units lost to damage, theft or miscounts'],
    ],
    hints: ['Two of them are ratios over a period.'],
    explanation: 'Valuation is a snapshot; turnover and days on hand describe flow over a period; ABC ranks products by value moved; shrinkage is the negative adjustments the ledger records with reasons.',
  }),
  codeEx({
    slug: 'abc-classify',
    title: 'Challenge: ABC analysis',
    difficulty: 3,
    prompt: `Export \`abcClassify(db, from, to)\`. For every **active** product, compute \`valueCents\` = units shipped in \`[from, to)\` times its current \`unit_cost_cents\` (0 if nothing shipped). Sort by \`valueCents\` descending, then SKU. Walk the list keeping the cumulative share of total value of the products **ranked above** the current one:

- share before < 80% → \`'A'\`; < 95% → \`'B'\`; otherwise \`'C'\`
- a product with \`valueCents = 0\` is always \`'C'\` (and if the total is 0, everything is \`'C'\`).

Return \`[{ sku, valueCents, class }]\`.`,
    starter: S('abcClassify(db, from, to)'),
    solution: `export function abcClassify(db, from, to) {
  const rows = db.prepare(\`SELECT p.sku, p.unit_cost_cents * COALESCE(-SUM(m.qty), 0) AS valueCents
    FROM products p
    LEFT JOIN stock_movements m ON m.product_id = p.id AND m.kind = 'ship' AND m.at >= ? AND m.at < ?
    WHERE p.active = 1
    GROUP BY p.id
    ORDER BY valueCents DESC, p.sku\`).all(from, to);
  const total = rows.reduce((a, r) => a + r.valueCents, 0);
  let before = 0;
  return rows.map((r) => {
    let cls = 'C';
    if (r.valueCents > 0) {
      const share = before / total;
      cls = share < 0.8 ? 'A' : share < 0.95 ? 'B' : 'C';
    }
    before += r.valueCents;
    return { sku: r.sku, valueCents: r.valueCents, class: cls };
  });
}`,
    tests: [
      t('classic split', `${has('abcClassify')} ${INV} db.exec("INSERT INTO products(id, sku, name, unit_cost_cents, price_cents) VALUES (4, 'NUT-004', 'Nut', 100, 200)"); mv(1, 'ship', -20, 10); mv(2, 'ship', -2, 10); mv(2, 'ship', -1, 11); mv(4, 'ship', -15, 12); mv(3, 'ship', -100, 12); assert.deepStrictEqual(mod.abcClassify(db, 0, 100), [ { sku: 'WID-001', valueCents: 5000, class: 'A' }, { sku: 'GAD-002', valueCents: 3600, class: 'A' }, { sku: 'NUT-004', valueCents: 1500, class: 'B' }, { sku: 'BOL-003', valueCents: 500, class: 'C' } ]);`),
      t('period filter, zero value, archived', `${has('abcClassify')} ${INV} mv(1, 'ship', -4, 5); mv(2, 'ship', -1, 50); mv(3, 'receive', 100, 5, { cost: 5 }); db.exec("INSERT INTO products(id, sku, name, unit_cost_cents, price_cents, active) VALUES (4, 'OLD-004', 'Old', 100, 200, 0)"); mv(4, 'ship', -99, 5); assert.deepStrictEqual(mod.abcClassify(db, 0, 50), [ { sku: 'WID-001', valueCents: 1000, class: 'A' }, { sku: 'BOL-003', valueCents: 0, class: 'C' }, { sku: 'GAD-002', valueCents: 0, class: 'C' } ]);`),
      t('nothing shipped', `${has('abcClassify')} ${INV} assert.deepStrictEqual(mod.abcClassify(db, 0, 10).map((r) => r.class), ['C', 'C', 'C']);`),
    ],
    hints: ['LEFT JOIN shipments with the period in the ON clause so every active product appears.', 'Sort by value then SKU before walking the list.', 'Update the running total after classifying each product.'],
    explanation: 'Using the share of products ranked above the current one means the top product is always A, even if it alone exceeds 80%. The query reuses the "condition in ON" lesson from the ledger module so products that sold nothing still appear as C items, which is useful: they are candidates for clearance.',
    skills: ['sql-aggregation', 'data-transformation'],
  }),
  codeEx({
    slug: 'top-movers',
    title: 'Top movers',
    prompt: 'Export `topMovers(db, from, to, n)`. Return the `n` products with the most units shipped in `[from, to)` as `[{ sku, units }]`, most units first, ties by SKU. Products that shipped nothing are left out.',
    starter: S('topMovers(db, from, to, n)'),
    solution: `export function topMovers(db, from, to, n) {
  return db.prepare(\`SELECT p.sku, -SUM(m.qty) AS units
    FROM stock_movements m JOIN products p ON p.id = m.product_id
    WHERE m.kind = 'ship' AND m.at >= ? AND m.at < ?
    GROUP BY p.id
    ORDER BY units DESC, p.sku
    LIMIT ?\`).all(from, to, n).map((r) => ({ sku: r.sku, units: r.units }));
}`,
    tests: [
      t('ranks by units', `${has('topMovers')} ${INV} mv(1, 'ship', -3, 10); mv(2, 'ship', -5, 10); mv(1, 'ship', -2, 20); mv(3, 'ship', -1, 20); mv(3, 'return', 9, 20); assert.deepStrictEqual(mod.topMovers(db, 0, 100, 2), [{ sku: 'GAD-002', units: 5 }, { sku: 'WID-001', units: 5 }]); assert.deepStrictEqual(mod.topMovers(db, 0, 100, 10).map((r) => r.sku), ['GAD-002', 'WID-001', 'BOL-003']);`),
      t('period is half-open', `${has('topMovers')} ${INV} mv(1, 'ship', -3, 10); mv(2, 'ship', -5, 20); assert.deepStrictEqual(mod.topMovers(db, 10, 20, 5), [{ sku: 'WID-001', units: 3 }]);`),
      t('only shipments count and n limits the list', `${has('topMovers')} ${INV} mv(1, 'adjust', -50, 5); mv(2, 'ship', -1, 5); mv(3, 'ship', -4, 5); mv(3, 'ship', -4, 6); mv(1, 'ship', -2, 5); assert.deepStrictEqual(mod.topMovers(db, 0, 10, 1), [{ sku: 'BOL-003', units: 8 }]); assert.deepStrictEqual(mod.topMovers(db, 0, 10, 5), [{ sku: 'BOL-003', units: 8 }, { sku: 'WID-001', units: 2 }, { sku: 'GAD-002', units: 1 }]);`),
    ],
    hints: ['An inner JOIN and a WHERE filter drop products with no shipments.', "Shipments are stored as negative quantities, so rank by `-SUM(qty)`; filter `kind = 'ship'` and the half-open period, then `LIMIT ?`."],
    explanation: 'Unlike ABC analysis, this report only wants products that moved, so the inner join and WHERE filter are right. Returns are excluded because they are not demand.',
    skills: ['sql-aggregation'],
    reviewOf: ref(M, 'reports', 'abc-classify'),
  }),
]);

// ---------- Lesson 2: audit log ----------

const AUDIT_DOC = [
  '```sql',
  'CREATE TABLE audit_log(',
  '  id          INTEGER PRIMARY KEY,',
  '  at          INTEGER NOT NULL,',
  '  actor       TEXT NOT NULL,        -- who: user id or job name',
  "  action      TEXT NOT NULL,        -- what: 'product.update', ...",
  "  entity      TEXT NOT NULL,        -- 'product'",
  '  entity_id   INTEGER NOT NULL,',
  '  before_json TEXT,                 -- changed fields, old values',
  '  after_json  TEXT,                 -- changed fields, new values',
  '  prev_hash   TEXT NOT NULL,',
  '  hash        TEXT NOT NULL',
  ');',
  '```',
].join('\n');

const HASH_RULE = "`hash = sha256hex(prevHash + '|' + JSON.stringify([at, actor, action, entity, entityId, before ?? null, after ?? null]))`, where `prevHash` is the previous row's `hash` (by id), or `''` for the first row";

const WRITE_AUDIT = `import { createHash } from 'node:crypto';

export function writeAudit(db, e) {
  const last = db.prepare('SELECT hash FROM audit_log ORDER BY id DESC LIMIT 1').get();
  const prev = last ? last.hash : '';
  const payload = JSON.stringify([e.at, e.actor, e.action, e.entity, e.entityId, e.before ?? null, e.after ?? null]);
  const hash = createHash('sha256').update(prev + '|' + payload).digest('hex');
  const r = db.prepare('INSERT INTO audit_log(at, actor, action, entity, entity_id, before_json, after_json, prev_hash, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .run(e.at, e.actor, e.action, e.entity, e.entityId, e.before == null ? null : JSON.stringify(e.before), e.after == null ? null : JSON.stringify(e.after), prev, hash);
  return { id: Number(r.lastInsertRowid), hash };
}`;

const SHA = "const { createHash } = await import('node:crypto'); const sha = (s) => createHash('sha256').update(s).digest('hex'); const chainHash = (prev, e) => sha(prev + '|' + JSON.stringify([e.at, e.actor, e.action, e.entity, e.entityId, e.before ?? null, e.after ?? null]));";

/** Test helper: insert a correctly chained audit row directly. */
const SEAL = `${SHA} let lastHash = ''; const audit = (e) => { const h = chainHash(lastHash, e); db.prepare('INSERT INTO audit_log(at, actor, action, entity, entity_id, before_json, after_json, prev_hash, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(e.at, e.actor, e.action, e.entity, e.entityId, e.before == null ? null : JSON.stringify(e.before), e.after == null ? null : JSON.stringify(e.after), lastHash, h); lastHash = h; };`;

const auditLog = lesson('audit-log', 'The Audit Log', `
## Who changed what, and when

The ledger explains every unit. The **audit log** explains every other change: a price edit, a reorder point tweak, an archived product. When an accountant asks "who lowered the Widget price last Tuesday?", the answer is one query.

${AUDIT_DOC}

Four rules make an audit log trustworthy:

1. **Same transaction as the change.** The product update and its audit row commit together. If the audit insert fails, the change must not survive without a record.
2. **Record the diff, not just "updated".** Store the changed fields' old and new values (\`before_json\`, \`after_json\`). That is what \`applyProductPatch\` returned as \`changed\` back in the first module.
3. **Append only.** Triggers make the database itself refuse \`UPDATE\` and \`DELETE\` on the table.
4. **Tamper evident.** Each row stores the hash of the previous row and its own hash over its content, forming a **hash chain**. Editing any old row (with direct file access, say) breaks every hash after it, and a verifier can point at the first broken row.

### Worked example: chaining a row

\`\`\`js
const last = db.prepare('SELECT hash FROM audit_log ORDER BY id DESC LIMIT 1').get();
const prev = last ? last.hash : '';
const payload = JSON.stringify([e.at, e.actor, e.action, e.entity, e.entityId, e.before ?? null, e.after ?? null]);
const hash = createHash('sha256').update(prev + '|' + payload).digest('hex');
\`\`\`

The payload is a JSON **array**, so the field order is fixed and two different entries can never serialize the same way. The previous hash is folded in, so each row vouches for the entire history before it. To verify, walk the rows by id, recompute each hash, and check that each \`prev_hash\` equals the previous row's \`hash\`.

A hash chain is evidence, not protection: someone with write access could rewrite the whole chain. Real systems also ship the latest hash somewhere else (a separate system, a daily email) so the chain can be checked against an outside anchor.

### Common mistakes

- Writing the audit row after \`COMMIT\`, so a failure leaves an unaudited change.
- Auditing no-op updates, which buries real changes in noise.
- Hashing an object whose key order might change; use a fixed array.
- Storing secrets or personal data in \`before_json\`/\`after_json\` that the audit readers should not see.
`, [
  quiz({
    slug: 'quiz-audit-same-tx',
    prompt: 'Why must the audit row be inserted inside the same transaction as the product update?',
    options: [
      'So a change can never be saved without its audit record, and a failed change leaves no false record',
      'Because SQLite cannot insert into two different tables unless both inserts share one transaction',
      'So both rows are written faster, since SQLite then skips the CHECK constraints on audit_log',
      'So the audit row gets the same id as the product row, which links the two together',
    ],
    answer: 0,
    hints: ['What happens if the audit insert fails after the update committed?'],
    explanation: 'Atomicity ties the two writes together: both happen or neither does. An audit log with gaps is worse than none, because people trust it.',
  }),
  flashcard({
    slug: 'card-audit-entry',
    front: 'What does every audit entry in this project record?',
    back: 'When (`at`), who (`actor`), what (`action`, `entity`, `entity_id`), the changed fields before and after (`before_json`, `after_json`), and the chain hashes (`prev_hash`, `hash`).',
    explanation: 'Who/what/when plus a precise diff answers almost any "how did this happen?" question; the hashes make silent edits detectable.',
  }),
  stepsEx({
    slug: 'worked-hash-chain',
    title: 'How a hash chain catches edits',
    prompt: 'Goal: understand why changing one old audit row is detectable. The log has rows 1, 2, 3, each with `prev_hash` and `hash`.',
    steps: [
      { text: 'Row 1 has `prev_hash = \'\'` and `hash = H1 = sha256("" + "|" + payload1)`. Row 2 has `prev_hash = H1` and `hash = H2 = sha256(H1 + "|" + payload2)`. Row 3 continues the same way.',
        question: 'Someone edits row 2\'s `after_json` directly in the file. When a verifier recomputes row 2\'s hash, what does it find?', options: ['It no longer equals the stored H2', 'It still equals H2'], answer: 0 },
      { text: 'The payload changed, so the recomputed hash differs from the stored one: row 2 is flagged. A careful tamperer also overwrites row 2\'s `hash` with the new value H2\'.',
        question: 'What does the verifier find at row 3 now?', options: ['Its prev_hash (H2) does not match row 2\'s new hash (H2\')', 'Everything matches'], answer: 0 },
      { text: 'Row 3 still points at the old H2. To hide the edit, the tamperer must rewrite every later row too.',
        question: 'What stops them from rewriting the whole chain?', options: ['Comparing the latest hash with a copy stored outside the database', 'Nothing in the database itself; the chain alone cannot', 'Both: the chain alone cannot, an outside anchor can'], answer: 2 },
      { text: 'Inside the database, a full rewrite is undetectable. Publishing the latest hash somewhere else (an anchor) closes that gap: a rewritten chain ends in a different hash than the one recorded outside. The verifier you write in this lesson reports the **first** broken row id.' },
    ],
    hints: ['Each row\'s hash depends on everything before it.'],
    explanation: 'Because each hash folds in the previous one, an edit anywhere breaks the chain from that point on. The chain makes tampering expensive and visible; an outside anchor makes a full rewrite visible too.',
    skills: ['audit-trail'],
  }),
  fnEx({
    slug: 'diff-fields',
    title: 'Diff two versions',
    prompt: 'Export `diffFields(before, after)`. Either side may be `null` (a create or a delete). Look at the union of keys, sorted alphabetically, and return an object mapping each key whose value differs (compare with `JSON.stringify`) to `[oldValue, newValue]`, using `null` for a missing side.',
    fn: 'diffFields',
    starter: S('diffFields(before, after)'),
    solution: `export function diffFields(before, after) {
  const a = before ?? {};
  const b = after ?? {};
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  const out = {};
  for (const k of keys) {
    const oldV = k in a ? a[k] : null;
    const newV = k in b ? b[k] : null;
    if (JSON.stringify(oldV) !== JSON.stringify(newV)) out[k] = [oldV, newV];
  }
  return out;
}`,
    cases: [
      { args: [{ name: 'Widget', priceCents: 500, active: true }, { name: 'Widget', priceCents: 550, active: false }], expect: { active: [true, false], priceCents: [500, 550] } },
      { args: [null, { sku: 'NUT-4', name: 'Nut' }], expect: { name: [null, 'Nut'], sku: [null, 'NUT-4'] } },
      { args: [{ sku: 'OLD-1' }, null], expect: { sku: ['OLD-1', null] } },
      { args: [{ tags: ['a'] }, { tags: ['a'] }], expect: {} },
    ],
    hints: ['Build the key set from both objects, then sort.', 'JSON comparison treats equal arrays as equal.'],
    explanation: 'Sorted keys make the diff deterministic, which matters once it is hashed. Comparing serialized values avoids reporting a change when two arrays have the same contents but different identity.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'create-audit-table',
    title: 'An append-only table',
    prompt: 'Export `createAuditTable(db)`. Create `audit_log` as in the lesson, plus two triggers, `audit_no_update` and `audit_no_delete`, that abort any `UPDATE` or `DELETE` on it with the message `audit log is append-only`.',
    starter: S('createAuditTable(db)'),
    solution: `export function createAuditTable(db) {
  db.exec(\`CREATE TABLE audit_log(
    id INTEGER PRIMARY KEY,
    at INTEGER NOT NULL,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id INTEGER NOT NULL,
    before_json TEXT,
    after_json TEXT,
    prev_hash TEXT NOT NULL,
    hash TEXT NOT NULL
  );
  CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_log
  BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END;
  CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_log
  BEGIN SELECT RAISE(ABORT, 'audit log is append-only'); END;\`);
}`,
    tests: [
      t('inserts work, edits do not', `${has('createAuditTable')} ${P(['audit_log'])} mod.createAuditTable(db); db.exec("INSERT INTO audit_log(at, actor, action, entity, entity_id, prev_hash, hash) VALUES (1, 'ana', 'product.update', 'product', 1, '', 'h1')"); assert.throws(() => db.exec("UPDATE audit_log SET actor = 'ben'"), /append-only/); assert.throws(() => db.exec('DELETE FROM audit_log'), /append-only/); assert.equal(db.prepare('SELECT actor FROM audit_log').get().actor, 'ana');`),
      t('required columns', `${has('createAuditTable')} ${P(['audit_log'])} mod.createAuditTable(db); assert.throws(() => db.exec("INSERT INTO audit_log(at, action, entity, entity_id, prev_hash, hash) VALUES (1, 'a', 'product', 1, '', 'h')")); assert.throws(() => db.exec("INSERT INTO audit_log(at, actor, action, entity, entity_id, hash) VALUES (1, 'x', 'a', 'product', 1, 'h')"));`),
      t('both triggers exist and before/after may be NULL', `${has('createAuditTable')} ${P(['audit_log'])} mod.createAuditTable(db); assert.deepStrictEqual(db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' ORDER BY name").all().map((r) => r.name), ['audit_no_delete', 'audit_no_update']); db.exec("INSERT INTO audit_log(at, actor, action, entity, entity_id, before_json, after_json, prev_hash, hash) VALUES (2, 'ana', 'product.create', 'product', 4, NULL, NULL, '', 'h')"); assert.equal(count('audit_log'), 1); assert.throws(() => db.exec("INSERT INTO audit_log(at, actor, action, entity, prev_hash, hash) VALUES (3, 'ana', 'x', 'product', 'h', 'h2')"));`),
    ],
    hints: ['`CREATE TRIGGER name BEFORE UPDATE ON table BEGIN SELECT RAISE(ABORT, \'msg\'); END;`', "Write two triggers, one `BEFORE UPDATE` and one `BEFORE DELETE`, each running `SELECT RAISE(ABORT, 'audit log is append-only')`; leave `before_json` and `after_json` nullable."],
    explanation: 'The triggers move "never edit the audit log" from a team rule into the database. Application bugs and casual manual SQL both hit the wall; only someone deliberately dropping the triggers can get past, which is what the hash chain is for.',
    skills: ['schema-design'],
  }),
  codeEx({
    slug: 'write-audit',
    title: 'Write a chained entry',
    prompt: `Export \`writeAudit(db, entry)\` where \`entry = { at, actor, action, entity, entityId, before, after }\` (\`before\`/\`after\` are objects or \`null\`). Compute ${HASH_RULE}. Insert the row with \`before_json\`/\`after_json\` as JSON text (or \`NULL\`), and return \`{ id, hash }\`. Use \`createHash\` from \`node:crypto\`.`,
    starter: S('writeAudit(db, entry)'),
    solution: WRITE_AUDIT,
    tests: [
      t('first and second entries chain', `${has('writeAudit')} ${INV} ${SHA} const e1 = { at: 10, actor: 'ana', action: 'product.update', entity: 'product', entityId: 1, before: { priceCents: 500 }, after: { priceCents: 550 } }; const e2 = { at: 20, actor: 'job:import', action: 'product.create', entity: 'product', entityId: 4, before: null, after: { sku: 'NUT-004' } }; const r1 = mod.writeAudit(db, e1); const r2 = mod.writeAudit(db, e2); assert.deepStrictEqual(r1, { id: 1, hash: chainHash('', e1) }); assert.deepStrictEqual(r2, { id: 2, hash: chainHash(r1.hash, e2) }); const rows = plain(db.prepare('SELECT * FROM audit_log ORDER BY id').all()); assert.equal(rows[0].prev_hash, ''); assert.equal(rows[1].prev_hash, r1.hash); assert.equal(rows[0].before_json, '{"priceCents":500}'); assert.equal(rows[1].before_json, null); assert.equal(rows[1].actor, 'job:import');`),
      t('missing before/after are null in the hash', `${has('writeAudit')} ${INV} ${SHA} const e = { at: 1, actor: 'x', action: 'product.archive', entity: 'product', entityId: 2 }; assert.equal(mod.writeAudit(db, e).hash, chainHash('', e)); assert.equal(db.prepare('SELECT after_json FROM audit_log').get().after_json, null);`),
      t('the chain continues from the row with the highest id', `${has('writeAudit')} ${INV} ${SHA} const raw = db.prepare('INSERT INTO audit_log(at, actor, action, entity, entity_id, prev_hash, hash) VALUES (?, ?, ?, ?, ?, ?, ?)'); raw.run(50, 'a', 'x', 'product', 1, '', 'h1'); raw.run(10, 'b', 'y', 'product', 1, 'h1', 'h2'); const e = { at: 60, actor: 'ana', action: 'product.update', entity: 'product', entityId: 1, before: { name: 'A' }, after: { name: 'B' } }; assert.deepStrictEqual(mod.writeAudit(db, e), { id: 3, hash: chainHash('h2', e) }); assert.equal(db.prepare('SELECT prev_hash FROM audit_log WHERE id = 3').get().prev_hash, 'h2');`),
    ],
    hints: ['Read the last hash with `ORDER BY id DESC LIMIT 1`.', 'Hash `prev + "|" + payload` where payload is the JSON array.', '`e.before == null` covers both null and undefined.'],
    explanation: 'Every entry commits to the whole history before it through `prev`. The fixed-order array payload gives a stable serialization, and `?? null` makes a missing `before` hash the same way it is stored.',
    skills: ['audit-trail'],
  }),
  codeEx({
    slug: 'update-product-audited',
    title: 'An audited product update',
    prompt: `Export \`updateProductAudited(db, id, changes, actor, now)\`. Include your \`writeAudit\`. \`changes\` holds already-validated values for some of \`name, unitCostCents, priceCents, reorderPoint, reorderQty, active\` (boolean). In one transaction:

- Missing product → return \`null\`.
- \`changed\` = the keys in \`changes\` whose value differs from the current product, in the order listed above. If none, write nothing and return \`{ product, changed: [] }\`.
- Otherwise update those columns and write one audit entry: \`action: 'product.update'\`, \`entity: 'product'\`, \`entityId: id\`, \`before\`/\`after\` objects with only the changed fields.
- Return \`{ product: <updated domain product>, changed }\`. If anything fails, roll back both writes and rethrow.`,
    starter: S('updateProductAudited(db, id, changes, actor, now)'),
    solution: `${WRITE_AUDIT}

const FIELDS = { name: 'name', unitCostCents: 'unit_cost_cents', priceCents: 'price_cents', reorderPoint: 'reorder_point', reorderQty: 'reorder_qty', active: 'active' };

const toProduct = (row) => ({
  id: row.id, sku: row.sku, name: row.name,
  unitCostCents: row.unit_cost_cents, priceCents: row.price_cents,
  reorderPoint: row.reorder_point, reorderQty: row.reorder_qty,
  active: row.active === 1,
});

export function updateProductAudited(db, id, changes, actor, now) {
  db.exec('BEGIN');
  try {
    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!row) { db.exec('ROLLBACK'); return null; }
    const current = toProduct(row);
    const changed = Object.keys(FIELDS).filter((k) => k in changes && changes[k] !== current[k]);
    if (changed.length === 0) { db.exec('ROLLBACK'); return { product: current, changed: [] }; }
    const before = {};
    const after = {};
    for (const k of changed) {
      before[k] = current[k];
      after[k] = changes[k];
      const value = k === 'active' ? (changes[k] ? 1 : 0) : changes[k];
      db.prepare(\`UPDATE products SET \${FIELDS[k]} = ? WHERE id = ?\`).run(value, id);
    }
    writeAudit(db, { at: now, actor, action: 'product.update', entity: 'product', entityId: id, before, after });
    db.exec('COMMIT');
    return { product: { ...current, ...after }, changed };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}`,
    tests: [
      t('updates and audits the diff', `${has('updateProductAudited')} ${INV} const r = mod.updateProductAudited(db, 1, { priceCents: 550, name: 'Widget', active: false }, 'ana', 99); assert.deepStrictEqual(r, { product: { id: 1, sku: 'WID-001', name: 'Widget', unitCostCents: 250, priceCents: 550, reorderPoint: 10, reorderQty: 50, active: false }, changed: ['priceCents', 'active'] }); assert.deepStrictEqual(plain(db.prepare('SELECT price_cents, active FROM products WHERE id = 1').get()), { price_cents: 550, active: 0 }); const a = plain(db.prepare('SELECT at, actor, action, entity, entity_id, before_json, after_json, prev_hash FROM audit_log').get()); assert.deepStrictEqual(a, { at: 99, actor: 'ana', action: 'product.update', entity: 'product', entity_id: 1, before_json: '{"priceCents":500,"active":true}', after_json: '{"priceCents":550,"active":false}', prev_hash: '' });`),
      t('no-op and missing', `${has('updateProductAudited')} ${INV} assert.deepStrictEqual(mod.updateProductAudited(db, 2, { priceCents: 2000 }, 'ana', 1).changed, []); assert.equal(count('audit_log'), 0); assert.equal(mod.updateProductAudited(db, 9, { priceCents: 1 }, 'ana', 1), null); ${USABLE}`),
      t('failure rolls back both writes', `${has('updateProductAudited')} ${INV} assert.throws(() => mod.updateProductAudited(db, 3, { reorderPoint: 5, priceCents: -1 }, 'ana', 1)); assert.equal(db.prepare('SELECT reorder_point FROM products WHERE id = 3').get().reorder_point, 100); assert.equal(count('audit_log'), 0); db.exec("CREATE TRIGGER no_audit BEFORE INSERT ON audit_log BEGIN SELECT RAISE(ABORT, 'disk full'); END"); assert.throws(() => mod.updateProductAudited(db, 1, { priceCents: 600 }, 'ana', 2), /disk full/); assert.equal(db.prepare('SELECT price_cents FROM products WHERE id = 1').get().price_cents, 500); ${USABLE}`),
      t('entries chain across updates', `${has('updateProductAudited')} ${INV} mod.updateProductAudited(db, 1, { priceCents: 600 }, 'ana', 1); mod.updateProductAudited(db, 2, { reorderQty: 40 }, 'ben', 2); const rows = db.prepare('SELECT prev_hash, hash FROM audit_log ORDER BY id').all(); assert.equal(rows[1].prev_hash, rows[0].hash);`),
    ],
    hints: ['Map domain field names to columns with a small object; never put a user-supplied key into SQL unchecked.', 'Skip the audit (and the transaction work) when nothing changed.', 'Call `writeAudit` before COMMIT.'],
    explanation: 'The change and its audit entry share one transaction, so an audit failure (simulated here by a trigger) undoes the price change too. Only the fields that really changed are recorded, which keeps the log readable. Column names come from a fixed map, never from the caller, so building the UPDATE text is safe.',
    skills: ['sql-transactions', 'injection-defense'],
  }),
  codeEx({
    slug: 'verify-chain',
    title: 'Challenge: verify the chain',
    difficulty: 3,
    prompt: `Export \`verifyChain(db)\`. Walk \`audit_log\` by id. For each row, check that \`prev_hash\` equals the previous row's \`hash\` (\`''\` for the first row) and recompute ${HASH_RULE}, rebuilding \`before\`/\`after\` with \`JSON.parse\` (\`NULL\` → \`null\`) and \`entityId\` from \`entity_id\`. Return \`{ ok: true, count }\` if every row checks out, else \`{ ok: false, brokenAt: <id of the first bad row> }\`.`,
    starter: S('verifyChain(db)'),
    solution: `import { createHash } from 'node:crypto';

export function verifyChain(db) {
  const rows = db.prepare('SELECT * FROM audit_log ORDER BY id').all();
  let prev = '';
  for (const r of rows) {
    if (r.prev_hash !== prev) return { ok: false, brokenAt: r.id };
    const before = r.before_json === null ? null : JSON.parse(r.before_json);
    const after = r.after_json === null ? null : JSON.parse(r.after_json);
    const payload = JSON.stringify([r.at, r.actor, r.action, r.entity, r.entity_id, before, after]);
    const hash = createHash('sha256').update(prev + '|' + payload).digest('hex');
    if (hash !== r.hash) return { ok: false, brokenAt: r.id };
    prev = r.hash;
  }
  return { ok: true, count: rows.length };
}`,
    tests: [
      t('intact chain', `${has('verifyChain')} ${INV} ${SEAL} audit({ at: 1, actor: 'ana', action: 'product.update', entity: 'product', entityId: 1, before: { priceCents: 500 }, after: { priceCents: 550 } }); audit({ at: 2, actor: 'ben', action: 'product.archive', entity: 'product', entityId: 3, before: null, after: null }); audit({ at: 3, actor: 'ana', action: 'product.update', entity: 'product', entityId: 2, before: { name: 'Gadget' }, after: { name: 'Gadget 2' } }); assert.deepStrictEqual(mod.verifyChain(db), { ok: true, count: 3 });`),
      t('edited content is caught', `${has('verifyChain')} ${INV} ${SEAL} audit({ at: 1, actor: 'ana', action: 'a', entity: 'product', entityId: 1, before: null, after: { priceCents: 5 } }); audit({ at: 2, actor: 'ana', action: 'a', entity: 'product', entityId: 1, before: { priceCents: 5 }, after: { priceCents: 9 } }); audit({ at: 3, actor: 'ana', action: 'a', entity: 'product', entityId: 1, before: null, after: null }); db.exec('UPDATE audit_log SET after_json = \\'{"priceCents":1}\\' WHERE id = 2'); assert.deepStrictEqual(mod.verifyChain(db), { ok: false, brokenAt: 2 });`),
      t('rehashed row breaks the next link', `${has('verifyChain')} ${INV} ${SEAL} audit({ at: 1, actor: 'ana', action: 'a', entity: 'product', entityId: 1, before: null, after: null }); audit({ at: 2, actor: 'ana', action: 'a', entity: 'product', entityId: 1, before: null, after: null }); audit({ at: 3, actor: 'ana', action: 'a', entity: 'product', entityId: 1, before: null, after: null }); const first = db.prepare('SELECT hash FROM audit_log WHERE id = 1').get().hash; const forged = chainHash(first, { at: 2, actor: 'mallory', action: 'a', entity: 'product', entityId: 1 }); db.prepare("UPDATE audit_log SET actor = 'mallory', hash = ? WHERE id = 2").run(forged); assert.deepStrictEqual(mod.verifyChain(db), { ok: false, brokenAt: 3 });`),
      t('deleted row and empty log', `${has('verifyChain')} ${INV} ${SEAL} assert.deepStrictEqual(mod.verifyChain(db), { ok: true, count: 0 }); audit({ at: 1, actor: 'a', action: 'a', entity: 'product', entityId: 1 }); audit({ at: 2, actor: 'a', action: 'a', entity: 'product', entityId: 1 }); audit({ at: 3, actor: 'a', action: 'a', entity: 'product', entityId: 1 }); db.exec('DELETE FROM audit_log WHERE id = 2'); assert.deepStrictEqual(mod.verifyChain(db), { ok: false, brokenAt: 3 });`),
    ],
    hints: ['Keep the previous row\'s stored hash as you walk.', 'Rebuild the payload exactly as `writeAudit` did: same array order, `null` for missing JSON.', 'Check the link first, then the row\'s own hash.'],
    explanation: 'Two checks catch different attacks: recomputing a row\'s hash catches edited content, and the `prev_hash` link catches a row that was re-hashed to hide an edit, or a deleted row. Returning the first broken id tells an investigator exactly where history stops being trustworthy. (These tests tamper with a table that has no triggers, as an attacker with file access could.)',
    skills: ['audit-trail'],
  }),
  codeEx({
    slug: 'seal-entries',
    title: 'Seal entries in memory',
    prompt: `Export \`sealEntries(entries)\`. Given entries \`{ at, actor, action, entity, entityId, before?, after? }\` in order, return **new** objects with all original fields plus \`prevHash\` and \`hash\`, chained with ${HASH_RULE}. Do not mutate the inputs.`,
    starter: S('sealEntries(entries)'),
    solution: `import { createHash } from 'node:crypto';

export function sealEntries(entries) {
  let prev = '';
  return entries.map((e) => {
    const payload = JSON.stringify([e.at, e.actor, e.action, e.entity, e.entityId, e.before ?? null, e.after ?? null]);
    const hash = createHash('sha256').update(prev + '|' + payload).digest('hex');
    const sealed = { ...e, prevHash: prev, hash };
    prev = hash;
    return sealed;
  });
}`,
    tests: [
      t('chains in order', `${has('sealEntries')} ${SHA} const es = [{ at: 1, actor: 'ana', action: 'a', entity: 'product', entityId: 1, before: null, after: { x: 1 } }, { at: 2, actor: 'ben', action: 'b', entity: 'product', entityId: 2 }]; const out = mod.sealEntries(es); assert.equal(out[0].prevHash, ''); assert.equal(out[0].hash, chainHash('', es[0])); assert.equal(out[1].prevHash, out[0].hash); assert.equal(out[1].hash, chainHash(out[0].hash, es[1])); assert.equal(out[1].actor, 'ben');`),
      t('pure', `${has('sealEntries')} const es = [{ at: 1, actor: 'a', action: 'a', entity: 'product', entityId: 1 }]; const copy = structuredClone(es); const out = mod.sealEntries(es); assert.deepStrictEqual(es, copy); assert.notStrictEqual(out[0], es[0]); assert.deepStrictEqual(mod.sealEntries([]), []);`),
      t('order matters', `${has('sealEntries')} const a = { at: 1, actor: 'a', action: 'a', entity: 'product', entityId: 1 }; const b = { at: 2, actor: 'b', action: 'b', entity: 'product', entityId: 2 }; assert.notEqual(mod.sealEntries([a, b])[1].hash, mod.sealEntries([b, a])[0].hash); assert.notEqual(mod.sealEntries([a, b])[1].hash, mod.sealEntries([b])[0].hash);`),
    ],
    hints: ['Carry `prev` through a `map`.', 'Spread each entry into a new object before adding the hashes.'],
    explanation: 'This is the chain logic without the database, handy for exporting an audit trail or checking one received from elsewhere. The same entry gets a different hash depending on what came before it, which is the whole point of chaining.',
    skills: ['audit-trail', 'immutability'],
    reviewOf: ref(M, 'audit-log', 'verify-chain'),
  }),
  codeEx({
    slug: 'history-of',
    title: 'Read an entity\'s history',
    prompt: 'Export `historyOf(db, entity, entityId)`. Return the audit entries for that entity, oldest first (by `at`, then `id`), as `[{ at, actor, action, before, after }]` with `before`/`after` parsed from JSON (`NULL` → `null`).',
    starter: S('historyOf(db, entity, entityId)'),
    solution: `export function historyOf(db, entity, entityId) {
  return db.prepare('SELECT at, actor, action, before_json, after_json FROM audit_log WHERE entity = ? AND entity_id = ? ORDER BY at, id')
    .all(entity, entityId)
    .map((r) => ({
      at: r.at, actor: r.actor, action: r.action,
      before: r.before_json === null ? null : JSON.parse(r.before_json),
      after: r.after_json === null ? null : JSON.parse(r.after_json),
    }));
}`,
    tests: [
      t('one product\'s story', `${has('historyOf')} ${INV} ${SEAL} audit({ at: 5, actor: 'ana', action: 'product.update', entity: 'product', entityId: 1, before: { priceCents: 500 }, after: { priceCents: 550 } }); audit({ at: 6, actor: 'ben', action: 'product.update', entity: 'product', entityId: 2, before: { name: 'G' }, after: { name: 'H' } }); audit({ at: 3, actor: 'job:import', action: 'product.create', entity: 'product', entityId: 1, before: null, after: { sku: 'WID-001' } }); assert.deepStrictEqual(mod.historyOf(db, 'product', 1), [ { at: 3, actor: 'job:import', action: 'product.create', before: null, after: { sku: 'WID-001' } }, { at: 5, actor: 'ana', action: 'product.update', before: { priceCents: 500 }, after: { priceCents: 550 } } ]);`),
      t('entity type matters', `${has('historyOf')} ${INV} ${SEAL} audit({ at: 1, actor: 'a', action: 'x', entity: 'location', entityId: 1 }); assert.deepStrictEqual(mod.historyOf(db, 'product', 1), []);`),
      t('ties on at keep insertion order', `${has('historyOf')} ${INV} ${SEAL} audit({ at: 7, actor: 'ana', action: 'product.create', entity: 'product', entityId: 3, before: null, after: { sku: 'BOL-003' } }); audit({ at: 7, actor: 'ana', action: 'product.archive', entity: 'product', entityId: 3, before: { active: true }, after: null }); audit({ at: 2, actor: 'ben', action: 'product.update', entity: 'product', entityId: 33, before: null, after: null }); assert.deepStrictEqual(mod.historyOf(db, 'product', 3), [ { at: 7, actor: 'ana', action: 'product.create', before: null, after: { sku: 'BOL-003' } }, { at: 7, actor: 'ana', action: 'product.archive', before: { active: true }, after: null } ]);`),
    ],
    hints: ['Filter on both `entity` and `entity_id`.', "Sort with `ORDER BY at, id` so entries at the same time keep their insertion order, and parse each JSON column only when it is not NULL."],
    explanation: 'The history view is what people actually read: a timeline of who changed what. Parsing the JSON here keeps callers away from storage details, the same boundary the product repository keeps.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-audited-update',
    title: 'Change plus audit, atomically',
    prompt: 'Arrange the lines so the product change and its audit entry commit together, and the audit records the state before the change.',
    lines: [
      'function updateAudited(db, id, changes, actor, now) {',
      "  db.exec('BEGIN');",
      '  try {',
      '    const before = repo.get(id);',
      '    const saved = repo.update(id, changes);',
      "    writeAudit(db, { at: now, actor, action: 'product.update', entity: 'product', entityId: id, before, after: saved });",
      "    db.exec('COMMIT');",
      '    return saved;',
      '  } catch (err) {',
      "    db.exec('ROLLBACK');",
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ["    writeAudit(db, { at: now, actor, action: 'product.update', entity: 'product', entityId: id, before: saved, after: saved });"],
    hints: ['Read the old state before you change it.'],
    explanation: 'Load the old version, write the change, write the audit entry, then commit; any failure rolls back both. The distractor records the new version as "before", so the audit could never show what changed.',
  }),
  spotEx({
    slug: 'spot-audit-after-commit',
    title: 'Unaudited price change',
    prompt: 'When the audit insert fails (for example, the disk is full), the new price is still saved and there is no audit row for it. Click the line that causes this.',
    code: code`
      function setPrice(db, id, priceCents, actor, now) {
        const before = getProduct(db, id);
        db.exec('BEGIN');
        db.prepare('UPDATE products SET price_cents = ? WHERE id = ?').run(priceCents, id);
        db.exec('COMMIT');
        writeAudit(db, { at: now, actor, action: 'product.price', entity: 'product', entityId: id, before: { priceCents: before.priceCents }, after: { priceCents } });
      }`,
    bugLines: [5],
    hints: ['When does the price change become permanent?'],
    explanation: 'Line 5 commits the price change before the audit row is written, so an audit failure cannot undo it. Commit after `writeAudit` (and roll back in a catch block) so the two writes succeed or fail together.',
    skills: ['debugging', 'sql-transactions'],
  }),
  fillEx({
    slug: 'fill-append-only',
    title: 'Append-only trigger',
    prompt: 'Complete the trigger that makes the audit log refuse updates.',
    template: "CREATE TRIGGER audit_no_update ___ UPDATE ON audit_log\nBEGIN\n  SELECT ___(ABORT, 'audit log is append-only');\nEND;",
    blanks: [['BEFORE', 'before'], ['RAISE', 'raise']],
    hints: ['The trigger must fire before the row changes, and abort with a message.'],
    explanation: 'A `BEFORE UPDATE` trigger runs ahead of the change, and `RAISE(ABORT, msg)` cancels the statement with that error message. A twin trigger does the same for `DELETE`.',
    skills: ['schema-design'],
  }),
]);

export default module_(M, 'Reports & Audit Log', [reports, auditLog]);
