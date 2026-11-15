import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, FAKE, CLOCK, TIMERS } from './_api.mjs';

const M = 'errors-retries';

// ---------- Lesson 3: classifying provider failures ----------

const errorMapping = lesson('error-mapping', 'Classifying provider failures', `
## Not all failures are equal

When a call to a provider fails, your code must answer one question fast: **should I try again, or give up and report it?** The answer depends on *what* failed.

| outcome | meaning | what to do |
|---|---|---|
| 400, 422 | your request is invalid | do not retry; fix the input or report it |
| 401, 403 | your credentials are wrong or lack scope | do not retry; this is *your* configuration bug |
| 404 | the resource does not exist | do not retry |
| 409 | conflict with current state | usually do not retry blindly |
| 429 | too many requests | retry later, after the time the provider asks for |
| 408, 500, 502, 503, 504 | timeout or provider trouble | retry with backoff |
| connection refused | the request never left | safe to retry |
| connection reset, timeout | **unknown**: the provider may have done it | retry only if the request is safe to repeat |

That last row is the subtle one. If a \`POST /charges\` times out, the charge may or may not exist. Retrying a non-idempotent request can charge a customer twice. Only \`GET\`, \`PUT\`, \`DELETE\` (idempotent by definition) or a \`POST\` carrying an **idempotency key** are safe to repeat after an ambiguous failure.

## Read the error body

Providers put useful details in error bodies, but every provider uses a different shape: \`{ error: { code, message } }\`, \`{ errors: [{ detail }] }\`, \`{ error: "invalid_grant", error_description }\`, or plain text from a gateway. Normalize them into one shape at the edge so the rest of your code does not care.

### Worked example: from response to decision

\`\`\`js
function decide(res) {
  if (res.status >= 200 && res.status < 300) return 'ok';
  if (res.status === 429 || res.status >= 500 || res.status === 408) return 'retry';
  return 'give-up';
}
decide({ status: 503 });   // 'retry'
decide({ status: 422 });   // 'give-up': sending the same invalid body again cannot help
\`\`\`

The function checks success first, then the short list of transient statuses, and treats everything else as permanent. Defaulting to "give up" is deliberate: retrying a permanent failure wastes your rate limit and hides the real bug.

### Common mistakes

- Retrying every 4xx. A 400 will fail the same way forever.
- Treating 401 as a user error. It means your API key is wrong, so alert on it.
- Showing a provider's raw error message to your customers.
- Assuming a timeout means "nothing happened".
`, [
  quiz({
    slug: 'quiz-retryable-status',
    prompt: 'Which response is worth retrying automatically, after a delay?',
    options: ['503 Service Unavailable', '422 Unprocessable Entity', '401 Unauthorized', '404 Not Found'],
    answer: 0,
    hints: ['Which one describes a temporary problem on the provider side?'],
    explanation: '503 means the provider is temporarily unable to handle the request, so the same request may succeed later. 422, 401, and 404 describe the request itself, so repeating it unchanged gives the same answer.',
  }),
  outputEx({
    slug: 'output-classify',
    title: 'Retry or give up?',
    code: code`
      const decide = (s) => (s >= 200 && s < 300 ? 'ok' : s === 429 || s === 408 || s >= 500 ? 'retry' : 'give-up');
      for (const s of [201, 400, 408, 429, 404, 502]) console.log(s, decide(s));`,
    hints: ['Check each status against the three branches in order.'],
    explanation: '201 is a success. 408 (timeout), 429 (rate limited), and 502 (bad gateway) are transient, so they are retried. 400 and 404 describe the request itself and give up.',
  }),
  flashcard({
    slug: 'card-ambiguous-failure',
    front: 'A `POST /charges` request times out. Why can you not just send it again?',
    back: 'The provider may have created the charge before the response was lost. A plain retry could charge twice. Retry only with the **same idempotency key**, or check whether the charge exists first.',
    explanation: 'A timeout tells you nothing about whether the work happened. Idempotency keys turn this ambiguous case into a safe one.',
  }),
  stepsEx({
    slug: 'worked-error-shapes',
    title: 'Normalizing error bodies',
    prompt: 'You integrate with three providers and want one `{ code, message }` shape for all of their errors. Work through the bodies they send.',
    steps: [
      { text: 'Provider A answers a 402 with `{"error":{"code":"card_declined","message":"Your card was declined."}}`.',
        question: 'What should `code` be?', options: ['`"card_declined"`', '`402`', '`"error"`'], answer: 0 },
      { text: 'A nests the details under `error`, so you read `error.code` and `error.message`. Provider B answers a 422 with `{"errors":[{"detail":"email is invalid"},{"detail":"name is required"}]}`.',
        question: 'What is a sensible `message`?', options: ['`"email is invalid; name is required"`', '`"email is invalid"` only, with no code or status', '`"HTTP 422"`'], answer: 0 },
      { text: 'Joining every `detail` keeps all the problems visible. Provider C sits behind a gateway that sometimes returns a 502 with the body `<html>Bad Gateway</html>`.',
        question: 'What happens if you call `JSON.parse` on it without a try/catch?', options: ['It throws a SyntaxError and hides the real 502', 'It returns `null`', 'It returns the raw response string to the caller'], answer: 0 },
      { text: 'Parse inside try/catch. When the body is not JSON, use a trimmed slice of the text as the message, and fall back to `"HTTP 502"` when there is no body at all. Every caller now sees the same shape, whichever provider and whatever failure.' },
    ],
    hints: ['The goal is one shape, whatever the provider sends.'],
    explanation: 'Normalizing at the edge is an anti-corruption layer for errors. Each provider quirk is handled once, inside the client, instead of in every place that catches an error.',
  }),
  fnEx({
    slug: 'classify-status',
    title: 'Classify a status code',
    prompt: "Export `classifyStatus(status)` returning: `'ok'` for 200–299; `'auth'` for 401 and 403; `'not-found'` for 404; `'conflict'` for 409; `'rate-limited'` for 429; `'retry'` for 408, 500, 502, 503, and 504; `'client'` for any other 400–499; `'server'` for any other 500 and above; `'unexpected'` for anything else (such as a 302).",
    fn: 'classifyStatus',
    cases: [
      [200, 'ok'], [204, 'ok'], [401, 'auth'], [403, 'auth'], [404, 'not-found'], [409, 'conflict'], [422, 'client'],
      [429, 'rate-limited'], [408, 'retry'], [503, 'retry'], [501, 'server'], [302, 'unexpected'],
    ].map(([s, e]) => ({ args: [s], expect: e })),
    starter: S('classifyStatus(status)'),
    solution: code`
      export function classifyStatus(status) {
        if (status >= 200 && status <= 299) return 'ok';
        if (status === 401 || status === 403) return 'auth';
        if (status === 404) return 'not-found';
        if (status === 409) return 'conflict';
        if (status === 429) return 'rate-limited';
        if ([408, 500, 502, 503, 504].includes(status)) return 'retry';
        if (status >= 400 && status <= 499) return 'client';
        if (status >= 500) return 'server';
        return 'unexpected';
      }
    `,
    hints: ['Check the specific codes before the broad ranges.', '408 is a 4xx, so it must be handled before the `client` range check.'],
    explanation: 'Order matters because 408 and 429 sit inside the 4xx range but mean "try later". 501 Not Implemented is a server status that will never succeed on retry, which is why it falls into the generic `server` bucket rather than `retry`.',
    skills: ['http-semantics', 'error-contracts'],
  }),
  fnEx({
    slug: 'extract-error',
    title: 'Extract a provider error',
    prompt:
      "Export `extractError(text, status)` returning `{ code, message }`. Try `JSON.parse(text)`:\n\n" +
      "- `error` is an object: `code` is `error.code ?? error.type ?? null`, `message` is `error.message ?? 'HTTP ' + status`.\n" +
      "- `error` is a string (OAuth style): `code` is that string, `message` is `error_description ?? error`.\n" +
      "- `errors` is a non-empty array: `code` is `errors[0].code ?? null`, `message` joins each item's `detail ?? message` with `'; '`.\n" +
      "- `message` is a string: `code` is `body.code ?? null`, `message` is that string.\n\n" +
      "If the text is not JSON (or matches none of these), use `{ code: null, message: text.trim().slice(0, 100) }`, or `'HTTP ' + status` when the trimmed text is empty.",
    fn: 'extractError',
    cases: [
      { args: ['{"error":{"code":"card_declined","message":"Your card was declined."}}', 402], expect: { code: 'card_declined', message: 'Your card was declined.' } },
      { args: ['{"error":{"type":"invalid_request_error"}}', 400], expect: { code: 'invalid_request_error', message: 'HTTP 400' } },
      { args: ['{"error":"invalid_grant","error_description":"Code expired"}', 400], expect: { code: 'invalid_grant', message: 'Code expired' } },
      { args: ['{"errors":[{"code":"invalid","detail":"email is invalid"},{"message":"name is required"}]}', 422], expect: { code: 'invalid', message: 'email is invalid; name is required' } },
      { args: ['{"message":"Not Found","code":"E404"}', 404], expect: { code: 'E404', message: 'Not Found' } },
      { args: ['  <html>Bad Gateway</html>\n', 502], expect: { code: null, message: '<html>Bad Gateway</html>' } },
      { args: ['', 503], expect: { code: null, message: 'HTTP 503' } },
    ],
    starter: S('extractError(text, status)'),
    solution: code`
      export function extractError(text, status) {
        let body = null;
        try { body = JSON.parse(text); } catch { body = null; }
        if (body && typeof body === 'object') {
          const e = body.error;
          if (e && typeof e === 'object') return { code: e.code ?? e.type ?? null, message: e.message ?? 'HTTP ' + status };
          if (typeof e === 'string') return { code: e, message: body.error_description ?? e };
          if (Array.isArray(body.errors) && body.errors.length) {
            return { code: body.errors[0].code ?? null, message: body.errors.map((x) => x.detail ?? x.message).join('; ') };
          }
          if (typeof body.message === 'string') return { code: body.code ?? null, message: body.message };
        }
        const trimmed = text.trim();
        return { code: null, message: trimmed ? trimmed.slice(0, 100) : 'HTTP ' + status };
      }
    `,
    hints: ['Parse once in a try/catch, then test the shapes in the listed order.', 'Fall through to the text fallback when nothing matches.'],
    explanation: 'Each branch handles one real-world error convention. The text fallback keeps gateway pages readable but bounded, so a 50 KB HTML page cannot flood your logs.',
    skills: ['error-contracts', 'error-handling'],
  }),
  matchEx({
    slug: 'match-status-actions',
    title: 'Status to action',
    prompt: 'Match each provider response with the right reaction.',
    pairs: [
      ['422 Unprocessable Entity', 'Fix the input; never retry unchanged'],
      ['401 Unauthorized', 'Alert: our credentials are wrong'],
      ['429 Too Many Requests', 'Wait for Retry-After, then retry'],
      ['503 Service Unavailable', 'Retry with exponential backoff'],
      ['Connection reset on a POST', 'Retry only with the same idempotency key'],
    ],
    hints: ['Who is at fault in each case: the input, your config, or the provider?'],
    explanation: 'Input errors need a code or data fix, auth errors need an operator, rate limits need patience, provider outages need backoff, and ambiguous failures need idempotency before any retry.',
  }),
  codeEx({
    slug: 'provider-error-class',
    title: 'A ProviderError class',
    prompt:
      "Export `class ProviderError extends Error` with `constructor(status, code, message)` that sets `name = 'ProviderError'`, `status`, `code`, and the message. Add a getter `retryable` that is `true` for 408, 429, and every status of 500 or more. Add `static fromResponse(res)`: parse `res.body` as JSON if possible; if it has `error.code`/`error.message`, use them, otherwise `code` is `null` and the message is `'HTTP ' + res.status`.",
    starter: 'export class ProviderError extends Error {\n  // your code here\n}\n',
    solution: code`
      export class ProviderError extends Error {
        constructor(status, code, message) {
          super(message);
          this.name = 'ProviderError';
          this.status = status;
          this.code = code;
        }
        get retryable() {
          return this.status === 408 || this.status === 429 || this.status >= 500;
        }
        static fromResponse(res) {
          let body = null;
          try { body = JSON.parse(res.body); } catch { body = null; }
          const e = body && typeof body.error === 'object' && body.error !== null ? body.error : {};
          return new ProviderError(res.status, e.code ?? null, e.message ?? 'HTTP ' + res.status);
        }
      }
    `,
    tests: [
      t('constructor and retryable', `${has('ProviderError')}
        const e = new mod.ProviderError(503, 'unavailable', 'try later');
        assert.ok(e instanceof Error);
        assert.equal(e.name, 'ProviderError');
        assert.equal(e.message, 'try later');
        assert.equal(e.status, 503);
        assert.equal(e.code, 'unavailable');
        assert.equal(e.retryable, true);
        assert.equal(new mod.ProviderError(429, null, 'x').retryable, true);
        assert.equal(new mod.ProviderError(408, null, 'x').retryable, true);
        assert.equal(new mod.ProviderError(422, null, 'x').retryable, false);
        assert.equal(new mod.ProviderError(401, null, 'x').retryable, false);`),
      t('fromResponse', `${has('ProviderError')}
        const a = mod.ProviderError.fromResponse({ status: 402, headers: {}, body: '{"error":{"code":"card_declined","message":"Declined"}}' });
        assert.ok(a instanceof mod.ProviderError);
        assert.deepStrictEqual([a.status, a.code, a.message, a.retryable], [402, 'card_declined', 'Declined', false]);
        const b = mod.ProviderError.fromResponse({ status: 502, headers: {}, body: '<html>' });
        assert.deepStrictEqual([b.status, b.code, b.message, b.retryable], [502, null, 'HTTP 502', true]);`),
      { name: "retryable boundaries and bodies without an error object", code: "assert.equal(typeof mod.ProviderError, 'function', 'export a class named ProviderError');\nconst E = mod.ProviderError;\nassert.equal(new E(429, 'rate', 'm').retryable, true);\nassert.equal(new E(499, null, 'm').retryable, false);\nassert.equal(new E(500, null, 'm').retryable, true);\nassert.equal(new E(404, null, 'm').retryable, false);\nconst e1 = E.fromResponse({ status: 502, headers: {}, body: '<html>bad gateway</html>' });\nassert.ok(e1 instanceof E && e1 instanceof Error);\nassert.equal(e1.code, null);\nassert.equal(e1.message, 'HTTP 502');\nassert.equal(e1.status, 502);\nassert.equal(e1.name, 'ProviderError');\nconst e2 = E.fromResponse({ status: 400, headers: {}, body: JSON.stringify({ message: 'top-level only' }) });\nassert.equal(e2.code, null);\nassert.equal(e2.message, 'HTTP 400');" },
    ],
    hints: ['A getter is declared with `get retryable() { ... }` and read without parentheses.', '`static` methods are called on the class: `ProviderError.fromResponse(res)`.'],
    explanation: 'A dedicated error class lets callers write `if (err.retryable)` instead of repeating status lists everywhere. The static factory keeps body parsing in one place, and a getter keeps `retryable` consistent with `status`.',
    skills: ['error-handling'],
  }),
  fillEx({
    slug: 'fill-retryable',
    title: 'Which statuses are transient?',
    prompt: 'Complete `isRetryable(status)` so it returns true for a request timeout, for rate limiting, and for any server error.',
    template: 'function isRetryable(status) {\n  return status === ___ || status === 429 || status ___ 500;\n}',
    blanks: [['408'], ['>=']],
    hints: ['Which 4xx status means "the request timed out"?'],
    explanation: '408 Request Timeout and 429 Too Many Requests are the two 4xx statuses that describe a temporary condition. `>= 500` covers every server-side failure.',
  }),
  spotEx({
    slug: 'spot-retry-4xx',
    title: 'Retrying validation errors',
    prompt: 'A request with an invalid email gets a 422. Logs show it was sent 5 times before failing, burning rate limit. Click the buggy line.',
    code: code`
      function shouldRetry(status, attempt, maxAttempts) {
        if (attempt >= maxAttempts) return false;
        if (status === 429) return true;
        return status >= 400;
      }`,
    bugLines: [4],
    hints: ['Which statuses does `>= 400` include?'],
    explanation: 'Line 4 treats every 4xx as transient, so a 422 is retried until attempts run out. It should be `status === 408 || status >= 500`, leaving permanent client errors to fail immediately.',
    skills: ['debugging', 'reliability'],
  }),
  fnEx({
    slug: 'map-provider-error',
    title: 'Map provider errors to domain errors',
    prompt:
      "Your checkout must not show provider jargon. Export `mapProviderError({ status, code })` returning `{ type, userMessage }`:\n\n" +
      "- code `card_declined` → `payment-declined`, `'Your card was declined.'`\n" +
      "- code `insufficient_funds` → `payment-declined`, `'Your card has insufficient funds.'`\n" +
      "- code `expired_card` → `payment-declined`, `'Your card has expired.'`\n" +
      "- otherwise status 401 or 403 → `integration-misconfigured`, `'Payments are temporarily unavailable.'`\n" +
      "- otherwise status 429 or 500 and above → `provider-unavailable`, `'Payments are temporarily unavailable.'`\n" +
      "- anything else → `unknown`, `'Something went wrong. Please try again.'`",
    fn: 'mapProviderError',
    cases: [
      { args: [{ status: 402, code: 'card_declined' }], expect: { type: 'payment-declined', userMessage: 'Your card was declined.' } },
      { args: [{ status: 402, code: 'insufficient_funds' }], expect: { type: 'payment-declined', userMessage: 'Your card has insufficient funds.' } },
      { args: [{ status: 402, code: 'expired_card' }], expect: { type: 'payment-declined', userMessage: 'Your card has expired.' } },
      { args: [{ status: 401, code: 'invalid_api_key' }], expect: { type: 'integration-misconfigured', userMessage: 'Payments are temporarily unavailable.' } },
      { args: [{ status: 503, code: null }], expect: { type: 'provider-unavailable', userMessage: 'Payments are temporarily unavailable.' } },
      { args: [{ status: 429, code: 'rate_limited' }], expect: { type: 'provider-unavailable', userMessage: 'Payments are temporarily unavailable.' } },
      { args: [{ status: 400, code: 'parameter_missing' }], expect: { type: 'unknown', userMessage: 'Something went wrong. Please try again.' } },
    ],
    starter: S('mapProviderError({ status, code })'),
    solution: code`
      const DECLINES = {
        card_declined: 'Your card was declined.',
        insufficient_funds: 'Your card has insufficient funds.',
        expired_card: 'Your card has expired.',
      };
      const DOWN = 'Payments are temporarily unavailable.';

      export function mapProviderError({ status, code }) {
        if (code && Object.hasOwn(DECLINES, code)) return { type: 'payment-declined', userMessage: DECLINES[code] };
        if (status === 401 || status === 403) return { type: 'integration-misconfigured', userMessage: DOWN };
        if (status === 429 || status >= 500) return { type: 'provider-unavailable', userMessage: DOWN };
        return { type: 'unknown', userMessage: 'Something went wrong. Please try again.' };
      }
    `,
    hints: ['A lookup table keeps the decline messages tidy.', 'Check provider codes first, then fall back to status ranges.'],
    explanation: 'Your customers see stable, friendly messages, and your code branches on your own `type` values instead of a provider\'s codes. Note that an auth failure tells the customer only "unavailable": the real problem is your configuration, which is for your alerts, not their screen.',
    skills: ['error-contracts'],
  }),
  fnEx({
    slug: 'envelope-result',
    title: 'Errors hidden inside a 200',
    prompt:
      "Some APIs (Slack is the famous one) answer **200** with `{ ok: false, error: 'ratelimited' }`. Export `envelopeResult(res)`:\n\n" +
      "- non-2xx status: `{ ok: false, error: 'http_' + status, retry: status === 429 || status >= 500 }`\n" +
      "- body `ok` is `true`: `{ ok: true, data }` where `data` is the body without the `ok` field\n" +
      "- otherwise: `{ ok: false, error: body.error, retry }`, where `retry` is true for `ratelimited`, `service_unavailable`, and `internal_error`.",
    fn: 'envelopeResult',
    cases: [
      { args: [{ status: 200, headers: {}, body: '{"ok":true,"channel":"C1","ts":"1.2"}' }], expect: { ok: true, data: { channel: 'C1', ts: '1.2' } } },
      { args: [{ status: 200, headers: {}, body: '{"ok":false,"error":"channel_not_found"}' }], expect: { ok: false, error: 'channel_not_found', retry: false } },
      { args: [{ status: 200, headers: {}, body: '{"ok":false,"error":"ratelimited"}' }], expect: { ok: false, error: 'ratelimited', retry: true } },
      { args: [{ status: 503, headers: {}, body: '' }], expect: { ok: false, error: 'http_503', retry: true } },
      { args: [{ status: 404, headers: {}, body: '' }], expect: { ok: false, error: 'http_404', retry: false } },
    ],
    starter: S('envelopeResult(res)'),
    solution: code`
      const TRANSIENT = ['ratelimited', 'service_unavailable', 'internal_error'];

      export function envelopeResult(res) {
        if (res.status < 200 || res.status > 299) {
          return { ok: false, error: 'http_' + res.status, retry: res.status === 429 || res.status >= 500 };
        }
        const { ok, ...data } = JSON.parse(res.body);
        if (ok === true) return { ok: true, data };
        return { ok: false, error: data.error, retry: TRANSIENT.includes(data.error) };
      }
    `,
    hints: ['Check the HTTP status first; only then read the envelope.', 'Rest destructuring `const { ok, ...data } = body` removes one field.'],
    explanation: 'An API that reports errors inside a 200 defeats status-based retry logic, so your client must look inside the envelope too. Normalizing both layers into one result keeps the rest of your retry code unchanged.',
    skills: ['error-contracts', 'http-semantics'],
  }),
  fnEx({
    slug: 'classify-failure',
    title: 'Challenge: retry decisions for ambiguous failures',
    difficulty: 3,
    prompt:
      'Export `classifyFailure({ method, headers, error, status })` returning `{ retry, reason }`. Exactly one of `error` (an object with a `code`) or `status` is present. A request is **safe to repeat** if its method is GET, HEAD, PUT, DELETE, or OPTIONS, or if it has a non-empty `idempotency-key` header (any letter case).\n\n' +
      "- `status` 200–299: `{ retry: false, reason: 'ok' }`.\n" +
      "- `error.code` is `ECONNREFUSED` or `ENOTFOUND` (the request never left): `{ retry: true, reason: 'not-sent' }`.\n" +
      "- any other error (reset, timeout): ambiguous. `{ retry: safe, reason: safe ? 'ambiguous-safe' : 'ambiguous-unsafe' }`.\n" +
      "- `status` 429: `{ retry: true, reason: 'rate-limited' }` (the provider did not process it).\n" +
      "- `status` 503: `{ retry: true, reason: 'unavailable' }`.\n" +
      '- `status` 408, 500, 502, 504: ambiguous, same rule as other errors.\n' +
      "- anything else: `{ retry: false, reason: 'permanent' }`.",
    fn: 'classifyFailure',
    cases: [
      { args: [{ method: 'POST', headers: {}, status: 201 }], expect: { retry: false, reason: 'ok' } },
      { args: [{ method: 'POST', headers: {}, error: { code: 'ECONNREFUSED' } }], expect: { retry: true, reason: 'not-sent' } },
      { args: [{ method: 'POST', headers: {}, error: { code: 'ENOTFOUND' } }], expect: { retry: true, reason: 'not-sent' } },
      { args: [{ method: 'POST', headers: {}, error: { code: 'ECONNRESET' } }], expect: { retry: false, reason: 'ambiguous-unsafe' } },
      { args: [{ method: 'POST', headers: { 'Idempotency-Key': 'k1' }, error: { code: 'ETIMEDOUT' } }], expect: { retry: true, reason: 'ambiguous-safe' } },
      { args: [{ method: 'POST', headers: { 'idempotency-key': '' }, status: 502 }], expect: { retry: false, reason: 'ambiguous-unsafe' } },
      { args: [{ method: 'PUT', headers: {}, status: 500 }], expect: { retry: true, reason: 'ambiguous-safe' } },
      { args: [{ method: 'PATCH', headers: {}, status: 429 }], expect: { retry: true, reason: 'rate-limited' } },
      { args: [{ method: 'POST', headers: {}, status: 503 }], expect: { retry: true, reason: 'unavailable' } },
      { args: [{ method: 'GET', headers: {}, status: 404 }], expect: { retry: false, reason: 'permanent' } },
      { args: [{ method: 'DELETE', headers: {}, error: { code: 'ECONNRESET' } }], expect: { retry: true, reason: 'ambiguous-safe' } },
    ],
    starter: S('classifyFailure({ method, headers, error, status })'),
    solution: code`
      const IDEMPOTENT = ['GET', 'HEAD', 'PUT', 'DELETE', 'OPTIONS'];

      function isSafe(method, headers) {
        if (IDEMPOTENT.includes(method.toUpperCase())) return true;
        for (const [name, value] of Object.entries(headers)) {
          if (name.toLowerCase() === 'idempotency-key' && value) return true;
        }
        return false;
      }

      export function classifyFailure({ method, headers, error, status }) {
        const safe = isSafe(method, headers);
        const ambiguous = () => ({ retry: safe, reason: safe ? 'ambiguous-safe' : 'ambiguous-unsafe' });
        if (error) {
          if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') return { retry: true, reason: 'not-sent' };
          return ambiguous();
        }
        if (status >= 200 && status <= 299) return { retry: false, reason: 'ok' };
        if (status === 429) return { retry: true, reason: 'rate-limited' };
        if (status === 503) return { retry: true, reason: 'unavailable' };
        if ([408, 500, 502, 504].includes(status)) return ambiguous();
        return { retry: false, reason: 'permanent' };
      }
    `,
    hints: ['Compute "safe to repeat" once, up front.', 'Header names can arrive in any case, and an empty key does not count.', 'Group the outcomes: never sent, definitely not processed, ambiguous, permanent.'],
    explanation: 'The key insight is that "did the provider do it?" has three answers: no (refused connection, 429, 503), unknown (reset, timeout, 500, 502, 504), and yes (any final answer). Only the unknown case depends on whether repeating is safe, which is exactly what idempotency keys buy you.',
    skills: ['reliability', 'idempotency'],
  }),
  fnEx({
    slug: 'safe-to-repeat',
    title: 'Is this request safe to repeat?',
    reviewOf: ref(M, 'error-mapping', 'classify-failure'),
    prompt: 'Export `isSafeToRepeat(request)` for a request `{ method, headers }`. Return `true` when the method (any case) is GET, HEAD, PUT, DELETE, or OPTIONS, or when a header named `idempotency-key` in any letter case has a non-empty value after trimming. Otherwise `false`.',
    fn: 'isSafeToRepeat',
    cases: [
      { args: [{ method: 'get', headers: {} }], expect: true },
      { args: [{ method: 'DELETE', headers: {} }], expect: true },
      { args: [{ method: 'POST', headers: {} }], expect: false },
      { args: [{ method: 'POST', headers: { 'Idempotency-Key': 'order-17' } }], expect: true },
      { args: [{ method: 'PATCH', headers: { 'idempotency-key': '   ' } }], expect: false },
      { args: [{ method: 'PATCH', headers: { 'IDEMPOTENCY-KEY': 'k' } }], expect: true },
    ],
    starter: S('isSafeToRepeat(request)'),
    solution: code`
      const IDEMPOTENT = ['GET', 'HEAD', 'PUT', 'DELETE', 'OPTIONS'];

      export function isSafeToRepeat({ method, headers }) {
        if (IDEMPOTENT.includes(method.toUpperCase())) return true;
        return Object.entries(headers).some(([name, value]) => name.toLowerCase() === 'idempotency-key' && String(value).trim() !== '');
      }
    `,
    hints: ['Normalize the method and each header name before comparing.', "Uppercase the method and check it against the safe list; then look through `Object.entries(headers)` for a name whose lowercase is `idempotency-key` and whose value is non-empty after `trim()`."],
    explanation: 'Idempotent methods are safe by HTTP definition. A POST becomes safe only when the provider can recognize repeats, which is what the idempotency key provides. A blank key is as good as none.',
    skills: ['idempotency', 'http-semantics'],
  }),
]);

// ---------- Lesson 4: timeouts and retry loops ----------

const timeoutsRetries = lesson('timeouts-retries', 'Timeouts, retries and idempotency keys', `
## Every call needs a timeout

\`fetch\` has **no timeout by default**. If a provider accepts the connection and then stalls, your request handler waits forever, holding memory and a connection slot. Under load, one slow provider can take your whole service down. Always bound each attempt:

\`\`\`js
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 5000);
try {
  return await fetch(url, { signal: controller.signal });
} finally {
  clearTimeout(timer);
}
\`\`\`

The \`finally\` matters: without \`clearTimeout\`, every successful call leaves a live timer behind.

## Retry loops

A retry loop needs four decisions: **how many attempts**, **which failures** to retry (previous lesson), **how long to wait** between attempts (exponential backoff with jitter), and **what the overall deadline is**. Three attempts with 5-second timeouts is a 15-second worst case, which may be longer than your own caller will wait.

## Idempotency keys

For non-idempotent calls like "create a charge", send an \`idempotency-key\` header. The provider stores the first result under that key and replays it for repeats. The key must be generated **once per logical operation**, before the first attempt, and reused on every retry. A new key per attempt defeats the whole mechanism.

### Worked example: a retry loop with a fake clock

\`\`\`js
async function retry(fn, { attempts, delays, sleep }) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      if (attempt >= attempts) throw err;
      await sleep(delays[attempt - 1]);
    }
  }
}
\`\`\`

\`sleep\` is injected. In production it wraps \`setTimeout\`. In tests it is a fake that records \`[200, 400]\` and returns immediately, so a test of three attempts runs in microseconds and you can assert the exact wait schedule.

### Common mistakes

- No timeout at all, or a timeout without \`clearTimeout\`.
- Generating the idempotency key inside the retry loop.
- Retrying with no delay, which hammers a provider that is already struggling.
- Unbounded retries, or a retry budget longer than the caller's own deadline.
`, [
  quiz({
    slug: 'quiz-no-timeout',
    prompt: 'A provider accepts connections but stops responding. Your code uses `await fetch(url)` with no options. What happens?',
    options: [
      'The request can hang for a very long time, holding resources, because fetch has no default timeout',
      'fetch rejects after 30 seconds',
      'fetch retries automatically three times and then rejects, so the request can never hang for very long',
      'Node kills the process',
    ],
    answer: 0,
    hints: ['What default does fetch actually have?'],
    explanation: 'Without a signal, fetch waits until the OS or the server gives up, which can take minutes. Every stuck request holds memory and a socket, so you must add a timeout with `AbortController` or `AbortSignal.timeout(ms)`.',
  }),
  flashcard({
    slug: 'card-idempotency-key',
    front: 'When must an idempotency key be generated, and why?',
    back: '**Once per logical operation**, before the first attempt, and reused on every retry. The provider stores the first result under the key and replays it, so repeats cannot create duplicates.',
    explanation: 'A fresh key per attempt looks like a brand-new request to the provider, which is exactly the duplicate you were trying to prevent.',
  }),
  stepsEx({
    slug: 'worked-retry-trace',
    title: 'Tracing a retry loop',
    prompt: 'A call is retried with `attempts: 3` and `delays: [200, 400]`. The fake transport times out, returns 503, then returns 200. Trace it with a fake clock that starts at 0.',
    steps: [
      { text: 'Attempt 1 starts at t = 0 and fails with a timeout. The error is retryable and 1 < 3.',
        question: 'How long does the loop sleep before attempt 2?', options: ['200 ms', '400 ms', '0 ms'], answer: 0 },
      { text: 'It sleeps `delays[0]` = 200 ms, so attempt 2 starts at t = 200 and gets a 503, which is also retryable.',
        question: 'When does attempt 3 start?', options: ['t = 600', 't = 400', 't = 800'], answer: 0 },
      { text: 'It sleeps `delays[1]` = 400 ms, so attempt 3 starts at t = 600 and gets a 200.',
        question: 'What does the fake sleep record?', options: ['`[200, 400]`', '`[200, 400, 800]`', '`[400]`'], answer: 0 },
      { text: 'The loop returns the 200 response, and the fake recorded `[200, 400]`. The test ran instantly but still proved the exact schedule. If attempt 3 had failed too, the loop would rethrow the last error because 3 >= 3.' },
    ],
    hints: ['The delay before attempt n is `delays[n - 2]`.'],
    explanation: 'Injecting `sleep` turns timing behavior into data you can assert. The same trace with real timers would take 600 ms per test run and could flake under load.',
  }),
  fnEx({
    slug: 'jitter-delays',
    title: 'Full-jitter backoff schedule',
    prompt: 'Export `jitterDelays(attempts, baseMs, maxMs, randoms)`. Return an array with one delay per retry (`attempts - 1` entries). The cap for retry `i` (starting at 0) is `Math.min(maxMs, baseMs * 2 ** i)`, and the delay is `Math.floor(randoms[i] * cap)`. `randoms` holds numbers in `[0, 1)` (injected so the result is deterministic).',
    fn: 'jitterDelays',
    cases: [
      { args: [4, 100, 10000, [0.5, 0.5, 0.5]], expect: [50, 100, 200] },
      { args: [5, 500, 2000, [0.99, 0.1, 0.75, 0.5]], expect: [495, 100, 1500, 1000] },
      { args: [1, 100, 1000, []], expect: [] },
    ],
    starter: S('jitterDelays(attempts, baseMs, maxMs, randoms)'),
    solution: code`
      export function jitterDelays(attempts, baseMs, maxMs, randoms) {
        const out = [];
        for (let i = 0; i < attempts - 1; i++) {
          const cap = Math.min(maxMs, baseMs * 2 ** i);
          out.push(Math.floor(randoms[i] * cap));
        }
        return out;
      }
    `,
    hints: ['One attempt means zero retries.', "Loop `i` from 0 to `attempts - 2`: compute `cap = Math.min(maxMs, baseMs * 2 ** i)` and push `Math.floor(randoms[i] * cap)`."],
    explanation: 'Jitter spreads retries out so thousands of clients that failed at the same moment do not all retry at the same moment. Injecting the random numbers keeps the function pure and testable.',
    skills: ['reliability'],
  }),
  codeEx({
    slug: 'with-timeout',
    title: 'A timeout with fake timers',
    prompt:
      "Export `withTimeout(work, ms, timers)`. Create an `AbortController`, call `work(controller.signal)`, and return a Promise that settles with whatever `work` settles with, unless `ms` passes first. On timeout, call `controller.abort()` and reject with an Error whose `name` is `'TimeoutError'` and message is `'timed out after ' + ms + 'ms'`. Use `timers.setTimeout` / `timers.clearTimeout` (injected), and always clear the timer once `work` settles.",
    starter: S('withTimeout(work, ms, timers)'),
    solution: code`
      export function withTimeout(work, ms, timers) {
        const controller = new AbortController();
        return new Promise((resolve, reject) => {
          const timer = timers.setTimeout(() => {
            controller.abort();
            const err = new Error('timed out after ' + ms + 'ms');
            err.name = 'TimeoutError';
            reject(err);
          }, ms);
          Promise.resolve()
            .then(() => work(controller.signal))
            .then(
              (value) => { timers.clearTimeout(timer); resolve(value); },
              (err) => { timers.clearTimeout(timer); reject(err); },
            );
        });
      }
    `,
    tests: [
      t('fast work resolves and clears the timer', `${has('withTimeout')}${TIMERS}
        const timers = makeTimers();
        const v = await mod.withTimeout(async () => 'done', 1000, timers);
        assert.equal(v, 'done');
        assert.equal(timers.pendingCount(), 0, 'timer cleared');`),
      t('slow work times out and is aborted', `${has('withTimeout')}${TIMERS}
        const timers = makeTimers();
        let signal; let settled = false;
        const p = mod.withTimeout((s) => { signal = s; return new Promise(() => {}); }, 1000, timers);
        p.catch(() => {}).finally(() => { settled = true; });
        await tick();
        timers.advance(999); await tick();
        assert.equal(settled, false, 'still waiting at 999 ms');
        assert.equal(signal.aborted, false);
        timers.advance(1);
        await assert.rejects(p, (err) => err.name === 'TimeoutError' && err.message === 'timed out after 1000ms');
        assert.equal(signal.aborted, true, 'work was told to stop');`),
      t('work errors pass through', `${has('withTimeout')}${TIMERS}
        const timers = makeTimers();
        await assert.rejects(mod.withTimeout(async () => { throw new Error('ECONNRESET'); }, 1000, timers), /ECONNRESET/);
        assert.equal(timers.pendingCount(), 0);`),
    ],
    hints: ['Build the Promise yourself so you can reject it from the timer.', 'Clear the timer in both the success and the failure handler, before settling.'],
    explanation: 'Racing the work against a timer bounds how long a caller waits, and aborting the signal tells the transport to release the socket instead of leaving it running in the background. Fake timers make the 999 ms versus 1000 ms boundary testable without waiting a second.',
    skills: ['async-control-flow', 'reliability'],
  }),
  codeEx({
    slug: 'retry-loop',
    title: 'A retry helper',
    prompt: 'Export `async retry(fn, { attempts, delays, sleep, shouldRetry = () => true })`. Call `fn(attempt)` with attempt numbers starting at 1 and return its result. If it throws, and `attempt < attempts`, and `shouldRetry(err)` is true, `await sleep(delay)` and try again. The delay before attempt `n + 1` is `delays[n - 1]`, or the last element of `delays` when the list is shorter. Otherwise rethrow the error.',
    starter: S('retry(fn, { attempts, delays, sleep, shouldRetry = () => true })').replace('export function', 'export async function'),
    solution: code`
      export async function retry(fn, { attempts, delays, sleep, shouldRetry = () => true }) {
        for (let attempt = 1; ; attempt++) {
          try {
            return await fn(attempt);
          } catch (err) {
            if (attempt >= attempts || !shouldRetry(err)) throw err;
            const delay = delays[Math.min(attempt - 1, delays.length - 1)];
            await sleep(delay);
          }
        }
      }
    `,
    tests: [
      t('retries until success', `${has('retry')}${CLOCK}
        const clock = makeClock(0); const seen = [];
        const v = await mod.retry(async (n) => { seen.push(n); if (n < 3) throw new Error('fail ' + n); return 'ok@' + clock.now(); }, { attempts: 5, delays: [100, 200], sleep: clock.sleep });
        assert.equal(v, 'ok@300');
        assert.deepStrictEqual(seen, [1, 2, 3]);
        assert.deepStrictEqual(clock.sleeps, [100, 200]);`),
      t('reuses the last delay and gives up after attempts', `${has('retry')}${CLOCK}
        const clock = makeClock(0); let calls = 0;
        await assert.rejects(mod.retry(async (n) => { calls++; throw new Error('down ' + n); }, { attempts: 4, delays: [50], sleep: clock.sleep }), /down 4/);
        assert.equal(calls, 4);
        assert.deepStrictEqual(clock.sleeps, [50, 50, 50]);`),
      t('respects shouldRetry', `${has('retry')}${CLOCK}
        const clock = makeClock(0); let calls = 0;
        const permanent = Object.assign(new Error('bad input'), { status: 422 });
        await assert.rejects(mod.retry(async () => { calls++; throw permanent; }, { attempts: 5, delays: [10], sleep: clock.sleep, shouldRetry: (e) => e.status >= 500 }), /bad input/);
        assert.equal(calls, 1);
        assert.deepStrictEqual(clock.sleeps, []);`),
    ],
    hints: ['A `for (;;)` loop with a `return` inside the try is the simplest shape.', 'Clamp the delay index with `Math.min(attempt - 1, delays.length - 1)`.'],
    explanation: 'The loop returns on the first success and only sleeps between attempts, never after the last one. Passing the attempt number to `fn` lets callers log it or change behavior, and `shouldRetry` keeps permanent errors from wasting attempts.',
    skills: ['reliability', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-retry-loop',
    title: 'Retry with a stable idempotency key',
    prompt: 'Arrange the lines into `createOrder(input)`, which makes up to 3 attempts and must never create two orders.',
    lines: [
      'async function createOrder(input) {',
      '  const key = newKey();',
      '  for (let attempt = 1; attempt <= 3; attempt++) {',
      "    const res = await send({ method: 'POST', path: '/orders', body: input, headers: { 'idempotency-key': key } });",
      '    if (res.status < 500) return res;',
      '    await sleep(attempt * 200);',
      '  }',
      "  throw new Error('order service unavailable');",
      '}',
    ],
    distractors: ['    const key = newKey();'],
    hints: ['How many keys should one logical order have?'],
    explanation: 'The key is created once, outside the loop, so every attempt carries the same key and the provider can recognize repeats. The indented distractor would create a new key per attempt, turning each retry into a new order.',
    skills: ['idempotency', 'reliability'],
  }),
  spotEx({
    slug: 'spot-new-key-each-attempt',
    title: 'Customers charged twice',
    prompt: 'During a provider incident, some customers were charged two or three times for one checkout, even though every request carried an idempotency key. Click the buggy line.',
    code: code`
      async function charge(amount, customerId) {
        for (let attempt = 1; attempt <= 3; attempt++) {
          const key = crypto.randomUUID();
          try {
            return await client.post('/charges', { amount, customerId }, { 'idempotency-key': key });
          } catch (err) {
            if (!err.retryable || attempt === 3) throw err;
            await sleep(500 * attempt);
          }
        }
      }`,
    bugLines: [3],
    hints: ['To the provider, does attempt 2 look like a repeat of attempt 1?'],
    explanation: 'Line 3 generates a fresh key on every attempt, so the provider sees each retry as a new charge. Move the key generation above the loop (before line 2) so all attempts share it.',
    skills: ['debugging', 'idempotency'],
  }),
  codeEx({
    slug: 'create-charge-once',
    title: 'Create a charge exactly once',
    prompt:
      "Export `async createCharge({ transport, sleep, newKey }, input)`. Generate one key with `newKey()`. Make up to 3 attempts, each sending `{ method: 'POST', url: 'https://api.pay.test/v1/charges', headers: { 'content-type': 'application/json', 'idempotency-key': key }, body: JSON.stringify(input) }`.\n\n" +
      "- 2xx: return the parsed body.\n- Thrown transport error, 429, or 5xx: if attempts remain, `await sleep(200 * attempt)` and retry.\n- Any other status: throw an Error with a `status` property immediately.\n- After the third failed attempt: throw `new Error('gave up after 3 attempts')`.",
    starter: S('createCharge({ transport, sleep, newKey }, input)').replace('export function', 'export async function'),
    solution: code`
      export async function createCharge({ transport, sleep, newKey }, input) {
        const key = newKey();
        const request = {
          method: 'POST',
          url: 'https://api.pay.test/v1/charges',
          headers: { 'content-type': 'application/json', 'idempotency-key': key },
          body: JSON.stringify(input),
        };
        for (let attempt = 1; attempt <= 3; attempt++) {
          let res = null;
          try {
            res = await transport(request);
          } catch {
            res = null;
          }
          if (res && res.status >= 200 && res.status <= 299) return JSON.parse(res.body);
          if (res && res.status !== 429 && res.status < 500) {
            const err = new Error('charge failed with ' + res.status);
            err.status = res.status;
            throw err;
          }
          if (attempt < 3) await sleep(200 * attempt);
        }
        throw new Error('gave up after 3 attempts');
      }
    `,
    tests: [
      t('same key on every attempt', `${has('createCharge')}${FAKE}${CLOCK}
        const clock = makeClock(); let keys = 0;
        const tr = fakeTransport([new Error('ECONNRESET'), res(503, {}), res(201, { id: 'ch_1' })]);
        const out = await mod.createCharge({ transport: tr, sleep: clock.sleep, newKey: () => 'key-' + (++keys) }, { amount: 500 });
        assert.deepStrictEqual(out, { id: 'ch_1' });
        assert.equal(keys, 1, 'newKey called once');
        assert.deepStrictEqual(tr.calls.map((c) => c.headers['idempotency-key']), ['key-1', 'key-1', 'key-1']);
        assert.deepStrictEqual(clock.sleeps, [200, 400]);
        assert.equal(tr.calls[0].body, '{"amount":500}');
        assert.equal(tr.calls[0].url, 'https://api.pay.test/v1/charges');`),
      t('permanent errors stop immediately', `${has('createCharge')}${FAKE}${CLOCK}
        const clock = makeClock();
        const tr = fakeTransport([res(402, { error: { code: 'card_declined' } })]);
        await assert.rejects(mod.createCharge({ transport: tr, sleep: clock.sleep, newKey: () => 'k' }, { amount: 1 }), (e) => e.status === 402);
        assert.equal(tr.calls.length, 1);
        assert.deepStrictEqual(clock.sleeps, []);`),
      t('gives up after three attempts', `${has('createCharge')}${FAKE}${CLOCK}
        const clock = makeClock();
        const tr = fakeTransport([res(429, {}), res(500, {}), res(502, {})]);
        await assert.rejects(mod.createCharge({ transport: tr, sleep: clock.sleep, newKey: () => 'k' }, { amount: 1 }), /gave up after 3 attempts/);
        assert.equal(tr.calls.length, 3);
        assert.deepStrictEqual(clock.sleeps, [200, 400]);`),
    ],
    hints: ['Build the request (and the key) once, before the loop.', 'Treat a thrown transport error like a retryable status.'],
    explanation: 'Because the request object, key included, is built once, every retry is byte-for-byte the same operation, and the provider can deduplicate it. Permanent failures like a declined card are thrown at once, since repeating them would only annoy the customer\'s bank.',
    skills: ['idempotency', 'reliability'],
  }),
  fillEx({
    slug: 'fill-abort-timeout',
    title: 'Bounding a fetch',
    prompt: 'Fill the blanks so the request is aborted after 5 seconds and no timer is left behind.',
    template: 'const controller = new ___();\nconst timer = setTimeout(() => controller.___(), 5000);\ntry {\n  return await fetch(url, { signal: controller.___ });\n} finally {\n  ___(timer);\n}',
    blanks: [['AbortController'], ['abort'], ['signal'], ['clearTimeout']],
    hints: ['The controller has a method that cancels and a property you hand to fetch.'],
    explanation: 'fetch watches `controller.signal`, and calling `controller.abort()` rejects the fetch with an AbortError. `clearTimeout` in `finally` stops the timer whether the request succeeded or failed.',
  }),
  codeEx({
    slug: 'retry-deadline',
    title: 'Retry within a deadline',
    prompt: 'Export `async retryWithDeadline(fn, { deadlineMs, clock, sleep, delays })`. Record `start = clock.now()`. Call `fn()` and return its result. On error, pick the next delay (`delays[i]`, or the last one once the list runs out). If `clock.now() + delay` would be **at or past** `start + deadlineMs`, rethrow the error; otherwise `await sleep(delay)` and try again. There is no attempt limit besides the deadline.',
    starter: S('retryWithDeadline(fn, { deadlineMs, clock, sleep, delays })').replace('export function', 'export async function'),
    solution: code`
      export async function retryWithDeadline(fn, { deadlineMs, clock, sleep, delays }) {
        const start = clock.now();
        for (let i = 0; ; i++) {
          try {
            return await fn();
          } catch (err) {
            const delay = delays[Math.min(i, delays.length - 1)];
            if (clock.now() + delay >= start + deadlineMs) throw err;
            await sleep(delay);
          }
        }
      }
    `,
    tests: [
      t('stops before the deadline', `${has('retryWithDeadline')}${CLOCK}
        const clock = makeClock(1000); let calls = 0;
        const fn = async () => { calls++; clock.advance(50); throw new Error('timeout ' + calls); };
        await assert.rejects(mod.retryWithDeadline(fn, { deadlineMs: 800, clock, sleep: clock.sleep, delays: [100, 200, 400] }), /timeout 3/);
        assert.deepStrictEqual(clock.sleeps, [100, 200]);
        assert.equal(calls, 3);`),
      t('succeeds inside the budget', `${has('retryWithDeadline')}${CLOCK}
        const clock = makeClock(0); let calls = 0;
        const v = await mod.retryWithDeadline(async () => { calls++; if (calls < 4) throw new Error('x'); return 'ok'; }, { deadlineMs: 10000, clock, sleep: clock.sleep, delays: [100] });
        assert.equal(v, 'ok');
        assert.deepStrictEqual(clock.sleeps, [100, 100, 100]);`),
      t('exactly at the deadline is too late', `${has('retryWithDeadline')}${CLOCK}
        const clock = makeClock(0); let calls = 0;
        await assert.rejects(mod.retryWithDeadline(async () => { calls++; throw new Error('e'); }, { deadlineMs: 300, clock, sleep: clock.sleep, delays: [100, 200] }));
        assert.deepStrictEqual(clock.sleeps, [100]);
        assert.equal(calls, 2);`),
    ],
    hints: ['Compare the time you would wake up against the deadline before sleeping.', "Keep an attempt counter `i`; the delay is `delays[Math.min(i, delays.length - 1)]`. If `clock.now() + delay >= start + deadlineMs`, rethrow; otherwise sleep and loop."],
    explanation: 'Attempt counts are a poor proxy for time: slow failures eat the budget faster than quick ones. A deadline matches what your own caller cares about, and checking before sleeping means you fail fast instead of sleeping just to give up.',
    skills: ['reliability'],
  }),
  outputEx({
    slug: 'output-backoff-cap',
    title: 'Capped exponential backoff',
    code: code`
      const delay = (retry, base = 250, max = 3000) => Math.min(max, base * 2 ** retry);
      const plan = [];
      for (let r = 0; r < 6; r++) plan.push(delay(r));
      console.log(plan.join(' '));
      console.log('total', plan.reduce((a, b) => a + b, 0));`,
    hints: ['Double 250 until it passes 3000.'],
    explanation: 'The delays double from 250 ms (250, 500, 1000, 2000) until 4000 would exceed the 3000 ms cap, so the last two are 3000. The total of 9750 ms is the worst-case time spent waiting, which you must compare with your caller\'s deadline.',
  }),
  codeEx({
    slug: 'resilient-sender',
    title: 'Challenge: a resilient sender',
    difficulty: 3,
    prompt:
      'Export `createResilientSender({ transport, sleep, newKey, maxAttempts = 4, baseDelayMs = 100, maxDelayMs = 2000 })` returning `async send(request)`.\n\n' +
      "- If the method is POST or PATCH and there is no `idempotency-key` header, add one from `newKey()` (once per `send`, the same on every attempt). Never mutate the caller's request.\n" +
      '- Retry when the transport throws, or when the status is 408, 429, 500, 502, 503, or 504. Any other response is returned immediately.\n' +
      '- The wait before retry `n` (n = 1, 2, ...) is `Math.min(maxDelayMs, baseDelayMs * 2 ** (n - 1))`. If the failed response has a `retry-after` header holding whole seconds, wait that many seconds instead. If that is longer than `maxDelayMs`, stop retrying and return the response.\n' +
      '- After `maxAttempts` attempts, return the last response, or throw the last error if the last attempt threw.',
    starter: S('createResilientSender({ transport, sleep, newKey, maxAttempts = 4, baseDelayMs = 100, maxDelayMs = 2000 })'),
    solution: code`
      const RETRY_STATUS = [408, 429, 500, 502, 503, 504];

      export function createResilientSender({ transport, sleep, newKey, maxAttempts = 4, baseDelayMs = 100, maxDelayMs = 2000 }) {
        return async function send(request) {
          const headers = { ...request.headers };
          const method = request.method.toUpperCase();
          const hasKey = Object.keys(headers).some((h) => h.toLowerCase() === 'idempotency-key');
          if ((method === 'POST' || method === 'PATCH') && !hasKey) headers['idempotency-key'] = newKey();
          const req = { ...request, headers };
          for (let attempt = 1; ; attempt++) {
            let res = null;
            let error = null;
            try {
              res = await transport(req);
            } catch (err) {
              error = err;
            }
            if (res && !RETRY_STATUS.includes(res.status)) return res;
            if (attempt >= maxAttempts) {
              if (error) throw error;
              return res;
            }
            let wait = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
            const ra = res?.headers?.['retry-after'];
            if (ra !== undefined && /^[0-9]+$/.test(String(ra).trim())) {
              const ms = Number(ra) * 1000;
              if (ms > maxDelayMs) return res;
              wait = ms;
            }
            await sleep(wait);
          }
        };
      }
    `,
    tests: [
      t('retries transient failures with backoff', `${has('createResilientSender')}${FAKE}${CLOCK}
        const clock = makeClock();
        const tr = fakeTransport([new Error('ECONNRESET'), res(502, {}), res(503, {}), res(200, { ok: 1 })]);
        const send = mod.createResilientSender({ transport: tr, sleep: clock.sleep, newKey: () => 'k1' });
        const r = await send({ method: 'GET', url: '/a', headers: {} });
        assert.equal(r.status, 200);
        assert.deepStrictEqual(clock.sleeps, [100, 200, 400]);
        assert.equal('idempotency-key' in tr.calls[0].headers, false, 'GET gets no key');`),
      t('POST gets one stable key; caller request untouched', `${has('createResilientSender')}${FAKE}${CLOCK}
        const clock = makeClock(); let n = 0;
        const tr = fakeTransport([res(500, {}), res(201, { id: 1 })]);
        const send = mod.createResilientSender({ transport: tr, sleep: clock.sleep, newKey: () => 'key' + (++n) });
        const req = { method: 'post', url: '/charges', headers: { 'content-type': 'application/json' }, body: '{}' };
        await send(req);
        assert.deepStrictEqual(tr.calls.map((c) => c.headers['idempotency-key']), ['key1', 'key1']);
        assert.deepStrictEqual(req.headers, { 'content-type': 'application/json' });
        const tr2 = fakeTransport([res(200, {})]);
        await mod.createResilientSender({ transport: tr2, sleep: clock.sleep, newKey: () => 'unused' })({ method: 'PATCH', url: '/x', headers: { 'Idempotency-Key': 'mine' } });
        assert.equal(tr2.calls[0].headers['idempotency-key'], undefined);
        assert.equal(tr2.calls[0].headers['Idempotency-Key'], 'mine');`),
      t('permanent responses return immediately', `${has('createResilientSender')}${FAKE}${CLOCK}
        const clock = makeClock();
        const tr = fakeTransport([res(422, { error: 'bad' })]);
        const r = await mod.createResilientSender({ transport: tr, sleep: clock.sleep, newKey: () => 'k' })({ method: 'POST', url: '/x', headers: {} });
        assert.equal(r.status, 422);
        assert.equal(tr.calls.length, 1);`),
      t('honors Retry-After and gives up when it is too long', `${has('createResilientSender')}${FAKE}${CLOCK}
        const clock = makeClock();
        const tr = fakeTransport([res(429, {}, { 'retry-after': '1' }), res(200, {})]);
        const send = mod.createResilientSender({ transport: tr, sleep: clock.sleep, newKey: () => 'k' });
        assert.equal((await send({ method: 'GET', url: '/a', headers: {} })).status, 200);
        assert.deepStrictEqual(clock.sleeps, [1000]);
        const tr2 = fakeTransport([res(429, {}, { 'retry-after': '30' })]);
        const r2 = await mod.createResilientSender({ transport: tr2, sleep: clock.sleep, newKey: () => 'k' })({ method: 'GET', url: '/a', headers: {} });
        assert.equal(r2.status, 429);
        assert.equal(tr2.calls.length, 1);
        assert.deepStrictEqual(clock.sleeps, [1000], 'no sleep when giving up');`),
      t('exhausting attempts returns the last response or throws the last error', `${has('createResilientSender')}${FAKE}${CLOCK}
        const clock = makeClock();
        const tr = fakeTransport([res(503, {}), res(503, {}), res(504, {})]);
        const r = await mod.createResilientSender({ transport: tr, sleep: clock.sleep, newKey: () => 'k', maxAttempts: 3, baseDelayMs: 1000, maxDelayMs: 1500 })({ method: 'GET', url: '/a', headers: {} });
        assert.equal(r.status, 504);
        assert.deepStrictEqual(clock.sleeps, [1000, 1500]);
        const tr2 = fakeTransport([res(500, {}), new Error('ETIMEDOUT')]);
        await assert.rejects(mod.createResilientSender({ transport: tr2, sleep: clock.sleep, newKey: () => 'k', maxAttempts: 2 })({ method: 'GET', url: '/a', headers: {} }), /ETIMEDOUT/);`),
    ],
    hints: ['Copy the headers first, then decide about the key, then loop.', 'Keep both the last response and the last error from each attempt.', 'Compute the backoff, then let a numeric Retry-After replace it.'],
    explanation: 'This combines the whole lesson: a stable idempotency key makes retries safe, a status allow-list keeps permanent errors from being retried, backoff spaces attempts out, and Retry-After lets the provider set the pace. Returning the 429 instead of sleeping 30 seconds keeps a request handler from blocking far longer than its own caller will wait.',
    skills: ['reliability', 'idempotency'],
  }),
  codeEx({
    slug: 'retry-budget',
    title: 'A retry budget against retry storms',
    reviewOf: ref(M, 'timeouts-retries', 'resilient-sender'),
    prompt:
      'When a provider goes down, every client retrying 3 times quadruples its load. A **retry budget** caps retries as a fraction of real traffic. Export `createRetryBudget({ ratio = 0.1, minRetries = 3 })` returning:\n\n' +
      '- `recordRequest()`: count one first-attempt request.\n' +
      '- `tryRetry()`: if `retries < Math.max(minRetries, Math.floor(requests * ratio))`, count a retry and return `true`; otherwise return `false`.\n' +
      '- `stats()`: `{ requests, retries }`.',
    starter: S('createRetryBudget({ ratio = 0.1, minRetries = 3 })'),
    solution: code`
      export function createRetryBudget({ ratio = 0.1, minRetries = 3 } = {}) {
        let requests = 0;
        let retries = 0;
        return {
          recordRequest() {
            requests += 1;
          },
          tryRetry() {
            if (retries < Math.max(minRetries, Math.floor(requests * ratio))) {
              retries += 1;
              return true;
            }
            return false;
          },
          stats: () => ({ requests, retries }),
        };
      }
    `,
    tests: [
      t('minimum budget when traffic is low', `${has('createRetryBudget')}
        const b = mod.createRetryBudget({});
        b.recordRequest();
        assert.deepStrictEqual([b.tryRetry(), b.tryRetry(), b.tryRetry(), b.tryRetry()], [true, true, true, false]);
        assert.deepStrictEqual(b.stats(), { requests: 1, retries: 3 });`),
      t('budget grows with traffic', `${has('createRetryBudget')}
        const b = mod.createRetryBudget({ ratio: 0.2, minRetries: 1 });
        for (let i = 0; i < 10; i++) b.recordRequest();
        assert.equal(b.tryRetry(), true);
        assert.equal(b.tryRetry(), true);
        assert.equal(b.tryRetry(), false, '20% of 10 is 2');
        for (let i = 0; i < 5; i++) b.recordRequest();
        assert.equal(b.tryRetry(), true, '20% of 15 is 3');
        assert.equal(b.tryRetry(), false);
        assert.deepStrictEqual(b.stats(), { requests: 15, retries: 3 });`),
      { name: "the allowance rounds down and refused retries are not counted", code: "assert.equal(typeof mod.createRetryBudget, 'function', 'export a function named createRetryBudget');\nconst b = mod.createRetryBudget({ ratio: 0.25, minRetries: 1 });\nfor (let i = 0; i < 7; i++) b.recordRequest();\nassert.equal(b.tryRetry(), true);\nassert.equal(b.tryRetry(), false, 'floor(7 * 0.25) is 1');\nassert.deepStrictEqual(b.stats(), { requests: 7, retries: 1 });\nb.recordRequest();\nassert.equal(b.tryRetry(), true, 'floor(8 * 0.25) is 2');\nassert.equal(b.tryRetry(), false);\nassert.deepStrictEqual(b.stats(), { requests: 8, retries: 2 });\nconst d = mod.createRetryBudget({});\nassert.deepStrictEqual([d.tryRetry(), d.tryRetry(), d.tryRetry(), d.tryRetry()], [true, true, true, false], 'defaults: minRetries 3');" },
    ],
    hints: ['Only `tryRetry` changes the retry counter, and only when it says yes.', "The allowance is `Math.max(minRetries, Math.floor(requests * ratio))`; compare `retries` with it before you increment."],
    explanation: 'Per-request retry limits still multiply load during an outage, because every request uses all of its retries. A shared budget limits retries across all requests, so when most calls are failing your client backs off as a whole instead of piling on.',
    skills: ['reliability', 'closures'],
  }),
]);

export default module_(M, 'Failures, Timeouts & Retries', [errorMapping, timeoutsRetries]);
