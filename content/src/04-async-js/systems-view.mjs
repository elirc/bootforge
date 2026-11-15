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
      slug: 'quiz-hedge-cost',
      skills: [SD, 'reliability'],
      prompt: 'A service sends a second, "hedged" copy of a read to another replica if the first has not answered within its p95 latency (the time 95% of requests finish within). About how much extra load does this add?',
      options: [
        'Double the load, because every request is sent to two replicas at the same time',
        'About 5% more, because only the slowest ~5% of requests trigger a hedge',
        'No extra load',
        'It depends only on the number of replicas',
      ],
      answer: 1,
      explanation:
        'Waiting until the p95 mark means 95% of requests have already finished, so only about 1 in 20 sends a second copy. That small cost cuts the tail latency a lot, because the slowest requests now get a second chance on a healthy replica. Hedging immediately would double the load, which is why the hedge waits.',
      hints: ['What fraction of requests is still running at the p95 mark?'],
    }),
    quiz({
      slug: 'quiz-timeout-not-cancel',
      skills: [SD, 'async-control-flow'],
      prompt: '`withTimeout(db.query(sql), 200)` rejects after 200 ms. What happens to the query?',
      options: [
        'It is cancelled automatically',
        'It keeps running on the database. The caller just stopped waiting for it.',
        'It is retried',
        'The database crashes',
      ],
      answer: 1,
      explanation:
        'As the combinators lesson put it, the losers of a race keep running. A timeout protects the caller\'s latency, not the server\'s work. Under load, abandoned queries keep using database capacity, so real systems also pass a cancellation signal (such as `AbortController`) or set a timeout on the server side.',
      hints: ['Recall what happens to the losing promises in Promise.race.'],
    }),
    quiz({
      slug: 'quiz-concurrency-cap',
      skills: [SD, 'scalability'],
      prompt: 'A nightly job must re-index 200,000 records. The database allows 20 connections, shared with live user traffic. What is the best plan?',
      options: [
        '`Promise.all(records.map(reindex))`, which finishes fastest and keeps every connection busy until done',
        'A worker pool such as `mapLimit(records, 5, reindex)`, which leaves most connections for user traffic',
        'One record at a time with `await` in a loop, to be safe',
        'Retry every failed record immediately in a tight loop',
      ],
      answer: 1,
      explanation:
        'Unbounded fan-out would try to open 200,000 operations at once, exhausting the 20 connections and stalling real users. Fully sequential processing is safe but needlessly slow. A small concurrency cap gives steady throughput and leaves room for live traffic. That is the `mapLimit` worker pool from Async Utilities, used for capacity planning.',
      hints: ['Who else needs those 20 connections?'],
    }),
    outputEx({
      slug: 'output-replica-settled',
      skills: [SD, 'async-control-flow'],
      prompt: 'Three replicas answer a read; one is down. Predict the output.',
      code: code`
        const replicas = [
          () => Promise.resolve({ value: 'v1', version: 1 }),
          () => Promise.reject(new Error('replica-b down')),
          () => Promise.resolve({ value: 'v2', version: 2 }),
        ];
        async function main() {
          const results = await Promise.allSettled(replicas.map((read) => read()));
          for (const r of results) {
            console.log(r.status === 'fulfilled' ? 'ok ' + r.value.value : 'failed ' + r.reason.message);
          }
          const versions = results.filter((r) => r.status === 'fulfilled').map((r) => r.value.version);
          console.log('newest version: ' + Math.max(...versions));
        }
        main();
      `,
      explanation:
        '`allSettled` keeps the input order and records each outcome, so the failure shows up in the middle without hiding the others. Two replicas answered with different versions because of replication lag, and the read keeps version 2, the newest. With `Promise.all` this snippet would have rejected at the first failure.',
      hints: ['allSettled results come back in input order.', 'Each result has either a value or a reason.'],
    }),
    outputEx({
      slug: 'output-any-replica',
      skills: [SD, 'async-control-flow'],
      prompt: 'First successful replica wins. Predict the output.',
      code: code`
        const down = (name) => () => Promise.reject(new Error(name + ' down'));
        const up = (name) => () => Promise.resolve(name + ' answered');
        async function main() {
          console.log(await Promise.any([down('a'), up('b'), up('c')].map((r) => r())));
          try {
            await Promise.any([down('a'), down('b')].map((r) => r()));
          } catch (err) {
            console.log(err.constructor.name + ': ' + err.errors.length + ' failures');
          }
        }
        main();
      `,
      explanation:
        '`Promise.any` ignores rejections while a success is still possible. Replica b is the first to fulfill, so its answer wins. b and c were both already resolved, and `any` takes the first in input order. When every replica fails, `any` rejects with an `AggregateError` whose `errors` array holds every individual failure. That is useful to log when a whole replica set is down.',
      hints: ['any only rejects when every input rejects.', 'What kind of error collects many errors?'],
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
      slug: 'read-first',
      skills: [SD, 'async-control-flow'],
      title: 'Fastest healthy replica',
      prompt:
        "When freshness is less important than speed, take the first replica that answers. Export async `readFirst(replicas)`, where each replica is a zero-argument async function. Return the first **successful** value. If every replica fails (or the list is empty), throw `new Error('all replicas failed')` instead of the raw `AggregateError`.",
      starter: 'export async function readFirst(replicas) {\n  // your code here\n}\n',
      solution: code`
        export async function readFirst(replicas) {
          try {
            return await Promise.any(replicas.map((read) => read()));
          } catch {
            throw new Error('all replicas failed');
          }
        }
      `,
      tests: [
        { name: 'skips failures', code: `assert.equal(typeof mod.readFirst, 'function', 'export readFirst'); ${NEVER} const out = await mod.readFirst([async () => { throw new Error('down'); }, never, async () => 'c']); assert.equal(out, 'c');` },
        { name: 'all fail → clean error', code: "await assert.rejects(mod.readFirst([async () => { throw new Error('x'); }, async () => { throw new Error('y'); }]), (err) => err.message === 'all replicas failed' && !(err instanceof AggregateError));" },
        { name: 'empty list fails cleanly', code: "await assert.rejects(mod.readFirst([]), /all replicas failed/);" },
      ],
      hints: ['Promise.any gives you the first fulfillment.', 'Wrap it in try/catch to translate the AggregateError.'],
      explanation:
        '`Promise.any` is exactly "first success wins", and it ignores a hung replica as long as another one answers. Translating the `AggregateError` into one clear message keeps the error contract simple for callers. The full error list is still worth logging. Compared with `readLatest`, this trades freshness for latency: it may return a lagging replica\'s older data.',
    }),
    codeEx({
      slug: 'write-quorum',
      skills: [SD, 'consistency'],
      title: 'Quorum write',
      prompt:
        'A write is sent to every replica, and it counts as durable when at least `w` replicas acknowledge it. Export async `writeQuorum(writers, w)`. Call every writer, a zero-argument async function, in parallel and wait for all of them to settle. Return `{ acks, ok }`, where `acks` is the number that fulfilled and `ok` is `acks >= w`. Never reject.',
      starter: 'export async function writeQuorum(writers, w) {\n  // your code here\n}\n',
      solution: code`
        export async function writeQuorum(writers, w) {
          const results = await Promise.allSettled(writers.map((write) => write()));
          const acks = results.filter((r) => r.status === 'fulfilled').length;
          return { acks, ok: acks >= w };
        }
      `,
      tests: [
        { name: 'meets the quorum', code: "assert.equal(typeof mod.writeQuorum, 'function', 'export writeQuorum'); const ok = async () => 'ack'; const bad = async () => { throw new Error('down'); }; assert.deepStrictEqual(await mod.writeQuorum([ok, bad, ok], 2), { acks: 2, ok: true });" },
        { name: 'misses the quorum', code: "const ok = async () => 'ack'; const bad = async () => { throw new Error('down'); }; assert.deepStrictEqual(await mod.writeQuorum([ok, bad, bad], 2), { acks: 1, ok: false });" },
        { name: 'every replica is written', code: "let calls = 0; const ok = async () => { calls += 1; }; await mod.writeQuorum([ok, ok, ok], 1); assert.equal(calls, 3);" },
        { name: 'never rejects', code: "const bad = async () => { throw new Error('down'); }; assert.deepStrictEqual(await mod.writeQuorum([bad], 1), { acks: 0, ok: false });" },
      ],
      hints: ['allSettled, then count the fulfilled results.'],
      explanation:
        'Writing to all replicas but requiring only `w` acknowledgements lets a write survive a dead replica. With N replicas, choosing `w` and the read count `r` so that `w + r > N` guarantees every read overlaps at least one replica holding the latest write. That rule comes from quorum-based databases. Here it is just `allSettled` and a count.',
    }),
    codeEx({
      slug: 'dashboard-degrade',
      skills: [SD, 'reliability'],
      title: 'Dashboard with graceful degradation',
      prompt:
        "A dashboard calls one service per widget. Export async `loadDashboard(widgets)`, where `widgets` is an object of name → zero-argument async function. Start them **all at once** and wait for every one. Return `{ data, failed }`. `data` maps each successful widget's name to its value, and `failed` is an array of the names that rejected, in the object's key order.",
      starter: 'export async function loadDashboard(widgets) {\n  // your code here\n}\n',
      solution: code`
        export async function loadDashboard(widgets) {
          const names = Object.keys(widgets);
          const results = await Promise.allSettled(names.map((name) => widgets[name]()));
          const data = {};
          const failed = [];
          results.forEach((r, i) => {
            if (r.status === 'fulfilled') data[names[i]] = r.value;
            else failed.push(names[i]);
          });
          return { data, failed };
        }
      `,
      tests: [
        { name: 'renders what it can', code: "assert.equal(typeof mod.loadDashboard, 'function', 'export loadDashboard'); const out = await mod.loadDashboard({ sales: async () => 120, weather: async () => { throw new Error('503'); }, inbox: async () => 4 }); assert.deepStrictEqual(out, { data: { sales: 120, inbox: 4 }, failed: ['weather'] });" },
        { name: 'all healthy', code: "assert.deepStrictEqual(await mod.loadDashboard({ a: async () => 1 }), { data: { a: 1 }, failed: [] });" },
        { name: 'widgets load in parallel', code: "let started = 0; const slow = () => { started += 1; return new Promise(() => {}); }; mod.loadDashboard({ a: slow, b: slow, c: slow }); await Promise.resolve(); assert.equal(started, 3);" },
        { name: 'empty dashboard', code: "assert.deepStrictEqual(await mod.loadDashboard({}), { data: {}, failed: [] });" },
      ],
      hints: ['Object.keys gives the names; map them to calls.', 'allSettled keeps index order, so results[i] belongs to names[i].'],
      explanation:
        'Graceful degradation means one broken dependency costs one widget, not the page. `allSettled` makes that possible, and the index alignment between `names` and `results` maps each outcome back to its widget. Returning `failed` lets the UI show "weather unavailable" instead of a blank, and lets monitoring count which dependency is flaky.',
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
      slug: 'retry-backoff-sleep',
      skills: [SD, 'reliability'],
      title: 'Retry with exponential backoff',
      prompt:
        'Your `retry(fn, attempts)` from Async Utilities retried immediately. Export async `retryBackoff(fn, attempts, baseMs, sleep)`. Call `fn()` fresh up to `attempts` times and return the first success. Before retry number `k` (k = 0 for the wait after the first failure), `await sleep(baseMs * 2 ** k)`. Do **not** sleep after the final failure: rethrow the last error.',
      starter: 'export async function retryBackoff(fn, attempts, baseMs, sleep) {\n  // your code here\n}\n',
      solution: code`
        export async function retryBackoff(fn, attempts, baseMs, sleep) {
          let lastError;
          for (let i = 0; i < attempts; i++) {
            try {
              return await fn();
            } catch (err) {
              lastError = err;
              if (i < attempts - 1) await sleep(baseMs * 2 ** i);
            }
          }
          throw lastError;
        }
      `,
      tests: [
        { name: 'backs off between attempts', code: "assert.equal(typeof mod.retryBackoff, 'function', 'export retryBackoff'); const waits = []; const sleep = async (ms) => { waits.push(ms); }; let calls = 0; const fn = async () => { calls += 1; if (calls < 3) throw new Error('busy'); return 'done'; }; assert.equal(await mod.retryBackoff(fn, 5, 100, sleep), 'done'); assert.deepStrictEqual(waits, [100, 200]);" },
        { name: 'no sleep after the last failure', code: "const waits = []; const sleep = async (ms) => { waits.push(ms); }; let calls = 0; await assert.rejects(mod.retryBackoff(async () => { calls += 1; throw new Error('fail ' + calls); }, 3, 50, sleep), /fail 3/); assert.deepStrictEqual(waits, [50, 100]); assert.equal(calls, 3);" },
        { name: 'first success, no waiting', code: "const waits = []; assert.equal(await mod.retryBackoff(async () => 'ok', 3, 10, async (ms) => { waits.push(ms); }), 'ok'); assert.deepStrictEqual(waits, []);" },
        { name: 'actually waits for sleep', code: "let release; const sleep = () => new Promise((r) => { release = r; }); let calls = 0; const p = mod.retryBackoff(async () => { calls += 1; if (calls === 1) throw new Error('x'); return 'second'; }, 2, 10, sleep); await Promise.resolve(); await Promise.resolve(); assert.equal(calls, 1, 'must not retry before sleep resolves'); release(); assert.equal(await p, 'second');" },
      ],
      hints: ['Start from retry: a loop with try/catch.', 'In catch, sleep only when another attempt remains.', 'The delay for wait k is baseMs * 2 ** k.'],
      explanation:
        'Growing delays give an overloaded dependency time to recover, while the fixed attempt count bounds the total wait. Skipping the sleep after the final failure returns the error to the caller as soon as it is known. The injected `sleep` both records the schedule and, in the last test, proves the retry really waits. Add jitter, as in the functions course, and this is a production-grade policy.',
    }),
    codeEx({
      slug: 'batch-requests',
      skills: [SD, 'async-control-flow'],
      title: 'Batch lookups to cut round trips',
      prompt:
        "Fetching 1,000 ids one by one costs 1,000 round trips. Export async `batchFetch(ids, size, fetchMany)`. Split `ids` into chunks of `size`, call `fetchMany(chunk)` (async, resolving to an array) **one batch at a time** so only one batch is in flight, and return all results concatenated in order. An empty `ids` makes no calls.",
      starter: 'export async function batchFetch(ids, size, fetchMany) {\n  // your code here\n}\n',
      solution: code`
        export async function batchFetch(ids, size, fetchMany) {
          const out = [];
          for (let i = 0; i < ids.length; i += size) {
            const rows = await fetchMany(ids.slice(i, i + size));
            out.push(...rows);
          }
          return out;
        }
      `,
      tests: [
        { name: 'chunks and concatenates in order', code: "assert.equal(typeof mod.batchFetch, 'function', 'export batchFetch'); const calls = []; const fetchMany = async (chunk) => { calls.push(chunk); return chunk.map((id) => ({ id })); }; const out = await mod.batchFetch([1, 2, 3, 4, 5], 2, fetchMany); assert.deepStrictEqual(out, [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }]); assert.deepStrictEqual(calls, [[1, 2], [3, 4], [5]]);" },
        { name: 'one batch in flight at a time', code: "let active = 0; let peak = 0; const fetchMany = async (chunk) => { active += 1; peak = Math.max(peak, active); await Promise.resolve(); active -= 1; return chunk; }; await mod.batchFetch([1, 2, 3, 4, 5, 6], 2, fetchMany); assert.equal(peak, 1);" },
        { name: 'no ids, no calls', code: "let calls = 0; assert.deepStrictEqual(await mod.batchFetch([], 10, async () => { calls += 1; return []; }), []); assert.equal(calls, 0);" },
      ],
      hints: ['Step a for loop by size and slice each chunk.', 'Await inside the loop to keep one batch in flight.'],
      explanation:
        'Batching trades many small round trips for a few large ones: 1,000 ids at a batch size of 100 is 10 calls. Awaiting inside the loop deliberately keeps it sequential, the right choice when the downstream service rate-limits per client. Combine batching with `runLimited` when the downstream can take several batches at once.',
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
    codeEx({
      slug: 'semaphore',
      skills: [SD, 'async-control-flow'],
      title: 'Async semaphore',
      prompt:
        'A semaphore hands out a fixed number of "permits", for example connections. Export `createSemaphore(max)`, which returns `{ acquire, release, inUse }`. `acquire()` returns a promise that resolves right away if fewer than `max` permits are in use. Otherwise it waits in a **first-in, first-out** queue. `release()` gives a permit back: if someone is waiting, the permit passes straight to the longest waiter. `inUse()` returns the number of permits currently held.',
      starter: 'export function createSemaphore(max) {\n  // your code here\n}\n',
      solution: code`
        export function createSemaphore(max) {
          let active = 0;
          const waiting = [];
          return {
            acquire() {
              if (active < max) {
                active += 1;
                return Promise.resolve();
              }
              return new Promise((resolve) => waiting.push(resolve));
            },
            release() {
              const next = waiting.shift();
              if (next) next();
              else active -= 1;
            },
            inUse() {
              return active;
            },
          };
        }
      `,
      tests: [
        { name: 'grants up to max immediately', code: `assert.equal(typeof mod.createSemaphore, 'function', 'export createSemaphore'); const s = mod.createSemaphore(2); await s.acquire(); await s.acquire(); assert.equal(s.inUse(), 2);` },
        { name: 'waits when full, resumes on release', code: `${FLUSH} const s = mod.createSemaphore(1); await s.acquire(); let got = false; s.acquire().then(() => { got = true; }); await flush(); assert.equal(got, false, 'must wait while full'); s.release(); await flush(); assert.equal(got, true); assert.equal(s.inUse(), 1);` },
        { name: 'waiters are served in order', code: `${FLUSH} const s = mod.createSemaphore(1); await s.acquire(); const order = []; s.acquire().then(() => order.push('a')); s.acquire().then(() => order.push('b')); s.release(); await flush(); assert.deepStrictEqual(order, ['a']); s.release(); await flush(); assert.deepStrictEqual(order, ['a', 'b']);` },
        { name: 'release with no waiters frees a permit', code: `const s = mod.createSemaphore(2); await s.acquire(); await s.acquire(); s.release(); assert.equal(s.inUse(), 1); s.release(); assert.equal(s.inUse(), 0);` },
      ],
      hints: ['Keep an active count and an array of resolve functions for waiters.', 'acquire: grant if active < max, otherwise push a resolver.', 'release: hand the permit to the first waiter (active stays the same), or decrement active.'],
      explanation:
        'Storing `resolve` functions turns a promise into a ticket that someone else redeems later, a closure and promise technique from this course. Handing the permit straight to the next waiter keeps the count exact, so no new caller can sneak in between. Connection pools, upload slots and worker limits in real servers are semaphores. `runLimited` is a semaphore specialized to one list.',
    }),
    codeEx({
      slug: 'hedged-request-challenge',
      skills: [SD, 'reliability'],
      title: 'Challenge: hedged requests',
      difficulty: 3,
      prompt: code`
        Tail latency kills user experience: 1 in 100 reads is very slow because some replica is overloaded. A **hedged request** sends a backup copy to the next replica if the current one is slow.

        Export \`hedged(replicas, delayMs, sleep)\`, which returns a promise. \`replicas\` is an array of zero-argument async functions, and \`sleep(ms)\` is an injected timer promise.

        - Call \`replicas[0]\` immediately.
        - Each time you launch replica \`i\`, also start \`sleep(delayMs)\`. When it resolves, if there is still no answer and no newer replica has been launched since, launch the next replica.
        - If a replica **rejects** and every launched replica has now failed, launch the next one immediately (fail over) without waiting for the timer.
        - Resolve with the **first fulfilled** value. After that, never launch another replica.
        - If every replica fails (or there are none), reject with \`new Error('all replicas failed')\`.
      `,
      starter: 'export function hedged(replicas, delayMs, sleep) {\n  // your code here\n}\n',
      solution: code`
        export function hedged(replicas, delayMs, sleep) {
          return new Promise((resolve, reject) => {
            let launched = 0;
            let failed = 0;
            let done = false;

            function launch() {
              if (done || launched >= replicas.length) return;
              const i = launched;
              launched += 1;
              Promise.resolve()
                .then(() => replicas[i]())
                .then(
                  (value) => {
                    if (done) return;
                    done = true;
                    resolve(value);
                  },
                  () => {
                    failed += 1;
                    if (done) return;
                    if (failed === replicas.length) {
                      done = true;
                      reject(new Error('all replicas failed'));
                    } else if (failed === launched) {
                      launch();
                    }
                  }
                );
              if (launched < replicas.length) {
                sleep(delayMs).then(() => {
                  if (!done && launched === i + 1) launch();
                });
              }
            }

            if (replicas.length === 0) reject(new Error('all replicas failed'));
            else launch();
          });
        }
      `,
      tests: [
        { name: 'fast primary: no hedge', code: `assert.equal(typeof mod.hedged, 'function', 'export hedged'); ${NEVER} const calls = []; const out = await mod.hedged([async () => { calls.push(0); return 'a'; }, async () => { calls.push(1); return 'b'; }], 50, never); assert.equal(out, 'a'); assert.deepStrictEqual(calls, [0]);` },
        { name: 'slow primary: hedge wins', code: `const calls = []; const out = await mod.hedged([() => { calls.push(0); return new Promise(() => {}); }, async () => { calls.push(1); return 'b'; }], 50, () => Promise.resolve()); assert.equal(out, 'b'); assert.deepStrictEqual(calls, [0, 1]);` },
        { name: 'failed primary: immediate failover', code: `${NEVER} const out = await mod.hedged([async () => { throw new Error('down'); }, async () => 'b'], 50, never); assert.equal(out, 'b');` },
        { name: 'all fail → error', code: `${NEVER} let calls = 0; const bad = async () => { calls += 1; throw new Error('down'); }; await assert.rejects(mod.hedged([bad, bad, bad], 50, never), /all replicas failed/); assert.equal(calls, 3);` },
        { name: 'no hedge after success', code: `${FLUSH} let fire; const sleep = () => new Promise((r) => { fire = r; }); let backupCalled = false; const out = await mod.hedged([async () => 'a', async () => { backupCalled = true; return 'b'; }], 50, sleep); assert.equal(out, 'a'); fire(); await flush(); assert.equal(backupCalled, false);` },
        { name: 'empty list rejects', code: `${NEVER} await assert.rejects(mod.hedged([], 50, never), /all replicas failed/);` },
        { name: 'sleep gets delayMs; a stale timer does not double-launch', code: `${FLUSH} const delays = []; const timers = []; const sleep = (ms) => { delays.push(ms); return new Promise((r) => timers.push(r)); }; const calls = []; const p = mod.hedged([async () => { calls.push(0); throw new Error('x'); }, () => { calls.push(1); return new Promise(() => {}); }, async () => { calls.push(2); return 'c'; }], 80, sleep); await flush(); assert.deepStrictEqual(calls, [0, 1]); timers[0](); await flush(); assert.deepStrictEqual(calls, [0, 1], 'primary timer is stale after failover'); timers[1](); assert.equal(await p, 'c'); assert.deepStrictEqual(calls, [0, 1, 2]); assert.ok(delays.every((d) => d === 80));` },
      ],
      hints: [
        'Wrap everything in new Promise((resolve, reject) => ...) and keep launched, failed and done as closure variables.',
        'Write a launch() function that starts the next replica, attaches success/failure handlers and arms a sleep timer for that launch.',
        'A timer should only launch if nothing newer was launched since. Compare launched with the index the timer belongs to.',
      ],
      explanation:
        'This combines the course\'s async tools. A manually built promise resolves once, controlled by a `done` flag. Each launch arms its own timer, and comparing `launched` with the timer\'s index makes stale timers harmless. Failure counting turns "all launched have failed" into an immediate failover, and "all replicas failed" into a clean rejection. Hedging after a delay costs little extra load and removes most tail latency. Large systems use the technique for reads where a duplicate request is harmless.',
    }),
    codeEx({
      slug: 'cache-fallback-race',
      reviewOf: 'async-js/patterns/systems-view/hedged-request-challenge',
      skills: [SD, 'reliability'],
      title: 'Fresh data or cached fallback',
      prompt:
        "A product page prefers fresh prices but must render quickly. Export async `freshOrFallback(primary, fallback, ms, sleep)`. Both `primary` and `fallback` are zero-argument async functions. Call `primary()` and race it against `sleep(ms)`. If primary **fulfills** first, return its value and do not call `fallback`. If the timer wins or primary rejects, return `await fallback()`. If the fallback also rejects, that error propagates.",
      starter: 'export async function freshOrFallback(primary, fallback, ms, sleep) {\n  // your code here\n}\n',
      solution: code`
        export async function freshOrFallback(primary, fallback, ms, sleep) {
          const TIMED_OUT = Symbol('timeout');
          try {
            const result = await Promise.race([primary(), sleep(ms).then(() => TIMED_OUT)]);
            if (result !== TIMED_OUT) return result;
          } catch {
            // primary failed: fall through to the fallback
          }
          return fallback();
        }
      `,
      tests: [
        { name: 'fresh value wins', code: `assert.equal(typeof mod.freshOrFallback, 'function', 'export freshOrFallback'); ${NEVER} let fallbackCalls = 0; const out = await mod.freshOrFallback(async () => 'fresh', async () => { fallbackCalls += 1; return 'cached'; }, 100, never); assert.equal(out, 'fresh'); assert.equal(fallbackCalls, 0);` },
        { name: 'slow primary → fallback', code: `const out = await mod.freshOrFallback(() => new Promise(() => {}), async () => 'cached', 100, () => Promise.resolve()); assert.equal(out, 'cached');` },
        { name: 'failed primary → fallback', code: `${NEVER} const out = await mod.freshOrFallback(async () => { throw new Error('500'); }, async () => 'cached', 100, never); assert.equal(out, 'cached');` },
        { name: 'fallback failure propagates', code: `await assert.rejects(mod.freshOrFallback(() => new Promise(() => {}), async () => { throw new Error('cache empty'); }, 100, () => Promise.resolve()), /cache empty/);` },
        { name: 'sleep receives ms', code: `const seen = []; await mod.freshOrFallback(async () => 1, async () => 2, 300, (ms) => { seen.push(ms); return new Promise(() => {}); }); assert.deepStrictEqual(seen, [300]);` },
      ],
      hints: ['Race primary() against a sleep that resolves to a unique marker value.', 'Use try/catch so a rejected primary also leads to the fallback.'],
      explanation:
        'Like a hedged request, this races a primary against a timer, but the backup is a different kind of source: a cache instead of another replica. A unique marker (a Symbol) tells "the timer won" apart from any real value, even `undefined`. Treating both slowness and failure as reasons to degrade keeps the page fast and available, and it trades freshness for availability on purpose.',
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
