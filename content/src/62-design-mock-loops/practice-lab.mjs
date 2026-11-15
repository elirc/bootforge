import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: all six mock cases of Full Mock Loops, reviewed through different teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks for one idea from the six cases, in course order: billing, metering, flags, bulk import, audit, approvals. **Answer out loud before you flip.** In a mock loop you have to produce the mechanism and its reason in one breath ("invoices are keyed by subscription and period, so a retry is a no-op"), with no notes, so spoken retrieval is the closest practice to the round itself.

After flipping, rate yourself honestly:

- **Again**: you could not produce it, or you named the mechanism without the reason.
- **Got it**: you produced it with effort.
- **Easy**: instant, with the number or the failure it prevents.

### Worked example

Card: *Why are a usage event's event time and arrival time both needed?*

1. Commit first: "event time decides which month it belongs to; arrival time decides whether it made that month's invoice or becomes an adjustment."
2. Flip and compare. The back says the same and adds that dedupe happens before either check.
3. You missed the dedupe ordering, so rate it **Got it**, not Easy, and note the gap.

### Common mistakes

- Flipping before committing to an answer. Recognition feels like knowing; it is not recall.
- Answering with a buzzword ("use idempotency") instead of the concrete key or check.
- Skipping cards from the case you find easiest; interviews pick the seam you rehearsed least.
`, [
  flashcard({ slug: 'card-lab-invoice-key', front: 'Billing: what identifies an invoice, and why does that make the billing run safe to retry?', back: 'The pair **(subscription_id, period)**, enforced by a unique constraint. A retried run computes the same key and finds the invoice already there, so it creates nothing new; the provider charge uses an idempotency key derived from the invoice id.', explanation: 'A random id per attempt is the classic double-invoice bug.', skills: ['idempotency'] }),
  flashcard({ slug: 'card-lab-outage-vs-decline', front: 'Billing: why must a payment-provider outage never start the dunning clock?', back: 'An outage is the provider\'s failure, not the customer\'s card. Charges wait in a queue and retry with the same keys; only a real decline moves a subscription to past_due.', explanation: 'Treating outages as declines suspends good customers at scale.' }),
  flashcard({ slug: 'card-lab-two-clocks', front: 'Metering: what do event time and arrival time each decide?', back: '**Dedupe by event id first.** Then event time decides the period the usage belongs to, and arrival time decides whether it made that period\'s invoice (arrived before the cutoff) or becomes an adjustment line next period.', explanation: 'Bucketing by arrival time puts delayed batches in the wrong month.' }),
  flashcard({ slug: 'card-lab-overage-bound', front: 'Metering: roughly how far can per-node quota counters overshoot a limit?', back: 'About **(nodes - 1) x one node\'s traffic per sync interval**, because each node admits against the last synced total plus only its own count. Faster syncs shrink it; a hard stop from authoritative rollups caps it for strict plans.', explanation: 'Stating the bound turns an approximation into a decision.' }),
  flashcard({ slug: 'card-lab-delta-outcomes', front: 'Flags: what are the three outcomes of applying a versioned delta to an SDK snapshot?', back: '**Ignore** it (toVersion is not newer: a duplicate or stale delta), **resync** (fromVersion is not the SDK\'s version: a delta was missed, fetch a full snapshot), or **apply** it (contiguous: merge upserts, remove deletes, new version).', explanation: 'Versions make propagation either consistent or aware that it is not.' }),
  flashcard({ slug: 'card-lab-import-progress', front: 'Bulk import: why are progress and the final report computed by summing checkpoint rows?', back: 'Checkpoints commit in the same transaction as their chunk\'s rows, so they are exactly what is durable. Counters in worker memory vanish on a crash, and a replayed chunk would inflate them.', explanation: 'Durable state, not process state, is the source of truth for long jobs.' }),
  flashcard({ slug: 'card-lab-merkle-proof', front: 'Audit: how big is a Merkle inclusion proof, and what makes the published root trustworthy?', back: 'About **log2(n)** sibling hashes: roughly 20 for a million events. The root is trustworthy only if copies live outside the operator\'s control (an external anchor, the customer\'s SIEM), so a rewritten batch cannot match them.', explanation: 'Tamper evidence depends on where roots are held.', skills: ['hashing'] }),
  flashcard({ slug: 'card-lab-stale-timer', front: 'Approvals: a 48-hour escalation timer for step 0 fires after the request moved to step 1. What should happen, and why can it happen at all?', back: 'Nothing: the transition checks the step the timer was created for and ignores the mismatch. Timer services are at-least-once and cancellation can race with firing, so stale timers are normal.', explanation: 'Course 57 owns the timer service; the engine owns the step check.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

Each problem gives you the lines of one case's core mechanism, scrambled. Put them in order. In these designs **order is the correctness argument**: dedupe before classifying, ignore stale deltas before checking for gaps, claim a key before doing side effects. If you can order the lines, you can explain the mechanism in an interview.

Some problems include a **distractor**: a plausible line that breaks the guarantee. Leave it out and be able to say what it would break.

### Worked example

Goal: count each usage event once and classify it. Scrambled:

\`\`\`js
  seen.add(e.id);
  if (seen.has(e.id)) return 'duplicate';
  return e.receivedAt <= period.closedAt ? 'on-time' : 'late';
function classify(e, period, seen) {
}
\`\`\`

Reasoning: the signature first and the brace last. The duplicate check must come **before** \`seen.add\`, or every event looks like a duplicate of itself. The lateness test compares **arrival** time with the cutoff; a distractor comparing \`e.at\` would never mark anything late.

### Common mistakes

- Ignoring which value a line uses, and therefore which line must come first.
- Picking a distractor that "also works" in the happy path but breaks under retries or crashes.
- Forgetting that indentation shows what is inside a loop or callback.
`, [
  parsonsEx({
    slug: 'parsons-lab-invoice-run',
    title: 'Billing: create only missing invoices',
    prompt: 'Arrange the lines into `invoiceRun(subs, period, existing)`, which returns the invoice keys that still need to be created, never the same key twice.',
    lines: [
      'function invoiceRun(subs, period, existing) {',
      '  const seen = new Set(existing);',
      '  return subs',
      "    .map((s) => s.id + ':' + period)",
      '    .filter((key) => {',
      '      const before = seen.size;',
      '      seen.add(key);',
      '      return seen.size > before;',
      '    });',
      '}',
    ],
    distractors: ["    .map((s) => s.id + ':' + Date.now())"],
    hints: ['A key is new exactly when adding it grows the Set.'],
    explanation: 'The invoice key comes from the subscription and the period, so a retry computes the same keys; growing the Set detects both existing invoices and duplicates within the page. The distractor builds keys from the clock, so every retry creates a fresh set of invoices.',
    skills: ['idempotency'],
  }),
  parsonsEx({
    slug: 'parsons-lab-classify-usage',
    title: 'Metering: classify one event',
    prompt: 'Arrange the lines into `classify(e, period, seen)`: dedupe first, then the period check, then on-time vs late.',
    lines: [
      'function classify(e, period, seen) {',
      "  if (seen.has(e.id)) return 'duplicate';",
      '  seen.add(e.id);',
      "  if (e.at < period.start || e.at >= period.end) return 'outside';",
      "  return e.receivedAt <= period.closedAt ? 'on-time' : 'late';",
      '}',
    ],
    distractors: ["  return e.at <= period.closedAt ? 'on-time' : 'late';"],
    hints: ['Which clock decides lateness?'],
    explanation: 'Deduping first means a redelivered event can never come back as "late". Event time places the event in a period; arrival time decides whether it made the cutoff. The distractor uses event time for lateness, so nothing inside the period is ever late.'
  }),
  parsonsEx({
    slug: 'parsons-lab-apply-delta',
    title: 'Flags: apply a delta safely',
    prompt: 'Arrange the lines into `applyDelta(snapshot, delta)`: ignore stale deltas first, then detect gaps, then apply without mutating the snapshot.',
    lines: [
      'function applyDelta(snapshot, delta) {',
      '  if (delta.toVersion <= snapshot.version) return snapshot;',
      '  if (delta.fromVersion !== snapshot.version) return { needFull: true };',
      '  const flags = { ...snapshot.flags, ...delta.upserts };',
      '  for (const k of delta.deletes) delete flags[k];',
      '  return { version: delta.toVersion, flags };',
      '}',
    ],
    distractors: ['  const flags = snapshot.flags;'],
    hints: ['Copy before deleting.'],
    explanation: 'Stale and duplicate deltas are dropped before the gap check, so a redelivered old delta does not trigger a needless full resync. The merge copies into a new object; the distractor aliases the live snapshot, so a delete would mutate flags other code is still reading.'
  }),
  parsonsEx({
    slug: 'parsons-lab-resume',
    title: 'Bulk import: what is left to do?',
    prompt: 'Arrange the lines into `resumeFrom(totalChunks, checkpoints)`, returning every chunk index without a checkpoint, in order.',
    lines: [
      'function resumeFrom(totalChunks, checkpoints) {',
      '  const done = new Set(checkpoints.map((c) => c.chunk));',
      '  const todo = Array.from({ length: totalChunks }, (_, i) => i).filter((i) => !done.has(i));',
      '  return { todo, complete: todo.length === 0 };',
      '}',
    ],
    distractors: ['  const todo = [Math.max(...done) + 1];'],
    hints: ['Chunks can finish out of order.'],
    explanation: 'With parallel workers, chunk 3 may be done while chunk 2 is not, so the resume set is "every index without a checkpoint", not "after the last finished chunk". The distractor assumes in-order completion and would skip unfinished chunks.'
  }),
  parsonsEx({
    slug: 'parsons-lab-verify-proof',
    title: 'Audit: verify an inclusion proof',
    prompt: 'Arrange the lines into `verifyInclusion(leaf, proof, root, sha)`, which climbs from the leaf hash to the root using each sibling on its side.',
    lines: [
      'function verifyInclusion(leaf, proof, root, sha) {',
      '  let h = sha(leaf);',
      '  for (const p of proof) {',
      "    if (p.side === 'left') h = sha(p.hash + h);",
      '    else h = sha(h + p.hash);',
      '  }',
      '  return h === root;',
      '}',
    ],
    distractors: ["    if (p.side === 'left') h = sha(h + p.hash);"],
    hints: ['A left sibling goes first in the concatenation.'],
    explanation: 'Hashing is order-sensitive, so the sibling\'s side decides the concatenation order at every level. The distractor puts a left sibling second, so no honest proof ever verifies.',
    skills: ['hashing'],
  }),
  parsonsEx({
    slug: 'parsons-lab-delegate',
    title: 'Approvals: follow delegations safely',
    prompt: 'Arrange the lines into `resolveDelegate(user, delegateOf)`. `delegateOf` maps a person to their active delegate. Stop with `approver: null` on a cycle.',
    lines: [
      'function resolveDelegate(user, delegateOf) {',
      '  const chain = [user];',
      '  while (delegateOf[chain[chain.length - 1]]) {',
      '    const next = delegateOf[chain[chain.length - 1]];',
      '    if (chain.includes(next)) return { approver: null, chain };',
      '    chain.push(next);',
      '  }',
      '  return { approver: chain[chain.length - 1], chain };',
      '}',
    ],
    distractors: ['  while (true) {'],
    hints: ['The chain doubles as the visited set.'],
    explanation: 'The loop follows delegations while the last person has one; checking the chain before pushing catches A to B to A and routes to an admin instead of looping. The distractor loop never ends for a person without a delegate.',
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the missing piece

Each problem is almost-finished code or a sentence from one of the six cases. Each blank is **one decision**: an operator, a keyword, a column, or a term you would say in the interview. These are the details that separate "I would make it idempotent" from a design that actually is.

Code blanks are case-sensitive (spacing and a trailing semicolon do not matter); text blanks are not.

### Worked example

\`\`\`sql
UPDATE requests SET status = ?, version = version + 1
WHERE id = ? AND ___ = ?;
\`\`\`

Reasoning: this is the approval decision from case 6. Two clicks race; only one may change the row, so the WHERE clause must include the value the client saw when the page was rendered. That is the optimistic concurrency column: \`version\`. Without it, both UPDATEs match and both "win".

### Common mistakes

- Filling a blank with a whole expression when one token is asked for.
- Choosing something that runs but weakens the guarantee (\`>\` where \`>=\` is needed, \`then\` where \`finally\` is needed).
- Not reading the surrounding lines, which usually decide the answer.
`, [
  fillEx({
    slug: 'fill-lab-invoice-upsert',
    title: 'Billing: one invoice per period',
    prompt: 'Complete the insert so a retried billing run creates nothing new.',
    template: 'INSERT INTO invoices (subscription_id, period, cents) VALUES (?, ?, ?)\nON ___ (subscription_id, period) DO ___;',
    blanks: [['CONFLICT', 'conflict'], ['NOTHING', 'nothing']],
    hints: ['The unique key is the conflict target.'],
    explanation: '`ON CONFLICT (subscription_id, period) DO NOTHING` turns a duplicate insert into a no-op, which is the database half of the idempotent invoice run.',
    skills: ['idempotency', 'sql-transactions'],
  }),
  fillEx({
    slug: 'fill-lab-usage-buckets',
    title: 'Metering: period and cutoff',
    prompt: 'Complete the aggregator: the period is `[start, end)`, and lateness is decided by arrival.',
    template: "if (e.at < period.start || e.at ___ period.end) return 'outside';\nconst bucket = e.___ <= period.closedAt ? totals : adjustments;",
    blanks: [['>='], ['receivedAt']],
    hints: ['A half-open range excludes its end.'],
    explanation: 'An event exactly at `end` belongs to the next period, so the check is `>=`. Arrival time (`receivedAt`) decides whether the event made the invoice or becomes an adjustment.',
  }),
  fillEx({
    slug: 'fill-lab-flag-client',
    title: 'Flags: gaps and coalescing',
    prompt: 'Complete the gap check and the in-flight cleanup of the config SDK.',
    template: "if (delta.fromVersion ___ snapshot.version) return { needFull: true };\ninFlight = fetchSnapshot().___(() => { inFlight = null; });",
    blanks: [['!==', '!='], ['finally']],
    hints: ['A gap can be in either direction; cleanup must run on failure too.'],
    explanation: 'Any delta that does not start exactly at the SDK\'s version means something was missed, so the check is `!==`. `finally` clears the shared promise after success or failure, so one error cannot wedge the client.'
  }),
  fillEx({
    slug: 'fill-lab-import-terms',
    title: 'Bulk import: the vocabulary',
    mode: 'text',
    prompt: 'Fill each blank with the term.',
    template: 'Uploads go straight to object storage using a ___ URL. Each chunk\'s checkpoint is written in the ___ transaction as its rows. Exports page through rows with a ___ cursor instead of OFFSET.',
    blanks: [['signed', 'presigned', 'pre-signed'], ['same'], ['keyset']],
    hints: ['Upload path, atomicity, pagination.'],
    explanation: 'Signed URLs keep large files off the API servers, same-transaction checkpoints make resume exact, and keyset cursors stop exports from skipping or duplicating rows as data changes.',
  }),
  fillEx({
    slug: 'fill-lab-merkle',
    title: 'Audit: carry and prune',
    prompt: 'Complete the Merkle level builder (an odd last node is carried up) and the partition overlap test.',
    template: 'next.push(i + 1 < level.length ? sha(level[i] + level[i + 1]) : level[___]);\nconst overlaps = p.start < query.to && p.end ___ query.from;',
    blanks: [['i'], ['>']],
    hints: ['The carried node is the current one; half-open ranges overlap when each starts before the other ends.'],
    explanation: 'Without a partner, the node at index `i` moves up unchanged. Two half-open ranges overlap when `start < to` and `end > from`; requiring containment instead is the pruning bug from case 5.'
  }),
  fillEx({
    slug: 'fill-lab-approvals',
    title: 'Approvals: guarded writes and stale timers',
    prompt: 'Complete the guarded decision and the stale-timer check.',
    template: "UPDATE requests SET status = ?, version = version + 1 WHERE id = ? AND ___ = ?;\nif (timer.step ___ state.step) return { state, effects: [] };",
    blanks: [['version'], ['!==', '!=']],
    hints: ['Guard on what the client saw; ignore timers for other steps.'],
    explanation: 'The version guard makes concurrent clicks produce one decision, and a timer created for a different step than the current one is stale and must do nothing.',
    skills: ['sql-transactions', 'durable-workflows'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each problem describes a production symptom from one of the six cases and shows the code behind it. Click the line that **causes** the bug, which is not always where the symptom appears. These are the bugs interviewers love to describe in a follow-up ("customers in Sydney were billed for the wrong month; why?"), so practice tracing a symptom back to a mechanism.

### Worked example

Symptom: *usage that arrives after the March cutoff is still added to March.*

\`\`\`js
1 function classify(e, period) {
2   const late = e.at > period.closedAt;
3   return late ? 'adjustment' : 'invoice';
4 }
\`\`\`

Reasoning: anything that *happened* in March has \`e.at\` before the period end, which is before \`closedAt\`, so line 2 can never be true for a March event. Lateness is about **arrival**: \`e.receivedAt > period.closedAt\`. Line 2 is the bug; line 3 only reports it.

### Common mistakes

- Clicking where the wrong value is printed instead of where it is computed.
- Assuming the bug is in the complicated line; it is often a comparison or a missing guard.
- Not reproducing the symptom mentally with the example input from the prompt.
`, [
  spotEx({
    slug: 'spot-lab-period-local-time',
    title: 'Billing: wrong period on some machines',
    prompt: 'Tests pass on the CI server (which runs in UTC), but on a developer laptop in Sydney, `periodKey` for a UTC-5 customer at `Date.UTC(2026, 1, 1, 3, 0)` returns a February period instead of January. Click the buggy line.',
    code: code`
      function periodKey(sub, now) {
        const local = new Date(now + sub.tzOffsetMin * 60000);
        let y = local.getUTCFullYear();
        let m = local.getMonth() + 1;
        const d = local.getUTCDate();
        if (d < sub.anchorDay) { m -= 1; if (m === 0) { m = 12; y -= 1; } }
        return sub.id + ':' + y + '-' + String(m).padStart(2, '0');
      }`,
    bugLines: [4],
    hints: ['Which getter depends on the machine\'s own time zone?'],
    explanation: 'Line 4 uses `getMonth()`, which reads the shifted timestamp in the **machine\'s** time zone; on a UTC server it happens to match, in Sydney it does not. Every date part must use the UTC getters after the manual offset shift: `getUTCMonth()`.',
    skills: ['debugging', 'date-math'],
  }),
  spotEx({
    slug: 'spot-lab-graduated',
    title: 'Metering: graduated pricing overcharges',
    prompt: 'With tiers `[{ upTo: 1000, cents: 0 }, { upTo: 10000, cents: 3 }, { upTo: null, cents: 1 }]`, 12,000 units are billed 42,000 cents instead of 29,000. Click the buggy line.',
    code: code`
      function graduated(qty, tiers) {
        let prev = 0;
        let total = 0;
        for (const t of tiers) {
          const cap = t.upTo === null ? qty : Math.min(qty, t.upTo);
          if (cap <= prev) break;
          const units = cap;
          total += units * t.cents;
          prev = cap;
        }
        return total;
      }`,
    bugLines: [7],
    hints: ['How many units belong to the second tier?'],
    explanation: 'Line 7 prices every unit up to the cap in each tier, so units are counted again in every later tier (10,000 x 3 + 12,000 x 1). A tier owns only its slice: `const units = cap - prev`.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-lab-coalesce-then',
    title: 'Flags: the SDK stops refreshing',
    prompt: 'After the flag service returns one 503, the SDK never fetches again: every later `refresh()` immediately returns the same rejected promise, even after the service recovers. Click the buggy line.',
    code: code`
      let inFlight = null;
      function refresh() {
        if (inFlight) return inFlight;
        inFlight = fetchSnapshot().then(() => {
          inFlight = null;
        });
        return inFlight;
      }`,
    bugLines: [4],
    hints: ['Which callback runs when the fetch rejects?'],
    explanation: 'A `.then` callback runs only on success, so after a rejection `inFlight` keeps pointing at the failed promise and line 3 returns it forever. Clearing the slot must happen on both outcomes: `.finally(...)` on line 4.',
    skills: ['debugging', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-lab-blank-policy',
    title: 'Bulk import: blanks wipe data',
    prompt: 'With the default `blanks: \'keep\'` policy, importing a CSV whose phone column is empty clears every stored phone number. With `\'clear\'`, blank cells are ignored. Click the buggy line.',
    code: code`
      function changedFields(existing, row, blanks) {
        return Object.keys(row)
          .filter((k) => k !== 'externalId')
          .filter((k) => !(row[k] === '' && blanks === 'clear'))
          .filter((k) => row[k] !== existing[k])
          .sort();
      }`,
    bugLines: [4],
    hints: ['Which policy should skip empty cells?'],
    explanation: 'Line 4 skips blank cells under the *clear* policy, which is exactly backwards. Under *keep*, a blank cell must be ignored (`blanks === \'keep\'`), so the stored value survives; under *clear*, it counts as a change to an empty value.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-lab-proof-side',
    title: 'Audit: no proof ever verifies',
    prompt: 'Inclusion proofs generated by this function never verify against the published root, for any event in any batch larger than one. Click the buggy line.',
    code: code`
      function proofStep(level, i, proof) {
        const sib = i % 2 === 0 ? i + 1 : i - 1;
        if (sib < level.length) {
          proof.push({ hash: level[sib], side: i % 2 === 0 ? 'left' : 'right' });
        }
        return Math.floor(i / 2);
      }`,
    bugLines: [4],
    hints: ['If the node is at an even index, where does its sibling sit?'],
    explanation: 'A node at an even index has its sibling to its **right**, but line 4 labels it left, and vice versa. The verifier then concatenates every pair in the wrong order, so the climb never meets the root. The side must be `i % 2 === 0 ? \'right\' : \'left\'`.',
    skills: ['debugging', 'hashing'],
  }),
  spotEx({
    slug: 'spot-lab-delegate-cycle',
    title: 'Approvals: a request hangs forever',
    prompt: 'Two approvers, Ana and Bo, delegate to each other for the same vacation week. Any request routed to Ana now hangs the approval worker forever. Click the buggy line.',
    code: code`
      function resolveDelegate(user, delegateOf) {
        const chain = [user];
        let cur = user;
        while (delegateOf[cur]) {
          const next = delegateOf[cur];
          if (chain.includes(next) && next !== user) return { approver: null, chain };
          chain.push(next);
          cur = next;
        }
        return { approver: cur, chain };
      }`,
    bugLines: [6],
    hints: ['Ana to Bo to Ana: is the second Ana caught?'],
    explanation: 'Line 6 exempts the original user from the cycle check, so Ana to Bo to Ana is never detected and the loop runs forever. Any repeat, including a return to the starting user, is a cycle: `if (chain.includes(next))`.',
    skills: ['debugging'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Match them up

Each problem pairs items across the whole course: a case with its core mechanism, a number with the design decision it forces, a failure with the safe behavior, an owned mechanism with the course to cite, a mid-level phrase with its senior upgrade. Matching trains the **links** an interviewer probes when they jump from one part of your design to another.

### Worked example

Left: *"1M flag evaluations per second"*. Candidates on the right include "Evaluate locally in SDKs" and "Spread charges under the provider limit".

Reasoning: 1M per second through any single service would make it the hottest, most fragile dependency in the company, so the number forces evaluation to move into the SDKs. The provider-limit item belongs to billing's renewal spike. Say the reason, not just the pair: "the number rules out a network hop per evaluation".

### Common mistakes

- Matching by shared words instead of by the actual causal link.
- Rushing the last pairs: they are forced, so a wrong early pair shows up there.
- Forgetting which course owns a mechanism; in the interview, citing it is how you avoid re-deriving it.
`, [
  matchEx({
    slug: 'match-lab-core-mechanism',
    title: 'Each case and its core mechanism',
    prompt: 'Match each case with the mechanism the whole design depends on.',
    pairs: [
      ['Subscription billing', 'Unique (subscription, period) invoice key'],
      ['Usage metering', 'Dedupe by id, adjust late events'],
      ['Feature-flag service', 'Versioned deltas with gap resync'],
      ['Bulk import', 'Chunk transaction with checkpoint'],
      ['Audit platform', 'Merkle root per partition-hour'],
      ['Approvals engine', 'Pinned versions and guarded decisions'],
    ],
    hints: ['Which mechanism did each case\'s challenge simulate?'],
    explanation: 'Each case has one mechanism that carries its hardest requirement; leading with it is what makes a 45-minute answer feel driven.'
  }),
  matchEx({
    slug: 'match-lab-numbers',
    title: 'Numbers that force decisions',
    prompt: 'Match each estimate with the design decision it forces.',
    pairs: [
      ['120k invoices in 2 hours', 'Spread charges under the provider limit'],
      ['50k usage events per second', 'Durable log with hourly rollups'],
      ['1M flag evaluations per second', 'Evaluate locally in SDKs'],
      ['A 2 GB worst-case CSV', 'Signed upload, streamed parse'],
      ['30k audit events per second', 'Batch digests, not one chain'],
      ['About 30 approvals per minute', 'Optimize for correctness, not scale'],
    ],
    hints: ['Ask what breaks if you ignore the number.'],
    explanation: 'Estimates earn their minutes when they end in "so...". Every number here changes a box on the diagram, including the last one, which tells you to stop worrying about scale.'
  }),
  matchEx({
    slug: 'match-lab-failures',
    title: 'Failures and safe behavior',
    prompt: 'Match each failure with the behavior a good design shows.',
    pairs: [
      ['Payment provider down', 'Charges wait; no dunning starts'],
      ['Region dark mid-period', 'Buffered usage arrives as late events'],
      ['Flag service down', 'SDKs serve the persisted snapshot'],
      ['Worker crash mid-import', 'Chunk rolls back; resume skips done'],
      ['Customer SIEM down', 'That tenant\'s cursor pauses'],
      ['Stale escalation timer fires', 'Step check ignores it'],
    ],
    hints: ['Each answer limits the failure to the part that actually failed.'],
    explanation: 'Good designs contain failures: an outage of a dependency delays only the work that needs it, and recovery is driven by durable state (queues, snapshots, checkpoints, cursors, step numbers).'
  }),
  matchEx({
    slug: 'match-lab-citations',
    title: 'Mechanisms to cite, not re-derive',
    prompt: 'Match each mechanism with the course that owns it, which you can cite in a mock instead of rebuilding it.',
    pairs: [
      ['Proration of a mid-cycle upgrade', 'Course 16'],
      ['Percentage bucketing and stale flags', 'Course 45'],
      ['CSV parsing and row validation', 'Course 48'],
      ['Durable timer storage and replay', 'Course 57'],
      ['Hold-aware retention, crypto-shredding', 'Course 58'],
      ['Fair per-tenant scheduling', 'Courses 31 and 40'],
    ],
    hints: ['Each case named its neighbors in "What you already know".'],
    explanation: 'Knowing where a mechanism already lives lets you say "standard proration, as in course 16" and spend the time on what is new in the case.',
  }),
  matchEx({
    slug: 'match-lab-upgrades',
    title: 'Mid phrase, senior upgrade',
    prompt: 'Match each mid-level phrase with the senior version of the same idea.',
    pairs: [
      ['"Retry failed jobs"', 'Natural keys make retries no-ops'],
      ['"Cache the plan"', 'Snapshot with a stated staleness bound'],
      ['"Use upserts"', 'Checkpoint in the same transaction'],
      ['"Hash-chain the log"', 'Publish batch roots outside our control'],
      ['"Set a 48-hour timer"', 'Durable rows; stale firings ignored'],
    ],
    hints: ['The senior version names the mechanism and the failure it handles.'],
    explanation: 'Each senior phrase adds the specific mechanism plus the failure or bound it addresses, which is the difference the mid/senior rubrics in every case score.',
    skills: ['senior-signals'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Predict, then reveal

Each worked example replays a piece of a mock loop, one move at a time. Before revealing the next step, **commit to a prediction**: which mechanism comes next, which number decides it, which case's idea carries over. Several examples cross cases on purpose (billing meets metering, import meets audit), because real follow-ups do.

### Worked example

Interviewer: *"The billing design is done. Product now wants usage-based pricing for the Pro plan."*

1. Predict: what must exist before usage can appear on an invoice? A metering pipeline with closed periods (case 2).
2. Reveal: usage lines are computed from a **closed** period's rollups and added to the invoice as lines, exactly like the adjustment lines billing already supports.
3. Predict: what happens to usage that arrives after the close? It becomes an adjustment on the next invoice, so the finalized invoice is never edited (case 1's immutability).

### Common mistakes

- Revealing before predicting. The value is in noticing where your prediction was wrong.
- Treating each case as isolated; interviewers connect them.
- Skipping the final "senior extension" step, which is usually what separates the levels.
`, [
  stepsEx({
    slug: 'worked-lab-time-budget',
    title: 'Running any case in 45 minutes',
    prompt: 'All six cases share one skeleton. Predict the next move at each checkpoint.',
    steps: [
      { text: 'Minute 0-5: requirements. You restate the prompt and surface the hidden requirements (for billing: no double charges, immutable invoices, fast entitlements, local time).',
        question: 'What should end the requirements phase?',
        options: ['One or two clarifying questions that change the design, then stated assumptions', 'A complete list of every possible feature, so that nothing is forgotten later', 'Drawing the database schema'], answer: 0 },
      { text: 'Minute 5-10: numbers. Each case has one number that decides the shape: 120k invoices in 2 hours, 50k events per second, 1M evaluations per second, a 2 GB file, 30k audit events per second, 30 approvals per minute.',
        question: 'What should you say right after each number?',
        options: ['"So..." and the decision it forces', 'The number again, more precisely this time', 'Nothing; move on to the API'], answer: 0 },
      { text: 'Minute 10-30: data model and flow, built around the core mechanism (the invoice key, the aggregator, versioned deltas, the chunk transaction, the outbox plus Merkle digests, pinned versions).',
        question: 'Minute 30: the interviewer has not asked about failures yet. What do you do?',
        options: ['Volunteer the one failure your mechanism handles and show it', 'Wait to be asked', 'Add more components to the diagram so that the design looks complete'], answer: 0 },
      { text: 'Minute 30-40: deep dive on the mechanism and one failure (crash mid-run, version gap, provider outage). Minute 40-45: wrap-up, naming what you skipped and what you would measure. The senior extension is a number or an alert attached to the riskiest assumption.' },
    ],
    hints: ['Requirements, numbers, mechanism, failure, wrap-up.'],
    explanation: 'The six cases differ in domain but share a structure: hidden requirements, one deciding number, one core mechanism, one failure handled out loud. Rehearsing the skeleton is what lets you spend attention on the domain.'
  }),
  stepsEx({
    slug: 'worked-lab-usage-billing',
    title: 'Billing meets metering',
    prompt: 'Interviewer: "Add usage-based pricing to the billing design." Predict each move.',
    steps: [
      { text: 'Billing already builds invoices from plan, seat and adjustment lines, with a unique key per (subscription, period). Usage needs to become lines on that same invoice.',
        question: 'Which usage data may an invoice read?',
        options: ['Only rollups of closed periods', 'The live dashboard counters at month end', 'Raw events as they arrive'], answer: 0 },
      { text: 'The invoice reads closed-period rollups (deduped by event id) and rates them with the plan\'s tiers, graduated or volume, as agreed with product.',
        question: 'A batch of last month\'s usage arrives after that invoice was finalized. What happens?',
        options: ['It becomes an adjustment line on the next invoice', 'The finalized invoice is edited in place and resent', 'It is dropped'], answer: 0 },
      { text: 'Late usage becomes an adjustment on the next invoice, preserving immutability. The invoice run stays idempotent because usage lines are computed from closed, immutable inputs.',
        question: 'What does the billing run need from metering before it starts?',
        options: ['A signal that the period is closed for every region', 'A copy of the raw event log', 'Nothing'], answer: 0 },
      { text: 'Billing waits for a "period closed" signal (per region watermark), so an outage cannot produce a knowingly incomplete invoice. Senior extension: a reconciliation that compares the sum of usage lines with the metering totals for each closed period.' },
    ],
    hints: ['Closed periods are the contract between the two systems.'],
    explanation: 'The two cases connect through one contract: billing consumes only closed, deduped periods, and anything late flows as adjustments. That keeps both of billing\'s invariants (one invoice per period, immutability) intact.',
    skills: ['system-design', 'consistency'],
  }),
  stepsEx({
    slug: 'worked-lab-kill-switch',
    title: 'Proving the kill-switch target',
    prompt: 'Interviewer: "Prove the kill switch reaches every instance in under 5 seconds." Predict each move.',
    steps: [
      { text: 'The streaming path: commit 50 ms, change feed up to 200 ms, SSE push up to 400 ms, SDK apply 10 ms.',
        question: 'What is the worst case for a healthy streaming instance?',
        options: ['About 660 ms', 'About 5 seconds', 'About 30 seconds'], answer: 0 },
      { text: '50 + 200 + 400 + 10 = 660 ms worst case. But some instances fall back to polling every 30 s when their stream drops.',
        question: 'What is the worst case for a polling instance?',
        options: ['About 30 seconds, dominated by the poll interval', 'About 660 ms', 'The same as streaming'], answer: 0 },
      { text: 'A poller can miss the 5 s target by 25 seconds. So the honest claim is "under 1 s for streaming instances", plus a measured straggler list.',
        question: 'How do you know which instances missed it in production?',
        options: ['Each SDK reports its config version; alert on any instance lagging', 'Assume delivery succeeded', 'Check the CDN logs once a week for failed snapshot deliveries and retries'], answer: 0 },
      { text: 'SDK-reported versions turn the promise into a measurement: an alert fires for any instance more than 30 s behind. Senior extension: shorten the poll fallback for kill-switch-tagged flags, or have polling instances check a tiny version endpoint every 2 s.' },
    ],
    hints: ['Sum the hops; polling hops cost up to their whole interval.'],
    explanation: 'A propagation target is a statement about the worst case of the slowest path. Breaking it into hops and then measuring it with reported versions is the difference between a promise and an engineering claim.'
  }),
  stepsEx({
    slug: 'worked-lab-import-audit',
    title: 'Import meets audit',
    prompt: 'Interviewer: "Your audit platform must record imports too. A 2M-row import touches 2M contacts." Predict each move.',
    steps: [
      { text: 'Completeness says every mutation needs an audit event, and each chunk is one transaction.',
        question: 'What is the most natural audit granularity for an import?',
        options: ['One event per chunk transaction, plus import start and finish events', 'Nothing; imports are exempt because they are run by trusted administrators', 'One HTTP request log line'], answer: 0 },
      { text: 'The chunk transaction writes its audit outbox row (import id, chunk, counts, a hash of changed ids) alongside its checkpoint, so completeness reconciliation still matches one event per transaction.',
        question: 'Support later asks "which import changed contact c42?" What answers it?',
        options: ['The per-import change log, linked from the chunk\'s audit event', 'Guessing from timestamps', 'The CSV file name'], answer: 0 },
      { text: 'Per-row detail lives in the import\'s change log (also needed for undo); the audit stream carries the per-chunk event that points to it, keeping audit volume at about 500 events for a 2M-row import instead of 2M.',
        question: 'What must the change log respect, given it contains contact data?',
        options: ['The same retention and access rules as the data itself', 'None; it is internal', 'Public read access for auditors to the whole audit table'], answer: 0 },
      { text: 'Senior extension: the change log is personal data, so it gets bounded retention, and the audit events reference contacts by id, never by email, keeping erasure compatible with Merkle roots (case 5).' },
    ],
    hints: ['Match audit granularity to transaction granularity.'],
    explanation: 'Two cases fit together through the transaction: the import\'s unit of atomicity is also the audit\'s unit of completeness, and detail that would flood the audit stream lives in the change log that undo needs anyway.'
  }),
  stepsEx({
    slug: 'worked-lab-auditor-replay',
    title: 'Answering an auditor with replay',
    prompt: 'An auditor asks why request R-981 ($32k) was approved without the CFO. Predict each move.',
    steps: [
      { text: 'R-981 was submitted on Tuesday. The CFO threshold changed from $50k to $25k on Thursday.',
        question: 'Which rules governed R-981?',
        options: ['The definition version pinned at submit (CFO above $50k)', 'Today\'s rules', 'Whatever the admin remembers'], answer: 0 },
      { text: 'R-981 is pinned to version 6, so its routed steps were manager and finance; the CFO step did not apply at $32k.',
        question: 'How do you show the auditor this is not just your word?',
        options: ['Replay R-981\'s event log through the engine against version 6', 'Send a screenshot of the admin page showing today\'s approval rules', 'Point to the current rules'], answer: 0 },
      { text: 'Replay reproduces "approved" from versioned definitions plus the event log, deterministically. The audit trail adds who acted, through which channel, and any delegation chain.',
        question: 'What would have made this impossible to prove?',
        options: ['Editing definitions in place instead of publishing versions', 'Using optimistic locking on the rules table for every approval request', 'Sending Slack approvals'], answer: 0 },
      { text: 'In-place edits would have destroyed the evidence. Senior extension: store a hash of each published definition in the audit platform, so the version itself is tamper-evident.' },
    ],
    hints: ['Pinned version, then replay.'],
    explanation: 'Explainability is designed in: immutable versions, pinned requests, and a replayable log. The final step links back to the audit case, closing the loop across the course.'
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
