import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, casesFrom } from './_ae.mjs';

const M = 'smells';

// ---------- solutions (also the build-time references) ----------

const CO_DEPLOY = code`
  export function coDeployPairs(deploys, windowMin, minRatio) {
    const times = new Map();
    for (const d of deploys) {
      if (!times.has(d.service)) times.set(d.service, []);
      times.get(d.service).push(d.at);
    }
    const services = [...times.keys()].sort();
    const near = (list, other) => list.filter((x) => other.some((y) => Math.abs(x - y) <= windowMin)).length;
    const out = [];
    for (let i = 0; i < services.length; i++) {
      for (let j = i + 1; j < services.length; j++) {
        const a = times.get(services[i]);
        const b = times.get(services[j]);
        const ratio = (near(a, b) + near(b, a)) / (a.length + b.length);
        if (ratio >= minRatio) out.push({ pair: [services[i], services[j]], ratio: Math.round(ratio * 100) / 100 });
      }
    }
    const key = (p) => p.pair[0] + ' ' + p.pair[1];
    return out.sort((x, y) => y.ratio - x.ratio || (key(x) < key(y) ? -1 : 1));
  }
`;

const SHARED_WRITERS = code`
  export function sharedTableWriters(accessLog) {
    const writers = new Map();
    for (const a of accessLog) {
      if (a.op !== 'write') continue;
      if (!writers.has(a.table)) writers.set(a.table, new Set());
      writers.get(a.table).add(a.service);
    }
    return [...writers]
      .filter(([, set]) => set.size >= 2)
      .map(([table, set]) => ({ table, writers: [...set].sort() }))
      .sort((x, y) => y.writers.length - x.writers.length || (x.table < y.table ? -1 : 1));
  }
`;

const SYNC_DEPTH = code`
  export function syncDepth(graph, entry) {
    const memo = new Map();
    const onPath = new Set();
    let cycle = false;
    const walk = (n) => {
      if (memo.has(n)) return memo.get(n);
      if (onPath.has(n)) { cycle = true; return [n]; }
      onPath.add(n);
      let best = [n];
      for (const e of graph[n] ?? []) {
        if (e.mode !== 'sync') continue;
        const sub = walk(e.to);
        if (cycle) break;
        if (sub.length + 1 > best.length) best = [n, ...sub];
      }
      onPath.delete(n);
      memo.set(n, best);
      return best;
    };
    const path = walk(entry);
    return cycle ? null : { depth: path.length - 1, path };
  }
`;

const CHATTINESS = code`
  export function chattiness(traces) {
    const edges = new Map();
    for (const tr of traces) {
      const inThis = new Map();
      for (const c of tr.calls) {
        const k = c.from + '->' + c.to;
        inThis.set(k, (inThis.get(k) ?? 0) + 1);
      }
      for (const [k, n] of inThis) {
        const e = edges.get(k) ?? { edge: k, total: 0, maxInOne: 0 };
        e.total += n;
        e.maxInOne = Math.max(e.maxInOne, n);
        edges.set(k, e);
      }
    }
    return [...edges.values()]
      .map((e) => ({ edge: e.edge, perRequest: Math.round((e.total / traces.length) * 100) / 100, maxInOne: e.maxInOne }))
      .sort((a, b) => b.perRequest - a.perRequest || (a.edge < b.edge ? -1 : 1));
  }
`;

const DEPLOYS = [
  { service: 'orders', at: 0 }, { service: 'payments', at: 10 }, { service: 'search', at: 400 },
  { service: 'orders', at: 1440 }, { service: 'payments', at: 1450 }, { service: 'inventory', at: 1460 },
  { service: 'orders', at: 2880 }, { service: 'payments', at: 2870 }, { service: 'search', at: 3500 },
  { service: 'inventory', at: 2900 },
];

const GRAPH = {
  web: [{ to: 'checkout', mode: 'sync' }, { to: 'analytics', mode: 'async' }],
  checkout: [{ to: 'pricing', mode: 'sync' }, { to: 'inventory', mode: 'sync' }, { to: 'email', mode: 'async' }],
  pricing: [{ to: 'tax', mode: 'sync' }],
  inventory: [{ to: 'warehouse', mode: 'sync' }],
  warehouse: [{ to: 'carrier', mode: 'sync' }],
  analytics: [{ to: 'warehouse', mode: 'sync' }],
};

// ---------- Lesson 1: diagnosing a distributed monolith ----------

const distributedMonolith = lesson('distributed-monolith', 'Diagnosing a distributed monolith from evidence', `
## Services that cannot move alone

**What you already know.** Course 56 (Architecture Decisions & Boundaries, M1) chose between a monolith, a modular monolith and services, and analyzed **compile-time** structure: module imports, dependency cycles, instability. This lesson analyzes **runtime evidence**: deploy logs, database access logs and request traces. Imports tell you what the code says; runtime evidence tells you what the system actually does.

> **How this comes up in the interview**
> - "We split the monolith into 14 services. Releases still need all of them. What is wrong?"
> - "A bug in the recommendations service took down checkout. Why, and what would you change?"
> - "How would you prove to leadership that our microservices are really one system?"

A **distributed monolith** has the costs of services (network hops, partial failure, harder debugging) without the benefits (independent deploys, isolated failure). Four pieces of evidence give it away:

1. **Lockstep deploys.** Two services are deployed within the same short window almost every time. Measure it: for each pair, the share of their deploys that have a deploy of the other within, say, 30 minutes.
2. **Shared table writers.** Two or more services write the same table. Neither can change the schema alone, and invariants live nowhere.
3. **Deep synchronous chains.** A request waits on A, which waits on B, which waits on C. Latency adds up and availability multiplies down (course 29), so one slow leaf stalls the entry point.
4. **Chatty calls.** A service calls another many times per request (per-item lookups). Course 39 covered N+1 database queries; this is the same shape between services.

### Worked example: co-deploy ratio

\`\`\`js
const near = (list, other) => list.filter((x) => other.some((y) => Math.abs(x - y) <= windowMin)).length;
const ratio = (near(a, b) + near(b, a)) / (a.length + b.length);
\`\`\`

Line by line: \`a\` and \`b\` are the deploy times (minutes) of two services. \`near(a, b)\` counts deploys of \`a\` that had a deploy of \`b\` within the window, in either direction (hence \`Math.abs\`). Adding both directions and dividing by the total number of deploys gives a symmetric ratio from 0 to 1. With orders deployed at 0, 1440, 2880 and payments at 10, 1450, 2870, every deploy has a partner: ratio 1.0, lockstep. Search, deployed at 400 and 3500, pairs with nothing.

### Common mistakes

- Diagnosing from the architecture diagram instead of evidence. Diagrams show intended boundaries.
- Treating every shared **read** as a smell. Shared writers are the urgent problem; reads can be served by an API or a copy.
- Counting call depth over async edges. A queue hop does not make the caller wait.
- Assuming the fix is always more decoupling. If two services always change together, merging them back into one deployable can be the honest fix.
`, [
  quiz({
    slug: 'quiz-dm-evidence',
    prompt: 'Which observation is the strongest evidence that a set of services is a distributed monolith?',
    options: [
      'In the last 50 releases, orders and payments deployed within 30 minutes of each other 48 times',
      'The services are written in three different programming languages',
      'Each service has its own Git repository',
      'The architecture diagram shows clean arrows between services, and every service has its own team',
    ],
    answer: 0,
    hints: ['Which one is measured runtime behavior that shows coupling?'],
    explanation: 'A 96% co-deploy rate is direct evidence that the two services cannot ship independently. Languages, repositories and diagrams describe intent or packaging, not coupling.',
    skills: ['service-boundaries', 'architecture-review'],
  }),
  flashcard({
    slug: 'card-distributed-monolith',
    front: 'What is a distributed monolith, and what are its four telltale signs?',
    back: 'Services that must change, deploy and fail together, so you pay the costs of distribution without its benefits. Signs: lockstep deploys, several services writing the same tables, deep synchronous call chains, and chatty per-item calls.',
    explanation: 'Each sign is measurable from logs and traces, which turns an opinion into a diagnosis.',
  }),
  stepsEx({
    slug: 'worked-dm-diagnosis',
    title: 'Diagnosing from three logs',
    prompt: 'You get last month\'s deploy log, a database access log, and a sample of traces for a 6-service shop. Work through the diagnosis.',
    steps: [
      { text: 'Deploy log: orders and payments were deployed within 30 minutes of each other on 19 of 20 releases. Inventory joined them on 12.',
        question: 'What does the deploy evidence suggest?', options: ['Orders and payments are coupled in lockstep; inventory partly', 'All six services are healthy', 'Inventory should be split further, into one service per warehouse'], answer: 0 },
      { text: 'Lockstep pair: orders+payments (ratio about 0.95). Access log next: the `orders` table is written by orders, payments (status updates) and inventory (reservation flags).',
        question: 'Why does a table with three writers explain the lockstep deploys?', options: ['Any schema change needs all three writers changed and shipped together', 'Three writers make the table faster, since writes spread across services', 'It does not; they are unrelated'], answer: 0 },
      { text: 'Shared writers make every schema change a three-team release, which is exactly the deploy pattern. Traces next: a checkout request goes web, checkout, pricing, tax synchronously (depth 3), and checkout calls inventory 40 times per request, once per cart line.',
        question: 'What is the cheapest fix for the 40 calls?', options: ['A batch endpoint: one call with all the SKUs', 'Make every call async through a queue so no call blocks', 'Merge inventory into the web tier'], answer: 0 },
      { text: 'Batching turns 40 round trips into one. The written diagnosis: "Orders, payments and inventory are one system in three deployables, held together by the orders table. Step 1: make orders the only writer, with payments and inventory calling an orders API. Step 2: batch the inventory lookups. Then re-measure the co-deploy ratio; the goal is to see it fall."' },
    ],
    hints: ['Match each log to one smell, then connect the smells.'],
    explanation: 'The three logs told one story: a shared table caused the lockstep deploys, and the chatty calls and deep chain made failures and latency spread. A diagnosis that links evidence to cause, and says what metric will show the fix worked, is far stronger than "we should decouple".',
    skills: ['service-boundaries', 'architecture-review'],
  }),
  fnEx({
    slug: 'co-deploy-pairs',
    title: 'Lockstep deploy pairs',
    prompt:
      'Export `coDeployPairs(deploys, windowMin, minRatio)`. `deploys` is `[{ service, at }]` with `at` in minutes. For every pair of services `a < b` (alphabetical), count the deploys of `a` that have a deploy of `b` within `windowMin` minutes in either direction (`Math.abs(x - y) <= windowMin`), and the same for `b` against `a`. The pair\'s ratio is the sum of both counts divided by the total number of deploys of `a` and `b`.\n\n' +
      'Return `[{ pair: [a, b], ratio }]` for pairs with ratio `>= minRatio`, with ratio rounded to 2 decimals, sorted by rounded ratio descending, then by `a`, then `b`.',
    fn: 'coDeployPairs',
    cases: casesFrom(CO_DEPLOY, 'coDeployPairs', [
      [DEPLOYS, 30, 0.8],
      [DEPLOYS, 600, 0.3],
      [[{ service: 'a', at: 0 }, { service: 'b', at: 5000 }], 30, 0.1],
      [[{ service: 'x', at: 0 }, { service: 'y', at: 20 }, { service: 'x', at: 100 }, { service: 'y', at: 500 }], 30, 0.5],
    ]),
    starter: S('coDeployPairs(deploys, windowMin, minRatio)'),
    solution: CO_DEPLOY,
    hints: ['Group deploy times by service first.', 'Count both directions so the ratio is symmetric.'],
    explanation: 'Orders and payments deploy together every time (ratio 1), and inventory pairs with both on all of its deploys (0.8). Search pairs with nothing at 30 minutes; only a loose 10-hour window links it weakly to orders, which is noise rather than coupling. The last case is half coupled: one of two releases moved together, a ratio of 0.5. A number like this turns "our services feel coupled" into evidence you can track as you decouple.',
    skills: ['service-boundaries', 'data-transformation'],
    reviewOf: ref(M, 'distributed-monolith', 'distributed-monolith-report'),
  }),
  fnEx({
    slug: 'shared-table-writers',
    title: 'Tables with more than one writer',
    prompt:
      'Export `sharedTableWriters(accessLog)`. `accessLog` is `[{ service, table, op }]` with op `\'read\'` or `\'write\'`. Return `[{ table, writers }]` for every table written by two or more distinct services, with `writers` sorted alphabetically. Sort the result by number of writers descending, then table name.',
    fn: 'sharedTableWriters',
    cases: casesFrom(SHARED_WRITERS, 'sharedTableWriters', [
      [[
        { service: 'orders', table: 'orders', op: 'write' }, { service: 'payments', table: 'orders', op: 'write' },
        { service: 'inventory', table: 'orders', op: 'write' }, { service: 'search', table: 'orders', op: 'read' },
        { service: 'payments', table: 'refunds', op: 'write' }, { service: 'support', table: 'refunds', op: 'write' },
        { service: 'inventory', table: 'stock', op: 'write' }, { service: 'inventory', table: 'stock', op: 'write' },
      ]],
      [[{ service: 'a', table: 't', op: 'read' }, { service: 'b', table: 't', op: 'read' }, { service: 'a', table: 'u', op: 'write' }]],
      [[{ service: 'z', table: 'b', op: 'write' }, { service: 'y', table: 'b', op: 'write' }, { service: 'y', table: 'a', op: 'write' }, { service: 'x', table: 'a', op: 'write' }]],
    ]),
    starter: S('sharedTableWriters(accessLog)'),
    solution: SHARED_WRITERS,
    hints: ['A Set per table removes repeated writes by the same service.', 'Ignore reads entirely.'],
    explanation: 'The orders table has three writers, so nobody owns its invariants and any schema change needs three teams. Reads alone (the second case) are not reported: a shared reader can move to an API or a copy later, but shared writers are the coupling that forces lockstep releases.',
    skills: ['service-boundaries', 'schema-design'],
  }),
  fnEx({
    slug: 'sync-depth',
    title: 'Deepest synchronous chain',
    prompt:
      'Export `syncDepth(graph, entry)`. `graph` maps a service to its outgoing calls `[{ to, mode }]` with mode `\'sync\'` or `\'async\'`. Follow only sync edges from `entry` and find the longest chain. Return `{ depth, path }` where `depth` is the number of sync hops and `path` the services from `entry` to the end of the chain. On ties keep the chain through the edge listed first.\n\n' +
      'If a cycle of sync calls is reachable from `entry`, return `null`. Track the services on the current path so a cycle is detected instead of recursing forever.',
    fn: 'syncDepth',
    cases: casesFrom(SYNC_DEPTH, 'syncDepth', [
      [GRAPH, 'web'],
      [GRAPH, 'pricing'],
      [GRAPH, 'email'],
      [{ a: [{ to: 'b', mode: 'sync' }], b: [{ to: 'c', mode: 'sync' }], c: [{ to: 'a', mode: 'sync' }] }, 'a'],
      [{ a: [{ to: 'b', mode: 'sync' }], b: [{ to: 'a', mode: 'async' }] }, 'a'],
    ]),
    starter: S('syncDepth(graph, entry)'),
    solution: SYNC_DEPTH,
    hints: ['Depth-first search returning the longest path from each node, memoized.', 'Keep an "on the current path" set: meeting a node already on it means a sync cycle.'],
    explanation: 'From web, the chain web, checkout, inventory, warehouse, carrier is 4 sync hops: the user waits on all five services, and the async hop to analytics adds nothing. A sync cycle returns null because the request could wait on itself, which is a deadlock or timeout cascade waiting to happen. An async edge back (the last case) breaks the cycle.',
    skills: ['service-boundaries', 'reliability'],
  }),
  fnEx({
    slug: 'chattiness',
    title: 'Calls per request per edge',
    prompt:
      'Export `chattiness(traces)`. Each trace is `{ requestId, calls: [{ from, to }] }`. For each edge `from + \'->\' + to`, compute `perRequest` = total calls on that edge across all traces divided by the number of traces (rounded to 2 decimals), and `maxInOne` = the most calls on that edge within a single trace. Return `[{ edge, perRequest, maxInOne }]` sorted by `perRequest` descending, then edge.',
    fn: 'chattiness',
    cases: casesFrom(CHATTINESS, 'chattiness', [
      [[
        { requestId: 'r1', calls: [{ from: 'checkout', to: 'inventory' }, { from: 'checkout', to: 'inventory' }, { from: 'checkout', to: 'inventory' }, { from: 'checkout', to: 'pricing' }] },
        { requestId: 'r2', calls: [{ from: 'checkout', to: 'inventory' }, { from: 'checkout', to: 'pricing' }] },
        { requestId: 'r3', calls: [{ from: 'web', to: 'checkout' }] },
      ]],
      [[{ requestId: 'r', calls: Array.from({ length: 12 }, () => ({ from: 'feed', to: 'profiles' })) }]],
      [[{ requestId: 'a', calls: [] }, { requestId: 'b', calls: [{ from: 'x', to: 'y' }] }]],
    ]),
    starter: S('chattiness(traces)'),
    solution: CHATTINESS,
    hints: ['Count edges per trace first so you can take the per-trace maximum.', 'Divide by the number of traces, including traces where the edge does not appear.'],
    explanation: 'Checkout calls inventory 1.33 times per request on average but 3 times in one request: the per-item pattern that grows with cart size. The feed making 12 profile calls in one request is the service-level twin of an N+1 query, and the fix is the same: a batch endpoint.',
    skills: ['service-boundaries', 'observability'],
  }),
  codeEx({
    slug: 'distributed-monolith-report',
    title: 'Challenge: a distributed-monolith report',
    difficulty: 3,
    prompt:
      'Export `distributedMonolithReport(evidence)` where `evidence` is `{ deploys, accessLog, graph, entries, traces }`. Compose the four analyses from this lesson with these fixed thresholds (you may copy your earlier functions into this module):\n\n' +
      '1. `lockstep-deploys`: `coDeployPairs(deploys, 30, 0.8)`; evidence is each pair as `a + \'+\' + b`. Weight 3.\n' +
      '2. `shared-tables`: `sharedTableWriters(accessLog)`; evidence is the table names in that order. Weight 3.\n' +
      '3. `deep-sync-chain`: for each entry in `entries` order, `syncDepth(graph, entry)`; a `null` result gives `entry + \':cycle\'`, a depth of 3 or more gives `entry + \':\' + depth`. Weight 2.\n' +
      '4. `chatty-calls`: `chattiness(traces)` edges with `perRequest >= 5`, in that order. Weight 1.\n\n' +
      'Return `{ smells, score, verdict }`: `smells` lists `{ smell, evidence }` in the order above, only for smells with evidence; `score` sums their weights; `verdict` is `\'distributed monolith\'` for a score of 6 or more, `\'at risk\'` for 3 or more, else `\'healthy\'`.',
    starter: S('distributedMonolithReport(evidence)'),
    solution: CO_DEPLOY + '\n' + SHARED_WRITERS + '\n' + SYNC_DEPTH + '\n' + CHATTINESS + '\n' + code`
      export function distributedMonolithReport(evidence) {
        const smells = [];
        const add = (smell, weight, list) => { if (list.length) smells.push({ smell, evidence: list, weight }); };
        add('lockstep-deploys', 3, coDeployPairs(evidence.deploys, 30, 0.8).map((p) => p.pair[0] + '+' + p.pair[1]));
        add('shared-tables', 3, sharedTableWriters(evidence.accessLog).map((r) => r.table));
        const deep = [];
        for (const entry of evidence.entries) {
          const r = syncDepth(evidence.graph, entry);
          if (r === null) deep.push(entry + ':cycle');
          else if (r.depth >= 3) deep.push(entry + ':' + r.depth);
        }
        add('deep-sync-chain', 2, deep);
        add('chatty-calls', 1, chattiness(evidence.traces).filter((e) => e.perRequest >= 5).map((e) => e.edge));
        const score = smells.reduce((s, x) => s + x.weight, 0);
        const verdict = score >= 6 ? 'distributed monolith' : score >= 3 ? 'at risk' : 'healthy';
        return { smells: smells.map(({ smell, evidence: ev }) => ({ smell, evidence: ev })), score, verdict };
      }
    `,
    tests: [
      t('the coupled shop', `${has('distributedMonolithReport')}
        const evidence = {
          deploys: [
            { service: 'orders', at: 0 }, { service: 'payments', at: 10 }, { service: 'search', at: 400 },
            { service: 'orders', at: 1440 }, { service: 'payments', at: 1450 }, { service: 'inventory', at: 1460 },
            { service: 'orders', at: 2880 }, { service: 'payments', at: 2870 }, { service: 'search', at: 3500 },
          ],
          accessLog: [
            { service: 'orders', table: 'orders', op: 'write' }, { service: 'payments', table: 'orders', op: 'write' },
            { service: 'search', table: 'orders', op: 'read' }, { service: 'inventory', table: 'stock', op: 'write' },
          ],
          graph: {
            web: [{ to: 'checkout', mode: 'sync' }],
            checkout: [{ to: 'pricing', mode: 'sync' }, { to: 'inventory', mode: 'sync' }],
            pricing: [{ to: 'tax', mode: 'sync' }],
            admin: [{ to: 'reports', mode: 'sync' }],
            reports: [{ to: 'admin', mode: 'sync' }],
          },
          entries: ['web', 'admin'],
          traces: [
            { requestId: 'r1', calls: Array.from({ length: 6 }, () => ({ from: 'checkout', to: 'inventory' })) },
            { requestId: 'r2', calls: [...Array.from({ length: 4 }, () => ({ from: 'checkout', to: 'inventory' })), { from: 'web', to: 'checkout' }] },
          ],
        };
        assert.deepStrictEqual(mod.distributedMonolithReport(evidence), {
          smells: [
            { smell: 'lockstep-deploys', evidence: ['orders+payments'] },
            { smell: 'shared-tables', evidence: ['orders'] },
            { smell: 'deep-sync-chain', evidence: ['web:3', 'admin:cycle'] },
            { smell: 'chatty-calls', evidence: ['checkout->inventory'] },
          ],
          score: 9, verdict: 'distributed monolith' });`),
      t('one smell is only at risk', `${has('distributedMonolithReport')}
        const evidence = {
          deploys: [{ service: 'a', at: 0 }, { service: 'b', at: 500 }],
          accessLog: [{ service: 'a', table: 'accounts', op: 'write' }, { service: 'b', table: 'accounts', op: 'write' }],
          graph: { web: [{ to: 'a', mode: 'sync' }, { to: 'b', mode: 'async' }] },
          entries: ['web'],
          traces: [{ requestId: 'r', calls: [{ from: 'web', to: 'a' }] }],
        };
        assert.deepStrictEqual(mod.distributedMonolithReport(evidence), { smells: [{ smell: 'shared-tables', evidence: ['accounts'] }], score: 3, verdict: 'at risk' });`),
      t('a healthy system has no smells', `${has('distributedMonolithReport')}
        const evidence = {
          deploys: [{ service: 'a', at: 0 }, { service: 'b', at: 500 }, { service: 'a', at: 2000 }],
          accessLog: [{ service: 'a', table: 'x', op: 'write' }, { service: 'b', table: 'x', op: 'read' }],
          graph: { web: [{ to: 'a', mode: 'sync' }], a: [{ to: 'b', mode: 'async' }] },
          entries: ['web'],
          traces: [{ requestId: 'r', calls: [{ from: 'web', to: 'a' }, { from: 'web', to: 'a' }] }],
        };
        assert.deepStrictEqual(mod.distributedMonolithReport(evidence), { smells: [], score: 0, verdict: 'healthy' });`),
    ],
    hints: [
      'Copy `coDeployPairs`, `sharedTableWriters`, `syncDepth` and `chattiness` in, then write the report on top.',
      'Build each smell\'s evidence list first and only add the smell when the list is nonempty.',
      'Keep the weight beside each smell while summing, then drop it from the returned objects.',
    ],
    explanation: 'The report is the diagnosis an interviewer wants to hear: each smell with its evidence, weighted by how hard it is to undo. Lockstep deploys and shared writers weigh most because they block independent change; a deep chain hurts latency and availability; chattiness is usually a cheap batching fix. A sync cycle (admin and reports calling each other) is reported explicitly because no depth number describes it.',
    skills: ['service-boundaries', 'architecture-review'],
  }),
  outputEx({
    slug: 'output-chatty',
    title: 'Average versus worst request',
    code: code`
      const traces = [
        { calls: ['inv', 'inv', 'inv', 'inv', 'inv', 'inv', 'inv', 'inv'] },
        { calls: ['inv'] },
        { calls: ['inv', 'price'] },
        { calls: ['price'] },
      ];
      const total = traces.reduce((n, tr) => n + tr.calls.filter((c) => c === 'inv').length, 0);
      const worst = Math.max(...traces.map((tr) => tr.calls.filter((c) => c === 'inv').length));
      console.log('inv per request', (total / traces.length).toFixed(2));
      console.log('inv worst request', worst);`,
    hints: ['Ten inventory calls across four traces.'],
    explanation: 'There are 10 inventory calls over 4 requests, an average of 2.50, but one request made 8. Averages hide the per-item pattern; the worst request (a big cart) is where latency and timeouts come from, which is why the drill reports both numbers.',
  }),
  parsonsEx({
    slug: 'parsons-shared-writers',
    title: 'Group writers by table',
    prompt: 'Arrange the lines into `writersByTable(accessLog)`, which maps each table to the set of services that write it.',
    lines: [
      'function writersByTable(accessLog) {',
      '  const writers = new Map();',
      '  for (const a of accessLog) {',
      "    if (a.op !== 'write') continue;",
      '    if (!writers.has(a.table)) writers.set(a.table, new Set());',
      '    writers.get(a.table).add(a.service);',
      '  }',
      '  return writers;',
      '}',
    ],
    distractors: ['    writers.set(a.table, new Set([a.service]));'],
    hints: ['Skip reads before touching the map.'],
    explanation: 'Reads are skipped first, the table\'s set is created only when missing, and the service is added to it. The distractor replaces the set on every write, so only the last writer survives and a table with three writers looks owned.',
    skills: ['data-transformation'],
  }),
  spotEx({
    slug: 'spot-co-deploy-abs',
    title: 'Everything looks coupled',
    prompt: 'Payments deployed at minute 0 and search at minute 5000 are reported as a co-deploy pair with ratio 0.5, although they were deployed days apart. Click the buggy line.',
    code: code`
      function pairRatio(a, b, windowMin) {
        const near = (list, other) =>
          list.filter((x) => other.some((y) => x - y <= windowMin)).length;
        return (near(a, b) + near(b, a)) / (a.length + b.length);
      }`,
    bugLines: [3],
    hints: ['What happens when `x` is earlier than `y`?'],
    explanation: 'Line 3 compares `x - y` without `Math.abs`. Any deploy that happened **before** the other service\'s deploy gives a negative difference, which is always within the window, so payments at 0 "pairs" with search at 5000. It should be `Math.abs(x - y) <= windowMin`.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-smell-evidence',
    title: 'Smell and its evidence',
    prompt: 'Match each smell with the evidence that shows it.',
    pairs: [
      ['Lockstep deploys', 'Deploy log: two services ship within minutes nearly every release'],
      ['Shared table writers', 'Access log: several services write one table'],
      ['Deep synchronous chain', 'Trace: the user waits on five services in a row'],
      ['Chatty calls', 'Trace: one call per cart line to the same service'],
      ['Sync cycle', 'Trace: a service waits on a call that comes back to it'],
    ],
    hints: ['Deploy logs, access logs and traces each reveal different smells.'],
    explanation: 'Each smell has a log that proves it. In an interview, naming the evidence you would collect ("I would pull the deploy log and compute co-deploy rates") is far more convincing than asserting the system is a distributed monolith.',
  }),
  fillEx({
    slug: 'fill-dm-terms',
    title: 'Distributed-monolith vocabulary',
    mode: 'text',
    prompt: 'Fill in the diagnosis terms.',
    template: 'A distributed monolith pays the costs of services without independent ___. Shared table ___ are more urgent than shared readers. Call depth counts only ___ edges, because a queue hop does not make the caller wait.',
    blanks: [['deploys', 'deployment', 'deployments', 'releases'], ['writers', 'writes'], ['sync', 'synchronous']],
    hints: ['Deploys, writers, sync.'],
    explanation: 'The defining loss is independent deployment; shared writers are what force lockstep releases; and only synchronous edges add to the latency and availability chain a user waits on.',
  }),
  writtenEx({
    slug: 'written-lockstep-services',
    title: 'Mock answer: fourteen services, one release',
    difficulty: 2,
    prompt:
      'Interviewer: **"Two years ago we split our monolith into 14 services. Every release still needs most of them deployed together, and a bug in recommendations took down checkout last week. What do you look at, and what do you do?"**\n\n' +
      'Give your spoken answer (8 to 12 sentences): the evidence you would gather, what each piece would tell you, and a first remediation step with a way to know it worked.',
    starter: 'Evidence I would gather:\n\nWhat I expect to find:\n\nFirst step:\n\nHow I would know it worked:\n',
    solution:
      'I would start with evidence rather than the diagram. From the deploy log I would compute, for each pair of services, how often they ship within the same half hour; pairs above about 80% are effectively one deployable. From the database access logs I would list tables written by more than one service, because shared writers are the usual reason teams must release together: nobody can change the schema alone. From traces I would measure synchronous depth from the main entry points and calls per request per edge. The checkout outage suggests checkout calls recommendations synchronously with no timeout or fallback, so a failure in a non-critical feature took down a critical path. My first step would be on that path: make recommendations a soft dependency with a short timeout and an empty fallback, which is a small change with an immediate availability win. For the release coupling I would pick the strongest lockstep pair, find the shared table behind it, and make one service its only writer, with the other calling an API or consuming events. If two services turn out to change together for business reasons, I would consider merging them back into one deployable; fewer, honest boundaries beat many fake ones. To know it worked, I would track the co-deploy ratio for that pair and expect it to fall release over release, and I would watch checkout availability while recommendations has incidents.',
    rubric: [
      { id: 'mid-evidence', label: 'Mid bar: names concrete evidence sources (deploy log, access log, traces) instead of opinions.' },
      { id: 'mid-shared-writers', label: 'Mid bar: links lockstep releases to shared table writers or shared contracts.' },
      { id: 'mid-soft-dependency', label: 'Mid bar: fixes the outage path with a timeout and fallback for the non-critical dependency.' },
      { id: 'mid-first-step', label: 'Mid bar: proposes one concrete first decoupling step rather than a rewrite.' },
      { id: 'senior-metric', label: 'Senior bar: defines a metric (co-deploy ratio, blast radius) that will show progress.' },
      { id: 'senior-merge-option', label: 'Senior bar: considers merging services back when they genuinely change together.' },
    ],
    hints: ['Evidence, diagnosis, the cheapest high-value fix, and a metric.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Senior answers resist the reflex to decouple everything: they measure, fix the worst coupling first, and are willing to merge services that are not really separate.',
    skills: ['service-boundaries', 'architecture-review'],
  }),
]);

// ---------- Lesson 2: data smells and service cycles ----------

const CROSS_JOINS = code`
  export function crossOwnerJoins(queries, ownership) {
    const ownerOf = (table) => ownership[table] ?? 'unowned';
    return queries
      .map((q) => ({
        id: q.id,
        service: q.service,
        foreign: [...new Set(q.tables.filter((tb) => ownerOf(tb) !== q.service))].sort(),
        owners: [...new Set(q.tables.map(ownerOf))].sort(),
      }))
      .filter((r) => r.foreign.length > 0)
      .sort((a, b) => (a.id < b.id ? -1 : 1));
  }
`;

const SCCS = code`
  export function serviceSccs(graph) {
    const nodes = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    let counter = 0;
    const index = new Map();
    const low = new Map();
    const onStack = new Set();
    const stack = [];
    const out = [];
    const visit = (v) => {
      index.set(v, counter);
      low.set(v, counter);
      counter++;
      stack.push(v);
      onStack.add(v);
      for (const w of graph[v] ?? []) {
        if (!index.has(w)) {
          visit(w);
          low.set(v, Math.min(low.get(v), low.get(w)));
        } else if (onStack.has(w)) {
          low.set(v, Math.min(low.get(v), index.get(w)));
        }
      }
      if (low.get(v) === index.get(v)) {
        const comp = [];
        let w;
        do { w = stack.pop(); onStack.delete(w); comp.push(w); } while (w !== v);
        if (comp.length > 1 || (graph[v] ?? []).includes(v)) out.push(comp.sort());
      }
    };
    for (const v of nodes) if (!index.has(v)) visit(v);
    return out.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  }
`;

const FAN_IN = code`
  export function fanIn(graph, min) {
    const callers = new Map();
    for (const [from, tos] of Object.entries(graph)) {
      for (const to of tos) {
        if (to === from) continue;
        if (!callers.has(to)) callers.set(to, new Set());
        callers.get(to).add(from);
      }
    }
    return [...callers]
      .filter(([, set]) => set.size >= min)
      .map(([service, set]) => ({ service, callers: set.size, from: [...set].sort() }))
      .sort((a, b) => b.callers - a.callers || (a.service < b.service ? -1 : 1));
  }
`;

const CALLS = {
  web: ['orders', 'catalog', 'users'],
  orders: ['payments', 'inventory', 'users'],
  payments: ['ledger', 'orders'],
  ledger: ['payments'],
  inventory: ['catalog'],
  catalog: ['inventory', 'users'],
  admin: ['users', 'orders', 'audit'],
  audit: ['audit'],
};

const dataSmells = lesson('data-smells', 'Shared databases and service cycles', `
## Integration by database

**What you already know.** The previous lesson found tables with several writers. This lesson looks at the rest of the data picture: services **reading** each other's tables (often through joins), services that call each other in cycles, and services everything depends on. As before, course 56 analyzed compile-time imports and module cycles; here the input is runtime evidence (query logs and call graphs from traces).

> **How this comes up in the interview**
> - "Three services query the orders table directly. The orders team wants to change the schema. What do you do?"
> - "Payments calls orders and orders calls payments. Is that a problem?"
> - "Which service would you protect first?"

Three smells and their remedies:

- **Cross-owner joins.** A query joins tables owned by different services. The joining service now depends on two schemas it does not control. Remedies: call the owner's API, or have the owner publish change events so readers keep their own copy (a read model).
- **Service cycles.** A strongly connected component (SCC) in the call graph is a set of services that can all reach each other. They cannot be deployed, scaled or reasoned about separately, and a slow member can stall all of them. Tarjan's algorithm finds SCCs in one pass.
- **Fan-in hotspots.** A service called by many others (users, auth, catalog) has a blast radius equal to its callers. It deserves the strongest SLO, caching at callers, and careful change management.

### Worked example: Tarjan's low-link

\`\`\`js
for (const w of graph[v] ?? []) {
  if (!index.has(w)) { visit(w); low.set(v, Math.min(low.get(v), low.get(w))); }
  else if (onStack.has(w)) low.set(v, Math.min(low.get(v), index.get(w)));
}
if (low.get(v) === index.get(v)) { /* pop the stack down to v: one SCC */ }
\`\`\`

Line by line: each service gets a discovery index. Visiting an unseen callee recursively, then taking the minimum of low-links, propagates "I can reach something discovered earlier" back up. A callee that is already on the stack is part of the current search path, so it is a back edge into the same component. When a service's low-link equals its own index, nothing below it reaches higher, so everything on the stack above it (inclusive) is one SCC. Callees that finished in another component are off the stack and ignored, which is what keeps separate cycles separate.

The output is canonical so it can be compared: members sorted, components sorted by first member, and only components with two or more services (or a service that calls itself).

### Common mistakes

- Treating every foreign read as equally urgent. Writes first (previous lesson), then joins on hot paths.
- Breaking a cycle by adding a queue on the wrong edge. Make async the edge whose caller does not need the answer.
- Forgetting the \`onStack\` check in Tarjan, which merges separate cycles that happen to be connected by a one-way edge.
- Proposing to give every reader its own copy without saying who owns the events and how lag is handled.
`, [
  quiz({
    slug: 'quiz-integration-db',
    prompt: 'The search service runs a SQL join between `orders` (owned by the orders team) and `products` (owned by catalog). What is the main problem?',
    options: [
      'Search depends on two schemas it does not own, so either team can break it with a migration',
      'Joins are always slower than two separate queries',
      'Search should own both tables instead',
      'There is no problem as long as the join is indexed and runs against a read replica, not the primary',
    ],
    answer: 0,
    hints: ['Who can change those tables without asking search?'],
    explanation: 'The coupling is in the schema, not the performance. Any column rename by orders or catalog breaks search, and neither team may know search depends on it. The remedies are an API or a read model fed by the owners\' events.',
    skills: ['service-boundaries', 'schema-design'],
  }),
  flashcard({
    slug: 'card-scc',
    front: 'What does a strongly connected component in a service call graph mean in practice?',
    back: 'A set of services that can all reach each other through calls. They cannot be reasoned about, deployed or failed separately: a slow member can stall the others, and a cycle of synchronous calls can deadlock or cascade timeouts.',
    explanation: 'Finding SCCs tells you where "independent services" are really one system.',
  }),
  stepsEx({
    slug: 'worked-decouple-orders',
    title: 'Decoupling a shared orders table',
    prompt: 'The orders table is written by orders and payments, read by search and support, and its owner is the orders team. Plan the decoupling.',
    steps: [
      { text: 'List the access: writers are orders and payments; readers are search and support. The owner is orders.',
        question: 'Which problem comes first?', options: ['Payments writing the table: make orders the only writer', 'Search reading the table', 'Renaming the table'], answer: 0 },
      { text: 'Step 1, **single writer**: payments stops updating `orders.status` and calls an orders endpoint (`POST /orders/:id/payment-captured`). Orders now owns the status transitions and their invariants.',
        question: 'Two services (search and support) read the table. Which remedy fits two or more readers?', options: ['Orders publishes change events and each reader keeps its own copy', 'Each reader keeps querying the table, but through its own read replica', 'Give both readers write access'], answer: 0 },
      { text: 'Step 2, **publish events**: orders emits `order.updated` (through an outbox, course 29). Search indexes from it; support keeps a small read model. With a single reader, a read API is often simpler than events.',
        question: 'What does each reader have to accept with a copy?', options: ['Lag: the copy can be seconds behind the owner', 'Nothing changes for them', 'They must write every change back to the owner first'], answer: 0 },
      { text: 'Readers accept a little lag, which is fine for search and support. The plan in order: single writer first (it unblocks schema changes), then events for the two readers, then revoke direct table access and watch for errors before the grant is removed for good.' },
    ],
    hints: ['Writers before readers; two readers suggests events.'],
    explanation: 'The ordering matters: shared writers are what force lockstep releases, so they go first. Readers are moved next, with the remedy chosen by how many there are, and direct access is revoked last so nothing breaks silently.',
    skills: ['service-boundaries', 'event-driven'],
  }),
  fnEx({
    slug: 'cross-owner-joins',
    title: 'Queries across owners',
    prompt:
      'Export `crossOwnerJoins(queries, ownership)`. `queries` is `[{ id, service, tables }]`; `ownership` maps a table to its owning service (a missing table is owned by `\'unowned\'`). For each query, `foreign` is the distinct tables whose owner is not the query\'s service, sorted, and `owners` is the distinct owners of all its tables, sorted. Return `[{ id, service, foreign, owners }]` for queries with at least one foreign table, sorted by id.',
    fn: 'crossOwnerJoins',
    cases: casesFrom(CROSS_JOINS, 'crossOwnerJoins', [
      [
        [
          { id: 'q3', service: 'search', tables: ['orders', 'products'] },
          { id: 'q1', service: 'orders', tables: ['orders', 'order_lines'] },
          { id: 'q2', service: 'support', tables: ['tickets', 'orders', 'users'] },
          { id: 'q4', service: 'reports', tables: ['legacy_totals'] },
        ],
        { orders: 'orders', order_lines: 'orders', products: 'catalog', tickets: 'support', users: 'accounts' },
      ],
      [[{ id: 'a', service: 'x', tables: ['t1', 't1'] }], { t1: 'x' }],
      [[{ id: 'b', service: 'x', tables: ['t2', 't2'] }], { t2: 'y' }],
    ]),
    starter: S('crossOwnerJoins(queries, ownership)'),
    solution: CROSS_JOINS,
    hints: ['A small `ownerOf` helper with `?? \'unowned\'` keeps the rest simple.', 'Use a Set before sorting to drop repeated tables.'],
    explanation: 'Search joins two foreign tables owned by two other teams, support reaches into orders and accounts, and reports reads a table nobody owns, which is its own finding. The orders query is clean because both tables are its own. The `owners` list tells you how many teams a schema change must coordinate.',
    skills: ['service-boundaries', 'data-transformation'],
    reviewOf: ref(M, 'data-smells', 'decoupling-plan'),
  }),
  fnEx({
    slug: 'service-sccs',
    title: 'Service cycles with Tarjan',
    prompt:
      'Export `serviceSccs(graph)`. `graph` maps a service to the services it calls (callees may be missing as keys). Find the strongly connected components (Tarjan\'s algorithm is recommended; keep a visited index so every service is processed once).\n\n' +
      'Canonical output: return only components with **two or more** services, or a single service that calls itself. Sort each component\'s members alphabetically, then sort the components by their first member.',
    fn: 'serviceSccs',
    cases: casesFrom(SCCS, 'serviceSccs', [
      [CALLS],
      [{ a: ['b'], b: ['c'], c: [] }],
      [{ x: ['y'], y: ['x', 'z'], z: ['w'], w: ['z'] }],
      [{ solo: ['solo'], other: ['solo'] }],
    ]),
    starter: S('serviceSccs(graph)'),
    solution: SCCS,
    hints: ['Collect every node (keys and callees) and visit them in sorted order.', 'A node starts a component when its low-link equals its own index; pop the stack down to it.', 'Sort members, then sort the components, so any correct algorithm gives the same output.'],
    explanation: 'In the shop graph, orders, payments and ledger form one cycle (orders calls payments, payments calls orders and ledger, ledger calls payments), catalog and inventory call each other, and audit calls itself. The x-y and z-w cycles in the third case stay separate even though y calls z, because the edge only goes one way. Canonical output means any correct SCC algorithm passes.',
    skills: ['service-boundaries', 'problem-solving'],
  }),
  fnEx({
    slug: 'fan-in',
    title: 'Fan-in hotspots',
    prompt:
      'Export `fanIn(graph, min)`. `graph` maps a service to the services it calls. Count each callee\'s **distinct** callers, ignoring self-calls. Return `[{ service, callers, from }]` for callees with at least `min` callers, where `from` is the sorted caller list, sorted by `callers` descending, then service.',
    fn: 'fanIn',
    cases: casesFrom(FAN_IN, 'fanIn', [
      [CALLS, 2],
      [CALLS, 3],
      [{ a: ['b', 'b', 'b'], c: ['b'], b: ['b'] }, 1],
    ]),
    starter: S('fanIn(graph, min)'),
    solution: FAN_IN,
    hints: ['A Set of callers per callee handles repeated edges.', 'Skip `to === from`.'],
    explanation: 'Users is called by four services, so a users outage has the largest blast radius in the system: it deserves the tightest SLO, caller-side caching and the most careful rollouts. Repeated calls and self-calls must not inflate the count, which is why callers are a set.',
    skills: ['service-boundaries', 'reliability'],
  }),
  codeEx({
    slug: 'decoupling-plan',
    title: 'Challenge: a decoupling plan for shared tables',
    difficulty: 3,
    prompt:
      'Export `decouplingPlan({ ownership, access })`. `ownership` maps table to owner; `access` is `[{ service, table, op }]` with op `\'read\'` or `\'write\'`. Consider every table in `ownership` or `access`, in table-name order.\n\n' +
      '1. **Unowned table** (not in `ownership`): add `{ table, action: \'assign-owner\', service }` where `service` is the one with the most write ops on it (ties by name); with no writes, the one with the most read ops. Treat that service as the owner below.\n' +
      '2. **Foreign writers** (distinct writers other than the owner, sorted): add `{ table, action: \'single-writer\', owner, move }` with `move` = those writers.\n' +
      '3. **Foreign readers** (distinct readers other than the owner, sorted): two or more give `{ table, action: \'publish-events\', owner, consumers }`; exactly one gives `{ table, action: \'read-api\', owner, consumers }`.\n\n' +
      'Return `{ steps, clean }`: `steps` lists all assign-owner steps first, then all single-writer steps, then all publish-events and read-api steps, each group in table order; `clean` lists (sorted) the tables that needed no step.',
    starter: S('decouplingPlan({ ownership, access })'),
    solution: code`
      export function decouplingPlan({ ownership, access }) {
        const tables = [...new Set([...Object.keys(ownership), ...access.map((a) => a.table)])].sort();
        const phases = [[], [], []];
        const clean = [];
        const top = (counts) => [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0];
        for (const table of tables) {
          const rows = access.filter((a) => a.table === table);
          const tally = (op) => {
            const m = new Map();
            for (const r of rows) if (r.op === op) m.set(r.service, (m.get(r.service) ?? 0) + 1);
            return m;
          };
          const writes = tally('write');
          const reads = tally('read');
          let owner = ownership[table];
          let touched = false;
          if (owner === undefined) {
            owner = top(writes) ?? top(reads);
            phases[0].push({ table, action: 'assign-owner', service: owner });
            touched = true;
          }
          const move = [...writes.keys()].filter((s) => s !== owner).sort();
          if (move.length) { phases[1].push({ table, action: 'single-writer', owner, move }); touched = true; }
          const consumers = [...reads.keys()].filter((s) => s !== owner).sort();
          if (consumers.length) {
            phases[2].push({ table, action: consumers.length >= 2 ? 'publish-events' : 'read-api', owner, consumers });
            touched = true;
          }
          if (!touched) clean.push(table);
        }
        return { steps: phases.flat(), clean };
      }
    `,
    tests: [
      t('the shared shop schema', `${has('decouplingPlan')}
        const access = [
          { service: 'orders', table: 'orders', op: 'write' }, { service: 'payments', table: 'orders', op: 'write' },
          { service: 'search', table: 'orders', op: 'read' }, { service: 'support', table: 'orders', op: 'read' },
          { service: 'orders', table: 'orders', op: 'read' },
          { service: 'catalog', table: 'products', op: 'write' }, { service: 'search', table: 'products', op: 'read' },
          { service: 'reports', table: 'legacy_totals', op: 'write' }, { service: 'billing', table: 'legacy_totals', op: 'write' },
          { service: 'billing', table: 'legacy_totals', op: 'write' }, { service: 'reports', table: 'legacy_totals', op: 'read' },
          { service: 'accounts', table: 'users', op: 'write' },
        ];
        const ownership = { orders: 'orders', products: 'catalog', users: 'accounts', sessions: 'accounts' };
        assert.deepStrictEqual(mod.decouplingPlan({ ownership, access }), {
          steps: [
            { table: 'legacy_totals', action: 'assign-owner', service: 'billing' },
            { table: 'legacy_totals', action: 'single-writer', owner: 'billing', move: ['reports'] },
            { table: 'orders', action: 'single-writer', owner: 'orders', move: ['payments'] },
            { table: 'legacy_totals', action: 'read-api', owner: 'billing', consumers: ['reports'] },
            { table: 'orders', action: 'publish-events', owner: 'orders', consumers: ['search', 'support'] },
            { table: 'products', action: 'read-api', owner: 'catalog', consumers: ['search'] },
          ],
          clean: ['sessions', 'users'] });`),
      t('an unowned read-only table and a write tie', `${has('decouplingPlan')}
        const access = [
          { service: 'b', table: 'flags', op: 'read' }, { service: 'a', table: 'flags', op: 'read' }, { service: 'b', table: 'flags', op: 'read' },
          { service: 'y', table: 'notes', op: 'write' }, { service: 'x', table: 'notes', op: 'write' },
        ];
        assert.deepStrictEqual(mod.decouplingPlan({ ownership: {}, access }), {
          steps: [
            { table: 'flags', action: 'assign-owner', service: 'b' },
            { table: 'notes', action: 'assign-owner', service: 'x' },
            { table: 'notes', action: 'single-writer', owner: 'x', move: ['y'] },
            { table: 'flags', action: 'read-api', owner: 'b', consumers: ['a'] },
          ],
          clean: [] });`),
      t('nothing to do', `${has('decouplingPlan')}
        assert.deepStrictEqual(mod.decouplingPlan({ ownership: { t: 'svc' }, access: [{ service: 'svc', table: 't', op: 'write' }, { service: 'svc', table: 't', op: 'read' }] }), { steps: [], clean: ['t'] });`),
    ],
    hints: [
      'For each table, tally writes and reads per service in two Maps.',
      'Pick a candidate owner by sorting the tally entries by count descending, then name.',
      'Keep three phase arrays and concatenate them at the end so the step order is by phase first.',
    ],
    explanation: 'The plan mirrors how you would sequence the work: first give every table an owner, then make that owner its only writer (this is what unblocks independent schema changes), then move readers to an API or to events depending on how many there are. Ordering by phase rather than by table means every table gets an owner before anyone starts building APIs.',
    skills: ['service-boundaries', 'architecture-review'],
  }),
  outputEx({
    slug: 'output-fan-in',
    title: 'Who depends on users?',
    code: code`
      const graph = { web: ['users', 'orders'], orders: ['users', 'users'], admin: ['users'], users: ['users'] };
      const callers = new Map();
      for (const [from, tos] of Object.entries(graph)) {
        for (const to of tos) {
          if (to === from) continue;
          if (!callers.has(to)) callers.set(to, new Set());
          callers.get(to).add(from);
        }
      }
      for (const [svc, set] of callers) console.log(svc, set.size, [...set].join(','));`,
    hints: ['Repeated calls and self-calls do not add callers.'],
    explanation: 'Users has three distinct callers (web, orders, admin); orders calling it twice and users calling itself add nothing. Orders has one caller. The map prints in insertion order, which is the order the callees were first seen.',
  }),
  parsonsEx({
    slug: 'parsons-cross-owner',
    title: 'Find foreign tables in one query',
    prompt: 'Arrange the lines into `foreignTables(query, ownership)`, which returns the sorted distinct tables the query\'s service does not own.',
    lines: [
      'function foreignTables(query, ownership) {',
      "  const ownerOf = (table) => ownership[table] ?? 'unowned';",
      '  const foreign = query.tables.filter((tb) => ownerOf(tb) !== query.service);',
      '  const distinct = [...new Set(foreign)];',
      '  return distinct.sort();',
      '}',
    ],
    distractors: ["  const foreign = query.tables.filter((tb) => ownerOf(tb) === query.service);"],
    hints: ['The helper must exist before the filter uses it.'],
    explanation: 'The owner helper treats unknown tables as unowned, the filter keeps tables owned by someone else, and a Set removes repeats before sorting. The distractor keeps the query\'s own tables, which reports the healthy part of the query instead of the coupling.',
    skills: ['data-transformation'],
  }),
  spotEx({
    slug: 'spot-fan-in-duplicates',
    title: 'Inflated fan-in',
    prompt: 'Billing calls tax three times in its call list and web calls tax once, so tax has two distinct callers, but the report says tax has a fan-in of 4. Click the buggy line.',
    code: code`
      function fanInCounts(graph) {
        const callers = new Map();
        for (const [from, tos] of Object.entries(graph)) {
          for (const to of tos) {
            if (to === from) continue;
            if (!callers.has(to)) callers.set(to, []);
            callers.get(to).push(from);
          }
        }
        return [...callers].map(([svc, list]) => [svc, list.length]);
      }`,
    bugLines: [6],
    hints: ['What container would drop repeated callers?'],
    explanation: 'Line 6 creates an array, so each repeated call pushes the same caller again (line 7 is fine once the container is right). Use a Set (`new Set()` with `.add(from)` and `.size`) so the count is distinct callers, which is what blast radius depends on.',
    skills: ['debugging'],
  }),
  fillEx({
    slug: 'fill-scc-canonical',
    title: 'Canonical SCC output',
    prompt: 'Complete the end of the SCC search so the output is canonical: only real cycles, members sorted, components sorted by first member.',
    template: 'if (comp.length > ___ || graph[v].includes(v)) out.push(comp.___());\n// after visiting every node:\nreturn out.sort((a, b) => (a[___] < b[0] ? -1 : 1));',
    blanks: [['1'], ['sort'], ['0']],
    hints: ['A single service is a cycle only when it calls itself.'],
    explanation: 'Components of one service are dropped unless they call themselves, members are sorted inside each component, and components are ordered by their first (smallest) member. That canonical form is what lets two different correct algorithms produce identical output.',
  }),
  matchEx({
    slug: 'match-data-remedy',
    title: 'Data smell and its remedy',
    prompt: 'Match each finding with the remedy you would propose first.',
    pairs: [
      ['Two services write the same table', 'Make one owner the only writer'],
      ['Two other services read the owner\'s table', 'Owner publishes change events'],
      ['One reporting job joins a foreign table', 'Call the owner\'s read API'],
      ['A table nobody claims', 'Assign an owner first'],
      ['Payments and orders call each other synchronously', 'Make one direction async'],
    ],
    hints: ['Ownership first, then writers, then readers.'],
    explanation: 'Each remedy removes one kind of coupling: ownership, write access, read access or a call cycle. Naming the remedy together with its cost (events bring lag, an API brings a runtime dependency) is what makes the answer sound deliberate.',
  }),
  writtenEx({
    slug: 'written-shared-orders',
    title: 'Mock answer: everyone reads orders',
    difficulty: 2,
    prompt:
      'Interviewer: **"Payments writes to our orders table, and search, support and finance query it directly. The orders team wants to split the address columns into their own table next quarter. What do you do?"**\n\n' +
      'Give your spoken answer (8 to 12 sentences): what you would do first, how each other service moves, and what you would accept as a cost.',
    starter: 'First:\n\nPayments:\n\nReaders:\n\nCosts I accept:\n',
    solution:
      'The schema change is blocked by coupling, so I would decouple before splitting the table, not try to coordinate a four-team release. First, payments: it should stop writing orders and call an orders endpoint such as "payment captured", so orders owns its status transitions and invariants. That alone means the orders team can change its schema without a payments deploy. Next the readers. Search and finance need bulk, slightly stale data, so orders would publish order change events through an outbox, and each keeps its own read model; that costs some lag, seconds for search and minutes for finance, which both can accept. Support needs a single order at a time, so a read API is simpler than another copy. While consumers migrate, I would keep a compatibility view with the old columns so nothing breaks mid-move, and I would watch the database logs to confirm no other service still queries the table directly before revoking its grants. Only then does the orders team split the addresses, now as an internal change. The costs I accept are eventual consistency for the readers, an event contract the orders team must now version, and a few weeks of migration before the split. The benefit is that every future orders schema change is a one-team change.',
    rubric: [
      { id: 'mid-writer-first', label: 'Mid bar: moves payments off direct writes first, giving orders single ownership.' },
      { id: 'mid-reader-remedy', label: 'Mid bar: moves readers to an API or events instead of keeping direct queries.' },
      { id: 'mid-sequence', label: 'Mid bar: decouples before the schema split rather than coordinating one big release.' },
      { id: 'mid-cost', label: 'Mid bar: names a real cost (lag, an event contract to version).' },
      { id: 'senior-per-reader', label: 'Senior bar: chooses the remedy per reader by its needs (bulk and stale vs single and fresh).' },
      { id: 'senior-verify-revoke', label: 'Senior bar: verifies no direct access remains (logs, compatibility view) before revoking grants.' },
    ],
    hints: ['Writers, then readers, then the schema change.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Choosing a remedy per consumer, and proving the old access path is unused before cutting it, are the habits that make decoupling safe rather than a new outage.',
    skills: ['service-boundaries', 'schema-design'],
  }),
]);

export default module_(M, 'Architecture Smells', [distributedMonolith, dataSmells]);
