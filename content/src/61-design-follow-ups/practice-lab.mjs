import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Follow-Up Gauntlet course, through different teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks for one fact or rule from this course, in the order the follow-ups appear: scale, the biggest customer, failure, recovery, correctness, exactly-once, rollout and testing, and operability. **Say the answer out loud before you flip.** Follow-ups arrive without warning in an interview, so the useful skill is producing the rule and its number on demand.

After flipping, rate yourself honestly:

- **Again**: you could not produce it, or it was wrong.
- **Got it**: you produced it with effort.
- **Easy**: instant, in the words you would use with an interviewer.

### Worked example

Card: *When does the catch-up phase of a live tenant move converge?*

1. Commit first: "only when the tenant's change rate is below the rate we can apply changes; catch-up time is the backlog divided by the difference."
2. Flip. The back says the same and adds the backlog formula (change rate times copy time).
3. You had the condition but not the formula: **Got it**, and note the formula for next time. If you had said "it always converges eventually", that is **Again**: that belief is exactly what the interviewer is probing.

### Common mistakes

- Flipping before committing to an answer; recognition is not recall.
- Answering vaguely ("it depends") when the card asks for a rule or formula.
- Rating "Easy" for an answer you could not explain to the interviewer in one breath.
`, [
  flashcard({ slug: 'card-lab-connections', front: 'Why can scaling the app tier out to handle 10x break the database before its CPU does?', back: 'Each app server holds a connection pool, so 10x the servers means 10x the connections. 32 servers x 20 connections = 640, over a typical `max_connections` of a few hundred. The first lever is a transaction-mode pooler.', explanation: 'Horizontal scaling moves the bottleneck into a shared resource.', skills: ['scalability'] }),
  flashcard({ slug: 'card-lab-replica-rule', front: 'Which queries may move to read replicas?', back: 'Read-only queries whose staleness tolerance is at least the current replica lag. Read-your-writes paths (tolerance 0) stay on the primary.', explanation: 'The lag you can promise decides how much load replicas remove.', skills: ['consistency'] }),
  flashcard({ slug: 'card-lab-converge', front: 'When does the catch-up phase of a live tenant move converge, and how long does it take?', back: 'Only when the change rate is below the apply rate. The backlog is change rate x copy time; catch-up takes backlog / (apply rate - change rate).', explanation: 'If changes arrive as fast as you apply them, the move never finishes.', skills: ['partitioning'] }),
  flashcard({ slug: 'card-lab-rpn', front: 'How is a failure mode\'s risk priority number computed, and what does a high detectability score mean?', back: 'RPN = severity x likelihood x detectability, each 1-10. A **high** detectability score means the failure is **hard** to detect.', explanation: 'Quiet, likely failures (a slow database) usually outrank loud, rare ones (a region loss).', skills: ['failure-analysis'] }),
  flashcard({ slug: 'card-lab-inversion', front: 'What is a timeout inversion?', back: 'A service can spend longer on its callee (callee timeout x (retries + 1)) than its own caller waits for it, so the caller gives up while the work and retries continue.', explanation: 'Each level\'s worst case must fit inside its caller\'s timeout.', skills: ['reliability'] }),
  flashcard({ slug: 'card-lab-drain', front: 'How long does a backlog take to drain, and when does it never drain?', back: 'backlog / (capacity - arrival rate). If arrivals are at or above capacity, it never drains (return `null`, not Infinity).', explanation: 'Only spare capacity drains a backlog; new work keeps arriving.', skills: ['capacity-estimation'] }),
  flashcard({ slug: 'card-lab-repair-cap', front: 'Why should an automated data-repair job have a cap?', back: 'A burst of differences usually means a bug (in the code or in the reconciliation itself). Past the cap, repairs stop and a human reviews, so automation cannot mass-edit good data.', explanation: 'The cap protects you from your own repair tool.', skills: ['failure-analysis'] }),
  flashcard({ slug: 'card-lab-horizon', front: 'Besides a dedupe step after every retrying hop, what must hold for a chain to stay effectively-once?', back: 'Dedupe keys must be retained at least as long as the longest possible redelivery delay; otherwise a late duplicate is not recognized.', explanation: 'Natural keys with a permanent UNIQUE constraint have no window at all.', skills: ['delivery-semantics'] }),
  flashcard({ slug: 'card-lab-inconclusive', front: 'When is a chaos experiment inconclusive?', back: 'When the steady-state hypothesis fails during the **baseline**, before any fault is injected: the system was already unhealthy, so later breaches say nothing about the fault.', explanation: 'Always confirm the baseline before injecting.', skills: ['testing'] }),
  flashcard({ slug: 'card-lab-floor', front: 'Why does a week-over-week business alert need a baseline floor?', back: 'At quiet hours tiny volumes swing wildly (12 orders to 3 is a 75% drop), so the alert would page at night over noise. Skip hours whose baseline is below the floor.', explanation: 'The floor applies to last week\'s value, not to the current one.', skills: ['observability'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you the lines of a correct function, scrambled. In this course the functions are the small calculations behind follow-up answers: a freeze window, the top failure mode, origin calls in a cold cache, an all-or-nothing repair, a rollout order, and a triage list. Order is the logic: you cannot compare a freeze window with its budget before computing it.

Some problems include a **distractor**: a plausible line that does not belong. Leave it out.

### Worked example

Goal: \`freezePlan(lagEvents, applyPerSec, flipMs, budgetMs)\`. Scrambled:

\`\`\`js
  const ok = freezeMs <= budgetMs;
function freezePlan(lagEvents, applyPerSec, flipMs, budgetMs) {
  const freezeMs = Math.ceil(applySec * 1000) + flipMs;
  return { freezeMs, ok };
  const applySec = lagEvents / applyPerSec;
}
\`\`\`

Reasoning: the signature first. \`applySec\` uses only parameters, \`freezeMs\` needs \`applySec\`, \`ok\` needs \`freezeMs\`, and the return needs both. A distractor such as \`Math.ceil(applySec) + flipMs\` adds seconds to milliseconds and should be left out.

### Common mistakes

- Placing a line before the line that computes a value it uses.
- Picking the distractor that mixes units (seconds and milliseconds, GB and megabits).
- Ignoring indentation, which shows what sits inside a loop or a \`try\`.
`, [
  parsonsEx({
    slug: 'parsons-lab-freeze',
    title: 'A freeze window and its budget',
    prompt: 'Arrange the lines into `freezePlan(lagEvents, applyPerSec, flipMs, budgetMs)`, returning the freeze length in ms and whether it fits the budget.',
    lines: [
      'function freezePlan(lagEvents, applyPerSec, flipMs, budgetMs) {',
      '  const applySec = lagEvents / applyPerSec;',
      '  const freezeMs = Math.ceil(applySec * 1000) + flipMs;',
      '  const ok = freezeMs <= budgetMs;',
      '  return { freezeMs, ok };',
      '}',
    ],
    distractors: ['  const freezeMs = Math.ceil(applySec) + flipMs;'],
    hints: ['Seconds must become milliseconds before adding the flip time.'],
    explanation: 'Each line uses the one before it: apply time from the lag, freeze length from the apply time plus the flip, then the budget check. The distractor adds seconds to milliseconds, which makes every freeze look about 1,000 times shorter than it is.',
  }),
  parsonsEx({
    slug: 'parsons-lab-top-risk',
    title: 'The failure mode to discuss first',
    prompt: 'Arrange the lines into `topRisk(rows)`, returning the id of the row with the highest severity x likelihood x detectability, or `null`.',
    lines: [
      'function topRisk(rows) {',
      '  const scored = rows.map((r) => ({ id: r.id, rpn: r.severity * r.likelihood * r.detectability }));',
      '  scored.sort((a, b) => b.rpn - a.rpn);',
      '  const top = scored[0];',
      '  return top ? top.id : null;',
      '}',
    ],
    distractors: ['  scored.sort((a, b) => a.rpn - b.rpn);'],
    hints: ['The highest number must end up first.'],
    explanation: 'Score, sort descending, take the first, and handle the empty case. The distractor sorts ascending, so the "top" risk would be the least important one.',
  }),
  parsonsEx({
    slug: 'parsons-lab-cold-tick',
    title: 'One tick of a cold cache',
    prompt: 'Arrange the lines into `originCalls(keys, cached)`: count origin calls for one tick without coalescing, the count with coalescing, and cache the missed keys.',
    lines: [
      'function originCalls(keys, cached) {',
      '  const missed = keys.filter((k) => !cached.has(k));',
      '  const unique = new Set(missed);',
      '  for (const k of unique) cached.add(k);',
      '  return { origin: missed.length, coalesced: unique.size };',
      '}',
    ],
    distractors: ['  const missed = keys.filter((k) => cached.has(k));'],
    hints: ['A miss is a key the cache does not have yet.'],
    explanation: 'Misses first, then the distinct missed keys (what single-flight coalescing would fetch), then cache them, then report both counts. The distractor counts hits as misses.',
  }),
  parsonsEx({
    slug: 'parsons-lab-repair-tx',
    title: 'All-or-nothing repairs',
    prompt: 'Arrange the lines into `applyRepairs(db, repairs)` so a failure in any repair rolls back the whole batch and is rethrown. `applyOne` is given.',
    lines: [
      'function applyRepairs(db, repairs) {',
      "  db.exec('BEGIN');",
      '  try {',
      '    for (const r of repairs) applyOne(db, r);',
      "    db.exec('COMMIT');",
      '  } catch (err) {',
      "    db.exec('ROLLBACK');",
      '    throw err;',
      '  }',
      '}',
    ],
    distractors: ['    return err;'],
    hints: ['Roll back before rethrowing; a statement after `throw` never runs.'],
    explanation: 'The transaction opens before the loop, commits only if every repair succeeded, and on any error rolls back and rethrows so the caller knows. The distractor swallows the error, so a failed repair batch would look like a success.',
  }),
  parsonsEx({
    slug: 'parsons-lab-cohorts',
    title: 'A rollout order',
    prompt: 'Arrange the lines into `rolloutOrder(cohorts)`: internal first, regulated last, lower risk earlier, without mutating the input.',
    lines: [
      'function rolloutOrder(cohorts) {',
      '  const group = (c) => (c.internal ? 0 : c.regulated ? 2 : 1);',
      '  const sorted = [...cohorts].sort((a, b) => group(a) - group(b) || a.risk - b.risk);',
      '  const names = sorted.map((c) => c.name);',
      '  return names;',
      '}',
    ],
    distractors: ['  const sorted = cohorts.sort((a, b) => group(a) - group(b) || a.risk - b.risk);'],
    hints: ['`sort` reorders the array it is called on.'],
    explanation: 'The group function comes first because the sort uses it; the copy is sorted, then mapped to names. The distractor sorts the caller\'s array in place, a quiet mutation bug.',
  }),
  parsonsEx({
    slug: 'parsons-lab-rollbacks',
    title: 'Rollback actions with evidence',
    prompt: 'Arrange the lines into `rollbackActions(changes, errorRatePct)`: changes from the last 60 minutes, most recent first, each as an action string citing its evidence.',
    lines: [
      'function rollbackActions(changes, errorRatePct) {',
      '  const recent = changes.filter((c) => c.minutesAgo <= 60);',
      '  const ordered = [...recent].sort((a, b) => a.minutesAgo - b.minutesAgo);',
      "  const actions = ordered.map((c) => 'roll back ' + c.name + ' (' + c.minutesAgo + ' min ago, errors ' + errorRatePct + '%)');",
      '  return actions;',
      '}',
    ],
    distractors: ['  const recent = changes.filter((c) => c.minutesAgo >= 60);'],
    hints: ['Which changes are suspects at 3am?'],
    explanation: 'Filter to recent changes, order the most recent first (the likeliest suspect), then format each with its evidence. The distractor keeps only old changes, so the deploy from 18 minutes ago would never be rolled back.',
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the missing piece

Each problem shows almost-finished code or a sentence from a follow-up answer with a few blanks. Each blank is **one decision**: a comparison, an operator, a SQL keyword, or the key word in an answer structure. These are the details that flip an answer from right to wrong: \`>=\` or \`<=\` for replica staleness, \`min\` or \`max\` for nested timeouts, LEFT or inner join for an invariant query.

Prose blanks (text mode) are case-insensitive and accept common variants; code blanks are case-sensitive and ignore spacing.

### Worked example

\`\`\`js
const attempt = Math.___(hop.timeoutMs, innerGiveUp);
\`\`\`

Reasoning: an attempt ends either when this hop's timeout fires or when the inner call gives up, **whichever happens first**, so the blank is \`min\`. Choosing \`max\` would make every outer attempt wait for the slowest possibility and overstate the user's wait.

### Common mistakes

- Filling a whole expression where one token is asked for.
- Choosing a value that runs but changes the meaning (\`max\` instead of \`min\`).
- Ignoring the surrounding lines, which usually decide the answer.
- Mixing up which side of a comparison is the baseline and which is the current value.
`, [
  fillEx({
    slug: 'fill-lab-replica',
    title: 'Replica eligibility',
    prompt: 'Complete the rule that decides whether a query may read from a replica that is `lagMs` behind.',
    template: 'const eligible = q.readOnly ___ q.maxStalenessMs ___ lagMs;',
    blanks: [['&&'], ['>=']],
    hints: ['Both conditions must hold; tolerance must cover the lag.'],
    explanation: 'A query must be read-only and must tolerate at least the current lag, so `&&` and `>=`. With `<=` you would send exactly the staleness-intolerant queries to the replica.',
  }),
  fillEx({
    slug: 'fill-lab-move-phases',
    title: 'The live move',
    mode: 'text',
    prompt: 'Fill in the phases of a zero-downtime tenant move.',
    template: 'Start capturing changes, copy the rows, ___ up by replaying the captured changes, ___ writes briefly once the lag is small, then ___ the routing.',
    blanks: [['catch'], ['freeze', 'pause', 'block'], ['flip', 'switch', 'cut over']],
    hints: ['Copy, catch up, freeze, flip.'],
    explanation: 'Capture comes first so nothing written during the copy is lost; catch-up closes most of the gap; the freeze drains the last seconds of lag; the flip routes the tenant to its new home.',
  }),
  fillEx({
    slug: 'fill-lab-grid',
    title: 'The failure-mode grid',
    mode: 'text',
    prompt: 'Fill in the structure for "what if this dies?".',
    template: 'For each dependency, consider dead, ___ and wrong. For each mode, ask how we ___ it, what the user sees, and what the mitigation is.',
    blanks: [['slow'], ['detect', 'notice', 'spot']],
    hints: ['The mode that is worse than dead.'],
    explanation: 'Dead, slow and wrong are the three modes, and detection, user impact and mitigation are the three questions. Slow is often the most dangerous because it holds threads.',
  }),
  fillEx({
    slug: 'fill-lab-give-up',
    title: 'Nested timeouts',
    prompt: 'Complete one step of the give-up calculation, working from the innermost call outward.',
    template: 'const attempt = Math.___(hop.timeoutMs, inner);\ninner = attempt * (hop.retries ___ 1);',
    blanks: [['min'], ['+']],
    hints: ['Whichever ends first; retries plus the first attempt.'],
    explanation: 'An attempt ends at this hop\'s timeout or when the inner call gives up, whichever is first, and the hop makes `retries + 1` attempts in total.',
  }),
  fillEx({
    slug: 'fill-lab-invariant-sql',
    title: 'An invariant query',
    prompt: 'Complete the query that reports orders whose total differs from the sum of their lines, including orders with no lines.',
    template: "SELECT o.id FROM orders o ___ JOIN order_lines l ON l.order_id = o.id\nGROUP BY o.id HAVING o.total_cents <> ___(SUM(l.amount_cents), 0)",
    blanks: [['LEFT', 'left', 'LEFT OUTER', 'left outer'], ['COALESCE', 'coalesce', 'IFNULL', 'ifnull']],
    hints: ['Orders with no lines must survive the join, and their sum must become 0.'],
    explanation: 'A LEFT JOIN keeps orders with no lines, and COALESCE turns their NULL sum into 0 so the comparison can flag them.',
  }),
  fillEx({
    slug: 'fill-lab-horizon',
    title: 'The dedupe horizon',
    prompt: 'Complete the check that a dedupe store keeps keys long enough.',
    template: 'function horizonOk(retentionMs, maxRedeliveryMs) {\n  return retentionMs ___ maxRedeliveryMs;\n}',
    blanks: [['>=']],
    hints: ['A key must still exist when the latest duplicate arrives.'],
    explanation: 'Retention must be at least the longest redelivery delay; equal is enough because the key still exists when the last possible duplicate arrives.',
  }),
  fillEx({
    slug: 'fill-lab-pnr',
    title: 'The point of no return',
    mode: 'text',
    prompt: 'Fill in the rollout rule.',
    template: 'Put the ___ steps last, after the verification they depend on. Once one has run, failures are fixed by rolling ___.',
    blanks: [['irreversible', 'one-way', 'destructive'], ['forward']],
    hints: ['What can you not undo, and what is left after it?'],
    explanation: 'One-way steps go last so rollback stays possible as long as possible; after the point of no return the only way out is forward.',
  }),
  fillEx({
    slug: 'fill-lab-band',
    title: 'Leaving the normal band',
    prompt: 'Complete the deviation test for metrics that may move up (latency) or down (success rate).',
    template: "const out = b.dir === 'down' ? v < b.mean ___ k * b.sigma : v > b.mean ___ k * b.sigma;",
    blanks: [['-'], ['+']],
    hints: ['Down-metrics fall below the lower edge; up-metrics rise above the upper edge.'],
    explanation: 'The band is mean plus or minus k standard deviations: a success rate deviates below `mean - k * sigma`, a latency above `mean + k * sigma`.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the line that causes the symptom

Each problem gives a symptom (an input and the wrong result) and a short function from this course: connection math, shard rebalancing, drain time, repair caps, plan validation, alert quality. Click the line that **causes** the wrong result, which may not be where it shows.

### Worked example

Symptom: \`drainTime(120000, 1000, 800)\` returns 120 seconds, but the queue takes 10 minutes to empty.

\`\`\`js
function drainTime(backlog, capacity, arrivals) {
  if (capacity <= arrivals) return null;
  return Math.ceil(backlog / capacity);
}
\`\`\`

Reasoning: the guard on line 2 is right. Line 3 divides by total capacity, ignoring that 800 new jobs arrive every second; only the spare 200 per second drains the backlog. The bug is line 3, and the correct answer is 600 seconds.

### Common mistakes

- Clicking the return line when the wrong value was computed earlier.
- Stopping at the first suspicious line without checking that it explains the exact number in the symptom.
- Missing a comparison that is off by one (\`>\` versus \`>=\`), which is where caps and thresholds usually break.
`, [
  spotEx({
    slug: 'spot-lab-pools',
    title: 'Connections that never overflow',
    prompt: '`connectionsNeeded(32, 20, 300)` reports `{ total: 20, overflow: 0 }`, so the plan says 32 app servers are fine. They need 640 connections. Click the buggy line.',
    code: code`
      function connectionsNeeded(instances, poolSize, maxConn) {
        const total = poolSize;
        const overflow = Math.max(0, total - maxConn);
        return { total, overflow };
      }`,
    bugLines: [2],
    hints: ['Where is `instances` used?'],
    explanation: 'Line 2 counts one pool instead of one pool per instance. With `instances * poolSize` the total is 640 and the overflow is 340, which is the first wall at 10x.',
    skills: ['debugging', 'scalability'],
  }),
  spotEx({
    slug: 'spot-lab-rebalance-target',
    title: 'A rebalance that overfills a shard',
    prompt: 'With shards at loads 105, 30 and 55 and a cap of 80, `pickTarget` sends the tenant to the shard at 55 instead of the one at 30, pushing it over the cap. Click the buggy line.',
    code: code`
      function pickTarget(shards, overId) {
        const load = (s) => s.tenants.reduce((sum, t) => sum + t.load, 0);
        const others = shards.filter((s) => s.id !== overId);
        others.sort((a, b) => load(b) - load(a));
        return others[0];
      }`,
    bugLines: [4],
    hints: ['Which shard has the most room?'],
    explanation: 'Line 4 sorts the other shards from most to least loaded, so the fullest one is picked. The target should be the least loaded shard: `load(a) - load(b)`.',
    skills: ['debugging', 'partitioning'],
  }),
  spotEx({
    slug: 'spot-lab-drain',
    title: 'A backlog that drains too fast',
    prompt: '`drainTime(120000, 1000, 800)` returns 120 seconds; the real drain takes 600. Click the buggy line.',
    code: code`
      function drainTime(backlog, capacity, arrivals) {
        if (capacity <= arrivals) return null;
        return Math.ceil(backlog / capacity);
      }`,
    bugLines: [3],
    hints: ['New jobs keep arriving while you drain.'],
    explanation: 'Line 3 divides by total capacity. Only the spare capacity (1,000 - 800 = 200 per second) drains the backlog, giving 600 seconds.',
    skills: ['debugging', 'capacity-estimation'],
  }),
  spotEx({
    slug: 'spot-lab-cap',
    title: 'One auto-fix too many',
    prompt: 'With `maxAutoFixes: 2`, a reconciliation run auto-fixed three records before routing the rest to review. Click the buggy line.',
    code: code`
      function capAutoFixes(actions, maxAutoFixes) {
        let count = 0;
        return actions.map((a) => {
          if (a.action !== 'auto-fix') return a;
          if (count > maxAutoFixes) return { ...a, action: 'review' };
          count++;
          return a;
        });
      }`,
    bugLines: [5],
    hints: ['After two auto-fixes, what is `count`?'],
    explanation: 'Line 5 uses `>`, so when `count` equals 2 the third auto-fix still passes. The cap must trigger at `count >= maxAutoFixes`. Off-by-one errors in caps are exactly how a safety limit fails.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-lab-verified-later',
    title: 'A plan that drops before it verifies',
    prompt: 'A plan runs `drop-old-column` before `verify-reads`, but `oneWayBeforeVerify` reports no errors. Click the buggy line.',
    code: code`
      function oneWayBeforeVerify(plan) {
        const verified = new Set(plan.filter((s) => s.kind === 'verify').flatMap((s) => s.verifies));
        const errors = [];
        for (const s of plan) {
          if (s.reversible) continue;
          for (const v of s.requiresVerified) if (!verified.has(v)) errors.push(s.id + ': ' + v);
        }
        return errors;
      }`,
    bugLines: [2],
    hints: ['Does a verification that runs later count?'],
    explanation: 'Line 2 collects verifications from the whole plan, including ones that run after the irreversible step. The set must be built while walking the plan, adding a verify step\'s ids only once it has been passed, so a drop before its verification is caught.',
    skills: ['debugging', 'deployment'],
  }),
  spotEx({
    slug: 'spot-lab-precision',
    title: 'Precision computed against incidents',
    prompt: 'With 5 alerts (2 of them during incidents) and 3 incidents, `precisionPct` reports 67% instead of 40%, so the team believes the pager is mostly accurate. Click the buggy line.',
    code: code`
      function precisionPct(alerts, incidents) {
        const during = (a) => incidents.some((i) => a.at >= i.start && a.at <= i.end);
        const useful = alerts.filter(during).length;
        return Math.round((useful / incidents.length) * 100);
      }`,
    bugLines: [4],
    hints: ['Precision is a share of what?'],
    explanation: 'Line 4 divides useful alerts by the number of incidents. Precision is the share of **alerts** that were useful: 2 / 5 = 40%. Dividing by incidents mixes up precision with recall.',
    skills: ['debugging', 'observability'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect related ideas

Matching problems pair items from two columns. In this course they train the associations you need when a follow-up lands: which answer structure a question calls for, which lever fits which wall, which key fits which operation, which test or alert fits which risk.

### Worked example

Left: "One tenant is 40% of traffic", "DB CPU is high, mostly reads", "640 connections against a limit of 300".
Right: "Per-tenant limits, then a dedicated shard", "Replicas and a cache for stale-tolerant reads", "A transaction-mode pooler".

Reasoning: start with the most specific pair (connections and the pooler), then the read-heavy database (replicas), and the whale gets protection first and placement second. Read each finished pair as a sentence: "for 640 connections against 300, I would add a pooler". If a sentence sounds wrong, one of your pairs is wrong.

### Common mistakes

- Matching on a shared word ("database") instead of the mechanism.
- Picking the most sophisticated option instead of the one that fits the evidence.
- Guessing the last pair by elimination without reading it back as a sentence.
`, [
  matchEx({
    slug: 'match-lab-structures',
    title: 'Follow-up to the first move of the answer',
    prompt: 'Match each follow-up with the first move of its answer structure.',
    pairs: [
      ['"What happens at 10x?"', 'Restate load and capacity per component'],
      ['"What about your biggest customer?"', 'Protect neighbors with per-tenant limits'],
      ['"What if the database dies?"', 'Walk dead, slow and wrong for it'],
      ['"How do you know the data is right?"', 'State the invariants out loud'],
      ['"How would you roll it out?"', 'Ship dark, then stage by cohort'],
      ['"It\'s 3am and checkout is slow."', 'Mitigate first, then find the first mover'],
    ],
    hints: ['Each follow-up has a structure from one lesson.'],
    explanation: 'Each follow-up has a reusable opening: measure, protect, enumerate, state invariants, separate deploy from release, mitigate. Starting with the structure buys you time and shows the interviewer a method.',
  }),
  matchEx({
    slug: 'match-lab-walls',
    title: 'The wall and the lever',
    prompt: 'Match each scaling observation with the lever you would name first.',
    pairs: [
      ['Pooled connections exceed max_connections', 'Transaction-mode pooler'],
      ['DB CPU high, 85% of it stale-tolerant reads', 'Read replicas and a cache'],
      ['One primary near its write limit', 'Partition by tenant'],
      ['One failure takes down every tenant', 'Cells'],
      ['Slow synchronous work inside requests', 'Async offload to a queue'],
    ],
    hints: ['Name the mechanism of the wall first.'],
    explanation: 'Each lever addresses one mechanism: connection count, read load, write load, blast radius and request latency. Proposing a lever that does not match the wall (sharding for read load) is a common way answers go wrong.',
    skills: ['scalability'],
  }),
  matchEx({
    slug: 'match-lab-keys',
    title: 'Operation to idempotency key',
    prompt: 'Match each operation with the key that defines "the same request".',
    pairs: [
      ['A user may legitimately place two identical orders', 'A client-generated key per intent'],
      ['Change my email address to x', 'A hash of the user and the payload'],
      ['Charge a tenant for October', 'A natural key with a UNIQUE constraint'],
      ['A background job step that may rerun', 'The job id plus the step name'],
    ],
    hints: ['Can a real user repeat it on purpose?'],
    explanation: 'If repeats can be legitimate, only the client knows whether two requests are one intent. Setting changes can be deduplicated by payload; scheduled money movements have a natural business key; job steps are keyed by the job.',
    skills: ['idempotency'],
  }),
  matchEx({
    slug: 'match-lab-terms',
    title: 'Testing and alerting terms',
    prompt: 'Match each term with what it means.',
    pairs: [
      ['Soak test', 'Hours at normal load to expose leaks'],
      ['Abort criteria', 'Thresholds written before a rollout or experiment'],
      ['Journey SLI', 'Share of users completing a goal end to end'],
      ['Baseline floor', 'Skip comparisons where last week was tiny'],
      ['Fast burn-rate page', 'Error budget being spent quickly'],
    ],
    hints: ['Each term is one tool from the last two modules.'],
    explanation: 'These are the tools that make "how would you test it" and "how would you know it broke" answers concrete: the right test shape, decisions made in advance, user-level measurement, noise control and urgency-based paging.',
    skills: ['testing', 'observability'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved follow-up

A worked example walks through an answer one step at a time. At each checkpoint, **predict the next move before you reveal it**, as if the interviewer had just asked. A wrong prediction shows which structure needs practice.

These examples chain follow-ups the way a real second half of a round does: one design, several questions in a row.

### Worked example

Prompt: "Your design handles today's traffic. What breaks first at 10x?"

1. Predict the first move: restate today's numbers per component.
2. Then multiply, including connections and fan-out, and name the first wall with a number.
3. Then the cheapest lever, the next wall, and what you would not do yet.

The value is in the prediction: if you would have jumped straight to "shard the database", the checkpoint catches it.

### Common mistakes

- Clicking through without predicting, which turns practice into reading.
- Checking only whether your answer matched, not whether your reasoning did.
- Skipping the final step, which usually contains the senior extension worth repeating in your own answers.
`, [
  stepsEx({
    slug: 'worked-lab-gauntlet',
    title: 'Three follow-ups on one design',
    prompt: 'You designed a B2B scheduling SaaS: 6 stateless app servers, one Postgres primary with a replica, Redis, and a reminder-email queue. The interviewer fires three follow-ups in a row.',
    steps: [
      { text: '**"What happens at 10x?"** Today: app tier at 45%, Postgres at 50% CPU (70% reads), 6 x 25 = 150 connections of 400.',
        question: 'What is the first wall at 10x?', options: ['Connections: about 60 servers x 25 = 1,500, far over 400', 'Redis memory', 'The reminder queue'], answer: 0 },
      { text: 'A pooler first; then reads (70% of a 500% CPU load) go to replicas and the cache for stale-tolerant views; writes at about 150% of one primary mean a tenant partition plan must start now.',
        question: '**"One customer is now 35% of traffic."** First action?', options: ['Per-tenant concurrency limits so others recover', 'Shard everything by tenant immediately, before measuring the load', 'Ask the customer to slow down their reminder sends'], answer: 0 },
      { text: 'Limits first, then a live move of that tenant to its own database: copy, catch up (converges because its change rate is far below the copy rate), a few seconds of write freeze, flip.',
        question: '**"And if Postgres is slow, not down?"** What protects the app servers?', options: ['Statement timeouts and a bounded pool, so slow queries cannot hold every worker', 'More app servers', 'A bigger Redis'], answer: 0 },
      { text: 'Slow is worse than dead: timeouts on every query, a bulkhead for the heavy reports, and reminders that queue and send later. Each answer reused a structure: measure, protect then place, dead/slow/wrong.' },
    ],
    hints: ['Connections, then protection, then timeouts.'],
    explanation: 'The chain shows how follow-ups build on each other and how each answer is a structure applied to the same design. Practicing them in a row is closer to the real round than practicing them one at a time.',
    skills: ['system-design'],
  }),
  stepsEx({
    slug: 'worked-lab-recon-burst',
    title: 'A reconciliation burst',
    prompt: 'Interviewer: "Your hourly payment reconciliation usually finds 2 differences. This hour it found 340, mostly status mismatches, right after a release. Your repair job auto-fixes status mismatches. What happens?"',
    steps: [
      { text: 'The policy caps auto-fixes at 20 per run.',
        question: 'What should happen to the other 320 auto-fixable differences?', options: ['They go to review, and the cap raises an alert', 'They are auto-fixed anyway by the next reconciliation run', 'They are deleted'], answer: 0 },
      { text: 'The cap converts the rest to review and pages: a burst after a release suggests a bug, not drift.',
        question: 'What is the first investigation step?', options: ['Compare a sample of differences with the release diff to see which side is wrong', 'Re-run the auto-fix with a higher cap so that every one of the mismatches is repaired today', 'Turn off reconciliation'], answer: 0 },
      { text: 'The sample shows the new release maps the provider\'s "requires_capture" status to "failed". Our records are wrong, the provider is right.',
        question: 'How are the records repaired?', options: ['An audited, idempotent batch, checked on a handful of rows first', 'Manual SQL in production by whoever is on call, without a review', 'Leave them; the next run will fix them'], answer: 0 },
      { text: 'Fix the mapping, roll the release forward, run the audited repair in stages, and add a post-release invariant check on new payments so the next mapping bug is found in minutes. The cap did its job: it stopped automation from repeating the bug at scale.' },
    ],
    hints: ['A burst means a bug; caps buy time to find it.'],
    explanation: 'This combines the repair-plan cap, source-of-truth reasoning and safe, audited repair from the correctness module. The senior move is treating the repair tool itself as something that needs guardrails.',
    skills: ['failure-analysis'],
  }),
  stepsEx({
    slug: 'worked-lab-migration-rollout',
    title: 'Rolling out a column split, and testing it',
    prompt: 'Interviewer: "You are splitting `customers.name` into `first_name` and `last_name`, and the old column will be dropped. 3 million rows. How do you roll it out and how do you test it?"',
    steps: [
      { text: 'Steps: add the new columns, dual-write, backfill in batches, verify, switch reads behind a flag, verify reads, then drop the old column.',
        question: 'Which step is the point of no return?', options: ['Dropping the old column', 'Adding the new columns', 'Switching reads behind the flag'], answer: 0 },
      { text: 'Everything before the drop can be rolled back by flipping the flag; the drop goes last, after both verifications, with written abort criteria (mismatch count above 0, read errors above 0.5%).',
        question: 'How do you test that the split is correct for real names?', options: ['Replay or shadow-compare: rebuild the full name from the parts for every row and diff it', 'A unit test with "John Smith"', 'A spike load test'], answer: 0 },
      { text: 'A verification job compares `first_name + \' \' + last_name` with the old column for all 3 million rows and reports mismatches (names with prefixes, single names, extra spaces).',
        question: 'The verification finds 4,200 mismatches. What next?', options: ['Stop before switching reads, fix the split rule, re-backfill, verify again', 'Drop the old column anyway', 'Switch reads and fix later'], answer: 0 },
      { text: 'The gate held: no customer saw a broken name, and rollback was free because nothing irreversible had run. This is exactly what the irreversible-last rule and the verification gate are for.' },
    ],
    hints: ['Find the one-way step, then test the data, not just the code.'],
    explanation: 'A rollout plan and a test plan are the same conversation: the verification gate is a test that runs on real data, and it must pass before the irreversible step. Course 31 covered expand/contract mechanics; this shows the plan you would present.',
    skills: ['deployment', 'testing'],
  }),
  stepsEx({
    slug: 'worked-lab-silent-failure',
    title: 'A failure that returns 200',
    prompt: 'Interviewer: "At 9:40 orders per minute dropped 45% versus last week. Error rates and latencies look normal. No pages fired except the business-metric alert. Go."',
    steps: [
      { text: 'Every request succeeds, yet orders dropped: the failure is invisible to error-rate alerts.',
        question: 'Which signal narrows it down fastest?', options: ['The checkout funnel: which step\'s conversion fell', 'CPU on the API servers', 'Database disk usage on the primary, checked every five minutes'], answer: 0 },
      { text: 'The funnel shows cart to checkout steady, but checkout to payment fell from 92% to 40% at 9:32.',
        question: 'What changed around 9:32?', options: ['Check recent changes: a config change to the payment form went out at 9:30', 'Nothing could have changed', 'The replica lag'], answer: 0 },
      { text: 'A config change at 9:30 swapped the payment form\'s script URL. Roll back the config first, because that mitigates in a minute.',
        question: 'After the rollback, how do you confirm recovery?', options: ['Watch the funnel step and orders per minute return to last week\'s line', 'Wait for customer emails', 'Check that CPU is unchanged on every API server for an hour after the deploy'], answer: 0 },
      { text: 'Conversion returns to 91% within five minutes. Follow-ups: alert on the funnel step directly, put config changes through the same staged rollout as code, and add a synthetic checkout every minute. The business-metric alert caught what no technical alert could.' },
    ],
    hints: ['Journey signals find what error rates cannot.'],
    explanation: 'This ties the signals lesson to the 3am lesson: a business metric detected the problem, the journey SLI located it, recent changes explained it, and mitigation came before root cause. The follow-ups turn one incident into better signals.',
    skills: ['observability', 'debugging'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
