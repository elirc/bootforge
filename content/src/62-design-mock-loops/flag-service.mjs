import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, spotEx, fillEx, matchEx, stepsEx, estimateEx, retrieve, code } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';
import { t, has, ref, S, rubric, BAR, load, cases, workTheCase, arrange, clarifySteps, withFrozen } from './_mock.mjs';

const M = 'flag-service';

// ---------- solutions (also build-time references) ----------

const SOL_APPLY = code`
  export function applyDelta(snapshot, delta) {
    if (delta.toVersion <= snapshot.version) return snapshot;
    if (delta.fromVersion !== snapshot.version) return { needFull: true, have: snapshot.version, got: delta.fromVersion };
    const flags = { ...snapshot.flags, ...delta.upserts };
    for (const k of delta.deletes) delete flags[k];
    return { version: delta.toVersion, flags };
  }
`;
const applyRef = load(SOL_APPLY, 'applyDelta');

const TOPO = code`
  // Given helper: Kahn's algorithm with alphabetical tie-breaks.
  // Returns { order, stuck }: stuck (sorted) lists nodes on, or downstream of, a cycle.
  function topo(nodes, edges) {
    const indeg = new Map(nodes.map((n) => [n, 0]));
    const out = new Map(nodes.map((n) => [n, []]));
    for (const [a, b] of edges) { out.get(a).push(b); indeg.set(b, indeg.get(b) + 1); }
    const ready = nodes.filter((n) => indeg.get(n) === 0).sort();
    const order = [];
    while (ready.length) {
      const n = ready.shift();
      order.push(n);
      for (const m of out.get(n)) {
        indeg.set(m, indeg.get(m) - 1);
        if (indeg.get(m) === 0) { ready.push(m); ready.sort(); }
      }
    }
    const stuck = nodes.filter((n) => !order.includes(n)).sort();
    return { order, stuck };
  }
`;

const SOL_PREREQ = TOPO + '\n\n' + code`
  export function prereqOrder(flags) {
    const keys = Object.keys(flags).sort();
    const edges = [];
    const errors = [];
    for (const k of keys) {
      for (const p of flags[k].prerequisites) {
        if (!(p in flags)) errors.push('missing: ' + k + ' -> ' + p);
        else edges.push([p, k]);
      }
    }
    const { order, stuck } = topo(keys, edges);
    if (stuck.length) errors.push('cycle: ' + stuck.join(', '));
    return { ok: errors.length === 0, order: stuck.length ? null : order, errors };
  }
`;
const prereqRef = load(SOL_PREREQ, 'prereqOrder');

const SOL_ROLLOUT = code`
  export function simulateRollout(nodes, publishAt, { pollEveryMs, fullFetchMs, deadlineMs }) {
    const seenAt = {};
    for (const n of nodes) {
      const downUntil = n.disconnectedUntil ?? 0;
      if (n.mode === 'stream') {
        if (downUntil > publishAt) seenAt[n.id] = downUntil + fullFetchMs;
        else seenAt[n.id] = publishAt + n.latencyMs + (n.behind ? fullFetchMs : 0);
      } else {
        const from = Math.max(publishAt, downUntil);
        const k = Math.ceil((from - n.pollOffsetMs) / pollEveryMs);
        seenAt[n.id] = n.pollOffsetMs + k * pollEveryMs + n.latencyMs;
      }
    }
    const ids = nodes.map((n) => n.id);
    const allSeenMs = Math.max(...ids.map((id) => seenAt[id])) - publishAt;
    const stragglers = ids
      .filter((id) => seenAt[id] - publishAt > deadlineMs)
      .sort((a, b) => seenAt[b] - seenAt[a] || (a < b ? -1 : 1));
    const withinPct = Math.round((100 * (ids.length - stragglers.length)) / ids.length);
    return { seenAt, allSeenMs, stragglers, withinPct };
  }
`;
const rolloutRef = load(SOL_ROLLOUT, 'simulateRollout');

const SOL_CLIENT = code`
  export function createConfigClient(fetchFn, initial) {
    let snap = initial;
    let inFlight = null;
    let fetches = 0;
    let errors = 0;
    async function doRefresh() {
      fetches++;
      try {
        const res = await fetchFn(snap.version);
        if (res.status === 200 && res.snapshot.version > snap.version) {
          snap = res.snapshot;
          return { ok: true, changed: true };
        }
        return { ok: true, changed: false };
      } catch (err) {
        errors++;
        return { ok: false, error: err.message };
      }
    }
    return {
      refresh() {
        if (!inFlight) inFlight = doRefresh().finally(() => { inFlight = null; });
        return inFlight;
      },
      get: (key) => snap.flags[key] ?? null,
      version: () => snap.version,
      stats: () => ({ fetches, errors, version: snap.version }),
    };
  }
`;

const SOL_PROP = code`
  export function propagationTime(path, targetMs) {
    let best = 0;
    let worst = 0;
    let slowestHop = null;
    let slowestMs = -1;
    for (const hop of path) {
      const lo = hop.kind === 'fixed' ? hop.ms : 0;
      const hi = hop.kind === 'fixed' ? hop.ms : hop.kind === 'poll' ? hop.everyMs : hop.windowMs;
      best += lo;
      worst += hi;
      if (hi > slowestMs) { slowestMs = hi; slowestHop = hop.name; }
    }
    return { bestMs: best, worstMs: worst, meetsTarget: worst <= targetMs, slowestHop };
  }
`;
const propRef = load(SOL_PROP, 'propagationTime');

const SOL_EXPOSURE = code`
  export function exposureLog(evals, windowMs) {
    const last = new Map();
    const logged = [];
    let suppressed = 0;
    for (const e of evals) {
      const key = e.user + '|' + e.flag + '|' + e.variant;
      const prev = last.get(key);
      if (prev !== undefined && e.t - prev < windowMs) { suppressed++; continue; }
      last.set(key, e.t);
      logged.push({ t: e.t, user: e.user, flag: e.flag, variant: e.variant });
    }
    return { logged, suppressed };
  }
`;
const exposureRef = load(SOL_EXPOSURE, 'exposureLog');

const SNAP = { version: 7, flags: { checkout_v2: { on: true }, dark_mode: { on: false }, search_ai: { on: true } } };
const NODES = [
  { id: 'api-1', mode: 'stream', latencyMs: 300 },
  { id: 'api-2', mode: 'stream', latencyMs: 450, behind: true },
  { id: 'api-3', mode: 'stream', latencyMs: 300, disconnectedUntil: 12000 },
  { id: 'cron-1', mode: 'poll', latencyMs: 200, pollOffsetMs: 4000 },
  { id: 'cron-2', mode: 'poll', latencyMs: 200, pollOffsetMs: 25000 },
  { id: 'edge-1', mode: 'poll', latencyMs: 100, pollOffsetMs: 1000, disconnectedUntil: 70000 },
];

// ---------- Lesson A ----------

const REVEAL_ANSWER = `

**After your attempt: what this answer had to cover**

#### Hidden requirements

- Evaluation must **not add a network hop** per request: SDKs evaluate locally.
- Flags must keep working if the service is down.
- The same user gets the same variant on frontend and backend.
- Flags can have prerequisites ("\`new_checkout\` only if \`payments_v2\` is on"), and cycles must be impossible.

#### The answer in outline

A flag store (Postgres) holds versioned config and an audit table. Every publish bumps a global version. SDKs bootstrap from a full snapshot (CDN or object storage, plus a persisted last-known-good on disk), then hold a **streaming connection** (SSE) that delivers small deltas \`fromVersion -> toVersion\`. A delta that does not start at the SDK's version means it missed one, so it **fetches a full snapshot**. Polling remains as a fallback.

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "SDKs poll the service" | stream deltas, poll as fallback, version gaps force a full resync |
| "cache flags locally" | persisted last-known-good, so a cold start works while the service is down |
| "store flags in a table" | validate every publish: prerequisites exist, no cycles, audit who and why |
| "it updates quickly" | a propagation budget per hop and a measured p99 with straggler alerts |

#### Common mistakes

- Evaluating flags with a remote call per request (1M per second through one service).
- Applying deltas without checking the version they start from.
- No persisted snapshot: every deploy during an outage boots with defaults.
- Accepting a flag change that creates a prerequisite cycle, then discovering it at evaluation time.
`;

const REVEAL_DEEP = `

**After your attempt: what this answer had to cover**

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "add approvals for flag changes" | approvals only for flags tagged critical, plus staged rollout of the change and auto-revert on guardrail metrics |
| "mobile apps fetch flags" | mobile caches a signed snapshot with an expiry and a safe default for stale kill switches |
| "log every evaluation" | dedupe exposures per window, log on variant change, and size it |
| "propagation is fast" | worst-case budget per hop, with the polling hop dominating |

#### Common mistakes

- An SDK that throws or returns defaults on a failed refresh instead of keeping its last-known-good.
- Forgetting to clear the in-flight promise after an error.
- Approving every change, so the kill switch itself waits for a reviewer.
- Re-implementing stale-flag detection: course 45 owns it; cite it.
`;

const flagsAnswer = arrange(lesson('flags-answer', 'Flag service: the 45-minute answer', `
## The prompt

**Interviewer:** "Design an internal feature-flag service used by 40 services and our web and mobile apps: targeting rules, percentage rollouts, a kill switch that takes effect in seconds, and an audit trail of who changed what."

**What you already know:** flag evaluation, percentage bucketing and stale-flag cleanup are application-level habits this case **imports and does not re-drill**. Course 58's \`lkgConfig\` covered keeping last-known-good configuration through a control-plane outage.

**Recap.** A feature flag separates deploying code from releasing it, so a bad release is turned off in seconds instead of rolled back in minutes ([backfills and flags](/lesson/system-design-crud/schema-evolution/backfills-flags)). The first item asks you to apply that before you design the service that serves the flags. The new part here is the *service*: distributing versioned config to hundreds of SDKs, validating changes before publish, and making a kill switch propagate fast.

### Numbers (the interviewer's answer when you ask about scale)

2k flags of about 1.5 KB each; 300 SDK instances; 1M evaluations per second in total; about 50 changes a day; a kill switch must take effect within 5 s.

${workTheCase('flag-service')}
`, [
  quiz({
    slug: 'quiz-flags-clarify',
    title: 'The clarifying question that changes the design',
    prompt: 'Interviewer: "Any questions?" Which question changes the flag-service design the most?',
    options: [
      'May evaluation call the network per request?',
      'Should flag names use snake_case or camelCase?',
      'Which team will own the admin UI styling?',
      'Do you want the audit log exported as CSV or JSON?',
    ],
    answer: 0,
    hints: ['1M evaluations per second: where do they happen?'],
    explanation: 'Local evaluation turns the service into a config-distribution system (snapshots, deltas, versions, last-known-good). Remote evaluation would make it a 1M-requests-per-second hot path and a single point of failure for every service.'
  }),
  flashcard({
    slug: 'card-flags-lkg',
    front: 'The flag service is down and a service instance restarts. What does its SDK evaluate against?',
    back: 'Its **persisted last-known-good snapshot** (on disk or in object storage), then live updates once the service returns. Code-level defaults are the last resort, used only when no snapshot exists at all.',
    explanation: 'Without a persisted snapshot, every restart during an outage silently flips flags to defaults: course 58\'s static-stability point applied to config.',
    skills: ['reliability'],
  }),
  stepsEx({
    slug: 'worked-flags-answer',
    title: 'Reveal: the model answer, step by step',
    prompt: 'After your own mock answer: walk through the model 45-minute flag-service answer and compare it with yours. Predict each move.',
    steps: [
      { text: '**Requirements.** Targeting rules, percentage rollouts, a fast kill switch, an audit trail; hidden: local evaluation, works when the service is down, consistent variants across frontend and backend, prerequisites without cycles.',
        question: 'Given 1M evaluations per second, where does evaluation happen?',
        options: ['In each SDK, against an in-memory snapshot', 'In the flag service, one call per evaluation', 'In the database, with a query per evaluation'], answer: 0 },
      { text: '**Numbers.** 2k flags at about 1.5 KB is a 3 MB snapshot. 300 instances polling the full snapshot every 30 s would move about 2.6 TB a day; 50 changes a day as deltas move about 22 MB in total.',
        question: 'What does that comparison argue for?',
        options: ['Versioned deltas over a stream', 'Polling faster, every 5 seconds instead of every 30', 'Compressing the snapshot and keeping full polls on the same schedule'], answer: 0 },
      { text: '**Data.** `flags` (key, rules, variations, prerequisites, owner, tags), `flag_versions` (global version, diff, actor, reason), `audit`. A publish runs in one transaction: validate, bump the version, write the diff, write the audit row.',
        question: 'A change would make `a` require `b` while `b` already requires `a`. When is it caught?',
        options: ['At publish time, by validating the graph', 'At evaluation time, in every SDK, with a recursion depth limit', 'Never; evaluation just recurses'], answer: 0 },
      { text: '**Distribution.** SDKs bootstrap from a CDN snapshot (falling back to the persisted last-known-good), then open an SSE stream of deltas `{ fromVersion, toVersion, upserts, deletes }`. A gap triggers a full fetch; polling every 30 s is the fallback when streams fail.',
        question: 'How do the frontend and backend give a user the same variant?',
        options: ['Same snapshot version, same deterministic bucketing on a stable user id', 'The frontend asks the backend for every flag on every page load and caches nothing', 'Each side picks randomly and logs it'], answer: 0 },
      { text: '**Deep dive: kill switch.** A kill switch is a normal publish with priority delivery: the stream pushes it within about 1 s; pollers see it within their interval; stragglers (disconnected streams, slow pollers) are measured. Budget: commit 50 ms, fan-out 500 ms, SDK apply 10 ms, well under 5 s for streamers.',
        question: 'Which instances are most likely to miss the 5 s target?',
        options: ['Ones whose stream is disconnected, or that poll on a long interval', 'Ones with the most flags', 'Ones evaluating the most requests'], answer: 0 },
      { text: '**Wrap-up, senior extension.** Measure propagation: each SDK reports its version, and an alert fires when any instance is more than N versions or 30 s behind. Guardrails for risky flags (approval for flags tagged critical, staged rollout of the change itself). Flag debt cleanup uses course 45\'s stale-flag detection.' },
    ],
    hints: ['Local evaluation first; then how config gets to 300 places quickly and correctly.'],
    explanation: 'The answer reframes a "flag service" as a config-distribution system with three properties: local evaluation, versioned propagation that detects gaps, and survival without the service. The kill switch is then just the latency budget of that pipeline, measured.',
    skills: ['system-design', 'caching'],
  }),
  stepsEx({
    slug: 'clarify-flags',
    title: 'Clarifying questions',
    prompt: 'You have five minutes for questions. At each step, pick the question you would ask next; the interviewer\'s answer appears only after you choose.',
    steps: clarifySteps('**Interviewer:** "Design an internal feature-flag service for 40 services and our web and mobile apps: targeting rules, percentage rollouts, a kill switch that takes effect in seconds, and an audit trail. Questions?"', [
      { options: ['Should flag names use snake_case or camelCase?', 'May an evaluation make a network call per request?', 'Which team owns the admin UI styling and its design tokens?'], answer: 1,
        ask: 'May an evaluation make a network call per request?',
        reply: 'No. Our services are latency-sensitive, so SDKs must evaluate in process, with no network hop per evaluation.' },
      { options: ['What should happen to running services if the flag service itself is down?', 'Should the audit export be CSV or JSON?', 'How many flags does each team own today?'], answer: 0,
        ask: 'What should happen to running services if the flag service itself is down?',
        reply: 'Flags must keep working. A flag-service outage must never take checkout down, including for instances that start during the outage.' },
      { options: ['Do we need a dark mode for the flag admin console?', 'Do the web app and the backend need to agree on a user\'s variant?', 'Can product managers edit flags without an engineer present?'], answer: 1,
        ask: 'Do the web app and the backend need to agree on a user\'s variant?',
        reply: 'Yes. If the frontend shows the new checkout and the backend runs the old one, things break. The same user must get the same variant everywhere.' },
      { options: ['Can one flag depend on another?', 'Should old flags be archived or deleted after a quarter of being fully on?', 'What colour is a disabled flag in the UI?'], answer: 0,
        ask: 'Can one flag depend on another?',
        reply: 'Yes: "new_checkout only if payments_v2 is on". Teams already ask for it, and nobody has thought about what stops a loop.' },
    ], '**What you surfaced:** SDKs evaluate locally, flags keep working when the service is down, both sides of a request agree on the variant, and prerequisites need cycle checks. None was in the prompt; each one becomes a snapshot, a persisted copy, a stable hash, or a publish-time validation.'),
    hints: ['Ask about the hot path, outages, consistency between evaluators, and dependencies.'],
    explanation: 'Each useful question changes where evaluation happens or what the service must validate; naming and styling questions change nothing. The timed [mock interview](/mock) scores which hidden requirements you find on your own.',
    skills: ['system-design', 'requirements'],
  }),
  retrieve('system-design-crud/schema-evolution/flags-decouple-release', quiz({
    slug: 'retrieve-flags-release',
    title: 'Why a flag at all?',
    tier: 'core',
    prompt: 'A team ships the new checkout behind a flag that is off, then turns it on for 5% of users on Tuesday. What does the flag give them that a deploy does not?',
    options: [
      'It makes the new code run faster because the branch is evaluated in process',
      'Release is separate from deploy, so turning it off takes seconds and needs no rollback',
      'It replaces the need for tests on the new checkout path, since only a few users see it',
      'It guarantees that the old and new checkout share one database schema',
    ],
    answer: 1,
    hints: ['What can you undo without shipping code?'],
    explanation: 'The flag decouples release from deploy: the code is already in production, and exposure is a data change you can reverse in seconds. That is exactly why the kill switch must propagate fast and why the flag service must never be the thing that breaks checkout.',
    skills: ['system-design'],
  })),
  estimateEx({
    slug: 'est-flags-polling',
    title: 'Estimate the cost of full polling',
    tier: 'core',
    prompt: 'From the numbers in the lesson: 2k flags of about 1.5 KB each, 300 SDK instances. Suppose every instance downloads the **full** snapshot every 30 seconds. **Estimate the data served per day, in TB.**',
    unit: 'TB/day',
    answer: 2.6,
    chain: '- Snapshot: 2,000 × 1.5 KB = 3 MB\n- Polls per instance per day: 86,400 / 30 = 2,880\n- 300 × 2,880 × 3 MB ≈ 2.6 TB a day',
    decides: 'Full polling is wasteful for about 50 changes a day: stream small versioned deltas (about 1.5 KB × 300 per change) and fetch a full snapshot only at boot or after a version gap.',
    skills: ['capacity-estimation'],
  }),
  diagramEx({
    slug: 'diagram-flags',
    title: 'Draw the flag service',
    tier: 'core',
    prompt: 'Draw the flag service with the parts below (not every part belongs). A change is stored, versioned and audited before any SDK hears of it. SDKs receive small deltas over a stream and can boot from a full snapshot without the flag service. Evaluations never call the flag service, and each SDK keeps a persisted last-known-good copy for outages.',
    parts: [['admin', 'client', 'Admin UI'], ['flagsvc', 'service', 'Flag service'], ['flagdb', 'db', 'Flag store + audit'], ['stream', 'service', 'Delta stream (SSE)'],
      ['cdn', 'cdn', 'Snapshot CDN'], ['sdk', 'service', 'Service with SDK'], ['lkg', 'cache', 'Persisted last-known-good'], ['evalapi', 'service', 'Remote evaluation API']],
    constraints: [
      { rule: 'edge', from: 'admin', to: 'flagsvc', label: 'Changes go through the flag service' },
      { rule: 'before', from: 'admin', first: 'flagdb', then: 'stream', label: 'A change is stored, versioned and audited before any SDK hears of it' },
      { rule: 'edge', from: 'stream', to: 'sdk', mode: 'async', label: 'SDKs receive deltas over a stream' },
      { rule: 'edge', from: 'sdk', to: 'cdn', label: 'SDKs boot from a full snapshot on the CDN' },
      { rule: 'noPath', from: 'sdk', to: 'flagsvc', label: 'Evaluations never call the flag service' },
      { rule: 'edge', from: 'sdk', to: 'lkg', label: 'Each SDK persists a last-known-good snapshot' },
      { rule: 'absent', node: 'evalapi', label: 'No remote evaluation call per request' },
      { rule: 'acyclicSync' },
    ],
    reference: { elements: ['admin', 'flagsvc', 'flagdb', 'stream', 'cdn', 'sdk', 'lkg'], flows: [
      ['admin', 'flagsvc', 'sync', 'publish change'], ['flagsvc', 'flagdb', 'sync', 'validate, bump version, audit'],
      ['flagdb', 'stream', 'async', 'change feed'], ['flagdb', 'cdn', 'async', 'write snapshot'],
      ['stream', 'sdk', 'async', 'delta to the next version'], ['sdk', 'cdn', 'sync', 'boot or resync snapshot'], ['sdk', 'lkg', 'sync', 'persist last-known-good']] },
    hints: ['Follow a change from the admin UI to an SDK, then follow an SDK that boots during an outage.'],
    explanation: 'The flag store is the single place a change becomes real (validated, versioned, audited), and both distribution paths start from it: the change feed for deltas and the snapshot on the CDN for boots and resyncs. The SDK evaluates in process and never calls the service, and its persisted last-known-good means even a cold start works while the control plane is down. A remote evaluation API would put the flag service on every request at 1M evaluations per second.',
    skills: ['system-design', 'reliability'],
  }),
  withFrozen(fnEx({
    slug: 'apply-delta',
    title: 'Apply a versioned delta',
    prompt: "Export `applyDelta(snapshot, delta)`. `snapshot` is `{ version, flags }`; `delta` is `{ fromVersion, toVersion, upserts, deletes }`.\n\n- If `delta.toVersion <= snapshot.version`, it is stale or a duplicate: return `snapshot` unchanged.\n- If `delta.fromVersion !== snapshot.version`, a delta was missed: return `{ needFull: true, have: snapshot.version, got: delta.fromVersion }`.\n- Otherwise return a **new** `{ version: toVersion, flags }` with the upserts merged in and the deleted keys removed. Do not mutate the input.",
    fn: 'applyDelta',
    tier: 'core',
    cases: cases(applyRef, [
      [SNAP, { fromVersion: 7, toVersion: 8, upserts: { dark_mode: { on: true } }, deletes: [] }],
      [SNAP, { fromVersion: 7, toVersion: 8, upserts: { beta_banner: { on: true } }, deletes: ['search_ai'] }],
      [SNAP, { fromVersion: 8, toVersion: 9, upserts: {}, deletes: ['checkout_v2'] }],
      [SNAP, { fromVersion: 6, toVersion: 7, upserts: { dark_mode: { on: true } }, deletes: [] }],
      [SNAP, { fromVersion: 5, toVersion: 6, upserts: {}, deletes: [] }],
    ]),
    starter: S('applyDelta(snapshot, delta)'),
    solution: SOL_APPLY,
    hints: ['Check for stale deltas first, then for gaps.', 'Spread the old flags and the upserts into a new object before deleting.'],
    explanation: 'Three outcomes cover every delivery problem: duplicates and stale deltas are ignored (idempotent), gaps are detected and escalate to a full snapshot, and only a contiguous delta is applied. This is the only delta function the service needs; course 58\'s last-known-good handling sits around it.',
    skills: ['immutability', 'consistency'],
    reviewOf: ref(M, 'flags-answer', 'simulate-rollout'),
  }), 'applyDelta', applyRef, [[SNAP, { fromVersion: 7, toVersion: 8, upserts: { beta_banner: { on: true } }, deletes: ['search_ai'] }]]),
  fnEx({
    slug: 'prereq-order',
    title: 'Validate prerequisites before publish',
    prompt: "Export `prereqOrder(flags)`. `flags` maps a key to `{ prerequisites: [keys] }`. The starter gives you `topo(nodes, edges)` (Kahn's algorithm, alphabetical tie-breaks) returning `{ order, stuck }`, where `stuck` lists nodes on or downstream of a cycle. Use it; the new part is the validation:\n\n1. Visit flags in sorted key order and each flag's prerequisites in listed order. A prerequisite that is not a flag adds the error `'missing: ' + flag + ' -> ' + prereq` (and no edge). Otherwise add the edge `[prereq, flag]`.\n2. Call `topo` on the sorted keys. If anything is stuck, add `'cycle: ' + stuck.join(', ')`.\n3. Return `{ ok, order, errors }`: `ok` is whether there are no errors, and `order` is the evaluation order, or `null` when there is a cycle.",
    fn: 'prereqOrder',
    cases: cases(prereqRef, [
      [{ new_checkout: { prerequisites: ['payments_v2'] }, payments_v2: { prerequisites: [] }, dark_mode: { prerequisites: [] }, one_click: { prerequisites: ['new_checkout', 'payments_v2'] } }],
      [{ a: { prerequisites: ['b'] }, b: { prerequisites: ['c'] }, c: { prerequisites: ['a'] }, d: { prerequisites: ['a'] }, e: { prerequisites: [] } }],
      [{ promo: { prerequisites: ['old_banner', 'pricing_v3'] }, pricing_v3: { prerequisites: [] } }],
      [{ solo: { prerequisites: ['solo'] }, other: { prerequisites: [] } }],
    ]),
    starter: TOPO + '\n\n' + S('prereqOrder(flags)'),
    solution: SOL_PREREQ,
    hints: ['An edge `[prereq, flag]` means the prerequisite is evaluated first.', 'A self-reference is a one-node cycle.'],
    explanation: 'With the topological sort given, the mechanism under test is the publish-time guardrail: unknown references and cycles are rejected before any SDK sees them, and the returned order is what an SDK uses to evaluate prerequisites without recursion. Note that `d` is reported as stuck too: it depends on the cycle, so it could never evaluate either.',
    skills: ['crud-validation'],
  }),
  outputEx({
    slug: 'output-delta-gap',
    title: 'Trace deltas with a gap',
    prompt: 'An SDK at version 3 receives four messages from its stream. Predict exactly what is printed.',
    code: code`
      let snap = { version: 3, flags: { a: 1 } };
      function apply(s, d) {
        if (d.to <= s.version) return { s, note: 'ignored' };
        if (d.from !== s.version) return { s, note: 'resync from ' + s.version };
        return { s: { version: d.to, flags: { ...s.flags, ...d.set } }, note: 'applied' };
      }
      for (const d of [{ from: 3, to: 4, set: { b: 1 } }, { from: 3, to: 4, set: { b: 1 } }, { from: 5, to: 6, set: { c: 1 } }, { from: 4, to: 5, set: { a: 0 } }]) {
        const r = apply(snap, d);
        snap = r.s;
        console.log(d.from + '->' + d.to + ': ' + r.note + ' (v' + snap.version + ')');
      }
      console.log(JSON.stringify(snap.flags));
    `,
    hints: ['The third message skips version 5.'],
    explanation: 'The duplicate 3->4 is ignored, 5->6 arrives before 4->5 and is refused with a resync request, and 4->5 then applies normally. In the real SDK the resync fetches a full snapshot at the latest version, so the out-of-order delta does not have to be buffered.',
    skills: ['consistency'],
  }),
  matchEx({
    slug: 'match-flags-parts',
    title: 'Flag-service components',
    prompt: 'Match each component with the job it does.',
    pairs: [
      ['Global config version', 'Detect missed updates'],
      ['SSE delta stream', 'Kill switch in about a second'],
      ['Persisted last-known-good', 'Boot while the service is down'],
      ['CDN-hosted full snapshot', 'Cheap bootstrap for 300 instances'],
      ['Publish-time graph check', 'No prerequisite cycles'],
      ['Audit table in the publish transaction', 'Who changed what, and why'],
    ],
    hints: ['Each requirement from the prompt maps to one box.'],
    explanation: 'Versions give correctness, the stream gives speed, the persisted snapshot gives availability, the CDN gives cheap fan-out, validation gives safety, and the audit row gives accountability.',
  }),
  quiz({
    slug: 'quiz-flags-senior',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "How does a kill switch reach all 300 instances in under 5 seconds?" Which answer is the senior one?',
    options: [
      'Stream versioned deltas, poll as a fallback, resync on gaps, and alert on instances lagging past 5 s.',
      'Every SDK polls the flag service every 5 seconds with a conditional GET, so the change is visible within one interval.',
      'A consensus cluster in every region that commits each flag change synchronously to every SDK instance.',
      'Services call the flag service on every request, so a change is visible on the very next request.',
    ],
    answer: 0,
    hints: ['Look for a mechanism plus a way to know it worked.'],
    explanation: 'The senior answer combines a fast path (stream), a safety net (poll), a correctness check (versions and resync), and measurement (lag alerting). Polling every 5 s only meets the target on average and costs bandwidth; synchronous consensus to every SDK is over-engineered and blocks publishes on the slowest instance; per-request remote calls remove local evaluation entirely.',
    skills: ['reliability', 'senior-signals'],
  }),
  spotEx({
    slug: 'spot-delta-gap',
    title: 'A missed update goes unnoticed',
    prompt: 'An SDK at version 7 misses the 7->8 delta and then receives 8->9. Instead of resyncing, it applies 8->9 and reports version 9, silently losing version 8\'s changes. Click the buggy line.',
    code: code`
      function applyDelta(snapshot, delta) {
        if (delta.toVersion <= snapshot.version) return snapshot;
        if (delta.fromVersion < snapshot.version) return { needFull: true };
        const flags = { ...snapshot.flags, ...delta.upserts };
        for (const k of delta.deletes) delete flags[k];
        return { version: delta.toVersion, flags };
      }`,
    bugLines: [3],
    hints: ['Is 8 less than 7?'],
    explanation: 'Line 3 only catches deltas that start *before* the current version. A delta that starts *after* it (8 while at 7) is exactly the missed-update case and must also resync: the check is `delta.fromVersion !== snapshot.version`.',
    skills: ['debugging'],
  }),
  writtenEx({
    slug: 'written-flags-mock',
    title: 'Mock: the full flag-service answer',
    difficulty: 2,
    prompt: 'Interviewer: **"Design an internal feature-flag service used by 40 services and our web and mobile apps: targeting rules, percentage rollouts, a kill switch that takes effect in seconds, and an audit trail. 2k flags, 300 SDK instances, 1M evaluations per second, about 50 changes a day."**\n\nWrite your 45-minute answer in 12 to 15 sentences: requirements (stated and hidden), numbers, data model and publish path, distribution to SDKs, behavior when the service is down, the kill switch, and what you would deep-dive next.',
    starter: 'Requirements:\n\nNumbers:\n\nData model and publish:\n\nDistribution:\n\nService down:\n\nKill switch:\n\nNext deep dive:\n',
    solution:
      'Requirements: targeting, percentage rollouts, a kill switch in seconds, and an audit trail; hidden: evaluation must be local, flags must work while the service is down, a user must see the same variant on frontend and backend, and prerequisites must not form cycles.\n' +
      'Numbers: 1M evaluations per second rules out remote evaluation; 2k flags at 1.5 KB is a 3 MB snapshot; 50 changes a day is tiny, so distribution, not storage, is the problem.\n' +
      'Data model and publish: Postgres tables for flags (rules, variations, prerequisites, owner, tags), flag_versions (global version, diff, actor, reason) and audit. A publish runs in one transaction: validate the prerequisite graph (no missing references, no cycles), bump the global version, write the diff and the audit row.\n' +
      'Distribution: SDKs bootstrap from a full snapshot on a CDN, then hold an SSE stream that sends deltas with fromVersion and toVersion; a delta that does not start at the SDK\'s version triggers a full fetch, and polling the current version every 30 s is the fallback.\n' +
      'Service down: SDKs keep evaluating their in-memory snapshot, new instances boot from a persisted last-known-good copy, and only changes are blocked; defaults are used only with no snapshot at all.\n' +
      'Kill switch: it is a normal publish with priority; streaming instances see it in about a second, and each SDK reports its version so we can alert on any instance more than 30 s behind.\n' +
      'Same variant everywhere: frontend (via an edge evaluation endpoint) and backend use the same deterministic bucketing on a stable user id, as course 45 showed.\n' +
      'Next deep dive: guardrails for risky changes, and exposure logging at 1M evaluations per second.',
    rubric: rubric([
      ['mid-local-eval', 'Mid bar: Makes evaluation local in SDKs and explains why from the 1M-per-second number.'],
      ['mid-versioned', 'Mid bar: Publishes versioned changes with an audit row in one transaction.'],
      ['mid-distribution', 'Mid bar: Distributes snapshots plus deltas, with a resync when a version is missed.'],
      ['mid-down', 'Mid bar: Keeps flags working when the service is down via an in-memory and persisted snapshot.'],
      ['senior-validation', 'Senior bar: Validates prerequisites (missing references, cycles) at publish time, not at evaluation.'],
      ['senior-propagation-measured', 'Senior bar: Measures propagation (SDK-reported versions) and alerts on stragglers against the 5 s target.'],
    ]),
    hints: ['Treat it as config distribution, not as an API.'],
    explanation: 'The answer works when it makes the service *off* the request path and then makes distribution correct (versions), fast (stream), and survivable (persisted snapshots). Senior answers move validation to publish time and prove the kill-switch target with measurement.' + BAR + REVEAL_ANSWER,
    skills: ['system-design', 'consistency'],
  }),
  fnEx({
    slug: 'simulate-rollout',
    title: 'Challenge: who sees the kill switch, and when?',
    difficulty: 3,
    prompt: "Export `simulateRollout(nodes, publishAt, { pollEveryMs, fullFetchMs, deadlineMs })`. A kill switch is published at `publishAt` (ms). Each node is `{ id, mode, latencyMs, pollOffsetMs?, disconnectedUntil?, behind? }`; `disconnectedUntil` defaults to 0.\n\n" +
      "- **Stream** node: if `disconnectedUntil > publishAt`, its stream is down; it reconnects at `disconnectedUntil` and does a full fetch, seeing the change at `disconnectedUntil + fullFetchMs`. Otherwise it sees the delta at `publishAt + latencyMs`, plus `fullFetchMs` if `behind` is true (it detects a version gap and resyncs).\n" +
      "- **Poll** node: it polls at every time `pollOffsetMs + k * pollEveryMs` for any integer k (the offset is only its phase); the first poll at or after `max(publishAt, disconnectedUntil)` sees the change at that poll time `+ latencyMs`.\n\n" +
      'Return `{ seenAt, allSeenMs, stragglers, withinPct }`: `seenAt` maps id to the time it saw the change; `allSeenMs` is the latest `seenAt` minus `publishAt`; `stragglers` are ids with `seenAt - publishAt > deadlineMs`, slowest first (ties by id); `withinPct` is the rounded percentage of nodes within the deadline.\n\nThis is a deterministic timing model: real fan-out adds jitter, retries and partial failures.',
    fn: 'simulateRollout',
    cases: cases(rolloutRef, [
      [NODES, 10000, { pollEveryMs: 30000, fullFetchMs: 800, deadlineMs: 5000 }],
      [NODES, 10000, { pollEveryMs: 5000, fullFetchMs: 800, deadlineMs: 5000 }],
      [NODES.slice(0, 3), 20000, { pollEveryMs: 30000, fullFetchMs: 2000, deadlineMs: 1000 }],
      [[{ id: 'p', mode: 'poll', latencyMs: 50, pollOffsetMs: 0 }, { id: 'q', mode: 'poll', latencyMs: 50, pollOffsetMs: 0 }], 60000, { pollEveryMs: 15000, fullFetchMs: 500, deadlineMs: 100 }],
      [[{ id: 's', mode: 'stream', latencyMs: 300, disconnectedUntil: 10000 }, { id: 't', mode: 'stream', latencyMs: 5000 }], 10000, { pollEveryMs: 30000, fullFetchMs: 800, deadlineMs: 5000 }],
    ]),
    starter: S('simulateRollout(nodes, publishAt, { pollEveryMs, fullFetchMs, deadlineMs })'),
    solution: SOL_ROLLOUT,
    hints: ['Compute `seenAt` per node first; everything else is derived from it.', 'For pollers, `k = Math.ceil((from - pollOffsetMs) / pollEveryMs)` gives the first poll at or after `from`.', 'Sort stragglers by `seenAt` descending, then by id.'],
    explanation: 'The simulation shows where the 5-second promise actually breaks: not on healthy streamers (300 ms) but on disconnected streams, nodes that detect a gap and resync, and pollers on long intervals. Shortening the poll interval from 30 s to 5 s rescues the pollers; the disconnected edge node remains a straggler until it reconnects, which is why the design alerts on SDK-reported versions instead of assuming delivery.',
    skills: ['reliability', 'consistency'],
  }),
  writtenEx({
    slug: 'explain-flags-local',
    title: 'Explain it back: evaluate locally, fail static',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why do SDKs evaluate flags from a local snapshot, and what happens to evaluation while the flag service is down?',
    solution: 'At 1M evaluations per second a network hop per evaluation adds latency and makes the flag service a dependency of every request. SDKs evaluate a local snapshot updated by deltas, and when the service is down they keep the last-known-good copy, persisted so even a restart evaluates the same way.',
    rubric: rubric([
      ['why', 'Gives the why: no network hop per request, so the flag service is never on the request path.'],
      ['snapshot-deltas', 'Evaluates from a local snapshot kept current by versioned deltas.'],
      ['fail-static', 'Keeps the persisted last-known-good snapshot during an outage, including on restart.'],
    ]),
    hints: ['Hot path first, then what an outage changes (nothing but the arrival of new changes).'],
    explanation: 'Static stability is the senior phrase: an outage of the control plane stops *changes*, not evaluation. The persisted copy is what covers instances that start during the outage.',
    skills: ['reliability'],
  }),
]), ['retrieve-flags-release', 'clarify-flags', 'est-flags-polling', 'diagram-flags', 'apply-delta', 'prereq-order', 'output-delta-gap', 'quiz-flags-clarify', 'match-flags-parts', 'quiz-flags-senior', 'spot-delta-gap', 'written-flags-mock', 'worked-flags-answer', 'explain-flags-local', 'card-flags-lkg', 'simulate-rollout']);

// ---------- Lesson B ----------

const flagsDeepDive = arrange(lesson('flags-deep-dive', 'Flag service: deep dive and follow-up gauntlet', `
## After the 45 minutes

If you have not yet run this case timed, do it first in the [mock interview](/mock): this lesson drills the seams that round probes.

The service is designed (Lesson A). The interviewer now probes the SDK itself, the latency budget, and three gauntlet questions: a bad flag change that took down checkout, mobile clients offline for days, and exposure logging at 1M evaluations per second.

**Recap.** Caches belong close to the reader, with the key and the invalidation decided up front: a CDN serves the same bytes to many readers, and an in-process copy serves one ([replicas and caches](/lesson/system-design-fundamentals/scaling-reads/replicas-caches)). The first item retrieves it for flag snapshots before the SDK deep dive.

### From the answer, worked: a version gap

\`\`\`js
const snap = { version: 7, flags: { checkout_v2: { on: true } } };
applyDelta(snap, { fromVersion: 7, toVersion: 8, upserts: { dark_mode: { on: true } }, deletes: [] });
// -> version 8 with both flags
applyDelta(snap, { fromVersion: 8, toVersion: 9, upserts: {}, deletes: ['checkout_v2'] });
// -> { needFull: true, have: 7, got: 8 }
\`\`\`

The first delta starts exactly at version 7, so it applies and produces version 8. The second starts at 8 while the SDK is still at 7: version 8's change was missed (a dropped message, a reconnect), so applying it would silently diverge. The SDK reports \`needFull\` and fetches a complete snapshot. Versions turn "eventually consistent" into "consistent or knows it is not".

### Deep dive 1: the SDK's refresh loop

The SDK fetches **conditionally** ("I have version 41"; the server answers 304 Not Modified or a newer snapshot), keeps the **last-known-good** snapshot when a fetch fails (course 58's \`lkgConfig\` idea), and **coalesces** concurrent refreshes so a burst of triggers (stream reconnect plus poll timer plus manual refresh) produces one request.

### Deep dive 2: the propagation budget

The kill-switch target is a sum of hops: database commit, change feed, fan-out, CDN purge or stream push, SDK apply. Fixed hops add their latency; polling and batching hops add **up to** their interval. The worst case, not the average, is what you compare with 5 s.

### Deep dive 3: exposure logging

An experiment needs "user u saw variant B of flag f". At 1M evaluations per second, logging each one is 86 billion rows a day. Log the first exposure per (user, flag, variant) per window, and log immediately when the variant changes.

### Worked example: coalescing

\`\`\`js
let inFlight = null;
function refresh() {
  if (inFlight) return inFlight;                                // 1. join the running fetch
  inFlight = fetchSnapshot().finally(() => { inFlight = null; }); // 2. start one, clear when done
  return inFlight;                                              // 3. everyone gets the same promise
}
\`\`\`

Three callers in the same tick get the same promise from line 1 or line 3, so the server sees one request. Line 2 clears \`inFlight\` in \`finally\`, so a failed fetch does not block the next refresh forever: forgetting that is the classic bug.
`, [
  quiz({
    slug: 'quiz-flags-down-senior',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "The flag service is down for 30 minutes. What breaks?" Which answer is the senior one?',
    options: [
      'Nothing evaluates differently: SDKs keep snapshots, restarts load the persisted copy; changes wait.',
      'SDKs fall back to the defaults compiled into the code until the service returns, so some features flip off for 30 minutes.',
      'Nothing, because we run the flag service active-active in three regions with consensus replication.',
      'Requests that need a flag fail fast until the service returns, which protects us from stale config.',
    ],
    answer: 0,
    hints: ['What did the SDK keep, and where?'],
    explanation: 'The senior answer knows exactly what still works and what does not: evaluation is unaffected, cold starts use the persisted snapshot, and the real loss is the ability to change flags (including the kill switch), which is worth an alert. Falling back to defaults flips features silently; failing requests turns a control-plane outage into a data-plane outage; multi-region consensus is over-engineering for a service the data path does not call.',
    skills: ['reliability', 'senior-signals'],
  }),
  flashcard({
    slug: 'card-coalescing',
    front: 'What is in-flight request coalescing, and why does a config SDK need it?',
    back: 'Concurrent callers that ask for the same refresh share **one** in-flight promise instead of each sending a request. Stream reconnects, poll timers, and manual refreshes often fire together; without coalescing, 300 instances can stampede the service.',
    explanation: 'Clear the shared promise when it settles, success or failure, or the SDK stops refreshing after its first error.'
  }),
  stepsEx({
    slug: 'worked-flags-deep-dive',
    title: 'Deep dive: offline mobile clients',
    prompt: 'Interviewer: "Mobile clients can be offline for days. What do they evaluate?" Predict each move.',
    steps: [
      { text: 'A phone opens the app after 5 days offline. Its cached snapshot is version 812; the server is at 900, and version 870 flipped a kill switch on a broken payment screen.',
        question: 'What should the app do before rendering the payment screen?',
        options: ['Use the cached snapshot, refresh in the background, and treat kill switches older than a max age as on', 'Block the whole app until it fetches the latest snapshot', 'Ignore the age and use version 812 as is'], answer: 0 },
      { text: 'Mobile snapshots carry a `fetchedAt`. Ordinary flags evaluate from cache (the app must work offline). Flags tagged `kill-switch` have a **max age**: older than, say, 24 hours, they fall back to their safe value (feature off) until a refresh succeeds.',
        question: 'Why not apply the 88 missed deltas one by one?',
        options: ['A full snapshot is smaller and simpler after a long gap', 'Deltas expire after a day, so the server has nothing older to send', 'Mobile apps cannot parse deltas'], answer: 0 },
      { text: 'After a long gap, the server returns a full snapshot filtered to client-visible flags (server-only rules and segments never ship to devices). It is signed, so a tampered cache cannot enable paid features.',
        question: 'What must never be shipped to the mobile snapshot?',
        options: ['Server-only targeting rules and internal segments', 'Flag keys', 'The snapshot version'], answer: 0 },
      { text: 'So: offline works, kill switches fail safe after a bound, and secrets stay on the server. Old app versions are the other half of mobile flags: a flag whose code path is gone from new builds must stay defined until the last old build is retired (course 56 owns minimum-supported-version policy).' },
    ],
    hints: ['Separate ordinary flags from kill switches.'],
    explanation: 'Mobile turns "propagation in seconds" into "propagation in days" for some clients. The senior move is a different rule for safety-critical flags (max age, then safe value) and a filtered, signed snapshot for devices.',
    skills: ['caching', 'reliability'],
  }),
  codeEx({
    slug: 'config-client',
    title: 'A config client with last-known-good and coalescing',
    prompt: 'Export `createConfigClient(fetchFn, initial)`. `initial` is the persisted last-known-good snapshot `{ version, flags }`. `fetchFn(version)` returns a promise of `{ status: 304 }` or `{ status: 200, snapshot }`, or rejects. Return `{ refresh(), get(key), version(), stats() }`:\n\n' +
      '- `refresh()` calls `fetchFn` with the current version. If a refresh is already in flight, return **the same promise** without calling `fetchFn` again. A 200 with a higher version replaces the snapshot and resolves `{ ok: true, changed: true }`; a 304 or an older snapshot resolves `{ ok: true, changed: false }`; a rejection keeps the current snapshot and resolves (does not reject) `{ ok: false, error: err.message }`. Clear the in-flight promise when it settles.\n' +
      '- `get(key)` returns the flag from the current snapshot or `null`.\n' +
      '- `stats()` returns `{ fetches, errors, version }`.',
    starter: S('createConfigClient(fetchFn, initial)'),
    solution: SOL_CLIENT,
    tests: [
      t('conditional fetch: 304 keeps, 200 replaces', `${has('createConfigClient')}
        const seen = [];
        const replies = [{ status: 304 }, { status: 200, snapshot: { version: 42, flags: { a: { on: false } } } }];
        const c = mod.createConfigClient(async (v) => { seen.push(v); return replies.shift(); }, { version: 41, flags: { a: { on: true } } });
        assert.deepStrictEqual(await c.refresh(), { ok: true, changed: false });
        assert.deepStrictEqual(c.get('a'), { on: true });
        assert.deepStrictEqual(await c.refresh(), { ok: true, changed: true });
        assert.deepStrictEqual(c.get('a'), { on: false });
        assert.equal(c.get('missing'), null);
        assert.deepStrictEqual(seen, [41, 41]);
        assert.deepStrictEqual(c.stats(), { fetches: 2, errors: 0, version: 42 });`),
      t('errors keep the last-known-good snapshot', `${has('createConfigClient')}
        let fail = true;
        const c = mod.createConfigClient(async () => { if (fail) throw new Error('503 from flag service'); return { status: 200, snapshot: { version: 6, flags: { k: 2 } } }; }, { version: 5, flags: { k: 1 } });
        assert.deepStrictEqual(await c.refresh(), { ok: false, error: '503 from flag service' });
        assert.equal(c.get('k'), 1, 'still serving the persisted snapshot');
        fail = false;
        assert.deepStrictEqual(await c.refresh(), { ok: true, changed: true }, 'a failed refresh must not block the next one');
        assert.deepStrictEqual(c.stats(), { fetches: 2, errors: 1, version: 6 });`),
      t('concurrent refreshes share one fetch', `${has('createConfigClient')}
        let calls = 0; let release;
        const c = mod.createConfigClient(() => { calls++; return new Promise((r) => { release = () => r({ status: 200, snapshot: { version: 9, flags: { x: 'on' } } }); }); }, { version: 8, flags: { x: 'off' } });
        const p1 = c.refresh(); const p2 = c.refresh(); const p3 = c.refresh();
        assert.equal(calls, 1, 'one fetch for three callers');
        assert.equal(p1, p2, 'the same promise');
        release();
        assert.deepStrictEqual(await Promise.all([p1, p2, p3]), [{ ok: true, changed: true }, { ok: true, changed: true }, { ok: true, changed: true }]);
        assert.equal(c.version(), 9);`),
      t('an older snapshot never replaces a newer one', `${has('createConfigClient')}
        const c = mod.createConfigClient(async () => ({ status: 200, snapshot: { version: 3, flags: { k: 'old' } } }), { version: 4, flags: { k: 'new' } });
        assert.deepStrictEqual(await c.refresh(), { ok: true, changed: false });
        assert.equal(c.get('k'), 'new');
        assert.deepStrictEqual(c.stats(), { fetches: 1, errors: 0, version: 4 });`),
    ],
    hints: ['Keep `inFlight` in the closure; return it if set.', 'Use `.finally` to clear it so errors do not wedge the client.', 'Catch inside the refresh so the promise resolves with `{ ok: false }`.'],
    explanation: 'Three small rules make the SDK safe: conditional fetches make polling cheap, keeping the last-known-good on error means an outage never changes evaluation, and coalescing turns a reconnect storm into one request per instance. The older-snapshot guard matters when a CDN edge serves a stale copy after a newer stream delta.',
    skills: ['async-control-flow', 'caching'],
    tier: 'core',
  }),
  fnEx({
    slug: 'propagation-time',
    title: 'The propagation budget',
    prompt: "Export `propagationTime(path, targetMs)`. Each hop is `{ name, kind, ... }`: `'fixed'` adds `ms` to both best and worst case; `'poll'` adds 0 best and `everyMs` worst; `'batch'` adds 0 best and `windowMs` worst. Return `{ bestMs, worstMs, meetsTarget, slowestHop }`: `meetsTarget` is `worstMs <= targetMs`; `slowestHop` is the name of the hop with the largest worst-case contribution (first one wins ties).",
    fn: 'propagationTime',
    cases: cases(propRef, [
      [[{ name: 'commit', kind: 'fixed', ms: 50 }, { name: 'change-feed', kind: 'batch', windowMs: 200 }, { name: 'sse-push', kind: 'fixed', ms: 400 }, { name: 'sdk-apply', kind: 'fixed', ms: 10 }], 5000],
      [[{ name: 'commit', kind: 'fixed', ms: 50 }, { name: 'cdn-purge', kind: 'fixed', ms: 1500 }, { name: 'sdk-poll', kind: 'poll', everyMs: 30000 }], 5000],
      [[{ name: 'a', kind: 'fixed', ms: 100 }, { name: 'b', kind: 'poll', everyMs: 100 }], 150],
      [[{ name: 'a', kind: 'fixed', ms: 100 }, { name: 'b', kind: 'poll', everyMs: 50 }], 150],
    ]),
    starter: S('propagationTime(path, targetMs)'),
    solution: SOL_PROP,
    hints: ['Sum best and worst separately; track the hop with the largest worst-case value.'],
    explanation: 'The streaming path has a worst case under a second; the CDN-plus-polling path has a best case of 1.5 s and a worst case of 31.5 s, dominated by the poll interval. The target is a promise about the worst case, so the budget tells you exactly which hop to change.',
    skills: ['reliability'],
  }),
  fnEx({
    slug: 'exposure-log',
    title: 'Exposure logging at 1M evaluations per second',
    prompt: "Export `exposureLog(evals, windowMs)`. `evals` are `{ t, user, flag, variant }` in time order. Log an exposure (a copy with those four fields) when no exposure with the same `user + '|' + flag + '|' + variant` key was logged in the last `windowMs` (log again once `t - lastLogged >= windowMs`). A different variant is a different key, so a variant change logs immediately. Return `{ logged, suppressed }`.",
    fn: 'exposureLog',
    cases: cases(exposureRef, [
      [[{ t: 0, user: 'u1', flag: 'checkout', variant: 'B' }, { t: 10, user: 'u1', flag: 'checkout', variant: 'B' }, { t: 20, user: 'u2', flag: 'checkout', variant: 'A' }, { t: 30, user: 'u1', flag: 'checkout', variant: 'A' }, { t: 3600, user: 'u1', flag: 'checkout', variant: 'B' }, { t: 3610, user: 'u1', flag: 'checkout', variant: 'B' }], 3600],
      [[{ t: 5, user: 'u', flag: 'f', variant: 'on' }, { t: 6, user: 'u', flag: 'g', variant: 'on' }, { t: 7, user: 'u', flag: 'f', variant: 'on' }], 100],
    ]),
    starter: S('exposureLog(evals, windowMs)'),
    solution: SOL_EXPOSURE,
    hints: ['A Map from key to the time it was last logged.'],
    explanation: 'Experiments need the first exposure per user and variant, not every evaluation. With a one-hour window, a user who evaluates a flag on every request produces one exposure row per hour instead of thousands, and a variant change (A to B) is recorded immediately because it is a new key.',
    skills: ['data-transformation'],
  }),
  outputEx({
    slug: 'output-budget',
    title: 'Which hop dominates?',
    prompt: 'Predict exactly what is printed.',
    code: code`
      const hops = [
        { name: 'commit', lo: 50, hi: 50 },
        { name: 'feed', lo: 0, hi: 200 },
        { name: 'push', lo: 300, hi: 400 },
        { name: 'poll-fallback', lo: 0, hi: 30000 },
      ];
      for (const path of [hops.slice(0, 3), [hops[0], hops[1], hops[3]]]) {
        const best = path.reduce((s, h) => s + h.lo, 0);
        const worst = path.reduce((s, h) => s + h.hi, 0);
        console.log(path.map((h) => h.name).join(' > ') + ': ' + best + '-' + worst + ' ms, ok=' + (worst <= 5000));
      }
    `,
    hints: ['A polling hop costs up to its whole interval.'],
    explanation: 'The streaming path is 350-650 ms; swapping the push for the 30 s poll fallback makes the worst case 30,250 ms. A kill-switch promise must state which path it covers, and pollers need either a short interval or an alert.'
  }),
  parsonsEx({
    slug: 'parsons-coalesce',
    title: 'Coalesce concurrent refreshes',
    prompt: 'Arrange the lines into `coalesced(fetchOnce)`, which returns a `refresh` function whose concurrent callers share one in-flight fetch.',
    lines: [
      'function coalesced(fetchOnce) {',
      '  let inFlight = null;',
      '  return function refresh() {',
      '    if (inFlight) return inFlight;',
      '    inFlight = fetchOnce().finally(() => {',
      '      inFlight = null;',
      '    });',
      '    return inFlight;',
      '  };',
      '}',
    ],
    distractors: ['    inFlight = fetchOnce().then(() => {'],
    hints: ['The shared promise must be cleared on success and on failure.'],
    explanation: 'Return the running promise if there is one, otherwise start a fetch and clear the slot when it settles. The distractor uses `.then`, which never clears `inFlight` after a rejection, so the client returns the same failed promise forever.',
    skills: ['async-control-flow'],
  }),
  retrieve('system-design-fundamentals/scaling-reads/cache-tiers-and-cdn', quiz({
    slug: 'retrieve-flags-cdn',
    title: 'Where should 300 SDKs fetch snapshots?',
    tier: 'core',
    prompt: 'After a deploy, 300 SDK instances boot within a minute and each needs the 3 MB flag snapshot. Where should they fetch it from?',
    options: [
      'Directly from the flag service\'s database with a read query per instance, so every SDK gets the freshest rows',
      'A versioned snapshot file on a CDN or object storage, keyed by version, then deltas from the stream',
      'From a neighbouring SDK instance over a peer-to-peer gossip protocol that the team would build',
      'The flag service renders it per request, and an in-process cache per instance absorbs repeats',
    ],
    answer: 1,
    hints: ['The same bytes go to every reader: which tier is built for that?'],
    explanation: 'Every SDK needs the same bytes, which is what a CDN or object store is for: a snapshot keyed by version is cacheable forever, and the stream carries the small deltas after it. Querying the database per instance puts a boot storm on the control plane; per-request rendering does the same work 300 times; peer gossip is a lot of machinery for a problem a CDN solves.',
    skills: ['caching'],
  })),
  retrieve('design-follow-ups/operability/slis-from-journeys', stepsEx({
    slug: 'followups-flags',
    title: 'Three follow-ups: operability, scale, correctness',
    prompt: 'Three follow-ups in the course 61 structures. Predict the strong first move for each.',
    steps: [
      { text: '**Follow-up 1, operability.** "You flipped the kill switch. How do you *know* it reached every service within 5 seconds?"',
        question: 'What is the evidence?',
        options: ['SDKs report the snapshot version they hold; alert when any lags', 'The publish API returned 200, so the change was saved and is on its way to every SDK', 'Watch CPU on the flag service'], answer: 0 },
      { text: 'Only the SDKs know what they evaluate. Each one reports its current version in a heartbeat; the SLI is "share of instances on the latest version within 5 s of publish", and a straggler list names the hosts. **Follow-up 2, scale.** "We grow from 300 to 30,000 SDK instances (every pod of every service). What changes?"',
        question: 'What saturates first?',
        options: ['Stream connections and boot-time snapshot fetches on the control plane', 'The flags table, which needs sharding', 'Evaluation latency inside each SDK'], answer: 0 },
      { text: 'Evaluation stays local, so request latency does not move. What grows is fan-out: 30,000 streaming connections and boot storms. Put relays (or a per-node sidecar) between the service and the pods, serve snapshots from the CDN, and add jitter to reconnects. **Follow-up 3, correctness.** "An experiment shows users who saw *both* variants. What went wrong?"',
        question: 'Where do you look first?',
        options: ['Whether web and backend bucket on the same stable id and version', 'Whether the experiment ran long enough to reach statistical significance for the primary metric', 'Whether the CDN is caching'], answer: 0 },
      { text: 'Mixed exposures mean two evaluators disagreed: one bucketed on a session id and the other on the user id, or one held an older snapshot. Bucketing must be a stable hash of the same id on every side, and exposure logs should carry the snapshot version so you can prove which one was used.' },
    ],
    hints: ['Measure at the edge that matters, name the fan-out, and check what both sides hash.'],
    explanation: 'Operability answers come from the user journey (did the kill switch take effect?), scale answers name the first thing to saturate, and correctness answers start from the invariant (one user, one variant). The [mock interview](/mock) injects follow-ups like these mid-answer.',
    skills: ['system-design', 'senior-signals'],
  })),
  matchEx({
    slug: 'match-flags-gauntlet',
    title: 'Gauntlet: first move',
    prompt: 'Match each follow-up with the first move of a good answer.',
    pairs: [
      ['"A bad flag change took down checkout"', 'Staged rollout of the change with auto-revert'],
      ['"Mobile clients are offline for days"', 'Max age on kill switches, then safe value'],
      ['"Log exposures at 1M evals/s"', 'First exposure per user and variant per window'],
      ['"The flag service is down"', 'Evaluate from persisted snapshots'],
      ['"Frontend and backend disagree"', 'Same snapshot version and bucketing key'],
    ],
    hints: ['Most answers keep evaluation local and make the change path safer.'],
    explanation: 'Each first move keeps the core properties (local evaluation, versioned config) and adds one control where the follow-up attacks.'
  }),
  quiz({
    slug: 'quiz-same-variant',
    title: 'Same variant everywhere',
    prompt: 'A user sees variant B of the new checkout in the web app but the backend treats them as variant A. What is the design fix?',
    options: [
      'Both sides evaluate one snapshot version with the same hash of a stable user id',
      'The backend calls the web app to ask which variant it showed',
      'Pick the variant randomly on each request and log it',
      'Store each user\'s variant in a cookie set by the backend on every response',
    ],
    answer: 0,
    hints: ['Deterministic inputs give deterministic outputs.'],
    explanation: 'Consistency comes from determinism: same rules (snapshot version), same function (course 45\'s bucketing), same key (a stable user id, not a session id). Mismatches usually mean one side is on an older version or buckets on a different id.'
  }),
  writtenEx({
    slug: 'written-flags-exposure',
    title: 'Gauntlet: experiment exposures',
    difficulty: 2,
    prompt: 'Interviewer: **"Data science wants exposure logs for every experiment: which user saw which variant. We do 1M evaluations per second. How do you capture that without melting the pipeline?"** (6 to 10 sentences.)',
    starter: 'What to log:\n\nHow much:\n\nWhere it goes:\n\nCorrectness caveats:\n',
    solution:
      'An experiment needs the first time each user was exposed to a variant, not every evaluation, so the SDK logs an exposure only for flags marked as experiments, and only the first time per (user, flag, variant) within a window such as an hour, plus immediately when the variant changes. Logging every evaluation would be 86 billion rows a day; with dedupe it is roughly the number of active users times running experiments per hour, a few million rows. The SDK keeps the dedupe set in a bounded LRU per instance and ships exposures in batches to the analytics log asynchronously, never on the request path, dropping (and counting drops) if the buffer fills. Each exposure carries the snapshot version and rule id, so analysts can tell which targeting version produced it. Caveats: per-instance dedupe means a user hitting several instances is logged a few times, which analytics dedupes by key; and exposure should be logged where the variant is actually shown, not where it is evaluated speculatively.',
    rubric: rubric([
      ['mid-first-exposure', 'Mid bar: Logs the first exposure per user, flag and variant per window, not every evaluation.'],
      ['mid-async', 'Mid bar: Ships exposures asynchronously in batches, off the request path.'],
      ['mid-size', 'Mid bar: Estimates the volume with and without dedupe.'],
      ['senior-version', 'Senior bar: Records the snapshot version or rule id with each exposure for analysis.'],
      ['senior-caveats', 'Senior bar: Names the caveats (per-instance dedupe, speculative evaluation) and how analytics handles them.'],
    ]),
    hints: ['What does an experiment analysis actually need?'],
    explanation: 'The question checks whether you translate a data requirement into the minimum event that satisfies it, then size and ship it safely. Recording the config version is the detail that makes the analysis trustworthy.' + BAR + REVEAL_DEEP,
    skills: ['observability', 'data-transformation'],
    reviewOf: ref(M, 'flags-deep-dive', 'written-flags-bad-change'),
  }),
  writtenEx({
    slug: 'written-flags-bad-change',
    title: 'Senior follow-up: the flag change that took down checkout',
    prompt: 'Interviewer: **"Last month someone flipped a targeting rule that sent 100% of traffic to an unfinished checkout path, and checkout was down for 20 minutes. Make that much less likely without slowing down the 50 changes a day or the kill switch."** (8 to 12 sentences.)',
    starter: 'What went wrong in the system (not the person):\n\nGuardrails before publish:\n\nGuardrails after publish:\n\nWhat stays fast:\n\nHow we would know it worked:\n',
    solution:
      'What went wrong: a rule change could reach 100% of traffic instantly with no review, no staged rollout, and no automatic signal tying checkout errors to the flag change, so detection and rollback took 20 minutes.\n' +
      'Before publish: flags get a risk tag (critical for checkout, auth and billing paths); changes to critical flags need a second reviewer and show a diff plus an estimated exposure ("this rule matches 100% of users"), and a change that increases exposure on a critical flag from under 10% to 100% in one step is rejected in favor of a ramp.\n' +
      'After publish: changes to critical flags roll out progressively (1%, 10%, 50%, 100% over minutes) using the existing percentage bucketing, and each step is gated on guardrail metrics tagged by flag version (checkout error rate and latency); a guardrail breach auto-reverts to the previous version and pages the owner. Because every evaluation carries the snapshot version, the error dashboard can show "errors started at version 812", which is what cuts the 20 minutes.\n' +
      'What stays fast: non-critical flags (most of the 50 changes) publish as today, and kill switches are a separate change type that only turns things off, so they skip review and ramping by design.\n' +
      'Measurement: track time-to-detect and time-to-revert for flag-caused incidents, the share of critical changes that went through a ramp, and reviewer latency, and revisit the rules if the review queue slows teams down.',
    rubric: rubric([
      ['mid-blameless', 'Mid bar: Frames the cause as missing system guardrails, not a careless person.'],
      ['mid-review-critical', 'Mid bar: Adds review only for flags tagged as critical, with a clear exposure diff.'],
      ['mid-ramp', 'Mid bar: Rolls risky changes out progressively instead of 0 to 100% at once.'],
      ['senior-auto-revert', 'Senior bar: Gates ramp steps on guardrail metrics with automatic revert, attributing errors to a config version.'],
      ['senior-kill-switch-exempt', 'Senior bar: Keeps kill switches (turn-off-only changes) exempt so safety controls stay fast.'],
      ['senior-measure', 'Senior bar: Defines how to measure success (time to detect and revert, reviewer latency).'],
    ]),
    hints: ['Separate risky changes from routine ones and from kill switches.', 'What would have cut the 20 minutes?'],
    explanation: 'This question tests judgment about process cost: blanket approvals would slow everything, including the kill switch. Senior answers target risk (tags), shrink blast radius (ramps), automate detection (version-attributed guardrails), and say how they would know the change helped. Canary mechanics themselves are course 45; this is the policy around them.' + BAR,
    skills: ['senior-signals', 'deployment'],
  }),
  writtenEx({
    slug: 'explain-flags-guardrails',
    title: 'Explain it back: guarded flag changes',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why are flag changes versioned and audited with guardrails, and which guardrail would you put on a flag tagged critical?',
    solution: 'A bad flag flip is a production incident, so every change gets a version, an audit row with who and why, and a one-click revert. For a flag tagged critical I would cap the first step at a small percentage and auto-revert when the guardrail error rate rises, without slowing the kill switch.',
    rubric: rubric([
      ['why', 'Gives the why: a bad flag change is a production incident.'],
      ['versioned-audited', 'Versions and audits every change (who, what, why) with a fast revert.'],
      ['guardrail', 'Names a guardrail for risky flags (percentage cap, approval or auto-revert on metrics) that does not block the kill switch.'],
    ]),
    hints: ['What makes a change reversible and explainable, and what limits its blast radius?'],
    explanation: 'Approving every change slows the kill switch itself, which is the opposite of safety. Guardrails belong on risky targeting changes, and the audit trail is what lets the incident review say who changed what.',
    skills: ['reliability'],
  }),
]), ['retrieve-flags-cdn', 'quiz-flags-down-senior', 'worked-flags-deep-dive', 'config-client', 'propagation-time', 'exposure-log', 'output-budget', 'parsons-coalesce', 'match-flags-gauntlet', 'followups-flags', 'quiz-same-variant', 'written-flags-exposure', 'written-flags-bad-change', 'explain-flags-guardrails', 'card-coalescing']);

export default module_(M, 'Case 3: Feature-Flag Service', [flagsAnswer, flagsDeepDive]);
