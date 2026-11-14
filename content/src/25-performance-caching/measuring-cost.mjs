import { lesson, module_, codeEx, quiz, outputEx, code } from '../_lib.mjs';
import { COUNTED, ASYNC, drills, starter } from './_perf.mjs';
import { finish } from './reinforce.mjs';

const C = 'performance-caching/measuring-cost';

// ---------- Lesson: accidental-quadratic ----------

const accidentalQuadratic = lesson(
  'accidental-quadratic',
  'Spotting Accidental O(n²)',
  `
## Cost is counted, not felt

Most slow JavaScript is not slow because the language is slow. It is slow because a loop hides **inside** another loop. \`includes\`, \`indexOf\`, \`find\`, \`some\`, \`filter\` and spread (\`[...acc, x]\`) all walk an array from the front. Call one of them once per element of another array and the work becomes **n × m**. When both lists grow together, that is O(n²): 1,000 items cost a million steps, and 100,000 items cost ten billion.

In this course we measure cost by **counting operations** instead of timing. Timers are noisy and depend on the machine. A count is deterministic: the same input always gives the same number, so a test can assert on it.

\`\`\`js
// O(n²): includes rescans 'seen' for every element
function uniqueSlow(items) {
  const seen = [];
  for (const x of items) if (!seen.includes(x)) seen.push(x);
  return seen;
}

// O(n): Set membership is a hash lookup, roughly constant time
function uniqueFast(items) {
  const seen = new Set();
  const out = [];
  for (const x of items) {
    if (!seen.has(x)) { seen.add(x); out.push(x); }
  }
  return out;
}
\`\`\`

Line by line: both versions loop once over \`items\`. In \`uniqueSlow\`, each iteration calls \`seen.includes(x)\`, a second loop over everything kept so far. With 1,000 distinct values that is 0 + 1 + … + 999 ≈ 500,000 comparisons. In \`uniqueFast\`, \`seen.has(x)\` hashes \`x\` and checks one bucket, so the whole function costs about 1,000 lookups. The output is identical, and \`out\` keeps first-seen order because we push the first time we meet each value.

Many exercises in this course give your function a **counted array**: a Proxy that counts every \`arr[i]\` read. Array methods and \`for...of\` read each element once, so a linear solution reads each element a small constant number of times. A quadratic one blows through the read budget.

### Reading big-O in three rules

Big-O describes how the operation count **grows** with the input size n, so constants and smaller terms drop out: \`3n + 10\` is O(n).

1. **Nested loops multiply their counts.** n orders × m SKUs is n·m. It is quadratic only when the inner count also grows with the input. An inner loop over a fixed 3 currencies keeps the whole thing O(n).
2. **Halving gives a logarithm.** A loop that halves its range each pass (binary search, a B-tree index) runs about log2(n) times: 20 passes for a million items.
3. **Rank the shapes:** O(1) < O(log n) < O(n) < O(n log n) < O(n²). At n = 1,000,000 that is 1, 20, a million, 20 million and a trillion steps.

A quick estimate turns this into a decision: 50,000 rows × 20,000 SKUs is 10^9 comparisons, about 10 seconds at 10^8 simple steps per second. A Set built once makes it about a millisecond.

### Common mistakes

- **Treating a method call as one step.** \`arr.includes(x)\` is a loop, and so are \`indexOf\`, \`find\`, \`findIndex\` and \`splice\`.
- **Copying in a reduce.** \`reduce((acc, x) => [...acc, x], [])\` copies the whole accumulator on every step, which is O(n²) total. Push into one array instead.
- **Optimizing the wrong loop.** Build the lookup structure (Set or Map) **once**, outside the loop, not inside it.
`,
  finish('measuring-cost/accidental-quadratic', [
    quiz({
      slug: 'quiz-hidden-loop',
      prompt: '`ids.filter((id) => blocked.includes(id))` runs with `n` ids and `m` blocked ids. Roughly how many comparisons can it make?',
      options: ['n × m', 'n + m', 'n', 'log(n) × m'],
      answer: 0,
      hints: ['How many elements can `includes` look at on each call?'],
      explanation:
        'filter calls the callback n times, and each `includes` can scan all m blocked ids, so the worst case is n × m. Converting `blocked` to a Set first makes each check about constant time, so the total becomes about n + m.',
    }),
    quiz({
      slug: 'quiz-reduce-spread',
      prompt: 'Why is `items.reduce((acc, x) => [...acc, x], [])` quadratic for large arrays?',
      options: [
        'Each step copies the whole accumulator, so copies total 0 + 1 + … + (n−1)',
        'reduce calls its callback twice per element when given an initial value, so steps double into n²',
        'Arrays created inside the callback are not collected until reduce returns, so memory grows as n²',
        'It is not quadratic: engines share the old array\'s memory, so each spread is a constant-time append',
      ],
      answer: 0,
      hints: ["How many elements does step k copy into the new array?"],
      explanation:
        'reduce is a single loop, but the callback builds a brand-new array containing every previous element, so step k copies k elements. Summed over n steps that is about n²/2 copies. `acc.push(x); return acc;` does the same job in O(n).',
    }),
    outputEx({
      slug: 'output-count-includes',
      code: code`
        let steps = 0;
        const has = (arr, x) => {
          for (const v of arr) { steps++; if (v === x) return true; }
          return false;
        };
        const seen = [];
        for (const x of [1, 2, 3, 4, 5, 6]) if (!has(seen, x)) seen.push(x);
        console.log('array scan steps:', steps);

        steps = 0;
        const set = new Set();
        for (const x of [1, 2, 3, 4, 5, 6]) { steps++; set.add(x); }
        console.log('set steps:', steps);
      `,
      hints: ['When seen holds k items and x is new, the scan looks at all k of them.'],
      explanation:
        'All six values are distinct, so every scan runs to the end of `seen`: 0 + 1 + 2 + 3 + 4 + 5 = 15 steps. The Set version does one operation per value, 6 in total. Double the input and the scan grows about four times, while the Set grows two times.',
    }),
    outputEx({
      slug: 'output-spread-copies',
      code: code`
        let copied = 0;
        const items = ['a', 'b', 'c', 'd', 'e'];
        const viaSpread = items.reduce((acc, x) => {
          copied += acc.length;
          return [...acc, x];
        }, []);
        console.log(viaSpread.join(''), 'copies:', copied);

        const out = [];
        for (const x of items) out.push(x);
        console.log(out.join(''), 'copies:', 0);
      `,
      difficulty: 2,
      hints: ['At step k the accumulator already holds k elements, and they all get copied.'],
      explanation:
        'The spread version copies 0, 1, 2, 3 and 4 existing elements on successive steps, 10 copies for 5 items. Pushing into one array copies nothing. Both produce "abcde". At 10,000 items the spread version makes about 50 million copies.',
    }),
    ...drills(
      [
        {
          slug: 'unique-ordered',
          title: 'Linear de-duplication',
          prompt:
            'Export `uniqueOrdered(items)`. It returns a new array with duplicates removed, keeping the **first** occurrence of each value in its original order. It must be linear: the tests pass a counted array and allow at most 3 reads per element.',
          starter: starter('uniqueOrdered(items)'),
          sol: 'export function uniqueOrdered(items) {\n  const seen = new Set();\n  const out = [];\n  for (const x of items) {\n    if (!seen.has(x)) {\n      seen.add(x);\n      out.push(x);\n    }\n  }\n  return out;\n}',
          tests: [
            { name: 'keeps first occurrences in order', code: COUNTED + "assert.equal(typeof mod.uniqueOrdered, 'function', 'export uniqueOrdered'); assert.deepStrictEqual(mod.uniqueOrdered([3, 1, 3, 2, 1]), [3, 1, 2]);" },
            { name: 'distinguishes 1 from "1"', code: "assert.deepStrictEqual(mod.uniqueOrdered([1, '1', 1]), [1, '1']);" },
            { name: 'returns a new array and leaves the input alone', code: 'const input = Object.freeze([2, 1, 2]); const out = mod.uniqueOrdered(input); assert.deepStrictEqual(out, [2, 1]); assert.notEqual(out, input);' },
            { name: 'stays linear on 2000 distinct values', code: COUNTED + 'const raw = Array.from({ length: 2000 }, (_, i) => i); const [arr, box] = counted(raw); const out = mod.uniqueOrdered(arr); assert.equal(out.length, 2000); assert.ok(box.reads <= 6000, "read " + box.reads + " elements; a linear solution reads about 2000");' },
          ],
          hints: ['Keep a Set of values already emitted.', 'Push a value only the first time the Set does not have it.'],
          why: 'The Set answers "have I seen this?" in about constant time, so the loop does constant work per element. An `out.includes(x)` check gives the same output but rescans the result for every element, which is fine for 10 items and painful for 100,000.',
        },
        {
          slug: 'intersect-ids',
          title: 'Intersect two id lists',
          prompt:
            'Export `intersectIds(a, b)`. It returns the elements of `a` that also appear in `b`, in `a`\'s order (duplicates in `a` are kept). Build a Set from `b` once. The tests allow at most 3 reads per element of each array.',
          starter: starter('intersectIds(a, b)'),
          sol: 'export function intersectIds(a, b) {\n  const inB = new Set(b);\n  return a.filter((x) => inB.has(x));\n}',
          tests: [
            { name: 'keeps a-order', code: "assert.equal(typeof mod.intersectIds, 'function', 'export intersectIds'); assert.deepStrictEqual(mod.intersectIds([5, 1, 9, 3], [3, 5, 7]), [5, 3]);" },
            { name: 'empty when disjoint', code: 'assert.deepStrictEqual(mod.intersectIds([1, 2], [3, 4]), []);' },
            { name: 'linear in both inputs', code: COUNTED + 'const [a, boxA] = counted(Array.from({ length: 1500 }, (_, i) => i * 2)); const [b, boxB] = counted(Array.from({ length: 1500 }, (_, i) => i * 3)); const out = mod.intersectIds(a, b); assert.equal(out.length, 500); assert.ok(boxA.reads <= 4500 && boxB.reads <= 4500, "reads a=" + boxA.reads + " b=" + boxB.reads);' },
          ],
          hints: ['`new Set(b)` reads b exactly once.', 'Filter a with `set.has`.'],
          why: 'Turning the lookup side into a Set changes the cost from |a| × |b| to |a| + |b|. Note which side becomes the Set: the side you probe goes in the Set, and the side whose order you keep is the one you loop over.',
        },
        {
          slug: 'has-duplicate',
          title: 'Detect any duplicate',
          prompt: 'Export `hasDuplicate(items)` returning `true` if any value appears twice (compared with `===` semantics, as a Set does), else `false`. It must be linear.',
          starter: starter('hasDuplicate(items)'),
          sol: 'export function hasDuplicate(items) {\n  const seen = new Set();\n  for (const x of items) {\n    if (seen.has(x)) return true;\n    seen.add(x);\n  }\n  return false;\n}',
          tests: [
            { name: 'finds a duplicate', code: "assert.equal(typeof mod.hasDuplicate, 'function', 'export hasDuplicate'); assert.equal(mod.hasDuplicate(['a', 'b', 'a']), true);" },
            { name: 'no duplicates', code: "assert.equal(mod.hasDuplicate(['a', 'b', 'c']), false); assert.equal(mod.hasDuplicate([]), false);" },
            { name: 'linear on 3000 distinct values', code: COUNTED + 'const [arr, box] = counted(Array.from({ length: 3000 }, (_, i) => "k" + i)); assert.equal(mod.hasDuplicate(arr), false); assert.ok(box.reads <= 9000, "read " + box.reads);' },
          ],
          hints: ['Return true the moment a value is already in your Set.'],
          why: 'Early return plus a Set gives O(n) worst case and often less, because it stops at the first repeat. The sort-then-compare-neighbours alternative is O(n log n) and mutates or copies the input. The double-loop version is O(n²).',
        },
        {
          slug: 'missing-from',
          title: 'What is missing?',
          prompt: 'Export `missingFrom(expected, actual)` returning the values of `expected` that do not appear in `actual`, in `expected` order. Example: a list of required config keys versus the keys a user supplied. It must be linear in both arrays.',
          starter: starter('missingFrom(expected, actual)'),
          sol: 'export function missingFrom(expected, actual) {\n  const have = new Set(actual);\n  return expected.filter((x) => !have.has(x));\n}',
          tests: [
            { name: 'reports missing keys', code: "assert.equal(typeof mod.missingFrom, 'function', 'export missingFrom'); assert.deepStrictEqual(mod.missingFrom(['host', 'port', 'user'], ['user', 'host']), ['port']);" },
            { name: 'nothing missing', code: "assert.deepStrictEqual(mod.missingFrom(['a'], ['a', 'b']), []);" },
            { name: 'linear', code: COUNTED + 'const [e, boxE] = counted(Array.from({ length: 2000 }, (_, i) => i)); const [a, boxA] = counted(Array.from({ length: 2000 }, (_, i) => i + 1)); assert.deepStrictEqual(mod.missingFrom(e, a), [0]); assert.ok(boxE.reads <= 6000 && boxA.reads <= 6000, "reads " + boxE.reads + "/" + boxA.reads);' },
          ],
          hints: ['Put `actual` in a Set, then filter `expected`.'],
          why: 'This is the set difference expected − actual. Writing it as `expected.filter((x) => !actual.includes(x))` reads the same but is O(n × m). For a 10,000-key comparison that is the difference between microseconds and seconds.',
        },
        {
          slug: 'pair-sum',
          title: 'Two-sum in one pass',
          prompt: 'Export `hasPairWithSum(nums, target)` returning `true` if two **different positions** in `nums` add up to `target`. Use a single pass with a Set of values seen so far. The tests allow at most 3 reads per element.',
          starter: starter('hasPairWithSum(nums, target)'),
          sol: 'export function hasPairWithSum(nums, target) {\n  const seen = new Set();\n  for (const n of nums) {\n    if (seen.has(target - n)) return true;\n    seen.add(n);\n  }\n  return false;\n}',
          tests: [
            { name: 'finds a pair', code: "assert.equal(typeof mod.hasPairWithSum, 'function', 'export hasPairWithSum'); assert.equal(mod.hasPairWithSum([8, 3, 5, 1], 6), true);" },
            { name: 'one element cannot pair with itself', code: 'assert.equal(mod.hasPairWithSum([3, 4], 6), false); assert.equal(mod.hasPairWithSum([3, 3], 6), true);' },
            { name: 'linear on 2000 values without a pair', code: COUNTED + 'const [arr, box] = counted(Array.from({ length: 2000 }, (_, i) => i * 2)); assert.equal(mod.hasPairWithSum(arr, 1), false); assert.ok(box.reads <= 6000, "read " + box.reads);' },
          ],
          hints: ['For each n, the partner you need is target − n.', 'Check the Set BEFORE adding n, so an element never pairs with itself.'],
          why: 'The nested-loop version checks every pair, about n²/2 of them. The Set version asks one question per element: "have I already seen my complement?" Checking before inserting keeps the different-positions rule, so [3, 4] with target 6 is false while [3, 3] is true.',
        },
        {
          slug: 'first-repeated',
          title: 'First value to repeat',
          prompt: 'Export `firstRepeated(items)` returning the first value whose **second** occurrence comes earliest while scanning left to right, or `null` if nothing repeats. Example: `[\'b\', \'a\', \'c\', \'a\', \'b\']` gives `\'a\'` because index 3 comes before index 4. It must be linear.',
          starter: starter('firstRepeated(items)'),
          sol: 'export function firstRepeated(items) {\n  const seen = new Set();\n  for (const x of items) {\n    if (seen.has(x)) return x;\n    seen.add(x);\n  }\n  return null;\n}',
          tests: [
            { name: 'earliest second occurrence wins', code: "assert.equal(typeof mod.firstRepeated, 'function', 'export firstRepeated'); assert.equal(mod.firstRepeated(['b', 'a', 'c', 'a', 'b']), 'a');" },
            { name: 'null when unique', code: 'assert.equal(mod.firstRepeated([1, 2, 3]), null);' },
            { name: 'linear', code: COUNTED + 'const raw = Array.from({ length: 2500 }, (_, i) => i); raw.push(7); const [arr, box] = counted(raw); assert.equal(mod.firstRepeated(arr), 7); assert.ok(box.reads <= 7600, "read " + box.reads);' },
          ],
          hints: ['Scan once and return the first value that is already in the Set.'],
          why: 'The value to return is the one whose repeat you meet first while scanning. A Set lookup for each element finds it in one pass. The tempting `items.indexOf(x) !== i` check is another hidden scan per element.',
        },
        {
          slug: 'sync-permissions',
          title: 'Diff two permission sets',
          prompt: code`
            Export \`diffPermissions(before, after)\`. Both arguments are arrays of unique permission strings.
            Return \`{ granted, revoked }\`: \`granted\` lists the strings in \`after\` that are not in \`before\` (in \`after\` order),
            and \`revoked\` lists those in \`before\` that are not in \`after\` (in \`before\` order). It must be linear: build each Set once.
          `,
          starter: starter('diffPermissions(before, after)'),
          sol: 'export function diffPermissions(before, after) {\n  const b = new Set(before);\n  const a = new Set(after);\n  return {\n    granted: after.filter((p) => !b.has(p)),\n    revoked: before.filter((p) => !a.has(p)),\n  };\n}',
          tests: [
            { name: 'granted and revoked', code: "assert.equal(typeof mod.diffPermissions, 'function', 'export diffPermissions'); assert.deepStrictEqual(mod.diffPermissions(['read', 'write', 'admin'], ['read', 'export', 'write']), { granted: ['export'], revoked: ['admin'] });" },
            { name: 'no change', code: "assert.deepStrictEqual(mod.diffPermissions(['a'], ['a']), { granted: [], revoked: [] });" },
            { name: 'linear on large sets', code: COUNTED + 'const [b, boxB] = counted(Array.from({ length: 2000 }, (_, i) => "p" + i)); const [a, boxA] = counted(Array.from({ length: 2000 }, (_, i) => "p" + (i + 10))); const d = mod.diffPermissions(b, a); assert.equal(d.granted.length, 10); assert.equal(d.revoked.length, 10); assert.ok(boxA.reads <= 6000 && boxB.reads <= 6000, "reads " + boxA.reads + "/" + boxB.reads);' },
          ],
          hints: ['Two Sets, two filters.', 'Each list is filtered against the OTHER list\'s Set.'],
          why: 'A diff is two set differences. Each side is read a constant number of times: once to build its Set and once to filter. This is the string-set version of the record reconciliation in the challenge that follows. There you also have to detect updates, which needs an id index instead of plain membership.',
          skills: ['complexity', 'data-transformation'],
          reviewOf: `${C}/accidental-quadratic/reconcile-records`,
        },
      ],
      ['complexity', 'data-transformation']
    ),
    codeEx({
      slug: 'reconcile-records',
      title: 'Challenge: reconcile current vs desired records',
      prompt: code`
        Export \`reconcile(current, desired)\`. Both arguments are arrays of records with a unique \`id\` plus other fields.
        Return \`{ create, update, remove }\`, three arrays of ids:

        - \`create\`: ids in \`desired\` but not in \`current\`, in \`desired\` order
        - \`update\`: ids in both whose records differ (compare every own key of both records with \`===\`), in \`desired\` order
        - \`remove\`: ids in \`current\` but not in \`desired\`, in \`current\` order

        It must be linear. Index \`current\` by id in a Map, and never search an array inside a loop. The tests allow at most 4 reads per element.
      `,
      difficulty: 3,
      starter: starter('reconcile(current, desired)'),
      solution: code`
        function sameRecord(a, b) {
          const ka = Object.keys(a);
          const kb = Object.keys(b);
          if (ka.length !== kb.length) return false;
          return ka.every((k) => Object.hasOwn(b, k) && a[k] === b[k]);
        }

        export function reconcile(current, desired) {
          const byId = new Map();
          for (const rec of current) byId.set(rec.id, rec);
          const wanted = new Set();
          const create = [];
          const update = [];
          for (const rec of desired) {
            wanted.add(rec.id);
            const existing = byId.get(rec.id);
            if (!existing) create.push(rec.id);
            else if (!sameRecord(existing, rec)) update.push(rec.id);
          }
          const remove = [];
          for (const rec of current) if (!wanted.has(rec.id)) remove.push(rec.id);
          return { create, update, remove };
        }
      `,
      tests: [
        { name: 'creates, updates and removes', code: "assert.equal(typeof mod.reconcile, 'function', 'export reconcile'); const cur = [{ id: 1, qty: 5 }, { id: 2, qty: 1 }, { id: 3, qty: 0 }]; const des = [{ id: 4, qty: 2 }, { id: 2, qty: 9 }, { id: 1, qty: 5 }]; assert.deepStrictEqual(mod.reconcile(cur, des), { create: [4], update: [2], remove: [3] });" },
        { name: 'added or removed keys count as an update', code: "const r = mod.reconcile([{ id: 'a', x: 1 }, { id: 'b', x: 1, y: 2 }], [{ id: 'a', x: 1, note: 'n' }, { id: 'b', x: 1 }]); assert.deepStrictEqual(r.update, ['a', 'b']);" },
        { name: 'identical inputs need no work', code: "const recs = [{ id: 1, n: 'x' }]; assert.deepStrictEqual(mod.reconcile(recs, [{ id: 1, n: 'x' }]), { create: [], update: [], remove: [] });" },
        { name: 'linear on 2000 records', code: COUNTED + "const [cur, boxC] = counted(Array.from({ length: 2000 }, (_, i) => ({ id: i, v: i }))); const [des, boxD] = counted(Array.from({ length: 2000 }, (_, i) => ({ id: i + 1, v: i === 5 ? -1 : i + 1 }))); const r = mod.reconcile(cur, des); assert.deepStrictEqual(r.create, [2000]); assert.deepStrictEqual(r.remove, [0]); assert.deepStrictEqual(r.update, [6]); assert.ok(boxC.reads <= 8000 && boxD.reads <= 8000, 'reads current=' + boxC.reads + ' desired=' + boxD.reads);" },
      ],
      hints: [
        'One Map from id to current record answers "does it exist, and what was it?" in O(1).',
        'While looping desired, also collect a Set of desired ids. You need it to find removals.',
        'Compare records by key count first, then check every key of one against the other.',
      ],
      explanation:
        'This is the core of every sync job, from infrastructure planners to list renderers: diff the state you have against the state you want. The naive version calls `current.find` for each desired record and `desired.some` for each current one, which is quadratic and stalls on a 50,000-row import. Indexing current by id once and collecting desired ids in a Set makes every question O(1), so the job is a few linear passes. Comparing key counts as well as values catches fields that were added or removed, not just changed.',
      skills: ['complexity', 'data-transformation'],
    }),
  ])
);

// ---------- Lesson: indexing-batching ----------

const indexingBatching = lesson(
  'indexing-batching',
  'Indexes and N+1 Lookups',
  `
**Retrieve from courses 2 and 4:** index records by id in a Map once instead of calling \`find\` inside a loop ([lookup tables](/lesson/arrays-objects/data-shaping/lookup-tables)), and start independent calls together with \`Promise.all\` ([parallel vs sequential](/lesson/async-js/patterns/parallel-vs-sequential)). The first two items check both; this lesson applies them across the network, where the cost is round trips.

## The same hidden loop, one level up

If rendering 50 posts calls \`await getUser(id)\` once per post, you make **1 query for the posts plus N queries for authors**. This is the infamous **N+1** problem. Each round trip costs milliseconds no matter how small it is, so 51 sequential round trips can take longer than everything else on the page. The fix is **batching**: collect the unique ids and fetch them in one call.

\`\`\`js
async function withAuthors(posts, loadUsers) {
  const ids = [...new Set(posts.map((p) => p.authorId))]; // unique, first-seen order
  const users = ids.length ? await loadUsers(ids) : [];    // ONE round trip
  const byId = new Map(users.map((u) => [u.id, u]));        // index once
  return posts.map((p) => ({ ...p, author: byId.get(p.authorId)?.name ?? null }));
}
\`\`\`

Line by line: \`new Set(posts.map(...))\` de-duplicates author ids (ten posts by one author need that author once). Spreading the Set back into an array keeps first-seen order. We skip the call entirely when there are no ids. The single \`loadUsers\` call replaces N calls, and the Map turns each join into a constant-time \`get\`. Missing users become \`null\` instead of crashing.

\`Map\` beats a plain object as an index because keys keep their type (\`1\` and \`'1'\` stay different), there are no prototype keys like \`'constructor'\` to collide with, and \`size\` and iteration order are built in.

### Common mistakes

- **Duplicate keys overwrite.** \`new Map(entries)\` keeps the **last** record for a repeated key. Decide whether that is what you want, or group into arrays instead.
- **Batching but not de-duplicating.** Sending \`[7, 7, 7]\` to the database wastes work and may return duplicate rows.
- **Assuming the batch returns rows in request order.** Databases do not promise that. Index the results by id rather than zipping them by position.
`,
  finish('measuring-cost/indexing-batching', [
    quiz({
      slug: 'quiz-n-plus-one',
      prompt: 'A page loads 40 orders with one query, then awaits `getCustomer(order.customerId)` inside a loop. The orders belong to 12 distinct customers. How many round trips are there, and how many with batching plus de-duplication?',
      options: ['41, then 2', '40, then 12', '13, then 1', '41, then 13'],
      answer: 0,
      hints: ['The loop runs once per order, not once per customer.'],
      explanation:
        'The loop issues one customer query per order (40) on top of the orders query: 41 round trips. Collecting the 12 unique customer ids and loading them with one `WHERE id IN (...)` call makes it 2 round trips, however many orders there are.',
    }),
    quiz({
      slug: 'quiz-map-index',
      prompt: 'You index records by id with `const idx = {}; idx[rec.id] = rec;`. Some ids are numbers and some are numeric strings. What problem can a `Map` avoid here?',
      options: [
        'Object keys become strings, so 1 and "1" share a slot; Map keeps them apart',
        'Plain objects slow down sharply past about 1,000 keys, while a Map stays constant time',
        'Map lookups are always exactly twice as fast, because a Map skips the prototype chain',
        'An object loses its keys when a record stored in it is mutated, while a Map copies each value',
      ],
      answer: 0,
      hints: ["What type does a plain object turn every key into?"],
      explanation:
        'Plain object keys are strings (or symbols), so `idx[1]` and `idx["1"]` are the same slot. A Map compares keys with SameValueZero, so a number key and a string key stay separate. Maps also avoid inherited keys such as `"constructor"` and give you `size` directly.',
    }),
    outputEx({
      slug: 'output-index-last-wins',
      code: code`
        const rows = [
          { id: 1, name: 'Ada' },
          { id: 2, name: 'Bo' },
          { id: 1, name: 'Ada v2' },
        ];
        const byId = new Map(rows.map((r) => [r.id, r]));
        console.log(byId.size);
        console.log(byId.get(1).name);
        console.log(byId.get('1'));
      `,
      hints: ['When a Map receives the same key twice, the later set replaces the earlier one.'],
      explanation:
        'Three entries but only two distinct keys, so size is 2. The later `{ id: 1 }` row overwrote the first, giving "Ada v2". `get("1")` is undefined because Map keys are not coerced: the string "1" was never stored.',
    }),
    outputEx({
      slug: 'output-count-round-trips',
      code: code`
        let calls = 0;
        const getUser = async (id) => { calls++; return { id }; };
        const getUsers = async (ids) => { calls++; return ids.map((id) => ({ id })); };
        const posts = [{ a: 1 }, { a: 2 }, { a: 1 }, { a: 3 }, { a: 1 }];

        (async () => {
          for (const p of posts) await getUser(p.a);
          console.log('per-item calls:', calls);
          calls = 0;
          const ids = [...new Set(posts.map((p) => p.a))];
          await getUsers(ids);
          console.log('batched calls:', calls, 'ids:', ids.join(','));
        })();
      `,
      difficulty: 2,
      hints: ['The per-item loop calls once per post, duplicates included.'],
      explanation:
        'The loop makes 5 calls, one per post, even though only 3 authors exist. The batched path de-duplicates to [1, 2, 3] in first-seen order and makes a single call. With a real database each saved call is a saved network round trip.',
    }),
    ...drills(
      [
        {
          slug: 'index-by',
          title: 'indexBy',
          prompt: 'Export `indexBy(records, key)` returning a `Map` from `record[key]` to the record. When two records share a key, the later one wins. Read each record once.',
          starter: starter('indexBy(records, key)'),
          sol: 'export function indexBy(records, key) {\n  const map = new Map();\n  for (const r of records) map.set(r[key], r);\n  return map;\n}',
          tests: [
            { name: 'returns a Map index', code: "assert.equal(typeof mod.indexBy, 'function', 'export indexBy'); const m = mod.indexBy([{ sku: 'A', p: 1 }, { sku: 'B', p: 2 }], 'sku'); assert.ok(m instanceof Map, 'return a Map'); assert.equal(m.get('B').p, 2);" },
            { name: 'later record wins', code: "const m = mod.indexBy([{ id: 1, v: 'old' }, { id: 1, v: 'new' }], 'id'); assert.equal(m.size, 1); assert.equal(m.get(1).v, 'new');" },
            { name: 'one pass', code: COUNTED + "const [arr, box] = counted(Array.from({ length: 1000 }, (_, i) => ({ id: i }))); const m = mod.indexBy(arr, 'id'); assert.equal(m.size, 1000); assert.ok(box.reads <= 2000, 'read ' + box.reads);" },
          ],
          hints: ['Loop once and `map.set(r[key], r)`.'],
          why: 'An index pays O(n) once so that every later lookup is O(1). Overwrite-on-duplicate is the natural Map behaviour. If duplicates are meaningful, you want groupBy (next), not an index.',
        },
        {
          slug: 'group-by-map',
          title: 'groupBy into a Map',
          prompt: 'Export `groupBy(records, key)` returning a `Map` from each distinct `record[key]` to an array of the records with that key. Keep both the groups and the records within each group in input order.',
          starter: starter('groupBy(records, key)'),
          sol: 'export function groupBy(records, key) {\n  const map = new Map();\n  for (const r of records) {\n    const k = r[key];\n    let bucket = map.get(k);\n    if (!bucket) {\n      bucket = [];\n      map.set(k, bucket);\n    }\n    bucket.push(r);\n  }\n  return map;\n}',
          tests: [
            { name: 'groups in order', code: "assert.equal(typeof mod.groupBy, 'function', 'export groupBy'); const g = mod.groupBy([{ t: 'x', n: 1 }, { t: 'y', n: 2 }, { t: 'x', n: 3 }], 't'); assert.deepStrictEqual([...g.keys()], ['x', 'y']); assert.deepStrictEqual(g.get('x').map((r) => r.n), [1, 3]);" },
            { name: 'empty input', code: 'assert.equal(mod.groupBy([], "t").size, 0);' },
            { name: 'one pass', code: COUNTED + "const [arr, box] = counted(Array.from({ length: 1200 }, (_, i) => ({ g: i % 7 }))); const g = mod.groupBy(arr, 'g'); assert.equal(g.size, 7); assert.ok(box.reads <= 2400, 'read ' + box.reads);" },
          ],
          hints: ['Get the bucket; if missing, create it and set it; then push.'],
          why: 'groupBy is an index whose values are arrays, so duplicates accumulate instead of overwriting. A Map preserves group order by first appearance. The common anti-pattern of computing the unique keys first and then running `records.filter` per key is O(keys × n).',
        },
        {
          slug: 'attach-authors',
          title: 'Join posts to authors',
          prompt: 'Export `attachAuthors(posts, users)` returning new post objects with an added `author` field holding the matching user\'s `name` (matched by `post.authorId === user.id`), or `null` if no user matches. Do not mutate the inputs. Index the users first. The tests allow at most 3 reads per user.',
          starter: starter('attachAuthors(posts, users)'),
          sol: 'export function attachAuthors(posts, users) {\n  const byId = new Map(users.map((u) => [u.id, u]));\n  return posts.map((p) => ({ ...p, author: byId.get(p.authorId)?.name ?? null }));\n}',
          tests: [
            { name: 'joins names', code: "assert.equal(typeof mod.attachAuthors, 'function', 'export attachAuthors'); const out = mod.attachAuthors([{ id: 10, authorId: 2 }, { id: 11, authorId: 9 }], [{ id: 2, name: 'Bo' }]); assert.deepStrictEqual(out, [{ id: 10, authorId: 2, author: 'Bo' }, { id: 11, authorId: 9, author: null }]);" },
            { name: 'does not mutate posts', code: "const posts = [{ id: 1, authorId: 1 }]; mod.attachAuthors(posts, [{ id: 1, name: 'A' }]); assert.equal('author' in posts[0], false);" },
            { name: 'works on frozen inputs', code: "const users = Object.freeze([Object.freeze({ id: 1, name: 'A' })]); const posts = Object.freeze([Object.freeze({ id: 5, authorId: 1 })]); assert.deepStrictEqual(mod.attachAuthors(posts, users), [{ id: 5, authorId: 1, author: 'A' }]);" },
            { name: 'users indexed once', code: COUNTED + "const [users, box] = counted(Array.from({ length: 1000 }, (_, i) => ({ id: i, name: 'u' + i }))); const posts = Array.from({ length: 1000 }, (_, i) => ({ id: i, authorId: 999 - i })); const out = mod.attachAuthors(posts, users); assert.equal(out[0].author, 'u999'); assert.ok(box.reads <= 3000, 'read users ' + box.reads + ' times'); " },
          ],
          hints: ['`new Map(users.map((u) => [u.id, u]))` builds the index.', 'Spread each post into a new object and add `author`.'],
          why: 'This is a hash join, the same plan a database uses for an unindexed join. Build a hash table on one side, then probe it while streaming the other. Using `users.find` per post would read the users array about posts × users / 2 times.',
        },
        {
          slug: 'latest-by-id',
          title: 'Latest version per id',
          prompt: 'Export `latestById(events)`. Events look like `{ id, version, ... }`. Return an array with the event that has the highest `version` for each id (on a tie, keep the earlier event), ordered by the first time each id appeared in the input. It must be linear.',
          starter: starter('latestById(events)'),
          sol: 'export function latestById(events) {\n  const best = new Map();\n  for (const e of events) {\n    const cur = best.get(e.id);\n    if (!cur || e.version > cur.version) best.set(e.id, e);\n  }\n  return [...best.values()];\n}',
          tests: [
            { name: 'keeps highest version', code: "assert.equal(typeof mod.latestById, 'function', 'export latestById'); const out = mod.latestById([{ id: 'a', version: 1 }, { id: 'b', version: 4 }, { id: 'a', version: 3 }, { id: 'b', version: 2 }]); assert.deepStrictEqual(out, [{ id: 'a', version: 3 }, { id: 'b', version: 4 }]);" },
            { name: 'first-seen id order even when replaced', code: "const out = mod.latestById([{ id: 2, version: 1 }, { id: 1, version: 1 }, { id: 2, version: 9 }]); assert.deepStrictEqual(out.map((e) => e.id), [2, 1]);" },
            { name: 'a tie keeps the earlier event', code: "const out = mod.latestById([{ id: 'a', version: 2, src: 'first' }, { id: 'a', version: 2, src: 'replay' }]); assert.deepStrictEqual(out, [{ id: 'a', version: 2, src: 'first' }]);" },
            { name: 'linear', code: COUNTED + "const [arr, box] = counted(Array.from({ length: 1500 }, (_, i) => ({ id: i % 50, version: i }))); const out = mod.latestById(arr); assert.equal(out.length, 50); assert.equal(out[0].version, 1450); assert.ok(box.reads <= 4500, 'read ' + box.reads);" },
          ],
          hints: ['A Map from id to the best event so far.', 'Setting an existing Map key replaces the value but keeps its original position.'],
          why: 'Map.set on an existing key updates the value without moving the key, so first-seen order comes for free. One pass with one comparison per event replaces the "sort by version then de-duplicate" approach, which costs O(n log n) and needs careful tie handling.',
        },
        {
          slug: 'load-authors-batched',
          title: 'Batch an N+1 author lookup',
          prompt: code`
            Export \`async function loadPostAuthors(posts, loadUsers)\`. \`loadUsers(ids)\` resolves to an array of \`{ id, name }\` in **any order**.
            Call it **exactly once** with the unique \`authorId\`s in first-seen order, and do not call it at all when \`posts\` is empty.
            Resolve to new posts with \`author\` set to the name, or \`null\` if the user was not returned.
          `,
          starter: 'export async function loadPostAuthors(posts, loadUsers) {\n  // your code here\n}\n',
          sol: 'export async function loadPostAuthors(posts, loadUsers) {\n  const ids = [...new Set(posts.map((p) => p.authorId))];\n  if (ids.length === 0) return [];\n  const users = await loadUsers(ids);\n  const byId = new Map(users.map((u) => [u.id, u]));\n  return posts.map((p) => ({ ...p, author: byId.get(p.authorId)?.name ?? null }));\n}',
          tests: [
            { name: 'one call with unique ids', code: "assert.equal(typeof mod.loadPostAuthors, 'function', 'export loadPostAuthors'); const calls = []; const load = async (ids) => { calls.push(ids); return ids.filter((id) => id !== 3).reverse().map((id) => ({ id, name: 'u' + id })); }; const out = await mod.loadPostAuthors([{ authorId: 2 }, { authorId: 1 }, { authorId: 2 }, { authorId: 3 }], load); assert.deepStrictEqual(calls, [[2, 1, 3]]); assert.deepStrictEqual(out.map((p) => p.author), ['u2', 'u1', 'u2', null]);" },
            { name: 'no posts, no call', code: 'let called = false; const out = await mod.loadPostAuthors([], async () => { called = true; return []; }); assert.deepStrictEqual(out, []); assert.equal(called, false, "do not call the loader for zero ids");' },
          ],
          hints: ['De-duplicate with a Set, then call the loader once.', 'Index the result by id: the loader may return rows in any order.'],
          why: 'One round trip instead of one per post, and de-duplication keeps the request small. Indexing the response by id rather than by position matters because `WHERE id IN (...)` returns rows in whatever order the database likes, and missing rows would shift every later position.',
          skills: ['async-control-flow', 'complexity'],
        },
        {
          slug: 'load-in-chunks',
          title: 'Batch with a chunk size',
          prompt: code`
            Some APIs cap batch size. Export \`async function loadInChunks(ids, loadMany, size)\`.
            De-duplicate \`ids\` (first-seen order), split them into chunks of at most \`size\`, and call \`loadMany(chunk)\` **sequentially** (await each before starting the next).
            Each call resolves to an array of \`{ id, ... }\` records. Resolve to a \`Map\` from id to record covering all chunks.
          `,
          starter: 'export async function loadInChunks(ids, loadMany, size) {\n  // your code here\n}\n',
          sol: 'export async function loadInChunks(ids, loadMany, size) {\n  const unique = [...new Set(ids)];\n  const out = new Map();\n  for (let i = 0; i < unique.length; i += size) {\n    const rows = await loadMany(unique.slice(i, i + size));\n    for (const r of rows) out.set(r.id, r);\n  }\n  return out;\n}',
          tests: [
            { name: 'chunks unique ids', code: "assert.equal(typeof mod.loadInChunks, 'function', 'export loadInChunks'); const calls = []; const m = await mod.loadInChunks([1, 2, 1, 3, 4, 5, 2], async (ids) => { calls.push(ids); return ids.map((id) => ({ id, v: id * 10 })); }, 2); assert.deepStrictEqual(calls, [[1, 2], [3, 4], [5]]); assert.equal(m.get(5).v, 50); assert.equal(m.size, 5);" },
            { name: 'an exact multiple of the size makes no empty call', code: "const calls = []; const m = await mod.loadInChunks([1, 2, 3, 4], async (ids) => { calls.push(ids); return ids.map((id) => ({ id })); }, 2); assert.deepStrictEqual(calls, [[1, 2], [3, 4]]); assert.equal(m.size, 4);" },
            { name: 'sequential, never overlapping', code: ASYNC + "let active = 0; let maxActive = 0; await mod.loadInChunks([1, 2, 3, 4], async (ids) => { active++; maxActive = Math.max(maxActive, active); await flush(); active--; return ids.map((id) => ({ id })); }, 1); assert.equal(maxActive, 1, 'await each chunk before the next');" },
          ],
          hints: ['Step i by size and slice.', 'await inside a for loop runs the chunks one after another.'],
          why: 'Chunking turns 1,000 ids into a handful of capped requests instead of 1,000 single requests or one rejected giant request. Running the chunks sequentially is the polite default for a rate-limited API. Bounded parallelism comes later, in the rate-control module.',
          skills: ['async-control-flow'],
        },
        {
          slug: 'order-line-totals',
          title: 'Price order lines with one batch',
          prompt: code`
            Export \`async function priceOrders(orders, loadProducts)\`. Each order is \`{ id, lines: [{ productId, qty }] }\`.
            \`loadProducts(ids)\` resolves to \`[{ id, price }]\` in any order. Call it **once** with every unique productId across all orders (first-seen order).
            Resolve to \`[{ id, total }]\`, where total is the sum of price × qty. If any product is missing from the response, reject with \`Error('unknown product <id>')\`.
          `,
          starter: 'export async function priceOrders(orders, loadProducts) {\n  // your code here\n}\n',
          sol: "export async function priceOrders(orders, loadProducts) {\n  const ids = [...new Set(orders.flatMap((o) => o.lines.map((l) => l.productId)))];\n  const rows = ids.length ? await loadProducts(ids) : [];\n  const byId = new Map(rows.map((p) => [p.id, p]));\n  return orders.map((o) => ({\n    id: o.id,\n    total: o.lines.reduce((sum, l) => {\n      const p = byId.get(l.productId);\n      if (!p) throw new Error('unknown product ' + l.productId);\n      return sum + p.price * l.qty;\n    }, 0),\n  }));\n}",
          tests: [
            { name: 'one batched call, correct totals', code: "assert.equal(typeof mod.priceOrders, 'function', 'export priceOrders'); const calls = []; const load = async (ids) => { calls.push(ids); return [{ id: 'b', price: 5 }, { id: 'a', price: 2 }]; }; const out = await mod.priceOrders([{ id: 1, lines: [{ productId: 'a', qty: 3 }, { productId: 'b', qty: 1 }] }, { id: 2, lines: [{ productId: 'a', qty: 1 }] }], load); assert.deepStrictEqual(calls, [['a', 'b']]); assert.deepStrictEqual(out, [{ id: 1, total: 11 }, { id: 2, total: 2 }]);" },
            { name: 'missing product rejects', code: "await assert.rejects(mod.priceOrders([{ id: 1, lines: [{ productId: 'zz', qty: 1 }] }], async () => []), /unknown product zz/);" },
          ],
          hints: ['flatMap the lines to collect product ids, then de-duplicate.', 'After the single load, index by id and sum per order.'],
          why: 'The nesting (orders containing lines) tempts you to fetch inside two loops. Flattening first gives one de-duplicated request no matter how many orders share products. Failing loudly on a missing product beats silently pricing it at zero.',
          skills: ['async-control-flow', 'data-transformation'],
          reviewOf: `${C}/indexing-batching/batch-loader`,
        },
      ],
      ['data-transformation', 'complexity']
    ),
    codeEx({
      slug: 'batch-loader',
      title: 'Challenge: a DataLoader-style batch loader',
      prompt: code`
        Export \`createLoader(batchFn)\` returning \`{ load(key) }\`. \`load\` returns a promise for one key's value.

        - Every \`load\` call made synchronously in the same tick is collected. On the next microtask (\`queueMicrotask\` or \`Promise.resolve().then\`), call \`batchFn(keys)\` **once** with the unique keys in first-seen order.
        - \`batchFn\` resolves to an array of values **aligned with keys** (values[i] belongs to keys[i]). Resolve each pending load with its key's value. Duplicate loads of a key share it.
        - If \`batchFn\` rejects, or returns an array of the wrong length, reject every load in that batch with an Error.
        - Loads made after a batch has been dispatched start a new batch.
      `,
      difficulty: 3,
      starter: starter('createLoader(batchFn)'),
      solution: code`
        export function createLoader(batchFn) {
          let pending = null; // Map key -> array of { resolve, reject }

          function dispatch(batch) {
            const keys = [...batch.keys()];
            const fail = (err) => {
              for (const waiters of batch.values()) for (const w of waiters) w.reject(err);
            };
            Promise.resolve()
              .then(() => batchFn(keys))
              .then((values) => {
                if (!Array.isArray(values) || values.length !== keys.length) {
                  fail(new Error('batchFn must return one value per key'));
                  return;
                }
                keys.forEach((k, i) => {
                  for (const w of batch.get(k)) w.resolve(values[i]);
                });
              }, fail);
          }

          return {
            load(key) {
              return new Promise((resolve, reject) => {
                if (!pending) {
                  pending = new Map();
                  const batch = pending;
                  queueMicrotask(() => {
                    pending = null;
                    dispatch(batch);
                  });
                }
                if (!pending.has(key)) pending.set(key, []);
                pending.get(key).push({ resolve, reject });
              });
            },
          };
        }
      `,
      tests: [
        { name: 'same-tick loads become one batch', code: "assert.equal(typeof mod.createLoader, 'function', 'export createLoader'); const calls = []; const loader = mod.createLoader(async (keys) => { calls.push(keys); return keys.map((k) => k.toUpperCase()); }); const got = await Promise.all([loader.load('a'), loader.load('b'), loader.load('a')]); assert.deepStrictEqual(calls, [['a', 'b']]); assert.deepStrictEqual(got, ['A', 'B', 'A']);" },
        { name: 'separate ticks make separate batches', code: "const calls = []; const loader = mod.createLoader(async (keys) => { calls.push(keys); return keys.map((k) => k * 2); }); const x = await loader.load(1); const y = await loader.load(2); assert.deepStrictEqual([x, y], [2, 4]); assert.deepStrictEqual(calls, [[1], [2]]);" },
        { name: 'batchFn rejection rejects all loads', code: "const loader = mod.createLoader(async () => { throw new Error('db down'); }); const results = await Promise.allSettled([loader.load(1), loader.load(2)]); assert.deepStrictEqual(results.map((r) => r.status), ['rejected', 'rejected']); assert.match(String(results[0].reason.message), /db down/);" },
        { name: 'wrong-length result rejects', code: "const loader = mod.createLoader(async (keys) => [1]); const results = await Promise.allSettled([loader.load('a'), loader.load('b')]); assert.ok(results.every((r) => r.status === 'rejected' && r.reason instanceof Error), 'mismatched lengths must reject with an Error');" },
        { name: 'batchFn is not called synchronously', code: "let called = 0; const loader = mod.createLoader(async (keys) => { called++; return keys; }); const p = loader.load('k'); assert.equal(called, 0, 'wait for the microtask so more loads can join'); assert.equal(await p, 'k'); assert.equal(called, 1);" },
      ],
      hints: [
        'Keep a "pending batch" Map from key to waiters. The first load of a tick creates it and schedules a microtask.',
        'In the microtask, detach the pending batch (set it to null) before calling batchFn, so later loads start fresh.',
        'Store `{ resolve, reject }` for each load. When values arrive, resolve waiters by key index. On failure, reject them all.',
      ],
      explanation:
        'This is the trick behind DataLoader, which GraphQL servers use to kill N+1 queries without restructuring resolver code. Each resolver still calls `load(id)` as if fetching one row, but every load made in the same tick lands in one batch. Deferring dispatch by a single microtask is the key move: all synchronous code in the current turn gets a chance to add keys first. Detaching the batch before dispatch keeps a later tick from mutating a batch that is already in flight. The length check turns a silent misalignment (the wrong user attached to a post) into a loud error.',
      skills: ['async-control-flow', 'complexity'],
    }),
  ])
);

export default module_('measuring-cost', 'Measuring Cost', [accidentalQuadratic, indexingBatching]);
