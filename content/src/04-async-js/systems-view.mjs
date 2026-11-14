import { lesson, codeEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';

// ---------- Lesson: systems-view (Wave 5) ----------
// Promises as the coordination layer between services: timeouts, fan-out to
// replicas, quorums, concurrency caps, request coalescing, hedged requests.
// No real timers: every wait goes through an injected `sleep(ms)` that tests
// control, and replicas are plain async functions.

const SD = 'system-design';

// Shared test helper source: drain pending promise callbacks deterministically.
const FLUSH = 'const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };';
const NEVER = 'const never = () => new Promise(() => {});';

export default lesson(
  'systems-view',
  'Systems view: async JavaScript at scale',
  `
## Every network call is a promise that might never settle

In a distributed system, one user request often turns into many calls: to a database, its *replicas* (copies kept on other machines), a cache and other services. Each call is a promise, and in the real world any of them can be slow, fail or **never answer at all**. The tools from this course are the tools engineers use to keep the whole request healthy:

| Problem at scale | Tool you already know |
|---|---|
| A dependency hangs | \`withTimeout\` from **Async Utilities**: \`Promise.race\` against a deadline |
| Ask several replicas and survive failures | \`Promise.allSettled\` and \`Promise.any\` from **Promise Combinators** |
| Do not flood the database | \`mapLimit\`, the worker pool from **Async Utilities** |
| Flaky calls | \`retry\`, now with growing delays (backoff) between attempts |
| Slow outliers ("tail latency") | **hedged requests**: a second request if the first is slow |

The examples are **simulations**. Replicas are plain async functions, and instead of \`setTimeout\` every wait goes through an injected \`sleep(ms)\` function. In production \`sleep\` is a real timer, but tests can pass one that resolves immediately or never resolves. Results are exact and tests run instantly, which is the dependency-injection idea from the functions course applied to time.

### Worked example: read from replicas, keep the newest

\`\`\`js
async function readLatest(replicas) {
  const results = await Promise.allSettled(replicas.map((read) => read()));
  let best = null;
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;          // a dead replica is skipped
    if (best === null || r.value.version > best.version) best = r.value;
  }
  if (best === null) throw new Error('no replica answered');
  return best.value;
}
\`\`\`

Line by line: \`replicas.map((read) => read())\` starts **every** read before anything is awaited, the parallel pattern from **Parallel vs Sequential**. \`allSettled\` waits for all of them and never rejects, so one crashed replica cannot sink the request. That is the fail-fast trap of \`Promise.all\`. Replicas copy data with a delay (*replication lag*), so they may disagree. Keeping the highest version picks the freshest answer. Only when nobody answered do we throw.

### Common mistakes

- **Timeouts do not cancel.** \`Promise.race\` stops *waiting*, but the slow request keeps running on the other machine and still uses its resources.
- **Unbounded fan-out.** \`Promise.all(users.map(sendEmail))\` for 50,000 users opens 50,000 connections at once. Cap it with a worker pool.
- **Retrying without backoff.** Immediate retries from thousands of clients hit a struggling service again just as it is trying to recover.
- **\`Promise.all\` for optional data.** If one widget's service is down, the whole dashboard fails. Use \`allSettled\` and degrade gracefully.
- **Calling a replica function once and reusing the promise for retries.** A settled promise replays the same result forever. Call the function again for each attempt.
`,
  [
    quiz({
      slug: 'quiz-allsettled-replicas',
      skills: [SD, 'async-control-flow'],
      prompt: 'A read goes to 3 replicas in parallel and should succeed if **any** of them answers. One replica is down and rejects immediately. Which combinator is wrong for collecting the answers?',
      options: ['`Promise.allSettled`', '`Promise.any`', '`Promise.all`', 'A loop that awaits each one inside try/catch'],
      answer: 2,
      explanation:
        '`Promise.all` is fail-fast. The first rejection rejects the whole thing, so one dead replica makes the read fail even though two healthy replicas answered. `allSettled` collects every outcome, and `any` takes the first success. A sequential try/catch loop also tolerates the failure, but it waits for each replica in turn.',
      hints: ['Which combinator rejects as soon as one input rejects?'],
    }),
    quiz({
      slug: 'quiz-timeout-not-cancel',
      skills: [SD, 'async-control-flow'],
      prompt: '`withTimeout(db.query(sql), 200)` rejects after 200 ms. What happens to the query?',
      options: [
        'It is cancelled automatically, once the race has a winner',
        'It keeps running on the database; the caller stopped waiting',
        'It is retried by the driver until the database finally answers',
        'The database crashes, because the client hung up mid-query',
      ],
      answer: 1,
      explanation:
        'As the combinators lesson put it, the losers of a race keep running. A timeout protects the caller\'s latency, not the server\'s work. Under load, abandoned queries keep using database capacity, so real systems also pass a cancellation signal (such as `AbortController`) or set a timeout on the server side.',
      hints: ['Recall what happens to the losing promises in Promise.race.'],
    }),
    outputEx({
      slug: 'output-timeout-race',
      skills: [SD, 'reliability'],
      prompt: 'A request races a deadline. The deadline is simulated with an already-elapsed timer. Predict the output.',
      code: code`
        const never = new Promise(() => {});
        const elapsed = () => Promise.resolve().then(() => { throw new Error('timeout'); });

        async function main() {
          try {
            console.log(await Promise.race([never, elapsed()]));
          } catch (err) {
            console.log('error: ' + err.message);
          }
          console.log(await Promise.race([Promise.resolve('cached value'), elapsed()]));
          console.log('the hung request is still pending');
        }
        main();
      `,
      explanation:
        'The first race has a request that never settles, so the deadline wins and the caller gets a clean timeout error instead of hanging forever. In the second race the value is already resolved, while the deadline needs one more step, so the value wins. The last line is the important lesson: the `never` promise is not cancelled. It is still out there, which in production means a request still using a connection.',
      hints: ['race settles with whichever input settles first.', 'The elapsed() deadline settles one step later than an already-resolved promise.'],
    }),
    codeEx({
      slug: 'timeout-injected',
      skills: [SD, 'reliability'],
      title: 'Timeout with an injected sleep',
      prompt:
        "In Async Utilities `withTimeout(promise, ms)` raced work against `setTimeout`. To make it testable, inject the timer. Export `withTimeout(work, ms, sleep)`. `work` is a promise, and `sleep(ms)` returns a promise that resolves after `ms` (in tests it may resolve immediately or never). Fulfill with work's value if work settles first, and keep work's own error if it rejects first. If the sleep finishes first, reject with `new Error('timeout')`. Call `sleep` with `ms`.",
      starter: 'export function withTimeout(work, ms, sleep) {\n  // your code here\n}\n',
      solution: code`
        export function withTimeout(work, ms, sleep) {
          const deadline = sleep(ms).then(() => {
            throw new Error('timeout');
          });
          return Promise.race([work, deadline]);
        }
      `,
      tests: [
        { name: 'fast work wins', code: `assert.equal(typeof mod.withTimeout, 'function', 'export withTimeout'); ${NEVER} assert.equal(await mod.withTimeout(Promise.resolve('data'), 200, never), 'data');` },
        { name: 'hung work times out', code: `${NEVER} await assert.rejects(mod.withTimeout(never(), 200, () => Promise.resolve()), /timeout/);` },
        { name: 'work errors are not relabeled', code: `${NEVER} await assert.rejects(mod.withTimeout(Promise.reject(new Error('db refused')), 200, never), /db refused/);` },
        { name: 'sleep receives ms', code: `const seen = []; const sleep = (ms) => { seen.push(ms); return new Promise(() => {}); }; await mod.withTimeout(Promise.resolve(1), 750, sleep); assert.deepStrictEqual(seen, [750]);` },
      ],
      hints: ['Build a deadline promise: sleep(ms) followed by a then that throws.', 'Race the work against the deadline.'],
      explanation:
        'This is the same race as before, but the clock is a parameter. Production passes a real timer, and tests pass `() => Promise.resolve()` for "already expired" or a never-settling promise for "plenty of time". The deadline must reject, so a timeout can never pass for a real answer, and the race leaves genuine fast failures unchanged.',
    }),
    codeEx({
      slug: 'read-latest',
      skills: [SD, 'consistency'],
      title: 'Read the newest value from replicas',
      prompt:
        "Export async `readLatest(replicas)`. Each replica is a zero-argument async function that resolves to `{ value, version }` or rejects. Start **all** reads in parallel, wait for every outcome, and return the `value` with the highest `version` among the replicas that answered. If none answered, throw `new Error('no replica answered')`.",
      starter: 'export async function readLatest(replicas) {\n  // your code here\n}\n',
      solution: code`
        export async function readLatest(replicas) {
          const results = await Promise.allSettled(replicas.map((read) => read()));
          let best = null;
          for (const r of results) {
            if (r.status !== 'fulfilled') continue;
            if (best === null || r.value.version > best.version) best = r.value;
          }
          if (best === null) throw new Error('no replica answered');
          return best.value;
        }
      `,
      tests: [
        { name: 'picks the highest version', code: "assert.equal(typeof mod.readLatest, 'function', 'export readLatest'); const out = await mod.readLatest([async () => ({ value: 'old', version: 3 }), async () => ({ value: 'new', version: 5 }), async () => ({ value: 'mid', version: 4 })]); assert.equal(out, 'new');" },
        { name: 'survives failed replicas', code: "const out = await mod.readLatest([async () => { throw new Error('down'); }, async () => ({ value: 'only', version: 1 })]); assert.equal(out, 'only');" },
        { name: 'all failed → error', code: "await assert.rejects(mod.readLatest([async () => { throw new Error('a'); }, async () => { throw new Error('b'); }]), /no replica answered/);" },
        { name: 'starts every read before waiting', code: "let started = 0; const r = () => { started += 1; return new Promise(() => {}); }; mod.readLatest([r, r, r]); await Promise.resolve(); assert.equal(started, 3, 'all replicas should be called up front');" },
      ],
      hints: ['map each replica to its call, then allSettled.', 'Track the best fulfilled value by version.'],
      explanation:
        'Starting every read before awaiting keeps latency at the slowest replica\'s time instead of the sum of all of them. `allSettled` tolerates dead replicas, and comparing versions handles replication lag, because a replica that has not caught up returns an older version. Asking several replicas and keeping the newest answer is the basis of quorum reads in systems such as Cassandra and DynamoDB.',
    }),
    codeEx({
      slug: 'run-limited',
      skills: [SD, 'scalability'],
      title: 'Cap concurrent database calls',
      prompt:
        'Restating `mapLimit` from Async Utilities: export async `runLimited(items, limit, fn)`. Apply the async `fn` to every item, with at most `limit` calls in flight at once, and return the results in input order. Here it protects a database connection pool. The tests count in-flight calls exactly, using promise ticks instead of timers.',
      starter: 'export async function runLimited(items, limit, fn) {\n  // your code here\n}\n',
      solution: code`
        export async function runLimited(items, limit, fn) {
          const results = new Array(items.length);
          let next = 0;
          async function worker() {
            while (next < items.length) {
              const i = next;
              next += 1;
              results[i] = await fn(items[i]);
            }
          }
          const workers = [];
          for (let w = 0; w < Math.min(limit, items.length); w++) workers.push(worker());
          await Promise.all(workers);
          return results;
        }
      `,
      tests: [
        { name: 'results in input order', code: "assert.equal(typeof mod.runLimited, 'function', 'export runLimited'); assert.deepStrictEqual(await mod.runLimited([1, 2, 3], 2, async (n) => n * 10), [10, 20, 30]);" },
        { name: 'never exceeds the cap, but uses it', code: "let active = 0; let peak = 0; const fn = async (x) => { active += 1; peak = Math.max(peak, active); await Promise.resolve(); await Promise.resolve(); active -= 1; return x; }; const out = await mod.runLimited([1, 2, 3, 4, 5, 6, 7], 3, fn); assert.deepStrictEqual(out, [1, 2, 3, 4, 5, 6, 7]); assert.equal(peak, 3);" },
        { name: 'cap larger than input', code: "assert.deepStrictEqual(await mod.runLimited(['a'], 10, async (s) => s + '!'), ['a!']);" },
        { name: 'empty input', code: "assert.deepStrictEqual(await mod.runLimited([], 4, async (x) => x), []);" },
      ],
      hints: ['Start `limit` workers that each claim the next index in a loop.', 'Write results[i] by index to keep the input order.'],
      explanation:
        'The worker pool keeps exactly `limit` calls busy and starts the next item as soon as one finishes, so throughput stays steady without exceeding the pool. In a system, `limit` is a capacity decision. It should be smaller than the connection pool and leave headroom for other traffic. The tick-based test shows the cap is both respected and actually used.',
    }),
    codeEx({
      slug: 'coalesce-in-flight',
      skills: [SD, 'caching'],
      title: 'Coalesce duplicate in-flight requests',
      prompt:
        'When a popular cache entry expires, hundreds of requests miss at the same moment and all hit the database: a *cache stampede*. Export `coalesce(fn)`. It returns a function of one argument `key`. While a call for `key` is in flight, further calls for the same key get **the same promise** and do not call `fn` again. Once that promise settles (fulfilled or rejected), the next call for the key calls `fn` again. Different keys never share.',
      starter: 'export function coalesce(fn) {\n  // your code here\n}\n',
      solution: code`
        export function coalesce(fn) {
          const inFlight = new Map();
          return function (key) {
            if (inFlight.has(key)) return inFlight.get(key);
            const p = (async () => {
              try {
                return await fn(key);
              } finally {
                inFlight.delete(key);
              }
            })();
            inFlight.set(key, p);
            return p;
          };
        }
      `,
      tests: [
        { name: 'concurrent same-key calls share one fetch', code: "assert.equal(typeof mod.coalesce, 'function', 'export coalesce'); let calls = 0; const get = mod.coalesce(async (k) => { calls += 1; await Promise.resolve(); return k + '!'; }); const [a, b, c] = await Promise.all([get('x'), get('x'), get('x')]); assert.deepStrictEqual([a, b, c], ['x!', 'x!', 'x!']); assert.equal(calls, 1);" },
        { name: 'different keys fetch separately', code: "let calls = 0; const get = mod.coalesce(async (k) => { calls += 1; return k; }); await Promise.all([get('a'), get('b')]); assert.equal(calls, 2);" },
        { name: 'after settling, fetches again', code: "let calls = 0; const get = mod.coalesce(async (k) => { calls += 1; return calls; }); assert.equal(await get('k'), 1); assert.equal(await get('k'), 2);" },
        { name: 'shared failure, then a retry is allowed', code: "let calls = 0; const get = mod.coalesce(async () => { calls += 1; await Promise.resolve(); if (calls === 1) throw new Error('db down'); return 'ok'; }); const p1 = get('k'); const p2 = get('k'); await assert.rejects(p1, /db down/); await assert.rejects(p2, /db down/); assert.equal(calls, 1); assert.equal(await get('k'), 'ok'); assert.equal(calls, 2);" },
      ],
      hints: ['Keep a Map from key to the in-flight promise.', 'Remove the entry when the call settles: try/finally inside an async wrapper works.', 'Return the stored promise when the key is already present.'],
      explanation:
        'Sharing the in-flight promise collapses N identical misses into one database call, and all N callers receive the same result. Deleting the entry on settle, including on failure, means it is not a cache of results. A failure is not remembered forever, and the next caller can retry. It relies on a fact from this course: a promise can be awaited by any number of consumers.',
    }),
    writtenEx({
      slug: 'review-notification-fanout',
      title: 'Design review: a notification fan-out job',
      format: 'pr-review',
      difficulty: 2,
      skills: [SD, 'reliability'],
      prompt: code`
        A teammate's job notifies every subscriber when a product is back in stock. The email provider allows 50 concurrent requests per account and sometimes returns 429 Too Many Requests or times out. A product can have 80,000 subscribers.

        \`\`\`js
        async function notifyAll(productId) {
          const subscribers = await db.getSubscribers(productId);
          const product = await Promise.all([db.getProduct(productId), db.getReviews(productId)]);
          await Promise.all(subscribers.map(async (s) => {
            let attempt = sendEmail(s.email, product);
            for (let i = 0; i < 3; i++) {
              try { return await attempt; } catch { /* try again */ }
            }
          }));
          await db.markNotified(productId);
        }
        \`\`\`

        Write a review. Cover concurrency, the retry loop, failure handling, the use of \`Promise.all\` and what happens if the job crashes halfway.
      `,
      starter: 'Concurrency:\n\nRetries:\n\nFailure handling:\n\nCrash halfway:\n\nProposed design:\n',
      solution: code`
        Concurrency: subscribers.map starts 80,000 sendEmail calls at once, far beyond the provider's 50-concurrent limit. That guarantees a wave of 429s and possibly an account suspension. Use a worker pool (mapLimit/runLimited) with a limit below 50, and leave headroom for other jobs.

        Retries: the loop awaits the same promise three times. A settled promise replays its rejection, so it never actually retries (the stale-promise bug). Each attempt must call sendEmail again. There is no backoff or jitter either, so even fixed retries would hammer the provider right after a 429. Use exponential backoff with jitter, respect Retry-After, and retry only retryable errors (429, timeouts), not invalid addresses.

        Failure handling: the inner function swallows the final error and returns undefined, so failed sends look like successes. Then markNotified runs and the failed subscribers are never told. On the other hand, a single unexpected throw outside the try would reject Promise.all and abort the whole job. Use allSettled (or record per-subscriber results) and report or retry the failures. Also, getReviews is not needed for the email: if the reviews service is down, Promise.all fails the whole notification. Fetch only what you need, or make it optional.

        Crash halfway: without per-subscriber progress, a restart either emails everyone again (duplicates) or nobody. Record a notified flag per subscriber, or use an idempotency key per (product, subscriber) so a rerun skips people already sent to, and only mark the product done when all sends succeeded or were dead-lettered.

        Proposed design: load subscribers in batches, send through a concurrency-capped pool with timeout plus retry-with-backoff per email, collect results with allSettled, persist per-subscriber status idempotently, and send permanent failures to a dead-letter list for inspection.
      `,
      rubric: [
        { id: 'unbounded-fanout', label: 'Identifies that 80,000 simultaneous sends exceed the 50-concurrent limit and proposes a concurrency cap (worker pool/semaphore).' },
        { id: 'stale-promise-retry', label: 'Spots that the loop re-awaits the same settled promise, so it never retries, and that it lacks backoff/jitter and retryable-error classification.' },
        { id: 'swallowed-failures', label: 'Notes that final failures are swallowed and markNotified runs anyway, and proposes allSettled or per-recipient result tracking.' },
        { id: 'unneeded-dependency', label: 'Points out that Promise.all on getReviews makes the job fail when a non-essential service is down.' },
        { id: 'crash-idempotency', label: 'Addresses a crash halfway: per-subscriber progress or idempotency keys so a rerun neither duplicates nor skips emails.' },
      ],
      hints: ['Count how many sendEmail calls are in flight at the first tick.', 'What does awaiting an already-rejected promise a second time do?', 'Imagine the process dies after 40,000 emails.'],
      explanation:
        'Each issue maps to a lesson from this course: unbounded fan-out versus a worker pool, the stale-promise retry bug, `all` versus `allSettled`, and backoff. Together they decide whether a background job degrades gracefully or causes an outage. Idempotent progress tracking is the step that makes a job safe to rerun after a crash.',
    }),
  ]
);
