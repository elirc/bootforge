import { lesson, module_, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, spotEx, matchEx, stepsEx, estimateEx, retrieve, code } from '../_lib.mjs';
import { ref, S, sol, rubric, withFrozen } from './_fu.mjs';

const M = 'change';

// ---------- reference implementations ----------

function orderCohorts(cohorts) {
  const group = (c) => (c.internal ? 0 : c.regulated ? 2 : 1);
  return [...cohorts]
    .sort((a, b) => group(a) - group(b) || a.risk - b.risk || a.users - b.users || (a.name < b.name ? -1 : 1))
    .map((c) => c.name);
}

function maxExposure(stages, totalUsers) {
  let prev = 0;
  let largest = null;
  const out = stages.map((s) => {
    const users = Math.round((totalUsers * s.pct) / 100);
    const newUsers = users - prev;
    prev = users;
    if (!largest || newUsers > largest.newUsers) largest = { name: s.name, newUsers };
    return { name: s.name, users, newUsers };
  });
  return { stages: out, largestJump: largest ? largest.name : null };
}

function recoveryPath(steps, failedIndex) {
  const touched = steps.slice(0, failedIndex + 1);
  const blockedBy = touched.filter((s) => !s.reversible).map((s) => s.name);
  if (blockedBy.length) return { action: 'roll-forward', undo: [], blockedBy };
  return { action: 'roll-back', undo: touched.map((s) => s.name).reverse(), blockedBy: [] };
}

function irreversibleLast(plan) {
  const errors = [];
  const pos = new Map(plan.map((s, i) => [s.id, i]));
  const verified = new Set();
  let pointOfNoReturn = null;
  plan.forEach((s, i) => {
    for (const d of s.dependsOn ?? []) {
      if (!pos.has(d)) errors.push(s.id + ': depends on missing step ' + d);
      else if (pos.get(d) >= i) errors.push(s.id + ': depends on ' + d + ' which comes later');
    }
    if (!s.reversible) {
      for (const v of s.requiresVerified ?? []) if (!verified.has(v)) errors.push(s.id + ': runs before ' + v + ' is verified');
    }
    if (s.kind === 'verify' && !(s.abortIf ?? []).length) errors.push(s.id + ': verify step without abort criteria');
    if (s.reversible && s.kind !== 'verify' && pointOfNoReturn) errors.push(s.id + ': reversible step after point of no return ' + pointOfNoReturn);
    if (s.kind === 'verify') for (const v of s.verifies ?? []) verified.add(v);
    if (!s.reversible && !pointOfNoReturn) pointOfNoReturn = s.id;
  });
  return errors;
}

function loadProfile(stages) {
  const rps = [];
  for (const s of stages) {
    for (let i = 0; i < s.seconds; i++) {
      if (s.shape === 'ramp') rps.push(Math.round(s.from + ((s.to - s.from) * (i + 1)) / s.seconds));
      else if (s.shape === 'hold') rps.push(s.rps);
      else if (s.shape === 'spike') rps.push(i >= s.at && i < s.at + s.length ? s.peak : s.base);
    }
  }
  return { rps, total: rps.reduce((a, b) => a + b, 0), peak: rps.length ? Math.max(...rps) : 0 };
}

function chaosResult(h, observations) {
  const baseline = observations.filter((o) => o.phase === 'baseline');
  if (!baseline.length || baseline.some((o) => o.value < h.atLeast)) return { verdict: 'inconclusive', breaches: [], abortedAt: null };
  const breaches = [];
  for (const o of observations) {
    if (o.phase === 'baseline') continue;
    if (o.value < h.abortBelow) {
      breaches.push(o.minute);
      return { verdict: 'aborted', breaches, abortedAt: o.minute };
    }
    if (o.value < h.atLeast) breaches.push(o.minute);
  }
  return { verdict: breaches.length ? 'refuted' : 'held', breaches, abortedAt: null };
}

function coverageGaps(risks, plan, canCover) {
  const kindOf = new Map(risks.map((r) => [r.id, r.kind]));
  const covered = new Set();
  const mismatched = [];
  for (const p of plan) {
    for (const id of p.covers) {
      if ((canCover[p.test] ?? []).includes(kindOf.get(id))) covered.add(id);
      else mismatched.push({ test: p.test, risk: id });
    }
  }
  return { uncovered: risks.filter((r) => !covered.has(r.id)).map((r) => r.id), mismatched };
}

// ---------- fixtures ----------

const COHORTS = [
  { name: 'eu-banks', users: 4000, risk: 3, internal: false, regulated: true },
  { name: 'staff', users: 300, risk: 1, internal: true, regulated: false },
  { name: 'free-tier', users: 90000, risk: 1, internal: false, regulated: false },
  { name: 'enterprise', users: 20000, risk: 4, internal: false, regulated: false },
  { name: 'beta-opt-in', users: 2000, risk: 1, internal: false, regulated: false },
  { name: 'us-health', users: 1500, risk: 3, internal: false, regulated: true },
];

const STAGES = [
  { name: 'internal', pct: 0.5 },
  { name: 'canary', pct: 2 },
  { name: 'early', pct: 10 },
  { name: 'half', pct: 50 },
  { name: 'all', pct: 100 },
];

const MIGRATION = [
  { id: 'add-column', kind: 'migrate', reversible: true },
  { id: 'dual-write', kind: 'deploy', reversible: true, dependsOn: ['add-column'] },
  { id: 'backfill', kind: 'backfill', reversible: true, dependsOn: ['dual-write'] },
  { id: 'verify-backfill', kind: 'verify', reversible: true, verifies: ['backfill'], abortIf: ['row mismatch > 0'] },
  { id: 'switch-reads', kind: 'flag', reversible: true, dependsOn: ['verify-backfill'] },
  { id: 'verify-reads', kind: 'verify', reversible: true, verifies: ['switch-reads'], abortIf: ['error rate > 0.5%', 'p99 > 300 ms'] },
  { id: 'drop-old-column', kind: 'drop', reversible: false, dependsOn: ['switch-reads'], requiresVerified: ['backfill', 'switch-reads'] },
];
const BAD_MIGRATION = [
  { id: 'add-column', kind: 'migrate', reversible: true, dependsOn: ['dual-write'] },
  { id: 'dual-write', kind: 'deploy', reversible: true },
  { id: 'backfill', kind: 'backfill', reversible: true, dependsOn: ['dual-write'] },
  { id: 'switch-reads', kind: 'flag', reversible: true },
  { id: 'drop-old-column', kind: 'drop', reversible: false, requiresVerified: ['backfill', 'switch-reads'] },
  { id: 'verify-reads', kind: 'verify', reversible: true, verifies: ['switch-reads'] },
  { id: 'remove-flag', kind: 'flag', reversible: true, dependsOn: ['cleanup'] },
];

const CAN_COVER = {
  ramp: ['throughput'],
  spike: ['burst'],
  soak: ['leak'],
  chaos: ['dependency-failure'],
  contract: ['contract'],
  shadow: ['data-correctness', 'throughput'],
  replay: ['data-correctness'],
};
const RISKS = [
  { id: 'r1', kind: 'throughput' },
  { id: 'r2', kind: 'burst' },
  { id: 'r3', kind: 'leak' },
  { id: 'r4', kind: 'dependency-failure' },
  { id: 'r5', kind: 'contract' },
  { id: 'r6', kind: 'data-correctness' },
];

// ---------- Lesson 1: rollout plans ----------

const rollout = lesson('rollout-plan', '"How would you roll it out?" A rollout plan as part of the design', `
## Follow-up #5a: "How would you roll this out?"

A design that cannot be shipped safely is not finished. The answer structure:

1. **Separate deploy from release.** Ship the code dark (behind a flag), then expose it in stages.
2. **Order the cohorts by risk**: internal users first, then low-risk opt-in customers, then broader tiers, and regulated or enterprise customers last, when the change has the most evidence behind it.
3. **Cap the exposure of each step** and avoid big jumps: the riskiest moment is the stage that adds the most new users at once.
4. **Write the abort criteria before you start** ("error rate above 0.5% or p99 above 300 ms for 10 minutes rolls back").
5. **Put irreversible steps last**, after the verification they depend on, so you can roll back for as long as possible. When something fails after the point of no return, you roll forward instead.

**What you already know.** Course 45 owns the mechanics of canaries (\`canary-verdict\`, \`next-canary-weight\`), rolling and blue-green deploys, and sticky flag bucketing (\`rollout-bucket\`). Course 31 owns expand/contract migrations. This lesson is about the **plan** you present: ordering, exposure accounting and where the point of no return sits.

**Recap.** During a deploy old and new code run together, so a schema change ships as expand, migrate, contract across separate deploys ([cross-component deploys](/lesson/production-architecture/deploy-safety/cross-component)). A history requirement rarely justifies event sourcing: an append-only history table written with each change gives the audit trail at a fraction of the cost ([event sourcing and CQRS](/lesson/distributed-data/event-sourcing-workflows/event-sourcing-cqrs)). The first items retrieve both.

### Worked example: where can you still roll back?

\`\`\`js
function recoveryPath(steps, failedIndex) {
  const touched = steps.slice(0, failedIndex + 1);               // 1
  const blockedBy = touched.filter((s) => !s.reversible)          // 2
    .map((s) => s.name);
  if (blockedBy.length) return { action: 'roll-forward', blockedBy };   // 3
  return { action: 'roll-back', undo: touched.map((s) => s.name).reverse() }; // 4
}
\`\`\`

Line 1 takes every step that has started, including the failed one, which may be half applied. Line 2 finds the one-way steps among them (a dropped column, an email sent to customers, a data transformation without its inverse). Line 3: once any of those happened, there is no way back, so the plan must fix forward. Line 4 otherwise undoes the steps in reverse order. The design lesson: if "drop the old column" runs before "verify the new reads", every later failure becomes a roll-forward under pressure.

### Mid vs senior

| a mid answer says... | a senior answer adds... |
|---|---|
| "Canary it, then roll out to everyone." | Cohorts ordered by risk, with exposure numbers per stage. |
| "We watch the dashboards." | Abort criteria written down before the rollout starts. |
| "We can roll back." | Which steps are irreversible, where the point of no return is, and the roll-forward plan after it. |
| Treats all customers alike. | Moves regulated and enterprise customers last, with notice. |

### Common mistakes

- Jumping from a small canary straight to 100%.
- Deciding abort thresholds during the incident instead of before.
- Running the destructive migration step in the same deploy as the new code.
- Forgetting that some steps (emails, payments, deletes) cannot be undone at all.
`, [
  retrieve('production-architecture/deploy-safety/expand-migrate-contract', quiz({
    slug: 'retrieve-expand-contract',
    title: 'Retrieve: a rename during a staged rollout',
    tier: 'core',
    prompt: 'The new pricing feature renames `plans.price` to `plans.list_price_cents`. Old and new app versions run side by side for the whole staged rollout, and any stage may be rolled back. How do you ship the schema change?',
    options: [
      'Rename the column in the same deploy as the code change, so the old and new names never exist at the same time',
      'Add the new column, write both and backfill, switch reads, and drop the old one only after the rollout is final',
      'Rename the column first in a short maintenance window, then deploy the code that reads the new name right after',
      'Keep the old name forever and map it to the new one in the ORM, so the database schema never has to change',
    ],
    answer: 1,
    hints: ['Which code reads the column while the rollout is at 25%?'],
    explanation: 'Expand, migrate, contract: the new column exists alongside the old one while both code versions run, and the contract step (dropping `price`) is the irreversible one, so it goes after the rollout is final. A rename in either order breaks whichever version is still running, and an ORM alias leaves the confusing name in the schema for good.',
    skills: ['deployment', 'migrations'],
  })),
  retrieve('distributed-data/event-sourcing-workflows/event-sourcing-rarely', quiz({
    slug: 'retrieve-history-without-es',
    title: 'Retrieve: history without event sourcing',
    prompt: 'Finance wants the pricing rollout to keep a full history of every plan price change, and someone proposes rebuilding billing on event sourcing first. What do you answer?',
    options: [
      'Agree: only an event-sourced billing system can keep a complete and trustworthy history of every price change',
      'Keep plans as rows and add an append-only price-history table written in the same transaction as each change',
      'Rely on the application logs, which already record every request that changes a price, with who made it',
      'Snapshot the whole plans table to object storage every night, so any earlier price can be looked up later',
    ],
    answer: 1,
    hints: ['What does finance actually need to read later?'],
    explanation: 'An append-only history table, written atomically with each change, answers "what was the price on the 3rd and who changed it" without the schema-evolution and replay costs of event sourcing, which a rollout should not be blocked on. Logs are not a system of record, and nightly snapshots miss every change made between them.',
    skills: ['data-modeling'],
  })),
  quiz({
    slug: 'quiz-deploy-vs-release',
    prompt: 'Why do rollout plans separate deploying code from releasing a feature?',
    options: [
      'Code can ship dark behind a flag, so exposure is controlled and reversible without another deploy',
      'Deploys can then only go out on weekends, when traffic is low and a bad release reaches fewer users',
      'Releasing requires its own database migration every time, so it has to run in a separate maintenance window',
      'It makes the build faster',
    ],
    answer: 0,
    hints: ['What turns a release into a configuration change?'],
    explanation: 'With the feature behind a flag, releasing and rolling back are flag changes that take seconds, independent of the deploy pipeline. Course 45 covers the flag mechanics.',
  }),
  flashcard({
    slug: 'card-point-of-no-return',
    front: 'What is the point of no return in a rollout plan, and where should it go?',
    back: 'The first irreversible step (a dropped column, a one-way data change, a customer-visible message). It goes **last**, after every verification it depends on, so rollback stays possible as long as possible.',
    explanation: 'After the point of no return, failures are fixed by rolling forward.',
  }),
  stepsEx({
    slug: 'worked-rollout-pricing',
    title: 'Rolling out a new pricing engine',
    prompt: 'Interviewer: "You rewrote the pricing engine. 120,000 accounts, including regulated healthcare customers. How do you roll it out?"',
    steps: [
      { text: 'Ship it dark: the new engine runs behind a flag, and for a week it computes prices in **shadow** next to the old one, logging differences without affecting customers.',
        question: 'Who should see new prices first?', options: ['Internal accounts, then opt-in beta customers', 'Regulated healthcare customers, because they need it most', 'Everyone at once on a quiet day'], answer: 0 },
      { text: 'Cohorts by risk: staff accounts, opt-in beta, the free tier, standard paid plans, enterprise, then regulated customers with advance notice.',
        question: 'Stages at 1%, 5%, 25%, 100% of 120,000 accounts. Which step exposes the most new accounts?', options: ['25% to 100%: 90,000 new accounts', '1% to 5%: 4,800 new accounts', '5% to 25%: 24,000 new accounts'], answer: 0 },
      { text: 'The last jump adds 90,000 accounts at once, so add a 50% stage and hold each stage long enough to see a billing cycle\'s worth of quotes.',
        question: 'What should be decided before the first stage starts?', options: ['Abort criteria, such as quote-difference rate above 0.1% or errors above 0.5% for 15 minutes', 'Which engineer owns the launch, and who has to sign off on each stage of the rollout before it starts', 'The new pricing page design'], answer: 0 },
      { text: 'Abort criteria are written down, so a rollback is a decision already made. The old engine stays deployable until all stages pass; deleting it is the last, irreversible step. Senior extension: "Invoices already sent with new prices cannot be unsent, so the shadow week must prove parity before any invoice uses the new engine."' },
    ],
    hints: ['Shadow, cohorts, exposure, abort criteria, irreversible last.'],
    explanation: 'The plan exposes risk gradually, finds and fixes the largest jump, writes abort criteria in advance, and identifies the truly irreversible effect (sent invoices), which shapes the whole sequence.',
    skills: ['deployment'],
  }),
  withFrozen(fnEx({
    slug: 'order-cohorts',
    title: 'Order rollout cohorts by risk',
    prompt:
      'Export `orderCohorts(cohorts)`. Each cohort is `{ name, users, risk, internal, regulated }`. Sort into groups: internal cohorts first, then external non-regulated, then regulated. Inside each group sort by `risk` ascending, then `users` ascending, then name. Return the names. Do not mutate the input.',
    fn: 'orderCohorts',
    cases: [[COHORTS], [COHORTS.slice(2, 5)], [[{ name: 'b', users: 5, risk: 2, internal: false, regulated: false }, { name: 'a', users: 5, risk: 2, internal: false, regulated: false }]]].map((args) => ({ args, expect: orderCohorts(...args) })),
    starter: S('orderCohorts(cohorts)'),
    solution: sol([orderCohorts]),
    hints: ['Map each cohort to a group number and compare that first.'],
    explanation: 'Staff go first because they forgive bugs and report them; small, low-risk opt-in groups next; the huge free tier only after that, though it is low risk, because of its size; enterprise and regulated customers last. Ordering by risk and then size gives early evidence for the least cost.',
    skills: ['deployment'],
  }), 'orderCohorts', orderCohorts, [[COHORTS]]),
  fnEx({
    slug: 'max-exposure',
    title: 'Exposure per rollout stage',
    prompt:
      'Export `maxExposure(stages, totalUsers)`. `stages` is `[{ name, pct }]` with cumulative percentages. For each stage, `users = Math.round(totalUsers * pct / 100)` and `newUsers` is the increase over the previous stage (the first stage starts from 0). Return `{ stages: [{ name, users, newUsers }], largestJump }`, where `largestJump` is the name of the stage with the most new users (the first on ties), or `null` with no stages.',
    fn: 'maxExposure',
    cases: [[STAGES, 120000], [[{ name: 'canary', pct: 5 }, { name: 'all', pct: 100 }], 2000000], [[{ name: 'a', pct: 25 }, { name: 'b', pct: 50 }, { name: 'c', pct: 75 }, { name: 'd', pct: 100 }], 400], [[], 10]].map((args) => ({ args, expect: maxExposure(...args) })),
    starter: S('maxExposure(stages, totalUsers)'),
    solution: sol([maxExposure]),
    hints: ['Keep the previous stage\'s user count as you map.'],
    explanation: 'The largest jump is where a bug that slipped through earlier stages hits the most new people at once. In the 120,000-account plan it is the final 50% to 100% step; in the two-step plan it is 1.9 million users at once, which is why "canary then everyone" is a weak rollout answer.',
    skills: ['deployment'],
  }),
  fnEx({
    slug: 'recovery-path',
    tier: 'core',
    title: 'Roll back or roll forward?',
    prompt:
      'Export `recoveryPath(steps, failedIndex)`. `steps` is `[{ name, reversible }]`; steps before `failedIndex` completed and the step at `failedIndex` failed (it may be partly applied). If any of those touched steps is irreversible, return `{ action: \'roll-forward\', undo: [], blockedBy }` with the irreversible names in plan order. Otherwise return `{ action: \'roll-back\', undo, blockedBy: [] }` where `undo` lists the touched steps from the failed one back to the first.',
    fn: 'recoveryPath',
    cases: [
      [[{ name: 'deploy-dark', reversible: true }, { name: 'enable-flag-5pct', reversible: true }, { name: 'migrate-data', reversible: true }], 2],
      [[{ name: 'add-column', reversible: true }, { name: 'drop-old-table', reversible: false }, { name: 'switch-reads', reversible: true }], 2],
      [[{ name: 'send-announcement', reversible: false }, { name: 'enable', reversible: true }], 0],
      [[{ name: 'a', reversible: true }], 0],
    ].map((args) => ({ args, expect: recoveryPath(...args) })),
    starter: S('recoveryPath(steps, failedIndex)'),
    solution: sol([recoveryPath]),
    hints: ['Include the failed step itself in the touched list.'],
    explanation: 'In the second plan the old table was dropped before reads were switched, so a read failure can only be fixed forward, under pressure. In the third, the announcement email went out first and cannot be recalled. The function makes the design point concrete: ordering decides whether rollback is even an option.',
    skills: ['deployment'],
    reviewOf: ref(M, 'rollout-plan', 'irreversible-last'),
  }),
  outputEx({
    slug: 'output-exposure',
    title: 'Where the risk concentrates',
    code: code`
      const total = 80000;
      const stages = [['canary', 1], ['early', 10], ['all', 100]];
      let prev = 0;
      for (const [name, pct] of stages) {
        const users = Math.round(total * pct / 100);
        console.log(name + ': ' + users + ' users (+' + (users - prev) + ')');
        prev = users;
      }`,
    hints: ['Subtract the previous stage each time.'],
    explanation: 'The canary exposes 800 users and the early stage adds 7,200, but the last step adds 72,000 at once. A bug that hides until real volume appears would land on almost everyone in one move; add a 50% stage.',
  }),
  parsonsEx({
    slug: 'parsons-recovery',
    title: 'Back or forward',
    prompt: 'Arrange the lines into `decide(steps, failedIndex)`, which returns `\'roll-forward\'` if any touched step is irreversible, else `\'roll-back\'`.',
    lines: [
      'function decide(steps, failedIndex) {',
      '  const touched = steps.slice(0, failedIndex + 1);',
      '  const oneWay = touched.filter((s) => !s.reversible);',
      "  if (oneWay.length > 0) return 'roll-forward';",
      "  return 'roll-back';",
      '}',
    ],
    distractors: ['  const touched = steps.slice(0, failedIndex);'],
    hints: ['Is the failed step itself touched?'],
    explanation: 'The touched steps include the failed one, because it may be partly applied; then any one-way step among them forces a roll-forward. The distractor leaves out the failed step, so a half-applied irreversible step would be ignored.',
  }),
  spotEx({
    slug: 'spot-largest-jump',
    title: 'The jump that is never flagged',
    prompt: 'For stages 1%, 10%, 100% of 50,000 users, `largestJump` returns `\'canary\'` (500 users) instead of `\'all\'` (45,000 new users). Click the buggy line.',
    code: code`
      function largestJump(stages, total) {
        let prev = 0;
        let best = null;
        for (const s of stages) {
          const users = Math.round(total * s.pct / 100);
          const added = users - prev;
          if (!best || added < best.added) best = { name: s.name, added };
          prev = users;
        }
        return best.name;
      }`,
    bugLines: [7],
    hints: ['Which comparison finds a maximum?'],
    explanation: 'Line 7 keeps the stage with the **fewest** new users. The comparison must be `added > best.added` to find the largest jump. With `<` the first, smallest stage always wins, so the riskiest step in the plan is never flagged.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-rollout-stage',
    title: 'Rollout stage to purpose',
    prompt: 'Match each part of a rollout plan with what it is for.',
    pairs: [
      ['Shadow mode', 'Compare outputs without affecting users'],
      ['Internal cohort', 'Find obvious bugs on forgiving users'],
      ['Written abort criteria', 'Make rollback a pre-made decision'],
      ['Extra intermediate stage', 'Shrink the largest exposure jump'],
      ['Destructive step at the end', 'Keep rollback possible for longest'],
    ],
    hints: ['Each part reduces risk in a different way.'],
    explanation: 'Shadow mode gathers evidence with zero exposure, internal users absorb early bugs, abort criteria remove debate during an incident, intermediate stages cap the blast radius, and putting destructive steps last preserves the option to roll back.',
  }),
  quiz({
    slug: 'quiz-senior-rollout',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "How would you roll out the new search ranking?" Which answer is the strongest senior answer?',
    options: [
      'Run it in shadow for a week to compare results, then staff, opt-in, 5%, 25%, 50%, all, with click-through and zero-result rate as written abort criteria. The old ranking stays deployable until the last stage passes.',
      'Build a dedicated experimentation platform with multi-armed bandits, per-user model training and a new event pipeline, so every future ranking change can be rolled out automatically without anyone watching.',
      'Deploy it to a canary server first and check the logs for errors and slow queries. If there are no errors after a full hour, roll it out to all the servers and keep an eye on the error dashboards during the next day.',
      'Release it to everyone on a Monday morning, when the whole team is in the office and can respond quickly, and roll back the deploy if customers start complaining about the search results to support or the click-through rate drops.',
    ],
    answer: 0,
    hints: ['Look for evidence before exposure, staged cohorts and pre-written criteria.'],
    explanation: 'The first answer gathers evidence without exposure, stages cohorts, uses product metrics as abort criteria (a ranking bug throws no errors), and keeps rollback cheap. The canary answer is a reasonable mid answer but only watches errors. Releasing to everyone relies on complaints. The bandit platform is over-engineered for one change.',
  }),
  writtenEx({
    slug: 'written-rollout-plan',
    title: 'Mock answer: the rollout plan',
    difficulty: 2,
    tier: 'core',
    prompt:
      '**Interviewer:** "You redesigned how notifications are batched: instead of one email per event, users get a digest. 2 million users, some on enterprise contracts that specify notification behavior. How do you roll it out?"\n\n' +
      'Write your plan (8-12 sentences) with cohorts, stages with numbers, abort criteria, and what cannot be undone.',
    starter: 'Before exposure:\n\nCohorts and stages:\n\nAbort criteria:\n\nIrreversible parts:\n',
    solution:
      'Before anyone sees it, I would ship the digest builder dark and run it in shadow for a few days: it computes the digest each user would get and logs counts, while users still receive per-event emails, so I can compare volumes and catch empty or giant digests. Then I would release by cohort: staff accounts, then users who opted into a beta, then free users in stages of 1% (20,000), 10%, 25%, 50% and 100%, and paid plans after free users. Enterprise accounts go last and only after their account managers confirm the contract allows digests, with a per-tenant override to keep per-event emails. Abort criteria are written before the first stage: unsubscribe rate more than 20% above baseline, spam complaints above 0.1%, or digest send failures above 1% for an hour roll the stage back by flipping the flag. The irreversible part is the emails themselves: once a digest is sent it cannot be unsent, and a bug that drops events from digests means users miss notifications for good. So the shadow phase must prove that every event appears in some digest, and during the rollout I would keep a reconciliation that counts events in versus events mailed per user. Rolling back the flag restores per-event emails immediately, and the old code path stays in place until the full rollout has held for two weeks.',
    rubric: rubric([
      ['mid-dark', 'Mid bar: ships dark or in shadow before any user exposure.'],
      ['mid-cohorts', 'Mid bar: orders cohorts by risk, with enterprise or contract customers last.'],
      ['mid-stages', 'Mid bar: uses several stages with numbers, not a canary followed by 100%.'],
      ['mid-abort', 'Mid bar: states abort criteria with thresholds before starting.'],
      ['senior-irreversible', 'Senior bar: identifies what cannot be undone (sent emails, missed events) and designs verification for it.'],
      ['senior-contract', 'Senior bar: handles contractual or tenant-specific behavior with overrides and account-team involvement.'],
    ]),
    hints: ['What exactly can never be rolled back here?'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior detail is spotting the irreversible effect (sent and missed emails) and shaping verification around it.',
    skills: ['deployment'],
    reviewOf: ref(M, 'rollout-plan', 'written-one-way-migration'),
  }),
  writtenEx({
    slug: 'written-one-way-migration',
    title: 'Senior follow-up: a rollout with a one-way step',
    prompt:
      '**Interviewer:** "The new billing model also needs a data migration: every subscription is converted from a per-seat price to a usage-based plan, and the old price columns are dropped at the end. The conversion is lossy: you cannot rebuild the per-seat price from the new plan. Sequence it, and tell me what happens if something goes wrong at each stage."\n\n' +
      'Write the plan (10-14 sentences): the order of steps, verification gates, the point of no return, and roll-back versus roll-forward at each stage.',
    starter: 'Steps in order:\n\nVerification gates:\n\nPoint of no return:\n\nIf it fails before / after:\n',
    solution:
      'The key fact is that the conversion is lossy, so the plan must keep the old data until the new model is proven, and put the drop at the very end. Step 1: add the new plan columns (an additive, reversible migration). Step 2: deploy code that writes both the old per-seat price and the new plan on every change, behind a flag. Step 3: backfill the new plan for existing subscriptions in batches, without touching the old columns, and keep a snapshot table of the old prices as an extra safety copy. Gate 1: a verification job recomputes a sample of invoices under both models and compares them with the finance-approved expectations; the abort criterion is any unexplained difference. Step 4: switch invoice generation to the new model by cohort, internal accounts first, enterprise last; until invoices are sent this is reversible by flipping the flag back. Gate 2: one full billing cycle per cohort with no disputes above baseline and reconciliation clean. The point of no return is not the column drop but the first invoice sent under the new model, because a customer has seen it; so before that I would rehearse on a copy of production and get finance sign-off. If anything fails before Gate 2, I roll back by flipping reads and invoices to the old columns, which are still complete because of dual writes. After invoices are sent, failures are fixed forward: credit notes, corrected invoices and customer communication, never a silent revert. Step 5, the column drop, happens only after the rollback window of at least one more cycle has passed, and the snapshot table is archived rather than deleted. Each step has an owner and the abort criteria are written in the plan before step 1 starts.',
    rubric: rubric([
      ['mid-additive-first', 'Mid bar: adds new columns and dual-writes before changing reads or dropping anything.'],
      ['mid-gates', 'Mid bar: has explicit verification gates with abort criteria between steps.'],
      ['mid-drop-last', 'Mid bar: puts the destructive drop last, after verification and a rollback window.'],
      ['senior-real-pnr', 'Senior bar: identifies the true point of no return (customer-visible invoices), not just the schema drop.'],
      ['senior-forward-plan', 'Senior bar: has a concrete roll-forward plan after that point (credit notes, communication).'],
      ['senior-safety-copy', 'Senior bar: keeps a safety copy of the lossy data and gets sign-off or rehearsal before the one-way step.'],
    ]),
    hints: ['What is irreversible besides the schema change?'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Senior answers locate the real point of no return, which is often a customer-visible effect rather than a database change, and plan the roll-forward in advance.',
    skills: ['senior-signals', 'deployment'],
  }),
  writtenEx({
    slug: 'explain-point-of-no-return',
    title: 'Explain it back: the rollout is part of the design',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why is a rollout plan part of the design, and where do the irreversible steps go in it?',
    solution: 'A design that cannot ship safely is unfinished: the plan decides who sees the change first, how much exposure each stage adds and which written metric aborts it. Irreversible steps, such as dropping the old column, go last, after the evidence they depend on, so rollback stays possible for as long as it can.',
    rubric: rubric([
      ['why', 'Gives the why: an unshippable design is unfinished; the plan controls exposure and risk.'],
      ['abort', 'Orders cohorts by risk with written abort criteria per stage.'],
      ['last', 'Puts irreversible steps last, after the verification they depend on.'],
    ]),
    hints: ['Deploy versus release, exposure, point of no return.'],
    explanation: 'Interviewers ask "how would you roll it out?" to see whether you plan for being wrong. Abort criteria and a late point of no return are that plan.',
    skills: ['deployment'],
  }),
  fnEx({
    slug: 'irreversible-last',
    title: 'Challenge: validate a rollout plan',
    difficulty: 3,
    prompt:
      'Export `irreversibleLast(plan)` returning an array of error strings (empty when the plan is valid). Each step is `{ id, kind, reversible, dependsOn?, verifies?, requiresVerified?, abortIf? }`. Walk the steps in order; for each step check, in this order:\n\n' +
      '1. Each `dependsOn` id: missing from the plan gives `\'<id>: depends on missing step <d>\'`; at the same or a later position gives `\'<id>: depends on <d> which comes later\'`.\n' +
      '2. If the step is irreversible: each id in `requiresVerified` that no **earlier** `verify` step lists in its `verifies` gives `\'<id>: runs before <v> is verified\'`.\n' +
      '3. A step with `kind === \'verify\'` and no `abortIf` entries gives `\'<id>: verify step without abort criteria\'`.\n' +
      '4. A reversible, non-verify step after the first irreversible step gives `\'<id>: reversible step after point of no return <first irreversible id>\'`.\n\n' +
      'Missing arrays count as empty.',
    fn: 'irreversibleLast',
    cases: [
      [MIGRATION],
      [BAD_MIGRATION],
      [[{ id: 'verify', kind: 'verify', reversible: true, verifies: ['x'], abortIf: ['err'] }, { id: 'x', kind: 'drop', reversible: false, requiresVerified: ['x'] }]],
      [[{ id: 'send-emails', kind: 'notify', reversible: false }, { id: 'v', kind: 'verify', reversible: true, abortIf: [] }, { id: 'flag-on', kind: 'flag', reversible: true, dependsOn: ['flag-on'] }]],
    ].map((args) => ({ args, expect: irreversibleLast(...args) })),
    starter: S('irreversibleLast(plan)'),
    solution: sol([irreversibleLast]),
    hints: [
      'Index step positions by id first.',
      'Keep a set of ids verified so far, updated after each verify step is processed.',
      'Remember the id of the first irreversible step once you pass it.',
    ],
    explanation: 'The validator encodes the rules interviewers listen for in a rollout plan: dependencies in order, every one-way step after the verification it relies on, every verification with written abort criteria, and nothing reversible after the point of no return (or rollback is an illusion). Running it on the bad plan produces the review comments you would make in a design review.',
    skills: ['deployment'],
  }),
]);

// ---------- Lesson 2: testing a design ----------

const testing = lesson('testing-a-design', '"How would you test it?" Testing a design, not just code', `
## Follow-up #5b: "How would you test this?"

Unit tests are assumed. The interviewer wants to know how you would gain confidence that the **design** works. Map each risk to the test shape that exposes it:

| risk | test shape |
|---|---|
| sustained throughput | **ramp** load test up to and past the target |
| bursts | **spike** test (sudden 5-10x) |
| leaks and slow degradation | **soak** test (hours at normal load) |
| dependency failure | **chaos** experiment with a hypothesis |
| incompatible services | **contract** tests between consumer and provider |
| wrong results from new code | **shadow** traffic or **replay** of recorded requests, diffing outputs |

A chaos experiment is a scientific test: state a **steady-state hypothesis** ("checkout success stays at or above 99% when one cache node is killed"), confirm it holds in a **baseline**, inject the fault with a small blast radius and an **abort** threshold, and conclude: held, refuted, or inconclusive.

**What you already know.** Course 19 built consumer-driven contract checks (\`check-contract\`); course 42 covers sandbox and contract tests against providers; course 31 covered shadow comparison for schema changes; course 45 covers canaries. This lesson is about choosing and combining those test shapes for a design.

**Recap.** RPO bounds data loss and RTO bounds downtime, and a backup that was never restored proves neither ([RPO and RTO](/lesson/production-architecture/backups-dr/rpo-rto)). Every trust-boundary crossing on the diagram needs authentication, authorization and validation, so that is where abuse tests go ([trust boundaries](/lesson/security-architecture/threat-modeling/trust-boundaries)). The first items retrieve both.

### Worked example: a chaos verdict

\`\`\`js
function chaosResult(h, observations) {
  const baseline = observations.filter((o) => o.phase === 'baseline');
  if (baseline.some((o) => o.value < h.atLeast))          // 1
    return { verdict: 'inconclusive' };
  const breaches = [];
  for (const o of observations) {
    if (o.phase === 'baseline') continue;
    if (o.value < h.abortBelow) return { verdict: 'aborted', at: o.minute }; // 2
    if (o.value < h.atLeast) breaches.push(o.minute);                       // 3
  }
  return { verdict: breaches.length ? 'refuted' : 'held', breaches };       // 4
}
\`\`\`

Line 1: if the system was not healthy before the fault, the experiment proves nothing. Line 2 is the safety valve: stop at once when users are hurt beyond the abort threshold. Line 3 records each minute the hypothesis failed. Line 4: a refuted hypothesis is a **success** for the experiment, because you found a weakness before a real outage did.

### Mid vs senior

| a mid answer says... | a senior answer adds... |
|---|---|
| "Load test it." | Which shape (ramp, spike, soak) for which risk, with target numbers. |
| "Do chaos engineering." | A written hypothesis, a baseline, a blast radius and an abort threshold. |
| "Integration tests between services." | Contract tests so each side can deploy independently. |
| "Test in staging." | Shadow or replayed production traffic, because staging data lies. |

### Common mistakes

- One load test at a flat rate, which finds neither bursts nor leaks.
- Running chaos without a baseline, so a failure cannot be attributed to the fault.
- No abort threshold, so the experiment becomes the outage.
- Claiming a test covers a risk it cannot expose (a spike test does not find a memory leak).

The load profiles and experiment observations below are toy data; no real load is generated.
`, [
  retrieve('production-architecture/backups-dr/rpo-rto-and-restore-tests', quiz({
    slug: 'retrieve-restore-test',
    title: 'Retrieve: proving the recovery targets',
    tier: 'core',
    prompt: 'The design claims an RPO of 15 minutes and an RTO of 1 hour for the orders database. Backups run every 15 minutes and have never been restored. Which test turns the claim into evidence?',
    options: [
      'A soak test of the backup job: run it every 15 minutes for a week and confirm that none of the runs fails',
      'A scheduled restore drill into a fresh instance: time it and check the age of the newest restored row',
      'A chaos experiment that kills one app server at peak traffic and checks that checkout stays above 99%',
      'A contract test between the backup tool and the storage bucket, pinning the API shape both sides use',
    ],
    answer: 1,
    hints: ['Which number does each target bound?'],
    explanation: 'The drill measures both targets: its duration is the real RTO and the newest restored row is the real RPO. A backup job that never fails can still produce backups that do not restore, and the chaos and contract tests answer different risks.',
    skills: ['reliability', 'testing'],
  })),
  retrieve('security-architecture/threat-modeling/boundaries-on-the-diagram', quiz({
    slug: 'retrieve-boundary-tests',
    title: 'Retrieve: where abuse tests go',
    prompt: 'The design has a public API, a partner webhook endpoint and an internal admin service. Where do abuse tests (forged tokens, another tenant\'s ids, oversized bodies) belong in the test plan?',
    options: [
      'Only at the public API, because calls between our own services and from contracted partners are already trusted',
      'At every trust-boundary crossing on the diagram, each tested for authentication, authorization and validation',
      'In the load test, because abuse is just more traffic and the rate limiter will absorb it there along with the rest',
      'Nowhere in the design tests, because a yearly external penetration test covers security for the whole system',
    ],
    answer: 1,
    hints: ['Where does data cross from less trusted to more trusted?'],
    explanation: 'Each crossing (public API, partner webhook, admin access) is where a forged or foreign request enters, so each gets its own authentication, authorization and validation tests. Partner and internal traffic are exactly where "already trusted" assumptions fail.',
    skills: ['security', 'testing'],
  })),
  quiz({
    slug: 'quiz-soak',
    prompt: 'Which test is most likely to find a slow memory leak in a new service?',
    options: ['A soak test: hours at normal load', 'A spike test to 10x for one minute', 'A contract test', 'A unit test of the memory allocator'],
    answer: 0,
    hints: ['Leaks need time, not load.'],
    explanation: 'A leak shows up as memory or latency drifting upward over hours. A short spike ends before the leak matters; a contract test checks shapes, not resource use.',
  }),
  flashcard({
    slug: 'card-chaos-parts',
    front: 'What are the parts of a chaos experiment?',
    back: 'A **steady-state hypothesis** with a metric and threshold, a **baseline** proving it holds, a **fault** with a small blast radius, an **abort** threshold, and a verdict: held, refuted, or inconclusive.',
    explanation: 'Without a hypothesis and baseline, a chaos run is just breaking things.',
  }),
  stepsEx({
    slug: 'worked-test-plan',
    title: 'Testing a ticket-booking design',
    prompt: 'Interviewer: "You designed seat booking for concerts: an API, Postgres with row locks, Redis for holds, and a payment provider. How would you test this design before a big on-sale?"',
    steps: [
      { text: 'List the risks first: sustained booking throughput, the on-sale burst, the payment provider failing, holds leaking (seats stuck), and double-selling.',
        question: 'Which test shape fits the on-sale burst?', options: ['A spike test from normal to 10x in seconds', 'A soak test overnight at the normal daily load', 'A contract test'], answer: 0 },
      { text: 'A spike test from 200 to 5,000 bookings/s checks the waiting room and lock contention. A ramp to 1.5x the target finds the sustained ceiling, and a soak test checks that expired holds are actually released over hours.',
        question: 'How do you test the payment provider failing?', options: ['A chaos experiment: inject provider timeouts for 5% of calls with a hypothesis and abort threshold', 'Ask the provider to schedule a real outage of their sandbox one afternoon so we can watch what happens', 'Skip it; providers do not fail'], answer: 0 },
      { text: 'Hypothesis: "booking success stays above 98% and no seat is sold twice while 5% of provider calls time out." Abort if success drops below 90%.',
        question: 'How do you check "never double-sell" under load?', options: ['After each load test, run an invariant query: no seat has two confirmed bookings', 'Look at the error logs', 'Trust the row locks'], answer: 0 },
      { text: 'Every load and chaos run ends with the invariant query from the correctness lesson. Senior extension: "Before the real on-sale, replay last year\'s on-sale traffic shape against a production-sized copy, because the hot-seat pattern matters more than the average rate."' },
    ],
    hints: ['Risk first, then the shape that exposes it.'],
    explanation: 'Each risk gets the test that can expose it, the chaos experiment has a hypothesis and an abort threshold, and correctness is checked with an invariant after every run. Replaying a realistic traffic shape is the senior addition.',
    skills: ['testing'],
  }),
  fnEx({
    slug: 'load-profile',
    title: 'Build a load-test profile',
    prompt:
      'Export `loadProfile(stages)` returning a per-second requests-per-second schedule. Each stage lasts `seconds`; for second `i` (0-based) inside a stage:\n\n' +
      '- `ramp` `{ from, to }`: `Math.round(from + (to - from) * (i + 1) / seconds)`;\n' +
      '- `hold` `{ rps }`: `rps`;\n' +
      '- `spike` `{ base, peak, at, length }`: `peak` when `at <= i < at + length`, else `base`.\n\n' +
      'Return `{ rps, total, peak }`: the schedule, its sum, and its maximum (0 when empty).',
    fn: 'loadProfile',
    cases: [
      [[{ shape: 'ramp', seconds: 4, from: 0, to: 400 }, { shape: 'hold', seconds: 3, rps: 400 }]],
      [[{ shape: 'spike', seconds: 6, base: 100, peak: 1000, at: 2, length: 2 }]],
      [[{ shape: 'ramp', seconds: 3, from: 300, to: 0 }, { shape: 'spike', seconds: 4, base: 50, peak: 500, at: 0, length: 1 }, { shape: 'hold', seconds: 2, rps: 75 }]],
      [[]],
    ].map((args) => ({ args, expect: loadProfile(...args) })),
    starter: S('loadProfile(stages)'),
    solution: sol([loadProfile]),
    hints: ['Loop over stages, then over seconds within each stage.', 'A ramp ends exactly at `to` on its last second.'],
    explanation: 'Profiles are how you say "test" with numbers: a ramp finds the sustained ceiling, a hold confirms stability there, and a spike checks burst handling. Writing the schedule as data also makes the test reproducible and easy to discuss.',
    skills: ['testing', 'capacity-estimation'],
  }),
  fnEx({
    slug: 'chaos-result',
    title: 'Judge a chaos experiment',
    tier: 'core',
    prompt:
      'Export `chaosResult(h, observations)`. `h` is `{ metric, atLeast, abortBelow }`; observations are `[{ minute, phase, value }]` with `phase` `\'baseline\'`, `\'fault\'` or `\'recovery\'`.\n\n' +
      '- If there are no baseline observations, or any baseline value is below `atLeast`: `{ verdict: \'inconclusive\', breaches: [], abortedAt: null }`.\n' +
      '- Otherwise walk the non-baseline observations in order. A value below `abortBelow` adds its minute to `breaches` and stops immediately with verdict `\'aborted\'` and `abortedAt` that minute. A value below `atLeast` adds its minute to `breaches`.\n' +
      '- Finish with verdict `\'refuted\'` if there were breaches, else `\'held\'`, and `abortedAt: null`.',
    fn: 'chaosResult',
    cases: [
      [{ metric: 'checkout-success', atLeast: 99, abortBelow: 95 }, [{ minute: 0, phase: 'baseline', value: 99.6 }, { minute: 1, phase: 'baseline', value: 99.5 }, { minute: 2, phase: 'fault', value: 99.2 }, { minute: 3, phase: 'fault', value: 99.1 }, { minute: 4, phase: 'recovery', value: 99.4 }]],
      [{ metric: 'checkout-success', atLeast: 99, abortBelow: 95 }, [{ minute: 0, phase: 'baseline', value: 99.6 }, { minute: 1, phase: 'fault', value: 98.1 }, { minute: 2, phase: 'fault', value: 97.5 }, { minute: 3, phase: 'recovery', value: 99.3 }]],
      [{ metric: 'checkout-success', atLeast: 99, abortBelow: 95 }, [{ minute: 0, phase: 'baseline', value: 99.6 }, { minute: 1, phase: 'fault', value: 98 }, { minute: 2, phase: 'fault', value: 91 }, { minute: 3, phase: 'fault', value: 80 }]],
      [{ metric: 'checkout-success', atLeast: 99, abortBelow: 95 }, [{ minute: 0, phase: 'baseline', value: 98.2 }, { minute: 1, phase: 'fault', value: 99.9 }]],
      [{ metric: 'checkout-success', atLeast: 99, abortBelow: 95 }, [{ minute: 0, phase: 'baseline', value: 99 }, { minute: 1, phase: 'fault', value: 99 }, { minute: 2, phase: 'fault', value: 95 }, { minute: 3, phase: 'recovery', value: 99.5 }]],
    ].map((args) => ({ args, expect: chaosResult(...args) })),
    starter: S('chaosResult(h, observations)'),
    solution: sol([chaosResult]),
    hints: ['Check the baseline before looking at the fault at all.', 'Return as soon as the abort threshold is crossed.'],
    explanation: 'A refuted hypothesis (case two) is a useful result: the fault hurt success rate more than the design claimed, before a real outage did. The abort case stops at minute 2, so minute 3 never happens in a real experiment. A failing baseline makes the run inconclusive even though the fault phase looked fine.',
    skills: ['testing', 'reliability'],
  }),
  fnEx({
    slug: 'coverage-gaps',
    title: 'Which risks does the test plan really cover?',
    prompt:
      'Export `coverageGaps(risks, plan, canCover)`. `risks` is `[{ id, kind }]`; `plan` is `[{ test, covers: [riskIds] }]`; `canCover` maps a test shape to the risk kinds it can expose. For every claimed coverage (plan entries in order, then their `covers` in order): if the test can expose that risk\'s kind, the risk is covered; otherwise record `{ test, risk }` as mismatched (unknown risks and unknown tests are mismatched too).\n\n' +
      'Return `{ uncovered, mismatched }`: ids of risks never covered, in risk order, and the mismatches.',
    fn: 'coverageGaps',
    cases: [
      [RISKS, [{ test: 'ramp', covers: ['r1', 'r2'] }, { test: 'spike', covers: ['r3'] }, { test: 'contract', covers: ['r5'] }], CAN_COVER],
      [RISKS, [{ test: 'ramp', covers: ['r1'] }, { test: 'spike', covers: ['r2'] }, { test: 'soak', covers: ['r3'] }, { test: 'chaos', covers: ['r4'] }, { test: 'contract', covers: ['r5'] }, { test: 'replay', covers: ['r6'] }], CAN_COVER],
      [RISKS.slice(0, 2), [{ test: 'shadow', covers: ['r1', 'r9'] }, { test: 'vibes', covers: ['r2'] }], CAN_COVER],
    ].map((args) => ({ args, expect: coverageGaps(...args) })),
    starter: S('coverageGaps(risks, plan, canCover)'),
    solution: sol([coverageGaps]),
    hints: ['Build a map from risk id to kind first.', 'A missing entry in `canCover` covers nothing.'],
    explanation: 'Test plans often claim more than they test: a ramp test does not exercise bursts and a spike test does not find leaks. Checking each claim against what a shape can actually expose turns "we load tested it" into an honest list of what remains untested.',
    skills: ['testing'],
  }),
  outputEx({
    slug: 'output-profile',
    title: 'A ramp then a spike',
    code: code`
      const rps = [];
      for (let i = 0; i < 4; i++) rps.push(Math.round(100 + (500 - 100) * (i + 1) / 4));
      for (let i = 0; i < 3; i++) rps.push(i === 1 ? 2000 : 500);
      console.log(rps.join(' '));
      console.log('peak', Math.max(...rps), 'total', rps.reduce((a, b) => a + b, 0));`,
    hints: ['The ramp climbs 100 per second from 100 to 500.'],
    explanation: 'The ramp prints 200, 300, 400, 500, then the spike stage holds 500 with one second at 2,000. The total is 1,400 + 3,000 = 4,400 requests. Peak and total are the two numbers you size the load generator with.',
  }),
  parsonsEx({
    slug: 'parsons-chaos',
    title: 'Baseline before verdict',
    prompt: 'Arrange the lines into `verdict(h, obs)`, which returns `\'inconclusive\'` if the baseline fails, `\'refuted\'` if any fault minute is below the hypothesis, else `\'held\'`.',
    lines: [
      'function verdict(h, obs) {',
      "  const base = obs.filter((o) => o.phase === 'baseline');",
      "  if (base.some((o) => o.value < h.atLeast)) return 'inconclusive';",
      "  if (obs.some((o) => o.phase !== 'baseline' && o.value < h.atLeast)) return 'refuted';",
      "  return 'held';",
      '}',
    ],
    hints: ['Which check must come first so a failing baseline is never called a refutation?'],
    explanation: 'The baseline check must come before the fault check: if the system was already unhealthy, a breach during the fault proves nothing about the fault. Only after a clean baseline do breaches refute the hypothesis.',
  }),
  spotEx({
    slug: 'spot-abort-ignored',
    title: 'The experiment that became the outage',
    prompt: 'During a chaos run, success rate fell to 62% for ten minutes before anyone stopped it. The abort threshold was 95%. `runExperiment` reported `\'refuted\'` at the end instead of stopping at the first value under 95. Click the buggy line.',
    code: code`
      function runExperiment(h, readings) {
        const breaches = [];
        for (const r of readings) {
          if (r.value < h.abortBelow) breaches.push(r.minute);
          if (r.value < h.atLeast) breaches.push(r.minute);
        }
        return breaches.length ? 'refuted' : 'held';
      }`,
    bugLines: [4],
    hints: ['What should happen the moment the abort threshold is crossed?'],
    explanation: 'Line 4 only records the abort breach and keeps going, so the experiment runs to the end while users are hurt. Crossing the abort threshold must stop the experiment immediately (return `\'aborted\'` and end the fault injection). It also double-counts minutes below both thresholds.',
    skills: ['debugging', 'testing'],
  }),
  matchEx({
    slug: 'match-risk-test',
    title: 'Risk to test shape',
    prompt: 'Match each risk in a design with the test that can expose it.',
    pairs: [
      ['Connection pool slowly leaks over a day', 'Soak test'],
      ['Flash sale multiplies traffic in seconds', 'Spike test'],
      ['New pricing code returns different totals', 'Shadow traffic diff'],
      ['Mobile app depends on a field the API removed', 'Consumer contract test'],
      ['Cache cluster loses a node', 'Chaos experiment'],
      ['Throughput ceiling of the new database', 'Ramp load test'],
    ],
    hints: ['Time, burst, correctness, compatibility, failure, ceiling.'],
    explanation: 'Each test shape exposes one kind of risk. Naming the pairing out loud shows the interviewer you are choosing tests for the design\'s actual risks rather than listing test types.',
    skills: ['testing'],
  }),
  quiz({
    slug: 'quiz-senior-testing',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "How would you test the new order-routing service before it takes production traffic?" Which answer is the strongest senior answer?',
    options: [
      'Replay a day of recorded orders in shadow and diff routing decisions with the old system, ramp to 2x peak and spike to 5x, soak for 8 hours, and kill a dependency with a written hypothesis and abort threshold.',
      'Build a full copy of production in a second cloud account, with a custom traffic generator, a digital twin of every downstream partner and an ML model that predicts failures before we run any real test.',
      'Write unit tests for the routing rules with good coverage, add integration tests in staging against the real database, and run a load test at our normal peak traffic level to check that the p99 latency stays fine.',
      'Deploy it to production behind a load balancer weight of 1% and watch the error rate; if errors stay low for a day, we increase the weight step by step until it handles all of the order traffic in every region.',
    ],
    answer: 0,
    hints: ['Look for realistic traffic, several load shapes, and a hypothesis-driven failure test.'],
    explanation: 'The first answer tests correctness with real recorded traffic, uses load shapes matched to risks, and runs a controlled chaos test. The unit-plus-staging answer is a reasonable mid answer but misses bursts, leaks and real data. The canary answer is a rollout, not a test. The digital-twin platform is over-engineered.',
  }),
  estimateEx({
    slug: 'est-load-target',
    title: 'Estimate the load-test target',
    tier: 'core',
    prompt: 'Normal peak is 1,500 requests per second. Marketing expects Black Friday at 8 times normal peak, and you test to 1.5 times the expected peak for headroom. **Estimate the ramp test\'s target in requests per second.**',
    unit: 'requests/s',
    answer: 18000,
    tolerance: { abs: 2000 },
    chain: '- Expected peak: 1,500 x 8 = 12,000 rps\n- With 1.5x headroom: 12,000 x 1.5 = 18,000 rps',
    decides: 'The ramp must reach about 18,000 rps (and a spike test well past it), which needs several load generators and a production-sized environment: a script on a laptop cannot find this wall.',
    skills: ['testing', 'capacity-estimation'],
  }),
  writtenEx({
    slug: 'explain-risk-to-test',
    title: 'Explain it back: a test per risk',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: how do you answer "how would you test this design?" beyond unit tests?',
    solution: 'Unit tests cannot show that a design survives load or a failing dependency, so I map each risk to the test that exposes it: ramp and spike for throughput and bursts, soak for leaks, chaos with a written hypothesis and abort threshold, contract tests between services, and shadow traffic for wrong results.',
    rubric: rubric([
      ['why', 'Gives the why: unit tests cannot expose load, failure or integration risks.'],
      ['map', 'Maps each risk to a test shape (ramp, spike, soak, chaos, contract, shadow).'],
      ['hypothesis', 'Gives chaos a hypothesis and an abort threshold.'],
    ]),
    hints: ['Risk first, then the shape of the test.'],
    explanation: 'Naming the risk before the test is what makes a test plan an argument rather than a list.',
    skills: ['testing'],
  }),
  writtenEx({
    slug: 'written-test-plan',
    title: 'Mock answer: how would you test it?',
    difficulty: 2,
    prompt:
      '**Interviewer:** "You designed a webhook delivery service: customers register URLs, events go through a queue, workers deliver with retries and signatures. How would you test this design?"\n\n' +
      'Write your answer (8-12 sentences). Map at least four risks to test shapes, with one number each.',
    starter: 'Risks:\n\nTest per risk:\n\nNumbers:\n\nWhat I check after each run:\n',
    solution:
      'I would start from the risks. Throughput: a ramp test from today\'s 300 deliveries/s to 1,000/s, to find the ceiling of the workers and the queue. Bursts: a spike from 300 to 3,000 events/s for a minute, as when a large customer bulk-imports, to see whether the queue absorbs it and how long the backlog takes to drain. Slow customer endpoints: a chaos-style test where 10% of target URLs answer after 30 seconds, with the hypothesis that delivery latency for the other customers stays under 2 seconds at p99, which tests per-endpoint concurrency limits. Leaks and stuck retries: a soak test for 12 hours at normal load with a mix of failing endpoints, checking that memory is flat and that retry schedules actually stop after the maximum attempts. Contract: customers rely on the payload shape and the signature header, so a contract test pins the payload schema and verifies signatures with a reference implementation. Correctness: after every run, an invariant check that each event was delivered or dead-lettered exactly once per subscription, using delivery logs. Each test has a target number and a pass threshold written before it runs.',
    rubric: rubric([
      ['mid-risks-first', 'Mid bar: lists risks before choosing tests.'],
      ['mid-shapes', 'Mid bar: uses at least three different load shapes (ramp, spike, soak) with numbers.'],
      ['mid-contract', 'Mid bar: includes a contract test for the payload or signature customers depend on.'],
      ['senior-slow-endpoints', 'Senior bar: tests the design\'s specific weak point (slow customer endpoints and isolation) with a hypothesis.'],
      ['senior-invariant', 'Senior bar: checks a correctness invariant after each run, not only latency and errors.'],
    ]),
    hints: ['What is special about this design\'s failure modes?'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The strongest answers test the design-specific risk (slow customer endpoints) rather than generic load.',
    skills: ['testing'],
    reviewOf: ref(M, 'testing-a-design', 'written-black-friday'),
  }),
  writtenEx({
    slug: 'written-black-friday',
    title: 'Senior follow-up: confidence for 5x without hurting users',
    prompt:
      '**Interviewer:** "Black Friday is in six weeks and will bring about 5x normal traffic. Staging is a tenth of production size and its data is synthetic. How do you get confidence that checkout survives, without testing on real users?"\n\n' +
      'Write the plan (10-14 sentences): what you test, where, how you keep it safe, and what you do with the results.',
    starter: 'Why staging is not enough:\n\nWhat I test and where:\n\nSafety:\n\nResults and decisions:\n',
    solution:
      'Staging at a tenth of the size with synthetic data cannot tell us where production breaks at 5x, because the bottlenecks (hot rows, cache hit rates, connection limits, provider quotas) depend on real data and scale. So I would test against production infrastructure in controlled ways. First, build the load model from last year\'s Black Friday: the shape over the day, the mix of browse versus checkout, and the hot products, not just a flat 5x. Second, run that model as synthetic traffic against production during low-traffic hours, using test accounts and a test payment mode, ramping in steps of 1x up to 5x and holding each step for 15 minutes, with abort criteria on real-user error rates and latency so a test that starts hurting customers stops automatically. Third, for components we cannot load directly, such as the payment provider, confirm quotas with them in writing and run a chaos experiment where a share of provider calls time out, to prove the circuit breaker and pending-payment path work. Fourth, replay recorded production requests in shadow against any new code shipped for Black Friday, diffing results, so correctness is tested too. Each run produces a bottleneck list: which component reached 70% utilization first and at what multiple. The results drive decisions: pre-scale those components, raise database connection limits with a pooler, warm caches with the top products, and freeze non-essential deploys the week before. Two weeks out, I would hold a game day with the on-call team to practice the top three failure scenarios with the runbooks. The remaining risk I would state honestly: synthetic traffic misses some real user behavior, so on the day we keep a load-shedding switch for non-essential features ready.',
    rubric: rubric([
      ['mid-staging-gap', 'Mid bar: explains why a small staging environment with synthetic data cannot answer the question.'],
      ['mid-load-model', 'Mid bar: builds the load model from real traffic shape and mix, not a flat multiplier.'],
      ['mid-steps', 'Mid bar: ramps in steps with holds and target numbers.'],
      ['senior-safe-prod', 'Senior bar: tests on production infrastructure safely (off-peak, test accounts, automatic abort on real-user metrics).'],
      ['senior-dependencies', 'Senior bar: handles third-party limits (quotas, chaos on the provider) that cannot be load tested directly.'],
      ['senior-decisions', 'Senior bar: turns results into decisions (pre-scaling, freezes, game day) and states the residual risk.'],
    ]),
    hints: ['Where does the real bottleneck live, and how can you reach it without hurting users?'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Senior answers test where the truth is (production scale and data) while bounding the risk with abort criteria, and they connect results to concrete decisions.',
    skills: ['senior-signals', 'testing'],
  }),
]);

export default module_(M, 'Change: Rolling Out and Testing the Design', [rollout, testing]);
