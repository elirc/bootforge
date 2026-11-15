import { lesson, module_, codeEx, quiz, outputEx, code } from '../_lib.mjs';
import { ASYNC, drills, starter } from './_perf.mjs';

const C = 'performance-caching/memoization';

// ---------- Lesson: memo-keys ----------

const memoKeys = lesson(
  'memo-keys',
  'Memoization: Keys and Limits',
  `
## Remember the answer, but key it correctly

**Memoization** wraps a function so that repeated calls with the same inputs return a stored result instead of recomputing it. It trades memory for time, and it is only correct for **pure** functions: the same inputs must always give the same output, with no side effects that a repeated call would skip.

Most memoization bugs are not about caching. They are about **keys**: deciding when two calls count as "the same".

\`\`\`js
function memoizeWith(keyFn, fn) {
  const cache = new Map();
  return (...args) => {
    const key = keyFn(...args);
    if (cache.has(key)) return cache.get(key);
    const value = fn(...args);
    cache.set(key, value);
    return value;
  };
}

const area = memoizeWith((w, h) => w + 'x' + h, (w, h) => w * h);
area(3, 4); // computes 12, stores under "3x4"
area(3, 4); // returns 12 from the cache, fn is not called
\`\`\`

Line by line: the cache lives in the closure, private to this wrapper. \`keyFn\` turns the argument list into one Map key. We check \`cache.has(key)\` instead of testing the stored value, because a legitimately cached \`undefined\`, \`0\` or \`false\` would otherwise look like a miss and be recomputed every time. On a miss we call the real function, store the value, and return it.

**Key pitfalls:**

- \`args.join(',')\` collides: \`f('a,b')\` and \`f('a', 'b')\` both produce \`'a,b'\`. So do \`f(1)\` and \`f('1')\`.
- \`JSON.stringify\` handles types and separators but depends on property order (\`{a, b}\` and \`{b, a}\` give different keys), drops functions and \`undefined\`, and throws on cycles.
- Objects used directly as Map keys compare by **identity**: two equal-looking objects are two different keys. Sometimes that is exactly right. A \`WeakMap\` keyed by the object even lets the entry be garbage-collected with it.

**Size limits:** an unbounded cache on an unbounded input space is a memory leak. Cap it and evict old entries. The next module builds proper LRU caches.

### Common mistakes

- Memoizing an impure function (one that reads the clock, the database or a mutable global). It returns stale answers forever.
- Using a truthiness check (\`if (cache.get(k))\`) instead of \`has\`, so falsy results are never cached.
- Creating the memoized wrapper inside the function that uses it, so every call gets a new, empty cache.
`,
  [
    quiz({
      slug: 'quiz-pure-only',
      prompt: 'Which function is safe to memoize?',
      options: [
        '`(price, rate) => Math.round(price * (1 + rate))`',
        '`() => Date.now() - startedAt`',
        '`(id) => db.findUser(id)` where users can be edited',
        '`(cart) => { cart.total = sum(cart.items); return cart.total; }`',
      ],
      answer: 0,
      hints: ['Would a cached answer ever be wrong, or skip a needed side effect?'],
      explanation:
        'Only the first is pure: its output depends only on its arguments, and it changes nothing. The clock version changes on every call. The database lookup goes stale when a user is edited. The cart version mutates its argument, and a cache hit would skip that mutation.',
    }),
    quiz({
      slug: 'quiz-join-key-collision',
      prompt: 'A memoizer builds keys with `args.join(\',\')`. Which pair of calls wrongly shares one cache entry?',
      options: ["`f('a,b')` and `f('a', 'b')`", "`f('a')` and `f('b')`", '`f(1, 2)` and `f(2, 1)`', '`f()` and `f(0)`'],
      answer: 0,
      hints: ["Join each pair of argument lists by hand and compare the strings."],
      explanation:
        "One argument containing a comma joins to the same string as two arguments: both keys are 'a,b'. Numbers and numeric strings collide the same way (`f(1)` and `f('1')`). Use a collision-free scheme such as JSON.stringify(args) or a nested Map per argument.",
    }),
    outputEx({
      slug: 'output-memo-calls',
      code: code`
        let calls = 0;
        const slowSquare = (n) => { calls++; return n * n; };
        const memo = (fn) => {
          const cache = new Map();
          return (n) => {
            if (!cache.has(n)) cache.set(n, fn(n));
            return cache.get(n);
          };
        };
        const sq = memo(slowSquare);
        console.log(sq(4), sq(4), sq(5), sq(4));
        console.log('calls:', calls);
      `,
      hints: ['Only the first call for each distinct input reaches slowSquare.'],
      explanation:
        'sq(4) computes and caches 16. The second and fourth sq(4) are cache hits, and sq(5) computes 25. Four calls but only two distinct inputs, so slowSquare runs twice.',
    }),
    outputEx({
      slug: 'output-object-key',
      code: code`
        const cache = new Map();
        const key = { id: 1 };
        cache.set(key, 'hit');
        console.log(cache.get({ id: 1 }));
        console.log(cache.get(key));
        console.log(JSON.stringify({ a: 1, b: 2 }) === JSON.stringify({ b: 2, a: 1 }));
      `,
      difficulty: 2,
      hints: ['Map compares object keys by identity.', 'JSON.stringify writes properties in insertion order.'],
      explanation:
        'A fresh `{ id: 1 }` literal is a different object, so the lookup misses and prints undefined. The original reference hits. The two JSON strings are "{"a":1,"b":2}" and "{"b":2,"a":1}", so they differ and the comparison is false. That is why JSON keys over objects are fragile.',
    }),
    ...drills(
      [
        {
          slug: 'memoize-one-arg',
          title: 'memoize (single argument)',
          prompt: 'Export `memoize(fn)` for one-argument functions. Cache results in a `Map` keyed by the argument, and use `has` so that falsy results such as `undefined`, `0` and `false` are cached too.',
          starter: starter('memoize(fn)'),
          sol: 'export function memoize(fn) {\n  const cache = new Map();\n  return (arg) => {\n    if (cache.has(arg)) return cache.get(arg);\n    const value = fn(arg);\n    cache.set(arg, value);\n    return value;\n  };\n}',
          tests: [
            { name: 'caches by argument', code: "assert.equal(typeof mod.memoize, 'function', 'export memoize'); let calls = 0; const f = mod.memoize((n) => { calls++; return n + 1; }); assert.equal(f(1), 2); assert.equal(f(1), 2); assert.equal(f(2), 3); assert.equal(calls, 2);" },
            { name: 'caches falsy results', code: 'let calls = 0; const f = mod.memoize(() => { calls++; return undefined; }); f("x"); f("x"); f("x"); assert.equal(calls, 1, "an undefined result must still be a cache hit");' },
            { name: 'separate wrappers have separate caches', code: 'let calls = 0; const raw = (n) => { calls++; return n; }; const a = mod.memoize(raw); const b = mod.memoize(raw); a(1); b(1); assert.equal(calls, 2);' },
          ],
          hints: ['Create the Map outside the returned function, so it persists between calls.', 'Check `cache.has(arg)`, not `cache.get(arg)`.'],
          why: 'The closure gives each memoized wrapper its own private cache. `has` separates "never computed" from "computed and the answer was falsy". Without it, a function that legitimately returns 0 or undefined is recomputed on every call, which defeats the point.',
        },
        {
          slug: 'memoize-with-key',
          title: 'memoizeWith a key function',
          prompt: 'Export `memoizeWith(keyFn, fn)`. The returned function computes `key = keyFn(...args)`. On a miss it calls `fn(...args)` with **all** arguments and stores the result under that key.',
          starter: starter('memoizeWith(keyFn, fn)'),
          sol: 'export function memoizeWith(keyFn, fn) {\n  const cache = new Map();\n  return (...args) => {\n    const key = keyFn(...args);\n    if (cache.has(key)) return cache.get(key);\n    const value = fn(...args);\n    cache.set(key, value);\n    return value;\n  };\n}',
          tests: [
            { name: 'uses the key function', code: "assert.equal(typeof mod.memoizeWith, 'function', 'export memoizeWith'); let calls = 0; const area = mod.memoizeWith((w, h) => w + 'x' + h, (w, h) => { calls++; return w * h; }); assert.equal(area(3, 4), 12); assert.equal(area(3, 4), 12); assert.equal(area(4, 3), 12); assert.equal(calls, 2);" },
            { name: 'key can ignore irrelevant args', code: "let calls = 0; const greet = mod.memoizeWith((user) => user.id, (user) => { calls++; return 'hi ' + user.name; }); assert.equal(greet({ id: 1, name: 'Ada' }), 'hi Ada'); assert.equal(greet({ id: 1, name: 'Ada', seenAt: 99 }), 'hi Ada'); assert.equal(calls, 1);" },
          ],
          hints: ['Spread args into both keyFn and fn.'],
          why: 'Separating key derivation from computation lets the caller decide what "same input" means: two dimensions, a user id, a normalized string. The second test shows the power and the danger. Ignoring `seenAt` is right only if the result truly does not depend on it.',
        },
        {
          slug: 'memoize-json',
          title: 'Collision-free keys with JSON',
          prompt: 'Export `memoizeJson(fn)` keyed by `JSON.stringify(args)` (the whole argument array). It must keep `f(\'a,b\')` separate from `f(\'a\', \'b\')`, and `f(1)` separate from `f(\'1\')`, while two structurally equal plain-object arguments share one entry.',
          starter: starter('memoizeJson(fn)'),
          sol: 'export function memoizeJson(fn) {\n  const cache = new Map();\n  return (...args) => {\n    const key = JSON.stringify(args);\n    if (cache.has(key)) return cache.get(key);\n    const value = fn(...args);\n    cache.set(key, value);\n    return value;\n  };\n}',
          tests: [
            { name: 'separator collisions avoided', code: "assert.equal(typeof mod.memoizeJson, 'function', 'export memoizeJson'); let calls = 0; const f = mod.memoizeJson((...a) => { calls++; return a.length; }); assert.equal(f('a,b'), 1); assert.equal(f('a', 'b'), 2); assert.equal(calls, 2);" },
            { name: 'types stay distinct', code: "let calls = 0; const f = mod.memoizeJson((x) => { calls++; return typeof x; }); assert.equal(f(1), 'number'); assert.equal(f('1'), 'string'); assert.equal(calls, 2);" },
            { name: 'equal objects share an entry', code: 'let calls = 0; const f = mod.memoizeJson((o) => { calls++; return o.a * 2; }); f({ a: 2 }); f({ a: 2 }); assert.equal(calls, 1);' },
          ],
          hints: ["Joining the arguments with a comma makes f('a,b') and f('a', 'b') collide. Serialise the whole argument list instead.", 'Stringify the args array itself, not each argument joined.'],
          why: 'Stringifying the array encodes both the argument boundaries and the types: `["a,b"]` versus `["a","b"]`, `[1]` versus `["1"]`. It also treats equal plain objects as one key, which identity-based keys do not. The cost is a serialization per call and sensitivity to property order, so it suits small, plain arguments.',
        },
        {
          slug: 'counting-fib',
          title: 'Memoized recursion, counted',
          prompt: code`
            Export \`countingFib(n)\` returning \`{ value, calls }\`, where \`value\` is the nth Fibonacci number (fib(0) = 0, fib(1) = 1)
            and \`calls\` is how many times the recursive function's **body actually ran**. Use a memo inside so that each fib(k) is computed once:
            \`countingFib(30)\` must report 31 calls, not 1.6 million.
          `,
          starter: starter('countingFib(n)'),
          sol: 'export function countingFib(n) {\n  const memo = new Map();\n  let calls = 0;\n  const fib = (k) => {\n    if (memo.has(k)) return memo.get(k);\n    calls++;\n    const v = k < 2 ? k : fib(k - 1) + fib(k - 2);\n    memo.set(k, v);\n    return v;\n  };\n  return { value: fib(n), calls };\n}',
          tests: [
            { name: 'fib(30) with 31 body runs', code: "assert.equal(typeof mod.countingFib, 'function', 'export countingFib'); assert.deepStrictEqual(mod.countingFib(30), { value: 832040, calls: 31 });" },
            { name: 'small cases', code: 'assert.deepStrictEqual(mod.countingFib(0), { value: 0, calls: 1 }); assert.deepStrictEqual(mod.countingFib(2), { value: 1, calls: 3 });' },
            { name: 'fib(70) is instant', code: 'assert.deepStrictEqual(mod.countingFib(70), { value: 190392490709135, calls: 71 });' },
          ],
          hints: ['Count only on a cache miss, after the memo check.', 'Each k from 0 to n misses exactly once.'],
          why: 'Naive fib recomputes the same subproblems exponentially often: fib(30) makes about 1.6 million calls. With a memo, every k from 0 to n is computed once, so the count is n + 1 and fib(70) returns instantly. Counting body runs rather than measuring time is what makes that claim testable.',
          skills: ['memoization', 'complexity'],
        },
        {
          slug: 'memoize-bounded',
          title: 'Bounded memo (FIFO eviction)',
          prompt: 'Export `memoizeBounded(fn, max)` for one-argument functions. It caches at most `max` entries. When adding a new entry would exceed `max`, it evicts the **oldest inserted** entry first. Cache hits do not change eviction order (this is FIFO, not LRU).',
          starter: starter('memoizeBounded(fn, max)'),
          sol: 'export function memoizeBounded(fn, max) {\n  const cache = new Map();\n  return (arg) => {\n    if (cache.has(arg)) return cache.get(arg);\n    const value = fn(arg);\n    if (cache.size >= max) cache.delete(cache.keys().next().value);\n    cache.set(arg, value);\n    return value;\n  };\n}',
          tests: [
            { name: 'evicts oldest inserted', code: "assert.equal(typeof mod.memoizeBounded, 'function', 'export memoizeBounded'); let calls = 0; const f = mod.memoizeBounded((n) => { calls++; return n * 10; }, 2); f(1); f(2); f(3); assert.equal(calls, 3); f(2); assert.equal(calls, 3, '2 is still cached'); f(1); assert.equal(calls, 4, '1 was evicted when 3 arrived'); f(3); assert.equal(calls, 4); f(2); assert.equal(calls, 5, '2 was evicted when 1 came back');" },
            { name: 'hits do not refresh order', code: 'let calls = 0; const f = mod.memoizeBounded((n) => { calls++; return n; }, 2); f("a"); f("b"); f("a"); f("c"); f("a"); assert.equal(calls, 4, "a was oldest-inserted, so c evicted it despite the hit");' },
            { name: 'max 1 keeps only the newest entry', code: "const calls = []; const f = mod.memoizeBounded((x) => { calls.push(x); return x * 10; }, 1); assert.equal(f(1), 10); assert.equal(f(1), 10); assert.equal(f(2), 20); assert.equal(f(1), 10); assert.deepStrictEqual(calls, [1, 2, 1], 'never hold more than max entries');" },
          ],
          hints: ['A Map iterates keys in insertion order.', '`cache.keys().next().value` is the oldest key.'],
          why: 'A Map remembers insertion order, so the first key is always the oldest entry and eviction is O(1). FIFO is the simplest bound that turns an unbounded leak into a fixed memory ceiling. Its weakness, which the second test shows, is that a hot key gets evicted just for being old. The LRU caches in the next module fix that.',
          skills: ['memoization', 'caching'],
        },
        {
          slug: 'memoize-stats',
          title: 'Memo with hit statistics',
          prompt: 'Export `memoizeStats(fn)` (single argument, Map cache). The returned function also has a `stats()` method returning `{ hits, misses }` for that wrapper.',
          starter: starter('memoizeStats(fn)'),
          sol: 'export function memoizeStats(fn) {\n  const cache = new Map();\n  let hits = 0;\n  let misses = 0;\n  const wrapped = (arg) => {\n    if (cache.has(arg)) {\n      hits++;\n      return cache.get(arg);\n    }\n    misses++;\n    const value = fn(arg);\n    cache.set(arg, value);\n    return value;\n  };\n  wrapped.stats = () => ({ hits, misses });\n  return wrapped;\n}',
          tests: [
            { name: 'counts hits and misses', code: "assert.equal(typeof mod.memoizeStats, 'function', 'export memoizeStats'); const f = mod.memoizeStats((s) => s.length); f('aa'); f('aa'); f('b'); f('aa'); assert.deepStrictEqual(f.stats(), { hits: 2, misses: 2 });" },
            { name: 'fresh wrapper starts at zero', code: 'const f = mod.memoizeStats((x) => x); assert.deepStrictEqual(f.stats(), { hits: 0, misses: 0 });' },
            { name: 'stats is a snapshot', code: 'const f = mod.memoizeStats((x) => x); const s = f.stats(); f(1); assert.deepStrictEqual(s, { hits: 0, misses: 0 }); assert.deepStrictEqual(f.stats(), { hits: 0, misses: 1 });' },
          ],
          hints: ['Functions are objects, so you can attach `wrapped.stats = () => ...`.', 'Return a new object from stats() each time.'],
          why: 'A cache you cannot observe is a cache you cannot tune. The hit rate tells you whether memoization pays for its memory. Returning a fresh snapshot keeps callers from holding a live reference to internal counters.',
          skills: ['memoization', 'closures'],
        },
        {
          slug: 'memoize-by-object',
          title: 'Identity keys with WeakMap',
          prompt: 'Export `memoizeByObject(fn)` for functions whose single argument is an object. Cache in a `WeakMap` keyed by the object\'s **identity**, so entries can be collected along with their objects. If the argument is not a non-null object (or function), throw a `TypeError` without calling `fn`.',
          starter: starter('memoizeByObject(fn)'),
          sol: "export function memoizeByObject(fn) {\n  const cache = new WeakMap();\n  return (obj) => {\n    if (obj === null || (typeof obj !== 'object' && typeof obj !== 'function')) {\n      throw new TypeError('memoizeByObject needs an object argument');\n    }\n    if (cache.has(obj)) return cache.get(obj);\n    const value = fn(obj);\n    cache.set(obj, value);\n    return value;\n  };\n}",
          tests: [
            { name: 'same object hits', code: "assert.equal(typeof mod.memoizeByObject, 'function', 'export memoizeByObject'); let calls = 0; const total = mod.memoizeByObject((cart) => { calls++; return cart.items.reduce((s, n) => s + n, 0); }); const cart = { items: [1, 2, 3] }; assert.equal(total(cart), 6); assert.equal(total(cart), 6); assert.equal(calls, 1);" },
            { name: 'equal-looking objects are different keys', code: 'let calls = 0; const f = mod.memoizeByObject((o) => { calls++; return o.v; }); f({ v: 1 }); f({ v: 1 }); assert.equal(calls, 2);' },
            { name: 'primitives rejected', code: 'let calls = 0; const f = mod.memoizeByObject(() => { calls++; }); assert.throws(() => f(5), TypeError); assert.throws(() => f(null), TypeError); assert.equal(calls, 0);' },
          ],
          hints: ['WeakMap keys must be objects, so check before using one.', 'typeof null is "object", so test for null explicitly.'],
          why: 'Identity keys suit immutable data: if a cart object is never mutated, the same reference always means the same answer. This is how selector libraries cache derived state. A WeakMap does not keep its keys alive, so memoizing per-object results cannot leak memory. The trade-off is that a mutated object still hits its stale entry, so pair this with immutable updates.',
          skills: ['memoization', 'immutability'],
        },
        {
          slug: 'price-quote-normalized',
          title: 'Memoize with normalized keys',
          prompt: code`
            Export \`makePriceQuote(computeQuote)\` returning \`quote(sku, qty, region)\`. Pricing only depends on a normalized form of the inputs:
            sku trimmed and upper-cased, region lower-cased, and qty bucketed into a tier: \`'small'\` (1–9), \`'medium'\` (10–99) or \`'large'\` (100+).
            Call \`computeQuote(normSku, tier, normRegion)\` at most **once per normalized combination**, and return its result.
          `,
          starter: starter('makePriceQuote(computeQuote)'),
          sol: "export function makePriceQuote(computeQuote) {\n  const cache = new Map();\n  const tierOf = (qty) => (qty >= 100 ? 'large' : qty >= 10 ? 'medium' : 'small');\n  return (sku, qty, region) => {\n    const args = [sku.trim().toUpperCase(), tierOf(qty), region.toLowerCase()];\n    const key = JSON.stringify(args);\n    if (!cache.has(key)) cache.set(key, computeQuote(...args));\n    return cache.get(key);\n  };\n}",
          tests: [
            { name: 'equivalent inputs share one computation', code: "assert.equal(typeof mod.makePriceQuote, 'function', 'export makePriceQuote'); const calls = []; const quote = mod.makePriceQuote((sku, tier, region) => { calls.push([sku, tier, region]); return sku + ':' + tier + ':' + region; }); assert.equal(quote(' ab-1 ', 3, 'EU'), 'AB-1:small:eu'); assert.equal(quote('AB-1', 9, 'eu'), 'AB-1:small:eu'); assert.deepStrictEqual(calls, [['AB-1', 'small', 'eu']]);" },
            { name: 'tiers split the cache', code: "let n = 0; const quote = mod.makePriceQuote(() => ++n); quote('X', 9, 'us'); quote('X', 10, 'us'); quote('X', 99, 'us'); quote('X', 100, 'us'); quote('X', 5000, 'us'); assert.equal(n, 3);" },
            { name: 'regions and skus are distinct keys', code: "let n = 0; const quote = mod.makePriceQuote(() => ++n); quote('X', 1, 'us'); quote('X', 1, 'eu'); quote('Y', 1, 'us'); assert.equal(n, 3);" },
          ],
          hints: ['Normalize first, then build the key from the normalized values.', 'Pass the normalized values, not the raw ones, to computeQuote.'],
          why: 'Normalizing before keying raises the hit rate, because inputs that only look different collapse into one entry. Passing the normalized values to computeQuote keeps the cache honest: the function can only depend on what the key contains. This is the same discipline as the multi-argument challenge, applied to a domain-specific key.',
          skills: ['memoization', 'data-transformation'],
          reviewOf: `${C}/memo-keys/memoize-multi`,
        },
      ],
      ['memoization', 'higher-order-functions']
    ),
    codeEx({
      slug: 'memoize-multi',
      title: 'Challenge: multi-argument memo with a key trie',
      prompt: code`
        Export \`memoizeMulti(fn)\` that memoizes on **all** arguments, without any string serialization:

        - Arguments are compared by identity (SameValueZero, like Map keys), so objects work as keys and \`1\` and \`'1'\` stay distinct.
        - \`f('a,b')\`, \`f('a', 'b')\`, \`f(1)\` and \`f(1, undefined)\` are all different entries (the argument count matters).
        - Cached \`undefined\` results are still hits.
        - The returned function has a \`clear()\` method that empties the cache.

        Build a trie of nested Maps: the first level is keyed by argument count, then one level per argument.
      `,
      difficulty: 3,
      starter: starter('memoizeMulti(fn)'),
      solution: code`
        export function memoizeMulti(fn) {
          let root = new Map();
          const memo = (...args) => {
            let node = root.get(args.length);
            if (!node) {
              node = { children: new Map(), done: false, value: undefined };
              root.set(args.length, node);
            }
            for (const arg of args) {
              let next = node.children.get(arg);
              if (!next) {
                next = { children: new Map(), done: false, value: undefined };
                node.children.set(arg, next);
              }
              node = next;
            }
            if (!node.done) {
              node.value = fn(...args);
              node.done = true;
            }
            return node.value;
          };
          memo.clear = () => {
            root = new Map();
          };
          return memo;
        }
      `,
      tests: [
        { name: 'caches on all arguments', code: "assert.equal(typeof mod.memoizeMulti, 'function', 'export memoizeMulti'); let calls = 0; const add = mod.memoizeMulti((a, b) => { calls++; return a + b; }); assert.equal(add(1, 2), 3); assert.equal(add(1, 2), 3); assert.equal(add(2, 1), 3); assert.equal(calls, 2);" },
        { name: 'no separator or type collisions', code: "let calls = 0; const f = mod.memoizeMulti((...a) => { calls++; return a.length; }); f('a,b'); f('a', 'b'); f(1); f('1'); assert.equal(calls, 4);" },
        { name: 'argument count matters', code: 'let calls = 0; const f = mod.memoizeMulti((...a) => { calls++; return a.length; }); assert.equal(f(1), 1); assert.equal(f(1, undefined), 2); assert.equal(f(1), 1); assert.equal(calls, 2);' },
        { name: 'objects by identity, undefined results cached', code: 'let calls = 0; const f = mod.memoizeMulti((o, k) => { calls++; return o[k]; }); const obj = { x: 1 }; f(obj, "missing"); f(obj, "missing"); assert.equal(calls, 1, "undefined result must be cached"); f({ x: 1 }, "missing"); assert.equal(calls, 2, "a different object is a different key");' },
        { name: 'clear empties the cache', code: 'let calls = 0; const f = mod.memoizeMulti((a) => { calls++; return a; }); f(1); f.clear(); f(1); assert.equal(calls, 2); assert.equal(typeof f.clear, "function");' },
      ],
      hints: [
        'Each trie node needs three things: a children Map, a "done" flag and a value.',
        'Start from a per-arity node so that f(1) and f(1, undefined) walk different paths.',
        'Use the done flag rather than checking the value, so undefined results count as cached.',
      ],
      explanation:
        'A trie of Maps keys on every argument exactly as Map does: by identity for objects, by value for primitives, never by string form. Collisions like "a,b" versus ("a", "b") and 1 versus "1" become impossible. Keying the first level by argument count separates calls that differ only in trailing undefineds. The done flag is the trie version of `cache.has`. This is how libraries such as reselect and memoizee avoid serialization. The cost is one Map node per distinct argument prefix, so long-lived caches still need a size policy.',
      skills: ['memoization', 'closures'],
    }),
  ]
);

// ---------- Lesson: promise-dedupe ----------

const promiseDedupe = lesson(
  'promise-dedupe',
  'Async Memoization and In-Flight Dedupe',
  `
## Cache the promise, not the value

Memoizing an async function has a trap. If you store the result **after** awaiting it, every call that arrives while the first request is still running sees an empty cache and starts its own request. Ten components mounting at once send ten identical fetches.

The fix is to store the **promise** immediately. Callers that arrive later receive the same promise and simply await it.

\`\`\`js
function memoizeAsync(fn) {
  const cache = new Map();
  return (key) => {
    if (cache.has(key)) return cache.get(key);
    const promise = fn(key);
    cache.set(key, promise);                 // stored BEFORE it settles
    promise.catch(() => {
      if (cache.get(key) === promise) cache.delete(key); // never cache failures
    });
    return promise;
  };
}
\`\`\`

Line by line: on a miss we call \`fn\` and put the pending promise in the cache synchronously, so any caller in the same tick or later shares it. The \`.catch\` handler removes the entry when the request fails. Otherwise one network blip would be cached forever, and every later call would fail instantly. The identity check (\`cache.get(key) === promise\`) makes sure we only delete **our** entry, not a newer one that replaced it. The caller still receives the original promise, so it still sees the rejection.

Two related tools:

- **Single-flight** (in-flight dedupe only): share a request while it is running, then forget it once it settles. The next call fetches fresh data. This is good for data that changes but where bursts of identical requests are wasteful.
- **Invalidation races:** if you clear a key while its request is still in flight, the old request must not write its stale result back when it finishes. Compare identities, or use a generation counter.

### Common mistakes

- \`const value = await fn(key); cache.set(key, value)\` leaves a window where concurrent callers all miss.
- Caching rejected promises, so a failure sticks until restart.
- An unconditional \`cache.delete(key)\` in a callback. If the entry was already replaced, you just deleted someone else's fresh data.
`,
  [
    quiz({
      slug: 'quiz-cache-promise',
      prompt: 'Three components call `getUser(7)` in the same tick. `getUser` checks a cache, and on a miss does `const u = await fetchUser(7); cache.set(7, u); return u;`. How many fetches happen?',
      options: ['3, because all three miss before the first fetch finishes', '1, because the cache catches the other two', '0, because the cache is warm', '2, because the third call waits for the first fetch to finish'],
      answer: 0,
      hints: ['When is `cache.set` reached, compared with when the other calls check the cache?'],
      explanation:
        'The cache is only written after the await, but all three calls check it synchronously, before any fetch has finished. Storing the promise itself before awaiting closes that window: the second and third callers get the in-flight promise.',
    }),
    quiz({
      slug: 'quiz-cache-rejection',
      prompt: 'An async memoizer stores promises but never removes rejected ones. The first request for key "a" fails because of a brief network outage. What happens next?',
      options: [
        'Every later call for "a" returns the same rejected promise and fails instantly, with no retry, until the cache is cleared',
        'The next call automatically retries',
        'The rejection is converted into undefined and cached',
        'Node crashes the process on the unhandled rejection the next time "a" is requested from the memoized cache, so nothing is retried',
      ],
      answer: 0,
      hints: ["Can a promise that has already rejected ever resolve later?"],
      explanation:
        'A settled promise stays settled. Caching a rejection turns a transient failure into a permanent one for that key. Delete the entry when the promise rejects (checking it is still the same entry), so the next caller tries again.',
    }),
    outputEx({
      slug: 'output-shared-promise',
      code: code`
        let fetches = 0;
        const fetchUser = (id) => { fetches++; return Promise.resolve({ id, name: 'user' + id }); };
        const cache = new Map();
        const getUser = (id) => {
          if (!cache.has(id)) cache.set(id, fetchUser(id));
          return cache.get(id);
        };
        const a = getUser(7);
        const b = getUser(7);
        console.log('same promise:', a === b);
        Promise.all([a, b, getUser(8)]).then((users) => {
          console.log(users.map((u) => u.name).join(' '));
          console.log('fetches:', fetches);
        });
      `,
      hints: ['The second getUser(7) finds the promise the first one stored.'],
      explanation:
        'The first call stores the promise and the second returns that exact object, so `a === b` is true. User 8 is a miss. Three requests resolve to user7, user7 and user8, but only two fetches ran.',
    }),
    outputEx({
      slug: 'output-naive-await-cache',
      code: code`
        let fetches = 0;
        const fetchUser = async (id) => { fetches++; return { id }; };
        const cache = new Map();
        async function getUser(id) {
          if (cache.has(id)) return cache.get(id);
          const user = await fetchUser(id);
          cache.set(id, user);
          return user;
        }
        (async () => {
          await Promise.all([getUser(1), getUser(1), getUser(1)]);
          console.log('concurrent fetches:', fetches);
          await getUser(1);
          console.log('after warm cache:', fetches);
        })();
      `,
      difficulty: 2,
      hints: ['All three calls run their `cache.has` check before any await finishes.'],
      explanation:
        'The three concurrent calls all miss, because the value is only stored after the await, so 3 fetches run. Once the cache is warm, the fourth call hits and the count stays at 3. Caching the promise up front would have made it 1 from the start.',
    }),
    ...drills(
      [
        {
          slug: 'memoize-async',
          title: 'memoizeAsync shares in-flight promises',
          prompt: 'Export `memoizeAsync(fn)` for async one-argument functions. Store the **promise** in a Map as soon as `fn` is called, so concurrent callers for the same key share a single invocation and later callers get the cached result.',
          starter: starter('memoizeAsync(fn)'),
          sol: 'export function memoizeAsync(fn) {\n  const cache = new Map();\n  return (key) => {\n    if (!cache.has(key)) cache.set(key, fn(key));\n    return cache.get(key);\n  };\n}',
          tests: [
            { name: 'concurrent calls share one invocation', code: ASYNC + "assert.equal(typeof mod.memoizeAsync, 'function', 'export memoizeAsync'); let calls = 0; const d = deferred(); const get = mod.memoizeAsync((k) => { calls++; return d.promise.then((v) => v + k); }); const p1 = get('x'); const p2 = get('x'); assert.equal(calls, 1, 'second caller must reuse the pending promise'); d.resolve('val-'); assert.deepStrictEqual(await Promise.all([p1, p2]), ['val-x', 'val-x']);" },
            { name: 'later calls hit the cache', code: 'let calls = 0; const get = mod.memoizeAsync(async (k) => { calls++; return k * 2; }); assert.equal(await get(2), 4); assert.equal(await get(2), 4); assert.equal(await get(3), 6); assert.equal(calls, 2);' },
            { name: 'each key gets its own invocation', code: "let calls = 0; const get = mod.memoizeAsync(async (k) => { calls++; return k.toUpperCase(); }); const [a, b] = await Promise.all([get('a'), get('b')]); assert.deepStrictEqual([a, b], ['A', 'B']); assert.equal(calls, 2); assert.equal(await get('a'), 'A'); assert.equal(calls, 2);" },
          ],
          hints: ["If you cache only after the promise resolves, two concurrent callers both start fn. Cache something that exists immediately.", 'Do not await inside the wrapper. Return the stored promise.'],
          why: 'Because the promise is cached synchronously at call time, there is no window in which a second caller can miss. Everyone awaits the same pending work. This one change fixes the "N components, N identical fetches" problem.',
          skills: ['memoization', 'async-control-flow'],
        },
        {
          slug: 'forget-rejections',
          title: 'Do not cache failures',
          prompt: 'Export `memoizeAsyncSafe(fn)`. It behaves like memoizeAsync (cache the promise per key), but when a cached promise **rejects** it removes that entry, if the entry is still the same promise, so the next call retries. Callers still receive the rejection.',
          starter: starter('memoizeAsyncSafe(fn)'),
          sol: 'export function memoizeAsyncSafe(fn) {\n  const cache = new Map();\n  return (key) => {\n    if (cache.has(key)) return cache.get(key);\n    const p = fn(key);\n    cache.set(key, p);\n    p.catch(() => {\n      if (cache.get(key) === p) cache.delete(key);\n    });\n    return p;\n  };\n}',
          tests: [
            { name: 'failure is retried', code: ASYNC + "assert.equal(typeof mod.memoizeAsyncSafe, 'function', 'export memoizeAsyncSafe'); let calls = 0; const get = mod.memoizeAsyncSafe(async (k) => { calls++; if (calls === 1) throw new Error('blip'); return 'ok:' + k; }); await assert.rejects(get('a'), /blip/); await flush(); assert.equal(await get('a'), 'ok:a'); assert.equal(calls, 2);" },
            { name: 'success is cached', code: 'let calls = 0; const get = mod.memoizeAsyncSafe(async (k) => { calls++; return k; }); await get(1); await get(1); assert.equal(calls, 1);' },
            { name: 'concurrent callers share the failure', code: ASYNC + 'let calls = 0; const d = deferred(); const get = mod.memoizeAsyncSafe(() => { calls++; return d.promise; }); const a = get(1); const b = get(1); d.reject(new Error("x")); const r = await Promise.allSettled([a, b]); assert.deepStrictEqual(r.map((x) => x.status), ["rejected", "rejected"]); assert.equal(calls, 1);' },
          ],
          hints: ['Attach a `.catch` to the stored promise that deletes the key.', 'Return the original promise, not the one `.catch` returns, so callers still see the error.'],
          why: 'A settled promise never changes, so a cached rejection is permanent. Deleting on failure turns the cache back into a retry opportunity. Returning the original promise matters, because the `.catch` branch is resolved and would hide the error from callers.',
          skills: ['memoization', 'error-handling'],
        },
        {
          slug: 'single-flight',
          title: 'Single-flight (dedupe without caching)',
          prompt: 'Export `singleFlight(fn)`. While a call for a key is in flight, further calls for that key get the same promise. Once it settles (either way), forget it, so the next call invokes `fn` again. Nothing is cached after settling.',
          starter: starter('singleFlight(fn)'),
          sol: 'export function singleFlight(fn) {\n  const inflight = new Map();\n  return (key) => {\n    if (inflight.has(key)) return inflight.get(key);\n    const p = Promise.resolve(fn(key)).finally(() => {\n      if (inflight.get(key) === p) inflight.delete(key);\n    });\n    inflight.set(key, p);\n    return p;\n  };\n}',
          tests: [
            { name: 'shares while in flight', code: ASYNC + "assert.equal(typeof mod.singleFlight, 'function', 'export singleFlight'); let calls = 0; const d = deferred(); const get = mod.singleFlight(() => { calls++; return d.promise; }); const a = get('k'); const b = get('k'); assert.equal(calls, 1); d.resolve(5); assert.deepStrictEqual(await Promise.all([a, b]), [5, 5]);" },
            { name: 'forgets after settling', code: ASYNC + 'let calls = 0; const get = mod.singleFlight(async (k) => { calls++; return calls; }); assert.equal(await get("k"), 1); await flush(); assert.equal(await get("k"), 2, "a settled call must not be cached");' },
            { name: 'forgets after failure too', code: ASYNC + 'let calls = 0; const get = mod.singleFlight(async () => { calls++; throw new Error("no"); }); await assert.rejects(get(1)); await flush(); await assert.rejects(get(1)); assert.equal(calls, 2);' },
          ],
          hints: ["Share the pending promise while it runs, and remove it once it settles, whether it succeeded or failed.", 'Use `.finally` to delete the key once the promise settles.'],
          why: 'Single-flight solves the thundering herd without a staleness problem. A burst of identical requests collapses into one, but the next burst sees fresh data. It suits values that change often, such as a stock price or a feature-flag fetch, where caching would be wrong but duplicated work is wasteful.',
          skills: ['async-control-flow'],
        },
        {
          slug: 'refreshable-value',
          title: 'A refreshable async value',
          prompt: code`
            Export \`refreshable(load)\` returning \`{ get(), refresh() }\`.
            \`get()\` returns the current promise, starting \`load()\` only if there is none. \`refresh()\` always starts a new \`load()\`, makes it the current promise and returns it.
            If the current promise rejects, drop it (only if it is still current) so the next \`get()\` loads again.
          `,
          starter: starter('refreshable(load)'),
          sol: 'export function refreshable(load) {\n  let current = null;\n  const start = () => {\n    const p = load();\n    current = p;\n    p.catch(() => {\n      if (current === p) current = null;\n    });\n    return p;\n  };\n  return {\n    get: () => current ?? start(),\n    refresh: () => start(),\n  };\n}',
          tests: [
            { name: 'get shares one load', code: "assert.equal(typeof mod.refreshable, 'function', 'export refreshable'); let n = 0; const r = mod.refreshable(async () => ++n); assert.equal(await r.get(), 1); assert.equal(await r.get(), 1); assert.equal(n, 1);" },
            { name: 'refresh replaces the value', code: 'let n = 0; const r = mod.refreshable(async () => ++n); await r.get(); assert.equal(await r.refresh(), 2); assert.equal(await r.get(), 2); assert.equal(n, 2);' },
            { name: 'failure is dropped', code: ASYNC + 'let n = 0; const r = mod.refreshable(async () => { n++; if (n === 1) throw new Error("x"); return n; }); await assert.rejects(r.get()); await flush(); assert.equal(await r.get(), 2);' },
          ],
          hints: ['Keep a single `current` promise in the closure.', 'The `current === p` check stops an old failure from clearing a newer promise.'],
          why: 'This is the shape of most app-level caches for one resource: the current user, a config blob, a token. `get` is cheap and shared, while `refresh` is explicit. The identity check on failure stops a slow, failing old load from wiping out a newer successful one.',
          skills: ['async-control-flow', 'closures'],
        },
        {
          slug: 'fetch-all-dedupe',
          title: 'Fetch a list with duplicates',
          prompt: 'Export `async function fetchAll(ids, fetchOne)`. Start `fetchOne(id)` **once per unique id**, all concurrently (do not await one before starting the next), and resolve to an array of results aligned with the original `ids`, duplicates included.',
          starter: 'export async function fetchAll(ids, fetchOne) {\n  // your code here\n}\n',
          sol: 'export async function fetchAll(ids, fetchOne) {\n  const pending = new Map();\n  for (const id of ids) if (!pending.has(id)) pending.set(id, fetchOne(id));\n  return Promise.all(ids.map((id) => pending.get(id)));\n}',
          tests: [
            { name: 'one call per unique id, aligned results', code: "assert.equal(typeof mod.fetchAll, 'function', 'export fetchAll'); const calls = []; const out = await mod.fetchAll([3, 1, 3, 2, 1], async (id) => { calls.push(id); return 'v' + id; }); assert.deepStrictEqual(calls, [3, 1, 2]); assert.deepStrictEqual(out, ['v3', 'v1', 'v3', 'v2', 'v1']);" },
            { name: 'all started concurrently', code: ASYNC + 'const ds = new Map(); let started = 0; const p = mod.fetchAll(["a", "b", "a"], (id) => { started++; const d = deferred(); ds.set(id, d); return d.promise; }); await flush(); assert.equal(started, 2, "both unique fetches must start before either resolves"); ds.get("a").resolve(1); ds.get("b").resolve(2); assert.deepStrictEqual(await p, [1, 2, 1]);' },
            { name: 'non-adjacent duplicates and empty input', code: "const calls = []; const out = await mod.fetchAll(['b', 'a', 'b', 'c', 'a'], async (id) => { calls.push(id); return id + '!'; }); assert.deepStrictEqual(out, ['b!', 'a!', 'b!', 'c!', 'a!']); assert.deepStrictEqual(calls, ['b', 'a', 'c']); assert.deepStrictEqual(await mod.fetchAll([], async () => { throw new Error('no'); }), []);" },
          ],
          hints: ['Map each unique id to its promise first.', 'Promise.all over the original ids, looking each promise up.'],
          why: 'A Map from id to promise is a per-call memo, so duplicates reuse a pending promise instead of starting a new request. Starting everything before awaiting anything lets the requests overlap, so the total wait is about the slowest request rather than the sum of all of them.',
          skills: ['async-control-flow', 'memoization'],
        },
        {
          slug: 'warm-cache',
          title: 'Prefetch into a promise cache',
          prompt: 'Export `warm(cache, keys, load)`. `cache` is a `Map` from key to promise (the shape memoizeAsync uses). For each key not already in the cache, call `load(key)` and store its promise. Skip keys already present, and do not load duplicate keys twice. Return the number of loads started.',
          starter: starter('warm(cache, keys, load)'),
          sol: 'export function warm(cache, keys, load) {\n  let started = 0;\n  for (const k of keys) {\n    if (cache.has(k)) continue;\n    cache.set(k, load(k));\n    started++;\n  }\n  return started;\n}',
          tests: [
            { name: 'starts only missing loads', code: "assert.equal(typeof mod.warm, 'function', 'export warm'); const cache = new Map([['a', Promise.resolve('A')]]); const calls = []; const n = mod.warm(cache, ['a', 'b', 'c', 'b'], (k) => { calls.push(k); return Promise.resolve(k.toUpperCase()); }); assert.equal(n, 2); assert.deepStrictEqual(calls, ['b', 'c']); assert.equal(await cache.get('c'), 'C');" },
            { name: 'existing entries untouched', code: "const original = Promise.resolve(1); const cache = new Map([['x', original]]); mod.warm(cache, ['x'], () => Promise.resolve(2)); assert.equal(cache.get('x'), original);" },
            { name: 'stores the promise load returned, once per key', code: "const cache = new Map(); const seen = []; const p = Promise.resolve('x'); const n = mod.warm(cache, ['k', 'k', 'j'], (k) => { seen.push(k); return p; }); assert.equal(n, 2); assert.deepStrictEqual(seen, ['k', 'j']); assert.equal(cache.get('k'), p, 'store the promise itself');" },
          ],
          hints: ["Skip keys already in the cache. Storing each new promise immediately also stops a repeated key in the list from loading twice.", 'Check `cache.has(k)` before each load. Storing the promise right away handles duplicates in the keys list.'],
          why: 'Prefetching hides latency by starting likely-needed loads before anyone asks, for example the next page of results. Writing into the same promise cache that readers use means a reader who arrives mid-load simply awaits the prefetch instead of starting a duplicate.',
          skills: ['memoization'],
        },
        {
          slug: 'config-loader-invalidate',
          title: 'Invalidate without a stale write-back',
          prompt: code`
            Export \`createConfigLoader(load)\` returning \`{ get(), peek(), invalidate() }\`.

            - \`get()\` returns the in-flight promise if there is one. Otherwise it starts \`load()\`. When a load resolves, its value is stored for \`peek()\`, and later \`get()\` calls resolve to the stored value without loading.
            - \`peek()\` synchronously returns the stored value, or \`undefined\`.
            - \`invalidate()\` clears both the stored value and the in-flight promise. A load that started **before** invalidation must not store its value when it finishes (its own caller still receives it).
          `,
          starter: starter('createConfigLoader(load)'),
          sol: 'export function createConfigLoader(load) {\n  let generation = 0;\n  let inflight = null;\n  let hasValue = false;\n  let value;\n  return {\n    get() {\n      if (hasValue) return Promise.resolve(value);\n      if (inflight) return inflight;\n      const gen = generation;\n      const p = load().then((v) => {\n        if (gen === generation) {\n          hasValue = true;\n          value = v;\n          inflight = null;\n        }\n        return v;\n      }, (err) => {\n        if (gen === generation) inflight = null;\n        throw err;\n      });\n      inflight = p;\n      return p;\n    },\n    peek: () => (hasValue ? value : undefined),\n    invalidate() {\n      generation++;\n      inflight = null;\n      hasValue = false;\n      value = undefined;\n    },\n  };\n}',
          tests: [
            { name: 'loads once and stores the value', code: "assert.equal(typeof mod.createConfigLoader, 'function', 'export createConfigLoader'); let n = 0; const c = mod.createConfigLoader(async () => ({ v: ++n })); assert.equal(c.peek(), undefined); const [a, b] = await Promise.all([c.get(), c.get()]); assert.equal(a.v, 1); assert.equal(b.v, 1); assert.deepStrictEqual(c.peek(), { v: 1 }); await c.get(); assert.equal(n, 1);" },
            { name: 'invalidate forces a reload', code: 'let n = 0; const c = mod.createConfigLoader(async () => ++n); await c.get(); c.invalidate(); assert.equal(c.peek(), undefined); assert.equal(await c.get(), 2);' },
            { name: 'stale in-flight load does not write back', code: ASYNC + "const ds = []; const c = mod.createConfigLoader(() => { const d = deferred(); ds.push(d); return d.promise; }); const first = c.get(); c.invalidate(); const second = c.get(); assert.equal(ds.length, 2, 'invalidate must drop the in-flight promise'); ds[0].resolve('old'); assert.equal(await first, 'old', 'the original caller still gets its value'); await flush(); assert.equal(c.peek(), undefined, 'old load must not repopulate'); ds[1].resolve('new'); assert.equal(await second, 'new'); assert.equal(c.peek(), 'new');" },
          ],
          hints: ['Bump a generation counter on invalidate().', 'Capture the generation when a load starts, and only store its value if the generation is unchanged when it resolves.'],
          why: 'Invalidation races are the classic async-cache bug. A slow load started before an update finishes after it and silently restores the old config. A generation counter (or an identity check) makes each load prove it is still current before writing. This is the single-resource version of the deduped fetcher challenge.',
          skills: ['caching', 'async-control-flow'],
          reviewOf: `${C}/promise-dedupe/deduped-fetcher`,
        },
      ],
      ['memoization', 'async-control-flow']
    ),
    codeEx({
      slug: 'deduped-fetcher',
      title: 'Challenge: deduped fetcher with safe invalidation',
      prompt: code`
        Export \`createDedupedFetcher(fetchFn)\` returning \`{ get(key), invalidate(key) }\`. \`fetchFn(key)\` returns a promise.

        - \`get\`: concurrent calls for a key share one \`fetchFn\` call. A successful result stays cached, so later \`get\` calls return it without fetching.
        - Failures are **not** cached: after a rejection, the next \`get\` fetches again. Every caller of the failed request receives the rejection.
        - \`invalidate(key)\` drops the cached or in-flight entry, so the next \`get\` fetches fresh. A request that was in flight when invalidated must not be cached when it finishes, but its existing callers still receive its result.
        - Keys are independent of each other.
      `,
      difficulty: 3,
      starter: starter('createDedupedFetcher(fetchFn)'),
      solution: code`
        export function createDedupedFetcher(fetchFn) {
          const entries = new Map(); // key -> promise (in flight or fulfilled)
          return {
            get(key) {
              if (entries.has(key)) return entries.get(key);
              const p = Promise.resolve().then(() => fetchFn(key));
              entries.set(key, p);
              p.catch(() => {
                if (entries.get(key) === p) entries.delete(key);
              });
              return p;
            },
            invalidate(key) {
              entries.delete(key);
            },
          };
        }
      `,
      tests: [
        { name: 'dedupes concurrent gets and caches success', code: ASYNC + "assert.equal(typeof mod.createDedupedFetcher, 'function', 'export createDedupedFetcher'); let calls = 0; const f = mod.createDedupedFetcher(async (k) => { calls++; return k + '!'; }); const [a, b] = await Promise.all([f.get('x'), f.get('x')]); assert.deepStrictEqual([a, b], ['x!', 'x!']); assert.equal(await f.get('x'), 'x!'); assert.equal(calls, 1);" },
        { name: 'failures are not cached', code: ASYNC + "let calls = 0; const f = mod.createDedupedFetcher(async () => { calls++; if (calls === 1) throw new Error('fail'); return 'ok'; }); const r = await Promise.allSettled([f.get(1), f.get(1)]); assert.deepStrictEqual(r.map((x) => x.status), ['rejected', 'rejected']); await flush(); assert.equal(await f.get(1), 'ok'); assert.equal(calls, 2);" },
        { name: 'invalidate drops a cached value', code: "let n = 0; const f = mod.createDedupedFetcher(async () => ++n); assert.equal(await f.get('k'), 1); f.invalidate('k'); assert.equal(await f.get('k'), 2);" },
        { name: 'in-flight result is not cached after invalidate', code: ASYNC + "const ds = []; const f = mod.createDedupedFetcher(() => { const d = deferred(); ds.push(d); return d.promise; }); const first = f.get('k'); await flush(); f.invalidate('k'); ds[0].resolve('old'); assert.equal(await first, 'old'); await flush(); const next = f.get('k'); await flush(); assert.equal(ds.length, 2, 'the stale result must not be served from cache'); ds[1].resolve('new'); assert.equal(await next, 'new');" },
        { name: 'a stale failure does not evict a newer entry', code: ASYNC + "const ds = []; const f = mod.createDedupedFetcher(() => { const d = deferred(); ds.push(d); return d.promise; }); const first = f.get('k'); await flush(); f.invalidate('k'); const second = f.get('k'); await flush(); ds[1].resolve('fresh'); assert.equal(await second, 'fresh'); ds[0].reject(new Error('late failure')); await assert.rejects(first); await flush(); assert.equal(await f.get('k'), 'fresh'); assert.equal(ds.length, 2, 'the fresh cached entry must survive the old failure');" },
        { name: 'keys are independent', code: "let calls = 0; const f = mod.createDedupedFetcher(async (k) => { calls++; return k; }); await f.get('a'); await f.get('b'); f.invalidate('a'); await f.get('b'); assert.equal(calls, 2);" },
      ],
      hints: [
        'One Map from key to promise can serve as both the in-flight table and the cache.',
        'On rejection, delete the key only if the Map still holds that same promise.',
        'invalidate just deletes the entry. Since a resolved promise never writes to the Map, there is nothing stale to write back.',
      ],
      explanation:
        'Storing promises means one Map holds both states: while pending it dedupes, and once fulfilled it caches. Rejections are the exception, so the catch handler removes them, but only after checking that the entry is still the same promise. Otherwise an old failure could evict a newer success, which is exactly the race in the last test. Invalidation is just a delete. The old promise still resolves for the callers holding it, but nothing re-inserts it. Libraries like React Query and SWR build their request dedupe and cache on this same mechanism.',
      skills: ['memoization', 'async-control-flow'],
    }),
  ]
);

export default module_('memoization', 'Memoization', [memoKeys, promiseDedupe]);
