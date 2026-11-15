// Systems view: engineering practice at scale. SLO math, incident timelines, and capacity reviews
// are computed from plain numbers you pass in; no real monitoring system is involved.
import { lesson, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { ref, rubric, testAuthoring } from './_shared.mjs';

const SD = 'system-design';

export default lesson('systems-view', 'Systems view: engineering practice at scale', `
## Operating a system means doing arithmetic about it

> **Pairs with:** everything before it. This lesson takes the incident reports, reviews, and migrations from earlier in
> this course and adds the numbers that real operations teams attach to them.

In the **Incident investigations** lesson you separated evidence from hypotheses. In **PR reviews** you named severity.
At scale, both need a shared yardstick, or every outage becomes an argument about how bad it was. That yardstick is the
**service level** vocabulary:

- **SLI** (indicator): a measured ratio, such as "good requests / all requests", where *good* means status < 500 and latency under 300 ms.
- **SLO** (objective): the target for that SLI over a window, such as 99.9% over 30 days.
- **Error budget**: what the SLO allows to fail. \`(1 - SLO) x window\`. At 99.9% over 30 days that is 43.2 minutes of full outage, or 0.1% of requests.
- **Burn rate**: how fast you are spending the budget. A burn rate of 1 spends exactly the budget over the window; 10 spends it in a tenth of the time.

The budget turns judgment calls into policy: if the budget is healthy, ship features; if it is spent, freeze risky
releases and work on reliability. A **design doc** or **capacity review** applies the same arithmetic *before* launch:
expected peak QPS, per-instance throughput, headroom, and how long until the disk fills.

> **Honest label:** the "monitoring data" in these exercises is plain arrays of numbers and minute offsets you are given.
> The calculations are exactly the ones dashboards and alerting rules perform.

### Worked example: the cost of one incident

\`\`\`js
const windowMin = 30 * 24 * 60;          // 43,200 minutes in a 30-day window
const budget = (1 - 0.999) * windowMin;   // 43.2 minutes allowed
const outages = [[100, 120], [110, 135]]; // two overlapping alerts (minute offsets)
// merge overlaps first: [100, 135] is ONE outage of 35 minutes, not 20 + 25 = 45
const used = 35 / budget;                 // 0.81: this single incident spent 81% of the month's budget
\`\`\`

Line 3 is where most postmortems go wrong: two alerts that overlap are one outage, so you **merge intervals** before
summing. Line 4 is the sentence that belongs in the postmortem's impact section, because it tells the team what the
incident costs in the currency the whole organisation agreed on.

Availability also **composes**. A request that needs the API (99.95%) *and* the database (99.9%) can only succeed when
both do: 0.9995 x 0.999 is about 99.85%, worse than either. Two redundant replicas in **parallel**, each 99%, fail only
when both fail: 1 - 0.01 x 0.01 = 99.99%. This is why the read replicas and stateless instances from **Full-Stack CRUD
Patterns** matter: redundancy is the only way to be more available than your parts.

## Common mistakes

- Summing overlapping outage intervals, double counting the same downtime.
- Quoting "three nines" without the window (per day? per month?) or without saying what counts as a good request.
- Paging on any single bad minute instead of on burn rate over two windows (noisy alerts get ignored).
- Capacity plans sized for the average instead of the peak, with no headroom for losing an instance.
- Postmortems that list causes but no measurable prevention items with owners.
`, [
  quiz({
    slug: 'quiz-sli-vs-slo',
    title: 'SLI, SLO, or SLA?',
    skills: [SD, 'observability'],
    prompt: 'Which statement is an SLO?',
    options: [
      'The fraction of checkout requests in the last 5 minutes that returned < 500 within 300 ms',
      '99.9% of checkout requests over 30 days return < 500 within 300 ms',
      'If availability drops below 99.5% this month, customers get a 10% credit',
      'The checkout service runs on 6 instances',
    ],
    answer: 1,
    hints: ['An SLO is a target for a measured indicator over a window.'],
    explanation:
      'The first option is the SLI (the measurement). The second sets a target for it over a window, which is the SLO. The third is an SLA, a contract with consequences, usually looser than the internal SLO so the team has warning before it is breached.',
  }),
  quiz({
    slug: 'quiz-nines',
    title: 'How long is 99.9%?',
    skills: [SD, 'reliability'],
    prompt: 'A service has a 99.9% availability SLO over a 30-day window. About how much total downtime does the error budget allow?',
    options: ['About 4.3 minutes', 'About 43 minutes', 'About 7 hours', 'About 3 days'],
    answer: 1,
    hints: ['30 days x 24 hours x 60 minutes x 0.001.'],
    explanation:
      '43,200 minutes x 0.001 = 43.2 minutes. Each extra nine divides the budget by ten: 99.99% allows about 4.3 minutes a month, which is less than one slow rollback.',
  }),
  quiz({
    slug: 'quiz-burn-rate',
    title: 'What a burn rate means',
    skills: [SD, 'observability'],
    prompt: 'Over the last hour, 1% of requests failed. The SLO is 99.9% over 30 days. What is the burn rate, and what does it mean?',
    options: [
      '0.01: only a hundredth of the allowed errors is being spent, so the budget is safe',
      '1: exactly on budget',
      '10: at this rate the whole 30-day budget would be gone in 3 days',
      '99: the service is down',
    ],
    answer: 2,
    hints: ['Burn rate = observed error rate / allowed error rate.'],
    explanation:
      'The allowed error rate is 0.1%, so 1% is a burn rate of 10. Sustained, it spends a 30-day budget in 30 / 10 = 3 days. Alerting on burn rate rather than raw error count makes the alert threshold mean the same thing for every service.',
  }),
  quiz({
    slug: 'quiz-serial-availability',
    title: 'Dependencies in series',
    skills: [SD, 'reliability'],
    prompt: 'Every request needs the API (99.9%) AND the database (99.9%), which fail independently. What availability can the request path achieve at best?',
    options: ['99.9%', 'About 99.8%', '99.99%', '100%, because they back each other up'],
    answer: 1,
    hints: ['Both must be up: multiply.'],
    explanation:
      '0.999 x 0.999 = 0.998001, about 99.8%. Serial dependencies multiply, so each hard dependency lowers the ceiling. Only redundancy (parallel paths) raises it, which is why design docs list every hard dependency and its SLO.',
  }),
  outputEx({
    slug: 'output-error-budgets',
    title: 'Predict the output: error budgets for several SLOs',
    skills: [SD, 'reliability'],
    code: code`
      const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
      const windowMin = 30 * 24 * 60;
      for (const slo of [0.99, 0.999, 0.9995, 0.9999]) {
        console.log(slo, round((1 - slo) * windowMin, 2) + ' min');
      }
    `,
    hints: ['The window is 43,200 minutes; multiply by 1 - slo.'],
    explanation:
      '432, 43.2, 21.6, and 4.32 minutes. Rounding hides floating-point noise such as 43.200000000000045. Seeing the minutes next to each target is the fastest way to decide whether an SLO is realistic for a team that deploys daily.',
  }),
  outputEx({
    slug: 'output-merge-outages',
    title: 'Predict the output: overlapping alerts',
    skills: [SD, 'observability'],
    code: code`
      const alerts = [[50, 60], [10, 30], [25, 40], [60, 65]];
      const sorted = [...alerts].sort((a, b) => a[0] - b[0]);
      const merged = [];
      for (const [s, e] of sorted) {
        const last = merged[merged.length - 1];
        if (last && s <= last[1]) last[1] = Math.max(last[1], e);
        else merged.push([s, e]);
      }
      const naive = alerts.reduce((n, [s, e]) => n + (e - s), 0);
      const real = merged.reduce((n, [s, e]) => n + (e - s), 0);
      console.log(JSON.stringify(merged), 'naive', naive, 'real', real);
    `,
    hints: ['Sort by start, then extend the last interval while the next one starts before it ends (touching counts).'],
    explanation:
      '[10,30] and [25,40] overlap into [10,40]; [50,60] and [60,65] touch and merge into [50,65]. Real downtime is 30 + 15 = 45 minutes, while naive summing reports 50. On a 43.2-minute budget that difference decides whether the SLO was breached.',
  }),
  fnEx({
    slug: 'error-budget-minutes',
    title: 'Error budget in minutes',
    skills: [SD, 'reliability'],
    prompt: code`
      Export \`errorBudgetMinutes(slo, days)\`: the minutes of full outage allowed by an availability SLO over a window of \`days\`.
      Compute \`(1 - slo) * days * 24 * 60\` and round to 2 decimals with \`Math.round(x * 100) / 100\`.
    `,
    fn: 'errorBudgetMinutes',
    cases: [
      { args: [0.999, 30], expect: 43.2 },
      { args: [0.99, 7], expect: 100.8 },
      { args: [0.9999, 30], expect: 4.32 },
      { args: [0.995, 1], expect: 7.2 },
      { args: [1, 30], expect: 0 },
    ],
    starter: code`
      export function errorBudgetMinutes(slo, days) {
        // your code here
      }
    `,
    solution: code`
      export function errorBudgetMinutes(slo, days) {
        return Math.round((1 - slo) * days * 24 * 60 * 100) / 100;
      }
    `,
    hints: ['A day has 1,440 minutes.', 'Round at the end to remove floating-point noise.'],
    explanation:
      'The budget is the SLO restated as a quantity a team can spend. Rounding matters because `1 - 0.999` is not exactly 0.001 in floating point; reports should never show 43.200000000000045 minutes.',
  }),
  fnEx({
    slug: 'request-sli',
    title: 'Compute a request-based SLI',
    skills: [SD, 'observability'],
    prompt: code`
      Export \`requestSli(requests, maxLatencyMs)\`. Each request is \`{ status, ms }\`. A request is **good** when
      \`status < 500\` AND \`ms <= maxLatencyMs\` (a 404 is the client's problem; a slow 200 still hurts users).
      Return \`{ good, total, sli }\` where \`sli = good / total\` rounded to 4 decimals (\`Math.round(x * 10000) / 10000\`), and \`sli = 1\` when there are no requests.
    `,
    fn: 'requestSli',
    cases: [
      { args: [[{ status: 200, ms: 100 }, { status: 503, ms: 20 }, { status: 404, ms: 50 }, { status: 200, ms: 900 }], 300], expect: { good: 2, total: 4, sli: 0.5 } },
      { args: [[{ status: 200, ms: 300 }, { status: 201, ms: 10 }, { status: 500, ms: 10 }], 300], expect: { good: 2, total: 3, sli: 0.6667 } },
      { args: [[], 300], expect: { good: 0, total: 0, sli: 1 } },
      { args: [[{ status: 499, ms: 1 }], 1], expect: { good: 1, total: 1, sli: 1 } },
    ],
    starter: code`
      export function requestSli(requests, maxLatencyMs) {
        // your code here
      }
    `,
    solution: code`
      export function requestSli(requests, maxLatencyMs) {
        const total = requests.length;
        const good = requests.filter((r) => r.status < 500 && r.ms <= maxLatencyMs).length;
        const sli = total === 0 ? 1 : Math.round((good / total) * 10000) / 10000;
        return { good, total, sli };
      }
    `,
    hints: ['Good needs both conditions.', 'Guard the empty window before dividing.'],
    explanation:
      'The definition of "good" is the most important decision in an SLO, and it belongs in the design doc. Counting slow successes as bad keeps the SLI honest about what users feel; counting 4xx as good keeps client mistakes from consuming the service\'s budget.',
  }),
  fnEx({
    slug: 'burn-rate',
    title: 'Burn rate from an error fraction',
    skills: [SD, 'observability'],
    prompt: code`
      Export \`burnRate(errorFraction, slo)\` = \`errorFraction / (1 - slo)\`, rounded to 2 decimals (\`Math.round(x * 100) / 100\`).
      A burn rate of 1 spends exactly the budget over the window; 10 spends it ten times faster.
    `,
    fn: 'burnRate',
    cases: [
      { args: [0.01, 0.999], expect: 10 },
      { args: [0.001, 0.999], expect: 1 },
      { args: [0.0144, 0.999], expect: 14.4 },
      { args: [0, 0.99], expect: 0 },
      { args: [0.05, 0.99], expect: 5 },
    ],
    starter: code`
      export function burnRate(errorFraction, slo) {
        // your code here
      }
    `,
    solution: code`
      const round2 = (x) => Math.round(x * 100) / 100;
      export function burnRate(errorFraction, slo) {
        return round2(errorFraction / (1 - slo));
      }
    `,
    hints: ['Allowed error rate is 1 - slo.', 'Divide, then round to remove floating-point noise.'],
    explanation:
      'Burn rate normalises error rates across services with different SLOs. A rate of 14.4 sustained for one hour spends 2% of a 30-day budget, which is why it is a common paging threshold.',
  }),
  fnEx({
    slug: 'alert-decision',
    title: 'Multi-window burn-rate alerting',
    skills: [SD, 'observability'],
    prompt: code`
      Page humans only for fast, sustained burns. Export \`alertDecision(errors, slo)\` where \`errors\` holds error fractions
      measured over four windows: \`{ h1, m5, h6, m30 }\` (1 hour, 5 minutes, 6 hours, 30 minutes). Burn rate = fraction / (1 - slo).
      - \`'page'\` if BOTH the 1-hour and 5-minute burn rates are >= 14.4
      - otherwise \`'ticket'\` if BOTH the 6-hour and 30-minute burn rates are >= 6
      - otherwise \`'none'\`
      Compare unrounded burn rates; to avoid floating-point surprises, compare \`fraction >= threshold * (1 - slo) - 1e-12\`.
    `,
    fn: 'alertDecision',
    cases: [
      { args: [{ h1: 0.02, m5: 0.03, h6: 0.01, m30: 0.02 }, 0.999], expect: 'page' },
      { args: [{ h1: 0.02, m5: 0.001, h6: 0.01, m30: 0.02 }, 0.999], expect: 'ticket' },
      { args: [{ h1: 0.0144, m5: 0.0144, h6: 0, m30: 0 }, 0.999], expect: 'page' },
      { args: [{ h1: 0.001, m5: 0.5, h6: 0.006, m30: 0.001 }, 0.999], expect: 'none' },
      { args: [{ h1: 0.01, m5: 0.01, h6: 0.006, m30: 0.0061 }, 0.999], expect: 'ticket' },
    ],
    starter: code`
      export function alertDecision({ h1, m5, h6, m30 }, slo) {
        // your code here
        return 'none';
      }
    `,
    solution: code`
      export function alertDecision({ h1, m5, h6, m30 }, slo) {
        const over = (fraction, threshold) => fraction >= threshold * (1 - slo) - 1e-12;
        if (over(h1, 14.4) && over(m5, 14.4)) return 'page';
        if (over(h6, 6) && over(m30, 6)) return 'ticket';
        return 'none';
      }
    `,
    hints: ['Write a helper `over(fraction, threshold)`.', 'The long window proves it is sustained; the short window proves it is still happening.'],
    explanation:
      'Requiring both a long and a short window filters out brief blips (long window not high) and alerts that keep firing after recovery (short window back to normal). This is how mature teams keep pages rare enough that people still respond to them.',
  }),
  fnEx({
    slug: 'merge-outages',
    title: 'Merge overlapping outage intervals',
    skills: [SD, 'observability'],
    prompt: code`
      Alerts from different monitors overlap. Export \`mergeOutages(intervals)\`: \`intervals\` is an array of \`[start, end]\`
      minute offsets in any order. Return the merged intervals sorted by start; intervals that overlap OR touch (\`next.start <= current.end\`) merge.
      Do not mutate the input.
    `,
    fn: 'mergeOutages',
    cases: [
      { args: [[[50, 60], [10, 30], [25, 40], [60, 65]]], expect: [[10, 40], [50, 65]] },
      { args: [[[0, 100], [10, 20]]], expect: [[0, 100]] },
      { args: [[[5, 6], [1, 2]]], expect: [[1, 2], [5, 6]] },
      { args: [[]], expect: [] },
    ],
    starter: code`
      export function mergeOutages(intervals) {
        // your code here
        return intervals;
      }
    `,
    solution: code`
      export function mergeOutages(intervals) {
        const sorted = intervals.map(([s, e]) => [s, e]).sort((a, b) => a[0] - b[0]);
        const out = [];
        for (const [s, e] of sorted) {
          const last = out[out.length - 1];
          if (last && s <= last[1]) last[1] = Math.max(last[1], e);
          else out.push([s, e]);
        }
        return out;
      }
    `,
    hints: ['Copy each pair before sorting so the caller\'s arrays stay untouched.', 'Extend the last merged interval with Math.max, since a contained interval must not shrink it.'],
    explanation:
      'Interval merging is the step that turns a pile of alerts into a defensible downtime number. The `Math.max` handles fully contained intervals such as [10, 20] inside [0, 100].',
  }),
  fnEx({
    slug: 'composite-availability',
    title: 'Availability of a dependency graph',
    skills: [SD, 'reliability'],
    prompt: code`
      Export \`availability(node)\` where a node is a number (a component's availability, e.g. 0.999),
      \`{ serial: [nodes] }\` (all must be up: multiply), or \`{ parallel: [nodes] }\` (redundant: up if ANY is up, \`1 - product of (1 - a)\`).
      Nodes nest. Round the final result to 6 decimals with \`Math.round(x * 1e6) / 1e6\` (round only once, at the top level).
    `,
    fn: 'availability',
    cases: [
      { args: [0.999], expect: 0.999 },
      { args: [{ serial: [0.999, 0.999] }], expect: 0.998001 },
      { args: [{ parallel: [0.99, 0.99] }], expect: 0.9999 },
      { args: [{ serial: [0.9995, { parallel: [0.99, 0.99] }, 0.999] }], expect: 0.998401 },
      { args: [{ serial: [] }], expect: 1 },
    ],
    starter: code`
      export function availability(node) {
        // your code here
      }
    `,
    solution: code`
      function raw(node) {
        if (typeof node === 'number') return node;
        if (node.serial) return node.serial.reduce((p, n) => p * raw(n), 1);
        return 1 - node.parallel.reduce((p, n) => p * (1 - raw(n)), 1);
      }
      export function availability(node) {
        return Math.round(raw(node) * 1e6) / 1e6;
      }
    `,
    hints: ['Write an unrounded recursive helper, then round once in the exported function.', 'Parallel: multiply the failure probabilities, then subtract from 1.'],
    explanation:
      'This recursive evaluation is how a design doc justifies its availability target: hard dependencies multiply down, redundancy multiplies failure probabilities down. It also shows why rounding belongs only at the edge, since rounding inside the recursion accumulates error.',
  }),
  fnEx({
    slug: 'capacity-plan',
    title: 'Capacity review: how many instances?',
    skills: [SD, 'capacity-estimation'],
    prompt: code`
      Export \`instancesNeeded({ peakQps, perInstanceQps, headroomPct, spares })\`:
      enough instances to serve \`peakQps\` increased by \`headroomPct\` percent, plus \`spares\` (N+1 so losing an instance does not overload the rest).
      Use integer arithmetic to avoid floating-point surprises: \`Math.ceil(peakQps * (100 + headroomPct) / (100 * perInstanceQps)) + spares\`.
    `,
    fn: 'instancesNeeded',
    cases: [
      { args: [{ peakQps: 1000, perInstanceQps: 250, headroomPct: 0, spares: 0 }], expect: 4 },
      { args: [{ peakQps: 1000, perInstanceQps: 250, headroomPct: 30, spares: 1 }], expect: 7 },
      { args: [{ peakQps: 1200, perInstanceQps: 400, headroomPct: 50, spares: 1 }], expect: 6 },
      { args: [{ peakQps: 1, perInstanceQps: 500, headroomPct: 100, spares: 2 }], expect: 3 },
    ],
    starter: code`
      export function instancesNeeded({ peakQps, perInstanceQps, headroomPct, spares }) {
        // your code here
      }
    `,
    solution: code`
      export function instancesNeeded({ peakQps, perInstanceQps, headroomPct, spares }) {
        return Math.ceil((peakQps * (100 + headroomPct)) / (100 * perInstanceQps)) + spares;
      }
    `,
    hints: ['Scale the peak by (100 + headroomPct) / 100 before dividing by per-instance throughput.', 'Round UP: half an instance is a whole instance.'],
    explanation:
      'Sizing for the peak plus headroom plus a spare is the core of a capacity review. Average load hides the moment that matters, and N+1 means a single instance failure (or a rolling deploy) does not push the rest past their limit.',
  }),
  fnEx({
    slug: 'days-until-full',
    title: 'Capacity review: when does the disk fill?',
    skills: [SD, 'capacity-estimation'],
    prompt: code`
      Export \`daysUntilFull(capacityGb, usedGb, dailyGrowthGb, alertAtPct)\`. Return \`{ full, alert }\`:
      - \`full\`: whole days until used storage reaches capacity: \`Math.floor((capacityGb - usedGb) / dailyGrowthGb)\`
      - \`alert\`: whole days until usage reaches \`alertAtPct\` percent of capacity, same formula with the threshold \`capacityGb * alertAtPct / 100\`; 0 if already past it
      - when \`dailyGrowthGb <= 0\`, both are \`null\` (never fills at this rate)
    `,
    fn: 'daysUntilFull',
    cases: [
      { args: [1000, 400, 10, 80], expect: { full: 60, alert: 40 } },
      { args: [500, 450, 20, 80], expect: { full: 2, alert: 0 } },
      { args: [100, 10, 0, 90], expect: { full: null, alert: null } },
      { args: [2000, 100, 7, 50], expect: { full: 271, alert: 128 } },
    ],
    starter: code`
      export function daysUntilFull(capacityGb, usedGb, dailyGrowthGb, alertAtPct) {
        // your code here
      }
    `,
    solution: code`
      export function daysUntilFull(capacityGb, usedGb, dailyGrowthGb, alertAtPct) {
        if (dailyGrowthGb <= 0) return { full: null, alert: null };
        const days = (limit) => Math.max(0, Math.floor((limit - usedGb) / dailyGrowthGb));
        return { full: days(capacityGb), alert: days((capacityGb * alertAtPct) / 100) };
      }
    `,
    hints: ['Write one helper for "days until usage reaches a limit".', 'Clamp at 0 for a threshold already passed.'],
    explanation:
      'A capacity review answers "when do we need to act?", not just "are we fine today?". The alert threshold gives the team lead time (for example, to add a partition or archive old rows) before the disk-full incident.',
  }),
  fnEx({
    slug: 'incident-timeline',
    title: 'Postmortem timeline metrics',
    skills: [SD, 'observability'],
    prompt: code`
      Export \`timelineMetrics(events)\`. Events are \`{ at: 'HH:MM', type }\` in ANY order (same day), with exactly one each of
      types \`'start'\`, \`'detected'\`, \`'mitigated'\`, \`'resolved'\`, plus any number of \`'note'\` events to ignore.
      Return minutes measured from \`start\`: \`{ toDetect, toMitigate, toResolve }\`, and \`userImpactMin\` = minutes from start to mitigated.
    `,
    fn: 'timelineMetrics',
    cases: [
      {
        args: [[{ at: '10:20', type: 'mitigated' }, { at: '10:00', type: 'start' }, { at: '10:07', type: 'detected' }, { at: '11:45', type: 'resolved' }, { at: '10:10', type: 'note' }]],
        expect: { toDetect: 7, toMitigate: 20, toResolve: 105, userImpactMin: 20 },
      },
      {
        args: [[{ at: '23:10', type: 'start' }, { at: '23:59', type: 'resolved' }, { at: '23:15', type: 'detected' }, { at: '23:30', type: 'mitigated' }]],
        expect: { toDetect: 5, toMitigate: 20, toResolve: 49, userImpactMin: 20 },
      },
      {
        args: [[{ at: '09:05', type: 'detected' }, { at: '09:05', type: 'start' }, { at: '09:05', type: 'mitigated' }, { at: '09:06', type: 'resolved' }]],
        expect: { toDetect: 0, toMitigate: 0, toResolve: 1, userImpactMin: 0 },
      },
    ],
    starter: code`
      export function timelineMetrics(events) {
        // your code here
      }
    `,
    solution: code`
      export function timelineMetrics(events) {
        const minutes = (hhmm) => {
          const [h, m] = hhmm.split(':').map(Number);
          return h * 60 + m;
        };
        const at = {};
        for (const e of events) if (e.type !== 'note') at[e.type] = minutes(e.at);
        const toMitigate = at.mitigated - at.start;
        return { toDetect: at.detected - at.start, toMitigate, toResolve: at.resolved - at.start, userImpactMin: toMitigate };
      }
    `,
    hints: ['Convert HH:MM to minutes since midnight.', 'Index the events by type, skipping notes, then subtract.'],
    explanation:
      'Time to detect, to mitigate, and to resolve are the numbers a postmortem tracks across incidents. A long time-to-detect points at observability work (better alerts); a long gap between mitigation and resolution is usually fine, because users stopped hurting at mitigation.',
  }),
  testAuthoring({
    slug: 'test-budget-remaining',
    title: 'Write tests for an error-budget calculator',
    skills: [SD, 'testing'],
    prompt: code`
      A dashboard shows how much error budget remains. The contract of \`remaining(slo, total, bad)\`:
      - allowed = (1 - slo) * total bad requests; the result is \`(allowed - bad) / allowed\`, a fraction of the budget left.
      - It may go NEGATIVE when the budget is overspent (the dashboard must show how badly); it must not clamp at 0.
      - With \`total === 0\` (no traffic yet) it returns 1.
      - Results are floating point, so compare with a tolerance (for example \`Math.abs(got - want) < 1e-9\`), not exact equality:
        two correct implementations may differ in the last bits.
    `,
    solution: code`
      import assert from 'node:assert/strict';

      export function verify(candidate) {
        const near = (got, want) => assert.ok(Math.abs(got - want) < 1e-9, 'expected ' + want + ', got ' + got);
        near(candidate(0.999, 100000, 0), 1);
        near(candidate(0.999, 100000, 50), 0.5);
        near(candidate(0.99, 1000, 10), 0);
        near(candidate(0.999, 100000, 300), -2);
        near(candidate(0.9, 50, 1), 0.8);
        assert.equal(candidate(0.999, 0, 0), 1);
      }
    `,
    candidates: [
      ['accepts a correct implementation', '(slo, total, bad) => { if (total === 0) return 1; const allowed = (1 - slo) * total; return (allowed - bad) / allowed; }', true],
      ['accepts an equivalent implementation with different rounding', '(slo, total, bad) => total === 0 ? 1 : 1 - bad / ((1 - slo) * total)', true],
      ['rejects clamping an overspent budget at zero', '(slo, total, bad) => { if (total === 0) return 1; const a = (1 - slo) * total; return Math.max(0, (a - bad) / a); }', false],
      ['rejects using slo instead of 1 - slo', '(slo, total, bad) => { if (total === 0) return 1; const a = slo * total; return (a - bad) / a; }', false],
      ['rejects NaN for an empty window', '(slo, total, bad) => { const a = (1 - slo) * total; return (a - bad) / a; }', false],
      ['rejects ignoring bad requests', '(slo, total, bad) => 1', false],
    ],
    hints: ['Include an overspent case so clamping is caught, and the empty window.', 'Compare with a tolerance; 1 - 0.999 is not exactly 0.001.'],
    explanation:
      'Budget numbers drive release decisions, so their calculator deserves real tests. The suite accepts two correct implementations that differ in floating-point details (which is why tolerance matters) and rejects the realistic defects: clamping, inverted SLO, and division by zero on a quiet day.',
  }),
  writtenEx({
    slug: 'postmortem-slo',
    title: 'Postmortem with SLO math: the cache stampede',
    format: 'incident',
    difficulty: 2,
    skills: [SD, 'reliability'],
    prompt: code`
      The product API has an SLO of 99.9% of requests good (status < 500 within 500 ms) over 30 days. It serves a steady 2,000 requests per second.
      Timeline (UTC):
      - 14:00 a deploy restarts all 8 instances at once; every in-process cache is empty
      - 14:01 database CPU 100%; p99 latency 4 s; 60% of requests are bad
      - 14:09 on-call paged (the alert waits for 5 minutes of errors above 5%)
      - 14:15 mitigation: traffic limited to 50% at the load balancer, so 50% of requests get 503 and the rest succeed
      - 14:25 caches warm; full traffic restored; error rate back to 0.05%
      Before this incident, the month had used 20% of its error budget.

      Write the postmortem: impact in requests and in budget, timeline metrics, contributing causes (technical and process),
      and prevention items with owners. Show your arithmetic.
    `,
    starter: 'Impact (requests and budget):\n\nTimeline metrics:\n\nContributing causes:\n\nPrevention items (owner, measurable):\n',
    solution: code`
      Budget: 30 days x 86,400 s x 2,000 rps = 5,184,000,000 requests; 0.1% = 5,184,000 bad requests allowed.
      Bad requests: 14:01-14:15 is 14 minutes at 60%: 840 s x 2,000 x 0.6 = 1,008,000. 14:15-14:25 is 10 minutes at 50%: 600 x 2,000 x 0.5 = 600,000.
      (14:00-14:01 is not stated as bad; mention the uncertainty.) Total about 1,608,000 bad requests, which is about 31% of the monthly budget,
      so the month has gone from 20% to about 51% used. Burn rate during the worst phase: 0.6 / 0.001 = 600.
      Timeline: time to detect 9 minutes (the alert needed 5 minutes above 5%), time to mitigate 15 minutes, resolved at 25 minutes.
      Causes: restarting all instances at once emptied every cache at the same moment, a cache stampede on the database; no request coalescing or
      cache warming; the deploy was not rolling; the alert was slow for a 600x burn rate; load shedding at 50% was a blunt but correct mitigation.
      Prevention: rolling deploys with at most 1 of 8 instances restarting at a time (owner: platform, measured by deploy config check);
      single-flight request coalescing on cache misses (owner: API team, load test showing one DB query per key on a cold start);
      a multi-window burn-rate page (14.4x over 1 h and 5 m) to cut detection under 2 minutes (owner: on-call lead);
      a pre-deploy check that blocks risky deploys while the budget is above 50% used (owner: release manager).
    `,
    rubric: rubric([
      ['budget-math', 'Computes the monthly allowance (about 5.18 million bad requests) and the incident\'s bad requests (about 1.6 million), and states the budget impact (about 31%, total about 51% used).'],
      ['timeline-metrics', 'Reports time to detect (9 min), time to mitigate (15 min), and resolution (25 min) from the start.'],
      ['stampede-cause', 'Identifies restarting all instances at once with cold caches as a cache stampede on the database.'],
      ['process-causes', 'Names process causes such as the non-rolling deploy and the slow alert, not only the technical trigger.'],
      ['prevention', 'Lists prevention items with owners and measurable checks (rolling deploys, request coalescing, burn-rate alerting, budget policy).'],
    ]),
    hints: ['Bad requests = seconds x requests per second x bad fraction, phase by phase.', 'Compare the total to 0.1% of a month of requests.'],
    explanation:
      'Putting the incident in budget terms ("this cost 31% of the month") makes its priority obvious without argument, and the timeline metrics show where to improve (detection took 9 of the 15 minutes). The best prevention items are measurable and owned, which turns a postmortem from a story into changes.',
  }),
  writtenEx({
    slug: 'review-design-doc',
    title: 'Design doc review: a CSV export feature',
    format: 'pr-review',
    difficulty: 2,
    skills: [SD, 'capacity-estimation'],
    prompt: code`
      A design doc proposes "Export all orders as CSV" for the admin dashboard of a multi-tenant SaaS:

      - Endpoint: \`GET /orders/export\` builds the whole CSV in memory and returns it in the HTTP response.
      - Largest tenant: 12 million orders, about 200 bytes per CSV row. Typical tenant: 50,000 orders.
      - Expected usage: "a few exports per day". No rate limit.
      - The query runs on the primary database: \`SELECT * FROM orders WHERE org_id = ?\`.
      - Success criteria: "exports work".

      Review the design doc as you would in a design review: missing estimates, risks at scale, and a revised design.
      Include at least one back-of-envelope calculation and propose measurable success criteria (an SLO for the feature).
    `,
    starter: 'Estimates:\n\nRisks:\n\nRevised design:\n\nSuccess criteria / SLO:\n',
    solution: code`
      Estimate: 12,000,000 rows x 200 B = 2.4 GB for the largest tenant. Building that in memory on an API instance will exhaust its heap and,
      while it runs, the full scan of 12 million rows on the primary competes with checkout writes. Even at 50 MB/s the download takes about 48 s,
      longer than typical load balancer timeouts, so the request fails and the admin retries, repeating the whole cost.
      Risks: no rate limit lets one tenant start many concurrent exports (noisy neighbour); primary load affects every tenant; no tenant check is
      mentioned on org_id (must come from the session, not a query parameter); SELECT * exports internal columns.
      Revised design: POST /exports creates an export job (idempotency key so retries do not start duplicates) and returns 202 with a job id;
      a background worker reads from a read replica in keyset-paginated batches, streams rows to object storage, and marks the job done;
      the UI polls the job and downloads a signed, expiring link. Limit to one running export per tenant and a few per day.
      Explicit column list; org_id from the authenticated session.
      Success criteria: 99% of exports for tenants under 1 million rows complete within 2 minutes; no increase in checkout p99 latency
      during exports; memory per worker stays under 256 MB, verified with a load test on a 12-million-row fixture.
    `,
    rubric: rubric([
      ['estimate', 'Computes the size of the largest export (about 2.4 GB) and explains what it does to memory, timeouts, or transfer time.'],
      ['primary-load', 'Flags the full scan on the primary competing with production writes and moves it to a replica or batched reads.'],
      ['async-job', 'Replaces the synchronous response with an asynchronous job, streamed or batched output, and a download link.'],
      ['limits-and-tenancy', 'Adds rate or concurrency limits per tenant and derives org_id from the authenticated session.'],
      ['success-criteria', 'Replaces "exports work" with a measurable SLO and a load test on a realistic large-tenant fixture.'],
    ]),
    hints: ['Multiply rows by bytes per row for the largest tenant.', 'What happens to a 48-second request behind a 30-second load balancer timeout?'],
    explanation:
      'A design review checks the design against numbers before the code exists, which is when changes are cheapest. The estimate alone (2.4 GB in one response) rules out the synchronous approach, and the revised design reuses familiar patterns: jobs and queues, read replicas, keyset pagination, idempotency keys, and per-tenant authorization.',
  }),
  fnEx({
    slug: 'request-slo-report',
    title: 'Monthly SLO report from daily request counts',
    skills: [SD, 'observability'],
    reviewOf: ref('systems-view', 'slo-report-challenge'),
    prompt: code`
      Export \`requestSloReport(days, slo)\`: \`days\` is an array of \`{ total, bad }\` request counts, one per day.
      Return \`{ availability, budgetUsed, breached, worstDay }\`:
      - \`availability\` = 1 - (sum bad / sum total), rounded to 5 decimals (\`Math.round(x * 1e5) / 1e5\`); 1 when there was no traffic
      - \`budgetUsed\` = sum bad / ((1 - slo) * sum total), rounded to 4 decimals; 0 when there was no traffic
      - \`breached\` = sum bad > (1 - slo) * sum total (compare unrounded)
      - \`worstDay\` = index of the day with the highest bad / total ratio (first on ties; skip days with total 0); \`null\` if none
    `,
    fn: 'requestSloReport',
    cases: [
      {
        args: [[{ total: 100000, bad: 20 }, { total: 100000, bad: 150 }, { total: 100000, bad: 30 }], 0.999],
        expect: { availability: 0.99933, budgetUsed: 0.6667, breached: false, worstDay: 1 },
      },
      {
        args: [[{ total: 1000, bad: 5 }, { total: 1000, bad: 0 }], 0.999],
        expect: { availability: 0.9975, budgetUsed: 2.5, breached: true, worstDay: 0 },
      },
      { args: [[{ total: 0, bad: 0 }], 0.99], expect: { availability: 1, budgetUsed: 0, breached: false, worstDay: null } },
      {
        args: [[{ total: 0, bad: 0 }, { total: 500, bad: 5 }, { total: 1000, bad: 10 }], 0.99],
        expect: { availability: 0.99, budgetUsed: 1, breached: false, worstDay: 1 },
      },
    ],
    starter: code`
      export function requestSloReport(days, slo) {
        // your code here
      }
    `,
    solution: code`
      export function requestSloReport(days, slo) {
        const total = days.reduce((n, d) => n + d.total, 0);
        const bad = days.reduce((n, d) => n + d.bad, 0);
        let worstDay = null;
        let worst = -1;
        days.forEach((d, i) => {
          if (d.total === 0) return;
          const r = d.bad / d.total;
          if (r > worst) { worst = r; worstDay = i; }
        });
        if (total === 0) return { availability: 1, budgetUsed: 0, breached: false, worstDay };
        const allowed = (1 - slo) * total;
        return {
          availability: Math.round((1 - bad / total) * 1e5) / 1e5,
          budgetUsed: Math.round((bad / allowed) * 1e4) / 1e4,
          breached: bad > allowed,
          worstDay,
        };
      }
    `,
    hints: ['Sum totals and bads across the month first; ratios of sums, not averages of daily ratios.', 'Track the worst day with a strict `>` so the first one wins ties.'],
    explanation:
      'A request-based SLO weights each day by its traffic: averaging daily percentages would let a quiet bad day count as much as a busy one. Reporting budget used alongside the worst day tells the team both how they did and where to look.',
  }),
  fnEx({
    slug: 'slo-report-challenge',
    title: 'Challenge: a time-based SLO report from overlapping incidents',
    difficulty: 3,
    skills: [SD, 'reliability'],
    prompt: code`
      Build the numbers section of a monthly reliability review. Export \`sloReport(incidents, opts)\` with \`opts = { slo, days }\`.
      \`incidents\` are \`{ start, end }\` in minutes from the start of the window (any order; may overlap; may extend past either edge).
      1. Clip every incident to the window \`[0, days * 1440]\`; drop incidents with nothing left.
      2. Merge overlapping or touching intervals.
      3. Return:
         - \`outages\`: the merged \`[start, end]\` pairs, sorted
         - \`downtime\`: total merged minutes
         - \`longest\`: the longest merged outage in minutes (0 if none)
         - \`availability\`: \`1 - downtime / windowMinutes\`, rounded to 5 decimals (\`Math.round(x * 1e5) / 1e5\`)
         - \`budget\`: \`(1 - slo) * windowMinutes\`, rounded to 2 decimals
         - \`budgetUsed\`: \`downtime / unroundedBudget\`, rounded to 4 decimals
         - \`breached\`: \`downtime > unroundedBudget\`
    `,
    fn: 'sloReport',
    cases: [
      {
        args: [[{ start: 110, end: 135 }, { start: 100, end: 120 }], { slo: 0.999, days: 30 }],
        expect: { outages: [[100, 135]], downtime: 35, longest: 35, availability: 0.99919, budget: 43.2, budgetUsed: 0.8102, breached: false },
      },
      {
        args: [[{ start: 5000, end: 5030 }, { start: -20, end: 10 }, { start: 43190, end: 43300 }, { start: 5030, end: 5040 }], { slo: 0.999, days: 30 }],
        expect: { outages: [[0, 10], [5000, 5040], [43190, 43200]], downtime: 60, longest: 40, availability: 0.99861, budget: 43.2, budgetUsed: 1.3889, breached: true },
      },
      {
        args: [[{ start: 50000, end: 50100 }, { start: -100, end: -1 }], { slo: 0.99, days: 7 }],
        expect: { outages: [], downtime: 0, longest: 0, availability: 1, budget: 100.8, budgetUsed: 0, breached: false },
      },
      {
        args: [[{ start: 0, end: 1440 }, { start: 600, end: 700 }], { slo: 0.95, days: 1 }],
        expect: { outages: [[0, 1440]], downtime: 1440, longest: 1440, availability: 0, budget: 72, budgetUsed: 20, breached: true },
      },
    ],
    starter: code`
      export function sloReport(incidents, { slo, days }) {
        const windowMinutes = days * 1440;
        // clip, merge, then compute the report
        // your code here
      }
    `,
    solution: code`
      export function sloReport(incidents, { slo, days }) {
        const windowMinutes = days * 1440;
        const clipped = incidents
          .map(({ start, end }) => [Math.max(0, start), Math.min(windowMinutes, end)])
          .filter(([s, e]) => e > s)
          .sort((a, b) => a[0] - b[0]);
        const outages = [];
        for (const [s, e] of clipped) {
          const last = outages[outages.length - 1];
          if (last && s <= last[1]) last[1] = Math.max(last[1], e);
          else outages.push([s, e]);
        }
        const lengths = outages.map(([s, e]) => e - s);
        const downtime = lengths.reduce((a, b) => a + b, 0);
        const budget = (1 - slo) * windowMinutes;
        return {
          outages,
          downtime,
          longest: lengths.length ? Math.max(...lengths) : 0,
          availability: Math.round((1 - downtime / windowMinutes) * 1e5) / 1e5,
          budget: Math.round(budget * 100) / 100,
          budgetUsed: Math.round((downtime / budget) * 1e4) / 1e4,
          breached: downtime > budget,
        };
      }
    `,
    hints: [
      'Clip with Math.max(0, start) and Math.min(window, end), then drop pairs where end <= start.',
      'Reuse the sort-and-extend merge from `merge-outages`.',
      'Keep the unrounded budget for budgetUsed and breached; round only for display.',
    ],
    explanation:
      'This is the arithmetic behind every monthly reliability review: clip to the window, merge overlapping alerts, then express the result as availability and budget consumed. Each step prevents a classic reporting error: counting downtime outside the window, double counting overlaps, or letting display rounding flip the breached decision.',
  }),
]);
