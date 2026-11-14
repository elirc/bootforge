import { lesson, module_, quiz, matchEx, stepsEx, flashcard, code } from '../_lib.mjs';
import { spotFix, fixEx, tracedOut, checkedQuiz, traceViz, annotateViz, fence, has, t } from '../_reading.mjs';
import { finishLesson } from './finish.mjs';

const C = 'read-js';
const M = 'trace-state';
export const ref = (lessonId, slug) => `${C}/${M}/${lessonId}/${slug}`;

// ---------------------------------------------------------------- lesson 1
const SUMMARY = code`
  const orders = [
    { id: 'o1', customer: 'ana', items: [{ sku: 'pen', qty: 2, price: 1.5 }], status: 'paid' },
    { id: 'o2', customer: 'ben', items: [{ sku: 'ink', qty: 1, price: 4 }], status: 'refunded' },
    { id: 'o3', customer: 'ana', items: [{ sku: 'pad', qty: 3, price: 2 }], status: 'paid' },
  ];

  function summarize(orders) {
    const byCustomer = {};
    let revenue = 0;
    for (const order of orders) {
      if (order.status !== 'paid') continue;
      const total = order.items.reduce((sum, it) => sum + it.qty * it.price, 0);
      byCustomer[order.customer] = (byCustomer[order.customer] ?? 0) + total;
      revenue += total;
    }
    const top = Object.entries(byCustomer).sort((a, b) => b[1] - a[1])[0];
    return { revenue, customers: Object.keys(byCustomer).length, top: top?.[0] ?? null };
  }

  console.log(summarize(orders));
`;

const accumulatorsMd = `
## Read the accumulator, not the loop

> **Recap** from [Loops](/lesson/js-fundamentals/control-flow/loops): a single pass with an accumulator builds a total, a count or a group as it walks the list. This lesson reads longer, real accumulator loops and finds the bugs at their start, their update and their last item.

Most business logic you will read is a loop (or a \`reduce\`) that walks a list and **builds something up**: a total, a map of groups, a list of errors, a string. The loop syntax is the least interesting part. The fastest way to understand the code is to answer three questions, in this order:

1. **What goes in?** Name the shape of one element (\`{ customer, items, status }\`).
2. **What is being built?** Find every variable declared *before* the loop and changed *inside* it. Those are the accumulators. Their final values are the function's real output.
3. **What gets skipped or transformed?** Look for \`continue\`, early \`return\`, and filters, because they decide which elements never reach the accumulator.

### Worked example

${annotateViz({
  title: 'summarize(): the map before the trace',
  code: SUMMARY,
  regions: [
    { lines: [1, 5], kind: 'io', label: 'Input data', note: 'Three orders; one of them is refunded.' },
    { lines: [8, 9], kind: 'state', label: 'Accumulators', note: '`byCustomer` (a map of totals) and `revenue` (a number). Everything below exists to fill these two.' },
    { lines: 11, kind: 'flow', label: 'The filter', note: 'Anything not `paid` never reaches an accumulator.' },
    { lines: 12, kind: 'note', label: 'Per-order total', note: 'An inner accumulator: `reduce` with an explicit initial value of `0`.' },
    { lines: [13, 14], kind: 'state', label: 'Accumulator updates', note: '`?? 0` handles the first order for a customer.' },
    { lines: [16, 17], kind: 'io', label: 'Shape the result', note: 'Sort the entries by total, take the first, and count the keys.' },
  ],
})}

Now step through it. Watch only the accumulators: \`revenue\` and \`byCustomer\` change on lines 13–14, and they **don't** change for \`o2\`, because line 11 skips it.

${await traceViz({
  title: 'summarize(orders)',
  code: SUMMARY,
  probes: { 11: ['order.id', 'order.status', 'revenue', 'byCustomer'], 13: ['total', 'byCustomer'], 16: ['byCustomer', 'revenue'], 17: ['top'] },
  notes: {
    11: ['First order: it is paid, so it passes the filter.', '`o2` is refunded: `continue` jumps straight to the next order.', '`o3` is paid. `ana` already has a total.'],
    13: ['`reduce` turned the items into one number: 2 × 1.5 = 3.', '3 × 2 = 6, which is added to ana\'s existing 3.'],
    16: 'The loop is done. Only paid orders were counted.',
    17: '`top` is the `[customer, total]` pair with the highest total.',
  },
})}

The output is \`{ revenue: 9, customers: 1, top: 'ana' }\`. \`customers\` is 1, not 2, because \`ben\`'s only order was refunded and never created a key.

### Common mistakes

- **Reading every line with equal weight.** Find the accumulators first. Then each line in the loop is either feeding one or deciding not to.
- **Missing the \`continue\`.** A filter at the top of a loop body silently changes every count below it.
- **\`reduce\` without an initial value.** \`items.reduce((s, it) => s + it.price)\` starts \`s\` at the first *item object*, not at 0.
- **\`||\` vs \`??\`.** \`(x || 0)\` also replaces a real \`0\` or \`''\`; \`(x ?? 0)\` only replaces \`null\`/\`undefined\`.
`;

const accumulators = lesson('accumulators', 'Reading Accumulator Loops', accumulatorsMd, [
  await tracedOut({
    slug: 'trace-stock-events', title: 'Trace an inventory event log', difficulty: 2, skills: ['code-reading', 'data-transformation'],
    prompt: 'This function replays inventory events into a stock table. Find the accumulators first, then predict exactly what the three `console.log` calls print.',
    code: code`
      const events = [
        { type: 'add', sku: 'pen', qty: 5 },
        { type: 'add', sku: 'ink', qty: 2 },
        { type: 'remove', sku: 'pen', qty: 3 },
        { type: 'remove', sku: 'pad', qty: 1 },
        { type: 'add', sku: 'ink', qty: 0 },
        { type: 'remove', sku: 'ink', qty: 2 },
      ];

      function applyEvents(events) {
        const stock = {};
        const errors = [];
        for (const [i, e] of events.entries()) {
          const current = stock[e.sku] || 0;
          if (e.type === 'add') {
            stock[e.sku] = current + e.qty;
          } else if (current >= e.qty) {
            stock[e.sku] = current - e.qty;
          } else {
            errors.push(\`#\${i} \${e.sku}: have \${current}, need \${e.qty}\`);
          }
        }
        return { stock, errors };
      }

      const { stock, errors } = applyEvents(events);
      console.log(stock);
      console.log(errors.join('\\n'));
      console.log(Object.keys(stock).filter((k) => stock[k]).join(','));
    `,
    trace: {
      title: 'applyEvents(events)',
      probes: { 14: ['i', 'e.type', 'e.sku', 'e.qty', 'stock'], 23: ['stock', 'errors'] },
      notes: {
        14: [
          'Event #0 adds 5 pens to an empty table, so `current` is 0 and `pen` becomes 5.',
          'Event #1 adds 2 ink: a new key, so `ink` becomes 2.',
          'Event #2 removes 3 pens: `current` is 5, enough, so `pen` drops to 2.',
          'Event #3 removes a pad that was never added: `current` is 0, so the remove fails into `errors` and no `pad` key is created.',
          'Event #4 adds 0 ink, so `ink` stays at 2.',
          'Event #5 removes 2 ink: exactly enough (`2 >= 2`), so `ink` becomes 0, a key with a falsy value.',
        ],
        23: 'Two accumulators come out: `stock` and `errors`.',
      },
    },
    hints: ['The accumulators are `stock` and `errors`. Track them in a two-column table.', 'Removing `pad` fails: it was never added, so `current` is 0. A failed remove never creates a key.', 'The last line keeps only keys whose value is truthy, and `0` is falsy.'],
    explanation: '`pen` goes 5 → 2. `ink` goes 2 → 2 (adding 0) → 0. `pad` is never added, so its remove fails with `current` 0, and the `else` branch writes an error instead of a key. The final filter drops `ink` because `stock.ink` is `0`, which is falsy. That is easy to miss when you skim, and a common source of "missing" rows in real reports.',
  }),
  await spotFix({
    slug: 'spot-average-divisor', title: 'Averages that are too low', skills: ['code-reading', 'debugging'],
    prompt: 'Product pages show average ratings that are far too low. For reviews `lamp 5, lamp 4, desk 3`, `productStats` reports lamp **3** and desk **1**, but it should report 4.5 and 3. Click the line that causes it.',
    code: code`
      // Per-product rating summary for the catalog page.
      function productStats(reviews) {
        const totals = {};
        const counts = {};
        for (const r of reviews) {
          if (r.rating < 1 || r.rating > 5) continue; // ignore corrupt rows
          totals[r.product] = (totals[r.product] ?? 0) + r.rating;
          counts[r.product] = (counts[r.product] ?? 0) + 1;
        }

        const stats = [];
        for (const product of Object.keys(totals)) {
          const avg = totals[product] / reviews.length;
          stats.push({
            product,
            avg: Math.round(avg * 10) / 10,
            count: counts[product],
          });
        }
        // Best rated first; ties alphabetical.
        return stats.sort((a, b) => b.avg - a.avg || a.product.localeCompare(b.product));
      }
    `,
    fixed: code`
      // Per-product rating summary for the catalog page.
      function productStats(reviews) {
        const totals = {};
        const counts = {};
        for (const r of reviews) {
          if (r.rating < 1 || r.rating > 5) continue; // ignore corrupt rows
          totals[r.product] = (totals[r.product] ?? 0) + r.rating;
          counts[r.product] = (counts[r.product] ?? 0) + 1;
        }

        const stats = [];
        for (const product of Object.keys(totals)) {
          const avg = totals[product] / counts[product];
          stats.push({
            product,
            avg: Math.round(avg * 10) / 10,
            count: counts[product],
          });
        }
        // Best rated first; ties alphabetical.
        return stats.sort((a, b) => b.avg - a.avg || a.product.localeCompare(b.product));
      }
    `,
    check: {
      driver: `console.log(JSON.stringify(productStats([{ product: 'lamp', rating: 5 }, { product: 'lamp', rating: 4 }, { product: 'desk', rating: 3 }]).map((s) => [s.product, s.avg])));`,
      buggy: '[["lamp",3],["desk",1]]',
      fixed: '[["lamp",4.5],["desk",3]]',
    },
    hints: ['The function builds two accumulators per product. Which one should be the divisor?', 'An average divides one product\'s total by that product\'s count, not by the size of the whole input.'],
    explanation: 'Line 13 divides each product\'s total by `reviews.length`, the number of reviews for *all* products, so every average shrinks as the catalog grows. The function already built the right divisor, `counts[product]`, on line 8. When an accumulator is built and then never used in the calculation it obviously belongs to, look there first.',
  }),
  fixEx({
    slug: 'fix-pack-shipments', title: 'Fix: the last shipment goes missing', difficulty: 2, skills: ['code-reading', 'debugging', 'data-transformation'],
    prompt: 'Warehouse staff report that the final box of every order is never created. `packShipments` groups item SKUs into shipments whose total weight stays at or under `maxWeight`, in input order. For example, `packShipments([{sku:"a",weight:4},{sku:"b",weight:4},{sku:"c",weight:3}], 8)` should return `[["a","b"],["c"]]`, but it returns `[["a","b"]]`. Fix the bug without changing the rest of the behavior. An empty input returns `[]`, and an item heavier than `maxWeight` throws.',
    buggy: code`
      export function packShipments(items, maxWeight) {
        const shipments = [];
        let current = [];
        let weight = 0;
        for (const item of items) {
          if (item.weight > maxWeight) throw new Error(\`\${item.sku} is too heavy\`);
          if (weight + item.weight > maxWeight) {
            shipments.push(current);
            current = [];
            weight = 0;
          }
          current.push(item.sku);
          weight += item.weight;
        }
        return shipments;
      }
    `,
    fixed: code`
      export function packShipments(items, maxWeight) {
        const shipments = [];
        let current = [];
        let weight = 0;
        for (const item of items) {
          if (item.weight > maxWeight) throw new Error(\`\${item.sku} is too heavy\`);
          if (weight + item.weight > maxWeight) {
            shipments.push(current);
            current = [];
            weight = 0;
          }
          current.push(item.sku);
          weight += item.weight;
        }
        if (current.length) shipments.push(current);
        return shipments;
      }
    `,
    tests: [
      t('the last shipment is included', has('packShipments') + `assert.deepStrictEqual(mod.packShipments([{sku:'a',weight:4},{sku:'b',weight:4},{sku:'c',weight:3}], 8), [['a','b'],['c']]);`),
      t('a single shipment', `assert.deepStrictEqual(mod.packShipments([{sku:'a',weight:1},{sku:'b',weight:2}], 10), [['a','b']]);`),
      t('exactly full boxes', `assert.deepStrictEqual(mod.packShipments([{sku:'a',weight:5},{sku:'b',weight:5},{sku:'c',weight:5}], 5), [['a'],['b'],['c']]);`),
      t('empty input → []', `assert.deepStrictEqual(mod.packShipments([], 5), []);`),
      t('too heavy still throws', `assert.throws(() => mod.packShipments([{sku:'x',weight:9}], 5), /x is too heavy/);`),
    ],
    hints: ['Trace the example: what is in `current` when the loop ends?', 'The loop only pushes a box when the *next* item does not fit. Nothing pushes the box still being filled.', 'After the loop, push `current` if it holds anything. Guard it so an empty input stays `[]`.'],
    explanation: 'This is the classic "flush the last group" bug. A loop that emits a group only when the *next* element starts a new group never emits the final one. Run-length encoders, CSV chunkers and pagination batchers share the shape. Reading tip: whenever an accumulator is pushed inside an `if`, ask what happens to the value left in it after the loop.',
  }),
  await checkedQuiz({
    slug: 'quiz-reduce-no-initial', title: 'A reduce with no starting value', skills: ['code-reading'],
    prompt: 'What does this print?\n\n' + fence(code`
      const carts = [{ total: 5 }, { total: 7 }, { total: 3 }];
      const sum = carts.reduce((acc, c) => acc + c.total);
      console.log(sum);
    `),
    run: { title: 'reduce without an initial value', code: code`
      const carts = [{ total: 5 }, { total: 7 }, { total: 3 }];
      const sum = carts.reduce((acc, c) => acc + c.total);
      console.log(sum);
    `, probes: { 3: ['sum'] } },
    options: ['15', '[object Object]73', 'TypeError: Reduce of empty array with no initial value', '573'],
    answer: '[object Object]73',
    hints: ['With no initial value, `acc` starts as the first element, and the callback starts at the second.'],
    explanation: 'With no second argument, `reduce` uses `carts[0]` (an object) as the starting `acc`. `{...} + 7` converts the object to the string `"[object Object]"` and concatenates, giving `"[object Object]7"`, then `"[object Object]73"`. Always pass the initial value (`0`, `{}`, `[]`). It also stops an empty array from throwing.',
  }),
  matchEx({
    slug: 'match-accumulator-roles', title: 'Name the accumulator', skills: ['code-reading'],
    prompt: 'Match each line, as it would appear just before a loop or inside one, to the role it plays.',
    pairs: [
      ['`const seen = new Set();` … `if (seen.has(id)) continue; seen.add(id);`', 'Deduplication tracker'],
      ['`let best = -Infinity;` … `if (x > best) best = x;`', 'Running maximum'],
      ['`(groups[key] ??= []).push(row);`', 'Group buckets keyed by a field'],
      ['`let csv = header;` … `csv += \'\\n\' + cells.join(\',\');`', 'String builder'],
      ['`let late = 0;` … `if (t.due < now) late++;`', 'Filtered counter'],
    ],
    explanation: 'Naming the role of each accumulator turns a 30-line loop into one sentence ("dedupe by id, group by status, count the late ones"). That sentence is what you keep in your head while reading the rest of the file.',
  }),
  await tracedOut({
    slug: 'trace-sort-comparators', title: 'Sorting surprises', difficulty: 2, skills: ['code-reading'],
    prompt: 'Predict all four lines. Pay attention to which sorts copy and which sort in place.',
    code: code`
      const scores = [10, 9, 100, 1, 25];
      console.log([...scores].sort().join(' '));
      console.log([...scores].sort((a, b) => a - b).join(' '));

      const people = [
        { name: 'Ana', team: 'blue', score: 7 },
        { name: 'Ben', team: 'red', score: 9 },
        { name: 'Cy', team: 'blue', score: 9 },
        { name: 'Dee', team: 'red', score: 9 },
        { name: 'Eve', team: 'blue', score: 7 },
      ];
      const ranked = people.sort((a, b) => a.team.localeCompare(b.team) || b.score - a.score);
      console.log(ranked.map((p) => p.name).join(' '));
      console.log(people === ranked, people[0].name);
    `,
    trace: { title: 'sorts', probes: { 3: [], 12: ['people.map((p) => p.name)'], 14: ['ranked.map((p) => p.name)'] }, notes: { 3: 'The default sort compares values as strings: "100" < "25" < "9".', 12: 'The comparator sorts by team first, then by score descending. Ties keep their input order.', 14: '`sort` sorted `people` in place and returned the same array.' } },
    hints: ['Without a comparator, numbers are compared as strings.', '`a - b || …` falls through to the second key only when the first comparison is 0.', 'Array `sort` is stable (equal items keep their input order), and it returns the same array it sorted.'],
    explanation: 'The default `sort()` converts to strings, so `1 10 100 25 9`. The numeric comparator gives `1 9 10 25 100`. The two-key comparator puts blue before red, then higher scores first, and stable sort keeps input order on ties: Cy(9) Ana(7) Eve(7), then Ben(9) Dee(9). Finally, `sort` mutates and returns the same array, so `people === ranked` is `true` and `people[0]` is now Cy.',
  }),
  stepsEx({
    slug: 'walk-csv-report', title: 'Walk through a report builder', skills: ['code-reading', 'data-transformation'],
    prompt: 'Read this report builder one region at a time. Predict each next step before you reveal it.\n\n' + fence(code`
      function buildReport(rows, { from, to }) {
        const inRange = rows.filter((r) => r.date >= from && r.date < to);
        const byRep = {};
        for (const r of inRange) {
          const rep = (byRep[r.rep] ??= { deals: 0, value: 0, largest: 0 });
          rep.deals++;
          rep.value += r.value;
          rep.largest = Math.max(rep.largest, r.value);
        }
        const lines = Object.entries(byRep)
          .sort(([, a], [, b]) => b.value - a.value)
          .map(([name, s]) => [name, s.deals, s.value, s.largest].join(','));
        return ['rep,deals,value,largest', ...lines].join('\\n');
      }
    `),
    steps: [
      { text: '**Inputs and the first filter (line 2).** Rows are deals with `date`, `rep` and `value`. The range is half-open: `from` is included and `to` is excluded, so a row dated exactly `to` is dropped.',
        question: 'Which variable is the main accumulator of the loop on lines 4–9?', options: ['`byRep`: one stats object per rep', '`inRange`: the filtered rows', '`lines`: the CSV rows', '`r`: the current deal'], answer: 0 },
      { text: '**The accumulator (lines 3–9).** `byRep` maps each rep\'s name to `{ deals, value, largest }`. Line 5 uses `??=` to create the stats object the first time a rep appears, and binds `rep` to it, so lines 6–8 mutate the object stored in `byRep`.',
        question: 'If the same rep has deals worth 5 and 12, what are their `deals`, `value`, and `largest` after the loop?', options: ['2, 17, 12', '2, 12, 12', '1, 17, 12', '2, 17, 5'], answer: 0 },
      { text: '**Two counts, one sum, one running max.** Two deals give `deals: 2`, `value: 17`, and `largest: 12`. Next, lines 10–12 turn the map into CSV lines.',
        question: 'In what order do the CSV lines come out?', options: ['Highest total value first', 'Alphabetical by rep', 'In the order reps first appeared', 'Most deals first'], answer: 0 },
      { text: '**Shaping the output (lines 10–13).** `Object.entries` gives `[name, stats]` pairs. The sort destructures the stats (`[, a]`) and orders by `value`, descending. Each pair becomes one comma-joined line, and line 13 adds the header. In one sentence: *"per-rep deal count, total and largest deal in a date range, as CSV, biggest earners first."*' },
    ],
    explanation: 'Working region by region (filter → accumulate → shape) is how experienced readers get through long data functions quickly. The one-sentence summary at the end is the test: if you can\'t write it, re-read the region you are unsure about.',
  }),
  flashcard({
    slug: 'card-three-questions', skills: ['code-reading'],
    front: 'What three questions should you answer, in order, when reading an accumulator loop?',
    back: '1. What goes in (the shape of one element)? 2. What is being built (variables declared before the loop and changed inside it)? 3. What gets skipped or transformed (`continue`, early `return`, filters)?',
    explanation: 'The accumulators are the function\'s real output; everything else feeds or filters them.',
  }),
]);
await finishLesson(accumulators, 'trace-state/accumulators', { retrieves: { 'match-accumulator-roles': 'js-fundamentals/control-flow/single-pass-accumulators' } });

// ---------------------------------------------------------------- lesson 2
const ALIAS = code`
  const defaults = { theme: 'dark', notify: { email: true, sms: false } };

  function settingsFor(user) {
    const settings = { ...defaults };
    if (user.plan === 'pro') settings.notify.sms = true;
    settings.theme = user.theme ?? settings.theme;
    return settings;
  }

  const a = settingsFor({ plan: 'pro', theme: 'light' });
  const b = settingsFor({ plan: 'free' });
  console.log(a.theme, a.notify.sms);
  console.log(b.theme, b.notify.sms);
  console.log(defaults.notify.sms, a.notify === b.notify);
`;

const referencesMd = `
## Two names, one object

> **Recap** from [Destructuring & spread](/lesson/arrays-objects/objects/destructuring-and-spread) and [Immutability patterns](/lesson/arrays-objects/data-shaping/immutability-patterns): a spread copies one level only, and an immutable update copies each object on the path to the change and reuses the rest. This lesson reads real code for the places where a "copy" still shares, or a write lands on someone else's object.

When you read \`const x = y\` where \`y\` holds an object or array, **no copy happens**. \`x\` and \`y\` are two names for one thing. Mutations through either name (\`x.push\`, \`x.count++\`, \`x.sort()\`, \`Object.assign(x, …)\`) are visible through both. Many "impossible" bugs in real code come from one function mutating an object that something else is still holding:

- a cached value that a caller edits,
- a default object shared by every call,
- a prop or argument that gets sorted in place,
- a "copy" made with spread that still shares its nested objects.

When you read code that receives an object, ask two questions. **Does this function mutate it? Who else holds a reference?**

### Worked example

\`{ ...defaults }\` looks like a copy, but it copies only the top level. \`notify\` is still the *same* nested object in \`defaults\`, \`a\` and \`b\`:

${await traceViz({
  title: 'A shallow copy leaks a nested change',
  code: ALIAS,
  probes: { 5: ['settings', 'settings === defaults', 'settings.notify === defaults.notify'], 6: ['defaults.notify'], 11: ['a'], 12: [] },
  notes: {
    5: ['`settings` is a new outer object, but its `notify` points at the same object as `defaults.notify`.', 'Second call: `notify` is still the shared object, and it already has `sms: true`.'],
    6: ['Writing through `settings.notify` changed `defaults.notify` too.', 'The free user never set `sms`, but it is already `true`.'],
    11: 'The first call returned. Look at `defaults.notify` in the next step.',
    12: 'Both results share `notify` with `defaults`.',
  },
})}

The free user \`b\` gets SMS notifications, and \`defaults\` itself was changed. The fix is to copy each level you are about to change: \`{ ...defaults, notify: { ...defaults.notify } }\`, or \`structuredClone(defaults)\`.

### Which array methods mutate?

| mutate the array | return a new array |
|---|---|
| \`push\` \`pop\` \`shift\` \`unshift\` \`splice\` \`sort\` \`reverse\` \`fill\` | \`map\` \`filter\` \`slice\` \`concat\` \`toSorted\` \`toReversed\` \`with\` |

### Common mistakes

- Treating \`{ ...obj }\` or \`[...arr]\` as a deep copy.
- \`list.sort()\` on an array that came in as an argument or a React prop. It reorders the caller's data.
- Returning a cached object and letting callers edit it. The next caller gets the edited version.
- A module-level object used as a default (\`opts = DEFAULTS\`) and then mutated.
`;

const CACHE_BUGGY = code`
  const db = {
    1: { id: 1, name: 'ada lovelace', role: 'admin' },
    2: { id: 2, name: 'alan turing', role: 'member' },
  };
  const cache = new Map();
  let loads = 0;

  function getUser(id) {
    if (!cache.has(id)) {
      loads++;
      cache.set(id, db[id]);
    }
    return cache.get(id);
  }

  function headerLabel(id) {
    const user = getUser(id);
    const label = Object.assign(user, { name: user.name.toUpperCase() });
    return label.role === 'admin' ? \`\${label.name} (admin)\` : label.name;
  }

  function mentionLabel(id) {
    const user = getUser(id);
    return '@' + user.name.split(' ')[0];
  }
`;
const CACHE_FIXED = CACHE_BUGGY.replace('Object.assign(user, {', 'Object.assign({}, user, {');
if (CACHE_FIXED === CACHE_BUGGY) throw new Error('cache fix did not apply');

const references = lesson('references', 'References, Aliasing & Mutation', referencesMd, [
  await tracedOut({
    slug: 'trace-shallow-settings', title: 'Trace the shared nested object', difficulty: 2, skills: ['code-reading', 'immutability'],
    prompt: 'This is the lesson\'s example with one change: the copy now goes one level deeper for `notify`, but not for `tags`. Predict the three lines.',
    code: code`
      const defaults = { theme: 'dark', notify: { email: true, sms: false }, tags: ['new'] };

      function settingsFor(user) {
        const settings = { ...defaults, notify: { ...defaults.notify } };
        if (user.plan === 'pro') {
          settings.notify.sms = true;
          settings.tags.push('pro');
        }
        return settings;
      }

      const a = settingsFor({ plan: 'pro' });
      const b = settingsFor({ plan: 'free' });
      console.log(a.notify.sms, b.notify.sms, defaults.notify.sms);
      console.log(b.tags.join(','));
      console.log(a.tags === defaults.tags, a.notify === defaults.notify);
    `,
    trace: { title: 'settingsFor, two levels', probes: { 5: ['settings.notify === defaults.notify', 'settings.tags === defaults.tags'], 14: ['defaults'] }, notes: { 5: '`notify` was copied; `tags` was not.', 14: 'The pro user\'s `push` reached `defaults.tags`.' } },
    hints: ['List which properties the copy creates new objects for: the outer object and `notify`. What about `tags`?', '`push` mutates. Every settings object shares the one `tags` array from `defaults`.'],
    explanation: 'The copy makes a new outer object and a new `notify`, so `sms` stays per user: `true false false`. `tags` is still the single array from `defaults`, so the pro user\'s `push` is visible to `b` and to `defaults`: `new,pro`. Finally, `a.tags === defaults.tags` is `true` and `a.notify === defaults.notify` is `false`. Copy each level you mutate.',
  }),
  await spotFix({
    slug: 'spot-leaderboard-sort', title: 'The roster reorders itself', skills: ['code-reading', 'debugging', 'immutability'],
    prompt: 'After the leaderboard widget renders, the team roster (which should stay in signup order) is suddenly sorted by score. `printRoster` runs after `leaders`. Click the line that causes it.',
    code: code`
      const players = [
        { name: 'kim', score: 40 },
        { name: 'lee', score: 95 },
        { name: 'max', score: 70 },
      ];

      // Top N players, best first.
      function leaders(list, n) {
        const sorted = list.sort((a, b) => b.score - a.score);
        return sorted.slice(0, n).map((p) => p.name);
      }

      // Signup order, numbered.
      function printRoster(list) {
        return list.map((p, i) => \`\${i + 1}. \${p.name}\`).join(' ');
      }
    `,
    fixed: code`
      const players = [
        { name: 'kim', score: 40 },
        { name: 'lee', score: 95 },
        { name: 'max', score: 70 },
      ];

      // Top N players, best first.
      function leaders(list, n) {
        const sorted = [...list].sort((a, b) => b.score - a.score);
        return sorted.slice(0, n).map((p) => p.name);
      }

      // Signup order, numbered.
      function printRoster(list) {
        return list.map((p, i) => \`\${i + 1}. \${p.name}\`).join(' ');
      }
    `,
    check: { driver: `console.log(leaders(players, 2).join(','));\nconsole.log(printRoster(players));`, buggy: 'lee,max\n1. lee 2. max 3. kim', fixed: 'lee,max\n1. kim 2. lee 3. max' },
    hints: ['Which line changes the order of an array it was given?', '`slice` and `map` make new arrays. One method on line 9 does not.'],
    explanation: '`Array.prototype.sort` sorts **in place** and returns the same array, so `leaders` reordered the caller\'s `players`. Copy first (`[...list].sort(...)`), or use `list.toSorted(...)`. In React this exact bug shows up as a list prop that changes order in an unrelated component.',
  }),
  await spotFix({
    slug: 'spot-cached-object-edit', title: 'Names turn into SHOUTING', skills: ['code-reading', 'debugging', 'caching'],
    prompt: 'After the page header renders (`headerLabel(1)`), every other place that shows user 1 shows the name in capitals: `mentionLabel(1)` returns `@ADA` instead of `@ada`. Click the line that causes it.',
    code: CACHE_BUGGY,
    fixed: CACHE_FIXED,
    check: { driver: `console.log(headerLabel(1));\nconsole.log(mentionLabel(1));\nconsole.log(loads);`, buggy: 'ADA LOVELACE (admin)\n@ADA\n1', fixed: 'ADA LOVELACE (admin)\n@ada\n1' },
    hints: ['`getUser` returns the object stored in the cache, not a copy.', 'Which argument of `Object.assign` gets written to?'],
    explanation: '`Object.assign(target, ...sources)` writes into its **first** argument and returns it. Line 18 passes `user`, the object stored in the cache (and here, in `db`), as the target, so it upper-cases the shared name and every later reader sees it. Use a fresh target (`Object.assign({}, user, …)` or `{ ...user, name }`) so display code builds a new value instead of writing to shared data. If callers can\'t be trusted, the cache can hand out frozen objects or copies.',
  }),
  fixEx({
    slug: 'fix-undo-snapshots', title: 'Fix: undo does nothing', difficulty: 3, skills: ['code-reading', 'debugging', 'immutability'],
    prompt: 'The editor\'s undo button never changes anything. `createEditor(text)` keeps `{ text, tags }` and a history so `undo()` restores the state from before the last `edit` or `addTag`. Reading the code, you will see that history stores something that keeps changing. Fix it so that:\n\n- `edit({ text })` then `undo()` restores the previous text,\n- `addTag(t)` then `undo()` restores the previous tags,\n- several undos walk back one change at a time, and undo with an empty history does nothing,\n- `get()` returns the current state, and editing the returned state from outside must not corrupt the history.',
    buggy: code`
      export function createEditor(initial) {
        const state = { text: initial, tags: [] };
        const history = [];
        return {
          get: () => state,
          edit(changes) {
            history.push(state);
            Object.assign(state, changes);
          },
          addTag(tag) {
            history.push(state);
            state.tags.push(tag);
          },
          undo() {
            const prev = history.pop();
            if (prev) Object.assign(state, prev);
          },
        };
      }
    `,
    fixed: code`
      export function createEditor(initial) {
        const state = { text: initial, tags: [] };
        const history = [];
        const snapshot = () => ({ ...state, tags: [...state.tags] });
        return {
          get: () => snapshot(),
          edit(changes) {
            history.push(snapshot());
            Object.assign(state, changes);
          },
          addTag(tag) {
            history.push(snapshot());
            state.tags.push(tag);
          },
          undo() {
            const prev = history.pop();
            if (prev) Object.assign(state, prev, { tags: [...prev.tags] });
          },
        };
      }
    `,
    tests: [
      t('edit then undo restores text', has('createEditor') + `const e = mod.createEditor('a'); e.edit({ text: 'b' }); assert.equal(e.get().text, 'b'); e.undo(); assert.equal(e.get().text, 'a');`),
      t('addTag then undo restores tags', `const e = mod.createEditor('a'); e.addTag('x'); assert.deepStrictEqual(e.get().tags, ['x']); e.undo(); assert.deepStrictEqual(e.get().tags, []);`),
      t('undo walks back one step at a time', `const e = mod.createEditor('a'); e.edit({ text: 'b' }); e.addTag('t'); e.edit({ text: 'c' }); e.undo(); assert.deepStrictEqual([e.get().text, e.get().tags], ['b', ['t']]); e.undo(); assert.deepStrictEqual([e.get().text, e.get().tags], ['b', []]); e.undo(); assert.equal(e.get().text, 'a'); e.undo(); assert.equal(e.get().text, 'a');`),
      t('outside edits to get() do not corrupt history', `const e = mod.createEditor('a'); e.addTag('x'); const s = e.get(); s.tags.push('evil'); s.text = 'evil'; e.undo(); assert.deepStrictEqual(e.get(), { text: 'a', tags: [] }); e.addTag('y'); e.undo(); assert.deepStrictEqual(e.get().tags, []);`),
      t('undo after undo-restore keeps tags independent', `const e = mod.createEditor('a'); e.addTag('x'); e.addTag('y'); e.undo(); e.addTag('z'); assert.deepStrictEqual(e.get().tags, ['x', 'z']); e.undo(); assert.deepStrictEqual(e.get().tags, ['x']); e.undo(); assert.deepStrictEqual(e.get().tags, []);`),
    ],
    hints: ['Draw arrows: what does `history[0]` point to after the first `edit`?', 'History must hold *snapshots*: a new outer object and a new `tags` array.', 'Restoring must copy too. Otherwise the restored `tags` array is the one stored in history, and the next `addTag` edits history. `get()` should hand out a snapshot as well.'],
    explanation: '`history.push(state)` stored a reference to the live state object, so every history entry *was* the current state, and restoring it copied the object onto itself. Snapshots must copy every level that later changes (`tags`). Restoring must copy again, so live state and history never share an array. `get()` returns a snapshot so callers cannot reach in. This is why immutable updates (new objects per change) make undo, React state and caching easier to reason about.',
  }),
  await checkedQuiz({
    slug: 'quiz-clone-vs-spread', title: 'Spread vs structuredClone', skills: ['code-reading', 'immutability'],
    reviewOf: ref('references', 'fix-undo-snapshots'),
    prompt: 'What does this print?\n\n' + fence(code`
      const draft = { title: 'Q3', sections: [{ heading: 'Intro', done: false }] };
      const viaSpread = { ...draft, sections: [...draft.sections] };
      const viaClone = structuredClone(draft);
      viaSpread.sections[0].done = true;
      viaClone.sections[0].heading = 'Summary';
      console.log(draft.sections[0].done, draft.sections[0].heading);
    `),
    run: { title: 'two kinds of copy', code: code`
      const draft = { title: 'Q3', sections: [{ heading: 'Intro', done: false }] };
      const viaSpread = { ...draft, sections: [...draft.sections] };
      const viaClone = structuredClone(draft);
      viaSpread.sections[0].done = true;
      viaClone.sections[0].heading = 'Summary';
      console.log(draft.sections[0].done, draft.sections[0].heading);
    `, probes: { 4: ['viaSpread.sections === draft.sections', 'viaSpread.sections[0] === draft.sections[0]', 'viaClone.sections[0] === draft.sections[0]'], 6: ['draft.sections[0]'] } },
    options: ['true Intro', 'false Intro', 'true Summary', 'false Summary'],
    answer: 'true Intro',
    hints: ['`[...draft.sections]` is a new array. Is the object inside it new?'],
    explanation: 'Spreading `sections` makes a new array that holds the **same** section objects, so setting `done` through `viaSpread` changes `draft`. `structuredClone` copies every level, so renaming the heading in the clone leaves `draft` alone. The answer is `true Intro`.',
  }),
  await tracedOut({
    slug: 'trace-mutating-methods', title: 'Which calls changed the array?', skills: ['code-reading', 'immutability'],
    prompt: 'Predict each line. Decide for every call whether it changes `queue` or returns something new.',
    code: code`
      const queue = ['c', 'a', 'd', 'b'];
      const sorted = queue.toSorted();
      const firstTwo = queue.slice(0, 2);
      const reversed = queue.reverse();
      console.log(queue.join(''), sorted.join(''), firstTwo.join(''));
      const removed = queue.splice(1, 2);
      console.log(queue.join(''), removed.join(''), reversed === queue);
      const mapped = queue.map((x) => x.toUpperCase());
      queue.push('z');
      console.log(queue.length, mapped.length, mapped.join(''));
    `,
    trace: { title: 'array methods', probes: { 4: ['queue', 'sorted', 'firstTwo'], 6: ['queue', 'reversed'], 8: ['queue', 'removed'], 10: ['queue', 'mapped'] } },
    hints: ['`toSorted` and `slice` copy. `reverse` and `splice` mutate, and `reverse` returns the same array.', '`splice(1, 2)` removes 2 items starting at index 1 and returns them.'],
    explanation: '`toSorted` → `abcd` (a copy), and `slice(0, 2)` → `ca` (taken before the reverse). `reverse` flips `queue` in place to `bdac` and returns `queue` itself. `splice(1, 2)` removes `da` and leaves `bc`; `reversed === queue` is `true`. `map` makes a new 2-item array (`BC`), so the later `push` changes only `queue`: lengths 3 and 2.',
  }),
  matchEx({
    slug: 'match-aliasing-symptoms', title: 'Symptom → aliasing cause', skills: ['code-reading', 'debugging'],
    prompt: 'Match each bug report to the aliasing mistake that most likely causes it.',
    pairs: [
      ['"A list in a different widget changed order after the chart rendered."', 'In-place sort of a shared array'],
      ['"Every new form starts with the previous user\'s answers."', 'Mutated module-level default object'],
      ['"After one page edits a user, every page sees the edit, even unsaved."', 'Callers mutating a cached object'],
      ['"Undo restores the current state instead of the old one."', 'History holds references, not snapshots'],
      ['"Changing one copy\'s nested setting changed the template\'s too."', 'Shallow spread of nested data'],
    ],
    explanation: 'Each symptom has the same shape: two holders, one object. When a value changes "by itself", list everyone who holds a reference to it.',
  }),
]);
await finishLesson(references, 'trace-state/references', { retrieves: { 'quiz-clone-vs-spread': 'arrays-objects/data-shaping/immutable-update-recipes', 'trace-shallow-settings': 'arrays-objects/objects/shallow-copy-trap' } });

export default module_(M, 'Tracing State Through Real Code', [accumulators, references]);
