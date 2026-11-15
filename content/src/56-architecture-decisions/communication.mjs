import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S } from './_ad.mjs';

const M = 'communication';

// ---------- build-time references ----------

const pct = (p) => Math.round(p * 1e6) / 1e4;

function classifyRef(call, budgetMs = 1000) {
  if (!call.userWaits) return 'async';
  if (!call.needsDecision) return 'async';
  if (call.durationMs <= budgetMs) return 'sync';
  return 'async-with-status';
}

function pathRef(flow) {
  let p = flow.entry;
  for (const c of flow.calls) if (c.mode === 'sync') p *= c.availability;
  return pct(p);
}

function outageRef(arrivals, outage, mode, drainPerTick) {
  const down = (t) => t >= outage.start && t < outage.end;
  if (mode === 'sync') {
    let failed = 0;
    arrivals.forEach((n, t) => { if (down(t)) failed += n; });
    return { failed, delayed: 0, maxDelayTicks: 0 };
  }
  const queue = [];
  let delayed = 0;
  let maxDelay = 0;
  for (let t = 0; t < arrivals.length || queue.length; t++) {
    if (t < arrivals.length && arrivals[t] > 0) queue.push({ tick: t, count: arrivals[t] });
    if (down(t)) continue;
    let budget = drainPerTick;
    while (budget > 0 && queue.length) {
      const head = queue[0];
      const take = Math.min(budget, head.count);
      head.count -= take;
      budget -= take;
      const d = t - head.tick;
      if (d > 0) { delayed += take; maxDelay = Math.max(maxDelay, d); }
      if (head.count === 0) queue.shift();
    }
  }
  return { failed: 0, delayed, maxDelayTicks: maxDelay };
}

function planRef(flow, target) {
  const calls = flow.calls.map((c, i) => ({ ...c, i }));
  const avail = (chosen) => {
    let p = flow.entry;
    for (const c of calls) if (c.mode === 'sync' && !chosen.has(c.i)) p *= c.availability;
    return pct(p);
  };
  const chosen = new Set();
  let a = avail(chosen);
  const pool = calls.filter((c) => c.mode === 'sync' && c.sideEffect).sort((x, y) => x.availability - y.availability || x.i - y.i);
  for (const c of pool) {
    if (a >= target) break;
    chosen.add(c.i);
    a = avail(chosen);
  }
  if (a < target) return { makeAsync: null, availability: a };
  return { makeAsync: calls.filter((c) => chosen.has(c.i)).map((c) => c.name), availability: a };
}

function compatRef(oldS, newS) {
  const breaks = [];
  for (const [f, spec] of Object.entries(newS)) {
    if (!spec.required) continue;
    if (!(f in oldS)) breaks.push('backward:missing:' + f);
    else if (!oldS[f].required) breaks.push('backward:optional:' + f);
  }
  for (const [f, spec] of Object.entries(oldS)) {
    if (!spec.required) continue;
    if (!(f in newS)) breaks.push('forward:missing:' + f);
    else if (!newS[f].required) breaks.push('forward:optional:' + f);
  }
  for (const f of Object.keys(newS)) if (f in oldS && oldS[f].type !== newS[f].type) breaks.push('type:' + f);
  breaks.sort();
  const backward = !breaks.some((b) => b.startsWith('backward:') || b.startsWith('type:'));
  const forward = !breaks.some((b) => b.startsWith('forward:') || b.startsWith('type:'));
  return { backward, forward, breaks };
}

function orderRef(oldS, newS) {
  const { backward, forward } = compatRef(oldS, newS);
  if (backward && forward) return 'either';
  if (backward) return 'consumer-first';
  if (forward) return 'producer-first';
  return 'unsafe';
}

const OP_ORDER = {
  'add-optional': 'either', 'remove-optional': 'either',
  'add-required': 'producer-first', 'make-required': 'producer-first',
  'remove-required': 'consumer-first', 'make-optional': 'consumer-first',
  'change-type': 'unsafe',
};
function changesRef(changes) {
  const perChange = changes.map((c) => ({ field: c.field, op: c.op, order: OP_ORDER[c.op] }));
  const orders = new Set(perChange.map((c) => c.order));
  let overall = 'either';
  if (orders.has('unsafe') || (orders.has('producer-first') && orders.has('consumer-first'))) overall = 'unsafe';
  else if (orders.has('producer-first')) overall = 'producer-first';
  else if (orders.has('consumer-first')) overall = 'consumer-first';
  return { perChange, overall };
}

// ---------- fixtures ----------

const CHECKOUT = {
  entry: 0.9995,
  calls: [
    { name: 'auth', availability: 0.9995, mode: 'sync', sideEffect: false },
    { name: 'inventory', availability: 0.999, mode: 'sync', sideEffect: false },
    { name: 'payment', availability: 0.998, mode: 'sync', sideEffect: false },
    { name: 'email', availability: 0.99, mode: 'sync', sideEffect: true },
    { name: 'analytics', availability: 0.98, mode: 'sync', sideEffect: true },
    { name: 'loyalty', availability: 0.995, mode: 'sync', sideEffect: true },
    { name: 'audit', availability: 0.999, mode: 'async', sideEffect: true },
  ],
};

const V1 = { id: { type: 'string', required: true }, total: { type: 'number', required: true }, note: { type: 'string', required: false } };

// ---------- Lesson 1: sync and async boundaries ----------

const syncAsync = lesson('sync-async', 'Drawing sync and async boundaries', `
## Which calls should the user wait for?

A synchronous call couples the caller to the callee in time: **the caller's availability includes the callee's**. If checkout calls email, analytics and loyalty synchronously, an analytics outage fails checkouts. That is **temporal coupling**, and it is the main reason to move work behind a queue.

A rule of thumb that holds up in interviews:

- **The user needs the answer now** (is the card approved? is it in stock?) → synchronous, with a strict timeout and a fallback.
- **It is a side effect** (send the receipt, update search, award points) → asynchronous: publish an event or enqueue a job (the outbox pattern from course 29 makes this reliable).
- **The user needs a decision but it takes long** (a 2-minute export, a fraud review) → return **202 Accepted** with a status resource the client polls or subscribes to.

Async has costs too. Read models built from events lag, so the UI must handle "your order is placed, the receipt is on its way". And **request/response over a queue on the user path** (publish a message, then block waiting for a reply message) keeps all the coupling of sync and adds a broker in the middle.

When several services react to one event with no coordinator, that is **choreography**; a central workflow that tells each step what to do is **orchestration**. Choreography is loosely coupled but hard to trace; orchestration is easier to reason about and recover. Course 57 (sagas) covers when each fits; here the decision is only sync versus async per call.

### Worked example: only sync hops count

\`\`\`js
function pathAvailability(flow) {
  let p = flow.entry;                       // the service the user hits
  for (const c of flow.calls) {
    if (c.mode === 'sync') p *= c.availability;  // async calls do not fail the request
  }
  return Math.round(p * 1e6) / 1e4;         // percent, 4 decimals
}
\`\`\`

Line by line: start with the entry service, multiply in every call the request waits for, and skip calls that go through a queue, because a broken consumer delays the side effect instead of failing the request. Course 54 taught series availability; the new move is choosing **which** edges are in the series. Moving the three side effects (email 99%, analytics 98%, loyalty 99.5%) off the path raises checkout from about 96.1% to about 99.6%.

### Mid vs senior

| A mid answer says... | A senior answer adds... |
|---|---|
| "Send emails asynchronously." | Which calls the user needs now, and the availability number each choice buys. |
| "Use a queue for reliability." | How the event is published reliably (outbox) and what the user sees while it lags. |
| "Long work goes in the background." | The 202 + status resource contract, timeouts, and how a client recovers after a reload. |
| "Events decouple services." | The cost: harder tracing and ordering, and when orchestration is the better choice. |

### Common mistakes

- Making a call async when the response genuinely depends on it (charging the card), then confirming orders that later fail.
- Counting async hops in the availability chain, which hides the benefit of moving them.
- Waiting synchronously for a reply on a queue and calling it decoupled.
- Forgetting the staleness window: the user refreshes and their new order is "missing" from a lagging read model.
`, [
  quiz({
    slug: 'quiz-temporal-coupling',
    prompt: 'Checkout calls a recommendations service synchronously to log "items bought together". Recommendations is down for 20 minutes. What happens, and what is this called?',
    options: [
      'Checkouts fail for 20 minutes: temporal coupling, because the request waits on a call it does not need',
      'Nothing: HTTP calls retry forever until the service returns',
      'Checkouts still succeed but run slower while each call times out and retries: this is eventual consistency',
      'Only recommendations fail: services are isolated by definition',
    ],
    answer: 0,
    hints: ['Does the user need the result of that call to finish checkout?'],
    explanation: 'A synchronous dependency makes the caller only as available as the callee. Logging co-purchases is a side effect, so it belongs behind a queue: the outage then only delays the log.',
    skills: ['reliability'],
  }),
  flashcard({
    slug: 'card-202-status',
    front: 'What is the API pattern for work the user asked for but that takes minutes?',
    back: 'Return **202 Accepted** with a link to a status resource (`GET /exports/42`) that reports pending, done (with the result link) or failed. The client polls or subscribes; the work runs in a background job.',
    explanation: 'It keeps request threads short, survives client reloads, and makes failures visible as a state instead of a timeout.',
  }),
  stepsEx({
    slug: 'worked-checkout-boundaries',
    title: 'Drawing the boundaries for checkout',
    prompt: 'Checkout currently calls, in order: auth, inventory reserve, payment authorize, receipt email, analytics, loyalty points. The interviewer asks: "Which of these would you keep synchronous?"',
    steps: [
      { text: 'Ask of each call: does the response to the user depend on its result? Auth decides whether the request is allowed at all.',
        question: 'Which other calls does the order confirmation depend on?', options: ['Inventory reserve and payment authorize', 'Receipt email and analytics, since the user waits for them', 'Only loyalty points'], answer: 0 },
      { text: 'We cannot say "order placed" without stock reserved and payment authorized, so those stay **sync** with strict timeouts. A timeout on payment needs an explicit answer ("we could not confirm payment, try again") and an idempotency key so the retry does not double-charge.',
        question: 'What should happen to email, analytics and loyalty?', options: ['Publish an OrderPlaced event; consumers handle them asynchronously', 'Call them in parallel synchronously to save time, and wait for all of them', 'Drop them; they are optional'], answer: 0 },
      { text: 'They are side effects. Write an OrderPlaced event in the same transaction as the order (outbox), and let three consumers react. Each can fail and retry without touching checkout.',
        question: 'What new user-visible behavior must the design handle?', options: ['Points and the receipt appear a few seconds later, and the UI should say so', 'Orders sometimes disappear', 'Payment is charged twice'], answer: 0 },
      { text: 'State the staleness window and the UI copy ("receipt on its way"). Close with numbers: the user path drops from six hard dependencies to three, which takes checkout from roughly 96% to over 99% available with the same components.' },
    ],
    hints: ['Sort calls into "needed for the answer" and "side effects".'],
    explanation: 'The answer classifies each call by whether the response depends on it, makes side effects asynchronous with a reliable publish, names the user-visible lag, and quantifies the availability gain. That is the full shape of a strong sync/async answer.',
    skills: ['reliability', 'system-design'],
  }),
  fnEx({
    slug: 'classify-call',
    title: 'Sync, async, or async with a status resource',
    prompt:
      'Export `classifyCall(call, budgetMs = 1000)` where `call` is `{ name, userWaits, needsDecision, durationMs }`. `userWaits` means a user is waiting on the request that triggers the call; `needsDecision` means that request\'s response depends on this call\'s result. Rules, in order:\n\n' +
      '1. Not `userWaits` → `\'async\'` (background trigger).\n' +
      '2. Not `needsDecision` → `\'async\'` (a side effect: do not make the user wait).\n' +
      '3. `durationMs <= budgetMs` → `\'sync\'`.\n' +
      '4. Otherwise → `\'async-with-status\'` (202 plus a status resource).',
    fn: 'classifyCall',
    cases: [
      [{ name: 'authorize-payment', userWaits: true, needsDecision: true, durationMs: 400 }],
      [{ name: 'send-receipt', userWaits: true, needsDecision: false, durationMs: 200 }],
      [{ name: 'export-csv', userWaits: true, needsDecision: true, durationMs: 90000 }],
      [{ name: 'nightly-rollup', userWaits: false, needsDecision: true, durationMs: 50 }],
      [{ name: 'fraud-score', userWaits: true, needsDecision: true, durationMs: 1200 }, 1500],
      [{ name: 'fraud-score', userWaits: true, needsDecision: true, durationMs: 1200 }],
    ].map((args) => ({ args, expect: classifyRef(...args) })),
    starter: S('classifyCall(call, budgetMs = 1000)'),
    solution: code`
      export function classifyCall(call, budgetMs = 1000) {
        if (!call.userWaits) return 'async';
        if (!call.needsDecision) return 'async';
        if (call.durationMs <= budgetMs) return 'sync';
        return 'async-with-status';
      }
    `,
    hints: ['Check the two "async" conditions before looking at duration.'],
    explanation: 'The same fraud check is sync under a 1.5 s budget and async-with-status under 1 s: the latency budget, not the call itself, decides. Side effects are async no matter how fast they are, because speed does not remove the temporal coupling.',
    skills: ['architecture-decisions'],
  }),
  fnEx({
    slug: 'path-availability',
    title: 'Availability of the user path',
    prompt:
      'Export `pathAvailability(flow)` where `flow` is `{ entry, calls }`: `entry` is the availability of the service the user hits, and each call is `{ name, availability, mode }` with `mode` `\'sync\'` or `\'async\'`. Only sync calls are on the user path. Multiply `entry` by every sync call\'s availability, in order, and return the percent rounded to 4 decimals: `Math.round(p * 1e6) / 1e4`.',
    fn: 'pathAvailability',
    cases: [
      [CHECKOUT],
      [{ ...CHECKOUT, calls: CHECKOUT.calls.map((c) => (c.sideEffect ? { ...c, mode: 'async' } : c)) }],
      [{ entry: 0.999, calls: [] }],
      [{ entry: 1, calls: [{ name: 'a', availability: 0.9, mode: 'async' }, { name: 'b', availability: 0.9, mode: 'sync' }] }],
    ].map((args) => ({ args, expect: pathRef(...args) })),
    starter: S('pathAvailability(flow)'),
    solution: code`
      export function pathAvailability(flow) {
        let p = flow.entry;
        for (const c of flow.calls) if (c.mode === 'sync') p *= c.availability;
        return Math.round(p * 1e6) / 1e4;
      }
    `,
    hints: ['Skip calls whose mode is async.', "Start with `p = entry`, multiply by each sync call's availability, and round only once at the end."],
    explanation: 'With every call synchronous, checkout sits near 96.1%. Moving only the three side effects to async lifts it to about 99.6% with exactly the same components. That is the quantitative argument for async side effects.',
    skills: ['reliability'],
    reviewOf: ref(M, 'sync-async', 'plan-boundaries'),
  }),
  fnEx({
    slug: 'simulate-outage',
    title: 'What an outage does in each mode',
    prompt:
      'Export `simulateOutage(arrivals, outage, mode, drainPerTick)`. `arrivals[t]` requests arrive at tick `t`. The callee is down for ticks `t` with `outage.start <= t < outage.end`.\n\n' +
      '- **sync**: requests arriving while the callee is down fail; nothing is delayed. Return `{ failed, delayed: 0, maxDelayTicks: 0 }`.\n' +
      '- **async**: each tick, arrivals join a FIFO queue first. If the callee is up that tick, it processes up to `drainPerTick` requests from the front. A request processed at tick `p` that arrived at tick `a` waited `p - a` ticks. Keep running ticks after the last arrival until the queue is empty. Return `{ failed: 0, delayed, maxDelayTicks }`: how many requests waited more than 0 ticks, and the longest wait.',
    fn: 'simulateOutage',
    cases: [
      [[10, 10, 10, 10, 10, 10], { start: 2, end: 4 }, 'sync', 15],
      [[10, 10, 10, 10, 10, 10], { start: 2, end: 4 }, 'async', 15],
      [[5, 5, 5], { start: 0, end: 5 }, 'async', 10],
      [[4, 4, 4], { start: 10, end: 12 }, 'async', 4],
      [[8, 0, 0], { start: 0, end: 0 }, 'async', 3],
    ].map((args) => ({ args, expect: outageRef(...args) })),
    starter: S('simulateOutage(arrivals, outage, mode, drainPerTick)'),
    solution: code`
      export function simulateOutage(arrivals, outage, mode, drainPerTick) {
        const down = (t) => t >= outage.start && t < outage.end;
        if (mode === 'sync') {
          let failed = 0;
          arrivals.forEach((n, t) => { if (down(t)) failed += n; });
          return { failed, delayed: 0, maxDelayTicks: 0 };
        }
        const queue = [];
        let delayed = 0;
        let maxDelay = 0;
        for (let t = 0; t < arrivals.length || queue.length; t++) {
          if (t < arrivals.length && arrivals[t] > 0) queue.push({ tick: t, count: arrivals[t] });
          if (down(t)) continue;
          let budget = drainPerTick;
          while (budget > 0 && queue.length) {
            const head = queue[0];
            const take = Math.min(budget, head.count);
            head.count -= take;
            budget -= take;
            const d = t - head.tick;
            if (d > 0) { delayed += take; maxDelay = Math.max(maxDelay, d); }
            if (head.count === 0) queue.shift();
          }
        }
        return { failed: 0, delayed, maxDelayTicks: maxDelay };
      }
    `,
    hints: ['Store the queue as groups of `{ tick, count }`.', 'Skip processing on down ticks but still enqueue arrivals.'],
    explanation: 'The same two-tick outage fails 20 requests in sync mode and fails none in async mode: they wait up to 2 ticks and drain because there is spare capacity (15 per tick against 10 arriving). Async turns an outage into latency, but only if the consumer has headroom to catch up, which is the capacity question to raise next.',
    skills: ['reliability', 'background-jobs'],
  }),
  outputEx({
    slug: 'output-sync-chain',
    title: 'Moving side effects off the path',
    code: code`
      const calls = [
        { name: 'payment', a: 0.998, sideEffect: false },
        { name: 'email', a: 0.99, sideEffect: true },
        { name: 'analytics', a: 0.98, sideEffect: true },
      ];
      const pct = (p) => (p * 100).toFixed(2) + '%';
      const allSync = calls.reduce((p, c) => p * c.a, 0.9995);
      const sideAsync = calls.filter((c) => !c.sideEffect).reduce((p, c) => p * c.a, 0.9995);
      console.log('all sync:', pct(allSync));
      console.log('side effects async:', pct(sideAsync));
      console.log('failures per 10k checkouts:', Math.round((1 - allSync) * 10000), 'vs', Math.round((1 - sideAsync) * 10000));`,
    hints: ['Only payment stays on the path in the second line.'],
    explanation: 'All sync: 0.9995 x 0.998 x 0.99 x 0.98 is about 96.78%. With email and analytics async, only payment remains: about 99.75%. In failures per 10,000 checkouts that is 322 against 25, the number to say out loud.',
  }),
  spotEx({
    slug: 'spot-async-counted',
    title: 'Async changes nothing?',
    prompt: 'A design review tool reports the same availability (96.1%) for checkout before and after the team moved email and analytics behind a queue. The second number should be higher. Click the buggy line.',
    code: code`
      function pathAvailability(flow) {
        let p = flow.entry;
        for (const c of flow.calls) {
          p *= c.availability;
        }
        return Math.round(p * 1e6) / 1e4;
      }`,
    bugLines: [4],
    hints: ['Which calls does the user\'s request actually wait for?'],
    explanation: 'Line 4 multiplies every call, async ones included, so moving calls behind a queue never shows up. Guard it with `if (c.mode === \'sync\')`: async consumers failing delays side effects, it does not fail the request.',
    skills: ['debugging', 'reliability'],
  }),
  matchEx({
    slug: 'match-call-style',
    title: 'Call to communication style',
    prompt: 'Match each call in an e-commerce system with the style you would choose.',
    pairs: [
      ['Authorize the card before showing "order placed"', 'Synchronous with a strict timeout'],
      ['Send the order receipt email', 'Async event consumed by a mailer'],
      ['Generate a 200-page annual statement PDF', '202 Accepted plus a status resource'],
      ['Reindex the product in search after an edit', 'Async, with a visible staleness window'],
      ['Check stock when adding to the cart', 'Synchronous, with a cached fallback'],
    ],
    hints: ['Ask whether the response depends on it, and how long it takes.'],
    explanation: 'Calls the response depends on stay synchronous with timeouts and fallbacks; side effects become events; long user-requested work gets a status resource. Search reindexing is a side effect whose lag the UI should expect.',
  }),
  quiz({
    slug: 'quiz-senior-async',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "Your order service calls email, analytics and loyalty synchronously. Anything you would change?" Which answer shows senior judgment?',
    options: [
      'Publish OrderPlaced through an outbox and let the three consume it; checkout gains about three points of availability and the UI says points arrive shortly.',
      'Replace every call between services with Kafka topics, add an event store and CQRS read models, and make checkout itself fully asynchronous too.',
      'Call the three in parallel instead of in sequence, which makes checkout faster, so the availability problem mostly goes away on its own.',
      'Add retries with exponential backoff and jitter plus a short timeout to each of the three calls, so transient failures no longer reach the customer during checkout.',
    ],
    answer: 0,
    hints: ['Look for the reliable publish, a number, and the user-visible consequence.'],
    explanation: 'The first answer removes the temporal coupling where it is unnecessary, publishes reliably, quantifies the gain and names the UX change. Event-sourcing everything is over-engineered; parallel calls cut latency but keep the availability product; retries add latency and still fail during a real outage.',
    skills: ['reliability', 'senior-signals'],
  }),
  writtenEx({
    slug: 'written-why-not-events',
    title: 'Mock answer: "why not make everything event-driven?"',
    difficulty: 2,
    prompt: 'Interviewer: **"You made emails and loyalty async. Why not go all the way and make every interaction between services event-driven?"** Answer in 6-10 sentences. Say what you would keep synchronous and why, what event-driven costs, and how you would decide per call.',
    starter: 'What stays synchronous:\n\nWhat event-driven costs:\n\nMy rule per call:\n\nExample:\n',
    solution:
      'I would not, because some calls produce the answer the user is waiting for. Payment authorization and stock reservation decide whether I can say "order placed"; if I made them events, I would either block waiting for a reply message, which is synchronous coupling with a broker in the middle, or confirm orders that later fail and need apologies. Event-driven also has real costs: flows become harder to trace across consumers, ordering and duplicate delivery need handling in every consumer, read models lag so users see stale data, and debugging a stuck order means reading several services\' logs. My rule is per call: if the response depends on it and it is fast, keep it synchronous with a strict timeout and an idempotency key; if it is a side effect, publish an event through an outbox; if it is user-requested but slow, return 202 with a status resource. For checkout that gives three synchronous calls and three async consumers. If the synchronous part ever became a multi-step process with compensation, such as reserving inventory across warehouses, I would move to an orchestrated workflow rather than loose choreography, so one place knows the state of each order.',
    rubric: [
      { id: 'mid-keep-sync', label: 'Mid bar: names calls that must stay synchronous because the response depends on them.' },
      { id: 'mid-costs', label: 'Mid bar: names at least two costs of event-driven flows (tracing, ordering/duplicates, lag).' },
      { id: 'mid-rule', label: 'Mid bar: states a per-call decision rule rather than an all-or-nothing choice.' },
      { id: 'senior-reply-queue', label: 'Senior bar: calls out request/reply over a queue as coupling in disguise.' },
      { id: 'senior-orchestration', label: 'Senior bar: says when a multi-step flow should be orchestrated rather than choreographed.' },
    ],
    hints: ['Some answers the user waits for cannot be events.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Interviewers push "why not all events?" to see whether you apply a rule or a fashion; naming the hidden coupling of request/reply over a queue is a strong senior signal.',
    skills: ['architecture-decisions', 'reliability'],
  }),
  fnEx({
    slug: 'plan-boundaries',
    title: 'Challenge: which side effects to move off the path',
    difficulty: 3,
    prompt:
      'Export `planBoundaries(flow, targetPercent)`. `flow` is `{ entry, calls }` with calls `{ name, availability, mode, sideEffect }`. The user-path availability is `entry` times every **sync** call\'s availability, multiplied in edge order, as a percent rounded to 4 decimals (`Math.round(p * 1e6) / 1e4`).\n\n' +
      'Only sync calls with `sideEffect: true` may be converted to async. Greedily convert them: while the rounded availability is below `targetPercent`, convert the remaining candidate with the **lowest availability** (ties: earliest in edge order) and recompute. (Each conversion divides out one factor, so taking the weakest first also minimizes the number of conversions.)\n\n' +
      'Return `{ makeAsync, availability }`: the converted names **in edge order** and the final rounded percent. If the target is already met, `makeAsync` is `[]`. If converting every candidate still misses it, return `{ makeAsync: null, availability }` with the availability after converting them all.',
    fn: 'planBoundaries',
    cases: [
      [CHECKOUT, 99],
      [CHECKOUT, 98],
      [CHECKOUT, 96],
      [CHECKOUT, 99.9],
      [{ entry: 0.999, calls: [{ name: 'b', availability: 0.99, mode: 'sync', sideEffect: true }, { name: 'a', availability: 0.99, mode: 'sync', sideEffect: true }, { name: 'c', availability: 0.95, mode: 'async', sideEffect: true }] }, 98.9],
    ].map((args) => ({ args, expect: planRef(...args) })),
    starter: S('planBoundaries(flow, targetPercent)'),
    solution: code`
      export function planBoundaries(flow, targetPercent) {
        const calls = flow.calls.map((c, i) => ({ ...c, i }));
        const avail = (chosen) => {
          let p = flow.entry;
          for (const c of calls) if (c.mode === 'sync' && !chosen.has(c.i)) p *= c.availability;
          return Math.round(p * 1e6) / 1e4;
        };
        const chosen = new Set();
        let a = avail(chosen);
        const pool = calls
          .filter((c) => c.mode === 'sync' && c.sideEffect)
          .sort((x, y) => x.availability - y.availability || x.i - y.i);
        for (const c of pool) {
          if (a >= targetPercent) break;
          chosen.add(c.i);
          a = avail(chosen);
        }
        if (a < targetPercent) return { makeAsync: null, availability: a };
        return { makeAsync: calls.filter((c) => chosen.has(c.i)).map((c) => c.name), availability: a };
      }
    `,
    hints: ['Keep the original index on each call so you can sort by availability and still report in edge order.', 'Recompute availability from scratch after each conversion.', 'Payment is not a side effect, so it can never be converted, even when it is the weakest link.'],
    explanation: 'For a 99% target, converting analytics then email is enough; 99.9% is impossible because payment, inventory and auth are not side effects and cap the path. That second answer is the insight interviewers listen for: once side effects are off the path, the remaining gap is closed by making the necessary dependencies more available (redundancy, fallbacks), not by more async.',
    skills: ['reliability', 'architecture-decisions'],
  }),
]);

// ---------- Lesson 2: contracts between services ----------

const contracts = lesson('contracts', 'Contracts between independently deployed services', `
## Two versions are always live at once

Once services deploy independently, every message format is a **contract** and every change ships while old and new versions run side by side. The vocabulary:

- **Backward compatible**: the **new** reader can read data written by the **old** writer (old messages in the queue, old rows, old clients).
- **Forward compatible**: the **old** reader can read data written by the **new** writer.
- **Full**: both.

A **tolerant reader** ignores fields it does not know and treats missing optional fields as absent; with that habit, adding an optional field is always safe. The rules then fall out of one question: *does every reader find every field it requires?*

| Change | Backward | Forward | Deploy order |
|---|---|---|---|
| Add optional field | yes | yes | either |
| Add required field / make optional required | no | yes | **producers first** (they start sending it) |
| Remove required field / make required optional | yes | no | **consumers first** (they stop requiring it) |
| Change a field's type | no | no | unsafe: add a new field instead, never reuse a name |

A rename is therefore never one change. It is **expand and contract**: add the new field as optional, make producers send it, make consumers stop requiring the old one, then remove it. Course 31 ran that sequence inside one database; here the parties are separately deployed services. Consumer-driven contract tests (course 19's \`checkContract\`) catch the per-consumer view; field deprecation for public APIs is course 24's.

### Worked example: can this reader read that writer?

\`\`\`js
function canRead(reader, writer) {
  for (const [field, spec] of Object.entries(reader)) {
    if (!spec.required) continue;                         // tolerant: optional may be absent
    if (!(field in writer) || !writer[field].required) return false;
    if (writer[field].type !== spec.type) return false;   // same name, same meaning
  }
  return true;
}
const backward = canRead(newSchema, oldSchema);  // new code reads old data
const forward = canRead(oldSchema, newSchema);   // old code reads new data
\`\`\`

Line by line: only fields the **reader requires** matter; extra writer fields are ignored, which is the tolerant-reader rule. A required field must be required on the writer side too, because an optional field may be missing. Backward and forward are the same check with the roles swapped, and getting the roles backwards is the classic bug.

### Mid vs senior

| A mid answer says... | A senior answer adds... |
|---|---|
| "Version the API." | Which change is backward or forward compatible and therefore which side deploys first. |
| "Add the new field, then remove the old." | The full four-step expand-contract with what must be true before each step. |
| "We'll coordinate the deploy." | That coordinated deploys are the coupling services were meant to remove; each step ships alone. |
| "Change the type." | Never reuse a field name; add a new field, because old messages may sit in queues for days. |

### Common mistakes

- Swapping reader and writer when checking compatibility.
- Making a field required in the same deploy that starts producing it.
- Forgetting data at rest: queued messages, cached payloads and old rows are "old writers" long after the deploy.
- Reusing a field name with a new type because "nobody uses the old one anymore".
`, [
  quiz({
    slug: 'quiz-tolerant-reader',
    prompt: 'A producer adds an optional `giftMessage` field to OrderPlaced. Consumers are tolerant readers. Which deploy order is safe?',
    options: [
      'Either order: tolerant readers ignore unknown fields and treat a missing optional field as absent',
      'Consumers must deploy first, or they will crash on the unknown field',
      'Producers and consumers must deploy at the same moment',
      'Neither: adding a field always requires a new topic',
    ],
    answer: 0,
    hints: ['Who requires the new field?'],
    explanation: 'Nobody requires an optional field, so old consumers ignore it and new consumers handle its absence. That is why "add optional fields freely" is the first rule of evolving contracts.',
    skills: ['api-evolution'],
  }),
  flashcard({
    slug: 'card-compat-modes',
    front: 'Define backward and forward compatibility for a message schema, and which deploy order each enables.',
    back: '**Backward**: new readers read old data, so **consumers can deploy first**. **Forward**: old readers read new data, so **producers can deploy first**. Full compatibility allows either order.',
    explanation: 'Remember it by who is "behind": backward compatibility protects the new code from old data.',
  }),
  stepsEx({
    slug: 'worked-rename-field',
    title: 'Renaming a field five services consume',
    prompt: 'OrderPlaced has a required `customerName`. You want a required `billingName` instead. Five consumers read the event; producers and consumers deploy independently. Walk the expand-contract plan.',
    steps: [
      { text: 'Step 1, **expand**: add `billingName` as an **optional** field. Producers and consumers can ship this in any order, because nobody requires it yet.',
        question: 'What must producers do next, before any consumer may require `billingName`?', options: ['Start sending `billingName` on every event (make it required on the producer side)', 'Remove `customerName`', 'Nothing; consumers can require the new field immediately, since producers will add it soon'], answer: 0 },
      { text: 'Step 2: producers send both fields on every event, so `billingName` becomes required. This is forward compatible only: deploy **producers first**. Wait until old events with no `billingName` have drained from queues and retention.',
        question: 'What do consumers do in step 3?', options: ['Switch to reading `billingName` and stop requiring `customerName`', 'Require both fields', 'Delete the topic'], answer: 0 },
      { text: 'Step 3: consumers read `billingName` and treat `customerName` as optional. Making a required field optional is backward compatible only: deploy **consumers first**, and track which consumers are done.',
        question: 'When is it safe to stop sending `customerName`?', options: ['When every consumer has deployed step 3', 'As soon as one consumer has switched to the new field', 'Right after step 1'], answer: 0 },
      { text: 'Step 4, **contract**: producers drop `customerName`. Removing an optional field is fully compatible. Four deploys, each safe on its own, no coordinated release. The senior addition: name what you measure between steps (consumer versions, queue age) instead of waiting "a while".' },
    ],
    hints: ['Producers must send before consumers require; consumers must stop requiring before producers stop sending.'],
    explanation: 'Every step changes one direction of compatibility at a time, so each deploy is safe with the other side on either version. The two middle steps have opposite deploy orders, which is exactly why they cannot be combined into one release.',
    skills: ['api-evolution', 'service-boundaries'],
  }),
  fnEx({
    slug: 'compatibility',
    title: 'Backward, forward, and what breaks',
    prompt:
      'Export `compatibility(oldSchema, newSchema)`. A schema maps field name to `{ type, required }`. A **reader** can read a **writer\'s** data when every field the reader requires is present and required in the writer; extra writer fields are ignored. Backward = new reads old; forward = old reads new.\n\n' +
      'Collect breaks as strings:\n' +
      '- for each field required in new: `\'backward:missing:<f>\'` if old lacks it, else `\'backward:optional:<f>\'` if old has it optional;\n' +
      '- for each field required in old: `\'forward:missing:<f>\'` if new lacks it, else `\'forward:optional:<f>\'` if new has it optional;\n' +
      '- for each field in both with different types: `\'type:<f>\'` (this breaks both directions).\n\n' +
      'Return `{ backward, forward, breaks }` with `breaks` sorted. `backward` is false if any break starts with `backward:` or `type:`; `forward` likewise with `forward:` or `type:`.',
    fn: 'compatibility',
    cases: [
      [V1, { ...V1, giftMessage: { type: 'string', required: false } }],
      [V1, { ...V1, currency: { type: 'string', required: true } }],
      [V1, { id: V1.id, note: V1.note }],
      [V1, { ...V1, total: { type: 'string', required: true } }],
      [V1, { id: V1.id, total: { type: 'number', required: false }, note: { type: 'string', required: true } }],
    ].map((args) => ({ args, expect: compatRef(...args) })),
    starter: S('compatibility(oldSchema, newSchema)'),
    solution: code`
      export function compatibility(oldS, newS) {
        const breaks = [];
        for (const [f, spec] of Object.entries(newS)) {
          if (!spec.required) continue;
          if (!(f in oldS)) breaks.push('backward:missing:' + f);
          else if (!oldS[f].required) breaks.push('backward:optional:' + f);
        }
        for (const [f, spec] of Object.entries(oldS)) {
          if (!spec.required) continue;
          if (!(f in newS)) breaks.push('forward:missing:' + f);
          else if (!newS[f].required) breaks.push('forward:optional:' + f);
        }
        for (const f of Object.keys(newS)) if (f in oldS && oldS[f].type !== newS[f].type) breaks.push('type:' + f);
        breaks.sort();
        const backward = !breaks.some((b) => b.startsWith('backward:') || b.startsWith('type:'));
        const forward = !breaks.some((b) => b.startsWith('forward:') || b.startsWith('type:'));
        return { backward, forward, breaks };
      }
    `,
    hints: ['The backward pass walks the NEW schema\'s required fields; the forward pass walks the OLD one\'s.', 'Build strings with `+` and sort at the end.'],
    explanation: 'Adding an optional field breaks nothing; adding a required one breaks backward only; removing a required one breaks forward only; a type change breaks both. The last case swaps which field is required, which breaks both directions at once: two separate deploys disguised as one.',
    skills: ['api-evolution'],
  }),
  fnEx({
    slug: 'safe-deploy-order',
    title: 'Which side deploys first?',
    prompt:
      'Export `safeDeployOrder(oldSchema, newSchema)` using the same compatibility rules as `compatibility` (a reader can read a writer when every field the reader requires is present and required in the writer, with matching types for fields in both). Return:\n' +
      '- `\'either\'` when backward and forward compatible;\n' +
      '- `\'consumer-first\'` when only backward compatible (new readers can handle old data);\n' +
      '- `\'producer-first\'` when only forward compatible (old readers can handle new data);\n' +
      '- `\'unsafe\'` otherwise.',
    fn: 'safeDeployOrder',
    cases: [
      [V1, { ...V1, giftMessage: { type: 'string', required: false } }],
      [V1, { ...V1, currency: { type: 'string', required: true } }],
      [V1, { id: V1.id, note: V1.note }],
      [V1, { ...V1, total: { type: 'string', required: true } }],
      [V1, { id: V1.id, total: V1.total, note: { type: 'string', required: true } }],
      [V1, { id: V1.id, total: { type: 'number', required: false }, note: V1.note }],
    ].map((args) => ({ args, expect: orderRef(...args) })),
    starter: S('safeDeployOrder(oldSchema, newSchema)'),
    solution: code`
      function canRead(reader, writer) {
        for (const [f, spec] of Object.entries(reader)) {
          if (!spec.required) continue;
          if (!(f in writer) || !writer[f].required) return false;
        }
        for (const f of Object.keys(reader)) if (f in writer && writer[f].type !== reader[f].type) return false;
        return true;
      }

      export function safeDeployOrder(oldS, newS) {
        const backward = canRead(newS, oldS);
        const forward = canRead(oldS, newS);
        if (backward && forward) return 'either';
        if (backward) return 'consumer-first';
        if (forward) return 'producer-first';
        return 'unsafe';
      }
    `,
    hints: ['Write `canRead(reader, writer)` once and call it twice with the roles swapped.', "Backward compatible is `canRead(newSchema, oldSchema)` (new readers, old data); forward is `canRead(oldSchema, newSchema)`. Map the two booleans to the four answers."],
    explanation: 'Consumer-first means new consumers can cope with old producers still running, which is backward compatibility; producer-first is the mirror. Making `note` required needs producers first (they start sending it); making `total` optional needs consumers first (they stop depending on it).',
    skills: ['api-evolution'],
    reviewOf: ref(M, 'contracts', 'expand-contract-steps'),
  }),
  fnEx({
    slug: 'classify-changes',
    title: 'Classify a change list',
    prompt:
      'Export `classifyChanges(changes)`. Each change is `{ op, field }` with `op` one of `\'add-optional\'`, `\'add-required\'`, `\'remove-optional\'`, `\'remove-required\'`, `\'make-required\'`, `\'make-optional\'`, `\'change-type\'`. Give each a deploy order using the compatibility rules (a reader breaks when it requires a field the writer may not send):\n' +
      '- add-optional, remove-optional → `\'either\'`;\n' +
      '- add-required, make-required → `\'producer-first\'`;\n' +
      '- remove-required, make-optional → `\'consumer-first\'`;\n' +
      '- change-type → `\'unsafe\'`.\n\n' +
      'The `overall` order for shipping them together: `\'unsafe\'` if any change is unsafe or the list mixes producer-first and consumer-first; otherwise `\'producer-first\'` or `\'consumer-first\'` if any change needs it; otherwise `\'either\'`. Return `{ perChange: [{ field, op, order }], overall }` in input order.',
    fn: 'classifyChanges',
    cases: [
      [[{ op: 'add-optional', field: 'giftMessage' }, { op: 'remove-optional', field: 'legacyRef' }]],
      [[{ op: 'add-optional', field: 'billingName' }, { op: 'make-required', field: 'billingName' }]],
      [[{ op: 'make-required', field: 'billingName' }, { op: 'make-optional', field: 'customerName' }]],
      [[{ op: 'remove-required', field: 'fax' }]],
      [[{ op: 'add-optional', field: 'x' }, { op: 'change-type', field: 'total' }]],
    ].map((args) => ({ args, expect: changesRef(...args) })),
    starter: S('classifyChanges(changes)'),
    solution: code`
      const ORDER = {
        'add-optional': 'either', 'remove-optional': 'either',
        'add-required': 'producer-first', 'make-required': 'producer-first',
        'remove-required': 'consumer-first', 'make-optional': 'consumer-first',
        'change-type': 'unsafe',
      };

      export function classifyChanges(changes) {
        const perChange = changes.map((c) => ({ field: c.field, op: c.op, order: ORDER[c.op] }));
        const orders = new Set(perChange.map((c) => c.order));
        let overall = 'either';
        if (orders.has('unsafe') || (orders.has('producer-first') && orders.has('consumer-first'))) overall = 'unsafe';
        else if (orders.has('producer-first')) overall = 'producer-first';
        else if (orders.has('consumer-first')) overall = 'consumer-first';
        return { perChange, overall };
      }
    `,
    hints: ['A lookup table handles the per-change part.', 'Mixing the two directed orders is what makes a release unsafe.'],
    explanation: 'The third case is the rename trap: "make billingName required and customerName optional" in one release needs producers first for one change and consumers first for the other, so no order is safe. Splitting it into two releases is the whole point of expand-contract.',
    skills: ['api-evolution'],
  }),
  outputEx({
    slug: 'output-compat',
    title: 'Four changes, two directions',
    code: code`
      function canRead(reader, writer) {
        return Object.entries(reader).every(([f, s]) => !s.required || (f in writer && writer[f].required));
      }
      const base = { id: { required: true }, email: { required: true } };
      const changes = {
        'add optional phone': { ...base, phone: { required: false } },
        'add required phone': { ...base, phone: { required: true } },
        'drop email': { id: { required: true } },
        'email optional': { id: { required: true }, email: { required: false } },
      };
      for (const [name, next] of Object.entries(changes)) {
        console.log(name, '| backward:', canRead(next, base), '| forward:', canRead(base, next));
      }`,
    hints: ['Backward: the new schema is the reader. Forward: the old schema is the reader.'],
    explanation: 'Adding an optional field is true/true. Adding a required field fails backward (new readers expect phone in old data). Dropping or relaxing a required field fails forward (old readers still expect email). Each false tells you which side must deploy second.',
  }),
  spotEx({
    slug: 'spot-compat-direction',
    title: 'Compatibility checked backwards',
    prompt: 'The schema linter says adding a required `currency` field is backward compatible, and says removing an optional field is fine but removing a required one is backward incompatible. Both verdicts are reversed. Click the buggy line.',
    code: code`
      function canRead(reader, writer) {
        for (const [f, spec] of Object.entries(reader)) {
          if (!spec.required) continue;
          if (!(f in writer) || !writer[f].required) return false;
        }
        return true;
      }
      function isBackward(oldSchema, newSchema) {
        return canRead(oldSchema, newSchema);
      }`,
    bugLines: [9],
    hints: ['Backward compatibility protects which reader?'],
    explanation: 'Line 9 makes the old schema the reader, which is the forward check. Backward compatibility asks whether new code can read old data, so the reader must be `newSchema`: `canRead(newSchema, oldSchema)`.',
    skills: ['debugging', 'api-evolution'],
  }),
  fillEx({
    slug: 'fill-deploy-order',
    title: 'Deploy order rules',
    mode: 'text',
    prompt: 'Fill each blank with who deploys first, or the safe alternative.',
    template: 'To add a required field, ___ deploy first. To remove a required field, ___ deploy first. To change a field\'s type, add a ___ field instead.',
    blanks: [['producers', 'the producers', 'producer'], ['consumers', 'the consumers', 'consumer'], ['new', 'separate', 'differently named']],
    hints: ['Who has to be ready before anyone relies on the change?'],
    explanation: 'Producers must send a field before any reader requires it; readers must stop requiring a field before producers stop sending it; and a type change is unsafe in both directions, so it becomes a new field plus expand-contract.',
  }),
  quiz({
    slug: 'quiz-senior-contracts',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "How do you change the `amount` field in PaymentCaptured from dollars (number) to a cents integer object?" Which answer shows senior judgment?',
    options: [
      'Never retype the field: add `amountCents`, have producers send both, move consumers over, then drop `amount` after old events age out of the queue.',
      'Build a schema registry with versioned topics per consumer and an automated translation layer that upgrades every event in flight.',
      'Change the type, bump the event schema to v2, and ask all five consumer teams to deploy their updated parsers together in one coordinated release window.',
      'Change the type; consumers parse JSON anyway, so they will see the new shape and can adapt it in their next sprint when they notice.',
    ],
    answer: 0,
    hints: ['A type change breaks both directions. What is the safe move?'],
    explanation: 'The first answer treats a type change as a new field plus expand-contract and accounts for events at rest. The registry answer is heavy machinery for one field, the coordinated release reintroduces deploy coupling, and the last one breaks every consumer silently.',
    skills: ['api-evolution', 'senior-signals'],
  }),
  writtenEx({
    slug: 'written-rename-event-field',
    title: 'Mock answer: rename a field across services',
    difficulty: 2,
    prompt: 'Interviewer: **"OrderPlaced is consumed by five services owned by three teams. Product wants `customerName` renamed to `billingName`. Walk me through how you ship it."** Answer in 6-10 sentences. Give the steps in order, the deploy order of each, what you check before moving on, and the rollback story.',
    starter: 'Steps and deploy order:\n\nWhat I check between steps:\n\nRollback:\n',
    solution:
      'I would do it as expand and contract, so no step needs a coordinated release. First, add `billingName` as an optional field; that is compatible both ways, so anyone can deploy it. Second, producers start always sending both fields, which makes `billingName` effectively required; that is forward compatible, so producers go first. Before the next step I check that every event in the topic, including retained and dead-lettered ones, has the new field, which means waiting out the retention window or backfilling. Third, each consumer switches to reading `billingName` and stops requiring `customerName`; that is backward compatible, so consumers go first, and I track the five consumers in a checklist with their deployed versions. Fourth, once all five are on the new version, producers stop sending `customerName`. Each step can be rolled back on its own: before step four, rolling a consumer back is safe because the old field is still being sent. The only irreversible point is dropping the old field, so I do it last and only after a quiet period where no consumer version that reads it is running.',
    rubric: [
      { id: 'mid-four-steps', label: 'Mid bar: gives the expand-contract steps in the right order (add optional, send both, consumers switch, remove old).' },
      { id: 'mid-orders', label: 'Mid bar: states which side deploys first at the two directed steps.' },
      { id: 'mid-no-coordination', label: 'Mid bar: says no step requires a coordinated simultaneous deploy.' },
      { id: 'senior-data-at-rest', label: 'Senior bar: accounts for old events at rest (queue retention, dead letters) before requiring the new field.' },
      { id: 'senior-tracking', label: 'Senior bar: names how consumer progress is tracked and identifies the one irreversible step.' },
    ],
    hints: ['Four steps, two of them with a direction.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The worked example above is the model; the senior delta is noticing that queued and retained events are old writers too, and that only the final removal is a one-way door.',
    skills: ['api-evolution', 'service-boundaries'],
  }),
  codeEx({
    slug: 'expand-contract-steps',
    title: 'Challenge: plan an expand-contract migration',
    difficulty: 3,
    prompt:
      'Export `expandContractSteps(oldSchema, targetSchema)`. Schemas map field name to `{ type, required }`. Return an array of schemas, starting with one deep-equal to `oldSchema` and ending with one deep-equal to `targetSchema`, such that **every adjacent pair can be deployed safely in some order**: the new step is backward compatible or forward compatible with the previous one (same rules as `compatibility`: a reader needs every field it requires to be present and required in the writer, with matching types). Use at most 5 schemas.\n\n' +
      'If any field exists in both schemas with a different type, return `null`: a type change is unsafe in both directions and must be a new field instead.\n\n' +
      'The tests check the property, not one exact plan. A plan that always works: add new fields as optional; make target-required fields required; relax fields that are leaving or becoming optional; remove fields not in the target. Skip steps that change nothing.',
    starter: S('expandContractSteps(oldSchema, targetSchema)'),
    solution: code`
      export function expandContractSteps(oldS, targetS) {
        for (const f of Object.keys(targetS)) if (f in oldS && oldS[f].type !== targetS[f].type) return null;
        const clone = (s) => JSON.parse(JSON.stringify(s));
        let cur = clone(oldS);
        const steps = [clone(oldS)];
        const push = (next) => {
          if (JSON.stringify(next) !== JSON.stringify(cur)) { steps.push(next); cur = next; }
        };
        let next = clone(cur);
        for (const [f, spec] of Object.entries(targetS)) if (!(f in next)) next[f] = { type: spec.type, required: false };
        push(next);
        next = clone(cur);
        for (const [f, spec] of Object.entries(targetS)) if (spec.required) next[f] = { type: spec.type, required: true };
        push(next);
        next = clone(cur);
        for (const f of Object.keys(next)) if (!(f in targetS) || !targetS[f].required) next[f] = { ...next[f], required: false };
        push(next);
        next = {};
        for (const f of Object.keys(cur)) if (f in targetS) next[f] = cur[f];
        push(next);
        return steps;
      }
    `,
    tests: [
      t('a rename is split into safe steps', `${has('expandContractSteps')}
        function canRead(reader, writer) {
          for (const f of Object.keys(reader)) {
            if (reader[f].required && (!(f in writer) || !writer[f].required)) return false;
            if (f in writer && writer[f].type !== reader[f].type) return false;
          }
          return true;
        }
        const oldS = { id: { type: 'number', required: true }, customerName: { type: 'string', required: true } };
        const target = { id: { type: 'number', required: true }, billingName: { type: 'string', required: true } };
        const steps = mod.expandContractSteps(oldS, target);
        assert.ok(Array.isArray(steps), 'return an array of schemas');
        assert.ok(steps.length >= 3 && steps.length <= 5, 'a rename needs at least one intermediate step and at most 5 schemas');
        assert.deepStrictEqual(steps[0], oldS);
        assert.deepStrictEqual(steps[steps.length - 1], target);
        for (let i = 1; i < steps.length; i++) {
          const ok = canRead(steps[i], steps[i - 1]) || canRead(steps[i - 1], steps[i]);
          assert.ok(ok, 'step ' + i + ' is neither backward nor forward compatible with step ' + (i - 1));
        }`),
      t('mixed directions must be separated', `${has('expandContractSteps')}
        function canRead(reader, writer) {
          for (const f of Object.keys(reader)) {
            if (reader[f].required && (!(f in writer) || !writer[f].required)) return false;
            if (f in writer && writer[f].type !== reader[f].type) return false;
          }
          return true;
        }
        const oldS = { a: { type: 'string', required: true }, b: { type: 'number', required: false } };
        const target = { a: { type: 'string', required: false }, c: { type: 'boolean', required: true } };
        const steps = mod.expandContractSteps(oldS, target);
        assert.ok(Array.isArray(steps) && steps.length <= 5, 'return at most 5 schemas');
        assert.deepStrictEqual(steps[0], oldS);
        assert.deepStrictEqual(steps[steps.length - 1], target);
        for (let i = 1; i < steps.length; i++) {
          assert.ok(canRead(steps[i], steps[i - 1]) || canRead(steps[i - 1], steps[i]), 'unsafe step ' + i);
        }`),
      t('a single safe change and a type change', `${has('expandContractSteps')}
        const oldS = { id: { type: 'number', required: true } };
        const plus = { id: { type: 'number', required: true }, currency: { type: 'string', required: true } };
        const steps = mod.expandContractSteps(oldS, plus);
        assert.ok(Array.isArray(steps) && steps.length >= 2 && steps.length <= 5);
        assert.deepStrictEqual(steps[0], oldS);
        assert.deepStrictEqual(steps[steps.length - 1], plus);
        assert.strictEqual(mod.expandContractSteps({ amount: { type: 'number', required: true } }, { amount: { type: 'string', required: true } }), null);`),
    ],
    hints: ['Producer-first changes (making fields required) and consumer-first changes (relaxing fields) must be in different steps.', 'Clone schemas so later steps do not mutate earlier ones.', 'Compare a candidate step to the current one with JSON.stringify to skip empty steps.'],
    explanation: 'The four-phase plan works because each phase changes compatibility in only one direction: adding optional fields and removing optional fields are fully compatible, making fields required is forward-only, and relaxing fields is backward-only. The tests embed their own compatibility check and grade the property, so any plan whose every step is deployable passes. Returning null for a retyped field encodes the rule "never reuse a field name".',
    skills: ['api-evolution', 'service-boundaries'],
  }),
]);

export default module_(M, 'Communication: Sync, Async & Contracts', [syncAsync, contracts]);
