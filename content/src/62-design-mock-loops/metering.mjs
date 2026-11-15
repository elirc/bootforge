import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, spotEx, fillEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, rubric, BAR, load, cases, coldAttempt } from './_mock.mjs';

const M = 'metering';
const H = 3600000;

// ---------- solutions (also build-time references) ----------

const SOL_LOAD = code`
  export function meteringLoad(peakPerSec, avgShare, bytesPerEvent, retentionDays) {
    const eventsPerDay = Math.round(peakPerSec * avgShare * 86400);
    const gbPerDay = Math.round(((eventsPerDay * bytesPerEvent) / 1e9) * 10) / 10;
    return { eventsPerDay, gbPerDay, retainedTb: Math.round(((gbPerDay * retentionDays) / 1000) * 10) / 10 };
  }
`;
const loadRef = load(SOL_LOAD, 'meteringLoad');

const SOL_AGG = code`
  export function aggregateUsage(events, period) {
    const seen = new Set();
    const totals = {};
    const adjustments = {};
    let duplicates = 0;
    let outside = 0;
    for (const e of events) {
      if (seen.has(e.id)) { duplicates++; continue; }
      seen.add(e.id);
      if (e.at < period.start || e.at >= period.end) { outside++; continue; }
      const key = e.tenant + '|' + e.meter;
      const bucket = e.receivedAt <= period.closedAt ? totals : adjustments;
      bucket[key] = (bucket[key] ?? 0) + e.qty;
    }
    return { totals, adjustments, duplicates, outside };
  }
`;
const aggRef = load(SOL_AGG, 'aggregateUsage');

const SOL_QUOTA = code`
  export function quotaDecision(usage, limits, policy) {
    const after = usage.used + usage.requested;
    const soft = limits.soft ?? limits.hard;
    if (after <= soft) return { decision: 'allow', remaining: limits.hard - after };
    if (after <= limits.hard) return { decision: 'warn', remaining: limits.hard - after };
    if (policy === 'overage') return { decision: 'allow-overage', remaining: 0 };
    return { decision: 'block', remaining: Math.max(0, limits.hard - usage.used) };
  }
`;
const quotaRef = load(SOL_QUOTA, 'quotaDecision');

const SOL_DRIFT = code`
  export function localCounterDrift({ limit, syncEvery, rates, ticks }) {
    const local = rates.map(() => 0);
    const perNode = rates.map(() => 0);
    let known = 0;
    let total = 0;
    let firstOverTick = null;
    for (let t = 0; t < ticks; t++) {
      if (t % syncEvery === 0) { known = total; local.fill(0); }
      rates.forEach((r, i) => {
        for (let k = 0; k < r; k++) {
          if (known + local[i] < limit) { local[i]++; perNode[i]++; total++; }
        }
      });
      if (firstOverTick === null && total > limit) firstOverTick = t;
    }
    return { admitted: total, overage: Math.max(0, total - limit), firstOverTick, perNode };
  }
`;
const driftRef = load(SOL_DRIFT, 'localCounterDrift');

const SOL_RATE = code`
  export function rateUsage(qty, tiers, mode) {
    if (mode === 'volume') {
      const i = tiers.findIndex((tr) => tr.upTo === null || qty <= tr.upTo);
      const cents = qty * tiers[i].cents;
      return { totalCents: cents, breakdown: [{ tier: i, units: qty, cents }] };
    }
    const breakdown = [];
    let prev = 0;
    let total = 0;
    for (let i = 0; i < tiers.length && prev < qty; i++) {
      const cap = tiers[i].upTo === null ? qty : Math.min(qty, tiers[i].upTo);
      const units = cap - prev;
      breakdown.push({ tier: i, units, cents: units * tiers[i].cents });
      total += units * tiers[i].cents;
      prev = cap;
    }
    return { totalCents: total, breakdown };
  }
`;
const rateRef = load(SOL_RATE, 'rateUsage');

const SOL_DEDUPE = code`
  export function dedupeWindow(eventsPerSec, bytesPerId, replicas, windowMin, memoryGb) {
    const ids = eventsPerSec * windowMin * 60;
    const bytes = ids * bytesPerId * replicas;
    return {
      ids,
      gb: Math.round((bytes / 1e9) * 10) / 10,
      fits: bytes <= memoryGb * 1e9,
      maxWindowMin: Math.floor((memoryGb * 1e9) / (eventsPerSec * 60 * bytesPerId * replicas)),
    };
  }
`;
const dedupeRef = load(SOL_DEDUPE, 'dedupeWindow');

const SOL_WARN = code`
  export function quotaWarnings(samples, limit, thresholds, alreadySent) {
    const sent = new Set(alreadySent);
    const order = [...thresholds].sort((a, b) => a - b);
    const out = [];
    for (const s of samples) {
      for (const th of order) {
        if (s.used * 100 >= th * limit && !sent.has(th)) {
          sent.add(th);
          out.push({ threshold: th, at: s.at });
        }
      }
    }
    return out;
  }
`;
const warnRef = load(SOL_WARN, 'quotaWarnings');

const TIERS = [{ upTo: 1000, cents: 0 }, { upTo: 10000, cents: 3 }, { upTo: 100000, cents: 2 }, { upTo: null, cents: 1 }];
const P = { start: 0, end: 30 * 24 * H, closedAt: 30 * 24 * H + 2 * H };
const ev = (id, tenant, meter, qty, at, receivedAt) => ({ id, tenant, meter, qty, at, receivedAt });

// ---------- Lesson A ----------

const meteringAnswer = lesson('metering-answer', 'Metering: the 45-minute answer', `
## The prompt

**Interviewer:** "Our API is billed per call and per GB processed. Design metering so customers see near-real-time usage, get warned or blocked at plan limits, and invoices are exactly right."

**What you already know:** course 30 built a rate limiter (per-second admission control) and course 29 covered idempotent consumers. Metering is a different problem: **accurate aggregation for money** over a month, with late and duplicated events, plus **long-window quotas** that must be checked in milliseconds. Partitioned logs and consumer groups are course 27's territory; here the log is a given.

### Hidden requirements

- Events arrive **late** (mobile SDKs, buffered edges) and **duplicated** (at-least-once delivery).
- Quotas are monthly, not per second.
- Billing accuracy beats dashboard freshness: the dashboard may lag, the invoice may not be wrong.
- Customers dispute bills, so raw evidence must be kept and re-aggregatable.

### Numbers

50k events per second at peak; 30-day raw retention; 5k tenants; P99 quota check under 5 ms.

### The answer in one paragraph

The edge emits usage events with a unique \`event_id\` into a durable log. An aggregator dedupes by id and rolls up per (tenant, meter, hour). A **period closes** at a cutoff some hours after month end; events for that month arriving after the cutoff become **adjustment lines** on the next invoice instead of silently changing a sent invoice. Quotas are enforced by in-memory counters on each API node, synced every few seconds (fast, slightly approximate), while billing reads only the authoritative rollups of closed periods.

### Worked example: on time, late, duplicate

\`\`\`js
const period = { start: 0, end: 720, closedAt: 722 };     // hours: March, closes 2h after
aggregateUsage([
  { id: 'e1', tenant: 't1', meter: 'calls', qty: 5, at: 700, receivedAt: 701 },  // on time
  { id: 'e2', tenant: 't1', meter: 'calls', qty: 3, at: 719, receivedAt: 730 },  // late
  { id: 'e1', tenant: 't1', meter: 'calls', qty: 5, at: 700, receivedAt: 735 },  // duplicate
], period);
// totals { 't1|calls': 5 }, adjustments { 't1|calls': 3 }, duplicates 1
\`\`\`

Line by line: \`e1\` happened in March and arrived before the cutoff, so it is billed on the March invoice. \`e2\` also happened in March (event time 719) but arrived at 730, after the period closed, so it becomes a 3-call adjustment on April's invoice. The second \`e1\` is a redelivery: dedupe happens **before** the late check, so it counts as a duplicate, not as a late adjustment.

### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "count requests in Redis" | durable event log with ids; counters are a cache of it |
| "dedupe events" | dedupe by event id first, then classify by event time and arrival time |
| "late events are added in" | a period cutoff; late events become adjustment lines, never edits |
| "check the quota per call" | local counters with a stated worst-case overage, plus an authoritative hard stop |

### Common mistakes

- Bucketing by arrival time, so a delayed batch lands in the wrong month.
- Re-opening a sent invoice when a late event arrives.
- One global counter row every API call increments: a hot row and a 5 ms budget blown.
- Deleting raw events right after aggregation, leaving nothing to show a disputing customer.
`, [
  quiz({
    slug: 'quiz-metering-clarify',
    title: 'The clarifying question that changes the design',
    prompt: 'Interviewer: "Questions before you start?" Which question changes the metering design the most?',
    options: [
      'Must invoices match raw usage exactly, or is an approximate count acceptable for billing?',
      'What color should the usage chart on the dashboard be?',
      'Should the usage page show raw numbers with thousands separators, or abbreviate them as 1.2k and 3.4M?',
      'How many people are on the API team today?',
    ],
    answer: 0,
    hints: ['Which answer decides between counters and an event log?'],
    explanation: 'Exact billing forces a durable, deduplicated event log with closed periods; approximate billing could live with sampled counters. The interviewer will say "exact", and that answer justifies the whole pipeline.'
  }),
  flashcard({
    slug: 'card-period-cutoff',
    front: 'What happens to a usage event for March that arrives after the March period has closed?',
    back: 'It is still billed, but as an **adjustment line on the next invoice** (April), labeled with its original period. The March invoice, already sent, is never edited.',
    explanation: 'The cutoff gives finance a stable invoice and still captures every event; it pairs with invoice immutability from case 1.',
  }),
  stepsEx({
    slug: 'worked-metering-answer',
    title: 'A complete metering answer',
    prompt: 'Walk through a full 45-minute metering answer. Predict each move.',
    steps: [
      { text: '**Requirements.** Per-call and per-GB billing, near-real-time dashboard, warnings and blocks at plan limits, exact invoices. Hidden: late and duplicate events, monthly quotas, accuracy over freshness, disputes need evidence.',
        question: 'Which requirement rules out "just increment a counter per call"?',
        options: ['Exact invoices with duplicated and late events', 'A near-real-time usage dashboard per tenant', 'Warnings at plan limits'], answer: 0 },
      { text: '**Numbers.** 50k events per second at peak, roughly 1.7 billion events a day at a 40% average. At 200 bytes each that is about 350 GB a day, about 10 TB for 30 days of raw retention.',
        question: 'Where do raw events live for 30 days?',
        options: ['A durable log plus cheap columnar or object storage', 'The primary Postgres database', 'Only in memory on the API nodes, flushed every hour'], answer: 0 },
      { text: '**Pipeline.** API nodes emit `{ event_id, tenant, meter, qty, at }` to a durable log. An aggregator dedupes by `event_id`, rolls up per (tenant, meter, hour), and writes hourly rollups to the billing store. The dashboard reads rollups plus the current partial hour.',
        question: 'A batch of March events shows up on April 1 at 05:00, three hours after the March cutoff. What does the aggregator do?',
        options: ['Records them as adjustments billed on April\'s invoice', 'Adds them to the already-sent March invoice and emails it again', 'Drops them'], answer: 0 },
      { text: '**Periods.** A period closes at a cutoff (say 2 hours after month end, the watermark plus allowed lateness). Invoices use only closed periods. Late events become adjustment lines with their original period noted.',
        question: 'How do quota checks stay under 5 ms at 50k per second?',
        options: ['In-memory counters per API node, synced every few seconds', 'A transaction on one counter row per tenant, for every event', 'Ask the aggregator synchronously'], answer: 0 },
      { text: '**Quotas.** Each node keeps local counts and syncs with a central store every few seconds; the worst-case overage is roughly (nodes - 1) x per-node rate x sync interval, which you state and accept as the soft limit. A hard stop comes from the authoritative rollups (or a periodic exact check) for the strict-limit plans.',
        question: 'A customer disputes their bill. What do you show them?',
        options: ['The closed-period rollups, reproducible from deduplicated raw events', 'The dashboard numbers', 'An apology and a refund for the whole month, issued automatically'], answer: 0 },
      { text: '**Wrap-up, senior extension.** Hot tenants get their own log partitions; billing is re-runnable from raw events for any closed period, which is the dispute answer; the dedupe window is sized from memory (case deep dive); and enforcement fails open for short outages on paid plans but closed for free tiers.' },
    ],
    hints: ['Log, dedupe, roll up, close periods, and keep enforcement separate from billing.'],
    explanation: 'The design has two paths with different contracts: an exact, slow, re-runnable billing path and a fast, approximate enforcement path. Saying that out loud, with the overage bound, is the core of a strong metering answer.',
    skills: ['system-design', 'consistency'],
  }),
  fnEx({
    slug: 'metering-load',
    title: 'Size the usage stream',
    prompt: 'Export `meteringLoad(peakPerSec, avgShare, bytesPerEvent, retentionDays)` returning `{ eventsPerDay, gbPerDay, retainedTb }`: `eventsPerDay = Math.round(peakPerSec * avgShare * 86400)`; `gbPerDay` is that times `bytesPerEvent` in GB (1e9), rounded to one decimal; `retainedTb` is `gbPerDay * retentionDays / 1000`, rounded to one decimal.',
    fn: 'meteringLoad',
    cases: cases(loadRef, [[50000, 0.4, 200, 30], [50000, 0.25, 120, 90], [2000, 0.5, 300, 30]]),
    starter: S('meteringLoad(peakPerSec, avgShare, bytesPerEvent, retentionDays)'),
    solution: SOL_LOAD,
    hints: ['The average rate, not the peak, determines the daily volume.'],
    explanation: '50k per second at peak with a 40% average is 1.73 billion events and about 346 GB a day, so 30 days of raw retention is roughly 10 TB. That is too much for the primary database and comfortable for object storage, which is why raw evidence and hourly rollups live in different places.',
    skills: ['capacity-estimation'],
  }),
  fnEx({
    slug: 'aggregate-usage',
    title: 'The usage aggregator',
    prompt: "Export `aggregateUsage(events, period)`. Events are `{ id, tenant, meter, qty, at, receivedAt }` in arrival order; `period` is `{ start, end, closedAt }`. Process in order:\n\n1. **Dedupe first**: an id seen before counts toward `duplicates` and is otherwise ignored.\n2. An event with `at < start` or `at >= end` counts toward `outside`.\n3. Otherwise add `qty` under key `tenant + '|' + meter` to `totals` if `receivedAt <= closedAt`, else to `adjustments` (late events billed next period).\n\nReturn `{ totals, adjustments, duplicates, outside }`.",
    fn: 'aggregateUsage',
    cases: cases(aggRef, [
      [[ev('e1', 't1', 'calls', 5, 700 * H, 701 * H), ev('e2', 't1', 'calls', 3, 719 * H, 724 * H), ev('e1', 't1', 'calls', 5, 700 * H, 725 * H)], P],
      [[ev('a', 't1', 'calls', 10, 1 * H, 1 * H), ev('b', 't1', 'gb', 2, 2 * H, 3 * H), ev('c', 't2', 'calls', 7, 3 * H, 3 * H), ev('d', 't1', 'calls', 4, 5 * H, 5 * H), ev('b', 't1', 'gb', 2, 2 * H, 9 * H), ev('x', 't2', 'calls', 1, 721 * H, 721 * H)], P],
      [[ev('late', 't9', 'calls', 1, 10 * H, 800 * H), ev('pre', 't9', 'calls', 1, -5 * H, 1 * H)], P],
    ]),
    starter: S('aggregateUsage(events, period)'),
    solution: SOL_AGG,
    hints: ['Check the id set before anything else.', 'Event time (`at`) decides the period; arrival time (`receivedAt`) decides on-time vs late.'],
    explanation: 'Two clocks matter: event time puts usage in the right month, arrival time decides whether it made the invoice or becomes an adjustment. Deduping first means a redelivered on-time event can never sneak in again as a "late" one. This is the single aggregation rule the whole case relies on.',
    skills: ['idempotency', 'data-transformation'],
  }),
  fnEx({
    slug: 'quota-decision',
    title: 'Quota decision at the edge',
    prompt: "Export `quotaDecision(usage, limits, policy)`. `usage` is `{ used, requested }`, `limits` is `{ soft, hard }` (`soft` may be `null`, meaning no warning tier), `policy` is `'block'` or `'overage'`. With `after = used + requested`:\n\n- `after <= soft` (or `hard` when soft is null): `{ decision: 'allow', remaining: hard - after }`.\n- `after <= hard`: `{ decision: 'warn', remaining: hard - after }`.\n- Over hard with `'overage'`: `{ decision: 'allow-overage', remaining: 0 }` (billed at the overage rate).\n- Over hard with `'block'`: `{ decision: 'block', remaining: max(0, hard - used) }`.",
    fn: 'quotaDecision',
    cases: cases(quotaRef, [
      [{ used: 100, requested: 1 }, { soft: 800, hard: 1000 }, 'block'],
      [{ used: 850, requested: 10 }, { soft: 800, hard: 1000 }, 'block'],
      [{ used: 995, requested: 10 }, { soft: 800, hard: 1000 }, 'block'],
      [{ used: 995, requested: 10 }, { soft: 800, hard: 1000 }, 'overage'],
      [{ used: 500, requested: 500 }, { soft: null, hard: 1000 }, 'block'],
      [{ used: 1200, requested: 1 }, { soft: 800, hard: 1000 }, 'block'],
    ]),
    starter: S('quotaDecision(usage, limits, policy)'),
    solution: SOL_QUOTA,
    hints: ['`limits.soft ?? limits.hard` handles the missing warning tier.', "Compute `after = used + requested` once, then check the tiers in order: within the warning limit, between warning and hard, and above hard, where `policy` decides between blocking and charging overage."],
    explanation: 'A request that would cross the hard limit is the interesting case: free plans block it, paid plans usually allow it and bill overage, because blocking a paying customer\'s production traffic is worse than an overage line. The decision is pure, so it can run in memory on every API node.',
    skills: ['rate-limiting'],
    reviewOf: ref(M, 'metering-answer', 'local-counter-drift'),
  }),
  outputEx({
    slug: 'output-two-clocks',
    title: 'Event time vs arrival time',
    prompt: 'Predict exactly what is printed. Times are in hours; the period is [0, 720) and closes at 722.',
    code: code`
      const period = { start: 0, end: 720, closedAt: 722 };
      const events = [
        { id: 'a', qty: 4, at: 10, receivedAt: 11 },
        { id: 'b', qty: 6, at: 719, receivedAt: 723 },
        { id: 'c', qty: 2, at: 721, receivedAt: 721 },
        { id: 'a', qty: 4, at: 10, receivedAt: 730 },
      ];
      const seen = new Set();
      let billed = 0, adjust = 0, skipped = 0;
      for (const e of events) {
        if (seen.has(e.id) || e.at < period.start || e.at >= period.end) { skipped++; continue; }
        seen.add(e.id);
        if (e.receivedAt <= period.closedAt) billed += e.qty; else adjust += e.qty;
      }
      console.log('billed ' + billed + ', adjust ' + adjust + ', skipped ' + skipped);
    `,
    hints: ['`c` happened after the period ended.'],
    explanation: '`a` is billed (4). `b` happened in the period but arrived after the cutoff, so it is a 6-unit adjustment. `c` belongs to the next period and is skipped, and the second `a` is a duplicate, also skipped.'
  }),
  matchEx({
    slug: 'match-metering-parts',
    title: 'Metering components',
    prompt: 'Match each component with the job it does in the design.',
    pairs: [
      ['`event_id` on every usage event', 'Dedupe redeliveries'],
      ['Durable usage log', 'Re-runnable billing evidence'],
      ['Hourly rollups per tenant and meter', 'Fast dashboards and invoices'],
      ['Period cutoff', 'Stable invoices despite late events'],
      ['Local counters on API nodes', 'Quota checks in under 5 ms'],
      ['Adjustment lines', 'Bill late usage next period'],
    ],
    hints: ['Separate the billing path from the enforcement path.'],
    explanation: 'Every component maps to one hidden requirement: duplicates, disputes, freshness, late events, latency, and invoice immutability.',
  }),
  quiz({
    slug: 'quiz-metering-senior',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "Quota checks must take under 5 ms, and invoices must be exact. How?" Which answer is the senior one?',
    options: [
      'Local counters synced every few seconds for enforcement, with a stated overage bound; invoices from deduped closed periods.',
      'Every API call increments the tenant\'s counter row inside a serializable transaction, and the monthly invoice reads that same row.',
      'A consensus-replicated global counter across all regions, updated synchronously on every single API call before it returns.',
      'Sketch-based approximate counts for both enforcement and invoices, since small errors average out monthly.',
    ],
    answer: 0,
    hints: ['Are enforcement and billing the same problem?'],
    explanation: 'The senior answer splits the two paths and quantifies the trade-off: approximate but fast enforcement with a known worst-case overage, exact billing from the log. A per-call transaction makes a hot row and still double counts retries; a consensus counter blows the latency budget for no business reason; sketches are fine for dashboards but not for money.',
    skills: ['consistency', 'senior-signals'],
  }),
  spotEx({
    slug: 'spot-late-by-event-time',
    title: 'Late events billed on the closed invoice',
    prompt: 'Events that arrive after the March cutoff are being added to the March totals instead of becoming adjustments. For example `{ at: 719, receivedAt: 730 }` with `closedAt: 722` lands in `totals`. Click the buggy line.',
    code: code`
      function classify(e, period, totals, adjustments) {
        if (e.at < period.start || e.at >= period.end) return 'outside';
        const key = e.tenant + '|' + e.meter;
        const late = e.at > period.closedAt;
        const bucket = late ? adjustments : totals;
        bucket[key] = (bucket[key] ?? 0) + e.qty;
        return late ? 'late' : 'on-time';
      }`,
    bugLines: [4],
    hints: ['Which clock says whether an event made the cutoff?'],
    explanation: 'Line 4 compares **event time** with the cutoff. An event that happened inside the period always has `at < end <= closedAt`, so nothing is ever late. Lateness is about arrival: `e.receivedAt > period.closedAt`.',
    skills: ['debugging'],
  }),
  writtenEx({
    slug: 'written-metering-mock',
    title: 'Mock: the full metering answer',
    difficulty: 2,
    prompt: 'Interviewer: **"Our API is billed per call and per GB processed. Design metering so customers see near-real-time usage, get warned or blocked at plan limits, and invoices are exactly right. 50k events per second at peak, 5k tenants, quota checks under 5 ms at P99."**\n\nWrite your 45-minute answer in 12 to 15 sentences: requirements (stated and hidden), numbers, the event pipeline, period closing and late events, quota enforcement, and what you would deep-dive next.',
    starter: 'Requirements:\n\nNumbers:\n\nPipeline:\n\nPeriods and late events:\n\nQuota enforcement:\n\nNext deep dive:\n',
    solution:
      'Requirements: per-call and per-GB billing, a near-real-time usage page, warnings and blocks at plan limits, and exact invoices. Hidden: events arrive late and duplicated, quotas are monthly, invoice accuracy matters more than dashboard freshness, and disputes need raw evidence.\n' +
      'Numbers: 50k per second at peak and maybe 40% on average is about 1.7 billion events a day; at 200 bytes that is about 350 GB a day and 10 TB for 30 days of raw retention.\n' +
      'Pipeline: API nodes emit usage events with a unique event_id to a durable log partitioned by tenant; an aggregator dedupes by id within a window and writes hourly rollups per tenant and meter to the billing store; raw events go to object storage for 30 days. The dashboard reads rollups plus the current partial hour.\n' +
      'Periods: a period closes two hours after month end; invoices only read closed periods, and late events for a closed period become adjustment lines on the next invoice instead of editing the sent one.\n' +
      'Enforcement: each API node keeps in-memory counters per tenant and syncs with a central store every few seconds, so a check is a memory lookup. With 20 nodes syncing every 5 s the worst-case overage is about 19 nodes times 5 s of one node\'s traffic, which I would accept as a soft limit; free plans also get a hard stop from the authoritative rollups. Paid plans over the limit are allowed and billed at the overage rate rather than blocked.\n' +
      'Next deep dive: sizing the dedupe window against memory, and making billing re-runnable from raw events so a dispute is answered by recomputing the period.',
    rubric: rubric([
      ['mid-hidden', 'Mid bar: Surfaces late and duplicate events, monthly quotas, and exact billing over freshness.'],
      ['mid-pipeline', 'Mid bar: Describes events with ids into a durable log, dedupe, and per-tenant hourly rollups.'],
      ['mid-late', 'Mid bar: Closes periods at a cutoff and bills late events as adjustments on the next invoice.'],
      ['mid-split-paths', 'Mid bar: Keeps fast enforcement separate from exact billing.'],
      ['senior-overage-bound', 'Senior bar: States the worst-case quota overage from node count and sync interval.'],
      ['senior-evidence', 'Senior bar: Keeps raw events so a disputed period can be recomputed and explained.'],
      ['senior-policy', 'Senior bar: Distinguishes block vs bill-overage by plan, or fail-open vs fail-closed, with a reason.'],
    ]),
    hints: ['Two paths, two contracts.'],
    explanation: 'The answer is strong when the two paths are explicit: an exact, re-runnable billing path and a fast, bounded enforcement path. The senior items attach numbers and business policy to the approximation instead of hiding it.' + BAR,
    skills: ['system-design', 'consistency'],
  }),
  codeEx({
    slug: 'local-counter-drift',
    title: 'Challenge: how far do local counters overshoot?',
    difficulty: 3,
    prompt: 'Export `localCounterDrift({ limit, syncEvery, rates, ticks })` simulating one tenant\'s quota enforced by several API nodes. Node `i` receives `rates[i]` requests every tick. For each tick `t = 0 .. ticks - 1`:\n\n' +
      '1. If `t % syncEvery === 0`, **sync**: every node learns `known = total admitted so far` and resets its local count to 0.\n' +
      '2. Each node, in index order, handles its requests one at a time: admit if `known + local[i] < limit` (then increment `local[i]`, the node\'s admitted count, and the total), otherwise reject.\n' +
      '3. After all nodes, if no tick has been recorded yet and the total exceeds `limit`, record `firstOverTick = t`.\n\n' +
      'Return `{ admitted, overage, firstOverTick, perNode }` where `overage = max(0, admitted - limit)`, `firstOverTick` is `null` if the limit was never exceeded, and `perNode` lists admitted counts per node.\n\nThis is a tick-based simulation: real nodes sync at jittered times over a network, and requests that race a sync are not modeled.',
    starter: S('localCounterDrift({ limit, syncEvery, rates, ticks })'),
    solution: SOL_DRIFT,
    tests: [
      t('slow sync overshoots by a lot', `${has('localCounterDrift')}
        assert.deepStrictEqual(mod.localCounterDrift({ limit: 100, syncEvery: 5, rates: [10, 10, 10], ticks: 20 }), ${JSON.stringify(driftRef({ limit: 100, syncEvery: 5, rates: [10, 10, 10], ticks: 20 }))});`),
      t('fast sync overshoots by less', `${has('localCounterDrift')}
        const r = mod.localCounterDrift({ limit: 100, syncEvery: 1, rates: [10, 10, 10], ticks: 20 });
        assert.deepStrictEqual(r, ${JSON.stringify(driftRef({ limit: 100, syncEvery: 1, rates: [10, 10, 10], ticks: 20 }))});
        assert.ok(r.overage < 50, 'syncing every tick cuts the overshoot');`),
      t('a single node never overshoots', `${has('localCounterDrift')}
        assert.deepStrictEqual(mod.localCounterDrift({ limit: 50, syncEvery: 10, rates: [7], ticks: 12 }), ${JSON.stringify(driftRef({ limit: 50, syncEvery: 10, rates: [7], ticks: 12 }))});`),
      t('uneven traffic and an idle node', `${has('localCounterDrift')}
        assert.deepStrictEqual(mod.localCounterDrift({ limit: 60, syncEvery: 3, rates: [20, 5, 0, 1], ticks: 9 }), ${JSON.stringify(driftRef({ limit: 60, syncEvery: 3, rates: [20, 5, 0, 1], ticks: 9 }))});`),
      t('under the limit, nothing is rejected', `${has('localCounterDrift')}
        assert.deepStrictEqual(mod.localCounterDrift({ limit: 1000, syncEvery: 2, rates: [3, 4], ticks: 5 }), { admitted: 35, overage: 0, firstOverTick: null, perNode: [15, 20] });`),
    ],
    hints: ['Sync happens at the start of a tick, before any requests.', 'Each node compares only `known + its own local count` with the limit; it cannot see the others.', 'Record `firstOverTick` once, at the end of the tick.'],
    explanation: 'With three nodes syncing every 5 ticks, each node independently admits up to the full remaining quota before it learns about the others, so the tenant gets 150 requests against a limit of 100. Syncing every tick cuts the overshoot to 20. The bound is roughly (nodes - 1) x per-node traffic per sync interval, and stating it is what makes the approximation an engineering decision instead of a bug.',
    skills: ['rate-limiting', 'consistency'],
  }),
]);

// ---------- Lesson B ----------

const meteringDeepDive = lesson('metering-deep-dive', 'Metering: deep dive and follow-up gauntlet', `
## After the 45 minutes

The design is on the board (Lesson A). Now the interviewer digs into pricing, dedupe cost, customer-facing warnings, and the gauntlet: a disputed bill, a consumer replay, a new meter, a region outage.

### Deep dive 1: rating tiers

Usage pricing usually comes in tiers, and the two common modes are often confused:

- **Graduated**: each unit is priced by the tier it falls in (first 1,000 free, next 9,000 at 3 cents...).
- **Volume**: the total decides one tier, and *every* unit gets that tier's price.

### Deep dive 2: the dedupe window costs memory

Deduping by \`event_id\` means remembering ids for some window. At 50k events per second, one hour of 40-byte ids with 3 replicas is 21.6 GB. A full month would be over 15 TB. So the in-memory window is short (minutes to hours), and the **closed-period aggregation** re-dedupes from the raw log, where storage is cheap.

### Deep dive 3: warnings customers trust

"Warn at 80% and 100%" must send each warning **once per period**, even if usage jumps from 70% to 105% in one update (send both, in order) or the job re-runs.

### Worked example: graduated vs volume

\`\`\`js
const tiers = [{ upTo: 1000, cents: 0 }, { upTo: 10000, cents: 3 }, { upTo: null, cents: 1 }];
rateUsage(12000, tiers, 'graduated'); // 1,000 x 0 + 9,000 x 3 + 2,000 x 1 = 29,000
rateUsage(12000, tiers, 'volume');    // 12,000 falls in tier 3: 12,000 x 1 = 12,000
\`\`\`

In graduated mode the loop walks each tier up to its \`upTo\`, so 9,000 units are priced in tier 2 and only the last 2,000 in tier 3. In volume mode the total (12,000) selects tier 3 and every unit costs 1 cent, which is why volume pricing has a "cliff": 10,000 units cost 30,000 cents but 10,001 cost 10,001.

### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "dedupe forever" | a short in-memory window sized from memory, plus re-dedupe at period close |
| "we show the bill" | recompute the disputed period from raw events and explain line by line |
| "replay is safe" | replay is safe because of ids; prove it with a closed-period recount |
| "the region came back" | late events from the outage are adjustments; tell finance before the period closes |

### Common mistakes

- Implementing volume pricing when product meant graduated, or the reverse.
- Re-sending the 80% warning every time the job runs.
- Sizing the dedupe window by "as long as possible" with no memory math.
- During an outage, failing closed for paying customers on an approximate counter.
`, [
  quiz({
    slug: 'quiz-metering-dispute-senior',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "A customer says their March invoice is 30% too high. What do you do?" Which answer is the senior one?',
    options: [
      'Recompute March from the deduped raw events, diff against the invoice by meter and day, and show the lines.',
      'Show them the usage dashboard for March and explain that the dashboard and invoice match.',
      'Record every usage event on an immutable blockchain ledger so customers can audit the invoice themselves.',
      'Issue a 30% credit note right away, because a disputing customer is more valuable than the money.',
    ],
    answer: 0,
    hints: ['What evidence did the design keep for exactly this moment?'],
    explanation: 'The senior answer uses the evidence the design kept: raw events plus a deterministic aggregation, recomputed and diffed per meter and day, which either proves the bill or finds the bug. The dashboard is not authoritative, a blanket credit skips the investigation, and a blockchain ledger is over-engineering that adds nothing a retained, re-runnable log does not.',
    skills: ['senior-signals'],
  }),
  flashcard({
    slug: 'card-graduated-volume',
    front: 'What is the difference between graduated and volume tier pricing?',
    back: '**Graduated**: each unit is priced by the tier it falls into. **Volume**: the total quantity selects one tier and every unit gets that price, so the bill can drop when usage crosses a boundary.',
    explanation: 'Ask which one product means; they produce very different invoices.',
  }),
  stepsEx({
    slug: 'worked-metering-deep-dive',
    title: 'Deep dive: replay and hot tenants',
    prompt: 'The interviewer probes a consumer replay and a hot tenant. Predict each move.',
    steps: [
      { text: '**Interviewer:** "A bug made the aggregator re-read the last 6 hours of the log. Are customers double billed?" The in-memory dedupe window is 1 hour.',
        question: 'Which events can be counted twice in the live rollups?',
        options: ['Events older than the 1-hour window, which the dedupe set has forgotten', 'None, because every event has an id and those ids are never reused anywhere', 'Only events from the busiest tenant'], answer: 0 },
      { text: 'The live rollups may double count 5 of the 6 hours. But invoices are built at period close by **re-deduping the raw events** for the whole period, so the invoice is right; only the dashboard is temporarily high. You also detect it: compare live rollups with a recount for those hours and alert on a mismatch above 0.1%.',
        question: 'One tenant produces 30% of all events. What breaks first?',
        options: ['The log partition and aggregator for that tenant\'s key', 'The invoice email', 'The quota warning thresholds and the plan limits per tenant'], answer: 0 },
      { text: 'Partitioning by tenant puts 15k events per second on one partition. Split hot tenants by `tenant + meter + hash(event_id) % k` for ingestion, and merge their partial rollups when writing the hour. Dedupe still works because one event id always hashes to the same sub-partition.',
        question: 'What should the dashboard show while the replay is being fixed?',
        options: ['The live number with a "recalculating" note, then the recount', 'Nothing until the month closes and the invoice becomes final', 'The previous month\'s numbers'], answer: 0 },
      { text: 'Honesty beats silence: mark the affected hours, recount them from raw events, and replace the rollups. Invoices never saw the bad numbers because they read only closed, re-deduped periods.' },
    ],
    hints: ['The window is shorter than the replay; the closed-period path re-dedupes everything.'],
    explanation: 'Replays are the classic metering follow-up. The answer works because the design has a second, exact path; the senior touch is the detection (recount and compare) and the honest dashboard behavior.',
    skills: ['idempotency', 'partitioning'],
  }),
  fnEx({
    slug: 'rate-usage',
    title: 'Rate usage: graduated vs volume',
    prompt: "Export `rateUsage(qty, tiers, mode)`. `tiers` are ascending `{ upTo, cents }` (cents per unit; the last tier has `upTo: null`). Return `{ totalCents, breakdown }`.\n\n- `'graduated'`: walk the tiers; each takes the units from the previous tier's cap up to `min(qty, upTo)`. Stop once all units are priced. `breakdown` lists `{ tier, units, cents }` for each tier used (tier = index).\n- `'volume'`: the first tier with `upTo === null` or `qty <= upTo` prices every unit; `breakdown` has that single entry.",
    fn: 'rateUsage',
    cases: cases(rateRef, [[12000, TIERS, 'graduated'], [12000, TIERS, 'volume'], [800, TIERS, 'graduated'], [250000, TIERS, 'graduated'], [10000, TIERS, 'volume'], [10001, TIERS, 'volume'], [0, TIERS, 'graduated']]),
    starter: S('rateUsage(qty, tiers, mode)'),
    solution: SOL_RATE,
    hints: ['Track the previous cap so each tier only prices its own slice.', 'In volume mode, `findIndex` picks the tier.'],
    explanation: 'Graduated pricing is continuous: one more unit always costs that tier\'s price. Volume pricing has cliffs: 10,000 units cost 30,000 cents but 10,001 units cost 20,002, which is why product and finance must agree on the mode before anyone writes the rater.',
    skills: ['data-transformation'],
  }),
  fnEx({
    slug: 'dedupe-window',
    title: 'Size the dedupe window',
    prompt: 'Export `dedupeWindow(eventsPerSec, bytesPerId, replicas, windowMin, memoryGb)` returning `{ ids, gb, fits, maxWindowMin }`: `ids = eventsPerSec * windowMin * 60`; `gb` is `ids * bytesPerId * replicas` in GB (1e9) rounded to one decimal; `fits` compares those bytes with `memoryGb * 1e9`; `maxWindowMin` is the largest whole number of minutes that fits.',
    fn: 'dedupeWindow',
    cases: cases(dedupeRef, [[50000, 40, 3, 60, 64], [50000, 40, 3, 1440, 64], [5000, 64, 2, 120, 8]]),
    starter: S('dedupeWindow(eventsPerSec, bytesPerId, replicas, windowMin, memoryGb)'),
    solution: SOL_DEDUPE,
    hints: ['Divide the memory budget by the bytes one minute of ids costs.'],
    explanation: 'One hour of ids at 50k per second is 21.6 GB with 3 replicas; a day is over 500 GB. With 64 GB you can afford about 3 hours, which is plenty for redeliveries; anything older is caught by re-deduping the raw log at period close.',
    skills: ['capacity-estimation', 'idempotency'],
  }),
  fnEx({
    slug: 'quota-warnings',
    title: 'Send each warning once',
    prompt: 'Export `quotaWarnings(samples, limit, thresholds, alreadySent)`. `samples` are `{ at, used }` in time order; `thresholds` are percentages (any order); `alreadySent` lists thresholds already notified this period. For each sample, check thresholds in ascending order: send `{ threshold, at }` when `used * 100 >= threshold * limit` and that threshold has not been sent. Return the notifications in send order.',
    fn: 'quotaWarnings',
    cases: cases(warnRef, [
      [[{ at: 1, used: 500 }, { at: 2, used: 810 }, { at: 3, used: 950 }, { at: 4, used: 1001 }], 1000, [100, 80], []],
      [[{ at: 1, used: 700 }, { at: 2, used: 1050 }], 1000, [80, 100], []],
      [[{ at: 5, used: 900 }, { at: 6, used: 990 }], 1000, [50, 80, 100], [50, 80]],
      [[{ at: 1, used: 799 }], 1000, [80], []],
    ]),
    starter: S('quotaWarnings(samples, limit, thresholds, alreadySent)'),
    solution: SOL_WARN,
    hints: ['Integer comparison (`used * 100 >= threshold * limit`) avoids floating-point surprises.', 'Keep a Set of sent thresholds seeded from `alreadySent`.'],
    explanation: 'A jump from 70% to 105% sends both the 80% and the 100% notice in order, and a re-run that passes `alreadySent` sends nothing twice. In production `alreadySent` is a row per (tenant, period, threshold) with a unique key, the same idempotency idea as the invoice run.',
    skills: ['idempotency'],
  }),
  outputEx({
    slug: 'output-tier-cliff',
    title: 'The volume-pricing cliff',
    prompt: 'Predict exactly what is printed.',
    code: code`
      const tiers = [{ upTo: 1000, cents: 0 }, { upTo: 10000, cents: 3 }, { upTo: null, cents: 1 }];
      function volume(qty) {
        const tier = tiers.find((t) => t.upTo === null || qty <= t.upTo);
        return qty * tier.cents;
      }
      function graduated(qty) {
        let prev = 0, total = 0;
        for (const t of tiers) {
          const cap = t.upTo === null ? qty : Math.min(qty, t.upTo);
          if (cap > prev) { total += (cap - prev) * t.cents; prev = cap; }
        }
        return total;
      }
      for (const q of [10000, 10001]) console.log(q + ': volume ' + volume(q) + ', graduated ' + graduated(q));
    `,
    hints: ['Which tier does 10,001 select in volume mode?'],
    explanation: 'Graduated pricing adds one cent for the 10,001st unit (27,000 to 27,001). Volume pricing drops from 30,000 to 10,001 because every unit is repriced in the cheapest tier. Customers notice cliffs; that is a product decision worth raising.'
  }),
  parsonsEx({
    slug: 'parsons-graduated',
    title: 'Graduated rating',
    prompt: 'Arrange the lines into `graduated(qty, tiers)`, which prices each slice of usage in its own tier.',
    lines: [
      'function graduated(qty, tiers) {',
      '  let prev = 0;',
      '  let total = 0;',
      '  for (const t of tiers) {',
      '    const cap = t.upTo === null ? qty : Math.min(qty, t.upTo);',
      '    if (cap <= prev) break;',
      '    total += (cap - prev) * t.cents;',
      '    prev = cap;',
      '  }',
      '  return total;',
      '}',
    ],
    distractors: ['    total += cap * t.cents;'],
    hints: ['Each tier prices only the units above the previous cap.'],
    explanation: 'The slice is `cap - prev`, and `prev` must be updated after it is used. The distractor prices every unit up to the cap again in each tier, which double counts.',
    skills: ['data-transformation'],
  }),
  fillEx({
    slug: 'fill-metering-terms',
    title: 'Metering vocabulary',
    mode: 'text',
    prompt: 'Fill each blank with the metering term.',
    template: 'The point in event time up to which we believe all events have arrived is the ___. Usage for a closed period that arrives late is billed as an ___ line on the next invoice. In-memory counters on each API node enforce a ___ limit, because they can overshoot between syncs.',
    blanks: [['watermark'], ['adjustment'], ['soft', 'approximate']],
    hints: ['Streaming term, invoice term, enforcement term.'],
    explanation: 'The watermark (plus allowed lateness) defines when a period can close, adjustments carry late usage forward, and local counters give a soft limit with a known overshoot.',
  }),
  matchEx({
    slug: 'match-metering-gauntlet',
    title: 'Gauntlet: first move',
    prompt: 'Match each follow-up with the first move of a good answer.',
    pairs: [
      ['"A customer disputes the bill"', 'Recompute the period from raw events'],
      ['"The consumer replayed 6 hours"', 'Re-dedupe by event id and recount'],
      ['"Add a GB-processed meter"', 'New meter definition and price version'],
      ['"A region was down for 4 hours"', 'Accept buffered events as late adjustments'],
      ['"One tenant is 30% of events"', 'Sub-partition that tenant\'s stream'],
    ],
    hints: ['Most first moves lean on event ids and closed periods.'],
    explanation: 'The design\'s two durable ideas, event ids and closed periods, answer most of the gauntlet. The hot tenant is the exception: it is a partitioning problem.'
  }),
  quiz({
    slug: 'quiz-new-meter',
    title: 'Launching a new meter',
    prompt: 'Product wants to start billing a new "GB processed" meter next month. What must be true before the first invoice includes it?',
    options: [
      'A definition and price version exist, and events have covered one full period that started after launch',
      'The dashboard shows a chart for it',
      'All events from before launch were back-filled with estimated GB values, so last month can be billed too',
      'The rate limiter counts GB per second',
    ],
    answer: 0,
    hints: ['Billing reads closed periods.'],
    explanation: 'A meter is billable only for periods it fully observed; billing a half-observed first month either undercharges silently or invents numbers. Launch it mid-month, show it on the dashboard, and start billing at the next period boundary.',
  }),
  writtenEx({
    slug: 'written-metering-replay',
    title: 'Gauntlet: prove there is no double counting',
    difficulty: 2,
    prompt: 'Interviewer: **"A deploy bug made the aggregator re-consume the last 6 hours of the usage log. How do you know invoices are not double counted, and how would you have detected it if they were?"** (6 to 10 sentences.)',
    starter: 'Why invoices are safe:\n\nWhat the dashboard showed:\n\nDetection:\n\nFix and follow-up:\n',
    solution:
      'Every usage event carries an event_id, and invoices are built only from closed periods by re-deduping the raw events for the whole period, so a replay cannot change an invoice: the replayed events have ids that already appear. The live hourly rollups are different: the in-memory dedupe window is one hour, so about five of the six replayed hours may have been counted twice on the dashboard. To find out, I would recount those six hours from the raw log by distinct event_id and compare with the live rollups per tenant and meter; any difference is the double count. Detection should be automatic: a job that recounts each closed hour from raw events and alerts when it differs from the live rollup by more than 0.1%, plus a consumer-lag-goes-negative alert (offsets moving backwards). The fix is to replace the affected rollups with the recount and mark those hours on the dashboard. Follow-up: persist the consumer\'s committed offsets with the rollups in the same transaction so a restart cannot rewind past what was already counted.',
    rubric: rubric([
      ['mid-ids', 'Mid bar: Explains that event ids and closed-period re-dedupe keep invoices correct.'],
      ['mid-window', 'Mid bar: Notices the in-memory dedupe window is shorter than the replay, so live rollups can double count.'],
      ['mid-recount', 'Mid bar: Recounts the affected hours from raw events by distinct id and compares.'],
      ['senior-continuous-check', 'Senior bar: Proposes a continuous recount-vs-rollup check with a threshold alert.'],
      ['senior-root-cause', 'Senior bar: Fixes the root cause, such as committing offsets atomically with rollups.'],
    ]),
    hints: ['Which path does the invoice use, and which path does the dashboard use?'],
    explanation: 'The question tests whether you know which of your two paths is authoritative and how the other can drift. Detection by recount, plus a fix that makes the rewind impossible, is what moves the answer from "it should be fine" to evidence.' + BAR,
    skills: ['idempotency', 'observability'],
    reviewOf: ref(M, 'metering-deep-dive', 'written-metering-region'),
  }),
  writtenEx({
    slug: 'written-metering-region',
    title: 'Senior follow-up: a region goes dark mid-period',
    prompt: 'Interviewer: **"On the 29th, one of our two regions loses connectivity to the central pipeline for 4 hours. Its API nodes keep serving traffic and buffer usage events locally. What happens to enforcement, the dashboard, the invoice, and the customer conversation?"** (8 to 12 sentences.)',
    starter: 'Enforcement during the outage:\n\nAfter reconnect:\n\nThe invoice and the period close:\n\nWho needs to know:\n',
    solution:
      'Enforcement: nodes in the dark region keep enforcing with their local counters and the last synced totals, so quotas drift further than usual; I would fail open for paid plans (allow and bill later) and fail closed only for free tiers that have already hit their limit, because blocking paying customers on a stale approximation is the worse error. The dashboard shows that region\'s usage as missing and says so, rather than showing a misleadingly low number.\n' +
      'After reconnect: the buffered events flush to the log, with their original event time and ids; at 4 hours of one region\'s traffic, maybe 300 million events, the aggregator needs a catch-up plan (the drain-time math from course 61), so I would add temporary aggregator capacity and prioritize the closing month.\n' +
      'The invoice: because this is the 29th, the backlog lands before month end, so the period close is not affected if the catch-up finishes within the 2-hour allowed lateness. If the outage had straddled month end, I would delay the period close for that region (a per-region watermark) rather than bill a known-incomplete month, and anything after the extended cutoff becomes adjustments.\n' +
      'Who needs to know: finance (possible delayed close), support (customers may see usage jump when the backlog arrives), and customers who crossed a limit during the outage, who get their warnings late but once. Afterwards: check the edge buffer was sized for 4 hours, and add an alert when a region\'s watermark stops advancing.',
    rubric: rubric([
      ['mid-local-enforcement', 'Mid bar: Explains that local counters keep enforcing with stale totals during the outage.'],
      ['mid-flush', 'Mid bar: Buffered events flush with original event times and ids, so dedupe and periods still work.'],
      ['mid-dashboard-honest', 'Mid bar: Shows missing data as missing rather than as low usage.'],
      ['senior-fail-policy', 'Senior bar: Chooses fail-open vs fail-closed per plan and justifies it by business cost.'],
      ['senior-watermark', 'Senior bar: Delays the period close via a per-region watermark when the outage straddles month end.'],
      ['senior-stakeholders', 'Senior bar: Names who must be told (finance, support, customers) and the alert that would catch it sooner.'],
    ]),
    hints: ['Walk the timeline: during, reconnect, period close.', 'Would the answer change if it were the 31st?'],
    explanation: 'A region outage touches every part of the design at once. The senior answer makes explicit business choices (fail-open for paid plans), protects the invoice with a per-region watermark, and treats communication as part of the system.' + BAR,
    skills: ['senior-signals', 'reliability'],
  }),
]);

export default module_(M, 'Case 2: Usage Metering & Quotas', [coldAttempt(meteringAnswer, 'Usage metering'), meteringAnswer, meteringDeepDive]);
