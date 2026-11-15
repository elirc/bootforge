import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { groupBySuite, toggleSuite } from './test-drills.mjs';
import systemsViewLesson from './systems-view.mjs';

// ---------- Lesson: lookup tables ----------

const lookupTablesLesson = lesson(
  'lookup-tables',
  'Indexing by id, Grouping',
  `
## From lists to lookups

Arrays are great for order; terrible for "get me user 42" — that's a scan. The fix is an **index**: an object keyed by the thing you look things up by.

### Worked example: index by id

\`\`\`js
const users = [
  { id: 'u1', name: 'Ada' },
  { id: 'u2', name: 'Bob' },
];

const byId = {};
for (const user of users) {
  byId[user.id] = user;          // key: the id; value: the whole record
}

byId['u2'].name                  // 'Bob' — instant, no scanning
\`\`\`

Line by line: start with an empty object; each pass writes one entry, using the record's id as the key. After the loop, every lookup is a single property access instead of a \`find\` scan. Build the index ONCE, then look up as often as you like — this is what database indexes and React's normalized state shapes do.

### Grouping: one key, MANY records

When keys repeat (several todos per status), each key holds an **array**:

\`\`\`js
const byStatus = {};
for (const todo of todos) {
  (byStatus[todo.status] ??= []).push(todo);
}
\`\`\`

The \`??=\` assigns the empty array only when the key is missing — then push appends. Written out long-hand:

\`\`\`js
if (!byStatus[todo.status]) byStatus[todo.status] = [];
byStatus[todo.status].push(todo);
\`\`\`

Index (unique keys → one record) vs group (repeating keys → arrays of records): choosing the right one is half of data modeling.

### Common mistakes

- Pushing before ensuring the array exists — TypeError: push of undefined.
- Indexing when keys repeat (later records silently overwrite earlier ones).
- Rebuilding the index inside a loop that uses it — build once, outside.
`,
  [
    quiz({
      slug: 'quiz-index-vs-group',
      prompt:
        'You have an array of 10,000 orders, each with a unique `orderId`, and you must fetch specific orders by id thousands of times. What is the right structure?',
      options: [
        'Keep the array and use `find` each time',
        'An object mapping orderId → order, built once',
        'An object mapping orderId → array of orders',
        'Sort the array by orderId',
      ],
      answer: 1,
      explanation:
        'Unique key + repeated lookups = index: build { [orderId]: order } once, then every fetch is one property access. find scans half the array on average, thousands of times. The array-of-orders variant is for REPEATING keys (grouping).',
    }),
    outputEx({
      slug: 'output-group-build',
      code: code`
        const words = ['apple', 'avocado', 'banana', 'blueberry', 'cherry'];
        const byLetter = {};
        for (const w of words) {
          const letter = w[0];
          if (!byLetter[letter]) byLetter[letter] = [];
          byLetter[letter].push(w);
        }
        console.log(Object.keys(byLetter));
        console.log(byLetter.a.length);
        console.log(byLetter.c);
      `,
      difficulty: 2,
      hints: ['Three distinct first letters; count the a-words.'],
      explanation:
        "Each word lands in the bucket of its first letter. Keys appear in insertion order ['a', 'b', 'c']; the 'a' bucket collects two words; 'c' holds just ['cherry']. The if-guard creates each bucket exactly once.",
    }),
    ...variants(
      [
        { slug: 'index-by-id', skills: ['data-transformation'], fn: 'indexById', desc: 'builds an object mapping each record’s `id` to the whole record from an array of `{ id, ... }` objects (unique ids)', cases: [{ args: [[{ id: 'a', v: 1 }, { id: 'b', v: 2 }]], expect: { a: { id: 'a', v: 1 }, b: { id: 'b', v: 2 } } }, { args: [[]], expect: {} }, { args: [[{ id: 'a', v: 1 }, { id: 'a', v: 2 }]], expect: {"a":{"id":"a","v":2}}, label: "a later duplicate id wins" }], sol: 'export function indexById(records) {\n  const byId = {};\n  for (const r of records) {\n    byId[r.id] = r;\n  }\n  return byId;\n}', nudge: "Build an object where each record is stored under its id.", hint: 'Empty object, one bracket-write per record.', why: 'The canonical index build: the record’s own id becomes the key, the record itself the value. From here on, `byId[someId]` replaces every `find(r => r.id === someId)` scan.' },
        { slug: 'index-by-key', skills: ['data-transformation'], fn: 'indexBy', desc: 'generalizes indexing: builds an object keyed by `record[key]` from an array of records (args: records, key); later duplicates overwrite earlier', cases: [{ args: [[{ email: 'a@x.io', n: 1 }, { email: 'b@x.io', n: 2 }], 'email'], expect: { 'a@x.io': { email: 'a@x.io', n: 1 }, 'b@x.io': { email: 'b@x.io', n: 2 } } }, { args: [[{ k: 'dup', n: 1 }, { k: 'dup', n: 2 }], 'k'], expect: { dup: { k: 'dup', n: 2 } } }, { args: [[], 'email'], expect: {}, label: "edge: no records" }], sol: 'export function indexBy(records, key) {\n  const out = {};\n  for (const r of records) {\n    out[r[key]] = r;\n  }\n  return out;\n}', nudge: "Build an object where each record is stored under the value of record[key].", hint: 'Same build, but the key field name arrives as an argument.', why: 'Parameterizing the key field turns one build into a family: index users by email, sessions by token, files by path. The duplicate case documents the overwrite behavior — indexing assumes unique keys; when they repeat you wanted grouping.' },
        { slug: 'group-by-key', skills: ['data-transformation'], fn: 'groupBy', desc: 'groups an array of records into an object of ARRAYS keyed by `record[key]` (args: records, key)', cases: [{ args: [[{ type: 'fruit', name: 'apple' }, { type: 'veg', name: 'kale' }, { type: 'fruit', name: 'plum' }], 'type'], expect: { fruit: [{ type: 'fruit', name: 'apple' }, { type: 'fruit', name: 'plum' }], veg: [{ type: 'veg', name: 'kale' }] } }, { args: [[], 'type'], expect: {} }, { args: [[{ t: 'x', n: 1 }], 't'], expect: {"x":[{"t":"x","n":1}]}, label: "a single group" }], sol: 'export function groupBy(records, key) {\n  const groups = {};\n  for (const r of records) {\n    const k = r[key];\n    if (!groups[k]) groups[k] = [];\n    groups[k].push(r);\n  }\n  return groups;\n}', nudge: "Each distinct value of record[key] gets an array of its records.", hint: 'Ensure the bucket array exists, then push.', why: 'The two-step bucket dance: create-if-missing, then push. Unlike indexBy, repeated keys ACCUMULATE instead of overwriting — the structural difference between an index and a grouping.' },
        { slug: 'count-by-key', skills: ['data-transformation'], fn: 'countBy', desc: 'counts records per value of `record[key]` (args: records, key): `([{s:"open"},{s:"open"},{s:"done"}], "s")` → `{ open: 2, done: 1 }`', cases: [{ args: [[{ s: 'open' }, { s: 'open' }, { s: 'done' }], 's'], expect: { open: 2, done: 1 } }, { args: [[], 's'], expect: {} }], sol: 'export function countBy(records, key) {\n  const counts = {};\n  for (const r of records) {\n    const k = r[key];\n    counts[k] = (counts[k] ?? 0) + 1;\n  }\n  return counts;\n}', hint: 'Like groupBy, but accumulate a number instead of an array.', why: 'countBy is groupBy that keeps only the bucket sizes — when the report needs numbers, skip storing the records. Status-badge counts in every dashboard sidebar are a countBy.' },
        { slug: 'sum-by-key', skills: ['data-transformation'], reviewOf: 'arrays-objects/data-shaping/lookup-tables/inventory-ledger-challenge', fn: 'totalsBy', desc: 'sums `record[valueKey]` per value of `record[groupKey]` (args: records, groupKey, valueKey): totals per category', cases: [{ args: [[{ cat: 'food', cents: 500 }, { cat: 'food', cents: 300 }, { cat: 'rent', cents: 9000 }], 'cat', 'cents'], expect: { food: 800, rent: 9000 } }, { args: [[], 'cat', 'cents'], expect: {} }, { args: [[{ cat: 'a', cents: -5 }, { cat: 'a', cents: 5 }, { cat: 'b', cents: 0 }], 'cat', 'cents'], expect: {"a":0,"b":0}, label: "totals that cancel out and zeros" }], sol: 'export function totalsBy(records, groupKey, valueKey) {\n  const totals = {};\n  for (const r of records) {\n    const k = r[groupKey];\n    totals[k] = (totals[k] ?? 0) + r[valueKey];\n  }\n  return totals;\n}', nudge: "Keep a running total per group, adding record[valueKey].", hint: 'countBy, but add the value field instead of 1.', why: 'Swap the `+ 1` of countBy for `+ r[valueKey]` and counting becomes summing — the same accumulate-into-buckets skeleton underlies count, sum, min, max and average by group. This IS GROUP BY SUM from SQL.' },
        { slug: 'pluck-index', fn: 'namesById', desc: 'builds a lean lookup: maps each record’s `id` to just its `name` (not the whole record) from `{ id, name, ... }` records', cases: [{ args: [[{ id: 'u1', name: 'Ada', age: 36 }, { id: 'u2', name: 'Bob', age: 20 }]], expect: { u1: 'Ada', u2: 'Bob' } }, { args: [[]], expect: {} }], sol: 'export function namesById(records) {\n  const out = {};\n  for (const r of records) {\n    out[r.id] = r.name;\n  }\n  return out;\n}', hint: 'Index build, but store r.name as the value.', why: 'The value side of an index is a choice: whole record when you need everything, a single field when you need one. Lean id→name maps are what UIs use to render labels for foreign keys without dragging full records around.' },
        { slug: 'membership-set', fn: 'idSet', desc: 'builds a fast membership lookup: maps each record’s `id` to `true` from `{ id, ... }` records, so callers can test `set[id]`', cases: [{ args: [[{ id: 'a' }, { id: 'b' }]], expect: { a: true, b: true } }, { args: [[]], expect: {} }], sol: 'export function idSet(records) {\n  const set = {};\n  for (const r of records) {\n    set[r.id] = true;\n  }\n  return set;\n}', hint: 'The value is just true — presence is the point.', why: 'When only is-it-there matters, the value degenerates to true and the object acts as a set: `seen[id]` is a constant-time membership test. (A real Set does this too; the object form composes with JSON and spreads.)' },
        { slug: 'min-by-group', skills: ['data-transformation'], fn: 'cheapestByCategory', desc: 'maps each category to the LOWEST price among records `{ category, price }` (args: records)', cases: [{ args: [[{ category: 'pens', price: 3 }, { category: 'pens', price: 2 }, { category: 'mugs', price: 8 }]], expect: { pens: 2, mugs: 8 } }, { args: [[]], expect: {} }, { args: [[{ category: 'x', price: 0 }, { category: 'x', price: 5 }]], expect: {"x":0}, label: "a price of 0" }], sol: 'export function cheapestByCategory(records) {\n  const out = {};\n  for (const r of records) {\n    if (!Object.hasOwn(out, r.category) || r.price < out[r.category]) {\n      out[r.category] = r.price;\n    }\n  }\n  return out;\n}', nudge: "Keep the lowest price seen so far for each category.", hint: 'Write when the key is new OR the price beats the stored one.', why: 'Min-per-group is the bucket skeleton holding a champion instead of a count: first occurrence seeds the bucket (hasOwn), later ones only overwrite when smaller. Price-comparison pages and "best score per level" tables are this loop.' },
        { slug: 'distinct-values', skills: ['data-transformation'], fn: 'distinctValuesOf', desc: 'returns the distinct values of `record[key]` across an array of records, in first-seen order (args: records, key)', cases: [{ args: [[{ s: 'open' }, { s: 'done' }, { s: 'open' }], 's'], expect: ['open', 'done'] }, { args: [[], 's'], expect: [] }, { args: [[{ s: 0 }, { s: '0' }, { s: 0 }], 's'], expect: [0,"0"], label: "strict distinctness" }], sol: 'export function distinctValuesOf(records, key) {\n  return [...new Set(records.map((r) => r[key]))];\n}', nudge: "Take record[key] from each record and keep each value once.", hint: 'map out the field, Set-dedupe the result.', why: 'Projection then dedupe: map narrows records to the one field, the Set spread removes repeats. Populating a filter dropdown with the statuses that actually occur in the data is this exact line.' },
        { slug: 'group-names-only', skills: ['data-transformation'], fn: 'namesByTeam', desc: 'groups records `{ team, name }` into an object mapping team → array of NAMES (not whole records)', cases: [{ args: [[{ team: 'red', name: 'Ada' }, { team: 'blue', name: 'Bob' }, { team: 'red', name: 'Cy' }]], expect: { red: ['Ada', 'Cy'], blue: ['Bob'] } }, { args: [[]], expect: {} }, { args: [[]], expect: {}, label: "edge: no records" }], sol: 'export function namesByTeam(records) {\n  const out = {};\n  for (const r of records) {\n    if (!out[r.team]) out[r.team] = [];\n    out[r.team].push(r.name);\n  }\n  return out;\n}', nudge: "Group by team, collecting names rather than whole records.", hint: 'groupBy, but push r.name instead of r.', why: 'Grouping and projecting can happen in the same pass: the bucket collects just the field the consumer needs. Roster views — team → member names — skip carrying full records through.' },
        { slug: 'avg-by-group', skills: ['data-transformation'], fn: 'averageByLevel', desc: 'returns the mean score per level from records `{ level, score }` — track sums and counts, then divide (test data divides evenly)', cases: [{ args: [[{ level: 'a', score: 10 }, { level: 'a', score: 20 }, { level: 'b', score: 7 }]], expect: { a: 15, b: 7 } }, { args: [[]], expect: {} }, { args: [[{ level: 'a', score: 1 }, { level: 'a', score: 2 }]], expect: {"a":1.5}, label: "a fractional mean" }], sol: 'export function averageByLevel(records) {\n  const sums = {};\n  const counts = {};\n  for (const r of records) {\n    sums[r.level] = (sums[r.level] ?? 0) + r.score;\n    counts[r.level] = (counts[r.level] ?? 0) + 1;\n  }\n  const out = {};\n  for (const level of Object.keys(sums)) {\n    out[level] = sums[level] / counts[level];\n  }\n  return out;\n}', nudge: "A mean needs a sum and a count for each group.", hint: 'Averages need TWO accumulators per group: sum and count.', why: 'An average cannot be accumulated directly — it is a ratio of two accumulable quantities. Track sum and count per bucket, divide at the end. Any "running average" scheme that skips this decomposition drifts wrong.' },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'lookup-join',
      skills: ['data-transformation'],
      title: 'Join via lookup',
      prompt: code`
        Export \`attachAuthors(posts, users)\` where posts are \`{ title, authorId }\` and users are \`{ id, name }\`.
        Return a new array of \`{ title, authorName }\`, using \`'unknown'\` when the authorId matches no user.
        Build a users index FIRST — do not call find inside the loop.
      `,
      fn: 'attachAuthors',
      cases: [
        { args: [[{ title: 'Hi', authorId: 'u1' }, { title: 'Yo', authorId: 'u9' }], [{ id: 'u1', name: 'Ada' }]], expect: [{ title: 'Hi', authorName: 'Ada' }, { title: 'Yo', authorName: 'unknown' }] },
        { args: [[], []], expect: [] },
        { args: [[], [{ id: 'u1', name: 'Ada' }]], expect: [], label: "edge: no posts" },
      ],
      difficulty: 2,
      starter: 'export function attachAuthors(posts, users) {\n  // build an index, then map the posts\n}\n',
      solution: code`
        export function attachAuthors(posts, users) {
          const byId = {};
          for (const u of users) {
            byId[u.id] = u;
          }
          return posts.map((p) => ({
            title: p.title,
            authorName: byId[p.authorId]?.name ?? 'unknown',
          }));
        }
      `,
      hints: [
        'Index users by id once; then each post is a single lookup.',
        'A miss reads as undefined — ?. plus ?? turns it into "unknown".',
      ],
      explanation:
        'This is a JOIN: the index turns the O(posts × users) nested-find approach into O(posts + users) — build the lookup once, then map with constant-time access. The `?.name ?? \'unknown\'` chain handles the dangling foreign key, the data equivalent of a LEFT JOIN with a default.',
    }),
    fnEx({
      slug: 'first-per-group',
      skills: ['data-transformation'],
      title: 'First record per key',
      prompt:
        'Export `firstBy(records, key)` returning an object mapping each distinct `record[key]` to the FIRST record having it (later duplicates must NOT overwrite).',
      fn: 'firstBy',
      cases: [
        { args: [[{ k: 'a', n: 1 }, { k: 'a', n: 2 }, { k: 'b', n: 3 }], 'k'], expect: { a: { k: 'a', n: 1 }, b: { k: 'b', n: 3 } } },
        { args: [[], 'k'], expect: {} },
        { args: [[{ k: 'b', n: 1 }, { k: 'b', n: 2 }], 'k'], expect: {"b":{"k":"b","n":1}}, label: "only the first record per key" },
      ],
      difficulty: 2,
      starter: 'export function firstBy(records, key) {\n  // your code here\n}\n',
      solution: code`
        export function firstBy(records, key) {
          const out = {};
          for (const r of records) {
            const k = r[key];
            if (!Object.hasOwn(out, k)) {
              out[k] = r;
            }
          }
          return out;
        }
      `,
      hints: ["Store a record only when its key has not been seen before.", 'Only write when the key is not already present — hasOwn guard.'],
      explanation:
        'indexBy with the write guarded: existing entries are never overwritten, so the first occurrence wins (plain indexBy keeps the LAST). First-wins vs last-wins is a one-line difference with real consequences — deduplicating signups, earliest event per user, etc.',
    }),
    codeEx({
      slug: 'inventory-ledger-challenge',
      skills: ['data-transformation'],
      title: 'Challenge: stock ledger',
      prompt: code`
        Export \`stockLevels(movements)\` where each movement is \`{ sku, type, qty }\` with type \`'in'\` or \`'out'\` (qty positive).
        Return an object mapping each sku to its net stock (in minus out) — but EXCLUDE skus whose net is 0 from the result entirely.
        \`stockLevels([{sku:'a',type:'in',qty:5},{sku:'a',type:'out',qty:5}])\` → \`{}\`
      `,
      difficulty: 3,
      starter: 'export function stockLevels(movements) {\n  // your code here\n}\n',
      solution: code`
        export function stockLevels(movements) {
          const net = {};
          for (const m of movements) {
            const delta = m.type === 'in' ? m.qty : -m.qty;
            net[m.sku] = (net[m.sku] ?? 0) + delta;
          }
          return Object.fromEntries(Object.entries(net).filter(([, v]) => v !== 0));
        }
      `,
      tests: [
        { name: 'nets in and out', code: "assert.equal(typeof mod.stockLevels, 'function', 'export stockLevels'); assert.deepStrictEqual(mod.stockLevels([{ sku: 'a', type: 'in', qty: 5 }, { sku: 'a', type: 'out', qty: 2 }, { sku: 'b', type: 'in', qty: 1 }]), { a: 3, b: 1 });" },
        { name: 'zero-net skus removed', code: "assert.deepStrictEqual(mod.stockLevels([{ sku: 'a', type: 'in', qty: 5 }, { sku: 'a', type: 'out', qty: 5 }]), {});" },
        { name: 'negative net kept (oversold)', code: "assert.deepStrictEqual(mod.stockLevels([{ sku: 'x', type: 'out', qty: 2 }]), { x: -2 });" },
        { name: 'empty ledger', code: 'assert.deepStrictEqual(mod.stockLevels([]), {});' },
      ],
      hints: [
        'Accumulate signed deltas per sku: in → +qty, out → -qty.',
        'The zero-filter is the entries→filter→fromEntries sandwich.',
        'Filter on v !== 0, not truthiness… actually !== 0 and truthiness agree here — but !== 0 says what you mean.',
      ],
      explanation:
        'Two shaping phases: an accumulate-by-key pass (totalsBy with signed deltas), then an object filter to drop the zero rows — the entries/fromEntries sandwich from the objects module. Note negative nets survive: oversold stock is information, and only exact zero means "nothing to report". Event streams folded into current state is how ledgers, carts and game inventories actually work.',
    }),
    groupBySuite,
  ]
);

// ---------- Lesson: transformations ----------

const transformationsLesson = lesson(
  'transformations',
  'Reshaping Records: the CRUD Workhorse',
  `
## Rows in, different rows out

Most backend and frontend code is this: an array of records arrives (database rows, API response), and you must reshape it for its destination — select fields, rename them, compute new ones, filter rows, order them. The tools are map/filter/sort/reduce; the skill is **composing** them to match a spec.

### Worked example: API response → view model

\`\`\`js
const rows = [
  { id: 1, first: 'Ada', last: 'Lovelace', cents: 250000, active: true },
  { id: 2, first: 'Bob', last: 'Smith', cents: 0, active: false },
];

const viewModels = rows
  .filter((r) => r.active)                       // 1. drop inactive rows
  .map((r) => ({                                 // 2. reshape each survivor
    id: r.id,
    fullName: \`\${r.first} \${r.last}\`,            //    computed field
    balance: (r.cents / 100).toFixed(2),         //    formatted field
  }));
// [{ id: 1, fullName: 'Ada Lovelace', balance: '2500.00' }]
\`\`\`

Walk it: filter first (why reshape rows you'll discard?), then map builds a **new object per row** — original fields selected (\`id\`), combined (\`fullName\`), formatted (\`balance\`). The input rows are never modified; the arrow wraps its object literal in parentheses.

Three named shapes worth recognizing:

- **projection** — keep a subset of fields (\`({ id, name }) => ({ id, name })\`)
- **enrichment** — spread the row and ADD: \`(r) => ({ ...r, slug: slugify(r.title) })\`
- **aggregation** — reduce many rows to one summary (count, sum, min/max)

### Common mistakes

- Mutating rows inside map (\`r.x = ...\`) instead of building new objects — corrupts the source.
- Reshaping before filtering — wasted work and sometimes wrong results.
- Returning the whole row when the spec asked for specific fields (leaking data).
`,
  [
    quiz({
      slug: 'quiz-transform-mutate',
      skills: ['immutability'],
      prompt:
        'What is wrong with:\n```js\nconst out = rows.map((r) => {\n  r.name = r.name.trim();\n  return r;\n});\n```',
      options: [
        'Nothing — this is idiomatic',
        'map cannot return the parameter',
        'It mutates the ORIGINAL rows; out contains the same (modified) objects',
        'It throws because r is const',
      ],
      answer: 2,
      explanation:
        'The callback writes through the shared reference, so every original row is modified, and `out` holds the very same objects — any other code reading `rows` sees trimmed names. Build new objects instead: (r) => ({ ...r, name: r.name.trim() }).',
    }),
    outputEx({
      slug: 'output-projection',
      code: code`
        const rows = [
          { id: 1, name: 'pen', cents: 250, secretCost: 90 },
          { id: 2, name: 'mug', cents: 800, secretCost: 300 },
        ];
        const pub = rows.map(({ id, name, cents }) => ({ id, name, price: cents / 100 }));
        console.log(pub[0]);
        console.log('secretCost' in pub[0]);
        console.log('secretCost' in rows[0]);
      `,
      difficulty: 2,
      hints: ['The destructuring picks three fields; secretCost is simply never copied.'],
      explanation:
        'Destructure-in-parameter projection: only the named fields enter the new object, so secretCost never reaches the output (false) while the source still has it (true). Allowlist projection like this is how APIs avoid leaking internal fields.',
    }),
    ...variants(
      [
        { slug: 'project-fields', skills: ['data-transformation'], fn: 'toOptions', desc: 'maps records `{ id, name, ... }` to `<select>`-style options `{ value, label }` where value is the id and label the name', cases: [{ args: [[{ id: 7, name: 'Ada', extra: true }]], expect: [{ value: 7, label: 'Ada' }] }, { args: [[]], expect: [] }, { args: [[{ id: 0, name: '' }, { id: 2, name: 'B' }]], expect: [{"value":0,"label":""},{"value":2,"label":"B"}], label: "falsy ids and names" }], sol: 'export function toOptions(records) {\n  return records.map((r) => ({ value: r.id, label: r.name }));\n}', nudge: "Each record becomes a new object with just value and label.", hint: 'map to fresh two-field objects.', why: 'Projection with renaming: the destination (a dropdown component) dictates the field names, the map adapts to them. Extra source fields vanish because the new literal never mentions them.' },
        { slug: 'enrich-rows', skills: ['data-transformation'], fn: 'withTotals', desc: 'enriches order lines `{ qty, priceCents }` by ADDING a `totalCents` field (qty × priceCents), keeping all existing fields; do not mutate the inputs', cases: [{ args: [[{ sku: 'a', qty: 2, priceCents: 500 }]], expect: [{ sku: 'a', qty: 2, priceCents: 500, totalCents: 1000 }] }, { args: [[]], expect: [] }, { args: [[{ qty: 0, priceCents: 999 }]], expect: [{"qty":0,"priceCents":999,"totalCents":0}], label: "a quantity of 0" }], sol: 'export function withTotals(lines) {\n  return lines.map((l) => ({ ...l, totalCents: l.qty * l.priceCents }));\n}', nudge: "Each line keeps its fields and gains totalCents, in a new object.", hint: 'Spread the line, append the computed field.', why: 'Enrichment: `{ ...l, totalCents }` copies the row and adds one derived field — the originals stay pristine (spread, not assignment). Derived fields computed at the edge beat storing them, which risks going stale.' },
        { slug: 'rename-fields', fn: 'toApiShape', desc: 'converts internal records `{ userName, userEmail }` to API shape `{ name, email }`', cases: [{ args: [[{ userName: 'Ada', userEmail: 'a@x.io' }]], expect: [{ name: 'Ada', email: 'a@x.io' }] }, { args: [[]], expect: [] }, { args: [[]], expect: [], label: "edge: no records" }], sol: 'export function toApiShape(records) {\n  return records.map(({ userName, userEmail }) => ({ name: userName, email: userEmail }));\n}', nudge: "Each record becomes a new object with the new field names.", hint: 'Destructure the old names, emit the new ones.', why: 'Boundary translation: internal naming conventions rarely match the wire format, so a mapping layer renames explicitly. Keeping it in one function means the rename exists in exactly one place.' },
        { slug: 'filter-project', skills: ['data-transformation'], fn: 'overdueTitles', desc: 'from tasks `{ title, daysLate, done }`: the TITLES of unfinished tasks with daysLate > 0, sorted most-late first (include daysLate in the sort, return titles only; args: tasks)', cases: [{ args: [[{ title: 'a', daysLate: 1, done: false }, { title: 'b', daysLate: 9, done: false }, { title: 'c', daysLate: 5, done: true }]], expect: ['b', 'a'] }, { args: [[]], expect: [] }, { args: [[{ title: 'x', daysLate: 0, done: false }, { title: 'y', daysLate: 2, done: true }]], expect: [], label: "on time or done is not overdue" }], sol: 'export function overdueTitles(tasks) {\n  return tasks\n    .filter((t) => !t.done && t.daysLate > 0)\n    .sort((a, b) => b.daysLate - a.daysLate)\n    .map((t) => t.title);\n}', nudge: "Keep the unfinished late tasks, order them, then take their titles.", hint: 'filter → sort (while you still have daysLate!) → map.', why: 'Order of operations is the lesson: sorting must happen BEFORE the map strips daysLate away — after projection the sort key is gone. Filter-sort-project is the standard list-view pipeline.' },
        { slug: 'flatten-relation', skills: ['data-transformation'], fn: 'orderLines', desc: 'flattens orders `{ orderId, items: [{ sku, qty }] }` into one row per item: `{ orderId, sku, qty }` (flatMap)', cases: [{ args: [[{ orderId: 'o1', items: [{ sku: 'a', qty: 1 }, { sku: 'b', qty: 2 }] }]], expect: [{ orderId: 'o1', sku: 'a', qty: 1 }, { orderId: 'o1', sku: 'b', qty: 2 }] }, { args: [[]], expect: [] }, { args: [[{ orderId: 'o1', items: [] }, { orderId: 'o2', items: [{ sku: 'z', qty: 3 }] }]], expect: [{"orderId":"o2","sku":"z","qty":3}], label: "an order with no items" }], sol: 'export function orderLines(orders) {\n  return orders.flatMap((o) => o.items.map((item) => ({ orderId: o.orderId, ...item })));\n}', nudge: "Each item becomes one row that also carries its order id.", hint: 'flatMap over orders; inner map stamps the parent id onto each item.', why: 'Denormalization: each child row gets its parent’s id stamped on (spread after the explicit field would also work — here item has no orderId to clash). Nested-to-flat is how you prep data for tables and CSV exports.' },
        { slug: 'summary-stats', skills: ['data-transformation'], reviewOf: 'arrays-objects/data-shaping/transformations/report-pipeline-challenge', fn: 'orderSummary', desc: 'aggregates order lines `{ totalCents }` into `{ count, totalCents, maxCents }` (zeros for an empty array)', cases: [{ args: [[{ totalCents: 500 }, { totalCents: 1200 }]], expect: { count: 2, totalCents: 1700, maxCents: 1200 } }, { args: [[]], expect: { count: 0, totalCents: 0, maxCents: 0 } }, { args: [[]], expect: {"count":0,"totalCents":0,"maxCents":0}, label: "edge: no lines" }], sol: 'export function orderSummary(lines) {\n  let totalCents = 0;\n  let maxCents = 0;\n  for (const l of lines) {\n    totalCents += l.totalCents;\n    if (l.totalCents > maxCents) maxCents = l.totalCents;\n  }\n  return { count: lines.length, totalCents, maxCents };\n}', nudge: "One pass over the lines can update the count, the total and the maximum.", hint: 'One loop can feed several accumulators at once.', why: 'Aggregation does not require one reduce per statistic: a single pass updates all the accumulators together. count/sum/max in one loop is both faster and — once you read it as "one pass, three facts" — clearer than three chained methods.' },
        { slug: 'normalize-emails', skills: ['data-transformation', 'crud-validation'], fn: 'normalizeEmails', desc: 'maps records `{ email, ... }` to new records with the email trimmed and lower-cased, all other fields preserved', cases: [{ args: [[{ email: '  ADA@X.IO ', name: 'Ada' }]], expect: [{ email: 'ada@x.io', name: 'Ada' }] }, { args: [[]], expect: [] }, { args: [[]], expect: [], label: "edge: no records" }], sol: 'export function normalizeEmails(records) {\n  return records.map((r) => ({ ...r, email: r.email.trim().toLowerCase() }));\n}', nudge: "Each record keeps its fields; only email is trimmed and lower-cased.", hint: 'Spread the record, override just email.', why: 'Cleaning on the way in: spread-and-override normalizes one field without disturbing the rest. Normalizing emails before comparing or storing prevents the duplicate-account-with-different-casing bug.' },
        { slug: 'label-bands', fn: 'priceBands', desc: "maps products `{ name, cents }` to `{ name, band }` where band is `'budget'` below 1000, `'mid'` from 1000 to 4999, `'premium'` at 5000+", cases: [{ args: [[{ name: 'pen', cents: 250 }, { name: 'bag', cents: 4999 }, { name: 'watch', cents: 5000 }]], expect: [{ name: 'pen', band: 'budget' }, { name: 'bag', band: 'mid' }, { name: 'watch', band: 'premium' }] }, { args: [[]], expect: [] }, { args: [[{ name: 'a', cents: 999 }, { name: 'b', cents: 1000 }]], expect: [{"name":"a","band":"budget"},{"name":"b","band":"mid"}], label: "band boundaries" }], sol: "export function priceBands(products) {\n  return products.map((p) => {\n    let band;\n    if (p.cents < 1000) band = 'budget';\n    else if (p.cents < 5000) band = 'mid';\n    else band = 'premium';\n    return { name: p.name, band };\n  });\n}", nudge: "Decide the band from cents, then build the new object.", hint: 'Classify inside the map callback, then build the projection.', why: 'Transformations can embed logic: the map callback runs a threshold chain per row and emits a projected object carrying the computed label. Bucketing continuous values into named bands is standard prep for display and grouping.' },
        { slug: 'top-n', skills: ['data-transformation'], fn: 'topScorers', desc: 'returns the `n` highest-scoring names from records `{ name, score }`, highest first (args: records, n); do not mutate the input', cases: [{ args: [[{ name: 'a', score: 10 }, { name: 'b', score: 30 }, { name: 'c', score: 20 }], 2], expect: ['b', 'c'] }, { args: [[{ name: 'x', score: 1 }], 5], expect: ['x'] }, { args: [[{ name: 'a', score: 5 }], 3], expect: ["a"], label: "n larger than the list" }], sol: 'export function topScorers(records, n) {\n  return [...records]\n    .sort((a, b) => b.score - a.score)\n    .slice(0, n)\n    .map((r) => r.name);\n}', nudge: "Sort a copy by score, highest first, keep n, then take the names.", hint: 'Copy → sort desc → slice n → project names.', why: 'The top-N pipeline: copy (sort mutates), order, truncate, project — in that order, because slicing before sorting takes the wrong rows and projecting before sorting discards the sort key. Leaderboards, "top products", trending lists: all this pipeline.' },
        { slug: 'dedupe-by-id', skills: ['data-transformation'], fn: 'dedupeById', desc: 'removes records with duplicate `id`s, keeping the FIRST occurrence and preserving order (args: records)', cases: [{ args: [[{ id: 1, v: 'a' }, { id: 2, v: 'b' }, { id: 1, v: 'c' }]], expect: [{ id: 1, v: 'a' }, { id: 2, v: 'b' }] }, { args: [[]], expect: [] }, { args: [[]], expect: [], label: "edge: no records" }], sol: 'export function dedupeById(records) {\n  const seen = {};\n  const out = [];\n  for (const r of records) {\n    if (!seen[r.id]) {\n      seen[r.id] = true;\n      out.push(r);\n    }\n  }\n  return out;\n}', nudge: "Remember the ids you have kept and skip any repeat.", hint: 'A seen-set guards the push; Set-spread cannot dedupe objects.', why: 'Objects defeat the Set-spread trick (identity comparison), so dedupe goes key-based: a seen lookup remembers processed ids and gates the output push. Merging API pages that overlap at the boundary needs exactly this.' },
        { slug: 'split-by-predicate', skills: ['data-transformation'], fn: 'partitionByStock', desc: 'splits products `{ name, stock }` into `{ inStock, soldOut }` — two arrays of names, by stock > 0', cases: [{ args: [[{ name: 'pen', stock: 3 }, { name: 'ink', stock: 0 }]], expect: { inStock: ['pen'], soldOut: ['ink'] } }, { args: [[]], expect: { inStock: [], soldOut: [] } }, { args: [[{ name: 'a', stock: 0 }, { name: 'b', stock: 0 }]], expect: {"inStock":[],"soldOut":["a","b"]}, label: "everything sold out" }], sol: 'export function partitionByStock(products) {\n  const inStock = [];\n  const soldOut = [];\n  for (const p of products) {\n    (p.stock > 0 ? inStock : soldOut).push(p.name);\n  }\n  return { inStock, soldOut };\n}', nudge: "Each product name goes into exactly one of the two lists.", hint: 'One pass; the ternary picks which array receives the push.', why: 'Partition: both halves in one pass, with the ternary selecting the destination array (two filters would also work — at two scans). Splitting a list into shown/hidden, valid/invalid, paid/unpaid is a daily occurrence.' },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'csv-rows',
      skills: ['data-transformation'],
      title: 'Records to CSV lines',
      prompt: code`
        Export \`toCsv(records, columns)\` where \`columns\` is an array of key names.
        Return an array of strings: first a header line of the column names joined by commas, then one line per record with the column values joined by commas (missing values become empty strings).
        \`toCsv([{a:1,b:2}], ['a','b'])\` → \`['a,b', '1,2']\`
      `,
      fn: 'toCsv',
      cases: [
        { args: [[{ a: 1, b: 2 }], ['a', 'b']], expect: ['a,b', '1,2'] },
        { args: [[{ a: 1 }], ['a', 'b']], expect: ['a,b', '1,'] },
        { args: [[], ['x']], expect: ['x'] },
      ],
      difficulty: 2,
      starter: 'export function toCsv(records, columns) {\n  // your code here\n}\n',
      solution: code`
        export function toCsv(records, columns) {
          const header = columns.join(',');
          const lines = records.map((r) => columns.map((c) => r[c] ?? '').join(','));
          return [header, ...lines];
        }
      `,
      hints: [
        'The header is just columns joined.',
        'Each row: map the COLUMNS (not the record keys) so order and gaps are controlled.',
      ],
      explanation:
        'The inner map runs over `columns`, not Object.keys(record) — that single choice guarantees column order, includes empty cells for missing keys (`?? \'\'`), and ignores extra fields. Driving output shape from a spec list rather than from the data is a transferable reporting pattern.',
    }),
    fnEx({
      slug: 'paginate',
      skills: ['pagination', 'data-transformation'],
      title: 'Paginate records',
      prompt: code`
        Export \`paginate(records, page, perPage)\` (page is 1-based) returning
        \`{ items, page, totalPages }\` where totalPages is \`Math.ceil(records.length / perPage)\` (minimum 1).
        Pages beyond the end return an empty items array.
      `,
      fn: 'paginate',
      cases: [
        { args: [['a', 'b', 'c', 'd', 'e'], 2, 2], expect: { items: ['c', 'd'], page: 2, totalPages: 3 } },
        { args: [['a'], 1, 10], expect: { items: ['a'], page: 1, totalPages: 1 } },
        { args: [[], 1, 5], expect: { items: [], page: 1, totalPages: 1 } },
        { args: [['a', 'b'], 9, 2], expect: { items: [], page: 9, totalPages: 1 } },
      ],
      difficulty: 2,
      starter: 'export function paginate(records, page, perPage) {\n  // your code here\n}\n',
      solution: code`
        export function paginate(records, page, perPage) {
          const start = (page - 1) * perPage;
          return {
            items: records.slice(start, start + perPage),
            page,
            totalPages: Math.max(1, Math.ceil(records.length / perPage)),
          };
        }
      `,
      hints: [
        'start index: (page - 1) × perPage — the 1-based to 0-based shift.',
        'slice past the end harmlessly yields [].',
        'Math.max(1, ...) keeps totalPages sensible for empty data.',
      ],
      explanation:
        'The (page − 1) × perPage conversion between human 1-based pages and 0-based indexes is where most pagination bugs live. slice forgives out-of-range pages with an empty result, and the Math.max floor means even an empty collection reports page 1 of 1 — UI code downstream appreciates never seeing page 1 of 0.',
    }),
    codeEx({
      slug: 'report-pipeline-challenge',
      skills: ['data-transformation'],
      title: 'Challenge: sales report',
      prompt: code`
        Export \`salesReport(sales)\` where each sale is \`{ region, product, cents }\`.
        Return an array of per-region summaries, one object per distinct region:
        \`{ region, totalCents, saleCount, topProduct }\`
        - topProduct: the product with the highest cents-sum WITHIN that region (ties: alphabetically first product wins)
        - the result array sorted by totalCents descending (ties: region ascending alphabetically)
      `,
      difficulty: 3,
      starter: 'export function salesReport(sales) {\n  // your code here\n}\n',
      solution: code`
        export function salesReport(sales) {
          const regions = {};
          for (const s of sales) {
            if (!regions[s.region]) {
              regions[s.region] = { totalCents: 0, saleCount: 0, byProduct: {} };
            }
            const r = regions[s.region];
            r.totalCents += s.cents;
            r.saleCount += 1;
            r.byProduct[s.product] = (r.byProduct[s.product] ?? 0) + s.cents;
          }
          return Object.entries(regions)
            .map(([region, r]) => {
              const top = Object.entries(r.byProduct).sort(
                (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
              )[0];
              return {
                region,
                totalCents: r.totalCents,
                saleCount: r.saleCount,
                topProduct: top[0],
              };
            })
            .sort((a, b) => b.totalCents - a.totalCents || a.region.localeCompare(b.region));
        }
      `,
      tests: [
        { name: 'two regions summarized and ordered', code: "assert.equal(typeof mod.salesReport, 'function', 'export salesReport'); assert.deepStrictEqual(mod.salesReport([{ region: 'east', product: 'pen', cents: 100 }, { region: 'west', product: 'mug', cents: 900 }, { region: 'east', product: 'pen', cents: 200 }, { region: 'east', product: 'ink', cents: 250 }]), [{ region: 'west', totalCents: 900, saleCount: 1, topProduct: 'mug' }, { region: 'east', totalCents: 550, saleCount: 3, topProduct: 'pen' }]);" },
        { name: 'top product tie → alphabetical', code: "assert.equal(mod.salesReport([{ region: 'n', product: 'zeta', cents: 100 }, { region: 'n', product: 'alpha', cents: 100 }])[0].topProduct, 'alpha');" },
        { name: 'region total tie → region ascending', code: "assert.deepStrictEqual(mod.salesReport([{ region: 'b', product: 'x', cents: 100 }, { region: 'a', product: 'x', cents: 100 }]).map((r) => r.region), ['a', 'b']);" },
        { name: 'empty sales', code: 'assert.deepStrictEqual(mod.salesReport([]), []);' },
      ],
      hints: [
        'Phase 1: accumulate per region — totals, counts, and a nested per-product sum object.',
        'Phase 2: entries → map each region to its summary, picking topProduct from the nested sums.',
        'Both orderings use the comparator-chain trick: primary || tiebreak.',
      ],
      explanation:
        'A genuine report pipeline: one accumulation pass builds nested state (per-region totals plus a per-product sub-tally), then an entries→map→sort pass shapes it for presentation. Both the topProduct pick and the final ordering reuse the `primary || tiebreak` comparator chain. Nested grouping like this — group, then aggregate within each group — is the shape of virtually every analytics endpoint.',
    }),
  ]
);

// ---------- Lesson: immutability patterns ----------

const immutabilityLesson = lesson(
  'immutability-patterns',
  'Update Without Mutating (the React Prerequisite)',
  `
## Why copies?

Frameworks like React detect change by comparing references: \`oldState === newState\`. Mutate the object and the reference never changes — the UI doesn't update. The discipline: **treat data as read-only; every update builds a new value.** You already hold all the tools; this lesson drills the standard recipes.

### The recipes

\`\`\`js
// object: change a field
const updated = { ...user, name: 'Grace' };

// object: remove a field
const { password, ...safe } = user;

// array: add
const added = [...todos, newTodo];

// array: remove by predicate
const removed = todos.filter((t) => t.id !== targetId);

// array: update ONE element (the big one)
const toggled = todos.map((t) =>
  t.id === targetId ? { ...t, done: !t.done } : t
);
\`\`\`

The update-one-element recipe deserves a walk-through: map visits every element; the ternary leaves non-matching elements **as-is** (same reference — cheap and correct) and builds a changed copy only for the match. The result is a new array where one element is new and the rest are shared.

### Nested updates: copy every level you change

\`\`\`js
const next = {
  ...state,
  settings: { ...state.settings, theme: 'dark' },
};
\`\`\`

Spread copies one level, so each level between the root and the changed field needs its own spread. \`next.user\` (untouched branch) is shared with \`state.user\` — sharing unchanged branches is a feature, not a bug.

### Common mistakes

- \`arr.push/splice/sort\` or \`obj.field =\` on state — mutation.
- Copying only the top level and mutating a nested object through it.
- Deep-cloning everything "to be safe" — wasteful; copy only the changed path.
`,
  [
    quiz({
      slug: 'quiz-why-immutable',
      prompt:
        'React re-renders when `newState !== oldState` (reference check). Why does `state.count++; setState(state)` fail to update the UI?',
      options: [
        'count is read-only in React',
        'The reference is unchanged, so the equality check sees "no change"',
        '++ is not allowed on state fields',
        'setState must receive a function',
      ],
      answer: 1,
      explanation:
        'Mutation changes contents, not identity: the object passed back IS the old object, so `newState === oldState` and the framework concludes nothing happened. A new object — { ...state, count: state.count + 1 } — changes the reference and triggers the render.',
    }),
    quiz({
      slug: 'quiz-which-mutates',
      prompt: 'Which of these does NOT mutate the array it is called on?',
      options: ['`push`', '`sort`', '`splice`', '`filter`'],
      answer: 3,
      explanation:
        'filter builds a new array of the keepers; the original is untouched. push, sort and splice all modify in place — the mutators to avoid (or to call only on a fresh copy) when working immutably.',
    }),
    outputEx({
      slug: 'output-shared-branches',
      code: code`
        const state = { user: { name: 'Ada' }, settings: { theme: 'light' } };
        const next = { ...state, settings: { ...state.settings, theme: 'dark' } };
        console.log(next.settings.theme);
        console.log(state.settings.theme);
        console.log(next.user === state.user);
        console.log(next.settings === state.settings);
      `,
      difficulty: 2,
      hints: ['Which branch was spread (copied) and which was merely referenced?'],
      explanation:
        'The settings branch was rebuilt (new object, theme dark; old keeps light; references differ → false). The user branch was NOT on the changed path, so it rides along by reference (true). Copy the changed path, share the rest — structural sharing in four lines.',
    }),
    ...variants(
      [
        { slug: 'set-field-immutable', skills: ['immutability'], fn: 'setField', desc: 'returns a new object: `obj` with `field` (a fixed key passed as a string) set to `value` (args: obj, field, value); input untouched', cases: [{ args: [{ a: 1 }, 'b', 2], expect: { a: 1, b: 2 } }, { args: [{ a: 1 }, 'a', 9], expect: { a: 9 } }, { args: [{ a: 1 }, 'a', 0], expect: {"a":0}, label: "overwrite with a falsy value" }], sol: 'export function setField(obj, field, value) {\n  return { ...obj, [field]: value };\n}', nudge: "Build a new object with field set to value; the input stays the same.", hint: 'Spread + computed key.', why: 'The fundamental immutable write: copy everything, override one computed key. Every state-management library’s "set" is this line with bookkeeping around it.' },
        { slug: 'remove-field-immutable', skills: ['immutability'], fn: 'dropField', desc: 'returns a new object without `field` (args: obj, field) — use destructuring with a COMPUTED key: `const { [field]: _, ...rest } = obj`', cases: [{ args: [{ a: 1, b: 2 }, 'a'], expect: { b: 2 } }, { args: [{ a: 1 }, 'zz'], expect: { a: 1 } }, { args: [{ a: 1 }, 'zzz'], expect: {"a":1}, label: "missing field" }], sol: 'export function dropField(obj, field) {\n  const { [field]: removed, ...rest } = obj;\n  return rest;\n}', nudge: "Destructuring can pull a property out by a computed name and keep the rest.", hint: 'Computed keys work in destructuring patterns too.', why: 'The computed-key pattern `{ [field]: removed, ...rest }` extracts a dynamically-named property; `rest` is the object without it. Dropping an absent field just copies — no error, no phantom key.' },
        { slug: 'add-item-immutable', skills: ['immutability'], fn: 'addTodo', desc: 'returns a new array with `{ id, text, done: false }` appended to `todos` (args: todos, id, text); input untouched', cases: [{ args: [[{ id: 1, text: 'a', done: true }], 2, 'b'], expect: [{ id: 1, text: 'a', done: true }, { id: 2, text: 'b', done: false }] }, { args: [[], 1, 'first'], expect: [{ id: 1, text: 'first', done: false }] }, { args: [[], 1, ''], expect: [{"id":1,"text":"","done":false}], label: "first todo with empty text" }], sol: 'export function addTodo(todos, id, text) {\n  return [...todos, { id, text, done: false }];\n}', nudge: "Build a new array with the old todos followed by the new one.", hint: 'Spread the old list; the new object literal goes last.', why: 'Immutable append with the new record built inline — property shorthand for id and text, a fixed default for done. The old array is never touched, so undo/redo and change detection keep working.' },
        { slug: 'remove-item-immutable', skills: ['immutability'], fn: 'removeTodo', desc: 'returns a new array without the todo whose `id` matches (args: todos, id); other elements keep their identity', cases: [{ args: [[{ id: 1 }, { id: 2 }], 1], expect: [{ id: 2 }] }, { args: [[{ id: 1 }], 9], expect: [{ id: 1 }] }, { args: [[{ id: 1 }, { id: 2 }], 9], expect: [{"id":1},{"id":2}], label: "no matching id" }], sol: 'export function removeTodo(todos, id) {\n  return todos.filter((t) => t.id !== id);\n}', nudge: "Keep every todo except the one with the matching id.", hint: 'filter with !== keeps everything except the target.', why: 'filter IS immutable removal: survivors pass through by reference (cheap), the match is simply absent from the new array. A no-match id removes nothing and still returns a fresh array.' },
        { slug: 'toggle-item-immutable', skills: ['immutability'], reviewOf: 'arrays-objects/data-shaping/immutability-patterns/reducer-challenge', fn: 'toggleTodo', desc: 'returns a new array where the todo with matching `id` has `done` flipped, everything else untouched (args: todos, id)', cases: [{ args: [[{ id: 1, done: false }, { id: 2, done: false }], 1], expect: [{ id: 1, done: true }, { id: 2, done: false }] }, { args: [[{ id: 1, done: true }], 1], expect: [{ id: 1, done: false }] }, { args: [[{ id: 1, done: true }], 1], expect: [{"id":1,"done":false}], label: "done goes back to false" }], sol: 'export function toggleTodo(todos, id) {\n  return todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t));\n}', nudge: "Only the matching todo changes, and it becomes a new object.", hint: 'map + ternary: copy-with-change for the match, pass-through otherwise.', why: 'THE recipe: map visits all, the ternary rebuilds only the match ({ ...t, done: !t.done }) and returns every other element unchanged — same reference. One new array, one new element, maximal sharing.' },
        { slug: 'update-where', skills: ['immutability'], fn: 'renameUser', desc: 'returns a new array of users `{ id, name }` where the user with matching `id` gets `name` replaced by `newName` (args: users, id, newName)', cases: [{ args: [[{ id: 1, name: 'Ada' }, { id: 2, name: 'Bob' }], 2, 'Robert'], expect: [{ id: 1, name: 'Ada' }, { id: 2, name: 'Robert' }] }, { args: [[], 1, 'x'], expect: [] }, { args: [[{ id: 1, name: 'Ada' }], 9, 'X'], expect: [{"id":1,"name":"Ada"}], label: "no matching id" }], sol: 'export function renameUser(users, id, newName) {\n  return users.map((u) => (u.id === id ? { ...u, name: newName } : u));\n}', nudge: "Only the matching user changes, and it becomes a new object.", hint: 'Same map-ternary recipe, different field.', why: 'toggleTodo with the change swapped: the recipe is field-agnostic. Once map-ternary-spread is muscle memory, every "update record X in list" task is a fill-in-the-blanks exercise.' },
        { slug: 'increment-nested', skills: ['immutability'], fn: 'incrementStat', desc: 'given state `{ stats: { clicks, views }, ...other }`, returns a new state with `stats[statName]` incremented by 1 (args: state, statName); copy only the changed path', cases: [{ args: [{ stats: { clicks: 1, views: 5 }, user: 'ada' }, 'clicks'], expect: { stats: { clicks: 2, views: 5 }, user: 'ada' } }, { args: [{ stats: { clicks: 0 } }, 'clicks'], expect: { stats: { clicks: 1 } } }, { args: [{ stats: { clicks: 0, views: 0 }, user: 'x' }, 'views'], expect: {"stats":{"clicks":0,"views":1},"user":"x"}, label: "the other stat" }], sol: 'export function incrementStat(state, statName) {\n  return {\n    ...state,\n    stats: { ...state.stats, [statName]: state.stats[statName] + 1 },\n  };\n}', nudge: "Copy the state and the stats object, and add 1 to the named stat.", hint: 'Two spreads: the root and the stats branch; computed key inside.', why: 'A two-level immutable update: each level on the path to the change gets its own spread, the computed key targets the stat, and untouched siblings (views, user) are carried by the spreads. Count the spreads: exactly as many as levels changed — no more.' },
        { slug: 'update-all-immutable', skills: ['immutability'], fn: 'markAllDone', desc: 'returns a new array where EVERY todo `{ id, done }` gets `done: true` — new objects for all elements, input untouched', cases: [{ args: [[{ id: 1, done: false }, { id: 2, done: true }]], expect: [{ id: 1, done: true }, { id: 2, done: true }] }, { args: [[]], expect: [] }, { args: [[]], expect: [], label: "edge: no todos" }], sol: 'export function markAllDone(todos) {\n  return todos.map((t) => ({ ...t, done: true }));\n}', nudge: "Every todo becomes a new object with done set to true.", hint: 'map with spread-override — no ternary needed when all change.', why: 'When every element changes, the ternary drops away: map plus spread-override rebuilds each one. "Mark all read", "select all", "archive all" — the bulk version of the single-item recipe.' },
        { slug: 'strip-field-all', skills: ['immutability'], fn: 'stripPasswords', desc: 'returns a new array of users with the `password` property removed from each (rest destructuring in the callback), inputs untouched', cases: [{ args: [[{ user: 'ada', password: 'x' }, { user: 'bob', password: 'y' }]], expect: [{ user: 'ada' }, { user: 'bob' }] }, { args: [[]], expect: [] }, { args: [[{ user: 'x' }]], expect: [{"user":"x"}], label: "no password field" }], sol: 'export function stripPasswords(users) {\n  return users.map(({ password, ...rest }) => rest);\n}', nudge: "Each user becomes a new object without the password.", hint: 'Destructure password away right in the parameter.', why: 'The immutable field-removal recipe mapped over a list, with the destructuring done in the callback’s parameter — password is bound (and ignored) and rest is the clean copy. Sanitizing a collection before res.json(...) is this one-liner.' },
        { slug: 'swap-immutable', fn: 'swapItems', desc: 'returns a new array with the elements at indexes `i` and `j` exchanged (args: arr, i, j); input untouched', cases: [{ args: [['a', 'b', 'c'], 0, 2], expect: ['c', 'b', 'a'] }, { args: [['x', 'y'], 0, 1], expect: ['y', 'x'] }, { args: [['a', 'b'], 1, 1], expect: ["a","b"], label: "swap with itself" }], sol: 'export function swapItems(arr, i, j) {\n  const copy = [...arr];\n  [copy[i], copy[j]] = [copy[j], copy[i]];\n  return copy;\n}', nudge: "Swap the two positions in a copy, not in the input.", hint: 'Copy first, then the destructuring swap on the copy.', why: 'Copy-then-mutate-the-copy is a legitimate immutable strategy: the spread isolates the caller’s array, after which in-place tricks (the destructuring swap) are safe. Reordering items in a drag-and-drop list uses this shape.' },
        { slug: 'append-nested-list', skills: ['immutability'], fn: 'addTag', desc: 'given state `{ tags: [...], ...other }`, returns a new state with `tag` appended to tags — but UNCHANGED (same object is fine) if the tag is already present (args: state, tag)', cases: [{ args: [{ tags: ['a'], name: 'x' }, 'b'], expect: { tags: ['a', 'b'], name: 'x' } }, { args: [{ tags: ['a'] }, 'a'], expect: { tags: ['a'] } }, { args: [{ tags: ['a'], name: 'x' }, 'a'], expect: {"tags":["a"],"name":"x"}, label: "the tag is already there" }], sol: 'export function addTag(state, tag) {\n  if (state.tags.includes(tag)) return state;\n  return { ...state, tags: [...state.tags, tag] };\n}', nudge: "If the tag is already there return the state unchanged; otherwise copy both levels.", hint: 'Guard with includes; otherwise spread both levels.', why: 'Two ideas at once: a no-op returns the ORIGINAL state (cheap, and frameworks skip re-rendering), and a real change copies both the root and the array level. Spread the object, spread the array — the list is part of the changed path.' },
        { slug: 'insert-sorted-immutable', fn: 'insertSorted', desc: 'returns a new array with `n` inserted into an already-ascending array of numbers at its correct position (args: sorted, n); input untouched', cases: [{ args: [[1, 3, 5], 4], expect: [1, 3, 4, 5] }, { args: [[], 7], expect: [7] }, { args: [[2, 4], 1], expect: [1, 2, 4] }, { args: [[2, 4], 9], expect: [2, 4, 9] }], sol: 'export function insertSorted(sorted, n) {\n  const i = sorted.findIndex((x) => x > n);\n  if (i === -1) return [...sorted, n];\n  return [...sorted.slice(0, i), n, ...sorted.slice(i)];\n}', nudge: "Find where n belongs, then build a new array with n placed there.", hint: 'findIndex locates the first larger element; -1 means append.', why: 'findIndex finds the insertion point (first element greater than n); the two-slice sandwich from insertAt places the value there. The -1 branch (nothing larger) appends. Keeping a list sorted on insert beats re-sorting the world each time.' },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'identity-preservation',
      skills: ['immutability'],
      title: 'Prove the sharing',
      prompt: code`
        Export \`markDone(todos, id)\` returning a new array where the matching todo gets \`done: true\`.
        The tests verify THREE identity facts: the array is new, the changed element is new, and UNCHANGED elements are the very same objects as before.
      `,
      difficulty: 2,
      starter: 'export function markDone(todos, id) {\n  // your code here\n}\n',
      solution: code`
        export function markDone(todos, id) {
          return todos.map((t) => (t.id === id ? { ...t, done: true } : t));
        }
      `,
      tests: [
        { name: 'marks the match', code: "assert.equal(typeof mod.markDone, 'function', 'export markDone'); assert.deepStrictEqual(mod.markDone([{ id: 1, done: false }], 1), [{ id: 1, done: true }]);" },
        { name: 'returns a new array', code: 'const input = [{ id: 1, done: false }]; assert.notStrictEqual(mod.markDone(input, 1), input);' },
        { name: 'unchanged elements keep identity', code: 'const a = { id: 1, done: false }; const b = { id: 2, done: false }; const out = mod.markDone([a, b], 1); assert.strictEqual(out[1], b); assert.notStrictEqual(out[0], a);' },
        { name: 'input not mutated', code: 'const a = { id: 1, done: false }; mod.markDone([a], 1); assert.strictEqual(a.done, false);' },
      ],
      hints: [
        'The map-ternary recipe does all three automatically.',
        'Deep-cloning everything would FAIL the identity test on unchanged elements.',
      ],
      explanation:
        'The identity tests pin down what "immutable update" precisely means: new array (change detectable), new changed element, SAME untouched elements (so memoized children skip re-rendering). A deep clone would pass the value tests but fail the sharing test — over-copying is a real performance bug, not just a style issue.',
    }),
    fnEx({
      slug: 'immutable-reverse',
      skills: ['immutability'],
      title: 'Non-mutating reverse and sort',
      prompt:
        'Export `newestFirst(posts)` where posts are `{ title, day }` (day: number). Return a NEW array sorted by day descending without mutating the input.',
      fn: 'newestFirst',
      cases: [
        { args: [[{ title: 'a', day: 1 }, { title: 'b', day: 5 }]], expect: [{ title: 'b', day: 5 }, { title: 'a', day: 1 }] },
        { args: [[]], expect: [] },
        { args: [[{ title: 'a', day: 10 }, { title: 'b', day: 9 }, { title: 'c', day: 100 }]], expect: [{"title":"c","day":100},{"title":"a","day":10},{"title":"b","day":9}], label: "numeric, not text, order" },
      ],
      difficulty: 2,
      starter: 'export function newestFirst(posts) {\n  // your code here\n}\n',
      solution: 'export function newestFirst(posts) {\n  return [...posts].sort((a, b) => b.day - a.day);\n}',
      hints: ["Sort a copy by day, largest first.", 'Copy before sorting — sort mutates its receiver.'],
      explanation:
        'sort is on the mutators list, so immutable code always gives it a fresh copy to chew on: `[...posts].sort(...)`. (The newer `posts.toSorted(...)` does copy+sort in one call.) Forgetting the spread here is the single most common immutability slip in review.',
    }),
    codeEx({
      slug: 'reducer-challenge',
      skills: ['immutability', 'reducers'],
      title: 'Challenge: cart reducer',
      prompt: code`
        Export \`cartReducer(state, action)\` — a pure function over \`{ items: [{ sku, qty }], coupon: string|null }\`:
        - \`{ type: 'add', sku }\`: if the sku exists, increment its qty (immutably); else append \`{ sku, qty: 1 }\`
        - \`{ type: 'remove', sku }\`: remove the item entirely
        - \`{ type: 'setCoupon', code }\`: set coupon to \`code\`
        - \`{ type: 'clear' }\`: return \`{ items: [], coupon: null }\`
        - unknown type: return \`state\` UNCHANGED (same reference!)
        Never mutate \`state\` or anything inside it.
      `,
      difficulty: 3,
      starter: 'export function cartReducer(state, action) {\n  // your code here\n}\n',
      solution: code`
        export function cartReducer(state, action) {
          switch (action.type) {
            case 'add': {
              const exists = state.items.some((i) => i.sku === action.sku);
              const items = exists
                ? state.items.map((i) =>
                    i.sku === action.sku ? { ...i, qty: i.qty + 1 } : i
                  )
                : [...state.items, { sku: action.sku, qty: 1 }];
              return { ...state, items };
            }
            case 'remove':
              return { ...state, items: state.items.filter((i) => i.sku !== action.sku) };
            case 'setCoupon':
              return { ...state, coupon: action.code };
            case 'clear':
              return { items: [], coupon: null };
            default:
              return state;
          }
        }
      `,
      tests: [
        { name: 'add new sku', code: "assert.equal(typeof mod.cartReducer, 'function', 'export cartReducer'); assert.deepStrictEqual(mod.cartReducer({ items: [], coupon: null }, { type: 'add', sku: 'a' }), { items: [{ sku: 'a', qty: 1 }], coupon: null });" },
        { name: 'add existing increments', code: "assert.deepStrictEqual(mod.cartReducer({ items: [{ sku: 'a', qty: 1 }], coupon: null }, { type: 'add', sku: 'a' }), { items: [{ sku: 'a', qty: 2 }], coupon: null });" },
        { name: 'remove drops the item', code: "assert.deepStrictEqual(mod.cartReducer({ items: [{ sku: 'a', qty: 1 }, { sku: 'b', qty: 1 }], coupon: null }, { type: 'remove', sku: 'a' }), { items: [{ sku: 'b', qty: 1 }], coupon: null });" },
        { name: 'setCoupon', code: "assert.equal(mod.cartReducer({ items: [], coupon: null }, { type: 'setCoupon', code: 'SAVE10' }).coupon, 'SAVE10');" },
        { name: 'clear resets', code: "assert.deepStrictEqual(mod.cartReducer({ items: [{ sku: 'a', qty: 3 }], coupon: 'X' }, { type: 'clear' }), { items: [], coupon: null });" },
        { name: 'unknown type returns same reference', code: "const s = { items: [], coupon: null }; assert.strictEqual(mod.cartReducer(s, { type: 'woof' }), s);" },
        { name: 'input state never mutated', code: "const s = { items: [{ sku: 'a', qty: 1 }], coupon: null }; mod.cartReducer(s, { type: 'add', sku: 'a' }); assert.equal(s.items[0].qty, 1);" },
      ],
      hints: [
        'One switch, every branch returning a NEW state built with the recipes.',
        'add has two sub-cases: some() to decide increment-vs-append.',
        'Unknown actions return state itself — not a copy. Why does that matter to a framework?',
      ],
      explanation:
        'This is the exact contract of a Redux/useReducer reducer: pure, immutable, and — the subtle requirement — returning the SAME reference for no-op actions, so the framework can skip re-rendering entirely. Every branch composes recipes you drilled: map-ternary increment, filter removal, spread override, and the some() existence check choosing between update and append.',
    }),
    toggleSuite,
  ]
);

// ---------- Lesson: nested data ----------

const nestedDataLesson = lesson(
  'nested-data',
  'Safe Access (?.) and Nested Updates',
  `
## Reaching into deep structures

Real payloads nest: a user has a profile, the profile has an address, maybe. Chain property access on a missing branch and you crash:

\`\`\`js
user.profile.address.city   // TypeError if profile is undefined!
\`\`\`

**Optional chaining** (\`?.\`) short-circuits: if the value before \`?.\` is \`null\` or \`undefined\`, the whole expression evaluates to \`undefined\` instead of throwing.

\`\`\`js
user?.profile?.address?.city          // undefined when any link is missing
user?.profile?.address?.city ?? 'n/a' // with a default
order.items?.[0]                       // optional INDEX access
callback?.()                           // optional CALL
\`\`\`

Line by line: each \`?.\` guards one link. Pair with \`??\` for a fallback. The bracket and call forms (\`?.[\`, \`?.(\`) guard indexing and invocation the same way. Use \`?.\` where absence is **legitimate**; if the data must exist, let the crash point at the bug instead of hiding it.

### Worked example: nested immutable update

Update \`city\` three levels down — one spread per level on the path:

\`\`\`js
function withCity(user, city) {
  return {
    ...user,                                  // level 0 copy
    profile: {
      ...user.profile,                        // level 1 copy
      address: { ...user.profile.address, city },  // level 2 copy + change
    },
  };
}
\`\`\`

Reading it from the inside out: the address object is rebuilt with the new city; the profile is rebuilt to hold the new address; the user is rebuilt to hold the new profile. Everything OFF the path (other profile fields, other user fields) rides along by reference.

### Common mistakes

- \`a?.b.c\` — the \`?.\` guards only the link it is attached to; \`c\` still throws if \`b\` is missing.
- Sprinkling \`?.\` everywhere, silencing real bugs.
- Forgetting the middle spread in a nested update — the inner change then mutates shared state.
`,
  [
    quiz({
      slug: 'quiz-optional-chain-scope',
      prompt:
        'Given `const o = { a: {} };` which expression throws?',
      options: [
        '`o?.a?.b?.c`',
        '`o.a?.b?.c`',
        '`o.a.b?.c`',
        '`o.a?.b.c`',
      ],
      answer: 3,
      explanation:
        'Each ?. guards only its own link. In `o.a?.b.c`, the guard sits on reading b (fine — a exists), but then `.c` is a PLAIN access on `o.a.b`, which is undefined → TypeError. Option C survives because ?.c guards the read on the undefined b. Guard every link that can be absent.',
    }),
    outputEx({
      slug: 'output-optional-chain',
      code: code`
        const users = [
          { name: 'Ada', pet: { name: 'Rex' } },
          { name: 'Bob' },
        ];
        console.log(users[0].pet?.name);
        console.log(users[1].pet?.name);
        console.log(users[1].pet?.name ?? 'no pet');
        console.log(users[2]?.name ?? 'no user');
      `,
      explanation:
        "Ada's pet resolves normally ('Rex'). Bob has no pet: ?. turns the access into undefined instead of a crash, and ?? upgrades that to 'no pet'. The last line guards a missing ARRAY element the same way — users[2] is undefined, so ?.name short-circuits.",
    }),
    ...variants(
      [
        { slug: 'safe-city', skills: ['crud-validation'], fn: 'cityOf', desc: "returns `user.address.city`, or `'unknown'` when user, address, or city is missing (args: user — may be null)", cases: [{ args: [{ address: { city: 'Oslo' } }], expect: 'Oslo' }, { args: [{}], expect: 'unknown' }, { args: [null], expect: 'unknown' }], sol: "export function cityOf(user) {\n  return user?.address?.city ?? 'unknown';\n}", nudge: "Any missing link in the chain leads to the answer unknown.", hint: 'Guard both links, default with ??.', why: 'Each ?. protects one hop (user may be null, address may be absent) and ?? converts the undefined that escapes into the required default. One expression, three failure modes handled.' },
        { slug: 'safe-first-item', skills: ['crud-validation'], reviewOf: 'arrays-objects/data-shaping/nested-data/api-response-challenge', fn: 'firstItemName', desc: 'returns `order.items[0].name`, or `null` for a missing/empty items array or missing name (args: order)', cases: [{ args: [{ items: [{ name: 'pen' }] }], expect: 'pen' }, { args: [{ items: [] }], expect: null }, { args: [{}], expect: null }], sol: 'export function firstItemName(order) {\n  return order.items?.[0]?.name ?? null;\n}', nudge: "Any missing link, or an empty items array, leads to null.", hint: 'Optional INDEXING is ?.[0].', why: 'The bracket form `?.[0]` guards the index: an empty array yields undefined at [0], and the next ?. stops the .name read. Chained guards turn present-and-full vs missing-or-empty into one safe expression.' },
        { slug: 'safe-call', fn: 'runIfSet', desc: 'calls `handlers.onSave()` if it exists and returns its result; returns `null` when handlers is null or onSave is absent (args: handlers)', cases: [{ args: [null], expect: null }, { args: [{}], expect: null }], extraTests: [{ name: 'calls a real handler and returns its result', code: "assert.equal(mod.runIfSet({ onSave: () => 'saved' }), 'saved'); assert.strictEqual(mod.runIfSet({ onSave: () => 0 }), 0, 'a falsy result is returned as is'); let calls = 0; mod.runIfSet({ onSave: () => { calls++; return 1; } }); assert.equal(calls, 1);" }], sol: 'export function runIfSet(handlers) {\n  return handlers?.onSave?.() ?? null;\n}', nudge: "Call onSave only when handlers and onSave both exist.", hint: 'Optional call: fn?.() — only invokes when fn is non-nullish.', why: '`?.()` invokes only when the callee is non-nullish — the optional-callback pattern replacing `if (handlers && handlers.onSave) handlers.onSave()`. (The cases cover the missing paths; one extra test calls real handlers.)' },
        { slug: 'nested-update-two', skills: ['immutability'], fn: 'setTheme', desc: 'given `{ settings: { theme, ... }, ... }`, returns a NEW state with `settings.theme` set to `theme` (args: state, theme); copy only the path', cases: [{ args: [{ settings: { theme: 'light', size: 14 }, user: 'ada' }, 'dark'], expect: { settings: { theme: 'dark', size: 14 }, user: 'ada' } }, { args: [{ settings: { theme: 'dark', size: 2 }, user: 'x' }, 'light'], expect: {"settings":{"theme":"light","size":2},"user":"x"}, label: "other settings are kept" }, { args: [{ settings: { theme: 'light' } }, 'blue'], expect: {"settings":{"theme":"blue"}}, label: "a different theme" }], sol: 'export function setTheme(state, theme) {\n  return { ...state, settings: { ...state.settings, theme } };\n}', nudge: "Every object on the path to theme needs a new copy.", hint: 'Spread the root, spread settings, override theme.', why: 'The two-level recipe verbatim: one spread per level on the path, shorthand `theme` as the override. `size` and `user` survive via the spreads without being named.' },
        { slug: 'nested-update-three', skills: ['immutability'], reviewOf: 'arrays-objects/data-shaping/nested-data/set-path-challenge', fn: 'setCity', desc: 'given `{ profile: { address: { city, ... }, ... }, ... }`, returns a NEW object with the city replaced (args: user, city); all sibling fields preserved', cases: [{ args: [{ name: 'Ada', profile: { bio: 'x', address: { city: 'Oslo', zip: '0001' } } }, 'Paris'], expect: { name: 'Ada', profile: { bio: 'x', address: { city: 'Paris', zip: '0001' } } } }, { args: [{ name: 'Bo', profile: { age: 3, address: { city: 'X', zip: '1' } } }, 'Y'], expect: {"name":"Bo","profile":{"age":3,"address":{"city":"Y","zip":"1"}}}, label: "siblings at every level are kept" }, { args: [{ profile: { address: { city: '' } } }, 'Z'], expect: {"profile":{"address":{"city":"Z"}}}, label: "an empty city" }], sol: 'export function setCity(user, city) {\n  return {\n    ...user,\n    profile: {\n      ...user.profile,\n      address: { ...user.profile.address, city },\n    },\n  };\n}', nudge: "Every object on the path to city needs a new copy.", hint: 'Three levels changed → three spreads.', why: 'The full pyramid: each level is copied exactly once, from the outside in, and only the city changes. Miss the middle spread and profile would be shared — the inner "copy" would then write into the original. Spread-count equals path-depth: your audit rule.' },
        { slug: 'update-in-list-nested', skills: ['immutability'], fn: 'setItemNote', desc: 'given orders `[{ id, note, ... }]`, returns a new array where the order with matching `id` gets its `note` replaced (args: orders, id, note)', cases: [{ args: [[{ id: 1, note: 'old', sku: 'a' }, { id: 2, note: 'keep', sku: 'b' }], 1, 'new'], expect: [{ id: 1, note: 'new', sku: 'a' }, { id: 2, note: 'keep', sku: 'b' }] }, { args: [[{ id: 1, note: 'a' }, { id: 2, note: 'b' }], 2, ''], expect: [{"id":1,"note":"a"},{"id":2,"note":""}], label: "set an empty note on the second order" }, { args: [[{ id: 1, note: 'a' }], 9, 'x'], expect: [{"id":1,"note":"a"}], label: "no matching order" }], sol: 'export function setItemNote(orders, id, note) {\n  return orders.map((o) => (o.id === id ? { ...o, note } : o));\n}', nudge: "Only the matching order becomes a new object with the new note.", hint: 'The map-ternary recipe from the previous lesson.', why: 'Arrays-of-objects are nesting too: map-ternary handles the array level, spread handles the object level. Most real state updates are exactly this two-layer combination.' },
        { slug: 'safe-length', fn: 'itemCount', desc: 'returns `cart.items.length`, treating a missing/null cart or items as 0 (args: cart)', cases: [{ args: [{ items: ['a', 'b'] }], expect: 2 }, { args: [{}], expect: 0 }, { args: [null], expect: 0 }], sol: 'export function itemCount(cart) {\n  return cart?.items?.length ?? 0;\n}', nudge: "A missing cart or a missing items array both count as 0 items.", hint: 'Chain the guards, default the result.', why: 'length is just another property, so ?. guards it like any other. The ?? 0 at the end means callers can do arithmetic on the result unconditionally — absorb the absence at the boundary, not at every use site.' },
        { slug: 'has-path-check', fn: 'hasDeep', desc: 'returns `true` when `obj.a.b.c` exists and is not nullish, using optional chaining (args: obj — may be null)', cases: [{ args: [{ a: { b: { c: 1 } } }], expect: true }, { args: [{ a: { b: {} } }], expect: false }, { args: [null], expect: false }], sol: 'export function hasDeep(obj) {\n  return obj?.a?.b?.c != null;\n}', nudge: "Follow a, b and c safely, then check the result is not null or undefined.", hint: 'Chain to the leaf, compare against nullish.', why: 'The chained read collapses every missing link to undefined, and `!= null` converts presence into a boolean in one comparison (`!== undefined && !== null` fused). Existence probes before expensive work look exactly like this.' },
        { slug: 'nested-list-update', skills: ['immutability'], fn: 'completeTask', desc: 'given a project `{ name, tasks: [{ id, done }] }`, returns a NEW project where the task with matching `id` has `done: true` (args: project, id); untouched tasks keep identity', cases: [{ args: [{ name: 'p', tasks: [{ id: 1, done: false }, { id: 2, done: false }] }, 2], expect: { name: 'p', tasks: [{ id: 1, done: false }, { id: 2, done: true }] } }, { args: [{ name: 'p', tasks: [{ id: 1, done: false }, { id: 2, done: false }] }, 2], expect: {"name":"p","tasks":[{"id":1,"done":false},{"id":2,"done":true}]}, label: "the second task" }, { args: [{ name: 'q', tasks: [] }, 1], expect: {"name":"q","tasks":[]}, label: "a project without tasks" }], sol: 'export function completeTask(project, id) {\n  return {\n    ...project,\n    tasks: project.tasks.map((t) => (t.id === id ? { ...t, done: true } : t)),\n  };\n}', nudge: "Copy the project, and inside it build a new tasks array with the one task changed.", hint: 'Spread the project; map-ternary the tasks array.', why: 'Object-wrapping-array-of-objects: the root spreads, the array level maps, the element level spreads — each layer uses its own recipe. This three-layer stack is the median complexity of a real state update.' },
        { slug: 'default-nested-settings', skills: ['crud-validation'], fn: 'themeOf', desc: "returns `config.ui.theme` with fallback `'light'`, but returns `'invalid'` when a theme IS present and is not `'light'` or `'dark'` (args: config — any shape, may be null)", cases: [{ args: [{ ui: { theme: 'dark' } }], expect: 'dark' }, { args: [{}], expect: 'light' }, { args: [null], expect: 'light' }, { args: [{ ui: { theme: 'neon' } }], expect: 'invalid' }], sol: "export function themeOf(config) {\n  const theme = config?.ui?.theme ?? 'light';\n  return theme === 'light' || theme === 'dark' ? theme : 'invalid';\n}", nudge: "Missing means light; a theme that is present but not allowed means invalid.", hint: 'Resolve with ?./?? first, validate the resolved value second.', why: 'Read-then-validate in two clear phases: optional chaining answers "what is there (or the default)?", and the allowlist check answers "is it acceptable?". Mixing the phases into one expression obscures both; config readers should do exactly this.' },
      ],
      (p) => {
        const ex = fnEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        });
        if (p.extraTests) ex.tests.push(...p.extraTests);
        return ex;
      }
    ),
    fnEx({
      slug: 'get-path',
      title: 'Generic safe getter',
      prompt:
        "Export `getPath(obj, path, fallback)` where `path` is an array of keys, e.g. `getPath({a:{b:1}}, ['a','b'], 0)` → `1`. Return `fallback` when any link is missing or non-object along the way.",
      fn: 'getPath',
      cases: [
        { args: [{ a: { b: 1 } }, ['a', 'b'], 0], expect: 1 },
        { args: [{ a: {} }, ['a', 'b'], 0], expect: 0 },
        { args: [{}, ['a', 'b', 'c'], 'none'], expect: 'none' },
        { args: [{ a: [{ x: 5 }] }, ['a', 0, 'x'], null], expect: 5 },
      ],
      difficulty: 2,
      starter: 'export function getPath(obj, path, fallback) {\n  // your code here\n}\n',
      solution: code`
        export function getPath(obj, path, fallback) {
          let current = obj;
          for (const key of path) {
            if (current == null) return fallback;
            current = current[key];
          }
          return current ?? fallback;
        }
      `,
      hints: [
        'Walk the path one key at a time, bailing out on nullish.',
        'Numbers in the path index arrays — bracket access handles both.',
        'A final ?? catches a trailing undefined.',
      ],
      explanation:
        'This is ?. implemented by hand: the loop advances one link per key, and the nullish check before each hop is exactly what the operator does. Bracket access unifies object keys and array indexes, so mixed paths like ["a", 0, "x"] work. Utility getters like this (lodash get) predate the operator and still cover dynamic paths it cannot.',
    }),
    codeEx({
      slug: 'set-path-challenge',
      skills: ['immutability'],
      title: 'Generic immutable setter',
      prompt: code`
        Export \`setPath(obj, path, value)\` — the writing twin of getPath: return a NEW object with the value at the key-path replaced, copying every object along the path (plain objects only, path keys always exist).
        \`setPath({a:{b:1},c:2}, ['a','b'], 9)\` → \`{a:{b:9},c:2}\` with the original untouched.
      `,
      difficulty: 3,
      starter: 'export function setPath(obj, path, value) {\n  // recursion or a loop — your choice\n}\n',
      solution: code`
        export function setPath(obj, path, value) {
          if (path.length === 0) return value;
          const [head, ...rest] = path;
          return { ...obj, [head]: setPath(obj[head], rest, value) };
        }
      `,
      tests: [
        { name: 'two-level set', code: "assert.equal(typeof mod.setPath, 'function', 'export setPath'); assert.deepStrictEqual(mod.setPath({ a: { b: 1 }, c: 2 }, ['a', 'b'], 9), { a: { b: 9 }, c: 2 });" },
        { name: 'original untouched', code: "const o = { a: { b: 1 } }; mod.setPath(o, ['a', 'b'], 9); assert.equal(o.a.b, 1);" },
        { name: 'one-level set', code: "assert.deepStrictEqual(mod.setPath({ x: 1 }, ['x'], 2), { x: 2 });" },
        { name: 'three levels deep', code: "assert.deepStrictEqual(mod.setPath({ a: { b: { c: 1 } } }, ['a', 'b', 'c'], 7), { a: { b: { c: 7 } } });" },
        { name: 'siblings preserved at each level', code: "assert.deepStrictEqual(mod.setPath({ a: { b: 1, keep: true }, top: 'yes' }, ['a', 'b'], 2), { a: { b: 2, keep: true }, top: 'yes' });" },
      ],
      hints: [
        'Recursive shape: empty path → return the value itself.',
        'Otherwise: spread this level, and recurse for the [head] key with the rest of the path.',
        'head/rest come from array destructuring: const [head, ...rest] = path.',
      ],
      explanation:
        'The recursion mirrors the spread pyramid exactly: each call copies one level and delegates the remainder of the path, and the empty-path base case bottoms out by returning the new value. Walking it for a 3-key path produces precisely the three nested spreads you wrote by hand in setCity — recursion is how the pattern generalizes to any depth.',
    }),
    codeEx({
      slug: 'api-response-challenge',
      skills: ['crud-validation'],
      title: 'Challenge: resilient API reader',
      prompt: code`
        Export \`summarizeResponse(res)\` for a loosely-shaped API response that MAY look like:
        \`{ data: { user: { name, orders: [{ total }] } }, error: { message } }\`
        — but any branch can be missing, and \`res\` itself can be null.
        Return:
        - \`{ ok: false, message }\` when there is an error message (\`res.error.message\`), using message \`'request failed'\` if error exists but has no message
        - otherwise \`{ ok: true, name, orderCount, grandTotal }\` where name defaults to \`'anonymous'\`, orders default to \`[]\`, and grandTotal sums the \`total\` fields (missing totals count as 0)
      `,
      difficulty: 3,
      starter: 'export function summarizeResponse(res) {\n  // your code here\n}\n',
      solution: code`
        export function summarizeResponse(res) {
          if (res?.error) {
            return { ok: false, message: res.error.message ?? 'request failed' };
          }
          const name = res?.data?.user?.name ?? 'anonymous';
          const orders = res?.data?.user?.orders ?? [];
          const grandTotal = orders.reduce((acc, o) => acc + (o?.total ?? 0), 0);
          return { ok: true, name, orderCount: orders.length, grandTotal };
        }
      `,
      tests: [
        { name: 'happy path', code: "assert.equal(typeof mod.summarizeResponse, 'function', 'export summarizeResponse'); assert.deepStrictEqual(mod.summarizeResponse({ data: { user: { name: 'Ada', orders: [{ total: 10 }, { total: 5 }] } } }), { ok: true, name: 'Ada', orderCount: 2, grandTotal: 15 });" },
        { name: 'error with message', code: "assert.deepStrictEqual(mod.summarizeResponse({ error: { message: 'boom' } }), { ok: false, message: 'boom' });" },
        { name: 'error without message', code: "assert.deepStrictEqual(mod.summarizeResponse({ error: {} }), { ok: false, message: 'request failed' });" },
        { name: 'null response', code: "assert.deepStrictEqual(mod.summarizeResponse(null), { ok: true, name: 'anonymous', orderCount: 0, grandTotal: 0 });" },
        { name: 'missing user', code: "assert.deepStrictEqual(mod.summarizeResponse({ data: {} }), { ok: true, name: 'anonymous', orderCount: 0, grandTotal: 0 });" },
        { name: 'order missing total counts 0', code: 'assert.equal(mod.summarizeResponse({ data: { user: { orders: [{ total: 5 }, {}] } } }).grandTotal, 5);' },
      ],
      hints: [
        'Error branch first — it preempts everything else.',
        'Default the ARRAY (?? []) before reducing, and default each total inside the reduce.',
        'Every read from res goes through ?. — res itself can be null.',
      ],
      explanation:
        'Defensive reading at scale: the error guard runs first (with its own inner default), then every data access is guarded (`?.`) and defaulted (`??`) at the right granularity — the array as a whole, then each total within the reduce. Defaulting `orders` to `[]` is the pivotal move: it lets length and reduce run unconditionally. This function is the shape of every "render an API response without crashing" utility you will ever write.',
    }),
  ]
);

export default module_('data-shaping', 'Data Shaping', [
  lookupTablesLesson,
  transformationsLesson,
  immutabilityLesson,
  nestedDataLesson,
  systemsViewLesson,
]);
