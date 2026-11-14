import { lesson, module_, codeEx, quiz, outputEx, code } from '../_lib.mjs';
import { ASYNC, drills, starter } from './_perf.mjs';
import { finish } from './reinforce.mjs';

const C = 'performance-caching/caches';

// ---------- Lesson: lru-ttl ----------

const lruTtl = lesson(
  'lru-ttl',
  'LRU and TTL Caches',
  `
## Two questions every cache must answer

A cache has finite memory, and its data goes stale. So it needs two policies:

1. **What to evict when full?** **LRU** (least recently used) throws out the entry that has gone longest without being read or written, on the bet that recently used data will be used again.
2. **When is an entry too old?** **TTL** (time to live) stamps each entry and treats it as missing once \`ttlMs\` has passed.

JavaScript's \`Map\` makes LRU almost free, because it iterates keys in **insertion order**. To mark a key as recently used, delete it and set it again so it moves to the end. The **first** key is then always the least recently used one.

\`\`\`js
function createLru(max) {
  const map = new Map();
  return {
    get(key) {
      if (!map.has(key)) return undefined;
      const value = map.get(key);
      map.delete(key);          // move to the end:
      map.set(key, value);      // now the most recently used
      return value;
    },
    set(key, value) {
      if (map.has(key)) map.delete(key);
      map.set(key, value);
      if (map.size > max) map.delete(map.keys().next().value); // evict LRU
    },
  };
}
\`\`\`

Line by line: \`get\` re-inserts a hit so it becomes the newest entry. \`set\` deletes an existing key first, so an overwrite also counts as a use. After inserting, if we are over capacity, \`map.keys().next().value\` is the oldest key, and deleting it is O(1). Every operation is constant time.

In a real service you rarely write this by hand: \`lru-cache\` on npm, or Redis with \`maxmemory-policy allkeys-lru\`, does it for you. The engineering work is choosing the **numbers**: how many entries fit in memory (size the hot set, not the whole table) and how stale an entry may get. The core items here are about that; building the LRU and TTL structures yourself is extra practice.

For TTL we never call \`Date.now()\` directly. The cache takes a **clock function** \`now\`, so tests can move time forward instantly and deterministically: \`let t = 0; const cache = createTtlCache(1000, () => t); t = 1000;\`. In this course an entry stored at time s with ttl T expires when \`now() - s >= T\`. Expired entries are usually removed **lazily**, when someone touches them, plus an optional \`prune()\` sweep.

### Common mistakes

- Using \`map.get\` in \`get\` without re-inserting. That gives FIFO eviction, not LRU.
- Evicting **before** inserting an overwrite of an existing key, which needlessly throws out a different entry.
- Reading the real clock inside the cache, which makes tests sleep or flake.
- Extending the TTL on every read when the contract says it is fixed from the write. Decide which one you want: "sliding" and "absolute" expiry are different policies.
`,
  finish('caches/lru-ttl', [
    quiz({
      slug: 'quiz-lru-evicts',
      prompt: 'An LRU cache has capacity 3. Operations: `set a`, `set b`, `set c`, `get a`, `set d`. Which key is evicted?',
      options: ['b', 'a', 'c', 'd'],
      answer: 0,
      hints: ['After `get a`, the recency order (oldest first) is b, c, a.'],
      explanation:
        'Insertion gives the order a, b, c. Reading a moves it to the newest position: b, c, a. Adding d exceeds capacity, so the least recently used key, b, is evicted. A FIFO cache would have evicted a instead.',
    }),
    quiz({
      slug: 'quiz-ttl-clock',
      prompt: 'Why do the caches in this course take a `now` function instead of calling `Date.now()`?',
      options: [
        'Tests can set the time instantly, so expiry checks are exact and need no sleeping',
        'Date.now() is unavailable inside Node worker threads, where caches usually run',
        'Calling an injected function is measurably faster than reading the system clock',
        'It lets the cache schedule its own expiry timers in the background between every two reads',
      ],
      answer: 0,
      hints: ["Think about how a test would check that an entry expires after exactly one hour."],
      explanation:
        'Injecting the clock turns time into ordinary input. A test does `t = 999` and then `t = 1000` to check the exact expiry boundary, in microseconds, the same way on every run. Code that reads the real clock forces tests to sleep, and sleeping tests are slow and flaky.',
    }),
    outputEx({
      slug: 'output-map-order',
      code: code`
        const m = new Map([['a', 1], ['b', 2], ['c', 3]]);
        const v = m.get('a');
        m.delete('a');
        m.set('a', v);
        console.log([...m.keys()].join(','));
        console.log(m.keys().next().value);
        m.set('b', 20);
        console.log([...m.keys()].join(','));
      `,
      hints: ['Deleting and re-setting moves a key to the end. Setting an existing key does not move it.'],
      explanation:
        'Delete plus set moves "a" to the end, so the order is b,c,a and the first (least recently used) key is b. Plain `set` on an existing key updates the value in place without moving it, so the order stays b,c,a. That is why an LRU deletes before setting.',
    }),
    outputEx({
      slug: 'output-ttl-trace',
      code: code`
        let t = 0;
        const now = () => t;
        const store = new Map();
        const set = (k, v, ttl) => store.set(k, { v, exp: now() + ttl });
        const get = (k) => {
          const e = store.get(k);
          if (!e) return 'miss';
          if (now() >= e.exp) { store.delete(k); return 'expired'; }
          return e.v;
        };
        set('token', 'abc', 100);
        t = 99;
        console.log(get('token'));
        t = 100;
        console.log(get('token'));
        console.log(get('token'));
      `,
      difficulty: 2,
      hints: ['The entry expires at 0 + 100, and the check uses >=.', 'Reading an expired entry deletes it.'],
      explanation:
        'At t = 99 the entry is still valid, so it prints abc. At t = 100, `now() >= exp` is true: the entry is reported expired and deleted. The next read finds nothing and prints miss. Moving one variable gave an exact boundary test with no waiting.',
    }),
    ...drills(
      [
        {
          slug: 'lru-basic',
          title: 'An LRU cache on Map',
          prompt: code`
            Export \`createLru(max)\` returning \`{ get(key), set(key, value), keys() }\`.
            \`get\` returns the value (or \`undefined\`) and marks the key most recently used. \`set\` inserts or overwrites, marks the key most recently used, and evicts the least recently used key if size exceeds \`max\`.
            \`keys()\` returns an array from least to most recently used.
          `,
          starter: starter('createLru(max)'),
          sol: 'export function createLru(max) {\n  const map = new Map();\n  return {\n    get(key) {\n      if (!map.has(key)) return undefined;\n      const value = map.get(key);\n      map.delete(key);\n      map.set(key, value);\n      return value;\n    },\n    set(key, value) {\n      if (map.has(key)) map.delete(key);\n      map.set(key, value);\n      if (map.size > max) map.delete(map.keys().next().value);\n    },\n    keys: () => [...map.keys()],\n  };\n}',
          tests: [
            { name: 'evicts least recently used', code: "assert.equal(typeof mod.createLru, 'function', 'export createLru'); const c = mod.createLru(3); c.set('a', 1); c.set('b', 2); c.set('c', 3); assert.equal(c.get('a'), 1); c.set('d', 4); assert.equal(c.get('b'), undefined, 'b was least recently used'); assert.deepStrictEqual(c.keys(), ['c', 'a', 'd']);" },
            { name: 'overwrite refreshes without evicting', code: "const c = mod.createLru(2); c.set('a', 1); c.set('b', 2); c.set('a', 10); assert.deepStrictEqual(c.keys(), ['b', 'a']); assert.equal(c.get('a'), 10); c.set('c', 3); assert.deepStrictEqual(c.keys(), ['a', 'c']);" },
            { name: 'misses do not change order', code: "const c = mod.createLru(2); c.set('x', 1); c.set('y', 2); assert.equal(c.get('zzz'), undefined); assert.deepStrictEqual(c.keys(), ['x', 'y']);" },
          ],
          hints: ['Delete and re-set a key to move it to the end of the Map.', 'After inserting, evict `map.keys().next().value` if you are over max.'],
          why: 'Map insertion order is the recency list, so each operation is O(1) with no linked list to maintain. Deleting before an overwrite means updating an existing key never evicts anyone else. That is a subtle bug in implementations that check capacity first.',
        },
        {
          slug: 'lru-evict-callback',
          title: 'LRU with an eviction callback',
          prompt: code`
            Export \`createEvictingLru(max, onEvict)\` returning \`{ get(key), set(key, value), delete(key), size() }\`, with the same LRU rules as before.
            Call \`onEvict(key, value)\` **only** when an entry is evicted for capacity, never for an explicit \`delete\` or an overwrite. \`delete\` returns whether the key existed.
          `,
          starter: starter('createEvictingLru(max, onEvict)'),
          sol: 'export function createEvictingLru(max, onEvict) {\n  const map = new Map();\n  return {\n    get(key) {\n      if (!map.has(key)) return undefined;\n      const v = map.get(key);\n      map.delete(key);\n      map.set(key, v);\n      return v;\n    },\n    set(key, value) {\n      if (map.has(key)) map.delete(key);\n      map.set(key, value);\n      if (map.size > max) {\n        const [k, v] = map.entries().next().value;\n        map.delete(k);\n        onEvict(k, v);\n      }\n    },\n    delete: (key) => map.delete(key),\n    size: () => map.size,\n  };\n}',
          tests: [
            { name: 'callback on capacity eviction', code: "assert.equal(typeof mod.createEvictingLru, 'function', 'export createEvictingLru'); const ev = []; const c = mod.createEvictingLru(2, (k, v) => ev.push([k, v])); c.set('a', 1); c.set('b', 2); c.get('a'); c.set('c', 3); assert.deepStrictEqual(ev, [['b', 2]]); assert.equal(c.size(), 2);" },
            { name: 'no callback for delete or overwrite', code: "const ev = []; const c = mod.createEvictingLru(2, (k) => ev.push(k)); c.set('a', 1); c.set('a', 2); assert.equal(c.delete('a'), true); assert.equal(c.delete('a'), false); assert.deepStrictEqual(ev, []); assert.equal(c.size(), 0);" },
          ],
          hints: ['`map.entries().next().value` gives `[oldestKey, oldestValue]`.'],
          why: 'Eviction hooks let a cache release resources (close a file handle, record a metric, write back a dirty entry). Firing the hook only for capacity evictions keeps its meaning precise. An explicit delete is the caller\'s own decision and needs no notification.',
        },
        {
          slug: 'ttl-cache',
          title: 'A TTL cache with an injected clock',
          prompt: code`
            Export \`createTtlCache(ttlMs, now)\` returning \`{ get(key), set(key, value), has(key) }\`. \`now()\` returns the current time in ms.
            An entry set at time s expires once \`now() - s >= ttlMs\`. \`get\` returns \`undefined\` for missing or expired keys, and \`has\` returns false for them. Expired entries are deleted when touched. Setting a key again restarts its TTL.
          `,
          starter: starter('createTtlCache(ttlMs, now)'),
          sol: 'export function createTtlCache(ttlMs, now) {\n  const map = new Map();\n  const live = (key) => {\n    const e = map.get(key);\n    if (!e) return null;\n    if (now() - e.at >= ttlMs) {\n      map.delete(key);\n      return null;\n    }\n    return e;\n  };\n  return {\n    get: (key) => live(key)?.value,\n    has: (key) => live(key) !== null,\n    set(key, value) {\n      map.set(key, { value, at: now() });\n    },\n  };\n}',
          tests: [
            { name: 'expires at exactly ttl', code: "assert.equal(typeof mod.createTtlCache, 'function', 'export createTtlCache'); let t = 1000; const c = mod.createTtlCache(500, () => t); c.set('k', 'v'); t = 1499; assert.equal(c.get('k'), 'v'); assert.equal(c.has('k'), true); t = 1500; assert.equal(c.get('k'), undefined); assert.equal(c.has('k'), false);" },
            { name: 're-set restarts the TTL', code: "let t = 0; const c = mod.createTtlCache(100, () => t); c.set('k', 1); t = 90; c.set('k', 2); t = 150; assert.equal(c.get('k'), 2); t = 190; assert.equal(c.get('k'), undefined);" },
            { name: 'reads do not extend the TTL', code: "let t = 0; const c = mod.createTtlCache(100, () => t); c.set('k', 1); t = 60; c.get('k'); t = 100; assert.equal(c.get('k'), undefined);" },
          ],
          hints: ['Store `{ value, at: now() }` for each key.', 'One helper that returns the live entry (or deletes it and returns null) serves both get and has.'],
          why: 'TTL is a timestamp plus a comparison. The interesting choices are the boundary (>= means an entry with a 500 ms TTL is gone at exactly 500 ms) and whether reads extend life (here they do not: absolute expiry). Because the clock is injected, the boundary test runs in microseconds.',
          skills: ['caching'],
        },
        {
          slug: 'ttl-per-entry',
          title: 'Per-entry TTL with a default',
          prompt: code`
            Export \`createExpiringCache(defaultTtlMs, now)\` returning \`{ get(key), set(key, value, ttlMs) }\`.
            \`ttlMs\` is optional and defaults to \`defaultTtlMs\`. An entry expires once \`now() - setAt >= ttl\`.
            A \`ttlMs\` of 0 or less means "do not cache": the call stores nothing and removes any existing entry for that key.
          `,
          starter: starter('createExpiringCache(defaultTtlMs, now)'),
          sol: 'export function createExpiringCache(defaultTtlMs, now) {\n  const map = new Map();\n  return {\n    get(key) {\n      const e = map.get(key);\n      if (!e) return undefined;\n      if (now() >= e.expiresAt) {\n        map.delete(key);\n        return undefined;\n      }\n      return e.value;\n    },\n    set(key, value, ttlMs = defaultTtlMs) {\n      if (ttlMs <= 0) {\n        map.delete(key);\n        return;\n      }\n      map.set(key, { value, expiresAt: now() + ttlMs });\n    },\n  };\n}',
          tests: [
            { name: 'default and custom ttl', code: "assert.equal(typeof mod.createExpiringCache, 'function', 'export createExpiringCache'); let t = 0; const c = mod.createExpiringCache(100, () => t); c.set('short', 's', 10); c.set('normal', 'n'); t = 10; assert.equal(c.get('short'), undefined); assert.equal(c.get('normal'), 'n'); t = 100; assert.equal(c.get('normal'), undefined);" },
            { name: 'non-positive ttl means do not cache', code: "let t = 0; const c = mod.createExpiringCache(100, () => t); c.set('k', 'old'); c.set('k', 'new', 0); assert.equal(c.get('k'), undefined, 'ttl 0 must remove the old entry too'); c.set('j', 'x', -5); assert.equal(c.get('j'), undefined);" },
            { name: 'a 1 ms ttl still caches', code: "let t = 0; const c = mod.createExpiringCache(100, () => t); c.set('k', 'v', 1); assert.equal(c.get('k'), 'v'); t = 1; assert.equal(c.get('k'), undefined);" },
          ],
          hints: ['Store an absolute `expiresAt = now() + ttl`.', 'Use a default parameter for ttlMs.'],
          why: 'Storing the absolute expiry time instead of the start time lets each entry carry its own TTL. A short-lived auth token and a day-long product list can share one cache. Treating ttl ≤ 0 as "delete" mirrors HTTP\'s max-age=0 and prevents a stale older value from surviving a "do not cache" write.',
          skills: ['caching'],
        },
        {
          slug: 'ttl-prune',
          title: 'Sweep expired entries',
          prompt: code`
            Lazy expiry never frees memory for keys that are never read again. Export \`createPrunableTtl(ttlMs, now)\` returning
            \`{ set(key, value), get(key), prune(), size() }\`. \`prune()\` deletes every expired entry (\`now() - setAt >= ttlMs\`) and returns how many it removed.
            \`size()\` returns the raw number of stored entries, including expired ones not yet pruned.
          `,
          starter: starter('createPrunableTtl(ttlMs, now)'),
          sol: 'export function createPrunableTtl(ttlMs, now) {\n  const map = new Map();\n  const expired = (e) => now() - e.at >= ttlMs;\n  return {\n    set(key, value) {\n      map.set(key, { value, at: now() });\n    },\n    get(key) {\n      const e = map.get(key);\n      if (!e) return undefined;\n      if (expired(e)) {\n        map.delete(key);\n        return undefined;\n      }\n      return e.value;\n    },\n    prune() {\n      let removed = 0;\n      for (const [k, e] of map) {\n        if (expired(e)) {\n          map.delete(k);\n          removed++;\n        }\n      }\n      return removed;\n    },\n    size: () => map.size,\n  };\n}',
          tests: [
            { name: 'prune removes only expired', code: "assert.equal(typeof mod.createPrunableTtl, 'function', 'export createPrunableTtl'); let t = 0; const c = mod.createPrunableTtl(100, () => t); c.set('a', 1); t = 50; c.set('b', 2); t = 120; assert.equal(c.size(), 2); assert.equal(c.prune(), 1); assert.equal(c.size(), 1); assert.equal(c.get('b'), 2);" },
            { name: 'prune with nothing expired', code: 'let t = 0; const c = mod.createPrunableTtl(100, () => t); c.set("a", 1); assert.equal(c.prune(), 0); t = 1000; assert.equal(c.prune(), 1); assert.equal(c.size(), 0);' },
            { name: 'an entry exactly ttl old is pruned', code: 'let t = 0; const c = mod.createPrunableTtl(100, () => t); c.set("a", 1); t = 99; assert.equal(c.prune(), 0); t = 100; assert.equal(c.prune(), 1);' },
          ],
          hints: ['Deleting the current key while iterating a Map with for...of is safe.'],
          why: 'Lazy expiry is cheap but leaks memory for write-once keys such as one-off request ids. A periodic prune bounds memory without a timer per entry. Real caches run it on an interval or every N writes, and with an injected clock the sweep is testable in isolation.',
          skills: ['caching'],
        },
        {
          slug: 'sized-cache',
          title: 'Evict by total size, not count',
          prompt: code`
            Export \`createSizedCache(maxBytes, sizeOf)\` returning \`{ get(key), set(key, value), totalSize() }\`, where \`sizeOf(value)\` returns a byte count.
            It uses LRU order (get and set both mark a key most recently used). After a set, evict least recently used entries until \`totalSize() <= maxBytes\`.
            A value whose size alone exceeds \`maxBytes\` is rejected: \`set\` returns \`false\` and leaves the cache unchanged. Otherwise \`set\` returns \`true\`.
          `,
          starter: starter('createSizedCache(maxBytes, sizeOf)'),
          sol: 'export function createSizedCache(maxBytes, sizeOf) {\n  const map = new Map();\n  let total = 0;\n  return {\n    get(key) {\n      if (!map.has(key)) return undefined;\n      const e = map.get(key);\n      map.delete(key);\n      map.set(key, e);\n      return e.value;\n    },\n    set(key, value) {\n      const size = sizeOf(value);\n      if (size > maxBytes) return false;\n      if (map.has(key)) {\n        total -= map.get(key).size;\n        map.delete(key);\n      }\n      map.set(key, { value, size });\n      total += size;\n      while (total > maxBytes) {\n        const [k, e] = map.entries().next().value;\n        map.delete(k);\n        total -= e.size;\n      }\n      return true;\n    },\n    totalSize: () => total,\n  };\n}',
          tests: [
            { name: 'evicts until under budget', code: "assert.equal(typeof mod.createSizedCache, 'function', 'export createSizedCache'); const c = mod.createSizedCache(10, (s) => s.length); c.set('a', 'xxxx'); c.set('b', 'yyyy'); c.get('a'); assert.equal(c.set('c', 'zzzzz'), true); assert.equal(c.get('b'), undefined, 'b was LRU'); assert.equal(c.get('a'), 'xxxx'); assert.equal(c.totalSize(), 9);" },
            { name: 'one big value can evict several', code: "const c = mod.createSizedCache(10, (s) => s.length); c.set('a', 'aaa'); c.set('b', 'bbb'); c.set('c', 'ccc'); c.set('d', 'dddddddd'); assert.equal(c.totalSize(), 8); assert.equal(c.get('a'), undefined); assert.equal(c.get('c'), undefined);" },
            { name: 'oversized values are rejected', code: "const c = mod.createSizedCache(5, (s) => s.length); c.set('a', 'aa'); assert.equal(c.set('big', 'xxxxxx'), false); assert.equal(c.get('a'), 'aa'); assert.equal(c.get('big'), undefined); assert.equal(c.totalSize(), 2);" },
            { name: 'overwrite adjusts the total', code: "const c = mod.createSizedCache(10, (s) => s.length); c.set('a', 'aaaaaa'); c.set('a', 'a'); assert.equal(c.totalSize(), 1);" },
            { name: 'exactly the budget fits', code: "const c = mod.createSizedCache(6, (s) => s.length); assert.equal(c.set('a', 'aaa'), true); assert.equal(c.set('b', 'bbb'), true); assert.equal(c.totalSize(), 6); assert.equal(c.get('a'), 'aaa'); assert.equal(c.set('big', 'xxxxxx'), true, 'a value of exactly maxBytes is allowed'); assert.equal(c.totalSize(), 6);" },
          ],
          hints: ['Store each entry\'s size alongside its value, and keep a running total.', 'On overwrite, subtract the old size before adding the new one.', 'Loop: while over budget, delete the first Map entry.'],
          why: 'Counting entries is a poor proxy for memory when values range from 10 bytes to 10 MB. A byte budget with a running total keeps eviction O(1) per removed entry. Rejecting oversized values up front stops one huge item from flushing the whole cache and then being evicted itself.',
        },
        {
          slug: 'simulate-lru',
          title: 'Simulate an LRU hit rate',
          prompt: 'Export `simulateLru(capacity, accesses)`. `accesses` is an array of keys read in order. On a miss the key is loaded into an LRU cache of the given capacity. On a hit it becomes most recently used. Return `{ hits, misses }`.',
          starter: starter('simulateLru(capacity, accesses)'),
          sol: 'export function simulateLru(capacity, accesses) {\n  const map = new Map();\n  let hits = 0;\n  let misses = 0;\n  for (const k of accesses) {\n    if (map.has(k)) {\n      hits++;\n      map.delete(k);\n    } else {\n      misses++;\n    }\n    map.set(k, true);\n    if (map.size > capacity) map.delete(map.keys().next().value);\n  }\n  return { hits, misses };\n}',
          tests: [
            { name: 'hot key survives', code: "assert.equal(typeof mod.simulateLru, 'function', 'export simulateLru'); assert.deepStrictEqual(mod.simulateLru(2, ['a', 'b', 'a', 'c', 'a', 'b']), { hits: 2, misses: 4 });" },
            { name: 'scan larger than capacity never hits', code: "assert.deepStrictEqual(mod.simulateLru(2, ['a', 'b', 'c', 'a', 'b', 'c']), { hits: 0, misses: 6 });" },
            { name: 'enough capacity', code: "assert.deepStrictEqual(mod.simulateLru(3, ['a', 'b', 'c', 'a', 'b', 'c']), { hits: 3, misses: 3 });" },
          ],
          hints: ['Use the same delete-then-set trick, counting hits and misses.'],
          why: 'Simulating a trace is how you size a cache before building it. The second test shows LRU\'s known weakness: a cyclic scan just one key larger than capacity gets a 0% hit rate, because each key is evicted just before it is needed again. One more slot (the third test) turns that into 50%.',
        },
        {
          slug: 'simulate-ttl',
          title: 'Simulate TTL misses from an access log',
          prompt: code`
            Export \`simulateTtl(ttlMs, events)\`. \`events\` is an array of \`{ t, key }\` sorted by \`t\`. A miss loads the key at time \`t\`, and the loaded entry is fresh while \`t - loadedAt < ttlMs\`.
            A hit does **not** extend the entry. Return \`{ hits, misses, loads: { [key]: count } }\`.
          `,
          starter: starter('simulateTtl(ttlMs, events)'),
          sol: 'export function simulateTtl(ttlMs, events) {\n  const loadedAt = new Map();\n  const loads = {};\n  let hits = 0;\n  let misses = 0;\n  for (const { t, key } of events) {\n    const at = loadedAt.get(key);\n    if (at !== undefined && t - at < ttlMs) {\n      hits++;\n    } else {\n      misses++;\n      loadedAt.set(key, t);\n      loads[key] = (loads[key] ?? 0) + 1;\n    }\n  }\n  return { hits, misses, loads };\n}',
          tests: [
            { name: 'reloads after expiry', code: "assert.equal(typeof mod.simulateTtl, 'function', 'export simulateTtl'); const r = mod.simulateTtl(100, [{ t: 0, key: 'a' }, { t: 50, key: 'a' }, { t: 99, key: 'a' }, { t: 100, key: 'a' }, { t: 120, key: 'b' }, { t: 150, key: 'a' }]); assert.deepStrictEqual(r, { hits: 3, misses: 3, loads: { a: 2, b: 1 } });" },
            { name: 'hits do not extend life', code: "const r = mod.simulateTtl(10, [{ t: 0, key: 'k' }, { t: 9, key: 'k' }, { t: 18, key: 'k' }]); assert.deepStrictEqual(r, { hits: 1, misses: 2, loads: { k: 2 } });" },
            { name: 'empty log', code: 'assert.deepStrictEqual(mod.simulateTtl(10, []), { hits: 0, misses: 0, loads: {} });' },
            { name: 'an entry exactly ttl old is a miss', code: "assert.deepStrictEqual(mod.simulateTtl(10, [{ t: 0, key: 'k' }, { t: 10, key: 'k' }]), { hits: 0, misses: 2, loads: { k: 2 } });" },
          ],
          hints: ['Track each key\'s load time in a Map.', 'Only a miss updates the load time.'],
          why: 'Replaying an access log against a TTL policy answers "how many origin loads will this TTL cost?" before you change production config. Only misses update the load time, which is the absolute-expiry rule the TTL-LRU challenge also uses. The challenge combines it with capacity eviction.',
          skills: ['caching', 'data-transformation'],
          reviewOf: `${C}/lru-ttl/ttl-lru`,
        },
      ],
      ['caching', 'lru-cache']
    ),
    codeEx({
      slug: 'ttl-lru',
      title: 'Challenge: an LRU cache with TTL',
      prompt: code`
        Export \`createTtlLru({ max, ttlMs, now })\` returning \`{ get(key), set(key, value), size() }\`.

        - An entry set at time s expires once \`now() - s >= ttlMs\`. Reads never extend it, and \`set\` restarts it.
        - \`get\` returns \`undefined\` for missing or expired keys, and deletes expired ones. A live hit becomes most recently used.
        - \`set\` inserts or overwrites (the key becomes most recently used). If size then exceeds \`max\`, **first** delete every expired entry, and only if still over \`max\`, evict least recently used entries.
        - \`size()\` deletes expired entries, then returns the count.
      `,
      difficulty: 3,
      starter: starter('createTtlLru({ max, ttlMs, now })'),
      solution: code`
        export function createTtlLru({ max, ttlMs, now }) {
          const map = new Map(); // key -> { value, at }, ordered least to most recently used
          const expired = (e) => now() - e.at >= ttlMs;
          const purge = () => {
            for (const [k, e] of map) if (expired(e)) map.delete(k);
          };
          return {
            get(key) {
              const e = map.get(key);
              if (!e) return undefined;
              map.delete(key);
              if (expired(e)) return undefined;
              map.set(key, e);
              return e.value;
            },
            set(key, value) {
              map.delete(key);
              map.set(key, { value, at: now() });
              if (map.size > max) {
                purge();
                while (map.size > max) map.delete(map.keys().next().value);
              }
            },
            size() {
              purge();
              return map.size;
            },
          };
        }
      `,
      tests: [
        { name: 'LRU eviction when nothing is expired', code: "assert.equal(typeof mod.createTtlLru, 'function', 'export createTtlLru'); let t = 0; const c = mod.createTtlLru({ max: 2, ttlMs: 1000, now: () => t }); c.set('a', 1); c.set('b', 2); c.get('a'); c.set('c', 3); assert.equal(c.get('b'), undefined); assert.equal(c.get('a'), 1); assert.equal(c.get('c'), 3);" },
        { name: 'expired entries are purged before evicting live ones', code: "let t = 0; const c = mod.createTtlLru({ max: 2, ttlMs: 100, now: () => t }); c.set('old', 1); t = 50; c.set('live', 2); c.get('old'); t = 120; c.set('new', 3); assert.equal(c.get('live'), 2, 'live entry must survive: the expired one goes first'); assert.equal(c.get('new'), 3); assert.equal(c.size(), 2);" },
        { name: 'expiry boundary and no read extension', code: "let t = 0; const c = mod.createTtlLru({ max: 5, ttlMs: 100, now: () => t }); c.set('k', 'v'); t = 99; assert.equal(c.get('k'), 'v'); t = 100; assert.equal(c.get('k'), undefined);" },
        { name: 'set restarts the TTL', code: "let t = 0; const c = mod.createTtlLru({ max: 5, ttlMs: 100, now: () => t }); c.set('k', 1); t = 80; c.set('k', 2); t = 170; assert.equal(c.get('k'), 2);" },
        { name: 'size ignores expired entries', code: "let t = 0; const c = mod.createTtlLru({ max: 5, ttlMs: 10, now: () => t }); c.set('a', 1); c.set('b', 2); t = 5; c.set('c', 3); t = 12; assert.equal(c.size(), 1);" },
      ],
      hints: [
        'Store `{ value, at }` and keep the Map in recency order with delete-then-set.',
        'In get, delete the entry first. Re-insert it only if it has not expired.',
        'When over capacity: purge every expired entry, then evict from the front while still over max.',
      ],
      explanation:
        'Real caches combine both policies: TTL bounds staleness and LRU bounds memory. The order of eviction matters. An expired entry is worthless, so it should always go before a live but least recently used one, which is what the purge-first rule guarantees (the second test). Purging only when over capacity keeps sets O(1) in the common case while still reclaiming dead entries when space is needed. Deleting before re-inserting in get handles both the recency bump and lazy expiry in one place.',
      skills: ['lru-cache', 'caching'],
    }),
  ])
);

// ---------- Lesson: cache-patterns ----------

const cachePatterns = lesson(
  'cache-patterns',
  'Cache-Aside, Write-Through and Stale-While-Revalidate',
  `
## Where the cache sits, and who keeps it honest

A cache in front of a database or API needs a protocol for reads, writes and staleness.

- **Cache-aside** (lazy loading): the application checks the cache, and on a miss loads from the source and fills the cache. It is simple and only caches what is actually read.
- **Read-through**: the same flow hidden behind a cache API, \`cache.get(key)\`, which loads on a miss itself.
- **Write-through**: every write goes to the database **and then** to the cache, so reads after writes are warm and correct.
- **Invalidate-on-write**: write to the database, then **delete** the affected cache keys and let the next read reload them. It is safer when one write affects many cached views (the product **and** the product list).

\`\`\`js
function getProduct(id, cache, db) {
  const key = 'product:' + id;
  if (cache.has(key)) return cache.get(key);   // hit
  const row = db.get(id);                      // miss: go to the source
  if (row !== undefined) cache.set(key, row);  // fill, but do not cache "not found"
  return row ?? null;
}

function updateProduct(id, patch, cache, db) {
  const next = { ...db.get(id), ...patch };
  db.set(id, next);                 // 1. the source of truth first
  cache.delete('product:' + id);    // 2. then invalidate every view of it
  cache.delete('products:all');
  return next;
}
\`\`\`

Line by line: the read path tries the cache, falls back to the database, and only caches rows that exist. The write path updates the database **first** and deletes cache keys **after**. If you delete first, a concurrent reader can miss, reload the old row and put it back before your write lands.

**Stale-while-revalidate (SWR)** adds a grace window. With \`maxAge\` 60 s and \`swr\` 30 s, an entry aged 0–59 s is **fresh** (serve it), 60–89 s is **stale** (serve it immediately **and** refresh in the background), and 90 s or more is **expired** (wait for a fresh load). Users get instant responses, and the data catches up one request later.

### Common mistakes

- Deleting the cache key **before** writing the database (the race above).
- Forgetting derived keys: updating \`product:7\` but leaving \`products:all\` stale.
- Caching "not found" forever, so a row created later never appears. Negative caching needs a short TTL.
- Starting a new background refresh on every stale read instead of one per key.
`,
  finish('caches/cache-patterns', [
    quiz({
      slug: 'quiz-invalidate-order',
      prompt: 'With cache-aside, what is the safer order for handling an update?',
      options: [
        'Write the database, then delete the cache key',
        'Delete the cache key, then write the database',
        'Write the new value to the cache, then to the database',
        'Write only to the cache and let a TTL sync the database',
      ],
      answer: 0,
      hints: ['What can a concurrent reader do in the gap between your two steps?'],
      explanation:
        'If you delete first, a reader can miss in the gap, reload the OLD row from the database, and cache it again just before your write lands. That stale entry then lives until its TTL. Writing first and then deleting leaves a much smaller window, and a TTL bounds what remains.',
    }),
    quiz({
      slug: 'quiz-swr-state',
      prompt: 'A cache uses maxAge = 60 s and stale-while-revalidate = 30 s. A request arrives for an entry stored 75 seconds ago. What should happen?',
      options: [
        'Serve the cached value now and refresh it in the background',
        'Serve the cached value with no refresh, because 75 s is under maxAge + swr',
        'Wait for a fresh load before responding, because the entry is past maxAge',
        'Delete the entry and answer 404, since a stale entry may no longer exist',
      ],
      answer: 0,
      hints: ["Compare 75 with maxAge (60) and with maxAge + swr (90)."],
      explanation:
        'At 75 s the entry is past maxAge (60) but within maxAge + swr (90), so it is stale but usable. Serve it now for speed and trigger one background revalidation so the next request is fresh. At 90 s or later the client would have to wait for the origin.',
    }),
    outputEx({
      slug: 'output-cache-aside-trace',
      code: code`
        const db = new Map([[1, 'Ada'], [2, 'Bo']]);
        const cache = new Map();
        const log = [];
        function getName(id) {
          if (cache.has(id)) { log.push('hit:' + id); return cache.get(id); }
          log.push('miss:' + id);
          const v = db.get(id);
          if (v !== undefined) cache.set(id, v);
          return v ?? null;
        }
        getName(1); getName(1); getName(3); getName(3);
        db.set(1, 'Ada L.');
        console.log(getName(1));
        cache.delete(1);
        console.log(getName(1));
        console.log(log.join(' '));
      `,
      difficulty: 2,
      hints: ['Not-found results are not cached, so id 3 misses twice.', 'Updating the db without invalidating leaves the cache stale.'],
      explanation:
        'The first read of 1 misses and fills the cache, and the second hits. Id 3 is not found and not cached, so it misses both times. After the database update the cache still serves "Ada", which is stale. Deleting the key forces a reload of "Ada L.". The log shows the whole sequence.',
    }),
    outputEx({
      slug: 'output-freshness-states',
      code: code`
        const maxAge = 60;
        const swr = 30;
        const state = (age) => (age < maxAge ? 'fresh' : age < maxAge + swr ? 'stale' : 'expired');
        console.log([0, 59, 60, 89, 90, 200].map((a) => a + ':' + state(a)).join(' '));
      `,
      hints: ['Both boundaries use a strict less-than.'],
      explanation:
        'Ages below 60 are fresh. 60 up to 89 are stale (serve and revalidate). 90 and above are expired. The exact boundaries are a contract choice, and this course uses strict less-than for fresh and for the stale window.',
    }),
    ...drills(
      [
        {
          slug: 'cache-aside-get',
          title: 'Cache-aside read',
          prompt: 'Export `cacheAsideGet(key, cache, db)`, where `cache` and `db` are Maps. On a cache hit, return the cached value without touching `db`. On a miss, read `db`. If the key exists there, store it in the cache and return it. If not, return `null` and cache nothing.',
          starter: starter('cacheAsideGet(key, cache, db)'),
          sol: 'export function cacheAsideGet(key, cache, db) {\n  if (cache.has(key)) return cache.get(key);\n  if (!db.has(key)) return null;\n  const value = db.get(key);\n  cache.set(key, value);\n  return value;\n}',
          tests: [
            { name: 'miss fills the cache', code: "assert.equal(typeof mod.cacheAsideGet, 'function', 'export cacheAsideGet'); const cache = new Map(); const db = new Map([['u1', 'Ada']]); assert.equal(mod.cacheAsideGet('u1', cache, db), 'Ada'); assert.equal(cache.get('u1'), 'Ada');" },
            { name: 'hit skips the db', code: "let dbReads = 0; const db = { has() { dbReads++; return true; }, get() { dbReads++; return 'db'; } }; const cache = new Map([['k', 'cached']]); assert.equal(mod.cacheAsideGet('k', cache, db), 'cached'); assert.equal(dbReads, 0);" },
            { name: 'not found is not cached', code: "const cache = new Map(); assert.equal(mod.cacheAsideGet('nope', cache, new Map()), null); assert.equal(cache.has('nope'), false);" },
            { name: 'falsy values are cached', code: "const cache = new Map(); const db = new Map([['zero', 0]]); assert.equal(mod.cacheAsideGet('zero', cache, db), 0); assert.equal(cache.has('zero'), true);" },
          ],
          hints: ['Use `has` for both lookups so that a stored 0 or empty string still counts.'],
          why: 'Cache-aside keeps the cache dumb: it only holds what readers asked for. Not caching misses avoids the "row created later never appears" bug. Using `has` rather than truthiness keeps legitimate falsy values cacheable.',
          skills: ['caching'],
        },
        {
          slug: 'read-through-async',
          title: 'Async read-through',
          prompt: 'Export `async function readThrough(key, cache, load)`. `cache` is a Map of values and `load(key)` returns a promise. On a hit, return the cached value without calling `load`. On a miss, await `load(key)`. If the result is not `undefined`, store it. Return the result either way.',
          starter: 'export async function readThrough(key, cache, load) {\n  // your code here\n}\n',
          sol: 'export async function readThrough(key, cache, load) {\n  if (cache.has(key)) return cache.get(key);\n  const value = await load(key);\n  if (value !== undefined) cache.set(key, value);\n  return value;\n}',
          tests: [
            { name: 'loads once, then hits', code: "assert.equal(typeof mod.readThrough, 'function', 'export readThrough'); let calls = 0; const cache = new Map(); const load = async (k) => { calls++; return k.toUpperCase(); }; assert.equal(await mod.readThrough('a', cache, load), 'A'); assert.equal(await mod.readThrough('a', cache, load), 'A'); assert.equal(calls, 1);" },
            { name: 'undefined is not stored', code: "const cache = new Map(); assert.equal(await mod.readThrough('x', cache, async () => undefined), undefined); assert.equal(cache.has('x'), false);" },
            { name: 'load errors propagate and cache nothing', code: "const cache = new Map(); await assert.rejects(mod.readThrough('x', cache, async () => { throw new Error('down'); }), /down/); assert.equal(cache.size, 0);" },
          ],
          hints: ['Check the cache, await the loader, store, return.'],
          why: 'This is cache-aside packaged as a function, so callers never forget to fill the cache. An error never reaches `cache.set`, so failures are not cached for free. For concurrent callers you would cache the promise instead, as in the memoization module.',
          skills: ['caching', 'async-control-flow'],
        },
        {
          slug: 'write-through',
          title: 'Write-through store',
          prompt: code`
            Export \`createWriteThroughStore(db, cache)\` returning \`{ get(key), put(key, value) }\`. Both arguments are Map-like (\`get\`, \`set\`, \`has\`).
            \`put\` writes the database **first**, then the cache. If \`db.set\` throws, the error propagates and the cache must not be updated.
            \`get\` reads the cache, falls back to the database (filling the cache on a hit there), and returns \`undefined\` if the key is in neither.
          `,
          starter: starter('createWriteThroughStore(db, cache)'),
          sol: 'export function createWriteThroughStore(db, cache) {\n  return {\n    get(key) {\n      if (cache.has(key)) return cache.get(key);\n      if (!db.has(key)) return undefined;\n      const v = db.get(key);\n      cache.set(key, v);\n      return v;\n    },\n    put(key, value) {\n      db.set(key, value);\n      cache.set(key, value);\n    },\n  };\n}',
          tests: [
            { name: 'put writes both', code: "assert.equal(typeof mod.createWriteThroughStore, 'function', 'export createWriteThroughStore'); const db = new Map(); const cache = new Map(); const s = mod.createWriteThroughStore(db, cache); s.put('k', 1); assert.equal(db.get('k'), 1); assert.equal(cache.get('k'), 1); assert.equal(s.get('k'), 1);" },
            { name: 'failed db write leaves the cache alone', code: "const db = new Map(); db.set = () => { throw new Error('disk full'); }; const cache = new Map(); const s = mod.createWriteThroughStore(db, cache); assert.throws(() => s.put('k', 1), /disk full/); assert.equal(cache.has('k'), false);" },
            { name: 'a cached value is served without asking the db', code: "let dbCalls = 0; const db = { has() { dbCalls++; return false; }, get() { dbCalls++; }, set() { dbCalls++; } }; const cache = new Map([['k', 'warm']]); const s = mod.createWriteThroughStore(db, cache); assert.equal(s.get('k'), 'warm'); assert.equal(dbCalls, 0);" },
            { name: 'get falls back to the db', code: "const db = new Map([['old', 'x']]); const cache = new Map(); const s = mod.createWriteThroughStore(db, cache); assert.equal(s.get('old'), 'x'); assert.equal(cache.get('old'), 'x'); assert.equal(s.get('none'), undefined);" },
          ],
          hints: ['Order matters in put: db.set, then cache.set.'],
          why: 'Write-through keeps the cache warm and consistent for the writer\'s own keys. Writing the database first means a failed write can never leave the cache claiming data that does not exist. If the order were reversed, readers would see a value the database rejected.',
          skills: ['caching'],
        },
        {
          slug: 'invalidate-on-write',
          title: 'Invalidate every affected key',
          prompt: code`
            Export \`updateProduct(id, patch, db, cache)\`. \`db\` is a Map from id to product object, and \`cache\` is a Map of cached views.
            If the product does not exist, throw \`Error('not found')\` and change nothing. Otherwise store a **new** merged object \`{ ...old, ...patch }\` in \`db\`,
            then delete the cache keys \`'product:' + id\` and \`'products:all'\`, and return the merged object.
          `,
          starter: starter('updateProduct(id, patch, db, cache)'),
          sol: "export function updateProduct(id, patch, db, cache) {\n  if (!db.has(id)) throw new Error('not found');\n  const next = { ...db.get(id), ...patch };\n  db.set(id, next);\n  cache.delete('product:' + id);\n  cache.delete('products:all');\n  return next;\n}",
          tests: [
            { name: 'writes and invalidates', code: "assert.equal(typeof mod.updateProduct, 'function', 'export updateProduct'); const db = new Map([[7, { id: 7, price: 10, name: 'Mug' }]]); const cache = new Map([['product:7', 'stale'], ['products:all', 'stale list'], ['product:8', 'other']]); const out = mod.updateProduct(7, { price: 12 }, db, cache); assert.deepStrictEqual(out, { id: 7, price: 12, name: 'Mug' }); assert.deepStrictEqual(db.get(7), out); assert.deepStrictEqual([...cache.keys()], ['product:8']);" },
            { name: 'does not mutate the old object', code: 'const old = { id: 1, price: 1 }; const db = new Map([[1, old]]); mod.updateProduct(1, { price: 2 }, db, new Map()); assert.equal(old.price, 1);' },
            { name: 'missing product changes nothing', code: "const db = new Map(); const cache = new Map([['products:all', 'list']]); assert.throws(() => mod.updateProduct(9, {}, db, cache), /not found/); assert.equal(cache.has('products:all'), true);" },
          ],
          hints: ['Check existence before touching anything.', 'Write the db before deleting cache keys.'],
          why: 'One write can stale several cached views: the item itself, the list containing it, maybe a count. Invalidating (deleting) instead of rewriting them is simpler and safer, because the next reader rebuilds each view from the source of truth. Bailing out before any change on a missing id keeps a failed update from flushing the cache for nothing.',
          skills: ['caching', 'immutability'],
        },
        {
          slug: 'invalidate-prefix',
          title: 'Invalidate by key prefix',
          prompt: 'Export `invalidatePrefix(cache, prefix)`. Delete every key in the Map `cache` that is a string starting with `prefix`, and return how many were deleted. Example: `invalidatePrefix(cache, \'user:42:\')` clears all of user 42\'s cached views.',
          starter: starter('invalidatePrefix(cache, prefix)'),
          sol: "export function invalidatePrefix(cache, prefix) {\n  let removed = 0;\n  for (const key of cache.keys()) {\n    if (typeof key === 'string' && key.startsWith(prefix)) {\n      cache.delete(key);\n      removed++;\n    }\n  }\n  return removed;\n}",
          tests: [
            { name: 'deletes matching keys only', code: "assert.equal(typeof mod.invalidatePrefix, 'function', 'export invalidatePrefix'); const c = new Map([['user:42:profile', 1], ['user:42:orders', 2], ['user:420:profile', 3], ['team:1', 4]]); assert.equal(mod.invalidatePrefix(c, 'user:42:'), 2); assert.deepStrictEqual([...c.keys()], ['user:420:profile', 'team:1']);" },
            { name: 'non-string keys are ignored', code: "const c = new Map([[42, 'n'], ['42x', 's']]); assert.equal(mod.invalidatePrefix(c, '42'), 1); assert.equal(c.has(42), true);" },
          ],
          hints: ['Iterate the keys and test with startsWith. Deleting during Map iteration is safe.'],
          why: 'Hierarchical keys (`user:42:profile`) make group invalidation possible. The trailing separator in the prefix matters: without it, "user:42" would also wipe user 420. Prefix scans are O(n) over the cache, which is why larger systems switch to explicit tags (next).',
          skills: ['caching'],
        },
        {
          slug: 'tagged-cache',
          title: 'Tag-based invalidation',
          prompt: code`
            Export \`createTaggedCache()\` returning \`{ set(key, value, tags = []), get(key), invalidateTag(tag) }\`.
            \`invalidateTag\` deletes every key currently tagged with \`tag\` and returns how many it deleted.
            Setting an existing key **replaces** its tags: an old tag must no longer invalidate it.
          `,
          starter: 'export function createTaggedCache() {\n  // your code here\n}\n',
          sol: 'export function createTaggedCache() {\n  const values = new Map();\n  const keyTags = new Map();\n  const tagKeys = new Map();\n  const untag = (key) => {\n    for (const t of keyTags.get(key) ?? []) tagKeys.get(t)?.delete(key);\n    keyTags.delete(key);\n  };\n  return {\n    set(key, value, tags = []) {\n      untag(key);\n      values.set(key, value);\n      keyTags.set(key, new Set(tags));\n      for (const t of tags) {\n        if (!tagKeys.has(t)) tagKeys.set(t, new Set());\n        tagKeys.get(t).add(key);\n      }\n    },\n    get: (key) => values.get(key),\n    invalidateTag(tag) {\n      const keys = [...(tagKeys.get(tag) ?? [])];\n      for (const k of keys) {\n        untag(k);\n        values.delete(k);\n      }\n      tagKeys.delete(tag);\n      return keys.length;\n    },\n  };\n}',
          tests: [
            { name: 'invalidates tagged keys', code: "assert.equal(typeof mod.createTaggedCache, 'function', 'export createTaggedCache'); const c = mod.createTaggedCache(); c.set('p1', 'Mug', ['products', 'cat:kitchen']); c.set('p2', 'Pen', ['products']); c.set('u1', 'Ada', ['users']); assert.equal(c.invalidateTag('products'), 2); assert.equal(c.get('p1'), undefined); assert.equal(c.get('u1'), 'Ada');" },
            { name: 'retagging replaces old tags', code: "const c = mod.createTaggedCache(); c.set('k', 1, ['a']); c.set('k', 2, ['b']); assert.equal(c.invalidateTag('a'), 0); assert.equal(c.get('k'), 2); assert.equal(c.invalidateTag('b'), 1);" },
            { name: 'a key leaves all its tags when invalidated', code: "const c = mod.createTaggedCache(); c.set('k', 1, ['a', 'b']); c.invalidateTag('a'); c.set('k', 2, []); assert.equal(c.invalidateTag('b'), 0); assert.equal(c.get('k'), 2);" },
          ],
          hints: ['Keep two indexes: tag → Set of keys, and key → Set of tags.', 'Before re-setting a key, remove it from all of its old tags.'],
          why: 'Tags turn "what does this write affect?" into an O(affected) lookup instead of a scan of the cache. The two-way index is the subtle part. Without key → tags, re-tagging leaves ghost memberships, so invalidating an old tag wipes data it no longer describes. Frameworks such as Next.js expose this pattern as revalidateTag.',
          skills: ['caching', 'data-transformation'],
        },
        {
          slug: 'freshness-state',
          title: 'Classify cache freshness',
          prompt: code`
            Export \`freshness(entry, now, { maxAgeMs, swrMs })\`. \`entry\` is \`null\` or \`{ value, storedAt }\`, and \`now\` is a number (ms). With \`age = now - storedAt\`, return:
            \`'miss'\` if there is no entry, \`'fresh'\` if \`age < maxAgeMs\`, \`'stale'\` if \`age < maxAgeMs + swrMs\`, and otherwise \`'expired'\`.
          `,
          starter: starter('freshness(entry, now, { maxAgeMs, swrMs })'),
          sol: "export function freshness(entry, now, { maxAgeMs, swrMs }) {\n  if (!entry) return 'miss';\n  const age = now - entry.storedAt;\n  if (age < maxAgeMs) return 'fresh';\n  if (age < maxAgeMs + swrMs) return 'stale';\n  return 'expired';\n}",
          tests: [
            { name: 'boundaries', code: "assert.equal(typeof mod.freshness, 'function', 'export freshness'); const p = { maxAgeMs: 60, swrMs: 30 }; const e = { value: 1, storedAt: 1000 }; assert.deepStrictEqual([1000, 1059, 1060, 1089, 1090].map((n) => mod.freshness(e, n, p)), ['fresh', 'fresh', 'stale', 'stale', 'expired']);" },
            { name: 'miss', code: 'assert.equal(mod.freshness(null, 5, { maxAgeMs: 1, swrMs: 1 }), "miss");' },
            { name: 'zero swr window', code: 'assert.equal(mod.freshness({ storedAt: 0 }, 10, { maxAgeMs: 10, swrMs: 0 }), "expired");' },
          ],
          hints: ['Compute age once, then compare against the two thresholds in order.'],
          why: 'Separating "what state is this entry in?" from "what do we do about it?" keeps SWR logic testable. The thresholds become plain numbers to probe at their boundaries. With swrMs = 0, SWR collapses into ordinary TTL.',
          skills: ['caching'],
        },
        {
          slug: 'plan-read',
          title: 'Decide how to serve a read',
          prompt: code`
            Export \`planRead(entry, now, policy, revalidating)\`, where \`policy\` is \`{ maxAgeMs, swrMs }\` and \`revalidating\` is a boolean that is true if a background refresh for this key is already running.
            Use the freshness rules (age < maxAge is fresh, age < maxAge + swr is stale, otherwise expired; no entry is a miss) and return:
            \`'serve'\` when fresh, \`'serve-and-revalidate'\` when stale and nothing is running, \`'serve-stale'\` when stale and a refresh is already running, and \`'fetch'\` for a miss or an expired entry.
          `,
          starter: starter('planRead(entry, now, policy, revalidating)'),
          sol: "export function planRead(entry, now, { maxAgeMs, swrMs }, revalidating) {\n  if (!entry) return 'fetch';\n  const age = now - entry.storedAt;\n  if (age < maxAgeMs) return 'serve';\n  if (age < maxAgeMs + swrMs) return revalidating ? 'serve-stale' : 'serve-and-revalidate';\n  return 'fetch';\n}",
          tests: [
            { name: 'fresh and stale decisions', code: "assert.equal(typeof mod.planRead, 'function', 'export planRead'); const p = { maxAgeMs: 100, swrMs: 50 }; const e = { storedAt: 0 }; assert.equal(mod.planRead(e, 99, p, false), 'serve'); assert.equal(mod.planRead(e, 100, p, false), 'serve-and-revalidate'); assert.equal(mod.planRead(e, 149, p, true), 'serve-stale');" },
            { name: 'expired and missing fetch', code: "const p = { maxAgeMs: 100, swrMs: 50 }; assert.equal(mod.planRead({ storedAt: 0 }, 150, p, false), 'fetch'); assert.equal(mod.planRead({ storedAt: 0 }, 150, p, true), 'fetch'); assert.equal(mod.planRead(null, 0, p, false), 'fetch');" },
            { name: 'fresh ignores revalidating', code: "assert.equal(mod.planRead({ storedAt: 10 }, 20, { maxAgeMs: 100, swrMs: 0 }, true), 'serve');" },
          ],
          hints: ['Only the stale branch looks at `revalidating`.'],
          why: 'This is the decision table at the heart of an SWR cache, written as a pure function. Extracting it means the async machinery in the challenge only has to carry out a plan. The serve-stale case is what keeps one refresh per key instead of a stampede of them.',
          skills: ['caching', 'http-semantics'],
          reviewOf: `${C}/cache-patterns/swr-cache`,
        },
      ],
      ['caching']
    ),
    codeEx({
      slug: 'swr-cache',
      title: 'Challenge: a stale-while-revalidate cache',
      prompt: code`
        Export \`createSwrCache({ load, now, maxAgeMs, swrMs })\` returning \`{ get(key) }\`. \`get\` returns a promise. \`load(key)\` returns a promise, and \`now()\` is the injected clock.
        Entries store \`{ value, storedAt }\`, and \`age = now() - storedAt\`.

        - **Fresh** (age < maxAgeMs): resolve to the cached value. Do not call load.
        - **Stale** (age < maxAgeMs + swrMs): resolve to the cached value **immediately** and start a background refresh for that key, unless one is already running. On success the refresh stores the new value with \`storedAt = now()\` at completion time. On failure it keeps the stale entry and must not cause an unhandled rejection.
        - **Miss or expired**: await the load, store the result, and resolve to it. Concurrent callers for the same key share one in-flight load. Errors propagate to these callers.
      `,
      difficulty: 3,
      starter: starter('createSwrCache({ load, now, maxAgeMs, swrMs })'),
      solution: code`
        export function createSwrCache({ load, now, maxAgeMs, swrMs }) {
          const entries = new Map();
          const inflight = new Map();

          function refresh(key) {
            if (inflight.has(key)) return inflight.get(key);
            const p = Promise.resolve()
              .then(() => load(key))
              .then((value) => {
                entries.set(key, { value, storedAt: now() });
                return value;
              })
              .finally(() => inflight.delete(key));
            inflight.set(key, p);
            return p;
          }

          return {
            async get(key) {
              const e = entries.get(key);
              if (e) {
                const age = now() - e.storedAt;
                if (age < maxAgeMs) return e.value;
                if (age < maxAgeMs + swrMs) {
                  refresh(key).catch(() => {}); // background: keep the stale value on failure
                  return e.value;
                }
              }
              return refresh(key);
            },
          };
        }
      `,
      tests: [
        { name: 'miss loads, fresh hits', code: "assert.equal(typeof mod.createSwrCache, 'function', 'export createSwrCache'); let t = 0; let n = 0; const c = mod.createSwrCache({ load: async (k) => k + (++n), now: () => t, maxAgeMs: 100, swrMs: 50 }); assert.equal(await c.get('a'), 'a1'); t = 99; assert.equal(await c.get('a'), 'a1'); assert.equal(n, 1);" },
        { name: 'stale serves old value and refreshes once', code: ASYNC + "let t = 0; let n = 0; const ds = []; const c = mod.createSwrCache({ load: () => { n++; const d = deferred(); ds.push(d); return d.promise; }, now: () => t, maxAgeMs: 100, swrMs: 50 }); const first = c.get('k'); await flush(); ds[0].resolve('v1'); assert.equal(await first, 'v1'); t = 120; assert.equal(await c.get('k'), 'v1', 'stale value served immediately'); assert.equal(await c.get('k'), 'v1'); await flush(); assert.equal(n, 2, 'exactly one background refresh'); t = 130; ds[1].resolve('v2'); await flush(); assert.equal(await c.get('k'), 'v2'); t = 229; assert.equal(await c.get('k'), 'v2', 'storedAt is the completion time (130), so 229 is still fresh'); await flush(); assert.equal(n, 2);" },
        { name: 'failed refresh keeps stale value', code: ASYNC + "let t = 0; let n = 0; const c = mod.createSwrCache({ load: async () => { n++; if (n === 2) throw new Error('origin down'); return 'v' + n; }, now: () => t, maxAgeMs: 10, swrMs: 100 }); assert.equal(await c.get('k'), 'v1'); t = 20; assert.equal(await c.get('k'), 'v1'); await flush(); assert.equal(await c.get('k'), 'v1', 'still stale after a failed refresh'); await flush(); assert.equal(n, 3, 'the next stale read retries'); assert.equal(await c.get('k'), 'v3');" },
        { name: 'exactly maxAge old is stale, not fresh', code: ASYNC + "let t = 0; let n = 0; const c = mod.createSwrCache({ load: async () => 'v' + (++n), now: () => t, maxAgeMs: 100, swrMs: 50 }); assert.equal(await c.get('k'), 'v1'); t = 100; assert.equal(await c.get('k'), 'v1', 'stale value served'); await flush(); assert.equal(n, 2, 'age 100 with maxAge 100 starts a refresh');" },
        { name: 'expired waits for the load', code: "let t = 0; let n = 0; const c = mod.createSwrCache({ load: async () => ++n, now: () => t, maxAgeMs: 10, swrMs: 10 }); await c.get('k'); t = 20; assert.equal(await c.get('k'), 2);" },
        { name: 'concurrent misses share one load and errors propagate', code: "let n = 0; const c = mod.createSwrCache({ load: async () => { n++; throw new Error('boom'); }, now: () => 0, maxAgeMs: 10, swrMs: 10 }); const r = await Promise.allSettled([c.get('x'), c.get('x')]); assert.equal(n, 1); assert.deepStrictEqual(r.map((x) => x.status), ['rejected', 'rejected']);" },
      ],
      hints: [
        'Write one `refresh(key)` that dedupes through an in-flight Map. Both the stale path and the miss path use it.',
        'On the stale path, call refresh but do not await it. Attach `.catch(() => {})` so a failure stays silent.',
        'Set storedAt inside the refresh\'s success handler, so it records completion time.',
      ],
      explanation:
        'SWR trades a bounded amount of staleness for latency: users in the stale window never wait, and the background refresh pays the origin cost on their behalf. One deduped refresh helper serves both paths, so a burst of stale reads triggers one origin call, not one per reader. Swallowing background failures keeps the stale value as a fallback, which is the "serve stale on error" behaviour CDNs offer. Recording storedAt at completion keeps the next freshness window honest. This is the browser and CDN `Cache-Control: stale-while-revalidate` semantics, implemented in application code.',
      skills: ['caching', 'async-control-flow'],
    }),
  ])
);

export default module_('caches', 'Caches', [lruTtl, cachePatterns]);
