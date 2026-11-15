import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_pa.mjs';

const M = 'capacity-autoscaling';

// ---------- build-time references ----------
function azLossRef(peakQps, perInstance, azs, targetUtil) {
  if (azs < 2) return null;
  const perAz = Math.ceil(peakQps / (azs - 1) / (perInstance * targetUtil));
  return { perAz, total: perAz * azs };
}
function runwayRef(load, capacity, growth) {
  if (load > capacity) return 0;
  if (growth <= 0) return null;
  for (let m = 1; m <= 120; m++) if (load * (1 + growth) ** m > capacity) return m;
  return null;
}
function startByRef(runway, leadMonths) {
  if (runway === null) return { month: null, status: 'ok' };
  const month = runway - leadMonths;
  return { month, status: month < 0 ? 'late' : month === 0 ? 'now' : 'ok' };
}
function diskRef(usedGb, capacityGb, gbPerMonth, maxFill) {
  const limit = capacityGb * maxFill;
  if (usedGb > limit) return 0;
  if (gbPerMonth <= 0) return null;
  for (let m = 1; m <= 1200; m++) if (usedGb + m * gbPerMonth > limit) return m;
  return null;
}
const RANK = { late: 0, now: 1, ok: 2 };
function reviewRef(services, growth, leadTimes) {
  return services
    .map((s) => {
      const runway = runwayRef(s.load, s.capacity, s.growth ?? growth);
      const sb = startByRef(runway, leadTimes[s.kind] ?? 0);
      return { name: s.name, runway, startIn: sb.month, status: sb.status };
    })
    .sort((a, b) => RANK[a.status] - RANK[b.status]
      || (a.startIn === null) - (b.startIn === null)
      || (a.startIn ?? 0) - (b.startIn ?? 0)
      || (a.name < b.name ? -1 : 1));
}
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const targetRef = (current, metric, target, min, max) => clamp(Math.ceil((current * metric) / target), min, max);
const queueRef = (depth, rate, drainSec) => (depth === 0 ? 0 : Math.ceil(depth / (rate * drainSec)));
function stepRef(metric, steps) {
  for (const s of steps) if (metric >= s.lower && (s.upper === null || metric < s.upper)) return s.adjust;
  return 0;
}
function signalRef(service) {
  if (service.kind === 'database' || service.kind === 'cache') return 'manual';
  if (service.kind === 'worker') return 'queue-depth';
  return service.ioBound ? 'concurrency' : 'cpu';
}

// ---------- Lesson 1: headroom and runway ----------

const headroom = lesson('headroom', 'AZ-loss headroom and growth runway', `
## Capacity is a failure-domain question and a time question

Course 54 sized a fleet for peak with \`serversNeeded\`: peak over usable capacity per server, plus one spare. Production adds two things to that answer.

**1. Survive losing an availability zone at peak.** With three AZs, losing one leaves two, and those two must carry the whole peak. So each AZ is sized for \`peak / (AZs - 1)\`, not \`peak / AZs\`. Three AZs means paying for 50% more than the load; two AZs means 100% more. That overhead is the price of the failure domain, and it is why "two AZs" is a weak answer.

**2. Know when you run out, and start early enough.** Load grows. With compound monthly growth \`g\`, load after \`m\` months is \`load * (1 + g)^m\`. The **runway** is the first month that exceeds capacity. Every fix has a **lead time**: a new app server takes minutes, a bigger database instance needs a planned failover, sharding the primary takes months of engineering. **Start by** = runway minus lead time. A negative number means you are already late.

### Worked example: runway

\`\`\`js
function runwayMonths(load, capacity, growth) {
  if (load > capacity) return 0;                    // already over
  if (growth <= 0) return null;                     // never, at this rate
  for (let m = 1; m <= 120; m++) {
    if (load * (1 + growth) ** m > capacity) return m;
  }
  return null;                                      // more than ten years away
}
runwayMonths(4000, 10000, 0.08);  // 12
\`\`\`

Line by line: 4,000 writes per second against a primary that tops out at 10,000, growing 8% a month, crosses the line in month 12. If sharding takes 9 months, you start by month 3. That sentence ("we have a year, and we must start the sharding work this quarter") is what interviewers listen for. Courses later in the track (61, the follow-up gauntlet) reuse these numbers rather than re-deriving them.

Storage grows differently: usually roughly **linearly** (GB per month), so its runway is a straight line to a fill threshold (80%, because a full disk is an outage and most databases slow down well before 100%).

### How this comes up in the interview

| Interviewer asks | What they listen for |
|---|---|
| "How many instances?" | Peak, per-instance capacity, target utilization, and AZ loss |
| "When does this break?" | A month, a lead time, and a start-by date |

### Common mistakes

- Sizing each AZ for \`peak / AZs\`, which falls over the moment an AZ fails at peak.
- Using simple (linear) growth for traffic that compounds.
- Quoting the runway without the lead time of the fix.
- Letting storage reach 100% before acting.
`, [
  quiz({
    slug: 'quiz-az-loss',
    prompt: 'Peak load is 12,000 QPS across three availability zones. Why size each AZ to carry 6,000 QPS instead of 4,000?',
    options: [
      'If one AZ fails at peak, the remaining two must carry all 12,000',
      'Load balancers always send half the traffic to one AZ',
      'Each AZ must be able to carry the full 12,000 alone in case two zones fail together',
      'Cloud providers bill per AZ, so bigger AZs are cheaper',
    ],
    answer: 0,
    hints: ['How many AZs are left after one fails?'],
    explanation: 'After losing one of three AZs, two remain, so each must carry half the peak. Sizing each AZ to carry everything alone (N=1 survivor) is over-provisioning for losing two AZs at once, which is rarely the requirement.',
    skills: ['capacity-estimation', 'reliability'],
  }),
  flashcard({
    slug: 'card-start-by',
    front: 'How do runway and lead time combine into a deadline?',
    back: '**Start by = runway - lead time.** Runway is when load first exceeds capacity; lead time is how long the fix takes. A negative result means you are already late and need a stopgap.',
    explanation: 'The runway alone answers "when does it break"; the start-by date answers "when do we have to act", which is the actionable one.',
  }),
  stepsEx({
    slug: 'worked-shard-deadline',
    title: 'When must sharding start?',
    prompt: 'Interviewer: "Our Postgres primary handles 4,000 writes per second; benchmarks say it saturates at 10,000. Writes grow 8% a month. When do we need to shard?" Predict each step.',
    steps: [
      { text: 'Load after m months is 4,000 x 1.08^m. We need the first m where that exceeds 10,000, so 1.08^m > 2.5.',
        question: 'Roughly how many months is that?', options: ['About 12 months', 'About 19 months (linear growth)', 'About 3 months'], answer: 0 },
      { text: 'ln(2.5) / ln(1.08) = 0.916 / 0.077 = 11.9, so **month 12**. Linear growth of 8% of today\'s load (320 a month) would wrongly say 19 months.',
        question: 'Sharding a busy primary takes about 9 months of work. When must it start?', options: ['By month 3', 'By month 12', 'By month 21'], answer: 0 },
      { text: 'Start by = 12 - 9 = **month 3**. Say it as a decision: "the sharding project has to be staffed this quarter."',
        question: 'What could buy time if the project slips?', options: ['Cheaper levers first: a bigger instance, batching writes, moving a hot table out', 'Adding read replicas', 'Turning off backups'], answer: 0 },
      { text: 'Stopgaps with short lead times (vertical scaling, batching, moving one hot table to its own database) each add months of runway. Read replicas do not help a **write** limit. Finish with the numbers to revisit: re-measure growth monthly, because 8% versus 12% moves the deadline by months.' },
    ],
    hints: ['Compound growth, then subtract the lead time.'],
    explanation: 'The answer turns a vague "eventually" into a month and a deadline, and offers stopgaps that match the actual bottleneck. Getting compound versus linear growth right is the difference between starting on time and starting seven months late.',
    skills: ['capacity-estimation', 'scalability'],
  }),
  fnEx({
    slug: 'instances-for-az-loss',
    title: 'Instances that survive an AZ loss',
    prompt: 'Export `instancesForAzLoss(peakQps, perInstance, azs, targetUtil)`. Each instance is trusted with `perInstance * targetUtil` QPS. When one AZ fails, the remaining `azs - 1` must carry the whole peak, so `perAz = Math.ceil(peakQps / (azs - 1) / (perInstance * targetUtil))`. Return `{ perAz, total }` with `total = perAz * azs`, or `null` when `azs < 2` (one AZ cannot survive its own loss).',
    fn: 'instancesForAzLoss',
    cases: [[12000, 500, 3, 0.7], [12000, 500, 2, 0.7], [3000, 1000, 4, 0.6], [100, 500, 3, 0.7], [5000, 500, 1, 0.7]].map((args) => ({ args, expect: azLossRef(...args) })),
    starter: S('instancesForAzLoss(peakQps, perInstance, azs, targetUtil)'),
    solution: code`
      export function instancesForAzLoss(peakQps, perInstance, azs, targetUtil) {
        if (azs < 2) return null;
        const perAz = Math.ceil(peakQps / (azs - 1) / (perInstance * targetUtil));
        return { perAz, total: perAz * azs };
      }
    `,
    hints: ['After the loss, `azs - 1` zones share the peak.'],
    explanation: 'Three AZs need 54 instances for 12,000 QPS where a naive per-AZ split would give 36: the extra 18 are the price of losing a zone at peak. With two AZs the same load needs 70, because a single survivor carries everything. More, smaller failure domains are cheaper insurance.',
    skills: ['capacity-estimation', 'reliability'],
  }),
  fnEx({
    slug: 'runway-months',
    title: 'Runway with compound growth',
    prompt: 'Export `runwayMonths(load, capacity, growth)`. Load after `m` months is `load * (1 + growth) ** m`. Return `0` if `load > capacity` already, `null` if `growth <= 0`, otherwise the first month `m` from 1 to 120 where the load exceeds `capacity` (`null` if none).',
    fn: 'runwayMonths',
    cases: [[4000, 10000, 0.08], [9000, 10000, 0.05], [12000, 10000, 0.1], [500, 10000, 0], [100, 1e9, 0.01], [1000, 1000, 0.2]].map((args) => ({ args, expect: runwayRef(...args) })),
    starter: S('runwayMonths(load, capacity, growth)'),
    solution: code`
      export function runwayMonths(load, capacity, growth) {
        if (load > capacity) return 0;
        if (growth <= 0) return null;
        for (let m = 1; m <= 120; m++) {
          if (load * (1 + growth) ** m > capacity) return m;
        }
        return null;
      }
    `,
    hints: ['Loop month by month; stop at the first one over capacity.', 'Exactly at capacity is not over.'],
    explanation: 'Compound growth closes gaps faster than intuition expects: 90% utilization at 5% monthly growth leaves only 3 months. Returning `null` for "not within ten years" keeps the result JSON-friendly and honest: a forecast that far out is not a plan.',
    skills: ['capacity-estimation'],
    reviewOf: ref(M, 'headroom', 'capacity-review'),
  }),
  fnEx({
    slug: 'start-by',
    title: 'When to start the fix',
    prompt: "Export `startBy(runway, leadMonths)`. If `runway` is `null`, return `{ month: null, status: 'ok' }`. Otherwise `month = runway - leadMonths`, and `status` is `'late'` when month < 0, `'now'` when month is 0, else `'ok'`. Return `{ month, status }`.",
    fn: 'startBy',
    cases: [[12, 9], [3, 9], [6, 6], [null, 9], [24, 1]].map((args) => ({ args, expect: startByRef(...args) })),
    starter: S('startBy(runway, leadMonths)'),
    solution: code`
      export function startBy(runway, leadMonths) {
        if (runway === null) return { month: null, status: 'ok' };
        const month = runway - leadMonths;
        return { month, status: month < 0 ? 'late' : month === 0 ? 'now' : 'ok' };
      }
    `,
    hints: ['Keep the negative month; it says how late you are.'],
    explanation: 'A runway of 3 months with a 9-month project is 6 months late. The fix is not the long project alone but a stopgap with a shorter lead time to buy the missing months, which is the follow-up interviewers ask next.',
    skills: ['capacity-estimation'],
  }),
  fnEx({
    slug: 'disk-runway',
    title: 'Storage runway to a fill threshold',
    prompt: 'Export `diskRunway(usedGb, capacityGb, gbPerMonth, maxFill)`. Storage grows linearly. The limit is `capacityGb * maxFill` (for example 80% full). Return `0` if `usedGb` already exceeds the limit, `null` if `gbPerMonth <= 0`, otherwise the first month `m` from 1 to 1200 where `usedGb + m * gbPerMonth` exceeds the limit (`null` if none).',
    fn: 'diskRunway',
    cases: [[1200, 2000, 50, 0.8], [1700, 2000, 50, 0.8], [100, 2000, 0, 0.8], [1550, 2000, 50, 0.8], [10, 1000, 1, 0.5]].map((args) => ({ args, expect: diskRef(...args) })),
    starter: S('diskRunway(usedGb, capacityGb, gbPerMonth, maxFill)'),
    solution: code`
      export function diskRunway(usedGb, capacityGb, gbPerMonth, maxFill) {
        const limit = capacityGb * maxFill;
        if (usedGb > limit) return 0;
        if (gbPerMonth <= 0) return null;
        for (let m = 1; m <= 1200; m++) {
          if (usedGb + m * gbPerMonth > limit) return m;
        }
        return null;
      }
    `,
    hints: ['The threshold is a fraction of capacity, not capacity itself.', "Compute `limit = capacityGb * maxFill`. Return 0 when `usedGb > limit` and `null` when `gbPerMonth <= 0`, then loop `m` from 1 and return the first month where `usedGb + m * gbPerMonth` passes the limit."],
    explanation: '1.2 TB used of 2 TB growing 50 GB a month hits the 80% line in month 9, not month 17. Planning to a fill threshold leaves time for the resize and avoids the slowdowns (and outright failures) that come near a full disk.',
    skills: ['capacity-estimation'],
  }),
  outputEx({
    slug: 'output-compound-growth',
    title: 'Compound versus linear',
    code: code`
      let compound = 4000, linear = 4000;
      for (let m = 1; m <= 12; m++) {
        compound *= 1.08;
        linear += 4000 * 0.08;
        if (m % 4 === 0) console.log('month', m, Math.round(compound), Math.round(linear));
      }`,
    hints: ['Compound growth multiplies; linear growth adds the same 320 each month.'],
    explanation: 'After a year, compound growth reaches about 10,070 while linear reaches 7,840. The gap widens every month, so a linear forecast of compounding traffic tells you that you have far more runway than you do.',
  }),
  parsonsEx({
    slug: 'parsons-runway',
    title: 'Find the runway',
    prompt: 'Arrange the lines into `runwayMonths(load, capacity, growth)`.',
    lines: [
      'function runwayMonths(load, capacity, growth) {',
      '  if (load > capacity) return 0;',
      '  if (growth <= 0) return null;',
      '  for (let m = 1; m <= 120; m++) {',
      '    if (load * (1 + growth) ** m > capacity) return m;',
      '  }',
      '  return null;',
      '}',
    ],
    distractors: ['    if (load + growth * m > capacity) return m;'],
    hints: ['Growth compounds month over month.'],
    explanation: 'The already-over and never-grows cases come first, then the month loop. The distractor adds a growth *rate* as if it were an absolute amount per month, which is linear growth with the wrong units.',
    skills: ['capacity-estimation'],
  }),
  spotEx({
    slug: 'spot-az-divisor',
    title: 'The fleet that dies with its AZ',
    prompt: '`instancesForAzLoss(12000, 500, 3, 0.7)` should give 18 per AZ (two surviving AZs carry 12,000), but it returns 12 per AZ, and the site falls over during an AZ outage. Click the buggy line.',
    code: code`
      function instancesForAzLoss(peakQps, perInstance, azs, targetUtil) {
        if (azs < 2) return null;
        const usable = perInstance * targetUtil;
        const perAz = Math.ceil(peakQps / azs / usable);
        return { perAz, total: perAz * azs };
      }`,
    bugLines: [4],
    hints: ['How many AZs are left to carry the peak?'],
    explanation: 'Line 4 spreads the peak over all three AZs, which is only enough while all three are healthy. Dividing by `azs - 1` sizes each AZ for the moment one zone is gone.',
    skills: ['debugging', 'capacity-estimation'],
  }),
  fillEx({
    slug: 'fill-az-formula',
    title: 'The AZ-loss formula',
    prompt: 'Complete the per-AZ instance count.',
    template: 'const perAz = Math.ceil(peakQps / (azs ___ 1) / (perInstance ___ targetUtil));\nconst startIn = runway ___ leadMonths;',
    blanks: [['-'], ['*'], ['-']],
    hints: ['Surviving zones; usable capacity; runway minus lead time.'],
    explanation: 'One AZ is lost, usable capacity is the benchmark times the target utilization, and the start date is the runway minus the time the fix takes.',
  }),
  matchEx({
    slug: 'match-lead-times',
    title: 'Typical lead times',
    prompt: 'Match each capacity fix with a typical lead time (real numbers vary by team and platform).',
    pairs: [
      ['Add stateless app servers', 'Minutes'],
      ['Add a read replica', 'Hours'],
      ['Move to a bigger database instance', 'Days, with a planned failover'],
      ['Shard the primary database', 'Months of engineering'],
    ],
    hints: ['Stateless is quick; changing where data lives is slow.'],
    explanation: 'Stateless capacity is nearly instant, while anything that moves or splits data takes far longer. That is why the database is the component whose runway you watch, and why sharding must start long before it is needed.',
  }),
  fnEx({
    slug: 'capacity-review',
    title: 'Challenge: a capacity review',
    difficulty: 3,
    prompt:
      'Export `capacityReview(services, growth, leadTimes)`. Each service is `{ name, kind, load, capacity, growth? }` (its own `growth` overrides the default `growth`). `leadTimes` maps `kind` to months (missing kinds have lead time 0).\n\n' +
      'For each service compute `runway` exactly like `runwayMonths` (0 if already over, `null` if growth <= 0 or no crossing within 120 months) and `startIn`/`status` exactly like `startBy`. Return `[{ name, runway, startIn, status }]` sorted by status (`late`, then `now`, then `ok`), then `startIn` ascending with `null` last, then name.',
    fn: 'capacityReview',
    cases: [
      [[
        { name: 'orders-db', kind: 'database', load: 4000, capacity: 10000 },
        { name: 'api', kind: 'stateless', load: 6000, capacity: 9000 },
        { name: 'search', kind: 'search', load: 900, capacity: 1000, growth: 0.04 },
        { name: 'events', kind: 'database', load: 100, capacity: 10000, growth: 0 },
      ], 0.08, { database: 9, search: 2 }],
      [[
        { name: 'b', kind: 'x', load: 50, capacity: 100 },
        { name: 'a', kind: 'x', load: 50, capacity: 100 },
        { name: 'c', kind: 'x', load: 200, capacity: 100 },
      ], 0.1, { x: 8 }],
      [[
        { name: 'cache', kind: 'unknown-kind', load: 10, capacity: 100, growth: 0.5 },
        { name: 'flat', kind: 'database', load: 10, capacity: 100, growth: -0.1 },
      ], 0.02, { database: 3 }],
    ].map((args) => ({ args, expect: reviewRef(...args) })),
    starter: S('capacityReview(services, growth, leadTimes)'),
    solution: code`
      function runwayMonths(load, capacity, growth) {
        if (load > capacity) return 0;
        if (growth <= 0) return null;
        for (let m = 1; m <= 120; m++) if (load * (1 + growth) ** m > capacity) return m;
        return null;
      }
      function startBy(runway, leadMonths) {
        if (runway === null) return { month: null, status: 'ok' };
        const month = runway - leadMonths;
        return { month, status: month < 0 ? 'late' : month === 0 ? 'now' : 'ok' };
      }
      const RANK = { late: 0, now: 1, ok: 2 };

      export function capacityReview(services, growth, leadTimes) {
        return services
          .map((s) => {
            const runway = runwayMonths(s.load, s.capacity, s.growth ?? growth);
            const sb = startBy(runway, leadTimes[s.kind] ?? 0);
            return { name: s.name, runway, startIn: sb.month, status: sb.status };
          })
          .sort((a, b) => RANK[a.status] - RANK[b.status]
            || (a.startIn === null) - (b.startIn === null)
            || (a.startIn ?? 0) - (b.startIn ?? 0)
            || (a.name < b.name ? -1 : 1));
      }
    `,
    hints: ['Reuse your runway and start-by functions per service.', 'Sort by a status rank first, then by start month.', 'Subtracting booleans gives -1, 0 or 1, handy for "null last".'],
    explanation: 'The review turns per-component arithmetic into a priority list. The API runs out before the orders database (month 6 versus month 12) yet ranks below it, because the database fix takes 9 months and must start by month 3. Sorting by start-by rather than by runway is the useful instinct: what matters is when you must act, not when it breaks.',
    skills: ['capacity-estimation', 'scalability'],
  }),
]);

// ---------- Lesson 2: autoscaling ----------

const autoscaling = lesson('autoscaling', 'Autoscaling policies that don\'t flap', `
## Policies, signals, and the timing that makes them stable

An autoscaler compares a signal with a target and changes the instance count. Three common policies:

- **Target tracking**: keep a metric near a target. Desired = \`ceil(current * metric / target)\`, clamped to min and max. At 10 instances running 90% CPU with a 60% target, you want 15.
- **Step scaling**: add or remove a fixed number of instances per band of the metric (+2 above 70%, +5 above 90%).
- **Scheduled or predictive**: scale ahead of known peaks (the 9am login wave), because reacting takes time.

**The signal matters more than the policy.** CPU suits CPU-bound handlers. I/O-bound handlers (mostly waiting on other services) need concurrency or request rate. Background workers should scale on **queue depth**: workers needed = backlog / (rate per worker x seconds you allow to drain). And the primary database does not autoscale: stateful tiers are scaled deliberately, which is why the database runway from the last lesson matters.

**Timing is what makes it stable.** New instances need a **warm-up** before they serve (boot, caches, JIT). A **cooldown** after each action stops the policy from reacting to its own previous change. Without it, a load oscillating around the threshold makes the fleet **flap**: out, in, out, in. Scale out fast, scale in slowly (by one instance at a time), and protect instances from scale-in while they finish work.

### Worked example: target tracking

\`\`\`js
function targetTrackingDesired(current, metric, target, min, max) {
  const raw = Math.ceil((current * metric) / target);   // the fleet size that hits the target
  return Math.min(max, Math.max(min, raw));             // never below min, never above max
}
targetTrackingDesired(10, 90, 60, 2, 40);  // ceil(900 / 60) = 15
\`\`\`

Line by line: \`current * metric\` is the total work in "instance-percent" (10 instances at 90% is 900), dividing by the target gives the count that runs each at 60%, and the clamp keeps a broken metric from scaling to zero or to a thousand. Metrics here are whole percentages so the arithmetic stays exact.

The challenge simulates a **toy autoscaler** with exact tick rules. Real autoscalers add metric smoothing, multiple alarms and per-provider quirks; the model keeps only warm-up, cooldown and one-at-a-time scale-in, which is enough to show flapping and its fix.

### How this comes up in the interview

| Interviewer asks | What they listen for |
|---|---|
| "How does this scale?" | Which signal, which tier autoscales, and which tier does not |
| "Traffic triples in 2 minutes." | Warm-up time, pre-scaling, and what serves the gap |

### Common mistakes

- Scaling workers on CPU while the queue grows (they are waiting on I/O).
- No cooldown, so the fleet flaps around the threshold.
- Scaling in as aggressively as out, dropping capacity right before the next spike.
- Assuming the database tier will "just autoscale".
`, [
  quiz({
    slug: 'quiz-worker-signal',
    prompt: 'Email-sending workers spend most of their time waiting on the email provider\'s API. The backlog keeps growing but CPU sits at 15%. What should drive their autoscaling?',
    options: [
      'Queue depth relative to how fast each worker drains it',
      'CPU utilization with a lower target, such as 10%',
      'Memory usage of the workers',
      'The number of HTTP requests to the web tier',
    ],
    answer: 0,
    hints: ['What actually measures the work that is waiting?'],
    explanation: 'I/O-bound workers never get busy on CPU, so a CPU policy never scales them out while the backlog grows. Queue depth divided by the drain rate per worker measures the real shortfall directly.',
    skills: ['autoscaling', 'background-jobs'],
  }),
  flashcard({
    slug: 'card-warmup-cooldown',
    front: 'What do warm-up and cooldown each protect against in autoscaling?',
    back: '**Warm-up**: counting an instance as capacity before it can actually serve. **Cooldown**: reacting again before the last action has had its effect, which causes flapping.',
    explanation: 'Warm-up is about the instance; cooldown is about the policy. Both exist because scaling actions take time to show up in the metric.',
  }),
  stepsEx({
    slug: 'worked-flapping',
    title: 'A fleet that flaps',
    prompt: 'A web tier targets 50 QPS per instance. Load alternates every minute between 90 and 110 QPS. Instances take one minute to warm up, and there is no cooldown. Predict what happens.',
    steps: [
      { text: 'At 90 QPS the policy wants ceil(90 / 50) = 2 instances. At 110 it wants 3.',
        question: 'With 2 instances and load rising to 110, what does the policy do?', options: ['Launch one more instance', 'Nothing', 'Remove an instance right away'], answer: 0 },
      { text: 'It launches a third instance, which is serving a minute later, just as load falls back to 90.',
        question: 'Now 3 instances serve 90 QPS. What happens with no cooldown?', options: ['It removes one immediately, then launches again a minute later', 'It keeps 3 forever', 'It scales to zero'], answer: 0 },
      { text: 'The fleet flaps every minute: launch, remove, launch. Each launch pays the boot cost, caches start cold, and connections churn.',
        question: 'Which change stops the flapping with the least risk?', options: ['A cooldown of a few minutes plus slower scale-in', 'A lower max instance count, so scaling stops sooner', 'Scaling on memory instead'], answer: 0 },
      { text: 'With a 3-minute cooldown the simulator in this lesson drops from 23 actions to 5 over 24 minutes, and the fleet still has 3 instances during most high minutes. Scale in by one at a time, keep min at 2 for AZ redundancy, and consider that oscillating load near a threshold often means the target itself sits in the wrong place.' },
    ],
    hints: ['The policy keeps reacting to its own last action.'],
    explanation: 'Flapping is a feedback loop between the policy and the delay of its actions. A cooldown longer than the warm-up and a slower scale-in break the loop without slowing down the response to real spikes very much.',
    skills: ['autoscaling'],
  }),
  fnEx({
    slug: 'target-tracking-desired',
    title: 'Target tracking',
    prompt: 'Export `targetTrackingDesired(current, metric, target, min, max)`. `metric` and `target` are whole percentages. Desired = `Math.ceil(current * metric / target)`, clamped so it is never below `min` nor above `max`.',
    fn: 'targetTrackingDesired',
    cases: [[10, 90, 60, 2, 40], [10, 30, 60, 2, 40], [4, 30, 60, 3, 10], [20, 100, 50, 2, 25], [5, 60, 60, 1, 10], [0, 80, 50, 2, 10]].map((args) => ({ args, expect: targetRef(...args) })),
    starter: S('targetTrackingDesired(current, metric, target, min, max)'),
    solution: code`
      export function targetTrackingDesired(current, metric, target, min, max) {
        const raw = Math.ceil((current * metric) / target);
        return Math.min(max, Math.max(min, raw));
      }
    `,
    hints: ['Total work is `current * metric`.', 'Clamp after rounding.'],
    explanation: 'Twenty instances pinned at 100% against a 50% target want 40, but the max of 25 caps them: hitting max is itself an alert, because the policy can no longer protect the target. The min keeps redundancy even when the metric says one instance would do.',
    skills: ['autoscaling'],
    reviewOf: ref(M, 'autoscaling', 'simulate-autoscaler'),
  }),
  fnEx({
    slug: 'queue-desired',
    title: 'Workers from queue depth',
    prompt: 'Export `queueDesired(depth, perWorkerRate, drainSec)`: the number of workers needed to drain `depth` messages within `drainSec` seconds when each worker handles `perWorkerRate` messages per second. Workers come whole, so round up any fraction; return `0` for an empty queue.',
    fn: 'queueDesired',
    cases: [[12000, 5, 300], [12001, 5, 300], [0, 5, 300], [50, 2, 60], [1_000_000, 20, 600]].map((args) => ({ args, expect: queueRef(...args) })),
    starter: S('queueDesired(depth, perWorkerRate, drainSec)'),
    solution: code`
      export function queueDesired(depth, perWorkerRate, drainSec) {
        if (depth === 0) return 0;
        return Math.ceil(depth / (perWorkerRate * drainSec));
      }
    `,
    hints: ['One worker drains `perWorkerRate * drainSec` messages in the window.', "`depth === 0 ? 0 : Math.ceil(depth / (perWorkerRate * drainSec))`: a fraction of a worker still needs a whole worker."],
    explanation: 'The drain window is a product decision: "emails go out within 5 minutes" sets `drainSec`. A backlog of a million messages at 20 per second per worker needs 84 workers to clear in 10 minutes, a number the CPU metric would never produce.',
    skills: ['autoscaling', 'background-jobs'],
  }),
  fnEx({
    slug: 'step-policy',
    title: 'Step scaling bands',
    prompt: 'Export `stepPolicy(metric, steps)`. Each step is `{ lower, upper, adjust }` and matches when `lower <= metric` and (`upper === null` or `metric < upper`). Return the `adjust` of the first matching step, or `0` if none matches.',
    fn: 'stepPolicy',
    cases: [
      [75, [{ lower: 70, upper: 90, adjust: 2 }, { lower: 90, upper: null, adjust: 5 }, { lower: 0, upper: 30, adjust: -1 }]],
      [95, [{ lower: 70, upper: 90, adjust: 2 }, { lower: 90, upper: null, adjust: 5 }, { lower: 0, upper: 30, adjust: -1 }]],
      [90, [{ lower: 70, upper: 90, adjust: 2 }, { lower: 90, upper: null, adjust: 5 }, { lower: 0, upper: 30, adjust: -1 }]],
      [50, [{ lower: 70, upper: 90, adjust: 2 }, { lower: 90, upper: null, adjust: 5 }, { lower: 0, upper: 30, adjust: -1 }]],
      [10, [{ lower: 70, upper: 90, adjust: 2 }, { lower: 90, upper: null, adjust: 5 }, { lower: 0, upper: 30, adjust: -1 }]],
    ].map((args) => ({ args, expect: stepRef(...args) })),
    starter: S('stepPolicy(metric, steps)'),
    solution: code`
      export function stepPolicy(metric, steps) {
        for (const s of steps) {
          if (metric >= s.lower && (s.upper === null || metric < s.upper)) return s.adjust;
        }
        return 0;
      }
    `,
    hints: ['Bands are closed at the bottom and open at the top.', "Return `s.adjust` for the first step with `s.lower <= metric && (s.upper === null || metric < s.upper)`; if no step matches, return 0."],
    explanation: 'Step policies react harder to bigger breaches (+5 above 90% rather than +2), and the gap between 30% and 70% is a deliberate dead band where nothing happens, which is one more defense against flapping.',
    skills: ['autoscaling'],
  }),
  fnEx({
    slug: 'scaling-signal',
    title: 'Pick the scaling signal',
    prompt: "Export `scalingSignal(service)`. `service` is `{ kind, ioBound }` with `kind` one of `'web'`, `'worker'`, `'database'`, `'cache'`. Return `'manual'` for databases and caches (stateful tiers are scaled deliberately), `'queue-depth'` for workers, and for web services `'concurrency'` when `ioBound` is true, else `'cpu'`.",
    fn: 'scalingSignal',
    cases: [
      { kind: 'web', ioBound: false }, { kind: 'web', ioBound: true }, { kind: 'worker', ioBound: true },
      { kind: 'database', ioBound: false }, { kind: 'cache', ioBound: true },
    ].map((s) => ({ args: [s], expect: signalRef(s) })),
    starter: S('scalingSignal(service)'),
    solution: code`
      export function scalingSignal(service) {
        if (service.kind === 'database' || service.kind === 'cache') return 'manual';
        if (service.kind === 'worker') return 'queue-depth';
        return service.ioBound ? 'concurrency' : 'cpu';
      }
    `,
    hints: ['Check the stateful kinds first.', "Databases and caches return `'manual'` and workers `'queue-depth'`. For web services, `ioBound` decides between concurrency and CPU as in the prompt."],
    explanation: 'The signal should measure the resource that actually runs out. I/O-bound web handlers exhaust concurrency long before CPU, workers fall behind on backlog, and stateful tiers need planned changes (failover, rebalancing) that an autoscaler should not trigger on its own.',
    skills: ['autoscaling', 'scalability'],
  }),
  outputEx({
    slug: 'output-target-table',
    title: 'Target tracking at different loads',
    code: code`
      const desired = (current, metric, target, min, max) => Math.min(max, Math.max(min, Math.ceil((current * metric) / target)));
      for (const cpu of [20, 45, 60, 85, 100]) {
        console.log('cpu', cpu, '->', desired(10, cpu, 60, 3, 15));
      }`,
    hints: ['10 instances; target 60%; clamp to 3..15.'],
    explanation: 'At 20% the raw answer is 4; at 45% it is 8; 60% means the fleet is right-sized at 10; 85% wants 15 (ceil of 14.17); and 100% wants 17 but max caps it at 15. Seeing the clamp kick in at both ends is the point of a min and a max.',
  }),
  parsonsEx({
    slug: 'parsons-target-tracking',
    title: 'Target tracking, step by step',
    prompt: 'Arrange the lines into `targetTrackingDesired(current, metric, target, min, max)`.',
    lines: [
      'function targetTrackingDesired(current, metric, target, min, max) {',
      '  const totalLoad = current * metric;',
      '  const raw = Math.ceil(totalLoad / target);',
      '  const atLeastMin = Math.max(min, raw);',
      '  return Math.min(max, atLeastMin);',
      '}',
    ],
    distractors: ['  const raw = Math.floor(totalLoad / target);'],
    hints: ['Each line uses the one before it.'],
    explanation: 'Total load, then the fleet size that hits the target, then the lower clamp, then the upper clamp. Rounding down (the distractor) would leave each instance slightly above target every time.',
    skills: ['autoscaling'],
  }),
  spotEx({
    slug: 'spot-clamp',
    title: 'Always at max',
    prompt: '`desired(4, 30, 60, 2, 10)` should be 2 (four instances at 30% only need two at 60%), but it returns 10, and the fleet never scales in. Click the buggy line.',
    code: code`
      function desired(current, metric, target, min, max) {
        const raw = Math.ceil((current * metric) / target);
        return Math.max(min, Math.max(max, raw));
      }`,
    bugLines: [3],
    hints: ['Which function caps a value from above?'],
    explanation: 'Line 3 uses `Math.max` for the upper bound, so the result is always at least `max`. The upper clamp needs `Math.min(max, ...)`; the raw value 2 then survives both clamps.',
    skills: ['debugging', 'autoscaling'],
  }),
  matchEx({
    slug: 'match-signals',
    title: 'Workload to scaling signal',
    prompt: 'Match each workload with the signal (or schedule) that should drive its capacity.',
    pairs: [
      ['Background workers draining a backlog', 'Queue depth'],
      ['CPU-bound image resizing handlers', 'CPU utilization'],
      ['Handlers that mostly wait on other APIs', 'Concurrent requests'],
      ['A known spike when offices open', 'A schedule'],
      ['The primary database', 'Planned changes, not autoscaling'],
    ],
    hints: ['Which resource runs out first in each case?'],
    explanation: 'Each workload runs out of something different. Scaling on the resource that runs out first keeps the policy honest; scaling stateful tiers is a planned operation.',
  }),
  fillEx({
    slug: 'fill-scaling-timing',
    title: 'Timing words',
    mode: 'text',
    prompt: 'Fill in the missing words.',
    template: 'New instances need a ___ period before they count as capacity. After any scaling action, a ___ stops the policy from acting again too soon. Scale ___ fast, and scale in slowly.',
    blanks: [['warm-up', 'warmup', 'warm up'], ['cooldown', 'cool-down', 'cool down'], ['out']],
    hints: ['One delay is about instances, the other about the policy.'],
    explanation: 'Warm-up keeps unready instances from counting as capacity, cooldown keeps the policy from chasing its own changes, and the asymmetry (fast out, slow in) protects against the next spike.',
  }),
  codeEx({
    slug: 'simulate-autoscaler',
    title: 'Challenge: simulate an autoscaler',
    difficulty: 3,
    prompt:
      'This is a **toy autoscaler** with exact rules (real ones add metric smoothing and more). Export `simulateAutoscaler(load, policy)`. `load` is QPS per tick (at most 200 ticks). `policy` is `{ perInstance, targetPct, min, max, initial, warmup, cooldown }` (whole numbers, `warmup >= 1`).\n\n' +
      'State: `inService = initial`, no pending instances, no last action. For each tick `t`:\n' +
      '1. Pending instances whose ready tick is `<= t` join `inService`.\n' +
      '2. Record `inService` for this tick. If `load[t] > inService * perInstance`, count an overloaded tick.\n' +
      '3. `desired = Math.ceil(load[t] * 100 / (perInstance * targetPct))`, clamped to `[min, max]`.\n' +
      '4. If there was a last action at tick `a` and `t - a <= cooldown`, do nothing this tick.\n' +
      '5. Else if `desired > inService + pending`, launch the difference; each is ready at `t + warmup`. This is an action at `t`.\n' +
      '6. Else if `desired < inService` and nothing is pending, remove **one** instance from `inService` (scale in by at most 1). This is an action at `t`.\n\n' +
      'Return `{ inService: [count recorded at each tick], overloadedTicks, actions }`, where `overloadedTicks` and `actions` (the number of actions taken) are counts.',
    starter: S('simulateAutoscaler(load, policy)'),
    solution: code`
      export function simulateAutoscaler(load, policy) {
        const { perInstance, targetPct, min, max, initial, warmup, cooldown } = policy;
        let inService = initial;
        let pending = [];
        let last = null;
        let actions = 0;
        let overloadedTicks = 0;
        const series = [];
        for (let t = 0; t < load.length; t++) {
          inService += pending.filter((ready) => ready <= t).length;
          pending = pending.filter((ready) => ready > t);
          series.push(inService);
          if (load[t] > inService * perInstance) overloadedTicks++;
          const desired = Math.min(max, Math.max(min, Math.ceil((load[t] * 100) / (perInstance * targetPct))));
          if (last !== null && t - last <= cooldown) continue;
          if (desired > inService + pending.length) {
            const n = desired - inService - pending.length;
            for (let i = 0; i < n; i++) pending.push(t + warmup);
            last = t;
            actions++;
          } else if (desired < inService && pending.length === 0) {
            inService -= 1;
            last = t;
            actions++;
          }
        }
        return { inService: series, overloadedTicks, actions };
      }
    `,
    tests: [
      t('a spike waits for warm-up, then scales in one at a time', `${has('simulateAutoscaler')}
        const r = mod.simulateAutoscaler([100, 100, 400, 400, 400, 400, 100, 100, 100, 100],
          { perInstance: 100, targetPct: 50, min: 2, max: 8, initial: 2, warmup: 2, cooldown: 1 });
        assert.deepStrictEqual(r, { inService: [2, 2, 2, 2, 8, 8, 8, 7, 7, 6], overloadedTicks: 2, actions: 3 });`),
      t('max caps the fleet and overload persists through warm-up', `${has('simulateAutoscaler')}
        const r = mod.simulateAutoscaler([50, 300, 900, 900, 900, 200, 200, 200],
          { perInstance: 100, targetPct: 50, min: 1, max: 6, initial: 1, warmup: 3, cooldown: 0 });
        assert.deepStrictEqual(r.inService, [1, 1, 1, 1, 6, 6, 5, 4]);
        assert.equal(r.overloadedTicks, 4);
        assert.equal(r.actions, 3);`),
      t('oscillating load flaps without a cooldown', `${has('simulateAutoscaler')}
        const load = Array.from({ length: 24 }, (_, i) => (i % 2 ? 110 : 90));
        const base = { perInstance: 100, targetPct: 50, min: 1, max: 10, initial: 2, warmup: 1 };
        const noCooldown = mod.simulateAutoscaler(load, { ...base, cooldown: 0 });
        const withCooldown = mod.simulateAutoscaler(load, { ...base, cooldown: 3 });
        assert.equal(noCooldown.actions, 23);
        assert.deepStrictEqual(noCooldown.inService.slice(0, 6), [2, 2, 3, 2, 3, 2]);
        assert.equal(withCooldown.actions, 5);
        assert.deepStrictEqual(withCooldown.inService.slice(0, 12), [2, 2, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2]);
        assert.equal(withCooldown.overloadedTicks, 0);`),
      t('a steady load takes no action', `${has('simulateAutoscaler')}
        const r = mod.simulateAutoscaler([100, 100, 100], { perInstance: 100, targetPct: 50, min: 2, max: 5, initial: 2, warmup: 1, cooldown: 2 });
        assert.deepStrictEqual(r, { inService: [2, 2, 2], overloadedTicks: 0, actions: 0 });`),
    ],
    hints: ['Do the steps in exactly the listed order each tick.', 'Count pending instances when deciding how many to launch.', 'A cooldown check happens before both scale-out and scale-in.'],
    explanation: 'The simulation shows the three timing facts that interviewers probe: capacity arrives `warmup` ticks after the decision (so the spike overloads the fleet for two ticks), scale-in is deliberately slow, and a cooldown turns 23 flapping actions into 5. Pre-scaling on a schedule is the usual fix for the overload window that warm-up creates.',
    skills: ['autoscaling', 'reliability'],
  }),
]);

export default module_(M, 'Capacity & Autoscaling', [headroom, autoscaling]);
