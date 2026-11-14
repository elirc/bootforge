import { quiz, writtenEx, reviewEx, branchEx, traceStateEx, retrieve, code } from '../_lib.mjs';
import { t, FAKE, CLOCK } from './_api.mjs';

// Wave 15 core shape for Third-Party & LLM APIs (c11, round 2): one explain-back per core lesson, the retrievals that
// open lessons whose mechanism an earlier course owns (timeouts and backoff: async-js; Retry-After: http-rest; server
// idempotency keys and cursor pagination: fullstack-crud; rows to DTOs: arrays-objects; SSRF checks: auth-flows), one
// core new-format item per module, and stronger tests for mutation survivors. New lessons carry their own explain-backs.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills = ['api-integration'] }) =>
  writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });

export const EXPLAIN_BACKS = {
  'client-design/transport-seam': explain({
    slug: 'explain-transport-seam',
    title: 'Explain: a client with an injectable transport',
    prompt: 'In 2–3 sentences, explain why an integration client takes an injectable transport and exposes domain methods instead of letting the app call the provider\'s HTTP API directly.',
    solution:
      'The client wraps the provider behind a few domain methods (createCustomer, getCharge) and takes a transport function, so URLs, headers, retries and parsing live in one place. Tests pass a fake transport that records requests and scripts responses, because real calls are slow, flaky and cost money.',
    rubric: [
      { id: 'domain', label: 'Exposes domain methods and keeps HTTP details (URLs, headers, parsing, retries) in one client.' },
      { id: 'seam', label: 'Takes the transport as a parameter so tests can inject a fake.' },
      { id: 'why-fake', label: 'Says real provider calls are slow, flaky or costly, so tests use a recording fake.' },
    ],
    hints: ['How would you test a 503 from the provider without the provider?'],
    explanation: 'The seam is what makes every later lesson testable: retries, rate limits and webhooks are all exercised by scripting the fake transport.',
  }),
  'client-design/auth-headers': explain({
    slug: 'explain-api-keys',
    title: 'Explain: API keys and tokens',
    prompt: 'In 2–3 sentences, explain where an API key or token belongs in a request, and how a client keeps OAuth access tokens valid.',
    solution:
      'Keys come from config and travel in a header (Authorization or x-api-key), never in the URL, because URLs end up in logs, proxies and Referer headers. Tokens are cached and refreshed shortly before they expire, with one shared refresh when many calls see a 401 at once.',
    rubric: [
      { id: 'header', label: 'Sends keys in headers and loads them from config.' },
      { id: 'why-url', label: 'Says URLs leak through logs, proxies or Referer, so keys never go there.' },
      { id: 'refresh', label: 'Caches tokens and refreshes them before expiry (skew), single-flight on 401.' },
    ],
    hints: ['Where does a URL get written down after the request?'],
    explanation: 'Credential handling is mostly about where secrets end up. Headers keep them out of logs; a refresh window keeps the last seconds of a token\'s life from failing requests.',
  }),
  'errors-retries/error-mapping': explain({
    slug: 'explain-failure-classes',
    title: 'Explain: classify before you retry',
    prompt: 'In 2–3 sentences, explain how a client classifies a provider failure before deciding whether to retry, including the case where the outcome is unknown.',
    solution:
      'Most 4xx mean the request is wrong and retrying cannot help (except 408 and 429); 5xx, 429 and connection errors are transient. A timeout or reset means the outcome is unknown, so only a safe or keyed request may be repeated, because the provider may already have acted.',
    rubric: [
      { id: 'permanent', label: 'Treats most 4xx as permanent (fix the request), except 408 and 429.' },
      { id: 'transient', label: 'Treats 5xx, 429 and connection failures as transient.' },
      { id: 'why-unknown', label: 'Says a timeout leaves the outcome unknown, so only safe or keyed requests are repeated.' },
    ],
    hints: ['Did the provider charge the card if your request timed out?'],
    explanation: 'Classification turns "it failed" into a decision. The unknown-outcome class is the one that causes double charges, which is why the next lesson adds idempotency keys.',
  }),
  'errors-retries/timeouts-retries': explain({
    slug: 'explain-outbound-keys',
    title: 'Explain: safe retries of a POST',
    prompt: 'In 2–3 sentences, explain how a client makes a retried POST to a payment provider safe, and how its retries are bounded.',
    solution:
      'It generates one idempotency key per logical operation before the first attempt and sends the same key on every retry, so the provider replays the first result instead of charging twice. Each attempt has a timeout, and attempts plus delays fit an overall deadline and a retry budget.',
    rubric: [
      { id: 'one-key', label: 'One key per logical operation, created before the first attempt and reused.' },
      { id: 'why-key', label: 'Says the provider replays the first result for a repeated key, so a retry cannot charge twice.' },
      { id: 'bounded', label: 'Bounds retries with per-attempt timeouts and an overall deadline or budget.' },
    ],
    hints: ['What does the provider do with a request whose key it has seen?'],
    explanation: 'The client side of idempotency is one rule: same operation, same key. The bounds keep a retry policy from outliving the caller who wanted the answer.',
  }),
  'limits-pagination/rate-limits': explain({
    slug: 'explain-rate-limits',
    title: 'Explain: staying inside a rate limit',
    prompt: 'In 2–3 sentences, explain how a client stays within a provider\'s rate limit, and why several processes sharing one API key need extra care.',
    solution:
      'It reads the limit headers, waits for the reset when remaining hits 0, honours Retry-After on a 429, and paces calls with a token bucket below the published limit. The provider counts per key, so processes sharing a key must split the limit or share one bucket or queue, or together they exceed it.',
    rubric: [
      { id: 'headers', label: 'Reads remaining/reset headers and honours Retry-After.' },
      { id: 'pace', label: 'Paces proactively (token bucket or throttle) below the limit.' },
      { id: 'why-shared', label: 'Says the limit is per key, so processes sharing it must coordinate.' },
    ],
    hints: ['Who does the provider count: your process or your key?'],
    explanation: 'Reacting to 429s keeps you from being banned; pacing keeps you from seeing them. Coordinating across processes is the step most teams miss until the second server ships.',
  }),
  'limits-pagination/pagination-clients': explain({
    slug: 'explain-pagination-client',
    title: 'Explain: reading every page',
    prompt: 'In 2–3 sentences, explain how a client reads every page of a provider\'s list endpoint safely.',
    solution:
      'It follows the provider\'s cursor or next link until there is none, never computing offsets, because offsets drift while data changes. It caps pages, detects a repeated cursor, and saves a checkpoint after each completed page, so a crash resumes instead of restarting or looping forever.',
    rubric: [
      { id: 'cursor', label: 'Follows the provider\'s cursor or next link instead of computing offsets.' },
      { id: 'guards', label: 'Caps pages and detects repeated cursors.' },
      { id: 'why-checkpoint', label: 'Saves a checkpoint per completed page so a crash resumes without gaps.' },
    ],
    hints: ['What happens to page 2 when a record is inserted while you read page 1?'],
    explanation: 'A pagination client is a loop that must end, must not skip and must survive restarts. The cursor, the guards and the checkpoint cover one each.',
  }),
  'webhooks/signatures': explain({
    slug: 'explain-webhook-signature',
    title: 'Explain: verifying a webhook signature',
    prompt: 'In 2–3 sentences, explain how a receiver verifies a webhook signature and why it must use the raw body.',
    solution:
      'It recomputes HMAC-SHA256 over the timestamp and the raw body bytes with the shared secret and compares it with the header in constant time, before parsing or acting. Re-serialized JSON can differ in whitespace or key order, so verifying a parsed body rejects genuine deliveries or checks bytes that were never signed.',
    rubric: [
      { id: 'hmac', label: 'Recomputes the HMAC with the shared secret over timestamp and body.' },
      { id: 'constant-time', label: 'Compares in constant time and verifies before parsing or acting.' },
      { id: 'why-raw', label: 'Says re-serialized JSON differs from the signed bytes, so the raw body is required.' },
    ],
    hints: ['Is JSON.stringify(JSON.parse(body)) always equal to body?'],
    explanation: 'The signature is over bytes. Every framework that parses first throws those bytes away, which is why webhook routes read the raw body.',
  }),
  'webhooks/replay-processing': explain({
    slug: 'explain-webhook-processing',
    title: 'Explain: replays, duplicates and slow work',
    prompt: 'In 2–3 sentences, explain how a webhook endpoint handles replays, duplicate deliveries and slow processing.',
    solution:
      'It rejects deliveries whose signed timestamp is more than a few minutes off, skips event ids it has already processed, and answers 2xx quickly after storing the event, then processes it in a job. Providers retry and reorder deliveries, so the handler is idempotent and often refetches the current state.',
    rubric: [
      { id: 'replay', label: 'Rejects stale timestamps (replay window).' },
      { id: 'dedupe', label: 'Dedupes by event id and acks fast, processing in a job.' },
      { id: 'why', label: 'Says providers retry and reorder, so processing is idempotent or refetches current state.' },
    ],
    hints: ['What does the provider do when your endpoint takes 30 seconds?'],
    explanation: 'A webhook is an at-least-once message from a stranger. Freshness, dedupe and fast acks are the receiver\'s half of that contract.',
  }),
  'mapping-environments/dto-mapping': explain({
    slug: 'explain-anti-corruption',
    title: 'Explain: map provider DTOs at the edge',
    prompt: 'In 2–3 sentences, explain why provider DTOs are mapped into your own types at the edge, and how unknown values are handled.',
    solution:
      'A mapper at the edge turns the provider\'s shape (snake_case, decimal strings, its enums) into your domain type, so the rest of the app never depends on their naming or versions. Unknown enum values map to a safe default and unused fields are ignored, because providers add values without warning.',
    rubric: [
      { id: 'edge', label: 'Maps provider shapes into domain types at one edge (anti-corruption layer).' },
      { id: 'tolerant', label: 'Maps unknown enum values to a safe default and ignores unused fields.' },
      { id: 'why', label: 'Says providers change shapes or add values, so the app must not depend on theirs.' },
    ],
    hints: ['What breaks when the provider adds a new status next month?'],
    explanation: 'The mapper is where a provider\'s release notes stop. Everything behind it speaks your language and survives their changes.',
  }),
  'mapping-environments/sandbox-production': explain({
    slug: 'explain-environments',
    title: 'Explain: sandbox, production and tests',
    prompt: 'In 2–3 sentences, explain how an app keeps sandbox and production provider credentials apart, and how it tests the integration without the real provider.',
    solution:
      'Keys, base URLs and webhook secrets are per-environment config, and startup refuses mismatches such as a live key outside production or a sandbox URL in production. Tests use a fake provider or recorded fixtures pinned by contract tests, because the real sandbox is slow, shared and still not production.',
    rubric: [
      { id: 'config', label: 'Keeps keys, URLs and secrets in per-environment config.' },
      { id: 'refuse', label: 'Refuses mismatched combinations at startup (live key outside production).' },
      { id: 'why-fakes', label: 'Tests with fakes or recorded fixtures because the sandbox is slow or shared.' },
    ],
    hints: ['What should happen when a developer\'s laptop has a live key?'],
    explanation: 'Environment mistakes are cheap to prevent at startup and expensive to discover on a credit-card statement.',
  }),
};

// ---------- New items ----------

const quizServerKeys = quiz({
  slug: 'quiz-client-key-timing',
  prompt: 'In course 15 your server stored the first response under each `Idempotency-Key`. Now your code is the client of a payment provider that does the same. When must the client create the key?',
  options: [
    "Once per checkout, before the first attempt, reused on every retry",
    "Once per attempt, so the provider can tell the retries apart",
    "Once per process start, shared by every request this server sends out",
    "Only after a timeout, because a first attempt never needs a key at all",
  ],
  answer: 0,
  hints: ['What does the server do with a key it has already seen?'],
  explanation: 'The provider replays the stored result for a repeated key, so every attempt of one operation must carry the same key. A key per attempt makes each retry a new charge; a key per process merges unrelated operations.',
  skills: ['api-integration', 'idempotency'],
});

const quizSharedLimit = quiz({
  slug: 'quiz-shared-limit',
  prompt: 'A provider allows 100 requests per second per API key. Your app runs 3 API servers and 2 workers on the same key, each with a token bucket refilling at 90 per second. What happens at peak?',
  options: [
    'They can send 450/s together; split the limit or share a bucket',
    'Each bucket stays under 100/s, so the provider never returns a 429',
    'The provider counts per IP address, so only the busiest server is throttled',
    'The workers run in the background, so the provider ignores their requests',
  ],
  answer: 0,
  hints: ['What does the provider count?'],
  explanation: 'The limit is per key, and five processes pacing to 90/s each send up to 450/s together. Give each a share, keep one bucket in a shared store, or route the provider\'s calls through one queue.',
  skills: ['api-integration', 'rate-limiting'],
});

const quizSavedUrl = quiz({
  slug: 'quiz-vet-webhook-url',
  prompt: 'A customer registers `https://hooks.acme.example/x` as a webhook URL. From the SSRF lesson in course 38, what check does the URL need before your server posts to it?',
  options: [
    "Require https, resolve the host and refuse it if any address is internal",
    "Check that the hostname contains none of the words localhost or internal",
    "Send a test request and accept the URL if it answers with a 200 OK status",
    "Allow it once the customer's account was verified by email beforehand",
  ],
  answer: 0,
  hints: ['A name can point anywhere.'],
  explanation: 'Names prove nothing: the check resolves the host and refuses it if any resolved address is loopback, private, link-local or the metadata service. A test request only shows the URL answers; account verification says nothing about where it points.',
  skills: ['webhooks', 'security'],
});

const reviewAuthClient = reviewEx({
  slug: 'review-auth-client',
  title: 'Review: an invoices client',
  prompt: 'A teammate wrote a client for the billing provider. Flag the lines that leak credentials or will fail in production, and tag them.',
  code: code`
    export function createInvoicesClient({ apiKey, transport, log, fetchToken }) {
      let token = null;
      return {
        async getInvoice(id) {
          const path = '/v1/invoices/' + id;
          const url = 'https://api.billing.example' + path + '?api_key=' + apiKey;
          log.info('GET ' + url);
          if (!token || token.expiresAt < Date.now()) token = await fetchToken();
          return transport({ method: 'GET', url, headers: { authorization: 'Bearer ' + token.value } });
        },
      };
    }
  `,
  issues: [
    { match: "'?api_key=' + apiKey", category: 'security', note: 'The key travels in the URL, which ends up in provider logs, proxies and error trackers. Send it in a header.' },
    { match: "log.info('GET ' + url)", category: 'security', note: 'The log line contains the API key. Log the method and path only, or redact.' },
    { match: 'token.expiresAt < Date.now()', category: 'bug', note: 'No refresh skew: a token that expires in 200 ms is reused and the call fails with 401. Refresh a minute early, with an injected clock.' },
    { match: "'/v1/invoices/' + id", category: 'bug', note: 'The id is not encoded: an id like "1/../../admin" changes the path. Use encodeURIComponent.' },
  ],
  tier: 'core',
  hints: ['Follow the API key: where does it end up?', 'There are four problems.'],
  explanation: 'Credentials leak through URLs and logs far more often than through stolen databases. The other two are the classic production surprises: tokens that die mid-request, and ids that change the path.',
  skills: ['api-integration', 'security'],
});

const branchDoubleCharge = branchEx({
  slug: 'branch-double-charge',
  title: 'Debug: customers charged twice',
  prompt: 'Support reports **37 customers charged twice** during yesterday\'s 20-minute provider incident.',
  steps: [
    { text: 'Each duplicate pair is two charges for the same order, 5–9 seconds apart. The provider\'s incident page says requests were timing out.', options: [
      { text: 'Read the client\'s retry code and the idempotency keys it sent', correct: true, result: 'The two charges of every pair carry different idempotency-key values.' },
      { text: 'Ask the provider to refund everyone', result: 'Refunds start, and the next incident does the same thing again.' },
      { text: 'Turn off retries everywhere', result: 'Duplicates stop, and every transient blip now fails a checkout.' },
    ] },
    { text: 'The key is created inside the loop: `for (let attempt = 1; attempt <= 3; attempt++) { const key = randomUUID(); … }`.', question: 'What is the fix?', options: [
      { text: 'Create the key once per checkout, before the loop, and reuse it', correct: true, result: 'Retries now carry the first key; the provider returns the existing charge instead of creating one.' },
      { text: 'Use the attempt number as the key', result: 'Keys 1, 2 and 3 now collide across every customer\'s checkout.' },
      { text: 'Wait longer between retries', result: 'Fewer duplicates, never zero: a slow first attempt can still succeed after the retry.' },
    ] },
    { text: 'The fix is deployed. A checkout can also be retried by a fresh process after a crash.', question: 'Where should the key come from?', options: [
      { text: 'Derive it from the order id, such as order-42-charge', correct: true, result: 'A retry from any process sends the same key for the same order.' },
      { text: 'Keep it in a module-level variable', result: 'It is lost on restart, and the new process sends a new key.' },
      { text: 'Store it in the shopper\'s browser', result: 'Each device sends a different key, and the server cannot trust it anyway.' },
    ] },
  ],
  resolution: 'Moved key creation out of the retry loop, derived the key from the order id, refunded the 37 duplicates, and added a test that every retry sends the same key.',
  tier: 'core',
  skills: ['api-integration', 'idempotency', 'debugging'],
  explanation: 'Double charges after a timeout almost always mean the retries were not recognisable as repeats. One key per logical operation, derived from data that survives restarts, makes them recognisable.',
});

const traceCursorLoop = await traceStateEx({
  slug: 'trace-cursor-loop',
  title: 'Trace: following a cursor',
  prompt: 'Step through a cursor loop over three pages. Give the values at each checkpoint.',
  code: code`
    const pages = { start: { items: ['a', 'b'], next: 'c2' }, c2: { items: ['c'], next: 'c3' }, c3: { items: [], next: null } };
    let cursor = 'start';
    const out = [];
    let calls = 0;
    while (cursor) {
      const page = pages[cursor];
      calls += 1;
      out.push(...page.items);
      cursor = page.next;
    }
    console.log(out.join(','), calls);
  `,
  probes: { 9: ['cursor', 'calls', 'out.length'] },
  ask: [{ line: 9, visit: 1 }, { line: 9, visit: 2 }, { line: 9, visit: 3 }],
  tier: 'core',
  skills: ['api-integration', 'pagination'],
  explanation: 'The loop asks for pages until the provider returns no next cursor. The last page is empty but still costs a call: the loop cannot know it is the end until the provider says so.',
});

const reviewProviderConfig = reviewEx({
  slug: 'review-provider-config',
  title: 'Review: loading payment provider config',
  prompt: 'This PR "simplifies" how the payments config is loaded. Flag the lines that can charge real cards from the wrong environment or leak secrets, and tag them.',
  code: code`
    export function loadPaymentsConfig(env) {
      const appEnv = env.APP_ENV ?? 'production';
      const apiKey = env.PAY_API_KEY ?? 'sk_live_fallback_4242';
      const baseUrl = env.PAY_BASE_URL || 'https://api.pay.example';
      console.log('payments config', { appEnv, apiKey, baseUrl });
      return { appEnv, apiKey, baseUrl, webhookSecret: env.PAY_WEBHOOK_SECRET };
    }
  `,
  issues: [
    { match: "env.APP_ENV ?? 'production'", category: 'bug', note: 'A missing APP_ENV now means production, so a laptop without the variable talks to the live provider. Default to development and require production explicitly.' },
    { match: "'sk_live_fallback_4242'", category: 'security', note: 'A live key committed to the code, used whenever the variable is missing. Refuse to start instead.' },
    { match: "console.log('payments config', { appEnv, apiKey", category: 'security', note: 'The full key is written to the logs. Log the mode and a masked key (sk_live_...4242).' },
    { match: 'webhookSecret: env.PAY_WEBHOOK_SECRET', category: 'bug', note: 'A missing webhook secret is not refused, so every webhook either fails verification or is accepted unverified. Fail at startup.' },
  ],
  tier: 'core',
  hints: ['For each default, ask what happens on a developer laptop with no variables set.'],
  explanation: 'Config code decides which provider account your code spends money in. Safe defaults point at the sandbox, secrets are required rather than defaulted, and logs show which mode is active without the secret itself.',
  skills: ['api-integration', 'security'],
});

const ADDED = {
  'client-design/auth-headers': [reviewAuthClient],
  'errors-retries/timeouts-retries': [branchDoubleCharge],
  'limits-pagination/rate-limits': [quizSharedLimit],
  'limits-pagination/pagination-clients': [traceCursorLoop],
  'mapping-environments/sandbox-production': [reviewProviderConfig],
};

const OPENERS = {
  'errors-retries/timeouts-retries': [retrieve('fullstack-crud/api-patterns/etags-and-idempotency-keys', quizServerKeys)],
  'webhooks/outbound-webhooks': [retrieve('auth-flows/web-attacks/ssrf-egress', quizSavedUrl)],
};

/** Existing items wrapped in retrieve() and moved to the top of their lesson ({ slug: [ideaId, tier?] }). */
const RETRIEVE = {
  'errors-retries/error-mapping': { 'fill-retryable': ['http-rest/client-and-browser/retry-transient-statuses'] },
  'errors-retries/timeouts-retries': {
    'parsons-retry-loop': ['http-rest/http/safe-and-idempotent'],
    'output-backoff-cap': ['async-js/patterns/timeout-retry-backoff'],
    'with-timeout': ['async-js/patterns/abort-signal'],
  },
  'limits-pagination/rate-limits': {
    'output-retry-after': ['http-rest/client-and-browser/retry-transient-statuses'],
    'parse-retry-after': ['http-rest/client-and-browser/retry-transient-statuses'],
    'parsons-honor-retry-after': ['async-js/patterns/timeout-retry-backoff'],
  },
  'llm-features/timeouts-costs': { 'call-model': ['async-js/patterns/timeout-retry-backoff'] },
  'limits-pagination/pagination-clients': { 'quiz-offset-drift': ['fullstack-crud/api-patterns/cursor-over-offset', 'core'] },
  'mapping-environments/dto-mapping': { 'map-charge': ['arrays-objects/data-shaping/rows-to-dto'] },
};

const CORE = {
  'client-design/auth-headers': ['auth-headers'],
  'errors-retries/timeouts-retries': ['create-charge-once'],
  'limits-pagination/pagination-clients': ['crawl-link-pages'],
  'mapping-environments/sandbox-production': ['key-mode'],
  'webhooks/outbound-webhooks': ['deliver-webhook'],
  'llm-features/structured-output': ['validate-triage', 'triage-with-repair'],
  'llm-features/timeouts-costs': ['daily-budget'],
  'llm-features/prompt-injection': ['dispatch-tool-call'],
};

/** Removed: a jitter drill that re-teaches async-js, and the lab's text-mode vocabulary fills (plus its jitter fill). */
const REMOVE = {
  'errors-retries/timeouts-retries': ['jitter-delays'],
  'practice-lab/fill-in': ['fill-lab-429-text', 'fill-lab-replay-text', 'fill-lab-jitter'],
};

// ---------- Stronger tests for mutation survivors ----------

const cases = (fn, name, rows) => ({
  name,
  code: rows.map(([args, expect]) => `assert.deepStrictEqual(mod.${fn}(...${JSON.stringify(args)}), ${JSON.stringify(expect)});`).join('\n'),
});
const BLOCKING = 'let release; const blockingSleep = () => new Promise((r) => { release = r; }); const settle = () => new Promise((r) => setTimeout(r, 20));';
const SIGN = "const { createHmac } = await import('node:crypto'); const sign = (secret, ts, body) => 't=' + ts + ',v1=' + createHmac('sha256', secret).update(ts + '.' + body).digest('hex');";

export const EXTRA_TESTS = {
  'client-design/auth-headers/redact-headers': [t('leaves a frozen input untouched', `
    const h = Object.freeze({ Authorization: 'Bearer secret', Accept: 'a' });
    const out = mod.redactHeaders(h);
    assert.notStrictEqual(out, h);
    assert.equal(out.accept, 'a');
    assert.notEqual(out.authorization, 'Bearer secret');
    assert.deepStrictEqual(h, { Authorization: 'Bearer secret', Accept: 'a' });`)],
  'client-design/auth-headers/with-auth': [t('never writes into the frozen request of the caller', `
    const seen = [];
    const send = mod.withAuth(async (req) => { seen.push(req); return { status: 200, headers: {}, body: '' }; }, async () => 'tok');
    const req = Object.freeze({ method: 'GET', url: '/x', headers: Object.freeze({ accept: 'a' }) });
    await send(req);
    assert.ok(String(seen[0].headers.authorization).includes('tok'));
    assert.deepStrictEqual(req.headers, { accept: 'a' });`)],
  'client-design/auth-headers/refresh-on-401': [t('never writes into the frozen request of the caller', `
    const seen = [];
    const send = mod.createAuthedTransport({ transport: async (req) => { seen.push(req); return { status: 200, headers: {}, body: '' }; }, fetchToken: async () => 'tok' });
    const req = Object.freeze({ method: 'GET', url: '/x', headers: Object.freeze({ accept: 'a' }) });
    await send(req);
    assert.ok(String(seen[0].headers.authorization).includes('tok'));
    assert.deepStrictEqual(req.headers, { accept: 'a' });`)],
  'client-design/transport-seam/client-get': [t('299 is a success, 300 is not', `${FAKE}
    const c = mod.createClient({ baseUrl: 'https://x.test', transport: fakeTransport([res(299, undefined), res(300, undefined)]) });
    assert.equal(await c.get('/a'), null);
    await assert.rejects(c.get('/b'), { message: 'GET /b failed with 300' });`)],
  'client-design/transport-seam/api-client': [t('a 300 is an error', `${FAKE}
    const c = mod.createApiClient({ baseUrl: 'https://x.test', transport: fakeTransport([res(300, { moved: true })]) });
    await assert.rejects(c.get('/a'), (e) => e instanceof mod.ApiError && e.status === 300);
    const ok = mod.createApiClient({ baseUrl: 'https://x.test', transport: fakeTransport([res(299, { fine: true })]) });
    assert.deepStrictEqual(await ok.get('/b'), { fine: true });`)],
  'client-design/transport-seam/send-result': [t('299 is a success, 300 an http failure', `${FAKE}
    assert.deepStrictEqual(await mod.send(fakeTransport([res(299, undefined)]), { method: 'GET', url: '/x' }), { ok: true, status: 299, data: null });
    assert.deepStrictEqual(await mod.send(fakeTransport([res(300, undefined)]), { method: 'GET', url: '/x' }), { ok: false, kind: 'http', status: 300, code: null, message: 'HTTP 300' });`)],
  'errors-retries/error-mapping/classify-failure': [cases('classifyFailure', '200 and 299 are both ok', [
    [[{ method: 'POST', headers: {}, status: 200 }], { retry: false, reason: 'ok' }],
    [[{ method: 'POST', headers: {}, status: 299 }], { retry: false, reason: 'ok' }],
  ])],
  'errors-retries/error-mapping/classify-status': [cases('classifyStatus', '400 is a client error', [[[400], 'client']])],
  'errors-retries/error-mapping/envelope-result': [cases('envelopeResult', '300 is not a success; 500 is retryable', [
    [[{ status: 300, headers: {}, body: '' }], { ok: false, error: 'http_300', retry: false }],
    [[{ status: 299, headers: {}, body: '{"ok":true,"x":1}' }], { ok: true, data: { x: 1 } }],
    [[{ status: 500, headers: {}, body: '' }], { ok: false, error: 'http_500', retry: true }],
  ])],
  'errors-retries/error-mapping/extract-error': [cases('extractError', 'when several shapes are present, the earlier rule wins', [
    [['{"error":{"code":"x","message":"m"},"message":"top"}', 400], { code: 'x', message: 'm' }],
    [['{"error":"invalid_grant","errors":[{"code":"e1","message":"m1"}]}', 400], { code: 'invalid_grant', message: 'invalid_grant' }],
    [['{"errors":[{"code":"e1","detail":"d1"}],"message":"top"}', 422], { code: 'e1', message: 'd1' }],
  ])],
  'errors-retries/error-mapping/map-provider-error': [cases('mapProviderError', 'a 500 is provider-unavailable; a decline code wins over the status', [
    [[{ status: 500 }], { type: 'provider-unavailable', userMessage: 'Payments are temporarily unavailable.' }],
    [[{ status: 401, code: 'card_declined' }], { type: 'payment-declined', userMessage: 'Your card was declined.' }],
  ])],
  'errors-retries/error-mapping/provider-error-class': [t('500 is retryable, 499 is not', `
    assert.equal(new mod.ProviderError(500, null, 'x').retryable, true);
    assert.equal(new mod.ProviderError(499, null, 'x').retryable, false);`)],
  'errors-retries/timeouts-retries/create-charge-once': [
    t('200 and 299 both count as created', `${FAKE}
      for (const status of [200, 299]) assert.deepStrictEqual(await mod.createCharge({ transport: fakeTransport([res(status, { id: 'ch' })]), sleep: async () => {}, newKey: () => 'k' }, { amount: 1 }), { id: 'ch' });`),
    t('waits for sleep() before the next attempt', `${FAKE}\n${BLOCKING}
      const tr = fakeTransport([res(503, {}), res(201, { id: 'z' })]);
      const p = mod.createCharge({ transport: tr, sleep: blockingSleep, newKey: () => 'k' }, { amount: 1 });
      await settle();
      assert.equal(tr.calls.length, 1, 'await sleep before retrying');
      release();
      assert.deepStrictEqual(await p, { id: 'z' });`),
  ],
  'errors-retries/timeouts-retries/resilient-sender': [
    t('adds the key without touching the frozen request of the caller', `${FAKE}
      const tr = fakeTransport([res(200, {})]);
      const req = Object.freeze({ method: 'POST', url: '/x', headers: Object.freeze({ accept: 'a' }), body: '{}' });
      await mod.createResilientSender({ transport: tr, sleep: async () => {}, newKey: () => 'k1' })(req);
      assert.equal(tr.calls[0].headers['idempotency-key'], 'k1');
      assert.deepStrictEqual(req.headers, { accept: 'a' });`),
    t('a Retry-After exactly at maxDelayMs is still honoured', `${FAKE}
      const sleeps = [];
      const send = mod.createResilientSender({ transport: fakeTransport([res(429, null, { 'retry-after': '2' }), res(200, { ok: 1 })]), sleep: async (ms) => { sleeps.push(ms); }, newKey: () => 'k', maxDelayMs: 2000 });
      assert.equal((await send({ method: 'GET', url: '/x', headers: {} })).status, 200);
      assert.deepStrictEqual(sleeps, [2000]);`),
    t('waits for sleep() before the next attempt', `${FAKE}\n${BLOCKING}
      const tr = fakeTransport([res(503, {}), res(200, {})]);
      const p = mod.createResilientSender({ transport: tr, sleep: blockingSleep, newKey: () => 'k' })({ method: 'GET', url: '/x', headers: {} });
      await settle();
      assert.equal(tr.calls.length, 1);
      release();
      assert.equal((await p).status, 200);`),
  ],
  'errors-retries/timeouts-retries/retry-deadline': [t('waits for sleep() before trying again', `${BLOCKING}
    let calls = 0;
    const p = mod.retryWithDeadline(async () => { calls++; if (calls === 1) throw new Error('x'); return 'ok'; }, { deadlineMs: 10000, clock: { now: () => 0 }, sleep: blockingSleep, delays: [100] });
    await settle();
    assert.equal(calls, 1);
    release();
    assert.equal(await p, 'ok');`)],
  'errors-retries/timeouts-retries/retry-loop': [t('waits for sleep() before trying again', `${BLOCKING}
    let calls = 0;
    const p = mod.retry(async () => { calls++; if (calls === 1) throw new Error('x'); return 'ok'; }, { attempts: 3, delays: [100], sleep: blockingSleep });
    await settle();
    assert.equal(calls, 1);
    release();
    assert.equal(await p, 'ok');`)],
  'limits-pagination/pagination-clients/crawl-link-pages': [t('a loop is reported even when it closes on the last allowed page', `${FAKE}
    const tr = async (req) => (req.url.endsWith('/1') ? res(200, [1], { link: '</2>; rel="next"' }) : res(200, [2], { link: '</1>; rel="next"' }));
    await assert.rejects(mod.crawl(tr, 'https://x.test/1', { maxPages: 2 }), { message: 'pagination loop detected' });`)],
  'limits-pagination/pagination-clients/sync-changes': [t('waits for each store write and the cursor save', `
    const log = [];
    const later = (entry) => new Promise((r) => setImmediate(() => { log.push(entry); r(); }));
    const slower = (entry) => new Promise((r) => setImmediate(() => setImmediate(() => { log.push(entry); r(); })));
    const pages = { null: { data: [{ id: 'a', deleted: true }, { id: 'b' }], has_more: true, next_cursor: 'p2' }, p2: { data: [{ id: 'c' }], has_more: false, next_cursor: 'p3' } };
    await mod.syncChanges({ getPage: async (c) => { log.push('page ' + c); return pages[c]; }, store: { upsert: (x) => later('upsert ' + x.id), remove: (id) => slower('remove ' + id) }, saveCursor: (c) => slower('save ' + c) });
    assert.deepStrictEqual(log, ['page null', 'remove a', 'upsert b', 'save p2', 'page p2', 'upsert c', 'save p3']);`)],
  'limits-pagination/rate-limits/rate-aware-transport': [
    t('a wait exactly at maxWaitMs is slept, not refused', `${FAKE}
      const sleeps = [];
      const send = mod.createRateAwareTransport({ transport: fakeTransport([res(429, null, { 'retry-after': '60' }), res(200, { ok: true })]), clock: { now: () => 0 }, sleep: async (ms) => { sleeps.push(ms); }, maxWaitMs: 60000 });
      assert.equal((await send({ method: 'GET', url: '/x' })).status, 200);
      assert.deepStrictEqual(sleeps, [60000]);
      const sleeps2 = [];
      const send2 = mod.createRateAwareTransport({ transport: fakeTransport([res(200, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1060' }), res(200, {})]), clock: { now: () => 1000000 }, sleep: async (ms) => { sleeps2.push(ms); }, maxWaitMs: 60000 });
      await send2({ method: 'GET', url: '/a' });
      assert.equal((await send2({ method: 'GET', url: '/b' })).status, 200, 'a reset exactly maxWaitMs away is waited for');
      assert.deepStrictEqual(sleeps2, [60000]);`),
    t('waits for each sleep before sending again', `${FAKE}\n${BLOCKING}
      const tr = fakeTransport([res(429, null, { 'retry-after': '1' }), res(200, { ok: true })]);
      const p = mod.createRateAwareTransport({ transport: tr, clock: { now: () => 0 }, sleep: blockingSleep })({ method: 'GET', url: '/x' });
      await settle();
      assert.equal(tr.calls.length, 1);
      release();
      assert.equal((await p).status, 200);
      const tr2 = fakeTransport([res(200, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1010' }), res(200, {})]);
      const send2 = mod.createRateAwareTransport({ transport: tr2, clock: { now: () => 1000000 }, sleep: blockingSleep });
      await send2({ method: 'GET', url: '/a' });
      const p2 = send2({ method: 'GET', url: '/b' });
      await settle();
      assert.equal(tr2.calls.length, 1, 'wait for the reset before the next request');
      release();
      await p2;
      assert.equal(tr2.calls.length, 2);`),
  ],
  'limits-pagination/rate-limits/throttle': [
    t('no sleep when the interval has already passed; a 1 ms wait is still a wait', `${CLOCK}
      const clock = makeClock(0);
      const run = mod.createThrottle({ minIntervalMs: 250, clock, sleep: clock.sleep });
      await run(() => 'a');
      clock.advance(250);
      await run(() => 'b');
      assert.deepStrictEqual(clock.sleeps, []);
      clock.advance(249);
      await run(() => 'c');
      assert.deepStrictEqual(clock.sleeps, [1]);`),
    t('the second call waits for the sleep to finish', `${BLOCKING}
      const started = [];
      const run = mod.createThrottle({ minIntervalMs: 100, clock: { now: () => 0 }, sleep: blockingSleep });
      const p1 = run(() => started.push('a'));
      const p2 = run(() => started.push('b'));
      await settle();
      assert.deepStrictEqual(started, ['a']);
      release();
      await Promise.all([p1, p2]);
      assert.deepStrictEqual(started, ['a', 'b']);`),
  ],
  'limits-pagination/rate-limits/token-bucket': [t('exactly one refilled token can be taken', `${CLOCK}
    const clock = makeClock(0);
    const b = mod.createTokenBucket({ capacity: 1, refillPerSec: 2, clock });
    assert.equal(b.tryTake(), true);
    assert.equal(b.tryTake(), false);
    clock.advance(500);
    assert.equal(b.tryTake(), true);`)],
  'limits-pagination/rate-limits/wait-before-next': [cases('waitBeforeNext', 'one request left means no wait', [[[{ remaining: 1, resetAt: 9000 }, 1000], 0]])],
  'mapping-environments/sandbox-production/check-base-url': [cases('checkBaseUrl', 'plain http is reported before the sandbox rule', [[['http://sandbox.pay.example', 'production'], 'https required']])],
  'mapping-environments/sandbox-production/describe-config': [t('a 12-character key is shown masked; 11 characters is hidden', `
    const base = { appEnv: 'test', mode: 'test', webhookSecret: 'x', baseUrl: 'u' };
    assert.equal(mod.describeConfig({ ...base, apiKey: 'sk_test_abcd' }).apiKey, 'sk_test_...abcd');
    assert.equal(mod.describeConfig({ ...base, apiKey: 'sk_test_abc' }).apiKey, '***');`)],
  'mapping-environments/sandbox-production/payments-client': [t('one cent is a valid amount', `${FAKE}
    let calls = 0;
    const c = mod.createPaymentsClient({ config: { baseUrl: 'https://api.pay.test', apiKey: 'sk_test_x', mode: 'test' }, transport: async () => { calls++; return res(500, {}); }, newKey: () => 'k' });
    await c.createCharge({ amountCents: 1, currency: 'USD', customerId: 'cus', orderId: 'o' }).catch((e) => assert.notEqual(e.message, 'invalid amount'));
    assert.ok(calls >= 1, 'the transport is called for 1 cent');`),
    t('a 299 response counts as success', `${FAKE}
    const c = mod.createPaymentsClient({ config: { baseUrl: 'https://api.pay.test', apiKey: 'sk_test_x', mode: 'test' }, transport: async () => res(299, { id: 'ch_1', livemode: false, amount: 5, currency: 'usd', status: 'succeeded' }), newKey: () => 'k' });
    await c.getCharge('ch_1');`)],
  'webhooks/signatures/parse-signature-header': [cases('parseSignatureHeader', 'pieces without "=" are ignored', [[['t=1760000000,tt,v1=abc'], { timestamp: 1760000000, signatures: ['abc'] }]])],
  'webhooks/outbound-webhooks/deliver-webhook': [t('200 is delivered; 300 is a redirect', `const clock = { now: () => 1760000000123 };
    const endpoint = Object.freeze({ url: 'https://h.example/', host: 'h.example', ip: '203.0.113.1', failures: 0, disabled: false });
    assert.equal((await mod.deliverWebhook(endpoint, { id: 'e' }, { secret: 's', transport: async () => ({ status: 200 }), clock })).delivered, true);
    assert.equal((await mod.deliverWebhook(endpoint, { id: 'e' }, { secret: 's', transport: async () => ({ status: 300 }), clock })).reason, 'redirect');`)],
  'webhooks/outbound-webhooks/pin-webhook-target': [t('credentials are reported before a bad port', `
    assert.deepStrictEqual(await mod.pinTarget('https://u:p@h.example:8443/', async () => ['203.0.113.7']), { ok: false, error: 'credentials in url' });`)],
  'webhooks/replay-processing/webhook-endpoint': [t('a bad signature is reported before staleness', `
    const r = await mod.handleWebhook({ headers: { 'webhook-signature': 't=1,v1=' + 'ab'.repeat(32) }, rawBody: '{"id":"e"}' }, { secret: 's', clock: { now: () => 1760000000000 }, seen: new Set(), enqueue: async () => {} });
    assert.deepStrictEqual(r, { status: 400, body: { error: 'bad-signature' } });
    ${SIGN}
    const body = '{"id":"evt_9"}';
    const ok = await mod.handleWebhook({ headers: { 'webhook-signature': sign('s', 1760000000, body).replace(',v1=', ',tt,v1=') }, rawBody: body }, { secret: 's', clock: { now: () => 1760000000000 }, seen: new Set(), enqueue: async () => {} });
    assert.deepStrictEqual(ok, { status: 200, body: { received: true } }, 'pieces without "=" are ignored');`)],
  'webhooks/replay-processing/webhook-receiver': [t('a delivery exactly toleranceSec old is accepted', `${SIGN}
    const body = JSON.stringify({ id: 'evt_1', type: 'x' });
    const r = mod.createWebhookReceiver({ secret: 'whsec', clock: { now: () => 1760000300000 }, handlers: {} });
    assert.equal(r.receive({ headers: { 'webhook-signature': sign('whsec', 1760000000, body) }, rawBody: body }).status, 200);
    assert.equal(r.receive({ headers: { 'webhook-signature': sign('whsec', 1759999999, JSON.stringify({ id: 'evt_2' })) }, rawBody: JSON.stringify({ id: 'evt_2' }) }).status, 400);`)],
};

/** Adds explain-backs and new items, wraps retrievals, marks core picks and removes cut items (mutates). */
export function applyCoreShape(course) {
  const used = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    if (REMOVE[key]) {
      for (const slug of REMOVE[key]) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`api-integrations: no exercise ${key}/${slug} to remove`);
      l.exercises = l.exercises.filter((e) => !REMOVE[key].includes(e.id));
    }
    if (ADDED[key]) l.exercises = [...l.exercises, ...ADDED[key]];
    if (EXPLAIN_BACKS[key]) l.exercises = [...l.exercises, EXPLAIN_BACKS[key]];
    for (const slug of CORE[key] ?? []) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex) throw new Error(`api-integrations: no exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${key}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra]; used.add(`${key}/${ex.id}`); }
    }
    const wraps = RETRIEVE[key];
    if (wraps) {
      for (const slug of Object.keys(wraps)) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`api-integrations: no exercise ${key}/${slug} to wrap`);
      l.exercises = l.exercises.map((e) => {
        if (!wraps[e.id]) return e;
        const [idea, tier] = wraps[e.id];
        return retrieve(idea, tier ? { ...e, tier } : e);
      });
    }
    if (OPENERS[key]) l.exercises = [...OPENERS[key], ...l.exercises];
    if (wraps || OPENERS[key]) l.exercises = [...l.exercises.filter((e) => e.retrieves), ...l.exercises.filter((e) => !e.retrieves)];
  }
  const unused = Object.keys(EXTRA_TESTS).filter((k) => !used.has(k));
  if (unused.length) throw new Error(`api-integrations: EXTRA_TESTS for unknown exercises: ${unused.join(', ')}`);
  return course;
}
