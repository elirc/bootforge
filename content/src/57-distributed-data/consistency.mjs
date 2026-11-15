import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, sol, rubric } from './_dd.mjs';

const M = 'consistency';

// ---------- build-time references (also shipped as solutions) ----------

function pickReplica(replicas, session) {
  const fresh = replicas.filter((r) => r.appliedLsn >= session.minLsn);
  const sorted = [...fresh].sort((a, b) => a.latencyMs - b.latencyMs || (a.id < b.id ? -1 : 1));
  if (sorted.length === 0) return 'primary';
  return sorted[0].id;
}

function updateSession(session, response) {
  const writeLsn = response.kind === 'write' ? Math.max(session.writeLsn, response.lsn) : session.writeLsn;
  const readLsn = response.kind === 'read' ? Math.max(session.readLsn, response.lsn) : session.readLsn;
  return { ...session, writeLsn, readLsn, minLsn: Math.max(writeLsn, readLsn) };
}

function monotonicReadViolations(history) {
  const seen = {};
  const out = [];
  history.forEach((h, index) => {
    const k = h.session + '|' + h.key;
    if (seen[k] !== undefined && h.version < seen[k]) out.push({ index, session: h.session, key: h.key, saw: h.version, before: seen[k] });
    seen[k] = Math.max(seen[k] ?? h.version, h.version);
  });
  return out;
}

function causalViolations(visibleOrder, deps) {
  const out = [];
  visibleOrder.forEach((id, i) => {
    for (const parent of deps[id] ?? []) {
      const at = visibleOrder.indexOf(parent);
      if (at === -1 || at > i) out.push({ id, missing: parent });
    }
  });
  return out;
}

function routeSession(replicas, session, ops) {
  const reps = replicas.map((r) => ({ ...r, appliedLsn: 0 }));
  let s = { ...session };
  const log = [];
  let primaryLsn = 0;
  const reads = [];
  const valueAt = (key, lsn) => {
    let v = null;
    for (const e of log) if (e.key === key && e.lsn <= lsn) v = e.value;
    return v;
  };
  for (const op of ops) {
    if (op.type === 'write') {
      primaryLsn += 1;
      log.push({ lsn: primaryLsn, key: op.key, value: op.value });
      s = updateSession(s, { kind: 'write', lsn: primaryLsn });
    } else if (op.type === 'replicate') {
      const r = reps.find((x) => x.id === op.replica);
      r.appliedLsn = Math.min(primaryLsn, Math.max(r.appliedLsn, op.lsn));
    } else if (op.type === 'read') {
      const target = pickReplica(reps, s);
      const lsn = target === 'primary' ? primaryLsn : reps.find((x) => x.id === target).appliedLsn;
      reads.push({ key: op.key, value: valueAt(op.key, lsn), from: target, lsn });
      s = updateSession(s, { kind: 'read', lsn });
    }
  }
  return { reads, session: s };
}

function majoritySide(sides) {
  const total = Object.values(sides).reduce((sum, n) => sum + n, 0);
  const entry = Object.entries(sides).find(([, n]) => n * 2 > total);
  return entry ? entry[0] : null;
}

function duringPartition(ops, mode, sides) {
  const majority = majoritySide(sides);
  const accepted = [];
  const rejected = [];
  const sidesByKey = {};
  for (const op of ops) {
    if (mode === 'CP' && op.side !== majority) {
      rejected.push(op.id);
      continue;
    }
    accepted.push(op.id);
    if (!sidesByKey[op.key]) sidesByKey[op.key] = [];
    if (!sidesByKey[op.key].includes(op.side)) sidesByKey[op.key].push(op.side);
  }
  const conflicts = Object.keys(sidesByKey).filter((k) => sidesByKey[k].length > 1).sort();
  return { accepted, rejected, conflicts };
}

function opPolicy(ops) {
  return ops.map((o) => {
    if (o.invariant) return { name: o.name, policy: 'CP', reason: 'must not violate an invariant during a partition' };
    if (o.mergeable) return { name: o.name, policy: 'AP', reason: 'concurrent writes can be merged' };
    if (o.staleOk) return { name: o.name, policy: 'AP', reason: 'stale reads are acceptable' };
    return { name: o.name, policy: 'CP', reason: 'no merge rule, so refuse rather than diverge' };
  });
}

function strongReadLatency(rttsMs) {
  const sorted = [...rttsMs].sort((a, b) => a - b);
  const majority = Math.floor(sorted.length / 2) + 1;
  return { majority, strongMs: sorted[majority - 1], eventualMs: sorted[0] };
}

function compareVC(a, b) {
  const nodes = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  const less = nodes.some((n) => (a[n] ?? 0) < (b[n] ?? 0));
  const more = nodes.some((n) => (a[n] ?? 0) > (b[n] ?? 0));
  if (less && more) return 'concurrent';
  if (less) return 'before';
  if (more) return 'after';
  return 'equal';
}

function lwwLosers(writes, skewByNode) {
  const stamp = (w) => w.trueTime + (skewByNode[w.node] ?? 0);
  const winners = {};
  for (const w of writes) {
    const cur = winners[w.key];
    if (!cur || stamp(w) > stamp(cur) || (stamp(w) === stamp(cur) && w.node > cur.node)) winners[w.key] = w;
  }
  return writes.filter((w) => w.trueTime > winners[w.key].trueTime).map((w) => w.id).sort();
}

function partitionReport(ops, cluster, policyByOp) {
  const majority = majoritySide(cluster.sides);
  const outcomes = [];
  const sidesByKey = {};
  const rejectedOps = new Set();
  for (const o of ops) {
    const policy = policyByOp[o.op] ?? 'CP';
    const onMajority = o.side === majority;
    let outcome;
    if (policy === 'CP') outcome = onMajority ? 'ok' : 'rejected';
    else if (o.kind === 'write') outcome = 'accepted';
    else outcome = onMajority ? 'ok' : 'possibly-stale';
    outcomes.push({ id: o.id, outcome });
    if (outcome === 'rejected') rejectedOps.add(o.op);
    if (o.kind === 'write' && outcome !== 'rejected') {
      if (!sidesByKey[o.key]) sidesByKey[o.key] = new Set();
      sidesByKey[o.key].add(o.side);
    }
  }
  const conflicts = Object.keys(sidesByKey).filter((k) => sidesByKey[k].size > 1).sort();
  return { outcomes, conflicts, rejectedOps: [...rejectedOps].sort() };
}

// ---------- data ----------
const REPLICAS = [{ id: 'r-fast', latencyMs: 2 }, { id: 'r-slow', latencyMs: 9 }];
const SESSION0 = { writeLsn: 0, readLsn: 0, minLsn: 0 };
const ROUTE_OPS = [
  { type: 'write', key: 'bio', value: 'v1' },
  { type: 'replicate', replica: 'r-slow', lsn: 1 },
  { type: 'read', key: 'bio' },
  { type: 'replicate', replica: 'r-fast', lsn: 1 },
  { type: 'read', key: 'bio' },
  { type: 'write', key: 'bio', value: 'v2' },
  { type: 'read', key: 'bio' },
  { type: 'replicate', replica: 'r-slow', lsn: 5 },
  { type: 'read', key: 'bio' },
];
const PART_OPS = [
  { id: 1, op: 'checkout', kind: 'write', key: 'order:9', side: 'east' },
  { id: 2, op: 'checkout', kind: 'write', key: 'order:7', side: 'west' },
  { id: 3, op: 'like', kind: 'write', key: 'post:1', side: 'east' },
  { id: 4, op: 'like', kind: 'write', key: 'post:1', side: 'west' },
  { id: 5, op: 'viewCatalog', kind: 'read', key: 'sku:3', side: 'west' },
  { id: 6, op: 'viewCatalog', kind: 'read', key: 'sku:3', side: 'east' },
  { id: 7, op: 'editProfile', kind: 'write', key: 'user:4', side: 'west' },
];
const PART_POLICY = { checkout: 'CP', like: 'AP', viewCatalog: 'AP' };

// ---------- Lesson 1: session guarantees ----------

const sessions = lesson('session-guarantees', 'Session guarantees and linearizability', `
## What users actually notice

Most "consistency" bugs users report are **session** bugs, not global ones:

| guarantee | the bug it prevents |
|---|---|
| read-your-writes | "I saved my bio and the page still shows the old one" |
| monotonic reads | "the comment appeared, then vanished when I refreshed" |
| monotonic writes | "my two edits were applied in the wrong order" |
| writes-follow-reads (causal) | "a reply showed up before the message it answers" |

Course 29 introduced read-your-writes with a replica lag window, and course 31's \`choose-read-target\` sent a user's reads to the primary after a write. The general mechanism is an **LSN token**: every write returns the log sequence number it committed at, the session remembers the highest LSN it wrote *and* the highest it read, and a read may go to a replica only if that replica has applied at least that LSN. Otherwise it goes to the primary (or waits).

**Linearizability** is the much stronger global property: every operation appears to happen at one instant between its start and end, so once a write completes, nobody anywhere reads the old value. It is what you need for a lock or a unique username check, and it costs coordination on every read. Do not confuse it with **serializability**, which is about multi-object transactions appearing in *some* serial order, not real-time order.

> **How this comes up in the interview**
> - "You added read replicas. What breaks?" Users not seeing their own writes; answer with LSN tokens or primary reads after writes.
> - "Do you need strong consistency here?" Usually only per-session guarantees; say which one and how you implement it.

### Worked example: choosing a replica

\`\`\`js
function pickReplica(replicas, session) {
  const fresh = replicas.filter((r) => r.appliedLsn >= session.minLsn);   // caught up enough
  const sorted = [...fresh].sort((a, b) => a.latencyMs - b.latencyMs || (a.id < b.id ? -1 : 1));
  if (sorted.length === 0) return 'primary';                              // nobody is fresh
  return sorted[0].id;                                                    // fastest fresh one
}
\`\`\`

Line 2 is the whole guarantee: a replica qualifies only if it has applied everything this session wrote or already saw. Line 3 prefers the fastest qualifying replica. Line 4 falls back to the primary, which always has every committed write. \`session.minLsn\` is the larger of the last written and last read LSN; using only the write LSN gives read-your-writes but lets reads go backwards.

The replicas and LSNs here are a **simulation**; in Postgres the same idea uses \`pg_current_wal_lsn()\` on the primary and \`pg_last_wal_replay_lsn()\` on replicas.

### Common mistakes

- Sending "reads after writes" to the primary forever, instead of only until a replica catches up.
- Tracking only the write LSN, so a session that read fresh data can be routed to a staler replica next.
- Claiming read replicas are "eventually consistent, so fine" without naming the user-visible anomaly.
- Calling a system linearizable because it uses quorums.
`, [
  quiz({
    slug: 'quiz-linearizable-vs-serializable',
    prompt: 'Which statement correctly distinguishes linearizability from serializability?',
    options: [
      'Linearizability is real-time order for single objects; serializability is some serial order for transactions',
      'They are two names for the same guarantee',
      'Serializability is the stronger guarantee, so any serializable database is also linearizable for every single object',
      'Linearizability applies only to SQL databases',
    ],
    answer: 0,
    hints: ['One is about real time, the other about transactions over many objects.'],
    explanation: 'Linearizability is a recency guarantee on individual objects: once a write completes, everyone sees it. Serializability says concurrent transactions behave like some serial order, which may not match real time. A database can offer either without the other; "strict serializability" is both.',
  }),
  flashcard({
    slug: 'card-linearizable',
    front: 'What does it mean for a single register to be linearizable?',
    back: 'Every read and write appears to take effect atomically at one instant between its start and its end. So once a write has completed (or any read has returned the new value), every later read returns it or something newer.',
    explanation: 'This is the guarantee behind locks, leader election and uniqueness checks, and it requires coordination on reads, not just writes.',
  }),
  stepsEx({
    slug: 'worked-lsn-token',
    title: 'Read-your-writes with an LSN token',
    prompt: 'A user saves their bio. The write commits on the primary at LSN 120. Replica A has applied LSN 118 (2 ms away); replica B has applied 125 (9 ms away).',
    steps: [
      { text: 'The API returns the commit LSN with the response, and the client (or a session cookie) stores `minLsn = 120`.',
        question: 'Which source should serve the next profile read?', options: ['Replica B: it has applied 125 >= 120', 'Replica A: it is fastest', 'Always the primary'], answer: 0 },
      { text: 'Replica A is faster but behind (118 < 120), so it would show the old bio. Replica B qualifies. The read returns data as of LSN 125, so the session raises its read LSN to 125.',
        question: 'A minute later, replica A has applied 123 and B is under maintenance. Where does the next read go?', options: ['The primary: no replica has applied 125', 'Replica A: it has the bio write (120)', 'Replica A: 123 is close enough to 124 for a profile page'], answer: 0 },
      { text: 'The session already saw data as of 125. Replica A at 123 has the bio, but reading from it could move *other* data backwards (a comment seen at 124 would vanish): a monotonic-reads violation. So the read goes to the primary.',
        question: 'What is the cost of this design?', options: ['Some reads fall back to the primary while replicas lag', 'Every read always hits the primary, so the replicas sit idle', 'Writes become slower'], answer: 0 },
      { text: 'The cost is a fraction of reads landing on the primary during lag spikes; monitor that ratio. Saying "LSN token in the session, fall back to the primary, alert on fallback rate" is a complete answer to "how do you handle replica lag?"' },
    ],
    hints: ['Compare each replica\'s applied LSN to the session\'s minimum.'],
    explanation: 'An LSN token turns a vague "eventual consistency" into a precise routing rule. Tracking the read LSN as well as the write LSN is what upgrades read-your-writes to monotonic reads.',
    skills: ['consistency', 'replication'],
  }),
  fnEx({
    slug: 'pick-replica',
    title: 'Pick a fresh-enough replica',
    prompt: 'Export `pickReplica(replicas, session)`. `replicas` is `[{ id, appliedLsn, latencyMs }]`; `session` has `minLsn`. Return the id of the lowest-latency replica whose `appliedLsn >= session.minLsn` (ties by smaller id), or `\'primary\'` if none qualifies.',
    fn: 'pickReplica',
    cases: [
      [[{ id: 'a', appliedLsn: 118, latencyMs: 2 }, { id: 'b', appliedLsn: 125, latencyMs: 9 }], { minLsn: 120 }],
      [[{ id: 'a', appliedLsn: 118, latencyMs: 2 }, { id: 'b', appliedLsn: 119, latencyMs: 9 }], { minLsn: 120 }],
      [[{ id: 'z', appliedLsn: 50, latencyMs: 4 }, { id: 'y', appliedLsn: 60, latencyMs: 4 }, { id: 'x', appliedLsn: 10, latencyMs: 1 }], { minLsn: 40 }],
      [[], { minLsn: 0 }],
    ].map((args) => ({ args, expect: pickReplica(...args) })),
    starter: S('pickReplica(replicas, session)'),
    solution: sol(pickReplica),
    hints: ['Filter by freshness first, then sort the survivors by latency.', "If no replica has `appliedLsn >= session.minLsn`, return `'primary'`; otherwise sort the fresh ones by `latencyMs`, then id, and return the first id."],
    explanation: 'Freshness is a hard constraint and latency a preference, so filter first and sort second. With no fresh replica the primary is always correct, just more expensive.',
    skills: ['consistency', 'replication'],
    reviewOf: ref(M, 'session-guarantees', 'route-session'),
  }),
  fnEx({
    slug: 'update-session',
    title: 'Track write and read LSNs',
    prompt: 'Export `updateSession(session, response)`. `session` is `{ writeLsn, readLsn, minLsn }`; `response` is `{ kind: \'write\'|\'read\', lsn }`. A write raises `writeLsn` to at least `lsn`; a read raises `readLsn` to at least `lsn` (never lower either). Return a **new** session with `minLsn = max(writeLsn, readLsn)`, keeping any other session fields.',
    fn: 'updateSession',
    cases: [
      [{ writeLsn: 0, readLsn: 0, minLsn: 0 }, { kind: 'write', lsn: 120 }],
      [{ writeLsn: 120, readLsn: 0, minLsn: 120 }, { kind: 'read', lsn: 125 }],
      [{ writeLsn: 120, readLsn: 125, minLsn: 125, user: 'u1' }, { kind: 'read', lsn: 121 }],
      [{ writeLsn: 130, readLsn: 125, minLsn: 130 }, { kind: 'write', lsn: 128 }],
    ].map((args) => ({ args, expect: updateSession(...args) })),
    starter: S('updateSession(session, response)'),
    solution: sol(updateSession),
    hints: ['Use `Math.max` so an older response never lowers a bound.', "Spread the old session, raise only the field that matches `response.kind` with `Math.max`, then set `minLsn` from the two new values."],
    explanation: 'The write LSN gives read-your-writes; the read LSN gives monotonic reads; their maximum is the bound `pickReplica` enforces. Responses can arrive out of order, so every update is a max, never an assignment.',
    skills: ['consistency', 'immutability'],
  }),
  fnEx({
    slug: 'monotonic-violations',
    title: 'Find monotonic-read violations',
    prompt: 'Export `monotonicReadViolations(history)`. `history` is an ordered list of reads `{ session, key, version }`. A violation is a read whose version is lower than the highest version **that session** previously read for **that key**. Return `[{ index, session, key, saw, before }]` (`saw` = this version, `before` = the earlier highest).',
    fn: 'monotonicReadViolations',
    cases: [
      [[{ session: 's1', key: 'post', version: 3 }, { session: 's1', key: 'post', version: 2 }, { session: 's2', key: 'post', version: 1 }, { session: 's1', key: 'post', version: 4 }, { session: 's1', key: 'post', version: 3 }]],
      [[{ session: 'a', key: 'x', version: 1 }, { session: 'a', key: 'y', version: 0 }, { session: 'b', key: 'x', version: 0 }]],
      [[{"session":"s1","key":"a","version":3},{"session":"s2","key":"a","version":1},{"session":"s1","key":"b","version":1},{"session":"s1","key":"a","version":2},{"session":"s1","key":"a","version":2},{"session":"s1","key":"a","version":1}]],
    ].map((args) => ({ args, expect: monotonicReadViolations(...args) })),
    starter: S('monotonicReadViolations(history)'),
    solution: sol(monotonicReadViolations),
    hints: ['Key your "highest seen" map by session and key together.', "Compare each read with the highest version seen for `session + '|' + key`; report a lower version, and only raise the stored highest when the new version is greater."],
    explanation: 'Monotonic reads is per session and per item: another user seeing an older version is fine, and the same user seeing an older version of a different key is a different check. Logging this from production read traces is how you prove a replica-routing bug.',
    skills: ['consistency'],
  }),
  fnEx({
    slug: 'causal-violations',
    title: 'Replies before their parents',
    prompt: 'Export `causalViolations(visibleOrder, deps)`. `visibleOrder` lists message ids in the order one replica made them visible; `deps[id]` lists the ids a message causally depends on (a reply depends on its parent). For each message in order, and each of its dependencies in listed order, report `{ id, missing }` when that dependency became visible **later** or never.',
    fn: 'causalViolations',
    cases: [
      [['m1', 'r2', 'm2', 'r3'], { r2: ['m2'], r3: ['r2', 'm1'], m2: [] }],
      [['a', 'b', 'c'], { b: ['a'], c: ['b', 'x'] }],
      [['q'], {}],
    ].map((args) => ({ args, expect: causalViolations(...args) })),
    starter: S('causalViolations(visibleOrder, deps)'),
    solution: sol(causalViolations),
    hints: ['Compare `indexOf(parent)` with the current position; -1 means never visible.', "Report `{ id, missing: dep }` when `visibleOrder.indexOf(dep)` is -1 or greater than the current message's index. Messages without `deps` have nothing to check."],
    explanation: 'Causal consistency means effects never appear before their causes. A replica that applies writes from different partitions out of order shows "reply before question". The usual fixes are carrying dependencies with each write and holding back a message until its dependencies are visible.',
    skills: ['consistency'],
  }),
  outputEx({
    slug: 'output-route-reads',
    title: 'Where do the reads go?',
    code: code`
      const replicas = [{ id: 'A', appliedLsn: 118, latencyMs: 2 }, { id: 'B', appliedLsn: 125, latencyMs: 9 }];
      function pick(minLsn) {
        const fresh = replicas.filter((r) => r.appliedLsn >= minLsn).sort((a, b) => a.latencyMs - b.latencyMs);
        return fresh.length ? fresh[0].id : 'primary';
      }
      let minLsn = 0;
      console.log('before writing:', pick(minLsn));
      minLsn = 120;
      console.log('after write at 120:', pick(minLsn));
      minLsn = Math.max(minLsn, 125);
      console.log('after reading at 125:', pick(minLsn));
      replicas[1].appliedLsn = 124;
      console.log('B rolls back to 124:', pick(minLsn));`,
    hints: ['Each read must go to a replica at or past `minLsn`.'],
    explanation: 'With no history the fastest replica A serves reads. After the write at 120, A (118) is too stale, so B serves. After reading at 125 the bound is 125. When B is replaced by something at 124, no replica qualifies and the read falls back to the primary.',
  }),
  parsonsEx({
    slug: 'parsons-pick-replica',
    title: 'Pick a replica',
    prompt: 'Arrange the lines into `pickReplica(replicas, session)`.',
    lines: [
      'function pickReplica(replicas, session) {',
      '  const fresh = replicas.filter((r) => r.appliedLsn >= session.minLsn);',
      '  const sorted = [...fresh].sort((a, b) => a.latencyMs - b.latencyMs);',
      "  if (sorted.length === 0) return 'primary';",
      '  return sorted[0].id;',
      '}',
    ],
    distractors: ['  const fresh = replicas.filter((r) => r.appliedLsn > session.minLsn);'],
    hints: ['A replica that applied exactly `minLsn` already has the write.'],
    explanation: 'Filter for freshness, sort by latency, fall back to the primary when nothing qualifies. The distractor uses `>` and needlessly rejects a replica that has applied exactly the session\'s LSN.',
    skills: ['consistency'],
  }),
  spotEx({
    slug: 'spot-write-lsn-only',
    title: 'The comment that vanished',
    prompt: 'A user\'s session is `{ writeLsn: 10, readLsn: 50, minLsn: 50 }`. They see a new comment, refresh, and it is gone: the read went to a replica at LSN 45. Click the buggy line.',
    code: code`
      function pickReplica(replicas, session) {
        const fresh = replicas.filter((r) => r.appliedLsn >= session.writeLsn);
        const sorted = [...fresh].sort((a, b) => a.latencyMs - b.latencyMs);
        if (sorted.length === 0) return 'primary';
        return sorted[0].id;
      }`,
    bugLines: [2],
    hints: ['Which LSN protects what the session has already *read*?'],
    explanation: 'Line 2 enforces only read-your-writes. The session already read data at LSN 50, so a replica at 45 moves time backwards. Filtering on `session.minLsn` (the max of write and read LSNs) gives monotonic reads too.',
    skills: ['consistency', 'debugging'],
  }),
  matchEx({
    slug: 'match-guarantees',
    title: 'Guarantee and the bug it prevents',
    prompt: 'Match each consistency guarantee with the user-visible bug it prevents.',
    pairs: [
      ['Read-your-writes', 'You post a comment and cannot see it'],
      ['Monotonic reads', 'A comment appears, then vanishes on refresh'],
      ['Monotonic writes', 'Your two edits apply in the wrong order'],
      ['Writes-follow-reads (causal)', 'A reply is visible before its question'],
      ['Linearizability', 'Someone reads the old value after your write completed'],
    ],
    hints: ['Four are per-session; one is global.'],
    explanation: 'The first four are session guarantees you can implement with tokens and routing. Linearizability is global and real-time: it rules out stale reads for everyone, not just the writer, and costs coordination on reads.',
  }),
  fillEx({
    slug: 'fill-lsn-routing',
    title: 'Describe LSN routing',
    mode: 'text',
    prompt: 'Fill in the routing rule you would say out loud.',
    template: 'Each write returns its commit ___. The session keeps the highest LSN it wrote or read. A read may use a replica whose applied LSN is ___ than or equal to that; otherwise it goes to the ___.',
    blanks: [['lsn', 'log sequence number', 'position'], ['greater', 'higher', 'larger'], ['primary', 'leader']],
    hints: ['A replica must be at least as far along as the session.'],
    explanation: 'That sentence is the whole design: tokens from writes and reads, a freshness filter on replicas, and the primary as the fallback that is always fresh.',
  }),
  codeEx({
    slug: 'route-session',
    title: 'Challenge: route a whole session',
    difficulty: 3,
    prompt:
      'Export `routeSession(replicas, session, ops)`, combining `pickReplica` and `updateSession` (write them as helpers). This is a **simulation** of one primary and some replicas. The database starts empty at LSN 0; `replicas` is `[{ id, latencyMs }]` and each starts with `appliedLsn: 0`. `session` is `{ writeLsn, readLsn, minLsn }`. Process `ops` in order:\n\n' +
      '1. `{ type: \'write\', key, value }`: the primary appends it at LSN `primaryLsn + 1`; update the session with `{ kind: \'write\', lsn }`.\n' +
      '2. `{ type: \'replicate\', replica, lsn }`: that replica\'s `appliedLsn` becomes `min(primaryLsn, max(current, lsn))`.\n' +
      '3. `{ type: \'read\', key }`: target = `pickReplica(currentReplicas, session)`. The read sees LSN = the target\'s `appliedLsn` (or `primaryLsn` for `\'primary\'`); its value is the last write to `key` at or below that LSN, or `null`. Push `{ key, value, from, lsn }`, then update the session with `{ kind: \'read\', lsn }`.\n\n' +
      'Return `{ reads, session }`. Do not mutate the inputs. A correct router never lets one session\'s read LSNs go backwards.',
    starter: S('routeSession(replicas, session, ops)'),
    solution: sol(routeSession, pickReplica, updateSession),
    tests: [
      t('reads your writes and never goes backwards', has('routeSession') + `
        const replicas = ${JSON.stringify(REPLICAS)};
        const ops = ${JSON.stringify(ROUTE_OPS)};
        const r = mod.routeSession(replicas, { writeLsn: 0, readLsn: 0, minLsn: 0 }, ops);
        assert.deepStrictEqual(r, ${JSON.stringify(routeSession(REPLICAS, SESSION0, ROUTE_OPS))});
        for (let i = 1; i < r.reads.length; i++) assert.ok(r.reads[i].lsn >= r.reads[i - 1].lsn, 'read ' + i + ' went backwards');
        assert.deepStrictEqual(replicas, ${JSON.stringify(REPLICAS)}, 'inputs not mutated');`),
      t('falls back to the primary while replicas lag', has('routeSession') + `
        const ops = [{ type: 'write', key: 'k', value: 1 }, { type: 'read', key: 'k' }, { type: 'replicate', replica: 'r1', lsn: 9 }, { type: 'read', key: 'k' }, { type: 'read', key: 'other' }];
        const r = mod.routeSession([{ id: 'r1', latencyMs: 1 }], { writeLsn: 0, readLsn: 0, minLsn: 0 }, ops);
        assert.deepStrictEqual(r.reads, [
          { key: 'k', value: 1, from: 'primary', lsn: 1 },
          { key: 'k', value: 1, from: 'r1', lsn: 1 },
          { key: 'other', value: null, from: 'r1', lsn: 1 },
        ]);
        assert.deepStrictEqual(r.session, { writeLsn: 1, readLsn: 1, minLsn: 1 });`),
      t('a stale fast replica is skipped after a fresh read', has('routeSession') + `
        const ops = [
          { type: 'write', key: 'c', value: 'first' },
          { type: 'write', key: 'c', value: 'second' },
          { type: 'replicate', replica: 'slow', lsn: 2 },
          { type: 'replicate', replica: 'fast', lsn: 1 },
          { type: 'read', key: 'c' },
          { type: 'read', key: 'c' },
        ];
        const r = mod.routeSession([{ id: 'fast', latencyMs: 1 }, { id: 'slow', latencyMs: 8 }], { writeLsn: 0, readLsn: 0, minLsn: 0, user: 'u9' }, ops);
        assert.deepStrictEqual(r.reads.map((x) => [x.from, x.value]), [['slow', 'second'], ['slow', 'second']]);
        assert.equal(r.session.user, 'u9');`),
    ],
    hints: ['Copy the replicas with `appliedLsn: 0` before the loop.', 'Keep the write log as `{ lsn, key, value }` entries and scan it for the value at an LSN.', 'Update the session after every write and every read.'],
    explanation: 'This is read-your-writes plus monotonic reads end to end: every response feeds the session token, and every read is routed by it. The fast replica is used whenever it has caught up and skipped whenever it would move the session backwards, which is the behavior you describe when an interviewer asks how replicas and user sessions coexist.',
    skills: ['consistency', 'replication'],
  }),
]);

// ---------- Lesson 2: CAP, PACELC and clocks ----------

const cap = lesson('cap-pacelc-clocks', 'CAP, PACELC and clocks-lite', `
## CAP is about partitions, not a menu

CAP says: **during a network partition**, a replicated system must either refuse some requests (stay **C**onsistent) or answer them and risk divergence (stay **A**vailable). When there is no partition, CAP says nothing. **PACELC** fills the gap: *if Partition, choose A or C; Else, choose Latency or Consistency*. A strong read across three regions pays a cross-region round trip every time, partition or not.

The senior move is to choose **per operation**, not per system:

- Checkout, payments, inventory decrements: an invariant must hold, so refuse on the minority side (CP).
- Likes, view counts, presence: merges are easy, so accept everywhere and reconcile (AP).
- Catalog reads: stale is fine for a while, so serve from wherever (AP).

The side with a **strict majority** of nodes can keep doing CP work; the minority side cannot know whether the majority accepted a conflicting write.

### Clocks-lite

Wall clocks on different machines disagree (skew of milliseconds, sometimes seconds). **Last-writer-wins** by timestamp therefore silently drops writes that truly happened later on a machine whose clock runs slow. **Lamport clocks** give an order consistent with causality; **vector clocks** go further and can say "these two writes were concurrent", so you can keep both and merge. Course 32 (collaborative editing) built LWW field merges and a three-way merge; here the point is *why* timestamps are a weak ordering. Hybrid logical clocks and CRDTs get a short treatment in the Practice Lab cards.

> **How this comes up in the interview**
> - "Is your system CP or AP?" Answer per operation, with what the minority side does.
> - "Why not just use timestamps to resolve conflicts?" Clock skew loses writes; use versions, vector clocks, or a merge rule.

### Worked example: comparing vector clocks

\`\`\`js
function compareVC(a, b) {
  const nodes = [...new Set([...Object.keys(a), ...Object.keys(b)])];
  const less = nodes.some((n) => (a[n] ?? 0) < (b[n] ?? 0));   // b saw something a did not
  const more = nodes.some((n) => (a[n] ?? 0) > (b[n] ?? 0));   // a saw something b did not
  if (less && more) return 'concurrent';
  if (less) return 'before';
  if (more) return 'after';
  return 'equal';
}
\`\`\`

A vector clock counts, per node, how many events of that node a version has seen; a missing entry is 0. If each side has seen something the other has not, neither happened before the other: they are **concurrent**, and a correct system keeps both (siblings) or merges them. Partitions, sides and clocks in this lesson are **simulations** with injected skew.

### Common mistakes

- "We are AP" for the whole system, including payments.
- Thinking CAP applies when the network is healthy (that is PACELC's latency trade-off).
- Treating an even split as having a majority side.
- Resolving conflicts with \`updated_at\` from app servers without accounting for skew.
`, [
  quiz({
    slug: 'quiz-cap-when',
    prompt: 'When does the CAP trade-off between consistency and availability actually force a choice?',
    options: [
      'Only while a network partition separates replicas',
      'On every request, all the time',
      'Only when a node runs out of disk',
      'Only for systems with more than three regions',
    ],
    answer: 0,
    hints: ['What does the P stand for?'],
    explanation: 'CAP is about behavior during a partition. When the network is healthy you can have both; the ongoing trade-off then is latency versus consistency, which is what PACELC adds.',
  }),
  flashcard({
    slug: 'card-pacelc',
    front: 'What does PACELC add to CAP?',
    back: 'If there is a **P**artition, choose **A**vailability or **C**onsistency; **E**lse (no partition), choose **L**atency or **C**onsistency. Strong reads cost round trips even on a healthy network.',
    explanation: 'Most of the time there is no partition, so the latency side of PACELC is the trade-off users feel daily.',
  }),
  stepsEx({
    slug: 'worked-per-operation',
    title: 'CP or AP, per operation',
    prompt: 'A shop runs 5 nodes split across two data centers: east has 3, west has 2. The link between them drops. Decide what each side does.',
    steps: [
      { text: 'East has 3 of 5 nodes, a strict majority. West has 2 and cannot tell whether east is alive and accepting writes.',
        question: 'A customer on the west side tries to check out (decrement stock, charge a card). What should happen?', options: ['Refuse or queue it: west cannot safely decide', 'Accept it and reconcile stock later', 'Accept it only if the cart is small enough to refund easily'], answer: 0 },
      { text: 'Checkout carries an invariant (do not sell stock you do not have, do not double-charge), so it is CP: the minority side refuses with a clear error or queues the order for later confirmation.',
        question: 'A west-side user likes a post. What should happen?', options: ['Accept it; counts merge when the link heals', 'Refuse it to stay consistent', 'Send it to east synchronously and wait for the reply'], answer: 0 },
      { text: 'Likes merge trivially (sum per-side increments), so they are AP: accept on both sides and reconcile. A like count that is briefly off by a few hurts nobody.',
        question: 'And browsing the catalog on the west side?', options: ['Serve possibly-stale catalog data', 'Return an error page', 'Wait for the partition to heal before you answer'], answer: 0 },
      { text: 'Catalog reads are AP and possibly stale: prices rarely change mid-outage, and you can re-validate price at checkout (which is CP). Summary: "CP where an invariant lives, AP where data merges or staleness is harmless, and the majority side keeps doing CP work."' },
    ],
    hints: ['Ask what breaks if each side acts alone.'],
    explanation: 'The per-operation answer is what interviewers want: it shows you know the business invariants and that CAP is a decision you make for each kind of write, not a label for the whole system.',
    skills: ['consistency', 'system-design'],
  }),
  fnEx({
    slug: 'during-partition',
    title: 'Writes during a partition',
    prompt:
      'Export `duringPartition(ops, mode, sides)`. `sides` maps side name to node count; the **majority side** is the one with strictly more than half of all nodes (there may be none). `ops` are writes `{ id, key, side }` in order. In mode `\'CP\'`, writes on any non-majority side are rejected; in `\'AP\'` every write is accepted. A **conflict** is a key whose accepted writes came from more than one side. Return `{ accepted, rejected, conflicts }` (ids in order; conflict keys sorted).',
    fn: 'duringPartition',
    cases: [
      [[{ id: 1, key: 'stock:9', side: 'east' }, { id: 2, key: 'stock:9', side: 'west' }, { id: 3, key: 'cart:4', side: 'west' }], 'CP', { east: 3, west: 2 }],
      [[{ id: 1, key: 'stock:9', side: 'east' }, { id: 2, key: 'stock:9', side: 'west' }, { id: 3, key: 'cart:4', side: 'west' }], 'AP', { east: 3, west: 2 }],
      [[{ id: 'a', key: 'k', side: 'x' }, { id: 'b', key: 'k', side: 'y' }], 'CP', { x: 2, y: 2 }],
    ].map((args) => ({ args, expect: duringPartition(...args) })),
    starter: S('duringPartition(ops, mode, sides)'),
    solution: sol(duringPartition, majoritySide),
    hints: ['Compute the majority side once: `count * 2 > total`.', 'Track, per key, the set of sides with accepted writes.'],
    explanation: 'CP keeps one history by refusing the minority side; AP keeps serving and pays with conflicts to merge later. With an even 2/2 split no side has a majority, so a CP system refuses writes everywhere: that is why clusters use odd node counts.',
    skills: ['consistency'],
    reviewOf: ref(M, 'cap-pacelc-clocks', 'partition-report'),
  }),
  fnEx({
    slug: 'op-policy',
    title: 'Choose CP or AP per operation',
    prompt:
      'Export `opPolicy(ops)`. Each op is `{ name, invariant, mergeable, staleOk }` (booleans). Map each, in order, to `{ name, policy, reason }` using the first matching rule:\n\n' +
      '1. `invariant` -> `\'CP\'`, `\'must not violate an invariant during a partition\'`\n' +
      '2. `mergeable` -> `\'AP\'`, `\'concurrent writes can be merged\'`\n' +
      '3. `staleOk` -> `\'AP\'`, `\'stale reads are acceptable\'`\n' +
      '4. otherwise -> `\'CP\'`, `\'no merge rule, so refuse rather than diverge\'`',
    fn: 'opPolicy',
    cases: [[[
      { name: 'checkout', invariant: true, mergeable: false, staleOk: false },
      { name: 'like', invariant: false, mergeable: true, staleOk: true },
      { name: 'viewCatalog', invariant: false, mergeable: false, staleOk: true },
      { name: 'renameProject', invariant: false, mergeable: false, staleOk: false },
      { name: 'reserveUsername', invariant: true, mergeable: true, staleOk: true },
    ]]].map((args) => ({ args, expect: opPolicy(...args) })),
    starter: S('opPolicy(ops)'),
    solution: sol(opPolicy),
    hints: ['Invariants win over everything else, even if the data could technically merge.'],
    explanation: 'An invariant (unique usernames, non-negative stock) cannot be checked by one side alone, so it forces CP. Without a merge rule, the safe default is also CP: divergence you cannot reconcile is worse than a temporary error.',
    skills: ['consistency', 'architecture-decisions'],
  }),
  fnEx({
    slug: 'strong-read-latency',
    title: 'The price of a strong read',
    prompt: 'Export `strongReadLatency(rttsMs)`. `rttsMs` holds the round-trip time from a client to each replica (the local one may be 0). A strong (quorum) read must hear from a strict majority, so it costs the majority-th smallest RTT; an eventual read costs the smallest. Return `{ majority, strongMs, eventualMs }`.',
    fn: 'strongReadLatency',
    cases: [[[0, 70, 140]], [[2, 1, 80, 75, 150]], [[5, 5, 90, 95]]].map((args) => ({ args, expect: strongReadLatency(...args) })),
    starter: S('strongReadLatency(rttsMs)'),
    solution: sol(strongReadLatency),
    hints: ['A strict majority of n is `Math.floor(n / 2) + 1`.', "Sort a copy of the RTTs ascending; `strongMs` is the element at index `majority - 1` and `eventualMs` is the first."],
    explanation: 'With replicas in Virginia, Oregon and Frankfurt, a strong read from Virginia waits for the 70 ms round trip even on a perfect network. That is the "else latency" half of PACELC, and it is why you keep strong reads for the operations that need them.',
    skills: ['consistency', 'multi-region'],
  }),
  fnEx({
    slug: 'compare-vc',
    title: 'Compare vector clocks',
    prompt: 'Export `compareVC(a, b)` for vector clocks given as objects from node id to counter (a missing node counts as 0). Return `\'equal\'`, `\'before\'` (a happened before b: every entry <= and at least one <), `\'after\'`, or `\'concurrent\'`.',
    fn: 'compareVC',
    cases: [
      [{ a: 1, b: 2 }, { a: 1, b: 2 }],
      [{ a: 1 }, { a: 1, b: 1 }],
      [{ a: 3, b: 1 }, { a: 2, b: 1 }],
      [{ a: 2, b: 0 }, { a: 1, b: 1 }],
      [{}, { c: 0 }],
    ].map((args) => ({ args, expect: compareVC(...args) })),
    starter: S('compareVC(a, b)'),
    solution: sol(compareVC),
    hints: ['Take the union of node ids; compare entry by entry.', "Track two flags, `aLess` and `bLess`, over the union of node ids (missing counts as 0): neither means equal, only `aLess` means before, only `bLess` means after, both means concurrent."],
    explanation: 'Two versions are ordered only if one has seen everything the other has. When each has seen something new, they are concurrent: neither should silently overwrite the other. That is exactly the information last-writer-wins throws away.',
    skills: ['consistency'],
  }),
  fnEx({
    slug: 'lww-losers',
    title: 'Writes that last-writer-wins loses',
    prompt: 'Export `lwwLosers(writes, skewByNode)`. Each write is `{ id, node, key, trueTime }`; a node stamps writes with `trueTime + skewByNode[node]` (missing skew = 0). Per key, LWW keeps the write with the highest stamp (ties: the larger `node` string wins). Return the sorted ids of writes that LWW discards **even though their true time is later than the kept write\'s**.',
    fn: 'lwwLosers',
    cases: [
      [[{ id: 'w1', node: 'n1', key: 'title', trueTime: 100 }, { id: 'w2', node: 'n2', key: 'title', trueTime: 105 }], { n1: 20 }],
      [[{ id: 'a', node: 'x', key: 'k', trueTime: 10 }, { id: 'b', node: 'y', key: 'k', trueTime: 12 }, { id: 'c', node: 'x', key: 'k', trueTime: 14 }, { id: 'd', node: 'y', key: 'j', trueTime: 1 }], { x: -5 }],
      [[{ id: 'p', node: 'b', key: 'z', trueTime: 7 }, { id: 'q', node: 'a', key: 'z', trueTime: 9 }], { a: -2 }],
    ].map((args) => ({ args, expect: lwwLosers(...args) })),
    starter: S('lwwLosers(writes, skewByNode)'),
    solution: sol(lwwLosers),
    hints: ['First find the LWW winner per key by stamp, then compare true times against it.', "A write loses when its key's winner is a different write and `write.trueTime > winner.trueTime`. Compute stamps with `skewByNode[node] ?? 0`, and on equal stamps the larger node string wins."],
    explanation: 'A node 20 ms fast wins against a write that truly happened 5 ms later, and the later write vanishes without an error. In the tie case, `b` stamped 7 and `a` stamped 7 too, so the tie-break keeps `p` and drops the truly later `q`. This is the argument for version numbers or vector clocks over wall-clock timestamps.',
    skills: ['consistency', 'timestamps'],
  }),
  writtenEx({
    slug: 'written-just-pick-ap',
    title: 'Mock answer: "just pick AP"',
    difficulty: 2,
    prompt: 'Interviewer: **"Availability matters more than anything for this marketplace. Can\'t you just make the whole system AP?"** The system has carts, checkout (stock and payments), product reviews, and a "people viewing this" counter. Respond per operation in 6 to 10 sentences, including what users see on the minority side of a partition.',
    starter: 'Per operation:\n\nWhat the minority side does:\n\nThe cost I am accepting:\n',
    solution:
      'I would make most of it AP, but not all of it, because availability for checkout means selling stock we may not have. Carts can be AP: each side accepts adds and removes, and we merge with a rule like union of items with the latest quantity per item, because a slightly wrong cart is fixed at checkout. Reviews are AP too: they are independent inserts that never conflict. The viewing counter is the easiest: per-side counts that merge by summing, and nobody cares if it is off for a minute. Checkout is CP: decrementing stock and charging a card carry invariants that one side cannot check alone. On the minority side I would not show a dead page; I would accept the order as "pending" and tell the user we will confirm by email, then confirm or cancel when the partition heals, or simply show a retry message if pending orders are not acceptable to the business. That costs some conversion during a rare partition, versus overselling and refunds on every partition. Outside partitions the trade-off is latency: checkout pays for a strong write on the primary, and everything else reads from nearby replicas.',
    rubric: rubric([
      ['mid-per-op', 'Mid bar: Gives a CP/AP choice for each named operation instead of one label for the system.'],
      ['mid-invariant', 'Mid bar: Justifies CP for checkout with a concrete invariant (stock, double charge).'],
      ['mid-merge-rule', 'Mid bar: Names a merge rule for at least one AP operation (cart union, counter sum).'],
      ['mid-minority-ux', 'Mid bar: Says what a user on the minority side actually sees (pending order, retry message).'],
      ['senior-cost', 'Senior bar: Weighs the business cost (lost conversions vs oversell and refunds) explicitly.'],
      ['senior-pacelc', 'Senior bar: Notes the no-partition latency trade-off (PACELC), not only partition behavior.'],
    ]),
    hints: ['Push back politely, then give the per-operation table.', 'What does the minority side show the user?'],
    explanation: 'The interviewer is testing whether you will accept a blanket label. A good answer agrees where AP is cheap, refuses where an invariant lives, and designs the minority-side experience. The senior version prices the trade-off in business terms.',
    skills: ['consistency', 'senior-signals'],
  }),
  quiz({
    slug: 'quiz-crdt-counter',
    prompt: 'A "likes" counter is replicated in three regions and must keep accepting increments during partitions, then converge with no lost likes. Which design does that without coordination?',
    options: [
      'A grow-only counter: each region bumps its own slot; merge takes each slot\'s maximum',
      'Last-writer-wins on one integer, using each region\'s wall clock to pick the newest value on merge',
      'A distributed lock taken around every increment',
      'Two-phase commit across all three regions for each like',
    ],
    answer: 0,
    hints: ['Which merge never loses an increment, no matter the order?'],
    explanation: 'A G-Counter is a CRDT: per-region slots merged by max are commutative, associative and idempotent, so replicas converge whatever the delivery order, and the value is the sum of slots. LWW drops concurrent increments, and locks or 2PC give up availability during the partition. The Practice Lab cards cover CRDTs and hybrid logical clocks briefly; course 32 covered LWW and three-way merges.',
  }),
  outputEx({
    slug: 'output-compare-vc',
    title: 'Ordered or concurrent?',
    code: code`
      function compareVC(a, b) {
        const nodes = [...new Set([...Object.keys(a), ...Object.keys(b)])];
        const less = nodes.some((n) => (a[n] ?? 0) < (b[n] ?? 0));
        const more = nodes.some((n) => (a[n] ?? 0) > (b[n] ?? 0));
        return less && more ? 'concurrent' : less ? 'before' : more ? 'after' : 'equal';
      }
      console.log(compareVC({ eu: 1 }, { eu: 1, us: 1 }));
      console.log(compareVC({ eu: 2, us: 1 }, { eu: 1, us: 2 }));
      console.log(compareVC({ eu: 3, us: 2 }, { eu: 3, us: 1 }));
      console.log(compareVC({ eu: 1, us: 0 }, { eu: 1 }));`,
    hints: ['Missing entries count as 0.'],
    explanation: 'The first pair: the second clock has seen everything the first has plus one US event, so the first is before. The second pair: each saw an event the other did not, so they are concurrent. The third: the first is ahead on US, so after. The last: `us: 0` equals a missing entry, so equal.',
  }),
  parsonsEx({
    slug: 'parsons-strong-read',
    title: 'Latency of a quorum read',
    prompt: 'Arrange the lines into `strongReadLatency(rttsMs)`.',
    lines: [
      'function strongReadLatency(rttsMs) {',
      '  const sorted = [...rttsMs].sort((a, b) => a - b);',
      '  const majority = Math.floor(sorted.length / 2) + 1;',
      '  const strongMs = sorted[majority - 1];',
      '  return { majority, strongMs, eventualMs: sorted[0] };',
      '}',
    ],
    distractors: ['  const majority = Math.ceil(sorted.length / 2);'],
    hints: ['For 4 replicas a majority is 3, not 2.'],
    explanation: 'Sort the RTTs, compute a strict majority, and the strong read waits for the majority-th fastest reply. The distractor gives 2 for four replicas, which is half, not a majority, and would allow two disjoint quorums.',
    skills: ['consistency'],
  }),
  spotEx({
    slug: 'spot-even-split',
    title: 'Both halves think they are the majority',
    prompt: 'A 4-node cluster splits 2 and 2 into sides `a` and `b`. `majoritySide({ a: 2, b: 2 })` returns `\'a\'`, so side `a` keeps accepting CP writes. It should return `null`: neither side has a majority. Click the buggy line.',
    code: code`
      function majoritySide(sides) {
        const total = Object.values(sides).reduce((s, n) => s + n, 0);
        for (const [side, count] of Object.entries(sides)) {
          if (count >= total / 2) return side;
        }
        return null;
      }`,
    bugLines: [4],
    hints: ['Is exactly half a majority?'],
    explanation: 'Line 4 treats exactly half as a majority. A majority must be strictly more than half (`count * 2 > total`); otherwise two sides of an even split could both qualify, which is split brain by arithmetic. Odd cluster sizes avoid the even split altogether.',
    skills: ['consistency', 'debugging'],
  }),
  matchEx({
    slug: 'match-cap-clocks',
    title: 'CAP, PACELC and clocks',
    prompt: 'Match each statement with what it describes.',
    pairs: [
      ['Partition: refuse on the minority side', 'The CP choice'],
      ['Healthy network: strong reads cost round trips', 'The latency half of PACELC'],
      ['Vector clocks say neither saw the other', 'Concurrent writes to keep or merge'],
      ['LWW using skewed wall clocks', 'A truly later write silently lost'],
      ['A strict majority of nodes', 'The side that may keep doing CP work'],
    ],
    hints: ['Some are behaviors, some are failure modes.'],
    explanation: 'CP and AP describe partition behavior; PACELC adds the everyday latency cost; vector clocks detect concurrency that LWW would hide; and only a strict majority can keep accepting consistent writes during a split.',
  }),
  codeEx({
    slug: 'partition-report',
    title: 'Challenge: a mixed-policy partition report',
    difficulty: 3,
    prompt:
      'Export `partitionReport(ops, cluster, policyByOp)`. This is a **simulation** of one partition. `cluster.sides` maps side to node count; the majority side has strictly more than half the nodes (maybe none). Each op is `{ id, op, kind: \'read\'|\'write\', key, side }`; its policy is `policyByOp[op]`, defaulting to `\'CP\'` when missing.\n\n' +
      'Outcomes:\n1. CP on the majority side -> `\'ok\'`; CP elsewhere -> `\'rejected\'`.\n2. AP write -> `\'accepted\'` (any side).\n3. AP read -> `\'ok\'` on the majority side, `\'possibly-stale\'` elsewhere.\n\n' +
      'A **conflict** is a key with non-rejected writes from more than one side. Return `{ outcomes, conflicts, rejectedOps }`: `outcomes` as `[{ id, outcome }]` in input order, conflict keys sorted, and the sorted distinct `op` names that had at least one rejection.',
    starter: S('partitionReport(ops, cluster, policyByOp)'),
    solution: sol(partitionReport, majoritySide),
    tests: [
      t('a marketplace during a 3/2 split', has('partitionReport') + `
        const ops = ${JSON.stringify(PART_OPS)};
        const r = mod.partitionReport(ops, { sides: { east: 3, west: 2 } }, ${JSON.stringify(PART_POLICY)});
        assert.deepStrictEqual(r, ${JSON.stringify(partitionReport(PART_OPS, { sides: { east: 3, west: 2 } }, PART_POLICY))});
        assert.deepStrictEqual(r.conflicts, ['post:1']);
        assert.deepStrictEqual(r.rejectedOps, ['checkout', 'editProfile'], 'missing policy defaults to CP');`),
      t('an even split rejects every CP op', has('partitionReport') + `
        const ops = [{ id: 'a', op: 'pay', kind: 'write', key: 'inv:1', side: 'x' }, { id: 'b', op: 'pay', kind: 'write', key: 'inv:1', side: 'y' }, { id: 'c', op: 'feed', kind: 'read', key: 'f', side: 'x' }];
        assert.deepStrictEqual(mod.partitionReport(ops, { sides: { x: 2, y: 2 } }, { pay: 'CP', feed: 'AP' }), {
          outcomes: [{ id: 'a', outcome: 'rejected' }, { id: 'b', outcome: 'rejected' }, { id: 'c', outcome: 'possibly-stale' }],
          conflicts: [],
          rejectedOps: ['pay'],
        });`),
      t('CP majority writes and AP minority writes to one key conflict', has('partitionReport') + `
        const ops = [{ id: 1, op: 'setPrice', kind: 'write', key: 'sku:1', side: 'big' }, { id: 2, op: 'tagItem', kind: 'write', key: 'sku:1', side: 'small' }, { id: 3, op: 'tagItem', kind: 'read', key: 'sku:1', side: 'big' }];
        assert.deepStrictEqual(mod.partitionReport(ops, { sides: { big: 5, small: 2 } }, { setPrice: 'CP', tagItem: 'AP' }), {
          outcomes: [{ id: 1, outcome: 'ok' }, { id: 2, outcome: 'accepted' }, { id: 3, outcome: 'ok' }],
          conflicts: ['sku:1'],
          rejectedOps: [],
        });`),
    ],
    hints: ['Compute the majority side once with a strict `count * 2 > total` check.', 'Only writes that were not rejected can cause conflicts.', 'Collect rejected op names in a Set and sort at the end.'],
    explanation: 'The report is the per-operation CAP answer as data: checkout keeps working only where it can be safe, likes keep flowing everywhere and conflict on purpose, and catalog reads degrade to "possibly stale" on the minority side. The third test is the subtle one: mixing a CP writer and an AP writer on the same key still produces a conflict, which is a sign the key should have one policy.',
    skills: ['consistency', 'system-design'],
  }),
]);

export default module_(M, 'Consistency Models', [sessions, cap]);
