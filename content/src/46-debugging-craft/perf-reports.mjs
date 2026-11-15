import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, writtenEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_kit.mjs';

const M = 'perf-reports';

// ---------- Lesson 1: performance and memory clues ----------

const perf = lesson('perf-memory', 'Performance and memory clues', `
## Slow and leaky are bugs too

Performance and memory bugs rarely throw. They show up as clues: a request that got slower as data grew, a server whose memory climbs until it restarts, an event loop that stalls. The debugging loop still applies, but your evidence comes from **measurements** instead of error messages.

**Measure before you guess.** A CPU profile samples the call stack many times per second. For each function it reports **self time** (samples where it was the top frame, doing the work itself) and **total time** (samples where it was anywhere on the stack, including time spent in what it called). High total with low self means "the slow part is something I call". High self means "I am the slow part".

**Classic CPU clue: accidental quadratic work.** \`list.filter((x, i) => list.indexOf(x) === i)\` scans the list once per element. It is instant for 100 items and takes minutes for 100,000. Replacing the inner scan with a \`Set\` or \`Map\` lookup makes it linear.

**Memory leaks** are references you forgot to drop. The usual suspects:

- caches and maps that only grow (no size limit, or keys that never repeat);
- event listeners added on every mount and never removed;
- timers and intervals that are never cleared;
- closures that keep a large object alive after it is no longer needed.

The signal is **steady growth across identical work**: the heap after request 1,000 is higher than after request 100, even after garbage collection. Comparing two heap snapshots and counting objects by type shows *what* is accumulating.

### Worked example: a cache that never hits

\`\`\`js
const cache = new Map();
function getProfile(req, load) {
  if (cache.has(req)) return cache.get(req);   // keyed by the request object
  const profile = load(req.userId);
  cache.set(req, profile);
  return profile;
}
\`\`\`

Every request is a new object, so \`cache.has(req)\` is never true: the cache never hits, and it gains one entry per request forever. Two clues point at it at once: \`load\` is called on every request (no speedup), and memory grows linearly with traffic. Keying by \`req.userId\` and adding a size limit fixes both.

### Common mistakes

- Optimizing the function you suspect instead of the one the profile shows.
- Reading total time as self time and "optimizing" a function that only waits on its callees.
- Treating one large heap reading as a leak; look for growth across repeated identical work.
- Removing a listener with a new arrow function: \`off("tick", () => render())\` removes nothing.
`, [
  quiz({
    slug: 'quiz-heap-growth',
    prompt: 'A server\'s memory reads 210 MB, 260 MB, 310 MB, and 360 MB after each batch of 10,000 identical requests, and it is restarted every night by the out-of-memory killer. What is the best first hypothesis?',
    options: [
      'Something keeps a reference per request, such as a cache or listener that never shrinks',
      'The server needs a bigger machine',
      'The garbage collector has not run yet; it waits until the heap reaches its limit before it frees anything',
      'The requests are too large',
    ],
    answer: 0,
    hints: ['The work is identical each time, yet memory grows by the same amount each time.'],
    explanation: 'Steady growth of about 50 MB per identical batch means each request leaves something behind. That points at a reference that is never dropped: an unbounded cache, listeners added per request, or timers that are never cleared. A heap snapshot comparison would show which object type is accumulating.',
  }),
  outputEx({
    slug: 'output-count-ops',
    title: 'Count the work',
    prompt: 'Both versions find the same items. Predict exactly what is printed.',
    code: code`
      const ids = Array.from({ length: 1000 }, (_, i) => i);
      const wanted = [5, 500, 999, 1500];

      let comparisons = 0;
      let found = 0;
      for (const w of wanted) {
        for (const id of ids) {
          comparisons++;
          if (id === w) { found++; break; }
        }
      }
      console.log('nested loops:', found, 'found,', comparisons, 'comparisons');

      const set = new Set(ids);
      let lookups = 0;
      found = 0;
      for (const w of wanted) {
        lookups++;
        if (set.has(w)) found++;
      }
      console.log('set lookups:', found, 'found,', lookups, 'lookups');
    `,
    hints: ['Finding 5 takes 6 comparisons. A value that is not there takes all 1,000.'],
    explanation: 'The nested loop needs 6 + 501 + 1,000 + 1,000 = 2,507 comparisons for four lookups, and the cost grows with the list size. The `Set` answers each lookup in one step. Building the set costs one pass over `ids`, which pays off as soon as you do more than a handful of lookups.',
  }),
  stepsEx({
    slug: 'worked-read-profile',
    title: 'Reading a CPU profile',
    prompt: 'An export endpoint takes 8 seconds. A CPU profile of one request shows these functions (as a share of samples).',
    steps: [
      { text: '| function | self | total |\n|---|---|---|\n| `handleExport` | 1% | 99% |\n| `buildRows` | 2% | 96% |\n| `formatRow` | 3% | 93% |\n| `findCategory` | 89% | 89% |\n| `toCsv` | 3% | 3% |',
        question: 'Which function is doing the expensive work itself?', options: ['`findCategory`', '`handleExport`', '`toCsv`'], answer: 0 },
      { text: '`handleExport` has 99% total but only 1% self: it is just at the bottom of the stack. `findCategory` has 89% **self** time, so the CPU is busy inside it.',
        question: '`findCategory(row)` does `categories.find((c) => c.id === row.categoryId)`. With 20,000 rows and 5,000 categories, what is wrong?', options: ['It scans the category list once per row, about 100 million comparisons', 'Arrow functions are slow', 'The CSV is too large to write in one call, so the stream spends its time waiting on the disk'], answer: 0 },
      { text: 'A linear `find` inside a per-row loop is accidental quadratic work. Build `const byId = new Map(categories.map((c) => [c.id, c]))` once, and make `findCategory` a `byId.get(...)` call.',
        question: 'How do you confirm the fix worked?', options: ['Profile again with the same request and compare', 'Trust the reasoning and ship', 'Check that the new code is shorter and easier to read than the old'], answer: 0 },
      { text: 'The new profile shows `findCategory` at 1% self and the request at 0.3 seconds. Measuring again closes the loop: the prediction "the find is the cost" was tested, not assumed.' },
    ],
    hints: ['Self time is time spent in the function\'s own code.'],
    explanation: 'Total time tells you which call path is slow; self time tells you where the work actually happens. Finding high self time in a lookup inside a loop is the classic signature of quadratic work, and re-profiling is the experiment that confirms the fix.',
  }),
  fnEx({
    slug: 'aggregate-profile',
    title: 'Self and total time from samples',
    prompt:
      'A sampling profiler records the call stack many times per second. Export `aggregateProfile(samples)`, where each sample is an array of function names from the root to the top frame.\n\n' +
      '- **self** of a function: the number of samples where it is the **last** (top) frame.\n' +
      '- **total** of a function: the number of samples where it appears **anywhere**, counted once per sample even if it appears several times (recursion).\n\n' +
      'Return `[{ name, self, total }]` for every function that appears, sorted by `self` (highest first), then `total` (highest first), then `name` alphabetically.',
    fn: 'aggregateProfile',
    cases: [
      { args: [[['main', 'handle', 'parse'], ['main', 'handle', 'parse'], ['main', 'handle', 'render'], ['main', 'handle'], ['main', 'gc']]],
        expect: [{ name: 'parse', self: 2, total: 2 }, { name: 'gc', self: 1, total: 1 }, { name: 'render', self: 1, total: 1 }, { name: 'handle', self: 1, total: 4 }, { name: 'main', self: 0, total: 5 }].sort((a, b) => b.self - a.self || b.total - a.total || (a.name < b.name ? -1 : 1)) },
      { args: [[['main', 'walk', 'walk', 'walk'], ['main', 'walk']]], expect: [{ name: 'walk', self: 2, total: 2 }, { name: 'main', self: 0, total: 2 }] },
      { args: [[]], expect: [] },
    ],
    starter: S('aggregateProfile(samples)'),
    solution: code`
      export function aggregateProfile(samples) {
        const stats = new Map();
        const get = (name) => {
          if (!stats.has(name)) stats.set(name, { name, self: 0, total: 0 });
          return stats.get(name);
        };
        for (const stack of samples) {
          for (const name of new Set(stack)) get(name).total++;
          if (stack.length) get(stack[stack.length - 1]).self++;
        }
        return [...stats.values()].sort((a, b) => b.self - a.self || b.total - a.total || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
      }
    `,
    hints: ['Use a `Set` of the sample\'s names to count each function once for total.', 'The top frame is the last element.'],
    explanation: 'Self and total answer different questions. `handle` appears in four samples but is only on top in one, so most of its time is spent in what it calls. Deduplicating per sample keeps recursive functions from being counted several times per sample, which would make them look more expensive than the whole program.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'detect-leak',
    title: 'Is the heap leaking?',
    prompt:
      'Export `detectLeak(readings, window, minGrowth)`. `readings` are heap sizes in MB, taken after each batch of identical work.\n\n' +
      '- If there are fewer than `window` readings, return `{ leaking: false, perStep: 0 }`.\n' +
      '- Otherwise look at the last `window` readings and the `window - 1` differences between neighbors. `perStep` is the average difference, rounded to 2 decimals (`Math.round(x * 100) / 100`).\n' +
      '- `leaking` is `true` when **every** difference is positive **and** `perStep >= minGrowth`.',
    fn: 'detectLeak',
    cases: [
      { args: [[210, 260, 310, 360, 410], 4, 5], expect: { leaking: true, perStep: 50 } },
      { args: [[200, 240, 205, 245, 210, 250], 4, 5], expect: { leaking: false, perStep: 15 } },
      { args: [[100, 101, 102, 103], 4, 5], expect: { leaking: false, perStep: 1 } },
      { args: [[300, 120, 121, 125, 131], 4, 2], expect: { leaking: true, perStep: 3.67 } },
      { args: [[100, 200], 4, 1], expect: { leaking: false, perStep: 0 } },
    ],
    starter: S('detectLeak(readings, window, minGrowth)'),
    solution: code`
      export function detectLeak(readings, window, minGrowth) {
        if (readings.length < window) return { leaking: false, perStep: 0 };
        const recent = readings.slice(-window);
        const diffs = [];
        for (let i = 1; i < recent.length; i++) diffs.push(recent[i] - recent[i - 1]);
        const perStep = Math.round((diffs.reduce((a, b) => a + b, 0) / diffs.length) * 100) / 100;
        return { leaking: diffs.every((d) => d > 0) && perStep >= minGrowth, perStep };
      }
    `,
    hints: ['`readings.slice(-window)` takes the last `window` values.', 'A sawtooth pattern (up, down, up) is normal garbage collection, not a leak.'],
    explanation: 'Memory naturally goes up and down as the garbage collector runs, so one high reading means little. Monotonic growth across repeated identical work, above a noise threshold, is the leak signature. Looking only at recent readings ignores warm-up effects such as caches filling once at startup.',
    skills: ['observability'],
  }),
  codeEx({
    slug: 'memo-cache-fix',
    title: 'Ticket: memory grows until the nightly restart',
    prompt:
      'Ticket #802: a heap snapshot comparison shows a `Map` inside `memoize` with 2.1 million entries. It caches price lookups by product id and never forgets anything.\n\n' +
      'Fix `memoize(fn, maxEntries)` so the cache holds at most `maxEntries` keys, evicting the **least recently used** key (a hit counts as a use). Hits must not call `fn`. Keep `wrapped.size()` working.',
    starter: code`
      export function memoize(fn, maxEntries) {
        const cache = new Map();
        const wrapped = (key) => {
          if (cache.has(key)) return cache.get(key);
          const value = fn(key);
          cache.set(key, value);
          return value;
        };
        wrapped.size = () => cache.size;
        return wrapped;
      }
    `,
    solution: code`
      export function memoize(fn, maxEntries) {
        const cache = new Map();
        const wrapped = (key) => {
          if (cache.has(key)) {
            const value = cache.get(key);
            cache.delete(key);
            cache.set(key, value);
            return value;
          }
          const value = fn(key);
          cache.set(key, value);
          if (cache.size > maxEntries) cache.delete(cache.keys().next().value);
          return value;
        };
        wrapped.size = () => cache.size;
        return wrapped;
      }
    `,
    tests: [
      t('size stays bounded', `${has('memoize')}
        const m = mod.memoize((id) => id * 2, 100);
        for (let i = 0; i < 10000; i++) m(i);
        assert.equal(m.size(), 100);
        assert.equal(m(9999), 19998);`),
      t('evicts the least recently used key', `${has('memoize')}
        const calls = [];
        const m = mod.memoize((k) => { calls.push(k); return k.toUpperCase(); }, 2);
        m('a'); m('b');
        m('a');          // hit: 'a' is now most recent
        m('c');          // evicts 'b'
        calls.length = 0;
        assert.equal(m('a'), 'A');
        assert.equal(m('c'), 'C');
        assert.deepStrictEqual(calls, [], 'a and c should still be cached');
        m('b');
        assert.deepStrictEqual(calls, ['b'], 'b should have been evicted');`),
      t('hits do not call fn', `${has('memoize')}
        let n = 0;
        const m = mod.memoize((k) => { n++; return k; }, 10);
        m(1); m(1); m(1);
        assert.equal(n, 1);`),
    ],
    hints: ['A `Map` remembers insertion order, so its first key is the oldest.', 'On a hit, delete and re-insert the key to mark it as recently used.'],
    explanation: 'An unbounded memo cache is a leak with good intentions: every distinct key stays forever. A size limit with least-recently-used eviction keeps the hot keys and drops the rest. Deleting and re-setting on a hit moves the key to the end of the `Map`\'s order, so the first key is always the least recently used one.',
    format: 'debugging',
    skills: ['debugging', 'caching'],
  }),
  codeEx({
    slug: 'widget-listener-fix',
    title: 'Ticket: the dashboard gets slower every time you open it',
    prompt:
      'Ticket #815: each time a user opens and closes the stats panel, every later `tick` event does more work. A heap snapshot shows thousands of listener functions on the event bus.\n\n' +
      'Fix `createWidget(bus)` so `unmount()` removes the exact listener `mount()` added, calling `mount()` while already mounted adds nothing, and `renders()` reports how many ticks were handled. The bus has `on(event, fn)` and `off(event, fn)`.',
    starter: code`
      export function createWidget(bus) {
        let renders = 0;
        return {
          mount() {
            bus.on('tick', () => { renders++; });
          },
          unmount() {
            bus.off('tick', () => { renders++; });
          },
          renders: () => renders,
        };
      }
    `,
    solution: code`
      export function createWidget(bus) {
        let renders = 0;
        let handler = null;
        return {
          mount() {
            if (handler) return;
            handler = () => { renders++; };
            bus.on('tick', handler);
          },
          unmount() {
            if (!handler) return;
            bus.off('tick', handler);
            handler = null;
          },
          renders: () => renders,
        };
      }
    `,
    tests: [
      t('mount and unmount leave no listeners behind', `${has('createWidget')}
        const listeners = new Map();
        const bus = {
          on(e, fn) { if (!listeners.has(e)) listeners.set(e, new Set()); listeners.get(e).add(fn); },
          off(e, fn) { listeners.get(e)?.delete(fn); },
          emit(e) { for (const fn of listeners.get(e) ?? []) fn(); },
          count(e) { return listeners.get(e)?.size ?? 0; },
        };
        const w = mod.createWidget(bus);
        for (let i = 0; i < 3; i++) { w.mount(); bus.emit('tick'); w.unmount(); }
        assert.equal(bus.count('tick'), 0, 'every listener should be removed');
        assert.equal(w.renders(), 3);
        bus.emit('tick');
        assert.equal(w.renders(), 3, 'an unmounted widget must not handle ticks');`),
      t('double mount adds one listener', `${has('createWidget')}
        const added = [];
        const bus = { on: (e, fn) => added.push(fn), off: (e, fn) => { const i = added.indexOf(fn); if (i >= 0) added.splice(i, 1); } };
        const w = mod.createWidget(bus);
        w.mount(); w.mount();
        assert.equal(added.length, 1);
        w.unmount(); w.unmount();
        assert.equal(added.length, 0);`),
      t('widgets on one bus are independent and can remount', `${has('createWidget')}
        const listeners = new Set();
        const bus = { on: (e, fn) => listeners.add(fn), off: (e, fn) => listeners.delete(fn) };
        const emit = () => { for (const fn of [...listeners]) fn(); };
        const a = mod.createWidget(bus);
        const b = mod.createWidget(bus);
        a.unmount();
        assert.equal(listeners.size, 0, 'unmount before mount adds or removes nothing');
        a.mount(); b.mount();
        emit();
        a.unmount();
        emit();
        assert.equal(listeners.size, 1, 'only b should still listen');
        assert.equal(a.renders(), 1);
        assert.equal(b.renders(), 2);
        a.mount();
        emit();
        assert.equal(listeners.size, 2);
        assert.equal(a.renders(), 2);`),
    ],
    hints: ['Two arrow functions with the same body are different functions.', 'Store the handler you register so you can pass the same one to `off`.'],
    explanation: '`off` removes a listener by identity, and each arrow expression creates a new function, so the starter\'s `unmount` removed nothing. Every open-and-close cycle left one more listener alive, each holding the widget\'s closure in memory and doing work on every tick. Keeping a reference to the registered handler fixes both the leak and the slowdown.',
    format: 'debugging',
    skills: ['debugging', 'event-driven'],
  }),
  codeEx({
    slug: 'unique-ids-fix',
    title: 'Ticket: the import freezes on large files',
    prompt:
      'Ticket #823: importing a 50,000-row file freezes the server for minutes. The profile shows almost all self time in `uniqueIds`.\n\n' +
      'Fix `uniqueIds(ids)` so it returns the same result (each id once, in order of first appearance) in linear time. The tests count how many times your code reads from the array.',
    starter: code`
      export function uniqueIds(ids) {
        return ids.filter((id, i) => ids.indexOf(id) === i);
      }
    `,
    solution: code`
      export function uniqueIds(ids) {
        const seen = new Set();
        const out = [];
        for (const id of ids) {
          if (!seen.has(id)) {
            seen.add(id);
            out.push(id);
          }
        }
        return out;
      }
    `,
    tests: [
      t('same results', `${has('uniqueIds')}
        assert.deepStrictEqual(mod.uniqueIds([3, 1, 3, 2, 1]), [3, 1, 2]);
        assert.deepStrictEqual(mod.uniqueIds(['a', 'b', 'a']), ['a', 'b']);
        assert.deepStrictEqual(mod.uniqueIds([]), []);`),
      t('linear number of array reads', `${has('uniqueIds')}
        const n = 2000;
        const data = Array.from({ length: n }, (_, i) => i % 1500);
        let reads = 0;
        const counted = new Proxy(data, { get(target, prop, receiver) { reads++; return Reflect.get(target, prop, receiver); } });
        const out = mod.uniqueIds(counted);
        assert.equal(out.length, 1500);
        assert.ok(reads <= 5 * n, 'expected about one read per element, got ' + reads + ' reads for ' + n + ' elements');`),
      t('values that look alike stay distinct', `${has('uniqueIds')}
        assert.deepStrictEqual(mod.uniqueIds([1, '1', 1, 'a', 'A', '1', 2]), [1, '1', 'a', 'A', 2]);
        assert.deepStrictEqual(mod.uniqueIds([NaN, NaN, null, undefined, null]), [NaN, null, undefined]);`),
    ],
    hints: ['`indexOf` scans from the start of the array every time it is called.', 'Remember the ids you have already seen in a `Set`.'],
    explanation: '`filter` visits each element and `indexOf` rescans the array for each one, so the work grows with the square of the input: 2,000 elements need about 2 million reads, and 50,000 need over a billion. A `Set` remembers what has been seen, so each element is handled once and the cost grows linearly.',
    format: 'debugging',
    skills: ['debugging'],
  }),
  fnEx({
    slug: 'leak-suspects',
    title: 'Diff two heap summaries',
    prompt:
      'A heap snapshot summary counts live objects by constructor name. Export `findLeakSuspects(before, after, minGrowth)` that compares two summaries (`{ name: count }` objects).\n\n' +
      'Return `[{ name, growth }]` for every name whose count grew by at least `minGrowth` (a name missing from `before` counts as 0), sorted by `growth` (highest first), then by name alphabetically.',
    fn: 'findLeakSuspects',
    cases: [
      { args: [{ Object: 120000, Array: 80000, Closure: 5000, Socket: 12 }, { Object: 121500, Array: 79000, Closure: 41000, Socket: 12, Timeout: 36000 }, 1000], expect: [{ name: 'Closure', growth: 36000 }, { name: 'Timeout', growth: 36000 }, { name: 'Object', growth: 1500 }] },
      { args: [{ A: 10 }, { A: 10 }, 1], expect: [] },
      { args: [{}, { Listener: 5, Buffer: 2 }, 2], expect: [{ name: 'Listener', growth: 5 }, { name: 'Buffer', growth: 2 }] },
    ],
    starter: S('findLeakSuspects(before, after, minGrowth)'),
    solution: code`
      export function findLeakSuspects(before, after, minGrowth) {
        return Object.entries(after)
          .map(([name, count]) => ({ name, growth: count - (before[name] ?? 0) }))
          .filter((s) => s.growth >= minGrowth)
          .sort((a, b) => b.growth - a.growth || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
      }
    `,
    hints: ['Iterate over `after`, subtract the `before` count (default 0), and filter.', 'Keep growths that are `>= minGrowth`, then sort with `b.growth - a.growth` and break ties by comparing names.'],
    explanation: 'Comparing snapshots taken before and after the same workload shows what accumulated. Here 36,000 new closures and 36,000 new timeouts appeared together, which suggests a `setTimeout` or `setInterval` created per request and never cleared, each holding a closure. Objects that shrank are ignored; leaks grow.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'slowest-spans',
    title: 'Self time from trace spans',
    prompt:
      'A trace records spans `{ id, parent, name, start, end }` (times in ms, `parent` is `null` for the root). A span\'s **self time** is its duration minus the durations of its direct children. Export `slowestSpans(spans, n)` returning the `n` spans with the highest self time as `[{ name, self }]`, sorted by `self` (highest first), then `name`.',
    fn: 'slowestSpans',
    cases: [
      { args: [[
        { id: 1, parent: null, name: 'GET /orders', start: 0, end: 900 },
        { id: 2, parent: 1, name: 'auth', start: 5, end: 25 },
        { id: 3, parent: 1, name: 'loadOrders', start: 30, end: 830 },
        { id: 4, parent: 3, name: 'sql: orders', start: 35, end: 95 },
        { id: 5, parent: 3, name: 'sql: items', start: 100, end: 160 },
        { id: 6, parent: 1, name: 'render', start: 835, end: 895 },
      ], 3], expect: [{ name: 'loadOrders', self: 680 }, { name: 'render', self: 60 }, { name: 'sql: items', self: 60 }] },
      { args: [[{ id: 'a', parent: null, name: 'job', start: 10, end: 20 }], 5], expect: [{ name: 'job', self: 10 }] },
      { args: [[{ id: 1, parent: null, name: 'job', start: 0, end: 100 }, { id: 2, parent: 1, name: 'b-step', start: 0, end: 40 }, { id: 3, parent: 1, name: 'a-step', start: 40, end: 80 }], 5],
        expect: [{ name: 'a-step', self: 40 }, { name: 'b-step', self: 40 }, { name: 'job', self: 20 }], label: 'edge: equal self times sort by name' },
    ],
    starter: S('slowestSpans(spans, n)'),
    solution: code`
      export function slowestSpans(spans, n) {
        const childTime = new Map();
        for (const s of spans) {
          if (s.parent === null) continue;
          childTime.set(s.parent, (childTime.get(s.parent) ?? 0) + (s.end - s.start));
        }
        return spans
          .map((s) => ({ name: s.name, self: s.end - s.start - (childTime.get(s.id) ?? 0) }))
          .sort((a, b) => b.self - a.self || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
          .slice(0, n);
      }
    `,
    hints: ['First sum the durations of each span\'s children, keyed by parent id.', 'Self time is duration minus that sum.'],
    explanation: '`loadOrders` takes 800 ms, but its two SQL children only take 120 ms of that, so 680 ms is spent in its own code. That is the place to look, not the database. Without self time you might have optimized the queries and gained almost nothing.',
    skills: ['observability'],
    reviewOf: ref(M, 'perf-memory', 'detect-n-plus-one'),
  }),
  fnEx({
    slug: 'lag-spikes',
    title: 'Find event loop stalls',
    prompt:
      'A timer is set to fire every `intervalMs`. When synchronous work blocks the event loop, it fires late. Export `findLagSpikes(fireTimes, intervalMs, toleranceMs)`: for each pair of consecutive fire times, the **lag** is `gap - intervalMs`. Return `[{ at, lagMs }]` for every lag greater than `toleranceMs`, where `at` is the later fire time.',
    fn: 'findLagSpikes',
    cases: [
      { args: [[0, 100, 201, 300, 1150, 1250, 1349], 100, 20], expect: [{ at: 1150, lagMs: 750 }] },
      { args: [[0, 100, 230, 330, 460], 100, 20], expect: [{ at: 230, lagMs: 30 }, { at: 460, lagMs: 30 }] },
      { args: [[0, 100, 200], 100, 0], expect: [] },
      { args: [[5], 100, 10], expect: [] },
    ],
    starter: S('findLagSpikes(fireTimes, intervalMs, toleranceMs)'),
    solution: code`
      export function findLagSpikes(fireTimes, intervalMs, toleranceMs) {
        const spikes = [];
        for (let i = 1; i < fireTimes.length; i++) {
          const lag = fireTimes[i] - fireTimes[i - 1] - intervalMs;
          if (lag > toleranceMs) spikes.push({ at: fireTimes[i], lagMs: lag });
        }
        return spikes;
      }
    `,
    hints: ['Compare each fire time with the one before it.', 'Start at index 1: the lag is `fireTimes[i] - fireTimes[i - 1] - intervalMs`, and only lags strictly greater than `toleranceMs` count.'],
    explanation: 'A timer cannot fire while synchronous code is running, so a late tick measures how long the event loop was blocked. A 750 ms stall at a known time lets you match it against logs and find the request that did heavy synchronous work, such as a huge `JSON.parse` or a quadratic loop.',
    skills: ['observability'],
  }),
  parsonsEx({
    slug: 'parsons-dedupe-set',
    title: 'Linear-time dedupe',
    prompt: 'Arrange `uniqueIds(ids)` so it keeps the first occurrence of each id, in order, using a `Set`.',
    lines: [
      'function uniqueIds(ids) {',
      '  const seen = new Set();',
      '  const out = [];',
      '  for (const id of ids) {',
      '    if (seen.has(id)) continue;',
      '    seen.add(id);',
      '    out.push(id);',
      '  }',
      '  return out;',
      '}',
    ],
    distractors: ['    if (out.indexOf(id) !== -1) continue;'],
    hints: ['The membership check must come before you record the id.'],
    explanation: 'The `Set` answers "seen before?" in constant time, so each id costs a fixed amount of work. The distractor works too, but `indexOf` rescans the output array for every id, which reintroduces the quadratic cost the fix was meant to remove.',
  }),
  spotEx({
    slug: 'spot-cache-key',
    title: 'The cache never hits',
    prompt: 'Every request for user 7 calls `load` again, and `cache.size` grows by one on every request. Click the two lines that cause it.',
    code: code`
      const cache = new Map();
      function getProfile(req, load) {
        if (cache.has(req)) return cache.get(req);
        const profile = load(req.userId);
        cache.set(req, profile);
        return profile;
      }`,
    bugLines: [3, 5],
    hints: ['Is the same request object ever used twice?'],
    explanation: 'Lines 3 and 5 key the cache by the request object, and every request is a new object, so lookups never match and entries pile up forever. Keying by `req.userId` on both lines makes repeated requests hit. A size limit is still needed so the cache cannot grow without bound.',
    skills: ['debugging', 'caching'],
  }),
  matchEx({
    slug: 'match-perf-tools',
    title: 'Clue to tool',
    prompt: 'Match each clue with the tool or measurement that investigates it best.',
    pairs: [
      ['One endpoint got 10x slower after a data import', 'A CPU profile of that request'],
      ['Memory climbs steadily across identical requests', 'Two heap snapshots compared by object type'],
      ['Timers and intervals fire hundreds of ms late', 'Event loop lag measurements'],
      ['A request spends its time somewhere across several services', 'A distributed trace with spans'],
      ['The same SQL query runs once per row', 'A query log grouped by normalized statement'],
    ],
    hints: ['Each clue says what kind of resource is being wasted.'],
    explanation: 'Choosing the right measurement is half the work: CPU problems need profiles, memory problems need heap comparisons, stalls need lag measurements, cross-service slowness needs traces, and database chatter needs query logs.',
  }),
  fnEx({
    slug: 'detect-n-plus-one',
    title: 'Challenge: detect N+1 queries',
    difficulty: 3,
    prompt:
      'Export `detectNPlusOne(queries, threshold)`. `queries` is an ordered log of `{ reqId, sql }`.\n\n' +
      '- Normalize each statement: replace single-quoted strings (`\'...\'`) with `?`, then replace every standalone number (digits with word boundaries) with `?`, then collapse runs of whitespace to one space and trim.\n' +
      '- Within each request, count how often each normalized pattern ran.\n' +
      '- Return `[{ reqId, pattern, count }]` for every pattern that ran at least `threshold` times in one request. Order by the request\'s first appearance in the log, then by the pattern\'s first appearance within that request.',
    fn: 'detectNPlusOne',
    cases: [
      {
        args: [[
          { reqId: 'r1', sql: 'SELECT * FROM orders WHERE user_id = 7' },
          { reqId: 'r1', sql: 'SELECT * FROM items WHERE order_id = 101' },
          { reqId: 'r2', sql: "SELECT * FROM users WHERE email = 'a@x.io'" },
          { reqId: 'r1', sql: 'SELECT * FROM items WHERE order_id = 102' },
          { reqId: 'r1', sql: 'SELECT *  FROM items WHERE order_id =  103' },
          { reqId: 'r2', sql: "SELECT * FROM users WHERE email = 'b@x.io'" },
        ], 3],
        expect: [{ reqId: 'r1', pattern: 'SELECT * FROM items WHERE order_id = ?', count: 3 }],
      },
      {
        args: [[
          { reqId: 'a', sql: "UPDATE t SET name = 'x1' WHERE id = 1" },
          { reqId: 'a', sql: "UPDATE t SET name = 'y 2' WHERE id = 2" },
          { reqId: 'a', sql: 'SELECT v2 FROM t' },
          { reqId: 'a', sql: 'SELECT v2 FROM t' },
        ], 2],
        expect: [{ reqId: 'a', pattern: 'UPDATE t SET name = ? WHERE id = ?', count: 2 }, { reqId: 'a', pattern: 'SELECT v2 FROM t', count: 2 }],
      },
      { args: [[{ reqId: 'z', sql: 'SELECT 1' }], 2], expect: [] },
    ],
    starter: S('detectNPlusOne(queries, threshold)'),
    solution: code`
      const normalize = (sql) => sql.replace(/'[^']*'/g, '?').replace(/\\b\\d+\\b/g, '?').replace(/\\s+/g, ' ').trim();

      export function detectNPlusOne(queries, threshold) {
        const byReq = new Map();
        for (const { reqId, sql } of queries) {
          if (!byReq.has(reqId)) byReq.set(reqId, new Map());
          const patterns = byReq.get(reqId);
          const p = normalize(sql);
          patterns.set(p, (patterns.get(p) ?? 0) + 1);
        }
        const out = [];
        for (const [reqId, patterns] of byReq) {
          for (const [pattern, count] of patterns) {
            if (count >= threshold) out.push({ reqId, pattern, count });
          }
        }
        return out;
      }
    `,
    hints: ['Normalizing makes `order_id = 101` and `order_id = 102` the same pattern.', '`\\b\\d+\\b` matches standalone numbers but not the `2` in `v2`.', 'Nested `Map`s keep insertion order, which gives you the required output order for free.'],
    explanation: 'An N+1 problem is one query for a list followed by one query per item. Each query is fast, so nothing looks slow in isolation; the clue is the repetition. Normalizing literals away groups the per-item queries into one pattern with a high count, which points at the loop that should become a single `IN (...)` query or a join.',
    skills: ['observability', 'sql-joins'],
  }),
]);

// ---------- Lesson 2: rubber ducking and bug reports ----------

const reports = lesson('bug-reports', 'Rubber ducking and bug reports', `
## Explain it, then write it down

**Rubber-duck debugging** means explaining your code, line by line, to someone who knows nothing about it: a colleague, or literally a rubber duck on your desk. It works because explaining forces you to say what each line *actually* does instead of what you *meant* it to do. The moment you hear yourself say "and then this sorts the numbers... well, it sorts them as strings", you have found the bug.

When you cannot fix a bug yourself, or you find one in someone else's code, a **bug report** hands your investigation to another person. A good report lets them reproduce the problem in minutes without asking you anything:

- **Title**: the symptom and where it happens. "Median of [10, 2, 9] returns 2 on the stats page", not "stats broken".
- **Environment**: version, browser or Node version, operating system, relevant config.
- **Steps to reproduce**: numbered, minimal, starting from a known state.
- **Expected** and **actual** results, stated separately and precisely.
- **Frequency**: always, sometimes (how often), or once.
- **Evidence**: the minimal repro, error message, stack trace, relevant log lines (with secrets removed).

Every fix should also leave a **regression test** behind: the repro from the report, turned into an automated check that fails on the old code and passes on the new.

### Worked example: ducking a median

\`\`\`js
function median(nums) {
  const sorted = nums.sort();
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
\`\`\`

Explaining aloud: "Line 2 sorts the numbers." Does it? \`sort()\` with no comparator compares **strings**, so \`[10, 2, 9]\` becomes \`[10, 2, 9]\` ("10" < "2" < "9"). The median comes out as 2 instead of 9. And "sorts a copy"? No: \`sort\` mutates \`nums\`, so the caller's array is reordered too. Two bugs found by narrating one line honestly. The fix: \`[...nums].sort((a, b) => a - b)\`.

### Common mistakes

- Titles like "bug", "broken", or "doesn't work", which say nothing searchable.
- Writing "it's wrong" instead of the exact expected and actual values.
- Steps that start from "my account" or "my data" that nobody else has.
- Pasting a whole log file, with tokens in it, instead of the few relevant lines.
- Fixing the bug without adding a test, so it can quietly return.
`, [
  quiz({
    slug: 'quiz-best-title',
    prompt: 'Which bug report title is most useful?',
    options: [
      'CSV export drops rows whose name contains a comma (orders page, v4.2)',
      'Export is broken',
      'URGENT: please fix ASAP',
      'CSV export bug: some rows go missing for some customers, please investigate',
    ],
    answer: 0,
    hints: ['Which title could someone search for, and reproduce from, without reading the body?'],
    explanation: 'A good title states the symptom, the trigger, and where it happens, so a triager can judge severity, spot duplicates, and guess where to look. The others only say that something, somewhere, is wrong.',
  }),
  flashcard({
    slug: 'card-expected-actual',
    front: 'Why should a bug report state **expected** and **actual** results separately?',
    back: 'So the reader knows exactly what "wrong" means. "Expected total 81.00, actual 90.00" can be checked and turned into a test; "the total is wrong" cannot.',
    explanation: 'Separating the two also exposes disagreements early: sometimes the "bug" is a misunderstanding of what the expected behavior is.',
  }),
  stepsEx({
    slug: 'worked-rubber-duck',
    title: 'Explaining a function to a duck',
    prompt: '`paginate(items, page, size)` is supposed to return page 1 as the first `size` items. Users say page 1 shows the second page of results. Explain it line by line.',
    steps: [
      { text: '```js\nfunction paginate(items, page, size) {\n  const start = page * size;\n  return items.slice(start, start + size);\n}\n```\n"Line 2 computes where the page starts. For page 1 and size 10, `start` is..."',
        question: 'What is `start` for page 1, size 10?', options: ['10', '0', '1'], answer: 0 },
      { text: '"...10. And the first item is at index 0." Saying the number out loud exposes the mismatch: pages are numbered from 1 in the UI, but the formula assumes they start at 0.',
        question: 'What should line 2 be?', options: ['`const start = (page - 1) * size;`', '`const start = page * size - 1;`', '`const start = page + size;`'], answer: 0 },
      { text: '`(page - 1) * size` maps page 1 to index 0 and page 2 to index 10. "Line 3 slices `size` items from `start`." Correct, since `slice` excludes its end index.',
        question: 'What else should the narration check?', options: ['Edge cases: page 0, a page past the end, an empty list', 'Whether `slice` is fast enough for a list of a few thousand items', 'Nothing; it is fixed'], answer: 0 },
      { text: 'Narrating edge cases: page 0 would give a negative start, and `slice(-10, 0)` returns `[]`, so clamp the page to at least 1. A page past the end returns `[]`, which is fine. Add tests for page 1, page 2, and page 0, then fix.' },
    ],
    hints: ['Plug real numbers into each line as you explain it.'],
    explanation: 'Rubber ducking works when you narrate with concrete values, not intentions. "Start is page times size" sounds right; "start is 10 for page 1" is obviously wrong. Continuing the narration into edge cases finds the next bug before a user does.',
  }),
  fnEx({
    slug: 'lint-bug-report',
    title: 'Check a bug report before filing it',
    prompt:
      'Export `lintBugReport(report)`. A report has `title`, `steps` (an array of strings), `expected`, `actual`, and `environment`. Return a list of problem codes, in this order, for every problem found:\n\n' +
      '1. `"missing-title"` if the title is missing or blank; otherwise `"vague-title"` if the trimmed title is shorter than 15 characters.\n' +
      '2. `"missing-steps"` if `steps` is not an array with at least one non-blank string.\n' +
      '3. `"missing-expected"` and 4. `"missing-actual"` if those are missing or blank.\n' +
      '5. `"expected-equals-actual"` if both are present and equal after trimming and lowercasing.\n' +
      '6. `"missing-environment"` if it is missing or blank.\n\n' +
      'A complete report returns `[]`.',
    fn: 'lintBugReport',
    cases: [
      { args: [{ title: 'Median of [10, 2, 9] returns 2 on the stats page', steps: ['Open /stats', 'Enter 10, 2, 9'], expected: 'Median 9', actual: 'Median 2', environment: 'v3.1, Chrome 129' }], expect: [] },
      { args: [{ title: 'broken', steps: [], expected: '', actual: 'it crashes', environment: '' }], expect: ['vague-title', 'missing-steps', 'missing-expected', 'missing-environment'] },
      { args: [{ title: '   ', steps: ['  '], expected: 'Total 81', actual: ' total 81 ', environment: 'v2' }], expect: ['missing-title', 'missing-steps', 'expected-equals-actual'] },
      { args: [{}], expect: ['missing-title', 'missing-steps', 'missing-expected', 'missing-actual', 'missing-environment'] },
    ],
    starter: S('lintBugReport(report)'),
    solution: code`
      const blank = (v) => typeof v !== 'string' || v.trim() === '';

      export function lintBugReport(report) {
        const problems = [];
        if (blank(report.title)) problems.push('missing-title');
        else if (report.title.trim().length < 15) problems.push('vague-title');
        if (!Array.isArray(report.steps) || !report.steps.some((s) => !blank(s))) problems.push('missing-steps');
        if (blank(report.expected)) problems.push('missing-expected');
        if (blank(report.actual)) problems.push('missing-actual');
        if (!blank(report.expected) && !blank(report.actual) && report.expected.trim().toLowerCase() === report.actual.trim().toLowerCase()) problems.push('expected-equals-actual');
        if (blank(report.environment)) problems.push('missing-environment');
        return problems;
      }
    `,
    hints: ['Write a `blank(value)` helper that is true for non-strings and whitespace-only strings.', 'Check the rules in the listed order and push codes as you go.'],
    explanation: 'Each rule catches a report that would bounce back with a question: "what were you doing?", "what did you expect?", "which version?". An "expected equals actual" report usually means the reporter described the same thing twice and the real symptom is missing.',
  }),
  fnEx({
    slug: 'format-bug-report',
    title: 'Render a bug report as markdown',
    prompt:
      'Export `formatBugReport(report)` that renders `{ title, environment, frequency?, steps, expected, actual, logs? }` as markdown, with lines joined by `"\\n"`:\n\n' +
      '```\n## <title>\n\n**Environment:** <environment>\n**Frequency:** <frequency>      (only if frequency is given)\n\n### Steps to reproduce\n1. <first step>\n2. <second step>\n\n### Expected\n<expected>\n\n### Actual\n<actual>\n```\n\n' +
      'If `logs` is a non-empty array, add a blank line, `### Logs`, a line with three backticks, one line per log entry, and a closing line with three backticks.',
    fn: 'formatBugReport',
    cases: [
      { args: [{ title: 'Median of [10, 2, 9] returns 2', environment: 'v3.1', steps: ['Open /stats', 'Enter 10, 2, 9'], expected: '9', actual: '2' }],
        expect: '## Median of [10, 2, 9] returns 2\n\n**Environment:** v3.1\n\n### Steps to reproduce\n1. Open /stats\n2. Enter 10, 2, 9\n\n### Expected\n9\n\n### Actual\n2' },
      { args: [{ title: 'Checkout times out', environment: 'v4.0, Node 22', frequency: 'about 1 in 20 requests', steps: ['Add 3 items', 'Pay with a saved card'], expected: 'Order confirmed', actual: '504 after 30s', logs: ['level=error msg="payment timeout" reqId=r-17'] }],
        expect: '## Checkout times out\n\n**Environment:** v4.0, Node 22\n**Frequency:** about 1 in 20 requests\n\n### Steps to reproduce\n1. Add 3 items\n2. Pay with a saved card\n\n### Expected\nOrder confirmed\n\n### Actual\n504 after 30s\n\n### Logs\n```\nlevel=error msg="payment timeout" reqId=r-17\n```' },
      { args: [{ title: 'Export button does nothing', environment: 'v2.0, Firefox', steps: ['Open /reports'], expected: 'A CSV downloads', actual: 'Nothing happens', logs: [] }],
        expect: '## Export button does nothing\n\n**Environment:** v2.0, Firefox\n\n### Steps to reproduce\n1. Open /reports\n\n### Expected\nA CSV downloads\n\n### Actual\nNothing happens', label: 'edge: an empty logs array adds no section' },
    ],
    starter: S('formatBugReport(report)'),
    solution: code`
      export function formatBugReport(report) {
        const fence = '\`\`\`';
        const lines = ['## ' + report.title, '', '**Environment:** ' + report.environment];
        if (report.frequency) lines.push('**Frequency:** ' + report.frequency);
        lines.push('', '### Steps to reproduce');
        report.steps.forEach((step, i) => lines.push((i + 1) + '. ' + step));
        lines.push('', '### Expected', report.expected, '', '### Actual', report.actual);
        if (Array.isArray(report.logs) && report.logs.length > 0) {
          lines.push('', '### Logs', fence, ...report.logs, fence);
        }
        return lines.join('\\n');
      }
    `,
    hints: ['Build an array of lines and `join("\\n")` at the end.', 'Optional sections are pushed only when their data is present.'],
    explanation: 'A fixed structure makes reports scannable: a reader always finds the steps and the expected-versus-actual in the same place. Generating it from fields (for example from a form or a test failure) guarantees no section is forgotten.',
    reviewOf: ref(M, 'bug-reports', 'investigate'),
  }),
  codeEx({
    slug: 'regression-test',
    title: 'Turn a bug report into a regression test',
    prompt:
      'Export `makeRegressionTest(cases)`. Each case is `{ input, expected }`, taken from a bug report. Return a function `check(fn)` that calls `fn(input)` for every case, in order:\n\n' +
      '- If a call throws, or its result differs from `expected` (compare with `JSON.stringify`), throw an `Error` whose message contains `JSON.stringify(input)` for the first failing case.\n' +
      '- Pass each call a **copy** of the input (with `structuredClone`), and also fail if `fn` mutated that copy (its `JSON.stringify` changed).\n' +
      '- If every case passes, return `true`.\n\n' +
      'The tests run your check against a correct `median` and several buggy ones.',
    starter: S('makeRegressionTest(cases)'),
    solution: code`
      export function makeRegressionTest(cases) {
        return function check(fn) {
          for (const { input, expected } of cases) {
            const label = JSON.stringify(input);
            const arg = structuredClone(input);
            let result;
            try {
              result = fn(arg);
            } catch (err) {
              throw new Error('threw for input ' + label + ': ' + (err?.message ?? err));
            }
            if (JSON.stringify(result) !== JSON.stringify(expected)) {
              throw new Error('wrong result for input ' + label + ': expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(result));
            }
            if (JSON.stringify(arg) !== label) throw new Error('mutated input ' + label);
          }
          return true;
        };
      }
    `,
    tests: [
      t('accepts a correct implementation', `${has('makeRegressionTest')}
        const check = mod.makeRegressionTest([{ input: [10, 2, 9], expected: 9 }, { input: [4, 1, 3, 2], expected: 2.5 }, { input: [], expected: null }]);
        const good = (nums) => { if (!nums.length) return null; const s = [...nums].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
        assert.equal(check(good), true);`),
      t('rejects the original string-sort bug and names the input', `${has('makeRegressionTest')}
        const check = mod.makeRegressionTest([{ input: [10, 2, 9], expected: 9 }]);
        const stringSort = (nums) => { const s = [...nums].sort(); return s[Math.floor(s.length / 2)]; };
        assert.throws(() => check(stringSort), (e) => e.message.includes('[10,2,9]'));`),
      t('rejects mutation and crashes', `${has('makeRegressionTest')}
        const cases = [{ input: [3, 1, 2], expected: 2 }, { input: [], expected: null }];
        const check = mod.makeRegressionTest(cases);
        const mutating = (nums) => (nums.length ? nums.sort((a, b) => a - b)[Math.floor(nums.length / 2)] : null);
        assert.throws(() => check(mutating), (e) => e.message.includes('[3,1,2]'));
        const crashes = (nums) => nums.slice().sort((a, b) => a - b)[Math.floor(nums.length / 2)].valueOf();
        assert.throws(() => check(crashes), (e) => e.message.includes('[]'));
        assert.deepStrictEqual(cases[0].input, [3, 1, 2], 'the recorded cases must not be changed');`),
      t('checks the cases in order', `${has('makeRegressionTest')}
        const check = mod.makeRegressionTest([{ input: 1, expected: 2 }, { input: 2, expected: 4 }, { input: 3, expected: 6 }]);
        assert.throws(() => check((n) => (n === 3 ? 0 : n * 2)), (e) => e.message.includes('3') && !e.message.includes('input 1'));
        assert.equal(check((n) => n * 2), true);`),
    ],
    hints: ['Clone the input before each call so you can detect mutation and keep the recorded case intact.', 'Wrap the call in try/catch so a crash also produces a message naming the input.'],
    explanation: 'A regression test is the bug report\'s repro made executable. It must fail for every way the bug can come back: the wrong result, a crash, or the hidden mutation the duck session found. Naming the failing input in the message means whoever breaks it next sees the original report\'s case immediately.',
    format: 'test-writing',
    skills: ['testing'],
  }),
  fnEx({
    slug: 'triage',
    title: 'Triage a report',
    prompt:
      'Export `triage(report)` returning a priority for `{ dataLoss, security, crash, frequency, usersAffected, workaround }` (`frequency` is `"always"`, `"sometimes"`, or `"rare"`). Apply the first rule that matches:\n\n' +
      '1. `dataLoss` or `security` is true: `"P0"`.\n' +
      '2. `crash` is true and `frequency` is `"always"`: `"P1"`.\n' +
      '3. `usersAffected >= 1000` and no `workaround`: `"P1"`.\n' +
      '4. `crash` is true, or `usersAffected >= 100`: `"P2"`.\n' +
      '5. Otherwise: `"P3"`.',
    fn: 'triage',
    cases: [
      { args: [{ dataLoss: true, security: false, crash: false, frequency: 'rare', usersAffected: 1, workaround: true }], expect: 'P0' },
      { args: [{ dataLoss: false, security: true, crash: false, frequency: 'rare', usersAffected: 0, workaround: false }], expect: 'P0' },
      { args: [{ dataLoss: false, security: false, crash: true, frequency: 'always', usersAffected: 5, workaround: true }], expect: 'P1' },
      { args: [{ dataLoss: false, security: false, crash: false, frequency: 'sometimes', usersAffected: 5000, workaround: false }], expect: 'P1' },
      { args: [{ dataLoss: false, security: false, crash: false, frequency: 'sometimes', usersAffected: 5000, workaround: true }], expect: 'P2' },
      { args: [{ dataLoss: false, security: false, crash: true, frequency: 'rare', usersAffected: 3, workaround: false }], expect: 'P2' },
      { args: [{ dataLoss: false, security: false, crash: false, frequency: 'always', usersAffected: 40, workaround: false }], expect: 'P3' },
    ],
    starter: S('triage(report)'),
    solution: code`
      export function triage(report) {
        const { dataLoss, security, crash, frequency, usersAffected, workaround } = report;
        if (dataLoss || security) return 'P0';
        if (crash && frequency === 'always') return 'P1';
        if (usersAffected >= 1000 && !workaround) return 'P1';
        if (crash || usersAffected >= 100) return 'P2';
        return 'P3';
      }
    `,
    hints: ['Check the rules in order and return at the first match.', 'A crash that happens `"sometimes"` skips rule 2, but it is still P1 under rule 3 when 1000 or more users have no workaround.'],
    explanation: 'Triage rules turn a pile of reports into an order of work. Data loss and security come first because their damage keeps growing and cannot always be undone. A workaround lowers urgency even for widespread bugs, which is why the fields a reporter fills in (frequency, users affected, workaround) matter so much.',
  }),
  codeEx({
    slug: 'median-fix',
    title: 'Ticket: median of [10, 2, 9] is 2',
    prompt:
      'Ticket #840: the stats page shows a median of 2 for the values 10, 2, 9, and after viewing the median, the values table shows them in a different order.\n\n' +
      'Fix `median(nums)`: sort numerically, never modify `nums`, and return `null` for an empty array.',
    starter: code`
      export function median(nums) {
        const sorted = nums.sort();
        const mid = Math.floor(sorted.length / 2);
        return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      }
    `,
    solution: code`
      export function median(nums) {
        if (nums.length === 0) return null;
        const sorted = [...nums].sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      }
    `,
    tests: [
      t('numeric order', `${has('median')}
        assert.equal(mod.median([10, 2, 9]), 9);
        assert.equal(mod.median([100, 25, 3, 7]), 16);
        assert.equal(mod.median([5]), 5);`),
      t("does not reorder the caller's array",`${has('median')}
        const values = [10, 2, 9];
        mod.median(values);
        assert.deepStrictEqual(values, [10, 2, 9]);`),
      t('empty input', `${has('median')}
        assert.strictEqual(mod.median([]), null);`),
    ],
    hints: ['`sort()` without a comparator compares values as strings.', '`sort` reorders the array in place. Sort a copy instead.'],
    explanation: 'Both symptoms came from line 2. Without a comparator, `sort` compares `"10"`, `"2"`, and `"9"` as strings, so 10 sorts first. And `sort` mutates, so the caller\'s table was reordered as a side effect. Copying with `[...nums]` and passing `(a, b) => a - b` fixes both.',
    format: 'debugging',
    skills: ['debugging', 'immutability'],
  }),
  fnEx({
    slug: 'paginate-fix',
    title: 'Ticket: page 1 shows the second page',
    prompt:
      'Ticket #846: page 1 of the order list shows orders 11 to 20, and the page count is one short when the last page is partial.\n\n' +
      'Fix `paginate(items, page, pageSize)`. Pages are numbered from 1; a `page` below 1 is treated as 1. Return `{ items, totalPages }` where `totalPages` is `Math.ceil(items.length / pageSize)`.',
    fn: 'paginate',
    cases: [
      { args: [[1, 2, 3, 4, 5, 6, 7], 1, 3], expect: { items: [1, 2, 3], totalPages: 3 } },
      { args: [[1, 2, 3, 4, 5, 6, 7], 3, 3], expect: { items: [7], totalPages: 3 } },
      { args: [[1, 2, 3, 4, 5, 6, 7], 0, 3], expect: { items: [1, 2, 3], totalPages: 3 } },
      { args: [[1, 2, 3, 4, 5, 6], 2, 3], expect: { items: [4, 5, 6], totalPages: 2 } },
      { args: [[1, 2], 5, 3], expect: { items: [], totalPages: 1 } },
      { args: [[], 1, 10], expect: { items: [], totalPages: 0 } },
    ],
    starter: code`
      export function paginate(items, page, pageSize) {
        const start = page * pageSize;
        return { items: items.slice(start, start + pageSize), totalPages: Math.floor(items.length / pageSize) };
      }
    `,
    solution: code`
      export function paginate(items, page, pageSize) {
        const current = Math.max(1, page);
        const start = (current - 1) * pageSize;
        return { items: items.slice(start, start + pageSize), totalPages: Math.ceil(items.length / pageSize) };
      }
    `,
    hints: ['For page 1, the start index must be 0.', '7 items in pages of 3 need 3 pages, not 2.'],
    explanation: 'Two off-by-one errors: the start index assumed pages counted from 0, and `Math.floor` dropped the partial last page. Narrating with real numbers ("page 1 starts at 3, but the first item is index 0") exposes the first; "7 items, 3 per page, that is 2 pages?" exposes the second.',
    format: 'debugging',
    skills: ['debugging', 'pagination'],
  }),
  codeEx({
    slug: 'title-case-fix',
    title: 'Ticket: crash on double spaces',
    prompt:
      'Ticket #851: saving a product named `"blue  mug"` (two spaces) crashes with `TypeError: Cannot read properties of undefined (reading \'toUpperCase\')`.\n\n' +
      'Fix `titleCase(text)`: uppercase the first letter of every word and lowercase the rest, keeping all spacing exactly as it was (words are separated by single space characters, so empty pieces must survive).',
    starter: code`
      export function titleCase(text) {
        return text
          .split(' ')
          .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
          .join(' ');
      }
    `,
    solution: code`
      export function titleCase(text) {
        return text
          .split(' ')
          .map((w) => (w === '' ? w : w[0].toUpperCase() + w.slice(1).toLowerCase()))
          .join(' ');
      }
    `,
    tests: [
      t('normal titles', `${has('titleCase')}
        assert.equal(mod.titleCase('blue MUG'), 'Blue Mug');
        assert.equal(mod.titleCase('a'), 'A');`),
      t('keeps spacing and survives empty pieces', `${has('titleCase')}
        assert.equal(mod.titleCase('blue  mug'), 'Blue  Mug');
        assert.equal(mod.titleCase(' leading and trailing '), ' Leading And Trailing ');`),
      t('only the first letter of each space-separated word is upper case', `${has('titleCase')}
        assert.equal(mod.titleCase('hELLO wORLD'), 'Hello World');
        assert.equal(mod.titleCase("o'neil-smith RE-ORDER"), "O'neil-smith Re-order");
        assert.equal(mod.titleCase(''), '');`),
    ],
    hints: ['What does `"blue  mug".split(" ")` return?', 'An empty string has no `[0]`.'],
    explanation: 'Splitting on a single space turns two spaces into an empty piece, and `""[0]` is `undefined`, so `.toUpperCase()` crashes. Narrate the split for the exact input from the ticket and the empty string jumps out. Mapping empty pieces to themselves keeps the original spacing.',
    format: 'debugging',
    skills: ['debugging'],
  }),
  writtenEx({
    slug: 'write-bug-report',
    title: 'Write the bug report',
    difficulty: 2,
    format: 'debugging',
    prompt:
      'You investigated this problem and now need to hand it to the payments team. Write a complete bug report.\n\n' +
      '**What you found:**\n\n' +
      '- Version 4.2.0 of the shop, in production since Monday. Node 22.\n' +
      '- Customers with a coupon whose code contains lowercase letters (for example `save10`) are charged full price. Uppercase codes like `SAVE10` work.\n' +
      '- It happens every time for lowercase codes. About 300 orders since Monday are affected; support can refund manually.\n' +
      '- Log line from one affected order: `level=warn msg="coupon not found" code=save10 orderId=9183 reqId=r-55 authToken=eyJhbGci...`\n' +
      '- In 4.1.3, the coupon lookup lowercased codes before searching. In 4.2.0 a refactor removed `.toLowerCase()` from `findCoupon`, and the coupon table stores codes in uppercase.\n' +
      '- Minimal repro: `findCoupon("save10")` returns `undefined`; `findCoupon("SAVE10")` returns the coupon.',
    starter: 'Title:\n\nEnvironment:\n\nSteps to reproduce:\n1.\n\nExpected:\n\nActual:\n\nFrequency / impact:\n\nEvidence:\n',
    solution:
      'Title: Lowercase coupon codes are ignored at checkout (charged full price) since v4.2.0\n\n' +
      'Environment: shop v4.2.0 in production (since Monday), Node 22. Last known good: v4.1.3.\n\n' +
      'Steps to reproduce:\n1. Add any item to the cart.\n2. Enter the coupon code `save10` (lowercase) at checkout.\n3. Complete the payment.\n\n' +
      'Expected: the SAVE10 discount is applied, as it is for `SAVE10` and as it was in v4.1.3.\n\n' +
      'Actual: no discount; the customer is charged full price. Logs show `coupon not found code=save10`.\n\n' +
      'Frequency / impact: every time for codes containing lowercase letters. About 300 orders since Monday; support is refunding manually as a workaround.\n\n' +
      'Evidence: minimal repro `findCoupon("save10")` returns `undefined` while `findCoupon("SAVE10")` returns the coupon. The 4.2.0 refactor removed `.toLowerCase()` from `findCoupon`; codes are stored uppercase. Example log (token removed): `level=warn msg="coupon not found" code=save10 orderId=9183 reqId=r-55`.\n\n' +
      'Suggested fix: normalize the code (e.g. `code.trim().toUpperCase()`) before lookup, add a regression test for a lowercase code, and list affected orders for refunds.',
    rubric: [
      { id: 'specific-title', label: 'The title names the symptom (full price charged / coupon ignored), the trigger (lowercase codes), and the version.' },
      { id: 'environment', label: 'States the version, Node version, and the last known good version 4.1.3.' },
      { id: 'repro-steps', label: 'Gives numbered steps that anyone can follow, including the exact lowercase code.' },
      { id: 'expected-actual', label: 'States expected and actual results separately and precisely.' },
      { id: 'impact', label: 'Includes frequency (every time), scale (about 300 orders), and the manual refund workaround.' },
      { id: 'minimal-repro', label: 'Includes the one-line repro comparing `findCoupon("save10")` and `findCoupon("SAVE10")`.' },
      { id: 'no-secrets', label: 'Quotes the log line with the auth token removed.' },
    ],
    hints: ['Use every fact you were given, but not the token.', 'Could someone on another team reproduce it from your steps alone?'],
    explanation: 'A strong report lets the payments team confirm the bug in a minute (the one-line repro), judge its urgency (every time, about 300 orders, a workaround exists), and find the cause (the 4.2.0 refactor). Removing the token from the log line matters: bug trackers are read by many people and kept for years.',
    skills: ['debugging'],
  }),
  parsonsEx({
    slug: 'parsons-regression-test',
    title: 'A regression test for the median bug',
    prompt: 'Arrange a test that fails on the original `median` bug (string sort and mutation) and passes on the fix. `test`, `assert`, and `median` are available.',
    lines: [
      "test('median sorts numerically and leaves its input alone', () => {",
      '  const input = [10, 2, 9];',
      '  const before = [...input];',
      '  const result = median(input);',
      '  assert.deepEqual({ result, input }, { result: 9, input: before });',
      '});',
    ],
    distractors: ['  const before = input;'],
    hints: ['To detect mutation, `before` must be a separate copy taken before the call.'],
    explanation: 'The test records a copy of the input, calls `median`, then checks the result and that the input is unchanged, in one assertion. The distractor stores a reference to the same array, so a mutation would change `before` too and the check could never fail.',
    skills: ['testing'],
  }),
  spotEx({
    slug: 'spot-count-words',
    title: 'Three words in "hello  world"',
    prompt: '`countWords("hello  world")` (two spaces) returns `3`, and `countWords("")` returns `1`. Click the line that causes it.',
    code: code`
      function countWords(text) {
        const words = text.trim().split(' ');
        return words.length;
      }`,
    bugLines: [2],
    hints: ['Say out loud what `split(" ")` returns for two spaces in a row, and for an empty string.'],
    explanation: '`split(" ")` creates an empty piece between two adjacent spaces, and `"".split(" ")` is `[""]`, a one-element array. Splitting on runs of whitespace and ignoring empty pieces fixes both: `text.split(/\\s+/).filter(Boolean)`. Narrating the split with the exact input is how a duck session finds this.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-report-sections',
    title: 'Which section is it?',
    prompt: 'Match each piece of information with the bug report section it belongs in.',
    pairs: [
      ['"Checkout shows $90.00 instead of $81.00 with code SAVE10"', 'Title'],
      ['"v4.2.0, Chrome 129, Windows 11"', 'Environment'],
      ['"1. Add a $100 item  2. Enter SAVE10  3. Open checkout"', 'Steps to reproduce'],
      ['"Total is $81.00"', 'Expected result'],
      ['"Total is $90.00, coupon line missing"', 'Actual result'],
      ['"Every time, for all lowercase codes"', 'Frequency'],
    ],
    hints: ['The title summarizes; the other sections give the details.'],
    explanation: 'Each section answers one question a fixer will ask: what is wrong, where, how to see it, what should happen, what does happen, and how often. Keeping them separate makes a report scannable and easy to turn into a test.',
  }),
  codeEx({
    slug: 'investigate',
    title: 'Challenge: bisect, diff, and draft the report',
    difficulty: 3,
    prompt:
      'Combine the module\'s tools into one investigation. Export `investigate({ versions, isBad, logsFor })`.\n\n' +
      '1. Bisect `versions` exactly as in `bisectVersions`: the first is known good, the last known bad (neither is tested), always test `Math.floor((good + bad) / 2)`, and record `tested`.\n' +
      '2. Get `logsFor(lastGood)` and `logsFor(firstBad)`: arrays of lines starting with a timestamp token and a space. Find the first divergence after removing that token, as in `firstLogDivergence` (`null` for a side that ran out; `null` overall if identical).\n' +
      '3. Return `{ title, lastGood, firstBad, tested, divergence }` where `title` is `"Regression in <firstBad> (last good <lastGood>)"`, followed by `": <bad line>"` when there is a divergence whose bad side is not `null`.',
    starter: S('investigate({ versions, isBad, logsFor })'),
    solution: code`
      const strip = (line) => line.slice(line.indexOf(' ') + 1);

      function divergence(goodLines, badLines) {
        const n = Math.max(goodLines.length, badLines.length);
        for (let i = 0; i < n; i++) {
          const good = i < goodLines.length ? strip(goodLines[i]) : null;
          const bad = i < badLines.length ? strip(badLines[i]) : null;
          if (good !== bad) return { index: i, good, bad };
        }
        return null;
      }

      export function investigate({ versions, isBad, logsFor }) {
        let good = 0;
        let bad = versions.length - 1;
        const tested = [];
        while (bad - good > 1) {
          const mid = Math.floor((good + bad) / 2);
          tested.push(versions[mid]);
          if (isBad(versions[mid])) bad = mid;
          else good = mid;
        }
        const lastGood = versions[good];
        const firstBad = versions[bad];
        const diff = divergence(logsFor(lastGood), logsFor(firstBad));
        let title = 'Regression in ' + firstBad + ' (last good ' + lastGood + ')';
        if (diff && diff.bad !== null) title += ': ' + diff.bad;
        return { title, lastGood, firstBad, tested, divergence: diff };
      }
    `,
    tests: [
      t('finds the release and the first different log line', `${has('investigate')}
        const versions = ['4.1.0', '4.1.1', '4.1.2', '4.1.3', '4.2.0', '4.2.1'];
        const badFrom = 4;
        const logs = {
          '4.1.3': ['09:00:00.001 cart loaded', '09:00:00.004 coupon SAVE10 applied', '09:00:00.009 total 81.00'],
          '4.2.0': ['10:30:12.120 cart loaded', '10:30:12.127 coupon not found: save10', '10:30:12.130 total 90.00'],
        };
        const out = mod.investigate({ versions, isBad: (v) => versions.indexOf(v) >= badFrom, logsFor: (v) => logs[v] });
        assert.deepStrictEqual(out, {
          title: 'Regression in 4.2.0 (last good 4.1.3): coupon not found: save10',
          lastGood: '4.1.3',
          firstBad: '4.2.0',
          tested: ['4.1.2', '4.1.3', '4.2.0'],
          divergence: { index: 1, good: 'coupon SAVE10 applied', bad: 'coupon not found: save10' },
        });`),
      t('identical logs and missing lines', `${has('investigate')}
        const same = mod.investigate({ versions: ['a', 'b'], isBad: () => { throw new Error('no tests needed'); }, logsFor: () => ['1 x', '2 y'] });
        assert.deepStrictEqual(same, { title: 'Regression in b (last good a)', lastGood: 'a', firstBad: 'b', tested: [], divergence: null });
        const shorter = mod.investigate({ versions: ['a', 'b', 'c'], isBad: (v) => v !== 'a', logsFor: (v) => (v === 'a' ? ['1 start', '2 done'] : ['5 start']) });
        assert.equal(shorter.firstBad, 'b');
        assert.deepStrictEqual(shorter.divergence, { index: 1, good: 'done', bad: null });
        assert.equal(shorter.title, 'Regression in b (last good a)');`),
      t('fetches only the boundary logs and quotes an extra bad line', `${has('investigate')}
        const versions = ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8'];
        const fetched = [];
        const out = mod.investigate({
          versions,
          isBad: (v) => versions.indexOf(v) >= 2,
          logsFor: (v) => { fetched.push(v); return v === 'v2' ? ['t1 boot', 't2 ready'] : ['t9 boot', 't9 ready', 't9 retry queue full']; },
        });
        assert.deepStrictEqual(fetched.sort(), ['v2', 'v3'], 'fetch logs for lastGood and firstBad only');
        assert.deepStrictEqual(out, {
          title: 'Regression in v3 (last good v2): retry queue full',
          lastGood: 'v2',
          firstBad: 'v3',
          tested: ['v4', 'v2', 'v3'],
          divergence: { index: 2, good: null, bad: 'retry queue full' },
        });`),
    ],
    hints: ['Reuse the bisection loop from `bisectVersions` and the comparison from `firstLogDivergence`.', 'Only fetch logs for the two boundary versions.', 'Build the title last, once you know whether there is a bad line to quote.'],
    explanation: 'This is the whole craft in one function: bisection narrows history to one release, a log diff between the two boundary versions shows where behavior changed, and the result is phrased as a report title someone can act on. Each step uses evidence, not guesses, and the output is a repro and a lead rather than "something broke".',
    skills: ['debugging', 'observability'],
  }),
]);

export default module_(M, 'Performance, Memory & Bug Reports', [perf, reports]);
