import { lesson, module_, quiz, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, writtenEx, code } from '../_lib.mjs';
import { drill, tested, ref } from './_kit.mjs';

const M = 'http-apis';
const cur = (id) => Buffer.from(String(id)).toString('base64url');

// ---------------------------------------------------------------- Lesson 1

const httpSemantics = lesson('http-semantics', 'HTTP Semantics', `
## The protocol behind every web interview

HTTP questions show up in front-end, back-end, and full-stack interviews alike, because every bug report eventually becomes "what did the request and response actually say?" Expect rapid-fire questions on **methods**, **status codes**, **headers**, and **caching**, plus the famous "what happens when you type a URL and press Enter?"

### Methods: safe and idempotent

- **Safe** methods do not change server state: \`GET\`, \`HEAD\`, \`OPTIONS\`.
- **Idempotent** methods give the same end state whether you send them once or five times: all safe methods plus \`PUT\` and \`DELETE\`.
- \`POST\` and \`PATCH\` are neither by default. That is why a retried \`POST /payments\` can charge twice.

### Status codes in families

\`2xx\` success, \`3xx\` redirect or "use your cache", \`4xx\` the client must change something, \`5xx\` the server failed. Interviewers love the close pairs: **401 vs 403** (not authenticated vs authenticated but not allowed), **400 vs 422** (malformed vs well-formed but invalid), **301 vs 302** (permanent vs temporary).

### Worked example: a conditional GET

\`\`\`text
GET /api/profile                     ->  200 OK
                                         ETag: "v7"
                                         Cache-Control: max-age=60

(70 seconds later, the copy is stale)
GET /api/profile
If-None-Match: "v7"                  ->  304 Not Modified   (no body)
\`\`\`

1. The first response carries a validator (\`ETag\`) and a freshness lifetime (\`max-age=60\`).
2. For 60 seconds the browser reuses its copy without asking.
3. After that the copy is **stale**, but not useless: the browser revalidates by sending the ETag back in \`If-None-Match\`.
4. The server compares. Unchanged means \`304\` with no body, so the browser keeps using its copy and only a few bytes cross the network.

### Common mistakes

- Saying \`no-cache\` means "do not cache". It means "cache, but revalidate before every use". \`no-store\` means do not store at all.
- Returning \`200\` with \`{ "error": ... }\` in the body. Status codes are how clients, proxies, and monitoring tell success from failure.
- Using \`GET\` for actions with side effects. Crawlers, prefetchers, and retries will trigger them.
- Mixing up 401 and 403.
`, [
  flashcard({
    slug: 'card-safe-idempotent', title: 'Safe vs idempotent',
    front: 'What is the difference between a *safe* and an *idempotent* HTTP method?',
    back: '**Safe** means it does not change server state (`GET`, `HEAD`, `OPTIONS`). **Idempotent** means repeating it leaves the same end state as sending it once (safe methods plus `PUT` and `DELETE`).',
    explanation: 'Every safe method is idempotent, but not the other way round: `DELETE` changes state, yet deleting twice ends the same as deleting once.',
  }),
  flashcard({
    slug: 'card-401-403', title: '401 vs 403',
    front: 'When do you return `401` and when `403`?',
    back: '`401 Unauthorized` means the request is **not authenticated** (no valid credentials); logging in may fix it. `403 Forbidden` means the server knows who you are and you are **not allowed**.',
    explanation: 'Clients react differently: a 401 should send the user to log in or refresh a token, while a 403 should show "you do not have access".',
  }),
  quiz({
    slug: 'quiz-no-cache', title: 'no-cache vs no-store',
    prompt: 'A response has `Cache-Control: no-cache`. What may the browser do with it?',
    options: ['Store it, but revalidate before each reuse', 'Never store it anywhere, not even in memory', 'Reuse it freely for up to 24 hours', 'Store it only in a shared proxy cache, not the browser'],
    answer: 0,
    hints: ['The name is famously misleading. Which directive actually forbids storing?'],
    explanation: '`no-cache` allows storing but requires revalidation (for example a conditional request that may return 304) before each use. `no-store` forbids storing at all and is the right choice for sensitive responses such as bank statements.',
    skills: ['http-semantics', 'caching'],
  }),
  matchEx({
    slug: 'match-status-codes', title: 'Status codes',
    pairs: [
      ['`201 Created`', 'A new resource was made, usually with a Location header'],
      ['`204 No Content`', 'Success with an intentionally empty body'],
      ['`304 Not Modified`', 'Your cached copy is still valid'],
      ['`409 Conflict`', 'The request clashes with the current resource state'],
      ['`422 Unprocessable Content`', 'Well-formed body that fails validation rules'],
      ['`429 Too Many Requests`', 'Rate limit exceeded, try again later'],
      ['`503 Service Unavailable`', 'The server is overloaded or down for maintenance'],
    ],
    hints: ['Group them by family first: 2xx, 3xx, 4xx, 5xx.'],
    explanation: 'Precise status codes let clients act without parsing bodies: retry after a 429 or 503, show field errors for a 422, reload and merge for a 409, and reuse the cache for a 304.',
  }),
  stepsEx({
    slug: 'worked-conditional-get', title: 'Revalidating with an ETag',
    prompt: 'Follow a browser and a server through caching a profile response.',
    steps: [
      { text: 'The server answers `GET /api/profile` with `200`, `ETag: "v7"`, and `Cache-Control: max-age=60`. The browser stores the response.',
        question: '30 seconds later the page requests the profile again. What happens?',
        options: ['It reuses its copy without contacting the server', 'It sends If-None-Match: "v7" to check first', 'It re-downloads the full profile, since time has passed'], answer: 0 },
      { text: 'The copy is younger than `max-age`, so it is **fresh** and is used directly. No request is sent at all.',
        question: '90 seconds after the first response, the profile is requested again. What does the browser send?',
        options: ['Nothing; it keeps using the copy forever', 'GET /api/profile with If-None-Match: "v7"', 'DELETE /api/profile so the next GET is fresh'], answer: 1 },
      { text: 'The copy is now **stale**, but it has a validator, so the browser makes a conditional request with `If-None-Match: "v7"`.',
        question: 'The profile has not changed on the server. What does it reply?',
        options: ['200 with the full body again', '304 Not Modified with no body', '412 Precondition Failed, no body'], answer: 1 },
      { text: 'The server replies `304 Not Modified` with no body. The browser marks its copy fresh again and uses it. If the profile had changed, the server would send `200` with the new body and a new ETag, such as `"v8"`.' },
    ],
    hints: ['Freshness decides whether to ask; the validator decides what to ask.'],
    explanation: 'Two separate mechanisms cooperate: `max-age` avoids requests entirely while the copy is fresh, and the ETag makes requests cheap once it is stale. Interviewers want to hear both, and the difference between them.',
    skills: ['http-semantics', 'caching'],
  }),
  drill({
    slug: 'method-traits', title: 'Classify HTTP methods', difficulty: 1,
    prompt: 'Export `methodTraits(method)` returning `{ safe, idempotent }` for `GET`, `HEAD`, `OPTIONS`, `PUT`, `DELETE`, `POST`, and `PATCH` (case-insensitive). Return `null` for anything else.',
    fn: 'methodTraits', params: 'method',
    sol: code`
      const TRAITS = {
        GET: { safe: true, idempotent: true },
        HEAD: { safe: true, idempotent: true },
        OPTIONS: { safe: true, idempotent: true },
        PUT: { safe: false, idempotent: true },
        DELETE: { safe: false, idempotent: true },
        POST: { safe: false, idempotent: false },
        PATCH: { safe: false, idempotent: false },
      };
      export function methodTraits(method) {
        const t = TRAITS[String(method).toUpperCase()];
        return t ? { ...t } : null;
      }`,
    cases: [
      [['GET'], { safe: true, idempotent: true }],
      [['put'], { safe: false, idempotent: true }],
      [['DELETE'], { safe: false, idempotent: true }],
      [['POST'], { safe: false, idempotent: false }],
      [['Patch'], { safe: false, idempotent: false }],
      [['OPTIONS'], { safe: true, idempotent: true }],
      [['FETCH'], null],
    ],
    hints: ['A lookup table keyed by the uppercased method is enough.'],
    why: 'These two properties decide what infrastructure may do automatically: caches and prefetchers only touch safe methods, and clients or proxies may retry idempotent ones. `POST` and `PATCH` need an idempotency key before they can be retried safely.',
    skills: ['http-semantics'],
  }),
  drill({
    slug: 'parse-cookie-header', title: 'Parse a Cookie header',
    prompt: 'Export `parseCookieHeader(header)`, turning `"a=1; theme=dark"` into `{ a: "1", theme: "dark" }`. Split pairs on `;` and trim them. Split each pair at the **first** `=` (values may contain `=`). Skip parts with no name. Remove one pair of surrounding double quotes from a value. URL-decode values, keeping the raw value if decoding fails. If a name repeats, the first one wins. An empty or missing header gives `{}`.',
    fn: 'parseCookieHeader', params: 'header',
    sol: code`
      export function parseCookieHeader(header) {
        const out = {};
        if (!header) return out;
        for (const part of header.split(';')) {
          const i = part.indexOf('=');
          if (i < 1) continue;
          const name = part.slice(0, i).trim();
          if (!name || name in out) continue;
          let value = part.slice(i + 1).trim();
          if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
          try { value = decodeURIComponent(value); } catch {}
          out[name] = value;
        }
        return out;
      }`,
    cases: [
      [['a=1; theme=dark'], { a: '1', theme: 'dark' }],
      [['token=abc==; sid=x'], { token: 'abc==', sid: 'x' }],
      [['name=Ada%20Lovelace; q="quoted"'], { name: 'Ada Lovelace', q: 'quoted' }],
      [['bad=%E0%A4%A; ok=1'], { bad: '%E0%A4%A', ok: '1' }],
      [['=nope; flag; id=1; id=2'], { id: '1' }],
      [[''], {}],
      [[undefined], {}],
    ],
    hints: ['Use `indexOf("=")` and `slice` instead of `split("=")`.', 'Wrap `decodeURIComponent` in try/catch.'],
    why: 'Session tokens are often base64 and end in `=`, so splitting on every `=` truncates them, a real bug that logs users out. First-wins matches how browsers order cookies (more specific paths first), and tolerant decoding keeps one malformed cookie from breaking the whole request.',
    skills: ['http-semantics', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-cookie-split', title: 'Truncated session tokens',
    prompt: 'Users with session tokens ending in `==` are logged out on every request. The header `sid=YWJj==; theme=dark` parses to `{ sid: "YWJj", theme: "dark" }`. Click the buggy line.',
    code: code`
      function parseCookies(header) {
        const cookies = {};
        for (const part of header.split(';')) {
          const [name, value] = part.trim().split('=');
          if (!name) continue;
          cookies[name] = decodeURIComponent(value ?? '');
        }
        return cookies;
      }`,
    bugLines: [4],
    hints: ['What does `"YWJj==".split("=")` produce?'],
    explanation: '`split("=")` cuts at every equals sign, and destructuring keeps only the first two pieces, so the padding is lost. Split at the first `=` only: `const i = part.indexOf("=")`, then `slice(0, i)` and `slice(i + 1)`.',
    skills: ['debugging', 'http-semantics'],
  }),
  drill({
    slug: 'match-route', title: 'Match a route pattern',
    prompt: 'Export `matchRoute(pattern, path)`. Patterns look like `"/users/:id/posts/:postId"`. Return an object of URL-decoded params when the path matches, or `null` when it does not. Ignore a trailing slash on either side. Literal segments must match exactly (case-sensitive), and the segment counts must be equal. Ignore any query string in `path`.',
    fn: 'matchRoute', params: 'pattern, path',
    sol: code`
      export function matchRoute(pattern, path) {
        const parts = (s) => s.split('/').filter(Boolean);
        const p = parts(pattern);
        const s = parts(path.split('?')[0]);
        if (p.length !== s.length) return null;
        const params = {};
        for (let i = 0; i < p.length; i++) {
          if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(s[i]);
          else if (p[i] !== s[i]) return null;
        }
        return params;
      }`,
    cases: [
      [['/users/:id', '/users/42'], { id: '42' }],
      [['/users/:id/posts/:postId', '/users/7/posts/abc/'], { id: '7', postId: 'abc' }],
      [['/files/:name', '/files/my%20notes.txt'], { name: 'my notes.txt' }],
      [['/users/:id', '/users/42/posts'], null],
      [['/users/:id', '/Users/42'], null],
      [['/search', '/search?q=x'], {}],
      [['/', '/'], {}],
    ],
    hints: ['Split both into non-empty segments first.', 'Compare segment by segment; a `:name` segment captures instead of comparing.'],
    why: 'Splitting into non-empty segments handles trailing slashes in one step, and comparing counts first rejects longer and shorter paths cheaply. Decoding only the captured values mirrors routers such as Express, which match on the raw path and hand you decoded params.',
    skills: ['http-semantics'],
  }),
  tested({
    slug: 'cache-status', title: 'Challenge: what may a cache do with this response?', difficulty: 3,
    prompt: [
      'Export `cacheStatus(headers, ageSeconds, shared = false)`. `headers` uses lowercase names. Parse `cache-control` directives (comma-separated, case-insensitive, some with `=value`) and return one of `"no-store"`, `"revalidate"`, `"fresh"`, or `"refetch"`:',
      '1. `no-store` present → `"no-store"`. For a **shared** cache (a CDN or proxy), `private` also means `"no-store"`.',
      '2. `no-cache` present → `"revalidate"`.',
      '3. The lifetime is `max-age`; for a shared cache, `s-maxage` overrides it when present. If a lifetime exists and `ageSeconds` is less than it → `"fresh"`.',
      '4. Otherwise the copy is stale: `"revalidate"` if the response has an `etag` or `last-modified` header, else `"refetch"`.',
    ].join('\n'),
    fn: 'cacheStatus', params: 'headers, ageSeconds, shared = false',
    sol: code`
      export function cacheStatus(headers, ageSeconds, shared = false) {
        const directives = new Map();
        for (const raw of (headers['cache-control'] ?? '').split(',')) {
          const part = raw.trim().toLowerCase();
          if (!part) continue;
          const [name, value] = part.split('=');
          directives.set(name.trim(), value === undefined ? true : Number(value.trim()));
        }
        if (directives.has('no-store') || (shared && directives.has('private'))) return 'no-store';
        if (directives.has('no-cache')) return 'revalidate';
        let lifetime = directives.get('max-age');
        if (shared && directives.has('s-maxage')) lifetime = directives.get('s-maxage');
        if (typeof lifetime === 'number' && !Number.isNaN(lifetime) && ageSeconds < lifetime) return 'fresh';
        return headers.etag || headers['last-modified'] ? 'revalidate' : 'refetch';
      }`,
    tests: [
      ['no-store wins', `assert.equal(mod.cacheStatus({ 'cache-control': 'max-age=600, no-store' }, 0), 'no-store');`],
      ['private is only no-store for shared caches', `const h = { 'cache-control': 'private, max-age=60' }; assert.equal(mod.cacheStatus(h, 10), 'fresh'); assert.equal(mod.cacheStatus(h, 10, true), 'no-store');`],
      ['no-cache always revalidates', `assert.equal(mod.cacheStatus({ 'cache-control': 'No-Cache, max-age=600' }, 1), 'revalidate');`],
      ['fresh until max-age, then depends on validators', `const h = { 'cache-control': 'public, max-age=60', etag: '"v1"' }; assert.equal(mod.cacheStatus(h, 59), 'fresh'); assert.equal(mod.cacheStatus(h, 60), 'revalidate'); assert.equal(mod.cacheStatus({ 'cache-control': 'max-age=60' }, 61), 'refetch'); assert.equal(mod.cacheStatus({ 'cache-control': 'max-age=60', 'last-modified': 'Tue, 01 Sep 2026 10:00:00 GMT' }, 61), 'revalidate');`],
      ['s-maxage overrides max-age for shared caches only', `const h = { 'cache-control': 'max-age=10, s-maxage=300' }; assert.equal(mod.cacheStatus(h, 100), 'refetch'); assert.equal(mod.cacheStatus(h, 100, true), 'fresh');`],
      ['missing header means stale', `assert.equal(mod.cacheStatus({}, 0), 'refetch'); assert.equal(mod.cacheStatus({ etag: '"x"' }, 0), 'revalidate');`],
    ],
    hints: ['Parse directives into a Map first: name to `true` or a number.', 'Check the rules in the order given; the first match decides.', 'Remember that a stale copy with a validator is still useful.'],
    why: 'Real caches evaluate directives in a priority order much like this: storage rules first, then forced revalidation, then freshness, and finally whether a cheap conditional request is possible. The shared/private split is why `Cache-Control: private` keeps personalized pages out of CDNs while browsers still cache them.',
    skills: ['http-semantics', 'caching'],
  }),
  drill({
    slug: 'conditional-get', title: 'Answer a conditional GET',
    prompt: 'Export `conditionalGet(ifNoneMatch, currentEtag)` returning `304` when the client\'s cached copy matches, otherwise `200`. `ifNoneMatch` may be `null`, `"*"` (matches any current resource), or a comma-separated list of ETags. Use weak comparison: ignore a leading `W/` on either side.',
    fn: 'conditionalGet', params: 'ifNoneMatch, currentEtag',
    sol: code`
      export function conditionalGet(ifNoneMatch, currentEtag) {
        if (!ifNoneMatch) return 200;
        if (ifNoneMatch.trim() === '*') return 304;
        const strip = (tag) => tag.trim().replace(/^W\\//, '');
        const current = strip(currentEtag);
        return ifNoneMatch.split(',').some((tag) => strip(tag) === current) ? 304 : 200;
      }`,
    cases: [
      [['"v7"', '"v7"'], 304],
      [['"v6"', '"v7"'], 200],
      [[null, '"v7"'], 200],
      [['"a", "v7", "b"', '"v7"'], 304],
      [['W/"v7"', '"v7"'], 304],
      [['"v7"', 'W/"v7"'], 304],
      [['*', '"anything"'], 304],
    ],
    hints: ['Normalize each tag by trimming and removing a leading `W/`.', 'Split the header on commas and check whether any tag matches.'],
    why: '`If-None-Match` can list several ETags because a client may hold several cached variants. Weak comparison is what the spec requires for this header, so `W/"v7"` and `"v7"` match. This reviews the revalidation branch of the cache challenge from the server\'s side.',
    skills: ['http-semantics', 'caching'],
    reviewOf: ref(M, 'http-semantics', 'cache-status'),
  }),
  writtenEx({
    slug: 'explain-url-enter', title: 'What happens when you press Enter?', difficulty: 2,
    prompt: 'The classic: "What happens, step by step, between typing `https://shop.example.com/cart` into the address bar and seeing the page?" Write the answer you would give in about two minutes. Cover the network and the browser.',
    starter: '1. \n2. \n3. \n',
    solution: '1. The browser parses the URL and checks its caches (HTTP cache, service worker) and HSTS list.\n2. DNS: it resolves shop.example.com to an IP address, using browser, OS, and resolver caches before asking DNS servers.\n3. It opens a TCP connection to port 443 (or reuses one; HTTP/3 uses QUIC over UDP) and performs a TLS handshake: the server presents a certificate for shop.example.com, the browser verifies it, and they agree on keys.\n4. It sends GET /cart with headers such as Host, Cookie (the session), Accept, and Accept-Encoding.\n5. The request may pass a CDN or load balancer to an application server, which authenticates the session, queries the database for the cart, and renders HTML or returns a shell.\n6. The response comes back with a status (200), headers (Content-Type, Cache-Control, Set-Cookie), and a compressed body.\n7. The browser parses HTML into the DOM, fetches CSS, JavaScript, and images (often in parallel), builds the CSSOM, runs scripts, computes layout, and paints. Then JavaScript may fetch more data and hydrate the page.\n\nTrade-offs I would mention: caching and CDNs skip steps, keep-alive avoids repeated handshakes, and render-blocking CSS or JS delays the first paint.',
    rubric: [
      { id: 'dns', label: 'Includes DNS resolution of the hostname, mentioning caching.' },
      { id: 'tcp-tls', label: 'Includes the connection and TLS handshake, including certificate verification.' },
      { id: 'http', label: 'Describes the HTTP request (method, path, Host, cookies) and the response (status, headers, body).' },
      { id: 'server', label: 'Mentions server-side handling such as a load balancer or CDN, the app server, and data lookup.' },
      { id: 'rendering', label: 'Describes browser rendering: parse HTML to DOM, load CSS and JS, layout, paint.' },
    ],
    hints: ['Go in order: name to address, connection, request, server, response, rendering.'],
    explanation: 'There is no single right depth. Strong answers stay in order, name each layer, and offer to go deeper on one (TLS, rendering, or caching) instead of rambling through all of them.',
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const apiDesign = lesson('api-design', 'REST & API Design', `
## Designing APIs other people can rely on

API design questions check whether you think about **clients**: how they find resources, how they recover from errors, and what happens when the network fails halfway. The core ideas fit on one page.

- **Resources are nouns, methods are verbs**: \`GET /orders\`, \`POST /orders\`, \`GET /orders/42\`, \`PATCH /orders/42\`, \`DELETE /orders/42\`. Nested routes show ownership: \`GET /users/7/orders\`.
- **PUT replaces, PATCH modifies.** A JSON Merge Patch body such as \`{ "email": "new@x.io", "nickname": null }\` changes the email and *removes* the nickname.
- **Pagination**: offset (\`?page=3\`) is simple but drifts when rows are inserted; cursor (\`?after=<opaque>\`) is stable and fast on large tables.
- **Errors** use proper status codes plus one consistent body shape, such as \`{ "error": { "code", "message", "details" } }\`.
- **Retries need idempotency.** Clients retry on timeouts, so a \`POST\` that creates a payment needs an \`Idempotency-Key\` header to avoid double charges.
- **Rate limits** protect the service: return \`429\` with \`Retry-After\`.

### Worked example: a cursor page

\`\`\`text
GET /orders?limit=2
-> { "items": [{ "id": 1 }, { "id": 2 }], "nextCursor": "Mg" }

GET /orders?limit=2&after=Mg
-> { "items": [{ "id": 3 }, { "id": 4 }], "nextCursor": "NA" }
\`\`\`

1. The server sorts by a unique, stable key (\`id\`) and returns \`limit\` items.
2. \`nextCursor\` encodes "after id 2". It is base64url text, so clients treat it as **opaque** and never build it themselves.
3. The next request continues strictly after that id. A new order inserted at the top does not shift this page, unlike \`?page=2\`.
4. When there are no more items, \`nextCursor\` is \`null\`.

### Common mistakes

- Verbs in URLs (\`POST /createOrder\`) instead of methods on resources.
- Treating PATCH as PUT and wiping fields the client did not send.
- Exposing database offsets or raw ids in cursors that clients then parse and depend on.
- Retrying non-idempotent requests blindly.
- Rate limiting without telling the client when to come back.
`, [
  flashcard({
    slug: 'card-put-patch', title: 'PUT vs PATCH',
    front: 'What is the difference between `PUT` and `PATCH`?',
    back: '`PUT` **replaces** the whole resource with the body (missing fields are cleared) and is idempotent. `PATCH` applies a **partial** change, for example a JSON Merge Patch where `null` removes a field.',
    explanation: 'Sending a partial body with PUT is a classic way to wipe data by accident.',
  }),
  flashcard({
    slug: 'card-cursor-pagination', title: 'Why cursors',
    front: 'Name two advantages of cursor pagination over offset pagination.',
    back: '1. **Stable pages**: inserts and deletes do not shift results, so items are not skipped or repeated. 2. **Speed**: `WHERE id > ? LIMIT n` uses an index, while a large `OFFSET` still walks every skipped row.',
    explanation: 'Offset is fine for small admin tables where users jump to page 7. Feeds and large lists use cursors.',
  }),
  quiz({
    slug: 'quiz-retry-post', title: 'Retrying a payment',
    prompt: 'A mobile app sends `POST /payments`. The request times out, so the app retries. The first request had actually succeeded. What design prevents a double charge?',
    options: ['Send an Idempotency-Key; the server replays the first result', 'Switch the endpoint to GET so that retries become idempotent', 'Shorten the timeout so the retry happens before the charge', 'Return 500 for the second request so the client stops'],
    answer: 0,
    hints: ['The server needs a way to recognize "this is the same request again".'],
    explanation: 'An idempotency key lets the server tell a retry from a new payment. It stores the outcome under the key and replays it, so the client can retry as often as it likes. Changing the method to GET would make the problem worse, because GET must not have side effects.',
    skills: ['idempotency'],
  }),
  matchEx({
    slug: 'match-rest-routes', title: 'Design the route',
    pairs: [
      ['List a user\'s orders', 'GET /users/7/orders'],
      ['Create an order', 'POST /orders'],
      ['Change only the shipping address', 'PATCH /orders/42'],
      ['Replace an order entirely', 'PUT /orders/42'],
      ['Cancel (remove) an order', 'DELETE /orders/42'],
      ['Fetch one order', 'GET /orders/42'],
    ],
    hints: ['The method says what you do; the path says what you do it to.'],
    explanation: 'Resource-oriented routes stay predictable as the API grows: a new client can guess `GET /orders/42` without reading docs. Action-style URLs such as `/cancelOrder` multiply quickly and lose the meaning of each method.',
  }),
  stepsEx({
    slug: 'worked-merge-patch', title: 'Applying a merge patch',
    prompt: 'Apply the JSON Merge Patch `{ "email": "ada@new.io", "prefs": { "theme": null, "lang": "fr" } }` to the user `{ "email": "ada@old.io", "name": "Ada", "prefs": { "theme": "dark", "beta": true } }`.',
    steps: [
      { text: 'Walk the patch keys. `email` is a plain value, so it replaces the old email: `"ada@new.io"`. `name` is not in the patch, so it stays untouched.',
        question: '`prefs` in the patch is an object. What happens to `prefs` in the target?',
        options: ['It is replaced wholesale by the patch object', 'The patch is applied to it recursively, key by key', 'It is deleted'], answer: 1 },
      { text: 'When both sides are objects, the merge recurses into them. Inside `prefs`, the patch has `theme: null` and `lang: "fr"`.',
        question: 'What does `theme: null` do?',
        options: ['Sets theme to null', 'Removes the theme key', 'Leaves theme as "dark"'], answer: 1 },
      { text: 'In a merge patch, `null` means **remove this key**. `lang` is new, so it is added. `beta` was not mentioned, so it stays.',
        question: 'What is the final `prefs` object?',
        options: ['{ "beta": true, "lang": "fr" }', '{ "theme": null, "lang": "fr" }', '{ "lang": "fr" }'], answer: 0 },
      { text: 'Result:\n\n```json\n{ "email": "ada@new.io", "name": "Ada", "prefs": { "beta": true, "lang": "fr" } }\n```\n\nOne limitation to mention in interviews: you cannot set a value to `null` with a merge patch, and arrays are always replaced whole. JSON Patch (a list of operations) handles those cases.' },
    ],
    hints: ['Objects merge, `null` deletes, everything else replaces.'],
    explanation: 'Merge patch is the most common PATCH format because the body looks like the resource itself. Knowing its three rules, and its two limitations, is exactly what an interviewer checks.',
    skills: ['immutability'],
  }),
  drill({
    slug: 'merge-patch', title: 'Implement JSON Merge Patch',
    prompt: 'Export `applyMergePatch(target, patch)` following JSON Merge Patch rules: if `patch` is not a plain object (including arrays), it replaces the target. Otherwise start from a copy of `target` (or `{}` if the target is not a plain object), and for each patch key: `null` removes the key; any other value is merged recursively into the existing value. Do not mutate either input.',
    fn: 'applyMergePatch', params: 'target, patch',
    sol: code`
      const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
      export function applyMergePatch(target, patch) {
        if (!isObj(patch)) return patch;
        const out = isObj(target) ? { ...target } : {};
        for (const [key, value] of Object.entries(patch)) {
          if (value === null) delete out[key];
          else out[key] = applyMergePatch(out[key], value);
        }
        return out;
      }`,
    cases: [
      [[{ email: 'ada@old.io', name: 'Ada', prefs: { theme: 'dark', beta: true } }, { email: 'ada@new.io', prefs: { theme: null, lang: 'fr' } }], { email: 'ada@new.io', name: 'Ada', prefs: { beta: true, lang: 'fr' } }],
      [[{ tags: ['a', 'b'] }, { tags: ['c'] }], { tags: ['c'] }],
      [[{ a: 1 }, { b: { c: null, d: 2 } }], { a: 1, b: { d: 2 } }],
      [[{ a: 'x' }, { a: { b: 1 } }], { a: { b: 1 } }],
      [[{ a: 1 }, ['whole']], ['whole']],
      [[{ a: 1, b: 2 }, {}], { a: 1, b: 2 }],
    ],
    hints: ['Recursion handles nested objects: call the function on the old value and the patch value.', 'Copy the target with spread before changing anything.'],
    why: 'The recursive call does all the work: non-object patch values simply return themselves (replace), and object values merge into a copy of the old value. Copying at every level means the stored resource never changes until you save the result, which makes the operation easy to validate before committing.',
    skills: ['immutability', 'recursion'],
  }),
  drill({
    slug: 'cursor-page', title: 'Cursor pagination',
    prompt: `Export \`paginate(items, { limit = 20, after = null } = {})\`. \`items\` are sorted by unique numeric \`id\`. A cursor is the base64url encoding of the id as text (\`Buffer.from(String(id)).toString("base64url")\`). Return \`{ items, nextCursor }\` with the items whose id is greater than the cursor's id, at most \`limit\` of them (clamp \`limit\` to 1..100). \`nextCursor\` encodes the last returned id, or is \`null\` when nothing is left after this page. Throw \`Error("invalid cursor")\` if \`after\` does not decode to an integer.`,
    fn: 'paginate', params: 'items, { limit = 20, after = null } = {}',
    sol: code`
      export function paginate(items, { limit = 20, after = null } = {}) {
        const size = Math.min(100, Math.max(1, limit));
        let start = 0;
        if (after !== null) {
          const id = Number(Buffer.from(after, 'base64url').toString());
          if (!Number.isInteger(id)) throw new Error('invalid cursor');
          start = items.findIndex((item) => item.id > id);
          if (start === -1) start = items.length;
        }
        const page = items.slice(start, start + size);
        const hasMore = start + size < items.length;
        return { items: page, nextCursor: hasMore && page.length ? Buffer.from(String(page[page.length - 1].id)).toString('base64url') : null };
      }`,
    cases: [
      [[[{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }], { limit: 2 }], { items: [{ id: 1 }, { id: 2 }], nextCursor: cur(2) }],
      [[[{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }], { limit: 2, after: cur(2) }], { items: [{ id: 3 }, { id: 4 }], nextCursor: cur(4) }],
      [[[{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }], { limit: 2, after: cur(4) }], { items: [{ id: 5 }], nextCursor: null }],
      [[[{ id: 10 }, { id: 20 }, { id: 30 }], { limit: 5, after: cur(15) }], { items: [{ id: 20 }, { id: 30 }], nextCursor: null }],
      [[[{ id: 1 }, { id: 2 }], { limit: 0 }], { items: [{ id: 1 }], nextCursor: cur(1) }],
      [[[{ id: 1 }, { id: 2 }]], { items: [{ id: 1 }, { id: 2 }], nextCursor: null }],
      [[[{ id: 1 }], { after: cur(9) }], { items: [], nextCursor: null }],
    ],
    hints: ['Decode the cursor to an id, then find the first item with a larger id.', 'There are more items when `start + size` is less than `items.length`.'],
    why: 'Using "greater than the cursor id" rather than an index means a cursor still works if the item it names was deleted (the `cur(15)` case). Encoding the cursor keeps it opaque, so the server can later change what is inside (for example, a sort key plus an id) without breaking clients.',
    skills: ['pagination'],
  }),
  fillEx({
    slug: 'fill-status-text', title: 'Pick the status code', mode: 'text',
    prompt: 'Fill in the status code number for each situation.',
    template: 'A POST created a new order: ___\nA DELETE succeeded and there is nothing to return: ___\nThe JSON body is valid but quantity is negative: ___\nThe client sent too many requests this minute: ___',
    blanks: [['201'], ['204'], ['422', '400'], ['429']],
    hints: ['Created, No Content, Unprocessable, Too Many Requests.'],
    explanation: '201 tells the client a resource now exists (add a Location header). 204 is success with no body. 422 marks well-formed but invalid input (many APIs use 400 for all validation errors, which is also acceptable). 429 signals rate limiting and should include Retry-After.',
    skills: ['http-semantics', 'error-contracts'],
  }),
  tested({
    slug: 'idempotent-handler', title: 'An idempotency-key wrapper',
    prompt: [
      'Export `withIdempotency(handler)`. `handler(body)` returns a response object. Return a function `(key, body) => response`:',
      '- With no `key` (`undefined` or `null`), call `handler` every time.',
      '- The first request with a key calls `handler` and stores `{ body, response }` for that key.',
      '- A later request with the same key and an equal body (compare `JSON.stringify`) returns the stored response **without** calling `handler`.',
      '- The same key with a different body returns `{ status: 422, error: "idempotency key reused with a different body" }` and does not call `handler`.',
    ].join('\n'),
    fn: 'withIdempotency', params: 'handler',
    sol: code`
      export function withIdempotency(handler) {
        const seen = new Map();
        return (key, body) => {
          if (key === undefined || key === null) return handler(body);
          const fingerprint = JSON.stringify(body);
          const prior = seen.get(key);
          if (prior) {
            if (prior.fingerprint !== fingerprint) return { status: 422, error: 'idempotency key reused with a different body' };
            return prior.response;
          }
          const response = handler(body);
          seen.set(key, { fingerprint, response });
          return response;
        };
      }`,
    pre: `let calls = 0; const charge = (body) => ({ status: 201, id: 'pay_' + (++calls), amount: body.amount });`,
    tests: [
      ['retries replay the first response', `const h = mod.withIdempotency(charge); const a = h('k1', { amount: 500 }); const b = h('k1', { amount: 500 }); assert.deepStrictEqual(a, { status: 201, id: 'pay_1', amount: 500 }); assert.deepStrictEqual(b, a); assert.equal(calls, 1);`],
      ['different keys are different payments', `const h = mod.withIdempotency(charge); h('k1', { amount: 1 }); h('k2', { amount: 1 }); assert.equal(calls, 2);`],
      ['no key means no protection', `const h = mod.withIdempotency(charge); h(undefined, { amount: 1 }); h(null, { amount: 1 }); assert.equal(calls, 2);`],
      ['reusing a key with another body is rejected', `const h = mod.withIdempotency(charge); h('k1', { amount: 500 }); assert.deepStrictEqual(h('k1', { amount: 900 }), { status: 422, error: 'idempotency key reused with a different body' }); assert.equal(calls, 1);`],
    ],
    hints: ['A `Map` from key to the stored fingerprint and response is enough.', 'Compare the JSON of the bodies to detect key reuse.'],
    why: 'Storing the response under the key turns a retry into a lookup, so the side effect happens once no matter how many times the network makes the client resend. Checking the body fingerprint catches client bugs that reuse a key for a different operation, which would otherwise silently return the wrong payment. Real systems also expire keys after a day or so.',
    skills: ['idempotency'],
  }),
  parsonsEx({
    slug: 'parsons-error-response', title: 'A consistent error response',
    prompt: 'Arrange the lines into `sendError(res, status, code, message, details)`, which sets the status and sends `{ error: { code, message, details } }`, leaving `details` out when it is not given.',
    lines: [
      'function sendError(res, status, code, message, details) {',
      '  const error = { code, message };',
      '  if (details !== undefined) error.details = details;',
      '  res.status(status);',
      '  return res.json({ error });',
      '}',
    ],
    distractors: ['  return res.json({ status: 200, error });'],
    hints: ['Build the body before sending it.', 'The error must travel in the HTTP status, not just in the body.'],
    explanation: 'Building the error object first allows the optional `details` to be added before anything is sent, and the real status code is set before the body. The distractor reports success at the HTTP level, which hides failures from clients, caches, and monitoring.',
    skills: ['error-contracts'],
  }),
  tested({
    slug: 'token-bucket', title: 'Challenge: a token bucket rate limiter', difficulty: 3,
    prompt: [
      'Export `createTokenBucket({ capacity, refillPerSecond, now })`, where `now()` returns the current time in ms. The bucket starts full. Return `{ take }`:',
      '- Before each decision, add `elapsedMs / 1000 * refillPerSecond` tokens since the last refill, never exceeding `capacity`.',
      '- `take(cost = 1)`: if at least `cost` tokens are available, remove them and return `{ allowed: true, remaining }` where `remaining` is the whole number of tokens left (rounded down).',
      '- Otherwise return `{ allowed: false, retryAfterMs }`: the ms until enough tokens will exist, rounded up. A denied request removes nothing.',
    ].join('\n'),
    fn: 'createTokenBucket', params: '{ capacity, refillPerSecond, now }',
    sol: code`
      export function createTokenBucket({ capacity, refillPerSecond, now }) {
        let tokens = capacity;
        let last = now();
        function refill() {
          const t = now();
          tokens = Math.min(capacity, tokens + ((t - last) / 1000) * refillPerSecond);
          last = t;
        }
        return {
          take(cost = 1) {
            refill();
            if (tokens >= cost) {
              tokens -= cost;
              return { allowed: true, remaining: Math.floor(tokens) };
            }
            return { allowed: false, retryAfterMs: Math.ceil(((cost - tokens) / refillPerSecond) * 1000) };
          },
        };
      }`,
    pre: `let t = 0; const now = () => t;`,
    tests: [
      ['allows a burst up to capacity', `const b = mod.createTokenBucket({ capacity: 3, refillPerSecond: 1, now }); assert.deepStrictEqual(b.take(), { allowed: true, remaining: 2 }); b.take(); assert.deepStrictEqual(b.take(), { allowed: true, remaining: 0 }); assert.deepStrictEqual(b.take(), { allowed: false, retryAfterMs: 1000 });`],
      ['refills over time without exceeding capacity', `const b = mod.createTokenBucket({ capacity: 2, refillPerSecond: 2, now }); b.take(); b.take(); t += 250; assert.deepStrictEqual(b.take(), { allowed: false, retryAfterMs: 250 }); t += 250; assert.deepStrictEqual(b.take(), { allowed: true, remaining: 0 }); t += 60000; assert.deepStrictEqual(b.take(), { allowed: true, remaining: 1 });`],
      ['cost larger than one', `const b = mod.createTokenBucket({ capacity: 10, refillPerSecond: 5, now }); assert.deepStrictEqual(b.take(8), { allowed: true, remaining: 2 }); assert.deepStrictEqual(b.take(5), { allowed: false, retryAfterMs: 600 }); t += 600; assert.deepStrictEqual(b.take(5), { allowed: true, remaining: 0 });`],
      ['denied requests remove nothing', `const b = mod.createTokenBucket({ capacity: 1, refillPerSecond: 1, now }); b.take(); b.take(); b.take(); t += 1000; assert.equal(b.take().allowed, true);`],
    ],
    hints: ['Store `tokens` and the time of the last refill in the closure.', 'Refill at the start of every `take`, capped at `capacity`.', 'The wait is `(cost - tokens) / refillPerSecond` seconds.'],
    why: 'A token bucket allows short bursts (up to `capacity`) while enforcing an average rate (`refillPerSecond`), which matches how real users behave. Refilling lazily on each call avoids timers entirely. Returning `retryAfterMs` gives you the `Retry-After` header for a `429` response, so well-behaved clients know exactly when to come back.',
    skills: ['rate-limiting', 'closures'],
  }),
  tested({
    slug: 'fixed-window', title: 'A fixed-window limiter per client',
    prompt: 'Export `createFixedWindowLimiter({ limit, windowMs, now })`. It returns `{ allow(key) }`. Time is divided into windows `Math.floor(now() / windowMs)`. Each key may make `limit` allowed calls per window; `allow` returns `true` and counts the call, or `false` once the key has used its limit in the current window. Counts reset when a new window starts.',
    fn: 'createFixedWindowLimiter', params: '{ limit, windowMs, now }',
    sol: code`
      export function createFixedWindowLimiter({ limit, windowMs, now }) {
        const counts = new Map();
        return {
          allow(key) {
            const window = Math.floor(now() / windowMs);
            const entry = counts.get(key);
            if (!entry || entry.window !== window) {
              counts.set(key, { window, count: 1 });
              return true;
            }
            if (entry.count >= limit) return false;
            entry.count += 1;
            return true;
          },
        };
      }`,
    pre: `let t = 0; const now = () => t;`,
    tests: [
      ['limits each key within a window', `const l = mod.createFixedWindowLimiter({ limit: 2, windowMs: 1000, now }); assert.deepStrictEqual([l.allow('a'), l.allow('a'), l.allow('a')], [true, true, false]); assert.equal(l.allow('b'), true);`],
      ['resets in the next window', `const l = mod.createFixedWindowLimiter({ limit: 1, windowMs: 1000, now }); t = 999; assert.equal(l.allow('a'), true); assert.equal(l.allow('a'), false); t = 1000; assert.equal(l.allow('a'), true);`],
      ['the boundary burst problem is real', `const l = mod.createFixedWindowLimiter({ limit: 3, windowMs: 1000, now }); t = 990; const first = [l.allow('x'), l.allow('x'), l.allow('x')]; t = 1010; const second = [l.allow('x'), l.allow('x'), l.allow('x')]; assert.deepStrictEqual([...first, ...second], [true, true, true, true, true, true]);`],
    ],
    hints: ['Store `{ window, count }` per key.', 'A different window number means start counting again.'],
    why: 'Fixed windows are the simplest limiter and need only a counter per key, which is why they are common in Redis with `INCR` and `EXPIRE`. The third test shows their weakness: a client can send double the limit across a window boundary. A token bucket or sliding window smooths that out, which is the trade-off interviewers want you to name.',
    skills: ['rate-limiting'],
    reviewOf: ref(M, 'api-design', 'token-bucket'),
  }),
  writtenEx({
    slug: 'explain-rest-graphql', title: 'REST or GraphQL?', difficulty: 2,
    prompt: 'An interviewer asks: "When would you choose GraphQL over REST for a new product API, and what would worry you about it?" Write your spoken answer, with at least two points on each side.',
    starter: 'Choose GraphQL when:\n\nPrefer REST when:\n\nWhat worries me:\n',
    solution: 'Choose GraphQL when many different clients (web, iOS, partner apps) need different slices of the same connected data, and over-fetching or many round trips hurt, for example a mobile screen that needs a user, their last orders, and each order\'s items in one request. The typed schema also gives strong tooling and a single evolving contract without versioned URLs.\n\nPrefer REST when the API is resource-shaped and public, when HTTP caching matters (GET URLs cache naturally at CDNs and browsers), when you want simple per-endpoint rate limits and monitoring, or when the team is small and the clients are few.\n\nWorries: N+1 queries in resolvers (fix with DataLoader-style batching), expensive or deeply nested queries from clients (need depth and complexity limits, or persisted queries), harder caching because everything is POST /graphql, authorization that must be enforced per field rather than per route, and error handling that returns 200 with an errors array.',
    rubric: [
      { id: 'graphql-strengths', label: 'Gives concrete GraphQL strengths such as client-chosen fields, fewer round trips, or a typed schema.' },
      { id: 'rest-strengths', label: 'Gives concrete REST strengths such as HTTP caching, simplicity, or per-endpoint limits and monitoring.' },
      { id: 'risks', label: 'Names at least two GraphQL risks: N+1 resolvers, query cost limits, caching, or field-level authorization.' },
      { id: 'context', label: 'Ties the decision to context (clients, team, data shape) instead of declaring one universally better.' },
    ],
    hints: ['Think about who the clients are and how the data is shaped.'],
    explanation: 'Interviewers are not looking for a winner. They want trade-offs tied to a situation and evidence that you know the operational costs of each choice.',
  }),
]);

export default module_(M, 'HTTP & APIs', [httpSemantics, apiDesign]);
