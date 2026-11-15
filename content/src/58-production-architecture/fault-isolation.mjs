import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, rubric, fnv1a, FNV_SRC } from './_pa.mjs';

const M = 'fault-isolation';

// ---------- build-time references ----------
function shuffleRef(tenantId, nodes, k) {
  const scored = nodes.map((node) => ({ node, score: fnv1a(tenantId + ':' + node) }));
  scored.sort((a, b) => a.score - b.score || (a.node < b.node ? -1 : 1));
  return scored.slice(0, k).map((s) => s.node).sort();
}
function overlapRef(a, b) {
  const shared = a.filter((n) => b.includes(n)).sort();
  return { shared, full: a.length === b.length && shared.length === a.length };
}
function probRef(n, k) {
  if (k > n || k < 0) return null;
  let c = 1;
  for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i;
  const combos = Math.round(c);
  return { combos, percent: Math.round((100 / combos) * 1e4) / 1e4 };
}
function blastRef(assignments, failed) {
  const down = [];
  const degraded = [];
  const tenants = Object.keys(assignments).sort();
  for (const tn of tenants) {
    const nodes = assignments[tn];
    const dead = nodes.filter((n) => failed.includes(n)).length;
    if (dead === nodes.length && dead > 0) down.push(tn);
    else if (dead > 0) degraded.push(tn);
  }
  return { down, degraded, percentDown: tenants.length ? Math.round((down.length / tenants.length) * 1000) / 10 : 0 };
}
function placeRef(tenants, cells, capacity) {
  const used = Object.fromEntries(cells.map((c) => [c, 0]));
  const placements = {};
  const overflow = [];
  const order = [...tenants].sort((a, b) => b.load - a.load || (a.id < b.id ? -1 : 1));
  for (const tn of order) {
    const cell = cells.find((c) => used[c] + tn.load <= capacity);
    if (cell === undefined) overflow.push(tn.id);
    else {
      placements[tn.id] = cell;
      used[cell] += tn.load;
    }
  }
  return { placements, overflow, used };
}
function lkgRef(fetches, now, maxStaleMs) {
  let best = null;
  for (const f of fetches) if (f.ok && f.at <= now && (!best || f.at > best.at)) best = f;
  if (!best) return { version: null, ageMs: null, mode: 'no-config' };
  const ageMs = now - best.at;
  return { version: best.version, ageMs, mode: ageMs <= maxStaleMs ? 'fresh' : 'stale-lkg' };
}
function hazardsRef(services) {
  const byName = new Map(services.map((s) => [s.name, s]));
  const out = [];
  for (const s of services) {
    if (s.plane !== 'data') continue;
    const found = new Set();
    const seen = new Set([s.name]);
    const stack = [s.name];
    while (stack.length) {
      const cur = byName.get(stack.pop());
      for (const d of cur.deps) {
        if (!d.hard || seen.has(d.name) || !byName.has(d.name)) continue;
        seen.add(d.name);
        if (byName.get(d.name).plane === 'control') found.add(d.name);
        else stack.push(d.name);
      }
    }
    if (found.size) out.push({ service: s.name, controlDeps: [...found].sort() });
  }
  return out;
}
function azCapRef(plan) {
  const survivingQps = (plan.azs - 1) * plan.perAz * plan.perInstanceQps;
  const shortfallQps = Math.max(0, plan.peakQps - survivingQps);
  let recoversInMin = 0;
  if (shortfallQps > 0) recoversInMin = plan.mode === 'reactive' && plan.controlPlaneUp ? plan.bootMin : null;
  return { survivingQps, shortfallQps, recoversInMin };
}

const NODES = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8'];

// ---------- Lesson 1: cells and shuffle sharding ----------

const cells = lesson('cells', 'Cell-based architecture and shuffle sharding', `
## Limit how much one failure can touch

A **cell** is a complete copy of the stack (app servers, database, queues) serving a subset of tenants, behind a thin router that knows which cell each tenant lives in. A bad deploy, a poison request or a runaway tenant takes down **one cell**, not the product. The **blast radius** is the share of tenants in that cell. Deploys roll cell by cell, so the first cell is a real canary. The cost is duplication and a routing layer that must itself be very simple and very available.

**Shuffle sharding** goes further inside a shared pool. Give each tenant a random-looking subset of \`k\` nodes out of \`n\`. A poison tenant can kill only its own \`k\` nodes, and another tenant is fully down only if all of *its* nodes are among them. With 8 nodes and 2 per tenant there are C(8, 2) = 28 possible pairs, so two given tenants share both nodes with probability 1/28, about 3.6%. The assignment must be deterministic (a hash, not \`Math.random()\`) so every router agrees.

**Tenancy tiers** decide what is shared at all. Course 31 (multi-tenancy) built the **pool** model: shared tables scoped by \`tenant_id\`. A **bridge** model shares compute but gives each tenant its own schema or database. A **silo** gives an enterprise tenant its own cell. Many SaaS products offer all three by plan, and moving a large tenant into a dedicated tier live is a whale-tenant follow-up (course 61). Placing tenants into cells by load is a bin-packing problem, the challenge below.

### Worked example: a deterministic shuffle shard

\`\`\`js
function shuffleShard(tenantId, nodes, k) {
  const scored = nodes.map((node) => ({ node, score: fnv1a(tenantId + ':' + node) }));
  scored.sort((a, b) => a.score - b.score || (a.node < b.node ? -1 : 1));
  return scored.slice(0, k).map((s) => s.node).sort();
}
\`\`\`

Line by line: hash the tenant together with each node so every tenant gets its own ranking, sort by that score (node name breaks ties), keep the first \`k\`, and sort the result for a stable answer. This is rendezvous (highest-random-weight) hashing applied per tenant. Here the "nodes" and "cells" are simulated data: no real cluster is involved.

### How this comes up in the interview

| Interviewer asks | What they listen for |
|---|---|
| "One tenant's traffic took everyone down. Prevent it." | Cells or shuffle sharding, with the resulting blast radius as a number |
| "How do you put tenants into cells?" | Placement by load with headroom, whale tenants handled separately |

### Common mistakes

- Hashing only the node name, so every tenant gets the same nodes.
- Making the cell router smart (calling databases, doing auth), so it becomes the shared failure.
- Quoting "isolation" without the blast radius number.
- Packing cells to 100%, leaving no room for a tenant to grow or for a cell to absorb a neighbor.
`, [
  quiz({
    slug: 'quiz-cell-blast-radius',
    prompt: 'A SaaS product runs 10 equal cells. A bad configuration push reaches the first cell and takes it down before the rollout stops. Roughly what share of tenants is affected?',
    options: ['About 10%', 'About 50%', 'All of them', 'None, cells cannot fail'],
    answer: 0,
    hints: ['How many cells did the push reach?'],
    explanation: 'Each cell serves about a tenth of tenants, and the rollout reached one cell. That is the point of cells: deploying cell by cell makes the first cell a canary whose failure is bounded.',
    skills: ['fault-isolation'],
  }),
  quiz({
    slug: 'quiz-tenancy-tiers',
    prompt: 'An enterprise customer requires that no other customer\'s workload can affect theirs and that their data sits in its own database. Which tenancy tier fits?',
    options: [
      'Silo: a dedicated cell or stack for that tenant',
      'Pool: shared tables scoped by tenant_id',
      'Bridge: shared compute, a schema per tenant',
      'Pool with a larger rate limit and a priority queue for that tenant',
    ],
    answer: 0,
    hints: ['Which tier shares nothing that the customer is worried about?'],
    explanation: 'Only a silo isolates compute and data. Pool (course 31\'s tenant scoping) shares everything and relies on correct scoping; bridge separates data but still shares compute, so a noisy neighbor can still hurt. Silos cost the most, so they are usually tied to an enterprise plan.',
    skills: ['fault-isolation', 'authorization'],
  }),
  flashcard({
    slug: 'card-shuffle-shard',
    front: 'What does shuffle sharding guarantee, and what is the full-overlap probability for k of n nodes?',
    back: 'Each tenant gets its own deterministic subset of k nodes, so a poison tenant only harms tenants that share **all** its nodes. Two given tenants fully overlap with probability **1 / C(n, k)** (1/28 for 2 of 8).',
    explanation: 'Raising k makes each tenant more resilient to node loss; raising n makes full overlap rarer. The numbers let you choose both.',
  }),
  stepsEx({
    slug: 'worked-cell-design',
    title: 'Cells for a project-management SaaS',
    prompt: 'Interviewer: "A single tenant\'s bulk import took down our whole platform last month. How would you redesign so that can\'t happen again?" Predict each step.',
    steps: [
      { text: 'Name the failure: one tenant\'s load (or one bad request) exhausted a shared pool. The goal is to bound the blast radius.',
        question: 'What is the structural change?', options: ['Split into cells, each a full stack serving a subset of tenants, behind a thin router', 'Add more app servers to the shared pool', 'Move to microservices'], answer: 0 },
      { text: 'Cells: each has its own app tier, database and queue. A routing table maps tenant to cell. 20 cells means one tenant can affect at most 5% of tenants.',
        question: 'How should the router decide the cell?', options: ['A small, cached tenant-to-cell table, with no calls to cell databases', 'Ask each cell whether it has the tenant, then cache the answer per request', 'Hash the request URL'], answer: 0 },
      { text: 'The router must be simpler than anything behind it: a lookup in a replicated, cached table. Cells receive deploys one at a time, so the first cell is the canary.',
        question: 'A tenant grows to 40% of a cell\'s capacity. What do you do?', options: ['Move it to its own cell (a silo tier)', 'Let it share; isolation already exists', 'Rate-limit every other tenant in the cell'], answer: 0 },
      { text: 'Large tenants get dedicated cells (moving them live is its own problem: a freeze window and a copy, covered in course 61). Placement of new tenants uses load with headroom, so no cell is packed full. Close with the numbers: blast radius per cell, router availability target, and the extra cost of N smaller copies.' },
    ],
    hints: ['Bound the blast radius, then keep the router dumb.'],
    explanation: 'Cells turn a platform-wide outage into a bounded one, and the answer is strong when it gives the blast radius as a number, keeps the router trivially simple, and has a plan for tenants that outgrow a shared cell.',
    skills: ['fault-isolation', 'system-design'],
  }),
  fnEx({
    slug: 'shuffle-shard',
    title: 'Deterministic shuffle sharding',
    prompt:
      'Export `shuffleShard(tenantId, nodes, k)`. Score each node with `fnv1a(tenantId + \':\' + node)` using this function (copy it into your file):\n\n```js\n' + FNV_SRC + '\n```\n\n' +
      'Sort nodes by ascending score (ties by node name), keep the first `k` (all of them if `k` exceeds the count), and return them sorted by name.',
    fn: 'shuffleShard',
    cases: [['acme', NODES, 2], ['globex', NODES, 2], ['stark', NODES, 2], ['initech', NODES, 3], ['acme', ['a', 'b'], 5], ['hooli', NODES, 1]].map((args) => ({ args, expect: shuffleRef(...args) })),
    starter: FNV_SRC + '\n\n' + S('shuffleShard(tenantId, nodes, k)'),
    solution: FNV_SRC + '\n\n' + code`
      export function shuffleShard(tenantId, nodes, k) {
        const scored = nodes.map((node) => ({ node, score: fnv1a(tenantId + ':' + node) }));
        scored.sort((a, b) => a.score - b.score || (a.node < b.node ? -1 : 1));
        return scored.slice(0, k).map((s) => s.node).sort();
      }
    `,
    hints: ['Hash the tenant and the node together.', 'Sort a copy, not the caller\'s array.'],
    explanation: 'Because the score mixes the tenant into the hash, each tenant gets its own ranking of the same nodes, and any router can recompute it without coordination. Note that `globex` and `stark` happen to get the same pair: full overlap is rare (about 1 in 28 here) but not impossible, which is why the next drill measures it.',
    skills: ['fault-isolation', 'partitioning'],
    reviewOf: ref(M, 'cells', 'place-tenants'),
  }),
  fnEx({
    slug: 'overlap',
    title: 'Shared nodes between two tenants',
    prompt: 'Export `overlap(a, b)` for two node lists. Return `{ shared, full }` where `shared` is the sorted list of nodes in both, and `full` is true when both lists have the same length and every node is shared.',
    fn: 'overlap',
    cases: [[['n2', 'n3'], ['n1', 'n3']], [['n6', 'n7'], ['n7', 'n6']], [['n1', 'n2'], ['n3', 'n4']], [['n1', 'n2', 'n3'], ['n1', 'n2']]].map((args) => ({ args, expect: overlapRef(...args) })),
    starter: S('overlap(a, b)'),
    solution: code`
      export function overlap(a, b) {
        const shared = a.filter((n) => b.includes(n)).sort();
        return { shared, full: a.length === b.length && shared.length === a.length };
      }
    `,
    hints: ['A superset is not a full overlap.', "`shared = a.filter((n) => b.includes(n))`, de-duplicated and sorted. `full` needs `a.length === b.length` and `shared.length === a.length`."],
    explanation: 'A partial overlap means a poison tenant degrades its neighbor (some nodes lost) but does not take it down. Full overlap is the case that defeats shuffle sharding, so it is the one worth counting.',
    skills: ['fault-isolation'],
  }),
  fnEx({
    slug: 'full-overlap-probability',
    title: 'How rare is full overlap?',
    prompt: 'Export `fullOverlapProbability(n, k)`: the chance that two tenants with random k-of-n shards get exactly the same nodes is 1 / C(n, k). Compute `combos = C(n, k)` with the multiplicative loop `c = c * (n - k + i) / i` for i = 1..k, then `Math.round` it. Return `{ combos, percent }` where `percent = 100 / combos` rounded to 4 decimals (`Math.round(x * 1e4) / 1e4`). Return `null` if `k > n`.',
    fn: 'fullOverlapProbability',
    cases: [[8, 2], [8, 4], [100, 5], [4, 4], [3, 5]].map((args) => ({ args, expect: probRef(...args) })),
    starter: S('fullOverlapProbability(n, k)'),
    solution: code`
      export function fullOverlapProbability(n, k) {
        if (k > n || k < 0) return null;
        let c = 1;
        for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i;
        const combos = Math.round(c);
        return { combos, percent: Math.round((100 / combos) * 1e4) / 1e4 };
      }
    `,
    hints: ['C(8, 2) is 28.', 'The multiplicative form stays an integer after each step.'],
    explanation: 'With 100 nodes and 5 per tenant there are about 75 million possible shards, so two tenants share all five nodes with probability around 0.0000013% (it rounds to 0 at four decimals). Small increases in k buy huge reductions in correlated failure, which is the argument for shuffle sharding over fixed shards.',
    skills: ['fault-isolation', 'problem-solving'],
  }),
  fnEx({
    slug: 'tenant-blast-radius',
    title: 'Which tenants does a node failure take down?',
    prompt: 'Export `blastRadius(assignments, failedNodes)`. `assignments` maps tenant id to its node list. A tenant is **down** if all of its nodes failed, **degraded** if some did. Return `{ down, degraded, percentDown }` with both lists sorted and `percentDown = down / tenants * 100` rounded to one decimal (0 when there are no tenants).',
    fn: 'blastRadius',
    cases: [
      [{ acme: ['n2', 'n3'], globex: ['n6', 'n7'], stark: ['n6', 'n7'], initech: ['n5', 'n8'] }, ['n6', 'n7']],
      [{ acme: ['n2', 'n3'], globex: ['n6', 'n7'], stark: ['n6', 'n7'], initech: ['n5', 'n8'] }, ['n3', 'n5']],
      [{ a: ['x'], b: ['y'], c: ['x', 'y'] }, ['x']],
      [{}, ['n1']],
    ].map((args) => ({ args, expect: blastRef(...args) })),
    starter: S('blastRadius(assignments, failedNodes)'),
    solution: code`
      export function blastRadius(assignments, failedNodes) {
        const tenants = Object.keys(assignments).sort();
        const down = [];
        const degraded = [];
        for (const tenant of tenants) {
          const nodes = assignments[tenant];
          const dead = nodes.filter((n) => failedNodes.includes(n)).length;
          if (dead > 0 && dead === nodes.length) down.push(tenant);
          else if (dead > 0) degraded.push(tenant);
        }
        const percentDown = tenants.length ? Math.round((down.length / tenants.length) * 1000) / 10 : 0;
        return { down, degraded, percentDown };
      }
    `,
    hints: ['Count how many of each tenant\'s nodes are in the failed list.', "With a Set of the failed nodes, a tenant is down when every one of its nodes is in it and degraded when only some are. Divide the down count by the number of tenants for the percentage."],
    explanation: 'Losing n6 and n7 takes down exactly the two tenants that fully overlap on them; losing n3 and n5 only degrades two tenants, because each still has a healthy node. That difference, down versus degraded, is what shuffle sharding buys.',
    skills: ['fault-isolation'],
  }),
  outputEx({
    slug: 'output-shuffle-pairs',
    title: 'Shuffle-shard assignments',
    code: FNV_SRC + '\n' + code`
      const nodes = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8'];
      const shard = (t) => nodes.map((n) => [n, fnv1a(t + ':' + n)]).sort((a, b) => a[1] - b[1]).slice(0, 2).map((x) => x[0]).sort();
      for (const t of ['acme', 'globex', 'stark']) console.log(t, shard(t).join(' '));
      const [g, s] = [shard('globex'), shard('stark')];
      console.log('globex/stark full overlap:', g.join() === s.join());`,
    hints: ['Each tenant gets the 2 lowest-scoring nodes for its own hash.'],
    explanation: 'Each tenant gets its own pair, and here `globex` and `stark` land on the same two nodes, the roughly 1-in-28 case. In production you would detect such pairs and keep the probability low with larger n or k.',
  }),
  parsonsEx({
    slug: 'parsons-shuffle-shard',
    title: 'Build the shuffle shard',
    prompt: 'Arrange the lines into `shuffleShard(tenantId, nodes, k)` (assume `fnv1a` is defined).',
    lines: [
      'function shuffleShard(tenantId, nodes, k) {',
      "  const scored = nodes.map((node) => ({ node, score: fnv1a(tenantId + ':' + node) }));",
      '  scored.sort((a, b) => a.score - b.score || (a.node < b.node ? -1 : 1));',
      '  const chosen = scored.slice(0, k).map((s) => s.node);',
      '  return chosen.sort();',
      '}',
    ],
    distractors: ['  const scored = nodes.map((node) => ({ node, score: fnv1a(node) }));'],
    hints: ['The tenant id must be part of the hash.'],
    explanation: 'Score, sort, take k, sort for output. The distractor hashes only the node, which gives every tenant the same k nodes, so one poison tenant would take everyone down.',
    skills: ['fault-isolation'],
  }),
  spotEx({
    slug: 'spot-any-node-down',
    title: 'Every tenant reported down',
    prompt: 'Tenant `acme` uses nodes n2 and n3. Only n3 failed, so `acme` should be degraded, but the report lists it as down, the `degraded` list is always empty, and the incident is escalated as a full outage. Click the lines that must change.',
    code: code`
      function classify(assignments, failed) {
        const down = [], degraded = [];
        for (const [tenant, nodes] of Object.entries(assignments)) {
          const dead = nodes.filter((n) => failed.includes(n)).length;
          if (dead > 0) down.push(tenant);
          else if (dead === nodes.length) degraded.push(tenant);
        }
        return { down, degraded };
      }`,
    bugLines: [5, 6],
    hints: ['When is a tenant fully down, and when only degraded?'],
    explanation: 'The two conditions are swapped. Line 5 calls a tenant down as soon as any node failed, and line 6 can then never mark anyone degraded. Down needs every node dead (`dead === nodes.length`); degraded is `dead > 0` otherwise.',
    skills: ['debugging', 'fault-isolation'],
  }),
  matchEx({
    slug: 'match-tenancy-tiers',
    title: 'Isolation options',
    prompt: 'Match each tenant isolation option (the three tenancy tiers plus cells) with what it shares.',
    pairs: [
      ['Pool', 'Everything, scoped by tenant_id'],
      ['Bridge', 'Compute, with a schema per tenant'],
      ['Silo', 'Nothing: a dedicated stack'],
      ['Cells', 'A full stack per group of tenants'],
    ],
    hints: ['For each option, ask whether the stack is shared by all tenants, by a group of tenants, or by one tenant.'],
    explanation: 'Pool is cheapest and relies on correct scoping (course 31). Bridge isolates data, silo isolates everything, and cells are a middle ground that bounds blast radius for many tenants at once.',
  }),
  fnEx({
    slug: 'place-tenants',
    title: 'Challenge: place tenants into cells',
    difficulty: 3,
    prompt:
      'Export `placeTenants(tenants, cells, capacity)`. `tenants` is `[{ id, load }]`; `cells` is an array of cell names; every cell has the same `capacity`.\n\n' +
      'Use **first-fit decreasing**: process tenants by load descending (ties by id ascending); put each into the first cell, in the given order, where `used + load <= capacity`; if none fits, add its id to `overflow`.\n\n' +
      'Return `{ placements, overflow, used }`: `placements` maps tenant id to cell, `overflow` lists ids in processing order, and `used` maps **every** cell to its total load.',
    fn: 'placeTenants',
    cases: [
      [[{ id: 'a', load: 30 }, { id: 'b', load: 50 }, { id: 'c', load: 20 }, { id: 'd', load: 40 }, { id: 'e', load: 60 }], ['cell-1', 'cell-2'], 100],
      [[{ id: 'whale', load: 120 }, { id: 'x', load: 10 }, { id: 'y', load: 10 }], ['c1', 'c2'], 100],
      [[{ id: 'b', load: 25 }, { id: 'a', load: 25 }, { id: 'c', load: 25 }, { id: 'd', load: 50 }], ['p', 'q', 'r'], 50],
      [[], ['c1'], 10],
    ].map((args) => ({ args, expect: placeRef(...args) })),
    starter: S('placeTenants(tenants, cells, capacity)'),
    solution: code`
      export function placeTenants(tenants, cells, capacity) {
        const used = Object.fromEntries(cells.map((c) => [c, 0]));
        const placements = {};
        const overflow = [];
        const order = [...tenants].sort((a, b) => b.load - a.load || (a.id < b.id ? -1 : 1));
        for (const tenant of order) {
          const cell = cells.find((c) => used[c] + tenant.load <= capacity);
          if (cell === undefined) {
            overflow.push(tenant.id);
          } else {
            placements[tenant.id] = cell;
            used[cell] += tenant.load;
          }
        }
        return { placements, overflow, used };
      }
    `,
    hints: ['Sort a copy of the tenants: biggest first, then by id.', 'Initialize `used` for every cell, even empty ones.', 'A tenant bigger than a whole cell always overflows.'],
    explanation: 'Placing big tenants first leaves the small ones to fill the gaps, which is why first-fit decreasing packs far better than arrival order. The overflow list is the real output for an architect: a whale that no shared cell can hold needs a silo of its own, and a full set of cells means it is time to add one.',
    skills: ['fault-isolation', 'problem-solving'],
  }),
]);

// ---------- Lesson 2: static stability ----------

const staticStability = lesson('static-stability', 'Static stability and control-plane independence', `
## Keep serving when the thing that changes things is down

Split every system into two planes:

- The **data plane** serves requests: app servers, load balancers, the database path.
- The **control plane** changes the data plane: deploy systems, autoscalers, config and feature-flag services, service discovery registries, the cloud provider's "launch instance" API.

Control planes are more complex, change more often, and fail more often. A **statically stable** data plane keeps doing what it was doing when the control plane is down. Concretely:

- Instances keep the **last-known-good (LKG)** config in memory and keep serving it when the config service is unreachable, instead of failing closed when a cache TTL expires.
- Capacity for an AZ loss is **pre-provisioned**, not "the autoscaler will launch more", because launching instances is a control-plane action that may be impaired by the same event.
- Nothing on the request path makes a **hard** call to a control-plane service. Secrets, discovery and flags are cached locally with fallbacks.

### Worked example: last-known-good config

\`\`\`js
function lkgConfig(fetches, now, maxStaleMs) {
  let best = null;
  for (const f of fetches) if (f.ok && f.at <= now && (!best || f.at > best.at)) best = f;
  if (!best) return { version: null, ageMs: null, mode: 'no-config' };
  const ageMs = now - best.at;
  return { version: best.version, ageMs, mode: ageMs <= maxStaleMs ? 'fresh' : 'stale-lkg' };
}
\`\`\`

Line by line: find the latest successful fetch, and if the config is older than the freshness limit, **keep serving it** but report \`stale-lkg\` so an alert fires. Only an instance that never got any config cannot serve, which is why new instances cannot boot during a config outage, and why existing capacity matters. Course 62's flag-service case builds a full config client on this idea.

The fleets in this lesson are simulations over tick indexes, not real infrastructure.

### How this comes up in the interview

| Interviewer asks | What they listen for |
|---|---|
| "Your config service is down for two hours. What still works?" | Existing instances serve LKG; new capacity cannot boot; alerts on staleness |
| "What does your request path depend on?" | Hard versus soft dependencies, control versus data plane |

### Common mistakes

- Treating a config cache TTL as "stop serving after expiry" (fail closed) when the safe behavior is fail static.
- Relying on autoscaling to replace a lost AZ during the very event that impairs the launch API.
- Putting a synchronous call to a secrets or discovery service on every request.
- Never testing the control-plane-down case, so the first test is a real outage.
`, [
  quiz({
    slug: 'quiz-control-plane',
    prompt: 'Which of these is a control-plane dependency that should never be a hard dependency of serving a request?',
    options: [
      'Fetching the latest feature-flag config from the flag service on each request',
      'Reading the order from the primary database',
      'Writing to the request log buffer in memory',
      'Checking the user\'s session in a local cache',
    ],
    answer: 0,
    hints: ['Which service exists to change the system rather than to serve it?'],
    explanation: 'The flag service changes behavior; it does not serve users. Calling it synchronously per request makes every flag-service hiccup a user-facing outage. Cache flags in the instance and keep the last-known-good values when the service is unreachable.',
    skills: ['fault-isolation', 'reliability'],
  }),
  flashcard({
    slug: 'card-static-stability',
    front: 'What does "statically stable" mean for a data plane?',
    back: 'It keeps serving with its current state (config, capacity, endpoints) when the control plane is impaired, without needing to change anything. Changes wait; serving does not.',
    explanation: 'The key design moves are last-known-good config, pre-provisioned capacity, and no hard request-path calls to control-plane services.',
  }),
  stepsEx({
    slug: 'worked-config-outage',
    title: 'The config service is down for two hours',
    prompt: 'Interviewer: "Your central config service goes down for two hours at peak. Walk me through what still works." Predict each step.',
    steps: [
      { text: 'Start with the running instances. Each fetched config at boot and refreshes every 30 seconds into memory.',
        question: 'What should a running instance do when refreshes start failing?', options: ['Keep serving its last-known-good config and emit a staleness metric', 'Stop serving once its cached config is older than 5 minutes, to be safe', 'Restart to force a fresh fetch'], answer: 0 },
      { text: 'Fail static: keep the LKG config, alert when its age passes a threshold. Restarting would be the worst move, because a restarted instance cannot fetch config at all.',
        question: 'An instance crashes during the outage. What happens to its replacement?', options: ['It cannot boot without config, so capacity shrinks until the service returns', 'It boots normally', 'It copies config from the load balancer'], answer: 0 },
      { text: 'New instances need config to start, so the fleet can only shrink during the outage. That is why capacity for losing an AZ is pre-provisioned, and why some teams bake a default config into the image as a fallback.',
        question: 'What cannot happen during the outage?', options: ['Config changes, including emergency kill switches', 'Serving reads', 'Writing orders, which need the latest config values'], answer: 0 },
      { text: 'Requests keep working; config changes do not, including a kill switch someone needs mid-incident. Mitigations: a break-glass path to push config (for example a file in object storage the instances also poll), staleness alerts, and a regular game day that turns the config service off on purpose.' },
    ],
    hints: ['Running instances, replacement instances, then changes.'],
    explanation: 'The answer separates what keeps working (serving, with stale config), what degrades (capacity, because replacements cannot boot), and what stops (changes). Naming the break-glass path for emergency changes is the follow-up most candidates miss.',
    skills: ['fault-isolation', 'reliability'],
  }),
  fnEx({
    slug: 'lkg-config',
    title: 'Serve the last-known-good config',
    prompt: "Export `lkgConfig(fetches, now, maxStaleMs)`. `fetches` is `[{ at, ok, version }]` in any order. Use the successful fetch (`ok`) with the largest `at <= now`. If there is none, return `{ version: null, ageMs: null, mode: 'no-config' }`. Otherwise return `{ version, ageMs: now - at, mode }` with mode `'fresh'` when `ageMs <= maxStaleMs`, else `'stale-lkg'` (still served).",
    fn: 'lkgConfig',
    cases: [
      [[{ at: 0, ok: true, version: 'v1' }, { at: 30, ok: true, version: 'v2' }, { at: 60, ok: false, version: null }], 70, 60],
      [[{ at: 0, ok: true, version: 'v1' }, { at: 30, ok: true, version: 'v2' }, { at: 60, ok: false, version: null }, { at: 90, ok: false, version: null }], 200, 60],
      [[{ at: 5, ok: false, version: null }], 10, 60],
      [[{ at: 100, ok: true, version: 'v9' }, { at: 50, ok: true, version: 'v8' }], 80, 60],
      [[], 0, 10],
    ].map((args) => ({ args, expect: lkgRef(...args) })),
    starter: S('lkgConfig(fetches, now, maxStaleMs)'),
    solution: code`
      export function lkgConfig(fetches, now, maxStaleMs) {
        let best = null;
        for (const f of fetches) {
          if (f.ok && f.at <= now && (!best || f.at > best.at)) best = f;
        }
        if (!best) return { version: null, ageMs: null, mode: 'no-config' };
        const ageMs = now - best.at;
        return { version: best.version, ageMs, mode: ageMs <= maxStaleMs ? 'fresh' : 'stale-lkg' };
      }
    `,
    hints: ['Ignore failed fetches and fetches in the future.', "From the fetches with `ok && at <= now`, pick the one with the largest `at`. Its age is `now - at`; compare it with `maxStaleMs` to choose the mode named in the prompt."],
    explanation: 'A stale config is almost always better than no service. The `stale-lkg` mode keeps the instance serving while making the staleness visible, so the alert fires but customers do not notice. Only `no-config` (an instance that never fetched) cannot serve.',
    skills: ['fault-isolation', 'caching'],
    reviewOf: ref(M, 'static-stability', 'simulate-control-plane-outage'),
  }),
  fnEx({
    slug: 'control-plane-hazards',
    title: 'Hard dependencies on the control plane',
    prompt:
      'Export `controlPlaneHazards(services)`. Each service is `{ name, plane: \'data\' | \'control\', deps: [{ name, hard }] }`. For each **data-plane** service, follow **hard** dependencies transitively through data-plane services and collect every control-plane service reached (stop at control-plane services; ignore unknown names). Use a visited set: dependency graphs can have cycles.\n\n' +
      'Return `[{ service, controlDeps }]` for data-plane services with at least one, in input order, with `controlDeps` sorted.',
    fn: 'controlPlaneHazards',
    cases: [
      [[
        { name: 'api', plane: 'data', deps: [{ name: 'orders-db', hard: true }, { name: 'flags', hard: false }, { name: 'auth', hard: true }] },
        { name: 'auth', plane: 'data', deps: [{ name: 'secrets', hard: true }] },
        { name: 'orders-db', plane: 'data', deps: [] },
        { name: 'flags', plane: 'control', deps: [] },
        { name: 'secrets', plane: 'control', deps: [] },
        { name: 'deployer', plane: 'control', deps: [{ name: 'api', hard: true }] },
      ]],
      [[
        { name: 'a', plane: 'data', deps: [{ name: 'b', hard: true }] },
        { name: 'b', plane: 'data', deps: [{ name: 'a', hard: true }, { name: 'discovery', hard: true }, { name: 'ghost', hard: true }] },
        { name: 'discovery', plane: 'control', deps: [] },
      ]],
      [[{ name: 'web', plane: 'data', deps: [{ name: 'config', hard: false }] }, { name: 'config', plane: 'control', deps: [] }]],
    ].map((args) => ({ args, expect: hazardsRef(...args) })),
    starter: S('controlPlaneHazards(services)'),
    solution: code`
      export function controlPlaneHazards(services) {
        const byName = new Map(services.map((s) => [s.name, s]));
        const out = [];
        for (const s of services) {
          if (s.plane !== 'data') continue;
          const found = new Set();
          const seen = new Set([s.name]);
          const stack = [s.name];
          while (stack.length) {
            const current = byName.get(stack.pop());
            for (const d of current.deps) {
              if (!d.hard || seen.has(d.name) || !byName.has(d.name)) continue;
              seen.add(d.name);
              if (byName.get(d.name).plane === 'control') found.add(d.name);
              else stack.push(d.name);
            }
          }
          if (found.size) out.push({ service: s.name, controlDeps: [...found].sort() });
        }
        return out;
      }
    `,
    hints: ['Depth-first search from each data-plane service over hard edges only.', 'Mark a node as seen before pushing it, so cycles end.'],
    explanation: 'The API looks clean until you follow auth, which hard-depends on the secrets service: a secrets outage becomes a login outage. Soft dependencies (flags with a fallback) are fine. The cycle case terminates because each node is visited once.',
    skills: ['fault-isolation', 'problem-solving'],
  }),
  fnEx({
    slug: 'capacity-after-az-loss',
    title: 'Pre-provisioned or reactive?',
    prompt:
      "Export `capacityAfterAzLoss(plan)`. `plan` is `{ azs, perAz, perInstanceQps, peakQps, mode: 'pre-provisioned' | 'reactive', bootMin, controlPlaneUp }`. After one AZ fails, `survivingQps = (azs - 1) * perAz * perInstanceQps` and `shortfallQps = max(0, peakQps - survivingQps)`.\n\n" +
      "`recoversInMin` is 0 with no shortfall; with a shortfall it is `bootMin` when mode is `'reactive'` and the control plane is up (new instances can launch), otherwise `null` (no automatic recovery). Return `{ survivingQps, shortfallQps, recoversInMin }`.",
    fn: 'capacityAfterAzLoss',
    cases: [
      { azs: 3, perAz: 18, perInstanceQps: 350, peakQps: 12000, mode: 'pre-provisioned', bootMin: 8, controlPlaneUp: false },
      { azs: 3, perAz: 12, perInstanceQps: 350, peakQps: 12000, mode: 'reactive', bootMin: 8, controlPlaneUp: true },
      { azs: 3, perAz: 12, perInstanceQps: 350, peakQps: 12000, mode: 'reactive', bootMin: 8, controlPlaneUp: false },
      { azs: 2, perAz: 10, perInstanceQps: 500, peakQps: 6000, mode: 'pre-provisioned', bootMin: 8, controlPlaneUp: true },
    ].map((p) => ({ args: [p], expect: azCapRef(p) })),
    starter: S('capacityAfterAzLoss(plan)'),
    solution: code`
      export function capacityAfterAzLoss(plan) {
        const survivingQps = (plan.azs - 1) * plan.perAz * plan.perInstanceQps;
        const shortfallQps = Math.max(0, plan.peakQps - survivingQps);
        let recoversInMin = 0;
        if (shortfallQps > 0) recoversInMin = plan.mode === 'reactive' && plan.controlPlaneUp ? plan.bootMin : null;
        return { survivingQps, shortfallQps, recoversInMin };
      }
    `,
    hints: ['Reactive recovery needs the launch API, which is a control plane.'],
    explanation: 'The reactive plan is cheaper and recovers in 8 minutes on a normal day, but a regional event that knocks out an AZ often impairs the control plane too, and then it never recovers on its own. Pre-provisioning (from the AZ-loss formula in the capacity module) costs more every day and needs nothing during the incident.',
    skills: ['fault-isolation', 'capacity-estimation'],
  }),
  writtenEx({
    slug: 'written-config-outage',
    title: 'Mock answer: the config service is down',
    difficulty: 2,
    prompt: 'Interviewer: **"Your central config and feature-flag service is down for two hours at peak traffic. What still works, what breaks, and what would you change in the design?"** Write your spoken answer (8 to 12 sentences).',
    starter: 'What keeps working:\n\nWhat degrades:\n\nWhat stops:\n\nDesign changes:\n\nHow we would test it:\n',
    solution:
      'Running instances keep serving, because each holds its last-known-good config and flags in memory and refreshes in the background; when refreshes fail they fail static and emit a config-age metric, and we alert when the age passes, say, 10 minutes. What degrades is capacity: an instance that crashes cannot be replaced, because a new instance needs config to boot, so the fleet can only shrink for two hours. That is why our AZ-loss headroom is pre-provisioned rather than reactive, and I would also bake a recent default config into the image so a new instance can start in a degraded but safe mode. What stops is change: no config pushes, no flag flips, including the kill switch someone might need during an unrelated incident. I would add a break-glass path, such as a signed config file in object storage that instances also poll. I would audit the request path for hard dependencies on control-plane services (secrets, discovery, flags) and make each one cached with a fallback. Finally, I would run a game day that blocks the config service in one cell to prove all this, rather than trusting the design on paper.',
    rubric: rubric([
      ['mid-lkg', 'Mid bar: running instances keep serving the last-known-good config instead of failing closed.'],
      ['mid-alert', 'Mid bar: makes staleness visible with a metric or alert.'],
      ['mid-boot', 'Mid bar: notes that new instances cannot start without config, so capacity shrinks.'],
      ['senior-preprovision', 'Senior bar: ties this to pre-provisioned capacity or a baked-in default config.'],
      ['senior-break-glass', 'Senior bar: recognizes that emergency changes (kill switches) also stop, and proposes a break-glass path.'],
      ['senior-test', 'Senior bar: proposes testing the outage deliberately (a game day in one cell).'],
    ]),
    hints: ['Works, degrades, stops; then design and test.'],
    explanation: 'The mid answer gets the LKG behavior right. The senior answer follows the second-order effects (replacements cannot boot, kill switches cannot flip) and changes the design so they stop mattering, then proves it with a drill.',
    skills: ['fault-isolation', 'reliability'],
  }),
  outputEx({
    slug: 'output-lkg-timeline',
    title: 'Config modes over time',
    code: code`
      const fetches = [{ at: 0, ok: true, v: 'v1' }, { at: 30, ok: true, v: 'v2' }, { at: 60, ok: false }, { at: 90, ok: false }];
      for (const now of [20, 45, 95, 200]) {
        const good = fetches.filter((f) => f.ok && f.at <= now).sort((a, b) => b.at - a.at)[0];
        const age = now - good.at;
        console.log(now, good.v, age, age <= 60 ? 'fresh' : 'stale-lkg');
      }`,
    hints: ['Failed fetches never replace the last good one.'],
    explanation: 'At 20 the instance serves v1, then v2 from 30 on. The failed fetches at 60 and 90 change nothing about what is served; only the age grows, crossing the 60-unit freshness limit by 95. The instance keeps serving v2 the whole time, and the mode is what should page someone.',
  }),
  parsonsEx({
    slug: 'parsons-lkg',
    title: 'Last-known-good selection',
    prompt: 'Arrange the lines into `lkgConfig(fetches, now, maxStaleMs)`.',
    lines: [
      'function lkgConfig(fetches, now, maxStaleMs) {',
      '  let best = null;',
      '  for (const f of fetches) {',
      '    if (f.ok && f.at <= now && (!best || f.at > best.at)) best = f;',
      '  }',
      "  if (!best) return { version: null, ageMs: null, mode: 'no-config' };",
      '  const ageMs = now - best.at;',
      "  return { version: best.version, ageMs, mode: ageMs <= maxStaleMs ? 'fresh' : 'stale-lkg' };",
      '}',
    ],
    distractors: ["  if (now - best.at > maxStaleMs) return { version: null, ageMs: null, mode: 'no-config' };"],
    hints: ['Stale is still served.'],
    explanation: 'Pick the newest successful fetch, handle the never-fetched case, then compute age and mode. The distractor fails closed on stale config, which is exactly the behavior static stability avoids.',
    skills: ['fault-isolation'],
  }),
  spotEx({
    slug: 'spot-soft-as-hard',
    title: 'A false hazard',
    prompt: 'The web tier depends on the flag service with `hard: false` (it falls back to defaults), yet `controlPlaneHazards` reports `{ service: \'web\', controlDeps: [\'flags\'] }`. Click the buggy line.',
    code: code`
      function hazards(services) {
        const byName = new Map(services.map((s) => [s.name, s]));
        const out = [];
        for (const s of services.filter((x) => x.plane === 'data')) {
          const found = new Set(), seen = new Set([s.name]), stack = [s.name];
          while (stack.length) {
            for (const d of byName.get(stack.pop()).deps) {
              if (seen.has(d.name) || !byName.has(d.name)) continue;
              seen.add(d.name);
              if (byName.get(d.name).plane === 'control') found.add(d.name);
              else stack.push(d.name);
            }
          }
          if (found.size) out.push({ service: s.name, controlDeps: [...found].sort() });
        }
        return out;
      }`,
    bugLines: [8],
    hints: ['Which dependencies count as hazards?'],
    explanation: 'Line 8 skips seen and unknown dependencies but never skips soft ones, so a dependency with a fallback is reported as if it could take the web tier down. Adding `!d.hard ||` to the skip condition limits the search to hard edges.',
    skills: ['debugging', 'fault-isolation'],
  }),
  matchEx({
    slug: 'match-static-fixes',
    title: 'Dependency to static-stability fix',
    prompt: 'Match each control-plane dependency with the design that keeps the data plane serving without it.',
    pairs: [
      ['Config service', 'Serve the last-known-good copy'],
      ['Secrets manager', 'Cache secrets in memory with long expiry'],
      ['Service discovery', 'Keep the last known endpoint list'],
      ['Instance launch API', 'Pre-provision capacity for an AZ loss'],
      ['Feature flag service', 'Fall back to compiled-in defaults'],
    ],
    hints: ['Each fix keeps a local copy of what the control plane would provide.'],
    explanation: 'Every fix has the same shape: keep a local, previously known answer so serving does not need the control plane right now. The launch API is the one that cannot be cached, so its fix is capacity that already exists.',
  }),
  fillEx({
    slug: 'fill-planes',
    title: 'Planes and modes',
    mode: 'text',
    prompt: 'Fill in the missing words.',
    template: 'The ___ plane serves requests; the ___ plane changes the system. When config cannot be refreshed, a statically stable instance fails ___ and keeps serving its last-known-good copy.',
    blanks: [['data'], ['control'], ['static']],
    hints: ['One plane serves, one changes; the safe failure mode keeps what you have.'],
    explanation: 'Data plane serves, control plane changes, and failing static (keeping the last good state) is what makes the data plane independent of the control plane.',
  }),
  codeEx({
    slug: 'simulate-control-plane-outage',
    title: 'Challenge: a control-plane outage, tick by tick',
    difficulty: 3,
    prompt:
      'Export `simulateControlPlaneOutage(fleet, outage, ticks)`. `fleet` is `{ instances: [ids], ttl, mode: \'fail-closed\' | \'fail-static\', bootTicks, crashes: [{ id, at }] }`; the control plane is down for ticks `outage.from <= t < outage.to`. Every starting instance has config fetched at tick 0.\n\n' +
      'For each tick `t` from 0 to `ticks - 1`:\n' +
      '1. The control plane is up unless `t` is inside the outage.\n' +
      '2. Each crash with `at === t` removes that instance (if alive) and schedules a replacement with id `id + \'-r\'`, bootable at `t + bootTicks`.\n' +
      '3. If the control plane is up, every replacement whose boot tick is `<= t` joins with config fetched at `t`; record `{ id, at: t }` in `joined`. (A replacement cannot boot without config.)\n' +
      '4. If the control plane is up, every alive instance refreshes its config at `t`.\n' +
      "5. An alive instance serves if `t - configAt < ttl`, or always when mode is `'fail-static'`. Record the number serving.\n\n" +
      'Return `{ serving: [per tick], minServing, joined }`.',
    starter: S('simulateControlPlaneOutage(fleet, outage, ticks)'),
    solution: code`
      export function simulateControlPlaneOutage(fleet, outage, ticks) {
        let alive = fleet.instances.map((id) => ({ id, configAt: 0 }));
        let pending = [];
        const serving = [];
        const joined = [];
        for (let t = 0; t < ticks; t++) {
          const up = !(outage.from <= t && t < outage.to);
          for (const c of fleet.crashes) {
            if (c.at === t && alive.some((i) => i.id === c.id)) {
              alive = alive.filter((i) => i.id !== c.id);
              pending.push({ id: c.id + '-r', bootAt: t + fleet.bootTicks });
            }
          }
          if (up) {
            const ready = pending.filter((p) => p.bootAt <= t);
            pending = pending.filter((p) => p.bootAt > t);
            for (const p of ready) {
              alive.push({ id: p.id, configAt: t });
              joined.push({ id: p.id, at: t });
            }
            for (const i of alive) i.configAt = t;
          }
          serving.push(alive.filter((i) => fleet.mode === 'fail-static' || t - i.configAt < fleet.ttl).length);
        }
        return { serving, minServing: Math.min(...serving), joined };
      }
    `,
    tests: [
      t('fail-closed instances stop serving when the TTL runs out', `${has('simulateControlPlaneOutage')}
        const fleet = { instances: ['a', 'b', 'c'], ttl: 3, mode: 'fail-closed', bootTicks: 1, crashes: [{ id: 'b', at: 4 }] };
        assert.deepStrictEqual(mod.simulateControlPlaneOutage(fleet, { from: 2, to: 8 }, 10),
          { serving: [3, 3, 3, 3, 0, 0, 0, 0, 3, 3], minServing: 0, joined: [{ id: 'b-r', at: 8 }] });`),
      t('fail-static keeps serving; only the crashed instance is missing', `${has('simulateControlPlaneOutage')}
        const fleet = { instances: ['a', 'b', 'c'], ttl: 3, mode: 'fail-static', bootTicks: 1, crashes: [{ id: 'b', at: 4 }] };
        assert.deepStrictEqual(mod.simulateControlPlaneOutage(fleet, { from: 2, to: 8 }, 10),
          { serving: [3, 3, 3, 3, 2, 2, 2, 2, 3, 3], minServing: 2, joined: [{ id: 'b-r', at: 8 }] });`),
      t('replacements boot normally when the control plane is up', `${has('simulateControlPlaneOutage')}
        const fleet = { instances: ['a', 'b'], ttl: 2, mode: 'fail-closed', bootTicks: 2, crashes: [{ id: 'a', at: 1 }, { id: 'zz', at: 2 }] };
        const r = mod.simulateControlPlaneOutage(fleet, { from: 10, to: 12 }, 6);
        assert.deepStrictEqual(r.serving, [2, 1, 1, 2, 2, 2]);
        assert.deepStrictEqual(r.joined, [{ id: 'a-r', at: 3 }]);
        assert.equal(r.minServing, 1);`),
      t('a short outage inside the TTL is invisible', `${has('simulateControlPlaneOutage')}
        const fleet = { instances: ['a'], ttl: 5, mode: 'fail-closed', bootTicks: 1, crashes: [] };
        assert.deepStrictEqual(mod.simulateControlPlaneOutage(fleet, { from: 1, to: 4 }, 6), { serving: [1, 1, 1, 1, 1, 1], minServing: 1, joined: [] });`),
    ],
    hints: ['Follow the five steps in order every tick.', 'Replacements wait in a pending list until the control plane is up and their boot tick has passed.', 'Only refresh config when the control plane is up.'],
    explanation: 'The two first tests are the whole lesson in numbers: the same outage leaves the fail-closed fleet at zero for four ticks and the fail-static fleet at two of three. Both fleets lose the crashed instance until the outage ends, because booting needs the control plane, which is the argument for pre-provisioned headroom.',
    skills: ['fault-isolation', 'reliability'],
  }),
]);

export default module_(M, 'Fault Isolation: Cells & Static Stability', [cells, staticStability]);
