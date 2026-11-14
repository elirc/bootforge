import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, sol, rubric, withFrozenInputs } from './_dd.mjs';

const M = 'delivery-sagas';

// ---------- build-time references (also shipped as solutions) ----------

function chainSemantics(hops) {
  const canLose = hops.some((h) => !h.retries);
  const canDuplicate = hops.some((h) => h.retries && !h.dedupe);
  let semantics = 'effectively-once';
  if (canLose && canDuplicate) semantics = 'no guarantee';
  else if (canLose) semantics = 'at-most-once';
  else if (canDuplicate) semantics = 'at-least-once';
  const weakHops = hops.filter((h) => !(h.retries && h.dedupe)).map((h) => h.name);
  return { semantics, weakHops };
}

function crashMatrix(steps) {
  const out = [];
  for (let i = 0; i < steps.length - 1; i++) {
    const done = steps.slice(0, i + 1);
    const rest = steps.slice(i + 1);
    let outcome;
    if (done.some((s) => s.kind === 'commit')) outcome = rest.some((s) => s.kind === 'effect') ? 'lost' : 'ok';
    else outcome = done.some((s) => s.kind === 'effect' && !s.idempotent) ? 'duplicate' : 'ok';
    out.push({ after: steps[i].name, outcome });
  }
  return out;
}

function dedupeHorizon({ retentionMs, producerRetryMs, redeliveryMs, replayMs = 0 }) {
  const horizonMs = producerRetryMs + redeliveryMs + replayMs;
  return { ok: retentionMs >= horizonMs, horizonMs, shortByMs: Math.max(0, horizonMs - retentionMs) };
}

function keyedProcessor(msgs, failingIds, maxAttempts) {
  const processed = [];
  const parked = {};
  let attempts = 0;
  for (const m of msgs) {
    if (parked[m.key]) {
      parked[m.key].push(m.id);
    } else if (failingIds.includes(m.id)) {
      attempts += maxAttempts;
      parked[m.key] = [m.id];
    } else {
      attempts += 1;
      processed.push(m.id);
    }
  }
  return { processed, parked, attempts };
}

function runPipeline(msgs, faults, { dedupe = true } = {}) {
  const f = { publishFails: [], ackLost: [], redeliver: [], crashAfterEffect: [], ...faults };
  const log = [];
  let publishes = 0;
  for (const m of msgs) {
    if (f.publishFails.includes(m.id)) publishes += 1;
    publishes += 1;
    log.push(m);
    if (f.ackLost.includes(m.id)) {
      publishes += 1;
      log.push(m);
    }
  }
  const effects = {};
  const inbox = new Set();
  const crashed = new Set();
  const redelivered = new Set();
  let deliveries = 0;
  let deduped = 0;
  const handle = (m) => {
    deliveries += 1;
    if (dedupe && inbox.has(m.id)) {
      deduped += 1;
      return;
    }
    effects[m.id] = (effects[m.id] ?? 0) + 1;
    if (dedupe) inbox.add(m.id);
    if (f.crashAfterEffect.includes(m.id) && !crashed.has(m.id)) {
      crashed.add(m.id);
      handle(m);
    }
  };
  for (const m of log) {
    handle(m);
    if (f.redeliver.includes(m.id) && !redelivered.has(m.id)) {
      redelivered.add(m.id);
      handle(m);
    }
  }
  return { effects, publishes, deliveries, deduped };
}

function crossingInvariants(invariants, aggregates) {
  const owner = {};
  for (const [agg, entities] of Object.entries(aggregates)) for (const e of entities) owner[e] = agg;
  return invariants.map((inv) => {
    const aggs = [...new Set(inv.entities.map((e) => {
      if (!(e in owner)) throw new Error('unknown entity: ' + e);
      return owner[e];
    }))].sort();
    let verdict = 'single-transaction';
    if (aggs.length > 1) verdict = inv.instant ? 'move-boundary' : 'saga';
    return { name: inv.name, aggregates: aggs, verdict };
  });
}

function compensationsFor(steps, failedIndex) {
  if (steps[failedIndex].type === 'retriable') return { action: 'retry', undo: [] };
  const before = steps.slice(0, failedIndex);
  if (before.some((s) => s.type === 'pivot')) return { action: 'stuck', undo: [] };
  const undo = before.filter((s) => s.type === 'compensatable').map((s) => s.name).reverse();
  return { action: 'compensate', undo };
}

function sagaReducer(state, event) {
  const step = state.steps[state.next];
  if (state.status !== 'running' || !step || event.step !== step.name) return { state, commands: [] };
  if (event.type === 'succeeded') {
    const completed = [...state.completed, step.name];
    const next = state.next + 1;
    if (next === state.steps.length) return { state: { ...state, next, completed, status: 'done' }, commands: [] };
    return { state: { ...state, next, completed }, commands: ['do:' + state.steps[next].name] };
  }
  if (event.type === 'timedOut' && step.type === 'pivot') {
    return { state: { ...state, status: 'in-doubt' }, commands: ['check:' + step.name] };
  }
  const plan = compensationsFor(state.steps, state.next);
  if (plan.action === 'retry') return { state, commands: ['do:' + step.name] };
  if (plan.action === 'stuck') return { state: { ...state, status: 'stuck' }, commands: ['alert:' + step.name] };
  const undo = event.type === 'timedOut' ? [step.name, ...plan.undo] : plan.undo;
  return { state: { ...state, status: 'compensating' }, commands: undo.map((n) => 'undo:' + n) };
}

function twoPhaseCommit(votes, crashAt) {
  const names = Object.keys(votes);
  const decision = names.every((n) => votes[n] === 'yes') ? 'committed' : 'aborted';
  const each = (fn) => Object.fromEntries(names.map((n) => [n, fn(n)]));
  const prepared = (n) => (votes[n] === 'yes' ? 'in-doubt' : 'aborted');
  if (crashAt === 'before-prepare') return { now: each(() => 'aborted'), afterRecovery: each(() => 'aborted') };
  if (crashAt === 'after-votes') return { now: each(prepared), afterRecovery: each(() => 'aborted') };
  if (crashAt === 'after-decision') return { now: each(prepared), afterRecovery: each(() => decision) };
  return { now: each(() => decision), afterRecovery: each(() => decision) };
}

function chooseTxnStrategy(s) {
  if (s.databases === 1 && s.services === 1) return { strategy: 'local-transaction', reason: 'one database can commit it atomically' };
  if (s.crossesHttp) return { strategy: 'saga-with-outbox', reason: 'services over HTTP cannot hold locks for each other' };
  if (s.needsAtomicVisibility && s.xaSupported) return { strategy: '2pc', reason: 'every participant supports prepare and atomic visibility is required' };
  return { strategy: 'saga-with-outbox', reason: 'compensations are cheaper than distributed locks' };
}

function traceChoreography(handlers, start) {
  const flow = [];
  const unhandled = new Set();
  const expanded = new Set();
  let cycle = false;
  const visit = (ev, stack) => {
    if (stack.includes(ev)) {
      cycle = true;
      return;
    }
    if (expanded.has(ev)) return;
    expanded.add(ev);
    const h = handlers[ev];
    if (!h) {
      unhandled.add(ev);
      return;
    }
    for (const next of h.emits) {
      flow.push([ev, next]);
      visit(next, [...stack, ev]);
    }
  };
  visit(start, []);
  return { flow, unhandled: [...unhandled].sort(), cycle };
}

function resumeSaga(log, def) {
  const typeOf = (name) => def.find((s) => s.name === name).type;
  const completed = [];
  const compensated = [];
  const last = {};
  let mode = 'running';
  let failedStep = null;
  for (const e of log) {
    last[e.step] = e.status;
    if (e.status === 'done' && !completed.includes(e.step)) completed.push(e.step);
    if (e.status === 'compensated') compensated.push(e.step);
    if (e.status === 'failed' && typeOf(e.step) !== 'retriable' && mode === 'running') {
      failedStep = e.step;
      mode = completed.some((n) => typeOf(n) === 'pivot') ? 'stuck' : 'compensating';
    }
  }
  if (mode === 'stuck') return { status: 'stuck', next: ['alert:' + failedStep], uncertain: null };
  if (mode === 'compensating') {
    const remaining = def.filter((s) => s.type === 'compensatable' && completed.includes(s.name) && !compensated.includes(s.name)).map((s) => s.name).reverse();
    if (remaining.length === 0) return { status: 'compensated', next: [], uncertain: null };
    return { status: 'compensating', next: ['undo:' + remaining[0]], uncertain: null };
  }
  const pending = def.find((s) => !completed.includes(s.name));
  if (!pending) return { status: 'done', next: [], uncertain: null };
  return { status: 'running', next: ['do:' + pending.name], uncertain: last[pending.name] === 'started' ? pending.name : null };
}

// ---------- data ----------
const ORDER_DEF = [
  { name: 'reserve-stock', type: 'compensatable' },
  { name: 'hold-credit', type: 'compensatable' },
  { name: 'charge-card', type: 'pivot' },
  { name: 'create-shipment', type: 'retriable' },
];
const S0 = { steps: ORDER_DEF, next: 0, completed: [], status: 'running' };
const S1 = { steps: ORDER_DEF, next: 1, completed: ['reserve-stock'], status: 'running' };
const S2 = { steps: ORDER_DEF, next: 2, completed: ['reserve-stock', 'hold-credit'], status: 'running' };
const S3 = { steps: ORDER_DEF, next: 3, completed: ['reserve-stock', 'hold-credit', 'charge-card'], status: 'running' };
const BAD_DEF = [
  { name: 'reserve-stock', type: 'compensatable' },
  { name: 'charge-card', type: 'pivot' },
  { name: 'send-invoice', type: 'compensatable' },
];

// ---------- Lesson 1: end-to-end delivery semantics ----------

const semantics = lesson('end-to-end-semantics', 'End-to-end delivery semantics', `
## "Exactly once" is about effects

Every hop that moves a message (producer to broker, broker to consumer, consumer to a database or a payment API) either **retries** on failure or does not. A hop without retries can **lose** messages; a hop that retries without deduplication can **duplicate** them. So:

- **at-most-once**: no retries; loss possible, no duplicates.
- **at-least-once**: retries; no loss, duplicates possible.
- **effectively-once**: retries *plus* an idempotent or deduplicating receiver, so each message has its effect once.

A chain is only as strong as its weakest hop. Kafka's transactional "exactly-once" covers reads and writes *inside Kafka*; the moment your consumer charges a card over HTTP, that hop needs its own idempotency key. Course 27 drilled offset commit timing and consumer groups, and courses 29 and 40 built idempotent consumers and the outbox. This lesson is about reasoning across the whole chain: listing every crash point and naming the outcome.

Two more rules that interviewers probe:

1. **Dedupe retention must outlive the redelivery horizon.** If a producer may retry for an hour and the broker may redeliver for 24 hours after that, a 24-hour dedupe table lets a 25-hour-late duplicate through.
2. **One poison message must not block a key forever.** Park the failing key (and every later message for it, to keep per-key order) and let other keys continue.

> **How this comes up in the interview**
> - "What happens if the consumer crashes after charging but before acking?" Walk the crash point; answer "redelivery, so the charge needs an idempotency key".
> - "Can you guarantee exactly once?" Effects, yes, with dedupe at the receiver; delivery, no.

### Worked example: crash points

\`\`\`js
// steps: receive -> charge (effect) -> record (effect, idempotent upsert) -> commit offset
for (let i = 0; i < steps.length - 1; i++) {
  const done = steps.slice(0, i + 1);                      // finished before the crash
  const rest = steps.slice(i + 1);                         // never ran
  if (done.some((s) => s.kind === 'commit'))               // offset committed: no redelivery
    outcome = rest.some((s) => s.kind === 'effect') ? 'lost' : 'ok';
  else                                                     // redelivered: everything reruns
    outcome = done.some((s) => s.kind === 'effect' && !s.idempotent) ? 'duplicate' : 'ok';
}
\`\`\`

If the offset was committed before the crash, the message is never seen again, so any effect that had not happened yet is **lost**. If it was not committed, the message comes back and every effect reruns, so a non-idempotent effect that already happened is **duplicated**. Crashing after \`charge\` gives "duplicate": that is the argument for the idempotency key. Brokers and crashes here are **simulations**; the reasoning is what transfers.

### Common mistakes

- Saying "we use Kafka, so exactly once" while the consumer calls external APIs.
- Committing the offset before the effect "to avoid duplicates" (it trades duplicates for loss).
- Keeping dedupe keys for a fixed day without checking the retry and replay windows.
- Retrying a poison message forever and stalling a whole partition.
`, [
  quiz({
    slug: 'quiz-exactly-once-effects',
    prompt: 'A team says: "Our broker has exactly-once delivery, so the consumer that charges cards through the payment provider\'s HTTP API needs no idempotency." What is the flaw?',
    options: [
      'The broker\'s guarantee stops at its edge; the charge needs an idempotency key',
      'Nothing: Kafka\'s exactly-once guarantee also extends to the HTTP calls consumers make',
      'They need more partitions to keep exactly-once',
      'They should commit offsets before calling the API, so a redelivered message is never processed twice',
    ],
    answer: 0,
    hints: ['Which hop does the broker not control?'],
    explanation: 'Broker transactions cover consuming and producing within the broker. A crash between the HTTP charge and the offset commit redelivers the message, so the charge hop must be made idempotent itself. Committing first would just turn duplicates into lost charges.',
  }),
  flashcard({
    slug: 'card-dedupe-horizon',
    front: 'How long must deduplication keys be kept?',
    back: 'At least as long as the latest a duplicate can still arrive: producer retry window + broker redelivery window + any manual replay window. Shorter retention lets late duplicates through.',
    explanation: 'Dedupe retention is a correctness parameter, not a storage optimization.',
  }),
  stepsEx({
    slug: 'worked-crash-points',
    title: 'Enumerate the crash points',
    prompt: 'A consumer does: receive message -> charge card (not idempotent) -> insert payment row (idempotent upsert) -> commit offset. Predict the outcome of a crash after each step.',
    steps: [
      { text: 'Crash after **receive**: nothing happened and the offset is not committed. On restart the message is redelivered.',
        question: 'Outcome of a crash right after the charge?', options: ['Duplicate: redelivery charges again', 'Lost: the broker drops the message and the charge never happens', 'Fine: nothing to worry about'], answer: 0 },
      { text: 'Crash after **charge**: the card was charged, the offset is not committed, so the message is redelivered and the card is charged **again**. This is the dangerous crash point.',
        question: 'Outcome of a crash after the payment row insert?', options: ['Still a duplicate charge, because the charge reruns too', 'Fine: the upsert is idempotent, so the whole rerun is safe now', 'Lost'], answer: 0 },
      { text: 'Crash after **insert**: redelivery reruns both effects. The upsert is harmless twice, but the charge is not. Any non-idempotent effect before the commit makes that crash point a duplicate.',
        question: 'What single change makes every crash point safe?', options: ['Send an idempotency key (the message id) with the charge', 'Commit the offset first, before the payment API is called', 'Retry the charge fewer times'], answer: 0 },
      { text: 'With the message id as the provider\'s idempotency key, a rerun charge returns the original result. Every crash point is now "ok": effectively-once effects on an at-least-once pipe. Committing first would instead make "crash after commit" lose the charge.' },
    ],
    hints: ['Before the commit, everything reruns; after it, nothing does.'],
    explanation: 'Listing crash points turns a vague "it might double charge" into a table you can defend. The fix belongs on the effect that is not idempotent, not on the commit order.',
    skills: ['delivery-semantics'],
  }),
  fnEx({
    slug: 'chain-semantics',
    title: 'The semantics of a whole chain',
    prompt:
      'Export `chainSemantics(hops)`. Each hop is `{ name, retries, dedupe }` (booleans). A hop without retries can lose messages; a hop that retries without dedupe can duplicate them. The chain\'s `semantics` is `\'no guarantee\'` if it can both lose and duplicate, `\'at-most-once\'` if it can only lose, `\'at-least-once\'` if it can only duplicate, else `\'effectively-once\'`. Also return `weakHops`: names of hops that do not have both retries and dedupe, in order.',
    fn: 'chainSemantics',
    cases: [
      [[{ name: 'producer', retries: true, dedupe: true }, { name: 'consumer', retries: true, dedupe: true }]],
      [[{ name: 'producer', retries: true, dedupe: true }, { name: 'payment-api', retries: true, dedupe: false }]],
      [[{ name: 'webhook', retries: false, dedupe: false }, { name: 'worker', retries: true, dedupe: true }]],
      [[{ name: 'udp-metrics', retries: false, dedupe: false }, { name: 'emailer', retries: true, dedupe: false }]],
    ].map((args) => ({ args, expect: chainSemantics(...args) })),
    starter: S('chainSemantics(hops)'),
    solution: sol(chainSemantics),
    hints: ['Compute two booleans, canLose and canDuplicate, over all hops.'],
    explanation: 'One unguarded hop sets the guarantee for the whole chain. Listing the weak hops tells you exactly where to add an idempotency key or a retry, which is the useful half of the answer.',
    skills: ['delivery-semantics'],
  }),
  fnEx({
    slug: 'crash-matrix',
    title: 'A crash matrix',
    prompt:
      'Export `crashMatrix(steps)`. `steps` are a consumer\'s steps in order, each `{ name, kind, idempotent? }` with `kind` one of `\'effect\'`, `\'commit\'` (the offset or ack commit) or `\'other\'`. Consider a crash right after each step except the last. If a commit step has completed, the message is not redelivered: the outcome is `\'lost\'` if any effect step has not run yet, else `\'ok\'`. Otherwise it is redelivered and everything reruns: `\'duplicate\'` if any completed effect is not idempotent, else `\'ok\'`. Return `[{ after, outcome }]`.',
    fn: 'crashMatrix',
    cases: [
      [[{ name: 'receive', kind: 'other' }, { name: 'charge', kind: 'effect' }, { name: 'record', kind: 'effect', idempotent: true }, { name: 'commit', kind: 'commit' }]],
      [[{ name: 'receive', kind: 'other' }, { name: 'commit', kind: 'commit' }, { name: 'send-email', kind: 'effect' }]],
      [[{ name: 'upsert', kind: 'effect', idempotent: true }, { name: 'ack', kind: 'commit' }]],
      [[{ name: 'charge', kind: 'effect' }, { name: 'ack', kind: 'commit' }]],
    ].map((args) => ({ args, expect: crashMatrix(...args) })),
    starter: S('crashMatrix(steps)'),
    solution: sol(crashMatrix),
    hints: ['Split the steps into done (`slice(0, i + 1)`) and rest at each crash point.'],
    explanation: 'Commit-after-effects gives duplicates at the effect crash points; commit-before-effects gives losses. The only table with all "ok" has idempotent effects before the commit, which is the design you want to arrive at out loud.',
    skills: ['delivery-semantics'],
    reviewOf: ref(M, 'end-to-end-semantics', 'run-pipeline'),
  }),
  fnEx({
    slug: 'dedupe-horizon',
    title: 'Is the dedupe window long enough?',
    prompt: 'Export `dedupeHorizon({ retentionMs, producerRetryMs, redeliveryMs, replayMs = 0 })`. The latest a duplicate can arrive after the first copy is `producerRetryMs + redeliveryMs + replayMs`. Return `{ ok, horizonMs, shortByMs }` where `ok` means retention covers the horizon and `shortByMs` is how much longer retention would need to be (0 when ok).',
    fn: 'dedupeHorizon',
    cases: [
      [{ retentionMs: 86400000, producerRetryMs: 3600000, redeliveryMs: 86400000 }],
      [{ retentionMs: 604800000, producerRetryMs: 3600000, redeliveryMs: 86400000, replayMs: 259200000 }],
      [{ retentionMs: 60000, producerRetryMs: 30000, redeliveryMs: 30000 }],
    ].map((args) => ({ args, expect: dedupeHorizon(...args) })),
    starter: S('dedupeHorizon({ retentionMs, producerRetryMs, redeliveryMs, replayMs = 0 })'),
    solution: sol(dedupeHorizon),
    hints: ['The windows stack: a producer retry can itself be redelivered later.'],
    explanation: 'A 24-hour dedupe table looks generous until you add the producer\'s one-hour retry window to the broker\'s 24-hour redelivery: the first case is short by exactly one hour. Include manual replays too, because an operator re-driving a dead-letter queue a week later is a duplicate source.',
    skills: ['delivery-semantics', 'idempotency'],
  }),
  fnEx({
    slug: 'keyed-processor',
    title: 'Park a poison key, keep the rest flowing',
    prompt:
      'Export `keyedProcessor(msgs, failingIds, maxAttempts)`. `msgs` are `{ id, key }` in log order; messages whose id is in `failingIds` fail every attempt. Process in order:\n\n' +
      '- If the message\'s key is already parked, append its id to that key\'s parked list (to keep per-key order) without attempting it.\n' +
      '- Else if it fails, it uses `maxAttempts` attempts and its key becomes parked with this id first.\n' +
      '- Else it is processed in 1 attempt.\n\n' +
      'Return `{ processed, parked, attempts }` (`parked` maps key to id list).',
    fn: 'keyedProcessor',
    cases: [
      [[{ id: 1, key: 'acct:a' }, { id: 2, key: 'acct:b' }, { id: 3, key: 'acct:a' }, { id: 4, key: 'acct:b' }, { id: 5, key: 'acct:c' }], [2], 3],
      [[{ id: 'm1', key: 'k' }, { id: 'm2', key: 'k' }], [], 5],
      [[{ id: 1, key: 'x' }, { id: 2, key: 'y' }, { id: 3, key: 'x' }], [1, 2], 2],
    ].map((args) => ({ args, expect: keyedProcessor(...args) })),
    starter: S('keyedProcessor(msgs, failingIds, maxAttempts)'),
    solution: sol(keyedProcessor),
    hints: ['Check "already parked" before "fails": later messages for a parked key must wait even if they would succeed.'],
    explanation: 'Parking the key, not just the message, preserves per-key order: message 4 for `acct:b` must not apply before the failed message 2. Other keys keep flowing, so one poison message cannot stall the partition. Course 27 covered partitions and consumer groups; this is the failure-handling piece on top.',
    skills: ['delivery-semantics', 'background-jobs'],
  }),
  outputEx({
    slug: 'output-chain-semantics',
    title: 'Three pipelines',
    code: code`
      function semantics(hops) {
        const lose = hops.some((h) => !h.retries);
        const dup = hops.some((h) => h.retries && !h.dedupe);
        return lose && dup ? 'no guarantee' : lose ? 'at-most-once' : dup ? 'at-least-once' : 'effectively-once';
      }
      const safe = { retries: true, dedupe: true };
      console.log('outbox -> broker -> inbox:', semantics([safe, safe]));
      console.log('outbox -> broker -> email API:', semantics([safe, { retries: true, dedupe: false }]));
      console.log('fire-and-forget -> inbox:', semantics([{ retries: false, dedupe: false }, safe]));
      console.log('fire-and-forget -> email API:', semantics([{ retries: false }, { retries: true, dedupe: false }]));`,
    hints: ['One hop without retries can lose; one retrying hop without dedupe can duplicate.'],
    explanation: 'Only the fully guarded chain is effectively-once. An email API without an idempotency key makes it at-least-once (duplicate emails). A fire-and-forget producer makes it at-most-once. With both weaknesses, there is no guarantee at all.',
  }),
  parsonsEx({
    slug: 'parsons-keyed-processor',
    title: 'Per-key parking',
    prompt: 'Arrange the lines into a processor that parks a failing key and everything after it for that key.',
    lines: [
      'function keyedProcessor(msgs, failing) {',
      '  const out = { processed: [], parked: {} };',
      '  for (const m of msgs) {',
      '    if (out.parked[m.key]) out.parked[m.key].push(m.id);',
      '    else if (failing.includes(m.id)) out.parked[m.key] = [m.id];',
      '    else out.processed.push(m.id);',
      '  }',
      '  return out;',
      '}',
    ],
    distractors: ['    else if (failing.includes(m.id)) continue;'],
    hints: ['The "already parked" check must come first.'],
    explanation: 'A parked key swallows its later messages in order; a new failure parks its key; everything else is processed. The distractor silently drops the failing message, turning a stuck key into data loss.',
    skills: ['delivery-semantics'],
  }),
  spotEx({
    slug: 'spot-dedupe-window',
    title: 'A duplicate charge a day later',
    prompt: 'Producers retry for up to 1 hour and the broker redelivers for up to 24 hours. With 24-hour retention, `dedupeHorizonOk(24h, 1h, 24h)` returns `true`, yet a duplicate arriving 24.5 hours after the first copy is charged twice. Click the buggy line.',
    code: code`
      function dedupeHorizonOk(retentionMs, producerRetryMs, redeliveryMs) {
        const horizon = Math.max(producerRetryMs, redeliveryMs);
        return retentionMs >= horizon;
      }`,
    bugLines: [2],
    hints: ['Can a producer retry itself be redelivered later?'],
    explanation: 'Line 2 takes the larger window, but the windows stack: a copy published near the end of the producer\'s retry hour can be redelivered for 24 hours after that. The horizon is the sum, 25 hours, so 24-hour retention is an hour short.',
    skills: ['delivery-semantics', 'debugging'],
  }),
  matchEx({
    slug: 'match-delivery',
    title: 'Configuration and its guarantee',
    prompt: 'Match each pipeline configuration with what it guarantees.',
    pairs: [
      ['No retries on some hop', 'Messages can be lost'],
      ['Retries without dedupe', 'Duplicates are possible'],
      ['Retries plus an idempotent receiver', 'Each effect happens once'],
      ['Commit the offset before processing', 'A crash skips the message'],
      ['Commit the offset after processing', 'A crash replays the message'],
    ],
    hints: ['Retries prevent loss; dedupe prevents duplicates.'],
    explanation: 'Retries and dedupe are independent controls: retries remove loss, dedupe removes duplicates, and only both together give effectively-once effects. Commit order just chooses which failure you get when a crash happens mid-message.',
  }),
  fillEx({
    slug: 'fill-delivery-rules',
    title: 'Delivery rules of thumb',
    mode: 'text',
    prompt: 'Fill in the three rules.',
    template: '"Exactly once" describes ___, not delivery. Dedupe retention must be ___ than the redelivery horizon. A chain is only as strong as its weakest ___.',
    blanks: [['effects', 'side effects', 'side-effects'], ['longer', 'greater', 'larger'], ['hop', 'link', 'step']],
    hints: ['Think about what the user can observe.'],
    explanation: 'The network can always redeliver; what you can guarantee is that the effect happens once. That needs dedupe that outlives every redelivery path, on every hop.',
  }),
  codeEx({
    slug: 'run-pipeline',
    title: 'Challenge: a pipeline under faults',
    difficulty: 3,
    prompt:
      'Export `runPipeline(msgs, faults, { dedupe = true } = {})`. This is a **simulation** of producer -> broker log -> consumer with an inbox. `msgs` are `{ id }`; `faults` may contain id lists `publishFails`, `ackLost`, `redeliver`, `crashAfterEffect` (missing lists are empty).\n\n' +
      '1. **Publish**, in order: a `publishFails` id\'s first attempt is lost and the retry stores one copy (2 publishes). An `ackLost` id is stored, its ack is lost, and the retry stores a **second** copy (2 publishes). Otherwise 1 publish, 1 copy.\n' +
      '2. **Deliver** each log copy in order. After a copy of a `redeliver` id is handled, it is delivered once more immediately (only the first time that id is delivered this way).\n' +
      '3. **Handle** a delivery: count it. If `dedupe` and the inbox has the id, count it as `deduped` and stop. Otherwise apply the effect (`effects[id] += 1`) and, if `dedupe`, record the id in the inbox **in the same transaction**. If the id is in `crashAfterEffect` and has not crashed yet, the consumer crashes before acking, so the same message is handled again immediately.\n\n' +
      'Return `{ effects, publishes, deliveries, deduped }`.',
    starter: S('runPipeline(msgs, faults, { dedupe = true } = {})'),
    solution: sol(runPipeline),
    tests: [
      t('every fault at once, each effect exactly once', has('runPipeline') + `
        const msgs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
        const faults = { publishFails: ['a'], ackLost: ['b'], redeliver: ['c', 'b'], crashAfterEffect: ['d', 'b'] };
        const r = mod.runPipeline(msgs, faults);
        assert.deepStrictEqual(r.effects, { a: 1, b: 1, c: 1, d: 1 });
        assert.deepStrictEqual(r, ${JSON.stringify(runPipeline([{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }], { publishFails: ['a'], ackLost: ['b'], redeliver: ['c', 'b'], crashAfterEffect: ['d', 'b'] }))});`),
      t('without the inbox, duplicates leak through', has('runPipeline') + `
        const msgs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];
        const faults = { publishFails: ['a'], ackLost: ['b'], redeliver: ['c'], crashAfterEffect: ['d'] };
        const r = mod.runPipeline(msgs, faults, { dedupe: false });
        assert.deepStrictEqual(r, ${JSON.stringify(runPipeline([{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }], { publishFails: ['a'], ackLost: ['b'], redeliver: ['c'], crashAfterEffect: ['d'] }, { dedupe: false }))});
        assert.deepStrictEqual(r.effects, { a: 1, b: 2, c: 2, d: 2 });`),
      t('no faults is the boring case', has('runPipeline') + `
        assert.deepStrictEqual(mod.runPipeline([{ id: 1 }, { id: 2 }], {}), { effects: { 1: 1, 2: 1 }, publishes: 2, deliveries: 2, deduped: 0 });`),
    ],
    hints: ['Build the broker log first, then deliver it.', 'Write `handle(m)` as a function; a crash after the effect just calls it again once.', 'Track which ids already crashed or were redelivered so each fault fires once.'],
    explanation: 'Producer retries remove loss but add copies; broker redelivery and consumer crashes add more. The inbox, committed in the same transaction as the effect, turns all of them into "deduped" deliveries, so the effect count is exactly 1 per id. Turning dedupe off shows each fault\'s duplicate: this is the end-to-end argument in one run.',
    skills: ['delivery-semantics', 'idempotency'],
  }),
]);

// ---------- Lesson 2: sagas, choreography and 2PC ----------

const sagas = lesson('sagas-2pc', 'Sagas, choreography and 2PC', `
## Start with the boundary, then pick the mechanism

Before choosing a saga, ask whether you need one. An **aggregate** is the set of data one transaction owns. An invariant that lives inside one aggregate ("order total equals the sum of its lines") is enforced by a local transaction. An invariant that spans aggregates or services ("stock reserved for every paid order") cannot be, so you either **move the boundary** (if it must hold instantly) or accept eventual consistency and coordinate with a **saga**.

A saga is a sequence of local transactions, each with a **compensation** that semantically undoes it. Steps come in three kinds:

- **compensatable**: can be undone (release reserved stock, release a credit hold);
- **pivot**: the point of no return (charging the card); once it succeeds the saga only goes forward;
- **retriable**: after the pivot; guaranteed to succeed eventually, so you retry instead of compensating.

If a step before the pivot fails, compensate the completed compensatable steps **newest first**. If a step times out you do not know whether it happened, so its compensation must be safe to run either way, and a timed-out *pivot* is **in doubt**: query the participant (by idempotency key) before deciding. Persist saga state so a crashed orchestrator can resume, and mark records \`PENDING\` while a saga is in flight (a *semantic lock*) so other requests do not act on half-finished work.

Course 26's systems view built a \`runSaga\` executor with retries and compensation; this lesson adds the pivot rule, timeouts, crash recovery and the alternatives:

- **Choreography**: services react to each other's events; no central brain, but the flow is implicit and cycles are easy to create.
- **2PC**: a coordinator asks everyone to *prepare*, then tells them to commit. If it dies after the votes, prepared participants are **in doubt** and must hold locks until it recovers. Fine inside one database cluster; a poor fit across HTTP services.

Every step sends its messages through an outbox (courses 29 and 40), or the saga itself becomes a dual write.

> **How this comes up in the interview**
> - "Order, payment and shipping are separate services. How do you keep them consistent?" Saga with an orchestrator, the pivot named, compensations listed, outbox for messages.
> - "Why not a distributed transaction?" 2PC blocks on coordinator failure and couples availability; say when it is acceptable.

### Worked example: which steps to undo

\`\`\`js
function compensationsFor(steps, failedIndex) {
  if (steps[failedIndex].type === 'retriable') return { action: 'retry', undo: [] };
  const before = steps.slice(0, failedIndex);                       // completed steps
  if (before.some((s) => s.type === 'pivot')) return { action: 'stuck', undo: [] };
  const undo = before.filter((s) => s.type === 'compensatable').map((s) => s.name).reverse();
  return { action: 'compensate', undo };                            // newest first
}
\`\`\`

A retriable step is retried, never compensated. If the pivot already succeeded, a non-retriable failure after it is a design error: alert a human rather than pretend to undo a charge. Otherwise undo the completed compensatable steps in reverse order, because later steps may depend on earlier ones (release the credit hold before releasing the stock). The orchestrator, broker and participants here are **simulations**.

### Common mistakes

- Compensating forward (oldest first), or compensating steps that never completed.
- Putting a non-retriable step after the pivot.
- Treating a timeout as a failure and compensating a charge that may have succeeded.
- Choreographing a long flow until nobody can say what happens after "payment failed".
`, [
  quiz({
    slug: 'quiz-pivot',
    prompt: 'An order saga runs reserve-stock, hold-credit, charge-card, create-shipment. Why is charge-card the pivot step?',
    options: [
      'After it succeeds the saga only moves forward; before it, failures are compensated',
      'It is the slowest step, so it goes in the middle',
      'It is the first step that writes to a database',
      'It is the only step that can be retried',
    ],
    answer: 0,
    hints: ['What would "undoing" a successful charge mean for the customer?'],
    explanation: 'The pivot is the point of no return. Steps before it are compensatable (release stock and holds); steps after it are retriable (shipment creation will eventually succeed). That split decides what every failure does.',
  }),
  flashcard({
    slug: 'card-step-kinds',
    front: 'Define compensatable, pivot and retriable saga steps.',
    back: '**Compensatable**: has a semantic undo and comes before the pivot. **Pivot**: the point of no return; if it succeeds the saga completes. **Retriable**: after the pivot, retried until it succeeds instead of being compensated.',
    explanation: 'Classifying steps is the first thing to do when designing a saga out loud.',
  }),
  stepsEx({
    slug: 'worked-order-saga',
    title: 'Design the order saga',
    prompt: 'Design the saga for: reserve stock (inventory service), charge the card (payment service), create the shipment (shipping service). The orchestrator lives in the order service.',
    steps: [
      { text: 'Classify the steps. Reserve stock can be released: compensatable. The charge is the point of no return: pivot. Shipment creation can be retried until it works: retriable. The order row is created as `PENDING` (a semantic lock) so the UI and other requests know it is in flight.',
        question: 'The charge is declined. What does the orchestrator do?', options: ['Release the reservation, then mark the order FAILED', 'Retry the charge forever until the card finally succeeds', 'Create the shipment anyway'], answer: 0 },
      { text: 'A declined charge is a failure before the pivot completed, so compensate the completed compensatable steps newest first: release the stock reservation, then mark the order FAILED.',
        question: 'The payment call times out with no answer. What now?', options: ['Look up the charge by its idempotency key before deciding', 'Release the stock immediately', 'Charge again with a new idempotency key to be sure it went through'], answer: 0 },
      { text: 'A timed-out pivot is in doubt: the card may have been charged. Query by the idempotency key (the saga id). If it was charged, continue to shipping; if not, compensate. Never retry with a new key.',
        question: 'The orchestrator crashes after the charge succeeded. How does it resume?', options: ['Reload the saga log and send the next command', 'Start the saga over from reserve-stock with the same order id', 'Refund and start over'], answer: 0 },
      { text: 'Saga state is persisted per step (in the same transaction as the outbox message that sends the next command). On restart it reads the log, sees charge done, and retries create-shipment, which must be idempotent. Summary to say out loud: classify steps, name the pivot, compensate newest first before it, retry after it, persist state with an outbox, and treat timeouts as "unknown".' },
    ],
    hints: ['Find the point of no return first.'],
    explanation: 'This is the model answer shape for any multi-service write: step kinds, failure handling on each side of the pivot, timeouts as uncertainty, and persistence for crash recovery. The outbox keeps each step\'s state change and its outgoing command atomic.',
    skills: ['distributed-transactions'],
    reviewOf: ref(M, 'sagas-2pc', 'written-order-saga'),
  }),
  codeEx({
    slug: 'crossing-invariants',
    title: 'Which invariants cross a boundary?',
    prompt:
      'Export `crossingInvariants(invariants, aggregates)`. `aggregates` maps an aggregate name to the entity names it owns; `invariants` are `{ name, entities, instant }`. For each invariant (in order) find the sorted distinct aggregates owning its entities and return `{ name, aggregates, verdict }`:\n\n' +
      '- one aggregate -> `\'single-transaction\'`;\n- several and `instant` -> `\'move-boundary\'` (it must hold at every moment, so the entities belong together or need a synchronous check);\n- several and not instant -> `\'saga\'`.\n\n' +
      'Throw `Error(\'unknown entity: <name>\')` for an entity no aggregate owns.',
    starter: S('crossingInvariants(invariants, aggregates)'),
    solution: sol(crossingInvariants),
    tests: [
      t('classifies an order domain', has('crossingInvariants') + `
        const aggregates = { order: ['order', 'orderLine'], inventory: ['stockItem'], payment: ['charge'], account: ['customer'] };
        const invariants = [
          { name: 'total matches lines', entities: ['order', 'orderLine'], instant: true },
          { name: 'stock reserved for paid orders', entities: ['order', 'stockItem', 'charge'], instant: false },
          { name: 'credit limit never exceeded', entities: ['customer', 'order'], instant: true },
        ];
        assert.deepStrictEqual(mod.crossingInvariants(invariants, aggregates), [
          { name: 'total matches lines', aggregates: ['order'], verdict: 'single-transaction' },
          { name: 'stock reserved for paid orders', aggregates: ['inventory', 'order', 'payment'], verdict: 'saga' },
          { name: 'credit limit never exceeded', aggregates: ['account', 'order'], verdict: 'move-boundary' },
        ]);`),
      t('unknown entities are an error', has('crossingInvariants') + `
        assert.deepStrictEqual(mod.crossingInvariants([{ name: 'x', entities: ['a'], instant: false }], { agg: ['a'] }), [{ name: 'x', aggregates: ['agg'], verdict: 'single-transaction' }]);
        assert.throws(() => mod.crossingInvariants([{ name: 'y', entities: ['ghost'], instant: true }], { agg: ['a'] }), /unknown entity: ghost/);`),
    ],
    hints: ['Build an entity -> aggregate map first.', 'A Set dedupes aggregates; sort after spreading it.'],
    explanation: 'This is the "saga vs one transaction" question answered before any mechanism: an invariant inside one aggregate gets a transaction; one that may lag gets a saga; one that must hold instantly across aggregates means the boundary is wrong (or you need a synchronous reservation). Saying which invariants are which is a strong opener in a design review.',
    skills: ['distributed-transactions', 'service-boundaries'],
  }),
  fnEx({
    slug: 'compensations-for',
    title: 'Compensations and the pivot rule',
    prompt:
      'Export `compensationsFor(steps, failedIndex)`. `steps` are `{ name, type }` with type `\'compensatable\'`, `\'pivot\'` or `\'retriable\'`; `failedIndex` is the step that failed (earlier steps completed). Return `{ action, undo }`:\n\n' +
      '1. failed step is retriable -> `{ action: \'retry\', undo: [] }`;\n2. a pivot completed before it -> `{ action: \'stuck\', undo: [] }` (you cannot undo past the point of no return);\n3. otherwise `{ action: \'compensate\', undo }` with the completed compensatable step names, **newest first**.',
    fn: 'compensationsFor',
    cases: [
      [ORDER_DEF, 1],
      [ORDER_DEF, 2],
      [ORDER_DEF, 3],
      [BAD_DEF, 2],
      [ORDER_DEF, 0],
    ].map((args) => ({ args, expect: compensationsFor(...args) })),
    starter: S('compensationsFor(steps, failedIndex)'),
    solution: sol(compensationsFor),
    hints: ['Check retriable first, then whether a pivot is behind you.'],
    explanation: 'A failed charge releases the credit hold, then the stock: newest first. A failed shipment is retried. An invoice step after the pivot that fails without being retriable is "stuck": the design put a compensatable step past the point of no return, and the honest answer is to alert a human.',
    skills: ['distributed-transactions'],
    reviewOf: ref(M, 'sagas-2pc', 'resume-saga'),
  }),
  [[S3, { type: 'succeeded', step: 'create-shipment' }], [S3, { type: 'failed', step: 'create-shipment' }], [S2, { type: 'failed', step: 'charge-card' }], [S1, { type: 'timedOut', step: 'hold-credit' }], [{ steps: [{ name: 'a', type: 'compensatable' }, { name: 'p', type: 'pivot' }, { name: 'z', type: 'compensatable' }], next: 2, completed: ['a', 'p'], status: 'running' }, { type: 'failed', step: 'z' }]].reduce((ex, args) => withFrozenInputs(ex, 'sagaReducer', args), fnEx({
    slug: 'saga-reducer',
    title: 'A saga orchestrator reducer',
    prompt:
      'Export `sagaReducer(state, event)`. `state` is `{ steps, next, completed, status }` (`steps` as in `compensationsFor`, `next` = index of the running step, `status` = `\'running\'` while active). `event` is `{ type: \'succeeded\'|\'failed\'|\'timedOut\', step }`. Return `{ state, commands }` without mutating the input:\n\n' +
      '1. Ignore the event (same state, no commands) unless status is `\'running\'` and `event.step` is the current step (this makes redelivered events harmless).\n' +
      '2. `succeeded`: append the step to `completed`, advance `next`; command `\'do:<next step>\'`, or status `\'done\'` and no commands after the last step.\n' +
      '3. `timedOut` on a **pivot**: status `\'in-doubt\'`, command `\'check:<step>\'`.\n' +
      '4. Otherwise use the `compensationsFor` rule at the current index: `retry` -> `[\'do:<step>\']`; `stuck` -> status `\'stuck\'`, `[\'alert:<step>\']`; `compensate` -> status `\'compensating\'` and `\'undo:<name>\'` commands, where a **timed-out** compensatable step\'s own undo comes first (it may have happened).',
    fn: 'sagaReducer',
    cases: [
      [S0, { type: 'succeeded', step: 'reserve-stock' }],
      [S1, { type: 'succeeded', step: 'reserve-stock' }],
      [S2, { type: 'failed', step: 'charge-card' }],
      [S2, { type: 'timedOut', step: 'charge-card' }],
      [S1, { type: 'timedOut', step: 'hold-credit' }],
      [S3, { type: 'failed', step: 'create-shipment' }],
      [S3, { type: 'succeeded', step: 'create-shipment' }],
    ].map((args) => ({ args, expect: sagaReducer(...args) })),
    starter: S('sagaReducer(state, event)'),
    solution: sol(sagaReducer, compensationsFor),
    hints: ['Guard first: wrong step or not running means no change.', 'Reuse `compensationsFor(state.steps, state.next)`.'],
    explanation: 'The reducer is the orchestrator\'s brain with persistence left to the caller: store the returned state and send the commands through an outbox in one transaction. Ignoring events for other steps makes duplicates safe, and the timeout rules encode "unknown" honestly: a timed-out hold may have happened, so release it; a timed-out charge must be checked, not guessed.',
    skills: ['distributed-transactions', 'reducers'],
  })),
  fnEx({
    slug: 'two-phase-commit',
    title: 'Two-phase commit outcomes',
    prompt:
      'Export `twoPhaseCommit(votes, crashAt)`. `votes` maps participant to `\'yes\'` or `\'no\'`; the decision is commit only if all vote yes. `crashAt` is when the coordinator crashes: `null` (never), `\'before-prepare\'`, `\'after-votes\'` (before logging a decision), or `\'after-decision\'` (decision logged, not yet sent). Return `{ now, afterRecovery }`, each mapping every participant to `\'committed\'`, `\'aborted\'` or `\'in-doubt\'`:\n\n' +
      '- `null`: everyone gets the decision, now and after.\n- `before-prepare`: nobody prepared; all abort.\n- `after-votes`: yes-voters are in doubt now (no-voters already aborted); recovery finds no decision and aborts all.\n- `after-decision`: yes-voters in doubt now; recovery applies the logged decision to all.',
    fn: 'twoPhaseCommit',
    cases: [
      [{ orders: 'yes', billing: 'yes' }, null],
      [{ orders: 'yes', billing: 'no' }, null],
      [{ orders: 'yes', billing: 'yes', stock: 'yes' }, 'after-votes'],
      [{ orders: 'yes', billing: 'yes' }, 'after-decision'],
      [{ orders: 'yes', billing: 'no' }, 'after-decision'],
      [{ a: 'yes' }, 'before-prepare'],
    ].map((args) => ({ args, expect: twoPhaseCommit(...args) })),
    starter: S('twoPhaseCommit(votes, crashAt)'),
    solution: sol(twoPhaseCommit),
    hints: ['A prepared (yes) participant cannot decide alone; a no-voter can abort at once.'],
    explanation: 'The "in-doubt" rows are why 2PC is called blocking: a participant that voted yes holds its locks and waits for a coordinator that may be down for minutes. Inside one database cluster with a highly available coordinator that is acceptable; across independently deployed HTTP services it couples everyone\'s availability to the coordinator.',
    skills: ['distributed-transactions'],
  }),
  fnEx({
    slug: 'choose-txn-strategy',
    title: 'Local transaction, saga or 2PC?',
    prompt:
      'Export `chooseTxnStrategy(s)` where `s` is `{ databases, services, crossesHttp, xaSupported, needsAtomicVisibility }`. First matching rule, returning `{ strategy, reason }`:\n\n' +
      '1. one database and one service -> `\'local-transaction\'`, `\'one database can commit it atomically\'`\n' +
      '2. `crossesHttp` -> `\'saga-with-outbox\'`, `\'services over HTTP cannot hold locks for each other\'`\n' +
      '3. `needsAtomicVisibility` and `xaSupported` -> `\'2pc\'`, `\'every participant supports prepare and atomic visibility is required\'`\n' +
      '4. otherwise `\'saga-with-outbox\'`, `\'compensations are cheaper than distributed locks\'`',
    fn: 'chooseTxnStrategy',
    cases: [
      { databases: 1, services: 1, crossesHttp: false, xaSupported: false, needsAtomicVisibility: true },
      { databases: 3, services: 3, crossesHttp: true, xaSupported: true, needsAtomicVisibility: true },
      { databases: 2, services: 1, crossesHttp: false, xaSupported: true, needsAtomicVisibility: true },
      { databases: 2, services: 1, crossesHttp: false, xaSupported: false, needsAtomicVisibility: true },
      { databases: 1, services: 1, crossesHttp: true, xaSupported: false, needsAtomicVisibility: false },
    ].map((s) => ({ args: [s], expect: chooseTxnStrategy(s) })),
    starter: S('chooseTxnStrategy(s)'),
    solution: sol(chooseTxnStrategy),
    hints: ['HTTP between services rules out 2PC before anything else is considered.'],
    explanation: 'The default for one database is a plain transaction, and it is worth saying first: many "distributed transaction" questions dissolve once data that changes together lives together. 2PC is reserved for participants that genuinely support prepare (like two databases under one transaction manager) when partial visibility is unacceptable.',
    skills: ['distributed-transactions', 'architecture-decisions'],
  }),
  fnEx({
    slug: 'trace-choreography',
    title: 'Trace a choreography',
    prompt:
      'Export `traceChoreography(handlers, start)`. `handlers` maps an event type to `{ service, emits }` (the events that handler publishes). Starting from `start`, do a depth-first walk: for each handled event, record each `[event, emitted]` edge in order and recurse into the emitted event. Keep the current path: reaching an event already on it sets `cycle: true` and stops that branch. Expand each event at most once (a visited set), so the walk always terminates. Events with no handler go to `unhandled` (sorted, distinct). Return `{ flow, unhandled, cycle }`.',
    fn: 'traceChoreography',
    cases: [
      [{ OrderPlaced: { service: 'inventory', emits: ['StockReserved'] }, StockReserved: { service: 'payment', emits: ['PaymentCaptured'] }, PaymentCaptured: { service: 'shipping', emits: ['ShipmentCreated'] } }, 'OrderPlaced'],
      [{ OrderPlaced: { service: 'inventory', emits: ['StockReserved', 'StockFailed'] }, StockFailed: { service: 'orders', emits: ['OrderCancelled'] }, OrderCancelled: { service: 'payment', emits: ['RefundIssued'] }, RefundIssued: { service: 'orders', emits: ['OrderCancelled'] } }, 'OrderPlaced'],
      [{}, 'Ping'],
    ].map((args) => ({ args, expect: traceChoreography(...args) })),
    starter: S('traceChoreography(handlers, start)'),
    solution: sol(traceChoreography),
    hints: ['Pass the current path (stack) down the recursion; keep a separate expanded set.', 'An event on the current path is a cycle; one merely expanded before is not.'],
    explanation: 'The second flow loops: cancelling refunds, and the refund handler cancels again. Nobody designed that cycle; it emerged because each service only knows its own handlers. Tracing the event graph is how you review a choreography, and it is often the argument for an orchestrator once a flow has more than three or four steps.',
    skills: ['distributed-transactions', 'event-driven'],
  }),
  writtenEx({
    slug: 'written-order-saga',
    title: 'Mock answer (senior): the order saga under failure',
    difficulty: 3,
    prompt: 'Interviewer: **"Order, payment and shipping are separate services with their own databases. Walk me through placing an order, and tell me what happens when each step fails, times out, or the orchestrator crashes."** Write your spoken answer (10 to 14 sentences).',
    starter: 'Why not one transaction:\n\nSteps and their kinds:\n\nFailure before the pivot:\n\nTimeouts:\n\nCrash recovery:\n\nWhat the user sees:\n',
    solution:
      'These three databases cannot share a transaction, and 2PC across HTTP services would make every order depend on a coordinator holding locks, so I would use an orchestrated saga owned by the order service. The order is inserted as PENDING with a saga id, and the saga state plus the first command go into an outbox in the same transaction. Step one reserves stock (compensatable: release). Step two charges the card with the saga id as the idempotency key; that is the pivot. Step three creates the shipment, which is retriable: shipping can be down for an hour and we keep retrying with backoff. If the charge is declined, we release the reservation and mark the order FAILED; compensations run newest first and are idempotent. If the charge times out, we do not know the outcome, so we query the payment service by idempotency key, and only compensate if it confirms no charge. If the orchestrator crashes, it reloads the saga log on restart and resends the next command, which is safe because every participant dedupes by saga id. Reservations carry a TTL so a saga that dies silently does not hold stock forever, and a sweeper alerts on sagas stuck in one state longer than, say, ten minutes. The user sees "order received" immediately and an email when it is confirmed; the PENDING status is a semantic lock so they cannot cancel half-way through charging. I would choreograph only very short flows; with three services and compensations, the orchestrator keeps the flow readable and testable.',
    rubric: rubric([
      ['mid-why-saga', 'Mid bar: Explains why a single transaction or 2PC does not fit and chooses a saga.'],
      ['mid-steps', 'Mid bar: Classifies each step (compensatable, pivot, retriable) and names the pivot.'],
      ['mid-compensate', 'Mid bar: Describes compensation order (newest first) for a failure before the pivot.'],
      ['mid-idempotent', 'Mid bar: Makes steps idempotent with a saga id or idempotency key.'],
      ['senior-timeout', 'Senior bar: Treats a timed-out pivot as unknown and resolves it by querying, not by compensating.'],
      ['senior-recovery', 'Senior bar: Persists saga state with an outbox and explains crash recovery plus stuck-saga detection.'],
      ['senior-ux', 'Senior bar: Covers what the user sees (PENDING as a semantic lock, confirmation later) and reservation TTLs.'],
    ]),
    hints: ['Name the pivot early.', 'Timeouts mean "unknown", not "failed".'],
    explanation: 'Mid answers get the saga shape right. Senior answers handle the uncomfortable cases explicitly: the timed-out charge, the crashed orchestrator, the saga that silently stops, and the user experience while it is in flight.',
    skills: ['distributed-transactions', 'senior-signals'],
  }),
  outputEx({
    slug: 'output-compensation-plan',
    title: 'What each failure triggers',
    code: code`
      const steps = [
        { name: 'reserve', type: 'compensatable' },
        { name: 'hold-credit', type: 'compensatable' },
        { name: 'charge', type: 'pivot' },
        { name: 'ship', type: 'retriable' },
      ];
      function plan(failedIndex) {
        const failed = steps[failedIndex];
        const before = steps.slice(0, failedIndex);
        if (failed.type === 'retriable') return 'retry ' + failed.name;
        if (before.some((s) => s.type === 'pivot')) return 'stuck: alert a human';
        return 'undo ' + before.filter((s) => s.type === 'compensatable').map((s) => s.name).reverse().join(', ');
      }
      for (let i = 1; i < steps.length; i++) console.log(steps[i].name + ' fails ->', plan(i));`,
    hints: ['Compensations run newest first; the step after the pivot is retried.'],
    explanation: 'A failed credit hold undoes only the reservation. A failed charge undoes the hold, then the reservation. A failed shipment is after the pivot and retriable, so it is retried rather than compensated.',
  }),
  parsonsEx({
    slug: 'parsons-undo-commands',
    title: 'Build the undo commands',
    prompt: 'Arrange the lines into `undoCommands(steps, failedIndex)`, which lists compensations for a failure before the pivot.',
    lines: [
      'function undoCommands(steps, failedIndex) {',
      '  const before = steps.slice(0, failedIndex);',
      "  const done = before.filter((s) => s.type === 'compensatable');",
      '  const names = done.map((s) => s.name);',
      '  const newestFirst = names.reverse();',
      "  return newestFirst.map((n) => 'undo:' + n);",
      '}',
    ],
    distractors: ['  const before = steps.slice(0, failedIndex + 1);'],
    hints: ['The failed step never completed, so it has nothing to undo.'],
    explanation: 'Take the completed steps, keep the compensatable ones, and emit their undos newest first. The distractor includes the failed step itself, which would try to undo something that never happened.',
    skills: ['distributed-transactions'],
  }),
  spotEx({
    slug: 'spot-duplicate-event',
    title: 'A redelivered event skips the charge',
    prompt: 'The broker redelivers `{ type: \'succeeded\', step: \'reserve\' }` while the saga is already waiting on `charge`. The saga advances twice and sends `do:ship` without ever charging. Click the buggy line.',
    code: code`
      function sagaReducer(state, event) {
        const step = state.steps[state.next];
        if (state.status !== 'running') return { state, commands: [] };
        if (event.type === 'succeeded') {
          const next = state.next + 1;
          return { state: { ...state, next }, commands: ['do:' + state.steps[next].name] };
        }
        return { state: { ...state, status: 'compensating' }, commands: [] };
      }`,
    bugLines: [3],
    hints: ['Which event is this reducer allowed to act on?'],
    explanation: 'Line 3 only checks the status, so any `succeeded` event advances the saga, including a duplicate for an earlier step. It must also ignore events whose `step` is not the current one (`|| event.step !== step.name`). With at-least-once delivery, every saga reducer has to be idempotent like this.',
    skills: ['distributed-transactions', 'debugging'],
  }),
  codeEx({
    slug: 'resume-saga',
    title: 'Challenge: resume a saga after a crash',
    difficulty: 3,
    prompt:
      'Export `resumeSaga(log, def)`. `def` is the saga definition `[{ name, type }]` (types as before). `log` is the persisted history `[{ step, status }]` with status `\'started\'`, `\'done\'`, `\'failed\'` or `\'compensated\'`. Replay the log in order:\n\n' +
      '1. `done` marks a step completed; `compensated` marks it undone.\n' +
      '2. `failed` on a **retriable** step changes nothing (it will be retried). The first `failed` on any other step switches the saga to `\'stuck\'` if a pivot had already completed, else to `\'compensating\'`.\n\n' +
      'Then return `{ status, next, uncertain }`:\n' +
      '- stuck -> `{ status: \'stuck\', next: [\'alert:<failed step>\'], uncertain: null }`;\n' +
      '- compensating -> the completed compensatable steps not yet compensated, newest first (by definition order): `next: [\'undo:<first of them>\']` with status `\'compensating\'`, or status `\'compensated\'` with `next: []` when none remain; `uncertain: null`;\n' +
      '- otherwise the first definition step not completed: `{ status: \'running\', next: [\'do:<it>\'], uncertain }` where `uncertain` is its name if its **last** log entry is `started` (it crashed mid-step, so it must be idempotent), else `null`; or `{ status: \'done\', next: [], uncertain: null }` if every step completed.',
    starter: S('resumeSaga(log, def)'),
    solution: sol(resumeSaga),
    tests: [
      t('a crash mid-step reruns it and flags it uncertain', has('resumeSaga') + `
        const def = ${JSON.stringify(ORDER_DEF)};
        const log = [{ step: 'reserve-stock', status: 'started' }, { step: 'reserve-stock', status: 'done' }, { step: 'hold-credit', status: 'started' }];
        assert.deepStrictEqual(mod.resumeSaga(log, def), { status: 'running', next: ['do:hold-credit'], uncertain: 'hold-credit' });
        assert.deepStrictEqual(mod.resumeSaga([], def), { status: 'running', next: ['do:reserve-stock'], uncertain: null });`),
      t('compensation resumes newest first', has('resumeSaga') + `
        const def = ${JSON.stringify(ORDER_DEF)};
        const base = [{ step: 'reserve-stock', status: 'done' }, { step: 'hold-credit', status: 'done' }, { step: 'charge-card', status: 'started' }, { step: 'charge-card', status: 'failed' }];
        assert.deepStrictEqual(mod.resumeSaga(base, def), { status: 'compensating', next: ['undo:hold-credit'], uncertain: null });
        const one = [...base, { step: 'hold-credit', status: 'compensated' }];
        assert.deepStrictEqual(mod.resumeSaga(one, def), { status: 'compensating', next: ['undo:reserve-stock'], uncertain: null });
        assert.deepStrictEqual(mod.resumeSaga([...one, { step: 'reserve-stock', status: 'compensated' }], def), { status: 'compensated', next: [], uncertain: null });`),
      t('after the pivot: retry forward or get stuck', has('resumeSaga') + `
        const def = ${JSON.stringify(ORDER_DEF)};
        const log = [{ step: 'reserve-stock', status: 'done' }, { step: 'hold-credit', status: 'done' }, { step: 'charge-card', status: 'done' }, { step: 'create-shipment', status: 'started' }, { step: 'create-shipment', status: 'failed' }];
        assert.deepStrictEqual(mod.resumeSaga(log, def), { status: 'running', next: ['do:create-shipment'], uncertain: null });
        const full = [...log, { step: 'create-shipment', status: 'started' }, { step: 'create-shipment', status: 'done' }];
        assert.deepStrictEqual(mod.resumeSaga(full, def), { status: 'done', next: [], uncertain: null });
        const bad = ${JSON.stringify(BAD_DEF)};
        const stuck = [{ step: 'reserve-stock', status: 'done' }, { step: 'charge-card', status: 'done' }, { step: 'send-invoice', status: 'failed' }];
        assert.deepStrictEqual(mod.resumeSaga(stuck, bad), { status: 'stuck', next: ['alert:send-invoice'], uncertain: null });`),
    ],
    hints: ['Replay once, collecting completed, compensated, the last status per step, and the mode.', 'Decide "stuck" at the moment of failure: was a pivot already completed?', 'For compensation, filter the definition, then reverse.'],
    explanation: 'Resuming from a log is what makes an orchestrator crash-safe: no in-memory state matters, only what was persisted. The uncertain flag is the honest part: a step that started but never recorded an outcome may or may not have happened, so it is re-sent and must be idempotent. Course 26\'s `runSaga` executed a saga in one go; this is the recovery path a production orchestrator spends its life in.',
    skills: ['distributed-transactions'],
  }),
]);

export default module_(M, 'Delivery Semantics & Sagas', [semantics, sagas]);
