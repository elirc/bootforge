import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, SA, sol, rubric, DB } from './_dd.mjs';

const M = 'event-sourcing-workflows';

// ---------- build-time references (also shipped as solutions) ----------

function foldAccount(events) {
  let state = { status: 'none', balance: 0, version: 0 };
  for (const e of events) {
    if (e.version !== state.version + 1) throw new Error('version gap: expected ' + (state.version + 1) + ', got ' + e.version);
    if (e.type === 'Opened') state = { ...state, status: 'open' };
    else if (e.type === 'Deposited') state = { ...state, balance: state.balance + e.amount };
    else if (e.type === 'Withdrawn') state = { ...state, balance: state.balance - e.amount };
    else if (e.type === 'Closed') state = { ...state, status: 'closed' };
    state = { ...state, version: e.version };
  }
  return state;
}

function appendEvents(stream, expectedVersion, events) {
  const actual = stream.events.length;
  if (actual !== expectedVersion) throw new Error('version conflict: expected ' + expectedVersion + ', actual ' + actual);
  const stamped = events.map((e, i) => ({ ...e, version: actual + i + 1 }));
  return { ...stream, events: [...stream.events, ...stamped] };
}

function project(events, checkpoint, model) {
  const balances = { ...model.balances };
  let last = checkpoint;
  for (const e of events) {
    if (e.pos <= last) continue;
    if (e.type === 'Opened') balances[e.account] = balances[e.account] ?? 0;
    else if (e.type === 'Deposited') balances[e.account] = (balances[e.account] ?? 0) + e.amount;
    else if (e.type === 'Withdrawn') balances[e.account] = (balances[e.account] ?? 0) - e.amount;
    last = e.pos;
  }
  return { model: { ...model, balances }, checkpoint: last };
}

function projectionLag(head, checkpoints, maxLag) {
  return Object.entries(checkpoints)
    .map(([name, pos]) => ({ name, lag: head - pos, alert: head - pos > maxLag }))
    .sort((a, b) => b.lag - a.lag || (a.name < b.name ? -1 : 1));
}

function upcast(event) {
  let e = { ...event };
  if (e.schema === 1) {
    const { amount, ...rest } = e;
    e = { ...rest, schema: 2, amountCents: Math.round(amount * 100), currency: 'USD' };
  }
  if (e.schema === 2) {
    const { account, ...rest } = e;
    e = { ...rest, schema: 3, accountId: account };
  }
  if (e.schema !== 3) throw new Error('unknown schema ' + e.schema);
  return e;
}

function createEventStore(db, { snapshotEvery, fold, initial }) {
  db.exec('CREATE TABLE IF NOT EXISTS events (stream_id TEXT NOT NULL, version INTEGER NOT NULL, type TEXT NOT NULL, data TEXT NOT NULL, UNIQUE (stream_id, version))');
  db.exec('CREATE TABLE IF NOT EXISTS snapshots (stream_id TEXT PRIMARY KEY, version INTEGER NOT NULL, state TEXT NOT NULL)');
  const insert = db.prepare('INSERT INTO events (stream_id, version, type, data) VALUES (?, ?, ?, ?)');
  const current = (id) => db.prepare('SELECT COALESCE(MAX(version), 0) AS v FROM events WHERE stream_id = ?').get(id).v;
  const readAfter = (id, after) => db
    .prepare('SELECT version, type, data FROM events WHERE stream_id = ? AND version > ? ORDER BY version')
    .all(id, after)
    .map((r) => ({ ...JSON.parse(r.data), type: r.type, version: r.version }));
  function load(id) {
    const snap = db.prepare('SELECT version, state FROM snapshots WHERE stream_id = ?').get(id);
    const baseState = snap ? JSON.parse(snap.state) : initial;
    const baseVersion = snap ? snap.version : 0;
    const tail = readAfter(id, baseVersion);
    return { state: tail.reduce(fold, baseState), version: baseVersion + tail.length, fromSnapshot: Boolean(snap), replayed: tail.length };
  }
  function append(id, expectedVersion, events) {
    db.exec('BEGIN');
    try {
      const actual = current(id);
      if (actual !== expectedVersion) throw new Error('version conflict: expected ' + expectedVersion + ', actual ' + actual);
      events.forEach((e, i) => {
        const { type, ...data } = e;
        insert.run(id, expectedVersion + i + 1, type, JSON.stringify(data));
      });
      const newVersion = expectedVersion + events.length;
      if (Math.floor(newVersion / snapshotEvery) > Math.floor(expectedVersion / snapshotEvery)) {
        const { state } = load(id);
        db.prepare('INSERT INTO snapshots (stream_id, version, state) VALUES (?, ?, ?) ON CONFLICT (stream_id) DO UPDATE SET version = excluded.version, state = excluded.state')
          .run(id, newVersion, JSON.stringify(state));
      }
      db.exec('COMMIT');
      return newVersion;
    } catch (err) {
      db.exec('ROLLBACK');
      if (/UNIQUE/i.test(String(err.message))) throw new Error('version conflict: ' + err.message);
      throw err;
    }
  }
  return { append, load };
}

function createTimerStore(db) {
  db.exec("CREATE TABLE IF NOT EXISTS timers (id TEXT PRIMARY KEY, due_at INTEGER NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending')");
  return {
    schedule(id, dueAt, payload) {
      return db.prepare('INSERT OR IGNORE INTO timers (id, due_at, payload) VALUES (?, ?, ?)').run(id, dueAt, JSON.stringify(payload)).changes === 1;
    },
    cancel(id) {
      return db.prepare("UPDATE timers SET status = 'cancelled' WHERE id = ? AND status = 'pending'").run(id).changes === 1;
    },
    claimDue(now) {
      db.exec('BEGIN');
      try {
        const rows = db.prepare("SELECT id, payload FROM timers WHERE status = 'pending' AND due_at <= ? ORDER BY due_at, id").all(now);
        const mark = db.prepare("UPDATE timers SET status = 'fired' WHERE id = ? AND status = 'pending'");
        for (const r of rows) mark.run(r.id);
        db.exec('COMMIT');
        return rows.map((r) => ({ id: r.id, payload: JSON.parse(r.payload) }));
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
  };
}

function fireDue(timers, now) {
  const pending = timers.filter((x) => x.status === 'pending');
  const fire = pending.filter((x) => x.dueAt <= now).sort((a, b) => a.dueAt - b.dueAt || (a.id < b.id ? -1 : 1)).map((x) => x.id);
  const future = pending.filter((x) => x.dueAt > now).map((x) => x.dueAt);
  return { fire, nextWakeAt: future.length ? Math.min(...future) : null };
}

function orderProcess(state, event) {
  const to = (status, commands) => ({ state: { ...state, status }, commands });
  if (state.status === 'awaiting-payment' && event.type === 'paid') return to('paid', ['cancel-timer', 'ship']);
  if (state.status === 'awaiting-payment' && event.type === 'timeout') return to('cancelled', ['release-stock', 'notify-cancelled']);
  if (state.status === 'cancelled' && event.type === 'paid') return to('refunding', ['refund']);
  if (state.status === 'refunding' && event.type === 'refunded') return to('refunded', ['notify-refunded']);
  return { state, commands: [] };
}

function nondeterminismCheck(history, commands) {
  const n = Math.min(history.length, commands.length);
  for (let i = 0; i < n; i++) if (history[i].name !== commands[i].name) return i;
  if (commands.length < history.length) return commands.length;
  return -1;
}

function runOrderProcess(events, timeoutMs) {
  const orders = {};
  const timers = [];
  const log = [];
  const deliver = (at, orderId, event) => {
    const r = orderProcess(orders[orderId], event);
    orders[orderId] = r.state;
    if (r.commands.includes('cancel-timer')) for (const tm of timers) if (tm.orderId === orderId) tm.cancelled = true;
    if (r.commands.length) log.push({ at, orderId, commands: r.commands });
  };
  const fireBefore = (limit, inclusive) => {
    for (;;) {
      const due = timers
        .filter((tm) => !tm.fired && !tm.cancelled && (inclusive ? tm.dueAt <= limit : tm.dueAt < limit))
        .sort((a, b) => a.dueAt - b.dueAt || (a.orderId < b.orderId ? -1 : 1))[0];
      if (!due) return;
      due.fired = true;
      deliver(due.dueAt, due.orderId, { type: 'timeout' });
    }
  };
  for (const e of events) {
    fireBefore(e.at, false);
    if (e.type === 'created') {
      orders[e.orderId] = { orderId: e.orderId, status: 'awaiting-payment' };
      timers.push({ orderId: e.orderId, dueAt: e.at + timeoutMs, fired: false, cancelled: false });
    } else {
      deliver(e.at, e.orderId, { type: e.type });
    }
  }
  fireBefore(Infinity, true);
  const statuses = Object.fromEntries(Object.keys(orders).sort().map((id) => [id, orders[id].status]));
  return { statuses, log };
}

async function runWorkflow(workflowFn, history, activities) {
  let step = 0;
  const ctx = {
    async activity(name, input) {
      const i = step++;
      if (i < history.length) {
        const rec = history[i];
        if (rec.name !== name || JSON.stringify(rec.input) !== JSON.stringify(input)) {
          throw new Error('nondeterminism at step ' + i + ': history has ' + rec.name + ', code asked for ' + name);
        }
        return rec.result;
      }
      const result = await activities[name](input);
      history.push({ name, input, result });
      return result;
    },
  };
  const result = await workflowFn(ctx);
  if (step < history.length) throw new Error('nondeterminism: history has ' + history.length + ' steps, the code ran ' + step);
  return { result, history };
}

// ---------- data ----------
const ACCOUNT_EVENTS = [
  { version: 1, type: 'Opened' },
  { version: 2, type: 'Deposited', amount: 100 },
  { version: 3, type: 'Withdrawn', amount: 30 },
  { version: 4, type: 'Deposited', amount: 5 },
];
const GLOBAL_EVENTS = [
  { pos: 40, type: 'Opened', account: 'A' },
  { pos: 41, type: 'Deposited', account: 'A', amount: 50 },
  { pos: 42, type: 'Opened', account: 'B' },
  { pos: 43, type: 'Withdrawn', account: 'A', amount: 20 },
  { pos: 44, type: 'Deposited', account: 'B', amount: 7 },
];
const ORDER_EVENTS = [
  { at: 0, type: 'created', orderId: 'o1' },
  { at: 100, type: 'created', orderId: 'o2' },
  { at: 300, type: 'paid', orderId: 'o1' },
  { at: 1000, type: 'created', orderId: 'o3' },
  { at: 1250, type: 'paid', orderId: 'o2' },
  { at: 1300, type: 'refunded', orderId: 'o2' },
  { at: 1900, type: 'paid', orderId: 'o3' },
];
const FOLD_SRC = "const fold = (s, e) => e.type === 'Deposited' ? { ...s, balance: s.balance + e.amount } : e.type === 'Withdrawn' ? { ...s, balance: s.balance - e.amount } : e.type === 'Opened' ? { ...s, open: true } : s;";
const WF_SRC = `
  const calls = {};
  const make = (failShipOnce) => {
    let shipFailed = false;
    return {
      reserve: async (sku) => { calls.reserve = (calls.reserve ?? 0) + 1; return 'res-' + sku; },
      charge: async (cents) => { calls.charge = (calls.charge ?? 0) + 1; return 'ch-' + cents; },
      ship: async (ref) => { calls.ship = (calls.ship ?? 0) + 1; if (failShipOnce && !shipFailed) { shipFailed = true; throw new Error('carrier down'); } return 'sh-' + ref; },
    };
  };
  const wf = async (ctx) => {
    const r = await ctx.activity('reserve', 'mug');
    const c = await ctx.activity('charge', 1200);
    const s = await ctx.activity('ship', r);
    return [r, c, s].join('|');
  };
`;

// ---------- Lesson 1: event sourcing and CQRS ----------

const sourcing = lesson('event-sourcing-cqrs', 'Event sourcing and CQRS, and when not to', `
## Events as the source of truth

In an **event-sourced** system you do not store the current row; you store every fact that happened (\`Opened\`, \`Deposited\`, \`Withdrawn\`) in an append-only **event store**, and current state is a **fold** over those events. Courses 26 and 40 used \`replay-events\` to rebuild an order's state machine, and course 32 replayed order history; here the log *is* the database.

Three mechanics make it work:

1. **Optimistic append.** A command loads the stream (version 7), decides, and appends with \`expectedVersion: 7\`. If someone else appended first, the append fails with a version conflict and the command retries. A \`UNIQUE (stream_id, version)\` constraint enforces it even under races.
2. **Snapshots.** Folding 50,000 events per load is slow, so store the folded state every N events and replay only the tail.
3. **Upcasting.** Old events never change (they are history), so readers convert old schema versions to the current one as they load them.

**CQRS** separates the write model (streams and commands) from **read models** (projections) built by consuming the events. Projections keep a **checkpoint** (the last event position applied), apply idempotently, can be rebuilt from zero, and lag behind the write side. The UI must cope: return the new version from the command and either wait until the projection's checkpoint reaches it or show the change optimistically.

**When not to:** plain CRUD with no need for history, small teams, and anything where a SQL audit table or a view would do. Event sourcing adds schema evolution of events forever, eventual consistency in every screen, and a hard problem with personal data: you cannot delete history, so you encrypt per-subject and destroy the key (course 58 covers crypto-shredding).

> **How this comes up in the interview**
> - "Would you event-source this?" Usually "no, here is the audit table", or "yes, only the ledger", with reasons.
> - "The user saves and the list does not show it yet." Projection lag; return the version and wait or show it optimistically.

### Worked example: optimistic append

\`\`\`js
function appendEvents(stream, expectedVersion, events) {
  const actual = stream.events.length;                                   // current version
  if (actual !== expectedVersion) throw new Error('version conflict');   // someone else appended
  const stamped = events.map((e, i) => ({ ...e, version: actual + i + 1 }));
  return { ...stream, events: [...stream.events, ...stamped] };          // new stream, old untouched
}
\`\`\`

The caller says which version its decision was based on. If the stream moved, the decision may be invalid (two withdrawals both checked the same balance), so the append is refused and the command reloads and decides again. Each new event gets the next version, and nothing is mutated. In the challenge the same rule runs on **real SQLite**, where the UNIQUE constraint is the final guard.

### Common mistakes

- Event-sourcing a whole CRUD app because it sounds senior.
- Editing or deleting old events to fix a bug, instead of appending a correcting event.
- Projections that are not idempotent, so a restart from a checkpoint double-counts.
- Forgetting that every screen reading a projection is eventually consistent.
`, [
  quiz({
    slug: 'quiz-when-not-es',
    prompt: 'Which of these is the weakest fit for event sourcing?',
    options: [
      'An internal admin screen for editing office addresses',
      'A ledger where every balance change must be auditable and replayable',
      'An order workflow whose full history drives support and analytics',
      'A system that must answer "what did this account look like last Tuesday?"',
    ],
    answer: 0,
    hints: ['Which one gains nothing from keeping every past state?'],
    explanation: 'Address edits are plain CRUD: nobody asks for their history, and an `updated_at` or a small audit table covers any need. The others get real value from an immutable, replayable log of facts.',
  }),
  flashcard({
    slug: 'card-expected-version',
    front: 'What is `expectedVersion` on an event-store append?',
    back: 'The stream version the command\'s decision was based on. The append succeeds only if the stream is still at that version; otherwise it fails with a conflict and the command reloads and retries. It is optimistic concurrency per stream.',
    explanation: 'Backed by a UNIQUE (stream_id, version) constraint, two concurrent appends can never both write version 8.',
  }),
  stepsEx({
    slug: 'worked-read-after-write',
    title: 'The projection is behind',
    prompt: 'A user renames a project. The command appends `ProjectRenamed` at global position 9,001. The project list is a projection whose checkpoint is 8,990.',
    steps: [
      { text: 'The command succeeds and returns `{ version: 4, position: 9001 }`. The list projection has not processed 9,001 yet.',
        question: 'If the UI immediately re-fetches the list, what does the user see?', options: ['The old name: the projection is 11 events behind', 'The new name', 'An error'], answer: 0 },
      { text: 'The list still shows the old name. That looks like a lost write to the user, even though nothing was lost.',
        question: 'Which fix keeps the projection asynchronous?', options: ['Return the position and have the read wait until the checkpoint is at least 9,001 (with a timeout)', 'Make the projection update inside the command transaction, so every read model is always current for every user', 'Tell users to refresh again'], answer: 0 },
      { text: 'The read endpoint accepts `minPosition=9001` and waits briefly (or polls) until the projection checkpoint reaches it. Alternatively the client shows the new name optimistically, since it already knows it.',
        question: 'What should you monitor?', options: ['Projection lag: head position minus each checkpoint', 'Number of event types', 'Size of the snapshots table on disk, measured in gigabytes'], answer: 0 },
      { text: 'Alert on projection lag per projection; a stuck projection silently serves old data. This is the same read-your-writes idea as LSN tokens with replicas (M3), applied to read models.' },
    ],
    hints: ['Compare the event position with the checkpoint.'],
    explanation: 'CQRS read models are replicas by another name. The fix is the same family as session guarantees: carry a position from the write and wait for the read side to reach it, or render optimistically.',
    skills: ['event-sourcing', 'consistency'],
  }),
  codeEx({
    slug: 'fold-account',
    title: 'Fold an account stream',
    prompt: 'Export `foldAccount(events)`. Start from `{ status: \'none\', balance: 0, version: 0 }`. Events are `{ version, type, amount? }` with types `Opened` (status `\'open\'`), `Deposited` (+amount), `Withdrawn` (-amount), `Closed` (status `\'closed\'`); other types change nothing but the version. Each event must have version = current version + 1, else throw `Error(\'version gap: expected X, got Y\')`. Return the final state with `version` set to the last event\'s version.',
    starter: S('foldAccount(events)'),
    solution: sol(foldAccount),
    tests: [
      t('folds deposits and withdrawals', has('foldAccount') + `
        const events = ${JSON.stringify(ACCOUNT_EVENTS)};
        assert.deepStrictEqual(mod.foldAccount(events), { status: 'open', balance: 75, version: 4 });
        assert.deepStrictEqual(mod.foldAccount([]), { status: 'none', balance: 0, version: 0 });
        assert.deepStrictEqual(mod.foldAccount([...events, { version: 5, type: 'Closed' }, { version: 6, type: 'NoteAdded' }]), { status: 'closed', balance: 75, version: 6 });`),
      t('a gap in the stream is an error', has('foldAccount') + `
        assert.throws(() => mod.foldAccount([{ version: 1, type: 'Opened' }, { version: 3, type: 'Deposited', amount: 1 }]), /version gap: expected 2, got 3/);`),
      { name: "empty streams, other event types, and the first version", code: "assert.equal(typeof mod.foldAccount, 'function', 'export a function named foldAccount');\nassert.deepStrictEqual(mod.foldAccount([]), { status: 'none', balance: 0, version: 0 });\nassert.deepStrictEqual(mod.foldAccount([{ version: 1, type: 'Opened' }, { version: 2, type: 'Renamed', amount: 99 }, { version: 3, type: 'Deposited', amount: 10 }, { version: 4, type: 'Closed' }]), { status: 'closed', balance: 10, version: 4 });\nassert.throws(() => mod.foldAccount([{ version: 2, type: 'Opened' }]), { message: 'version gap: expected 1, got 2' });" },
    ],
    hints: ['Loop with a running state; check the version before applying.', "Before applying an event, throw `new Error('version gap: expected ' + (state.version + 1) + ', got ' + e.version)` if the versions do not line up; unknown types only update `version`."],
    explanation: 'State is a pure function of the events, so any past state can be rebuilt by folding a prefix. The gap check catches a corrupted or partially loaded stream instead of silently computing a wrong balance. Courses 26 and 40 folded order events the same way; the difference here is that the fold is the only way to read the data.',
    skills: ['event-sourcing', 'reducers'],
  }),
  codeEx({
    slug: 'append-events',
    title: 'Optimistic append',
    prompt: 'Export `appendEvents(stream, expectedVersion, events)`. `stream` is `{ id, events }` where the current version is `events.length`. If `expectedVersion` differs, throw `Error(\'version conflict: expected X, actual Y\')`. Otherwise return a **new** stream with the events appended, each given `version` = previous version + 1. Never mutate the input.',
    starter: S('appendEvents(stream, expectedVersion, events)'),
    solution: sol(appendEvents),
    tests: [
      t('appends with sequential versions', has('appendEvents') + `
        const s0 = { id: 'acct-1', events: [{ type: 'Opened', version: 1 }] };
        const s1 = mod.appendEvents(s0, 1, [{ type: 'Deposited', amount: 10 }, { type: 'Deposited', amount: 5 }]);
        assert.deepStrictEqual(s1, { id: 'acct-1', events: [{ type: 'Opened', version: 1 }, { type: 'Deposited', amount: 10, version: 2 }, { type: 'Deposited', amount: 5, version: 3 }] });
        assert.equal(s0.events.length, 1, 'the input stream is unchanged');`),
      t('a stale expectedVersion is a conflict', has('appendEvents') + `
        const s = { id: 'a', events: [{ type: 'Opened', version: 1 }, { type: 'Deposited', amount: 3, version: 2 }] };
        assert.throws(() => mod.appendEvents(s, 1, [{ type: 'Withdrawn', amount: 3 }]), /version conflict: expected 1, actual 2/);
        assert.equal(mod.appendEvents({ id: 'new', events: [] }, 0, [{ type: 'Opened' }]).events[0].version, 1);`),
      { name: "frozen inputs and an empty stream", code: "assert.equal(typeof mod.appendEvents, 'function', 'export a function named appendEvents');\nconst stream = Object.freeze({ id: 's1', events: Object.freeze([]) });\nconst events = Object.freeze([Object.freeze({ type: 'Opened' }), Object.freeze({ type: 'Deposited', amount: 5 })]);\nconst out = mod.appendEvents(stream, 0, events);\nassert.deepStrictEqual(out, { id: 's1', events: [{ type: 'Opened', version: 1 }, { type: 'Deposited', amount: 5, version: 2 }] });\nassert.equal(stream.events.length, 0);\nassert.throws(() => mod.appendEvents(out, 1, [{ type: 'X' }]), { message: 'version conflict: expected 1, actual 2' });" },
    ],
    hints: ['Spread both the stream and the events array.', "Throw when `expectedVersion !== stream.events.length`; otherwise return `{ ...stream, events: [...stream.events, ...events.map((e, i) => ({ ...e, version: actual + i + 1 }))] }`."],
    explanation: 'Two withdrawals that both loaded version 2 and checked the balance cannot both append version 3: the second gets a conflict, reloads, and sees the first withdrawal. That is optimistic concurrency at the aggregate level, with no locks held while the command thinks.',
    skills: ['event-sourcing', 'immutability'],
    reviewOf: ref(M, 'event-sourcing-cqrs', 'create-event-store'),
  }),
  fnEx({
    slug: 'project-balances',
    title: 'An idempotent projection',
    prompt: 'Export `project(events, checkpoint, model)`. `events` carry a global `pos` (ascending) and `{ type, account, amount? }`; `model` is `{ balances, ... }`. Skip events with `pos <= checkpoint`. Apply the rest: `Opened` sets the account\'s balance to its current value or 0, `Deposited` adds, `Withdrawn` subtracts. Return `{ model, checkpoint }` with a **new** model (other model fields kept) and the last applied position (unchanged if nothing applied).',
    fn: 'project',
    cases: [
      [GLOBAL_EVENTS, 0, { balances: {} }],
      [GLOBAL_EVENTS, 42, { balances: { A: 50, B: 0 }, name: 'balances-v1' }],
      [GLOBAL_EVENTS, 44, { balances: { A: 30, B: 7 } }],
    ].map((args) => ({ args, expect: project(...args) })),
    starter: S('project(events, checkpoint, model)'),
    solution: sol(project),
    hints: ['Copy `balances` before changing it.', 'Compare against the running checkpoint so a replayed batch is skipped.'],
    explanation: 'Replaying from checkpoint 42 applies only 43 and 44, so a projection that restarts after a crash ends in the same state as one that never crashed. Persist the checkpoint in the same transaction as the model update, or the idempotence argument breaks.',
    skills: ['event-sourcing', 'idempotency'],
  }),
  fnEx({
    slug: 'projection-lag',
    title: 'Projection lag',
    prompt: 'Export `projectionLag(head, checkpoints, maxLag)`. `head` is the latest event position; `checkpoints` maps projection name to its last applied position. Return `[{ name, lag, alert }]` with `lag = head - position` and `alert = lag > maxLag`, sorted by lag descending, then name.',
    fn: 'projectionLag',
    cases: [
      [9001, { projectList: 8990, search: 9001, billing: 7000 }, 100],
      [50, { a: 50, b: 50 }, 0],
    ].map((args) => ({ args, expect: projectionLag(...args) })),
    starter: S('projectionLag(head, checkpoints, maxLag)'),
    solution: sol(projectionLag),
    hints: ['`Object.entries` turns the map into rows.'],
    explanation: 'The billing projection is 2,001 events behind: either it is slow or it is stuck on a poison event. Lag per projection, alerted on, is the CQRS equivalent of replica-lag monitoring.',
    skills: ['event-sourcing', 'observability'],
  }),
  codeEx({
    slug: 'upcast-event',
    title: 'Upcast old events',
    prompt:
      'Export `upcast(event)`. Events carry `schema`. Convert step by step to schema 3 without mutating the input:\n\n' +
      '- 1 -> 2: replace `amount` (dollars, may be fractional) with `amountCents: Math.round(amount * 100)` and add `currency: \'USD\'`.\n' +
      '- 2 -> 3: rename `account` to `accountId`.\n' +
      '- 3 is current. Any other schema throws `Error(\'unknown schema <n>\')`.',
    starter: S('upcast(event)'),
    solution: sol(upcast),
    tests: [
      t('upcasts v1 through v3', has('upcast') + `
        const v1 = { schema: 1, type: 'Deposited', account: 'A', amount: 12.34 };
        assert.deepStrictEqual(mod.upcast(v1), { schema: 3, type: 'Deposited', accountId: 'A', amountCents: 1234, currency: 'USD' });
        assert.deepStrictEqual(v1, { schema: 1, type: 'Deposited', account: 'A', amount: 12.34 }, 'input unchanged');
        assert.deepStrictEqual(mod.upcast({ schema: 2, type: 'Withdrawn', account: 'B', amountCents: 500, currency: 'EUR' }), { schema: 3, type: 'Withdrawn', accountId: 'B', amountCents: 500, currency: 'EUR' });`),
      t('current events pass through; unknown schemas fail', has('upcast') + `
        const v3 = { schema: 3, type: 'Opened', accountId: 'C' };
        assert.deepStrictEqual(mod.upcast(v3), v3);
        assert.throws(() => mod.upcast({ schema: 4, type: 'Opened' }), /unknown schema 4/);`),
      { name: "rounding to cents, frozen input, and schema 2 only renames", code: "assert.equal(typeof mod.upcast, 'function', 'export a function named upcast');\nconst v1 = Object.freeze({ schema: 1, account: 'a1', amount: 19.99, note: 'x' });\nassert.deepStrictEqual(mod.upcast(v1), { schema: 3, accountId: 'a1', amountCents: 1999, currency: 'USD', note: 'x' });\nassert.deepStrictEqual(mod.upcast(Object.freeze({ schema: 2, account: 'b', amountCents: 5, currency: 'EUR' })), { schema: 3, accountId: 'b', amountCents: 5, currency: 'EUR' });\nassert.throws(() => mod.upcast({ schema: 0 }), { message: 'unknown schema 0' });" },
    ],
    hints: ['Chain the steps with `if (e.schema === 1)` then `if (e.schema === 2)` so a v1 event goes through both.', 'Destructure to drop the old field: `const { amount, ...rest } = e`.'],
    explanation: 'Upcasting keeps history immutable while letting the code see one shape. Each step only knows the previous version, so adding schema 4 later means writing one more step. Fractional dollars are a classic reason for a v2: integer cents avoid floating-point drift in balances.',
    skills: ['event-sourcing', 'immutability'],
  }),
  writtenEx({
    slug: 'written-should-we-es',
    title: 'Mock answer: should invoicing use event sourcing?',
    difficulty: 2,
    prompt: 'Interviewer: **"We are building invoicing for a B2B SaaS app: create invoices, add line items, send, record payments, issue credit notes. A teammate wants event sourcing for all of it. What do you recommend?"** Write your answer (6 to 10 sentences). A narrow yes or a no are both acceptable if well argued.',
    starter: 'Recommendation:\n\nWhat we actually need (history, audit, replays):\n\nCosts of event sourcing here:\n\nWhat I would do instead or where I would use it:\n',
    solution:
      'I would not event-source all of invoicing. What we actually need is an audit trail (who changed what on an invoice and when) and immutable documents once sent, and both are simpler without an event store. Invoices are mostly CRUD while in draft, and once sent they should be immutable anyway: corrections become credit notes, which is already an append-only pattern in the domain. Event sourcing would cost us event schema evolution forever, eventually consistent list screens, projection rebuilds, and a hard story for deleting personal data. I would use ordinary tables with an append-only `invoice_events` audit table written in the same transaction, and an outbox for notifying other services. If there is one place I would consider it, it is the customer balance ledger, where every change must be explainable and replayable; but even there an append-only ledger table with a running balance usually suffices. I would revisit if product asks for temporal queries ("what did this invoice look like when it was sent?") across many entities, or for rebuilding new reports from full history.',
    rubric: rubric([
      ['mid-recommendation', 'Mid bar: Gives a clear recommendation (no, or a narrow yes) rather than "it depends".'],
      ['mid-needs', 'Mid bar: Identifies the real requirements (audit trail, immutability after sending) and meets them simply.'],
      ['mid-costs', 'Mid bar: Names at least two concrete costs (event versioning, eventual consistency, rebuilds, data deletion).'],
      ['mid-alternative', 'Mid bar: Proposes a concrete alternative (audit table in the same transaction, credit notes, outbox).'],
      ['senior-scope', 'Senior bar: Scopes where event sourcing could pay off (the ledger) instead of all or nothing.'],
      ['senior-revisit', 'Senior bar: States a revisit trigger (temporal queries, rebuilding reports from history).'],
    ]),
    hints: ['Separate "we need history" from "history must be the database".'],
    explanation: 'Interviewers ask this to see whether you reach for complexity. The strong answer meets the actual need (audit, immutability) with the simplest tool, scopes event sourcing to where it pays, and says what would change the decision.',
    skills: ['event-sourcing', 'senior-signals'],
  }),
  outputEx({
    slug: 'output-snapshot-fold',
    title: 'Snapshot plus tail equals full fold',
    code: code`
      const events = [
        { v: 1, type: 'Deposited', amount: 100 },
        { v: 2, type: 'Withdrawn', amount: 30 },
        { v: 3, type: 'Deposited', amount: 5 },
        { v: 4, type: 'Withdrawn', amount: 50 },
        { v: 5, type: 'Deposited', amount: 20 },
      ];
      const fold = (bal, e) => (e.type === 'Deposited' ? bal + e.amount : bal - e.amount);
      const full = events.reduce(fold, 0);
      const snapshot = { version: 3, balance: events.slice(0, 3).reduce(fold, 0) };
      const tail = events.filter((e) => e.v > snapshot.version);
      const fromSnap = tail.reduce(fold, snapshot.balance);
      console.log('full fold:', full, 'from', events.length, 'events');
      console.log('snapshot at v' + snapshot.version + ':', snapshot.balance);
      console.log('snapshot + tail:', fromSnap, 'from', tail.length, 'events');`,
    hints: ['The snapshot covers versions 1-3; the tail is 4 and 5.'],
    explanation: 'The full fold is 100 - 30 + 5 - 50 + 20 = 45. The snapshot at v3 holds 75; folding only events 4 and 5 onto it also gives 45, after replaying 2 events instead of 5. That equality is the correctness condition for snapshots.',
  }),
  parsonsEx({
    slug: 'parsons-append',
    title: 'Optimistic append',
    prompt: 'Arrange the lines into a non-mutating `appendEvents(stream, expectedVersion, events)`.',
    lines: [
      'function appendEvents(stream, expectedVersion, events) {',
      '  const actual = stream.events.length;',
      "  if (actual !== expectedVersion) throw new Error('version conflict');",
      '  const stamped = events.map((e, i) => ({ ...e, version: actual + i + 1 }));',
      '  return { ...stream, events: [...stream.events, ...stamped] };',
      '}',
    ],
    distractors: ['  stream.events.push(...events);'],
    hints: ['Check the version before building anything.'],
    explanation: 'Read the current version, refuse a stale append, stamp versions, and return a new stream. The distractor mutates the caller\'s stream and skips version stamping, so the events would have no versions.',
    skills: ['event-sourcing', 'immutability'],
  }),
  spotEx({
    slug: 'spot-projection-replay',
    title: 'A deposit counted twice after a restart',
    prompt: 'A projection crashed after applying event 41 (checkpoint saved as 41). On restart, `project(events, 41, balances)` credits account A for event 41 **again**. Click the buggy line.',
    code: code`
      function project(events, checkpoint, balances) {
        let last = checkpoint;
        for (const e of events) {
          if (e.pos < checkpoint) continue;
          balances[e.account] = (balances[e.account] ?? 0) + e.amount;
          last = e.pos;
        }
        return last;
      }`,
    bugLines: [4],
    hints: ['Has the event at exactly the checkpoint position already been applied?'],
    explanation: 'The checkpoint is the last position **already applied**, so line 4 must skip `e.pos <= checkpoint`. With `<`, the event at the checkpoint is applied a second time on every restart. (Mutating `balances` is a separate smell, but not the cause of this symptom.)',
    skills: ['event-sourcing', 'debugging'],
  }),
  matchEx({
    slug: 'match-es-terms',
    title: 'Event sourcing vocabulary',
    prompt: 'Match each term with its role.',
    pairs: [
      ['Event store', 'Append-only log that is the source of truth'],
      ['Projection', 'Read model built by folding events'],
      ['expectedVersion', 'Optimistic concurrency check on append'],
      ['Snapshot', 'Saved state so loads replay fewer events'],
      ['Upcaster', 'Converts old event schemas when read'],
      ['Checkpoint', 'Last event position a projection applied'],
    ],
    hints: ['Three belong to the write side, three to reading.'],
    explanation: 'The write side is the store, expectedVersion and snapshots; the read side is projections, checkpoints, and upcasters that let old events be read by new code.',
  }),
  codeEx({
    slug: 'create-event-store',
    title: 'Challenge: an event store with snapshots on real SQLite',
    difficulty: 3,
    prompt:
      'Export `createEventStore(db, { snapshotEvery, fold, initial })` over a real node:sqlite database. Create (if missing) `events(stream_id TEXT, version INTEGER, type TEXT, data TEXT, UNIQUE (stream_id, version))` and `snapshots(stream_id TEXT PRIMARY KEY, version INTEGER, state TEXT)`. Return `{ append, load }`:\n\n' +
      '- `append(streamId, expectedVersion, events)`: in **one transaction**, check the stream\'s current version (0 if empty); a mismatch throws an error matching `/version conflict/`. Insert each event (`{ type, ...data }`, stored as `type` plus JSON `data`) at versions `expectedVersion + 1...`. A UNIQUE violation also becomes a `/version conflict/` error. If the new version crosses a multiple of `snapshotEvery` (`floor(new / n) > floor(old / n)`), upsert a snapshot of the folded state at the new version. On any error roll back everything and rethrow. Return the new version.\n' +
      '- `load(streamId)`: start from the snapshot (or `initial` at version 0), fold the events after it in version order with `fold(state, event)` (each event as `{ ...data, type, version }`), and return `{ state, version, fromSnapshot, replayed }`.',
    starter: S('createEventStore(db, { snapshotEvery, fold, initial })'),
    solution: sol(createEventStore),
    tests: [
      t('append, conflict and the UNIQUE guard', DB + FOLD_SRC + has('createEventStore') + `
        const store = mod.createEventStore(db, { snapshotEvery: 100, fold, initial: { balance: 0 } });
        assert.equal(store.append('acct-1', 0, [{ type: 'Opened' }, { type: 'Deposited', amount: 10 }]), 2);
        assert.throws(() => store.append('acct-1', 1, [{ type: 'Deposited', amount: 1 }]), /version conflict/);
        assert.equal(store.append('acct-1', 2, [{ type: 'Withdrawn', amount: 4 }]), 3);
        assert.deepStrictEqual(store.load('acct-1'), { state: { balance: 6, open: true }, version: 3, fromSnapshot: false, replayed: 3 });
        assert.throws(() => db.exec("INSERT INTO events (stream_id, version, type, data) VALUES ('acct-1', 2, 'X', '{}')"), /UNIQUE/);
        assert.deepStrictEqual(store.load('other'), { state: { balance: 0 }, version: 0, fromSnapshot: false, replayed: 0 });`),
      t('a failed batch leaves nothing behind', DB + FOLD_SRC + has('createEventStore') + `
        const store = mod.createEventStore(db, { snapshotEvery: 100, fold, initial: { balance: 0 } });
        store.append('s', 0, [{ type: 'Deposited', amount: 5 }]);
        assert.throws(() => store.append('s', 1, [{ type: 'Deposited', amount: 1 }, { type: 'Deposited', amount: 2n }]));
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM events WHERE stream_id = 's'").get().n, 1, 'the first event of the failed batch was rolled back');
        assert.equal(store.append('s', 1, [{ type: 'Deposited', amount: 2 }]), 2);
        db.exec('BEGIN'); db.exec('ROLLBACK');`),
      t('snapshots are used and match a full fold', DB + FOLD_SRC + has('createEventStore') + `
        const store = mod.createEventStore(db, { snapshotEvery: 3, fold, initial: { balance: 0 } });
        store.append('a', 0, [{ type: 'Opened' }, { type: 'Deposited', amount: 100 }]);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM snapshots').get().n, 0);
        store.append('a', 2, [{ type: 'Withdrawn', amount: 30 }, { type: 'Deposited', amount: 5 }]);
        assert.deepStrictEqual({ ...db.prepare("SELECT version FROM snapshots WHERE stream_id = 'a'").get() }, { version: 4 });
        assert.deepStrictEqual(store.load('a'), { state: { balance: 75, open: true }, version: 4, fromSnapshot: true, replayed: 0 });
        store.append('a', 4, [{ type: 'Withdrawn', amount: 25 }]);
        const loaded = store.load('a');
        assert.deepStrictEqual(loaded, { state: { balance: 50, open: true }, version: 5, fromSnapshot: true, replayed: 1 });
        const all = db.prepare("SELECT type, data FROM events WHERE stream_id = 'a' ORDER BY version").all().map((r) => ({ ...JSON.parse(r.data), type: r.type }));
        assert.deepStrictEqual(loaded.state, all.reduce(fold, { balance: 0 }), 'snapshot + tail equals a full fold');`),
    ],
    hints: ['`COALESCE(MAX(version), 0)` gives the current version of an empty stream.', 'Do the version check, inserts and snapshot inside one BEGIN/COMMIT with ROLLBACK in the catch.', 'Upsert snapshots with `ON CONFLICT (stream_id) DO UPDATE`.'],
    explanation: 'The UNIQUE constraint makes the version check race-proof: even if two processes both read version 2, only one can insert version 3, and the loser sees a conflict. Snapshots are a cache of the fold, written in the same transaction as the events that justify them, so "snapshot plus tail equals full fold" always holds. SQLite here is real; a production store would add a global position column for projections.',
    skills: ['event-sourcing', 'sql-transactions'],
  }),
]);

// ---------- Lesson 2: durable timers, process managers and replay ----------

const workflows = lesson('durable-workflows', 'Durable timers, process managers and replay', `
## Business processes outlive requests

"Cancel unpaid orders after 15 minutes", "remind the approver after 2 days", "retry the payout tomorrow": these are **long-running processes**. They need three things a request handler does not have:

1. **Durable timers.** A \`setTimeout\` dies with the process. Store deadlines in a table (\`timers(id, due_at, status)\`), claim due ones in a transaction, and mark them fired so each fires once even with several pollers. Course 40 computed cron next-run times; this is about business deadlines and their races.
2. **A process manager**: a reducer that reacts to events *and* deadlines and emits commands. The races are the interesting part: the payment arrives two seconds after the cancellation fired, so the only correct move is a **refund** path, not "ignore it".
3. **Durable execution** (the model behind Temporal, AWS Step Functions and similar engines): you write the workflow as ordinary code, and the engine records the result of every **activity** (side-effecting step) in a **history**. After a crash it re-runs the code from the top, returning recorded results instead of calling activities again, until it reaches the first unrecorded step. That only works if the code is **deterministic**: no \`Date.now()\`, no \`Math.random()\`, no reading config that may change, because a replay must make the same decisions. Engines provide \`ctx.now()\`, side-effect recorders, and versioning (patch markers) instead.

A deploy that changes workflow code while instances are in flight is the classic failure: replaying old histories against new code produces different commands, and the engine reports **nondeterminism**. Version the change (patch markers or a new workflow type) and let old instances finish on the old path. Activities themselves are at-least-once (a crash after the side effect but before recording repeats it), so they still need idempotency keys.

> **How this comes up in the interview**
> - "How do you cancel unpaid orders after 15 minutes?" A durable timer, a claim-once query, and the late-payment refund path.
> - "Would you use a workflow engine?" Name what it gives (history, retries, timers) and its rules (determinism, versioning), then decide build vs buy.

### Worked example: replaying an activity

\`\`\`js
async function activity(name, input) {
  const i = step++;                                   // position in the workflow
  if (i < history.length) {                           // replaying a recorded step
    if (history[i].name !== name) throw new Error('nondeterminism at step ' + i);
    return history[i].result;                         // no side effect this time
  }
  const result = await activities[name](input);       // a new step: really do it
  history.push({ name, input, result });              // record before moving on
  return result;
}
\`\`\`

The step counter is the only state: the workflow function is re-run from the start, so the *i*-th activity call must match the *i*-th recorded entry. A mismatch means the code changed under a running instance. New steps call the real activity and append to the history, which a real engine persists before continuing. Engines, timers and activities in this lesson are **simulations** except the timer store, which uses real SQLite.

### Common mistakes

- Timers in memory (\`setTimeout\`) or in a cron job that scans everything without claiming.
- Ignoring the late event: a payment after cancellation must trigger a refund.
- Calling \`Date.now()\` or reading a feature flag inside workflow code.
- Deploying changed workflow code without versioning in-flight instances.
- Assuming the engine makes activities exactly-once.
`, [
  quiz({
    slug: 'quiz-determinism',
    prompt: 'Why may durable workflow code not call `Date.now()` or `Math.random()` directly?',
    options: [
      'Replay re-runs the code, and it must make exactly the same decisions as the first run',
      'Those functions are too slow inside workflow engines',
      'They are not available in the sandboxed server-side JavaScript runtime that workflow engines use',
      'They make activities run twice',
    ],
    answer: 0,
    hints: ['What does the engine do with your code after a crash?'],
    explanation: 'Recovery re-executes the workflow function and matches each step against the recorded history. A different time or random number can take a different branch, so the replay asks for an activity the history does not contain: nondeterminism. Engines give you recorded time and randomness instead.',
  }),
  flashcard({
    slug: 'card-durable-execution',
    front: 'What does a durable execution engine record, and what does it do on resume?',
    back: 'It records the result of each completed activity in a history. On resume it re-runs the workflow code from the start, returning recorded results instead of calling activities, until it reaches the first step with no record, which it executes for real.',
    explanation: 'Replay is how the engine rebuilds local variables without ever serializing your stack.',
  }),
  stepsEx({
    slug: 'worked-deploy-mid-flight',
    title: 'A deploy changes workflow code mid-flight',
    prompt: 'An order workflow runs `reserve -> charge -> ship`. A deploy changes it to `reserve -> fraudCheck -> charge -> ship`. Instance #8812 had already completed reserve and charge before the deploy, then its worker restarted.',
    steps: [
      { text: 'The new worker replays #8812\'s history `[reserve, charge]` against the new code. Step 0 asks for reserve: it matches and returns the recorded result.',
        question: 'What happens at step 1?', options: ['The code asks for fraudCheck but the history says charge: nondeterminism', 'fraudCheck runs and the workflow continues', 'charge runs again'], answer: 0 },
      { text: 'The engine detects that history and code disagree and fails the replay. Silently running fraudCheck would act on a past that never happened: the charge already happened without it.',
        question: 'How should the change have been shipped?', options: ['Guard the new step with a version/patch check so old instances keep the old path', 'Restart all in-flight workflows from scratch, so every one of them follows the new code', 'Edit the stored histories to insert fraudCheck'], answer: 0 },
      { text: 'With a patch marker, new instances record "patched: fraud-check" and take the new path; replays of old histories without the marker take the old path. Once no old instances remain, the old branch is deleted.',
        question: 'What else must be true of the activities themselves?', options: ['They must be idempotent: a crash after the side effect but before recording repeats them', 'They must be pure functions', 'They must finish within one second, or the engine kills the whole workflow and its history'], answer: 0 },
      { text: 'Activities are at-least-once, so `charge` needs an idempotency key (the workflow id plus step). Interview summary: determinism is a contract of the workflow code, versioning is how you change it safely, and idempotency is still your job inside activities.' },
    ],
    hints: ['Replay matches code against history step by step.'],
    explanation: 'This is the model answer to the follow-up: what breaks (replay mismatch), why the engine refuses to guess, how to version (patch markers or new workflow types), and the remaining at-least-once caveat for activities.',
    skills: ['durable-workflows'],
    reviewOf: ref(M, 'durable-workflows', 'written-deploy-mid-flight'),
  }),
  codeEx({
    slug: 'create-timer-store',
    title: 'Durable timers on real SQLite',
    prompt:
      'Export `createTimerStore(db)` over a real node:sqlite database. Create (if missing) `timers(id TEXT PRIMARY KEY, due_at INTEGER NOT NULL, payload TEXT NOT NULL, status TEXT NOT NULL DEFAULT \'pending\')`. Return:\n\n' +
      '- `schedule(id, dueAt, payload)`: insert a pending timer (payload stored as JSON); scheduling an existing id does nothing. Return whether a row was inserted.\n' +
      '- `cancel(id)`: set a **pending** timer to `\'cancelled\'`; return whether one changed.\n' +
      '- `claimDue(now)`: in one transaction, select pending timers with `due_at <= now` ordered by `due_at, id`, mark each `\'fired\'`, and return `[{ id, payload }]`. A timer fires at most once.',
    starter: S('createTimerStore(db)'),
    solution: sol(createTimerStore),
    tests: [
      t('schedule, claim once, cancel', DB + has('createTimerStore') + `
        const timers = mod.createTimerStore(db);
        assert.equal(timers.schedule('cancel:o1', 900, { orderId: 'o1' }), true);
        assert.equal(timers.schedule('cancel:o1', 5, { orderId: 'o1' }), false, 'idempotent schedule');
        timers.schedule('cancel:o2', 600, { orderId: 'o2' });
        timers.schedule('remind:a7', 600, { approval: 'a7' });
        timers.schedule('cancel:o3', 2000, { orderId: 'o3' });
        assert.deepStrictEqual(timers.claimDue(899), [{ id: 'cancel:o2', payload: { orderId: 'o2' } }, { id: 'remind:a7', payload: { approval: 'a7' } }]);
        assert.deepStrictEqual(timers.claimDue(899), [], 'claimed timers never fire twice');
        assert.equal(timers.cancel('cancel:o1'), true);
        assert.equal(timers.cancel('cancel:o1'), false);
        assert.equal(timers.cancel('cancel:o2'), false, 'already fired');
        assert.deepStrictEqual(timers.claimDue(5000), [{ id: 'cancel:o3', payload: { orderId: 'o3' } }]);
        assert.deepStrictEqual(plain(db.prepare('SELECT id, status FROM timers ORDER BY id').all()), [{ id: 'cancel:o1', status: 'cancelled' }, { id: 'cancel:o2', status: 'fired' }, { id: 'cancel:o3', status: 'fired' }, { id: 'remind:a7', status: 'fired' }]);
        db.exec('BEGIN'); db.exec('ROLLBACK');`),
      t('two stores on one database share the timers', DB + has('createTimerStore') + `
        const a = mod.createTimerStore(db);
        const b = mod.createTimerStore(db);
        a.schedule('t1', 10, { n: 1 });
        assert.deepStrictEqual(b.claimDue(10), [{ id: 't1', payload: { n: 1 } }]);
        assert.deepStrictEqual(a.claimDue(10), []);`),
      { name: "inclusive due time, cancelling only pending timers", code: "process.removeAllListeners('warning');\nconst { DatabaseSync } = await import('node:sqlite');\nconst db = new DatabaseSync(':memory:');\nconst plain = (v) => JSON.parse(JSON.stringify(v));\nassert.equal(typeof mod.createTimerStore, 'function', 'export a function named createTimerStore');\nconst timers = mod.createTimerStore(db);\ntimers.schedule('t2', 100, { n: 2 });\ntimers.schedule('t1', 100, { n: 1 });\ntimers.schedule('t3', 101, ['x']);\nassert.equal(timers.cancel('nope'), false);\nassert.deepStrictEqual(plain(timers.claimDue(100)), [{ id: 't1', payload: { n: 1 } }, { id: 't2', payload: { n: 2 } }]);\nassert.equal(timers.cancel('t1'), false, 'a fired timer cannot be cancelled');\nassert.equal(timers.cancel('t3'), true);\nassert.equal(timers.cancel('t3'), false);\nassert.deepStrictEqual(plain(timers.claimDue(1000)), []);\nassert.equal(db.prepare(\"SELECT status FROM timers WHERE id = 't3'\").get().status, 'cancelled');" },
    ],
    hints: ['`INSERT OR IGNORE` makes schedule idempotent; check `.changes`.', 'Guard the fired update with `AND status = \'pending\'`.'],
    explanation: 'Deadlines live in the database, so they survive deploys and crashes, and the claim marks them fired in the same transaction that selects them. With several pollers on Postgres you would add `FOR UPDATE SKIP LOCKED` to the select (M1); SQLite serializes writers, so the transaction is enough here.',
    skills: ['durable-workflows', 'sql-transactions'],
  }),
  fnEx({
    slug: 'fire-due',
    title: 'What fires now, and when to wake next',
    prompt: 'Export `fireDue(timers, now)`. Timers are `{ id, dueAt, status }`. Return `{ fire, nextWakeAt }`: the ids of **pending** timers with `dueAt <= now`, ordered by `dueAt` then id, and the earliest `dueAt` among pending timers still in the future (or `null`).',
    fn: 'fireDue',
    cases: [
      [[{ id: 'b', dueAt: 100, status: 'pending' }, { id: 'a', dueAt: 100, status: 'pending' }, { id: 'c', dueAt: 50, status: 'fired' }, { id: 'd', dueAt: 300, status: 'pending' }, { id: 'e', dueAt: 200, status: 'pending' }], 150],
      [[{ id: 'x', dueAt: 10, status: 'cancelled' }], 999],
      [[], 0],
    ].map((args) => ({ args, expect: fireDue(...args) })),
    starter: S('fireDue(timers, now)'),
    solution: sol(fireDue),
    hints: ['Filter to pending first; split into due and future.', "Sort the due ones by `dueAt` then id before mapping to ids; `nextWakeAt` is the smallest `dueAt` among pending timers with `dueAt > now`, or `null`."],
    explanation: 'A scheduler loop needs both answers: what to fire now and how long to sleep. Sleeping until `nextWakeAt` (capped, in case a new earlier timer is scheduled) avoids polling every second.',
    skills: ['durable-workflows'],
  }),
  fnEx({
    slug: 'order-process',
    title: 'A process manager with a late-payment path',
    prompt:
      'Export `orderProcess(state, event)`. `state` is `{ orderId, status }`; `event.type` is `\'paid\'`, `\'timeout\'` or `\'refunded\'`. Return `{ state, commands }` (new state object when the status changes):\n\n' +
      '- awaiting-payment + paid -> `\'paid\'`, `[\'cancel-timer\', \'ship\']`\n- awaiting-payment + timeout -> `\'cancelled\'`, `[\'release-stock\', \'notify-cancelled\']`\n- cancelled + paid (late payment) -> `\'refunding\'`, `[\'refund\']`\n- refunding + refunded -> `\'refunded\'`, `[\'notify-refunded\']`\n- anything else (duplicates, a stale timer after payment) -> unchanged state, no commands.',
    fn: 'orderProcess',
    cases: [
      [{ orderId: 'o1', status: 'awaiting-payment' }, { type: 'paid' }],
      [{ orderId: 'o1', status: 'awaiting-payment' }, { type: 'timeout' }],
      [{ orderId: 'o1', status: 'cancelled' }, { type: 'paid' }],
      [{ orderId: 'o1', status: 'refunding' }, { type: 'refunded' }],
      [{ orderId: 'o1', status: 'paid' }, { type: 'timeout' }],
      [{ orderId: 'o1', status: 'paid' }, { type: 'paid' }],
    ].map((args) => ({ args, expect: orderProcess(...args) })),
    starter: S('orderProcess(state, event)'),
    solution: sol(orderProcess),
    hints: ['Match on (status, event type) pairs; the default is a no-op.'],
    explanation: 'The interesting row is "cancelled + paid": the money arrived after we gave up, so we must refund it. A timeout after payment is ignored because cancelling the timer can race with it firing. Making every unexpected pair a no-op is what makes the process manager safe under duplicate and reordered events.',
    skills: ['durable-workflows', 'reducers'],
  }),
  fnEx({
    slug: 'nondeterminism-check',
    title: 'Find the first nondeterministic step',
    prompt: 'Export `nondeterminismCheck(history, commands)`. `history` is the recorded steps `[{ name }]`; `commands` is what the current code produces when re-run, `[{ name }]`. Return the first index where names differ. If the code produces fewer steps than the history, return `commands.length`. If the code matches the history and possibly continues past it (new steps), return `-1`.',
    fn: 'nondeterminismCheck',
    cases: [
      [[{ name: 'reserve' }, { name: 'charge' }], [{ name: 'reserve' }, { name: 'fraudCheck' }, { name: 'charge' }]],
      [[{ name: 'reserve' }, { name: 'charge' }], [{ name: 'reserve' }, { name: 'charge' }, { name: 'ship' }]],
      [[{ name: 'reserve' }, { name: 'charge' }, { name: 'ship' }], [{ name: 'reserve' }]],
      [[], [{ name: 'reserve' }]],
    ].map((args) => ({ args, expect: nondeterminismCheck(...args) })),
    starter: S('nondeterminismCheck(history, commands)'),
    solution: sol(nondeterminismCheck),
    hints: ['Compare up to the shorter length first.', "Return the first `i` below `Math.min(history.length, commands.length)` with different names; then return `commands.length` if it is shorter than the history, else `-1`."],
    explanation: 'New steps after the recorded prefix are normal: that is the workflow making progress. A different step inside the prefix, or code that no longer reaches recorded steps, means the code changed under a running instance. Engines run this check on every replay; teams also run it in CI against stored histories before deploying.',
    skills: ['durable-workflows'],
    reviewOf: ref(M, 'durable-workflows', 'run-workflow'),
  }),
  fnEx({
    slug: 'run-order-process',
    title: 'Run orders against a clock',
    prompt:
      'Export `runOrderProcess(events, timeoutMs)`, composing the `orderProcess` reducer (include it as a helper) with timers on an injected clock. `events` are in time order: `{ at, type: \'created\'|\'paid\'|\'refunded\', orderId }`.\n\n' +
      '1. `created`: the order starts `\'awaiting-payment\'` and a timeout timer is due at `at + timeoutMs`.\n' +
      '2. Before handling each event, fire (deliver `{ type: \'timeout\' }`) every live timer due **strictly before** the event\'s time, in due order (ties by orderId). A timer due exactly at an event\'s time fires after that event.\n' +
      '3. Other events are delivered to their order. If the reducer emits `\'cancel-timer\'`, that order\'s timer is cancelled.\n' +
      '4. After the last event, fire every remaining live timer.\n\n' +
      'Log each delivery that produced commands as `{ at, orderId, commands }` (a timer\'s `at` is its due time). Return `{ statuses, log }` where `statuses` maps orderId to final status.',
    fn: 'runOrderProcess',
    cases: [
      [ORDER_EVENTS, 1000],
      [[{ at: 0, type: 'created', orderId: 'a' }, { at: 1000, type: 'paid', orderId: 'a' }], 1000],
      [[{ at: 5, type: 'created', orderId: 'z' }], 10],
    ].map((args) => ({ args, expect: runOrderProcess(...args) })),
    starter: S('runOrderProcess(events, timeoutMs)'),
    solution: sol(runOrderProcess, orderProcess),
    hints: ['Keep timers as `{ orderId, dueAt, fired, cancelled }`.', 'Write one `deliver(at, orderId, event)` helper used by both events and timers.'],
    explanation: 'Order o1 pays in time, so its timer is cancelled. Order o2\'s timer fires at 1100, cancelling it; its payment at 1250 is late, so the process refunds. Order o3 pays at 1900, just before its 2000 deadline. In the second case the payment lands exactly at the deadline and wins, because the stated tie rule delivers the event first. Writing the tie rule down is the point: every real system has one, chosen or not.',
    skills: ['durable-workflows'],
  }),
  writtenEx({
    slug: 'written-deploy-mid-flight',
    title: 'Mock answer (senior): a deploy changed workflow code mid-flight',
    difficulty: 3,
    prompt: 'Interviewer: **"You run order fulfilment on a durable workflow engine. Yesterday\'s deploy added a fraud check between reserve and charge, and this morning thousands of in-flight workflows are failing. What happened, how do you recover, and how do you ship such changes in future?"** Write your answer (8 to 12 sentences).',
    starter: 'What happened:\n\nImmediate recovery:\n\nHow to ship workflow changes safely:\n\nWhat stays your responsibility:\n',
    solution:
      'The engine recovers workflows by replaying their recorded histories against the current code. Instances that had already recorded "reserve, charge" are now replayed against code that asks for "reserve, fraudCheck, charge", so step 1 no longer matches and the engine fails them as nondeterministic rather than act on a history that never happened. Nothing is corrupted yet: the failures are the engine protecting us. Immediate recovery is to roll back the workflow code (or deploy a version that branches on a patch check), so in-flight instances replay cleanly on the old path; new instances can take the new path. Concretely, I would wrap the fraud check in a patch marker: new executions record the marker and run it; old histories without the marker skip it. Once metrics show no running instances started before the deploy, the old branch is removed in a later release. For larger changes I would start a new workflow type (v2) and let v1 drain. To catch this before production, CI replays a sample of recent production histories against the new code and fails the build on nondeterminism. Separately, activities remain at-least-once, so charge and reserve must keep idempotency keys based on the workflow id, and workflow code must keep avoiding wall-clock time, randomness and live config reads.',
    rubric: rubric([
      ['mid-replay', 'Mid bar: Explains that recovery replays history against code and the new step breaks the match.'],
      ['mid-rollback', 'Mid bar: Proposes an immediate recovery (roll back or branch) that lets in-flight instances finish.'],
      ['mid-versioning', 'Mid bar: Describes versioning (patch markers or a new workflow type) for future changes.'],
      ['mid-determinism', 'Mid bar: Restates the determinism rules for workflow code (no wall clock, randomness, live config).'],
      ['senior-drain', 'Senior bar: Plans the cleanup: remove the old branch only after old instances have drained, measured.'],
      ['senior-ci-replay', 'Senior bar: Adds a CI replay test against stored production histories.'],
      ['senior-idempotency', 'Senior bar: Notes activities are still at-least-once and need idempotency keys.'],
    ]),
    hints: ['Start with why the engine refuses, not with how to force it.', 'Separate recovery today from process for next time.'],
    explanation: 'A mid answer explains the replay mismatch and versioning. A senior answer adds the operational loop: drain-then-delete, CI replay of real histories, and the reminder that the engine does not make side effects exactly-once.',
    skills: ['durable-workflows', 'senior-signals'],
  }),
  codeEx({
    slug: 'run-workflow',
    title: 'Challenge: a tiny durable execution engine',
    difficulty: 3,
    prompt:
      'Export `async function runWorkflow(workflowFn, history, activities)`. `workflowFn(ctx)` is async; `activities` maps names to async functions; `history` is an array of `{ name, input, result }` that you **append to in place**. Provide `ctx.activity(name, input)`:\n\n' +
      '1. Number calls 0, 1, 2... For call `i < history.length` (replay): if `history[i].name` differs from `name`, or `JSON.stringify` of the inputs differ, throw an `Error` whose message contains `nondeterminism`; otherwise return `history[i].result` **without** calling the activity.\n' +
      '2. Otherwise call `await activities[name](input)`, then push `{ name, input, result }` onto `history` and return the result. If the activity throws, nothing is pushed and the error propagates.\n\n' +
      'After `workflowFn` resolves, if fewer calls were made than `history.length`, throw a `nondeterminism` error. Otherwise return `{ result, history }` (the same array). Errors from the workflow or activities are rethrown, so the caller can inspect the partially filled `history` after a crash and call `runWorkflow` again to resume. No timers or real time are involved.',
    starter: SA('runWorkflow(workflowFn, history, activities)'),
    solution: sol(runWorkflow),
    tests: [
      t('a first run calls each activity once', has('runWorkflow') + WF_SRC + `
        const history = [];
        const r = await mod.runWorkflow(wf, history, make(false));
        assert.equal(r.result, 'res-mug|ch-1200|sh-res-mug');
        assert.equal(r.history, history, 'returns the same array');
        assert.deepStrictEqual(history.map((h) => h.name), ['reserve', 'charge', 'ship']);
        assert.deepStrictEqual(calls, { reserve: 1, charge: 1, ship: 1 });`),
      t('a full replay calls nothing', has('runWorkflow') + WF_SRC + `
        const history = [];
        await mod.runWorkflow(wf, history, make(false));
        const boom = { reserve: async () => { throw new Error('called reserve'); }, charge: async () => { throw new Error('called charge'); }, ship: async () => { throw new Error('called ship'); } };
        const r = await mod.runWorkflow(wf, history, boom);
        assert.equal(r.result, 'res-mug|ch-1200|sh-res-mug');
        assert.equal(history.length, 3);`),
      t('crash and resume runs only the remaining step', has('runWorkflow') + WF_SRC + `
        const history = [];
        const acts = make(true);
        await assert.rejects(mod.runWorkflow(wf, history, acts), /carrier down/);
        assert.deepStrictEqual(history.map((h) => h.name), ['reserve', 'charge'], 'completed steps were recorded before the crash');
        const r = await mod.runWorkflow(wf, history, acts);
        assert.equal(r.result, 'res-mug|ch-1200|sh-res-mug');
        assert.deepStrictEqual(calls, { reserve: 1, charge: 1, ship: 2 });`),
      t('changed code is detected', has('runWorkflow') + WF_SRC + `
        const history = [];
        await mod.runWorkflow(wf, history, make(false));
        const wf2 = async (ctx) => { await ctx.activity('reserve', 'mug'); await ctx.activity('fraudCheck', 1); return 'x'; };
        await assert.rejects(mod.runWorkflow(wf2, history.slice(), { fraudCheck: async () => 'ok' }), /nondeterminism/);
        const wf3 = async (ctx) => { await ctx.activity('reserve', 'cup'); return 'y'; };
        await assert.rejects(mod.runWorkflow(wf3, history.slice(), {}), /nondeterminism/, 'different input');
        const wf4 = async (ctx) => { await ctx.activity('reserve', 'mug'); return 'short'; };
        await assert.rejects(mod.runWorkflow(wf4, history.slice(), {}), /nondeterminism/, 'code stops before the recorded steps end');`),
    ],
    hints: ['A closure counter `step` is all the replay state you need.', 'Push to `history` only after the activity resolves.', 'Check `step < history.length` after the workflow returns.'],
    explanation: 'This is the core of durable execution in thirty lines: replay recorded results, execute and record new steps, and refuse to continue when code and history disagree. Because the history is appended in place, a crash leaves exactly the completed steps behind, and the resume runs only `ship`. Real engines add persistence, timers, retries and signals, but every one of them depends on this replay contract.',
    skills: ['durable-workflows', 'async-control-flow'],
  }),
  outputEx({
    slug: 'output-replay',
    title: 'Replay versus first run',
    code: code`
      const history = [];
      let realCalls = 0;
      function makeCtx() {
        let step = 0;
        return {
          activity(name) {
            const i = step++;
            if (i < history.length) return history[i].result + ' (replayed)';
            realCalls++;
            const result = name + '#' + realCalls;
            history.push({ name, result });
            return result + ' (ran)';
          },
        };
      }
      function workflow(ctx, upTo) {
        const names = ['reserve', 'charge', 'ship'].slice(0, upTo);
        return names.map((n) => ctx.activity(n));
      }
      console.log('run 1:', workflow(makeCtx(), 2).join(', '));
      console.log('run 2:', workflow(makeCtx(), 3).join(', '));
      console.log('real calls:', realCalls, '| history:', history.map((h) => h.name).join(','));`,
    hints: ['Run 1 records two steps; run 2 replays them first.'],
    explanation: 'Run 1 (crashing after two steps) really runs reserve and charge. Run 2 re-executes the workflow from the top: the first two calls are served from history, and only ship runs for real. Three real calls in total, and the history holds each step once.',
  }),
  parsonsEx({
    slug: 'parsons-activity',
    title: 'Record or replay an activity',
    prompt: 'Arrange the lines into `activity(name, input)` for a replaying workflow context.',
    lines: [
      'async function activity(name, input) {',
      '  const i = step++;',
      '  if (i < history.length) {',
      "    if (history[i].name !== name) throw new Error('nondeterminism');",
      '    return history[i].result;',
      '  }',
      '  const result = await activities[name](input);',
      '  history.push({ name, input, result });',
      '  return result;',
      '}',
    ],
    distractors: ['  const result = activities[name](input);'],
    hints: ['Replay first; real work only for new steps.'],
    explanation: 'The counter positions the call, recorded steps are checked and replayed, and new steps run, are recorded, and return. The distractor drops `await`, so the history would store a pending Promise instead of the activity\'s result.',
    skills: ['durable-workflows', 'async-control-flow'],
  }),
  spotEx({
    slug: 'spot-late-payment',
    title: 'Charged for a cancelled order',
    prompt: 'An order is cancelled by its 15-minute timer. Two seconds later the payment provider reports success. The customer is charged, but nothing ships and no refund is issued. Click the buggy line.',
    code: code`
      function orderProcess(state, event) {
        if (state.status === 'awaiting-payment' && event.type === 'paid') return { state: { ...state, status: 'paid' }, commands: ['cancel-timer', 'ship'] };
        if (state.status === 'awaiting-payment' && event.type === 'timeout') return { state: { ...state, status: 'cancelled' }, commands: ['release-stock'] };
        if (state.status === 'cancelled' && event.type === 'paid') return { state, commands: [] };
        return { state, commands: [] };
      }`,
    bugLines: [4],
    hints: ['What must happen to money that arrives after a cancellation?'],
    explanation: 'Line 4 treats a late payment as a duplicate and drops it, so the money is kept for an order that no longer exists. It must move to a refunding state and emit a `refund` command. Late events are not edge cases in long-running processes; they are guaranteed to happen eventually.',
    skills: ['durable-workflows', 'debugging'],
  }),
  matchEx({
    slug: 'match-workflow-terms',
    title: 'Long-running process vocabulary',
    prompt: 'Match each term with its meaning.',
    pairs: [
      ['Workflow history', 'Recorded results of every completed step'],
      ['Activity', 'Side-effecting step that must be idempotent'],
      ['Durable timer', 'A deadline stored in the database, not in memory'],
      ['Patch marker', 'Lets old runs keep the old code path'],
      ['Deterministic replay', 'Re-running code to rebuild state from history'],
      ['Process manager', 'Reducer that reacts to events and deadlines'],
    ],
    hints: ['Three are engine mechanics, three are design concepts.'],
    explanation: 'History, replay and patch markers are how durable execution engines work; activities, durable timers and process managers are what you design with them (or without them, in plain tables and reducers).',
  }),
]);

export default module_(M, 'Event Sourcing & Durable Workflows', [sourcing, workflows]);
