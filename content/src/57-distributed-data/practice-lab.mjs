import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Distributed Data & Workflows course, through different teaching methods.
// Items follow course order: isolation and locking, replication and failover, consistency,
// delivery and sagas, CDC and derived data, event sourcing and durable workflows.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course. **Say the answer out loud before you flip**, in the words you would use with an interviewer. Distributed-data follow-ups come fast ("and if the old leader comes back?"), so you need the mechanism and its name ready, not a vague memory of having read about it.

After flipping, rate yourself honestly:

- **Again**: you could not produce it, or you mixed it up with a neighbor (snapshot isolation vs serializable, lease vs fencing token).
- **Got it**: you got there with effort.
- **Easy**: instant, with the trade-off attached.

Three cards cover topics this course only touches: hybrid logical clocks and CRDTs. They are here so you can name them correctly if an interviewer raises them, not because CRUD design rounds usually drill them.

### Worked example

Card: *Why is 2PC called a blocking protocol?*

1. Commit first: "If the coordinator crashes after participants voted yes, they are prepared and cannot decide alone, so they hold locks until it recovers."
2. Flip and compare. The back says the same and adds that this couples every participant's availability to the coordinator.
3. You had the mechanism but not the consequence: **Got it**, not Easy. Next time end with the consequence, because that is what justifies choosing a saga.

### Common mistakes

- Flipping before committing to an answer. Recognition is not recall.
- Answering with the term only ("fencing") without the mechanism ("storage rejects lower tokens").
- Skipping the cards on topics you think are rare. One crisp sentence on CRDTs is enough to pass that follow-up.
`, [
  flashcard({ slug: 'card-lab-write-skew-fixes', front: 'Name four fixes for write skew, most preferred first.', back: 'A constraint that encodes the invariant; `SELECT ... FOR UPDATE` on the rows the decision read; materializing the conflict as a row you lock; SERIALIZABLE with a retry loop on 40001.', explanation: 'Constraints and locks are deterministic; SERIALIZABLE is general but needs retries.' }),
  flashcard({ slug: 'card-lab-deadlock-response', front: 'Your transaction is chosen as a deadlock victim. What should the application do, and how do you prevent it next time?', back: 'Retry the whole transaction from the start (fresh reads). Prevent it by acquiring row locks in one global order (for example ascending id) and keeping transactions short.', explanation: 'A deadlock error is an expected, retryable outcome, not a bug report.' }),
  flashcard({ slug: 'card-lab-quorum-numbers', front: 'With N = 3, W = 2, R = 2, how many replica failures can reads and writes each survive, and do reads see the latest write?', back: 'Each path survives 1 failure (N - W = N - R = 1). Yes: R + W = 4 > 3, so every read set overlaps every successful write set (ignoring sloppy quorums and concurrent writes).', explanation: 'Always pair the overlap rule with the fault-tolerance numbers.' }),
  flashcard({ slug: 'card-lab-linearizable-cost', front: 'Why are linearizable reads more expensive than ordinary replica reads?', back: 'A read must be sure no newer write exists, so it goes through the leader with a lease or confirms with a quorum: at least one extra round trip, and it cannot be served by a lagging replica.', explanation: 'That cost is why you reserve linearizability for locks, leader election and uniqueness checks.' }),
  flashcard({ slug: 'card-lab-hlc', front: 'What is a hybrid logical clock (HLC)?', back: 'A timestamp of (physical, logical). Each node takes the max of its wall clock and every timestamp it has seen, and bumps the logical counter on ties. It respects causality like a Lamport clock while staying close to wall time.', explanation: 'Databases use HLCs to order transactions across nodes without perfectly synchronized clocks.' }),
  flashcard({ slug: 'card-lab-crdt', front: 'What makes a state-based data type a CRDT?', back: 'Its merge is commutative, associative and idempotent, so replicas converge to the same value whatever the delivery order or duplication. Examples: G-Counter (per-node max), PN-Counter, OR-Set.', explanation: 'Those three laws are exactly what makes "merge whenever states meet" safe.' }),
  flashcard({ slug: 'card-lab-crdt-limits', front: 'Which kind of rule can a CRDT not enforce, and what do you do instead?', back: 'Global invariants such as "stock never below 0" or "usernames are unique": each replica accepts writes alone, so two can each take the last item. Route those operations to one home (CP) or use reservations.', explanation: 'CRDTs give convergence, not constraints.' }),
  flashcard({ slug: 'card-lab-2pc-blocking', front: 'Why is two-phase commit called a blocking protocol?', back: 'If the coordinator crashes after participants vote yes, they are prepared and cannot decide alone, so they hold locks until it recovers. Every participant\'s availability is tied to the coordinator.', explanation: 'That is the main reason to prefer sagas across independently deployed services.' }),
  flashcard({ slug: 'card-lab-outbox-vs-cdc', front: 'When would you choose log-based CDC over a transactional outbox?', back: 'When writers you cannot change (scripts, imports, legacy apps) also modify the tables, or you need every row change without touching application code. Choose the outbox when you own all writers and want explicit domain events.', explanation: 'Outbox plus CDC (CDC relaying the outbox table) combines explicit events with no polling.' }),
  flashcard({ slug: 'card-lab-late-event', front: 'In an order process manager, the payment arrives after the timeout already cancelled the order. What is the correct response?', back: 'Move to a refunding state and issue a refund (then notify the customer). Ignoring it keeps money for an order that does not exist; reviving the order may oversell released stock.', explanation: 'Late events are guaranteed to happen eventually in long-running processes; design the path up front.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you the lines of a correct function, scrambled. Put them in order. In this course the order **is** the correctness argument: check the version before appending, guard the update with the expected status, log the decision before sending it, sort changes before applying them.

Some problems include one **distractor**: a plausible line that does not belong. It is usually the bug from a lesson (a missing guard, an inverted comparison, a sum where a max belongs). Leave it out.

### Worked example

Goal: a coordinator that decides a two-phase commit. Scrambled:

\`\`\`js
  return names.map((n) => ({ to: n, send: decision }));
function decide(votes) {
  const decision = allYes ? 'commit' : 'abort';
  const names = Object.keys(votes);
  const allYes = names.every((n) => votes[n] === 'yes');
}
\`\`\`

Reasoning: \`names\` feeds \`allYes\`, which feeds \`decision\`, which the return sends. Data dependencies force the order. A distractor like \`names.some(...)\` would commit when only one participant agreed.

### Common mistakes

- Placing a guard after the work it guards.
- Choosing the distractor because it is shorter or looks familiar.
- Ignoring indentation, which shows what is inside a loop.
- Not reading the prompt's contract (for example "never mutate").
`, [
  parsonsEx({
    slug: 'parsons-lab-claim',
    title: 'Claim a job with a guarded update',
    prompt: 'Arrange the lines into `claimNext(db, workerId)`, which claims the next queued job; if another worker won the race, it tries again.',
    lines: [
      'function claimNext(db, workerId) {',
      "  const job = db.prepare(\"SELECT id FROM jobs WHERE status = 'queued' ORDER BY id LIMIT 1\").get();",
      '  if (!job) return null;',
      "  const r = db.prepare(\"UPDATE jobs SET status = 'running', worker = ? WHERE id = ? AND status = 'queued'\").run(workerId, job.id);",
      '  if (r.changes === 0) return claimNext(db, workerId);',
      '  return job.id;',
      '}',
    ],
    distractors: ["  const r = db.prepare(\"UPDATE jobs SET status = 'running', worker = ? WHERE id = ?\").run(workerId, job.id);"],
    hints: ['The update must only succeed if the job is still queued.'],
    explanation: 'Read a candidate, then claim it with an update guarded by the expected status, and retry if zero rows changed. The distractor drops the guard, so two workers can both "claim" the same job. With Postgres you would use `FOR UPDATE SKIP LOCKED` instead of the retry.',
    skills: ['db-locking'],
  }),
  parsonsEx({
    slug: 'parsons-lab-promote',
    title: 'Promote a replica',
    prompt: 'Arrange the lines into `promote(replicas, leaderLsn)`, which picks the most caught-up healthy replica and reports how many writes the failover loses.',
    lines: [
      'function promote(replicas, leaderLsn) {',
      '  const healthy = replicas.filter((r) => r.healthy);',
      '  if (healthy.length === 0) return null;',
      '  const best = [...healthy].sort((a, b) => b.lsn - a.lsn)[0];',
      '  const lostWrites = leaderLsn - best.lsn;',
      '  return { chosen: best.id, lostWrites };',
      '}',
    ],
    distractors: ['  const best = [...healthy].sort((a, b) => a.lsn - b.lsn)[0];'],
    hints: ['The best replica has the highest LSN.'],
    explanation: 'Filter to healthy replicas, stop if none, sort by LSN descending, and report the gap. The distractor sorts ascending and promotes the replica that loses the most data.',
    skills: ['failover'],
  }),
  parsonsEx({
    slug: 'parsons-lab-merge-vc',
    title: 'Merge two vector clocks',
    prompt: 'Arrange the lines into `mergeVC(a, b)`, which returns the entry-wise maximum without mutating either input.',
    lines: [
      'function mergeVC(a, b) {',
      '  const out = { ...a };',
      '  for (const [node, n] of Object.entries(b)) {',
      '    out[node] = Math.max(out[node] ?? 0, n);',
      '  }',
      '  return out;',
      '}',
    ],
    distractors: ['    out[node] = (out[node] ?? 0) + n;'],
    hints: ['Merging must be idempotent: merging a clock with itself changes nothing.'],
    explanation: 'Copy one clock, then take the maximum per node. The distractor sums entries, so merging the same clock twice inflates it: the merge would not be idempotent, and replicas would never agree.',
    skills: ['consistency'],
  }),
  parsonsEx({
    slug: 'parsons-lab-2pc-decide',
    title: 'Decide a two-phase commit',
    prompt: 'Arrange the lines into the coordinator\'s `decide(votes)`: commit only if every participant voted yes, log the decision durably, then tell everyone.',
    lines: [
      'function decide(votes) {',
      '  const names = Object.keys(votes);',
      "  const allYes = names.every((n) => votes[n] === 'yes');",
      "  const decision = allYes ? 'commit' : 'abort';",
      '  log.push({ decision });',
      '  return names.map((n) => ({ to: n, send: decision }));',
      '}',
    ],
    distractors: ["  const allYes = names.some((n) => votes[n] === 'yes');"],
    hints: ['The decision is logged before it is sent.'],
    explanation: 'Unanimity decides, the decision is written to the coordinator log, and only then sent. Logging first is what lets a recovered coordinator finish the protocol. The distractor commits if any single participant agreed.',
    skills: ['distributed-transactions'],
  }),
  parsonsEx({
    slug: 'parsons-lab-apply-change',
    title: 'Apply one CDC change',
    prompt: 'Arrange the lines into `applyChange(index, c)`, an LSN-guarded, non-mutating update of a search index that keeps tombstones.',
    lines: [
      'function applyChange(index, c) {',
      '  const cur = index[c.id];',
      '  if (cur && c.lsn <= cur.lsn) return index;',
      "  const entry = c.op === 'delete' ? { lsn: c.lsn, deleted: true } : { lsn: c.lsn, doc: c.doc };",
      '  return { ...index, [c.id]: entry };',
      '}',
    ],
    distractors: ["  const entry = c.op === 'delete' ? null : { lsn: c.lsn, doc: c.doc };"],
    hints: ['A delete still has to remember its LSN.'],
    explanation: 'Skip anything not newer than the stored entry, then store either the document or a tombstone with its LSN. The distractor stores `null` for a delete, losing the LSN guard, so a late older upsert would resurrect the document.',
    skills: ['change-data-capture'],
  }),
  parsonsEx({
    slug: 'parsons-lab-claim-timers',
    title: 'Fire due timers once',
    prompt: 'Arrange the lines into `claimDue(timers, now)`, which marks pending, due timers as fired (earliest first) and returns their ids.',
    lines: [
      'function claimDue(timers, now) {',
      "  const due = timers.filter((t) => t.status === 'pending' && t.dueAt <= now);",
      '  const ordered = [...due].sort((a, b) => a.dueAt - b.dueAt);',
      "  for (const t of ordered) t.status = 'fired';",
      '  return ordered.map((t) => t.id);',
      '}',
    ],
    distractors: ['  const due = timers.filter((t) => t.dueAt <= now);'],
    hints: ['Cancelled and already-fired timers must not fire.'],
    explanation: 'Select only pending timers that are due, order them, mark them fired, and return the ids. The distractor ignores status, so a cancelled reminder or an already-fired cancellation would fire again on every poll.',
    skills: ['durable-workflows'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the missing piece

Each blank is **one decision**: a keyword, an operator, a number, or the name of a mechanism. These are exactly the details that get fumbled in a follow-up: is it \`SKIP LOCKED\` or \`NOWAIT\`? Does the session keep the min or the max LSN? Is a stale token *lower* or *higher*?

Code blanks are case-sensitive (SQL keywords accept both cases here); spacing does not matter. Prose blanks are case-insensitive and accept common spellings.

### Worked example

\`\`\`js
const overlap = r + w ___ n;          // every read meets every successful write
const minLsn = Math.___(writeLsn, readLsn);
\`\`\`

Reasoning: overlap needs strictly more replicas than N between the two sets, so \`>\`. The session's bound must cover both what it wrote and what it read, so \`max\`. Answers: \`>\`, \`max\`.

### Common mistakes

- Choosing \`>=\` where only strict inequality is safe (quorums, majorities).
- Writing a whole expression when the blank asks for one token.
- Mixing up which side of a comparison is "stale": a token or LSN *lower* than the one already seen is the old one.
`, [
  fillEx({
    slug: 'fill-lab-skip-locked',
    title: 'Claim without waiting',
    prompt: 'Complete the query so ten workers claim different jobs without blocking each other.',
    template: "SELECT id FROM jobs\nWHERE status = 'queued'\nORDER BY run_at, id\nLIMIT 10\nFOR UPDATE ___ ___;",
    blanks: [['SKIP', 'skip'], ['LOCKED', 'locked']],
    hints: ['Rows another transaction holds should be passed over.'],
    explanation: '`FOR UPDATE SKIP LOCKED` locks the rows this worker takes and skips rows other workers already hold, which is exactly queue semantics.',
  }),
  fillEx({
    slug: 'fill-lab-write-skew',
    title: 'Name the anomaly mechanics',
    mode: 'text',
    prompt: 'Fill in the description of write skew.',
    template: 'Write skew happens when two transactions read an overlapping set of rows and then write ___ rows. Snapshot isolation does not catch it because it only aborts on ___ conflicts.',
    blanks: [['different', 'distinct', 'separate'], ['write-write', 'write write', 'ww']],
    hints: ['If they wrote the same row, first-committer-wins would fire.'],
    explanation: 'The writes do not collide, so snapshot isolation sees nothing to abort. Only a read-write check (SERIALIZABLE) or a lock on the rows read stops it.',
  }),
  fillEx({
    slug: 'fill-lab-majority',
    title: 'Majorities',
    mode: 'text',
    prompt: 'Fill in the numbers for a 5-node cluster.',
    template: 'A strict majority of 5 nodes is ___ nodes, so the cluster keeps a majority with up to ___ nodes failed.',
    blanks: [['3', 'three'], ['2', 'two']],
    hints: ['Strictly more than half.'],
    explanation: 'floor(5 / 2) + 1 = 3, so two nodes can fail. That is why clusters use odd sizes: 4 nodes also tolerate only one failure.',
  }),
  fillEx({
    slug: 'fill-lab-fencing',
    title: 'Fencing in one sentence',
    mode: 'text',
    prompt: 'Complete the fencing rule.',
    template: 'Every lease grant returns a ___ token that only increases. The storage rejects any write whose token is ___ than the highest token it has accepted.',
    blanks: [['fencing'], ['lower', 'smaller', 'less']],
    hints: ['The old leader holds the smaller number.'],
    explanation: 'A paused old leader still carries its old, smaller token; because storage remembers the highest token, the old leader\'s late writes are refused.',
  }),
  fillEx({
    slug: 'fill-lab-session-lsn',
    title: 'Session routing',
    prompt: 'Complete the session bound and the replica filter.',
    template: 'session.minLsn = Math.___(session.writeLsn, session.readLsn);\nconst fresh = replicas.filter((r) => r.appliedLsn ___ session.minLsn);',
    blanks: [['max'], ['>=']],
    hints: ['A replica that applied exactly the bound is fresh enough.'],
    explanation: 'The bound is the larger of what the session wrote and read, and a replica qualifies once it has applied at least that LSN.',
  }),
  fillEx({
    slug: 'fill-lab-pivot',
    title: 'Pivot rules',
    mode: 'text',
    prompt: 'Complete the saga rules.',
    template: 'Steps before the ___ are compensated newest first if something fails. Steps after it are ___ until they succeed.',
    blanks: [['pivot', 'pivot step'], ['retried', 'retriable', 'retryable', 'retry']],
    hints: ['The point of no return.'],
    explanation: 'Before the pivot you can still undo; after it you can only go forward, so later steps must be designed to succeed eventually.',
  }),
  fillEx({
    slug: 'fill-lab-tuple-cursor',
    title: 'A cursor that survives ties',
    prompt: 'Complete the polling query so rows that share a timestamp are never skipped.',
    template: 'SELECT id, updated_at FROM items\nWHERE updated_at > ? OR (updated_at = ? AND id ___ ?)\nORDER BY updated_at, ___\nLIMIT ?;',
    blanks: [['>'], ['id']],
    hints: ['The id breaks ties in both the filter and the order.'],
    explanation: 'The tuple `(updated_at, id)` is a strict total order, so the next page starts exactly after the last row returned even when many rows share a timestamp.',
  }),
  fillEx({
    slug: 'fill-lab-event-store',
    title: 'Event store guards',
    prompt: 'Complete the constraint that makes appends race-proof and the projection\'s skip rule.',
    template: 'CREATE TABLE events (stream_id TEXT, version INTEGER, type TEXT, data TEXT, ___ (stream_id, version));\n// a projection skips events with pos ___ checkpoint',
    blanks: [['UNIQUE', 'unique'], ['<=']],
    hints: ['The checkpoint is the last position already applied.'],
    explanation: 'UNIQUE (stream_id, version) guarantees that two concurrent appenders cannot both write version 8. A projection skips everything up to and including its checkpoint, which makes restarts idempotent.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the line that causes the symptom

Each problem gives a production-style symptom and a short function. Click the line that **causes** it, which is not always where it shows up. The bugs here are the ones from this course's lessons, in new clothes: retrying the wrong error, choosing the wrong deadlock victim, a lease boundary off by one, a per-session check that forgets the key, a catch-up that starts too late, a history entry written too early.

### Worked example

Symptom: after a crash, resuming a workflow skips the shipping step and returns \`null\` for it.

\`\`\`js
async function activity(name, input) {
  const i = step++;
  if (i < history.length) return history[i].result;
  history.push({ name, input, result: null });       // recorded before it ran
  const result = await activities[name](input);
  history[i].result = result;
  return result;
}
\`\`\`

Reasoning: the shipping activity threw, but line 4 had already recorded the step with \`result: null\`. On resume, line 3 replays that fake record instead of running the activity. The fix is to push only after the activity resolves. The symptom appears on line 3; the cause is line 4.

### Common mistakes

- Clicking the line where the wrong value is returned instead of where it was produced.
- Picking a line that is suspicious but does not explain the exact symptom.
- Ignoring boundary conditions (\`<\` vs \`<=\`): several bugs here live in one character.
`, [
  spotEx({
    slug: 'spot-lab-retry-code',
    title: 'Serialization failures are not retried',
    prompt: 'Under SERIALIZABLE, booking requests fail at once with "could not serialize access" (SQLSTATE 40001), while duplicate-key errors (23505) are retried three times pointlessly. Click the buggy line.',
    code: code`
      async function withRetry(runTx) {
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            return await runTx();
          } catch (err) {
            if (err.code !== '23505') throw err;
          }
        }
        throw new Error('gave up');
      }`,
    bugLines: [6],
    hints: ['Which SQLSTATE means "retry me"?'],
    explanation: 'Line 6 retries unique violations (a real answer: the row exists) and rethrows serialization failures (the one error that should be retried). It should test `err.code !== \'40001\'`.',
    skills: ['isolation-levels', 'debugging'],
  }),
  spotEx({
    slug: 'spot-lab-oldest-victim',
    title: 'The long report keeps dying',
    prompt: 'A two-hour reporting transaction is aborted in every deadlock, while 5 ms transactions survive and the report never finishes. The victim should be the youngest transaction. Click the buggy line.',
    code: code`
      function chooseVictim(cycle, txns) {
        const sorted = [...cycle].sort((a, b) => txns[a].startedAt - txns[b].startedAt);
        return sorted[0];
      }`,
    bugLines: [2],
    hints: ['Which transaction is first after an ascending sort by start time?'],
    explanation: 'Line 2 sorts ascending, so `sorted[0]` is the oldest transaction, the one with the most work to redo. Sorting by `startedAt` descending picks the youngest and lets long transactions finish.',
    skills: ['db-locking', 'debugging'],
  }),
  spotEx({
    slug: 'spot-lab-lease-boundary',
    title: 'Two leaders at the expiry instant',
    prompt: '`acquire` grants a new lease when `now >= expiresAt`. At exactly `now === expiresAt`, B acquires the lease, yet `holder(lease, now)` still reports A, so both act as leader. Click the buggy line.',
    code: code`
      function holder(lease, now) {
        if (lease.holder === null) return null;
        if (now <= lease.expiresAt) return lease.holder;
        return null;
      }`,
    bugLines: [3],
    hints: ['A lease is valid while `now < expiresAt`.'],
    explanation: 'Line 3 treats the expiry instant as still valid, while `acquire` treats it as expired, so for one tick both nodes hold the lease. Both functions must use the same half-open interval: valid while `now < expiresAt`. (Fencing tokens would still protect storage, but leadership beliefs should not overlap.)',
    skills: ['failover', 'debugging'],
  }),
  spotEx({
    slug: 'spot-lab-monotonic-key',
    title: 'A violation that is not one',
    prompt: 'A session reads `post` at version 3, then `profile` at version 1. The checker reports a monotonic-read violation, but these are different keys. Click the buggy line.',
    code: code`
      function violations(history) {
        const seen = {};
        const out = [];
        for (const h of history) {
          const k = h.session;
          if (seen[k] !== undefined && h.version < seen[k]) out.push(h);
          seen[k] = Math.max(seen[k] ?? 0, h.version);
        }
        return out;
      }`,
    bugLines: [5],
    hints: ['Monotonic reads is per session and per item.'],
    explanation: 'Line 5 keys the "highest seen" map by session alone, so versions of unrelated keys are compared. It should key by session and key together (`h.session + \'|\' + h.key`).',
    skills: ['consistency', 'debugging'],
  }),
  spotEx({
    slug: 'spot-lab-vc-keys',
    title: 'Concurrent edits look equal',
    prompt: '`compareVC({ eu: 1 }, { eu: 1, us: 1 })` returns `\'equal\'`. It should return `\'before\'`: the second clock has seen a US event the first has not. Click the buggy line.',
    code: code`
      function compareVC(a, b) {
        const nodes = Object.keys(a);
        const less = nodes.some((n) => a[n] < (b[n] ?? 0));
        const more = nodes.some((n) => a[n] > (b[n] ?? 0));
        if (less && more) return 'concurrent';
        return less ? 'before' : more ? 'after' : 'equal';
      }`,
    bugLines: [2],
    hints: ['Which node ids are compared?'],
    explanation: 'Line 2 only looks at nodes present in `a`, so entries that exist only in `b` are never compared. The node list must be the union of both clocks\' keys, with missing entries counted as 0.',
    skills: ['consistency', 'debugging'],
  }),
  spotEx({
    slug: 'spot-lab-undo-failed',
    title: 'Undoing a hold that never existed',
    prompt: 'When `hold-credit` fails, the saga sends `undo:hold-credit` for a hold that was never created; the credit service returns 404 and the saga stalls. Click the buggy line.',
    code: code`
      function undoList(steps, failedIndex) {
        return steps
          .slice(0, failedIndex + 1)
          .filter((s) => s.type === 'compensatable')
          .map((s) => 'undo:' + s.name)
          .reverse();
      }`,
    bugLines: [3],
    hints: ['Did the failed step complete?'],
    explanation: 'Line 3 includes the failed step itself. Only steps that completed need compensating, so the slice must end at `failedIndex`. (Compensations should also tolerate "not found" for robustness, but the cause here is the slice.)',
    skills: ['distributed-transactions', 'debugging'],
  }),
  spotEx({
    slug: 'spot-lab-backfill-gap',
    title: 'The new index misses recent writes',
    prompt: 'A new search index is backfilled from a snapshot that took 40 minutes to load. Products edited during those 40 minutes show old data in the new index forever. Click the buggy line.',
    code: code`
      function backfill(source, log, index) {
        const snap = source.snapshot();
        index.load(snap.rows);
        const tail = log.readFrom(log.headLsn());
        for (const c of tail) index.apply(c);
      }`,
    bugLines: [4],
    hints: ['Where should catch-up start: now, or where the snapshot was taken?'],
    explanation: 'Line 4 starts the catch-up at the current head, skipping every change made while the snapshot loaded. It must read from the snapshot\'s LSN (`log.readFrom(snap.lsn)`), so the hand-off is gapless.',
    skills: ['change-data-capture', 'debugging'],
  }),
  spotEx({
    slug: 'spot-lab-history-early',
    title: 'Resume skips the shipment',
    prompt: 'The `ship` activity throws ("carrier down"). After resuming, the workflow skips shipping entirely and returns `null` as the shipment id. Click the buggy line.',
    code: code`
      async function activity(name, input) {
        const i = step++;
        if (i < history.length) return history[i].result;
        history.push({ name, input, result: null });
        const result = await activities[name](input);
        history[i].result = result;
        return result;
      }`,
    bugLines: [4],
    hints: ['When does a step count as completed?'],
    explanation: 'Line 4 records the step before the activity has run. When the activity throws, the history keeps a fake completed entry with `null`, and the resume replays it instead of shipping. Record only after the activity resolves.',
    skills: ['durable-workflows', 'debugging'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect problems to mechanisms

Matching builds the reflex interviewers test in follow-ups: hear a symptom, name the mechanism. "The old leader wrote after failover" should trigger "fencing tokens" before you have finished thinking. Each set below draws on one or two modules of the course.

Work through the left column first and say your match out loud before using the dropdown. If two right-hand options both seem to fit, look for the one that fixes the **cause** rather than reducing the symptom.

### Worked example

Left: *A deleted product reappears in search.* Candidates on the right: "projection lag behind the write" and "no tombstone kept for the delete".

Reasoning: projection lag delays changes; it does not undo a delete. A resurrection needs something that forgot the delete happened: the index removed the entry, lost its LSN, and accepted a late older upsert. The match is "no tombstone kept for the delete".

### Common mistakes

- Matching on a shared word ("lag", "lock") instead of the mechanism.
- Picking a mitigation (longer timeouts, bigger caches) over the actual fix.
- Not using elimination: after the confident pairs, the remaining ones usually decide themselves.
`, [
  matchEx({
    slug: 'match-lab-failure-fix',
    title: 'Failure and its fix',
    prompt: 'Match each failure from the isolation and replication modules with the mechanism that fixes it.',
    pairs: [
      ['Two doctors both go off call', 'Lock the rows the decision read'],
      ['Transfers A-to-B and B-to-A deadlock', 'Lock rows in one global order'],
      ['A paused old leader writes after failover', 'Fencing tokens checked by storage'],
      ['A quorum read returns stale data', 'Make R + W exceed N'],
      ['Failover loses the last second of writes', 'A synchronous standby'],
    ],
    hints: ['Each fix removes the cause, not just the symptom.'],
    explanation: 'Write skew needs the read set locked; deadlocks need a global lock order; stale leaders need fencing at the storage; stale quorum reads need overlap; and only synchronous replication removes the lost tail.',
  }),
  matchEx({
    slug: 'match-lab-clocks',
    title: 'Clocks and convergent types',
    prompt: 'Match each mechanism with what it gives you.',
    pairs: [
      ['Lamport clock', 'An order consistent with causality'],
      ['Vector clock', 'Detects that two updates were concurrent'],
      ['Hybrid logical clock', 'Causal order that stays close to wall time'],
      ['Wall-clock last-writer-wins', 'Can silently drop a truly later write'],
      ['G-Counter', 'Per-node slots merged by taking the max'],
    ],
    hints: ['One of these is the failure mode the others avoid.'],
    explanation: 'Lamport clocks order, vector clocks detect concurrency, HLCs add closeness to real time, and a G-Counter is the simplest CRDT. Wall-clock LWW is the pitfall that motivates all of them.',
  }),
  matchEx({
    slug: 'match-lab-txn-strategy',
    title: 'Which transaction strategy?',
    prompt: 'Match each situation with the coordination approach that fits.',
    pairs: [
      ['Order and payment rows in one Postgres database', 'One local transaction'],
      ['Order, payment and shipping services over HTTP', 'An orchestrated saga with an outbox'],
      ['Two databases under one XA transaction manager', 'Two-phase commit'],
      ['An instant invariant spanning two aggregates', 'Move the aggregate boundary'],
    ],
    hints: ['Start from "can one database do it?"'],
    explanation: 'Data that changes together should live together: then a local transaction suffices. Across services, sagas with an outbox; 2PC only where every participant supports prepare; and an invariant that must hold instantly across aggregates says the boundary is wrong.',
  }),
  matchEx({
    slug: 'match-lab-derived-symptoms',
    title: 'Derived-data and workflow symptoms',
    prompt: 'Match each symptom with its most likely cause.',
    pairs: [
      ['A deleted product reappears in search', 'No tombstone kept for the delete'],
      ['A new index misses writes made during backfill', 'Catch-up started after the snapshot LSN'],
      ['The list does not show the user\'s rename yet', 'Projection lag behind the write side'],
      ['In-flight workflows fail right after a deploy', 'Replay hit changed workflow code'],
      ['Order cancelled but the customer is still charged', 'Late payment has no refund path'],
    ],
    hints: ['Look for the cause that explains the exact symptom.'],
    explanation: 'Each symptom points to one mechanism from modules 5 and 6: tombstones and LSN guards, snapshot-then-catch-up, projection lag, deterministic replay, and late events in a process manager.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Think it through, one prediction at a time

Each worked example is a short design follow-up from this course, broken into steps. Before revealing each step, answer its checkpoint: predict what the next step will show. The point is to rehearse the *sequence* of a strong answer, because in an interview the order is what makes it sound deliberate: name the risk, pick the mechanism, state its cost, say what you would monitor.

### Worked example

Prompt: *"Users report seeing their edits disappear after you added read replicas."*

1. Name the anomaly: read-your-writes (and possibly monotonic reads) violated by replica lag.
2. Mechanism: return the commit LSN, keep it in the session, route reads only to replicas at or past it, fall back to the primary.
3. Cost: some reads hit the primary during lag spikes.
4. Monitor: replica lag and the fallback ratio.

Notice that each step only uses what the previous one established. That is the habit the checkpoints train.

### Common mistakes

- Jumping to a mechanism before naming the anomaly or invariant.
- Leaving out the cost of the mechanism you chose.
- Ending without monitoring: every mechanism here has a metric that says it is failing (lag, drift rate, stuck sagas, fallback ratio).
`, [
  stepsEx({
    slug: 'worked-lab-wallet-transfer',
    title: 'Move money between two wallets',
    prompt: 'A fintech app moves balances between wallets in one Postgres database. Two transfers between the same wallets can run at the same time, in opposite directions.',
    steps: [
      { text: 'Start with the invariants: no wallet goes negative, and money is neither created nor destroyed. Both wallets live in one database, so one local transaction can hold both updates.',
        question: 'How should each balance change be written?', options: ['As an atomic `UPDATE ... SET balance = balance + ?` inside one transaction', 'Read both balances, compute in code, then write the new totals in two plain updates', 'Two separate transactions, one per wallet'], answer: 0 },
      { text: 'Atomic relative updates avoid lost updates even at READ COMMITTED, and a `CHECK (balance >= 0)` constraint rejects an overdraft. The transaction makes the debit and credit all-or-nothing.',
        question: 'Opposite-direction transfers still deadlock sometimes. Why?', options: ['They lock the two rows in opposite orders', 'The CHECK constraint holds a table lock until commit', 'READ COMMITTED causes deadlocks'], answer: 0 },
      { text: 'A-to-B locks A then B; B-to-A locks B then A. Updating rows in ascending id order removes the cycle.',
        question: 'What should the code still do if the database reports a deadlock or serialization failure?', options: ['Retry the whole transaction with backoff', 'Return an error to the user immediately', 'Retry only the failed statement'], answer: 0 },
      { text: 'Keep a bounded retry for deadlocks and 40001s anyway (other code paths may lock differently), and alert if the retry rate climbs. Summary: one transaction, relative updates, a CHECK constraint, id-ordered locking, and retries as a safety net.' },
    ],
    hints: ['One database means one transaction is available.'],
    explanation: 'This combines module 1 end to end: the anomaly (lost update), the constraint, the lock order, and the retry loop, each with its reason.',
    skills: ['db-locking', 'isolation-levels'],
  }),
  stepsEx({
    slug: 'worked-lab-replica-routing',
    title: 'Adding read replicas without surprising users',
    prompt: 'A SaaS dashboard is read-heavy, so you add two async read replicas. The interviewer asks what changes for users.',
    steps: [
      { text: 'Replicas lag by milliseconds to seconds. A user who saves a setting and reloads may read a replica that has not applied it.',
        question: 'Which guarantee does that violate?', options: ['Read-your-writes', 'Linearizability across all users', 'Serializability'], answer: 0 },
      { text: 'Fix it per session: every write returns its commit LSN; the session keeps the highest LSN it wrote or read; reads go to a replica only if it has applied at least that LSN.',
        question: 'What happens when no replica is fresh enough?', options: ['The read goes to the primary', 'The read fails', 'The read waits indefinitely'], answer: 0 },
      { text: 'The primary is always fresh, so it serves the fallback. During a lag spike more reads fall back, which is the cost of the guarantee.',
        question: 'The primary fails. With async replication, what must you tell the interviewer?', options: ['The promoted replica may be missing the last writes (RPO > 0), and the old primary must be fenced', 'Nothing changes', 'Replicas guarantee no data loss'], answer: 0 },
      { text: 'Promote the most caught-up replica, quantify the lost tail from replication lag, fence the old primary, and redirect clients. Monitor replica lag, the primary-fallback ratio, and failover drills. This is modules 2 and 3 in one answer.' },
    ],
    hints: ['Name the session guarantee first.'],
    explanation: 'Read replicas create two follow-ups: stale reads (answered with session LSN routing) and failover data loss (answered with promotion, fencing and RPO). A complete answer covers both with numbers.',
    skills: ['consistency', 'failover'],
  }),
  stepsEx({
    slug: 'worked-lab-search-sync',
    title: 'Keep search in sync with Postgres',
    prompt: 'Product data lives in Postgres; search runs on a separate index. The interviewer asks how the index stays correct.',
    steps: [
      { text: 'Rule out the dual write: updating Postgres and then the index in application code loses updates on a crash between the two.',
        question: 'What should carry changes to the index instead?', options: ['An outbox or log-based CDC', 'A nightly full reindex only', 'The browser, after each save'], answer: 0 },
      { text: 'CDC (or an outbox relayed by CDC) delivers every committed change at least once, possibly out of order across partitions.',
        question: 'How must the indexer apply changes?', options: ['Skip any change whose LSN is not newer than the stored one, and keep tombstones', 'Apply them in arrival order', 'Apply only the newest change per hour for each document, and drop the rest as noise'], answer: 0 },
      { text: 'LSN-guarded, tombstone-keeping apply makes the indexer idempotent and order-safe per document. Still, drift happens: bugs, missed partitions, manual fixes.',
        question: 'How do you detect drift cheaply?', options: ['Compare per-bucket counts and checksums, then diff only differing buckets', 'Compare every document in both stores every minute, field by field, forever', 'Wait for user reports'], answer: 0 },
      { text: 'Bucket checksums narrow drift to a few buckets; a drift report lists missing, extra and stale ids; small drift gets a targeted reindex, large drift a rebuild into a new index (snapshot at an LSN, catch up, alias swap). Monitor CDC lag, replication-slot WAL retention, and the drift rate.' },
    ],
    hints: ['Correct delivery first, then correct apply, then detection and repair.'],
    explanation: 'This is module 5 as one answer: capture without dual writes, an idempotent LSN-guarded consumer, cheap drift detection, and a zero-downtime rebuild path.',
    skills: ['change-data-capture'],
  }),
  stepsEx({
    slug: 'worked-lab-trial-expiry',
    title: 'Expire trials and chase failed payments',
    prompt: 'A SaaS product must downgrade accounts 14 days after a trial starts unless they subscribe, and retry failed renewals on days 1, 3 and 7.',
    steps: [
      { text: 'These are business deadlines that must survive deploys, so they go in a durable timer table, claimed once per due time, not in `setTimeout` or a cron job that scans and acts without claiming.',
        question: 'A customer subscribes one second after the downgrade timer fired. What should the process manager do?', options: ['Handle the late event: re-upgrade the account (and refund nothing, since they are now paying)', 'Ignore the subscription', 'Crash the workflow'], answer: 0 },
      { text: 'Late events are guaranteed: the process manager must have a path for every (state, event) pair, including "subscribed after downgrade". Duplicate events must be no-ops.',
        question: 'Would you build this on a durable workflow engine?', options: ['Possibly: it gives history, timers and retries, but workflow code must be deterministic and versioned', 'Always: engines make activities exactly-once, so a charge can never run twice even after a worker crashes', 'Never: engines cannot handle timers'], answer: 0 },
      { text: 'An engine fits well when there are many long, branching processes. Its rules: no wall-clock time or randomness in workflow code, version changes with patch markers, and activities still need idempotency keys (charges keyed by account and attempt).',
        question: 'What should you monitor?', options: ['Overdue timers, stuck process instances, and retry outcomes', 'Only CPU usage', 'The number of workflow types registered with the workflow engine'], answer: 0 },
      { text: 'Alert when timers are overdue (the poller is down), when instances sit in one state too long, and on renewal recovery rates. Summary: durable timers, a reducer with late-event paths, an engine only if it earns its rules, idempotent charges, and monitoring.' },
    ],
    hints: ['Deadlines must outlive processes.'],
    explanation: 'Module 6 in one answer: durable timers, a process manager that handles late and duplicate events, a reasoned build-vs-buy on workflow engines, and idempotency where side effects happen.',
    skills: ['durable-workflows'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
