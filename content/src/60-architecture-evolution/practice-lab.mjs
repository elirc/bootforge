import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Architecture Review & Legacy Evolution course, through different teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course, in course order: reviewing a design, smells, strangling a monolith, moving live data, and prioritizing and retiring legacy. **Answer out loud before you flip.** Review and migration rounds are conversations: the interviewer wants to hear the method ("remove one node at a time and check every journey") in your own words, without notes.

After you flip, rate yourself honestly:

- **Again**: you could not produce it, or you missed a key part. It comes back soon.
- **Got it**: you produced it with some effort.
- **Easy**: instant, and you could say it to an interviewer as is.

### Worked example

Card: *What are the cutover gates for a parallel run?*

1. Commit first, out loud: "N consecutive days with a mismatch rate under the threshold, and each of those days has at least a minimum volume."
2. Flip. The back says the same and adds why the volume floor exists: a quiet day with 400 requests proves nothing.
3. You had both gates but not the reason, so **Got it** is honest. If you had said "a low average mismatch rate over the month", that is **Again**: averages hide a bad last week.

### Common mistakes

- Flipping before committing to an answer. Recognizing the back is not the same as recalling it.
- Answering with a vague phrase ("decouple it") instead of the mechanism ("make orders the only writer").
- Skipping cards that feel easy. Fast, fluent recall is what the interview needs.
`, [
  flashcard({ slug: 'card-lab-spof-method', front: 'How do you find single points of failure in a topology mechanically?', back: 'Fail one node at a time (a redundancy group stays up while any member is up), walk the call graph from each entry with a visited set, and check every entry still reaches every required sink. Repeat with whole zones failed together, and report external dependencies separately.', explanation: 'Removal plus reachability finds SPOFs a diagram review misses, including zone-level ones.' }),
  flashcard({ slug: 'card-lab-unbounded', front: 'Name five kinds of "unbounded things" to look for in a design review.', back: 'Queues without a max depth, fan-out without a target cap, request bodies without a size limit, list endpoints without a page size, and retries without an attempt cap or backoff.', explanation: 'Each one turns a traffic spike or a dependency outage into resource exhaustion.' }),
  flashcard({ slug: 'card-lab-blocking', front: 'When should a review comment block, and when should it be a question?', back: 'Block when the finding is high impact (or a one-way door) and you are confident, and always offer an alternative. Ask a question when you lack evidence, whatever the severity.', explanation: 'Blocking on guesses spends trust; questions with arithmetic invite evidence.' }),
  flashcard({ slug: 'card-lab-codeploy', front: 'How is the co-deploy ratio of two services computed, and what does a high value mean?', back: 'Count each service\'s deploys that had a deploy of the other within a window (in either direction), add both counts, and divide by their total deploys. Near 1.0 means they effectively ship as one deployable.', explanation: 'It turns "our services feel coupled" into a number you can watch fall.' }),
  flashcard({ slug: 'card-lab-scc', front: 'Why canonicalize strongly connected components, and how?', back: 'So any correct algorithm gives identical, comparable output. Keep components with two or more services (or a self-call), sort members alphabetically, then sort components by first member.', explanation: 'Canonical output is what makes graph analyses testable and diffable over time.' }),
  flashcard({ slug: 'card-lab-get-fallback', front: 'In a strangler router, why fall back to legacy only for GET requests?', back: 'A failed GET can be safely retried on legacy. A write that failed (or timed out) on the new side may have partly succeeded, so replaying it on legacy can apply it twice.', explanation: 'Safe methods get a safety net; unsafe ones get an honest error.' }),
  flashcard({ slug: 'card-lab-cutover-gate', front: 'What are the two gates for cutting over after a parallel run?', back: 'N consecutive days with a mismatch rate at or under the threshold, and each of those days has at least a minimum request volume. A quiet low-traffic day does not count.', explanation: 'Each gate alone can be fooled: averages hide bad days, and low volume hides everything.' }),
  flashcard({ slug: 'card-lab-catch-up', front: 'How long does a change-log applier take to catch up, and when does it never finish?', back: 'lag / (apply rate - write rate) seconds. If the apply rate is not greater than the write rate, it never catches up.', explanation: 'The margin decides, not the raw apply rate.' }),
  flashcard({ slug: 'card-lab-reshard-order', front: 'What is the safe phase order for a range reshard, and which step is irreversible?', back: 'Dual-write, backfill, verify, read-switch, stop-old. Everything up to the read switch can be rolled back; stop-old (after a bake period) is the point of no return.', explanation: 'Dual-writing first is what keeps rows changed during the backfill from being lost.' }),
  flashcard({ slug: 'card-lab-recurring-factors', front: 'How do postmortems turn into architecture work?', back: 'Count contributing factors across recent incidents; factors that recur (two or more in the window) point at systemic fixes. Check each postmortem has detect and mitigate actions with owners and due dates, then rank the fixes like any debt item.', explanation: 'One incident is an anecdote; a recurring factor is a debt item with measurable interest.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you the lines of a correct function, scrambled. You put them in order. In this course the order **is** the reasoning: compute a score before you band it, trim a legacy value before you look it up, check capacity before you spend it. If you can explain why a line must come before another, you understand the mechanism.

Some problems include a **distractor**: a plausible line that does not belong. Leave it out, and name the bug it would cause.

### Worked example

Goal: \`catchUpEta(lag, apply, writes)\`. Scrambled:

\`\`\`js
  return Math.ceil(seconds);
  const margin = apply - writes;
function catchUpEta(lag, apply, writes) {
  if (margin <= 0) return lag === 0 ? 0 : null;
  const seconds = lag / margin;
}
\`\`\`

Reasoning: the signature first and the brace last. \`margin\` must exist before the check that uses it, the check must come before dividing by the margin (dividing by zero or a negative number is meaningless), and \`seconds\` must exist before it is rounded up. A distractor like \`const margin = writes - apply;\` would make every healthy applier look like it never catches up.

### Common mistakes

- Placing a check after the line it is meant to protect.
- Ignoring indentation, which shows what is inside a loop or callback.
- Picking a distractor that flips a comparison or a subtraction: those are exactly the bugs these drills are about.
`, [
  parsonsEx({
    slug: 'parsons-lab-risk-rows',
    title: 'Score and band risks',
    prompt: 'Arrange the lines into `riskRows(risks)`, which scores each risk, bands it, and sorts by score.',
    lines: [
      'function riskRows(risks) {',
      '  const rows = risks.map((r) => {',
      '    const score = r.likelihood * r.impact;',
      "    const band = score >= 15 ? 'high' : score >= 8 ? 'medium' : 'low';",
      '    return { id: r.id, score, band };',
      '  });',
      '  return rows.sort((a, b) => b.score - a.score);',
      '}',
    ],
    distractors: ['    const score = r.likelihood + r.impact;'],
    hints: ['The band is derived from the score.'],
    explanation: 'The score comes first, the band is derived from it, and the rows are sorted after the map finishes. The distractor adds instead of multiplying, which makes a likely-but-harmless risk score the same as a rare catastrophe.',
    skills: ['architecture-review'],
  }),
  parsonsEx({
    slug: 'parsons-lab-edge-counts',
    title: 'Count calls per edge in one trace',
    prompt: 'Arrange the lines into `edgeCounts(trace)`, which counts how many times each `from->to` edge appears in one request trace.',
    lines: [
      'function edgeCounts(trace) {',
      '  const counts = new Map();',
      '  for (const c of trace.calls) {',
      "    const key = c.from + '->' + c.to;",
      '    counts.set(key, (counts.get(key) ?? 0) + 1);',
      '  }',
      '  return counts;',
      '}',
    ],
    distractors: ['    counts.set(key, 1);'],
    hints: ['Build the key before you update its count.'],
    explanation: 'Each call builds its edge key, then increments that key\'s count. The distractor resets the count to 1, so a checkout that calls inventory 40 times looks like it calls once: exactly the chattiness the drill exists to find.',
    skills: ['service-boundaries', 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-lab-acl-status',
    title: 'Translate a legacy status code',
    prompt: 'Arrange the lines into `translateStatus(legacy, codes)`, which maps a space-padded legacy status code to the new status or throws.',
    lines: [
      'function translateStatus(legacy, codes) {',
      '  const raw = legacy.STAT_CD;',
      '  const code = raw.trim();',
      "  if (!(code in codes)) throw new Error('unknown status: ' + code);",
      '  return codes[code];',
      '}',
    ],
    distractors: ["  if (!(raw in codes)) throw new Error('unknown status: ' + raw);"],
    hints: ['Legacy CHAR columns are padded with spaces.'],
    explanation: 'Read the raw column, trim it, check it is a known code, then translate. The distractor checks the untrimmed value, so `\'S \'` is rejected as unknown even though `S` is a valid code.',
    skills: ['legacy-migration'],
  }),
  parsonsEx({
    slug: 'parsons-lab-catch-up',
    title: 'Catch-up time',
    prompt: 'Arrange the lines into `catchUpEta(lag, apply, writes)`, returning seconds to catch up, 0 with no lag, or `null` when it never catches up.',
    lines: [
      'function catchUpEta(lag, apply, writes) {',
      '  const margin = apply - writes;',
      '  if (margin <= 0) return lag === 0 ? 0 : null;',
      '  const seconds = lag / margin;',
      '  return Math.ceil(seconds);',
      '}',
    ],
    distractors: ['  const margin = writes - apply;'],
    hints: ['Check the margin before dividing by it.'],
    explanation: 'The margin is computed first, a margin of zero or less means the lag never shrinks, and only then is the lag divided by the margin and rounded up. The distractor reverses the subtraction, so every applier that is faster than the writes looks hopeless.',
    skills: ['change-data-capture'],
  }),
  parsonsEx({
    slug: 'parsons-lab-recurring',
    title: 'Recurring contributing factors',
    prompt: 'Arrange the lines into `recurringFactors(incidents, windowDays, now)`, which returns the sorted contributing factors that appear in two or more incidents within the window.',
    lines: [
      'function recurringFactors(incidents, windowDays, now) {',
      '  const counts = new Map();',
      '  for (const inc of incidents) {',
      '    if (now - inc.day > windowDays) continue;',
      '    for (const f of inc.factors) counts.set(f, (counts.get(f) ?? 0) + 1);',
      '  }',
      '  const recurring = [...counts].filter(([, n]) => n >= 2);',
      '  return recurring.map(([f]) => f).sort();',
      '}',
    ],
    distractors: ['    if (now - inc.day < windowDays) continue;'],
    hints: ['Skip incidents that are too old, then count their factors.'],
    explanation: 'Old incidents are skipped, every factor of a recent incident is counted, and only factors seen at least twice are returned. The distractor skips the **recent** incidents and counts only old ones, so the report describes last year instead of now.',
    skills: ['tech-debt', 'data-transformation'],
  }),
  parsonsEx({
    slug: 'parsons-lab-pick',
    title: 'Fill the quarter by rank',
    prompt: 'Arrange the lines into `pickByRank(ranked, capacity)`, which keeps items in rank order while they fit the remaining capacity.',
    lines: [
      'function pickByRank(ranked, capacity) {',
      '  let left = capacity;',
      '  const plan = ranked.filter((item) => {',
      '    if (item.size > left) return false;',
      '    left -= item.size;',
      '    return true;',
      '  });',
      '  return plan;',
      '}',
    ],
    distractors: ['    left += item.size;'],
    hints: ['Check that the item fits before spending the capacity.'],
    explanation: 'The remaining capacity starts at the full budget; each item is checked against it before its size is subtracted. The distractor adds the size instead, so capacity grows with every item planned and the quarter never fills.',
    skills: ['tech-debt'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the missing piece

Each problem shows almost-finished code or a sentence with a few blanks. Each blank is **one decision**, and in this course those decisions are the ones that silently break an analysis: \`some\` or \`every\` for a redundancy group, \`<\` or \`<=\` on a range end, a missing \`Math.abs\`, a segment boundary on a path prefix.

Code blanks are case-sensitive (spacing does not matter); text blanks accept common spellings.

### Worked example

\`\`\`js
const up = (n) => (groups[n] ? groups[n].___((m) => !failed.has(m)) : !failed.has(n));
\`\`\`

Reasoning: a redundancy group survives while **any** member survives, so the array method is \`some\`. Writing \`every\` would make the group fail as soon as one replica fails, and every replica would show up as a SPOF. Answer: \`some\`.

Second example, in text mode: "WSJF divides cost of delay by job ___." Cost of delay is value lost while waiting; dividing by **size** favors small, valuable work. Answer: \`size\`.

### Common mistakes

- Filling a blank with a whole expression when one token is asked for.
- Choosing a token that runs but flips the meaning (\`every\` for \`some\`, \`<=\` for \`<\`).
- Forgetting the units or direction: a subtraction in the wrong order still produces a number.
`, [
  fillEx({
    slug: 'fill-lab-group-up',
    title: 'Is the group up?',
    prompt: 'Complete the helper that decides whether a name in the topology is up.',
    template: 'const up = (n) => (groups[n] ? groups[n].___((m) => !failed.has(m)) : !failed.___(n));',
    blanks: [['some'], ['has']],
    hints: ['One surviving member is enough.'],
    explanation: 'A group is up while some member is not failed; a plain node is up when it is not in the failed set.',
  }),
  fillEx({
    slug: 'fill-lab-severity',
    title: 'Reversibility-weighted severity',
    prompt: 'Complete the severity rule: irreversible findings get one extra point.',
    template: 'const sev = (f) => f.impact + (f.reversible ? ___ : ___);',
    blanks: [['0'], ['1']],
    hints: ['Which kind of change deserves the extra scrutiny?'],
    explanation: 'Reversible changes add nothing and one-way doors add one, so an irreversible impact-2 finding reaches the blocking threshold of 3.',
  }),
  fillEx({
    slug: 'fill-lab-codeploy',
    title: 'Deploys within the window',
    prompt: 'Complete the check that two deploy times are within the co-deploy window in either direction.',
    template: 'const near = (x, y) => Math.___(x - y) ___ windowMin;',
    blanks: [['abs'], ['<=']],
    hints: ['The other deploy may come before or after.'],
    explanation: 'The absolute difference handles both orders, and the window is inclusive. Without `Math.abs`, every earlier deploy counts as "near".',
  }),
  fillEx({
    slug: 'fill-lab-prefix',
    title: 'Prefix at a segment boundary',
    prompt: 'Complete the rule that a routing prefix covers a path.',
    template: "const covers = (prefix) => prefix === '/' || path === prefix || path.startsWith(prefix + ___);",
    blanks: [["'/'", '"/"']],
    hints: ['`/order` must not cover `/orders`.'],
    explanation: 'Appending a slash makes the match end at a segment boundary, so `/order` covers `/order/7` but not `/orders-export`.',
  }),
  fillEx({
    slug: 'fill-lab-gate',
    title: 'A qualifying day',
    prompt: 'Complete the cutover-gate check for one day of parallel-run results.',
    template: 'const ok = (d) => d.requests >= gates.___ && d.mismatches / d.requests <= gates.___;',
    blanks: [['minRequests'], ['maxMismatchRate']],
    hints: ['Volume first, then rate.'],
    explanation: 'A day qualifies only with enough traffic and a mismatch rate under the threshold; checking volume first also avoids dividing by a tiny number that proves nothing.',
  }),
  fillEx({
    slug: 'fill-lab-reverse-echo',
    title: 'Skip the echo',
    prompt: 'Complete the reverse-sync guard so changes copied from legacy are not sent back.',
    template: "if (change.origin === ___) { skippedEcho++; continue; }",
    blanks: [["'forward'", '"forward"']],
    hints: ['Which stream copied the change into the new store?'],
    explanation: 'Changes that arrived in the new store through the forward stream came from legacy, so sending them back would loop forever.',
  }),
  fillEx({
    slug: 'fill-lab-range-end',
    title: 'Half-open ranges',
    prompt: 'Complete the range check: a range covers keys from `start` up to, but not including, `end` (`null` means unbounded).',
    template: 'if (r.start ___ key && (r.end === null || key ___ r.end)) return r.shard;',
    blanks: [['<='], ['<']],
    hints: ['The start is included, the end is not.'],
    explanation: 'Half-open ranges give every key exactly one owner: the boundary key belongs to the range that starts there.',
  }),
  fillEx({
    slug: 'fill-lab-wsjf',
    title: 'Debt vocabulary',
    mode: 'text',
    prompt: 'Fill in the debt-prioritization terms.',
    template: 'WSJF divides cost of delay by job ___. The ongoing monthly cost of unfixed debt is its ___. Security and data-loss items are ___ and go first regardless of score.',
    blanks: [['size'], ['interest'], ['mandatory', 'non-negotiable', 'required']],
    hints: ['Size, interest, mandatory.'],
    explanation: 'WSJF favors small valuable work, interest is what waiting costs, and mandatory risk items are named as such instead of being hidden inside a score.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the line that causes the symptom

Each problem gives a symptom (an input and the wrong result or behavior) and a short function. Click the line that causes it. In review and migration code, bugs rarely crash; they produce a plausible but wrong answer: a zone that is not reported, a write replayed on legacy, a postmortem that looks complete. That is why the symptom always comes first.

Work from the symptom backwards: what value would produce this output, and which line computes it?

### Worked example

Symptom: *the candidate service throws, and users get a 500 even though legacy answered.*

\`\`\`js
async function shadow(input, legacy, candidate, record) {
  const legacyResult = await legacy(input);
  const candidateResult = await candidate(input);   // a throw here escapes
  record(legacyResult, candidateResult);
  return legacyResult;
}
\`\`\`

Reasoning: the user should always get \`legacyResult\`. Line 2 succeeded. Line 3 awaits the candidate with no \`catch\`, so its exception propagates out of \`shadow\` and the legacy result is never returned. The bug is line 3; the fix is to settle the candidate (\`Promise.allSettled\` or a \`try\`) and record its error instead.

### Common mistakes

- Clicking the line where the wrong value is **used** instead of where it is **produced**.
- Fixing the symptom for one input instead of the rule (a special case for one zone instead of using all its members).
- Missing a condition that is too narrow or too wide (\`&&\` where \`||\` was meant).
`, [
  spotEx({
    slug: 'spot-lab-zone',
    title: 'A zone that hides its SPOF',
    prompt: 'Zone `a` contains both load balancers (`lb1`, `lb2`) and an app server, so losing the zone breaks every journey, but `zoneSpofs` does not report it. Click the buggy line.',
    code: code`
      function zoneSpofs(zones, breaks) {
        const out = [];
        for (const [zone, members] of Object.entries(zones)) {
          if (breaks([members[0]])) out.push(zone);
        }
        return out.sort();
      }`,
    bugLines: [4],
    hints: ['What fails when a zone fails?'],
    explanation: 'Line 4 fails only the first member of the zone, which is one load balancer, and the other one keeps the journey alive. A zone failure takes down every member together: `breaks(members)`.',
    skills: ['debugging', 'architecture-review'],
  }),
  spotEx({
    slug: 'spot-lab-question-first',
    title: 'A hunch that blocks the launch',
    prompt: 'A low-confidence hunch with impact 3 ("the cache might be too small", no data) is triaged as blocking instead of a question. Click the buggy line.',
    code: code`
      function kindOf(f) {
        const sev = f.impact + (f.reversible ? 0 : 1);
        if (f.confidence === 'low' && sev < 3) return 'question';
        if (sev >= 3) return 'blocking';
        return 'suggestion';
      }`,
    bugLines: [3],
    hints: ['Should severity matter when you have no evidence?'],
    explanation: 'Line 3 only turns low-confidence findings into questions when they are minor, so a high-severity guess falls through to blocking. Low confidence must become a question whatever the severity: `if (f.confidence === \'low\') return \'question\';`.',
    skills: ['debugging', 'architecture-review'],
  }),
  spotEx({
    slug: 'spot-lab-shared-reads',
    title: 'Readers counted as writers',
    prompt: 'The `products` table is written only by catalog and read by search, but the report lists it as a table with two writers. Click the buggy line.',
    code: code`
      function sharedWriterTables(accessLog) {
        const writers = new Map();
        for (const a of accessLog) {
          if (a.op !== 'read' && a.op !== 'write') continue;
          if (!writers.has(a.table)) writers.set(a.table, new Set());
          writers.get(a.table).add(a.service);
        }
        return [...writers].filter(([, s]) => s.size >= 2).map(([tb]) => tb).sort();
      }`,
    bugLines: [4],
    hints: ['Which operations make a service a writer?'],
    explanation: 'Line 4 lets both reads and writes through, so search\'s reads make it look like a second writer. Only writes count: `if (a.op !== \'write\') continue;`. Shared readers are a different, less urgent smell.',
    skills: ['debugging', 'service-boundaries'],
  }),
  spotEx({
    slug: 'spot-lab-fallback-post',
    title: 'Two orders from one click',
    prompt: 'A `POST /orders` that timed out on the new service after it had created the order is replayed on legacy, and the customer gets two orders. Click the buggy line.',
    code: code`
      async function onNewSide(req, callNew, callLegacy, recorded) {
        let res;
        try { res = await callNew(req); } catch { res = { status: 502 }; }
        if (res.status >= 500) {
          recorded.push({ path: req.path, status: res.status });
          return callLegacy(req);
        }
        return res;
      }`,
    bugLines: [4],
    hints: ['Which requests are safe to replay?'],
    explanation: 'Line 4 falls back for every method. A write that failed on the new side may have partly succeeded, so it must not be replayed on legacy. The condition should be `res.status >= 500 && req.method === \'GET\'`.',
    skills: ['debugging', 'legacy-migration'],
  }),
  spotEx({
    slug: 'spot-lab-candidate-leak',
    title: 'The candidate breaks production',
    prompt: 'During a parallel run, whenever the candidate throws, users get a 500 even though legacy answered correctly. Click the buggy line.',
    code: code`
      async function shadow(input, legacy, candidate, record) {
        const legacyResult = await legacy(input);
        const candidateResult = await candidate(input);
        record(legacyResult, candidateResult);
        return legacyResult;
      }`,
    bugLines: [3],
    hints: ['Where can an exception escape?'],
    explanation: 'Line 3 awaits the candidate without catching, so its exception escapes `shadow` and the legacy result is never returned. Settle the candidate (`Promise.allSettled`, or try/catch) and record its error instead of propagating it.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-lab-split-shard',
    title: 'The cold half moves',
    prompt: 'Splitting range 10,000-40,000 at 25,000 should move the hot upper tenants to the new shard, but the cold tenants 10,000-24,999 are the ones copied. Click the buggy lines.',
    code: code`
      function splitAt(r, splitKey, newShard) {
        const left = { id: r.id + 'a', start: r.start, end: splitKey, shard: newShard };
        const right = { id: r.id + 'b', start: splitKey, end: r.end, shard: r.shard };
        return [left, right];
      }`,
    bugLines: [2, 3],
    hints: ['Which half should keep the old shard?'],
    explanation: 'Lines 2 and 3 assign the shards the wrong way round: the left half is sent to the new shard and the hot right half stays. The left half should keep `r.shard` (no data moves) and the right half should get `newShard`.',
    skills: ['debugging', 'partitioning'],
  }),
  spotEx({
    slug: 'spot-lab-action-gaps',
    title: 'An action item with no date',
    prompt: 'A postmortem has an action item with an owner but no due date. `actionItemGaps` should flag it, but returns nothing for that postmortem. Click the buggy line.',
    code: code`
      function actionItemGaps(postmortems) {
        const gaps = [];
        for (const pm of postmortems) {
          const kinds = new Set(pm.items.map((i) => i.kind));
          if (!kinds.has('detect') || !kinds.has('mitigate')) gaps.push(pm.id + ': missing detect or mitigate');
          if (pm.items.some((i) => !i.owner && !i.due)) gaps.push(pm.id + ': item without owner or due date');
        }
        return gaps;
      }`,
    bugLines: [6],
    hints: ['An item needs an owner **and** a due date.'],
    explanation: 'Line 6 only flags items that lack both an owner and a due date. An item missing either one is a gap, so the condition should be `!i.owner || !i.due`. Action items without dates are how postmortem fixes quietly never happen.',
    skills: ['debugging', 'tech-debt'],
  }),
  spotEx({
    slug: 'spot-lab-mandatory',
    title: 'The security fix disappears',
    prompt: 'Items arrive with mandatory security fixes first. With capacity 4, the mandatory `patch-ssrf` (size 5) silently vanishes from the plan instead of being planned and flagged as over-commitment. Click the buggy line.',
    code: code`
      function planQuarter(items, capacity) {
        let left = capacity;
        const plan = [];
        for (const item of items) {
          if (item.size > left) continue;
          plan.push(item.id);
          left -= item.size;
        }
        return plan;
      }`,
    bugLines: [5],
    hints: ['Should a mandatory item ever be skipped for capacity?'],
    explanation: 'Line 5 applies the capacity check to every item, including mandatory risk work. Mandatory items must always be planned (and the over-commitment reported): `if (!item.mandatory && item.size > left) continue;`.',
    skills: ['debugging', 'tech-debt'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the pairs

Matching problems ask you to connect a situation to the response that fits it: an interview question to the analysis that answers it, a smell to its remedy, a migration step to its rollback, a recurring incident factor to its systemic fix. This is the shape of a review or migration round: the interviewer gives a situation, and you name the right move quickly.

Read the whole right column before you start, then match the pairs you are sure of first and reason about the rest by elimination.

### Worked example

Left: *"Search joins two tables owned by other teams."* Candidates on the right include "Single writer for that table", "Batch endpoint" and "Read model from owner events".

Reasoning: the problem is a **reader** depending on foreign schemas, not a shared writer, so "single writer" does not fit. Nothing is called per item, so "batch endpoint" does not fit. The owners publishing events, with search keeping its own read model, removes the schema dependency: that is the match.

### Common mistakes

- Matching on a shared word ("table") instead of the mechanism (reader vs writer).
- Choosing the most ambitious fix instead of the one that addresses the cause.
- Forgetting that each right-hand item is used exactly once.
`, [
  matchEx({
    slug: 'match-lab-question-tool',
    title: 'Interview question to the analysis',
    prompt: 'Match each interview question with the analysis from this course that answers it.',
    pairs: [
      ['"What concerns you about this design?"', 'SPOF and unbounded-resource review'],
      ['"Our services always deploy together."', 'Co-deploy ratio and shared writers'],
      ['"How would you replace the monolith?"', 'Strangler facade with a sticky ramp'],
      ['"How do you know the rewrite is correct?"', 'Parallel run with cutover gates'],
      ['"Move the data with no downtime."', 'Snapshot, catch-up and reverse sync'],
      ['"Convince leadership to fund it."', 'Incident cost, WSJF and a small first step'],
    ],
    hints: ['One row per module, in course order.'],
    explanation: 'Each question has a method you can name in one breath and then work through. Having the method ready is what keeps a review or migration answer structured under pressure.',
  }),
  matchEx({
    slug: 'match-lab-smell-fix',
    title: 'Smell to remedy',
    prompt: 'Match each runtime smell with the remedy you would propose first.',
    pairs: [
      ['Lockstep deploys caused by a shared table', 'Single writer for that table'],
      ['Checkout calls inventory once per cart line', 'Batch endpoint'],
      ['Payments and orders call each other synchronously', 'Make one direction async'],
      ['Users service is called by everything', 'Tight SLO and caller-side caching'],
      ['Search joins two foreign tables', 'Read model from owner events'],
    ],
    hints: ['Writers, chattiness, cycles, fan-in, readers.'],
    explanation: 'Each remedy removes the specific coupling the evidence showed. Proposing one targeted remedy per smell, rather than "split everything", is what makes the diagnosis credible.',
  }),
  matchEx({
    slug: 'match-lab-rollback',
    title: 'Step to rollback',
    prompt: 'Match each migration step with its rollback.',
    pairs: [
      ['No-op facade in front of legacy', 'Remove the facade from the path'],
      ['GET route ramped to 10% on new', 'Set the percentage back to 0'],
      ['Writes flipped to the new service', 'Flip back; reverse sync kept legacy current'],
      ['Reshard read-switch', 'Route reads to the old shard'],
      ['Legacy store deleted', 'Restore from backup only'],
    ],
    hints: ['Every step but the last is a routing or configuration change.'],
    explanation: 'A good migration keeps every rollback a configuration change until the very last step. Being able to answer "what is the rollback here?" instantly, for every step, is the core skill of this course.',
  }),
  matchEx({
    slug: 'match-lab-factor-fix',
    title: 'Recurring factor to systemic fix',
    prompt: 'These contributing factors recurred across last quarter\'s postmortems. Match each with the systemic fix.',
    pairs: [
      ['Manual config edits in production (4 incidents)', 'Config as code with review'],
      ['Retry storms after partner outages (3)', 'Retry caps with backoff and jitter'],
      ['Disk full on the reporting replica (3)', 'Retention policy plus disk alerts'],
      ['Batch jobs starving the main database (2)', 'Separate pool or replica for batch'],
      ['Expired TLS certificates (2)', 'Automated renewal with expiry alerts'],
    ],
    hints: ['Fix the class of failure, not the last instance of it.'],
    explanation: 'A recurring factor means the last incident\'s fix was local. The systemic fix removes the whole class, and the recurrence count plus incident cost is what puts it on the roadmap.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Predict each step

A worked example walks through a solution one step at a time. Before revealing each step, you predict what it will show. In this course the examples are short versions of full interview answers: a ranked review, a strangler ramp, a rollback-window calculation, and turning postmortems into a funded plan.

Commit to a prediction every time, even a rough one. A wrong prediction you can explain is worth more than a right guess.

### Worked example

Setup: *a parallel run's last five days had 9,800, 400, 10,100, 9,900 and 9,700 requests with 2, 0, 1, 4 and 2 mismatches. Gates: 3 days, 0.05%, 1,000 requests.*

1. Predict: which days qualify? All but the second (400 requests is under the volume floor; the rates are all at or under 0.05%).
2. Predict: what is the streak at the end? Walking back: 9,700 ok, 9,900 ok, 10,100 ok, then 400 fails, so the streak is 3 and the blocking day is the 400-request day.
3. Predict: ready? Yes, 3 meets the gate.

If you predicted "not ready because of the zero-mismatch day", you treated a quiet day as bad data; it is simply not evidence, and the three later days carry the gate.

### Common mistakes

- Reading ahead instead of predicting.
- Skipping the arithmetic and guessing the conclusion.
- Not asking, after each step, what the next decision would be in a real migration.
`, [
  stepsEx({
    slug: 'worked-lab-review-ranking',
    title: 'Ranking a design review',
    prompt: 'You reviewed a file-upload design and found: (1) the upload endpoint has no body limit, (2) the single scanner worker retries forever, (3) you suspect the thumbnail cache is undersized but have no data, (4) the doc calls the bucket "b1". Rank and summarize.',
    steps: [
      { text: 'Triage each finding by impact, reversibility and confidence. (1) lets one request exhaust a server: high impact, confident.',
        question: 'How do you label finding (3), the cache size?', options: ['A question, because you have no evidence', 'Blocking, because cache behaviour always matters', 'Ignore it'], answer: 0 },
      { text: '(3) is a question: "what hit rate do we expect for thumbnails?" (2) is confident and high impact: during a scanner outage, infinite retries grow the queue and hammer the scanner. (4) is a nit.',
        question: 'What is the verdict?', options: ['Changes requested: two blocking findings', 'Approve: only one real issue, the rest are nits', 'Approve with questions'], answer: 0 },
      { text: 'Two blocking findings, so changes requested. Headline: "2 blocking: request limits, retries". Each blocking comment gets an alternative: a 25 MB body limit with direct-to-storage uploads for big files, and capped retries with backoff plus a dead-letter queue.',
        question: 'What would a senior reviewer add?', options: ['That the scanner is a SPOF on the async path and what a scanner outage does to users', 'A request to rewrite the upload service', 'Nothing beyond the list'], answer: 0 },
      { text: 'A senior reviewer adds the failure story: with one scanner, an outage means uploads are accepted but never become visible, so users see "processing" forever. Suggest a second worker and a user-facing status with a timeout. Then the question and the nit, clearly labeled.' },
    ],
    hints: ['Impact, reversibility, confidence; then verdict; then the failure story.'],
    explanation: 'The review is short to act on: two labeled blocking items with alternatives, one question, one nit, and a failure story that explains why the async path matters. That ordering is what makes a review land.',
    skills: ['architecture-review'],
  }),
  stepsEx({
    slug: 'worked-lab-strangler-ramp',
    title: 'Ramping the first strangler route',
    prompt: 'GET /orders/:id is served by the new service at 5% of users. In the first day, 40,000 of its requests went to new and the router recorded 120 fallbacks.',
    steps: [
      { text: 'Compute the fallback rate on the new side: 120 / 40,000.',
        question: 'What is the fallback rate?', options: ['0.3%', '3%', '0.03%'], answer: 0 },
      { text: '0.3% of new-side reads fell back to legacy. Users did not notice, but the new service is failing 3 in 1,000 reads. Check what they have in common: they are all orders created before 2019.',
        question: 'What is the likely cause?', options: ['The ACL does not handle an old legacy status code or format', 'The load balancer is overloaded', 'The users are in the wrong rollout bucket for the new service'], answer: 0 },
      { text: 'Old orders use a status code the translator does not know, and it correctly throws instead of guessing. Add the mapping (after confirming its meaning with the business), redeploy, and watch the fallback rate drop toward zero.',
        question: 'When should the route ramp from 5% to 25%?', options: ['After a full day with the fallback rate near zero and latency in budget', 'Immediately, since users did not notice', 'Only after all routes are migrated and the monolith receives no traffic at all'], answer: 0 },
      { text: 'Ramp only on evidence: a day of near-zero fallbacks and acceptable latency at 5%, then 25%, 50%, 100%, with the same check at each step. Track traffic-weighted coverage so you can say "38% of all requests are on the new system" in the next status update.' },
    ],
    hints: ['Fallbacks are free for users but are bugs for you.'],
    explanation: 'The GET fallback hides failures from users, which is exactly why you must watch its rate. The ACL throwing on an unknown code turned silent corruption into a visible, fixable signal.',
    skills: ['legacy-migration'],
  }),
  stepsEx({
    slug: 'worked-lab-rollback-window',
    title: 'Computing a rollback window',
    prompt: 'Timeline in hours: reverse sync starts at 0, cutover at 2, a new-only "gift wrap" field ships at 50 (the old schema cannot store it), legacy decommission is scheduled for 200. Policy: a 7-day (168 hour) window.',
    steps: [
      { text: 'At cutover (hour 2), is reverse sync running? The last start/stop event at or before hour 2 is the start at 0.',
        question: 'Does the window open?', options: ['Yes, at hour 2', 'No, reverse sync is not running', 'Only at hour 50'], answer: 0 },
      { text: 'The window opens at hour 2. Next, find the first closing event after cutover: an irreversible change, a reverse-sync stop, or a decommission.',
        question: 'When does the window close, and why?', options: ['Hour 50: the new-only field cannot sync back', 'Hour 200: the moment legacy is decommissioned', 'Never'], answer: 0 },
      { text: 'It closes at hour 50, after 48 hours, because writes using the new field cannot be represented in legacy. That fails the 168-hour policy even though decommission is scheduled later.',
        question: 'What is the fix?', options: ['Delay the gift-wrap launch until after the policy window, or teach legacy to store the field', 'Decommission legacy earlier', 'Shorten the policy to 48 hours'], answer: 0 },
      { text: 'Either move the launch to after hour 170 or add a nullable column to legacy so reverse sync can carry the field. Say it in the interview as: "our rollback window is a week; feature launches that the old schema cannot hold wait until it closes."' },
    ],
    hints: ['Opens at cutover if reverse sync runs; closes at the first irreversible event.'],
    explanation: 'Rollback windows usually close because of product changes, not infrastructure ones. Computing the window from the timeline makes that collision visible before launch day.',
    skills: ['legacy-migration'],
  }),
  stepsEx({
    slug: 'worked-lab-postmortems',
    title: 'From postmortems to a funded fix',
    prompt: 'Last quarter had 9 incidents. Factors: "manual-config" appears in 4, "retry-storm" in 3, "cert-expiry" in 1. Two postmortems have action items without due dates.',
    steps: [
      { text: 'First, the recurring factors: those in two or more incidents within the window.',
        question: 'Which factors recur?', options: ['manual-config and retry-storm', 'Only manual-config', 'All three'], answer: 0 },
      { text: 'manual-config (4) and retry-storm (3) recur; cert-expiry (1) is a one-off for now. Next, check the action items: two postmortems have items without due dates.',
        question: 'Why do missing due dates matter here?', options: ['Undated fixes tend not to happen, which is likely why the factors recur', 'They do not matter if the item has a named owner who is accountable for it', 'Due dates are only for features'], answer: 0 },
      { text: 'Recurrence plus undated actions explains itself: local fixes were promised and never finished. Turn each recurring factor into a debt item with incident cost as its interest: manual-config incidents cost about 20,000 dollars last quarter.',
        question: 'How do you rank "config as code" (size 3) against "retry budgets" (size 5) if both have similar cost of delay?', options: ['Config as code first: WSJF favors the smaller job', 'Retry budgets first: the bigger job is more important to the business', 'Do both at once'], answer: 0 },
      { text: 'With similar cost of delay, WSJF puts the size-3 item first. The pitch: "manual config caused 4 incidents and about 20,000 dollars last quarter; three weeks of config-as-code removes the class of failure. Retry budgets follow next." Every action item gets an owner and a date this time.' },
    ],
    hints: ['Recurring factors, gaps in actions, then rank by WSJF.'],
    explanation: 'Postmortems are the best source of architecture work because they come with evidence and cost attached. Recurrence identifies systemic problems, action-item gaps explain why they persist, and WSJF plus incident cost turns them into a plan a manager can fund.',
    skills: ['tech-debt'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
