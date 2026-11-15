import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, variants, code } from '../_lib.mjs';
import { suiteEx } from './_suite.mjs';

// ---------- Lesson: systems-view ----------
// Dependencies, clocks, load tests, and canaries are SIMULATED in plain JS:
// fake clocks instead of real timers, recorded results instead of real traffic.

const ID = 'testing-quality/quality-judgment/systems-view';

// A tiny fake clock used inside TEST code (not shown to learners as a solution).
const TEST_CLOCK = `
  function makeTestClock() {
    let t = 0, seq = 0;
    const timers = new Map();
    return {
      now: () => t,
      setTimeout(fn, ms) { const id = ++seq; timers.set(id, { at: t + ms, fn }); return id; },
      clearTimeout(id) { timers.delete(id); },
      pending: () => timers.size,
      advance(ms) {
        t += ms;
        for (const [id, tm] of [...timers].sort((a, b) => a[1].at - b[1].at || a[0] - b[0])) {
          if (tm.at <= t && timers.has(id)) { timers.delete(id); tm.fn(); }
        }
      },
    };
  }
`;

// ----- circuit-breaker candidates for the d3 test-writing challenge -----
// opts flip one behavior each to create a meaningful defect.
const breakerSrc = (o = {}) => `function createBreaker({ threshold, cooldownMs, now }) {
  let state = 'closed', failures = 0, openedAt = 0;
  const refresh = () => {
    if (state === 'open' && now() - openedAt ${o.strictCooldown ? '>' : '>='} cooldownMs) state = 'half-open';
  };
  return {
    state() { refresh(); return state; },
    canRequest() { refresh(); return state !== 'open'; },
    record(ok) {
      refresh();
      if (state === 'open') return;
      if (state === 'half-open') {
        if (ok) { state = 'closed'; ${o.halfOpenNoReset ? '' : 'failures = 0;'} }
        else { ${o.halfOpenStays ? '' : "state = 'open'; openedAt = now();"} }
        return;
      }
      if (ok) { ${o.noReset ? '' : 'failures = 0;'} return; }
      failures++;
      if (${o.neverOpens ? 'false' : o.offByOne ? 'failures > threshold' : 'failures >= threshold'}) { state = 'open'; openedAt = now(); }
    },
  };
}`;
const breakerSrcAlt = `function createBreaker(opts) {
  const s = { mode: 'closed', fails: 0, since: 0 };
  function tick() {
    if (s.mode === 'open' && opts.now() >= s.since + opts.cooldownMs) s.mode = 'half-open';
    return s.mode;
  }
  function trip() { s.mode = 'open'; s.since = opts.now(); s.fails = 0; }
  return {
    state: () => tick(),
    canRequest: () => tick() !== 'open',
    record(ok) {
      const m = tick();
      if (m === 'open') return;
      if (m === 'half-open') { if (ok) { s.mode = 'closed'; s.fails = 0; } else trip(); return; }
      if (ok) s.fails = 0;
      else if (++s.fails >= opts.threshold) trip();
    },
  };
}`;

const BREAKER_CONTRACT = code`
  Candidate signature: createBreaker({ threshold, cooldownMs, now }) returns { state(), canRequest(), record(ok) }.
  now is an injected clock function returning milliseconds, so your suite controls time with a variable.

  - Starts 'closed'. canRequest() is true in 'closed' and 'half-open', and false in 'open'.
  - In 'closed': record(true) resets the consecutive-failure count to 0. record(false) adds one failure, and when
    the count reaches threshold (>=) the breaker becomes 'open' and remembers openedAt = now().
  - In 'open': record() is ignored. Once now() - openedAt >= cooldownMs, state() reports 'half-open' (checked
    lazily whenever any method is called).
  - In 'half-open' (one trial request): record(true) closes the breaker and resets the failure count to 0.
    record(false) re-opens it with openedAt = now().
`;

const systemsLesson = lesson(
  'systems-view',
  'Systems view: testing and quality at scale',
  `
## Testing the parts of a system that fail

On one machine, the tests in this course check that a function returns the right value. In a distributed system, the interesting bugs live in the *gaps*: a dependency that times out, a retry that hammers a struggling service, a provider that renames a field, a release that is fine at 10 requests per second and slow at 10,000. The good news is that all of these can be tested with the tools you already have. (This lesson **simulates** those systems with fake clocks, fake dependencies and recorded results. Real load tests and canaries run against real infrastructure, but their pass/fail logic is exactly this code.)

- **Time.** In *Injecting clocks and loggers* you passed \`now\` into \`isExpired\` instead of calling \`Date.now()\`. Retries, timeouts and circuit breakers are all time-dependent, so they need a **fake clock** that the test advances by hand. A 30-second timeout is then tested in microseconds, at the exact boundary.
- **Faults.** A fake dependency that fails the first N calls (fault injection) turns "what if the payment provider is down?" into an ordinary assertion.
- **Contracts.** Two services agree on a response shape. A **contract test** checks the provider's real response against the fields the consumer actually reads. It catches the renamed field that mocks hide.
- **Load and release checks.** A load test or canary produces a list of results. Turning those into a verdict (p95 under the SLO, error rate under budget) is a pure function you can unit test like the cart calculator.

### Worked example: a timeout tested with a fake clock

~~~js
function withTimeout(promise, ms, clock) {
  return new Promise((resolve, reject) => {
    const id = clock.setTimeout(() => reject(new Error('timeout')), ms); // 1
    promise.then(
      (v) => { clock.clearTimeout(id); resolve(v); },                   // 2
      (e) => { clock.clearTimeout(id); reject(e); },
    );
  });
}
// test:
const clock = makeFakeClock();
const p = withTimeout(new Promise(() => {}), 1000, clock); // never settles
clock.advance(999);   // nothing yet
clock.advance(1);     // timer fires at exactly 1000
await assert.rejects(p, /timeout/);
~~~

Line 1 schedules the timeout through the **injected** clock instead of the global \`setTimeout\`, which is what lets the test control it. Line 2 clears the timer when the real work wins, so no stray timer fires later. The test then stands exactly on the boundary (999 versus 1000) without sleeping at all. With real timers this test would take a second and could still flake under CI load.

### Common mistakes

- Testing retries and timeouts with real \`setTimeout\` sleeps: slow suites that flake when CI is busy.
- Mocking a dependency to always succeed, so the failure paths (the ones that page someone at 3 a.m.) are never run.
- Reporting average latency from a load test. One user in a hundred waiting 5 seconds disappears into the mean; use percentiles.
- Retrying a flaky test until it passes. That hides real race conditions instead of fixing the hidden input.
`,
  [
    quiz({
      slug: 'quiz-fake-clock-why',
      prompt:
        'A retry policy waits 1s, 2s, then 4s between attempts. Why should its tests use an injected fake clock or sleep function instead of real timers?',
      options: [
        'The test runs in milliseconds, hits exact boundaries, and cannot flake when the CI machine is slow',
        'Real timers are not allowed in Node',
        'Fake clocks make the production code faster',
        'There is no benefit; real sleeps are more realistic',
      ],
      answer: 0,
      skills: ['testing', 'reliability'],
      hints: ['How long would the real-timer test take, and what happens when the machine is busy?'],
      explanation:
        'With real timers, each test waits 7 seconds and checks timing only approximately, which is the "widened sleep" smell from *Coverage myths, flaky tests & test smells*. With an injected clock the test advances time by exact amounts, asserts each scheduled delay, and finishes instantly. It is the same injection used for `isExpired`, applied to reliability code.',
    }),
    quiz({
      slug: 'quiz-contract-vs-mock',
      prompt:
        'The orders service is unit-tested against a mock of the users API that returns `{ id, email }`. The users team renames `email` to `primaryEmail`. Every test stays green and production breaks. Which test would have caught it?',
      options: [
        'A contract test that checks the real users API response against the fields the orders service reads',
        'More unit tests against the same mock',
        'A higher coverage target',
        'A snapshot of the orders service HTML',
      ],
      answer: 0,
      skills: ['testing', 'system-design'],
      hints: ['The mock encodes an assumption. What checks whether the assumption still holds?'],
      explanation:
        'A mock is a frozen copy of what the consumer *believes* the provider returns. A contract test runs the consumer\'s expectations (field names and types) against the provider itself, typically in the provider\'s CI, so the rename fails a build before it reaches production. Unit tests and mocks remain useful, but they cannot detect drift between two services.',
    }),
    quiz({
      slug: 'quiz-load-average',
      prompt:
        'A load test reports average latency 120ms. The SLO is "95% of requests under 300ms". What should the verdict be based on?',
      options: [
        'The p95 latency: the value 95% of requests are at or below. The average can look fine while 10% of users wait seconds.',
        'The average, since it includes every request',
        'The fastest request',
        'The total number of requests sent',
      ],
      answer: 0,
      skills: ['testing', 'observability'],
      hints: ['Picture 90 requests at 50ms and 10 at 800ms. What is the average?'],
      explanation:
        'Averages hide tails: 90 requests at 50ms plus 10 at 800ms average 125ms, yet 10% of users waited 800ms and the SLO is broken. An SLO is stated as a percentile, so the load-test assertion must compute that percentile. Testing the right statistic matters as much as testing the right function.',
    }),
    quiz({
      slug: 'quiz-flaky-quarantine',
      prompt:
        'A team auto-retries every failed test up to 3 times and reports green if any attempt passes. What is the main risk?',
      options: [
        'Real intermittent bugs (races, timeouts, ordering) are hidden instead of investigated, and they reach production',
        'The suite gets faster',
        'Coverage goes down',
        'There is no risk; flaky tests are always test bugs',
      ],
      answer: 0,
      skills: ['testing'],
      hints: ['Is a test that fails 1 time in 10 always wrong about the code?'],
      explanation:
        'Some flaky tests are flaky because the code really is racy, and production traffic will find that race far more often than CI. Blanket retries turn a useful signal into noise. Better: detect flaky tests from run history, quarantine them visibly with an owner, and fix the hidden input (clock, randomness, shared state).',
    }),
    outputEx({
      slug: 'output-fake-clock',
      code: code`
        let t = 0;
        const timers = [];
        const clock = {
          setTimeout: (fn, ms) => timers.push({ at: t + ms, fn }),
          advance(ms) {
            t += ms;
            for (const tm of timers.filter((x) => x.at <= t).sort((a, b) => a.at - b.at)) {
              timers.splice(timers.indexOf(tm), 1);
              tm.fn();
            }
          },
        };
        clock.setTimeout(() => console.log('retry #2 at', t), 200);
        clock.setTimeout(() => console.log('retry #1 at', t), 100);
        clock.setTimeout(() => console.log('timeout at', t), 1000);
        clock.advance(150);
        clock.advance(100);
        console.log('pending', timers.length);
      `,
      skills: ['testing', 'reliability'],
      hints: ['After advance(150), t is 150. Which timers are due? After advance(100), t is 250.'],
      explanation:
        'The first advance moves time to 150, so only the 100ms timer is due, and it prints with t = 150 (this simple fake reports the time it advanced to, not the exact due time). The second advance reaches 250, firing the 200ms timer. The 1000ms timeout is still pending. The test controls exactly which timers have fired, which is impossible with real timers.',
    }),
    outputEx({
      slug: 'output-percentile-vs-mean',
      code: code`
        const ms = [40, 45, 50, 50, 55, 60, 60, 65, 70, 900];
        const mean = ms.reduce((a, b) => a + b, 0) / ms.length;
        const sorted = [...ms].sort((a, b) => a - b);
        const pct = (p) => sorted[Math.ceil((p / 100) * sorted.length) - 1];
        console.log('mean', mean);
        console.log('p50', pct(50), 'p90', pct(90), 'p99', pct(99));
      `,
      skills: ['observability'],
      hints: ['Nearest rank: p90 of 10 samples is the 9th smallest. p99 rounds up to the 10th.'],
      explanation:
        'One slow request drags the mean to 139.5, above every value except the outlier, so the mean describes no real request. The nearest-rank percentiles tell the true story: the median is 55, p90 is 70, and p99 is the 900ms outlier. Load-test verdicts use percentiles for this reason.',
    }),
    codeEx({
      slug: 'fake-clock',
      title: 'Build a fake clock',
      difficulty: 2,
      skills: ['testing', 'reliability'],
      prompt: code`
        Export createFakeClock() returning { now(), setTimeout(fn, ms), clearTimeout(id), advance(ms) }:

        - now() starts at 0.
        - setTimeout schedules fn to run at now() + ms and returns a numeric id. clearTimeout(id) cancels it.
        - advance(ms) moves time forward by ms, running every timer that becomes due, in order of due time
          (ties: the one scheduled first runs first). Before each timer runs, now() must equal that timer's due time.
          Timers scheduled by a running timer also run if they fall inside the advanced window.
          After advance returns, now() equals the old time + ms.

        This is the test double that makes retry and timeout code testable without real waiting.
      `,
      starter: code`
        export function createFakeClock() {
          // keep t, a timer list, and an id counter
        }
      `,
      solution: code`
        export function createFakeClock() {
          let t = 0;
          let seq = 0;
          const timers = new Map();
          return {
            now: () => t,
            setTimeout(fn, ms) {
              const id = ++seq;
              timers.set(id, { at: t + ms, fn, id });
              return id;
            },
            clearTimeout(id) {
              timers.delete(id);
            },
            advance(ms) {
              const end = t + ms;
              for (;;) {
                let next = null;
                for (const tm of timers.values()) {
                  if (tm.at <= end && (!next || tm.at < next.at || (tm.at === next.at && tm.id < next.id))) next = tm;
                }
                if (!next) break;
                timers.delete(next.id);
                t = next.at;
                next.fn();
              }
              t = end;
            },
          };
        }
      `,
      tests: [
        {
          name: 'timers fire in due order with now() at their due time',
          code: `
            assert.equal(typeof mod.createFakeClock, 'function', 'export a function named createFakeClock');
            const c = mod.createFakeClock();
            const log = [];
            c.setTimeout(() => log.push('b@' + c.now()), 200);
            c.setTimeout(() => log.push('a@' + c.now()), 100);
            c.advance(250);
            assert.deepStrictEqual(log, ['a@100', 'b@200']);
            assert.equal(c.now(), 250);
          `,
        },
        {
          name: 'nothing fires before its due time; boundary is inclusive',
          code: `
            assert.equal(typeof mod.createFakeClock, 'function', 'export a function named createFakeClock');
            const c = mod.createFakeClock();
            let fired = 0;
            c.setTimeout(() => fired++, 1000);
            c.advance(999);
            assert.equal(fired, 0);
            c.advance(1);
            assert.equal(fired, 1);
            c.advance(5000);
            assert.equal(fired, 1, 'a timer fires only once');
          `,
        },
        {
          name: 'clearTimeout cancels, and ties run in scheduling order',
          code: `
            assert.equal(typeof mod.createFakeClock, 'function', 'export a function named createFakeClock');
            const c = mod.createFakeClock();
            const log = [];
            const id = c.setTimeout(() => log.push('cancelled'), 50);
            c.setTimeout(() => log.push('first'), 50);
            c.setTimeout(() => log.push('second'), 50);
            c.clearTimeout(id);
            c.advance(50);
            assert.deepStrictEqual(log, ['first', 'second']);
          `,
        },
        {
          name: 'timers scheduled by a timer run inside the same advance',
          code: `
            assert.equal(typeof mod.createFakeClock, 'function', 'export a function named createFakeClock');
            const c = mod.createFakeClock();
            const log = [];
            c.setTimeout(() => {
              log.push('retry1@' + c.now());
              c.setTimeout(() => log.push('retry2@' + c.now()), 200);
            }, 100);
            c.advance(250);
            assert.deepStrictEqual(log, ['retry1@100']);
            c.advance(50);
            assert.deepStrictEqual(log, ['retry1@100', 'retry2@300']);
          `,
        },
      ],
      hints: [
        'Store timers with their due time and id. advance computes end = now + ms.',
        'Loop: find the earliest due timer with at <= end (ties by id), remove it, set t to its due time, run it. Stop when none is due.',
        'Searching again after each run is what picks up timers scheduled during the advance.',
      ],
      explanation:
        'A fake clock is a priority queue of callbacks keyed by due time. Setting `t` to each timer\'s due time before running it means code that reads `now()` inside a callback sees realistic timestamps (retry 2 scheduled at 100 + 200 fires at 300). Re-scanning after every callback handles timers scheduled during the advance, which is exactly what retry loops do. Libraries like Sinon\'s fake timers work this way.',
    }),
    ...variants(
      [
        {
          slug: 'percentile-nearest-rank',
          title: 'Nearest-rank percentile',
          fn: 'percentile',
          prompt:
            'Export `percentile(samples, p)` using the nearest-rank method: sort a copy ascending, rank = `Math.ceil(p / 100 * n)`, and return the value at index `rank - 1` (use rank 1 when p is 0). Return `null` for an empty array. Do not mutate the input.',
          starter: 'export function percentile(samples, p) {\n  // sort a copy numerically, compute the rank, return the value\n}\n',
          solution: code`
            export function percentile(samples, p) {
              if (samples.length === 0) return null;
              const sorted = [...samples].sort((a, b) => a - b);
              const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
              return sorted[rank - 1];
            }
          `,
          cases: [
            { args: [[40, 45, 50, 50, 55, 60, 60, 65, 70, 900], 90], expect: 70 },
            { args: [[40, 45, 50, 50, 55, 60, 60, 65, 70, 900], 99], expect: 900 },
            { args: [[300, 100, 200], 50], expect: 200 },
            { args: [[5, 1], 0], expect: 1 },
            { args: [[7], 95], expect: 7 },
            { args: [[], 50], expect: null },
            { args: [[10, 9, 100], 100], expect: 100 },
          ],
          hint: 'Use a numeric comparator. A default sort would put 100 before 9. Clamp the rank to at least 1.',
          why: 'Nearest rank always returns a real observed sample, which makes load-test assertions easy to explain ("the 95th-percentile request took 70ms"). The empty case returns null instead of crashing or inventing a number, so a load test that sent no traffic cannot accidentally pass. The numeric comparator matters for the same reason it did in the sorting lessons.',
          skills: ['observability'],
        },
        {
          slug: 'load-report',
          title: 'Load-test verdict against an SLO',
          fn: 'loadReport',
          prompt:
            'Export `loadReport(results, slo)`. `results` is an array of `{ ms, ok }` from a simulated load test, and `slo` is `{ p95Ms, maxErrorRate }`. Return `{ count, errorRate, p95, pass }`: `errorRate` = failed / count, `p95` = nearest-rank 95th percentile of all `ms` values, and `pass` = `p95 <= slo.p95Ms && errorRate <= slo.maxErrorRate`. With no results return `{ count: 0, errorRate: 0, p95: null, pass: false }`: no traffic is not a pass.',
          starter: 'export function loadReport(results, slo) {\n  // count, error rate, nearest-rank p95, verdict\n}\n',
          solution: code`
            export function loadReport(results, slo) {
              const count = results.length;
              if (count === 0) return { count: 0, errorRate: 0, p95: null, pass: false };
              const errorRate = results.filter((r) => !r.ok).length / count;
              const sorted = results.map((r) => r.ms).sort((a, b) => a - b);
              const p95 = sorted[Math.max(1, Math.ceil(0.95 * count)) - 1];
              return { count, errorRate, p95, pass: p95 <= slo.p95Ms && errorRate <= slo.maxErrorRate };
            }
          `,
          cases: [
            {
              args: [[{ ms: 100, ok: true }, { ms: 120, ok: true }, { ms: 90, ok: false }, { ms: 110, ok: true }], { p95Ms: 150, maxErrorRate: 0.3 }],
              expect: { count: 4, errorRate: 0.25, p95: 120, pass: true },
            },
            {
              args: [[{ ms: 100, ok: true }, { ms: 400, ok: true }], { p95Ms: 300, maxErrorRate: 0 }],
              expect: { count: 2, errorRate: 0, p95: 400, pass: false },
            },
            {
              args: [[{ ms: 10, ok: false }, { ms: 10, ok: true }], { p95Ms: 300, maxErrorRate: 0.1 }],
              expect: { count: 2, errorRate: 0.5, p95: 10, pass: false },
            },
            { args: [[], { p95Ms: 300, maxErrorRate: 0.1 }], expect: { count: 0, errorRate: 0, p95: null, pass: false } },
            {
              args: [[{ ms: 300, ok: true }], { p95Ms: 300, maxErrorRate: 0 }],
              expect: { count: 1, errorRate: 0, p95: 300, pass: true },
            },
          ],
          hint: 'Reuse the nearest-rank percentile. Both thresholds are inclusive (<=).',
          why: 'This is the assertion at the end of every load test, and it is a pure function, so it gets ordinary table tests. Two choices are deliberate: both SLO limits are inclusive (a p95 of exactly 300 meets "under 300ms or equal"), and an empty run fails, because a misconfigured load generator that sent nothing must never turn the pipeline green.',
          skills: ['testing', 'observability'],
        },
        {
          slug: 'check-contract',
          title: 'Consumer contract check',
          fn: 'checkContract',
          prompt:
            "Export `checkContract(contract, response)`. `contract` maps each field the CONSUMER reads to a type: `'string'`, `'number'`, `'boolean'`, `'array'` or `'object'` (`'object'` means a non-null, non-array object). Return a sorted array of violations: `'missing:<field>'` when the field is undefined in the response, `'type:<field>'` when it is present with the wrong type. Extra response fields are fine (the consumer ignores them).",
          starter: 'export function checkContract(contract, response) {\n  // for each contract field: missing? wrong type? collect, sort\n}\n',
          solution: code`
            function typeOf(v) {
              if (Array.isArray(v)) return 'array';
              if (v === null) return 'null';
              return typeof v;
            }
            export function checkContract(contract, response) {
              const out = [];
              for (const [field, type] of Object.entries(contract)) {
                if (response[field] === undefined) out.push('missing:' + field);
                else if (typeOf(response[field]) !== type) out.push('type:' + field);
              }
              return out.sort();
            }
          `,
          cases: [
            { args: [{ id: 'number', email: 'string' }, { id: 1, email: 'a@x.io', extra: true }], expect: [] },
            { args: [{ id: 'number', email: 'string' }, { id: 1, primaryEmail: 'a@x.io' }], expect: ['missing:email'] },
            { args: [{ id: 'number', tags: 'array', meta: 'object' }, { id: '1', tags: {}, meta: null }], expect: ['type:id', 'type:meta', 'type:tags'] },
            { args: [{ active: 'boolean', meta: 'object' }, { active: false, meta: {} }], expect: [] },
          ],
          hint: '`typeof` says "object" for arrays and null, so check those two first.',
          why: 'This is the core of consumer-driven contract testing: the consumer publishes the fields and types it depends on, and the provider\'s build checks real responses against them. Ignoring extra fields lets the provider add things freely (the tolerant-reader rule), while a rename like `email` to `primaryEmail` fails loudly. Treating null and arrays separately avoids the classic `typeof` traps.',
          skills: ['testing', 'system-design'],
        },
        {
          slug: 'flaky-tests',
          title: 'Detect flaky tests from CI history',
          fn: 'flakyTests',
          prompt:
            "Export `flakyTests(runs)`. Each run is an object mapping test name to `'pass'` or `'fail'`, all on the SAME commit. Return the sorted names of tests that passed in at least one run and failed in at least one other. Tests that always fail are broken, not flaky, and are not included.",
          starter: 'export function flakyTests(runs) {\n  // track which outcomes each test has had\n}\n',
          solution: code`
            export function flakyTests(runs) {
              const seen = new Map();
              for (const run of runs) {
                for (const [name, result] of Object.entries(run)) {
                  if (!seen.has(name)) seen.set(name, new Set());
                  seen.get(name).add(result);
                }
              }
              return [...seen].filter(([, s]) => s.has('pass') && s.has('fail')).map(([n]) => n).sort();
            }
          `,
          cases: [
            { args: [[{ a: 'pass', b: 'fail', c: 'pass' }, { a: 'pass', b: 'fail', c: 'fail' }, { a: 'fail', b: 'fail', c: 'pass' }]], expect: ['a', 'c'] },
            { args: [[{ x: 'pass' }, { x: 'pass' }]], expect: [] },
            { args: [[{ x: 'pass' }, { y: 'fail' }, { x: 'fail', y: 'pass' }]], expect: ['x', 'y'] },
            { args: [[]], expect: [] },
          ],
          hint: 'Keep a Map from test name to a Set of outcomes. Flaky means the set has both values.',
          why: 'On a fixed commit the code did not change, so a test with both outcomes depends on something hidden: time, randomness, ordering, or a real race. Finding these from history lets a team quarantine and fix them on purpose, instead of letting automatic retries hide them. Always-failing tests are excluded because they are a different problem with a different owner.',
          skills: ['testing'],
        },
        {
          slug: 'canary-verdict',
          title: 'Canary release verdict',
          fn: 'canaryVerdict',
          prompt:
            "A new release gets a small share of traffic (the canary) next to the old release (the baseline). Export `canaryVerdict(baseline, canary, limits)`, where each side is `{ requests, errors, p95 }` and `limits` is `{ minRequests, maxErrorDelta, maxLatencyRatio }`. Rules, in order: if `canary.requests < limits.minRequests` return `'wait'`. If the canary error rate minus the baseline error rate is greater than `maxErrorDelta`, return `'rollback'`. If `canary.p95 > baseline.p95 * maxLatencyRatio`, return `'rollback'`. Otherwise return `'promote'`.",
          starter: 'export function canaryVerdict(baseline, canary, limits) {\n  // enough data? error regression? latency regression? else promote\n}\n',
          solution: code`
            export function canaryVerdict(baseline, canary, limits) {
              if (canary.requests < limits.minRequests) return 'wait';
              const rate = (s) => (s.requests === 0 ? 0 : s.errors / s.requests);
              if (rate(canary) - rate(baseline) > limits.maxErrorDelta) return 'rollback';
              if (canary.p95 > baseline.p95 * limits.maxLatencyRatio) return 'rollback';
              return 'promote';
            }
          `,
          cases: [
            { args: [{ requests: 10000, errors: 10, p95: 200 }, { requests: 50, errors: 0, p95: 150 }, { minRequests: 100, maxErrorDelta: 0.01, maxLatencyRatio: 1.2 }], expect: 'wait' },
            { args: [{ requests: 10000, errors: 10, p95: 200 }, { requests: 500, errors: 10, p95: 190 }, { minRequests: 100, maxErrorDelta: 0.01, maxLatencyRatio: 1.2 }], expect: 'rollback' },
            { args: [{ requests: 10000, errors: 10, p95: 200 }, { requests: 500, errors: 1, p95: 260 }, { minRequests: 100, maxErrorDelta: 0.01, maxLatencyRatio: 1.2 }], expect: 'rollback' },
            { args: [{ requests: 10000, errors: 10, p95: 200 }, { requests: 500, errors: 1, p95: 240 }, { minRequests: 100, maxErrorDelta: 0.01, maxLatencyRatio: 1.2 }], expect: 'promote' },
            { args: [{ requests: 0, errors: 0, p95: 100 }, { requests: 100, errors: 0, p95: 100 }, { minRequests: 100, maxErrorDelta: 0, maxLatencyRatio: 1 }], expect: 'promote' },
          ],
          hint: 'Check the request count first: a verdict on 50 requests is noise. Guard against dividing by zero requests.', hint2: "Compute each side's error rate as `errors / requests` (0 when there are no requests) then roll back when the canary rate exceeds the baseline rate by more than `maxErrorDelta`, or when `canary.p95 > baseline.p95 * maxLatencyRatio`.",
          why: 'A canary is a test that runs in production with real traffic. Its verdict compares the new release to the old one under the same conditions, rather than to a fixed number. Waiting for enough requests avoids promoting on luck. The boundary case (p95 of exactly 240 with ratio 1.2) promotes because the rule is strictly greater-than. Writing this as a pure function means the release gate itself can be unit tested.',
          skills: ['system-design', 'reliability'],
        },
        {
          slug: 'latency-histogram',
          title: 'Cumulative latency buckets',
          fn: 'latencyHistogram',
          prompt:
            "Metrics systems such as Prometheus record latency as cumulative buckets instead of keeping every sample. Export `latencyHistogram(samples, bounds)` where `bounds` is an ascending array of upper limits. Return an array of `[label, count]` pairs: one per bound with label `String(bound)` and the count of samples `<=` that bound, then a final `['+Inf', samples.length]`.",
          starter: 'export function latencyHistogram(samples, bounds) {\n  // each bucket counts samples <= its bound; finish with +Inf\n}\n',
          solution: code`
            export function latencyHistogram(samples, bounds) {
              const out = bounds.map((b) => [String(b), samples.filter((s) => s <= b).length]);
              out.push(['+Inf', samples.length]);
              return out;
            }
          `,
          cases: [
            { args: [[20, 80, 120, 300, 50], [50, 100, 250]], expect: [['50', 2], ['100', 3], ['250', 4], ['+Inf', 5]] },
            { args: [[], [10]], expect: [['10', 0], ['+Inf', 0]] },
            { args: [[100, 100], [100]], expect: [['100', 2], ['+Inf', 2]] },
            { args: [[1, 2, 3], []], expect: [['+Inf', 3]] },
          ],
          hint: 'Cumulative means each bucket includes everything below it, so it is "count <= bound", not "count between bounds".', hint2: "For each bound, count `samples.filter((s) => s <= bound).length`; the final catch-all bucket counts every sample.",
          why: 'Cumulative buckets are why a metrics system can merge histograms from 200 servers by adding counts, and still estimate p95 afterwards. Keeping every raw sample would be impossible at that scale. Bounds are inclusive (`<=`), which the third case pins down. A test for monitoring code needs exact boundary cases just like product code.',
          skills: ['observability'],
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: p.prompt,
          fn: p.fn,
          difficulty: 2,
          starter: p.starter,
          solution: p.solution,
          cases: p.cases,
          hints: [p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
          skills: p.skills,
        })
    ),
    codeEx({
      slug: 'failing-dependency',
      title: 'Fault injection: a dependency that fails first',
      difficulty: 2,
      skills: ['testing', 'reliability'],
      prompt: code`
        To test failure paths you need a dependency that fails on demand. Export failingDependency(failures, value)
        returning { call, calls }:

        - call() is async. The first \`failures\` calls reject with an Error whose message is 'unavailable'.
          Every later call resolves to \`value\`.
        - calls() returns how many times call() has been invoked so far.

        This is the fake from *Injecting clocks and loggers*, extended to simulate an outage that recovers.
      `,
      starter: code`
        export function failingDependency(failures, value) {
          // count calls in a closure; reject while count <= failures
        }
      `,
      solution: code`
        export function failingDependency(failures, value) {
          let n = 0;
          return {
            async call() {
              n++;
              if (n <= failures) throw new Error('unavailable');
              return value;
            },
            calls: () => n,
          };
        }
      `,
      tests: [
        {
          name: 'fails exactly `failures` times, then succeeds',
          code: `
            assert.equal(typeof mod.failingDependency, 'function', 'export a function named failingDependency');
            const dep = mod.failingDependency(2, 'ok');
            await assert.rejects(dep.call(), { message: 'unavailable' });
            await assert.rejects(dep.call(), { message: 'unavailable' });
            assert.equal(await dep.call(), 'ok');
            assert.equal(await dep.call(), 'ok');
            assert.equal(dep.calls(), 4);
          `,
        },
        {
          name: 'zero failures succeeds immediately',
          code: `
            assert.equal(typeof mod.failingDependency, 'function', 'export a function named failingDependency');
            const dep = mod.failingDependency(0, 42);
            assert.equal(await dep.call(), 42);
            assert.equal(dep.calls(), 1);
          `,
        },
        {
          name: 'call() returns a promise even when failing (no synchronous throw)',
          code: `
            assert.equal(typeof mod.failingDependency, 'function', 'export a function named failingDependency');
            const dep = mod.failingDependency(1, 'x');
            const p = dep.call();
            assert.ok(p instanceof Promise, 'call() must return a promise');
            await assert.rejects(p, { message: 'unavailable' });
            assert.equal(dep.calls(), 1);
          `,
        },
      ],
      hints: ['A closure variable counts calls.', 'An async function turns `throw` into a rejected promise, which is what real network clients do.'],
      explanation:
        'Fault injection makes "the provider is down for two calls and then recovers" a reproducible input. The call counter is the observable that retry tests assert on: a retry policy with 3 attempts should make exactly 3 calls, not 4. Making call() async matters, because real clients fail by rejecting, and code that only handles synchronous throws would pass a sync fake and break in production.',
    }),
    codeEx({
      slug: 'retry-with-backoff',
      title: 'Retry with backoff and an injected sleep',
      difficulty: 2,
      skills: ['testing', 'reliability'],
      prompt: code`
        Export async retryWithBackoff(fn, { retries, baseMs, sleep }):

        - Call \`await fn()\`. If it resolves, return its value.
        - If it rejects and retries remain, \`await sleep(baseMs * 2 ** attempt)\` (attempt is 0 for the first
          retry, 1 for the second, ...) and call fn again.
        - \`retries\` is the number of RETRIES, so fn runs at most retries + 1 times. When all attempts fail,
          reject with the LAST error.
        - Never call setTimeout yourself. Waiting goes through the injected \`sleep(ms)\`, which returns a promise,
          so tests can record the delays and skip real waiting. The schedule matches retryDelays from
          *Injecting clocks and loggers*.
      `,
      starter: code`
        export async function retryWithBackoff(fn, { retries, baseMs, sleep }) {
          // loop over attempts; sleep between failures; rethrow the last error
        }
      `,
      solution: code`
        export async function retryWithBackoff(fn, { retries, baseMs, sleep }) {
          let lastError;
          for (let attempt = 0; attempt <= retries; attempt++) {
            try {
              return await fn();
            } catch (err) {
              lastError = err;
              if (attempt < retries) await sleep(baseMs * 2 ** attempt);
            }
          }
          throw lastError;
        }
      `,
      tests: [
        {
          name: 'recovers after two failures with delays 100, 200',
          code: `
            assert.equal(typeof mod.retryWithBackoff, 'function', 'export a function named retryWithBackoff');
            let n = 0;
            const fn = async () => { n++; if (n <= 2) throw new Error('down ' + n); return 'ok'; };
            const delays = [];
            const sleep = async (ms) => { delays.push(ms); };
            assert.equal(await mod.retryWithBackoff(fn, { retries: 3, baseMs: 100, sleep }), 'ok');
            assert.deepStrictEqual(delays, [100, 200]);
            assert.equal(n, 3);
          `,
        },
        {
          name: 'gives up after retries + 1 attempts and rejects with the last error',
          code: `
            assert.equal(typeof mod.retryWithBackoff, 'function', 'export a function named retryWithBackoff');
            let n = 0;
            const fn = async () => { n++; throw new Error('fail ' + n); };
            const delays = [];
            await assert.rejects(
              mod.retryWithBackoff(fn, { retries: 2, baseMs: 50, sleep: async (ms) => { delays.push(ms); } }),
              { message: 'fail 3' },
            );
            assert.equal(n, 3);
            assert.deepStrictEqual(delays, [50, 100], 'no sleep after the final failure');
          `,
        },
        {
          name: 'success on the first call never sleeps',
          code: `
            assert.equal(typeof mod.retryWithBackoff, 'function', 'export a function named retryWithBackoff');
            const delays = [];
            const v = await mod.retryWithBackoff(async () => 7, { retries: 5, baseMs: 10, sleep: async (ms) => { delays.push(ms); } });
            assert.equal(v, 7);
            assert.deepStrictEqual(delays, []);
          `,
        },
        {
          name: 'retries: 0 means exactly one attempt',
          code: `
            assert.equal(typeof mod.retryWithBackoff, 'function', 'export a function named retryWithBackoff');
            let n = 0;
            await assert.rejects(
              mod.retryWithBackoff(async () => { n++; throw new Error('x'); }, { retries: 0, baseMs: 10, sleep: async () => {} }),
              { message: 'x' },
            );
            assert.equal(n, 1);
          `,
        },
      ],
      hints: [
        'Loop attempt from 0 to retries inclusive, with try { return await fn() } inside.',
        'Sleep only when another attempt follows. The final failure rethrows without waiting.',
      ],
      explanation:
        'Because sleep is injected, the test records the exact delay schedule (100, 200) and runs instantly: the fake-clock idea applied to async code. The tests pin the details that cause outages: retries + 1 total attempts (not retries), no pointless sleep after the last failure, and the LAST error surfaced so logs show the current problem. Production versions add jitter through an injected random source so a fleet of clients does not retry in lockstep.',
    }),
    codeEx({
      slug: 'with-timeout',
      title: 'Timeout with an injected clock',
      difficulty: 2,
      skills: ['testing', 'reliability'],
      prompt: code`
        Export withTimeout(promise, ms, clock), where clock has setTimeout(fn, ms) returning an id and
        clearTimeout(id), like the fake clock you built. Return a promise that:

        - settles like \`promise\` (same value or same error) if it settles first, and then clears the timer;
        - rejects with an Error whose message is 'timeout' if the clock's timer fires first.

        Use only the injected clock, never the global setTimeout. The tests drive time by hand.
      `,
      starter: code`
        export function withTimeout(promise, ms, clock) {
          // race the promise against clock.setTimeout; clear the timer when the promise wins
        }
      `,
      solution: code`
        export function withTimeout(promise, ms, clock) {
          return new Promise((resolve, reject) => {
            const id = clock.setTimeout(() => reject(new Error('timeout')), ms);
            promise.then(
              (v) => { clock.clearTimeout(id); resolve(v); },
              (e) => { clock.clearTimeout(id); reject(e); },
            );
          });
        }
      `,
      tests: [
        {
          name: 'a promise that never settles rejects with timeout exactly at ms',
          code: `
            assert.equal(typeof mod.withTimeout, 'function', 'export a function named withTimeout');
            ${TEST_CLOCK}
            const clock = makeTestClock();
            let settled = false;
            const p = mod.withTimeout(new Promise(() => {}), 1000, clock);
            p.catch(() => { settled = true; });
            clock.advance(999);
            await Promise.resolve(); await Promise.resolve();
            assert.equal(settled, false, 'must not time out before 1000ms');
            clock.advance(1);
            await assert.rejects(p, { message: 'timeout' });
          `,
        },
        {
          name: 'a fast result wins and the timer is cleared',
          code: `
            assert.equal(typeof mod.withTimeout, 'function', 'export a function named withTimeout');
            ${TEST_CLOCK}
            const clock = makeTestClock();
            const v = await mod.withTimeout(Promise.resolve('data'), 500, clock);
            assert.equal(v, 'data');
            assert.equal(clock.pending(), 0, 'clear the timer once the promise settles');
          `,
        },
        {
          name: 'a fast failure passes through unchanged and clears the timer',
          code: `
            assert.equal(typeof mod.withTimeout, 'function', 'export a function named withTimeout');
            ${TEST_CLOCK}
            const clock = makeTestClock();
            await assert.rejects(mod.withTimeout(Promise.reject(new Error('boom')), 500, clock), { message: 'boom' });
            assert.equal(clock.pending(), 0);
          `,
        },
      ],
      hints: [
        'Return new Promise((resolve, reject) => ...). Schedule the timeout with clock.setTimeout first.',
        'In both .then handlers, clear the timer before resolving or rejecting.',
      ],
      explanation:
        'Routing the timer through an injected clock lets the test stand on the boundary (nothing at 999ms, timeout at 1000ms) without waiting a real second. Clearing the timer on success is easy to forget, and the pending() assertion catches it: in production, leftover timers keep processes alive and fire stale callbacks. This is the worked example from the lesson, now with tests that pin each branch.',
    }),
    suiteEx({
      slug: 'tw-backoff-delays',
      title: 'Write the backoff-schedule suite',
      reviewOf: `${ID}/tw-circuit-breaker`,
      skills: ['testing', 'reliability'],
      contract:
        'Candidate signature: backoffDelays(retries, baseMs, capMs). Returns an array of exactly `retries` delays, where delay i (0-based) is Math.min(capMs, baseMs * 2 ** i). retries 0 returns []. All inputs are non-negative integers. This is the schedule a retry policy sleeps through; a missing cap means a client may wait minutes between retries.',
      solution: code`
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          assert.deepStrictEqual(candidate(4, 100, 10000), [100, 200, 400, 800]);
          assert.deepStrictEqual(candidate(5, 100, 300), [100, 200, 300, 300, 300]);
          assert.deepStrictEqual(candidate(3, 100, 400), [100, 200, 400]);
          assert.deepStrictEqual(candidate(0, 100, 1000), []);
          assert.deepStrictEqual(candidate(1, 50, 1000), [50]);
        }
      `,
      candidates: [
        ['accepts the loop implementation', '(r, b, c) => { const out = []; for (let i = 0; i < r; i++) out.push(Math.min(c, b * 2 ** i)); return out; }', true],
        ['accepts the Array.from implementation', '(r, b, c) => Array.from({ length: r }, (_, i) => Math.min(c, b * Math.pow(2, i)))', true],
        ['detects a missing cap', '(r, b, c) => Array.from({ length: r }, (_, i) => b * 2 ** i)', false],
        ['detects starting at 2 * base', '(r, b, c) => Array.from({ length: r }, (_, i) => Math.min(c, b * 2 ** (i + 1)))', false],
        ['detects one delay too many', '(r, b, c) => Array.from({ length: r + 1 }, (_, i) => Math.min(c, b * 2 ** i))', false],
        ['detects linear instead of exponential growth', '(r, b, c) => Array.from({ length: r }, (_, i) => Math.min(c, b * (i + 1)))', false],
        ['detects Math.max used as the cap', '(r, b, c) => Array.from({ length: r }, (_, i) => Math.max(c, b * 2 ** i))', false],
      ],
      hints: [
        'Use a cap large enough to see the pure doubling, and a small cap that clamps several delays.',
        'Check the exact array, so the length is checked too. Include retries 0.',
        'Linear and exponential agree on the first two delays (100, 200). You need at least a third delay to tell them apart.',
      ],
      explanation:
        'Each assertion targets one plausible bug. The large cap exposes linear growth and an off-by-one exponent. The small cap exposes a missing cap and a Math.max mix-up. Exact array equality catches an extra element. retries 0 pins the empty case. Backoff schedules are worth this rigor because a wrong one either hammers a struggling dependency or leaves users waiting far too long.',
    }),
    writtenEx({
      slug: 'review-resilience-test-plan',
      title: 'Design review: a resilience test plan',
      difficulty: 2,
      format: 'pr-review',
      skills: ['testing', 'system-design'],
      prompt: code`
        The checkout team must show that checkout survives payment-provider trouble before Black Friday
        (expected peak: 400 checkouts per second; SLO: p99 under 800ms, error rate under 0.5%). Their test plan says:

        1. "Retry logic is tested by calling the real payment sandbox and waiting for real timeouts (each test about
           30s). We run them nightly because they are slow."
        2. "The payment client is mocked to always return { status: 'approved' } in unit tests."
        3. "The load test sends 50 requests per second for 1 minute and reports average latency."
        4. "If a test fails in CI, it is retried up to 5 times."
        5. "We will know the provider changed its API when production alerts fire."

        Review the plan. For each point, explain the risk and propose a concrete, testable replacement using
        techniques from this course (fake clocks, fault injection, contract checks, percentile verdicts).
      `,
      starter: 'Point 1:\n\nPoint 2:\n\nPoint 3:\n\nPoint 4:\n\nPoint 5:\n',
      solution: code`
        Point 1: real timeouts make the tests slow and flaky (CI load shifts the timing) and push the feedback to
        nightly runs. Replace with an injected sleep and clock: retryWithBackoff(fn, { sleep }) and withTimeout(p, ms,
        clock). Assert the exact delay schedule (for example 100, 200, 400 with a cap) and the timeout boundary
        (nothing at 999ms, rejected at 1000ms) in milliseconds, on every commit.

        Point 2: an always-approved mock never exercises the failure paths. Add fault-injection fakes: fails N times
        then recovers, always fails, slow (never settles, with a fake clock), declined. Assert the call count (no
        retry storm), that declines are not retried, and that customers see the correct error or degraded message.

        Point 3: 50 rps is an eighth of the expected peak, and an average hides the tail the SLO is written about. Run
        at or above 400 rps (with headroom, around 600) long enough to warm caches, and compute the verdict with a
        pure loadReport: nearest-rank p99 <= 800ms AND error rate <= 0.5%, and a run with no results fails.

        Point 4: blanket retries hide real races. Track flakiness from history on the same commit, quarantine named
        flaky tests with an owner and deadline, and fix the hidden input.

        Point 5: production alerts are the most expensive place to find a contract change. Add a contract check of the
        fields checkout reads (status: string, id: string, amount: number) against the provider sandbox in CI, and
        roll out with a canary that compares error rate and p99 to the baseline before full promotion.
      `,
      rubric: [
        { id: 'fake-time', label: 'Replaces real-timeout tests with an injected clock or sleep and asserts exact delays and timeout boundaries.' },
        { id: 'fault-injection', label: 'Replaces the always-success mock with injected failures (N failures then recovery, permanent failure, slow responses) and asserts call counts or behavior.' },
        { id: 'load-percentile', label: 'Raises load to at least the expected peak and judges p99 and error rate against the SLO instead of the average.' },
        { id: 'flaky-policy', label: 'Rejects blanket CI retries in favor of flakiness detection, quarantine with ownership, and fixing hidden inputs.' },
        { id: 'contract-canary', label: 'Adds a contract check against the provider and/or a canary comparison so API drift is caught before production alerts.' },
      ],
      hints: ['For each point ask: which failure would this plan never see?', 'Point 3 has two separate problems: the load level and the statistic.'],
      explanation:
        'Every point in the plan tests the happy path under easy conditions: real time that is too slow to test often, a mock that never fails, a load far below peak, a statistic that hides the tail, and retries that hide flakiness. Resilience testing means making failure and time controllable inputs. The fake clocks, fault injection, contract checks, and percentile verdicts from this lesson are how teams get there.',
    }),
    suiteEx({
      slug: 'tw-circuit-breaker',
      title: 'Challenge: write the circuit-breaker suite',
      difficulty: 3,
      skills: ['testing', 'reliability'],
      contract:
        BREAKER_CONTRACT +
        '\nA circuit breaker stops a service from hammering a dependency that is already failing. Drive the injected clock yourself (for example `let t = 0; const now = () => t;`) and step through every transition, including the exact cooldown boundary.',
      solution: code`
        import assert from 'node:assert/strict';
        export function verify(candidate) {
          let t = 0;
          const now = () => t;

          // closed: a success resets the consecutive count
          const a = candidate({ threshold: 2, cooldownMs: 100, now });
          assert.equal(a.state(), 'closed');
          assert.equal(a.canRequest(), true);
          a.record(false);
          a.record(true);
          a.record(false);
          assert.equal(a.state(), 'closed', 'success must reset consecutive failures');
          a.record(false);
          assert.equal(a.state(), 'open', 'opens when failures reach threshold');
          assert.equal(a.canRequest(), false);

          // open: ignores records; exact cooldown boundary
          a.record(true);
          assert.equal(a.state(), 'open', 'records are ignored while open');
          t = 99;
          assert.equal(a.state(), 'open');
          t = 100;
          assert.equal(a.state(), 'half-open', 'half-open exactly at cooldown');
          assert.equal(a.canRequest(), true);

          // half-open failure re-opens with a fresh openedAt
          a.record(false);
          assert.equal(a.state(), 'open');
          t = 150;
          assert.equal(a.state(), 'open', 'cooldown restarts from the re-open time');
          t = 200;
          assert.equal(a.state(), 'half-open');

          // half-open success closes and resets the count
          a.record(true);
          assert.equal(a.state(), 'closed');
          a.record(false);
          assert.equal(a.state(), 'closed', 'count was reset on close');
          a.record(false);
          assert.equal(a.state(), 'open');

          // threshold 1 opens on the first failure
          t = 0;
          const b = candidate({ threshold: 1, cooldownMs: 10, now });
          b.record(false);
          assert.equal(b.state(), 'open');
        }
      `,
      candidates: [
        ['accepts the reference implementation', breakerSrc(), true],
        ['accepts an alternative state-object implementation', breakerSrcAlt, true],
        ['detects a success that does not reset the failure count', breakerSrc({ noReset: true }), false],
        ['detects a strict (>) cooldown comparison', breakerSrc({ strictCooldown: true }), false],
        ['detects half-open failures that do not re-open', breakerSrc({ halfOpenStays: true }), false],
        ['detects closing from half-open without resetting the count', breakerSrc({ halfOpenNoReset: true }), false],
        ['detects opening one failure late (> threshold)', breakerSrc({ offByOne: true }), false],
        ['detects a breaker that never opens', breakerSrc({ neverOpens: true }), false],
      ],
      hints: [
        'Control time with a variable: `let t = 0; const now = () => t;`. Set t between assertions.',
        'Walk the whole cycle: closed, then open, then half-open at exactly cooldownMs (and still open at cooldownMs - 1), then re-open or close.',
        'Two subtle bugs need special sequences: fail, succeed, fail (count reset), and close from half-open then fail once (reset on close).',
      ],
      explanation:
        'A circuit breaker is a state machine driven by time, which makes it a model case for injected clocks. The suite walks every transition and pins the exact boundaries: still open at 99, half-open at 100, and a cooldown that restarts from the re-open time. Each defective candidate breaks one rule that matters in production. Without the reset, a mostly-healthy dependency eventually trips the breaker. A strict comparison delays recovery. A half-open state that does not re-open sends full traffic to a dead service.',
    }),
  ]
);

export default systemsLesson;
