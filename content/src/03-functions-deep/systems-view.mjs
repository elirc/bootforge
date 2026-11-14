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
        'Because `pipe` runs right to left, so it actually runs last',
        'So rejected requests are logged too',
        'Logging has to happen before the request clock starts',
        'Order does not matter in a pipeline of independent steps',
      ],
      answer: 1,
      explanation:
        '`pipe` runs left to right, as you saw in the composition lesson, and a step that stops the chain means later steps never run. Logging first records every request, including the rejected ones, and those are exactly the requests you need to see during an incident. Order is policy: authenticate before rateLimit, for instance, lets you rate-limit per user instead of per IP.',
      hints: ['If authenticate rejects a request, which steps after it run?'],
    }),
    quiz({
      slug: 'quiz-retry-idempotent',
      skills: [SD, 'reliability'],
      prompt: 'A `chargeCard(order)` call times out. The payment provider may or may not have charged the card. What makes retrying safe?',
      options: [
        'Retrying immediately, before the provider notices the first call',
        'An idempotency key, so the provider charges at most once',
        'Wrapping the call in `try/catch` so the error is handled',
        'Nothing: retrying a payment is never safe',
      ],
      answer: 1,
      explanation:
        'A timeout means "unknown", not "failed". The work may already have happened. Retrying blindly can charge twice. An idempotency key lets the receiver recognize a repeat and return the original result. Retry wrappers should only wrap operations that are naturally idempotent or have been made idempotent.',
      hints: ['What does a timeout tell you about whether the work happened?'],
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
