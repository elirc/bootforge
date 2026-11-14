import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, sol, rubric } from './_dd.mjs';

const M = 'replication-failover';

// ---------- build-time references (also shipped as solutions) ----------

function quorumProps(n, w, r) {
  return { overlap: r + w > n, writeConflictSafe: 2 * w > n, writeFaults: n - w, readFaults: n - r };
}

function readRepair(replicas, winner) {
  const repaired = [];
  const next = replicas.map((rep) => {
    if (rep.version >= winner.version) return rep;
    repaired.push(rep.id);
    return { ...rep, version: winner.version, value: winner.value };
  });
  return { replicas: next, repaired };
}

function topologyFor(req) {
  if (req.offlineWrites) return { topology: 'multi-leader', reason: 'devices write while disconnected, so conflicts must be merged later' };
  if (req.multiRegionWrites && !req.needsTransactions) return { topology: 'multi-leader', reason: 'each region accepts local writes and resolves conflicts asynchronously' };
  if (req.highWriteAvailability && !req.needsTransactions) return { topology: 'leaderless', reason: 'any W healthy replicas can accept a write' };
  return { topology: 'single-leader', reason: 'one node orders all writes, the simplest correct default' };
}

function antiEntropyDiff(a, b) {
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  const toA = keys.filter((k) => (b[k] ?? 0) > (a[k] ?? 0));
  const toB = keys.filter((k) => (a[k] ?? 0) > (b[k] ?? 0));
  return { toA, toB };
}

function sloppyWrite(preference, down, n, w) {
  const homes = preference.slice(0, n);
  const downHomes = homes.filter((h) => down.includes(h));
  const upHomes = homes.filter((h) => !down.includes(h));
  const standIns = preference.slice(n).filter((p) => !down.includes(p)).slice(0, downHomes.length);
  const stored = [...upHomes, ...standIns];
  const hints = standIns.map((s, i) => ({ on: s, for: downHomes[i] }));
  return { stored, hints, ok: stored.length >= w, strictOk: upHomes.length >= w };
}

function simulateLeaderless(ops, n, { w, r }, down) {
  const replicas = Array.from({ length: n }, () => ({}));
  const latest = {};
  const reads = [];
  const failedWrites = [];
  ops.forEach((op, tick) => {
    const up = [];
    for (let id = 0; id < n; id++) {
      if (!down.some((d) => d.replica === id && d.from <= tick && tick < d.to)) up.push(id);
    }
    if (op.op === 'write') {
      if (up.length < w) {
        failedWrites.push(tick);
        return;
      }
      const version = (latest[op.key] ?? 0) + 1;
      for (const id of up) replicas[id][op.key] = { version, value: op.value };
      latest[op.key] = version;
    } else if (op.op === 'read') {
      if (up.length < r) {
        reads.push({ tick, key: op.key, unavailable: true });
        return;
      }
      const contacted = up.slice(0, r);
      let best = { version: 0, value: null };
      for (const id of contacted) {
        const cur = replicas[id][op.key];
        if (cur && cur.version > best.version) best = cur;
      }
      if (best.version > 0) {
        for (const id of contacted) {
          const cur = replicas[id][op.key];
          if (!cur || cur.version < best.version) replicas[id][op.key] = { ...best };
        }
      }
      reads.push({ tick, key: op.key, value: best.value, version: best.version, stale: best.version < (latest[op.key] ?? 0) });
    }
  });
  return { reads, failedWrites };
}

function createLeases({ ttl }) {
  let holder = null;
  let expiresAt = 0;
  let token = 0;
  const valid = (now) => holder !== null && now < expiresAt;
  return {
    acquire(node, now) {
      if (valid(now)) return holder === node ? token : null;
      holder = node;
      expiresAt = now + ttl;
      token += 1;
      return token;
    },
    renew(node, now) {
      if (!valid(now) || holder !== node) return false;
      expiresAt = now + ttl;
      return true;
    },
    holder(now) {
      return valid(now) ? holder : null;
    },
  };
}

function createFencedStore() {
  const keys = {};
  return {
    write(key, value, token) {
      const seen = keys[key] ? keys[key].token : 0;
      if (token < seen) throw new Error('stale token ' + token + ' (store has seen ' + seen + ')');
      keys[key] = { token, value };
      return true;
    },
    read(key) {
      return keys[key] ? keys[key].value : null;
    },
  };
}

function promote(replicas, leaderLsn) {
  const healthy = replicas.filter((r) => r.healthy);
  if (healthy.length === 0) return { chosen: null, lostWrites: null };
  healthy.sort((a, b) => b.lsn - a.lsn || b.priority - a.priority || (a.id < b.id ? -1 : 1));
  return { chosen: healthy[0].id, lostWrites: leaderLsn - healthy[0].lsn };
}

function splitBrainIntervals(beliefs) {
  const out = [];
  for (let i = 0; i < beliefs.length; i++) {
    for (let j = i + 1; j < beliefs.length; j++) {
      const a = beliefs[i];
      const b = beliefs[j];
      if (a.node === b.node) continue;
      const from = Math.max(a.from, b.from);
      const to = Math.min(a.to, b.to);
      if (from < to) out.push({ nodes: [a.node, b.node].sort(), from, to });
    }
  }
  return out.sort((x, y) => x.from - y.from || (x.nodes.join() < y.nodes.join() ? -1 : 1));
}

function simulateFailover(events, ttl, { fencing = true } = {}) {
  const leases = createLeases({ ttl });
  const tokens = {};
  const data = {};
  const maxToken = {};
  const timeline = [];
  const accepted = [];
  const rejected = [];
  for (const e of events) {
    if (e.type === 'acquire') {
      const tok = leases.acquire(e.node, e.at);
      if (tok !== null && tok !== tokens[e.node]) {
        tokens[e.node] = tok;
        timeline.push({ at: e.at, leader: e.node, token: tok });
      }
    } else if (e.type === 'renew') {
      leases.renew(e.node, e.at);
    } else if (e.type === 'write') {
      const tok = tokens[e.node];
      if (tok === undefined) {
        rejected.push({ at: e.at, node: e.node, key: e.key, reason: 'no token' });
      } else if (fencing && tok < (maxToken[e.key] ?? 0)) {
        rejected.push({ at: e.at, node: e.node, key: e.key, reason: 'stale token' });
      } else {
        maxToken[e.key] = Math.max(maxToken[e.key] ?? 0, tok);
        data[e.key] = e.value;
        accepted.push({ at: e.at, node: e.node, key: e.key });
      }
    }
  }
  return { timeline, accepted, rejected, data };
}

// ---------- scripts ----------
const MISSED = [{ op: 'write', key: 'x', value: 'v1' }, { op: 'read', key: 'x' }, { op: 'write', key: 'x', value: 'v2' }, { op: 'read', key: 'x' }, { op: 'read', key: 'x' }];
const MISSED_DOWN = [{ replica: 0, from: 0, to: 1 }, { replica: 0, from: 2, to: 3 }];
const OUTAGE = [{ op: 'write', key: 'cart', value: 'a' }, { op: 'write', key: 'cart', value: 'ab' }, { op: 'read', key: 'cart' }, { op: 'read', key: 'cart' }];
const OUTAGE_DOWN = [{ replica: 0, from: 1, to: 2 }, { replica: 1, from: 1, to: 3 }];

const FAILOVER = [
  { at: 0, type: 'acquire', node: 'A' },
  { at: 2, type: 'write', node: 'A', key: 'x', value: 'a1' },
  { at: 5, type: 'acquire', node: 'B' },
  { at: 11, type: 'acquire', node: 'B' },
  { at: 12, type: 'write', node: 'B', key: 'x', value: 'b1' },
  { at: 13, type: 'write', node: 'A', key: 'x', value: 'a2' },
  { at: 14, type: 'acquire', node: 'A' },
  { at: 15, type: 'write', node: 'C', key: 'y', value: 'c1' },
  { at: 20, type: 'renew', node: 'B' },
  { at: 31, type: 'acquire', node: 'A' },
  { at: 32, type: 'write', node: 'A', key: 'x', value: 'a3' },
];

// ---------- Lesson 1: quorums and repair ----------

const quorums = lesson('quorums-repair', 'Replication topologies, quorums and read repair', `
## Three ways to replicate

- **Single-leader**: one node accepts writes and streams them to followers. Simple, ordered, the default for Postgres and MySQL. Replication can be **synchronous** (the write waits for a follower: durable, slower), **asynchronous** (fast, but a failover can lose the tail), or **semi-synchronous** (wait for one follower, not all).
- **Multi-leader**: several nodes accept writes (one per region, or every offline device). Conflicts are not a risk, they are guaranteed, so you need a merge rule.
- **Leaderless** (Dynamo-style): a client writes to **W** of **N** replicas and reads from **R**. If \`R + W > N\`, every read set overlaps every successful write set on at least one replica, so the newest version is among the replies.

### Replica lag: "I saved it and it disappeared"

With asynchronous single-leader replication, a replica applies each write some milliseconds (or, under load, seconds) after the primary commits it. A user who saves and immediately reloads may be routed to a replica that has not applied the save yet, so the old value comes back. This course owns that bug and its fix: **read-your-writes routing, per endpoint**. Measure the replica lag (p99), then for endpoints that show the user's own data, send that user's reads to the primary for a window longer than the lag (or to a replica that has applied their write's log position, the session-token version in the next module). Endpoints that show other people's data keep reading replicas. Price it: at 100 writes/s, with each writer reading three more times inside the window, pinning adds about 300 reads/s to the primary.

Courses 04 (\`write-quorum\`) and 05 (\`quorum-read\`) already drilled acking a write after W replies and picking the highest version from R replies. This lesson adds the properties around them: overlap, fault tolerance, read repair, anti-entropy, and the **sloppy quorum** caveat. If the home replicas are down and a write lands on stand-in nodes (with "hints" to hand it back later), \`R + W > N\` no longer guarantees overlap, because the stand-ins are not in the read set.

> **How this comes up in the interview**
> - "You said Cassandra. What consistency do reads get?" Answer with N, W, R and the overlap rule, then the sloppy-quorum and clock caveats.
> - "How do stale replicas catch up?" Read repair on the read path, plus background anti-entropy for keys nobody reads.

### Worked example: read repair

\`\`\`js
function readRepair(replicas, winner) {
  const repaired = [];
  const next = replicas.map((rep) => {
    if (rep.version >= winner.version) return rep;          // already current
    repaired.push(rep.id);                                  // remember who was stale
    return { ...rep, version: winner.version, value: winner.value };
  });
  return { replicas: next, repaired };
}
\`\`\`

The read already found the winner (the highest version among the R replies). Each contacted replica that is behind gets a fresh copy, built with a spread so the input is not mutated. The \`repaired\` list is what you would emit as a metric: a rising repair rate means replicas are falling behind.

The replicas, clocks and outages in this lesson's simulator are **deterministic simulations**: replica 0, 1, 2... in id order, injected down intervals, versions as counters. Real systems add hinted handoff, Merkle-tree anti-entropy, and clock-based conflict rules.

### Common mistakes

- Saying "quorum" without numbers. \`N = 3, W = 2, R = 2\` tolerates one failure on each path; \`W = 1, R = 1\` is fast and can return stale data.
- Forgetting that \`W > N / 2\` is what stops two conflicting writes from both succeeding on disjoint sets. They can still both succeed on overlapping sets (the shared replica just sees both), so you still need versions or a merge rule.
- Treating replication as a backup. A bad \`DELETE\` replicates in milliseconds.
- Claiming \`R + W > N\` gives linearizability. Concurrent writes, sloppy quorums and partial failures still break it.
`, [
  quiz({
    slug: 'quiz-quorum-overlap',
    prompt: 'A leaderless store runs with N = 5, W = 3, R = 3. Which statement is true?',
    options: [
      'Every read set overlaps every successful write set',
      'Reads keep working with up to 3 of the 5 replicas down at once',
      'Writes need all 5 replicas to acknowledge',
      'Stale reads are impossible, even when sloppy quorums use stand-in nodes during an outage',
    ],
    answer: 0,
    hints: ['Compare R + W with N.'],
    explanation: '3 + 3 = 6 > 5, so any 3 readers and any 3 writers share a node. Reads tolerate N - R = 2 failures, writes need only 3 acks, and sloppy quorums break the overlap guarantee because stand-ins are outside the home set.',
  }),
  flashcard({
    slug: 'card-sync-async',
    front: 'What does each replication mode trade: synchronous, asynchronous, semi-synchronous?',
    back: 'Sync: no data loss on failover, but every write waits for a follower. Async: fastest writes, but failover can lose the unreplicated tail (RPO > 0). Semi-sync: wait for one follower, so one copy survives without waiting for all.',
    explanation: 'Name the mode before discussing failover, because it decides how much data a failover can lose.',
  }),
  stepsEx({
    slug: 'worked-stale-read',
    title: 'How W = 1, R = 1 returns stale data',
    prompt: 'N = 3 replicas. Replica 0 is down while `x = v1` is written, then comes back. A client reads `x`.',
    steps: [
      { text: 'With W = 1 the write succeeds as soon as any replica stores it. Replicas 1 and 2 store version 1; replica 0 missed it.',
        question: 'With R = 1, a read that contacts only replica 0 returns what?', options: ['Nothing: replica 0 has no version of x', 'v1', 'An error, because replica 0 missed the write'], answer: 0 },
      { text: 'Replica 0 answers with no value: a stale read. R + W = 2 is not greater than N = 3, so the read and write sets can miss each other entirely.',
        question: 'Which setting guarantees the read sees v1?', options: ['W = 2 and R = 2', 'W = 1 and R = 2', 'W = 2 and R = 1'], answer: 0 },
      { text: 'With W = 2 and R = 2, any two readers include at least one of the writers (2 + 2 > 3). The read sees versions 0 and 1 and returns v1.',
        question: 'What should the reader do about replica 0?', options: ['Write v1 back to it (read repair)', 'Remove it from the cluster', 'Nothing; anti-entropy is unnecessary'], answer: 0 },
      { text: 'Read repair sends v1 to replica 0 on the read path. Keys that are rarely read still need background anti-entropy (comparing replicas and pushing newer versions), or they stay stale indefinitely.' },
    ],
    hints: ['Count how many replicas the read and the write have in common.'],
    explanation: 'Quorum overlap is a counting argument: if R + W > N, the sets must intersect. Read repair and anti-entropy then make the stale replicas converge.',
    skills: ['replication', 'consistency'],
  }),
  fnEx({
    slug: 'quorum-props',
    title: 'Quorum properties',
    prompt: 'Export `quorumProps(n, w, r)` returning `{ overlap, writeConflictSafe, writeFaults, readFaults }`: `overlap` is `r + w > n`; `writeConflictSafe` is `2 * w > n` (two writes cannot both succeed on disjoint replica sets; they can still both succeed on overlapping sets, so you still need versions or a merge rule); `writeFaults = n - w` and `readFaults = n - r` are how many replicas can be down while that path still works.',
    fn: 'quorumProps',
    cases: [[3, 2, 2], [3, 1, 1], [5, 3, 3], [5, 1, 5], [4, 2, 2]].map((args) => ({ args, expect: quorumProps(...args) })),
    starter: S('quorumProps(n, w, r)'),
    solution: sol(quorumProps),
    hints: ['Strictly greater than: with N = 4, W = 2, R = 2 the sets can be disjoint.'],
    explanation: '`N = 5, W = 1, R = 5` overlaps (fast writes, slow reads) but is not write-conflict safe. `N = 4, W = 2, R = 2` is the classic trap: it looks like a majority but two disjoint pairs exist. Saying these numbers out loud is what turns "we use quorums" into a design.',
    skills: ['replication'],
  }),
  codeEx({
    slug: 'read-repair',
    title: 'Read repair without mutation',
    prompt: 'Export `readRepair(replicas, winner)`. `replicas` is `[{ id, version, value }]` (the replicas a read contacted); `winner` is `{ version, value }`, the newest reply. Return `{ replicas, repaired }`: a **new** array in which every replica with a lower version has the winner\'s version and value (others unchanged), and the ids that were repaired, in input order. Do not mutate the inputs.',
    starter: S('readRepair(replicas, winner)'),
    solution: sol(readRepair),
    tests: [
      t('stale replicas get the winner', has('readRepair') + `
        const reps = [{ id: 'r0', version: 1, value: 'a' }, { id: 'r1', version: 3, value: 'c' }, { id: 'r2', version: 2, value: 'b' }];
        const r = mod.readRepair(reps, { version: 3, value: 'c' });
        assert.deepStrictEqual(r, { replicas: [{ id: 'r0', version: 3, value: 'c' }, { id: 'r1', version: 3, value: 'c' }, { id: 'r2', version: 3, value: 'c' }], repaired: ['r0', 'r2'] });`),
      t('inputs are not mutated; current replicas are untouched', has('readRepair') + `
        const reps = [{ id: 'a', version: 5, value: 'x', zone: 'eu' }, { id: 'b', version: 4, value: 'w', zone: 'us' }];
        const copy = JSON.parse(JSON.stringify(reps));
        const r = mod.readRepair(reps, { version: 5, value: 'x' });
        assert.deepStrictEqual(r.repaired, ['b']);
        assert.deepStrictEqual(r.replicas[1], { id: 'b', version: 5, value: 'x', zone: 'us' });
        assert.deepStrictEqual(reps, copy, 'input replicas unchanged');
        assert.equal(r.replicas[0], reps[0], 'a current replica can be returned as is');`),
      t('nothing to repair', has('readRepair') + `
        assert.deepStrictEqual(mod.readRepair([{ id: 'z', version: 2, value: 'q' }], { version: 2, value: 'q' }), { replicas: [{ id: 'z', version: 2, value: 'q' }], repaired: [] });`),
    ],
    hints: ['`map` over the replicas and spread `{ ...rep }` for the stale ones.'],
    explanation: 'Read repair piggybacks convergence on traffic you already serve: the replies told you who is behind, so you fix them while you are there. Keeping it non-mutating makes it safe to compute the repair set first and send the writes after.',
    skills: ['replication', 'immutability'],
    reviewOf: ref(M, 'quorums-repair', 'simulate-leaderless'),
  }),
  fnEx({
    slug: 'topology-for',
    title: 'Pick a replication topology',
    prompt:
      'Export `topologyFor(req)` where `req` has boolean flags `offlineWrites`, `multiRegionWrites`, `highWriteAvailability`, `needsTransactions`. Apply the first matching rule and return `{ topology, reason }`:\n\n' +
      '1. `offlineWrites` -> `\'multi-leader\'`, reason `\'devices write while disconnected, so conflicts must be merged later\'`.\n' +
      '2. `multiRegionWrites` and not `needsTransactions` -> `\'multi-leader\'`, `\'each region accepts local writes and resolves conflicts asynchronously\'`.\n' +
      '3. `highWriteAvailability` and not `needsTransactions` -> `\'leaderless\'`, `\'any W healthy replicas can accept a write\'`.\n' +
      '4. Otherwise `\'single-leader\'`, `\'one node orders all writes, the simplest correct default\'`.',
    fn: 'topologyFor',
    cases: [
      { offlineWrites: true, multiRegionWrites: false, highWriteAvailability: false, needsTransactions: true },
      { offlineWrites: false, multiRegionWrites: true, highWriteAvailability: false, needsTransactions: true },
      { offlineWrites: false, multiRegionWrites: true, highWriteAvailability: true, needsTransactions: false },
      { offlineWrites: false, multiRegionWrites: false, highWriteAvailability: true, needsTransactions: false },
      { offlineWrites: false, multiRegionWrites: false, highWriteAvailability: false, needsTransactions: false },
      { offlineWrites: true, multiRegionWrites: true, highWriteAvailability: true, needsTransactions: false },
    ].map((req) => ({ args: [req], expect: topologyFor(req) })),
    starter: S('topologyFor(req)'),
    solution: sol(topologyFor),
    hints: ['Order matters: offline devices force multi-leader even if you want transactions.'],
    explanation: 'Single-leader is the default because it gives one order of writes and real transactions. Multi-region writes with transactions usually means a home region per tenant or user (course 58 covers that), not multi-leader. Offline-first clients are multi-leader whether you like it or not.',
    skills: ['replication', 'architecture-decisions'],
  }),
  fnEx({
    slug: 'anti-entropy-diff',
    title: 'Anti-entropy between two replicas',
    prompt: 'Export `antiEntropyDiff(a, b)`. Each argument maps key to version number (a missing key counts as version 0). Return `{ toA, toB }`: the keys where `b` is newer (must be sent to `a`) and the keys where `a` is newer (sent to `b`), each sorted.',
    fn: 'antiEntropyDiff',
    cases: [
      [{ x: 3, y: 1, z: 2 }, { x: 3, y: 4, w: 1 }],
      [{ k1: 1 }, { k1: 1 }],
      [{}, { b: 2, a: 1 }],
    ].map((args) => ({ args, expect: antiEntropyDiff(...args) })),
    starter: S('antiEntropyDiff(a, b)'),
    solution: sol(antiEntropyDiff),
    hints: ['Take the union of keys first.'],
    explanation: 'Anti-entropy is the background repair that read repair cannot do: keys nobody reads would otherwise stay stale forever. Real systems compare Merkle-tree hashes of key ranges first so they only exchange the ranges that differ.',
    skills: ['replication'],
  }),
  fnEx({
    slug: 'sloppy-write',
    title: 'Sloppy quorum and hinted handoff',
    prompt:
      'Export `sloppyWrite(preference, down, n, w)`. `preference` is a key\'s ordered node list; the first `n` are its **home** replicas, later ones are stand-ins. `down` lists unavailable nodes.\n\n' +
      'The write goes to every up home node, plus one up stand-in (taken in preference order) for each down home node, as far as stand-ins last. Each stand-in keeps a hint for the home node it covers (pair them in order). Return `{ stored, hints, ok, strictOk }`: `stored` = up homes then stand-ins; `hints` = `[{ on, for }]`; `ok` = `stored.length >= w`; `strictOk` = whether the up homes alone reach `w`.',
    fn: 'sloppyWrite',
    cases: [
      [['a', 'b', 'c', 'd', 'e'], ['b', 'c'], 3, 2],
      [['a', 'b', 'c', 'd'], [], 3, 2],
      [['a', 'b', 'c', 'd', 'e'], ['a', 'b', 'c', 'd'], 3, 2],
      [['a', 'b', 'c', 'd'], ['c'], 3, 2],
      [['a', 'b', 'c', 'd'], ['b', 'c'], 3, 2],
    ].map((args) => ({ args, expect: sloppyWrite(...args) })),
    starter: S('sloppyWrite(preference, down, n, w)'),
    solution: sol(sloppyWrite),
    hints: ['Split the preference list into homes (`slice(0, n)`) and stand-ins (`slice(n)`).'],
    explanation: 'In the first case only `a` of the homes is up, so a strict quorum of 2 would fail, but the sloppy quorum stores on `a`, `d` and `e` and reports success. A later read of `a`, `b`, `c` may miss it until hinted handoff delivers it: availability bought with a weaker overlap guarantee.',
    skills: ['replication', 'reliability'],
  }),
  outputEx({
    slug: 'output-quorum-table',
    title: 'Quorum configurations side by side',
    code: code`
      const configs = [[3, 2, 2], [3, 1, 1], [5, 3, 3], [4, 2, 2]];
      for (const [n, w, r] of configs) {
        const overlap = r + w > n;
        console.log('N=' + n + ' W=' + w + ' R=' + r, '| overlap:', overlap, '| survives', n - w, 'write /', n - r, 'read failures');
      }`,
    hints: ['Overlap needs R + W strictly greater than N.'],
    explanation: '3/2/2 and 5/3/3 overlap. 3/1/1 is fast but can read stale data. 4/2/2 does not overlap, even though 2 is half of 4: two disjoint pairs exist. Fault tolerance is N - W and N - R.',
  }),
  parsonsEx({
    slug: 'parsons-read-repair',
    title: 'Read repair',
    prompt: 'Arrange the lines into a non-mutating `readRepair(replicas, winner)`.',
    lines: [
      'function readRepair(replicas, winner) {',
      '  const repaired = [];',
      '  const next = replicas.map((rep) => {',
      '    if (rep.version >= winner.version) return rep;',
      '    repaired.push(rep.id);',
      '    return { ...rep, version: winner.version, value: winner.value };',
      '  });',
      '  return { replicas: next, repaired };',
      '}',
    ],
    distractors: ['    rep.version = winner.version;'],
    hints: ['`repaired` must exist before the map callback pushes into it.'],
    explanation: 'Current replicas pass through untouched; stale ones are recorded and replaced with a fresh object. The distractor mutates the caller\'s replica object, which corrupts any other code holding the original replies.',
    skills: ['replication', 'immutability'],
  }),
  spotEx({
    slug: 'spot-quorum-overlap',
    title: 'A quorum that is not one',
    prompt: '`quorumProps(4, 2, 2)` reports `overlap: true`, yet a read from replicas {3, 4} can miss a write stored on {1, 2}. Click the buggy line.',
    code: code`
      function quorumProps(n, w, r) {
        return {
          overlap: r + w >= n,
          writeFaults: n - w,
          readFaults: n - r,
        };
      }`,
    bugLines: [3],
    hints: ['With R + W equal to N, can the two sets be disjoint?'],
    explanation: 'Line 3 uses `>=`. When R + W equals N the read and write sets can split the cluster exactly in two with nothing in common. Overlap needs `r + w > n`.',
    skills: ['replication', 'debugging'],
  }),
  fillEx({
    slug: 'fill-quorum-rules',
    title: 'Quorum rules',
    prompt: 'Complete the quorum checks.',
    template: '// every read overlaps every successful write\nconst overlap = r + w ___ n;\n// two conflicting writes cannot both succeed\nconst conflictSafe = 2 * w ___ n;\n// replicas that may be down while writes still succeed\nconst writeFaults = n ___ w;',
    blanks: [['>'], ['>'], ['-']],
    hints: ['Both overlap rules are strict.'],
    explanation: 'Overlap and write-conflict safety are both strict inequalities; equality allows disjoint sets. A write path tolerates N - W unavailable replicas.',
  }),
  codeEx({
    slug: 'simulate-leaderless',
    title: 'Challenge: simulate a leaderless cluster',
    difficulty: 3,
    prompt:
      'Export `simulateLeaderless(ops, n, { w, r }, down)`. This is a **deterministic simulation**: replicas are ids `0..n-1`, op index = tick. `down` is `[{ replica, from, to }]` (down for `from <= tick < to`).\n\n' +
      '1. `{ op: \'write\', key, value }`: if fewer than `w` replicas are up, record the tick in `failedWrites` and apply nothing. Otherwise the new version is the key\'s last successful version + 1 (starting from 0), stored on **every up** replica.\n' +
      '2. `{ op: \'read\', key }`: if fewer than `r` replicas are up, push `{ tick, key, unavailable: true }`. Otherwise contact the **first `r` up replicas in id order**, take the reply with the highest version (none means version 0, value `null`), and push `{ tick, key, value, version, stale }` where `stale` is whether that version is below the key\'s last successful version.\n' +
      '3. Read repair: after a read whose best version is above 0, every contacted replica with an older or missing version receives a copy of the best reply.\n\n' +
      'Return `{ reads, failedWrites }`.',
    starter: S('simulateLeaderless(ops, n, { w, r }, down)'),
    solution: sol(simulateLeaderless),
    tests: [
      t('R + W <= N can read stale data', has('simulateLeaderless') + `
        const ops = ${JSON.stringify(MISSED)};
        const down = ${JSON.stringify(MISSED_DOWN)};
        assert.deepStrictEqual(mod.simulateLeaderless(ops, 3, { w: 1, r: 1 }, down), ${JSON.stringify(simulateLeaderless(MISSED, 3, { w: 1, r: 1 }, MISSED_DOWN))});
        assert.ok(mod.simulateLeaderless(ops, 3, { w: 1, r: 1 }, down).reads.some((x) => x.stale), 'W=1,R=1 shows a stale read');`),
      t('R + W > N never reads stale data in these scripts', has('simulateLeaderless') + `
        const scripts = [[${JSON.stringify(MISSED)}, ${JSON.stringify(MISSED_DOWN)}], [${JSON.stringify(OUTAGE)}, ${JSON.stringify(OUTAGE_DOWN)}]];
        for (const [ops, down] of scripts) for (const q of [{ w: 2, r: 2 }, { w: 3, r: 1 }, { w: 1, r: 3 }]) {
          const res = mod.simulateLeaderless(ops, 3, q, down);
          assert.ok(!res.reads.some((x) => x.stale), 'no stale read with w=' + q.w + ' r=' + q.r);
        }
        assert.deepStrictEqual(mod.simulateLeaderless(${JSON.stringify(MISSED)}, 3, { w: 2, r: 2 }, ${JSON.stringify(MISSED_DOWN)}), ${JSON.stringify(simulateLeaderless(MISSED, 3, { w: 2, r: 2 }, MISSED_DOWN))});`),
      t('unavailable reads and failed writes', has('simulateLeaderless') + `
        const ops = ${JSON.stringify(OUTAGE)};
        const down = ${JSON.stringify(OUTAGE_DOWN)};
        assert.deepStrictEqual(mod.simulateLeaderless(ops, 3, { w: 2, r: 2 }, down), ${JSON.stringify(simulateLeaderless(OUTAGE, 3, { w: 2, r: 2 }, OUTAGE_DOWN))});
        assert.deepStrictEqual(mod.simulateLeaderless(ops, 3, { w: 2, r: 2 }, down).failedWrites, [1]);`),
      t('read repair makes a later R = 1 read fresh', has('simulateLeaderless') + `
        const ops = [{ op: 'write', key: 'k', value: 'new' }, { op: 'read', key: 'k' }, { op: 'read', key: 'k' }];
        const down = [{ replica: 0, from: 0, to: 1 }];
        const res = mod.simulateLeaderless(ops, 3, { w: 1, r: 2 }, down);
        assert.deepStrictEqual(res.reads, [{ tick: 1, key: 'k', value: 'new', version: 1, stale: false }, { tick: 2, key: 'k', value: 'new', version: 1, stale: false }]);
        const one = mod.simulateLeaderless([...ops, { op: 'read', key: 'k' }], 3, { w: 1, r: 1 }, down);
        assert.equal(one.reads[0].stale, true);`),
      t('a version-1 reply is repaired onto the replica that missed it', has('simulateLeaderless') + `
        const ops = [{ op: 'write', key: 'k', value: 'new' }, { op: 'read', key: 'k' }, { op: 'read', key: 'k' }];
        const down = [{ replica: 0, from: 0, to: 1 }, { replica: 1, from: 0, to: 2 }, { replica: 2, from: 2, to: 3 }, { replica: 3, from: 2, to: 3 }];
        assert.deepStrictEqual(mod.simulateLeaderless(ops, 4, { w: 1, r: 2 }, down), ${JSON.stringify(simulateLeaderless([{ op: 'write', key: 'k', value: 'new' }, { op: 'read', key: 'k' }, { op: 'read', key: 'k' }], 4, { w: 1, r: 2 }, [{ replica: 0, from: 0, to: 1 }, { replica: 1, from: 0, to: 2 }, { replica: 2, from: 2, to: 3 }, { replica: 3, from: 2, to: 3 }]))});`),
    ],
    hints: ['Compute the up list for each tick first.', 'Track the last successful version per key separately from the replicas.', 'Read repair copies the best reply onto the contacted replicas only.'],
    explanation: 'The simulator proves the counting argument: when R + W > N, the first R up replicas always include one that stored the latest successful write, because writes reach every up replica and a successful write reached at least W. With W = 1, R = 1, a replica that was down during the write answers alone and returns stale data. Read repair then heals the replicas it touched, which is why a second read can be fresh.',
    skills: ['replication', 'consistency'],
  }),
]);

// ---------- Lesson 2: failover, leases and fencing ----------

const failover = lesson('failover-fencing', 'Failover, leases, fencing and split brain', `
## Failover is where data gets lost

When the leader dies, something must notice (a **failure detector** based on heartbeats and a timeout), pick a new leader, and make clients use it. Each step has a trap:

1. **Detection is a guess.** A long GC pause or a network blip looks exactly like a crash. A short timeout fails over on false positives; a long one extends the outage.
2. **Promotion picks how much you lose.** With asynchronous replication the new leader lacks the old leader's unreplicated tail. Promote the most advanced healthy replica, and know your lag: that is your RPO.
3. **The old leader may not know it is old.** If it wakes up and keeps writing, two nodes accept writes: **split brain**.

A **lease** makes leadership expire unless renewed, on a clock: a new leader can be granted only after the old lease expires. But the old leader can be paused *past* its expiry and then act on its stale belief. The fix is a **fencing token**: each lease grant returns a number that only goes up, every write carries it, and the **storage** rejects any token lower than the highest it has seen. The check moves from the node (which can be wrong about time) to the resource (which sees every write).

Course 40 used reservation tokens so a job worker whose lease expired could not mark the job done; that is the job-level version of the same idea. Here it is the storage-level version.

> **How this comes up in the interview**
> - "Your primary fails. What happens?" Walk detection, promotion, lost tail (RPO), split-brain prevention, and client redirection.
> - "What if the old leader comes back?" Fencing tokens or STONITH (power off the old node), not "it checks its lease".

### Worked example: a lease with tokens

\`\`\`js
function acquire(node, now) {
  if (holder !== null && now < expiresAt) {           // someone holds a live lease
    return holder === node ? token : null;
  }
  holder = node;                                     // free or expired: grant it
  expiresAt = now + ttl;
  token += 1;                                        // every grant gets a bigger token
  return token;
}
\`\`\`

Line 2 is the lease check on an **injected** clock (the simulations never read real time). A grant after expiry increments the token, so the new leader always holds a higher number than any earlier leader. That number is what storage compares.

### Common mistakes

- "The old leader checks whether its lease is still valid before writing." The check and the write are not atomic; a pause between them defeats it.
- Promoting by priority instead of replication position, losing extra writes.
- Treating automatic failover as free. It needs fencing, a tested runbook, and alerts on replication lag.
- Forgetting that clients and connection pools must learn the new leader (DNS TTLs, proxies).
`, [
  quiz({
    slug: 'quiz-fencing',
    prompt: 'Leader A pauses for 30 s in garbage collection. Its 10 s lease expires and B becomes leader. A wakes up and sends a write. What reliably stops A\'s write from corrupting data?',
    options: [
      'Storage rejects A\'s write: its token is lower than B\'s',
      'A checks that its own lease is still valid immediately before sending each write',
      'A longer lease TTL',
      'Tighter NTP clock synchronization so both workers agree on expiry',
    ],
    answer: 0,
    hints: ['Which party sees every write, including the late one?'],
    explanation: 'A can check its lease and then pause again before the write lands, so self-checks are not enough. Longer TTLs and better clocks shrink the window but never close it. Only the storage, comparing monotonic tokens on every write, rejects the stale leader reliably.',
  }),
  flashcard({
    slug: 'card-fencing-token',
    front: 'What is a fencing token and who checks it?',
    back: 'A number that increases with every lease or leadership grant. Every write carries it, and the **storage system** rejects writes whose token is lower than the highest token it has already accepted.',
    explanation: 'The check lives at the resource because the resource sees every write in order; the client\'s view of time can be wrong.',
  }),
  stepsEx({
    slug: 'worked-failover-timeline',
    title: 'A failover timeline',
    prompt: 'A Postgres primary with one async replica dies at LSN 1,000. The replica has applied LSN 970. Walk the failover an interviewer expects you to describe.',
    steps: [
      { text: 'Detection: heartbeats stop. After the timeout (say 10 s), the orchestrator declares the primary dead. A shorter timeout fails over faster but also on GC pauses or network blips.',
        question: 'If the replica is promoted, how many committed transactions\' worth of WAL is lost?', options: ['30 LSN units: everything after 970', 'None: the replica streamed every write before the crash', 'All 1,000'], answer: 0 },
      { text: 'Promotion loses the tail: LSN 971 to 1,000 were acknowledged to clients but never replicated. That gap is the RPO of asynchronous replication. A synchronous or semi-sync replica would make it zero, at a write-latency cost.',
        question: 'The old primary comes back after a network partition and still believes it is primary. What prevents split brain?', options: ['Fencing: reject its stale token, or power it off (STONITH)', 'It will notice the new primary on its own', 'Clients stop sending it writes once DNS points at the new primary'], answer: 0 },
      { text: 'Fence the old primary: revoke its access, power it off, or have every write path check a fencing token. Never rely on it noticing.',
        question: 'What is the last piece clients need?', options: ['A way to find the new primary (a proxy or a short DNS TTL)', 'A full restore of the new primary from last night\'s backup', 'A schema migration'], answer: 0 },
      { text: 'Redirect clients through a proxy or discovery service, then rebuild a new replica from the new primary. Summary for the interview: detection timeout, promote the most advanced replica, quantify the lost tail, fence the old leader, redirect clients, and rehearse it regularly.' },
    ],
    hints: ['Separate detection, promotion, fencing and redirection.'],
    explanation: 'A complete failover answer covers all four phases. The numbers (timeout, replication lag) are what make it strong: they turn "it fails over" into "we lose up to 30 transactions and are down for about 15 seconds".',
    skills: ['failover', 'replication'],
  }),
  codeEx({
    slug: 'create-leases',
    title: 'Leases with monotonic tokens',
    prompt:
      'Export `createLeases({ ttl })` returning an object with three methods, all driven by an injected `now` (never real time):\n\n' +
      '- `acquire(node, now)`: if a live lease exists (held and `now < expiresAt`), return the current token when `node` is the holder, else `null`. Otherwise grant it to `node` with `expiresAt = now + ttl` and return a **new token**: 1 for the first grant, then 2, 3, ...\n' +
      '- `renew(node, now)`: only the holder of a live lease may renew; set `expiresAt = now + ttl` and return `true`. Otherwise return `false` (an expired lease cannot be renewed).\n' +
      '- `holder(now)`: the holder of a live lease, or `null`.',
    starter: S('createLeases({ ttl })'),
    solution: sol(createLeases),
    tests: [
      t('grants, denies, expires and re-grants with a bigger token', has('createLeases') + `
        const l = mod.createLeases({ ttl: 10 });
        assert.equal(l.acquire('A', 0), 1);
        assert.equal(l.acquire('B', 5), null);
        assert.equal(l.acquire('A', 6), 1, 'the holder gets its current token back');
        assert.equal(l.holder(9), 'A');
        assert.equal(l.holder(10), null, 'expired at now == expiresAt');
        assert.equal(l.acquire('B', 11), 2);
        assert.equal(l.renew('A', 12), false);
        assert.equal(l.holder(12), 'B');`),
      t('renewal extends only a live lease', has('createLeases') + `
        const l = mod.createLeases({ ttl: 5 });
        assert.equal(l.acquire('n1', 100), 1);
        assert.equal(l.renew('n1', 104), true);
        assert.equal(l.holder(108), 'n1');
        assert.equal(l.renew('n1', 109), false, 'expired at 109');
        assert.equal(l.acquire('n1', 109), 2, 'even the same node gets a new token after expiry');`),
    ],
    hints: ['Keep `holder`, `expiresAt` and `token` in the closure.', 'One helper `valid(now)` keeps the three methods consistent.'],
    explanation: 'The token increments on every grant, including a re-grant to the same node after expiry, because the old grant may still have writes in flight. Leases bound how long a dead leader blocks progress; tokens make sure a paused leader cannot do damage when it wakes up.',
    skills: ['failover', 'closures'],
    reviewOf: ref(M, 'failover-fencing', 'simulate-failover'),
  }),
  codeEx({
    slug: 'fenced-store',
    title: 'Storage that rejects stale tokens',
    prompt: 'Export `createFencedStore()` returning `{ write(key, value, token), read(key) }`. `write` throws an `Error` whose message contains `stale token` when `token` is lower than the highest token already accepted **for that key**; otherwise it stores the value, remembers the token, and returns `true`. Equal tokens are accepted (the same leader writing twice). `read` returns the value or `null`.',
    starter: S('createFencedStore()'),
    solution: sol(createFencedStore),
    tests: [
      t('a stale leader is rejected', has('createFencedStore') + `
        const s = mod.createFencedStore();
        assert.equal(s.write('x', 'a1', 1), true);
        assert.equal(s.write('x', 'b1', 2), true);
        assert.throws(() => s.write('x', 'a2', 1), /stale token/);
        assert.equal(s.read('x'), 'b1');
        assert.equal(s.write('x', 'b2', 2), true, 'same token is fine');
        assert.equal(s.read('x'), 'b2');`),
      t('tokens are tracked per key', has('createFencedStore') + `
        const s = mod.createFencedStore();
        s.write('a', 1, 5);
        assert.equal(s.write('b', 2, 1), true);
        assert.equal(s.read('b'), 2);
        assert.equal(s.read('missing'), null);`),
    ],
    hints: ['Store `{ token, value }` per key.'],
    explanation: 'The storage is the only party that sees every write in order, so it is the right place to enforce "newest leader wins". In real systems this is a conditional write (`WHERE fence_token <= ?`), a lock service\'s sequencer, or an object store precondition.',
    skills: ['failover'],
  }),
  fnEx({
    slug: 'promote-replica',
    title: 'Promote the most advanced replica',
    prompt: 'Export `promote(replicas, leaderLsn)`. Each replica is `{ id, lsn, priority, healthy }`. Choose among **healthy** replicas: highest `lsn`, then highest `priority`, then smallest id. Return `{ chosen, lostWrites }` with `lostWrites = leaderLsn - chosen.lsn`, or `{ chosen: null, lostWrites: null }` when none is healthy.',
    fn: 'promote',
    cases: [
      [[{ id: 'r1', lsn: 970, priority: 1, healthy: true }, { id: 'r2', lsn: 940, priority: 9, healthy: true }, { id: 'r3', lsn: 1000, priority: 5, healthy: false }], 1000],
      [[{ id: 'b', lsn: 50, priority: 2, healthy: true }, { id: 'a', lsn: 50, priority: 2, healthy: true }, { id: 'c', lsn: 50, priority: 3, healthy: true }], 55],
      [[{ id: 'x', lsn: 10, priority: 1, healthy: false }], 12],
    ].map((args) => ({ args, expect: promote(...args) })),
    starter: S('promote(replicas, leaderLsn)'),
    solution: sol(promote),
    hints: ['Filter first, then sort a copy with a three-level comparator.'],
    explanation: 'Replication position comes first because it decides how much acknowledged data is lost; priority (a nicer machine, the right zone) only breaks ties. In the first case the unhealthy r3 is fully caught up but unusable, so the failover loses 30 writes by promoting r1.',
    skills: ['failover', 'replication'],
  }),
  fnEx({
    slug: 'split-brain-intervals',
    title: 'Find the split-brain windows',
    prompt: 'Export `splitBrainIntervals(beliefs)`. Each belief `{ node, from, to }` is a period (`to` exclusive) when that node believed it was leader. For every pair of beliefs from **different** nodes that overlap, emit `{ nodes, from, to }` with `nodes` sorted and the overlap bounds. Sort the result by `from`, then by `nodes` joined.',
    fn: 'splitBrainIntervals',
    cases: [
      [[{ node: 'A', from: 0, to: 40 }, { node: 'B', from: 11, to: 60 }, { node: 'C', from: 60, to: 70 }]],
      [[{ node: 'n2', from: 5, to: 20 }, { node: 'n1', from: 0, to: 10 }, { node: 'n3', from: 8, to: 9 }, { node: 'n1', from: 30, to: 35 }]],
      [[{ node: 'A', from: 0, to: 5 }, { node: 'A', from: 3, to: 9 }]],
    ].map((args) => ({ args, expect: splitBrainIntervals(...args) })),
    starter: S('splitBrainIntervals(beliefs)'),
    solution: sol(splitBrainIntervals),
    hints: ['Two half-open intervals overlap when `max(from) < min(to)`.'],
    explanation: 'Reconstructing these windows from logs is the first step of a split-brain postmortem: every write accepted by the stale side during the window needs reconciling. With fencing, the windows can still exist in nodes\' beliefs, but the stale side\'s writes are rejected, so the damage window is zero.',
    skills: ['failover'],
  }),
  writtenEx({
    slug: 'written-primary-failover',
    title: 'Mock answer: the primary just died',
    difficulty: 2,
    prompt: 'Interviewer: **"Your Postgres primary just died and a replica was promoted automatically. What could have gone wrong, and how would you design failover so it does not?"** Write your spoken answer (8 to 12 sentences). Use numbers for detection time and data loss.',
    starter: 'Detection:\n\nPromotion and data loss:\n\nThe old primary:\n\nClients:\n\nHow I would test it:\n',
    solution:
      'Three things can go wrong: we lose data, we get two primaries, or clients keep talking to the dead one. With asynchronous replication, the promoted replica is missing whatever had not replicated; if lag is typically 200 ms at 2,000 writes per second, a failover loses about 400 acknowledged writes, so I would alert on lag and promote the replica with the highest replayed LSN. If that loss is unacceptable for payments, I would run one synchronous standby in another zone and accept a few milliseconds on each commit. Detection uses heartbeats with a timeout around 10 to 30 seconds; shorter timeouts fail over on GC pauses and network blips, which causes its own outages. The dangerous case is the old primary coming back and accepting writes: split brain. I would fence it, either by powering it off or revoking its access before promotion, or by making the write path check a fencing token that the new primary\'s grant increments. Clients reach the primary through a proxy or service discovery with a short TTL, so they move within seconds. Finally, failover must be rehearsed: a quarterly game day where we kill the primary and measure the actual outage and data loss against our RPO and RTO.',
    rubric: rubric([
      ['mid-data-loss', 'Mid bar: Explains that asynchronous replication loses the unreplicated tail and promotes the most advanced replica.'],
      ['mid-split-brain', 'Mid bar: Names split brain (the old primary coming back) as a failure mode.'],
      ['mid-fencing', 'Mid bar: Proposes fencing (STONITH, revoked access, or fencing tokens) rather than trusting the old node.'],
      ['mid-clients', 'Mid bar: Explains how clients find the new primary (proxy, discovery, short DNS TTL).'],
      ['senior-numbers', 'Senior bar: Quantifies loss from replication lag times write rate and names RPO/RTO targets.'],
      ['senior-detector', 'Senior bar: Discusses the timeout trade-off (false positives vs outage length) and the sync-standby latency cost.'],
      ['senior-rehearse', 'Senior bar: Proposes rehearsing failover (game days) and alerting on replication lag.'],
    ]),
    hints: ['Data loss, two primaries, lost clients: cover all three.', 'Put a number on the lost tail.'],
    explanation: 'Failover answers are judged on completeness and numbers. A mid answer names the failure modes and fencing; a senior answer quantifies the loss, explains the detector trade-off, and treats failover as an operational practice that must be tested.',
    skills: ['failover', 'senior-signals'],
  }),
  outputEx({
    slug: 'output-lease-tokens',
    title: 'A paused leader wakes up',
    code: code`
      let holder = null, expires = 0, token = 0;
      function acquire(node, now) {
        if (holder !== null && now < expires) return null;
        holder = node;
        expires = now + 10;
        return ++token;
      }
      console.log('A at 0 ->', acquire('A', 0));
      console.log('B at 5 ->', acquire('B', 5));
      console.log('B at 10 ->', acquire('B', 10));
      const store = { max: 0, value: null };
      function write(v, tok) {
        if (tok < store.max) return 'rejected (stale token ' + tok + ')';
        store.max = tok;
        store.value = v;
        return 'ok';
      }
      console.log('B writes with 2:', write('b', 2));
      console.log('A wakes, writes with 1:', write('a', 1));
      console.log('value:', store.value);`,
    hints: ['At now = 10 the lease granted at 0 with TTL 10 has expired.'],
    explanation: 'B is denied at 5 but granted at 10 with token 2, because `10 < 10` is false. When A wakes and writes with its old token 1, the store has already seen 2 and rejects it, so B\'s value survives.',
  }),
  parsonsEx({
    slug: 'parsons-fenced-write',
    title: 'A fenced write',
    prompt: 'Arrange the lines into a store whose `write` rejects stale tokens per key.',
    lines: [
      'function createFencedStore() {',
      '  const keys = {};',
      '  return {',
      '    write(key, value, token) {',
      '      const seen = keys[key] ? keys[key].token : 0;',
      "      if (token < seen) throw new Error('stale token');",
      '      keys[key] = { token, value };',
      '    },',
      '  };',
      '}',
    ],
    distractors: ["      if (token <= seen) throw new Error('stale token');"],
    hints: ['Read the highest accepted token before comparing.'],
    explanation: 'The store looks up the highest token it accepted for the key, rejects anything lower, then records the new token with the value. The distractor rejects equal tokens, so a leader could not write the same key twice.',
    skills: ['failover'],
  }),
  spotEx({
    slug: 'spot-promote-priority',
    title: 'The failover that lost extra data',
    prompt: 'Replicas r1 (`lsn: 100, priority: 1`) and r2 (`lsn: 90, priority: 5`) are healthy; the dead leader was at LSN 100. `promote` picks r2 and reports 10 lost writes. It should pick r1 and lose none. Click the buggy line.',
    code: code`
      function promote(replicas, leaderLsn) {
        const healthy = replicas.filter((r) => r.healthy);
        if (healthy.length === 0) return { chosen: null, lostWrites: null };
        healthy.sort((a, b) => b.priority - a.priority || b.lsn - a.lsn);
        const chosen = healthy[0];
        return { chosen: chosen.id, lostWrites: leaderLsn - chosen.lsn };
      }`,
    bugLines: [4],
    hints: ['Which criterion should come first in the comparator?'],
    explanation: 'Line 4 sorts by priority first, so a less caught-up replica wins. Replication position must come first (`b.lsn - a.lsn || b.priority - a.priority`), because it decides how much acknowledged data the failover throws away.',
    skills: ['failover', 'debugging'],
  }),
  matchEx({
    slug: 'match-failover-terms',
    title: 'Failover vocabulary',
    prompt: 'Match each term with what it means.',
    pairs: [
      ['Split brain', 'Two nodes both accept writes as leader'],
      ['Fencing token', 'Increasing number storage uses to refuse old leaders'],
      ['Lease', 'Leadership that lapses unless renewed in time'],
      ['False positive failure detection', 'A slow but alive node declared dead'],
      ['RPO', 'How much committed data a failover may lose'],
      ['STONITH', 'Power off the old node before promoting another'],
    ],
    hints: ['Two are about prevention, two about failure, one about measurement.'],
    explanation: 'These six terms cover a full failover answer: what goes wrong (split brain, false positives), how you prevent damage (leases, fencing, STONITH), and how you state the cost (RPO).',
  }),
  codeEx({
    slug: 'simulate-failover',
    title: 'Challenge: simulate failover with fencing',
    difficulty: 3,
    prompt:
      'Export `simulateFailover(events, ttl, { fencing = true } = {})`, composing a lease manager (as in `createLeases`) with fenced storage. `events` are in time order: `{ at, type: \'acquire\'|\'renew\'|\'write\', node, key?, value? }`. This is a **simulation**: a node writes with the last token it obtained even if its lease has since expired (it was paused and does not know).\n\n' +
      '1. `acquire`: ask the lease manager. If it returns a token different from the node\'s current token, store it as the node\'s token and push `{ at, leader: node, token }` to `timeline`.\n' +
      '2. `renew`: renew the lease (no output).\n' +
      '3. `write`: a node with no token -> push `{ at, node, key, reason: \'no token\' }` to `rejected`. With `fencing`, a token lower than the highest token accepted for that key -> `reason: \'stale token\'`. Otherwise store `data[key] = value`, raise the key\'s highest token if needed, and push `{ at, node, key }` to `accepted`.\n\n' +
      'Return `{ timeline, accepted, rejected, data }`.',
    starter: S('simulateFailover(events, ttl, { fencing = true } = {})'),
    solution: sol(simulateFailover, createLeases),
    tests: [
      t('the paused leader is fenced off', has('simulateFailover') + `
        const events = ${JSON.stringify(FAILOVER)};
        const r = mod.simulateFailover(events, 10);
        assert.deepStrictEqual(r, ${JSON.stringify(simulateFailover(FAILOVER, 10))});
        assert.deepStrictEqual(r.timeline.map((x) => x.token), [1, 2, 3]);
        assert.equal(r.rejected.find((x) => x.at === 13).reason, 'stale token');`),
      t('without fencing the stale write wins', has('simulateFailover') + `
        const events = ${JSON.stringify(FAILOVER.slice(0, 6))};
        const r = mod.simulateFailover(events, 10, { fencing: false });
        assert.deepStrictEqual(r.data, { x: 'a2' }, 'A overwrote B after losing the lease');
        assert.deepStrictEqual(r.accepted.map((x) => x.node), ['A', 'B', 'A']);
        const safe = mod.simulateFailover(events, 10);
        assert.deepStrictEqual(safe.data, { x: 'b1' });`),
      t('renewal keeps the leader; no token means no write', has('simulateFailover') + `
        const events = [
          { at: 0, type: 'acquire', node: 'P' },
          { at: 8, type: 'renew', node: 'P' },
          { at: 12, type: 'acquire', node: 'Q' },
          { at: 13, type: 'write', node: 'Q', key: 'k', value: 1 },
          { at: 14, type: 'write', node: 'P', key: 'k', value: 2 },
          { at: 15, type: 'acquire', node: 'P' },
        ];
        assert.deepStrictEqual(mod.simulateFailover(events, 10), {
          timeline: [{ at: 0, leader: 'P', token: 1 }],
          accepted: [{ at: 14, node: 'P', key: 'k' }],
          rejected: [{ at: 13, node: 'Q', key: 'k', reason: 'no token' }],
          data: { k: 2 },
        });`),
      t('a lease ends exactly at its expiry; one token may write many times', has('simulateFailover') + `
        const events = [
          { at: 0, type: 'acquire', node: 'A' },
          { at: 10, type: 'acquire', node: 'B' },
          { at: 11, type: 'write', node: 'B', key: 'x', value: 1 },
          { at: 12, type: 'write', node: 'B', key: 'x', value: 2 },
        ];
        assert.deepStrictEqual(mod.simulateFailover(events, 10), ${JSON.stringify(simulateFailover([{ at: 0, type: 'acquire', node: 'A' }, { at: 10, type: 'acquire', node: 'B' }, { at: 11, type: 'write', node: 'B', key: 'x', value: 1 }, { at: 12, type: 'write', node: 'B', key: 'x', value: 2 }], 10))});`),
    ],
    hints: ['Reuse your `createLeases` as a helper.', 'Keep a map node -> last token and a map key -> highest accepted token.', 'A re-acquire by the current holder returns the same token: no new timeline entry.'],
    explanation: 'The simulation shows the whole argument in one trace: leases decide who *should* be leader, but only the token check at the storage stops the leader who is wrong about it. Turning fencing off lets A\'s late write overwrite B\'s, which is exactly the corruption a split-brain postmortem finds.',
    skills: ['failover'],
  }),
]);

export default module_(M, 'Replication & Failover', [quorums, failover]);
