// "Systems view" lesson for api-design: API gateways, versioning across services and
// pagination at scale. Gateways, upstream services and shards are SIMULATED as plain
// functions and objects (no network), with time passed in explicitly.
import { lesson, codeEx, fnEx, quiz, outputEx, code } from '../_lib.mjs';



const ROUTES = [
  { prefix: '/api', service: 'legacy' },
  { prefix: '/api/users', service: 'users' },
  { prefix: '/api/orders', service: 'orders' },
  { prefix: '/api/users/admin', service: 'admin' },
];



const ERR = (status, codeName, message) => ({ status, body: { error: { code: codeName, message } } });

export default lesson(
  'systems-view',
  'Systems view: APIs at scale',
  `
## One public API in front of many services

So far each API in this course was a single program. At scale, the public API is usually a front door, an **API gateway**, in front of many internal services: users, orders, search, billing. Clients see one consistent contract. Behind it, requests are authenticated, rate limited, routed, translated between versions and sometimes fanned out to several services at once. Every one of those jobs is a technique you built earlier in this course. In this lesson the gateway and the services are **simulated** as plain functions: an upstream service is a function from a request object to a response object, and time is passed in as a number.

- **Routing** is *Route Patterns & Matching* at the edge: the gateway picks a service by the longest matching path prefix and strips it before forwarding.
- **Authentication and rate limiting** move to the gateway so every service gets them consistently. The token bucket from *Rate-Limit Contracts* now runs **per tenant**, and failures use the error envelopes from *Error Codes as a Contract*.
- **Request ids** make one client call traceable across every service it touches.
- **Versioning across services**: the public v1 contract can stay frozen while services move on. The gateway translates, exactly like \`migrateV1toV2\` in *Versioning & Payload Migration*.
- **Pagination at scale**: when data is sharded, one page is merged from several shards, and the cursor has to remember a position **per shard**. That only works with the keyset cursors from *Cursors as a Contract*. Offsets cannot be merged.
- **Retries through proxies**: gateways and clients retry timeouts. The idempotency keys from *Idempotency & Preconditions: the Contract* are what make retrying a POST safe. HTTP & REST taught which methods are idempotent by definition.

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
        'Verifying API keys, applying per-tenant rate limits and assigning request ids',
        'Checking that an order\'s quantity does not exceed stock',
        'Deciding which fields of a user record a support agent may edit',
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
        'Each shard must return its first 50,050 rows for the merge; a keyset cursor lets each shard return the next 50',
        'It is not expensive: each shard skips its 12,500 rows on its own and returns 50, and the gateway only merges 200 rows',
        'OFFSET fails on sharded data, so the database returns an error',
        'The gateway should cache every order in memory, sorted by id, so that any offset becomes a cheap slice of one array',
      ],
      answer: 0,
      skills: ['system-design', 'pagination'],
      hints: ['Can a single shard know how many of the first 50,000 global rows it holds?'],
      explanation:
        'No shard knows its share of the first 50,000 rows in global order, so each must send up to offset + limit rows for the merge, and the work grows with page depth. A keyset cursor sidesteps this: it records the last id taken from each shard, and every shard answers WHERE id > ? LIMIT 50 using its index. This is the Cursor Pagination lesson\'s argument, multiplied by the number of shards.',
    }),
    quiz({
      slug: 'quiz-version-at-edge',
      prompt:
        'Mobile apps in the field still call the public v1 user API (`full_name`). The users service has moved to an internal model with `name`. Which approach keeps old apps working without freezing the service?',
      options: [
        'Keep v1 as a stable public contract and translate to the internal model at the gateway',
        'Change v1 to return `name` and ask users to update their apps',
        'Make the users service keep both field names in its database forever',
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
  ]
);
