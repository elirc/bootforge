import { lesson, codeEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';

// ---------- Lesson: systems-view (final lesson of the http-caching module) ----------

const C = 'performance-caching/http-caching/systems-view';
const SD = 'system-design';

/** Code drill around one exported function. tests: [[name, code], ...] */
function cx({ slug, title, prompt, fn, sig, sol, tests, hints, why, difficulty = 2, skills, reviewOf }) {
  return codeEx({
    slug,
    title,
    prompt,
    difficulty,
    starter: `export function ${sig} {\n  // your code here\n}\n`,
    solution: sol,
    tests: tests.map(([name, c]) => ({
      name,
      code: `assert.equal(typeof mod.${fn}, 'function', 'export a function named ${fn}');\n${c}`,
    })),
    hints,
    explanation: why,
    skills,
    ...(reviewOf ? { reviewOf } : {}),
  });
}

const EXPLANATION = `
## From one cache to a caching system

Everything in this course so far ran inside one process. In the **Caches** module you built \`lru-basic\` and the \`ttl-lru\` challenge. In **Async Memoization** you built \`single-flight\`, which makes concurrent callers share one in-flight promise. In **HTTP Caching** you built cache keys from \`Vary\` and a small shared cache (\`http-cache\`). A production read path stacks these same pieces into **tiers**:

1. **CDN edge** (many points of presence, or POPs). It caches public responses close to users, keyed the way \`cache-key-vary\` taught.
2. **In-process cache (L1)** on each app server. This is your LRU with TTL: microseconds to read, but private to one server.
3. **Shared cache (L2)**, such as a Redis cluster. It takes about a millisecond and is shared by every app server.
4. **Origin**: the database or upstream service you are protecting.

> The tiers in this lesson are **simulations**: Maps, injected clocks and injected random sources standing in for Redis and CDNs. The arithmetic and the control flow are the same ones real systems use.

### Worked example: what a hit ratio buys

Each tier is reached only by the requests that missed every tier above it. So expected latency is a running product:

\`\`\`js
function effectiveLatency(tiers, originMs) {
  let reach = 1;                 // fraction of requests that get this far
  let total = 0;
  for (const t of tiers) {
    total += reach * t.ms;       // everyone who reaches a tier pays its cost
    reach *= 1 - t.hitRate;      // only the misses continue downward
  }
  return total + reach * originMs;
}

effectiveLatency([{ hitRate: 0.8, ms: 0.1 }, { hitRate: 0.5, ms: 2 }], 40);
// 0.1 + 0.2 * 2 + 0.1 * 40 = 4.5 ms
\`\`\`

Line by line: every request pays the L1 lookup (0.1 ms). The 20% that miss pay the L2 lookup. The 10% that miss both pay the 40 ms origin trip, and that last term dominates. The same running product (\`rps * (1 - h1) * (1 - h2)\`) gives the **load on the origin**. Raising one hit ratio from 90% to 99% cuts origin traffic **tenfold**. That is why capacity plans care about the last few percent.

### Failure modes that only appear at scale

- **Stampede (thundering herd).** A hot key expires and a thousand concurrent requests all miss together and hit the database. The fixes are tools you already have: **single-flight** so only one request loads the key, **stale-while-revalidate** from the \`swr-cache\` challenge, and **probabilistic early refresh**.
- **Synchronized expiry.** If a warm-up job writes 10,000 keys with the same TTL, they all expire in the same second. Adding **jitter** to TTLs spreads the expiry out.
- **Hot keys.** One celebrity product page can saturate a single cache node. You can replicate that key under several suffixed names, or keep it in L1.
- **Invalidation across tiers.** Deleting the L2 key does not touch the L1 copies on 40 servers or the CDN. Versioned keys, short L1 TTLs and purge APIs are the usual answers.
- **Origin fan-in.** Fifty POPs that all miss on a new asset send fifty requests to the origin. An **origin shield**, a single mid-tier cache, collapses them into one.

### Common mistakes

- Treating hit ratio as a single number. Measure it **per tier and per POP**, as the \`edgeStats\` drill does.
- Caching per-user responses at the CDN. Mark them \`private\`, as the \`is-storable\` drill showed.
- Caching failures, or caching "not found" forever. Errors are never cached, and negative results get a short TTL.
- Assigning cache nodes with \`hash % n\`. Adding one node remaps most keys, and the resulting flood of misses lands on the origin.
`;

const lruContract =
  'Recall the `lru-basic` contract from the Caches module: a `Map` keeps insertion order, so reading a key means deleting it and setting it again (moving it to the newest end), and when the size exceeds capacity you delete `map.keys().next().value`, the least recently used key.';

const drillsList = [
  cx({
    slug: 'effective-latency',
    title: 'Expected latency through cache tiers',
    fn: 'effectiveLatency',
    sig: 'effectiveLatency(tiers, originMs)',
    prompt: code`
      Export \`effectiveLatency(tiers, originMs)\`. \`tiers\` is an ordered array of \`{ hitRate, ms }\` (L1 first). Every request that reaches a tier pays its \`ms\`, and only the misses (\`1 - hitRate\`) continue to the next tier. Requests that miss every tier also pay \`originMs\`.

      Return the expected latency per request, rounded to 2 decimals (\`Math.round(x * 100) / 100\`). With no tiers, every request goes straight to the origin.
    `,
    sol: code`
      export function effectiveLatency(tiers, originMs) {
        let reach = 1;
        let total = 0;
        for (const t of tiers) {
          total += reach * t.ms;
          reach *= 1 - t.hitRate;
        }
        total += reach * originMs;
        return Math.round(total * 100) / 100;
      }
    `,
    tests: [
      ['one tier', 'assert.equal(mod.effectiveLatency([{ hitRate: 0.9, ms: 1 }], 50), 6);'],
      ['two tiers (worked example)', 'assert.equal(mod.effectiveLatency([{ hitRate: 0.8, ms: 0.1 }, { hitRate: 0.5, ms: 2 }], 40), 4.5);'],
      ['no tiers and perfect hit rate', 'assert.equal(mod.effectiveLatency([], 30), 30); assert.equal(mod.effectiveLatency([{ hitRate: 1, ms: 0.5 }, { hitRate: 0.5, ms: 2 }], 100), 0.5);'],
    ],
    hints: ['Track `reach`, the fraction of requests that get this far. It starts at 1.', 'Add `reach * t.ms` for each tier, then multiply `reach` by `1 - t.hitRate`.'],
    why: 'Each tier only sees the traffic the tiers above it missed, so costs combine as a running product rather than an average. The origin term usually dominates even when it is reached rarely, which is why a few extra points of hit ratio near the top matter so much. This is the same reasoning as the round-trip counting in the Measuring Cost module, applied to a whole stack.',
    skills: [SD, 'capacity-estimation'],
  }),
  cx({
    slug: 'origin-qps',
    title: 'Load that reaches the origin',
    fn: 'originQps',
    sig: 'originQps(rps, hitRates)',
    prompt: 'Export `originQps(rps, hitRates)`: given incoming requests per second and the hit rate of each cache tier in order, return how many requests per second still reach the origin, rounded to 2 decimals. Every tier only sees the previous tier\'s misses.',
    sol: code`
      export function originQps(rps, hitRates) {
        let reach = rps;
        for (const h of hitRates) reach *= 1 - h;
        return Math.round(reach * 100) / 100;
      }
    `,
    tests: [
      ['one tier', 'assert.equal(mod.originQps(10000, [0.9]), 1000);'],
      ['stacked tiers', 'assert.equal(mod.originQps(10000, [0.9, 0.5]), 500); assert.equal(mod.originQps(10000, [0.99]), 100);'],
      ['no cache', 'assert.equal(mod.originQps(500, []), 500);'],
    ],
    hints: ['Multiply rps by (1 - h) for every tier.'],
    why: 'Capacity planning starts here: the database has to be sized for what gets through the caches, plus headroom for the day the cache is cold. Going from a 90% to a 99% hit rate turns 1,000 origin QPS into 100. It also means a cache flush multiplies origin load by 100, which is why cold starts and stampedes are dangerous.',
    skills: [SD, 'capacity-estimation'],
  }),
  cx({
    slug: 'jittered-ttl',
    title: 'Jittered TTLs against synchronized expiry',
    fn: 'jitteredTtl',
    sig: 'jitteredTtl(baseMs, spread, random)',
    prompt: 'Export `jitteredTtl(baseMs, spread, random)`, returning a TTL drawn uniformly from `[baseMs * (1 - spread), baseMs * (1 + spread))` and floored to an integer: `Math.floor(baseMs * (1 - spread + 2 * spread * random()))`. `random` is an injected source of numbers in [0, 1). Call it exactly once.',
    sol: code`
      export function jitteredTtl(baseMs, spread, random) {
        return Math.floor(baseMs * (1 - spread + 2 * spread * random()));
      }
    `,
    tests: [
      ['range edges', 'assert.equal(mod.jitteredTtl(60000, 0.1, () => 0), 54000); assert.equal(mod.jitteredTtl(60000, 0.1, () => 0.5), 60000); assert.equal(mod.jitteredTtl(60000, 0.1, () => 0.75), 63000);'],
      ['zero spread is the base', 'assert.equal(mod.jitteredTtl(1000, 0, () => 0.9), 1000);'],
      ['random called once, result is an integer', 'let n = 0; const r = mod.jitteredTtl(1001, 0.25, () => { n++; return 0.3; }); assert.equal(n, 1); assert.ok(Number.isInteger(r)); assert.equal(r, 900);'],
    ],
    hints: ['At random() = 0.5 the factor is exactly 1.'],
    why: 'When a batch job warms 10,000 keys with the same TTL, they all expire in the same second and the origin receives 10,000 misses at once. Jitter spreads expiry across a window so the reload rate stays smooth. Injecting `random` keeps the function testable, the same discipline the course used for clocks.',
    skills: [SD, 'caching'],
  }),
  cx({
    slug: 'two-tier-cache',
    title: 'An L1 LRU in front of a shared L2',
    fn: 'createTwoTierCache',
    sig: 'createTwoTierCache({ l1Capacity, l2, load })',
    prompt: code`
      Export \`createTwoTierCache({ l1Capacity, l2, load })\`. L1 is a private in-process LRU holding at most \`l1Capacity\` keys. ${lruContract}

      \`l2\` is a shared Map-like store (\`has\`, \`get\`, \`set\`) that several app servers may share. \`load(key)\` reads the origin synchronously. Return \`{ get(key), l1Keys() }\`:
      - \`get\` returns \`{ value, source }\`. On an L1 hit, source is \`'L1'\` and the key is refreshed in the LRU. On an L2 hit, source is \`'L2'\` and the value is promoted into L1. Otherwise call \`load\`, write the value to L2 and L1, and use source \`'ORIGIN'\`.
      - \`l1Keys()\` returns the L1 keys from least to most recently used.
    `,
    sol: code`
      export function createTwoTierCache({ l1Capacity, l2, load }) {
        const l1 = new Map();
        const put = (k, v) => {
          l1.delete(k);
          l1.set(k, v);
          if (l1.size > l1Capacity) l1.delete(l1.keys().next().value);
        };
        return {
          get(key) {
            if (l1.has(key)) {
              const value = l1.get(key);
              put(key, value);
              return { value, source: 'L1' };
            }
            if (l2.has(key)) {
              const value = l2.get(key);
              put(key, value);
              return { value, source: 'L2' };
            }
            const value = load(key);
            l2.set(key, value);
            put(key, value);
            return { value, source: 'ORIGIN' };
          },
          l1Keys: () => [...l1.keys()],
        };
      }
    `,
    tests: [
      ['sources and LRU order', "const loads = []; const c = mod.createTwoTierCache({ l1Capacity: 2, l2: new Map(), load: (k) => { loads.push(k); return k.toUpperCase(); } }); assert.deepStrictEqual(c.get('a'), { value: 'A', source: 'ORIGIN' }); c.get('b'); assert.deepStrictEqual(c.get('a'), { value: 'A', source: 'L1' }); c.get('c'); assert.deepStrictEqual(c.l1Keys(), ['a', 'c'], 'b was least recently used'); assert.deepStrictEqual(c.get('b'), { value: 'B', source: 'L2' }); assert.deepStrictEqual(c.l1Keys(), ['c', 'b']); assert.deepStrictEqual(loads, ['a', 'b', 'c']);"],
      ['two servers share L2', "const shared = new Map(); let loads = 0; const load = (k) => { loads++; return k + '!'; }; const s1 = mod.createTwoTierCache({ l1Capacity: 5, l2: shared, load }); const s2 = mod.createTwoTierCache({ l1Capacity: 5, l2: shared, load }); assert.equal(s1.get('x').source, 'ORIGIN'); assert.deepStrictEqual(s2.get('x'), { value: 'x!', source: 'L2' }); assert.equal(s2.get('x').source, 'L1'); assert.equal(loads, 1); assert.deepStrictEqual(s1.l1Keys(), ['x']);"],
    ],
    hints: ['Write one `put` helper that does the LRU delete/set/evict dance, and use it for every path.', 'An L2 hit must still go through `put` so the value lands in L1.'],
    why: 'This is the shape of most production read paths: a tiny, very fast private cache per server in front of a larger shared one. The second test shows the payoff of the shared tier: server 2 never touches the origin for a key server 1 already loaded. The cost is a second copy to invalidate, which the written review returns to.',
    skills: [SD, 'caching'],
  }),
  cx({
    slug: 'refresh-early',
    title: 'Probabilistic early refresh',
    fn: 'shouldRefreshEarly',
    sig: 'shouldRefreshEarly({ now, expiresAt, computeMs, beta, random })',
    prompt: code`
      Probabilistic early expiration (sometimes called XFetch) avoids stampedes without any locking. Each request rolls a die, and requests close to expiry are increasingly likely to refresh the key before it actually expires. Because only a few requests win that roll, the reloads are spread out instead of all landing at once.

      Export \`shouldRefreshEarly({ now, expiresAt, computeMs, beta, random })\` returning \`now - computeMs * beta * Math.log(random()) >= expiresAt\`. \`random()\` returns a number in (0, 1], so \`-Math.log(random())\` is 0 or more. Call \`random\` exactly once.
    `,
    sol: code`
      export function shouldRefreshEarly({ now, expiresAt, computeMs, beta, random }) {
        return now - computeMs * beta * Math.log(random()) >= expiresAt;
      }
    `,
    tests: [
      ['random = 1 means refresh only once expired', 'assert.equal(mod.shouldRefreshEarly({ now: 999, expiresAt: 1000, computeMs: 50, beta: 1, random: () => 1 }), false); assert.equal(mod.shouldRefreshEarly({ now: 1000, expiresAt: 1000, computeMs: 50, beta: 1, random: () => 1 }), true);'],
      ['an unlucky roll refreshes early', 'assert.equal(mod.shouldRefreshEarly({ now: 900, expiresAt: 1000, computeMs: 50, beta: 1, random: () => Math.exp(-1) }), false); assert.equal(mod.shouldRefreshEarly({ now: 900, expiresAt: 1000, computeMs: 50, beta: 1, random: () => Math.exp(-3) }), true);'],
      ['beta scales eagerness', 'assert.equal(mod.shouldRefreshEarly({ now: 905, expiresAt: 1000, computeMs: 50, beta: 2, random: () => Math.exp(-1) }), true); let n = 0; mod.shouldRefreshEarly({ now: 0, expiresAt: 10, computeMs: 1, beta: 1, random: () => { n++; return 0.5; } }); assert.equal(n, 1);'],
    ],
    hints: ['`Math.log(random())` is negative or zero, so subtracting it moves `now` forward.'],
    why: 'Slow-to-compute keys (large computeMs) and higher beta make early refresh more likely, so expensive values start reloading sooner. Since each request decides independently with its own random roll, the herd is thinned without a lock or coordination between servers. It complements single-flight, which dedupes within one process but cannot stop 40 servers from each doing one reload.',
    skills: [SD, 'caching'],
  }),
  cx({
    slug: 'cdn-cache-key',
    title: 'A CDN cache key that does not fragment',
    fn: 'cdnCacheKey',
    sig: 'cdnCacheKey(url, headers, { keepParams = [], vary = [] } = {})',
    prompt: code`
      In HTTP Caching, \`cache-key-vary\` built a key from the URL plus the Vary header values. A CDN also has to stop tracking parameters such as \`utm_source\` from splitting one page into thousands of keys.

      Export \`cdnCacheKey(url, headers, { keepParams, vary })\`:
      - Parse with \`new URL(url)\`. Start with the lower-cased host plus the pathname.
      - Keep only query parameters whose name is in \`keepParams\`, sorted by name and then by value, written as decoded \`name=value\` pairs joined by \`&\`. Append \`?\` and the pairs only if at least one is kept.
      - For each header name in \`vary\` (in the given order), add \`lowercasename=value\`, where value is \`headers[lowercasename]\` trimmed and lower-cased (\`''\` if absent). Join these with \`;\` and append them after \`|\` if \`vary\` is non-empty.

      Example: \`cdnCacheKey('https://Shop.example.com/p/42?utm_source=x&size=m&color=red', {}, { keepParams: ['size', 'color'] })\` returns \`'shop.example.com/p/42?color=red&size=m'\`.
    `,
    sol: code`
      export function cdnCacheKey(url, headers, { keepParams = [], vary = [] } = {}) {
        const u = new URL(url);
        const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
        const pairs = [...u.searchParams]
          .filter(([k]) => keepParams.includes(k))
          .sort((a, b) => cmp(a[0], b[0]) || cmp(a[1], b[1]));
        const q = pairs.map(([k, v]) => k + '=' + v).join('&');
        const hv = vary
          .map((n) => {
            const name = n.toLowerCase();
            return name + '=' + String(headers[name] ?? '').trim().toLowerCase();
          })
          .join(';');
        return u.host.toLowerCase() + u.pathname + (q ? '?' + q : '') + (vary.length ? '|' + hv : '');
      }
    `,
    tests: [
      ['tracking params dropped, kept params sorted', "assert.equal(mod.cdnCacheKey('https://Shop.example.com/p/42?utm_source=x&size=m&color=red', {}, { keepParams: ['size', 'color'] }), 'shop.example.com/p/42?color=red&size=m');"],
      ['same page, different tracking, same key', "const o = { keepParams: ['page'] }; assert.equal(mod.cdnCacheKey('https://a.com/list?page=2&utm_campaign=x', {}, o), mod.cdnCacheKey('https://a.com/list?fbclid=9&page=2', {}, o)); assert.equal(mod.cdnCacheKey('https://a.com/list?utm_campaign=x', {}, o), 'a.com/list');"],
      ['vary headers normalized', "assert.equal(mod.cdnCacheKey('https://a.com/', { 'accept-encoding': ' GZIP ' }, { vary: ['Accept-Encoding', 'Accept-Language'] }), 'a.com/|accept-encoding=gzip;accept-language=');"],
      ['repeated params sort by value, decoded', "assert.equal(mod.cdnCacheKey('https://a.com/s?tag=b&tag=a%20z', {}, { keepParams: ['tag'] }), 'a.com/s?tag=a z&tag=b');"],
    ],
    hints: ['`[...u.searchParams]` gives decoded `[name, value]` pairs.', 'Sort with a comparator that compares names first and falls back to values.'],
    why: 'Hit ratio at the edge depends on the key as much as on the TTL. Each distinct tracking parameter value creates a separate cache entry for the same page, and every one of them starts as a miss at the origin. An allowlist of meaningful parameters plus normalized Vary values is how CDN cache-key policies work. This is the same normalization `normalize-encoding` applied to one header.',
    skills: [SD, 'caching'],
  }),
  cx({
    slug: 'edge-stats',
    title: 'Hit ratio per point of presence',
    fn: 'edgeStats',
    sig: 'edgeStats(logs)',
    prompt: 'Export `edgeStats(logs)`. Each log entry is `{ pop, status }`, where status is `\'HIT\'`, `\'STALE\'` or `\'MISS\'`. Return an object keyed by pop (in first-seen order) of `{ hits, misses, ratio }`. HIT and STALE both count as hits because the edge served them. `ratio` is `hits / (hits + misses)` rounded to 3 decimals.',
    sol: code`
      export function edgeStats(logs) {
        const out = {};
        for (const { pop, status } of logs) {
          const s = (out[pop] ??= { hits: 0, misses: 0, ratio: 0 });
          if (status === 'MISS') s.misses++;
          else s.hits++;
        }
        for (const s of Object.values(out)) s.ratio = Math.round((s.hits / (s.hits + s.misses)) * 1000) / 1000;
        return out;
      }
    `,
    tests: [
      ['per pop', "assert.deepStrictEqual(mod.edgeStats([{ pop: 'fra', status: 'HIT' }, { pop: 'iad', status: 'MISS' }, { pop: 'fra', status: 'STALE' }, { pop: 'fra', status: 'MISS' }, { pop: 'iad', status: 'HIT' }]), { fra: { hits: 2, misses: 1, ratio: 0.667 }, iad: { hits: 1, misses: 1, ratio: 0.5 } });"],
      ['order and empty', "assert.deepStrictEqual(Object.keys(mod.edgeStats([{ pop: 'syd', status: 'MISS' }, { pop: 'ams', status: 'HIT' }])), ['syd', 'ams']); assert.deepStrictEqual(mod.edgeStats([]), {});"],
    ],
    hints: ['Use `??=` to create the per-pop counter the first time a pop appears.', 'Compute ratios in a second pass once all counts are known.'],
    why: 'A global hit ratio of 95% can hide one region at 40% because of a misconfigured Vary or a newly added POP. Breaking metrics down by the dimension you operate on is the first habit of observability. Counting STALE as a hit is a policy choice: the user was served from the edge even though a background revalidation followed.',
    skills: [SD, 'observability'],
  }),
  cx({
    slug: 'origin-shield',
    title: 'Simulate an origin shield',
    fn: 'originFetches',
    sig: 'originFetches(events, { shield })',
    prompt: code`
      Simulate a CDN where every POP has its own cache that never expires. \`events\` is an ordered array of \`{ pop, key }\` requests. Export \`originFetches(events, { shield })\` returning how many times the origin is fetched.
      - Without a shield (\`shield: false\`), a POP miss fetches from the origin and stores the key at that POP.
      - With a shield (\`shield: true\`), a POP miss asks the single shield cache. Only a shield miss fetches from the origin. Both the shield and the POP store the key.
    `,
    sol: code`
      export function originFetches(events, { shield }) {
        const pops = new Map();
        const mid = new Set();
        let origin = 0;
        for (const { pop, key } of events) {
          if (!pops.has(pop)) pops.set(pop, new Set());
          const cache = pops.get(pop);
          if (cache.has(key)) continue;
          cache.add(key);
          if (shield) {
            if (mid.has(key)) continue;
            mid.add(key);
          }
          origin++;
        }
        return origin;
      }
    `,
    tests: [
      ['shield collapses POP misses', "const ev = [{ pop: 'a', key: 'k1' }, { pop: 'b', key: 'k1' }, { pop: 'c', key: 'k1' }, { pop: 'a', key: 'k1' }, { pop: 'b', key: 'k2' }, { pop: 'c', key: 'k2' }]; assert.equal(mod.originFetches(ev, { shield: false }), 5); assert.equal(mod.originFetches(ev, { shield: true }), 2);"],
      ['single POP gains nothing', "const ev = [{ pop: 'a', key: 'x' }, { pop: 'a', key: 'y' }, { pop: 'a', key: 'x' }]; assert.equal(mod.originFetches(ev, { shield: false }), 2); assert.equal(mod.originFetches(ev, { shield: true }), 2); assert.equal(mod.originFetches([], { shield: true }), 0);"],
    ],
    hints: ['Keep a Map from pop to a Set of cached keys, plus one Set for the shield.'],
    why: 'Without a shield, the origin sees one miss per POP per key, so 50 POPs means up to 50 origin fetches for each new asset. A shield is one more tier that all POPs share, so it turns that fan-in back into one fetch per key. This is the same "only misses continue downward" rule as `originQps`, applied to topology instead of percentages.',
    skills: [SD, 'scalability'],
  }),
  cx({
    slug: 'versioned-keys',
    title: 'Invalidate a namespace with versioned keys',
    fn: 'createVersionedCache',
    sig: 'createVersionedCache()',
    prompt: code`
      In the Caches module, \`invalidate-prefix\` scanned every key to delete a prefix. Distributed caches usually cannot scan, so instead they put a version number in the key.

      Export \`createVersionedCache()\` returning \`{ keyFor(ns, id), set(ns, id, value), get(ns, id), bump(ns), size() }\`:
      - Each namespace starts at version 1. \`keyFor\` returns \`ns + ':v' + version + ':' + id\`.
      - \`set\` and \`get\` use \`keyFor\` against one internal Map. \`get\` returns \`undefined\` when the key is absent.
      - \`bump(ns)\` increments that namespace's version, so its old entries become unreachable. It deletes nothing, so \`size()\` (the internal Map's size) still counts them until something evicts them.
    `,
    sol: code`
      export function createVersionedCache() {
        const versions = new Map();
        const store = new Map();
        const keyFor = (ns, id) => ns + ':v' + (versions.get(ns) ?? 1) + ':' + id;
        return {
          keyFor,
          set(ns, id, value) {
            store.set(keyFor(ns, id), value);
          },
          get(ns, id) {
            return store.get(keyFor(ns, id));
          },
          bump(ns) {
            versions.set(ns, (versions.get(ns) ?? 1) + 1);
          },
          size: () => store.size,
        };
      }
    `,
    tests: [
      ['keys carry versions', "const c = mod.createVersionedCache(); assert.equal(c.keyFor('product', 7), 'product:v1:7'); c.bump('product'); assert.equal(c.keyFor('product', 7), 'product:v2:7'); assert.equal(c.keyFor('user', 7), 'user:v1:7');"],
      ['bump hides old entries without deleting', "const c = mod.createVersionedCache(); c.set('product', 1, 'old'); c.set('user', 1, 'u'); assert.equal(c.get('product', 1), 'old'); c.bump('product'); assert.equal(c.get('product', 1), undefined); assert.equal(c.get('user', 1), 'u'); c.set('product', 1, 'new'); assert.equal(c.get('product', 1), 'new'); assert.equal(c.size(), 3);"],
      ['orphaned entries still count in size', "const c = mod.createVersionedCache(); c.set('p', 1, 'a'); c.set('p', 2, 'b'); c.bump('p'); c.bump('p'); assert.equal(c.keyFor('p', 1), 'p:v3:1'); c.set('p', 1, 'c'); assert.equal(c.size(), 3); assert.equal(c.get('p', 1), 'c'); assert.equal(c.get('q', 1), undefined);"],
    ],
    hints: ["Keep a version per namespace and put it inside every key. Bumping the version makes old keys unreachable without deleting them.", 'Store versions in their own Map, defaulting to 1.'],
    why: 'Bumping one counter invalidates a whole namespace in O(1), with no scan and no coordination with the nodes holding the data. The orphaned entries are reclaimed by LRU eviction or TTL, which is why `size()` still counts them. In a real system the version itself lives in the shared tier, so every server sees the bump.',
    skills: [SD, 'caching'],
  }),
  cx({
    slug: 'moved-keys',
    title: 'Why hash % n hurts when you add a cache node',
    fn: 'movedKeys',
    sig: 'movedKeys(keys, before, after)',
    prompt: code`
      Assign keys to cache nodes with \`fnv1a(key) % n\`, using the numeric FNV-1a hash from \`make-etag\` in HTTP Caching (start with \`h = 0x811c9dc5\`, and for each char code: \`h ^= c; h = Math.imul(h, 0x01000193) >>> 0\`; return \`h\` as a number, not hex).

      Export \`movedKeys(keys, before, after)\` returning how many keys land on a different node when the cluster changes from \`before\` nodes to \`after\` nodes.
    `,
    sol: code`
      function fnv1a(s) {
        let h = 0x811c9dc5;
        for (let i = 0; i < s.length; i++) {
          h ^= s.charCodeAt(i);
          h = Math.imul(h, 0x01000193) >>> 0;
        }
        return h;
      }

      export function movedKeys(keys, before, after) {
        return keys.filter((k) => fnv1a(k) % before !== fnv1a(k) % after).length;
      }
    `,
    tests: [
      ['small set', "assert.equal(mod.movedKeys(['a', 'b', 'c', 'd', 'e'], 2, 3), 3); assert.equal(mod.movedKeys(['a', 'b'], 5, 5), 0);"],
      ['adding one node to four moves about 80%', "const keys = Array.from({ length: 1000 }, (_, i) => 'user:' + i); assert.equal(mod.movedKeys(keys, 4, 5), 797);"],
      ['doubling moves about half', "const keys = Array.from({ length: 1000 }, (_, i) => 'user:' + i); assert.equal(mod.movedKeys(keys, 4, 8), 498);"],
    ],
    hints: ["A key moves when its node index differs between the two cluster sizes.", 'Compute the node index under both cluster sizes and count the disagreements.'],
    why: 'Going from 4 to 5 nodes moves roughly 4/5 of all keys, so the cache is effectively flushed at the moment you added capacity, and every one of those misses lands on the origin. Consistent hashing (covered in Algorithms and System Design Fundamentals) moves only about 1/n of keys. This drill measures the problem that technique solves.',
    skills: [SD, 'partitioning'],
  }),
];

const readPathChallenge = codeEx({
  slug: 'read-path-challenge',
  title: 'Challenge: a stampede-proof cache tier',
  difficulty: 3,
  prompt: code`
    Combine three pieces from this course into one cache tier: the LRU from \`lru-basic\`, the per-entry TTL from \`ttl-lru\`, and the shared in-flight promise from \`single-flight\`.

    Export \`createReadPath({ now, random, capacity, ttlMs, jitter, load })\` returning \`{ get(key), stats() }\`. \`load(key)\` returns a promise for the origin value.
    - **Fresh hit**: an entry is fresh while \`now() < expiresAt\`. \`get\` resolves to its value, refreshes its LRU position and counts a hit.
    - **Otherwise** (missing or expired) it counts a miss. If a load for that key is already in flight, \`get\` awaits the same promise. Otherwise it calls \`load\` once (counting a load).
    - **On load success**: store the value with \`expiresAt = now() + Math.floor(ttlMs * (1 - jitter + 2 * jitter * random()))\` (now() read at completion, random called once per store). Then evict least-recently-used entries while the size exceeds \`capacity\`, counting each eviction.
    - **On load failure**: nothing is cached, every waiter rejects with the error, and the next \`get\` starts a fresh load.
    - \`stats()\` returns \`{ hits, misses, loads, evictions }\`.
  `,
  starter: 'export function createReadPath({ now, random, capacity, ttlMs, jitter, load }) {\n  // your code here\n}\n',
  solution: code`
    export function createReadPath({ now, random, capacity, ttlMs, jitter, load }) {
      const entries = new Map(); // key -> { value, expiresAt }, oldest first
      const inflight = new Map();
      const s = { hits: 0, misses: 0, loads: 0, evictions: 0 };

      function start(key) {
        s.loads++;
        const p = Promise.resolve()
          .then(() => load(key))
          .then(
            (value) => {
              inflight.delete(key);
              const ttl = Math.floor(ttlMs * (1 - jitter + 2 * jitter * random()));
              entries.delete(key);
              entries.set(key, { value, expiresAt: now() + ttl });
              while (entries.size > capacity) {
                entries.delete(entries.keys().next().value);
                s.evictions++;
              }
              return value;
            },
            (err) => {
              inflight.delete(key);
              throw err;
            }
          );
        inflight.set(key, p);
        return p;
      }

      return {
        async get(key) {
          const e = entries.get(key);
          if (e && now() < e.expiresAt) {
            s.hits++;
            entries.delete(key);
            entries.set(key, e);
            return e.value;
          }
          s.misses++;
          return inflight.get(key) ?? start(key);
        },
        stats: () => ({ ...s }),
      };
    }
  `,
  tests: [
    { name: 'concurrent misses share one load', code: "assert.equal(typeof mod.createReadPath, 'function', 'export createReadPath'); const calls = []; const rp = mod.createReadPath({ now: () => 0, random: () => 0.5, capacity: 10, ttlMs: 1000, jitter: 0, load: async (k) => { calls.push(k); return k + '!'; } }); const got = await Promise.all([rp.get('a'), rp.get('a'), rp.get('a')]); assert.deepStrictEqual(got, ['a!', 'a!', 'a!']); assert.deepStrictEqual(calls, ['a']); assert.equal(await rp.get('a'), 'a!'); assert.deepStrictEqual(rp.stats(), { hits: 1, misses: 3, loads: 1, evictions: 0 });" },
    { name: 'jittered expiry', code: "let t = 0; let n = 0; const rp = mod.createReadPath({ now: () => t, random: () => 0, capacity: 10, ttlMs: 1000, jitter: 0.2, load: async (k) => k + ++n }); assert.equal(await rp.get('k'), 'k1'); t = 799; assert.equal(await rp.get('k'), 'k1', 'expiresAt = 0 + floor(1000 * 0.8) = 800'); t = 800; assert.equal(await rp.get('k'), 'k2'); assert.equal(rp.stats().loads, 2);" },
    { name: 'LRU eviction by recency', code: "const calls = []; const rp = mod.createReadPath({ now: () => 0, random: () => 0.5, capacity: 2, ttlMs: 1000, jitter: 0.1, load: async (k) => { calls.push(k); return k; } }); await rp.get('a'); await rp.get('b'); await rp.get('a'); await rp.get('c'); await rp.get('a'); await rp.get('b'); assert.deepStrictEqual(calls, ['a', 'b', 'c', 'b'], 'b was least recently used when c arrived'); assert.deepStrictEqual(rp.stats(), { hits: 2, misses: 4, loads: 4, evictions: 2 });" },
    { name: 'failures are shared, not cached', code: "let fail = true; let loads = 0; const rp = mod.createReadPath({ now: () => 0, random: () => 0.5, capacity: 5, ttlMs: 1000, jitter: 0, load: async () => { loads++; if (fail) throw new Error('db down'); return 'ok'; } }); const r = await Promise.allSettled([rp.get('x'), rp.get('x')]); assert.deepStrictEqual(r.map((x) => x.status), ['rejected', 'rejected']); assert.equal(r[1].reason.message, 'db down'); assert.equal(loads, 1); fail = false; assert.equal(await rp.get('x'), 'ok'); assert.equal(loads, 2);" },
    { name: 'random is used once per store, stats are copies', code: "let rolls = 0; const rp = mod.createReadPath({ now: () => 0, random: () => { rolls++; return 0.5; }, capacity: 5, ttlMs: 100, jitter: 0.5, load: async (k) => k }); await Promise.all([rp.get('a'), rp.get('a'), rp.get('b')]); await rp.get('a'); assert.equal(rolls, 2); const st = rp.stats(); st.hits = 99; assert.equal(rp.stats().hits, 1);" },
  ],
  hints: [
    'Keep two Maps: `entries` (insertion order doubles as LRU order) and `inflight` (key to promise).',
    'Register the in-flight promise synchronously inside `get`, before any `await`, so callers in the same tick find it.',
    'Delete the in-flight entry in both the success and failure handlers, and only store on success.',
  ],
  explanation:
    'This is the cache tier a production service puts in front of its database, assembled from parts you already built. Single-flight caps origin load for a hot key at one request per expiry, no matter how many callers arrive. Jitter spreads expiries so keys warmed together do not reload together. The LRU bound keeps memory predictable. Refusing to cache failures means a brief database blip does not poison the cache for a full TTL, and sharing the rejection means the blip does not turn into a retry storm.',
  skills: [SD, 'caching'],
});

const negativeCache = cx({
  slug: 'negative-cache',
  title: 'Negative caching for missing keys',
  fn: 'createNegativeCache',
  sig: 'createNegativeCache({ now, load, ttlMs, negativeTtlMs })',
  reviewOf: `${C}/read-path-challenge`,
  prompt: code`
    The read-path challenge protected the origin from many requests for a *present* key. Bots and broken links cause the opposite problem: many requests for keys that do not exist. If "not found" is never cached, every one of those requests reaches the database.

    Export \`createNegativeCache({ now, load, ttlMs, negativeTtlMs })\` returning \`{ get(key), loads() }\`. \`load(key)\` is synchronous and returns a value or \`null\` for "not found".
    - A cached result is served while \`now() < expiresAt\`.
    - On a miss, call \`load\`. A non-null value is cached for \`ttlMs\`, and \`null\` is cached for \`negativeTtlMs\` (usually much shorter).
    - \`get\` returns the value or \`null\`. \`loads()\` returns how many times \`load\` has run.
  `,
  sol: code`
    export function createNegativeCache({ now, load, ttlMs, negativeTtlMs }) {
      const store = new Map();
      let count = 0;
      return {
        get(key) {
          const e = store.get(key);
          if (e && now() < e.expiresAt) return e.value;
          count++;
          const value = load(key);
          store.set(key, { value, expiresAt: now() + (value === null ? negativeTtlMs : ttlMs) });
          return value;
        },
        loads: () => count,
      };
    }
  `,
  tests: [
    ['not-found results are cached briefly', "let t = 0; const db = { a: 'A' }; const c = mod.createNegativeCache({ now: () => t, load: (k) => db[k] ?? null, ttlMs: 60000, negativeTtlMs: 5000 }); for (let i = 0; i < 100; i++) assert.equal(c.get('ghost'), null); assert.equal(c.loads(), 1); t = 4999; c.get('ghost'); assert.equal(c.loads(), 1); t = 5000; c.get('ghost'); assert.equal(c.loads(), 2);"],
    ['present values use the long TTL, and a created key appears after the negative TTL', "let t = 0; const db = {}; const c = mod.createNegativeCache({ now: () => t, load: (k) => db[k] ?? null, ttlMs: 60000, negativeTtlMs: 1000 }); assert.equal(c.get('new'), null); db.new = 'N'; t = 500; assert.equal(c.get('new'), null, 'still negatively cached'); t = 1000; assert.equal(c.get('new'), 'N'); t = 50000; assert.equal(c.get('new'), 'N'); assert.equal(c.loads(), 2);"],
    ['a positive entry is reloaded at exactly ttlMs', "let t = 0; const db = { a: 'A' }; const c = mod.createNegativeCache({ now: () => t, load: (k) => db[k] ?? null, ttlMs: 100, negativeTtlMs: 10 }); assert.equal(c.get('a'), 'A'); t = 99; assert.equal(c.get('a'), 'A'); assert.equal(c.loads(), 1); db.a = 'A2'; t = 100; assert.equal(c.get('a'), 'A2'); assert.equal(c.loads(), 2);"],
  ],
  hints: ["Cache the not-found result as well, just with a shorter expiry than a real value.", 'Store `{ value, expiresAt }` for both outcomes and pick the TTL from whether the value is null.'],
  why: 'A cache that only stores hits gives no protection against a flood of lookups for missing ids, and that flood is a common way to overload a database. A short negative TTL bounds how long a newly created record stays invisible, trading a little freshness for a lot of origin protection. Like the challenge, this keeps the origin load per key bounded no matter how many requests arrive.',
  skills: [SD, 'caching'],
});

const review = writtenEx({
  slug: 'review-cache-rollout',
  title: 'Design review: caching a product page for a flash sale',
  difficulty: 2,
  format: 'pr-review',
  skills: [SD, 'caching'],
  prompt: code`
    Your team proposes this read path for product pages ahead of a midnight flash sale (expected 20,000 requests per second, about 300 hot products):

    - CDN: \`Cache-Control: public, max-age=3600\` on the full product page, cache key = full URL including query string.
    - Each of 40 app servers: an in-process LRU (10,000 entries, TTL exactly 10 minutes, warmed by a script at 23:50).
    - Redis: product JSON, TTL 10 minutes. On a price update, the admin service deletes the Redis key.
    - Postgres: the source of truth, comfortable at about 800 queries per second.

    Write a review: identify at least three concrete failure modes you expect at midnight or during the sale, explain the mechanism of each using this lesson's tools, and propose specific changes.
  `,
  starter: 'Failure modes:\n\nMechanism of each:\n\nProposed changes:\n\nWhat to measure during the sale:\n',
  rubric: [
    { id: 'stale-price', label: 'Notes that deleting the Redis key leaves stale prices in 40 L1 caches (up to 10 min) and at the CDN (up to 1 h), and proposes versioned keys, a purge or broadcast invalidation, or shorter TTLs for price data.' },
    { id: 'sync-expiry', label: 'Identifies that keys warmed at 23:50 with an identical 10-minute TTL expire together at midnight, and proposes TTL jitter or early refresh.' },
    { id: 'stampede', label: 'Identifies the stampede on hot keys (40 servers times concurrent requests reaching Postgres) and proposes single-flight per server plus stale-while-revalidate or probabilistic early refresh.' },
    { id: 'key-fragmentation', label: 'Points out that keying the CDN on the full query string lets tracking parameters (utm_*, campaign links) fragment the cache, and proposes a parameter allowlist.' },
    { id: 'capacity-math', label: 'Uses hit-ratio math to show what reaches Postgres (for example 20,000 rps at 95% combined hit rate is 1,000 qps, above its 800 qps comfort level), or otherwise quantifies the origin risk.' },
  ],
  solution:
    'Failure modes and mechanisms: (1) Stale prices. The admin service deletes only the Redis key, so the 40 in-process LRUs keep the old price for up to 10 minutes and the CDN keeps the whole page for up to an hour. During a sale, the price is exactly the data that changes. (2) Synchronized expiry. The warm-up script writes every hot product at 23:50 with an identical 10-minute TTL, so all 300 keys expire on all 40 servers at 00:00, which is the moment traffic peaks. (3) Stampede. When a hot key expires, every concurrent request on every server misses together. Without single-flight, Postgres sees hundreds of identical queries per key. Even with single-flight, it sees up to 40 (one per server). (4) CDN fragmentation. Sale emails add utm_* parameters, so keying on the full URL turns one product into thousands of cache entries that all miss. (5) Capacity. 20,000 rps at a 95% combined hit rate still sends about 1,000 qps to Postgres, above its 800 qps comfort level, and the midnight expiry briefly pushes that toward 20,000. Changes: separate price from the cacheable page (a short-TTL price fragment, or versioned keys bumped on update together with a CDN purge). Use a parameter allowlist for the CDN key. Add jitter (for example plus or minus 20%) to every TTL and warm keys with staggered expiry. Add single-flight per server and stale-while-revalidate (serve the old value while one request refreshes), or probabilistic early refresh, so expiry never causes a synchronous miss. Add short negative caching for missing ids. Measure hit ratio per tier and per POP, origin QPS, p99 latency and load counts per key during the sale, with an alert when origin QPS approaches 800.',
  hints: ['Walk one price update and one key expiry through every tier.', 'Do the arithmetic: how many requests reach Postgres at midnight?'],
  explanation:
    'Most caching incidents come from the interaction between tiers, not from one cache. Invalidation that reaches only one tier, expiry that is synchronized by a warm-up script, and keys fragmented by marketing links all show up only at scale. Each fix maps onto a drill from this lesson (versioned keys, jitter, single-flight and early refresh, CDN key allowlists), and the hit-ratio math tells you whether the origin survives what the caches let through.',
});

export default lesson('systems-view', 'Systems view: performance and caching at scale', EXPLANATION, [
  quiz({
    slug: 'quiz-stampede',
    prompt: 'A product key with heavy traffic expires. 2,000 in-flight requests across 40 servers all miss and query the database at the same instant. What is this called, and which technique from this course limits it inside one server?',
    options: [
      'A cache stampede. Single-flight (sharing one in-flight load per key) limits it to one load per server.',
      'Cache fragmentation. A Vary header limits it.',
      'Write amplification. Write-through caching limits it.',
      'A cold start. Raising max-age limits it.',
    ],
    answer: 0,
    hints: ['Think of the `single-flight` drill from Async Memoization.'],
    skills: [SD, 'caching'],
    explanation:
      'Many concurrent misses for the same key are a stampede (thundering herd). Single-flight makes every caller in a process await one shared promise, so each server sends one query instead of fifty. Across servers you still get up to one load per server, which is why early refresh and stale-while-revalidate are layered on top.',
  }),
  quiz({
    slug: 'quiz-hit-ratio',
    prompt: 'Your service receives 50,000 requests per second. Improving the combined cache hit ratio from 98% to 99.5% changes origin traffic how?',
    options: ['From 1,000 to 250 requests per second', 'From 1,000 to 975 requests per second', 'From 49,000 to 49,750 requests per second', 'It barely changes, because hit ratio only affects latency'],
    answer: 0,
    hints: ['Origin load is rps times the miss ratio.'],
    skills: [SD, 'capacity-estimation'],
    explanation:
      'The origin sees the misses: 50,000 x 0.02 = 1,000 rps, versus 50,000 x 0.005 = 250 rps. A 1.5-point hit-ratio gain cut origin load by 75%. Near the top, hit ratio is best thought of as a miss ratio, and halving the miss ratio halves the origin.',
  }),
  quiz({
    slug: 'quiz-origin-shield',
    prompt: 'A CDN has 60 points of presence. A newly published video segment becomes popular everywhere at once. What does adding an origin shield change?',
    options: [
      'Origin fetches drop from up to 60 per segment to about 1, because POP misses go through one shared mid-tier cache',
      'Every POP now caches the segment for longer',
      'Users get lower latency on cache hits',
      'Nothing, because shields only help with private responses',
    ],
    answer: 0,
    hints: ['Look at the `originFetches` simulation.'],
    skills: [SD, 'scalability'],
    explanation:
      'Each POP misses independently, so without a shield the origin sees one request per POP. A shield is a tier that all POPs share, so only its own miss reaches the origin. Edge hit latency is unchanged. The shield protects the origin, not the user.',
  }),
  quiz({
    slug: 'quiz-private-tier',
    prompt: 'Which response should never be stored at the CDN tier, but may still be cached in a per-user or per-session cache on the app server?',
    options: [
      'GET /account/orders, which returns the signed-in user\'s orders',
      'GET /products/42, which is the same for everyone',
      'GET /static/app.4f9f2cab.js, a fingerprinted asset',
      'GET /robots.txt',
    ],
    answer: 0,
    hints: ['Who is allowed to see the response?'],
    skills: [SD, 'caching'],
    explanation:
      'A shared cache must never serve one user\'s data to another, so per-user responses carry `Cache-Control: private` (as in the `is-storable` drill) and are cached, if at all, in a tier keyed by user. Product pages, fingerprinted assets and robots.txt are identical for every user and are ideal CDN content.',
  }),
  outputEx({
    slug: 'output-tier-math',
    difficulty: 2,
    code: code`
      function latency(tiers, originMs) {
        let reach = 1, total = 0;
        for (const t of tiers) { total += reach * t.ms; reach *= 1 - t.hitRate; }
        return Math.round((total + reach * originMs) * 100) / 100;
      }
      const l1 = { hitRate: 0.5, ms: 0.1 };
      const l2 = { hitRate: 0.9, ms: 1 };
      console.log(latency([], 40));
      console.log(latency([l2], 40));
      console.log(latency([l1, l2], 40));
      console.log(Math.round(10000 * (1 - 0.5) * (1 - 0.9)));
    `,
    hints: ['With only L2: 1 + 0.1 * 40.', 'Adding L1 halves the traffic that reaches L2 and the origin.'],
    skills: [SD, 'capacity-estimation'],
    explanation:
      'No cache costs 40 ms. With L2 alone, every request pays 1 ms and 10% also pay 40 ms, which gives 5. Adding L1 costs 0.1 ms for everyone but halves the rest: 0.1 + 0.5 x 1 + 0.05 x 40 = 2.6. The last line is the origin load for 10,000 rps: only 5% of requests miss both tiers, so 500 reach it.',
  }),
  outputEx({
    slug: 'output-modulo-remap',
    difficulty: 2,
    code: code`
      // user ids are already well-spread numbers, so use them as the hash
      const ids = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];
      const on3 = ids.map((id) => id % 3);
      const on4 = ids.map((id) => id % 4);
      console.log(on3.join(' '));
      console.log(on4.join(' '));
      const stayed = ids.filter((id, i) => on3[i] === on4[i]);
      console.log(stayed.join(','), '-', ids.length - stayed.length + ' of ' + ids.length + ' moved');
    `,
    hints: ['A key stays only if `id % 3 === id % 4`, which happens when `id % 12` is 0, 1 or 2.'],
    skills: [SD, 'partitioning'],
    explanation:
      'With three nodes the ids cycle 1 2 0, and with four they cycle 2 3 0 1. They agree only for 12, 13 and 14, where id % 12 is 0, 1 or 2, so 9 of the 12 keys move to a different node. In a cache cluster, every moved key is a miss that lands on the origin right after you added capacity. Consistent hashing exists to move only about 1/n of the keys instead.',
  }),
  ...drillsList,
  readPathChallenge,
  negativeCache,
  review,
]);
