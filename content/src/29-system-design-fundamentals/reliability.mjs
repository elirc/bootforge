import { lesson, module_, codeEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { P, t, starter, drills } from './_sd.mjs';

const M = P('reliability');

// flush() drains pending microtasks; deferred() exposes resolve/reject for manual control.
const ASYNC =
  'const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };\n' +
  'const deferred = () => { let resolve, reject; const promise = new Promise((res, rej) => { resolve = res; reject = rej; }); return { promise, resolve, reject }; };\n';

// makeScheduler(): a deterministic fake clock + timer queue (the same one used in Performance & Caching).
const SCHED =
  'const makeScheduler = () => { let now = 0; let nextId = 1; const timers = new Map(); return {' +
  ' now: () => now,' +
  ' setTimeout(fn, ms) { const id = nextId++; timers.set(id, { at: now + ms, fn, id }); return id; },' +
  ' clearTimeout(id) { timers.delete(id); },' +
  ' advance(ms) { const end = now + ms; for (;;) { let next = null; for (const t of timers.values()) if (t.at <= end && (!next || t.at < next.at || (t.at === next.at && t.id < next.id))) next = t; if (!next) break; timers.delete(next.id); now = next.at; next.fn(); } now = end; },' +
  ' pending: () => timers.size }; };\n';

// ---------- Lesson: failure-handling ----------

const failureHandling = lesson(
  'failure-handling',
  'Timeouts, Retries, Breakers and Bulkheads',
  `
## Every remote call can fail, hang, or succeed slowly

Once a system is more than one process, every call crosses a network that can drop, delay or duplicate it. Reliability patterns are small, boring rules that keep one sick dependency from taking the whole system down with it. You have already met the pieces:

- In **Asynchronous JavaScript** you used \`Promise.race\` and combinators. A **timeout** is a race between the real work and a timer.
- In **Events, Queues & Real-Time Apps** (connection-resilience and retries-dlq) you wrote reconnect loops with exponential backoff and a dead-letter list. The same backoff now protects request paths.
- In **Errors, Modules & Defensive Code** you classified errors. Here classification decides *whether to retry at all*: a 400 will fail the same way forever, while a 503 or \`ECONNRESET\` may succeed next time.
- In **Design Patterns** (state machines) you modelled explicit states and transitions. A **circuit breaker** is exactly that: \`closed → open → half-open → closed\`.

The patterns, in the order a request meets them:

1. **Timeout**: never wait forever. A slow dependency that holds your threads or sockets is worse than a dead one.
2. **Retry with backoff and jitter**: retry only retryable errors, wait longer each time (\`base * 2^attempt\`, capped), and randomize the wait so thousands of clients do not retry in lockstep.
3. **Retry budget**: cap retries to a fraction of normal traffic, so retries cannot multiply load during an outage.
4. **Circuit breaker**: after N consecutive failures, stop calling the dependency for a cooldown, then let one trial request through.
5. **Bulkhead**: give each dependency its own concurrency limit, so a slow payment provider cannot use up the slots search needs.
6. **Graceful degradation**: when all else fails, serve a fallback (stale cache data, a default, a reduced page) instead of an error.

All of these are **simulated** in this lesson: time comes from an injected clock or fake scheduler, randomness from an injected \`random()\`, and dependencies are plain async functions. The logic is the same logic production libraries run. Only the clock and network are fake.

### Worked example: retry with full jitter

\`\`\`js
async function retry(fn, { retries, base, cap, random, sleep, isRetryable }) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= retries || !isRetryable(err)) throw err;
      const exp = Math.min(cap, base * 2 ** attempt); // 100, 200, 400, ... capped
      await sleep(Math.floor(random() * exp));         // full jitter: anywhere in [0, exp)
    }
  }
}
\`\`\`

Line by line: the loop counts attempts from 0. A success returns at once. On failure we give up if we are out of retries **or** the error is not retryable, and we rethrow the original error so the caller sees the real cause. Otherwise the exponential window doubles each attempt up to \`cap\`, and **full jitter** picks a delay uniformly inside it. With \`random = () => 0.5\`, \`base = 100\`, the delays are 50, 100, 200. \`sleep\` and \`random\` are injected, so a test runs the whole schedule instantly. **Equal jitter** is a middle ground: \`exp / 2 + random() * exp / 2\`, which keeps a guaranteed minimum wait.

### Common mistakes

- **Retrying at every layer.** If the browser, gateway and service each retry 3 times, one user click can become 4 × 4 × 4 = 64 calls to a struggling database. Retry at one layer and give the others timeouts only.
- **Retrying non-idempotent writes** without an idempotency key (from **API Design**), which charges a card twice.
- **Retrying 4xx errors.** Validation failures never fix themselves.
- **Backoff without jitter**, which turns an outage into synchronized waves of retries.
- **Timeouts longer than the caller's timeout.** If the client gives up at 2 s, a 30 s server-side timeout only wastes resources.
- **A breaker that never lets a trial through**, so it stays open after the dependency recovers.
`,
  [
    quiz({
      slug: 'quiz-what-to-retry',
      prompt: 'A checkout service calls an inventory API. Which failure should it **not** retry automatically?',
      options: [
        '400 Bad Request: "quantity must be a positive integer"',
        '503 Service Unavailable',
        'ECONNRESET: the connection dropped in the middle of the request',
        '429 Too Many Requests with Retry-After: 2',
      ],
      answer: 0,
      hints: ['Ask: would sending the exact same request again ever give a different answer?'],
      explanation:
        'A 400 says the request itself is wrong, so it will fail identically every time; retrying only adds load. 503 and connection resets are transient by nature, and 429 explicitly invites a retry after the stated delay. This is the error classification from Errors, Modules & Defensive Code applied to a retry decision.',
      skills: ['reliability', 'error-handling'],
    }),
    quiz({
      slug: 'quiz-why-jitter',
      prompt: 'A cache cluster restarts and 10,000 clients get errors at the same instant. All of them retry with pure exponential backoff (100 ms, 200 ms, 400 ms...) and no jitter. What happens?',
      options: [
        'The retries arrive in synchronized spikes of 10,000 requests, which can knock the recovering cluster over again',
        'The retries spread out evenly because each client has a different network latency, so no jitter is needed',
        'Nothing bad: exponential backoff alone guarantees the load drops',
        'The clients deadlock waiting for each other',
      ],
      answer: 0,
      hints: ['Every client computes the same delay from the same starting moment.'],
      explanation:
        'Without randomness every client waits exactly 100 ms, then exactly 200 ms, so the load arrives as a series of spikes (the thundering herd). Jitter spreads each wave across its whole window. The backoff gives the server breathing room, and the jitter keeps that room from filling up all at once.',
      skills: ['reliability'],
    }),
    outputEx({
      slug: 'output-jitter-schedule',
      code: code`
        const base = 100, cap = 1000;
        const randoms = [0.5, 0.25, 0.9, 0.1, 0.5];
        for (let attempt = 0; attempt < 5; attempt++) {
          const exp = Math.min(cap, base * 2 ** attempt);
          const full = Math.floor(randoms[attempt] * exp);
          const equal = exp / 2 + Math.floor(randoms[attempt] * (exp / 2));
          console.log(attempt, exp, full, equal);
        }
      `,
      difficulty: 2,
      hints: ['The window doubles until it reaches the cap of 1000.', 'Equal jitter is half the window plus a random share of the other half.'],
      explanation:
        'The exponential window is 100, 200, 400, 800, then capped at 1000. Full jitter takes a random fraction of the whole window (so attempt 3 with 0.1 waits only 80 ms), while equal jitter never waits less than half the window (attempt 3 waits at least 400 ms). The randoms are a fixed list here so the output is deterministic, just as the exercises inject random().',
      skills: ['reliability'],
    }),
    ...drills(
      [
        {
          slug: 'backoff-delays',
          title: 'Capped exponential backoff',
          prompt: code`
            In **Events, Queues & Real-Time Apps** your reconnect loop waited longer after each failed connection. Extract that schedule as a pure function.
            Export \`backoffDelays(base, cap, retries)\` returning an array of \`retries\` delays in ms, where delay \`i\` (starting at 0) is \`min(cap, base * 2^i)\`.
          `,
          starter: starter('backoffDelays(base, cap, retries)'),
          sol: 'export function backoffDelays(base, cap, retries) {\n  const out = [];\n  for (let i = 0; i < retries; i++) out.push(Math.min(cap, base * 2 ** i));\n  return out;\n}',
          tests: [
            t('doubles until the cap', "assert.equal(typeof mod.backoffDelays, 'function', 'export backoffDelays'); assert.deepStrictEqual(mod.backoffDelays(100, 1000, 6), [100, 200, 400, 800, 1000, 1000]);"),
            t('different base', 'assert.deepStrictEqual(mod.backoffDelays(250, 30000, 4), [250, 500, 1000, 2000]);'),
            t('zero retries', 'assert.deepStrictEqual(mod.backoffDelays(100, 1000, 0), []);'),
          ],
          hints: ['`2 ** i` doubles each step; wrap it in Math.min with the cap.', "Loop `i` from 0 to `retries - 1` and push `Math.min(cap, base * 2 ** i)`. Zero retries returns `[]`."],
          why: 'Doubling gives a struggling dependency exponentially more breathing room, and the cap stops the wait from growing past the point where the user has long since given up. Keeping the schedule a pure function makes it trivial to test and to log.',
          skills: ['reliability', 'backoff-retry'],
        },
        {
          slug: 'jitter-delay',
          title: 'No jitter, full jitter, equal jitter',
          prompt: code`
            Export \`jitterDelay(strategy, attempt, { base, cap, random })\`. Let \`exp = min(cap, base * 2^attempt)\`. \`random()\` returns a number in [0, 1).
            - \`'none'\` returns \`exp\`.
            - \`'full'\` returns \`Math.floor(random() * exp)\`.
            - \`'equal'\` returns \`exp / 2 + Math.floor(random() * (exp / 2))\`.
            - Any other strategy throws an Error whose message contains the strategy name.
            Call \`random\` at most once per call (and not at all for \`'none'\`).
          `,
          starter: starter('jitterDelay(strategy, attempt, { base, cap, random })'),
          sol: "export function jitterDelay(strategy, attempt, { base, cap, random }) {\n  const exp = Math.min(cap, base * 2 ** attempt);\n  if (strategy === 'none') return exp;\n  if (strategy === 'full') return Math.floor(random() * exp);\n  if (strategy === 'equal') return exp / 2 + Math.floor(random() * (exp / 2));\n  throw new Error('unknown jitter strategy: ' + strategy);\n}",
          tests: [
            t('three strategies', "assert.equal(typeof mod.jitterDelay, 'function', 'export jitterDelay'); const o = { base: 100, cap: 1000, random: () => 0.5 }; assert.equal(mod.jitterDelay('none', 2, o), 400); assert.equal(mod.jitterDelay('full', 2, o), 200); assert.equal(mod.jitterDelay('equal', 2, o), 300);"),
            t('extremes of random and the cap', "assert.equal(mod.jitterDelay('full', 0, { base: 100, cap: 1000, random: () => 0 }), 0); assert.equal(mod.jitterDelay('equal', 0, { base: 100, cap: 1000, random: () => 0 }), 50, 'equal jitter keeps half the window'); assert.equal(mod.jitterDelay('equal', 9, { base: 100, cap: 1000, random: () => 0.999 }), 999);"),
            t('none does not consume randomness, unknown throws', "let calls = 0; const o = { base: 10, cap: 100, random: () => { calls++; return 0.5; } }; mod.jitterDelay('none', 1, o); assert.equal(calls, 0); mod.jitterDelay('full', 1, o); assert.equal(calls, 1); assert.throws(() => mod.jitterDelay('decorrelated', 1, o), /decorrelated/);"),
          ],
          hints: ['Compute the capped exponential window first; every strategy starts from it.', 'Equal jitter = half the window + a random share of the other half.'],
          why: 'Full jitter spreads retries the most and is usually the best default; equal jitter guarantees a minimum wait, which matters when the dependency needs a moment to recover. Injecting random makes the exact delay a deterministic function of its inputs, so the schedule is testable.',
          skills: ['reliability', 'backoff-retry'],
        },
        {
          slug: 'classify-retryable',
          title: 'Classify errors as retryable',
          prompt: code`
            In **Errors, Modules & Defensive Code** you classified errors into kinds. Now that classification drives retries.
            Export \`isRetryable(err)\` for errors shaped like \`{ status?, code?, retryable? }\`:
            - If \`err.retryable\` is a boolean, return it (an explicit decision wins).
            - Network codes \`'ECONNRESET'\`, \`'ETIMEDOUT'\`, \`'ECONNREFUSED'\`, \`'EAI_AGAIN'\` are retryable.
            - HTTP statuses 408, 429, 500, 502, 503, 504 are retryable.
            - Everything else (other 4xx, 501, unknown shapes, \`null\`) is not.
          `,
          starter: starter('isRetryable(err)'),
          sol: "const CODES = new Set(['ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'EAI_AGAIN']);\nconst STATUSES = new Set([408, 429, 500, 502, 503, 504]);\n\nexport function isRetryable(err) {\n  if (!err || typeof err !== 'object') return false;\n  if (typeof err.retryable === 'boolean') return err.retryable;\n  if (CODES.has(err.code)) return true;\n  return STATUSES.has(err.status);\n}",
          tests: [
            t('transient statuses and codes', "assert.equal(typeof mod.isRetryable, 'function', 'export isRetryable'); for (const s of [408, 429, 500, 502, 503, 504]) assert.equal(mod.isRetryable({ status: s }), true, 'status ' + s); for (const c of ['ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'EAI_AGAIN']) assert.equal(mod.isRetryable({ code: c }), true, c);"),
            t('permanent failures', "for (const s of [400, 401, 403, 404, 409, 422, 501]) assert.equal(mod.isRetryable({ status: s }), false, 'status ' + s); assert.equal(mod.isRetryable({ code: 'ENOENT' }), false); assert.equal(mod.isRetryable({}), false); assert.equal(mod.isRetryable(null), false);"),
            t('explicit flag wins', 'assert.equal(mod.isRetryable({ status: 503, retryable: false }), false); assert.equal(mod.isRetryable({ status: 400, retryable: true }), true);'),
          ],
          hints: ['Check the explicit flag first, then the code, then the status.', 'Guard against null before reading properties.'],
          why: 'Retrying is only useful for failures that might not happen next time. Putting the rule in one function means every client in the system makes the same decision, and the explicit flag lets a dependency that knows better (for example a payment provider saying "card declined") override the default.',
          skills: ['reliability', 'error-handling'],
        },
        {
          slug: 'with-timeout',
          title: 'A timeout as a race against a timer',
          prompt: code`
            In **Asynchronous JavaScript** you raced promises with \`Promise.race\`. A timeout is a race between the work and a timer.
            Export \`withTimeout(promise, ms, sched)\` returning a promise that:
            - settles like \`promise\` if it settles first, and then cancels the timer with \`sched.clearTimeout(id)\`;
            - rejects with \`new Error('timeout')\` if \`ms\` passes first (use \`sched.setTimeout(fn, ms)\`, which returns an id). A late result is ignored.
            \`sched\` is a fake scheduler, so tests control time; never use the real \`setTimeout\`.
          `,
          starter: starter('withTimeout(promise, ms, sched)'),
          sol: "export function withTimeout(promise, ms, sched) {\n  return new Promise((resolve, reject) => {\n    const id = sched.setTimeout(() => reject(new Error('timeout')), ms);\n    promise.then(\n      (value) => {\n        sched.clearTimeout(id);\n        resolve(value);\n      },\n      (err) => {\n        sched.clearTimeout(id);\n        reject(err);\n      },\n    );\n  });\n}",
          tests: [
            t('resolves before the deadline and clears the timer', ASYNC + SCHED + "assert.equal(typeof mod.withTimeout, 'function', 'export withTimeout'); const s = makeScheduler(); const d = deferred(); let out = null; mod.withTimeout(d.promise, 100, s).then((v) => { out = v; }, (e) => { out = 'ERR ' + e.message; }); s.advance(99); await flush(); assert.equal(out, null, 'still waiting at 99 ms'); d.resolve('ok'); await flush(); assert.equal(out, 'ok'); assert.equal(s.pending(), 0, 'clear the timer once the promise settles');"),
            t('rejects at the deadline and ignores late results', ASYNC + SCHED + "const s = makeScheduler(); const d = deferred(); let out = null; mod.withTimeout(d.promise, 100, s).then((v) => { out = v; }, (e) => { out = 'ERR ' + e.message; }); s.advance(100); await flush(); assert.equal(out, 'ERR timeout'); d.resolve('late'); await flush(); assert.equal(out, 'ERR timeout');"),
            t('passes rejections through', ASYNC + SCHED + "const s = makeScheduler(); const d = deferred(); let out = null; mod.withTimeout(d.promise, 100, s).then((v) => { out = v; }, (e) => { out = 'ERR ' + e.message; }); d.reject(new Error('boom')); await flush(); assert.equal(out, 'ERR boom'); assert.equal(s.pending(), 0);"),
          ],
          hints: ['Wrap everything in `new Promise((resolve, reject) => ...)`.', 'Start the timer first, then attach `.then(onValue, onError)` to the work; both handlers clear the timer.'],
          why: 'A promise can only settle once, so whichever of the timer and the work finishes first wins and the other is ignored. Clearing the timer matters in a real server: thousands of leftover timers per second are a memory and CPU leak. Note that a timeout stops waiting, it does not stop the remote work, which is why retried writes still need idempotency keys.',
          skills: ['reliability', 'async-control-flow'],
        },
        {
          slug: 'retry-budget',
          title: 'A retry budget',
          prompt: code`
            Retries are extra load at the worst moment. A **retry budget** allows retries only up to a fraction of normal traffic.
            Export \`createRetryBudget({ ratio, minRetries })\` returning \`{ request(), tryRetry(), stats() }\`:
            - \`request()\` records one first-attempt request.
            - \`tryRetry()\` returns \`true\` (and counts a retry) if retries so far are below \`max(minRetries, Math.floor(requests * ratio))\`; otherwise \`false\`.
            - \`stats()\` returns \`{ requests, retries }\`.
          `,
          starter: starter('createRetryBudget({ ratio, minRetries })'),
          sol: 'export function createRetryBudget({ ratio, minRetries }) {\n  let requests = 0;\n  let retries = 0;\n  return {\n    request() {\n      requests++;\n    },\n    tryRetry() {\n      const allowed = Math.max(minRetries, Math.floor(requests * ratio));\n      if (retries < allowed) {\n        retries++;\n        return true;\n      }\n      return false;\n    },\n    stats: () => ({ requests, retries }),\n  };\n}',
          tests: [
            t('minimum allowance with no traffic', "assert.equal(typeof mod.createRetryBudget, 'function', 'export createRetryBudget'); const b = mod.createRetryBudget({ ratio: 0.2, minRetries: 2 }); assert.equal(b.tryRetry(), true); assert.equal(b.tryRetry(), true); assert.equal(b.tryRetry(), false); assert.deepStrictEqual(b.stats(), { requests: 0, retries: 2 });"),
            t('allowance grows with traffic', 'const b = mod.createRetryBudget({ ratio: 0.2, minRetries: 1 }); for (let i = 0; i < 14; i++) b.request(); assert.equal(b.tryRetry(), true); assert.equal(b.tryRetry(), true); assert.equal(b.tryRetry(), false, "floor(14 * 0.2) = 2"); b.request(); assert.equal(b.tryRetry(), true, "15 requests allow 3"); assert.deepStrictEqual(b.stats(), { requests: 15, retries: 3 });'),
            t("a refused retry is not counted", "const b = mod.createRetryBudget({ ratio: 0.5, minRetries: 0 }); assert.equal(b.tryRetry(), false); b.request(); b.request(); b.request(); assert.equal(b.tryRetry(), true); assert.equal(b.tryRetry(), false); assert.deepStrictEqual(b.stats(), { requests: 3, retries: 1 });"),
          ],
          hints: ['Recompute the allowance on every tryRetry call from the current counts.', "`allowed = Math.max(minRetries, Math.floor(requests * ratio))`. Only a successful `tryRetry` increments `retries`; a refused one changes nothing."],
          why: 'Per-request retry limits still let total load triple during an outage, because every request retries. A budget caps the extra load system-wide: with ratio 0.1, retries can add at most 10% on top of real traffic. Production clients (for example gRPC and Envoy) use exactly this idea, usually over a sliding time window.',
          skills: ['reliability', 'backoff-retry'],
        },
        {
          slug: 'bulkhead',
          title: 'Bulkheads: a concurrency limit per dependency',
          prompt: code`
            A ship's bulkheads keep one flooded compartment from sinking the ship. Export \`createBulkhead(limits)\` where \`limits\` maps dependency names to max concurrent calls, and the key \`'*'\` (if present) is the limit for any other dependency (missing \`'*'\` means 0).
            Return \`{ tryAcquire(dep), release(dep), inUse(dep) }\`:
            - \`tryAcquire\` returns \`false\` if \`dep\` is at its limit, otherwise takes a slot and returns \`true\`.
            - \`release\` frees one slot (never going below 0). \`inUse\` returns the current count.
            Use own keys only: a dependency named \`'toString'\` must use the \`'*'\` limit.
          `,
          starter: starter('createBulkhead(limits)'),
          sol: "export function createBulkhead(limits) {\n  const used = new Map();\n  const limitOf = (dep) => (Object.hasOwn(limits, dep) ? limits[dep] : limits['*'] ?? 0);\n  const inUse = (dep) => used.get(dep) ?? 0;\n  return {\n    tryAcquire(dep) {\n      if (inUse(dep) >= limitOf(dep)) return false;\n      used.set(dep, inUse(dep) + 1);\n      return true;\n    },\n    release(dep) {\n      if (inUse(dep) > 0) used.set(dep, inUse(dep) - 1);\n    },\n    inUse,\n  };\n}",
          tests: [
            t('a full compartment does not affect others', "assert.equal(typeof mod.createBulkhead, 'function', 'export createBulkhead'); const b = mod.createBulkhead({ payments: 2, '*': 1 }); assert.equal(b.tryAcquire('payments'), true); assert.equal(b.tryAcquire('payments'), true); assert.equal(b.tryAcquire('payments'), false); assert.equal(b.tryAcquire('search'), true, 'search has its own slots'); assert.equal(b.tryAcquire('search'), false); assert.equal(b.inUse('payments'), 2);"),
            t('release frees a slot and never goes negative', "const b = mod.createBulkhead({ db: 1 }); b.tryAcquire('db'); b.release('db'); b.release('db'); assert.equal(b.inUse('db'), 0); assert.equal(b.tryAcquire('db'), true); assert.equal(b.tryAcquire('db'), false);"),
            t('no wildcard means unknown dependencies are refused; own keys only', "const b = mod.createBulkhead({ db: 1 }); assert.equal(b.tryAcquire('cache'), false); const w = mod.createBulkhead({ '*': 1 }); assert.equal(w.tryAcquire('toString'), true); assert.equal(w.tryAcquire('toString'), false);"),
          ],
          hints: ['Keep a Map of in-use counts per dependency.', 'Use Object.hasOwn(limits, dep) to choose between the dependency limit and the wildcard.'],
          why: 'Without bulkheads, a slow payment provider holds every worker slot while it hangs, and requests that never touch payments (search, product pages) queue behind it. Per-dependency limits turn "the whole site is down" into "checkout is degraded". This is the semaphore idea from your concurrency limiters in Asynchronous JavaScript, keyed by dependency.',
          skills: ['reliability', 'scalability'],
        },
        {
          slug: 'degrade-stale',
          title: 'Graceful degradation: serve stale on failure',
          prompt: code`
            In **Performance & Caching** you built TTL caches and stale-while-revalidate. Here a cache becomes a safety net.
            Export \`createDegradingReader({ fetch, now, staleMs })\` returning \`{ async get(key) }\`:
            - Call \`await fetch(key)\`. On success, remember \`{ value, at: now() }\` for the key and return \`{ value, source: 'live' }\`.
            - If fetch throws and a remembered value exists with \`now() - at <= staleMs\`, return \`{ value, source: 'stale' }\`.
            - Otherwise return \`{ value: null, source: 'unavailable' }\` (never throw).
          `,
          starter: starter('createDegradingReader({ fetch, now, staleMs })'),
          sol: "export function createDegradingReader({ fetch, now, staleMs }) {\n  const last = new Map();\n  return {\n    async get(key) {\n      try {\n        const value = await fetch(key);\n        last.set(key, { value, at: now() });\n        return { value, source: 'live' };\n      } catch {\n        const e = last.get(key);\n        if (e && now() - e.at <= staleMs) return { value: e.value, source: 'stale' };\n        return { value: null, source: 'unavailable' };\n      }\n    },\n  };\n}",
          tests: [
            t('live, then stale during an outage', "assert.equal(typeof mod.createDegradingReader, 'function', 'export createDegradingReader'); let t = 0; let down = false; const r = mod.createDegradingReader({ fetch: async (k) => { if (down) throw new Error('503'); return k + '@' + t; }, now: () => t, staleMs: 60 }); assert.deepStrictEqual(await r.get('menu'), { value: 'menu@0', source: 'live' }); down = true; t = 60; assert.deepStrictEqual(await r.get('menu'), { value: 'menu@0', source: 'stale' }); t = 61; assert.deepStrictEqual(await r.get('menu'), { value: null, source: 'unavailable' });"),
            t('unknown key during an outage never throws', "const r = mod.createDegradingReader({ fetch: async () => { throw new Error('down'); }, now: () => 0, staleMs: 1000 }); assert.deepStrictEqual(await r.get('x'), { value: null, source: 'unavailable' });"),
            t('a fresh success replaces the remembered value', "let t = 0; let n = 0; let down = false; const r = mod.createDegradingReader({ fetch: async () => { if (down) throw new Error('x'); return ++n; }, now: () => t, staleMs: 10 }); await r.get('k'); t = 50; await r.get('k'); down = true; t = 55; assert.deepStrictEqual(await r.get('k'), { value: 2, source: 'stale' });"),
          ],
          hints: ['Wrap the fetch in try/catch; the catch branch decides between stale and unavailable.', 'Store the time of the last success, not the time of the last attempt.'],
          why: 'Users usually prefer a menu that is a minute old to an error page. Returning the source lets the UI say "showing saved data", and the staleMs limit stops the system silently serving day-old prices. Never throwing keeps a dependency failure from cascading into the caller.',
          skills: ['reliability', 'caching'],
        },
        {
          slug: 'replay-breaker',
          title: 'Replay a circuit breaker over a request log',
          reviewOf: `${M}/failure-handling/circuit-breaker-challenge`,
          prompt: code`
            During an incident review you want to know what a circuit breaker **would** have done. Export \`replayBreaker(events, { threshold, cooldownMs })\`. \`events\` is an array of \`{ t, ok }\` sorted by \`t\`, where \`ok\` is what the dependency would have returned if called. Simulate the state machine from **Design Patterns**:
            - **closed**: the request is called. A failure increments the consecutive-failure count; reaching \`threshold\` opens the breaker (\`openedAt = t\`). A success resets the count.
            - **open**: if \`t - openedAt < cooldownMs\` the request is rejected (not called). Otherwise the breaker goes half-open and this request is the trial.
            - **half-open trial**: called. Success closes the breaker (count 0); failure re-opens it with \`openedAt = t\`.
            Return \`{ decisions, state }\`: \`decisions\` holds \`'called'\` or \`'rejected'\` per event, and \`state\` is the final state.
          `,
          starter: starter('replayBreaker(events, { threshold, cooldownMs })'),
          sol: "export function replayBreaker(events, { threshold, cooldownMs }) {\n  let state = 'closed';\n  let failures = 0;\n  let openedAt = 0;\n  const decisions = [];\n  for (const { t, ok } of events) {\n    if (state === 'open') {\n      if (t - openedAt < cooldownMs) {\n        decisions.push('rejected');\n        continue;\n      }\n      state = 'half-open';\n    }\n    decisions.push('called');\n    if (state === 'half-open') {\n      if (ok) {\n        state = 'closed';\n        failures = 0;\n      } else {\n        state = 'open';\n        openedAt = t;\n      }\n      continue;\n    }\n    if (ok) failures = 0;\n    else if (++failures >= threshold) {\n      state = 'open';\n      openedAt = t;\n    }\n  }\n  return { decisions, state };\n}",
          tests: [
            t('full cycle', "assert.equal(typeof mod.replayBreaker, 'function', 'export replayBreaker'); const ev = [[0, false], [10, true], [20, false], [30, false], [50, false], [129, true], [130, false], [200, true], [230, true], [240, false]].map(([t, ok]) => ({ t, ok })); assert.deepStrictEqual(mod.replayBreaker(ev, { threshold: 2, cooldownMs: 100 }), { decisions: ['called', 'called', 'called', 'called', 'rejected', 'rejected', 'called', 'rejected', 'called', 'called'], state: 'closed' });"),
            t('ends open', "const ev = [{ t: 0, ok: false }, { t: 1, ok: false }, { t: 2, ok: false }, { t: 3, ok: true }]; assert.deepStrictEqual(mod.replayBreaker(ev, { threshold: 3, cooldownMs: 10 }), { decisions: ['called', 'called', 'called', 'rejected'], state: 'open' });"),
            t('empty log', "assert.deepStrictEqual(mod.replayBreaker([], { threshold: 1, cooldownMs: 1 }), { decisions: [], state: 'closed' });"),
          ],
          hints: ['Handle the open state first: it either rejects or becomes half-open.', 'After pushing "called", branch on half-open vs closed.'],
          why: 'Replaying a log through the breaker answers "how many requests would we have shed, and how quickly would we have recovered?" before you change thresholds in production. It is the same state machine as the challenge, but as a pure function over data instead of a live wrapper around async calls.',
          skills: ['reliability', 'circuit-breaker'],
        },
      ],
      ['reliability']
    ),
    writtenEx({
      slug: 'review-retry-storm',
      title: 'Design review: the checkout retry storm',
      format: 'pr-review',
      difficulty: 2,
      skills: ['reliability', 'system-design'],
      prompt: code`
        Last Friday the payment provider slowed from 300 ms to 20 s for ten minutes, and the whole shop went down, including search and product pages. Here is the request path. Review it and propose concrete changes.

        - The browser calls \`POST /checkout\` with a 60 s timeout and retries 3 times on any error.
        - The API gateway forwards to the checkout service with a 30 s timeout and retries 3 times immediately on any error.
        - The checkout service calls the payment provider with no timeout and retries 3 times with a fixed 100 ms delay. It does not send an idempotency key.
        - All endpoints (search, product pages, checkout) share one pool of 200 worker slots in the checkout service's host process.
        - There is no circuit breaker. Dashboards showed worker slots at 200/200 within 40 seconds.

        Explain what happened, estimate the worst-case number of payment calls per user click, and list your changes with the reason for each.
      `,
      starter: 'What happened:\n\nAmplification estimate:\n\nChanges:\n',
      solution: code`
        What happened: the provider did not fail fast, it got slow. With no timeout, each payment call held a worker slot for up to 20 s. Because every endpoint shares one 200-slot pool, slots filled with hung payment calls and search and product pages queued behind them, so a payments slowdown became a total outage.

        Amplification: each layer makes 1 attempt + 3 retries = 4 tries. Browser 4 x gateway 4 x service 4 = up to 64 payment calls per click. Fixed 100 ms delays without jitter make every client retry in lockstep.

        Changes:
        1. Timeouts on every hop, shrinking inward: service-to-provider about 3 s (from the provider's p99), gateway about 5 s, browser about 8 s. A callee timeout must be shorter than its caller's.
        2. Retry at one layer only (the checkout service), only for retryable errors (timeouts, 503, connection resets, not 4xx), with exponential backoff, full jitter and a retry budget. The gateway and browser stop auto-retrying POSTs.
        3. Send an idempotency key per checkout (the API Design pattern) so a retried or timed-out-but-completed charge is never applied twice.
        4. A circuit breaker around the provider: after N consecutive failures, fail fast for a cooldown, then a half-open trial.
        5. Bulkheads: a separate concurrency limit for payment calls (for example 40 of the 200 slots) so search and product pages keep working.
        6. Degrade gracefully: when the breaker is open, accept the order as "payment pending" into a queue, or show a clear "try again in a minute" message.
      `,
      rubric: [
        { id: 'slow-not-down', label: 'Explains that a slow dependency with no timeout held worker slots, and that the shared pool spread the failure to unrelated endpoints.' },
        { id: 'amplification', label: 'Computes the multiplicative retry amplification (4 x 4 x 4 = 64 calls per click) and recommends retrying at a single layer.' },
        { id: 'timeouts-shrink', label: 'Proposes concrete timeouts on every hop, with inner timeouts shorter than outer ones.' },
        { id: 'retry-policy', label: 'Limits retries to retryable errors with exponential backoff plus jitter (and ideally a retry budget).' },
        { id: 'idempotency', label: 'Requires an idempotency key so retried payment calls cannot double-charge.' },
        { id: 'breaker-bulkhead', label: 'Adds a circuit breaker and a per-dependency bulkhead, and describes a degraded behavior while the breaker is open.' },
      ],
      hints: ['Count attempts per layer and multiply.', 'Ask why search went down when only payments were slow.'],
      explanation:
        'Most real outages look like this one: no single bug, just reasonable-looking local choices (retry a bit, wait a while) that multiply across layers. The fixes are the patterns from this lesson used together: timeouts bound the damage of slowness, single-layer jittered retries bound amplification, idempotency keys make retries safe, breakers shed load fast, and bulkheads keep the blast radius to one feature.',
    }),
    codeEx({
      slug: 'circuit-breaker-challenge',
      title: 'Challenge: a circuit breaker on an injected clock',
      difficulty: 3,
      prompt: code`
        Build the state machine from **Design Patterns** as a live wrapper around async calls. Export \`createCircuitBreaker({ failureThreshold, cooldownMs, now })\` returning \`{ call(fn), state() }\`, where \`call(fn)\` is async and \`fn\` is an async function.

        - **closed**: run \`await fn()\`. Success resets the consecutive-failure count and returns the value. Failure increments the count, rethrows the original error, and when the count reaches \`failureThreshold\` the breaker becomes **open** (remember \`now()\`).
        - **open**: if fewer than \`cooldownMs\` have passed since it opened, reject **without calling fn** with an Error whose message is \`'circuit open'\` and whose \`code\` is \`'EOPEN'\`. Otherwise become **half-open** and let this call through as the trial.
        - **half-open**: only one trial may be in flight; other calls reject with the same \`'circuit open'\` error. Trial success closes the breaker (count 0) and returns the value; trial failure re-opens it (fresh cooldown from \`now()\`) and rethrows.
        - \`state()\` returns \`'closed'\`, \`'open'\` or \`'half-open'\`. The open-to-half-open transition happens only inside \`call\`, so \`state()\` still reports \`'open'\` after the cooldown until the next call.
      `,
      starter: starter('createCircuitBreaker({ failureThreshold, cooldownMs, now })'),
      solution: code`
        export function createCircuitBreaker({ failureThreshold, cooldownMs, now }) {
          let state = 'closed';
          let failures = 0;
          let openedAt = 0;
          let trialInFlight = false;
          const openError = () => {
            const err = new Error('circuit open');
            err.code = 'EOPEN';
            return err;
          };
          const trip = () => {
            state = 'open';
            openedAt = now();
            failures = 0;
          };
          return {
            state: () => state,
            async call(fn) {
              if (state === 'open') {
                if (now() - openedAt < cooldownMs) throw openError();
                state = 'half-open';
              }
              if (state === 'half-open') {
                if (trialInFlight) throw openError();
                trialInFlight = true;
                try {
                  const value = await fn();
                  state = 'closed';
                  failures = 0;
                  return value;
                } catch (err) {
                  trip();
                  throw err;
                } finally {
                  trialInFlight = false;
                }
              }
              try {
                const value = await fn();
                failures = 0;
                return value;
              } catch (err) {
                failures++;
                if (failures >= failureThreshold) trip();
                throw err;
              }
            },
          };
        }
      `,
      tests: [
        t('opens after consecutive failures and fails fast', "assert.equal(typeof mod.createCircuitBreaker, 'function', 'export createCircuitBreaker'); let t = 0; const b = mod.createCircuitBreaker({ failureThreshold: 3, cooldownMs: 1000, now: () => t }); let calls = 0; const fail = async () => { calls++; throw new Error('503'); }; for (let i = 0; i < 3; i++) await assert.rejects(b.call(fail), /503/); assert.equal(b.state(), 'open'); await assert.rejects(b.call(fail), (e) => e.message === 'circuit open' && e.code === 'EOPEN'); assert.equal(calls, 3, 'an open breaker must not call fn');"),
        t('a success resets the failure count', "let t = 0; const b = mod.createCircuitBreaker({ failureThreshold: 3, cooldownMs: 1000, now: () => t }); const fail = async () => { throw new Error('x'); }; await assert.rejects(b.call(fail)); await assert.rejects(b.call(fail)); assert.equal(await b.call(async () => 'ok'), 'ok'); await assert.rejects(b.call(fail)); await assert.rejects(b.call(fail)); assert.equal(b.state(), 'closed');"),
        t('half-open trial closes the breaker after the cooldown', "let t = 0; const b = mod.createCircuitBreaker({ failureThreshold: 1, cooldownMs: 1000, now: () => t }); await assert.rejects(b.call(async () => { throw new Error('x'); })); t = 999; await assert.rejects(b.call(async () => 'too soon'), /circuit open/); t = 1000; assert.equal(b.state(), 'open', 'state() does not transition on its own'); assert.equal(await b.call(async () => 'recovered'), 'recovered'); assert.equal(b.state(), 'closed');"),
        t('a failed trial re-opens with a fresh cooldown', "let t = 0; const b = mod.createCircuitBreaker({ failureThreshold: 1, cooldownMs: 1000, now: () => t }); const fail = async () => { throw new Error('still down'); }; await assert.rejects(b.call(fail)); t = 1000; await assert.rejects(b.call(fail), /still down/); assert.equal(b.state(), 'open'); t = 1999; await assert.rejects(b.call(async () => 1), /circuit open/); t = 2000; assert.equal(await b.call(async () => 2), 2);"),
        t('only one trial in flight', ASYNC + "let t = 0; const b = mod.createCircuitBreaker({ failureThreshold: 1, cooldownMs: 100, now: () => t }); await assert.rejects(b.call(async () => { throw new Error('x'); })); t = 100; const d = deferred(); let trialCalls = 0; const p1 = b.call(() => { trialCalls++; return d.promise; }); assert.equal(b.state(), 'half-open'); let second = 0; await assert.rejects(b.call(async () => { second++; return 'x'; }), /circuit open/); assert.equal(second, 0); d.resolve('ok'); assert.equal(await p1, 'ok'); assert.equal(trialCalls, 1); assert.equal(b.state(), 'closed');"),
      ],
      hints: [
        'Keep state, a failure count, openedAt and a trialInFlight flag in the closure.',
        'At the top of call: if open, either reject or switch to half-open. Then branch on half-open vs closed.',
        'Use try/finally in the half-open branch so trialInFlight is always reset.',
      ],
      explanation:
        'A breaker turns a slow, failing dependency into a fast, explicit failure: while open, callers get an immediate EOPEN instead of tying up a worker for a full timeout, and the dependency gets breathing room to recover. The half-open state is what lets it heal automatically, and allowing exactly one trial stops a recovering service being flooded the moment the cooldown ends. Because the clock is injected, the cooldown boundary (999 vs 1000) is testable exactly.',
      skills: ['reliability', 'circuit-breaker'],
    }),
  ]
);

// ---------- Lesson: slos-availability ----------

const slosAvailability = lesson(
  'slos-availability',
  'SLOs, Error Budgets and Availability',
  `
## How reliable is reliable enough?

"Never down" is not a goal you can engineer or measure. Reliability engineering replaces it with three precise terms:

- An **SLI** (service level indicator) is a measurement: the fraction of requests that were good. "Good" must be defined, for example "status below 500" for availability, or "answered within 300 ms" for latency.
- An **SLO** (objective) is a target for an SLI over a window: "99.9% of checkout requests succeed over 30 days".
- The **error budget** is what the SLO leaves over: with 99.9% over 1,000,000 requests, 1,000 may fail. While budget remains, the team ships features; when it runs out, reliability work takes priority. The **burn rate** says how fast it is being spent: the current error rate divided by the allowed error rate. A burn rate of 1 spends exactly the whole budget over the window; a burn rate of 10 spends it in a tenth of the time.

This builds on things you already did. In **SQL & Data Modeling** and **Advanced SQL** you aggregated rows with \`COUNT\` and conditional sums; an SLI is exactly that aggregation over request records. In **Dates, Time & Formatting** you converted durations; "nines" are a duration conversion (99.9% over 30 days leaves 43.2 minutes of downtime).

### Composing availability

When a request needs several components **in series** (load balancer, then app, then database), all must work, so availabilities **multiply**. When components are **redundant in parallel** (two app servers behind a load balancer), the request fails only if all of them fail, so **failure probabilities multiply**. This assumes failures are independent, which shared power, shared deploys and shared config often break.

\`\`\`js
const serial = (parts) => parts.reduce((p, a) => p * a, 1);
const parallel = (parts) => 1 - parts.reduce((p, a) => p * (1 - a), 1);

const app = parallel([0.99, 0.99]);          // 1 - 0.01 * 0.01 = 0.9999
const total = serial([0.9999, app, 0.9995]); // LB, app tier, database
console.log(total.toFixed(4));               // "0.9993"
console.log(((1 - total) * 30 * 24 * 60).toFixed(1)); // about 30 minutes per month
\`\`\`

Line by line: \`serial\` multiplies, so every extra required component lowers the total. \`parallel\` multiplies the chances of failure, so two 99% servers together give 99.99%. The whole path is a series of the load balancer, the redundant app tier and one database, giving about 99.93%, or roughly 30 minutes of expected downtime in a 30-day month. The weakest **non-redundant** component (the 99.95% database) dominates. Adding a third app server would barely help, while a database replica with failover would.

All availability numbers in these exercises are simulated inputs. Real ones come from measured request logs, the SLIs you compute first.

### Common mistakes

- **Setting a 100% SLO.** It leaves zero budget, so every deploy is a violation, and no dependency you rely on offers 100% anyway.
- **An SLO higher than your dependencies allow.** If you call two 99.9% services in series, you cannot promise 99.99%.
- **Measuring the wrong thing**, such as CPU or "the server process is up", instead of what users experience: successful, fast requests.
- **Assuming independence.** Two replicas in the same rack, or deployed by the same bad config push, fail together.
- **Rounding too early.** Round only the final number you display; keep intermediate products exact.
`,
  [
    quiz({
      slug: 'quiz-serial-dependencies',
      prompt: 'An orders API is 99.95% available on its own, and every request also needs the auth service (99.9%) and the database (99.9%). Failures are independent. What is the best availability the orders endpoint can achieve?',
      options: ['About 99.75%', 'About 99.9%', 'About 99.95%', 'About 99.98%'],
      answer: 0,
      hints: ['Components in series multiply: 0.9995 x 0.999 x 0.999.'],
      explanation:
        '0.9995 x 0.999 x 0.999 is about 0.99750, so roughly 99.75%: lower than any single component. That is why a team cannot promise a higher SLO than the product of its hard dependencies, and why removing a serial dependency (or making it optional with a fallback) often helps more than polishing your own code.',
      skills: ['reliability', 'capacity-estimation'],
    }),
    quiz({
      slug: 'quiz-budget-spent',
      prompt: 'A search service has an SLO of 99.9% over 30 days. Halfway through the window it has served 2,000,000 requests and 2,600 failed. What does the error budget say?',
      options: [
        'The budget for the requests so far (2,000) is already exceeded, so the team should prioritize reliability work over risky launches',
        'Everything is fine: 2,600 is only 0.13% of requests',
        'The SLO is met because the window is not over yet',
        'The team has 600 failures of budget left',
      ],
      answer: 0,
      hints: ['Allowed failures = (1 - 0.999) x requests.'],
      explanation:
        'With 99.9% the allowed failure rate is 0.1%, so 2,000,000 requests allow 2,000 failures. 2,600 is 130% of that: the budget is overspent at half-time (a burn rate of 1.3). The usual error-budget policy is to pause risky launches and spend engineering time on reliability until the trend recovers.',
      skills: ['reliability'],
    }),
    outputEx({
      slug: 'output-nines-table',
      code: code`
        const minutesPer30Days = 30 * 24 * 60;
        for (const slo of [0.99, 0.999, 0.9999]) {
          const minutes = (1 - slo) * minutesPer30Days;
          console.log((slo * 100).toFixed(2) + '%', minutes.toFixed(1) + ' min');
        }
        const serial = 0.999 * 0.999;
        console.log('two 99.9% in series:', (serial * 100).toFixed(2) + '%');
      `,
      hints: ['30 days is 43,200 minutes.', 'Each extra nine divides the allowed downtime by 10.'],
      explanation:
        '99% allows 432 minutes (7.2 hours) a month, 99.9% allows 43.2 minutes, and 99.99% only about 4.3 minutes, which is less than one slow deploy rollback. Two 99.9% components in series give about 99.80%, double the downtime of either one. Keeping these few numbers in your head is most of SLO math.',
      skills: ['capacity-estimation'],
    }),
    ...drills(
      [
        {
          slug: 'availability-sli',
          title: 'An availability SLI from request records',
          prompt: code`
            In **SQL & Data Modeling** you counted rows with conditions. An SLI is that count divided by the total.
            Export \`availabilitySli(requests)\` where each request is \`{ status, latencyMs }\`. A request is **good** if \`status < 500\` (4xx are the client's fault and count as good).
            Return good / total rounded to 4 decimal places (\`Math.round(x * 10000) / 10000\`). With no requests return 1.
          `,
          starter: starter('availabilitySli(requests)'),
          sol: 'export function availabilitySli(requests) {\n  if (requests.length === 0) return 1;\n  const good = requests.filter((r) => r.status < 500).length;\n  return Math.round((good / requests.length) * 10000) / 10000;\n}',
          tests: [
            t('counts 5xx as bad and 4xx as good', "assert.equal(typeof mod.availabilitySli, 'function', 'export availabilitySli'); const reqs = [200, 201, 404, 500, 503, 200, 429, 200].map((status) => ({ status, latencyMs: 10 })); assert.equal(mod.availabilitySli(reqs), 0.75);"),
            t('rounds to 4 decimals', 'const reqs = [{ status: 200 }, { status: 200 }, { status: 502 }]; assert.equal(mod.availabilitySli(reqs), 0.6667);'),
            t('no traffic', 'assert.equal(mod.availabilitySli([]), 1);'),
          ],
          hints: ['filter for the good ones, then divide by the total.'],
          why: 'The definition of "good" is the most important design decision in an SLI. Counting 4xx as good means a client sending bad input cannot burn your budget, while 5xx means you failed. Returning 1 for no traffic avoids a 0/0 that would page someone at 3 a.m. for an idle service.',
          skills: ['reliability', 'observability'],
        },
        {
          slug: 'latency-sli',
          title: 'A latency SLI',
          prompt: code`
            Export \`latencySli(requests, thresholdMs)\`. Consider only requests with \`status < 500\` (failed requests are already counted by the availability SLI). Return the fraction of those with \`latencyMs <= thresholdMs\`, rounded to 4 decimal places. If there are no such requests, return 1.
          `,
          starter: starter('latencySli(requests, thresholdMs)'),
          sol: 'export function latencySli(requests, thresholdMs) {\n  const ok = requests.filter((r) => r.status < 500);\n  if (ok.length === 0) return 1;\n  const fast = ok.filter((r) => r.latencyMs <= thresholdMs).length;\n  return Math.round((fast / ok.length) * 10000) / 10000;\n}',
          tests: [
            t('fraction under the threshold, inclusive', "assert.equal(typeof mod.latencySli, 'function', 'export latencySli'); const reqs = [120, 300, 301, 80, 950].map((latencyMs) => ({ status: 200, latencyMs })); assert.equal(mod.latencySli(reqs, 300), 0.6);"),
            t('ignores failed requests', 'const reqs = [{ status: 200, latencyMs: 100 }, { status: 503, latencyMs: 5 }, { status: 200, latencyMs: 900 }]; assert.equal(mod.latencySli(reqs, 300), 0.5);'),
            t('rounding and empty', 'const reqs = [{ status: 200, latencyMs: 1 }, { status: 200, latencyMs: 1 }, { status: 200, latencyMs: 999 }]; assert.equal(mod.latencySli(reqs, 10), 0.6667); assert.equal(mod.latencySli([{ status: 500, latencyMs: 1 }], 10), 1);'),
          ],
          hints: ['Filter to non-5xx first, then count how many are within the threshold.', "Return 1 when no request is left after the filter. Otherwise `Math.round((fast / ok.length) * 10000) / 10000`, where `fast` uses `<=` so a request exactly at the threshold counts."],
          why: 'Users experience slowness as failure, so mature services have a latency SLO next to availability ("99% of requests under 300 ms"). Excluding 5xx keeps the two SLIs independent: a fast error should not improve your latency number.',
          skills: ['reliability', 'observability'],
        },
        {
          slug: 'allowed-downtime',
          title: 'Nines to minutes',
          prompt: code`
            In **Dates, Time & Formatting** you converted durations between units. Export \`allowedDowntimeMinutes(slo, days)\` returning the downtime an SLO allows over a window of \`days\`: \`(1 - slo) * days * 24 * 60\`, rounded to 1 decimal place (\`Math.round(x * 10) / 10\`).
          `,
          starter: starter('allowedDowntimeMinutes(slo, days)'),
          sol: 'export function allowedDowntimeMinutes(slo, days) {\n  return Math.round((1 - slo) * days * 24 * 60 * 10) / 10;\n}',
          tests: [
            t('monthly windows', "assert.equal(typeof mod.allowedDowntimeMinutes, 'function', 'export allowedDowntimeMinutes'); assert.equal(mod.allowedDowntimeMinutes(0.999, 30), 43.2); assert.equal(mod.allowedDowntimeMinutes(0.9999, 30), 4.3); assert.equal(mod.allowedDowntimeMinutes(0.9995, 28), 20.2);"),
            t('weekly and yearly', 'assert.equal(mod.allowedDowntimeMinutes(0.99, 7), 100.8); assert.equal(mod.allowedDowntimeMinutes(0.999, 365), 525.6);'),
            t('100% allows nothing', 'assert.equal(mod.allowedDowntimeMinutes(1, 30), 0);'),
          ],
          hints: ['A day has 24 * 60 = 1440 minutes.'],
          why: 'Translating nines into minutes makes an SLO concrete: 99.99% means about 4 minutes a month, which rules out manual failover and any deploy that needs a maintenance window. Rounding only at the end avoids errors such as 43.199999.',
          skills: ['reliability', 'capacity-estimation'],
        },
        {
          slug: 'error-budget',
          title: 'Error budget remaining',
          prompt: code`
            Export \`errorBudget({ slo, total, failed })\` returning \`{ allowed, remaining, consumedPct }\`:
            - \`allowed = Math.round((1 - slo) * total)\` failures.
            - \`remaining = allowed - failed\` (negative when overspent).
            - \`consumedPct = Math.round((failed / allowed) * 1000) / 10\` (one decimal). If \`allowed\` is 0, \`consumedPct\` is 100 when \`failed > 0\`, else 0.
          `,
          starter: starter('errorBudget({ slo, total, failed })'),
          sol: 'export function errorBudget({ slo, total, failed }) {\n  const allowed = Math.round((1 - slo) * total);\n  const remaining = allowed - failed;\n  const consumedPct = allowed === 0 ? (failed > 0 ? 100 : 0) : Math.round((failed / allowed) * 1000) / 10;\n  return { allowed, remaining, consumedPct };\n}',
          tests: [
            t('partially spent', "assert.equal(typeof mod.errorBudget, 'function', 'export errorBudget'); assert.deepStrictEqual(mod.errorBudget({ slo: 0.999, total: 1000000, failed: 250 }), { allowed: 1000, remaining: 750, consumedPct: 25 });"),
            t('overspent', 'assert.deepStrictEqual(mod.errorBudget({ slo: 0.999, total: 2000000, failed: 2600 }), { allowed: 2000, remaining: -600, consumedPct: 130 });'),
            t('one decimal and tiny traffic', 'assert.deepStrictEqual(mod.errorBudget({ slo: 0.99, total: 3000, failed: 7 }), { allowed: 30, remaining: 23, consumedPct: 23.3 }); assert.deepStrictEqual(mod.errorBudget({ slo: 0.999, total: 100, failed: 1 }), { allowed: 0, remaining: -1, consumedPct: 100 }); assert.deepStrictEqual(mod.errorBudget({ slo: 0.999, total: 100, failed: 0 }), { allowed: 0, remaining: 0, consumedPct: 0 });'),
          ],
          hints: ['Round `allowed` to a whole number of failures before using it.', 'Guard the division when allowed is 0.'],
          why: 'The error budget turns an SLO into a decision tool: "we have 750 failures left this month" can be weighed against a risky migration. The zero-allowed guard matters for low-traffic services, where a strict SLO rounds down to no budget at all, which is itself a sign the SLO window or target needs rethinking.',
          skills: ['reliability', 'slo-math'],
        },
        {
          slug: 'burn-rate',
          title: 'Burn rate',
          prompt: code`
            Export \`burnRate({ slo, requests, failures })\`: the observed error rate (\`failures / requests\`) divided by the allowed error rate (\`1 - slo\`), rounded to 2 decimal places. Return 0 when \`requests\` is 0.
          `,
          starter: starter('burnRate({ slo, requests, failures })'),
          sol: 'export function burnRate({ slo, requests, failures }) {\n  if (requests === 0) return 0;\n  return Math.round((failures / requests / (1 - slo)) * 100) / 100;\n}',
          tests: [
            t('normal and fast burns', "assert.equal(typeof mod.burnRate, 'function', 'export burnRate'); assert.equal(mod.burnRate({ slo: 0.999, requests: 10000, failures: 10 }), 1); assert.equal(mod.burnRate({ slo: 0.999, requests: 10000, failures: 144 }), 14.4);"),
            t('slow burn and rounding', 'assert.equal(mod.burnRate({ slo: 0.99, requests: 3000, failures: 10 }), 0.33); assert.equal(mod.burnRate({ slo: 0.995, requests: 800, failures: 0 }), 0);'),
            t('no traffic', 'assert.equal(mod.burnRate({ slo: 0.999, requests: 0, failures: 0 }), 0);'),
          ],
          hints: ['Allowed error rate = 1 - slo.'],
          why: 'Burn rate is what good SLO alerts fire on. A burn rate of 14.4 sustained for an hour spends 2% of a 30-day budget, which is urgent; a burn rate of 1 is exactly on budget and should not page anyone. Alerting on burn rate instead of raw error counts automatically scales with traffic and with the SLO target.',
          skills: ['reliability', 'observability'],
        },
        {
          slug: 'serial-availability',
          title: 'Availability of components in series',
          prompt: code`
            Export \`serialAvailability(parts)\`: the availability of a request path that needs **every** component in \`parts\` (an array of availabilities between 0 and 1). Multiply them, then round to 6 decimal places (\`Math.round(x * 1e6) / 1e6\`). An empty path has availability 1.
          `,
          starter: starter('serialAvailability(parts)'),
          sol: 'export function serialAvailability(parts) {\n  const a = parts.reduce((p, x) => p * x, 1);\n  return Math.round(a * 1e6) / 1e6;\n}',
          tests: [
            t('multiplies', "assert.equal(typeof mod.serialAvailability, 'function', 'export serialAvailability'); assert.equal(mod.serialAvailability([0.999, 0.999, 0.9995]), 0.997502); assert.equal(mod.serialAvailability([0.9999, 0.99]), 0.989901);"),
            t('single and empty', 'assert.equal(mod.serialAvailability([0.95]), 0.95); assert.equal(mod.serialAvailability([]), 1);'),
          ],
          hints: ['reduce with a starting value of 1.'],
          why: 'Every required hop lowers availability, so long synchronous call chains are fragile: ten 99.9% services in series are only about 99%. This is the arithmetic behind advice like "make non-critical calls asynchronous or optional".',
          skills: ['reliability', 'capacity-estimation'],
        },
        {
          slug: 'parallel-availability',
          title: 'Availability of redundant components',
          prompt: code`
            Export \`parallelAvailability(parts)\`: the availability of a group of redundant components where **any one** working is enough. Assume independent failures: \`1 - product of (1 - a)\`. Round to 6 decimal places. An empty group has availability 0.
          `,
          starter: starter('parallelAvailability(parts)'),
          sol: 'export function parallelAvailability(parts) {\n  const allFail = parts.reduce((p, x) => p * (1 - x), 1);\n  return Math.round((1 - allFail) * 1e6) / 1e6;\n}',
          tests: [
            t('redundancy multiplies failure chances', "assert.equal(typeof mod.parallelAvailability, 'function', 'export parallelAvailability'); assert.equal(mod.parallelAvailability([0.99, 0.99]), 0.9999); assert.equal(mod.parallelAvailability([0.9, 0.9, 0.9]), 0.999); assert.equal(mod.parallelAvailability([0.95, 0.98]), 0.999);"),
            t('single and empty', 'assert.equal(mod.parallelAvailability([0.9]), 0.9); assert.equal(mod.parallelAvailability([]), 0);'),
          ],
          hints: ['The group fails only if every member fails: multiply the (1 - a) values.'],
          why: 'Redundancy is how cheap, unreliable machines become a reliable service: three 90% servers give 99.9%. The independence assumption is the catch. Replicas sharing a rack, a region or a deploy pipeline fail together, and then the real number is much closer to a single server.',
          skills: ['reliability', 'scalability'],
        },
        {
          slug: 'required-replicas',
          title: 'How many replicas do we need?',
          reviewOf: `${M}/slos-availability/compose-availability-challenge`,
          prompt: code`
            Capacity planning in reverse: export \`requiredReplicas(single, target, maxReplicas)\` returning the smallest \`n\` from 1 to \`maxReplicas\` such that \`n\` independent replicas of availability \`single\` in parallel reach at least \`target\`. Compare using the parallel availability rounded to 6 decimals (\`Math.round((1 - (1 - single) ** n) * 1e6) / 1e6 >= target\`). Return \`null\` if even \`maxReplicas\` is not enough.
          `,
          starter: starter('requiredReplicas(single, target, maxReplicas)'),
          sol: 'export function requiredReplicas(single, target, maxReplicas) {\n  for (let n = 1; n <= maxReplicas; n++) {\n    const a = Math.round((1 - (1 - single) ** n) * 1e6) / 1e6;\n    if (a >= target) return n;\n  }\n  return null;\n}',
          tests: [
            t('typical sizing', "assert.equal(typeof mod.requiredReplicas, 'function', 'export requiredReplicas'); assert.equal(mod.requiredReplicas(0.99, 0.9999, 10), 2); assert.equal(mod.requiredReplicas(0.9, 0.9999, 10), 4); assert.equal(mod.requiredReplicas(0.999, 0.99, 10), 1);"),
            t('not reachable within the limit', 'assert.equal(mod.requiredReplicas(0.5, 0.99, 5), null); assert.equal(mod.requiredReplicas(0.5, 0.99, 7), 7);'),
            t("one replica can be enough; rounding decides the boundary", "assert.equal(mod.requiredReplicas(0.9999, 0.999, 3), 1); assert.equal(mod.requiredReplicas(0.999, 0.999999, 3), 2); assert.equal(mod.requiredReplicas(0.999, 0.999999, 1), null);"),
          ],
          hints: ['Loop n upward and return as soon as the target is met.', 'n replicas all fail with probability (1 - single) ** n.'],
          why: 'This is the parallel formula from the challenge used to answer a planning question: "how many app servers until this tier stops being the weak link?" Each replica cuts the failure chance by the same factor, so a few replicas reach many nines quickly, as long as their failures really are independent.',
          skills: ['reliability', 'capacity-estimation'],
        },
      ],
      ['reliability', 'slo-math']
    ),
    writtenEx({
      slug: 'review-slo-proposal',
      title: 'Design review: an SLO proposal',
      format: 'pr-review',
      difficulty: 2,
      skills: ['reliability', 'system-design'],
      prompt: code`
        The team behind an internal "profile" service opened a design doc proposing their first SLO. Review it.

        > **SLO:** the profile service will be 100% available.
        > **SLI:** a health-check script pings \`GET /health\` once a minute; the service is "up" if the process answers.
        > **Architecture:** each request goes through the shared API gateway (measured 99.95%), our service (two instances behind the gateway), and one Postgres primary (measured 99.9%, no replica). Every profile request also calls the avatar service (99.5%) synchronously and fails if it fails.
        > **Policy:** if we miss the SLO, we will write a postmortem.

        Write findings: what is wrong with the SLO and SLI, what availability the architecture can actually reach, and what you would propose instead (target, SLI definition, window, budget policy, and architecture changes).
      `,
      starter: 'Findings:\n\nAchievable availability:\n\nProposal:\n',
      solution: code`
        Findings:
        1. 100% leaves zero error budget: every failed request, deploy or dependency blip is a violation, so the SLO will be missed constantly and teach people to ignore it.
        2. The SLI measures the wrong thing. A once-a-minute health ping on /health says the process answers, not that users' profile requests succeed; a broken database or avatar service still shows "up". Measure real requests: good = status < 500 (and optionally latency under a threshold) over all profile requests.
        3. The architecture cannot reach it. Required components in series: gateway 0.9995 x Postgres 0.999 x avatar 0.995 (the two app instances in parallel are close to 1) is about 0.9935, roughly 99.35%, which is about 4.7 hours of downtime a month.
        4. "Write a postmortem" is not a budget policy; there is no rule for what changes when the budget runs out.

        Proposal: start at 99.5% of profile requests good (status < 500), measured from gateway logs over a rolling 28-day window, which is about 3.4 hours of budget. Policy: when more than 50% is spent, slow risky launches; at 100%, freeze feature deploys and prioritize reliability work. Architecture: make the avatar call optional with a default avatar fallback and a short timeout (removing the 99.5% serial dependency), add a Postgres replica with automated failover, then raise the target toward 99.9% once measured SLIs support it.
      `,
      rubric: [
        { id: 'no-budget', label: 'Explains that a 100% SLO leaves no error budget and is unachievable and unhelpful.' },
        { id: 'user-facing-sli', label: 'Replaces the health-check ping with a request-based SLI over real traffic, with "good" defined (e.g. status < 500, optionally latency).' },
        { id: 'serial-math', label: 'Multiplies the serial dependencies (about 0.9995 x 0.999 x 0.995, roughly 99.35%) to show what is actually achievable.' },
        { id: 'target-window', label: 'Proposes a realistic target with a window and converts it into a concrete budget (minutes or failed requests).' },
        { id: 'budget-policy', label: 'Defines an error-budget policy with concrete actions as the budget is consumed.' },
        { id: 'architecture-fixes', label: 'Recommends architecture changes such as making the avatar call optional with a fallback and adding database failover.' },
      ],
      hints: ['Multiply the required components first.', 'Ask whether the health check would notice the database being down.'],
      explanation:
        'A good SLO is achievable, measured from the user\'s point of view, and tied to a policy that changes behavior. The serial-composition arithmetic from this lesson shows quickly when a target is fantasy, and it also points to the fix: remove or soften the weakest serial dependency rather than polishing the service itself.',
    }),
    codeEx({
      slug: 'compose-availability-challenge',
      title: 'Challenge: availability of a system diagram',
      difficulty: 3,
      prompt: code`
        Architecture diagrams nest: a region is a series of components, the app tier is several servers in parallel, and the whole system may be two regions in parallel. Export \`composeAvailability(node)\` for a tree of nodes:
        - \`{ kind: 'component', name, availability }\`
        - \`{ kind: 'serial', parts: [node, ...] }\`: all parts are required (availabilities multiply; an empty serial group is 1).
        - \`{ kind: 'parallel', parts: [node, ...] }\`: any one part is enough (\`1 - product of (1 - a)\`; an empty parallel group is 0).
        Any other \`kind\` throws an Error whose message includes the kind.

        Return \`{ availability, monthlyDowntimeMinutes }\`. Compute the whole tree **unrounded**, then round \`availability\` to 6 decimals; \`monthlyDowntimeMinutes\` is \`(1 - roundedAvailability) * 30 * 24 * 60\` rounded to 1 decimal.
      `,
      starter: starter('composeAvailability(node)'),
      solution: code`
        function raw(node) {
          switch (node.kind) {
            case 'component':
              return node.availability;
            case 'serial':
              return node.parts.reduce((p, part) => p * raw(part), 1);
            case 'parallel':
              return 1 - node.parts.reduce((p, part) => p * (1 - raw(part)), 1);
            default:
              throw new Error('unknown node kind: ' + node.kind);
          }
        }

        export function composeAvailability(node) {
          const availability = Math.round(raw(node) * 1e6) / 1e6;
          const monthlyDowntimeMinutes = Math.round((1 - availability) * 30 * 24 * 60 * 10) / 10;
          return { availability, monthlyDowntimeMinutes };
        }
      `,
      tests: [
        t('a single region', "assert.equal(typeof mod.composeAvailability, 'function', 'export composeAvailability'); const c = (name, availability) => ({ kind: 'component', name, availability }); const region = { kind: 'serial', parts: [c('lb', 0.9999), { kind: 'parallel', parts: [c('app1', 0.99), c('app2', 0.99)] }, c('db', 0.9995)] }; assert.deepStrictEqual(mod.composeAvailability(region), { availability: 0.9993, monthlyDowntimeMinutes: 30.2 });"),
        t('two regions in parallel', "const c = (name, availability) => ({ kind: 'component', name, availability }); const region = () => ({ kind: 'serial', parts: [c('app', 0.999), c('db', 0.999)] }); assert.deepStrictEqual(mod.composeAvailability({ kind: 'parallel', parts: [region(), region()] }), { availability: 0.999996, monthlyDowntimeMinutes: 0.2 });"),
        t('deep nesting rounds only at the end', "const c = (name, availability) => ({ kind: 'component', name, availability }); const cell = () => ({ kind: 'serial', parts: [c('app', 0.995), c('cache', 0.999)] }); const tree = { kind: 'serial', parts: [c('dns', 0.9999), { kind: 'parallel', parts: [cell(), cell()] }, c('db', 0.9999)] }; assert.deepStrictEqual(mod.composeAvailability(tree), { availability: 0.999764, monthlyDowntimeMinutes: 10.2 });"),
        t('leaf, empty groups and unknown kinds', "assert.deepStrictEqual(mod.composeAvailability({ kind: 'component', name: 'x', availability: 0.9 }), { availability: 0.9, monthlyDowntimeMinutes: 4320 }); assert.deepStrictEqual(mod.composeAvailability({ kind: 'serial', parts: [] }), { availability: 1, monthlyDowntimeMinutes: 0 }); assert.deepStrictEqual(mod.composeAvailability({ kind: 'parallel', parts: [] }), { availability: 0, monthlyDowntimeMinutes: 43200 }); assert.throws(() => mod.composeAvailability({ kind: 'serial', parts: [{ kind: 'quorum', parts: [] }] }), /quorum/);"),
      ],
      hints: [
        'Write a recursive helper that returns the unrounded availability of any node.',
        'serial: reduce with p * raw(part) starting at 1. parallel: 1 - reduce of p * (1 - raw(part)) starting at 1.',
        'Round once, in the exported function, then compute downtime from the rounded value.',
      ],
      explanation:
        'A system diagram is a tree, so its availability is a recursive fold, the same recursive decomposition you used on trees in Functions Deep Dive and Data Structures & Algorithms. Serial nodes multiply successes and parallel nodes multiply failures, which is why redundancy at the top (two regions) can beat a stack of nines inside one region. Rounding only at the end keeps tiny per-level errors from compounding, and converting to monthly minutes makes the number something a team can plan around.',
      skills: ['reliability', 'recursion'],
    }),
  ]
);

export default module_('reliability', 'Reliability', [failureHandling, slosAvailability]);
