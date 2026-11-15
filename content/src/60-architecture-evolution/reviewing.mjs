import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, casesFrom } from './_ae.mjs';

const M = 'reviewing';

// ---------- solutions (also the build-time references) ----------

const BROKEN_PAIRS = code`
  export function brokenPairs(topology, down) {
    const groups = topology.groups ?? {};
    const failed = new Set(down);
    const up = (n) => (groups[n] ? groups[n].some((m) => !failed.has(m)) : !failed.has(n));
    const next = new Map();
    for (const [from, to] of topology.edges) {
      if (!next.has(from)) next.set(from, []);
      next.get(from).push(to);
    }
    const broken = [];
    for (const entry of topology.entries) {
      const seen = new Set(up(entry) ? [entry] : []);
      const queue = [...seen];
      while (queue.length) {
        const n = queue.shift();
        for (const m of next.get(n) ?? []) {
          if (!seen.has(m) && up(m)) { seen.add(m); queue.push(m); }
        }
      }
      for (const sink of topology.sinks) if (!seen.has(sink)) broken.push(entry + '->' + sink);
    }
    return broken.sort();
  }
`;

const UNBOUNDED = code`
  export function unboundedLint(design) {
    const out = [];
    for (const q of design.queues ?? []) {
      if (q.maxDepth === undefined) out.push({ kind: 'queue', name: q.name, issue: 'no max depth' });
    }
    for (const f of design.fanouts ?? []) {
      if (f.maxTargets === undefined) out.push({ kind: 'fanout', name: f.name, issue: 'no target cap' });
    }
    for (const e of design.endpoints ?? []) {
      const name = e.method + ' ' + e.path;
      if (['POST', 'PUT', 'PATCH'].includes(e.method) && e.maxBodyBytes === undefined)
        out.push({ kind: 'endpoint', name, issue: 'no body limit' });
      if (e.list && e.pageSize === undefined) out.push({ kind: 'endpoint', name, issue: 'unpaginated list' });
    }
    for (const r of design.retries ?? []) {
      if (r.maxAttempts === undefined) out.push({ kind: 'retry', name: r.name, issue: 'unbounded attempts' });
      if (r.backoff === undefined) out.push({ kind: 'retry', name: r.name, issue: 'no backoff' });
    }
    return out;
  }
`;

const TRACE = code`
  export function traceRequirements(reqs, components) {
    const known = new Set(reqs.map((r) => r.id));
    const served = new Set();
    const orphans = [];
    const unknown = [];
    for (const c of components) {
      let useful = false;
      for (const id of c.serves) {
        if (known.has(id)) { served.add(id); useful = true; }
        else unknown.push(c.name + ':' + id);
      }
      if (!useful) orphans.push(c.name);
    }
    return {
      untraced: reqs.filter((r) => !served.has(r.id)).map((r) => r.id),
      orphans: orphans.sort(),
      unknown: unknown.sort(),
    };
  }
`;

const RISKS = code`
  export function riskRegister(risks) {
    const band = (s) => (s >= 15 ? 'high' : s >= 8 ? 'medium' : 'low');
    return risks
      .map((r) => {
        const score = r.likelihood * r.impact;
        return { id: r.id, score, band: band(score), mitigated: Boolean(r.mitigation) };
      })
      .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
  }
`;

const TOPO_A = {
  entries: ['web'], sinks: ['db'],
  edges: [['web', 'lb'], ['lb', 'app'], ['app', 'db'], ['app', 'cache'], ['cache', 'app']],
  groups: { app: ['app1', 'app2'] },
};
const TOPO_B = {
  entries: ['public-lb', 'admin-lb'], sinks: ['orders-db', 'search'],
  edges: [['public-lb', 'api'], ['admin-lb', 'admin'], ['admin', 'orders-db'], ['api', 'orders-db'], ['api', 'indexer'], ['indexer', 'search']],
  groups: { api: ['api-1', 'api-2', 'api-3'] },
};

// ---------- Lesson 1: reading a design like a reviewer ----------

const reviewLens = lesson('review-lens', 'Reading a design like a reviewer', `
## The review round

**What you already know.** Course 54 (Deep Dives & Trade-offs) computed a blast radius from hard and soft dependencies, and course 29 multiplied availabilities along a chain. Both assumed you already knew which component to worry about. A design review is the step before: you are handed someone else's design and must find the weak points yourself.

> **How this comes up in the interview**
> - "Here is our design doc. What concerns you?" (often a senior round, sometimes a stretch question in a mid loop)
> - "What is the single biggest risk here, and what would you do first?"
> - "Walk me through what fails if this box goes down."

A reviewer reads with a fixed set of lenses, in roughly this order:

1. **Requirements traceability.** Every requirement is delivered by some component, and every component exists for some requirement. Untraced requirements are missing work; orphan components are cost.
2. **Single points of failure.** Remove one thing at a time. Does every user journey still reach the data it needs? A *redundancy group* (three app servers behind a balancer) survives while any member is up, but a whole availability zone can take a group down together.
3. **Unbounded things.** Queues with no max depth, fan-out with no cap, request bodies with no limit, list endpoints with no page size, retries with no attempt cap or backoff. Each one turns a traffic spike into an outage.
4. **Missing sections.** Failure modes, rollout and rollback, data ownership, operability (what pages someone, and how they would know).
5. **A risk register.** Score each risk as likelihood x impact, sort, and make the unmitigated high ones your headline.

A rule-table "checklist linter" over a design (no backups, secrets in env files and so on) is drilled in course 61 (\`designLint\`). Here the drills are graph and coverage analyses that a checklist cannot do.

### Worked example: finding SPOFs by removal

\`\`\`js
const up = (n) => (groups[n] ? groups[n].some((m) => !failed.has(m)) : !failed.has(n));
const seen = new Set(up(entry) ? [entry] : []);
const queue = [...seen];
while (queue.length) {
  const n = queue.shift();
  for (const m of next.get(n) ?? []) {
    if (!seen.has(m) && up(m)) { seen.add(m); queue.push(m); }
  }
}
\`\`\`

Line by line: \`up\` says a group name is up while **some** member has not failed, and a plain node is up unless it failed. The search starts at the entry only if the entry itself is up. It is a breadth-first search over the edges that only steps onto nodes that are up, and the \`seen\` set both records reachability and stops the walk from looping when two services call each other. After the walk, any required sink missing from \`seen\` is a broken journey. Repeat with each node failed in turn: every node whose failure breaks a journey is a SPOF. Repeat with every node in one zone failed together to find zone-level SPOFs.

### Common mistakes

- Counting replicas instead of failure domains: two replicas in one zone are one failure.
- Reviewing only the request path and forgetting the async path (the worker that drains the queue is also on a journey).
- Listing twenty findings with equal weight. Rank them; lead with the unmitigated high risk.
- Treating an external dependency (a payment provider) like an internal SPOF. You cannot add a replica of Stripe; you need a fallback or a degraded mode.
`, [
  quiz({
    slug: 'quiz-spot-spof',
    prompt: 'A design has one load balancer, three app servers behind it, one Postgres primary with no replica, and a Redis cache the app can run without. Which components are single points of failure for the "place order" journey?',
    options: [
      'The load balancer and the Postgres primary',
      'Only the Redis cache, because it has one node',
      'Each of the three app servers',
      'Nothing, because the app tier is replicated',
    ],
    answer: 0,
    hints: ['Remove one component at a time and ask whether an order can still be written.'],
    explanation: 'Removing any single app server leaves two more, and the app can run without the cache, so neither breaks the journey. The lone balancer and the lone primary each stop every order on their own.',
    skills: ['architecture-review', 'reliability'],
  }),
  flashcard({
    slug: 'card-correlated-replicas',
    front: 'Why can a component with two replicas still be a single point of failure?',
    back: 'If both replicas share a failure domain (same zone, same host, same bad config push, same deploy), one event takes both down. Review failure domains, not replica counts.',
    explanation: 'Redundancy math assumes independent failures. Zones and deploys are where that assumption breaks.',
  }),
  stepsEx({
    slug: 'worked-review-invites',
    title: 'Reviewing a team-invitations design',
    prompt: 'A design doc for team invitations lists: requirements R1 "send invite email", R2 "accept invite", R3 "expire after 7 days"; components api (2 servers), invites-db (single primary), email-queue (no max depth), mailer worker (1 instance, retries forever). Work through the review.',
    steps: [
      { text: 'Start with traceability. The api serves R1 and R2, the mailer serves R1. Nothing in the component list mentions expiry.',
        question: 'What is the first finding?', options: ['R3 (expiry) is untraced: no component or job implements it', 'The api should be rewritten as two services before anything else', 'The email provider should be replaced'], answer: 0 },
      { text: 'Finding 1: **R3 is untraced.** Either a scheduled job or an expires_at check on accept is missing. Next lens: SPOFs. Remove one component at a time from the "accept invite" journey (api, invites-db).',
        question: 'Which single failure breaks "accept invite"?', options: ['The invites-db primary', 'One of the two api servers', 'The mailer worker'], answer: 0 },
      { text: 'Finding 2: **invites-db is a SPOF** for accept and send. The mailer is a single instance too, but it sits on the async path: if it dies, emails are delayed, not lost, as long as the queue holds them. Next lens: unbounded things.',
        question: 'Which items are unbounded?', options: ['The email queue (no max depth) and the mailer retries (no attempt cap)', 'The api servers', 'The 7-day expiry'], answer: 0 },
      { text: 'Finding 3: **the queue and the retries are unbounded.** A provider outage would grow the queue forever while every worker retries the same messages. Cap attempts with exponential backoff, add a dead-letter queue, and alert on queue age.',
        question: 'How should the review summary open?', options: ['With the highest-impact unmitigated risk and a concrete fix', 'With a list of every finding in the order they were found, so nothing is missed', 'With praise for the choice of email provider'], answer: 0 },
      { text: 'Summary as you would say it: "Two blocking items: expiry is not implemented anywhere, and the single invites-db primary is a SPOF for both journeys; I would add a replica with automated failover. Non-blocking: cap mailer retries with backoff and a dead-letter queue, and alert on queue age." Rank first, then detail.' },
    ],
    hints: ['Use the lenses in order: traceability, SPOFs, unbounded things.'],
    explanation: 'A fixed order of lenses keeps a review from becoming a list of whatever you noticed first. Each lens produced exactly one class of finding, and the summary ranks them by impact rather than by discovery order.',
    skills: ['architecture-review'],
  }),
  fnEx({
    slug: 'broken-pairs',
    title: 'Which journeys break when these fail?',
    prompt:
      'Export `brokenPairs(topology, down)`. A topology is `{ entries, sinks, edges, groups }`: `edges` are `[from, to]` call edges; `groups` maps a group name to its member nodes (edges refer to the group name). `down` lists failed node names.\n\n' +
      'A group name is up while **at least one** member is not in `down`; any other name is up unless it is in `down`. For each entry, walk the edges breadth-first from the entry (only if the entry is up), stepping only onto names that are up and keeping a visited set so cycles terminate. Every sink not reached from an entry is a broken pair `entry + \'->\' + sink`. Return all broken pairs sorted.',
    fn: 'brokenPairs',
    cases: casesFrom(BROKEN_PAIRS, 'brokenPairs', [
      [TOPO_A, []],
      [TOPO_A, ['app1']],
      [TOPO_A, ['app1', 'app2']],
      [TOPO_A, ['web']],
      [TOPO_B, ['indexer']],
      [TOPO_B, ['orders-db', 'api-2']],
    ]),
    starter: S('brokenPairs(topology, down)'),
    solution: BROKEN_PAIRS,
    hints: ['Write an `up(name)` helper first: groups use `some`, plain nodes check `down`.', 'Run one breadth-first search per entry and compare the visited set with the sinks.'],
    explanation: 'Losing one of two app servers breaks nothing, losing both breaks the journey, and the cache cycle (app to cache to app) terminates because of the visited set. In the second topology a dead indexer only breaks the path to search, while a dead orders database breaks both entries. Reachability per failure set is the core of every SPOF review.',
    skills: ['architecture-review', 'problem-solving'],
    reviewOf: ref(M, 'review-lens', 'find-spofs'),
  }),
  fnEx({
    slug: 'unbounded-lint',
    title: 'Find the unbounded things',
    prompt:
      'Export `unboundedLint(design)`. `design` may have `queues: [{ name, maxDepth? }]`, `fanouts: [{ name, maxTargets? }]`, `endpoints: [{ method, path, maxBodyBytes?, list?, pageSize? }]`, and `retries: [{ name, maxAttempts?, backoff? }]` (missing arrays count as empty). Return findings `{ kind, name, issue }` in this order: queues, fanouts, endpoints, retries, each in input order.\n\n' +
      '- queue without `maxDepth`: `{ kind: \'queue\', name, issue: \'no max depth\' }`\n' +
      '- fanout without `maxTargets`: kind `\'fanout\'`, issue `\'no target cap\'`\n' +
      '- endpoint (name is `method + \' \' + path`): a POST, PUT or PATCH without `maxBodyBytes` gives `\'no body limit\'`; then `list: true` without `pageSize` gives `\'unpaginated list\'`\n' +
      '- retry without `maxAttempts` gives `\'unbounded attempts\'`; then without `backoff` gives `\'no backoff\'`',
    fn: 'unboundedLint',
    cases: casesFrom(UNBOUNDED, 'unboundedLint', [
      [{
        queues: [{ name: 'emails' }, { name: 'webhooks', maxDepth: 10000 }],
        fanouts: [{ name: 'notify-followers' }],
        endpoints: [{ method: 'POST', path: '/imports' }, { method: 'GET', path: '/orders', list: true }, { method: 'GET', path: '/audit', list: true, pageSize: 100 }],
        retries: [{ name: 'charge', maxAttempts: 3, backoff: 'exponential' }, { name: 'mailer' }],
      }],
      [{ endpoints: [{ method: 'PATCH', path: '/users/:id', maxBodyBytes: 65536 }, { method: 'PUT', path: '/avatars/:id', list: true }] }],
      [{ queues: [{ name: 'jobs', maxDepth: 500 }], retries: [{ name: 'webhook', maxAttempts: 8 }] }],
      [{}],
    ]),
    starter: S('unboundedLint(design)'),
    solution: UNBOUNDED,
    hints: ['Use `?? []` so a missing section is simply empty.', 'Check `=== undefined` so a deliberate limit of 0 still counts as a limit.'],
    explanation: 'Each finding is a resource that grows with load and has no ceiling: a queue that fills memory, a fan-out that turns one post into a million writes, a body that lets one request exhaust a server, a list that returns a whole table, or retries that multiply traffic during an outage. Bounding them is cheap at design time and very expensive during an incident.',
    skills: ['architecture-review', 'reliability'],
  }),
  fnEx({
    slug: 'trace-requirements',
    title: 'Trace requirements to components',
    prompt:
      'Export `traceRequirements(reqs, components)`. `reqs` is `[{ id, text }]`; `components` is `[{ name, serves }]` where `serves` lists requirement ids. Return `{ untraced, orphans, unknown }`:\n\n' +
      '- `untraced`: requirement ids no component serves, in `reqs` order\n' +
      '- `orphans`: names of components that serve no **known** requirement, sorted\n' +
      '- `unknown`: `name + \':\' + id` for every served id that is not a known requirement, sorted',
    fn: 'traceRequirements',
    cases: casesFrom(TRACE, 'traceRequirements', [
      [
        [{ id: 'R1', text: 'send invite' }, { id: 'R2', text: 'accept invite' }, { id: 'R3', text: 'expire after 7 days' }],
        [{ name: 'api', serves: ['R1', 'R2'] }, { name: 'mailer', serves: ['R1'] }, { name: 'analytics', serves: [] }],
      ],
      [
        [{ id: 'R1', text: 'upload' }, { id: 'R2', text: 'virus scan' }],
        [{ name: 'uploads', serves: ['R1'] }, { name: 'scanner', serves: ['R2', 'R9'] }, { name: 'legacy-ftp', serves: ['R7'] }],
      ],
      [[{ id: 'R1', text: 'login' }], [{ name: 'auth', serves: ['R1'] }]],
    ]),
    starter: S('traceRequirements(reqs, components)'),
    solution: TRACE,
    hints: ['Collect the set of served known ids while walking the components.', 'A component is an orphan when none of its ids is known, including when its list is empty.'],
    explanation: 'Untraced requirements are missing work (often the unglamorous ones like expiry or deletion), orphan components are cost nobody asked for, and unknown references usually mean the doc and the design drifted apart. Saying "R3 is not implemented anywhere" is one of the most valuable sentences in a review.',
    skills: ['architecture-review', 'data-transformation'],
  }),
  fnEx({
    slug: 'risk-register',
    title: 'Rank a risk register',
    prompt:
      'Export `riskRegister(risks)`. Each risk is `{ id, likelihood, impact, mitigation? }` with likelihood and impact from 1 to 5. Return `[{ id, score, band, mitigated }]` where `score = likelihood * impact`, `band` is `\'high\'` for score 15 or more, `\'medium\'` for 8 or more, else `\'low\'`, and `mitigated` is true when `mitigation` is a nonempty string. Sort by score descending, then id ascending.',
    fn: 'riskRegister',
    cases: casesFrom(RISKS, 'riskRegister', [
      [[
        { id: 'single-db', likelihood: 3, impact: 5 },
        { id: 'retry-storm', likelihood: 4, impact: 3, mitigation: 'cap attempts and add jitter' },
        { id: 'cert-expiry', likelihood: 2, impact: 4, mitigation: 'auto-renew plus alert' },
        { id: 'log-volume', likelihood: 2, impact: 2 },
      ]],
      [[{ id: 'b', likelihood: 4, impact: 4 }, { id: 'a', likelihood: 4, impact: 4, mitigation: '' }, { id: 'c', likelihood: 1, impact: 5 }]],
    ]),
    starter: S('riskRegister(risks)'),
    solution: RISKS,
    hints: ['Compute the score once and derive the band from it.', '`Boolean(\'\')` is false, so an empty mitigation does not count.'],
    explanation: 'The single database scores 15 (high) and has no mitigation, so it heads the review even though the retry storm is more likely. Sorting by likelihood times impact turns a pile of worries into an ordered agenda, and the `mitigated` flag shows which high risks are still open.',
    skills: ['architecture-review'],
  }),
  codeEx({
    slug: 'find-spofs',
    title: 'Challenge: SPOFs, zones, and external dependencies',
    difficulty: 3,
    prompt:
      'Export `findSpofs(topology)`. The topology has the `brokenPairs` shape (`entries`, `sinks`, `edges`, `groups`) plus optional `zones` (zone name to the node names in it) and `external` (names of third-party dependencies). Use the same rules: a group is up while any member is up, BFS per entry with a visited set, every entry must reach every sink.\n\n' +
      'The **nodes** are every name that appears in `entries`, `sinks` or `edges` and is not a group name, plus every group member. Return `{ spofs, external, zones }`, each sorted:\n\n' +
      '1. `spofs`: non-external nodes whose failure alone breaks at least one entry-sink pair.\n' +
      '2. `external`: external nodes whose failure alone breaks at least one pair (they need a fallback, not a replica).\n' +
      '3. `zones`: zone names whose members, failed together, break at least one pair.',
    starter: S('findSpofs(topology)'),
    solution: code`
      export function findSpofs(topology) {
        const groups = topology.groups ?? {};
        const external = new Set(topology.external ?? []);
        const next = new Map();
        for (const [from, to] of topology.edges) {
          if (!next.has(from)) next.set(from, []);
          next.get(from).push(to);
        }
        const breaks = (down) => {
          const failed = new Set(down);
          const up = (n) => (groups[n] ? groups[n].some((m) => !failed.has(m)) : !failed.has(n));
          for (const entry of topology.entries) {
            const seen = new Set(up(entry) ? [entry] : []);
            const queue = [...seen];
            while (queue.length) {
              const n = queue.shift();
              for (const m of next.get(n) ?? []) {
                if (!seen.has(m) && up(m)) { seen.add(m); queue.push(m); }
              }
            }
            if (topology.sinks.some((s) => !seen.has(s))) return true;
          }
          return false;
        };
        const names = new Set([...topology.entries, ...topology.sinks, ...topology.edges.flat()]);
        const nodes = new Set([...names].filter((n) => !groups[n]));
        for (const members of Object.values(groups)) for (const m of members) nodes.add(m);
        const spofs = [];
        const ext = [];
        for (const n of nodes) {
          if (!breaks([n])) continue;
          if (external.has(n)) ext.push(n);
          else spofs.push(n);
        }
        const zones = Object.entries(topology.zones ?? {}).filter(([, members]) => breaks(members)).map(([z]) => z);
        return { spofs: spofs.sort(), external: ext.sort(), zones: zones.sort() };
      }
    `,
    tests: [
      t('single balancer, single db, one-zone group, external payment provider', `${has('findSpofs')}
        const topo = {
          entries: ['lb'], sinks: ['db', 'stripe'],
          edges: [['lb', 'app'], ['app', 'db'], ['app', 'stripe'], ['app', 'cache'], ['cache', 'app']],
          groups: { app: ['app1', 'app2'] },
          zones: { 'az-a': ['lb', 'app1', 'db', 'cache'], 'az-b': ['app2'] },
          external: ['stripe'],
        };
        assert.deepStrictEqual(mod.findSpofs(topo), { spofs: ['db', 'lb'], external: ['stripe'], zones: ['az-a'] });`),
      t('fully redundant across two zones (the cycle must terminate)', `${has('findSpofs')}
        const topo = {
          entries: ['lb'], sinks: ['db'],
          edges: [['lb', 'app'], ['app', 'db'], ['app', 'queue'], ['queue', 'worker'], ['worker', 'app']],
          groups: { lb: ['lb1', 'lb2'], app: ['app1', 'app2'], db: ['db1', 'db2'] },
          zones: { a: ['lb1', 'app1', 'db1'], b: ['lb2', 'app2', 'db2', 'queue', 'worker'] },
        };
        assert.deepStrictEqual(mod.findSpofs(topo), { spofs: [], external: [], zones: [] });
        const oneZone = { ...topo, zones: { a: ['lb1', 'lb2', 'app1'], b: ['app2', 'db1', 'db2'] } };
        assert.deepStrictEqual(mod.findSpofs(oneZone).zones, ['a', 'b']);`),
      t('two entries, a group of one, nodes off the required path', `${has('findSpofs')}
        const topo = {
          entries: ['web-lb', 'mobile-lb'], sinks: ['orders-db'],
          edges: [['web-lb', 'gateway'], ['mobile-lb', 'gateway'], ['gateway', 'orders'], ['orders', 'orders-db'], ['orders', 'search'], ['orders', 'maps'], ['web-lb', 'cdn']],
          groups: { orders: ['orders-1'] },
          external: ['maps'],
        };
        assert.deepStrictEqual(mod.findSpofs(topo), { spofs: ['gateway', 'mobile-lb', 'orders-1', 'orders-db', 'web-lb'], external: [], zones: [] });`),
    ],
    hints: [
      'Reuse your `brokenPairs` walk as a `breaks(downList)` helper that returns true when any pair breaks.',
      'Build the node set from entries, sinks and edge endpoints, drop group names, then add every group member.',
      'Zones are just bigger failure sets: pass all of a zone\'s members to the same helper.',
    ],
    explanation: 'One reachability helper answers three review questions: which single box, which zone, and which third party can stop a journey. The redundant design survives any one node and either zone, but moving both balancers into zone a makes each zone a SPOF even though no single node is one. External dependencies are reported separately because the fix is different: a fallback or a degraded mode, not another replica.',
    skills: ['architecture-review', 'reliability'],
  }),
  outputEx({
    slug: 'output-removal',
    title: 'Remove one, then two',
    code: code`
      const groups = { app: ['app1', 'app2'] };
      const edges = { lb: ['app'], app: ['db'] };
      const up = (n, down) => (groups[n] ? groups[n].some((m) => !down.includes(m)) : !down.includes(n));
      function reaches(down) {
        const seen = new Set(up('lb', down) ? ['lb'] : []);
        const queue = [...seen];
        while (queue.length) {
          const n = queue.shift();
          for (const m of edges[n] ?? []) if (!seen.has(m) && up(m, down)) { seen.add(m); queue.push(m); }
        }
        return seen.has('db');
      }
      for (const down of [[], ['app1'], ['app1', 'app2'], ['db']]) {
        console.log(JSON.stringify(down), reaches(down) ? 'ok' : 'BROKEN');
      }`,
    hints: ['The app group is up while either member is up.'],
    explanation: 'Nothing failed and one app server failed both reach the database. Both app servers failing takes the group down, and a failed database breaks the journey directly. Only the last two lines are breakages, which is why app1 alone is not a SPOF but db is.',
  }),
  parsonsEx({
    slug: 'parsons-reach',
    title: 'Reachability with a visited set',
    prompt: 'Arrange the lines into `reach(start, next, up)`, which returns the set of names reachable from `start` through names that are up.',
    lines: [
      'function reach(start, next, up) {',
      '  const seen = new Set(up(start) ? [start] : []);',
      '  const queue = [...seen];',
      '  while (queue.length) {',
      '    const n = queue.shift();',
      '    for (const m of next.get(n) ?? []) {',
      '      if (!seen.has(m) && up(m)) { seen.add(m); queue.push(m); }',
      '    }',
      '  }',
      '  return seen;',
      '}',
    ],
    distractors: ['      if (up(m)) { seen.add(m); queue.push(m); }'],
    hints: ['The queue is seeded from the visited set.'],
    explanation: 'The visited set is seeded first (empty if the start itself is down), the queue copies it, and each step only enqueues names that are up and unseen. The distractor drops the visited check, so two services that call each other would be enqueued forever.',
    skills: ['problem-solving'],
  }),
  spotEx({
    slug: 'spot-group-every',
    title: 'Every replica is a SPOF',
    prompt: 'With `groups = { app: [\'app1\', \'app2\'] }`, the SPOF report lists both `app1` and `app2`, even though either server alone can serve traffic. Click the buggy line.',
    code: code`
      function isUp(name, groups, failed) {
        if (groups[name]) {
          return groups[name].every((m) => !failed.has(m));
        }
        return !failed.has(name);
      }`,
    bugLines: [3],
    hints: ['When should a redundancy group count as up?'],
    explanation: 'Line 3 says the group is up only if every member is up, so losing any one replica takes the whole group down and each replica looks like a SPOF. A redundancy group is up while **some** member is up: `groups[name].some((m) => !failed.has(m))`.',
    skills: ['debugging', 'architecture-review'],
  }),
  matchEx({
    slug: 'match-review-lens',
    title: 'Lens and its question',
    prompt: 'Match each review lens with the question it makes you ask.',
    pairs: [
      ['Requirements traceability', 'Which component delivers each requirement?'],
      ['SPOF review', 'What single failure stops a user journey?'],
      ['Unbounded resources', 'What grows without a limit under load?'],
      ['Rollout section', 'How does this ship and how does it roll back?'],
      ['Data ownership', 'Who is the only writer of each table?'],
      ['Operability', 'How would on-call know it is broken?'],
    ],
    hints: ['Each lens targets one class of finding.'],
    explanation: 'Running the same questions in the same order on every design is what makes a review thorough rather than lucky. The questions are also good to say out loud in the interview, because they show the interviewer your method.',
  }),
  fillEx({
    slug: 'fill-review-terms',
    title: 'Review vocabulary',
    mode: 'text',
    prompt: 'Fill in the review terms.',
    template: 'A redundancy group counts as up while ___ member is up. A risk score is likelihood ___ impact. Two replicas in the same zone share one failure ___.',
    blanks: [['any', 'at least one', 'one', 'some'], ['times', 'x', '*', 'multiplied by'], ['domain']],
    hints: ['Think "remove one", "multiply", and "what fails together".'],
    explanation: 'A group survives while any member survives; risk is likelihood times impact; and a failure domain is the set of things that fail together (a zone, a host, a deploy).',
  }),
  writtenEx({
    slug: 'written-review-checkout',
    title: 'Mock answer: what concerns you?',
    difficulty: 2,
    format: 'pr-review',
    prompt:
      'Interviewer: **"Here is our checkout design. What concerns you?"**\n\n' +
      '- Everything runs in one availability zone.\n' +
      '- Three app servers behind one load balancer.\n' +
      '- One Postgres primary, nightly backups, no replica.\n' +
      '- Sessions in a single Redis node; if it is down, users are logged out.\n' +
      '- Checkout calls the payment provider synchronously and retries until it succeeds.\n' +
      '- Order emails go on an in-memory queue with no limit.\n' +
      '- The doc has no rollout or failure-modes section.\n\n' +
      'Give your spoken review (8 to 12 sentences): rank your findings, say what each one breaks, and propose a fix for the top two.',
    starter: 'Top risk:\n\nSecond:\n\nOther findings (ranked):\n\nWhat I would do first:\n',
    solution:
      'My top concern is that everything is in one availability zone with a single Postgres primary: one zone outage or one disk failure stops every checkout, and nightly backups mean we could lose up to a day of orders. I would add a synchronous or semi-synchronous replica in a second zone with automated failover and spread the app servers across both zones. Second, the payment call retries until it succeeds: during a provider brownout that turns every checkout into a hung request and multiplies load on the provider, and without an idempotency key a retry can double-charge. I would cap attempts with exponential backoff and jitter, send an idempotency key, and fail the checkout clearly or queue it for later after the cap. Next, the email queue is in memory and unbounded: a mail outage grows memory until the app servers fall over, and a restart loses the emails, so I would move it to a durable queue with a max depth and a dead-letter queue. The single Redis node logs everyone out when it fails; replicate it or make sessions survive a cache loss. The single load balancer is also a SPOF, though managed balancers usually span zones, so I would confirm that. Finally, the missing rollout and failure-modes sections are a process gap: I would ask for both before approval. If I could only do one thing this quarter it is the database replica and multi-zone app tier, because it removes the largest blast radius.',
    rubric: [
      { id: 'mid-ranked', label: 'Mid bar: ranks the findings instead of listing them in the order given.' },
      { id: 'mid-db-spof', label: 'Mid bar: names the single zone and single database primary as SPOFs and what they break.' },
      { id: 'mid-retry', label: 'Mid bar: flags retry-until-success as unbounded and proposes a cap with backoff.' },
      { id: 'mid-queue', label: 'Mid bar: flags the unbounded in-memory queue (memory growth and loss on restart).' },
      { id: 'senior-rpo', label: 'Senior bar: quantifies data loss (nightly backups mean up to a day of orders) and ties the fix to it.' },
      { id: 'senior-double-charge', label: 'Senior bar: connects retries to double charging and asks for an idempotency key.' },
      { id: 'senior-first-step', label: 'Senior bar: says which single change to make first and why (largest blast radius).' },
    ],
    hints: ['Lens order: SPOFs, unbounded things, missing sections. Then rank.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The difference is rarely the list of findings, which most candidates get. It is the ranking, the numbers (how much data could be lost), and the second-order effect (retries cause double charges).',
    skills: ['architecture-review', 'reliability'],
  }),
]);

// ---------- Lesson 2: review feedback that lands ----------

const TRIAGE = code`
  export function triageFindings(findings) {
    const sev = (f) => f.impact + (f.reversible ? 0 : 1);
    const out = { blocking: [], questions: [], suggestions: [] };
    const sorted = [...findings].sort((a, b) => sev(b) - sev(a) || (a.id < b.id ? -1 : 1));
    for (const f of sorted) {
      if (f.confidence === 'low') out.questions.push(f.id);
      else if (sev(f) >= 3) out.blocking.push(f.id);
      else out.suggestions.push(f.id);
    }
    return out;
  }
`;

const FINDINGS = [
  { id: 'no-idempotency', area: 'data', impact: 3, reversible: true, confidence: 'high' },
  { id: 'drop-column-early', area: 'schema', impact: 2, reversible: false, confidence: 'high' },
  { id: 'cache-hit-rate', area: 'perf', impact: 2, reversible: true, confidence: 'low' },
  { id: 'queue-name', area: 'naming', impact: 1, reversible: true, confidence: 'high' },
  { id: 'log-format', area: 'ops', impact: 2, reversible: true, confidence: 'high' },
];

const reviewFeedback = lesson('review-feedback', 'Review feedback that lands', `
## From findings to feedback

**What you already know.** The previous lesson produced findings: SPOFs, unbounded resources, untraced requirements. A finding is useless if the author ignores it or the review stalls on nits. This lesson is about **how you say it**, which interviewers probe when they role-play the doc author. This round mostly appears in senior loops; mid candidates can skim it and focus on the written answer.

> **How this comes up in the interview**
> - "You found five problems. Which ones would you block the launch on?"
> - Interviewer, playing the author: "We don't have time for that. Can we ship anyway?"
> - "How would you phrase that comment so the team acts on it?"

Four habits make feedback land:

1. **Blocking vs non-blocking.** Block only on things that are high impact *and* that you are confident about. Everything else is a suggestion or a nit, labeled as such.
2. **Questions vs directives.** When you are not sure ("is the hit rate really 95%?"), ask. A question invites evidence; a directive on a guess invites a fight.
3. **Offer an alternative.** "This will double-charge on retry" is a complaint. "Accept an Idempotency-Key and store it with the order" is a review.
4. **Weight by reversibility.** A one-way door (dropping a column, a public API shape, a data format written to millions of rows) deserves more scrutiny than a two-way door (a log format, a queue name). Same impact, higher severity.

### Worked example: triage

\`\`\`js
const sev = (f) => f.impact + (f.reversible ? 0 : 1);
for (const f of sorted) {
  if (f.confidence === 'low') out.questions.push(f.id);
  else if (sev(f) >= 3) out.blocking.push(f.id);
  else out.suggestions.push(f.id);
}
\`\`\`

Line by line: severity starts at the impact (1 to 3) and adds one when the change is hard to undo. Low confidence always becomes a question, whatever the severity, because you cannot block on a guess. Confident findings with severity 3 or more block; the rest are suggestions. With the sample findings, "drop the column in the same deploy" (impact 2, irreversible) blocks, while "log format" (impact 2, reversible) does not: same impact, different door.

### Common mistakes

- Blocking on style or naming. It spends trust you need for the real issue.
- Writing every comment as a directive, including guesses.
- Pointing at a problem without a path forward.
- Treating all impact-2 findings alike, ignoring which ones can be undone next week.
`, [
  quiz({
    slug: 'quiz-blocking',
    prompt: 'Which finding should block approval of a design doc?',
    options: [
      'The migration drops the old column in the same deploy that stops writing it, so a rollback loses data',
      'The queue is named "jobs2" instead of something descriptive',
      'You suspect, without data, that the cache hit rate assumption in the capacity section is too optimistic',
      'The doc uses a different diagram tool than the team usually does',
    ],
    answer: 0,
    hints: ['Block on high impact, high confidence, and hard to undo.'],
    explanation: 'Dropping the column early is irreversible and loses data on rollback: that is exactly what blocking is for. The name and the diagram tool are nits, and the hit-rate doubt should be raised as a question because you have no evidence yet.',
    skills: ['architecture-review'],
  }),
  flashcard({
    slug: 'card-one-way-door',
    front: 'What is a one-way-door decision, and how should it change your review?',
    back: 'A change that is expensive or impossible to undo (dropped data, a public API shape, a stored data format). Give it higher severity than a reversible change of the same impact, and ask for a rollback plan or a smaller first step.',
    explanation: 'Reversibility is the multiplier that turns "worth a comment" into "worth blocking".',
  }),
  stepsEx({
    slug: 'worked-feedback-webhooks',
    title: 'Turning findings into comments',
    prompt: 'You reviewed a webhook-delivery design and found: (a) deliveries are sent inside the request transaction, (b) you think 10 workers may be too few but have no load numbers, (c) the table name is "wh". Write the comments.',
    steps: [
      { text: 'Finding (a): sending inside the transaction means a slow customer endpoint holds a database transaction open, and a rollback after a successful send leaves the customer with an event that never happened. High impact, and you are confident.',
        question: 'How should (a) be labeled?', options: ['Blocking, with an alternative', 'A question about the retry policy', 'A nit'], answer: 0 },
      { text: 'Comment (a): "Blocking (data): webhooks are sent inside the order transaction, so a rollback after a send tells the customer about an order that does not exist. Alternative: write the event to an outbox row in the same transaction and deliver it from a worker."',
        question: 'Finding (b) has no data behind it. How should it be phrased?', options: ['As a question asking for the expected load', 'As a blocking directive to use 50 workers instead', 'Leave it out entirely'], answer: 0 },
      { text: 'Comment (b): "Question (capacity): what peak delivery rate do we expect? With 10 workers and a 2 s endpoint timeout we cap at about 5 deliveries per second; is that enough for month-end?" A question with the arithmetic invites evidence instead of an argument.',
        question: 'And (c), the table name?', options: ['A clearly labeled nit, or skip it', 'Blocking, names matter', 'A question about the team naming policy'], answer: 0 },
      { text: 'Comment (c): "Nit: consider webhook_deliveries instead of wh." The final review leads with the one blocking item, then the question, then the nit. The author knows exactly what must change before approval.' },
    ],
    hints: ['Label, area, the concern, and a way forward.'],
    explanation: 'The same three findings could stall a review if all were phrased as demands. Labeling each one, backing the question with arithmetic, and giving the blocking item an alternative makes the review short to act on.',
    skills: ['architecture-review'],
  }),
  fnEx({
    slug: 'triage-findings',
    title: 'Triage review findings',
    prompt:
      'Export `triageFindings(findings)`. Each finding is `{ id, area, impact, reversible, confidence }` with impact 1 to 3 and confidence `\'high\'` or `\'low\'`. Severity is `impact + (reversible ? 0 : 1)`.\n\n' +
      'Low confidence goes to `questions` (whatever the severity). Otherwise severity 3 or more goes to `blocking`, the rest to `suggestions`. Return `{ blocking, questions, suggestions }` as id lists, each sorted by severity descending, then id ascending.',
    fn: 'triageFindings',
    cases: casesFrom(TRIAGE, 'triageFindings', [
      [FINDINGS],
      [[{ id: 'b', area: 'x', impact: 1, reversible: false, confidence: 'low' }, { id: 'a', area: 'x', impact: 3, reversible: false, confidence: 'high' }, { id: 'c', area: 'y', impact: 2, reversible: false, confidence: 'high' }]],
      [[{ id: 'only', area: 'ops', impact: 1, reversible: true, confidence: 'high' }]],
    ]),
    starter: S('triageFindings(findings)'),
    solution: TRIAGE,
    hints: ['Sort a copy once, then bucket in that order so every list comes out sorted.', 'Check confidence before severity.'],
    explanation: 'The irreversible column drop and the missing idempotency key block; the hit-rate doubt becomes a question; the queue name and log format are suggestions. A small rule like this keeps you from blocking on guesses or letting a one-way door through as a nit.',
    skills: ['architecture-review'],
    reviewOf: ref(M, 'review-feedback', 'review-summary'),
  }),
  codeEx({
    slug: 'feedback-line',
    title: 'Phrase one review comment',
    prompt:
      'Export `feedbackLine(f)` where `f` is `{ kind, area, text, alternative? }`. Build the comment with string concatenation:\n\n' +
      '- `\'blocking\'`: throws `Error(\'blocking feedback needs an alternative\')` when `alternative` is missing; otherwise `\'Blocking (\' + area + \'): \' + text + \' Alternative: \' + alternative`\n' +
      '- `\'question\'`: `\'Question (\' + area + \'): \' + text`, adding `\'?\'` at the end if `text` does not already end with one\n' +
      '- `\'suggestion\'`: `\'Suggestion (\' + area + \'): \' + text`, plus `\' Consider: \' + alternative` when there is one\n' +
      '- anything else throws `Error(\'unknown kind: \' + kind)`',
    starter: S('feedbackLine(f)'),
    solution: code`
      export function feedbackLine(f) {
        if (f.kind === 'blocking') {
          if (!f.alternative) throw new Error('blocking feedback needs an alternative');
          return 'Blocking (' + f.area + '): ' + f.text + ' Alternative: ' + f.alternative;
        }
        if (f.kind === 'question') {
          return 'Question (' + f.area + '): ' + f.text + (f.text.endsWith('?') ? '' : '?');
        }
        if (f.kind === 'suggestion') {
          return 'Suggestion (' + f.area + '): ' + f.text + (f.alternative ? ' Consider: ' + f.alternative : '');
        }
        throw new Error('unknown kind: ' + f.kind);
      }
    `,
    tests: [
      t('blocking comments carry an alternative', `${has('feedbackLine')}
        assert.equal(mod.feedbackLine({ kind: 'blocking', area: 'data', text: 'Retries can double-charge.', alternative: 'Store an Idempotency-Key with the order.' }),
          'Blocking (data): Retries can double-charge. Alternative: Store an Idempotency-Key with the order.');
        assert.throws(() => mod.feedbackLine({ kind: 'blocking', area: 'data', text: 'This is wrong.' }), /needs an alternative/);`),
      t('questions end with a question mark', `${has('feedbackLine')}
        assert.equal(mod.feedbackLine({ kind: 'question', area: 'capacity', text: 'What peak rate do we expect' }), 'Question (capacity): What peak rate do we expect?');
        assert.equal(mod.feedbackLine({ kind: 'question', area: 'ops', text: 'Who gets paged?' }), 'Question (ops): Who gets paged?');`),
      t('suggestions and unknown kinds', `${has('feedbackLine')}
        assert.equal(mod.feedbackLine({ kind: 'suggestion', area: 'naming', text: 'The table name is cryptic.', alternative: 'webhook_deliveries' }), 'Suggestion (naming): The table name is cryptic. Consider: webhook_deliveries');
        assert.equal(mod.feedbackLine({ kind: 'suggestion', area: 'docs', text: 'Add a sequence diagram.' }), 'Suggestion (docs): Add a sequence diagram.');
        assert.throws(() => mod.feedbackLine({ kind: 'rant', area: 'x', text: 'y' }), /unknown kind: rant/);`),
    ],
    hints: ['Handle each kind in its own branch and return early.', '`text.endsWith(\'?\')` decides whether to add the question mark.'],
    explanation: 'Encoding the shape makes the habit concrete: a blocking comment cannot exist without a way forward, a question reads as a question, and a suggestion is clearly optional. Reviews written this way are faster to act on because the author never has to guess what is required.',
    skills: ['architecture-review'],
  }),
  codeEx({
    slug: 'review-summary',
    title: 'Challenge: summarize a review from several reviewers',
    difficulty: 3,
    prompt:
      'Export `reviewSummary(findings)`. Findings have the `triageFindings` shape, but several reviewers may report the same `id`.\n\n' +
      '1. **Merge** findings with the same id, keeping the first one\'s `area`: `impact` is the maximum, `reversible` is true only if every report says reversible, and `confidence` is `\'high\'` if any report is high.\n' +
      '2. **Triage** the merged findings with the `triageFindings` rules (severity = impact + 1 if irreversible; low confidence is a question; severity 3+ blocks; lists sorted by severity desc, then id).\n' +
      '3. `verdict`: `\'changes-requested\'` if anything blocks, else `\'approve-with-questions\'` if there are questions, else `\'approve\'`.\n' +
      '4. `headline`: for changes-requested, `count + \' blocking: \' + areas.join(\', \')` where `areas` are the distinct areas of the blocking findings in blocking order; for approve-with-questions, `n + \' open question\'` plus `\'s\'` when n is not 1; for approve, `\'no blocking concerns\'`.\n' +
      '5. `top`: the first 3 ids of blocking followed by questions. `nits`: the number of suggestions.\n\n' +
      'Return `{ verdict, headline, top, nits }`. Do not mutate the input.',
    starter: S('reviewSummary(findings)'),
    solution: code`
      export function reviewSummary(findings) {
        const byId = new Map();
        for (const f of findings) {
          const prev = byId.get(f.id);
          if (!prev) { byId.set(f.id, { ...f }); continue; }
          prev.impact = Math.max(prev.impact, f.impact);
          prev.reversible = prev.reversible && f.reversible;
          if (f.confidence === 'high') prev.confidence = 'high';
        }
        const sev = (f) => f.impact + (f.reversible ? 0 : 1);
        const merged = [...byId.values()].sort((a, b) => sev(b) - sev(a) || (a.id < b.id ? -1 : 1));
        const blocking = [], questions = [], suggestions = [];
        for (const f of merged) {
          if (f.confidence === 'low') questions.push(f);
          else if (sev(f) >= 3) blocking.push(f);
          else suggestions.push(f);
        }
        let verdict, headline;
        if (blocking.length) {
          verdict = 'changes-requested';
          const areas = [...new Set(blocking.map((f) => f.area))];
          headline = blocking.length + ' blocking: ' + areas.join(', ');
        } else if (questions.length) {
          verdict = 'approve-with-questions';
          headline = questions.length + ' open question' + (questions.length === 1 ? '' : 's');
        } else {
          verdict = 'approve';
          headline = 'no blocking concerns';
        }
        const top = [...blocking, ...questions].slice(0, 3).map((f) => f.id);
        return { verdict, headline, top, nits: suggestions.length };
      }
    `,
    tests: [
      t('two reviewers, merged findings block', `${has('reviewSummary')}
        const findings = [
          { id: 'no-idempotency', area: 'data', impact: 2, reversible: true, confidence: 'low' },
          { id: 'drop-column-early', area: 'schema', impact: 2, reversible: false, confidence: 'high' },
          { id: 'no-idempotency', area: 'payments', impact: 3, reversible: true, confidence: 'high' },
          { id: 'cache-hit-rate', area: 'perf', impact: 2, reversible: true, confidence: 'low' },
          { id: 'queue-name', area: 'naming', impact: 1, reversible: true, confidence: 'high' },
          { id: 'single-db', area: 'data', impact: 3, reversible: true, confidence: 'high' },
        ];
        const copy = JSON.parse(JSON.stringify(findings));
        assert.deepStrictEqual(mod.reviewSummary(findings), {
          verdict: 'changes-requested', headline: '3 blocking: schema, data',
          top: ['drop-column-early', 'no-idempotency', 'single-db'], nits: 1 });
        assert.deepStrictEqual(findings, copy);`),
      t('irreversibility from any reviewer wins', `${has('reviewSummary')}
        const findings = [
          { id: 'format', area: 'storage', impact: 2, reversible: true, confidence: 'high' },
          { id: 'format', area: 'storage', impact: 1, reversible: false, confidence: 'high' },
        ];
        assert.deepStrictEqual(mod.reviewSummary(findings), { verdict: 'changes-requested', headline: '1 blocking: storage', top: ['format'], nits: 0 });`),
      t('questions only, and a clean review', `${has('reviewSummary')}
        assert.deepStrictEqual(mod.reviewSummary([
          { id: 'q1', area: 'perf', impact: 3, reversible: false, confidence: 'low' },
          { id: 'n1', area: 'docs', impact: 1, reversible: true, confidence: 'high' },
        ]), { verdict: 'approve-with-questions', headline: '1 open question', top: ['q1'], nits: 1 });
        assert.deepStrictEqual(mod.reviewSummary([
          { id: 'q1', area: 'perf', impact: 1, reversible: true, confidence: 'low' },
          { id: 'q2', area: 'ops', impact: 2, reversible: true, confidence: 'low' },
        ]).headline, '2 open questions');
        assert.deepStrictEqual(mod.reviewSummary([{ id: 'n', area: 'docs', impact: 1, reversible: true, confidence: 'high' }]),
          { verdict: 'approve', headline: 'no blocking concerns', top: [], nits: 1 });`),
    ],
    hints: [
      'Merge into a Map of copies first, so the input is untouched.',
      'After merging, the triage step is exactly `triageFindings`, but keep the finding objects instead of ids.',
      'A Set over the blocking areas keeps first-seen order and drops duplicates.',
    ],
    explanation: 'Merging is where reviews from several people go wrong: one reviewer saw a low-confidence hint, another confirmed it with data, and the merged finding should block. Irreversibility is sticky for the same reason. The verdict and headline are what the author reads first, so they must reflect the merged, ranked picture rather than whoever commented loudest.',
    skills: ['architecture-review', 'data-transformation'],
  }),
  outputEx({
    slug: 'output-triage',
    title: 'Same impact, different door',
    code: code`
      const sev = (f) => f.impact + (f.reversible ? 0 : 1);
      const findings = [
        { id: 'log-format', impact: 2, reversible: true, confidence: 'high' },
        { id: 'drop-column', impact: 2, reversible: false, confidence: 'high' },
        { id: 'hit-rate', impact: 3, reversible: false, confidence: 'low' },
      ];
      for (const f of findings) {
        const kind = f.confidence === 'low' ? 'question' : sev(f) >= 3 ? 'blocking' : 'suggestion';
        console.log(f.id, sev(f), kind);
      }`,
    hints: ['Irreversible adds one; low confidence always asks.'],
    explanation: 'The log format scores 2 and is a suggestion; the column drop also has impact 2 but is irreversible, so it scores 3 and blocks. The hit-rate concern scores 4 but is low confidence, so it becomes a question: you cannot block on a guess.',
  }),
  parsonsEx({
    slug: 'parsons-merge-finding',
    title: 'Merge a duplicate finding',
    prompt: 'Arrange the lines into `mergeInto(byId, f)`, which merges finding `f` into the map of findings already seen.',
    lines: [
      'function mergeInto(byId, f) {',
      '  const prev = byId.get(f.id);',
      '  if (!prev) {',
      '    byId.set(f.id, { ...f });',
      '    return;',
      '  }',
      '  prev.impact = Math.max(prev.impact, f.impact);',
      '  prev.reversible = prev.reversible && f.reversible;',
      '}',
    ],
    distractors: ['  prev.reversible = prev.reversible || f.reversible;'],
    hints: ['The first report is stored as a copy; later reports only strengthen it.'],
    explanation: 'A new id is stored as a copy and the function returns. Later reports raise the impact and make the finding irreversible if any reviewer says so. The distractor uses `||`, which would let one optimistic reviewer turn a one-way door back into a two-way one.',
    skills: ['data-transformation'],
  }),
  spotEx({
    slug: 'spot-door-inverted',
    title: 'The column drop is a nit',
    prompt: 'An irreversible impact-2 finding (dropping a column) is triaged as a suggestion, while a reversible impact-2 finding (log format) blocks. Click the buggy line.',
    code: code`
      function severity(f) {
        const doorBonus = f.reversible ? 1 : 0;
        return f.impact + doorBonus;
      }
      function kindOf(f) {
        if (f.confidence === 'low') return 'question';
        return severity(f) >= 3 ? 'blocking' : 'suggestion';
      }`,
    bugLines: [2],
    hints: ['Which kind of change deserves the extra point?'],
    explanation: 'Line 2 gives the bonus to reversible changes, which is backwards: the extra severity belongs to one-way doors. It should be `f.reversible ? 0 : 1`. The classification on line 7 is correct; it just receives inverted scores.',
    skills: ['debugging', 'architecture-review'],
  }),
  fillEx({
    slug: 'fill-feedback-habits',
    title: 'Feedback habits',
    mode: 'text',
    prompt: 'Fill in the review habits.',
    template: 'A blocking comment should always offer an ___. A concern you have no evidence for should be phrased as a ___. A change that is hard to undo is called a one-way ___.',
    blanks: [['alternative', 'alternatives', 'alternative approach'], ['question'], ['door']],
    hints: ['Alternative, question, door.'],
    explanation: 'Blocking without an alternative stalls the review; a guess phrased as a question invites evidence; and "one-way door" is the shorthand for decisions that deserve extra scrutiny because they cannot be rolled back cheaply.',
  }),
  matchEx({
    slug: 'match-comment-kind',
    title: 'Comment and its label',
    prompt: 'Match each review comment with how it should be labeled.',
    pairs: [
      ['Client retries can create duplicate orders; store an idempotency key', 'Blocking: confident, high impact'],
      ['Do we have numbers for the 95% cache hit rate?', 'Question: no evidence yet'],
      ['Rename "wh" to "webhook_deliveries"', 'Nit: cosmetic'],
      ['A read replica could take the reporting load later', 'Suggestion: optional improvement'],
      ['Dropping the column in the same deploy loses data on rollback', 'Blocking: one-way door'],
    ],
    hints: ['Ask: how sure am I, and can this be undone?'],
    explanation: 'Two blocking comments for two different reasons: one is high impact and certain, the other is moderate impact but irreversible. Labels let the author separate what must change from what may.',
  }),
  quiz({
    slug: 'quiz-senior-review',
    difficulty: 2,
    title: 'Which answer is senior?',
    prompt: 'Interviewer: **"You are reviewing a teammate\'s design for a CSV export that runs inside the HTTP request. What is your top comment?"** Which answer is the strongest senior-level comment?',
    options: [
      'Blocking: at 2M rows this passes the 30 s request timeout. Run it as a background job with a progress row and a download link.',
      'Exports should be async. Please move this to a job before we ship it, since synchronous work in requests is a known anti-pattern.',
      'Blocking: build an export microservice fed by a Kafka topic of order events, with its own datastore, so exports scale independently later.',
      'Looks good overall. Maybe consider performance at some point, but it is fine to ship as is and revisit it after launch if needed.',
    ],
    answer: 0,
    hints: ['Look for a number, a concrete alternative, and a proportionate fix.'],
    explanation: 'The first comment quantifies the failure (2M rows against a 30 s timeout), labels it blocking, and offers a proportionate fix. The second is right but unquantified. The third over-engineers a new service and event pipeline for a job queue problem, and the fourth waves it through.',
    skills: ['architecture-review'],
  }),
  writtenEx({
    slug: 'written-review-doc',
    title: 'Review a one-page design doc',
    difficulty: 2,
    format: 'pr-review',
    prompt:
      'Interviewer: **"Here is a one-page design doc from a teammate. Write the review you would leave."**\n\n' +
      '> **Design: invoice webhooks.** Goal: notify customer endpoints when an invoice is paid. On payment, the billing API, inside the payment transaction, POSTs the invoice JSON to each registered endpoint (customers may register up to 50). Failures are retried 3 times immediately. Payloads include the full invoice with line items and the customer\'s billing address. There is no signature on requests. We expect 2,000 payments per hour at peak. Rollout: enable for all customers on launch day.\n\n' +
      'Write 3 to 6 comments, each labeled blocking, question, or suggestion, with an area and an alternative where you block. End with a one-line verdict.',
    starter: 'Comment 1:\n\nComment 2:\n\nComment 3:\n\nVerdict:\n',
    solution:
      'Blocking (reliability): webhooks are sent inside the payment transaction, so a slow customer endpoint holds the transaction open, and a rollback after a send tells the customer about a payment that did not commit. Alternative: write a webhook_event row in the same transaction (an outbox) and deliver it from a worker.\n' +
      'Blocking (security): requests are unsigned, so customers cannot tell our webhooks from forged ones. Alternative: sign each body with a per-endpoint secret (HMAC over timestamp plus body) and document verification.\n' +
      'Blocking (reliability): 3 immediate retries hammer a struggling endpoint and give up within a second. Alternative: exponential backoff with jitter over about a day, then mark the endpoint failing and surface it in the dashboard.\n' +
      'Question (privacy): do subscribers need the billing address and every line item? Could we send the invoice id and status and let them fetch details with their API key?\n' +
      'Question (capacity): 2,000 payments per hour times up to 50 endpoints is up to 100,000 deliveries per hour, about 28 per second; how many workers and what per-endpoint timeout do we plan?\n' +
      'Suggestion (rollout): enable for a few beta customers first behind a flag, with delivery success rate on a dashboard.\n' +
      'Verdict: changes requested, three blocking items (outbox, signatures, retry policy).',
    rubric: [
      { id: 'mid-transaction', label: 'Mid bar: blocks on delivery inside the payment transaction and proposes an outbox or job.' },
      { id: 'mid-signature', label: 'Mid bar: flags unsigned requests and proposes request signing.' },
      { id: 'mid-retries', label: 'Mid bar: flags immediate retries and proposes backoff over a longer window.' },
      { id: 'mid-labels', label: 'Mid bar: labels every comment and gives an alternative for each blocking one.' },
      { id: 'senior-fanout-math', label: 'Senior bar: computes the fan-out load (payments x endpoints) and asks a capacity question with the number.' },
      { id: 'senior-data-minimization', label: 'Senior bar: questions the PII in the payload and proposes a thin event plus fetch.' },
      { id: 'senior-rollout', label: 'Senior bar: replaces launch-day-for-everyone with a flagged, observable rollout.' },
    ],
    hints: ['Transaction boundary, authenticity, retries, payload, load, rollout.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Mid answers find the transaction, signature and retry problems. Senior answers also do the fan-out arithmetic, notice the payload leaks more data than subscribers need, and change the rollout.',
    skills: ['architecture-review', 'background-jobs'],
    reviewOf: ref(M, 'review-feedback', 'written-author-pushback'),
  }),
  writtenEx({
    slug: 'written-author-pushback',
    title: 'Senior follow-up: the author pushes back',
    format: 'pr-review',
    prompt:
      'Interviewer, playing the doc author: **"We don\'t have time for an outbox before launch. We\'ll add it next quarter. Can you approve?"**\n\n' +
      'Your blocking comment was that webhooks are sent inside the payment transaction. Respond as you would in the meeting (6 to 10 sentences). Decide whether you still block, and say what would change your mind.',
    starter: 'What is actually at risk:\n\nA smaller step that fits the deadline:\n\nWhat I would accept, and the tripwire:\n',
    solution:
      'I would start by separating the two risks, because they have different costs. The data risk is that a rollback after a send tells customers about a payment that never committed, and that is a one-way door: once a customer has shipped goods on our webhook we cannot take it back. The latency risk is that a slow endpoint holds a payment transaction open, which at 28 deliveries a second could exhaust the connection pool during a customer outage. A full outbox with a delivery service might be a week of work, but the minimum safe step is much smaller: send after the transaction commits, from an after-commit hook that enqueues a job on our existing job queue, which I estimate at a day or two. That loses an event if the process crashes between commit and enqueue, which is a reversible gap we can close next quarter with the real outbox, and I would say so in the doc. So I would approve with that change, record the crash gap as a known risk with an owner and a date, and add a tripwire: an alert if webhook enqueue failures exceed a small threshold, or a reconciliation job that resends any paid invoice without a delivered event. If the team cannot make even that change, I would not approve alone; I would raise it with the tech lead as a disagreement about a data-correctness risk, not a style preference, and ask for the launch to be limited to beta customers.',
    rubric: [
      { id: 'mid-holds-line', label: 'Mid bar: keeps the core concern (events for uncommitted payments) and explains it in user terms.' },
      { id: 'mid-smaller-step', label: 'Mid bar: offers a smaller change that fits the deadline (send after commit via the existing job queue).' },
      { id: 'mid-states-decision', label: 'Mid bar: states clearly whether they approve and on what condition.' },
      { id: 'senior-door-split', label: 'Senior bar: separates the irreversible risk from the reversible one and only holds the line on the irreversible part.' },
      { id: 'senior-tripwire', label: 'Senior bar: records the residual risk with an owner and date and adds a tripwire (alert or reconciliation).' },
      { id: 'senior-escalation', label: 'Senior bar: names a respectful escalation path and a limited launch if no agreement is reached.' },
    ],
    hints: ['Which part is a one-way door? What is the cheapest change that closes it?'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior move is to negotiate on reversibility: insist only on what cannot be undone, find the smallest change that closes it, and make the remaining risk visible with a tripwire instead of a vague promise.',
    skills: ['architecture-review', 'senior-signals'],
  }),
]);

export default module_(M, 'Reviewing a Design', [reviewLens, reviewFeedback]);
