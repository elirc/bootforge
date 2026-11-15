import { lesson, module_, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { drill, tested, DEFER } from './_kit.mjs';

const C = 'client-state/server-cache';

// ---------------------------------------------------------------- Lesson 1

const queryCache = lesson('query-cache', 'Query Keys and Stale-While-Revalidate', `
## Server state is a cache, so treat it like one

Server data in the browser is a **copy with an age**. Libraries such as TanStack Query and SWR are built on three ideas you can implement yourself:

**1. Query keys.** Every request gets a key that describes it, usually an array: \`['todos']\`, \`['todos', { page: 2, done: false }]\`, \`['user', 42]\`. Equal keys mean "the same data", so the key must be **hashed deterministically**. \`{ page: 2, done: false }\` and \`{ done: false, page: 2 }\` must hash the same, which means sorting object keys before stringifying.

**2. Freshness.** Each cache entry stores \`data\` and \`updatedAt\`. With a \`staleTime\` of 30 seconds, data younger than 30 s is **fresh** (serve it, no request). Older data is **stale**: still useful, but due for a refetch.

**3. Stale-while-revalidate (SWR).** When data is stale, show it immediately *and* refetch in the background. When the new data arrives, update the cache and notify whoever is displaying it. Users see something instantly and the screen corrects itself a moment later.

### Worked example: the decision on every read

\`\`\`js
function decide(entry, now, staleTime) {
  if (!entry || entry.data === undefined) return 'fetch';           // nothing to show: spinner
  if (now - entry.updatedAt < staleTime) return 'fresh';            // serve from cache
  return 'stale-revalidate';                                        // serve, then refetch
}
decide(undefined, 1000, 5000);                        // 'fetch'
decide({ data: [1], updatedAt: 0 }, 1000, 5000);      // 'fresh'
decide({ data: [1], updatedAt: 0 }, 9000, 5000);      // 'stale-revalidate'
\`\`\`

Note the time comes in as \`now\`. Passing the clock in (instead of calling \`Date.now()\` inside) makes cache logic testable, which is how every exercise here works.

Two status ideas are worth separating: **status** says whether there is data (\`pending\`, \`success\`, \`error\`), while **fetching** says whether a request is in flight. A background refetch is \`success\` *and* fetching, which should show a small indicator, not a full-page spinner.

### Common mistakes

- Hashing keys with plain \`JSON.stringify\`, so property order creates duplicate cache entries and duplicate requests.
- Showing a full loading spinner during a background refetch, hiding data the user was reading.
- Treating stale data as wrong. Stale means "check again", not "throw away".
- Calling \`Date.now()\` deep inside cache code, which makes it hard to test.
`, [
  quiz({
    slug: 'quiz-stale-meaning',
    prompt: 'A query has `staleTime: 60000`. Its data was fetched 90 seconds ago. What does a stale-while-revalidate cache do when a component reads it?',
    options: ['Returns the cached data immediately and refetches in the background', 'Shows a loading spinner until fresh data arrives from the server', 'Throws away the data and returns nothing', 'Returns the cached data and never refetches'],
    answer: 0,
    hints: ['Stale means "due for a check", not "wrong".'],
    explanation: 'The data is older than `staleTime`, so it is stale. SWR serves it at once for a fast screen and starts a background refetch; when the response arrives, the cache updates and subscribers re-render.',
  }),
  flashcard({
    slug: 'card-query-key',
    front: 'What is a query key, and what property must its hash have?',
    back: 'A value (usually an array like `["todos", { page: 2 }]`) that identifies one piece of server data in the cache. Its hash must be **deterministic**: keys that mean the same thing, such as objects with the same properties in a different order, must hash to the same string.',
    explanation: 'The key is the cache address. If equal requests hash differently, the cache stores duplicates and fires duplicate requests.',
  }),
  stepsEx({
    slug: 'worked-swr-read',
    title: 'One read through a stale-while-revalidate cache',
    prompt: 'A cache has `staleTime: 5000`. Follow three reads of `["user", 1]` at different times.',
    steps: [
      { text: 'At `t = 0` the cache is empty. The decision function returns `"fetch"`, the component shows a spinner, and the request starts. At `t = 200` it resolves with `{ name: "Ada" }`, stored with `updatedAt: 200`.',
        question: 'At `t = 3000` another component reads the same key. What happens?', options: ['A new request is sent and the old data is cleared', 'The cached data is served with no request', 'A spinner is shown'], answer: 1 },
      { text: '`3000 - 200 = 2800`, which is under 5000, so the data is **fresh**: served instantly, no network.',
        question: 'At `t = 9000`, what does the read return?', options: ['Nothing until a refetch finishes and the new data replaces the old', 'The cached `{ name: "Ada" }` plus a background refetch', 'An error'], answer: 1 },
      { text: '`9000 - 200 = 8800 ≥ 5000`, so the data is **stale**: it is returned immediately and a background request starts. Status stays `success`; fetching becomes `true`.',
        question: 'The background request returns `{ name: "Ada L." }` at `t = 9150`. What changes?', options: ['Only `updatedAt`', 'The cached data and `updatedAt`, and subscribers are notified', 'Nothing until the next read of the same key, which then refetches'], answer: 1 },
      { text: 'The cache stores the new data with `updatedAt: 9150` and notifies subscribers, which re-render with the new name. The user saw the old name for 150 ms instead of a spinner.' },
    ],
    hints: ['Compare `now - updatedAt` with `staleTime` at each read.'],
    explanation: 'Stale-while-revalidate trades a moment of possibly outdated data for instant screens. Fresh reads skip the network completely, which is what makes a cache with query keys feel fast.',
  }),
  drill({
    slug: 'hash-key', title: 'Hash a query key deterministically',
    prompt: 'Export `hashKey(key)`. Return a JSON string of `key` in which every plain object\'s properties are written in **sorted** key order, at every depth. Arrays keep their order.',
    fn: 'hashKey', params: 'key',
    sol: code`
      export function hashKey(key) {
        return JSON.stringify(key, (_, value) => {
          if (value && typeof value === 'object' && !Array.isArray(value)) {
            return Object.keys(value).sort().reduce((acc, k) => { acc[k] = value[k]; return acc; }, {});
          }
          return value;
        });
      }`,
    cases: [
      [[['todos', { page: 2, done: false }]], '["todos",{"done":false,"page":2}]'],
      [[['todos', { done: false, page: 2 }]], '["todos",{"done":false,"page":2}]'],
      [[['user', 42]], '["user",42]'],
      [[['search', { filters: { z: 1, a: [3, 1] }, q: 'hat' }]], '["search",{"filters":{"a":[3,1],"z":1},"q":"hat"}]'],
      [[[]], '[]'],
    ],
    hints: ['`JSON.stringify` accepts a replacer function called for every value.', 'Return a new object with keys inserted in sorted order.'],
    why: 'Plain `JSON.stringify` writes properties in insertion order, so two components building the same filter object differently would get two cache entries and two requests. Sorting at every depth makes the hash depend only on content. Arrays stay ordered because order is meaningful there.',
    skills: ['caching'],
  }),
  drill({
    slug: 'is-stale', title: 'Is the entry stale?', difficulty: 1,
    prompt: 'Export `isStale(entry, now, staleTime)`. `entry` is `{ data, updatedAt }` or `null`. Return `true` if there is no entry or if `now - updatedAt >= staleTime`; otherwise `false`.',
    fn: 'isStale', params: 'entry, now, staleTime',
    sol: code`
      export function isStale(entry, now, staleTime) {
        if (!entry) return true;
        return now - entry.updatedAt >= staleTime;
      }`,
    cases: [
      [[null, 100, 1000], true],
      [[{ data: 1, updatedAt: 0 }, 999, 1000], false],
      [[{ data: 1, updatedAt: 0 }, 1000, 1000], true],
      [[{ data: 1, updatedAt: 500 }, 500, 0], true],
    ],
    hints: ['A `staleTime` of 0 means data is stale immediately.'],
    why: 'Freshness is just age compared with a threshold. A `staleTime` of 0 (the common default) means "always revalidate on read", while a large value means "trust the cache for a while". Missing data is the most stale of all.',
    skills: ['caching'],
  }),
  drill({
    slug: 'cache-decision', title: 'Fetch, serve, or serve and revalidate',
    prompt: 'Export `cacheDecision(entry, now, staleTime)`. Return `"fetch"` when there is no entry or the entry has no `data` property (for example after a failed first request), `"fresh"` when `now - updatedAt < staleTime`, and `"stale-revalidate"` otherwise.',
    fn: 'cacheDecision', params: 'entry, now, staleTime',
    sol: code`
      export function cacheDecision(entry, now, staleTime) {
        if (!entry || !('data' in entry)) return 'fetch';
        if (now - entry.updatedAt < staleTime) return 'fresh';
        return 'stale-revalidate';
      }`,
    cases: [
      [[null, 0, 1000], 'fetch'],
      [[{ error: 'timeout' }, 50, 1000], 'fetch'],
      [[{ data: [], updatedAt: 100 }, 600, 1000], 'fresh'],
      [[{ data: [], updatedAt: 100 }, 1100, 1000], 'stale-revalidate'],
      [[{ data: null, updatedAt: 0 }, 10, 1000], 'fresh'],
    ],
    hints: ['`null` is valid data (a user with no avatar); check with `in`, not truthiness.', "Return `'fetch'` for a missing entry or `!('data' in entry)`, then `'fresh'` when `now - entry.updatedAt < staleTime`, and `'stale'` otherwise."],
    why: 'These three outcomes drive the UI: a spinner, instant data, or instant data with a quiet background refresh. Checking for the `data` property rather than truthiness keeps legitimate empty results like `[]` or `null` from triggering a spinner.',
    skills: ['caching'],
  }),
  drill({
    slug: 'query-status', title: 'Status versus fetching',
    prompt: [
      'Export `queryStatus(entry)`. `entry` may have `data`, `error` (a message), and always has `fetching` (boolean).',
      'Return `{ status, isLoading, isRefetching }`: `status` is `"success"` if `entry` has a `data` property, else `"error"` if it has `error`, else `"pending"`. `isLoading` is `fetching` while pending. `isRefetching` is `fetching` while not pending.',
    ].join('\n\n'),
    fn: 'queryStatus', params: 'entry',
    sol: code`
      export function queryStatus(entry) {
        const status = 'data' in entry ? 'success' : 'error' in entry ? 'error' : 'pending';
        return { status, isLoading: entry.fetching && status === 'pending', isRefetching: entry.fetching && status !== 'pending' };
      }`,
    cases: [
      [[{ fetching: true }], { status: 'pending', isLoading: true, isRefetching: false }],
      [[{ data: [1], fetching: false }], { status: 'success', isLoading: false, isRefetching: false }],
      [[{ data: [1], fetching: true }], { status: 'success', isLoading: false, isRefetching: true }],
      [[{ error: 'boom', fetching: true }], { status: 'error', isLoading: false, isRefetching: true }],
      [[{ data: [1], error: 'boom', fetching: false }], { status: 'success', isLoading: false, isRefetching: false }],
    ],
    hints: ['Work out `status` first; the two flags follow from it and `fetching`.', "`isLoading` is `fetching` while the status is pending; `isRefetching` is `fetching` in any other status. Use `'data' in entry`, so `null` data still counts as success."],
    why: 'Separating "do we have data" from "is a request in flight" is what lets a screen keep showing data during a background refetch with only a small indicator. Data wins over an error, because a failed refetch should not hide data the user can still use.',
    skills: ['state-management'],
  }),
  tested({
    slug: 'query-cache', title: 'A query cache with staleTime',
    prompt: [
      'Export `createQueryCache({ staleTime, now })`. `now` is a function returning the current time. Use `JSON.stringify(key)` as the cache id (keys in this exercise are built consistently).',
      '- `async fetchQuery(key, fn)`: if a cached entry exists and is fresh (`now() - updatedAt < staleTime`), return its data without calling `fn`. Otherwise await `fn()`, store `{ data, updatedAt: now() }`, and return the data. If `fn` rejects, let the error propagate and cache nothing.',
      '- `getQueryData(key)`: the cached data, or `undefined`.',
    ].join('\n'),
    fn: 'createQueryCache', params: '{ staleTime, now }',
    sol: code`
      export function createQueryCache({ staleTime, now }) {
        const entries = new Map();
        return {
          async fetchQuery(key, fn) {
            const id = JSON.stringify(key);
            const entry = entries.get(id);
            if (entry && now() - entry.updatedAt < staleTime) return entry.data;
            const data = await fn();
            entries.set(id, { data, updatedAt: now() });
            return data;
          },
          getQueryData(key) {
            return entries.get(JSON.stringify(key))?.data;
          },
        };
      }`,
    tests: [
      ['fresh data skips the fetcher', `let t = 0; let calls = 0; const c = mod.createQueryCache({ staleTime: 1000, now: () => t }); const fn = async () => { calls++; return 'v' + calls; };
assert.equal(await c.fetchQuery(['a'], fn), 'v1'); t = 999; assert.equal(await c.fetchQuery(['a'], fn), 'v1'); assert.equal(calls, 1);`],
      ['stale data refetches', `let t = 0; let calls = 0; const c = mod.createQueryCache({ staleTime: 1000, now: () => t }); const fn = async () => ++calls;
await c.fetchQuery(['a'], fn); t = 1000; assert.equal(await c.fetchQuery(['a'], fn), 2); assert.equal(c.getQueryData(['a']), 2);`],
      ['keys are separate', `const c = mod.createQueryCache({ staleTime: 1e9, now: () => 0 }); await c.fetchQuery(['user', 1], async () => 'ada'); await c.fetchQuery(['user', 2], async () => 'lin'); assert.equal(c.getQueryData(['user', 1]), 'ada'); assert.equal(c.getQueryData(['user', 2]), 'lin'); assert.equal(c.getQueryData(['user', 3]), undefined);`],
      ['errors propagate and are not cached', `const c = mod.createQueryCache({ staleTime: 1e9, now: () => 0 }); await assert.rejects(c.fetchQuery(['x'], async () => { throw new Error('down'); }), /down/); assert.equal(c.getQueryData(['x']), undefined); assert.equal(await c.fetchQuery(['x'], async () => 'ok'), 'ok');`],
      ['updatedAt is taken when data arrives', `let t = 0; const c = mod.createQueryCache({ staleTime: 100, now: () => t }); await c.fetchQuery(['a'], async () => { t = 500; return 1; }); t = 550; let calls = 0; await c.fetchQuery(['a'], async () => { calls++; return 2; }); assert.equal(calls, 0);`],
    ],
    hints: ['Store entries in a `Map` keyed by the stringified key.', 'Read `now()` after the `await`, when the data has actually arrived.'],
    why: 'This is the heart of every query library: a map from key to data plus a timestamp. Taking the timestamp when the response arrives (not when the request started) measures the data\'s real age, and refusing to cache failures means the next read simply tries again.',
    skills: ['caching', 'async-control-flow'],
    reviewOf: `${C}/query-cache/swr-cache`,
  }),
  tested({
    slug: 'dedupe-fetch', title: 'Share one request between readers',
    prompt: 'Export `createDeduper()` returning `{ fetch(key, fn), inFlight() }`. While a request for a key (compared with `JSON.stringify`) is in flight, `fetch` returns the **same promise** instead of calling `fn` again. Once it settles (either way), the key is free, so the next `fetch` calls `fn` again. `inFlight()` returns how many keys are currently in flight.',
    fn: 'createDeduper',
    pre: DEFER,
    sol: code`
      export function createDeduper() {
        const pending = new Map();
        return {
          fetch(key, fn) {
            const id = JSON.stringify(key);
            if (pending.has(id)) return pending.get(id);
            const p = Promise.resolve().then(fn).finally(() => pending.delete(id));
            pending.set(id, p);
            return p;
          },
          inFlight: () => pending.size,
        };
      }`,
    tests: [
      ['concurrent reads share one request', `const d = mod.createDeduper(); const gate = defer(); let calls = 0; const fn = () => { calls++; return gate.promise; };
const p1 = d.fetch(['todos'], fn); const p2 = d.fetch(['todos'], fn); assert.strictEqual(p1, p2); assert.equal(d.inFlight(), 1); gate.resolve([1]); assert.deepStrictEqual(await p2, [1]); await tick(); assert.equal(calls, 1);`],
      ['after settling, a new request is made', `const d = mod.createDeduper(); let calls = 0; const fn = async () => ++calls; await d.fetch(['a'], fn); await tick(); assert.equal(await d.fetch(['a'], fn), 2); assert.equal(d.inFlight(), 0);`],
      ['failures free the key too', `const d = mod.createDeduper(); await assert.rejects(d.fetch(['a'], async () => { throw new Error('x'); }), /x/); await tick(); assert.equal(d.inFlight(), 0); assert.equal(await d.fetch(['a'], async () => 'ok'), 'ok');`],
      ['different keys do not share', `const d = mod.createDeduper(); const g = defer(); const p1 = d.fetch(['a'], () => g.promise); const p2 = d.fetch(['b'], async () => 'b'); assert.notStrictEqual(p1, p2); assert.equal(d.inFlight(), 2); g.resolve(1); await p1; await p2; await tick(); assert.equal(d.inFlight(), 0);`],
    ],
    hints: ['Keep a `Map` from key id to the pending promise.', 'Remove the entry in `.finally(...)`.'],
    why: 'Ten components mounting at once should cause one request, not ten. Sharing the in-flight promise does that, and clearing it on settle (success or failure) means deduplication never turns into stale caching or a stuck error.',
    skills: ['async-control-flow', 'caching'],
  }),
  parsonsEx({
    slug: 'parsons-swr-read', title: 'Serve stale, then revalidate',
    prompt: 'Arrange the lines into `read(key)`: return fresh data directly, return stale data while starting a background refetch, and fetch when there is no data.',
    lines: [
      'function read(key) {',
      '  const entry = cache.get(key);',
      "  if (!entry) return { status: 'loading', promise: refetch(key) };",
      '  if (now() - entry.updatedAt < staleTime) return { status: \'fresh\', data: entry.data };',
      '  refetch(key);',
      "  return { status: 'stale', data: entry.data };",
      '}',
    ],
    distractors: ['  await refetch(key);'],
    hints: ['The stale branch must not wait for the network.'],
    explanation: 'Missing data must be fetched, fresh data is returned as is, and stale data is returned immediately after kicking off a refetch whose result will notify subscribers later. Awaiting the refetch (the distractor) would turn SWR back into a spinner.',
    skills: ['caching'],
  }),
  spotEx({
    slug: 'spot-unstable-hash', title: 'Two requests for the same page',
    prompt: 'The product list and the pager both request page 2 with the same filters, yet the network panel shows two identical requests and the cache holds two entries. The list builds `{ page: 2, sort: "price" }`, the pager builds `{ sort: "price", page: 2 }`. Click the buggy line.',
    code: code`
      const cache = new Map();
      function cacheId(key) {
        return JSON.stringify(key);
      }
      async function fetchQuery(key, fn) {
        const id = cacheId(key);
        if (cache.has(id)) return cache.get(id);
        const data = await fn();
        cache.set(id, data);
        return data;
      }`,
    bugLines: [3],
    hints: ['Do both keys stringify to the same text?'],
    explanation: 'Plain `JSON.stringify` keeps property insertion order, so the two equivalent keys produce different strings and therefore different cache ids. The hash must sort object keys (at every depth) so equal content always produces the same id.',
    skills: ['debugging', 'caching'],
  }),
  fillEx({
    slug: 'fill-freshness', title: 'Fresh or stale?',
    prompt: 'Complete the read so fresh data is served from the cache and stale data is served while a refetch starts.',
    template: 'const age = now() - entry.___;\nif (age ___ staleTime) {\n  return entry.data;            // fresh\n}\nrevalidate(key);                // background, not awaited\nreturn entry.___;               // stale but still useful',
    blanks: [['updatedAt'], ['<'], ['data']],
    hints: ['Data is fresh while its age is below the threshold.'],
    explanation: 'Age is the time since the data arrived. While it is below `staleTime` the data is fresh; at or above it the cache still returns the data but starts a background revalidation.',
    skills: ['caching'],
  }),
  tested({
    slug: 'swr-cache', title: 'Challenge: a stale-while-revalidate cache', difficulty: 3,
    prompt: [
      'Export `createSWRCache({ staleTime, now })`. Keys are compared with `JSON.stringify`.',
      '- `read(key, fetcher)` is **synchronous** and returns `{ status, data }`:',
      '  - no data yet: start a fetch, return `{ status: "loading", data: undefined }`;',
      '  - fresh data (`now() - updatedAt < staleTime`): return `{ status: "fresh", data }` and do not fetch;',
      '  - stale data: start a background fetch, return `{ status: "stale", data }`.',
      '- Call `fetcher()` right away (synchronously) when a fetch starts. Only one fetch per key may be in flight; extra reads while one is in flight do not start another.',
      '- When a fetch succeeds, store the data with `updatedAt: now()`, clear any error, and call every subscriber of that key with the new data.',
      '- When a fetch fails, keep any old data, record the error message (`getError(key)`), and do not throw or leave an unhandled rejection.',
      '- `subscribe(key, cb)` returns an unsubscribe function. `getError(key)` returns the last error message or `null`.',
    ].join('\n'),
    fn: 'createSWRCache', params: '{ staleTime, now }',
    pre: DEFER,
    sol: code`
      export function createSWRCache({ staleTime, now }) {
        const entries = new Map();
        const inflight = new Set();
        const subs = new Map();
        const errors = new Map();
        const start = (id, fetcher) => {
          if (inflight.has(id)) return;
          inflight.add(id);
          let request;
          try { request = Promise.resolve(fetcher()); } catch (err) { request = Promise.reject(err); }
          request
            .then(
              (data) => {
                entries.set(id, { data, updatedAt: now() });
                errors.delete(id);
                for (const cb of [...(subs.get(id) ?? [])]) cb(data);
              },
              (err) => { errors.set(id, err.message); },
            )
            .finally(() => inflight.delete(id));
        };
        return {
          read(key, fetcher) {
            const id = JSON.stringify(key);
            const entry = entries.get(id);
            if (!entry) { start(id, fetcher); return { status: 'loading', data: undefined }; }
            if (now() - entry.updatedAt < staleTime) return { status: 'fresh', data: entry.data };
            start(id, fetcher);
            return { status: 'stale', data: entry.data };
          },
          subscribe(key, cb) {
            const id = JSON.stringify(key);
            if (!subs.has(id)) subs.set(id, new Set());
            subs.get(id).add(cb);
            return () => subs.get(id).delete(cb);
          },
          getError: (key) => errors.get(JSON.stringify(key)) ?? null,
        };
      }`,
    tests: [
      ['loading, then fresh', `let t = 0; const c = mod.createSWRCache({ staleTime: 1000, now: () => t }); const g = defer(); let calls = 0; const f = () => { calls++; return g.promise; };
assert.deepStrictEqual(c.read(['u'], f), { status: 'loading', data: undefined }); c.read(['u'], f); g.resolve('ada'); await tick(); await tick();
assert.equal(calls, 1); t = 500; assert.deepStrictEqual(c.read(['u'], f), { status: 'fresh', data: 'ada' }); await tick(); assert.equal(calls, 1);`],
      ['stale data is returned and revalidated in the background', `let t = 0; const c = mod.createSWRCache({ staleTime: 1000, now: () => t }); let n = 0; const f = async () => 'v' + ++n; const seen = []; c.subscribe(['u'], (d) => seen.push(d));
c.read(['u'], f); await tick(); await tick(); t = 2000; assert.deepStrictEqual(c.read(['u'], f), { status: 'stale', data: 'v1' }); await tick(); await tick();
assert.deepStrictEqual(seen, ['v1', 'v2']); assert.deepStrictEqual(c.read(['u'], f), { status: 'fresh', data: 'v2' });`],
      ['one fetch in flight per key', `let t = 0; const c = mod.createSWRCache({ staleTime: 0, now: () => t }); let calls = 0; const g = defer(); const f = () => { calls++; return g.promise; };
c.read(['k'], f); c.read(['k'], f); c.read(['k'], f); assert.equal(calls, 1); g.resolve(1); await tick(); await tick(); c.read(['k'], f); assert.equal(calls, 2);`],
      ['failures keep old data and record the error', `let t = 0; const c = mod.createSWRCache({ staleTime: 10, now: () => t }); let fail = false; const f = async () => { if (fail) throw new Error('offline'); return 'ok'; };
c.read(['k'], f); await tick(); await tick(); fail = true; t = 100; assert.deepStrictEqual(c.read(['k'], f), { status: 'stale', data: 'ok' }); await tick(); await tick();
assert.equal(c.getError(['k']), 'offline'); assert.equal(c.read(['k'], async () => 'back').data, 'ok'); await tick(); await tick(); assert.equal(c.getError(['k']), null); assert.equal(c.read(['k'], f).data, 'back');`],
      ['unsubscribe stops updates', `const c = mod.createSWRCache({ staleTime: 0, now: () => 0 }); let calls = 0; const off = c.subscribe(['k'], () => calls++); off(); c.read(['k'], async () => 1); await tick(); await tick(); assert.equal(calls, 0); assert.equal(c.getError(['k']), null);`],
    ],
    hints: ['Keep separate maps for entries, in-flight keys, subscribers, and errors.', 'A helper `start(id, fetcher)` can check and mark in-flight, then attach success and failure handlers.', 'Handle the rejection inside the helper so nothing is left unhandled.'],
    why: 'This is stale-while-revalidate end to end: reads never block on the network once data exists, background fetches are deduplicated, and results flow to subscribers. Keeping old data on failure matters in practice: a flaky connection should not blank a screen the user is reading.',
    skills: ['caching', 'async-control-flow'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const invalidation = lesson('invalidation', 'Invalidation, Refetching and Garbage Collection', `
## Knowing when cached data is wrong

\`staleTime\` handles data getting old by itself. **Invalidation** handles the cases where *you* know the data changed, usually right after a mutation:

\`\`\`js
await api.createTodo({ title: 'Buy milk' });
queryClient.invalidateQueries(['todos']);   // every query whose key starts with ['todos']
\`\`\`

Invalidation does two things:

1. **Marks** every matching entry stale, regardless of its age.
2. **Refetches** the ones that are currently **active** (have at least one observer, meaning something on screen uses them). Inactive entries just wait; they will refetch the next time someone reads them.

### Prefix matching

Keys are hierarchical, so invalidation matches by **prefix**. \`['todos']\` matches \`['todos']\`, \`['todos', { page: 2 }]\`, and \`['todos', 'detail', 5]\`, but not \`['users']\`. When a filter element is an object, it matches query objects that contain the same properties: \`['todos', { done: true }]\` matches \`['todos', { done: true, page: 3 }]\`.

### Worked example: designing keys for invalidation

\`\`\`js
['todos', 'list', { page: 1 }]
['todos', 'list', { page: 2 }]
['todos', 'detail', 7]
['users', 'detail', 3]
\`\`\`

- After creating a todo: invalidate \`['todos', 'list']\`. Every page refetches, but cached details stay.
- After editing todo 7: invalidate \`['todos']\`, since both the lists and the detail may show it.
- Users are untouched in both cases.

### Garbage collection and refetch triggers

Entries with no observers are kept for a while (\`gcTime\`, often 5 minutes) so navigating back is instant, then removed. Caches also refetch **active, stale** queries when the window regains focus or the network reconnects, because the user has likely been away.

### Common mistakes

- Invalidating with an exact key, missing the paginated and filtered variants.
- Refetching every matching query, including ones no screen shows.
- Keys that put the variable part first (\`[page, 'todos']\`), which makes prefix invalidation impossible.
- Garbage-collecting entries that still have observers.
`, [
  quiz({
    slug: 'quiz-invalidate-after-create',
    prompt: 'The app caches `["todos", "list", { page: 1 }]`, `["todos", "list", { page: 2 }]`, and `["todos", "detail", 4]`. A new todo is created. Which filter refetches every list page without touching details?',
    options: ['`["todos", "list"]`', '`["todos", "list", { page: 1 }]`', '`["todos"]`', '`["list"]`'],
    answer: 0,
    hints: ['Invalidation matches key prefixes.'],
    explanation: '`["todos", "list"]` is a prefix of both list keys and not of the detail key. Matching only page 1 would leave page 2 stale, `["todos"]` would also refetch details, and `["list"]` matches nothing because prefixes start at the first element.',
  }),
  outputEx({
    slug: 'output-prefix-match',
    prompt: 'A simple prefix matcher compares key elements by their JSON text. Predict the output.',
    code: code`
      const matches = (key, filter) =>
        filter.every((part, i) => JSON.stringify(part) === JSON.stringify(key[i]));
      const keys = [['todos'], ['todos', { page: 2 }], ['todos', 'detail', 7], ['users', 1]];
      console.log(keys.filter((k) => matches(k, ['todos'])).length);
      console.log(keys.filter((k) => matches(k, ['todos', 'detail'])).length);
      console.log(keys.filter((k) => matches(k, [])).length);
      console.log(matches(['todos', { page: 2, done: false }], ['todos', { page: 2 }]));`,
    hints: ['An empty filter has nothing to fail.', 'Comparing objects by JSON text needs all properties to match.'],
    explanation: 'Three keys start with `"todos"`, one starts with `"todos", "detail"`, and the empty filter matches all four because `every` on an empty array is true. The last line is `false`: whole-object JSON comparison cannot express "contains these properties", which is why real matchers compare objects partially.',
  }),
  stepsEx({
    slug: 'worked-invalidate',
    title: 'Invalidating after a mutation',
    prompt: 'The cache holds `["todos", { done: false }]` (shown on screen), `["todos", { done: true }]` (not shown), and `["user", 1]` (shown). The user completes a todo.',
    steps: [
      { text: 'Completing a todo changes both todo lists, so call `invalidateQueries(["todos"])`. First, find the matching entries.',
        question: 'Which entries match the filter `["todos"]`?', options: ['Only `["todos", { done: false }]`', 'Both todo entries', 'All three entries'], answer: 1 },
      { text: 'Both todo keys start with `"todos"`; `["user", 1]` does not. Both matches are marked **stale**.',
        question: 'Which of them should be refetched right now?', options: ['Both', 'Only the one shown on screen', 'Neither, wait for staleTime to pass'], answer: 1 },
      { text: 'Only `["todos", { done: false }]` has observers, so only it refetches immediately. The done list stays stale in the cache.',
        question: 'What happens when the user later opens the "done" tab?', options: ['It shows stale data and refetches because it is marked stale', 'It shows an empty list', 'It never refetches until gcTime passes and the entry is collected'], answer: 0 },
      { text: 'Reading a stale entry triggers stale-while-revalidate, so the done list refreshes the moment it is needed. Nothing was fetched that nobody looked at.' },
    ],
    hints: ['Marking and refetching are separate steps.'],
    explanation: 'Mark everything that might be wrong, refetch only what is visible. That keeps the screen correct without paying for requests nobody will see.',
  }),
  drill({
    slug: 'matches-key', title: 'Prefix matching with partial objects',
    prompt: [
      'Export `matchesKey(queryKey, filter)`. Return `true` if `filter` is a prefix of `queryKey`, comparing element by element:',
      '- if the filter element is a plain object, the query element must be a plain object containing every filter property with an equal value (compare those values with `JSON.stringify`);',
      '- otherwise the elements must be `===`.',
      'An empty filter matches everything; a filter longer than the key never matches.',
    ].join('\n'),
    fn: 'matchesKey', params: 'queryKey, filter',
    sol: code`
      const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
      export function matchesKey(queryKey, filter) {
        if (filter.length > queryKey.length) return false;
        return filter.every((part, i) => {
          const q = queryKey[i];
          if (isObj(part)) return isObj(q) && Object.keys(part).every((k) => k in q && JSON.stringify(q[k]) === JSON.stringify(part[k]));
          return part === q;
        });
      }`,
    cases: [
      [[['todos', { page: 2 }], ['todos']], true],
      [[['todos', { page: 2, done: true }], ['todos', { done: true }]], true],
      [[['todos', { page: 2, done: false }], ['todos', { done: true }]], false],
      [[['users', 1], ['todos']], false],
      [[['todos'], ['todos', 'list']], false],
      [[['anything'], []], true],
      [[['todos', 'detail', 7], ['todos', 'detail', 7]], true],
      [[['todos', 'detail'], ['todos', { done: true }]], false],
    ],
    hints: ['Use `every` over the filter elements with their index.', 'For objects, check each filter property in the query object.'],
    why: 'Prefix matching is what makes hierarchical keys useful: one call invalidates every page and every filter variant of a list. Partial object matching lets you target, say, only the "done" variants without listing every page.',
    skills: ['caching'],
  }),
  drill({
    slug: 'invalidate-entries', title: 'Mark matching entries stale', difficulty: 1,
    prompt: 'Export `invalidateEntries(entries, prefix)`. `entries` is an array of `{ key, stale }` where keys are arrays of primitives. Return a new array where entries whose key starts with every element of `prefix` (by `===`) are copied with `stale: true`; other entries are returned as they are.',
    fn: 'invalidateEntries', params: 'entries, prefix',
    sol: code`
      export function invalidateEntries(entries, prefix) {
        return entries.map((e) => (prefix.every((p, i) => e.key[i] === p) ? { ...e, stale: true } : e));
      }`,
    cases: [
      [[[{ key: ['todos', 1], stale: false }, { key: ['users', 1], stale: false }], ['todos']], [{ key: ['todos', 1], stale: true }, { key: ['users', 1], stale: false }]],
      [[[{ key: ['todos', 'list', 1], stale: false }, { key: ['todos', 'detail', 1], stale: false }], ['todos', 'list']], [{ key: ['todos', 'list', 1], stale: true }, { key: ['todos', 'detail', 1], stale: false }]],
      [[[{ key: ['a'], stale: false }], []], [{ key: ['a'], stale: true }]],
      [[[], ['x']], []],
    ],
    hints: ['`prefix.every((p, i) => key[i] === p)` is the prefix check.'],
    why: 'Marking is cheap and safe: it costs no requests, and it guarantees the next read revalidates. Returning new objects only for changed entries keeps the update immutable and lets observers of untouched entries stay quiet.',
    skills: ['caching', 'immutability'],
  }),
  drill({
    slug: 'gc-collect', title: 'Garbage-collect unused entries',
    prompt: 'Export `gcCollect(entries, now, gcTime)`. Each entry is `{ key, observers, lastUsedAt }`. Keep an entry if it has observers, or if `now - lastUsedAt < gcTime`. Return the kept entries\' keys in their original order.',
    fn: 'gcCollect', params: 'entries, now, gcTime',
    sol: code`
      export function gcCollect(entries, now, gcTime) {
        return entries.filter((e) => e.observers > 0 || now - e.lastUsedAt < gcTime).map((e) => e.key);
      }`,
    cases: [
      [[[{ key: 'a', observers: 1, lastUsedAt: 0 }, { key: 'b', observers: 0, lastUsedAt: 0 }, { key: 'c', observers: 0, lastUsedAt: 900 }], 1000, 300], ['a', 'c']],
      [[[{ key: 'x', observers: 0, lastUsedAt: 700 }], 1000, 300], []],
      [[[], 0, 100], []],
      [[[{ key: 'old-but-shown', observers: 2, lastUsedAt: -1e9 }], 1000, 1], ['old-but-shown']],
    ],
    hints: ['Observers always win; age only matters for unobserved entries.', "`entries.filter((e) => e.observers > 0 || now - e.lastUsedAt < gcTime).map((e) => e.key)` keeps the original order."],
    why: 'Keeping unobserved data for a while makes Back navigation instant, while removing it eventually keeps memory bounded. An entry with observers is on screen, so it must never be collected no matter how old it is.',
    skills: ['caching'],
  }),
  drill({
    slug: 'focus-refetch', title: 'What to refetch on window focus',
    prompt: 'Export `focusRefetchList(entries, now, staleTime)`. Each entry is `{ key, observers, updatedAt, invalidated }`. Return the keys of entries that have at least one observer **and** are either invalidated or stale (`now - updatedAt >= staleTime`), in their original order.',
    fn: 'focusRefetchList', params: 'entries, now, staleTime',
    sol: code`
      export function focusRefetchList(entries, now, staleTime) {
        return entries
          .filter((e) => e.observers > 0 && (e.invalidated || now - e.updatedAt >= staleTime))
          .map((e) => e.key);
      }`,
    cases: [
      [[[{ key: 'feed', observers: 1, updatedAt: 0, invalidated: false }, { key: 'me', observers: 1, updatedAt: 900, invalidated: false }, { key: 'old', observers: 0, updatedAt: 0, invalidated: true }], 1000, 500], ['feed']],
      [[[{ key: 'me', observers: 3, updatedAt: 990, invalidated: true }], 1000, 500], ['me']],
      [[[{ key: 'a', observers: 1, updatedAt: 500, invalidated: false }], 1000, 500], ['a']],
      [[[], 0, 0], []],
    ],
    hints: ['Two conditions must both hold: active, and in need of a refresh.', "Keep `e.key` when `e.observers > 0 && (e.invalidated || now - e.updatedAt >= staleTime)`, in input order."],
    why: 'When a user returns to a tab after a while, the visible data is the most likely to be out of date and the most important to fix. Fresh queries and invisible ones are skipped, so returning to the tab does not cause a burst of pointless requests.',
    skills: ['caching'],
  }),
  drill({
    slug: 'resolve-options', title: 'Per-key query options',
    prompt: 'Export `resolveOptions(rules, key)`. Start from `{ staleTime: 0, gcTime: 300000, retry: 3 }`. `rules` is an array of `{ prefix, options }` (prefixes are arrays of primitives). Apply the options of every rule whose prefix matches `key`, **shorter prefixes first**, so longer (more specific) prefixes override. Rules with equal prefix length apply in array order.',
    fn: 'resolveOptions', params: 'rules, key',
    sol: code`
      export function resolveOptions(rules, key) {
        const matching = rules
          .map((r, i) => ({ ...r, i }))
          .filter((r) => r.prefix.length <= key.length && r.prefix.every((p, j) => key[j] === p))
          .sort((a, b) => a.prefix.length - b.prefix.length || a.i - b.i);
        return matching.reduce((acc, r) => ({ ...acc, ...r.options }), { staleTime: 0, gcTime: 300000, retry: 3 });
      }`,
    cases: [
      [[[{ prefix: ['todos'], options: { staleTime: 30000 } }], ['todos', 1]], { staleTime: 30000, gcTime: 300000, retry: 3 }],
      [[[{ prefix: ['todos', 'detail'], options: { staleTime: 5000 } }, { prefix: ['todos'], options: { staleTime: 30000, retry: 1 } }], ['todos', 'detail', 9]], { staleTime: 5000, gcTime: 300000, retry: 1 }],
      [[[{ prefix: ['users'], options: { retry: 0 } }], ['todos']], { staleTime: 0, gcTime: 300000, retry: 3 }],
      [[[{ prefix: [], options: { gcTime: 60000 } }, { prefix: ['a'], options: { gcTime: 1 } }, { prefix: ['a'], options: { gcTime: 2 } }], ['a']], { staleTime: 0, gcTime: 2, retry: 3 }],
    ],
    hints: ['Filter the matching rules, sort by prefix length (keeping array order for ties), then merge.', 'Remember each rule\'s original index for the tie-break.'],
    why: 'Different data ages differently: a country list can be trusted for hours, a chat feed for seconds. Configuring by key prefix, with specific rules overriding general ones, keeps those decisions in one table instead of scattered through components.',
    skills: ['caching'],
  }),
  tested({
    slug: 'query-client', title: 'Invalidate and refetch active queries',
    prompt: [
      'Export `createQueryClient()`. Keys are arrays of primitives; use `JSON.stringify(key)` as the id. The client returns:',
      '- `async fetchQuery(key, fn)`: awaits `fn()`, stores `{ data, fn, stale: false }` for the key, returns the data;',
      '- `getQueryData(key)` and `isStale(key)` (`true` for unknown keys);',
      '- `observe(key)`: adds an observer, returns a function that removes it;',
      '- `async invalidateQueries(prefix)`: marks every entry whose key starts with `prefix` as stale, then refetches (with its stored `fn`) each matching entry that has at least one observer, waiting for all of those refetches. After a refetch the entry is fresh with the new data.',
    ].join('\n'),
    fn: 'createQueryClient',
    sol: code`
      export function createQueryClient() {
        const entries = new Map();
        const observers = new Map();
        const run = async (key, fn) => {
          const data = await fn();
          entries.set(JSON.stringify(key), { key, data, fn, stale: false });
          return data;
        };
        return {
          fetchQuery: run,
          getQueryData: (key) => entries.get(JSON.stringify(key))?.data,
          isStale: (key) => entries.get(JSON.stringify(key))?.stale ?? true,
          observe(key) {
            const id = JSON.stringify(key);
            observers.set(id, (observers.get(id) ?? 0) + 1);
            let active = true;
            return () => { if (active) { active = false; observers.set(id, observers.get(id) - 1); } };
          },
          async invalidateQueries(prefix) {
            const jobs = [];
            for (const [id, entry] of entries) {
              if (!prefix.every((p, i) => entry.key[i] === p)) continue;
              entry.stale = true;
              if ((observers.get(id) ?? 0) > 0) jobs.push(run(entry.key, entry.fn));
            }
            await Promise.all(jobs);
          },
        };
      }`,
    tests: [
      ['fetch, read, and invalidate', `const qc = mod.createQueryClient(); let n = 0; await qc.fetchQuery(['todos', 1], async () => ++n); assert.equal(qc.getQueryData(['todos', 1]), 1); assert.equal(qc.isStale(['todos', 1]), false);
await qc.invalidateQueries(['todos']); assert.equal(qc.isStale(['todos', 1]), true); assert.equal(n, 1);`],
      ['active matches refetch, inactive ones only go stale', `const qc = mod.createQueryClient(); const calls = []; const f = (name) => async () => { calls.push(name); return name + calls.length; };
await qc.fetchQuery(['todos', 'a'], f('a')); await qc.fetchQuery(['todos', 'b'], f('b')); await qc.fetchQuery(['users', 1], f('u')); qc.observe(['todos', 'a']); qc.observe(['users', 1]);
calls.length = 0; await qc.invalidateQueries(['todos']); assert.deepStrictEqual(calls, ['a']); assert.equal(qc.isStale(['todos', 'a']), false); assert.equal(qc.getQueryData(['todos', 'a']), 'a1'); assert.equal(qc.isStale(['todos', 'b']), true); assert.equal(qc.isStale(['users', 1]), false);`],
      ['removing an observer makes a query inactive', `const qc = mod.createQueryClient(); let n = 0; await qc.fetchQuery(['k'], async () => ++n); const off = qc.observe(['k']); off(); off(); await qc.invalidateQueries(['k']); assert.equal(n, 1); const off1 = qc.observe(['k']); qc.observe(['k']); off1(); await qc.invalidateQueries([]); assert.equal(n, 2);`],
      ['unknown keys are stale', `const qc = mod.createQueryClient(); assert.equal(qc.isStale(['nope']), true); assert.equal(qc.getQueryData(['nope']), undefined); await qc.invalidateQueries(['nope']);`],
    ],
    hints: ['Store the key itself in the entry so you can prefix-match it later.', 'Count observers per id; make the returned remover safe to call twice.', 'Collect refetch promises and `await Promise.all(...)`.'],
    why: 'This is the invalidation contract real query clients follow: mark broadly, refetch narrowly. Keeping the fetcher with the entry is what lets the cache refetch on its own, without the component that created the query being involved.',
    skills: ['caching', 'async-control-flow'],
    reviewOf: `${C}/invalidation/race-safe-cache`,
  }),
  parsonsEx({
    slug: 'parsons-mutate-invalidate', title: 'Save, then invalidate',
    prompt: 'Arrange the lines into `renameProject`, which saves the new name and then makes every cached project query refetch.',
    lines: [
      'async function renameProject(client, api, id, name) {',
      '  const saved = await api.updateProject(id, { name });',
      "  await client.invalidateQueries(['projects']);",
      '  return saved;',
      '}',
    ],
    distractors: ["  client.invalidateQueries(['projects', id, { name }]);"],
    hints: ['Invalidate after the server has confirmed the change.', 'Which filter reaches both the list and the detail?'],
    explanation: 'The server write must finish before invalidation, or the refetch could return the old name. Invalidating the `["projects"]` prefix refreshes lists and details alike. The distractor uses a key nobody caches, so it would match nothing.',
    skills: ['caching', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-exact-invalidate', title: 'Page 2 never refreshes',
    prompt: 'After deleting a todo, `invalidate(["todos"])` refreshes nothing: the list cached as `["todos", { page: 1 }]` and `["todos", { page: 2 }]` keeps showing the deleted todo. Click the buggy line.',
    code: code`
      function invalidate(cache, filter) {
        for (const entry of cache.values()) {
          const hit = JSON.stringify(entry.key) === JSON.stringify(filter);
          if (hit) {
            entry.stale = true;
            if (entry.observers > 0) entry.refetch();
          }
        }
      }`,
    bugLines: [3],
    hints: ['Is this an exact match or a prefix match?'],
    explanation: 'Line 3 only matches keys exactly equal to the filter, so `["todos"]` never matches the paginated keys. Invalidation needs a prefix match: `filter.every((part, i) => sameElement(part, entry.key[i]))`.',
    skills: ['debugging', 'caching'],
  }),
  matchEx({
    slug: 'match-query-options', title: 'Query options',
    pairs: [
      ['`staleTime`', 'How long data counts as fresh'],
      ['`gcTime`', 'How long unused data stays in memory'],
      ['`invalidateQueries(prefix)`', 'Marks matches stale and refetches active ones'],
      ['Observer count', 'Whether something on screen uses the query'],
      ['Refetch on window focus', 'Refreshes active stale data when the user returns'],
    ],
    hints: ['Freshness and memory lifetime are different clocks.'],
    explanation: '`staleTime` decides when to revalidate, `gcTime` decides when to forget unused data, observers decide what is active, and invalidation plus focus refetching are the triggers that refresh active data.',
  }),
  tested({
    slug: 'race-safe-cache', title: 'Challenge: ignore outdated responses', difficulty: 3,
    prompt: [
      'Export `createRaceSafeCache()`. Keys are compared with `JSON.stringify`. Each key has a version number that increases on every `fetch` and every `setQueryData`.',
      '- `async fetch(key, fn)`: bump the version, remember it, await `fn()`. If the key\'s version is still the one you remembered, store the result and return it. If something newer happened meanwhile, discard the result and return the currently stored data instead.',
      '- If `fn` rejects and the request is still the latest, rethrow. If it is outdated, ignore the error and return the currently stored data.',
      '- `setQueryData(key, data)`: bump the version and store `data` (a manual write beats any older in-flight fetch).',
      '- `getQueryData(key)`: the stored data or `undefined`.',
    ].join('\n'),
    fn: 'createRaceSafeCache',
    pre: DEFER,
    sol: code`
      export function createRaceSafeCache() {
        const data = new Map();
        const versions = new Map();
        const bump = (id) => { const v = (versions.get(id) ?? 0) + 1; versions.set(id, v); return v; };
        return {
          async fetch(key, fn) {
            const id = JSON.stringify(key);
            const mine = bump(id);
            try {
              const result = await fn();
              if (versions.get(id) !== mine) return data.get(id);
              data.set(id, result);
              return result;
            } catch (err) {
              if (versions.get(id) !== mine) return data.get(id);
              throw err;
            }
          },
          setQueryData(key, value) {
            const id = JSON.stringify(key);
            bump(id);
            data.set(id, value);
          },
          getQueryData: (key) => data.get(JSON.stringify(key)),
        };
      }`,
    tests: [
      ['a slow old response cannot overwrite a newer one', `const c = mod.createRaceSafeCache(); const slow = defer(); const fast = defer();
const p1 = c.fetch(['search'], () => slow.promise); const p2 = c.fetch(['search'], () => fast.promise);
fast.resolve('new'); assert.equal(await p2, 'new'); slow.resolve('old'); assert.equal(await p1, 'new'); assert.equal(c.getQueryData(['search']), 'new');`],
      ['a manual write beats an in-flight fetch', `const c = mod.createRaceSafeCache(); const g = defer(); const p = c.fetch(['todo', 1], () => g.promise); c.setQueryData(['todo', 1], { title: 'optimistic' }); g.resolve({ title: 'server-old' });
assert.deepStrictEqual(await p, { title: 'optimistic' }); assert.deepStrictEqual(c.getQueryData(['todo', 1]), { title: 'optimistic' });`],
      ['latest errors are thrown, outdated errors ignored', `const c = mod.createRaceSafeCache(); await c.fetch(['k'], async () => 'v1'); await assert.rejects(c.fetch(['k'], async () => { throw new Error('down'); }), /down/); assert.equal(c.getQueryData(['k']), 'v1');
const bad = defer(); const p = c.fetch(['k'], () => bad.promise); await c.fetch(['k'], async () => 'v2'); bad.reject(new Error('late failure')); assert.equal(await p, 'v2');`],
      ['keys are independent', `const c = mod.createRaceSafeCache(); const g = defer(); const pa = c.fetch(['a'], () => g.promise); await c.fetch(['b'], async () => 'b'); g.resolve('a'); assert.equal(await pa, 'a'); assert.equal(c.getQueryData(['b']), 'b');`],
    ],
    hints: ['Keep a version counter per key; capture it in a local variable before awaiting.', 'After the await, compare the captured version with the current one.', 'Handle the outdated case the same way for success and failure.'],
    why: 'Responses do not arrive in the order requests were sent. Without a version check, a slow search for "re" can overwrite the results for "react", or a refetch started before an optimistic update can undo it. Comparing a captured version after the await is the general fix for "last write should win" in async code.',
    skills: ['async-control-flow', 'consistency'],
  }),
]);

export default module_('server-cache', 'Server Cache', [queryCache, invalidation]);
