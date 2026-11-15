import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';

// ---------- Lesson: systems-view (Wave 5) ----------
// Higher-order functions and closures as the glue of real services:
// middleware pipelines, wrappers that time/retry/cache calls, and small
// stateful guards (rate limiters, circuit breakers). Clocks and random
// sources are injected so everything is deterministic.

const SD = 'system-design';

export default lesson(
  'systems-view',
  'Systems view: functions at scale',
  `
## Wrapping calls is how services stay healthy

A real backend spends much of its code not on business logic but on the way **around** it. That code logs and times each request, checks authentication, retries flaky calls, caches slow lookups and stops calling a dependency that is down. Almost all of it is written with this course's two big ideas:

- **Higher-order functions.** A wrapper takes a function and returns a new function with extra behavior. \`once\` and \`memoize\` from the **Closures** lesson already work this way. A *middleware pipeline* is \`pipe\` from **Composition: pipe and compose**: each step receives the request and passes along a new one, or stops the chain.
- **Closures.** A wrapper needs memory: a cache, a failure counter, the start of the current time window. **Closures** showed how a factory such as \`makeLimiter\` keeps private state between calls. A *rate limiter* and a *circuit breaker* are exactly that, plus a clock.

To keep everything testable, the wrappers here never read the real time or random numbers. They receive \`now()\` and \`random()\` as arguments. This is the **pure functions** lesson applied: inject the side effect so tests can control it. A test can then say "advance the clock 5 seconds" without waiting. These are simulations of production components, written as plain synchronous functions.

### Worked example: a timing wrapper

\`\`\`js
function withTiming(fn, now, record) {
  return function (...args) {          // same call shape as fn
    const start = now();
    try {
      return fn(...args);               // the real work, unchanged
    } finally {
      record(now() - start);            // runs on success AND on throw
    }
  };
}

let t = 0;
const clock = () => t;
const durations = [];
const slowAdd = (a, b) => { t += 40; return a + b; };   // fake 40ms of work
const timed = withTiming(slowAdd, clock, (ms) => durations.push(ms));
timed(2, 3);   // 5
durations;     // [40]
\`\`\`

Line by line: the outer function is a factory, and the returned function closes over \`fn\`, \`now\` and \`record\`. Rest and spread (\`...args\`) forward any arguments, so callers cannot tell the wrapper apart from the original. \`finally\` guarantees the measurement even when \`fn\` throws. Failed requests are often the slow ones, so dropping them would make your dashboards lie. The fake clock makes the result exact and repeatable.

### Common mistakes

- **Memoizing impure calls forever.** \`memoize(getBalance)\` returns yesterday's balance. Service results change, so caches need a TTL (an expiry time).
- **Building cache keys from only the first argument**, or with \`String(args)\`. \`String([{}])\` is \`'[object Object]'\` for every object. \`JSON.stringify(args)\` is safer for plain data.
- **Retrying everything.** Retrying a validation error never helps, and retrying a non-idempotent call such as charging a card can do the work twice.
- **Retrying in lockstep.** If 1,000 clients all wait exactly 100 ms and retry together, they knock the recovering server over again. Add *jitter*, a random spread.
- **Reading \`Date.now()\` inside the wrapper.** It makes tests slow and flaky. Inject the clock.
`,
  [
    quiz({
      slug: 'quiz-middleware-order',
      skills: [SD, 'higher-order-functions'],
      prompt: 'A server runs `pipe(logRequest, authenticate, rateLimit, handler)` on every request, and each step can stop the chain. Why put `logRequest` first?',
      options: [
        'pipe runs functions right to left, so the logger placed first actually runs last, after every other step',
        'So requests rejected by authenticate or rateLimit are still logged; otherwise attacks would be invisible',
        'Logging must happen before the clock starts',
        'Order does not matter in a pipeline',
      ],
      answer: 1,
      explanation:
        '`pipe` runs left to right, as you saw in the composition lesson, and a step that stops the chain means later steps never run. Logging first records every request, including the rejected ones, and those are exactly the requests you need to see during an incident. Order is policy: authenticate before rateLimit, for instance, lets you rate-limit per user instead of per IP.',
      hints: ['If authenticate rejects a request, which steps after it run?'],
    }),
    quiz({
      slug: 'quiz-memoize-service',
      skills: [SD, 'memoization'],
      prompt: 'Which call is safe to memoize forever, with no expiry, in a long-running server?',
      options: [
        '`getAccountBalance(userId)`',
        '`slugify(title)`, a pure string transformation',
        '`getExchangeRate("USD", "EUR")`',
        '`isFeatureEnabled("new-checkout")`',
      ],
      answer: 1,
      explanation:
        'Memoizing is only safe forever for pure functions, where the same input always gives the same output: the `quiz-memoize-safe` rule from the closures lesson. Balances, exchange rates and flags change over time, so cached copies go stale. They need a TTL, or explicit invalidation when the data changes.',
      hints: ['Which of these can change while the server keeps running?'],
    }),
    quiz({
      slug: 'quiz-retry-idempotent',
      skills: [SD, 'reliability'],
      prompt: 'A `chargeCard(order)` call times out. The payment provider may or may not have charged the card. What makes retrying safe?',
      options: [
        'Retrying immediately, before the provider notices',
        'Sending an idempotency key (for example the order id) so the provider performs the charge at most once, however many times the request arrives',
        'Wrapping the call in try/catch',
        'Retrying is never safe, so give up',
      ],
      answer: 1,
      explanation:
        'A timeout means "unknown", not "failed". The work may already have happened. Retrying blindly can charge twice. An idempotency key lets the receiver recognize a repeat and return the original result. Retry wrappers should only wrap operations that are naturally idempotent or have been made idempotent.',
      hints: ['What does a timeout tell you about whether the work happened?'],
    }),
    quiz({
      slug: 'quiz-jitter',
      skills: [SD, 'reliability'],
      prompt: 'A database restarts and 5,000 clients all retry with exactly the same backoff: 100 ms, then 200 ms, then 400 ms. What problem does adding random jitter to each delay solve?',
      options: [
        'It makes retries finish faster on average, because each client then waits a slightly shorter time before retrying',
        'It spreads retries out over time, so they do not arrive as synchronized waves that swamp the database',
        'It guarantees every retry succeeds',
        'It removes the need for a retry limit',
      ],
      answer: 1,
      explanation:
        'Identical schedules keep clients in lockstep. Each retry round becomes a spike of 5,000 requests at the same instant, known as a *thundering herd*. Random jitter scatters them across the window, so the server sees a steady trickle. The randomness is injected as a `random()` function, which keeps tests deterministic.',
      hints: ['Picture all 5,000 clients on the same timeline.'],
    }),
    outputEx({
      slug: 'output-onion-middleware',
      skills: [SD, 'higher-order-functions'],
      prompt: 'Express-style middleware calls `next()` to run the rest of the chain. Predict the output.',
      code: code`
        function chain(middlewares, handler) {
          return function run(req) {
            function dispatch(i) {
              if (i === middlewares.length) return handler(req);
              return middlewares[i](req, () => dispatch(i + 1));
            }
            return dispatch(0);
          };
        }

        const log = (req, next) => { console.log('log in'); const res = next(); console.log('log out'); return res; };
        const auth = (req, next) => { console.log('auth'); return req.user ? next() : 'denied'; };
        const app = chain([log, auth], () => { console.log('handler'); return 'ok'; });

        console.log(app({ user: 'ada' }));
        console.log(app({}));
      `,
      explanation:
        'Each middleware wraps everything after it, like the layers of an onion. For a logged-in user, `log in` runs, then `auth`, then `handler`, and the stack unwinds to `log out` before `ok` prints. For an anonymous request `auth` returns `denied` without calling `next`, so the handler never runs, but `log` still prints both lines. This is why logging and timing middleware sits on the outside.',
      hints: ['Code after next() runs once the inner layers have returned.', 'auth may return without calling next.'],
    }),
    outputEx({
      slug: 'output-memo-hits',
      skills: [SD, 'memoization'],
      prompt: 'A memoized price lookup in front of a slow service. Predict the output.',
      code: code`
        let serviceCalls = 0;
        function fetchPrice(sku) {
          serviceCalls += 1;
          return sku.length * 100;
        }
        function memoize(fn) {
          const cache = {};
          return (key) => {
            if (!(key in cache)) cache[key] = fn(key);
            return cache[key];
          };
        }
        const price = memoize(fetchPrice);
        console.log(price('pen'), price('pen'), price('marker'), price('pen'));
        console.log('service calls: ' + serviceCalls);
      `,
      explanation:
        'Only the first lookup of each sku reaches the "service". The second and fourth `pen` calls are cache hits. Four requests cost two service calls: a 50% hit rate. A cache tier in front of a database works the same way. The hit rate decides how much load the database is spared.',
      hints: ['The cache is keyed by sku.', 'Count the distinct skus.'],
    }),
    outputEx({
      slug: 'output-retry-log',
      skills: [SD, 'reliability'],
      prompt: 'A retry wrapper around a flaky dependency. Predict the output.',
      code: code`
        function retry(fn, attempts) {
          let lastError;
          for (let i = 1; i <= attempts; i++) {
            try {
              return fn(i);
            } catch (err) {
              console.log('attempt ' + i + ' failed: ' + err.message);
              lastError = err;
            }
          }
          throw lastError;
        }
        const flaky = (n) => {
          if (n < 3) throw new Error('timeout');
          return 'ok on ' + n;
        };
        console.log(retry(flaky, 5));
        try {
          retry(() => { throw new Error('down'); }, 2);
        } catch (err) {
          console.log('gave up: ' + err.message);
        }
      `,
      explanation:
        'The first call fails twice, then succeeds on attempt 3, and the loop returns at once without using attempts 4 and 5. The second call fails both of its attempts and rethrows the last error to the caller. A retry wrapper must stop on success and must eventually give up, because an endless retry loop turns a short outage into a self-inflicted one.',
      hints: ['return inside the loop ends the function immediately.'],
    }),
    codeEx({
      slug: 'request-pipeline',
      skills: [SD, 'higher-order-functions'],
      title: 'Request pipeline that can stop',
      prompt:
        'Middleware is `pipe` with an exit. Export `runPipeline(steps, req)`. Pass `req` through each step in order, where every step receives the current request and returns the next one. If a step returns `null`, stop immediately and return `null`: the request was rejected, and **later steps must not run**. Otherwise return the final request.',
      starter: 'export function runPipeline(steps, req) {\n  // your code here\n}\n',
      solution: code`
        export function runPipeline(steps, req) {
          let current = req;
          for (const step of steps) {
            current = step(current);
            if (current === null) return null;
          }
          return current;
        }
      `,
      tests: [
        { name: 'runs steps in order', code: "assert.equal(typeof mod.runPipeline, 'function', 'export runPipeline'); const out = mod.runPipeline([(r) => ({ ...r, trace: r.trace + 'a' }), (r) => ({ ...r, trace: r.trace + 'b' })], { trace: '' }); assert.deepStrictEqual(out, { trace: 'ab' });" },
        { name: 'null stops the chain', code: "let reached = false; const out = mod.runPipeline([() => null, (r) => { reached = true; return r; }], { path: '/' }); assert.strictEqual(out, null); assert.equal(reached, false, 'steps after a rejection must not run');" },
        { name: 'no steps returns the request', code: "const req = { path: '/x' }; assert.strictEqual(mod.runPipeline([], req), req);" },
        { name: 'auth example', code: "const auth = (r) => (r.token === 'good' ? { ...r, user: 'ada' } : null); const greet = (r) => ({ ...r, body: 'hi ' + r.user }); assert.deepStrictEqual(mod.runPipeline([auth, greet], { token: 'good' }), { token: 'good', user: 'ada', body: 'hi ada' }); assert.strictEqual(mod.runPipeline([auth, greet], { token: 'bad' }), null);" },
      ],
      hints: ['A loop over the steps, reassigning the current request.', 'Check for null right after each step and return early.'],
      explanation:
        'This is `pipe` from the composition lesson with an early exit. Each step can enrich the request (add `user` after authentication) or reject it. Stopping at the first `null` is what keeps unauthenticated requests away from handlers. Because steps are plain functions, each one can be unit-tested alone and reordered as policy changes.',
    }),
    codeEx({
      slug: 'with-timing',
      skills: [SD, 'observability'],
      title: 'Timing wrapper with an injected clock',
      prompt:
        'Export `withTiming(fn, now, record)`. It returns a function that takes any arguments, calls `fn` with them, and returns its result. It calls `record(durationMs)` with `now()` after minus `now()` before, **even when `fn` throws**. In that case the error must still reach the caller. Use the injected `now`, never `Date.now`.',
      starter: 'export function withTiming(fn, now, record) {\n  // your code here\n}\n',
      solution: code`
        export function withTiming(fn, now, record) {
          return function (...args) {
            const start = now();
            try {
              return fn(...args);
            } finally {
              record(now() - start);
            }
          };
        }
      `,
      tests: [
        { name: 'returns the result and records duration', code: "assert.equal(typeof mod.withTiming, 'function', 'export withTiming'); let t = 100; const seen = []; const timed = mod.withTiming((a, b) => { t += 25; return a * b; }, () => t, (ms) => seen.push(ms)); assert.equal(timed(6, 7), 42); assert.deepStrictEqual(seen, [25]);" },
        { name: 'records failures and rethrows', code: "let t = 0; const seen = []; const timed = mod.withTiming(() => { t += 90; throw new Error('db down'); }, () => t, (ms) => seen.push(ms)); assert.throws(() => timed(), /db down/); assert.deepStrictEqual(seen, [90]);" },
        { name: 'forwards every argument', code: "const timed = mod.withTiming((...xs) => xs.join('-'), () => 0, () => {}); assert.equal(timed('a', 'b', 'c'), 'a-b-c');" },
      ],
      hints: ['Return a new function that uses rest parameters for its arguments.', 'try { return fn(...args) } finally { record(...) } covers both paths.'],
      explanation:
        'The wrapper keeps the call shape unchanged through rest and spread, so it can be applied to any function without callers noticing. `finally` runs on both return and throw, so slow failures are measured too. Leaving them out would make latency dashboards look healthier than reality. Injecting `now` makes the measurement exact in tests.',
    }),
    codeEx({
      slug: 'memoize-service-call',
      skills: [SD, 'memoization'],
      title: 'Memoize a multi-argument service call',
      prompt:
        'The `memoize` from the closures lesson keyed on a single argument. Service calls often take several, for example `getRate(from, to)`. Export `memoizeCall(fn)`. It returns a function that caches results by `JSON.stringify(args)`, so `fn` runs only once per distinct argument list. Calls with different arguments must not collide. The returned function must also have a `size()` method that returns how many distinct keys are cached.',
      starter: 'export function memoizeCall(fn) {\n  // your code here\n}\n',
      solution: code`
        export function memoizeCall(fn) {
          const cache = {};
          let count = 0;
          function memoized(...args) {
            const key = JSON.stringify(args);
            if (!Object.hasOwn(cache, key)) {
              cache[key] = fn(...args);
              count += 1;
            }
            return cache[key];
          }
          memoized.size = () => count;
          return memoized;
        }
      `,
      tests: [
        { name: 'one underlying call per distinct args', code: "assert.equal(typeof mod.memoizeCall, 'function', 'export memoizeCall'); let calls = 0; const rate = mod.memoizeCall((a, b) => { calls += 1; return a + '>' + b; }); assert.equal(rate('USD', 'EUR'), 'USD>EUR'); assert.equal(rate('USD', 'EUR'), 'USD>EUR'); assert.equal(calls, 1);" },
        { name: 'different args do not collide', code: "let calls = 0; const f = mod.memoizeCall((a, b) => { calls += 1; return [a, b]; }); assert.deepStrictEqual(f('USD', 'EUR'), ['USD', 'EUR']); assert.deepStrictEqual(f('EUR', 'USD'), ['EUR', 'USD']); assert.deepStrictEqual(f({ id: 1 }), [{ id: 1 }, undefined]); assert.deepStrictEqual(f({ id: 2 }), [{ id: 2 }, undefined]); assert.equal(calls, 4); assert.equal(f.size(), 4);" },
        { name: 'falsy results are cached too', code: "let calls = 0; const f = mod.memoizeCall(() => { calls += 1; return 0; }); f('x'); f('x'); assert.equal(calls, 1);" },
      ],
      hints: ['Collect the arguments with ...args and turn them into a key with JSON.stringify.', 'Test for key presence with Object.hasOwn, not truthiness, so a cached 0 counts as a hit.', 'Functions are objects: you can attach memoized.size = () => ...'],
      explanation:
        '`JSON.stringify(args)` gives `[\"USD\",\"EUR\"]` and `[\"EUR\",\"USD\"]` different keys, and it distinguishes plain objects by content. `String(args)` would collapse every object to `[object Object]`. A presence check (`hasOwn`) caches falsy results, so a service returning 0 is not called again and again. The `size()` method is a first observability hook: a cache that grows without limit is a memory leak.',
    }),
    codeEx({
      slug: 'memoize-ttl',
      skills: [SD, 'caching'],
      title: 'Memoize with a TTL',
      prompt:
        'Service data changes, so cached values must expire. Export `memoizeTtl(fn, ttlMs, now)`. It returns a function of **one** argument `key` that caches `fn(key)` along with the time it was stored, read from the injected `now()`. If the cached entry is younger than `ttlMs` (`now() - storedAt < ttlMs`), return it. Otherwise call `fn` again and store the fresh value and time.',
      starter: 'export function memoizeTtl(fn, ttlMs, now) {\n  // your code here\n}\n',
      solution: code`
        export function memoizeTtl(fn, ttlMs, now) {
          const cache = {};
          return function (key) {
            const entry = cache[key];
            if (entry && now() - entry.storedAt < ttlMs) return entry.value;
            const value = fn(key);
            cache[key] = { value, storedAt: now() };
            return value;
          };
        }
      `,
      tests: [
        { name: 'hits within the TTL', code: "assert.equal(typeof mod.memoizeTtl, 'function', 'export memoizeTtl'); let t = 0; let calls = 0; const get = mod.memoizeTtl((k) => { calls += 1; return k + calls; }, 1000, () => t); assert.equal(get('a'), 'a1'); t = 999; assert.equal(get('a'), 'a1'); assert.equal(calls, 1);" },
        { name: 'expires at the TTL', code: "let t = 0; let calls = 0; const get = mod.memoizeTtl((k) => { calls += 1; return k + calls; }, 1000, () => t); get('a'); t = 1000; assert.equal(get('a'), 'a2'); t = 1500; assert.equal(get('a'), 'a2'); t = 2000; assert.equal(get('a'), 'a3');" },
        { name: 'keys expire independently', code: "let t = 0; let calls = 0; const get = mod.memoizeTtl((k) => { calls += 1; return k + calls; }, 100, () => t); get('a'); t = 50; get('b'); t = 120; assert.equal(get('a'), 'a3'); assert.equal(get('b'), 'b2');" },
      ],
      hints: ['Store objects like { value, storedAt } in the cache.', 'Compare now() - storedAt with ttlMs. Exactly ttlMs old counts as expired.'],
      explanation:
        'Keeping the store time next to each value turns a forever cache into one that bounds staleness. No reader sees data older than `ttlMs`. That is the deal a cache tier makes: a little staleness in exchange for far fewer calls to the slow service. Because the clock is injected, the test can jump to exactly 999 ms and 1000 ms to pin down the boundary.',
    }),
    codeEx({
      slug: 'retry-sync',
      skills: [SD, 'reliability'],
      title: 'Retry wrapper',
      prompt:
        'Export `withRetry(fn, attempts)`. It returns a new function that calls `fn` with the same arguments up to `attempts` times. It returns the first successful result and stops right away. If every attempt throws, it rethrows the **last** error.',
      starter: 'export function withRetry(fn, attempts) {\n  // your code here\n}\n',
      solution: code`
        export function withRetry(fn, attempts) {
          return function (...args) {
            let lastError;
            for (let i = 0; i < attempts; i++) {
              try {
                return fn(...args);
              } catch (err) {
                lastError = err;
              }
            }
            throw lastError;
          };
        }
      `,
      tests: [
        { name: 'succeeds after failures', code: "assert.equal(typeof mod.withRetry, 'function', 'export withRetry'); let calls = 0; const f = mod.withRetry((x) => { calls += 1; if (calls < 3) throw new Error('flake'); return x * 2; }, 5); assert.equal(f(21), 42); assert.equal(calls, 3);" },
        { name: 'gives up with the last error', code: "let calls = 0; const f = mod.withRetry(() => { calls += 1; throw new Error('fail ' + calls); }, 3); assert.throws(() => f(), /fail 3/); assert.equal(calls, 3);" },
        { name: 'one call when the first works', code: "let calls = 0; const f = mod.withRetry(() => { calls += 1; return 'ok'; }, 4); assert.equal(f(), 'ok'); assert.equal(calls, 1);" },
      ],
      hints: ['Return a wrapper function; put the loop inside it.', 'return inside try exits on success; remember the error in catch.'],
      explanation:
        'It is a higher-order wrapper: the policy (how many tries) is fixed when the wrapper is created, and each call gets its own fresh loop. Surfacing the last error gives operators the most recent diagnosis. The call-count tests capture the two duties of any retry policy: stop as soon as something works, and give up after a bounded number of tries.',
    }),
    fnEx({
      slug: 'backoff-schedule',
      skills: [SD, 'reliability'],
      title: 'Exponential backoff schedule',
      prompt:
        'Between retries, clients wait longer and longer so a struggling service can recover. Export `backoffSchedule(baseMs, retries, maxMs)`, which returns an array of `retries` delays. Delay `i` (starting at 0) is `baseMs * 2 ** i`, capped at `maxMs`.',
      fn: 'backoffSchedule',
      starter: 'export function backoffSchedule(baseMs, retries, maxMs) {\n  // your code here\n}\n',
      solution: code`
        export function backoffSchedule(baseMs, retries, maxMs) {
          const delays = [];
          for (let i = 0; i < retries; i++) {
            delays.push(Math.min(baseMs * 2 ** i, maxMs));
          }
          return delays;
        }
      `,
      cases: [
        { args: [100, 4, 10000], expect: [100, 200, 400, 800] },
        { args: [100, 6, 1000], expect: [100, 200, 400, 800, 1000, 1000] },
        { args: [50, 0, 1000], expect: [] },
        { args: [300, 3, 250], expect: [250, 250, 250] },
      ],
      hints: ['2 ** i doubles each time.', 'Math.min applies the cap.'],
      explanation:
        'Doubling backs off fast, so a few retries span from milliseconds to seconds. The cap stops a long outage from producing hour-long waits. As a pure function, the schedule is easy to test and to show in a design doc. The next exercise adds the randomness that keeps many clients from retrying in lockstep.',
    }),
    codeEx({
      slug: 'full-jitter',
      skills: [SD, 'reliability'],
      title: 'Backoff with full jitter',
      prompt:
        'Export `jitteredDelay(baseMs, attempt, maxMs, random)`. Compute the capped exponential delay `Math.min(maxMs, baseMs * 2 ** attempt)`, then return `Math.floor(random() * cap)`, which is a whole number from 0 up to (but not including) the cap. `random` is an injected function returning a number in `[0, 1)`. Never call `Math.random` directly.',
      starter: 'export function jitteredDelay(baseMs, attempt, maxMs, random) {\n  // your code here\n}\n',
      solution: code`
        export function jitteredDelay(baseMs, attempt, maxMs, random) {
          const cap = Math.min(maxMs, baseMs * 2 ** attempt);
          return Math.floor(random() * cap);
        }
      `,
      tests: [
        { name: 'scales random by the exponential cap', code: "assert.equal(typeof mod.jitteredDelay, 'function', 'export jitteredDelay'); assert.equal(mod.jitteredDelay(100, 0, 10000, () => 0.5), 50); assert.equal(mod.jitteredDelay(100, 3, 10000, () => 0.5), 400);" },
        { name: 'respects the max', code: 'assert.equal(mod.jitteredDelay(100, 10, 2000, () => 0.999), 1998);' },
        { name: 'zero random means no wait', code: 'assert.equal(mod.jitteredDelay(100, 4, 5000, () => 0), 0);' },
        { name: 'different clients spread out', code: 'const delays = [0.1, 0.4, 0.9].map((r) => mod.jitteredDelay(200, 2, 5000, () => r)); assert.deepStrictEqual(delays, [80, 320, 720]);' },
      ],
      hints: ['Compute the cap first, exactly as in the backoff schedule.', 'Multiply by random(), then Math.floor.'],
      explanation:
        'Full jitter picks a uniformly random wait below the exponential cap, so thousands of clients that failed together come back spread across the window instead of as one spike. Taking `random` as a parameter is dependency injection, as in the pure-functions lesson. Production passes `Math.random`, and tests pass fixed values, which makes the results exact.',
    }),
    codeEx({
      slug: 'retry-if',
      skills: [SD, 'reliability'],
      title: 'Retry only retryable errors',
      prompt:
        'Some failures are worth retrying (a timeout) and some are not (a bad request). Export `withRetryIf(fn, attempts, isRetryable)`. It returns a function that calls `fn` with the same arguments up to `attempts` times. On a throw, if `isRetryable(err)` is false, rethrow **immediately** without more attempts. Otherwise keep trying, and after the last attempt rethrow the last error.',
      starter: 'export function withRetryIf(fn, attempts, isRetryable) {\n  // your code here\n}\n',
      solution: code`
        export function withRetryIf(fn, attempts, isRetryable) {
          return function (...args) {
            let lastError;
            for (let i = 0; i < attempts; i++) {
              try {
                return fn(...args);
              } catch (err) {
                if (!isRetryable(err)) throw err;
                lastError = err;
              }
            }
            throw lastError;
          };
        }
      `,
      tests: [
        { name: 'retries retryable errors', code: "assert.equal(typeof mod.withRetryIf, 'function', 'export withRetryIf'); let calls = 0; const f = mod.withRetryIf(() => { calls += 1; if (calls < 2) throw new Error('timeout'); return 'ok'; }, 3, (e) => e.message === 'timeout'); assert.equal(f(), 'ok'); assert.equal(calls, 2);" },
        { name: 'stops at once on a permanent error', code: "let calls = 0; const f = mod.withRetryIf(() => { calls += 1; throw new Error('bad request'); }, 5, (e) => e.message === 'timeout'); assert.throws(() => f(), /bad request/); assert.equal(calls, 1);" },
        { name: 'exhausts attempts on persistent retryable errors', code: "let calls = 0; const f = mod.withRetryIf(() => { calls += 1; throw new Error('timeout'); }, 3, () => true); assert.throws(() => f(), /timeout/); assert.equal(calls, 3);" },
        { name: 'forwards arguments', code: "const f = mod.withRetryIf((a, b) => a + b, 2, () => true); assert.equal(f(2, 3), 5);" },
      ],
      hints: ['Start from the withRetry loop.', 'Inside catch, ask isRetryable(err) before deciding to loop again.'],
      explanation:
        'The classifier is a callback, so the wrapper stays generic while the policy lives with the caller. Rethrowing permanent errors at once saves pointless load and gives the caller a fast, honest answer: retrying a 400 Bad Request just triples the traffic. This split between retryable and permanent errors is the first question in any retry design.',
    }),
    codeEx({
      slug: 'fixed-window-limiter',
      skills: [SD, 'rate-limiting'],
      title: 'Fixed-window rate limiter',
      prompt:
        "`makeLimiter` in the closures lesson allowed N calls in total. A real API resets the allowance every time window. Export `createRateLimiter(limit, windowMs, now)`, which returns `{ tryAcquire }`. `tryAcquire()` returns `true` and counts the call if fewer than `limit` calls have been allowed in the current window, and returns `false` otherwise. The window is `Math.floor(now() / windowMs)`, and the count resets when the window number changes.",
      starter: 'export function createRateLimiter(limit, windowMs, now) {\n  // your code here\n}\n',
      solution: code`
        export function createRateLimiter(limit, windowMs, now) {
          let window = null;
          let used = 0;
          return {
            tryAcquire() {
              const current = Math.floor(now() / windowMs);
              if (current !== window) {
                window = current;
                used = 0;
              }
              if (used >= limit) return false;
              used += 1;
              return true;
            },
          };
        }
      `,
      tests: [
        { name: 'allows up to the limit per window', code: "assert.equal(typeof mod.createRateLimiter, 'function', 'export createRateLimiter'); let t = 0; const rl = mod.createRateLimiter(2, 1000, () => t); assert.equal(rl.tryAcquire(), true); assert.equal(rl.tryAcquire(), true); assert.equal(rl.tryAcquire(), false);" },
        { name: 'resets in the next window', code: "let t = 500; const rl = mod.createRateLimiter(1, 1000, () => t); assert.equal(rl.tryAcquire(), true); t = 999; assert.equal(rl.tryAcquire(), false); t = 1000; assert.equal(rl.tryAcquire(), true); assert.equal(rl.tryAcquire(), false);" },
        { name: 'limiters are independent', code: "const a = mod.createRateLimiter(1, 1000, () => 0); const b = mod.createRateLimiter(1, 1000, () => 0); assert.equal(a.tryAcquire(), true); assert.equal(b.tryAcquire(), true);" },
        { name: 'rejections do not use up the allowance', code: "let t = 0; const rl = mod.createRateLimiter(1, 100, () => t); rl.tryAcquire(); rl.tryAcquire(); rl.tryAcquire(); t = 100; assert.equal(rl.tryAcquire(), true);" },
      ],
      hints: ['Keep the current window number and a used count in closure variables.', 'When the window number changes, reset the count before checking it.'],
      explanation:
        'Two closure variables, the window id and a count, are enough for a rate limiter. Integer-dividing the injected clock maps every instant to a window, so the reset happens without any timer. Fixed windows have a known weakness: a burst at 0:59 plus another at 1:00 lets through twice the limit within a second. That is why sliding windows and token buckets exist. The closure shape stays the same.',
    }),
    codeEx({
      slug: 'onion-chain',
      skills: [SD, 'higher-order-functions'],
      title: 'Express-style middleware chain',
      prompt:
        'Export `chain(middlewares, handler)`. It returns a function `(req) => response`. Each middleware has the signature `(req, next)` and either returns its own response or returns `next()` to run the rest of the chain. After the last middleware, `next()` calls `handler(req)`. A middleware may also do work after `next()` returns, for example to change the response.',
      starter: 'export function chain(middlewares, handler) {\n  // your code here\n}\n',
      solution: code`
        export function chain(middlewares, handler) {
          return function (req) {
            function dispatch(i) {
              if (i === middlewares.length) return handler(req);
              return middlewares[i](req, () => dispatch(i + 1));
            }
            return dispatch(0);
          };
        }
      `,
      tests: [
        { name: 'no middleware calls the handler', code: "assert.equal(typeof mod.chain, 'function', 'export chain'); const app = mod.chain([], (req) => 'hello ' + req.name); assert.equal(app({ name: 'ada' }), 'hello ada');" },
        { name: 'runs in order and unwinds', code: "const trace = []; const a = (req, next) => { trace.push('a in'); const r = next(); trace.push('a out'); return r; }; const b = (req, next) => { trace.push('b'); return next(); }; const app = mod.chain([a, b], () => { trace.push('h'); return 'ok'; }); assert.equal(app({}), 'ok'); assert.deepStrictEqual(trace, ['a in', 'b', 'h', 'a out']);" },
        { name: 'short-circuit skips the handler', code: "let handled = false; const guard = (req, next) => (req.user ? next() : { status: 401 }); const app = mod.chain([guard], () => { handled = true; return { status: 200 }; }); assert.deepStrictEqual(app({}), { status: 401 }); assert.equal(handled, false); assert.deepStrictEqual(app({ user: 'x' }), { status: 200 });" },
        { name: 'middleware can change the response', code: "const addHeader = (req, next) => ({ ...next(), cache: 'no-store' }); const app = mod.chain([addHeader], () => ({ status: 200 })); assert.deepStrictEqual(app({}), { status: 200, cache: 'no-store' });" },
      ],
      hints: ['Write an inner recursive dispatch(i).', 'next for middleware i is a closure: () => dispatch(i + 1).', 'The base case is i === middlewares.length, which calls the handler.'],
      explanation:
        'Recursion and closures together build the onion. `dispatch(i)` hands middleware `i` a `next` closure that starts layer `i + 1`, and the base case calls the handler. Because each layer gets control back after `next()` returns, it can time, log or decorate the response. This is the architecture of Express, Koa and most HTTP frameworks, made from the ideas in this course.',
    }),
    codeEx({
      slug: 'circuit-breaker-challenge',
      skills: [SD, 'reliability'],
      title: 'Challenge: circuit breaker',
      difficulty: 3,
      prompt: code`
        When a dependency is down, retrying every request just piles on load. A **circuit breaker** wraps a function and stops calling it for a while after repeated failures.

        Export \`createBreaker(fn, { threshold, cooldownMs, now })\`, which returns \`{ call, state }\`:

        - **closed** (the start): \`call(...args)\` runs \`fn(...args)\`. A success resets the consecutive-failure count and returns the result. A throw adds 1 to the count and rethrows. When the count reaches \`threshold\`, the breaker becomes **open** and remembers \`openedAt = now()\`.
        - **open**: while \`now() - openedAt < cooldownMs\`, \`call\` throws \`new Error('circuit open')\` **without calling fn**.
        - After the cooldown, the next \`call\` is a single trial (**half-open**). If \`fn\` succeeds, the breaker closes, the count resets and the result is returned. If it throws, the breaker opens again with a new \`openedAt = now()\` and the error is rethrown.
        - \`state()\` returns \`'closed'\`, \`'open'\` or \`'half-open'\`. Report \`'half-open'\` when the breaker is open and the cooldown has elapsed, meaning the next call would be a trial.

        \`now\` is an injected clock. Do not use real time.
      `,
      starter: 'export function createBreaker(fn, { threshold, cooldownMs, now }) {\n  // your code here\n}\n',
      solution: code`
        export function createBreaker(fn, { threshold, cooldownMs, now }) {
          let open = false;
          let failures = 0;
          let openedAt = 0;

          function state() {
            if (!open) return 'closed';
            return now() - openedAt >= cooldownMs ? 'half-open' : 'open';
          }

          function call(...args) {
            const current = state();
            if (current === 'open') throw new Error('circuit open');
            try {
              const result = fn(...args);
              open = false;
              failures = 0;
              return result;
            } catch (err) {
              if (current === 'half-open') {
                openedAt = now();
              } else {
                failures += 1;
                if (failures >= threshold) {
                  open = true;
                  openedAt = now();
                }
              }
              throw err;
            }
          }

          return { call, state };
        }
      `,
      tests: [
        { name: 'closed passes results through', code: "assert.equal(typeof mod.createBreaker, 'function', 'export createBreaker'); const b = mod.createBreaker((x) => x + 1, { threshold: 2, cooldownMs: 100, now: () => 0 }); assert.equal(b.call(1), 2); assert.equal(b.state(), 'closed');" },
        { name: 'opens after threshold consecutive failures', code: "let t = 0; let calls = 0; const b = mod.createBreaker(() => { calls += 1; throw new Error('down'); }, { threshold: 3, cooldownMs: 100, now: () => t }); for (let i = 0; i < 3; i++) assert.throws(() => b.call(), /down/); assert.equal(b.state(), 'open'); assert.throws(() => b.call(), /circuit open/); assert.equal(calls, 3, 'fn must not run while open');" },
        { name: 'a success resets the failure count', code: "let fail = true; const b = mod.createBreaker(() => { if (fail) throw new Error('x'); return 'ok'; }, { threshold: 2, cooldownMs: 100, now: () => 0 }); assert.throws(() => b.call()); fail = false; b.call(); fail = true; assert.throws(() => b.call()); assert.equal(b.state(), 'closed');" },
        { name: 'half-open trial success closes', code: "let t = 0; let fail = true; const b = mod.createBreaker(() => { if (fail) throw new Error('down'); return 'back'; }, { threshold: 1, cooldownMs: 100, now: () => t }); assert.throws(() => b.call(), /down/); t = 99; assert.equal(b.state(), 'open'); t = 100; assert.equal(b.state(), 'half-open'); fail = false; assert.equal(b.call(), 'back'); assert.equal(b.state(), 'closed');" },
        { name: 'half-open trial failure reopens with a new cooldown', code: "let t = 0; let calls = 0; const b = mod.createBreaker(() => { calls += 1; throw new Error('still down'); }, { threshold: 1, cooldownMs: 100, now: () => t }); assert.throws(() => b.call()); t = 150; assert.throws(() => b.call(), /still down/); assert.equal(calls, 2); assert.equal(b.state(), 'open'); t = 200; assert.throws(() => b.call(), /circuit open/); assert.equal(calls, 2); t = 250; assert.equal(b.state(), 'half-open');" },
        { name: 'forwards arguments', code: "const b = mod.createBreaker((a, c) => a * c, { threshold: 1, cooldownMs: 10, now: () => 0 }); assert.equal(b.call(6, 7), 42);" },
      ],
      hints: [
        'Keep three closure variables: whether the breaker is open, the consecutive-failure count and openedAt.',
        'Write state() first. "half-open" is just "open, and the cooldown has passed".',
        'In call, check state() once at the top: refuse while open, otherwise run fn and update the variables in try and catch, handling a half-open trial failure separately.',
      ],
      explanation:
        'The breaker is a small state machine kept in a closure. Its three states are derived from two facts, open or not and how long ago it opened, so the injected clock moves it from open to half-open without any timer. Refusing calls while open sheds load from a struggling dependency and fails fast for callers, and the single trial probes for recovery. It combines this course\'s wrapper pattern, private closure state and injected effects, and it is a standard reliability component in microservice systems.',
    }),
    codeEx({
      slug: 'cooldown-guard',
      reviewOf: 'functions-deep/applied-patterns/systems-view/circuit-breaker-challenge',
      skills: [SD, 'closures'],
      title: 'Cooldown guard after an error',
      prompt:
        "A webhook sender must not hammer a partner's server after an error. Export `withCooldown(fn, cooldownMs, now)`. It returns a function that forwards its arguments to `fn` and returns the result. If `fn` throws, remember `now()` and rethrow. For the next `cooldownMs` milliseconds (while `now() - failedAt < cooldownMs`), calls throw `new Error('cooling down')` **without calling fn**. After that, calls go through again. Successes do not change anything.",
      starter: 'export function withCooldown(fn, cooldownMs, now) {\n  // your code here\n}\n',
      solution: code`
        export function withCooldown(fn, cooldownMs, now) {
          let failedAt = null;
          return function (...args) {
            if (failedAt !== null && now() - failedAt < cooldownMs) throw new Error('cooling down');
            try {
              return fn(...args);
            } catch (err) {
              failedAt = now();
              throw err;
            }
          };
        }
      `,
      tests: [
        { name: 'passes calls through normally', code: "assert.equal(typeof mod.withCooldown, 'function', 'export withCooldown'); const send = mod.withCooldown((x) => 'sent ' + x, 1000, () => 0); assert.equal(send('a'), 'sent a'); assert.equal(send('b'), 'sent b');" },
        { name: 'blocks during the cooldown without calling fn', code: "let t = 0; let calls = 0; let fail = true; const send = mod.withCooldown(() => { calls += 1; if (fail) throw new Error('503'); return 'ok'; }, 1000, () => t); assert.throws(() => send(), /503/); t = 999; fail = false; assert.throws(() => send(), /cooling down/); assert.equal(calls, 1);" },
        { name: 'allows calls again after the cooldown', code: "let t = 0; let fail = true; const send = mod.withCooldown(() => { if (fail) throw new Error('503'); return 'ok'; }, 1000, () => t); assert.throws(() => send()); fail = false; t = 1000; assert.equal(send(), 'ok');" },
        { name: 'a new failure starts a new cooldown', code: "let t = 0; const send = mod.withCooldown(() => { throw new Error('503'); }, 100, () => t); assert.throws(() => send(), /503/); t = 100; assert.throws(() => send(), /503/); t = 150; assert.throws(() => send(), /cooling down/); t = 200; assert.throws(() => send(), /503/);" },
      ],
      hints: ['One closure variable, failedAt, starting as null.', 'Check the cooldown before calling fn; set failedAt in catch.'],
      explanation:
        'This is a simpler relative of the circuit breaker, for a different problem. One failure triggers a fixed quiet period, so there is no counting and no trial state. It uses the same toolkit: a wrapper that preserves the call shape, private state in a closure and an injected clock. The breaker adds a failure threshold and a probing trial on top of this idea.',
    }),
    writtenEx({
      slug: 'review-memoize-everything',
      title: 'Design review: memoizing service calls',
      format: 'pr-review',
      difficulty: 2,
      skills: [SD, 'caching'],
      prompt: code`
        A teammate wants to cut database load on the account service, which runs as 12 identical instances behind a load balancer. Their pull request adds:

        \`\`\`js
        const cache = {};
        function memo(fn) {
          return (...args) => {
            const key = String(args);
            if (!cache[key]) cache[key] = fn(...args);
            return cache[key];
          };
        }
        export const getBalance = memo(db.getBalance);      // (userId)
        export const getProfile = memo(db.getProfile);      // (userId)
        export const searchUsers = memo(db.searchUsers);    // ({ name, page })
        \`\`\`

        Balances change on every payment, profiles change rarely and searches have endless combinations. Review the change: what goes wrong in production, and what would you approve instead?
      `,
      starter: 'Correctness problems:\n\nScale problems (12 instances, memory):\n\nWhat I would approve instead:\n',
      solution: code`
        Correctness: getBalance is not pure, so caching it forever shows stale balances right after a payment. That is a real bug for a money screen. The single module-level cache is shared by all three functions, and the key is String(args), so getBalance(7) and getProfile(7) collide on the key "7" and one can return the other's data. String({ name: 'a', page: 1 }) is "[object Object]", so every search returns the first search's results. if (!cache[key]) treats falsy results (0 balance, empty string) as misses and keeps hitting the DB.

        Scale: each of the 12 instances has its own cache. After a balance update, some instances serve the new value and some the old one, depending on which instance the load balancer picks, so users see values flip between refreshes. Nothing evicts entries: searches with endless combinations grow the cache until the process runs out of memory. Errors thrown by fn are not cached, but every concurrent miss calls the DB again.

        Approve instead: do not cache balances, or cache them for a very short TTL with invalidation on payment. Cache profiles per function with a TTL (minutes) and invalidate on profile update. Do not cache searches, or use a bounded LRU with a short TTL. Use a separate cache per wrapped function, key with JSON.stringify(args), check presence with hasOwn, and add a size limit. If cross-instance consistency matters, use a shared cache tier (for example Redis) with explicit invalidation instead of 12 private copies.
      `,
      rubric: [
        { id: 'impure-staleness', label: 'Explains that getBalance is not pure, so a forever cache serves stale balances, and proposes no caching or a short TTL with invalidation.' },
        { id: 'key-collisions', label: 'Finds the key problems: the shared cache lets getBalance(7)/getProfile(7) collide, and String(object) makes every search the same key.' },
        { id: 'falsy-miss', label: 'Notes that the truthiness check treats falsy results (such as a 0 balance) as misses.' },
        { id: 'per-instance-inconsistency', label: 'Explains that 12 instances each hold different cached values, so users can see values change depending on which instance serves them.' },
        { id: 'unbounded-memory', label: 'Identifies unbounded growth (especially searches) and proposes a size bound / LRU / TTL.' },
        { id: 'better-plan', label: 'Proposes a concrete per-call policy (which to cache, the TTL, invalidation, a shared tier if needed) instead of one blanket memo.' },
      ],
      hints: ['Check each function: is it pure?', 'Evaluate String(args) for a number argument and for an object argument.', 'Picture a user refreshing and hitting a different instance each time.'],
      explanation:
        'Memoization is safe only for pure functions with good keys, the rule from the closures lesson. In a service, the questions become: how stale may this be, who invalidates it, how big can it get, and do many instances need to agree? A good review answers those per call instead of applying one blanket wrapper.',
    }),
  ]
);
