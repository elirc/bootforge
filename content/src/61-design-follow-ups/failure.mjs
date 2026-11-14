import { lesson, module_, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, retrieve, code } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';
import { ref, S, SH, sol, rubric, mulberry32 } from './_fu.mjs';

const M = 'failure';

// ---------- reference implementations ----------

function fmeaRank(rows) {
  return rows
    .map((r) => ({ id: r.id, severity: r.severity, rpn: r.severity * r.likelihood * r.detectability }))
    .sort((a, b) => b.rpn - a.rpn || b.severity - a.severity || (a.id < b.id ? -1 : 1))
    .map((r) => ({ id: r.id, rpn: r.rpn }));
}

function timeoutInversions(calls) {
  const out = [];
  for (const outer of calls) {
    for (const inner of calls) {
      if (inner.caller !== outer.callee) continue;
      const worstMs = inner.timeoutMs * (inner.retries + 1);
      if (worstMs > outer.timeoutMs) {
        out.push({ caller: outer.caller, service: outer.callee, callee: inner.callee, budgetMs: outer.timeoutMs, worstMs });
      }
    }
  }
  return out;
}

function giveUpTime(chain) {
  let inner = Infinity;
  let calls = 1;
  for (let i = chain.length - 1; i >= 0; i--) {
    const hop = chain[i];
    const attempt = Math.min(hop.timeoutMs ?? Infinity, inner);
    inner = attempt * (hop.retries + 1);
    calls *= hop.retries + 1;
  }
  return { userWaitMs: Number.isFinite(inner) ? inner : null, maxLeafCalls: calls };
}

function failureTable(design) {
  const rank = { hang: 0, fail: 1, degrade: 2 };
  const rows = [];
  for (const c of design.components) {
    for (const d of c.deps) {
      for (const mode of ['dead', 'slow']) {
        let verdict;
        let impact;
        if (mode === 'slow' && (d.timeoutMs === undefined || d.timeoutMs === null)) {
          verdict = 'hang';
          impact = c.name + ' hangs waiting on ' + d.name;
        } else {
          if (d.kind === 'hard' && !d.fallback) {
            verdict = 'fail';
            impact = c.name + ' fails';
          } else {
            verdict = 'degrade';
            impact = d.fallback ?? 'skip ' + d.name;
          }
          if (mode === 'slow') impact += ' after ' + d.timeoutMs + ' ms';
        }
        rows.push({ component: c.name, dependency: d.name, mode, verdict, impact });
      }
    }
  }
  const sorted = rows.map((r, i) => [r, i]).sort((a, b) => rank[a[0].verdict] - rank[b[0].verdict] || a[1] - b[1]).map(([r]) => r);
  const counts = { hang: 0, fail: 0, degrade: 0 };
  for (const r of sorted) counts[r.verdict]++;
  return { rows: sorted, counts };
}

function drainTime(backlog, capacityPerSec, arrivalPerSec) {
  const net = capacityPerSec - arrivalPerSec;
  if (backlog <= 0 && net >= 0) return 0;
  if (net <= 0) return null;
  return Math.ceil(backlog / net);
}

function reconnectSchedule(n, windowMs, seed) {
  const rand = mulberry32(seed);
  const perSecond = new Map();
  for (let i = 0; i < n; i++) {
    const delay = Math.floor(rand() * windowMs);
    const sec = Math.floor(delay / 1000);
    perSecond.set(sec, (perSecond.get(sec) ?? 0) + 1);
  }
  let peak = 0;
  let busiest = 0;
  for (const [sec, count] of [...perSecond].sort((a, b) => a[0] - b[0])) {
    if (count > peak) { peak = count; busiest = sec; }
  }
  const seconds = Math.max(1, Math.ceil(windowMs / 1000));
  return { peakPerSecond: peak, busiestSecond: busiest, idealPeak: Math.ceil(n / seconds) };
}

function coldCacheHits(ticks, ttlTicks) {
  const expires = new Map();
  return ticks.map((keys, tick) => {
    const missed = new Set();
    let origin = 0;
    for (const k of keys) {
      if (tick < (expires.get(k) ?? -1)) continue;
      origin++;
      missed.add(k);
    }
    for (const k of missed) expires.set(k, tick + ttlTicks + 1);
    return origin;
  });
}

function warmupRamp(service, demand, policy, maxTicks) {
  const served = [];
  let total = 0;
  let shed = 0;
  let ticksToFull = null;
  let limit = policy.mode === 'ramp' ? policy.start : Infinity;
  for (let tick = 0; tick < maxTicks; tick++) {
    const remaining = Math.max(0, service.warmAfter - total);
    const effCap = service.capacity - Math.floor((service.capacity * service.coldPenaltyPct * remaining) / (100 * service.warmAfter));
    const offered = Math.min(demand, limit);
    const ok = offered <= effCap ? offered : 0;
    served.push(ok);
    total += ok;
    shed += demand - ok;
    if (ticksToFull === null && ok === demand) ticksToFull = tick;
    if (policy.mode === 'ramp') limit = offered > effCap ? Math.max(policy.start, Math.floor(limit / 2)) : limit + policy.step;
  }
  return { served, ticksToFull, shed };
}

// ---------- fixtures ----------

const FMEA = [
  { id: 'cache-dead', component: 'redis', mode: 'dead', severity: 4, likelihood: 4, detectability: 2 },
  { id: 'db-slow', component: 'postgres', mode: 'slow', severity: 8, likelihood: 5, detectability: 6 },
  { id: 'psp-slow', component: 'payments', mode: 'slow', severity: 9, likelihood: 4, detectability: 5 },
  { id: 'queue-poison', component: 'email-queue', mode: 'wrong', severity: 5, likelihood: 3, detectability: 8 },
  { id: 'az-loss', component: 'all', mode: 'dead', severity: 10, likelihood: 2, detectability: 1 },
  { id: 'db-dead', component: 'postgres', mode: 'dead', severity: 10, likelihood: 2, detectability: 1 },
];

const CALLS = [
  { caller: 'browser', callee: 'api', timeoutMs: 10000, retries: 0 },
  { caller: 'api', callee: 'orders', timeoutMs: 2000, retries: 2 },
  { caller: 'orders', callee: 'payments', timeoutMs: 1500, retries: 1 },
  { caller: 'orders', callee: 'db', timeoutMs: 500, retries: 0 },
  { caller: 'api', callee: 'search', timeoutMs: 800, retries: 1 },
  { caller: 'search', callee: 'index', timeoutMs: 300, retries: 3 },
];

const CHECKOUT = {
  components: [
    { name: 'api', deps: [
      { name: 'orders', kind: 'hard', timeoutMs: 2000 },
      { name: 'recommendations', kind: 'soft', timeoutMs: 200, fallback: 'show bestsellers' },
    ] },
    { name: 'orders', deps: [
      { name: 'postgres', kind: 'hard', timeoutMs: 500 },
      { name: 'payments', kind: 'hard' },
      { name: 'email', kind: 'soft', fallback: 'queue the receipt' },
    ] },
  ],
};

const SERVICE = { capacity: 1000, coldPenaltyPct: 80, warmAfter: 4000 };

// ---------- Lesson 1: walking failure modes ----------

const walk = lesson('failure-mode-walk', '"What if this dies?" Walking failure modes', `
## Follow-up #3a: "What if X goes down?"

Interviewers point at a box and ask what happens when it fails. A weak answer handles that one box. A strong answer has a **structure** it can apply to any box:

1. For each dependency on the request path, consider three modes: **dead** (refuses connections), **slow** (answers after seconds), **wrong** (answers with bad data: a poison message, a stale cache).
2. For each mode: how do we **detect** it, what does the **user** see, and what is the **mitigation** (fallback, retry, fail fast, failover)?
3. **Rank** what to discuss: you have minutes, so start with the worst combination of severity, likelihood and how hard it is to notice.
4. Check **timeouts** along the chain: a caller must give up later than its callee's retries finish, or the inner work is wasted.

**What you already know.** Course 54 \`blast-radius\` computed which services go down when one fails, and course 29 taught timeouts, retries, breakers and bulkheads one at a time. This lesson adds the systematic walk, the ranking (FMEA: failure mode and effects analysis) and the timeout-budget check across a whole chain.

**Slow is worse than dead.** A dead dependency fails fast and your fallback runs. A slow one holds threads and connections until every worker is stuck waiting, so one slow dependency takes down callers that only use it occasionally. That is why every call needs a timeout.

**Recap.** Backoff spreads retries out but does not reduce them; a circuit breaker or a retry budget is what cuts the volume while a dependency is failing ([backoff and breakers](/lesson/background-jobs/retries-failures/backoff)). A change that spans services fails as a saga, whose failure path runs compensations instead of a distributed rollback ([sagas and 2PC](/lesson/distributed-data/delivery-sagas/sagas-2pc)). The first items retrieve both; this lesson adds the walk.

### Worked example: ranking failure modes

\`\`\`js
function fmeaRank(rows) {
  return rows
    .map((r) => ({ id: r.id, severity: r.severity,
                   rpn: r.severity * r.likelihood * r.detectability }))  // 1
    .sort((a, b) => b.rpn - a.rpn || b.severity - a.severity)          // 2
    .map((r) => ({ id: r.id, rpn: r.rpn }));                             // 3
}
\`\`\`

Line 1 computes the risk priority number: severity x likelihood x detectability, each 1-10, where a high detectability score means **hard** to detect. Line 2 ranks by that number and breaks ties by severity. A slow database (8 x 5 x 6 = 240) outranks a full AZ loss (10 x 2 x 1 = 20): the AZ loss is worse but rare and loud, while the slow database is likely and quiet. Line 3 keeps what you would say out loud.

### Mid vs senior

| a mid answer says... | a senior answer adds... |
|---|---|
| "If Redis dies we fall back to the database." | Whether the database can absorb the full read load when the cache is gone. |
| "If the provider is down we retry with backoff and show an error." | Treats "slow" separately, with timeouts on every call and the thread-pool math. |
| Lists failures in the order they come to mind. | Ranks them and says why it is discussing these two first. |
| "We retry." | Checks that retries fit inside the caller's timeout and do not multiply load. |

### Common mistakes

- Answering only for the box the interviewer named, with no general method.
- Calls without timeouts, or a caller timeout shorter than the callee's retries.
- Falling back to a dependency that cannot carry the load (cache dies, database melts).
- Forgetting "wrong" failures: a poison message that crashes every consumer that reads it.

All drills here are deterministic analyzers over a toy design described as data; nothing calls a real service.
`, [
  retrieve('background-jobs/retries-failures/breakers-stop-retry-storms', quiz({
    slug: 'retrieve-retry-storm',
    title: 'Retrieve: what retries do to a failing provider',
    tier: 'core',
    prompt: 'The orders service retries every failed payment call 3 times with exponential backoff and jitter. The provider starts failing every call, and checkouts keep arriving at 400 a second. What does the retry policy do to the provider, and what limits it?',
    options: [
      'Jitter removes the extra load: the retries are spread so evenly that the provider still sees about 400 calls a second',
      'Backoff spreads the retries but still sends about 1,600 calls a second; a breaker or retry budget cuts the volume',
      'Exponential backoff alone is enough, because each retry waits twice as long, so the total stays at 400 calls a second',
      'Nothing changes for the provider: retries only add latency for our users, while the provider sees the same traffic',
    ],
    answer: 1,
    hints: ['Count the calls per checkout, not their timing.'],
    explanation: 'Each checkout now makes up to four calls, so a failing provider receives about 1,600 a second: backoff and jitter change *when* the calls arrive, not how many. A circuit breaker (stop calling for a while) or a retry budget (retries at most 10% of calls) is what cuts the volume, which is the "do not make it worse" half of a failure answer.',
    skills: ['reliability'],
  })),
  retrieve('distributed-data/delivery-sagas/sagas-with-compensation', quiz({
    slug: 'retrieve-saga-wrong-failure',
    title: 'Retrieve: a step fails for good',
    prompt: 'Checkout reserves stock, charges the card, then asks the shipping service for a label. Shipping rejects the order for good: the address cannot be served. What does the design do?',
    options: [
      'Wrap all three calls in one distributed transaction, so the rejection rolls back the charge and the stock with it',
      'Run the compensations in reverse: refund the charge, release the stock, and mark the order failed with the reason',
      'Retry the label request with backoff until shipping accepts it, keeping the charge and the stock reserved meanwhile',
      'Keep the charge and the reservation, and open a support ticket so an agent can refund the customer later by hand',
    ],
    answer: 1,
    hints: ['A permanent rejection is not a transient error.'],
    explanation: 'Each step committed locally, so there is nothing to roll back: the saga undoes them with compensating actions in reverse order and records why. Retrying a permanent rejection never ends, a distributed transaction across a payment provider is not available (and blocks when its coordinator fails), and a manual refund is the slow, error-prone version of the compensation.',
    skills: ['failure-analysis'],
  })),
  quiz({
    slug: 'quiz-slow-vs-dead',
    prompt: 'Why is a slow dependency often more dangerous than a dead one?',
    options: [
      'Calls to it hold threads and connections until callers run out of capacity, while a dead one fails fast',
      'A slow dependency usually returns partial or wrong data as well, so every caller ends up storing bad results',
      'Health checks never notice a slow dependency, so the load balancer keeps sending it traffic until it dies',
      'Slow dependencies cannot be retried',
    ],
    answer: 0,
    hints: ['What is a worker doing while it waits?'],
    explanation: 'A refused connection returns an error in milliseconds and the fallback runs. A slow call ties up a worker for seconds; with enough of them every worker is waiting, so even requests that do not touch the slow dependency queue up. Timeouts turn slow into fast failure.',
  }),
  flashcard({
    slug: 'card-dead-slow-wrong',
    front: 'What three failure modes should you walk for every dependency, and what three questions for each?',
    back: 'Modes: **dead**, **slow**, **wrong**. Questions: how do we **detect** it, what does the **user** see, and what is the **mitigation**?',
    explanation: 'The grid of modes and questions turns "what if it dies?" into a systematic walk instead of one ad-hoc answer.',
  }),
  stepsEx({
    slug: 'worked-redis-dies',
    title: '"What if the cache dies?"',
    prompt: 'Interviewer: "Your product pages read from Redis with a 95% hit rate. Redis dies. What happens?" Today: 20,000 reads/s; Postgres comfortably serves 3,000 reads/s.',
    steps: [
      { text: 'Detect: client errors and the cache hit-rate graph drop to zero within seconds. The naive mitigation is "fall back to the database".',
        question: 'With the cache gone, what read load hits Postgres?', options: ['20,000 reads/s instead of 1,000', '1,000 reads/s, unchanged', '3,000 reads/s'], answer: 0 },
      { text: 'Today Postgres sees only misses: 5% of 20,000 = 1,000 reads/s. Without the cache it sees all 20,000, almost 7x its capacity. The fallback would take the database down too, and with it checkout.',
        question: 'What is a better mitigation?', options: ['Fail fast on cache errors and serve a stale or reduced page, limiting how many requests may fall through to the database', 'Retry Redis five times per request with a short backoff, then fall back to Postgres for every read that still fails after that', 'Restart Postgres'], answer: 0 },
      { text: 'Guard the database: a fall-through limit (for example 2,500 reads/s) with the rest getting a degraded page (a CDN copy or a "prices loading" state). Checkout writes keep their headroom.',
        question: 'What prevents this from being a single point of failure next time?', options: ['A replicated cache with automatic failover, plus an in-process cache for the hottest items', 'A bigger single Redis node with twice the memory, so it is far less likely to fill up and die', 'Removing the cache'], answer: 0 },
      { text: 'Close with ranking: "Redis dying is loud and likely; the slow-Redis case is worse because calls hang, so every cache call has a 20 ms timeout." Senior extension: you checked that the fallback could carry the load, and it could not.' },
    ],
    hints: ['Compute the fallback load before trusting the fallback.'],
    explanation: 'The answer quantifies the fallback (20x the miss traffic) and discovers it would cause a second outage. Guarding the database and degrading the page is the real mitigation, and replication removes the single point of failure.',
    skills: ['failure-analysis', 'caching'],
  }),
  fnEx({
    slug: 'fmea-rank',
    title: 'Rank failure modes',
    tier: 'core',
    prompt:
      'Export `fmeaRank(rows)`. Each row is `{ id, component, mode, severity, likelihood, detectability }` with scores 1-10 (a high detectability score means hard to detect). The risk priority number is `severity * likelihood * detectability`.\n\n' +
      'Return `[{ id, rpn }]` sorted by `rpn` descending, then severity descending, then id ascending.',
    fn: 'fmeaRank',
    cases: [[FMEA], [FMEA.slice(4)], [[{ id: 'b', severity: 2, likelihood: 5, detectability: 5 }, { id: 'a', severity: 5, likelihood: 2, detectability: 5 }, { id: 'c', severity: 5, likelihood: 5, detectability: 2 }]]].map((args) => ({ args, expect: fmeaRank(...args) })),
    starter: S('fmeaRank(rows)'),
    solution: sol([fmeaRank]),
    hints: ['Sort on a computed value, and keep severity around for the tie-break.'],
    explanation: 'The slow database (240) and slow payment provider (180) lead; AZ loss and a dead database tie at 20 with equal severity, so the id decides. The ranking tells you what to discuss first: quiet, likely failures beat dramatic, rare ones. In the last case all three tie at 50, so severity decides, then the id.',
    skills: ['failure-analysis'],
  }),
  fnEx({
    slug: 'timeout-inversions',
    title: 'Find timeout inversions',
    prompt:
      'Export `timeoutInversions(calls)`. Each call edge is `{ caller, callee, timeoutMs, retries }`. When a service S calls a callee with timeout `t` and `r` retries, it can spend up to `t * (r + 1)` ms on that callee. That is an **inversion** if it exceeds the timeout of an edge that calls S: S\'s caller gives up while S is still working.\n\n' +
      'For every outer edge X->S and every inner edge S->Y (outer edges in input order, then inner edges in input order) where the inner worst case exceeds the outer timeout, return `{ caller: X, service: S, callee: Y, budgetMs, worstMs }`.',
    fn: 'timeoutInversions',
    cases: [[CALLS], [CALLS.slice(0, 2)], [[{ caller: 'a', callee: 'b', timeoutMs: 100, retries: 0 }, { caller: 'b', callee: 'c', timeoutMs: 50, retries: 1 }]]].map((args) => ({ args, expect: timeoutInversions(...args) })),
    starter: S('timeoutInversions(calls)'),
    solution: sol([timeoutInversions]),
    hints: ['Pair every edge into S with every edge out of S.', 'Retries mean `retries + 1` attempts.'],
    explanation: 'The API gives orders 2,000 ms, but orders may spend 1,500 x 2 = 3,000 ms on payments, so the API times out while orders is still retrying and the retries are wasted load. Search gives the index 300 x 4 = 1,200 ms against an 800 ms budget. The fix is to shrink inner timeouts or retries until each level fits inside its caller.',
    skills: ['reliability', 'failure-analysis'],
  }),
  fnEx({
    slug: 'give-up-time',
    title: 'How long does the user wait on a hung dependency?',
    prompt:
      'Export `giveUpTime(chain)`. `chain` lists the calls from the user inward: `[{ name, timeoutMs, retries }]`, where `timeoutMs` may be `null` (no timeout). The dependency at the end of the chain **never answers**.\n\n' +
      'Work from the innermost call outward. An attempt of call i lasts `min(timeoutMs_i, giveUp_(i+1))` (a `null` timeout counts as infinite; beyond the last call the hang is infinite), and `giveUp_i = attempt * (retries + 1)`.\n\n' +
      'Return `{ userWaitMs, maxLeafCalls }`: the outermost give-up time (`null` if infinite) and the product of `retries + 1` over the chain (the most calls the hung dependency can receive per user request).',
    fn: 'giveUpTime',
    cases: [
      [[{ name: 'browser->api', timeoutMs: 10000, retries: 0 }, { name: 'api->orders', timeoutMs: 2000, retries: 2 }, { name: 'orders->db', timeoutMs: 500, retries: 2 }]],
      [[{ name: 'api->orders', timeoutMs: 3000, retries: 1 }, { name: 'orders->psp', timeoutMs: null, retries: 0 }]],
      [[{ name: 'api->orders', timeoutMs: null, retries: 0 }, { name: 'orders->psp', timeoutMs: null, retries: 3 }]],
      [[{ name: 'a->b', timeoutMs: 1000, retries: 3 }, { name: 'b->c', timeoutMs: 200, retries: 3 }, { name: 'c->d', timeoutMs: 100, retries: 3 }]],
    ].map((args) => ({ args, expect: giveUpTime(...args) })),
    starter: S('giveUpTime(chain)'),
    solution: sol([giveUpTime]),
    hints: ['Loop from the end of the array to the start, carrying the inner give-up time.', '`Math.min(x, Infinity)` is `x`; `Infinity * 3` is still infinite.'],
    explanation: 'With timeouts everywhere, the user waits a bounded 4,500 ms but the database receives up to 9 calls per request: retries at every layer multiply load exactly when the database is struggling. With no timeout at all, the user waits forever. The last chain shows 64 calls to the leaf for one user request, which is why retries belong at one layer, not every layer.',
    skills: ['reliability'],
    reviewOf: ref(M, 'failure-mode-walk', 'failure-table'),
  }),
  outputEx({
    slug: 'output-rpn',
    title: 'Loud and rare versus quiet and likely',
    code: code`
      const modes = [
        { id: 'region-down', s: 10, l: 1, d: 1 },
        { id: 'db-slow', s: 7, l: 6, d: 6 },
        { id: 'stale-cache', s: 4, l: 7, d: 8 },
      ];
      const ranked = modes.map((m) => [m.id, m.s * m.l * m.d]).sort((a, b) => b[1] - a[1]);
      for (const [id, rpn] of ranked) console.log(id.padEnd(12) + rpn);`,
    hints: ['Multiply the three scores for each mode.'],
    explanation: 'The slow database scores 7 x 6 x 6 = 252 and prints first, the stale cache 4 x 7 x 8 = 224 second, and the region outage 10 x 1 x 1 = 10 last. The dramatic failure ranks lowest because it is rare and impossible to miss, while a stale cache is likely and quiet.',
  }),
  parsonsEx({
    slug: 'parsons-give-up',
    title: 'Give-up time from the inside out',
    prompt: 'Arrange the lines into `userWait(chain)`: the innermost dependency hangs, each hop has a timeout and retries, and the result is how long the outermost caller waits.',
    lines: [
      'function userWait(chain) {',
      '  let inner = Infinity;',
      '  for (let i = chain.length - 1; i >= 0; i--) {',
      '    const attempt = Math.min(chain[i].timeoutMs, inner);',
      '    inner = attempt * (chain[i].retries + 1);',
      '  }',
      '  return inner;',
      '}',
    ],
    distractors: ['  for (let i = 0; i < chain.length; i++) {'],
    hints: ['The innermost call determines how long the next call out waits.'],
    explanation: 'The hang starts at the innermost dependency, so the loop walks from the end of the chain outward, carrying each level\'s give-up time into the next. The distractor walks from the user inward, so each attempt would be bounded by a level that has not been computed yet.',
  }),
  spotEx({
    slug: 'spot-retries-ignored',
    title: 'An inversion the checker misses',
    prompt: 'The API gives orders 2,000 ms; orders calls payments with a 1,500 ms timeout and 1 retry, so orders can spend 3,000 ms. `findInversions` reports nothing. Click the buggy line.',
    code: code`
      function findInversions(calls) {
        const out = [];
        for (const outer of calls) {
          for (const inner of calls) {
            if (inner.caller !== outer.callee) continue;
            const worst = inner.timeoutMs + inner.retries;
            if (worst > outer.timeoutMs) out.push(outer.callee + '->' + inner.callee);
          }
        }
        return out;
      }`,
    bugLines: [6],
    hints: ['How many attempts does one retry mean, and how long can each take?'],
    explanation: 'Line 6 adds the retry count to the timeout (1,501 ms) instead of multiplying the timeout by the number of attempts (1,500 x 2 = 3,000 ms). Each retry is a whole new attempt that can use the full timeout.',
    skills: ['debugging'],
  }),
  matchEx({
    slug: 'match-mode-mitigation',
    title: 'Failure mode to mitigation',
    prompt: 'Match each failure with the mitigation you would name first.',
    pairs: [
      ['Payment provider answers in 20 s instead of 300 ms', 'Tight timeout plus circuit breaker'],
      ['Redis node dies with a 95% hit rate', 'Cap fall-through load and serve a degraded page'],
      ['One malformed message crashes every consumer', 'Park the poison message after N attempts'],
      ['Primary database instance is lost', 'Promote a replica and fence the old primary'],
      ['Recommendations service is down', 'Hide the widget and show bestsellers'],
    ],
    hints: ['Slow, dead, wrong: each has its own typical fix.'],
    explanation: 'Slow calls need timeouts and breakers, a dead cache needs load protection for what sits behind it, poison messages need parking (a dead-letter queue, course 40), lost primaries need failover with fencing (course 57 owns the mechanics), and soft dependencies degrade.',
    skills: ['failure-analysis'],
  }),
  quiz({
    slug: 'quiz-senior-failure',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "What happens if the payment provider has an outage?" Which answer is the strongest senior answer?',
    options: [
      'Slow is the dangerous case: a 2 s timeout and a breaker keep threads free. Orders then wait as pending-payment and a job retries them with the same idempotency key, so browsing and carts stay up and no one is charged twice.',
      'Integrate a second payment provider in an active-active setup with automatic routing, plus a multi-region deployment of the checkout service, so an outage at any single provider or region can never stop us from charging.',
      'We would catch the error from the provider and show the user a message asking them to try again later. Our monitoring would alert us, and we would contact the provider\'s support team to find out when they will be back online.',
      'The payment call would fail, so the order would not be created. We retry the payment call a few times with exponential backoff and jitter, and if it keeps failing we return a friendly error to the user and log it for later review.',
    ],
    answer: 0,
    hints: ['Look for the slow case, protecting the rest of the system, and a correct recovery path.'],
    explanation: 'The first answer separates slow from dead, protects capacity with a timeout and breaker, defers payment safely, and keeps retries idempotent. The retry answer is a passing mid answer: retries with backoff are right, but it ignores the slow case, loses the order instead of deferring it, and never says what stops a duplicate charge. The error-message answer gives up on the orders. The second provider plus multi-region build is over-engineered for a common, survivable outage.',
  }),
  writtenEx({
    slug: 'written-failure-walk',
    title: 'Mock answer: walk the failure modes of checkout',
    difficulty: 2,
    prompt:
      '**Interviewer:** "Here is your checkout path: browser -> API -> orders service -> Postgres, plus a call to the payment provider and an email sender. Walk me through what can fail."\n\n' +
      'Write your answer (8-12 sentences). Use the dead/slow/wrong grid, say how each failure is detected, and say which two you would prioritize and why.',
    starter: 'Method:\n\nPostgres:\n\nPayment provider:\n\nEmail sender:\n\nTop two and why:\n',
    solution:
      'I would walk each dependency through dead, slow and wrong, and for each say detection, user impact and mitigation. Postgres dead: orders fail; detection is connection errors and the health check; mitigation is failover to a synchronous replica, which costs about 30 seconds of errors. Postgres slow: the dangerous one, because the orders service has a fixed pool and slow queries exhaust it; detection is p99 query latency and pool wait time; mitigation is a statement timeout of about 500 ms and shedding non-essential queries. The payment provider dead: we fail fast and keep the order as pending-payment so a job can retry later with the same idempotency key. The provider slow: a 2 second timeout plus a circuit breaker so threads stay free; detection is the provider latency graph. The provider wrong, for example a timeout after the charge succeeded: the idempotency key and a reconciliation job make sure we neither double-charge nor lose the payment. Email is a soft dependency: if it is dead or slow, the receipt goes to a queue and sends later, so checkout never waits on it. A poison message in the email queue is parked after three attempts. I would prioritize the slow database and the slow payment provider, because both are likely, quiet at first, and can take down all of checkout by exhausting workers, whereas a dead dependency is loud and fails fast.',
    rubric: rubric([
      ['mid-grid', 'Mid bar: walks at least two dependencies through more than one failure mode.'],
      ['mid-detection', 'Mid bar: says how each failure is detected (a metric or check), not just how it is fixed.'],
      ['mid-soft-dependency', 'Mid bar: treats email as a soft dependency that must not block checkout.'],
      ['mid-timeouts', 'Mid bar: puts a timeout on every call on the path.'],
      ['senior-priority', 'Senior bar: ranks failures and justifies the top two by likelihood and detectability, not drama.'],
      ['senior-wrong', 'Senior bar: covers a "wrong" failure such as an ambiguous timeout after a successful charge.'],
    ]),
    hints: ['Dead, slow, wrong for each box.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The method is what the interviewer is looking for: a grid you could apply to any box they point at.',
    skills: ['failure-analysis', 'reliability'],
    reviewOf: ref(M, 'failure-mode-walk', 'written-slow-provider'),
  }),
  writtenEx({
    slug: 'written-slow-provider',
    title: 'Senior follow-up: the provider is slow, not down',
    prompt:
      '**Interviewer:** "The payment provider is not down. It is answering in 20 seconds instead of 300 ms, at 400 checkouts per second. Each orders-service instance has 50 worker threads and you run 10 instances. Walk me through the next five minutes, then tell me what the design should have been."\n\n' +
      'Write the answer (10-14 sentences). Use Little\'s law (in-flight = rate x latency) for at least one number.',
    starter: 'Minute by minute:\n\nThe numbers:\n\nWhat I do right now:\n\nWhat the design should be:\n',
    solution:
      'By Little\'s law, 400 checkouts per second at 20 seconds each means 8,000 calls in flight, but the fleet has only 10 x 50 = 500 worker threads. Within about 1.25 seconds every thread is waiting on the provider, so the orders service stops answering anything, including order history and cart updates that never touch payments. The API in front then times out on orders, users retry, and the retries add load to an already saturated service, so within a minute the outage spreads to everything behind the API. Health checks may even start failing, so the load balancer pulls instances and the remaining ones take more traffic. Right now I would trip a circuit breaker on the provider (or shorten its timeout to about 2 seconds) so threads come back, and put checkouts into a pending-payment state with a clear message to users. The design should have had a timeout on the provider call sized from its p99 (around 1-2 seconds), a circuit breaker that opens when the error or timeout rate passes a threshold, and a bulkhead: a separate, small thread or connection pool for payment calls, so a slow provider can only exhaust its own 50 slots and the rest of the service keeps working. Better still, payment authorization can be asynchronous: the order is accepted as pending, a worker calls the provider with an idempotency key, and the user is notified. That turns a slow provider into delayed confirmations instead of an outage. I would also alert on provider latency directly, so we see the slowdown before thread pools are exhausted. The general lesson I would say out loud: every remote call needs a timeout, a budget of concurrent calls, and a plan for what the user sees when the budget is used up.',
    rubric: rubric([
      ['mid-numbers', 'Mid bar: uses Little\'s law to show in-flight calls exceed available workers.'],
      ['mid-spread', 'Mid bar: explains how the slowdown spreads to requests that never call the provider.'],
      ['mid-timeout-breaker', 'Mid bar: proposes a timeout and a circuit breaker as the immediate fix.'],
      ['senior-bulkhead', 'Senior bar: isolates payment calls with a bulkhead so one dependency cannot take all capacity.'],
      ['senior-async', 'Senior bar: redesigns payment as asynchronous with idempotency so slowness becomes delay, not outage.'],
      ['senior-detect-early', 'Senior bar: alerts on the dependency\'s latency before saturation, not only on user errors.'],
    ]),
    hints: ['8,000 in flight against 500 threads.', 'What stops one slow dependency from taking all the threads?'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Course 29 taught timeouts, breakers and bulkheads as separate mechanisms; the senior answer composes them with numbers and turns the slow path into an asynchronous one.',
    skills: ['senior-signals', 'reliability'],
  }),
  diagramEx({
    slug: 'critique-checkout-failures', task: 'critique', title: 'Critique: what dies first in this checkout?',
    tier: 'core',
    prompt: 'Walk this checkout with dead, slow and wrong in mind. Flag each box or arrow that breaks under a failure and tag what is wrong with it. Not every box is flawed.\n\nCheckout runs on two API instances. Orders live in one Postgres server. Charges go through a replicated job queue to two payment workers, and receipts are emailed.',
    given: { elements: [['web', 'client', 'Browser'], ['api', 'service', 'Checkout API', 2], ['db', 'db', 'Orders DB (single server)'], ['jobs', 'queue', 'Payment jobs (replicated)', 2],
      ['payw', 'worker', 'Payment workers', 2], ['psp', 'third-party', 'Payment provider'], ['mail', 'third-party', 'Email provider']],
      flows: [['web', 'api', 'sync', 'POST /checkout'], ['api', 'db', 'sync', 'insert order'], ['api', 'mail', 'sync', 'send receipt before responding'], ['api', 'jobs', 'async', 'enqueue charge'],
        ['jobs', 'payw', 'async'], ['payw', 'psp', 'sync', 'charge card, retried on timeout with no key'], ['payw', 'db', 'sync', 'mark order paid']] },
    flaws: [
      { target: 'db', tag: 'spof', why: 'One Postgres server and no standby: when it dies, checkout and the payment workers both stop. Add a synchronous standby with automatic failover.' },
      { target: 'f3', tag: 'sync-third-party', why: 'Every checkout waits for the email provider; when it is slow, checkout is slow. Send the receipt from a queue after the response.' },
      { target: 'f6', tag: 'missing-idempotency', why: 'A timeout after a successful charge is a "wrong" failure: the retry charges the card twice. Send the order id as the provider\'s idempotency key.' },
    ],
    hints: ['Which box has no partner?', 'Which call leaves your system before the user gets an answer?', 'What happens when the provider times out after it already charged?'],
    explanation: 'Each flaw is one cell of the dead/slow/wrong grid: the database is the dead case (a single point of failure), the email call is the slow case (a third party on the request path), and the unkeyed retry is the wrong case (an ambiguous timeout turns into a double charge). The replicated queue and the two workers are fine.',
    skills: ['failure-analysis', 'system-design'],
  }),
  writtenEx({
    slug: 'explain-slow-is-worse',
    title: 'Explain it back: dead, slow, wrong',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why do you walk dead, slow and wrong for every dependency, and why does "slow" usually rank highest?',
    solution: 'One box fails in different ways, each with its own detection and fix, so the grid keeps the answer complete. Slow ranks highest because hanging calls hold threads until every worker waits, which takes down requests that never touch that dependency; a timeout on every call turns slow into a fast failure.',
    rubric: rubric([
      ['why', 'Gives the why: slow calls hold threads, so the outage spreads to unrelated requests.'],
      ['grid', 'Each mode needs its own detection and mitigation, so all three are walked.'],
      ['timeout', 'Names the fix: a timeout on every call (with a breaker).'],
    ]),
    hints: ['What is a worker doing while it waits?'],
    explanation: 'The grid is the method; the ranking is the judgement. Saying why slow beats dead shows you understand capacity, not just failure.',
    skills: ['failure-analysis'],
  }),
  fnEx({
    slug: 'failure-table',
    title: 'Challenge: generate the failure table',
    difficulty: 3,
    prompt:
      'Export `failureTable(design)`. `design.components` is `[{ name, deps: [{ name, kind, timeoutMs?, fallback? }] }]` where `kind` is `\'hard\'` or `\'soft\'`. For each component, each dependency, and each mode in the order `\'dead\'`, `\'slow\'`, produce a row `{ component, dependency, mode, verdict, impact }`:\n\n' +
      '- **slow** with no `timeoutMs` (missing or null): verdict `\'hang\'`, impact `\'<component> hangs waiting on <dependency>\'`.\n' +
      '- otherwise, a **hard** dependency with no `fallback`: verdict `\'fail\'`, impact `\'<component> fails\'`;\n' +
      '- otherwise (soft, or hard with a fallback): verdict `\'degrade\'`, impact is the `fallback`, or `\'skip <dependency>\'` if there is none.\n' +
      '- For a **slow** row that is not a hang, append `\' after <timeoutMs> ms\'` to the impact.\n\n' +
      'Return `{ rows, counts }`: rows sorted by verdict (`hang`, then `fail`, then `degrade`), keeping generation order within a verdict, and `counts` as `{ hang, fail, degrade }`.',
    fn: 'failureTable',
    cases: [
      [CHECKOUT],
      [{ components: [{ name: 'feed', deps: [{ name: 'ads', kind: 'soft', timeoutMs: 100 }, { name: 'graph', kind: 'hard', timeoutMs: 300, fallback: 'cached feed' }] }] }],
      [{ components: [{ name: 'worker', deps: [] }, { name: 'web', deps: [{ name: 'auth', kind: 'hard', timeoutMs: null }] }] }],
    ].map((args) => ({ args, expect: failureTable(...args) })),
    starter: S('failureTable(design)'),
    solution: sol([failureTable]),
    hints: [
      'Generate every row first, then sort. A stable sort by verdict rank keeps generation order inside each verdict.',
      'Decide hang first; only non-hang rows get the fail/degrade logic and the "after N ms" suffix.',
      'Count after sorting, or while generating; the counts are the same.',
    ],
    explanation: 'This is the failure-mode walk as a table you could draw on the whiteboard. The sort puts the worst rows on top: a hard dependency with no timeout (payments, here) hangs the orders service, which is worse than failing because it consumes every worker. Soft dependencies with fallbacks degrade, which is what you want most rows to say.',
    skills: ['failure-analysis', 'reliability'],
  }),
]);

// ---------- Lesson 2: recovery ----------

const recovery = lesson('recovery', '"And when it comes back?" Herds, cold caches and backlogs', `
## Follow-up #3b: "What happens when it comes back?"

Recovery is its own failure mode. Three things hit a system the moment a dependency returns:

1. **The backlog**: everything that queued during the outage. How long does it take to drain? Only as long as capacity exceeds the new arrivals: drain time = backlog / (capacity - arrival rate), and **never** if arrivals match capacity.
2. **The herd**: every client that was disconnected reconnects at once. Spread them with **jittered** reconnect delays.
3. **The cold start**: caches are empty and connection pools are cold, so the recovered service is *weaker* than normal while traffic is *higher* than normal. Admit traffic gradually (a warm-up ramp) instead of opening the floodgates, or it falls over again and never warms up. That loop is called a *metastable failure*.

**What you already know.** Course 54 \`simulate-backlog\` stepped a queue tick by tick; here you use the closed form. Request coalescing (single-flight) is the classic cold-cache fix and is already drilled in courses 25, 42 and 04; cite it rather than rebuilding it. Course 29 and course 40 taught jittered backoff for retries; reconnect storms are the same idea applied to a whole fleet of clients.

**Recap.** An outbox relay can crash after publishing and before marking its rows, so after an outage it publishes some events twice and every consumer must be idempotent ([transactional outbox](/lesson/background-jobs/outbox-observability/transactional-outbox)). The first item retrieves it; the backlog it drains is this lesson's subject.

### Worked example: drain time

\`\`\`js
function drainTime(backlog, capacityPerSec, arrivalPerSec) {
  const net = capacityPerSec - arrivalPerSec;   // 1: spare capacity per second
  if (backlog <= 0 && net >= 0) return 0;       // 2: nothing to drain
  if (net <= 0) return null;                    // 3: it never drains
  return Math.ceil(backlog / net);              // 4: seconds until empty
}
\`\`\`

Line 1 is the key idea: only the *spare* capacity drains the backlog, because new work keeps arriving. Line 3 returns \`null\` (never) instead of a division by zero or \`Infinity\`. A 20-minute outage at 500 jobs/s builds 600,000 jobs; with 800 jobs/s of capacity the spare is 300/s, so line 4 gives 2,000 s: **33 minutes**, longer than the outage itself. That is the number to say before the interviewer asks.

### Mid vs senior

| a mid answer says... | a senior answer adds... |
|---|---|
| "The queue will drain once the service is back." | How long it takes, from spare capacity, and whether it ever does. |
| "Clients reconnect." | Jittered reconnects over a window, with the peak rate that window allows. |
| "The cache warms up." | That the cold service is weaker, so admission ramps up as it warms. |
| Treats recovery as the end of the incident. | Treats recovery as a phase with its own risks, plans and dashboards. |

### Common mistakes

- Dividing the backlog by total capacity instead of spare capacity.
- Reconnecting every client immediately, or with the same fixed delay (a synchronized herd).
- Letting every key in a cold cache expire at the same moment later, causing a second stampede.
- Opening full traffic to a cold service, which collapses and never warms up.

These are toy simulations with integer ticks; they leave out real network timing.
`, [
  retrieve('background-jobs/outbox-observability/relay-is-at-least-once', quiz({
    slug: 'retrieve-relay-after-outage',
    title: 'Retrieve: the relay after an outage',
    tier: 'core',
    prompt: 'The broker was down for 15 minutes, and 450,000 outbox rows piled up. The relay resumes, publishes a batch of 500, and crashes before marking those rows sent. What must be true for the restart to be safe?',
    options: [
      'Nothing extra: the relay restarts from the first unmarked row, so each event still reaches every consumer once',
      'Consumers dedupe by event id, because the restarted relay publishes those 500 events a second time',
      'The relay must delete the outbox rows before publishing them, so a crash can never publish a row twice',
      'The broker must be configured for exactly-once delivery, which removes duplicates before consumers see them',
    ],
    answer: 1,
    hints: ['The rows were published but not marked.'],
    explanation: 'The relay is at-least-once: a crash between publish and mark republishes the batch, so consumers must ignore an event id they already processed. Deleting rows before publishing turns the crash into lost events, and a broker setting cannot see your consumer\'s side effects.',
    skills: ['background-jobs', 'idempotency'],
  })),
  quiz({
    slug: 'quiz-drain',
    prompt: 'A queue holds 120,000 jobs after an outage. Workers process 1,000 jobs/s and 800 jobs/s keep arriving. How long until it is empty?',
    options: ['600 s', '120 seconds', '150 seconds', 'It never drains'],
    answer: 0,
    hints: ['Only the spare capacity drains the backlog.'],
    explanation: 'Spare capacity is 1,000 - 800 = 200 jobs/s, so 120,000 / 200 = 600 seconds. Dividing by the full 1,000 jobs/s (120 s) forgets that new jobs keep arriving.',
  }),
  flashcard({
    slug: 'card-metastable',
    front: 'What is a metastable failure, and how do you avoid it during recovery?',
    back: 'A state where the system stays broken even after the trigger is gone: a cold, weakened service receives full (often extra) traffic, overloads, and never gets to warm up. Avoid it by **ramping admission** up as caches and pools warm, and by shedding the excess.',
    explanation: 'Retries and reconnect herds make recovery traffic higher than normal exactly when capacity is lower.',
  }),
  stepsEx({
    slug: 'worked-comes-back',
    title: 'The first minutes after recovery',
    prompt: 'Interviewer: "Your notification service lost its database for 15 minutes. 200,000 websocket clients disconnected, and 450,000 notifications queued. The database is back. What happens now?" Workers send 1,000 notifications/s; 500/s arrive normally.',
    steps: [
      { text: 'Three things arrive at once: the backlog, the reconnecting clients, and a cold cache in front of the database.',
        question: 'How long does the backlog take to drain?', options: ['900 seconds (15 minutes)', '450 seconds (7.5 minutes)', '30 seconds'], answer: 0 },
      { text: 'Spare capacity is 1,000 - 500 = 500/s, so 450,000 / 500 = 900 s. Recovery takes as long as the outage. Senior move: send recent notifications first and drop stale ones ("your ride is 2 minutes away" from 15 minutes ago is noise).',
        question: 'If all 200,000 clients reconnect in the same second, what happens?', options: ['The auth and connection layer sees 200,000 handshakes in one second and may fall over again', 'Nothing; connections are cheap', 'Clients cannot reconnect at all until their old sessions time out on the server, about an hour later'], answer: 0 },
      { text: 'A synchronized herd. Clients should reconnect after a random delay within a window: with a 60 s window, the expected peak is about 3,400 per second instead of 200,000.',
        question: 'The cache is empty and every reconnecting client loads its inbox. What protects the database?', options: ['Admit load gradually and coalesce identical loads', 'Raise the cache TTL', 'Turn off the cache'], answer: 0 },
      { text: 'A warm-up ramp lets the service admit more traffic each second as hit rates climb, and coalescing (the single-flight pattern from course 25) makes concurrent loads of the same inbox share one database query. Close: "Recovery is a phase with its own dashboard: backlog age, reconnect rate, cache hit rate."' },
    ],
    hints: ['Backlog, herd, cold cache: in that order.'],
    explanation: 'The answer quantifies the drain, prioritizes fresh work, spreads the herd with jitter, and protects the cold database with a ramp. Treating recovery as a planned phase is the senior signal.',
    skills: ['failure-analysis', 'reliability'],
  }),
  fnEx({
    slug: 'drain-time',
    title: 'Backlog drain time',
    tier: 'core',
    prompt:
      'Export `drainTime(backlog, capacityPerSec, arrivalPerSec)`. Spare capacity is `capacityPerSec - arrivalPerSec`. Return:\n\n' +
      '- `0` when the backlog is 0 (or less) and spare capacity is not negative;\n' +
      '- `null` when spare capacity is 0 or negative (it never drains);\n' +
      '- otherwise `Math.ceil(backlog / spare)` seconds.',
    fn: 'drainTime',
    cases: [[600000, 800, 500], [120000, 1000, 800], [5000, 300, 300], [0, 100, 50], [10, 100, 150], [1, 3, 0], [0, 100, 100], [5, 101, 100]].map((args) => ({ args, expect: drainTime(...args) })),
    starter: S('drainTime(backlog, capacityPerSec, arrivalPerSec)'),
    solution: sol([drainTime]),
    hints: ['Compute the spare capacity first.', 'Return `null`, not `Infinity`: "never" must survive JSON.'],
    explanation: 'Spare capacity, not total capacity, drains a backlog. When arrivals equal capacity the backlog stays the same size forever, so the honest answer is "never, unless we add workers or shed load". Returning `null` keeps that answer representable in JSON and impossible to confuse with a big number.',
    skills: ['capacity-estimation', 'background-jobs'],
    reviewOf: ref(M, 'recovery', 'warmup-ramp'),
  }),
  fnEx({
    slug: 'reconnect-schedule',
    title: 'Jittered reconnects',
    prompt:
      'Export `reconnectSchedule(n, windowMs, seed)`. `n` clients reconnect after an outage. Create **one** generator `rand = mulberry32(seed)` (given in the starter) and, for each client in turn, delay = `Math.floor(rand() * windowMs)`. Bucket the delays into seconds (`Math.floor(delay / 1000)`).\n\n' +
      'Return `{ peakPerSecond, busiestSecond, idealPeak }`: the largest bucket count, its second (the earliest on ties), and `Math.ceil(n / seconds)` where `seconds = max(1, Math.ceil(windowMs / 1000))`. With `n = 0`, peak and busiest second are 0.',
    fn: 'reconnectSchedule',
    cases: [[1000, 10000, 42], [1000, 0, 7], [5000, 60000, 1], [0, 5000, 3], [30, 3000, 99]].map((args) => ({ args, expect: reconnectSchedule(...args) })),
    starter: SH([mulberry32], 'reconnectSchedule(n, windowMs, seed)'),
    solution: sol([reconnectSchedule], [mulberry32]),
    hints: ['Call `mulberry32(seed)` once, outside the loop.', 'A `Map` from second to count is enough.'],
    explanation: 'With a 10 s window, 1,000 clients peak at a little over the ideal 100 per second; without jitter all 1,000 land in second 0. Random delays are not perfectly even, so size the reconnect path for somewhat more than the ideal peak. Seeding the generator makes the "random" schedule reproducible, which is how you test it.',
    skills: ['reliability'],
  }),
  fnEx({
    slug: 'cold-cache-hits',
    title: 'Origin load while a cache warms',
    prompt:
      'Export `coldCacheHits(ticks, ttlTicks)`. `ticks[i]` is the array of keys requested in tick `i`. The cache starts empty. A request for a key that is not cached goes to the origin; within one tick **every** miss counts (no coalescing). At the end of tick `t`, every key that missed in it is cached and served from cache in ticks `t + 1` through `t + ttlTicks`.\n\n' +
      'Return the number of origin requests per tick, as an array.',
    fn: 'coldCacheHits',
    cases: [
      [[['a', 'a', 'b', 'a'], ['a', 'b', 'c'], ['a', 'c'], ['a', 'b', 'c'], ['a']], 2],
      [[['k', 'k', 'k', 'k', 'k'], ['k'], ['k'], ['k', 'k']], 1],
      [[['x', 'y'], [], ['x', 'y'], ['x', 'y']], 5],
      [[], 3],
    ].map((args) => ({ args, expect: coldCacheHits(...args) })),
    starter: S('coldCacheHits(ticks, ttlTicks)'),
    solution: sol([coldCacheHits]),
    hints: ['Store, per key, the first tick at which it is no longer cached.', 'Cache the missed keys only after processing the whole tick.'],
    explanation: 'The first tick of a cold cache sends every request for a hot key to the origin: four requests, three of them for the same key. With coalescing (course 25 single-flight) that tick would cost two origin calls, one per key. The second case shows a key costing an origin call again every time its TTL runs out; when many keys are loaded in the same tick they all expire in the same tick too, which repeats the stampede, so TTLs get random jitter.',
    skills: ['caching'],
  }),
  outputEx({
    slug: 'output-synchronized-expiry',
    title: 'The second stampede',
    code: code`
      const ttl = 3;
      const expiresAt = new Map();
      const keys = ['p1', 'p2', 'p3', 'p4'];
      for (let tick = 0; tick < 8; tick++) {
        let misses = 0;
        for (const k of keys) {
          if (tick < (expiresAt.get(k) ?? -1)) continue;
          misses++;
          expiresAt.set(k, tick + ttl + 1);
        }
        console.log('tick ' + tick + ': ' + misses + ' origin calls');
      }`,
    hints: ['All four keys are loaded in the same tick.'],
    explanation: 'All four keys miss at tick 0 and are cached until tick 4, so ticks 1 to 3 cost nothing. At tick 4 they all expire together and miss again, then again at tick 0 + 2 x 4 = 8 (outside the loop). A warm-up that loads everything at once schedules a stampede every TTL, which is why TTLs get random jitter.',
  }),
  parsonsEx({
    slug: 'parsons-reconnect',
    title: 'Reconnect peaks with one generator',
    prompt: 'Arrange the lines into `peak(n, windowMs, seed)`, which returns the largest number of reconnects in any one second. `mulberry32` is given.',
    lines: [
      'function peak(n, windowMs, seed) {',
      '  const rand = mulberry32(seed);',
      '  const delays = Array.from({ length: n }, () => Math.floor(rand() * windowMs));',
      '  const seconds = delays.map((d) => Math.floor(d / 1000));',
      '  const counts = seconds.reduce((m, s) => m.set(s, (m.get(s) ?? 0) + 1), new Map());',
      '  return Math.max(0, ...counts.values());',
      '}',
    ],
    distractors: ['  const delays = Array.from({ length: n }, () => Math.floor(mulberry32(seed)() * windowMs));'],
    hints: ['How many generators should there be?'],
    explanation: 'One generator is created first and advanced once per client, then delays become seconds and seconds become counts. The distractor creates a fresh generator with the same seed for every client, so every client draws the same first number and reconnects in the same second: a synchronized herd disguised as jitter.',
  }),
  spotEx({
    slug: 'spot-same-seed',
    title: 'Jitter that does not spread',
    prompt: '`schedule(1000, 30000, 5)` should spread 1,000 reconnects over 30 seconds, but all 1,000 land in the same second. Click the buggy line.',
    code: code`
      function schedule(n, windowMs, seed) {
        const delays = [];
        for (let i = 0; i < n; i++) {
          const rand = mulberry32(seed);
          delays.push(Math.floor(rand() * windowMs));
        }
        return delays;
      }`,
    bugLines: [4],
    hints: ['What does a freshly seeded generator return first, every time?'],
    explanation: 'Line 4 creates a new generator with the same seed for each client, so every client gets the generator\'s first value and the same delay. The generator must be created once, before the loop, so each call to `rand()` advances it.',
    skills: ['debugging', 'reliability'],
  }),
  fillEx({
    slug: 'fill-drain',
    title: 'Drain time, never as null',
    prompt: 'Complete `drainTime` so it uses spare capacity and returns `null` when the backlog never drains.',
    template: 'const spare = capacity ___ arrivals;\nif (spare ___ 0) return null;\nreturn Math.___(backlog / spare);',
    blanks: [['-'], ['<='], ['ceil']],
    hints: ['New work keeps arriving while you drain.'],
    explanation: 'Spare capacity is capacity minus arrivals; at zero or below the queue never shrinks, so the function returns `null`; otherwise round up, because a partial second still has to happen.',
    skills: ['capacity-estimation'],
  }),
  quiz({
    slug: 'quiz-senior-recovery',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "The database is back after 10 minutes. Are we done?" Which answer is the strongest senior answer?',
    options: [
      'Not yet. The job backlog drains only with spare capacity, about 20 minutes here; clients reconnect with jitter over a minute; and the cold cache means we ramp admitted traffic up as hit rates recover, shedding the excess.',
      'Yes: the database is healthy again, so the alerts will resolve on their own and users can simply refresh the page. We should write the postmortem now while the timeline and details of the outage are still fresh in our minds.',
      'Mostly. The queued jobs will be processed and the cache will warm up as users come back, so I would watch the queue and the dashboards for a while and scale the workers up if the backlog and the error rate still look high after an hour.',
      'No. We should fail over to a second region and run there until we have rebuilt the primary database from backups, then migrate everything back during a scheduled maintenance window next weekend.',
    ],
    answer: 0,
    hints: ['Backlog, herd, cold start.'],
    explanation: 'The first answer quantifies the drain, spreads the herd and protects the cold service with a ramp. "Watch the dashboards" is a reasonable mid answer without numbers or protection. Declaring victory ignores recovery risk, and a region failover after the database recovered is over-engineered churn.',
  }),
  writtenEx({
    slug: 'written-drain-plan',
    title: 'Mock answer: the backed-up queue',
    difficulty: 2,
    tier: 'core',
    prompt:
      '**Interviewer:** "Your invoice-PDF workers were down for 20 minutes. 300,000 jobs queued; 250 new jobs arrive per second; each worker does 50 jobs/s and you run 8. How long until we are caught up, what would you change right now, and what do you tell customers?"\n\n' +
      'Write the answer (6-10 sentences) with the arithmetic.',
    starter: 'Drain math:\n\nWhat I change now:\n\nOrdering of work:\n\nCustomer message:\n',
    solution:
      'Capacity is 8 x 50 = 400 jobs/s and arrivals are 250/s, so the spare capacity is 150 jobs/s and the 300,000-job backlog takes 2,000 seconds, about 33 minutes, to drain: longer than the outage. Right now I would scale workers out, for example to 20 (1,000 jobs/s, 750 spare), which drains it in about 7 minutes, after checking that the database and object store behind the workers can take 2.5x the usual write rate. If they cannot, I would cap worker concurrency at what the database can take rather than overloading it. I would also process new jobs before old ones, or use two queues, so customers generating invoices now are not stuck behind the backlog, while the old jobs drain in the background. Duplicate jobs from client retries during the outage should be deduplicated by invoice id so we do not render the same PDF twice. To customers I would say invoices created during the incident are delayed and will be ready within the hour, and the status page would show the backlog shrinking. Afterwards I would alert on oldest-job age, not only on queue length, so we see the problem in minutes next time.',
    rubric: rubric([
      ['mid-spare', 'Mid bar: uses spare capacity (capacity minus arrivals) for the drain time and gets about 33 minutes.'],
      ['mid-scale', 'Mid bar: proposes adding workers and recomputes the drain time.'],
      ['mid-message', 'Mid bar: says what customers are told and when.'],
      ['senior-downstream', 'Senior bar: checks that downstream systems can absorb the faster drain before scaling workers.'],
      ['senior-ordering', 'Senior bar: changes work ordering (fresh first, dedupe retries) rather than only adding capacity.'],
    ]),
    hints: ['Spare capacity, then what more workers would hit next.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior answer notices that draining faster just moves the load to whatever the workers call.',
    skills: ['background-jobs', 'capacity-estimation'],
    reviewOf: ref(M, 'recovery', 'written-first-five-minutes'),
  }),
  writtenEx({
    slug: 'written-first-five-minutes',
    title: 'Senior follow-up: the first five minutes after recovery',
    prompt:
      '**Interviewer:** "Your product-catalog database was down for 10 minutes. It is back. The API has a cache with a 90% hit rate normally, but it was flushed during the incident. Mobile apps retry failed requests every 5 seconds with no jitter. Normal traffic is 8,000 rps; the database alone handles about 1,500 rps. Walk me through the first five minutes and what you would change in the design."\n\n' +
      'Write the answer (10-14 sentences) with numbers.',
    starter: 'Minute 0:\n\nWhat the numbers say:\n\nWhat I do:\n\nDesign changes:\n',
    solution:
      'At minute 0 the database comes back into a storm. The apps have been retrying every 5 seconds without jitter, so the retries are synchronized and arrive in waves on top of normal traffic; demand is likely 1.5-2x the normal 8,000 rps. The cache is empty, so instead of 10% misses (800 rps on the database) the database sees nearly all of it, 8,000 to 16,000 rps against a capacity of about 1,500. It will overload within seconds, the cache never gets the chance to fill, and we are back in an outage even though nothing is broken: a metastable failure. So I would not open the floodgates. I would put the API behind an admission limit that starts near what the database can serve cold (about 1,500 rps), coalesce concurrent misses for the same product so a hot product page costs one query, and shed the rest with a fast 503 and a Retry-After header. As the hit rate climbs, every request served warms the cache and raises effective capacity, so the admission limit can grow step by step, backing off if latency rises. Within a few minutes the hit rate should be back near 90% and the limit can be removed. In the design I would change three things: the apps must use exponential backoff with full jitter and honor Retry-After; the cache should be warmed from a list of the top products before traffic is admitted, with jittered TTLs so keys do not expire together; and the API should serve stale cache entries during a database outage instead of flushing them. I would also add a recovery dashboard: admitted rps, shed rps, cache hit rate and database latency side by side.',
    rubric: rubric([
      ['mid-cold-cache', 'Mid bar: shows with numbers that the empty cache sends far more load to the database than it can serve.'],
      ['mid-retry-herd', 'Mid bar: identifies synchronized retries as extra load arriving in waves.'],
      ['mid-shed', 'Mid bar: sheds or limits load with fast failures rather than letting requests queue.'],
      ['senior-metastable', 'Senior bar: names the self-sustaining overload (metastable failure) and why it does not heal alone.'],
      ['senior-ramp', 'Senior bar: ramps admission up as the cache warms, with coalescing of identical misses.'],
      ['senior-design', 'Senior bar: changes the design (jittered backoff, Retry-After, pre-warming, stale-on-error).'],
    ]),
    hints: ['What can the database serve with an empty cache?', 'Why does opening full traffic keep the cache cold?'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior insight is that recovery can fail on its own, and the fix is controlling admission while capacity rebuilds.',
    skills: ['senior-signals', 'reliability'],
  }),
  writtenEx({
    slug: 'explain-spare-capacity',
    title: 'Explain it back: recovery is a phase',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: the dependency is back. Why is that not the end of the incident, and how long does the backlog take to drain?',
    solution: 'The returning service is weaker, with cold caches and pools, while traffic is higher from the backlog, retries and a reconnect herd, so full traffic can knock it over again. The backlog drains only with spare capacity, backlog / (capacity - arrivals), so I ramp admission, jitter reconnects and say that drain time.',
    rubric: rubric([
      ['why', 'Gives the why: a weaker, cold service meets higher-than-normal traffic.'],
      ['spare', 'Drain time comes from spare capacity, not total capacity.'],
      ['ramp', 'Ramps admission and spreads reconnects with jitter.'],
    ]),
    hints: ['Backlog, herd, cold cache.'],
    explanation: 'Recovery has its own failure modes; planning the drain, the herd and the warm-up is what separates "it came back" from "it stayed up".',
    skills: ['reliability'],
  }),
  fnEx({
    slug: 'warmup-ramp',
    title: 'Challenge: open the floodgates or ramp up?',
    difficulty: 3,
    prompt:
      'Export `warmupRamp(service, demand, policy, maxTicks)`. `service` is `{ capacity, coldPenaltyPct, warmAfter }`; `demand` is the requests offered per tick; `policy` is `{ mode: \'open\' }` or `{ mode: \'ramp\', start, step }`. Keep `total`, the requests served so far (starts at 0). For each tick from 0 to `maxTicks - 1`:\n\n' +
      '1. `remaining = max(0, warmAfter - total)`; effective capacity `effCap = capacity - Math.floor(capacity * coldPenaltyPct * remaining / (100 * warmAfter))` (exactly this integer formula).\n' +
      '2. Admitted: `open` admits `demand`; `ramp` admits `min(demand, limit)`, where `limit` starts at `start`.\n' +
      '3. If admitted <= effCap, all of it is served; otherwise the service is overloaded and serves **0** this tick.\n' +
      '4. Add the served count to `total`; add `demand - served` to `shed`.\n' +
      '5. Ramp only: if overloaded, `limit = max(start, Math.floor(limit / 2))`; otherwise `limit = limit + step`.\n\n' +
      'Return `{ served, ticksToFull, shed }`: the per-tick served array, the first tick where served equals demand (or `null`), and the total shed.',
    fn: 'warmupRamp',
    cases: [
      [SERVICE, 900, { mode: 'open' }, 12],
      [SERVICE, 900, { mode: 'ramp', start: 200, step: 100 }, 20],
      [SERVICE, 150, { mode: 'open' }, 6],
      [{ capacity: 500, coldPenaltyPct: 50, warmAfter: 1000 }, 600, { mode: 'ramp', start: 250, step: 50 }, 15],
    ].map((args) => ({ args, expect: warmupRamp(...args) })),
    starter: S('warmupRamp(service, demand, policy, maxTicks)'),
    solution: sol([warmupRamp]),
    hints: [
      'Compute effCap at the start of each tick from the total served so far.',
      'Use `Infinity` as the limit in open mode, so `min(demand, limit)` works for both.',
      'Overload serves nothing, so the cache does not warm: that is the trap of the open policy.',
    ],
    explanation: 'Opening 900 requests per tick on a cold service whose effective capacity starts at 200 serves nothing, forever: the cache never warms because nothing succeeds. The ramp starts within cold capacity, grows as serving warms the cache, backs off when it overshoots, and reaches full demand. A demand above the warm capacity (the last case) never becomes full, and the ramp keeps probing. This is the toy version of what admission control does during recovery.',
    skills: ['failure-analysis', 'reliability'],
  }),
]);

export default module_(M, 'Failure: When It Dies and When It Comes Back', [walk, recovery]);
