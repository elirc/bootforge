import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';

// Systems view lesson (wave 5): HTTP semantics as they behave in CDNs, proxies and gateways.
// Every "system" here is a plain-JS simulation: a CDN is an object holding a Map,
// a gateway is a routing function, an origin is a function returning { status, headers, body }.

const SD = 'system-design';

export default lesson(
  'systems-view',
  'Systems view: HTTP & REST at scale',
  `
## The same protocol, with more machines in the middle

On your laptop, a request goes from one client to one server. In production the same request usually passes through several intermediaries before it reaches your code:

    browser -> CDN edge -> load balancer / API gateway -> service instance -> database

Every one of those boxes **reads the HTTP you write**. None of them knows your business logic. They only know methods, status codes and headers, which is exactly what this course drilled. That is why HTTP semantics are a system design topic.

- **CDN edges** decide what to cache from \`Cache-Control\`. In *Headers & Content* you wrote \`parseCacheControl(value)\` (turns \`'max-age=60, no-cache'\` into \`{ 'max-age': 60, 'no-cache': true }\`) and \`maxAgeOf(headers)\`. A CDN runs that same parsing on every response. \`private\` means "browser only, never a shared cache", \`no-store\` means "nobody stores this", and \`s-maxage\` overrides \`max-age\` for shared caches only.
- **Proxies and load balancers retry.** When a connection to an upstream dies mid-request, the proxy cannot know whether the server acted. In *Methods & Semantics* you learned which methods are idempotent (GET, HEAD, OPTIONS, PUT, DELETE), and in the idempotency challenge you built \`createIdempotencyLayer\`, which replays stored responses for a repeated \`Idempotency-Key\`. That pair of ideas is precisely the rule a proxy needs: retry idempotent requests freely, and retry a POST only when it carries a key.
- **Clients back off.** \`shouldRetry(code)\` from *Status Codes* said 429, 502, 503 and 504 are worth retrying. At scale, *when* you retry matters as much: thousands of clients retrying instantly turn a blip into an outage, so retries wait exponentially longer and honour \`Retry-After\`.
- **API gateways route by URL.** The \`URL\` and \`URLSearchParams\` work from *URLs & Query Strings* is how a gateway picks a backend service from a path prefix and how a CDN builds a cache key that ignores tracking parameters.

All of the systems in this lesson are **simulations in plain JavaScript**: a CDN is an object holding a Map, an origin is a function, and time comes from an injected clock. Real CDNs add many more rules (Vary, revalidation, stale-if-error), but the decisions you code here are the core of what they do.

### Worked example: should the edge store this response?

\`\`\`js
function edgeTtl(method, status, headers) {
  if (method !== 'GET') return 0;                       // 1
  if (status !== 200) return 0;                         // 2
  const cc = parseCacheControl(headers['cache-control'] ?? '');  // 3
  if (cc.private || cc['no-store']) return 0;           // 4
  return cc['s-maxage'] ?? cc['max-age'] ?? 0;          // 5
}

edgeTtl('GET', 200, { 'cache-control': 'public, max-age=60, s-maxage=600' }); // 600
edgeTtl('GET', 200, { 'cache-control': 'private, max-age=60' });              // 0
\`\`\`

Line 1: only safe reads are cached; a POST response is never reused for someone else. Line 2: this edge only caches plain successes. Line 3 reuses the parser you already wrote. Line 4 is the line that prevents a privacy incident: a \`/me\` response marked \`private\` must never be served to a second user from a shared cache. Line 5: \`s-maxage\` is the shared-cache lifetime and wins when present. The browser still uses \`max-age\`.

### Common mistakes

- Marking personalised responses \`public\` (or forgetting \`private\`). The CDN then serves one user's account page to everyone.
- Building cache keys from the raw URL. \`?a=1&b=2\` and \`?b=2&a=1\` become two entries, and every \`utm_source\` variant becomes its own cache miss.
- Letting a gateway retry every failed request, including POSTs without an idempotency key. That is how a customer gets charged twice.
- Retrying immediately and forever. Without backoff and a cap, retries multiply load on a server that is already struggling.
`,
  [
    quiz({
      slug: 'quiz-cdn-private',
      prompt: '`GET /me` returns the user\'s profile with `Cache-Control: private, max-age=60`. What may a CDN edge (a shared cache) do with it?',
      options: [
        'Cache it for 60 seconds and serve it to anyone requesting `/me`',
        'Pass it through without storing it; only the user\'s own browser may cache it for 60 seconds',
        'Cache it, but only for users in the same region',
        'Reject the response entirely, because a response marked private is never allowed to carry max-age',
      ],
      answer: 1,
      skills: [SD, 'caching'],
      hints: ['Who is the "private" cache, and who is the shared one?'],
      explanation:
        '`private` restricts storage to a single-user cache, which means the browser. A CDN is shared by every visitor, so storing the response would leak one person\'s profile to the next person who asks for `/me`. `max-age=60` still applies inside the browser. This is the same directive parsing you did in `parseCacheControl`, now deciding who can see whose data.',
    }),
    quiz({
      slug: 'quiz-proxy-retry',
      prompt:
        'A load balancer forwards a request to an instance, and the connection drops before any response arrives. The instance may or may not have done the work. Which request is safe for the load balancer to retry automatically on another instance?',
      options: [
        '`POST /payments` with no Idempotency-Key',
        '`PUT /users/7/email` with the full new value',
        '`PATCH /counters/9` with body `{ "increment": 1 }`',
        'None of them; proxies must never retry',
      ],
      answer: 1,
      skills: [SD, 'idempotency'],
      hints: ['Ask what happens if the request runs twice.', 'Methods & Semantics: which of these methods are idempotent?'],
      explanation:
        'PUT replaces a resource with a full value, so running it twice leaves the same state as running it once. The POST could charge twice, and this PATCH increments, so a second run changes the result. This is the `isIdempotent` table from Methods & Semantics applied by a machine. A POST becomes safe to retry only with an Idempotency-Key and a server-side layer like the `createIdempotencyLayer` you built.',
    }),
    quiz({
      slug: 'quiz-s-maxage',
      prompt: 'A response carries `Cache-Control: public, max-age=30, s-maxage=600`. How long may the CDN and the browser each keep it?',
      options: [
        'Both 30 seconds',
        'Both 600 seconds',
        'CDN 600 seconds, browser 30 seconds',
        'CDN 30 seconds, browser 600 seconds',
      ],
      answer: 2,
      skills: [SD, 'caching'],
      hints: ['The "s" in s-maxage stands for shared.'],
      explanation:
        '`s-maxage` applies only to shared caches and overrides `max-age` there. Browsers ignore it. The pattern lets you cache aggressively at the edge, where you can purge entries when content changes, while keeping browser copies short, because you cannot purge a user\'s browser.',
    }),
    quiz({
      slug: 'quiz-retry-storm',
      prompt:
        'An API has a 20-second hiccup. Each of 50,000 clients retries a failed call immediately, up to 5 times. What is the most important change?',
      options: [
        'Retry 10 times instead of 5 so more calls eventually succeed',
        'Wait between retries with exponential backoff, a cap and random jitter, and honour `Retry-After` when the server sends one',
        'Switch every endpoint from GET to POST',
        'Return 200 with an error body so clients stop retrying',
      ],
      answer: 1,
      skills: [SD, 'reliability'],
      hints: ['Count the requests per second that land on the recovering server.'],
      explanation:
        'Immediate retries multiply traffic by up to 6x exactly when the server is weakest, a "retry storm" that can keep it down after the original fault is gone. Exponential backoff spreads retries over time, the cap bounds the wait, and jitter stops every client retrying in lockstep. `Retry-After` on 429 and 503 lets the server say when to come back. `shouldRetry` from Status Codes decides *whether* to retry; backoff decides *when*.',
    }),
    outputEx({
      slug: 'output-cache-key-collapse',
      code: code`
        function keyOf(u) {
          const url = new URL(u);
          url.searchParams.delete('utm_source');
          url.searchParams.sort();
          return url.pathname + url.search;
        }
        console.log(keyOf('https://cdn.shop.io/p?b=2&a=1'));
        console.log(keyOf('https://cdn.shop.io/p?a=1&b=2&utm_source=mail'));
        console.log(keyOf('https://cdn.shop.io/p?utm_source=ad'));
      `,
      skills: [SD, 'caching'],
      hints: ['`sort()` orders parameters by name; `search` is empty when no parameters remain.'],
      explanation:
        'The first two URLs collapse to the same key `/p?a=1&b=2`, so they share one cache entry instead of two. The third has only a tracking parameter, so after deleting it `search` is the empty string and the key is just `/p`. Normalising keys like this is one of the cheapest ways to raise a CDN hit rate.',
    }),
    outputEx({
      slug: 'output-backoff-schedule',
      code: code`
        const delays = [];
        for (let attempt = 0; attempt < 5; attempt++) {
          delays.push(Math.min(1000, 100 * 2 ** attempt));
        }
        console.log(delays.join(' '));
        console.log(delays.reduce((a, b) => a + b, 0));
      `,
      skills: [SD, 'reliability'],
      hints: ['100, 200, 400, ... and nothing above the 1000 cap.'],
      explanation:
        'The raw schedule doubles: 100, 200, 400, 800, 1600. The cap clips the last one to 1000, so the line is `100 200 400 800 1000` and the total wait is 2500 ms. Without the cap the fifth retry would wait 1.6 s and a tenth would wait 51 s, which is why real clients always cap backoff.',
    }),
    outputEx({
      slug: 'output-proxy-retry-table',
      code: code`
        const IDEMPOTENT = ['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE'];
        const requests = [
          { method: 'GET', key: undefined },
          { method: 'POST', key: undefined },
          { method: 'POST', key: 'k-91' },
          { method: 'patch', key: undefined },
          { method: 'delete', key: undefined },
        ];
        for (const r of requests) {
          const ok = IDEMPOTENT.includes(r.method.toUpperCase()) || Boolean(r.key);
          console.log(r.method.toUpperCase() + (r.key ? '+key' : '') + ': ' + (ok ? 'retry' : 'fail fast'));
        }
      `,
      skills: [SD, 'idempotency'],
      hints: ['Uppercase the method first, then check the idempotent list or the key.'],
      explanation:
        'GET and DELETE are idempotent, so the proxy retries them. A bare POST and a PATCH are not, so the proxy fails fast and lets the client decide. A POST with an idempotency key is retried, because the server-side layer will replay the first response rather than run the handler again.',
    }),
    fnEx({
      slug: 'is-cdn-cacheable',
      title: 'May the edge store it?',
      prompt:
        'A CDN edge (simulated) must decide whether to store an origin response. Export `isCdnCacheable(method, status, headers)` returning `true` only when ALL of these hold:\n\n- the method is `GET` or `HEAD` (any casing);\n- the status is 200, 301 or 404;\n- `headers[\'cache-control\']` exists (this edge only caches when the origin opted in), and it does NOT contain the `private` or `no-store` directive.\n\nDirectives are comma-separated with optional spaces, as in the `parseCacheControl` exercise from Headers & Content. Match whole directive names, so `no-store` is found in `\'public, no-store\'`.',
      fn: 'isCdnCacheable',
      cases: [
        { args: ['GET', 200, { 'cache-control': 'public, max-age=60' }], expect: true },
        { args: ['get', 404, { 'cache-control': 'max-age=30' }], expect: true },
        { args: ['GET', 200, { 'cache-control': 'private, max-age=60' }], expect: false },
        { args: ['GET', 200, { 'cache-control': 'public, no-store' }], expect: false },
        { args: ['POST', 200, { 'cache-control': 'public, max-age=60' }], expect: false },
        { args: ['GET', 500, { 'cache-control': 'public, max-age=60' }], expect: false },
        { args: ['GET', 200, {}], expect: false },
      ],
      starter: 'export function isCdnCacheable(method, status, headers) {\n  // your code here\n}\n',
      solution: code`
        export function isCdnCacheable(method, status, headers) {
          if (!['GET', 'HEAD'].includes(method.toUpperCase())) return false;
          if (![200, 301, 404].includes(status)) return false;
          const value = headers['cache-control'];
          if (typeof value !== 'string') return false;
          const names = value.split(',').map((d) => d.trim().split('=')[0].toLowerCase());
          return !names.includes('private') && !names.includes('no-store');
        }
      `,
      skills: [SD, 'caching'],
      hints: [
        'Three gates: method, status, header. Return false as soon as one fails.',
        'Split the header on commas, trim, and keep the part before any `=` to get directive names.',
      ],
      explanation:
        'A shared cache must be conservative: storing something it should not leaks data or serves errors to everyone. Checking whole directive names (not `includes` on the raw string) avoids surprises with values that merely contain the text. Requiring an explicit header means the origin, which knows the data, decides what is cacheable.',
    }),
    fnEx({
      slug: 'shared-ttl',
      title: 'Shared-cache lifetime',
      prompt:
        'Export `sharedTtl(headers)` returning how many seconds a SHARED cache (a CDN) may keep a response, using the lowercase `cache-control` header:\n\n- `private` or `no-store` present → `0`;\n- `s-maxage=N` present → `N` (it overrides `max-age` for shared caches);\n- otherwise `max-age=N` → `N`;\n- no header or no lifetime directive → `0`.\n\nThis is `maxAgeOf(headers)` from Headers & Content, extended with the shared-cache rules.',
      fn: 'sharedTtl',
      cases: [
        { args: [{ 'cache-control': 'public, max-age=60' }], expect: 60 },
        { args: [{ 'cache-control': 'max-age=60, s-maxage=600' }], expect: 600 },
        { args: [{ 'cache-control': 's-maxage=120' }], expect: 120 },
        { args: [{ 'cache-control': 'private, max-age=60' }], expect: 0 },
        { args: [{ 'cache-control': 'no-store, s-maxage=60' }], expect: 0 },
        { args: [{ 'cache-control': 'public' }], expect: 0 },
        { args: [{}], expect: 0 },
      ],
      starter: 'export function sharedTtl(headers) {\n  // your code here\n}\n',
      solution: code`
        export function sharedTtl(headers) {
          const value = headers['cache-control'];
          if (typeof value !== 'string') return 0;
          const cc = {};
          for (const part of value.split(',')) {
            const [name, raw] = part.trim().split('=');
            if (name) cc[name.toLowerCase()] = raw === undefined ? true : Number(raw);
          }
          if (cc.private || cc['no-store']) return 0;
          return cc['s-maxage'] ?? cc['max-age'] ?? 0;
        }
      `,
      skills: [SD, 'caching'],
      hints: [
        'Parse into an object first, exactly like parseCacheControl.',
        'Check the "never store" directives before looking at lifetimes; then `cc[\'s-maxage\'] ?? cc[\'max-age\'] ?? 0`.',
      ],
      explanation:
        'Parsing once into an object turns the rules into readable lookups. Order matters: the privacy directives are checked first, because `no-store, s-maxage=60` must still mean "do not store". The `??` chain encodes precedence: the shared-cache lifetime wins, the general one is the fallback, and zero means "do not cache".',
    }),
    fnEx({
      slug: 'edge-cache-key',
      title: 'Normalised cache key',
      prompt:
        'Export `edgeCacheKey(urlString, ignored)` that builds a CDN cache key: the URL\'s pathname, plus `?` and the query string when any parameters remain. Drop parameters whose NAME is in the `ignored` array (tracking parameters such as `utm_source`), and sort the remaining ones by name so parameter order does not create duplicate entries. Use `URL` / `URLSearchParams` from URLs & Query Strings (`searchParams.sort()` sorts by name).',
      fn: 'edgeCacheKey',
      cases: [
        { args: ['https://cdn.x.io/products?page=2&color=red', []], expect: '/products?color=red&page=2' },
        { args: ['https://cdn.x.io/products?utm_source=mail&page=2', ['utm_source']], expect: '/products?page=2' },
        { args: ['https://cdn.x.io/a?utm_source=x&utm_campaign=y', ['utm_source', 'utm_campaign']], expect: '/a' },
        { args: ['https://cdn.x.io/s?q=coffee+mug&b=1', []], expect: '/s?b=1&q=coffee+mug' },
        { args: ['https://cdn.x.io/', []], expect: '/' },
      ],
      starter: 'export function edgeCacheKey(urlString, ignored) {\n  // your code here\n}\n',
      solution: code`
        export function edgeCacheKey(urlString, ignored) {
          const url = new URL(urlString);
          const kept = new URLSearchParams();
          for (const [name, value] of url.searchParams) {
            if (!ignored.includes(name)) kept.append(name, value);
          }
          kept.sort();
          const query = kept.toString();
          return url.pathname + (query ? '?' + query : '');
        }
      `,
      skills: [SD, 'caching'],
      hints: [
        'Copy the parameters you keep into a fresh URLSearchParams.',
        'Call `sort()`, then `toString()`; only add `?` when the result is non-empty.',
      ],
      explanation:
        'Cache keys decide hit rate. Two URLs that mean the same thing must map to one key, or the CDN stores duplicates and the origin sees needless misses. Dropping tracking parameters and sorting are the two most common normalisations. Starting from `URLSearchParams` also keeps encoding consistent (`coffee+mug`).',
    }),
    fnEx({
      slug: 'entry-age',
      title: 'Age and freshness of a cached entry',
      prompt:
        'A simulated cache stores entries as `{ storedAt, ttl }`, where `storedAt` is a millisecond timestamp from an injected clock and `ttl` is in seconds. Export `entryAge(entry, nowMs)` returning `{ ageSeconds, fresh }`: `ageSeconds` is the whole number of seconds since storage (round down), and `fresh` is `true` while the elapsed time in ms is strictly less than `ttl * 1000`. (CDNs send this age to clients in the `Age` header.)',
      fn: 'entryAge',
      cases: [
        { args: [{ storedAt: 1000, ttl: 60 }, 31500], expect: { ageSeconds: 30, fresh: true } },
        { args: [{ storedAt: 0, ttl: 10 }, 10000], expect: { ageSeconds: 10, fresh: false } },
        { args: [{ storedAt: 5000, ttl: 1 }, 5999], expect: { ageSeconds: 0, fresh: true } },
        { args: [{ storedAt: 0, ttl: 0 }, 0], expect: { ageSeconds: 0, fresh: false } },
      ],
      starter: 'export function entryAge(entry, nowMs) {\n  // your code here\n}\n',
      solution: code`
        export function entryAge(entry, nowMs) {
          const elapsed = nowMs - entry.storedAt;
          return { ageSeconds: Math.floor(elapsed / 1000), fresh: elapsed < entry.ttl * 1000 };
        }
      `,
      skills: [SD, 'caching'],
      hints: ['Compute elapsed ms once; derive both fields from it.', 'Compare in milliseconds so 5999 ms with ttl 1 s is still fresh.'],
      explanation:
        'Freshness is a comparison against the lifetime, done in one unit to avoid rounding bugs: comparing whole seconds would call the 5999 ms entry stale a millisecond early or late depending on rounding. Passing `nowMs` in, rather than reading a real clock, is what makes cache logic testable.',
    }),
    fnEx({
      slug: 'proxy-may-retry',
      title: 'Can the proxy retry this?',
      prompt:
        'Export `proxyMayRetry(req)` for a simulated load balancer whose upstream connection dropped mid-request. `req` is `{ method, headers }` with lowercase header names. Return `true` when the method is idempotent (GET, HEAD, OPTIONS, PUT, DELETE, any casing, the `isIdempotent` contract from Methods & Semantics) OR when `headers[\'idempotency-key\']` is a non-empty string (the server replays the first response, as in your `createIdempotencyLayer`). Otherwise `false`.',
      fn: 'proxyMayRetry',
      cases: [
        { args: [{ method: 'GET', headers: {} }], expect: true },
        { args: [{ method: 'delete', headers: {} }], expect: true },
        { args: [{ method: 'POST', headers: {} }], expect: false },
        { args: [{ method: 'POST', headers: { 'idempotency-key': 'pay-123' } }], expect: true },
        { args: [{ method: 'PATCH', headers: { 'idempotency-key': '' } }], expect: false },
        { args: [{ method: 'PUT', headers: {} }], expect: true },
      ],
      starter: 'export function proxyMayRetry(req) {\n  // your code here\n}\n',
      solution: code`
        const IDEMPOTENT = ['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE'];
        export function proxyMayRetry(req) {
          if (IDEMPOTENT.includes(req.method.toUpperCase())) return true;
          const key = req.headers['idempotency-key'];
          return typeof key === 'string' && key.length > 0;
        }
      `,
      skills: [SD, 'idempotency'],
      hints: ['Two independent reasons a retry is safe: the method, or a key.', 'An empty string is not a usable key.'],
      explanation:
        'A proxy that sees a dropped connection cannot tell whether the upstream acted. Retrying is safe only when doing the work twice cannot change the outcome: either the method guarantees it, or the server deduplicates by key. Everything else fails fast so the client, which knows the context, decides.',
    }),
    fnEx({
      slug: 'backoff-delays',
      title: 'Capped exponential backoff',
      prompt:
        'Export `backoffDelays(attempts, baseMs, capMs)` returning an array of `attempts` delays in ms, where delay `i` (starting at 0) is `baseMs * 2 ** i`, but never more than `capMs`. `backoffDelays(4, 100, 500)` → `[100, 200, 400, 500]`. (Real clients also add random jitter; this version stays deterministic so it can be tested.)',
      fn: 'backoffDelays',
      cases: [
        { args: [4, 100, 500], expect: [100, 200, 400, 500] },
        { args: [3, 50, 10000], expect: [50, 100, 200] },
        { args: [0, 100, 1000], expect: [] },
        { args: [5, 300, 1000], expect: [300, 600, 1000, 1000, 1000] },
      ],
      starter: 'export function backoffDelays(attempts, baseMs, capMs) {\n  // your code here\n}\n',
      solution: code`
        export function backoffDelays(attempts, baseMs, capMs) {
          const out = [];
          for (let i = 0; i < attempts; i++) out.push(Math.min(capMs, baseMs * 2 ** i));
          return out;
        }
      `,
      skills: [SD, 'reliability'],
      hints: ['A loop from 0 to attempts - 1.', '`Math.min(capMs, baseMs * 2 ** i)`.'],
      explanation:
        'Doubling the wait quickly spreads retries out, and the cap stops waits growing without bound. This pairs with `shouldRetry(code)` from Status Codes: that function decides whether a failure is worth another attempt, this one decides how long to wait before it.',
    }),
    fnEx({
      slug: 'retry-after-ms',
      title: 'Honour Retry-After',
      prompt:
        'A 429 or 503 response may carry `Retry-After: <seconds>`. Export `retryAfterMs(headers)` (lowercase keys) returning the wait in milliseconds when `headers[\'retry-after\']` is a string of digits only, such as `\'120\'` → `120000`. Return `null` when the header is missing, negative, or not plain digits. (The HTTP-date form also exists; treat it as `null` here.)',
      fn: 'retryAfterMs',
      cases: [
        { args: [{ 'retry-after': '120' }], expect: 120000 },
        { args: [{ 'retry-after': '0' }], expect: 0 },
        { args: [{}], expect: null },
        { args: [{ 'retry-after': 'soon' }], expect: null },
        { args: [{ 'retry-after': '-5' }], expect: null },
        { args: [{ 'retry-after': 'Wed, 21 Oct 2026 07:28:00 GMT' }], expect: null },
      ],
      starter: 'export function retryAfterMs(headers) {\n  // your code here\n}\n',
      solution: code`
        export function retryAfterMs(headers) {
          const value = headers['retry-after'];
          if (typeof value !== 'string' || !/^\\d+$/.test(value)) return null;
          return Number(value) * 1000;
        }
      `,
      skills: [SD, 'reliability'],
      hints: ['A `/^\\d+$/` test rejects signs, words and dates in one go.', 'Multiply seconds by 1000.'],
      explanation:
        'When the server tells clients when to come back, a well-behaved client listens instead of using its own schedule. Validating strictly (digits only) means a malformed header falls back to normal backoff instead of producing `NaN` delays or negative waits.',
    }),
    fnEx({
      slug: 'match-gateway-route',
      title: 'API gateway routing',
      prompt:
        'A simulated API gateway sends each request to a backend service by path prefix. Export `matchGatewayRoute(routes, path)` where `routes` is an array of `{ prefix, service }`. A route matches when `path === prefix` or `path` starts with `prefix + \'/\'`. Choose the matching route with the LONGEST prefix and return `{ service, upstreamPath }`, where `upstreamPath` is the path with the prefix removed (or `\'/\'` when nothing remains). Return `null` when nothing matches.',
      fn: 'matchGatewayRoute',
      cases: [
        { args: [[{ prefix: '/api', service: 'monolith' }, { prefix: '/api/orders', service: 'orders' }], '/api/orders/42'], expect: { service: 'orders', upstreamPath: '/42' } },
        { args: [[{ prefix: '/api', service: 'monolith' }, { prefix: '/api/orders', service: 'orders' }], '/api/orders'], expect: { service: 'orders', upstreamPath: '/' } },
        { args: [[{ prefix: '/api', service: 'monolith' }, { prefix: '/api/orders', service: 'orders' }], '/api/ordersx'], expect: { service: 'monolith', upstreamPath: '/ordersx' } },
        { args: [[{ prefix: '/api/orders', service: 'orders' }, { prefix: '/api', service: 'monolith' }], '/api/users/1'], expect: { service: 'monolith', upstreamPath: '/users/1' } },
        { args: [[{ prefix: '/api', service: 'monolith' }], '/health'], expect: null },
      ],
      starter: 'export function matchGatewayRoute(routes, path) {\n  // your code here\n}\n',
      solution: code`
        export function matchGatewayRoute(routes, path) {
          let best = null;
          for (const r of routes) {
            const hit = path === r.prefix || path.startsWith(r.prefix + '/');
            if (hit && (!best || r.prefix.length > best.prefix.length)) best = r;
          }
          if (!best) return null;
          return { service: best.service, upstreamPath: path.slice(best.prefix.length) || '/' };
        }
      `,
      skills: [SD, 'http-semantics'],
      hints: [
        'Check the boundary: `/api/ordersx` must not match the `/api/orders` prefix.',
        'Keep the best match seen so far; replace it when a longer prefix matches.',
      ],
      explanation:
        'Longest-prefix matching is how gateways carve a monolith into services gradually: add `/api/orders` pointing at the new service and everything else keeps going to the monolith. The `prefix + \'/\'` boundary check prevents a classic bug where `/api/ordersx` is sent to the orders service. Stripping the prefix lets the service keep its own simple routes.',
    }),
    fnEx({
      slug: 'strip-hop-headers',
      title: 'Strip hop-by-hop headers',
      prompt:
        'Proxies must not forward "hop-by-hop" headers, which describe a single connection. Export `stripHopHeaders(headers)` (lowercase keys) returning a NEW object without: `connection`, `keep-alive`, `transfer-encoding`, `upgrade`, `te`, `trailer`, `proxy-authorization`, `proxy-authenticate`, AND any header named in the `connection` header\'s comma-separated list (trim and lowercase each name). Do not modify the input.',
      fn: 'stripHopHeaders',
      cases: [
        { args: [{ host: 'api.x.io', connection: 'keep-alive', 'keep-alive': 'timeout=5', accept: 'application/json' }], expect: { host: 'api.x.io', accept: 'application/json' } },
        { args: [{ connection: 'X-Debug, x-trace', 'x-debug': '1', 'x-trace': 'abc', 'x-request-id': 'r1' }], expect: { 'x-request-id': 'r1' } },
        { args: [{ 'proxy-authorization': 'Basic abc', authorization: 'Bearer t' }], expect: { authorization: 'Bearer t' } },
        { args: [{}], expect: {} },
      ],
      starter: 'export function stripHopHeaders(headers) {\n  // your code here\n}\n',
      solution: code`
        const HOP = ['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'te', 'trailer', 'proxy-authorization', 'proxy-authenticate'];
        export function stripHopHeaders(headers) {
          const listed = (headers.connection ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
          const drop = new Set([...HOP, ...listed]);
          const out = {};
          for (const [name, value] of Object.entries(headers)) {
            if (!drop.has(name)) out[name] = value;
          }
          return out;
        }
      `,
      skills: [SD, 'http-semantics'],
      hints: ['Build one Set of names to drop: the fixed list plus the names from `connection`.', 'Copy every other entry into a new object.'],
      explanation:
        'End-to-end headers (Authorization, Accept, X-Request-Id) travel the whole path; hop-by-hop headers belong to one connection and are consumed by the next box. Forwarding them causes subtle bugs, such as a proxy\'s own credentials leaking upstream through `proxy-authorization`. Building a new object keeps the incoming request intact for logging.',
    }),
    fnEx({
      slug: 'conditional-status',
      title: 'Conditional GET at the edge',
      prompt:
        'A client that already has a copy sends `If-None-Match` with the ETag(s) it holds. Export `conditionalStatus(reqHeaders, etag)` returning `304` when `reqHeaders[\'if-none-match\']` is `\'*\'` or its comma-separated list (trim each item) contains `etag` exactly; otherwise `200`.',
      fn: 'conditionalStatus',
      cases: [
        { args: [{ 'if-none-match': '"v7"' }, '"v7"'], expect: 304 },
        { args: [{ 'if-none-match': '"v6", "v7"' }, '"v7"'], expect: 304 },
        { args: [{ 'if-none-match': '*' }, '"v1"'], expect: 304 },
        { args: [{ 'if-none-match': '"v6"' }, '"v7"'], expect: 200 },
        { args: [{}, '"v7"'], expect: 200 },
      ],
      starter: 'export function conditionalStatus(reqHeaders, etag) {\n  // your code here\n}\n',
      solution: code`
        export function conditionalStatus(reqHeaders, etag) {
          const value = reqHeaders['if-none-match'];
          if (typeof value !== 'string') return 200;
          if (value.trim() === '*') return 304;
          return value.split(',').map((s) => s.trim()).includes(etag) ? 304 : 200;
        }
      `,
      skills: [SD, 'http-semantics'],
      hints: ['Handle the missing header and `*` first.', 'Split on commas and trim before comparing.'],
      explanation:
        'A 304 carries no body, so a client revalidating a 2 MB response downloads a few hundred bytes instead. At scale this saves bandwidth at every layer: CDNs revalidate with the origin the same way, and the origin only computes the ETag rather than sending the full payload.',
    }),
    fnEx({
      slug: 'edge-decision',
      title: 'HIT, MISS, EXPIRED or BYPASS',
      prompt:
        'Before building the full edge cache, write its decision step. Export `edgeDecision(req, entry, nowMs)` where `req` is `{ method }` and `entry` is `null` or `{ storedAt, ttl }` (ms timestamp, ttl in seconds). Return:\n\n- `\'BYPASS\'` when the method (any casing) is not `GET`;\n- `\'MISS\'` when there is no entry;\n- `\'HIT\'` when `nowMs - storedAt < ttl * 1000`;\n- `\'EXPIRED\'` otherwise.',
      fn: 'edgeDecision',
      cases: [
        { args: [{ method: 'POST' }, { storedAt: 0, ttl: 60 }, 1000], expect: 'BYPASS' },
        { args: [{ method: 'get' }, null, 1000], expect: 'MISS' },
        { args: [{ method: 'GET' }, { storedAt: 0, ttl: 60 }, 59999], expect: 'HIT' },
        { args: [{ method: 'GET' }, { storedAt: 0, ttl: 60 }, 60000], expect: 'EXPIRED' },
        { args: [{ method: 'DELETE' }, null, 0], expect: 'BYPASS' },
      ],
      starter: 'export function edgeDecision(req, entry, nowMs) {\n  // your code here\n}\n',
      solution: code`
        export function edgeDecision(req, entry, nowMs) {
          if (req.method.toUpperCase() !== 'GET') return 'BYPASS';
          if (!entry) return 'MISS';
          return nowMs - entry.storedAt < entry.ttl * 1000 ? 'HIT' : 'EXPIRED';
        }
      `,
      skills: [SD, 'caching'],
      reviewOf: 'http-rest/rest-and-urls/systems-view/edge-cache',
      hints: ["Some requests never use the cache at all. Decide those first, before looking at the entry.", 'Order the checks: method first, then existence, then freshness.'],
      explanation:
        'Every cache, from a browser to a CDN, runs this decision on each request. Writes bypass the cache because their responses are specific to that call. A missing or expired entry both lead to the origin, but CDNs report them differently in logs because a high EXPIRED rate suggests TTLs are too short, while a high MISS rate suggests keys are too fragmented.',
    }),
    codeEx({
      slug: 'edge-cache',
      title: 'Challenge: a CDN edge cache',
      difficulty: 3,
      prompt: code`
        Build a simulated CDN edge. Export \`createEdgeCache(origin, clock, ignored)\`:

        - \`origin(req)\` is a synchronous function returning \`{ status, headers, body }\` (lowercase header names).
        - \`clock()\` returns the current time in ms (injected, so tests control time).
        - \`ignored\` is an array of query parameter names left out of cache keys.

        Return \`handle(req)\`, where \`req\` is \`{ method, url, headers }\` and \`url\` is absolute. Rules:

        1. **Key**: the normalised key from \`edgeCacheKey\`: pathname, plus \`?\` and the remaining parameters sorted by name, with \`ignored\` names removed.
        2. **GET** (any casing) with a fresh stored entry (elapsed ms < ttl * 1000): do NOT call origin. Return the stored response with two extra headers: \`'x-cache': 'HIT'\` and \`age\`, the whole seconds since storage as a string.
        3. **GET** otherwise: call origin. If the response is cacheable (status 200, 301 or 404, has a \`cache-control\` header without \`private\` / \`no-store\`) and its shared TTL is above 0 (\`s-maxage\` wins over \`max-age\`), store it with the current time. Return it with \`'x-cache': 'MISS'\`.
        4. **Any other method**: call origin and return its response with \`'x-cache': 'BYPASS'\`. If the status is below 400, purge every stored entry for the same pathname: the key equal to the pathname, or starting with pathname + \`?\`. Entries for other paths (\`/products/1\` when the write hit \`/products\`) stay.

        Returned objects are \`{ status, headers, body }\` with a new headers object; never mutate the origin's response.
        This combines \`isCdnCacheable\`, \`sharedTtl\`, \`edgeCacheKey\`, \`entryAge\` and \`edgeDecision\` from this lesson.
      `,
      starter: code`
        export function createEdgeCache(origin, clock, ignored) {
          const store = new Map(); // key -> { response, storedAt, ttl }
          return function handle(req) {
            // your code here
          };
        }
      `,
      solution: code`
        function parseCc(value) {
          const cc = {};
          for (const part of value.split(',')) {
            const [name, raw] = part.trim().split('=');
            if (name) cc[name.toLowerCase()] = raw === undefined ? true : Number(raw);
          }
          return cc;
        }

        function ttlFor(res) {
          if (![200, 301, 404].includes(res.status)) return 0;
          const value = res.headers['cache-control'];
          if (typeof value !== 'string') return 0;
          const cc = parseCc(value);
          if (cc.private || cc['no-store']) return 0;
          return cc['s-maxage'] ?? cc['max-age'] ?? 0;
        }

        function keyOf(urlString, ignored) {
          const url = new URL(urlString);
          const kept = new URLSearchParams();
          for (const [n, v] of url.searchParams) if (!ignored.includes(n)) kept.append(n, v);
          kept.sort();
          const q = kept.toString();
          return { key: url.pathname + (q ? '?' + q : ''), pathname: url.pathname };
        }

        const tag = (res, extra) => ({ status: res.status, headers: { ...res.headers, ...extra }, body: res.body });

        export function createEdgeCache(origin, clock, ignored) {
          const store = new Map();
          return function handle(req) {
            const { key, pathname } = keyOf(req.url, ignored);
            if (req.method.toUpperCase() !== 'GET') {
              const res = origin(req);
              if (res.status < 400) {
                for (const k of [...store.keys()]) {
                  if (k === pathname || k.startsWith(pathname + '?')) store.delete(k);
                }
              }
              return tag(res, { 'x-cache': 'BYPASS' });
            }
            const now = clock();
            const entry = store.get(key);
            if (entry && now - entry.storedAt < entry.ttl * 1000) {
              return tag(entry.response, { 'x-cache': 'HIT', age: String(Math.floor((now - entry.storedAt) / 1000)) });
            }
            const res = origin(req);
            const ttl = ttlFor(res);
            if (ttl > 0) store.set(key, { response: res, storedAt: now, ttl });
            else store.delete(key);
            return tag(res, { 'x-cache': 'MISS' });
          };
        }
      `,
      tests: [
        {
          name: 'miss, then hit with age; origin called once',
          code: `assert.equal(typeof mod.createEdgeCache, 'function', 'export createEdgeCache');
let now = 0; let calls = 0;
const origin = () => { calls++; return { status: 200, headers: { 'cache-control': 'public, max-age=60' }, body: 'v' + calls }; };
const handle = mod.createEdgeCache(origin, () => now, []);
const a = handle({ method: 'GET', url: 'https://cdn.x.io/p', headers: {} });
assert.equal(a.headers['x-cache'], 'MISS'); assert.equal(a.body, 'v1');
now = 12500;
const b = handle({ method: 'GET', url: 'https://cdn.x.io/p', headers: {} });
assert.equal(b.headers['x-cache'], 'HIT'); assert.equal(b.headers.age, '12'); assert.equal(b.body, 'v1');
assert.equal(b.headers['cache-control'], 'public, max-age=60');
assert.equal(calls, 1, 'a fresh hit must not call origin');`,
        },
        {
          name: 'expired entries go back to origin',
          code: `let now = 0; let calls = 0;
const origin = () => { calls++; return { status: 200, headers: { 'cache-control': 'max-age=10' }, body: calls }; };
const handle = mod.createEdgeCache(origin, () => now, []);
handle({ method: 'GET', url: 'https://cdn.x.io/p', headers: {} });
now = 10000;
const r = handle({ method: 'GET', url: 'https://cdn.x.io/p', headers: {} });
assert.equal(r.headers['x-cache'], 'MISS'); assert.equal(calls, 2);`,
        },
        {
          name: 'private and error responses are not stored',
          code: `let calls = 0;
const origin = (req) => { calls++; return req.url.endsWith('/me') ? { status: 200, headers: { 'cache-control': 'private, max-age=60' }, body: 'me' } : { status: 500, headers: { 'cache-control': 'max-age=60' }, body: 'oops' }; };
const handle = mod.createEdgeCache(origin, () => 0, []);
handle({ method: 'GET', url: 'https://cdn.x.io/me', headers: {} });
const again = handle({ method: 'GET', url: 'https://cdn.x.io/me', headers: {} });
assert.equal(again.headers['x-cache'], 'MISS');
handle({ method: 'GET', url: 'https://cdn.x.io/boom', headers: {} });
handle({ method: 'GET', url: 'https://cdn.x.io/boom', headers: {} });
assert.equal(calls, 4);`,
        },
        {
          name: 's-maxage wins over max-age',
          code: `let now = 0; let calls = 0;
const origin = () => { calls++; return { status: 200, headers: { 'cache-control': 'max-age=5, s-maxage=100' }, body: 'x' }; };
const handle = mod.createEdgeCache(origin, () => now, []);
handle({ method: 'GET', url: 'https://cdn.x.io/p', headers: {} });
now = 50000;
assert.equal(handle({ method: 'GET', url: 'https://cdn.x.io/p', headers: {} }).headers['x-cache'], 'HIT');
assert.equal(calls, 1);`,
        },
        {
          name: 'keys ignore tracking params and parameter order',
          code: `let calls = 0;
const origin = () => { calls++; return { status: 200, headers: { 'cache-control': 'max-age=60' }, body: 'x' }; };
const handle = mod.createEdgeCache(origin, () => 0, ['utm_source']);
handle({ method: 'GET', url: 'https://cdn.x.io/list?b=2&a=1', headers: {} });
const r = handle({ method: 'GET', url: 'https://cdn.x.io/list?a=1&utm_source=mail&b=2', headers: {} });
assert.equal(r.headers['x-cache'], 'HIT'); assert.equal(calls, 1);`,
        },
        {
          name: 'successful writes bypass and purge only the same pathname',
          code: `let calls = 0; let postStatus = 201;
const origin = (req) => { calls++; return req.method === 'POST' ? { status: postStatus, headers: {}, body: 'made' } : { status: 200, headers: { 'cache-control': 'max-age=60' }, body: req.url }; };
const handle = mod.createEdgeCache(origin, () => 0, []);
const get = (u) => handle({ method: 'GET', url: u, headers: {} });
get('https://cdn.x.io/products?page=1'); get('https://cdn.x.io/products/1');
postStatus = 500;
const failed = handle({ method: 'POST', url: 'https://cdn.x.io/products', headers: {} });
assert.equal(failed.headers['x-cache'], 'BYPASS');
assert.equal(get('https://cdn.x.io/products?page=1').headers['x-cache'], 'HIT', 'a failed write must not purge');
postStatus = 201;
handle({ method: 'POST', url: 'https://cdn.x.io/products', headers: {} });
assert.equal(get('https://cdn.x.io/products?page=1').headers['x-cache'], 'MISS');
assert.equal(get('https://cdn.x.io/products/1').headers['x-cache'], 'HIT');`,
        },
        {
          name: 'origin response objects are not mutated',
          code: `const shared = { status: 200, headers: { 'cache-control': 'max-age=60' }, body: 'x' };
const handle = mod.createEdgeCache(() => shared, () => 0, []);
handle({ method: 'GET', url: 'https://cdn.x.io/p', headers: {} });
handle({ method: 'GET', url: 'https://cdn.x.io/p', headers: {} });
assert.deepStrictEqual(shared.headers, { 'cache-control': 'max-age=60' });`,
        },
      ],
      skills: [SD, 'caching'],
      hints: [
        'Write small helpers first: parse cache-control, compute the shared TTL, build the key.',
        'Branch on the method first: non-GET goes to origin, then purges on success.',
        'For GET: look up, check freshness with the clock, otherwise fetch, store when the TTL is above 0, and tag the result with a fresh headers object.',
      ],
      explanation:
        'This is the core loop of every CDN: normalise the key, serve fresh copies without touching the origin, fetch and store on a miss, and invalidate after writes. Each rule is an HTTP semantic you already knew: `private` keeps personal data out of the shared tier, `s-maxage` sets the edge lifetime, and unsafe methods bypass the cache. Purging by pathname mirrors how real CDNs invalidate by path or tag. Injecting the clock is what made the expiry tests possible without waiting.',
    }),
    writtenEx({
      slug: 'review-edge-config',
      title: 'Design review: caching and retries at the edge',
      difficulty: 2,
      format: 'pr-review',
      prompt: code`
        A teammate opens a PR titled "Make the API faster" for a shop API that runs behind a CDN and an API gateway. The diff:

        1. A global middleware adds \`Cache-Control: public, max-age=3600\` to EVERY response under \`/api\`, including \`GET /api/me\`, \`GET /api/cart\` and error responses.
        2. The CDN cache key is configured as the raw request URL, query string included as-is.
        3. The gateway now retries any failed upstream request 5 times immediately, for every method, including \`POST /api/orders\` and \`POST /api/payments\` (neither uses an Idempotency-Key).
        4. Product updates (\`PUT /api/products/:id\`) do not purge or shorten any cached entries.

        The PR description says: "Load test showed origin traffic down 80%."

        Write a review. For each problem, describe the concrete failure a user or the business would see, and propose the fix using the HTTP mechanisms from this course.
      `,
      starter: 'Findings (impact + fix for each):\n\n1.\n\nWhat to keep:\n\nTests or evidence to request:\n\nRecommendation:\n',
      solution: code`
        Request changes. The 80% drop is real but partly comes from serving data that should never be shared.

        1. Privacy: public, max-age=3600 on /api/me and /api/cart lets the CDN store one user's profile and cart and serve it to the next visitor for an hour. Personal responses must send Cache-Control: private (or no-store for sensitive data). Only genuinely shared resources such as GET /api/products should be public, ideally with a short max-age for browsers and a longer s-maxage for the CDN, which we can purge.
        2. Errors: caching every response means a 500 or 503 during a blip is served for an hour. Only cache 200/301/404, or give errors no-store.
        3. Cache key: the raw URL makes ?a=1&b=2 and ?b=2&a=1 separate entries, and every utm_* variant is a miss. Normalise the key: sort parameters and drop tracking parameters.
        4. Retries: 5 immediate retries on every method can create duplicate orders and duplicate charges when the first attempt actually succeeded but the response was lost. The gateway should retry only idempotent methods (GET, HEAD, OPTIONS, PUT, DELETE) or requests with an Idempotency-Key, backed by a server-side replay layer. Retries should use capped exponential backoff with jitter, honour Retry-After, and be limited to 502/503/504 or connection failures, otherwise they amplify outages.
        5. Staleness: product edits stay invisible for up to an hour. Purge /api/products/:id (and list pages) after a successful PUT, or use a short s-maxage with ETag revalidation so the edge can get a cheap 304.

        Keep: CDN caching for public catalogue reads is a good idea and likely produces most of the gain.
        Evidence to request: a test that two different users requesting /api/me get their own data through the CDN; a test that a lost response to POST /api/orders does not create two orders; hit-rate numbers after key normalisation; a purge test after a product PUT.
      `,
      rubric: [
        { id: 'private-data', label: 'Identifies that public caching of /api/me and /api/cart serves one user\'s data to others, and prescribes private or no-store for personal responses.' },
        { id: 'error-caching', label: 'Notes that caching error responses for an hour prolongs outages, and limits caching to suitable statuses.' },
        { id: 'cache-key', label: 'Explains how a raw-URL key fragments the cache (parameter order, tracking parameters) and proposes a normalised key.' },
        { id: 'retry-safety', label: 'Flags duplicate orders or charges from retrying non-idempotent POSTs, and restricts retries to idempotent methods or requests with an Idempotency-Key.' },
        { id: 'retry-backoff', label: 'Replaces immediate retries with capped exponential backoff plus jitter and Retry-After, limited to retryable failures.' },
        { id: 'invalidation', label: 'Addresses stale products after PUT with a purge, a short s-maxage, or ETag revalidation, and gives an explicit recommendation with evidence to request.' },
      ],
      skills: [SD, 'caching'],
      hints: [
        'Read item 1 as a second user who requests /api/me a minute after the first.',
        'For item 3, imagine the first POST succeeded and only the response was lost.',
      ],
      explanation:
        'Intermediaries amplify whatever your headers say. A single wrong directive turns a performance win into a data leak, and an unconditional retry policy turns a network blip into duplicate charges. The fixes all come from HTTP semantics you have practised: private versus public and s-maxage for caching, normalised keys for hit rate, idempotency for retry safety, and backoff for load. Good design reviews tie each finding to the user-visible failure, not just the rule.',
    }),
  ]
);
