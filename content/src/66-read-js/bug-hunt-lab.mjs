import { lesson, module_, quiz, stepsEx, writtenEx, code } from '../_lib.mjs';
import { hunt, huntFix, huntTest, spotFix, fixEx, traceViz, annotateViz, fence, has, t } from '../_reading.mjs';
import { finishLesson } from './finish.mjs';

const C = 'read-js';
const M = 'bug-hunt-lab';
const ref = (lessonId, slug) => `${C}/${M}/${lessonId}/${slug}`;

// One ~60 line service; every exercise in the lab reads a variant of it.
const BASE = code`
  // inventory.js: stock and reservations for a small shop
  function createInventory(seed) {
    const products = new Map(seed.map((p) => [p.sku, { ...p }]));
    const reservations = new Map();
    let nextId = 1;

    function available(sku) {
      const product = products.get(sku);
      if (!product) return 0;
      let held = 0;
      for (const r of reservations.values()) {
        if (r.status !== 'held') continue;
        for (const line of r.lines) if (line.sku === sku) held += line.qty;
      }
      return product.stock - held;
    }

    function totalOf(lines) {
      return lines.reduce((sum, { sku, qty }) => sum + products.get(sku).price * qty, 0);
    }

    function reserve(customer, lines) {
      const problems = [];
      for (const { sku, qty } of lines) {
        if (!Number.isInteger(qty) || qty <= 0) problems.push(\`\${sku}: bad quantity\`);
        else if (available(sku) < qty) problems.push(\`\${sku}: only \${available(sku)} left\`);
      }
      if (problems.length) return { ok: false, problems };
      const id = 'r' + nextId++;
      reservations.set(id, { id, customer, lines: lines.map((l) => ({ ...l })), status: 'held' });
      return { ok: true, id, total: totalOf(lines) };
    }

    function confirm(id) {
      const r = reservations.get(id);
      if (!r || r.status !== 'held') return false;
      for (const { sku, qty } of r.lines) products.get(sku).stock -= qty;
      r.status = 'confirmed';
      return true;
    }

    function cancel(id) {
      const r = reservations.get(id);
      if (!r || r.status !== 'held') return false;
      r.status = 'cancelled';
      return true;
    }

    function report() {
      return [...products.values()]
        .map((p) => \`\${p.sku} stock=\${p.stock} free=\${available(p.sku)}\`)
        .join(' | ');
    }

    return { available, reserve, confirm, cancel, report };
  }
`;

const SEED = `[{ sku: 'pen', stock: 10, price: 150 }, { sku: 'ink', stock: 2, price: 450 }]`;
const swap = (from, to) => {
  if (!BASE.includes(from)) throw new Error('lab variant: missing ' + from);
  return BASE.replace(from, to);
};

const SCENARIO = `${BASE}

const inv = createInventory(${SEED});
const a = inv.reserve('ana', [{ sku: 'pen', qty: 3 }]);
const b = inv.reserve('ben', [{ sku: 'ink', qty: 2 }, { sku: 'pen', qty: 1 }]);
inv.confirm(a.id);
inv.cancel(b.id);
console.log(inv.report());`;

const labMd = `
## Bug hunt: one service, several bugs

This lab is about reading a whole file the way you would on your first day on a team: build a map first, then trace one real scenario, then hunt. Every exercise below uses a variant of this ~60-line inventory service. Each variant has a different bug, described only by its symptom.

### 1. Map the file

${annotateViz({
  title: 'inventory.js',
  code: BASE,
  regions: [
    { lines: [2, 5], kind: 'state', label: 'Private state', note: 'Products (copied from the seed), reservations by id, and an id counter. All of it lives in the closure.' },
    { lines: [7, 16], kind: 'flow', label: 'available(sku)', note: 'Stock minus quantities in **held** reservations. Confirmed ones have already been subtracted from stock.' },
    { lines: [18, 20], kind: 'note', label: 'totalOf', note: 'Price × qty, summed. Prices are in cents.' },
    { lines: [22, 32], kind: 'io', label: 'reserve', note: 'Validate every line, then store a copy of the lines with status `held`.' },
    { lines: [34, 40], kind: 'state', label: 'confirm', note: 'Only a held reservation can be confirmed. It decrements real stock.' },
    { lines: [42, 47], kind: 'state', label: 'cancel', note: 'Releases a hold. Stock never changed, so nothing is restored.' },
    { lines: [49, 53], kind: 'io', label: 'report', note: 'One summary per product: stock and free (= available).' },
  ],
})}

The key invariant to keep in your head: **free = stock − held**, and a reservation is counted **once**, either as *held* (before confirm) or inside *stock* (after confirm), never both.

### 2. Trace one scenario

${await traceViz({
  title: 'reserve → confirm → cancel → report',
  code: SCENARIO,
  probes: { 29: ['customer', 'lines', 'nextId'], 37: ['r.id', 'r.lines'], 45: ['r.id'], 50: ['[...reservations.values()].map((r) => r.id + ":" + r.status)'] },
  notes: {
    29: ['Ana\'s order passes validation.', 'Ben wants both ink pots. Ana\'s 3 pens are still held, but 10 − 3 leaves enough.'],
    37: 'Confirming moves Ana\'s 3 pens from "held" into a real stock decrement.',
    45: 'Ben cancels, which releases his hold. Stock was never touched.',
    50: 'Report: pen stock 7 (Ana confirmed), ink back to all free.',
  },
})}

### 3. Hunt

For each exercise: read the symptom, form a hypothesis about **which invariant broke**, then find the line. Do not read top to bottom looking for something odd. Go straight to the code that owns the broken invariant.

### Common mistakes

- Scanning for "weird-looking" code. Most real bugs look perfectly normal; it is the invariant they break that is wrong.
- Fixing where the symptom shows (\`report\`) instead of where the bad state is created.
- Missing the inputs that only break when combined: the same SKU twice in one order, confirming twice, cancelling after confirming.
`;

// Decoys (D-02): harmless edits, a different set per hunt variant, so a hunt can't be solved by diffing.
const LAB_DECOYS = [
  { from: '  const reservations = new Map();\n  let nextId = 1;', to: '  let nextId = 1;\n  const reservations = new Map();' },
  { rename: ['product', 'item'] },
  { from: 'sum + products.get(sku).price * qty', to: 'sum + qty * products.get(sku).price' },
  { from: 'return { available, reserve, confirm, cancel, report };', to: 'return { reserve, confirm, cancel, available, report };' },
];

const labHunts = await hunt(BASE, { decoys: LAB_DECOYS }, [
  { slug: 'spot-double-counted', title: 'Free stock drops twice',
    from: "if (r.status !== 'held') continue;", to: "if (r.status === 'cancelled') continue;",
    prompt: 'After Ana\'s reservation of 3 pens is **confirmed**, the report shows `pen stock=7 free=4`. Free should be 7: nothing else is held. Click the line that causes it.',
    driver: `const inv = createInventory(${SEED});\nconst a = inv.reserve('ana', [{ sku: 'pen', qty: 3 }]);\ninv.confirm(a.id);\nconsole.log(inv.report());`, buggy: 'pen stock=7 free=4 | ink stock=2 free=2', fixed: 'pen stock=7 free=7 | ink stock=2 free=2',
    hints: ['Which invariant broke? A confirmed reservation is being counted twice.', 'Look at which reservations `available` counts as held.'],
    explanation: 'The loop in `available` skips only cancelled reservations, so **confirmed** reservations still count as held, even though `confirm` already subtracted them from stock. Each confirmed unit is counted twice. The invariant is "count each reservation once": held ones as holds, confirmed ones inside `stock`.' },
  { slug: 'spot-confirm-twice', title: 'A double click empties the shelf', skills: ['idempotency'],
    from: "if (!r || r.status !== 'held') return false;\n    for (const { sku, qty } of r.lines)", to: "if (!r) return false;\n    for (const { sku, qty } of r.lines)",
    prompt: 'A user double-clicks "Confirm". The second click should do nothing (`false`), but stock drops twice: reserving 3 pens and confirming twice leaves `pen stock=4`, and the second call returns `true`. Click the line that causes it.',
    driver: `const inv = createInventory(${SEED});\nconst a = inv.reserve('ana', [{ sku: 'pen', qty: 3 }]);\nconsole.log(inv.confirm(a.id), inv.confirm(a.id));\nconsole.log(inv.report());`, buggy: 'true true\npen stock=4 free=4 | ink stock=2 free=2', fixed: 'true false\npen stock=7 free=7 | ink stock=2 free=2',
    hints: ['Compare the guard at the top of `confirm` with the one at the top of `cancel`.'],
    explanation: '`confirm` only checks that the reservation exists, not that it is still `held`, so a second confirm decrements stock again. State-changing operations need a state guard ("only from `held`"). That guard is also what makes a retried or double-clicked request safe (idempotent).' },
  { slug: 'spot-last-units', title: 'The last two ink pots can\'t be sold',
    from: 'else if (available(sku) < qty)', to: 'else if (available(sku) <= qty)',
    prompt: 'There are exactly 2 ink pots and nothing is held. Reserving 2 fails with `ink: only 2 left`, but reserving 1 works. Click the line that causes it.',
    driver: `const inv = createInventory(${SEED});\nconsole.log(JSON.stringify(inv.reserve('ana', [{ sku: 'ink', qty: 2 }])));`, buggy: '{"ok":false,"problems":["ink: only 2 left"]}', fixed: '{"ok":true,"id":"r1","total":900}',
    hints: ['The error message itself is a clue: "only 2 left", but 2 is what was asked for.', 'Check the comparison: should exactly-enough pass or fail?'],
    explanation: 'The check rejects when `available <= qty`, so asking for exactly what is left fails. Boundary comparisons are among the most common bugs in business logic. When an error message contradicts itself ("only 2 left" for a request of 2), look at the comparison that produced it.' },
]);

const labLesson = lesson('inventory-hunt', 'Bug Hunt: An Inventory Service', labMd, [
  ...labHunts,
  fixEx({
    slug: 'fix-duplicate-lines', title: 'Fix: one order can oversell', difficulty: 3, skills: ['code-reading', 'debugging', 'crud-validation'],
    prompt: 'An attacker discovered that a single order with the **same SKU twice** bypasses the stock check: `reserve("eve", [{ sku: "pen", qty: 6 }, { sku: "pen", qty: 6 }])` succeeds when only 10 pens exist, and free stock goes to −2.\n\nFix `reserve` so the stock check uses the **total quantity per SKU** across all lines of the order. Keep everything else the same:\n\n- a bad quantity is still reported per line as `sku: bad quantity`;\n- an over-request is reported **once per SKU** as `sku: only N left`, in order of first appearance;\n- a successful reservation keeps the lines exactly as given, and `total` is unchanged.\n\nThe module exports `createInventory`.',
    buggy: 'export ' + BASE,
    fixed: 'export ' + BASE.replace(code`
          const problems = [];
          for (const { sku, qty } of lines) {
            if (!Number.isInteger(qty) || qty <= 0) problems.push(\`\${sku}: bad quantity\`);
            else if (available(sku) < qty) problems.push(\`\${sku}: only \${available(sku)} left\`);
          }
    `.split('\n').map((l) => '    ' + l).join('\n'), code`
          const problems = [];
          const wanted = new Map();
          for (const { sku, qty } of lines) {
            if (!Number.isInteger(qty) || qty <= 0) problems.push(\`\${sku}: bad quantity\`);
            else wanted.set(sku, (wanted.get(sku) ?? 0) + qty);
          }
          for (const [sku, qty] of wanted) {
            if (available(sku) < qty) problems.push(\`\${sku}: only \${available(sku)} left\`);
          }
    `.split('\n').map((l) => '    ' + l).join('\n')),
    tests: [
      t('duplicate lines are summed before the check', has('createInventory') + `
        const inv = mod.createInventory(${SEED});
        const r = inv.reserve('eve', [{ sku: 'pen', qty: 6 }, { sku: 'pen', qty: 6 }]);
        assert.deepStrictEqual(r, { ok: false, problems: ['pen: only 10 left'] });
        assert.equal(inv.available('pen'), 10);`),
      t('duplicates that fit are fine', `
        const inv = mod.createInventory(${SEED});
        const r = inv.reserve('ana', [{ sku: 'pen', qty: 4 }, { sku: 'ink', qty: 1 }, { sku: 'pen', qty: 6 }]);
        assert.equal(r.ok, true); assert.equal(r.total, 4 * 150 + 450 + 6 * 150); assert.equal(inv.available('pen'), 0);`),
      t('problems: bad quantities per line, shortages once per sku in first-seen order', `
        const inv = mod.createInventory(${SEED});
        const r = inv.reserve('x', [{ sku: 'ink', qty: 2 }, { sku: 'pen', qty: 0 }, { sku: 'ink', qty: 1 }, { sku: 'pen', qty: 11 }]);
        assert.deepStrictEqual(r, { ok: false, problems: ['pen: bad quantity', 'ink: only 2 left', 'pen: only 10 left'] });`),
      t('holds from other orders still count', `
        const inv = mod.createInventory(${SEED});
        inv.reserve('a', [{ sku: 'ink', qty: 1 }]);
        assert.deepStrictEqual(inv.reserve('b', [{ sku: 'ink', qty: 1 }, { sku: 'ink', qty: 1 }]).problems, ['ink: only 1 left']);
        assert.equal(inv.reserve('c', [{ sku: 'ink', qty: 1 }]).ok, true);`),
      t('a confirmed reservation is no longer counted as held', `
        const inv = mod.createInventory(${SEED});
        const r = inv.reserve('ana', [{ sku: 'pen', qty: 3 }]);
        inv.confirm(r.id);
        assert.equal(inv.available('pen'), 7);
        assert.equal(inv.reserve('bo', [{ sku: 'pen', qty: 7 }]).ok, true);`),
      t('cancel releases a hold once', `
        const inv = mod.createInventory(${SEED});
        const r = inv.reserve('ana', [{ sku: 'ink', qty: 2 }]);
        assert.equal(inv.cancel(r.id), true);
        assert.equal(inv.cancel(r.id), false);
        assert.equal(inv.available('ink'), 2);`),
      t('unknown skus still report 0 left', `
        const inv = mod.createInventory(${SEED});
        assert.deepStrictEqual(inv.reserve('z', [{ sku: 'cap', qty: 1 }]).problems, ['cap: only 0 left']);`),
    ],
    hints: ['Trace the attack: what does `available("pen")` return while checking line 1, and while checking line 2?', 'Each line is checked against the same `available` value, because nothing is held until the whole order passes.', 'Sum the quantities per SKU (a `Map` keeps first-seen order), then check each SKU\'s total once. Keep the bad-quantity check per line.'],
    explanation: 'The loop checked each line against current availability, but nothing is held until the whole order passes, so two lines of 6 each saw "10 available". Validation must check the **aggregate** an operation will apply, not each piece in isolation. The same bug appears with coupon stacking, transfer limits and rate limits. Notice that the fix still reports bad quantities per line, but shortages per SKU.',
  }),
  quiz({
    slug: 'quiz-which-input-breaks', title: 'Which input breaks the invariant?', difficulty: 2, skills: ['code-reading', 'crud-validation'],
    reviewOf: ref('inventory-hunt', 'fix-duplicate-lines'),
    prompt: 'In the **original** service (the code map at the top of this lesson), with 10 pens and 2 ink pots and nothing held, which call leaves `available("pen")` negative?',
    options: [
      '`reserve("x", [{ sku: "pen", qty: 7 }, { sku: "pen", qty: 7 }])`',
      '`reserve("x", [{ sku: "pen", qty: 6 }, { sku: "ink", qty: 3 }])`',
      '`reserve("x", [{ sku: "pen", qty: 10 }])`, then `confirm` and `cancel` it',
      '`reserve("x", [{ sku: "pen", qty: 2.5 }])`',
    ],
    answer: 0,
    hints: ['Which lines does `reserve` check against the same availability number?'],
    explanation: 'Each line is checked separately against the same 10 available pens, so two lines of 7 both pass and the hold becomes 14: available is −4. The pen-and-ink order is rejected as a whole (3 ink exceed the 2 in stock), confirming then cancelling never makes free stock negative (cancel refuses a confirmed order), and `2.5` fails `Number.isInteger`.',
  }),
  stepsEx({
    slug: 'walk-cancel-after-confirm', title: 'What happens if you cancel a confirmed order?', skills: ['code-reading'],
    prompt: 'A product manager asks: "If someone cancels **after** confirming, do we put the stock back?" Answer it by reading the original service, not by guessing.\n\n' + fence(code`
      function cancel(id) {
        const r = reservations.get(id);
        if (!r || r.status !== 'held') return false;
        r.status = 'cancelled';
        return true;
      }
    `),
    steps: [
      { text: 'Start with the guard on line 3. A confirmed reservation has `status: "confirmed"`.',
        question: 'What does `cancel` return for a confirmed reservation?', options: ['`false`, and nothing changes', '`true`, and stock is restored', '`true`, but stock is not restored', 'It throws'], answer: 0 },
      { text: 'The guard rejects anything that is not `held`, so cancelling a confirmed order returns `false` and changes nothing. Now check whether *any* function restores stock.',
        question: 'Which function ever increases `product.stock`?', options: ['None of them', '`cancel`', '`confirm`', '`report`'], answer: 0 },
      { text: 'Nothing ever increases stock. `confirm` is the only writer, and it only subtracts. So the honest answer to the product manager is: **"No. A confirmed order can\'t be cancelled through this service at all; that needs a new refund/return operation."** That is a missing feature, not a bug, and reading the code is what lets you say so with confidence.' },
    ],
    explanation: 'Answering "what happens if…" questions from the code (guards first, then every writer of the relevant state) is one of the most valuable reading skills on a team. It turns a guess into a fact you can point at.',
  }),
  writtenEx({
    slug: 'review-inventory', title: 'Write the review comment', difficulty: 2, format: 'pr-review', skills: ['code-reading', 'crud-validation'],
    prompt: 'A teammate opens a PR that adds this method to the original service:\n\n' + fence(code`
      function restock(sku, qty) {
        const product = products.get(sku);
        product.stock += qty;
        return available(sku);
      }
    `) + '\n\nWrite the review comment you would leave. Cover what can go wrong with the inputs, what the method returns, and what you would ask for.',
    starter: 'Findings:\n\nSuggested change:\n\nTests to add:\n',
    solution: 'Findings: (1) Unknown sku: `products.get` returns undefined and `product.stock` throws a TypeError. Return a clear error or false instead. (2) `qty` is not validated, so `restock("pen", -50)` silently removes stock, `restock("pen", 2.5)` creates fractional stock, and `restock("pen", "5")` turns stock into the string "105" via `+=`. Require a positive integer. (3) Returning `available` (free stock) rather than `stock` may surprise callers; name it or document it. Suggested change: guard the product exists, `Number.isInteger(qty) && qty > 0`, then increment, and return `{ stock, free }`. Tests: unknown sku, zero/negative/fractional/string qty, restock while holds exist (free = stock − held), and that holds are unaffected.',
    rubric: [
      { id: 'unknown-sku', label: 'Points out that an unknown SKU crashes on `product.stock`.' },
      { id: 'qty-validation', label: 'Flags unvalidated qty, including at least one of negative, fractional, or string (string concatenation via +=).' },
      { id: 'return-value', label: 'Comments on what the method returns (free vs stock) and asks for clarity.' },
      { id: 'tests', label: 'Lists concrete tests, including restocking while holds exist.' },
    ],
    hints: ['Try the inputs `("nope", 5)`, `("pen", -5)` and `("pen", "5")` in your head.'],
    explanation: 'A strong review comment names concrete inputs and their observable results. "`restock("pen", "5")` makes stock the string "105"" gets fixed; "should validate input" gets argued about.',
  }),
]);
await finishLesson(labLesson, 'bug-hunt-lab/inventory-hunt', { hunts: labHunts });

export default module_(M, 'Bug Hunt Lab', [labLesson]);
