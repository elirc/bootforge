import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';

// ---------- Lesson: systems-view ----------
// Final lesson of the course: how error classification, result objects, closures,
// and module boundaries show up when one service calls another. Every "service",
// "replica", and "dependency" here is SIMULATED with plain functions and objects.

const SD = 'system-design';

export default lesson(
  'systems-view',
  'Systems view: error handling at scale',
  `
## When the thing that fails is another computer

So far your errors came from your own code: a bad argument, a missing field, a regex that did not match. In a real system most failures come from **other services**: a payment provider that times out, a database replica that is restarting, a rate limiter that says "slow down". The tools are the ones you already built in this course. What changes is the policy around them.

Three ideas carry over directly:

1. **Classify before you react.** In *Custom Error Classes* you wrote \`isRetryable(err)\`, which said yes to \`TIMEOUT\` and \`RATE_LIMIT\`. At scale that one function decides whether a failure is *transient* (retry it later), *permanent* (stop and report), or *the caller's fault* (reject the input, never retry). Retrying a validation error wastes capacity. Not retrying a timeout loses a sale.
2. **Translate at the boundary.** In *Custom Error Classes* you also wrote \`toErrorResponse\`, mapping codes to HTTP statuses. A module boundary in this course and a service boundary in production are the same idea. Inside, errors carry stack traces and internal details. At the edge, they become a small public shape, and unknown errors become a generic 500 that leaks nothing.
3. **Keep state in a closure.** In *Closures & Private State* you built \`makeLimiter\` and \`makeOnce\`. A **circuit breaker** is the same pattern: a closure remembers recent failures and, after too many, stops calling a sick dependency for a while so it can recover.

### Error budgets: how much failure is allowed

A service level objective (SLO) such as "99.9% of requests succeed" turns into a number of failures you can afford. With 1,000,000 requests a month, 0.1% is **1,000 failed requests**. That number is the *error budget*. While budget remains, the team ships features. When it runs out, the team freezes risky deploys and fixes reliability. To avoid floating-point surprises, this lesson writes SLOs in **basis points** (1 bp = 0.01%), so 99.9% is \`9990\`.

### Worked example: retry only what is worth retrying

~~~js
const RETRY_STATUS = [429, 502, 503, 504];

async function callWithRetry(fn, { maxAttempts, sleep }) {
  for (let attempt = 1; ; attempt++) {          // 1. count attempts from 1
    try {
      return await fn();                        // 2. success ends the loop
    } catch (err) {
      const transient = RETRY_STATUS.includes(err.status);
      if (!transient || attempt === maxAttempts) throw err; // 3. give up
      await sleep(100 * 2 ** (attempt - 1));    // 4. back off: 100, 200, 400...
    }
  }
}
~~~

Line by line: step 2 returns on the first success. Step 3 has two exits: a permanent error is rethrown at once, and a transient one is rethrown only after the last attempt, so the caller always sees the real error and never a made-up one. Step 4 waits longer after each failure (*exponential backoff*), so a struggling dependency gets breathing room instead of a flood. \`sleep\` is **injected**. Tests pass a fake that records delays, which is the same trick as injecting a clock in *Dates Without Tears*. This is your \`retry\` challenge from *throw, try/catch, finally*, with a policy added.

All the "services" in this lesson are simulations: plain functions that succeed or throw on cue. The logic is exactly what production clients run. The network is not real.

### Common mistakes

- **Retrying everything.** Retrying a 400 or a \`VALIDATION\` error can never succeed, and it multiplies load during an outage. That is how a *retry storm* happens.
- **Retrying without a cap or backoff.** Five instant retries from 1,000 clients is 5,000 extra requests aimed at a service that is already failing.
- **Leaking internals.** Returning \`err.message\` from an unknown error can expose SQL, file paths, or secrets. Unknown errors become \`{ code: 'INTERNAL' }\`.
- **Swallowing errors to "stay up".** A fallback must be a deliberate, labelled degradation, such as serving a cached price. An empty \`catch {}\` is not a fallback.
`,
  [
    quiz({
      slug: 'quiz-transient-vs-permanent',
      title: 'Which failure is worth retrying?',
      prompt:
        'A checkout service calls a payment API. Which response should the client retry with backoff?',
      options: [
        '400 Bad Request: "card number is malformed"',
        '503 Service Unavailable from the payment API',
        '401 Unauthorized: "API key revoked"',
        '422 Unprocessable: "amount must be positive"',
      ],
      answer: 1,
      skills: [SD, 'reliability'],
      hints: ['Ask: would sending the exact same request again, a moment later, plausibly succeed?'],
      explanation:
        'A 503 means "temporarily unable", which is transient: the same request may succeed after a pause. The other three are permanent. A malformed card, a revoked key, or a negative amount will fail identically on every retry, so retrying only adds load. This is `isRetryable` from Custom Error Classes, applied to statuses that come from another service.',
    }),
    quiz({
      slug: 'quiz-retry-storm',
      title: 'Retry storms',
      difficulty: 2,
      prompt:
        'A database slows down. 1,000 clients each retry a failed request 4 times immediately, with no delay. In the worst case, how many requests hit the database for those 1,000 original calls?',
      options: ['1,000', '4,000', '5,000', '1,004'],
      answer: 2,
      skills: [SD, 'reliability'],
      hints: ['Each client sends the original request plus its retries.'],
      explanation:
        'Each client sends 1 original + 4 retries = 5 requests, so 1,000 clients send 5,000: five times the load on a database that was already struggling. That is why retries need a cap, exponential backoff, and only transient errors, and why circuit breakers exist to stop calling a dependency that keeps failing.',
    }),
    outputEx({
      slug: 'output-classify-run',
      title: 'Plan the retries',
      code: code`
        const RETRY = ['TIMEOUT', 'RATE_LIMIT'];
        const errors = [{ code: 'TIMEOUT' }, { code: 'VALIDATION' }, { code: 'RATE_LIMIT' }, {}];
        const plan = errors.map((e) => (RETRY.includes(e.code) ? 'retry' : 'give up'));
        console.log(plan.join(', '));
        console.log(plan.filter((p) => p === 'retry').length);
      `,
      skills: [SD, 'reliability'],
      hints: ['`{}` has no `code`, and `RETRY.includes(undefined)` is false.'],
      explanation:
        'Only the two transient codes map to retry. The validation error and the error with no code fall to "give up", which is the conservative default. Retrying an unknown failure can amplify an outage, while giving up can be undone by a person.',
    }),
    fnEx({
      slug: 'classify-failure',
      title: 'Classify a dependency failure',
      skills: [SD, 'reliability'],
      prompt: code`
        In *Custom Error Classes* you wrote \`isRetryable(err)\`. A real client needs three outcomes, not two. Export \`classifyFailure(err)\`, where \`err\` is an error-like object that may have a numeric \`status\` and/or a string \`code\`:

        - \`'reject-input'\`: \`status\` is 400 or 422, or \`code\` is \`'VALIDATION'\`. The caller sent bad data, so never retry. This rule wins over the others.
        - \`'retry'\`: \`status\` is 429, 502, 503, or 504, or \`code\` is \`'TIMEOUT'\`, \`'ECONNRESET'\`, or \`'RATE_LIMIT'\`.
        - \`'fail'\`: anything else, including \`null\`/\`undefined\` or an object with neither field.
      `,
      fn: 'classifyFailure',
      cases: [
        { args: [{ status: 503 }], expect: 'retry' },
        { args: [{ code: 'TIMEOUT' }], expect: 'retry' },
        { args: [{ status: 429, code: 'RATE_LIMIT' }], expect: 'retry' },
        { args: [{ status: 422 }], expect: 'reject-input' },
        { args: [{ code: 'VALIDATION' }], expect: 'reject-input' },
        { args: [{ status: 400, code: 'TIMEOUT' }], expect: 'reject-input' },
        { args: [{ status: 500 }], expect: 'fail' },
        { args: [{}], expect: 'fail' },
        { args: [null], expect: 'fail' },
      ],
      starter: 'export function classifyFailure(err) {\n  // your code here\n}\n',
      solution: code`
        const RETRY_STATUS = [429, 502, 503, 504];
        const RETRY_CODES = ['TIMEOUT', 'ECONNRESET', 'RATE_LIMIT'];

        export function classifyFailure(err) {
          if (err == null || typeof err !== 'object') return 'fail';
          if (err.status === 400 || err.status === 422 || err.code === 'VALIDATION') return 'reject-input';
          if (RETRY_STATUS.includes(err.status) || RETRY_CODES.includes(err.code)) return 'retry';
          return 'fail';
        }
      `,
      hints: [
        'Guard `null` first: reading `.status` from null throws.',
        'Check the reject-input rule before the retry rule, because it wins when both match.',
      ],
      explanation:
        'Order encodes policy. Caller mistakes are checked first so a confusing response such as `400 + TIMEOUT` is never retried. Transient signals come next, and everything unknown falls to `fail`, the safe default. Keeping the lists as named constants means adding a new transient status is a one-line change, as in `isRetryable`.',
    }),
    fnEx({
      slug: 'backoff-delays',
      title: 'Capped exponential backoff',
      skills: [SD, 'reliability'],
      prompt: code`
        Export \`backoffDelays(retries, baseMs, capMs)\` returning the wait before each retry: retry \`i\` (from 0) waits \`baseMs * 2 ** i\`, but never more than \`capMs\`. Zero retries gives \`[]\`.
      `,
      fn: 'backoffDelays',
      cases: [
        { args: [4, 100, 1000], expect: [100, 200, 400, 800] },
        { args: [5, 100, 500], expect: [100, 200, 400, 500, 500] },
        { args: [3, 50, 50], expect: [50, 50, 50] },
        { args: [0, 100, 1000], expect: [] },
      ],
      starter: 'export function backoffDelays(retries, baseMs, capMs) {\n  // your code here\n}\n',
      solution: code`
        export function backoffDelays(retries, baseMs, capMs) {
          return Array.from({ length: retries }, (_, i) => Math.min(capMs, baseMs * 2 ** i));
        }
      `,
      hints: ['`Array.from({ length: n }, (_, i) => ...)` builds an array from an index.', 'Wrap the growth in `Math.min(capMs, ...)`.'],
      explanation:
        'Doubling the wait gives a sick dependency more room after each failure, and the cap stops the wait from growing to minutes. Production clients usually add random *jitter* on top so thousands of clients do not retry at the same instant. That randomness would be injected, never `Math.random` called inside the function under test.',
    }),
    codeEx({
      slug: 'retry-with-policy',
      title: 'Retry with a policy',
      skills: [SD, 'reliability'],
      prompt: code`
        Upgrade the \`retry\` challenge from *throw, try/catch, finally*. Export \`async retryWithPolicy(fn, { maxAttempts, baseMs, isRetryable, sleep })\`:

        - Call \`await fn(attempt)\` with \`attempt\` starting at 1. Return the first successful result.
        - If it throws and \`isRetryable(err)\` is false, rethrow **immediately** (no sleep).
        - If it throws on the last attempt (\`attempt === maxAttempts\`), rethrow that error.
        - Otherwise \`await sleep(baseMs * 2 ** (attempt - 1))\` and try again.

        \`sleep\` is injected, so tests record delays instead of really waiting.
      `,
      starter: 'export async function retryWithPolicy(fn, { maxAttempts, baseMs, isRetryable, sleep }) {\n  // your code here\n}\n',
      solution: code`
        export async function retryWithPolicy(fn, { maxAttempts, baseMs, isRetryable, sleep }) {
          for (let attempt = 1; ; attempt++) {
            try {
              return await fn(attempt);
            } catch (err) {
              if (!isRetryable(err) || attempt >= maxAttempts) throw err;
              await sleep(baseMs * 2 ** (attempt - 1));
            }
          }
        }
      `,
      tests: [
        { name: 'exports retryWithPolicy', code: "assert.equal(typeof mod.retryWithPolicy, 'function', 'export retryWithPolicy');" },
        {
          name: 'succeeds after two transient failures, sleeping 100 then 200',
          code: `
            const delays = [];
            const fn = async (n) => { if (n < 3) { const e = new Error('busy'); e.code = 'TIMEOUT'; throw e; } return 'ok@' + n; };
            const out = await mod.retryWithPolicy(fn, { maxAttempts: 5, baseMs: 100, isRetryable: (e) => e.code === 'TIMEOUT', sleep: async (ms) => { delays.push(ms); } });
            assert.equal(out, 'ok@3');
            assert.deepEqual(delays, [100, 200]);
          `,
        },
        {
          name: 'permanent error is rethrown at once without sleeping',
          code: `
            const delays = []; let calls = 0;
            const bad = new Error('bad input'); bad.code = 'VALIDATION';
            const fn = async () => { calls++; throw bad; };
            await assert.rejects(mod.retryWithPolicy(fn, { maxAttempts: 4, baseMs: 10, isRetryable: (e) => e.code === 'TIMEOUT', sleep: async (ms) => { delays.push(ms); } }), (e) => e === bad);
            assert.equal(calls, 1); assert.deepEqual(delays, []);
          `,
        },
        {
          name: 'gives up after maxAttempts and rethrows the last error',
          code: `
            const delays = []; let calls = 0;
            const fn = async (n) => { calls++; const e = new Error('try ' + n); e.code = 'TIMEOUT'; throw e; };
            await assert.rejects(mod.retryWithPolicy(fn, { maxAttempts: 3, baseMs: 50, isRetryable: () => true, sleep: async (ms) => { delays.push(ms); } }), { message: 'try 3' });
            assert.equal(calls, 3); assert.deepEqual(delays, [50, 100]);
          `,
        },
        {
          name: 'waits for each sleep before the next attempt',
          code: `
            const log = [];
            const sleep = (ms) => new Promise((resolve) => setTimeout(() => { log.push('slept ' + ms); resolve(); }, 5));
            const fn = async (n) => { log.push('call ' + n); if (n < 3) { const e = new Error('busy'); e.code = 'TIMEOUT'; throw e; } return 'ok'; };
            assert.equal(await mod.retryWithPolicy(fn, { maxAttempts: 3, baseMs: 10, isRetryable: () => true, sleep }), 'ok');
            assert.deepEqual(log, ['call 1', 'slept 10', 'call 2', 'slept 20', 'call 3']);
          `,
        },
        {
          name: 'first-try success never sleeps',
          code: `
            const delays = [];
            const out = await mod.retryWithPolicy(async () => 42, { maxAttempts: 3, baseMs: 50, isRetryable: () => true, sleep: async (ms) => { delays.push(ms); } });
            assert.equal(out, 42); assert.deepEqual(delays, []);
          `,
        },
      ],
      hints: [
        'A `for` loop with `try { return await fn(attempt) } catch (err) { ... }` is enough.',
        'Two exits in the catch: not retryable, or out of attempts. Both `throw err`.',
        '`return await` matters: without `await`, a rejection escapes the `try`.',
      ],
      explanation:
        'Passing the policy in as data (`maxAttempts`, `baseMs`) and functions (`isRetryable`, `sleep`) keeps the retry loop reusable across every dependency and testable without real time. Rethrowing the original error, not a new one, preserves its code and status for the caller\'s classification. The `return await` inside `try` is essential: a bare `return fn()` hands back the promise before it rejects, and the catch never runs.',
    }),
    codeEx({
      slug: 'simple-breaker',
      title: 'A circuit breaker with closures',
      skills: [SD, 'closures'],
      prompt: code`
        In *Closures & Private State* you built \`makeLimiter\`. A circuit breaker is the same pattern pointed at a failing dependency. Export \`createSimpleBreaker(threshold)\` returning \`{ call(fn), state(), reset() }\` (all synchronous):

        - \`state()\` returns \`'closed'\` or \`'open'\`. It starts \`'closed'\`.
        - \`call(fn)\` while closed: run \`fn()\` and return its result. A success resets the consecutive-failure count to 0. A throw adds 1 and rethrows the original error. When the count reaches \`threshold\`, the breaker becomes \`'open'\`.
        - \`call(fn)\` while open: do **not** call \`fn\`. Throw an \`Error\` with message \`'circuit open'\` and \`code = 'CIRCUIT_OPEN'\`.
        - \`reset()\` closes the breaker and clears the count.
      `,
      starter: 'export function createSimpleBreaker(threshold) {\n  // keep the count and state in closure variables\n}\n',
      solution: code`
        export function createSimpleBreaker(threshold) {
          let failures = 0;
          let open = false;
          return {
            state: () => (open ? 'open' : 'closed'),
            reset() { failures = 0; open = false; },
            call(fn) {
              if (open) {
                const err = new Error('circuit open');
                err.code = 'CIRCUIT_OPEN';
                throw err;
              }
              try {
                const value = fn();
                failures = 0;
                return value;
              } catch (err) {
                failures++;
                if (failures >= threshold) open = true;
                throw err;
              }
            },
          };
        }
      `,
      tests: [
        { name: 'exports createSimpleBreaker', code: "assert.equal(typeof mod.createSimpleBreaker, 'function', 'export createSimpleBreaker');" },
        { name: 'passes results through while closed', code: "const b = mod.createSimpleBreaker(2); assert.equal(b.state(), 'closed'); assert.equal(b.call(() => 5), 5);" },
        {
          name: 'opens after threshold consecutive failures and stops calling fn',
          code: `
            const b = mod.createSimpleBreaker(2);
            const boom = new Error('db down');
            assert.throws(() => b.call(() => { throw boom; }), (e) => e === boom);
            assert.equal(b.state(), 'closed');
            assert.throws(() => b.call(() => { throw boom; }), (e) => e === boom);
            assert.equal(b.state(), 'open');
            let called = false;
            assert.throws(() => b.call(() => { called = true; }), (e) => e.code === 'CIRCUIT_OPEN' && e.message === 'circuit open');
            assert.equal(called, false);
          `,
        },
        {
          name: 'success in between resets the count',
          code: `
            const b = mod.createSimpleBreaker(2);
            assert.throws(() => b.call(() => { throw new Error('x'); }));
            b.call(() => 'ok');
            assert.throws(() => b.call(() => { throw new Error('y'); }));
            assert.equal(b.state(), 'closed');
          `,
        },
        { name: 'reset closes it again', code: "const b = mod.createSimpleBreaker(1); assert.throws(() => b.call(() => { throw new Error('x'); })); assert.equal(b.state(), 'open'); b.reset(); assert.equal(b.state(), 'closed'); assert.equal(b.call(() => 'back'), 'back');" },
        { name: 'two breakers are independent', code: "const a = mod.createSimpleBreaker(1); const b = mod.createSimpleBreaker(1); assert.throws(() => a.call(() => { throw new Error('x'); })); assert.equal(b.state(), 'closed');" },
      ],
      hints: [
        'Two closure variables, `failures` and `open`, are all the state you need.',
        'Check `open` before calling `fn`. Count only in the `catch`, and reset only after a success.',
      ],
      explanation:
        'The breaker protects the dependency, not the caller. Once a service has failed several times in a row, more calls only deepen its trouble, so the breaker fails fast with a distinct code that callers can treat as "use the fallback". The closure keeps `failures` private, so callers cannot accidentally reset it, and each breaker instance guards its own dependency.',
    }),
    writtenEx({
      slug: 'review-checkout-failures',
      title: 'Design review: checkout failure handling',
      difficulty: 2,
      format: 'pr-review',
      skills: [SD, 'reliability'],
      prompt: code`
        A teammate's pull request adds failure handling to a (simulated) checkout service that calls two dependencies: \`inventory.reserve(items)\` and \`payments.charge(card, amount)\`.

        ~~~js
        async function checkout(cart, card) {
          for (let i = 0; i < 5; i++) {
            try {
              await inventory.reserve(cart.items);
              await payments.charge(card, cart.total);
              return { status: 200 };
            } catch (err) {
              console.log(err);
            }
          }
          return { status: 500, body: { message: lastError.message } };
        }
        ~~~

        Context: payments returns 503 a few times a day during provider maintenance. Inventory throws \`VALIDATION\` when an item id is unknown. The checkout endpoint serves about 300 requests per second at peak.

        Write a review: list the problems, explain the production impact of each, and propose a corrected design that reuses ideas from this course (classification, backoff, result objects, translation at the boundary, breakers).
      `,
      starter: 'Problems found:\n\nImpact in production:\n\nProposed design:\n',
      solution: code`
        Problems found:
        1. Everything is retried, including VALIDATION from inventory. An unknown item id fails 5 times, costing 5x the calls for a request that can never succeed.
        2. Retries are immediate, with no backoff and no jitter. During payment maintenance at 300 rps this becomes up to 1,500 rps of charge attempts against a provider that is already returning 503: a retry storm.
        3. The retry wraps BOTH calls, so every retry re-reserves inventory. Unless reserve is idempotent, stock is reserved several times for one cart. Worse, if charge succeeds and then a later step throws, the card could be charged twice.
        4. lastError is never assigned (a ReferenceError at the worst moment), and the intent is to return the raw message, which leaks internals.
        5. console.log(err) is the only signal: no code, no request id, no metric, so on-call cannot see the 503 rate.

        Proposed design:
        - Classify each failure (classifyFailure): reject-input -> 400 immediately; retry -> bounded retries with capped exponential backoff plus injected jitter; fail -> stop.
        - Retry each dependency separately: reserve once (or with an idempotency key), then retry only charge, passing an idempotency key derived from the cart id so a retried charge cannot double-bill.
        - Put a circuit breaker around payments. When it is open, fail fast with CIRCUIT_OPEN and tell the user to try again shortly, instead of hammering the provider.
        - Translate at the boundary with an allow-list (VALIDATION -> 400, CIRCUIT_OPEN/RATE_LIMIT -> 503/429 with Retry-After). Anything else -> 500 INTERNAL with no message; log the real error with a request id and code, and count failures against the error budget.
      `,
      rubric: [
        { id: 'no-blind-retry', label: 'Points out that permanent errors (VALIDATION / 4xx) are retried and says they should fail immediately.' },
        { id: 'backoff-storm', label: 'Quantifies or clearly explains the retry storm (immediate retries multiply load during the 503 window) and proposes capped backoff with jitter.' },
        { id: 'duplicate-side-effects', label: 'Notices that retrying the whole block repeats inventory reservation and possibly charges, and proposes per-call retries and/or idempotency keys.' },
        { id: 'boundary-leak', label: 'Flags the leaked or undefined error message and proposes allow-list translation with a generic 500 for unknown errors.' },
        { id: 'breaker-or-observability', label: 'Proposes a circuit breaker around payments and/or structured logging and metrics so the failure rate is visible.' },
      ],
      hints: ['Walk through one request during payment maintenance, then one with an unknown item id.', 'What does each retry repeat besides the failed call?'],
      explanation:
        'Failure handling is a design problem, not a try/catch problem. Each line of this code is plausible alone, but together they turn a routine provider blip into an outage with double charges. The fixes are the course tools at system scale: classify, retry only transient failures with backoff, keep side effects idempotent, protect the dependency with a breaker, and translate errors at the edge.',
    }),
  ]
);
