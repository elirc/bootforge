import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import testWritingDrills from './test-writing.mjs';
import systemsViewLesson from './systems-view.mjs';

// ---------- Lesson: parallel-vs-sequential ----------

const parallelLesson = lesson(
  'parallel-vs-sequential',
  'Parallel vs Sequential',
  `
## Start together, or one after another?

Awaiting in a loop runs operations **one after another** — total time is the SUM of the delays. When the operations are independent, start them all first and wait once:

\`\`\`js
// sequential: each await blocks the next start
for (const id of ids) {
  results.push(await fetchItem(id));
}

// parallel: all started before any await
const results = await Promise.all(ids.map((id) => fetchItem(id)));
\`\`\`

Line by line: in the parallel version, \`ids.map(...)\` calls \`fetchItem\` for EVERY id immediately — the work is in flight before anything is awaited. \`Promise.all(promises)\` returns one promise that fulfills with an **array of results in input order** (not completion order!) once every input fulfills. If ANY input rejects, \`Promise.all\` rejects immediately with that first error — fail-fast.

Three facts to internalize:

1. \`Promise.all\` preserves **input order**: \`results[i]\` matches \`promises[i]\`, even if \`promises[3]\` finished first.
2. Non-promise values in the array are allowed (treated as already fulfilled).
3. \`Promise.all([])\` fulfills immediately with \`[]\`.

Choose **sequential** when each step needs the previous step's result, or when a resource must not be hit concurrently. Choose **parallel** when the operations are independent — it is the single biggest async performance win.

### Common mistakes

- \`items.map(async (x) => ...)\` produces an **array of promises** — forgetting the \`Promise.all\` around it is the classic bug.
- Using parallel calls against something stateful that requires ordering.
`,
  [
    quiz({
      slug: 'quiz-all-order',
      prompt: '`Promise.all([slow, fast])` where `slow` takes 30ms and `fast` is already fulfilled. What is the result array?',
      options: [
        '`[fastValue, slowValue]` — the order in which they completed',
        '`[slowValue, fastValue]` — input order, always',
        'Whichever order the event loop picks',
        'Only the fast value',
      ],
      answer: 1,
      explanation:
        'Promise.all matches results to INPUTS by position: results[0] is always from promises[0]. Completion order affects only how long you wait, never where values land — which is what makes the result array safe to destructure.',
    }),
    quiz({
      slug: 'quiz-all-fail-fast',
      skills: ['async-control-flow'],
      prompt: 'One of five promises passed to `Promise.all` rejects after 10ms; the others fulfill later. What does the combined promise do?',
      options: [
        'Waits for all five, then fulfills with four values and one error',
        'Rejects at ~10ms with that first rejection reason',
        'Fulfills with undefined in the failed slot',
        'Retries the failed promise',
      ],
      answer: 1,
      explanation:
        'Promise.all is all-or-nothing: the first rejection rejects the combined promise immediately (the other operations keep running, but their results are discarded). When you want every outcome regardless of failures, that is allSettled — covered in the next lessons.',
    }),
    quiz({
      slug: 'quiz-when-sequential',
      prompt: 'Which situation REQUIRES awaiting sequentially instead of using Promise.all?',
      options: [
        'Fetching 10 user profiles by id',
        'Each request needs data from the previous response (step 2 uses step 1)',
        'The operations return different types, so Promise.all cannot hold their results together',
        'There are more than 5 promises',
      ],
      answer: 1,
      explanation:
        'Dependency forces order: you cannot start a call whose input does not exist yet. Independent work (like profiles by known ids) is exactly what Promise.all is for. The decision rule is about data flow, not count or type.',
    }),
    quiz({
      slug: 'quiz-all-empty',
      prompt: 'What does `await Promise.all([])` evaluate to?',
      options: ['It hangs forever', '`[]` — fulfilled immediately', '`undefined`', 'It throws a RangeError'],
      answer: 1,
      explanation:
        '"Every element fulfilled" is vacuously true for an empty array, so Promise.all([]) fulfills at once with []. This makes code like Promise.all(items.map(f)) safe without special-casing empty input.',
    }),
    quiz({
      slug: 'quiz-all-values',
      prompt: 'Is `Promise.all([fetchA(), 42, "hi"])` valid?',
      options: [
        'No — every element must be a promise, or Promise.all rejects with a TypeError straight away',
        'Yes — non-promise values count as already fulfilled and appear as-is in the result array',
        'Yes, but the values are dropped',
        'Only if the values come last',
      ],
      answer: 1,
      explanation:
        'Promise.all coerces each element with Promise.resolve, so plain values ride along untouched. Handy when some inputs are cached synchronously and others need fetching.',
    }),
    quiz({
      slug: 'quiz-map-async',
      prompt: 'What does `items.map(async (x) => x * 2)` return?',
      options: [
        'An array of doubled numbers',
        'An array of PROMISES, one per async call; you still need Promise.all to get the values',
        'A single promise of the whole array, which you await once to get all of the doubled numbers',
        'A syntax error',
      ],
      answer: 1,
      explanation:
        'map is synchronous: it collects whatever the callback returns, and an async callback returns a promise every time. The array of promises must be fed through Promise.all — map does not await for you.',
    }),
    quiz({
      slug: 'quiz-all-duration',
      prompt: 'Three independent 100ms operations. Roughly how long do the sequential (await each) and parallel (Promise.all) versions take?',
      options: [
        'Both ~100ms',
        'Both ~300ms',
        'Sequential ~300ms (sum of delays); parallel ~100ms (the slowest one)',
        'Sequential ~100ms; parallel ~300ms, because running in parallel adds scheduling overhead',
      ],
      answer: 2,
      explanation:
        'Sequential time is the SUM — each operation waits for the previous. Parallel time is the MAX — they overlap, and you wait only for the slowest. This sum-vs-max difference is the entire performance argument for Promise.all.',
    }),
    outputEx({
      slug: 'output-all-order',
      skills: ['async-control-flow'],
      code: code`
        const slow = new Promise((resolve) => setTimeout(() => resolve('slow'), 30));
        const fast = Promise.resolve('fast');
        Promise.all([slow, fast]).then((results) => {
          console.log(results.join(','));
        });
      `,
      difficulty: 2,
      hints: ['Input order, not completion order.'],
      explanation:
        "fast settles 30ms before slow, yet the result array is ['slow', 'fast'] — positions mirror the input array. Promise.all waited for the slowest member, then delivered everything in order.",
    }),
    outputEx({
      slug: 'output-all-mixed',
      code: code`
        Promise.all([Promise.resolve(1), 2, Promise.resolve(3)]).then((nums) => {
          console.log(nums.length);
          console.log(nums[1]);
        });
      `,
      explanation:
        'The bare 2 is wrapped via Promise.resolve and lands in position 1 unchanged. All three slots fulfill, giving length 3 with nums[1] = 2.',
    }),
    outputEx({
      slug: 'output-all-rejects',
      skills: ['async-control-flow', 'error-handling'],
      code: code`
        const good = Promise.resolve('good');
        const bad = Promise.reject(new Error('one failure'));
        Promise.all([good, bad])
          .then((results) => console.log('results: ' + results))
          .catch((err) => console.log('all rejected: ' + err.message));
      `,
      difficulty: 2,
      hints: ['One rejection decides the whole combination.'],
      explanation:
        "The fulfilled 'good' never reaches the .then — one rejected member rejects the combined promise, and the catch receives that single error. Fail-fast means partial results are discarded (use allSettled to keep them).",
    }),
    outputEx({
      slug: 'output-map-promises',
      skills: ['async-control-flow'],
      code: code`
        const mapped = [1, 2].map(async (n) => n * 10);
        console.log(Array.isArray(mapped));
        console.log(typeof mapped[0].then);
        Promise.all(mapped).then((values) => console.log(values.join(',')));
      `,
      difficulty: 2,
      hints: ['What does each async callback return?'],
      explanation:
        "mapped is a real array (true) — but of promises: mapped[0].then is a 'function'. Only Promise.all converts it into the values 10,20. Seeing 'object Promise' where you expected numbers means this step was skipped.",
    }),
    ...variants(
      [
        {
          slug: 'fetch-all-parallel',
          skills: ['async-control-flow'],
          title: 'Parallel fetch by ids',
          prompt:
            'The starter has async `fetchItem(id)`. Export async `fetchAll(ids)` that fetches ALL ids in parallel (start every call before awaiting) and returns the array of items in the same order as `ids`.',
          starter: code`
        async function fetchItem(id) {
          await new Promise((resolve) => setTimeout(resolve, 11 - id));
          return { id, name: 'item' + id };
        }

        export async function fetchAll(ids) {
          // your code here (Promise.all)
        }
      `,
          sol: code`
        async function fetchItem(id) {
          await new Promise((resolve) => setTimeout(resolve, 11 - id));
          return { id, name: 'item' + id };
        }

        export async function fetchAll(ids) {
          return Promise.all(ids.map((id) => fetchItem(id)));
        }
      `,
          tests: [
            { name: 'order follows ids, not completion', code: "assert.equal(typeof mod.fetchAll, 'function', 'export fetchAll'); const items = await mod.fetchAll([1, 5, 9]); assert.deepStrictEqual(items, [{ id: 1, name: 'item1' }, { id: 5, name: 'item5' }, { id: 9, name: 'item9' }]);" },
            { name: 'empty ids → []', code: 'assert.deepStrictEqual(await mod.fetchAll([]), []);' },
          ],
          hint: 'map the ids into promises, then one Promise.all.',
          why: 'The helper is rigged so HIGHER ids finish FIRST (delay 11 - id), yet the result order matches the input — proof that Promise.all re-assembles by position. map starts every fetch in the same tick; the single await collects them.',
        },
        {
          slug: 'parallel-squares',
          reviewOf: 'async-js/patterns/parallel-vs-sequential/in-batches-challenge',
          skills: ['async-control-flow'],
          title: 'Prove the parallelism',
          prompt:
            'The starter’s `slowSquare(n)` tracks how many calls are in flight. Export async `squaresParallel(ns)` returning the squares in order — computed in PARALLEL. The tests fail a sequential (await-in-loop) implementation.',
          starter: code`
        export let maxActive = 0;
        let active = 0;
        async function slowSquare(n) {
          active += 1;
          if (active > maxActive) maxActive = active;
          await new Promise((resolve) => setTimeout(resolve, 5));
          active -= 1;
          return n * n;
        }

        export async function squaresParallel(ns) {
          // your code here
        }
      `,
          sol: code`
        export let maxActive = 0;
        let active = 0;
        async function slowSquare(n) {
          active += 1;
          if (active > maxActive) maxActive = active;
          await new Promise((resolve) => setTimeout(resolve, 5));
          active -= 1;
          return n * n;
        }

        export async function squaresParallel(ns) {
          return Promise.all(ns.map((n) => slowSquare(n)));
        }
      `,
          tests: [
            { name: 'squares in order', code: "assert.equal(typeof mod.squaresParallel, 'function', 'export squaresParallel'); assert.deepStrictEqual(await mod.squaresParallel([2, 3, 4]), [4, 9, 16]);" },
            { name: 'calls overlapped (ran in parallel)', code: "await mod.squaresParallel([1, 2, 3]); assert.ok(mod.maxActive >= 2, 'expected overlapping calls — did you await in a loop?');" },
            { name: "empty input and negative numbers", code: "assert.deepStrictEqual(await mod.squaresParallel([]), []); assert.deepStrictEqual(await mod.squaresParallel([-3, 0]), [9, 0]);" },
          ],
          nudge: "Start every call before you wait for any of them.",
          hint: 'Start all calls via map BEFORE any await.',
          why: 'The in-flight counter increments synchronously at each call, so starting all calls in one tick pushes it to 3; a sequential loop never exceeds 1. The counter observes concurrency through call bookkeeping instead of measuring time — that is how to test parallelism deterministically.',
        },
        {
          slug: 'fetch-sequential-required',
          skills: ['async-control-flow'],
          title: 'When sequential is mandatory',
          prompt:
            'The starter’s `fetchOne(id)` THROWS if a second call starts while one is in flight (a resource that forbids concurrency). Export async `fetchInOrder(ids)` returning the results in order — awaiting each call before starting the next.',
          starter: code`
        let active = 0;
        async function fetchOne(id) {
          active += 1;
          if (active > 1) throw new Error('concurrent access!');
          await new Promise((resolve) => setTimeout(resolve, 5));
          active -= 1;
          return 'data-' + id;
        }

        export async function fetchInOrder(ids) {
          // your code here
        }
      `,
          sol: code`
        let active = 0;
        async function fetchOne(id) {
          active += 1;
          if (active > 1) throw new Error('concurrent access!');
          await new Promise((resolve) => setTimeout(resolve, 5));
          active -= 1;
          return 'data-' + id;
        }

        export async function fetchInOrder(ids) {
          const results = [];
          for (const id of ids) {
            results.push(await fetchOne(id));
          }
          return results;
        }
      `,
          tests: [
            { name: 'sequential results in order', code: "assert.equal(typeof mod.fetchInOrder, 'function', 'export fetchInOrder'); assert.deepStrictEqual(await mod.fetchInOrder([1, 2, 3]), ['data-1', 'data-2', 'data-3']);" },
            { name: 'empty → []', code: 'assert.deepStrictEqual(await mod.fetchInOrder([]), []);' },
            { name: "a longer list stays in input order", code: "assert.deepStrictEqual(await mod.fetchInOrder([5, 4, 3, 2, 1]), ['data-5', 'data-4', 'data-3', 'data-2', 'data-1']);" },
          ],
          nudge: "Wait for each call to finish before starting the next.",
          hint: 'A for...of loop with await — the opposite of the previous exercise.',
          why: 'Here await-in-loop is the REQUIREMENT, not a mistake: the resource rejects overlap, and a Promise.all version would throw "concurrent access!". Parallel/sequential is a per-situation decision — the two exercises are the two sides of it.',
        },
        {
          slug: 'sum-all-promises',
          skills: ['async-control-flow'],
          title: 'Sum of promised numbers',
          prompt: 'Export async `sumAll(promises)` — an array of promises of numbers — returning the sum of all resolved values.',
          starter: 'export async function sumAll(promises) {\n  // your code here\n}\n',
          sol: code`
        export async function sumAll(promises) {
          const nums = await Promise.all(promises);
          let total = 0;
          for (const n of nums) {
            total += n;
          }
          return total;
        }
      `,
          tests: [
            { name: 'sums three', code: "assert.equal(typeof mod.sumAll, 'function', 'export sumAll'); assert.equal(await mod.sumAll([Promise.resolve(1), Promise.resolve(2), Promise.resolve(3)]), 6);" },
            { name: 'empty → 0', code: 'assert.equal(await mod.sumAll([]), 0);' },
            { name: "negative and fractional values", code: "assert.equal(await mod.sumAll([Promise.resolve(-1), Promise.resolve(0.5)]), -0.5); assert.equal(await mod.sumAll([Promise.resolve(0)]), 0);" },
          ],
          nudge: "Wait for every promise, then add the numbers.",
          hint: 'await Promise.all first; then it is a plain array sum.',
          why: 'Collapse the async part FIRST (one await), then compute synchronously on plain values. Mixing awaits into the arithmetic loop would work but re-serializes nothing here — the promises were already in flight.',
        },
        {
          slug: 'both-users',
          skills: ['async-control-flow'],
          title: 'Two independent fetches',
          prompt:
            'The starter has async `getProfile(id)` and `getSettings(id)` (independent of each other). Export async `loadAccount(id)` that runs BOTH in parallel and returns `{ profile, settings }`.',
          starter: code`
        async function getProfile(id) {
          await new Promise((resolve) => setTimeout(resolve, 5));
          return { id, name: 'user' + id };
        }
        async function getSettings(id) {
          await new Promise((resolve) => setTimeout(resolve, 5));
          return { id, theme: 'dark' };
        }

        export async function loadAccount(id) {
          // your code here
        }
      `,
          sol: code`
        async function getProfile(id) {
          await new Promise((resolve) => setTimeout(resolve, 5));
          return { id, name: 'user' + id };
        }
        async function getSettings(id) {
          await new Promise((resolve) => setTimeout(resolve, 5));
          return { id, theme: 'dark' };
        }

        export async function loadAccount(id) {
          const [profile, settings] = await Promise.all([getProfile(id), getSettings(id)]);
          return { profile, settings };
        }
      `,
          tests: [
            { name: 'combines both results', code: "assert.equal(typeof mod.loadAccount, 'function', 'export loadAccount'); assert.deepStrictEqual(await mod.loadAccount(7), { profile: { id: 7, name: 'user7' }, settings: { id: 7, theme: 'dark' } });" },
            { name: "exactly two keys", code: "const r = await mod.loadAccount(1); assert.deepStrictEqual(Object.keys(r).sort(), ['profile', 'settings']); assert.equal(r.profile.name, 'user1');" },
            { name: "the id reaches both services", code: "assert.deepStrictEqual(await mod.loadAccount('x'), { profile: { id: 'x', name: 'userx' }, settings: { id: 'x', theme: 'dark' } });" },
          ],
          nudge: "The two calls are independent, so start both before waiting.",
          hint: 'Promise.all([a, b]) then destructure: const [profile, settings] = ...',
          why: 'Both calls need only the id — no dependency — so they belong in one Promise.all. Destructuring the positional result into named variables is the idiomatic two-fetch shape; compare with loadDashboard, where the second call NEEDED the first’s output.',
        },
        {
          slug: 'map-async-util',
          skills: ['async-control-flow', 'higher-order-functions'],
          title: 'Parallel async map',
          prompt: 'Export async `mapAsync(items, fn)` where `fn(item)` returns a promise: apply `fn` to every item IN PARALLEL and return the results in input order.',
          starter: 'export async function mapAsync(items, fn) {\n  // your code here\n}\n',
          sol: 'export async function mapAsync(items, fn) {\n  return Promise.all(items.map((item) => fn(item)));\n}',
          tests: [
            { name: 'maps with an async fn', code: "assert.equal(typeof mod.mapAsync, 'function', 'export mapAsync'); assert.deepStrictEqual(await mod.mapAsync([1, 2, 3], async (n) => n * 10), [10, 20, 30]);" },
            { name: 'order preserved with uneven delays', code: "const out = await mod.mapAsync([20, 1], (ms) => new Promise((resolve) => setTimeout(() => resolve('d' + ms), ms))); assert.deepStrictEqual(out, ['d20', 'd1']);" },
          ],
          hint: 'map to promises, Promise.all to values — the generic version of fetchAll.',
          why: 'This two-step (map then all) is THE parallel-map idiom, worth wrapping once and reusing. The second test’s uneven delays confirm order comes from input positions, not finish times.',
        },
        {
          slug: 'all-keyed',
          skills: ['async-control-flow', 'data-transformation'],
          title: 'Parallel object of promises',
          prompt:
            "Export async `allKeyed(obj)` where every value is a promise: resolve them ALL in parallel and return a plain object with the same keys and resolved values. `allKeyed({ a: pA, b: pB })` → `{ a: valueA, b: valueB }`.",
          starter: 'export async function allKeyed(obj) {\n  // your code here\n}\n',
          sol: code`
        export async function allKeyed(obj) {
          const keys = Object.keys(obj);
          const values = await Promise.all(keys.map((k) => obj[k]));
          const out = {};
          keys.forEach((k, i) => {
            out[k] = values[i];
          });
          return out;
        }
      `,
          tests: [
            { name: 'resolves keyed promises', code: "assert.equal(typeof mod.allKeyed, 'function', 'export allKeyed'); assert.deepStrictEqual(await mod.allKeyed({ user: Promise.resolve('ada'), count: Promise.resolve(3) }), { user: 'ada', count: 3 });" },
            { name: 'empty object', code: 'assert.deepStrictEqual(await mod.allKeyed({}), {});' },
            { name: "keys keep their order", code: "const r = await mod.allKeyed({ z: Promise.resolve(1), a: Promise.resolve(2) }); assert.deepStrictEqual(Object.keys(r), ['z', 'a']); assert.deepStrictEqual(r, { z: 1, a: 2 });" },
          ],
          nudge: "Wait for all the values at once, then rebuild an object with the same keys.",
          hint: 'Object.keys gives stable order — Promise.all the values, then zip keys and results back together.',
          why: 'Promise.all speaks arrays, so the object makes a round trip: keys out, values resolved in matching positions, then reassembled by index. Named results beat positional ones as the fetch count grows — this helper exists in most codebases.',
        },
        {
          slug: 'all-lengths',
          skills: ['async-control-flow'],
          title: 'Lengths in parallel',
          prompt: 'The starter has async `fetchText(key)`. Export async `allLengths(keys)` returning an array of the LENGTHS of each fetched text, in input order, fetched in parallel.',
          starter: code`
        const texts = { a: 'hello', b: 'hi', c: 'greetings' };
        async function fetchText(key) {
          await new Promise((resolve) => setTimeout(resolve, 3));
          return texts[key] ?? '';
        }

        export async function allLengths(keys) {
          // your code here
        }
      `,
          sol: code`
        const texts = { a: 'hello', b: 'hi', c: 'greetings' };
        async function fetchText(key) {
          await new Promise((resolve) => setTimeout(resolve, 3));
          return texts[key] ?? '';
        }

        export async function allLengths(keys) {
          const all = await Promise.all(keys.map((k) => fetchText(k)));
          return all.map((t) => t.length);
        }
      `,
          tests: [
            { name: 'lengths in order', code: "assert.equal(typeof mod.allLengths, 'function', 'export allLengths'); assert.deepStrictEqual(await mod.allLengths(['a', 'b', 'c']), [5, 2, 9]);" },
            { name: 'unknown key counts as empty', code: "assert.deepStrictEqual(await mod.allLengths(['zz']), [0]);" },
            { name: "repeated keys and an empty list", code: "assert.deepStrictEqual(await mod.allLengths([]), []); assert.deepStrictEqual(await mod.allLengths(['c', 'a', 'c']), [9, 5, 9]);" },
          ],
          nudge: "Fetch every text in parallel, then measure each one.",
          hint: 'Parallel fetch, then a plain synchronous map over the resolved texts.',
          why: 'Fetch in parallel, transform synchronously after — putting the .length inside each async callback would also work, but separating I/O from computation keeps each phase obvious and testable.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'names-sorted',
      skills: ['async-control-flow', 'data-transformation'],
      title: 'Gather, then sort',
      prompt:
        'Export async `namesSorted(promises)` — promises of `{ name }` objects. Resolve them ALL in parallel and return just the names, sorted alphabetically (do not rely on completion order).',
      difficulty: 2,
      starter: 'export async function namesSorted(promises) {\n  // your code here\n}\n',
      solution: code`
        export async function namesSorted(promises) {
          const users = await Promise.all(promises);
          return users.map((u) => u.name).sort();
        }
      `,
      tests: [
        { name: 'sorted names', code: "assert.equal(typeof mod.namesSorted, 'function', 'export namesSorted'); const out = await mod.namesSorted([Promise.resolve({ name: 'zoe' }), Promise.resolve({ name: 'ada' }), Promise.resolve({ name: 'mia' })]); assert.deepStrictEqual(out, ['ada', 'mia', 'zoe']);" },
        { name: 'empty → []', code: 'assert.deepStrictEqual(await mod.namesSorted([]), []);' },
        { name: "completion order does not matter", code: "const late = new Promise((r) => setTimeout(() => r({ name: 'a' }), 5)); assert.deepStrictEqual(await mod.namesSorted([late, Promise.resolve({ name: 'c' }), Promise.resolve({ name: 'b' })]), ['a', 'b', 'c']);" },
      ],
      hints: ["Wait for all of them, then take the names and sort them.", 'Promise.all, then an ordinary map + sort on the resolved array.'],
      explanation:
        'Once the single await lands, the rest is the synchronous pipeline you already know: pluck, sort. Sorting ON the resolved data also makes the eventual order independent of both input order and completion order — sometimes the cleanest answer to ordering questions is to impose your own.',
    }),
    codeEx({
      slug: 'max-of-promises',
      title: 'Max of promised values',
      prompt: 'Export async `maxOf(promises)` (non-empty array of promises of numbers) returning the largest resolved value.',
      difficulty: 2,
      starter: 'export async function maxOf(promises) {\n  // your code here\n}\n',
      solution: 'export async function maxOf(promises) {\n  const nums = await Promise.all(promises);\n  return Math.max(...nums);\n}',
      tests: [
        { name: 'finds the max', code: "assert.equal(typeof mod.maxOf, 'function', 'export maxOf'); assert.equal(await mod.maxOf([Promise.resolve(3), Promise.resolve(9), Promise.resolve(1)]), 9);" },
        { name: 'single promise', code: 'assert.equal(await mod.maxOf([Promise.resolve(-5)]), -5);' },
        { name: "all values negative", code: "assert.equal(await mod.maxOf([Promise.resolve(-5), Promise.resolve(-2), Promise.resolve(-9)]), -2);" },
      ],
      hints: ["Wait for all of them, then find the largest number.", 'Resolve all, then spread into Math.max.'],
      explanation:
        'Another collapse-then-compute: one await turns the promises into numbers, and Math.max(...nums) does the rest. Trying to compare values as they arrive (racing) would give the FASTEST, not the largest — a distinction the combinators lesson makes precise.',
    }),
    codeEx({
      slug: 'in-batches-challenge',
      skills: ['async-control-flow'],
      title: 'Challenge: batched processing',
      prompt: code`
        Export async \`inBatches(items, size, fn)\`:
        process the items in consecutive batches of \`size\` — each batch runs in PARALLEL (Promise.all),
        but the next batch starts only after the previous one fully finishes.
        Return all results in input order. The tests verify both the concurrency cap and that batches actually run in parallel.
      `,
      difficulty: 3,
      starter: 'export async function inBatches(items, size, fn) {\n  // your code here\n}\n',
      solution: code`
        export async function inBatches(items, size, fn) {
          const results = [];
          for (let i = 0; i < items.length; i += size) {
            const batch = items.slice(i, i + size);
            const batchResults = await Promise.all(batch.map((item) => fn(item)));
            results.push(...batchResults);
          }
          return results;
        }
      `,
      tests: [
        { name: 'results in order', code: "assert.equal(typeof mod.inBatches, 'function', 'export inBatches'); const out = await mod.inBatches([1, 2, 3, 4, 5], 2, async (n) => n * 10); assert.deepStrictEqual(out, [10, 20, 30, 40, 50]);" },
        { name: 'concurrency capped at the batch size and batches parallel inside', code: "let active = 0; let maxActive = 0; const fn = (n) => { active += 1; if (active > maxActive) maxActive = active; return new Promise((resolve) => setTimeout(() => { active -= 1; resolve(n); }, 5)); }; const out = await mod.inBatches([1, 2, 3, 4], 2, fn); assert.deepStrictEqual(out, [1, 2, 3, 4]); assert.equal(maxActive, 2, 'expected exactly batch-size concurrency');" },
        { name: 'size larger than input', code: 'const out = await mod.inBatches([1, 2], 10, async (n) => n); assert.deepStrictEqual(out, [1, 2]);' },
      ],
      hints: [
        'An outer loop stepping by `size`; slice out each batch.',
        'Inside: batch.map(fn) + Promise.all — await it before the next slice.',
        'push(...batchResults) keeps the flat output in order.',
      ],
      explanation:
        'Batching is the middle ground: parallel enough to be fast, bounded enough not to flood an API or database. The structure is literally both patterns nested — sequential OVER batches (await per iteration), parallel WITHIN a batch (map + all). The in-flight counter hitting exactly 2 proves both properties at once: parallelism inside the batch, a hard cap across batches.',
    }),
  ]
);

// ---------- Lesson: error-handling-async ----------

const errorHandlingLesson = lesson(
  'error-handling-async',
  'Async Error Handling',
  `
## One error channel, several tools

A rejected promise is an error **in transit**: it does nothing until something observes it. Your tools:

- \`try { await p } catch (err)\` — the awaited rejection re-throws as a catchable exception.
- \`p.catch(fn)\` — handle on the chain.
- \`Promise.allSettled(promises)\` — **never rejects**; fulfills with one \`{ status, value | reason }\` record per input.

### Worked example

\`\`\`js
async function loadAll(ids) {
  const outcomes = await Promise.allSettled(ids.map(fetchItem));
  const values = [];
  const errors = [];
  for (const o of outcomes) {
    if (o.status === 'fulfilled') values.push(o.value);
    else errors.push(o.reason.message);
  }
  return { values, errors };
}
\`\`\`

Line by line: every fetch runs in parallel; failures do NOT abort the rest (contrast with \`Promise.all\`'s fail-fast). Each outcome is a plain object: \`{ status: 'fulfilled', value }\` or \`{ status: 'rejected', reason }\`. The loop sorts them into usable buckets — partial success as a first-class result.

**The trap to burn in**: \`try/catch\` only sees rejections you **await inside the block**. Creating a promise inside \`try\` and awaiting it later (or never) lets the rejection escape. An unobserved rejection becomes an **unhandled rejection**, which crashes modern Node processes.

### Common mistakes

- \`try { const p = fetchX(); } catch {}\` — catches nothing; the rejection happens after the block.
- Catching too early and returning \`undefined\` instead of re-throwing or returning a marked fallback — errors vanish silently.
- Using \`Promise.all\` when partial success matters.
`,
  [
    quiz({
      slug: 'quiz-try-await',
      prompt: 'When does `try/catch` catch a promise rejection?',
      options: [
        'Whenever the promise was created inside the try block, awaited or not',
        'Only when the rejecting promise is AWAITED inside the try block',
        'Never — promises require .catch',
        'Only for Error instances',
      ],
      answer: 1,
      explanation:
        'await converts a rejection into a locally-thrown exception — that is the only moment try/catch can see it. The promise’s birthplace is irrelevant; the await location decides.',
    }),
    quiz({
      slug: 'quiz-unawaited-escape',
      skills: ['error-handling'],
      prompt:
        'Inside `try { const p = mightReject(); doSync(); } catch (e) { ... }` the promise `p` rejects AFTER the block exits. What catches it?',
      options: [
        'The catch block, retroactively, once the promise rejects a moment later',
        'Nothing here; it becomes an unhandled rejection unless something later attaches a catch',
        'doSync()',
        'It is automatically retried',
      ],
      answer: 1,
      explanation:
        'The try block finished successfully; the rejection happens later, outside any handler. Un-observed rejections trigger the unhandledRejection event and by default crash modern Node. Every created promise needs an eventual await or .catch.',
    }),
    quiz({
      slug: 'quiz-allsettled-never-rejects',
      prompt: 'Can `Promise.allSettled(promises)` reject?',
      options: [
        'Yes, if every input rejects',
        'No — it always fulfills, with a status record per input',
        'Yes, on the first rejection, exactly as Promise.all does',
        'Only with non-Error reasons',
      ],
      answer: 1,
      explanation:
        'allSettled’s contract is total reporting: it waits for every input to settle and fulfills with the full list of outcomes. Failure is data in the records, never a rejection of the combinator itself — so no catch is needed around it.',
    }),
    quiz({
      slug: 'quiz-allsettled-shape',
      prompt: 'What are the exact record shapes `Promise.allSettled` produces?',
      options: [
        '`{ ok: true/false, data }`',
        "`{ status: 'fulfilled', value }` or `{ status: 'rejected', reason }`",
        "`{ state: 'done', result }`",
        'Just the values, in input order, with null in each slot whose promise failed',
      ],
      answer: 1,
      explanation:
        "Two fixed shapes keyed by `status`: fulfilled records carry `value`, rejected ones carry `reason` (the rejection error). Branching on `o.status === 'fulfilled'` is the canonical consumption pattern.",
    }),
    quiz({
      slug: 'quiz-swallowed-error',
      skills: ['error-handling'],
      prompt: 'What is wrong with `catch (err) { }` (an empty catch) around an awaited call?',
      options: [
        'It is a syntax error',
        'The failure is silently swallowed: callers carry on with undefined data and the bug shows up far away',
        'It re-throws automatically',
        'Nothing — an empty catch is best practice, because it keeps errors from crashing the server',
      ],
      answer: 1,
      explanation:
        'Catching obligates you to HANDLE: recover with a fallback, add context and re-throw, or at minimum record it. An empty catch converts a loud, located failure into silent corruption — the hardest class of bug to find.',
    }),
    quiz({
      slug: 'quiz-finally-cleanup',
      prompt: 'You must release a lock whether an awaited operation succeeds or fails. Where does the release go?',
      options: [
        'After the try/catch block, because code placed there always runs anyway, whatever happened',
        'In a `finally` block: it runs on success, on caught errors, AND on re-thrown ones',
        'In the catch block',
        'Before the try',
      ],
      answer: 1,
      explanation:
        'Code after try/catch is skipped when catch re-throws (or when there is no catch). finally is the only placement guaranteed to run on every exit path — success, handled failure, and propagating failure alike.',
    }),
    quiz({
      slug: 'quiz-catch-placement',
      prompt: 'Where should a try/catch for an awaited call generally live?',
      options: [
        'As close to the await as possible, always',
        'At the layer that can actually DO something about it (retry, fall back or report); others let it propagate',
        'In every function, around every single await, so that no rejection can ever escape upward',
        'Only at the program entry point',
      ],
      answer: 1,
      explanation:
        'Catching without a meaningful response just launders errors. Low-level code usually propagates (totalPrice-style); mid layers may add context and re-throw; the layer owning the user experience or the retry policy catches. Handler placement is an architecture decision, not a reflex.',
    }),
    outputEx({
      slug: 'output-try-catch-finally',
      skills: ['error-handling'],
      code: code`
        async function main() {
          try {
            await Promise.reject(new Error('boom'));
            console.log('unreached');
          } catch (err) {
            console.log('caught: ' + err.message);
          } finally {
            console.log('cleanup');
          }
          console.log('after');
        }
        main();
      `,
      explanation:
        "The awaited rejection throws into the catch ('caught: boom'), finally runs its cleanup, and — because the error was handled — execution continues past the block ('after'). The 'unreached' line was skipped the moment the await threw.",
    }),
    outputEx({
      slug: 'output-allsettled-statuses',
      skills: ['async-control-flow', 'error-handling'],
      code: code`
        Promise.allSettled([
          Promise.resolve(1),
          Promise.reject(new Error('nope')),
          Promise.resolve(3),
        ]).then((outcomes) => {
          for (const o of outcomes) {
            if (o.status === 'fulfilled') console.log('ok: ' + o.value);
            else console.log('err: ' + o.reason.message);
          }
        });
      `,
      difficulty: 2,
      hints: ['One record per input, in input order, failures included.'],
      explanation:
        'All three inputs report: ok 1, err nope, ok 3 — in input order. The rejection is DATA inside a fulfilled result, so no catch is involved anywhere. This is the shape to reach for whenever "some may fail" is normal.',
    }),
    outputEx({
      slug: 'output-catch-continue-loop',
      skills: ['error-handling'],
      code: code`
        async function risky(n) {
          if (n === 2) throw new Error('two is bad');
          return n * 10;
        }
        async function main() {
          for (const n of [1, 2, 3]) {
            try {
              console.log(await risky(n));
            } catch (err) {
              console.log('skip: ' + err.message);
            }
          }
          console.log('done');
        }
        main();
      `,
      difficulty: 2,
      hints: ['The try/catch is INSIDE the loop — what does that mean for item 3?'],
      explanation:
        "With the try/catch inside the loop, each item's failure is contained to its own iteration: 10, skip: two is bad, 30, done. Moved OUTSIDE the loop, the same catch would abort at item 2 and item 3 would never run — placement of the handler defines the blast radius.",
    }),
    outputEx({
      slug: 'output-finally-on-error',
      skills: ['error-handling'],
      code: code`
        async function load() {
          try {
            await Promise.reject(new Error('db down'));
          } finally {
            console.log('connection closed');
          }
        }
        load().catch((err) => console.log('escaped: ' + err.message));
      `,
      difficulty: 2,
      hints: ['try/finally with NO catch — does the error still propagate?'],
      explanation:
        "finally runs ('connection closed') even though nothing catches the error locally — and then the rejection CONTINUES outward, rejecting load()'s promise, where the chained .catch reports it. try/finally does cleanup without claiming to handle the failure.",
    }),
    ...variants(
      [
        {
          slug: 'safe-result',
          skills: ['error-handling'],
          title: 'Result object pattern',
          prompt:
            "The starter has async `fetchData(flag)` that throws when flag is false. Export async `safeResult(flag)` returning `{ ok: true, data }` on success or `{ ok: false, error: message }` on failure — never rejecting.",
          starter: code`
        async function fetchData(flag) {
          if (!flag) throw new Error('fetch failed');
          return { rows: 3 };
        }

        export async function safeResult(flag) {
          // your code here
        }
      `,
          sol: code`
        async function fetchData(flag) {
          if (!flag) throw new Error('fetch failed');
          return { rows: 3 };
        }

        export async function safeResult(flag) {
          try {
            const data = await fetchData(flag);
            return { ok: true, data };
          } catch (err) {
            return { ok: false, error: err.message };
          }
        }
      `,
          tests: [
            { name: 'success shape', code: "assert.equal(typeof mod.safeResult, 'function', 'export safeResult'); assert.deepStrictEqual(await mod.safeResult(true), { ok: true, data: { rows: 3 } });" },
            { name: 'failure shape, no rejection', code: "assert.deepStrictEqual(await mod.safeResult(false), { ok: false, error: 'fetch failed' });" },
            { name: "any falsy flag gives the failure shape", code: "for (const f of [0, '', null]) assert.deepStrictEqual(await mod.safeResult(f), { ok: false, error: 'fetch failed' }); assert.equal((await mod.safeResult('yes')).ok, true);" },
          ],
          nudge: "Both outcomes return an object; neither path may reject.",
          hint: 'try returns the ok shape; catch returns the error shape.',
          why: 'Converting exceptions into a discriminated `{ ok, ... }` union moves error handling from control flow into data — callers branch on ok instead of wrapping every call in try/catch. This is the Result pattern that Rust and Go bake into their languages.',
        },
        {
          slug: 'guard-wrapper',
          skills: ['error-handling', 'higher-order-functions'],
          title: 'guard(fn)',
          prompt:
            'Export `guard(fn)` taking an async function and returning a wrapped async function with the same arguments — but any rejection becomes a resolved `null`.',
          starter: 'export function guard(fn) {\n  // your code here\n}\n',
          sol: code`
        export function guard(fn) {
          return async (...args) => {
            try {
              return await fn(...args);
            } catch {
              return null;
            }
          };
        }
      `,
          tests: [
            { name: 'passes success through', code: "assert.equal(typeof mod.guard, 'function', 'export guard'); const safe = mod.guard(async (n) => n * 2); assert.equal(await safe(21), 42);" },
            { name: 'rejection → null', code: "const safe = mod.guard(async () => { throw new Error('x'); }); assert.equal(await safe(), null);" },
            { name: 'arguments forwarded', code: "const safe = mod.guard(async (a, b) => a + b); assert.equal(await safe('x', 'y'), 'xy');" },
          ],
          nudge: "Return a new async function that calls fn and turns any rejection into null.",
          hint: 'A factory returning an async wrapper: try { return await fn(...args) } catch { return null }.',
          why: 'guard is withDefault from the composition lesson, ported to the rejection channel — a higher-order error policy you configure once and apply to many functions. `return await` (not just return) is what pins the rejection inside the try.',
        },
        {
          slug: 'settle-all-manual',
          skills: ['async-control-flow', 'error-handling'],
          title: 'Implement allSettled',
          prompt: code`
        Export async \`settleAll(promises)\` that reimplements Promise.allSettled for an array:
        return (in input order) \`{ status: 'fulfilled', value }\` or \`{ status: 'rejected', reason }\` records — \`reason\` being the rejection ERROR itself. Do not use Promise.allSettled.
      `,
          starter: 'export async function settleAll(promises) {\n  // your code here\n}\n',
          sol: code`
        export async function settleAll(promises) {
          return Promise.all(
            promises.map((p) =>
              Promise.resolve(p).then(
                (value) => ({ status: 'fulfilled', value }),
                (reason) => ({ status: 'rejected', reason })
              )
            )
          );
        }
      `,
          tests: [
            { name: 'mixed outcomes, input order', code: "assert.equal(typeof mod.settleAll, 'function', 'export settleAll'); const out = await mod.settleAll([Promise.resolve(1), Promise.reject(new Error('bad'))]); assert.equal(out[0].status, 'fulfilled'); assert.equal(out[0].value, 1); assert.equal(out[1].status, 'rejected'); assert.equal(out[1].reason.message, 'bad');" },
            { name: 'empty → []', code: 'assert.deepStrictEqual(await mod.settleAll([]), []);' },
            { name: "the reason is the error object itself", code: "const err = new Error('x'); const r = await mod.settleAll([Promise.reject(err), Promise.resolve(0)]); assert.equal(r[0].reason, err); assert.deepStrictEqual(r[1], { status: 'fulfilled', value: 0 }); assert.equal(r.length, 2);" },
          ],
          nudge: "Turn each promise into one that always fulfills with a record, then wait for all of them.",
          hint: 'Map each promise through the two-argument .then that returns a record for EITHER outcome — then Promise.all is safe because nothing can reject anymore.',
          why: 'The trick is neutralizing each promise FIRST: the two-argument .then converts both tracks into fulfilled record objects (describeSettled from the chaining lesson, mapped). Once nothing can reject, fail-fast Promise.all is perfectly safe as the collector.',
        },
        {
          slug: 'collect-errors',
          reviewOf: 'async-js/patterns/error-handling-async/run-report-challenge',
          skills: ['async-control-flow', 'error-handling'],
          title: 'Partial success report',
          prompt:
            "Export async `collectErrors(promises)` returning `{ values, errors }`: `values` holds the fulfilled values and `errors` the rejection MESSAGES, each in input order. Use Promise.allSettled.",
          starter: 'export async function collectErrors(promises) {\n  // your code here\n}\n',
          sol: code`
        export async function collectErrors(promises) {
          const outcomes = await Promise.allSettled(promises);
          const values = [];
          const errors = [];
          for (const o of outcomes) {
            if (o.status === 'fulfilled') values.push(o.value);
            else errors.push(o.reason.message);
          }
          return { values, errors };
        }
      `,
          tests: [
            { name: 'splits values and errors', code: "assert.equal(typeof mod.collectErrors, 'function', 'export collectErrors'); const out = await mod.collectErrors([Promise.resolve(1), Promise.reject(new Error('a')), Promise.resolve(2), Promise.reject(new Error('b'))]); assert.deepStrictEqual(out, { values: [1, 2], errors: ['a', 'b'] });" },
            { name: 'all succeed', code: "assert.deepStrictEqual(await mod.collectErrors([Promise.resolve('x')]), { values: ['x'], errors: [] });" },
            { name: "everything fails", code: "assert.deepStrictEqual(await mod.collectErrors([Promise.reject(new Error('a')), Promise.reject(new Error('b'))]), { values: [], errors: ['a', 'b'] });" },
          ],
          nudge: "Wait for every outcome, then sort the records into values and error messages.",
          hint: 'allSettled, then partition by status (the partition pattern from the callbacks lesson).',
          why: 'allSettled plus a partition gives the report every batch job wants: what worked, what failed, nothing aborted. Extracting .message keeps the errors serializable — ready for a log line or an HTTP response.',
        },
        {
          slug: 'first-success',
          skills: ['async-control-flow', 'error-handling'],
          title: 'Try fallbacks in order',
          prompt:
            "Export async `firstSuccess(fns)` — an array of async functions. Call them ONE AT A TIME, in order, returning the first fulfilled result. If every one rejects, throw `new Error('all failed')`.",
          starter: 'export async function firstSuccess(fns) {\n  // your code here\n}\n',
          sol: code`
        export async function firstSuccess(fns) {
          for (const fn of fns) {
            try {
              return await fn();
            } catch {
              // try the next one
            }
          }
          throw new Error('all failed');
        }
      `,
          tests: [
            { name: 'returns the first success', code: "assert.equal(typeof mod.firstSuccess, 'function', 'export firstSuccess'); const result = await mod.firstSuccess([async () => { throw new Error('a'); }, async () => 'second works', async () => 'never called']); assert.equal(result, 'second works');" },
            { name: 'stops after a success', code: "let third = false; await mod.firstSuccess([async () => 'first', async () => { third = true; return 'x'; }]); assert.equal(third, false, 'later fns must not run');" },
            { name: 'all fail → throws', code: "await assert.rejects(mod.firstSuccess([async () => { throw new Error('a'); }, async () => { throw new Error('b'); }]), /all failed/);" },
          ],
          nudge: "Try the functions one at a time and return the first result that does not reject.",
          hint: 'Loop with try/catch; return inside try short-circuits; after the loop, throw.',
          why: 'Primary-then-fallback (cache → database → default) must be sequential — you only pay for the fallback when the primary fails. The empty catch here is legitimate because the handling IS "move on", and the post-loop throw guarantees total failure stays loud.',
        },
        {
          slug: 'is-rejected',
          skills: ['error-handling'],
          title: 'Probe a promise',
          prompt: 'Export async `isRejected(p)` returning `true` if the promise rejects and `false` if it fulfills — never itself rejecting.',
          starter: 'export async function isRejected(p) {\n  // your code here\n}\n',
          sol: code`
        export async function isRejected(p) {
          try {
            await p;
            return false;
          } catch {
            return true;
          }
        }
      `,
          tests: [
            { name: 'fulfilled → false', code: "assert.equal(typeof mod.isRejected, 'function', 'export isRejected'); assert.equal(await mod.isRejected(Promise.resolve(1)), false);" },
            { name: 'rejected → true', code: "assert.equal(await mod.isRejected(Promise.reject(new Error('x'))), true);" },
            { name: "a non-Error rejection and an undefined value", code: "assert.equal(await mod.isRejected(Promise.reject('plain')), true); assert.equal(await mod.isRejected(Promise.resolve(undefined)), false);" },
          ],
          nudge: "Await the promise; reaching the catch block means it rejected.",
          hint: 'Await in a try; the catch is the "yes" branch.',
          why: 'The outcome becomes a boolean — error-as-data in its smallest form. Test suites use exactly this to assert "this call must fail" without letting the failure escape (assert.rejects is this function with assertions attached).',
        },
        {
          slug: 'fallback-chain',
          skills: ['async-control-flow', 'error-handling'],
          title: 'Fallback to a second promise',
          prompt:
            'Export `withBackup(primary, backup)` taking two promises: fulfill with `primary`’s value, or — only if primary rejects — with `backup`’s value. If BOTH reject, reject with the BACKUP’s error.',
          starter: 'export function withBackup(primary, backup) {\n  // your code here\n}\n',
          sol: 'export function withBackup(primary, backup) {\n  return primary.catch(() => backup);\n}',
          tests: [
            { name: 'primary wins when it works', code: "assert.equal(typeof mod.withBackup, 'function', 'export withBackup'); assert.equal(await mod.withBackup(Promise.resolve('main'), Promise.resolve('spare')), 'main');" },
            { name: 'backup used on primary failure', code: "assert.equal(await mod.withBackup(Promise.reject(new Error('down')), Promise.resolve('spare')), 'spare');" },
            { name: 'both fail → backup error', code: "await assert.rejects(mod.withBackup(Promise.reject(new Error('p')), Promise.reject(new Error('b'))), /b/);" },
          ],
          nudge: "Use backup only when primary rejects; returning backup from catch adopts its outcome.",
          hint: 'Returning a promise FROM a .catch makes the chain adopt it — outcome and all.',
          why: 'Returning the backup promise from catch splices it into the chain: its fulfillment heals the failure, its rejection becomes the new rejection. One line expresses "try A, else B" — flattening doing the work.',
        },
        {
          slug: 'all-ok',
          skills: ['async-control-flow', 'error-handling'],
          title: 'Did everything succeed?',
          prompt: 'Export async `allOk(promises)` returning `true` when EVERY promise fulfills and `false` if any rejects — never rejecting itself.',
          starter: 'export async function allOk(promises) {\n  // your code here\n}\n',
          sol: code`
        export async function allOk(promises) {
          const outcomes = await Promise.allSettled(promises);
          return outcomes.every((o) => o.status === 'fulfilled');
        }
      `,
          tests: [
            { name: 'all fulfill → true', code: "assert.equal(typeof mod.allOk, 'function', 'export allOk'); assert.equal(await mod.allOk([Promise.resolve(1), Promise.resolve(2)]), true);" },
            { name: 'one rejects → false', code: "assert.equal(await mod.allOk([Promise.resolve(1), Promise.reject(new Error('x'))]), false);" },
            { name: 'empty → true', code: 'assert.equal(await mod.allOk([]), true);' },
          ],
          nudge: "Wait for every outcome, then check that each one fulfilled.",
          hint: 'allSettled, then every() over the statuses.',
          why: 'allSettled waits for the complete picture, then every() reduces it to one boolean — the async version of myEvery. A try/catch around Promise.all would also work but abandons the remaining outcomes mid-flight.',
        },
        {
          slug: 'message-of',
          skills: ['error-handling'],
          title: 'Describe outcome as a string',
          prompt: "Export `messageOf(p)` returning a promise that always fulfills with a string: `'ok: ' + value` when `p` fulfills, `'error: ' + message` when it rejects.",
          starter: 'export function messageOf(p) {\n  // your code here\n}\n',
          sol: "export function messageOf(p) {\n  return p.then(\n    (value) => 'ok: ' + value,\n    (err) => 'error: ' + err.message\n  );\n}",
          tests: [
            { name: 'fulfilled string', code: "assert.equal(typeof mod.messageOf, 'function', 'export messageOf'); assert.equal(await mod.messageOf(Promise.resolve(42)), 'ok: 42');" },
            { name: 'rejected string', code: "assert.equal(await mod.messageOf(Promise.reject(new Error('down'))), 'error: down');" },
            { name: "falsy values are formatted too", code: "assert.equal(await mod.messageOf(Promise.resolve(0)), 'ok: 0'); assert.equal(await mod.messageOf(Promise.reject(new Error(''))), 'error: ');" },
          ],
          nudge: "Each outcome gets its own string format, and the result always fulfills.",
          hint: 'Two-argument .then — one formatter per track.',
          why: 'Both tracks converge to a single string type, ready for logs or UI status lines. The two-argument then is exactly right here because neither formatter can throw — the caveat from the chaining lesson does not bite.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'errors-only',
      skills: ['async-control-flow', 'error-handling'],
      title: 'Harvest the failures',
      prompt: 'Export async `errorsOnly(promises)` returning ONLY the rejection messages (in input order), ignoring all fulfilled values. All fulfilled → `[]`.',
      difficulty: 2,
      starter: 'export async function errorsOnly(promises) {\n  // your code here\n}\n',
      solution: code`
        export async function errorsOnly(promises) {
          const outcomes = await Promise.allSettled(promises);
          return outcomes
            .filter((o) => o.status === 'rejected')
            .map((o) => o.reason.message);
        }
      `,
      tests: [
        { name: 'collects messages in order', code: "assert.equal(typeof mod.errorsOnly, 'function', 'export errorsOnly'); assert.deepStrictEqual(await mod.errorsOnly([Promise.reject(new Error('a')), Promise.resolve(1), Promise.reject(new Error('b'))]), ['a', 'b']);" },
        { name: 'no failures → []', code: 'assert.deepStrictEqual(await mod.errorsOnly([Promise.resolve(1)]), []);' },
        { name: "input order, not rejection timing", code: "const slow = new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 5)); assert.deepStrictEqual(await mod.errorsOnly([slow, Promise.reject(new Error('fast')), Promise.resolve(1)]), ['slow', 'fast']);" },
      ],
      hints: ["Wait for every outcome and keep only the messages of the rejected ones.", 'allSettled, filter for rejected, map to reason.message.'],
      explanation:
        'The mirror image of settledValues: here the failures are the payload — exactly what an error-summary toast or an import log wants. filter-then-map over outcome records is becoming the signature move of this lesson: async results as plain data.',
    }),
    codeEx({
      slug: 'fix-try-without-await',
      skills: ['error-handling', 'async-control-flow'],
      title: 'Fix: the catch that catches nothing',
      prompt:
        'This `loadSafely` is broken: the catch never fires because the promise is returned WITHOUT being awaited, so rejections escape to the caller. Fix it so failures return `\'fallback\'` as intended.',
      difficulty: 2,
      starter: code`
        async function mayFail(flag) {
          if (!flag) throw new Error('nope');
          return 'real data';
        }

        export async function loadSafely(flag) {
          try {
            return mayFail(flag); // bug: not awaited!
          } catch {
            return 'fallback';
          }
        }
      `,
      solution: code`
        async function mayFail(flag) {
          if (!flag) throw new Error('nope');
          return 'real data';
        }

        export async function loadSafely(flag) {
          try {
            return await mayFail(flag);
          } catch {
            return 'fallback';
          }
        }
      `,
      tests: [
        { name: 'success path unchanged', code: "assert.equal(typeof mod.loadSafely, 'function', 'export loadSafely'); assert.equal(await mod.loadSafely(true), 'real data');" },
        { name: 'failure returns the fallback (not a rejection)', code: "assert.equal(await mod.loadSafely(false), 'fallback');" },
        { name: "every falsy flag falls back", code: "for (const f of [0, '', null]) assert.equal(await mod.loadSafely(f), 'fallback'); assert.equal(await mod.loadSafely('yes'), 'real data');" },
      ],
      hints: [
        'return mayFail(flag) hands back a PENDING promise; the try block exits successfully before it rejects.',
        'return await — the await forces the rejection to happen inside the try.',
      ],
      explanation:
        'Without await, the function returns the pending promise and the try block completes — the later rejection happens outside any handler, so the caller gets the raw error and `\'fallback\'` is dead code. `return await` is the one place where the usually-redundant await is load-bearing: it materializes the rejection inside the try. Linters flag no-return-await EXCEPT in try blocks for exactly this reason.',
    }),
    codeEx({
      slug: 'run-report-challenge',
      skills: ['async-control-flow', 'error-handling'],
      title: 'Challenge: task runner report',
      prompt: code`
        Export async \`runReport(tasks)\` where each task is \`{ name, fn }\` (fn is async, no arguments).
        Run ALL tasks in parallel and return:
        \`{ succeeded: [names...], failed: [{ name, message }...] }\`
        with both lists in the original task order. One failing task must not affect the others.
      `,
      difficulty: 3,
      starter: 'export async function runReport(tasks) {\n  // your code here\n}\n',
      solution: code`
        export async function runReport(tasks) {
          const outcomes = await Promise.allSettled(tasks.map((t) => t.fn()));
          const succeeded = [];
          const failed = [];
          outcomes.forEach((o, i) => {
            if (o.status === 'fulfilled') succeeded.push(tasks[i].name);
            else failed.push({ name: tasks[i].name, message: o.reason.message });
          });
          return { succeeded, failed };
        }
      `,
      tests: [
        { name: 'mixed report in order', code: "assert.equal(typeof mod.runReport, 'function', 'export runReport'); const report = await mod.runReport([{ name: 'a', fn: async () => 1 }, { name: 'b', fn: async () => { throw new Error('disk'); } }, { name: 'c', fn: async () => 3 }]); assert.deepStrictEqual(report, { succeeded: ['a', 'c'], failed: [{ name: 'b', message: 'disk' }] });" },
        { name: 'all succeed', code: "const report = await mod.runReport([{ name: 'only', fn: async () => 'x' }]); assert.deepStrictEqual(report, { succeeded: ['only'], failed: [] });" },
        { name: 'empty tasks', code: 'assert.deepStrictEqual(await mod.runReport([]), { succeeded: [], failed: [] });' },
      ],
      hints: [
        'tasks.map((t) => t.fn()) starts everything in parallel; allSettled collects without aborting.',
        'Outcomes arrive in input order — index i links each outcome back to tasks[i].name.',
      ],
      explanation:
        'The index alignment guaranteed by allSettled (outcome i belongs to input i) is what lets you reattach names to results — no bookkeeping inside the tasks themselves. Parallel execution, total reporting, order preserved: this is the shape of CI pipelines, health checks, and bulk-import summaries. Note how the design simply combines earlier pieces: mapAsync’s start-everything, settleAll’s records, and partition.',
    }),
  ]
);

// ---------- Lesson: combinators ----------

const combinatorsLesson = lesson(
  'combinators',
  'Promise Combinators',
  `
## Four ways to combine promises

| Combinator | Settles when... | Result |
|---|---|---|
| \`Promise.all\` | all fulfill (or one rejects) | array of values — fail-fast |
| \`Promise.allSettled\` | all settle | array of \`{status, ...}\` records — never rejects |
| \`Promise.race\` | the FIRST input settles (either way) | that value or that rejection |
| \`Promise.any\` | the first input FULFILLS | that value; rejects only if ALL reject (\`AggregateError\`) |

### race vs any — the crucial difference

\`\`\`js
const failFast = Promise.reject(new Error('instant failure'));
const slowOk = new Promise((r) => setTimeout(() => r('ok'), 20));

await Promise.race([failFast, slowOk]);  // throws 'instant failure' — first SETTLED wins
await Promise.any([failFast, slowOk]);   // 'ok' — rejections are skipped
\`\`\`

\`race\` mirrors whatever happens first, good or bad — that makes it the tool for **timeouts** (race the work against a rejection timer). \`any\` is optimistic: first success wins, failures are ignored unless EVERYONE fails, in which case you get an \`AggregateError\` whose \`.errors\` array holds every reason.

Edge cases worth knowing: \`race([])\` stays **pending forever** (nothing can settle it); \`any([])\` rejects immediately with an AggregateError.

Under the hood these are small loops over "attach a handler to each input" — exploiting the fact that a promise **settles only once**, so whichever input calls resolve/reject first wins and the rest are ignored. You will build \`race\` and \`all\` yourself below.

### Common mistakes

- Using \`race\` for "first successful result" — a fast failure beats a slow success. That job belongs to \`any\`.
- Forgetting that the "losing" operations keep running; race/any just stop *waiting*.
`,
  [
    quiz({
      slug: 'quiz-race-first-settled',
      prompt: '`Promise.race([a, b])` — `a` REJECTS after 5ms, `b` fulfills after 20ms. What happens?',
      options: [
        "Fulfills with b's value, because race ignores rejections and waits for a success",
        "Rejects at ~5ms with a's error: the first SETTLEMENT wins, fulfilled or rejected",
        'Fulfills with both',
        'Stays pending',
      ],
      answer: 1,
      explanation:
        'race mirrors the first settlement of any kind. A fast failure beats a slow success — which is exactly the behavior a timeout needs, and exactly the wrong behavior for "first good answer" (that is any).',
    }),
    quiz({
      slug: 'quiz-any-aggregate',
      prompt: 'When does `Promise.any(promises)` reject, and with what?',
      options: [
        'On the first rejection, with that error, just like Promise.all does',
        'Only when EVERY input rejects, with an AggregateError whose .errors lists all reasons',
        'Never',
        'After a 30s timeout',
      ],
      answer: 1,
      explanation:
        'any skips rejections while any hope of success remains. Total failure produces an AggregateError carrying every individual reason in .errors — so no information is lost, unlike race which reports only the first.',
    }),
    quiz({
      slug: 'quiz-combinator-matchup',
      skills: ['async-control-flow'],
      prompt: 'Match the job to the combinator: (1) need every result, abort on any failure; (2) first success among mirrors; (3) timeout a fetch; (4) full report, failures included.',
      options: [
        '1-race, 2-all, 3-any, 4-allSettled',
        '1-all, 2-any, 3-race, 4-allSettled',
        '1-allSettled, 2-race, 3-any, 4-all',
        '1-any, 2-all, 3-allSettled, 4-race',
      ],
      answer: 1,
      explanation:
        'all = everything-or-abort; any = first fulfillment (mirror servers); race = first settlement (deadlines); allSettled = total reporting. Internalize the table and combinator choice becomes mechanical.',
    }),
    quiz({
      slug: 'quiz-race-empty',
      prompt: 'What does `Promise.race([])` do?',
      options: [
        'Fulfills with undefined',
        'Rejects with a RangeError, because race needs at least one input',
        'Stays pending FOREVER, since no input could ever settle it',
        'Fulfills with []',
      ],
      answer: 2,
      explanation:
        'race settles when an input settles; with zero inputs that never happens. An accidental empty array fed to race produces a hang with no error — a genuinely nasty bug to trace. (any([]) instead rejects immediately with an AggregateError.)',
    }),
    quiz({
      slug: 'quiz-losers-keep-running',
      prompt: 'After `Promise.race([slowQuery, timeout])` rejects via the timeout, what happens to `slowQuery`?',
      options: [
        'It is cancelled automatically',
        'It keeps running to completion; race only stopped WAITING for it, and its result is ignored',
        'It rejects too',
        'It restarts',
      ],
      answer: 1,
      explanation:
        'Promises are not cancellable by combinators: race/any affect who you listen to, not what executes. The abandoned operation still consumes resources and may still have side effects — true cancellation needs AbortController, a separate mechanism.',
    }),
    outputEx({
      slug: 'output-race-fast-wins',
      code: code`
        const slow = new Promise((resolve) => setTimeout(() => resolve('slow'), 40));
        const fast = Promise.resolve('fast');
        Promise.race([slow, fast]).then((winner) => console.log(winner));
      `,
      explanation:
        "fast is already settled, so it wins the race instantly — 'fast' prints and slow's eventual value is simply never read. First settlement, not array position, decides.",
    }),
    outputEx({
      slug: 'output-race-rejection-wins',
      skills: ['async-control-flow'],
      code: code`
        const failNow = Promise.reject(new Error('fast failure'));
        const okLater = new Promise((resolve) => setTimeout(() => resolve('ok'), 30));
        Promise.race([failNow, okLater])
          .then((v) => console.log('value: ' + v))
          .catch((err) => console.log('rejected: ' + err.message));
      `,
      difficulty: 2,
      hints: ['race propagates the first SETTLEMENT — including rejections.'],
      explanation:
        "The immediate rejection settles the race before the 30ms success exists — 'rejected: fast failure'. This is the race-vs-any dividing line: swap in Promise.any and the output becomes 'value: ok'.",
    }),
    outputEx({
      slug: 'output-any-skips-rejection',
      code: code`
        const failNow = Promise.reject(new Error('mirror 1 down'));
        const okLater = new Promise((resolve) => setTimeout(() => resolve('mirror 2'), 10));
        Promise.any([failNow, okLater]).then((v) => console.log('got: ' + v));
      `,
      difficulty: 2,
      hints: ['any ignores rejections while a success is still possible.'],
      explanation:
        "any shrugs off the instant failure and waits: 10ms later the second mirror fulfills and 'got: mirror 2' prints. Same inputs as the previous exercise, opposite outcome — choose the combinator by which outcome you want.",
    }),
    outputEx({
      slug: 'output-any-aggregate',
      skills: ['async-control-flow', 'error-handling'],
      code: code`
        Promise.any([
          Promise.reject(new Error('mirror A down')),
          Promise.reject(new Error('mirror B down')),
        ]).catch((err) => {
          console.log(err.constructor.name);
          console.log(err.errors.length);
          console.log(err.errors[1].message);
        });
      `,
      difficulty: 2,
      hints: ['Total failure of any produces a special error type carrying ALL reasons.'],
      explanation:
        'With every input rejected, any rejects with an AggregateError whose .errors array preserves each individual reason in input order — name, 2, and the second message. Nothing is lost, unlike race, which would have reported only mirror A.',
    }),
    ...variants(
      [
        {
          slug: 'fastest-value',
          skills: ['async-control-flow'],
          title: 'First settled value',
          prompt: 'Export `fastest(promises)` returning a promise of whichever input settles first (use Promise.race).',
          starter: 'export function fastest(promises) {\n  // your code here\n}\n',
          sol: 'export function fastest(promises) {\n  return Promise.race(promises);\n}',
          tests: [
            { name: 'immediate beats delayed', code: "assert.equal(typeof mod.fastest, 'function', 'export fastest'); const slow = new Promise((resolve) => setTimeout(() => resolve('slow'), 30)); assert.equal(await mod.fastest([slow, Promise.resolve('quick')]), 'quick');" },
            { name: 'single promise', code: "assert.equal(await mod.fastest([Promise.resolve(1)]), 1);" },
            { name: "a fast rejection beats a slow value", code: "const slow = new Promise((r) => setTimeout(() => r('slow'), 10)); await assert.rejects(mod.fastest([slow, Promise.reject(new Error('quick fail'))]), /quick fail/);" },
          ],
          nudge: "Whichever input settles first decides the result, value or rejection.",
          hint: 'This one IS Promise.race.',
          why: 'A thin wrapper, but naming it documents intent at call sites. The delayed-vs-immediate test shows settlement time (not array order) picking the winner.',
        },
        {
          slug: 'first-fulfilled',
          skills: ['async-control-flow'],
          title: 'First success or clean error',
          prompt: "Export async `firstFulfilled(promises)` returning the first FULFILLED value (Promise.any). If all reject, throw `new Error('none fulfilled')` instead of the AggregateError.",
          starter: 'export async function firstFulfilled(promises) {\n  // your code here\n}\n',
          sol: code`
        export async function firstFulfilled(promises) {
          try {
            return await Promise.any(promises);
          } catch {
            throw new Error('none fulfilled');
          }
        }
      `,
          tests: [
            { name: 'skips a rejection', code: "assert.equal(typeof mod.firstFulfilled, 'function', 'export firstFulfilled'); assert.equal(await mod.firstFulfilled([Promise.reject(new Error('x')), Promise.resolve('win')]), 'win');" },
            { name: 'all reject → clean error', code: "await assert.rejects(mod.firstFulfilled([Promise.reject(new Error('a')), Promise.reject(new Error('b'))]), /none fulfilled/);" },
            { name: "first in time, not in array order; an empty list", code: "const slow = new Promise((r) => setTimeout(() => r('slow'), 10)); assert.equal(await mod.firstFulfilled([slow, Promise.resolve('fast')]), 'fast'); await assert.rejects(mod.firstFulfilled([]), { message: 'none fulfilled' });" },
          ],
          nudge: "Rejections are skipped until one input fulfills; if none does, throw the clean error.",
          hint: 'await Promise.any in a try; translate the AggregateError in the catch.',
          why: 'any does the heavy lifting; the catch swaps its AggregateError for a domain-specific message — the rethrow-with-context pattern applied to a combinator. Callers see your API’s vocabulary, not the engine’s.',
        },
        {
          slug: 'all-or-null',
          skills: ['async-control-flow', 'error-handling'],
          title: 'All or nothing, softly',
          prompt: 'Export `allOrNull(promises)` returning a promise of the array of ALL values — or `null` (not a rejection) if any input rejects.',
          starter: 'export function allOrNull(promises) {\n  // your code here\n}\n',
          sol: 'export function allOrNull(promises) {\n  return Promise.all(promises).catch(() => null);\n}',
          tests: [
            { name: 'all fulfill → values', code: "assert.equal(typeof mod.allOrNull, 'function', 'export allOrNull'); assert.deepStrictEqual(await mod.allOrNull([Promise.resolve(1), Promise.resolve(2)]), [1, 2]);" },
            { name: 'one rejects → null', code: "assert.equal(await mod.allOrNull([Promise.resolve(1), Promise.reject(new Error('x'))]), null);" },
            { name: "an empty list and falsy values", code: "assert.deepStrictEqual(await mod.allOrNull([]), []); assert.deepStrictEqual(await mod.allOrNull([Promise.resolve(0), Promise.resolve(null)]), [0, null]);" },
          ],
          nudge: "Wait for all of them; one rejection turns the whole answer into null.",
          hint: 'Promise.all with one .catch on the end.',
          why: 'all’s fail-fast plus catch-to-null gives "complete set or nothing" as a plain value. When the pieces are only useful together (all config sections, all chunks), partial results are noise — null says so cleanly.',
        },
        {
          slug: 'count-fulfilled',
          skills: ['async-control-flow'],
          title: 'Count the successes',
          prompt: 'Export async `countFulfilled(promises)` returning HOW MANY inputs fulfilled (never rejecting).',
          starter: 'export async function countFulfilled(promises) {\n  // your code here\n}\n',
          sol: code`
        export async function countFulfilled(promises) {
          const outcomes = await Promise.allSettled(promises);
          return outcomes.filter((o) => o.status === 'fulfilled').length;
        }
      `,
          tests: [
            { name: 'counts mixed outcomes', code: "assert.equal(typeof mod.countFulfilled, 'function', 'export countFulfilled'); assert.equal(await mod.countFulfilled([Promise.resolve(1), Promise.reject(new Error('x')), Promise.resolve(2)]), 2);" },
            { name: 'empty → 0', code: 'assert.equal(await mod.countFulfilled([]), 0);' },
            { name: "all rejected, and undefined values count", code: "assert.equal(await mod.countFulfilled([Promise.reject(new Error('a')), Promise.reject(new Error('b'))]), 0); assert.equal(await mod.countFulfilled([Promise.resolve(undefined)]), 1);" },
          ],
          nudge: "Wait for every outcome and count the fulfilled ones.",
          hint: 'allSettled, filter by status, length.',
          why: 'Health dashboards in one line: "17 of 20 checks passing" is allSettled + filter + length. The combinator guarantees you wait for everyone before counting.',
        },
        {
          slug: 'partition-settled',
          skills: ['async-control-flow', 'data-transformation'],
          title: 'Partition outcomes',
          prompt: "Export async `partitionSettled(promises)` returning `{ fulfilled: [values], rejected: [messages] }` — each list in input order.",
          starter: 'export async function partitionSettled(promises) {\n  // your code here\n}\n',
          sol: code`
        export async function partitionSettled(promises) {
          const outcomes = await Promise.allSettled(promises);
          const fulfilled = [];
          const rejected = [];
          for (const o of outcomes) {
            if (o.status === 'fulfilled') fulfilled.push(o.value);
            else rejected.push(o.reason.message);
          }
          return { fulfilled, rejected };
        }
      `,
          tests: [
            { name: 'splits both ways', code: "assert.equal(typeof mod.partitionSettled, 'function', 'export partitionSettled'); assert.deepStrictEqual(await mod.partitionSettled([Promise.resolve('a'), Promise.reject(new Error('b')), Promise.resolve('c')]), { fulfilled: ['a', 'c'], rejected: ['b'] });" },
            { name: 'nothing rejected', code: "assert.deepStrictEqual(await mod.partitionSettled([Promise.resolve(1)]), { fulfilled: [1], rejected: [] });" },
            { name: "falsy values and only rejections", code: "assert.deepStrictEqual(await mod.partitionSettled([Promise.resolve(0), Promise.reject(new Error('x'))]), { fulfilled: [0], rejected: ['x'] }); assert.deepStrictEqual(await mod.partitionSettled([Promise.reject(new Error('y'))]), { fulfilled: [], rejected: ['y'] });" },
          ],
          nudge: "Wait for every outcome, then split values and messages into two lists.",
          hint: 'The partition pattern over allSettled records.',
          why: 'Identical in spirit to collectErrors from the last lesson with a different output shape — demonstrating that once outcomes are DATA, reshaping them is ordinary array work, no promise machinery required.',
        },
        {
          slug: 'settled-values',
          skills: ['async-control-flow'],
          title: 'Keep only the successes',
          prompt: 'Export async `settledValues(promises)` returning JUST the fulfilled values in input order, silently dropping rejections.',
          starter: 'export async function settledValues(promises) {\n  // your code here\n}\n',
          sol: code`
        export async function settledValues(promises) {
          const outcomes = await Promise.allSettled(promises);
          return outcomes
            .filter((o) => o.status === 'fulfilled')
            .map((o) => o.value);
        }
      `,
          tests: [
            { name: 'drops the failures', code: "assert.equal(typeof mod.settledValues, 'function', 'export settledValues'); assert.deepStrictEqual(await mod.settledValues([Promise.resolve(1), Promise.reject(new Error('x')), Promise.resolve(3)]), [1, 3]);" },
            { name: 'all fail → []', code: "assert.deepStrictEqual(await mod.settledValues([Promise.reject(new Error('a'))]), []);" },
            { name: "falsy values are kept", code: "assert.deepStrictEqual(await mod.settledValues([Promise.resolve(0), Promise.reject(new Error('x')), Promise.resolve('')]), [0, '']);" },
          ],
          nudge: "Wait for every outcome and keep only the fulfilled values.",
          hint: 'filter then map over the allSettled records.',
          why: 'Best-effort aggregation — show the search results that came back, skip the shards that timed out. Deliberately dropping errors is a policy decision; this helper makes it explicit and greppable instead of accidental.',
        },
        {
          slug: 'my-race',
          reviewOf: 'async-js/patterns/combinators/my-all-challenge',
          skills: ['async-control-flow'],
          title: 'Implement race',
          prompt:
            'Export `myRace(promises)` (non-empty array) reimplementing Promise.race with `new Promise`: settle with whichever input settles first, value or rejection. Do not use Promise.race.',
          starter: 'export function myRace(promises) {\n  // your code here\n}\n',
          sol: code`
        export function myRace(promises) {
          return new Promise((resolve, reject) => {
            for (const p of promises) {
              Promise.resolve(p).then(resolve, reject);
            }
          });
        }
      `,
          tests: [
            { name: 'first fulfillment wins', code: "assert.equal(typeof mod.myRace, 'function', 'export myRace'); const slow = new Promise((resolve) => setTimeout(() => resolve('slow'), 30)); assert.equal(await mod.myRace([slow, Promise.resolve('quick')]), 'quick');" },
            { name: 'first rejection wins too', code: "const okLater = new Promise((resolve) => setTimeout(() => resolve('ok'), 30)); await assert.rejects(mod.myRace([Promise.reject(new Error('boom')), okLater]), /boom/);" },
            { name: "later settlements are ignored", code: "assert.equal(await mod.myRace([Promise.resolve('a'), Promise.reject(new Error('b'))]), 'a'); const slow = new Promise((r) => setTimeout(() => r('slow'), 10)); assert.equal(await mod.myRace([slow, new Promise((r) => setTimeout(() => r('fast'), 1))]), 'fast');" },
          ],
          nudge: "Build one new promise and let every input try to settle it; only the first attempt counts.",
          hint: 'Attach resolve as the success handler and reject as the failure handler of EVERY input — first caller wins.',
          why: 'Three lines, powered entirely by settle-once: every input gets permission to settle the outer promise, and whichever calls resolve/reject first wins — all later calls are the documented no-ops from the promises lesson. The "weird" rule turns out to be the feature race is built on.',
        },
        {
          slug: 'any-value-fallback',
          skills: ['async-control-flow'],
          title: 'First success, with a safety net',
          prompt: 'Export async `anyOr(promises, fallback)` returning the first fulfilled value, or `fallback` when every input rejects (never rejecting).',
          starter: 'export async function anyOr(promises, fallback) {\n  // your code here\n}\n',
          sol: code`
        export async function anyOr(promises, fallback) {
          try {
            return await Promise.any(promises);
          } catch {
            return fallback;
          }
        }
      `,
          tests: [
            { name: 'first success wins', code: "assert.equal(typeof mod.anyOr, 'function', 'export anyOr'); assert.equal(await mod.anyOr([Promise.reject(new Error('a')), Promise.resolve('found')], 'default'), 'found');" },
            { name: 'total failure → fallback', code: "assert.equal(await mod.anyOr([Promise.reject(new Error('a'))], 'default'), 'default');" },
            { name: "a falsy value wins; an empty list gives the fallback", code: "assert.equal(await mod.anyOr([Promise.reject(new Error('x')), Promise.resolve(0)], 'fb'), 0); assert.equal(await mod.anyOr([], 'fb'), 'fb');" },
          ],
          nudge: "Take the first input that fulfills; if all reject, return the fallback.",
          hint: 'Promise.any in a try; the catch returns the fallback.',
          why: 'any + catch-to-value composes "try every mirror" with "degrade gracefully" — the end state is always usable. Compare firstFulfilled (which re-throws): same mechanism, different failure policy; APIs are defined by these policy choices.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'rejected-reasons',
      skills: ['async-control-flow', 'error-handling'],
      title: 'All the reasons',
      prompt: "Export async `rejectedReasons(promises)` returning the array of rejection Error MESSAGES in input order (fulfilled inputs contribute nothing). Use allSettled.",
      difficulty: 2,
      starter: 'export async function rejectedReasons(promises) {\n  // your code here\n}\n',
      solution: code`
        export async function rejectedReasons(promises) {
          const outcomes = await Promise.allSettled(promises);
          const reasons = [];
          for (const o of outcomes) {
            if (o.status === 'rejected') reasons.push(o.reason.message);
          }
          return reasons;
        }
      `,
      tests: [
        { name: 'messages in order', code: "assert.equal(typeof mod.rejectedReasons, 'function', 'export rejectedReasons'); assert.deepStrictEqual(await mod.rejectedReasons([Promise.reject(new Error('first')), Promise.resolve('ok'), Promise.reject(new Error('second'))]), ['first', 'second']);" },
        { name: 'none rejected → []', code: "assert.deepStrictEqual(await mod.rejectedReasons([Promise.resolve(1), Promise.resolve(2)]), []);" },
        { name: "input order, not timing", code: "const slow = new Promise((_, rej) => setTimeout(() => rej(new Error('first')), 5)); assert.deepStrictEqual(await mod.rejectedReasons([slow, Promise.reject(new Error('second'))]), ['first', 'second']);" },
      ],
      hints: ["Wait for every outcome and keep the messages of the rejected ones.", 'allSettled; keep only rejected records; extract reason.message.'],
      explanation:
        'Functionally this is AggregateError’s .errors list, but available even when SOME inputs succeeded — any only aggregates on total failure. Building it from allSettled shows the combinators are conveniences over one primitive: wait for everything, then inspect the records.',
    }),
    codeEx({
      slug: 'my-all-challenge',
      skills: ['async-control-flow'],
      title: 'Challenge: implement Promise.all',
      prompt: code`
        Export \`myAll(promises)\` reimplementing Promise.all with \`new Promise\` (do not use Promise.all/allSettled):
        - fulfill with the array of values IN INPUT ORDER once every input fulfills
        - reject with the first rejection reason
        - \`myAll([])\` fulfills immediately with \`[]\`
        - plain (non-promise) values in the array must work
      `,
      difficulty: 3,
      starter: 'export function myAll(promises) {\n  // your code here\n}\n',
      solution: code`
        export function myAll(promises) {
          return new Promise((resolve, reject) => {
            const results = new Array(promises.length);
            let remaining = promises.length;
            if (remaining === 0) {
              resolve([]);
              return;
            }
            promises.forEach((p, i) => {
              Promise.resolve(p).then((value) => {
                results[i] = value;
                remaining -= 1;
                if (remaining === 0) resolve(results);
              }, reject);
            });
          });
        }
      `,
      tests: [
        { name: 'values in input order despite uneven timing', code: "assert.equal(typeof mod.myAll, 'function', 'export myAll'); const slow = new Promise((resolve) => setTimeout(() => resolve('slow'), 20)); const out = await mod.myAll([slow, Promise.resolve('fast')]); assert.deepStrictEqual(out, ['slow', 'fast']);" },
        { name: 'first rejection rejects', code: "await assert.rejects(mod.myAll([Promise.resolve(1), Promise.reject(new Error('bad'))]), /bad/);" },
        { name: 'empty → []', code: 'assert.deepStrictEqual(await mod.myAll([]), []);' },
        { name: 'plain values allowed', code: "assert.deepStrictEqual(await mod.myAll([1, Promise.resolve(2), 3]), [1, 2, 3]);" },
      ],
      hints: [
        'Store each value at its INDEX (results[i] = value), not with push — completion order lies.',
        'Count down `remaining`; resolve when it hits zero. Handle the empty array before the loop.',
        'Pass reject as the second .then argument — settle-once makes extra rejections harmless.',
      ],
      explanation:
        'The two classic bugs this design avoids: push() would order results by COMPLETION (results[i] = value pins them to input positions), and forgetting the empty-array case leaves the promise pending forever (zero pending inputs means nothing ever decrements the counter). The countdown-plus-index pattern generalizes to any "wait for N things" problem, and rejection handling again rides on settle-once: the first reject wins, later settles are no-ops.',
    }),
  ]
);

// ---------- Lesson: async-utilities ----------

const utilitiesLesson = lesson(
  'async-utilities',
  'Async Utilities',
  `
## The toolkit every codebase rebuilds

Four utilities appear, in some form, in every serious JavaScript project. All of them are small compositions of what you already know.

### delay — the promisified timer

\`\`\`js
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
await delay(100);   // pause this async function 100ms
\`\`\`

\`setTimeout\` promisified with nothing to pass — resolve fires with \`undefined\` after the wait. Every other timing utility builds on it.

### timeout — race the work against a deadline

\`\`\`js
function withTimeout(promise, ms) {
  const deadline = delay(ms).then(() => {
    throw new Error('timed out');
  });
  return Promise.race([promise, deadline]);
}
\`\`\`

If the work settles first, you get its result; if the deadline fires first, the race rejects. (The losing side keeps running — race never cancels.)

### retry — try again on failure

\`\`\`js
async function retry(fn, attempts) {
  let lastError;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();           // call fn FRESH each attempt
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}
\`\`\`

The parameter is a **function**, not a promise — a settled promise can never un-settle, so retrying requires manufacturing a NEW promise per attempt. This is the single most common retry bug.

### Common mistakes

- \`retry(fetchUser(1), 3)\` — passes one doomed promise instead of a factory.
- A timeout wrapper that resolves instead of rejects, making failures look like data.
`,
  [
    quiz({
      slug: 'quiz-delay-impl',
      prompt: 'What is the standard implementation of `delay(ms)`?',
      options: [
        '`() => setTimeout(ms)`',
        '`new Promise((resolve) => setTimeout(resolve, ms))`: resolve is the timer callback',
        '`Promise.resolve(ms)`',
        '`await setTimeout(ms)`, since setTimeout already returns a promise in Node',
      ],
      answer: 1,
      explanation:
        'Passing resolve directly as the setTimeout callback is the whole trick: when the timer fires, the promise fulfills (with undefined). This is promisification at its smallest — and the base of every timing utility.',
    }),
    quiz({
      slug: 'quiz-retry-fn-not-promise',
      prompt: 'Why must retry take a FUNCTION `fn` rather than a promise?',
      options: [
        'Functions are smaller than promises',
        'A promise settles once and never changes, so re-awaiting it re-reads the same failure; only fn() makes a new attempt',
        'Promises cannot be stored in variables, so the retry loop has to receive a function it can call',
        'So that this can be bound',
      ],
      answer: 1,
      explanation:
        'retry(fetchUser(1), 3) starts ONE request and re-awaits its fixed outcome three times. retry(() => fetchUser(1), 3) can genuinely try again. The function-vs-promise distinction is the difference between a value and a recipe for producing one.',
    }),
    quiz({
      slug: 'quiz-race-timeout',
      prompt: 'Why is `Promise.race` the right tool for a timeout wrapper?',
      options: [
        'It cancels the slow operation as soon as the deadline passes, freeing its resources',
        'Racing the work against a delayed REJECTION: whichever finishes first decides, result or timeout error',
        'It makes the operation faster',
        'It retries until the deadline',
      ],
      answer: 1,
      explanation:
        'The deadline promise rejects after ms; race mirrors the first settlement. Work faster than the deadline → its result; slower → the timeout rejection. Remember race cancels nothing — the slow work continues, you just stop waiting.',
    }),
    quiz({
      slug: 'quiz-delay-value',
      prompt: 'What does `await delay(50)` evaluate to (with the standard implementation)?',
      options: ['50', '`undefined` — resolve is called with no arguments', 'A timer id', "'done'"],
      answer: 1,
      explanation:
        'setTimeout invokes resolve with no meaningful argument, so the promise fulfills with undefined. delay is used purely for its timing side effect; wrap it (delayValue) when you want a value to arrive late.',
    }),
    quiz({
      slug: 'quiz-sequential-mapper',
      prompt: 'When is a SEQUENTIAL mapper (one item at a time) the right choice over Promise.all?',
      options: [
        'Never — parallel is always better, because the total time is only as long as the slowest call',
        'When the target forbids or throttles concurrent access (a rate-limited API, a single DB connection, ordered side effects)',
        'When the array is empty',
        'When items are strings',
      ],
      answer: 1,
      explanation:
        'Sequential processing trades speed for politeness and ordering guarantees. Rate limits, connection pools of one, and must-happen-in-order writes all demand it — which is why mapSeries sits beside mapAsync in utility libraries.',
    }),
    outputEx({
      slug: 'output-delay-chain',
      code: code`
        const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        delay(5)
          .then(() => console.log('first'))
          .then(() => console.log('second'));
        console.log('zero');
      `,
      difficulty: 2,
      hints: ['The whole chain waits for the timer; then its links run as microtasks.'],
      explanation:
        "'zero' prints immediately — the chain is attached but dormant until the 5ms timer resolves delay's promise. Then the links fire in order as microtasks: 'first', 'second'. A delay at the head postpones the entire chain, which is exactly how polling loops pace themselves.",
    }),
    outputEx({
      slug: 'output-delay-ordering',
      skills: ['async-control-flow'],
      code: code`
        const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        async function main() {
          console.log('one');
          await delay(10);
          console.log('three');
        }
        main();
        console.log('two');
      `,
      difficulty: 2,
      hints: ['main runs until its first await, then the caller continues.'],
      explanation:
        "main() logs 'one' synchronously, suspends on the delay, the caller logs 'two', and 10ms later the resumed function logs 'three'. delay() is just a promisified timer — all the event-loop rules apply to it unchanged.",
    }),
    outputEx({
      slug: 'output-two-delays-chain',
      code: code`
        const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
        async function a() {
          await delay(25);
          console.log('a done');
        }
        async function b() {
          await delay(5);
          console.log('b done');
        }
        a();
        b();
        console.log('started both');
      `,
      difficulty: 2,
      hints: ['Both functions start immediately; their delays run concurrently.'],
      explanation:
        "Calling a() then b() starts BOTH timers in the same tick (no await between the calls), so they wait concurrently: 'started both' prints first, b's 5ms timer fires ('b done'), then a's 25ms timer ('a done'). Unawaited async calls are the fire-together pattern from the parallel lesson.",
    }),
    ...variants(
      [
        {
          slug: 'delay-util',
          skills: ['async-control-flow'],
          title: 'delay(ms)',
          prompt: 'Export `delay(ms)` returning a promise that fulfills (with `undefined`) after `ms` milliseconds.',
          starter: 'export function delay(ms) {\n  // your code here\n}\n',
          sol: 'export function delay(ms) {\n  return new Promise((resolve) => setTimeout(resolve, ms));\n}',
          tests: [
            { name: 'resolves with undefined', code: "assert.equal(typeof mod.delay, 'function', 'export delay'); const v = await mod.delay(5); assert.equal(v, undefined);" },
            { name: 'does not resolve synchronously', code: "let settled = false; const p = mod.delay(10).then(() => { settled = true; }); await Promise.resolve(); assert.equal(settled, false, 'must not settle before the timer'); await p;" },
            { name: "waits at least ms", code: "const t0 = Date.now(); await mod.delay(60); assert.ok(Date.now() - t0 >= 45, 'resolved too early');" },
          ],
          nudge: "Wrap setTimeout in a promise that resolves when the timer fires.",
          hint: 'Pass resolve straight into setTimeout.',
          why: 'resolve IS the timer callback — no wrapper arrow needed. The second test flushes a microtask and confirms the promise is still pending: only the macrotask timer settles it, tying this utility back to the event-loop lesson.',
        },
        {
          slug: 'delay-value',
          title: 'delayValue(v, ms)',
          prompt: 'Export `delayValue(v, ms)` returning a promise that fulfills with `v` after `ms` milliseconds.',
          starter: 'export function delayValue(v, ms) {\n  // your code here\n}\n',
          sol: 'export function delayValue(v, ms) {\n  return new Promise((resolve) => setTimeout(() => resolve(v), ms));\n}',
          tests: [
            { name: 'delivers the value late', code: "assert.equal(typeof mod.delayValue, 'function', 'export delayValue'); assert.equal(await mod.delayValue('hello', 5), 'hello');" },
            { name: 'works with objects', code: "assert.deepStrictEqual(await mod.delayValue({ a: 1 }, 5), { a: 1 });" },
            { name: "waits at least ms and keeps falsy values", code: "const t0 = Date.now(); assert.equal(await mod.delayValue(0, 60), 0); assert.ok(Date.now() - t0 >= 45, 'resolved too early');" },
          ],
          nudge: "Wrap setTimeout in a promise that resolves with v when the timer fires.",
          hint: 'Like delay, but resolve needs an argument now — wrap it in an arrow.',
          why: 'One captured value turns delay into a late-arriving constant — ideal for simulating slow APIs in tests and demos. Note the arrow wrapper: setTimeout(resolve(v), ms) would CALL resolve immediately (the store-vs-call bug from the functions course).',
        },
        {
          slug: 'with-timeout',
          skills: ['async-control-flow', 'error-handling'],
          title: 'Timeout wrapper',
          prompt: "Export `withTimeout(promise, ms)`: fulfill with the promise's value if it settles within `ms` milliseconds; otherwise reject with `new Error('timed out')`. Use Promise.race.",
          starter: 'export function withTimeout(promise, ms) {\n  // your code here\n}\n',
          sol: code`
        export function withTimeout(promise, ms) {
          const deadline = new Promise((resolve, reject) => {
            setTimeout(() => reject(new Error('timed out')), ms);
          });
          return Promise.race([promise, deadline]);
        }
      `,
          tests: [
            { name: 'fast work passes through', code: "assert.equal(typeof mod.withTimeout, 'function', 'export withTimeout'); assert.equal(await mod.withTimeout(Promise.resolve('quick'), 50), 'quick');" },
            { name: 'slow work rejects', code: "const slow = new Promise((resolve) => setTimeout(() => resolve('late'), 40)); await assert.rejects(mod.withTimeout(slow, 5), /timed out/);" },
            { name: 'a failing fast promise keeps its own error', code: "await assert.rejects(mod.withTimeout(Promise.reject(new Error('real failure')), 50), /real failure/);" },
          ],
          nudge: "Two promises compete: the work, and a timer that rejects after ms.",
          hint: 'Build a promise that REJECTS after ms, then race it against the work.',
          why: 'The deadline must REJECT — resolving would make timeouts masquerade as successful results. Race hands you whichever settles first, and the third test confirms genuine fast failures are not relabeled as timeouts. This wrapper guards every network call in production code.',
        },
        {
          slug: 'with-fallback-timeout',
          skills: ['async-control-flow'],
          title: 'Soft timeout',
          prompt: "Export `timeoutOr(promise, ms, fallback)`: fulfill with the promise's value if it arrives within `ms`; otherwise fulfill with `fallback` (never reject on timeout).",
          starter: 'export function timeoutOr(promise, ms, fallback) {\n  // your code here\n}\n',
          sol: code`
        export function timeoutOr(promise, ms, fallback) {
          const deadline = new Promise((resolve) => {
            setTimeout(() => resolve(fallback), ms);
          });
          return Promise.race([promise, deadline]);
        }
      `,
          tests: [
            { name: 'fast value wins', code: "assert.equal(typeof mod.timeoutOr, 'function', 'export timeoutOr'); assert.equal(await mod.timeoutOr(Promise.resolve('data'), 50, 'cached'), 'data');" },
            { name: 'timeout delivers the fallback', code: "const slow = new Promise((resolve) => setTimeout(() => resolve('late'), 40)); assert.equal(await mod.timeoutOr(slow, 5, 'cached'), 'cached');" },
            { name: "falsy values and falsy fallbacks", code: "assert.equal(await mod.timeoutOr(Promise.resolve(0), 50, 'fb'), 0); const slow = new Promise((r) => setTimeout(() => r('late'), 40)); assert.equal(await mod.timeoutOr(slow, 5, null), null);" },
          ],
          nudge: "Two promises compete: the work, and a timer that fulfills with the fallback.",
          hint: 'Same race as withTimeout, but the deadline RESOLVES with the fallback.',
          why: 'One word changed — resolve instead of reject — and the policy flips from "timeouts are errors" to "timeouts degrade to a default" (show cached data if the fresh fetch is slow). Hard and soft timeouts are the same race with different deadline promises.',
        },
        {
          slug: 'retry-util',
          skills: ['async-control-flow', 'error-handling'],
          title: 'retry(fn, attempts)',
          prompt:
            'Export async `retry(fn, attempts)`: call the async function `fn` up to `attempts` times, returning the first successful result. If every attempt rejects, throw the LAST error. `fn` must be called fresh for each attempt.',
          starter: 'export async function retry(fn, attempts) {\n  // your code here\n}\n',
          sol: code`
        export async function retry(fn, attempts) {
          let lastError;
          for (let i = 0; i < attempts; i++) {
            try {
              return await fn();
            } catch (err) {
              lastError = err;
            }
          }
          throw lastError;
        }
      `,
          tests: [
            { name: 'succeeds on the third attempt', code: "assert.equal(typeof mod.retry, 'function', 'export retry'); let calls = 0; const flaky = async () => { calls += 1; if (calls < 3) throw new Error('flake ' + calls); return 'finally'; }; assert.equal(await mod.retry(flaky, 5), 'finally'); assert.equal(calls, 3, 'should stop after the success');" },
            { name: 'all attempts fail → last error', code: "let calls = 0; const broken = async () => { calls += 1; throw new Error('fail ' + calls); }; await assert.rejects(mod.retry(broken, 3), /fail 3/); assert.equal(calls, 3);" },
            { name: 'first try succeeds → one call', code: "let calls = 0; const fine = async () => { calls += 1; return 'ok'; }; assert.equal(await mod.retry(fine, 5), 'ok'); assert.equal(calls, 1);" },
          ],
          nudge: "Each attempt calls fn again; keep the last error for after the final attempt.",
          hint: 'A counted loop: return inside try on success; remember the error and continue on failure; throw after the loop.',
          why: 'The call-count assertions pin down the real contract: stop immediately on success, call exactly `attempts` times on total failure, surface the LAST error (the freshest diagnosis). Everything hinges on fn being a factory — each fn() mints a brand-new attempt.',
        },
        {
          slug: 'map-series',
          reviewOf: 'async-js/patterns/async-utilities/map-limit-challenge',
          skills: ['async-control-flow', 'higher-order-functions'],
          title: 'mapSeries(items, fn)',
          prompt:
            'Export async `mapSeries(items, fn)`: apply the async `fn` to each item STRICTLY one at a time (never overlapping), returning results in order. The tests detect overlap.',
          starter: 'export async function mapSeries(items, fn) {\n  // your code here\n}\n',
          sol: code`
        export async function mapSeries(items, fn) {
          const results = [];
          for (const item of items) {
            results.push(await fn(item));
          }
          return results;
        }
      `,
          tests: [
            { name: 'maps in order', code: "assert.equal(typeof mod.mapSeries, 'function', 'export mapSeries'); assert.deepStrictEqual(await mod.mapSeries([1, 2, 3], async (n) => n * 2), [2, 4, 6]);" },
            { name: 'never overlaps', code: "let active = 0; let maxActive = 0; const fn = (v) => { active += 1; if (active > maxActive) maxActive = active; return new Promise((resolve) => setTimeout(() => { active -= 1; resolve(v); }, 5)); }; await mod.mapSeries([1, 2, 3], fn); assert.equal(maxActive, 1, 'one at a time');" },
            { name: 'empty → []', code: 'assert.deepStrictEqual(await mod.mapSeries([], async (x) => x), []);' },
          ],
          nudge: "Await each fn call before starting the next one, collecting results in order.",
          hint: 'The await-in-loop pattern — here it is the specification, not a mistake.',
          why: 'mapAsync’s sequential twin: same signature, opposite concurrency contract, so the choice is explicit at the call site. The in-flight counter proving max concurrency 1 is the same deterministic instrumentation used throughout this module.',
        },
        {
          slug: 'run-tasks-series',
          skills: ['async-control-flow'],
          title: 'Drain a task queue',
          prompt:
            'Export async `runQueue(tasks)` — an array of async functions taking no arguments. Run them one at a time, in order, and return their results. A task is only STARTED after the previous one finished.',
          starter: 'export async function runQueue(tasks) {\n  // your code here\n}\n',
          sol: code`
        export async function runQueue(tasks) {
          const results = [];
          for (const task of tasks) {
            results.push(await task());
          }
          return results;
        }
      `,
          tests: [
            { name: 'runs in order', code: "assert.equal(typeof mod.runQueue, 'function', 'export runQueue'); const log = []; const out = await mod.runQueue([async () => { log.push('a'); return 1; }, async () => { log.push('b'); return 2; }]); assert.deepStrictEqual(out, [1, 2]); assert.deepStrictEqual(log, ['a', 'b']);" },
            { name: 'later task sees earlier side effects', code: "let state = 0; const out = await mod.runQueue([async () => { state = 5; return 'set'; }, async () => state * 2]); assert.deepStrictEqual(out, ['set', 10]);" },
          ],
          hint: 'Loop and await task() — note the parentheses: tasks hold functions, not promises.',
          why: 'The queue holds RECIPES (functions), so nothing runs until its turn — the same function-vs-promise distinction retry depends on. The second test shows why order matters: later tasks observe earlier tasks’ effects, which parallel execution could not guarantee.',
        },
        {
          slug: 'poll-until',
          skills: ['async-control-flow'],
          title: 'Poll until ready',
          prompt:
            "Export async `pollUntil(check, maxTries)`: call the async `check` repeatedly (up to `maxTries` times) until it returns a truthy value, and return that value. If it stays falsy every time, return `null`.",
          starter: 'export async function pollUntil(check, maxTries) {\n  // your code here\n}\n',
          sol: code`
        export async function pollUntil(check, maxTries) {
          for (let i = 0; i < maxTries; i++) {
            const result = await check();
            if (result) return result;
          }
          return null;
        }
      `,
          tests: [
            { name: 'returns once truthy', code: "assert.equal(typeof mod.pollUntil, 'function', 'export pollUntil'); let calls = 0; const check = async () => { calls += 1; return calls >= 3 ? 'ready' : null; }; assert.equal(await mod.pollUntil(check, 10), 'ready'); assert.equal(calls, 3);" },
            { name: 'gives up → null', code: "let calls = 0; const never = async () => { calls += 1; return false; }; assert.equal(await mod.pollUntil(never, 4), null); assert.equal(calls, 4);" },
            { name: "stops at the first truthy answer; zero tries", code: "let calls = 0; assert.equal(await mod.pollUntil(async () => { calls++; return calls >= 2 ? 'ready' : 0; }, 5), 'ready'); assert.equal(calls, 2); assert.equal(await mod.pollUntil(async () => 'x', 0), null);" },
          ],
          nudge: "Call check up to maxTries times and stop at the first truthy answer.",
          hint: 'Loop, await the check, return on truthy; null after the loop.',
          why: 'Polling is retry’s cousin: retry treats exceptions as "not yet", polling treats falsy values as "not yet". Real pollers insert a delay between checks (compose with delay!) — the tests here use a counter so the logic can be verified without waiting.',
        },
        {
          slug: 'timeout-all',
          skills: ['async-control-flow'],
          title: 'Deadline a whole batch',
          prompt:
            "Export `timeoutAll(promises, ms)`: apply a per-promise timeout (reject with `new Error('timed out')` as in withTimeout) to EVERY promise, then combine with Promise.allSettled — returning its records.",
          starter: 'export function timeoutAll(promises, ms) {\n  // your code here\n}\n',
          sol: code`
        function withTimeout(promise, ms) {
          const deadline = new Promise((resolve, reject) => {
            setTimeout(() => reject(new Error('timed out')), ms);
          });
          return Promise.race([promise, deadline]);
        }

        export function timeoutAll(promises, ms) {
          return Promise.allSettled(promises.map((p) => withTimeout(p, ms)));
        }
      `,
          tests: [
            { name: 'fast fulfill, slow time out', code: "assert.equal(typeof mod.timeoutAll, 'function', 'export timeoutAll'); const slow = new Promise((resolve) => setTimeout(() => resolve('late'), 40)); const out = await mod.timeoutAll([Promise.resolve('fast'), slow], 5); assert.equal(out[0].status, 'fulfilled'); assert.equal(out[0].value, 'fast'); assert.equal(out[1].status, 'rejected'); assert.equal(out[1].reason.message, 'timed out');" },
            { name: 'all fast', code: "const out = await mod.timeoutAll([Promise.resolve(1)], 50); assert.deepStrictEqual(out[0], { status: 'fulfilled', value: 1 });" },
            { name: "an empty list and a rejection before the deadline", code: "assert.deepStrictEqual(await mod.timeoutAll([], 10), []); const r = await mod.timeoutAll([Promise.reject(new Error('own'))], 50); assert.equal(r[0].status, 'rejected'); assert.equal(r[0].reason.message, 'own');" },
          ],
          nudge: "Give every promise its own deadline, then wait for all of their outcomes.",
          hint: 'map each promise through your withTimeout, then allSettled the lot.',
          why: 'Two utilities snap together: the per-promise race enforces the deadline, allSettled keeps one slow straggler from sinking the batch. Composing small async tools like this — rather than writing one bespoke mega-function — is the payoff of the whole course.',
        },
      ],
      (p) =>
        codeEx({
          slug: p.slug,
          skills: p.skills,
          reviewOf: p.reviewOf,
          title: p.title,
          prompt: p.prompt,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          tests: p.tests,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'retry-with-delay',
      skills: ['async-control-flow', 'error-handling'],
      title: 'Retry with breathing room',
      prompt:
        'Export async `retryWithDelay(fn, attempts, ms)`: like retry, but WAIT `ms` milliseconds between attempts (no wait before the first attempt, none after the last failure). Return the first success; after all attempts fail, throw the last error. Tests use tiny delays.',
      difficulty: 2,
      starter: 'export async function retryWithDelay(fn, attempts, ms) {\n  // your code here\n}\n',
      solution: code`
        const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

        export async function retryWithDelay(fn, attempts, ms) {
          let lastError;
          for (let i = 0; i < attempts; i++) {
            if (i > 0) await delay(ms);
            try {
              return await fn();
            } catch (err) {
              lastError = err;
            }
          }
          throw lastError;
        }
      `,
      tests: [
        { name: 'recovers after waits', code: "assert.equal(typeof mod.retryWithDelay, 'function', 'export retryWithDelay'); let calls = 0; const flaky = async () => { calls += 1; if (calls < 3) throw new Error('flake'); return 'ok'; }; assert.equal(await mod.retryWithDelay(flaky, 5, 2), 'ok'); assert.equal(calls, 3);" },
        { name: 'exhausts attempts → last error', code: "let calls = 0; const broken = async () => { calls += 1; throw new Error('err ' + calls); }; await assert.rejects(mod.retryWithDelay(broken, 2, 2), /err 2/); assert.equal(calls, 2);" },
        { name: 'immediate success, no waiting needed', code: "assert.equal(await mod.retryWithDelay(async () => 'fast', 3, 50), 'fast');" },
      ],
      hints: [
        'Compose retry with delay: `if (i > 0) await delay(ms)` at the top of the loop.',
        'Guarding with i > 0 keeps the first attempt instant.',
      ],
      explanation:
        'Two utilities composed: the retry loop supplies the attempts, an awaited delay paces them. The `i > 0` guard encodes the real-world policy (first try immediately, pause only between retries) — note the third test would be slow if you delayed before attempt one. Production versions grow the delay each round (exponential backoff), a one-line change: `delay(ms * 2 ** (i - 1))`.',
    }),
    codeEx({
      slug: 'fix-retry-stale-promise',
      skills: ['async-control-flow', 'error-handling'],
      title: 'Fix: retrying a corpse',
      prompt:
        'This retry is broken: it calls `fn()` ONCE and then re-awaits the same settled promise on every "attempt", so it can never recover from a transient failure. Fix it to make a fresh call per attempt (keep the same exported signature).',
      difficulty: 2,
      starter: code`
        export async function retryBroken(fn, attempts) {
          const p = fn(); // bug: one attempt, reused forever
          let lastError;
          for (let i = 0; i < attempts; i++) {
            try {
              return await p;
            } catch (err) {
              lastError = err;
            }
          }
          throw lastError;
        }
      `,
      solution: code`
        export async function retryBroken(fn, attempts) {
          let lastError;
          for (let i = 0; i < attempts; i++) {
            try {
              return await fn();
            } catch (err) {
              lastError = err;
            }
          }
          throw lastError;
        }
      `,
      tests: [
        { name: 'recovers from transient failures', code: "assert.equal(typeof mod.retryBroken, 'function', 'export retryBroken'); let calls = 0; const flaky = async () => { calls += 1; if (calls < 2) throw new Error('flake'); return 'ok'; }; assert.equal(await mod.retryBroken(flaky, 3), 'ok'); assert.equal(calls, 2, 'fn must be called fresh per attempt');" },
        { name: 'still throws when truly broken', code: "await assert.rejects(mod.retryBroken(async () => { throw new Error('always'); }, 2), /always/);" },
        { name: "one fresh call per attempt, stopping at success", code: "let calls = 0; await assert.rejects(mod.retryBroken(async () => { calls++; throw new Error('e' + calls); }, 3), /e3/); assert.equal(calls, 3); calls = 0; assert.equal(await mod.retryBroken(async () => ++calls, 5), 1);" },
      ],
      hints: [
        'How many times does fn actually RUN in the starter? Count the fn() calls.',
        'Move the call inside the loop: await fn() per attempt.',
      ],
      explanation:
        'The starter awaits the same rejected promise three times — and a settled promise replays its outcome forever, so attempts 2 and 3 are re-reading attempt 1’s failure. Moving fn() inside the try makes each iteration a genuine new attempt. The call-counting test is the giveaway instrument: the broken version shows calls === 1 no matter how many "retries" happen.',
    }),
    codeEx({
      slug: 'map-limit-challenge',
      skills: ['async-control-flow'],
      title: 'Challenge: mapLimit',
      prompt: code`
        Export async \`mapLimit(items, limit, fn)\`: apply async \`fn\` to every item with AT MOST \`limit\` calls in flight at once — a worker-pool, not batches: as soon as any call finishes, the next item starts.
        Return results in input order. (A batch implementation also passes — the cap and order are what the tests enforce.)
      `,
      difficulty: 3,
      starter: 'export async function mapLimit(items, limit, fn) {\n  // your code here\n}\n',
      solution: code`
        export async function mapLimit(items, limit, fn) {
          const results = new Array(items.length);
          let next = 0;
          async function worker() {
            while (next < items.length) {
              const i = next;
              next += 1;
              results[i] = await fn(items[i]);
            }
          }
          const workers = [];
          const count = Math.min(limit, items.length);
          for (let w = 0; w < count; w++) {
            workers.push(worker());
          }
          await Promise.all(workers);
          return results;
        }
      `,
      tests: [
        { name: 'results in input order', code: "assert.equal(typeof mod.mapLimit, 'function', 'export mapLimit'); const out = await mod.mapLimit([1, 2, 3, 4, 5], 2, async (n) => n * 10); assert.deepStrictEqual(out, [10, 20, 30, 40, 50]);" },
        { name: 'concurrency never exceeds the limit', code: "let active = 0; let maxActive = 0; const fn = (v) => { active += 1; if (active > maxActive) maxActive = active; return new Promise((resolve) => setTimeout(() => { active -= 1; resolve(v); }, 5)); }; const out = await mod.mapLimit([1, 2, 3, 4, 5, 6], 2, fn); assert.deepStrictEqual(out, [1, 2, 3, 4, 5, 6]); assert.ok(maxActive <= 2, 'limit exceeded: ' + maxActive); assert.ok(maxActive >= 2, 'expected some parallelism');" },
        { name: 'limit larger than input', code: 'const out = await mod.mapLimit([1, 2], 10, async (n) => n + 1); assert.deepStrictEqual(out, [2, 3]);' },
        { name: 'empty items', code: 'assert.deepStrictEqual(await mod.mapLimit([], 3, async (x) => x), []);' },
      ],
      hints: [
        'Spawn `limit` workers; each worker loops: claim the next index, process it, repeat until none remain.',
        'A shared `next` counter is safe — JS is single-threaded, and the claim (read + increment) happens synchronously between awaits.',
        'Write results[i] by claimed index to keep input order.',
      ],
      explanation:
        'The worker-pool is the production-grade concurrency cap: unlike batches, a finished worker immediately pulls the next item, so slow items never stall unrelated work. The shared counter needs no locks because the claim is synchronous — single-threaded JavaScript’s quiet superpower. Index-addressed writes (results[i] = ...) reuse the ordering trick from myAll. This exact function ships in p-limit, async.mapLimit, and most scraper/importer codebases.',
    }),
  ]
);

export default module_('patterns', 'Async Patterns', [
  parallelLesson,
  errorHandlingLesson,
  combinatorsLesson,
  // write-the-test drills close out the utilities lesson
  { ...utilitiesLesson, exercises: [...utilitiesLesson.exercises, ...testWritingDrills] },
  systemsViewLesson,
]);
