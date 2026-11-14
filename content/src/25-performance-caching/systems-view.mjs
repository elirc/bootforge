import { lesson, codeEx, quiz, outputEx, code } from '../_lib.mjs';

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

Everything in this course so far ran inside one process. The **Caches** module sized LRU and TTL policies, **Memoization** shared one in-flight promise between concurrent callers (single-flight), and **HTTP Caching** built cache keys from \`Vary\`. A production read path stacks these same pieces into **tiers**:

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

- Treating hit ratio as a single number. Measure it **per tier and per POP**, because one cold region can hide behind a healthy global average.
- Caching per-user responses at the CDN. Mark them \`private\`, as the \`is-storable\` drill showed.
- Caching failures, or caching "not found" forever, by accident. An error is stored only when the origin gives it explicit freshness (a 503 with \`max-age=5\` during an outage), and negative results get a short TTL.
- Sharding cache nodes with \`hash % n\`. Adding one node remaps most keys, and the flood of misses lands on the origin (the system-design track covers consistent hashing).
`;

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
];

export default lesson('systems-view', 'Systems view: performance and caching at scale', EXPLANATION, [
  quiz({
    slug: 'quiz-stampede',
    prompt: 'A product key with heavy traffic expires. 2,000 in-flight requests across 40 servers all miss and query the database at the same instant. What is this called, and which technique from this course limits it inside one server?',
    options: [
      'A cache stampede. Single-flight (one shared in-flight load per key) limits it to one load per server.',
      'Cache fragmentation. Adding a Vary header to the product key limits it.',
      'Write amplification. Switching to write-through caching limits it.',
      'A cold start. Raising max-age on the product key limits it.',
    ],
    answer: 0,
    hints: ['Think of the `single-flight` drill from the Memoization module.'],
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
    slug: 'quiz-private-tier',
    prompt: 'Which response should never be stored at the CDN tier, but may still be cached in a per-user or per-session cache on the app server?',
    options: [
      'GET /account/orders, the signed-in user\'s orders',
      'GET /products/42, which is the same for every visitor and language',
      'GET /static/app.4f9f2cab.js, a fingerprinted asset that never changes',
      'GET /robots.txt, served identically to every crawler and browser',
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
  ...drillsList,
]);
