import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_ad.mjs';

const M = 'judgment';
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ---------- build-time references ----------

function tcoRef(o, years) {
  const perYear = 12 * o.monthly + o.engineerMonthsPerYear * o.engineerMonthlyCost + 12 * o.onCallMonthly;
  return Array.from({ length: years }, (_, i) => Math.round(o.upfront + (i + 1) * perYear));
}

function breakevenRef(build, buy, months) {
  for (let m = 1; m <= months; m++) if (build.upfront + m * build.monthly <= buy.upfront + m * buy.monthly) return m;
  return null;
}

function exitRef(x) {
  const egress = Math.round(x.dataGb * x.egressPerGb);
  const rewrite = Math.round(x.rewriteWeeks * x.weeklyCost);
  const parallelRun = Math.round(x.parallelRunWeeks * x.vendorWeekly);
  return { egress, rewrite, parallelRun, total: egress + rewrite + parallelRun };
}

function buildOrBuyRef(options, { baseUsage, monthlyGrowth, horizonMonths }) {
  const cumulative = {};
  for (const o of options) {
    let sum = o.upfront;
    const row = [];
    for (let m = 1; m <= horizonMonths; m++) {
      const usage = baseUsage * (1 + monthlyGrowth) ** (m - 1);
      sum += Math.round(Math.max(o.minMonthly, o.fixedMonthly + o.perUnit * usage));
      row.push(sum);
    }
    cumulative[o.name] = row;
  }
  const totals = options.map((o) => ({ name: o.name, total: cumulative[o.name][horizonMonths - 1] })).sort((a, b) => a.total - b.total || cmp(a.name, b.name));
  let breakeven = null;
  if (totals.length > 1) {
    const a = cumulative[totals[0].name];
    const b = cumulative[totals[1].name];
    for (let m = 0; m < horizonMonths; m++) if (a[m] <= b[m]) { breakeven = m + 1; break; }
  }
  return { cheapest: totals[0].name, runnerUp: totals[1]?.name ?? null, breakeven, totals, cumulative };
}

function monthlyRef(usage, prices) {
  let compute = 0;
  for (const [type, hours] of Object.entries(usage.instanceHours)) compute += Math.round(hours * prices.instanceHourlyCents[type]);
  const storage = Math.round(usage.storageGb * prices.storageGbMonthCents);
  const egress = Math.round(Math.max(0, usage.egressGb - prices.freeEgressGb) * prices.egressGbCents);
  return { compute, storage, egress, total: compute + storage + egress };
}

function allocateRef(usage, sharedCents) {
  const names = Object.keys(usage).sort();
  let weights = names.map((n) => usage[n]);
  let total = weights.reduce((s, w) => s + w, 0);
  if (total === 0) { weights = names.map(() => 1); total = names.length; }
  const rows = names.map((n, i) => ({ n, base: Math.floor((sharedCents * weights[i]) / total), rem: (sharedCents * weights[i]) % total }));
  let left = sharedCents - rows.reduce((s, r) => s + r.base, 0);
  const order = [...rows].sort((a, b) => b.rem - a.rem || cmp(a.n, b.n));
  for (const r of order) { if (left <= 0) break; r.base++; left--; }
  return Object.fromEntries(rows.map((r) => [r.n, r.base]));
}

function reservedRef(load, onDemand, reserved) {
  let best = null;
  for (let r = 0; r <= Math.max(0, ...load); r++) {
    let cost = 0;
    for (const l of load) cost += r * reserved + Math.max(0, l - r) * onDemand;
    if (!best || cost < best.costCents) best = { reserved: r, costCents: cost };
  }
  return best;
}

function reviewRef(services, prices) {
  const opps = [];
  const hours = prices.hoursPerMonth;
  for (const s of services) {
    const hourly = prices.hourlyCents[s.type];
    let after = s.instances;
    if (s.p95UtilPct < 40 && s.instances > 1) {
      const target = Math.max(1, Math.ceil((s.instances * s.p95UtilPct) / 60));
      if (target < s.instances) {
        opps.push({ service: s.name, kind: 'rightsize', savingsCents: (s.instances - target) * hourly * hours, detail: s.instances + ' -> ' + target });
        after = target;
      }
    }
    if (s.alwaysOn) {
      const save = after * (hourly - prices.reservedHourlyCents[s.type]) * hours;
      if (save > 0) opps.push({ service: s.name, kind: 'reserve', savingsCents: save, detail: after + ' reserved' });
    }
    const cdnSave = Math.round((s.egressGb * s.cdnCacheablePct * (prices.egressGbCents - prices.cdnGbCents)) / 100);
    if (cdnSave > 0) opps.push({ service: s.name, kind: 'cdn-offload', savingsCents: cdnSave, detail: Math.round((s.egressGb * s.cdnCacheablePct) / 100) + ' GB via CDN' });
  }
  opps.sort((a, b) => b.savingsCents - a.savingsCents || cmp(a.service, b.service) || cmp(a.kind, b.kind));
  return { opportunities: opps, totalSavingsCents: opps.reduce((s, o) => s + o.savingsCents, 0) };
}

// ---------- fixtures ----------

const SELF_HOSTED = { upfront: 30000, monthly: 1500, engineerMonthsPerYear: 3, engineerMonthlyCost: 15000, onCallMonthly: 800 };
const MANAGED = { upfront: 2000, monthly: 6000, engineerMonthsPerYear: 0.5, engineerMonthlyCost: 15000, onCallMonthly: 0 };

const SEARCH_OPTIONS = [
  { name: 'build-in-house', upfront: 60000, fixedMonthly: 4000, perUnit: 0.5, minMonthly: 0 },
  { name: 'vendor-a', upfront: 5000, fixedMonthly: 0, perUnit: 3, minMonthly: 2000 },
  { name: 'vendor-b', upfront: 0, fixedMonthly: 1500, perUnit: 2, minMonthly: 0 },
];

const FLEET = [
  { name: 'api', type: 'm.large', instances: 12, p95UtilPct: 25, alwaysOn: true, egressGb: 4000, cdnCacheablePct: 60 },
  { name: 'workers', type: 'c.xlarge', instances: 6, p95UtilPct: 70, alwaysOn: false, egressGb: 0, cdnCacheablePct: 0 },
  { name: 'db', type: 'r.xlarge', instances: 2, p95UtilPct: 55, alwaysOn: true, egressGb: 100, cdnCacheablePct: 0 },
];
const FLEET_PRICES = {
  hourlyCents: { 'm.large': 10, 'c.xlarge': 17, 'r.xlarge': 25 },
  reservedHourlyCents: { 'm.large': 6, 'c.xlarge': 11, 'r.xlarge': 16 },
  egressGbCents: 9, cdnGbCents: 4, hoursPerMonth: 730,
};

// ---------- Lesson 1: build vs buy ----------

const buildVsBuy = lesson('build-vs-buy', 'Build vs buy and boring technology', `
## Spend engineering time on what differentiates you

Every capability is either **core** (it differentiates the product: a scheduling engine for a scheduling company) or **context** (it must work but nobody picks you for it: email delivery, auth, queues, search infrastructure). Build core; buy or use managed services for context, unless the numbers say otherwise.

Make the numbers honest with **total cost of ownership (TCO)**:

- **Build**: upfront engineering, ongoing maintenance (engineer-months per year), on-call load, and the infrastructure itself.
- **Buy**: subscription or usage pricing (often with a minimum), integration work, and the **exit cost**: data egress, rewriting integrations, and running old and new in parallel during a migration.

Vendor lock-in is managed, not avoided: keep the vendor behind an adapter interface (course 26's adapter pattern), own your data export, and write the exit plan down while the decision is fresh. And spend **innovation tokens** sparingly: a small team can afford one or two novel technologies; everything else should be boring and well understood.

The dollar figures in these drills are illustrative toy numbers, not market prices.

### Worked example: when does building pay off?

\`\`\`js
function breakevenMonth(build, buy, months) {
  for (let m = 1; m <= months; m++) {
    const buildCum = build.upfront + m * build.monthly;   // big upfront, low monthly
    const buyCum = buy.upfront + m * buy.monthly;         // small upfront, high monthly
    if (buildCum <= buyCum) return m;                     // first month build is cheaper
  }
  return null;                                           // never within the horizon
}
breakevenMonth({ upfront: 90000, monthly: 2000 }, { upfront: 0, monthly: 6500 }, 36);  // 20
\`\`\`

Line by line: cumulative cost is the upfront plus months times the monthly run cost. Building usually starts far behind and closes the gap by its lower monthly cost; the breakeven is the first month its cumulative cost catches up. Returning \`null\` matters: "build never pays back within three years" is a decision, not a missing value. Here the breakeven is month 20, so the honest question becomes "will we still want this in two years, and will the maintenance estimate hold?"

### Mid vs senior

| A mid answer says... | A senior answer adds... |
|---|---|
| "Building is cheaper long term." | The breakeven month with engineer time and on-call included, and the risk in those estimates. |
| "Vendors lock you in." | The exit cost in dollars and weeks, and the adapter seam that keeps it bounded. |
| "We can build it; it's not hard." | Whether it is core: what the team will not build while it maintains this. |
| "Use the new database, it's faster." | The innovation-token cost: on-call knowledge, hiring, failure modes nobody has seen. |

### Common mistakes

- Leaving engineer time and on-call out of the build column.
- Comparing list prices without usage growth, minimums, or tiers.
- Ignoring exit cost until the renewal negotiation.
- Building context capabilities because they are interesting to build.
`, [
  quiz({
    slug: 'quiz-core-context',
    prompt: 'A 20-engineer company sells scheduling software for clinics. Which capability is the strongest candidate to build in-house?',
    options: [
      'The appointment optimization engine that fits patients to clinician availability',
      'Transactional email delivery for reminders',
      'Password and SSO authentication',
      'The message queue between services',
    ],
    answer: 0,
    hints: ['Which capability do customers choose the product for?'],
    explanation: 'The optimization engine is core: it differentiates the product and benefits from deep domain knowledge. Email, auth and queues are context: mature managed offerings exist, and building them spends engineering time customers do not pay for.',
    skills: ['architecture-decisions'],
  }),
  flashcard({
    slug: 'card-tco',
    front: 'What goes into the total cost of ownership of building versus buying a capability?',
    back: '**Build**: upfront engineering, maintenance engineer-months per year, on-call, infrastructure. **Buy**: subscription or usage price (with minimums and growth), integration work, and the **exit cost** (egress, rewrite, parallel run).',
    explanation: 'Most bad build-vs-buy decisions leave engineer time out of the build column or exit cost out of the buy column.',
  }),
  stepsEx({
    slug: 'worked-vendor-bill',
    title: 'The vendor bill tripled: build or stay?',
    prompt: 'Interviewer: "Our search vendor bill went from $8k to $24k a month as usage grew. The team wants to build search in-house. What do you say?"',
    steps: [
      { text: 'Do not answer yet; get the TCO for both sides. In-house means a cluster (about $6k a month), roughly two engineers for three months to build, and a quarter of an engineer to maintain it, plus on-call.',
        question: 'With engineers at about $15k a month, what is the rough in-house cost in year one?', options: ['About $90k build plus $117k running, so roughly $200k', 'About $72k: just the cluster hardware, with nothing else added on top', 'About $20k'], answer: 0 },
      { text: 'Build: 6 engineer-months x $15k = $90k upfront. Running: 12 x ($6k cluster + $3.75k maintenance) is about $117k. Year one is roughly $207k against $288k for the vendor at today\'s usage.',
        question: 'What should you check before trusting the in-house number?', options: ['Whether the vendor\'s price grows linearly with usage, and what volume discount or plan change is available', 'Which programming language to use', 'Nothing; the numbers are clear'], answer: 0 },
      { text: 'Vendors often have committed-use tiers. If a 12-month commitment brings the bill to $14k, the vendor costs $168k a year with no build risk. Also count what the two engineers would not build during those three months.',
        question: 'What makes the recommendation senior rather than just correct?', options: ['A decision with a trigger: negotiate now, and build if usage passes the point where even the committed tier loses', 'Picking the option with the lowest year-one number, because the first year\'s bill is the most certain figure you have', 'Recommending a rewrite in a new search engine'], answer: 0 },
      { text: 'Recommendation: negotiate a committed tier now, put the vendor behind a search interface so switching later is bounded, and revisit when usage reaches the volume where the committed price exceeds in-house TCO. That turns a reaction to one bill into a decision with a trigger.' },
    ],
    hints: ['Fill in both TCO columns before choosing.'],
    explanation: 'A tripled bill invites an emotional build decision. The strong answer computes both sides including engineer time, checks the cheaper buy option nobody mentioned, counts opportunity cost, and leaves a revisit trigger plus an adapter seam.',
    skills: ['cost-modeling', 'architecture-decisions'],
    reviewOf: ref(M, 'build-vs-buy', 'written-vendor-bill'),
  }),
  fnEx({
    slug: 'tco',
    title: 'Cumulative cost of ownership by year',
    prompt:
      'Export `tco(option, years)`. `option` is `{ upfront, monthly, engineerMonthsPerYear, engineerMonthlyCost, onCallMonthly }`. One year of running costs `12 * monthly + engineerMonthsPerYear * engineerMonthlyCost + 12 * onCallMonthly`. Return an array of `years` integers: the cumulative cost at the end of each year, including `upfront`, each rounded with `Math.round`.',
    fn: 'tco',
    cases: [[SELF_HOSTED, 3], [MANAGED, 3], [{ upfront: 0, monthly: 99.99, engineerMonthsPerYear: 0, engineerMonthlyCost: 0, onCallMonthly: 0 }, 2]]
      .map((args) => ({ args, expect: tcoRef(...args) })),
    starter: S('tco(option, years)'),
    solution: code`
      export function tco(o, years) {
        const perYear = 12 * o.monthly + o.engineerMonthsPerYear * o.engineerMonthlyCost + 12 * o.onCallMonthly;
        return Array.from({ length: years }, (_, i) => Math.round(o.upfront + (i + 1) * perYear));
      }
    `,
    hints: ['Compute the per-year running cost once.'],
    explanation: 'The self-hosted option looks cheap on infrastructure ($1,500 a month) but costs $72,600 a year once engineer time and on-call are counted, so it is more expensive than the managed service at every horizon here. Leaving the people cost out flips the answer, which is the most common build-vs-buy error.',
    skills: ['cost-modeling'],
  }),
  fnEx({
    slug: 'breakeven-month',
    title: 'The breakeven month',
    prompt:
      'Export `breakevenMonth(build, buy, months)`. Both options are `{ upfront, monthly }`. The cumulative cost after month `m` is `upfront + m * monthly`. Return the first month `m` from 1 to `months` where build\'s cumulative cost is **at most** buy\'s, or `null` if that never happens within the horizon.',
    fn: 'breakevenMonth',
    cases: [
      [{ upfront: 90000, monthly: 2000 }, { upfront: 0, monthly: 6500 }, 36],
      [{ upfront: 90000, monthly: 2000 }, { upfront: 0, monthly: 6500 }, 12],
      [{ upfront: 0, monthly: 100 }, { upfront: 500, monthly: 100 }, 6],
      [{ upfront: 1000, monthly: 900 }, { upfront: 0, monthly: 900 }, 24],
    ].map((args) => ({ args, expect: breakevenRef(...args) })),
    starter: S('breakevenMonth(build, buy, months)'),
    solution: code`
      export function breakevenMonth(build, buy, months) {
        for (let m = 1; m <= months; m++) {
          if (build.upfront + m * build.monthly <= buy.upfront + m * buy.monthly) return m;
        }
        return null;
      }
    `,
    hints: ['Loop from month 1, inclusive of the last month.', "Return the first `m` where `build.upfront + m * build.monthly <= buy.upfront + m * buy.monthly`, and `null` after the loop."],
    explanation: 'Building pays back in month 20, which is invisible on a 12-month horizon: the horizon you choose is part of the argument. When the monthly costs are equal, an upfront difference never closes, so the answer is null rather than some far-off month.',
    skills: ['cost-modeling'],
    reviewOf: ref(M, 'build-vs-buy', 'build-or-buy'),
  }),
  fnEx({
    slug: 'exit-cost',
    title: 'What leaving the vendor costs',
    prompt:
      'Export `exitCost(x)` where `x` is `{ dataGb, egressPerGb, rewriteWeeks, weeklyCost, parallelRunWeeks, vendorWeekly }`. Return `{ egress, rewrite, parallelRun, total }`: data egress (`dataGb * egressPerGb`), rewriting integrations (`rewriteWeeks * weeklyCost`), and paying the old vendor while both systems run (`parallelRunWeeks * vendorWeekly`), each rounded with `Math.round`, and their sum.',
    fn: 'exitCost',
    cases: [
      [{ dataGb: 20000, egressPerGb: 0.09, rewriteWeeks: 10, weeklyCost: 7000, parallelRunWeeks: 6, vendorWeekly: 5500 }],
      [{ dataGb: 50, egressPerGb: 0.09, rewriteWeeks: 1, weeklyCost: 7000, parallelRunWeeks: 0, vendorWeekly: 100 }],
    ].map((args) => ({ args, expect: exitRef(...args) })),
    starter: S('exitCost(x)'),
    solution: code`
      export function exitCost(x) {
        const egress = Math.round(x.dataGb * x.egressPerGb);
        const rewrite = Math.round(x.rewriteWeeks * x.weeklyCost);
        const parallelRun = Math.round(x.parallelRunWeeks * x.vendorWeekly);
        return { egress, rewrite, parallelRun, total: egress + rewrite + parallelRun };
      }
    `,
    hints: ['Three products, each rounded, then a sum.'],
    explanation: 'Egress for 20 TB is only $1,800; the rewrite ($70,000) and the parallel run ($33,000) dominate. That is why the adapter seam matters more than the data format: a thin integration surface shrinks the rewrite weeks, which is the expensive part of leaving.',
    skills: ['cost-modeling'],
  }),
  outputEx({
    slug: 'output-tco-curve',
    title: 'Two cost curves cross',
    code: code`
      const build = { upfront: 90000, monthly: 2000 };
      const buy = { upfront: 0, monthly: 6500 };
      for (const m of [6, 12, 18, 20, 24]) {
        const b = build.upfront + m * build.monthly;
        const v = buy.upfront + m * buy.monthly;
        console.log('month ' + m + ': build ' + b + ' buy ' + v + (b <= v ? ' <- build ahead' : ''));
      }`,
    hints: ['Build starts $90,000 behind and gains $4,500 a month.'],
    explanation: 'Build gains $4,500 a month on buy, so it needs 90,000 / 4,500 = 20 months to catch up: at month 18 it is still $9,000 behind, and at month 20 the curves meet exactly. Any slip in the maintenance estimate pushes the crossing out.',
  }),
  matchEx({
    slug: 'match-core-context',
    title: 'Capability to decision',
    prompt: 'For a B2B invoicing startup with 15 engineers, match each capability with the sensible decision.',
    pairs: [
      ['Invoice reconciliation rules engine', 'Build: it is the product'],
      ['Sending transactional email', 'Buy a delivery provider'],
      ['Enterprise SSO for customers', 'Buy an identity provider behind an adapter'],
      ['Job queue between services', 'Use the managed or database-backed queue'],
      ['Experimental vector database for one feature', 'Spend an innovation token only if it is core'],
    ],
    hints: ['Core gets built; context gets bought or kept boring.'],
    explanation: 'The reconciliation engine is what customers buy, so it is built. Email, SSO and queues are context with mature options; SSO goes behind an adapter because switching identity providers is otherwise painful. A novel database spends a scarce innovation token and needs a core reason.',
  }),
  quiz({
    slug: 'quiz-senior-build-buy',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "Would you build your own feature-flag service or buy one?" Which answer shows senior judgment?',
    options: [
      'Buy one behind a thin flag interface: it is context for us, three-year TCO favors it once engineer time is counted, and the adapter keeps exit to weeks.',
      'Build a full experimentation platform with a stats engine, a rules DSL, an audit trail and multi-region replication, because flags will become core one day.',
      'Build it, since a flag service is only a key-value lookup and we could have a working version running by the end of the week.',
      'Buy whichever vendor is most popular right now, because established companies all use one and their pricing is usually reasonable.',
    ],
    answer: 0,
    hints: ['Look for core-vs-context, a cost argument with engineer time, and an exit plan.'],
    explanation: 'The first answer classifies the capability, argues TCO with people costs, and bounds lock-in with an adapter. The second over-builds for a hypothetical future; the third underestimates maintenance (targeting, audit, propagation); the fourth decides by popularity instead of fit and cost.',
    skills: ['architecture-decisions', 'senior-signals'],
  }),
  writtenEx({
    slug: 'written-run-kafka',
    title: 'Mock answer: run our own Kafka?',
    difficulty: 2,
    prompt: 'Interviewer: **"Your platform needs a durable event log for about 3,000 events per second. Would you run your own Kafka cluster or use a managed queue or log service?"** Answer in 6-10 sentences. Include TCO with people costs, operational risk, lock-in, and when you would change your answer.',
    starter: 'Recommendation:\n\nTCO (including people):\n\nOperational risk:\n\nLock-in and exit:\n\nWhen I would change my mind:\n',
    solution:
      'I would use a managed log or queue service. At 3,000 events per second, a few kilobytes each, we are well within what managed offerings handle, and the event log is context for us, not our product. Self-hosting Kafka means at least three brokers across zones, upgrades, partition rebalancing, disk and retention tuning, and an on-call rotation that understands it; realistically that is a quarter to half of an engineer every year, which at typical salaries costs more than the managed bill at this volume. The operational risk matters more than the money: broker failures and bad rebalances are exactly the incidents a small team handles worst at 3 a.m. To bound lock-in, producers and consumers use our own thin publishing and consuming interface, events use a schema we own, and we keep a replayable archive in object storage, so moving would be weeks of adapter work, not a rewrite. I would revisit if volume grew to where the managed bill clearly exceeds the people cost of running it, if we needed features the service lacks such as very long retention or specific connectors, or if we built a platform team whose job is running this kind of infrastructure.',
    rubric: [
      { id: 'mid-recommendation', label: 'Mid bar: makes a clear recommendation tied to the stated volume.' },
      { id: 'mid-people-cost', label: 'Mid bar: includes people and on-call cost in the self-hosted column.' },
      { id: 'mid-ops-risk', label: 'Mid bar: names concrete operational work (upgrades, rebalancing, disks, failures).' },
      { id: 'senior-exit', label: 'Senior bar: bounds lock-in with an owned interface, owned schemas, and a replayable archive.' },
      { id: 'senior-triggers', label: 'Senior bar: states conditions (volume, features, team) that would change the answer.' },
    ],
    hints: ['People cost, operations, exit, triggers.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. "Run Kafka?" is rarely about Kafka: it tests whether you price people and operational risk, and whether you keep the decision reversible.',
    skills: ['cost-modeling', 'architecture-decisions'],
  }),
  writtenEx({
    slug: 'written-vendor-bill',
    title: 'Senior follow-up: the vendor bill tripled',
    difficulty: 3,
    prompt: 'Interviewer: **"Our search vendor bill went from $8k to $24k a month in a year because usage grew. Two senior engineers propose building search in-house and say it will take a month. You are the tech lead. What do you do?"** Answer in 10-14 sentences: how you would test the estimate, both TCO columns, options nobody mentioned, the risks, the decision, and the revisit trigger.',
    starter: 'Testing the estimate:\n\nTCO: vendor vs in-house:\n\nOptions nobody mentioned:\n\nRisks:\n\nDecision and trigger:\n',
    solution:
      'I would take the proposal seriously but not the one-month estimate: building indexing, relevance, tenant filtering, reindexing and monitoring is closer to two engineers for a quarter, and I would ask the engineers to list the features we use today so the estimate covers parity, not a demo. Then both TCO columns over three years. Vendor: $24k a month today, and if usage keeps growing at the same rate, the bill grows with it, so I would model the growth rather than use today\'s number. In-house: about $90k to build, a cluster around $6k a month, and a quarter to half an engineer for maintenance and on-call, so roughly $10k to $14k a month after the build. That makes in-house cheaper within about a year if the estimate holds, which is a real argument. The options nobody mentioned: negotiate a committed-use tier, which vendors often discount heavily at this spend; reduce usage by caching common queries or not indexing fields nobody searches; or move to a cheaper managed search service with the same API shape. The risks of building are schedule slip, relevance regressions customers notice, and two senior engineers not building product for a quarter, which is the largest hidden cost. My decision would be to negotiate a commitment and trim usage this month, which likely cuts the bill by a third or more with no engineering risk, while putting search behind an internal interface. If the negotiated price still exceeds the in-house TCO by a clear margin at our projected volume, I would approve the build with a parallel-run period where both systems serve queries and we compare results before switching. I would write the decision down with the numbers and set a revisit trigger at a specific monthly spend or query volume. That way the team sees the build was not rejected, it was sequenced behind cheaper moves.',
    rubric: [
      { id: 'mid-estimate', label: 'Mid bar: challenges the one-month estimate and scopes it to feature parity.' },
      { id: 'mid-two-columns', label: 'Mid bar: computes both TCO columns including engineer time and growth.' },
      { id: 'mid-decision', label: 'Mid bar: reaches a clear decision rather than "it depends".' },
      { id: 'senior-hidden-options', label: 'Senior bar: raises options nobody mentioned (committed tier, usage reduction, cheaper equivalent).' },
      { id: 'senior-opportunity-cost', label: 'Senior bar: names the opportunity cost of senior engineers off product work.' },
      { id: 'senior-sequencing', label: 'Senior bar: sequences cheap moves first, with an adapter seam, a parallel run, and a numeric revisit trigger.' },
    ],
    hints: ['Test the estimate before you compute anything.', 'There is usually a third option between "pay" and "build".'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior signals are skepticism about the estimate, surfacing cheaper options, pricing opportunity cost, and sequencing the decision with a trigger so the team keeps trust in the outcome.',
    skills: ['cost-modeling', 'senior-signals'],
  }),
  fnEx({
    slug: 'build-or-buy',
    title: 'Challenge: build or buy with usage growth',
    difficulty: 3,
    prompt:
      'Export `buildOrBuy(options, { baseUsage, monthlyGrowth, horizonMonths })`. Each option is `{ name, upfront, fixedMonthly, perUnit, minMonthly }`. In month `m` (1 to `horizonMonths`), usage is `baseUsage * (1 + monthlyGrowth) ** (m - 1)` and the option costs `Math.round(Math.max(minMonthly, fixedMonthly + perUnit * usage))`.\n\n' +
      '- `cumulative[name]`: an array of the cumulative cost at the end of each month, starting from `upfront`.\n' +
      '- `totals`: `[{ name, total }]` with each option\'s cumulative cost at the horizon, sorted by total ascending then name.\n' +
      '- `cheapest` and `runnerUp`: the first two names in `totals` (`runnerUp` is `null` with one option).\n' +
      '- `breakeven`: the first month (1-based) in which the cheapest option\'s cumulative cost is at most the runner-up\'s, or `null` with one option.\n\n' +
      'Return `{ cheapest, runnerUp, breakeven, totals, cumulative }`.',
    fn: 'buildOrBuy',
    cases: [
      [SEARCH_OPTIONS, { baseUsage: 2000, monthlyGrowth: 0.08, horizonMonths: 24 }],
      [SEARCH_OPTIONS, { baseUsage: 2000, monthlyGrowth: 0, horizonMonths: 12 }],
      [SEARCH_OPTIONS.slice(1), { baseUsage: 500, monthlyGrowth: 0.1, horizonMonths: 6 }],
      [[SEARCH_OPTIONS[0]], { baseUsage: 100, monthlyGrowth: 0, horizonMonths: 3 }],
    ].map((args) => ({ args, expect: buildOrBuyRef(...args) })),
    starter: S('buildOrBuy(options, { baseUsage, monthlyGrowth, horizonMonths })'),
    solution: code`
      export function buildOrBuy(options, { baseUsage, monthlyGrowth, horizonMonths }) {
        const cumulative = {};
        for (const o of options) {
          let sum = o.upfront;
          const row = [];
          for (let m = 1; m <= horizonMonths; m++) {
            const usage = baseUsage * (1 + monthlyGrowth) ** (m - 1);
            sum += Math.round(Math.max(o.minMonthly, o.fixedMonthly + o.perUnit * usage));
            row.push(sum);
          }
          cumulative[o.name] = row;
        }
        const totals = options
          .map((o) => ({ name: o.name, total: cumulative[o.name][horizonMonths - 1] }))
          .sort((a, b) => a.total - b.total || (a.name < b.name ? -1 : 1));
        let breakeven = null;
        if (totals.length > 1) {
          const a = cumulative[totals[0].name];
          const b = cumulative[totals[1].name];
          for (let m = 0; m < horizonMonths; m++) if (a[m] <= b[m]) { breakeven = m + 1; break; }
        }
        return { cheapest: totals[0].name, runnerUp: totals[1]?.name ?? null, breakeven, totals, cumulative };
      }
    `,
    hints: ['Compute usage with exactly the stated formula so rounding matches.', 'Build the cumulative rows first; everything else reads from them.', 'The breakeven compares the cheapest option with the runner-up only.'],
    explanation: 'With 8% monthly growth, building wins over two years even though it starts $60,000 behind, because its per-unit cost is a sixth of vendor A\'s; with flat usage over one year, vendor B wins outright. The same options produce opposite answers depending on growth and horizon, which is exactly what you should say out loud before recommending either.',
    skills: ['cost-modeling', 'architecture-decisions'],
  }),
]);

// ---------- Lesson 2: cost models ----------

const costModels = lesson('cost-models', 'Unit economics and cost reviews', `
## Cost is a non-functional requirement

Senior design answers treat cost like latency: it has a budget, a model, and an owner. Three habits cover most interviews:

1. **Unit economics.** Express cost per request, per tenant or per active user, split into compute, storage and egress. "Each tenant costs us about $3 a month and pays $50" is a sentence product managers remember.
2. **Pricing models.** On-demand capacity is flexible and expensive; **reserved or committed** capacity is cheaper for load you run around the clock; **spot or preemptible** capacity is cheapest for batch work that can be interrupted. Egress (data leaving the cloud) is often the surprise line item, and a CDN in front of cacheable responses cuts it.
3. **Fair allocation.** Shared infrastructure (the database cluster, the observability bill) is allocated to tenants or teams in proportion to usage, in whole cents that add up exactly.

Storage tiering and archival are course 58's data-lifecycle module; here the focus is the monthly bill of a running system. Prices in the drills are toy numbers in cents.

### Worked example: largest-remainder allocation

\`\`\`js
// Split 1000 cents across usage { a: 1, b: 1, c: 1 } so the parts sum to exactly 1000.
const total = 3;
const rows = [['a', 1], ['b', 1], ['c', 1]].map(([n, w]) => ({
  n,
  base: Math.floor((1000 * w) / total),   // 333 each
  rem: (1000 * w) % total,                // remainder 1 each
}));
let left = 1000 - rows.reduce((s, r) => s + r.base, 0);   // 1 cent left over
rows.sort((x, y) => y.rem - x.rem || (x.n < y.n ? -1 : 1));
for (const r of rows) if (left-- > 0) r.base++;           // a gets 334
\`\`\`

Line by line: every tenant first gets the floor of its exact share, so nobody is over-billed. The leftover cents (always fewer than the number of tenants) go one each to the largest remainders, with ties broken by name so the result is reproducible. Rounding each share independently would instead produce totals that are a cent or two off, which shows up as an unexplained difference in finance's reconciliation. Integer remainders avoid floating-point ties that differ in the last digit. Course 50 used the same trick for splitting expenses.

### Mid vs senior

| A mid answer says... | A senior answer adds... |
|---|---|
| "Use reserved instances to save money." | How many: the count that minimizes cost against the actual hourly load curve. |
| "Put a CDN in front." | The egress saved in dollars, from the cacheable share of traffic. |
| "The database is expensive." | The cost per tenant, and which tenants are unprofitable. |
| "We can optimize later." | A cost budget per feature and a monthly review that ranks savings by size. |

### Common mistakes

- Reserving capacity for peak load instead of the steady baseline.
- Rounding allocated cents independently so they do not sum to the bill.
- Forgetting egress, which grows with success.
- Rightsizing on average utilization instead of p95, then falling over at peak.
`, [
  quiz({
    slug: 'quiz-egress',
    prompt: 'A file-sharing feature serves 400 TB a month of downloads straight from object storage, and the cloud bill jumps. Which line item most likely grew, and what is the usual fix?',
    options: [
      'Egress: put a CDN in front so cacheable downloads are served from the edge at a lower rate',
      'Compute: add more application servers',
      'Storage: move files older than 90 days to a cold archive tier and delete abandoned uploads',
      'Database IOPS: add read replicas',
    ],
    answer: 0,
    hints: ['Which cost scales with bytes leaving the cloud?'],
    explanation: 'Downloads are billed as data transfer out of the cloud. A CDN caches popular files at the edge, where bandwidth is cheaper per gigabyte and the origin serves each file far fewer times.',
    skills: ['cost-modeling', 'caching'],
  }),
  flashcard({
    slug: 'card-reserved',
    front: 'When do on-demand, reserved (committed) and spot (preemptible) capacity each fit?',
    back: '**Reserved**: the steady baseline you run around the clock. **On-demand**: the variable load above it. **Spot**: interruptible batch work (reports, encoding, backfills) that can retry elsewhere.',
    explanation: 'Reserving for peak wastes money in every off-peak hour; the right reserved count follows the load curve.',
  }),
  stepsEx({
    slug: 'worked-cost-per-tenant',
    title: 'What does one tenant cost?',
    prompt: 'A SaaS runs 10 app servers at $70 a month each, a $1,200 database, and $300 of egress, serving 400 tenants. The biggest tenant generates 12% of requests. Interviewer: "Is the $29 starter plan profitable?"',
    steps: [
      { text: 'Total monthly infrastructure: 10 x $70 + $1,200 + $300 = **$2,200**.',
        question: 'What is the average cost per tenant?', options: ['$5.50', '$55', '$0.55'], answer: 0 },
      { text: '$2,200 / 400 tenants = **$5.50 per tenant** on average, well under $29. But averages hide skew.',
        question: 'What does the biggest tenant cost if cost follows requests?', options: ['About $264 a month', 'About $5.50 a month', 'About $29 a month'], answer: 0 },
      { text: '12% of $2,200 is about **$264** a month. If that tenant is on the starter plan, it loses money at nine times its price.',
        question: 'What should the answer recommend?', options: ['Allocate cost by usage per tenant and align plan limits or pricing tiers with it', 'Raise every plan price', 'Ignore it, since the average tenant is profitable and the plan as a whole still makes money'], answer: 0 },
      { text: 'Allocate shared cost by usage (largest remainder, so it sums to the bill), flag tenants whose cost exceeds a share of their revenue, and set usage limits per plan. Senior close: "cost per tenant is a metric on our dashboard, so pricing decisions use it."' },
    ],
    hints: ['Average first, then skew.'],
    explanation: 'Unit economics turn a vague "is it profitable?" into numbers, and usage-based allocation exposes the tenants an average hides. That is the bridge between architecture and pricing interviewers like to see.',
    skills: ['cost-modeling'],
  }),
  fnEx({
    slug: 'monthly-cost',
    title: 'The monthly bill in cents',
    prompt:
      'Export `monthlyCost(usage, prices)`. `usage` is `{ instanceHours: { [type]: hours }, storageGb, egressGb }`; `prices` is `{ instanceHourlyCents: { [type]: cents }, storageGbMonthCents, egressGbCents, freeEgressGb }`. Return `{ compute, storage, egress, total }` in cents: compute sums `Math.round(hours * rate)` per type; storage is `Math.round(storageGb * storageGbMonthCents)`; egress charges only the GB above `freeEgressGb`, `Math.round(max(0, egressGb - freeEgressGb) * egressGbCents)`.',
    fn: 'monthlyCost',
    cases: [
      [{ instanceHours: { 'm.large': 7300, 'c.xlarge': 1460 }, storageGb: 2500, egressGb: 12000 }, { instanceHourlyCents: { 'm.large': 9.6, 'c.xlarge': 17 }, storageGbMonthCents: 2.3, egressGbCents: 9, freeEgressGb: 100 }],
      [{ instanceHours: { small: 730 }, storageGb: 10, egressGb: 50 }, { instanceHourlyCents: { small: 2.1 }, storageGbMonthCents: 2.3, egressGbCents: 9, freeEgressGb: 100 }],
      [{"instanceHours":{"a":0.5,"b":1.5},"storageGb":0,"egressGb":40},{"instanceHourlyCents":{"a":1,"b":1},"storageGbMonthCents":3,"egressGbCents":9,"freeEgressGb":100}],
    ].map((args) => ({ args, expect: monthlyRef(...args) })),
    starter: S('monthlyCost(usage, prices)'),
    solution: code`
      export function monthlyCost(usage, prices) {
        let compute = 0;
        for (const [type, hours] of Object.entries(usage.instanceHours)) {
          compute += Math.round(hours * prices.instanceHourlyCents[type]);
        }
        const storage = Math.round(usage.storageGb * prices.storageGbMonthCents);
        const egress = Math.round(Math.max(0, usage.egressGb - prices.freeEgressGb) * prices.egressGbCents);
        return { compute, storage, egress, total: compute + storage + egress };
      }
    `,
    hints: ['Work in cents and round each line item.', "Round each instance type's cost before adding it to `compute`, and use `Math.max(0, egressGb - freeEgressGb)` so the free tier never gives a negative charge."],
    explanation: 'In the first bill, egress (about $1,071) is larger than all the general-purpose compute (about $701), which surprises most teams the first time they look. Splitting the bill this way is what tells you whether a CDN, rightsizing or storage tiering is the next lever.',
    skills: ['cost-modeling'],
  }),
  fnEx({
    slug: 'allocate-shared',
    title: 'Allocate shared cost to the cent',
    prompt:
      'Export `allocateShared(usageByTenant, sharedCents)`. `usageByTenant` maps tenant to a non-negative integer usage. Split `sharedCents` in proportion to usage with the **largest remainder** method: each tenant gets `Math.floor(sharedCents * usage / total)`; the leftover cents go one each to the tenants with the largest remainder `(sharedCents * usage) % total`, ties by tenant name ascending. If total usage is 0, split as if every tenant had usage 1. Return an object tenant → cents whose values sum to `sharedCents`.',
    fn: 'allocateShared',
    cases: [
      [{ acme: 1, globex: 1, initech: 1 }, 1000],
      [{ acme: 500, globex: 300, initech: 199, umbrella: 1 }, 12345],
      [{ b: 0, a: 0 }, 101],
      [{ solo: 42 }, 999],
    ].map((args) => ({ args, expect: allocateRef(...args) })),
    starter: S('allocateShared(usageByTenant, sharedCents)'),
    solution: code`
      export function allocateShared(usage, sharedCents) {
        const names = Object.keys(usage).sort();
        let weights = names.map((n) => usage[n]);
        let total = weights.reduce((s, w) => s + w, 0);
        if (total === 0) { weights = names.map(() => 1); total = names.length; }
        const rows = names.map((n, i) => ({
          n,
          base: Math.floor((sharedCents * weights[i]) / total),
          rem: (sharedCents * weights[i]) % total,
        }));
        let left = sharedCents - rows.reduce((s, r) => s + r.base, 0);
        const order = [...rows].sort((a, b) => b.rem - a.rem || (a.n < b.n ? -1 : 1));
        for (const r of order) {
          if (left <= 0) break;
          r.base++;
          left--;
        }
        return Object.fromEntries(rows.map((r) => [r.n, r.base]));
      }
    `,
    hints: ['Use integer remainders with `%`, not fractional parts of floats.', 'The leftover is always smaller than the number of tenants.'],
    explanation: 'Equal usage on 1000 cents gives 334, 333, 333, with the extra cent going to the first name. With mixed usage, the tiny tenant still gets its fair floor plus at most one cent. The sum always equals the bill, so finance can reconcile allocations without unexplained pennies.',
    skills: ['cost-modeling'],
  }),
  fnEx({
    slug: 'reserved-count',
    title: 'How many instances to reserve',
    prompt:
      'Export `reservedCount(hourlyLoad, onDemandCents, reservedHourlyCents)`. `hourlyLoad[h]` is the number of instances needed in hour `h`. Reserving `r` instances costs `r * reservedHourlyCents` every hour whether used or not; load above `r` runs on demand at `onDemandCents` per instance-hour. Try every `r` from 0 to the peak load and return `{ reserved, costCents }` for the cheapest, preferring the smaller `r` on ties.',
    fn: 'reservedCount',
    cases: [
      [[4, 4, 4, 5, 6, 9, 12, 12, 10, 6, 5, 4], 10, 6],
      [[2, 2, 2, 2], 10, 6],
      [[1, 0, 0, 0, 0, 0, 0, 8], 10, 6],
      [[0, 0], 10, 6],
    ].map((args) => ({ args, expect: reservedRef(...args) })),
    starter: S('reservedCount(hourlyLoad, onDemandCents, reservedHourlyCents)'),
    solution: code`
      export function reservedCount(load, onDemand, reserved) {
        let best = null;
        for (let r = 0; r <= Math.max(0, ...load); r++) {
          let cost = 0;
          for (const l of load) cost += r * reserved + Math.max(0, l - r) * onDemand;
          if (!best || cost < best.costCents) best = { reserved: r, costCents: cost };
        }
        return best;
      }
    `,
    hints: ['Strict `<` keeps the smaller reservation on ties.', "For a given `r`, sum over the hours `r * reservedHourlyCents + Math.max(0, load - r) * onDemandCents`, and keep the cheapest `r` from 0 to the peak."],
    explanation: 'Reserving pays for an instance-hour only when that instance is busy more than 60% of hours (6 / 10 cents). On the daily curve that is 5 instances, not the peak of 12. A spiky load with one burst hour is cheaper fully on demand. The general rule: reserve the baseline, rent the peaks.',
    skills: ['cost-modeling'],
    reviewOf: ref(M, 'cost-models', 'cost-review'),
  }),
  outputEx({
    slug: 'output-unit-cost',
    title: 'Cost per tenant and per request',
    code: code`
      const monthlyCents = { compute: 154000, database: 120000, egress: 30000 };
      const total = Object.values(monthlyCents).reduce((a, b) => a + b, 0);
      const tenants = 400;
      const requests = 90000000;
      console.log('total per month: $' + (total / 100).toFixed(2));
      console.log('per tenant: $' + (total / tenants / 100).toFixed(2));
      console.log('per million requests: $' + ((total / requests) * 1e6 / 100).toFixed(2));
      const share = monthlyCents.egress / total;
      console.log('egress share: ' + Math.round(share * 100) + '%');`,
    hints: ['Convert cents to dollars at the end.'],
    explanation: 'The bill is $3,040 a month: $7.60 per tenant on average and about $33.78 per million requests, with egress about 10% of the total. Per-tenant and per-request costs are the numbers that connect architecture choices to pricing.',
  }),
  parsonsEx({
    slug: 'parsons-reserved-count',
    title: 'Search for the cheapest reservation',
    prompt: 'Arrange the lines into `reservedCount(load, onDemand, reserved)`, which tries every reservation size and keeps the cheapest, preferring smaller sizes on ties.',
    lines: [
      'function reservedCount(load, onDemand, reserved) {',
      '  let best = { reserved: 0, costCents: Infinity };',
      '  for (let r = 0; r <= Math.max(...load); r++) {',
      '    let cost = 0;',
      '    for (const l of load) cost += r * reserved + Math.max(0, l - r) * onDemand;',
      '    if (cost < best.costCents) best = { reserved: r, costCents: cost };',
      '  }',
      '  return best;',
      '}',
    ],
    distractors: ['    if (cost <= best.costCents) best = { reserved: r, costCents: cost };'],
    hints: ['The cost must be fully summed before it is compared.'],
    explanation: 'Each candidate size is costed over every hour before comparing it with the best so far. The distractor uses `<=`, which on ties keeps the larger reservation: the same cost, but more committed capacity and less flexibility.',
    skills: ['cost-modeling'],
  }),
  fillEx({
    slug: 'fill-cost-terms',
    title: 'Pricing vocabulary',
    mode: 'text',
    prompt: 'Fill each blank with the pricing term.',
    template: 'Capacity you commit to for a year at a discount is ___ capacity. Interruptible capacity that suits batch jobs is ___ capacity. The charge for data leaving the cloud is ___.',
    blanks: [['reserved', 'committed', 'committed-use'], ['spot', 'preemptible'], ['egress', 'data transfer out', 'data egress']],
    hints: ['Commit, interrupt, leave.'],
    explanation: 'Reserved or committed capacity covers the steady baseline, spot or preemptible capacity covers interruptible batch work, and egress is the per-gigabyte charge that grows with traffic.',
  }),
  spotEx({
    slug: 'spot-allocation-cents',
    title: 'The allocation bills an extra cent',
    prompt: 'Allocating 101 cents across two tenants with equal usage returns `{ a: 51, b: 51 }`, a total of 102. It should be `{ a: 51, b: 50 }`. Click the buggy line.',
    code: code`
      function allocate(usage, cents) {
        const names = Object.keys(usage).sort();
        const total = names.reduce((s, n) => s + usage[n], 0);
        const out = {};
        for (const n of names) out[n] = Math.round((cents * usage[n]) / total);
        let left = cents - names.reduce((s, n) => s + out[n], 0);
        for (const n of names) if (left-- > 0) out[n]++;
        return out;
      }`,
    bugLines: [5],
    hints: ['What happens to 50.5 under each rounding function?'],
    explanation: 'Line 5 rounds each share to the nearest cent, so two shares of 50.5 both become 51 and the leftover on line 6 is negative, which the loop on line 7 cannot fix. Taking `Math.floor` guarantees the leftover is zero or positive, and line 7 then hands out the remaining cents.',
    skills: ['debugging', 'cost-modeling'],
  }),
  quiz({
    slug: 'quiz-senior-cost',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "Finance says our cloud bill grew 60% while revenue grew 20%. What would you do first?" Which answer shows senior judgment?',
    options: [
      'Break the bill into compute, storage and egress per service and per tenant, rank fixes by savings, and add cost per tenant to the dashboard.',
      'Start a multi-cloud migration so we can move workloads to whichever provider is cheapest each month and never overpay for capacity.',
      'Buy three-year reservations for everything we run today, including peak capacity, since reserved instances are always cheaper than paying on demand.',
      'Ask each team to cut its spend by 20% this quarter and leave it to them to decide how, since they know their own services best.',
    ],
    answer: 0,
    hints: ['Look for measurement first, ranked actions, and a lasting metric.'],
    explanation: 'The first answer diagnoses before acting, prioritizes by money saved, and makes cost visible permanently. Multi-cloud arbitrage is over-engineered, blanket reservations lock in waste including peak capacity, and an across-the-board cut ignores where the growth actually came from.',
    skills: ['cost-modeling', 'senior-signals'],
  }),
  codeEx({
    slug: 'cost-review',
    title: 'Challenge: a ranked cost review',
    difficulty: 3,
    prompt:
      'Export `costReview(services, prices)`. Each service is `{ name, type, instances, p95UtilPct, alwaysOn, egressGb, cdnCacheablePct }` (percentages are integers). `prices` is `{ hourlyCents, reservedHourlyCents, egressGbCents, cdnGbCents, hoursPerMonth }` where the first two map instance type to cents. For each service, in this order:\n\n' +
      '1. **rightsize**: if `p95UtilPct < 40` and `instances > 1`, the target is `max(1, ceil(instances * p95UtilPct / 60))` (aim for 60% at p95). If the target is smaller, savings are `(instances - target) * hourly * hoursPerMonth`, detail `instances + \' -> \' + target`, and later steps use the target count.\n' +
      '2. **reserve**: if `alwaysOn`, savings are `count * (hourly - reservedHourly) * hoursPerMonth` with the count after rightsizing; detail `count + \' reserved\'`.\n' +
      '3. **cdn-offload**: savings `Math.round(egressGb * cdnCacheablePct * (egressGbCents - cdnGbCents) / 100)`; detail `Math.round(egressGb * cdnCacheablePct / 100) + \' GB via CDN\'`.\n\n' +
      'Keep only opportunities with savings above 0, as `{ service, kind, savingsCents, detail }`. Sort by savings descending, then service, then kind. Return `{ opportunities, totalSavingsCents }`.',
    starter: S('costReview(services, prices)'),
    solution: code`
      export function costReview(services, prices) {
        const opps = [];
        const hours = prices.hoursPerMonth;
        for (const s of services) {
          const hourly = prices.hourlyCents[s.type];
          let count = s.instances;
          if (s.p95UtilPct < 40 && s.instances > 1) {
            const target = Math.max(1, Math.ceil((s.instances * s.p95UtilPct) / 60));
            if (target < s.instances) {
              opps.push({ service: s.name, kind: 'rightsize', savingsCents: (s.instances - target) * hourly * hours, detail: s.instances + ' -> ' + target });
              count = target;
            }
          }
          if (s.alwaysOn) {
            const save = count * (hourly - prices.reservedHourlyCents[s.type]) * hours;
            if (save > 0) opps.push({ service: s.name, kind: 'reserve', savingsCents: save, detail: count + ' reserved' });
          }
          const cdnSave = Math.round((s.egressGb * s.cdnCacheablePct * (prices.egressGbCents - prices.cdnGbCents)) / 100);
          if (cdnSave > 0) {
            opps.push({ service: s.name, kind: 'cdn-offload', savingsCents: cdnSave, detail: Math.round((s.egressGb * s.cdnCacheablePct) / 100) + ' GB via CDN' });
          }
        }
        opps.sort((a, b) => b.savingsCents - a.savingsCents || (a.service < b.service ? -1 : a.service > b.service ? 1 : 0) || (a.kind < b.kind ? -1 : 1));
        return { opportunities: opps, totalSavingsCents: opps.reduce((sum, o) => sum + o.savingsCents, 0) };
      }
    `,
    tests: [
      t('a three-service fleet', `${has('costReview')}
        const fleet = ${JSON.stringify(FLEET)};
        const prices = ${JSON.stringify(FLEET_PRICES)};
        assert.deepStrictEqual(mod.costReview(fleet, prices), ${JSON.stringify(reviewRef(FLEET, FLEET_PRICES))});`),
      t('rightsizing feeds the reservation count', `${has('costReview')}
        const prices = { hourlyCents: { s: 100 }, reservedHourlyCents: { s: 60 }, egressGbCents: 9, cdnGbCents: 4, hoursPerMonth: 10 };
        const r = mod.costReview([{ name: 'svc', type: 's', instances: 10, p95UtilPct: 30, alwaysOn: true, egressGb: 0, cdnCacheablePct: 0 }], prices);
        assert.deepStrictEqual(r, {
          opportunities: [
            { service: 'svc', kind: 'rightsize', savingsCents: 5000, detail: '10 -> 5' },
            { service: 'svc', kind: 'reserve', savingsCents: 2000, detail: '5 reserved' },
          ],
          totalSavingsCents: 7000,
        });`),
      t('nothing to save and a single instance', `${has('costReview')}
        const prices = { hourlyCents: { s: 100 }, reservedHourlyCents: { s: 100 }, egressGbCents: 4, cdnGbCents: 4, hoursPerMonth: 730 };
        assert.deepStrictEqual(mod.costReview([{ name: 'one', type: 's', instances: 1, p95UtilPct: 5, alwaysOn: true, egressGb: 900, cdnCacheablePct: 80 }], prices),
          { opportunities: [], totalSavingsCents: 0 });
        const r = mod.costReview([{ name: 'b', type: 's', instances: 3, p95UtilPct: 39, alwaysOn: false, egressGb: 0, cdnCacheablePct: 0 }, { name: 'a', type: 's', instances: 3, p95UtilPct: 39, alwaysOn: false, egressGb: 0, cdnCacheablePct: 0 }], { ...prices, reservedHourlyCents: { s: 50 } });
        assert.deepStrictEqual(r.opportunities.map((o) => o.service + ':' + o.detail), ['a:3 -> 2', 'b:3 -> 2']);`),
    ],
    hints: ['Track the instance count after rightsizing and reuse it for the reservation.', 'Percentages are integers, so `instances * pct / 60` stays exact.', 'Sort with a three-level comparison: savings, service, kind.'],
    explanation: 'Rightsizing the API from 12 to 5 instances saves more than reserving all 12 would, and reserving the remaining 5 adds a bit more; computing them in sequence avoids double-counting savings on instances you just removed. CDN offload is a separate saving that grows with traffic, independent of instance counts. A ranked list with cents attached is what turns "we should save money" into a plan a team can execute in order.',
    skills: ['cost-modeling'],
  }),
]);

export default module_(M, 'Judgment: Build vs Buy & Cost', [buildVsBuy, costModels]);
