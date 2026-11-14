import { lesson, module_, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, branchEx, retrieve, code } from '../_lib.mjs';
import { ref, S, sol, rubric } from './_fu.mjs';

const M = 'operability';

// ---------- reference implementations ----------

function journeySli(events, funnel) {
  const bySession = new Map();
  for (const e of events) {
    if (!bySession.has(e.session)) bySession.set(e.session, new Set());
    bySession.get(e.session).add(e.step);
  }
  const sessions = [...bySession.values()];
  const counts = funnel.map((_, k) => sessions.filter((s) => funnel.slice(0, k + 1).every((st) => s.has(st))).length);
  const steps = funnel.map((step, k) => ({
    step,
    sessions: counts[k],
    fromPrevPct: k === 0 ? 100 : counts[k - 1] ? Math.round((counts[k] / counts[k - 1]) * 1000) / 10 : 0,
  }));
  const journeyPct = counts[0] ? Math.round((counts[counts.length - 1] / counts[0]) * 1000) / 10 : 0;
  return { steps, journeyPct };
}

function weekOverWeekDrop(current, lastWeek, pct, minBaseline) {
  const base = new Map(lastWeek.map((p) => [p.hour, p.value]));
  const out = [];
  for (const p of current) {
    const expected = base.get(p.hour);
    if (expected === undefined || expected < minBaseline) continue;
    if (p.value < expected * (1 - pct / 100)) {
      out.push({ hour: p.hour, value: p.value, expected, dropPct: Math.round(((expected - p.value) / expected) * 1000) / 10 });
    }
  }
  return out;
}

function alertQuality(alerts, incidents) {
  const during = (a, i) => a.at >= i.start && a.at <= i.end;
  const noisy = alerts.filter((a) => !incidents.some((i) => during(a, i))).map((a) => a.id);
  const missed = incidents.filter((i) => !alerts.some((a) => during(a, i))).map((i) => i.id);
  const delays = incidents
    .filter((i) => !missed.includes(i.id))
    .map((i) => Math.min(...alerts.filter((a) => during(a, i)).map((a) => a.at)) - i.start);
  return {
    precisionPct: alerts.length ? Math.round(((alerts.length - noisy.length) / alerts.length) * 100) : 0,
    recallPct: incidents.length ? Math.round(((incidents.length - missed.length) / incidents.length) * 100) : 0,
    noisy,
    missed,
    worstDetectMin: delays.length ? Math.max(...delays) : null,
  };
}

function alertPlan(signals, policy) {
  const route = new Map();
  for (const s of signals) {
    let r;
    if (!s.actionable) r = 'drop';
    else if (s.kind === 'symptom') {
      if (s.userFacing && s.burnRate >= policy.pageBurnRate) r = 'page';
      else if (s.burnRate >= policy.ticketBurnRate) r = 'ticket';
      else r = 'dashboard';
    } else {
      const ttf = s.ttfMinutes ?? null;
      if (ttf !== null && ttf <= policy.pageTtfMinutes) r = 'page';
      else if (ttf !== null && ttf <= policy.ticketTtfMinutes) r = 'ticket';
      else r = 'dashboard';
    }
    route.set(s.name, r);
  }
  for (const s of signals) {
    if (s.kind !== 'cause' || route.get(s.name) !== 'page') continue;
    const symptomPaged = signals.some((o) => o.kind === 'symptom' && o.component === s.component && route.get(o.name) === 'page');
    if (symptomPaged) route.set(s.name, 'ticket');
  }
  const out = { page: [], ticket: [], dashboard: [], drop: [] };
  for (const s of signals) out[route.get(s.name)].push(s.name);
  for (const k of Object.keys(out)) out[k].sort();
  return out;
}

function firstDeviation(series, baselines, k) {
  const crossings = [];
  for (const metric of Object.keys(series).sort()) {
    const b = baselines[metric];
    if (!b) continue;
    const idx = series[metric].findIndex((v) => (b.dir === 'down' ? v < b.mean - k * b.sigma : v > b.mean + k * b.sigma));
    if (idx >= 0) crossings.push({ metric, minute: idx });
  }
  crossings.sort((a, b) => a.minute - b.minute || (a.metric < b.metric ? -1 : 1));
  return { first: crossings[0] ?? null, crossings };
}

function diskFullEta(samples, capacityGb) {
  const n = samples.length;
  if (n < 2) return null;
  const mx = samples.reduce((s, p) => s + p.hour, 0) / n;
  const my = samples.reduce((s, p) => s + p.usedGb, 0) / n;
  let num = 0;
  let den = 0;
  for (const p of samples) {
    num += (p.hour - mx) * (p.usedGb - my);
    den += (p.hour - mx) ** 2;
  }
  if (den === 0) return null;
  const slope = num / den;
  if (slope <= 0) return null;
  const intercept = my - slope * mx;
  const fullAt = (capacityGb - intercept) / slope;
  const last = samples[n - 1].hour;
  return { slopeGbPerHour: Math.round(slope * 100) / 100, hoursLeft: Math.max(0, Math.round((fullAt - last) * 10) / 10) };
}

function mitigationFor(s) {
  if (s.recentDeploy && s.recentDeploy.minutesAgo <= 60 && s.errorRatePct >= 2) return { rule: 'recent-deploy', action: 'roll back ' + s.recentDeploy.version };
  if (s.diskEtaHours !== null && s.diskEtaHours <= 2) return { rule: 'disk', action: 'extend the volume or free space' };
  if (s.trafficVsNormal >= 3) return { rule: 'traffic', action: 'shed load and rate limit the top clients' };
  if (s.dbCpuPct >= 90) return { rule: 'db-cpu', action: 'pause batch jobs and move reads to replicas' };
  if (s.queueGrowing) return { rule: 'queue', action: 'scale consumers' };
  return { rule: 'none', action: 'keep investigating' };
}

function triage(s) {
  const actions = [];
  const recent = s.changes
    .filter((c) => c.minutesAgo <= 60)
    .sort((a, b) => a.minutesAgo - b.minutesAgo || (a.name < b.name ? -1 : 1));
  for (const c of recent) {
    const evidence = [c.kind + ' ' + c.name + ' ' + c.minutesAgo + ' min ago', 'error rate ' + s.errorRatePct + '%'];
    actions.push({ action: (c.kind === 'migration' ? 'pause migration ' : 'roll back ') + c.name, evidence });
  }
  if (s.trafficVsNormal >= 2) actions.push({ action: 'shed load', evidence: ['traffic ' + s.trafficVsNormal + 'x normal'] });
  if (s.diskEtaHours !== null && s.diskEtaHours <= 4) actions.push({ action: 'extend disk', evidence: ['disk full in ' + s.diskEtaHours + ' h'] });
  if (s.replicaLagSec >= 30) actions.push({ action: 'route reads away from lagging replicas', evidence: ['replica lag ' + s.replicaLagSec + ' s'] });
  if (s.firstDeviation) actions.push({ action: 'investigate ' + s.firstDeviation.metric, evidence: ['first deviation at minute ' + s.firstDeviation.minute] });
  if (!actions.length) actions.push({ action: 'gather more signals', evidence: [s.symptom] });
  return actions;
}

// ---------- fixtures ----------

const FUNNEL = ['view-cart', 'start-checkout', 'payment', 'confirmed'];
const EVENTS = [
  ...['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10'].map((session) => ({ session, step: 'view-cart' })),
  ...['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'].map((session) => ({ session, step: 'start-checkout' })),
  ...['s1', 's2', 's3', 's4', 's5', 's11'].map((session) => ({ session, step: 'payment' })),
  ...['s1', 's2', 's3'].map((session) => ({ session, step: 'confirmed' })),
  { session: 's1', step: 'view-cart' },
];

const LAST_WEEK = [{ hour: 0, value: 40 }, { hour: 1, value: 25 }, { hour: 2, value: 12 }, { hour: 9, value: 400 }, { hour: 10, value: 520 }, { hour: 11, value: 610 }];
const THIS_WEEK = [{ hour: 0, value: 38 }, { hour: 1, value: 10 }, { hour: 2, value: 3 }, { hour: 9, value: 395 }, { hour: 10, value: 300 }, { hour: 11, value: 330 }, { hour: 12, value: 5 }];

const ALERTS = [{ id: 'a1', at: 12 }, { id: 'a2', at: 50 }, { id: 'a3', at: 51 }, { id: 'a4', at: 130 }, { id: 'a5', at: 300 }];
const INCIDENTS = [{ id: 'i1', start: 10, end: 40 }, { id: 'i2', start: 120, end: 180 }, { id: 'i3', start: 400, end: 420 }];

const SIGNALS = [
  { name: 'checkout-availability', component: 'checkout', kind: 'symptom', userFacing: true, actionable: true, burnRate: 16 },
  { name: 'checkout-latency', component: 'checkout', kind: 'symptom', userFacing: true, actionable: true, burnRate: 3 },
  { name: 'orders-db-disk', component: 'checkout', kind: 'cause', userFacing: false, actionable: true, ttfMinutes: 45 },
  { name: 'search-availability', component: 'search', kind: 'symptom', userFacing: true, actionable: true, burnRate: 0.4 },
  { name: 'search-index-disk', component: 'search', kind: 'cause', userFacing: false, actionable: true, ttfMinutes: 30 },
  { name: 'batch-export-errors', component: 'reports', kind: 'symptom', userFacing: false, actionable: true, burnRate: 20 },
  { name: 'cpu-above-80', component: 'web', kind: 'cause', userFacing: false, actionable: false, ttfMinutes: null },
  { name: 'cert-expiry', component: 'edge', kind: 'cause', userFacing: false, actionable: true, ttfMinutes: 5000 },
];
const POLICY = { pageBurnRate: 14.4, ticketBurnRate: 1, pageTtfMinutes: 60, ticketTtfMinutes: 1440 * 7 };

const SERIES = {
  'db-cpu': [40, 42, 41, 70, 92, 95, 96],
  'checkout-p99': [300, 310, 305, 320, 900, 2400, 2600],
  'replica-lag': [1, 1, 2, 2, 2, 30, 120],
  'success-rate': [99.6, 99.5, 99.6, 99.4, 98.1, 96, 95],
};
const BASELINES = {
  'db-cpu': { mean: 41, sigma: 3, dir: 'up' },
  'checkout-p99': { mean: 305, sigma: 20, dir: 'up' },
  'replica-lag': { mean: 1.5, sigma: 0.5, dir: 'up' },
  'success-rate': { mean: 99.5, sigma: 0.2, dir: 'down' },
};

const QUIET = { recentDeploy: null, errorRatePct: 0.2, diskEtaHours: null, trafficVsNormal: 1, dbCpuPct: 40, queueGrowing: false };

const SNAPSHOT = {
  symptom: 'checkout p99 2400 ms',
  changes: [
    { kind: 'deploy', name: 'checkout-v42', minutesAgo: 18 },
    { kind: 'migration', name: 'add-order-index', minutesAgo: 35 },
    { kind: 'config', name: 'pool-size-20', minutesAgo: 240 },
  ],
  errorRatePct: 3.5,
  trafficVsNormal: 1.1,
  diskEtaHours: null,
  replicaLagSec: 120,
  firstDeviation: { metric: 'db-cpu', minute: 3 },
};

// ---------- Lesson 1: signals for a design ----------

const signals = lesson('signals-for-a-design', '"What would you monitor?" SLIs and alerts for the system you drew', `
## Follow-up #6a: "What would you monitor? What pages you?"

"CPU, memory and error logs" is the answer the interviewer hopes not to hear. Choose signals **from the design you just drew**:

1. **Journey SLIs first**: measure what the user is trying to do, end to end. For checkout: of the sessions that started checkout, what share reached "confirmed"? Plus a latency SLI for the critical request.
2. **Business metrics as alarms**: orders per minute compared with the same hour last week catches failures that return 200 OK (a broken payment form, an empty search result).
3. **A few cause signals with a deadline**: disk full in N hours, certificate expiry, queue age. Saturation that will hurt users soon.
4. **Route each signal**: **page** only for user-facing symptoms burning the error budget fast, or causes that will hurt users within the hour; **ticket** for slow burns and causes days away; **dashboard** for everything else; **drop** what nobody can act on.

**What you already know.** Course 29 taught percentiles, error budgets and burn-rate alerts, and course 40 observed job queues. This lesson is about choosing signals for a specific design and routing them; burn rates arrive here as inputs.

**Recap.** For any queue in the design, the age of the oldest waiting job, not the queue's depth, tells you that users are waiting ([job observability](/lesson/background-jobs/outbox-observability/job-observability)). The first item retrieves it.

### Worked example: a checkout funnel

\`\`\`js
function journeySli(events, funnel) {
  const bySession = new Map();                        // 1
  for (const e of events) {
    if (!bySession.has(e.session)) bySession.set(e.session, new Set());
    bySession.get(e.session).add(e.step);
  }
  const sessions = [...bySession.values()];
  return funnel.map((_, k) => sessions.filter(      // 2
    (s) => funnel.slice(0, k + 1).every((st) => s.has(st))).length);
}
\`\`\`

Line 1 groups events into the set of steps each session reached; duplicates collapse. Line 2 counts, for each funnel step, the sessions that reached it **and every step before it**, so a session that appears at "payment" without starting checkout (a bot, a broken client) does not inflate the funnel. With 10 carts, 8 checkouts, 5 payments and 3 confirmations, the journey SLI is 3 / 10 = 30%, and the payment-to-confirmed step (60%) is where to look.

### Mid vs senior

| a mid answer says... | a senior answer adds... |
|---|---|
| "An availability and latency SLO on the checkout API." | A journey SLI that measures the user's goal end to end. |
| "Alert when errors go up." | A business-metric alert versus the same hour last week, with a floor for quiet hours. |
| "Page when the error rate passes 1%." | Pages only on user-facing symptoms burning budget fast, or causes due within the hour; tickets for the rest. |
| "Alert on every dependency we have." | Measures alert precision and recall, and removes noisy pages. |

### Common mistakes

- Paging on causes (CPU at 80%) that do not hurt users.
- Week-over-week alerts that fire at 3am when last week's volume was 12 orders.
- Two pages for one problem (the symptom and its cause).
- No signal for "everything returns 200 but nobody can buy".
`, [
  retrieve('background-jobs/outbox-observability/watch-oldest-age', quiz({
    slug: 'retrieve-queue-age',
    title: 'Retrieve: is anyone waiting?',
    tier: 'core',
    prompt: 'The receipt-email queue is part of your design. Which signal tells you that customers are waiting for their receipts?',
    options: [
      'The number of jobs in the queue, alerting when it passes 10,000 jobs',
      'The age of the oldest unprocessed job, alerting past a few minutes',
      'CPU on the email workers, alerting when it stays above 80% for ten minutes',
      'The count of failed jobs per hour, alerting when it passes 100 in one hour',
    ],
    answer: 1,
    hints: ['A stuck worker fails nothing and grows the queue slowly at night.'],
    explanation: 'Depth depends on traffic: 10,000 jobs is fine at noon and a stall at 3am leaves only a few hundred. The oldest job\'s age is the waiting time a customer feels, and it grows even when a stuck worker raises no errors and burns no CPU.',
    skills: ['observability'],
  })),
  quiz({
    slug: 'quiz-journey-sli',
    prompt: 'Which signal best tells you checkout is working for users?',
    options: [
      'The share of sessions that start checkout and reach "order confirmed"',
      'Average CPU across the checkout servers, alerting when it stays above 80% for ten minutes',
      'The number of error log lines per minute from the checkout and payment services',
      'Memory usage of the payment worker',
    ],
    answer: 0,
    hints: ['Measure the user\'s goal, not the machine.'],
    explanation: 'A journey SLI measures what the user is trying to achieve. CPU and memory can look perfect while a broken button stops every purchase, and the journey metric drops immediately.',
  }),
  flashcard({
    slug: 'card-page-ticket',
    front: 'When should an alert page someone instead of opening a ticket?',
    back: 'Page when users are hurt **now** (a user-facing symptom burning the error budget fast) or **within the hour** (disk full in 45 minutes). Slow burns and causes days away become tickets; everything else is a dashboard.',
    explanation: 'A page that does not need action within minutes trains people to ignore pages.',
  }),
  stepsEx({
    slug: 'worked-monitor-checkout',
    title: '"What would you monitor for this design?"',
    prompt: 'Interviewer: "For the checkout design on the board (API, orders service, Postgres, payment provider, email queue), what would you monitor, and what pages you?"',
    steps: [
      { text: 'Start from the user journey: cart, checkout, payment, confirmed. The first SLI is checkout success: sessions reaching confirmed over sessions starting checkout.',
        question: 'What catches a payment form that silently fails while every request returns 200?', options: ['Orders per minute compared with the same hour last week', 'HTTP 5xx rate', 'CPU on the API servers compared with the same hour last week'], answer: 0 },
      { text: 'Orders per minute versus last week, with a minimum baseline so quiet night hours do not trigger. Add a latency SLI: p99 of the POST /checkout request under 800 ms.',
        question: 'Which cause signals are worth having?', options: ['Postgres disk-full ETA, payment provider latency, email queue age', 'Every metric the database exposes, each alerting at 80% of its usual maximum', 'None; symptoms are enough'], answer: 0 },
      { text: 'Causes with a deadline: disk-full ETA, provider p99 (an early warning for the slow-provider failure), and oldest-email age. They explain the symptoms and give early warning.',
        question: 'The checkout SLO burns fast AND the Postgres disk alert fires. How many pages?', options: ['One: the symptom page, with the disk alert attached as context', 'Two separate pages, one for the symptom and one for the disk alert', 'None until both resolve'], answer: 0 },
      { text: 'One page for one problem: the symptom pages; the related cause is attached as context or downgraded to a ticket. Senior extension: "I would review alert precision monthly: pages that needed no action get fixed or deleted."' },
    ],
    hints: ['Journey, business metric, causes with a deadline, routing.'],
    explanation: 'Signals come from the design: the user journey, a business metric that catches silent failures, and a few cause signals with deadlines. Routing keeps the pager meaningful, and the final step shows the habit of measuring alert quality.',
    skills: ['observability'],
  }),
  fnEx({
    slug: 'journey-sli',
    title: 'A funnel SLI',
    tier: 'core',
    prompt:
      'Export `journeySli(events, funnel)`. `events` is `[{ session, step }]` (duplicates possible); `funnel` lists step names in order. A session counts at step `k` only if it has events for step `k` **and every earlier step**.\n\n' +
      'Return `{ steps, journeyPct }`: `steps` is `[{ step, sessions, fromPrevPct }]` where `fromPrevPct` is 100 for the first step and otherwise `Math.round(ratio * 1000) / 10` of this count over the previous count (0 if the previous count is 0); `journeyPct` is the last count over the first count, rounded the same way (0 if the first count is 0).',
    fn: 'journeySli',
    cases: [
      [EVENTS, FUNNEL],
      [EVENTS, ['start-checkout', 'confirmed']],
      [[{ session: 'x', step: 'payment' }], FUNNEL],
      [[{ session: 'a', step: 'view-cart' }, { session: 'b', step: 'view-cart' }, { session: 'c', step: 'view-cart' }, { session: 'a', step: 'start-checkout' }], ['view-cart', 'start-checkout']],
    ].map((args) => ({ args, expect: journeySli(...args) })),
    starter: S('journeySli(events, funnel)'),
    solution: sol([journeySli]),
    hints: ['Collect a Set of steps per session first.', '`funnel.slice(0, k + 1).every(...)` checks a session reached all steps so far.'],
    explanation: 'The strict funnel ignores session s11, which reached payment without starting checkout, so the numbers describe real journeys. The step with the lowest conversion (payment to confirmed at 60%) is where the investigation starts. A third of the funnel collapsing at one step is a page; the absolute CPU numbers are not.',
    skills: ['observability', 'data-transformation'],
  }),
  fnEx({
    slug: 'week-over-week-drop',
    title: 'Business metric versus last week',
    prompt:
      'Export `weekOverWeekDrop(current, lastWeek, pct, minBaseline)`. Both series are `[{ hour, value }]`. For each current point (in order) with a last-week value for the same hour that is at least `minBaseline`, report it when `value < expected * (1 - pct / 100)`.\n\n' +
      'Return `[{ hour, value, expected, dropPct }]` with `dropPct = Math.round((expected - value) / expected * 1000) / 10`. Skip hours with no last-week value or a baseline under `minBaseline`.',
    fn: 'weekOverWeekDrop',
    cases: [[THIS_WEEK, LAST_WEEK, 30, 50], [THIS_WEEK, LAST_WEEK, 30, 10], [THIS_WEEK, LAST_WEEK, 60, 50], [[], LAST_WEEK, 30, 50], [[{ hour: 5, value: 50 }], [{ hour: 5, value: 100 }], 50, 100], [[{ hour: 5, value: 10 }], [{ hour: 5, value: 100 }], 50, 100]].map((args) => ({ args, expect: weekOverWeekDrop(...args) })),
    starter: S('weekOverWeekDrop(current, lastWeek, pct, minBaseline)'),
    solution: sol([weekOverWeekDrop]),
    hints: ['Index last week by hour in a Map.', 'Check the baseline floor before the drop.'],
    explanation: 'Orders at 10:00 fell from 520 to 300, a 42% drop, even though no request failed: the kind of failure only a business metric catches. Without the floor, hours 1 and 2 (25 and 12 orders last week) would page someone at night over a handful of orders.',
    skills: ['observability'],
  }),
  fnEx({
    slug: 'alert-quality',
    title: 'Is the pager telling the truth?',
    prompt:
      'Export `alertQuality(alerts, incidents)`. Alerts are `[{ id, at }]`, incidents `[{ id, start, end }]` (minutes). An alert is useful if some incident has `start <= at <= end`; an incident is detected if some alert falls inside it.\n\n' +
      'Return `{ precisionPct, recallPct, noisy, missed, worstDetectMin }`: useful alerts over all alerts and detected incidents over all incidents as whole percents (`Math.round`, 0 when there are none), ids of noisy alerts and missed incidents in input order, and the largest delay from an incident\'s start to its first alert among detected incidents (`null` if none).',
    fn: 'alertQuality',
    cases: [[ALERTS, INCIDENTS], [ALERTS.slice(0, 1), INCIDENTS.slice(0, 1)], [[], INCIDENTS], [ALERTS, []], [[{ id: 's', at: 10 }, { id: 'e', at: 40 }], [{ id: 'i', start: 10, end: 40 }]]].map((args) => ({ args, expect: alertQuality(...args) })),
    starter: S('alertQuality(alerts, incidents)'),
    solution: sol([alertQuality]),
    hints: ['Write one helper `during(alert, incident)` and use it for both directions.'],
    explanation: 'Only two of five alerts were useful (40% precision) and two of three incidents were detected (67% recall), one of them only after 10 minutes. Precision tells you how much the pager cries wolf; recall tells you what it misses. Senior answers name both, because adding alerts raises recall and usually lowers precision.',
    skills: ['observability'],
    reviewOf: ref(M, 'signals-for-a-design', 'alert-plan'),
  }),
  outputEx({
    slug: 'output-funnel',
    title: 'Where the funnel leaks',
    code: code`
      const counts = [['cart', 1000], ['checkout', 620], ['payment', 590], ['confirmed', 300]];
      for (let i = 1; i < counts.length; i++) {
        const rate = Math.round(counts[i][1] / counts[i - 1][1] * 100);
        console.log(counts[i - 1][0] + ' -> ' + counts[i][0] + ': ' + rate + '%');
      }
      console.log('journey: ' + Math.round(counts[3][1] / counts[0][1] * 100) + '%');`,
    hints: ['Divide each step by the one before it.'],
    explanation: 'Cart to checkout is 62% and checkout to payment 95%, but payment to confirmed is 51%, so half the people who reach the payment step fail there. The overall journey is 30%. The step-by-step rates point at the payment integration, which the overall number alone could not.',
  }),
  parsonsEx({
    slug: 'parsons-wow',
    title: 'A drop versus last week',
    prompt: 'Arrange the lines into `drops(current, lastWeek, pct, floor)`, returning hours whose value fell more than `pct` percent below the same hour last week, ignoring quiet hours.',
    lines: [
      'function drops(current, lastWeek, pct, floor) {',
      '  const base = new Map(lastWeek.map((p) => [p.hour, p.value]));',
      '  const usable = current.filter((p) => base.get(p.hour) >= floor);',
      '  const dropped = usable.filter((p) => p.value < base.get(p.hour) * (1 - pct / 100));',
      '  return dropped.map((p) => p.hour);',
      '}',
    ],
    distractors: ['  const dropped = usable.filter((p) => p.value < base.get(p.hour) - pct);'],
    hints: ['The threshold is a percentage of last week, not an absolute number.'],
    explanation: 'Index last week by hour, keep only hours with a meaningful baseline (a missing hour compares as false, so it drops out too), then compare against a percentage of the expected value. The distractor subtracts the percentage as an absolute number, so a 30% rule becomes "30 orders fewer", which is far too sensitive at noon and meaningless at night.',
  }),
  spotEx({
    slug: 'spot-night-pages',
    title: 'Pages at 3am over three orders',
    prompt: 'The on-call is paged every night around 3am because orders dropped from 12 last week to 3 this week. The alert has a `minBaseline` of 50 orders that is supposed to prevent this. Click the buggy line.',
    code: code`
      function shouldPage(value, expected, pct, minBaseline) {
        if (expected === undefined) return false;
        if (value < minBaseline) return false;
        return value < expected * (1 - pct / 100);
      }`,
    bugLines: [3],
    hints: ['Which number tells you the hour is normally quiet?'],
    explanation: 'Line 3 checks the current value against the floor, so a dramatic drop (to 3) passes the guard. The floor must apply to the **baseline**: if last week had fewer than 50 orders in that hour, the comparison is too noisy to page on. Testing `expected < minBaseline` fixes it.',
    skills: ['debugging', 'observability'],
  }),
  fillEx({
    slug: 'fill-routing',
    title: 'Page, ticket, or dashboard',
    mode: 'text',
    prompt: 'Fill in the routing rule you would say out loud.',
    template: 'Page on user-facing ___ that burn the error budget fast, or on causes that will hurt users within the ___. Slow burns become a ___. Signals nobody can act on are ___.',
    blanks: [['symptoms', 'symptom'], ['hour', 'next hour'], ['ticket', 'tickets'], ['dropped', 'deleted', 'removed']],
    hints: ['Symptoms page, causes need a deadline.'],
    explanation: 'Paging on symptoms keeps pages meaningful; causes page only when the deadline is close; slow burns become tickets; unactionable signals are removed rather than tolerated.',
    skills: ['observability'],
  }),
  quiz({
    slug: 'quiz-senior-monitoring',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "What would you monitor for this booking system, and what wakes you up?" Which answer is the strongest senior answer?',
    options: [
      'A booking-success SLI from search to confirmation, bookings per hour versus last week with a floor for quiet hours, and disk and hold-expiry lag as causes. Only fast SLO burn or causes due within the hour page.',
      'Every service exports hundreds of metrics into a new observability platform with anomaly detection on all of them, and we page on any anomaly at all so that nothing ever slips through without someone looking at it.',
      'An availability and latency SLO for checkout with burn-rate alerts, plus CPU, memory and disk alerts on each server at 80%, and a dashboard with the main graphs for each service so on-call can see what is going on.',
      'We would rely on customers and the support team to tell us when something is wrong, since they see the real problems first, and keep a basic uptime check on the home page to catch full outages.',
    ],
    answer: 0,
    hints: ['Look for a journey SLI, a business metric, and deliberate routing.'],
    explanation: 'The first answer measures the user journey, catches silent failures with a business metric, and routes alerts deliberately. The SLO-plus-thresholds answer is a passing mid answer: the checkout SLO is right, but it misses the silent failures a journey SLI and a business metric catch, and it pages on causes such as CPU. Relying on customers is too late. Paging on every anomaly is over-engineered and guarantees alert fatigue.',
  }),
  writtenEx({
    slug: 'written-monitoring',
    title: 'Mock answer: what would you monitor?',
    difficulty: 2,
    tier: 'core',
    prompt:
      '**Interviewer:** "For the multi-tenant file-sharing service you designed (upload API, metadata in Postgres, blobs in object storage, a thumbnail worker queue), what are your SLIs, and which alerts page?"\n\n' +
      'Write your answer (8-12 sentences): two or three SLIs with targets, one business metric, two cause signals, and the routing.',
    starter: 'SLIs and targets:\n\nBusiness metric:\n\nCause signals:\n\nWhat pages, what tickets:\n',
    solution:
      'The user goals are uploading a file and later opening it, so the first SLI is upload success: uploads that complete (metadata row plus stored blob) over uploads started, target 99.9% over 30 days. The second is download latency: the share of file opens under 500 ms to first byte, target 99%. A third, softer SLI is thumbnail freshness: the share of thumbnails ready within 60 seconds of upload, target 99%. The business metric is uploads per hour per large tenant versus the same hour last week, with a floor of 100 uploads so quiet hours and small tenants do not alert; it catches silent failures like a broken upload button in one client. Cause signals: Postgres disk-full ETA and the age of the oldest thumbnail job, because both turn into user pain on a known schedule. Routing: the upload and download SLIs page when they burn the error budget fast (the fast burn-rate window from course 29); the thumbnail SLI only opens a ticket because a late thumbnail is an annoyance; disk-full pages only when the ETA is under an hour, otherwise it is a ticket. The weekly business-metric drop pages during business hours and tickets at night. I would also keep one page per incident: if the upload SLI is already paging, the related disk alert attaches to it instead of paging again.',
    rubric: rubric([
      ['mid-journey', 'Mid bar: defines SLIs from user goals (upload, download), not machine metrics.'],
      ['mid-targets', 'Mid bar: gives each SLI a target and window.'],
      ['mid-business', 'Mid bar: includes a business metric with a baseline comparison and a floor.'],
      ['mid-routing', 'Mid bar: says which signals page and which open tickets.'],
      ['senior-severity', 'Senior bar: routes by user impact and deadline (thumbnails ticket, disk pages only when imminent).'],
      ['senior-dedupe', 'Senior bar: keeps one page per incident by attaching related causes.'],
    ]),
    hints: ['What is the user trying to do in this product?'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Choosing signals from the design and routing them by impact is what the interviewer is probing.',
    skills: ['observability'],
    reviewOf: ref(M, 'signals-for-a-design', 'written-quiet-pager'),
  }),
  writtenEx({
    slug: 'written-quiet-pager',
    title: 'Senior follow-up: a pager people trust',
    prompt:
      '**Interviewer:** "Your team gets about 40 pages a week. Last quarter they still missed a 2-hour checkout outage, because the payment form silently failed while every request returned 200. How do you fix the alerting, and how will you know it worked?"\n\n' +
      'Write the answer (10-14 sentences).',
    starter: 'Diagnosis:\n\nRemove or demote:\n\nAdd:\n\nHow I know it worked:\n',
    solution:
      'There are two problems: too many pages that do not matter, which trains people to ignore the pager, and no signal for the failure that does matter. First I would pull every page from the last quarter and label each one: did it need action within the hour, and did it correspond to user impact? Usually most pages are cause alerts (CPU above 80%, a single pod restart) that needed no action; those become tickets or dashboard panels, or are deleted if nobody ever acts on them. Then I would add the missing symptom signals. The outage returned 200s, so error-rate alerts could never catch it; a journey SLI (checkout sessions reaching confirmation) and orders per minute versus the same hour last week would have dropped within minutes. I would page on the journey SLI with a fast burn-rate rule, and on the business-metric drop above, say, 40% with a baseline floor, so quiet hours do not page. Related alerts are grouped so one incident pages once. To know it worked, I would track alert precision (share of pages that needed action) and recall (share of incidents first detected by an alert rather than by customers), and time from incident start to page. A reasonable goal is fewer than 5 pages a week with precision above 80%, and every customer-reported incident reviewed to ask why no alert fired. I would also run a game day that breaks the payment form in staging to prove the new alert fires. Finally, every new alert needs an owner and a runbook link, and alerts with no action for a month get reviewed, so the pager does not drift back to 40 a week.',
    rubric: rubric([
      ['mid-audit', 'Mid bar: audits existing pages and demotes or deletes those that needed no action.'],
      ['mid-symptom', 'Mid bar: adds a journey or business-metric alert that catches failures returning 200.'],
      ['mid-floor', 'Mid bar: uses a baseline floor or burn rate so the new alerts are not noisy.'],
      ['senior-measure', 'Senior bar: measures precision, recall and detection time to prove the change worked.'],
      ['senior-prove', 'Senior bar: proves the new alert fires (game day or test), not just that it exists.'],
      ['senior-governance', 'Senior bar: adds ownership, runbooks and periodic review to stop alert drift.'],
    ]),
    hints: ['Too many pages and a missing one are two different problems.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Senior answers treat alerting as a system with measurable quality, not a list of thresholds.',
    skills: ['senior-signals', 'observability'],
  }),
  writtenEx({
    slug: 'explain-journey-sli',
    title: 'Explain it back: signals from the journey',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: the interviewer asks "what would you monitor?" Why start from the user journey, and what decides whether a signal pages?',
    solution: 'CPU and error logs miss failures that still return 200, such as a broken payment form, so I measure the share of journeys that reach their goal, plus a business metric against last week. A signal pages only when it is user-facing and burning the budget fast, or a cause that hurts users within the hour.',
    rubric: rubric([
      ['why', 'Gives the why: resource metrics and error logs miss failures that return 200.'],
      ['journey', 'Measures the journey end to end, plus a business metric against last week.'],
      ['route', 'Pages only on fast-burning user symptoms or causes due within the hour.'],
    ]),
    hints: ['What does the user try to do?'],
    explanation: 'Signals chosen from the design catch the failures that matter; routing them decides whether on-call trusts the pager.',
    skills: ['observability'],
  }),
  fnEx({
    slug: 'alert-plan',
    title: 'Challenge: route signals to page, ticket or dashboard',
    difficulty: 3,
    prompt:
      'Export `alertPlan(signals, policy)`. Each signal is `{ name, component, kind, userFacing, actionable, burnRate?, ttfMinutes? }` with `kind` `\'symptom\'` or `\'cause\'` (`ttfMinutes` is time until the cause hurts users, or null). `policy` is `{ pageBurnRate, ticketBurnRate, pageTtfMinutes, ticketTtfMinutes }`.\n\n' +
      '1. Not actionable: `drop`.\n' +
      '2. Symptom: `page` if user-facing and `burnRate >= pageBurnRate`; else `ticket` if `burnRate >= ticketBurnRate`; else `dashboard`.\n' +
      '3. Cause: `page` if `ttfMinutes` is not null and `<= pageTtfMinutes`; else `ticket` if not null and `<= ticketTtfMinutes`; else `dashboard`.\n' +
      '4. One page per problem: a cause routed to `page` whose component also has a symptom routed to `page` is demoted to `ticket`.\n\n' +
      'Return `{ page, ticket, dashboard, drop }`, each a name-sorted array.',
    fn: 'alertPlan',
    cases: [
      [SIGNALS, POLICY],
      [SIGNALS.slice(2, 5), POLICY],
      [SIGNALS, { pageBurnRate: 2, ticketBurnRate: 0.3, pageTtfMinutes: 10, ticketTtfMinutes: 60 }],
      [[{ name: 'p-burn', component: 'x', kind: 'symptom', userFacing: true, actionable: true, burnRate: 14.4 },
        { name: 'c-page', component: 'y', kind: 'cause', userFacing: false, actionable: true, ttfMinutes: 60 },
        { name: 'c-ticket', component: 'z', kind: 'cause', userFacing: false, actionable: true, ttfMinutes: 10080 }], POLICY],
    ].map((args) => ({ args, expect: alertPlan(...args) })),
    starter: S('alertPlan(signals, policy)'),
    solution: sol([alertPlan]),
    hints: [
      'Classify every signal first, then apply the demotion in a second pass.',
      'A missing `ttfMinutes` behaves like null.',
      'Group the names by route at the end and sort each group.',
    ],
    explanation: 'The routing encodes the alerting policy interviewers listen for: page on user pain now or within the hour, ticket on slow burns and distant deadlines, drop what nobody can act on, and never page twice for one problem. Batch-export errors burn fast but are not user-facing, so they open a ticket; the orders database disk would page on its own, but the checkout symptom already pages, so it rides along as a ticket. Burn rates themselves come from course 29.',
    skills: ['observability'],
  }),
]);

// ---------- Lesson 2: three-am debugging ----------

const threeAm = lesson('three-am', '"It\'s 3am and checkout is slow": debugging your design live', `
## Follow-up #6b: "It's slow in production. Debug it with me."

The interviewer plays the pager. They want to see a calm, structured process, not a guess:

1. **Mitigate before you diagnose.** If a change went out in the last hour, roll it back first. If traffic is 3x normal, shed load. Users first, root cause later.
2. **Find the first signal that moved.** The metric that deviated first is usually closest to the cause; the others are consequences. "First" means crossing its normal band (baseline plus k standard deviations), not the biggest change.
3. **Project the deadline.** Some problems have a clock: disk filling, a queue growing, a certificate expiring. Fit a line and say how long you have.
4. **Act in order, citing evidence**: each action comes with the observation that justifies it, so the team (and the interviewer) can follow and challenge it.
5. **Communicate**: status updates on a schedule, and a hand-off that says what was tried.

**What you already know.** Course 45 finds the bad deploy from logs (\`find-bad-deploy\`) and covers incident timelines; course 46 computes per-span self time from traces (\`slowest-spans\`), and course 29 built span trees. This lesson combines several signals into one triage order; it does not re-drill those tools.

**Recap.** During a deploy and its rollback, old and new code read the same data, so a change must work in both directions for that window: readers that tolerate a new value ship before the writers that produce it ([mixed versions](/lesson/production-architecture/deploy-safety/mixed-versions)). The first item retrieves it, because "the rollback did not help" is often this.

### Worked example: which signal moved first?

\`\`\`js
function firstDeviation(series, baselines, k) {
  const crossings = [];
  for (const metric of Object.keys(series).sort()) {
    const b = baselines[metric];
    const idx = series[metric].findIndex((v) =>                       // 1
      b.dir === 'down' ? v < b.mean - k * b.sigma : v > b.mean + k * b.sigma);
    if (idx >= 0) crossings.push({ metric, minute: idx });           // 2
  }
  crossings.sort((a, b) => a.minute - b.minute || (a.metric < b.metric ? -1 : 1)); // 3
  return crossings[0] ?? null;
}
\`\`\`

Line 1 finds the first minute each metric leaves its normal band: up for latency and CPU, down for success rate. The standard deviation \`sigma\` is given from past data, so no statistics library is needed. Line 2 records it. Line 3 orders by time. In the sample data database CPU crosses at minute 3, checkout p99 and success rate at minute 4, replica lag at minute 5, so the story is "the database got busy, then checkout slowed, then replicas fell behind": investigate the database first.

### Mid vs senior

| a mid answer says... | a senior answer adds... |
|---|---|
| "Check the logs and traces for the slow endpoint." | Mitigates first (rollback, shed load), then investigates. |
| "Check the dashboards for whatever looks wrong." | Finds the first metric that moved and treats the rest as consequences. |
| "The disk is filling up." | Projects when it is full, so the urgency is a number. |
| "Fix it, then write the postmortem." | States each action with its evidence and keeps stakeholders updated during the incident. |

### Common mistakes

- Debugging for an hour before rolling back the deploy from 20 minutes ago.
- Chasing the loudest metric instead of the first one to move.
- Treating every signal as a cause; most are symptoms of one cause.
- Scaling out a tier whose bottleneck is the shared database.

The metrics below are toy series; nothing reads a real monitoring system.
`, [
  retrieve('production-architecture/deploy-safety/mixed-version-window', quiz({
    slug: 'retrieve-rollback-reads-new-data',
    title: 'Retrieve: the rollback that did not help',
    tier: 'core',
    prompt: 'You roll back checkout-v42, but errors continue: v42 had started writing orders with a new status, `on_hold`, that v41 does not know, and v41 crashes reading those rows. What should the change have looked like?',
    options: [
      'Restore last night\'s database backup together with the code, so the new status disappears from every row',
      'Ship a version that reads the new status first, then the one that writes it, so a rollback still reads every row',
      'Never roll back: once a deploy is out, always fix forward, because rollbacks are unsafe in general',
      'Delete the rows with the new status before rolling back, so v41 never sees a value it cannot read',
    ],
    answer: 1,
    hints: ['Which code reads the rows v42 wrote?'],
    explanation: 'Old and new code meet the same data during a deploy and its rollback, so a new value ships in two steps: readers that tolerate it, then writers that produce it. Restoring a backup or deleting rows loses real orders, and "never roll back" throws away the fastest mitigation.',
    skills: ['deployment'],
  })),
  quiz({
    slug: 'quiz-mitigate-first',
    prompt: 'At 3am checkout errors jump to 4%, 18 minutes after a deploy. What is the first action?',
    options: [
      'Roll back the deploy, then investigate why it broke checkout',
      'Read the deploy\'s diff line by line to find the bug before changing anything',
      'Scale out the checkout servers so the extra load from retries is absorbed',
      'Wait to see whether it recovers on its own',
    ],
    answer: 0,
    hints: ['Users first, root cause later.'],
    explanation: 'A recent change is the most likely cause, and rolling back is fast and usually safe. Reading the diff can take an hour while users fail. Investigate after the bleeding stops.',
  }),
  flashcard({
    slug: 'card-first-moved',
    front: 'Why look for the metric that deviated first rather than the one that changed most?',
    back: 'The first signal to leave its normal band is usually closest to the cause; later and larger changes (latency, error rate, replica lag) are often its consequences.',
    explanation: 'Ordering by time turns a wall of red graphs into a causal story you can test.',
  }),
  stepsEx({
    slug: 'worked-three-am',
    title: 'Debugging live at 3am',
    prompt: 'Interviewer: "It is 3am. Checkout p99 went from 300 ms to 2.4 s over ten minutes. Error rate 3.5%. A deploy went out 18 minutes ago. Database CPU is at 95% and replica lag is 2 minutes. Go."',
    steps: [
      { text: 'Mitigate first: the deploy 18 minutes ago is the prime suspect, so roll it back while gathering evidence. Post in the incident channel: "Rolling back checkout-v42, next update in 15 minutes."',
        question: 'The rollback finishes and p99 is still 2.4 s. What next?', options: ['Find which signal deviated first', 'Roll back again', 'Declare it fixed'], answer: 0 },
      { text: 'Database CPU left its band at minute 3; p99 and success rate followed at minute 4; replica lag at minute 5. The database moved first, so the deploy was likely not the cause, or not the only one.',
        question: 'What else changed around minute 3?', options: ['Check recent changes: a migration that added an index started 35 minutes ago', 'Nothing else matters', 'The replica lag, because it is the metric that is furthest away from its normal band'], answer: 0 },
      { text: 'An index build on the orders table is competing for CPU and I/O. That explains the database CPU, and the slow writes explain the replica lag. Pausing the migration is the next mitigation.',
        question: 'Replica lag is 2 minutes. What do users see?', options: ['Stale reads, for example a missing order right after checkout', 'Nothing', 'Faster pages'], answer: 0 },
      { text: 'Route read-your-writes paths to the primary (or away from the lagging replicas) until lag recovers, then pause the index build and reschedule it with throttling off-peak. Senior extension: each action was stated with its evidence, and the write-up will ask why an online index build ran without a CPU guard.' },
    ],
    hints: ['Mitigate, find the first mover, check other changes, protect users from side effects.'],
    explanation: 'The answer mitigates immediately, does not stop when the obvious suspect is cleared, uses the first-deviation order to find the real cause (the migration), and handles the side effect (stale reads) explicitly.',
    skills: ['observability', 'debugging'],
  }),
  fnEx({
    slug: 'first-deviation',
    title: 'Which metric moved first?',
    prompt:
      'Export `firstDeviation(series, baselines, k)`. `series` maps metric names to arrays of per-minute values; `baselines` maps names to `{ mean, sigma, dir }`. A metric with `dir: \'up\'` deviates at the first minute where `value > mean + k * sigma`; with `dir: \'down\'`, where `value < mean - k * sigma`. Skip metrics without a baseline.\n\n' +
      'Return `{ first, crossings }`: `crossings` is `[{ metric, minute }]` for every metric that deviates, sorted by minute then metric name, and `first` is its first element or `null`.',
    fn: 'firstDeviation',
    cases: [[SERIES, BASELINES, 3], [SERIES, BASELINES, 10], [{ a: [1, 1, 1] }, { a: { mean: 1, sigma: 0.1, dir: 'up' } }, 3], [{ x: [5, 9], y: [5, 9] }, { x: { mean: 5, sigma: 1, dir: 'up' }, y: { mean: 5, sigma: 1, dir: 'up' } }, 2],
      [{ a: [10, 5], d: [1, 5] }, { a: { mean: 5, sigma: 1, dir: 'up' }, d: { mean: 5, sigma: 1, dir: 'down' } }, 2], [{ u: [7], w: [3] }, { u: { mean: 5, sigma: 1, dir: 'up' }, w: { mean: 5, sigma: 1, dir: 'down' } }, 2]].map((args) => ({ args, expect: firstDeviation(...args) })),
    starter: S('firstDeviation(series, baselines, k)'),
    solution: sol([firstDeviation]),
    hints: ['`findIndex` returns -1 when the metric never deviates.', 'The direction decides which side of the band counts.'],
    explanation: 'With k = 3 the database CPU crosses first, at minute 3, so the story starts at the database. With k = 10 the band is so wide that only the biggest excursions count, and the order changes: the threshold is a choice you should say out loud. Success rate is a "down" metric, which is easy to get backwards.',
    skills: ['observability'],
  }),
  fnEx({
    slug: 'disk-full-eta',
    title: 'When is the disk full?',
    prompt:
      'Export `diskFullEta(samples, capacityGb)`. `samples` is `[{ hour, usedGb }]` in time order. Fit a least-squares line: with means `mx`, `my`, `slope = sum((x - mx) * (y - my)) / sum((x - mx) ** 2)` and `intercept = my - slope * mx`.\n\n' +
      'Return `null` with fewer than 2 samples, when all hours are equal, or when the slope is 0 or negative. Otherwise the line reaches capacity at `(capacityGb - intercept) / slope`; return `{ slopeGbPerHour, hoursLeft }` with the slope rounded to 2 decimals and `hoursLeft` (from the last sample\'s hour) rounded to 1 decimal and at least 0.',
    fn: 'diskFullEta',
    cases: [
      [[{ hour: 0, usedGb: 400 }, { hour: 1, usedGb: 402 }, { hour: 2, usedGb: 404 }, { hour: 3, usedGb: 406 }, { hour: 4, usedGb: 408 }, { hour: 5, usedGb: 410 }], 500],
      [[{ hour: 0, usedGb: 700 }, { hour: 2, usedGb: 760 }, { hour: 4, usedGb: 790 }, { hour: 6, usedGb: 880 }], 1000],
      [[{ hour: 0, usedGb: 300 }, { hour: 1, usedGb: 290 }, { hour: 2, usedGb: 285 }], 500],
      [[{ hour: 0, usedGb: 480 }, { hour: 1, usedGb: 495 }, { hour: 2, usedGb: 512 }], 500],
      [[{ hour: 3, usedGb: 100 }], 500],
      [[{ hour: 0, usedGb: 100 }, { hour: 1, usedGb: 100 }], 500],
      [[{ hour: 0, usedGb: 100 }, { hour: 0, usedGb: 100 }, { hour: 1, usedGb: 110 }, { hour: 1, usedGb: 110 }], 500],
      [[{ hour: 0, usedGb: 100 }, { hour: 1, usedGb: 110 }], 200],
    ].map((args) => ({ args, expect: diskFullEta(...args) })),
    starter: S('diskFullEta(samples, capacityGb)'),
    solution: sol([diskFullEta]),
    hints: ['Compute both means first, then the two sums in one loop.', 'Measure hours left from the last sample, not from hour 0.'],
    explanation: 'A fitted line turns "the disk is filling" into "full in about 4 hours", which decides between a page and a ticket. Least squares smooths out noisy samples better than using just the first and last points. A disk that is shrinking or flat has no ETA (null), and one already past capacity on the fitted line returns 0.',
    skills: ['observability'],
  }),
  fnEx({
    slug: 'mitigation-for',
    title: 'An ordered mitigation rule table',
    tier: 'core',
    prompt:
      'Export `mitigationFor(s)`. `s` is `{ recentDeploy, errorRatePct, diskEtaHours, trafficVsNormal, dbCpuPct, queueGrowing }` (`recentDeploy` is `{ version, minutesAgo }` or null; `diskEtaHours` may be null). Return the **first** matching rule as `{ rule, action }`:\n\n' +
      '1. `recent-deploy`: a deploy at most 60 minutes ago and `errorRatePct >= 2`: `\'roll back <version>\'`.\n' +
      '2. `disk`: `diskEtaHours` not null and `<= 2`: `\'extend the volume or free space\'`.\n' +
      '3. `traffic`: `trafficVsNormal >= 3`: `\'shed load and rate limit the top clients\'`.\n' +
      '4. `db-cpu`: `dbCpuPct >= 90`: `\'pause batch jobs and move reads to replicas\'`.\n' +
      '5. `queue`: `queueGrowing`: `\'scale consumers\'`.\n' +
      '6. otherwise `none`: `\'keep investigating\'`.',
    fn: 'mitigationFor',
    cases: [
      [{ ...QUIET, recentDeploy: { version: 'v42', minutesAgo: 18 }, errorRatePct: 3.5, dbCpuPct: 95 }],
      [{ ...QUIET, recentDeploy: { version: 'v41', minutesAgo: 300 }, errorRatePct: 3.5, dbCpuPct: 95 }],
      [{ ...QUIET, diskEtaHours: 1.5, trafficVsNormal: 4 }],
      [{ ...QUIET, trafficVsNormal: 3.2, queueGrowing: true }],
      [{ ...QUIET, queueGrowing: true }],
      [QUIET],
      [{ ...QUIET, recentDeploy: { version: 'v43', minutesAgo: 10 }, errorRatePct: 2, diskEtaHours: 1 }],
      [{ ...QUIET, diskEtaHours: 2 }],
      [{ ...QUIET, trafficVsNormal: 3.5, dbCpuPct: 95 }],
    ].map((args) => ({ args, expect: mitigationFor(...args) })),
    starter: S('mitigationFor(s)'),
    solution: sol([mitigationFor]),
    hints: ['Return at the first rule that matches; order is the whole point.'],
    explanation: 'The order encodes "most likely and cheapest to undo first": a recent deploy with errors is rolled back before anything else, an imminent disk-full beats a traffic spike, and scaling consumers comes last because it treats a symptom. An old deploy (five hours ago) is not treated as the suspect, so database CPU becomes the first match.',
    skills: ['observability'],
    reviewOf: ref(M, 'three-am', 'triage'),
  }),
  outputEx({
    slug: 'output-first-mover',
    title: 'Who left the band first?',
    code: code`
      const k = 3;
      const metrics = {
        'api-p99': { mean: 200, sigma: 20, values: [210, 205, 230, 290, 600] },
        'db-cpu': { mean: 35, sigma: 4, values: [36, 49, 60, 75, 90] },
        'cache-hit': { mean: 95, sigma: 1, values: [95, 94, 93, 85, 70], down: true },
      };
      for (const [name, m] of Object.entries(metrics)) {
        const limit = m.down ? m.mean - k * m.sigma : m.mean + k * m.sigma;
        const idx = m.values.findIndex((v) => (m.down ? v < limit : v > limit));
        console.log(name + ' crosses ' + limit + ' at minute ' + idx);
      }`,
    hints: ['Compute each band edge first: mean plus or minus 3 sigma.'],
    explanation: 'API p99 crosses 260 at minute 3, database CPU crosses 47 at minute 1, and the cache hit rate drops below 92 at minute 3. The database moved first, two minutes before the latency users feel, so the investigation starts there.',
  }),
  parsonsEx({
    slug: 'parsons-first-mover',
    title: 'The first metric out of its band',
    prompt: 'Arrange the lines into `firstMover(series, baselines, k)`, returning `{ metric, minute }` for the metric that rose above `mean + k * sigma` earliest (the first one found wins ties), or `null`.',
    lines: [
      'function firstMover(series, baselines, k) {',
      '  let best = null;',
      '  for (const metric of Object.keys(series)) {',
      '    const b = baselines[metric];',
      '    const limit = b.mean + k * b.sigma;',
      '    const idx = series[metric].findIndex((v) => v > limit);',
      '    if (idx >= 0 && (!best || idx < best.minute)) best = { metric, minute: idx };',
      '  }',
      '  return best;',
      '}',
    ],
    distractors: ['    const idx = series[metric].findIndex((v) => v > b.mean);'],
    hints: ['Each line inside the loop uses the one before it.'],
    explanation: 'The baseline gives the band edge, the band edge decides the first crossing, and the crossing competes with the best so far. The distractor compares against the mean itself, so ordinary noise above average counts as a deviation and every metric "moves" at minute 0.',
  }),
  spotEx({
    slug: 'spot-old-deploy',
    title: 'Rolling back a deploy from yesterday',
    prompt: 'During a 3am incident, `mitigationFor` tells the on-call to roll back a deploy that went out 20 hours ago, and they waste 30 minutes on it while the disk fills. Click the buggy line.',
    code: code`
      function mitigationFor(s) {
        if (s.recentDeploy && s.errorRatePct >= 2) return 'roll back ' + s.recentDeploy.version;
        if (s.diskEtaHours !== null && s.diskEtaHours <= 2) return 'extend the volume';
        if (s.trafficVsNormal >= 3) return 'shed load';
        return 'keep investigating';
      }`,
    bugLines: [2],
    hints: ['What makes a deploy "recent"?'],
    explanation: 'Line 2 treats any deploy as a suspect, however old. The rule needs `s.recentDeploy.minutesAgo <= 60`: a deploy from yesterday is unlikely to cause a problem that started tonight, so the rule should fall through to the disk check.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-signal-meaning',
    title: 'Signal to what it suggests',
    prompt: 'Match each 3am observation with the most likely explanation to test first.',
    pairs: [
      ['Errors start minutes after a deploy', 'The deploy; roll it back'],
      ['Database CPU rises before API latency', 'Database work, such as a query or migration'],
      ['Replica lag grows after write latency rises', 'Writes are slowing replication'],
      ['Traffic is 4x normal from a few clients', 'A client loop or abuse; rate limit'],
      ['Orders drop but every request returns 200', 'A silent front-end or payment failure'],
    ],
    hints: ['Time order and shape point to the cause.'],
    explanation: 'Each observation suggests a first hypothesis to test, not a conclusion. The time order of signals (database before latency, writes before lag) is what separates causes from consequences.',
    skills: ['debugging'],
  }),
  quiz({
    slug: 'quiz-senior-three-am',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "It\'s 3am, checkout is slow, and a deploy went out 20 minutes ago. Debug it with me." Which answer is the strongest senior answer?',
    options: [
      'Roll back the deploy now and post an update. If latency stays high, find the first metric that left its band, check other recent changes like migrations, and state each next action with the evidence behind it.',
      'Page the whole team, start a war room with every service owner, freeze all deploys company-wide for a week, and begin a full architecture review of checkout before touching anything in production tonight.',
      'Open the logs and the traces for checkout and look for errors, then read the diff of the deploy to see what changed. Once I find the bug in the code, I fix it, test it locally and deploy the fix to production right away.',
      'Add more checkout servers, since latency usually means the service is overloaded, and then watch the dashboard to see whether the extra capacity makes the latency go back down to its normal level again within ten minutes.',
    ],
    answer: 0,
    hints: ['Mitigate first, then a structured search.'],
    explanation: 'The first answer mitigates immediately, keeps going if the obvious suspect is innocent, and works from evidence in time order. Reading the diff first is a common mid answer that leaves users failing meanwhile. Adding servers guesses at the bottleneck. A company-wide war room and freeze is an over-reaction that slows the fix.',
  }),
  writtenEx({
    slug: 'written-debug-live',
    title: 'Mock answer: debug it with me',
    difficulty: 2,
    prompt:
      '**Interviewer:** "It\'s 3am. Your appointment-booking API p99 went from 250 ms to 4 s. Error rate is 1%. No deploys today. The database disk is at 91% and growing. Talk me through the first 20 minutes."\n\n' +
      'Write it as you would say it (8-12 sentences), with an action and its evidence at each step.',
    starter: 'Minute 0-5:\n\nMinute 5-10:\n\nMinute 10-20:\n\nCommunication:\n',
    solution:
      'First I acknowledge the page, open an incident channel and post the symptom: p99 at 4 seconds, 1% errors, investigating. With no deploys today, a rollback is not my first move, so I look for the first signal that moved. The disk at 91% and growing has a clock, so I fit its growth over the last few hours: if it is growing 2% an hour, I have about 4 hours, which is urgent but not the first thing that will hurt. Then I check which metric left its normal band first. Say database write latency rose before API p99: that points at the database, and the disk could be part of it, for example a job writing a huge temporary table or logs. I check the database\'s top queries and active sessions; if a nightly report or a vacuum is running heavy I/O, I pause or kill it, which is a reversible mitigation, and I watch p99. If p99 recovers, that buys time to deal with the disk: clean up old WAL or log files, or extend the volume. I post an update every 15 minutes with what I tried and what I saw. Once things are stable I write down the timeline, so the follow-up can ask why a nightly job was allowed to compete with production traffic and why the disk alert only fired at 91%.',
    rubric: rubric([
      ['mid-communicate', 'Mid bar: opens an incident channel and posts updates on a schedule.'],
      ['mid-evidence', 'Mid bar: each action comes with the observation that justifies it.'],
      ['mid-disk-clock', 'Mid bar: estimates how long until the disk is full and uses it for urgency.'],
      ['mid-mitigate', 'Mid bar: applies a reversible mitigation before chasing root cause.'],
      ['senior-first-mover', 'Senior bar: uses which signal moved first to decide where to look.'],
      ['senior-follow-up', 'Senior bar: names the follow-up questions for the postmortem (why the job ran, why the alert was late).'],
    ]),
    hints: ['No deploy: what is the next fastest lead?'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The interviewer is grading the process: calm structure, evidence and communication.',
    skills: ['observability', 'debugging'],
    reviewOf: ref(M, 'three-am', 'written-rollback-did-not-help'),
  }),
  writtenEx({
    slug: 'written-rollback-did-not-help',
    title: 'Senior follow-up: the rollback did not help',
    prompt:
      '**Interviewer:** "Checkout p99 is 2.4 s. You rolled back the deploy from 18 minutes ago; nothing changed. Database CPU is at 95% and it started rising 3 minutes before latency did. Replica lag is 2 minutes and growing. A migration adding an index to the orders table started 35 minutes ago. Support says customers do not see their orders after paying. What now, in order, and what do you tell the business?"\n\n' +
      'Write the answer (10-14 sentences).',
    starter: 'Reassess:\n\nActions in order (with evidence):\n\nCustomer impact:\n\nWhat I tell the business:\n\nAfterwards:\n',
    solution:
      'The rollback did not help and database CPU moved first, so the deploy was a coincidence and the database is the place to look. The other change in the window is the index migration started 35 minutes ago, and an index build on a large table is exactly the kind of work that saturates CPU and I/O and slows writes. So my next action is to pause or cancel the index build, citing database CPU rising 3 minutes before latency and the migration\'s start time. Slower writes also explain the replica lag, and the lag explains the support reports: customers are redirected to their order page, which reads from a replica two minutes behind, so the new order is missing. Until the lag recovers I route order reads after checkout to the primary, accepting a bit more primary load because cancelling the build frees far more than that. I would also confirm payments are not being retried by confused customers: if the duplicate-charge protection is the order-scoped idempotency key, double clicks are safe, but I would check the payment dashboard for a spike. To the business I say: checkout is slow and some customers do not see their order right away; no orders or payments are lost; we have identified a database maintenance task as the cause and are stopping it; next update in 15 minutes. Once CPU drops and lag returns to seconds, I move reads back and watch p99 return to normal. Afterwards, the postmortem covers why an index build ran at peak without throttling or a CPU guard, why "my order is missing" depends on replica freshness, and the alerting gap: we should have been paged on replica lag before support heard from customers. The index migration is rescheduled off-peak with a concurrency limit and an automatic abort if CPU passes 80%.',
    rubric: rubric([
      ['mid-reassess', 'Mid bar: treats the failed rollback as evidence and moves on to the next hypothesis.'],
      ['mid-migration', 'Mid bar: connects the migration to database CPU using the time order of signals.'],
      ['mid-stale-reads', 'Mid bar: explains the missing orders by replica lag and routes those reads to the primary.'],
      ['senior-impact-statement', 'Senior bar: gives the business a clear statement of impact, what is not lost, and the next update time.'],
      ['senior-duplicate-risk', 'Senior bar: checks a secondary risk (duplicate payments from confused customers) without being asked.'],
      ['senior-systemic', 'Senior bar: names systemic fixes (throttled migrations with abort, lag alerts) rather than only this incident.'],
    ]),
    hints: ['If the deploy is innocent, what else changed?', 'Why would a paid order be invisible?'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior signals are updating the hypothesis when evidence contradicts it, connecting every symptom to one cause, and communicating impact in business terms.',
    skills: ['senior-signals', 'debugging'],
  }),
  branchEx({
    slug: 'branch-checkout-3am',
    title: 'Debug it live: checkout at 3am',
    tier: 'core',
    prompt: 'It is 03:10. **Checkout p99 is 2,400 ms** (normally 300 ms) and the error rate is 3.5%. You are on call. Choose each next move.',
    steps: [
      { text: 'p99 started climbing at 02:52. Recent changes: `checkout-v42` deployed at 02:50, and an index migration on `orders` started at 02:35.', options: [
        { text: 'Roll back checkout-v42, the change closest to the symptom', correct: true, result: 'The error rate falls to 0.4%, but p99 stays near 2,000 ms: something else is still wrong.' },
        { text: 'Read the v42 diff line by line to find the bug', result: 'Twenty minutes pass while 3.5% of checkouts keep failing.' },
        { text: 'Add four checkout servers', result: 'p99 does not move: the servers are waiting on the database, not short of CPU.' }] },
      { text: 'After the rollback, p99 is still 2,000 ms. Against their normal bands: db CPU left its band at minute 3, checkout p99 and success rate at minute 4, replica lag at minute 5.', options: [
        { text: 'Investigate replica lag, the biggest jump', result: 'Lag is a consequence: the primary is too busy to ship its changes. Back to the first mover.' },
        { text: 'Investigate db CPU, the first signal to move', correct: true, result: 'The top queries show the index migration scanning `orders` and holding the primary at 95% CPU.' },
        { text: 'Roll back the previous release as well', result: 'Nothing changes, and a working release is gone.' }] },
      { text: 'The index migration is scanning the orders table on the primary.', options: [
        { text: 'Fail over to a replica', result: 'The replica lags 120 s, so checkout starts showing missing orders.' },
        { text: 'Raise the statement timeout so slow queries can finish', result: 'Queries wait longer and p99 gets worse.' },
        { text: 'Pause the migration and reschedule it as a concurrent build off-peak', correct: true, result: 'db CPU drops to 45% and p99 is back to 320 ms within two minutes.' }] },
    ],
    resolution: 'Rolled back v42 (it raised the errors), paused the index migration (it caused the latency), and posted both actions with their evidence. Follow-ups: build indexes concurrently, and alert on primary CPU while a migration runs.',
    hints: ['Mitigate first, then follow the first signal that moved.'],
    explanation: 'Two changes overlapped: the deploy explained the errors, the migration explained the latency. Mitigating the most recent change first, then following the first metric to leave its band rather than the loudest one, separates them.',
    skills: ['debugging', 'observability'],
  }),
  writtenEx({
    slug: 'explain-mitigate-first',
    title: 'Explain it back: mitigate, then find the first mover',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: it is 3am and checkout is slow. What is your first move, and how do you find the cause afterwards?',
    solution: 'I mitigate first, rolling back the most recent change or shedding load, because users are hurting while I read code. Then I find the first metric that left its normal band and treat later movers as consequences, checking each recent change and stating every action with its evidence.',
    rubric: rubric([
      ['why', 'Gives the why: users are hurting while you investigate, so mitigation comes first.'],
      ['first-mover', 'Follows the first metric to leave its band; later movers are consequences.'],
      ['evidence', 'States each action with its evidence and checks every recent change.'],
    ]),
    hints: ['Users first, then the timeline.'],
    explanation: 'Mitigation and diagnosis are different jobs; doing them in that order, out loud, is the senior signal in a live-debugging follow-up.',
    skills: ['debugging'],
  }),
  fnEx({
    slug: 'triage',
    title: 'Challenge: an ordered triage plan with evidence',
    difficulty: 3,
    prompt:
      'Export `triage(s)` returning an ordered list of `{ action, evidence }` (evidence is an array of strings). `s` is `{ symptom, changes, errorRatePct, trafficVsNormal, diskEtaHours, replicaLagSec, firstDeviation }`; `changes` is `[{ kind, name, minutesAgo }]` and `firstDeviation` is `{ metric, minute }` or null. Add, in this order:\n\n' +
      '1. For each change with `minutesAgo <= 60`, most recent first (ties by name): action `\'pause migration <name>\'` if `kind` is `\'migration\'`, else `\'roll back <name>\'`; evidence `[\'<kind> <name> <minutesAgo> min ago\', \'error rate <errorRatePct>%\']`.\n' +
      '2. If `trafficVsNormal >= 2`: `\'shed load\'`, `[\'traffic <x>x normal\']`.\n' +
      '3. If `diskEtaHours` is not null and `<= 4`: `\'extend disk\'`, `[\'disk full in <h> h\']`.\n' +
      '4. If `replicaLagSec >= 30`: `\'route reads away from lagging replicas\'`, `[\'replica lag <s> s\']`.\n' +
      '5. If `firstDeviation`: `\'investigate <metric>\'`, `[\'first deviation at minute <minute>\']`.\n' +
      '6. If nothing was added: `\'gather more signals\'` with evidence `[symptom]`.\n\n' +
      'Numbers are concatenated as JavaScript prints them (`3.5`, `1.1`).',
    fn: 'triage',
    cases: [
      [SNAPSHOT],
      [{ ...SNAPSHOT, changes: [], replicaLagSec: 2, firstDeviation: null }],
      [{ ...SNAPSHOT, changes: [{ kind: 'config', name: 'b-flag', minutesAgo: 5 }, { kind: 'deploy', name: 'a-api', minutesAgo: 5 }], trafficVsNormal: 2.5, diskEtaHours: 3.2 }],
      [{ ...SNAPSHOT, changes: [{ kind: 'deploy', name: 'old', minutesAgo: 61 }], diskEtaHours: 4.5 }],
      [{ ...SNAPSHOT, changes: [], trafficVsNormal: 2, diskEtaHours: 4, replicaLagSec: 30, firstDeviation: null }],
    ].map((args) => ({ args, expect: triage(...args) })),
    starter: S('triage(s)'),
    solution: sol([triage]),
    hints: [
      'Filter and sort the changes first; each one becomes its own action.',
      'Build each evidence string by concatenation.',
      'The fallback action applies only when the list is still empty at the end.',
    ],
    explanation: 'The output is the triage you would narrate: "roll back v42 (deploy 18 minutes ago, errors at 3.5%), pause the index migration (35 minutes ago), route reads away from replicas (lag 120 s), then investigate database CPU (the first metric to move)". Every action carries its evidence, so the team can challenge it, and mitigations come before investigation. Course 45 finds a bad deploy from logs; this combines many signals into one ordered plan.',
    skills: ['observability', 'debugging'],
  }),
]);

export default module_(M, 'Operability: How You Know It Is Broken', [signals, threeAm]);
