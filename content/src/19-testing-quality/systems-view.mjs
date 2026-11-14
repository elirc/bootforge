import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, variants, code } from '../_lib.mjs';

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
        'It finishes at once and checks each delay exactly',
        'Real timers do not run inside node:test files, so the retries would never fire',
        'A fake clock makes the production retry loop faster, so users wait less too',
        'There is no benefit: real sleeps are more realistic, so they catch more bugs'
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
        'A contract test run against the real users API',
        'More unit tests in the orders service, all against the same users API mock',
        'A higher line-coverage target for the orders service and its API client',
        'A snapshot test of the HTML the orders service renders for its order pages'
      ],
      answer: 0,
      skills: ['testing', 'system-design'],
      hints: ['The mock encodes an assumption. What checks whether the assumption still holds?'],
      explanation:
        'A mock is a frozen copy of what the consumer *believes* the provider returns. A contract test runs the consumer\'s expectations (field names and types) against the provider itself, typically in the provider\'s CI, so the rename fails a build before it reaches production. Unit tests and mocks remain useful, but they cannot detect drift between two services.',
    }),
    quiz({
      slug: 'quiz-flaky-quarantine',
      prompt:
        'A team auto-retries every failed test up to 3 times and reports green if any attempt passes. What is the main risk?',
      options: [
        'Real races are hidden and ship to production',
        'The suite takes up to three times longer on every run, even when it is green',
        'Line coverage drops, because a retried test only counts its last attempt',
        'There is no real risk, because a flaky test is always a bug in the test itself'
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
          hint: 'Check the request count first: a verdict on 50 requests is noise. Guard against dividing by zero requests.',
          why: 'A canary is a test that runs in production with real traffic. Its verdict compares the new release to the old one under the same conditions, rather than to a fixed number. Waiting for enough requests avoids promoting on luck. The boundary case (p95 of exactly 240 with ratio 1.2) promotes because the rule is strictly greater-than. Writing this as a pure function means the release gate itself can be unit tested.',
          skills: ['system-design', 'reliability'],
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
          hints: [p.hint],
          explanation: p.why,
          skills: p.skills,
        })
    ),
  ]
);

export default systemsLesson;
