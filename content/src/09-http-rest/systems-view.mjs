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
- **Clients back off.** At scale, thousands of clients retrying at once turn a blip into an outage. Capped backoff with jitter is the [retry lesson](/lesson/async-js/patterns/async-utilities) of Async JavaScript; the HTTP side (429, 503, \`Retry-After\`) is the [fetch client lesson](/lesson/http-rest/client-and-browser/fetch-client).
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
`,
  [
    quiz({
      slug: 'quiz-cdn-private',
      prompt: '`GET /me` returns the user\'s profile with `Cache-Control: private, max-age=60`. What may a CDN edge (a shared cache) do with it?',
      options: [
        "Cache it for 60 seconds and serve it to anyone who requests `/me`",
        "Pass it on without storing it; only the user's browser may keep it",
        "Cache it, but serve it only to users who are in the same region",
        "Reject the response, because private responses cannot have a max-age",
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
      slug: 'edge-decision',
      title: 'HIT, MISS, EXPIRED or BYPASS',
      prompt:
        'Write the decision step every edge cache runs on a request. Export `edgeDecision(req, entry, nowMs)` where `req` is `{ method }` and `entry` is `null` or `{ storedAt, ttl }` (ms timestamp, ttl in seconds). Return:\n\n- `\'BYPASS\'` when the method (any casing) is not `GET`;\n- `\'MISS\'` when there is no entry;\n- `\'HIT\'` when `nowMs - storedAt < ttl * 1000`;\n- `\'EXPIRED\'` otherwise.',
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
      hints: ['Order the checks: method first, then existence, then freshness.'],
      explanation:
        'Every cache, from a browser to a CDN, runs this decision on each request. Writes bypass the cache because their responses are specific to that call. A missing or expired entry both lead to the origin, but CDNs report them differently in logs because a high EXPIRED rate suggests TTLs are too short, while a high MISS rate suggests keys are too fragmented.',
    }),
  ]
);
