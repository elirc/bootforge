import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, SA, CLOCK, DEFER } from './_jobs.mjs';

const M = 'retries-failures';
const SQLITE = "const { DatabaseSync } = await import('node:sqlite');";

// ---------- Lesson 1: backoff ----------

const backoff = lesson('backoff', 'Retries with backoff and jitter', `
## Retrying without making things worse

Most job failures are temporary: a timeout, a 503 from a busy API, a dropped connection. Retrying fixes them. But retrying **immediately** usually fails again, and when thousands of jobs retry at once they can keep a struggling service down. Two ideas fix that.

**Exponential backoff** waits longer after each failure: 1 s, 2 s, 4 s, 8 s, up to a **cap**. In this course \`attempts\` is the number of tries that have already failed, so the delay before the next try is:

\`\`\`text
delay = min(cap, base * factor ** (attempts - 1))
\`\`\`

**Jitter** adds randomness so retries spread out instead of arriving in synchronized waves. The two common forms:

- **Full jitter**: \`random(0, exp)\`. Simple and spreads load best.
- **Equal jitter**: \`exp / 2 + random(0, exp / 2)\`. Keeps a guaranteed minimum wait.

Randomness makes tests flaky, so every function here takes \`rand\` as a parameter: a number in \`[0, 1)\` or a function returning one. Tests pass fixed values; production passes \`Math.random\`.

### Worked example: a retry schedule

\`\`\`js
const base = 1000, cap = 30000;
for (let attempts = 1; attempts <= 7; attempts++) {
  const exp = Math.min(cap, base * 2 ** (attempts - 1));
  console.log(attempts, exp);
}
// 1 1000, 2 2000, 3 4000, 4 8000, 5 16000, 6 30000, 7 30000
\`\`\`

After the first failure we wait \`base\` (1 s), not \`2 * base\`; that is why the exponent is \`attempts - 1\`. From attempt 6 the cap holds the delay at 30 s. The whole schedule spans about 91 s, which tells you how long a job can stay "in retry" before it gives up.

### Not every error deserves a retry

A validation error or a 404 will fail the same way forever. Mark such errors **permanent** (\`err.retryable === false\`) and stop at once. When a server tells you how long to wait (a 429 with \`Retry-After\`), use its number instead of your formula. And bound retries by both a **maximum attempt count** and a **deadline**, so a job does not keep retrying long after its result stopped mattering.

### Common mistakes

- Using \`attempts\` instead of \`attempts - 1\` as the exponent, doubling every delay.
- No cap, so the tenth retry waits 8 minutes and the twentieth waits six days.
- Retrying permanent errors until \`maxAttempts\`, wasting capacity.
- Calling \`Math.random()\` inside the function under test, so the tests cannot assert exact delays.
`, [
  quiz({
    slug: 'quiz-why-jitter',
    prompt: 'An API outage makes 10,000 jobs fail at the same moment. They all retry after exactly 1 s, then 2 s, then 4 s. What goes wrong?',
    options: [
      'The retries arrive in synchronized waves that can knock the recovering API over again',
      'Nothing; exponential backoff alone already spreads the retries evenly across the window',
      'The jobs retry in random order',
      'The queue runs out of job ids',
    ],
    answer: 0,
    hints: ['If every job uses the same formula and failed at the same time, when does each retry?'],
    explanation: 'Identical delays keep the jobs in lockstep, so the API sees 10,000 requests in the same instant on every retry. Jitter randomizes each delay and turns the spikes into a smooth spread.',
  }),
  outputEx({
    slug: 'output-backoff-schedule',
    code: code`
      const base = 500, factor = 3, cap = 10000;
      let total = 0;
      for (let attempts = 1; attempts <= 5; attempts++) {
        const delay = Math.min(cap, base * factor ** (attempts - 1));
        total += delay;
        console.log(attempts, delay);
      }
      console.log('total', total);
    `,
    hints: ['The exponent is `attempts - 1`, so the first delay is `base`.', '500 * 3^3 = 13500, which is above the cap.'],
    explanation: 'Delays grow 500, 1500, 4500, then hit the 10,000 cap twice. Summing the schedule (26,500 ms) tells you the worst-case time a job spends waiting between tries.',
  }),
  flashcard({
    slug: 'card-full-jitter',
    front: 'What is the "full jitter" backoff formula?',
    back: '`delay = random(0, min(cap, base * 2 ** (attempts - 1)))`: pick a random delay between zero and the capped exponential value.',
    explanation: 'Full jitter gives up a guaranteed minimum wait in exchange for the best spread of retries across time.',
  }),
  fnEx({
    slug: 'backoff-delay',
    title: 'Capped exponential backoff',
    difficulty: 1,
    prompt: 'Export `backoffDelay(attempts, { base, factor = 2, cap })`, where `attempts` is the number of tries that already failed (1 or more). Return `min(cap, base * factor ** (attempts - 1))`.',
    fn: 'backoffDelay',
    cases: [
      { args: [1, { base: 1000, cap: 30000 }], expect: 1000 },
      { args: [2, { base: 1000, cap: 30000 }], expect: 2000 },
      { args: [5, { base: 1000, cap: 30000 }], expect: 16000 },
      { args: [6, { base: 1000, cap: 30000 }], expect: 30000 },
      { args: [3, { base: 200, factor: 3, cap: 60000 }], expect: 1800 },
      { args: [40, { base: 1000, cap: 60000 }], expect: 60000 },
    ],
    starter: S('backoffDelay(attempts, { base, factor = 2, cap })'),
    solution: code`
      export function backoffDelay(attempts, { base, factor = 2, cap }) {
        return Math.min(cap, base * factor ** (attempts - 1));
      }
    `,
    hints: ['After the first failure the delay is exactly `base`.'],
    explanation: 'The cap is what keeps late retries reasonable: without it, attempt 40 would wait longer than the age of the universe. The `- 1` makes the first retry wait `base`.',
    skills: ['reliability', 'background-jobs'],
  }),
  fnEx({
    slug: 'full-jitter',
    title: 'Full jitter',
    prompt: 'Export `fullJitter(attempts, { base, cap }, rand)`, where `rand` is a number in `[0, 1)` supplied by the caller. Compute `exp = min(cap, base * 2 ** (attempts - 1))` and return `Math.floor(rand * exp)`.',
    fn: 'fullJitter',
    cases: [
      { args: [1, { base: 1000, cap: 30000 }, 0.5], expect: 500 },
      { args: [3, { base: 1000, cap: 30000 }, 0.25], expect: 1000 },
      { args: [3, { base: 1000, cap: 30000 }, 0], expect: 0 },
      { args: [10, { base: 1000, cap: 30000 }, 0.999], expect: 29970 },
      { args: [2, { base: 333, cap: 30000 }, 0.5], expect: 333 },
    ],
    starter: S('fullJitter(attempts, { base, cap }, rand)'),
    solution: code`
      export function fullJitter(attempts, { base, cap }, rand) {
        const exp = Math.min(cap, base * 2 ** (attempts - 1));
        return Math.floor(rand * exp);
      }
    `,
    hints: ['Cap first, then scale by `rand`.', "Once `base * 2 ** (attempts - 1)` passes `cap`, the range stops growing; `Math.floor` keeps the result a whole number of ms below the cap."],
    explanation: 'Taking `rand` as an argument keeps the function pure, so tests can check exact values. In production the caller passes `Math.random()`. Capping before scaling keeps every delay inside `[0, cap)`.',
    skills: ['reliability'],
  }),
  fnEx({
    slug: 'decorrelated-jitter',
    title: 'Decorrelated jitter',
    prompt: 'Another popular scheme grows each delay from the previous one. Export `decorrelatedJitter(prevDelay, { base, cap }, rand)` returning `min(cap, Math.floor(base + rand * (prevDelay * 3 - base)))`. For the first retry the caller passes `prevDelay = base`.',
    fn: 'decorrelatedJitter',
    cases: [
      { args: [1000, { base: 1000, cap: 60000 }, 0], expect: 1000 },
      { args: [1000, { base: 1000, cap: 60000 }, 0.5], expect: 2000 },
      { args: [2000, { base: 1000, cap: 60000 }, 0.5], expect: 3500 },
      { args: [30000, { base: 1000, cap: 60000 }, 0.9], expect: 60000 },
      { args: [5000, { base: 100, cap: 60000 }, 0.1], expect: 1590 },
    ],
    starter: S('decorrelatedJitter(prevDelay, { base, cap }, rand)'),
    solution: code`
      export function decorrelatedJitter(prevDelay, { base, cap }, rand) {
        return Math.min(cap, Math.floor(base + rand * (prevDelay * 3 - base)));
      }
    `,
    hints: ['The random range runs from `base` up to three times the previous delay.', "Apply `Math.floor` inside and `Math.min(cap, ...)` outside, so a large previous delay can never return more than `cap`."],
    explanation: 'Decorrelated jitter never drops below `base` and grows roughly threefold on average, while each job wanders on its own path. It keeps delays spread out even when jobs started in lockstep.',
    skills: ['reliability'],
  }),
  stepsEx({
    slug: 'worked-retry-window',
    title: 'Fitting retries into a deadline',
    prompt: 'A password-reset email is useless after 2 minutes. Choose a retry policy that gives up in time. Predict each step.',
    steps: [
      { text: 'Start with base 1 s, factor 2, cap 60 s. The waits after failures 1 to 7 would be 1, 2, 4, 8, 16, 32, 60 s.',
        question: 'How long have we waited in total after the 6th failure (before the 7th try)?', options: ['63 s', '32 s', '123 s'], answer: 0 },
      { text: '1 + 2 + 4 + 8 + 16 + 32 = 63 s. Adding the 60 s wait after failure 7 would reach 123 s, past the 2-minute deadline.',
        question: 'What should maxAttempts be so the last try happens before 120 s?', options: ['7 (the 7th try starts at about 63 s)', '10', '3'], answer: 0 },
      { text: 'With maxAttempts 7, the final try starts at about 63 s plus run time. As a second guard, also pass a `maxElapsedMs` of 120 s so a slow provider cannot push the last try past the deadline.',
        question: 'The provider replies 429 with `Retry-After: 90`. At 63 s elapsed, what should the policy do?', options: ['Give up: 63 + 90 s exceeds the deadline', 'Wait 90 s and retry, since the deadline is soft', 'Retry immediately'], answer: 0 },
      { text: 'A retry that would land after the deadline is pointless, so the policy stops with reason "deadline" and the job goes to the dead-letter queue. Bound retries by **attempts and time**, not attempts alone.' },
    ],
    hints: ['Sum the waits before the attempt you care about.'],
    explanation: 'Working out the schedule turns "retry a few times" into a concrete promise about when a job will give up, which you can compare against how long the result stays useful.',
  }),
  parsonsEx({
    slug: 'parsons-next-delay',
    title: 'Decide the next retry',
    prompt: 'Arrange the lines into `nextDelay(job, err, policy)`: return `null` for a permanent error or when attempts are used up, honor a server-provided `retryAfterMs`, and otherwise use capped exponential backoff.',
    lines: [
      'function nextDelay(job, err, policy) {',
      '  if (err.retryable === false || job.attempts >= policy.maxAttempts) return null;',
      '  if (err.retryAfterMs !== undefined) return err.retryAfterMs;',
      '  return Math.min(policy.cap, policy.base * 2 ** (job.attempts - 1));',
      '}',
    ],
    distractors: ['  return Math.min(policy.cap, policy.base * 2 ** job.attempts);'],
    hints: ['A permanent error must stop even if the server sent `retryAfterMs`.', 'After the first failure the delay should be exactly `base`.'],
    explanation: 'The stop conditions come first so nothing can override them. The server hint comes next because the server knows its own recovery time better than our formula. The distractor drops the `- 1` and doubles every delay.',
    skills: ['reliability', 'background-jobs'],
  }),
  spotEx({
    slug: 'spot-backoff-exponent',
    title: 'Every delay doubled',
    prompt: 'With `base = 1000`, the first retry waits 2000 ms instead of 1000 ms, and every later delay is twice what the runbook says. Click the buggy line.',
    code: code`
      function retryDelay(attempts, base, cap) {
        // attempts = tries that already failed (1 after the first failure)
        const exp = base * 2 ** attempts;
        return Math.min(cap, exp);
      }`,
    bugLines: [3],
    hints: ['Plug in `attempts = 1`.'],
    explanation: 'With `attempts = 1`, line 3 computes `base * 2`. The exponent must be `attempts - 1` so the first retry waits exactly `base`.',
    skills: ['debugging', 'reliability'],
  }),
  codeEx({
    slug: 'retry-with-backoff',
    title: 'Retry an async call',
    prompt:
      'Export `async retryWithBackoff(fn, { attempts, base, cap, sleep })`. Call `await fn(n)` with the try number `n` starting at 1. If it resolves, return its value. If it throws:\n\n' +
      '- if the error has `retryable === false`, or `n === attempts`, rethrow it;\n' +
      '- otherwise `await sleep(min(cap, base * 2 ** (n - 1)))` and try again.\n\n' +
      '`sleep` is injected, so tests run instantly and can record the delays.',
    starter: SA('retryWithBackoff(fn, { attempts, base, cap, sleep })'),
    solution: code`
      export async function retryWithBackoff(fn, { attempts, base, cap, sleep }) {
        for (let n = 1; ; n++) {
          try {
            return await fn(n);
          } catch (err) {
            if (err?.retryable === false || n >= attempts) throw err;
            await sleep(Math.min(cap, base * 2 ** (n - 1)));
          }
        }
      }
    `,
    tests: [
      t('retries until success', `${has('retryWithBackoff')}
        const delays = []; const tries = [];
        const result = await mod.retryWithBackoff(async (n) => { tries.push(n); if (n < 3) throw new Error('timeout'); return 'ok'; }, { attempts: 5, base: 100, cap: 1000, sleep: async (ms) => { delays.push(ms); } });
        assert.equal(result, 'ok');
        assert.deepStrictEqual(tries, [1, 2, 3]);
        assert.deepStrictEqual(delays, [100, 200]);`),
      t('gives up after the last attempt with the last error', `${has('retryWithBackoff')}
        const delays = [];
        await assert.rejects(mod.retryWithBackoff(async (n) => { throw new Error('fail ' + n); }, { attempts: 5, base: 100, cap: 250, sleep: async (ms) => { delays.push(ms); } }), /fail 5/);
        assert.deepStrictEqual(delays, [100, 200, 250, 250]);`),
      t('permanent errors are not retried', `${has('retryWithBackoff')}
        const delays = []; let calls = 0;
        const err = Object.assign(new Error('invalid card'), { retryable: false });
        await assert.rejects(mod.retryWithBackoff(async () => { calls++; throw err; }, { attempts: 5, base: 100, cap: 1000, sleep: async (ms) => { delays.push(ms); } }), /invalid card/);
        assert.equal(calls, 1); assert.deepStrictEqual(delays, []);`),
    ],
    hints: ['A `for` loop over `n` with `try/catch` inside.', 'Decide whether to rethrow before sleeping.'],
    explanation: 'Injecting `sleep` is the same trick as the fake clock: the retry logic is real, but tests do not wait. Checking `retryable === false` first means a permanent failure costs one call instead of five.',
    skills: ['reliability', 'async-control-flow'],
  }),
  codeEx({
    slug: 'retry-policy',
    title: 'Challenge: a complete retry policy',
    difficulty: 3,
    prompt:
      'Export `createRetryPolicy({ base, factor = 2, cap, maxAttempts, maxElapsedMs = Infinity, jitter = "none", rand = Math.random })`. It returns `next({ attempts, elapsedMs, error })`, where `attempts` counts failed tries so far and `elapsedMs` is the time since the first try. Apply these rules in order:\n\n' +
      '1. `error.retryable === false`: return `{ retry: false, reason: "permanent" }`.\n' +
      '2. `attempts >= maxAttempts`: return `{ retry: false, reason: "exhausted" }`.\n' +
      '3. Delay: if `error.retryAfterMs` is a number, use it as-is. Otherwise `exp = min(cap, base * factor ** (attempts - 1))`, then apply jitter: `"none"` gives `exp`, `"full"` gives `Math.floor(rand() * exp)`, `"equal"` gives `Math.floor(exp / 2 + rand() * exp / 2)`.\n' +
      '4. If `elapsedMs + delay > maxElapsedMs`: return `{ retry: false, reason: "deadline" }`.\n' +
      '5. Otherwise return `{ retry: true, delayMs: delay }`.',
    starter: S('createRetryPolicy({ base, factor = 2, cap, maxAttempts, maxElapsedMs = Infinity, jitter = "none", rand = Math.random })'),
    solution: code`
      export function createRetryPolicy({ base, factor = 2, cap, maxAttempts, maxElapsedMs = Infinity, jitter = 'none', rand = Math.random }) {
        return function next({ attempts, elapsedMs, error = {} }) {
          if (error.retryable === false) return { retry: false, reason: 'permanent' };
          if (attempts >= maxAttempts) return { retry: false, reason: 'exhausted' };
          let delay;
          if (typeof error.retryAfterMs === 'number') {
            delay = error.retryAfterMs;
          } else {
            const exp = Math.min(cap, base * factor ** (attempts - 1));
            if (jitter === 'full') delay = Math.floor(rand() * exp);
            else if (jitter === 'equal') delay = Math.floor(exp / 2 + (rand() * exp) / 2);
            else delay = exp;
          }
          if (elapsedMs + delay > maxElapsedMs) return { retry: false, reason: 'deadline' };
          return { retry: true, delayMs: delay };
        };
      }
    `,
    tests: [
      t('exponential delays, exhaustion, permanent errors', `${has('createRetryPolicy')}
        const next = mod.createRetryPolicy({ base: 1000, cap: 10000, maxAttempts: 5 });
        assert.deepStrictEqual(next({ attempts: 1, elapsedMs: 0, error: {} }), { retry: true, delayMs: 1000 });
        assert.deepStrictEqual(next({ attempts: 3, elapsedMs: 0, error: {} }), { retry: true, delayMs: 4000 });
        assert.deepStrictEqual(next({ attempts: 4, elapsedMs: 0, error: {} }), { retry: true, delayMs: 8000 });
        assert.deepStrictEqual(next({ attempts: 5, elapsedMs: 0, error: {} }), { retry: false, reason: 'exhausted' });
        assert.deepStrictEqual(next({ attempts: 5, elapsedMs: 0, error: { retryable: false } }), { retry: false, reason: 'permanent' }, 'permanent is checked first');
        assert.deepStrictEqual(next({ attempts: 2, elapsedMs: 0, error: { retryAfterMs: 30000 } }), { retry: true, delayMs: 30000 }, 'server hint wins, even above the cap');
        assert.deepStrictEqual(next({ attempts: 2, elapsedMs: 0, error: { retryAfterMs: 0 } }), { retry: true, delayMs: 0 });
        const tri = mod.createRetryPolicy({ base: 100, factor: 3, cap: 1e6, maxAttempts: 9 });
        assert.deepStrictEqual(tri({ attempts: 3, elapsedMs: 0, error: {} }), { retry: true, delayMs: 900 });`),
      t('jitter uses the injected rand', `${has('createRetryPolicy')}
        const seq = [0.5, 0.25]; let i = 0;
        const full = mod.createRetryPolicy({ base: 1000, cap: 10000, maxAttempts: 9, jitter: 'full', rand: () => seq[i++] });
        assert.deepStrictEqual(full({ attempts: 2, elapsedMs: 0, error: {} }), { retry: true, delayMs: 1000 });
        assert.deepStrictEqual(full({ attempts: 3, elapsedMs: 0, error: {} }), { retry: true, delayMs: 1000 });
        const equal = mod.createRetryPolicy({ base: 1000, cap: 10000, maxAttempts: 9, jitter: 'equal', rand: () => 0.5 });
        assert.deepStrictEqual(equal({ attempts: 2, elapsedMs: 0, error: {} }), { retry: true, delayMs: 1500 });
        assert.deepStrictEqual(equal({ attempts: 9, elapsedMs: 0, error: {} }), { retry: false, reason: 'exhausted' });`),
      t('stops when the next try would miss the deadline', `${has('createRetryPolicy')}
        const next = mod.createRetryPolicy({ base: 1000, cap: 60000, maxAttempts: 10, maxElapsedMs: 10000 });
        assert.deepStrictEqual(next({ attempts: 4, elapsedMs: 3000, error: {} }), { retry: false, reason: 'deadline' });
        assert.deepStrictEqual(next({ attempts: 4, elapsedMs: 2000, error: {} }), { retry: true, delayMs: 8000 }, 'landing exactly on the deadline is allowed');
        assert.deepStrictEqual(next({ attempts: 1, elapsedMs: 0, error: { retryAfterMs: 20000 } }), { retry: false, reason: 'deadline' });`),
    ],
    hints: ['Return a closure that captures the options.', 'Compute the delay in one place (hint or formula plus jitter), then check the deadline once.', 'Use `typeof error.retryAfterMs === "number"` so a hint of 0 still counts.'],
    explanation: 'A policy object keeps every retry decision in one tested function: permanent errors stop immediately, attempt counts and deadlines bound the total effort, server hints override the formula, and jitter spreads the load. Workers just ask `next()` and act on the answer.',
    skills: ['reliability', 'background-jobs'],
  }),
  codeEx({
    slug: 'retry-budget',
    title: 'A retry budget',
    reviewOf: ref(M, 'backoff', 'retry-policy'),
    prompt:
      'Per-job retry policies cannot stop a retry storm: if every job fails, every job retries. A **retry budget** caps retries to a fraction of recent traffic. Export `createRetryBudget({ ratio, minPerWindow, windowMs, clock })` returning:\n\n' +
      '- `recordRequest()`: note one first-try request at `clock.now()`.\n' +
      '- `tryRetry()`: allow a retry if the retries in the window are fewer than `max(minPerWindow, Math.floor(ratio * requestsInWindow))`. If allowed, record it and return `true`; otherwise return `false`.\n' +
      '- `stats()`: `{ requests, retries }` inside the window.\n\n' +
      'An event is inside the window when its time is greater than `now - windowMs`.',
    starter: S('createRetryBudget({ ratio, minPerWindow, windowMs, clock })'),
    solution: code`
      export function createRetryBudget({ ratio, minPerWindow, windowMs, clock }) {
        let requests = [];
        let retries = [];
        const prune = () => {
          const from = clock.now() - windowMs;
          requests = requests.filter((t) => t > from);
          retries = retries.filter((t) => t > from);
        };
        return {
          recordRequest() {
            requests.push(clock.now());
          },
          tryRetry() {
            prune();
            const allowed = Math.max(minPerWindow, Math.floor(ratio * requests.length));
            if (retries.length >= allowed) return false;
            retries.push(clock.now());
            return true;
          },
          stats() {
            prune();
            return { requests: requests.length, retries: retries.length };
          },
        };
      }
    `,
    tests: [
      t('retries are capped by ratio with a floor', `${CLOCK}\n${has('createRetryBudget')}
        const clock = makeClock(0);
        const b = mod.createRetryBudget({ ratio: 0.1, minPerWindow: 2, windowMs: 1000, clock });
        for (let i = 0; i < 10; i++) b.recordRequest();
        assert.equal(b.tryRetry(), true); assert.equal(b.tryRetry(), true);
        assert.equal(b.tryRetry(), false, 'floor of 2 used up; 10% of 10 is only 1');
        for (let i = 0; i < 20; i++) b.recordRequest();
        assert.equal(b.tryRetry(), true, '10% of 30 is 3');
        assert.equal(b.tryRetry(), false);
        assert.deepStrictEqual(b.stats(), { requests: 30, retries: 3 });`),
      t('old events slide out of the window', `${CLOCK}\n${has('createRetryBudget')}
        const clock = makeClock(0);
        const b = mod.createRetryBudget({ ratio: 0.5, minPerWindow: 0, windowMs: 1000, clock });
        for (let i = 0; i < 4; i++) b.recordRequest();
        assert.equal(b.tryRetry(), true); assert.equal(b.tryRetry(), true); assert.equal(b.tryRetry(), false);
        clock.advance(600);
        b.recordRequest(); b.recordRequest();
        assert.equal(b.tryRetry(), true, '6 requests -> 3 retries allowed');
        clock.advance(400);
        assert.deepStrictEqual(b.stats(), { requests: 2, retries: 1 }, 'events at t=0 are now outside the window');
        assert.equal(b.tryRetry(), false, '50% of 2 is 1, already used');`),
      t('an event exactly windowMs old is outside; the ratio rounds down', `${CLOCK} ${has('createRetryBudget')} const clock = makeClock(0); const b = mod.createRetryBudget({ ratio: 0.5, minPerWindow: 1, windowMs: 100, clock }); assert.equal(b.tryRetry(), true, 'the floor allows one with no traffic'); assert.equal(b.tryRetry(), false); clock.advance(100); assert.equal(b.tryRetry(), true, 'the retry at t=0 left the window at t=100'); assert.deepStrictEqual(b.stats(), { requests: 0, retries: 1 }); const c = mod.createRetryBudget({ ratio: 0.5, minPerWindow: 0, windowMs: 100, clock }); c.recordRequest(); c.recordRequest(); c.recordRequest(); assert.equal(c.tryRetry(), true); assert.equal(c.tryRetry(), false, 'floor(0.5 * 3) is 1');`),
    ],
    hints: ['Keep two arrays of timestamps and filter out old ones before deciding.', 'Inside the window means `time > now - windowMs`.'],
    explanation: 'A budget turns retries from a multiplier into a bounded overhead: during a full outage, retries add at most 10% extra load instead of doubling or tripling it. The floor keeps retries working at low traffic, where a percentage would round down to zero.',
    skills: ['reliability', 'rate-limiting'],
  }),
]);

// ---------- Lesson 2: dead letters ----------

const DLQ_SOLUTION = code`
  export function createDeadLetterQueue() {
    let entries = [];
    const copy = (e) => ({ job: { ...e.job }, reason: e.reason, deadAt: e.deadAt });
    return {
      add(job, reason, now) {
        entries.push({ job: { ...job }, reason, deadAt: now });
      },
      list({ name } = {}) {
        return entries.filter((e) => name === undefined || e.job.name === name).map(copy);
      },
      redrive(predicate, now) {
        const chosen = entries.filter((e) => predicate(copy(e)));
        entries = entries.filter((e) => !chosen.includes(e));
        return chosen.map((e) => {
          const { lastError, ...job } = e.job;
          return { ...job, status: 'queued', attempts: 0, runAt: now };
        });
      },
      purge(olderThanMs, now) {
        const before = entries.length;
        entries = entries.filter((e) => now - e.deadAt < olderThanMs);
        return before - entries.length;
      },
      size() {
        return entries.length;
      },
    };
  }
`;

const deadLetters = lesson('dead-letters', 'Failure classification and dead-letter queues', `
## When retrying cannot help

Some jobs will never succeed: the payload is malformed, the record was deleted, or the handler has a bug. Retrying them forever wastes worker time and hides the problem. Such a job is called a **poison message**. The fix has two parts.

**1. Classify the failure.** Look at what went wrong and decide:

- **retry**: transient problems such as timeouts, connection resets, 429, and 5xx responses;
- **dead**: problems a retry cannot fix, such as validation errors, other 4xx responses, and unknown exceptions (usually bugs);
- **drop**: the work no longer matters, for example the order was deleted before its receipt job ran. Completing it as a no-op is correct.

**2. Dead-letter it.** After a permanent error, or when attempts run out, move the job to a **dead-letter queue (DLQ)** with its last error and the time. Nothing runs from the DLQ automatically. Humans (or tooling) inspect it, fix the cause, and then **redrive** the jobs: put them back on the main queue with a **fresh attempt count**.

### Worked example: handling one failure

\`\`\`js
function handleFailure(job, err, now, { base, cap }) {
  const failed = { ...job, lastError: err.message };
  if (err.permanent) return { ...failed, status: 'dead', deadReason: 'permanent', deadAt: now };
  if (job.attempts >= job.maxAttempts) return { ...failed, status: 'dead', deadReason: 'exhausted', deadAt: now };
  return { ...failed, status: 'scheduled', runAt: now + Math.min(cap, base * 2 ** (job.attempts - 1)) };
}
\`\`\`

The reason matters later. A DLQ full of \`exhausted\` jobs suggests an outage that outlasted the retry window, and redriving after recovery is safe. A DLQ full of \`permanent\` ones means bad data or a bug that must be fixed first.

### Triage

A DLQ with 4,000 entries is unreadable one by one. Group entries by job name and a normalized error **signature** (replace ids and numbers with \`#\`) so "user 42 not found" and "user 7 not found" land in one bucket. Fix the biggest bucket, redrive it, repeat.

### Common mistakes

- Unlimited retries, so poison messages loop forever.
- Redriving without resetting \`attempts\`, so the job gets one try and dies again.
- Treating every unknown exception as transient. A \`TypeError\` will fail the same way on every retry.
- Redriving before fixing the cause, which refills the DLQ within minutes.
`, [
  quiz({
    slug: 'quiz-poison',
    prompt: 'A job fails on every try because its payload references a product id that never existed. The queue retries without limit. What happens?',
    options: [
      'It loops forever, wasting worker time and hiding the real problem',
      'It eventually succeeds on its own once the missing product is created',
      'The queue detects it and deletes it automatically',
      'It runs once and stops',
    ],
    answer: 0,
    hints: ['Will anything about the next try be different?'],
    explanation: 'A poison message fails identically every time. A maximum attempt count plus a dead-letter queue stops the loop and puts the job somewhere a person will see it.',
  }),
  matchEx({
    slug: 'match-error-actions',
    title: 'What to do with a failure',
    prompt: 'Match each failure with the right action.',
    pairs: [
      ['HTTP 503 from the email provider', 'Retry with exponential backoff'],
      ['HTTP 429 with `Retry-After: 30`', 'Retry after the delay the server asked for'],
      ['Payload fails schema validation', 'Dead-letter at once; no retry can fix it'],
      ['The order was deleted before its receipt job ran', 'Complete as a no-op; the work no longer matters'],
      ['`TypeError` thrown by handler code', 'Dead-letter, fix the bug, redrive after the deploy'],
    ],
    explanation: 'The question is always "will a later try behave differently?" For transient errors yes; for bad data and bugs no; for work whose subject is gone, there is nothing left to do.',
  }),
  fnEx({
    slug: 'classify-error',
    title: 'Classify a failure',
    prompt:
      'Export `classifyError(err)` returning `"retry"`, `"dead"`, or `"drop"`. `err` is a plain object that may have `code`, `name`, and `status`. Check in this order:\n\n' +
      '1. `code === "NOT_FOUND"`: `"drop"`.\n' +
      '2. `name === "ValidationError"`: `"dead"`.\n' +
      '3. `code` is `"ETIMEDOUT"`, `"ECONNRESET"`, or `"ECONNREFUSED"`: `"retry"`.\n' +
      '4. `status === 429` or `status >= 500`: `"retry"`.\n' +
      '5. Anything else (including other 4xx and unknown errors): `"dead"`.',
    fn: 'classifyError',
    cases: [
      { args: [{ code: 'NOT_FOUND', status: 404 }], expect: 'drop' },
      { args: [{ name: 'ValidationError', status: 503 }], expect: 'dead' },
      { args: [{ code: 'ECONNRESET' }], expect: 'retry' },
      { args: [{ status: 429 }], expect: 'retry' },
      { args: [{ status: 502 }], expect: 'retry' },
      { args: [{ status: 400 }], expect: 'dead' },
      { args: [{ name: 'TypeError' }], expect: 'dead' },
      { args: [{ code: 'ETIMEDOUT', status: 400 }], expect: 'retry' },
    ],
    starter: S('classifyError(err)'),
    solution: code`
      const TRANSIENT = new Set(['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED']);

      export function classifyError(err) {
        if (err.code === 'NOT_FOUND') return 'drop';
        if (err.name === 'ValidationError') return 'dead';
        if (TRANSIENT.has(err.code)) return 'retry';
        if (err.status === 429 || err.status >= 500) return 'retry';
        return 'dead';
      }
    `,
    hints: ['Order matters: a validation error stays dead even with a 5xx status.', '`undefined >= 500` is `false`, so a missing status falls through safely.'],
    explanation: 'Defaulting unknown errors to "dead" is deliberate: an unrecognized exception is usually a bug, and retrying a bug only delays the moment someone looks at it.',
    skills: ['background-jobs', 'error-handling'],
  }),
  fnEx({
    slug: 'handle-failure',
    title: 'Retry or dead-letter',
    prompt:
      'Export `handleFailure(job, err, now, { base, cap })` returning a new job with `lastError: err.message` and:\n\n' +
      '- if `err.permanent` is true: `status: "dead"`, `deadReason: "permanent"`, `deadAt: now`;\n' +
      '- else if `job.attempts >= job.maxAttempts`: the same with `deadReason: "exhausted"`;\n' +
      '- otherwise `status: "scheduled"` and `runAt: now + min(cap, base * 2 ** (attempts - 1))`.',
    fn: 'handleFailure',
    cases: [
      { args: [{ id: 'j1', attempts: 1, maxAttempts: 3 }, { message: 'timeout' }, 5000, { base: 1000, cap: 60000 }],
        expect: { id: 'j1', attempts: 1, maxAttempts: 3, lastError: 'timeout', status: 'scheduled', runAt: 6000 } },
      { args: [{ id: 'j2', attempts: 2, maxAttempts: 3 }, { message: '503' }, 0, { base: 1000, cap: 60000 }],
        expect: { id: 'j2', attempts: 2, maxAttempts: 3, lastError: '503', status: 'scheduled', runAt: 2000 } },
      { args: [{ id: 'j3', attempts: 3, maxAttempts: 3 }, { message: '503' }, 9000, { base: 1000, cap: 60000 }],
        expect: { id: 'j3', attempts: 3, maxAttempts: 3, lastError: '503', status: 'dead', deadReason: 'exhausted', deadAt: 9000 } },
      { args: [{ id: 'j4', attempts: 1, maxAttempts: 5 }, { message: 'bad payload', permanent: true }, 100, { base: 1000, cap: 60000 }],
        expect: { id: 'j4', attempts: 1, maxAttempts: 5, lastError: 'bad payload', status: 'dead', deadReason: 'permanent', deadAt: 100 } },
      { args: [{ id: 'j5', attempts: 9, maxAttempts: 20 }, { message: 'x' }, 0, { base: 1000, cap: 30000 }],
        expect: { id: 'j5', attempts: 9, maxAttempts: 20, lastError: 'x', status: 'scheduled', runAt: 30000 } },
    ],
    starter: S('handleFailure(job, err, now, { base, cap })'),
    solution: code`
      export function handleFailure(job, err, now, { base, cap }) {
        const failed = { ...job, lastError: err.message };
        if (err.permanent) return { ...failed, status: 'dead', deadReason: 'permanent', deadAt: now };
        if (job.attempts >= job.maxAttempts) return { ...failed, status: 'dead', deadReason: 'exhausted', deadAt: now };
        return { ...failed, status: 'scheduled', runAt: now + Math.min(cap, base * 2 ** (job.attempts - 1)) };
      }
    `,
    hints: ['Build the shared `failed` object once, then branch.', "Spread the job into a new object so the input is never mutated, and use the job's current `attempts` in the backoff exponent."],
    explanation: 'Recording why a job died (permanent vs exhausted) tells the person reading the DLQ what to do next: exhausted jobs can usually be redriven after an outage, while permanent ones need a fix first.',
    skills: ['background-jobs', 'reliability'],
  }),
  stepsEx({
    slug: 'worked-poison-triage',
    title: 'Triage a growing DLQ',
    prompt: 'Monday morning the DLQ holds 3,200 `send-receipt` jobs. Work through the triage.',
    steps: [
      { text: 'Group entries by name and error signature. Two buckets: 3,150 x "SMTP 421 try again later" (reason exhausted) and 50 x "template receipt_v3 missing" (reason permanent).',
        question: 'What does the large "exhausted" bucket most likely mean?', options: ['A provider outage outlasted the retry window', 'A bug that reached every job in the same deploy', 'Malformed payloads'], answer: 0 },
      { text: 'The provider status page confirms an outage from 02:00 to 05:30. The retry window was about 15 minutes, so every job enqueued in that period ran out of attempts.',
        question: 'Is it safe to redrive the 3,150 jobs now?', options: ['Yes, if the handler is idempotent and the provider has recovered', 'No, they must be deleted', 'Only one at a time, by hand, after reading each stored error message'], answer: 0 },
      { text: 'Redrive them with a fresh attempt count, in batches so the provider is not hit with 3,150 sends at once. The 50 permanent failures are different: a deploy removed `receipt_v3`.',
        question: 'What should happen to the 50 template failures first?', options: ['Fix or restore the template, then redrive them', 'Redrive them immediately', 'Increase maxAttempts so they get more chances to pass'], answer: 0 },
      { text: 'Restore the template, redrive the 50, and add an alert on DLQ growth so the next outage is noticed at 02:05 instead of Monday morning.' },
    ],
    hints: ['Grouping turns thousands of entries into a few decisions.'],
    explanation: 'A DLQ is a work list for humans. Grouping by signature and reason tells you which buckets need a fix and which only need a redrive once the outage is over.',
  }),
  codeEx({
    slug: 'dead-letter-queue',
    title: 'A dead-letter queue',
    prompt:
      'Export `createDeadLetterQueue()` returning:\n\n' +
      '- `add(job, reason, now)`: store a copy of the job with its reason and `deadAt: now`.\n' +
      '- `list({ name } = {})`: copies of the stored entries `{ job, reason, deadAt }`, optionally only those whose `job.name` matches.\n' +
      '- `redrive(predicate, now)`: remove every entry for which `predicate(entry)` is true and return their jobs ready to run again: `status: "queued"`, `attempts: 0`, `runAt: now`, and **no** `lastError` property.\n' +
      '- `purge(olderThanMs, now)`: remove entries with `now - deadAt >= olderThanMs`; return how many were removed.\n' +
      '- `size()`.',
    starter: S('createDeadLetterQueue()'),
    solution: DLQ_SOLUTION,
    tests: [
      t('add, list, and redrive with a fresh attempt count', `${has('createDeadLetterQueue')}
        const dlq = mod.createDeadLetterQueue();
        dlq.add({ id: 'a', name: 'send-receipt', attempts: 5, maxAttempts: 5, status: 'dead', lastError: 'SMTP 421' }, 'exhausted', 100);
        dlq.add({ id: 'b', name: 'resize', attempts: 1, maxAttempts: 5, status: 'dead', lastError: 'bad format' }, 'permanent', 200);
        dlq.add({ id: 'c', name: 'send-receipt', attempts: 5, maxAttempts: 5, status: 'dead', lastError: 'SMTP 421' }, 'exhausted', 300);
        assert.equal(dlq.size(), 3);
        assert.deepStrictEqual(dlq.list({ name: 'resize' }), [{ job: { id: 'b', name: 'resize', attempts: 1, maxAttempts: 5, status: 'dead', lastError: 'bad format' }, reason: 'permanent', deadAt: 200 }]);
        const jobs = dlq.redrive((e) => e.reason === 'exhausted', 1000);
        assert.deepStrictEqual(jobs, [
          { id: 'a', name: 'send-receipt', attempts: 0, maxAttempts: 5, status: 'queued', runAt: 1000 },
          { id: 'c', name: 'send-receipt', attempts: 0, maxAttempts: 5, status: 'queued', runAt: 1000 },
        ]);
        assert.deepStrictEqual(dlq.list().map((e) => e.job.id), ['b']);`),
      t('purge removes old entries; copies protect the store', `${has('createDeadLetterQueue')}
        const dlq = mod.createDeadLetterQueue();
        const job = { id: 'x', name: 'n', attempts: 3, lastError: 'e' };
        dlq.add(job, 'exhausted', 0);
        dlq.add({ id: 'y', name: 'n', attempts: 3 }, 'exhausted', 500);
        job.name = 'changed';
        dlq.list()[0].job.name = 'changed too';
        assert.equal(dlq.list()[0].job.name, 'n');
        assert.equal(dlq.purge(1000, 1000), 1, 'x is exactly 1000 ms old');
        assert.deepStrictEqual(dlq.list().map((e) => e.job.id), ['y']);
        assert.equal(dlq.purge(1000, 1000), 0);
        assert.deepStrictEqual(dlq.redrive(() => false, 0), []);
        assert.equal(dlq.size(), 1);`),
      t('redrive gives the predicate copies and keeps the order of the rest', `${has('createDeadLetterQueue')} const dlq = mod.createDeadLetterQueue(); dlq.add({ id: 'a', name: 'x', attempts: 2 }, 'exhausted', 1); dlq.add({ id: 'b', name: 'y', attempts: 5, lastError: 'boom' }, 'permanent', 2); dlq.add({ id: 'c', name: 'x', attempts: 2 }, 'exhausted', 3); assert.deepStrictEqual(dlq.redrive((e) => { e.job.name = 'mutated'; return false; }, 0), []); assert.deepStrictEqual(dlq.list().map((e) => e.job.name), ['x', 'y', 'x']); assert.deepStrictEqual(dlq.redrive((e) => e.job.id === 'b', 5), [{ id: 'b', name: 'y', attempts: 0, status: 'queued', runAt: 5 }]); assert.deepStrictEqual(dlq.list().map((e) => e.job.id), ['a', 'c']); assert.equal(dlq.purge(100, 100), 0, '99 ms old is kept'); assert.equal(dlq.size(), 2);`),
    ],
    hints: ['Store `{ job: { ...job }, reason, deadAt }` entries.', 'Use rest destructuring to drop `lastError`: `const { lastError, ...rest } = job`.'],
    explanation: 'Redrive must reset `attempts`, or a job that died with 5 of 5 attempts would get no retries at all after the fix. Purging keeps the DLQ from becoming a permanent junk drawer once entries are too old to matter.',
    skills: ['background-jobs'],
  }),
  spotEx({
    slug: 'spot-redrive-attempts',
    title: 'Redriven jobs die instantly',
    prompt: 'After the email outage ended, an operator redrove 3,000 dead jobs. One transient `ECONNRESET` per job sent almost all of them straight back to the DLQ, each after a single try. Click the buggy line.',
    code: code`
      function redrive(entry, now) {
        return {
          ...entry.job,
          status: 'queued',
          attempts: entry.job.attempts,
          runAt: now,
        };
      }`,
    bugLines: [5],
    hints: ['How many attempts did these jobs have left when they died?'],
    explanation: 'The jobs died with `attempts` equal to `maxAttempts`. Line 5 keeps that count, so the first failure after the redrive exhausts them again. Resetting `attempts: 0` gives each redriven job a full retry budget.',
    skills: ['debugging', 'background-jobs'],
  }),
  parsonsEx({
    slug: 'parsons-on-failure',
    title: 'The failure branch',
    prompt: 'Arrange the lines into `onFailure(job, err, now, policy)`: record the error, dead-letter permanent or exhausted jobs, and schedule a backoff retry otherwise.',
    lines: [
      'function onFailure(job, err, now, policy) {',
      '  const failed = { ...job, lastError: err.message };',
      '  if (err.permanent || job.attempts >= job.maxAttempts) {',
      "    return { ...failed, status: 'dead', deadAt: now };",
      '  }',
      "  return { ...failed, status: 'scheduled', runAt: now + Math.min(policy.cap, policy.base * 2 ** (job.attempts - 1)) };",
      '}',
    ],
    distractors: ['  if (err.permanent || job.attempts > job.maxAttempts) {'],
    hints: ['With 3 of 3 attempts used, should the job get another try?'],
    explanation: 'Both outcomes start from `failed`, so it is built first. The dead check uses `>=`; the distractor\'s `>` would grant one extra attempt beyond `maxAttempts`. The retry return is the fallthrough.',
    skills: ['background-jobs', 'reliability'],
  }),
  outputEx({
    slug: 'output-dlq-groups',
    code: code`
      const dead = [
        { name: 'send-email', error: 'SMTP 550 mailbox unavailable' },
        { name: 'resize', error: 'Unsupported format: heic' },
        { name: 'send-email', error: 'SMTP 550 mailbox unavailable' },
        { name: 'resize', error: 'Unsupported format: heic' },
        { name: 'send-email', error: 'Template missing: welcome_v2' },
        { name: 'resize', error: 'Unsupported format: heic' },
      ];
      const groups = new Map();
      for (const d of dead) {
        const key = d.name + ' | ' + d.error;
        groups.set(key, (groups.get(key) ?? 0) + 1);
      }
      for (const [key, count] of [...groups].sort((a, b) => b[1] - a[1])) console.log(count, key);
    `,
    hints: ['Count each distinct name and error pair, then sort by count, largest first.', 'The sort is stable, so equal counts keep first-seen order.'],
    explanation: 'Grouping turns six entries into three buckets, biggest first. The same idea at scale is how you triage a DLQ: fix the bucket that accounts for most of the failures.',
  }),
  fnEx({
    slug: 'group-dead-letters',
    title: 'Group dead letters by signature',
    prompt:
      'Export `groupDeadLetters(entries)`. Each entry is `{ id, name, error }`. The **signature** of an error replaces every run of digits with `#`, so `"user 42 not found"` and `"user 7 not found"` share the signature `"user # not found"`. Return `[{ name, signature, count, ids }]`, one per distinct name and signature pair, with `ids` in input order. Sort by `count` descending, then `name` ascending, then `signature` ascending.',
    fn: 'groupDeadLetters',
    cases: [
      { args: [[
        { id: 1, name: 'send-email', error: 'user 42 not found' }, { id: 2, name: 'resize', error: 'Unsupported format: heic' },
        { id: 3, name: 'send-email', error: 'user 7 not found' }, { id: 4, name: 'resize', error: 'timeout after 30000 ms' },
        { id: 5, name: 'send-email', error: 'user 1000 not found' }, { id: 6, name: 'resize', error: 'Unsupported format: heic' },
      ]], expect: [
        { name: 'send-email', signature: 'user # not found', count: 3, ids: [1, 3, 5] },
        { name: 'resize', signature: 'Unsupported format: heic', count: 2, ids: [2, 6] },
        { name: 'resize', signature: 'timeout after # ms', count: 1, ids: [4] },
      ] },
      { args: [[
        { id: 'a', name: 'b-job', error: 'x' }, { id: 'b', name: 'a-job', error: 'y' }, { id: 'c', name: 'a-job', error: 'x' },
      ]], expect: [
        { name: 'a-job', signature: 'x', count: 1, ids: ['c'] },
        { name: 'a-job', signature: 'y', count: 1, ids: ['b'] },
        { name: 'b-job', signature: 'x', count: 1, ids: ['a'] },
      ] },
      { args: [[]], expect: [] },
    ],
    starter: S('groupDeadLetters(entries)'),
    solution: code`
      export function groupDeadLetters(entries) {
        const groups = new Map();
        for (const e of entries) {
          const signature = e.error.replace(/\\d+/g, '#');
          const key = e.name + '\\u0000' + signature;
          if (!groups.has(key)) groups.set(key, { name: e.name, signature, count: 0, ids: [] });
          const g = groups.get(key);
          g.count += 1;
          g.ids.push(e.id);
        }
        return [...groups.values()].sort((a, b) =>
          b.count - a.count || a.name.localeCompare(b.name) || a.signature.localeCompare(b.signature));
      }
    `,
    hints: ['`error.replace(/\\d+/g, "#")` normalizes the numbers.', 'Key a `Map` on name plus signature.'],
    explanation: 'Normalizing ids out of error messages is the single most useful DLQ triage trick: thousands of unique-looking messages collapse into a handful of real causes, and the sort puts the biggest one first.',
    skills: ['background-jobs', 'data-transformation'],
  }),
  codeEx({
    slug: 'process-with-dlq',
    title: 'Challenge: retries and dead letters end to end',
    difficulty: 3,
    prompt:
      'Export `processWithDlq({ jobs, handlers, base, cap })`, a deterministic simulation with time starting at 0. Each job is `{ id, name, payload, maxAttempts }`; all are ready at time 0. Handlers are **synchronous** functions `(payload, attempt)` that may throw, and running one takes no time.\n\n' +
      'Repeat until no jobs remain: pick the due job (`runAt <= now`) with the smallest `runAt`, ties in input order. If none is due, jump `now` to the earliest `runAt`. Increment its attempt count and run it:\n\n' +
      '- success: completed. Log `"<now> <id>#<attempt> ok"`.\n' +
      '- no handler for the name: dead with error `"no handler for <name>"`.\n' +
      '- throws with `err.permanent` true, or the attempt count reached `maxAttempts`: dead. Log `"<now> <id>#<attempt> dead"`.\n' +
      '- other throws: set `runAt = now + min(cap, base * 2 ** (attempt - 1))` and log `"<now> <id>#<attempt> retry@<runAt>"`.\n\n' +
      'Return `{ completed: [{ id, at, attempts }], dead: [{ id, at, attempts, error }], log }`, each list in the order things happened.',
    starter: S('processWithDlq({ jobs, handlers, base, cap })'),
    solution: code`
      export function processWithDlq({ jobs, handlers, base, cap }) {
        let pending = jobs.map((j, i) => ({ ...j, i, attempts: 0, runAt: 0 }));
        let now = 0;
        const completed = [];
        const dead = [];
        const log = [];
        while (pending.length) {
          const due = pending.filter((j) => j.runAt <= now);
          if (!due.length) {
            now = Math.min(...pending.map((j) => j.runAt));
            continue;
          }
          const job = due.reduce((a, b) => (b.runAt < a.runAt || (b.runAt === a.runAt && b.i < a.i) ? b : a));
          job.attempts += 1;
          const tag = now + ' ' + job.id + '#' + job.attempts;
          const finish = () => { pending = pending.filter((j) => j !== job); };
          try {
            if (!Object.hasOwn(handlers, job.name)) {
              throw Object.assign(new Error('no handler for ' + job.name), { permanent: true });
            }
            handlers[job.name](job.payload, job.attempts);
            completed.push({ id: job.id, at: now, attempts: job.attempts });
            log.push(tag + ' ok');
            finish();
          } catch (err) {
            if (err.permanent || job.attempts >= job.maxAttempts) {
              dead.push({ id: job.id, at: now, attempts: job.attempts, error: err.message });
              log.push(tag + ' dead');
              finish();
            } else {
              job.runAt = now + Math.min(cap, base * 2 ** (job.attempts - 1));
              log.push(tag + ' retry@' + job.runAt);
            }
          }
        }
        return { completed, dead, log };
      }
    `,
    tests: [
      t('flaky, permanent, and exhausted jobs', `${has('processWithDlq')}
        const permanent = (msg) => Object.assign(new Error(msg), { permanent: true });
        const handlers = {
          email: () => {},
          flaky: (p, attempt) => { if (attempt < 3) throw new Error('timeout'); },
          bad: () => { throw permanent('invalid payload'); },
          down: () => { throw new Error('503'); },
        };
        const out = mod.processWithDlq({ base: 100, cap: 300, handlers, jobs: [
          { id: 'a', name: 'email', payload: {}, maxAttempts: 3 },
          { id: 'b', name: 'flaky', payload: {}, maxAttempts: 3 },
          { id: 'c', name: 'bad', payload: {}, maxAttempts: 3 },
          { id: 'd', name: 'down', payload: {}, maxAttempts: 4 },
        ] });
        assert.deepStrictEqual(out.log, ['0 a#1 ok', '0 b#1 retry@100', '0 c#1 dead', '0 d#1 retry@100', '100 b#2 retry@300', '100 d#2 retry@300', '300 b#3 ok', '300 d#3 retry@600', '600 d#4 dead']);
        assert.deepStrictEqual(out.completed, [{ id: 'a', at: 0, attempts: 1 }, { id: 'b', at: 300, attempts: 3 }]);
        assert.deepStrictEqual(out.dead, [{ id: 'c', at: 0, attempts: 1, error: 'invalid payload' }, { id: 'd', at: 600, attempts: 4, error: '503' }]);`),
      t('unknown handlers dead-letter on the first try; payloads reach handlers', `${has('processWithDlq')}
        const seen = [];
        const out = mod.processWithDlq({ base: 50, cap: 50, handlers: { echo: (p, n) => { seen.push([p.v, n]); } }, jobs: [
          { id: 'x', name: 'mystery', payload: {}, maxAttempts: 5 },
          { id: 'y', name: 'echo', payload: { v: 9 }, maxAttempts: 5 },
        ] });
        assert.deepStrictEqual(out.dead, [{ id: 'x', at: 0, attempts: 1, error: 'no handler for mystery' }]);
        assert.deepStrictEqual(out.completed, [{ id: 'y', at: 0, attempts: 1 }]);
        assert.deepStrictEqual(seen, [[9, 1]]);
        assert.deepStrictEqual(mod.processWithDlq({ base: 1, cap: 1, handlers: {}, jobs: [] }), { completed: [], dead: [], log: [] });`),
      t('a later-due job waits while earlier retries run', `${has('processWithDlq')}
        let calls = 0;
        const out = mod.processWithDlq({ base: 1000, cap: 1000, handlers: { once: (p, n) => { calls++; if (n === 1) throw new Error('e'); } }, jobs: [
          { id: 'p', name: 'once', payload: {}, maxAttempts: 2 },
          { id: 'q', name: 'once', payload: {}, maxAttempts: 1 },
        ] });
        assert.deepStrictEqual(out.log, ['0 p#1 retry@1000', '0 q#1 dead', '1000 p#2 ok']);
        assert.equal(calls, 3);`),
    ],
    hints: ['Keep a `pending` array of jobs with `attempts` and `runAt`, plus each job\'s input index for ties.', 'If nothing is due, set `now` to the smallest `runAt` and loop again.', 'Treat a missing handler like a permanent error.'],
    explanation: 'This simulation is the whole failure pipeline in one loop: backoff spaces out retries, permanent errors skip straight to the DLQ, and `maxAttempts` bounds the rest. Because time is simulated, a schedule spanning minutes runs in microseconds and the log can be asserted exactly.',
    skills: ['background-jobs', 'reliability'],
  }),
  fnEx({
    slug: 'plan-redrive',
    title: 'Plan a safe redrive',
    reviewOf: ref(M, 'dead-letters', 'process-with-dlq'),
    prompt:
      'Export `planRedrive(entries, { fixedSignatures, maxPerBatch })`. Each entry is `{ id, name, error, deadAt }`. An entry is eligible when the string `"<name>: <error>"` appears in `fixedSignatures` (causes you have fixed). Return `{ batches, skipped }`: `batches` is an array of id arrays, oldest `deadAt` first (ties in input order), with at most `maxPerBatch` ids per batch; `skipped` lists the ids of ineligible entries in input order.',
    fn: 'planRedrive',
    cases: [
      { args: [[
        { id: 'a', name: 'send-receipt', error: 'SMTP 421', deadAt: 300 }, { id: 'b', name: 'resize', error: 'bad format', deadAt: 100 },
        { id: 'c', name: 'send-receipt', error: 'SMTP 421', deadAt: 100 }, { id: 'd', name: 'send-receipt', error: 'SMTP 421', deadAt: 200 },
        { id: 'e', name: 'send-receipt', error: 'SMTP 421', deadAt: 100 },
      ], { fixedSignatures: ['send-receipt: SMTP 421'], maxPerBatch: 2 }], expect: { batches: [['c', 'e'], ['d', 'a']], skipped: ['b'] } },
      { args: [[{ id: 1, name: 'x', error: 'y', deadAt: 0 }], { fixedSignatures: [], maxPerBatch: 10 }], expect: { batches: [], skipped: [1] } },
      { args: [[
        { id: 1, name: 'x', error: 'y', deadAt: 5 }, { id: 2, name: 'z', error: 'w', deadAt: 1 }, { id: 3, name: 'x', error: 'y', deadAt: 2 },
      ], { fixedSignatures: ['x: y', 'z: w'], maxPerBatch: 5 }], expect: { batches: [[2, 3, 1]], skipped: [] } },
    ],
    starter: S('planRedrive(entries, { fixedSignatures, maxPerBatch })'),
    solution: code`
      export function planRedrive(entries, { fixedSignatures, maxPerBatch }) {
        const fixed = new Set(fixedSignatures);
        const sig = (e) => e.name + ': ' + e.error;
        const eligible = entries.filter((e) => fixed.has(sig(e))).sort((a, b) => a.deadAt - b.deadAt);
        const skipped = entries.filter((e) => !fixed.has(sig(e))).map((e) => e.id);
        const batches = [];
        for (let i = 0; i < eligible.length; i += maxPerBatch) {
          batches.push(eligible.slice(i, i + maxPerBatch).map((e) => e.id));
        }
        return { batches, skipped };
      }
    `,
    hints: ['`Array.prototype.sort` is stable, so equal `deadAt` values keep input order.', 'Chunk the sorted list with `slice(i, i + maxPerBatch)`.'],
    explanation: 'Redriving only fixed causes keeps unfixed poison messages out of the main queue, and batching protects the downstream service from a sudden flood. Oldest first respects the order customers were promised.',
    skills: ['background-jobs'],
  }),
]);

// ---------- Lesson 3: idempotent handlers ----------

const idempotent = lesson('idempotent-handlers', 'Idempotent handlers', `
## At-least-once means "maybe twice"

Leases, retries, and redrives all lead to the same conclusion: **any job can run more than once**. A worker can finish the work and crash before acking. A slow worker can lose its lease while a second worker starts the same job. An operator can redrive a job that had in fact succeeded. Exactly-once *delivery* is not available, so you aim for exactly-once **effect**: handlers that are **idempotent**, meaning running them twice has the same result as running them once.

Ways to get there, from simplest to strongest:

1. **Naturally idempotent operations.** \`SET status = 'paid'\` is safe to repeat; \`balance = balance + 25\` is not. Prefer writing absolute values over increments where you can.
2. **A processed-jobs record.** Before doing the work, insert the job id into a table with a **unique** key, *in the same transaction* as the work's own writes. A duplicate insert finds the row already there, and the job is skipped.
3. **Idempotency keys at the provider.** For side effects outside your database (charging a card, sending an email), pass a stable key such as the job id. Payment providers deduplicate requests that share a key.
4. **Version or sequence checks.** Ignore an event whose sequence number is not newer than the last one applied.

### Worked example: process once with SQLite

\`\`\`js
function processOnce(db, jobId, work) {
  db.exec('BEGIN');
  try {
    const { changes } = db.prepare('INSERT OR IGNORE INTO processed_jobs (job_id) VALUES (?)').run(jobId);
    if (changes === 0) { db.exec('ROLLBACK'); return 'duplicate'; }
    work(db);
    db.exec('COMMIT');
    return 'processed';
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
\`\`\`

\`INSERT OR IGNORE\` reports \`changes === 0\` when the job id already exists, so a second run does nothing. Because the marker and the work commit **together**, a failure rolls back both, and the retry is free to try again. Marking the job done in a separate step, before the work, is the classic mistake: if the work then fails, the retry sees "done" and skips it forever.

### Common mistakes

- Recording "processed" before the side effect succeeds.
- Checking "already done?" and then acting in two steps without a unique constraint, so two concurrent workers both pass the check.
- Building a dedupe key from \`JSON.stringify(payload)\` when key order can differ between producers.
- Incrementing counters in a handler that can be retried.
`, [
  quiz({
    slug: 'quiz-at-least-once',
    prompt: 'Your queue promises at-least-once delivery. What must every handler be prepared for?',
    options: [
      'Running more than once for the same job, even after a previous run succeeded',
      'Never running at all',
      'Running exactly once per job, so handlers need no special care about duplicates',
      'Running only after a manual approval',
    ],
    answer: 0,
    hints: ['What happens if a worker finishes the work and crashes before it acks?'],
    explanation: 'A crash between "work done" and "ack" makes the queue redeliver a job that already took effect. Handlers must make the second run harmless.',
  }),
  flashcard({
    slug: 'card-idempotent',
    front: 'What does it mean for a job handler to be idempotent? Give one safe and one unsafe operation.',
    back: 'Running it twice has the same effect as running it once. `SET status = "paid"` is safe to repeat; `balance = balance + 25` is not.',
    explanation: 'Writing absolute values instead of deltas is often the cheapest way to make a handler idempotent.',
  }),
  outputEx({
    slug: 'output-double-credit',
    code: code`
      const balances = { ada: 100 };
      const processed = new Set();
      function creditNaive(job) {
        balances[job.user] += job.amount;
      }
      function creditOnce(job) {
        if (processed.has(job.id)) return;
        processed.add(job.id);
        balances[job.user] += job.amount;
      }
      const job = { id: 'tx-1', user: 'ada', amount: 25 };
      creditNaive(job);
      creditNaive(job);
      console.log('naive', balances.ada);
      balances.ada = 100;
      creditOnce(job);
      creditOnce(job);
      console.log('once', balances.ada);
    `,
    hints: ['The same job is delivered twice to each version.'],
    explanation: 'The naive handler credits twice (150). The guarded handler remembers the job id and skips the redelivery (125). In a real system the "processed" set must be durable and updated atomically with the credit, which is what the SQLite exercise does.',
  }),
  stepsEx({
    slug: 'worked-idempotent-charge',
    title: 'Making a charge job safe',
    prompt: 'A `charge-order` job calls a payment API and then marks the order paid. Make it safe to run twice. Predict each step.',
    steps: [
      { text: 'Version 1: `await payments.charge(order.total); await db.markPaid(order.id);`. The worker crashes after the charge succeeds but before `markPaid`. The job is redelivered.',
        question: 'What happens on the redelivery?', options: ['The customer is charged a second time', 'Nothing; the payment API remembers the first call', 'The job is skipped'], answer: 0 },
      { text: 'The API has no idea the second call is a repeat. Fix: pass an idempotency key, `payments.charge(order.total, { idempotencyKey: job.id })`. The provider returns the original charge for a repeated key.',
        question: 'Two workers run the job at the same moment (a lease expired). Is the charge still safe?', options: ['Yes, the provider deduplicates by key', 'No, both charges go through', 'Only if both workers share the same process memory'], answer: 0 },
      { text: 'The provider sees the same key twice and charges once. Now `markPaid` runs twice, but `UPDATE orders SET status = \'paid\'` writes an absolute value, so the second run changes nothing.',
        question: 'What if `markPaid` instead did `paid_count = paid_count + 1`?', options: ['The counter would double on a redelivery', 'Still safe', 'It would throw a duplicate key error on redelivery'], answer: 0 },
      { text: 'Increments are not idempotent. Either write absolute values, or record the job id in a processed table with a unique key in the same transaction. Each step of the handler is now safe to repeat, so the whole handler is.' },
    ],
    hints: ['Check each step separately: is it safe to run twice?'],
    explanation: 'A handler is idempotent only if every side effect in it is: external calls through provider idempotency keys, database writes through absolute values or a unique processed-marker.',
  }),
  fnEx({
    slug: 'stable-key',
    title: 'A stable idempotency key',
    prompt: 'Export `idempotencyKey(name, payload)` returning `"<name>:<json>"`, where `<json>` is the payload serialized with **object keys sorted** at every level (arrays keep their order). Two producers that build the same payload with keys in a different order must get the same key.',
    fn: 'idempotencyKey',
    cases: [
      { args: ['send-receipt', { orderId: 5, userId: 9 }], expect: 'send-receipt:{"orderId":5,"userId":9}' },
      { args: ['send-receipt', { userId: 9, orderId: 5 }], expect: 'send-receipt:{"orderId":5,"userId":9}' },
      { args: ['sync', { b: [3, { z: 1, a: 2 }], a: { d: null, c: 'x' } }], expect: 'sync:{"a":{"c":"x","d":null},"b":[3,{"a":2,"z":1}]}' },
      { args: ['ping', 'hello'], expect: 'ping:"hello"' },
      { args: ['batch', [2, 1]], expect: 'batch:[2,1]' },
    ],
    starter: S('idempotencyKey(name, payload)'),
    solution: code`
      function stable(value) {
        if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']';
        if (value && typeof value === 'object') {
          return '{' + Object.keys(value).sort().map((k) => JSON.stringify(k) + ':' + stable(value[k])).join(',') + '}';
        }
        return JSON.stringify(value);
      }

      export function idempotencyKey(name, payload) {
        return name + ':' + stable(payload);
      }
    `,
    hints: ['Write a recursive `stable(value)` that handles arrays, objects, and primitives.', 'For objects, sort `Object.keys(value)` before joining.'],
    explanation: 'Plain `JSON.stringify` follows insertion order, so `{ orderId, userId }` and `{ userId, orderId }` would produce different keys and the dedupe would miss. Sorting keys recursively gives a canonical form.',
    skills: ['idempotency'],
  }),
  codeEx({
    slug: 'with-idempotency',
    title: 'An idempotent handler wrapper',
    prompt:
      'Export `withIdempotency(handler, store)` where `store` is a `Map`. It returns `async (key, payload) => result`:\n\n' +
      '- If the key has already **completed**, return the stored result without calling `handler`.\n' +
      '- If a call with the same key is **in progress**, return the same promise (concurrent duplicates share one run).\n' +
      '- Otherwise call `handler(payload)`. On success remember the result for the key. On failure forget the key (so a retry can run) and reject with the error.',
    starter: S('withIdempotency(handler, store)'),
    solution: code`
      export function withIdempotency(handler, store) {
        return (key, payload) => {
          const entry = store.get(key);
          if (entry?.status === 'done') return Promise.resolve(entry.result);
          if (entry?.status === 'running') return entry.promise;
          const promise = (async () => handler(payload))().then(
            (result) => {
              store.set(key, { status: 'done', result });
              return result;
            },
            (err) => {
              store.delete(key);
              throw err;
            },
          );
          store.set(key, { status: 'running', promise });
          return promise;
        };
      }
    `,
    tests: [
      t('duplicates share or reuse one run', `${has('withIdempotency')}
        const store = new Map(); let calls = 0;
        const run = mod.withIdempotency(async (p) => { calls++; await null; await null; return p.n * 2; }, store);
        const [a, b] = await Promise.all([run('k1', { n: 2 }), run('k1', { n: 2 })]);
        assert.equal(a, 4); assert.equal(b, 4); assert.equal(calls, 1, 'concurrent duplicates share one run');
        assert.equal(await run('k1', { n: 2 }), 4); assert.equal(calls, 1, 'completed keys are not rerun');
        assert.equal(await run('k2', { n: 5 }), 10); assert.equal(calls, 2);`),
      t('failures are forgotten so a retry can run', `${has('withIdempotency')}
        const store = new Map(); let calls = 0; let fail = true;
        const run = mod.withIdempotency(async () => { calls++; if (fail) throw new Error('provider down'); return 'sent'; }, store);
        await assert.rejects(run('k', {}), /provider down/);
        assert.equal(store.has('k'), false);
        fail = false;
        assert.equal(await run('k', {}), 'sent');
        assert.equal(await run('k', {}), 'sent');
        assert.equal(calls, 2);`),
      t('a synchronous throw also counts as a failure', `${has('withIdempotency')}
        const store = new Map();
        const run = mod.withIdempotency(() => { throw new Error('sync boom'); }, store);
        await assert.rejects(run('s', {}), /sync boom/);
        assert.equal(store.has('s'), false);`),
    ],
    hints: ['Store either `{ status: "running", promise }` or `{ status: "done", result }`.', 'Register the running entry before the handler can finish, so a second call made right away sees it.', 'Wrap the handler call in an async function so a synchronous throw becomes a rejection.'],
    explanation: 'Remembering only completed results is not enough: two calls arriving together would both miss the cache and both run. Storing the in-flight promise closes that window. Forgetting failures matters just as much, or one transient error would block the key forever.',
    skills: ['idempotency', 'async-control-flow'],
  }),
  codeEx({
    slug: 'process-once-sql',
    title: 'Process once with a unique marker (SQLite)',
    prompt:
      'Export `processOnce(db, jobId, work)` for a real `node:sqlite` database that has a table `processed_jobs (job_id TEXT PRIMARY KEY)`. In **one transaction**:\n\n' +
      '1. `INSERT OR IGNORE` the job id into `processed_jobs`.\n' +
      '2. If no row was inserted (`changes === 0`), roll back and return `"duplicate"`.\n' +
      '3. Otherwise call `work(db)`, commit, and return `"processed"`.\n\n' +
      'If `work` throws, roll back (so neither the marker nor the work\'s writes remain) and rethrow.',
    starter: S('processOnce(db, jobId, work)'),
    solution: code`
      export function processOnce(db, jobId, work) {
        db.exec('BEGIN');
        try {
          const { changes } = db.prepare('INSERT OR IGNORE INTO processed_jobs (job_id) VALUES (?)').run(jobId);
          if (changes === 0) {
            db.exec('ROLLBACK');
            return 'duplicate';
          }
          work(db);
          db.exec('COMMIT');
          return 'processed';
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      }
    `,
    tests: [
      t('a redelivered job is a duplicate', `${SQLITE}\n${has('processOnce')}
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE processed_jobs (job_id TEXT PRIMARY KEY); CREATE TABLE ledger (id INTEGER PRIMARY KEY, account TEXT NOT NULL, amount INTEGER NOT NULL);');
        const credit = (account, amount) => (d) => d.prepare('INSERT INTO ledger (account, amount) VALUES (?, ?)').run(account, amount);
        assert.equal(mod.processOnce(db, 'job-1', credit('ada', 25)), 'processed');
        assert.equal(mod.processOnce(db, 'job-1', credit('ada', 25)), 'duplicate');
        assert.equal(mod.processOnce(db, 'job-2', credit('ada', 5)), 'processed');
        assert.equal(db.prepare('SELECT SUM(amount) AS s FROM ledger').get().s, 30);`),
      t('a failed run leaves nothing behind and can be retried', `${SQLITE}\n${has('processOnce')}
        const db = new DatabaseSync(':memory:');
        db.exec('CREATE TABLE processed_jobs (job_id TEXT PRIMARY KEY); CREATE TABLE ledger (id INTEGER PRIMARY KEY, account TEXT NOT NULL, amount INTEGER NOT NULL);');
        assert.throws(() => mod.processOnce(db, 'job-3', (d) => { d.prepare('INSERT INTO ledger (account, amount) VALUES (?, ?)').run('ada', 10); throw new Error('provider down'); }), /provider down/);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ledger').get().n, 0, 'work rolled back');
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM processed_jobs').get().n, 0, 'marker rolled back');
        assert.equal(mod.processOnce(db, 'job-3', (d) => d.prepare('INSERT INTO ledger (account, amount) VALUES (?, ?)').run('ada', 10)), 'processed');
        assert.equal(db.prepare('SELECT SUM(amount) AS s FROM ledger').get().s, 10);
        db.exec('BEGIN'); db.exec('COMMIT');`),
      t('a duplicate never calls work and leaves no open transaction', `${SQLITE} ${has('processOnce')} const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE processed_jobs (job_id TEXT PRIMARY KEY); CREATE TABLE ledger (id INTEGER PRIMARY KEY, amount INTEGER NOT NULL);'); let calls = 0; const work = (d) => { calls++; d.prepare('INSERT INTO ledger (amount) VALUES (?)').run(7); }; assert.equal(mod.processOnce(db, 'a', work), 'processed'); assert.equal(mod.processOnce(db, 'a', work), 'duplicate'); assert.equal(calls, 1); db.exec('BEGIN'); db.exec('COMMIT'); assert.equal(mod.processOnce(db, 'b', work), 'processed'); assert.equal(calls, 2); assert.deepStrictEqual(db.prepare('SELECT job_id FROM processed_jobs ORDER BY job_id').all().map((r) => r.job_id), ['a', 'b']);`),
    ],
    hints: ['`db.prepare(sql).run(...)` returns an object with `changes`.', 'Every exit path must end the transaction: COMMIT on success, ROLLBACK on duplicate or error.'],
    explanation: 'The unique primary key makes the duplicate check atomic: two workers inserting the same job id cannot both succeed. Committing the marker together with the work means the database never says "done" for work that did not happen, so failed runs stay retryable.',
    skills: ['idempotency', 'sql-transactions'],
  }),
  fnEx({
    slug: 'apply-in-order',
    title: 'Ignore stale and duplicate events',
    prompt:
      'Balance events arrive at least once and sometimes out of order. Each event is `{ account, seq, balance }`, where `balance` is the **absolute** new balance and `seq` increases per account. Export `applyEvents(state, events)` where `state` is `{ balances, lastSeq }`. Apply each event only if its `seq` is greater than the last applied `seq` for that account (missing means 0). Return a **new** `{ balances, lastSeq, ignored }`, where `ignored` lists the indexes of skipped events.',
    fn: 'applyEvents',
    cases: [
      { args: [{ balances: {}, lastSeq: {} }, [
        { account: 'a', seq: 1, balance: 100 }, { account: 'a', seq: 3, balance: 80 }, { account: 'a', seq: 2, balance: 90 },
        { account: 'b', seq: 1, balance: 5 }, { account: 'a', seq: 3, balance: 80 },
      ]], expect: { balances: { a: 80, b: 5 }, lastSeq: { a: 3, b: 1 }, ignored: [2, 4] } },
      { args: [{ balances: { a: 50 }, lastSeq: { a: 7 } }, [{ account: 'a', seq: 7, balance: 999 }, { account: 'a', seq: 8, balance: 60 }]],
        expect: { balances: { a: 60 }, lastSeq: { a: 8 }, ignored: [0] } },
      { args: [{ balances: { z: 1 }, lastSeq: { z: 1 } }, []], expect: { balances: { z: 1 }, lastSeq: { z: 1 }, ignored: [] } },
    ],
    starter: S('applyEvents(state, events)'),
    solution: code`
      export function applyEvents(state, events) {
        const balances = { ...state.balances };
        const lastSeq = { ...state.lastSeq };
        const ignored = [];
        events.forEach((e, i) => {
          if (e.seq <= (lastSeq[e.account] ?? 0)) {
            ignored.push(i);
            return;
          }
          balances[e.account] = e.balance;
          lastSeq[e.account] = e.seq;
        });
        return { balances, lastSeq, ignored };
      }
    `,
    hints: ['Copy both maps first so the input is not mutated.', 'Compare against `lastSeq[account] ?? 0`.'],
    explanation: 'Absolute values plus sequence numbers make the consumer idempotent and order-tolerant: a duplicate (same seq) and a late arrival (lower seq) are both ignored, and the balance always reflects the newest event.',
    skills: ['idempotency', 'immutability'],
  }),
  parsonsEx({
    slug: 'parsons-process-once',
    title: 'Marker and work in one transaction',
    prompt: 'Arrange the lines so the processed-marker and the work commit together, a duplicate throws `Error("duplicate")`, and any failure rolls back.',
    lines: [
      'function processOnce(db, jobId, work) {',
      "  db.exec('BEGIN');",
      '  try {',
      "    const { changes } = db.prepare('INSERT OR IGNORE INTO processed_jobs (job_id) VALUES (?)').run(jobId);",
      "    if (changes === 0) throw new Error('duplicate');",
      '    work(db);',
      "    db.exec('COMMIT');",
      '  } catch (err) {',
      "    db.exec('ROLLBACK');",
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ["    if (changes === 1) throw new Error('duplicate');"],
    hints: ['The work must only run after the marker insert proved this is the first run.', 'An ignored insert reports zero changed rows.'],
    explanation: '`INSERT OR IGNORE` changes 0 rows when the id exists, so `changes === 0` means duplicate; the distractor inverts that and would block every first run. The work runs only after the check, and COMMIT comes last so a failure anywhere rolls back both writes.',
    skills: ['idempotency', 'sql-transactions'],
  }),
  spotEx({
    slug: 'spot-mark-before-effect',
    title: 'Receipts that never arrive',
    prompt: 'When the mail provider times out, the `send-receipt` job is retried, but the retry returns `"skipped"` and the customer never gets a receipt. Click the two lines that must change.',
    code: code`
      async function sendReceipt(job, { done, mailer }) {
        if (await done.has(job.id)) return 'skipped';
        await done.add(job.id);
        await mailer.send(job.payload.email, 'Your receipt');
        return 'sent';
      }`,
    bugLines: [3, 4],
    hints: ['What does the retry find in `done` after the first run failed?', 'Two lines need to trade places.'],
    explanation: 'Line 3 records the job as done before line 4 has sent anything. When the send throws, the marker stays, so every retry skips. Recording completion only after the side effect succeeds (swap lines 3 and 4) keeps failed jobs retryable. The provider call should also carry an idempotency key, in case the crash happens between the send and the marker.',
    skills: ['debugging', 'idempotency'],
  }),
  codeEx({
    slug: 'idempotent-sender',
    title: 'Challenge: deduplicate deliveries with a TTL',
    difficulty: 3,
    prompt:
      'Export `createIdempotentSender({ send, clock, ttlMs })` returning `{ deliver(key, message), size() }`. `send(message)` is async and returns a provider result.\n\n' +
      '- `deliver` returns a promise of `{ status, result }`.\n' +
      '- First call for a key: call `send`. On success resolve `{ status: "sent", result }` and remember the key as completed at `clock.now()` (the time it finished).\n' +
      '- While that call is in flight, other calls with the same key get **the same promise**.\n' +
      '- A completed key within its TTL (`now < completedAt + ttlMs`) resolves `{ status: "duplicate", result }` without calling `send`.\n' +
      '- Once the TTL has passed, the key is forgotten and a new `deliver` sends again.\n' +
      '- If `send` rejects, forget the key and reject with the same error.\n' +
      '- `size()` returns the number of remembered keys (in flight, or completed and not yet expired).',
    starter: S('createIdempotentSender({ send, clock, ttlMs })'),
    solution: code`
      export function createIdempotentSender({ send, clock, ttlMs }) {
        const entries = new Map();
        const prune = () => {
          const now = clock.now();
          for (const [key, e] of entries) if (e.done && now >= e.completedAt + ttlMs) entries.delete(key);
        };
        return {
          deliver(key, message) {
            prune();
            const e = entries.get(key);
            if (e?.done) return Promise.resolve({ status: 'duplicate', result: e.result });
            if (e) return e.promise;
            const promise = (async () => send(message))().then(
              (result) => {
                entries.set(key, { done: true, result, completedAt: clock.now() });
                return { status: 'sent', result };
              },
              (err) => {
                entries.delete(key);
                throw err;
              },
            );
            entries.set(key, { done: false, promise });
            return promise;
          },
          size() {
            prune();
            return entries.size;
          },
        };
      }
    `,
    tests: [
      t('concurrent duplicates share one send; later duplicates are reported', `${CLOCK}\n${has('createIdempotentSender')}
        const clock = makeClock(0); const sent = [];
        const s = mod.createIdempotentSender({ send: async (m) => { sent.push(m); await null; return 'msg-' + sent.length; }, clock, ttlMs: 1000 });
        const [r1, r2] = await Promise.all([s.deliver('k1', 'hello'), s.deliver('k1', 'hello')]);
        assert.deepStrictEqual(r1, { status: 'sent', result: 'msg-1' });
        assert.deepStrictEqual(r2, r1);
        assert.equal(sent.length, 1);
        assert.deepStrictEqual(await s.deliver('k1', 'hello'), { status: 'duplicate', result: 'msg-1' });
        assert.equal(s.size(), 1);`),
      t('keys expire after the TTL', `${CLOCK}\n${has('createIdempotentSender')}
        const clock = makeClock(500); const sent = [];
        const s = mod.createIdempotentSender({ send: async (m) => { sent.push(m); return 'msg-' + sent.length; }, clock, ttlMs: 1000 });
        await s.deliver('k', 'x');
        clock.advance(999);
        assert.deepStrictEqual(await s.deliver('k', 'x'), { status: 'duplicate', result: 'msg-1' });
        clock.advance(1);
        assert.equal(s.size(), 0, 'expired at completedAt + ttl');
        assert.deepStrictEqual(await s.deliver('k', 'x'), { status: 'sent', result: 'msg-2' });
        assert.equal(sent.length, 2);`),
      t('failures are not remembered', `${CLOCK}\n${has('createIdempotentSender')}
        const clock = makeClock(0); let fail = true; let calls = 0;
        const s = mod.createIdempotentSender({ send: async () => { calls++; if (fail) throw new Error('smtp down'); return 'ok'; }, clock, ttlMs: 1000 });
        await assert.rejects(s.deliver('k2', 'm'), /smtp down/);
        assert.equal(s.size(), 0);
        fail = false;
        assert.deepStrictEqual(await s.deliver('k2', 'm'), { status: 'sent', result: 'ok' });
        assert.equal(calls, 2);`),
    ],
    hints: ['Keep one `Map` from key to either `{ done: false, promise }` or `{ done: true, result, completedAt }`.', 'Prune expired completed entries at the start of `deliver` and `size`.', 'Record `completedAt` inside the success handler, when the send actually finished.'],
    explanation: 'This combines the three behaviors a real deduplicating sender needs: share in-flight work, remember success for long enough to cover redeliveries, and never remember failure. The TTL bounds memory; pick it longer than the longest realistic redelivery delay.',
    skills: ['idempotency', 'background-jobs'],
  }),
  fnEx({
    slug: 'reconcile-charges',
    title: 'Reconcile jobs with the provider',
    reviewOf: ref(M, 'idempotent-handlers', 'idempotent-sender'),
    prompt:
      'After an outage, some `charge` jobs may have charged the card but crashed before recording it. Every charge was sent with the job id as its idempotency key. Export `reconcile(jobs, providerCharges)`. `jobs` is `[{ id, status }]` with status `"pending"` or `"completed"`; `providerCharges` is `[{ idempotencyKey, amount }]`. Return:\n\n' +
      '- `markCompleted`: ids of **pending** jobs the provider already charged (record them, do not charge again);\n' +
      '- `retry`: ids of pending jobs with no charge;\n' +
      '- `orphans`: provider keys that match no job at all.\n\n' +
      'Keep input order in every list.',
    fn: 'reconcile',
    cases: [
      { args: [[{ id: 'j1', status: 'pending' }, { id: 'j2', status: 'pending' }, { id: 'j3', status: 'completed' }, { id: 'j4', status: 'pending' }],
        [{ idempotencyKey: 'j2', amount: 500 }, { idempotencyKey: 'j3', amount: 100 }, { idempotencyKey: 'j9', amount: 70 }]],
        expect: { markCompleted: ['j2'], retry: ['j1', 'j4'], orphans: ['j9'] } },
      { args: [[], [{ idempotencyKey: 'x', amount: 1 }]], expect: { markCompleted: [], retry: [], orphans: ['x'] } },
      { args: [[{ id: 'a', status: 'completed' }], []], expect: { markCompleted: [], retry: [], orphans: [] } },
    ],
    starter: S('reconcile(jobs, providerCharges)'),
    solution: code`
      export function reconcile(jobs, providerCharges) {
        const charged = new Set(providerCharges.map((c) => c.idempotencyKey));
        const known = new Set(jobs.map((j) => j.id));
        const pending = jobs.filter((j) => j.status === 'pending');
        return {
          markCompleted: pending.filter((j) => charged.has(j.id)).map((j) => j.id),
          retry: pending.filter((j) => !charged.has(j.id)).map((j) => j.id),
          orphans: providerCharges.filter((c) => !known.has(c.idempotencyKey)).map((c) => c.idempotencyKey),
        };
      }
    `,
    hints: ['Build a `Set` of charged keys and a `Set` of known job ids.', "Completed jobs appear in neither `markCompleted` nor `retry`, but their keys still count as known, so a charge for a completed job is not an orphan."],
    explanation: 'Using the job id as the provider idempotency key is what makes reconciliation possible: the provider\'s records can be joined back to your jobs. Pending-but-charged jobs are recorded, not recharged, and orphans need a human because no job explains them.',
    skills: ['idempotency', 'data-transformation'],
  }),
]);

export default module_(M, 'Retries, Dead Letters & Idempotency', [backoff, deadLetters, idempotent]);
