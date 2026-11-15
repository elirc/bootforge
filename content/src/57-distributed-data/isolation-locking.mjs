import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, SA, sol, withSchema, USABLE } from './_dd.mjs';

const M = 'isolation-locking';

// Doctors on call per ward (wave 16 conditional-update drill, real SQLite).
const SHIFTS_SQL = 'CREATE TABLE shifts(id INTEGER PRIMARY KEY, ward INTEGER NOT NULL, on_call INTEGER NOT NULL); INSERT INTO shifts VALUES (1, 3, 1), (2, 3, 1), (3, 4, 1), (4, 4, 0), (5, 4, 0);';

// ---------- build-time references (also shipped as the solutions via sol()) ----------

function classifyAnomaly(history) {
  const txs = [...new Set(history.map((o) => o.tx))];
  const end = (tx) => {
    const i = history.findIndex((o) => o.tx === tx && (o.op === 'commit' || o.op === 'abort'));
    return i === -1 ? history.length : i;
  };
  const committed = (tx) => history.some((o) => o.tx === tx && o.op === 'commit');
  const idx = (tx, op, key) => history.map((o, i) => (o.tx === tx && o.op === op && o.key === key ? i : -1)).filter((i) => i !== -1);
  const writes = (tx) => [...new Set(history.filter((o) => o.tx === tx && o.op === 'w').map((o) => o.key))];
  const reads = (tx) => [...new Set(history.filter((o) => o.tx === tx && o.op === 'r').map((o) => o.key))];
  // 1. dirty read: a read of a key another tx wrote and had not yet committed or aborted
  for (let i = 0; i < history.length; i++) {
    const r = history[i];
    if (r.op !== 'r') continue;
    for (let j = 0; j < i; j++) {
      const w = history[j];
      if (w.op === 'w' && w.tx !== r.tx && w.key === r.key && end(w.tx) > i) return 'dirty read';
    }
  }
  const [a, b] = txs;
  if (b === undefined) return 'none';
  const other = (tx) => (tx === a ? b : a);
  const both = committed(a) && committed(b);
  // 2. lost update: both read k before the other commits, both write k, both commit
  if (both) {
    for (const k of writes(a)) {
      if (!writes(b).includes(k)) continue;
      const ra = idx(a, 'r', k);
      const rb = idx(b, 'r', k);
      if (ra.length && rb.length && ra[0] < end(b) && rb[0] < end(a)) return 'lost update';
    }
  }
  // 3. non-repeatable read: a tx reads k twice and the other commits a write to k in between
  for (const tx of txs) {
    const o = other(tx);
    if (!committed(o)) continue;
    for (const k of reads(tx)) {
      const rs = idx(tx, 'r', k);
      if (rs.length < 2 || !writes(o).includes(k)) continue;
      const c = end(o);
      if (rs.some((r1) => rs.some((r2) => r1 < c && c < r2))) return 'non-repeatable read';
    }
  }
  // 4. write skew: disjoint non-empty write sets, each reads a key the other writes before the other commits
  if (both) {
    const wa = writes(a);
    const wb = writes(b);
    const disjoint = wa.length && wb.length && !wa.some((k) => wb.includes(k));
    const readsOther = (tx) => writes(other(tx)).some((k) => idx(tx, 'r', k).some((i) => i < end(other(tx))));
    if (disjoint && readsOther(a) && readsOther(b)) return 'write skew';
  }
  return 'none';
}

function readCommittedRun(schedule, initial) {
  const state = { ...initial };
  const buffers = {};
  const reads = [];
  for (const op of schedule) {
    if (!buffers[op.tx]) buffers[op.tx] = {};
    const buf = buffers[op.tx];
    if (op.op === 'r') {
      const value = op.key in buf ? buf[op.key] : (state[op.key] ?? null);
      reads.push({ tx: op.tx, key: op.key, value });
    } else if (op.op === 'w') {
      buf[op.key] = op.value;
    } else if (op.op === 'commit') {
      Object.assign(state, buf);
      buffers[op.tx] = {};
    }
  }
  return { state, reads };
}

function snapshotRun(schedule, initial) {
  const state = { ...initial };
  const txs = {};
  const committedLog = [];
  const reads = [];
  const aborted = [];
  schedule.forEach((op, i) => {
    if (!txs[op.tx]) txs[op.tx] = { start: i, snapshot: { ...state }, writes: {}, done: false };
    const tx = txs[op.tx];
    if (tx.done) return;
    if (op.op === 'r') {
      const value = op.key in tx.writes ? tx.writes[op.key] : (tx.snapshot[op.key] ?? null);
      reads.push({ tx: op.tx, key: op.key, value });
    } else if (op.op === 'w') {
      tx.writes[op.key] = op.value;
    } else if (op.op === 'commit') {
      tx.done = true;
      const mine = Object.keys(tx.writes);
      const conflict = committedLog.some((c) => c.at > tx.start && mine.some((k) => c.keys.includes(k)));
      if (conflict) aborted.push(op.tx);
      else {
        Object.assign(state, tx.writes);
        committedLog.push({ at: i, keys: mine });
      }
    }
  });
  return { state, aborted, reads };
}

function serializableRun(schedule, initial) {
  const state = { ...initial };
  const txs = {};
  const committedLog = [];
  const reads = [];
  const aborted = [];
  schedule.forEach((op, i) => {
    if (!txs[op.tx]) txs[op.tx] = { start: i, snapshot: { ...state }, writes: {}, readKeys: [], done: false };
    const tx = txs[op.tx];
    if (tx.done) return;
    if (op.op === 'r') {
      const value = op.key in tx.writes ? tx.writes[op.key] : (tx.snapshot[op.key] ?? null);
      if (!tx.readKeys.includes(op.key)) tx.readKeys.push(op.key);
      reads.push({ tx: op.tx, key: op.key, value });
    } else if (op.op === 'w') {
      tx.writes[op.key] = op.value;
    } else if (op.op === 'commit') {
      tx.done = true;
      const mine = Object.keys(tx.writes);
      const concurrent = committedLog.filter((c) => c.at > tx.start);
      const writeConflict = concurrent.some((c) => mine.some((k) => c.keys.includes(k)));
      const readConflict = mine.length > 0 && concurrent.some((c) => tx.readKeys.some((k) => c.keys.includes(k)));
      if (writeConflict || readConflict) aborted.push(op.tx);
      else {
        Object.assign(state, tx.writes);
        committedLog.push({ at: i, keys: mine });
      }
    }
  });
  return { state, aborted, reads };
}

async function retrySerializable(runTx, { maxAttempts, sleep }) {
  for (let attempt = 1; ; attempt++) {
    try {
      const result = await runTx(attempt);
      return { result, attempts: attempt };
    } catch (err) {
      if (err?.code !== '40001' || attempt >= maxAttempts) throw err;
      await sleep(10 * 2 ** (attempt - 1));
    }
  }
}

function waitForCycles(held, wanted) {
  const next = (tx) => {
    const holder = held[wanted[tx]];
    return holder === undefined || holder === tx ? null : holder;
  };
  const seen = new Set();
  const cycles = [];
  for (const start of Object.keys(wanted).sort()) {
    if (seen.has(start)) continue;
    const path = [];
    let cur = start;
    while (cur !== null && !seen.has(cur) && !path.includes(cur)) {
      path.push(cur);
      cur = next(cur);
    }
    if (cur !== null && path.includes(cur)) {
      const cycle = path.slice(path.indexOf(cur));
      const min = cycle.reduce((m, x) => (x < m ? x : m));
      const at = cycle.indexOf(min);
      cycles.push([...cycle.slice(at), ...cycle.slice(0, at)]);
    }
    for (const p of path) seen.add(p);
  }
  return cycles.sort((x, y) => (x[0] < y[0] ? -1 : 1));
}

function chooseVictim(cycle, txns) {
  return [...cycle].sort((a, b) =>
    txns[b].startedAt - txns[a].startedAt || txns[a].writes - txns[b].writes || (a < b ? -1 : 1))[0];
}

function canDeadlock(a, b) {
  for (let i = 0; i < a.length; i++) {
    for (let j = i + 1; j < a.length; j++) {
      const bi = b.indexOf(a[i]);
      const bj = b.indexOf(a[j]);
      if (bi !== -1 && bj !== -1 && bj < bi) return [a[i], a[j]];
    }
  }
  return null;
}

function claimSkipLocked(jobs, lockedIds, n, now) {
  const eligible = jobs
    .filter((j) => j.status === 'queued' && j.runAt <= now)
    .sort((a, b) => a.runAt - b.runAt || a.id - b.id);
  const claimed = [];
  const skipped = [];
  for (const j of eligible) {
    if (claimed.length === n) break;
    if (lockedIds.includes(j.id)) skipped.push(j.id);
    else claimed.push(j.id);
  }
  return { claimed, skipped };
}

function transferOrdered(db, from, to, cents) {
  const update = db.prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?');
  const moves = [[from, -cents], [to, cents]].sort((x, y) => x[0] - y[0]);
  db.exec('BEGIN');
  try {
    for (const [id, delta] of moves) {
      if (update.run(delta, id).changes !== 1) throw new Error('unknown account ' + id);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

function resolveDeadlocks(held, wanted, txns) {
  const h = { ...held };
  const w = { ...wanted };
  const victims = [];
  for (;;) {
    const cycles = waitForCycles(h, w);
    if (cycles.length === 0) break;
    const victim = chooseVictim(cycles[0], txns);
    victims.push(victim);
    delete w[victim];
    for (const r of Object.keys(h).sort()) {
      if (h[r] !== victim) continue;
      const waiters = Object.keys(w)
        .filter((tx) => w[tx] === r)
        .sort((a, b) => txns[a].startedAt - txns[b].startedAt || (a < b ? -1 : 1));
      if (waiters.length) {
        h[r] = waiters[0];
        delete w[waiters[0]];
      } else delete h[r];
    }
  }
  return { victims, held: h, wanted: w };
}

// ---------- schedules ----------
const DOCTORS = [
  { tx: 'T1', op: 'r', key: 'alice' }, { tx: 'T1', op: 'r', key: 'bob' },
  { tx: 'T2', op: 'r', key: 'alice' }, { tx: 'T2', op: 'r', key: 'bob' },
  { tx: 'T1', op: 'w', key: 'alice', value: 0 }, { tx: 'T2', op: 'w', key: 'bob', value: 0 },
  { tx: 'T1', op: 'commit' }, { tx: 'T2', op: 'commit' },
];
const LOST = [
  { tx: 'T1', op: 'r', key: 'stock' }, { tx: 'T2', op: 'r', key: 'stock' },
  { tx: 'T1', op: 'w', key: 'stock', value: 9 }, { tx: 'T1', op: 'commit' },
  { tx: 'T2', op: 'w', key: 'stock', value: 9 }, { tx: 'T2', op: 'commit' },
];
const NONREPEAT = [
  { tx: 'T1', op: 'r', key: 'price' }, { tx: 'T2', op: 'w', key: 'price', value: 12 },
  { tx: 'T2', op: 'commit' }, { tx: 'T1', op: 'r', key: 'price' }, { tx: 'T1', op: 'commit' },
];
const DIRTY = [
  { tx: 'T1', op: 'w', key: 'x', value: 5 }, { tx: 'T2', op: 'r', key: 'x' },
  { tx: 'T1', op: 'abort' }, { tx: 'T2', op: 'commit' },
];
const SERIAL = [
  { tx: 'T1', op: 'r', key: 'x' }, { tx: 'T1', op: 'w', key: 'x', value: 2 }, { tx: 'T1', op: 'commit' },
  { tx: 'T2', op: 'r', key: 'x' }, { tx: 'T2', op: 'w', key: 'x', value: 3 }, { tx: 'T2', op: 'commit' },
];
const ROOMS = [
  { tx: 'A', op: 'r', key: 'room1' }, { tx: 'B', op: 'r', key: 'room2' },
  { tx: 'A', op: 'r', key: 'room2' }, { tx: 'B', op: 'r', key: 'room1' },
  { tx: 'A', op: 'w', key: 'room1', value: 'ana' }, { tx: 'A', op: 'commit' },
  { tx: 'B', op: 'w', key: 'room2', value: 'ben' }, { tx: 'B', op: 'commit' },
];

// ---------- Lesson 1: isolation anomalies ----------

function weakestLevel(mustPrevent) {
  const RANK = { 'dirty read': 0, 'non-repeatable read': 1, 'lost update': 1, 'write skew': 2 };
  let rank = 0;
  for (const name of mustPrevent) {
    if (!Object.hasOwn(RANK, name)) throw new Error('unknown anomaly: ' + name);
    rank = Math.max(rank, RANK[name]);
  }
  return ['READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE'][rank];
}
/** Append extra tests to an exercise built by fnEx. */
const plusTests = (ex, extra) => ({ ...ex, tests: [...ex.tests, ...extra] });

const anomalies = lesson('isolation-anomalies', 'Isolation levels and their anomalies', `
## What "isolation" actually promises

When two transactions run at the same time, the isolation level decides which interleavings the database lets you see. Senior design answers get probed here because the defaults surprise people: **Postgres defaults to READ COMMITTED**, MySQL InnoDB defaults to REPEATABLE READ, and Postgres's REPEATABLE READ is really **snapshot isolation**. Course 31 (races and atomic updates) and course 32 (booking holds and races) showed app-level fixes; this lesson names the anomalies underneath them.

| anomaly | what happens |
|---|---|
| dirty read | you read another transaction's uncommitted write |
| non-repeatable read | you read a row twice and get two committed values |
| lost update | two read-modify-write cycles on one row; one write silently overwrites the other |
| write skew | two transactions read an overlapping set, then write **different** rows; each is fine alone, together they break an invariant |

**Write skew** is the one interviewers love. The classic is the on-call rota: the rule is "at least one doctor on call". Alice and Bob both check "2 on call", both go off call, and both commit. Snapshot isolation does not stop it, because their writes touch different rows, so there is no write-write conflict to detect.

> **How this comes up in the interview**
> - "Two users book the last slot at once. Which isolation level do you need?" Name the anomaly first (lost update or write skew), then the fix.
> - "Isn't REPEATABLE READ enough?" Not for write skew: you need a lock, a constraint, a materialized conflict row, or SERIALIZABLE with retries.

### Worked example: snapshot reads

The simulators in this lesson are **simplified teaching models**, not Postgres. A snapshot is taken at a transaction's first operation; its writes are buffered; on commit, *first committer wins*: if a concurrent transaction that committed after my snapshot wrote any key I wrote, I abort.

\`\`\`js
function snapshotRead(tx, key) {
  if (key in tx.writes) return tx.writes[key];   // 1. my own buffered write
  return tx.snapshot[key] ?? null;               // 2. else the snapshot from my first op
}
\`\`\`

Line 1: a transaction always sees its own changes. Line 2: everything else comes from the frozen snapshot, so a value another transaction commits later is invisible. That is why the doctors both see "2 on call": both snapshots were taken before either commit.

The challenge adds a **conservative read/write-conflict check**: a writer also aborts if a concurrent committed transaction wrote a key it *read*. That is stricter than Postgres SSI (which tracks dangerous dependency structures and aborts less often), and it ignores read-only transactions. It is enough to show why SERIALIZABLE stops write skew and why the application must retry.

### The fixes, in order of preference

1. A **constraint** that encodes the invariant (unique index, exclusion constraint, CHECK).
2. **Lock what you read**: \`SELECT ... FOR UPDATE\` on the rows the decision depends on.
3. **Materialize the conflict**: if the rows to lock do not exist yet (an empty time slot), create a row per slot and lock that.
4. **SERIALIZABLE plus a retry loop** on SQLSTATE \`40001\`.

Course 32's double-booking defenses (a primary key per slot, \`BEGIN IMMEDIATE\` in SQLite) are instances of 1 and 2. SQLite itself serializes writers, so the anomalies here are simulated; nothing in this lesson claims SQLite shows them.

### Common mistakes

- Saying "use transactions" as if a transaction alone prevents lost updates. At READ COMMITTED it does not.
- Assuming REPEATABLE READ means serializable.
- Turning on SERIALIZABLE without a retry loop: serialization failures are expected, not bugs.
- Locking the row you write instead of the rows your decision **read**.
`, [
  quiz({
    slug: 'quiz-doctors',
    prompt: 'Rule: at least one doctor must stay on call. Alice and Bob each run `SELECT count(*) FROM shifts WHERE on_call` (both see 2), then each sets **their own** row to off call. Both commit under snapshot isolation. What anomaly is this?',
    options: ['Write skew', 'Lost update', 'Dirty read', 'Non-repeatable read'],
    answer: 0,
    hints: ['Did the two transactions write the same row?'],
    explanation: 'Each transaction read the same pair of rows and then wrote a different one. There is no write-write conflict for snapshot isolation to detect, yet the combined result breaks the invariant. That pattern is write skew.',
  }),
  flashcard({
    slug: 'card-si-vs-serializable',
    front: 'What does SERIALIZABLE prevent that snapshot isolation does not?',
    back: 'Write skew (and other anomalies from read-write dependencies). Snapshot isolation only aborts on **write-write** conflicts; serializable also detects that a concurrent transaction changed something you **read** before you wrote.',
    explanation: 'This is the one-line answer to "isn\'t REPEATABLE READ enough?"',
  }),
  stepsEx({
    slug: 'worked-doctors',
    title: 'The on-call rota, step by step',
    prompt: 'Walk the doctors schedule under snapshot isolation, then pick a fix.',
    steps: [
      { text: 'T1 (Alice) and T2 (Bob) both start before either commits. Each takes a snapshot showing alice = on, bob = on.',
        question: 'What does T1\'s count query return?', options: ['2', '1', '0'], answer: 0 },
      { text: 'Both count 2, so both decide it is safe to go off call. T1 writes alice = off; T2 writes bob = off. Different rows.',
        question: 'Under first-committer-wins snapshot isolation, what happens at commit?', options: ['Both commit', 'T2 aborts with a write-write conflict', 'T1 aborts'], answer: 0 },
      { text: 'Both commit: no key was written by both. Zero doctors are on call. The invariant lived across two rows, and nothing locked the row each transaction relied on but did not write.',
        question: 'Which fix makes the second transaction wait or fail?', options: ['SELECT ... FOR UPDATE on all on-call rows before deciding', 'Raising the isolation level to READ COMMITTED for both doctors\' transactions', 'Adding an index on on_call'], answer: 0 },
      { text: 'Locking the rows the decision read (`FOR UPDATE`) makes T2 block until T1 commits, then re-read and see only 1 on call. SERIALIZABLE with a retry loop also works: one of them aborts with 40001 and the retry sees the new state. Say both, and say the retry loop out loud.' },
    ],
    hints: ['Ask which rows the decision depended on.'],
    explanation: 'Write skew comes from deciding based on rows you do not write. The fix is to make those reads conflict: lock them, materialize the conflict in a row you do write, or let SERIALIZABLE detect the read-write dependency and retry.',
    skills: ['isolation-levels', 'db-locking'],
  }),
  fnEx({
    slug: 'classify-anomaly',
    title: 'Name the anomaly',
    prompt:
      'Export `classifyAnomaly(history)`. `history` is a list of operations from **two** transactions: `{ tx, op, key? }` with `op` one of `\'r\'`, `\'w\'`, `\'commit\'`, `\'abort\'`. A transaction "ends" at its commit or abort (or at the end of the history). Apply these rules **in order** and return the first match:\n\n' +
      '1. `\'dirty read\'`: some read of key k happens after the **other** transaction wrote k and before that other transaction ended.\n' +
      '2. `\'lost update\'`: both transactions commit, both write some key k, and each reads k before the **other** ends.\n' +
      '3. `\'non-repeatable read\'`: a transaction reads k at least twice, and the other transaction (which wrote k) commits between two of those reads.\n' +
      '4. `\'write skew\'`: both commit, their write-key sets are non-empty and disjoint, and each reads some key the other writes before the other ends.\n' +
      '5. Otherwise `\'none\'`.',
    fn: 'classifyAnomaly',
    cases: [[DOCTORS], [LOST], [NONREPEAT], [DIRTY], [SERIAL], [ROOMS]].map((args) => ({ args, expect: classifyAnomaly(...args) })),
    starter: S('classifyAnomaly(history)'),
    solution: sol(classifyAnomaly),
    hints: ['Precompute each transaction\'s end index, read keys and write keys.', 'Check the rules in the given order; a lost-update history also looks a bit like other things.'],
    explanation: 'Classifying by pattern is how you talk about these in an interview: "both read stock, both wrote stock, both committed: lost update." The double-booking of two different rooms by two transactions that each checked both rooms is write skew, the same shape as the doctors.',
    skills: ['isolation-levels'],
  }),
  fnEx({
    slug: 'read-committed-run',
    title: 'Simulate READ COMMITTED',
    prompt:
      'Export `readCommittedRun(schedule, initial)`, a simplified READ COMMITTED model. `schedule` is `[{ tx, op: \'r\'|\'w\'|\'commit\', key?, value? }]`; `initial` maps keys to values.\n\n' +
      '1. Writes are buffered per transaction.\n2. A read returns the transaction\'s own buffered write for that key if any, else the **latest committed** value (or `null` if the key does not exist).\n3. A commit applies the buffered writes to the committed state (later commits overwrite earlier ones; nothing ever aborts).\n\n' +
      'Return `{ state, reads }` where `reads` lists `{ tx, key, value }` in schedule order.',
    fn: 'readCommittedRun',
    cases: [
      [LOST, { stock: 10 }],
      [NONREPEAT, { price: 10 }],
      [[{ tx: 'T1', op: 'w', key: 'a', value: 1 }, { tx: 'T1', op: 'r', key: 'a' }, { tx: 'T2', op: 'r', key: 'a' }, { tx: 'T1', op: 'commit' }, { tx: 'T2', op: 'r', key: 'a' }, { tx: 'T2', op: 'commit' }], {}],
    ].map((args) => ({ args, expect: readCommittedRun(...args) })),
    starter: S('readCommittedRun(schedule, initial)'),
    solution: sol(readCommittedRun),
    hints: ['Keep one buffer object per transaction.', 'Use `?? null` for keys that were never written.'],
    explanation: 'In the stock case both transactions read 10 and both commit 9: two sales, one decrement, a lost update that READ COMMITTED (Postgres\'s default) allows. The price case shows T1 reading 10 then 12 inside one transaction. The fix for lost updates at this level is an atomic `UPDATE ... SET stock = stock - 1` or a row lock, as course 31 drilled.',
    skills: ['isolation-levels'],
  }),
  fnEx({
    slug: 'snapshot-run',
    title: 'Simulate snapshot isolation',
    prompt:
      'Export `snapshotRun(schedule, initial)`, a simplified snapshot-isolation model. Same schedule shape as `readCommittedRun` (ops `r`, `w`, `commit`). Contract:\n\n' +
      '1. A transaction\'s snapshot is the committed state just **before its first operation**.\n' +
      '2. Writes are buffered; a transaction reads its own buffered writes, otherwise its snapshot (`null` if missing).\n' +
      '3. On commit (first-committer-wins): if any transaction that committed **after this transaction\'s first operation** wrote a key this transaction also wrote, this transaction aborts (its writes are discarded). Otherwise its writes are applied.\n\n' +
      'Return `{ state, aborted, reads }`: `aborted` lists aborted transaction ids in the order they aborted; `reads` lists `{ tx, key, value }` in order.',
    fn: 'snapshotRun',
    cases: [
      [LOST, { stock: 10 }],
      [DOCTORS, { alice: 1, bob: 1 }],
      [NONREPEAT, { price: 10 }],
      [ROOMS, { room1: null, room2: null }],
    ].map((args) => ({ args, expect: snapshotRun(...args) })),
    starter: S('snapshotRun(schedule, initial)'),
    solution: sol(snapshotRun),
    hints: ['Record each transaction\'s start index and a copy of the state at that moment.', 'Keep a log of commits: `{ at, keys }`. A commit is concurrent with me if `at` is after my start.'],
    explanation: 'Snapshot isolation fixes the lost update (the second writer of `stock` aborts) and the non-repeatable read (T1 sees 10 both times), but both doctors still commit, leaving `alice: 0, bob: 0`. Write skew survives because the write sets are disjoint.',
    skills: ['isolation-levels'],
    reviewOf: ref(M, 'isolation-anomalies', 'serializable-run'),
  }),
  codeEx({
    slug: 'retry-serializable',
    title: 'The retry loop SERIALIZABLE needs',
    prompt:
      'Export `async function retrySerializable(runTx, { maxAttempts, sleep })`. Call `await runTx(attempt)` with attempt numbers starting at 1. If it resolves, return `{ result, attempts }`. If it throws an error whose `code` is `\'40001\'` (serialization failure) and attempts remain, `await sleep(ms)` with backoff `10 * 2 ** (attempt - 1)` ms and try again. Any other error, or a 40001 on the last allowed attempt, is rethrown unchanged.',
    starter: SA('retrySerializable(runTx, { maxAttempts, sleep })'),
    solution: sol(retrySerializable),
    tests: [
      t('retries serialization failures with backoff', has('retrySerializable') + `
        const sleeps = [];
        let calls = 0;
        const runTx = async (n) => { calls++; if (n < 3) { const e = new Error('could not serialize'); e.code = '40001'; throw e; } return 'booked'; };
        const r = await mod.retrySerializable(runTx, { maxAttempts: 5, sleep: async (ms) => { sleeps.push(ms); } });
        assert.deepStrictEqual(r, { result: 'booked', attempts: 3 });
        assert.deepStrictEqual(sleeps, [10, 20]);
        assert.equal(calls, 3);`),
      t('other errors are not retried', has('retrySerializable') + `
        let calls = 0;
        const dup = new Error('duplicate key'); dup.code = '23505';
        await assert.rejects(mod.retrySerializable(async () => { calls++; throw dup; }, { maxAttempts: 5, sleep: async () => {} }), (e) => e === dup);
        assert.equal(calls, 1);
        const ok = await mod.retrySerializable(async () => 7, { maxAttempts: 1, sleep: async () => {} });
        assert.deepStrictEqual(ok, { result: 7, attempts: 1 });`),
      t('gives up after maxAttempts', has('retrySerializable') + `
        let calls = 0;
        const sleeps = [];
        const runTx = async () => { calls++; const e = new Error('serialize ' + calls); e.code = '40001'; throw e; };
        await assert.rejects(mod.retrySerializable(runTx, { maxAttempts: 3, sleep: async (ms) => { sleeps.push(ms); } }), /serialize 3/);
        assert.equal(calls, 3);
        assert.deepStrictEqual(sleeps, [10, 20]);`),
    ],
    hints: ['A `for (let attempt = 1; ; attempt++)` loop with try/catch inside.', 'Rethrow when `err.code !== \'40001\'` or `attempt >= maxAttempts`.'],
    explanation: 'Under SERIALIZABLE (and under snapshot isolation\'s write-write aborts) a failed commit is an expected outcome, so the whole transaction function must be re-run from the start with fresh reads. Retrying only the last statement would reuse stale reads. Other errors, like a unique violation, are real answers and must surface immediately.',
    skills: ['isolation-levels', 'reliability'],
  }),
  outputEx({
    slug: 'output-doctors-snapshot',
    title: 'Two doctors, one snapshot',
    code: code`
      const initial = { alice: 1, bob: 1 };
      function goOffCall(snapshot, me) {
        const onCall = snapshot.alice + snapshot.bob;
        return onCall >= 2 ? { [me]: 0 } : {};
      }
      const snap = { ...initial };
      const w1 = goOffCall(snap, 'alice');
      const w2 = goOffCall(snap, 'bob');
      const sharedKeys = Object.keys(w1).filter((k) => k in w2);
      console.log('T1 writes', JSON.stringify(w1), 'T2 writes', JSON.stringify(w2));
      console.log('write-write conflict?', sharedKeys.length > 0);
      const state = { ...initial, ...w1, ...w2 };
      console.log('on call after both commit:', state.alice + state.bob);`,
    hints: ['Both transactions decide from the same snapshot.'],
    explanation: 'Both transactions see 2 on call in the shared snapshot and each writes only its own key, so there is no write-write conflict for first-committer-wins to catch. After both commit, zero doctors are on call: write skew in four lines.',
  }),
  parsonsEx({
    slug: 'parsons-retry-loop',
    title: 'Retry on serialization failure',
    prompt: 'Arrange the lines into a retry wrapper that re-runs the whole transaction on SQLSTATE 40001 and rethrows anything else.',
    lines: [
      'async function retrySerializable(runTx, maxAttempts) {',
      '  for (let attempt = 1; ; attempt++) {',
      '    try {',
      '      return await runTx(attempt);',
      '    } catch (err) {',
      "      if (err.code !== '40001' || attempt === maxAttempts) throw err;",
      '    }',
      '  }',
      '}',
    ],
    distractors: ["      if (err.code === '40001') throw err;"],
    hints: ['The rethrow condition covers two cases: a different error, and running out of attempts.'],
    explanation: 'The try wraps the whole transaction function, so each retry starts over with fresh reads. The distractor inverts the test: it would rethrow exactly the errors that should be retried and swallow real failures.',
    skills: ['isolation-levels', 'error-handling'],
  }),
  spotEx({
    slug: 'spot-snapshot-read',
    title: 'The snapshot that is not a snapshot',
    prompt: 'In a snapshot-isolation simulator, T1 reads `price` (10), T2 commits `price = 12`, then T1 reads `price` again and gets **12**. Snapshot isolation should return 10 both times. Click the buggy line.',
    code: code`
      function read(tx, key, committed) {
        if (key in tx.writes) {
          return tx.writes[key];
        }
        return committed[key] ?? null;
      }`,
    bugLines: [5],
    hints: ['Where should a snapshot transaction read values it did not write?'],
    explanation: 'Line 5 reads the live committed state, which is READ COMMITTED behavior. A snapshot transaction must read from the copy taken at its first operation (`tx.snapshot[key]`), so concurrent commits stay invisible until it finishes.',
    skills: ['isolation-levels', 'debugging'],
  }),
  matchEx({
    slug: 'match-level-allows',
    title: 'What each level still allows',
    prompt: 'Match each isolation level (as Postgres implements it) with what it still allows, or how Postgres treats it.',
    pairs: [
      ['READ COMMITTED (Postgres default)', 'Lost updates and non-repeatable reads'],
      ['REPEATABLE READ (snapshot isolation in Postgres)', 'Write skew across different rows'],
      ['SERIALIZABLE (SSI)', 'No anomalies, but commits can fail with 40001'],
      ['READ UNCOMMITTED', 'Postgres silently runs it as read committed'],
    ],
    hints: ['Each step up removes one family of anomalies.'],
    explanation: 'Read committed sees every committed change, so read-modify-write races lose updates. Snapshot isolation freezes reads and catches write-write conflicts but not write skew. Serializable removes anomalies by aborting, which is why retry loops are mandatory. Postgres never shows dirty reads at all.',
  }),
  fillEx({
    slug: 'fill-fix-skew',
    title: 'Fixing write skew in SQL',
    prompt: 'Complete the transaction so the second doctor blocks until the first commits, and name the error code the retry loop catches if you use SERIALIZABLE instead.',
    template: "BEGIN;\nSELECT id FROM shifts WHERE on_call AND ward = 3 FOR ___;\n-- count the rows, decide, then:\nUPDATE shifts SET on_call = false WHERE id = $me;\nCOMMIT;\n-- alternative: SET TRANSACTION ISOLATION LEVEL ___ and retry on SQLSTATE ___",
    blanks: [['UPDATE', 'update'], ['SERIALIZABLE', 'serializable'], ['40001']],
    hints: ['Lock the rows you read, or let the database detect the dependency.'],
    explanation: '`FOR UPDATE` locks every row the decision depends on, so the second transaction waits and then sees the first one\'s change. SERIALIZABLE detects the read-write dependency instead and fails one transaction with SQLSTATE 40001, which the application retries.',
  }),
  fillEx({
    slug: 'fill-name-the-anomaly',
    title: 'Name the anomaly in the incident',
    mode: 'text',
    prompt: 'Each incident below happened with transactions that were working as designed. Name the anomaly (two or three words, as in the lesson table).',
    template: 'Two admins both read "seats = 10" for a plan and both save seats + 1; the plan ends at 11: ___. Two transactions each check that both meeting rooms are free and then book DIFFERENT rooms for the same team slot, which must have at most one booking: ___. A report reads the account total at the top and again at the bottom of one transaction and prints two different committed values: ___.',
    blanks: [['lost update', 'a lost update'], ['write skew'], ['non-repeatable read', 'nonrepeatable read', 'non repeatable read', 'fuzzy read']],
    hints: ['Did the two transactions write the same row or different rows?', 'An anomaly inside ONE transaction that reads twice has its own name.'],
    explanation: 'Same row, read-modify-write, one increment lost: lost update, allowed by READ COMMITTED. Different rows written after reading an overlapping set, invariant broken: write skew, which survives snapshot isolation. Two committed values seen by one transaction: non-repeatable read, prevented by snapshot isolation (Postgres REPEATABLE READ).',
    skills: ['isolation-levels'],
  }),
  outputEx({
    slug: 'output-first-committer-wins',
    title: 'Who commits under snapshot isolation?',
    code: code`
      // A tiny first-committer-wins model: each transaction reads from its snapshot and buffers writes.
      const committed = { stock: 5, holds: 0 };
      const begin = (name) => ({ name, snapshot: { ...committed }, writes: {} });
      const read = (tx, key) => (key in tx.writes ? tx.writes[key] : tx.snapshot[key]);
      const log = [];
      function commit(tx) {
        const clash = log.find((c) => c.after > tx.started && Object.keys(tx.writes).some((k) => c.keys.includes(k)));
        if (clash) return console.log(tx.name, 'aborts: write-write conflict with', clash.name);
        Object.assign(committed, tx.writes);
        log.push({ name: tx.name, after: ++clock, keys: Object.keys(tx.writes) });
        console.log(tx.name, 'commits', JSON.stringify(tx.writes));
      }
      let clock = 0;
      const t1 = { ...begin('T1'), started: clock };
      const t2 = { ...begin('T2'), started: clock };
      const t3 = { ...begin('T3'), started: clock };
      t1.writes.stock = read(t1, 'stock') - 1;
      t2.writes.stock = read(t2, 'stock') - 1;
      t3.writes.holds = read(t3, 'holds') + 1;
      commit(t1);
      commit(t2);
      commit(t3);
      console.log('final', JSON.stringify(committed));
    `,
    difficulty: 2,
    hints: ['All three snapshots are taken before anything commits.', 'A conflict needs a key written by both transactions; reading the same key is not enough here.'],
    explanation: 'T1 and T2 both read stock 5 from their snapshots and both write stock 4: under READ COMMITTED both would commit and one sale would vanish. First-committer-wins lets T1 commit and aborts T2, which must retry with a fresh snapshot (and will then write 3). T3 wrote only `holds`, a key nobody else wrote, so it commits. That is also why write skew slips through: disjoint write sets never clash.',
    skills: ['isolation-levels'],
  }),
  codeEx({
    slug: 'atomic-on-call-guard',
    title: 'Replace read-decide-write with one conditional UPDATE (real SQLite)',
    prompt: `Export \`goOffCall(db, ward, doctorId)\` for \`shifts(id INTEGER PRIMARY KEY, ward INTEGER NOT NULL, on_call INTEGER NOT NULL)\`. The rule: a ward must keep at least one doctor on call.

The first version counted the on-call doctors with a SELECT, decided in JavaScript, then ran an UPDATE: two doctors doing that at once both see 2 and both leave (write skew). Do the check and the write in ONE \`UPDATE\` statement: set \`on_call = 0\` for \`doctorId\` in \`ward\` only if that doctor is on call and the ward currently has at least 2 doctors on call (a subquery in the \`WHERE\` clause). Return \`true\` if a row changed, \`false\` otherwise. Bind every value.`,
    starter: S('goOffCall(db, ward, doctorId)'),
    solution: `export function goOffCall(db, ward, doctorId) {
  const r = db.prepare('UPDATE shifts SET on_call = 0 WHERE id = ? AND ward = ? AND on_call = 1 AND (SELECT COUNT(*) FROM shifts WHERE ward = ? AND on_call = 1) >= 2').run(doctorId, ward, ward);
  return r.changes === 1;
}`,
    tests: [
      t('a doctor may leave while another stays on call', `${has('goOffCall')} ${withSchema(SHIFTS_SQL)} assert.equal(mod.goOffCall(db, 3, 1), true); assert.deepStrictEqual(plain(db.prepare('SELECT id, on_call FROM shifts WHERE ward = 3 ORDER BY id').all()), [{ id: 1, on_call: 0 }, { id: 2, on_call: 1 }]); assert.equal(mod.goOffCall(db, 3, 2), false, 'the last doctor on call must stay'); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM shifts WHERE ward = 3 AND on_call = 1').get().n, 1);`),
      t('other wards and off-call doctors do not count', `${has('goOffCall')} ${withSchema(SHIFTS_SQL)} assert.equal(mod.goOffCall(db, 4, 3), false, 'ward 4 has only doctor 3 on call; ward 3 doctors do not count for ward 4'); assert.equal(mod.goOffCall(db, 4, 5), false, 'doctor 5 is not on call'); assert.equal(mod.goOffCall(db, 4, 1), false, 'doctor 1 works in ward 3');`),
      t('edge: a colleague leaves between your check and your write', `${has('goOffCall')} ${withSchema(SHIFTS_SQL)} let fired = false; const p0 = db.prepare.bind(db); db.prepare = (sql) => { const st = p0(sql); if (!/^\\s*UPDATE/i.test(sql)) return st; return { run: (...a) => { if (!fired) { fired = true; db.exec('UPDATE shifts SET on_call = 0 WHERE id = 2'); } return st.run(...a); }, get: (...a) => st.get(...a), all: (...a) => st.all(...a) }; }; const left = mod.goOffCall(db, 3, 1); assert.ok(fired, 'the test hooks your UPDATE: do the check inside it'); assert.equal(left, false, 'doctor 2 went off call just before your write; a count read earlier in JavaScript is stale'); assert.equal(p0('SELECT COUNT(*) AS n FROM shifts WHERE ward = 3 AND on_call = 1').get().n, 1, 'someone must still be on call');`),
      t('values are bound', `${has('goOffCall')} ${withSchema(SHIFTS_SQL)} const sqls = []; const p0 = db.prepare.bind(db); db.prepare = (sql) => { sqls.push(sql); return p0(sql); }; mod.goOffCall(db, 3, 1); assert.ok(sqls.every((s) => !/\\b[1-5]\\b/.test(s.replace(/on_call\\s*=\\s*[01]|[<>]=?\\s*[0-9]/g, ''))), 'use placeholders for the ward and doctor: ' + sqls.join(' | '));`),
    ],
    hints: ['Put the rule into the WHERE clause: `... AND (SELECT COUNT(*) FROM shifts WHERE ward = ? AND on_call = 1) >= 2`.', 'Return `run(...).changes === 1`; no separate SELECT is needed.'],
    explanation: 'The decision now happens inside the statement that writes, against the data as it is at that moment, so there is no window in which a colleague\'s change can go unseen; in SQLite the single UPDATE is also one atomic step. This is the "atomic conditional update" fix for write skew. In Postgres under READ COMMITTED, two such statements on different rows can still both pass, because each subquery reads a snapshot taken when its statement started: there you also lock the ward\'s rows (`SELECT ... FOR UPDATE`), add a constraint, or use SERIALIZABLE with retries.',
    skills: ['isolation-levels', 'db-locking'],
  }),
  plusTests(fnEx({
    slug: 'weakest-safe-level',
    title: 'The weakest Postgres level that is enough',
    prompt:
      'Export `weakestLevel(mustPrevent)`. `mustPrevent` lists the anomalies a workload must never see: any of `\'dirty read\'`, `\'non-repeatable read\'`, `\'lost update\'`, `\'write skew\'`. Return the weakest **Postgres** isolation level that prevents all of them, using the lesson\'s model of Postgres:\n\n' +
      '- `\'READ COMMITTED\'` (the default) prevents dirty reads only. Postgres never shows dirty reads, even when asked for READ UNCOMMITTED, so an empty list or only `\'dirty read\'` gives `\'READ COMMITTED\'`.\n' +
      '- `\'REPEATABLE READ\'` (snapshot isolation) also prevents non-repeatable reads and lost updates (the second writer of a row fails with a serialization error).\n' +
      '- `\'SERIALIZABLE\'` also prevents write skew.\n\n' +
      'An unknown anomaly name throws an `Error` (a typo must not silently pick a weak level).',
    fn: 'weakestLevel',
    cases: [
      { args: [['lost update']], expect: 'REPEATABLE READ' },
      { args: [['write skew', 'dirty read']], expect: 'SERIALIZABLE' },
      { args: [[]], expect: 'READ COMMITTED', label: 'edge: nothing to prevent still runs at the default' },
      { args: [['dirty read']], expect: 'READ COMMITTED', label: 'Postgres never shows dirty reads' },
      { args: [['non-repeatable read', 'lost update']], expect: 'REPEATABLE READ' },
      { args: [['lost update', 'write skew', 'non-repeatable read']], expect: 'SERIALIZABLE', label: 'the strongest requirement wins wherever it appears' },
    ],
    starter: S('weakestLevel(mustPrevent)'),
    solution: sol(weakestLevel),
    hints: ['Give each anomaly the rank of the weakest level that stops it, and take the maximum.', 'Validate every name against the four known anomalies before ranking.'],
    explanation: 'Each anomaly needs a minimum level, and the workload needs the strongest of those minimums. Lost updates are where the default surprises people: READ COMMITTED allows them, while Postgres REPEATABLE READ aborts the second writer, which then needs a retry loop just like SERIALIZABLE. Write skew is the only one here that requires SERIALIZABLE (or an explicit lock or constraint).',
    skills: ['isolation-levels'],
  }), [t('edge: an unknown anomaly name throws', has('weakestLevel') + "assert.throws(() => mod.weakestLevel(['lost updates']), Error, 'a typo must not silently pick a level'); assert.throws(() => mod.weakestLevel(['write skew', 'phantom']), Error);")]),
  codeEx({
    slug: 'serializable-run',
    title: 'Challenge: a conservative serializable checker',
    difficulty: 3,
    prompt:
      'Export `serializableRun(schedule, initial)`. This is a **conservative read/write-conflict checker, stricter than Postgres SSI**: a teaching model, not Postgres. Schedules have at most 8 ops `{ tx, op: \'r\'|\'w\'|\'commit\', key?, value? }`. Contract:\n\n' +
      '1. A transaction\'s snapshot is the committed state just before its **first** operation.\n' +
      '2. Writes are buffered. A transaction reads its own buffered writes, else its snapshot (`null` if missing). Every key it reads is remembered.\n' +
      '3. On commit, the **concurrent committed** transactions are those that committed after this transaction\'s first operation.\n' +
      '4. Abort if any concurrent committed transaction wrote a key this transaction **wrote** (first-committer-wins).\n' +
      '5. Also abort if this transaction wrote at least one key and any concurrent committed transaction wrote a key this transaction **read**. A transaction with no writes never aborts.\n' +
      '6. An aborted transaction\'s writes are discarded; otherwise they are applied to the committed state.\n\n' +
      'Return `{ state, aborted, reads }` exactly like `snapshotRun`.',
    starter: S('serializableRun(schedule, initial)'),
    solution: sol(serializableRun),
    tests: [
      t('the doctors: one aborts, the invariant holds', has('serializableRun') + `
        const doctors = ${JSON.stringify(DOCTORS)};
        const r = mod.serializableRun(doctors, { alice: 1, bob: 1 });
        assert.deepStrictEqual(r.aborted, ['T2']);
        assert.deepStrictEqual(r.state, { alice: 0, bob: 1 });
        assert.ok(r.state.alice + r.state.bob >= 1, 'at least one doctor stays on call');
        assert.deepStrictEqual(r.reads, ${JSON.stringify(serializableRun(DOCTORS, { alice: 1, bob: 1 }).reads)});`),
      t('lost update is still prevented', has('serializableRun') + `
        const lost = ${JSON.stringify(LOST)};
        assert.deepStrictEqual(mod.serializableRun(lost, { stock: 10 }), { state: { stock: 9 }, aborted: ['T2'], reads: [{ tx: 'T1', key: 'stock', value: 10 }, { tx: 'T2', key: 'stock', value: 10 }] });`),
      t('read-only transactions never abort; own writes are visible', has('serializableRun') + `
        const s = [
          { tx: 'R', op: 'r', key: 'x' },
          { tx: 'W', op: 'w', key: 'x', value: 5 },
          { tx: 'W', op: 'r', key: 'x' },
          { tx: 'W', op: 'commit' },
          { tx: 'R', op: 'r', key: 'x' },
          { tx: 'R', op: 'commit' },
        ];
        assert.deepStrictEqual(mod.serializableRun(s, { x: 1 }), { state: { x: 5 }, aborted: [], reads: [{ tx: 'R', key: 'x', value: 1 }, { tx: 'W', key: 'x', value: 5 }, { tx: 'R', key: 'x', value: 1 }] });`),
      t('serial transactions both commit; the room double-booking is caught', has('serializableRun') + `
        const serial = ${JSON.stringify(SERIAL)};
        assert.deepStrictEqual(mod.serializableRun(serial, { x: 1 }), ${JSON.stringify(serializableRun(SERIAL, { x: 1 }))});
        const rooms = ${JSON.stringify(ROOMS)};
        assert.deepStrictEqual(mod.serializableRun(rooms, { room1: null, room2: null }), ${JSON.stringify(serializableRun(ROOMS, { room1: null, room2: null }))});`),
    ],
    hints: ['Start from your `snapshotRun` and also remember the keys each transaction reads.', 'Rule 5 only applies when the committing transaction has writes.', 'Keep the commit log as `{ at, keys }` and filter it by `at > tx.start`.'],
    explanation: 'Adding the read check turns write skew into an abort: T2 read `alice`, which T1 wrote and committed after T2 started, so T2 must retry and will then see only one doctor on call. Real SSI is smarter (it aborts only when a dangerous cycle of dependencies forms), so it aborts less often than this checker, but the interview point is the same: SERIALIZABLE trades aborts for correctness, and your code must retry.',
    skills: ['isolation-levels'],
  }),
]);

// ---------- Lesson 2: locks and deadlocks ----------

const HELD = { A: 'T1', B: 'T2', C: 'T3' };
const WANTED = { T1: 'B', T2: 'A', T3: 'A', T4: 'C' };
const TXNS = { T1: { startedAt: 1, writes: 4 }, T2: { startedAt: 5, writes: 1 }, T3: { startedAt: 3, writes: 2 }, T4: { startedAt: 9, writes: 0 } };

const locks = lesson('locks-deadlocks', 'Row locks, deadlocks and contention', `
## Locks are how most CRUD apps get correctness

Isolation levels are the theory; in practice most correctness fixes are **row locks** taken on purpose:

- \`SELECT ... FOR UPDATE\` locks the rows you read until commit, so a concurrent writer waits.
- \`FOR UPDATE NOWAIT\` fails immediately instead of waiting (good for "someone else is editing this").
- \`FOR UPDATE SKIP LOCKED\` skips rows another transaction holds. It is the standard way to let many workers claim jobs from one table without blocking each other.
- \`FOR SHARE\` lets readers coexist but blocks writers.

**Deadlocks** happen when two transactions each hold a lock the other wants. Transfer A to B locks A then B; transfer B to A locks B then A. The database detects the cycle in its **wait-for graph** and aborts one transaction (the victim) with an error your code must retry. The cheap prevention is **lock ordering**: always lock rows in a fixed order, such as ascending id.

**Hot rows** (a global counter, the stock row of a flash-sale item) serialize every writer behind one lock. Fixes: split the row into N sub-counters and sum them, batch increments, or route writes through a queue. Set \`lock_timeout\` so a stuck lock fails fast instead of piling up connections.

> **How this comes up in the interview**
> - "Two workers grab the same job." Answer: \`SKIP LOCKED\` claiming, or a conditional \`UPDATE ... WHERE status = 'queued'\`.
> - "Transfers sometimes deadlock." Answer: lock in id order, keep transactions short, retry the victim.

Course 40 built job claiming with lease tokens in memory; here it is the database-lock version.

### Worked example: following the wait-for graph

Each waiting transaction waits for exactly one resource, and each resource has one holder, so the wait-for graph has at most one outgoing edge per transaction. Finding a cycle is just following pointers with a visited set:

\`\`\`js
function cycleFrom(start, held, wanted) {
  const path = [start];
  let cur = held[wanted[path[0]]];             // who holds what I want?
  while (cur !== undefined && !path.includes(cur)) {
    path.push(cur);
    cur = held[wanted[cur]];                   // follow one more edge
  }
  if (cur === undefined) return null;          // chain ends at a running tx
  return path.slice(path.indexOf(cur));        // the loop part only
}
\`\`\`

Line 3 asks who holds the resource \`start\` wants. The loop follows edges until the chain ends (someone is not waiting) or revisits a transaction. \`path.includes\` is the visited set: without it, a cycle loops forever. The last line trims the lead-in, because a transaction can be stuck *behind* a cycle without being part of it.

### Common mistakes

- Locking rows in request order (\`from\`, \`to\`) instead of a global order.
- Treating a deadlock error as a bug to log instead of a retryable outcome.
- Using plain \`FOR UPDATE\` for a job queue, so every worker waits on the first row.
- Choosing the victim randomly. Databases prefer aborting the transaction that has done the least work, so less is redone.
`, [
  quiz({
    slug: 'quiz-skip-locked',
    prompt: 'Ten workers poll a `jobs` table. With `SELECT ... WHERE status = \'queued\' ORDER BY id LIMIT 1 FOR UPDATE`, throughput is no better than one worker. What is the fix?',
    options: ['Add SKIP LOCKED so each worker takes the next unlocked row', 'Switch to READ UNCOMMITTED', 'Drop the ORDER BY clause', 'Run each worker in its own database connection with a longer statement timeout'],
    answer: 0,
    hints: ['What does worker 2 do while worker 1 holds the first row?'],
    explanation: 'Every worker targets the same first row and waits for its lock. `SKIP LOCKED` makes each one pass over rows already held and claim the next free job, which is exactly the queue semantics you want.',
  }),
  flashcard({
    slug: 'card-lock-ordering',
    front: 'What single rule prevents most deadlocks between transactions that lock several rows?',
    back: 'Acquire locks in one global order (for example ascending primary key). If every transaction locks lower ids first, no cycle of waiting can form.',
    explanation: 'A deadlock needs two transactions acquiring the same pair in opposite orders. A global order makes that impossible.',
  }),
  stepsEx({
    slug: 'worked-transfer-deadlock',
    title: 'Two transfers, one deadlock',
    prompt: 'T1 moves money from account 7 to account 3; T2 moves money from 3 to 7, at the same moment. Both lock `from` first, then `to`.',
    steps: [
      { text: 'T1 locks row 7. T2 locks row 3. Now T1 asks for row 3.',
        question: 'What happens to T1?', options: ['It waits for T2 to release row 3', 'It gets row 3 immediately, because reads never wait', 'It aborts at once'], answer: 0 },
      { text: 'T1 waits on T2. Then T2 asks for row 7, which T1 holds, so T2 waits on T1. The wait-for graph is T1 -> T2 -> T1: a cycle.',
        question: 'What does the database do?', options: ['Detects the cycle and aborts one transaction as the victim', 'Waits forever', 'Commits both in some order'], answer: 0 },
      { text: 'The deadlock detector aborts one (say T2) with a deadlock error. T1 proceeds. The application must retry T2.',
        question: 'Which change prevents the deadlock entirely?', options: ['Lock the lower account id first in every transfer', 'Lock the row with the larger amount first, then the other one', 'Use a longer lock timeout'], answer: 0 },
      { text: 'With ascending-id ordering, both transfers lock row 3 first. The second one waits on row 3 before holding anything, so no cycle can form. Keep the retry anyway: other code paths may still lock in a different order.' },
    ],
    hints: ['A cycle needs opposite acquisition orders.'],
    explanation: 'Deadlocks are a property of acquisition order, not of bad luck. Ordering locks removes the cycle; detection plus retry is the safety net when ordering is not guaranteed everywhere.',
    skills: ['db-locking'],
  }),
  fnEx({
    slug: 'wait-for-cycles',
    title: 'Find the deadlock cycles',
    prompt:
      'Export `waitForCycles(held, wanted)`. `held` maps resource to the transaction holding it; `wanted` maps a waiting transaction to the one resource it waits for. Transaction X waits for Y when `held[wanted[X]] === Y` (and Y is not X). Return every cycle in the wait-for graph exactly once, each rotated so its **smallest id** (string comparison) comes first, the list sorted by that first id. A transaction that is blocked behind a cycle but not in it is not part of the cycle. Use a visited set: inputs can contain cycles and chains.',
    fn: 'waitForCycles',
    cases: [
      [HELD, WANTED],
      [{ r1: 'c', r2: 'a', r3: 'b', r4: 'x', r5: 'y' }, { a: 'r1', b: 'r2', c: 'r3', x: 'r5', y: 'r4', z: 'r1' }],
      [{ r1: 'a' }, { b: 'r1', c: 'r9' }],
      [{}, {}],
    ].map((args) => ({ args, expect: waitForCycles(...args) })),
    starter: S('waitForCycles(held, wanted)'),
    solution: sol(waitForCycles),
    hints: ['Each transaction has at most one outgoing edge, so walk a path from each start.', 'Stop when the path ends, revisits itself (a cycle), or reaches a node already explored.', 'Rotate a found cycle so the minimum id is first.'],
    explanation: 'Because every waiter waits for one resource, the graph is a set of chains that may end in a loop. Walking each chain once with a visited set finds every loop in linear time, and canonical rotation makes the answer comparable. T4 waiting for C, held by T3 which is stuck behind the T1/T2 cycle, shows why "blocked" and "deadlocked" differ.',
    skills: ['db-locking', 'problem-solving'],
    reviewOf: ref(M, 'locks-deadlocks', 'resolve-deadlocks'),
  }),
  fnEx({
    slug: 'choose-victim',
    title: 'Pick the deadlock victim',
    prompt: 'Export `chooseVictim(cycle, txns)`. `cycle` is a list of transaction ids; `txns[id]` is `{ startedAt, writes }`. Abort the **youngest** transaction (largest `startedAt`); break ties by **fewest** writes, then by smallest id. Return the id.',
    fn: 'chooseVictim',
    cases: [
      [['T1', 'T2'], TXNS],
      [['a', 'b', 'c'], { a: { startedAt: 4, writes: 3 }, b: { startedAt: 4, writes: 1 }, c: { startedAt: 2, writes: 0 } }],
      [['q', 'p'], { p: { startedAt: 1, writes: 2 }, q: { startedAt: 1, writes: 2 } }],
    ].map((args) => ({ args, expect: chooseVictim(...args) })),
    starter: S('chooseVictim(cycle, txns)'),
    solution: sol(chooseVictim),
    hints: ['Sort a copy of the cycle with a three-level comparator and take the first.', "Compare `txns[b].startedAt - txns[a].startedAt` first (youngest first), then `txns[a].writes - txns[b].writes`, then the ids as strings."],
    explanation: 'Aborting the youngest, least-written transaction throws away the least work and avoids starving a long-running transaction that keeps losing. Real databases use similar cost heuristics; the exact rule here is this course\'s.',
    skills: ['db-locking'],
  }),
  fnEx({
    slug: 'can-deadlock',
    title: 'Can these two transactions deadlock?',
    prompt: 'Export `canDeadlock(a, b)`. `a` and `b` are the row ids each transaction locks, in acquisition order. They can deadlock if some pair `x, y` is locked by `a` with `x` before `y` and by `b` with `y` before `x`. Scan `a`\'s pairs in order (outer index i, inner index j > i) and return the first such `[x, y]`, or `null` if none.',
    fn: 'canDeadlock',
    cases: [
      [[7, 3], [3, 7]],
      [[1, 2, 3], [1, 2, 3]],
      [['inv:9', 'order:4', 'pay:2'], ['pay:2', 'inv:9']],
      [[5, 8], [9, 2]],
    ].map((args) => ({ args, expect: canDeadlock(...args) })),
    starter: S('canDeadlock(a, b)'),
    solution: sol(canDeadlock),
    hints: ['Only pairs locked by both transactions matter.', '`b.indexOf` gives b\'s acquisition position.'],
    explanation: 'Two lock sequences can deadlock exactly when they disagree on the order of some shared pair. Code review can catch this statically: if every code path sorts its lock list, no pair is ever inverted.',
    skills: ['db-locking'],
  }),
  fnEx({
    slug: 'claim-skip-locked',
    title: 'Claim jobs like SKIP LOCKED',
    prompt: 'Export `claimSkipLocked(jobs, lockedIds, n, now)`. Eligible jobs have `status === \'queued\'` and `runAt <= now`, ordered by `runAt` then `id`. Walk them in order: a job whose id is in `lockedIds` is **skipped** (another worker holds it); otherwise it is **claimed**. Stop once `n` jobs are claimed. Return `{ claimed, skipped }` as id lists in walk order.',
    fn: 'claimSkipLocked',
    cases: [
      [[{ id: 1, status: 'queued', runAt: 0 }, { id: 2, status: 'queued', runAt: 0 }, { id: 3, status: 'running', runAt: 0 }, { id: 4, status: 'queued', runAt: 5 }, { id: 5, status: 'queued', runAt: 50 }], [1], 2, 10],
      [[{ id: 9, status: 'queued', runAt: 3 }, { id: 8, status: 'queued', runAt: 3 }, { id: 7, status: 'queued', runAt: 1 }], [7, 8], 5, 3],
      [[{ id: 1, status: 'queued', runAt: 0 }], [], 0, 0],
    ].map((args) => ({ args, expect: claimSkipLocked(...args) })),
    starter: S('claimSkipLocked(jobs, lockedIds, n, now)'),
    solution: sol(claimSkipLocked),
    hints: ['Filter, sort, then loop with an early break when n are claimed.', "Keep only queued jobs with `runAt <= now`, sort by `runAt` then `id`, and in the loop push to `skipped` or `claimed`; `break` as soon as `claimed.length === n`."],
    explanation: 'This mirrors `SELECT ... WHERE status = \'queued\' AND run_at <= now ORDER BY run_at, id LIMIT n FOR UPDATE SKIP LOCKED`. Workers never wait on each other, and future jobs are invisible until due. Course 40 built the same claim semantics in memory with lease tokens.',
    skills: ['db-locking', 'background-jobs'],
  }),
  codeEx({
    slug: 'transfer-ordered',
    title: 'Ordered transfer on real SQLite',
    prompt:
      'Export `transferOrdered(db, from, to, cents)` for a real node:sqlite database with `accounts(id INTEGER PRIMARY KEY, balance INTEGER NOT NULL CHECK (balance >= 0))`.\n\n' +
      '- Prepare `UPDATE accounts SET balance = balance + ? WHERE id = ?` and call `.run(delta, id)` once per account, with the **id as the last argument** (the tests wrap `db` and record that id to check your order).\n' +
      '- Update the two accounts in **ascending id order** regardless of direction (debit `-cents` on `from`, credit `+cents` on `to`).\n' +
      '- Run both updates inside `BEGIN`/`COMMIT`. If an update changes no row, throw `Error(\'unknown account <id>\')`. On any error, `ROLLBACK` and rethrow, so a CHECK failure leaves both balances unchanged.\n\n' +
      'SQLite serializes writers, so it cannot show the deadlock itself; the recorded order is how this drill proves you would not cause one in Postgres or MySQL.',
    starter: S('transferOrdered(db, from, to, cents)'),
    solution: sol(transferOrdered),
    tests: [
      t('updates rows in ascending id order', withSchema('CREATE TABLE accounts(id INTEGER PRIMARY KEY, balance INTEGER NOT NULL CHECK (balance >= 0)); INSERT INTO accounts VALUES (1, 100), (2, 50), (3, 0);') + has('transferOrdered') + `
        const rec = [];
        const wdb = { exec: (s) => db.exec(s), prepare: (sql) => { const st = db.prepare(sql); return { run: (...a) => { if (/^\\s*UPDATE/i.test(sql)) rec.push(a[a.length - 1]); return st.run(...a); }, get: (...a) => st.get(...a), all: (...a) => st.all(...a) }; } };
        mod.transferOrdered(wdb, 2, 1, 30);
        assert.deepStrictEqual(rec, [1, 2], 'lower id first even when it is the credit side');
        mod.transferOrdered(wdb, 1, 3, 25);
        assert.deepStrictEqual(rec, [1, 2, 1, 3]);
        assert.deepStrictEqual(plain(db.prepare('SELECT id, balance FROM accounts ORDER BY id').all()), [{ id: 1, balance: 105 }, { id: 2, balance: 20 }, { id: 3, balance: 25 }]);`),
      t('the CHECK constraint rejects an overdraft and rolls back', withSchema('CREATE TABLE accounts(id INTEGER PRIMARY KEY, balance INTEGER NOT NULL CHECK (balance >= 0)); INSERT INTO accounts VALUES (1, 100), (3, 5);') + has('transferOrdered') + `
        assert.throws(() => mod.transferOrdered(db, 3, 1, 10), /CHECK|constraint/i);
        assert.deepStrictEqual(plain(db.prepare('SELECT id, balance FROM accounts ORDER BY id').all()), [{ id: 1, balance: 100 }, { id: 3, balance: 5 }], 'the credit to account 1 was rolled back');
        ` + USABLE + `
        mod.transferOrdered(db, 3, 1, 5);
        assert.equal(db.prepare('SELECT balance FROM accounts WHERE id = 1').get().balance, 105);`),
      t('unknown accounts throw and roll back', withSchema('CREATE TABLE accounts(id INTEGER PRIMARY KEY, balance INTEGER NOT NULL CHECK (balance >= 0)); INSERT INTO accounts VALUES (4, 40);') + has('transferOrdered') + `
        assert.throws(() => mod.transferOrdered(db, 4, 9, 10), /unknown account 9/);
        assert.equal(db.prepare('SELECT balance FROM accounts WHERE id = 4').get().balance, 40);
        ` + USABLE),
    ],
    hints: ['Build `[[from, -cents], [to, cents]]` and sort it by id.', 'Check `.changes` on each run result.', 'Wrap both updates in one try/catch with ROLLBACK in the catch.'],
    explanation: 'Sorting the two updates by id gives every transfer the same lock order, so A-to-B and B-to-A can no longer deadlock. The CHECK constraint is the invariant\'s last line of defense: even a buggy caller cannot drive a balance negative, and the transaction makes the credit and debit succeed or fail together.',
    skills: ['db-locking', 'sql-transactions'],
  }),
  outputEx({
    slug: 'output-wait-for',
    title: 'Blocked behind a cycle',
    code: code`
      const held = { A: 'T1', B: 'T2' };
      const wanted = { T1: 'B', T2: 'A', T3: 'A' };
      for (const tx of Object.keys(wanted)) console.log(tx, 'waits for', held[wanted[tx]]);
      const path = ['T3'];
      let cur = held[wanted['T3']];
      while (!path.includes(cur)) {
        path.push(cur);
        cur = held[wanted[cur]];
      }
      console.log('path:', path.join(' -> '), '| loops back to', cur);
      console.log('cycle:', path.slice(path.indexOf(cur)).join(' -> '));`,
    hints: ['T3 waits for A, which T1 holds.'],
    explanation: 'T1 and T2 wait for each other: that is the deadlock. T3 waits for resource A held by T1, so it is blocked behind the cycle without being in it. Aborting T3 would not help; aborting T1 or T2 unblocks everyone.',
  }),
  parsonsEx({
    slug: 'parsons-cycle-from',
    title: 'Follow the wait-for chain',
    prompt: 'Arrange the lines into `cycleFrom(start, held, wanted)`, which returns the cycle reachable from `start` or `null` if the chain ends.',
    lines: [
      'function cycleFrom(start, held, wanted) {',
      '  const path = [start];',
      '  let cur = held[wanted[path[0]]];',
      '  while (cur !== undefined && !path.includes(cur)) {',
      '    path.push(cur);',
      '    cur = held[wanted[cur]];',
      '  }',
      '  if (cur === undefined) return null;',
      '  return path.slice(path.indexOf(cur));',
      '}',
    ],
    distractors: ['  while (cur !== undefined) {'],
    hints: ['The loop must stop on a revisit, not only at the end of a chain.'],
    explanation: 'The path doubles as the visited set, so the loop stops when it revisits a transaction. The distractor drops that check and loops forever on any cycle, which is exactly the case the function exists to find.',
    skills: ['db-locking', 'problem-solving'],
  }),
  spotEx({
    slug: 'spot-transfer-order',
    title: 'Transfers that deadlock in production',
    prompt: 'Under load, simultaneous transfers 7 -> 3 and 3 -> 7 regularly fail with "deadlock detected". Click the line that causes it.',
    code: code`
      function transfer(db, from, to, cents) {
        const ids = [from, to];
        db.exec('BEGIN');
        for (const id of ids) {
          db.prepare('SELECT id FROM accounts WHERE id = ? FOR UPDATE').get(id);
        }
        debit(db, from, cents);
        credit(db, to, cents);
        db.exec('COMMIT');
      }`,
    bugLines: [2],
    hints: ['In what order do the two transfers lock rows 3 and 7?'],
    explanation: 'Line 2 locks in request order, so the two transfers acquire the same pair in opposite orders. Sorting the ids (`[from, to].sort((a, b) => a - b)`) gives every transfer one global lock order and removes the cycle. The deadlock surfaces on line 5, but it is caused on line 2.',
    skills: ['db-locking', 'debugging'],
  }),
  matchEx({
    slug: 'match-lock-modes',
    title: 'Lock clauses and when to use them',
    prompt: 'Match each lock clause or setting with the behavior it gives you.',
    pairs: [
      ['`FOR UPDATE`', 'Concurrent writers wait until you commit'],
      ['`FOR UPDATE NOWAIT`', 'Fail at once if the row is already locked'],
      ['`FOR UPDATE SKIP LOCKED`', 'Pass over held rows; ideal for job claiming'],
      ['`FOR SHARE`', 'Other readers allowed, writers blocked'],
      ['`lock_timeout`', 'Give up waiting after a bounded time'],
    ],
    hints: ['Think about what the second transaction experiences.'],
    explanation: 'Each clause chooses what a conflicting transaction experiences: wait, fail fast, skip, or share. A timeout bounds the damage when a lock holder is stuck, so connections do not pile up behind it.',
  }),
  codeEx({
    slug: 'resolve-deadlocks',
    title: 'Challenge: resolve every deadlock',
    difficulty: 3,
    prompt:
      'Export `resolveDeadlocks(held, wanted, txns)`, composing a wait-for cycle finder and a victim chooser (write them as helpers in your file). Inputs as in `waitForCycles` and `chooseVictim`; at most 8 transactions. Do not mutate the inputs. Loop:\n\n' +
      '1. Find the wait-for cycles (canonical: each rotated so its smallest id is first, sorted by first id). If there are none, stop.\n' +
      '2. Take the **first** cycle and choose its victim: youngest (largest `startedAt`), then fewest `writes`, then smallest id. Append it to `victims`.\n' +
      '3. Abort the victim: remove it from `wanted`, then for each resource it held (in ascending resource name order): if any transaction waits for that resource, grant it to the waiter that **started earliest** (ties by smallest id), which then holds it and stops waiting; otherwise the resource becomes free (remove it from `held`).\n' +
      '4. Repeat from step 1.\n\n' +
      'Return `{ victims, held, wanted }` with the final maps.',
    starter: S('resolveDeadlocks(held, wanted, txns)'),
    solution: sol(resolveDeadlocks, waitForCycles, chooseVictim),
    tests: [
      t('one cycle, a waiter behind it is granted', has('resolveDeadlocks') + `
        const held = ${JSON.stringify(HELD)};
        const wanted = ${JSON.stringify(WANTED)};
        const txns = ${JSON.stringify(TXNS)};
        const r = mod.resolveDeadlocks(held, wanted, txns);
        assert.deepStrictEqual(r, ${JSON.stringify(resolveDeadlocks(HELD, WANTED, TXNS))});
        assert.deepStrictEqual(r.victims, ['T2']);
        assert.deepStrictEqual(held, ${JSON.stringify(HELD)}, 'inputs are not mutated');`),
      t('two independent cycles', has('resolveDeadlocks') + `
        const held = { r1: 'a', r2: 'b', r3: 'x', r4: 'y' };
        const wanted = { a: 'r2', b: 'r1', x: 'r4', y: 'r3' };
        const txns = { a: { startedAt: 1, writes: 1 }, b: { startedAt: 2, writes: 1 }, x: { startedAt: 7, writes: 5 }, y: { startedAt: 7, writes: 2 } };
        assert.deepStrictEqual(mod.resolveDeadlocks(held, wanted, txns), { victims: ['b', 'y'], held: { r1: 'a', r2: 'a', r3: 'x', r4: 'x' }, wanted: {} });`),
      t('a three-way cycle and a resource freed with no waiter', has('resolveDeadlocks') + `
        const held = { p: 'T1', q: 'T2', s: 'T3', z: 'T3' };
        const wanted = { T1: 'q', T2: 's', T3: 'p' };
        const txns = { T1: { startedAt: 1, writes: 0 }, T2: { startedAt: 2, writes: 0 }, T3: { startedAt: 3, writes: 9 } };
        assert.deepStrictEqual(mod.resolveDeadlocks(held, wanted, txns), ${JSON.stringify(resolveDeadlocks({ p: 'T1', q: 'T2', s: 'T3', z: 'T3' }, { T1: 'q', T2: 's', T3: 'p' }, { T1: { startedAt: 1, writes: 0 }, T2: { startedAt: 2, writes: 0 }, T3: { startedAt: 3, writes: 9 } }))});`),
      t('no deadlock means no victims', has('resolveDeadlocks') + `
        assert.deepStrictEqual(mod.resolveDeadlocks({ a: 'T1' }, { T2: 'a' }, { T1: { startedAt: 1, writes: 0 }, T2: { startedAt: 2, writes: 0 } }), { victims: [], held: { a: 'T1' }, wanted: { T2: 'a' } });`),
    ],
    hints: ['Work on copies of `held` and `wanted`.', 'Each abort removes one waiter, so the loop always terminates.', 'Granting a freed resource can create a new chain, which is why you recompute cycles each round.'],
    explanation: 'This is what a database deadlock detector does between your queries: find the cycle, abort the cheapest member, and hand its locks to whoever was waiting. In the first case aborting T2 (youngest) releases B to T1; T3 still waits for A behind T1, which is a normal wait, not a deadlock. The application-side lesson is the same as before: the victim gets an error and must retry.',
    skills: ['db-locking'],
  }),
]);

export default module_(M, 'Isolation & Locking', [anomalies, locks]);
