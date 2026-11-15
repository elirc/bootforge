// "Systems view" lesson for api-design: API gateways, versioning across services and
// pagination at scale. Gateways, upstream services and shards are SIMULATED as plain
// functions and objects (no network), with time passed in explicitly.
import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';

const ID = 'api-design/evolution-robustness/systems-view';

const ROUTES = [
  { prefix: '/api', service: 'legacy' },
  { prefix: '/api/users', service: 'users' },
  { prefix: '/api/orders', service: 'orders' },
  { prefix: '/api/users/admin', service: 'admin' },
];

const KEYS = { 'key-acme-1': 'acme', 'key-globex-9': 'globex' };

const ERR = (status, codeName, message) => ({ status, body: { error: { code: codeName, message } } });

export default lesson(
  'systems-view',
  'Systems view: APIs at scale',
  `
## One public API in front of many services

So far each API in this course was a single program. At scale, the public API is usually a front door, an **API gateway**, in front of many internal services: users, orders, search, billing. Clients see one consistent contract. Behind it, requests are authenticated, rate limited, routed, translated between versions and sometimes fanned out to several services at once. Every one of those jobs is a technique you built earlier in this course. In this lesson the gateway and the services are **simulated** as plain functions: an upstream service is a function from a request object to a response object, and time is passed in as a number.

- **Routing** is *Route Patterns & Matching* at the edge: the gateway picks a service by the longest matching path prefix and strips it before forwarding.
- **Authentication and rate limiting** move to the gateway so every service gets them consistently. The token bucket from *Rate Limiting as Pure Steps* now runs **per tenant**, and failures use the error envelopes from *Error Envelopes & Domain Mapping*.
- **Request ids** make one client call traceable across every service it touches.
- **Versioning across services**: the public v1 contract can stay frozen while services move on. The gateway translates, exactly like \`migrateV1toV2\` in *Versioning & Payload Migration*.
- **Pagination at scale**: when data is sharded, one page is merged from several shards, and the cursor has to remember a position **per shard**. That only works with the keyset cursors from *Cursor Pagination*. Offsets cannot be merged.
- **Retries through proxies**: gateways and clients retry timeouts. The idempotency keys from *Idempotency & Optimistic Concurrency* are what make retrying a POST safe. HTTP & REST taught which methods are idempotent by definition.

### Worked example: a gateway as a pipeline

\`\`\`js
function handle(req) {
  const auth = authenticate(req.headers, KEYS);       // 401 envelope or { tenant }
  if (!auth.ok) return auth;
  const hit = routeToService(req.path, ROUTES);       // longest prefix wins
  if (!hit) return { status: 404, body: { error: { code: 'NOT_FOUND', message: 'no route' } } };
  return upstreams[hit.service]({ ...req, path: hit.upstreamPath, tenant: auth.tenant });
}
\`\`\`

Line by line: authentication runs first, so unauthenticated traffic never reaches a service. Routing finds the owning service and the path that service expects (\`/api/users/42\` becomes \`/42\` for the users service). The request is forwarded with the tenant attached, so services trust the gateway's identity decision instead of re-parsing credentials. Each step returns early with a consistent error envelope. It is the Express middleware chain from course 10, moved to the edge of the whole system.

### Common mistakes

- Putting business validation in the gateway. It belongs to the service that owns the data. The gateway handles cross-cutting concerns: identity, limits, routing, ids.
- Prefix matching without a segment boundary, so \`/api/users\` also captures \`/api/usersettings\`.
- Using OFFSET pagination across shards. Page 1000 then needs every shard to produce 1000 pages' worth of rows. Use per-shard keyset cursors.
- Retrying a timed-out POST at the gateway without an idempotency key, which turns one payment into two.
- Failing the whole page when an optional backend (recommendations) is down instead of returning a degraded response.
`,
  [
    quiz({
      slug: 'quiz-gateway-responsibilities',
      prompt: 'Which responsibility belongs in an API gateway rather than in the individual services behind it?',
      options: [
        'Verifying API keys, applying per-tenant rate limits and assigning request ids, since every service needs them identically',
        'Checking that an order\'s quantity does not exceed stock',
        'Deciding which fields of a user record a support agent may edit, since every service needs exactly the same permission rules',
        'Validating that a shipping address has a postal code',
      ],
      answer: 0,
      skills: ['system-design', 'rate-limiting'],
      hints: ['Which of these depends on the business data a service owns, and which is the same for every request?'],
      explanation:
        'Gateways handle cross-cutting concerns that are identical for every request and every service: identity, limits, routing and tracing ids. Rules that depend on a service\'s own data, such as stock levels, field-level permissions or address validation, belong in that service, which owns the data and its invariants. Putting business rules in the gateway couples it to every team\'s domain and makes it a bottleneck for change.',
    }),
    quiz({
      slug: 'quiz-sharded-offset',
      prompt:
        'Orders are spread over 4 shards. A client asks for `?offset=50000&limit=50`, sorted by id. Why is that expensive, and what replaces it?',
      options: [
        'Each shard must return its first 50,050 rows so the gateway can merge and skip 50,000. A keyset cursor that stores the last id seen per shard lets each shard return just the next 50',
        'It is not expensive, because each shard can skip 12,500 rows on its own',
        'OFFSET fails on sharded data, so the database returns an error',
        'The gateway should cache all orders in memory to make offsets cheap',
      ],
      answer: 0,
      skills: ['system-design', 'pagination'],
      hints: ['Can a single shard know how many of the first 50,000 global rows it holds?'],
      explanation:
        'No shard knows its share of the first 50,000 rows in global order, so each must send up to offset + limit rows for the merge, and the work grows with page depth. A keyset cursor sidesteps this: it records the last id taken from each shard, and every shard answers WHERE id > ? LIMIT 50 using its index. This is the Cursor Pagination lesson\'s argument, multiplied by the number of shards.',
    }),
    quiz({
      slug: 'quiz-gateway-retry-post',
      prompt:
        'The gateway times out after 2 s waiting for the payments service and automatically retries `POST /payments`. The first attempt actually succeeded after 2.5 s. What prevents a double charge?',
      options: [
        'The client\'s Idempotency-Key header: the payments service recognizes the repeated key and replays the stored result instead of charging again',
        'POST is idempotent by definition in HTTP',
        'The gateway\'s timeout cancels the first request inside the payments service, so the retry is the only charge that actually runs and nothing is duplicated',
        'Returning 504 to the client after the retry',
      ],
      answer: 0,
      skills: ['system-design', 'idempotency'],
      hints: ['Does a timeout tell the gateway whether the first attempt was applied?'],
      explanation:
        'A timeout means "unknown outcome", not "failed". The first request may still complete. POST is not idempotent by definition (HTTP & REST), so a blind retry can create a second payment. With an idempotency key, the second attempt is recognized and answered with the stored result, which is exactly the idempotentCreate pattern from this course. Gateways should only auto-retry idempotent methods or requests that carry a key.',
    }),
    quiz({
      slug: 'quiz-version-at-edge',
      prompt:
        'Mobile apps in the field still call the public v1 user API (`full_name`). The users service has moved to an internal model with `name`. Which approach keeps old apps working without freezing the service?',
      options: [
        'Keep v1 as a stable public contract and translate at the gateway or an adapter layer: map v1 requests to the internal model and responses back',
        'Change v1 to return `name` and ask users to update their apps',
        'Make the users service keep both field names in its database forever, writing every change to both columns so v1 and v2 readers each find their own field',
        'Remove v1 the day v2 ships',
      ],
      answer: 0,
      skills: ['system-design', 'api-evolution'],
      hints: ['Where can the mapping live so that only one place knows about the old shape?'],
      explanation:
        'A public contract is a promise to clients you do not control, such as installed mobile apps. Translating at the edge confines the old shape to one adapter, so the internal service evolves freely, using the same migration functions as Versioning & Payload Migration. Changing v1 in place breaks deployed clients, and duplicating fields in storage spreads legacy concerns into the data model.',
    }),
    outputEx({
      slug: 'output-prefix-routing',
      title: 'Longest-prefix routing',
      code: code`
        const routes = [['/api', 'legacy'], ['/api/users', 'users'], ['/api/users/admin', 'admin']];
        function route(path) {
          let best = null;
          for (const [prefix, service] of routes) {
            const matches = path === prefix || path.startsWith(prefix + '/');
            if (matches && (!best || prefix.length > best[0].length)) best = [prefix, service];
          }
          return best ? best[1] + ' ' + (path.slice(best[0].length) || '/') : 'no route';
        }
        for (const p of ['/api/users/7', '/api/usersx', '/api/users/admin', '/status']) console.log(route(p));
      `,
      skills: ['system-design'],
      hints: ['A prefix matches only at a segment boundary: equal, or followed by a slash.'],
      explanation:
        '/api/users/7 matches /api and /api/users, and the longer one wins, forwarding /7. /api/usersx does not match /api/users because the next character is not a slash, so it falls to legacy. /api/users/admin equals the admin prefix exactly, so the stripped path is empty and becomes /. /status matches nothing. Longest-prefix-at-a-boundary is the same specificity rule as sort-routes in Route Patterns & Matching.',
    }),
    outputEx({
      slug: 'output-shard-cursor',
      title: 'An opaque cursor with per-shard positions',
      code: code`
        const cursor = { s0: 41, s1: 17, s2: 0 };
        const encoded = Buffer.from(JSON.stringify(cursor)).toString('base64url');
        console.log(encoded.includes('{'), /^[A-Za-z0-9_-]+$/.test(encoded));
        const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
        console.log(decoded.s1);
        console.log(Object.keys(decoded).join(','));
      `,
      skills: ['system-design', 'pagination'],
      hints: ['base64url output uses only letters, digits, - and _.', 'Decoding reverses the encoding exactly.'],
      explanation:
        'The cursor holds one keyset position per shard, then is serialized and base64url-encoded so clients treat it as an opaque token, as in Cursor Pagination. The encoded form contains no braces and only URL-safe characters, so it can go straight into a query string. Decoding restores the exact positions, and the gateway can resume every shard where it stopped. Opaqueness also means the backend can later add shards to the cursor without breaking clients.',
    }),
    outputEx({
      slug: 'output-fanout-settled',
      title: 'Fan-out with a failing backend',
      code: code`
        const calls = {
          user: Promise.resolve({ id: 7, name: 'Ada' }),
          orders: Promise.reject(new Error('orders timeout')),
          recs: Promise.resolve(['book']),
        };
        const names = Object.keys(calls);
        const settled = await Promise.allSettled(Object.values(calls));
        const body = { degraded: [] };
        settled.forEach((r, i) => {
          if (r.status === 'fulfilled') body[names[i]] = r.value;
          else {
            body[names[i]] = null;
            body.degraded.push(names[i] + ': ' + r.reason.message);
          }
        });
        console.log(JSON.stringify(body));
      `,
      skills: ['system-design', 'reliability'],
      hints: ['allSettled never rejects. It reports each promise\'s outcome in input order.'],
      explanation:
        'Promise.allSettled from Async JavaScript waits for every backend and reports each outcome instead of failing fast like Promise.all. The aggregator copies successful values, records the failure in degraded and fills the failed slot with null, so the client still gets a useful page. Key order in the JSON follows insertion: degraded was created first, then user, orders and recs were added in order.',
    }),
    fnEx({
      slug: 'route-to-service',
      title: 'Gateway routing by prefix',
      prompt: code`
        Export \`routeToService(path, routes)\`. \`routes\` is an array of \`{ prefix, service }\`. A prefix matches when \`path === prefix\` or \`path\` starts with \`prefix + '/'\` (a segment boundary). Choose the **longest** matching prefix and return \`{ service, upstreamPath }\`, where \`upstreamPath\` is the path with the prefix removed, or \`'/'\` if nothing remains. Return \`null\` when no prefix matches.

        Tests use these routes: ${JSON.stringify(ROUTES)}
      `,
      fn: 'routeToService',
      cases: [
        { args: ['/api/users/42', ROUTES], expect: { service: 'users', upstreamPath: '/42' } },
        { args: ['/api/users', ROUTES], expect: { service: 'users', upstreamPath: '/' } },
        { args: ['/api/usersettings', ROUTES], expect: { service: 'legacy', upstreamPath: '/usersettings' } },
        { args: ['/api/users/admin/roles', ROUTES], expect: { service: 'admin', upstreamPath: '/roles' } },
        { args: ['/api/orders/7/items', ROUTES], expect: { service: 'orders', upstreamPath: '/7/items' } },
        { args: ['/health', ROUTES], expect: null },
      ],
      starter: code`
        export function routeToService(path, routes) {
          // segment-boundary match, longest prefix wins
        }
      `,
      solution: code`
        export function routeToService(path, routes) {
          let best = null;
          for (const r of routes) {
            const matches = path === r.prefix || path.startsWith(r.prefix + '/');
            if (matches && (!best || r.prefix.length > best.prefix.length)) best = r;
          }
          if (!best) return null;
          return { service: best.service, upstreamPath: path.slice(best.prefix.length) || '/' };
        }
      `,
      skills: ['system-design'],
      hints: [
        'Test each route with path === prefix || path.startsWith(prefix + "/").',
        'Keep the matching route with the greatest prefix length, then slice it off the path.',
      ],
      explanation:
        'Prefix routing lets each team own a slice of the URL space while clients see one host. The segment-boundary check prevents /api/users from swallowing /api/usersettings, and longest-match lets a more specific service (admin) carve a sub-tree out of a broader one. Stripping the prefix means services do not need to know where the gateway mounted them, so they can be moved without code changes.',
    }),
    fnEx({
      slug: 'gateway-authenticate',
      title: 'Authenticate at the edge',
      prompt: code`
        Export \`authenticate(headers, keys)\`. \`headers\` has lowercase names, and \`keys\` maps API keys to tenant names.

        - Missing \`authorization\`, or a value not starting with \`'Bearer '\`: return \`{ status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'missing API key' } } }\`
        - A key not present **as an own property** of \`keys\`: return \`{ status: 401, body: { error: { code: 'INVALID_API_KEY', message: 'unknown API key' } } }\`
        - Otherwise: return \`{ ok: true, tenant }\`

        Tests use \`keys = ${JSON.stringify(KEYS)}\`.
      `,
      fn: 'authenticate',
      cases: [
        { args: [{ authorization: 'Bearer key-acme-1' }, KEYS], expect: { ok: true, tenant: 'acme' } },
        { args: [{ authorization: 'Bearer key-globex-9', accept: 'application/json' }, KEYS], expect: { ok: true, tenant: 'globex' } },
        { args: [{}, KEYS], expect: ERR(401, 'UNAUTHENTICATED', 'missing API key') },
        { args: [{ authorization: 'Basic abc' }, KEYS], expect: ERR(401, 'UNAUTHENTICATED', 'missing API key') },
        { args: [{ authorization: 'Bearer key-nope' }, KEYS], expect: ERR(401, 'INVALID_API_KEY', 'unknown API key') },
        { args: [{ authorization: 'Bearer toString' }, KEYS], expect: ERR(401, 'INVALID_API_KEY', 'unknown API key') },
      ],
      starter: code`
        export function authenticate(headers, keys) {
          // your code here
        }
      `,
      solution: code`
        export function authenticate(headers, keys) {
          const auth = headers.authorization;
          if (typeof auth !== 'string' || !auth.startsWith('Bearer ')) {
            return { status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'missing API key' } } };
          }
          const key = auth.slice('Bearer '.length);
          if (!Object.hasOwn(keys, key)) {
            return { status: 401, body: { error: { code: 'INVALID_API_KEY', message: 'unknown API key' } } };
          }
          return { ok: true, tenant: keys[key] };
        }
      `,
      skills: ['system-design', 'error-contracts'],
      hints: [
        'Check the Bearer prefix first, then slice it off to get the key.',
        'Use Object.hasOwn(keys, key): a plain `key in keys` check would accept "toString".',
      ],
      explanation:
        'Authenticating once at the gateway means every service receives a trusted tenant instead of re-implementing credential parsing, which is the bearer-token idea from Security & Auth applied system-wide. The two distinct error codes follow this course\'s envelope rules, so clients can tell "you sent nothing" from "what you sent is wrong". The toString case is a real bug class: keys inherited from Object.prototype must never authenticate anyone.',
    }),
    codeEx({
      slug: 'ensure-request-id',
      title: 'Propagate a request id',
      prompt: code`
        A request id lets you follow one client call through every service's logs. Export \`ensureRequestId(headers, nextId)\` returning a **new** headers object with an \`x-request-id\`:

        - If \`headers['x-request-id']\` is a string matching \`/^[A-Za-z0-9-]{8,64}$/\`, keep it and **do not** call \`nextId\`.
        - Otherwise (missing or malformed, since clients cannot be trusted to send log-safe values), set it to \`nextId()\`.

        Do not mutate \`headers\`.
      `,
      starter: code`
        export function ensureRequestId(headers, nextId) {
          // your code here
        }
      `,
      solution: code`
        export function ensureRequestId(headers, nextId) {
          const incoming = headers['x-request-id'];
          const valid = typeof incoming === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(incoming);
          return { ...headers, 'x-request-id': valid ? incoming : nextId() };
        }
      `,
      tests: [
        {
          name: 'keeps a valid incoming id without generating one',
          code: `
assert.equal(typeof mod.ensureRequestId, 'function', 'export a function named ensureRequestId');
let calls = 0;
const nextId = () => { calls++; return 'gen-' + calls; };
const h = { 'x-request-id': 'abc-12345', accept: 'json' };
assert.deepStrictEqual(mod.ensureRequestId(h, nextId), { 'x-request-id': 'abc-12345', accept: 'json' });
assert.equal(calls, 0, 'nextId must not be called when the incoming id is valid');
`,
        },
        {
          name: 'replaces missing or malformed ids, without mutating the input',
          code: `
assert.equal(typeof mod.ensureRequestId, 'function', 'export a function named ensureRequestId');
let n = 0;
const nextId = () => 'req-0000000' + (++n);
const h1 = { accept: 'json' };
assert.deepStrictEqual(mod.ensureRequestId(h1, nextId), { accept: 'json', 'x-request-id': 'req-00000001' });
assert.deepStrictEqual(h1, { accept: 'json' }, 'do not mutate the input headers');
assert.equal(mod.ensureRequestId({ 'x-request-id': 'short' }, nextId)['x-request-id'], 'req-00000002', 'too short');
assert.equal(mod.ensureRequestId({ 'x-request-id': 'bad id\\nINJECTED' }, nextId)['x-request-id'], 'req-00000003', 'unsafe characters');
assert.equal(mod.ensureRequestId({ 'x-request-id': 'a'.repeat(65) }, nextId)['x-request-id'], 'req-00000004', 'too long');
`,
        },
      ],
      skills: ['system-design', 'observability'],
      hints: [
        'Validate with typeof === "string" and the regex, then build { ...headers, "x-request-id": ... }.',
        'Call nextId() only in the invalid branch.',
      ],
      explanation:
        'Correlation ids are the cheapest observability tool there is: the gateway stamps every request, every service logs and forwards the id, and one search finds a request\'s whole path. Accepting a valid incoming id lets callers trace across system boundaries, while validating it stops clients from injecting newlines or huge values into your logs. The injected nextId keeps the function deterministic in tests.',
    }),
    codeEx({
      slug: 'tenant-rate-limit',
      title: 'Per-tenant token buckets at the gateway',
      prompt: code`
        Move the token bucket from *Rate Limiting as Pure Steps* to the gateway, with **one bucket per tenant**. Recall the bucket step: given \`{ tokens, lastRefill }\` and \`{ capacity, refillPerSec }\`, refill \`tokens + (max(0, now - lastRefill) / 1000) * refillPerSec\`, capped at \`capacity\`. If at least 1 token remains, spend one and allow. Otherwise deny and keep the fractional tokens. \`lastRefill\` becomes \`now\` either way.

        Export \`tenantLimit(buckets, tenant, nowMs, config)\`. \`buckets\` maps tenant names to bucket states. A tenant with no bucket yet starts full: \`{ tokens: capacity, lastRefill: nowMs }\`. Return \`{ buckets, allowed, retryAfterMs }\`, where \`buckets\` is a **new** object containing the tenant's updated state (do not mutate the input), and \`retryAfterMs\` is \`0\` when allowed, else \`Math.ceil((1 - tokens) * 1000 / refillPerSec)\`.
      `,
      starter: code`
        export function tenantLimit(buckets, tenant, nowMs, config) {
          // your code here
        }
      `,
      solution: code`
        export function tenantLimit(buckets, tenant, nowMs, config) {
          const prev = buckets[tenant] ?? { tokens: config.capacity, lastRefill: nowMs };
          const elapsed = Math.max(0, nowMs - prev.lastRefill);
          const tokens = Math.min(config.capacity, prev.tokens + (elapsed / 1000) * config.refillPerSec);
          if (tokens >= 1) {
            return { buckets: { ...buckets, [tenant]: { tokens: tokens - 1, lastRefill: nowMs } }, allowed: true, retryAfterMs: 0 };
          }
          return {
            buckets: { ...buckets, [tenant]: { tokens, lastRefill: nowMs } },
            allowed: false,
            retryAfterMs: Math.ceil(((1 - tokens) * 1000) / config.refillPerSec),
          };
        }
      `,
      tests: [
        {
          name: 'a burst drains one tenant\'s bucket while another tenant is unaffected',
          code: `
assert.equal(typeof mod.tenantLimit, 'function', 'export a function named tenantLimit');
const cfg = { capacity: 2, refillPerSec: 1 };
let b = {};
let r = mod.tenantLimit(b, 'acme', 0, cfg); b = r.buckets;
assert.deepStrictEqual([r.allowed, r.retryAfterMs], [true, 0]);
r = mod.tenantLimit(b, 'acme', 0, cfg); b = r.buckets;
assert.equal(r.allowed, true);
r = mod.tenantLimit(b, 'acme', 0, cfg); b = r.buckets;
assert.deepStrictEqual([r.allowed, r.retryAfterMs], [false, 1000]);
r = mod.tenantLimit(b, 'acme', 250, cfg); b = r.buckets;
assert.deepStrictEqual([r.allowed, r.retryAfterMs], [false, 750], 'a quarter token has refilled');
r = mod.tenantLimit(b, 'globex', 250, cfg); b = r.buckets;
assert.equal(r.allowed, true, 'globex has its own full bucket');
r = mod.tenantLimit(b, 'acme', 1250, cfg); b = r.buckets;
assert.equal(r.allowed, true);
assert.deepStrictEqual(b, { acme: { tokens: 0.25, lastRefill: 1250 }, globex: { tokens: 1, lastRefill: 250 } });
`,
        },
        {
          name: 'does not mutate the buckets it was given, and caps refill at capacity',
          code: `
assert.equal(typeof mod.tenantLimit, 'function', 'export a function named tenantLimit');
const before = { acme: { tokens: 0, lastRefill: 0 } };
const r = mod.tenantLimit(before, 'acme', 60000, { capacity: 3, refillPerSec: 2 });
assert.deepStrictEqual(before, { acme: { tokens: 0, lastRefill: 0 } }, 'input must be unchanged');
assert.deepStrictEqual(r.buckets, { acme: { tokens: 2, lastRefill: 60000 } }, 'refill is capped at capacity, then one token is spent');
assert.equal(r.allowed, true);
`,
        },
      ],
      skills: ['system-design', 'rate-limiting'],
      hints: [
        'Look up buckets[tenant], defaulting to a full bucket, then apply the familiar bucket step.',
        'Return { ...buckets, [tenant]: newState } so the input object is untouched.',
      ],
      explanation:
        'The algorithm is unchanged. What the gateway adds is the key: limits are per tenant, so one noisy customer exhausts only its own bucket. Keeping the state map immutable and the clock injected means the exact same function could run against a shared store such as Redis in production. retryAfterMs is how long until one whole token exists, which becomes the Retry-After header from the rate-limiting lesson.',
    }),
    codeEx({
      slug: 'translate-v1-at-gateway',
      title: 'Translate v1 at the edge',
      prompt: code`
        The public v1 user contract is frozen, while the internal users service uses a newer model. Export two translators:

        - \`v1RequestToInternal(body)\`: \`{ full_name, email_address, marketing_opt_in? }\` becomes \`{ name, email, preferences: { marketing } }\`, with \`marketing\` defaulting to \`false\` when \`marketing_opt_in\` is absent.
        - \`internalToV1Response(user)\`: \`{ id, name, email, preferences: { marketing }, createdAt, ...anything else }\` becomes **exactly** \`{ id, full_name, email_address, marketing_opt_in, created_at }\`. Internal-only fields must not leak to the public API.
      `,
      starter: code`
        export function v1RequestToInternal(body) {
          // your code here
        }

        export function internalToV1Response(user) {
          // your code here
        }
      `,
      solution: code`
        export function v1RequestToInternal(body) {
          return {
            name: body.full_name,
            email: body.email_address,
            preferences: { marketing: body.marketing_opt_in ?? false },
          };
        }

        export function internalToV1Response(user) {
          return {
            id: user.id,
            full_name: user.name,
            email_address: user.email,
            marketing_opt_in: user.preferences.marketing,
            created_at: user.createdAt,
          };
        }
      `,
      tests: [
        {
          name: 'v1 requests map to the internal model',
          code: `
assert.equal(typeof mod.v1RequestToInternal, 'function', 'export a function named v1RequestToInternal');
assert.deepStrictEqual(mod.v1RequestToInternal({ full_name: 'Ada Lovelace', email_address: 'ada@example.com', marketing_opt_in: true }), { name: 'Ada Lovelace', email: 'ada@example.com', preferences: { marketing: true } });
assert.deepStrictEqual(mod.v1RequestToInternal({ full_name: 'Grace', email_address: 'g@example.com' }), { name: 'Grace', email: 'g@example.com', preferences: { marketing: false } });
`,
        },
        {
          name: 'internal users map back to exactly the v1 shape',
          code: `
assert.equal(typeof mod.internalToV1Response, 'function', 'export a function named internalToV1Response');
const user = { id: 7, name: 'Ada', email: 'ada@example.com', preferences: { marketing: false }, createdAt: '2024-03-10T10:00:00.000Z', riskScore: 0.93, passwordHash: 'x' };
assert.deepStrictEqual(mod.internalToV1Response(user), { id: 7, full_name: 'Ada', email_address: 'ada@example.com', marketing_opt_in: false, created_at: '2024-03-10T10:00:00.000Z' });
`,
        },
        {
          name: 'a round trip preserves what v1 can express',
          code: `
assert.equal(typeof mod.v1RequestToInternal, 'function', 'export a function named v1RequestToInternal');
const req = { full_name: 'Linus', email_address: 'l@example.com', marketing_opt_in: true };
const internal = { id: 1, createdAt: 'T', ...mod.v1RequestToInternal(req) };
const back = mod.internalToV1Response(internal);
assert.deepStrictEqual({ full_name: back.full_name, email_address: back.email_address, marketing_opt_in: back.marketing_opt_in }, req);
`,
        },
      ],
      skills: ['system-design', 'api-evolution'],
      hints: [
        'Map fields explicitly in both directions; use ?? false for the missing opt-in.',
        'Build the v1 response field by field instead of spreading the user, so riskScore and passwordHash cannot leak.',
      ],
      explanation:
        'The gateway (or an adapter in front of the service) owns the old contract, so the users service never sees full_name and v1 clients never see the internal model. These are the migrateV1toV2 and DTO-mapping skills from earlier lessons, placed at a system boundary. Building the response explicitly instead of spreading is an allow-list: new internal fields stay private by default, which is the safe direction for a public API.',
    }),
    fnEx({
      slug: 'merge-shard-pages',
      title: 'One page from many shards',
      prompt: code`
        Records are sharded, and the gateway serves one globally ordered, cursor-paged list. Each shard has already returned its next items after its own cursor. Export \`mergeShardPages(shards, limit)\`, where \`shards\` is an array of \`{ after, items }\`, \`items\` are sorted by numeric \`id\` ascending, and ids are unique across shards.

        Return \`{ items, cursor }\`:
        - \`items\`: the \`limit\` smallest-id items across all shards, in id order
        - \`cursor\`: an array with one entry per shard, the id of that shard's **last item included** in \`items\`, or its previous \`after\` if none of its items were included
      `,
      fn: 'mergeShardPages',
      cases: [
        {
          args: [[{ after: 0, items: [{ id: 2 }, { id: 5 }, { id: 9 }] }, { after: 0, items: [{ id: 1 }, { id: 3 }, { id: 4 }] }, { after: 0, items: [{ id: 7 }] }], 4],
          expect: { items: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }], cursor: [2, 4, 0] },
        },
        {
          args: [[{ after: 2, items: [{ id: 5 }, { id: 9 }] }, { after: 4, items: [] }, { after: 0, items: [{ id: 7 }] }], 4],
          expect: { items: [{ id: 5 }, { id: 7 }, { id: 9 }], cursor: [9, 4, 7] },
        },
        {
          args: [[{ after: 10, items: [{ id: 11, v: 'a' }, { id: 14, v: 'b' }] }, { after: 12, items: [{ id: 13, v: 'c' }] }], 2],
          expect: { items: [{ id: 11, v: 'a' }, { id: 13, v: 'c' }], cursor: [11, 13] },
        },
        { args: [[{ after: 3, items: [] }], 5], expect: { items: [], cursor: [3] } },
      ],
      starter: code`
        export function mergeShardPages(shards, limit) {
          // merge by id, take limit, then work out each shard's new position
        }
      `,
      solution: code`
        export function mergeShardPages(shards, limit) {
          const tagged = shards.flatMap((s, i) => s.items.map((item) => ({ item, shard: i })));
          tagged.sort((a, b) => a.item.id - b.item.id);
          const taken = tagged.slice(0, limit);
          const cursor = shards.map((s) => s.after);
          for (const t of taken) cursor[t.shard] = t.item.id;
          return { items: taken.map((t) => t.item), cursor };
        }
      `,
      skills: ['system-design', 'pagination'],
      hints: [
        'Tag each item with its shard index before merging, so you know where it came from.',
        'Start the cursor as each shard\'s after value, then overwrite it with the id of every taken item from that shard (the last one wins, since items are in order).',
      ],
      explanation:
        'Each shard answers a cheap keyset query (WHERE id > after ORDER BY id LIMIT n), and the gateway merges and keeps the global first n. The new cursor must remember a position per shard, because shard 1 may contribute three items to this page and shard 3 none. Items that were fetched but not taken (9 in the first page) are simply fetched again next time. Encoding that cursor array opaquely gives clients one token for the whole sharded collection.',
    }),
    fnEx({
      slug: 'aggregate-profile',
      title: 'A degraded fan-out response',
      prompt: code`
        A profile endpoint fans out to three services. Their outcomes arrive in \`Promise.allSettled\` shape: \`{ status: 'fulfilled', value }\` or \`{ status: 'rejected', reason }\`. Export \`aggregateProfile({ user, orders, recommendations })\`:

        - \`user\` is required. If it was rejected, return \`{ status: 502, body: { error: { code: 'UPSTREAM_UNAVAILABLE', message: 'users service failed' } } }\`.
        - Otherwise return \`{ status: 200, body: { user, orders, recommendations, degraded } }\`, using each fulfilled value, \`[]\` for a rejected optional part, and \`degraded\` listing the rejected optional parts in the order \`'orders'\`, \`'recommendations'\`.
      `,
      fn: 'aggregateProfile',
      cases: [
        {
          args: [{ user: { status: 'fulfilled', value: { id: 7, name: 'Ada' } }, orders: { status: 'fulfilled', value: [{ id: 1 }] }, recommendations: { status: 'fulfilled', value: ['book'] } }],
          expect: { status: 200, body: { user: { id: 7, name: 'Ada' }, orders: [{ id: 1 }], recommendations: ['book'], degraded: [] } },
        },
        {
          args: [{ user: { status: 'fulfilled', value: { id: 7, name: 'Ada' } }, orders: { status: 'rejected', reason: 'timeout' }, recommendations: { status: 'fulfilled', value: ['book'] } }],
          expect: { status: 200, body: { user: { id: 7, name: 'Ada' }, orders: [], recommendations: ['book'], degraded: ['orders'] } },
        },
        {
          args: [{ user: { status: 'fulfilled', value: { id: 8 } }, orders: { status: 'rejected', reason: 'x' }, recommendations: { status: 'rejected', reason: 'y' } }],
          expect: { status: 200, body: { user: { id: 8 }, orders: [], recommendations: [], degraded: ['orders', 'recommendations'] } },
        },
        {
          args: [{ user: { status: 'rejected', reason: 'down' }, orders: { status: 'fulfilled', value: [] }, recommendations: { status: 'fulfilled', value: [] } }],
          expect: ERR(502, 'UPSTREAM_UNAVAILABLE', 'users service failed'),
        },
      ],
      starter: code`
        export function aggregateProfile({ user, orders, recommendations }) {
          // required vs optional parts
        }
      `,
      solution: code`
        export function aggregateProfile({ user, orders, recommendations }) {
          if (user.status !== 'fulfilled') {
            return { status: 502, body: { error: { code: 'UPSTREAM_UNAVAILABLE', message: 'users service failed' } } };
          }
          const degraded = [];
          const part = (name, r) => {
            if (r.status === 'fulfilled') return r.value;
            degraded.push(name);
            return [];
          };
          const o = part('orders', orders);
          const rec = part('recommendations', recommendations);
          return { status: 200, body: { user: user.value, orders: o, recommendations: rec, degraded } };
        }
      `,
      skills: ['system-design', 'reliability'],
      hints: [
        'Handle the required user first and return the 502 envelope early.',
        'A small helper that returns the value or [] and records the name keeps the two optional parts consistent.',
      ],
      explanation:
        'Graceful degradation means deciding in advance which parts of a response are essential. Without the user there is no profile, so the gateway reports 502 (a bad upstream) in the standard envelope. Orders and recommendations are nice to have, so their failure produces a partial 200 with an explicit degraded list, letting the client show a "couldn\'t load orders" notice instead of an error page.',
    }),
    codeEx({
      slug: 'forward-once',
      title: 'Idempotent forwarding at the gateway',
      prompt: code`
        The gateway may retry, and clients certainly do. Export \`forwardOnce(store, req, forward)\`, where \`store\` is a \`Map\`, \`req\` is \`{ method, path, headers, body }\` and \`forward(req)\` calls the upstream and returns \`{ status, headers, body }\`. This is the idempotent-create idea from earlier in this module, moved to the edge:

        - If \`req.method !== 'POST'\` or there is no \`headers['idempotency-key']\`, just return \`forward(req)\`.
        - The request's fingerprint is \`JSON.stringify([method, path, body])\`.
        - If the key is already in \`store\`: with the **same** fingerprint, return the stored response with an extra header \`'idempotent-replay': 'true'\` and **do not** call \`forward\`. With a **different** fingerprint, return \`{ status: 422, headers: {}, body: { error: { code: 'IDEMPOTENCY_KEY_REUSED', message: 'key was used with a different request' } } }\`.
        - Otherwise call \`forward\`. Store \`{ fingerprint, response }\` under the key only if \`response.status < 500\` (a server error should stay retryable), then return the response.
      `,
      starter: code`
        export function forwardOnce(store, req, forward) {
          // your code here
        }
      `,
      solution: code`
        export function forwardOnce(store, req, forward) {
          const key = req.headers['idempotency-key'];
          if (req.method !== 'POST' || !key) return forward(req);
          const fingerprint = JSON.stringify([req.method, req.path, req.body]);
          const saved = store.get(key);
          if (saved) {
            if (saved.fingerprint !== fingerprint) {
              return { status: 422, headers: {}, body: { error: { code: 'IDEMPOTENCY_KEY_REUSED', message: 'key was used with a different request' } } };
            }
            return { ...saved.response, headers: { ...saved.response.headers, 'idempotent-replay': 'true' } };
          }
          const response = forward(req);
          if (response.status < 500) store.set(key, { fingerprint, response });
          return response;
        }
      `,
      tests: [
        {
          name: 'a retried POST is answered from the store without charging twice',
          code: `
assert.equal(typeof mod.forwardOnce, 'function', 'export a function named forwardOnce');
let charges = 0;
const forward = (req) => { charges++; return { status: 201, headers: { location: '/payments/' + charges }, body: { id: charges, amount: req.body.amount } }; };
const store = new Map();
const req = { method: 'POST', path: '/payments', headers: { 'idempotency-key': 'k1' }, body: { amount: 50 } };
const first = mod.forwardOnce(store, req, forward);
assert.deepStrictEqual(first, { status: 201, headers: { location: '/payments/1' }, body: { id: 1, amount: 50 } });
const retry = mod.forwardOnce(store, { ...req, headers: { ...req.headers } }, forward);
assert.deepStrictEqual(retry, { status: 201, headers: { location: '/payments/1', 'idempotent-replay': 'true' }, body: { id: 1, amount: 50 } });
assert.equal(charges, 1, 'the upstream must be called once');
assert.deepStrictEqual(first.headers, { location: '/payments/1' }, 'do not mutate the stored or first response');
`,
        },
        {
          name: 'same key with a different body is rejected with 422',
          code: `
assert.equal(typeof mod.forwardOnce, 'function', 'export a function named forwardOnce');
let calls = 0;
const forward = () => { calls++; return { status: 201, headers: {}, body: { ok: true } }; };
const store = new Map();
mod.forwardOnce(store, { method: 'POST', path: '/payments', headers: { 'idempotency-key': 'k2' }, body: { amount: 50 } }, forward);
const r = mod.forwardOnce(store, { method: 'POST', path: '/payments', headers: { 'idempotency-key': 'k2' }, body: { amount: 500 } }, forward);
assert.equal(r.status, 422);
assert.equal(r.body.error.code, 'IDEMPOTENCY_KEY_REUSED');
assert.equal(calls, 1);
`,
        },
        {
          name: '5xx responses are not stored, and non-POST or keyless requests always forward',
          code: `
assert.equal(typeof mod.forwardOnce, 'function', 'export a function named forwardOnce');
let calls = 0;
const statuses = [503, 201];
const forward = () => ({ status: statuses[calls++] ?? 200, headers: {}, body: {} });
const store = new Map();
const req = { method: 'POST', path: '/orders', headers: { 'idempotency-key': 'k3' }, body: {} };
assert.equal(mod.forwardOnce(store, req, forward).status, 503);
assert.equal(mod.forwardOnce(store, req, forward).status, 201, 'after a 503 the retry must reach the upstream again');
assert.equal(calls, 2);
mod.forwardOnce(store, { method: 'GET', path: '/orders', headers: { 'idempotency-key': 'k3' } }, forward);
mod.forwardOnce(store, { method: 'POST', path: '/orders', headers: {}, body: {} }, forward);
assert.equal(calls, 4, 'GET and keyless POST are forwarded every time');
`,
        },
      ],
      skills: ['system-design', 'idempotency'],
      hints: [
        'Early-return forward(req) for non-POST or keyless requests.',
        'Compare stored and current fingerprints. Build the replay with a fresh headers object: { ...saved.response, headers: { ...saved.response.headers, "idempotent-replay": "true" } }.',
        'Only store.set when response.status < 500.',
      ],
      explanation:
        'With this in front of a service, every retry layer (client, gateway, load balancer) can safely retry a timed-out POST: the first success is recorded, and repeats are replayed instead of re-executed. The fingerprint check catches a client bug where one key is reused for a different request. Not storing 5xx responses keeps transient upstream failures retryable, whereas storing a 503 would make the key fail forever.',
    }),
    fnEx({
      slug: 'edge-cache-key',
      title: 'Cache keys at the CDN edge',
      prompt: code`
        A CDN in front of the gateway caches responses by key. Export \`edgeCacheKey(req, vary)\` where \`req\` is \`{ method, path, query, headers }\` (\`query\` maps names to string values, header names are lowercase) and \`vary\` is an array of lowercase header names the response varies on.

        - Only \`GET\` and \`HEAD\` are cacheable. Return \`null\` otherwise.
        - If \`headers.authorization\` is present and \`'authorization'\` is not in \`vary\`, return \`null\` (a personalized response must never be shared).
        - Otherwise the key is \`path\`, then \`'?'\` and the query pairs sorted by name as \`encodeURIComponent(name)=encodeURIComponent(value)\` joined with \`&\` (omit the \`'?'\` if there are no pairs), then for each vary header **sorted by name**: \`'|' + name + '=' + (header value or '')\`.
      `,
      fn: 'edgeCacheKey',
      cases: [
        { args: [{ method: 'GET', path: '/products', query: { page: '2', sort: 'price' }, headers: {} }, []], expect: '/products?page=2&sort=price' },
        { args: [{ method: 'GET', path: '/products', query: { sort: 'price', page: '2' }, headers: { 'user-agent': 'x' } }, []], expect: '/products?page=2&sort=price' },
        { args: [{ method: 'HEAD', path: '/products', query: {}, headers: { 'accept-language': 'de' } }, ['accept-language']], expect: '/products|accept-language=de' },
        { args: [{ method: 'GET', path: '/search', query: { q: 'a b&c' }, headers: {} }, []], expect: '/search?q=a%20b%26c' },
        { args: [{ method: 'GET', path: '/p', query: {}, headers: { 'accept-language': 'fr' } }, ['accept-language', 'accept-encoding']], expect: '/p|accept-encoding=|accept-language=fr' },
        { args: [{ method: 'POST', path: '/products', query: {}, headers: {} }, []], expect: null },
        { args: [{ method: 'GET', path: '/me', query: {}, headers: { authorization: 'Bearer t' } }, []], expect: null },
      ],
      starter: code`
        export function edgeCacheKey(req, vary) {
          // cacheable? then path + sorted query + sorted vary headers
        }
      `,
      solution: code`
        export function edgeCacheKey(req, vary) {
          if (req.method !== 'GET' && req.method !== 'HEAD') return null;
          if (req.headers.authorization !== undefined && !vary.includes('authorization')) return null;
          const q = Object.keys(req.query)
            .sort()
            .map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(req.query[k]))
            .join('&');
          const varyPart = [...vary]
            .sort()
            .map((h) => '|' + h + '=' + (req.headers[h] ?? ''))
            .join('');
          return req.path + (q ? '?' + q : '') + varyPart;
        }
      `,
      skills: ['system-design', 'caching'],
      hints: [
        'Two early null returns: non-GET/HEAD methods, and authorization without Vary: authorization.',
        'Sort the query names and the vary names, so equivalent requests produce identical keys.',
      ],
      explanation:
        'A cache key must be identical for requests that deserve the same response and different for requests that do not. Sorting query parameters raises the hit rate (?sort=price&page=2 and ?page=2&sort=price are the same resource), and including only the Vary headers keeps irrelevant headers such as user-agent from fragmenting the cache. Refusing to share authorized responses is the line between a fast CDN and a data leak. This builds on canonical-query and the HTTP caching semantics from HTTP & REST.',
    }),
    fnEx({
      slug: 'gateway-preflight',
      title: 'Gateway preflight: auth and route',
      reviewOf: `${ID}/challenge-gateway`,
      prompt: code`
        Export \`gatewayPreflight(req, keys, routes)\` for \`req = { method, path, headers }\`. Combine the two edge checks:

        1. Authenticate exactly like \`authenticate\` earlier in this lesson: a missing or non-Bearer \`authorization\` header gives 401 \`UNAUTHENTICATED\` / \`'missing API key'\`, and an unknown key (own properties only) gives 401 \`INVALID_API_KEY\` / \`'unknown API key'\`. Both are returned as \`{ status, body: { error: { code, message } } }\`.
        2. Route exactly like \`routeToService\` (segment boundary, longest prefix, stripped path or \`'/'\`). No match gives \`{ status: 404, body: { error: { code: 'NOT_FOUND', message: 'no route for <path>' } } }\`.
        3. Otherwise return \`{ forward: { service, path: upstreamPath, tenant } }\`.

        Tests use \`keys = ${JSON.stringify(KEYS)}\` and \`routes = ${JSON.stringify(ROUTES)}\`.
      `,
      fn: 'gatewayPreflight',
      cases: [
        { args: [{ method: 'GET', path: '/api/users/42', headers: { authorization: 'Bearer key-acme-1' } }, KEYS, ROUTES], expect: { forward: { service: 'users', path: '/42', tenant: 'acme' } } },
        { args: [{ method: 'POST', path: '/api/orders', headers: { authorization: 'Bearer key-globex-9' } }, KEYS, ROUTES], expect: { forward: { service: 'orders', path: '/', tenant: 'globex' } } },
        { args: [{ method: 'GET', path: '/api/users/42', headers: {} }, KEYS, ROUTES], expect: ERR(401, 'UNAUTHENTICATED', 'missing API key') },
        { args: [{ method: 'GET', path: '/nowhere', headers: { authorization: 'Bearer hasOwnProperty' } }, KEYS, ROUTES], expect: ERR(401, 'INVALID_API_KEY', 'unknown API key') },
        { args: [{ method: 'GET', path: '/nowhere', headers: { authorization: 'Bearer key-acme-1' } }, KEYS, ROUTES], expect: ERR(404, 'NOT_FOUND', 'no route for /nowhere') },
      ],
      starter: code`
        export function gatewayPreflight(req, keys, routes) {
          // authenticate first, then route
        }
      `,
      solution: code`
        export function gatewayPreflight(req, keys, routes) {
          const err = (status, code, message) => ({ status, body: { error: { code, message } } });
          const auth = req.headers.authorization;
          if (typeof auth !== 'string' || !auth.startsWith('Bearer ')) return err(401, 'UNAUTHENTICATED', 'missing API key');
          const key = auth.slice(7);
          if (!Object.hasOwn(keys, key)) return err(401, 'INVALID_API_KEY', 'unknown API key');
          let best = null;
          for (const r of routes) {
            const matches = req.path === r.prefix || req.path.startsWith(r.prefix + '/');
            if (matches && (!best || r.prefix.length > best.prefix.length)) best = r;
          }
          if (!best) return err(404, 'NOT_FOUND', 'no route for ' + req.path);
          return { forward: { service: best.service, path: req.path.slice(best.prefix.length) || '/', tenant: keys[key] } };
        }
      `,
      skills: ['system-design', 'error-contracts'],
      hints: [
        'Authentication comes first, so an unauthenticated caller cannot even discover which routes exist.',
        'Reuse the longest-prefix loop from routeToService.',
      ],
      explanation:
        'Order matters at the edge: authenticating before routing means anonymous clients get 401 for every path and learn nothing about the route table. Funnelling every failure through one envelope helper keeps errors consistent across all services behind the gateway, which is the error-contract discipline of this course applied to the whole system rather than one endpoint.',
    }),
    codeEx({
      slug: 'challenge-gateway',
      title: 'Challenge: a complete gateway step',
      difficulty: 3,
      prompt: code`
        Write the whole edge pipeline as one pure step. Export \`handleAtGateway(state, req, nowMs, deps)\` returning \`{ state, response }\`.

        - \`state\` is \`{ windows }\`, mapping tenant names to \`{ start, count }\` fixed-window counters. Never mutate it.
        - \`req\` is \`{ method, path, headers, body }\` (lowercase header names).
        - \`deps\` is \`{ keys, routes, limit: { windowMs, max }, nextId, upstreams }\`, where \`upstreams[service](upstreamReq)\` returns \`{ status, headers, body }\` or throws.

        Steps, in order:
        1. **Request id**: keep a valid incoming \`x-request-id\` (\`/^[A-Za-z0-9-]{8,64}$/\`), else use \`nextId()\`. **Every** response carries it in \`headers['x-request-id']\`.
        2. **Authenticate** as in \`authenticate\`: 401 with \`UNAUTHENTICATED\` (\`'missing API key'\`) or \`INVALID_API_KEY\` (\`'unknown API key'\`). The response headers are just the request id. State is unchanged.
        3. **Rate limit** per tenant with a fixed window: if the tenant has no window, or \`nowMs - start >= windowMs\`, start a new window \`{ start: nowMs, count: 0 }\`. If \`count >= max\`, respond 429 \`RATE_LIMITED\` / \`'too many requests'\` with headers \`retry-after\` (seconds, \`String(Math.ceil((start + windowMs - nowMs) / 1000))\`) and \`x-ratelimit-remaining: '0'\`, and save the (possibly rolled) window. Otherwise increment \`count\`. From here on, every response includes \`x-ratelimit-remaining: String(max - count)\` using the incremented count.
        4. **Route** as in \`routeToService\`. No match gives 404 \`NOT_FOUND\` / \`'no route for <path>'\`.
        5. **Forward** \`{ method, path: upstreamPath, headers, body }\` to the service, where \`headers\` is the request's headers **without** \`authorization\`, plus \`x-request-id\` and \`x-tenant\`. If the upstream throws, respond 502 \`BAD_GATEWAY\` / \`'<service> unavailable'\`. Otherwise respond with the upstream's status and body, and its headers merged with the gateway's.

        Every error body is \`{ error: { code, message } }\`.
      `,
      starter: code`
        export function handleAtGateway(state, req, nowMs, deps) {
          // request id -> auth -> rate limit -> route -> forward
        }
      `,
      solution: code`
        export function handleAtGateway(state, req, nowMs, deps) {
          const { keys, routes, limit, nextId, upstreams } = deps;
          const incoming = req.headers['x-request-id'];
          const requestId = typeof incoming === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(incoming) ? incoming : nextId();
          const fail = (status, code, message, extra = {}) => ({
            status,
            headers: { 'x-request-id': requestId, ...extra },
            body: { error: { code, message } },
          });

          const auth = req.headers.authorization;
          if (typeof auth !== 'string' || !auth.startsWith('Bearer ')) {
            return { state, response: fail(401, 'UNAUTHENTICATED', 'missing API key') };
          }
          const key = auth.slice(7);
          if (!Object.hasOwn(keys, key)) {
            return { state, response: fail(401, 'INVALID_API_KEY', 'unknown API key') };
          }
          const tenant = keys[key];

          let w = state.windows[tenant];
          if (!w || nowMs - w.start >= limit.windowMs) w = { start: nowMs, count: 0 };
          if (w.count >= limit.max) {
            const retry = String(Math.ceil((w.start + limit.windowMs - nowMs) / 1000));
            return {
              state: { ...state, windows: { ...state.windows, [tenant]: w } },
              response: fail(429, 'RATE_LIMITED', 'too many requests', { 'retry-after': retry, 'x-ratelimit-remaining': '0' }),
            };
          }
          w = { start: w.start, count: w.count + 1 };
          const nextState = { ...state, windows: { ...state.windows, [tenant]: w } };
          const remaining = { 'x-ratelimit-remaining': String(limit.max - w.count) };

          let best = null;
          for (const r of routes) {
            const matches = req.path === r.prefix || req.path.startsWith(r.prefix + '/');
            if (matches && (!best || r.prefix.length > best.prefix.length)) best = r;
          }
          if (!best) return { state: nextState, response: fail(404, 'NOT_FOUND', 'no route for ' + req.path, remaining) };

          const { authorization, ...rest } = req.headers;
          const upstreamReq = {
            method: req.method,
            path: req.path.slice(best.prefix.length) || '/',
            headers: { ...rest, 'x-request-id': requestId, 'x-tenant': tenant },
            body: req.body,
          };
          let res;
          try {
            res = upstreams[best.service](upstreamReq);
          } catch {
            return { state: nextState, response: fail(502, 'BAD_GATEWAY', best.service + ' unavailable', remaining) };
          }
          return {
            state: nextState,
            response: { status: res.status, headers: { ...res.headers, 'x-request-id': requestId, ...remaining }, body: res.body },
          };
        }
      `,
      tests: [
        {
          name: 'a valid request is forwarded with identity headers and without credentials',
          code: `
assert.equal(typeof mod.handleAtGateway, 'function', 'export a function named handleAtGateway');
const seen = [];
const deps = {
  keys: ${JSON.stringify(KEYS)},
  routes: ${JSON.stringify(ROUTES)},
  limit: { windowMs: 10000, max: 2 },
  nextId: () => 'gen-00000001',
  upstreams: { users: (r) => { seen.push(r); return { status: 200, headers: { 'content-type': 'application/json' }, body: { id: 42 } }; } },
};
const state = Object.freeze({ windows: Object.freeze({}) });
const req = { method: 'GET', path: '/api/users/42', headers: { authorization: 'Bearer key-acme-1', accept: 'application/json', 'x-request-id': 'client-req-77' } };
const out = mod.handleAtGateway(state, req, 1000, deps);
assert.deepStrictEqual(out.response, { status: 200, headers: { 'content-type': 'application/json', 'x-request-id': 'client-req-77', 'x-ratelimit-remaining': '1' }, body: { id: 42 } });
assert.deepStrictEqual(seen, [{ method: 'GET', path: '/42', headers: { accept: 'application/json', 'x-request-id': 'client-req-77', 'x-tenant': 'acme' }, body: undefined }]);
assert.deepStrictEqual(out.state, { windows: { acme: { start: 1000, count: 1 } } });
`,
        },
        {
          name: 'authentication failures get envelopes and a generated request id, and do not count',
          code: `
assert.equal(typeof mod.handleAtGateway, 'function', 'export a function named handleAtGateway');
let n = 0;
const deps = { keys: ${JSON.stringify(KEYS)}, routes: ${JSON.stringify(ROUTES)}, limit: { windowMs: 10000, max: 1 }, nextId: () => 'gen-0000000' + (++n), upstreams: {} };
const state = { windows: {} };
const a = mod.handleAtGateway(state, { method: 'GET', path: '/api/users', headers: {} }, 0, deps);
assert.deepStrictEqual(a.response, { status: 401, headers: { 'x-request-id': 'gen-00000001' }, body: { error: { code: 'UNAUTHENTICATED', message: 'missing API key' } } });
assert.equal(a.state, state, 'state is returned unchanged on 401');
const b = mod.handleAtGateway(state, { method: 'GET', path: '/api/users', headers: { authorization: 'Bearer stolen', 'x-request-id': 'bad id' } }, 0, deps);
assert.deepStrictEqual(b.response, { status: 401, headers: { 'x-request-id': 'gen-00000002' }, body: { error: { code: 'INVALID_API_KEY', message: 'unknown API key' } } });
`,
        },
        {
          name: 'rate limiting per tenant with a fixed window, including 404s in the count',
          code: `
assert.equal(typeof mod.handleAtGateway, 'function', 'export a function named handleAtGateway');
const deps = { keys: ${JSON.stringify(KEYS)}, routes: ${JSON.stringify(ROUTES)}, limit: { windowMs: 10000, max: 2 }, nextId: () => 'gen-00000009', upstreams: { orders: () => ({ status: 201, headers: {}, body: { ok: true } }) } };
const acme = { authorization: 'Bearer key-acme-1' };
let s = { windows: {} };
let r = mod.handleAtGateway(s, { method: 'POST', path: '/api/orders', headers: acme, body: { q: 1 } }, 0, deps); s = r.state;
assert.equal(r.response.status, 201);
assert.equal(r.response.headers['x-ratelimit-remaining'], '1');
r = mod.handleAtGateway(s, { method: 'GET', path: '/nope', headers: acme }, 1000, deps); s = r.state;
assert.deepStrictEqual(r.response, { status: 404, headers: { 'x-request-id': 'gen-00000009', 'x-ratelimit-remaining': '0' }, body: { error: { code: 'NOT_FOUND', message: 'no route for /nope' } } });
r = mod.handleAtGateway(s, { method: 'POST', path: '/api/orders', headers: acme, body: {} }, 2500, deps); s = r.state;
assert.deepStrictEqual(r.response, { status: 429, headers: { 'x-request-id': 'gen-00000009', 'retry-after': '8', 'x-ratelimit-remaining': '0' }, body: { error: { code: 'RATE_LIMITED', message: 'too many requests' } } });
const g = mod.handleAtGateway(s, { method: 'POST', path: '/api/orders', headers: { authorization: 'Bearer key-globex-9' }, body: {} }, 2500, deps);
assert.equal(g.response.status, 201, 'globex has its own window');
r = mod.handleAtGateway(s, { method: 'POST', path: '/api/orders', headers: acme, body: {} }, 10000, deps);
assert.equal(r.response.status, 201, 'a new window opens at start + windowMs');
assert.deepStrictEqual(r.state.windows.acme, { start: 10000, count: 1 });
`,
        },
        {
          name: 'a throwing upstream becomes a 502 envelope, and input state is never mutated',
          code: `
assert.equal(typeof mod.handleAtGateway, 'function', 'export a function named handleAtGateway');
const deps = { keys: ${JSON.stringify(KEYS)}, routes: ${JSON.stringify(ROUTES)}, limit: { windowMs: 1000, max: 5 }, nextId: () => 'gen-00000003', upstreams: { admin: () => { throw new Error('connection refused'); } } };
const state = { windows: { acme: { start: 0, count: 3 } } };
const snapshot = JSON.stringify(state);
const r = mod.handleAtGateway(state, { method: 'GET', path: '/api/users/admin/roles', headers: { authorization: 'Bearer key-acme-1' } }, 500, deps);
assert.deepStrictEqual(r.response, { status: 502, headers: { 'x-request-id': 'gen-00000003', 'x-ratelimit-remaining': '1' }, body: { error: { code: 'BAD_GATEWAY', message: 'admin unavailable' } } });
assert.deepStrictEqual(r.state, { windows: { acme: { start: 0, count: 4 } } });
assert.equal(JSON.stringify(state), snapshot, 'the input state must not be mutated');
`,
        },
      ],
      hints: [
        'Compute the request id first and build a small fail(status, code, message, extraHeaders) helper that always includes it.',
        'For the window: roll it if missing or expired, check count >= max before incrementing, and return a new windows object on every path that changes it.',
        'Strip authorization with destructuring: const { authorization, ...rest } = req.headers. Wrap only the upstream call in try/catch.',
      ],
      explanation:
        'This step is a whole gateway in miniature, and every part is a lesson from this course: request ids for tracing, bearer authentication, the fixed-window limiter as an immutable state transition, longest-prefix routing, consistent error envelopes and a 502 for a failed upstream. Writing it as a pure function of (state, request, time) makes it easy to test exhaustively. A real gateway would keep the windows in a shared store so that many gateway instances behind a load balancer agree on each tenant\'s count.',
      skills: ['system-design', 'rate-limiting'],
    }),
    writtenEx({
      slug: 'review-microservice-apis',
      title: 'Design review: splitting the monolith\'s API',
      format: 'pr-review',
      difficulty: 2,
      prompt: code`
        Your company is splitting a monolith into \`users\`, \`orders\` and \`catalog\` services. The proposal:

        > - Each service gets its own public hostname, and mobile and web clients call all three directly.
        > - \`users\` versions in the URL (\`/v2/users\`), \`orders\` versions with a header, and \`catalog\` does not version.
        > - \`orders\` pages with \`?page=N\` (OFFSET) across its new 8-shard database, and \`catalog\` uses cursors.
        > - Each service implements its own API-key check and its own rate limiter (100 requests/min per **instance**; each service runs 6 instances).
        > - The mobile client retries any request that times out, up to 3 times, including \`POST /orders\`.

        Write a review: the concrete failures you expect, and a target design that uses the techniques from this course.
      `,
      starter: 'Expected failures:\n\nTarget design:\n\nRollout and verification:\n',
      solution: code`
        Expected failures:
        - Three public hostnames with three different conventions means clients must learn three contracts. Versioning is inconsistent (URL vs header vs none), so a catalog breaking change has no safe path, and error shapes and auth will drift.
        - OFFSET paging over 8 shards: page N requires every shard to return its first N x size rows for a merge, so latency grows with depth, and inserts shift pages so clients see duplicates and gaps.
        - Duplicated auth and limiters: three implementations of key checks diverge. A per-instance limit of 100/min times 6 instances is really 600/min per service, and it changes whenever autoscaling changes the instance count, so it is not a limit at all.
        - Retrying POST /orders on timeout without idempotency keys creates duplicate orders whenever the first attempt actually succeeded.
        Target design:
        - One API gateway on a single public host: longest-prefix routing (/api/users, /api/orders, /api/catalog), API-key authentication once, request ids propagated to every service, per-tenant token buckets in a shared store, consistent { error: { code, message } } envelopes.
        - One versioning policy (for example a URL major version) applied at the gateway, with adapters translating public v1 to each service's internal model, so services can evolve independently.
        - Keyset cursors everywhere. For orders, a per-shard cursor (last id per shard) encoded as one opaque token.
        - Idempotency-Key required on POST /orders. The service (or gateway) stores the response per key and fingerprint, replays duplicates and does not store 5xx responses. Clients retry only idempotent requests or keyed POSTs, with backoff.
        Rollout: put the gateway in front of the monolith first, then move routes one at a time. Verify with contract tests per route, duplicate-order rate, p95 latency for deep pages, 429 rates per tenant, and tracing coverage of request ids.
      `,
      rubric: [
        { id: 'single-front-door', label: 'Recommends one gateway or front door with consistent routing, authentication, error envelopes and request ids instead of three direct public services.' },
        { id: 'consistent-versioning', label: 'Calls out the inconsistent versioning and proposes one policy with translation or adapters at the edge.' },
        { id: 'sharded-pagination', label: 'Explains why OFFSET across 8 shards scales poorly or produces duplicates and gaps, and proposes keyset cursors with a per-shard position.' },
        { id: 'global-rate-limit', label: 'Shows that per-instance limits multiply with instance count and proposes per-tenant limits enforced centrally or in a shared store.' },
        { id: 'safe-retries', label: 'Identifies duplicate orders from retried POSTs and requires idempotency keys, plus limiting automatic retries to safe requests.' },
        { id: 'verification', label: 'Includes an incremental rollout or concrete verification signals such as contract tests, duplicate rate, latency or 429 metrics.' },
      ],
      skills: ['system-design', 'api-evolution'],
      hints: [
        'For each bullet, ask what a client sees and what happens when it is multiplied: by 8 shards, by 6 instances, by 3 retries.',
        'Which of this course\'s techniques belongs at the edge rather than in each service?',
      ],
      explanation:
        'Splitting a monolith multiplies every inconsistency, because each service makes its own choices. The fix is to move the cross-cutting contract (routing, identity, limits, versioning, error shape, ids) to one edge, and to choose techniques that survive multiplication: keyset cursors that merge across shards, limits keyed by tenant rather than by machine, and idempotency keys that make retries safe at every layer.',
    }),
  ]
);
