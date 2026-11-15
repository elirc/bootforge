import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Performance & Caching course, practiced through different teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course: hidden loops, indexes, memoization, cache policies, rate control, HTTP caching and cache tiers. **Answer it in your head (or out loud) before you flip.**
Pulling the answer out of memory is the practice. Rereading the lessons feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back in your review queue tomorrow.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *An LRU cache has capacity 2. You run \`set a\`, \`set b\`, \`get a\`, \`set c\`. Which key is evicted?*

1. Commit to an answer first, for example "\`a\`, because it was inserted first".
2. Flip: the answer is \`b\`. The \`get a\` made \`a\` the most recently used key, so \`b\` became the least recently used one.
3. You were wrong, so press **Again**. You just confused LRU with FIFO, and seeing that correction is exactly what makes the difference stick.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Skipping the numbers. Cards about costs and windows (O(n²), 60 s plus 30 s) only help if you actually work out the number.
`, [
  flashcard({ slug: 'card-hidden-loops', front: 'Name four array operations that hide a full scan of the array.', back: '`includes`, `indexOf`, `find` and `filter` (also `some`, `findIndex` and `splice`). Each walks the array from the front, so calling one inside a loop over another array costs n × m.', explanation: 'A method call looks like one step, but its cost is the length of the array it scans. That is how accidental O(n²) code hides.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-reduce-spread', front: 'Why is `items.reduce((acc, x) => [...acc, x], [])` quadratic?', back: 'The spread copies the whole accumulator on every step: 0 + 1 + 2 + ... + (n - 1) copies, about n²/2 in total. Push into one array instead.', explanation: 'The result looks the same as a linear loop, but each step pays for every element collected so far.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-count-ops', front: 'Why does this course measure cost by counting operations instead of timing code?', back: 'Counts are deterministic: the same input always gives the same number, so a test can assert on it. Timers are noisy and depend on the machine.', explanation: 'A counted array (a Proxy that counts reads) turns "is this linear?" into an exact, repeatable check.' }),
  flashcard({ slug: 'card-set-vs-includes', front: 'What does `set.has(x)` cost compared with `array.includes(x)`?', back: '`set.has` is a hash lookup, roughly constant time. `array.includes` scans the array, so it is O(n). Build the Set **once**, outside the loop.', explanation: 'Swapping a scan for a hash lookup is the most common fix for accidental quadratic code.', skills: ['data-transformation'] }),
  flashcard({ slug: 'card-n-plus-one', front: 'What is the N+1 problem?', back: 'Loading a list with one query and then each related record with its own query: 1 + N round trips. Fix it by collecting the unique ids and fetching them in **one** batch.', explanation: 'Each round trip costs milliseconds no matter how small it is, so 51 sequential trips can dominate a page.' }),
  flashcard({ slug: 'card-batch-order', front: 'A batch call `loadUsers([3, 1, 2])` returns rows. Why should you index them by id instead of zipping them by position?', back: 'Databases and APIs do not promise to return rows in request order, and missing ids shorten the list. Build `new Map(rows.map((r) => [r.id, r]))` and look each one up.', explanation: 'Position-based matching silently attaches the wrong record when the order differs.' }),
  flashcard({ slug: 'card-memo-pure', front: 'When is memoizing a function correct?', back: 'Only when it is **pure**: the same inputs always give the same output, and skipping a repeated call skips no side effect. A function that reads the clock, a database or a mutable global returns stale answers once memoized.', explanation: 'Memoization assumes the stored answer is still the right answer. Impure functions break that assumption.', skills: ['memoization'] }),
  flashcard({ slug: 'card-memo-has', front: 'Why does a memoizer check `cache.has(key)` rather than `if (cache.get(key))`?', back: 'A cached result of `0`, `false`, `""` or `undefined` is falsy, so the truthiness check treats it as a miss and recomputes it every time.', explanation: '`has` asks "is there an entry?", which is the real question, independent of what the value is.', skills: ['memoization'] }),
  flashcard({ slug: 'card-join-collision', front: 'Why is `args.join(",")` a poor memo key?', back: 'Different calls collide: `f("a,b")` and `f("a", "b")` both give `"a,b"`, and `f(1)` and `f("1")` both give `"1"`. `JSON.stringify(args)` keeps types and separators apart.', explanation: 'Most memoization bugs are key bugs: two calls that should differ end up sharing one entry.', skills: ['memoization'] }),
  flashcard({ slug: 'card-weakmap', front: 'When would you memoize with a `WeakMap`?', back: 'When the argument is an object and you want to key by its **identity**. A WeakMap entry can be garbage-collected together with its key object, so the cache does not leak.', explanation: 'Objects as keys compare by identity, which is exactly right for "derived data for this object".', skills: ['memoization'] }),
  flashcard({ slug: 'card-cache-promise', front: 'When memoizing an async function, what should you store, and when?', back: 'Store the **promise**, synchronously, as soon as you call `fn`. Callers that arrive while it is still pending get the same promise instead of starting their own request.', explanation: 'Storing the value after `await` leaves a window in which every concurrent caller misses.', skills: ['memoization', 'async-control-flow'] }),
  flashcard({ slug: 'card-reject-evict', front: 'An async memoizer removes a rejected promise from its cache. Why does it check `cache.get(key) === promise` first?', back: 'The entry may already have been invalidated and replaced by a newer request. The identity check makes sure you only delete **your own** entry, not someone else\'s fresh one.', explanation: 'Unconditional deletes in callbacks race with invalidation and refetches.', skills: ['async-control-flow'] }),
  flashcard({ slug: 'card-single-flight', front: 'How does single-flight differ from memoizeAsync?', back: 'Single-flight shares a request only **while it is in flight** and forgets it once it settles, so the next call fetches fresh data. memoizeAsync keeps the result.', explanation: 'Single-flight removes duplicate concurrent work without caching possibly-stale results.', skills: ['async-control-flow'] }),
  flashcard({ slug: 'card-lru-map', front: 'How does a JavaScript `Map` make an LRU cache easy?', back: 'A Map iterates in insertion order. On every use, delete the key and set it again so it moves to the end. The **first** key, `map.keys().next().value`, is then the least recently used one.', explanation: 'Every LRU operation becomes O(1) with no extra linked list.', skills: ['caching'] }),
  flashcard({ slug: 'card-ttl-rule', front: 'In this course, when does a TTL entry stored at time `s` with ttl `T` expire, and where does the time come from?', back: 'When `now() - s >= T`. The time comes from an injected `now` function, never `Date.now()`, so tests can move time forward instantly.', explanation: 'An injected clock makes expiry deterministic and testable without sleeping.', skills: ['caching'] }),
  flashcard({ slug: 'card-sliding-absolute', front: 'What is the difference between absolute and sliding expiry?', back: 'Absolute expiry counts from the **write** and never moves. Sliding expiry restarts the timer on every **read**, so a busy key can live forever.', explanation: 'They are different policies. Extending the TTL on reads when the contract says "from the write" is a common bug.', skills: ['caching'] }),
  flashcard({ slug: 'card-invalidate-order', front: 'With cache-aside, in what order should an update touch the database and the cache?', back: 'Write the database **first**, then delete the cache keys. If you delete first, a concurrent reader can miss, reload the old row and put it back before your write lands.', explanation: 'The source of truth must change before the cache is cleared, or the cache can be refilled with stale data.', skills: ['caching'] }),
  flashcard({ slug: 'card-swr-windows', front: 'With `maxAge` 60 s and stale-while-revalidate 30 s, what happens at ages 30 s, 75 s and 95 s?', back: '30 s: fresh, serve it. 75 s: stale, serve it **and** refresh in the background. 95 s: expired, wait for a fresh load.', explanation: 'SWR gives instant responses during the grace window, and the data catches up one request later.', skills: ['caching'] }),
  flashcard({ slug: 'card-debounce-throttle', front: 'Debounce or throttle: which fires **during** a burst, and which only **after** it?', back: 'Throttle fires during the burst, at most once per interval (scroll, drag). Debounce waits until events stop for `wait` ms, then fires once (search-as-you-type, autosave).', explanation: 'Ask whether the handler should run while events keep coming. If yes, throttle; if only at the end, debounce.', skills: ['rate-limiting'] }),
  flashcard({ slug: 'card-starvation', front: 'What problem does a `maxWait` option solve for a debounce?', back: 'Starvation: under a constant stream of events a plain debounce never fires. `maxWait` forces a call once that much time has passed since the first pending event.', explanation: 'It bounds how long the latest value can sit unhandled.', skills: ['rate-limiting'] }),
  flashcard({ slug: 'card-backpressure', front: 'What is backpressure, and what are the two usual overflow policies for a bounded queue?', back: 'Pushing overload back to the producer instead of buffering forever. **Reject** the new item when every item matters (payments), or **drop the oldest** when only recent data matters (telemetry).', explanation: 'An unbounded queue just converts overload into unlimited latency and memory growth.', skills: ['reliability'] }),
  flashcard({ slug: 'card-304', front: 'What does a correct 304 Not Modified response contain?', back: 'The status 304, validator headers such as the `ETag`, and an **empty body**. The client reuses the copy it already has.', explanation: 'The whole point of a 304 is to avoid resending the body.', skills: ['http-semantics'] }),
  flashcard({ slug: 'card-weak-compare', front: 'Does `If-None-Match: W/"v7"` match a current ETag of `"v7"`?', back: 'Yes. `If-None-Match` uses **weak comparison**, which ignores the `W/` prefix. Writes with `If-Match` need strong comparison instead.', explanation: 'Weak means "semantically equivalent", which is enough to reuse a cached copy for reading.', skills: ['http-semantics'] }),
  flashcard({ slug: 'card-no-cache-no-store', front: 'What is the difference between `Cache-Control: no-cache` and `no-store`?', back: '`no-cache` may be stored but must be revalidated before every use. `no-store` must never be stored anywhere.', explanation: 'The names are misleading. Secrets and one-time pages need `no-store`.', skills: ['http-semantics'] }),
  flashcard({ slug: 'card-vary', front: 'What does `Vary: Accept-Encoding` tell a shared cache?', back: 'The response depends on the request\'s `Accept-Encoding`, so that header\'s value must be part of the cache key. Without it a cache could serve gzip bytes to a client that cannot decode them.', explanation: 'Vary lists the request headers that change the response, which makes them part of the cache key.', skills: ['http-semantics', 'caching'] }),
  flashcard({ slug: 'card-stampede', front: 'What is a cache stampede, and name two fixes from this course.', back: 'A hot key expires and many concurrent requests miss together and all hit the origin. Fixes: **single-flight** (one load per key), **stale-while-revalidate**, probabilistic early refresh, and TTL **jitter** against synchronized expiry.', explanation: 'At scale the danger is not one miss but thousands of simultaneous misses on the same key.', skills: ['system-design', 'caching'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order.
It isolates **program structure**: what must happen first, what belongs inside a block, and where values are returned. In this course order often *is* the lesson: build the index before the loop, store the promise before awaiting, write the database before clearing the cache.

Some problems include **distractors**: plausible lines that do not belong. Leave them out. In this lab the distractors are usually the slow or racy version of a correct line.

### Worked example

Goal: count how many ids in \`a\` are also in \`b\`, in linear time. Scrambled:

\`\`\`js
  return count;
  const inB = new Set(b);
function countShared(a, b) {
  for (const x of a) if (inB.has(x)) count++;
}
  let count = 0;
\`\`\`

Reasoning: the signature comes first and the closing brace last. The Set must exist **before** the loop uses it, and it must be built once, outside the loop. The counter must also exist before the loop increments it. Both declarations come before the \`for\`, and the \`return\` comes after it. If a distractor offered \`if (b.includes(x)) count++\`, you would leave it out: it gives the same answer in O(n × m).

### Common mistakes

- Ignoring indentation. It is a strong hint about nesting.
- Picking the distractor because it "also works". In this course, correct but quadratic or racy still counts as wrong.
- Putting a \`return\` before code that still needs to run.
`, [
  parsonsEx({
    slug: 'parsons-unique-ordered', title: 'Linear de-duplication', difficulty: 1,
    prompt: 'Arrange the lines into `uniqueOrdered(items)`, which removes duplicates, keeps the first occurrence of each value in order, and runs in linear time.',
    lines: ['function uniqueOrdered(items) {', '  const seen = new Set();', '  const out = [];', '  for (const x of items) {', '    if (seen.has(x)) continue;', '    seen.add(x);', '    out.push(x);', '  }', '  return out;', '}'],
    distractors: ['    if (out.includes(x)) continue;'],
    hints: ['Which membership check is a hash lookup, and which is a scan?'],
    explanation: 'The Set answers "seen before?" in roughly constant time, so the loop is linear. Values are added to `seen` and pushed to `out` only the first time they appear, which keeps first-seen order. The distractor gives the same output but rescans `out` on every step, which is O(n²).',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-intersect-ids', title: 'Intersect two id lists', difficulty: 1,
    prompt: 'Arrange the lines into `intersectIds(a, b)`, which returns the elements of `a` that also appear in `b`, in `a`\'s order. Build the lookup structure once.',
    lines: ['function intersectIds(a, b) {', '  const inB = new Set(b);', '  return a.filter((x) => inB.has(x));', '}'],
    distractors: ['  return a.filter((x) => new Set(b).has(x));'],
    hints: ['How many times should the Set be built?'],
    explanation: 'Building `inB` once costs O(m), and each `has` is constant time, so the whole function is O(n + m). The distractor builds a new Set inside the callback, once per element of `a`, which is O(n × m) again.',
    skills: ['data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-batch-authors', title: 'Batch an N+1 lookup',
    prompt: 'Arrange the lines into `loadPostAuthors(posts, loadUsers)`. Call `loadUsers` exactly once with the unique author ids, then attach each author\'s name (or `null`).',
    lines: ['async function loadPostAuthors(posts, loadUsers) {', '  const ids = [...new Set(posts.map((p) => p.authorId))];', '  const users = await loadUsers(ids);', '  const byId = new Map(users.map((u) => [u.id, u]));', '  return posts.map((p) => ({ ...p, author: byId.get(p.authorId)?.name ?? null }));', '}'],
    distractors: ['  const users = await Promise.all(posts.map((p) => loadUsers([p.authorId])));'],
    hints: ['Each line uses the variable defined on the line before it.', 'One round trip, not one per post.'],
    explanation: 'The ids are de-duplicated first, then fetched in one call. The results are indexed by id because a batch may return rows in any order. Finally each post looks up its author in constant time. The distractor is the N+1 pattern in parallel form: still one request per post.',
    skills: ['data-transformation', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-memoize-has', title: 'Memoize with has()',
    prompt: 'Arrange the lines into `memoize(fn)` for one-argument functions. It must also cache falsy results such as `0`, `false` and `undefined`.',
    lines: ['function memoize(fn) {', '  const cache = new Map();', '  return (key) => {', '    if (cache.has(key)) return cache.get(key);', '    const value = fn(key);', '    cache.set(key, value);', '    return value;', '  };', '}'],
    distractors: ['    if (cache.get(key)) return cache.get(key);'],
    hints: ['Which check still recognizes a cached `0`?'],
    explanation: 'The cache lives in the closure, one per wrapper. `has` asks whether an entry exists, so falsy results count as hits. On a miss the value is computed, stored and returned. The distractor treats every falsy cached value as a miss and recomputes it forever.',
    skills: ['memoization', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-memoize-async', title: 'Cache the promise',
    prompt: 'Arrange the lines into `memoizeAsync(fn)`, so that concurrent callers for the same key share one in-flight request.',
    lines: ['function memoizeAsync(fn) {', '  const cache = new Map();', '  return (key) => {', '    if (cache.has(key)) return cache.get(key);', '    const promise = fn(key);', '    cache.set(key, promise);', '    return promise;', '  };', '}'],
    distractors: ['    const value = await fn(key);'],
    hints: ['The cache must be written before the request settles.'],
    explanation: 'The pending promise is stored synchronously, right after `fn` is called, so any later caller gets the same promise and awaits it. The distractor awaits first and stores afterwards, which leaves a window where every concurrent caller misses and starts its own request.',
    skills: ['memoization', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-lru-get', title: 'LRU get on a Map', difficulty: 1,
    prompt: 'Arrange the lines into `lruGet(map, key)`, which returns the value (or `undefined`) and marks the key as most recently used.',
    lines: ['function lruGet(map, key) {', '  if (!map.has(key)) return undefined;', '  const value = map.get(key);', '  map.delete(key);', '  map.set(key, value);', '  return value;', '}'],
    hints: ['You need the value before you delete the key.', 'Deleting and setting again moves the key to the end.'],
    explanation: 'The miss returns early. The value is read before the key is deleted, then the key is set again so it moves to the end of the insertion order, which makes it the most recently used. Without the delete and set, this would be FIFO, not LRU.',
    skills: ['caching'],
  }),
  parsonsEx({
    slug: 'parsons-lru-set', title: 'LRU set with eviction',
    prompt: 'Arrange the lines into `lruSet(map, max, key, value)`. An overwrite counts as a use, and the cache never holds more than `max` keys after the call.',
    lines: ['function lruSet(map, max, key, value) {', '  if (map.has(key)) map.delete(key);', '  map.set(key, value);', '  if (map.size > max) map.delete(map.keys().next().value);', '}'],
    distractors: ['  if (map.size >= max) map.delete(map.keys().next().value);'],
    hints: ['Evict only after inserting, and only if you are actually over capacity.'],
    explanation: 'Deleting an existing key first moves an overwrite to the end. After inserting, the cache evicts the first (least recently used) key only when it is over `max`. The distractor evicts before inserting with `>=`, which throws out a different key even when you are only overwriting an existing one.',
    skills: ['caching'],
  }),
  parsonsEx({
    slug: 'parsons-ttl-get', title: 'TTL get with lazy expiry',
    prompt: 'Arrange the lines into `ttlGet(entries, key, now, ttlMs)`. Entries are `{ value, storedAt }`. An entry is expired once `now() - storedAt >= ttlMs`; expired entries are deleted and treated as missing.',
    lines: ['function ttlGet(entries, key, now, ttlMs) {', '  const entry = entries.get(key);', '  if (!entry) return undefined;', '  if (now() - entry.storedAt >= ttlMs) {', '    entries.delete(key);', '    return undefined;', '  }', '  return entry.value;', '}'],
    hints: ['Check that the entry exists before reading `storedAt`.'],
    explanation: 'The missing case returns first, because reading `storedAt` of `undefined` would throw. The expiry check uses the injected clock and the `>=` boundary from the course contract. Expired entries are removed lazily, at the moment someone touches them, and only fresh entries reach the final return.',
    skills: ['caching'],
  }),
  parsonsEx({
    slug: 'parsons-cache-aside', title: 'Cache-aside read',
    prompt: 'Arrange the lines into `cacheAsideGet(key, cache, db)`. Hits come from the cache. On a miss, read the db and fill the cache, but never cache "not found". Return `null` for a missing row.',
    lines: ['function cacheAsideGet(key, cache, db) {', '  if (cache.has(key)) return cache.get(key);', '  const row = db.get(key);', '  if (row !== undefined) cache.set(key, row);', '  return row ?? null;', '}'],
    distractors: ['  cache.set(key, row);'],
    hints: ['A row created later must still become visible.'],
    explanation: 'The hit path returns without touching the database. On a miss the row is loaded and cached only if it exists. The distractor would cache `undefined` forever, so a row created later would never appear.',
    skills: ['caching'],
  }),
  parsonsEx({
    slug: 'parsons-freshness', title: 'Classify freshness', difficulty: 1,
    prompt: 'Arrange the lines into `freshness(age, maxAgeMs, swrMs)`, returning `"fresh"` below maxAge, `"stale"` inside the stale-while-revalidate window, and `"expired"` after it.',
    lines: ['function freshness(age, maxAgeMs, swrMs) {', '  if (age < maxAgeMs) return "fresh";', '  if (age < maxAgeMs + swrMs) return "stale";', '  return "expired";', '}'],
    hints: ['A fresh age is also smaller than `maxAgeMs + swrMs`. Which check must win?'],
    explanation: 'Each check returns early, so the narrower window must be tested first. If the stale check came first, every fresh entry would be labelled stale. Anything past both windows falls through to `"expired"`.',
    skills: ['caching'],
  }),
  parsonsEx({
    slug: 'parsons-debounce', title: 'Trailing debounce',
    prompt: 'Arrange the lines into `debounce(fn, wait, scheduler)`: once calls stop for `wait` ms, call `fn` once with the latest arguments. Use only the injected scheduler.',
    lines: ['function debounce(fn, wait, scheduler) {', '  let timer = null;', '  return (...args) => {', '    scheduler.clearTimeout(timer);', '    timer = scheduler.setTimeout(() => fn(...args), wait);', '  };', '}'],
    distractors: ['    let timer = null;'],
    hints: ['The timer must survive between calls.', 'Cancel the old plan before making a new one.'],
    explanation: 'The timer lives in the outer function so every call sees the previous plan. Each call cancels the pending timer and schedules a fresh one with the newest arguments, so only the last call in a burst fires. The distractor declares the timer inside the wrapper, which means nothing is ever cancelled.',
    skills: ['rate-limiting', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-throttle', title: 'Leading throttle',
    prompt: 'Arrange the lines into `throttle(fn, intervalMs, scheduler)`: a call fires immediately if at least `intervalMs` has passed since the last call that **fired**; other calls are dropped.',
    lines: ['function throttle(fn, intervalMs, scheduler) {', '  let last = -Infinity;', '  return (...args) => {', '    if (scheduler.now() - last < intervalMs) return;', '    last = scheduler.now();', '    fn(...args);', '  };', '}'],
    hints: ['Starting at `-Infinity` lets the very first call fire.', 'Only a call that fires may update `last`.'],
    explanation: '`last` records when `fn` last ran. A call inside the interval returns early and does not touch `last`. A call that passes the check records the time and fires. If skipped calls also updated `last`, a steady stream would keep pushing the window forward and nothing would fire again.',
    skills: ['rate-limiting', 'closures'],
  }),
  parsonsEx({
    slug: 'parsons-bounded-offer', title: 'Offer to a bounded queue', difficulty: 1,
    prompt: 'Arrange the lines into `offer(items, capacity, item)`, which returns `false` and stores nothing when the queue already holds `capacity` items, and otherwise appends the item and returns `true`.',
    lines: ['function offer(items, capacity, item) {', '  if (items.length >= capacity) return false;', '  items.push(item);', '  return true;', '}'],
    distractors: ['  if (items.length > capacity) return false;'],
    hints: ['A queue with capacity 2 that already holds 2 items is full.'],
    explanation: 'The full check comes first, so a rejected item is never stored. `>=` is the right boundary: with `>` the queue would accept one item beyond its capacity. The `false` return is the backpressure signal to the producer.',
    skills: ['reliability'],
  }),
  parsonsEx({
    slug: 'parsons-conditional-get', title: 'Answer a conditional GET',
    prompt: 'Arrange the lines into `conditionalGet(req, body, etag)`. Split `if-none-match` into tags, strip any `W/` prefix (weak comparison), and answer 304 with an empty body on a match or `*`, otherwise 200 with the body. Both responses carry the ETag.',
    lines: ['function conditionalGet(req, body, etag) {', '  const header = req.headers["if-none-match"] ?? "";', '  const tags = header.split(",").map((t) => t.trim().replace(/^W\\//, ""));', '  if (tags.includes("*") || tags.includes(etag.replace(/^W\\//, ""))) {', '    return { status: 304, headers: { etag }, body: "" };', '  }', '  return { status: 200, headers: { etag }, body };', '}'],
    distractors: ['    return { status: 304, headers: { etag }, body };'],
    hints: ['A 304 never carries the body.'],
    explanation: 'The header is read with a fallback, split into a list and normalized so `W/"v1"` and `"v1"` compare equal. A match or `*` returns 304 with the ETag and no body. Everything else gets 200 with the body and the ETag, so the client can revalidate next time. The distractor sends the body with the 304, which defeats the point.',
    skills: ['http-semantics'],
  }),
  parsonsEx({
    slug: 'parsons-effective-latency', title: 'Expected latency through tiers',
    prompt: 'Arrange the lines into `effectiveLatency(tiers, originMs)`. Every request that reaches a tier pays its `ms`; only the misses continue to the next tier, and whatever is left pays `originMs`.',
    lines: ['function effectiveLatency(tiers, originMs) {', '  let reach = 1, total = 0;', '  for (const t of tiers) {', '    total += reach * t.ms;', '    reach *= 1 - t.hitRate;', '  }', '  return total + reach * originMs;', '}'],
    hints: ['Everyone who reaches a tier pays for it, including the requests that will miss there.'],
    explanation: 'The cost is added with the fraction that reached the tier, and only then is the fraction reduced to the misses. Swapping the two loop lines would charge each tier only to the requests that missed it, which understates the latency. After the loop, `reach` is the share of traffic that hits the origin.',
    skills: ['system-design', 'capacity-estimation'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. They sit between reading code and writing it: you focus on the one decision each blank represents. In this course that decision is usually about cost or correctness under time: which data structure, which comparison, which header.

Type exactly what belongs in each blank. Extra spaces don't matter.

### Worked example

\`\`\`js
function hasDuplicate(items) {
  return new ___(items).size !== items.length;
}
\`\`\`

The blank takes a list and produces something with a \`size\` that drops repeated values. That is \`Set\`. A \`Map\` needs key-value pairs, and an array has \`length\`, not \`size\`. Building the Set is one pass, so the whole check is linear.

### Common mistakes

- Typing a whole line when the blank is one token.
- Forgetting that code blanks are case-sensitive: \`set\` is not \`Set\`, and \`settimeout\` is not \`setTimeout\`.
- Choosing a boundary by feel. Re-read the contract: "expires when \`now() - s >= T\`" decides between \`>\` and \`>=\`.
`, [
  fillEx({
    slug: 'fill-set-has', title: 'Linear membership', difficulty: 1,
    prompt: 'Complete `uniqueOrdered` so it runs in linear time.',
    template: 'function uniqueOrdered(items) {\n  const seen = new ___();\n  const out = [];\n  for (const x of items) {\n    if (!seen.___(x)) { seen.add(x); out.push(x); }\n  }\n  return out;\n}',
    blanks: [['Set'], ['has']],
    hints: ['You need a structure with constant-time membership checks.'],
    explanation: 'A `Set` stores each value once and answers `has` with a hash lookup. Replacing an array plus `includes` with a Set plus `has` turns O(n²) into O(n).',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-build-once', title: 'Build the lookup once', difficulty: 1,
    prompt: 'Complete `intersectIds` so the Set is built once from `b` and used to keep the matching elements of `a`.',
    template: 'function intersectIds(a, b) {\n  const inB = new Set(___);\n  return a.___((x) => inB.has(x));\n}',
    blanks: [['b'], ['filter']],
    hints: ['Which array method keeps or drops each element?'],
    explanation: 'The Set is built from `b` before the loop, costing O(m) once. `filter` then keeps each element of `a` whose membership check passes, in `a`\'s order.',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-reduce-push', title: 'Reduce without copying',
    prompt: 'Rewrite the accumulator so it is not copied on every step. Complete the blanks.',
    template: 'const activeIds = users.reduce((acc, u) => {\n  if (u.active) acc.___(u.id);\n  return ___;\n}, []);',
    blanks: [['push'], ['acc']],
    hints: ['Mutate the one accumulator array, then hand it to the next step.'],
    explanation: '`push` appends to the single accumulator in constant time, and returning `acc` passes the same array to the next step. The spread version `[...acc, u.id]` copies everything collected so far on every step, which is O(n²).',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-index-map', title: 'Index users by id',
    prompt: 'Complete the join so each post finds its author in constant time.',
    template: 'const byId = new Map(users.map((u) => [___, u]));\nconst rows = posts.map((p) => ({ ...p, author: byId.___(p.authorId)?.name ?? null }));',
    blanks: [['u.id'], ['get']],
    hints: ['A Map is built from `[key, value]` pairs.'],
    explanation: 'Each user becomes a `[u.id, u]` entry, so `byId.get(id)` is a hash lookup. That replaces a `users.find` scan inside `posts.map`, turning O(posts × users) into O(posts + users).',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-batch-unique', title: 'Unique ids for one batch',
    prompt: 'Complete the batch so `loadUsers` is called once, with each author id at most once, in first-seen order.',
    template: 'const ids = [...new ___(posts.map((p) => p.authorId))];\nconst users = ___ loadUsers(ids);',
    blanks: [['Set'], ['await']],
    hints: ['Spreading a Set back into an array keeps first-seen order.'],
    explanation: '`new Set(...)` drops repeated author ids, and spreading it gives an array in first-seen order. One `await loadUsers(ids)` replaces N separate round trips.',
    skills: ['async-control-flow'],
  }),
  fillEx({
    slug: 'fill-memo-has', title: 'Cache falsy results too',
    prompt: 'Complete the memoizer so a cached `0` or `false` counts as a hit.',
    template: 'return (key) => {\n  if (cache.___(key)) return cache.get(key);\n  const value = fn(key);\n  cache.___(key, value);\n  return value;\n};',
    blanks: [['has'], ['set']],
    hints: ['Ask whether an entry exists, not whether its value is truthy.'],
    explanation: '`has` checks for an entry regardless of its value, so falsy results are reused. `set` stores the computed value under its key for next time.',
    skills: ['memoization'],
  }),
  fillEx({
    slug: 'fill-memo-json', title: 'A collision-free key',
    prompt: 'Complete `memoizeJson` so `f("a,b")` and `f("a", "b")` get different cache entries.',
    template: 'function memoizeJson(fn) {\n  const cache = new Map();\n  return (...args) => {\n    const key = JSON.___(args);\n    if (!cache.has(key)) cache.set(key, fn(...args));\n    return cache.get(key);\n  };\n}',
    blanks: [['stringify']],
    hints: ['Which JSON method turns a value into a string?'],
    explanation: '`JSON.stringify(["a,b"])` is `["a,b"]` and `JSON.stringify(["a","b"])` is `["a","b"]`, so the keys differ. It also keeps `1` and `"1"` apart, unlike `args.join(",")`.',
    skills: ['memoization'],
  }),
  fillEx({
    slug: 'fill-weakmap', title: 'Identity keys that do not leak',
    prompt: 'Complete `memoizeByObject` so each object argument is cached by identity and the entry can be garbage-collected with it.',
    template: 'function memoizeByObject(fn) {\n  const cache = new ___();\n  return (obj) => {\n    if (!cache.has(obj)) cache.set(obj, fn(obj));\n    return cache.get(obj);\n  };\n}',
    blanks: [['WeakMap']],
    hints: ['A Map would keep every object alive forever.'],
    explanation: 'A `WeakMap` holds its keys weakly, so when nothing else references the object, the cache entry goes away too. A plain `Map` would keep every object it has seen in memory.',
    skills: ['memoization'],
  }),
  fillEx({
    slug: 'fill-cache-promise', title: 'Store the promise, drop failures',
    prompt: 'Complete the async memoizer: store the promise immediately, and remove it when it rejects, but only if the entry is still this promise.',
    template: 'const promise = fn(key);\ncache.___(key, promise);\npromise.___(() => {\n  if (cache.get(key) ___ promise) cache.delete(key);\n});\nreturn promise;',
    blanks: [['set'], ['catch'], ['===', '==']],
    hints: ['Which promise method runs only on rejection?', 'Compare identities strictly.'],
    explanation: 'The promise is cached before it settles, so concurrent callers share it. The `catch` handler removes failed entries so one blip is not cached forever, and the `===` check makes sure a newer entry that replaced this one is left alone.',
    skills: ['memoization', 'async-control-flow'],
  }),
  fillEx({
    slug: 'fill-lru-oldest', title: 'Evict the least recently used key',
    prompt: 'Complete the eviction line. The Map keeps keys in insertion order, and every use re-inserts a key at the end.',
    template: 'if (map.size ___ max) map.delete(map.___().next().value);',
    blanks: [['>'], ['keys']],
    hints: ['Evict only when over capacity, after inserting.', 'Which Map method returns an iterator of keys?'],
    explanation: 'The check runs after inserting, so the cache evicts only when it holds more than `max`. `map.keys().next().value` is the first key in insertion order, which is the least recently used one.',
    skills: ['caching'],
  }),
  fillEx({
    slug: 'fill-ttl-expired', title: 'The expiry boundary', difficulty: 1,
    prompt: 'In this course, an entry stored at time `s` with ttl `T` expires when `now() - s >= T`. Complete the check.',
    template: 'if (now() - entry.storedAt ___ ttlMs) {\n  entries.delete(key);\n  return undefined;\n}',
    blanks: [['>=']],
    hints: ['At exactly `T` milliseconds old, the entry is already expired.'],
    explanation: 'With `>=`, an entry is gone at exactly its TTL, matching the contract. A `>` would serve it for one extra millisecond, which tests with an injected clock catch immediately.',
    skills: ['caching'],
  }),
  fillEx({
    slug: 'fill-debounce', title: 'Cancel and reschedule',
    prompt: 'Complete the trailing debounce using only the injected scheduler.',
    template: 'return (...args) => {\n  scheduler.___(timer);\n  timer = scheduler.___(() => fn(...args), wait);\n};',
    blanks: [['clearTimeout'], ['setTimeout']],
    hints: ['First forget the previous plan, then make a new one.'],
    explanation: 'Each call cancels the pending timer with `clearTimeout` and schedules a new one `wait` ms out with `setTimeout`, capturing the newest arguments. Only the last call in a burst survives to fire.',
    skills: ['rate-limiting'],
  }),
  fillEx({
    slug: 'fill-bounded', title: 'Reject when full', difficulty: 1,
    prompt: 'Complete `offer` so a full queue refuses new items and signals backpressure.',
    template: 'offer(item) {\n  if (items.length ___ capacity) return ___;\n  items.push(item);\n  return true;\n}',
    blanks: [['>='], ['false']],
    hints: ['A queue holding exactly `capacity` items is full.'],
    explanation: 'Once the queue holds `capacity` items, `offer` returns `false` without storing anything. That boolean pushes the overload back to the producer, which can retry, slow down or report an error.',
    skills: ['reliability'],
  }),
  fillEx({
    slug: 'fill-304', title: 'A correct 304',
    prompt: 'Complete the response for a request whose cached copy is still current.',
    template: 'return { status: ___, headers: { etag }, body: ___ };',
    blanks: [['304'], ['""', "''", '``']],
    hints: ['The client already has the body.'],
    explanation: '304 Not Modified tells the client to reuse its stored copy, so the body is empty. The ETag is still sent so the client keeps a current validator.',
    skills: ['http-semantics'],
  }),
  fillEx({
    slug: 'fill-cache-control', title: 'Pick the directive',
    prompt: 'Fill each blank with one Cache-Control directive. The first header is for a logged-in user\'s dashboard that is fine to reuse for 30 seconds. The second is for a fingerprinted file such as `app.3f9a.js`.',
    template: 'Cache-Control: ___, max-age=30\nCache-Control: public, max-age=31536000, ___',
    blanks: [['private'], ['immutable']],
    hints: ['Shared caches must not store per-user pages.', 'A fingerprinted URL never changes content.'],
    explanation: '`private` lets only the user\'s own browser store the dashboard, so a CDN never serves it to someone else. `immutable` tells caches the fingerprinted file will never change at that URL, so they skip revalidation even on reload.',
    skills: ['http-semantics'],
  }),
  fillEx({
    slug: 'fill-vary', title: 'Vary on the right header',
    prompt: 'The server returns gzip or plain text depending on the request\'s `Accept-Encoding`. Complete the response header.',
    template: 'Vary: ___',
    blanks: [['Accept-Encoding', 'accept-encoding']],
    hints: ['Name the request header that changes the response.'],
    explanation: '`Vary: Accept-Encoding` makes shared caches add that header\'s value to the cache key, so a client that cannot decode gzip never receives gzip bytes.',
    skills: ['http-semantics', 'caching'],
  }),
  fillEx({
    slug: 'fill-effective-latency', title: 'Cost through cache tiers',
    prompt: 'Complete the loop that computes expected latency through cache tiers.',
    template: 'for (const t of tiers) {\n  total += ___ * t.ms;\n  reach *= 1 - t.___;\n}',
    blanks: [['reach'], ['hitRate']],
    hints: ['Every request that reaches a tier pays its cost.'],
    explanation: 'The fraction of traffic that reaches a tier pays its `ms`, and then only the misses (`1 - hitRate`) continue. After the loop, `reach` is the share of requests that fall through to the origin.',
    skills: ['system-design', 'capacity-estimation'],
  }),
  fillEx({
    slug: 'fill-vocab-cost', title: 'Cost vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Calling includes inside a loop over a list of the same size makes the algorithm ___ (O(n²)). Loading a list with one query and then each related record with its own query is called the N+___ problem. Merging many small lookups into one call is called ___.',
    blanks: [['quadratic'], ['1', 'one'], ['batching']],
    hints: ['These terms come from the Measuring Cost module.'],
    explanation: 'A scan inside a loop gives n × n work, which is quadratic. N+1 is one query for the list plus one per item. Batching collects the ids and fetches them in one round trip.',
  }),
  fillEx({
    slug: 'fill-vocab-caches', title: 'Cache vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'LRU stands for least recently ___. TTL stands for time to ___. Serving a stale entry immediately while refreshing it in the background is called stale-while-___.',
    blanks: [['used'], ['live'], ['revalidate']],
    hints: ['These terms come from the Caches module.'],
    explanation: 'LRU evicts the entry unused for the longest time. TTL limits how long an entry counts as valid. Stale-while-revalidate adds a grace window in which stale data is served while a refresh runs.',
    skills: ['caching'],
  }),
  fillEx({
    slug: 'fill-vocab-rate', title: 'Rate control vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Waiting until events stop, then running once, is called ___. Running at most once per interval while events keep coming is called ___. A bounded queue that refuses new work when full is applying ___ to its producers.',
    blanks: [['debounce', 'debouncing'], ['throttle', 'throttling'], ['backpressure', 'back-pressure']],
    hints: ['These terms come from the Rate Control module.'],
    explanation: 'Debounce acts after a burst, throttle acts during it, and backpressure pushes overload back to whoever is producing it instead of buffering forever.',
    skills: ['rate-limiting'],
  }),
  fillEx({
    slug: 'fill-vocab-scale', title: 'HTTP and scale vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'A 304 response means Not ___. When a hot key expires and thousands of requests miss at once, that is a cache ___. Adding random variation to TTLs so keys do not all expire together is called ___.',
    blanks: [['modified'], ['stampede'], ['jitter', 'jittering']],
    hints: ['These terms come from HTTP Caching and the systems view lesson.'],
    explanation: '304 Not Modified tells a client its copy is still current. A stampede is a burst of simultaneous misses on one key. Jitter spreads expiry times out so a warm-up batch does not expire in the same second.',
    skills: ['system-design'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a description of how it misbehaves. Read the code, trace the example in your head, and click the line that causes the bug.

Performance bugs are sneaky because the output is often **correct**. The symptom is a cost: too many reads, too many round trips, a function that runs on every call when it should run once. Caching bugs are the opposite: fast, but wrong under a specific timing or order.

### Worked example

\`\`\`js
function attachAuthors(posts, users) {
  return posts.map((p) => {
    const user = users.find((u) => u.id === p.authorId);
    return { ...p, author: user ? user.name : null };
  });
}
\`\`\`

Symptom: correct output, but with 5,000 posts and 5,000 users it makes about 25 million comparisons. Trace it: \`map\` visits every post, and for each one \`find\` scans the users. The loop is fine. The cost comes from line 3, which hides a scan inside the loop. The fix is a Map built once before the loop, so line 3 becomes \`byId.get(p.authorId)\`.

### Common mistakes

- Clicking the line where the wrong value *shows up* (often the \`return\`) instead of where it is *created*.
- Assuming a snippet is fine because its output is right. Read the symptom: if it is about cost or timing, look for hidden loops, missing caches and races.
`, [
  spotEx({
    slug: 'spot-set-inside-filter', title: 'A Set that does not help', difficulty: 1,
    prompt: '`intersectIds(a, b)` returns the right ids, but with 10,000 ids in each list it reads about 100 million elements. Click the buggy line.',
    code: code`
      function intersectIds(a, b) {
        return a.filter((x) => new Set(b).has(x));
      }`,
    bugLines: [2],
    hints: ['How many times is the Set built?'],
    explanation: 'Line 2 builds a new Set from all of `b` inside the callback, once per element of `a`, so the work is still n × m. Build `const inB = new Set(b);` once before the filter and use `inB.has(x)`.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-reduce-spread', title: 'Slow collection of ids',
    prompt: '`activeIds(users)` returns the right array, but it takes seconds for 100,000 users. Click the buggy line.',
    code: code`
      function activeIds(users) {
        return users.reduce((acc, u) => (u.active ? [...acc, u.id] : acc), []);
      }`,
    bugLines: [2],
    hints: ['What does the spread do to the accumulator on every step?'],
    explanation: 'Line 2 copies the whole accumulator each time an active user is found, so the total work is quadratic. Push into one array instead, or use `users.filter((u) => u.active).map((u) => u.id)`.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-n-plus-one', title: '51 round trips',
    prompt: 'Rendering 50 posts makes 51 database round trips: one for the posts and one per post. Click the buggy line.',
    code: code`
      async function withAuthors(posts, getUser) {
        const out = [];
        for (const post of posts) {
          const user = await getUser(post.authorId);
          out.push({ ...post, author: user.name });
        }
        return out;
      }`,
    bugLines: [4],
    hints: ['Which line talks to the database, and how often does it run?'],
    explanation: 'Line 4 awaits one lookup per post, which is the N+1 pattern. Collect the unique author ids first, load them with one batch call, index the result in a Map, and look each author up from there.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-batch-zip', title: 'Authors attached to the wrong posts',
    prompt: '`loadPostAuthors` sometimes shows the wrong author on a post. It happens when the database returns users in a different order from the ids requested. Click the buggy line.',
    code: code`
      async function loadPostAuthors(posts, loadUsers) {
        const ids = [...new Set(posts.map((p) => p.authorId))];
        const users = await loadUsers(ids);
        return posts.map((p, i) => ({ ...p, author: users[i].name }));
      }`,
    bugLines: [4],
    hints: ['Does `users[i]` belong to post `i`?'],
    explanation: 'Line 4 matches by position, but the batch can return rows in any order, and after de-duplication there are fewer users than posts anyway. Index the users by id (`new Map(users.map((u) => [u.id, u]))`) and look up `p.authorId`.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-memo-truthy', title: 'Some results are never cached',
    prompt: 'A memoized `isPrime` is correct, but the call counter shows `isPrime(4)` recomputing every time, while `isPrime(7)` is computed once. Click the buggy line.',
    code: code`
      function memoize(fn) {
        const cache = new Map();
        return (n) => {
          if (cache.get(n)) return cache.get(n);
          const value = fn(n);
          cache.set(n, value);
          return value;
        };
      }`,
    bugLines: [4],
    hints: ['What is cached for 4?'],
    explanation: '`isPrime(4)` is `false`, and line 4 treats any falsy cached value as a miss. Use `cache.has(n)`, which asks whether an entry exists regardless of its value.',
    skills: ['debugging', 'memoization'],
  }),
  spotEx({
    slug: 'spot-memo-join', title: 'Two calls, one answer',
    prompt: 'With this memoizer, `f("a,b")` returns the cached result of an earlier `f("a", "b")` call. Click the buggy line.',
    code: code`
      function memoizeAll(fn) {
        const cache = new Map();
        return (...args) => {
          const key = args.join(",");
          if (!cache.has(key)) cache.set(key, fn(...args));
          return cache.get(key);
        };
      }`,
    bugLines: [4],
    hints: ['What key does each call produce?'],
    explanation: 'Line 4 builds the key `"a,b"` for both calls, so they collide. `JSON.stringify(args)` produces `["a,b"]` and `["a","b"]`, which keeps them apart (and keeps `1` separate from `"1"`).',
    skills: ['debugging', 'memoization'],
  }),
  spotEx({
    slug: 'spot-memo-inside', title: 'The cache that is always empty',
    prompt: '`price("SKU-1")` is called 100 times, and `lookupPrice` runs all 100 times even though it is memoized. Click the buggy line.',
    code: code`
      function price(sku) {
        const cachedLookup = memoize(lookupPrice);
        return cachedLookup(sku);
      }`,
    bugLines: [2],
    hints: ['How many caches exist after 100 calls?'],
    explanation: 'Line 2 creates a brand-new memoized wrapper, with a brand-new empty cache, on every call to `price`. Create the wrapper once at module level (`const cachedLookup = memoize(lookupPrice);`) and call it from `price`.',
    skills: ['debugging', 'memoization'],
  }),
  spotEx({
    slug: 'spot-await-before-cache', title: 'Three components, three fetches',
    prompt: 'Three components call `getUser(7)` in the same tick. The memoized `getUser` still sends three identical requests. Click the buggy line.',
    code: code`
      function memoizeAsync(fn) {
        const cache = new Map();
        return async (key) => {
          if (cache.has(key)) return cache.get(key);
          const value = await fn(key);
          cache.set(key, value);
          return value;
        };
      }`,
    bugLines: [5],
    hints: ['When is the cache written, relative to the request finishing?'],
    explanation: 'Line 5 awaits the request before anything is stored, so every caller that arrives in the meantime sees an empty cache. Drop the `await` there: `const value = fn(key);` stores the pending promise immediately, and concurrent callers share it.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-unconditional-delete', title: 'A fresh entry disappears',
    prompt: 'Key `"cfg"` is invalidated and refetched. Then the **old** request fails, and the new, successful entry vanishes from the cache, causing a third fetch. Click the buggy line.',
    code: code`
      function memoizeAsyncSafe(fn) {
        const cache = new Map();
        return (key) => {
          if (cache.has(key)) return cache.get(key);
          const promise = fn(key);
          cache.set(key, promise);
          promise.catch(() => cache.delete(key));
          return promise;
        };
      }`,
    bugLines: [7],
    hints: ['Whose entry does the failure handler delete?'],
    explanation: 'Line 7 deletes whatever is stored under the key, even if a newer promise has replaced this one. Guard it with an identity check: `if (cache.get(key) === promise) cache.delete(key);`.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-lru-no-reinsert', title: 'LRU that behaves like FIFO',
    prompt: 'Capacity 2: `set("a")`, `set("b")`, `get("a")`, `set("c")`. The cache evicts `"a"` instead of `"b"`. Click the buggy line.',
    code: code`
      function createLru(max) {
        const map = new Map();
        return {
          get(key) {
            return map.get(key);
          },
          set(key, value) {
            map.delete(key);
            map.set(key, value);
            if (map.size > max) map.delete(map.keys().next().value);
          },
        };
      }`,
    bugLines: [5],
    hints: ['Does reading a key change its position in the Map?'],
    explanation: 'Line 5 reads the value without moving the key to the end, so reads never count as uses and eviction follows insertion order (FIFO). On a hit, delete the key and set it again before returning the value.',
    skills: ['debugging', 'caching'],
  }),
  spotEx({
    slug: 'spot-lru-evict-first', title: 'An overwrite evicts a neighbour',
    prompt: 'Capacity 2, holding `"a"` and `"b"`. Calling `set("b", 2)` (an overwrite) evicts `"a"`, leaving only one key. Click the buggy line.',
    code: code`
      function lruSet(map, max, key, value) {
        if (map.size >= max) map.delete(map.keys().next().value);
        map.delete(key);
        map.set(key, value);
      }`,
    bugLines: [2],
    hints: ['Is the cache really over capacity when you overwrite an existing key?'],
    explanation: 'Line 2 evicts before inserting and uses `>=`, so even an overwrite of an existing key throws out the oldest entry. Insert first, then evict only if `map.size > max`.',
    skills: ['debugging', 'caching'],
  }),
  spotEx({
    slug: 'spot-ttl-real-clock', title: 'Entries that never expire in tests',
    prompt: 'The test creates the cache with a fake clock at `t = 0`, sets a key, moves `t` to 10,000 with a 1,000 ms TTL, and the key is still returned. Click the buggy line.',
    code: code`
      function createTtlCache(ttlMs, now) {
        const entries = new Map();
        return {
          set(key, value) {
            entries.set(key, { value, storedAt: Date.now() });
          },
          get(key) {
            const e = entries.get(key);
            if (!e || now() - e.storedAt >= ttlMs) return undefined;
            return e.value;
          },
        };
      }`,
    bugLines: [5],
    hints: ['Do `set` and `get` read time from the same clock?'],
    explanation: 'Line 5 stamps entries with the real clock (a huge number), while `get` uses the injected `now()` (10,000). The age comes out negative, so the entry never expires. Use `storedAt: now()`.',
    skills: ['debugging', 'caching'],
  }),
  spotEx({
    slug: 'spot-ttl-boundary', title: 'One millisecond too long',
    prompt: 'The contract says an entry stored at `s` with ttl `T` expires when `now() - s >= T`. At exactly `T` ms old, this cache still returns the value. Click the buggy line.',
    code: code`
      function ttlGet(entries, key, now, ttlMs) {
        const e = entries.get(key);
        if (!e) return undefined;
        if (now() - e.storedAt > ttlMs) return undefined;
        return e.value;
      }`,
    bugLines: [4],
    hints: ['Compare the operator with the contract.'],
    explanation: 'Line 4 uses `>`, so an entry exactly `ttlMs` old is still served. The contract needs `>=`.',
    skills: ['debugging', 'caching'],
  }),
  spotEx({
    slug: 'spot-invalidate-order', title: 'The old price comes back',
    prompt: 'Under load, after `updateProduct(7, { price: 900 })` succeeds, readers keep seeing the old price until the cache entry expires. A concurrent reader refilled the cache between two lines. Click the buggy lines.',
    code: code`
      function updateProduct(id, patch, db, cache) {
        cache.delete("product:" + id);
        db.set(id, { ...db.get(id), ...patch });
        return db.get(id);
      }`,
    bugLines: [2, 3],
    hints: ['A reader that misses after line 2 but before line 3 reloads which version?', 'Two lines need to trade places.'],
    explanation: 'Deleting the key first opens a window: a reader misses, loads the old row from the database and puts it back before line 3 writes the new one. Swap lines 2 and 3 so the database changes first and the cache is cleared afterwards.',
    skills: ['debugging', 'caching'],
  }),
  spotEx({
    slug: 'spot-negative-forever', title: 'A new product never appears',
    prompt: 'Someone requests product 42 before it exists. The product is created a minute later, but `cacheAsideGet` keeps returning `null` for it until the process restarts. Click the buggy line.',
    code: code`
      function cacheAsideGet(key, cache, db) {
        if (cache.has(key)) return cache.get(key) ?? null;
        const row = db.get(key);
        cache.set(key, row);
        return row ?? null;
      }`,
    bugLines: [4],
    hints: ['What gets cached when the row does not exist?'],
    explanation: 'Line 4 caches `undefined` for a missing row, and `has` then reports a hit forever. Only cache rows that exist (`if (row !== undefined) cache.set(key, row);`), or give negative entries a short TTL.',
    skills: ['debugging', 'caching'],
  }),
  spotEx({
    slug: 'spot-freshness-order', title: 'Everything is stale',
    prompt: 'With `maxAgeMs = 60000` and `swrMs = 30000`, `freshness(10000, 60000, 30000)` returns `"stale"` instead of `"fresh"`. Click the buggy lines.',
    code: code`
      function freshness(age, maxAgeMs, swrMs) {
        if (age < maxAgeMs + swrMs) return "stale";
        if (age < maxAgeMs) return "fresh";
        return "expired";
      }`,
    bugLines: [2, 3],
    hints: ['A 10-second-old entry passes both checks. Which one does it reach first?'],
    explanation: 'Early returns make order matter, and every fresh age is also below `maxAgeMs + swrMs`. Swap lines 2 and 3 so the narrower fresh window is checked first.',
    skills: ['debugging', 'caching'],
  }),
  spotEx({
    slug: 'spot-debounce-fresh', title: 'A search on every keystroke',
    prompt: 'Typing "cat" quickly should trigger one search after 300 ms of quiet. Instead it triggers three searches, one per letter. Click the buggy line.',
    code: code`
      function createSearchBox(search, scheduler) {
        return {
          onInput(text) {
            const run = debounce(search, 300, scheduler);
            run(text);
          },
        };
      }`,
    bugLines: [4],
    hints: ['How many debounced wrappers exist after three keystrokes?'],
    explanation: 'Line 4 creates a new debounced wrapper, with its own timer, on every keystroke, so no earlier timer is ever cancelled. Create the wrapper once, outside `onInput`, and call that same wrapper each time.',
    skills: ['debugging', 'rate-limiting'],
  }),
  spotEx({
    slug: 'spot-throttle-skipped', title: 'A throttle that stops firing',
    prompt: 'With `intervalMs = 100`, calls arrive every 50 ms. `fn` fires on the first call and then never again. Click the buggy line.',
    code: code`
      function throttle(fn, intervalMs, scheduler) {
        let last = -Infinity;
        return (...args) => {
          const now = scheduler.now();
          if (now - last >= intervalMs) fn(...args);
          last = now;
        };
      }`,
    bugLines: [6],
    hints: ['Which calls should update `last`?'],
    explanation: 'Line 6 records every call, including the dropped ones, so with calls 50 ms apart the gap since `last` is always 50. Update `last` only when `fn` actually fires.',
    skills: ['debugging', 'rate-limiting'],
  }),
  spotEx({
    slug: 'spot-etag-raw-compare', title: 'Weak tags never match',
    prompt: 'The current ETag is `"v1"`. A browser sends `If-None-Match: W/"v1"` and gets a full 200 response instead of a 304. Click the buggy line.',
    code: code`
      function conditionalGet(req, body, etag) {
        const inm = req.headers["if-none-match"];
        if (inm === etag) {
          return { status: 304, headers: { etag }, body: "" };
        }
        return { status: 200, headers: { etag }, body };
      }`,
    bugLines: [3],
    hints: ['`If-None-Match` can hold a list, `*`, and `W/` prefixes.'],
    explanation: 'Line 3 compares the raw header string with the ETag, which fails for weak tags, lists and extra whitespace. Split the header on commas, trim, strip `W/` from both sides, and also accept `*`.',
    skills: ['debugging', 'http-semantics'],
  }),
  spotEx({
    slug: 'spot-latency-order', title: 'Latency that looks too good',
    prompt: '`effectiveLatency([{ hitRate: 0.8, ms: 0.1 }], 40)` returns `8.02`. The correct answer is `0.1 + 0.2 * 40 = 8.1`. Click the buggy lines.',
    code: code`
      function effectiveLatency(tiers, originMs) {
        let reach = 1, total = 0;
        for (const t of tiers) {
          reach *= 1 - t.hitRate;
          total += reach * t.ms;
        }
        return total + reach * originMs;
      }`,
    bugLines: [4, 5],
    hints: ['Who pays for the L1 lookup: everyone, or only the misses?'],
    explanation: 'Every request that reaches a tier pays its cost, including the ones that hit. Lines 4 and 5 reduce `reach` before charging the tier, so only the misses pay. Swap them so the cost is added first.',
    skills: ['debugging', 'capacity-estimation'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a cache directive and its meaning, a failure mode and its fix, an operation and its cost. Seeing related concepts side by side helps you tell apart the ones that are easy to confuse, such as \`no-cache\` and \`no-store\`, or debounce and throttle.

### Worked example

Match each tool to the burst it handles:

- **Debounce** → search-as-you-type (act once, after the typing stops).
- **Throttle** → scroll position (act regularly, during the scroll).
- **Coalescer** → analytics beacons (merge many small sends into one batch).

Start with the pair you are surest of. Debounce and throttle are the classic confusion, so settle those first by asking "during or after the burst?". The coalescer is the only one that merges items, so it takes the remaining option.

### Common mistakes

- Guessing early. Do the pairs you are sure of first; each one narrows the rest.
- Matching on a shared word instead of the meaning. "Cache" appears in many options, so read the whole phrase.
`, [
  matchEx({
    slug: 'match-costs', title: 'What does it cost?',
    prompt: 'Match each operation with its cost for arrays or collections of size n.',
    pairs: [['`arr.includes(x)`', 'O(n): a scan from the front'], ['`set.has(x)`', 'O(1) on average: a hash lookup'], ['`includes` inside a loop over n items', 'O(n²) in total'], ['building `new Map(records.map(...))` once', 'O(n), paid one time'], ['`reduce` with `[...acc, x]`', 'O(n²) because of repeated copies']],
    hints: ['A method call costs whatever its hidden loop costs.'],
    explanation: 'Scans like `includes` are linear, and putting one inside a loop multiplies the cost. Hash lookups in a Set or Map are constant on average, so paying O(n) once to build the index makes every later lookup cheap. Spreading the accumulator copies it on every step.',
    skills: ['data-transformation'],
  }),
  matchEx({
    slug: 'match-index-tools', title: 'Pick the lookup structure',
    prompt: 'Match each need with the structure that fits it best.',
    pairs: [['Find a record by id, keeping number and string keys distinct', 'Map'], ['Only answer "have I seen this value?"', 'Set'], ['Cache derived data per object, collectable with it', 'WeakMap'], ['Collect every record that shares a category', 'Map of arrays (groupBy)']],
    hints: ['Only one of these needs no stored value at all.'],
    explanation: 'A Map keeps key types and has no prototype keys, which makes it a safe index. A Set stores membership only. A WeakMap keys by object identity without keeping the object alive. Grouping needs a Map whose values are arrays, because a plain index keeps only the last record per key.',
    skills: ['data-transformation'],
  }),
  matchEx({
    slug: 'match-memo-keys', title: 'Memo key weaknesses', difficulty: 2,
    prompt: 'Match each memo key strategy with its weakness.',
    pairs: [['`args.join(",")`', 'f("a,b") collides with f("a", "b")'], ['`JSON.stringify(args)`', 'Property order changes the key'], ['The object itself as a Map key', 'Equal-looking objects are separate entries'], ['A WeakMap keyed by the argument', 'Keys must be objects, not strings or numbers'], ['No size limit at all', 'Memory grows with every new input']],
    hints: ['Most memoization bugs are key bugs.'],
    explanation: 'Joined strings lose type and separator information. JSON keeps both but depends on property order and throws on cycles. Object keys compare by identity, which is right only when identity is what you mean. WeakMaps only accept objects, and any unbounded cache over unbounded inputs is a memory leak.',
    skills: ['memoization'],
  }),
  matchEx({
    slug: 'match-async-memo', title: 'Async caching techniques', difficulty: 2,
    prompt: 'Match each technique with what it guarantees.',
    pairs: [['memoizeAsync (cache the promise)', 'Concurrent callers share one request, result kept'], ['single-flight', 'Shared only while in flight, then forgotten'], ['Delete the entry on rejection', 'One network blip is not cached forever'], ['Identity check before deleting', 'A newer entry is never removed by an old callback'], ['Batch loader per tick', 'Many load(key) calls become one batch call']],
    hints: ['Two of these are about what happens when a request fails or is replaced.'],
    explanation: 'Caching the promise removes duplicate concurrent requests, while single-flight does the same without keeping results. Removing rejected entries avoids sticky failures, and the identity check keeps that cleanup from racing with invalidation. A DataLoader-style loader collects keys requested in one tick into one batch.',
    skills: ['async-control-flow', 'memoization'],
  }),
  matchEx({
    slug: 'match-eviction', title: 'Eviction and expiry policies',
    prompt: 'Match each policy with the entry it removes.',
    pairs: [['LRU', 'The entry unused for the longest time'], ['FIFO', 'The entry inserted first, reads ignored'], ['Absolute TTL', 'Any entry older than its lifetime since the write'], ['Sliding TTL', 'An entry not read within its lifetime'], ['Size-based eviction', 'Old entries until total bytes fit the budget']],
    hints: ['LRU and FIFO differ only in whether reads count.'],
    explanation: 'LRU re-inserts on every use, while FIFO ignores reads. Absolute TTL counts from the write and sliding TTL restarts on each read. Size-based eviction keeps removing LRU entries until the byte total is under the limit, which matters when values vary a lot in size.',
    skills: ['caching'],
  }),
  matchEx({
    slug: 'match-cache-patterns', title: 'Cache read and write patterns',
    prompt: 'Match each pattern with how it works.',
    pairs: [['Cache-aside', 'The app checks the cache and fills it on a miss'], ['Read-through', 'The cache API loads from the source itself'], ['Write-through', 'Each write updates the database, then the cache'], ['Invalidate-on-write', 'Write the database, then delete affected keys'], ['Tag-based invalidation', 'Delete every key labelled with a tag']],
    hints: ['Two are read paths and three are write paths.'],
    explanation: 'Cache-aside and read-through differ in who runs the miss logic. Write-through keeps the cache warm after writes, while invalidate-on-write is safer when one write affects many cached views. Tags let one call clear every view related to a record.',
    skills: ['caching'],
  }),
  matchEx({
    slug: 'match-swr-ages', title: 'Stale-while-revalidate decisions', difficulty: 2,
    prompt: 'With `maxAge` 60 s and stale-while-revalidate 30 s, match each situation with the right action.',
    pairs: [['Entry stored 20 s ago', 'Serve it, no refresh'], ['Entry stored 75 s ago, no refresh running', 'Serve it now and refresh in the background'], ['Entry stored 76 s ago, refresh already running', 'Serve it and start nothing new'], ['Entry stored 95 s ago', 'Wait for a fresh load'], ['No entry at all', 'Load it and store the result']],
    hints: ['Fresh ends at 60 s. Stale ends at 60 + 30 s.'],
    explanation: 'Under 60 s the entry is fresh. From 60 s to 90 s it is stale, so it is served immediately while exactly one background refresh per key runs. After 90 s it is expired and the caller waits, just like a miss.',
    skills: ['caching'],
  }),
  matchEx({
    slug: 'match-rate-tools', title: 'Rate control tools',
    prompt: 'Match each tool with the job it fits.',
    pairs: [['Debounce', 'Search after the user stops typing'], ['Throttle', 'Report scroll position while scrolling'], ['Debounce with maxWait', 'Autosave that still runs during nonstop typing'], ['Coalescer', 'Send analytics events in one batch per window'], ['Sliding-window limiter', 'Allow at most N calls in any window of time']],
    hints: ['Ask whether the work should happen during the burst, after it, or merged.'],
    explanation: 'Debounce runs after a burst and throttle runs during it. `maxWait` stops a debounce from starving under constant input. A coalescer merges many items into one call, and a sliding-window limiter caps how many calls are allowed per window.',
    skills: ['rate-limiting'],
  }),
  matchEx({
    slug: 'match-backpressure', title: 'Overload and backpressure',
    prompt: 'Match each idea with what it means under load.',
    pairs: [['`offer()` returns false', 'The producer must slow down, retry or fail'], ['Drop-oldest queue', 'Only the most recent data matters'], ['Concurrency limiter', 'At most N tasks in flight at once'], ['`Promise.all(items.map(work))`', 'Starts every task at the same moment'], ['Unbounded queue at 1,000 in and 800 out per second', 'Latency and memory grow without limit']],
    hints: ['Only one of these has no limit at all on how much work starts.'],
    explanation: 'A rejecting queue pushes overload back to the producer, and a dropping queue sheds old data that no longer matters. A limiter bounds concurrency, which `Promise.all` alone does not. An unbounded queue whose input outpaces its output grows forever.',
    skills: ['reliability', 'async-control-flow'],
  }),
  matchEx({
    slug: 'match-validators', title: 'HTTP validators',
    prompt: 'Match each header or status with its role in revalidation.',
    pairs: [['ETag', 'An opaque version tag for the representation'], ['If-None-Match', 'Client asks: send it only if the tag changed'], ['If-Modified-Since', 'Timestamp check with one-second precision'], ['If-Match', 'Write only if the current tag still matches'], ['304', 'Your cached copy is current, no body sent'], ['412', 'A write precondition failed']],
    hints: ['Two of these are about safe writes, not reads.'],
    explanation: 'The server sends an ETag, and the client echoes it in If-None-Match to get a 304 when nothing changed. If-Modified-Since is the older timestamp version and is ignored when If-None-Match is present. If-Match protects writes from lost updates, and a mismatch answers 412.',
    skills: ['http-semantics'],
  }),
  matchEx({
    slug: 'match-cache-control', title: 'Cache-Control directives', difficulty: 2,
    prompt: 'Match each directive with its meaning.',
    pairs: [['`no-store`', 'Never write it to any cache'], ['`no-cache`', 'Store it, but revalidate before every use'], ['`private`', 'Only the user\'s own browser may keep it'], ['`s-maxage=N`', 'Lifetime for CDNs and proxies only'], ['`immutable`', 'Never revalidate, even on reload'], ['`stale-while-revalidate=N`', 'Serve stale for N more seconds while refreshing']],
    hints: ['`no-cache` does not mean "do not cache".'],
    explanation: '`no-store` forbids storage, while `no-cache` allows it with mandatory revalidation. `private` keeps per-user responses out of shared caches, and `s-maxage` overrides `max-age` only there. `immutable` suits fingerprinted assets, and `stale-while-revalidate` adds a grace window.',
    skills: ['http-semantics'],
  }),
  matchEx({
    slug: 'match-scale-fixes', title: 'Failures at scale and their fixes', difficulty: 2,
    prompt: 'Match each failure mode with the usual fix.',
    pairs: [['Stampede on one expired hot key', 'Single-flight so one request reloads it'], ['10,000 keys written with the same TTL', 'Add jitter to each TTL'], ['One celebrity page saturates a cache node', 'Replicate the key or keep it in L1'], ['50 POPs miss on a new asset at once', 'Put an origin shield in front'], ['Adding a node remaps most keys', 'Use consistent hashing instead of hash % n'], ['L2 key deleted, 40 servers keep L1 copies', 'Versioned keys or short L1 TTLs']],
    hints: ['Each failure is about too many requests or too many misses landing in one place at once.'],
    explanation: 'Single-flight collapses a stampede into one load, and jitter spreads synchronized expiry. Hot keys need more copies, and an origin shield collapses misses from many POPs. Consistent hashing limits remapping when nodes change, and versioned keys solve invalidation across tiers that cannot all be reached.',
    skills: ['system-design', 'caching'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, but it only works if you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively.

### Worked example

Here is the habit on a tiny problem from this course. An LRU cache of capacity 2 runs \`set a\`, \`set b\`, \`get a\`, \`set c\`.

1. Read the step: after the two sets, the Map order is \`[a, b]\`.
2. Predict: \`get a\` re-inserts \`a\`, so the order becomes \`[b, a]\`.
3. Predict again: \`set c\` makes the size 3, so the first key, \`b\`, is evicted.
4. Check: the cache holds \`a\` and \`c\`. If you predicted \`a\`, you were thinking of FIFO.

Many examples here are **traces**: you follow a cache, a clock or a scheduler step by step. Write the state down (the Map order, the current time, the pending timer) instead of holding it in your head.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Losing track of state. Tracing timers and caches is much easier on paper.
`, [
  stepsEx({
    slug: 'worked-dedupe-cost', title: 'Counting the cost of de-duplication', difficulty: 1,
    prompt: 'Goal: find out how much work this function does, then make it linear.\n\n```js\nfunction uniqueSlow(items) {\n  const seen = [];\n  for (const x of items) if (!seen.includes(x)) seen.push(x);\n  return seen;\n}\n```',
    steps: [
      { text: 'The loop runs once per item, and each iteration calls `seen.includes(x)`, which scans everything kept so far. Assume every value is distinct, so `seen` grows by one each time.',
        question: 'With 4 distinct values, how many comparisons does `includes` make in total?', options: ['4', '6', '16'], answer: 1 },
      { text: 'The scans compare against 0, 1, 2 and 3 kept values: 0 + 1 + 2 + 3 = 6. For n values the total is about n²/2, so 1,000 values cost about 500,000 comparisons.',
        question: 'What happens to the comparison count when n doubles from 1,000 to 2,000?', options: ['It roughly doubles', 'It roughly quadruples', 'It stays the same'], answer: 1 },
      { text: 'Quadratic work quadruples when n doubles: about 2,000,000 comparisons. The fix is to replace the array scan with a hash lookup: a `Set` for membership and a separate array for the output order.',
        question: 'How many membership checks does the Set version make for 1,000 items?', options: ['About 1,000', 'About 500,000'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction uniqueFast(items) {\n  const seen = new Set();\n  const out = [];\n  for (const x of items) {\n    if (!seen.has(x)) { seen.add(x); out.push(x); }\n  }\n  return out;\n}\n```\n\nOne `has` per item, each roughly constant time, and `out` keeps first-seen order.' },
    ],
    hints: ['Treat `includes` as a loop, not a single step.'],
    explanation: 'A scan inside a loop sums to about n²/2 comparisons, which quadruples when the input doubles. A Set lookup is roughly constant, so the fixed function makes one cheap check per item and stays linear.',
    skills: ['data-transformation'],
  }),
  stepsEx({
    slug: 'worked-batch-authors', title: 'Fixing an N+1 lookup',
    prompt: 'Goal: a page loads 40 posts written by 12 distinct authors. Turn the per-post author lookup into a single batch call.',
    steps: [
      { text: 'The current code loads the posts with one query, then runs `await getUser(post.authorId)` inside a loop over the posts.',
        question: 'How many round trips does the page make?', options: ['41', '13', '2'], answer: 0 },
      { text: 'One for the posts plus one per post: 41. To batch, first collect the author ids with `posts.map((p) => p.authorId)`. That list has 40 entries.',
        question: 'What should happen to those 40 ids before the batch call?', options: ['Remove duplicates, keeping first-seen order', 'Sort them so the database is faster', 'Nothing, send all 40'], answer: 0 },
      { text: '`[...new Set(ids)]` leaves 12 unique ids. One `await loadUsers(uniqueIds)` call replaces 40 calls, so the page now makes 2 round trips. The batch returns 12 user rows.',
        question: 'How should each post find its author among the returned rows?', options: ['Use `users[i]` for post `i`', 'Index the rows in a Map by id and look up `post.authorId`'], answer: 1 },
      { text: 'Final version:\n\n```js\nasync function loadPostAuthors(posts, loadUsers) {\n  const ids = [...new Set(posts.map((p) => p.authorId))];\n  const users = ids.length ? await loadUsers(ids) : [];\n  const byId = new Map(users.map((u) => [u.id, u]));\n  return posts.map((p) => ({ ...p, author: byId.get(p.authorId)?.name ?? null }));\n}\n```\n\nA batch may return rows in any order and may omit missing users, so the Map lookup is both correct and constant time.' },
    ],
    hints: ['Count the round trips first, then remove them one idea at a time.'],
    explanation: 'Batching replaces N round trips with one, and de-duplicating keeps the batch small. Indexing the results by id is necessary because batch results are not guaranteed to come back in request order.',
    skills: ['async-control-flow', 'data-transformation'],
  }),
  stepsEx({
    slug: 'worked-memo-key', title: 'Designing a memo key',
    prompt: 'Goal: memoize `computeQuote(sku, region)`. Pricing ignores case and surrounding spaces in the sku and is case-insensitive in the region, so `(" ab-1 ", "US")` and `("AB-1", "us")` must share one cache entry.',
    steps: [
      { text: 'First attempt: `const key = sku + region;`.',
        question: 'What keys do `("AB", "1US")` and `("AB1", "US")` produce?', options: ['Two different keys', 'The same key, "AB1US"'], answer: 1 },
      { text: 'Plain concatenation collides. `JSON.stringify([sku, region])` keeps the two arguments apart because it adds quotes and a separator.',
        question: 'With the raw arguments stringified, how many cache entries do `(" ab-1 ", "US")` and `("AB-1", "us")` create?', options: ['1', '2'], answer: 1 },
      { text: 'They are different strings, so they get two entries, even though the price is the same. Normalize first: `const s = sku.trim().toUpperCase(); const r = region.toLowerCase();` and build the key from `s` and `r`.',
        question: 'On a miss, what should `computeQuote` be called with?', options: ['The normalized values `s` and `r`', 'The raw `sku` and `region`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction makeQuote(computeQuote) {\n  const cache = new Map();\n  return (sku, region) => {\n    const s = sku.trim().toUpperCase();\n    const r = region.toLowerCase();\n    const key = JSON.stringify([s, r]);\n    if (!cache.has(key)) cache.set(key, computeQuote(s, r));\n    return cache.get(key);\n  };\n}\n```\n\nCalling with the normalized values guarantees that the stored result is valid for every caller who maps to the same key.' },
    ],
    hints: ['Two calls should share a key exactly when they must give the same answer.'],
    explanation: 'A good key is collision-free (JSON keeps arguments apart) and canonical (normalization maps equivalent inputs to one key). Passing the normalized values to the real function keeps the cached result consistent with the key it is stored under.',
    skills: ['memoization'],
  }),
  stepsEx({
    slug: 'worked-async-dedupe', title: 'Async memoization that survives failures',
    prompt: 'Goal: build `memoizeAsync(fn)` so concurrent callers share one request and failures are not cached.',
    steps: [
      { text: 'Naive version: `if (cache.has(key)) return cache.get(key); const value = await fn(key); cache.set(key, value); return value;`.',
        question: 'Three callers ask for key 7 in the same tick. How many times does `fn` run?', options: ['Once', 'Three times'], answer: 1 },
      { text: 'All three check the cache before the first request finishes, so all three miss. The fix is to store the **promise** synchronously: `const promise = fn(key); cache.set(key, promise); return promise;`.',
        question: 'The first request rejects because of a network blip. Without any cleanup, what does the next call for key 7 get?', options: ['The same rejected promise, immediately', 'A brand-new request'], answer: 0 },
      { text: 'A rejected promise in the cache makes every later call fail instantly. Add cleanup: `promise.catch(() => { if (cache.get(key) === promise) cache.delete(key); });`.',
        question: 'Why compare `cache.get(key) === promise` before deleting?', options: ['The key may have been invalidated and refilled with a newer promise', 'Because `catch` can run twice for one promise'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction memoizeAsync(fn) {\n  const cache = new Map();\n  return (key) => {\n    if (cache.has(key)) return cache.get(key);\n    const promise = fn(key);\n    cache.set(key, promise);\n    promise.catch(() => {\n      if (cache.get(key) === promise) cache.delete(key);\n    });\n    return promise;\n  };\n}\n```\n\nThe caller still receives the original promise, so it still sees the rejection.' },
    ],
    hints: ['Think about what each caller sees while the first request is still pending.'],
    explanation: 'Caching the pending promise closes the window in which concurrent callers miss. Removing rejected promises keeps a temporary failure from sticking, and the identity check stops an old failure from deleting a newer, healthy entry.',
    skills: ['memoization', 'async-control-flow'],
  }),
  stepsEx({
    slug: 'worked-lru-trace', title: 'Tracing an LRU cache', difficulty: 1,
    prompt: 'Goal: trace an LRU cache of capacity 3 built on a Map: `set a`, `set b`, `set c`, `get a`, `set d`, `get b`, `set e`.',
    steps: [
      { text: 'After the three sets, the Map order (least to most recent) is `[a, b, c]`. A hit deletes the key and sets it again.',
        question: 'What is the order after `get a`?', options: ['`[a, b, c]`', '`[b, c, a]`', '`[c, b, a]`'], answer: 1 },
      { text: '`a` moved to the end: `[b, c, a]`. Now `set d` makes the size 4, which is over capacity, so the first key is evicted.',
        question: 'Which key does `set d` evict?', options: ['`a`', '`b`', '`c`'], answer: 1 },
      { text: 'The order is now `[c, a, d]`. `get b` is a miss: it returns `undefined` and changes nothing. Then `set e` pushes the size to 4 again.',
        question: 'Which key does `set e` evict?', options: ['`c`', '`a`', '`d`'], answer: 0 },
      { text: 'The cache ends with `[a, d, e]`. Key `a` survived both evictions because `get a` refreshed it. In a FIFO cache, `a` would have been the first one evicted, at `set d`.' },
    ],
    hints: ['Write the Map order down after every operation.'],
    explanation: 'An LRU cache on a Map re-inserts on every hit, so the first key is always the least recently used one. Misses change nothing, and each insert past capacity removes exactly the first key.',
    skills: ['caching'],
  }),
  stepsEx({
    slug: 'worked-ttl-trace', title: 'Tracing a TTL cache on a fake clock', difficulty: 1,
    prompt: 'Goal: trace `createTtlCache(1000, () => t)`, where entries expire once `now() - storedAt >= 1000` and expiry is absolute (counted from the write).',
    steps: [
      { text: 'At `t = 0`, `set("x", 1)` stores `{ value: 1, storedAt: 0 }`. The test then sets `t = 999` and calls `get("x")`.',
        question: 'What does `get("x")` return at `t = 999`?', options: ['`1`', '`undefined`'], answer: 0 },
      { text: 'The age is 999, which is less than 1000, so the entry is fresh and returns `1`. Now the test sets `t = 1000`.',
        question: 'What does `get("x")` return at `t = 1000`?', options: ['`1`', '`undefined`'], answer: 1 },
      { text: 'The age is exactly 1000, and the rule is `>=`, so the entry is expired. `get` deletes it lazily and returns `undefined`. Next, `set("y", 2)` ran at `t = 500`, and `get("y")` is called at `t = 1400`, which returns 2 (age 900).',
        question: 'Expiry is absolute. When does `y` expire?', options: ['At `t = 1500`', 'At `t = 2400`, because it was just read'], answer: 0 },
      { text: 'Absolute expiry counts from the write, so `y` expires at 500 + 1000 = 1500 no matter how often it is read. A **sliding** policy would restart the timer on each read and give 2400. Because the clock is injected, the whole trace runs instantly in a test, with no sleeping.' },
    ],
    hints: ['Age is `now() - storedAt`. Compare it with the TTL using `>=`.'],
    explanation: 'An injected clock lets a test jump straight to the interesting moments, such as one millisecond before and exactly at the TTL. The `>=` boundary and the absolute-versus-sliding choice are both part of the contract and change observable behavior.',
    skills: ['caching'],
  }),
  stepsEx({
    slug: 'worked-swr-plan', title: 'Serving reads with stale-while-revalidate',
    prompt: 'Goal: decide how to serve each read for a cache with `maxAge` 60 s and stale-while-revalidate 30 s.',
    steps: [
      { text: 'A request arrives for an entry stored 20 s ago.',
        question: 'What should the cache do?', options: ['Serve the cached value, no refresh', 'Serve it and refresh in the background', 'Wait for a fresh load'], answer: 0 },
      { text: '20 s is under `maxAge`, so the entry is fresh. Next, a request arrives for an entry stored 75 s ago, and no refresh is running.',
        question: 'What should the cache do now?', options: ['Wait for a fresh load', 'Serve the stale value immediately and start one background refresh'], answer: 1 },
      { text: '75 s is past `maxAge` but within the 30 s grace window (60 to 90 s), so the entry is stale: serve it and refresh. One second later, another request for the same key arrives while that refresh is still running.',
        question: 'Should the second request start another refresh?', options: ['Yes, every stale read refreshes', 'No, one refresh per key at a time'], answer: 1 },
      { text: 'Starting a refresh on every stale read would create its own small stampede, so the cache tracks the in-flight refresh per key. Finally, an entry stored 95 s ago is past both windows: it is expired, and the caller waits for a fresh load, just like a miss.\n\n| age | state | action |\n|---|---|---|\n| under 60 s | fresh | serve |\n| 60 to 89 s | stale | serve and refresh once |\n| 90 s and over | expired | wait for load |' },
    ],
    hints: ['Fresh ends at maxAge. Stale ends at maxAge plus the SWR window.'],
    explanation: 'Stale-while-revalidate keeps responses instant during the grace window and lets the data catch up one request later. Tracking one refresh per key prevents duplicate loads, and anything past the window is treated as a miss.',
    skills: ['caching'],
  }),
  stepsEx({
    slug: 'worked-debounce-trace', title: 'Tracing debounce and throttle',
    prompt: 'Goal: trace a debounced `save` with `wait = 200` on a fake scheduler. Calls happen at t = 0 (`"h"`), t = 100 (`"hi"`) and t = 250 (`"hit"`). Then compare it with a leading throttle.',
    steps: [
      { text: 'The call at 0 schedules a timer due at 200. The call at 100 clears that timer and schedules a new one due at 300 with `"hi"`.',
        question: 'Has `save` run by t = 250?', options: ['Yes, at 200 with "h"', 'No, nothing has fired yet'], answer: 1 },
      { text: 'The timer due at 200 was cancelled at 100, so nothing has fired. At 250 the third call clears the timer due at 300 and schedules a new one.',
        question: 'When does `save` finally run, and with what?', options: ['At 300 with "hi"', 'At 450 with "hit"', 'At 200 with "h"'], answer: 1 },
      { text: 'The last call schedules for 250 + 200 = 450, with the latest argument `"hit"`. That is one call for the whole burst. Now replace the debounce with a **leading throttle** of 200 ms and replay the same three calls.',
        question: 'Which calls fire with the leading throttle?', options: ['Only the call at 0', 'The calls at 0 and 250', 'All three'], answer: 1 },
      { text: 'The call at 0 fires and records `last = 0`. The call at 100 is only 100 ms later, so it is dropped. The call at 250 is 250 ms after the last firing, so it fires. Debounce acted once **after** the burst; throttle acted **during** it. In tests, `advance(ms)` moves the fake clock exactly, so these traces are deterministic.' },
    ],
    hints: ['Each debounced call cancels the previous timer and starts a new one.'],
    explanation: 'A debounce restarts its quiet period on every call, so it fires once, after the last call, with the latest arguments. A leading throttle fires immediately and then ignores calls until the interval since its last firing has passed.',
    skills: ['rate-limiting'],
  }),
  stepsEx({
    slug: 'worked-backpressure', title: 'Why the queue must be bounded',
    prompt: 'Goal: a worker pool finishes 800 jobs per second, but 1,000 jobs per second arrive into an unbounded in-memory queue. Work out what happens and fix it.',
    steps: [
      { text: 'Each second, 1,000 jobs join the queue and 800 leave it.',
        question: 'How fast does the queue grow?', options: ['200 jobs per second', '1,800 jobs per second', 'It stays level'], answer: 0 },
      { text: 'It grows by 200 jobs every second. After one minute, 12,000 jobs are waiting.',
        question: 'Roughly how long does a job that arrives after one minute wait before a worker starts it?', options: ['About 1.2 seconds', 'About 15 seconds', 'About 60 seconds'], answer: 1 },
      { text: '12,000 queued jobs at 800 per second is 15 seconds of waiting, and it keeps growing until memory runs out. The fix is a **bounded** queue that makes a decision at the moment of overload. These jobs are payment requests.',
        question: 'Which overflow policy fits payment requests?', options: ['Reject the new job so the caller can retry or report it', 'Silently drop the oldest queued job'], answer: 0 },
      { text: 'Final design:\n\n```js\nfunction createBoundedQueue(capacity) {\n  const items = [];\n  return {\n    offer(item) {\n      if (items.length >= capacity) return false; // backpressure\n      items.push(item);\n      return true;\n    },\n    poll: () => items.shift(),\n    size: () => items.length,\n  };\n}\n```\n\nA rejected payment becomes a 503 or 429 that the client can retry. Live telemetry would use drop-oldest instead, because only recent data matters there.' },
    ],
    hints: ['Arrival rate minus service rate is the growth rate.'],
    explanation: 'When input outpaces output, an unbounded queue turns overload into ever-growing latency and memory. A bounded queue forces an explicit choice: reject when every item matters, or drop the oldest when only fresh data matters.',
    skills: ['reliability'],
  }),
  stepsEx({
    slug: 'worked-conditional-get', title: 'An ETag round trip',
    prompt: 'Goal: follow a browser and a server through ETag revalidation for `/report`.',
    steps: [
      { text: 'First request: no validators. The server answers `200` with the body and `ETag: "a1b2"`, and the browser stores both.',
        question: 'When its copy may be stale, what does the browser send?', options: ['`If-None-Match: "a1b2"`', '`If-Match: "a1b2"`', 'A plain request with no validator'], answer: 0 },
      { text: 'The browser echoes the tag in `If-None-Match`. The report has not changed, so the server\'s current ETag is still `"a1b2"`.',
        question: 'What does the server answer?', options: ['200 with the full body', '304 with the ETag and an empty body'], answer: 1 },
      { text: 'A 304 tells the browser to reuse its stored copy, saving the body\'s bandwidth. Later the report changes and its ETag becomes `"c3d4"`. A proxy sends `If-None-Match: W/"a1b2"`.',
        question: 'What does the server answer now?', options: ['304, because weak tags always match', '200 with the new body and `ETag: "c3d4"`'], answer: 1 },
      { text: 'Weak comparison ignores the `W/` prefix, but `a1b2` still differs from `c3d4`, so the server sends the new representation and its new tag.\n\n```js\nfunction conditionalGet(req, body, etag) {\n  const header = req.headers["if-none-match"] ?? "";\n  const tags = header.split(",").map((t) => t.trim().replace(/^W\\//, ""));\n  if (tags.includes("*") || tags.includes(etag.replace(/^W\\//, ""))) {\n    return { status: 304, headers: { etag }, body: "" };\n  }\n  return { status: 200, headers: { etag }, body };\n}\n```' },
    ],
    hints: ['A 304 is only correct when the client\'s tag matches the current one.'],
    explanation: 'The ETag sent with a 200 becomes the validator the client echoes next time. A match gives a bodiless 304; a changed resource gives a full 200 with the new tag. Weak comparison only removes the `W/` prefix and never makes different tags match.',
    skills: ['http-semantics'],
  }),
  stepsEx({
    slug: 'worked-cache-control-policy', title: 'Choosing Cache-Control for each page',
    prompt: 'Goal: choose a Cache-Control header for four responses, applying rules in order: sensitive data first, then fingerprinted assets, then per-user pages, then everything else.',
    steps: [
      { text: 'Response 1 is a bank statement page.',
        question: 'Which header fits?', options: ['`no-store`', '`no-cache`', '`private, max-age=60`'], answer: 0 },
      { text: 'Sensitive data must never be written to any cache, so it gets `no-store`. `no-cache` would still allow storage. Response 2 is `/assets/app.3f9a.js`, whose filename changes whenever its content does.',
        question: 'Which header fits the fingerprinted file?', options: ['`no-cache`', '`public, max-age=31536000, immutable`'], answer: 1 },
      { text: 'A fingerprinted URL never changes content, so it can be cached for a year and never revalidated. Response 3 is a logged-in user\'s dashboard that is fine to reuse for 30 seconds.',
        question: 'Which header fits the dashboard?', options: ['`public, max-age=30`', '`private, max-age=30`'], answer: 1 },
      { text: '`private` keeps the dashboard out of CDNs and proxies, so one user\'s data is never served to another. Response 4, a product list that is the same for everyone, gets `public, max-age=60`.\n\n```js\nfunction chooseCacheControl({ sensitive, perUser, fingerprinted, maxAgeSec }) {\n  if (sensitive) return "no-store";\n  if (fingerprinted) return "public, max-age=31536000, immutable";\n  if (perUser) return "private, max-age=" + maxAgeSec;\n  return "public, max-age=" + maxAgeSec;\n}\n```\n\nThe order matters: a sensitive response must never fall through to a rule that allows caching.' },
    ],
    hints: ['Ask first "may this be stored at all?", then "by whom?", then "for how long?".'],
    explanation: 'Checking the most restrictive rule first guarantees that sensitive responses are never cached. Fingerprinted assets can be immutable, per-user pages must be private, and only shared, public content belongs in CDN caches.',
    skills: ['http-semantics'],
  }),
  stepsEx({
    slug: 'worked-hit-ratio', title: 'What a hit ratio buys the origin',
    prompt: 'Goal: a service receives 50,000 requests per second. Work out how much traffic reaches the database (the origin) at different cache hit ratios.',
    steps: [
      { text: 'Only misses reach the origin, so origin traffic is `rps * (1 - hitRatio)`.',
        question: 'With a combined hit ratio of 98%, how many requests per second reach the origin?', options: ['1,000', '2,000', '49,000'], answer: 0 },
      { text: '50,000 × 0.02 = 1,000 requests per second. The team improves the hit ratio to 99.5%.',
        question: 'How many requests per second reach the origin now?', options: ['500', '250', '750'], answer: 1 },
      { text: '50,000 × 0.005 = 250. A gain of 1.5 points cut origin traffic by a factor of 4, which is why capacity plans care about the last few percent. Now split the cache into tiers: L1 hits 80% of all requests, and L2 hits 90% of what reaches it.',
        question: 'How many requests per second reach the origin through these two tiers?', options: ['500', '1,000', '5,000'], answer: 1 },
      { text: '50,000 × 0.2 × 0.1 = 1,000. Each tier only sees the misses from the tier above it, so the miss fractions multiply:\n\n```js\nfunction originQps(rps, hitRates) {\n  let reach = rps;\n  for (const h of hitRates) reach *= 1 - h;\n  return reach;\n}\n```' },
    ],
    hints: ['Work with miss fractions: 98% hits is 2% misses.'],
    explanation: 'Origin load is the request rate times the product of each tier\'s miss fraction. Because the misses are what matter, moving from 98% to 99.5% hits cuts the misses from 2% to 0.5%, a fourfold reduction.',
    skills: ['capacity-estimation', 'system-design'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
