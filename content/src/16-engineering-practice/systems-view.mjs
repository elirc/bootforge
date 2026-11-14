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
    slug: 'quiz-burn-rate',
    title: 'What a burn rate means',
    skills: [SD, 'observability'],
    prompt: 'Over the last hour, 1% of requests failed. The SLO is 99.9% over 30 days. What is the burn rate, and what does it mean?',
    options: ["0.01: the budget is barely touched, so no one needs to be paged tonight", "1: exactly on budget", "10: at this rate the whole 30-day budget would be gone in 3 days", "99: the service is fully down, so every request in the window is failing"],
    answer: 2,
    hints: ['Burn rate = observed error rate / allowed error rate.'],
    explanation:
      'The allowed error rate is 0.1%, so 1% is a burn rate of 10. Sustained, it spends a 30-day budget in 30 / 10 = 3 days. Alerting on burn rate rather than raw error count makes the alert threshold mean the same thing for every service.',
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
      { args: [[{ total: 1, bad: 1 }, { total: 100, bad: 1 }], 0.99], expect: { availability: 0.9802, budgetUsed: 1.9802, breached: true, worstDay: 0 } },
      { args: [[{ total: 10, bad: 5 }], 0.5], expect: { availability: 0.5, budgetUsed: 1, breached: false, worstDay: 0 } },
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
      {
        args: [[{ start: 0, end: 720 }, { start: 900, end: 900 }], { slo: 0.5, days: 1 }],
        expect: { outages: [[0, 720]], downtime: 720, longest: 720, availability: 0.5, budget: 720, budgetUsed: 1, breached: false },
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
      'Sort by start, then extend the last merged interval while the next one starts before (or exactly at) its end.',
      'Keep the unrounded budget for budgetUsed and breached; round only for display.',
    ],
    explanation:
      'This is the arithmetic behind every monthly reliability review: clip to the window, merge overlapping alerts, then express the result as availability and budget consumed. Each step prevents a classic reporting error: counting downtime outside the window, double counting overlaps, or letting display rounding flip the breached decision.',
  }),
]);
