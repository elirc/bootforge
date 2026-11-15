import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, fence, load, casesFrom } from './_cr.mjs';

const M = 'refactor-review';

/** A test asserting that mod[fn] matches recorded legacy results for each argument list. */
function sameAsLegacy(name, fn, legacy, argLists) {
  const pairs = argLists.map((args) => [args, legacy(...structuredClone(args))]);
  return t(name, has(fn) + 'const pairs = ' + JSON.stringify(pairs) + ';\nfor (const [args, expected] of pairs) assert.deepStrictEqual(mod.' + fn + '(...args), expected, JSON.stringify(args));');
}

// ---------- legacy code for the refactoring lesson ----------
const PROCESS_LEGACY = code`
  function processOrders(orders) {
    var out = [], grand = 0;
    for (var i = 0; i < orders.length; i++) {
      var o = orders[i];
      if (o.status === 'cancelled' || o.status === 'draft') continue;
      if (o.test === true) continue;
      var t = 0;
      for (var j = 0; j < o.lines.length; j++) {
        var ln = o.lines[j];
        var price = ln.unitCents * ln.qty;
        if (ln.discountPct) price = price - Math.round(price * ln.discountPct / 100);
        t += price;
      }
      if (o.coupon === 'SHIPFREE') {
        // nothing: shipping is waived
      } else {
        t += o.shippingCents || 0;
      }
      grand += t;
      out.push(o.id + ': ' + (t / 100).toFixed(2));
    }
    out.push('TOTAL: ' + (grand / 100).toFixed(2));
    return out;
  }
`;
const processLegacy = load(PROCESS_LEGACY, 'processOrders');
const ORDERS = [
  { id: 'A1', status: 'paid', lines: [{ unitCents: 1999, qty: 2 }, { unitCents: 500, qty: 1, discountPct: 10 }], shippingCents: 700 },
  { id: 'A2', status: 'draft', lines: [{ unitCents: 100, qty: 1 }] },
  { id: 'A3', status: 'paid', test: true, lines: [{ unitCents: 100, qty: 1 }] },
  { id: 'A4', status: 'shipped', coupon: 'SHIPFREE', lines: [{ unitCents: 333, qty: 3, discountPct: 15 }], shippingCents: 900 },
  { id: 'A5', status: 'paid', lines: [] },
  { id: 'A6', status: 'cancelled', lines: [{ unitCents: 5000, qty: 1 }] },
];

const STATUS_LEGACY = code`
  function statusLabel(code) {
    var label;
    switch (code) {
      case 'new':
      case 'pending':
        label = 'Waiting';
        break;
      case 'paid':
        label = 'Paid';
        break;
      case 'shipped':
        label = 'On its way';
        break;
      case 'delivered':
        label = 'Delivered';
        break;
      case 'refunded':
      case 'cancelled':
        label = 'Closed';
        break;
      default:
        label = 'Unknown (' + code + ')';
    }
    return label;
  }
`;
const statusLegacy = load(STATUS_LEGACY, 'statusLabel');

const GUARD_LEGACY = code`
  function canCheckout(user, cart) {
    if (user) {
      if (user.verified) {
        if (cart.items.length > 0) {
          if (!cart.items.some(function (i) { return i.stock < i.qty; })) {
            if (user.country === 'US' || user.country === 'CA') {
              return { ok: true, reason: null };
            } else {
              return { ok: false, reason: 'region' };
            }
          } else {
            return { ok: false, reason: 'stock' };
          }
        } else {
          return { ok: false, reason: 'empty' };
        }
      } else {
        return { ok: false, reason: 'unverified' };
      }
    }
    return { ok: false, reason: 'login' };
  }
`;
const guardLegacy = load(GUARD_LEGACY, 'canCheckout');
const ITEMS_OK = { items: [{ stock: 5, qty: 2 }] };
const GUARD_CASES = [
  [null, ITEMS_OK],
  [{ verified: false, country: 'US' }, ITEMS_OK],
  [{ verified: true, country: 'US' }, { items: [] }],
  [{ verified: true, country: 'US' }, { items: [{ stock: 1, qty: 2 }] }],
  [{ verified: true, country: 'FR' }, ITEMS_OK],
  [{ verified: true, country: 'CA' }, ITEMS_OK],
  [{ verified: false, country: 'FR' }, { items: [] }],
];

const ADDRESS_LEGACY = code`
  function formatAddress(a, style) {
    var lines = [];
    if (style === 'us') {
      if (a.name) lines.push(a.name.trim());
      if (a.company) lines.push(a.company.trim());
      lines.push(a.street.trim());
      if (a.unit) lines[lines.length - 1] += ' ' + a.unit.trim();
      lines.push(a.city.trim() + ', ' + a.region.trim() + ' ' + a.postal.trim());
    } else {
      if (a.name) lines.push(a.name.trim());
      if (a.company) lines.push(a.company.trim());
      lines.push(a.street.trim());
      if (a.unit) lines[lines.length - 1] += ' ' + a.unit.trim();
      lines.push(a.postal.trim() + ' ' + a.city.trim());
      lines.push(a.country.trim().toUpperCase());
    }
    return lines.join('\\n');
  }
`;
const addressLegacy = load(ADDRESS_LEGACY, 'formatAddress');
const ADDR_US = { name: ' Ada Lovelace ', street: '12 Main St', unit: 'Apt 4', city: 'Springfield', region: 'IL', postal: '62701', country: ' usa ' };
const ADDR_INTL = { company: 'Acme GmbH', street: 'Hauptstr. 5 ', city: 'Berlin', postal: '10115', country: 'germany', region: '' };
const ADDR_MIN = { street: '1 Elm', city: 'Austin', region: 'TX', postal: '73301', country: 'us' };

const NAME_LEGACY = code`
  function formatName(first, last, opts) {
    opts = opts || {};
    var f = (first || '').trim(), l = (last || '').trim();
    if (!f && !l) return 'Anonymous';
    if (opts.formal) return l ? l.toUpperCase() + (f ? ', ' + f : '') : f;
    return f && l ? f + ' ' + l : f || l;
  }
`;

const PAYROLL_LEGACY = code`
  function payroll(emps) {
    var lines = [], total = 0, i, e, h, ot, base, g, tax;
    for (i = 0; i < emps.length; i++) {
      e = emps[i];
      h = e.hours;
      ot = 0;
      if (h > 40) { ot = h - 40; h = 40; }
      base = h * e.rateCents + ot * Math.round(e.rateCents * 1.5);
      if (e.holidayHours) base += e.holidayHours * e.rateCents * 2;
      g = base;
      if (g <= 50000) tax = 0;
      else if (g <= 150000) tax = Math.round((g - 50000) * 0.1);
      else tax = 10000 + Math.round((g - 150000) * 0.2);
      total += g - tax;
      lines.push(e.name + ': gross ' + (g / 100).toFixed(2) + ', tax ' + (tax / 100).toFixed(2) + ', net ' + ((g - tax) / 100).toFixed(2));
    }
    lines.push('Net total: ' + (total / 100).toFixed(2));
    return lines;
  }
`;
const payrollLegacy = load(PAYROLL_LEGACY, 'payroll');
const grossRef = (e) => Math.min(e.hours, 40) * e.rateCents + Math.max(0, e.hours - 40) * Math.round(e.rateCents * 1.5) + (e.holidayHours ? e.holidayHours * e.rateCents * 2 : 0);
const taxRef = (g) => (g <= 50000 ? 0 : g <= 150000 ? Math.round((g - 50000) * 0.1) : 10000 + Math.round((g - 150000) * 0.2));
const STAFF = [
  { name: 'Ana', hours: 38, rateCents: 2500 },
  { name: 'Ben', hours: 45, rateCents: 3333 },
  { name: 'Cy', hours: 40, rateCents: 1000, holidayHours: 8 },
  { name: 'Dee', hours: 10, rateCents: 1500 },
  { name: 'Eve', hours: 50, rateCents: 4000, holidayHours: 4 },
];

const INVOICE_LEGACY = code`
  function invoice(items, region) {
    var s = 0, out = [], k, it, rate;
    for (k = 0; k < items.length; k++) {
      it = items[k];
      s += it.cents * it.qty;
      out.push(it.qty + ' x ' + it.name + ' @ ' + (it.cents / 100).toFixed(2));
    }
    rate = region === 'EU' ? 0.2 : region === 'UK' ? 0.2 : region === 'CA' ? 0.05 : 0;
    var tx = Math.round(s * rate);
    out.push('Subtotal ' + (s / 100).toFixed(2));
    if (tx > 0) out.push('Tax ' + (tx / 100).toFixed(2));
    out.push('Total ' + ((s + tx) / 100).toFixed(2));
    return out;
  }
`;
const invoiceLegacy = load(INVOICE_LEGACY, 'invoice');
const INV_ITEMS = [{ name: 'Mug', cents: 1250, qty: 2 }, { name: 'Tea', cents: 899, qty: 3 }];

// ---------- Lesson 1: refactoring safely ----------

const refactorSafely = lesson('refactor-safely', 'Refactoring Without Changing Behavior', `
## Change the shape, keep the behavior

**Refactoring** means changing the structure of code without changing what it does. It is how you make legacy code readable enough to work on. The danger is obvious: if you change behavior by accident, you have shipped a bug while "just cleaning up".

The safe loop:

1. **Pin the current behavior** with tests, including the weird parts. These are *characterization tests*: they record what the code does today, not what you wish it did.
2. **Make one small change**: extract a function, rename a variable, replace a nested \`if\` with a guard clause, turn a \`switch\` into a lookup table.
3. **Run the tests.** Green? Commit and repeat. Red? Undo the last small step, not the whole morning.

### Worked example: extract function

~~~js
for (var i = 0; i < orders.length; i++) {
  var o = orders[i];
  if (o.status === 'cancelled' || o.status === 'draft') continue;
  if (o.test === true) continue;
  // ... 15 more lines computing a total ...
}
~~~

Lines 3-4 answer one question: "should this order be billed?" Extract them:

~~~js
function isBillable(order) {
  if (order.status === 'cancelled' || order.status === 'draft') return false;
  return order.test !== true;
}
~~~

Each \`continue\` became a \`return false\`, and the loop becomes \`if (!isBillable(o)) continue;\`. Watch the details: the original skips only when \`test === true\`, so \`test: 'yes'\` is still billed. Writing \`!order.test\` would change behavior for that value. Keep the exact comparison, and raise the question separately.

### Common mistakes

- Refactoring without tests and "seeing" that two versions are equivalent.
- Fixing bugs in the same change as a refactor. Separate them so each change is easy to review.
- Replacing an explicit check (\`=== undefined\`) with a truthiness check (\`||\`, \`!x\`) that treats \`0\` or \`""\` differently.
- Reordering conditions that return early. Order often encodes priority.
`, [
  quiz({
    slug: 'quiz-refactor-definition', title: 'What counts as a refactor?', skills: ['code-reading'],
    prompt: 'Which change is a refactoring, in the strict sense?',
    options: [
      'Extracting three lines into a named helper while every output stays the same',
      'Fixing an off-by-one error while renaming variables, since the tests still pass',
      'Adding a new discount code to a rules table',
      'Making an error message friendlier',
    ],
    answer: 0,
    hints: ['Refactoring changes structure, not observable behavior.'],
    explanation: 'Only the extraction keeps every observable result identical. The others change behavior, even if only an error message, and belong in separate, clearly labeled changes.',
  }),
  flashcard({
    slug: 'card-characterization-test',
    front: 'What is a characterization test?',
    back: 'A test that records what existing code **currently** does, including quirks, so a refactor can prove it changed nothing. It describes reality, not the ideal.',
    explanation: 'You write them before refactoring legacy code that has no tests. If a quirk later turns out to be a bug, you change that test on purpose in a separate change.',
    skills: ['testing'],
  }),
  outputEx({
    slug: 'trace-refactor-equivalence', title: 'Are they equivalent?', difficulty: 2, skills: ['code-reading'],
    prompt: 'Someone "simplified" `oldShip` into `newShip`. Trace both for each sample and predict exactly what this prints.',
    code: code`
      function oldShip(order) {
        if (order.total >= 5000) {
          return 0;
        } else {
          if (order.express) {
            return 1500;
          } else {
            return 500;
          }
        }
      }

      function newShip(order) {
        if (order.express) return 1500;
        if (order.total >= 5000) return 0;
        return 500;
      }

      const samples = [
        { total: 1000, express: false },
        { total: 1000, express: true },
        { total: 6000, express: false },
        { total: 6000, express: true },
      ];
      for (const s of samples) {
        const a = oldShip(s);
        const b = newShip(s);
        console.log(s.total + ' ' + s.express + ': ' + a + ' ' + b + (a === b ? '' : ' DIFF'));
      }
    `,
    hints: ['In `oldShip`, which check runs first?'],
    explanation: 'In the original, free shipping over 5000 wins even for express orders. The rewrite checks express first, so a large express order now costs 1500. The guard clauses look cleaner, but reordering early returns changed the priority. A table of samples like this is a quick characterization test.',
  }),
  stepsEx({
    slug: 'worked-extract-function', title: 'One extraction at a time', skills: ['code-reading'],
    prompt: 'You are refactoring `processOrders` (the legacy loop from the lesson). Characterization tests already pass. Follow the steps.\n\n' + fence(PROCESS_LEGACY),
    steps: [
      { text: 'Step 1: the two `continue` lines decide whether an order is billed. Extract `isBillable(order)` and replace them with `if (!isBillable(o)) continue;`. Run the tests: green.',
        question: 'Which part should you extract next?', options: ['The inner loop body that prices one line', 'The final TOTAL line', 'Nothing; one extraction per day is the limit'], answer: 0 },
      { text: 'Step 2: the inner body computes the price of one line with its discount. Extract `lineTotal(line)`. Tests: green.',
        question: 'The coupon block has an empty `if` branch. What does it really do?', options: ['Adds shipping unless the coupon is SHIPFREE', 'Throws for SHIPFREE', 'Doubles shipping for SHIPFREE'], answer: 0 },
      { text: 'Step 3: the empty branch is a negated condition in disguise. Extract `orderTotal(order)` as the sum of `lineTotal` plus shipping when `order.coupon !== "SHIPFREE"`, keeping `|| 0` for missing shipping. Tests: green.',
        question: 'What is left in `processOrders`?', options: ['Filter billable orders, format each total, and add the TOTAL line', 'Nothing, it can be deleted because the totals are computed elsewhere', 'Only the discount math'], answer: 0 },
      { text: 'The loop now reads as a summary:\n\n```js\nexport function processOrders(orders) {\n  const billable = orders.filter(isBillable);\n  const totals = billable.map(orderTotal);\n  const lines = billable.map((o, i) => o.id + \': \' + (totals[i] / 100).toFixed(2));\n  const grand = totals.reduce((a, b) => a + b, 0);\n  return [...lines, \'TOTAL: \' + (grand / 100).toFixed(2)];\n}\n```\n\nFour small, tested steps, and each helper can now be tested and reused on its own.' },
    ],
    hints: ['Look for blocks that answer one question, and give each a name.'],
    explanation: 'Each extraction is small enough to verify by running the tests, and each produces a named, testable helper. The empty `if` branch is a classic legacy pattern; turning it into a positive condition is part of making the code say what it means.',
  }),
  spotEx({
    slug: 'spot-refactor-regression', title: 'The cleanup broke zero',
    prompt: 'After a "cleanup" refactor, `stockLabel({ qty: 0 })` returns `"unknown"` instead of `"out of stock"`. Before the refactor, the first check was `if (item.qty === undefined || item.qty === null) return "unknown";`. Click the line that changed behavior.',
    code: code`
      function stockLabel(item) {
        if (!item.qty) return 'unknown';
        if (item.qty === 0) return 'out of stock';
        if (item.qty < 5) return 'low stock';
        return 'in stock';
      }`,
    bugLines: [2],
    hints: ['Which values make `!item.qty` true?'],
    explanation: '`!item.qty` is true for 0 as well as for missing values, so line 2 swallows the zero case before line 3 can see it. Replacing an explicit null check with a truthiness check is one of the most common refactoring regressions. Use `item.qty == null` or the original two comparisons.',
    skills: ['debugging', 'code-reading'],
  }),
  parsonsEx({
    slug: 'parsons-guard-clauses', title: 'Flatten with guard clauses',
    prompt: 'Arrange the lines into a flat version of the nested `canCheckout` from this lesson\'s challenge set. It must return the same reason as the original for every input: `"login"`, then `"unverified"`, then `"empty"`, then `"stock"`, then `"region"`, otherwise `null`.',
    lines: [
      'function blockReason(user, cart) {',
      "  if (!user) return 'login';",
      "  if (!user.verified) return 'unverified';",
      "  if (cart.items.length === 0) return 'empty';",
      "  if (cart.items.some((i) => i.stock < i.qty)) return 'stock';",
      "  if (user.country !== 'US' && user.country !== 'CA') return 'region';",
      '  return null;',
      '}',
    ],
    distractors: ["  if (user.country !== 'US' || user.country !== 'CA') return 'region';"],
    hints: ['The nesting order of the original is the priority order of the guards.', 'De Morgan: "not (US or CA)" is "not US **and** not CA".'],
    explanation: 'Each level of nesting becomes one guard, in the same order, so the first failing check still wins. The distractor uses `||`, which is true for every country (no country is both US and CA), so every user would be blocked by region.',
  }),
  matchEx({
    slug: 'match-refactorings', title: 'Smell to refactoring',
    prompt: 'Match each code smell with the refactoring that usually fixes it.',
    pairs: [
      ['A 120-line function doing four jobs', 'Extract function'],
      ['Five levels of nested if/else', 'Replace nesting with guard clauses'],
      ['A switch that maps codes to labels', 'Replace with a lookup table'],
      ['The same six lines in two branches', 'Pull the shared lines into one helper'],
      ['`86400000` appearing in several places', 'Introduce a named constant'],
      ['A boolean parameter that switches behavior', 'Split into two functions'],
    ],
    hints: ['Each refactoring removes one specific kind of reading effort.'],
    explanation: 'Each smell makes code harder to read in a specific way, and each refactoring removes that cost without changing behavior. Knowing the pairs lets you name what you are about to do in a commit message.',
    skills: ['code-reading'],
  }),
  codeEx({
    slug: 'refactor-extract-helpers', title: 'Extract helpers from processOrders',
    prompt: 'Refactor the legacy `processOrders` (shown in the starter) by extracting three exported helpers, then rewrite `processOrders` to use them. Every output must stay identical.\n\n- `isBillable(order)`: false for `cancelled` or `draft` status, or when `test === true`\n- `lineTotal(line)`: `unitCents * qty`, minus the rounded discount when `discountPct` is set\n- `orderTotal(order)`: sum of line totals plus `shippingCents` (missing means 0), unless the coupon is `SHIPFREE`',
    starter: 'export ' + PROCESS_LEGACY,
    solution: code`
      export function isBillable(order) {
        if (order.status === 'cancelled' || order.status === 'draft') return false;
        return order.test !== true;
      }

      export function lineTotal(line) {
        const price = line.unitCents * line.qty;
        return line.discountPct ? price - Math.round((price * line.discountPct) / 100) : price;
      }

      export function orderTotal(order) {
        const items = order.lines.reduce((sum, line) => sum + lineTotal(line), 0);
        const shipping = order.coupon === 'SHIPFREE' ? 0 : order.shippingCents || 0;
        return items + shipping;
      }

      const dollars = (cents) => (cents / 100).toFixed(2);

      export function processOrders(orders) {
        const billable = orders.filter(isBillable);
        const totals = billable.map(orderTotal);
        const grand = totals.reduce((a, b) => a + b, 0);
        return [...billable.map((o, i) => o.id + ': ' + dollars(totals[i])), 'TOTAL: ' + dollars(grand)];
      }
    `,
    tests: [
      sameAsLegacy('processOrders output is unchanged', 'processOrders', processLegacy, [[ORDERS], [[]], [ORDERS.slice(0, 1)], [[{ id: 'Z', status: 'paid', test: 'yes', lines: [{ unitCents: 250, qty: 4, discountPct: 33 }] }]]]),
      t('isBillable', `${has('isBillable')}
        assert.equal(mod.isBillable({ status: 'paid' }), true);
        assert.equal(mod.isBillable({ status: 'draft' }), false);
        assert.equal(mod.isBillable({ status: 'cancelled' }), false);
        assert.equal(mod.isBillable({ status: 'paid', test: true }), false);
        assert.equal(mod.isBillable({ status: 'paid', test: 'yes' }), true, 'only test === true is skipped');`),
      t('lineTotal', `${has('lineTotal')}
        assert.equal(mod.lineTotal({ unitCents: 1999, qty: 2 }), 3998);
        assert.equal(mod.lineTotal({ unitCents: 333, qty: 3, discountPct: 15 }), 849);
        assert.equal(mod.lineTotal({ unitCents: 500, qty: 1, discountPct: 0 }), 500);`),
      t('orderTotal', `${has('orderTotal')}
        assert.equal(mod.orderTotal({ lines: [{ unitCents: 100, qty: 2 }], shippingCents: 700 }), 900);
        assert.equal(mod.orderTotal({ lines: [{ unitCents: 100, qty: 2 }], shippingCents: 700, coupon: 'SHIPFREE' }), 200);
        assert.equal(mod.orderTotal({ lines: [] }), 0);`),
    ],
    hints: ['Extract one helper at a time and keep the original loop working between steps.', 'Keep `=== true` for the test flag and `|| 0` for missing shipping: those are behavior.', 'Once the helpers exist, `processOrders` is filter, map, and a sum.'],
    explanation: 'The recorded legacy outputs act as characterization tests, so any accidental change shows up immediately. The helper tests then pin each piece on its own. Notice the deliberate quirks you had to keep: `test: "yes"` is still billable, and a discount of 0 is treated as no discount.',
  }),
  codeEx({
    slug: 'refactor-lookup-table', title: 'Replace a switch with a table',
    prompt: 'Refactor the legacy `statusLabel` (in the starter) into a lookup table. Export `STATUS_LABELS`, an object mapping each known code to its label, and rewrite `statusLabel(code)` to use it. Every result must stay identical, including unknown codes. Careful: what does a plain object return for `"toString"`?',
    starter: 'export ' + STATUS_LEGACY,
    solution: code`
      export const STATUS_LABELS = {
        new: 'Waiting',
        pending: 'Waiting',
        paid: 'Paid',
        shipped: 'On its way',
        delivered: 'Delivered',
        refunded: 'Closed',
        cancelled: 'Closed',
      };

      export function statusLabel(code) {
        return Object.hasOwn(STATUS_LABELS, code) ? STATUS_LABELS[code] : 'Unknown (' + code + ')';
      }
    `,
    tests: [
      t('STATUS_LABELS lists every known code', `${has('STATUS_LABELS', 'object')}
        assert.deepStrictEqual(Object.entries(mod.STATUS_LABELS).sort(), [['cancelled', 'Closed'], ['delivered', 'Delivered'], ['new', 'Waiting'], ['paid', 'Paid'], ['pending', 'Waiting'], ['refunded', 'Closed'], ['shipped', 'On its way']]);`),
      sameAsLegacy('labels are unchanged', 'statusLabel', statusLegacy, [['new'], ['pending'], ['paid'], ['shipped'], ['delivered'], ['refunded'], ['cancelled'], ['lost'], [''], ['toString'], ['constructor'], ['__proto__']]),
      t('statusLabel reads the exported table', `${has('STATUS_LABELS', 'object')}${has('statusLabel')}
        const saved = mod.STATUS_LABELS.paid;
        mod.STATUS_LABELS.paid = 'Paid in full';
        try { assert.equal(mod.statusLabel('paid'), 'Paid in full', 'statusLabel must look the code up in STATUS_LABELS'); } finally { mod.STATUS_LABELS.paid = saved; }
        assert.equal(mod.statusLabel('hasOwnProperty'), 'Unknown (hasOwnProperty)');`),
    ],
    hints: ['Grouped `case` labels become separate keys with the same value.', '`STATUS_LABELS["toString"]` finds a function on the prototype. Use `Object.hasOwn` (or a `Map`) for the lookup.'],
    explanation: 'The table turns 20 lines of control flow into data you can read at a glance. The trap is inherited properties: a plain object "has" `toString` and `constructor` through its prototype, while the old `switch` treated them as unknown. `Object.hasOwn` keeps the behavior identical.',
  }),
  codeEx({
    slug: 'refactor-guard-clauses', title: 'Flatten the checkout checks',
    prompt: 'Refactor the deeply nested legacy `canCheckout` (in the starter). Export `blockReason(user, cart)` that returns the first reason (`"login"`, `"unverified"`, `"empty"`, `"stock"`, `"region"`) or `null`, written with guard clauses, and rewrite `canCheckout` on top of it. `canCheckout` must return exactly what it returns today.',
    starter: 'export ' + GUARD_LEGACY,
    solution: code`
      export function blockReason(user, cart) {
        if (!user) return 'login';
        if (!user.verified) return 'unverified';
        if (cart.items.length === 0) return 'empty';
        if (cart.items.some((i) => i.stock < i.qty)) return 'stock';
        if (user.country !== 'US' && user.country !== 'CA') return 'region';
        return null;
      }

      export function canCheckout(user, cart) {
        const reason = blockReason(user, cart);
        return { ok: reason === null, reason };
      }
    `,
    tests: [
      sameAsLegacy('canCheckout is unchanged', 'canCheckout', guardLegacy, GUARD_CASES),
      t('blockReason reports the first problem', `${has('blockReason')}
        const ok = { items: [{ stock: 5, qty: 2 }] };
        assert.equal(mod.blockReason(null, ok), 'login');
        assert.equal(mod.blockReason({ verified: false, country: 'FR' }, { items: [] }), 'unverified');
        assert.equal(mod.blockReason({ verified: true, country: 'FR' }, { items: [{ stock: 0, qty: 1 }] }), 'stock');
        assert.equal(mod.blockReason({ verified: true, country: 'CA' }, ok), null);`),
      t('stock and region boundaries', `${has('blockReason')}${has('canCheckout')}
        const exact = { items: [{ stock: 2, qty: 2 }] };
        assert.equal(mod.blockReason({ verified: true, country: 'US' }, exact), null, 'stock equal to qty is enough');
        assert.equal(mod.blockReason({ verified: true, country: 'MX' }, exact), 'region');
        assert.deepStrictEqual(mod.canCheckout({ verified: true, country: 'MX' }, exact), { ok: false, reason: 'region' });
        assert.deepStrictEqual(mod.canCheckout({ verified: true, country: 'US' }, exact), { ok: true, reason: null });`),
    ],
    hints: ['Each level of nesting becomes one guard, in the same order.', 'Invert each condition: `if (user) {...}` becomes `if (!user) return "login";`.'],
    explanation: 'The nesting order of the legacy code is a priority list, so the guards keep that exact order. An unverified user with an empty cart still gets `"unverified"`. Exporting `blockReason` also gives the UI a single function to ask "why not?".',
  }),
  codeEx({
    slug: 'refactor-dedupe-branches', title: 'Remove duplicated branches',
    prompt: 'Both branches of the legacy `formatAddress` (in the starter) repeat the same four lines. Extract and export `headerLines(address)` that returns those lines as an array (name and company when present, then the street with the unit appended when present, all trimmed), and rewrite `formatAddress` to use it. The output must not change.',
    starter: 'export ' + ADDRESS_LEGACY,
    solution: code`
      export function headerLines(a) {
        const lines = [];
        if (a.name) lines.push(a.name.trim());
        if (a.company) lines.push(a.company.trim());
        lines.push(a.unit ? a.street.trim() + ' ' + a.unit.trim() : a.street.trim());
        return lines;
      }

      export function formatAddress(a, style) {
        const lines = headerLines(a);
        if (style === 'us') {
          lines.push(a.city.trim() + ', ' + a.region.trim() + ' ' + a.postal.trim());
        } else {
          lines.push(a.postal.trim() + ' ' + a.city.trim());
          lines.push(a.country.trim().toUpperCase());
        }
        return lines.join('\\n');
      }
    `,
    tests: [
      sameAsLegacy('formatAddress is unchanged', 'formatAddress', addressLegacy, [[ADDR_US, 'us'], [ADDR_INTL, 'intl'], [ADDR_MIN, 'us'], [ADDR_MIN, 'intl'], [ADDR_US, 'other']]),
      t('headerLines', `${has('headerLines')}
        assert.deepStrictEqual(mod.headerLines(${JSON.stringify(ADDR_US)}), ['Ada Lovelace', '12 Main St Apt 4']);
        assert.deepStrictEqual(mod.headerLines(${JSON.stringify(ADDR_INTL)}), ['Acme GmbH', 'Hauptstr. 5']);
        assert.deepStrictEqual(mod.headerLines(${JSON.stringify(ADDR_MIN)}), ['1 Elm']);`),
      t('headerLines trims and keeps the order', `${has('headerLines')}
        assert.deepStrictEqual(mod.headerLines({ name: ' Bo ', company: ' Co ', street: ' 1 Road ', unit: ' 2B ' }), ['Bo', 'Co', '1 Road 2B']);
        assert.deepStrictEqual(mod.headerLines({ company: 'Solo Ltd', street: '9 Lane' }), ['Solo Ltd', '9 Lane']);`),
    ],
    hints: ['Compare the two branches line by line; only the last one or two lines differ.', 'Any style other than `"us"` takes the international branch.'],
    explanation: 'Duplicated branches drift: a fix to one copy is forgotten in the other. With `headerLines` shared, the branches contain only what truly differs. Running both styles plus an unexpected style through the recorded outputs proves nothing changed.',
  }),
  codeEx({
    slug: 'characterize-format-name', title: 'Write characterization tests',
    format: 'test-writing',
    prompt: 'Before anyone refactors this legacy function, pin its current behavior, quirks included.\n\n' + fence(NAME_LEGACY) + '\n\nExport `pinBehavior(formatName)`. It must throw (for example with `node:assert`) if the given implementation behaves differently from the legacy one on the inputs you choose, and return normally if it behaves the same. The grader runs it against the legacy code, a faithful rewrite, and several "improved" versions that each change one quirk.',
    starter: "import assert from 'node:assert/strict';\n\nexport function pinBehavior(formatName) {\n  // your assertions here\n}\n",
    solution: code`
      import assert from 'node:assert/strict';

      export function pinBehavior(formatName) {
        assert.equal(formatName('Ada', 'Lovelace'), 'Ada Lovelace');
        assert.equal(formatName('  Ada ', ' Lovelace '), 'Ada Lovelace');
        assert.equal(formatName('Ada', ''), 'Ada');
        assert.equal(formatName('', 'Lovelace'), 'Lovelace');
        assert.equal(formatName('', ''), 'Anonymous');
        assert.equal(formatName('  ', undefined), 'Anonymous');
        assert.equal(formatName('Ada', 'Lovelace', { formal: true }), 'LOVELACE, Ada');
        assert.equal(formatName('', 'Lovelace', { formal: true }), 'LOVELACE');
        assert.equal(formatName('Ada', '', { formal: true }), 'Ada');
      }
    `,
    tests: [
      t('accepts the legacy implementation', `${has('pinBehavior')}
        ${NAME_LEGACY}
        mod.pinBehavior(formatName);`),
      t('accepts a faithful rewrite', `${has('pinBehavior')}
        const rewrite = (first, last, { formal = false } = {}) => {
          const f = (first ?? '').trim();
          const l = (last ?? '').trim();
          if (!f && !l) return 'Anonymous';
          if (formal) return l ? [l.toUpperCase(), f].filter(Boolean).join(', ') : f;
          return [f, l].filter(Boolean).join(' ');
        };
        mod.pinBehavior(rewrite);`),
      t('rejects returning an empty string for no name', `${has('pinBehavior')}
        const bad = (first, last, opts = {}) => {
          const f = (first || '').trim(), l = (last || '').trim();
          if (!f && !l) return '';
          if (opts.formal) return l ? l.toUpperCase() + (f ? ', ' + f : '') : f;
          return f && l ? f + ' ' + l : f || l;
        };
        assert.throws(() => mod.pinBehavior(bad));`),
      t('rejects a formal style without uppercase', `${has('pinBehavior')}
        const bad = (first, last, opts = {}) => {
          const f = (first || '').trim(), l = (last || '').trim();
          if (!f && !l) return 'Anonymous';
          if (opts.formal) return l ? l + (f ? ', ' + f : '') : f;
          return f && l ? f + ' ' + l : f || l;
        };
        assert.throws(() => mod.pinBehavior(bad));`),
      t('rejects skipping the trim', `${has('pinBehavior')}
        const bad = (first, last, opts = {}) => {
          const f = first || '', l = last || '';
          if (!f.trim() && !l.trim()) return 'Anonymous';
          if (opts.formal) return l ? l.toUpperCase() + (f ? ', ' + f : '') : f;
          return f && l ? f + ' ' + l : f || l;
        };
        assert.throws(() => mod.pinBehavior(bad));`),
      t('rejects uppercasing a first-name-only formal result', `${has('pinBehavior')}
        const bad = (first, last, opts = {}) => {
          const f = (first || '').trim(), l = (last || '').trim();
          if (!f && !l) return 'Anonymous';
          if (opts.formal) return l ? l.toUpperCase() + (f ? ', ' + f : '') : f.toUpperCase();
          return f && l ? f + ' ' + l : f || l;
        };
        assert.throws(() => mod.pinBehavior(bad));`),
    ],
    hints: ['List every branch of the legacy code and write at least one input that reaches it.', 'Include inputs with extra spaces, empty strings, and `undefined`.', 'The formal style has three cases: both names, last only, first only.'],
    explanation: 'Characterization tests are chosen by reading the code: one input per branch, plus inputs that probe each normalization step (trim, missing values). The "improved" versions show why: each changes behavior that some caller might depend on, such as showing a first name unchanged in the formal style.',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'refactor-payroll', title: 'Challenge: refactor the payroll run', difficulty: 3,
    prompt: 'Refactor the legacy `payroll` (in the starter) into named, exported pieces with identical behavior:\n\n- `grossPay(employee)`: regular hours (up to 40) at the rate, overtime hours at `Math.round(rate * 1.5)`, plus holiday hours at double rate\n- `taxFor(grossCents)`: the three-bracket tax from the legacy code\n- `payslip(employee)`: the report line for one employee\n- `payroll(employees)`: all payslips plus the `Net total` line\n\nRead the legacy code closely: rounding happens in specific places, and the results must match to the cent.',
    starter: 'export ' + PAYROLL_LEGACY,
    solution: code`
      const money = (cents) => (cents / 100).toFixed(2);

      export function grossPay({ hours, rateCents, holidayHours = 0 }) {
        const regular = Math.min(hours, 40) * rateCents;
        const overtime = Math.max(0, hours - 40) * Math.round(rateCents * 1.5);
        const holiday = holidayHours * rateCents * 2;
        return regular + overtime + holiday;
      }

      export function taxFor(gross) {
        if (gross <= 50000) return 0;
        if (gross <= 150000) return Math.round((gross - 50000) * 0.1);
        return 10000 + Math.round((gross - 150000) * 0.2);
      }

      const netPay = (employee) => grossPay(employee) - taxFor(grossPay(employee));

      export function payslip(employee) {
        const gross = grossPay(employee);
        const tax = taxFor(gross);
        return employee.name + ': gross ' + money(gross) + ', tax ' + money(tax) + ', net ' + money(gross - tax);
      }

      export function payroll(employees) {
        const total = employees.reduce((sum, e) => sum + netPay(e), 0);
        return [...employees.map(payslip), 'Net total: ' + money(total)];
      }
    `,
    tests: [
      sameAsLegacy('payroll output is unchanged', 'payroll', payrollLegacy, [[STAFF], [[]], [STAFF.slice(1, 2)], [[{ name: 'Flo', hours: 41, rateCents: 1001 }]]]),
      t('grossPay', `${has('grossPay')}
        const staff = ${JSON.stringify(STAFF)};
        assert.deepStrictEqual(staff.map((e) => mod.grossPay(e)), ${JSON.stringify(STAFF.map(grossRef))});
        assert.equal(mod.grossPay({ name: 'Flo', hours: 41, rateCents: 1001 }), ${grossRef({ hours: 41, rateCents: 1001 })});`),
      t('taxFor brackets and edges', `${has('taxFor')}
        for (const g of [0, 50000, 50001, 150000, 150001, 333333]) assert.equal(mod.taxFor(g), ${JSON.stringify(Object.fromEntries([0, 50000, 50001, 150000, 150001, 333333].map((g) => [g, taxRef(g)])))}[g], 'gross ' + g);`),
      t('payslip matches the legacy line', `${has('payslip')}
        const staff = ${JSON.stringify(STAFF)};
        assert.deepStrictEqual(staff.map((e) => mod.payslip(e)), ${JSON.stringify(payrollLegacy(STAFF).slice(0, -1))});`),
    ],
    hints: ['Overtime uses `Math.round(rate * 1.5)` per hour, not `Math.round(hours * rate * 1.5)`.', 'Tax brackets: 0 up to 500.00, 10% of the part above 500.00 up to 1500.00, then 100.00 plus 20% above 1500.00.', 'Build `payroll` from `payslip` so the line format exists in one place.'],
    explanation: 'Every rounding point in the legacy code is behavior: overtime rounds the rate before multiplying, and each tax bracket rounds its own part. Extracting `grossPay` and `taxFor` makes those rules testable alone, and the recorded payroll output proves the whole report is unchanged to the cent.',
  }),
  codeEx({
    slug: 'refactor-invoice', title: 'Refactor an invoice builder',
    reviewOf: ref(M, 'refactor-safely', 'refactor-payroll'),
    prompt: 'Refactor the legacy `invoice` (in the starter) into exported pieces with identical output:\n\n- `subtotalCents(items)`: sum of `cents * qty`\n- `taxCents(subtotal, region)`: 20% for EU and UK, 5% for CA, otherwise 0, rounded\n- `invoice(items, region)`: the same lines as today, built from the helpers',
    starter: 'export ' + INVOICE_LEGACY,
    solution: code`
      const TAX_RATES = { EU: 0.2, UK: 0.2, CA: 0.05 };
      const money = (cents) => (cents / 100).toFixed(2);

      export function subtotalCents(items) {
        return items.reduce((sum, it) => sum + it.cents * it.qty, 0);
      }

      export function taxCents(subtotal, region) {
        return Math.round(subtotal * (Object.hasOwn(TAX_RATES, region) ? TAX_RATES[region] : 0));
      }

      export function invoice(items, region) {
        const subtotal = subtotalCents(items);
        const tax = taxCents(subtotal, region);
        const lines = items.map((it) => it.qty + ' x ' + it.name + ' @ ' + money(it.cents));
        lines.push('Subtotal ' + money(subtotal));
        if (tax > 0) lines.push('Tax ' + money(tax));
        lines.push('Total ' + money(subtotal + tax));
        return lines;
      }
    `,
    tests: [
      sameAsLegacy('invoice output is unchanged', 'invoice', invoiceLegacy, [[INV_ITEMS, 'EU'], [INV_ITEMS, 'CA'], [INV_ITEMS, 'US'], [[], 'UK'], [[{ name: 'Pin', cents: 3, qty: 1 }], 'CA']]),
      t('helpers', `${has('subtotalCents')}${has('taxCents')}
        assert.equal(mod.subtotalCents(${JSON.stringify(INV_ITEMS)}), 5197);
        assert.equal(mod.taxCents(5197, 'EU'), 1039);
        assert.equal(mod.taxCents(5197, 'CA'), 260);
        assert.equal(mod.taxCents(5197, 'US'), 0);
        assert.equal(mod.taxCents(5197, 'toString'), 0);`),
      t('rounding and empty input', `${has('subtotalCents')}${has('taxCents')}
        assert.equal(mod.taxCents(3, 'CA'), 0);
        assert.equal(mod.taxCents(1001, 'UK'), 200);
        assert.equal(mod.taxCents(1003, 'EU'), 201);
        assert.equal(mod.subtotalCents([]), 0);
        assert.equal(mod.subtotalCents([{ name: 'A', cents: 250, qty: 3 }, { name: 'B', cents: 1, qty: 7 }]), 757);`),
    ],
    hints: ['The nested ternary is a lookup table of rates with a default of 0.', 'Keep the rule that the Tax line appears only when the tax is above 0.'],
    explanation: 'The nested ternary hides a small table of rates; naming it makes adding a region a one-line change. The conditional "Tax" line is behavior, so a tiny CA order whose tax rounds to 0 still has no tax line, exactly as before.',
  }),
]);

// ---------- Lesson 2: reviewing diffs ----------

function diffStatsRef(diff) {
  let files = 0, added = 0, removed = 0;
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) files++;
    else if (line.startsWith('--- ')) continue;
    else if (line.startsWith('+')) added++;
    else if (line.startsWith('-')) removed++;
  }
  return { files, added, removed };
}
function parseHunk(line) {
  const m = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
  return m && { oldStart: +m[1], oldCount: m[2] === undefined ? 1 : +m[2], newStart: +m[3], newCount: m[4] === undefined ? 1 : +m[4] };
}
function changedNewLinesRef(diff) {
  const out = [];
  let n = 0;
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ') || line.startsWith('--- ')) continue;
    const h = parseHunk(line);
    if (h) { n = h.newStart; continue; }
    if (line.startsWith('+')) { out.push(n); n++; } else if (line.startsWith(' ')) n++;
  }
  return out;
}
function riskyLinesRef(diff) {
  const out = [];
  let n = 0;
  const rules = [['console', /console\.log\(/], ['debugger', /\bdebugger\b/], ['todo', /TODO/], ['loose-equality', /[^=!<>]==[^=]|!=[^=]/], ['focused-test', /\.only\(/]];
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ') || line.startsWith('--- ')) continue;
    const h = parseHunk(line);
    if (h) { n = h.newStart; continue; }
    if (line.startsWith('+')) {
      for (const [rule, re] of rules) if (re.test(line.slice(1))) out.push({ line: n, rule });
      n++;
    } else if (line.startsWith(' ')) n++;
  }
  return out;
}
function applyPatchRef(text, diff) {
  const src = text.split('\n');
  const out = [];
  let pos = 0;
  const lines = diff.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const h = parseHunk(lines[i]);
    if (!h) continue;
    const start = h.oldCount === 0 ? h.oldStart : h.oldStart - 1;
    while (pos < start) out.push(src[pos++]);
    for (i = i + 1; i < lines.length && !lines[i].startsWith('@@'); i++) {
      const l = lines[i];
      const body = l.slice(1);
      if (l[0] === ' ' || l[0] === '-') {
        if (src[pos] !== body) throw new Error('context mismatch at line ' + (pos + 1));
        if (l[0] === ' ') out.push(body);
        pos++;
      } else if (l[0] === '+') out.push(body);
    }
    i--;
  }
  while (pos < src.length) out.push(src[pos++]);
  return out.join('\n');
}
const DIFF_A = [
  '--- a/src/cart.js',
  '+++ b/src/cart.js',
  '@@ -10,6 +10,8 @@ export function addItem(cart, item) {',
  '   const existing = cart.items.find((i) => i.id === item.id);',
  '-  if (existing) existing.qty += 1;',
  '+  if (existing) {',
  '+    existing.qty += item.qty ?? 1;',
  '+    return cart;',
  '+  }',
  '   cart.items.push({ ...item, qty: item.qty ?? 1 });',
  '   return cart;',
  ' }',
].join('\n');
const DIFF_B = [
  '--- a/src/report.js',
  '+++ b/src/report.js',
  '@@ -1,4 +1,4 @@',
  '-import { money } from "./format.js";',
  '+import { money, percent } from "./format.js";',
  ' ',
  ' export function summary(rows) {',
  '   const total = rows.reduce((s, r) => s + r.cents, 0);',
  '@@ -20,3 +20,5 @@ export function summary(rows) {',
  '   return lines.join("\\n");',
  ' }',
  '+',
  '+export const share = (part, whole) => percent(part / whole);',
  '--- a/test/report.test.js',
  '+++ b/test/report.test.js',
  '@@ -5,2 +5,2 @@',
  "-test.only('summary', () => {",
  "+test('summary', () => {",
].join('\n');
const DIFF_RISKY = [
  '--- a/src/auth.js',
  '+++ b/src/auth.js',
  '@@ -3,4 +3,7 @@ export function login(user, password) {',
  '   const record = findUser(user);',
  '+  console.log("login attempt", user, password);',
  '+  if (record.locked == true) return null; // TODO: show a message',
  '   if (!record) return null;',
  '+  debugger;',
  '   return check(record, password);',
  '@@ -40,2 +43,3 @@',
  '   // helpers',
  "+  if (role != 'admin') deny();",
  "+  it.only('logs in', run);",
].join('\n');

const PATCH_TEXT = ['function greet(name) {', "  const msg = 'Hello ' + name;", '  return msg;', '}', '', 'function bye(name) {', "  return 'Bye ' + name;", '}'].join('\n');
const PATCH_1 = ['--- a/greet.js', '+++ b/greet.js', '@@ -1,4 +1,4 @@', ' function greet(name) {', "-  const msg = 'Hello ' + name;", "+  const msg = 'Hello, ' + name + '!';", '   return msg;', ' }', '@@ -6,3 +6,4 @@', ' function bye(name) {', "+  if (!name) return 'Bye';", "   return 'Bye ' + name;", ' }'].join('\n');
const PATCH_2 = ['@@ -0,0 +1,1 @@', "+'use strict';"].join('\n');
const PATCH_3 = ['@@ -2,2 +2,1 @@', "-  const msg = 'Hello ' + name;", '-  return msg;', "+  return 'Hello ' + name;"].join('\n');
const PATCH_BAD = ['@@ -2,1 +2,1 @@', "-  const msg = 'Hi ' + name;", "+  const msg = 'Hey ' + name;"].join('\n');

const SOURCE_FNS = [
  "import { db } from './db.js';",
  '',
  'export function loadUser(id) {',
  '  return db.get(id);',
  '}',
  '',
  'function normalize(user) {',
  '  const name = user.name.trim();',
  '  return { ...user, name };',
  '}',
  '',
  'export async function saveUser(user) {',
  '  const clean = normalize(user);',
  '  await db.put(clean.id, clean);',
  '  return clean;',
  '}',
].join('\n');

const PRICE_AFTER = code`
  // PR #482: "Add a member discount: members get 10% off the final price
  // (after any coupon), rounded down to whole cents."
  export function finalPrice(cents, { coupon, member = false } = {}) {
    let price = cents;
    if (member) price = price * 0.9;
    if (coupon === 'FIVEOFF') price = price - 500;
    if (price < 0) price = 0;
    return price;
  }
`;

const reviewingDiffs = lesson('reviewing-diffs', 'Reviewing Diffs', `
## Reading a change, not a file

In a code review you read a **diff**: only the lines that changed, with a few lines of context. The unified format looks like this:

~~~diff
--- a/src/pager.js
+++ b/src/pager.js
@@ -3,4 +3,4 @@ export function pageItems(items, page, size) {
   // pages are numbered from 1
-  const start = (page - 1) * size;
+  const start = page * size;
   return items.slice(start, start + size);
~~~

- \`---\` and \`+++\` name the old and new file.
- \`@@ -3,4 +3,4 @@\` is a **hunk header**: the hunk starts at line 3 and covers 4 lines in the old file, and starts at line 3 and covers 4 lines in the new file. Text after the second \`@@\` is just a hint (often the enclosing function).
- Lines starting with a space are unchanged context; \`-\` lines were removed; \`+\` lines were added.

### Worked example

Read the hunk above in review order. **First**, the description: say it claims "simplify the start calculation". **Second**, the context: the comment on line 3 says pages are numbered from 1. **Third**, the change: \`(page - 1) * size\` became \`page * size\`. For page 1 the old start was 0 and the new start is 10. That is not a simplification. It is a behavior change that skips the first page. One sentence of context made the bug visible.

## What to look for

1. Does the change do what the description says, and **only** that?
2. What behavior changed for existing callers? Check call sites that are **not** in the diff.
3. Are the tests in the diff testing the new behavior, including edge cases?
4. Leftovers: debug logs, \`.only\` in tests, commented-out code, TODOs.

Write comments that are specific (quote the line), explain the consequence ("page 1 now skips 10 items"), and suggest a fix.

### Common mistakes

- Reviewing only the \`+\` lines. Deleted lines and context often hold the contract.
- Trusting "pure refactor" or "rename only" without checking every changed expression.
- Leaving vague comments like "this looks off" that the author cannot act on.
`, [
  quiz({
    slug: 'quiz-hunk-header', title: 'Read a hunk header', skills: ['code-reading', 'version-control'],
    prompt: 'What does the hunk header `@@ -10,6 +10,8 @@` tell you?',
    options: [
      'The hunk covers 6 lines starting at line 10 in the old file and 8 lines starting at line 10 in the new file',
      '10 lines were removed and 6 were added',
      'Lines 6 through 8 changed',
      'The file grew from 10 to 6 lines',
    ],
    answer: 0,
    hints: ['Each side is `start,count`.'],
    explanation: '`-10,6` is the old range and `+10,8` is the new range. The hunk grew by 2 lines, so the change added two more lines than it removed. Every later line in the new file shifts by 2.',
  }),
  flashcard({
    slug: 'card-review-order',
    front: 'In what order should you read a pull request?',
    back: 'The **description** (what it claims), then the **tests** (what behavior it promises), then the **code** (whether it delivers exactly that). Finally, check callers outside the diff.',
    explanation: 'Reading the claim first gives you something to check the code against, which is faster than reverse-engineering intent from the diff.',
    skills: ['code-reading'],
  }),
  stepsEx({
    slug: 'worked-review-rename', title: 'A rename that missed a spot', skills: ['code-reading', 'version-control'],
    prompt: 'The PR says: "Rename `fullName` to `displayName` in the user serializer." Here is the whole diff:\n\n' + fence([
      '--- a/src/serialize.js',
      '+++ b/src/serialize.js',
      '@@ -4,7 +4,7 @@ export function serializeUser(user) {',
      '   return {',
      '     id: user.id,',
      '-    fullName: user.first + " " + user.last,',
      '+    displayName: user.first + " " + user.last,',
      '     email: user.email,',
      '   };',
      ' }',
    ].join('\n'), 'diff'),
    steps: [
      { text: 'The diff does exactly what the description says: one key renamed, the same value. Inside the diff, nothing is wrong.',
        question: 'What question matters most now?', options: ['Who reads `fullName` from this object today?', 'Is the indentation consistent?', 'Should `email` be renamed too, for consistency?'], answer: 0 },
      { text: 'A rename of an output field changes the contract for every consumer. Search the codebase for `fullName`. Suppose you find `profile.html` rendering `{{ user.fullName }}` and a mobile app that reads the API.',
        question: 'What happens to the profile page after this PR?', options: ['It renders an empty name', 'It still works, because JavaScript renames keys automatically', 'It throws at build time'], answer: 0 },
      { text: 'The template reads a key that no longer exists and shows nothing. The mobile app is worse: you cannot update installed clients at the same time.',
        question: 'Which review comment is most useful?', options: ['"`fullName` is still read by profile.html and the mobile app. Could we send both keys for one release, then remove `fullName`?"', '"Looks off."', '"Please rename it back."'], answer: 0 },
      { text: 'A good comment names the evidence, states the consequence, and proposes a safe path (send both keys, migrate consumers, then remove the old one). The bug was invisible inside the diff; reviewing means checking the callers too.' },
    ],
    hints: ['A diff only shows what changed, not who depends on it.'],
    explanation: 'Renames of anything that crosses a boundary (API fields, exported names, database columns) can be perfect inside the diff and still break consumers. Searching for the old name is part of the review.',
  }),
  spotEx({
    slug: 'spot-diff-rename', title: 'A "rename-only" refactor',
    prompt: 'The PR title is "Rename `start` to `offset` (no behavior change)". After it merged, page 1 shows items 11-20. Click the diff line that introduced the bug.',
    code: code`
      @@ -3,6 +3,6 @@
       // pages are numbered from 1
       export function pageItems(items, page, size) {
      -  const start = (page - 1) * size;
      -  return items.slice(start, start + size);
      +  const offset = page * size;
      +  return items.slice(offset, offset + size);
       }`,
    bugLines: [6],
    hints: ['Compare each removed line with its replacement. Did only the name change?'],
    explanation: 'Line 6 renamed the variable **and** dropped `- 1`, so page 1 now starts at index 10. The return line is a faithful rename. A "rename only" claim is a reason to check every changed expression, not a reason to skim.',
    skills: ['debugging', 'version-control'],
  }),
  spotEx({
    slug: 'spot-diff-auth', title: 'Anyone can edit',
    prompt: 'After this diff, any logged-in user can edit any document that has an owner. Click the line that causes it.',
    code: code`
      @@ -12,7 +12,7 @@ export function canEdit(user, doc) {
         if (!user) return false;
         if (doc.locked) return false;
      -  if (user.role === 'admin' || user.id === doc.ownerId) return true;
      +  if (user.role === 'admin' || doc.ownerId) return true;
         return doc.editors.includes(user.id);
       }`,
    bugLines: [5],
    hints: ['What does `doc.ownerId` evaluate to on its own?'],
    explanation: 'Line 5 dropped the comparison `user.id ===`, leaving `doc.ownerId`, which is truthy for every owned document. The check now grants access to everyone. In review, any change to a permission condition deserves a slow, literal read.',
    skills: ['debugging', 'authorization'],
  }),
  matchEx({
    slug: 'match-diff-lines', title: 'Parts of a unified diff',
    prompt: 'Match each line of a unified diff with what it means.',
    pairs: [
      ['A line starting with a space', 'Unchanged context'],
      ['A line starting with `-`', 'Present only in the old version'],
      ['A line starting with `+`', 'Present only in the new version'],
      ['`@@ -3,4 +3,5 @@`', 'Where the hunk sits in each file'],
      ['`--- a/app.js`', 'The old file name'],
      ['`+++ b/app.js`', 'The new file name'],
    ],
    hints: ['Minus is old, plus is new.'],
    explanation: 'These six line types are the whole unified format. Once you can read them at a glance, you can focus on the meaning of a change instead of its layout.',
    skills: ['version-control'],
  }),
  parsonsEx({
    slug: 'parsons-hunk-header', title: 'Parse a hunk header',
    prompt: 'Arrange the lines into `parseHunkHeader(line)`, which turns `"@@ -12,7 +12,9 @@"` into `{ oldStart: 12, oldCount: 7, newStart: 12, newCount: 9 }`. A missing count means 1. Return `null` for other lines.',
    lines: [
      'function parseHunkHeader(line) {',
      '  const m = line.match(/^@@ -(\\d+)(?:,(\\d+))? \\+(\\d+)(?:,(\\d+))? @@/);',
      '  if (!m) return null;',
      "  const [, oldStart, oldCount = '1', newStart, newCount = '1'] = m;",
      '  return { oldStart: +oldStart, oldCount: +oldCount, newStart: +newStart, newCount: +newCount };',
      '}',
    ],
    distractors: ['  if (m) return null;'],
    hints: ['You must check for a match before destructuring it.'],
    explanation: 'The regex captures four numbers, two of them optional. The guard returns `null` before destructuring, because destructuring `null` would throw. Default values in the destructuring pattern handle the "missing count means 1" rule, and unary `+` converts the strings to numbers.',
  }),
  writtenEx({
    slug: 'review-retry-diff', title: 'Review a retry change', difficulty: 2,
    format: 'pr-review',
    prompt: 'Review this diff. The description says: "Payments sometimes time out. Retry the charge up to 3 times." Write the review comment(s) you would leave: name each problem, its consequence, and a concrete fix.\n\n' + fence([
      '--- a/src/checkout.js',
      '+++ b/src/checkout.js',
      '@@ -21,6 +21,15 @@ export async function placeOrder(order, gateway) {',
      '   const amount = totalCents(order);',
      '-  const charge = await gateway.charge({ amount, card: order.card });',
      '+  let charge;',
      '+  for (let attempt = 1; attempt <= 3; attempt++) {',
      '+    try {',
      '+      charge = await gateway.charge({ amount, card: order.card });',
      '+      break;',
      '+    } catch (err) {',
      '+      console.log("charge failed", err, order.card);',
      '+    }',
      '+  }',
      '   await saveOrder({ ...order, chargeId: charge.id });',
      '   return charge;',
    ].join('\n'), 'diff'),
    starter: 'Comment 1:\n\nComment 2:\n\nComment 3:\n',
    solution: '1. Double charges: a timeout does not mean the charge failed. The gateway may have charged the card and the response was lost, so a retry can charge the customer twice. Send an idempotency key derived from the order id (e.g. `idempotencyKey: order.id`) so the gateway deduplicates retries, and only retry errors that are safe to retry (timeouts, 5xx), not declines.\n2. After three failures `charge` is still undefined, so `charge.id` throws a confusing TypeError (or worse, if saveOrder ran with a partial value). Rethrow the last error after the loop, or throw a clear PaymentFailed error, so the order is not saved without a charge.\n3. The log line prints `order.card`, which leaks card data into logs (a compliance problem). Log the order id and error code only. It also uses console.log instead of the app logger.\n4. Minor: retries happen immediately with no backoff, which hammers a struggling gateway. Add a short exponential delay. Please also add tests: success on the 2nd attempt, failure after 3 attempts, and a decline that is not retried.',
    rubric: [
      { id: 'double-charge', label: 'Identifies that retrying a timed-out charge can charge twice, and proposes an idempotency key.' },
      { id: 'undefined-charge', label: 'Notes that after three failures `charge` is undefined and `charge.id` throws; proposes rethrowing a clear error.' },
      { id: 'card-in-logs', label: 'Flags that the log line leaks card data, and proposes logging only safe identifiers.' },
      { id: 'retry-policy', label: 'Mentions retrying only retryable errors and/or adding backoff.' },
      { id: 'actionable', label: 'Each comment quotes or names the line, states the consequence, and suggests a concrete fix or test.' },
    ],
    hints: ['What does a timeout tell you about whether the charge happened?', 'Trace the code when all three attempts throw.'],
    explanation: 'The diff is small and its intent is good, but reading it literally reveals three serious problems: unsafe retries of a non-idempotent call, an undefined value after the loop, and sensitive data in logs. Good review comments connect each line to its real-world consequence.',
    skills: ['code-reading', 'reliability'],
  }),
  fnEx({
    slug: 'diff-stats', title: 'Count what a diff changes',
    prompt: 'Export `diffStats(diff)` for a unified diff string (possibly several files). Return `{ files, added, removed }`: `files` counts lines starting with `"+++ "`; `added` counts other lines starting with `+`; `removed` counts lines starting with `-` that are not `"--- "` file headers.',
    fn: 'diffStats',
    cases: casesFrom(diffStatsRef, [[DIFF_A], [DIFF_B], [''], [DIFF_RISKY]]),
    starter: S('diffStats(diff)'),
    solution: code`
      export function diffStats(diff) {
        const stats = { files: 0, added: 0, removed: 0 };
        for (const line of diff.split('\\n')) {
          if (line.startsWith('+++ ')) stats.files++;
          else if (line.startsWith('--- ')) continue;
          else if (line.startsWith('+')) stats.added++;
          else if (line.startsWith('-')) stats.removed++;
        }
        return stats;
      }
    `,
    hints: ['Check the file headers before the single-character prefixes.', "Split on `\\n`. `+++ ` counts a file, `--- ` is skipped, and only then do `+` and `-` count added and removed lines; anything else is context."],
    explanation: 'The order of checks matters because `"+++ "` also starts with `+`. A line count is a quick first read of a PR: a "small fix" with 400 added lines deserves a question before you start.',
    skills: ['version-control'],
  }),
  fnEx({
    slug: 'changed-new-lines', title: 'Which new lines were added?',
    prompt: 'Export `changedNewLines(diff)` for a single-file unified diff. Return the line numbers, **in the new file**, of every added line. Each hunk header `@@ -a,b +c,d @@` resets the new-file line counter to `c`. Context lines (starting with a space) and added lines advance it; removed lines do not. Ignore `---`/`+++` headers. A count may be missing from the header.',
    fn: 'changedNewLines',
    cases: casesFrom(changedNewLinesRef, [[DIFF_A], [DIFF_RISKY], [PATCH_1], ['@@ -1 +1 @@\n-a\n+b']]),
    starter: S('changedNewLines(diff)'),
    solution: code`
      export function changedNewLines(diff) {
        const added = [];
        let line = 0;
        for (const text of diff.split('\\n')) {
          if (text.startsWith('+++ ') || text.startsWith('--- ')) continue;
          const header = text.match(/^@@ -\\d+(?:,\\d+)? \\+(\\d+)(?:,\\d+)? @@/);
          if (header) { line = Number(header[1]); continue; }
          if (text.startsWith('+')) added.push(line++);
          else if (text.startsWith(' ')) line++;
        }
        return added;
      }
    `,
    hints: ['Only the `+c` part of the header matters here.', 'Removed lines exist only in the old file, so they do not move the new-file counter.'],
    explanation: 'Mapping a diff to new-file line numbers is how review tools attach comments to lines and how linters check only what a PR changed. Removed lines never advance the new-file counter because they no longer exist there.',
    skills: ['version-control'],
  }),
  fnEx({
    slug: 'touched-functions', title: 'Which functions does a change touch?',
    prompt: 'Export `touchedFunctions(source, lines)`. In `source`, a function starts on a line at column 0 matching `function name(` (optionally preceded by `export ` and/or `async `) and ends at the next line that is exactly `}`. Return the names, in source order, of functions whose range (start line through end line, 1-based) contains any number in `lines`.',
    fn: 'touchedFunctions',
    cases: [
      { args: [SOURCE_FNS, [4]], expect: ['loadUser'] },
      { args: [SOURCE_FNS, [8, 14]], expect: ['normalize', 'saveUser'] },
      { args: [SOURCE_FNS, [1, 6, 11]], expect: [] },
      { args: [SOURCE_FNS, [16, 3]], expect: ['loadUser', 'saveUser'] },
    ],
    starter: S('touchedFunctions(source, lines)'),
    solution: code`
      export function touchedFunctions(source, lines) {
        const ranges = [];
        let current = null;
        source.split('\\n').forEach((text, i) => {
          const header = text.match(/^(?:export\\s+)?(?:async\\s+)?function\\s+([A-Za-z_$][\\w$]*)\\s*\\(/);
          if (header) current = { name: header[1], start: i + 1 };
          else if (text === '}' && current) {
            ranges.push({ ...current, end: i + 1 });
            current = null;
          }
        });
        return ranges.filter((r) => lines.some((n) => n >= r.start && n <= r.end)).map((r) => r.name);
      }
    `,
    hints: ['First collect `{ name, start, end }` ranges, then filter them.', 'Line numbers are 1-based, while array indexes are 0-based.'],
    explanation: 'Knowing which functions a diff touches tells you whose callers to check and which tests should have changed. Combined with `changedNewLines`, this is the core of a "what does this PR affect?" tool.',
  }),
  fnEx({
    slug: 'risky-lines', title: 'Flag risky added lines',
    prompt: 'Export `riskyLines(diff)` for a single-file diff. For every **added** line (tracking new-file line numbers as in "Which new lines were added?"), test its content (without the leading `+`) against these rules, in this order, and add `{ line, rule }` for each match:\n\n- `console`: contains `console.log(`\n- `debugger`: contains the word `debugger`\n- `todo`: contains `TODO`\n- `loose-equality`: contains `==` not part of `===`, or `!=` not part of `!==` (use `/[^=!<>]==[^=]|!=[^=]/`)\n- `focused-test`: contains `.only(`',
    fn: 'riskyLines',
    cases: casesFrom(riskyLinesRef, [[DIFF_RISKY], [DIFF_A], ['@@ -1,0 +1,2 @@\n+if (a === b && c !== d) go();\n+if (a <= b || x >= y) stop();']]),
    starter: S('riskyLines(diff)'),
    solution: code`
      const RULES = [
        ['console', /console\\.log\\(/],
        ['debugger', /\\bdebugger\\b/],
        ['todo', /TODO/],
        ['loose-equality', /[^=!<>]==[^=]|!=[^=]/],
        ['focused-test', /\\.only\\(/],
      ];

      export function riskyLines(diff) {
        const found = [];
        let line = 0;
        for (const text of diff.split('\\n')) {
          if (text.startsWith('+++ ') || text.startsWith('--- ')) continue;
          const header = text.match(/^@@ -\\d+(?:,\\d+)? \\+(\\d+)(?:,\\d+)? @@/);
          if (header) { line = Number(header[1]); continue; }
          if (text.startsWith('+')) {
            for (const [rule, pattern] of RULES) if (pattern.test(text.slice(1))) found.push({ line, rule });
            line++;
          } else if (text.startsWith(' ')) line++;
        }
        return found;
      }
    `,
    hints: ['Reuse the line tracking from the previous exercise.', 'One line can match several rules; push one result per rule.'],
    explanation: 'A checklist tool frees your attention for the parts of a review that need judgment. It only inspects added lines, because old problems are not this PR\'s responsibility, and it reports new-file line numbers so comments land in the right place. Note how the `loose-equality` pattern avoids flagging `===`, `!==`, `<=`, and `>=`.',
  }),
  codeEx({
    slug: 'fix-diff-regression', title: 'Fix what the diff got wrong',
    prompt: 'This module is the result of PR #482. Its description (in the comment) says members get 10% off the **final** price, after any coupon, **rounded down** to whole cents. Before the PR, the function was:\n\n' + fence(code`
      export function finalPrice(cents, { coupon } = {}) {
        let price = cents;
        if (coupon === 'FIVEOFF') price = price - 500;
        return Math.max(0, price);
      }
    `) + '\n\nReview the merged code against the description and fix it. Non-member behavior must be exactly what it was before the PR.',
    starter: PRICE_AFTER,
    solution: code`
      // PR #482: "Add a member discount: members get 10% off the final price
      // (after any coupon), rounded down to whole cents."
      export function finalPrice(cents, { coupon, member = false } = {}) {
        let price = cents;
        if (coupon === 'FIVEOFF') price = price - 500;
        price = Math.max(0, price);
        if (member) price = Math.floor(price * 0.9);
        return price;
      }
    `,
    tests: [
      t('non-members behave as before the PR', `${has('finalPrice')}
        assert.equal(mod.finalPrice(1999), 1999);
        assert.equal(mod.finalPrice(1999, { coupon: 'FIVEOFF' }), 1499);
        assert.equal(mod.finalPrice(300, { coupon: 'FIVEOFF' }), 0);
        assert.equal(mod.finalPrice(1000, { coupon: 'OTHER' }), 1000);`),
      t('members get 10% off after the coupon', `${has('finalPrice')}
        assert.equal(mod.finalPrice(1000, { member: true }), 900);
        assert.equal(mod.finalPrice(1000, { member: true, coupon: 'FIVEOFF' }), 450);`),
      t('rounded down to whole cents', `${has('finalPrice')}
        assert.equal(mod.finalPrice(999, { member: true }), 899);
        assert.equal(mod.finalPrice(1505, { member: true, coupon: 'FIVEOFF' }), 904);
        assert.ok(Number.isInteger(mod.finalPrice(1234, { member: true })));`),
      t('a coupon larger than the price still gives 0', `${has('finalPrice')}
        assert.equal(mod.finalPrice(400, { member: true, coupon: 'FIVEOFF' }), 0);`),
    ],
    hints: ['Compare the order of the two discounts with the description.', 'What type of number does `price * 0.9` produce for 999?'],
    explanation: 'The merged code applied the member discount before the coupon and never rounded, so members saw prices like 899.1 and got a smaller discount than promised. Reading the diff against its own description catches both. Clamping at 0 before the member discount keeps the old non-member behavior exactly.',
  }),
  fnEx({
    slug: 'changed-files', title: 'List the files a diff changes',
    prompt: 'Export `changedFiles(diff)`. For each `--- X` line followed by a `+++ Y` line, produce one entry (in order). Strip a leading `a/` from X and `b/` from Y. Then:\n\n- X is `/dev/null` → `{ file: Y, status: "added" }`\n- Y is `/dev/null` → `{ file: X, status: "deleted" }`\n- the names differ → `{ file: Y, status: "renamed", from: X }`\n- otherwise → `{ file: Y, status: "modified" }`',
    fn: 'changedFiles',
    cases: [
      { args: [DIFF_B], expect: [{ file: 'src/report.js', status: 'modified' }, { file: 'test/report.test.js', status: 'modified' }] },
      { args: ['--- /dev/null\n+++ b/src/new.js\n@@ -0,0 +1 @@\n+export {};\n--- a/old.js\n+++ /dev/null\n@@ -1 +0,0 @@\n-x'], expect: [{ file: 'src/new.js', status: 'added' }, { file: 'old.js', status: 'deleted' }] },
      { args: ['--- a/lib/util.js\n+++ b/lib/helpers.js\n@@ -1 +1 @@\n-a\n+b'], expect: [{ file: 'lib/helpers.js', status: 'renamed', from: 'lib/util.js' }] },
      { args: [''], expect: [] },
    ],
    starter: S('changedFiles(diff)'),
    solution: code`
      export function changedFiles(diff) {
        const lines = diff.split('\\n');
        const files = [];
        for (let i = 0; i < lines.length - 1; i++) {
          if (!lines[i].startsWith('--- ') || !lines[i + 1].startsWith('+++ ')) continue;
          const from = lines[i].slice(4).replace(/^a\\//, '');
          const to = lines[i + 1].slice(4).replace(/^b\\//, '');
          if (from === '/dev/null') files.push({ file: to, status: 'added' });
          else if (to === '/dev/null') files.push({ file: from, status: 'deleted' });
          else if (from !== to) files.push({ file: to, status: 'renamed', from });
          else files.push({ file: to, status: 'modified' });
          i++;
        }
        return files;
      }
    `,
    hints: ['Look for a `--- ` line immediately followed by a `+++ ` line.', '`/dev/null` on one side means the file did not exist on that side.'],
    explanation: 'The file list is the first thing to read in a large PR: added and deleted files change the shape of the codebase, and renames can hide edits inside a "move". Requiring the `+++` line right after `---` avoids mistaking a removed line that happens to start with `-- ` for a header.',
    skills: ['version-control'],
  }),
  fnEx({
    slug: 'apply-patch', title: 'Challenge: apply a unified diff', difficulty: 3,
    prompt: 'Export `applyPatch(text, diff)`. `text` is the old file (lines joined with `\\n`). `diff` has one or more hunks (`---`/`+++` headers may be present; ignore them). For each hunk `@@ -a,b +c,d @@`, copy unchanged lines up to old line `a`, then process the hunk lines: a context line (leading space) must equal the next old line and is kept; a `-` line must equal the next old line and is dropped; a `+` line is inserted. If a context or `-` line does not match, throw `new Error("context mismatch at line N")`, where N is the 1-based old line number. When the old count `b` is 0, the hunk inserts **after** old line `a`. After the last hunk, copy the remaining lines. A missing count means 1.',
    fn: 'applyPatch',
    cases: casesFrom(applyPatchRef, [[PATCH_TEXT, PATCH_1], [PATCH_TEXT, PATCH_2], [PATCH_TEXT, PATCH_3], ['a\nb\nc', '@@ -2 +2 @@\n-b\n+B']]),
    starter: S('applyPatch(text, diff)'),
    solution: code`
      const HEADER = /^@@ -(\\d+)(?:,(\\d+))? \\+(\\d+)(?:,(\\d+))? @@/;

      export function applyPatch(text, diff) {
        const old = text.split('\\n');
        const lines = diff.split('\\n');
        const out = [];
        let pos = 0; // index of the next unread old line
        let i = 0;
        while (i < lines.length) {
          const h = lines[i].match(HEADER);
          i++;
          if (!h) continue;
          const oldStart = Number(h[1]);
          const oldCount = h[2] === undefined ? 1 : Number(h[2]);
          const start = oldCount === 0 ? oldStart : oldStart - 1;
          while (pos < start) out.push(old[pos++]);
          while (i < lines.length && !lines[i].startsWith('@@')) {
            const kind = lines[i][0];
            const body = lines[i].slice(1);
            if (kind === ' ' || kind === '-') {
              if (old[pos] !== body) throw new Error('context mismatch at line ' + (pos + 1));
              if (kind === ' ') out.push(body);
              pos++;
            } else if (kind === '+') {
              out.push(body);
            }
            i++;
          }
        }
        while (pos < old.length) out.push(old[pos++]);
        return out.join('\\n');
      }
    `,
    hints: ['Keep a pointer into the old lines. Everything before a hunk is copied unchanged.', 'Inside a hunk, context and `-` lines both consume an old line; only context lines are copied.', 'A hunk ends at the next line starting with `@@` or at the end of the diff.'],
    explanation: 'Applying a patch is reading a diff mechanically: context lines prove you are in the right place, `-` lines consume old text, `+` lines add new text. The context check is what makes patches safe, because a patch made against a different version fails loudly instead of corrupting the file.',
    skills: ['version-control'],
  }),
  fnEx({
    slug: 'apply-patch-mismatch', title: 'Detect a stale patch',
    reviewOf: ref(M, 'reviewing-diffs', 'apply-patch'),
    prompt: 'Before applying a patch, a tool should check that it still fits. Export `patchFits(text, diff)`: return `{ ok: true }` if every context (leading space) and removed (`-`) line of every hunk matches the old text at the position the hunk header says, otherwise `{ ok: false, line: N }` for the first mismatching old line (1-based). Use the same positioning rules as "apply a unified diff" (`@@ -a,b`: start at old line `a`, or after line `a` when `b` is 0; a missing count means 1). Ignore `---`/`+++` headers. A position past the end of the text is a mismatch.',
    fn: 'patchFits',
    cases: [
      { args: [PATCH_TEXT, PATCH_1], expect: { ok: true } },
      { args: [PATCH_TEXT, PATCH_BAD], expect: { ok: false, line: 2 } },
      { args: [PATCH_TEXT, '@@ -7,2 +7,2 @@\n   return \'Bye \' + name;\n-}x\n+}'], expect: { ok: false, line: 8 } },
      { args: ['a', '@@ -1,2 +1,1 @@\n a\n-b'], expect: { ok: false, line: 2 } },
      { args: ['', '@@ -0,0 +1 @@\n+x'], expect: { ok: true } },
    ],
    starter: S('patchFits(text, diff)'),
    solution: code`
      export function patchFits(text, diff) {
        const old = text.split('\\n');
        let pos = 0;
        for (const line of diff.split('\\n')) {
          const h = line.match(/^@@ -(\\d+)(?:,(\\d+))? \\+\\d+(?:,\\d+)? @@/);
          if (h) {
            const count = h[2] === undefined ? 1 : Number(h[2]);
            pos = count === 0 ? Number(h[1]) : Number(h[1]) - 1;
            continue;
          }
          if (line.startsWith('+++ ') || line.startsWith('--- ')) continue;
          if (line.startsWith(' ') || line.startsWith('-')) {
            if (pos >= old.length || old[pos] !== line.slice(1)) return { ok: false, line: pos + 1 };
            pos++;
          }
        }
        return { ok: true };
      }
    `,
    hints: ['Each hunk header moves your position in the old text.', 'Only context and `-` lines are checked; `+` lines do not exist in the old text.'],
    explanation: 'This is the safety half of patch application on its own. Checking only context and removed lines is enough to know whether the patch was made against this version of the file. It is the same reason `git apply` refuses a patch when the surrounding code has changed.',
    skills: ['version-control'],
  }),
]);

export default module_(M, 'Refactoring and Reviewing', [refactorSafely, reviewingDiffs]);
