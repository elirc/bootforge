import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, FAKE, CLOCK } from './_api.mjs';

const M = 'limits-pagination';

const DATE = 'Wed, 21 Oct 2026 07:28:00 GMT';
const DATE_MS = Date.parse(DATE);

function parseLinkRef(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(',')) {
    const m = part.match(/<([^>]*)>\s*;\s*rel="?([^";]+)"?/);
    if (!m) continue;
    for (const rel of m[2].trim().split(/\s+/)) out[rel] = m[1];
  }
  return out;
}

// ---------- Lesson 5: handling 429 and Retry-After ----------

const rateLimits = lesson('rate-limits', 'Handling 429 and Retry-After', `
## Living inside someone else's limits

Every serious API limits how fast you can call it: 100 requests per second, 10,000 per day, 5 concurrent uploads. When you go over, you get **429 Too Many Requests**. A well-behaved client does three things:

1. **Reads the limit headers** on every response, so it knows how close it is.
2. **Honors \`Retry-After\`** on a 429 (and on 503). The value is either a number of **seconds** (\`Retry-After: 30\`) or an **HTTP date** (\`Retry-After: Wed, 21 Oct 2026 07:28:00 GMT\`).
3. **Paces itself** so it rarely hits the limit at all.

Common limit headers (names vary by provider):

| header | meaning |
|---|---|
| \`x-ratelimit-limit\` | requests allowed per window |
| \`x-ratelimit-remaining\` | requests left in this window |
| \`x-ratelimit-reset\` | when the window resets, often **epoch seconds** |
| \`ratelimit-reset\` | the newer IETF style: **seconds from now** |

Read the provider's docs: one provider's "reset" is a timestamp and another's is a duration.

### Worked example: honoring Retry-After

\`\`\`js
function retryAfterMs(value, nowMs) {
  if (value == null || String(value).trim() === '') return null;
  const text = String(value).trim();
  if (/^[0-9]+$/.test(text)) return Number(text) * 1000;   // seconds
  const at = Date.parse(text);                              // HTTP date
  return Number.isNaN(at) ? null : Math.max(0, at - nowMs);
}
retryAfterMs('120', 0);   // 120000
\`\`\`

The function handles both forms, converts **seconds to milliseconds**, and never returns a negative wait when a date is already in the past. Returning \`null\` for junk lets the caller fall back to its own backoff.

### Common mistakes

- Treating \`Retry-After: 30\` as 30 milliseconds and retrying immediately (and getting banned for it).
- Retrying a 429 in a tight loop with no wait.
- Ignoring \`remaining: 0\` and sending the next request anyway.
- Pacing with a fixed sleep after each call, which wastes time when calls are slow and is too fast when they are quick.
`, [
  quiz({
    slug: 'quiz-429-meaning',
    prompt: 'You receive `429 Too Many Requests` with `Retry-After: 20`. What should your client do?',
    options: [
      'Wait at least 20 seconds before sending that request again',
      'Retry immediately with a new API key',
      'Wait 20 milliseconds, then retry',
      'Treat it as a permanent failure, drop the request and alert on-call',
    ],
    answer: 0,
    hints: ['Retry-After as a number is measured in seconds.'],
    explanation: 'A 429 means "not now", not "never". `Retry-After` in its numeric form is in seconds, so you wait 20 000 ms. Rotating keys to dodge a limit usually breaks the provider\'s terms.',
  }),
  outputEx({
    slug: 'output-retry-after',
    title: 'Two forms of Retry-After',
    code: code`
      const now = Date.parse('Wed, 21 Oct 2026 07:27:50 GMT');
      function wait(value) {
        if (/^[0-9]+$/.test(value)) return Number(value) * 1000;
        const at = Date.parse(value);
        return Number.isNaN(at) ? null : Math.max(0, at - now);
      }
      console.log(wait('3'));
      console.log(wait('Wed, 21 Oct 2026 07:28:00 GMT'));
      console.log(wait('Wed, 21 Oct 2026 07:27:00 GMT'));
      console.log(wait('later'));`,
    hints: ['The "now" in this snippet is 07:27:50.'],
    explanation: '`"3"` is seconds, so 3000 ms. The first date is 10 seconds after now, so 10000 ms. The second date is already in the past, so the wait is clamped to 0 instead of going negative. `"later"` is neither form, so the function returns `null` and the caller uses its own backoff.',
  }),
  flashcard({
    slug: 'card-retry-after-forms',
    front: 'What two forms can a `Retry-After` header take?',
    back: 'A whole number of **seconds** (`Retry-After: 120`) or an **HTTP date** (`Retry-After: Wed, 21 Oct 2026 07:28:00 GMT`). Convert both to a wait in milliseconds.',
    explanation: 'Clients that only handle one form break the day a provider sends the other.',
  }),
  stepsEx({
    slug: 'worked-rate-headers',
    title: 'Reading rate-limit headers',
    prompt: 'A response arrives at `now = 1_760_000_000_000` ms with `x-ratelimit-limit: 100`, `x-ratelimit-remaining: 0`, `x-ratelimit-reset: 1760000042`. Decide what to do next.',
    steps: [
      { text: 'The limit is 100 per window and none are left, so the next request would likely get a 429.',
        question: 'What unit is `x-ratelimit-reset` here?', options: ['Epoch seconds', 'Milliseconds from now', 'Seconds from now'], answer: 0 },
      { text: '1760000042 has 10 digits and is close to the current time in seconds, so it is an **epoch-seconds** timestamp. Convert it: `1760000042 * 1000 = 1_760_000_042_000` ms.',
        question: 'How long should the client wait before the next call?', options: ['42 000 ms', '42 ms', '1 760 000 042 000 ms'], answer: 0 },
      { text: 'The wait is `resetAt - now = 42 000` ms. Waiting **before** sending avoids a guaranteed 429.',
        question: 'What should happen if the computed wait were negative?', options: ['Clamp it to 0 and send now', 'Wait the absolute value of it', 'Throw an error'], answer: 0 },
      { text: 'A negative wait means the window already reset (or the clocks differ a little), so send immediately. A client that reads these headers proactively rarely sees a 429 at all.' },
    ],
    hints: ['Compare the reset value with the current time in seconds.'],
    explanation: 'Proactive pacing uses the headers on every successful response, not just on 429s. Getting the unit right (epoch seconds versus a duration) is the step that most often goes wrong.',
  }),
  fnEx({
    slug: 'parse-retry-after',
    title: 'Parse Retry-After',
    prompt: 'Export `parseRetryAfter(value, nowMs)` returning a wait in milliseconds, or `null`. Return `null` for `null`, `undefined`, or blank values. If the trimmed value is all digits, it is seconds. Otherwise try `Date.parse`; return `null` if that is `NaN`, else `Math.max(0, date - nowMs)`.',
    fn: 'parseRetryAfter',
    cases: [
      { args: ['120', 0], expect: 120000 },
      { args: [' 3 ', 0], expect: 3000 },
      { args: [DATE, DATE_MS - 5000], expect: 5000 },
      { args: [DATE, DATE_MS + 1000], expect: 0 },
      { args: ['soon', 0], expect: null },
      { args: [null, 0], expect: null },
      { args: ['  ', 0], expect: null },
    ],
    starter: S('parseRetryAfter(value, nowMs)'),
    solution: code`
      export function parseRetryAfter(value, nowMs) {
        if (value === null || value === undefined) return null;
        const text = String(value).trim();
        if (text === '') return null;
        if (/^[0-9]+$/.test(text)) return Number(text) * 1000;
        const at = Date.parse(text);
        if (Number.isNaN(at)) return null;
        return Math.max(0, at - nowMs);
      }
    `,
    hints: ['Test for digits with `/^[0-9]+$/` before trying a date.', 'Clamp past dates to 0.'],
    explanation: 'Digits first, because `Date.parse` accepts some numeric strings as dates. Returning `null` for anything unusable lets the caller fall back to its own backoff instead of crashing or retrying instantly.',
    skills: ['rate-limiting', 'http-semantics'],
  }),
  fnEx({
    slug: 'read-rate-limit',
    title: 'Read rate-limit headers',
    prompt: 'Export `readRateLimit(headers, nowMs)` returning `{ limit, remaining, resetAt }` as numbers (ms for `resetAt`), with `null` for anything missing. Read `x-ratelimit-limit` and `x-ratelimit-remaining`. For the reset, `x-ratelimit-reset` is **epoch seconds**; if it is missing, `ratelimit-reset` is **seconds from now**.',
    fn: 'readRateLimit',
    cases: [
      { args: [{ 'x-ratelimit-limit': '100', 'x-ratelimit-remaining': '7', 'x-ratelimit-reset': '1760000042' }, 1760000000000], expect: { limit: 100, remaining: 7, resetAt: 1760000042000 } },
      { args: [{ 'x-ratelimit-remaining': '0', 'ratelimit-reset': '30' }, 5000], expect: { limit: null, remaining: 0, resetAt: 35000 } },
      { args: [{ 'content-type': 'application/json' }, 0], expect: { limit: null, remaining: null, resetAt: null } },
    ],
    starter: S('readRateLimit(headers, nowMs)'),
    solution: code`
      const num = (v) => (v === undefined ? null : Number(v));

      export function readRateLimit(headers, nowMs) {
        let resetAt = null;
        if (headers['x-ratelimit-reset'] !== undefined) resetAt = Number(headers['x-ratelimit-reset']) * 1000;
        else if (headers['ratelimit-reset'] !== undefined) resetAt = nowMs + Number(headers['ratelimit-reset']) * 1000;
        return { limit: num(headers['x-ratelimit-limit']), remaining: num(headers['x-ratelimit-remaining']), resetAt };
      }
    `,
    hints: ['Header values are strings; convert them with `Number`.', 'Keep `0` remaining as `0`, not `null`.'],
    explanation: 'Normalizing two header conventions into one absolute `resetAt` lets the rest of the client compare against the clock without caring which style the provider uses. Careful with `0`: it is the most important value here, so never use `||` to default it.',
    skills: ['rate-limiting'],
  }),
  fnEx({
    slug: 'wait-before-next',
    title: 'How long before the next call?',
    prompt: 'Export `waitBeforeNext(info, nowMs)` where `info` is `{ remaining, resetAt }` (either may be `null`). Return `0` when `remaining` is `null` or greater than 0. When `remaining` is 0, return `Math.max(0, resetAt - nowMs)`, or `1000` if `resetAt` is `null`.',
    fn: 'waitBeforeNext',
    cases: [
      { args: [{ remaining: 5, resetAt: 9000 }, 1000], expect: 0 },
      { args: [{ remaining: null, resetAt: null }, 1000], expect: 0 },
      { args: [{ remaining: 0, resetAt: 9000 }, 1000], expect: 8000 },
      { args: [{ remaining: 0, resetAt: 500 }, 1000], expect: 0 },
      { args: [{ remaining: 0, resetAt: null }, 1000], expect: 1000 },
    ],
    starter: S('waitBeforeNext(info, nowMs)'),
    solution: code`
      export function waitBeforeNext({ remaining, resetAt }, nowMs) {
        if (remaining === null || remaining > 0) return 0;
        if (resetAt === null) return 1000;
        return Math.max(0, resetAt - nowMs);
      }
    `,
    hints: ['Unknown remaining means you have no reason to wait.', "Return `0` early when `remaining === null || remaining > 0`; otherwise return `resetAt === null ? 1000 : Math.max(0, resetAt - nowMs)`."],
    explanation: 'Waiting only when the budget is exhausted keeps the client fast in the common case. The 1-second fallback is a cautious guess when the provider says "zero left" but not when it resets.',
    skills: ['rate-limiting'],
  }),
  parsonsEx({
    slug: 'parsons-honor-retry-after',
    title: 'Retry a 429 politely',
    prompt: 'Arrange the lines into `sendWithRateLimit(req)`, which retries a 429 up to 3 times, waiting for `Retry-After` (seconds) or 1 second when it is missing.',
    lines: [
      'async function sendWithRateLimit(req) {',
      '  for (let attempt = 1; ; attempt++) {',
      '    const res = await transport(req);',
      '    if (res.status !== 429 || attempt > 3) return res;',
      "    const seconds = Number(res.headers['retry-after'] ?? 1);",
      '    await sleep(seconds * 1000);',
      '  }',
      '}',
    ],
    distractors: ['    await sleep(seconds);'],
    hints: ['`sleep` takes milliseconds.'],
    explanation: 'The loop returns anything that is not a 429 (or the last 429 once retries run out), then waits the requested time before trying again. The distractor sleeps 30 ms for `Retry-After: 30`, which hammers the provider.',
    skills: ['rate-limiting'],
  }),
  spotEx({
    slug: 'spot-retry-after-units',
    title: 'Banned for retrying too fast',
    prompt: 'After a burst of traffic, the provider suspends the API key for abuse. Logs show each 429 (with `Retry-After: 10`) was retried about 10 ms later. Click the buggy line.',
    code: code`
      async function call(req) {
        let res = await transport(req);
        while (res.status === 429) {
          const wait = Number(res.headers['retry-after']);
          await sleep(wait);
          res = await transport(req);
        }
        return res;
      }`,
    bugLines: [4],
    hints: ['What unit is the header in, and what unit does `sleep` expect?'],
    explanation: 'Line 4 reads `Retry-After` (seconds) and uses it as milliseconds. The fix is `Number(res.headers["retry-after"]) * 1000` on that line. The loop also has no retry limit, which is worth fixing next.',
    skills: ['debugging', 'rate-limiting'],
  }),
  matchEx({
    slug: 'match-rate-headers',
    title: 'Rate-limit headers',
    prompt: 'Match each header with what it tells you.',
    pairs: [
      ['`x-ratelimit-limit: 100`', 'Requests allowed in each window'],
      ['`x-ratelimit-remaining: 0`', 'No requests left in the current window'],
      ['`x-ratelimit-reset: 1760000042`', 'Epoch second when the window resets'],
      ['`ratelimit-reset: 42`', 'Seconds until the window resets'],
      ['`retry-after: 30`', 'Wait this many seconds before retrying'],
    ],
    hints: ['Two headers describe the reset in different units.'],
    explanation: 'The limit and remaining headers describe your budget. The two reset styles differ in one crucial way: an absolute timestamp versus a relative duration. `Retry-After` is the provider telling you directly when to come back.',
  }),
  codeEx({
    slug: 'throttle',
    title: 'Space out calls with a throttle',
    prompt: 'Export `createThrottle({ minIntervalMs, clock, sleep })` returning `run(fn)`. Calls may arrive at the same time. Each call waits its turn so that the **start** of each `fn` is at least `minIntervalMs` after the previous start, using `sleep` for any wait, then returns whatever `fn()` returns. The first call starts immediately. Starts happen in call order.',
    starter: S('createThrottle({ minIntervalMs, clock, sleep })'),
    solution: code`
      export function createThrottle({ minIntervalMs, clock, sleep }) {
        let chain = Promise.resolve();
        let nextStart = -Infinity;
        return function run(fn) {
          const slot = chain.then(async () => {
            const wait = nextStart - clock.now();
            if (wait > 0) await sleep(wait);
            nextStart = clock.now() + minIntervalMs;
          });
          chain = slot;
          return slot.then(() => fn());
        };
      }
    `,
    tests: [
      t('concurrent calls are spaced out', `${has('createThrottle')}${CLOCK}
        const clock = makeClock(0); const starts = [];
        const run = mod.createThrottle({ minIntervalMs: 250, clock, sleep: clock.sleep });
        const out = await Promise.all(['a', 'b', 'c'].map((x) => run(async () => { starts.push(clock.now()); return x.toUpperCase(); })));
        assert.deepStrictEqual(out, ['A', 'B', 'C']);
        assert.deepStrictEqual(starts, [0, 250, 500]);`),
      t('no wait when calls are already far apart', `${has('createThrottle')}${CLOCK}
        const clock = makeClock(0);
        const run = mod.createThrottle({ minIntervalMs: 100, clock, sleep: clock.sleep });
        await run(async () => 1);
        clock.advance(500);
        await run(async () => 2);
        clock.advance(40);
        await run(async () => 3);
        assert.deepStrictEqual(clock.sleeps, [60]);`),
      { name: "a late call waits only the remaining gap", code: "assert.equal(typeof mod.createThrottle, 'function', 'export a function named createThrottle');\nlet now = 0;\nconst sleeps = [];\nconst clock = { now: () => now };\nconst sleep = async (ms) => { sleeps.push(ms); now += ms; };\nconst run = mod.createThrottle({ minIntervalMs: 100, clock, sleep });\nconst starts = [];\nawait run(async () => { starts.push(now); });\nnow += 30;\nconst out = await Promise.all([1, 2].map((x) => run(async () => { starts.push(now); return x * 10; })));\nassert.deepStrictEqual(out, [10, 20]);\nassert.deepStrictEqual(starts, [0, 100, 200]);\nassert.deepStrictEqual(sleeps, [70, 100]);" },
    ],
    hints: ['Chain each call onto the previous one so they take turns.', 'Remember when the next start is allowed, not when the last call finished.'],
    explanation: 'Pacing by start time keeps throughput steady: a slow call does not add extra delay, and a burst is smoothed into one call per interval. Chaining Promises keeps the order fair without any locks.',
    skills: ['rate-limiting', 'async-control-flow'],
  }),
  codeEx({
    slug: 'daily-quota',
    title: 'A daily quota tracker',
    prompt: 'Some APIs sell a fixed number of calls per UTC day. Export `createDailyQuota({ limit, clock })` returning `{ tryConsume(n = 1), remaining() }`. The quota resets whenever the UTC day changes (`Math.floor(clock.now() / 86400000)`). `tryConsume` takes `n` units and returns `true` only if all `n` fit; otherwise it takes nothing and returns `false`.',
    starter: S('createDailyQuota({ limit, clock })'),
    solution: code`
      const DAY = 86400000;

      export function createDailyQuota({ limit, clock }) {
        let day = Math.floor(clock.now() / DAY);
        let used = 0;
        function roll() {
          const today = Math.floor(clock.now() / DAY);
          if (today !== day) {
            day = today;
            used = 0;
          }
        }
        return {
          tryConsume(n = 1) {
            roll();
            if (used + n > limit) return false;
            used += n;
            return true;
          },
          remaining() {
            roll();
            return limit - used;
          },
        };
      }
    `,
    tests: [
      t('consumes and refuses', `${has('createDailyQuota')}${CLOCK}
        const clock = makeClock(Date.UTC(2026, 9, 17, 10));
        const q = mod.createDailyQuota({ limit: 5, clock });
        assert.equal(q.tryConsume(), true);
        assert.equal(q.tryConsume(3), true);
        assert.equal(q.remaining(), 1);
        assert.equal(q.tryConsume(2), false, 'all or nothing');
        assert.equal(q.remaining(), 1);
        assert.equal(q.tryConsume(), true);
        assert.equal(q.tryConsume(), false);`),
      t('resets at UTC midnight', `${has('createDailyQuota')}${CLOCK}
        const clock = makeClock(Date.UTC(2026, 9, 17, 23, 59, 59, 999));
        const q = mod.createDailyQuota({ limit: 2, clock });
        q.tryConsume(2);
        assert.equal(q.remaining(), 0);
        clock.advance(1);
        assert.equal(q.remaining(), 2);
        assert.equal(q.tryConsume(), true);`),
      { name: "all or nothing, exact fits, and the last millisecond of a day", code: "assert.equal(typeof mod.createDailyQuota, 'function', 'export a function named createDailyQuota');\nlet now = 86400000 * 3 + 5;\nconst q = mod.createDailyQuota({ limit: 5, clock: { now: () => now } });\nassert.equal(q.tryConsume(3), true);\nassert.equal(q.tryConsume(3), false, 'all or nothing');\nassert.equal(q.remaining(), 2);\nassert.equal(q.tryConsume(2), true, 'an exact fit is allowed');\nassert.equal(q.tryConsume(), false);\nnow = 86400000 * 4 - 1;\nassert.equal(q.remaining(), 0, 'still the same UTC day');\nnow = 86400000 * 4;\nassert.equal(q.remaining(), 5);" },
    ],
    hints: ['Check for a new day at the start of every method.', "Keep the current day number and a `used` count; when `Math.floor(clock.now() / 86400000)` changes, reset `used`. `tryConsume(n)` succeeds only if `used + n <= limit`."],
    explanation: 'Refusing a batch that does not fit, instead of half-consuming it, keeps quota accounting honest. Rolling over lazily (on the next call) means no timer is needed, and the fake clock proves the exact midnight boundary.',
    skills: ['rate-limiting', 'closures'],
  }),
  codeEx({
    slug: 'rate-aware-transport',
    title: 'Challenge: a rate-limit-aware transport',
    difficulty: 3,
    prompt:
      'Export `createRateAwareTransport({ transport, clock, sleep, maxRetries = 3, maxWaitMs = 60000 })` and a class `RateLimitError extends Error` (with `name = \'RateLimitError\'` and a `retryAfterMs` property). The returned transport:\n\n' +
      '1. **Before** each request (including retries): if the last seen `x-ratelimit-remaining` was `0` and `clock.now()` is before the last seen reset (`x-ratelimit-reset`, epoch seconds), wait until the reset. If that wait exceeds `maxWaitMs`, throw a `RateLimitError` instead.\n' +
      '2. **After** each response, update the remembered remaining/reset from the headers when present.\n' +
      '3. On **429**: the wait is `Retry-After` (seconds or HTTP date, see `parseRetryAfter`), or `1000 * 2 ** retriesSoFar` when absent. If the wait exceeds `maxWaitMs`, throw a `RateLimitError` with that `retryAfterMs`. Otherwise sleep and retry. After `maxRetries` retries, return the 429.\n' +
      '4. Any other response is returned.',
    starter: 'export class RateLimitError extends Error {\n  // your code here\n}\n\n' + S('createRateAwareTransport({ transport, clock, sleep, maxRetries = 3, maxWaitMs = 60000 })'),
    solution: code`
      export class RateLimitError extends Error {
        constructor(retryAfterMs) {
          super('rate limited; retry after ' + retryAfterMs + 'ms');
          this.name = 'RateLimitError';
          this.retryAfterMs = retryAfterMs;
        }
      }

      function parseRetryAfter(value, nowMs) {
        if (value === undefined || value === null) return null;
        const text = String(value).trim();
        if (text === '') return null;
        if (/^[0-9]+$/.test(text)) return Number(text) * 1000;
        const at = Date.parse(text);
        return Number.isNaN(at) ? null : Math.max(0, at - nowMs);
      }

      export function createRateAwareTransport({ transport, clock, sleep, maxRetries = 3, maxWaitMs = 60000 }) {
        let remaining = null;
        let resetAt = null;
        return async function send(req) {
          for (let retries = 0; ; retries++) {
            if (remaining === 0 && resetAt !== null && clock.now() < resetAt) {
              const wait = resetAt - clock.now();
              if (wait > maxWaitMs) throw new RateLimitError(wait);
              await sleep(wait);
            }
            const res = await transport(req);
            const h = res.headers ?? {};
            if (h['x-ratelimit-remaining'] !== undefined) remaining = Number(h['x-ratelimit-remaining']);
            if (h['x-ratelimit-reset'] !== undefined) resetAt = Number(h['x-ratelimit-reset']) * 1000;
            if (res.status !== 429 || retries >= maxRetries) return res;
            const wait = parseRetryAfter(h['retry-after'], clock.now()) ?? 1000 * 2 ** retries;
            if (wait > maxWaitMs) throw new RateLimitError(wait);
            await sleep(wait);
          }
        };
      }
    `,
    tests: [
      t('429 with Retry-After seconds, then success', `${has('createRateAwareTransport')}${FAKE}${CLOCK}
        const clock = makeClock(0);
        const tr = fakeTransport([res(429, {}, { 'retry-after': '2' }), res(200, { ok: true })]);
        const send = mod.createRateAwareTransport({ transport: tr, clock, sleep: clock.sleep });
        const r = await send({ method: 'GET', url: '/a', headers: {} });
        assert.equal(r.status, 200);
        assert.deepStrictEqual(clock.sleeps, [2000]);`),
      t('backoff without Retry-After and giving back the last 429', `${has('createRateAwareTransport')}${FAKE}${CLOCK}
        const clock = makeClock(0);
        const tr = fakeTransport([res(429, {}), res(429, {}), res(429, {})]);
        const send = mod.createRateAwareTransport({ transport: tr, clock, sleep: clock.sleep, maxRetries: 2 });
        const r = await send({ method: 'GET', url: '/a', headers: {} });
        assert.equal(r.status, 429);
        assert.equal(tr.calls.length, 3);
        assert.deepStrictEqual(clock.sleeps, [1000, 2000]);`),
      t('HTTP-date Retry-After and too-long waits throw', `${has('createRateAwareTransport')}${has('RateLimitError')}${FAKE}${CLOCK}
        const now = Date.parse('Wed, 21 Oct 2026 07:28:00 GMT');
        const clock = makeClock(now);
        const tr = fakeTransport([res(429, {}, { 'retry-after': 'Wed, 21 Oct 2026 07:28:05 GMT' }), res(200, {})]);
        await mod.createRateAwareTransport({ transport: tr, clock, sleep: clock.sleep })({ method: 'GET', url: '/a', headers: {} });
        assert.deepStrictEqual(clock.sleeps, [5000]);
        const tr2 = fakeTransport([res(429, {}, { 'retry-after': '3600' })]);
        await assert.rejects(mod.createRateAwareTransport({ transport: tr2, clock, sleep: clock.sleep })({ method: 'GET', url: '/a', headers: {} }), (e) => e instanceof mod.RateLimitError && e instanceof Error && e.name === 'RateLimitError' && e.retryAfterMs === 3600000);`),
      t('waits proactively when remaining hits 0', `${has('createRateAwareTransport')}${FAKE}${CLOCK}
        const clock = makeClock(1_000_000);
        const tr = fakeTransport([res(200, {}, { 'x-ratelimit-remaining': '1', 'x-ratelimit-reset': '1010' }), res(200, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1010' }), res(200, {}, { 'x-ratelimit-remaining': '99', 'x-ratelimit-reset': '1070' })]);
        const send = mod.createRateAwareTransport({ transport: tr, clock, sleep: clock.sleep });
        await send({ method: 'GET', url: '/1', headers: {} });
        await send({ method: 'GET', url: '/2', headers: {} });
        assert.deepStrictEqual(clock.sleeps, [], 'remaining was 1 before the second call');
        await send({ method: 'GET', url: '/3', headers: {} });
        assert.deepStrictEqual(clock.sleeps, [10000], 'waited for the reset before the third call');
        clock.advance(5);
        await send({ method: 'GET', url: '/4', headers: {} }).catch(() => {});
        assert.deepStrictEqual(clock.sleeps, [10000], 'budget refilled, no wait');`),
      t('proactive wait longer than maxWaitMs throws', `${has('createRateAwareTransport')}${FAKE}${CLOCK}
        const clock = makeClock(0);
        const tr = fakeTransport([res(200, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '600' })]);
        const send = mod.createRateAwareTransport({ transport: tr, clock, sleep: clock.sleep, maxWaitMs: 5000 });
        await send({ method: 'GET', url: '/1', headers: {} });
        await assert.rejects(send({ method: 'GET', url: '/2', headers: {} }), (e) => e.name === 'RateLimitError' && e.retryAfterMs === 600000);
        assert.equal(tr.calls.length, 1, 'the second request was never sent');`),
    ],
    hints: ['Keep `remaining` and `resetAt` in the closure so every request shares them.', 'Do the proactive check at the top of the loop, so retries respect it too.', 'Reuse your `parseRetryAfter` for both header forms.'],
    explanation: 'Reactive handling (429 plus Retry-After) and proactive pacing (remaining plus reset) work together: the client slows down before it is told to, and recovers correctly when it is. Throwing a typed error when the wait is too long lets a caller choose to queue the work for later instead of blocking a web request for an hour.',
    skills: ['rate-limiting', 'reliability'],
  }),
  codeEx({
    slug: 'token-bucket',
    title: 'A client-side token bucket',
    reviewOf: ref(M, 'rate-limits', 'rate-aware-transport'),
    prompt: 'Pace your own calls so you never hit the provider\'s limit. Export `createTokenBucket({ capacity, refillPerSec, clock })` returning `{ tryTake(), msUntilAvailable() }`. The bucket starts full. Tokens refill continuously: on each call, add `elapsedMs * refillPerSec / 1000` tokens (capped at `capacity`). `tryTake()` removes one token and returns `true` if at least one is available, else returns `false`. `msUntilAvailable()` returns `0` if a token is available now, otherwise `Math.ceil` of the milliseconds until one will be.',
    starter: S('createTokenBucket({ capacity, refillPerSec, clock })'),
    solution: code`
      export function createTokenBucket({ capacity, refillPerSec, clock }) {
        let tokens = capacity;
        let last = clock.now();
        function refill() {
          const now = clock.now();
          tokens = Math.min(capacity, tokens + ((now - last) * refillPerSec) / 1000);
          last = now;
        }
        return {
          tryTake() {
            refill();
            if (tokens >= 1) {
              tokens -= 1;
              return true;
            }
            return false;
          },
          msUntilAvailable() {
            refill();
            if (tokens >= 1) return 0;
            return Math.ceil(((1 - tokens) * 1000) / refillPerSec);
          },
        };
      }
    `,
    tests: [
      t('starts full and empties', `${has('createTokenBucket')}${CLOCK}
        const clock = makeClock(0);
        const b = mod.createTokenBucket({ capacity: 3, refillPerSec: 2, clock });
        assert.deepStrictEqual([b.tryTake(), b.tryTake(), b.tryTake(), b.tryTake()], [true, true, true, false]);
        assert.equal(b.msUntilAvailable(), 500);`),
      t('refills over time, capped at capacity', `${has('createTokenBucket')}${CLOCK}
        const clock = makeClock(0);
        const b = mod.createTokenBucket({ capacity: 2, refillPerSec: 4, clock });
        b.tryTake(); b.tryTake();
        clock.advance(100);
        assert.equal(b.tryTake(), false, '0.4 tokens is not enough');
        assert.equal(b.msUntilAvailable(), 150);
        clock.advance(200);
        assert.equal(b.tryTake(), true);
        clock.advance(10000);
        assert.deepStrictEqual([b.tryTake(), b.tryTake(), b.tryTake()], [true, true, false], 'never more than capacity');`),
      { name: "fractional refill, rounding up the wait, and the capacity cap", code: "assert.equal(typeof mod.createTokenBucket, 'function', 'export a function named createTokenBucket');\nlet now = 0;\nconst b = mod.createTokenBucket({ capacity: 2, refillPerSec: 3, clock: { now: () => now } });\nassert.equal(b.tryTake(), true);\nassert.equal(b.tryTake(), true);\nassert.equal(b.tryTake(), false);\nassert.equal(b.msUntilAvailable(), 334, 'ceil(1000 / 3)');\nnow += 200;\nassert.equal(b.tryTake(), false, '0.6 tokens is not enough');\nassert.equal(b.msUntilAvailable(), 134);\nnow += 10000;\nassert.equal(b.tryTake(), true);\nassert.equal(b.tryTake(), true);\nassert.equal(b.tryTake(), false, 'refill is capped at capacity');" },
    ],
    hints: ['Refill at the start of both methods, based on time since the last refill.', 'Fractions of a token are fine; only whole tokens can be taken.'],
    explanation: 'A token bucket allows short bursts up to `capacity` while holding the long-run rate to `refillPerSec`, which matches how many providers describe their limits. Running it in your client turns most 429s into short local waits.',
    skills: ['rate-limiting', 'closures'],
  }),
]);

// ---------- Lesson 6: paginating through provider APIs ----------

const paginationClients = lesson('pagination-clients', 'Paginating through provider APIs', `
## Getting all of it, one page at a time

Providers never return 50,000 records in one response. You walk through pages, and the client's job is to make that walk **correct**, **bounded**, and ideally **lazy**.

Three styles you will meet as a consumer:

- **Cursor in the body**: \`{ data: [...], has_more: true, next_cursor: "c_123" }\`. You send the cursor back as \`?starting_after=c_123\` or similar.
- **Link header** (GitHub style): \`Link: <https://api.test/items?page=3>; rel="next", <https://api.test/items?page=9>; rel="last"\`. You follow the \`next\` URL exactly as given.
- **Offset/page numbers**: \`?page=2&per_page=100\`. Simple, but if records are inserted while you read, items shift between pages, so you can see duplicates or miss items.

The api-design course covers how to *build* pagination. Here you are on the other side: you consume it, and you cannot change how it works.

### Worked example: a cursor loop

\`\`\`js
async function fetchAll(getPage, maxPages = 100) {
  const items = [];
  let cursor = null;
  for (let page = 1; page <= maxPages; page++) {
    const res = await getPage(cursor);
    items.push(...res.data);
    if (!res.has_more) return items;
    cursor = res.next_cursor;
  }
  throw new Error('pagination did not finish within ' + maxPages + ' pages');
}
\`\`\`

The first call sends no cursor. Each page's items are appended, the loop stops when \`has_more\` is false, and the cursor **from this response** is used for the next one. The \`maxPages\` guard turns a provider bug (a cursor that never ends) into a clear error instead of an infinite loop.

## Lazy pages with async generators

\`async function*\` lets callers consume items with \`for await\` and stop early. No more pages are fetched than needed:

\`\`\`js
for await (const customer of paginate(getPage)) {
  if (customer.email === target) break;   // stops fetching
}
\`\`\`

### Common mistakes

- Reusing the first cursor, so page one repeats forever.
- Building the next URL yourself instead of following the \`Link\` header exactly.
- Loading everything into memory when you only need the first match.
- No page cap, so a provider bug becomes an infinite loop.
`, [
  quiz({
    slug: 'quiz-offset-drift',
    prompt: 'You page through a provider\'s `/orders?page=N` (newest first) while new orders keep arriving. What can go wrong?',
    options: [
      'New orders push older ones onto later pages, so you see some orders twice and can miss others',
      'Nothing; page numbers are stable',
      'The provider returns 429 for every page after the first, because offset scans count as separate expensive queries',
      'Pages come back in random order',
    ],
    answer: 0,
    hints: ['What happens to page 2 when a new order is inserted at the top of page 1?'],
    explanation: 'With offsets, every insert shifts every later item by one position. A cursor anchored to a specific record does not shift, which is why consumers should prefer cursor or Link-header pagination when a provider offers it, and deduplicate by id when it does not.',
  }),
  flashcard({
    slug: 'card-link-header',
    front: 'How does a `Link` header tell you where the next page is?',
    back: 'It lists URLs with relations: `<https://api.test/items?page=3>; rel="next"`. Follow the `next` URL exactly; stop when there is no `next`.',
    explanation: 'The provider controls the URL format, including cursors and signatures in the query, so rebuilding it yourself is fragile.',
  }),
  stepsEx({
    slug: 'worked-cursor-loop',
    title: 'Tracing a cursor loop',
    prompt: 'A provider returns customers in pages of 2. Trace `fetchAll(getPage)` with these responses: page 1 `{ data: [A, B], has_more: true, next_cursor: "B" }`, page 2 `{ data: [C, D], has_more: true, next_cursor: "D" }`, page 3 `{ data: [E], has_more: false, next_cursor: "E" }`.',
    steps: [
      { text: 'The loop starts with `cursor = null`, so the first request asks for the beginning.',
        question: 'Which cursor is sent for the second request?', options: ['`"B"`', '`null`', '`"D"`'], answer: 0 },
      { text: 'Page 1 returned `[A, B]` and `next_cursor: "B"`, so the second call sends `"B"` (meaning "after B") and gets `[C, D]`.',
        question: 'What does `items` hold after page 2?', options: ['`[A, B, C, D]`', '`[C, D]`', '`[A, B]`'], answer: 0 },
      { text: 'Items accumulate across pages. Page 3 is requested with `"D"` and returns `[E]` with `has_more: false`.',
        question: 'What happens next?', options: ['The loop returns `[A, B, C, D, E]`', 'It requests a page with cursor `"E"`', 'It throws'], answer: 0 },
      { text: '`has_more: false` ends the loop, and the function returns all five customers after three requests. Had the provider kept saying `has_more: true` forever, the `maxPages` guard would throw instead of looping.' },
    ],
    hints: ['Each response tells you the cursor for the next request.'],
    explanation: 'The cursor always comes from the most recent response, and `has_more` (not an empty page) is the stop signal. Writing the trace out by hand is the quickest way to catch an off-by-one or a stale-cursor bug.',
  }),
  fnEx({
    slug: 'parse-link-header',
    title: 'Parse a Link header',
    prompt: 'Export `parseLinkHeader(header)` returning an object that maps each `rel` to its URL. Entries are separated by commas and look like `<url>; rel="next"` (quotes optional, extra spaces allowed). A `rel` may list several space-separated relations (`rel="next last"`), and each gets the URL. Return `{}` for `null`, `undefined`, or an empty string. Assume URLs contain no commas.',
    fn: 'parseLinkHeader',
    cases: [
      '<https://api.test/items?page=3>; rel="next", <https://api.test/items?page=9>; rel="last"',
      '<https://api.test/items?page=1>;rel=first,  <https://api.test/items?page=2> ; rel="prev"',
      '<https://api.test/items?page=9>; rel="next last"',
      '',
      null,
    ].map((h) => ({ args: [h], expect: parseLinkRef(h) })),
    starter: S('parseLinkHeader(header)'),
    solution: code`
      export function parseLinkHeader(header) {
        const out = {};
        if (!header) return out;
        for (const part of header.split(',')) {
          const [urlPart, ...params] = part.split(';');
          const url = urlPart.trim().slice(1, -1);
          for (const param of params) {
            const [key, value = ''] = param.split('=');
            if (key.trim() !== 'rel') continue;
            for (const rel of value.trim().replaceAll('"', '').split(' ')) if (rel) out[rel] = url;
          }
        }
        return out;
      }
    `,
    hints: ['Split on commas into entries, then on semicolons into the URL and its parameters.', 'Strip the angle brackets from the URL and the quotes from the rel value.'],
    explanation: 'Parsing the header into a `{ next, last }` map hides its syntax from the rest of your code. Handling optional quotes and multiple relations matters because providers differ in small ways even when they all claim to follow the standard.',
    skills: ['pagination', 'http-semantics'],
  }),
  codeEx({
    slug: 'fetch-all-cursor',
    title: 'Fetch every page',
    prompt: "Export `async fetchAll(getPage, { maxPages = 100 } = {})`. `getPage(cursor)` resolves to `{ data, has_more, next_cursor }`. Start with `cursor = null`, collect all `data` items in order, follow `next_cursor` while `has_more` is true, and throw `new Error('pagination did not finish within ' + maxPages + ' pages')` if more than `maxPages` pages would be needed.",
    starter: S('fetchAll(getPage, { maxPages = 100 } = {})').replace('export function', 'export async function'),
    solution: code`
      export async function fetchAll(getPage, { maxPages = 100 } = {}) {
        const items = [];
        let cursor = null;
        for (let page = 1; page <= maxPages; page++) {
          const res = await getPage(cursor);
          items.push(...res.data);
          if (!res.has_more) return items;
          cursor = res.next_cursor;
        }
        throw new Error('pagination did not finish within ' + maxPages + ' pages');
      }
    `,
    tests: [
      t('walks the cursor chain', `${has('fetchAll')}
        const pages = { null: { data: [1, 2], has_more: true, next_cursor: 'c2' }, c2: { data: [3, 4], has_more: true, next_cursor: 'c4' }, c4: { data: [5], has_more: false, next_cursor: null } };
        const seen = [];
        const items = await mod.fetchAll(async (c) => { seen.push(c); return pages[c]; });
        assert.deepStrictEqual(items, [1, 2, 3, 4, 5]);
        assert.deepStrictEqual(seen, [null, 'c2', 'c4']);`),
      t('a single empty page', `${has('fetchAll')}
        assert.deepStrictEqual(await mod.fetchAll(async () => ({ data: [], has_more: false })), []);`),
      t('stops a runaway cursor', `${has('fetchAll')}
        let calls = 0;
        await assert.rejects(mod.fetchAll(async () => { calls++; return { data: [calls], has_more: true, next_cursor: 'same' }; }, { maxPages: 5 }), /did not finish within 5 pages/);
        assert.equal(calls, 5);`),
    ],
    hints: ['Use a `for` loop counting pages so the cap is built in.', "Loop `for (let page = 0; page < maxPages; page++)`: fetch, push the page's items, return when `!has_more`, else move to `next_cursor`. Throw after the loop."],
    explanation: 'The page counter doubles as the safety cap. A buggy provider that always says `has_more: true` costs you five requests and a clear error, not an endless loop in production.',
    skills: ['pagination', 'async-control-flow'],
  }),
  codeEx({
    slug: 'paginate-generator',
    title: 'Lazy pagination with an async generator',
    prompt: 'Export `async function* paginate(getPage)`. Like `fetchAll`, start with `cursor = null` and follow `next_cursor` while `has_more` is true, but **yield each item** as you go, fetching the next page only when the caller asks for more items than you have.',
    starter: 'export async function* paginate(getPage) {\n  // your code here\n}\n',
    solution: code`
      export async function* paginate(getPage) {
        let cursor = null;
        while (true) {
          const page = await getPage(cursor);
          for (const item of page.data) yield item;
          if (!page.has_more) return;
          cursor = page.next_cursor;
        }
      }
    `,
    tests: [
      t('yields every item', `${has('paginate')}
        const pages = { null: { data: ['a', 'b'], has_more: true, next_cursor: 'b' }, b: { data: ['c'], has_more: false } };
        const out = [];
        for await (const x of mod.paginate(async (c) => pages[c])) out.push(x);
        assert.deepStrictEqual(out, ['a', 'b', 'c']);`),
      t('stops fetching when the caller stops', `${has('paginate')}
        const fetched = [];
        const getPage = async (c) => { const n = c === null ? 0 : c; fetched.push(n); return { data: [n * 2, n * 2 + 1], has_more: true, next_cursor: n + 1 }; };
        const out = [];
        for await (const x of mod.paginate(getPage)) { out.push(x); if (out.length === 3) break; }
        assert.deepStrictEqual(out, [0, 1, 2]);
        assert.deepStrictEqual(fetched, [0, 1], 'only two pages fetched');`),
      { name: "empty pages in the chain and an empty result", code: "assert.equal(typeof mod.paginate, 'function', 'export a function named paginate');\nconst pages = { null: { data: [], has_more: true, next_cursor: 'p2' }, p2: { data: [], has_more: true, next_cursor: 'p3' }, p3: { data: ['x'], has_more: false, next_cursor: null } };\nconst asked = [];\nconst out = [];\nfor await (const v of mod.paginate(async (c) => { asked.push(c); return pages[c]; })) out.push(v);\nassert.deepStrictEqual(out, ['x']);\nassert.deepStrictEqual(asked, [null, 'p2', 'p3']);\nconst none = [];\nfor await (const v of mod.paginate(async () => ({ data: [], has_more: false }))) none.push(v);\nassert.deepStrictEqual(none, []);" },
    ],
    hints: ['`yield` inside a `for...of` over the page data.', 'The generator pauses at each `yield`, so the next `getPage` only runs when needed.'],
    explanation: 'Generators turn pagination into a plain stream of items. Because execution pauses at every `yield`, a caller that breaks out early never triggers the next request, which saves rate limit and time when you only need the first match.',
    skills: ['pagination', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-link-loop',
    title: 'Follow Link headers',
    prompt: 'Arrange the lines into `fetchAllLinked(firstUrl, items = [])`, which GETs each page (a JSON array) and follows `rel="next"` until there is none.',
    lines: [
      'async function fetchAllLinked(firstUrl, items = []) {',
      '  let url = firstUrl;',
      '  while (url) {',
      "    const res = await transport({ method: 'GET', url, headers: {} });",
      '    items.push(...JSON.parse(res.body));',
      "    url = parseLinkHeader(res.headers.link).next ?? null;",
      '  }',
      '  return items;',
      '}',
    ],
    distractors: ['    url = firstUrl + "?page=2";'],
    hints: ['Who decides what the next URL is?'],
    explanation: 'Each response says where the next page is, so the loop keeps going until the `next` link disappears. The distractor builds the URL by hand, which ignores the provider\'s own format and would request page 2 forever.',
    skills: ['pagination'],
  }),
  spotEx({
    slug: 'spot-stale-cursor',
    title: 'Page one, forever',
    prompt: '`exportAllContacts()` never finishes, and the output file fills with the same 100 contacts over and over. Click the buggy line.',
    code: code`
      async function exportAllContacts() {
        const first = await api.get('/contacts', { limit: 100 });
        const all = [...first.data];
        let page = first;
        while (page.has_more) {
          page = await api.get('/contacts', { limit: 100, starting_after: first.next_cursor });
          all.push(...page.data);
        }
        return all;
      }`,
    bugLines: [6],
    hints: ['Which response should the next cursor come from?'],
    explanation: 'Line 6 always sends `first.next_cursor`, so every request asks for page 2 again. It should use `page.next_cursor`, the cursor from the most recent response.',
    skills: ['debugging', 'pagination'],
  }),
  fnEx({
    slug: 'next-page-url',
    title: 'Resolve the next page URL',
    prompt: 'Some providers send **relative** URLs in the Link header. Export `nextPageUrl(currentUrl, linkHeader)` returning the absolute URL of the `rel="next"` link, resolved against `currentUrl` with `new URL(link, currentUrl).href`, or `null` if there is no next link. You may reuse your `parseLinkHeader`.',
    fn: 'nextPageUrl',
    cases: [
      { args: ['https://api.test/v1/items?page=1', '</v1/items?page=2>; rel="next"'], expect: 'https://api.test/v1/items?page=2' },
      { args: ['https://api.test/v1/items', '<items?cursor=abc>; rel="next", </v1/items>; rel="first"'], expect: 'https://api.test/v1/items?cursor=abc' },
      { args: ['https://api.test/v1/items?page=9', '<https://cdn.api.test/v1/items?page=10>; rel="next"'], expect: 'https://cdn.api.test/v1/items?page=10' },
      { args: ['https://api.test/v1/items?page=9', '</v1/items?page=1>; rel="first"'], expect: null },
      { args: ['https://api.test/v1/items', null], expect: null },
    ],
    starter: S('nextPageUrl(currentUrl, linkHeader)'),
    solution: code`
      function parseLinkHeader(header) {
        const out = {};
        if (!header) return out;
        for (const part of header.split(',')) {
          const [urlPart, ...params] = part.split(';');
          const url = urlPart.trim().slice(1, -1);
          for (const param of params) {
            const [key, value = ''] = param.split('=');
            if (key.trim() !== 'rel') continue;
            for (const rel of value.trim().replaceAll('"', '').split(' ')) if (rel) out[rel] = url;
          }
        }
        return out;
      }

      export function nextPageUrl(currentUrl, linkHeader) {
        const next = parseLinkHeader(linkHeader).next;
        return next ? new URL(next, currentUrl).href : null;
      }
    `,
    hints: ['`new URL(relative, base)` resolves paths the same way a browser does.'],
    explanation: 'A relative `next` link must be resolved against the URL that produced it, not against your configured base URL. `new URL(link, base)` handles absolute links, root-relative paths, and plain relative paths correctly.',
    skills: ['pagination', 'http-semantics'],
  }),
  outputEx({
    slug: 'output-generator-lazy',
    title: 'When does the next page load?',
    code: code`
      async function* pages() {
        for (let p = 1; p <= 3; p++) {
          console.log('fetch page', p);
          yield* [p * 10, p * 10 + 1];
        }
      }
      (async () => {
        for await (const item of pages()) {
          console.log('item', item);
          if (item === 20) break;
        }
        console.log('done');
      })();`,
    hints: ['The generator only runs until its next `yield`.'],
    explanation: 'Page 1 is fetched and its two items are logged. Page 2 is fetched only when the loop asks for a third item. When the loop breaks at 20, the generator is closed, so page 3 is never fetched.',
  }),
  fnEx({
    slug: 'merge-unique',
    title: 'Deduplicate offset pages',
    prompt: 'You read an offset-paginated API while records were being inserted, so some items appear on two pages. Export `mergeUnique(pages)`, where `pages` is an array of arrays of `{ id, ... }`. Return one flat array keeping the **first** occurrence of each `id`, in order.',
    fn: 'mergeUnique',
    cases: [
      { args: [[[{ id: 1 }, { id: 2 }], [{ id: 2 }, { id: 3 }], [{ id: 4 }]]], expect: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }] },
      { args: [[[{ id: 'a', v: 1 }], [{ id: 'a', v: 2 }, { id: 'b', v: 1 }]]], expect: [{ id: 'a', v: 1 }, { id: 'b', v: 1 }] },
      { args: [[]], expect: [] },
    ],
    starter: S('mergeUnique(pages)'),
    solution: code`
      export function mergeUnique(pages) {
        const seen = new Set();
        const out = [];
        for (const page of pages) {
          for (const item of page) {
            if (seen.has(item.id)) continue;
            seen.add(item.id);
            out.push(item);
          }
        }
        return out;
      }
    `,
    hints: ['A `Set` of ids you have already kept answers "seen it?" in constant time.', "Loop over each page and each item; skip an item whose `id` is already in the Set, otherwise add the id and push the item."],
    explanation: 'When you cannot change the provider\'s pagination, deduplicating by a stable id is the consumer-side fix for shifted pages. It does not recover items that were skipped, which is why cursor pagination is still preferred.',
    skills: ['data-transformation', 'pagination'],
  }),
  fillEx({
    slug: 'fill-cursor-loop',
    title: 'Cursor loop',
    prompt: 'Fill the blanks so the loop starts at the beginning and stops after the last page.',
    template: 'let cursor = ___;\nwhile (true) {\n  const page = await getPage(cursor);\n  items.push(...page.data);\n  if (!page.___) break;\n  cursor = page.next_cursor;\n}',
    blanks: [['null', 'undefined'], ['has_more']],
    hints: ['The first request has no cursor.'],
    explanation: 'The first request sends no cursor, and `has_more` is the provider\'s explicit signal that another page exists. Relying on an empty page instead costs an extra request and breaks on APIs that return a short final page.',
  }),
  codeEx({
    slug: 'sync-changes',
    title: 'Challenge: resumable incremental sync',
    difficulty: 3,
    prompt:
      'You mirror a provider\'s customers into your database. Export `async syncChanges({ getPage, store, saveCursor, startCursor = null })`.\n\n' +
      '- `getPage(cursor)` resolves to `{ data, has_more, next_cursor }`. Each item is `{ id, deleted?, ...fields }`.\n' +
      '- For each item, in order: if `deleted` is true call `await store.remove(id)`, otherwise `await store.upsert(item)`.\n' +
      '- Only after **every** item of a page is applied, call `await saveCursor(page.next_cursor)`, so a crash never skips items.\n' +
      '- Follow `next_cursor` while `has_more`. Return `{ pages, upserts, removals }`.\n' +
      '- If `getPage` or the store throws, let the error propagate (the cursor stays at the last completed page).',
    starter: S('syncChanges({ getPage, store, saveCursor, startCursor = null })').replace('export function', 'export async function'),
    solution: code`
      export async function syncChanges({ getPage, store, saveCursor, startCursor = null }) {
        let cursor = startCursor;
        let pages = 0;
        let upserts = 0;
        let removals = 0;
        while (true) {
          const page = await getPage(cursor);
          for (const item of page.data) {
            if (item.deleted) {
              await store.remove(item.id);
              removals++;
            } else {
              await store.upsert(item);
              upserts++;
            }
          }
          await saveCursor(page.next_cursor);
          pages++;
          if (!page.has_more) return { pages, upserts, removals };
          cursor = page.next_cursor;
        }
      }
    `,
    tests: [
      t('applies pages and saves cursors after each page', `${has('syncChanges')}
        const pages = { null: { data: [{ id: 'a', n: 1 }, { id: 'b', n: 1 }], has_more: true, next_cursor: 'p2' }, p2: { data: [{ id: 'a', deleted: true }, { id: 'c', n: 3 }], has_more: false, next_cursor: 'p3' } };
        const log = []; const db = new Map();
        const store = { upsert: async (x) => { log.push('upsert ' + x.id); db.set(x.id, x); }, remove: async (id) => { log.push('remove ' + id); db.delete(id); } };
        const out = await mod.syncChanges({ getPage: async (c) => pages[c], store, saveCursor: async (c) => log.push('save ' + c) });
        assert.deepStrictEqual(out, { pages: 2, upserts: 3, removals: 1 });
        assert.deepStrictEqual(log, ['upsert a', 'upsert b', 'save p2', 'remove a', 'upsert c', 'save p3']);
        assert.deepStrictEqual([...db.keys()], ['b', 'c']);`),
      t('a failure mid-page keeps the cursor at the last complete page', `${has('syncChanges')}
        const pages = { null: { data: [{ id: 'a' }], has_more: true, next_cursor: 'p2' }, p2: { data: [{ id: 'b' }, { id: 'boom' }], has_more: true, next_cursor: 'p3' } };
        const saved = [];
        const store = { upsert: async (x) => { if (x.id === 'boom') throw new Error('db down'); }, remove: async () => {} };
        await assert.rejects(mod.syncChanges({ getPage: async (c) => pages[c], store, saveCursor: async (c) => saved.push(c) }), /db down/);
        assert.deepStrictEqual(saved, ['p2']);`),
      t('resumes from a saved cursor', `${has('syncChanges')}
        const seen = [];
        const out = await mod.syncChanges({ getPage: async (c) => { seen.push(c); return { data: [], has_more: false, next_cursor: c }; }, store: { upsert: async () => {}, remove: async () => {} }, saveCursor: async () => {}, startCursor: 'p7' });
        assert.deepStrictEqual(seen, ['p7']);
        assert.deepStrictEqual(out, { pages: 1, upserts: 0, removals: 0 });`),
    ],
    hints: ['Save the cursor after the inner `for` loop, never before it.', 'Await each store call so a failure stops the sync at the right item.'],
    explanation: 'Saving the cursor only after a page is fully applied gives you at-least-once processing: after a crash you redo part of one page, but you never skip items. That is why `upsert` (rather than insert) matters too, since a replayed item must not create a duplicate.',
    skills: ['pagination', 'idempotency'],
  }),
  codeEx({
    slug: 'crawl-link-pages',
    title: 'A guarded Link-header crawler',
    reviewOf: ref(M, 'pagination-clients', 'sync-changes'),
    prompt:
      "Export `async crawl(transport, firstUrl, { maxPages = 50 } = {})`. GET each page with `{ method: 'GET', url, headers: { accept: 'application/json' } }`; each body is a JSON array. Follow the `next` link from the `link` header, resolved against the current URL (`new URL(next, url).href`).\n\n" +
      "- No `next` link: return `{ items, pages, truncated: false }`.\n" +
      "- A `next` URL you already fetched: throw `new Error('pagination loop detected')`.\n" +
      "- After `maxPages` pages with a `next` link still present: return `{ items, pages, truncated: true }`.\n" +
      "- A non-2xx response: throw an Error with a `status` property.",
    starter: S('crawl(transport, firstUrl, { maxPages = 50 } = {})').replace('export function', 'export async function'),
    solution: code`
      function nextLink(header) {
        if (!header) return null;
        for (const part of header.split(',')) {
          const [urlPart, ...params] = part.split(';');
          const isNext = params.some((p) => {
            const [k, v = ''] = p.split('=');
            return k.trim() === 'rel' && v.trim().replaceAll('"', '').split(' ').includes('next');
          });
          if (isNext) return urlPart.trim().slice(1, -1);
        }
        return null;
      }

      export async function crawl(transport, firstUrl, { maxPages = 50 } = {}) {
        const items = [];
        const visited = new Set();
        let url = firstUrl;
        let pages = 0;
        while (true) {
          visited.add(url);
          const res = await transport({ method: 'GET', url, headers: { accept: 'application/json' } });
          if (res.status < 200 || res.status > 299) {
            const err = new Error('GET ' + url + ' failed with ' + res.status);
            err.status = res.status;
            throw err;
          }
          items.push(...JSON.parse(res.body));
          pages++;
          const next = nextLink(res.headers.link);
          if (!next) return { items, pages, truncated: false };
          const abs = new URL(next, url).href;
          if (visited.has(abs)) throw new Error('pagination loop detected');
          if (pages >= maxPages) return { items, pages, truncated: true };
          url = abs;
        }
      }
    `,
    tests: [
      t('follows relative and absolute next links', `${has('crawl')}${FAKE}
        const tr = fakeTransport([res(200, [1, 2], { link: '</v1/items?page=2>; rel="next"' }), res(200, [3], { link: '<https://api.test/v1/items?page=3>; rel="next", </v1/items?page=1>; rel="first"' }), res(200, [4], {})]);
        const out = await mod.crawl(tr, 'https://api.test/v1/items?page=1');
        assert.deepStrictEqual(out, { items: [1, 2, 3, 4], pages: 3, truncated: false });
        assert.deepStrictEqual(tr.calls.map((c) => c.url), ['https://api.test/v1/items?page=1', 'https://api.test/v1/items?page=2', 'https://api.test/v1/items?page=3']);
        assert.equal(tr.calls[0].headers.accept, 'application/json');`),
      t('detects loops', `${has('crawl')}${FAKE}
        const tr = fakeTransport([res(200, [1], { link: '<https://api.test/i?p=2>; rel="next"' }), res(200, [2], { link: '<https://api.test/i?p=1>; rel="next"' })]);
        await assert.rejects(mod.crawl(tr, 'https://api.test/i?p=1'), /pagination loop detected/);`),
      t('truncates at maxPages', `${has('crawl')}
        let n = 0;
        const tr = async () => { n++; return { status: 200, headers: { link: '<https://api.test/i?p=' + (n + 1) + '>; rel="next"' }, body: JSON.stringify([n]) }; };
        const out = await mod.crawl(tr, 'https://api.test/i?p=1', { maxPages: 3 });
        assert.deepStrictEqual(out, { items: [1, 2, 3], pages: 3, truncated: true });
        assert.equal(n, 3);`),
      t('errors carry the status', `${has('crawl')}${FAKE}
        const tr = fakeTransport([res(200, [1], { link: '<https://api.test/i?p=2>; rel="next"' }), res(500, {})]);
        await assert.rejects(mod.crawl(tr, 'https://api.test/i?p=1'), (e) => e.status === 500);`),
    ],
    hints: ['Keep a `Set` of visited absolute URLs.', 'Check for a loop before checking the page cap, so a loop is always reported.'],
    explanation: 'A crawler that trusts every `next` link can loop forever if a provider has a bug. Tracking visited URLs catches cycles, and returning `truncated: true` instead of throwing lets the caller decide whether partial data is acceptable.',
    skills: ['pagination', 'error-handling'],
  }),
]);

export default module_(M, 'Rate Limits & Pagination', [rateLimits, paginationClients]);
