import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_sdi.mjs';

const M = 'tradeoffs';

// ---------- build-time references ----------
function scoreRef(options, weights) {
  const rows = options.map((o) => ({ name: o.name, score: Object.entries(weights).reduce((s, [k, w]) => s + w * (o.scores[k] ?? 0), 0) }));
  return rows.sort((a, b) => b.score - a.score || (a.name < b.name ? -1 : 1));
}
const pct = (p) => Math.round(p * 1e6) / 1e4;
const serialRef = (list) => pct(list.reduce((p, a) => p * a, 1));
const parallelRef = (a, n) => pct(1 - (1 - a) ** n);
const downtimeRef = (percent) => Math.round((1 - percent / 100) * 365 * 24 * 60);

function bottleneckRef(components, qps) {
  let best = null;
  let maxQps = Infinity;
  for (const c of components) {
    const calls = c.callsPerRequest ?? 1;
    const util = (qps * calls) / c.capacityQps;
    if (!best || util > best.util) best = { name: c.name, util };
    maxQps = Math.min(maxQps, c.capacityQps / calls);
  }
  return { bottleneck: best.name, utilization: Math.round(best.util * 100) / 100, maxQps: Math.floor(maxQps) };
}

function criticalRef(steps) {
  const byName = new Map(steps.map((s) => [s.name, s]));
  const memo = new Map();
  const finish = (name) => {
    if (memo.has(name)) return memo.get(name);
    const s = byName.get(name);
    let prev = null;
    for (const d of s.after) if (!prev || finish(d).total > prev.total) prev = finish(d);
    const r = { total: s.ms + (prev ? prev.total : 0), path: [...(prev ? prev.path : []), name] };
    memo.set(name, r);
    return r;
  };
  let best = null;
  for (const s of steps) if (!best || finish(s.name).total > best.total) best = finish(s.name);
  return { totalMs: best.total, path: best.path };
}

function budgetRef(target, hops) {
  const total = hops.reduce((s, h) => s + (Array.isArray(h) ? Math.max(...h.map((x) => x.ms)) : h.ms), 0);
  return { total, slack: target - total, ok: total <= target };
}

function blastRef(services, failed) {
  const down = new Set([failed]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const s of services) if (!down.has(s.name) && s.hard.some((d) => down.has(d))) { down.add(s.name); changed = true; }
  }
  const degraded = services.filter((s) => !down.has(s.name) && s.soft.some((d) => down.has(d))).map((s) => s.name).sort();
  return { down: [...down].sort(), degraded };
}

const OPTIONS = [
  { name: 'postgres', scores: { consistency: 5, writeScale: 2, opsCost: 4, queryFlex: 5 } },
  { name: 'cassandra', scores: { consistency: 2, writeScale: 5, opsCost: 2, queryFlex: 2 } },
  { name: 'dynamo', scores: { consistency: 3, writeScale: 5, opsCost: 5, queryFlex: 2 } },
];

// ---------- Lesson 1: articulating trade-offs ----------

const articulating = lesson('articulating-tradeoffs', 'Articulating trade-offs', `
## Every choice has a cost: say it

Interviewers listen for one habit above all: when you pick something, you say what it costs and when you would choose differently. A useful sentence shape:

> "I'd use **X** because **benefit tied to a requirement**. The cost is **Y**. If **condition**, I'd switch to **Z**."

For example: "I'd keep seat inventory in Postgres because we must never double-sell, and row locks give us that. The cost is write throughput on a hot event. If one event needed more than a few thousand bookings per second, I'd shard inventory by section and accept cross-section holds being harder."

Two tools make trade-offs concrete:

**A weighted decision matrix.** Score each option 1 to 5 on the criteria your requirements care about, weight the criteria, and sum. The weights are the argument: they come from the non-functional requirements.

**Availability math.** Components in **series** (a request needs all of them) multiply: 99.9% x 99.9% is about 99.8%. **Redundant** copies in **parallel** (any one is enough) fail only if all fail: 1 - (1 - 0.99)^2 = 99.99%.

### Worked example: series availability

\`\`\`js
function serialAvailability(parts) {
  const p = parts.reduce((acc, a) => acc * a, 1);   // all must be up
  return Math.round(p * 1e6) / 1e4;                 // as a percent, 4 decimals
}
serialAvailability([0.9999, 0.999, 0.9995]);       // 99.8401
\`\`\`

Line by line: start at 1 (certainly up), multiply by each component's chance of being up, then convert to a percent. Three components each at "three nines or better" still give a system below 99.9%. That is the argument for fewer hard dependencies on the request path.

### Common mistakes

- Naming a technology without a reason tied to a requirement ("I'd use Kafka because it scales").
- Claiming a choice has no downside.
- Treating availability as the best component's number instead of the product of the chain.
- Changing your mind silently when the interviewer pushes back. Restate the trade-off, then decide.
`, [
  quiz({
    slug: 'quiz-best-tradeoff',
    prompt: 'Which statement best articulates a trade-off?',
    options: [
      '"I\'d precompute feeds on write because reads are 100x writes and must be fast. The cost is heavy fan-out for accounts with millions of followers, so I\'d switch those to fan-out on read."',
      '"I\'d use Redis because it is fast."',
      '"Fan-out on write is the industry standard, so there are no real downsides."',
      '"Either approach works; it does not really matter."',
    ],
    answer: 0,
    hints: ['Look for a benefit tied to a requirement, a cost, and a switching condition.'],
    explanation: 'The first answer ties the choice to the read-heavy requirement, names the cost, and says when it would change. The others either give no reason, deny any cost, or refuse to decide.',
  }),
  flashcard({
    slug: 'card-tradeoff-sentence',
    front: 'What are the four parts of a well-articulated trade-off?',
    back: 'The **choice**, the **benefit** tied to a requirement, the **cost**, and the **condition** under which you would choose differently (and what you would choose).',
    explanation: 'Saying the switching condition shows you understand the choice instead of reciting it.',
  }),
  stepsEx({
    slug: 'worked-consistency-choice',
    title: 'Strong or eventual, per piece of data',
    prompt: 'A ticket site stores seat inventory, event descriptions, and "people viewing now" counters. Decide the consistency level for each and predict the reasoning.',
    steps: [
      { text: 'Start with the requirement that hurts most: "never sell a seat twice". Two buyers must not both see the last seat as free and both succeed.',
        question: 'What does seat inventory need?', options: ['Strong consistency on the booking write (a conditional update)', 'Eventual consistency, with a nightly job that fixes any double bookings', 'No consistency guarantees'], answer: 0 },
      { text: 'Seat inventory gets a single source of truth with a conditional update (`UPDATE seats SET status = \'held\' WHERE id = ? AND status = \'free\'`). The cost: it cannot be served from a lagging replica or cache.',
        question: 'Event descriptions change rarely. What consistency is acceptable there?', options: ['Eventual: a cached copy a few minutes stale is fine', 'Strong: every read must hit the primary, even on the browse page', 'Linearizable across regions'], answer: 0 },
      { text: 'Descriptions go behind a CDN and cache with a TTL. A typo fix taking five minutes to appear harms no one, and the primary database is spared millions of reads.',
        question: 'And the "people viewing now" counter?', options: ['Approximate and eventually consistent, aggregated every few seconds', 'Strongly consistent, with a lock taken per view and released on leave', 'Stored in the seat inventory transaction'], answer: 0 },
      { text: 'The counter is decoration: approximate counts aggregated every few seconds are fine. Summary to say out loud: "Strong where money and inventory are at stake, eventual everywhere else, because strong consistency costs latency and throughput and I only want to pay for it where it buys correctness."' },
    ],
    hints: ['Ask what goes wrong if each piece of data is briefly stale.'],
    explanation: 'Consistency is a per-data-item decision, not a system-wide one. Asking "what breaks if this is stale?" for each item gives a defensible answer and keeps the expensive guarantees small.',
    skills: ['consistency', 'system-design'],
  }),
  fnEx({
    slug: 'score-options',
    title: 'A weighted decision matrix',
    prompt: 'Export `scoreOptions(options, weights)`. Each option is `{ name, scores }` where `scores` maps criteria to 1-5. `weights` maps criteria to weights. An option\'s score is the sum over **weights** of `weight * (scores[criterion] ?? 0)`. Return `[{ name, score }]` sorted by score descending, ties by name ascending.',
    fn: 'scoreOptions',
    cases: [
      [OPTIONS, { consistency: 3, writeScale: 1, opsCost: 1, queryFlex: 2 }],
      [OPTIONS, { consistency: 1, writeScale: 4, opsCost: 2 }],
      [[{ name: 'b', scores: { x: 2 } }, { name: 'a', scores: { x: 2 } }, { name: 'c', scores: {} }], { x: 1 }],
    ].map((args) => ({ args, expect: scoreRef(...args) })),
    starter: S('scoreOptions(options, weights)'),
    solution: code`
      export function scoreOptions(options, weights) {
        const rows = options.map((o) => ({
          name: o.name,
          score: Object.entries(weights).reduce((s, [k, w]) => s + w * (o.scores[k] ?? 0), 0),
        }));
        return rows.sort((a, b) => b.score - a.score || (a.name < b.name ? -1 : 1));
      }
    `,
    hints: ['Iterate over the weights, not the scores, so unweighted criteria are ignored.'],
    explanation: 'The same three options rank differently under different weights: a booking system that weights consistency picks Postgres, while a write-heavy telemetry system that weights write scale picks Dynamo. The weights are where the requirements enter the decision.',
    skills: ['system-design'],
    reviewOf: ref(M, 'articulating-tradeoffs', 'decide'),
  }),
  fnEx({
    slug: 'serial-availability',
    title: 'Availability of a chain',
    prompt: 'Export `serialAvailability(parts)`. `parts` are availabilities as fractions (like `0.999`). Every part must be up, so multiply them. Return the result as a percent rounded to 4 decimals: `Math.round(p * 1e6) / 1e4`.',
    fn: 'serialAvailability',
    cases: [[[0.9999, 0.999, 0.9995]], [[0.999, 0.999]], [[0.99, 0.99, 0.99, 0.99, 0.99]], [[1]]].map((args) => ({ args, expect: serialRef(...args) })),
    starter: S('serialAvailability(parts)'),
    solution: code`
      export function serialAvailability(parts) {
        const p = parts.reduce((acc, a) => acc * a, 1);
        return Math.round(p * 1e6) / 1e4;
      }
    `,
    hints: ['Start the product at 1.'],
    explanation: 'Five dependencies at 99% each give only about 95.1%. Every hard dependency on the request path costs availability, which is why you make some dependencies soft (cached, async, or optional).',
    skills: ['reliability'],
  }),
  fnEx({
    slug: 'parallel-availability',
    title: 'Availability with redundancy',
    prompt: 'Export `parallelAvailability(a, n)`: `n` independent copies each available with probability `a`; the system is up if at least one is up. Return the percent rounded to 4 decimals: `Math.round(p * 1e6) / 1e4` where `p = 1 - (1 - a) ** n`.',
    fn: 'parallelAvailability',
    cases: [[0.99, 2], [0.99, 3], [0.9, 2], [0.999, 1]].map((args) => ({ args, expect: parallelRef(...args) })),
    starter: S('parallelAvailability(a, n)'),
    solution: code`
      export function parallelAvailability(a, n) {
        const p = 1 - (1 - a) ** n;
        return Math.round(p * 1e6) / 1e4;
      }
    `,
    hints: ['The system is down only when every copy is down at once.'],
    explanation: 'Two 99% copies give 99.99%, because both must fail together. The independence assumption is the catch: two replicas in the same rack, or behind the same bad deploy, fail together. Say that caveat when you use this math.',
    skills: ['reliability'],
  }),
  fnEx({
    slug: 'downtime-per-year',
    title: 'Nines to minutes',
    prompt: 'Export `downtimePerYear(percent)` returning the allowed downtime in minutes per 365-day year for an availability given as a percent (like `99.9`), rounded to the nearest minute.',
    fn: 'downtimePerYear',
    cases: [99, 99.9, 99.95, 99.99, 99.999].map((p) => ({ args: [p], expect: downtimeRef(p) })),
    starter: S('downtimePerYear(percent)'),
    solution: code`
      export function downtimePerYear(percent) {
        return Math.round((1 - percent / 100) * 365 * 24 * 60);
      }
    `,
    hints: ['A year has 365 x 24 x 60 minutes.'],
    explanation: 'Three nines is about 526 minutes (almost 9 hours) a year; four nines is about 53 minutes; five nines is about 5. Translating nines into minutes makes the cost of each extra nine obvious: at five nines, a single slow rollback blows the budget.',
    skills: ['reliability'],
  }),
  outputEx({
    slug: 'output-chain',
    title: 'Adding a dependency',
    code: code`
      const pct = (p) => (p * 100).toFixed(2) + '%';
      let path = [0.9995, 0.9995];
      console.log('lb+app', pct(path.reduce((a, b) => a * b, 1)));
      path = [...path, 0.999];
      console.log('+db', pct(path.reduce((a, b) => a * b, 1)));
      const cacheOrDb = 1 - (1 - 0.999) * (1 - 0.99);
      console.log('+db with cache fallback', pct(0.9995 * 0.9995 * cacheOrDb));`,
    hints: ['Series multiplies; a fallback is parallel.'],
    explanation: 'Two 99.95% hops give 99.90%. Adding a 99.9% database in series drops it to 99.80%. Serving from either the database or a 99% cache in parallel makes that hop 99.999%, so the path climbs back to 99.90%.',
    skills: ['reliability'],
  }),
  parsonsEx({
    slug: 'parsons-composite',
    title: 'Series of redundant tiers',
    prompt: 'Arrange the lines into `systemAvailability(tiers)`, where each tier is `{ a, copies }`: copies in a tier are parallel, and tiers are in series.',
    lines: [
      'function systemAvailability(tiers) {',
      '  let up = 1;',
      '  for (const { a, copies } of tiers) {',
      '    const tierUp = 1 - (1 - a) ** copies;',
      '    up *= tierUp;',
      '  }',
      '  return up;',
      '}',
    ],
    distractors: ['    const tierUp = a ** copies;'],
    hints: ['Inside a tier, any one copy is enough.'],
    explanation: 'Each tier is up unless all its copies fail, and the system is up only if every tier is up. The distractor `a ** copies` is the chance that **all** copies are up, which makes redundancy look harmful.',
  }),
  spotEx({
    slug: 'spot-parallel',
    title: 'Redundancy that lowers availability',
    prompt: '`replicated(0.99, 3)` returns about 0.0297, far lower than a single copy, so the design review concludes replicas hurt. It should be 0.999999. Click the buggy line.',
    code: code`
      function replicated(a, copies) {
        let allDown = 1;
        for (let i = 0; i < copies; i++) {
          allDown *= a;
        }
        return 1 - allDown;
      }`,
    bugLines: [4],
    hints: ['What should `allDown` multiply together?'],
    explanation: 'Line 4 multiplies the probability of being **up**, so `allDown` really holds the chance that all copies are up (0.9703), and line 6 turns that into nonsense. It should multiply `(1 - a)`, the chance each copy is down: 0.01 cubed is one in a million, so the system is up 99.9999% of the time.',
    skills: ['reliability', 'debugging'],
  }),
  matchEx({
    slug: 'match-choice-cost',
    title: 'Choice and its cost',
    prompt: 'Match each design choice with the cost you should name when you propose it.',
    pairs: [
      ['Fan-out on write', 'Write amplification for accounts with huge followings'],
      ['Read from replicas', 'Replication lag can show stale data'],
      ['Cache with a long TTL', 'Updates take a while to become visible'],
      ['Synchronous cross-region replication', 'Every write waits for a distant round trip'],
      ['Denormalized read model', 'Several copies to keep in sync on updates'],
      ['Async processing via a queue', 'Results are delayed and failures surface later'],
    ],
    hints: ['Each choice buys speed or scale somewhere and pays for it elsewhere.'],
    explanation: 'Naming the cost before the interviewer does shows you chose deliberately. Each of these costs also suggests a mitigation, which is a natural follow-up.',
  }),
  writtenEx({
    slug: 'written-inventory-store',
    title: 'Mock answer: defend a data store choice',
    difficulty: 2,
    prompt: 'The interviewer asks: **"For the seat inventory in your ticket system, why not just use a NoSQL store that scales writes horizontally?"** Write your spoken answer (6 to 10 sentences). Use the trade-off sentence shape, refer to a requirement, give at least one number, and say under what condition you would change your mind.',
    starter: 'My choice:\n\nWhy (requirement):\n\nCost:\n\nWhen I would switch:\n',
    solution:
      'I would keep seat inventory in a relational database like Postgres. The requirement that drives this is "never sell a seat twice": I need an atomic conditional update or a transaction around hold-and-book, and Postgres gives me that with row-level locks. Our estimates were about 30 bookings per second at peak on average, and even a big on-sale for one event is maybe a few thousand seat writes per second, which a single well-indexed primary handles. The cost is that writes for one event go through one primary, so it is a potential hot spot, and failover takes seconds. A horizontally scaled NoSQL store would give more write throughput, but I would have to rebuild the double-sell protection with conditional writes per seat and handle multi-seat holds without transactions, which is where bugs hide. If a single event needed tens of thousands of seat writes per second, I would partition inventory by event and section, keep each section on one partition so multi-seat holds stay local, and put a waiting room in front to cap the arrival rate. So: correctness first with the simple tool, and a clear plan if one partition becomes the bottleneck.',
    rubric: [
      { id: 'requirement-link', label: 'Ties the choice to a stated requirement (no double-selling) rather than to a technology preference.' },
      { id: 'number', label: 'Uses at least one number (peak booking rate or write capacity) to show the simple option is sufficient.' },
      { id: 'cost-named', label: 'Names a real cost of the choice (hot primary, failover time, write ceiling).' },
      { id: 'alternative-fair', label: 'Describes what the NoSQL option would actually require, not a straw man.' },
      { id: 'switch-condition', label: 'States a concrete condition for switching and what the switched design would look like.' },
    ],
    hints: ['Choice, requirement, number, cost, alternative, switch condition.'],
    explanation: 'Interviewers ask "why not X?" to see whether you can reason, not to make you change your answer. A strong reply ties the choice to a requirement, shows with numbers that it suffices, admits its cost, and gives a concrete switching plan.',
    skills: ['system-design', 'consistency'],
  }),
  codeEx({
    slug: 'decide',
    title: 'Challenge: hard constraints first, then preferences',
    difficulty: 3,
    prompt:
      'Export `decide(options, req)`. Each option is `{ name, consistency, p99Ms, availability, costPerMonth }` (`consistency` is `\'strong\'` or `\'eventual\'`, `availability` a percent). `req` is `{ needsStrong, maxP99Ms, minAvailability, budget }`.\n\n' +
      'For each option collect rejection reasons in this order: `\'needs strong consistency\'` (when `needsStrong` and the option is eventual), `\'p99 too high\'` (`p99Ms > maxP99Ms`), `\'availability too low\'` (`availability < minAvailability`), `\'over budget\'` (`costPerMonth > budget`).\n\n' +
      'Options with no reasons are viable. Rank viable options by `costPerMonth` ascending, then `p99Ms` ascending, then `name`. Return `{ choice, runnerUp, rejected }`: the first and second viable names (or `null`), and `rejected` as `[{ name, reasons }]` in input order.',
    starter: S('decide(options, req)'),
    solution: code`
      export function decide(options, req) {
        const viable = [];
        const rejected = [];
        for (const o of options) {
          const reasons = [];
          if (req.needsStrong && o.consistency !== 'strong') reasons.push('needs strong consistency');
          if (o.p99Ms > req.maxP99Ms) reasons.push('p99 too high');
          if (o.availability < req.minAvailability) reasons.push('availability too low');
          if (o.costPerMonth > req.budget) reasons.push('over budget');
          if (reasons.length) rejected.push({ name: o.name, reasons });
          else viable.push(o);
        }
        viable.sort((a, b) => a.costPerMonth - b.costPerMonth || a.p99Ms - b.p99Ms || (a.name < b.name ? -1 : 1));
        return { choice: viable[0]?.name ?? null, runnerUp: viable[1]?.name ?? null, rejected };
      }
    `,
    tests: [
      t('inventory store decision', `${has('decide')}
        const options = [
          { name: 'single-postgres', consistency: 'strong', p99Ms: 15, availability: 99.95, costPerMonth: 3000 },
          { name: 'cassandra', consistency: 'eventual', p99Ms: 8, availability: 99.99, costPerMonth: 9000 },
          { name: 'spanner-like', consistency: 'strong', p99Ms: 25, availability: 99.999, costPerMonth: 20000 },
          { name: 'sharded-postgres', consistency: 'strong', p99Ms: 15, availability: 99.95, costPerMonth: 7000 },
        ];
        assert.deepStrictEqual(mod.decide(options, { needsStrong: true, maxP99Ms: 50, minAvailability: 99.95, budget: 15000 }), {
          choice: 'single-postgres', runnerUp: 'sharded-postgres',
          rejected: [{ name: 'cassandra', reasons: ['needs strong consistency'] }, { name: 'spanner-like', reasons: ['over budget'] }] });`),
      t('multiple reasons and ties', `${has('decide')}
        const options = [
          { name: 'b', consistency: 'eventual', p99Ms: 10, availability: 99.9, costPerMonth: 100 },
          { name: 'a', consistency: 'eventual', p99Ms: 10, availability: 99.9, costPerMonth: 100 },
          { name: 'slow', consistency: 'eventual', p99Ms: 900, availability: 99, costPerMonth: 5000 },
        ];
        assert.deepStrictEqual(mod.decide(options, { needsStrong: false, maxP99Ms: 200, minAvailability: 99.9, budget: 1000 }), {
          choice: 'a', runnerUp: 'b', rejected: [{ name: 'slow', reasons: ['p99 too high', 'availability too low', 'over budget'] }] });`),
      t('nothing viable', `${has('decide')}
        const r = mod.decide([{ name: 'x', consistency: 'eventual', p99Ms: 1, availability: 100, costPerMonth: 1 }], { needsStrong: true, maxP99Ms: 10, minAvailability: 99, budget: 10 });
        assert.deepStrictEqual(r, { choice: null, runnerUp: null, rejected: [{ name: 'x', reasons: ['needs strong consistency'] }] });`),
    ],
    hints: ['Collect every reason for each option before deciding whether it is viable.', 'Chain comparisons with `||` for the three-level sort.', 'Optional chaining plus `?? null` handles a missing choice or runner-up.'],
    explanation: 'Separating hard constraints (must have) from preferences (cheaper, faster) is how you make a defensible choice out loud: "Cassandra is out because we need strong consistency; Spanner is out on cost; of the rest, single Postgres is cheapest, with sharded Postgres as the plan if we outgrow it." The rejected list is your trade-off narration.',
    skills: ['system-design'],
  }),
]);

// ---------- Lesson 2: deep dives and bottlenecks ----------

const deepDives = lesson('deep-dives', 'Deep dives and bottlenecks', `
## Where to go deep

After the high-level design, you (or the interviewer) pick one or two components to work out in detail. Choose where the prompt is **hard**:

- the component with the highest load (from your estimates),
- the place where correctness is at risk (double booking, lost messages, duplicate charges),
- the part that does not exist off the shelf (matching drivers, ranking, presence).

Then find the **bottleneck**: the component that saturates first as load grows. For each component compute utilization = load / capacity, remembering that one user request may cause several calls to a component (fan-out). The highest utilization is your bottleneck, and the smallest capacity / calls-per-request is the system's maximum throughput.

Latency works the same way along the **critical path**: steps that run in sequence add up, steps that run in parallel cost the slowest one. A latency budget ("200 ms p99 total, 30 ms for auth, 80 ms for the database...") shows where to spend effort.

### Worked example: the longest dependency chain

\`\`\`js
// steps: [{ name, ms, after: [names it waits for] }]
function finish(name, byName, memo = new Map()) {
  if (memo.has(name)) return memo.get(name);
  const s = byName.get(name);
  const waits = s.after.map((d) => finish(d, byName, memo));   // parallel predecessors
  const total = s.ms + Math.max(0, ...waits);                  // wait for the slowest
  memo.set(name, total);
  return total;
}
\`\`\`

Line by line: a step can start only when **all** its predecessors finish, so it waits for the slowest one (\`Math.max\`), then adds its own time. Memoizing keeps it linear even when many steps share a predecessor.

### Common mistakes

- Deep-diving the easy part (the load balancer) instead of the hard part (inventory contention).
- Ignoring fan-out: one feed request may make 20 cache calls.
- Adding parallel step latencies instead of taking the maximum.
- Proposing fixes before identifying which component actually saturates.
`, [
  quiz({
    slug: 'quiz-deep-dive-pick',
    prompt: 'In a ride-hailing design, which component is the strongest choice for a deep dive?',
    options: [
      'Matching riders to nearby drivers from a stream of location updates',
      'The load balancer in front of the API',
      'The user sign-up form',
      'Static assets on the CDN',
    ],
    answer: 0,
    hints: ['Where are load, correctness, and custom logic all concentrated?'],
    explanation: 'Matching combines the highest write load (location updates), custom logic (geo search), and correctness (one driver, one ride). The other components are standard and add little signal.',
  }),
  flashcard({
    slug: 'card-critical-path',
    front: 'How do sequential and parallel steps combine in a latency budget?',
    back: 'Sequential steps **add**. Parallel steps cost the **slowest** one (the maximum). The critical path is the longest chain of dependent steps.',
    explanation: 'Moving independent calls from sequential to parallel is often the cheapest latency win.',
  }),
  stepsEx({
    slug: 'worked-bottleneck-10x',
    title: 'What breaks at 10x?',
    prompt: 'A feed service handles 2,000 requests/s today. Each request makes 1 call to the API tier (capacity 20,000/s), 10 calls to the cache (capacity 200,000/s), and 0.2 calls to the database (capacity 5,000/s). The interviewer asks: "What breaks first at 10x?"',
    steps: [
      { text: 'At 10x the load is 20,000 requests/s. Compute each component\'s load: API 20,000/s, cache 200,000/s, database 4,000/s.',
        question: 'Which component is at the highest utilization?', options: ['API tier and cache, both at 100%', 'The database, at 80% of its connection limit', 'Nothing is above 50%'], answer: 0 },
      { text: 'API: 20,000 / 20,000 = 100%. Cache: 200,000 / 200,000 = 100%. Database: 4,000 / 5,000 = 80%. Two components saturate together, even though the database "feels" like the weak spot.',
        question: 'What is the maximum request rate the current system can carry?', options: ['20,000 requests/s', '25,000 requests/s', '5,000 requests/s'], answer: 0 },
      { text: 'Max throughput is the smallest capacity / calls ratio: API 20,000, cache 200,000 / 10 = 20,000, database 5,000 / 0.2 = 25,000. So **20,000 requests/s**, with zero headroom.',
        question: 'Which fix helps the cache most cheaply?', options: ['Batch the 10 cache lookups into one multi-get per request', 'Add read replicas to the database and route the feed reads there', 'Add a CDN for images'], answer: 0 },
      { text: 'A multi-get turns 10 round trips into 1, cutting cache operations dramatically, and the API tier scales by adding stateless servers. Then the database at 80% becomes the next bottleneck, so the answer ends with "and after that, the database, which I would address with more cache hits or read replicas."' },
    ],
    hints: ['Multiply by calls per request before dividing by capacity.'],
    explanation: 'Fan-out turns a modest request rate into a large component load. Computing utilization per component, instead of guessing, finds the real bottleneck and also tells you what comes next after you fix it.',
    skills: ['scalability', 'capacity-estimation'],
  }),
  fnEx({
    slug: 'find-bottleneck',
    title: 'Find the bottleneck',
    prompt: 'Export `findBottleneck(components, qps)`. Each component is `{ name, capacityQps, callsPerRequest? }` (default 1 call per request). Utilization is `qps * calls / capacityQps`. Return `{ bottleneck, utilization, maxQps }`: the name with the highest utilization (first on ties), that utilization rounded to 2 decimals, and the system maximum `Math.floor(min(capacityQps / calls))`.',
    fn: 'findBottleneck',
    cases: [
      [[{ name: 'api', capacityQps: 20000 }, { name: 'cache', capacityQps: 200000, callsPerRequest: 10 }, { name: 'db', capacityQps: 5000, callsPerRequest: 0.2 }], 2000],
      [[{ name: 'api', capacityQps: 20000 }, { name: 'search', capacityQps: 3000, callsPerRequest: 0.5 }, { name: 'db', capacityQps: 8000, callsPerRequest: 1.5 }], 4000],
      [[{ name: 'only', capacityQps: 1000 }], 1500],
    ].map((args) => ({ args, expect: bottleneckRef(...args) })),
    starter: S('findBottleneck(components, qps)'),
    solution: code`
      export function findBottleneck(components, qps) {
        let best = null;
        let maxQps = Infinity;
        for (const c of components) {
          const calls = c.callsPerRequest ?? 1;
          const util = (qps * calls) / c.capacityQps;
          if (!best || util > best.util) best = { name: c.name, util };
          maxQps = Math.min(maxQps, c.capacityQps / calls);
        }
        return { bottleneck: best.name, utilization: Math.round(best.util * 100) / 100, maxQps: Math.floor(maxQps) };
      }
    `,
    hints: ['Utilization above 1 means the component is already overloaded.', 'Track the minimum of capacity / calls at the same time.'],
    explanation: 'The bottleneck is a calculation, not a feeling. In the second case the database is at 75% while search sits at 67%, and the whole system tops out at 5,333 requests per second because of the database\'s 1.5 calls per request.',
    skills: ['scalability', 'capacity-estimation'],
    reviewOf: ref(M, 'deep-dives', 'simulate-backlog'),
  }),
  fnEx({
    slug: 'critical-path',
    title: 'The critical path',
    prompt: 'Export `criticalPath(steps)`. Each step is `{ name, ms, after }` where `after` lists the names it waits for (all must finish first). A step finishes at its own `ms` plus the latest finish among its predecessors. Return `{ totalMs, path }`: the latest finish time over all steps and the chain of names that produces it, from first to last. On ties, prefer the predecessor (and the final step) that appears first.',
    fn: 'criticalPath',
    cases: [
      [[{ name: 'auth', ms: 20, after: [] }, { name: 'profile', ms: 30, after: ['auth'] }, { name: 'feed-ids', ms: 50, after: ['auth'] }, { name: 'hydrate', ms: 40, after: ['feed-ids'] }, { name: 'render', ms: 10, after: ['profile', 'hydrate'] }]],
      [[{ name: 'a', ms: 5, after: [] }, { name: 'b', ms: 5, after: [] }, { name: 'c', ms: 1, after: ['a', 'b'] }]],
      [[{ name: 'solo', ms: 7, after: [] }]],
      [[{ name: 'first', ms: 5, after: [] }, { name: 'second', ms: 5, after: [] }]],
    ].map((args) => ({ args, expect: criticalRef(...args) })),
    starter: S('criticalPath(steps)'),
    solution: code`
      export function criticalPath(steps) {
        const byName = new Map(steps.map((s) => [s.name, s]));
        const memo = new Map();
        const finish = (name) => {
          if (memo.has(name)) return memo.get(name);
          const s = byName.get(name);
          let prev = null;
          for (const d of s.after) if (!prev || finish(d).total > prev.total) prev = finish(d);
          const r = { total: s.ms + (prev ? prev.total : 0), path: [...(prev ? prev.path : []), name] };
          memo.set(name, r);
          return r;
        };
        let best = null;
        for (const s of steps) if (!best || finish(s.name).total > best.total) best = finish(s.name);
        return { totalMs: best.total, path: best.path };
      }
    `,
    hints: ['Recursively compute each step\'s finish time and remember the path that led to it.', 'Use strict `>` so earlier entries win ties.'],
    explanation: 'In the feed example the profile fetch (30 ms) runs alongside the feed-ids and hydrate chain (90 ms), so the critical path is auth, feed-ids, hydrate, render: 120 ms. Speeding up the profile call would change nothing; speeding up hydration would.',
    skills: ['memoization'],
  }),
  fnEx({
    slug: 'budget-check',
    title: 'Check a latency budget',
    prompt: 'Export `budgetCheck(targetMs, hops)`. `hops` run in sequence; each hop is either `{ name, ms }` or an array of such objects that run **in parallel** (the hop costs the slowest). Return `{ total, slack, ok }` with `slack = targetMs - total` and `ok = total <= targetMs`.',
    fn: 'budgetCheck',
    cases: [
      [200, [{ name: 'lb', ms: 2 }, { name: 'auth', ms: 15 }, [{ name: 'feed', ms: 60 }, { name: 'ads', ms: 90 }, { name: 'profile', ms: 25 }], { name: 'render', ms: 30 }]],
      [100, [{ name: 'a', ms: 40 }, { name: 'b', ms: 40 }, { name: 'c', ms: 40 }]],
      [100, [[{ name: 'a', ms: 40 }, { name: 'b', ms: 40 }, { name: 'c', ms: 40 }]]],
    ].map((args) => ({ args, expect: budgetRef(...args) })),
    starter: S('budgetCheck(targetMs, hops)'),
    solution: code`
      export function budgetCheck(targetMs, hops) {
        const total = hops.reduce((s, h) => s + (Array.isArray(h) ? Math.max(...h.map((x) => x.ms)) : h.ms), 0);
        return { total, slack: targetMs - total, ok: total <= targetMs };
      }
    `,
    hints: ['`Array.isArray` tells a parallel group from a single hop.'],
    explanation: 'The same three 40 ms calls cost 120 ms in sequence and 40 ms in parallel. In the first case the ads call (90 ms) owns the parallel group, so the fix is to give ads a strict timeout and render without them if late.',
    skills: ['reliability'],
  }),
  fnEx({
    slug: 'blast-radius',
    title: 'Blast radius of a failure',
    prompt: 'Export `blastRadius(services, failed)`. Each service is `{ name, hard, soft }` listing dependency names. A service is **down** if any hard dependency is down (transitively); the failed service is down too. A service that is not down but has a soft dependency that is down is **degraded**. Return `{ down, degraded }`, both sorted alphabetically.',
    fn: 'blastRadius',
    cases: [
      [[{ name: 'api', hard: ['auth', 'db'], soft: ['recs'] }, { name: 'auth', hard: ['db'], soft: [] }, { name: 'db', hard: [], soft: [] }, { name: 'recs', hard: ['feature-store'], soft: [] }, { name: 'feature-store', hard: [], soft: [] }, { name: 'web', hard: ['api'], soft: [] }], 'feature-store'],
      [[{ name: 'api', hard: ['auth', 'db'], soft: ['recs'] }, { name: 'auth', hard: ['db'], soft: [] }, { name: 'db', hard: [], soft: [] }, { name: 'recs', hard: [], soft: [] }, { name: 'web', hard: ['api'], soft: [] }, { name: 'admin', hard: [], soft: ['auth'] }], 'db'],
    ].map((args) => ({ args, expect: blastRef(...args) })),
    starter: S('blastRadius(services, failed)'),
    solution: code`
      export function blastRadius(services, failed) {
        const down = new Set([failed]);
        let changed = true;
        while (changed) {
          changed = false;
          for (const s of services) {
            if (!down.has(s.name) && s.hard.some((d) => down.has(d))) { down.add(s.name); changed = true; }
          }
        }
        const degraded = services.filter((s) => !down.has(s.name) && s.soft.some((d) => down.has(d))).map((s) => s.name).sort();
        return { down: [...down].sort(), degraded };
      }
    `,
    hints: ['Keep sweeping the list until no new service goes down.', 'Compute degraded only after the down set is final.'],
    explanation: 'A failing recommendation pipeline only degrades the API (no recommendations shown) because it is a soft dependency. A failing database takes down auth, the API, and the web tier. Turning hard dependencies into soft ones, with fallbacks, is the most common answer to "what happens when X fails?"',
    skills: ['reliability'],
  }),
  parsonsEx({
    slug: 'parsons-finish-time',
    title: 'Finish time with memoization',
    prompt: 'Arrange the lines into `finish(name)`, which returns when a step finishes given that it waits for all steps in `after`.',
    lines: [
      'function finish(name) {',
      '  if (memo.has(name)) return memo.get(name);',
      '  const step = byName.get(name);',
      '  const waits = step.after.map(finish);',
      '  const total = step.ms + Math.max(0, ...waits);',
      '  memo.set(name, total);',
      '  return total;',
      '}',
    ],
    distractors: ['  const total = step.ms + waits.reduce((a, b) => a + b, 0);'],
    hints: ['Predecessors run in parallel with each other.'],
    explanation: 'The memo check comes first, predecessors are resolved recursively, and the step waits for the slowest of them. The distractor adds the predecessor times, treating parallel work as sequential and overstating latency.',
    skills: ['memoization'],
  }),
  spotEx({
    slug: 'spot-fanout-ignored',
    title: 'The cache looks idle',
    prompt: 'With 2,000 requests/s and 10 cache calls per request against a 50,000 ops/s cache, the report says the cache is at 4% utilization. It is really at 40%. Click the buggy line.',
    code: code`
      function utilizations(components, qps) {
        return components.map((c) => {
          const calls = c.callsPerRequest ?? 1;
          const load = qps;
          return { name: c.name, util: load / c.capacityQps };
        });
      }`,
    bugLines: [4],
    hints: ['Where is `calls` used?'],
    explanation: 'Line 4 ignores fan-out: the cache receives `qps * calls` operations, not `qps`. The variable `calls` on line 3 is computed and never used, which is often the clue for this kind of bug.',
    skills: ['debugging', 'capacity-estimation'],
  }),
  fillEx({
    slug: 'fill-utilization',
    title: 'Utilization and headroom',
    prompt: 'Complete the helper that reports whether a component still has headroom under a 70% target.',
    template: 'function headroom(qps, calls, capacity) {\n  const load = qps ___ calls;\n  const util = load ___ capacity;\n  return util ___ 0.7;\n}',
    blanks: [['*'], ['/'], ['<=', '<']],
    hints: ['Load grows with fan-out; utilization is load over capacity.'],
    explanation: 'Load is requests times calls per request, utilization is load divided by capacity, and there is headroom while utilization stays at or under the 70% target.',
  }),
  matchEx({
    slug: 'match-symptom-fix',
    title: 'Symptom to likely fix',
    prompt: 'Match each deep-dive finding with the fix you would propose.',
    pairs: [
      ['Ten sequential cache reads per request', 'Batch them into one multi-get'],
      ['One celebrity key gets 40% of reads', 'Replicate the hot key or cache it locally'],
      ['Primary database CPU at 90% from reads', 'Serve reads from replicas or a cache'],
      ['Requests pile up behind a slow partner API', 'Strict timeout and a fallback response'],
      ['Write bursts during a launch overload workers', 'Buffer writes in a queue and drain steadily'],
    ],
    hints: ['Match the mechanism of the problem, not just the component.'],
    explanation: 'Each fix targets the mechanism: round trips, skew, read load, slow dependencies, and bursts. Naming the mechanism first ("this is a hot key problem") makes the fix sound inevitable rather than guessed.',
    skills: ['scalability'],
  }),
  codeEx({
    slug: 'simulate-backlog',
    title: 'Challenge: simulate a backlog',
    difficulty: 3,
    prompt:
      'Export `simulateBacklog(arrivals, capacityPerTick, maxQueue)`. Simulate a FIFO queue in front of a worker, one tick per entry of `arrivals`:\n\n' +
      '1. `arrivals[i]` requests arrive at tick `i`. They join the queue until it holds `maxQueue` requests; the rest are **dropped**.\n' +
      '2. Then up to `capacityPerTick` requests are processed from the front. A request\'s wait is `processingTick - arrivalTick`.\n\n' +
      'Return `{ processed, dropped, maxQueue, finalQueue, avgWait }`: totals, the largest queue length seen **after processing** in any tick, the length after the last tick, and the average wait of processed requests rounded to 2 decimals (0 if none). Do not run extra ticks after the last arrival.',
    starter: S('simulateBacklog(arrivals, capacityPerTick, maxQueue)'),
    solution: code`
      export function simulateBacklog(arrivals, capacityPerTick, maxQueue) {
        const queue = []; // groups: { tick, count }
        let length = 0, processed = 0, dropped = 0, peak = 0, waitSum = 0;
        arrivals.forEach((n, tick) => {
          const admitted = Math.min(n, maxQueue - length);
          dropped += n - admitted;
          if (admitted > 0) { queue.push({ tick, count: admitted }); length += admitted; }
          let budget = capacityPerTick;
          while (budget > 0 && queue.length) {
            const head = queue[0];
            const take = Math.min(budget, head.count);
            head.count -= take;
            budget -= take;
            length -= take;
            processed += take;
            waitSum += take * (tick - head.tick);
            if (head.count === 0) queue.shift();
          }
          peak = Math.max(peak, length);
        });
        return { processed, dropped, maxQueue: peak, finalQueue: length, avgWait: processed ? Math.round((waitSum / processed) * 100) / 100 : 0 };
      }
    `,
    tests: [
      t('a burst that drains', `${has('simulateBacklog')}
        assert.deepStrictEqual(mod.simulateBacklog([10, 10, 30, 0, 0, 0], 12, 100),
          { processed: 50, dropped: 0, maxQueue: 18, finalQueue: 0, avgWait: 0.48 });`),
      t('a bounded queue drops the excess', `${has('simulateBacklog')}
        assert.deepStrictEqual(mod.simulateBacklog([50, 50, 50], 10, 30),
          { processed: 30, dropped: 100, maxQueue: 20, finalQueue: 20, avgWait: 1 });`),
      t('steady state under capacity', `${has('simulateBacklog')}
        assert.deepStrictEqual(mod.simulateBacklog([5, 5, 5, 5], 10, 10), { processed: 20, dropped: 0, maxQueue: 0, finalQueue: 0, avgWait: 0 });
        assert.deepStrictEqual(mod.simulateBacklog([], 10, 10), { processed: 0, dropped: 0, maxQueue: 0, finalQueue: 0, avgWait: 0 });`),
      t('single requests and a capacity of one', `${has('simulateBacklog')}
        assert.deepStrictEqual(mod.simulateBacklog([1, 1, 0], 1, 10), { processed: 2, dropped: 0, maxQueue: 0, finalQueue: 0, avgWait: 0 });
        assert.deepStrictEqual(mod.simulateBacklog([3, 1, 0], 2, 10), { processed: 4, dropped: 0, maxQueue: 1, finalQueue: 0, avgWait: 0.25 });`),
    ],
    hints: ['Store the queue as groups of `{ tick, count }` instead of one entry per request.', 'Admit `min(arrivals, maxQueue - length)`; the rest are dropped.', 'Each processed request adds `tick - arrivalTick` to the wait total.'],
    explanation: 'This is the mechanism behind every "what happens during the spike?" question. A burst above capacity builds a backlog that adds waiting time, and a bounded queue converts overload into explicit drops instead of unbounded latency. In an interview you would say: "the queue absorbs a 3x burst for a few seconds; beyond that we shed load deliberately."',
    skills: ['scalability', 'reliability'],
  }),
]);

export default module_(M, 'Deep Dives & Trade-offs', [articulating, deepDives]);
