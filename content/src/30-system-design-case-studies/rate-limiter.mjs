import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref } from './_cs.mjs';

const M = 'rate-limiter';

// ---------- Lesson 1: algorithms per key ----------

const algorithms = lesson(
  'algorithms',
  'Token bucket and sliding windows per key',
  `
## What you already know

- **API Design & Data Contracts**: "The refill formula", "One bucket step", "Fixed-window counter", "Compute Retry-After" and "Rate-limit headers". You already wrote a single token bucket and the headers that report it.
- **Performance & Caching**: "Sliding-window rate limiter", which kept a log of timestamps for one caller.
- **Functions Deep Dive**: closures, which hold each limiter's private state.
- **HTTP & REST**: \`429 Too Many Requests\` and \`Retry-After\`.

This module turns those single-caller functions into a **rate-limiter service**: a shared component that every API node asks "may key K make a request now?", for millions of keys.

## Requirements

**Functional:** limit by key (user id, API key, IP), with different limits per plan; answer allow/deny plus remaining quota and retry time.
**Non-functional:** the check sits in front of every request, so it must add well under a millisecond; it must keep working (or fail predictably) when its storage is down; memory per key must be small, because there may be 10 million active keys.

## Choosing an algorithm

| algorithm | state per key | behavior |
|---|---|---|
| fixed window | 1 counter | simple, but allows 2x the limit across a window boundary |
| sliding log | 1 timestamp per request | exact, but memory grows with the limit |
| sliding window counter | 2 counters | close approximation, constant memory |
| token bucket | tokens + last refill time | allows bursts up to capacity, smooth average rate |

### Worked example: a per-key token bucket

\`\`\`js
function createTokenBucketLimiter({ capacity, ratePerSec, now }) {
  const buckets = new Map();                       // key -> { tokens, last }
  return {
    allow(key) {
      const t = now();
      const b = buckets.get(key) ?? { tokens: capacity, last: t };
      const tokens = Math.min(capacity, b.tokens + ((t - b.last) * ratePerSec) / 1000);
      const allowed = tokens >= 1;
      buckets.set(key, { tokens: allowed ? tokens - 1 : tokens, last: t });
      return { allowed, remaining: Math.floor(allowed ? tokens - 1 : tokens) };
    },
  };
}
\`\`\`

Line by line: a new key starts with a full bucket. Refill is computed lazily from elapsed time (no timers per key, which would never scale to millions of keys). A request spends one token if there is one. The stored state is just two numbers, about 16 bytes per key, so 10 million keys fit in a few hundred megabytes.

The sliding window counter keeps the count for the previous and current fixed windows and **weights** the previous one by how much of it still overlaps the sliding window: \`estimate = prev * (windowMs - elapsed) / windowMs + curr\`.

### Common mistakes

- Running a timer per key to refill tokens. Compute refill from timestamps instead.
- Logging rejected requests in a sliding log, which lets an attacker keep themselves blocked forever and wastes memory.
- Forgetting to cap tokens at capacity, so a key idle for a day gets a huge burst.
- Reading the real clock inside the limiter; inject \`now\` so tests are deterministic.
`,
  [
    quiz({
      slug: 'quiz-burst',
      prompt: 'A token bucket has capacity 10 and refills 1 token per second. A client is idle for a minute, then sends 15 requests in the same millisecond. How many are allowed?',
      options: ['10', '15', '1', '60'],
      answer: 0,
      hints: ['Tokens never exceed capacity, however long the client idles.'],
      skills: ['rate-limiting'],
      explanation:
        'After a minute the bucket is full at its capacity of 10, not 60. The burst spends all 10 tokens and the other 5 requests are rejected until tokens refill. Capacity sets the burst size; the rate sets the long-run average.',
    }),
    quiz({
      slug: 'quiz-window-edge',
      prompt: 'A fixed-window limiter allows 100 requests per minute, with windows starting on the minute. What is the most a client can send within any 2-second span?',
      options: ['200: 100 at 0:59 and 100 at 1:00', '100', '101', '3'],
      answer: 0,
      hints: ['Two windows meet at the minute boundary.'],
      skills: ['rate-limiting'],
      explanation:
        'The counter resets at the boundary, so a client can spend a full window at the end of one minute and another full window at the start of the next. Sliding logs, sliding window counters and token buckets all smooth out this edge effect.',
    }),
    quiz({
      slug: 'quiz-memory',
      prompt: 'You have 10 million active keys, each limited to 1,000 requests per hour. Which algorithm\'s memory grows with that limit?',
      options: [
        'Sliding log: it stores one timestamp per allowed request, up to 1,000 per key',
        'Token bucket',
        'Sliding window counter',
        'Fixed window counter',
      ],
      answer: 0,
      hints: ['Which one stores per-request data rather than counters?'],
      skills: ['capacity-estimation', 'rate-limiting'],
      explanation:
        'A sliding log keeps up to 1,000 timestamps per key: 10M keys x 1,000 x 8 bytes is 80 GB. The counter-based algorithms keep two or three numbers per key, roughly 200-400 MB total. That is why large services use token buckets or sliding window counters.',
    }),
    outputEx({
      slug: 'output-bucket-trace',
      code: code`
        const capacity = 3, ratePerSec = 1;
        let tokens = capacity, last = 0;
        const out = [];
        for (const t of [0, 0, 0, 0, 500, 1000, 1000, 3000]) {
          tokens = Math.min(capacity, tokens + ((t - last) * ratePerSec) / 1000);
          last = t;
          if (tokens >= 1) { tokens -= 1; out.push('Y'); } else out.push('n');
        }
        console.log(out.join(''));
      `,
      difficulty: 2,
      hints: ['Three tokens are spent at t=0.', 'At t=500 there is half a token; at t=1000 one full token.'],
      skills: ['rate-limiting'],
      explanation:
        'Three requests at t=0 spend the bucket and the fourth is rejected. At 500ms only 0.5 tokens have accrued: rejected. At 1000ms there is exactly 1 token: one allowed, the next rejected. By 3000ms 2 tokens have accrued, so the last request is allowed. Output: YYYnnYnY.',
    }),
    fnEx({
      slug: 'refill',
      title: 'Refill a bucket from elapsed time',
      prompt: code`
        Restating the API Design contract: export \`refill(bucket, now, { capacity, ratePerSec })\` where \`bucket\` is \`{ tokens, last }\` (last refill time in ms).
        Return a **new** bucket \`{ tokens: min(capacity, tokens + (now - last) * ratePerSec / 1000), last: now }\`.
      `,
      fn: 'refill',
      cases: [
        { args: [{ tokens: 0, last: 0 }, 500, { capacity: 10, ratePerSec: 2 }], expect: { tokens: 1, last: 500 } },
        { args: [{ tokens: 9, last: 0 }, 5000, { capacity: 10, ratePerSec: 2 }], expect: { tokens: 10, last: 5000 } },
        { args: [{ tokens: 2.5, last: 1000 }, 1000, { capacity: 5, ratePerSec: 1 }], expect: { tokens: 2.5, last: 1000 } },
        { args: [{ tokens: 0, last: 100 }, 350, { capacity: 3, ratePerSec: 4 }], expect: { tokens: 1, last: 350 } },
      ],
      starter: 'export function refill(bucket, now, { capacity, ratePerSec }) {\n  // your code here\n}\n',
      solution: code`
        export function refill(bucket, now, { capacity, ratePerSec }) {
          return { tokens: Math.min(capacity, bucket.tokens + ((now - bucket.last) * ratePerSec) / 1000), last: now };
        }
      `,
      hints: ['Elapsed seconds times rate gives the new tokens.', 'Cap with Math.min.'],
      skills: ['rate-limiting', 'immutability'],
      explanation:
        'Lazy refill means the limiter does no work for idle keys. State is updated only when a request arrives, using the elapsed time since the last update. Returning a new object keeps the function pure and easy to test.',
    }),
    codeEx({
      slug: 'token-bucket-per-key',
      title: 'A token bucket per key',
      prompt: code`
        Export \`createTokenBucketLimiter({ capacity, ratePerSec, now })\` returning \`{ allow(key) }\`.
        Each key has its own bucket, starting **full**. \`allow\` refills from elapsed time (capped at capacity), then spends one token if at least one is available.
        Return \`{ allowed, remaining }\` where \`remaining\` is \`Math.floor\` of the tokens left after the decision.
      `,
      starter: 'export function createTokenBucketLimiter({ capacity, ratePerSec, now }) {\n  // your code here\n}\n',
      solution: code`
        export function createTokenBucketLimiter({ capacity, ratePerSec, now }) {
          const buckets = new Map();
          return {
            allow(key) {
              const t = now();
              const b = buckets.get(key) ?? { tokens: capacity, last: t };
              let tokens = Math.min(capacity, b.tokens + ((t - b.last) * ratePerSec) / 1000);
              const allowed = tokens >= 1;
              if (allowed) tokens -= 1;
              buckets.set(key, { tokens, last: t });
              return { allowed, remaining: Math.floor(tokens) };
            },
          };
        }
      `,
      tests: [
        t('bursts then refills', "assert.equal(typeof mod.createTokenBucketLimiter, 'function', 'export createTokenBucketLimiter'); let t = 0; const l = mod.createTokenBucketLimiter({ capacity: 2, ratePerSec: 1, now: () => t }); assert.deepStrictEqual(l.allow('u'), { allowed: true, remaining: 1 }); assert.deepStrictEqual(l.allow('u'), { allowed: true, remaining: 0 }); assert.deepStrictEqual(l.allow('u'), { allowed: false, remaining: 0 }); t = 1500; assert.deepStrictEqual(l.allow('u'), { allowed: true, remaining: 0 }); t = 100000; assert.deepStrictEqual(l.allow('u'), { allowed: true, remaining: 1 }, 'capped at capacity');"),
        t('keys are independent', "let t = 0; const l = mod.createTokenBucketLimiter({ capacity: 1, ratePerSec: 1, now: () => t }); assert.equal(l.allow('a').allowed, true); assert.equal(l.allow('a').allowed, false); assert.equal(l.allow('b').allowed, true);"),
        t('rejections do not spend tokens', "let t = 0; const l = mod.createTokenBucketLimiter({ capacity: 1, ratePerSec: 2, now: () => t }); l.allow('k'); t = 250; assert.equal(l.allow('k').allowed, false); t = 500; assert.equal(l.allow('k').allowed, true, 'half a token at 250ms plus half at 500ms makes one');"),
      ],
      hints: ['A Map from key to { tokens, last }.', 'New keys default to { tokens: capacity, last: now() }.'],
      skills: ['rate-limiting', 'closures'],
      explanation:
        'This is the API Design bucket multiplied by a Map. Lazy refill means 10 million idle keys cost memory but no CPU. In production the Map lives in a shared store like Redis so every API node sees the same buckets, which the next lesson simulates.',
    }),
    codeEx({
      slug: 'sliding-log-per-key',
      title: 'An exact sliding log per key',
      prompt: code`
        Export \`createSlidingLogLimiter({ limit, windowMs, now })\` returning \`{ allow(key), size(key) }\`.
        \`allow\` first drops the key's timestamps that are \`<= now - windowMs\`, then allows the request if fewer than \`limit\` remain, logging its timestamp. **Rejected requests are not logged.**
        \`size(key)\` returns how many timestamps are currently stored for the key (0 if unknown), without pruning.
      `,
      starter: 'export function createSlidingLogLimiter({ limit, windowMs, now }) {\n  // your code here\n}\n',
      solution: code`
        export function createSlidingLogLimiter({ limit, windowMs, now }) {
          const logs = new Map();
          return {
            allow(key) {
              const t = now();
              const log = (logs.get(key) ?? []).filter((ts) => ts > t - windowMs);
              const allowed = log.length < limit;
              if (allowed) log.push(t);
              logs.set(key, log);
              return allowed;
            },
            size(key) {
              return logs.get(key)?.length ?? 0;
            },
          };
        }
      `,
      tests: [
        t('exact window', "assert.equal(typeof mod.createSlidingLogLimiter, 'function', 'export createSlidingLogLimiter'); let t = 0; const l = mod.createSlidingLogLimiter({ limit: 2, windowMs: 1000, now: () => t }); assert.equal(l.allow('u'), true); t = 400; assert.equal(l.allow('u'), true); t = 999; assert.equal(l.allow('u'), false); t = 1000; assert.equal(l.allow('u'), true, 'the t=0 entry has left the window'); assert.equal(l.size('u'), 2);"),
        t('rejections are not logged; keys independent', "let t = 0; const l = mod.createSlidingLogLimiter({ limit: 1, windowMs: 100, now: () => t }); l.allow('a'); for (t = 10; t < 100; t += 10) assert.equal(l.allow('a'), false); assert.equal(l.size('a'), 1); t = 100; assert.equal(l.allow('a'), true); assert.equal(l.allow('b'), true); assert.equal(l.size('zzz'), 0);"),
        t("size does not prune", "let t = 0; const l = mod.createSlidingLogLimiter({ limit: 3, windowMs: 100, now: () => t }); l.allow('a'); t = 10; l.allow('a'); t = 5000; assert.equal(l.size('a'), 2, 'size only reports what is stored'); assert.equal(l.allow('a'), true); assert.equal(l.size('a'), 1, 'allow pruned the old entries');"),
      ],
      hints: ['Filter the timestamps that are still inside the window.', 'Push only when allowed.'],
      skills: ['rate-limiting'],
      explanation:
        'The sliding log is exact: it never allows more than limit requests in any window. Not logging rejections means a client that keeps hammering still gets back in once old requests age out. Its cost is memory proportional to the limit, which is why it suits small limits like "5 login attempts per 15 minutes".',
    }),
    fnEx({
      slug: 'sliding-estimate',
      title: 'Sliding window counter estimate',
      prompt: code`
        Export \`slidingEstimate({ prevCount, currCount, windowMs, elapsedMs })\`, where \`elapsedMs\` is how far we are into the current fixed window.
        Return \`prevCount * (windowMs - elapsedMs) / windowMs + currCount\`: the previous window counts in proportion to how much of it still overlaps the sliding window.
      `,
      fn: 'slidingEstimate',
      cases: [
        { args: [{ prevCount: 100, currCount: 20, windowMs: 60000, elapsedMs: 15000 }], expect: 95 },
        { args: [{ prevCount: 10, currCount: 0, windowMs: 1000, elapsedMs: 0 }], expect: 10 },
        { args: [{ prevCount: 0, currCount: 5, windowMs: 1000, elapsedMs: 900 }], expect: 5 },
        { args: [{ prevCount: 40, currCount: 3, windowMs: 1000, elapsedMs: 250 }], expect: 33 },
      ],
      starter: 'export function slidingEstimate({ prevCount, currCount, windowMs, elapsedMs }) {\n  // your code here\n}\n',
      solution: code`
        export function slidingEstimate({ prevCount, currCount, windowMs, elapsedMs }) {
          return (prevCount * (windowMs - elapsedMs)) / windowMs + currCount;
        }
      `,
      hints: ['At the start of the window the previous window counts fully; at the end, not at all.'],
      skills: ['rate-limiting'],
      explanation:
        'The estimate assumes the previous window\'s requests were spread evenly. It is not exact, but measurements at large providers have shown the error is small in practice, and it needs only two counters per key regardless of the limit.',
    }),
    codeEx({
      slug: 'sliding-counter-limiter',
      title: 'Sliding window counter limiter',
      prompt: code`
        Export \`createSlidingCounterLimiter({ limit, windowMs, now })\` returning \`{ allow(key) }\` (a boolean).
        Per key keep \`{ window, prev, curr }\` where \`window = Math.floor(now / windowMs)\`:
        - same window: keep counts; next window: \`prev = curr, curr = 0\`; any later window: \`prev = 0, curr = 0\`;
        - \`estimate = prev * (windowMs - now % windowMs) / windowMs + curr\`;
        - allow (and \`curr++\`) only if \`estimate + 1 <= limit\`.
      `,
      starter: 'export function createSlidingCounterLimiter({ limit, windowMs, now }) {\n  // your code here\n}\n',
      solution: code`
        export function createSlidingCounterLimiter({ limit, windowMs, now }) {
          const state = new Map();
          return {
            allow(key) {
              const t = now();
              const w = Math.floor(t / windowMs);
              let s = state.get(key) ?? { window: w, prev: 0, curr: 0 };
              if (w === s.window + 1) s = { window: w, prev: s.curr, curr: 0 };
              else if (w !== s.window) s = { window: w, prev: 0, curr: 0 };
              const estimate = (s.prev * (windowMs - (t % windowMs))) / windowMs + s.curr;
              const allowed = estimate + 1 <= limit;
              state.set(key, allowed ? { ...s, curr: s.curr + 1 } : s);
              return allowed;
            },
          };
        }
      `,
      tests: [
        t('weights the previous window', "assert.equal(typeof mod.createSlidingCounterLimiter, 'function', 'export createSlidingCounterLimiter'); let t = 900; const l = mod.createSlidingCounterLimiter({ limit: 10, windowMs: 1000, now: () => t }); let n = 0; for (let i = 0; i < 12; i++) if (l.allow('u')) n++; assert.equal(n, 10); t = 1500; n = 0; for (let i = 0; i < 10; i++) if (l.allow('u')) n++; assert.equal(n, 5, 'half of the previous 10 still counts'); t = 2000; n = 0; for (let i = 0; i < 10; i++) if (l.allow('u')) n++; assert.equal(n, 5, 'previous window had 5'); t = 5000; n = 0; for (let i = 0; i < 12; i++) if (l.allow('u')) n++; assert.equal(n, 10, 'old windows are forgotten');"),
        t('keys are independent', "let t = 0; const l = mod.createSlidingCounterLimiter({ limit: 1, windowMs: 1000, now: () => t }); assert.equal(l.allow('a'), true); assert.equal(l.allow('a'), false); assert.equal(l.allow('b'), true);"),
        t("weight uses the time left in the window", "let t = 0; const l = mod.createSlidingCounterLimiter({ limit: 4, windowMs: 100, now: () => t }); let n = 0; for (let i = 0; i < 6; i++) if (l.allow('u')) n++; assert.equal(n, 4); t = 125; n = 0; for (let i = 0; i < 5; i++) if (l.allow('u')) n++; assert.equal(n, 1, 'estimate is 4 * 75 / 100 = 3, so one more fits');"),
      ],
      hints: ['Roll the window forward before estimating.', 'Only increment curr when the request is allowed.'],
      skills: ['rate-limiting'],
      explanation:
        'Two counters and a window index per key give a smooth limit with constant memory. The test at t=1500 shows the weighting: half of the previous window still overlaps, so 5 of the 10 earlier requests count against the new budget. This is the algorithm many CDNs and API gateways use.',
    }),
    fnEx({
      slug: 'retry-after',
      title: 'Seconds until the next token',
      prompt: code`
        Export \`retryAfterSeconds(tokens, ratePerSec)\`: 0 if \`tokens >= 1\`, otherwise \`Math.ceil((1 - tokens) / ratePerSec)\`. This becomes the \`Retry-After\` header on a 429, as in API Design.
      `,
      fn: 'retryAfterSeconds',
      cases: [
        { args: [1, 1], expect: 0 },
        { args: [3.2, 1], expect: 0 },
        { args: [0, 1], expect: 1 },
        { args: [0, 0.5], expect: 2 },
        { args: [0.25, 0.5], expect: 2 },
        { args: [0.9, 10], expect: 1 },
        { args: [0, 0.1], expect: 10 },
      ],
      starter: 'export function retryAfterSeconds(tokens, ratePerSec) {\n  // your code here\n}\n',
      solution: code`
        export function retryAfterSeconds(tokens, ratePerSec) {
          return tokens >= 1 ? 0 : Math.ceil((1 - tokens) / ratePerSec);
        }
      `,
      hints: ['How many tokens are missing, and how long does it take to earn them?'],
      skills: ['rate-limiting', 'http-semantics'],
      explanation:
        'Telling clients exactly when to retry prevents them from hammering the service with requests that will be rejected anyway. Rounding up guarantees that a client retrying after the advertised time will have a token.',
    }),
    fnEx({
      slug: 'ratelimit-headers',
      title: 'Rate-limit response headers',
      prompt: code`
        Export \`rateLimitHeaders({ limit, remaining, resetAt, now })\` (times in ms). Return an object of **string** values:
        - \`'RateLimit-Limit'\`, \`'RateLimit-Remaining'\`, and \`'RateLimit-Reset'\` = seconds until \`resetAt\`, rounded up (never below 0);
        - when \`remaining === 0\`, also \`'Retry-After'\` with the same value as \`RateLimit-Reset\`.
      `,
      fn: 'rateLimitHeaders',
      cases: [
        { args: [{ limit: 100, remaining: 42, resetAt: 61000, now: 1000 }], expect: { 'RateLimit-Limit': '100', 'RateLimit-Remaining': '42', 'RateLimit-Reset': '60' } },
        { args: [{ limit: 10, remaining: 0, resetAt: 2500, now: 1000 }], expect: { 'RateLimit-Limit': '10', 'RateLimit-Remaining': '0', 'RateLimit-Reset': '2', 'Retry-After': '2' } },
        { args: [{ limit: 5, remaining: 0, resetAt: 900, now: 1000 }], expect: { 'RateLimit-Limit': '5', 'RateLimit-Remaining': '0', 'RateLimit-Reset': '0', 'Retry-After': '0' } },
      ],
      starter: 'export function rateLimitHeaders({ limit, remaining, resetAt, now }) {\n  // your code here\n}\n',
      solution: code`
        export function rateLimitHeaders({ limit, remaining, resetAt, now }) {
          const reset = String(Math.max(0, Math.ceil((resetAt - now) / 1000)));
          const headers = { 'RateLimit-Limit': String(limit), 'RateLimit-Remaining': String(remaining), 'RateLimit-Reset': reset };
          if (remaining === 0) headers['Retry-After'] = reset;
          return headers;
        }
      `,
      hints: ['Header values are strings.', 'Clamp the reset seconds at 0 for a reset time in the past.'],
      skills: ['http-semantics', 'rate-limiting'],
      explanation:
        'The service returns more than allow or deny: well-behaved clients use these headers to pace themselves, which reduces load on the limiter. Clamping at zero handles clock skew between the limiter and the node building the response.',
    }),
    fnEx({
      slug: 'limiter-memory',
      title: 'Memory for limiter state',
      difficulty: 1,
      prompt: code`
        Export \`limiterMemoryBytes({ keys, algorithm, limit })\` with these per-key sizes:
        - \`'token-bucket'\`: 16 bytes; \`'sliding-counter'\`: 24 bytes; \`'sliding-log'\`: \`8 * limit\` bytes (one timestamp per request).
        Return \`keys * perKey\`.
      `,
      fn: 'limiterMemoryBytes',
      cases: [
        { args: [{ keys: 10000000, algorithm: 'token-bucket', limit: 1000 }], expect: 160000000 },
        { args: [{ keys: 10000000, algorithm: 'sliding-counter', limit: 1000 }], expect: 240000000 },
        { args: [{ keys: 10000000, algorithm: 'sliding-log', limit: 1000 }], expect: 80000000000 },
        { args: [{ keys: 1, algorithm: 'sliding-log', limit: 5 }], expect: 40 },
      ],
      starter: 'export function limiterMemoryBytes({ keys, algorithm, limit }) {\n  // your code here\n}\n',
      solution: code`
        export function limiterMemoryBytes({ keys, algorithm, limit }) {
          const perKey = { 'token-bucket': 16, 'sliding-counter': 24, 'sliding-log': 8 * limit }[algorithm];
          return keys * perKey;
        }
      `,
      hints: ['A lookup object maps algorithm names to per-key sizes.'],
      skills: ['capacity-estimation'],
      explanation:
        '160 MB versus 80 GB for the same 10 million keys: the estimate alone rules out sliding logs for high limits. Real per-key overhead in Redis is larger (key names, hash table entries), but the ratio between algorithms is what drives the decision.',
    }),
  ],
);

// ---------- Lesson 2: distributed counters and failure modes ----------

const distributed = lesson(
  'distributed',
  'Distributed counters, sharding and failure modes',
  `
## What you already know

- **Lesson 1** of this module: per-key token buckets and sliding windows.
- **Data Structures & Algorithms**: hashing a key to a bucket index, the same idea that routes a key to a shard.
- **Asynchronous JavaScript** and **Events, Queues & Real-Time Apps**: timeouts and the idea that a dependency can fail; "Is the error retryable?" from the job-queue lessons.
- **Building APIs (Express Patterns)**: middleware that runs before every handler, which is where the limiter check lives.

## Why one node's memory is not enough

If 4 API nodes each keep their own counters and the load balancer spreads a user's requests round-robin, a limit of 100/minute becomes 400/minute in practice. The fix is a **shared counter store** (usually Redis) that every node asks. A Redis \`INCR\` plus \`EXPIRE\` on the key \`user:42:<window>\` is a fixed-window limiter in two commands.

One store becomes a bottleneck at large scale, so the keys are **sharded**: \`shard = hash(key) % shardCount\`. All requests for one key go to the same shard, so its count is exact, while different keys spread across shards.

> The store, shards and failures in this lesson are **simulated in memory** with injected clocks and hash functions. The routing and policy logic is the same as with real Redis nodes.

### Worked example: fixed window on a shared store

\`\`\`js
function allowFixedWindow(store, key, { limit, windowMs, now }) {
  const windowKey = key + ':' + Math.floor(now / windowMs); // e.g. "user:42:28333"
  const count = store.incr(windowKey, windowMs);            // INCR, set TTL on first use
  return { allowed: count <= limit, count };
}
\`\`\`

Line by line: the window index is part of the key, so each window gets a fresh counter and old ones simply expire; no cleanup job is needed. \`incr\` is atomic in the store, so two nodes incrementing at the same moment cannot both read 99 and both write 100. The decision is made **after** incrementing, which is why the count can exceed the limit slightly; that is harmless.

### When the store is down: fail open or fail closed?

- **Fail open** (allow): the API stays up, but is unprotected while the store is down. Good for ordinary read endpoints, where an outage of the limiter should not become an outage of the product.
- **Fail closed** (deny): safe for endpoints where abuse is expensive or dangerous: sending SMS codes, password guesses, payouts.

Either way, mark the decision as **degraded** and alert on it, with a short timeout on the store call so the limiter never adds seconds of latency.

### Common mistakes

- Per-node local counters behind a round-robin load balancer.
- Read-then-write (\`get\`, compare, \`set\`) instead of an atomic increment, which races across nodes.
- One global fail policy for every endpoint.
- No timeout on the store call: a slow store becomes a slow API.
`,
  [
    quiz({
      slug: 'quiz-local-counters',
      prompt: 'Four API nodes sit behind a round-robin load balancer. Each node enforces "100 requests per minute per user" with its own in-memory counter. What limit does a user actually get?',
      options: ['Up to 400 per minute', 'Exactly 100 per minute', '25 per minute', 'It depends on the user\'s IP address only'],
      answer: 0,
      hints: ['Each node only sees a quarter of the user\'s traffic.'],
      skills: ['rate-limiting', 'scalability'],
      explanation:
        'Round-robin spreads the user\'s requests evenly, so each node counts only a quarter of them and allows 100 of its own. The real limit is 4 x 100. Shared counters, or sticky routing by key, fix this.',
    }),
    quiz({
      slug: 'quiz-fail-mode',
      prompt: 'The limiter\'s counter store times out. For the endpoint that sends SMS verification codes (each costs money and can be abused to spam phones), what should the limiter do?',
      options: [
        'Fail closed: reject (or fall back to a strict local limit) and alert',
        'Fail open: allow every request, unlimited, until the shared counter store recovers',
        'Retry the store call forever before answering',
        'Return 500 for all endpoints in the API',
      ],
      answer: 0,
      hints: ['Compare the cost of a false rejection with the cost of unlimited abuse here.'],
      skills: ['reliability', 'rate-limiting'],
      explanation:
        'For an expensive or abusable action, unlimited traffic during an outage is worse than briefly rejecting legitimate users. A product search endpoint would usually fail open instead. The policy is per endpoint, and either way the degraded state must be visible.',
    }),
    outputEx({
      slug: 'output-local-overshoot',
      code: code`
        const nodes = [{ count: 0 }, { count: 0 }];
        const localLimit = 3;
        let allowed = 0;
        for (let i = 0; i < 8; i++) {
          const node = nodes[i % nodes.length];       // round robin
          if (node.count < localLimit) { node.count++; allowed++; }
        }
        console.log('allowed', allowed, 'of 8; intended limit 3');
      `,
      hints: ['Each node allows 3 on its own.'],
      skills: ['rate-limiting', 'scalability'],
      explanation:
        'The 8 requests alternate between the nodes, each node allows its own 3, so 6 get through even though the intended limit was 3. Local counters multiply the limit by the number of nodes.',
    }),
    fnEx({
      slug: 'shard-for-key',
      title: 'Route a key to a counter shard',
      prompt: code`
        Export \`shardForKey(key, shardCount)\`. Hash the key with
        \`h = 0; for each character: h = (h * 31 + charCode) >>> 0\`
        and return \`h % shardCount\`. Every node uses the same function, so a key's requests always meet the same counter.
      `,
      fn: 'shardForKey',
      cases: [
        { args: ['user:1', 4], expect: 2 },
        { args: ['user:2', 4], expect: 3 },
        { args: ['user:42', 4], expect: 1 },
        { args: ['ip:10.0.0.1', 8], expect: 1 },
        { args: ['api-key-ZZ', 5], expect: 2 },
        { args: ['', 3], expect: 0 },
      ],
      starter: 'export function shardForKey(key, shardCount) {\n  // your code here\n}\n',
      solution: code`
        export function shardForKey(key, shardCount) {
          let h = 0;
          for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
          return h % shardCount;
        }
      `,
      hints: ['charCodeAt(i) gives each character\'s code.', '>>> 0 keeps h an unsigned 32-bit integer.'],
      skills: ['partitioning'],
      explanation:
        'Hash partitioning gives each key exactly one home, so counts stay exact, while spreading keys evenly. Its weakness is resharding: changing shardCount moves most keys. System Design Fundamentals covers consistent hashing, which moves only about 1/n of them.',
    }),
    codeEx({
      slug: 'expiring-counter-store',
      title: 'A simulated INCR + EXPIRE store',
      prompt: code`
        Simulate the shared store. Export \`createCounterStore({ now })\` with:
        - \`incr(key, ttlMs)\`: if the key is missing or expired, start it at 1 with expiry \`now() + ttlMs\`; otherwise add 1 and keep the existing expiry. Return the new count.
        - \`get(key)\`: the count, or 0 if missing or expired (a key expires when \`now() >= expiresAt\`).
      `,
      starter: 'export function createCounterStore({ now }) {\n  // your code here\n}\n',
      solution: code`
        export function createCounterStore({ now }) {
          const data = new Map();
          const live = (key) => {
            const e = data.get(key);
            return e && now() < e.expiresAt ? e : null;
          };
          return {
            incr(key, ttlMs) {
              const e = live(key);
              if (!e) {
                data.set(key, { count: 1, expiresAt: now() + ttlMs });
                return 1;
              }
              e.count++;
              return e.count;
            },
            get(key) {
              return live(key)?.count ?? 0;
            },
          };
        }
      `,
      tests: [
        t('counts and expires', "assert.equal(typeof mod.createCounterStore, 'function', 'export createCounterStore'); let t = 0; const s = mod.createCounterStore({ now: () => t }); assert.equal(s.incr('k', 100), 1); t = 50; assert.equal(s.incr('k', 100), 2); assert.equal(s.get('k'), 2); t = 99; assert.equal(s.get('k'), 2); t = 100; assert.equal(s.get('k'), 0, 'expired: the TTL is not extended by later incr calls'); assert.equal(s.incr('k', 100), 1); assert.equal(s.get('missing'), 0);"),
        t("keys expire independently", "let t = 0; const s = mod.createCounterStore({ now: () => t }); s.incr('a', 50); s.incr('b', 200); s.incr('b', 10); t = 49; assert.equal(s.get('a'), 1); t = 50; assert.equal(s.get('a'), 0, 'a expires at exactly now() >= expiresAt'); assert.equal(s.get('b'), 2); t = 199; assert.equal(s.get('b'), 2, 'the second incr kept the first expiry'); t = 200; assert.equal(s.get('b'), 0);"),
        t("a new window after expiry uses the new ttl", "let t = 0; const s = mod.createCounterStore({ now: () => t }); assert.equal(s.incr('k', 10), 1); t = 10; assert.equal(s.incr('k', 500), 1); t = 400; assert.equal(s.incr('k', 1), 2); t = 509; assert.equal(s.get('k'), 2); t = 510; assert.equal(s.get('k'), 0);"),
      ],
      hints: ['Store { count, expiresAt } per key.', 'Treat an expired entry exactly like a missing one.'],
      skills: ['rate-limiting', 'caching'],
      explanation:
        'Setting the TTL only on the first increment is what Redis users do with INCR followed by EXPIRE NX. If every increment extended the TTL, a busy key would never reset. Expiry also cleans up old windows automatically.',
    }),
    codeEx({
      slug: 'shared-fixed-window',
      title: 'Fixed window on the shared store',
      prompt: code`
        Export \`allowFixedWindow(store, key, { limit, windowMs, now })\`. \`store.incr(key, ttlMs)\` is the atomic counter from the previous exercise.
        Increment \`key + ':' + Math.floor(now / windowMs)\` with TTL \`windowMs\` and return \`{ allowed: count <= limit, count }\`.
      `,
      starter: 'export function allowFixedWindow(store, key, { limit, windowMs, now }) {\n  // your code here\n}\n',
      solution: code`
        export function allowFixedWindow(store, key, { limit, windowMs, now }) {
          const count = store.incr(key + ':' + Math.floor(now / windowMs), windowMs);
          return { allowed: count <= limit, count };
        }
      `,
      tests: [
        t('uses window keys on the shared store', "assert.equal(typeof mod.allowFixedWindow, 'function', 'export allowFixedWindow'); const calls = []; const counts = new Map(); const store = { incr(k, ttl) { calls.push([k, ttl]); counts.set(k, (counts.get(k) ?? 0) + 1); return counts.get(k); } }; const o = { limit: 2, windowMs: 1000 }; assert.deepStrictEqual(mod.allowFixedWindow(store, 'u', { ...o, now: 100 }), { allowed: true, count: 1 }); assert.deepStrictEqual(mod.allowFixedWindow(store, 'u', { ...o, now: 900 }), { allowed: true, count: 2 }); assert.deepStrictEqual(mod.allowFixedWindow(store, 'u', { ...o, now: 999 }), { allowed: false, count: 3 }); assert.deepStrictEqual(mod.allowFixedWindow(store, 'u', { ...o, now: 1000 }), { allowed: true, count: 1 }); assert.deepStrictEqual(calls.map((c) => c[0]), ['u:0', 'u:0', 'u:0', 'u:1']); assert.ok(calls.every((c) => c[1] === 1000));"),
        t('two nodes share one count', "const counts = new Map(); const store = { incr(k) { counts.set(k, (counts.get(k) ?? 0) + 1); return counts.get(k); } }; const o = { limit: 3, windowMs: 60000, now: 5 }; let allowed = 0; for (let i = 0; i < 8; i++) if (mod.allowFixedWindow(store, 'user:7', o).allowed) allowed++; assert.equal(allowed, 3, 'unlike local counters, the limit holds across nodes');"),
      ],
      hints: ['Build the window key, increment once, compare.'],
      skills: ['rate-limiting', 'scalability'],
      explanation:
        'Because every node increments the same atomic counter, the overshoot from local counters disappears. The decision uses the count after incrementing, so there is no read-modify-write race; requests past the limit still increment, which is fine because the key expires with the window.',
    }),
    codeEx({
      slug: 'failure-policy',
      title: 'Fail open or fail closed',
      prompt: code`
        Export \`withFailurePolicy(check, policy)\`. \`check(key)\` returns a boolean, or throws when the store is unreachable. \`policy\` is \`'open'\` or \`'closed'\`.
        Return a function \`(key) => decision\`:
        - check succeeded: \`{ allowed: result, degraded: false }\`;
        - check threw: \`{ allowed: policy === 'open', degraded: true }\`.
        The returned function also has a \`degradedCount\` property counting degraded decisions so far (for alerting).
      `,
      starter: 'export function withFailurePolicy(check, policy) {\n  // your code here\n}\n',
      solution: code`
        export function withFailurePolicy(check, policy) {
          const decide = (key) => {
            try {
              return { allowed: check(key), degraded: false };
            } catch {
              decide.degradedCount++;
              return { allowed: policy === 'open', degraded: true };
            }
          };
          decide.degradedCount = 0;
          return decide;
        }
      `,
      tests: [
        t('passes through healthy decisions', "assert.equal(typeof mod.withFailurePolicy, 'function', 'export withFailurePolicy'); const d = mod.withFailurePolicy((k) => k === 'ok', 'closed'); assert.deepStrictEqual(d('ok'), { allowed: true, degraded: false }); assert.deepStrictEqual(d('no'), { allowed: false, degraded: false }); assert.equal(d.degradedCount, 0);"),
        t('open vs closed on failure', "const down = () => { throw new Error('ETIMEDOUT'); }; const open = mod.withFailurePolicy(down, 'open'); const closed = mod.withFailurePolicy(down, 'closed'); assert.deepStrictEqual(open('k'), { allowed: true, degraded: true }); assert.deepStrictEqual(closed('k'), { allowed: false, degraded: true }); closed('k'); assert.equal(closed.degradedCount, 2); assert.equal(open.degradedCount, 1);"),
        t("passes the key and counts only failures", "const seen = []; let up = true; const d = mod.withFailurePolicy((k) => { seen.push(k); if (!up) throw new Error('down'); return k.startsWith('ok'); }, 'open'); assert.deepStrictEqual(d('ok-1'), { allowed: true, degraded: false }); up = false; assert.deepStrictEqual(d('bad'), { allowed: true, degraded: true }); up = true; assert.deepStrictEqual(d('no'), { allowed: false, degraded: false }); assert.equal(d.degradedCount, 1); assert.deepStrictEqual(seen, ['ok-1', 'bad', 'no']); const other = mod.withFailurePolicy(() => true, 'closed'); assert.equal(other.degradedCount, 0, 'each wrapper has its own counter');"),
      ],
      hints: ['try/catch around check(key).', 'Functions are objects, so you can attach a counter property.'],
      skills: ['reliability', 'higher-order-functions'],
      explanation:
        'This is a higher-order wrapper like the retry and middleware wrappers from Functions Deep Dive. Making the policy explicit per endpoint, and counting degraded decisions, turns "the limiter silently stopped working" into a metric you can alert on.',
    }),
    fnEx({
      slug: 'split-limit',
      title: 'Split a global limit across regions',
      prompt: code`
        To avoid a cross-region call per request, some designs give each region a share of a key's global limit.
        Export \`splitLimit(limit, weights)\` using the largest remainder method:
        1. each share starts as \`Math.floor(limit * w / sum)\`;
        2. hand out the leftover units one at a time to the largest fractional parts (ties go to the lower index).
        The shares always sum to \`limit\`.
      `,
      fn: 'splitLimit',
      cases: [
        { args: [100, [1, 1, 1]], expect: [34, 33, 33] },
        { args: [10, [3, 1]], expect: [8, 2] },
        { args: [100, [5, 3, 2]], expect: [50, 30, 20] },
        { args: [7, [1, 2, 4]], expect: [1, 2, 4] },
        { args: [5, [1, 1, 1, 1, 1, 1]], expect: [1, 1, 1, 1, 1, 0] },
        { args: [10, [1, 3]], expect: [3, 7] },
      ],
      starter: 'export function splitLimit(limit, weights) {\n  // your code here\n}\n',
      solution: code`
        export function splitLimit(limit, weights) {
          const sum = weights.reduce((a, b) => a + b, 0);
          const exact = weights.map((w) => (limit * w) / sum);
          const shares = exact.map(Math.floor);
          let left = limit - shares.reduce((a, b) => a + b, 0);
          const order = exact.map((x, i) => ({ i, frac: x - Math.floor(x) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
          for (const { i } of order) {
            if (left <= 0) break;
            shares[i]++;
            left--;
          }
          return shares;
        }
      `,
      hints: ['Compute exact shares, floor them, and count what is left over.', 'Sort indexes by fractional part descending, then index ascending.'],
      skills: ['rate-limiting', 'partitioning'],
      explanation:
        'Splitting a quota trades accuracy for latency: each region decides locally, but a user who sends all traffic to one region gets only that region\'s share. Largest remainder guarantees the shares add up exactly, so the global limit is never exceeded by rounding.',
    }),
    fnEx({
      slug: 'over-limit-keys',
      title: 'Merge node reports',
      prompt: code`
        In a gossip design, each node counts locally and reports its counts every second. Export \`overLimitKeys(reports, limit)\`: \`reports\` is an array of objects \`{ [key]: count }\`, one per node. Return the keys whose **total** across nodes exceeds \`limit\`, sorted ascending.
      `,
      fn: 'overLimitKeys',
      cases: [
        { args: [[{ a: 40, b: 10 }, { a: 70, c: 5 }, { b: 20 }], 100], expect: ['a'] },
        { args: [[{ x: 3 }, { x: 3 }, { y: 7 }], 5], expect: ['x', 'y'] },
        { args: [[{ k: 5 }, { k: 5 }], 10], expect: [] },
        { args: [[], 1], expect: [] },
      ],
      starter: 'export function overLimitKeys(reports, limit) {\n  // your code here\n}\n',
      solution: code`
        export function overLimitKeys(reports, limit) {
          const totals = {};
          for (const report of reports) for (const [key, n] of Object.entries(report)) totals[key] = (totals[key] ?? 0) + n;
          return Object.keys(totals).filter((k) => totals[k] > limit).sort();
        }
      `,
      hints: ['Sum counts per key across all reports.', 'Exceeds means strictly greater than.'],
      skills: ['data-transformation', 'rate-limiting'],
      explanation:
        'Merging periodic reports gives an approximate global view without a shared store on the hot path. The cost is lag: a key can exceed the limit for up to one reporting interval before nodes learn to block it. That is the classic consistency-versus-latency tradeoff.',
    }),
    codeEx({
      slug: 'cluster-challenge',
      title: 'Challenge: a sharded limiter cluster with failure policy',
      difficulty: 3,
      prompt: code`
        Export \`createLimiterCluster({ shards, capacity, ratePerSec, now, hash, failPolicy })\`.
        - There are \`shards\` independent shards; key \`k\` lives on shard \`hash(k) % shards\` (\`hash\` is injected).
        - Each shard keeps **token buckets** per key (start full, lazy refill capped at \`capacity\`, spend 1 per allowed request).
        - \`allow(key)\` returns \`{ allowed, shard, degraded }\`. If the key's shard is down, do not touch its buckets: return \`allowed: failPolicy === 'open'\`, \`degraded: true\`.
        - \`failShard(i)\` / \`healShard(i)\` mark a shard down or up. A healed shard keeps the buckets it had.
        - \`stats()\` returns \`{ allowed, rejected, degraded }\` counting every decision (a degraded decision counts as degraded **and** as allowed or rejected).
      `,
      starter: 'export function createLimiterCluster({ shards, capacity, ratePerSec, now, hash, failPolicy }) {\n  // your code here\n}\n',
      solution: code`
        export function createLimiterCluster({ shards, capacity, ratePerSec, now, hash, failPolicy }) {
          const nodes = Array.from({ length: shards }, () => ({ up: true, buckets: new Map() }));
          const counts = { allowed: 0, rejected: 0, degraded: 0 };

          function spend(node, key) {
            const t = now();
            const b = node.buckets.get(key) ?? { tokens: capacity, last: t };
            let tokens = Math.min(capacity, b.tokens + ((t - b.last) * ratePerSec) / 1000);
            const allowed = tokens >= 1;
            if (allowed) tokens -= 1;
            node.buckets.set(key, { tokens, last: t });
            return allowed;
          }

          return {
            allow(key) {
              const shard = hash(key) % shards;
              const node = nodes[shard];
              let allowed;
              let degraded = false;
              if (node.up) allowed = spend(node, key);
              else {
                degraded = true;
                allowed = failPolicy === 'open';
                counts.degraded++;
              }
              counts[allowed ? 'allowed' : 'rejected']++;
              return { allowed, shard, degraded };
            },
            failShard(i) {
              nodes[i].up = false;
            },
            healShard(i) {
              nodes[i].up = true;
            },
            stats() {
              return { ...counts };
            },
          };
        }
      `,
      tests: [
        t('routes keys and limits per key', "assert.equal(typeof mod.createLimiterCluster, 'function', 'export createLimiterCluster'); let t = 0; const hash = (k) => ({ a: 0, b: 1, c: 2 })[k]; const c = mod.createLimiterCluster({ shards: 2, capacity: 2, ratePerSec: 1, now: () => t, hash, failPolicy: 'open' }); assert.deepStrictEqual(c.allow('a'), { allowed: true, shard: 0, degraded: false }); c.allow('a'); assert.deepStrictEqual(c.allow('a'), { allowed: false, shard: 0, degraded: false }); assert.deepStrictEqual(c.allow('b'), { allowed: true, shard: 1, degraded: false }); assert.equal(c.allow('c').shard, 0); t = 1000; assert.equal(c.allow('a').allowed, true); assert.equal(c.allow('a').allowed, false); assert.deepStrictEqual(c.stats(), { allowed: 5, rejected: 2, degraded: 0 });"),
        t('fail open vs closed, other shards unaffected', "const hash = (k) => ({ a: 0, b: 1 })[k]; for (const [policy, expected] of [['open', true], ['closed', false]]) { const c = mod.createLimiterCluster({ shards: 2, capacity: 1, ratePerSec: 1, now: () => 0, hash, failPolicy: policy }); c.failShard(1); assert.deepStrictEqual(c.allow('b'), { allowed: expected, shard: 1, degraded: true }); assert.deepStrictEqual(c.allow('b'), { allowed: expected, shard: 1, degraded: true }); assert.deepStrictEqual(c.allow('a'), { allowed: true, shard: 0, degraded: false }); assert.deepStrictEqual(c.stats(), expected ? { allowed: 3, rejected: 0, degraded: 2 } : { allowed: 1, rejected: 2, degraded: 2 }); }"),
        t('healed shard keeps its buckets and degraded calls do not spend tokens', "let t = 0; const c = mod.createLimiterCluster({ shards: 3, capacity: 2, ratePerSec: 1, now: () => t, hash: (k) => k.length, failPolicy: 'open' }); assert.equal(c.allow('xy').shard, 2); c.allow('xy'); assert.equal(c.allow('xy').allowed, false); c.failShard(2); for (let i = 0; i < 5; i++) assert.equal(c.allow('xy').degraded, true); c.healShard(2); assert.deepStrictEqual(c.allow('xy'), { allowed: false, shard: 2, degraded: false }, 'bucket state survived the outage'); t = 1000; assert.equal(c.allow('xy').allowed, true);"),
      ],
      hints: [
        'Model each shard as { up, buckets: Map }.',
        'Pick the shard first; branch on up/down; update the stats once per call.',
        'Reuse the token bucket logic from lesson 1 inside a helper that takes the shard.',
      ],
      skills: ['rate-limiting', 'partitioning'],
      explanation:
        'This combines hash routing (so each key has one exact counter), per-key token buckets, and an explicit failure policy. Isolating failure per shard means one dead node degrades only the keys it owns. Counting degraded decisions separately is what lets you alert on "limiter running blind" instead of discovering it from an abuse incident.',
    }),
    fnEx({
      slug: 'replay-buckets',
      title: 'Replay a request timeline',
      reviewOf: ref(M, 'distributed', 'cluster-challenge'),
      prompt: code`
        Before changing a plan's limits, teams replay real traffic to see who would be rejected.
        Export \`replayTokenBuckets(requests, { capacity, ratePerSec })\`. \`requests\` is \`[{ key, t }]\` sorted by \`t\` (ms). Each key has a token bucket that starts full at its first request, refills lazily (capped), and spends one token per allowed request.
        Return an array of booleans, one per request.
      `,
      fn: 'replayTokenBuckets',
      cases: [
        {
          args: [[{ key: 'a', t: 0 }, { key: 'a', t: 0 }, { key: 'a', t: 0 }, { key: 'b', t: 10 }, { key: 'a', t: 500 }, { key: 'a', t: 1000 }], { capacity: 2, ratePerSec: 1 }],
          expect: [true, true, false, true, false, true],
        },
        { args: [[{ key: 'x', t: 0 }, { key: 'x', t: 100 }, { key: 'x', t: 200 }], { capacity: 1, ratePerSec: 10 }], expect: [true, true, true] },
        { args: [[], { capacity: 1, ratePerSec: 1 }], expect: [] },
      ],
      starter: 'export function replayTokenBuckets(requests, { capacity, ratePerSec }) {\n  // your code here\n}\n',
      solution: code`
        export function replayTokenBuckets(requests, { capacity, ratePerSec }) {
          const buckets = new Map();
          return requests.map(({ key, t }) => {
            const b = buckets.get(key) ?? { tokens: capacity, last: t };
            let tokens = Math.min(capacity, b.tokens + ((t - b.last) * ratePerSec) / 1000);
            const allowed = tokens >= 1;
            if (allowed) tokens -= 1;
            buckets.set(key, { tokens, last: t });
            return allowed;
          });
        }
      `,
      hints: ['Same bucket logic, but time comes from each request instead of a clock.', 'map over the requests and keep a Map of buckets.'],
      skills: ['rate-limiting', 'capacity-estimation'],
      explanation:
        'Using each request\'s timestamp as the clock makes the replay deterministic and fast: a day of traffic replays in milliseconds. The second case shows why rate matters as much as capacity: at 10 tokens per second, a bucket of 1 refills between requests 100ms apart.',
    }),
    writtenEx({
      slug: 'review-limiter-design',
      title: 'Design review: the limiter rollout plan',
      format: 'pr-review',
      difficulty: 2,
      skills: ['rate-limiting', 'reliability'],
      prompt: code`
        A design doc proposes this rate-limiter rollout for a public API (6 API nodes behind a round-robin load balancer, 2 regions):

        - Phase 1: each node keeps an in-memory fixed-window counter, "1,000 requests per minute per API key".
        - Phase 2: move counters to one Redis primary in region A. Every request in region B calls it (about 70 ms round trip). The code does \`GET count\`, compares with the limit, then \`SET count + 1\`.
        - If Redis is unreachable, **all** endpoints reject with 503 "to be safe", including read-only catalog endpoints. There is no timeout on the Redis call.
        - The same 1,000/minute fixed window applies to \`POST /login\`.

        Write the review: what breaks, why, and what you would change. Include one estimate.
      `,
      starter: 'Findings:\n\nProposed design:\n\nEstimate:\n',
      solution: code`
        Findings:
        - Phase 1 multiplies the limit by the node count: with round robin, each node sees 1/6 of a key's traffic, so the real limit is about 6,000/min.
        - Phase 2 uses GET-then-SET, which races: two nodes both read 999 and both allow. Use an atomic INCR (+ EXPIRE on first use) or a Lua script for token buckets.
        - Cross-region calls add ~70 ms to every request in region B, and region B depends on region A being up. Run a limiter store per region (shard keys within it), and either split each key's quota across regions (largest remainder) or accept approximate global limits via periodic count sync.
        - No timeout means a slow Redis makes the whole API slow. Set a tight timeout (for example 20-50 ms) and decide per endpoint.
        - Rejecting everything when Redis is down turns a limiter outage into a full API outage. Read-only catalog endpoints should fail open (marked degraded, alerted); abusable endpoints (login, SMS, payouts) fail closed or fall back to a strict local limit.
        - Login needs a different policy: 1,000/min per API key does nothing against password guessing. Use a small limit per account and per IP (e.g. 5 attempts per 15 min) with a sliding log, which is exact and cheap at small limits.
        Estimate: if there are 2M active API keys and a sliding window counter uses about 24 bytes per key, that is about 48 MB of counter state, which is easy for one Redis per region; a sliding log at 1,000 req/min would be 2M x 1,000 x 8 B = 16 GB, so avoid logs for the high limit.
      `,
      rubric: rubric([
        ['local-overshoot', 'Explains that per-node counters behind round robin multiply the effective limit by the node count.'],
        ['atomicity', 'Identifies the GET-then-SET race and proposes an atomic increment or script.'],
        ['latency-region', 'Flags the cross-region call (latency and dependency) and proposes per-region stores, quota splitting or approximate sync.'],
        ['fail-policy', 'Rejects the global fail-closed rule: per-endpoint policy, a timeout on the store call, degraded metrics and alerts.'],
        ['login-policy', 'Points out that login needs a small per-account/IP limit rather than the API-key quota.'],
        ['estimate', 'Includes a concrete memory or latency estimate that informs the algorithm or store choice.'],
      ]),
      hints: ['Walk through a request from region B while Redis is slow.', 'Ask what each limit is protecting against.'],
      explanation:
        'A rate limiter is a dependency on the hot path of every request, so its correctness (atomic counters, shared state), its latency (local stores, timeouts) and its failure behavior (per-endpoint policies) all matter. The exercises in this module each map to one of these findings.',
    }),
  ],
);

export default module_(M, 'Case study: rate-limiter service', [algorithms, distributed]);
