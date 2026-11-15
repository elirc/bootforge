import { lesson, module_, codeEx, fnEx, quiz, outputEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { typedFlashcard, estimateEx } from '../_formats.mjs';
import { ref, t, has, S, L } from './_local.mjs';

const M = 'slos-alerting';

// ---------------------------------------------------------------- Lesson 1: SLIs, SLOs and error budgets
const budgets = lesson('error-budgets', 'SLIs, SLOs and Error Budgets', `
## Agree on "good enough", then measure it

- An **SLI** (service level indicator) is a ratio of good events to all events: the share of requests that succeed in under 300 ms, the share of jobs finished within 5 minutes.
- An **SLO** (objective) is the target for that ratio over a window: 99.9% of requests good over 30 days.
- The **error budget** is what the SLO allows to go wrong: \`(1 - SLO) × events\`, or \`(1 - SLO) × window\` in time.

### Worked example

~~~js
const slo = 0.999;
const windowMinutes = 30 * 24 * 60;                 // 43,200 minutes in 30 days
const budgetMinutes = (1 - slo) * windowMinutes;     // 43.2 minutes of full outage allowed
// Request-based: 10,000,000 requests this month, so 10,000 may fail.
// 6,000 have failed so far: 40% of the budget remains.
~~~

Line by line: \`1 - 0.999\` is 0.001 (beware floating point: round before you display it); a 99.9% SLO allows about 43 minutes of total outage a month, 99.99% only about 4.3. The budget turns reliability into a decision rule: while budget remains, ship features; when it is spent, prioritise reliability work.

### Choosing good events

Count from the user's point of view: a 500 is bad, a slow 200 can be bad too, and a 404 for a typo is usually good (the service did its job). Measure as close to the user as you can (the load balancer, not the database).

### Common mistakes

- 100% targets: they leave no budget for deploys and make every blip an emergency.
- SLIs on CPU or memory, which users never see.
- Counting client errors (4xx from bad input) as service failures, or retries as extra successes.
`, [
  quiz({
    slug: 'quiz-sli-choice',
    prompt: 'Which is the best SLI for a checkout API?',
    options: [
      'Share of checkouts that succeed within 1 second',
      'Average CPU usage of the checkout servers over a day',
      'Number of checkout servers running at the moment',
      'Share of database queries that use an index',
    ],
    answer: 0,
    hints: ['Which one would a user notice?'],
    explanation: 'An SLI should be a ratio of good user-visible events. CPU, server counts and index usage are useful for diagnosis but say nothing directly about whether users can check out.',
    skills: ['error-budgets'],
  }),
  estimateEx({
    slug: 'est-budget-minutes',
    title: 'A month of 99.9%',
    prompt: 'A service has a **99.9%** availability SLO over **30 days**. Estimate how many minutes of complete outage the error budget allows in that window.',
    givens: ['30 days = 43,200 minutes'],
    units: ['seconds', 'minutes', 'hours'],
    answer: [43.2, 'minutes'],
    tolerance: 1.2,
    suggestedSeconds: 90,
    assumptionsPrompt: 'What fraction of the window may be bad?',
    solution: '0.1% of 43,200 minutes is **43.2 minutes**. At 99.99% it is 4.3 minutes; at 99% it is 7.2 hours.',
    hints: ['The budget is (1 - SLO) of the window.'],
    explanation: 'Each extra nine divides the budget by ten. Knowing that 99.99% means about four minutes a month (less than one bad deploy) is what keeps teams from promising it casually.',
    skills: ['error-budgets', 'capacity-estimation'],
  }),
  fnEx({
    slug: 'budget-remaining',
    title: 'How much error budget is left?',
    prompt: [
      'Export `budgetRemaining(slo, total, bad)`: the fraction of the error budget still unspent for a request-based SLO, where the budget is `(1 - slo) * total` bad requests.',
      '',
      'Return `1 - bad / budget`, rounded to 3 decimal places. It goes **negative** when the budget is overspent. When `total` is 0, return 1 (nothing happened yet).',
    ].join('\n'),
    fn: 'budgetRemaining',
    starter: S('budgetRemaining(slo, total, bad)'),
    solution: L(
      'export function budgetRemaining(slo, total, bad) {',
      '  if (total === 0) return 1;',
      '  const budget = (1 - slo) * total;',
      '  return Math.round((1 - bad / budget) * 1000) / 1000;',
      '}',
    ),
    cases: [
      { args: [0.999, 10000000, 6000], expect: 0.4 },
      { args: [0.99, 1000, 0], expect: 1 },
      { args: [0.999, 100000, 150], expect: -0.5, label: 'overspent budgets go negative' },
      { args: [0.999, 0, 0], expect: 1, label: 'no traffic yet' },
      { args: [0.95, 2000, 100], expect: 0, label: 'exactly spent' },
      { args: [0.999, 3000, 1], expect: 0.667, label: 'rounded to 3 places' },
    ],
    hints: ['Budget in requests is `(1 - slo) * total`; remaining is `1 - bad / budget`.', 'Do not clamp at 0: an overspent budget is information.'],
    explanation: 'Expressing the budget as a fraction makes different services comparable ("checkout has 40% left, search has -50%"). Keeping negative values is deliberate: how far a team is over budget decides how hard to freeze. Rounding at the end hides the floating-point noise in `1 - 0.999`.',
    skills: ['error-budgets'],
  }),
  fnEx({
    slug: 'sli-good-ratio',
    title: 'Compute a latency-and-success SLI',
    prompt: [
      'Export `goodRatio(requests, thresholdMs)`. Each request is `{ status, ms }`. A request is **good** when its status is below 500 and `ms <= thresholdMs`. Requests with status 429 (rate limited by us) count as **bad**.',
      '',
      'Return good / total rounded to 4 decimal places, or `null` for an empty list.',
    ].join('\n'),
    fn: 'goodRatio',
    starter: S('goodRatio(requests, thresholdMs)'),
    solution: L(
      'export function goodRatio(requests, thresholdMs) {',
      '  if (requests.length === 0) return null;',
      '  const good = requests.filter((r) => r.status < 500 && r.status !== 429 && r.ms <= thresholdMs).length;',
      '  return Math.round((good / requests.length) * 10000) / 10000;',
      '}',
    ),
    cases: [
      { args: [[{ status: 200, ms: 100 }, { status: 500, ms: 50 }, { status: 200, ms: 400 }, { status: 404, ms: 20 }], 300], expect: 0.5 },
      { args: [[], 300], expect: null, label: 'edge: no requests' },
      { args: [[{ status: 200, ms: 300 }], 300], expect: 1, label: 'exactly at the threshold is good' },
      { args: [[{ status: 429, ms: 5 }, { status: 200, ms: 5 }], 300], expect: 0.5, label: 'our own rate limiting is bad' },
      { args: [[{ status: 400, ms: 10 }, { status: 401, ms: 10 }, { status: 503, ms: 10 }], 300], expect: 0.6667, label: 'client errors are good, 503 is bad' },
      { args: [[{ status: 499, ms: 10 }, { status: 500, ms: 10 }], 300], expect: 0.5, label: '499 is below 500, 500 is not' },
    ],
    hints: ['A good request is one the user was happy with: it succeeded and it was fast enough.', 'Good = status below 500, not 429, and `ms <= thresholdMs`.'],
    explanation: 'A user-centred SLI counts a slow success as a failure and a well-handled bad request (400, 404) as a success. Throttling users with 429s is the service failing to serve them, so it spends budget; otherwise "rate limit everyone" would be a way to meet the SLO.',
    skills: ['error-budgets'],
  }),
  fillEx({
    slug: 'fill-sli-slo',
    mode: 'text',
    prompt: 'Complete the definitions.',
    template: 'An ___ is a measured ratio of good events to all events. An ___ is the target for that ratio over a window. The error ___ is the share of events allowed to be bad.',
    blanks: [['SLI'], ['SLO'], ['budget']],
    hints: ['Indicator, objective, budget.'],
    explanation: 'The SLI measures, the SLO sets the target, and the error budget (1 - SLO) is the room left for change and failure.',
  }),
]);

// ---------------------------------------------------------------- Lesson 2: burn-rate alerts
const burn = lesson('burn-rate-alerts', 'Alerting on Burn Rate', `
## Page on what threatens the SLO, not on every blip

Alerting when the error rate crosses 1% for one minute pages people for blips that barely touch the budget, and stays silent through a slow leak that burns it all. **Burn rate** measures how fast the budget is being spent relative to plan:

~~~js
const burnRate = errorRatio / (1 - slo);
// SLO 99.9% -> allowed error ratio 0.001
// 0.001 errors -> burn rate 1  (budget lasts exactly the window)
// 0.0144 errors -> burn rate 14.4 (a 30-day budget gone in about 2 days)
~~~

### Multi-window alerts

The widely used recipe (from Google's SRE workbook) checks two windows per alert: a long one to be sure the burn is real, and a short one to be sure it is still happening, so the alert also resolves soon after recovery.

| severity | long window | short window | burn rate |
|---|---|---|---|
| page | 1 hour | 5 minutes | 14.4 |
| page | 6 hours | 30 minutes | 6 |
| ticket | 3 days | 6 hours | 1 |

Worked example: at 1h burn 20 and 5m burn 0.5, the incident is over: the long window still remembers it, the short window does not, so no page (whoever fixed it does not need to be woken up).

### Common mistakes

- One short window: noisy pages for spikes that do not threaten the SLO.
- One long window: alerts that fire late and stay firing long after recovery.
- Thresholds on raw error counts, which mean different things at 3 a.m. and at peak.
`, [
  quiz({
    slug: 'quiz-burn-rate',
    prompt: 'With a 99.9% SLO, the error ratio over the last hour is 0.5%. What is the burn rate?',
    options: ['5.0', '0.5', '50', '0.005'],
    answer: 0,
    hints: ['Burn rate = error ratio / (1 - SLO).'],
    explanation: '0.005 / 0.001 = 5: the budget is being spent five times faster than the SLO allows, so a 30-day budget would last 6 days.',
    skills: ['error-budgets'],
  }),
  fnEx({
    slug: 'burn-rate',
    title: 'Burn rate from counts',
    prompt: [
      'Export `burnRate(bad, total, slo)`: `(bad / total) / (1 - slo)`, rounded to 2 decimal places. Return 0 when `total` is 0.',
    ].join('\n'),
    fn: 'burnRate',
    starter: S('burnRate(bad, total, slo)'),
    solution: L(
      'export function burnRate(bad, total, slo) {',
      '  if (total === 0) return 0;',
      '  return Math.round(((bad / total) / (1 - slo)) * 100) / 100;',
      '}',
    ),
    cases: [
      { args: [5, 1000, 0.999], expect: 5 },
      { args: [144, 10000, 0.999], expect: 14.4 },
      { args: [0, 0, 0.999], expect: 0, label: 'no traffic' },
      { args: [1, 1000, 0.999], expect: 1, label: 'exactly on budget' },
      { args: [3, 1000, 0.99], expect: 0.3, label: 'a looser SLO burns slower' },
    ],
    hints: ['A burn rate of 1 means errors arrive exactly as fast as the SLO allows.', 'Error ratio first, then divide by the allowed ratio `1 - slo`; round once at the end.'],
    explanation: 'Normalising by the allowed error ratio makes burn rate comparable across SLOs: 14.4 means "the 30-day budget lasts about two days" whether the SLO is 99% or 99.99%.',
    skills: ['error-budgets'],
    reviewOf: ref(M, 'burn-rate-alerts', 'multiwindow-alert'),
  }),
  codeEx({
    slug: 'multiwindow-alert',
    title: 'Multi-window, multi-burn-rate alerting',
    difficulty: 3,
    prompt: [
      'Export `alertLevel(windows, slo)`. `windows` maps a window name to `{ bad, total }` counts: `\'5m\'`, `\'30m\'`, `\'1h\'`, `\'6h\'`, `\'3d\'` (a missing window counts as no traffic). Compute each window\'s burn rate as `(bad / total) / (1 - slo)` (0 for no traffic). Then return:',
      '',
      "- `'page'` when burn(1h) >= 14.4 **and** burn(5m) >= 14.4, or burn(6h) >= 6 **and** burn(30m) >= 6;",
      "- otherwise `'ticket'` when burn(3d) >= 1 **and** burn(6h) >= 1;",
      "- otherwise `'none'`.",
    ].join('\n'),
    starter: S('alertLevel(windows, slo)'),
    solution: L(
      'export function alertLevel(windows, slo) {',
      '  const burn = (name) => {',
      '    const w = windows[name];',
      '    if (!w || w.total === 0) return 0;',
      '    return (w.bad / w.total) / (1 - slo);',
      '  };',
      "  if ((burn('1h') >= 14.4 && burn('5m') >= 14.4) || (burn('6h') >= 6 && burn('30m') >= 6)) return 'page';",
      "  if (burn('3d') >= 1 && burn('6h') >= 1) return 'ticket';",
      "  return 'none';",
      '}',
    ),
    tests: [
      t('a fast burn pages', has('alertLevel') + "assert.equal(mod.alertLevel({ '5m': { bad: 30, total: 1000 }, '1h': { bad: 200, total: 10000 } }, 0.999), 'page');"),
      t('a recovered incident, or a short blip, does not page', "assert.equal(mod.alertLevel({ '5m': { bad: 0, total: 1000 }, '1h': { bad: 200, total: 10000 } }, 0.999), 'none', 'recovered: the short window is quiet');\nassert.equal(mod.alertLevel({ '5m': { bad: 50, total: 1000 }, '30m': { bad: 50, total: 6000 }, '1h': { bad: 60, total: 100000 }, '6h': { bad: 60, total: 600000 } }, 0.999), 'none', 'a five-minute blip: the long windows are quiet');"),
      t('a sustained medium burn pages through the 6h rule', "assert.equal(mod.alertLevel({ '30m': { bad: 70, total: 10000 }, '6h': { bad: 700, total: 100000 } }, 0.999), 'page');"),
      t('a slow leak opens a ticket', "assert.equal(mod.alertLevel({ '6h': { bad: 15, total: 10000 }, '3d': { bad: 150, total: 100000 }, '30m': { bad: 1, total: 1000 } }, 0.999), 'ticket');"),
      t('each window has its own threshold, even with tiny traffic', "assert.equal(mod.alertLevel({ '1h': { bad: 200, total: 10000 }, '5m': { bad: 14, total: 1000 } }, 0.999), 'none', 'the 5m burn (14) is under 14.4');\nassert.equal(mod.alertLevel({ '1h': { bad: 14, total: 1000 }, '5m': { bad: 30, total: 1000 } }, 0.999), 'none', 'the 1h burn (14) is under 14.4');\nassert.equal(mod.alertLevel({ '6h': { bad: 700, total: 100000 }, '30m': { bad: 55, total: 10000 } }, 0.999), 'none', 'the 30m burn (5.5) is under 6');\nassert.equal(mod.alertLevel({ '6h': { bad: 550, total: 100000 }, '30m': { bad: 70, total: 10000 } }, 0.999), 'none', 'the 6h burn (5.5) is under 6');\nassert.equal(mod.alertLevel({ '1h': { bad: 1, total: 1 }, '5m': { bad: 1, total: 1 } }, 0.999), 'page', 'one request, and it failed');"),
      t('thresholds are inclusive and missing windows are quiet', "// 1 - 0.9375 is exactly 1/16, so 9/10 errors is a burn rate of exactly 14.4\nassert.equal(mod.alertLevel({ '5m': { bad: 9, total: 10 }, '1h': { bad: 9, total: 10 } }, 0.9375), 'page');\nassert.equal(mod.alertLevel({}, 0.999), 'none');\nassert.equal(mod.alertLevel({ '1h': { bad: 500, total: 1000 } }, 0.999), 'none', 'a long window alone does not page');"),
    ],
    hints: ['Write a `burn(name)` helper that returns 0 for a missing window or zero traffic.', 'Each rule needs **both** its long and its short window over the threshold.'],
    explanation: 'Requiring the short window too is what makes the page stop soon after recovery and ignore an hour-old spike, while the long window filters out a five-minute blip. The two page rules catch fast and medium burns; the ticket rule catches slow leaks that would quietly spend the month\'s budget. Floating point bites at the boundary: with a 99.9% SLO, 144 bad requests out of 10,000 is a burn rate of 14.399999999999986, just under 14.4, so real systems compare with a small tolerance or in integer units.',
    skills: ['error-budgets', 'reliability'],
  }),
  fnEx({
    slug: 'hours-to-exhaustion',
    title: 'When will the budget run out?',
    prompt: [
      'Export `hoursToExhaustion(remainingFraction, burnRate, windowDays = 30)`. At burn rate 1, a full budget lasts the whole window. Return how many hours the **remaining** budget lasts at the given burn rate, rounded to 1 decimal place. Return `Infinity` when `burnRate` is 0, and 0 when the remaining fraction is 0 or less.',
    ].join('\n'),
    fn: 'hoursToExhaustion',
    starter: S('hoursToExhaustion(remainingFraction, burnRate, windowDays = 30)'),
    solution: L(
      'export function hoursToExhaustion(remainingFraction, burnRate, windowDays = 30) {',
      '  if (remainingFraction <= 0) return 0;',
      '  if (burnRate === 0) return Infinity;',
      '  return Math.round(((remainingFraction * windowDays * 24) / burnRate) * 10) / 10;',
      '}',
    ),
    cases: [
      { args: [1, 14.4], expect: 50 },
      { args: [0.5, 1], expect: 360 },
      { args: [0.4, 6, 28], expect: 44.8, label: 'a different window length' },
      { args: [0, 3], expect: 0, label: 'nothing left' },
      { args: [-0.2, 3], expect: 0, label: 'already overspent' },
      { args: [1, 2], expect: 360, label: 'burn rate 2 halves the time' },
      { args: [1, 7], expect: 102.9, label: 'rounded to the nearest tenth' },
      { args: [0, 0], expect: 0, label: 'nothing left, even with no burn' },
    ],
    check: (c, i) => (i === 0 ? "assert.equal(mod.hoursToExhaustion(0.5, 0), Infinity, 'no burn: it never runs out');" : ''),
    hints: ['Handle the two edge cases first: nothing left, and no burn at all.', 'A full budget at burn rate 1 lasts `windowDays * 24` hours; scale by what is left and divide by the burn rate.'],
    explanation: 'This is the sentence an on-call engineer needs: "at this rate the budget is gone in 50 hours". It is why 14.4 is a paging threshold for a 30-day window: it spends 2% of the budget per hour.',
    skills: ['error-budgets'],
  }),
  outputEx({
    slug: 'out-float-budget',
    prompt: 'What does this print?',
    code: code`
      const slo = 0.999;
      console.log(1 - slo);
      console.log(((1 - slo) * 43200).toFixed(1));
      console.log((0.0144 / (1 - slo)) >= 14.4);
    `,
    hints: ['`1 - 0.999` is not exactly 0.001 in binary floating point.'],
    explanation: '`1 - 0.999` prints `0.0010000000000000009`. Rounded for display, the budget is 43.2 minutes, but the comparison is `14.399999999999986 >= 14.4`, which is `false`: an alert that should fire does not. Compare with a small tolerance or in integer units (bad requests versus allowed bad requests).',
    skills: ['error-budgets', 'money-rounding'],
  }),
  stepsEx({
    slug: 'steps-alert-walk',
    prompt: 'Walk through an incident with multi-window alerts (SLO 99.9%).',
    steps: [
      { text: '09:00: a bad deploy makes 3% of requests fail. After 5 minutes, the 5m burn rate is 30 and the 1h burn rate is 2.5.', question: 'Does the fast-burn page (1h >= 14.4 and 5m >= 14.4) fire yet?', options: ['No: the 1h window is still below 14.4', 'Yes: the 5m window alone is enough to page', 'No: 3% is under the paging limit', 'Yes: any burn rate over 1 pages'], answer: 0 },
      { text: 'The long window needs time to fill. At about 09:29, 1h burn passes 14.4 while 5m is still 30.', question: 'What happens at 09:29?', options: ['The fast-burn page fires', 'A ticket is opened', 'Nothing until 10:00', 'The 6h rule pages before it'], answer: 0 },
      { text: 'The page fires and the deploy is rolled back at 09:40. Five minutes later the 5m burn drops near 0.', question: 'What happens to the page after 09:45?', options: ['It resolves: the 5m window recovered', 'It fires until the 1h window recovers', 'It escalates to the next on-call', 'It turns into a ticket for 3 days'], answer: 0 },
      { text: 'Because both windows must be over the threshold, the alert resolves about five minutes after recovery, not an hour later. The incident (40 minutes at 3% errors) spent roughly 3% of the monthly budget.' },
    ],
    hints: ['Both windows must be above the threshold for the alert to fire and to stay firing.'],
    explanation: 'The long window adds confidence (and a delay that scales with severity: a total outage fills it in minutes), and the short window makes the alert resolve quickly once the problem is fixed.',
    skills: ['error-budgets'],
  }),
]);

// ---------------------------------------------------------------- Lesson 3: health checks and dashboards
const health = lesson('health-and-dashboards', 'Health Checks and Useful Dashboards', `
## Liveness, readiness, and what they are for

Load balancers and orchestrators (Kubernetes, ECS, a PaaS) poll two endpoints:

- **liveness** (\`/healthz\`): "is the process stuck?". It should be cheap and depend on nothing external; failing it gets the process restarted.
- **readiness** (\`/readyz\`): "should I get traffic right now?". It checks the dependencies this instance needs (database, cache) and answers 503 while warming up, draining, or when a dependency is down; failing it takes the instance out of rotation without killing it.

### Worked example (real Express)

~~~js
app.get('/healthz', (req, res) => res.status(200).json({ ok: true }));

app.get('/readyz', async (req, res) => {
  const results = await Promise.all(checks.map(async ({ name, run }) => {
    try { await withTimeout(run(), 500); return { name, ok: true }; }
    catch { return { name, ok: false }; }
  }));
  const ok = results.every((r) => r.ok);
  res.status(ok ? 200 : 503).json({ ok, checks: results });
});
~~~

Walk through it: checks run in parallel, each with its own **timeout** (a hung database must not hang the health check, or the load balancer's own timeout decides for you), and the response lists each check so an engineer can see which one failed.

### Dashboards: RED and USE

- **RED** for request-driven services: Rate, Errors, Duration (p50/p95/p99).
- **USE** for resources: Utilization, Saturation (queue length, waiting threads), Errors.

Put the SLO and its budget at the top, RED below, then the resources.

### Common mistakes

- A liveness check that queries the database: a database blip restarts every instance at once.
- No timeout on readiness checks.
- Dashboards with forty panels and no SLO, so nobody can tell at a glance whether users are affected.
`, [
  quiz({
    slug: 'quiz-liveness-db',
    prompt: 'The liveness endpoint runs `SELECT 1` against the database. The database has a 30-second blip. What happens?',
    options: [
      'Every instance restarts at once, making it worse',
      'Traffic is routed to the healthy instances only',
      'Nothing: liveness checks are informational',
      'Only the database is restarted by the orchestrator',
    ],
    answer: 0,
    hints: ['What does an orchestrator do when liveness fails?'],
    explanation: 'Failing liveness means "restart me". A shared dependency failing makes every instance fail liveness together, so the whole fleet restarts (and cold-starts) during the blip. Dependencies belong in readiness, which only takes an instance out of rotation.',
    skills: ['observability', 'deployment'],
  }),
  fillEx({
    slug: 'fill-readiness-status',
    prompt: 'Complete the readiness response.',
    template: "const ok = results.___((r) => r.ok);\nres.status(ok ? ___ : ___).json({ ok, checks: results });",
    blanks: [['every'], ['200'], ['503']],
    hints: ['Ready only when all checks pass; "not ready" has its own status code.'],
    explanation: '`every` requires all checks to pass; 503 Service Unavailable tells the load balancer to stop routing to this instance for now.',
    skills: ['observability'],
  }),
  codeEx({
    slug: 'health-endpoints',
    title: 'Liveness and readiness with Express',
    prompt: [
      'Using the real `express`, export `makeApp(checks)`. `checks` is an array of `{ name, run }` where `run()` returns a promise.',
      '',
      '- `GET /healthz` always answers 200 with `{ ok: true }` and never calls any check.',
      '- `GET /readyz` runs every check **in parallel**, each with a **300 ms** timeout. A check is ok when its promise resolves in time. Answer 200 when all are ok, otherwise 503, with body `{ ok, checks: [{ name, ok }] }` in the order given.',
    ].join('\n'),
    starter: L(
      "import express from 'express';",
      'export function makeApp(checks) {',
      '  const app = express();',
      '  // your routes here',
      '  return app;',
      '}',
    ),
    solution: L(
      "import express from 'express';",
      '',
      'const withTimeout = (promise, ms) => new Promise((resolve, reject) => {',
      "  const timer = setTimeout(() => reject(new Error('timeout')), ms);",
      '  promise.then((value) => { clearTimeout(timer); resolve(value); }, (error) => { clearTimeout(timer); reject(error); });',
      '});',
      '',
      'export function makeApp(checks) {',
      '  const app = express();',
      "  app.get('/healthz', (req, res) => res.status(200).json({ ok: true }));",
      "  app.get('/readyz', async (req, res) => {",
      '    const results = await Promise.all(checks.map(async ({ name, run }) => {',
      '      try {',
      '        await withTimeout(Promise.resolve().then(run), 300);',
      '        return { name, ok: true };',
      '      } catch {',
      '        return { name, ok: false };',
      '      }',
      '    }));',
      '    const ok = results.every((r) => r.ok);',
      '    res.status(ok ? 200 : 503).json({ ok, checks: results });',
      '  });',
      '  return app;',
      '}',
    ),
    tests: [
      t('healthz is 200 and calls no check', has('makeApp') + "let called = 0;\nconst app = mod.makeApp([{ name: 'db', run: async () => { called++; throw new Error('down'); } }]);\nconst r = await inject(app, { method: 'GET', url: '/healthz' });\nassert.equal(r.status, 200);\nassert.deepStrictEqual(r.json, { ok: true });\nassert.equal(called, 0, 'liveness must not touch dependencies');"),
      t('readyz is 200 when every check passes', "const app = mod.makeApp([{ name: 'db', run: async () => {} }, { name: 'cache', run: async () => 'PONG' }]);\nconst r = await inject(app, { method: 'GET', url: '/readyz' });\nassert.equal(r.status, 200);\nassert.deepStrictEqual(r.json, { ok: true, checks: [{ name: 'db', ok: true }, { name: 'cache', ok: true }] });"),
      t('a failing check gives 503 and names it', "const app = mod.makeApp([{ name: 'db', run: async () => { throw new Error('ECONNREFUSED'); } }, { name: 'cache', run: async () => {} }]);\nconst r = await inject(app, { method: 'GET', url: '/readyz' });\nassert.equal(r.status, 503);\nassert.deepStrictEqual(r.json, { ok: false, checks: [{ name: 'db', ok: false }, { name: 'cache', ok: true }] });"),
      t('a hanging check times out, and checks run in parallel', "const hang = () => new Promise(() => {});\nconst slow = () => new Promise((r) => setTimeout(r, 200));\nconst app = mod.makeApp([{ name: 'db', run: hang }, { name: 'a', run: slow }, { name: 'b', run: slow }]);\nconst started = Date.now();\nconst r = await inject(app, { method: 'GET', url: '/readyz' });\nconst ms = Date.now() - started;\nassert.equal(r.status, 503);\nassert.deepStrictEqual(r.json.checks, [{ name: 'db', ok: false }, { name: 'a', ok: true }, { name: 'b', ok: true }]);\nassert.ok(ms < 1500, 'took ' + ms + ' ms: run checks in parallel with a timeout');"),
      t('a check that throws synchronously is a failed check', "const app = mod.makeApp([{ name: 'cfg', run: () => { throw new Error('bad config'); } }]);\nconst r = await inject(app, { method: 'GET', url: '/readyz' });\nassert.equal(r.status, 503);\nassert.deepStrictEqual(r.json.checks, [{ name: 'cfg', ok: false }]);"),
    ],
    hints: ['Race each check against a 300 ms timer (clear the timer when the check settles), inside `Promise.all`.', 'Wrap the call as `Promise.resolve().then(run)` so a synchronous throw becomes a rejection you catch.'],
    explanation: 'Liveness stays dependency-free so a shared outage cannot restart the fleet. Readiness runs checks in parallel with per-check timeouts, so a hung database makes the endpoint answer 503 in about 300 ms instead of hanging until the load balancer gives up. Listing each check in the body turns "not ready" into "not ready because db".',
    skills: ['observability', 'reliability'],
  }),
  spotEx({
    slug: 'spot-readiness-no-timeout',
    prompt: 'During a database failover, the load balancer marks every instance "unhealthy (timeout)" even though the cache and the app are fine, and its own 2-second probe timeout decides the result. Which line causes it?',
    code: code`
      app.get('/readyz', async (req, res) => {
        const results = [];
        for (const check of checks) {
          try { await check.run(); results.push({ name: check.name, ok: true }); }
          catch { results.push({ name: check.name, ok: false }); }
        }
        const ok = results.every((r) => r.ok);
        res.status(ok ? 200 : 503).json({ ok, checks: results });
      });
    `,
    bugLines: [4],
    hints: ['What happens to the response if `check.run()` never settles?'],
    explanation: 'Line 4 awaits each check with no timeout, so a hung database connection makes the handler wait forever and the probe times out instead of getting a clear 503. Wrap the call in a timeout (and run the checks in parallel).',
    skills: ['reliability'],
  }),
  matchEx({
    slug: 'match-red-use',
    prompt: 'Match each panel with the method it belongs to.',
    pairs: [
      ['requests per second by route', 'RED: rate'],
      ['share of 5xx responses', 'RED: errors'],
      ['p99 request duration', 'RED: duration'],
      ['CPU busy percentage', 'USE: utilization'],
      ['jobs waiting in the queue', 'USE: saturation'],
    ],
    hints: ['RED describes requests; USE describes resources.'],
    explanation: 'RED (rate, errors, duration) tells you whether users are affected; USE (utilization, saturation, errors) tells you which resource is the bottleneck.',
  }),
  typedFlashcard({
    slug: 'card-readiness-code',
    front: 'Which HTTP status should a readiness endpoint return when a required dependency is down?',
    back: '`503 Service Unavailable`',
    accept: ['503', '503 Service Unavailable'],
    explanation: 'Load balancers treat 503 from readiness as "do not route to me for now", without restarting the instance.',
  }),
]);

export default module_(M, 'SLOs and Alerting', [budgets, burn, health]);
