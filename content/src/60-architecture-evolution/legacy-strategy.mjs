import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, casesFrom, load } from './_ae.mjs';

const M = 'legacy-strategy';

// ---------- solutions (also the build-time references) ----------

const WSJF = code`
  export function wsjf(items) {
    const raw = (i) => (i.value + i.timeCrit + i.riskReduction) / i.size;
    return [...items]
      .sort((a, b) => raw(b) - raw(a) || (a.id < b.id ? -1 : 1))
      .map((i) => ({ id: i.id, score: Math.round(raw(i) * 100) / 100 }));
  }
`;

const PAYBACK = code`
  export function paybackMonths(item) {
    if (item.hoursSavedPerMonth <= 0) return null;
    const effortHours = item.effortDays * 8;
    return Math.round((effortHours / item.hoursSavedPerMonth) * 10) / 10;
  }
`;

const INCIDENT_COST = code`
  export function incidentCost(incidents, rates) {
    const byCause = new Map();
    let total = 0;
    for (const inc of incidents) {
      const revenue = inc.minutes * (rates.revenuePerMinute[inc.severity] ?? 0);
      const people = inc.engineers * (inc.minutes / 60) * rates.engineerHour;
      const cost = revenue + people;
      total += cost;
      byCause.set(inc.cause, (byCause.get(inc.cause) ?? 0) + cost);
    }
    return {
      total: Math.round(total),
      byCause: [...byCause]
        .map(([cause, cost]) => ({ cause, cost: Math.round(cost) }))
        .sort((a, b) => b.cost - a.cost || (a.cause < b.cause ? -1 : 1)),
    };
  }
`;

const ITEMS = [
  { id: 'upgrade-orm', value: 3, timeCrit: 2, riskReduction: 5, size: 5 },
  { id: 'split-billing-db', value: 8, timeCrit: 3, riskReduction: 5, size: 13 },
  { id: 'flaky-tests', value: 5, timeCrit: 1, riskReduction: 2, size: 2 },
  { id: 'remove-dead-flags', value: 1, timeCrit: 1, riskReduction: 1, size: 1 },
  { id: 'cache-layer', value: 5, timeCrit: 1, riskReduction: 0, size: 3 },
];

const RATES = { revenuePerMinute: { sev1: 400, sev2: 40, sev3: 0 }, engineerHour: 120 };

// ---------- Lesson 1: debt triage ----------

const debtTriage = lesson('debt-triage', 'Prioritizing architecture work with risk and cost of delay', `
## Making the case for debt

**What you already know.** Earlier modules produced findings: SPOFs, a distributed monolith, a shard running out of disk. Each one becomes a work item competing with features. This lesson is about ranking those items and **selling** them, which many senior loops test with "how would you convince leadership?". Mid candidates mostly need the vocabulary and the WSJF arithmetic.

> **How this comes up in the interview**
> - "You have a list of tech-debt items and one quarter. What do you do first?"
> - "Your PM wants features. Make the case for the database work."
> - "Leadership said no to the rewrite. Now what?"

Three tools:

1. **Principal and interest.** Principal is the effort to fix the debt. Interest is what it costs every month you do not: engineer hours lost to workarounds, incidents, slower delivery.
2. **Incident cost** puts interest in the business's units: minutes of outage times revenue per minute at that severity, plus engineer time spent responding. Grouping by cause shows which debt keeps paying out.
3. **WSJF (weighted shortest job first)** ranks by cost of delay divided by size: \`(value + time criticality + risk reduction) / size\`. Small items with real risk reduction float to the top.

Some items are **mandatory**: a security hole or a data-loss risk goes first regardless of score, and you say so explicitly.

### Worked example: WSJF

\`\`\`js
const raw = (i) => (i.value + i.timeCrit + i.riskReduction) / i.size;
return [...items]
  .sort((a, b) => raw(b) - raw(a) || (a.id < b.id ? -1 : 1))
  .map((i) => ({ id: i.id, score: Math.round(raw(i) * 100) / 100 }));
\`\`\`

Line by line: cost of delay is the sum of the three components; dividing by size favors small, valuable work. Sorting a copy by the raw score (ties by id) gives a stable ranking, and rounding happens only for display. With the sample items, "flaky tests" (8 / 2 = 4.0) beats "split the billing database" (16 / 13 = 1.23) even though the database work has more total value: it is six times bigger.

### Common mistakes

- Pitching debt in engineering terms ("the code is ugly") instead of business terms (incident minutes, lead time).
- Ranking by value alone, so huge items crowd out quick wins.
- Hiding mandatory risk work inside a score instead of naming it as non-negotiable.
- Asking for a rewrite when a smaller first step would retire most of the interest.
`, [
  quiz({
    slug: 'quiz-debt-interest',
    prompt: 'In the "principal and interest" framing of tech debt, what is the interest?',
    options: [
      'The ongoing monthly cost of not fixing it: workarounds, incidents and slower delivery',
      'The one-time engineering effort to fix it',
      'The number of lines of code involved',
      'The age of the code in years',
    ],
    answer: 0,
    hints: ['Interest is paid every month the loan stays open.'],
    explanation: 'Principal is the fix; interest is what you keep paying while you do not fix it. Interest is the number that wins arguments, because it can be expressed in hours and money per month.',
    skills: ['tech-debt'],
  }),
  flashcard({
    slug: 'card-wsjf',
    front: 'What is the WSJF score, and what does it favor?',
    back: 'Cost of delay divided by job size: (business value + time criticality + risk reduction) / size. It favors small items that remove real risk or value quickly.',
    explanation: 'WSJF stops big, valuable-sounding items from crowding out quick wins that pay back sooner.',
  }),
  stepsEx({
    slug: 'worked-debt-pitch',
    title: 'Pitching the queue rewrite to a PM',
    prompt: 'The job queue is a homegrown table-polling loop. It caused three incidents last quarter. You want two engineers for three weeks to move to a managed queue. Build the pitch.',
    steps: [
      { text: 'Start with interest in business units. The incidents were 45, 90 and 30 minutes of sev2 (delayed emails and exports) at about 40 dollars a minute of impact, plus 4 engineers each time.',
        question: 'What is the rough quarterly cost of those incidents?', options: ['About 7,900 dollars (6,600 of impact plus 1,320 of engineer time)', 'About 165 dollars', 'Nothing: no revenue was lost'], answer: 0 },
      { text: '165 minutes x 40 = 6,600 dollars of impact, plus 165 / 60 hours x 4 engineers x 120 dollars an hour = 1,320, so about 7,900 dollars a quarter from these incidents alone. Add the weekly hours the team spends restarting stuck jobs: say 6 hours a week, about 75 hours a quarter.',
        question: 'Principal is 2 engineers x 3 weeks, about 240 hours. Saved hours are about 25 a month. Payback?', options: ['About 10 months on hours alone, faster counting incidents', 'About 1 month', 'It never pays back'], answer: 0 },
      { text: '240 / 25 is about 9.6 months on engineer hours alone; counting the incident cost as well it is closer to 5. That is a real but not overwhelming case, so frame the risk too: the polling loop is also why the export feature the PM wants keeps slipping.',
        question: 'How should the ask end?', options: ['With a smaller first step and a measurable checkpoint', 'With an ultimatum', 'With a request for a full rewrite of the jobs system this quarter'], answer: 0 },
      { text: 'Close with a scoped first step: "Give us one engineer for two weeks to move the export jobs, the ones behind two of the three incidents, onto the managed queue. If stuck-job pages drop, we move the rest next quarter." A PM can say yes to that without betting the roadmap.' },
    ],
    hints: ['Interest in money, payback in months, then a small first step.'],
    explanation: 'The pitch converts engineering pain into the PM\'s units (incident cost, hours, the feature that keeps slipping), shows an honest payback period, and asks for a small, measurable first step. That is far easier to approve than "the queue is bad and we should rewrite it".',
    skills: ['tech-debt'],
  }),
  fnEx({
    slug: 'wsjf',
    title: 'Rank by WSJF',
    prompt: 'Export `wsjf(items)`. Each item is `{ id, value, timeCrit, riskReduction, size }`. The score is `(value + timeCrit + riskReduction) / size`. Return `[{ id, score }]` sorted by the **unrounded** score descending, ties by id ascending, with `score` rounded to 2 decimals. Do not mutate the input.',
    fn: 'wsjf',
    cases: casesFrom(WSJF, 'wsjf', [
      [ITEMS],
      [[{ id: 'b', value: 2, timeCrit: 2, riskReduction: 2, size: 3 }, { id: 'a', value: 1, timeCrit: 1, riskReduction: 0, size: 1 }, { id: 'c', value: 0, timeCrit: 0, riskReduction: 0, size: 1 }]],
      [[{ id: 'z', value: 1, timeCrit: 0, riskReduction: 0, size: 3 }, { id: 'y', value: 2, timeCrit: 0, riskReduction: 0, size: 6 }, { id: 'w', value: 2, timeCrit: 0, riskReduction: 0, size: 3 }, { id: 'x', value: 2, timeCrit: 1, riskReduction: 0, size: 9 }]],
    ]),
    starter: S('wsjf(items)'),
    solution: WSJF,
    hints: ['Sort a copy (`[...items]`) with a comparator on the raw score.', 'Round only when building the output objects.'],
    explanation: 'Removing dead flags (3 / 1) and fixing flaky tests (8 / 2) lead because they are small; the billing database split has the largest cost of delay but is thirteen times the size of the smallest item. WSJF does not say the big item is unimportant, only that it should not block cheaper wins.',
    skills: ['tech-debt'],
    reviewOf: ref(M, 'debt-triage', 'debt-portfolio'),
  }),
  fnEx({
    slug: 'payback-months',
    title: 'Payback period',
    prompt: 'Export `paybackMonths(item)` where `item` is `{ effortDays, hoursSavedPerMonth }`. Effort is `effortDays * 8` hours. Return the months until the saved hours repay the effort, rounded to 1 decimal, or `null` when nothing is saved per month (0 or less).',
    fn: 'paybackMonths',
    cases: casesFrom(PAYBACK, 'paybackMonths', [[{ effortDays: 30, hoursSavedPerMonth: 25 }], [{ effortDays: 10, hoursSavedPerMonth: 20 }], [{ effortDays: 5, hoursSavedPerMonth: 0 }], [{ effortDays: 1, hoursSavedPerMonth: 3 }]]),
    starter: S('paybackMonths(item)'),
    solution: PAYBACK,
    hints: ['Convert days to hours before dividing.'],
    explanation: 'Thirty engineer-days saving 25 hours a month pays back in 9.6 months; ten days saving 20 hours pays back in 4. Payback is a sanity check, not a verdict: risk reduction (an outage that has not happened yet) does not show up in saved hours, which is why WSJF has a separate term for it.',
    skills: ['tech-debt', 'cost-modeling'],
  }),
  fnEx({
    slug: 'incident-cost',
    title: 'What did the incidents cost?',
    prompt:
      'Export `incidentCost(incidents, rates)`. Each incident is `{ id, minutes, severity, engineers, cause }`; `rates` is `{ revenuePerMinute: { [severity]: dollars }, engineerHour }`. An incident costs `minutes * revenuePerMinute[severity]` (0 for an unknown severity) plus `engineers * minutes / 60 * engineerHour`.\n\n' +
      'Return `{ total, byCause }`: the rounded total, and `[{ cause, cost }]` with each cause\'s summed cost rounded, sorted by cost descending, then cause.',
    fn: 'incidentCost',
    cases: casesFrom(INCIDENT_COST, 'incidentCost', [
      [[
        { id: 'i1', minutes: 45, severity: 'sev2', engineers: 4, cause: 'job-queue' },
        { id: 'i2', minutes: 20, severity: 'sev1', engineers: 6, cause: 'single-db' },
        { id: 'i3', minutes: 90, severity: 'sev2', engineers: 4, cause: 'job-queue' },
        { id: 'i4', minutes: 30, severity: 'sev3', engineers: 2, cause: 'cert-expiry' },
      ], RATES],
      [[{ id: 'x', minutes: 10, severity: 'sev9', engineers: 1, cause: 'other' }], RATES],
      [[{ id: 'p', minutes: 30, severity: 'sev9', engineers: 2, cause: 'deploy' }, { id: 'q', minutes: 10, severity: 'sev1', engineers: 1, cause: 'config' }, { id: 'r', minutes: 20, severity: 'sev1', engineers: 0, cause: 'deploy' }], { revenuePerMinute: { sev1: 100 }, engineerHour: 90 }],
      [[], RATES],
    ]),
    starter: S('incidentCost(incidents, rates)'),
    solution: INCIDENT_COST,
    hints: ['Sum raw costs per cause in a Map and round at the end.', 'Use `?? 0` for a severity without a revenue rate.'],
    explanation: 'The single database caused one 20-minute sev1 that cost more than the two job-queue incidents together, because sev1 minutes are ten times as expensive. Grouping cost by cause is how you show which debt item is "paying interest" the fastest, in dollars a manager recognizes.',
    skills: ['tech-debt', 'cost-modeling'],
  }),
  codeEx({
    slug: 'debt-portfolio',
    title: 'Challenge: plan a quarter of debt work',
    difficulty: 3,
    prompt:
      'Export `debtPortfolio(items, capacity)`. Items have the `wsjf` shape plus optional `mandatory: true` (security or data-loss risk). `capacity` is in size units.\n\n' +
      '1. Every mandatory item is planned first, in id order, whatever the capacity. `overCommitted` is true when their total size exceeds `capacity`.\n' +
      '2. The other items are considered in WSJF order (unrounded score descending, ties by id). An item with `value + timeCrit + riskReduction === 0` is deferred with reason `\'no value\'`. Otherwise it is planned if its size fits the remaining capacity; if not, it is deferred with reason `\'needs \' + size + \', \' + left + \' left\'`, where `left` is the remaining capacity (never below 0).\n\n' +
      'Return `{ plan, used, deferred, overCommitted }`: planned ids in planning order, total planned size, and `[{ id, reason }]` in the order considered. Do not mutate the input.',
    starter: S('debtPortfolio(items, capacity)'),
    solution: code`
      export function debtPortfolio(items, capacity) {
        const raw = (i) => (i.value + i.timeCrit + i.riskReduction) / i.size;
        const mandatory = items.filter((i) => i.mandatory).sort((a, b) => (a.id < b.id ? -1 : 1));
        const rest = items.filter((i) => !i.mandatory).sort((a, b) => raw(b) - raw(a) || (a.id < b.id ? -1 : 1));
        const plan = mandatory.map((i) => i.id);
        let used = mandatory.reduce((s, i) => s + i.size, 0);
        const overCommitted = used > capacity;
        const deferred = [];
        for (const item of rest) {
          const left = Math.max(0, capacity - used);
          if (item.value + item.timeCrit + item.riskReduction === 0) deferred.push({ id: item.id, reason: 'no value' });
          else if (item.size <= left) { plan.push(item.id); used += item.size; }
          else deferred.push({ id: item.id, reason: 'needs ' + item.size + ', ' + left + ' left' });
        }
        return { plan, used, deferred, overCommitted };
      }
    `,
    tests: [
      t('a quarter with one mandatory item', `${has('debtPortfolio')}
        const items = [
          { id: 'upgrade-orm', value: 3, timeCrit: 2, riskReduction: 5, size: 5 },
          { id: 'split-billing-db', value: 8, timeCrit: 3, riskReduction: 5, size: 13 },
          { id: 'flaky-tests', value: 5, timeCrit: 1, riskReduction: 2, size: 2 },
          { id: 'remove-dead-flags', value: 1, timeCrit: 1, riskReduction: 1, size: 1 },
          { id: 'cache-layer', value: 4, timeCrit: 1, riskReduction: 0, size: 3 },
          { id: 'patch-ssrf', value: 2, timeCrit: 5, riskReduction: 8, size: 3, mandatory: true },
        ];
        const copy = JSON.parse(JSON.stringify(items));
        assert.deepStrictEqual(mod.debtPortfolio(items, 12), {
          plan: ['patch-ssrf', 'flaky-tests', 'remove-dead-flags', 'upgrade-orm'],
          used: 11,
          deferred: [{ id: 'cache-layer', reason: 'needs 3, 1 left' }, { id: 'split-billing-db', reason: 'needs 13, 1 left' }],
          overCommitted: false });
        assert.deepStrictEqual(items, copy);`),
      t('mandatory work over capacity', `${has('debtPortfolio')}
        const items = [
          { id: 'rotate-keys', value: 1, timeCrit: 1, riskReduction: 9, size: 4, mandatory: true },
          { id: 'backup-restore-test', value: 1, timeCrit: 1, riskReduction: 9, size: 3, mandatory: true },
          { id: 'nice-to-have', value: 5, timeCrit: 5, riskReduction: 5, size: 1 },
          { id: 'zero', value: 0, timeCrit: 0, riskReduction: 0, size: 1 },
        ];
        assert.deepStrictEqual(mod.debtPortfolio(items, 5), {
          plan: ['backup-restore-test', 'rotate-keys'], used: 7,
          deferred: [{ id: 'nice-to-have', reason: 'needs 1, 0 left' }, { id: 'zero', reason: 'no value' }],
          overCommitted: true });`),
      t('everything fits', `${has('debtPortfolio')}
        assert.deepStrictEqual(mod.debtPortfolio([{ id: 'a', value: 1, timeCrit: 0, riskReduction: 0, size: 2 }, { id: 'b', value: 4, timeCrit: 0, riskReduction: 0, size: 2 }], 10),
          { plan: ['b', 'a'], used: 4, deferred: [], overCommitted: false });`),
    ],
    hints: [
      'Split the items into mandatory (sorted by id) and the rest (sorted by WSJF) before planning.',
      'Compute `left` fresh for each item, clamped at 0.',
      'The zero-value check comes before the capacity check.',
    ],
    explanation: 'Mandatory risk work is planned unconditionally and the over-commitment is reported rather than hidden: that is the conversation to have with leadership, not something to resolve by quietly dropping a security fix. After that, greedy WSJF fills the quarter with the best cost of delay per unit of effort, and every deferred item comes with a reason you can read out in planning.',
    skills: ['tech-debt'],
  }),
  outputEx({
    slug: 'output-wsjf',
    title: 'Small beats big',
    code: code`
      const items = [
        { id: 'split-db', value: 8, timeCrit: 3, riskReduction: 5, size: 13 },
        { id: 'flaky-tests', value: 5, timeCrit: 1, riskReduction: 2, size: 2 },
        { id: 'upgrade-orm', value: 3, timeCrit: 2, riskReduction: 5, size: 5 },
      ];
      const score = (i) => (i.value + i.timeCrit + i.riskReduction) / i.size;
      for (const i of [...items].sort((a, b) => score(b) - score(a))) {
        console.log(i.id, score(i).toFixed(2));
      }`,
    hints: ['Divide each sum by the size.'],
    explanation: 'Flaky tests score 4.00, the ORM upgrade 2.00, and the database split 1.23. The split has the largest cost of delay (16) but is the biggest job, so it ranks last; that is a cue to look for a smaller first slice of it.',
  }),
  parsonsEx({
    slug: 'parsons-wsjf',
    title: 'Rank items by WSJF',
    prompt: 'Arrange the lines into `rankByWsjf(items)`, which returns ids from best to worst score.',
    lines: [
      'function rankByWsjf(items) {',
      '  const costOfDelay = (i) => i.value + i.timeCrit + i.riskReduction;',
      '  const score = (i) => costOfDelay(i) / i.size;',
      '  const sorted = [...items].sort((a, b) => score(b) - score(a));',
      '  return sorted.map((i) => i.id);',
      '}',
    ],
    distractors: ['  const score = (i) => costOfDelay(i) * i.size;'],
    hints: ['The score uses cost of delay, so define that first.'],
    explanation: 'Cost of delay is defined first, the score divides it by size, a copy is sorted best first, and ids are returned. The distractor multiplies by size, which ranks the biggest items first, the opposite of "shortest job first".',
    skills: ['tech-debt'],
  }),
  spotEx({
    slug: 'spot-payback-units',
    title: 'Everything pays back instantly',
    prompt: 'Ten engineer-days of work that saves 20 hours a month should pay back in 4 months, but the report says 0.5 months. Click the buggy line.',
    code: code`
      function paybackMonths(item) {
        if (item.hoursSavedPerMonth <= 0) return null;
        const effort = item.effortDays;
        return Math.round((effort / item.hoursSavedPerMonth) * 10) / 10;
      }`,
    bugLines: [3],
    hints: ['Are effort and savings in the same unit?'],
    explanation: 'Line 3 keeps effort in days while the savings are in hours, so the effort looks eight times smaller. It should be `item.effortDays * 8` hours. Unit slips like this are the most common way a debt pitch loses credibility in front of a manager.',
    skills: ['debugging', 'tech-debt'],
  }),
  matchEx({
    slug: 'match-debt-terms',
    title: 'Debt vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [
      ['Principal', 'One-time effort to fix the debt'],
      ['Interest', 'Recurring cost while it stays unfixed'],
      ['Cost of delay', 'Value lost per unit of time waiting'],
      ['WSJF', 'Cost of delay divided by job size'],
      ['Mandatory item', 'Security or data-loss risk done regardless of score'],
      ['Payback period', 'Months until savings repay the effort'],
    ],
    hints: ['Fix once, pay monthly, rank, and the exception to ranking.'],
    explanation: 'This vocabulary lets you talk about architecture work in the same terms as feature work: what it costs, what waiting costs, and what it returns.',
  }),
  quiz({
    slug: 'quiz-senior-pitch',
    difficulty: 2,
    title: 'Which answer is senior?',
    prompt: 'Interviewer: **"How would you convince leadership to fund fixing our flaky job system?"** Which answer is the strongest senior-level answer?',
    options: [
      'Show last quarter\'s incident cost and on-call hours, ask for a two-week first step on the worst job type, agree the phase-two metric.',
      'Explain that the code is old and badly designed, and ask for a quarter to rewrite it properly so we stop accumulating debt.',
      'Propose replacing it with a Kafka-based event platform, a workflow engine and a dedicated platform team, since that will scale for years.',
      'Wait until the next major outage so that leadership sees the problem first-hand, and then the funding conversation is easy.',
    ],
    answer: 0,
    hints: ['Business units, a small first step, and a decision metric.'],
    explanation: 'The first answer speaks in leadership\'s units, limits the ask, and makes the next decision data-driven. The second is in engineering terms with a big ask, the third over-engineers a platform nobody asked for, and the fourth gambles with customers.',
    skills: ['tech-debt'],
  }),
  writtenEx({
    slug: 'written-debt-pitch',
    title: 'Mock answer: pitch it to your PM',
    difficulty: 2,
    prompt:
      'Interviewer, playing your PM: **"We have three big features this quarter. Why should I give you two engineers for the billing database work?"**\n\n' +
      'Context you know: billing shares one Postgres with everything else; two sev1 incidents this year (40 minutes total) were billing batch jobs starving the main app; revenue impact runs about 400 dollars per sev1 minute; the full split is about 13 weeks of work. Give your answer (6 to 10 sentences).',
    starter: 'What it costs us today:\n\nWhat I am asking for:\n\nWhat you get and when:\n\nHow we will know:\n',
    solution:
      'This year we had two sev1 incidents, 40 minutes in total, where billing batch jobs starved the main database, at roughly 400 dollars a minute that is about 16,000 dollars of impact, before counting the engineers pulled in and the month-end freeze we now run every month. The risk is growing with our customer count, and month-end is exactly when sales is busiest. I am not asking for the full 13-week split now. I am asking for two engineers for three weeks to move the billing batch jobs onto a read replica and give them their own connection pool with a hard cap, which removes the failure mode behind both incidents. That leaves your three features with the rest of the team, and it means we can drop the month-end freeze, which gives you back two deploy days a month. We will know it worked if month-end runs with no database saturation alerts and no freeze. If billing keeps growing, the next step is the full split, and we would bring you the numbers from these three weeks to decide it.',
    rubric: [
      { id: 'mid-cost-today', label: 'Mid bar: states the current cost in the PM\'s units (incident dollars, freezes).' },
      { id: 'mid-scoped-ask', label: 'Mid bar: asks for a scoped first step rather than the full project.' },
      { id: 'mid-benefit', label: 'Mid bar: says what the PM gets (fewer incidents, no freeze) and when.' },
      { id: 'mid-metric', label: 'Mid bar: names how success will be measured.' },
      { id: 'senior-tradeoff', label: 'Senior bar: acknowledges the features and shows the plan protects most of them.' },
      { id: 'senior-next-decision', label: 'Senior bar: frames the full split as a later, data-driven decision.' },
    ],
    hints: ['Cost now, small ask, benefit, metric, next decision.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior shape is a negotiation, not a demand: it respects the PM\'s goals and turns a big bet into a small, reversible one with a clear decision point.',
    skills: ['tech-debt'],
    reviewOf: ref(M, 'debt-triage', 'written-leadership-no'),
  }),
  writtenEx({
    slug: 'written-leadership-no',
    title: 'Senior follow-up: leadership says no',
    prompt:
      'Interviewer: **"You proposed a two-quarter migration off the legacy monolith. Leadership said no: the roadmap is full. What do you do next?"**\n\n' +
      'Answer as you would in the interview (6 to 10 sentences): how you respond, what you change about the proposal, and what you do if the answer is still no.',
    starter: 'How I respond:\n\nWhat I change:\n\nIf it is still no:\n',
    solution:
      'First I would treat the no as information, not a defeat: it usually means the ask was too big or the cost of waiting was not visible. I would ask what would have made it a yes, for example a smaller ask or proof the risk is real. Then I would reshape the proposal into slices that each pay for themselves inside a quarter: the strangler facade plus one high-pain route, or the single change that removes the failure mode behind our worst incidents. I would attach each slice to something leadership already wants, such as the feature that keeps slipping because of the monolith, so the migration work is on the roadmap rather than competing with it. I would also make the interest visible with a simple monthly report: incident minutes and cost by cause, on-call hours, and lead time for changes in the legacy area, so the next conversation is about a trend, not an opinion. If the answer is still no, I would accept it explicitly and record the risk with the decision and a revisit date, and keep reducing the interest where I can without permission, like guarding the next change with tests or a facade. Disagree and commit, but with a tripwire: if incident cost crosses an agreed threshold, the decision is revisited automatically.',
    rubric: [
      { id: 'mid-ask-why', label: 'Mid bar: asks what would change the answer instead of arguing the same case.' },
      { id: 'mid-slice', label: 'Mid bar: reshapes the proposal into smaller slices that each deliver value.' },
      { id: 'mid-tie-roadmap', label: 'Mid bar: attaches the work to a goal leadership already has.' },
      { id: 'senior-visible-interest', label: 'Senior bar: sets up a recurring, numeric view of the interest (incident cost, lead time).' },
      { id: 'senior-record-risk', label: 'Senior bar: records the decision and risk with a revisit date and a tripwire threshold.' },
      { id: 'senior-commit', label: 'Senior bar: commits to the decision while reducing interest within their own scope.' },
    ],
    hints: ['Understand the no, shrink the ask, make interest visible, record the risk.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Senior candidates show they can lose an argument productively: they change the shape of the ask, create the evidence for next time, and leave a tripwire so the risk cannot be silently forgotten.',
    skills: ['tech-debt', 'senior-signals'],
  }),
]);

// ---------- Lesson 2: migration plans and sunsetting ----------

// The topological-sort helper is GIVEN (review note O3): the mechanism under test is the plan rules.
const TOPO = code`
  function topo(phases) {
    const ids = phases.map((p) => p.id).sort();
    const indeg = new Map(ids.map((id) => [id, 0]));
    for (const p of phases) for (const d of p.after) if (indeg.has(d)) indeg.set(p.id, indeg.get(p.id) + 1);
    const ready = ids.filter((id) => indeg.get(id) === 0);
    const order = [];
    while (ready.length) {
      ready.sort();
      const id = ready.shift();
      order.push(id);
      for (const p of phases) {
        if (p.after.includes(id)) {
          indeg.set(p.id, indeg.get(p.id) - 1);
          if (indeg.get(p.id) === 0) ready.push(p.id);
        }
      }
    }
    return order.length === phases.length ? order : null;
  }
`;
const topoRef = load(TOPO, 'topo');

const VALIDATE_PLAN = code`
  export function validateMigrationPlan(phases, topo) {
    const byId = new Map(phases.map((p) => [p.id, p]));
    const errors = [];
    for (const p of phases) for (const d of p.after) if (!byId.has(d)) errors.push('unknown dependency ' + d + ' in ' + p.id);
    const order = topo(phases);
    if (order === null) return { valid: false, errors: [...errors, 'dependency cycle'], order: null };
    for (const id of order) {
      const p = byId.get(id);
      if (p.pointOfNoReturn) break;
      if (!p.rollback) errors.push('no rollback for ' + id);
    }
    const ancestors = (id, seen = new Set()) => {
      for (const d of byId.get(id).after) {
        if (byId.has(d) && !seen.has(d)) { seen.add(d); ancestors(d, seen); }
      }
      return seen;
    };
    for (const id of order) {
      const p = byId.get(id);
      if (p.kind !== 'remove') continue;
      const verified = [...ancestors(id)].some((a) => byId.get(a).kind === 'verify' && byId.get(a).target === p.target);
      if (!verified) errors.push('no verify before ' + id);
    }
    return { valid: errors.length === 0, errors, order };
  }
`;

const CHAIN = code`
  export function criticalChain(phases, topo) {
    const byId = new Map(phases.map((p) => [p.id, p]));
    const end = new Map();
    const teamFree = new Map();
    const schedule = [];
    const waitedOnTeam = [];
    for (const id of topo(phases)) {
      const p = byId.get(id);
      const depsDone = Math.max(0, ...p.after.map((d) => end.get(d) ?? 0));
      const free = teamFree.get(p.team) ?? 0;
      const start = Math.max(depsDone, free);
      if (free > depsDone) waitedOnTeam.push(id);
      end.set(id, start + p.weeks);
      teamFree.set(p.team, start + p.weeks);
      schedule.push({ id, start, end: start + p.weeks });
    }
    return { totalWeeks: Math.max(0, ...schedule.map((s) => s.end)), schedule, waitedOnTeam };
  }
`;

const BROWNOUT = code`
  export function brownoutSchedule(startWeek, weeks, opts) {
    const out = [];
    for (let i = 0; i < weeks; i++) {
      const minutes = Math.min(opts.capMinutes, Math.round(opts.firstMinutes * opts.factor ** i));
      out.push({ week: startWeek + i, minutes, shutdown: false });
    }
    out.push({ week: startWeek + weeks, minutes: null, shutdown: true });
    return out;
  }
`;

const SUNSET = code`
  export function sunsetReadiness(callers, now, policy) {
    const active = [], exempt = [], unowned = [], quiet = [];
    for (const c of callers) {
      if (c.migrated) continue;
      if (now - c.lastCallDay >= policy.quietDays) { quiet.push(c.id); continue; }
      if (c.exempt) { exempt.push(c.id); continue; }
      active.push(c.id);
      if (!c.owner) unowned.push(c.id);
    }
    return { ready: active.length === 0, active: active.sort(), exempt: exempt.sort(), unowned: unowned.sort(), quiet: quiet.sort() };
  }
`;

const LONG_TAIL = code`
  export function longTail(callers, pct) {
    const sorted = [...callers].sort((a, b) => b.calls - a.calls || (a.id < b.id ? -1 : 1));
    const total = sorted.reduce((s, c) => s + c.calls, 0);
    const head = [];
    let cum = 0;
    let i = 0;
    while (i < sorted.length && cum * 100 < total * pct) {
      cum += sorted[i].calls;
      head.push(sorted[i].id);
      i++;
    }
    const tail = sorted.slice(i);
    return { head, tail: tail.map((c) => c.id), tailCalls: tail.reduce((s, c) => s + c.calls, 0) };
  }
`;

const PLAN = [
  { id: 'add-auth-v2', after: [], kind: 'add', target: 'auth', rollback: 'disable v2' },
  { id: 'migrate-web', after: ['add-auth-v2'], kind: 'migrate', target: 'auth', rollback: 'flag back to v1' },
  { id: 'migrate-mobile', after: ['add-auth-v2'], kind: 'migrate', target: 'auth', rollback: 'flag back to v1' },
  { id: 'verify-auth', after: ['migrate-web', 'migrate-mobile'], kind: 'verify', target: 'auth', rollback: 'n/a' },
  { id: 'remove-auth-v1', after: ['verify-auth'], kind: 'remove', target: 'auth', pointOfNoReturn: true },
];

const SCHEDULE = [
  { id: 'facade', weeks: 2, after: [], team: 'platform' },
  { id: 'web-login', weeks: 3, after: ['facade'], team: 'web' },
  { id: 'mobile-login', weeks: 4, after: ['facade'], team: 'mobile' },
  { id: 'admin-login', weeks: 2, after: ['facade'], team: 'web' },
  { id: 'token-bridge', weeks: 3, after: ['facade'], team: 'platform' },
  { id: 'cutover', weeks: 1, after: ['web-login', 'mobile-login', 'admin-login', 'token-bridge'], team: 'platform' },
];

const CALLERS = [
  { id: 'web', calls: 5200 }, { id: 'ios', calls: 2600 }, { id: 'android', calls: 1500 },
  { id: 'partner-a', calls: 400 }, { id: 'cron-export', calls: 180 }, { id: 'partner-b', calls: 90 },
  { id: 'old-script', calls: 30 },
];

const chainRef = load(CHAIN, 'criticalChain');
const CHAIN_CASES = [
  SCHEDULE,
  [{ id: 'a', weeks: 2, after: [], team: 't1' }, { id: 'b', weeks: 2, after: [], team: 't1' }, { id: 'c', weeks: 1, after: ['a'], team: 't2' }],
  [{ id: 'solo', weeks: 5, after: [], team: 'x' }],
];

const migrationSunset = lesson('migration-sunset', 'Migration plans and sunsetting', `
## Retiring a whole system

**What you already know.** Course 24 versioned a single API and deprecated old versions; course 31's \`validate-plan\` checked one table's expand-contract steps; course 54's critical path found the longest dependency chain. This lesson works at **organization** scale: a migration that spans several teams and quarters, and the retirement of an entire system with long-tail callers. The topological sort is given as a helper (\`topo(phases)\`, alphabetical among ready phases, \`null\` on a cycle), so the drills focus on the plan rules.

> **How this comes up in the interview**
> - "Six teams depend on the legacy auth service. How do you get them all off it by Q3?"
> - "One partner still calls the old API and will not migrate. What do you do?"
> - "A team slipped three weeks. What happens to the date?"

A migration plan is a dependency graph of phases, each with an owner team and a duration. Good plans have:

- **Value at each milestone**, not only at the end.
- **A rollback on every phase before the point of no return**, and the point of no return marked explicitly.
- **No "remove old" before "verify new"** for the same target.
- **Team-aware scheduling**: one team cannot do two phases at once, so the critical chain can be longer than the longest dependency path.

Retiring the old system has its own tools: usage tracking per caller (who still calls, when they last called, who owns them), **brownouts** (scheduled, growing periods where the old system returns errors, so forgotten callers surface before the real shutdown), and long-tail analysis (a handful of callers make most of the calls; the rest need individual outreach).

### Worked example: team-aware scheduling

\`\`\`js
for (const id of topo(phases)) {
  const p = byId.get(id);
  const depsDone = Math.max(0, ...p.after.map((d) => end.get(d) ?? 0));
  const free = teamFree.get(p.team) ?? 0;
  const start = Math.max(depsDone, free);
  end.set(id, start + p.weeks);
  teamFree.set(p.team, start + p.weeks);
}
\`\`\`

Line by line: phases are visited in dependency order. A phase can start when all its dependencies are done **and** its team is free. With the sample plan, the web team's admin-login (2 weeks) and web-login (3 weeks) both wait on the facade, but the web team does them one after the other, so the cutover starts at week 7 instead of week 6: the team, not the graph, is the bottleneck.

### Common mistakes

- Planning the dependency graph and forgetting that the same team owns three phases.
- Marking nothing as the point of no return, so nobody notices when rollback stops being possible.
- Shutting the old system off on a date without brownouts, and discovering the forgotten cron job in production.
- Treating every remaining caller the same instead of separating the head (migrate with their teams) from the tail (individual outreach or exemptions).
`, [
  quiz({
    slug: 'quiz-brownout',
    prompt: 'Why run scheduled brownouts before shutting down a legacy API?',
    options: [
      'Short, announced error windows make forgotten callers fail visibly while there is still time to fix them',
      'They reduce the hosting bill before shutdown',
      'They test whether the new API can handle the load',
      'They are required by HTTP standards for deprecation',
    ],
    answer: 0,
    hints: ['Who has not read the deprecation emails?'],
    explanation: 'Usage logs miss callers that run rarely (a monthly cron, a partner integration). A brownout makes them fail for a few minutes, announced and reversible, so they surface weeks before the real shutdown instead of on the day.',
    skills: ['legacy-migration'],
  }),
  flashcard({
    slug: 'card-point-of-no-return',
    front: 'Why mark the point of no return explicitly in a migration plan?',
    back: 'Because every phase before it must have a rollback, and the decision to cross it should be a deliberate go/no-go with evidence, not something that happens as a side effect of a cleanup task.',
    explanation: 'Plans fail quietly when the irreversible step is buried in the middle of routine work.',
  }),
  stepsEx({
    slug: 'worked-auth-retirement',
    title: 'Retiring the legacy auth service',
    prompt: 'Interviewer: "Six teams use the legacy auth service. Get them off it by the end of Q3." Work through the plan.',
    steps: [
      { text: 'Start from usage, not the org chart: list every caller with last-call date, call volume and owner. You find 7 callers; web, iOS and Android make 93% of the calls.',
        question: 'How should the plan treat the 93% versus the rest?', options: ['Migrate the big callers with their teams; handle the small tail individually', 'Treat all seven identically', 'Ignore the tail; they will notice at shutdown and migrate themselves'], answer: 0 },
      { text: 'Head and tail need different tactics. Next, phases: a token bridge so both auth systems accept each other\'s sessions, then per-client migrations, then verification, then removal. The bridge is what lets teams migrate independently.',
        question: 'The web team owns web-login (3 weeks) and admin-login (2 weeks), both after the 2-week facade. When can cutover start?', options: ['Week 7, because the web team does its two phases back to back', 'Week 5', 'Week 6, the end of the longest single dependency path in the plan'], answer: 0 },
      { text: 'The dependency path says week 6 (facade 2 + mobile 4), but the web team needs weeks 2 to 7 for its two phases, so cutover starts at week 7. Now the shutdown: announce a date, then run brownouts.',
        question: 'What should the brownout schedule look like?', options: ['Short windows that grow each week (5, 10, 20 minutes...), announced, before the final shutdown', 'One surprise outage of a full day', 'No brownouts: just turn it off on the date'], answer: 0 },
      { text: 'Growing, announced brownouts flush out the tail: the old export script and partner-b show up in error logs the first week. Exempt only callers with an owner and a dated plan. The point of no return (deleting the old user store) comes after the last brownout-free week with zero non-exempt callers.' },
    ],
    hints: ['Usage first, then phases, then team capacity, then brownouts.'],
    explanation: 'The plan is driven by evidence (usage per caller), scheduled around team capacity rather than just dependencies, and ends with a shutdown process designed to surface forgotten callers before the irreversible step.',
    skills: ['legacy-migration'],
  }),
  codeEx({
    slug: 'validate-migration-plan',
    title: 'Validate a migration plan',
    prompt:
      'Export `validateMigrationPlan(phases, topo)`. Each phase is `{ id, after, kind, target, rollback?, pointOfNoReturn? }` with kind `\'add\'`, `\'migrate\'`, `\'verify\'`, `\'remove\'` or `\'other\'`. The tests pass this given helper as `topo` (it returns ids in dependency order, alphabetical among ready phases, or `null` on a cycle; unknown dependencies are ignored):\n\n' +
      '```js\n' + TOPO + '\n```\n\n' +
      'Collect errors in this order: (1) `\'unknown dependency \' + dep + \' in \' + id` for each dependency that is not a phase id (input order); (2) if `topo` returns `null`, add `\'dependency cycle\'` and return immediately; (3) walking the topological order, every phase before the first phase with `pointOfNoReturn: true` needs a nonempty `rollback`: `\'no rollback for \' + id`; (4) every `remove` phase needs a transitive dependency of kind `verify` with the same `target`: `\'no verify before \' + id` (topological order).\n\n' +
      'Return `{ valid, errors, order }` where `order` is the topological order (or `null`).',
    starter: S('validateMigrationPlan(phases, topo)'),
    solution: VALIDATE_PLAN,
    tests: [
      t('a sound plan', `${has('validateMigrationPlan')}
        ${TOPO}
        const plan = ${JSON.stringify(PLAN)};
        assert.deepStrictEqual(mod.validateMigrationPlan(plan, topo), { valid: true, errors: [], order: ${JSON.stringify(topoRef(PLAN))} });`),
      t('missing rollbacks and an unverified removal', `${has('validateMigrationPlan')}
        ${TOPO}
        const plan = [
          { id: 'add-v2', after: [], kind: 'add', target: 'search', rollback: 'drop index' },
          { id: 'backfill', after: ['add-v2', 'ghost'], kind: 'migrate', target: 'search' },
          { id: 'verify-billing', after: ['backfill'], kind: 'verify', target: 'billing', rollback: 'n/a' },
          { id: 'remove-v1', after: ['verify-billing'], kind: 'remove', target: 'search' },
        ];
        assert.deepStrictEqual(mod.validateMigrationPlan(plan, topo), {
          valid: false,
          errors: ['unknown dependency ghost in backfill', 'no rollback for backfill', 'no rollback for remove-v1', 'no verify before remove-v1'],
          order: ['add-v2', 'backfill', 'verify-billing', 'remove-v1'] });`),
      t('a cycle stops validation', `${has('validateMigrationPlan')}
        ${TOPO}
        const plan = [
          { id: 'a', after: ['b'], kind: 'add', target: 'x', rollback: 'r' },
          { id: 'b', after: ['a'], kind: 'remove', target: 'x' },
        ];
        assert.deepStrictEqual(mod.validateMigrationPlan(plan, topo), { valid: false, errors: ['dependency cycle'], order: null });`),
    ],
    hints: [
      'Index phases by id first; unknown dependencies are the ids missing from that map.',
      'Stop the rollback walk at the first point-of-no-return phase.',
      'Collect a remove phase\'s ancestors with a recursive walk and a visited set.',
    ],
    explanation: 'Each rule catches a real planning failure: a dependency on a phase nobody wrote down, a cycle that makes the plan impossible, a reversible-looking phase with no way back, and a removal that happens before anyone verified its replacement. In the second plan the "verify" step checks billing, not search, so the search removal is unverified even though a verify phase precedes it.',
    skills: ['legacy-migration'],
  }),
  codeEx({
    slug: 'critical-chain',
    title: 'Team-aware critical chain',
    prompt:
      'Export `criticalChain(phases, topo)`. Each phase is `{ id, weeks, after, team }`; `topo` is the given helper from the previous exercise (alphabetical among ready phases). Visit phases in `topo(phases)` order. A phase starts at the later of (a) the latest end among its dependencies (0 if none) and (b) the week its team becomes free (0 at first); it ends at `start + weeks`, and its team is then busy until that end.\n\n' +
      'Return `{ totalWeeks, schedule, waitedOnTeam }`: the latest end, `[{ id, start, end }]` in visit order, and the ids (visit order) whose start was pushed later by the team rather than by dependencies.',
    tests: CHAIN_CASES.map((phases, i) => t('schedule ' + (i + 1), has('criticalChain') + TOPO + '\nassert.deepStrictEqual(mod.criticalChain(' + JSON.stringify(phases) + ', topo), ' + JSON.stringify(chainRef(phases, topoRef)) + ');')),
    starter: S('criticalChain(phases, topo)'),
    solution: CHAIN,
    hints: ['Keep two maps: each phase\'s end, and each team\'s next free week.', 'A phase waited on its team when the team was free later than its dependencies were done.'],
    explanation: 'In the auth plan the web team owns two phases that could run in parallel by the graph, so admin-login starts at week 2 and web-login waits until week 4; the cutover moves from week 6 to week 7. Saying "the web team is our critical chain, not the mobile work" is the kind of insight that changes staffing decisions.',
    skills: ['legacy-migration', 'problem-solving'],
    reviewOf: ref(M, 'migration-sunset', 'replan-after-slip'),
  }),
  fnEx({
    slug: 'brownout-schedule',
    title: 'A brownout schedule',
    prompt: 'Export `brownoutSchedule(startWeek, weeks, opts)` with `opts = { firstMinutes, factor, capMinutes }`. For `i` from 0 to `weeks - 1`, add `{ week: startWeek + i, minutes, shutdown: false }` where `minutes = Math.min(capMinutes, Math.round(firstMinutes * factor ** i))`. Finish with `{ week: startWeek + weeks, minutes: null, shutdown: true }`.',
    fn: 'brownoutSchedule',
    cases: casesFrom(BROWNOUT, 'brownoutSchedule', [[10, 5, { firstMinutes: 5, factor: 2, capMinutes: 60 }], [1, 3, { firstMinutes: 15, factor: 1.5, capMinutes: 240 }], [20, 0, { firstMinutes: 5, factor: 2, capMinutes: 60 }]]),
    starter: S('brownoutSchedule(startWeek, weeks, opts)'),
    solution: BROWNOUT,
    hints: ["Loop `i` from 0 to `weeks - 1`, pushing one brownout per week, then push one more entry for week `startWeek + weeks` with `minutes: null, shutdown: true`.", 'Exponential growth with a cap: `Math.min(cap, Math.round(first * factor ** i))`.'],
    explanation: 'Five minutes, then 10, 20, 40, then capped at 60, then shutdown: each window is long enough to page someone who still depends on the old system but short enough to be harmless. Publishing the schedule in advance is what makes brownouts fair rather than an outage.',
    skills: ['legacy-migration'],
  }),
  fnEx({
    slug: 'sunset-readiness',
    title: 'Are we ready to turn it off?',
    prompt:
      'Export `sunsetReadiness(callers, now, policy)`. Each caller is `{ id, lastCallDay, migrated, owner?, exempt? }`; `now` is a day number; `policy` is `{ quietDays }`. Skip migrated callers. A caller whose last call was at least `quietDays` ago is **quiet**. Otherwise it is still calling: exempt callers go to `exempt`, all others to `active`, and active callers without an `owner` also go to `unowned`.\n\n' +
      'Return `{ ready, active, exempt, unowned, quiet }` with every list sorted and `ready` true when `active` is empty.',
    fn: 'sunsetReadiness',
    cases: casesFrom(SUNSET, 'sunsetReadiness', [
      [[
        { id: 'web', lastCallDay: 120, migrated: true, owner: 'web-team' },
        { id: 'partner-a', lastCallDay: 118, migrated: false, owner: 'partnerships', exempt: true },
        { id: 'cron-export', lastCallDay: 119, migrated: false },
        { id: 'old-script', lastCallDay: 60, migrated: false },
        { id: 'ios', lastCallDay: 117, migrated: false, owner: 'mobile' },
      ], 120, { quietDays: 30 }],
      [[{ id: 'a', lastCallDay: 0, migrated: false }, { id: 'b', lastCallDay: 5, migrated: true }], 40, { quietDays: 30 }],
      [[{ id: 'z', lastCallDay: 10, migrated: false, exempt: true }, { id: 'y', lastCallDay: 70, migrated: false, owner: 'o' }, { id: 'q', lastCallDay: 40, migrated: false }], 70, { quietDays: 30 }],
    ]),
    starter: S('sunsetReadiness(callers, now, policy)'),
    solution: SUNSET,
    hints: ['Handle migrated, then quiet, then exempt, then active.', "Quiet means `now - c.lastCallDay >= policy.quietDays` and wins over exempt. Only active callers can be unowned. Sort every list and set `ready` to `active.length === 0`."],
    explanation: 'iOS and the export cron still call, so the system is not ready, and the cron has no owner: that is the caller to chase first, because nobody will answer the deprecation email for it. The old script has been quiet for 60 days, and the partner is exempt with an owner and, presumably, a dated plan.',
    skills: ['legacy-migration'],
  }),
  fnEx({
    slug: 'long-tail',
    title: 'Head and long tail of callers',
    prompt: 'Export `longTail(callers, pct)`. Sort callers `{ id, calls }` by calls descending, ties by id. The **head** is the shortest prefix of that order whose calls add up to at least `pct` percent of all calls (check `cum * 100 < total * pct` before adding the next caller); the rest is the **tail**. Total calls are greater than 0. Return `{ head, tail, tailCalls }` with ids in sorted order.',
    fn: 'longTail',
    cases: casesFrom(LONG_TAIL, 'longTail', [[CALLERS, 90], [CALLERS, 50], [[{ id: 'b', calls: 50 }, { id: 'a', calls: 50 }], 50], [[{ id: 'x', calls: 50 }, { id: 'y', calls: 30 }, { id: 'z', calls: 20 }], 80]]),
    starter: S('longTail(callers, pct)'),
    solution: LONG_TAIL,
    hints: ['Sort a copy, then add callers until the running total reaches the threshold.', "Use exactly the check from the prompt, `cum * 100 < total * pct`, before adding each caller, so integer percentages never hit floating-point error. Everything left after the loop is the tail; sum its calls for `tailCalls`."],
    explanation: 'Web, iOS and Android make over 90% of the calls; those three are a planning problem you solve with their teams. The four in the tail (two partners, a cron job, an old script) make only 7% of calls together but usually take most of the calendar time, because each one needs individual outreach.',
    skills: ['legacy-migration', 'data-transformation'],
  }),
  codeEx({
    slug: 'replan-after-slip',
    title: 'Challenge: replan after a slip',
    difficulty: 3,
    prompt:
      'Export `replanAfterSlip(phases, slip, deadlineWeek, topo)`. Phases have the `criticalChain` shape plus optional `optional: true`. `slip` is `{ id, extraWeeks }`; throw `Error(\'unknown phase \' + id)` if the id is not a phase. Schedule with the `criticalChain` rules (team-aware, in `topo` order; copy your function in). `topo` is the same given helper.\n\n' +
      '1. `oldEnd`: total weeks of the original plan. `newEnd`: total weeks after adding `extraWeeks` to the slipped phase.\n' +
      '2. `delayed`: `[{ id, byWeeks }]` for phases whose end moved, in the new schedule\'s order.\n' +
      '3. `missesDeadline`: `newEnd > deadlineWeek`.\n' +
      '4. `rescue`: only when the deadline is missed, the sorted ids of optional phases such that dropping that one phase (removing it, and removing it from other phases\' `after` lists) brings the slipped plan\'s total to `deadlineWeek` or less; otherwise `[]`.\n\n' +
      'Return `{ oldEnd, newEnd, delayed, missesDeadline, rescue }`. Do not mutate the input.',
    starter: S('replanAfterSlip(phases, slip, deadlineWeek, topo)'),
    solution: CHAIN + '\n' + code`
      export function replanAfterSlip(phases, slip, deadlineWeek, topo) {
        if (!phases.some((p) => p.id === slip.id)) throw new Error('unknown phase ' + slip.id);
        const before = criticalChain(phases, topo);
        const slipped = phases.map((p) => (p.id === slip.id ? { ...p, weeks: p.weeks + slip.extraWeeks } : p));
        const after = criticalChain(slipped, topo);
        const oldEndOf = new Map(before.schedule.map((s) => [s.id, s.end]));
        const delayed = after.schedule
          .filter((s) => s.end !== oldEndOf.get(s.id))
          .map((s) => ({ id: s.id, byWeeks: s.end - oldEndOf.get(s.id) }));
        const missesDeadline = after.totalWeeks > deadlineWeek;
        const rescue = [];
        if (missesDeadline) {
          for (const p of slipped) {
            if (!p.optional) continue;
            const without = slipped.filter((q) => q.id !== p.id).map((q) => ({ ...q, after: q.after.filter((d) => d !== p.id) }));
            if (criticalChain(without, topo).totalWeeks <= deadlineWeek) rescue.push(p.id);
          }
          rescue.sort();
        }
        return { oldEnd: before.totalWeeks, newEnd: after.totalWeeks, delayed, missesDeadline, rescue };
      }
    `,
    tests: [
      t('mobile slips and the web team was already the bottleneck', `${has('replanAfterSlip')}
        ${TOPO}
        const phases = ${JSON.stringify(SCHEDULE)};
        const copy = JSON.parse(JSON.stringify(phases));
        assert.deepStrictEqual(mod.replanAfterSlip(phases, { id: 'mobile-login', extraWeeks: 1 }, 8, topo), {
          oldEnd: 8, newEnd: 8, delayed: [{ id: 'mobile-login', byWeeks: 1 }], missesDeadline: false, rescue: [] });
        assert.deepStrictEqual(phases, copy);`),
      t('a bigger slip misses the date; dropping an optional phase rescues it', `${has('replanAfterSlip')}
        ${TOPO}
        const phases = [
          { id: 'facade', weeks: 2, after: [], team: 'platform' },
          { id: 'web-login', weeks: 3, after: ['facade'], team: 'web' },
          { id: 'admin-login', weeks: 2, after: ['facade'], team: 'web', optional: true },
          { id: 'sso-polish', weeks: 2, after: ['facade'], team: 'platform', optional: true },
          { id: 'cutover', weeks: 1, after: ['web-login', 'admin-login', 'sso-polish'], team: 'platform' },
        ];
        assert.deepStrictEqual(mod.replanAfterSlip(phases, { id: 'web-login', extraWeeks: 2 }, 9, topo), {
          oldEnd: 8, newEnd: 10,
          delayed: [{ id: 'web-login', byWeeks: 2 }, { id: 'cutover', byWeeks: 2 }],
          missesDeadline: true, rescue: ['admin-login'] });`),
      t('unknown phase and no rescue possible', `${has('replanAfterSlip')}
        ${TOPO}
        const phases = [{ id: 'a', weeks: 4, after: [], team: 't' }, { id: 'b', weeks: 1, after: ['a'], team: 't', optional: true }];
        assert.throws(() => mod.replanAfterSlip(phases, { id: 'zz', extraWeeks: 1 }, 10, topo), /unknown phase zz/);
        assert.deepStrictEqual(mod.replanAfterSlip(phases, { id: 'a', extraWeeks: 3 }, 6, topo), {
          oldEnd: 5, newEnd: 8, delayed: [{ id: 'a', byWeeks: 3 }, { id: 'b', byWeeks: 3 }], missesDeadline: true, rescue: [] });`),
    ],
    hints: [
      'Run `criticalChain` twice: on the original phases and on a copy with the slipped phase lengthened.',
      'Compare each phase\'s end between the two schedules to find what moved.',
      'For the rescue, rebuild the slipped plan without one optional phase at a time and reschedule it.',
    ],
    explanation: 'The first slip is absorbed: mobile finishes a week later but the web team was already the critical chain, so the date holds. That is worth saying out loud in a status meeting. The second slip misses the date, and the replanner answers the follow-up "what can we cut?" with evidence: dropping admin-login frees the web team in time, while dropping SSO polish does not help because it was never on the critical chain.',
    skills: ['legacy-migration', 'problem-solving'],
  }),
  outputEx({
    slug: 'output-brownouts',
    title: 'Growing brownouts',
    code: code`
      const first = 5, factor = 2, cap = 60;
      const lines = [];
      for (let i = 0; i < 5; i++) {
        const minutes = Math.min(cap, first * factor ** i);
        lines.push('week ' + (10 + i) + ': ' + minutes + ' min');
      }
      lines.push('week 15: shutdown');
      for (const line of lines) console.log(line);`,
    hints: ['Doubling from 5, capped at 60.'],
    explanation: 'The windows go 5, 10, 20, 40 and then the cap of 60 instead of 80, followed by shutdown. Each brownout is longer than the last, so callers that ignored the first one get a clearer signal the next week.',
  }),
  parsonsEx({
    slug: 'parsons-brownout',
    title: 'Build a brownout schedule',
    prompt: 'Arrange the lines into `brownouts(startWeek, weeks, first, cap)`, which doubles the window each week and ends with a shutdown entry.',
    lines: [
      'function brownouts(startWeek, weeks, first, cap) {',
      '  const out = [];',
      '  let minutes = first;',
      '  for (let i = 0; i < weeks; i++) {',
      '    out.push({ week: startWeek + i, minutes: Math.min(cap, minutes) });',
      '    minutes *= 2;',
      '  }',
      '  out.push({ week: startWeek + weeks, shutdown: true });',
      '  return out;',
      '}',
    ],
    distractors: ['    minutes += 2;'],
    hints: ['Record this week\'s window before growing it for next week.'],
    explanation: 'Each week records the current window (capped), then doubles it for the following week; the shutdown entry comes after the loop. The distractor grows the window by two minutes a week, which is too gentle to surface callers that ignored the first brownout.',
    skills: ['legacy-migration'],
  }),
  spotEx({
    slug: 'spot-long-tail-boundary',
    title: 'The head is one caller too big',
    prompt: 'For calls `[50, 30, 20]` and a target of 80%, the head should be the first two callers (exactly 80%), but `headCount` returns 3. Click the buggy line.',
    code: code`
      function headCount(sorted, pct) {
        const total = sorted.reduce((s, c) => s + c.calls, 0);
        let cum = 0;
        let n = 0;
        while (n < sorted.length && cum * 100 <= total * pct) {
          cum += sorted[n].calls;
          n++;
        }
        return n;
      }`,
    bugLines: [5],
    hints: ['What should happen when the running total exactly reaches the target?'],
    explanation: 'Line 5 keeps going while the head covers **at most** the target, so reaching exactly 80% still adds one more caller. The loop should continue only while the head is still **below** the target: `cum * 100 < total * pct`.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-sunset-tools',
    title: 'Sunset tool and its purpose',
    prompt: 'Match each sunsetting tool with what it is for.',
    pairs: [
      ['Per-caller usage log', 'Know who still calls and when they last did'],
      ['Brownout', 'Make forgotten callers fail visibly in advance'],
      ['Long-tail split', 'Separate team migrations from individual outreach'],
      ['Exemption with owner and date', 'Allow a known straggler without blocking shutdown'],
      ['Token bridge', 'Let old and new auth accept each other during migration'],
      ['Point of no return', 'The deliberate go/no-go before deleting data'],
    ],
    hints: ['Measure, surface, split, allow, bridge, decide.'],
    explanation: 'Retiring a system is mostly a people and evidence problem. These tools turn "turn it off on June 1st" into a process that finds every caller and makes the final step a deliberate decision.',
  }),
  fillEx({
    slug: 'fill-plan-rules',
    title: 'Migration plan rules',
    mode: 'text',
    prompt: 'Fill in the planning rules.',
    template: 'Every phase before the point of no ___ needs a rollback. A remove phase must come after a ___ phase for the same target. A phase starts when its dependencies are done and its ___ is free.',
    blanks: [['return'], ['verify', 'verification'], ['team', 'owner', 'owning team']],
    hints: ['Return, verify, team.'],
    explanation: 'Rollbacks guard everything before the irreversible step, removals wait for verification of their replacement, and team capacity, not just the dependency graph, decides when work can start.',
  }),
  writtenEx({
    slug: 'written-migration-rfc',
    title: 'Mock answer: the migration RFC summary',
    difficulty: 2,
    prompt:
      'Interviewer: **"Write the one-paragraph summary at the top of your RFC for retiring the legacy auth service across six teams by the end of Q3. Then list the milestones."**\n\n' +
      'Write the summary (4 to 6 sentences) and 4 to 6 milestones, each with an owner, what it delivers, and its rollback.',
    starter: 'Summary:\n\nMilestones:\n1.\n2.\n3.\n4.\n',
    solution:
      'Summary: The legacy auth service is a single point of failure for every product and blocks SSO, our most requested enterprise feature. We will move all callers to the new identity service by the end of Q3 without a flag day: a token bridge lets both systems accept each other\'s sessions, so each team migrates on its own schedule. Web, iOS and Android make 93% of calls and migrate with their teams; four small callers get individual outreach. The old service is switched off only after four weeks of announced brownouts with no unexpected callers, and its user store is deleted after a further 30-day bake. The web team owns two migration phases, so it is the critical chain; we have asked for one extra engineer there.\n' +
      'Milestones:\n' +
      '1. Platform, week 2: token bridge live; delivers nothing visible but unblocks every team. Rollback: disable the bridge, sessions fall back to legacy.\n' +
      '2. Web, week 7: web and admin login on the new service; delivers SSO for web. Rollback: flag back to legacy login.\n' +
      '3. Mobile, week 6: iOS and Android login on the new service (requires app release adoption above 90%). Rollback: server-side flag routes old app versions to legacy.\n' +
      '4. Platform, week 8: verification of zero non-exempt callers and parity on login success rate. Rollback: not needed, it is a check.\n' +
      '5. Platform, weeks 9-12: brownouts 5, 10, 20, 40 minutes, then shutdown. Rollback: stop brownouts, turn legacy back on.\n' +
      '6. Platform, week 16: delete the legacy user store. Point of no return; requires a go/no-go.',
    rubric: [
      { id: 'mid-why-now', label: 'Mid bar: the summary states why this matters now in business terms (SPOF, SSO).' },
      { id: 'mid-no-flag-day', label: 'Mid bar: explains how teams migrate independently (bridge or compatibility layer).' },
      { id: 'mid-milestone-rollback', label: 'Mid bar: every milestone has an owner, a deliverable and a rollback.' },
      { id: 'mid-brownouts', label: 'Mid bar: includes brownouts or another way to surface forgotten callers before shutdown.' },
      { id: 'senior-critical-chain', label: 'Senior bar: identifies the team-capacity critical chain and asks for the fix.' },
      { id: 'senior-point-of-no-return', label: 'Senior bar: names the point of no return and puts a go/no-go and bake period before it.' },
    ],
    hints: ['Why, how (no flag day), head and tail, shutdown, the irreversible step.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Senior RFCs show they have scheduled around people (the web team) and isolated the one irreversible step, which is what reviewers of a cross-team migration look for first.',
    skills: ['legacy-migration'],
  }),
]);

export default module_(M, 'Prioritizing and Retiring Legacy', [debtTriage, migrationSunset]);
