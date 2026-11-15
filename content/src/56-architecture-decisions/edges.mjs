import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_ad.mjs';

const M = 'edges';
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ---------- build-time references ----------

function cacheabilityRef(endpoints) {
  return endpoints.map((e) => {
    let cache;
    let reason;
    if (e.style === 'grpc') { cache = 'none'; reason = 'grpc is not http-cacheable'; }
    else if (e.style === 'graphql' && !(e.method === 'GET' && e.persisted)) { cache = 'none'; reason = 'graphql query in a POST body'; }
    else if (e.method !== 'GET') { cache = 'none'; reason = 'not a safe method'; }
    else if (e.personalized) { cache = 'browser'; reason = 'private per-user response'; }
    else { cache = 'cdn'; reason = 'public GET'; }
    return { name: e.name, cache, reason };
  });
}

function bffRef({ calls, mobileRttMs, dcRttMs }) {
  const byName = new Map(calls.map((c) => [c.name, c]));
  const finish = (c, rtt, memo) => {
    if (memo.has(c.name)) return memo.get(c.name);
    const start = c.dependsOn ? finish(byName.get(c.dependsOn), rtt, memo) : 0;
    const f = start + rtt + c.ms;
    memo.set(c.name, f);
    return f;
  };
  const longest = (rtt) => {
    const memo = new Map();
    return Math.max(0, ...calls.map((c) => finish(c, rtt, memo)));
  };
  const directMs = longest(mobileRttMs);
  const bffMs = mobileRttMs + longest(dcRttMs);
  return { directMs, bffMs, savedMs: directMs - bffMs, deviceRequests: { direct: calls.length, bff: 1 } };
}

function depthRef(query) {
  let depth = 0;
  let fields = 0;
  const walk = (sels, d) => {
    for (const s of sels) {
      fields++;
      depth = Math.max(depth, d);
      walk(s.fields ?? [], d + 1);
    }
  };
  walk(query, 1);
  return { depth, fields };
}

function costRef(query, limits) {
  let depth = 0;
  let cost = 0;
  const errors = [];
  const walk = (sels, d, mult, path) => {
    for (const s of sels) {
      const p = path ? path + '.' + s.name : s.name;
      cost += mult;
      depth = Math.max(depth, d);
      if (s.first !== undefined && s.first > limits.maxFirst) errors.push('first ' + s.first + ' > ' + limits.maxFirst + ' at ' + p);
      walk(s.fields ?? [], d + 1, mult * (s.first ?? 1), p);
    }
  };
  walk(query, 1, 1, '');
  if (depth > limits.maxDepth) errors.push('depth ' + depth + ' > ' + limits.maxDepth);
  if (cost > limits.maxCost) errors.push('cost ' + cost + ' > ' + limits.maxCost);
  return { depth, cost, ok: errors.length === 0, errors };
}

function strategyFor(p) {
  if (p.personalized && !p.seo) return { strategy: 'CSR', reason: 'personalized, no seo need' };
  if (p.personalized) return { strategy: 'SSR', reason: 'personalized and indexable' };
  if (p.changesEveryMin !== null && p.changesEveryMin < 1) return { strategy: 'SSR', reason: 'changes faster than a cache window' };
  if (p.changesEveryMin === null && p.pageCount <= 10000) return { strategy: 'SSG', reason: 'static: build once' };
  return { strategy: 'ISR', reason: 'shared content: regenerate in the background' };
}
function renderRef(pages) {
  return pages.map((p) => ({ name: p.name, ...strategyFor(p) }));
}

function layersRef(reads, policy) {
  const memory = {};
  const http = {};
  const cdn = {};
  const counts = { memory: 0, http: 0, cdn: 0, origin: 0 };
  const served = [];
  for (const r of reads) {
    const pol = policy[r.resource];
    memory[r.user] ??= {};
    http[r.user] ??= {};
    if (r.reload) memory[r.user] = {};
    const mem = memory[r.user];
    const hc = http[r.user];
    let layer;
    if (mem[r.resource] !== undefined && r.t - mem[r.resource] < pol.staleMs) layer = 'memory';
    else if (hc[r.resource] !== undefined && r.t - hc[r.resource] < pol.maxAgeMs) { layer = 'http'; mem[r.resource] = r.t; }
    else if (pol.sMaxAgeMs !== null && cdn[r.resource] !== undefined && r.t - cdn[r.resource] < pol.sMaxAgeMs) { layer = 'cdn'; hc[r.resource] = r.t; mem[r.resource] = r.t; }
    else {
      layer = 'origin';
      if (pol.sMaxAgeMs !== null) cdn[r.resource] = r.t;
      hc[r.resource] = r.t;
      mem[r.resource] = r.t;
    }
    counts[layer]++;
    served.push(layer);
  }
  return { served, counts };
}

function budgetRef(routes, chunks, budgetKb) {
  const shared = new Set(Object.keys(chunks).filter((c) => routes.every((r) => r.chunks.includes(c))));
  return routes.map((r) => {
    const unique = [...new Set(r.chunks)];
    const total = unique.reduce((s, c) => s + chunks[c], 0);
    const over = total > budgetKb;
    let lazyLoad = null;
    if (over) {
      const own = unique.filter((c) => !shared.has(c)).sort((a, b) => chunks[b] - chunks[a] || cmp(a, b));
      lazyLoad = own[0] ?? null;
    }
    return { path: r.path, totalKb: Math.round(total * 10) / 10, over, lazyLoad };
  });
}

function ttcFor(strategy, page, env) {
  if (strategy === 'SSG' || strategy === 'ISR') return env.cdnMs;
  if (strategy === 'SSR') return env.originMs + env.apiMs;
  return env.cdnMs + Math.ceil(page.jsKb / env.kbPerMs) + env.apiMs;
}
function planRef(pages, env) {
  const out = pages.map((p) => {
    const { strategy } = strategyFor(p);
    const ttcMs = ttcFor(strategy, p, env);
    const ok = ttcMs <= p.budgetMs;
    let fix = null;
    if (!ok) {
      const allowed = p.personalized ? ['SSR'] : [...(p.changesEveryMin === null ? ['SSG'] : []), ...(p.changesEveryMin === null || p.changesEveryMin >= 1 ? ['ISR'] : []), 'SSR'];
      if (!p.seo) allowed.push('CSR');
      fix = allowed.find((s) => s !== strategy && ttcFor(s, p, env) <= p.budgetMs) ?? 'none';
    }
    return { name: p.name, strategy, ttcMs, ok, fix };
  });
  return { pages: out, unfixable: out.filter((p) => p.fix === 'none').map((p) => p.name) };
}

const verCmp = (a, b) => {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};

function routeRef(table, req) {
  const matches = table.filter((r) => req.path === r.prefix || req.path.startsWith(r.prefix + '/'));
  if (!matches.length) return { status: 404, target: null };
  const len = Math.max(...matches.map((r) => r.prefix.length));
  const cands = matches.filter((r) => r.prefix.length === len);
  const hit = cands.find((r) => verCmp(req.version, r.minVersion) >= 0 && (r.maxVersion === null || verCmp(req.version, r.maxVersion) < 0));
  if (hit) return { status: 200, target: hit.target };
  if (cands.every((r) => verCmp(req.version, r.minVersion) < 0)) return { status: 426, target: null };
  return { status: 404, target: null };
}

function minVersionRef(usage, maxDroppedShare) {
  const sorted = [...usage].sort((a, b) => verCmp(a.version, b.version));
  const total = sorted.reduce((s, u) => s + u.users, 0);
  let best = { version: sorted[0].version, droppedShare: 0 };
  let dropped = 0;
  for (const u of sorted) {
    const share = Math.round((dropped / total) * 10000) / 10000;
    if (dropped / total <= maxDroppedShare) best = { version: u.version, droppedShare: share };
    dropped += u.users;
  }
  return best;
}

function upgradeRef(client, policy) {
  const p = policy[client.platform];
  if (!p) return 'ok';
  if ((p.killed ?? []).includes(client.version)) return 'block';
  if (verCmp(client.version, p.min) < 0) return 'block';
  if (verCmp(client.version, p.recommended) < 0) return 'prompt';
  return 'ok';
}

function sunsetRef(usage, plan) {
  const total = usage.reduce((s, u) => s + u.users, 0);
  const start = usage.filter((u) => verCmp(u.version, plan.minVersion) < 0).reduce((s, u) => s + u.users, 0);
  const weekly = [start];
  for (let w = 1; w <= plan.weeksUntilEnforce; w++) weekly.push(Math.round(weekly[w - 1] * (1 - plan.weeklyUpgradeRate)));
  const blocked = weekly[weekly.length - 1];
  const share = (n) => Math.round((n / total) * 10000) / 10000;
  const blockedShare = share(blocked);
  if (blockedShare <= plan.maxBlockedShare) return { affectedAtStart: start, weekly, blockedAtEnforce: blocked, blockedShare, recommendation: 'enforce', extraWeeks: 0 };
  let n = blocked;
  let extraWeeks = null;
  for (let e = 1; e <= 52; e++) {
    n = Math.round(n * (1 - plan.weeklyUpgradeRate));
    if (share(n) <= plan.maxBlockedShare) { extraWeeks = e; break; }
  }
  return { affectedAtStart: start, weekly, blockedAtEnforce: blocked, blockedShare, recommendation: 'extend', extraWeeks };
}

// ---------- fixtures ----------

const ENDPOINTS = [
  { name: 'GET /products/42', style: 'rest', method: 'GET', persisted: false, personalized: false },
  { name: 'GET /me/orders', style: 'rest', method: 'GET', persisted: false, personalized: true },
  { name: 'POST /orders', style: 'rest', method: 'POST', persisted: false, personalized: true },
  { name: 'POST /graphql (product page)', style: 'graphql', method: 'POST', persisted: false, personalized: false },
  { name: 'GET /graphql?id=productPage', style: 'graphql', method: 'GET', persisted: true, personalized: false },
  { name: 'InventoryService.Check', style: 'grpc', method: 'POST', persisted: false, personalized: false },
];

const HOME_CALLS = [
  { name: 'profile', ms: 40, dependsOn: null },
  { name: 'feed', ms: 120, dependsOn: 'profile' },
  { name: 'promos', ms: 60, dependsOn: null },
  { name: 'badges', ms: 30, dependsOn: 'profile' },
];

const DEEP_QUERY = [
  { name: 'viewer', fields: [
    { name: 'repos', first: 50, fields: [
      { name: 'name' },
      { name: 'issues', first: 20, fields: [{ name: 'title' }, { name: 'author', fields: [{ name: 'login' }] }] },
    ] },
  ] },
];

const SITE_PAGES = [
  { name: 'marketing-home', personalized: false, seo: true, changesEveryMin: null, pageCount: 1, jsKb: 120, budgetMs: 1200 },
  { name: 'product-page', personalized: false, seo: true, changesEveryMin: 30, pageCount: 200000, jsKb: 300, budgetMs: 1500 },
  { name: 'search-results', personalized: false, seo: true, changesEveryMin: 0, pageCount: 0, jsKb: 250, budgetMs: 1500 },
  { name: 'cart', personalized: true, seo: false, changesEveryMin: 0, pageCount: 0, jsKb: 200, budgetMs: 2000 },
  { name: 'account-dashboard', personalized: true, seo: false, changesEveryMin: 0, pageCount: 0, jsKb: 900, budgetMs: 1800 },
  { name: 'docs', personalized: false, seo: true, changesEveryMin: null, pageCount: 40000, jsKb: 150, budgetMs: 1200 },
];

const ROUTES = [
  { prefix: '/v1/orders', minVersion: '1.0.0', maxVersion: '3.0.0', target: 'orders-legacy' },
  { prefix: '/v1/orders', minVersion: '3.0.0', maxVersion: null, target: 'orders' },
  { prefix: '/v1', minVersion: '2.0.0', maxVersion: null, target: 'monolith' },
  { prefix: '/v1/orders/export', minVersion: '4.2.0', maxVersion: null, target: 'exports' },
];

const MOBILE_USAGE = [
  { version: '4.10.0', users: 52000 }, { version: '4.9.2', users: 21000 }, { version: '4.8.0', users: 9000 },
  { version: '3.12.1', users: 6000 }, { version: '4.2.0', users: 8000 }, { version: '3.9.0', users: 4000 },
];

// ---------- Lesson 1: API style ----------

const apiStyle = lesson('api-style', 'REST, GraphQL, gRPC, and BFFs', `
## Pick the style per consumer

There is no single best API style, only a best style **per consumer**:

- **Public and partner APIs → REST** (resources, HTTP semantics, OpenAPI). Every client can call it, every proxy understands it, and GET responses cache in browsers and CDNs. Course 24 covered designing the resources themselves.
- **Rich product UIs with many screen shapes → GraphQL** can fetch exactly what a screen needs in one round trip. The costs: queries arrive as POST bodies, so CDNs cannot cache them unless you use **persisted queries** (a stable id sent as a GET); one innocent-looking query can fan out into thousands of resolver calls, so you need depth and cost limits; and resolvers invite the N+1 problem that course 39 solves with batch loaders.
- **Internal service-to-service calls → gRPC** gives typed contracts and efficient binary payloads, at the cost of browser and cache friendliness.
- **Mobile clients on slow networks → a backend-for-frontend (BFF)**: one endpoint per screen that fans out to services inside the datacenter, where round trips are cheap, and returns one payload shaped for the screen.

### Worked example: what a BFF saves

\`\`\`js
// calls: [{ name, ms, dependsOn }], each depends on at most one other call
function longest(calls, rttMs) {
  const byName = new Map(calls.map((c) => [c.name, c]));
  const finish = (c) => (c.dependsOn ? finish(byName.get(c.dependsOn)) : 0) + rttMs + c.ms;
  return Math.max(...calls.map(finish));
}
const direct = longest(calls, 150);        // the phone makes every call over 150 ms RTT
const bff = 150 + longest(calls, 2);       // one phone round trip, 2 ms RTT inside the datacenter
\`\`\`

Line by line: a call finishes after its dependency finishes, plus one round trip and its own work; independent calls run in parallel, so the screen is ready when the longest chain finishes. Directly from the phone, every hop in that chain pays the mobile round trip. Behind a BFF the chain pays datacenter round trips, and the phone pays exactly one. With a profile → feed chain of 40 + 120 ms, that is 460 ms direct against 314 ms through a BFF.

### Mid vs senior

| A mid answer says... | A senior answer adds... |
|---|---|
| "GraphQL is more flexible." | Its caching cost (POST bodies) and the fix (persisted queries), plus query cost limits. |
| "REST for the public API." | Why: universal clients, HTTP caching, and a stable contract partners can pin to. |
| "Use a BFF for mobile." | The number: round trips saved on a high-latency network, and who owns the BFF. |
| Picks one style for everything. | Mixes styles by consumer and keeps one domain model behind all of them. |

### Common mistakes

- Choosing GraphQL for a public API without a plan for rate limiting by query cost.
- Assuming GraphQL responses cache like REST GETs.
- Building one generic BFF for every client, which turns back into a general API.
- Exposing internal gRPC services directly to browsers.
`, [
  quiz({
    slug: 'quiz-public-api-style',
    prompt: 'Your SaaS needs an API that customers\' developers integrate against from many languages, with responses cacheable at the edge. Which style fits best?',
    options: [
      'REST over HTTP with an OpenAPI description',
      'gRPC with protobuf contracts',
      'GraphQL over POST with no persisted queries',
      'A private BFF tailored to your own mobile app',
    ],
    answer: 0,
    hints: ['Who are the clients, and what must cache?'],
    explanation: 'REST works from every language and tool, and GET responses are cacheable by browsers and CDNs. gRPC is awkward for browsers and partners, GraphQL POSTs do not cache at the edge, and a BFF serves one client of yours, not third parties.',
    skills: ['http-semantics', 'architecture-decisions'],
  }),
  flashcard({
    slug: 'card-bff',
    front: 'What is a backend-for-frontend (BFF), and what problem does it solve?',
    back: 'A thin server owned by one client team that exposes **one endpoint per screen**, fans out to internal services over fast datacenter links, and returns a payload shaped for that screen. It replaces many slow device round trips with one.',
    explanation: 'BFFs pay off most for mobile clients on high-latency networks; they should stay thin, with business rules in the services.',
  }),
  stepsEx({
    slug: 'worked-pick-api-style',
    title: 'One product, three consumers',
    prompt: 'A project-management SaaS has a web app, a mobile app, partner integrations, and eight internal services. Interviewer: "What API style would you use?"',
    steps: [
      { text: 'Refuse the single answer and split by consumer. Partners integrate from many languages and need a stable, documented contract.',
        question: 'What do partners get?', options: ['A versioned REST API with OpenAPI docs', 'Direct gRPC access to internal services', 'The mobile BFF'], answer: 0 },
      { text: 'Partners get REST: universal, cacheable for GETs, and easy to version (the gateway lesson covers how). The web app has dozens of screens with different shapes.',
        question: 'What is a reasonable choice for the web app\'s screens?', options: ['GraphQL with persisted queries and cost limits, or the same REST API', 'gRPC from the browser', 'A separate database per screen, so each page reads exactly what it shows'], answer: 0 },
      { text: 'GraphQL fits many screen shapes if you add persisted queries (cacheable GETs) and cost limits; plain REST is also fine if screens map well to resources. Mobile sits on high-latency networks.',
        question: 'What does mobile get?', options: ['A thin BFF with one endpoint per screen', 'The partner REST API called ten times per screen', 'GraphQL with no limits'], answer: 0 },
      { text: 'A BFF turns the home screen\'s five device round trips into one. Internally, services talk gRPC for typed contracts. The senior close: "all of these sit on one domain model; the styles are adapters, not separate systems."' },
    ],
    hints: ['Who is calling, and over what network?'],
    explanation: 'Splitting by consumer turns a style war into a set of easy decisions. Naming the costs you accepted (GraphQL caching and limits, BFF ownership) and keeping one domain model behind the adapters is what makes the answer senior.',
    skills: ['architecture-decisions'],
  }),
  fnEx({
    slug: 'cacheability',
    title: 'Where can this response be cached?',
    prompt:
      'Export `cacheability(endpoints)`. Each endpoint is `{ name, style, method, persisted, personalized }` with `style` `\'rest\'`, `\'graphql\'` or `\'grpc\'`. Decide with the first matching rule:\n\n' +
      '1. `grpc` → `\'none\'`, reason `\'grpc is not http-cacheable\'`;\n' +
      '2. `graphql` unless it is a GET with `persisted: true` → `\'none\'`, `\'graphql query in a POST body\'`;\n' +
      '3. method other than GET → `\'none\'`, `\'not a safe method\'`;\n' +
      '4. `personalized` → `\'browser\'`, `\'private per-user response\'`;\n' +
      '5. otherwise → `\'cdn\'`, `\'public GET\'`.\n\n' +
      'Return `[{ name, cache, reason }]` in input order. (A simplified model of HTTP caching; course 25 covers the headers in detail.)',
    fn: 'cacheability',
    cases: [[ENDPOINTS], [[{ name: 'GET /graphql?id=me', style: 'graphql', method: 'GET', persisted: true, personalized: true }, { name: 'DELETE /cart/3', style: 'rest', method: 'DELETE', persisted: false, personalized: true }]]]
      .map((args) => ({ args, expect: cacheabilityRef(...args) })),
    starter: S('cacheability(endpoints)'),
    solution: code`
      export function cacheability(endpoints) {
        return endpoints.map((e) => {
          let cache;
          let reason;
          if (e.style === 'grpc') { cache = 'none'; reason = 'grpc is not http-cacheable'; }
          else if (e.style === 'graphql' && !(e.method === 'GET' && e.persisted)) { cache = 'none'; reason = 'graphql query in a POST body'; }
          else if (e.method !== 'GET') { cache = 'none'; reason = 'not a safe method'; }
          else if (e.personalized) { cache = 'browser'; reason = 'private per-user response'; }
          else { cache = 'cdn'; reason = 'public GET'; }
          return { name: e.name, cache, reason };
        });
      }
    `,
    hints: ['Order matters: style rules before method and personalization.'],
    explanation: 'The same product page is edge-cacheable as a REST GET or a persisted GraphQL query, and uncacheable as an ad-hoc GraphQL POST. A persisted query that returns personal data is still only browser-cacheable. This is the hidden cost of "just use GraphQL" for read-heavy public pages.',
    skills: ['caching', 'http-semantics'],
  }),
  fnEx({
    slug: 'bff-compose',
    title: 'Direct calls versus a BFF',
    prompt:
      'Export `bffCompose({ calls, mobileRttMs, dcRttMs })`. Each call is `{ name, ms, dependsOn }` where `dependsOn` is another call\'s name or `null`. A call starts when its dependency finishes (or at 0) and finishes after one round trip plus its own `ms`; independent calls run in parallel.\n\n' +
      '- **Direct**: the device makes every call, each round trip costing `mobileRttMs`. `directMs` is the latest finish.\n' +
      '- **BFF**: the device makes one call (`mobileRttMs`) and the BFF makes all calls inside the datacenter with `dcRttMs` round trips: `bffMs = mobileRttMs + latest finish with dcRttMs`.\n\n' +
      'Return `{ directMs, bffMs, savedMs, deviceRequests: { direct, bff } }` where `direct` is the number of calls and `bff` is 1.',
    fn: 'bffCompose',
    cases: [
      [{ calls: HOME_CALLS, mobileRttMs: 150, dcRttMs: 2 }],
      [{ calls: HOME_CALLS, mobileRttMs: 20, dcRttMs: 2 }],
      [{ calls: [{ name: 'a', ms: 10, dependsOn: null }, { name: 'b', ms: 10, dependsOn: 'a' }, { name: 'c', ms: 10, dependsOn: 'b' }], mobileRttMs: 100, dcRttMs: 1 }],
    ].map((args) => ({ args, expect: bffRef(...args) })),
    starter: S('bffCompose({ calls, mobileRttMs, dcRttMs })'),
    solution: code`
      export function bffCompose({ calls, mobileRttMs, dcRttMs }) {
        const byName = new Map(calls.map((c) => [c.name, c]));
        const longest = (rtt) => {
          const memo = new Map();
          const finish = (c) => {
            if (memo.has(c.name)) return memo.get(c.name);
            const start = c.dependsOn ? finish(byName.get(c.dependsOn)) : 0;
            const f = start + rtt + c.ms;
            memo.set(c.name, f);
            return f;
          };
          return Math.max(0, ...calls.map(finish));
        };
        const directMs = longest(mobileRttMs);
        const bffMs = mobileRttMs + longest(dcRttMs);
        return { directMs, bffMs, savedMs: directMs - bffMs, deviceRequests: { direct: calls.length, bff: 1 } };
      }
    `,
    hints: ['Write one `longest(rtt)` helper and call it with each round-trip time.', 'A call\'s finish is its dependency\'s finish plus rtt plus ms.'],
    explanation: 'On a 150 ms mobile network the BFF saves the second device round trip on the profile → feed chain, cutting 460 ms to 314 ms and four device requests to one. On a 20 ms network the saving shrinks to a few milliseconds, which is why BFFs matter most for mobile. A three-step dependency chain shows the biggest win: each step stops paying the mobile round trip.',
    skills: ['architecture-decisions', 'reliability'],
  }),
  fnEx({
    slug: 'query-depth',
    title: 'Measure a GraphQL query',
    prompt:
      'Export `queryDepth(query)`. A query is a list of selections `{ name, first?, fields? }` where `fields` holds nested selections. Top-level selections are at depth 1. Return `{ depth, fields }`: the deepest level reached and the total number of selections at all levels.',
    fn: 'queryDepth',
    cases: [[DEEP_QUERY], [[{ name: 'me' }, { name: 'settings', fields: [{ name: 'theme' }] }]], [[]]].map((args) => ({ args, expect: depthRef(...args) })),
    starter: S('queryDepth(query)'),
    solution: code`
      export function queryDepth(query) {
        let depth = 0;
        let fields = 0;
        const walk = (sels, d) => {
          for (const s of sels) {
            fields++;
            depth = Math.max(depth, d);
            walk(s.fields ?? [], d + 1);
          }
        };
        walk(query, 1);
        return { depth, fields };
      }
    `,
    hints: ['Recurse with the current depth as a parameter.', "Write `walk(selections, depth)` that counts every selection, records the largest depth seen, and calls `walk(s.fields ?? [], depth + 1)`. Start with `walk(query, 1)`."],
    explanation: 'Depth and field count are the cheapest limits a GraphQL server can enforce before executing anything. They are not enough on their own: the 7-field query here looks small but its list arguments multiply it into thousands of resolver calls, which the challenge measures.',
    skills: ['recursion'],
    reviewOf: ref(M, 'api-style', 'query-cost'),
  }),
  outputEx({
    slug: 'output-graphql-cache',
    title: 'Why CDNs ignore GraphQL POSTs',
    code: code`
      const requests = [
        { method: 'POST', url: '/graphql', body: '{ product(id: 1) { name } }' },
        { method: 'POST', url: '/graphql', body: '{ product(id: 2) { name price } }' },
        { method: 'GET', url: '/graphql?id=productPage&vars=%7B%22id%22%3A1%7D', body: '' },
        { method: 'GET', url: '/graphql?id=productPage&vars=%7B%22id%22%3A2%7D', body: '' },
      ];
      const cacheKey = (r) => r.method + ' ' + r.url;
      const keys = requests.map(cacheKey);
      console.log('distinct cache keys:', new Set(keys).size, 'for', requests.length, 'different queries');
      for (const r of requests) console.log(cacheKey(r), r.method === 'GET' ? 'cacheable' : 'not cached');`,
    hints: ['A CDN builds its key from the method and URL, not the body.'],
    explanation: 'Two different POST queries share the key `POST /graphql`, so a cache keyed on method and URL could only mix them up; CDNs simply do not cache POST. Persisted queries move the query identity and variables into the URL, giving each a distinct, cacheable GET key.',
  }),
  spotEx({
    slug: 'spot-bff-serial',
    title: 'The BFF estimate is too slow',
    prompt: 'The BFF calls profile (80 ms), feed (200 ms) and promos (60 ms) in parallel, with 2 ms datacenter round trips and a 150 ms mobile round trip. The estimate says 496 ms; it should be 352 ms. Click the buggy line.',
    code: code`
      function bffLatency(calls, dcRttMs, mobileRttMs) {
        let serverMs = 0;
        for (const c of calls) {
          serverMs += dcRttMs + c.ms;
        }
        return mobileRttMs + serverMs;
      }`,
    bugLines: [4],
    hints: ['How do parallel calls combine?'],
    explanation: 'Line 4 adds the calls as if they ran one after another (346 ms of server time). Parallel calls cost the slowest one: `serverMs = Math.max(serverMs, dcRttMs + c.ms)`, giving 202 ms plus the 150 ms mobile round trip.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-consumer-style',
    title: 'Consumer to API style',
    prompt: 'Match each consumer with the API style you would offer it.',
    pairs: [
      ['Partner developers in many languages', 'REST with an OpenAPI spec'],
      ['Mobile home screen on 3G', 'A per-screen BFF endpoint'],
      ['High-volume internal service calls', 'gRPC with protobuf contracts'],
      ['Web app with dozens of screen shapes', 'GraphQL with persisted queries'],
      ['Customers who want change notifications', 'Signed webhook callbacks'],
    ],
    hints: ['Match each consumer\'s constraint: reach, latency, volume, flexibility, or push.'],
    explanation: 'Each style answers one consumer\'s main constraint. Webhooks are the API style for push: the provider calls the customer, signed so they can verify it (course 31 covers signatures).',
  }),
  quiz({
    slug: 'quiz-senior-api-style',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "Should we move our REST API to GraphQL?" Which answer shows senior judgment?',
    options: [
      'For the web app, maybe, with persisted queries and cost limits; keep REST for partners, since they need stable contracts and edge caching.',
      'Yes: build a federated GraphQL supergraph across every service, retire REST entirely, and expose the graph to partners as the public API.',
      'Yes, because GraphQL is more modern, has better tooling, and lets clients fetch exactly the fields they need without any extra work.',
      'No, because GraphQL has the N+1 problem and caching issues, so it is never a good fit for a production SaaS of any size.',
    ],
    answer: 0,
    hints: ['Look for a per-consumer answer that names the costs and their fixes.'],
    explanation: 'The first answer applies GraphQL where it fits, names its costs with mitigations, and keeps REST where it is stronger. The federated supergraph is over-engineered for the question; "more modern" is not a reason; and "never" ignores that N+1 and caching have known fixes (batch loaders, persisted queries).',
    skills: ['architecture-decisions', 'senior-signals'],
  }),
  writtenEx({
    slug: 'written-graphql-everything',
    title: 'Mock answer: "why not GraphQL for everything?"',
    difficulty: 2,
    prompt: 'Interviewer: **"Your web team loves GraphQL. Why not use it for everything, including the public partner API?"** Answer in 6-10 sentences. Cover caching, abuse and rate limiting, partner expectations, and where GraphQL does fit.',
    starter: 'Where GraphQL fits:\n\nCaching:\n\nAbuse and limits:\n\nPartners:\n\nMy split:\n',
    solution:
      'GraphQL fits our web app well: many screens with different shapes, one team owning the schema, and fewer round trips. For everything else the costs matter more. Ad-hoc queries arrive as POST bodies, so CDNs and browsers cannot cache them; for read-heavy public data that means more origin load unless every client uses persisted queries. A single query can request nested lists that fan out into thousands of resolver calls, so a public endpoint needs depth limits, cost analysis and rate limits by query cost rather than by request count, which is real engineering. Partners mostly want stable, documented resources they can call with curl from any language and pin to a version; REST with OpenAPI gives them that, and HTTP semantics like ETags and 304s work out of the box. So my split is GraphQL with persisted queries and cost limits for our own web clients, REST for partners, and gRPC between internal services, all backed by the same domain services. I would revisit offering public GraphQL if partners repeatedly asked for flexible queries and we had the cost-limiting in place.',
    rubric: [
      { id: 'mid-fit', label: 'Mid bar: says where GraphQL genuinely fits (many screen shapes, fewer round trips).' },
      { id: 'mid-caching', label: 'Mid bar: explains the caching cost of POST queries and names persisted queries.' },
      { id: 'mid-partners', label: 'Mid bar: explains why partners are better served by stable REST resources.' },
      { id: 'senior-cost-limits', label: 'Senior bar: describes query cost analysis and rate limiting by cost, not request count.' },
      { id: 'senior-one-model', label: 'Senior bar: keeps one domain model behind several API styles and gives a revisit condition.' },
    ],
    hints: ['Fit, caching, abuse, partners, split.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The challenge below is the mechanism behind the abuse point: cost grows with the product of list sizes, not with the number of fields.',
    skills: ['architecture-decisions', 'http-semantics'],
  }),
  fnEx({
    slug: 'query-cost',
    title: 'Challenge: GraphQL query cost limits',
    difficulty: 3,
    prompt:
      'Export `queryCost(query, limits)`. A query is a list of selections `{ name, first?, fields? }`; `first` is a list size argument. `limits` is `{ maxDepth, maxCost, maxFirst }`.\n\n' +
      '- **Cost**: every selection is resolved once per item of its parent lists. Top-level selections resolve once. A selection resolved `m` times passes `m * (first ?? 1)` to its children. `cost` is the total number of resolutions across all selections.\n' +
      '- **Depth**: top-level selections are depth 1.\n' +
      '- **Errors**, in this order: walking depth-first in input order, each selection with `first > maxFirst` adds `\'first <n> > <max> at <path>\'` (path = names joined with `.`); then `\'depth <d> > <max>\'` if over; then `\'cost <c> > <max>\'` if over.\n\n' +
      'Return `{ depth, cost, ok, errors }` with `ok` true when there are no errors.',
    fn: 'queryCost',
    cases: [
      [DEEP_QUERY, { maxDepth: 6, maxCost: 5000, maxFirst: 100 }],
      [DEEP_QUERY, { maxDepth: 4, maxCost: 1000, maxFirst: 30 }],
      [[{ name: 'search', first: 500, fields: [{ name: 'id' }, { name: 'tags', first: 10, fields: [{ name: 'label' }] }] }, { name: 'me' }], { maxDepth: 5, maxCost: 10000, maxFirst: 100 }],
      [[{ name: 'me', fields: [{ name: 'name' }] }], { maxDepth: 2, maxCost: 10, maxFirst: 10 }],
    ].map((args) => ({ args, expect: costRef(...args) })),
    starter: S('queryCost(query, limits)'),
    solution: code`
      export function queryCost(query, limits) {
        let depth = 0;
        let cost = 0;
        const errors = [];
        const walk = (sels, d, mult, path) => {
          for (const s of sels) {
            const p = path ? path + '.' + s.name : s.name;
            cost += mult;
            depth = Math.max(depth, d);
            if (s.first !== undefined && s.first > limits.maxFirst) {
              errors.push('first ' + s.first + ' > ' + limits.maxFirst + ' at ' + p);
            }
            walk(s.fields ?? [], d + 1, mult * (s.first ?? 1), p);
          }
        };
        walk(query, 1, 1, '');
        if (depth > limits.maxDepth) errors.push('depth ' + depth + ' > ' + limits.maxDepth);
        if (cost > limits.maxCost) errors.push('cost ' + cost + ' > ' + limits.maxCost);
        return { depth, cost, ok: errors.length === 0, errors };
      }
    `,
    hints: ['Carry three things down the recursion: depth, multiplier, and path.', 'A selection adds its own multiplier to the cost, then multiplies by its `first` for its children.', 'Build messages with `+`.'],
    explanation: 'The seven-field query costs 3,102 resolutions: 50 repositories times 20 issues makes 1,000 titles, 1,000 authors and 1,000 logins. Limiting by request count would treat it like a one-field query. Cost analysis before execution, plus rate limits by cost, is how public GraphQL APIs stay safe; in an interview it is the answer to "what stops someone from asking for everything?"',
    skills: ['recursion', 'rate-limiting'],
  }),
]);

// ---------- Lesson 2: rendering and client data architecture ----------

const rendering = lesson('rendering-client-data', 'Rendering and client data architecture', `
## Decide per page, then decide where data lives

Full-stack design rounds often ask about the client: how pages render, where data is cached, and how fast the page must be. Make the rendering decision **per page type**, not per app:

- **SSG** (static generation at build time): content that is the same for everyone and rarely changes, like marketing pages and docs. Served from a CDN, fastest possible.
- **ISR** (incremental regeneration): shared content that changes every few minutes or that has too many pages to build up front, like 200,000 product pages. The CDN serves a cached page and regenerates it in the background.
- **SSR** (render per request on the server): content that must be fresh to the second or personalized **and** indexable by search engines, like search results.
- **CSR** (render in the browser after loading JavaScript): personalized pages behind login with no SEO need, like dashboards and carts.

Then the **data layers**. A client read can be answered by the in-memory query cache (the server-state caches from courses 13 and 36: stale-while-revalidate, query keys, invalidation), the browser HTTP cache (\`max-age\`), a shared CDN (\`s-maxage\`, only for public responses), or the origin. Personalized data must never land in a shared cache: one wrong \`public\` header shows one customer's dashboard to another. **Optimistic updates** (course 36) are worth it for frequent, low-risk, easily reverted actions (star, rename, reorder) and wrong for actions whose outcome the server decides (payments, unique usernames). Offline-first sync, with drafts queues and conflict merges, is course 50's project.

Finally, a **performance budget**: a JavaScript size limit per route and a target for time to content. Without one, every feature adds 30 KB and nobody owns the total.

These drills are simplified models of browser and CDN behavior, labeled as such: real frameworks and caches have more knobs (Age headers, revalidation, streaming).

### Worked example: a rule table per page

\`\`\`js
function strategyFor(p) {
  if (p.personalized && !p.seo) return 'CSR';              // behind login, no crawler
  if (p.personalized) return 'SSR';                        // personal and indexable
  if (p.changesEveryMin !== null && p.changesEveryMin < 1) return 'SSR';  // too fresh to cache
  if (p.changesEveryMin === null && p.pageCount <= 10000) return 'SSG';   // build once
  return 'ISR';                                            // shared, changes, or too many pages
}
\`\`\`

Line by line: personalization rules out shared caches, so personalized pages are CSR or, when they must be indexed, SSR. Shared content that changes faster than any cache window renders per request. Static content with a manageable page count is built once; everything else is cached and regenerated in the background. For a store: the home page is SSG, product pages ISR, search SSR, cart CSR.

### Mid vs senior

| A mid answer says... | A senior answer adds... |
|---|---|
| "Use Next.js with SSR." | A strategy per page type with the reason (personalization, freshness, page count, SEO). |
| "Cache API responses." | Which layer caches what, and a rule that personalized responses never reach a shared cache. |
| "Optimistic updates feel fast." | Which actions qualify, and what the rollback looks like when the server says no. |
| "Keep the bundle small." | A per-route budget with a number, enforced in CI, and which chunk to lazy-load first. |

### Common mistakes

- Server-rendering everything "for SEO", including dashboards no crawler can reach.
- Marking personalized responses \`public\` so a CDN serves them to the wrong user.
- Applying optimistic updates to actions the server can reject for business reasons.
- Measuring performance on a fast laptop instead of a budget for a mid-range phone.
`, [
  quiz({
    slug: 'quiz-ssg-or-ssr',
    prompt: 'An e-commerce site has 200,000 product pages. Prices change a few times a day; every visitor sees the same page; SEO matters. Which rendering strategy fits best?',
    options: [
      'ISR: serve cached pages from the CDN and regenerate each one in the background once stale',
      'SSG: build all 200,000 pages on every deploy',
      'CSR: ship one cached empty shell from the CDN and fetch the current product and price in the browser',
      'SSR on every request with no caching',
    ],
    answer: 0,
    hints: ['Shared, indexable, changes sometimes, too many pages to build each deploy.'],
    explanation: 'ISR gets CDN speed for shared pages without rebuilding 200,000 pages per deploy, and refreshes them as prices change. SSG builds would take too long, CSR hurts SEO and first paint, and uncached SSR pays origin cost on every view.',
    skills: ['architecture-decisions', 'caching'],
  }),
  flashcard({
    slug: 'card-server-state',
    front: 'What is the difference between server state and client state in a web app?',
    back: '**Server state** is a cached copy of data the server owns (orders, profiles): it can go stale and needs fetching, deduping and invalidation. **Client state** is owned by the UI (an open modal, a draft form): it is never stale because nothing else changes it.',
    explanation: 'Keeping server state in a query cache instead of a global store is the main client-data architecture decision; course 36 builds both.',
  }),
  stepsEx({
    slug: 'worked-product-pages',
    title: 'Rendering and caching a store, page by page',
    prompt: 'Interviewer: "Design the web client architecture for an online store: home page, product pages, search, cart, and account dashboard." Follow the answer and predict each move.',
    steps: [
      { text: 'Classify each page by personalization, freshness and SEO. The home page is the same for everyone, changes weekly, and must be indexed.',
        question: 'How should the home page render?', options: ['SSG, rebuilt when marketing publishes', 'CSR behind a loading spinner', 'SSR on every request'], answer: 0 },
      { text: 'Home is SSG. Product pages are shared and indexable but there are 200,000 of them with changing prices: ISR with a short revalidation window. Search results depend on the query string and must be fresh and indexable.',
        question: 'And the cart and dashboard?', options: ['CSR behind login, fetching from the API into a client query cache', 'SSG, since they look the same for everyone and rarely change at all', 'ISR with a 1-minute window'], answer: 0 },
      { text: 'Cart and dashboard are personalized with no SEO need: CSR. Their data goes through a query cache (stale-while-revalidate) and responses carry `Cache-Control: private`, never `public`, so no CDN stores them.',
        question: 'Which cart action is a good candidate for an optimistic update?', options: ['Changing an item\'s quantity, rolled back if the server rejects it', 'Placing the order and charging the card', 'Applying a coupon code whose validity and discount the server decides'], answer: 0 },
      { text: 'Quantity changes are frequent and easy to revert, so show them immediately and reconcile; checkout and coupons wait for the server. Close with budgets: "product pages ship under 170 KB of JavaScript and render content in under 1.5 s on a mid-range phone, checked in CI." The budget turns "fast" into something a team can enforce.' },
    ],
    hints: ['Personalization, freshness, SEO, page count: in that order.'],
    explanation: 'The answer decides rendering per page from a few properties, keeps personalized data out of shared caches, limits optimistic updates to reversible actions, and ends with an enforceable budget. That covers the whole frontend architecture question in four moves.',
    skills: ['architecture-decisions', 'state-management'],
  }),
  fnEx({
    slug: 'render-strategy',
    title: 'Choose a rendering strategy per page',
    prompt:
      'Export `renderStrategy(pages)`. Each page is `{ name, personalized, seo, changesEveryMin, pageCount }` where `changesEveryMin` is how often content changes in minutes, or `null` if it is effectively static. First matching rule wins:\n\n' +
      '1. personalized and not seo → `\'CSR\'`, reason `\'personalized, no seo need\'`;\n' +
      '2. personalized → `\'SSR\'`, `\'personalized and indexable\'`;\n' +
      '3. `changesEveryMin` not null and `< 1` → `\'SSR\'`, `\'changes faster than a cache window\'`;\n' +
      '4. `changesEveryMin` null and `pageCount <= 10000` → `\'SSG\'`, `\'static: build once\'`;\n' +
      '5. otherwise → `\'ISR\'`, `\'shared content: regenerate in the background\'`.\n\n' +
      'Return `[{ name, strategy, reason }]`.',
    fn: 'renderStrategy',
    cases: [[SITE_PAGES], [[{ name: 'public-profile', personalized: true, seo: true, changesEveryMin: 5, pageCount: 1e6 }, { name: 'changelog', personalized: false, seo: true, changesEveryMin: 1440, pageCount: 300 }]],
      [[{"name":"docs","personalized":false,"seo":true,"changesEveryMin":null,"pageCount":10000},{"name":"catalog","personalized":false,"seo":true,"changesEveryMin":null,"pageCount":10001},{"name":"prices","personalized":false,"seo":true,"changesEveryMin":1,"pageCount":50},{"name":"ticker","personalized":false,"seo":false,"changesEveryMin":0.5,"pageCount":1}]],]
      .map((args) => ({ args, expect: renderRef(...args) })),
    starter: S('renderStrategy(pages)'),
    solution: code`
      function strategyFor(p) {
        if (p.personalized && !p.seo) return { strategy: 'CSR', reason: 'personalized, no seo need' };
        if (p.personalized) return { strategy: 'SSR', reason: 'personalized and indexable' };
        if (p.changesEveryMin !== null && p.changesEveryMin < 1) return { strategy: 'SSR', reason: 'changes faster than a cache window' };
        if (p.changesEveryMin === null && p.pageCount <= 10000) return { strategy: 'SSG', reason: 'static: build once' };
        return { strategy: 'ISR', reason: 'shared content: regenerate in the background' };
      }

      export function renderStrategy(pages) {
        return pages.map((p) => ({ name: p.name, ...strategyFor(p) }));
      }
    `,
    hints: ['Personalization decides first, because it rules out shared caches.', "Then test the remaining rules in the listed order and return at the first match. `changesEveryMin === null` means static, which is not the same as a small number."],
    explanation: 'Docs with 40,000 pages are static but too many to build every deploy, so they land on ISR, like the product pages. A public profile is personalized per subject but must be indexed, so it is server-rendered. Each answer comes with a reason you can say out loud.',
    skills: ['architecture-decisions'],
    reviewOf: ref(M, 'rendering-client-data', 'page-plan'),
  }),
  fnEx({
    slug: 'cache-layers',
    title: 'Which cache layer answers each read?',
    prompt:
      'Export `cacheLayers(reads, policy)`. Reads are `{ t, user, resource, reload? }` in time order (ms). `policy[resource]` is `{ staleMs, maxAgeMs, sMaxAgeMs }`; `sMaxAgeMs: null` means the response is private and never stored by the CDN. Each user has an in-memory query cache and a browser HTTP cache; the CDN is shared by all users. Each cache remembers when it stored a resource. A read with `reload: true` first clears that user\'s in-memory cache (a full page load).\n\n' +
      'For each read, take the first layer that is fresh:\n' +
      '1. `\'memory\'` if stored less than `staleMs` ago;\n' +
      '2. `\'http\'` if the browser cache stored it less than `maxAgeMs` ago (then store in memory at `t`);\n' +
      '3. `\'cdn\'` if it is CDN-cacheable and the CDN stored it less than `sMaxAgeMs` ago (then store in http and memory at `t`);\n' +
      '4. otherwise `\'origin\'` (then store in the CDN if cacheable, and in http and memory, at `t`).\n\n' +
      'Return `{ served, counts }`: the layer per read, and `{ memory, http, cdn, origin }` totals. (A simplified model: it ignores Age headers and revalidation.)',
    fn: 'cacheLayers',
    cases: [
      [[
        { t: 0, user: 'ann', resource: 'product' }, { t: 1000, user: 'ann', resource: 'product' },
        { t: 5000, user: 'bob', resource: 'product' }, { t: 40000, user: 'ann', resource: 'product', reload: true },
        { t: 90000, user: 'cat', resource: 'product' }, { t: 0, user: 'ann', resource: 'cart' },
        { t: 20000, user: 'bob', resource: 'cart' }, { t: 21000, user: 'ann', resource: 'cart', reload: true },
      ].sort((a, b) => a.t - b.t), { product: { staleMs: 30000, maxAgeMs: 60000, sMaxAgeMs: 300000 }, cart: { staleMs: 5000, maxAgeMs: 0, sMaxAgeMs: null } }],
      [[{ t: 0, user: 'u', resource: 'r' }, { t: 100, user: 'u', resource: 'r' }, { t: 200, user: 'u', resource: 'r', reload: true }],
        { r: { staleMs: 50, maxAgeMs: 150, sMaxAgeMs: null } }],
      [[{"t":0,"user":"ann","resource":"me"},{"t":10,"user":"bob","resource":"me"},{"t":20,"user":"ann","resource":"me","reload":true},{"t":22,"user":"ann","resource":"me"}],{"me":{"staleMs":5,"maxAgeMs":30,"sMaxAgeMs":null}}],
    ].map((args) => ({ args, expect: layersRef(...args) })),
    starter: S('cacheLayers(reads, policy)'),
    solution: code`
      export function cacheLayers(reads, policy) {
        const memory = {};
        const http = {};
        const cdn = {};
        const counts = { memory: 0, http: 0, cdn: 0, origin: 0 };
        const served = [];
        for (const r of reads) {
          const pol = policy[r.resource];
          memory[r.user] ??= {};
          http[r.user] ??= {};
          if (r.reload) memory[r.user] = {};
          const mem = memory[r.user];
          const hc = http[r.user];
          let layer;
          if (mem[r.resource] !== undefined && r.t - mem[r.resource] < pol.staleMs) layer = 'memory';
          else if (hc[r.resource] !== undefined && r.t - hc[r.resource] < pol.maxAgeMs) {
            layer = 'http';
            mem[r.resource] = r.t;
          } else if (pol.sMaxAgeMs !== null && cdn[r.resource] !== undefined && r.t - cdn[r.resource] < pol.sMaxAgeMs) {
            layer = 'cdn';
            hc[r.resource] = r.t;
            mem[r.resource] = r.t;
          } else {
            layer = 'origin';
            if (pol.sMaxAgeMs !== null) cdn[r.resource] = r.t;
            hc[r.resource] = r.t;
            mem[r.resource] = r.t;
          }
          counts[layer]++;
          served.push(layer);
        }
        return { served, counts };
      }
    `,
    hints: ['Keep memory and http caches per user, and one shared CDN map.', 'A hit at a lower layer refreshes the layers above it.'],
    explanation: 'The product page hits the origin once: Bob and Cat get it from the CDN, and Ann\'s reload falls back to her browser cache. The private cart reaches the origin for every user and every reload, because it may not be stored in shared caches and has no browser max-age. That asymmetry is why public data should be designed to be shareable and personalized data kept small.',
    skills: ['caching', 'state-management'],
  }),
  fnEx({
    slug: 'budget-report',
    title: 'Check a JavaScript budget per route',
    prompt:
      'Export `budgetReport(routes, chunks, budgetKb)`. `chunks` maps chunk name to size in KB; each route is `{ path, chunks }` listing the chunks it loads (count a repeated name once). A chunk is **shared** if every route loads it.\n\n' +
      'For each route return `{ path, totalKb, over, lazyLoad }`: the total size rounded to 1 decimal, whether it exceeds `budgetKb`, and, only when over, the largest non-shared chunk on that route (ties by name) as the first candidate to lazy-load, or `null` if there is none. When not over, `lazyLoad` is `null`.',
    fn: 'budgetReport',
    cases: [
      [[{ path: '/', chunks: ['framework', 'app', 'hero'] }, { path: '/dashboard', chunks: ['framework', 'app', 'charts', 'grid', 'app'] }, { path: '/settings', chunks: ['framework', 'app', 'forms'] }],
        { framework: 45.2, app: 38.5, hero: 12, charts: 96.4, grid: 55, forms: 20.1 }, 170],
      [[{ path: '/a', chunks: ['core', 'big'] }, { path: '/b', chunks: ['core', 'big'] }], { core: 100, big: 90 }, 150],
      [[{"path":"/a","chunks":["core","big","big"]},{"path":"/b","chunks":["core"]}],{"core":100,"big":60.25,"unused":5},90],
    ].map((args) => ({ args, expect: budgetRef(...args) })),
    starter: S('budgetReport(routes, chunks, budgetKb)'),
    solution: code`
      export function budgetReport(routes, chunks, budgetKb) {
        const shared = new Set(Object.keys(chunks).filter((c) => routes.every((r) => r.chunks.includes(c))));
        return routes.map((r) => {
          const unique = [...new Set(r.chunks)];
          const total = unique.reduce((s, c) => s + chunks[c], 0);
          const over = total > budgetKb;
          let lazyLoad = null;
          if (over) {
            const own = unique
              .filter((c) => !shared.has(c))
              .sort((a, b) => chunks[b] - chunks[a] || (a < b ? -1 : 1));
            lazyLoad = own[0] ?? null;
          }
          return { path: r.path, totalKb: Math.round(total * 10) / 10, over, lazyLoad };
        });
      }
    `,
    hints: ['Compute the shared set once, before looking at individual routes.', "Deduplicate each route's chunks with a `Set` before summing. When a route is over budget, sort its non-shared chunks by size (largest first, then name) and take the first, or `null`."],
    explanation: 'The dashboard ships 235 KB against a 170 KB budget, and the charts chunk is the obvious lazy-load: render the grid first, load charts when they scroll into view. In the second case every chunk is shared, so there is nothing route-specific to defer; the fix is shrinking the shared code, a different conversation.',
    skills: ['architecture-decisions'],
  }),
  outputEx({
    slug: 'output-cache-layers',
    title: 'A personalized response in a shared cache',
    code: code`
      const cdn = new Map();
      function fetchDashboard(user, cacheControl) {
        const key = 'GET /dashboard';
        if (cacheControl.includes('public') && cdn.has(key)) return cdn.get(key) + ' (from CDN)';
        const body = 'dashboard for ' + user;
        if (cacheControl.includes('public')) cdn.set(key, body);
        return body + ' (from origin)';
      }
      console.log(fetchDashboard('ann', 'public, s-maxage=60'));
      console.log(fetchDashboard('bob', 'public, s-maxage=60'));
      cdn.clear();
      console.log(fetchDashboard('ann', 'private, max-age=0'));
      console.log(fetchDashboard('bob', 'private, max-age=0'));`,
    hints: ['The CDN key does not include the user.'],
    explanation: 'With `public`, Bob receives Ann\'s dashboard from the CDN, because the cache key is just the URL. With `private`, each request goes to the origin and each user gets their own page. One header is the difference between a fast page and a data leak.',
  }),
  spotEx({
    slug: 'spot-cdn-private',
    title: 'Users see each other\'s account pages',
    prompt: 'After a refactor, customers report seeing another customer\'s account page. `cacheHeaders({ personalized: true })` returns `\'public, s-maxage=300\'`. Click the buggy line.',
    code: code`
      function cacheHeaders(page) {
        if (page.noStore) return 'no-store';
        if (!page.personalized) return 'private, max-age=0';
        return 'public, s-maxage=300';
      }`,
    bugLines: [3],
    hints: ['Which pages are safe to store in a shared cache?'],
    explanation: 'Line 3 has the condition inverted: personalized pages fall through to the `public` header and get cached by the CDN for everyone, while shared pages are marked private. It should read `if (page.personalized) return \'private, max-age=0\';`. Inverted cache conditions are among the most damaging one-character bugs on the web.',
    skills: ['debugging', 'caching'],
  }),
  matchEx({
    slug: 'match-page-strategy',
    title: 'Page to rendering strategy',
    prompt: 'Match each page with the rendering strategy that fits it best.',
    pairs: [
      ['Pricing page, same for everyone, edited monthly', 'SSG at build time'],
      ['Half a million listing pages with changing prices', 'ISR with background regeneration'],
      ['Search results for any query string', 'SSR per request'],
      ['Admin analytics dashboard behind login', 'CSR with a client query cache'],
      ['Public user profile pages that must be indexed', 'SSR with a short shared cache'],
    ],
    hints: ['Personalization, freshness, page count, SEO.'],
    explanation: 'Static and few pages build once; shared and many or changing pages regenerate in the background; fresh-per-request content renders on the server; private pages with no crawler render in the browser. Public profiles are per-subject but identical for every viewer, so a short shared cache in front of SSR is safe.',
  }),
  quiz({
    slug: 'quiz-optimistic-where',
    prompt: 'In a project-management app, which action is the best candidate for an optimistic update?',
    options: [
      'Starring a project: frequent, almost never rejected, and easy to undo',
      'Upgrading the workspace to a paid plan',
      'Choosing a workspace URL that must be globally unique',
      'Deleting a project and all of its files permanently',
    ],
    answer: 0,
    hints: ['Which outcome can the client predict, and which can be cheaply rolled back?'],
    explanation: 'Optimistic updates fit actions the client can predict and revert quietly. Payments and unique names are decided by the server, and a permanent delete must not look done before it is. Course 36 builds the snapshot-and-rollback mechanics.',
    skills: ['state-management'],
  }),
  quiz({
    slug: 'quiz-senior-rendering',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "How would you render our SaaS: marketing site, docs, and the logged-in app?" Which answer shows senior judgment?',
    options: [
      'SSG for marketing, ISR for docs, CSR for the app with a query cache and private headers, plus a per-route JS budget checked in CI.',
      'SSR everything at the edge with streaming, a GraphQL BFF per page, a service worker cache, and micro-frontends per team from day one.',
      'Server-render the whole thing with one framework so SEO is covered everywhere and we never have to think about client caching rules.',
      'Make it a single-page app for everything so we only build one kind of page and the API stays the same for every screen we ship.',
    ],
    answer: 0,
    hints: ['Look for a strategy per page type, cache safety, and an enforceable budget.'],
    explanation: 'The first answer picks per page type, keeps personalized data out of shared caches, and makes performance enforceable. The second is over-engineered for the question; the third renders private pages no crawler can see; the fourth hurts SEO and first paint on the marketing site.',
    skills: ['architecture-decisions', 'senior-signals'],
  }),
  writtenEx({
    slug: 'written-dashboard-client',
    title: 'Mock answer: the data layer of a dashboard client',
    difficulty: 2,
    prompt: 'Interviewer: **"Design the client-side data layer for a SaaS analytics dashboard: 12 widgets, filters in the URL, data refreshed every minute, and users who keep the tab open all day."** Answer in 6-10 sentences. Cover server state vs client state, caching and refetching, cache safety, optimistic updates, and a performance budget.',
    starter: 'Server state vs client state:\n\nFetching, caching, refetching:\n\nCache safety:\n\nOptimistic updates:\n\nBudget:\n',
    solution:
      'I would split state in two. Widget data is server state: it lives in a query cache keyed by widget id plus the filter values, so two widgets asking for the same series share one request, and stale-while-revalidate shows the last data instantly while refetching. UI state like an open panel stays in local component state, and filters live in the URL so a reload or a shared link reproduces the view. Each query has a one-minute stale time matching the refresh cadence, refetches on window focus, and pauses polling when the tab is hidden, so an all-day tab does not hammer the API. Responses are personalized per tenant, so they carry `Cache-Control: private` and never touch the CDN; only the static app shell is cached publicly. Renaming a widget or reordering the layout is optimistic with rollback on error, but changing a data source waits for the server, because the server validates it. The dashboard route gets a JavaScript budget, say 200 KB, with the charting library loaded per widget type, and a target of first widgets visible in under two seconds on a mid-range laptop. I would watch the query cache size over a long session and garbage-collect queries for widgets that are no longer on screen.',
    rubric: [
      { id: 'mid-server-client', label: 'Mid bar: separates server state (query cache) from UI state, with filters in the URL.' },
      { id: 'mid-refetch', label: 'Mid bar: describes keys, stale time and refetch behavior that match the refresh cadence.' },
      { id: 'mid-private', label: 'Mid bar: keeps personalized responses out of shared caches.' },
      { id: 'senior-long-session', label: 'Senior bar: handles the all-day tab (pause polling when hidden, garbage-collect unused queries).' },
      { id: 'senior-budget', label: 'Senior bar: gives a concrete performance budget and a lazy-loading plan.' },
    ],
    hints: ['Start by sorting state into server state and UI state.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior delta is noticing the long-lived tab (polling and memory) and turning "fast" into a budget, both of which interviewers rarely hear unprompted.',
    skills: ['state-management', 'caching'],
  }),
  fnEx({
    slug: 'page-plan',
    title: 'Challenge: rendering plan against a latency budget',
    difficulty: 3,
    prompt:
      'Export `pagePlan(pages, env)`. Pages are `{ name, personalized, seo, changesEveryMin, pageCount, jsKb, budgetMs }`; `env` is `{ cdnMs, originMs, apiMs, kbPerMs }`.\n\n' +
      '1. **strategy**: the `renderStrategy` rules (personalized and not seo → CSR; personalized → SSR; changesEveryMin not null and < 1 → SSR; changesEveryMin null and pageCount <= 10000 → SSG; else ISR).\n' +
      '2. **ttcMs** (time to content, a toy model): SSG or ISR → `cdnMs`; SSR → `originMs + apiMs`; CSR → `cdnMs + Math.ceil(jsKb / kbPerMs) + apiMs`.\n' +
      '3. **ok**: `ttcMs <= budgetMs`.\n' +
      '4. **fix** (`null` when ok): the allowed strategies are, in this order: for personalized pages only `\'SSR\'`; otherwise `\'SSG\'` (only if changesEveryMin is null), `\'ISR\'` (only if changesEveryMin is null or >= 1), then `\'SSR\'`. Append `\'CSR\'` when the page is not seo. `fix` is the first allowed strategy other than the current one whose time to content fits the budget, or `\'none\'`.\n\n' +
      'Return `{ pages: [{ name, strategy, ttcMs, ok, fix }], unfixable }` where `unfixable` lists the names whose fix is `\'none\'`.',
    fn: 'pagePlan',
    cases: [
      [SITE_PAGES, { cdnMs: 80, originMs: 400, apiMs: 300, kbPerMs: 0.5 }],
      [SITE_PAGES, { cdnMs: 80, originMs: 1500, apiMs: 600, kbPerMs: 0.25 }],
      [[{ name: 'live-scores', personalized: false, seo: true, changesEveryMin: 0, pageCount: 0, jsKb: 100, budgetMs: 500 }], { cdnMs: 50, originMs: 300, apiMs: 400, kbPerMs: 1 }],
    ].map((args) => ({ args, expect: planRef(...args) })),
    starter: S('pagePlan(pages, env)'),
    solution: code`
      function strategyFor(p) {
        if (p.personalized && !p.seo) return 'CSR';
        if (p.personalized) return 'SSR';
        if (p.changesEveryMin !== null && p.changesEveryMin < 1) return 'SSR';
        if (p.changesEveryMin === null && p.pageCount <= 10000) return 'SSG';
        return 'ISR';
      }

      function ttcFor(strategy, page, env) {
        if (strategy === 'SSG' || strategy === 'ISR') return env.cdnMs;
        if (strategy === 'SSR') return env.originMs + env.apiMs;
        return env.cdnMs + Math.ceil(page.jsKb / env.kbPerMs) + env.apiMs;
      }

      export function pagePlan(pages, env) {
        const out = pages.map((p) => {
          const strategy = strategyFor(p);
          const ttcMs = ttcFor(strategy, p, env);
          const ok = ttcMs <= p.budgetMs;
          let fix = null;
          if (!ok) {
            const allowed = p.personalized ? ['SSR'] : [];
            if (!p.personalized) {
              if (p.changesEveryMin === null) allowed.push('SSG');
              if (p.changesEveryMin === null || p.changesEveryMin >= 1) allowed.push('ISR');
              allowed.push('SSR');
            }
            if (!p.seo) allowed.push('CSR');
            fix = allowed.find((s) => s !== strategy && ttcFor(s, p, env) <= p.budgetMs) ?? 'none';
          }
          return { name: p.name, strategy, ttcMs, ok, fix };
        });
        return { pages: out, unfixable: out.filter((p) => p.fix === 'none').map((p) => p.name) };
      }
    `,
    hints: ['Write `strategyFor` and `ttcFor` as separate helpers first.', 'Build the allowed list in the stated order, then search it for the first strategy that fits.', 'Never offer SSG or ISR for a personalized page: shared caches would leak it.'],
    explanation: 'With a fast origin, the 900 KB account dashboard is the only miss: CSR spends 1.8 s parsing JavaScript, and server rendering it fits the budget, so the plan says "render on the server or cut the bundle". With a slow origin and slow devices, search results and the dashboard both miss with no allowed alternative: search cannot be cached and SSR is too slow, and the dashboard is too heavy for the client and too slow to render on the server. Those pages need a faster backend or a smaller bundle, not a different rendering mode. The plan turns a rendering debate into numbers per page.',
    skills: ['architecture-decisions'],
  }),
]);

// ---------- Lesson 3: gateways and client versions ----------

const gateway = lesson('gateway-versioning', 'Gateways and clients you cannot force-upgrade', `
## What belongs at the edge, and how long old clients live

An API gateway sits in front of services and is the right place for **cross-cutting, business-agnostic** work: TLS termination, authenticating the token (signature, expiry), coarse per-tenant rate limits, request ids, routing by path and version, and translating old request shapes for old clients. **Authorization decisions** ("can this user edit this invoice?") and business rules stay in the services that own the data, because only they have the context. Course 24's systems view built the gateway mechanics; this lesson is about the policy decisions around them.

The hard part is **clients you cannot force-upgrade**. A web app updates on reload, but mobile apps stay installed for months, and partner integrations for years. That needs a **client-version policy**:

- A **minimum supported version** per platform, below which the API answers **426 Upgrade Required** and the app shows a hard upgrade screen.
- A **recommended version**, below which the app shows a soft prompt.
- **Version-aware routing** so old clients can keep hitting a legacy handler while new ones use the new service.
- A **sunset plan** with numbers: how many users are below the new minimum today, how fast they upgrade, and when enforcing it blocks few enough people.

This course owns client-version policy. Retiring a whole system (brownouts, long-tail migrations) is course 60.

### Worked example: compare versions as numbers

\`\`\`js
function compareVersions(a, b) {
  const x = a.split('.').map(Number);        // '4.10.0' -> [4, 10, 0]
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (x[i] !== y[i]) return x[i] - y[i];   // first differing part decides
  }
  return 0;
}
compareVersions('4.10.0', '4.9.2');           // positive: 4.10 is newer
'4.10.0' < '4.9.2';                          // true as strings: wrong
\`\`\`

Line by line: split each version into numeric parts, compare part by part, and let the first difference decide. String comparison looks at characters, so "1" in "10" sorts before "9", and \`4.10.0\` would be treated as older than \`4.9.2\`, blocking your newest users.

### Mid vs senior

| A mid answer says... | A senior answer adds... |
|---|---|
| "The gateway handles auth." | The split: authentication at the edge, authorization in the service that owns the data. |
| "Force users to update." | A minimum and a recommended version, with 426 and a soft prompt, and who gets blocked. |
| "Deprecate v1." | The share of users still on it, the upgrade rate, and the week enforcement becomes acceptable. |
| "Version in the URL." | Version-aware routing that keeps old clients on a legacy handler without forking the service. |

### Common mistakes

- Comparing version strings lexicographically.
- Putting business authorization in the gateway, where it drifts from the service's rules.
- Raising the minimum version without measuring who is below it.
- Forgetting partner integrations, which have no upgrade prompt at all.
`, [
  quiz({
    slug: 'quiz-gateway-or-service',
    prompt: 'Which check belongs in the owning service rather than the API gateway?',
    options: [
      'Whether this user may approve this specific invoice',
      'Whether the bearer token\'s signature and expiry are valid',
      'A coarse limit of 1,000 requests per minute per tenant',
      'Adding a request id header for tracing',
    ],
    answer: 0,
    hints: ['Which check needs the invoice\'s data and business rules?'],
    explanation: 'Approving an invoice depends on the invoice, the user\'s role in that tenant, and business rules only the billing service knows. Token validation, coarse rate limits and request ids are business-agnostic and belong at the edge.',
    skills: ['authorization', 'architecture-decisions'],
  }),
  flashcard({
    slug: 'card-min-version',
    front: 'What is a minimum supported client version, and how does the API enforce it?',
    back: 'The oldest app version the backend still serves for a platform. Requests from older versions get **426 Upgrade Required** (and the app shows a hard upgrade screen); versions between the minimum and the **recommended** version see a soft prompt.',
    explanation: 'It lets the backend drop old code paths on a schedule instead of supporting every version ever shipped.',
  }),
  stepsEx({
    slug: 'worked-raise-min-version',
    title: 'Raising the minimum mobile version',
    prompt: 'Interviewer: "The v1 orders endpoint is still called by older mobile apps. You want to delete it. How do you decide when?" Follow the answer and predict each move.',
    steps: [
      { text: 'Measure before deciding: which app versions call the v1 endpoint, and how many weekly active users each version has.',
        question: 'Users on versions below 4.2 are 10,000 of 100,000. What share would a minimum of 4.2 block today?', options: ['10%', '1%', '42%'], answer: 0 },
      { text: 'Enforcing today blocks 10% of active users, too many. Ship a soft prompt first: versions below the recommended 4.2 see an upgrade banner.',
        question: 'Users on old versions upgrade at about 30% of the remainder per week. Roughly how many remain after 4 weeks?', options: ['About 2,400', 'About 7,000', 'About 0'], answer: 0 },
      { text: '10,000 x 0.7^4 is about 2,400 users, 2.4% of the base. If the product\'s acceptable block rate is 2%, one or two more weeks get there.',
        question: 'What happens to the v1 endpoint during those weeks?', options: ['Version-aware routing keeps old clients on the legacy handler', 'It is deleted immediately', 'New clients are routed to it too, so the old version keeps its traffic'], answer: 0 },
      { text: 'Old versions keep routing to the legacy handler until the cutoff, then get 426 and a hard upgrade screen. The senior addition: check partner integrations separately (no prompts exist there), and put the cutoff date in the decision record with the block rate you accepted.' },
    ],
    hints: ['Measure, prompt, model the decay, then enforce.'],
    explanation: 'The answer turns "when can we delete v1?" into a measured share, a soft-prompt period, a decay estimate and an explicit acceptable block rate. The sunset-impact challenge in this lesson implements exactly that model.',
    skills: ['api-evolution', 'architecture-decisions'],
    reviewOf: ref(M, 'gateway-versioning', 'written-sunset-v1'),
  }),
  fnEx({
    slug: 'route-by-version',
    title: 'Version-aware routing',
    prompt:
      'Export `routeByVersion(table, req)`. Routes are `{ prefix, minVersion, maxVersion, target }` (`maxVersion` may be `null` for no upper bound); `req` is `{ path, version }`. Versions are `\'major.minor.patch\'` and must be compared **numerically** part by part.\n\n' +
      '1. A route matches when `path === prefix` or `path` starts with `prefix + \'/\'`. No match → `{ status: 404, target: null }`.\n' +
      '2. Keep only the matches with the **longest** prefix. Take the first (in table order) whose range contains the version: `version >= minVersion` and (`maxVersion` is null or `version < maxVersion`) → `{ status: 200, target }`.\n' +
      '3. If none contains it and the version is below every candidate\'s `minVersion` → `{ status: 426, target: null }`; otherwise `{ status: 404, target: null }`.',
    fn: 'routeByVersion',
    cases: [
      [ROUTES, { path: '/v1/orders/17', version: '2.4.0' }],
      [ROUTES, { path: '/v1/orders/17', version: '3.10.0' }],
      [ROUTES, { path: '/v1/orders/export', version: '4.10.1' }],
      [ROUTES, { path: '/v1/orders/export', version: '4.1.9' }],
      [ROUTES, { path: '/v1/users/3', version: '1.9.0' }],
      [ROUTES, { path: '/v2/users', version: '5.0.0' }],
      [ROUTES, { path: '/v1/orders', version: '0.9.0' }],
    ].map((args) => ({ args, expect: routeRef(...args) })),
    starter: S('routeByVersion(table, req)'),
    solution: code`
      function compareVersions(a, b) {
        const x = a.split('.').map(Number);
        const y = b.split('.').map(Number);
        for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
        return 0;
      }

      export function routeByVersion(table, req) {
        const matches = table.filter((r) => req.path === r.prefix || req.path.startsWith(r.prefix + '/'));
        if (!matches.length) return { status: 404, target: null };
        const len = Math.max(...matches.map((r) => r.prefix.length));
        const cands = matches.filter((r) => r.prefix.length === len);
        const hit = cands.find((r) =>
          compareVersions(req.version, r.minVersion) >= 0 &&
          (r.maxVersion === null || compareVersions(req.version, r.maxVersion) < 0));
        if (hit) return { status: 200, target: hit.target };
        if (cands.every((r) => compareVersions(req.version, r.minVersion) < 0)) return { status: 426, target: null };
        return { status: 404, target: null };
      }
    `,
    hints: ['Write a numeric `compareVersions` first.', 'Matching on `prefix + \'/\'` stops `/v1/orders` from matching `/v1/ordersx`.'],
    explanation: 'Version 2.4 is routed to the legacy orders handler and 3.10 to the new one, which only numeric comparison gets right. The export endpoint needs 4.2, so a 4.1.9 client gets 426 and an upgrade screen instead of a confusing failure. Routing by version is what lets the backend move clients to a new service gradually.',
    skills: ['api-evolution'],
  }),
  fnEx({
    slug: 'min-supported-version',
    title: 'The highest minimum you can afford',
    prompt:
      'Export `minSupportedVersion(usage, maxDroppedShare)`. `usage` is `[{ version, users }]` in any order. Sort versions numerically. For each version `V`, the dropped users are those on versions strictly below `V`. Return `{ version, droppedShare }` for the **highest** `V` whose dropped share (`dropped / total`) is at most `maxDroppedShare`, with `droppedShare` rounded to 4 decimals.',
    fn: 'minSupportedVersion',
    cases: [[MOBILE_USAGE, 0.1], [MOBILE_USAGE, 0.05], [MOBILE_USAGE, 0.2], [MOBILE_USAGE, 0], [[{ version: '1.0.0', users: 5 }], 0.5]]
      .map((args) => ({ args, expect: minVersionRef(...args) })),
    starter: S('minSupportedVersion(usage, maxDroppedShare)'),
    solution: code`
      function compareVersions(a, b) {
        const x = a.split('.').map(Number);
        const y = b.split('.').map(Number);
        for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
        return 0;
      }

      export function minSupportedVersion(usage, maxDroppedShare) {
        const sorted = [...usage].sort((a, b) => compareVersions(a.version, b.version));
        const total = sorted.reduce((s, u) => s + u.users, 0);
        let best = { version: sorted[0].version, droppedShare: 0 };
        let dropped = 0;
        for (const u of sorted) {
          if (dropped / total <= maxDroppedShare) {
            best = { version: u.version, droppedShare: Math.round((dropped / total) * 10000) / 10000 };
          }
          dropped += u.users;
        }
        return best;
      }
    `,
    hints: ['Walk versions oldest first, keeping a running total of users below the current one.', "Compare versions part by part as numbers, so `4.10.0` sorts after `4.9.0`. Before adding a version's users to the running total, check whether dropping everything below it is within the limit."],
    explanation: 'Accepting 10% dropped users lets you require 4.2.0 (10% of users are below it); at 5% you can only require 3.12.1. Seeing which version each tolerance buys makes the trade-off concrete for product managers, who own the acceptable number.',
    skills: ['api-evolution'],
    reviewOf: ref(M, 'gateway-versioning', 'sunset-impact'),
  }),
  fnEx({
    slug: 'upgrade-decision',
    title: 'Block, prompt, or serve',
    prompt:
      'Export `upgradeDecision(client, policy)`. `client` is `{ platform, version }`; `policy` maps platform to `{ min, recommended, killed? }` where `killed` lists exact versions known to be broken. Compare versions numerically. Return:\n' +
      '- `\'ok\'` if the platform has no policy;\n' +
      '- `\'block\'` if the version is in `killed` or below `min`;\n' +
      '- `\'prompt\'` if below `recommended`;\n' +
      '- otherwise `\'ok\'`.',
    fn: 'upgradeDecision',
    cases: [
      [{ platform: 'ios', version: '4.10.0' }, { ios: { min: '4.2.0', recommended: '4.9.0' } }],
      [{ platform: 'ios', version: '4.8.3' }, { ios: { min: '4.2.0', recommended: '4.9.0' } }],
      [{ platform: 'android', version: '3.12.1' }, { android: { min: '4.0.0', recommended: '4.9.0' } }],
      [{ platform: 'android', version: '4.9.1' }, { android: { min: '4.0.0', recommended: '4.9.0', killed: ['4.9.1'] } }],
      [{ platform: 'web', version: '0.0.1' }, { ios: { min: '4.2.0', recommended: '4.9.0' } }],
    ].map((args) => ({ args, expect: upgradeRef(...args) })),
    starter: S('upgradeDecision(client, policy)'),
    solution: code`
      function compareVersions(a, b) {
        const x = a.split('.').map(Number);
        const y = b.split('.').map(Number);
        for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
        return 0;
      }

      export function upgradeDecision(client, policy) {
        const p = policy[client.platform];
        if (!p) return 'ok';
        if ((p.killed ?? []).includes(client.version)) return 'block';
        if (compareVersions(client.version, p.min) < 0) return 'block';
        if (compareVersions(client.version, p.recommended) < 0) return 'prompt';
        return 'ok';
      }
    `,
    hints: ['Check the kill list before the version ranges.'],
    explanation: 'A kill list handles the release that corrupts data even though it is above the minimum: block exactly that version. Web clients have no policy because they update on reload; the version policy exists for installed apps.',
    skills: ['api-evolution'],
  }),
  outputEx({
    slug: 'output-version-compare',
    title: 'Strings versus version numbers',
    code: code`
      const versions = ['4.9.2', '4.10.0', '4.2.0', '3.12.1'];
      console.log('string sort:', [...versions].sort().join(' '));
      const num = (v) => v.split('.').map(Number);
      const cmp = (a, b) => {
        const x = num(a), y = num(b);
        for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
        return 0;
      };
      console.log('numeric sort:', [...versions].sort(cmp).join(' '));
      console.log("'4.10.0' < '4.9.2' as strings:", '4.10.0' < '4.9.2');
      console.log('4.10.0 older than 4.9.2 numerically:', cmp('4.10.0', '4.9.2') < 0);`,
    hints: ['Strings compare character by character.'],
    explanation: 'As strings, 3.12.1 < 4.10.0 < 4.2.0 < 4.9.2, which puts 4.10 before 4.2. Numerically the order is 3.12.1, 4.2.0, 4.9.2, 4.10.0. A minimum-version check written with `<` on strings would block your newest release.',
  }),
  spotEx({
    slug: 'spot-string-version',
    title: 'The newest app is blocked',
    prompt: 'After releasing app 4.10.0, every user on it sees the hard upgrade screen. The policy is `{ min: \'4.2.0\', recommended: \'4.9.0\' }`. Click the buggy line.',
    code: code`
      function upgradeDecision(client, policy) {
        const p = policy[client.platform];
        if (!p) return 'ok';
        if (client.version < p.min) return 'block';
        if (client.version < p.recommended) return 'prompt';
        return 'ok';
      }`,
    bugLines: [4],
    hints: ['How does JavaScript compare two strings?'],
    explanation: 'Line 4 compares versions as strings, and `\'4.10.0\' < \'4.2.0\'` is true because `\'1\'` sorts before `\'2\'`. The block fires before line 5 is reached. Both comparisons need a numeric version compare; line 4 is the one producing this symptom.',
    skills: ['debugging', 'api-evolution'],
  }),
  matchEx({
    slug: 'match-client-policy',
    title: 'Client situation to policy',
    prompt: 'Match each client situation with the policy response.',
    pairs: [
      ['App three releases old that still works', 'Soft upgrade prompt'],
      ['App release with a data-corrupting bug', 'Kill-list it and return 426'],
      ['Web app loaded from your own CDN', 'No version policy: it updates on reload'],
      ['Partner integration still calling v1', 'Deprecation header and a dated sunset'],
      ['Old app expecting a field v2 renamed', 'Translate the response at the gateway'],
    ],
    hints: ['How fast can each client change, and who controls it?'],
    explanation: 'Installed apps get prompts and, when necessary, hard blocks; web clients update themselves; partners need dated, communicated sunsets because nothing prompts them; and the gateway can translate shapes so old clients keep working during the transition.',
  }),
  quiz({
    slug: 'quiz-senior-versioning',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "We want to remove the old checkout endpoint. 7% of mobile sessions still call it. What do you do?" Which answer shows senior judgment?',
    options: [
      'Prompt those versions to upgrade, model the weekly decay to an agreed block rate, route old clients to the legacy handler until then, then return 426.',
      'Build a dedicated compatibility service with contract tests that emulates every old API version forever, so no client is ever blocked or prompted again.',
      'Remove it in the next release; users on old versions will notice the error and update their app from the store when checkout fails.',
      'Keep the endpoint indefinitely, since 7% of sessions is too many users to risk, and revisit the question if usage happens to drop.',
    ],
    answer: 0,
    hints: ['Look for measurement, a soft step, a modeled date, and an enforcement mechanism.'],
    explanation: 'The first answer combines a prompt, a decay model with an explicit acceptable rate, routing during the transition, and a clear enforcement mechanism. Emulating every version forever is over-engineered, breaking checkout loses revenue, and "indefinitely" never pays down the legacy code.',
    skills: ['api-evolution', 'senior-signals'],
  }),
  writtenEx({
    slug: 'written-sunset-v1',
    title: 'Senior follow-up: plan the v1 sunset',
    difficulty: 3,
    prompt: 'Interviewer: **"Our v1 API is called by mobile apps older than 4.2 (about 8% of weekly users) and by three partner integrations. We want it gone this quarter. Plan it."** Answer in 10-14 sentences: measurement, the mobile plan with numbers, the partner plan, the gateway mechanics, what you accept as residual impact, and the rollback.',
    starter: 'Measurement:\n\nMobile plan (numbers):\n\nPartners:\n\nGateway mechanics:\n\nResidual impact I accept:\n\nRollback:\n',
    solution:
      'First I would measure precisely: weekly active users per app version on each platform, requests to each v1 route, and which partner keys call which routes, because "8%" could hide one platform at 20%. For mobile, I would set recommended version 4.2 immediately so old apps show a soft upgrade prompt, and model the decay: if roughly a third of the remaining users upgrade each week, 8% becomes about 0.8% after six weeks. With product, I would agree on an acceptable block rate, say 1% of weekly users, and set the enforcement date from the model, re-checking the real numbers weekly. For partners I would not rely on prompts: email the three technical contacts with a dated sunset, add Deprecation and Sunset headers to every v1 response, offer a migration guide and a sandbox, and track their v1 call volume per key. At the gateway, version-aware routing keeps old clients on the legacy handler; on the enforcement date, requests from apps below 4.2 get 426 with an upgrade link, and partner keys still calling v1 get a clear error code that names the replacement endpoint. Before the hard cutoff I would run short brownouts, for example two one-hour windows a week apart where v1 returns errors, to flush out callers nobody knew about. The residual impact I accept is users who never upgrade, about 1%, who will see the upgrade screen; a partner who has not migrated is not acceptable, so their deadline gets escalated through account management instead. Rollback is cheap until the code is deleted: the gateway rule flips back to routing v1 to the legacy handler. I would delete the v1 code only a few weeks after enforcement, once the 426 rate has flattened, and record the decision, numbers and date in an ADR.',
    rubric: [
      { id: 'mid-measure', label: 'Mid bar: measures usage per version, platform and partner before choosing a date.' },
      { id: 'mid-prompt-then-block', label: 'Mid bar: uses a soft prompt first, then 426 with an upgrade path at enforcement.' },
      { id: 'mid-partners', label: 'Mid bar: treats partners separately, with direct communication and deprecation headers.' },
      { id: 'senior-decay-model', label: 'Senior bar: models the upgrade decay with numbers and ties the date to an agreed acceptable block rate.' },
      { id: 'senior-brownouts', label: 'Senior bar: uses brownouts or similar to flush out unknown callers before the hard cutoff.' },
      { id: 'senior-rollback', label: 'Senior bar: keeps rollback cheap (gateway rule) and deletes code only after the error rate settles.' },
    ],
    hints: ['Separate mobile users from partners: they need different mechanisms.', 'Put a number on the residual impact you accept.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior signals are the decay model tied to an explicit acceptable rate, brownouts to find hidden callers, and a cheap rollback until the code is deleted. Course 60 extends brownouts and long-tail handling to retiring whole systems.',
    skills: ['api-evolution', 'senior-signals'],
  }),
  fnEx({
    slug: 'sunset-impact',
    title: 'Challenge: when can you enforce the new minimum?',
    difficulty: 3,
    prompt:
      'Export `sunsetImpact(usage, plan)`. `usage` is `[{ version, users }]`; `plan` is `{ minVersion, weeklyUpgradeRate, weeksUntilEnforce, maxBlockedShare }`. Compare versions numerically.\n\n' +
      '1. `affectedAtStart`: users on versions strictly below `minVersion`.\n' +
      '2. `weekly`: an array of `weeksUntilEnforce + 1` counts starting with `affectedAtStart`; each next week is `Math.round(previous * (1 - weeklyUpgradeRate))` (a toy decay model).\n' +
      '3. `blockedAtEnforce`: the last count; `blockedShare`: it divided by **all** users, rounded to 4 decimals.\n' +
      '4. If `blockedShare <= maxBlockedShare`: `recommendation: \'enforce\'`, `extraWeeks: 0`. Otherwise `\'extend\'`, and `extraWeeks` is the smallest number of additional weeks (1 to 52, continuing the same decay from `blockedAtEnforce`) after which the rounded share is at most `maxBlockedShare`, or `null` if 52 weeks are not enough.\n\n' +
      'Return `{ affectedAtStart, weekly, blockedAtEnforce, blockedShare, recommendation, extraWeeks }`.',
    fn: 'sunsetImpact',
    cases: [
      [MOBILE_USAGE, { minVersion: '4.2.0', weeklyUpgradeRate: 0.3, weeksUntilEnforce: 4, maxBlockedShare: 0.02 }],
      [MOBILE_USAGE, { minVersion: '4.2.0', weeklyUpgradeRate: 0.3, weeksUntilEnforce: 8, maxBlockedShare: 0.02 }],
      [MOBILE_USAGE, { minVersion: '4.9.0', weeklyUpgradeRate: 0.2, weeksUntilEnforce: 3, maxBlockedShare: 0.01 }],
      [MOBILE_USAGE, { minVersion: '4.2.0', weeklyUpgradeRate: 0, weeksUntilEnforce: 2, maxBlockedShare: 0.05 }],
      [MOBILE_USAGE, { minVersion: '3.0.0', weeklyUpgradeRate: 0.5, weeksUntilEnforce: 1, maxBlockedShare: 0 }],
    ].map((args) => ({ args, expect: sunsetRef(...args) })),
    starter: S('sunsetImpact(usage, plan)'),
    solution: code`
      function compareVersions(a, b) {
        const x = a.split('.').map(Number);
        const y = b.split('.').map(Number);
        for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
        return 0;
      }

      export function sunsetImpact(usage, plan) {
        const total = usage.reduce((s, u) => s + u.users, 0);
        const start = usage.filter((u) => compareVersions(u.version, plan.minVersion) < 0).reduce((s, u) => s + u.users, 0);
        const weekly = [start];
        for (let w = 1; w <= plan.weeksUntilEnforce; w++) {
          weekly.push(Math.round(weekly[w - 1] * (1 - plan.weeklyUpgradeRate)));
        }
        const blocked = weekly[weekly.length - 1];
        const share = (n) => Math.round((n / total) * 10000) / 10000;
        const blockedShare = share(blocked);
        const base = { affectedAtStart: start, weekly, blockedAtEnforce: blocked, blockedShare };
        if (blockedShare <= plan.maxBlockedShare) return { ...base, recommendation: 'enforce', extraWeeks: 0 };
        let n = blocked;
        let extraWeeks = null;
        for (let e = 1; e <= 52; e++) {
          n = Math.round(n * (1 - plan.weeklyUpgradeRate));
          if (share(n) <= plan.maxBlockedShare) { extraWeeks = e; break; }
        }
        return { ...base, recommendation: 'extend', extraWeeks };
      }
    `,
    hints: ['Compute total users once; the share is always against everyone.', 'Round every week, exactly as stated, so your numbers match.', 'Cap the extension search at 52 weeks and return null if it never gets there.'],
    explanation: 'With a 4.2 minimum, 10,000 of 100,000 users start below it. After four weeks at 30% upgrades, 2,401 remain (2.4%), so the plan needs one more week to reach 2%; scheduling eight weeks lets you enforce on time. With no upgrades at all, waiting never helps, which the null makes explicit: you need a stronger prompt, not a later date. This is the arithmetic behind "when can we drop v1?"',
    skills: ['api-evolution', 'architecture-decisions'],
  }),
]);

export default module_(M, 'Edges: API Style, Rendering & Versioning', [apiStyle, rendering, gateway]);
