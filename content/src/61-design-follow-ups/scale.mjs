import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, spotEx, stepsEx, estimateEx, retrieve, code } from '../_lib.mjs';
import { t, has, ref, S, sol, rubric, withFrozen } from './_fu.mjs';

const M = 'scale';

// ---------- reference implementations (also the solution text, via sol()) ----------

function nextMove(metrics, ladder, done) {
  for (const step of ladder) {
    if (done.includes(step.move)) continue;
    const observed = metrics[step.metric];
    if (observed === undefined) continue;
    const fired = step.when === 'above' ? observed > step.limit : observed < step.limit;
    if (fired) return { move: step.move, metric: step.metric, observed, limit: step.limit };
  }
  return null;
}

function replicaEligible(queries, replicaLagMs) {
  const eligible = queries.filter((q) => q.readOnly && q.maxStalenessMs >= replicaLagMs).map((q) => q.name);
  const before = queries.reduce((s, q) => s + q.qps, 0);
  const after = queries.filter((q) => !eligible.includes(q.name)).reduce((s, q) => s + q.qps, 0);
  const reductionPct = before ? Math.round(((before - after) / before) * 100) : 0;
  return { eligible, primaryQpsBefore: before, primaryQpsAfter: after, reductionPct };
}

function poolsNeeded(instances, poolSize, dbMaxConnections, minPool) {
  const total = instances * poolSize;
  const limit = Math.floor(dbMaxConnections * 0.8);
  const overflow = Math.max(0, total - dbMaxConnections);
  if (total <= limit) return { total, limit, overflow, recommendation: 'ok', poolPerInstance: poolSize };
  const per = Math.floor(limit / instances);
  if (per >= minPool) return { total, limit, overflow, recommendation: 'shrink-pools', poolPerInstance: per };
  return { total, limit, overflow, recommendation: 'add-pooler', poolPerInstance: null };
}

function leverEffect(component, lever) {
  if (!lever.appliesTo.includes(component.name)) return null;
  const capacity = lever.kind === 'capacity' ? Math.round(component.capacity * lever.factor) : component.capacity;
  const load = lever.kind === 'load' ? Math.round(component.load * lever.factor) : component.load;
  return {
    name: component.name,
    load,
    capacity,
    costPerMonth: component.costPerMonth + lever.cost,
    utilization: Math.round((load / capacity) * 100) / 100,
  };
}

function deltaFor(design, followUp, rules) {
  const table = rules[followUp];
  if (!table) return null;
  const changes = [];
  const unchanged = [];
  for (const c of design.components) {
    const change = table[c.kind] ?? table['*'];
    if (change) changes.push({ component: c.name, change });
    else unchanged.push(c.name);
  }
  return { changes, unchanged };
}

function designLint(design, reqs) {
  const out = [];
  for (const e of design.entities) {
    if (e.consistency === 'strong' && e.cacheTtlSec > 0) out.push(e.name + ': strong-consistency entity served from cache');
    if (e.store === 'cache' && e.mustNotLose) out.push(e.name + ': must-not-lose data stored only in a cache');
  }
  for (const ep of design.endpoints) {
    if (ep.method === 'POST' && ep.clientRetries && !ep.idempotencyKey) out.push('POST ' + ep.path + ': retried create without an idempotency key');
  }
  if (reqs.survivesRegionLoss && design.regions < 2) out.push('design: region-loss requirement but a single region');
  if (reqs.rpoMinutes !== undefined) {
    if (!design.backupEveryMinutes) out.push('design: RPO target but no backups');
    else if (design.backupEveryMinutes > reqs.rpoMinutes)
      out.push('design: backups every ' + design.backupEveryMinutes + ' min cannot meet an RPO of ' + reqs.rpoMinutes + ' min');
  }
  return out;
}

function scalingPlan(components, levers, monthlyGrowth, months) {
  let state = components.map((c) => ({ ...c }));
  const used = new Set();
  const plan = [];
  const unresolved = [];
  let totalCost = 0;
  const util = (c) => c.load / c.capacity;
  for (let month = 1; month <= months; month++) {
    state = state.map((c) => ({ ...c, load: Math.round(c.load * (1 + monthlyGrowth)) }));
    const blocked = new Set();
    for (;;) {
      const hot = state
        .filter((c) => !blocked.has(c.name) && util(c) > 0.7)
        .sort((a, b) => util(b) - util(a) || (a.name < b.name ? -1 : 1))[0];
      if (!hot) break;
      const options = levers
        .filter((l) => l.appliesTo.includes(hot.name) && !used.has(hot.name + '|' + l.name))
        .sort((a, b) => a.cost - b.cost || (a.name < b.name ? -1 : 1));
      if (!options.length) {
        blocked.add(hot.name);
        unresolved.push({ month, component: hot.name });
        continue;
      }
      const lever = options[0];
      used.add(hot.name + '|' + lever.name);
      const before = Math.round(util(hot) * 100) / 100;
      if (lever.kind === 'capacity') hot.capacity = Math.round(hot.capacity * lever.factor);
      else hot.load = Math.round(hot.load * lever.factor);
      hot.costPerMonth += lever.cost;
      totalCost += lever.cost;
      plan.push({ month, component: hot.name, lever: lever.name, before, after: Math.round(util(hot) * 100) / 100 });
    }
  }
  return { plan, totalCost, unresolved };
}

function whales(usage, sharePct) {
  const total = usage.reduce((s, u) => s + u.units, 0);
  if (!total) return [];
  return usage
    .filter((u) => (u.units / total) * 100 >= sharePct)
    .sort((a, b) => b.units - a.units || (a.tenant < b.tenant ? -1 : 1))
    .map((u) => ({ tenant: u.tenant, sharePct: Math.round((u.units / total) * 1000) / 10 }));
}

function rebalance(shards, cap) {
  const state = shards.map((s) => ({ id: s.id, tenants: s.tenants.map((x) => ({ ...x })) }));
  const load = (s) => s.tenants.reduce((sum, x) => sum + x.load, 0);
  const loads = () => Object.fromEntries(state.map((s) => [s.id, load(s)]));
  const moves = [];
  for (;;) {
    const over = state.filter((s) => load(s) > cap).sort((a, b) => load(b) - load(a) || (a.id < b.id ? -1 : 1))[0];
    if (!over) return { ok: true, moves, stuck: null, loads: loads() };
    const target = state.filter((s) => s !== over).sort((a, b) => load(a) - load(b) || (a.id < b.id ? -1 : 1))[0];
    const room = target ? cap - load(target) : -1;
    const pick = over.tenants
      .filter((x) => !x.pinned && x.load <= room)
      .sort((a, b) => b.load - a.load || (a.tenant < b.tenant ? -1 : 1))[0];
    if (!pick) return { ok: false, moves, stuck: over.id, loads: loads() };
    over.tenants = over.tenants.filter((x) => x !== pick);
    target.tenants.push(pick);
    moves.push({ tenant: pick.tenant, from: over.id, to: target.id });
  }
}

function movePlan(tenantGb, copyMbps, changeMbps) {
  const copySec = (tenantGb * 8000) / copyMbps;
  const backlogMb = changeMbps * copySec;
  const converges = changeMbps < copyMbps;
  const catchUpSec = converges ? backlogMb / (copyMbps - changeMbps) : null;
  return {
    copyMin: Math.round(copySec / 6) / 10,
    backlogGb: Math.round(backlogMb / 800) / 10,
    converges,
    catchUpMin: converges ? Math.round(catchUpSec / 6) / 10 : null,
  };
}

function freezeWindowMs(lagEvents, applyPerSec, flipMs, budgetMs) {
  const freezeMs = Math.ceil((lagEvents / applyPerSec) * 1000) + flipMs;
  const maxLagAtFreeze = Math.max(0, Math.floor(((budgetMs - flipMs) / 1000) * applyPerSec));
  return { freezeMs, withinBudget: freezeMs <= budgetMs, maxLagAtFreeze };
}

// ---------- fixtures ----------

const LADDER = [
  { move: 'fix-slow-queries', metric: 'p95QueryMs', when: 'above', limit: 100 },
  { move: 'scale-app-horizontally', metric: 'appCpu', when: 'above', limit: 0.7 },
  { move: 'connection-pooler', metric: 'dbConnectionsUsed', when: 'above', limit: 0.8 },
  { move: 'replicas-and-cache', metric: 'dbCpu', when: 'above', limit: 0.7 },
  { move: 'tune-cache', metric: 'cacheHitRate', when: 'below', limit: 0.8 },
  { move: 'async-offload', metric: 'p99RequestMs', when: 'above', limit: 1000 },
  { move: 'partition-by-tenant', metric: 'dbWriteUtil', when: 'above', limit: 0.7 },
  { move: 'cells', metric: 'tenantsPerDb', when: 'above', limit: 5000 },
];

const QUERIES = [
  { name: 'product-page', qps: 900, readOnly: true, maxStalenessMs: 60000 },
  { name: 'search', qps: 400, readOnly: true, maxStalenessMs: 5000 },
  { name: 'my-orders-after-checkout', qps: 120, readOnly: true, maxStalenessMs: 0 },
  { name: 'place-order', qps: 80, readOnly: false, maxStalenessMs: 0 },
  { name: 'admin-report', qps: 30, readOnly: true, maxStalenessMs: 300000 },
];

const COMPONENTS = [
  { name: 'app', load: 5000, capacity: 10000, costPerMonth: 2000 },
  { name: 'db', load: 2400, capacity: 4000, costPerMonth: 3000 },
  { name: 'search', load: 1000, capacity: 3000, costPerMonth: 1200 },
];
const LEVERS = [
  { name: 'add-app-nodes', kind: 'capacity', factor: 2, cost: 2000, appliesTo: ['app'] },
  { name: 'bigger-app-nodes', kind: 'capacity', factor: 1.5, cost: 1500, appliesTo: ['app'] },
  { name: 'query-cache', kind: 'load', factor: 0.6, cost: 800, appliesTo: ['db'] },
  { name: 'read-replicas', kind: 'capacity', factor: 2, cost: 3000, appliesTo: ['db'] },
  { name: 'vertical-db', kind: 'capacity', factor: 1.5, cost: 2500, appliesTo: ['db'] },
  { name: 'add-search-shard', kind: 'capacity', factor: 2, cost: 1800, appliesTo: ['search'] },
];

const DESIGN = {
  components: [
    { name: 'web', kind: 'app' },
    { name: 'orders-db', kind: 'db' },
    { name: 'redis', kind: 'cache' },
    { name: 'email-queue', kind: 'queue' },
    { name: 'assets', kind: 'cdn' },
  ],
};
const RULES = {
  '10x-reads': { db: 'add replicas for stale-tolerant reads', cache: 'raise memory and hit rate', cdn: 'cache more of the page' },
  '10x-writes': { db: 'batch writes, then plan a tenant partition', queue: 'add consumers' },
  'region-loss': { cdn: 'already multi-region', '*': 'needs a warm copy in a second region' },
  'gdpr-delete': { db: 'delete or anonymize rows', cache: 'evict the user keys', queue: 'drop queued messages for the user' },
};

const LINT_DESIGN = {
  entities: [
    { name: 'inventory', store: 'postgres', consistency: 'strong', cacheTtlSec: 30 },
    { name: 'sessions', store: 'cache', consistency: 'eventual', cacheTtlSec: 0, mustNotLose: false },
    { name: 'carts', store: 'cache', consistency: 'eventual', cacheTtlSec: 0, mustNotLose: true },
    { name: 'catalog', store: 'postgres', consistency: 'eventual', cacheTtlSec: 300 },
  ],
  endpoints: [
    { method: 'POST', path: '/charges', clientRetries: true, idempotencyKey: false },
    { method: 'POST', path: '/orders', clientRetries: true, idempotencyKey: true },
    { method: 'GET', path: '/orders', clientRetries: true, idempotencyKey: false },
    { method: 'POST', path: '/feedback', clientRetries: false, idempotencyKey: false },
  ],
  regions: 1,
  backupEveryMinutes: 60,
};

// ---------- Lesson 1: growth stages ----------

const growth = lesson('growth-stages', '"What happens at 10x?" Growth stages and their triggers', `
## Follow-up #1: "What happens at 10x?"

This course trains six follow-ups that often fill the second half of a design round: scale, the biggest customer, failure and recovery, correctness, rollout and testing, and operability. Each one has a **repeatable answer structure**. The structure for scale is:

1. **Measure**: restate today's numbers per component (load, capacity, utilization).
2. **First wall**: multiply by 10 and find the component that crosses about 70% first. Include fan-out and connection counts, not just CPU.
3. **Cheapest lever**: the least expensive change that pushes that wall back, with its cost.
4. **Next wall**: say what saturates after the fix.
5. **What I would not do yet**, and the trigger metric that would make you do it.

**What you already know.** Course 29 taught each primitive (load balancers, replicas, caches, partitioning) and course 54 \`find-bottleneck\` found the bottleneck for one snapshot. This lesson is about **sequencing**: which move comes next, what triggers it, and what it costs over time. How *early* to start a slow move like sharding is runway and lead-time math, which course 58 (Production Architecture, capacity lesson) owns; here you only cite it.

**Recap.** Asynchronous replicas lag the primary, so a read that must show the user their own write stays on the primary ([quorums, lag and read-your-writes](/lesson/distributed-data/replication-failover/quorums-repair)). The first item retrieves it before you plan any read move.

### The stage ladder of a CRUD app

| stage | move | typical trigger |
|---|---|---|
| 1 | fix slow queries and indexes | p95 query time climbs |
| 2 | stateless app tier, scale out | app CPU above about 70% |
| 3 | connection pooler | DB connections above 80% of max |
| 4 | read replicas and cache | DB CPU high and mostly reads |
| 5 | async offload (queues) | slow synchronous work in the request |
| 6 | partition by tenant | write load on one primary near its limit |
| 7 | cells | one failure takes down too many tenants |

The trigger numbers are a toy ladder for practice; real teams pick their own.

### Worked example: which reads can leave the primary?

\`\`\`js
function replicaEligible(queries, replicaLagMs) {
  const eligible = queries
    .filter((q) => q.readOnly && q.maxStalenessMs >= replicaLagMs)   // 1
    .map((q) => q.name);
  const before = queries.reduce((s, q) => s + q.qps, 0);               // 2
  const after = queries.filter((q) => !eligible.includes(q.name))
    .reduce((s, q) => s + q.qps, 0);                                  // 3
  return { eligible, before, after };
}
\`\`\`

Line 1 keeps a query only if it is read-only **and** it tolerates at least the current replica lag. "My orders right after checkout" tolerates 0 ms, so it stays on the primary (read-your-writes). Line 2 is today's primary load; line 3 is what remains after moving the eligible reads. With product pages and search tolerant of seconds of staleness, the primary often loses 80% of its read traffic, which is the number you say out loud.

### Mid vs senior

| a mid answer says... | a senior answer adds... |
|---|---|
| "The database will be the bottleneck; add replicas and a cache." | The utilization numbers per component at 10x, including connection counts. |
| "Add more app servers." | That 10x app servers multiply pooled connections and may need a pooler first. |
| "Eventually we shard." | The trigger metric for sharding, and that its lead time means planning it now (citing runway math). |
| Orders sensible fixes: pooler, replicas, cache. | Says what it would **not** do yet, and the metric that would change that. |

### Common mistakes

- Answering with a list of technologies instead of numbers per component.
- Forgetting that scaling the app tier multiplies database connections.
- Moving read-your-writes queries to replicas.
- Jumping to sharding or microservices at 10x when replicas and a cache are enough.
- Never naming the *next* wall after your fix.

Drills here are deterministic planners over toy metrics; nothing runs a real database or cluster.
`, [
  retrieve('distributed-data/replication-failover/replica-lag-read-your-writes', spotEx({
    slug: 'spot-replica-staleness',
    title: 'Retrieve: read-your-writes sent to a replica',
    tier: 'core',
    prompt: 'With 1,000 ms of replica lag, `eligibleForReplica` sends "my orders right after checkout" (tolerance 0 ms) to a replica, while the product page (tolerance 60,000 ms) stays on the primary. Customers see their new order missing. Click the buggy line.',
    code: code`
      function eligibleForReplica(queries, lagMs) {
        const out = [];
        for (const q of queries) {
          if (!q.readOnly) continue;
          if (q.maxStalenessMs <= lagMs) out.push(q.name);
        }
        return out;
      }`,
    bugLines: [5],
    hints: ['Which queries can tolerate a replica that is 1 second behind?'],
    explanation: 'Line 5 has the comparison backwards: it picks queries that tolerate **less** staleness than the lag. A query can go to a replica only when its tolerance is at least the lag (`>=`). Read-your-writes queries have tolerance 0 and must stay on the primary (course 57 owns the routing rules).',
    skills: ['debugging', 'consistency'],
  })),
  quiz({
    slug: 'quiz-first-step',
    prompt: 'Interviewer: "What happens at 10x?" What should the first sentence of your answer do?',
    options: [
      'Restate today\'s load and capacity per component so the 10x numbers have a base',
      'Propose splitting the system into microservices, so each part can scale on its own budget',
      'Say that the cloud scales automatically',
      'Ask which cloud and database they use, because the right answer depends on both of them',
    ],
    answer: 0,
    hints: ['You cannot multiply what you have not stated.'],
    explanation: 'The structure starts with measurement. Restating today\'s numbers per component lets you multiply them by 10 out loud and find the first wall, instead of guessing which part will break.',
  }),
  flashcard({
    slug: 'card-scale-structure',
    front: 'What are the five beats of an answer to "What happens at 10x?"',
    back: 'Measure (today per component), **first wall** (who crosses ~70% at 10x), **cheapest lever** (and its cost), **next wall**, and **what I would not do yet** (with its trigger metric).',
    explanation: 'Saying the next wall and what you would not do yet is what turns a list of fixes into a plan.',
  }),
  stepsEx({
    slug: 'worked-ten-x',
    title: 'A 10x answer with numbers',
    prompt: 'Interviewer: "You have 4 app servers (800 rps each), one Postgres with max_connections 300 at 35% CPU (85% of that from reads), and 2,000 rps today. Each app server holds a pool of 20 connections. What happens at 10x?"',
    steps: [
      { text: 'Measure: app tier capacity 4 x 800 = 3,200 rps, so 2,000 rps is 62%. The DB is at 35% CPU. At 10x the load is 20,000 rps.',
        question: 'How many app servers does 20,000 rps need at about 80% utilization?', options: ['About 32', 'About 8', 'About 250'], answer: 0 },
      { text: '20,000 / (800 x 0.8) = 31.25, so about **32 stateless servers**. That part is easy: add nodes behind the load balancer. But each server opens 20 pooled connections.',
        question: 'What do 32 servers x 20 connections do to a Postgres with max_connections 300?', options: ['640 connections, more than double the limit', '320 connections, a little over the 300 limit, so it is tight', 'Nothing; connections are free'], answer: 0 },
      { text: '640 connections would be refused by Postgres long before CPU matters. The first wall is **connections**, so the first lever is a transaction-mode connection pooler between the app tier and Postgres.',
        question: 'DB CPU is 35% today, 85% of it reads. At 10x without changes, roughly where is it?', options: ['About 350%, so it saturates', 'About 85%', 'About 35%'], answer: 0 },
      { text: 'CPU scales with load: 35% x 10 = 350%. Reads are 85% of that, so moving stale-tolerant reads (product pages, search) to replicas and a cache removes most of it. Writes are 15% of that 35%, about 5% CPU, so about 52% of one primary at 10x: **no sharding yet**.',
        question: 'What should the answer end with?', options: ['The next wall (writes near 20x) and the trigger for starting a partition plan', 'A comparison of the databases we could migrate to once Postgres runs out of headroom', 'Nothing more; replicas solve scale forever'], answer: 0 },
      { text: 'Close: "After replicas and a cache, the next wall is write load on the primary around 20x. I would watch write utilization and, because sharding takes months, start planning a tenant partition once the runway math says so (that math is course 58\'s)." Senior extension: you named what you are not doing and why.' },
    ],
    hints: ['Multiply each component, including connections.'],
    explanation: 'The answer finds a non-obvious first wall (connection count from horizontal scaling), quantifies the database, and stops at the right move. Ending with the next wall and the deferred move shows judgment rather than a shopping list.',
    skills: ['scalability', 'capacity-estimation'],
  }),
  fnEx({
    slug: 'next-move',
    title: 'Which stage trigger fires next?',
    tier: 'core',
    prompt:
      'Export `nextMove(metrics, ladder, done)`. `ladder` lists moves in stage order: `{ move, metric, when, limit }` where `when` is `\'above\'` (fires when `metrics[metric] > limit`) or `\'below\'` (fires when `metrics[metric] < limit`). Skip moves already in `done` and moves whose metric is missing from `metrics`.\n\n' +
      'Return the first move in ladder order that fires, as `{ move, metric, observed, limit }`, or `null` if nothing fires.',
    fn: 'nextMove',
    cases: [
      [{ p95QueryMs: 60, appCpu: 0.85, dbConnectionsUsed: 0.5, dbCpu: 0.75 }, LADDER, []],
      [{ p95QueryMs: 60, appCpu: 0.85, dbConnectionsUsed: 0.9, dbCpu: 0.75 }, LADDER, ['scale-app-horizontally']],
      [{ dbCpu: 0.4, cacheHitRate: 0.62, p99RequestMs: 1400 }, LADDER, []],
      [{ p95QueryMs: 40, appCpu: 0.3, dbCpu: 0.2, dbWriteUtil: 0.5 }, LADDER, []],
      [{ tenantsPerDb: 9000, dbWriteUtil: 0.8 }, LADDER, ['partition-by-tenant']],
      [{ p95QueryMs: 100, appCpu: 0.7, dbConnectionsUsed: 0.8, dbCpu: 0.7, cacheHitRate: 0.8, p99RequestMs: 1000, dbWriteUtil: 0.7, tenantsPerDb: 5000 }, LADDER, []],
    ].map((args) => ({ args, expect: nextMove(...args) })),
    starter: S('nextMove(metrics, ladder, done)'),
    solution: sol([nextMove]),
    hints: ['Walk the ladder in order and return at the first trigger that fires.', 'A missing metric means you cannot judge that move; skip it.'],
    explanation: 'The ladder encodes sequencing: cheap moves come first even when a later trigger also fires. In the first case both app CPU and DB CPU are high, but scaling the stateless tier is the earlier, cheaper move. The `below` trigger (cache hit rate) shows that some triggers are a metric falling, not rising.',
    skills: ['scalability'],
  }),
  fnEx({
    slug: 'replica-eligible',
    title: 'Which reads can move to replicas?',
    prompt:
      'Export `replicaEligible(queries, replicaLagMs)`. Each query is `{ name, qps, readOnly, maxStalenessMs }`. A query is eligible for replicas when it is read-only and `maxStalenessMs >= replicaLagMs`.\n\n' +
      'Return `{ eligible, primaryQpsBefore, primaryQpsAfter, reductionPct }`: eligible names in input order, the total qps today, the qps left on the primary after moving the eligible ones, and the reduction as a whole percent (`Math.round`, 0 when there is no load).',
    fn: 'replicaEligible',
    cases: [[QUERIES, 1000], [QUERIES, 10000], [QUERIES, 0], [[], 500]].map((args) => ({ args, expect: replicaEligible(...args) })),
    starter: S('replicaEligible(queries, replicaLagMs)'),
    solution: sol([replicaEligible]),
    hints: ['Both conditions must hold: read-only, and tolerant of the current lag.'],
    explanation: 'With 1 s of lag, product pages, search and the admin report move, cutting primary load by 87%. At 10 s of lag search must stay, so the lag you can promise decides how much the replicas help. A query that needs read-your-writes (tolerance 0) never moves, unless the lag is literally zero.',
    skills: ['scalability', 'consistency'],
  }),
  fnEx({
    slug: 'pools-needed',
    title: 'Connections at 10x',
    prompt:
      'Export `poolsNeeded(instances, poolSize, dbMaxConnections, minPool)`. Total connections are `instances * poolSize`; the safe limit is `Math.floor(dbMaxConnections * 0.8)`; `overflow` is `max(0, total - dbMaxConnections)`.\n\n' +
      '- total within the limit: `recommendation: \'ok\'`, `poolPerInstance: poolSize`;\n' +
      '- otherwise compute `per = Math.floor(limit / instances)`: if `per >= minPool`, `\'shrink-pools\'` with `poolPerInstance: per`;\n' +
      '- otherwise `\'add-pooler\'` with `poolPerInstance: null`.\n\n' +
      'Return `{ total, limit, overflow, recommendation, poolPerInstance }`.',
    fn: 'poolsNeeded',
    cases: [[4, 20, 300, 5], [12, 20, 300, 5], [32, 20, 300, 5], [10, 20, 300, 5], [100, 10, 300, 5], [48, 20, 300, 5]].map((args) => ({ args, expect: poolsNeeded(...args) })),
    starter: S('poolsNeeded(instances, poolSize, dbMaxConnections, minPool)'),
    solution: sol([poolsNeeded]),
    hints: ['Compare against 80% of the max, not the max itself.', 'If even a shrunken pool falls below `minPool`, the app tier cannot share the connections fairly: put a pooler in between.'],
    explanation: 'Four servers use 80 of 300 connections. Twelve need 240, exactly the 80% line, which is still ok. At 32 servers each pool must shrink to 7 connections, and at 100 servers the per-instance share falls to 2, below the minimum, so a transaction-mode pooler (one shared pool in front of the database) is the answer. This is the hidden first wall of horizontal scaling.',
    skills: ['scalability', 'capacity-estimation'],
  }),
  withFrozen(fnEx({
    slug: 'lever-effect',
    title: 'What does one lever buy?',
    prompt:
      'Export `leverEffect(component, lever)`. A component is `{ name, load, capacity, costPerMonth }`. A lever is `{ name, kind, factor, cost, appliesTo }`: kind `\'capacity\'` multiplies capacity by `factor`, kind `\'load\'` multiplies load by `factor` (a cache with factor 0.6 removes 40% of the load). Round the new load or capacity with `Math.round`.\n\n' +
      'Return `null` if `appliesTo` does not include the component\'s name; otherwise a new object `{ name, load, capacity, costPerMonth, utilization }` with the lever\'s monthly `cost` added and `utilization = load / capacity` rounded to 2 decimals. Do not mutate the input.',
    fn: 'leverEffect',
    cases: [
      [COMPONENTS[1], LEVERS[2]],
      [COMPONENTS[1], LEVERS[3]],
      [COMPONENTS[0], LEVERS[1]],
      [COMPONENTS[0], LEVERS[2]],
    ].map((args) => ({ args, expect: leverEffect(...args) })),
    starter: S('leverEffect(component, lever)'),
    solution: sol([leverEffect]),
    hints: ['Only one of load or capacity changes, depending on `kind`.'],
    explanation: 'A query cache and read replicas both bring the database from 60% to 30%, but the cache costs 800 a month and the replicas 3,000. Expressing every lever as "what it does to utilization, and what it costs" is what lets you choose between them out loud.',
    skills: ['scalability', 'cost-modeling'],
    reviewOf: ref(M, 'growth-stages', 'scaling-plan'),
  }), 'leverEffect', leverEffect, [[COMPONENTS[1], LEVERS[2]], [COMPONENTS[0], LEVERS[0]]]),
  fnEx({
    slug: 'delta-for',
    title: 'What changes, what stays',
    prompt:
      'Export `deltaFor(design, followUp, rules)`. `design.components` is `[{ name, kind }]`. `rules[followUp]` maps a component kind to the change that follow-up forces; the key `\'*\'` is the change for every kind not listed.\n\n' +
      'Return `{ changes, unchanged }`: `changes` is `[{ component, change }]` and `unchanged` lists names, both in design order. If `rules` has no entry for `followUp`, return `null` (the cue to ask a clarifying question).',
    fn: 'deltaFor',
    cases: [[DESIGN, '10x-reads', RULES], [DESIGN, 'region-loss', RULES], [DESIGN, 'gdpr-delete', RULES], [DESIGN, 'cost-cut', RULES]].map((args) => ({ args, expect: deltaFor(...args) })),
    starter: S('deltaFor(design, followUp, rules)'),
    solution: sol([deltaFor]),
    hints: ['Look up the kind first, then fall back to `\'*\'`.'],
    explanation: 'A good follow-up answer is a **delta**: "for 10x reads, the database, cache and CDN change; the web tier and the email queue stay as they are." Saying what stays is as useful as what changes, because it shows the interviewer you are not redesigning from scratch.',
    skills: ['system-design'],
  }),
  fnEx({
    slug: 'design-lint',
    title: 'Lint your own design before the follow-ups',
    prompt:
      'Export `designLint(design, reqs)` returning an array of messages, in this order:\n\n' +
      '1. For each entity (in order): if `consistency === \'strong\'` and `cacheTtlSec > 0`, `\'<name>: strong-consistency entity served from cache\'`; then if `store === \'cache\'` and `mustNotLose`, `\'<name>: must-not-lose data stored only in a cache\'`.\n' +
      '2. For each endpoint: if `method === \'POST\'`, `clientRetries` is true and there is no `idempotencyKey`, `\'POST <path>: retried create without an idempotency key\'`.\n' +
      '3. If `reqs.survivesRegionLoss` and `design.regions < 2`: `\'design: region-loss requirement but a single region\'`.\n' +
      '4. If `reqs.rpoMinutes` is defined: with no `design.backupEveryMinutes`, `\'design: RPO target but no backups\'`; else if `backupEveryMinutes > rpoMinutes`, `\'design: backups every <b> min cannot meet an RPO of <r> min\'`.',
    fn: 'designLint',
    cases: [
      [LINT_DESIGN, { survivesRegionLoss: true, rpoMinutes: 15 }],
      [LINT_DESIGN, { survivesRegionLoss: false }],
      [{ entities: [], endpoints: [], regions: 2 }, { survivesRegionLoss: true, rpoMinutes: 5 }],
      [{ entities: [{ name: 'x', store: 'postgres', consistency: 'eventual', cacheTtlSec: 60 }], endpoints: [], regions: 2, backupEveryMinutes: 5 }, { survivesRegionLoss: true, rpoMinutes: 15 }],
      [{ entities: [{ name: 'ledger', store: 'postgres', consistency: 'strong', cacheTtlSec: 0 }, { name: 'stock', store: 'postgres', consistency: 'strong', cacheTtlSec: 1 }], endpoints: [], regions: 2, backupEveryMinutes: 15 }, { survivesRegionLoss: true, rpoMinutes: 15 }],
    ].map((args) => ({ args, expect: designLint(...args) })),
    starter: S('designLint(design, reqs)'),
    solution: sol([designLint]),
    hints: ['Push messages in the stated order; each rule is one `if`.', 'Build the messages by string concatenation.'],
    explanation: 'Many follow-ups are really "you forgot X": a cached strongly consistent entity, a retried POST with no idempotency key, a recovery target the backups cannot meet. Running a rule table over your own design before the interviewer does lets you volunteer those fixes. This linter is a toy rule set; a real review checklist is longer.',
    skills: ['architecture-review', 'system-design'],
  }),
  outputEx({
    slug: 'output-pool-math',
    title: 'Connections as the app tier grows',
    code: code`
      const maxConn = 300;
      for (const servers of [4, 12, 32]) {
        const total = servers * 20;
        const verdict = total <= maxConn * 0.8 ? 'ok' : total <= maxConn ? 'tight' : 'refused';
        console.log(servers + ' servers -> ' + total + ' connections: ' + verdict);
      }`,
    hints: ['Each server holds 20 connections; 80% of 300 is 240.'],
    explanation: 'Four servers need 80 connections and 12 need exactly 240, the 80% line, so both are ok. At 32 servers the tier wants 640 connections, more than twice what Postgres accepts. Horizontal scaling moves the bottleneck into the database\'s connection limit.',
  }),
  estimateEx({
    slug: 'est-write-wall',
    title: 'Estimate the write wall at 10x',
    tier: 'core',
    prompt: 'Postgres runs at 30% CPU today, and a quarter of that comes from writes. Replicas and a cache will take the stale-tolerant reads off the primary. **Estimate the primary\'s CPU from writes alone at 10x**, in percent of one primary.',
    unit: '% CPU',
    answer: 75,
    tolerance: { abs: 10 },
    chain: '- Writes today: 30% x 1/4 = 7.5% CPU\n- At 10x: 7.5% x 10 = 75% of one primary\n- Reads leave for replicas and the cache, so the writes are what stays',
    decides: '75% is past the 70% line, so replicas and a cache buy little runway: batch the writes now and start the tenant-partition plan, because sharding takes months to land.',
    skills: ['capacity-estimation', 'scalability'],
  }),
  quiz({
    slug: 'quiz-senior-ten-x',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "We expect 10x traffic next year. What happens?" (One Postgres, a few app servers, 2,000 rps today.) Which answer is the strongest senior answer?',
    options: [
      'App nodes scale out, but 10x of them overflow Postgres connections, so a pooler goes first. DB CPU would hit ~350%, mostly reads, so replicas and a cache take the stale-tolerant reads. Writes stay near 50%, so no sharding yet.',
      'I would split the monolith into services per domain, put Kafka between them, shard Postgres by tenant across two regions, and add a service mesh and autoscaling, so every piece scales on its own and we never revisit this problem again.',
      'The database becomes the bottleneck first, so I would add two read replicas and a Redis cache for the hot pages, and more app servers behind the load balancer. If writes keep growing later, we would shard the database by tenant at some point.',
      'It depends on many factors such as the cloud provider, the team, and the budget, so I would want to load test first and see what breaks, then fix whatever the load test shows us before we make any architecture decisions.',
    ],
    answer: 0,
    hints: ['Look for numbers, a non-obvious first wall, and a deliberate "not yet".'],
    explanation: 'The first answer quantifies, finds the hidden first wall (connections), and deliberately defers sharding with a reason. The third is a passing mid answer: the right moves, but no numbers, no connection wall and no trigger for the shard. The second is over-engineered: nothing at 10x calls for services, Kafka or multi-region. The fourth refuses to reason before testing.',
  }),
  writtenEx({
    slug: 'written-ten-x',
    title: 'Mock answer: what breaks first at 10x?',
    difficulty: 2,
    prompt:
      '**Interviewer:** "Your B2B task app runs on 6 app servers (each 1,000 rps capacity, pool of 25 connections), one Postgres primary (max_connections 400, CPU 40%, 80% of it reads) and a Redis cache with a 70% hit rate. Today is 3,000 rps. Sales says 10x within a year. What breaks first, and what do you do?"\n\n' +
      'Write the answer you would say (8-12 sentences). Give numbers per component, the order of moves with their cost, and what you would not do yet.',
    starter: 'Today per component:\n\nAt 10x:\n\nFirst wall and lever:\n\nNext wall:\n\nNot yet (and trigger):\n',
    solution:
      'Today the app tier runs at 3,000 / 6,000 = 50%, Postgres at 40% CPU, and 6 x 25 = 150 connections of 400. At 30,000 rps the app tier needs about 30,000 / (1,000 x 0.7) = 43 servers, which is just more stateless nodes. But 43 x 25 = 1,075 connections is far over 400, so the first wall is connections: I would add a transaction-mode pooler (PgBouncer-style) and cut per-server pools, a cheap change measured in days. Postgres CPU would go to about 400%; reads are 80% of it, so I would move stale-tolerant reads (task lists, dashboards) to two read replicas and raise the cache hit rate by caching the project summary, which together should bring the primary back near 40-50%. Read-after-write paths (the task you just edited) stay on the primary. Writes are 20% of the 40% CPU, about 8%, so about 80% of the primary at 10x, so the next wall is write capacity; I would first batch the activity-feed inserts and move notification sends to a queue. I would not shard yet or split services; I would set a trigger on primary write utilization above 60% and start a tenant-partition plan when the capacity runway says the lead time is about to run out. Cost: a pooler and two replicas roughly double the database bill, which I would state to the interviewer.',
    rubric: rubric([
      ['mid-numbers', 'Mid bar: states today\'s utilization per component and multiplies it to 10x with actual numbers.'],
      ['mid-first-wall', 'Mid bar: identifies a concrete first wall (connections or DB CPU) rather than "the database".'],
      ['mid-lever', 'Mid bar: proposes a specific lever for that wall and keeps read-your-writes reads on the primary.'],
      ['mid-next-wall', 'Mid bar: names what saturates next after the first fix.'],
      ['senior-not-yet', 'Senior bar: says what it would deliberately not do yet and the trigger metric that would change that.'],
      ['senior-cost', 'Senior bar: states the cost of the proposed levers and orders moves by cost and lead time.'],
    ]),
    hints: ['Connections, CPU split by reads and writes, then the deferred move.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The strongest answers find the non-obvious wall (connections from horizontal scaling) and close with a deliberate "not yet" tied to a measurable trigger.',
    skills: ['scalability', 'capacity-estimation'],
    reviewOf: ref(M, 'growth-stages', 'written-hundred-x'),
  }),
  writtenEx({
    slug: 'written-hundred-x',
    title: 'Senior follow-up: 100x in 18 months',
    prompt:
      '**Interviewer:** "Fine for 10x. Now the CEO says 100x in 18 months. Same app: one Postgres primary at 40% CPU today, writes 20% of its load, the largest tenant is 8% of traffic. What is your plan?"\n\n' +
      'Write the plan you would present (10-14 sentences): phases with triggers, what changes in the data layer, how long the slow parts take, how you protect the business during the change, and what you are betting will NOT be needed.',
    starter: 'Where 100x breaks:\n\nPhase 1 (now):\n\nPhase 2 (trigger):\n\nPhase 3 (trigger):\n\nLead time and risk:\n\nNot needed:\n',
    solution:
      'At 100x, writes alone are 20% of today\'s 40% CPU (8%) times 100, about eight primaries\' worth, so no amount of replicas or caching saves the single-primary design: the data layer must be partitioned, and that is the long pole. Phase 1, now: the 10x work (pooler, replicas, cache, queues for side effects) plus making every query tenant-scoped and adding tenant_id to every table and key, because a partition by tenant is impossible while cross-tenant joins exist. Phase 2, triggered when primary write utilization passes about 50%: introduce a routing layer that maps tenant to database, start with two shards, and move tenants in batches using copy, catch-up and a short freeze per tenant. Because building, testing and migrating a sharded layer takes four to six months, the runway calculation (course 58\'s startBy math) says this work must start within the first quarter, not when the primary is at 90%. Phase 3, triggered by blast radius (one shard failure hitting too many customers) or the largest tenants approaching a shard\'s capacity: group shards into cells with their own app tier and queues, and put the 8% tenant in its own cell. I would protect the business with per-tenant rate limits during migrations, dashboards per shard, and a rollback path for each tenant move until the old copy is retired. The cost roughly scales with shards, but unit cost per request should fall because we can use smaller instances. I am betting we will NOT need multi-region active-active, a NoSQL rewrite, or microservices to hit 100x; a tenant-partitioned Postgres with cells handles B2B workloads like this, and I would revisit only if a single tenant outgrew a shard. The main risk is the migration itself, so each phase ends with a measurable exit criterion before the next starts.',
    rubric: rubric([
      ['mid-write-wall', 'Mid bar: shows with a number that writes exceed one primary at 100x, so partitioning is needed.'],
      ['mid-partition-key', 'Mid bar: chooses a partition key (tenant) and names the prerequisite of tenant-scoping every query.'],
      ['mid-phases', 'Mid bar: presents phases in order rather than a single big-bang change.'],
      ['senior-lead-time', 'Senior bar: argues from lead time versus runway that the partition work starts early, citing a trigger.'],
      ['senior-protect', 'Senior bar: explains how the business is protected during migration (per-tenant limits, rollback, exit criteria).'],
      ['senior-not-needed', 'Senior bar: states explicitly what it is betting will not be needed and when it would revisit that.'],
    ]),
    hints: ['Find the write wall first; then ask what has the longest lead time.', 'Cells answer blast radius, not throughput.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior signals are planning from lead time instead of current pain, protecting the business during the change, and naming the expensive things you are choosing not to build.',
    skills: ['senior-signals', 'partitioning'],
  }),
  withFrozen(fnEx({
    slug: 'scaling-plan',
    title: 'Challenge: a month-by-month scaling plan',
    difficulty: 3,
    prompt:
      'Export `scalingPlan(components, levers, monthlyGrowth, months)`. Components are `{ name, load, capacity, costPerMonth }`; levers are as in `leverEffect` (`{ name, kind, factor, cost, appliesTo }`). Utilization is `load / capacity`.\n\n' +
      'For each month `m` from 1 to `months`:\n' +
      '1. Every load grows: `load = Math.round(load * (1 + monthlyGrowth))`.\n' +
      '2. Repeat: pick the component with the highest utilization above **0.7** (ties by name), skipping components blocked this month. Among levers that apply to it and have **not yet been used on that component**, take the cheapest (ties by lever name) and apply it (capacity or load times `factor`, `Math.round`). Record `{ month, component, lever, before, after }` with utilizations rounded to 2 decimals and add the lever\'s cost to `totalCost`.\n' +
      '3. If the hot component has no lever left, push `{ month, component }` to `unresolved`, block it for the rest of this month, and continue with the others.\n\n' +
      'Return `{ plan, totalCost, unresolved }`. Do not mutate the inputs.',
    fn: 'scalingPlan',
    cases: [
      [COMPONENTS, LEVERS, 0.15, 12],
      [COMPONENTS, LEVERS, 0, 3],
      [[{ name: 'db', load: 900, capacity: 1000, costPerMonth: 100 }], [{ name: 'cache', kind: 'load', factor: 0.5, cost: 50, appliesTo: ['db'] }], 0.3, 4],
      [[{ name: 'db', load: 700, capacity: 1000, costPerMonth: 100 }], [{ name: 'cache', kind: 'load', factor: 0.5, cost: 50, appliesTo: ['db'] }], 0, 2],
    ].map((args) => ({ args, expect: scalingPlan(...args) })),
    starter: S('scalingPlan(components, levers, monthlyGrowth, months)'),
    solution: sol([scalingPlan]),
    hints: [
      'Copy the components first so you can update loads and capacities freely.',
      'Keep a set of `component|lever` pairs already used, and a per-month set of blocked components.',
      'The inner loop ends when no unblocked component is above 0.7.',
    ],
    explanation: 'Course 54 found one bottleneck in one snapshot; this plan applies the cheapest lever whenever growth pushes a component past 70%, month after month. The output is the dated plan you would present ("month 3: query cache on the database, month 5: more app nodes..."), plus the months where you run out of cheap levers, which is exactly where the architecture must change.',
    skills: ['scalability', 'cost-modeling'],
  }), 'scalingPlan', scalingPlan, [[COMPONENTS, LEVERS, 0.15, 6]]),
  writtenEx({
    slug: 'explain-first-wall',
    title: 'Explain it back: the first wall',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why does an answer to "What happens at 10x?" start by restating today\'s numbers per component, and what do you say right after the first fix?',
    solution: 'Without today\'s load and capacity per component there is nothing to multiply, so the first wall would be a guess; with them, 10x shows which part crosses about 70% first, often connections rather than CPU. After the cheapest fix I name the next wall and the step I am not taking yet, with its trigger.',
    rubric: rubric([
      ['why', 'Gives the why: the first wall is found by multiplying stated numbers per component, not guessed.'],
      ['next-wall', 'Names the next wall after the cheapest fix.'],
      ['not-yet', 'Says what it would not do yet and the metric that would trigger it.'],
    ]),
    hints: ['Measure, first wall, cheapest lever, next wall, not yet.'],
    explanation: 'The structure is what keeps a 10x answer from becoming a list of technologies: numbers first, then the order of moves, then the deliberate "not yet".',
    skills: ['scalability'],
  }),
]);

// ---------- Lesson 2: the whale tenant ----------

const SHARDS = [
  { id: 's1', tenants: [{ tenant: 'acme', load: 50 }, { tenant: 'bolt', load: 30 }, { tenant: 'cora', load: 25 }] },
  { id: 's2', tenants: [{ tenant: 'dyn', load: 20 }, { tenant: 'eon', load: 10 }] },
  { id: 's3', tenants: [{ tenant: 'fizz', load: 40 }, { tenant: 'gale', load: 15 }] },
];

const MOVE_PRELUDE =
  "process.removeAllListeners('warning'); const { DatabaseSync } = await import('node:sqlite');" +
  " const SQL = 'CREATE TABLE notes (id INTEGER PRIMARY KEY, tenant TEXT NOT NULL, body TEXT NOT NULL)';" +
  " const src = new DatabaseSync(':memory:'); const dst = new DatabaseSync(':memory:'); src.exec(SQL); dst.exec(SQL);" +
  " const rows = (db, tenant) => JSON.parse(JSON.stringify(db.prepare('SELECT id, body FROM notes WHERE tenant = ? ORDER BY id').all(tenant)));" +
  " const put = (db, id, tenant, body) => db.prepare('INSERT INTO notes VALUES (?, ?, ?)').run(id, tenant, body);";

const whale = lesson('whale-tenant', '"What about your biggest customer?" The whale tenant', `
## Follow-up #2: "One customer is 40% of traffic. Now what?"

Multi-tenant SaaS designs get this follow-up constantly. The answer structure:

1. **Detect**: show how you would know (per-tenant usage share, not just totals).
2. **Protect the neighbors today**: per-tenant rate limits and concurrency caps so the whale cannot starve everyone else (course 31 taught quotas and noisy-neighbor detection; cite it, do not rebuild it).
3. **Place**: move the whale to a dedicated shard or cell, or rebalance the others around it. Course 58 owns tenant bin-packing (\`placeTenants\`) and the pool / bridge / silo tenancy tiers.
4. **Move it live**: copy, catch up from a change log, a short write freeze, flip. Quantify each phase.
5. **Contract**: the whale often pays for isolation; say that a dedicated tier is a product decision too.

**Recap.** Per-tenant quotas and concurrency caps keep one tenant's load from becoming everyone's outage ([authorization and quotas](/lesson/system-design-crud/multi-tenancy/authz-quotas)). A provider's rate limit belongs to the API key, so every process and every tenant behind that key shares it ([rate limits](/lesson/api-integrations/limits-pagination/rate-limits)). The first two items retrieve both; this lesson adds placement and the live move.

### Worked example: is the catch-up going to converge?

\`\`\`js
function movePlan(tenantGb, copyMbps, changeMbps) {
  const copySec = (tenantGb * 8000) / copyMbps;       // 1: GB -> megabits, then seconds
  const backlogMb = changeMbps * copySec;             // 2: changes piling up during the copy
  const converges = changeMbps < copyMbps;            // 3: can we apply faster than they arrive?
  const catchUpSec = converges ? backlogMb / (copyMbps - changeMbps) : null;  // 4
  return { copyMin: copySec / 60, converges, catchUpMin: catchUpSec && catchUpSec / 60 };
}
\`\`\`

Line 1: a 500 GB tenant at 800 Mbps takes 5,000 seconds (about 83 minutes) to copy. Line 2: if it writes 40 Mbps of changes meanwhile, 200,000 Mb (25 GB) of backlog builds up. Line 3 is the crux: the copier must apply changes faster than they arrive, or the move never finishes. Line 4 is the closed form: each second we close the gap by \`copyMbps - changeMbps\`, so about 4.4 minutes of catch-up. Then you freeze writes only for the last few seconds of lag and flip.

### Mid vs senior

| a mid answer says... | a senior answer adds... |
|---|---|
| "Cap the big customer's concurrency so neighbours recover." | Per-tenant limits *and* a placement change, with numbers on share. |
| "Copy them to their own database, then switch routing." | The live-move phases and how long each takes, with a convergence check. |
| "Pause their writes while we switch over." | A write freeze bounded to seconds, with the lag threshold to start it. |
| Treats the whale as a pure tech problem. | Mentions the commercial side: dedicated tiers are priced and contracted. |

### Common mistakes

- Looking only at totals, so the whale is invisible until an outage.
- Moving the whale without a convergence check (changes arrive faster than you can apply them).
- Copying without capturing changes made during the copy, so rows updated mid-copy are stale at the destination.
- Freezing writes for the whole copy instead of the last bit of lag.

The live move below runs on **real SQLite** (two in-memory databases); the "shards" around it are a simulation.
`, [
  retrieve('system-design-crud/multi-tenancy/noisy-neighbours', quiz({
    slug: 'quiz-protect-first',
    prompt: 'Interviewer: "One tenant is suddenly 40% of traffic and others are timing out." What do you do in the first hour?',
    options: [
      'Apply per-tenant rate limits or concurrency caps so the other tenants recover, then plan placement',
      'Start a live migration of that tenant to its own dedicated shard right away, so it stops sharing capacity',
      'Shard the whole database by tenant',
      'Ask the tenant to throttle their own import job and spread it across the day until we can add capacity',
    ],
    answer: 0,
    hints: ['What helps the other customers within minutes?'],
    explanation: 'Protection comes first because it works in minutes; a move takes hours or days and is risky under load. Per-tenant limits (course 31) contain the damage while you plan the placement change. Asking the tenant to change their job is reasonable later, but it depends on them and does nothing for the neighbours this hour.',
  })),
  retrieve('api-integrations/limits-pagination/limit-is-shared', quiz({
    slug: 'retrieve-shared-provider-limit',
    title: 'Retrieve: one key, one limit',
    tier: 'core',
    prompt: 'Your platform syncs every tenant\'s invoices to an accounting provider with one API key limited to 100 requests per second. Acme starts a full re-sync of 2M invoices, and every other tenant\'s sync starts failing with 429s. What fixes it?',
    options: [
      'Give each worker process its own local limiter set to 100 requests per second, matching the provider',
      'Pace all workers with one shared token bucket for the key, with a fair per-tenant share of it',
      'Let each worker retry its 429s right away until the call succeeds, so no tenant\'s sync is dropped',
      'Move Acme to a dedicated database shard so its sync no longer competes with the other tenants',
    ],
    answer: 1,
    hints: ['Whose limit is it: the process\'s, the tenant\'s or the key\'s?'],
    explanation: 'The limit belongs to the key, so every process sharing it must draw from one budget, and a per-tenant share stops the whale from spending all of it. Per-process limiters multiply (ten workers send 1,000 a second), instant retries make the 429 storm worse, and a database move does not change the provider\'s quota.',
    skills: ['rate-limiting'],
  })),
  flashcard({
    slug: 'card-live-move',
    front: 'What are the four phases of moving a tenant to another shard without downtime?',
    back: '**Copy** existing rows, **catch up** by replaying changes captured since the copy began, a short **write freeze** to drain the last lag, then **flip** routing to the new shard (and keep the old copy until you are sure).',
    explanation: 'The freeze lasts seconds, not the whole copy, because catch-up has already closed most of the gap.',
  }),
  stepsEx({
    slug: 'worked-whale',
    title: 'Answering "your biggest customer"',
    prompt: 'Interviewer: "Acme is now 40% of all requests on shard 1. Other tenants on shard 1 see p99 latency doubling. Walk me through it."',
    steps: [
      { text: 'Detect: per-tenant request share on shard 1 shows Acme at 40% of the fleet and about 70% of shard 1.',
        question: 'What is the first action?', options: ['Cap Acme\'s concurrency on shard 1 so neighbors recover', 'Delete Acme\'s old data', 'Add a CDN in front of the API so repeated reads are served at the edge'], answer: 0 },
      { text: 'A per-tenant concurrency cap (say 40 in-flight queries) brings neighbors back within minutes. Acme sees some 429s, so you tell the account team. That buys time.',
        question: 'Acme is 500 GB, writes about 40 Mbps of changes, and the copier does 800 Mbps. Does a live move converge?', options: ['Yes: changes arrive slower than they can be applied', 'No: 40 Mbps is too much', 'It cannot be known'], answer: 0 },
      { text: 'Copy takes 500 x 8,000 / 800 = 5,000 s (83 min); the backlog is 40 x 5,000 = 200,000 Mb; catch-up runs at 800 - 40 = 760 Mbps, so about 263 s. It converges.',
        question: 'When do you start the write freeze?', options: ['When the remaining lag can be applied within the freeze budget, e.g. a few seconds', 'Before starting the copy, so that no write can land on the old shard during the whole move', 'Never; just flip'], answer: 0 },
      { text: 'You freeze writes for Acme only when the lag is small enough to drain within, say, 5 seconds, apply it, flip routing, and unfreeze. Writes during the freeze get a retryable error. Senior extension: "Acme now lives on its own shard, which is a dedicated tier; that should be priced in their contract, and the shard map makes the next whale a routine move."' },
    ],
    hints: ['Protect, quantify, then move.'],
    explanation: 'The answer protects the neighbors immediately, proves the move can finish with numbers, keeps the freeze to seconds, and closes with the commercial angle. That sequence is the reusable structure for any "biggest customer" follow-up.',
    skills: ['partitioning', 'fault-isolation'],
  }),
  fnEx({
    slug: 'whales',
    title: 'Find the whales',
    prompt:
      'Export `whales(usage, sharePct)`. `usage` is `[{ tenant, units }]`. A tenant is a whale when `units / total * 100 >= sharePct`. Return `[{ tenant, sharePct }]` for the whales, largest first (ties by tenant name), with their share rounded to 1 decimal. Return `[]` when the total is 0.',
    fn: 'whales',
    cases: [
      [[{ tenant: 'acme', units: 400 }, { tenant: 'bolt', units: 150 }, { tenant: 'cora', units: 150 }, { tenant: 'dyn', units: 300 }], 15],
      [[{ tenant: 'a', units: 1 }, { tenant: 'b', units: 1 }, { tenant: 'c', units: 1 }], 30],
      [[{ tenant: 'a', units: 97 }, { tenant: 'b', units: 3 }], 50],
      [[{ tenant: 'z', units: 0 }], 10],
    ].map((args) => ({ args, expect: whales(...args) })),
    starter: S('whales(usage, sharePct)'),
    solution: sol([whales]),
    hints: ['Filter with the raw share; round only for the output.'],
    explanation: 'Share of the total is what matters, not raw units. Three equal tenants each have 33.3%, so all of them clear a 30% bar. Filtering on the rounded share instead of the raw one can flip a tenant right at the boundary.',
    skills: ['data-transformation'],
  }),
  withFrozen(fnEx({
    slug: 'rebalance',
    title: 'Rebalance shards with a stated greedy rule',
    tier: 'core',
    prompt:
      'Export `rebalance(shards, cap)`. `shards` is `[{ id, tenants: [{ tenant, load, pinned? }] }]`. Repeat:\n\n' +
      '1. Pick the most loaded shard whose load is over `cap` (ties by id). If none, stop with `ok: true`.\n' +
      '2. The target is the least loaded **other** shard (ties by id).\n' +
      '3. Move the largest non-pinned tenant of the over-cap shard whose load fits on the target (`target load + tenant load <= cap`); ties by tenant name. Record `{ tenant, from, to }`.\n' +
      '4. If no tenant fits, stop with `ok: false` and `stuck` set to that shard\'s id.\n\n' +
      'Return `{ ok, moves, stuck, loads }` where `stuck` is `null` when ok and `loads` maps each shard id to its final load (in input order). Do not mutate the input. All loads are positive.',
    fn: 'rebalance',
    cases: [
      [SHARDS, 80],
      [SHARDS, 60],
      [[{ id: 'a', tenants: [{ tenant: 'whale', load: 90, pinned: true }, { tenant: 'tiny', load: 5 }] }, { id: 'b', tenants: [{ tenant: 'mid', load: 70 }] }], 80],
      [[{ id: 'a', tenants: [{ tenant: 'x', load: 60 }, { tenant: 'y', load: 60 }] }, { id: 'b', tenants: [{ tenant: 'z', load: 60 }] }], 100],
    ].map((args) => ({ args, expect: rebalance(...args) })),
    starter: S('rebalance(shards, cap)'),
    solution: sol([rebalance]),
    hints: ['Recompute loads after every move.', 'If the least loaded shard cannot take a tenant, no shard can.'],
    explanation: 'Finding the true minimum number of moves is a search problem; in an interview you state a **greedy rule** and its tie-breaks instead, then say its limits. A pinned whale never moves, because it gets a dedicated cell through a live move instead, and the third case shows the rule getting stuck when only the pinned tenant could fix the shard. Course 58 owns the initial placement; this drill handles drift after it.',
    skills: ['partitioning'],
  }), 'rebalance', rebalance, [[SHARDS, 80], [SHARDS, 60]]),
  fnEx({
    slug: 'move-plan',
    title: 'Will the live move converge?',
    prompt:
      'Export `movePlan(tenantGb, copyMbps, changeMbps)`. Use 1 GB = 8,000 megabits. Copy time is `tenantGb * 8000 / copyMbps` seconds; the backlog that builds meanwhile is `changeMbps * copySeconds` megabits. Catch-up converges only when `changeMbps < copyMbps`, and then takes `backlog / (copyMbps - changeMbps)` seconds.\n\n' +
      'Return `{ copyMin, backlogGb, converges, catchUpMin }` with minutes and GB rounded to 1 decimal; `catchUpMin` is `null` when it does not converge.',
    fn: 'movePlan',
    cases: [[500, 800, 40], [50, 400, 100], [200, 400, 400], [1000, 2000, 1500]].map((args) => ({ args, expect: movePlan(...args) })),
    starter: S('movePlan(tenantGb, copyMbps, changeMbps)'),
    solution: sol([movePlan]),
    hints: ['Each second of catch-up closes the gap by `copyMbps - changeMbps`.'],
    explanation: 'The convergence check is the senior detail in a live move: if the tenant changes data as fast as you can copy, catch-up never ends, and you must throttle the tenant, copy faster, or move in pieces. In the last case catch-up converges but takes three times as long as the copy, which is worth saying out loud.',
    skills: ['capacity-estimation'],
    reviewOf: ref(M, 'whale-tenant', 'live-move'),
  }),
  fnEx({
    slug: 'freeze-window',
    title: 'How long is the write freeze?',
    prompt:
      'Export `freezeWindowMs(lagEvents, applyPerSec, flipMs, budgetMs)`. During the freeze you apply the remaining `lagEvents` at `applyPerSec`, then spend `flipMs` switching routing. Return `{ freezeMs, withinBudget, maxLagAtFreeze }`:\n\n' +
      '- `freezeMs = Math.ceil(lagEvents / applyPerSec * 1000) + flipMs`;\n' +
      '- `withinBudget = freezeMs <= budgetMs`;\n' +
      '- `maxLagAtFreeze` is the largest lag you could start the freeze with and still fit the budget: `Math.floor((budgetMs - flipMs) / 1000 * applyPerSec)`, at least 0.',
    fn: 'freezeWindowMs',
    cases: [[1200, 2000, 300, 2000], [9000, 2000, 300, 2000], [0, 500, 250, 1000], [100, 1000, 3000, 2000], [1700, 1000, 300, 2000]].map((args) => ({ args, expect: freezeWindowMs(...args) })),
    starter: S('freezeWindowMs(lagEvents, applyPerSec, flipMs, budgetMs)'),
    solution: sol([freezeWindowMs]),
    hints: ['Convert seconds to milliseconds before adding the flip time.'],
    explanation: '`maxLagAtFreeze` turns the budget into an operational rule: "keep catching up, and start the freeze only when the lag is under 3,400 events." The last case shows a flip slower than the whole budget: no lag is small enough, so you must speed up the flip itself.',
    skills: ['reliability'],
  }),
  outputEx({
    slug: 'output-move-timeline',
    title: 'A move timeline',
    code: code`
      const copySec = 300 * 8000 / 1000;
      const backlogMb = 50 * copySec;
      const catchUpSec = backlogMb / (1000 - 50);
      console.log('copy ' + Math.round(copySec / 60) + ' min');
      console.log('backlog ' + backlogMb / 8000 + ' GB');
      console.log('catch-up ' + Math.round(catchUpSec) + ' s');
      console.log('converges ' + (50 < 1000));`,
    hints: ['300 GB is 2,400,000 megabits.'],
    explanation: 'Copying 300 GB at 1,000 Mbps takes 2,400 s, which prints as 40 min. At 50 Mbps of changes the backlog is 120,000 Mb, which is 15 GB, and catch-up closes it at 950 Mbps in about 126 seconds. The change rate is far below the copy rate, so it converges.',
  }),
  parsonsEx({
    slug: 'parsons-whales',
    title: 'Whales by share',
    prompt: 'Arrange the lines into `whaleNames(usage, sharePct)`, returning the names of tenants at or above `sharePct` percent of the total, largest first.',
    lines: [
      'function whaleNames(usage, sharePct) {',
      '  const total = usage.reduce((s, u) => s + u.units, 0);',
      '  const big = usage.filter((u) => (u.units / total) * 100 >= sharePct);',
      '  big.sort((a, b) => b.units - a.units);',
      '  return big.map((u) => u.tenant);',
      '}',
    ],
    distractors: ['  const big = usage.filter((u) => u.units >= sharePct);'],
    hints: ['The total must exist before any share can be computed.'],
    explanation: 'The total comes first, the filter uses each tenant\'s share of it, then sorting and mapping to names. The distractor compares raw units with a percentage, which only works by accident when the total happens to be 100.',
  }),
  spotEx({
    slug: 'spot-converges',
    title: 'A move that never ends',
    prompt: '`movePlan(200, 400, 400)` reports `converges: true` and `catchUpSec: Infinity`. The migration team schedules a move that can never finish. Click the buggy line.',
    code: code`
      function movePlan(tenantGb, copyMbps, changeMbps) {
        const copySec = (tenantGb * 8000) / copyMbps;
        const backlogMb = changeMbps * copySec;
        const converges = changeMbps <= copyMbps;
        const catchUpSec = converges ? backlogMb / (copyMbps - changeMbps) : null;
        return { copySec, converges, catchUpSec };
      }`,
    bugLines: [4],
    hints: ['What happens when changes arrive exactly as fast as you apply them?'],
    explanation: 'Line 4 uses `<=`, so equal rates count as converging. With equal rates the gap never shrinks, and line 5 divides by zero. Catch-up converges only when the change rate is strictly below the apply rate.',
    skills: ['debugging'],
  }),
  quiz({
    slug: 'quiz-senior-whale',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "Your largest customer wants their own database. How do you move them?" Which answer is the strongest senior answer?',
    options: [
      'Cap their concurrency first. Then copy rows, replay changes captured since the copy began, and freeze writes only when the lag drains in seconds, then flip. 500 GB at 800 Mbps copies in ~83 minutes.',
      'Build a new multi-region active-active cluster for them with a custom replication layer, then run both systems in parallel for a quarter so we can compare every query result before we let them use it.',
      'Schedule a maintenance window on a weekend, take their part of the database offline, dump and restore it into a new database, and then point their account at the new connection string.',
      'Use the database\'s built-in replication to make a copy of their data, and once the copy has caught up and the row counts match, update the routing table so all of their requests go to the new database.',
    ],
    answer: 0,
    hints: ['Look for protection now, a convergence check, and a bounded freeze.'],
    explanation: 'The first answer protects neighbors, quantifies the copy, checks convergence, and bounds the freeze to seconds. The weekend dump works but costs hours of downtime for the biggest customer. The replication answer is a passing mid answer: it catches up and checks counts, but never protects the neighbours first, never checks that catch-up converges, and never says what happens to writes during the switch. The multi-region build is over-engineered for a tenant move.',
  }),
  writtenEx({
    slug: 'written-whale-week',
    title: 'Mock answer: the whale this week',
    difficulty: 2,
    tier: 'core',
    prompt:
      '**Interviewer:** "Usage dashboards show one tenant went from 10% to 40% of all API calls in a month, all on shard 2. Shard 2 p99 latency is up 3x for everyone. What do you do this week, and what next month?"\n\n' +
      'Write your answer (6-10 sentences). Separate the immediate protection from the structural fix, and give at least two numbers.',
    starter: 'This week:\n\nNext month:\n\nNumbers:\n\nWhat I tell the customer:\n',
    solution:
      'This week I protect the other tenants on shard 2: I add a per-tenant concurrency cap for this customer (for example 50 in-flight queries) and a per-tenant rate limit on the hottest endpoint, which should bring neighbor p99 back within minutes, and I tell their account team they may see 429s with Retry-After. I also check whether the growth is legitimate usage or a bug on their side, like a sync loop, because a misbehaving integration is a five-minute fix compared with a migration. Next month, if the usage is real, I move them to a dedicated shard. At 400 GB, a copy rate of 800 Mbps takes about 67 minutes, and with roughly 30 Mbps of changes the catch-up converges in a few minutes, so the write freeze can be kept under 5 seconds. Shard 2 drops from about 70% utilization to under 30%, and the remaining tenants can be rebalanced if needed. I would tell the customer the dedicated tier is now part of their plan, because isolation has a real cost.',
    rubric: rubric([
      ['mid-protect', 'Mid bar: applies per-tenant limits immediately so neighbors recover, before any migration.'],
      ['mid-structural', 'Mid bar: proposes a structural fix (dedicated shard or cell) as a separate, later step.'],
      ['mid-numbers', 'Mid bar: gives at least two numbers (copy time, utilization, freeze length).'],
      ['senior-root-cause', 'Senior bar: checks whether the spike is legitimate usage or a client bug before moving data.'],
      ['senior-commercial', 'Senior bar: names the customer-facing side (429s, dedicated tier pricing).'],
    ]),
    hints: ['Minutes-scale fixes first, days-scale fixes second.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Separating "protect now" from "move later" is the core of the whale answer.',
    skills: ['partitioning', 'rate-limiting'],
    reviewOf: ref(M, 'whale-tenant', 'written-dedicated-move'),
  }),
  writtenEx({
    slug: 'written-dedicated-move',
    title: 'Senior follow-up: the zero-downtime tenant move',
    prompt:
      '**Interviewer:** "Good. Now walk me through actually moving that tenant to its own database with no downtime. What can go wrong, and how do you know it worked?"\n\n' +
      'Write the walkthrough (10-14 sentences): phases, what happens to writes in each phase, the convergence and freeze math, verification before and after the flip, and the rollback plan.',
    starter: 'Phases:\n\nWrites during each phase:\n\nConvergence and freeze:\n\nVerification:\n\nRollback:\n',
    solution:
      'I would run the move in four phases. First, start capturing every change for the tenant (from the outbox or the database change stream) before the copy begins, so nothing written during the copy is lost. Second, copy the tenant\'s rows in id order in batches with a cursor, throttled so the source shard stays under its latency SLO; writes keep going to the old shard and are logged. Third, replay the captured changes onto the new database repeatedly; this converges only if the change rate is below the apply rate, so I check that first (400 GB at 800 Mbps is about 67 minutes of copy, and 30 Mbps of changes leaves a few minutes of catch-up). Fourth, when the remaining lag can drain within the freeze budget, say under 5 seconds, I freeze the tenant\'s writes (requests get a retryable 503), apply the last changes, flip the routing entry for that tenant, and unfreeze. Before the flip I compare row counts and per-range checksums between source and destination for that tenant; after the flip I watch error rates and run the same comparison against the frozen snapshot. What can go wrong: a write that bypasses the change capture (a cron job writing directly to the table), a missed delete, or a cache still pointing at the old shard, so I evict the tenant\'s cache keys at the flip. For rollback I keep the old copy and, for a few days, replicate changes from the new database back to the old one, so flipping back is another short freeze rather than a reverse migration. Only after the rollback window do I delete the tenant from the old shard. I would rehearse this on a staging copy of a mid-size tenant first, and record the timings so the next whale move is a routine runbook.',
    rubric: rubric([
      ['mid-phases', 'Mid bar: names copy, catch-up from captured changes, freeze, and flip in the right order.'],
      ['mid-writes', 'Mid bar: says where writes go in each phase and that capture starts before the copy.'],
      ['mid-freeze', 'Mid bar: keeps the freeze short by starting it only when the lag is small.'],
      ['senior-verify', 'Senior bar: verifies with counts or checksums before and after the flip, not just "it looks complete".'],
      ['senior-failure-modes', 'Senior bar: names concrete ways it can go wrong (bypassing writers, deletes, caches).'],
      ['senior-rollback', 'Senior bar: keeps a rollback path (reverse sync, old copy retained) with a defined window.'],
    ]),
    hints: ['Capture first, copy second.', 'How would you flip back on day two?'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior signals are verification with evidence, naming specific failure modes, and a rollback that does not require another full migration. Course 60 goes deeper on cross-store moves and reverse sync; this answer is the interview-sized version.',
    skills: ['senior-signals', 'partitioning'],
  }),
  writtenEx({
    slug: 'explain-protect-then-place',
    title: 'Explain it back: protect, then place',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: one tenant is 40% of a shard and its neighbours time out. Why do per-tenant limits come before moving the tenant, and what makes the move itself safe?',
    solution: 'Limits work in minutes and protect every other tenant now, while a move takes hours and is risky under load, so protection comes first and buys time. The move is safe only if catch-up converges, meaning changes arrive slower than they are applied, and the write freeze starts once the last lag drains in seconds.',
    rubric: rubric([
      ['why', 'Gives the why: limits act in minutes, a move takes hours and is risky under load.'],
      ['converge', 'Checks that catch-up converges (change rate below apply rate).'],
      ['freeze', 'Keeps the write freeze to the last seconds of lag.'],
    ]),
    hints: ['Minutes-scale protection, then a move you have proved will finish.'],
    explanation: 'Containment and placement are different tools on different clocks; saying both, in that order, is the whale answer.',
    skills: ['partitioning', 'rate-limiting'],
  }),
  codeEx({
    slug: 'live-move',
    title: 'Challenge: a live tenant move on real SQLite',
    difficulty: 3,
    prompt:
      'Export `liveMove(src, dst, tenant, script, batchSize)`. `src` and `dst` are real SQLite databases, each with `notes(id INTEGER PRIMARY KEY, tenant TEXT NOT NULL, body TEXT NOT NULL)`. `dst` may already hold other tenants. Run `script` in order:\n\n' +
      '- `{ op: \'write\', id, body }` / `{ op: \'delete\', id }`: an app write for `tenant`. Before the freeze, apply it to `src` (writes are upserts: `INSERT ... ON CONFLICT(id) DO UPDATE SET body = excluded.body WHERE notes.tenant = excluded.tenant`, so a row of another tenant with the same id is never overwritten) and append it to a change log. During the freeze, reject it: push its `id` to `rejected` and apply nothing. After the flip, apply it to `dst` only.\n' +
      '- `{ op: \'copy\' }`: copy the next `batchSize` rows of `tenant` from `src` to `dst`, ordered by id, after the last copied id (keyset). A short batch means the copy is done.\n' +
      '- `{ op: \'catchup\' }`: apply every logged change not yet applied to `dst`, in order.\n' +
      '- `{ op: \'freeze\' }`: start rejecting writes.\n' +
      '- `{ op: \'flip\' }`: throw an Error mentioning `freeze` if not frozen; otherwise finish the copy, apply the remaining log, and route later writes to `dst`.\n\n' +
      'Return `{ rejected, flipped }`. Only touch rows of `tenant`. After the flip, `dst` must hold exactly the tenant rows `src` held at the freeze, plus later writes.',
    starter: S('liveMove(src, dst, tenant, script, batchSize)'),
    solution: code`
      export function liveMove(src, dst, tenant, script, batchSize) {
        const log = [];
        const rejected = [];
        let applied = 0;
        let cursor = 0;
        let copyDone = false;
        let frozen = false;
        let flipped = false;
        const upsert = (db, id, body) =>
          db.prepare('INSERT INTO notes (id, tenant, body) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET body = excluded.body WHERE notes.tenant = excluded.tenant').run(id, tenant, body);
        const remove = (db, id) => db.prepare('DELETE FROM notes WHERE id = ? AND tenant = ?').run(id, tenant);
        const apply = (db, c) => (c.op === 'write' ? upsert(db, c.id, c.body) : remove(db, c.id));
        const copyBatch = () => {
          const rows = src.prepare('SELECT id, body FROM notes WHERE tenant = ? AND id > ? ORDER BY id LIMIT ?').all(tenant, cursor, batchSize);
          for (const r of rows) upsert(dst, r.id, r.body);
          if (rows.length) cursor = rows[rows.length - 1].id;
          if (rows.length < batchSize) copyDone = true;
        };
        const catchUp = () => {
          for (; applied < log.length; applied++) apply(dst, log[applied]);
        };
        for (const step of script) {
          if (step.op === 'write' || step.op === 'delete') {
            if (flipped) apply(dst, step);
            else if (frozen) rejected.push(step.id);
            else { apply(src, step); log.push(step); }
          } else if (step.op === 'copy') {
            if (!copyDone) copyBatch();
          } else if (step.op === 'catchup') {
            catchUp();
          } else if (step.op === 'freeze') {
            frozen = true;
          } else if (step.op === 'flip') {
            if (!frozen) throw new Error('flip requires a freeze first');
            while (!copyDone) copyBatch();
            catchUp();
            flipped = true;
          }
        }
        return { rejected, flipped };
      }
    `,
    tests: [
      t('writes during the copy reach the destination; freeze rejects; flip routes', `${MOVE_PRELUDE} ${has('liveMove')}
        for (let i = 1; i <= 5; i++) put(src, i, 'acme', 'n' + i);
        put(src, 6, 'other', 'o6'); put(dst, 100, 'zeta', 'z');
        const r = mod.liveMove(src, dst, 'acme', [
          { op: 'copy' },
          { op: 'write', id: 1, body: 'n1-v2' },
          { op: 'write', id: 3, body: 'n3-v2' },
          { op: 'copy' },
          { op: 'delete', id: 2 },
          { op: 'write', id: 8, body: 'n8' },
          { op: 'copy' },
          { op: 'freeze' },
          { op: 'write', id: 4, body: 'during-freeze' },
          { op: 'flip' },
          { op: 'write', id: 9, body: 'after-flip' },
        ], 2);
        assert.deepStrictEqual(JSON.parse(JSON.stringify(r)), { rejected: [4], flipped: true });
        assert.deepStrictEqual(rows(dst, 'acme'), [{ id: 1, body: 'n1-v2' }, { id: 3, body: 'n3-v2' }, { id: 4, body: 'n4' }, { id: 5, body: 'n5' }, { id: 8, body: 'n8' }, { id: 9, body: 'after-flip' }]);
        assert.deepStrictEqual(rows(src, 'acme'), [{ id: 1, body: 'n1-v2' }, { id: 3, body: 'n3-v2' }, { id: 4, body: 'n4' }, { id: 5, body: 'n5' }, { id: 8, body: 'n8' }]);
        assert.deepStrictEqual(rows(dst, 'zeta'), [{ id: 100, body: 'z' }]);
        assert.deepStrictEqual(rows(dst, 'other'), []);`),
      t('each copy batch continues after the last copied id', `${MOVE_PRELUDE} ${has('liveMove')}
        for (let i = 1; i <= 6; i++) put(src, i, 'acme', 'n' + i);
        const r = mod.liveMove(src, dst, 'acme', [{ op: 'copy' }, { op: 'copy' }], 2);
        assert.equal(r.flipped, false);
        assert.deepStrictEqual(rows(dst, 'acme').map((x) => x.id), [1, 2, 3, 4]);`),
      t('flip without a freeze is refused', `${MOVE_PRELUDE} ${has('liveMove')}
        put(src, 1, 'acme', 'a');
        assert.throws(() => mod.liveMove(src, dst, 'acme', [{ op: 'copy' }, { op: 'flip' }], 10), /freeze/);
        const ok = mod.liveMove(src, dst, 'acme', [{ op: 'freeze' }, { op: 'flip' }], 10);
        assert.equal(ok.flipped, true);
        assert.deepStrictEqual(rows(dst, 'acme'), [{ id: 1, body: 'a' }]);`),
      t('mid-move catch-up, repeated updates and late deletes converge to the source', `${MOVE_PRELUDE} ${has('liveMove')}
        for (let i = 1; i <= 7; i++) put(src, i * 10, 'acme', 'v' + i);
        const r = mod.liveMove(src, dst, 'acme', [
          { op: 'copy' }, { op: 'copy' },
          { op: 'write', id: 10, body: 'x1' }, { op: 'catchup' },
          { op: 'write', id: 10, body: 'x2' }, { op: 'delete', id: 30 },
          { op: 'write', id: 70, body: 'x7' }, { op: 'copy' },
          { op: 'write', id: 5, body: 'new-low-id' }, { op: 'catchup' },
          { op: 'delete', id: 10 }, { op: 'freeze' }, { op: 'flip' },
        ], 2);
        assert.deepStrictEqual(r.rejected, []);
        assert.deepStrictEqual(rows(dst, 'acme'), rows(src, 'acme'));
        assert.deepStrictEqual(rows(dst, 'acme').map((x) => x.id), [5, 20, 40, 50, 60, 70]);
        assert.equal(rows(dst, 'acme').find((x) => x.id === 70).body, 'x7');`),
    ],
    hints: [
      'Log every write from the start of the move, not only writes to rows you already copied.',
      'Track how many log entries you have applied, so catch-up never replays an entry twice and never skips one.',
      'The copy cursor is the last copied id; rows with lower ids that change later arrive through the log.',
    ],
    explanation: 'This is the mechanism behind every "move the tenant with no downtime" answer. The copy is a keyset scan, so rows changed behind the cursor would be stale without the change log, and deletes would never propagate. Replaying the full log in order is idempotent, so a row copied after an earlier logged change still ends up with its latest value. The freeze lasts only for the final catch-up, and the destination equals the source at the moment of the freeze.',
    skills: ['partitioning', 'sql-transactions'],
  }),
]);

export default module_(M, 'Scale: 10x and the Biggest Customer', [growth, whale]);
