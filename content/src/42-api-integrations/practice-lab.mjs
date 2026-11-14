import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Third-Party API Integration course, practiced through different teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course. **Answer it in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or it was wrong. The card comes back tomorrow.
- **Got it**: you produced it with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Why must an idempotency key be generated before the retry loop starts?*

1. Commit to an answer first, for example: "so every attempt carries the same key and the provider can tell they are one operation."
2. Flip and compare. The back also says that a new key per attempt turns each retry into a new charge.
3. You had the core idea and its consequence follows directly, so **Got it** is honest. If you had only recognized the answer after flipping, that would be **Again**.

### Common mistakes

- Flipping immediately. With no committed answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized. Recognition is not recall.
- Rushing. Ten honest cards beat forty skimmed ones.
`, [
  flashcard({ slug: 'card-lab-fake-transport', front: 'What two things can a unit test check when a client uses an injected fake transport?', back: 'What the client **sent** (the recorded requests: method, URL, headers, body) and how it **reacts** to any scripted response, including errors, timeouts, and odd bodies.', explanation: 'A fake makes both directions of the conversation visible and controllable, with no network and no flakiness.' }),
  flashcard({ slug: 'card-lab-secrets-in-logs', front: 'How should an API client log a request that carries credentials?', back: 'Redact them: keep the scheme but hide the secret (`authorization: Bearer ***`), mask `x-api-key` and cookies, and replace secret query parameters with `REDACTED`. Prefer headers over query strings for keys.', explanation: 'Logs, proxies, and error trackers keep URLs and headers far longer than the request lives.' }),
  flashcard({ slug: 'card-lab-token-refresh', front: 'When should a client refresh a cached OAuth access token?', back: 'Shortly **before** it expires (at `expiresAt - skew`), and once after a **401**, sharing a single in-flight refresh between concurrent requests.', explanation: 'The skew absorbs clock differences, and single-flight refresh prevents a stampede of token requests.' }),
  flashcard({ slug: 'card-lab-retryable', front: 'Which provider responses are worth retrying automatically?', back: '408, 429, and 5xx such as 500, 502, 503, 504 (not 501), plus refused connections. Resets and timeouts are ambiguous: retry them only when the request is safe to repeat.', explanation: 'Retrying a 4xx like 400 or 422 cannot succeed and burns your rate limit.' }),
  flashcard({ slug: 'card-lab-jitter', front: 'Why add jitter to exponential backoff?', back: 'So many clients that failed at the same moment do not all retry at the same moment. A random wait between 0 and the backoff cap spreads the retries out.', explanation: 'Without jitter, synchronized retries hit a recovering provider in waves and can knock it down again.' }),
  flashcard({ slug: 'card-lab-retry-after', front: 'A 429 arrives with `Retry-After`. What are the two possible formats, and what should you do if the wait is very long?', back: 'Whole **seconds** or an **HTTP date**. Convert to milliseconds; if the wait is longer than your caller can afford, stop and return or queue the work instead of blocking.', explanation: 'Honoring the header keeps you in good standing, and capping the wait keeps your own requests responsive.' }),
  flashcard({ slug: 'card-lab-pagination-guard', front: 'What ends a cursor or Link-header pagination loop, and what guard should every loop have?', back: 'It ends when `has_more` is false or there is no `rel="next"` link. Every loop also needs a **page cap** (and ideally loop detection), so a provider bug cannot cause an endless loop.', explanation: 'You do not control the provider, so you defend against its bugs.' }),
  flashcard({ slug: 'card-lab-webhook-rules', front: 'What are the three rules for verifying a webhook signature?', back: 'HMAC the **raw** body bytes, compare with a **constant-time** function after a length check, and accept **any** listed signature during secret rotation.', explanation: 'Each rule closes a specific hole: re-serialization mismatches, timing leaks, and dropped deliveries during rotation.' }),
  flashcard({ slug: 'card-lab-duplicate-ack', front: 'Your webhook endpoint receives an event id it already processed. What status should it return, and why?', back: '**200**. Any non-2xx makes the provider keep retrying, and many providers disable endpoints that keep failing.', explanation: 'A duplicate is a success from the provider\'s point of view: you already have the event.' }),
  flashcard({ slug: 'card-lab-tolerant-reader', front: 'How should a DTO mapper treat unknown fields and unknown enum values?', back: 'Ignore unknown fields, map unknown enum values to an explicit fallback such as `"unknown"`, and validate only the fields you actually use.', explanation: 'Providers add fields and values as "non-breaking" changes, so a strict mapper breaks on their schedule, not yours.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled, and you put them in order. It isolates **program structure**: what has to happen first, what belongs inside a block, and where values are returned. In integration code, order is often the whole point: verify before you parse, generate the idempotency key before the loop, record an event only after it is queued.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: a client method that throws on non-2xx. Scrambled:

\`\`\`js
  return res.body ? JSON.parse(res.body) : null;
async function get(path) {
  if (res.status < 200 || res.status > 299) throw new Error('HTTP ' + res.status);
}
  const res = await transport({ method: 'GET', url: baseUrl + path, headers: {} });
\`\`\`

Reasoning: the signature comes first and the closing brace last. You cannot check \`res.status\` before \`res\` exists, so the transport call is second. The status check must come before parsing, or an HTML error page would reach \`JSON.parse\`.

### Common mistakes

- Ignoring indentation, which shows nesting.
- Putting a check after the code it is meant to protect.
- Choosing a distractor that "almost works", such as a missing \`await\` or a seconds/milliseconds mix-up.
`, [
  parsonsEx({
    slug: 'parsons-lab-route-call',
    title: 'Send, check, parse',
    prompt: 'Arrange the lines into `getJson(transport, url)`, which throws an Error with a `status` property on non-2xx and otherwise returns the parsed body (or `null` when empty).',
    lines: [
      'async function getJson(transport, url) {',
      "  const res = await transport({ method: 'GET', url, headers: { accept: 'application/json' } });",
      '  if (res.status < 200 || res.status > 299) {',
      "    throw Object.assign(new Error('HTTP ' + res.status), { status: res.status });",
      '  }',
      '  return res.body ? JSON.parse(res.body) : null;',
      '}',
    ],
    distractors: ["  const res = transport({ method: 'GET', url, headers: { accept: 'application/json' } });"],
    hints: ['An async transport returns a Promise.'],
    explanation: 'The request is sent and awaited, the status is checked, and only a successful body is parsed. The distractor forgets `await`, so `res.status` would be `undefined` and every call would throw.',
    skills: ['async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-lab-timeout',
    title: 'Bound an attempt with a timeout',
    prompt: 'Arrange the lines into `fetchWithTimeout(url, ms)`, which aborts the request after `ms` and never leaves a timer running.',
    lines: [
      'async function fetchWithTimeout(url, ms) {',
      '  const controller = new AbortController();',
      '  const timer = setTimeout(() => controller.abort(), ms);',
      '  try {',
      '    return await fetch(url, { signal: controller.signal });',
      '  } finally {',
      '    clearTimeout(timer);',
      '  }',
      '}',
    ],
    distractors: ['    return fetch(url, { signal: controller.signal });'],
    hints: ['Without `await` inside the try, when does `finally` run?'],
    explanation: 'The controller must exist before the timer can abort it, and `clearTimeout` in `finally` runs on success and failure. The distractor returns the Promise without awaiting it, so `finally` clears the timer immediately and the timeout never fires.',
    skills: ['async-control-flow', 'reliability'],
  }),
  parsonsEx({
    slug: 'parsons-lab-backoff',
    title: 'Retry with backoff',
    prompt: 'Arrange the lines into `withRetries(fn)`: up to 4 attempts, retrying only errors whose `retryable` is true, waiting `100 * 2 ** (attempt - 1)` ms between attempts.',
    lines: [
      'async function withRetries(fn) {',
      '  for (let attempt = 1; ; attempt++) {',
      '    try {',
      '      return await fn();',
      '    } catch (err) {',
      '      if (!err.retryable || attempt === 4) throw err;',
      '      await sleep(100 * 2 ** (attempt - 1));',
      '    }',
      '  }',
      '}',
    ],
    hints: ['The give-up check must come before the sleep.'],
    explanation: 'A successful call returns from inside the `try`. On failure, permanent errors and the last attempt rethrow at once, and only then does the loop sleep. Sleeping before the check would waste time on errors that will never be retried.',
    skills: ['reliability'],
  }),
  parsonsEx({
    slug: 'parsons-lab-paginate',
    title: 'Lazy pagination',
    prompt: 'Arrange the lines into the async generator `paginate(getPage)`, which yields items one at a time and follows `next_cursor` while `has_more` is true.',
    lines: [
      'async function* paginate(getPage) {',
      '  let cursor = null;',
      '  while (true) {',
      '    const page = await getPage(cursor);',
      '    for (const item of page.data) yield item;',
      '    if (!page.has_more) return;',
      '    cursor = page.next_cursor;',
      '  }',
      '}',
    ],
    distractors: ['    yield page.data;'],
    hints: ['Callers want individual items, not arrays.'],
    explanation: 'Each page is fetched, its items are yielded one by one, the loop ends when the provider says there is no more, and only then does the cursor advance. The distractor yields whole arrays, so `for await` would see pages instead of items.',
    skills: ['pagination', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-lab-hub-verify',
    title: 'GitHub-style signature check',
    prompt: 'Arrange the lines into `verifyHub(rawBody, header, secret)`, where `header` looks like `sha256=<hex>`.',
    lines: [
      'function verifyHub(rawBody, header, secret) {',
      "  if (!/^sha256=[0-9a-f]{64}$/.test(header ?? '')) return false;",
      "  const given = Buffer.from(header.slice(7), 'hex');",
      "  const expected = createHmac('sha256', secret).update(rawBody).digest();",
      '  return timingSafeEqual(given, expected);',
      '}',
    ],
    distractors: ["  return header === 'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex');"],
    groups: [[3, 4]],
    hints: ['Validate the format first so both buffers are exactly 32 bytes.'],
    explanation: 'The format check guarantees a 32-byte signature, so `timingSafeEqual` can never throw on a length mismatch. The distractor compares with `===`, which leaks timing information about how much of a forged signature was right.',
    skills: ['webhook-security'],
  }),
  parsonsEx({
    slug: 'parsons-lab-mapper',
    title: 'A tolerant invoice mapper',
    prompt: 'Arrange the lines into `mapInvoice(dto)`. It rejects a DTO without a string id, converts `amount_due` (minor units) and `due_date` (Unix seconds), and maps unknown statuses to `"unknown"`.',
    lines: [
      "const STATUS = { draft: 'draft', open: 'open', paid: 'paid', void: 'void' };",
      'function mapInvoice(dto) {',
      "  if (typeof dto?.id !== 'string') throw new Error('invalid invoice');",
      '  const dueMs = dto.due_date * 1000;',
      "  return { id: dto.id, amountCents: dto.amount_due ?? 0, status: STATUS[dto.status] ?? 'unknown', dueAt: new Date(dueMs).toISOString() };",
      '}',
    ],
    distractors: ["  return { id: dto.id, amountCents: dto.amount_due || null, status: STATUS[dto.status], dueAt: new Date(dueMs).toISOString() };"],
    hints: ['Look closely at how each return line treats `0` and unknown statuses.'],
    explanation: 'The table comes first, the guard rejects garbage, the timestamp is converted before it is used, and the return builds the domain object. The distractor turns a valid `0` into `null` and leaves unknown statuses as `undefined`.',
    skills: ['data-transformation'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. Each blank is one decision: a unit conversion, an operator, a status code, a method name. That is exactly where integration bugs hide.

Type exactly what belongs in each blank. Extra spaces do not matter. Text blanks (in prose) are not case-sensitive.

Before you type, say what the blank must *do*: convert a unit, pick a status, name a method, or choose an operator. Then check the surrounding lines for clues, such as a variable that must already exist or a value that must survive being zero.

### Worked example

\`\`\`js
const wait = Number(res.headers['retry-after']) * ___;
\`\`\`

\`Retry-After\` is in seconds and \`sleep\` takes milliseconds, so the blank is \`1000\`. Writing nothing there is the bug from the rate-limit lesson that got an API key suspended.

### Common mistakes

- Filling in a whole line when the blank is one token.
- Forgetting units: seconds versus milliseconds appears in tokens, rate limits, webhooks, and DTOs.
- Picking an operator that treats \`0\` as missing (\`||\` instead of \`??\`).
`, [
  fillEx({
    slug: 'fill-lab-await-status',
    title: 'Send and check',
    prompt: 'Fill the blanks so the client waits for the response and treats every 2xx status as success.',
    template: 'const res = ___ transport(request);\nif (res.status < 200 || res.status > ___) throw new ApiError(res);',
    blanks: [['await'], ['299']],
    hints: ['The transport is async. The 2xx range ends at 299.'],
    explanation: '`await` turns the Promise into the response object, and `> 299` rejects everything outside the success range, including 3xx redirects the client did not follow.',
    skills: ['async-control-flow', 'http-semantics'],
  }),
  fillEx({
    slug: 'fill-lab-basic-auth',
    title: 'Basic auth header',
    prompt: 'Fill the blanks to build an HTTP Basic `authorization` header.',
    template: "const header = 'Basic ' + Buffer.from(username + '___' + password).toString('___');",
    blanks: [[':'], ['base64']],
    hints: ['One character separates the username and password.'],
    explanation: 'Basic auth encodes `username:password` in base64. The colon is required even when the password is empty, which is how many providers want API keys sent.',
    skills: ['tokens'],
  }),
  fillEx({
    slug: 'fill-lab-429-text',
    title: 'What a 429 means',
    mode: 'text',
    prompt: 'Fill the blanks in this description of rate limiting.',
    template: 'A 429 status means you sent too ___ requests. Before retrying, wait for the time given in the ___ header, which is either a number of ___ or an HTTP date.',
    blanks: [['many'], ['Retry-After', 'retry after'], ['seconds']],
    hints: ['The header name has a hyphen in it.'],
    explanation: '429 Too Many Requests is a "not now" answer. `Retry-After` tells you when to come back, as seconds or as an HTTP date.',
    skills: ['rate-limiting', 'http-semantics'],
  }),
  fillEx({
    slug: 'fill-lab-jitter',
    title: 'Full-jitter backoff',
    prompt: 'Fill the blanks so the cap doubles with each retry and the actual wait is a random fraction of it.',
    template: 'const cap = Math.min(maxMs, baseMs * ___ ** retry);\nconst wait = Math.floor(Math.___() * cap);',
    blanks: [['2'], ['random']],
    hints: ['Exponential backoff doubles.'],
    explanation: '`baseMs * 2 ** retry` doubles the cap each time until `maxMs`, and multiplying by `Math.random()` spreads clients across the whole window. In tests, inject the random numbers to keep results deterministic.',
    skills: ['reliability'],
  }),
  fillEx({
    slug: 'fill-lab-link-next',
    title: 'Following the Link header',
    prompt: 'Fill the blanks so the loop follows the next-page link, resolving relative URLs against the current one.',
    template: 'const next = parseLinkHeader(res.headers.link).___;\nurl = next ? new ___(next, url).href : null;',
    blanks: [['next'], ['URL']],
    hints: ['The relation you want is literally named in the header.'],
    explanation: 'The `next` relation points at the following page, and `new URL(next, url)` resolves relative links the same way a browser would. A `null` URL ends the loop.',
    skills: ['pagination'],
  }),
  fillEx({
    slug: 'fill-lab-timing-safe',
    title: 'Constant-time comparison',
    prompt: 'Fill the blanks so short or garbage signatures are rejected without throwing, and real ones are compared in constant time.',
    template: 'if (given.length !== expected.length) return ___;\nreturn ___(given, expected);',
    blanks: [['false'], ['timingSafeEqual', 'crypto.timingSafeEqual']],
    hints: ['The comparison function throws on different lengths.'],
    explanation: 'Signature lengths are public, so checking them first leaks nothing and avoids the exception. `timingSafeEqual` then examines every byte, whatever the content.',
    skills: ['webhook-security'],
  }),
  fillEx({
    slug: 'fill-lab-replay-text',
    title: 'Replay protection',
    mode: 'text',
    prompt: 'Fill the blanks in this description of webhook replay protection.',
    template: 'A valid signature does not stop replays. Also reject deliveries whose signed ___ is more than a few minutes away from your clock, and skip event ___ you have already processed, while still answering them with status ___.',
    blanks: [['timestamp', 'time'], ['ids', 'id'], ['200']],
    hints: ['Two checks, and a status code that stops provider retries.'],
    explanation: 'The signed timestamp bounds how old a delivery may be, the event-id store catches repeats inside that window, and a 200 for duplicates keeps the provider from retrying forever.',
    skills: ['webhook-security', 'idempotency'],
  }),
  fillEx({
    slug: 'fill-lab-mapper',
    title: 'Two conversions in a mapper',
    prompt: 'Fill the blanks so Unix seconds become a correct date and unknown statuses get an explicit fallback.',
    template: "createdAt: new Date(dto.created * ___).toISOString(),\nstatus: STATUS[dto.status] ___ 'unknown',",
    blanks: [['1000'], ['??']],
    hints: ['`Date` counts milliseconds.', 'Which operator falls back only for `undefined` and `null`?'],
    explanation: 'Multiplying by 1000 converts seconds to the milliseconds `Date` expects. `??` falls back only when the lookup found nothing, which is the tolerant-reader rule for new enum values.',
    skills: ['data-transformation'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet has a symptom: a production incident, a failing test, or a security finding. Click the line that **causes** it. The line where the error appears is often not where the bug lives.

### Worked example

Symptom: tokens are refetched on every request, and the provider starts rate-limiting the token endpoint.

\`\`\`js
async function getToken() {
  if (cached && clock.now() < cached.expiresAt) return cached.token;
  const r = await fetchToken();
  cached = { token: r.accessToken, expiresAt: clock.now() + r.expiresIn };
  return cached.token;
}
\`\`\`

The cache check on line 2 looks fine. The cause is line 4: \`expiresIn\` is in **seconds**, so the token is treated as expiring after 3.6 seconds. The fix is \`r.expiresIn * 1000\`.

### Common mistakes

- Clicking the line that throws instead of the line that produced the bad value.
- Stopping at the first suspicious line without checking it explains the symptom.
- Forgetting that some bugs span two lines.
`, [
  spotEx({
    slug: 'spot-lab-mutated-request',
    title: 'Bearer tokens in the request log',
    prompt: 'After each API call, the app logs the request object it built. A security review finds full bearer tokens in those logs, even though the logging code never reads the token. Click the buggy line.',
    code: code`
      function withAuth(transport, getToken) {
        return async (req) => {
          const token = await getToken();
          req.headers.authorization = 'Bearer ' + token;
          return transport(req);
        };
      }`,
    bugLines: [4],
    hints: ['Whose object is being changed?'],
    explanation: 'Line 4 mutates the caller\'s request, so the token ends up in an object the caller later logs. Send a copy instead: `transport({ ...req, headers: { ...req.headers, authorization: ... } })`.',
    skills: ['debugging', 'tokens'],
  }),
  spotEx({
    slug: 'spot-lab-ambiguous-retry',
    title: 'Duplicate orders after network blips',
    prompt: 'During a week of flaky networking, some customers got two orders for one checkout. Orders are created with a POST that carries no idempotency key. Click the buggy line.',
    code: code`
      function shouldRetry(request, err) {
        if (err.code === 'ECONNREFUSED') return true;
        if (err.code === 'ECONNRESET') return true;
        return false;
      }`,
    bugLines: [3],
    hints: ['Which of these errors might happen after the provider already acted?'],
    explanation: 'A refused connection (line 2) never reached the provider, so retrying is safe. A reset (line 3) can happen after the order was created, so it should retry only when the request is safe to repeat, for example when it has an idempotency key.',
    skills: ['debugging', 'idempotency'],
  }),
  spotEx({
    slug: 'spot-lab-remaining-zero',
    title: 'Waiting at the wrong times',
    prompt: 'The client never waits when `remaining` is 0 (and then gets 429s), yet it pauses whenever plenty of requests remain. Click the buggy line.',
    code: code`
      function waitBeforeNext(info, nowMs) {
        if (!info.remaining) return 0;
        return Math.max(0, info.resetAt - nowMs);
      }`,
    bugLines: [2],
    hints: ['What is `!0`?'],
    explanation: 'Line 2 is inverted: `!info.remaining` is true exactly when `remaining` is 0, so the function skips the wait in the one case that needs it. It should be `if (info.remaining === null || info.remaining > 0) return 0;`.',
    skills: ['debugging', 'rate-limiting'],
  }),
  spotEx({
    slug: 'spot-lab-link-last',
    title: 'An export with a gap',
    prompt: 'A 10-page export only contains the items from page 1 and page 10. Click the buggy line.',
    code: code`
      async function exportAll(firstUrl) {
        const items = [];
        let url = firstUrl;
        while (url) {
          const res = await transport({ method: 'GET', url, headers: {} });
          items.push(...JSON.parse(res.body));
          const links = parseLinkHeader(res.headers.link);
          url = links.last && links.last !== url ? links.last : null;
        }
        return items;
      }`,
    bugLines: [8],
    hints: ['Which relation points at the following page?'],
    explanation: 'Line 8 follows `rel="last"`, jumping straight from page 1 to page 10. It should follow `links.next ?? null`, which visits every page in order.',
    skills: ['debugging', 'pagination'],
  }),
  spotEx({
    slug: 'spot-lab-strict-equals',
    title: 'A timing leak',
    prompt: 'Every genuine webhook verifies correctly, but a security review says the verifier leaks timing information that helps an attacker forge signatures. Click the buggy line.',
    code: code`
      function verify(rawBody, header, secret) {
        const parsed = parseSignatureHeader(header);
        if (!parsed) return false;
        const expected = createHmac('sha256', secret).update(parsed.timestamp + '.' + rawBody).digest('hex');
        return parsed.signatures.some((sig) => sig === expected);
      }`,
    bugLines: [5],
    hints: ['How long does `===` take on strings that differ in the first character versus the last?'],
    explanation: 'Line 5 compares with `===`, which stops at the first mismatching character, so response times reveal how much of a guess was correct. Use a length check plus `timingSafeEqual` on buffers.',
    skills: ['debugging', 'webhook-security'],
  }),
  spotEx({
    slug: 'spot-lab-duplicate-409',
    title: 'Endpoint disabled by the provider',
    prompt: 'The provider disabled your webhook endpoint after three days of "failed deliveries", yet every event was processed exactly once. Click the buggy line.',
    code: code`
      async function receive(req) {
        if (!verify(req.rawBody, req.headers['webhook-signature'])) return { status: 400 };
        const event = JSON.parse(req.rawBody);
        if (await seen.has(event.id)) return { status: 409 };
        await queue.add(event);
        await seen.add(event.id);
        return { status: 200 };
      }`,
    bugLines: [4],
    hints: ['How does the provider read a non-2xx status?'],
    explanation: 'Line 4 answers duplicates with 409, so every retried delivery looks like a failure and the provider keeps retrying until it gives up on the endpoint. Duplicates should get a 200.',
    skills: ['debugging', 'idempotency'],
  }),
  spotEx({
    slug: 'spot-lab-seconds-dates',
    title: 'Everything happened in 1970',
    prompt: 'In the admin panel, every subscription shows a start date and a renewal date in January 1970. Click the two buggy lines.',
    code: code`
      function mapSubscription(dto) {
        return {
          id: dto.id,
          status: STATUS[dto.status] ?? 'unknown',
          startedAt: new Date(dto.start_date).toISOString(),
          renewsAt: new Date(dto.current_period_end).toISOString(),
          seats: dto.quantity ?? 1,
        };
      }`,
    bugLines: [5, 6],
    hints: ['Both dates come from Unix timestamps.'],
    explanation: 'Lines 5 and 6 pass Unix **seconds** to `new Date`, which expects milliseconds, so both dates land a few weeks after the 1970 epoch. Multiply each by 1000.',
    skills: ['debugging', 'data-transformation'],
  }),
  spotEx({
    slug: 'spot-lab-config-fallback',
    title: 'Production pointed at the sandbox',
    prompt: 'After an infrastructure change dropped `PAY_MODE` from production\'s environment, checkouts "succeeded" for an hour but no money was collected. Click the two lines that let this happen silently.',
    code: code`
      function loadConfig(env) {
        const mode = env.PAY_MODE ?? 'test';
        const apiKey = env.PAY_API_KEY;
        if (!apiKey) throw new Error('PAY_API_KEY is required');
        const baseUrl = mode === 'live' ? 'https://api.pay.example' : 'https://sandbox.pay.example';
        const key = mode === 'live' ? apiKey : env.PAY_TEST_KEY;
        return { mode, baseUrl, key };
      }`,
    bugLines: [2, 6],
    hints: ['What does the loader do when the mode variable is missing?', 'Which line quietly swaps in a different key?'],
    explanation: 'Line 2 silently defaults the mode to `test`, and line 6 then swaps in the test key, so production talks to the sandbox without any error. Derive the mode from the key prefix and refuse a test key when `APP_ENV` is production.',
    skills: ['debugging', 'deployment'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: a header and its job, a failure and its fix, a pattern and the problem it solves. Seeing them side by side helps you tell apart things that are easy to confuse, like \`x-ratelimit-reset\` and \`Retry-After\`.

Integration work is full of near-twins: two reset headers with different units, two pagination styles that both say "next", two failures that both look like timeouts but differ in whether the provider acted. Matching makes you name the difference instead of relying on a vague sense of familiarity.

### Worked example

Match status codes to actions: 422 → fix the input; 503 → retry with backoff; 401 → alert, our credentials are wrong. Start with the pair you are surest of. Each one you place narrows the choices for the rest.

### Common mistakes

- Guessing early. Place the certain pairs first.
- Matching on a shared word instead of the actual meaning.
`, [
  matchEx({
    slug: 'match-lab-headers',
    title: 'Integration headers',
    prompt: 'Match each header with its job.',
    pairs: [
      ['`authorization`', 'Carries the Bearer token or Basic credentials'],
      ['`idempotency-key`', 'Lets the provider recognize a repeated POST'],
      ['`retry-after`', 'Says how long to wait after a 429 or 503'],
      ['`link`', 'Points at the next and last pages'],
      ['`x-ratelimit-remaining`', 'Requests left in the current window'],
      ['`webhook-signature`', 'HMAC proving a delivery came from the provider'],
    ],
    hints: ['Some headers travel from you to the provider, others come back.'],
    explanation: 'Requests carry `authorization` and `idempotency-key`. Responses carry `retry-after`, `link`, and the rate-limit headers. Webhook deliveries carry the signature header so you can verify them.',
  }),
  matchEx({
    slug: 'match-lab-failures',
    title: 'Failure to reaction',
    difficulty: 2,
    prompt: 'Match each failure with the right reaction from your client.',
    pairs: [
      ['Connection refused', 'Retry: the request never left'],
      ['Timeout on a POST without a key', 'Do not retry blindly; check state first'],
      ['429 with Retry-After: 2', 'Sleep 2000 ms, then retry'],
      ['402 card_declined', 'Show a friendly decline message'],
      ['401 invalid_api_key', 'Alert operators about the configuration'],
    ],
    hints: ['Ask whether the provider might already have acted.'],
    explanation: 'Never-sent requests are safe to retry, ambiguous ones are not without a key, rate limits need waiting, declines are business outcomes for the user, and auth failures are your configuration bug.',
  }),
  matchEx({
    slug: 'match-lab-pagination',
    title: 'Pagination styles',
    prompt: 'Match each pagination style with how a client follows it.',
    pairs: [
      ['Cursor in the body', 'Send next_cursor back while has_more is true'],
      ['Link header', 'Follow the rel="next" URL exactly as given'],
      ['Offset or page number', 'Increment the page and dedupe items by id'],
      ['Incremental sync', 'Save the cursor after each fully applied page'],
    ],
    hints: ['Only one style can show the same item on two pages.'],
    explanation: 'Cursors and Link headers let the provider decide where the next page starts. Offsets shift when data changes, so consumers dedupe. Sync jobs persist their cursor only after a page is applied, so a crash never skips items.',
  }),
  matchEx({
    slug: 'match-lab-patterns',
    title: 'Integration patterns',
    difficulty: 2,
    prompt: 'Match each pattern with the problem it solves.',
    pairs: [
      ['Transport seam', 'Testing a client without the network'],
      ['Single-flight refresh', 'A stampede of token requests'],
      ['Anti-corruption layer', 'Provider field names spreading through the app'],
      ['Tolerant reader', 'Breaking when the provider adds an enum value'],
      ['Recorded fixtures', 'Fakes that drift from real responses'],
      ['Retry budget', 'Retry storms during a provider outage'],
    ],
    hints: ['Each pattern names its mechanism; think about the failure it prevents.'],
    explanation: 'Each pattern targets one recurring integration failure. Knowing the failure first makes it obvious which pattern to reach for in a design review.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through a solution one step at a time. At each checkpoint, **predict the next step before you reveal it**. Predicting forces you to use what you know, and a wrong prediction shows you exactly where your understanding has a gap.

### Worked example

Problem: a provider answers \`429\` with \`Retry-After: 30\`, and your request handler must answer its own caller within 5 seconds.

1. Convert the header: 30 seconds is 30 000 ms.
2. Predict: should the handler sleep 30 seconds and retry? No, that blows its own 5-second deadline.
3. Instead, return a typed rate-limit error (or queue the work for later). The prediction step is where you catch that design flaw.

### Common mistakes

- Clicking through without predicting. That turns the exercise into reading.
- Skipping the explanation after a correct guess. Check that your reasoning matched, not just your answer.
`, [
  stepsEx({
    slug: 'worked-lab-client',
    title: 'Designing a shipping-rates client',
    prompt: 'You must integrate a shipping provider\'s `GET /v1/rates?from=...&to=...` endpoint, authenticated with an `x-api-key` header. Design the client step by step.',
    steps: [
      { text: 'Start with the seam: `createShippingClient({ baseUrl, apiKey, transport })`. Tests will pass a fake transport; production passes one that wraps `fetch`.',
        question: 'Where should the API key go?', options: ['In an `x-api-key` header added by the client', 'In the query string', 'In every caller\'s code'], answer: 0 },
      { text: 'The client adds `x-api-key` to every request, so callers never touch the secret, and logs redact it. The query is built with `URLSearchParams`, skipping empty filters.',
        question: 'The provider answers 503. What should the client do?', options: [
          "Retry with backoff, since GET is safe to repeat",
          "Return an empty rate list so the page still renders",
          "Throw immediately and never retry",
        ], answer: 0 },
      { text: 'GET is idempotent, so a 503 is retried with jittered backoff inside a total deadline. A 422 (bad postcode) is thrown at once as a typed error.',
        question: 'The rates come back as `{ "amount": "12.30", "currency": "usd", "service_level": "express_plus" }`. How should `amount` be converted?', options: ['Digit-string conversion to 1230 minor units', '`parseFloat("12.30") * 100`', 'Keep it as a string'], answer: 0 },
      { text: 'A mapper converts the amount with string math (no float drift), uppercases the currency, and maps the unknown `express_plus` level to `"unknown"` instead of crashing. The rest of the app sees `{ amountCents: 1230, currency: "USD", level: "unknown" }` and never the provider\'s shapes.' },
    ],
    hints: ['Think seam, auth, failures, then data.'],
    explanation: 'A good client is a stack of small decisions: an injectable transport for tests, auth added in one place, failures classified by safety, and a tolerant mapper at the boundary. Each decision comes from a module of this course.',
    skills: ['design-patterns', 'reliability'],
  }),
  stepsEx({
    slug: 'worked-lab-outage',
    title: 'Surviving a provider outage',
    prompt: 'At 14:00 a payment provider starts returning 503 for 80% of requests. Your service sends 100 requests per second, and each request may be retried up to 3 times. Reason through what happens.',
    steps: [
      { text: 'Without any limit, each failing request makes up to 3 more attempts. Most attempts fail, so most requests use all their retries.',
        question: 'Roughly how much traffic does the provider now see from you?', options: ['Close to 4 times normal', 'The same as normal', 'Half of normal'], answer: 0 },
      { text: 'Close to 400 requests per second hit a provider that is already struggling: a retry storm. Backoff with jitter spreads the attempts out but does not reduce the total.',
        question: 'Which mechanism caps the total number of retries?', options: [
          "A shared retry budget, such as 10% of requests",
          "A longer timeout on every attempt to the provider",
          "More jitter",
        ], answer: 0 },
      { text: 'A retry budget allows retries only up to a fraction of real traffic, so the extra load stays near 10%. Requests that cannot retry fail fast with a clear "provider unavailable" error.',
        question: 'What should the checkout page show for those failures?', options: ['"Payments are temporarily unavailable." with a retry option', 'The provider\'s raw 503 body', 'A success message, charging later'], answer: 0 },
      { text: 'The domain error maps to a friendly message, the provider gets breathing room to recover, and every POST that was retried carried the same idempotency key, so no customer is charged twice when the provider comes back.' },
    ],
    hints: ['Count attempts per request, then think about what caps them.'],
    explanation: 'Per-request retries multiply load during an outage. A shared retry budget caps the extra traffic, idempotency keys keep the retries that do happen safe, and error mapping keeps the user experience honest.',
    skills: ['reliability', 'idempotency'],
  }),
  stepsEx({
    slug: 'worked-lab-webhook',
    title: 'One delivery through every check',
    prompt: 'A delivery arrives at your endpoint: header `webhook-signature: t=1760000000,v1=<hex>`, body `{"id":"evt_42","type":"invoice.paid",...}`, your clock reads 1760000045 s. Walk it through the pipeline.',
    steps: [
      { text: 'First, parse the header: `t = 1760000000` and one `v1` value. Then compute `HMAC_SHA256(secret, "1760000000." + rawBody)` over the **raw** body.',
        question: 'The HMAC matches. Is the delivery safe to act on now?', options: [
          "Not yet: check freshness and duplicates first",
          "Yes, because a valid signature proves the delivery is new",
          "Only after decrypting the payload",
        ], answer: 0 },
      { text: 'The signature proves authenticity, not freshness. The timestamp is 45 seconds old, inside the 300-second tolerance, so it passes.',
        question: '`evt_42` is already in the processed-ids store. What does the endpoint return?', options: ['200, without enqueueing it again', '409 Conflict', '400 Bad Request'], answer: 0 },
      { text: 'It is a provider retry, so the endpoint acknowledges it with 200 and does nothing else. Now suppose `evt_42` were new, and the queue rejected the write.',
        question: 'What should the endpoint do then?', options: ['Return 503 and not record the id', 'Return 200 and record the id', 'Return 400'], answer: 0 },
      { text: 'A 503 makes the provider retry later, and because the id was not recorded, the retry is processed normally. When the queue write succeeds, the id is recorded and the endpoint returns 200 within milliseconds, leaving the real work to a worker.' },
    ],
    hints: ['Signature, freshness, dedupe, enqueue, record: in that order.'],
    explanation: 'Each check covers a gap the others leave: forged bytes, old replays, legitimate retries, and temporary failures on your side. Recording the id only after a successful enqueue is what makes the 503 path safe.',
    skills: ['webhook-security', 'idempotency'],
  }),
  stepsEx({
    slug: 'worked-lab-migration',
    title: 'A provider changes its API',
    prompt: 'Your provider announces API version `2025-06`: `total: "12.50"` becomes `amount: { value: 1250, currency }`, and `state` becomes `status` with new spellings. Plan the migration.',
    steps: [
      { text: 'Your nightly contract check runs `diffShapes(storedFixture, freshSandboxResponse)` and reports `added: ["amount", "amount.currency", "amount.value", "status"]`, `removed: ["state", "total"]`.',
        question: 'Where in your code does this change need to be handled?', options: ['Only in the order mapper at the boundary', 'In every file that reads orders', 'In the database schema'], answer: 0 },
      { text: 'Because the provider\'s shapes stop at the anti-corruption layer, only the mapper changes. It branches on `api_version` and normalizes both versions into the same domain order.',
        question: 'During the switchover you receive both versions. What should the mapper do with `api_version: "2024-03"`, which you never planned for?', options: ['Reject it with an "unsupported api_version" error', 'Guess it is v2', 'Map it with v1 rules'], answer: 0 },
      { text: 'Unknown versions fail loudly, because silently mis-mapping money is worse than an alert. You record new sandbox fixtures for v2, and the replay transport fails any test that sends an unrecorded request.',
        question: 'After the upgrade, what removes the v1 branch safely?', options: [
          "Waiting until no v1 payloads arrive, then deleting it",
          "Deleting it on day one, once v2 is the default version",
          "Keeping it forever",
        ], answer: 0 },
      { text: 'Once logs show only v2 payloads for a while, you delete the v1 branch and its fixtures. The rest of the app never noticed the migration, which is the payoff of mapping at the edge.' },
    ],
    hints: ['Detection, isolation, verification, cleanup.'],
    explanation: 'Contract diffs detect drift early, the mapper isolates it to one place, recorded fixtures prove the new mapping against real shapes, and cleanup waits until real traffic shows the old version is gone.',
    skills: ['data-transformation', 'testing'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
