import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_ad.mjs';

const M = 'boundaries';
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ---------- build-time references (kept identical to the solutions) ----------

function structureRef(s) {
  const pro = [];
  if (s.teams >= 3) pro.push('independent team deploys');
  if (s.deployConflictsPerWeek >= 3) pro.push('deploy contention');
  if (s.divergentScaling) pro.push('divergent scaling');
  if (s.needsFaultIsolation) pro.push('fault isolation');
  const brakes = [];
  if (s.engineers < 10) brakes.push('small team');
  if (!s.stableBoundaries) brakes.push('unstable boundaries');
  let choice;
  if (pro.length >= 2 && brakes.length === 0) choice = 'services';
  else if (pro.length === 0 && s.engineers <= 4) choice = 'monolith';
  else choice = 'modular-monolith';
  return { choice, reasons: [...pro, ...brakes] };
}

function networkRef(tree, placement, hopMs) {
  let localMs = 0;
  let hops = 0;
  const walk = (node) => {
    localMs += node.ms;
    for (const c of node.calls ?? []) {
      if (placement[c.module] !== placement[node.module]) hops++;
      walk(c);
    }
  };
  walk(tree);
  return { localMs, hops, remoteMs: localMs + hops * hopMs };
}

function independenceRef(changes, groups) {
  let independent = 0;
  for (const c of changes) {
    const units = new Set(c.modules.map((m) => groups[m] ?? m));
    if (units.size === 1) independent++;
  }
  const total = changes.length;
  return { total, independent, share: total ? Math.round((independent / total) * 100) / 100 : 0 };
}

function violationsRef(imports, rules) {
  const out = [];
  for (const { from, to } of imports) {
    const fm = from.split('/')[0];
    const tm = to.split('/')[0];
    if (fm === tm) continue;
    if ((rules.forbidden ?? []).some(([a, b]) => a === fm && b === tm)) out.push({ from, to, kind: 'forbidden-direction' });
    const rest = to.split('/').slice(1);
    const publicEntry = rest.length === 0 || (rest.length === 1 && rest[0] === 'index');
    if (!publicEntry) out.push({ from, to, kind: 'deep-import' });
  }
  return out.sort((a, b) => cmp(a.from, b.from) || cmp(a.to, b.to) || cmp(a.kind, b.kind));
}

function instabilityRef(edges) {
  const mods = new Set();
  const seen = new Set();
  const ca = {};
  const ce = {};
  for (const { from, to } of edges) {
    mods.add(from);
    mods.add(to);
    if (from === to || seen.has(from + '>' + to)) continue;
    seen.add(from + '>' + to);
    ce[from] = (ce[from] ?? 0) + 1;
    ca[to] = (ca[to] ?? 0) + 1;
  }
  return [...mods].sort().map((m) => {
    const a = ca[m] ?? 0;
    const e = ce[m] ?? 0;
    return { module: m, ca: a, ce: e, i: a + e ? Math.round((e / (a + e)) * 100) / 100 : 0 };
  });
}

function cyclesRef(edges) {
  const adj = new Map();
  for (const { from, to } of edges) {
    if (from === to) continue;
    if (!adj.has(from)) adj.set(from, new Set());
    if (!adj.has(to)) adj.set(to, new Set());
    adj.get(from).add(to);
  }
  const out = [];
  for (const start of [...adj.keys()].sort()) {
    const path = [start];
    const onPath = new Set([start]);
    const dfs = (n) => {
      for (const next of [...adj.get(n)].sort()) {
        if (next === start) { out.push([...path]); continue; }
        if (next < start || onPath.has(next)) continue;
        path.push(next);
        onPath.add(next);
        dfs(next);
        path.pop();
        onPath.delete(next);
      }
    };
    dfs(start);
  }
  return out.sort((a, b) => cmp(a.join(','), b.join(',')));
}

function ownershipRef(queries, owners) {
  const seen = new Set();
  const out = [];
  for (const q of queries) {
    const owner = owners[q.table];
    let kind = null;
    if (owner === undefined) kind = 'unowned';
    else if (owner !== q.module) kind = q.op === 'write' ? 'foreign-write' : 'foreign-read';
    if (!kind) continue;
    const key = q.module + '|' + q.table + '|' + kind;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ module: q.module, table: q.table, kind });
  }
  return out.sort((a, b) => cmp(a.module, b.module) || cmp(a.table, b.table) || cmp(a.kind, b.kind));
}

// ---------- shared fixtures ----------

const SHOP_TREE = {
  module: 'api', ms: 4, calls: [
    { module: 'orders', ms: 6, calls: [
      { module: 'catalog', ms: 3, calls: [] },
      { module: 'pricing', ms: 2, calls: [] },
    ] },
    { module: 'billing', ms: 8, calls: [{ module: 'invoices', ms: 5, calls: [] }] },
  ],
};

const IMPORTS = [
  { from: 'billing/service', to: 'orders/index' },
  { from: 'billing/service', to: 'orders/internal/totals' },
  { from: 'orders/domain/order', to: 'infra/index' },
  { from: 'orders/domain/order', to: 'orders/internal/totals' },
  { from: 'catalog/api', to: 'pricing' },
  { from: 'pricing/rules', to: 'infra/db/pool' },
];

const MOD_EDGES = [
  { from: 'api', to: 'orders' }, { from: 'api', to: 'billing' }, { from: 'api', to: 'users' },
  { from: 'orders', to: 'catalog' }, { from: 'orders', to: 'users' }, { from: 'billing', to: 'orders' },
  { from: 'billing', to: 'users' }, { from: 'catalog', to: 'users' }, { from: 'orders', to: 'catalog' },
];

// ---------- Lesson 1: choosing the shape of the system ----------

const choosing = lesson('choosing-structure', 'Choosing the shape of the system', `
## Monolith, modular monolith, or services

"Would you use microservices?" is one of the most common architecture questions, and the strong answer almost never starts with yes. Start from the **drivers**, the forces that actually justify separate deployables:

- **Team count and Conway's law.** Systems mirror the communication structure of the teams that build them. Three or more teams editing one deployable step on each other.
- **Deploy contention.** Releases blocked because someone else's change is not ready.
- **Divergent scaling or runtime needs.** One component needs 40 GPU workers; the rest needs two small servers.
- **Fault isolation.** A crash in report generation must not take down checkout.

Then name what services **cost**: every in-process call becomes a network hop with latency and partial failure, a transaction across modules becomes a saga (course 57), debugging needs distributed tracing, and local development gets harder. For most CRUD products with one or two teams, a **modular monolith** (one deployable, strictly separated modules with public entry points) gives most of the benefit at a fraction of the cost. Extract a service later, on a seam that has proven stable.

Lockstep deploys, tables written by several services, and long synchronous call chains are the smells of a **distributed monolith**: all the costs of services with none of the independence. Diagnosing those from deploy and access logs is course 60's job; here you make the design-time choice.

### Worked example: a rule table you can say out loud

\`\`\`js
function structureAdvice(s) {
  const pro = [];
  if (s.teams >= 3) pro.push('independent team deploys');      // Conway
  if (s.deployConflictsPerWeek >= 3) pro.push('deploy contention');
  if (s.divergentScaling) pro.push('divergent scaling');
  if (s.needsFaultIsolation) pro.push('fault isolation');
  const brakes = [];
  if (s.engineers < 10) brakes.push('small team');
  if (!s.stableBoundaries) brakes.push('unstable boundaries');
  if (pro.length >= 2 && brakes.length === 0) return { choice: 'services', reasons: [...pro, ...brakes] };
  if (pro.length === 0 && s.engineers <= 4) return { choice: 'monolith', reasons: brakes };
  return { choice: 'modular-monolith', reasons: [...pro, ...brakes] };
}
\`\`\`

Line by line: the first block collects the forces **for** splitting, in a fixed order. The second collects the **brakes**: a small team pays the distribution tax with no one to coordinate with, and unstable boundaries mean you would draw the service line in the wrong place. Services need two drivers and no brakes. A tiny team with no drivers ships a plain monolith. Everything else lands on the modular monolith, which is why it is the default. The thresholds are a toy model, not industry constants: the point is that your answer names drivers and brakes, not a fashion.

### Mid vs senior

| A mid answer says... | A senior answer adds... |
|---|---|
| "Microservices are hard, so a monolith." | The specific drivers that are absent today, and which metric would make them present. |
| "We can split later." | Which seam would go first and why it is stable (few callers, owns its data). |
| "Services add latency." | A number: how many hops the checkout path would gain and what that costs at p99. |
| Picks one shape for the whole company. | Allows a mixed shape: a modular core plus one or two services with a real driver. |

### Common mistakes

- Choosing services for "scalability" when a stateless monolith already scales horizontally behind a load balancer.
- Drawing service boundaries before the domain boundaries are stable, then paying for every redraw with a migration.
- Forgetting that a split moves transactions out of the database and into application-level sagas.
- Saying "monolith" without "modular": the real alternative to services is enforced module boundaries, not one ball of code.
`, [
  quiz({
    slug: 'quiz-default-shape',
    prompt: 'Interviewer: "We are a 7-engineer team building a B2B invoicing product. One team, weekly deploys, no unusual scaling needs. What shape would you start with?"',
    options: [
      'A modular monolith with enforced module boundaries, extracting a service only when a real driver appears',
      'Microservices from day one, one per domain entity with its own database, so each can scale and deploy independently',
      'Serverless functions per endpoint so there is nothing to operate',
      'Two services, frontend and backend, sharing one database schema',
    ],
    answer: 0,
    hints: ['Which drivers for services are present here?'],
    explanation: 'None of the drivers (several teams, deploy contention, divergent scaling, fault isolation) is present, and a small team pays the full distribution tax. A modular monolith keeps boundaries clean so a later extraction is cheap.',
    skills: ['architecture-decisions'],
  }),
  flashcard({
    slug: 'card-conway',
    front: 'What is Conway\'s law and how does it bear on the monolith-vs-services choice?',
    back: 'Systems tend to mirror the communication structure of the organization that builds them. Independent deployables pay off when there are independent **teams** to own them; one team usually gets one deployable.',
    explanation: 'Team count is the most reliable signal for when separate services start paying for themselves.',
  }),
  stepsEx({
    slug: 'worked-split-or-not',
    title: 'Interviewer: "Would you use microservices for this 12-engineer app?"',
    prompt: 'A 12-engineer B2B scheduling app: two teams (booking, billing), a PDF report generator that spikes CPU at month end, deploys twice a day. Follow the model answer and predict each move.',
    steps: [
      { text: 'Start with drivers, not technology. Two teams is below the "many teams" signal, and twice-daily deploys suggest no serious contention yet.',
        question: 'Which driver IS present?', options: ['Divergent scaling: the month-end PDF generator', 'Fault isolation for the login page', 'Deploy contention between the ten teams that share one release train'], answer: 0 },
      { text: 'The PDF generator spikes CPU and could starve booking requests. That is one real driver: divergent scaling plus a fault-isolation flavor.',
        question: 'What shape follows from one driver?', options: ['A modular monolith plus the PDF generator as a separate worker service', 'Split every module into its own service', 'Keep everything in one process and buy bigger servers until the load stops growing'], answer: 0 },
      { text: 'Keep booking and billing as modules with public entry points in one deployable, and move PDF generation behind a queue to its own worker pool that scales on queue depth.',
        question: 'What cost should you volunteer for the split you did make?', options: ['Reports become asynchronous, so the UI needs a status view and the worker needs retries', 'There is no cost, since workers are free', 'Booking must now use a distributed saga for every write, even ones that touch only its own table'], answer: 0 },
      { text: 'Close with the switch condition: "If billing grows into its own team with a separate release cadence and we see weekly deploy conflicts, billing is the next extraction, because it already owns its tables." That is the senior move: the next step and its trigger.' },
    ],
    hints: ['Name the drivers that are present and absent before naming a shape.'],
    explanation: 'The answer splits exactly where a driver exists (CPU-heavy reports) and nowhere else, names the cost of that split, and gives a measurable trigger for the next one. That is far stronger than a blanket yes or no.',
    skills: ['architecture-decisions', 'service-boundaries'],
    reviewOf: ref(M, 'choosing-structure', 'written-senior-first-split'),
  }),
  fnEx({
    slug: 'structure-advice',
    title: 'Drivers and brakes',
    prompt:
      'Export `structureAdvice(signals)` where `signals` is `{ engineers, teams, deployConflictsPerWeek, divergentScaling, needsFaultIsolation, stableBoundaries }`.\n\n' +
      'Collect **drivers** in this order: `teams >= 3` → `\'independent team deploys\'`; `deployConflictsPerWeek >= 3` → `\'deploy contention\'`; `divergentScaling` → `\'divergent scaling\'`; `needsFaultIsolation` → `\'fault isolation\'`. Then **brakes** in this order: `engineers < 10` → `\'small team\'`; `!stableBoundaries` → `\'unstable boundaries\'`.\n\n' +
      'Choice: `\'services\'` when there are 2+ drivers and no brakes; otherwise `\'monolith\'` when there are no drivers and `engineers <= 4`; otherwise `\'modular-monolith\'`. Return `{ choice, reasons }` with `reasons` = drivers then brakes. (A toy rule table: the thresholds are illustrative, not industry constants.)',
    fn: 'structureAdvice',
    cases: [
      { engineers: 7, teams: 1, deployConflictsPerWeek: 0, divergentScaling: false, needsFaultIsolation: false, stableBoundaries: false },
      { engineers: 3, teams: 1, deployConflictsPerWeek: 0, divergentScaling: false, needsFaultIsolation: false, stableBoundaries: true },
      { engineers: 40, teams: 5, deployConflictsPerWeek: 6, divergentScaling: true, needsFaultIsolation: false, stableBoundaries: true },
      { engineers: 8, teams: 3, deployConflictsPerWeek: 4, divergentScaling: false, needsFaultIsolation: false, stableBoundaries: true },
      { engineers: 25, teams: 4, deployConflictsPerWeek: 1, divergentScaling: false, needsFaultIsolation: false, stableBoundaries: false },
    ].map((s) => ({ args: [s], expect: structureRef(s) })),
    starter: S('structureAdvice(signals)'),
    solution: code`
      export function structureAdvice(s) {
        const pro = [];
        if (s.teams >= 3) pro.push('independent team deploys');
        if (s.deployConflictsPerWeek >= 3) pro.push('deploy contention');
        if (s.divergentScaling) pro.push('divergent scaling');
        if (s.needsFaultIsolation) pro.push('fault isolation');
        const brakes = [];
        if (s.engineers < 10) brakes.push('small team');
        if (!s.stableBoundaries) brakes.push('unstable boundaries');
        let choice;
        if (pro.length >= 2 && brakes.length === 0) choice = 'services';
        else if (pro.length === 0 && s.engineers <= 4) choice = 'monolith';
        else choice = 'modular-monolith';
        return { choice, reasons: [...pro, ...brakes] };
      }
    `,
    hints: ['Build the two lists first, then decide.', 'Check the services condition before the monolith one.'],
    explanation: 'The 8-engineer case has two drivers but the "small team" brake, so it stays a modular monolith: the drivers are real, but nobody is free to own and operate separate services. Saying both lists out loud is what makes the answer defensible.',
    skills: ['architecture-decisions'],
  }),
  fnEx({
    slug: 'network-cost',
    title: 'What the split costs on the request path',
    prompt:
      'Export `networkCost(tree, placement, hopMs)`. `tree` is a call tree `{ module, ms, calls: [subtrees] }`: each node does `ms` of work and then calls its children **one after another**. `placement` maps module name to the deployable it runs in. A call from a parent to a child in a **different** deployable is a network hop costing `hopMs` (a round trip).\n\n' +
      'Return `{ localMs, hops, remoteMs }`: the sum of every node\'s `ms`, the number of cross-deployable calls, and `localMs + hops * hopMs`.',
    fn: 'networkCost',
    cases: [
      [SHOP_TREE, { api: 'app', orders: 'app', catalog: 'app', pricing: 'app', billing: 'app', invoices: 'app' }, 2],
      [SHOP_TREE, { api: 'api', orders: 'orders', catalog: 'catalog', pricing: 'pricing', billing: 'billing', invoices: 'invoices' }, 2],
      [SHOP_TREE, { api: 'app', orders: 'app', catalog: 'app', pricing: 'app', billing: 'billing', invoices: 'billing' }, 3],
      [{ module: 'solo', ms: 9, calls: [] }, { solo: 'x' }, 5],
    ].map((args) => ({ args, expect: networkRef(...args) })),
    starter: S('networkCost(tree, placement, hopMs)'),
    solution: code`
      export function networkCost(tree, placement, hopMs) {
        let localMs = 0;
        let hops = 0;
        const walk = (node) => {
          localMs += node.ms;
          for (const c of node.calls ?? []) {
            if (placement[c.module] !== placement[node.module]) hops++;
            walk(c);
          }
        };
        walk(tree);
        return { localMs, hops, remoteMs: localMs + hops * hopMs };
      }
    `,
    hints: ['Recurse over the tree; compare the parent\'s and child\'s deployables at each edge.', "In `walk(node)`, add `node.ms`, then for each child count a hop when `placement[child.module] !== placement[node.module]` and recurse. `remoteMs` is `localMs + hops * hopMs`."],
    explanation: 'Splitting every module into its own service turns 28 ms of work into 28 ms plus five round trips. Keeping billing and invoices together costs only one hop. The drill makes the point that the boundary placement, not "services" in general, sets the latency bill, and each hop is also a new partial-failure point.',
    skills: ['service-boundaries', 'reliability'],
    reviewOf: ref(M, 'choosing-structure', 'suggest-boundaries'),
  }),
  fnEx({
    slug: 'deploy-independence',
    title: 'Would this grouping deploy independently?',
    prompt:
      'Export `deployIndependence(changes, groups)`. Each change is `{ id, modules }` (the modules one pull request touched). `groups` maps module to deployable; a module missing from `groups` is its own deployable. A change is **independent** when all its modules land in exactly one deployable.\n\n' +
      'Return `{ total, independent, share }` where `share = independent / total` rounded to 2 decimals (`0` when there are no changes).',
    fn: 'deployIndependence',
    cases: [
      [[{ id: 1, modules: ['orders'] }, { id: 2, modules: ['orders', 'catalog'] }, { id: 3, modules: ['billing', 'invoices'] }, { id: 4, modules: ['billing'] }, { id: 5, modules: ['orders', 'billing'] }],
        { orders: 'commerce', catalog: 'commerce', billing: 'billing', invoices: 'billing' }],
      [[{ id: 1, modules: ['orders'] }, { id: 2, modules: ['orders', 'catalog'] }, { id: 3, modules: ['billing', 'invoices'] }, { id: 4, modules: ['billing'] }, { id: 5, modules: ['orders', 'billing'] }], {}],
      [[{ id: 1, modules: ['a', 'b', 'c'] }, { id: 2, modules: ['c'] }, { id: 3, modules: ['b'] }], { a: 'x', b: 'x' }],
      [[], {}],
    ].map((args) => ({ args, expect: independenceRef(...args) })),
    starter: S('deployIndependence(changes, groups)'),
    solution: code`
      export function deployIndependence(changes, groups) {
        let independent = 0;
        for (const c of changes) {
          const units = new Set(c.modules.map((m) => groups[m] ?? m));
          if (units.size === 1) independent++;
        }
        const total = changes.length;
        return { total, independent, share: total ? Math.round((independent / total) * 100) / 100 : 0 };
      }
    `,
    hints: ['Map each module to its deployable, then count distinct deployables per change.', "A change is independent when `new Set(modules.map((m) => groups[m] ?? m)).size === 1`. Round with `Math.round(x * 100) / 100` and return `0` for no changes."],
    explanation: 'With orders and catalog grouped, 4 of 5 changes ship alone (0.8). Splitting every module apart drops that to 0.4: most pull requests would need coordinated deploys. Running your proposed boundaries against real change history is a cheap, persuasive check before any split.',
    skills: ['service-boundaries'],
  }),
  outputEx({
    slug: 'output-hops',
    title: 'Same work, different placement',
    code: code`
      const calls = [['api', 'orders'], ['orders', 'catalog'], ['orders', 'pricing'], ['api', 'billing']];
      const workMs = 20;
      const hopMs = 3;
      function cost(placement) {
        const hops = calls.filter(([a, b]) => placement[a] !== placement[b]).length;
        return workMs + hops * hopMs;
      }
      console.log('one deployable:', cost({ api: 1, orders: 1, catalog: 1, pricing: 1, billing: 1 }));
      console.log('service per module:', cost({ api: 1, orders: 2, catalog: 3, pricing: 4, billing: 5 }));
      console.log('billing split out:', cost({ api: 1, orders: 1, catalog: 1, pricing: 1, billing: 2 }));`,
    hints: ['Count the edges whose two ends differ.'],
    explanation: 'One deployable has no hops (20 ms). One service per module makes all four edges remote (20 + 12 = 32 ms). Splitting only billing costs one hop (23 ms). The extra latency is paid on every request, and each hop is a new place to time out.',
  }),
  matchEx({
    slug: 'match-driver-signal',
    title: 'Signal to what it suggests',
    prompt: 'Match each observation with what it suggests about the system\'s shape.',
    pairs: [
      ['Four teams wait on one release train every week', 'Separate deployables per team'],
      ['Image resizing needs 30 workers, the API needs 3', 'Split the resizer into its own worker pool'],
      ['Domain model still changing every sprint', 'Keep it in one deployable for now'],
      ['Most pull requests touch three modules at once', 'Those modules belong in one boundary'],
      ['Report crashes have taken checkout down twice', 'Isolate reporting from the request path'],
    ],
    hints: ['Each signal is a driver for splitting or a brake against it.'],
    explanation: 'Deploy contention, divergent scaling and fault isolation are drivers for a split; unstable domains and changes that span modules are brakes. Naming which signal you see is how you justify the shape.',
  }),
  quiz({
    slug: 'quiz-senior-structure',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "Should this 15-engineer SaaS, two teams, move to microservices?" Which answer shows senior judgment?',
    options: [
      'Not yet: no team blocks the other and the domain still moves. Keep modules strict; split billing first once deploy conflicts pass three a week.',
      'Yes: put every bounded context in its own service with its own database, plus an event bus, a service mesh and per-service pipelines from day one.',
      'No: microservices are always overkill for small companies, so I would keep one codebase and not worry about boundaries at all.',
      'Maybe: microservices scale better and monoliths are easier, so it depends; I would ask the team which they prefer to build.',
    ],
    answer: 0,
    hints: ['Look for drivers, a named first seam, and a measurable trigger.'],
    explanation: 'The first answer ties the decision to present and absent drivers, keeps the boundaries real, and names both the first extraction and its trigger. The second is over-engineered for two teams, the third ignores boundaries entirely, and the fourth never decides.',
    skills: ['architecture-decisions', 'senior-signals'],
  }),
  writtenEx({
    slug: 'written-defend-modular',
    title: 'Mock answer: defend a modular monolith',
    difficulty: 2,
    prompt: 'Interviewer: **"You are the first senior hire at a 6-engineer B2B SaaS (projects, invoices, user management). The CTO read that microservices scale better. Defend your recommendation."** Write your spoken answer in 6-10 sentences. Name the drivers you checked, the costs of splitting, how you keep boundaries real inside one deployable, and when you would revisit.',
    starter: 'Drivers I checked:\n\nWhy not services yet (costs):\n\nHow I keep the modules honest:\n\nWhen I would revisit:\n',
    solution:
      'I would build a modular monolith: one deployable, with projects, invoicing and users as modules that only talk through public entry points and each own their tables. I checked the usual drivers for services: we have one team, so there is nobody to deploy independently from; we have no component with unusual scaling needs; and nothing has shown a fault-isolation problem. Splitting now would add a network hop and a failure point to most requests, turn invoice-plus-project updates into sagas instead of one database transaction, and force us to run tracing, service discovery and several pipelines with six people. "Microservices scale better" mostly means independent scaling of parts, but our stateless app already scales horizontally behind a load balancer. To keep the option open, I would enforce boundaries in CI with an import linter, give every table one owning module, and forbid cross-module joins. I would revisit when we have three or more teams, when deploy conflicts become weekly, or when one module (PDF generation is the likely one) needs very different scaling. At that point the module with the fewest callers and its own tables is the first extraction, and because the boundary already exists, the extraction is a deployment change, not a rewrite.',
    rubric: [
      { id: 'mid-drivers', label: 'Mid bar: names at least two drivers for services and says whether each is present.' },
      { id: 'mid-costs', label: 'Mid bar: names concrete costs of splitting (network hops, distributed transactions, operational load).' },
      { id: 'mid-modular', label: 'Mid bar: says "modular", with public entry points and table ownership, not just "a monolith".' },
      { id: 'mid-scaling-myth', label: 'Mid bar: addresses the "scales better" claim (stateless horizontal scaling already works).' },
      { id: 'senior-enforcement', label: 'Senior bar: names how boundaries are enforced over time (import lint in CI, no cross-module joins).' },
      { id: 'senior-trigger', label: 'Senior bar: gives measurable revisit triggers and which module would be extracted first.' },
    ],
    hints: ['Drivers, costs, how boundaries stay real, triggers.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior delta is turning "later" into a mechanism (enforced boundaries) and a trigger (team count, deploy conflicts) so the CTO can see the decision is reversible on purpose.',
    skills: ['architecture-decisions', 'service-boundaries'],
  }),
  writtenEx({
    slug: 'written-senior-first-split',
    title: 'Senior follow-up: which service goes first?',
    difficulty: 3,
    prompt: 'Interviewer: **"Two years later you have 30 engineers in four teams on that modular monolith. Deploys take 50 minutes and teams queue behind each other. Which service do you extract first, and how do you know it is the right one?"** Answer in 8-12 sentences. Use evidence you would gather, a ranking rule, the migration path, and what you would not split.',
    starter: 'Evidence I would gather:\n\nHow I rank candidates:\n\nFirst extraction and why:\n\nMigration path:\n\nWhat stays in the monolith:\n',
    solution:
      'First I would confirm the pain is about coupling and not just a slow pipeline: if build caching and test parallelism get the deploy from 50 to 15 minutes, some urgency goes away. Then I would gather evidence: which modules change together in pull requests, which teams own which modules, the import graph, and which tables each module reads and writes. A good first candidate has few modules depending on it, is not part of an import cycle, writes only its own tables, and is owned by one team that deploys often. Notifications usually fit: everything calls it, but only through one entry point, it owns its own tables, and it can become asynchronous behind a queue, which also removes it from the request path. Billing might be the bigger prize but is called synchronously from checkout and shares an invoice-line table with orders, so it needs data untangling first. The migration path is strangler-style: define the service API at the existing module boundary, run it in-process behind an interface, deploy it separately behind the same interface, move its tables to its own database once no other module touches them, then delete the in-process path. I would measure success by deploy queue time and changes that need coordinated deploys. I would not split orders and catalog, because 70 percent of their pull requests touch both, and splitting them would create a distributed monolith. The principle I would state: extract along seams the data already respects, one at a time, and stop when the deploy contention is gone.',
    rubric: [
      { id: 'mid-evidence', label: 'Mid bar: names concrete evidence (co-change history, import graph, table access) instead of intuition.' },
      { id: 'mid-candidate', label: 'Mid bar: picks a specific first candidate and gives at least two reasons tied to coupling or data ownership.' },
      { id: 'mid-path', label: 'Mid bar: describes an incremental migration path rather than a big-bang rewrite.' },
      { id: 'senior-rejects-pipeline-first', label: 'Senior bar: checks whether the pain is solvable without a split (build speed, pipeline) before splitting.' },
      { id: 'senior-what-not', label: 'Senior bar: names what should NOT be split and why (modules that change together).' },
      { id: 'senior-success-metric', label: 'Senior bar: defines a success metric for the extraction (deploy queue time, coordinated deploys).' },
    ],
    hints: ['Evidence first, then a ranking rule, then the path.', 'A strong answer also says what stays together.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior signals are refusing to split before ruling out a cheaper fix, ranking candidates by evidence, and naming what should stay together. The extraction-candidate drill in the next lesson turns that ranking rule into code.',
    skills: ['architecture-decisions', 'senior-signals'],
  }),
  codeEx({
    slug: 'suggest-boundaries',
    title: 'Challenge: group modules by coupling',
    difficulty: 3,
    prompt:
      'Export `suggestBoundaries(modules, calls, k)`. `modules` is a list of names; `calls` is `[{ from, to, count }]` (call counts between modules; ignore calls where `from === to`). Start with each module in its own group, then **greedily merge** until there are `k` groups (if `k >= modules.length`, merge nothing):\n\n' +
      '1. Name each group by its alphabetically smallest member; keep groups sorted by that name.\n' +
      '2. For every pair of groups, the weight is the total `count` of calls between them in either direction.\n' +
      '3. Merge the pair with the highest weight. Ties (including pairs with weight 0): the lexicographically smallest pair of group names, comparing the first name, then the second.\n\n' +
      'Return `{ groups, cutCalls }`: `groups` as arrays of sorted member names, sorted by first member, and `cutCalls` the total count of calls that still cross between different groups. (At most 8 modules, so a simple loop over all pairs is fine.)',
    starter: S('suggestBoundaries(modules, calls, k)'),
    solution: code`
      export function suggestBoundaries(modules, calls, k) {
        let groups = [...modules].sort().map((m) => [m]);
        const groupIndex = () => {
          const idx = {};
          groups.forEach((g, i) => g.forEach((m) => { idx[m] = i; }));
          return idx;
        };
        while (groups.length > k) {
          const idx = groupIndex();
          const weight = groups.map(() => groups.map(() => 0));
          for (const c of calls) {
            if (c.from === c.to) continue;
            const a = idx[c.from];
            const b = idx[c.to];
            if (a === b) continue;
            weight[a][b] += c.count;
            weight[b][a] += c.count;
          }
          let best = null;
          for (let i = 0; i < groups.length; i++) {
            for (let j = i + 1; j < groups.length; j++) {
              if (!best || weight[i][j] > best.w) best = { i, j, w: weight[i][j] };
            }
          }
          const merged = [...groups[best.i], ...groups[best.j]].sort();
          groups = groups.filter((_, n) => n !== best.i && n !== best.j);
          groups.push(merged);
          groups.sort((x, y) => (x[0] < y[0] ? -1 : 1));
        }
        const idx = groupIndex();
        let cutCalls = 0;
        for (const c of calls) if (c.from !== c.to && idx[c.from] !== idx[c.to]) cutCalls += c.count;
        return { groups, cutCalls };
      }
    `,
    tests: [
      t('a shop grouped into three boundaries', `${has('suggestBoundaries')}
        const modules = ['orders', 'catalog', 'billing', 'invoices', 'search', 'users'];
        const calls = [
          { from: 'orders', to: 'catalog', count: 40 }, { from: 'orders', to: 'billing', count: 10 },
          { from: 'billing', to: 'invoices', count: 50 }, { from: 'search', to: 'catalog', count: 30 },
          { from: 'users', to: 'orders', count: 5 }, { from: 'invoices', to: 'billing', count: 20 },
        ];
        assert.deepStrictEqual(mod.suggestBoundaries(modules, calls, 3), {
          groups: [['billing', 'invoices'], ['catalog', 'orders', 'search'], ['users']], cutCalls: 15 });
        assert.deepStrictEqual(mod.suggestBoundaries(modules, calls, 2), {
          groups: [['billing', 'catalog', 'invoices', 'orders', 'search'], ['users']], cutCalls: 5 });`),
      t('ties break by the smallest pair of names', `${has('suggestBoundaries')}
        const calls = [{ from: 'c', to: 'd', count: 5 }, { from: 'b', to: 'a', count: 5 }, { from: 'a', to: 'a', count: 99 }];
        assert.deepStrictEqual(mod.suggestBoundaries(['d', 'c', 'b', 'a'], calls, 3), { groups: [['a', 'b'], ['c'], ['d']], cutCalls: 5 });
        assert.deepStrictEqual(mod.suggestBoundaries(['d', 'c', 'b', 'a'], calls, 2), { groups: [['a', 'b'], ['c', 'd']], cutCalls: 0 });`),
      t('zero-weight merges and k at or above the module count', `${has('suggestBoundaries')}
        assert.deepStrictEqual(mod.suggestBoundaries(['z', 'x', 'y'], [], 2), { groups: [['x', 'y'], ['z']], cutCalls: 0 });
        assert.deepStrictEqual(mod.suggestBoundaries(['z', 'x', 'y'], [], 1), { groups: [['x', 'y', 'z']], cutCalls: 0 });
        assert.deepStrictEqual(mod.suggestBoundaries(['b', 'a'], [{ from: 'a', to: 'b', count: 3 }], 2), { groups: [['a'], ['b']], cutCalls: 3 });`),
    ],
    hints: ['Recompute pair weights from the call list after every merge.', 'If you loop i < j over groups sorted by first member, a strict `>` keeps the lexicographically smallest pair on ties.', 'Compute `cutCalls` once at the end from the final grouping.'],
    explanation: 'Greedy merging by call volume is a reasonable first cut at boundaries: modules that talk the most end up together, so the calls that remain between groups (the future network hops) are the rare ones. It is not optimal in general, which is why the tie-break and stopping rule are fixed. In an interview you would present it as "a starting proposal I would check against team ownership and data ownership", not as the answer.',
    skills: ['service-boundaries', 'architecture-decisions'],
  }),
]);

// ---------- Lesson 2: enforcing module boundaries ----------

const moduleBoundaries = lesson('module-boundaries', 'Enforcing module boundaries', `
## Boundaries that hold without a network in between

A modular monolith is only as good as its enforcement. Four rules do most of the work:

1. **Public entry points.** Other modules import \`orders\` or \`orders/index\`, never \`orders/internal/totals\`. A deep import couples you to code the owner can change at any time.
2. **Allowed directions.** Domain code must not import infrastructure (\`domain → infra\` is forbidden); infrastructure adapts to the domain. Course 26's adapters and dependency injection are how you invert that dependency.
3. **No cycles.** If billing imports orders and orders imports billing, neither can be extracted or even reasoned about alone.
4. **One owning module per table.** Other modules ask the owner through its API. A module writing someone else's table is the in-process version of the shared-database trap.

Coupling metrics make this measurable. **Afferent coupling** Ca counts modules that depend on you; **efferent coupling** Ce counts modules you depend on. **Instability** I = Ce / (Ca + Ce): 0 means everyone leans on you and you lean on nobody (keep it stable and abstract), 1 means nobody depends on you (free to change).

This lesson analyzes **compile-time imports**. Course 60 analyzes **runtime evidence** (traces, access logs) for the same smells in a system that already exists.

### Worked example: instability from an edge list

\`\`\`js
function instability(edges) {
  const ca = {}, ce = {}, mods = new Set();
  for (const { from, to } of edges) {
    mods.add(from); mods.add(to);
    ce[from] = (ce[from] ?? 0) + 1;   // from depends on one more module
    ca[to] = (ca[to] ?? 0) + 1;       // to gains one more dependent
  }
  return [...mods].sort().map((m) => {
    const a = ca[m] ?? 0, e = ce[m] ?? 0;
    return { module: m, ca: a, ce: e, i: a + e ? e / (a + e) : 0 };
  });
}
\`\`\`

Line by line: each edge \`from → to\` adds one to \`from\`'s efferent count and one to \`to\`'s afferent count. Modules that appear only as targets end up with Ce 0. The guard on the last line avoids dividing by zero for an isolated module. The real drill also deduplicates repeated edges, because ten imports from billing to orders are still one dependency.

### Mid vs senior

| A mid answer says... | A senior answer adds... |
|---|---|
| "Modules talk through interfaces." | How it is enforced: an import linter in CI that fails the build. |
| "Avoid circular dependencies." | How to break one: extract the shared concept or invert a dependency with an event or interface. |
| "Each module has its own tables." | What other modules do instead: call the owner's API or read a published read model. |
| Lists the rules. | Uses Ca/Ce and table ownership to rank which module could be extracted first. |

### Common mistakes

- Counting duplicate imports as extra coupling; coupling is about distinct dependencies.
- Treating a read of another module's table as harmless: it still freezes that table's schema.
- Allowing "temporary" deep imports, which become permanent the moment a second module copies them.
- Extracting a module that sits in a cycle; the cycle comes along as synchronous calls.
`, [
  quiz({
    slug: 'quiz-deep-import',
    prompt: 'Which import from `billing/service` violates module boundaries in a modular monolith?',
    options: [
      "import { lineTotals } from 'orders/internal/totals'",
      "import { getOrder } from 'orders'",
      "import { getOrder } from 'orders/index'",
      "import { formatCents } from 'billing/internal/money'",
    ],
    answer: 0,
    hints: ['Which import reaches into another module\'s private files?'],
    explanation: 'Importing `orders/internal/totals` couples billing to code orders never promised to keep stable. Imports through `orders` or `orders/index` use the public entry point, and billing importing its own internals is fine.',
    skills: ['service-boundaries', 'modules'],
  }),
  flashcard({
    slug: 'card-instability',
    front: 'Define afferent coupling, efferent coupling and instability for a module.',
    back: 'Ca (afferent) = modules that depend on it. Ce (efferent) = modules it depends on. Instability I = Ce / (Ca + Ce): near 0 is depended-on and should be stable; near 1 is free to change.',
    explanation: 'Modules many others depend on should change rarely and carefully; leaf modules can move fast.',
  }),
  stepsEx({
    slug: 'worked-instability',
    title: 'Reading coupling numbers',
    prompt: 'Module edges (importer → imported): api→orders, api→billing, orders→catalog, orders→users, billing→orders, billing→users, catalog→users. Compute coupling and decide what it means.',
    steps: [
      { text: 'Count dependents (Ca) for `users`: orders, billing and catalog import it. It imports nothing.',
        question: 'What is the instability of `users`?', options: ['0', '1', '0.5'], answer: 0 },
      { text: '`users`: Ca 3, Ce 0, so I = 0 / 3 = **0**. Everyone leans on it, so its API must change slowly. Now `orders`: imported by api and billing (Ca 2), imports catalog and users (Ce 2).',
        question: 'What is the instability of `orders`?', options: ['0.5', '0', '1'], answer: 0 },
      { text: '`orders`: I = 2 / 4 = **0.5**. `api` has Ca 0 and Ce 2: I = 1, a leaf that can change freely.',
        question: 'Billing has Ca 1, Ce 2. Which module is the easiest to extract as a service later, judging only by coupling?', options: ['billing: only api depends on it', 'users: it depends on nothing', 'orders: it is in the middle'], answer: 0 },
      { text: 'Billing has a single dependent (api), so extracting it changes one caller. `users` is a poor first extraction despite depending on nothing: three modules would gain a network hop. Coupling ranks candidates; data ownership (who writes billing\'s tables?) is the next check.' },
    ],
    hints: ['Ca counts arrows pointing in, Ce arrows pointing out.'],
    explanation: 'Few dependents makes extraction cheap; many dependents makes a module a stable core that should stay in-process. That is the intuition behind the extraction-candidates challenge.',
    skills: ['service-boundaries'],
  }),
  fnEx({
    slug: 'boundary-violations',
    title: 'Lint module imports',
    prompt:
      'Export `boundaryViolations(imports, rules)`. Each import is `{ from, to }` where both are paths like `\'billing/internal/x\'`; the **module** is the first segment. `rules.forbidden` is a list of `[fromModule, toModule]` pairs.\n\n' +
      'Imports within the same module never violate. For an import into another module, report:\n' +
      '- `\'forbidden-direction\'` if `[fromModule, toModule]` is in `rules.forbidden`;\n' +
      '- `\'deep-import\'` unless `to` is the module itself (`\'orders\'`) or `\'<module>/index\'`.\n\n' +
      'An import can produce both. Return `[{ from, to, kind }]` sorted by `from`, then `to`, then `kind`.',
    fn: 'boundaryViolations',
    cases: [
      [IMPORTS, { forbidden: [['orders', 'infra'], ['pricing', 'infra']] }],
      [IMPORTS, { forbidden: [] }],
      [[{ from: 'a/x', to: 'a/internal/y' }, { from: 'a/x', to: 'b' }], { forbidden: [['a', 'b']] }],
    ].map((args) => ({ args, expect: violationsRef(...args) })),
    starter: S('boundaryViolations(imports, rules)'),
    solution: code`
      export function boundaryViolations(imports, rules) {
        const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
        const out = [];
        for (const { from, to } of imports) {
          const fm = from.split('/')[0];
          const tm = to.split('/')[0];
          if (fm === tm) continue;
          if ((rules.forbidden ?? []).some(([a, b]) => a === fm && b === tm)) out.push({ from, to, kind: 'forbidden-direction' });
          const rest = to.split('/').slice(1);
          const publicEntry = rest.length === 0 || (rest.length === 1 && rest[0] === 'index');
          if (!publicEntry) out.push({ from, to, kind: 'deep-import' });
        }
        return out.sort((a, b) => cmp(a.from, b.from) || cmp(a.to, b.to) || cmp(a.kind, b.kind));
      }
    `,
    hints: ['Split each path on "/" and compare first segments.', 'The public entry is the bare module name or exactly `module/index`.'],
    explanation: 'Domain code importing `infra/index` breaks the dependency direction even through a public path, and `pricing/rules` importing `infra/db/pool` is both forbidden and deep. Running this check in CI is what keeps a modular monolith modular.',
    skills: ['service-boundaries', 'modules'],
  }),
  fnEx({
    slug: 'instability',
    title: 'Coupling metrics per module',
    prompt:
      'Export `instability(edges)`. Each edge `{ from, to }` means module `from` imports module `to`. Ignore self edges and count repeated edges once. Return one row per module that appears in any edge, sorted by name: `{ module, ca, ce, i }` where `ca` is the number of distinct modules importing it, `ce` the number of distinct modules it imports, and `i = ce / (ca + ce)` rounded to 2 decimals (`0` when both are 0).',
    fn: 'instability',
    cases: [
      [MOD_EDGES],
      [[{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'a' }, { from: 'a', to: 'a' }]],
      [[{ from: 'web', to: 'core' }, { from: 'jobs', to: 'core' }, { from: 'cli', to: 'core' }, { from: 'core', to: 'log' }]],
    ].map((args) => ({ args, expect: instabilityRef(...args) })),
    starter: S('instability(edges)'),
    solution: code`
      export function instability(edges) {
        const mods = new Set();
        const seen = new Set();
        const ca = {};
        const ce = {};
        for (const { from, to } of edges) {
          mods.add(from);
          mods.add(to);
          if (from === to || seen.has(from + '>' + to)) continue;
          seen.add(from + '>' + to);
          ce[from] = (ce[from] ?? 0) + 1;
          ca[to] = (ca[to] ?? 0) + 1;
        }
        return [...mods].sort().map((m) => {
          const a = ca[m] ?? 0;
          const e = ce[m] ?? 0;
          return { module: m, ca: a, ce: e, i: a + e ? Math.round((e / (a + e)) * 100) / 100 : 0 };
        });
      }
    `,
    hints: ['Use a Set of "from>to" strings to skip repeated edges.', 'A module seen only in a self edge still gets a row with zeros.'],
    explanation: 'In the shop graph, `users` has I = 0 (four dependents, no dependencies) and `api` has I = 1. In the third case `core` has I = 0.25: three modules lean on it, so its API is the one to keep stable. The duplicate orders→catalog edge counts once.',
    skills: ['service-boundaries'],
  }),
  fnEx({
    slug: 'module-cycles',
    title: 'Find import cycles',
    prompt:
      'Export `moduleCycles(edges)` returning every **simple cycle** in the module import graph (`{ from, to }` edges; ignore self edges; repeated edges count once). Write each cycle as the list of modules starting at its alphabetically smallest member and following edge direction. Return the cycles sorted by their comma-joined string.\n\n' +
      'Method (keeps it finite): for each module `start` in sorted order, depth-first search from `start`, visiting only modules **greater than** `start` that are not already on the current path (keep an on-path set). Reaching `start` again records the path as a cycle. Explore neighbors in sorted order.',
    fn: 'moduleCycles',
    cases: [
      [[{ from: 'billing', to: 'orders' }, { from: 'orders', to: 'billing' }, { from: 'orders', to: 'catalog' }]],
      [[{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'a' }, { from: 'b', to: 'a' }, { from: 'c', to: 'd' }, { from: 'd', to: 'c' }]],
      [MOD_EDGES],
      [[{ from: 'x', to: 'x' }, { from: 'x', to: 'y' }, { from: 'y', to: 'z' }, { from: 'z', to: 'x' }, { from: 'z', to: 'x' }]],
    ].map((args) => ({ args, expect: cyclesRef(...args) })),
    starter: S('moduleCycles(edges)'),
    solution: code`
      export function moduleCycles(edges) {
        const adj = new Map();
        for (const { from, to } of edges) {
          if (from === to) continue;
          if (!adj.has(from)) adj.set(from, new Set());
          if (!adj.has(to)) adj.set(to, new Set());
          adj.get(from).add(to);
        }
        const out = [];
        for (const start of [...adj.keys()].sort()) {
          const path = [start];
          const onPath = new Set([start]);
          const dfs = (n) => {
            for (const next of [...adj.get(n)].sort()) {
              if (next === start) { out.push([...path]); continue; }
              if (next < start || onPath.has(next)) continue;
              path.push(next);
              onPath.add(next);
              dfs(next);
              path.pop();
              onPath.delete(next);
            }
          };
          dfs(start);
        }
        return out.sort((a, b) => (a.join(',') < b.join(',') ? -1 : a.join(',') > b.join(',') ? 1 : 0));
      }
    `,
    hints: ['Only visiting modules greater than `start` means each cycle is found once, from its smallest member.', 'Undo `path` and `onPath` after each recursive call.'],
    explanation: 'The second graph has three cycles: a→b→a, a→b→c→a and c→d→c. Restricting the search to modules above the start both canonicalizes each cycle and guarantees termination, because the on-path set stops the search from looping. Every cycle you report is a pair of modules that cannot be extracted separately.',
    skills: ['service-boundaries'],
  }),
  fnEx({
    slug: 'ownership-violations',
    title: 'Who touches whose tables?',
    prompt:
      'Export `ownershipViolations(queries, owners)`. Each query is `{ module, table, op }` with `op` `\'read\'` or `\'write\'`; `owners` maps table name to its owning module. Report:\n' +
      '- `\'unowned\'` for a table missing from `owners`;\n' +
      '- `\'foreign-write\'` for a write by a module that does not own the table;\n' +
      '- `\'foreign-read\'` for a read by a module that does not own the table.\n\n' +
      'Return unique `{ module, table, kind }` rows sorted by `module`, then `table`, then `kind`.',
    fn: 'ownershipViolations',
    cases: [
      [[{ module: 'billing', table: 'invoices', op: 'write' }, { module: 'billing', table: 'orders', op: 'read' }, { module: 'orders', table: 'orders', op: 'write' }, { module: 'reports', table: 'invoices', op: 'read' }, { module: 'reports', table: 'invoices', op: 'read' }, { module: 'orders', table: 'invoices', op: 'write' }],
        { invoices: 'billing', orders: 'orders' }],
      [[{ module: 'jobs', table: 'job_runs', op: 'write' }, { module: 'jobs', table: 'users', op: 'write' }, { module: 'users', table: 'users', op: 'read' }], { users: 'users' }],
      [[{"module":"search","table":"orders","op":"read"},{"module":"orders","table":"orders","op":"write"},{"module":"search","table":"orders","op":"read"},{"module":"search","table":"orders","op":"write"},{"module":"audit","table":"events","op":"read"}],{"orders":"orders"}],
    ].map((args) => ({ args, expect: ownershipRef(...args) })),
    starter: S('ownershipViolations(queries, owners)'),
    solution: code`
      export function ownershipViolations(queries, owners) {
        const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
        const seen = new Set();
        const out = [];
        for (const q of queries) {
          const owner = owners[q.table];
          let kind = null;
          if (owner === undefined) kind = 'unowned';
          else if (owner !== q.module) kind = q.op === 'write' ? 'foreign-write' : 'foreign-read';
          if (!kind) continue;
          const key = q.module + '|' + q.table + '|' + kind;
          if (seen.has(key)) continue;
          seen.add(key);
          out.push({ module: q.module, table: q.table, kind });
        }
        return out.sort((a, b) => cmp(a.module, b.module) || cmp(a.table, b.table) || cmp(a.kind, b.kind));
      }
    `,
    hints: ['Decide the kind first, then deduplicate with a string key.', "Check `owners[table] === undefined` first (unowned); otherwise a module that is not the owner gets `foreign-write` or `foreign-read` from `op`. Skip a `module|table|kind` key you have already seen, then sort by the three fields."],
    explanation: 'Orders writing `invoices` is the serious one: two writers means nobody can change the table or move it without coordinating. Foreign reads are softer but still freeze the schema, which is why reporting usually gets its own read model. An unowned table is a decision nobody has made yet.',
    skills: ['service-boundaries', 'schema-design'],
    reviewOf: ref(M, 'module-boundaries', 'extraction-candidates'),
  }),
  outputEx({
    slug: 'output-instability',
    title: 'Instability by hand',
    code: code`
      const edges = [['web', 'core'], ['jobs', 'core'], ['core', 'db'], ['web', 'db'], ['web', 'core']];
      const ca = {}, ce = {}, seen = new Set();
      for (const [from, to] of edges) {
        if (seen.has(from + to)) continue;
        seen.add(from + to);
        ce[from] = (ce[from] ?? 0) + 1;
        ca[to] = (ca[to] ?? 0) + 1;
      }
      for (const m of ['core', 'db', 'web']) {
        const a = ca[m] ?? 0, e = ce[m] ?? 0;
        console.log(m, 'Ca=' + a, 'Ce=' + e, 'I=' + (e / (a + e)).toFixed(2));
      }`,
    hints: ['The repeated web→core edge is skipped.'],
    explanation: '`core` is imported by web and jobs and imports db: 1 / 3 = 0.33. `db` imports nothing: 0.00. `web` imports two modules and nobody imports it: 1.00. The duplicate edge does not change the numbers.',
  }),
  parsonsEx({
    slug: 'parsons-instability',
    title: 'Instability from counts',
    prompt: 'Arrange the lines into `rows(mods, ca, ce)`, which turns afferent and efferent counts into sorted instability rows.',
    lines: [
      'function rows(mods, ca, ce) {',
      '  return [...mods].sort().map((m) => {',
      '    const a = ca[m] ?? 0;',
      '    const e = ce[m] ?? 0;',
      '    const total = a + e;',
      '    const i = total ? e / total : 0;',
      '    return { module: m, ca: a, ce: e, i };',
      '  });',
      '}',
    ],
    distractors: ['    const i = total ? a / total : 0;'],
    hints: ['Instability grows with what a module depends on.'],
    explanation: 'Each row needs both counts, their total, and the guarded ratio before it can be returned. The distractor divides afferent coupling instead, which reports the most depended-on module as the most unstable: exactly backwards.',
    skills: ['service-boundaries'],
  }),
  spotEx({
    slug: 'spot-deep-import',
    title: 'Deep imports slip through',
    prompt: 'The boundary linter reports nothing for `billing/service` importing `orders/repo`, a private file of the orders module. It should report a deep import (only `orders` and `orders/index` are public). Click the buggy line.',
    code: code`
      function isViolation(from, to) {
        const fromModule = from.split('/')[0];
        const toModule = to.split('/')[0];
        if (fromModule === toModule) return false;
        const rest = to.split('/').slice(1);
        return rest.length > 1 && rest[0] !== 'index';
      }`,
    bugLines: [6],
    hints: ['How many segments follow the module name in `orders/repo`?'],
    explanation: 'Line 6 only flags paths with two or more segments after the module name, so any one-segment private path like `orders/repo` slips through. The rule is "anything other than the bare module or `module/index`": `!(rest.length === 0 || (rest.length === 1 && rest[0] === \'index\'))`. Write the allowed shapes and negate them, rather than guessing at the forbidden ones.',
    skills: ['debugging', 'modules'],
  }),
  quiz({
    slug: 'quiz-senior-boundaries',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "Billing imports orders and orders imports billing. How do you deal with that cycle?" Which answer shows senior judgment?',
    options: [
      'Find what both need, usually an order total, make billing consume an event or interface instead, then add a CI rule so the cycle cannot return.',
      'Split billing and orders into two deployable services with their own databases and an event bus between them, so the import cycle physically cannot exist.',
      'Merge billing and orders into one larger module so there is no cycle anymore, and stop worrying about where the boundary sits.',
      'Leave it; cycles between two modules are normal in a monolith and only start to matter once you have hundreds of modules and teams.',
    ],
    answer: 0,
    hints: ['Look for the root cause, the fix, and how it stays fixed.'],
    explanation: 'The first answer finds the shared concept, breaks the cycle by inverting one dependency, and adds enforcement. Splitting into services is over-engineered and turns the cycle into synchronous network calls; merging may be valid but gives up the boundary without analysis; ignoring it blocks any later extraction.',
    skills: ['service-boundaries', 'senior-signals'],
  }),
  codeEx({
    slug: 'extraction-candidates',
    title: 'Challenge: which module could be extracted first?',
    difficulty: 3,
    prompt:
      'Export `extractionCandidates(edges, queries, owners)`. `edges` are module imports `{ from, to }` (from imports to); `queries` are `{ module, table, op }` with `op` `\'read\'` or `\'write\'`; `owners` maps table to owning module. The modules are every name appearing in `edges` or as a query `module`.\n\n' +
      'The starter gives you `topo(nodes, edges)` (do not rewrite it): it orders modules whose imports are all ordered, and returns `{ order, stuck }` where `stuck` lists every module on an import cycle **or** importing one, directly or transitively.\n\n' +
      'A module is **blocked** with reasons, in this order:\n' +
      '1. `\'tangled in a cycle\'` if `topo` reports it stuck;\n' +
      '2. `\'writes foreign tables\'` if it writes a table owned by another module or by nobody;\n' +
      '3. `\'its tables are written by others\'` if another module writes a table it owns.\n\n' +
      'Every other module is a **candidate** `{ module, ca, ce }`, where `ca` counts distinct modules importing it and `ce` distinct modules it imports (ignore self edges). Sort candidates by `ca` ascending, then `ce` ascending, then name. Return `{ candidates, blocked }` with `blocked` as `[{ module, reasons }]` sorted by module.',
    starter: code`
      // Given helper: do not change it.
      function topo(nodes, edges) {
        const deps = new Map(nodes.map((n) => [n, new Set()]));
        for (const { from, to } of edges) if (from !== to) deps.get(from).add(to);
        const order = [];
        const done = new Set();
        let progress = true;
        while (progress) {
          progress = false;
          for (const n of nodes) {
            if (done.has(n)) continue;
            if ([...deps.get(n)].every((d) => done.has(d))) { done.add(n); order.push(n); progress = true; }
          }
        }
        return { order, stuck: nodes.filter((n) => !done.has(n)) };
      }

      export function extractionCandidates(edges, queries, owners) {
        // your code here
      }
    `,
    solution: code`
      function topo(nodes, edges) {
        const deps = new Map(nodes.map((n) => [n, new Set()]));
        for (const { from, to } of edges) if (from !== to) deps.get(from).add(to);
        const order = [];
        const done = new Set();
        let progress = true;
        while (progress) {
          progress = false;
          for (const n of nodes) {
            if (done.has(n)) continue;
            if ([...deps.get(n)].every((d) => done.has(d))) { done.add(n); order.push(n); progress = true; }
          }
        }
        return { order, stuck: nodes.filter((n) => !done.has(n)) };
      }

      export function extractionCandidates(edges, queries, owners) {
        const names = new Set();
        for (const e of edges) { names.add(e.from); names.add(e.to); }
        for (const q of queries) names.add(q.module);
        const nodes = [...names].sort();
        const stuck = new Set(topo(nodes, edges).stuck);
        const importers = new Map(nodes.map((n) => [n, new Set()]));
        const imports = new Map(nodes.map((n) => [n, new Set()]));
        for (const { from, to } of edges) {
          if (from === to) continue;
          imports.get(from).add(to);
          importers.get(to).add(from);
        }
        const candidates = [];
        const blocked = [];
        for (const m of nodes) {
          const reasons = [];
          if (stuck.has(m)) reasons.push('tangled in a cycle');
          if (queries.some((q) => q.module === m && q.op === 'write' && owners[q.table] !== m)) reasons.push('writes foreign tables');
          if (queries.some((q) => q.module !== m && q.op === 'write' && owners[q.table] === m)) reasons.push('its tables are written by others');
          if (reasons.length) blocked.push({ module: m, reasons });
          else candidates.push({ module: m, ca: importers.get(m).size, ce: imports.get(m).size });
        }
        candidates.sort((a, b) => a.ca - b.ca || a.ce - b.ce || (a.module < b.module ? -1 : 1));
        return { candidates, blocked };
      }
    `,
    tests: [
      t('a shop with a cycle and a shared table', `${has('extractionCandidates')}
        const edges = [
          { from: 'api', to: 'orders' }, { from: 'api', to: 'billing' }, { from: 'api', to: 'notify' },
          { from: 'orders', to: 'catalog' }, { from: 'catalog', to: 'orders' }, { from: 'billing', to: 'users' },
          { from: 'orders', to: 'users' }, { from: 'notify', to: 'users' },
        ];
        const queries = [
          { module: 'billing', table: 'invoices', op: 'write' }, { module: 'orders', table: 'invoices', op: 'write' },
          { module: 'notify', table: 'outbox', op: 'write' }, { module: 'users', table: 'users', op: 'write' },
          { module: 'billing', table: 'users', op: 'read' }, { module: 'reports', table: 'invoices', op: 'read' },
        ];
        const owners = { invoices: 'billing', outbox: 'notify', users: 'users', orders: 'orders' };
        assert.deepStrictEqual(mod.extractionCandidates(edges, queries, owners), {
          candidates: [
            { module: 'reports', ca: 0, ce: 0 },
            { module: 'notify', ca: 1, ce: 1 },
            { module: 'users', ca: 3, ce: 0 },
          ],
          blocked: [
            { module: 'api', reasons: ['tangled in a cycle'] },
            { module: 'billing', reasons: ['its tables are written by others'] },
            { module: 'catalog', reasons: ['tangled in a cycle'] },
            { module: 'orders', reasons: ['tangled in a cycle', 'writes foreign tables'] },
          ],
        });`),
      t('an acyclic graph ranks by dependents', `${has('extractionCandidates')}
        const edges = [{ from: 'web', to: 'core' }, { from: 'jobs', to: 'core' }, { from: 'web', to: 'search' }, { from: 'core', to: 'core' }];
        const queries = [{ module: 'search', table: 'search_docs', op: 'write' }, { module: 'jobs', table: 'tmp', op: 'write' }];
        assert.deepStrictEqual(mod.extractionCandidates(edges, queries, { search_docs: 'search' }), {
          candidates: [{ module: 'web', ca: 0, ce: 2 }, { module: 'search', ca: 1, ce: 0 }, { module: 'core', ca: 2, ce: 0 }],
          blocked: [{ module: 'jobs', reasons: ['writes foreign tables'] }],
        });`),
      { name: "repeated edges count once and ties sort by ce, then name", code: "assert.equal(typeof mod.extractionCandidates, 'function', 'export a function named extractionCandidates');\nconst edges = [{ from: 'a', to: 'lib' }, { from: 'a', to: 'lib' }, { from: 'b', to: 'lib' }, { from: 'b', to: 'util' }, { from: 'c', to: 'util' }];\nconst queries = [{ module: 'c', table: 'c_rows', op: 'write' }, { module: 'd', table: 'a_rows', op: 'write' }, { module: 'a', table: 'a_rows', op: 'read' }];\nassert.deepStrictEqual(mod.extractionCandidates(edges, queries, { c_rows: 'c', a_rows: 'a' }), {\n  candidates: [{ module: 'c', ca: 0, ce: 1 }, { module: 'b', ca: 0, ce: 2 }, { module: 'lib', ca: 2, ce: 0 }, { module: 'util', ca: 2, ce: 0 }],\n  blocked: [{ module: 'a', reasons: ['its tables are written by others'] }, { module: 'd', reasons: ['writes foreign tables'] }],\n});" },
    ],
    hints: ['Build the node list from both edges and queries before calling `topo`.', 'Collect all three reasons for a module before deciding whether it is blocked.', 'Use Sets of importers and imports so repeated edges count once.'],
    explanation: '`api` depends on the orders/catalog cycle, so `topo` cannot order it and it is blocked with the cycle. Billing looks attractive (one dependent) but orders also writes its invoices table, so moving billing out would turn that into a cross-service write. The top candidates are modules nobody (or few) depend on that own their data. The topological sort is given so the drill can focus on the new part: combining coupling and data ownership into an extraction order you can defend.',
    skills: ['service-boundaries', 'architecture-decisions'],
  }),
]);

export default module_(M, 'Boundaries: Monoliths, Modules & Services', [choosing, moduleBoundaries]);
