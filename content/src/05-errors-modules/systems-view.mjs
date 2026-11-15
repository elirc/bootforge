import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';

// ---------- Lesson: systems-view ----------
// Final lesson of the course: how error classification, result objects, closures,
// and module boundaries show up when one service calls another. Every "service",
// "replica", and "dependency" here is SIMULATED with plain functions and objects.

const CHALLENGE = 'errors-modules/modules-and-data/systems-view/resilient-breaker-challenge';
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
      slug: 'quiz-error-budget',
      title: 'Error budget arithmetic',
      prompt:
        'A service has an SLO of 99.9% successful requests and serves 2,000,000 requests this month. How many failed requests does the error budget allow?',
      options: ['200', '2,000', '20,000', '1,998,000'],
      answer: 1,
      skills: [SD, 'reliability'],
      hints: ['The budget is the part that is allowed to fail: 100% − 99.9% = 0.1%.', '0.1% of 2,000,000 = 2,000,000 / 1,000.'],
      explanation:
        'The budget is (1 − 0.999) × 2,000,000 = 2,000 failures. 1,998,000 is the number that must succeed. Budgets are useful because they turn a percentage into a count the team can track day by day and spend deliberately.',
    }),
    quiz({
      slug: 'quiz-boundary-translation',
      title: 'Why translate at the boundary?',
      difficulty: 2,
      prompt:
        'An internal module throws `new Error("SQLITE_CONSTRAINT: UNIQUE failed: users.email")`. Why should the public API respond with `{ status: 409, body: { code: "CONFLICT", message: "email already registered" } }` instead of passing the raw message through?',
      options: [
        'Because JSON cannot contain colons',
        'The public contract stays stable and leaks no internals, even if the storage engine changes',
        'Because HTTP clients cannot read error messages that are longer than 20 characters, so they must be shortened',
        'Because translation makes the request retryable',
      ],
      answer: 1,
      skills: [SD, 'error-handling'],
      hints: ['What happens to clients if you switch databases and the raw message changes?'],
      explanation:
        'A service boundary works like a module boundary from ES Modules: callers depend only on what you export. The raw message exposes table names and the database vendor, and it would change if storage changed. A small, documented code such as CONFLICT is the stable contract, and the original error is logged internally for debugging.',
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
    outputEx({
      slug: 'output-budget-remaining',
      title: 'Spending the budget',
      code: code`
        const total = 200000;
        const sloBps = 9950; // 99.50%
        const allowed = Math.floor((total * (10000 - sloBps)) / 10000);
        let left = allowed;
        for (const failedToday of [300, 250, 400]) {
          left -= failedToday;
          console.log(left);
        }
        console.log(left < 0 ? 'freeze deploys' : 'ship it');
      `,
      skills: [SD, 'reliability'],
      hints: ['10000 − 9950 = 50 basis points, which is 0.5% of 200,000.'],
      explanation:
        'The budget is 200,000 × 50 / 10,000 = 1,000 failures. Three days of failures spend 300, 250, then 400, leaving 700, 450, and 50. The budget is not negative, so the team can still ship, with very little room left.',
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
      slug: 'error-budget',
      title: 'Error budget from an SLO',
      skills: [SD, 'reliability'],
      prompt: code`
        Export \`errorBudget(sloBps, total, failed)\`. The SLO is in basis points (\`9990\` means 99.90%). Return \`{ allowed, remaining, breached }\`:

        - \`allowed = Math.floor(total * (10000 - sloBps) / 10000)\`, the number of failures the SLO permits;
        - \`remaining = allowed - failed\` (may go negative);
        - \`breached\` is \`true\` only when \`failed > allowed\`.
      `,
      fn: 'errorBudget',
      cases: [
        { args: [9990, 1000000, 250], expect: { allowed: 1000, remaining: 750, breached: false } },
        { args: [9900, 5000, 60], expect: { allowed: 50, remaining: -10, breached: true } },
        { args: [9950, 10000, 50], expect: { allowed: 50, remaining: 0, breached: false } },
        { args: [9999, 2000, 0], expect: { allowed: 0, remaining: 0, breached: false } },
        { args: [9999, 2000, 1], expect: { allowed: 0, remaining: -1, breached: true } },
      ],
      starter: 'export function errorBudget(sloBps, total, failed) {\n  // your code here\n}\n',
      solution: code`
        export function errorBudget(sloBps, total, failed) {
          const allowed = Math.floor((total * (10000 - sloBps)) / 10000);
          return { allowed, remaining: allowed - failed, breached: failed > allowed };
        }
      `,
      hints: ['Integer basis points avoid floating-point surprises such as 1 − 0.999 = 0.0010000000000000009.'],
      explanation:
        'Writing the SLO in basis points keeps the arithmetic in integers until the final division, and `Math.floor` rounds the budget down, which is the conservative direction. Using exactly the budget is not a breach (remaining 0). One more failure is. With small traffic and a strict SLO the budget can be 0, which means any failure breaches.',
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
      slug: 'to-boundary-error',
      title: 'Translate errors at the service edge',
      skills: [SD, 'error-contracts'],
      prompt: code`
        In *Custom Error Classes* you wrote \`toErrorResponse\`. Now it guards a public API. Export \`toBoundaryError(err)\` returning \`{ status, body: { code, message } }\`:

        - Known codes map to statuses: \`VALIDATION\` → 400, \`AUTH\` → 401, \`NOT_FOUND\` → 404, \`CONFLICT\` → 409, \`RATE_LIMIT\` → 429. For these, \`body\` is \`{ code: err.code, message: err.message }\`.
        - **Anything else** (unknown code, no code, or a thrown non-Error) becomes \`{ status: 500, body: { code: 'INTERNAL', message: 'internal error' } }\`, never the original message.
      `,
      starter: 'export function toBoundaryError(err) {\n  // your code here\n}\n',
      solution: code`
        const STATUS = { VALIDATION: 400, AUTH: 401, NOT_FOUND: 404, CONFLICT: 409, RATE_LIMIT: 429 };

        export function toBoundaryError(err) {
          const status = err && Object.hasOwn(STATUS, err.code) ? STATUS[err.code] : undefined;
          if (status === undefined) return { status: 500, body: { code: 'INTERNAL', message: 'internal error' } };
          return { status, body: { code: err.code, message: err.message } };
        }
      `,
      tests: [
        { name: 'exports toBoundaryError', code: "assert.equal(typeof mod.toBoundaryError, 'function', 'export toBoundaryError');" },
        { name: 'CONFLICT → 409 with message', code: "const e = new Error('email already registered'); e.code = 'CONFLICT'; assert.deepEqual(mod.toBoundaryError(e), { status: 409, body: { code: 'CONFLICT', message: 'email already registered' } });" },
        { name: 'VALIDATION → 400', code: "const e = new Error('name required'); e.code = 'VALIDATION'; assert.deepEqual(mod.toBoundaryError(e), { status: 400, body: { code: 'VALIDATION', message: 'name required' } });" },
        { name: 'RATE_LIMIT → 429', code: "const e = new Error('slow down'); e.code = 'RATE_LIMIT'; assert.equal(mod.toBoundaryError(e).status, 429);" },
        { name: 'raw database error does not leak', code: "const e = new Error('SQLITE_CONSTRAINT: UNIQUE failed: users.email'); assert.deepEqual(mod.toBoundaryError(e), { status: 500, body: { code: 'INTERNAL', message: 'internal error' } });" },
        { name: 'unknown code does not leak', code: "const e = new Error('disk /var/data full'); e.code = 'ENOSPC'; assert.deepEqual(mod.toBoundaryError(e).body, { code: 'INTERNAL', message: 'internal error' });" },
        { name: 'code named like an Object property is still unknown', code: "const e = new Error('x'); e.code = 'toString'; assert.equal(mod.toBoundaryError(e).status, 500);" },
        { name: 'thrown string or null is handled', code: "assert.equal(mod.toBoundaryError('boom').status, 500); assert.equal(mod.toBoundaryError(null).status, 500);" },
      ],
      hints: [
        'Keep a lookup table from code to status.',
        'Use `Object.hasOwn(table, code)` so inherited names such as `toString` do not count as known.',
        'Default to the generic 500 body whenever the lookup fails.',
      ],
      explanation:
        'An allow-list maps the few errors that are part of the public contract. Everything else is treated as a bug and hidden behind a generic 500. Its details belong in internal logs, not in responses that attackers can read. `Object.hasOwn` matters because a plain object inherits `toString`, so `STATUS["toString"]` would otherwise be a function, not undefined.',
    }),
    fnEx({
      slug: 'quorum-read',
      title: 'Quorum read from replicas',
      skills: [SD, 'consistency'],
      prompt: code`
        A read goes to every replica of a (simulated) database at once, and the results come back in \`Promise.allSettled\` shape, as in this course's warmup: \`{ status: 'fulfilled', value: { version, value } }\` or \`{ status: 'rejected', reason }\`.

        Export \`quorumRead(settled)\` returning \`{ ok, failed, quorum, value }\`:
        - \`ok\` / \`failed\`: counts of fulfilled / rejected entries;
        - \`quorum\`: \`true\` when \`ok\` is a strict majority of all replicas (\`ok >= Math.floor(n / 2) + 1\`);
        - \`value\`: with quorum, the \`value\` of the fulfilled reply with the highest \`version\` (first one on ties); without quorum, \`null\`.
      `,
      fn: 'quorumRead',
      cases: [
        {
          args: [[
            { status: 'fulfilled', value: { version: 3, value: 'blue' } },
            { status: 'rejected', reason: 'timeout' },
            { status: 'fulfilled', value: { version: 4, value: 'green' } },
          ]],
          expect: { ok: 2, failed: 1, quorum: true, value: 'green' },
        },
        {
          args: [[
            { status: 'fulfilled', value: { version: 7, value: 'a' } },
            { status: 'rejected', reason: 'down' },
            { status: 'rejected', reason: 'down' },
          ]],
          expect: { ok: 1, failed: 2, quorum: false, value: null },
        },
        {
          args: [[
            { status: 'fulfilled', value: { version: 2, value: 'x' } },
            { status: 'fulfilled', value: { version: 2, value: 'y' } },
            { status: 'rejected', reason: 'down' },
            { status: 'rejected', reason: 'down' },
          ]],
          expect: { ok: 2, failed: 2, quorum: false, value: null },
        },
        {
          args: [[
            { status: 'fulfilled', value: { version: 5, value: 'p' } },
            { status: 'fulfilled', value: { version: 5, value: 'q' } },
            { status: 'fulfilled', value: { version: 1, value: 'old' } },
          ]],
          expect: { ok: 3, failed: 0, quorum: true, value: 'p' },
        },
      ],
      starter: 'export function quorumRead(settled) {\n  // your code here\n}\n',
      solution: code`
        export function quorumRead(settled) {
          const replies = settled.filter((r) => r.status === 'fulfilled').map((r) => r.value);
          const ok = replies.length;
          const quorum = ok >= Math.floor(settled.length / 2) + 1;
          let best = null;
          for (const r of replies) if (best === null || r.version > best.version) best = r;
          return { ok, failed: settled.length - ok, quorum, value: quorum && best ? best.value : null };
        }
      `,
      hints: [
        'Filter the fulfilled entries first. Their count decides the quorum.',
        'Half of 4 is not a majority: 2 of 4 fails `ok >= Math.floor(4 / 2) + 1`.',
        'Use strictly-greater when tracking the best version so the first one wins ties.',
      ],
      explanation:
        'Replicas can lag, so a single reply might be stale. Asking a majority and keeping the highest version means that, as long as writes also reached a majority, at least one reply in the read set has the latest value. Without a majority you cannot be sure, so the honest answer is `null` and the caller can show an error or degrade. This is the `allSettled` report from the warmup with a consistency rule on top.',
    }),
    fnEx({
      slug: 'summarize-error-log',
      title: 'Summarize errors across services',
      skills: [SD, 'observability'],
      prompt: code`
        Export \`summarizeErrorLog(entries)\` where each entry is \`{ service, code }\`, collected from many service instances. Return one row per code, \`{ code, count, services }\`, where \`services\` is the sorted list of distinct services that reported it. Sort rows by \`count\` descending, then \`code\` ascending. This is \`countByCode\` from *Custom Error Classes*, aimed at a fleet.
      `,
      fn: 'summarizeErrorLog',
      cases: [
        {
          args: [[
            { service: 'checkout', code: 'TIMEOUT' },
            { service: 'search', code: 'TIMEOUT' },
            { service: 'checkout', code: 'VALIDATION' },
            { service: 'checkout', code: 'TIMEOUT' },
          ]],
          expect: [
            { code: 'TIMEOUT', count: 3, services: ['checkout', 'search'] },
            { code: 'VALIDATION', count: 1, services: ['checkout'] },
          ],
        },
        {
          args: [[
            { service: 'b', code: 'NOT_FOUND' },
            { service: 'a', code: 'AUTH' },
          ]],
          expect: [
            { code: 'AUTH', count: 1, services: ['a'] },
            { code: 'NOT_FOUND', count: 1, services: ['b'] },
          ],
        },
        { args: [[]], expect: [] },
      ],
      starter: 'export function summarizeErrorLog(entries) {\n  // your code here\n}\n',
      solution: code`
        export function summarizeErrorLog(entries) {
          const byCode = new Map();
          for (const { service, code } of entries) {
            const row = byCode.get(code) ?? { code, count: 0, services: new Set() };
            row.count++;
            row.services.add(service);
            byCode.set(code, row);
          }
          return [...byCode.values()]
            .map((r) => ({ code: r.code, count: r.count, services: [...r.services].sort() }))
            .sort((a, b) => b.count - a.count || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
        }
      `,
      hints: ['A `Map` from code to `{ count, services: Set }` collects everything in one pass.', 'Sort with `b.count - a.count || compare codes`.'],
      explanation:
        'Fleet-wide error counts answer the first question in an incident: what is failing, and where? The distinct services column is the clue. A TIMEOUT in two services points to a shared dependency, while one service alone points to that service. The `||` chain sorts by count and falls back to the code only when counts tie.',
    }),
    fnEx({
      slug: 'error-rate-alert',
      title: 'Sliding-window error-rate alert',
      skills: [SD, 'observability'],
      prompt: code`
        Export \`firstAlert(outcomes, windowSize, thresholdPct)\`. \`outcomes\` is a time-ordered array of booleans (\`true\` = success). Return the index of the first outcome at which the **last \`windowSize\` outcomes** (ending at that index, inclusive) have an error percentage \`>= thresholdPct\`. Only check once a full window exists. Return \`-1\` if the alert never fires.
      `,
      fn: 'firstAlert',
      cases: [
        { args: [[true, true, false, false, true, false], 4, 50], expect: 3 },
        { args: [[false, false, true, true, true], 4, 75], expect: -1 },
        { args: [[false, false, false], 4, 10], expect: -1 },
        { args: [[true, true, true, false, false, false], 3, 100], expect: 5 },
        { args: [[true, false], 1, 100], expect: 1 },
      ],
      starter: 'export function firstAlert(outcomes, windowSize, thresholdPct) {\n  // your code here\n}\n',
      solution: code`
        export function firstAlert(outcomes, windowSize, thresholdPct) {
          let errors = 0;
          for (let i = 0; i < outcomes.length; i++) {
            if (!outcomes[i]) errors++;
            if (i >= windowSize && !outcomes[i - windowSize]) errors--;
            if (i >= windowSize - 1 && errors * 100 >= thresholdPct * windowSize) return i;
          }
          return -1;
        }
      `,
      hints: [
        'Keep a running error count: add the newest outcome, remove the one that slid out.',
        'Compare `errors * 100 >= thresholdPct * windowSize` to stay in integers.',
      ],
      explanation:
        'A sliding window stops one old bad minute from alerting forever, and the full-window rule stops two early failures from paging someone at 100%. The running count makes each step O(1): add the newest outcome, subtract the one that dropped out. Cross-multiplying avoids floating-point division in the threshold check.',
    }),
    codeEx({
      slug: 'first-available',
      title: 'Graceful degradation chain',
      skills: [SD, 'reliability'],
      prompt: code`
        In *throw, try/catch, finally* you wrote \`firstSuccess\`. Here it becomes graceful degradation: try the live price service, then a cache, then a static default. Export \`firstAvailable(sources)\`, where \`sources\` is an array of \`{ name, get }\` and \`get()\` returns a value or throws.

        Return \`{ value, source, errors }\`: the first successful value, the \`name\` of the source that produced it, and \`errors\`, an array of \`{ source, message }\` for every source that threw before it. If all sources throw, return \`{ value: null, source: null, errors }\` with all failures listed. Do not call sources after the first success.
      `,
      starter: 'export function firstAvailable(sources) {\n  // your code here\n}\n',
      solution: code`
        export function firstAvailable(sources) {
          const errors = [];
          for (const { name, get } of sources) {
            try {
              return { value: get(), source: name, errors };
            } catch (err) {
              errors.push({ source: name, message: err instanceof Error ? err.message : String(err) });
            }
          }
          return { value: null, source: null, errors };
        }
      `,
      tests: [
        { name: 'exports firstAvailable', code: "assert.equal(typeof mod.firstAvailable, 'function', 'export firstAvailable');" },
        {
          name: 'falls back to cache and records the live failure',
          code: `
            let defaultCalled = false;
            const out = mod.firstAvailable([
              { name: 'live', get: () => { throw new Error('timeout'); } },
              { name: 'cache', get: () => 19.99 },
              { name: 'default', get: () => { defaultCalled = true; return 0; } },
            ]);
            assert.deepEqual(out, { value: 19.99, source: 'cache', errors: [{ source: 'live', message: 'timeout' }] });
            assert.equal(defaultCalled, false, 'stop after the first success');
          `,
        },
        { name: 'live success has no errors', code: "assert.deepEqual(mod.firstAvailable([{ name: 'live', get: () => 'fresh' }]), { value: 'fresh', source: 'live', errors: [] });" },
        { name: 'falsy values count as success', code: "assert.deepEqual(mod.firstAvailable([{ name: 'a', get: () => 0 }, { name: 'b', get: () => 5 }]), { value: 0, source: 'a', errors: [] });" },
        {
          name: 'all fail',
          code: `
            const out = mod.firstAvailable([
              { name: 'live', get: () => { throw new Error('down'); } },
              { name: 'cache', get: () => { throw 'miss'; } },
            ]);
            assert.deepEqual(out, { value: null, source: null, errors: [{ source: 'live', message: 'down' }, { source: 'cache', message: 'miss' }] });
          `,
        },
      ],
      hints: [
        'Loop with `try { return ... } catch { errors.push(...) }`.',
        'A thrown string has no `.message`, so use `err instanceof Error ? err.message : String(err)`.',
      ],
      explanation:
        'Degradation is a deliberate, observable choice: the caller learns which tier answered and why the earlier ones failed, so a dashboard can show "serving cached prices". A silent `catch {}` would hide the outage. Returning inside `try` stops at the first success, and treating `0` as a real value avoids the falsy trap from Guards, Assertions, and Fail-Fast.',
    }),
    codeEx({
      slug: 'call-as-result',
      title: 'A client module that returns results',
      skills: [SD, 'error-handling'],
      prompt: code`
        *Throw vs Result Objects* showed result objects. A client module for another service often returns them, so callers branch on data instead of wrapping every call in \`try\`. Export \`async callAsResult(transport, request)\`:

        - \`await transport(request)\`. On success return \`{ ok: true, data }\`.
        - If it throws, return \`{ ok: false, error: { code, retryable } }\`, where \`code\` is \`err.code\` if it is a string and \`'UNKNOWN'\` otherwise, and \`retryable\` is \`true\` only for codes \`'TIMEOUT'\`, \`'ECONNRESET'\`, \`'RATE_LIMIT'\`.

        \`callAsResult\` never throws or rejects.
      `,
      starter: 'export async function callAsResult(transport, request) {\n  // your code here\n}\n',
      solution: code`
        const TRANSIENT = ['TIMEOUT', 'ECONNRESET', 'RATE_LIMIT'];

        export async function callAsResult(transport, request) {
          try {
            return { ok: true, data: await transport(request) };
          } catch (err) {
            const code = err && typeof err.code === 'string' ? err.code : 'UNKNOWN';
            return { ok: false, error: { code, retryable: TRANSIENT.includes(code) } };
          }
        }
      `,
      tests: [
        { name: 'exports callAsResult', code: "assert.equal(typeof mod.callAsResult, 'function', 'export callAsResult');" },
        { name: 'success wraps data and passes the request', code: "const out = await mod.callAsResult(async (req) => ({ echoed: req.id }), { id: 7 }); assert.deepEqual(out, { ok: true, data: { echoed: 7 } });" },
        { name: 'transient failure is retryable', code: "const out = await mod.callAsResult(async () => { const e = new Error('t'); e.code = 'ECONNRESET'; throw e; }, {}); assert.deepEqual(out, { ok: false, error: { code: 'ECONNRESET', retryable: true } });" },
        { name: 'permanent failure is not retryable', code: "const out = await mod.callAsResult(async () => { const e = new Error('n'); e.code = 'NOT_FOUND'; throw e; }, {}); assert.deepEqual(out, { ok: false, error: { code: 'NOT_FOUND', retryable: false } });" },
        { name: 'thrown string becomes UNKNOWN', code: "const out = await mod.callAsResult(async () => { throw 'boom'; }, {}); assert.deepEqual(out, { ok: false, error: { code: 'UNKNOWN', retryable: false } });" },
        { name: 'synchronous throw from transport is also caught', code: "const out = await mod.callAsResult(() => { throw new Error('sync'); }, {}); assert.deepEqual(out, { ok: false, error: { code: 'UNKNOWN', retryable: false } });" },
      ],
      hints: [
        'Put the `await` inside `try` so rejections are caught.',
        'Guard `err &&` before reading `.code`, because someone may throw `null` or a string.',
      ],
      explanation:
        'This is a module boundary acting as a service boundary. The rest of the codebase imports `callAsResult`, never the raw transport, so transport quirks stay in one file. The `retryable` flag carries the classification forward, so callers decide with data instead of string-matching messages. Because the call happens inside `try`, synchronous throws are captured too.',
    }),
    codeEx({
      slug: 'simple-breaker',
      title: 'A circuit breaker with closures',
      reviewOf: CHALLENGE,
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
    codeEx({
      slug: 'resilient-breaker-challenge',
      title: 'Challenge: circuit breaker with cooldown',
      difficulty: 3,
      skills: [SD, 'reliability'],
      prompt: code`
        Build the production version of the breaker with an injected clock (as in *Dates Without Tears*, no \`Date.now\`). Export \`createBreaker({ threshold, cooldownMs, now })\` returning \`{ call(fn), state() }\`. \`call\` is \`async\`: \`fn\` returns a promise.

        States and transitions (\`state()\` returns the stored state string):
        - **closed**: run \`await fn()\`. Success sets consecutive failures to 0 and returns the value. A counted failure adds 1 and rethrows; when failures reach \`threshold\`, switch to **open** and remember \`openedAt = now()\`.
        - **open**: if \`now() - openedAt >= cooldownMs\`, switch to **half-open** and handle the call as below. Otherwise reject with an \`Error\` (message \`'circuit open'\`, \`code = 'CIRCUIT_OPEN'\`) **without calling \`fn\`**.
        - **half-open**: run \`fn\` as a trial. Success goes to **closed** with failures 0 and returns the value. A counted failure goes back to **open** with \`openedAt = now()\` and rethrows.
        - **Caller mistakes do not count:** an error with \`code === 'VALIDATION'\` or \`status\` 400/422 is rethrown without changing the state or the failure count. It says nothing about the dependency's health.
      `,
      starter: 'export function createBreaker({ threshold, cooldownMs, now }) {\n  // closed -> open -> half-open -> closed | open\n}\n',
      solution: code`
        const isCallerMistake = (err) => !!err && (err.code === 'VALIDATION' || err.status === 400 || err.status === 422);

        export function createBreaker({ threshold, cooldownMs, now }) {
          let state = 'closed';
          let failures = 0;
          let openedAt = 0;

          function open() {
            state = 'open';
            openedAt = now();
          }

          return {
            state: () => state,
            async call(fn) {
              if (state === 'open') {
                if (now() - openedAt >= cooldownMs) state = 'half-open';
                else {
                  const err = new Error('circuit open');
                  err.code = 'CIRCUIT_OPEN';
                  throw err;
                }
              }
              try {
                const value = await fn();
                state = 'closed';
                failures = 0;
                return value;
              } catch (err) {
                if (isCallerMistake(err)) throw err;
                if (state === 'half-open') open();
                else if (++failures >= threshold) open();
                throw err;
              }
            },
          };
        }
      `,
      tests: [
        { name: 'exports createBreaker', code: "assert.equal(typeof mod.createBreaker, 'function', 'export createBreaker');" },
        {
          name: 'opens at the threshold and fails fast without calling fn',
          code: `
            let t = 0; const b = mod.createBreaker({ threshold: 3, cooldownMs: 1000, now: () => t });
            const down = async () => { const e = new Error('503'); e.status = 503; throw e; };
            for (let i = 0; i < 3; i++) await assert.rejects(b.call(down), { message: '503' });
            assert.equal(b.state(), 'open');
            let called = false;
            t = 999;
            await assert.rejects(b.call(async () => { called = true; }), (e) => e.code === 'CIRCUIT_OPEN' && e.message === 'circuit open');
            assert.equal(called, false);
          `,
        },
        {
          name: 'after cooldown a successful trial closes it',
          code: `
            let t = 0; const b = mod.createBreaker({ threshold: 1, cooldownMs: 500, now: () => t });
            await assert.rejects(b.call(async () => { throw new Error('down'); }));
            assert.equal(b.state(), 'open');
            t = 500;
            assert.equal(await b.call(async () => 'recovered'), 'recovered');
            assert.equal(b.state(), 'closed');
          `,
        },
        {
          name: 'failed trial reopens with a fresh cooldown',
          code: `
            let t = 0; const b = mod.createBreaker({ threshold: 1, cooldownMs: 500, now: () => t });
            await assert.rejects(b.call(async () => { throw new Error('down'); }));
            t = 600;
            await assert.rejects(b.call(async () => { throw new Error('still down'); }), { message: 'still down' });
            assert.equal(b.state(), 'open');
            t = 1000;
            await assert.rejects(b.call(async () => 'x'), { code: 'CIRCUIT_OPEN' });
            t = 1100;
            assert.equal(await b.call(async () => 'ok'), 'ok');
          `,
        },
        {
          name: 'validation errors never trip the breaker',
          code: `
            let t = 0; const b = mod.createBreaker({ threshold: 2, cooldownMs: 100, now: () => t });
            const bad = async () => { const e = new Error('bad'); e.code = 'VALIDATION'; throw e; };
            const bad422 = async () => { const e = new Error('bad'); e.status = 422; throw e; };
            for (let i = 0; i < 5; i++) await assert.rejects(b.call(i % 2 ? bad : bad422), { message: 'bad' });
            assert.equal(b.state(), 'closed');
          `,
        },
        {
          name: 'success resets the consecutive count',
          code: `
            let t = 0; const b = mod.createBreaker({ threshold: 2, cooldownMs: 100, now: () => t });
            await assert.rejects(b.call(async () => { throw new Error('a'); }));
            await b.call(async () => 1);
            await assert.rejects(b.call(async () => { throw new Error('b'); }));
            assert.equal(b.state(), 'closed');
          `,
        },
        {
          name: 'validation error during half-open keeps it half-open',
          code: `
            let t = 0; const b = mod.createBreaker({ threshold: 1, cooldownMs: 10, now: () => t });
            await assert.rejects(b.call(async () => { throw new Error('down'); }));
            t = 10;
            await assert.rejects(b.call(async () => { const e = new Error('bad'); e.code = 'VALIDATION'; throw e; }), { message: 'bad' });
            assert.equal(b.state(), 'half-open');
            assert.equal(await b.call(async () => 'ok'), 'ok');
            assert.equal(b.state(), 'closed');
          `,
        },
      ],
      hints: [
        'Keep three closure variables: `state`, `failures`, and `openedAt`.',
        'Handle the open state at the top of `call`: either flip to half-open or throw CIRCUIT_OPEN.',
        'In the catch, return early for caller mistakes. Then a half-open failure reopens immediately, and a closed failure counts toward the threshold.',
      ],
      explanation:
        'This brings the lesson together: a closure holds state, an injected clock makes time testable, and error classification decides what counts as a dependency failure. The half-open state is the key design choice. After the cooldown, a single trial request tests the water instead of releasing full traffic onto a service that may still be recovering. Ignoring caller mistakes prevents a burst of bad input from cutting off a healthy dependency for everyone.',
    }),
  ]
);
