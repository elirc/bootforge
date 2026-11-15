import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, casesFrom } from './_ae.mjs';

const M = 'strangler';

// ---------- solutions (also the build-time references) ----------

const ROUTE_FOR = code`
  export function routeFor(req, table) {
    const covers = (prefix) => prefix === '/' || req.path === prefix || req.path.startsWith(prefix + '/');
    let best = null;
    for (const rule of table) {
      if (rule.method !== '*' && rule.method !== req.method) continue;
      if (!covers(rule.prefix)) continue;
      const longer = !best || rule.prefix.length > best.prefix.length;
      const sameButExact = best && rule.prefix.length === best.prefix.length && best.method === '*' && rule.method !== '*';
      if (longer || sameButExact) best = rule;
    }
    return best;
  }
`;

const SET_PCT = code`
  export function setRoutePct(table, method, prefix, pct) {
    const value = Math.min(100, Math.max(0, pct));
    const i = table.findIndex((r) => r.method === method && r.prefix === prefix);
    if (i === -1) return [...table, { method, prefix, pct: value }];
    return table.map((r, j) => (j === i ? { ...r, pct: value } : r));
  }
`;

const ACL = code`
  export function aclTranslate(legacyRecord, mapping) {
    const out = {};
    for (const [name, column] of Object.entries(mapping.fields)) {
      let value = legacyRecord[column];
      if (value === undefined) { out[name] = null; continue; }
      if (typeof value === 'string') value = value.trim();
      const table = mapping.enums?.[name];
      if (table) {
        if (!(value in table)) throw new Error('unknown ' + name + ': ' + value);
        value = table[value];
      }
      if (mapping.money?.includes(name)) value = Math.round(Number(value) * 100);
      out[name] = value;
    }
    return out;
  }
`;

const COVERAGE = ROUTE_FOR + '\n' + code`
  export function migrationCoverage(table, traffic) {
    let total = 0;
    let onNew = 0;
    const legacyBy = new Map();
    for (const row of traffic) {
      const rule = routeFor(row, table);
      const toNew = rule ? (row.count * rule.pct) / 100 : 0;
      const key = rule ? rule.method + ' ' + rule.prefix : 'unmatched';
      total += row.count;
      onNew += toNew;
      legacyBy.set(key, (legacyBy.get(key) ?? 0) + row.count - toNew);
    }
    const ranked = [...legacyBy].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    return {
      total,
      onNew: Math.round(onNew),
      percent: total ? Math.round((onNew / total) * 1000) / 10 : 0,
      nextTarget: ranked.length ? ranked[0][0] : null,
    };
  }
`;

const TABLE = [
  { method: '*', prefix: '/', pct: 0 },
  { method: 'GET', prefix: '/orders', pct: 100 },
  { method: '*', prefix: '/orders', pct: 25 },
  { method: 'GET', prefix: '/orders/export', pct: 0 },
  { method: '*', prefix: '/invoices', pct: 50 },
];

// ---------- Lesson 1: strangler-fig routing ----------

const stranglerRouting = lesson('strangler-routing', 'The strangler fig and the routing seam', `
## Replace it one route at a time

**What you already know.** Course 31 (Schema Evolution) used expand-contract, backfills and percentage rollouts with sticky user buckets for one table; course 45 used a stable hash for feature-flag buckets. Course 26 mentioned the anti-corruption layer in a quiz. The **strangler fig** applies the same incremental idea to a whole system: put a facade in front of the legacy app and move traffic to new code one slice at a time, until the old system has nothing left to serve.

> **How this comes up in the interview**
> - "We have a 10-year-old Rails monolith. How would you start replacing it?"
> - "Why not a rewrite?" (Answer: a rewrite delivers nothing until it delivers everything, and it chases a moving target.)
> - "How do users avoid bouncing between old and new pages?"

The pieces:

1. **The facade (routing seam).** A proxy or gateway in front of legacy. Every request hits it; a routing table decides old or new. Match by **method plus longest path prefix**, so \`GET /orders\` can move before \`POST /orders\`, and a more specific rule (\`/orders/export\`) overrides a general one.
2. **Percentage ramps with sticky buckets.** Each rule has a percentage on the new side. A stable hash of the user id gives a bucket 0-99, so a user stays on one side as the percentage grows (the hashing is the course 45 technique, given here).
3. **The anti-corruption layer (ACL).** New code never reads legacy shapes directly. A translator maps legacy column names, space-padded CHAR values, single-letter status codes and dollar strings into the new model, and fails loudly on values it does not understand.
4. **Shared sessions and auth.** The facade validates the session once and forwards a verified identity to both sides, so a user is not logged out when a route moves.
5. **Write ownership.** Moving reads is low risk. Moving writes means deciding which side is the source of truth for that data (the next lesson).

In the drills, the facade, the legacy app and the new service are simulated as routing tables and plain async functions that return \`{ status, body }\`; there is no network, and the bucket hash is given rather than implemented.

### Worked example: longest-prefix routing

\`\`\`js
const covers = (prefix) => prefix === '/' || req.path === prefix || req.path.startsWith(prefix + '/');
for (const rule of table) {
  if (rule.method !== '*' && rule.method !== req.method) continue;
  if (!covers(rule.prefix)) continue;
  const longer = !best || rule.prefix.length > best.prefix.length;
  const sameButExact = best && rule.prefix.length === best.prefix.length && best.method === '*' && rule.method !== '*';
  if (longer || sameButExact) best = rule;
}
\`\`\`

Line by line: a prefix covers a path when it is the root, equals the path, or matches up to a \`/\` boundary, so \`/order\` does not capture \`/orders\`. Rules for another method are skipped; \`*\` matches any method. A longer prefix wins; for the same prefix, an exact method beats \`*\`. For \`GET /orders/42\` with the sample table, the winner is \`GET /orders\` (100% new), while \`POST /orders\` falls to \`* /orders\` (25%).

### Common mistakes

- Matching with a bare \`startsWith(prefix)\`, which lets \`/order\` swallow \`/orders-export\`.
- Choosing old or new randomly per request: a user sees two UIs and two sets of data in one session.
- Letting legacy field names and codes leak into the new service "just for now".
- Moving writes before deciding where the source of truth lives.
`, [
  quiz({
    slug: 'quiz-sticky-routing',
    prompt: 'During a strangler migration, why should the facade put each user in a stable bucket instead of choosing old or new at random per request?',
    options: [
      'So one user consistently sees one implementation as the percentage ramps up',
      'Because random numbers are too slow to generate per request',
      'So the legacy system receives exactly half of all traffic until the cutover is complete',
      'Because load balancers cannot route by percentage',
    ],
    answer: 0,
    hints: ['Think about one user clicking around for ten minutes.'],
    explanation: 'Per-request randomness bounces a user between two UIs and possibly two data views. A stable hash of the user id keeps them on one side, and raising the percentage only ever moves users from old to new.',
    skills: ['legacy-migration'],
  }),
  flashcard({
    slug: 'card-acl',
    front: 'What does an anti-corruption layer do at the strangler seam?',
    back: 'It translates legacy data and calls into the new model (field names, padded strings, status codes, money units) so new code never depends on legacy shapes, and it rejects values it cannot translate instead of guessing.',
    explanation: 'Without it, the legacy model leaks into the new service and you end up migrating twice.',
  }),
  stepsEx({
    slug: 'worked-strangle-orders',
    title: 'Strangling the orders area of a monolith',
    prompt: 'Interviewer: "We have a 10-year-old Rails monolith. How would you start replacing the orders area?" Work through the answer.',
    steps: [
      { text: 'First, put a facade (a gateway or reverse proxy) in front of the monolith with a routing table where everything goes to legacy. Ship it with no behavior change.',
        question: 'Why ship a facade that changes nothing?', options: ['It proves the seam is safe before any traffic moves', 'It makes the monolith faster', 'It replaces the load balancer permanently, with simpler routing'], answer: 0 },
      { text: 'A no-op facade de-risks the seam itself: latency, headers, sessions and error pages all pass through unchanged. Next, pick the first slice.',
        question: 'Which slice should move first?', options: ['GET /orders/:id, a read with clear data and high traffic', 'POST /checkout, the most critical write, to prove the hardest case', 'Everything under /admin at once'], answer: 0 },
      { text: 'Start with a **read** that has clear data: the order detail page. Build it in the new service, reading through an anti-corruption layer from the legacy database at first. Route GET /orders to new at 1%, with sticky buckets.',
        question: 'What should happen if the new read returns a 5xx?', options: ['Fall back to legacy for that GET and record it', 'Return the error to the user', 'Retry the new service until it answers, however long'], answer: 0 },
      { text: 'For safe methods, the facade falls back to legacy on a new-side 5xx and records the fallback, so the ramp is invisible to users while you fix bugs. Writes do not fall back: replaying a POST on legacy could apply it twice.',
        question: 'When do you move the order writes?', options: ['After deciding which side owns the orders data and setting up sync for the other side', 'At the same time as the reads', 'Never: writes stay in legacy forever'], answer: 0 },
      { text: 'Writes move only once the data ownership and sync direction are decided (next lesson). Summary to say out loud: "Facade first, reads before writes, sticky ramp with fallback, an ACL so legacy shapes never leak, and each step delivers value on its own instead of a big-bang rewrite."' },
    ],
    hints: ['Seam, first slice, safety net, then writes.'],
    explanation: 'Each step is independently shippable and reversible: a no-op facade, one read route at 1%, fallback on failure. That is the core argument against a rewrite, and saying it in this order shows you have done it rather than read about it.',
    skills: ['legacy-migration'],
  }),
  fnEx({
    slug: 'route-for',
    title: 'Longest-prefix routing',
    prompt:
      'Export `routeFor(req, table)`. `req` is `{ method, path }`. Each rule is `{ method, prefix, pct }` where method may be `\'*\'` (any method). A rule\'s prefix **covers** a path when the prefix is `\'/\'`, equals the path, or the path starts with `prefix + \'/\'`.\n\n' +
      'Among rules whose method matches and whose prefix covers the path, return the one with the **longest** prefix; for equal prefixes an exact method beats `\'*\'`; otherwise the earlier rule wins. Return the matching rule object, or `null` when nothing matches.',
    fn: 'routeFor',
    cases: casesFrom(ROUTE_FOR, 'routeFor', [
      [{ method: 'GET', path: '/orders/42' }, TABLE],
      [{ method: 'POST', path: '/orders' }, TABLE],
      [{ method: 'GET', path: '/orders/export' }, TABLE],
      [{ method: 'GET', path: '/orders-archive' }, TABLE],
      [{ method: 'DELETE', path: '/invoices/7/lines/2' }, TABLE],
      [{ method: 'GET', path: '/orders' }, TABLE.slice(1)],
      [{ method: 'GET', path: '/order' }, TABLE.slice(1)],
    ]),
    starter: S('routeFor(req, table)'),
    solution: ROUTE_FOR,
    hints: ['Write the `covers(prefix)` check first, with the `/` boundary.', 'Keep the best rule so far and replace it only when the new one is longer, or the same length with an exact method.'],
    explanation: '`GET /orders/42` picks the GET rule over the `*` rule for the same prefix, `POST /orders` falls to `* /orders`, the export route is held back by its more specific rule, and `/orders-archive` is not under `/orders` because the boundary must be a slash. Without the catch-all `/` rule, unmatched paths return `null`, which the facade treats as legacy.',
    skills: ['legacy-migration', 'http-semantics'],
    reviewOf: ref(M, 'strangler-routing', 'strangler-router'),
  }),
  codeEx({
    slug: 'set-route-pct',
    title: 'Ramp a route without mutating the table',
    prompt:
      'Export `setRoutePct(table, method, prefix, pct)`. Clamp `pct` to 0..100. If a rule with that exact `method` and `prefix` exists, return a new table where only that rule is replaced by a copy with the new `pct`; otherwise return a new table with `{ method, prefix, pct }` appended. Never mutate `table` or its rules.',
    starter: S('setRoutePct(table, method, prefix, pct)'),
    solution: SET_PCT,
    tests: [
      t('updates one rule immutably', `${has('setRoutePct')}
        const table = [{ method: 'GET', prefix: '/orders', pct: 10 }, { method: '*', prefix: '/orders', pct: 0 }];
        const copy = JSON.parse(JSON.stringify(table));
        const next = mod.setRoutePct(table, 'GET', '/orders', 50);
        assert.deepStrictEqual(next, [{ method: 'GET', prefix: '/orders', pct: 50 }, { method: '*', prefix: '/orders', pct: 0 }]);
        assert.deepStrictEqual(table, copy);
        assert.notStrictEqual(next, table);
        assert.strictEqual(next[1], table[1]);`),
      t('appends a missing rule and clamps', `${has('setRoutePct')}
        const table = [{ method: 'GET', prefix: '/orders', pct: 10 }];
        assert.deepStrictEqual(mod.setRoutePct(table, 'POST', '/orders', 140), [{ method: 'GET', prefix: '/orders', pct: 10 }, { method: 'POST', prefix: '/orders', pct: 100 }]);
        assert.deepStrictEqual(mod.setRoutePct(table, 'GET', '/orders', -5), [{ method: 'GET', prefix: '/orders', pct: 0 }]);
        assert.equal(table.length, 1);`),
      t("clamps both ways and appends a new rule", "const table = [{ method: 'GET', prefix: '/a', pct: 5 }]; assert.deepStrictEqual(mod.setRoutePct(table, 'POST', '/a', 150), [{ method: 'GET', prefix: '/a', pct: 5 }, { method: 'POST', prefix: '/a', pct: 100 }]); assert.deepStrictEqual(mod.setRoutePct(table, 'GET', '/a', -20), [{ method: 'GET', prefix: '/a', pct: 0 }]); assert.deepStrictEqual(table, [{ method: 'GET', prefix: '/a', pct: 5 }], 'never mutate the table or its rules');"),
    ],
    hints: ['`findIndex` finds the rule; `map` with a spread copy replaces it.', 'Unchanged rules can be reused as-is; only the changed one needs a copy.'],
    explanation: 'An immutable update means the old table is still a valid snapshot: you can diff it, log it, and roll back to it instantly. Ramps in a strangler migration are changed often and must be reversible, so the routing table is treated like configuration with history, not a mutable global.',
    skills: ['legacy-migration', 'immutability'],
  }),
  fnEx({
    slug: 'acl-translate',
    title: 'An anti-corruption translator',
    prompt:
      'Export `aclTranslate(legacyRecord, mapping)`. `mapping` is `{ fields, enums?, money? }`: `fields` maps each new field name to a legacy column; `enums` maps a new field name to a table of legacy codes to new values; `money` lists new field names stored in legacy as dollar strings.\n\n' +
      'For each entry of `fields` in order: a missing legacy column gives `null`; strings are trimmed (legacy CHAR columns are space-padded); an enum field maps through its table, throwing `Error(\'unknown \' + name + \': \' + value)` for a code not in the table; a money field becomes integer cents (`Math.round(Number(value) * 100)`). Return an object with only the mapped fields.',
    fn: 'aclTranslate',
    cases: casesFrom(ACL, 'aclTranslate', [
      [
        { ORD_NO: 'A-1001  ', CUST_ID: 77, STAT_CD: 'S ', AMT_DLR: '129.95', LEGACY_FLAG: 'Y' },
        { fields: { orderNumber: 'ORD_NO', customerId: 'CUST_ID', status: 'STAT_CD', totalCents: 'AMT_DLR' }, enums: { status: { O: 'open', S: 'shipped', X: 'cancelled' } }, money: ['totalCents'] },
      ],
      [
        { NAME: '  Ada  ', TIER: 'G' },
        { fields: { name: 'NAME', tier: 'TIER', email: 'EMAIL' }, enums: { tier: { G: 'gold', S: 'silver' } } },
      ],
      [{ PRICE: '0.1' }, { fields: { priceCents: 'PRICE' }, money: ['priceCents'] }],
    ]),
    starter: S('aclTranslate(legacyRecord, mapping)'),
    solution: ACL,
    hints: ['Apply the steps in order: missing, trim, enum, money.', 'Use `value in table` to detect unknown codes before translating.'],
    explanation: 'The legacy record arrives with padded strings, a one-letter status and a dollar string; the new model sees `shipped` and `12995` cents, and never sees `LEGACY_FLAG` at all. Throwing on an unknown status code is deliberate: silently mapping it to something plausible is how data corruption crosses the seam.',
    skills: ['legacy-migration', 'data-transformation'],
  }),
  fnEx({
    slug: 'migration-coverage',
    title: 'How much traffic is on the new system?',
    prompt:
      'Export `migrationCoverage(table, traffic)`. `traffic` is `[{ method, path, count }]`. Route each row with `routeFor` (copy it into this module). A matched rule sends `count * pct / 100` requests to new; an unmatched row stays on legacy.\n\n' +
      'Return `{ total, onNew, percent, nextTarget }`: total requests, requests on new rounded to an integer, the share on new as a percent rounded to 1 decimal (0 when total is 0), and `nextTarget`, the rule key `method + \' \' + prefix` (or `\'unmatched\'`) with the most **legacy** traffic (ties by key), or `null` if nothing is left on legacy.',
    fn: 'migrationCoverage',
    cases: casesFrom(COVERAGE, 'migrationCoverage', [
      [TABLE, [
        { method: 'GET', path: '/orders/1', count: 5000 },
        { method: 'POST', path: '/orders', count: 800 },
        { method: 'GET', path: '/orders/export', count: 200 },
        { method: 'GET', path: '/invoices/9', count: 1200 },
        { method: 'GET', path: '/account', count: 2800 },
      ]],
      [TABLE.slice(1), [{ method: 'GET', path: '/orders/1', count: 10 }, { method: 'GET', path: '/health', count: 30 }]],
      [[{ method: '*', prefix: '/', pct: 100 }], [{ method: 'GET', path: '/x', count: 3 }]],
    ]),
    starter: S('migrationCoverage(table, traffic)'),
    solution: COVERAGE,
    hints: ['Accumulate legacy traffic per rule key in a Map while you sum.', 'Compute the percent from the unrounded new count.'],
    explanation: '58% of requests are already on new, but the catch-all still serves 2,800 legacy requests, so it is the next target, ahead of order writes. Traffic-weighted coverage is the honest progress metric for a strangler migration; "we migrated 30 of 40 endpoints" says nothing if the remaining 10 carry most of the traffic.',
    skills: ['legacy-migration'],
  }),
  codeEx({
    slug: 'strangler-router',
    title: 'Challenge: a strangler router with safe fallback',
    difficulty: 3,
    prompt:
      'Export `createStranglerRouter(table, { bucket, callLegacy, callNew })`. `bucket(userId)` is a given stable hash returning 0-99 (the course 45 technique). `callLegacy(req)` and `callNew(req)` are async and resolve to `{ status, body }`. Return `{ handle, fallbacks }`:\n\n' +
      '1. `handle(req)` (async; `req` is `{ method, path, userId }`) finds the rule with `routeFor` (copy it in). It uses new when there is a rule and `bucket(req.userId) < rule.pct`; otherwise it returns the legacy response plus `servedBy: \'legacy\'`.\n' +
      '2. On the new side, a rejected `callNew` counts as `{ status: 502 }`. A response with status 500 or more for a `GET` request is recorded as a fallback `{ path, status }` and answered by legacy with `servedBy: \'legacy-fallback\'`.\n' +
      '3. Any other new-side response (including a 5xx for a non-GET, which must not be replayed on legacy) is returned with `servedBy: \'new\'`.\n' +
      '4. `fallbacks()` returns a copy of the recorded fallbacks in order.\n\n' +
      'Return the response object spread with `servedBy` (for example `{ status: 200, body: \'v2\', servedBy: \'new\' }`).',
    starter: S('createStranglerRouter(table, { bucket, callLegacy, callNew })'),
    solution: ROUTE_FOR + '\n' + code`
      export function createStranglerRouter(table, { bucket, callLegacy, callNew }) {
        const recorded = [];
        async function handle(req) {
          const rule = routeFor(req, table);
          if (!rule || bucket(req.userId) >= rule.pct) {
            return { ...(await callLegacy(req)), servedBy: 'legacy' };
          }
          let res;
          try {
            res = await callNew(req);
          } catch {
            res = { status: 502 };
          }
          if (res.status >= 500 && req.method === 'GET') {
            recorded.push({ path: req.path, status: res.status });
            return { ...(await callLegacy(req)), servedBy: 'legacy-fallback' };
          }
          return { ...res, servedBy: 'new' };
        }
        return { handle, fallbacks: () => recorded.map((f) => ({ ...f })) };
      }
    `,
    tests: [
      t('sticky ramp by bucket', `${has('createStranglerRouter')}
        const table = [{ method: 'GET', prefix: '/orders', pct: 30 }];
        const bucket = (id) => Number(id.slice(1)) % 100;
        const calls = [];
        const r = mod.createStranglerRouter(table, {
          bucket,
          callLegacy: async (req) => { calls.push('legacy ' + req.userId); return { status: 200, body: 'v1' }; },
          callNew: async (req) => { calls.push('new ' + req.userId); return { status: 200, body: 'v2' }; },
        });
        assert.deepStrictEqual(await r.handle({ method: 'GET', path: '/orders/1', userId: 'u7' }), { status: 200, body: 'v2', servedBy: 'new' });
        assert.deepStrictEqual(await r.handle({ method: 'GET', path: '/orders/1', userId: 'u42' }), { status: 200, body: 'v1', servedBy: 'legacy' });
        assert.deepStrictEqual(await r.handle({ method: 'GET', path: '/orders/2', userId: 'u7' }), { status: 200, body: 'v2', servedBy: 'new' });
        assert.deepStrictEqual(await r.handle({ method: 'GET', path: '/account', userId: 'u7' }), { status: 200, body: 'v1', servedBy: 'legacy' });
        assert.deepStrictEqual(calls, ['new u7', 'legacy u42', 'new u7', 'legacy u7']);
        assert.deepStrictEqual(r.fallbacks(), []);`),
      t('GET falls back on 5xx and on a rejected call; writes do not', `${has('createStranglerRouter')}
        const table = [{ method: '*', prefix: '/orders', pct: 100 }];
        const legacyCalls = [];
        const r = mod.createStranglerRouter(table, {
          bucket: () => 0,
          callLegacy: async (req) => { legacyCalls.push(req.method + ' ' + req.path); return { status: 200, body: 'legacy' }; },
          callNew: async (req) => {
            if (req.path === '/orders/boom') throw new Error('connection reset');
            return { status: 503, body: 'unavailable' };
          },
        });
        assert.deepStrictEqual(await r.handle({ method: 'GET', path: '/orders/1', userId: 'a' }), { status: 200, body: 'legacy', servedBy: 'legacy-fallback' });
        assert.deepStrictEqual(await r.handle({ method: 'GET', path: '/orders/boom', userId: 'a' }), { status: 200, body: 'legacy', servedBy: 'legacy-fallback' });
        assert.deepStrictEqual(await r.handle({ method: 'POST', path: '/orders', userId: 'a' }), { status: 503, body: 'unavailable', servedBy: 'new' });
        assert.deepStrictEqual(legacyCalls, ['GET /orders/1', 'GET /orders/boom']);
        const f = r.fallbacks();
        assert.deepStrictEqual(f, [{ path: '/orders/1', status: 503 }, { path: '/orders/boom', status: 502 }]);
        f.push({ path: 'x', status: 1 });
        assert.equal(r.fallbacks().length, 2);`),
      t('4xx from new is an answer, not a failure', `${has('createStranglerRouter')}
        const r = mod.createStranglerRouter([{ method: 'GET', prefix: '/orders', pct: 100 }], {
          bucket: () => 50,
          callLegacy: async () => ({ status: 200, body: 'legacy' }),
          callNew: async () => ({ status: 404, body: 'no such order' }),
        });
        assert.deepStrictEqual(await r.handle({ method: 'GET', path: '/orders/9', userId: 'z' }), { status: 404, body: 'no such order', servedBy: 'new' });
        assert.deepStrictEqual(r.fallbacks(), []);`),
    ],
    hints: [
      'Decide the side first: no rule, or a bucket at or above the percentage, means legacy.',
      'Wrap `await callNew(req)` in try/catch and turn a rejection into `{ status: 502 }`.',
      'Only a GET with status 500 or more falls back; return a copy from `fallbacks()`.',
    ],
    explanation: 'The router is the safety net that makes a ramp boring: buckets keep each user on one side, read failures on the new side are absorbed by legacy and counted, and writes are never replayed because a POST that half-succeeded on new could be applied twice on legacy. The fallback count is also your bug signal: a rising number means stop the ramp.',
    skills: ['legacy-migration', 'async-control-flow'],
  }),
  outputEx({
    slug: 'output-routing',
    title: 'Which rule wins?',
    code: code`
      const table = [
        { method: '*', prefix: '/', pct: 0 },
        { method: '*', prefix: '/orders', pct: 25 },
        { method: 'GET', prefix: '/orders', pct: 100 },
        { method: 'GET', prefix: '/orders/export', pct: 0 },
      ];
      const covers = (prefix, path) => prefix === '/' || path === prefix || path.startsWith(prefix + '/');
      function pick(method, path) {
        let best = null;
        for (const r of table) {
          if (r.method !== '*' && r.method !== method) continue;
          if (!covers(r.prefix, path)) continue;
          if (!best || r.prefix.length > best.prefix.length || (r.prefix.length === best.prefix.length && best.method === '*')) best = r;
        }
        return best.method + ' ' + best.prefix + ' ' + best.pct + '%';
      }
      console.log(pick('GET', '/orders/7'));
      console.log(pick('PUT', '/orders/7'));
      console.log(pick('GET', '/orders/export'));
      console.log(pick('GET', '/ordersx'));`,
    hints: ['Longest prefix first, then exact method; a prefix ends at a slash.'],
    explanation: 'GET /orders/7 picks the GET rule at 100%. PUT falls to the `*` rule at 25%. The export path has its own longer rule held at 0%. `/ordersx` is not under `/orders` (no slash boundary), so only the root rule covers it.',
  }),
  parsonsEx({
    slug: 'parsons-route-side',
    title: 'Pick the side for a request',
    prompt: 'Arrange the lines into `sideFor(req, table, bucket)`, which returns `\'new\'` or `\'legacy\'` using `routeFor` and the user\'s bucket.',
    lines: [
      'function sideFor(req, table, bucket) {',
      '  const rule = routeFor(req, table);',
      "  if (!rule) return 'legacy';",
      '  const b = bucket(req.userId);',
      "  return b < rule.pct ? 'new' : 'legacy';",
      '}',
    ],
    distractors: ["  return Math.random() * 100 < rule.pct ? 'new' : 'legacy';"],
    hints: ['Handle the unmatched case before reading `rule.pct`.'],
    explanation: 'Find the rule, default to legacy when nothing matches, then compare the user\'s stable bucket with the rule\'s percentage. The distractor rolls a random number per request, which bounces users between old and new.',
    skills: ['legacy-migration'],
  }),
  spotEx({
    slug: 'spot-prefix-boundary',
    title: 'The old order page swallows exports',
    prompt: 'A rule for `/order` (the old single-order page, 0% new) also captures `GET /orders-export`, which should fall through to the catch-all rule. Click the buggy line.',
    code: code`
      function covers(prefix, path) {
        if (prefix === '/') return true;
        if (path === prefix) return true;
        return path.startsWith(prefix);
      }`,
    bugLines: [4],
    hints: ['Where must a prefix match end?'],
    explanation: 'Line 4 matches any path that begins with the same characters, so `/order` covers `/orders-export`. A path prefix must end at a segment boundary: `path.startsWith(prefix + \'/\')`.',
    skills: ['debugging', 'legacy-migration'],
  }),
  matchEx({
    slug: 'match-strangler-parts',
    title: 'Strangler parts',
    prompt: 'Match each part of a strangler migration with its job.',
    pairs: [
      ['Facade', 'Single entry point that decides old or new'],
      ['Longest-prefix rule', 'Lets a specific route override a general one'],
      ['Sticky bucket', 'Keeps each user on one side during a ramp'],
      ['Anti-corruption layer', 'Keeps legacy shapes out of the new model'],
      ['GET fallback', 'Hides new-side read failures behind legacy'],
      ['Traffic-weighted coverage', 'Honest progress metric for the migration'],
    ],
    hints: ['Routing, stickiness, translation, safety, measurement.'],
    explanation: 'Each part removes one risk of incremental replacement. Naming them in an interview, in order, is a compact way to show you know how a strangler migration is actually run.',
  }),
  fillEx({
    slug: 'fill-clamp-pct',
    title: 'Clamp a ramp percentage',
    prompt: 'Complete the line in `setRoutePct` that keeps the percentage between 0 and 100.',
    template: 'const value = Math.___(100, Math.___(0, pct));',
    blanks: [['min'], ['max']],
    hints: ['The inner call raises negatives to 0; the outer call caps at 100.'],
    explanation: 'Math.max(0, pct) lifts a negative percentage to 0, and Math.min(100, ...) caps anything above 100. Clamping config values at the point of change keeps a typo from sending 140% (or -5%) of traffic anywhere.',
  }),
  writtenEx({
    slug: 'written-strangle-plan',
    title: 'Mock answer: a year with the monolith',
    difficulty: 2,
    prompt:
      'Interviewer: **"We have a 10-year-old Rails monolith on one Postgres at 80% CPU. The business wants faster feature delivery. What do you do over the next year?"**\n\n' +
      'Give your spoken answer (8 to 12 sentences). Say what you do first (including whether you would rewrite), how traffic moves, what you measure, and what you would not do.',
    starter: 'First month:\n\nHow traffic moves:\n\nWhat I measure:\n\nWhat I would not do:\n',
    solution:
      'I would not start with a rewrite: it delivers nothing until it delivers everything, and the old system keeps changing underneath it. The 80% CPU is the urgent part, so the first month is about headroom: find the top queries by total time, add the missing indexes, move reporting reads to a replica and add caching for hot reads, which usually buys a lot of capacity cheaply. In parallel I would put a facade in front of the monolith with a routing table that sends everything to legacy, and ship it with no behavior change. Then I would choose the first slice by asking where feature delivery hurts most and where the data is clear, for example order history reads. That slice is built in a new service that reads through an anti-corruption layer, and ramped with sticky user buckets from 1% upwards, with GET requests falling back to legacy on errors. Writes move only after we decide the source of truth for that data and set up sync back to legacy for the transition. I would measure traffic-weighted coverage on new, fallback rate, p99 latency on both sides, database CPU, and the lead time for changes in the migrated area, which is the business goal. I would also not split the database before the code boundaries are clear, and I would not extract many services at once; one slice end to end first, then repeat with what we learned.',
    rubric: [
      { id: 'mid-no-rewrite', label: 'Mid bar: rejects a big-bang rewrite with a reason (no value until done, moving target).' },
      { id: 'mid-headroom', label: 'Mid bar: addresses the 80% CPU first with cheap levers (indexes, replica, cache).' },
      { id: 'mid-facade', label: 'Mid bar: introduces a facade and moves one slice at a time, reads before writes.' },
      { id: 'mid-safety', label: 'Mid bar: ramps with sticky buckets and a fallback for reads.' },
      { id: 'senior-business-metric', label: 'Senior bar: measures the business goal (lead time) as well as coverage and errors.' },
      { id: 'senior-slice-choice', label: 'Senior bar: chooses the first slice by pain and data clarity, and defers the database split until boundaries are proven.' },
    ],
    hints: ['Headroom, seam, first slice, measurement, and what you refuse to do.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior signal is tying the migration to the stated business goal and sequencing it so each step pays for itself, rather than presenting a target architecture diagram.',
    skills: ['legacy-migration', 'architecture-decisions'],
  }),
]);

// ---------- Lesson 2: extraction, parallel runs and cutover ----------

const SYNC_BACK = code`
  export function syncBack(changes, direction) {
    const source = direction.split('->')[0];
    const conflicts = [];
    const lastIndex = new Map();
    changes.forEach((c, i) => {
      if (c.side === source) lastIndex.set(c.table + ':' + c.row.id, i);
      else conflicts.push(c.id);
    });
    const apply = changes
      .filter((c, i) => c.side === source && lastIndex.get(c.table + ':' + c.row.id) === i)
      .map((c) => ({ id: c.id, table: c.table, row: c.row }));
    return { apply, conflicts };
  }
`;

const EXTRACTION_PLAN = code`
  export function extractionPlan(module, deps) {
    const steps = ['abstract ' + module.name];
    for (const c of [...module.callers].sort()) steps.push('redirect ' + c);
    for (const d of [...deps.calls].sort()) steps.push('stub-api ' + d);
    const shared = new Set(deps.sharedTables);
    for (const tb of [...module.tables].sort()) if (shared.has(tb)) steps.push('split ' + tb);
    for (const tb of [...module.tables].sort()) steps.push('sync ' + tb);
    steps.push('parallel-run ' + module.name, 'flip ' + module.name, 'remove-legacy ' + module.name);
    return steps;
  }
`;

const DIFF = code`
  export function diffResults(a, b, rules = {}) {
    const ignore = rules.ignore ?? [];
    const tolerance = rules.tolerance ?? 0;
    const out = [];
    const ignored = (p) => ignore.some((i) => p === i || p.startsWith(i + '.'));
    const isObj = (v) => v !== null && typeof v === 'object';
    const walk = (x, y, path) => {
      if (path && ignored(path)) return;
      if (typeof x === 'number' && typeof y === 'number') {
        if (Math.abs(x - y) > tolerance) out.push(path || '(root)');
        return;
      }
      if (isObj(x) && isObj(y) && Array.isArray(x) === Array.isArray(y)) {
        for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[k], y[k], path ? path + '.' + k : k);
        return;
      }
      if (x !== y) out.push(path || '(root)');
    };
    walk(a, b, '');
    return out.sort();
  }
`;

const CUTOVER = code`
  export function cutoverReady(daily, gates) {
    const ok = (d) => d.requests >= gates.minRequests && d.mismatches / d.requests <= gates.maxMismatchRate;
    let streak = 0;
    let blockingDay = null;
    for (let i = daily.length - 1; i >= 0; i--) {
      if (!ok(daily[i])) { blockingDay = daily[i].day; break; }
      streak++;
    }
    return { ready: streak >= gates.days, streak, blockingDay };
  }
`;

const DAILY = [
  { day: 1, requests: 9000, mismatches: 40 },
  { day: 2, requests: 9500, mismatches: 3 },
  { day: 3, requests: 400, mismatches: 0 },
  { day: 4, requests: 9800, mismatches: 2 },
  { day: 5, requests: 10100, mismatches: 1 },
  { day: 6, requests: 9900, mismatches: 4 },
];

const parallelRun = lesson('parallel-run', 'Extraction, parallel runs and cutover', `
## Prove it before you switch

**What you already know.** Course 31 compared one read from an old and a new table (\`shadow-compare\`). Course 56 ranked which module is safe to extract first (\`extractionCandidates\`); this lesson takes that choice as given and runs the extraction end to end: introduce an abstraction, keep data in sync, run both implementations side by side, and cut over on evidence.

> **How this comes up in the interview**
> - "How do you know the new billing service computes the same totals as the old one?"
> - "When exactly do you switch, and how do you switch back?"
> - "Which side is the source of truth during the migration?"

**Branch by abstraction.** Inside the monolith, put an interface in front of the module, move every caller onto it, then build the new implementation behind the same interface. The switch becomes a configuration change rather than a code change.

**Sync direction.** Before the flip, legacy is the source of truth: changes flow legacy to new, and a write that shows up on the new side is a bug (a conflict). After the flip the direction reverses. Coalesce repeated updates to the same row so the follower applies only the latest version.

**Parallel run.** Serve the legacy result, run the candidate on the same input, and diff. Ignore fields that legitimately differ (generated ids, timestamps) and allow a numeric tolerance for rounding. The candidate's errors and timeouts must never reach the user. In production the candidate call runs in the background; in the drills here \`run\` waits for both sides so results are deterministic, and an injected \`timeout\` bounds the wait (no real timers).

**Cutover gates.** Switch only after **N consecutive days** with a mismatch rate under the threshold **and** enough volume to mean something. One quiet Sunday with 400 requests proves nothing.

### Worked example: the gate

\`\`\`js
const ok = (d) => d.requests >= gates.minRequests && d.mismatches / d.requests <= gates.maxMismatchRate;
for (let i = daily.length - 1; i >= 0; i--) {
  if (!ok(daily[i])) { blockingDay = daily[i].day; break; }
  streak++;
}
\`\`\`

Line by line: a day qualifies only with enough requests **and** a low enough mismatch rate. Walk backwards from today, counting qualifying days until the first bad one, which is the day blocking cutover. With gates of 3 days, 1,000 requests and 0.05%, the sample data gives a streak of 3 (days 4-6) and a blocking day of 3: day 3 had no mismatches but only 400 requests. Ready.

### Common mistakes

- Comparing whole responses byte for byte, so timestamps and ids make everything "mismatch".
- Letting the candidate's exception or slowness surface to the user.
- Cutting over on a percentage averaged over a month, which hides a bad last week.
- Forgetting to reverse the sync direction at the flip, so rollback finds a stale legacy copy.
`, [
  quiz({
    slug: 'quiz-parallel-run',
    prompt: 'In a parallel run of a rewritten billing service, which response does the user receive?',
    options: [
      'The legacy result, while the new result is only compared and recorded',
      'The new result, with legacy as a backup',
      'Whichever result arrives first',
      'An average of the two results',
    ],
    answer: 0,
    hints: ['Which side has been proven correct?'],
    explanation: 'Until the cutover gates pass, legacy is the trusted answer. The candidate runs on the same input purely to produce evidence: matches, mismatches and errors. If the candidate fails, the user never notices.',
    skills: ['legacy-migration'],
  }),
  flashcard({
    slug: 'card-branch-by-abstraction',
    front: 'What are the steps of branch by abstraction?',
    back: 'Introduce an interface in front of the old code, move every caller onto it, build the new implementation behind the same interface, switch implementations by configuration (with a parallel run first), then delete the old implementation.',
    explanation: 'The switch becomes a reversible configuration change instead of a long-lived branch.',
  }),
  stepsEx({
    slug: 'worked-billing-cutover',
    title: 'From parallel run to cutover',
    prompt: 'A new invoicing service runs in parallel with legacy for two weeks. Walk through deciding when to switch.',
    steps: [
      { text: 'The first diff report shows 30% mismatches. Almost all are on `invoiceId` and `generatedAt`.',
        question: 'What do you do about those fields?', options: ['Add them to the ignore list: they legitimately differ', 'Declare the rewrite broken', 'Copy legacy ids into the new service so they always match'], answer: 0 },
      { text: 'With ids and timestamps ignored, mismatches drop to 0.4%, mostly totals differing by a cent.',
        question: 'Is a tolerance of one cent acceptable on totals?', options: ['Only if the business agrees; it may hide a real rounding rule difference', 'Always: a cent is nothing', 'Never: totals must match exactly'], answer: 0 },
      { text: 'Finance confirms legacy rounds per line and the new code rounds the invoice total. You fix the new code to round per line (the legacy behavior is the contract) rather than adding a tolerance. Mismatches fall to 0.02%.',
        question: 'Gates: 7 days under 0.05% with at least 5,000 invoices a day. Days 1-6 pass, day 7 is a holiday with 900 invoices and no mismatches. Ready?', options: ['No: day 7 fails the volume gate, so the streak restarts', 'Yes: zero mismatches is perfect', 'Yes: six good days in a row are close enough to the gate'], answer: 0 },
      { text: 'Day 7 fails the volume gate, so you keep running. After 7 qualifying days, flip: new serves, legacy keeps receiving synced data (direction reversed) for a rollback window, and the parallel run continues in reverse for a few days. Then retire legacy.' },
    ],
    hints: ['Ignore what legitimately differs, fix what does not, and respect the volume gate.'],
    explanation: 'The diff report is a conversation with the business: some differences are noise, some are the new code being wrong, and a tolerance is a product decision, not an engineering shortcut. Gates with a volume floor keep a quiet day from being mistaken for proof.',
    skills: ['legacy-migration'],
  }),
  fnEx({
    slug: 'sync-back',
    title: 'Sync in the right direction',
    prompt:
      'Export `syncBack(changes, direction)`. Each change is `{ id, side, table, row }` with `side` `\'legacy\'` or `\'new\'` and `row.id` the row key. `direction` is `\'legacy->new\'` (before the flip) or `\'new->legacy\'` (after); its first side is the **source of truth**.\n\n' +
      'Return `{ apply, conflicts }`. `apply` lists `{ id, table, row }` for source-side changes, coalesced so each row (`table + \':\' + row.id`) appears once, as its **last** source-side change, kept in that change\'s position. `conflicts` lists the ids of changes made on the other side, in input order.',
    fn: 'syncBack',
    cases: casesFrom(SYNC_BACK, 'syncBack', [
      [[
        { id: 'c1', side: 'legacy', table: 'invoices', row: { id: 1, total: 100 } },
        { id: 'c2', side: 'legacy', table: 'invoices', row: { id: 2, total: 50 } },
        { id: 'c3', side: 'new', table: 'invoices', row: { id: 3, total: 9 } },
        { id: 'c4', side: 'legacy', table: 'invoices', row: { id: 1, total: 120 } },
        { id: 'c5', side: 'legacy', table: 'lines', row: { id: 1, qty: 2 } },
      ], 'legacy->new'],
      [[
        { id: 'n1', side: 'new', table: 'invoices', row: { id: 7, total: 10 } },
        { id: 'n2', side: 'legacy', table: 'invoices', row: { id: 7, total: 11 } },
        { id: 'n3', side: 'new', table: 'invoices', row: { id: 7, total: 12 } },
      ], 'new->legacy'],
      [[{ id: 'x', side: 'new', table: 't', row: { id: 1 } }], 'legacy->new'],
    ]),
    starter: S('syncBack(changes, direction)'),
    solution: SYNC_BACK,
    hints: ['First pass: remember the index of the last source-side change per row and collect conflicts.', 'Second pass: keep a source-side change only if it is the last one for its row.'],
    explanation: 'Before the flip, the write on the new side (c3) is a conflict: someone wrote to the follower, and silently copying it back would make two sources of truth. Coalescing means row 1 is applied once with its final total of 120. After the flip the roles reverse, and the late legacy write n2 becomes the conflict.',
    skills: ['legacy-migration', 'consistency'],
  }),
  fnEx({
    slug: 'extraction-plan',
    title: 'Sequence a branch-by-abstraction extraction',
    prompt:
      'Export `extractionPlan(module, deps)`. `module` is `{ name, callers, tables }`; `deps` is `{ calls, sharedTables }` (modules this one calls, and tables that other modules also write). Return the step strings in this order:\n\n' +
      '1. `\'abstract \' + name`\n2. `\'redirect \' + caller` for each caller, sorted\n3. `\'stub-api \' + dep` for each module it calls, sorted (in-process calls become API calls)\n4. `\'split \' + table` for each of its tables that is shared, sorted\n5. `\'sync \' + table` for each of its tables, sorted\n6. `\'parallel-run \' + name`, `\'flip \' + name`, `\'remove-legacy \' + name`\n\n' +
      'Do not mutate the inputs.',
    fn: 'extractionPlan',
    cases: casesFrom(EXTRACTION_PLAN, 'extractionPlan', [
      [{ name: 'invoicing', callers: ['checkout', 'admin'], tables: ['invoices', 'invoice_lines'] }, { calls: ['tax', 'customers'], sharedTables: ['invoices'] }],
      [{ name: 'notifications', callers: ['orders'], tables: ['notification_prefs'] }, { calls: [], sharedTables: [] }],
      [{ name: 'search', callers: [], tables: ['tokens', 'docs'] }, { calls: ['auth'], sharedTables: ['tokens', 'other'] }],
    ]),
    starter: S('extractionPlan(module, deps)'),
    solution: EXTRACTION_PLAN,
    hints: ['Copy arrays before sorting them (`[...list].sort()`).', 'Split shared tables before you start syncing them.'],
    explanation: 'The order encodes the dependencies of the work: callers must use the abstraction before it can be swapped, the new service needs APIs for what it used to call in-process, a shared table must be split before it can have one owner and be synced, and the flip only happens after a parallel run. Legacy removal is always last.',
    skills: ['legacy-migration'],
  }),
  fnEx({
    slug: 'diff-results',
    title: 'Diff two results with rules',
    prompt:
      'Export `diffResults(a, b, rules)`. Compare two JSON values and return the sorted list of paths where they differ. Paths join object keys and array indexes with `.` (`\'lines.1.cents\'`); a difference at the top level is `\'(root)\'`. `rules` is `{ ignore?, tolerance? }`:\n\n' +
      '- skip a path equal to an ignore entry or starting with `entry + \'.\'`\n' +
      '- two numbers are equal when `Math.abs(x - y) <= tolerance` (default 0)\n' +
      '- two objects, or two arrays, are compared over the union of their keys (a key missing on one side differs)\n' +
      '- anything else differs when `x !== y`',
    fn: 'diffResults',
    cases: casesFrom(DIFF, 'diffResults', [
      [
        { invoiceId: 'L-1', total: 10.0, lines: [{ sku: 'a', cents: 500 }, { sku: 'b', cents: 500 }], meta: { generatedAt: 1, source: 'legacy' } },
        { invoiceId: 'N-9', total: 10.004, lines: [{ sku: 'a', cents: 500 }, { sku: 'b', cents: 501 }], meta: { generatedAt: 2, source: 'new' } },
        { ignore: ['invoiceId', 'meta.generatedAt'], tolerance: 0.005 },
      ],
      [{ tags: ['x', 'y'], tax: 1 }, { tags: ['x'], taxRate: 0.2, tax: 1 }, { ignore: ['tax'] }],
      [5, 6, {}],
      [{ a: null }, { a: {} }, {}],
    ]),
    starter: S('diffResults(a, b, rules)'),
    solution: DIFF,
    hints: ['Recurse with the path so far; check the ignore list before comparing.', 'Handle the number case before the object case, and treat null as a plain value.'],
    explanation: 'The invoice diff ignores the generated id and timestamp, accepts the sub-cent total difference, and reports the one real mismatch (`lines.1.cents`) plus `meta.source`. In the second case ignoring `tax` must not hide `taxRate`, which is why ignore matching stops at a `.` boundary. Good rules turn a wall of noise into a short list of real bugs.',
    skills: ['legacy-migration', 'recursion'],
  }),
  fnEx({
    slug: 'cutover-ready',
    title: 'Cutover gate',
    prompt:
      'Export `cutoverReady(daily, gates)`. `daily` is `[{ day, requests, mismatches }]` oldest first; `gates` is `{ days, maxMismatchRate, minRequests }` with `minRequests >= 1`. A day qualifies when `requests >= minRequests` and `mismatches / requests <= maxMismatchRate`.\n\n' +
      'Count `streak`, the qualifying days at the end of the list (walking back until the first day that does not qualify; that day\'s `day` is `blockingDay`, or `null` if every day qualifies). Return `{ ready: streak >= gates.days, streak, blockingDay }`.',
    fn: 'cutoverReady',
    cases: casesFrom(CUTOVER, 'cutoverReady', [
      [DAILY, { days: 3, maxMismatchRate: 0.0005, minRequests: 1000 }],
      [DAILY, { days: 5, maxMismatchRate: 0.0005, minRequests: 1000 }],
      [DAILY, { days: 5, maxMismatchRate: 0.0005, minRequests: 300 }],
      [DAILY, { days: 2, maxMismatchRate: 0.0001, minRequests: 1000 }],
      [[], { days: 1, maxMismatchRate: 0.01, minRequests: 1 }],
    ]),
    starter: S('cutoverReady(daily, gates)'),
    solution: CUTOVER,
    hints: ['Walk backwards from the last day.', 'Check volume before the rate so a low-traffic day fails the gate.'],
    explanation: 'Day 3 has zero mismatches but only 400 requests, so with a 1,000-request floor it blocks a 5-day streak; lower the floor to 300 and day 1 (0.44% mismatches) is the blocker instead. A stricter rate makes day 6 fail and the streak zero. Both gates exist because each one alone can be fooled.',
    skills: ['legacy-migration'],
    reviewOf: ref(M, 'parallel-run', 'parallel-runner'),
  }),
  codeEx({
    slug: 'parallel-runner',
    title: 'Challenge: a parallel runner that never leaks the candidate',
    difficulty: 3,
    prompt:
      'Export `createParallelRunner({ legacy, candidate, compare, timeout })`. `legacy(input)` and `candidate(input)` may return values, return promises, or throw. `compare(a, b)` returns an array of differing paths. `timeout(promise)` is an **injected** wrapper (default `(p) => p`) that the runner applies to the candidate\'s promise; it rejects with an error whose `name` is `\'TimeoutError\'` when the candidate is too slow. No real timers are needed or allowed.\n\n' +
      'Return `{ run, report }`:\n\n' +
      '1. `run(input)` (async) starts both sides, waits for both to settle (so the record is complete when `run` resolves), increments `runs`, and **always resolves to the legacy result**.\n' +
      '2. If legacy fails, increment `legacyErrors` and reject with the legacy error unchanged (nothing is compared).\n' +
      '3. Otherwise, a candidate rejection counts as `timeouts` when its error `name` is `\'TimeoutError\'`, else as `candidateErrors`; it never reaches the caller. A candidate result is compared: no paths is a `match`; otherwise a `mismatch`, and `{ input, paths }` is appended to `diffs`.\n' +
      '4. `report()` returns `{ runs, matches, mismatches, candidateErrors, timeouts, legacyErrors, diffs }` with `diffs` as a copy.',
    starter: S('createParallelRunner({ legacy, candidate, compare, timeout })'),
    solution: code`
      export function createParallelRunner({ legacy, candidate, compare, timeout = (p) => p }) {
        const stats = { runs: 0, matches: 0, mismatches: 0, candidateErrors: 0, timeouts: 0, legacyErrors: 0 };
        const diffs = [];
        async function run(input) {
          const legacyP = Promise.resolve().then(() => legacy(input));
          const candidateP = Promise.resolve().then(() => timeout(Promise.resolve().then(() => candidate(input))));
          const [l, c] = await Promise.allSettled([legacyP, candidateP]);
          stats.runs++;
          if (l.status === 'rejected') {
            stats.legacyErrors++;
            throw l.reason;
          }
          if (c.status === 'rejected') {
            if (c.reason && c.reason.name === 'TimeoutError') stats.timeouts++;
            else stats.candidateErrors++;
          } else {
            const paths = compare(l.value, c.value);
            if (paths.length) { stats.mismatches++; diffs.push({ input, paths }); }
            else stats.matches++;
          }
          return l.value;
        }
        return { run, report: () => ({ ...stats, diffs: diffs.map((d) => ({ ...d })) }) };
      }
    `,
    tests: [
      t('matches, mismatches and the legacy answer', `${has('createParallelRunner')}
        const compare = (a, b) => (a.total === b.total ? [] : ['total']);
        const r = mod.createParallelRunner({
          legacy: (n) => ({ total: n * 10 }),
          candidate: async (n) => ({ total: n === 3 ? 31 : n * 10 }),
          compare,
        });
        assert.deepStrictEqual(await r.run(1), { total: 10 });
        assert.deepStrictEqual(await r.run(3), { total: 30 });
        assert.deepStrictEqual(r.report(), { runs: 2, matches: 1, mismatches: 1, candidateErrors: 0, timeouts: 0, legacyErrors: 0, diffs: [{ input: 3, paths: ['total'] }] });`),
      t('candidate errors and timeouts never leak', `${has('createParallelRunner')}
        const timeoutError = () => Object.assign(new Error('candidate too slow'), { name: 'TimeoutError' });
        const r = mod.createParallelRunner({
          legacy: async (n) => n * 2,
          candidate: (n) => {
            if (n === 1) throw new Error('boom');
            if (n === 2) return Promise.reject(timeoutError());
            return n * 2;
          },
          compare: (a, b) => (a === b ? [] : ['(root)']),
        });
        assert.equal(await r.run(1), 2);
        assert.equal(await r.run(2), 4);
        assert.equal(await r.run(4), 8);
        assert.deepStrictEqual(r.report(), { runs: 3, matches: 1, mismatches: 0, candidateErrors: 1, timeouts: 1, legacyErrors: 0, diffs: [] });`),
      t('the injected timeout bounds a candidate that never settles', `${has('createParallelRunner')}
        const timeout = (p) => { p.catch(() => {}); return Promise.reject(Object.assign(new Error('late'), { name: 'TimeoutError' })); };
        const r = mod.createParallelRunner({ legacy: () => 'ok', candidate: () => new Promise(() => {}), compare: () => [], timeout });
        assert.equal(await r.run('x'), 'ok');
        assert.equal(r.report().timeouts, 1);`),
      t('legacy failures reject unchanged and diffs are copied', `${has('createParallelRunner')}
        const legacyErr = new Error('legacy down');
        const r = mod.createParallelRunner({
          legacy: (n) => { if (n === 0) throw legacyErr; return { v: n }; },
          candidate: (n) => ({ v: n + 1 }),
          compare: (a, b) => (a.v === b.v ? [] : ['v']),
        });
        await assert.rejects(r.run(0), (e) => e === legacyErr);
        assert.deepStrictEqual(await r.run(5), { v: 5 });
        const rep = r.report();
        assert.equal(rep.legacyErrors, 1);
        assert.equal(rep.runs, 2);
        rep.diffs.push('junk');
        assert.deepStrictEqual(r.report().diffs, [{ input: 5, paths: ['v'] }]);`),
    ],
    hints: [
      'Wrap each call in `Promise.resolve().then(() => fn(input))` so a synchronous throw becomes a rejection.',
      'Apply `timeout` to the candidate\'s promise, then `Promise.allSettled` both sides.',
      'Check the legacy outcome first; only a successful legacy result is compared or returned.',
    ],
    explanation: 'The runner is built so the candidate cannot hurt anyone: synchronous throws, rejections and timeouts all become counters, and the user always gets the legacy answer. Modeling the timeout as an injected wrapper that rejects with a `TimeoutError` keeps the drill deterministic; in production the same wrapper would race a real timer, and the candidate call would not block the response at all: you return legacy immediately and record the comparison asynchronously. The drill waits for both sides only so the tests can inspect a complete report.',
    skills: ['legacy-migration', 'async-control-flow'],
  }),
  outputEx({
    slug: 'output-diff',
    title: 'What the diff reports',
    code: code`
      const ignore = ['id', 'meta.at'];
      const tol = 0.01;
      const out = [];
      function walk(x, y, path) {
        if (ignore.some((i) => path === i || path.startsWith(i + '.'))) return;
        if (typeof x === 'number' && typeof y === 'number') { if (Math.abs(x - y) > tol) out.push(path); return; }
        if (x && y && typeof x === 'object' && typeof y === 'object') {
          for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[k], y[k], path ? path + '.' + k : k);
          return;
        }
        if (x !== y) out.push(path);
      }
      walk({ id: 1, total: 9.99, meta: { at: 5, by: 'job' } }, { id: 2, total: 10.0, meta: { at: 6, by: 'api' }, extra: true }, '');
      console.log(out.sort().join(' | '));`,
    hints: ['Ignored paths stop early; a key on one side only still differs.'],
    explanation: 'The id and timestamp are ignored and the 0.01 total difference is within tolerance. What remains is `meta.by` (job vs api) and `extra`, which exists on one side only. Those two lines are the ones a person should read.',
  }),
  parsonsEx({
    slug: 'parsons-streak',
    title: 'Count the qualifying streak',
    prompt: 'Arrange the lines into `streakAtEnd(daily, ok)`, which counts the qualifying days at the end of the list.',
    lines: [
      'function streakAtEnd(daily, ok) {',
      '  let streak = 0;',
      '  for (let i = daily.length - 1; i >= 0; i--) {',
      '    if (!ok(daily[i])) break;',
      '    streak++;',
      '  }',
      '  return streak;',
      '}',
    ],
    distractors: ['    if (!ok(daily[i])) continue;'],
    hints: ['A bad day ends the streak; it does not get skipped.'],
    explanation: 'Walk backwards from the most recent day and stop at the first day that fails. The distractor `continue` skips bad days and keeps counting, which turns "N consecutive days" into "N days at some point", exactly the loophole the gate exists to close.',
    skills: ['legacy-migration'],
  }),
  spotEx({
    slug: 'spot-ignore-prefix',
    title: 'Ignoring tax hides the tax rate',
    prompt: 'With `ignore: [\'tax\']`, a mismatch in `taxRate` (0.2 vs 0.25) disappears from the diff report. Only `tax` and paths under `tax.` should be skipped. Click the buggy line.',
    code: code`
      function isIgnored(path, ignore) {
        for (const entry of ignore) {
          if (path === entry) return true;
          if (path.startsWith(entry)) return true;
        }
        return false;
      }`,
    bugLines: [4],
    hints: ['Where must an ignored prefix end?'],
    explanation: 'Line 4 treats any path that begins with the same letters as ignored, so `taxRate` is hidden by `tax`. It must be `path.startsWith(entry + \'.\')`, the same segment-boundary rule as path routing.',
    skills: ['debugging', 'legacy-migration'],
  }),
  fillEx({
    slug: 'fill-cutover-terms',
    title: 'Cutover vocabulary',
    mode: 'text',
    prompt: 'Fill in the migration terms.',
    template: 'Before the flip, legacy is the source of ___. A cutover gate needs N ___ days under the mismatch threshold, each with a minimum request ___. In a parallel run the user always receives the ___ result.',
    blanks: [['truth'], ['consecutive'], ['volume', 'count'], ['legacy', 'old']],
    hints: ['Truth, consecutive, volume, legacy.'],
    explanation: 'Legacy is authoritative until the switch; the gate counts consecutive qualifying days with a volume floor; and the parallel run only ever returns the trusted legacy answer.',
  }),
  matchEx({
    slug: 'match-diff-rule',
    title: 'Mismatch and the right response',
    prompt: 'Match each parallel-run mismatch with the right response.',
    pairs: [
      ['Generated ids differ on every response', 'Add the field to the ignore list'],
      ['Totals differ by a cent on some invoices', 'Ask finance which rounding rule is the contract'],
      ['New service drops a discount line', 'Fix the new code before any ramp'],
      ['Candidate times out under load', 'Count it, keep serving legacy, investigate'],
      ['A quiet day with very few requests', 'Does not count toward the gate'],
    ],
    hints: ['Noise, contract question, bug, safety, evidence.'],
    explanation: 'Only the first is pure noise. The cent difference is a business question, the missing line is a real bug, timeouts are counted but never shown to users, and low-volume days do not count as proof.',
  }),
  writtenEx({
    slug: 'written-cutover-checklist',
    title: 'Mock answer: the billing cutover checklist',
    difficulty: 2,
    prompt:
      'Interviewer: **"Your team rewrote invoice generation as a new service. Write the cutover checklist you would bring to the go/no-go meeting."**\n\n' +
      'Write it as a numbered checklist (8 to 12 items) covering evidence, the switch itself, rollback, and when legacy is finally retired.',
    starter: 'Evidence:\n1.\n\nThe switch:\n\nRollback:\n\nRetirement:\n',
    solution:
      '1. Parallel run has covered at least one full month-end, since that is when unusual invoices appear.\n' +
      '2. Diff rules are reviewed with finance: ignored fields (ids, timestamps) and any tolerance are signed off as non-contractual.\n' +
      '3. Mismatch rate under 0.05% for 7 consecutive days with at least 5,000 invoices per day; remaining mismatches are explained one by one.\n' +
      '4. Candidate error and timeout rates are under their thresholds at peak load.\n' +
      '5. Data sync is verified: row counts and checksums by month match between legacy and new.\n' +
      '6. The switch is a configuration flag, ramped by customer bucket (1%, 10%, 50%, 100%) with a hold period at each step.\n' +
      '7. At the flip, the sync direction reverses: new writes flow back to legacy so legacy stays current.\n' +
      '8. Rollback is rehearsed: flipping the flag back restores legacy within minutes, and someone has done it in staging.\n' +
      '9. Dashboards and alerts for invoice totals per day, failures, and webhook delivery exist for both sides, and on-call knows the runbook.\n' +
      '10. Stakeholders (finance, support) know the date and how to report anything odd.\n' +
      '11. Legacy is retired only after one more full billing cycle at 100% with no rollback, and after reverse sync is turned off deliberately, not by accident.',
    rubric: [
      { id: 'mid-gates', label: 'Mid bar: states quantified gates (mismatch rate, consecutive days, minimum volume).' },
      { id: 'mid-flag-ramp', label: 'Mid bar: makes the switch a reversible flag with a gradual ramp.' },
      { id: 'mid-rollback', label: 'Mid bar: includes a rehearsed rollback, not just "we can roll back".' },
      { id: 'mid-monitoring', label: 'Mid bar: lists the dashboards and alerts that will show trouble after the flip.' },
      { id: 'senior-month-end', label: 'Senior bar: requires the parallel run to cover the risky period (month-end) and explains why.' },
      { id: 'senior-reverse-sync', label: 'Senior bar: reverses the sync direction at the flip and defines when legacy is truly retired.' },
    ],
    hints: ['Evidence, switch, rollback, retirement, in that order.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Senior checklists are shaped by where the risk really is (month-end invoices) and by what keeps rollback possible (reverse sync), not just by generic launch hygiene.',
    skills: ['legacy-migration', 'deployment'],
  }),
]);

export default module_(M, 'Strangling a Monolith', [stranglerRouting, parallelRun]);
