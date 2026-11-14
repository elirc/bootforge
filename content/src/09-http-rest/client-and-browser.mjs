import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, reviewEx, retrieve, code } from '../_lib.mjs';

// The client side of HTTP and the browser's rules (wave 15, A-07): a fetch client that checks response.ok, reads JSON
// errors, times out with AbortSignal.timeout and retries 429/503 safely; then cookies (HttpOnly, Secure, SameSite),
// CORS preflight and CSRF. fetch is injected and returns real `Response` objects, so tests need no network; sleeps
// are injected too, so retry tests never wait.

/** Retrieval items open the lesson (owner rule): stable sort, `retrieves` first. */
const retrievalsFirst = (l) => ({ ...l, exercises: [...l.exercises.filter((e) => e.retrieves), ...l.exercises.filter((e) => !e.retrieves)] });

// ---------- Lesson: fetch-client ----------

export const fetchLesson = retrievalsFirst(lesson(
  'fetch-client',
  'A fetch client: ok, errors, timeouts and retries',
  `
**Retrieve from course 4:** give every remote call a timeout (\`AbortSignal.timeout\`) and retry only transient failures, with capped exponential backoff ([retry and timeouts](/lesson/async-js/patterns/async-utilities), [cancellation](/lesson/async-js/patterns/cancellation)). The first two items check that; this lesson adds what HTTP says about *which* failures are transient and *when* to come back.

## fetch resolves for every HTTP answer

\`fetch\` (built into browsers and Node 18+) returns a promise that **resolves as soon as headers arrive, whatever the status**. A 404 or a 500 is a successful *fetch*. It rejects only when no HTTP response arrived at all: DNS failure, connection refused, or an abort. So every client has to look at the status itself.

\`\`\`js
export class HttpError extends Error {
  constructor(status, message, body) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.body = body;
  }
}

export async function getJson(fetchFn, url) {
  const res = await fetchFn(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
  const text = await res.text();
  let body = text;
  try { body = text ? JSON.parse(text) : null; } catch { /* a proxy's HTML error page */ }
  if (!res.ok) {
    throw new HttpError(res.status, body?.error?.message ?? \`HTTP \${res.status}\`, body);
  }
  return body;
}
\`\`\`

Walk through it:

- \`res.ok\` is \`true\` for 200–299 only. Check it before trusting the body.
- Read the body **once** (\`text()\`), then try \`JSON.parse\`. Error responses are often not JSON: a load balancer's 502 page is HTML, so \`await res.json()\` would throw a confusing SyntaxError and hide the real status.
- Turn a failed response into an error object that keeps \`status\` and the parsed body, so callers can branch: 401 → log in again, 404 → show "not found", 422/400 → show field errors.
- The timeout signal is the one from course 4: a hung server otherwise keeps the request waiting for minutes, and the rejection is a \`TimeoutError\`, not an \`HttpError\`.

### What HTTP adds to retries

Your retry helper from course 4 already knows *how* to wait. HTTP tells it *whether* and *how long*:

- **Which statuses:** 429 (rate limited) and 503 (temporarily unavailable), sometimes 502/504. Never 400, 401, 403, 404 or 422: the same request fails the same way.
- **Which requests:** a retry sends the request again, so it must be idempotent (GET, HEAD, PUT, DELETE; see [Methods & Semantics](/lesson/http-rest/http/methods-and-semantics)). A POST is retried only with an \`Idempotency-Key\` header, or a payment can be charged twice.
- **How long:** \`Retry-After\` overrides your own schedule. It comes in two forms: seconds (\`Retry-After: 120\`) or an HTTP date (\`Retry-After: Wed, 21 Oct 2026 07:28:00 GMT\`, wait until then). Only when it is missing or unreadable does the client fall back to its backoff.

### Common mistakes

- \`const data = await (await fetch(url)).json()\` with no \`ok\` check: a 500's error body is used as data.
- Retrying a POST on timeout without an idempotency key.
- Retrying in a tight loop with no delay, which turns one overloaded server into a retry storm.
`,
  [
    quiz({
      slug: 'quiz-fetch-404',
      prompt: '`const res = await fetch("/api/tasks/99")` and the server answers 404 with a JSON error body. What happens?',
      options: [
        'The promise rejects with a TypeError that carries the status',
        'It resolves; `res.ok` is false and `res.status` is 404',
        'It rejects with an HttpError, and `res.status` is set on the error',
        'It resolves with `res.ok` true, because a body was returned',
      ],
      answer: 1,
      skills: ['http-semantics', 'error-handling'],
      hints: ['fetch rejects only when there is no HTTP response at all.'],
      explanation:
        'Any HTTP response, including 404 and 500, resolves the fetch promise. `res.ok` is true only for 200–299, so the code must check it (or the status) and decide. fetch has no HttpError type; that is something your client wraps around it.',
    }),
    quiz({
      slug: 'quiz-retry-which',
      prompt: 'Your client sees these four failures. Which one should it retry automatically?',
      options: [
        '`POST /payments` timed out, and no Idempotency-Key header was sent',
        '`GET /tasks` answered 503 with `Retry-After: 2`',
        '`PATCH /tasks/4` answered 400 because the title is empty',
        '`GET /tasks/9` answered 404 Not Found',
      ],
      answer: 1,
      skills: ['idempotency', 'reliability'],
      hints: ['Two questions: can it succeed later, and is it safe to send twice?'],
      explanation:
        'A 503 on an idempotent GET is the textbook retry, and the server even says when. The 400 and 404 will fail the same way again. The POST may already have been processed before the timeout; retrying it without an idempotency key risks a double charge.',
    }),
    outputEx({
      slug: 'output-response-ok',
      code: code`
        for (const status of [200, 201, 204, 301, 404, 503]) {
          const res = new Response(status === 204 ? null : 'body', { status });
          console.log(status, res.ok);
        }
        const res = new Response('{"error":{"message":"no such task"}}', { status: 404 });
        const body = await res.json();
        console.log(res.ok, body.error.message);
      `,
      difficulty: 2,
      skills: ['http-semantics'],
      hints: ['ok covers one status family only.'],
      explanation:
        '`ok` is true exactly for 200–299, so 200, 201 and 204 are ok, and 301, 404 and 503 are not. A 404 can still carry a perfectly readable JSON body; reading it is how the client shows a useful message.',
    }),
    codeEx({
      slug: 'get-json',
      title: 'getJson with HttpError',
      prompt: code`
        Export \`class HttpError extends Error\` (with \`name\` \`'HttpError'\`, a \`status\` and a \`body\`) and \`async function getJson(fetchFn, url)\`:
        - Call \`fetchFn(url, { headers: { accept: 'application/json' } })\`.
        - Read the body as text and parse it as JSON when possible; an empty body is \`null\`, a body that is not JSON stays the text.
        - If \`res.ok\`, return the parsed body.
        - Otherwise throw an \`HttpError\` with \`status\` = \`res.status\`, \`body\` = the parsed body (or text), and \`message\` = \`body.error.message\`, else \`body.message\`, else \`'HTTP <status>'\`.
        - If \`fetchFn\` itself rejects (a network error), let that error through unchanged.
      `,
      starter: code`
        export class HttpError extends Error {
          // constructor(status, message, body)
        }

        export async function getJson(fetchFn, url) {
          // your code here
        }
      `,
      solution: code`
        export class HttpError extends Error {
          constructor(status, message, body) {
            super(message);
            this.name = 'HttpError';
            this.status = status;
            this.body = body;
          }
        }

        export async function getJson(fetchFn, url) {
          const res = await fetchFn(url, { headers: { accept: 'application/json' } });
          const text = await res.text();
          let body = text === '' ? null : text;
          if (text !== '') {
            try {
              body = JSON.parse(text);
            } catch {
              // not JSON: keep the text
            }
          }
          if (!res.ok) {
            const message = body?.error?.message ?? body?.message ?? 'HTTP ' + res.status;
            throw new HttpError(res.status, message, body);
          }
          return body;
        }
      `,
      tests: [
        { name: 'returns parsed JSON and asks for JSON', code: "assert.equal(typeof mod.getJson, 'function', 'export getJson');\nlet seen;\nconst fetchFn = async (url, init) => { seen = { url, init }; return new Response(JSON.stringify([{ id: 1 }]), { status: 200, headers: { 'content-type': 'application/json' } }); };\nassert.deepStrictEqual(await mod.getJson(fetchFn, '/api/tasks'), [{ id: 1 }]);\nassert.equal(seen.url, '/api/tasks');\nassert.equal(seen.init?.headers?.accept, 'application/json');" },
        { name: 'a 404 with a JSON error body becomes an HttpError', code: "const fetchFn = async () => new Response(JSON.stringify({ error: { code: 'not_found', message: 'no such task' } }), { status: 404 });\nawait assert.rejects(mod.getJson(fetchFn, '/api/tasks/9'), (err) => {\n  assert.ok(err instanceof mod.HttpError, 'throw an HttpError');\n  assert.ok(err instanceof Error, 'HttpError extends Error');\n  assert.equal(err.name, 'HttpError');\n  assert.equal(err.status, 404);\n  assert.equal(err.message, 'no such task');\n  assert.deepStrictEqual(err.body, { error: { code: 'not_found', message: 'no such task' } });\n  return true;\n});" },
        { name: 'a top-level message is used when there is no error object', code: "const fetchFn = async () => new Response(JSON.stringify({ message: 'slow down' }), { status: 429 });\nawait assert.rejects(mod.getJson(fetchFn, '/x'), (err) => err.status === 429 && err.message === 'slow down');" },
        { name: 'an HTML 502 page keeps the status and the text', code: "const fetchFn = async () => new Response('<html><h1>502 Bad Gateway</h1></html>', { status: 502 });\nawait assert.rejects(mod.getJson(fetchFn, '/x'), (err) => {\n  assert.equal(err.status, 502);\n  assert.equal(err.message, 'HTTP 502');\n  assert.equal(err.body, '<html><h1>502 Bad Gateway</h1></html>');\n  return true;\n});" },
        { name: 'an empty 204 returns null; an empty 500 still throws', code: "assert.equal(await mod.getJson(async () => new Response(null, { status: 204 }), '/x'), null);\nawait assert.rejects(mod.getJson(async () => new Response('', { status: 500 }), '/x'), (err) => err.status === 500 && err.message === 'HTTP 500' && err.body === null);" },
        { name: 'every 2xx is ok, a 3xx or 4xx is not', code: "assert.deepStrictEqual(await mod.getJson(async () => new Response('{\"id\":7}', { status: 201 }), '/x'), { id: 7 });\nawait assert.rejects(mod.getJson(async () => new Response('{}', { status: 400 }), '/x'), (err) => err.status === 400 && err.message === 'HTTP 400');" },
        { name: 'network errors pass through unchanged', code: "const boom = new TypeError('fetch failed');\nawait assert.rejects(mod.getJson(async () => { throw boom; }, '/x'), (err) => err === boom);" },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['error-handling', 'http-semantics'],
      hints: [
        'Read `await res.text()` once, then try JSON.parse inside try/catch.',
        'Check `res.ok` after you have the body, so the error can carry it.',
        'Optional chaining with `??` picks the first message that exists: `body?.error?.message ?? body?.message ?? ...`.',
      ],
      explanation:
        'A client wrapper earns its keep by turning "a response arrived" into "this worked" or "this failed, here is why". Reading text first and parsing defensively means an HTML error page from a proxy cannot hide the real status behind a SyntaxError. Keeping `status` and `body` on the error lets the UI branch on 401, 404 or field errors, while a genuine network failure stays a different kind of error.',
    }),
    retrieve('async-js/patterns/timeout-retry-backoff', outputEx({
      slug: 'output-backoff-schedule',
      title: 'Capped backoff schedule',
      code: code`
        const delays = [];
        for (let attempt = 0; attempt < 5; attempt++) {
          delays.push(Math.min(1000, 100 * 2 ** attempt));
        }
        console.log(delays.join(' '));
        console.log(delays.reduce((a, b) => a + b, 0));
      `,
      skills: ['reliability'],
      hints: ['100, 200, 400, ... and nothing above the 1000 cap.'],
      explanation:
        'The raw schedule doubles: 100, 200, 400, 800, 1600. The cap clips the last one to 1000, so the line is `100 200 400 800 1000` and the total wait is 2500 ms. This is the schedule your course 4 retry helper uses when the server gives no `Retry-After`.',
    })),
    retrieve('async-js/patterns/abort-signal', codeEx({
      slug: 'fetch-with-timeout',
      title: 'Timeouts with AbortSignal',
      prompt: code`
        Export \`fetchWithTimeout(fetchFn, url, { timeoutMs, signal } = {})\` that calls \`fetchFn(url, { signal: s })\` and returns its promise, where \`s\` aborts after \`timeoutMs\` (use \`AbortSignal.timeout\`) **or** when the caller's optional \`signal\` aborts (combine them with \`AbortSignal.any\`). Without a caller signal, use the timeout signal alone.
      `,
      starter: code`
        export function fetchWithTimeout(fetchFn, url, { timeoutMs, signal } = {}) {
          // your code here
        }
      `,
      solution: code`
        export function fetchWithTimeout(fetchFn, url, { timeoutMs, signal } = {}) {
          const timeout = AbortSignal.timeout(timeoutMs);
          const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
          return fetchFn(url, { signal: combined });
        }
      `,
      tests: [
        { name: 'a fast response resolves normally', code: "assert.equal(typeof mod.fetchWithTimeout, 'function', 'export fetchWithTimeout');\nconst res = await mod.fetchWithTimeout(async () => new Response('ok'), '/x', { timeoutMs: 500 });\nassert.equal(await res.text(), 'ok');" },
        { name: 'a hung request rejects with a TimeoutError', code: "const hang = (url, init) => new Promise((_, reject) => { init.signal.addEventListener('abort', () => reject(init.signal.reason)); });\n// AbortSignal.timeout uses an unref'd timer, so a ref'd guard timer keeps the test process alive (and fails a version that never times out).\nlet guard;\nconst tooSlow = new Promise((_, reject) => { guard = setTimeout(() => reject(new Error('still waiting after 2 s: the request was never aborted')), 2000); });\nconst started = Date.now();\ntry {\n  await assert.rejects(Promise.race([mod.fetchWithTimeout(hang, '/x', { timeoutMs: 30 }), tooSlow]), (err) => err.name === 'TimeoutError');\n} finally {\n  clearTimeout(guard);\n}\nassert.ok(Date.now() - started < 1500, 'it should give up after about timeoutMs');" },
        { name: 'the caller can cancel before the timeout', code: "const hang = (url, init) => new Promise((_, reject) => { init.signal.addEventListener('abort', () => reject(init.signal.reason)); });\nconst controller = new AbortController();\nconst p = mod.fetchWithTimeout(hang, '/x', { timeoutMs: 5000, signal: controller.signal });\ncontroller.abort();\nawait assert.rejects(p, (err) => err.name === 'AbortError');" },
        { name: 'passes an AbortSignal to fetch', code: "let got;\nawait mod.fetchWithTimeout(async (url, init) => { got = init?.signal; return new Response(''); }, '/x', { timeoutMs: 100 });\nassert.ok(got instanceof AbortSignal, 'pass { signal } to fetchFn');\nassert.equal(got.aborted, false);" },
      ],
      difficulty: 2,
      skills: ['async-control-flow', 'reliability'],
      hints: ['`AbortSignal.timeout(ms)` makes a signal that aborts by itself.', '`AbortSignal.any([a, b])` aborts when either does.'],
      explanation:
        'Signals are the standard cancellation channel: fetch, Node streams and timers all accept one. `AbortSignal.timeout` gives every request an upper bound, and `AbortSignal.any` lets a user action (closing a page, typing a new search) cancel the same request. The rejection reason tells them apart: TimeoutError versus AbortError.',
    })),
    fnEx({
      slug: 'retry-after-delay',
      title: 'Read Retry-After, both forms',
      prompt:
        'Export `retryAfterMs(value, nowMs)`. `value` is the raw `Retry-After` header (a string, or `null` when absent) and `nowMs` the current time in ms. Return the wait in milliseconds:\n\n- digits only (`\'120\'`): that many seconds × 1000;\n- an HTTP date (`Date.parse(value)` is a number): the date minus `nowMs`, and `0` when the date is already past;\n- anything else, or `null`: `null` (the caller falls back to its own backoff).',
      fn: 'retryAfterMs',
      cases: [
        { args: ['120', 0], expect: 120000 },
        { args: ['0', 5000], expect: 0 },
        { args: ['Wed, 21 Oct 2026 07:28:30 GMT', Date.parse('Wed, 21 Oct 2026 07:28:00 GMT')], expect: 30000 },
        { args: ['Wed, 21 Oct 2026 07:28:00 GMT', Date.parse('Wed, 21 Oct 2026 07:29:00 GMT')], expect: 0 },
        { args: ['Wed, 21 Oct 2026 07:28:01 GMT', Date.parse('Wed, 21 Oct 2026 07:28:00 GMT')], expect: 1000 },
        { args: [null, 0], expect: null },
        { args: ['soon', 0], expect: null },
        { args: ['-5', 0], expect: null },
        { args: ['2.5', 0], expect: null },
      ],
      starter: 'export function retryAfterMs(value, nowMs) {\n  // your code here\n}\n',
      solution: code`
        export function retryAfterMs(value, nowMs) {
          if (typeof value !== 'string') return null;
          if (/^\\d+$/.test(value)) return Number(value) * 1000;
          if (!/[a-z]/i.test(value)) return null;
          const at = Date.parse(value);
          if (Number.isNaN(at)) return null;
          return Math.max(0, at - nowMs);
        }
      `,
      skills: ['reliability', 'http-semantics'],
      hints: ['Test the digits-only form first with `/^\\d+$/`.', 'An HTTP date has letters (the day and month names); `Date.parse` returns `NaN` for text it cannot read.', 'Clamp a date in the past to 0 with `Math.max`.'],
      explanation:
        'Retry-After is the server telling the client exactly when it can take the request again, so it overrides the client\'s own backoff. The seconds form is common on 429s, the date form on 503 maintenance windows. Passing `nowMs` in keeps the function testable, and returning `null` for anything unreadable lets the caller fall back to its normal schedule instead of waiting `NaN` milliseconds.',
    }),
    codeEx({
      slug: 'retry-fetch',
      title: 'Retry 429 and 503, safely',
      prompt: code`
        Export \`async function fetchWithRetry(fetchFn, url, init = {}, { retries = 3, baseMs = 100, sleep } = {})\`:
        - Call \`fetchFn(url, init)\`. If the status is 429 or 503 **and** the request is safe to repeat, wait and try again, up to \`retries\` extra attempts. Return the first response that is not retried (or the last one when the retries run out).
        - Safe to repeat: method (\`init.method\`, default \`'GET'\`, any case) is GET, HEAD, PUT or DELETE, or the headers object \`init.headers\` has an \`idempotency-key\`.
        - Wait with \`await sleep(ms)\`: if the response has a \`Retry-After\` header made of digits, \`ms\` is that many seconds × 1000; otherwise \`baseMs * 2 ** n\` for the n-th retry (100, 200, 400, …).
        - Never retry any other status.
      `,
      starter: code`
        export async function fetchWithRetry(fetchFn, url, init = {}, { retries = 3, baseMs = 100, sleep } = {}) {
          // your code here
        }
      `,
      solution: code`
        const RETRY_STATUS = new Set([429, 503]);
        const IDEMPOTENT = new Set(['GET', 'HEAD', 'PUT', 'DELETE']);

        function canRepeat(init) {
          const method = String(init.method ?? 'GET').toUpperCase();
          return IDEMPOTENT.has(method) || init.headers?.['idempotency-key'] !== undefined;
        }

        export async function fetchWithRetry(fetchFn, url, init = {}, { retries = 3, baseMs = 100, sleep } = {}) {
          for (let attempt = 0; ; attempt++) {
            const res = await fetchFn(url, init);
            if (!RETRY_STATUS.has(res.status) || !canRepeat(init) || attempt >= retries) return res;
            const header = res.headers.get('retry-after');
            const ms = header !== null && /^\\d+$/.test(header) ? Number(header) * 1000 : baseMs * 2 ** attempt;
            await sleep(ms);
          }
        }
      `,
      tests: [
        { name: 'retries a 503 GET with backoff, then returns the success', code: "assert.equal(typeof mod.fetchWithRetry, 'function', 'export fetchWithRetry');\nconst statuses = [503, 503, 200]; let calls = 0; const waits = [];\nconst fetchFn = async () => new Response('x', { status: statuses[calls++] });\nconst res = await mod.fetchWithRetry(fetchFn, '/x', {}, { sleep: async (ms) => { waits.push(ms); } });\nassert.equal(res.status, 200);\nassert.equal(calls, 3);\nassert.deepStrictEqual(waits, [100, 200]);" },
        { name: 'honours Retry-After seconds on a 429', code: "let calls = 0; const waits = [];\nconst fetchFn = async () => (calls++ === 0 ? new Response('', { status: 429, headers: { 'retry-after': '2' } }) : new Response('ok', { status: 200 }));\nconst res = await mod.fetchWithRetry(fetchFn, '/x', {}, { sleep: async (ms) => { waits.push(ms); } });\nassert.equal(res.status, 200);\nassert.deepStrictEqual(waits, [2000]);" },
        { name: 'a non-numeric Retry-After falls back to backoff', code: "let calls = 0; const waits = [];\nconst fetchFn = async () => (calls++ === 0 ? new Response('', { status: 503, headers: { 'retry-after': 'soon' } }) : new Response('ok'));\nawait mod.fetchWithRetry(fetchFn, '/x', {}, { baseMs: 50, sleep: async (ms) => { waits.push(ms); } });\nassert.deepStrictEqual(waits, [50]);" },
        { name: 'other statuses are never retried', code: "for (const status of [400, 401, 404, 500, 502]) {\n  let calls = 0;\n  const res = await mod.fetchWithRetry(async () => { calls++; return new Response('', { status }); }, '/x', {}, { sleep: async () => { throw new Error('should not wait'); } });\n  assert.equal(res.status, status);\n  assert.equal(calls, 1, 'status ' + status + ' must not be retried');\n}" },
        { name: 'a POST without an idempotency key is not retried; with one it is', code: "let calls = 0;\nconst always503 = async () => { calls++; return new Response('', { status: 503 }); };\nconst res = await mod.fetchWithRetry(always503, '/pay', { method: 'post' }, { sleep: async () => {} });\nassert.equal(res.status, 503);\nassert.equal(calls, 1, 'a POST may already have been processed');\ncalls = 0;\nconst statuses = [503, 201];\nconst keyed = await mod.fetchWithRetry(async () => new Response('', { status: statuses[calls++] }), '/pay', { method: 'POST', headers: { 'idempotency-key': 'k-1' } }, { sleep: async () => {} });\nassert.equal(keyed.status, 201);\nassert.equal(calls, 2);" },
        { name: 'gives up after the retries and returns the last response', code: "let calls = 0; const waits = [];\nconst res = await mod.fetchWithRetry(async () => { calls++; return new Response('', { status: 503 }); }, '/x', { method: 'DELETE' }, { retries: 3, sleep: async (ms) => { waits.push(ms); } });\nassert.equal(res.status, 503);\nassert.equal(calls, 4, 'one attempt plus three retries');\nassert.deepStrictEqual(waits, [100, 200, 400]);" },
        { name: 'retries: 0 means a single attempt', code: "let calls = 0;\nawait mod.fetchWithRetry(async () => { calls++; return new Response('', { status: 429 }); }, '/x', {}, { retries: 0, sleep: async () => {} });\nassert.equal(calls, 1);" },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['reliability', 'idempotency'],
      hints: [
        'A loop: fetch, decide whether to return, compute the wait, sleep, go again.',
        'Return immediately unless all three hold: the status is 429/503, the request can repeat, and attempts remain.',
        '`res.headers.get("retry-after")` returns a string or null.',
      ],
      explanation:
        'Three independent questions decide a retry: is the failure transient (429/503), is the request safe to repeat (idempotent method or an idempotency key), and is there budget left. Retry-After is the server telling you exactly when it can take the request; exponential backoff is the polite default otherwise. Injecting `sleep` keeps the function honest in tests: the waits are asserted, not slept.',
    }),
    writtenEx({
      slug: 'explain-fetch-errors',
      title: 'Explain: what a fetch client must check',
      prompt: 'In 2–3 sentences, explain why `const data = await (await fetch(url)).json()` is not enough for production code.',
      starter: '',
      solution:
        'fetch resolves for every HTTP response, so a 404 or 500 error body would be used as data; the client must check res.ok and turn failures into errors that keep the status. The body may not be JSON (a proxy HTML page), so parse defensively, and without a timeout signal a hung server makes the request wait indefinitely.',
      rubric: [
        { id: 'resolves-on-error', label: 'Says fetch resolves on 4xx/5xx, so res.ok (or the status) must be checked.' },
        { id: 'non-json', label: 'Mentions that error bodies may not be JSON, so parsing must be defensive.' },
        { id: 'timeout', label: 'Mentions a timeout (AbortSignal.timeout) or a retry policy for transient failures.' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['error-handling'],
      hints: ['What does that line do when the server answers 500 with an HTML page?'],
      explanation:
        'Every one of these gaps shows up in production as a confusing bug far from its cause: undefined fields from an error body, a SyntaxError that hides a 502, a spinner that never stops.',
    }),
  ]
));

// ---------- Lesson: cookies-cors-csrf ----------

export const browserRulesLesson = lesson(
  'cookies-cors-csrf',
  'Cookies, CORS and CSRF',
  `
## What the browser adds to HTTP

A browser is not a neutral HTTP client. It stores cookies and attaches them automatically, and it decides which cross-origin responses a page may read. Three rules follow.

### 1. Session cookies

\`\`\`text
Set-Cookie: sid=9f2c41; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800
\`\`\`

Read the attributes left to right: \`sid=9f2c41\` is the opaque session id (the session itself lives on the server); \`Path=/\` sends it with every path; **\`HttpOnly\`** hides it from \`document.cookie\`, so an XSS bug cannot steal it; **\`Secure\`** sends it over HTTPS only; **\`SameSite=Lax\`** keeps it off cross-site POSTs, fetches and iframes while still sending it when a user follows a link to your site; \`Max-Age\` is its lifetime in seconds (\`Max-Age=0\` deletes it). \`SameSite=None\` must come with \`Secure\`.

### 2. CORS

An **origin** is scheme + host + port: \`https://app.example.com\` and \`https://api.example.com\` are different origins. By default a page may *send* a cross-origin request but not *read* the response. The API opts in with headers:

\`\`\`text
OPTIONS /tasks                                   (the preflight)
Origin: https://app.example.com
Access-Control-Request-Method: PATCH
Access-Control-Request-Headers: content-type

204 No Content
Access-Control-Allow-Origin: https://app.example.com
Access-Control-Allow-Methods: GET, POST, PATCH, DELETE
Access-Control-Allow-Headers: content-type
Access-Control-Allow-Credentials: true
Vary: Origin
\`\`\`

The browser sends a **preflight** \`OPTIONS\` first for non-simple requests (a JSON body, PATCH/PUT/DELETE, custom headers). The server echoes an **allowlisted** origin (never \`*\` when cookies are involved) and lists what is allowed. \`Vary: Origin\` stops caches from serving one origin's answer to another. CORS is enforced by browsers only: \`curl\` ignores it, so **CORS is not authentication**.

### 3. CSRF

Because cookies are attached automatically, a page on \`evil.example\` can submit a form to \`POST /transfer\` on your site and the browser includes the victim's session cookie. Defences, in layers: \`SameSite=Lax\` cookies; checking the \`Origin\` header on every state-changing request against an allowlist; and for older browsers or \`SameSite=None\` setups, a CSRF token the attacker's page cannot read. GET requests must never change data.

### Common mistakes

- \`Access-Control-Allow-Origin: *\` together with credentials (browsers reject it) or reflecting any \`Origin\` (allows everyone).
- Thinking a restrictive CORS policy stops CSRF: a cross-site form POST needs no CORS permission to be *sent*.
- Session cookies without \`HttpOnly\`, readable by any injected script.
`,
  [
    quiz({
      slug: 'quiz-httponly',
      prompt: 'An XSS bug lets an attacker run JavaScript on your site. The session cookie was set with `HttpOnly`. What does HttpOnly change?',
      options: [
        'The script cannot read the cookie through `document.cookie`',
        'The cookie is no longer sent with the attacker\'s requests from your page',
        'The browser blocks every script on the page while the cookie exists',
        'The cookie is sent over HTTPS only, so the attacker cannot sniff it',
      ],
      answer: 0,
      skills: ['authentication'],
      hints: ['HttpOnly is about JavaScript access, not about sending.'],
      explanation:
        'HttpOnly hides the cookie from JavaScript, so the attacker cannot copy the session id to their own machine. Requests the injected script makes from your page still carry the cookie, which is why XSS is still serious. HTTPS-only is the separate `Secure` attribute.',
    }),
    quiz({
      slug: 'quiz-cors-not-auth',
      prompt: 'Your API only allows the origin `https://app.example.com` in its CORS headers. What does that protect against?',
      options: [
        'Scripts on other sites reading your API\'s responses in a victim\'s browser',
        'Anyone calling the API from curl, Postman or another server without permission',
        'Cross-site form POSTs that change data with the victim\'s cookies (CSRF)',
        'Requests that come from mobile apps instead of from the web app',
      ],
      answer: 0,
      skills: ['authorization', 'http-semantics'],
      hints: ['Who enforces CORS?'],
      explanation:
        'CORS is a browser rule about reading cross-origin responses. curl and servers ignore it, so it is not access control: the API still needs authentication and authorization. A cross-site form POST is still sent (CORS only stops the attacker page from reading the answer), so CSRF needs its own defence.',
    }),
    quiz({
      slug: 'quiz-samesite-lax',
      prompt: 'The session cookie is `SameSite=Lax`. A user on `evil.example` submits a hidden form that POSTs to `https://bank.example/transfer`. Is the cookie sent?',
      options: [
        'Yes, because Lax only blocks cookies on cross-site GET requests',
        'No: Lax cookies are not sent on cross-site POSTs',
        'Yes, because forms are top-level navigations and Lax allows those',
        'Only if the bank also sends `Access-Control-Allow-Credentials`',
      ],
      answer: 1,
      skills: ['authentication'],
      hints: ['Lax allows one kind of cross-site request: a safe top-level navigation.'],
      explanation:
        'Lax sends the cookie on cross-site top-level GET navigations (following a link) but not on cross-site POSTs, fetches or iframes, which blocks the classic form-based CSRF. It is a strong default, not a complete defence: an Origin check on state-changing requests covers the remaining cases.',
    }),
    outputEx({
      slug: 'output-parse-cookies',
      code: code`
        const header = 'sid=abc123; theme=dark; cart=%7B%22n%22%3A2%7D';
        const cookies = {};
        for (const part of header.split('; ')) {
          const i = part.indexOf('=');
          cookies[part.slice(0, i)] = decodeURIComponent(part.slice(i + 1));
        }
        console.log(Object.keys(cookies).join(','));
        console.log(cookies.cart);
        console.log(JSON.parse(cookies.cart).n + 1);
        console.log(cookies.missing ?? 'none');
      `,
      difficulty: 2,
      skills: ['authentication'],
      hints: ['The Cookie request header holds name=value pairs only, separated by "; ".'],
      explanation:
        'A request\'s Cookie header carries just name=value pairs; attributes such as HttpOnly only appear in Set-Cookie. Values are often percent-encoded, so `decodeURIComponent` turns `%7B%22n%22%3A2%7D` back into `{"n":2}`. Splitting at the first `=` keeps values that contain `=` intact.',
    }),
    codeEx({
      slug: 'session-cookie',
      title: 'Set and clear the session cookie',
      prompt: code`
        Export two functions that build \`Set-Cookie\` header values for a session cookie named \`sid\`:
        - \`sessionCookie(id, { maxAgeSeconds, secure = true })\` → \`sid=<id>\` (the id passed through \`encodeURIComponent\`), then the attributes \`Path=/\`, \`HttpOnly\`, \`SameSite=Lax\`, \`Max-Age=<maxAgeSeconds>\`, and \`Secure\` unless \`secure\` is \`false\` (for local http development).
        - \`clearSessionCookie({ secure = true } = {})\` → the same cookie with an empty value and \`Max-Age=0\`.
        Attributes are joined with \`'; '\`. Their order does not matter to browsers or to the tests.
      `,
      starter: code`
        export function sessionCookie(id, { maxAgeSeconds, secure = true }) {
          // your code here
        }

        export function clearSessionCookie({ secure = true } = {}) {
          // your code here
        }
      `,
      solution: code`
        function build(value, maxAge, secure) {
          const parts = ['sid=' + value, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=' + maxAge];
          if (secure) parts.push('Secure');
          return parts.join('; ');
        }

        export function sessionCookie(id, { maxAgeSeconds, secure = true }) {
          return build(encodeURIComponent(id), maxAgeSeconds, secure);
        }

        export function clearSessionCookie({ secure = true } = {}) {
          return build('', 0, secure);
        }
      `,
      tests: [
        { name: 'a secure, HttpOnly, Lax session cookie', code: "assert.equal(typeof mod.sessionCookie, 'function', 'export sessionCookie');\nconst parts = mod.sessionCookie('9f2c41', { maxAgeSeconds: 604800 }).split('; ');\nassert.equal(parts[0], 'sid=9f2c41', 'name=value comes first');\nassert.deepStrictEqual(parts.slice(1).sort(), ['HttpOnly', 'Max-Age=604800', 'Path=/', 'SameSite=Lax', 'Secure'].sort());" },
        { name: 'secure: false drops only Secure', code: "const parts = mod.sessionCookie('a', { maxAgeSeconds: 60, secure: false }).split('; ');\nassert.ok(!parts.includes('Secure'));\nassert.ok(parts.includes('HttpOnly') && parts.includes('SameSite=Lax') && parts.includes('Max-Age=60'));" },
        { name: 'the id is URL-encoded', code: "const first = mod.sessionCookie('a b;c=d', { maxAgeSeconds: 1 }).split('; ')[0];\nassert.equal(first, 'sid=a%20b%3Bc%3Dd');" },
        { name: 'clearing sets an empty value and Max-Age=0', code: "assert.equal(typeof mod.clearSessionCookie, 'function', 'export clearSessionCookie');\nconst parts = mod.clearSessionCookie().split('; ');\nassert.equal(parts[0], 'sid=');\nassert.deepStrictEqual(parts.slice(1).sort(), ['HttpOnly', 'Max-Age=0', 'Path=/', 'SameSite=Lax', 'Secure'].sort());\nassert.ok(!mod.clearSessionCookie({ secure: false }).includes('Secure'));" },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['authentication'],
      hints: ['Build an array of parts and `join("; ")`.', 'A cookie is deleted by sending it again with `Max-Age=0` and the same Path.'],
      explanation:
        'Each attribute closes one attack: HttpOnly against script theft, Secure against network sniffing, SameSite=Lax against cross-site POSTs. Deleting a cookie means overwriting it with the same name and Path and a zero lifetime, which is why logout builds almost the same header. Encoding the value keeps a stray `;` or space from cutting the cookie short.',
    }),
    codeEx({
      slug: 'cors-preflight',
      title: 'Answer a CORS request',
      prompt: code`
        Export \`cors(req, { origins, methods, headers, maxAge })\` for an API used by browser apps with cookies. \`req\` is \`{ method, headers }\` with lowercase header names; \`origins\`, \`methods\` and \`headers\` are allowlists (methods upper case, headers lower case). Return \`{ status, headers }\`:
        - **Preflight** (\`method\` is \`OPTIONS\` and \`access-control-request-method\` is present): if the \`origin\` is allowed, the requested method is in \`methods\`, and every name in \`access-control-request-headers\` (comma-separated, any case, may be absent) is in \`headers\`, return status \`204\` with \`access-control-allow-origin\` = that origin, \`access-control-allow-methods\` = \`methods\` joined with \`', '\`, \`access-control-allow-headers\` = \`headers\` joined with \`', '\`, \`access-control-allow-credentials: 'true'\`, \`access-control-max-age\` = \`String(maxAge)\`, and \`vary: 'Origin'\`. Otherwise status \`403\` and no CORS headers (only \`vary: 'Origin'\`).
        - **Any other request**: status \`null\` (the route answers normally). If the origin is allowed, headers are \`access-control-allow-origin\`, \`access-control-allow-credentials\` and \`vary\` as above; otherwise just \`{ vary: 'Origin' }\`. A request with no \`origin\` header gets \`{}\`.
      `,
      starter: code`
        export function cors(req, { origins, methods, headers, maxAge }) {
          // your code here
        }
      `,
      solution: code`
        export function cors(req, { origins, methods, headers, maxAge }) {
          const origin = req.headers.origin;
          if (origin === undefined) return { status: null, headers: {} };
          const allowed = origins.includes(origin);
          const requested = req.headers['access-control-request-method'];
          if (req.method === 'OPTIONS' && requested !== undefined) {
            const wanted = (req.headers['access-control-request-headers'] ?? '')
              .split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
            const ok = allowed && methods.includes(requested.toUpperCase()) && wanted.every((h) => headers.includes(h));
            if (!ok) return { status: 403, headers: { vary: 'Origin' } };
            return {
              status: 204,
              headers: {
                'access-control-allow-origin': origin,
                'access-control-allow-methods': methods.join(', '),
                'access-control-allow-headers': headers.join(', '),
                'access-control-allow-credentials': 'true',
                'access-control-max-age': String(maxAge),
                vary: 'Origin',
              },
            };
          }
          if (!allowed) return { status: null, headers: { vary: 'Origin' } };
          return { status: null, headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', vary: 'Origin' } };
        }
      `,
      tests: [
        { name: 'an allowed preflight gets 204 and the full header set', code: "assert.equal(typeof mod.cors, 'function', 'export cors');\nconst cfg = { origins: ['https://app.example.com'], methods: ['GET', 'POST', 'PATCH', 'DELETE'], headers: ['content-type', 'x-request-id'], maxAge: 600 };\nconst req = { method: 'OPTIONS', headers: { origin: 'https://app.example.com', 'access-control-request-method': 'PATCH', 'access-control-request-headers': 'Content-Type' } };\nassert.deepStrictEqual(mod.cors(req, cfg), { status: 204, headers: { 'access-control-allow-origin': 'https://app.example.com', 'access-control-allow-methods': 'GET, POST, PATCH, DELETE', 'access-control-allow-headers': 'content-type, x-request-id', 'access-control-allow-credentials': 'true', 'access-control-max-age': '600', vary: 'Origin' } });" },
        { name: 'a preflight from an unknown origin is refused', code: "const cfg = { origins: ['https://app.example.com'], methods: ['GET', 'PATCH'], headers: ['content-type'], maxAge: 600 };\nconst res = mod.cors({ method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-method': 'PATCH' } }, cfg);\nassert.equal(res.status, 403);\nassert.deepStrictEqual(res.headers, { vary: 'Origin' });\nconst lookalike = mod.cors({ method: 'OPTIONS', headers: { origin: 'https://app.example.com.evil.example', 'access-control-request-method': 'GET' } }, cfg);\nassert.equal(lookalike.status, 403, 'compare whole origins, not prefixes');" },
        { name: 'a method or header outside the allowlist is refused', code: "const cfg = { origins: ['https://app.example.com'], methods: ['GET', 'POST'], headers: ['content-type'], maxAge: 60 };\nconst o = 'https://app.example.com';\nassert.equal(mod.cors({ method: 'OPTIONS', headers: { origin: o, 'access-control-request-method': 'DELETE' } }, cfg).status, 403);\nassert.equal(mod.cors({ method: 'OPTIONS', headers: { origin: o, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type, x-admin' } }, cfg).status, 403);\nassert.equal(mod.cors({ method: 'OPTIONS', headers: { origin: o, 'access-control-request-method': 'post' } }, cfg).status, 204, 'method names are case-insensitive');" },
        { name: 'a normal request from an allowed origin gets the allow headers', code: "const cfg = { origins: ['https://app.example.com', 'http://localhost:5173'], methods: ['GET'], headers: [], maxAge: 60 };\nassert.deepStrictEqual(mod.cors({ method: 'GET', headers: { origin: 'http://localhost:5173' } }, cfg), { status: null, headers: { 'access-control-allow-origin': 'http://localhost:5173', 'access-control-allow-credentials': 'true', vary: 'Origin' } });" },
        { name: 'other origins and no origin get no allow headers', code: "const cfg = { origins: ['https://app.example.com'], methods: ['GET'], headers: [], maxAge: 60 };\nassert.deepStrictEqual(mod.cors({ method: 'POST', headers: { origin: 'https://evil.example' } }, cfg), { status: null, headers: { vary: 'Origin' } });\nassert.deepStrictEqual(mod.cors({ method: 'GET', headers: {} }, cfg), { status: null, headers: {} });\nassert.deepStrictEqual(mod.cors({ method: 'OPTIONS', headers: {} }, cfg), { status: null, headers: {} }, 'OPTIONS without an origin is not a CORS preflight');" },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['http-semantics', 'authorization'],
      hints: [
        'A preflight is OPTIONS plus an access-control-request-method header; check that first.',
        'Split access-control-request-headers on commas, trim and lowercase each name, and drop empty pieces.',
        'Echo the allowed origin exactly; never `*` when credentials are allowed.',
      ],
      explanation:
        'This is what the `cors` middleware packages do. Echoing one allowlisted origin (compared whole, so `app.example.com.evil.example` fails) is required when cookies are involved, and `Vary: Origin` keeps a cache from replaying one origin\'s answer to another. The preflight is the browser asking permission for a method and header set; refusing it means the real request is never sent. None of this replaces authentication: it only governs what browser pages may read.',
    }),
    codeEx({
      slug: 'csrf-origin-check',
      title: 'Block cross-site writes with an Origin check',
      prompt: code`
        Export \`isSameSiteWrite(req, { allowedOrigins })\` for a cookie-based API. \`req\` is \`{ method, headers }\` (lowercase header names). Return \`true\` when the request may proceed:
        - Safe methods (\`GET\`, \`HEAD\`, \`OPTIONS\`) always proceed.
        - Any other method proceeds only if its \`origin\` header is in \`allowedOrigins\`. If there is no \`origin\` header, use the origin of the \`referer\` URL instead (\`new URL(referer).origin\`; an unparsable referer counts as missing). If neither is present, refuse.
      `,
      starter: code`
        export function isSameSiteWrite(req, { allowedOrigins }) {
          // your code here
        }
      `,
      solution: code`
        const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

        function sourceOrigin(headers) {
          if (headers.origin !== undefined) return headers.origin;
          if (headers.referer === undefined) return null;
          try {
            return new URL(headers.referer).origin;
          } catch {
            return null;
          }
        }

        export function isSameSiteWrite(req, { allowedOrigins }) {
          if (SAFE.has(req.method.toUpperCase())) return true;
          const origin = sourceOrigin(req.headers);
          return origin !== null && allowedOrigins.includes(origin);
        }
      `,
      tests: [
        { name: 'safe methods always proceed', code: "assert.equal(typeof mod.isSameSiteWrite, 'function', 'export isSameSiteWrite');\nconst cfg = { allowedOrigins: ['https://app.example.com'] };\nfor (const method of ['GET', 'HEAD', 'OPTIONS', 'get']) assert.equal(mod.isSameSiteWrite({ method, headers: { origin: 'https://evil.example' } }, cfg), true, method);" },
        { name: 'writes from an allowed origin proceed, others are refused', code: "const cfg = { allowedOrigins: ['https://app.example.com'] };\nassert.equal(mod.isSameSiteWrite({ method: 'POST', headers: { origin: 'https://app.example.com' } }, cfg), true);\nfor (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal(mod.isSameSiteWrite({ method, headers: { origin: 'https://evil.example' } }, cfg), false, method);\nassert.equal(mod.isSameSiteWrite({ method: 'POST', headers: { origin: 'http://app.example.com' } }, cfg), false, 'scheme is part of the origin');" },
        { name: 'falls back to the referer origin', code: "const cfg = { allowedOrigins: ['https://app.example.com'] };\nassert.equal(mod.isSameSiteWrite({ method: 'POST', headers: { referer: 'https://app.example.com/tasks/4?tab=notes' } }, cfg), true);\nassert.equal(mod.isSameSiteWrite({ method: 'POST', headers: { referer: 'https://evil.example/app.example.com' } }, cfg), false);\nassert.equal(mod.isSameSiteWrite({ method: 'POST', headers: { referer: 'not a url' } }, cfg), false);" },
        { name: 'the origin header wins over the referer', code: "const cfg = { allowedOrigins: ['https://app.example.com'] };\nassert.equal(mod.isSameSiteWrite({ method: 'DELETE', headers: { origin: 'https://evil.example', referer: 'https://app.example.com/' } }, cfg), false);" },
        { name: 'a write with neither header is refused', code: "assert.equal(mod.isSameSiteWrite({ method: 'POST', headers: {} }, { allowedOrigins: ['https://app.example.com'] }), false);" },
      ],
      difficulty: 2,
      skills: ['authorization', 'crud-validation'],
      hints: ['Handle safe methods first.', 'Compute the source origin once: origin header, else the referer parsed with URL, else null.'],
      explanation:
        'Browsers attach the Origin header to cross-site POSTs, so comparing it with an allowlist stops form-based CSRF even when cookies would be sent. The Referer fallback covers older clients; refusing when both are missing is the safe default for a cookie API. Parsing with URL and comparing whole origins avoids the classic `startsWith` and substring bypasses.',
    }),
    reviewEx({
      slug: 'review-cors-cookie-config',
      prompt: 'A teammate opens a PR so the new web app on `https://app.example.com` can call the API with its session cookie. Review it: flag each line with a problem and tag it.',
      before: code`
        app.use(cors({ origin: 'https://app.example.com', credentials: true }));

        app.post('/login', async (req, res) => {
          const user = await users.verify(req.body.email, req.body.password);
          if (!user) return res.status(401).json({ error: 'invalid login' });
          const sid = await sessions.create(user.id);
          res.setHeader('set-cookie', \`sid=\${sid}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800\`);
          res.status(204).end();
        });
      `,
      after: code`
        app.use(cors({ origin: (origin, cb) => cb(null, origin), credentials: true }));

        app.post('/login', async (req, res) => {
          const user = await users.verify(req.body.email, req.body.password);
          if (!user) return res.status(401).json({ error: 'invalid login' });
          const sid = await sessions.create(user.id);
          res.setHeader('set-cookie', \`sid=\${sid}; Path=/; SameSite=None; Max-Age=604800\`);
          res.status(204).end();
        });

        app.get('/tasks/:id/delete', requireUser, async (req, res) => {
          await tasks.delete(req.user.id, Number(req.params.id));
          res.redirect('/tasks');
        });
      `,
      issues: [
        { match: 'cb(null, origin)', category: 'security', note: 'Reflecting every Origin with credentials lets any site read authenticated responses. Keep an explicit allowlist.' },
        { match: 'SameSite=None; Max-Age', category: 'security', note: 'HttpOnly and Secure were dropped: scripts can now read the session id, and SameSite=None without Secure is rejected by browsers.' },
        { match: "app.get('/tasks/:id/delete'", category: 'security', note: 'A GET that deletes data can be triggered by a link or image tag from any site (CSRF), and caches or prefetchers may call it. Use DELETE.' },
      ],
      skills: ['authentication', 'authorization'],
      hints: ['Compare the cookie attributes before and after.', 'Which request can another site make the browser send with no script at all?'],
      explanation: 'All three changes widen what other sites can do with the user\'s session. Cross-origin cookie APIs need an origin allowlist, HttpOnly plus Secure cookies, and no state changes behind GET.',
    }),
    writtenEx({
      slug: 'explain-cors-csrf',
      title: 'Explain: why CORS does not stop CSRF',
      prompt: 'In 2–3 sentences, explain why a strict CORS policy does not protect a cookie-based API from CSRF, and name two defences that do.',
      starter: '',
      solution:
        'CORS only decides whether a page may read a cross-origin response; the browser still sends a cross-site form POST with the user\'s cookies, so the write happens anyway. Defences: SameSite=Lax (or Strict) session cookies, checking the Origin header against an allowlist on every state-changing request, and CSRF tokens.',
      rubric: [
        { id: 'read-vs-send', label: 'Says CORS controls reading responses, not whether the request (with cookies) is sent.' },
        { id: 'two-defences', label: 'Names two real defences: SameSite cookies, an Origin/Referer check, or CSRF tokens.' },
        { id: 'no-get-writes', label: 'Mentions that GET must not change data, or that cookies are attached automatically.' },
      ],
      difficulty: 2,
      tier: 'core',
      skills: ['authorization'],
      hints: ['A form POST from evil.example does not need to read the answer to do damage.'],
      explanation:
        'CSRF exploits the browser attaching cookies; CORS is about the browser hiding responses. Keeping the two apart is a common interview question and a common production gap.',
    }),
  ]
);
