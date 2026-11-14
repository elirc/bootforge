import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, spotEx, fillEx, matchEx, stepsEx, estimateEx, retrieve, code } from '../_lib.mjs';
import { diagramEx } from '../_diagram.mjs';
import { t, has, ref, S, rubric, BAR, load, cases, workTheCase, arrange, clarifySteps, withFrozen } from './_mock.mjs';

const M = 'approvals';
const H = 3600000;

// ---------- solutions (also build-time references) ----------

const ROUTE_FN = code`
  function route(definition, request) {
    const steps = [];
    const errors = [];
    for (const s of definition.steps) {
      const w = s.when ?? {};
      if (w.minAmount !== undefined && request.amount < w.minAmount) continue;
      if (w.maxAmount !== undefined && request.amount >= w.maxAmount) continue;
      if (w.categories !== undefined && !w.categories.includes(request.category)) continue;
      const approvers = s.approvers.filter((a) => a !== request.requester);
      if (approvers.length === 0) errors.push('no-approvers: ' + s.id);
      steps.push({ id: s.id, mode: s.mode, approvers });
    }
    return { version: definition.version, steps, errors };
  }
`;
const SOL_ROUTE = 'export ' + ROUTE_FN;
const routeRef = load(SOL_ROUTE, 'route');

const SOL_ADVANCE = code`
  export function advance(instance, event) {
    const same = (result) => ({ instance, result });
    if (instance.status !== 'pending') return same('closed');
    if (event.expectedVersion !== instance.version) return same('stale');
    const step = instance.steps[instance.current];
    if (event.stepId !== step.id) return same('wrong-step');
    if (!step.approvers.includes(event.actor)) return same('not-allowed');
    if (step.approvedBy.includes(event.actor)) return same('duplicate');
    const version = instance.version + 1;
    if (event.type === 'reject') return { instance: { ...instance, version, status: 'rejected' }, result: 'rejected' };
    const approvedBy = [...step.approvedBy, event.actor];
    const steps = instance.steps.map((s, i) => (i === instance.current ? { ...s, approvedBy } : s));
    const done = step.mode === 'any' || step.approvers.every((a) => approvedBy.includes(a));
    if (!done) return { instance: { ...instance, version, steps }, result: 'recorded' };
    const current = instance.current + 1;
    if (current === steps.length) return { instance: { ...instance, version, steps, current, status: 'approved' }, result: 'approved' };
    return { instance: { ...instance, version, steps, current }, result: 'step-complete' };
  }
`;
const advanceRef = load(SOL_ADVANCE, 'advance');

const DELEGATE_FN = code`
  function resolveDelegate(user, delegations, now) {
    const chain = [user];
    const seen = new Set([user]);
    let cur = user;
    for (;;) {
      const active = delegations
        .filter((d) => d.from === cur && d.start <= now && now < d.end)
        .sort((a, b) => b.start - a.start || (a.to < b.to ? -1 : a.to > b.to ? 1 : 0));
      if (!active.length) return { approver: cur, chain, cycle: false };
      const next = active[0].to;
      if (seen.has(next)) return { approver: null, chain, cycle: true };
      seen.add(next);
      chain.push(next);
      cur = next;
    }
  }
`;
const SOL_DELEGATE = 'export ' + DELEGATE_FN;
const delegateRef = load(SOL_DELEGATE, 'resolveDelegate');

const SOL_RUN = ROUTE_FN + '\n' + DELEGATE_FN + '\n' + code`
  export function runApprovals(definitions, delegations, events) {
    const out = {};
    const live = {};
    for (const e of events) {
      if (e.type === 'submit') {
        if (out[e.requestId]) continue;
        const r = route(definitions[e.definitionVersion], e);
        const steps = r.steps.map((s) => ({ ...s, approvedBy: [] }));
        const status = r.errors.length ? 'invalid' : steps.length ? 'pending' : 'approved';
        live[e.requestId] = { steps, current: 0 };
        out[e.requestId] = { status, definitionVersion: e.definitionVersion, step: status === 'pending' ? steps[0].id : null, decisions: [], ignored: 0 };
        continue;
      }
      const res = out[e.requestId];
      if (!res) continue;
      if (res.status !== 'pending') { res.ignored++; continue; }
      const inst = live[e.requestId];
      const step = inst.steps[inst.current];
      const who = step.approvers.includes(e.actor)
        ? e.actor
        : step.approvers.find((a) => resolveDelegate(a, delegations, e.at).approver === e.actor);
      if (!who || step.approvedBy.includes(who)) { res.ignored++; continue; }
      step.approvedBy.push(who);
      res.decisions.push({ step: step.id, approver: who, actor: e.actor, decision: e.decision });
      if (e.decision === 'reject') { res.status = 'rejected'; res.step = null; continue; }
      const done = step.mode === 'any' || step.approvers.every((a) => step.approvedBy.includes(a));
      if (!done) continue;
      inst.current++;
      if (inst.current === inst.steps.length) { res.status = 'approved'; res.step = null; }
      else res.step = inst.steps[inst.current].id;
    }
    return out;
  }
`;
const runRef = load(SOL_RUN, 'runApprovals');

const SOL_REDUCER = code`
  export function approvalReducer(state, event) {
    const keep = { state, effects: [] };
    const s = state;
    switch (event.type) {
      case 'submit':
        if (s.status !== 'draft') return keep;
        return { state: { status: 'pending', step: 0, assignee: event.assignee, escalations: 0 }, effects: ['notify:' + event.assignee, 'start-timers:0'] };
      case 'step-complete':
        if (s.status !== 'pending') return keep;
        if (event.nextAssignee === null) return { state: { ...s, status: 'approved', assignee: null }, effects: ['notify:requester', 'cancel-timers'] };
        return { state: { ...s, step: s.step + 1, assignee: event.nextAssignee, escalations: 0 }, effects: ['notify:' + event.nextAssignee, 'start-timers:' + (s.step + 1)] };
      case 'reject':
        if (s.status !== 'pending') return keep;
        return { state: { ...s, status: 'rejected', assignee: null }, effects: ['notify:requester', 'cancel-timers'] };
      case 'withdraw':
        if (s.status === 'draft') return { state: { ...s, status: 'withdrawn' }, effects: [] };
        if (s.status !== 'pending') return keep;
        return { state: { ...s, status: 'withdrawn', assignee: null }, effects: ['notify:' + s.assignee, 'cancel-timers'] };
      case 'timer':
        if (s.status !== 'pending' || event.step !== s.step) return keep;
        if (event.kind === 'remind') return { state: s, effects: ['remind:' + s.assignee] };
        if (event.kind === 'escalate') return { state: { ...s, assignee: event.to, escalations: s.escalations + 1 }, effects: ['notify:' + event.to] };
        return keep;
      default:
        return keep;
    }
  }
`;
const reducerRef = load(SOL_REDUCER, 'approvalReducer');

const SOL_SLA = code`
  export function slaReport(history, slaHours, now) {
    const H = 3600000;
    const by = {};
    for (const h of history) {
      const r = (by[h.stepId] ??= { count: 0, open: 0, breached: 0, durations: [] });
      r.count++;
      if (h.decidedAt === null) r.open++;
      else r.durations.push(h.decidedAt - h.assignedAt);
      if ((h.decidedAt ?? now) - h.assignedAt > slaHours * H) r.breached++;
    }
    const out = {};
    for (const k of Object.keys(by).sort()) {
      const d = by[k].durations.sort((a, b) => a - b);
      const mid = Math.floor(d.length / 2);
      const median = d.length === 0 ? null : d.length % 2 ? d[mid] : (d[mid - 1] + d[mid]) / 2;
      out[k] = { count: by[k].count, open: by[k].open, breached: by[k].breached, medianHours: median === null ? null : Math.round((median / H) * 10) / 10 };
    }
    return out;
  }
`;
const slaRef = load(SOL_SLA, 'slaReport');

const SOL_DEPART = code`
  export function reassignOnDeparture(instances, departed, managerOf) {
    const updates = [];
    const needsAdmin = [];
    for (const inst of instances) {
      if (inst.status !== 'pending') continue;
      for (let i = inst.current; i < inst.steps.length; i++) {
        const step = inst.steps[i];
        if (!step.approvers.includes(departed)) continue;
        const repl = managerOf[departed] ?? null;
        const usable = repl !== null && repl !== inst.requester && !step.approvers.includes(repl);
        const approvers = step.approvers.flatMap((a) => (a !== departed ? [a] : usable ? [repl] : []));
        if (approvers.length === 0) { if (!needsAdmin.includes(inst.id)) needsAdmin.push(inst.id); }
        else updates.push({ requestId: inst.id, stepId: step.id, approvers });
      }
    }
    return { updates, needsAdmin };
  }
`;
const departRef = load(SOL_DEPART, 'reassignOnDeparture');

const DEF_V1 = { version: 1, steps: [
  { id: 'manager', when: { minAmount: 5000 }, approvers: ['mgr'], mode: 'any' },
  { id: 'finance', when: { minAmount: 5000 }, approvers: ['fin', 'fin-lead'], mode: 'any' },
  { id: 'cfo', when: { minAmount: 50000 }, approvers: ['cfo'], mode: 'any' },
] };
const DEF_V2 = { version: 2, steps: [
  { id: 'manager', when: { minAmount: 5000 }, approvers: ['mgr'], mode: 'any' },
  { id: 'finance', when: { minAmount: 5000 }, approvers: ['fin', 'fin-lead'], mode: 'all' },
  { id: 'cfo', when: { minAmount: 25000 }, approvers: ['cfo'], mode: 'any' },
  { id: 'security', when: { categories: ['software'] }, approvers: ['sec'], mode: 'any' },
] };
const INST = { id: 'R1', version: 3, status: 'pending', current: 0, steps: [
  { id: 'manager', mode: 'any', approvers: ['mgr', 'mgr2'], approvedBy: [] },
  { id: 'finance', mode: 'all', approvers: ['fin', 'fin-lead'], approvedBy: [] },
] };
const ev = (type, stepId, actor, expectedVersion) => ({ type, stepId, actor, expectedVersion });

// ---------- Lesson A ----------

const REVEAL_ANSWER = `

**After your attempt: what this answer had to cover**

#### Hidden requirements

- Rules change while requests are in flight; **in-flight requests keep the rule version they started with**.
- Steps can be **all-of** (both finance approvers) or **any-of** (any one manager); delegation when someone is out of office.
- **Exactly one decision per step** despite duplicate clicks from email and Slack.
- Escalation timers must survive deploys.

#### The answer in outline

\`workflow_definitions\` are versioned and immutable once published. Submitting a request **routes** it against the current version and stores the resulting steps on the request instance (pinning). The instance is a state machine in the database with an **optimistic \`version\` column**: every decision is \`UPDATE ... WHERE id = ? AND version = ?\`. Email and Slack carry single-use signed action tokens. Reminders and escalations are rows in a durable timer table (course 57) that emit events; every transition writes an audit event in the same transaction.

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "store the rules in a table" | versioned, immutable definitions; each request pinned to the version it started with |
| "approvers click approve" | single-use action tokens plus an optimistic version check, so duplicates are no-ops |
| "set a 48h timer" | durable timer rows that survive deploys, and transitions that ignore stale timers |
| "log decisions" | an audit event in the same transaction as each transition, including delegation chains |

#### Common mistakes

- Re-evaluating open requests against edited rules, so a request's approvers change under it.
- \`setTimeout\` or in-memory schedulers for 48-hour escalations.
- Letting a delegate approve without recording on whose behalf.
- Allowing the requester to approve their own request because they are also a manager.
`;

const REVEAL_DEEP = `

**After your attempt: what this answer had to cover**

#### Mid vs senior

| a mid answer says | a senior answer adds |
|---|---|
| "cancel the timer when the step completes" | timers carry their step; stale firings are ignored, because cancellation can race |
| "apply the new rules to open requests" | open requests stay pinned; migration is explicit, previewed and audited |
| "reassign when someone leaves" | reassign to the manager, but never to the requester; empty steps go to an admin |
| "approve all" | per-item checks and results, partial success, one audit event per item |

#### Common mistakes

- Sending notifications directly from the reducer instead of emitting effects to an outbox.
- SLA reports that ignore still-open requests, which are exactly the worst breaches.
- Reassigning a departed approver's step to their manager when the manager is the requester.
- "Approve all" implemented as one transaction that fails entirely on one stale item.
`;

const approvalsAnswer = arrange(lesson('approvals-answer', 'Approvals engine: the 45-minute answer', `
## The prompt

**Interviewer:** "Design the approvals feature for a spend-management product: admins configure rules ('purchases over $5k need manager then finance; over $50k also the CFO'), approvers act from web, email, or Slack, requests escalate if nobody responds in 48 hours, and every decision is auditable."

**What you already know:** course 57 built durable timers and workflow replay (\`createTimerStore\`, \`runWorkflow\`): this case **uses** a durable timer service for reminders and escalations and does not rebuild it. Case 5 of this course is where the decisions' audit events go.

**Recap.** A lost update is stopped by a version precondition: the write says which version it read, and a stale write is refused ([versions and double submits](/lesson/system-design-crud/concurrency/versions-double-submit)). A link that acts on someone's behalf carries a single-use, expiring, hashed token ([reset tokens](/lesson/auth-flows/account-tokens/reset-tokens)). The first two items retrieve both before the case starts.

### Numbers (the interviewer's answer when you ask about scale)

2k tenants; 300k requests a month, 40% of them in the last 3 days of the month; about 2.2 approval steps per request; approvers act within minutes to days.

${workTheCase('approvals')}
`, [
  quiz({
    slug: 'quiz-approvals-clarify',
    title: 'The clarifying question that changes the design',
    prompt: 'Interviewer: "Questions?" Which question changes the approvals design the most?',
    options: [
      'Do in-flight requests follow old rules or new?',
      'Should the approve button say "Approve" or "Accept"?',
      'Which Slack emoji should mark an approved request?',
      'How many admins does a typical tenant have?',
    ],
    answer: 0,
    hints: ['Which answer forces versioned definitions?'],
    explanation: 'If in-flight requests keep their rules (the usual answer), definitions must be versioned and immutable, and each request is pinned to the version it started with. That single answer shapes the schema and the audit trail.'
  }),
  flashcard({
    slug: 'card-pinned-version',
    front: 'Why is each approval request pinned to a workflow definition version?',
    back: 'So rule edits never change the approvers of a request already in flight, and so an auditor can see **exactly which rules** approved it. New requests use the new version; open ones finish on theirs unless an admin explicitly migrates them.',
    explanation: 'Pinning is the workflow equivalent of an immutable invoice: history stays explainable.',
    skills: ['durable-workflows'],
  }),
  stepsEx({
    slug: 'worked-approvals-answer',
    title: 'Reveal: the model answer, step by step',
    prompt: 'After your own mock answer: walk through the model 45-minute approvals answer and compare it with yours. Predict each move.',
    steps: [
      { text: '**Requirements.** Configurable rules by amount (and category), approvals from web, email and Slack, 48-hour escalation, full audit. Hidden: rule changes mid-flight, all-of and any-of steps, delegation, exactly one decision per step, timers that survive deploys.',
        question: 'Given 300k requests a month, what is the hard part?',
        options: ['Correctness under concurrency and change', 'Raw throughput at the month-end peak, in requests per second', 'Storage volume'], answer: 0 },
      { text: '**Numbers.** 300k a month is about 7 per minute on average; if 40% land in the last 3 days, about 28 per minute. Trivial load for one database, so the design optimizes for correctness and auditability, not scale.',
        question: 'What does submitting a request store besides the request itself?',
        options: ['The routed steps and their definition version', 'Only a pointer to the current rules, read again at each step', 'A copy of every rule in the tenant'], answer: 0 },
      { text: '**Data.** `workflow_definitions` (tenant, version, steps JSON, published_at), `requests` (amount, category, requester, definition_version, status, current_step, version), `step_decisions` (request, step, approver, acting_user, decision, at; unique per request, step, approver), `action_tokens`, `timers`, `audit_events`.',
        question: 'The approver clicks Approve in an email and in Slack one second apart. What prevents two decisions?',
        options: ['Single-use action tokens and an UPDATE guarded by the version column', 'Hoping the clicks are far enough apart', 'A nightly cleanup job'], answer: 0 },
      { text: '**Decisions.** Each click redeems a signed, single-use token, then runs `UPDATE requests SET ... version = version + 1 WHERE id = ? AND version = ?` in the same transaction as the decision row and the audit event. The second click finds the token used or the version moved and gets "already decided".',
        question: 'Nobody acts for 48 hours. Where does the escalation come from?',
        options: ['A durable timer row, fired by a worker', 'A setTimeout in the API process, set when the step starts', 'The approver\'s calendar'], answer: 0 },
      { text: '**Timers.** Entering a step inserts timer rows (remind at 24 h, escalate at 48 h) for that step. A scheduler fires due timers as events; the transition ignores timers for a step the request already left. The timer service itself is course 57\'s mechanism.',
        question: 'The finance approver is on vacation with a delegation to a colleague. Whose name goes in the audit trail?',
        options: ['Both: the delegate who acted, on behalf of the original approver', 'Only the delegate', 'Only the original approver'], answer: 0 },
      { text: '**Wrap-up, senior extension.** Delegation resolves through a chain with a cycle guard (A to B to A goes to an admin queue). Month-end spikes are a queueing and notification problem, not a database one. Explicit, audited migration is offered when an admin really wants open requests on new rules.' },
    ],
    hints: ['Pin the rules, guard the decision, make the timers durable, audit everything.'],
    explanation: 'With low traffic, the answer earns its marks on correctness: pinned versions, optimistic concurrency with single-use tokens, durable timers whose stale firings are harmless, and an audit trail that records who acted on whose behalf.',
    skills: ['system-design', 'durable-workflows'],
  }),
  stepsEx({
    slug: 'clarify-approvals',
    title: 'Clarifying questions',
    prompt: 'You have five minutes for questions. At each step, pick the question you would ask next; the interviewer\'s answer appears only after you choose.',
    steps: clarifySteps('**Interviewer:** "Design an approval-workflow engine for our spend-management SaaS: admins define rules (amount, category, department), requests route to approvers by email and Slack, and anything waiting 48 hours escalates. Questions?"', [
      { options: ['When an admin edits the rules, do in-flight requests follow the old rules or the new ones?', 'Should the button say "Approve" or "Accept"?', 'Which Slack emoji marks an approved request?'], answer: 0,
        ask: 'When an admin edits the rules, do in-flight requests follow the old rules or the new ones?',
        reply: 'The rules they started with. Finance was very clear: a request\'s approvers must not change under it because someone edited a rule.' },
      { options: ['How many admins does a typical tenant have?', 'Does a step always need exactly one approver?', 'Can requesters attach receipts as PDFs and photos, and how large may they be?'], answer: 1,
        ask: 'Does a step always need exactly one approver?',
        reply: 'No. Some steps need both finance approvers (all of them), others any one manager. And people go on holiday, so they can delegate to someone else.' },
      { options: ['Should the approval email be HTML or plain text?', 'Do approvers see the request history on their phones as well as on desktop?', 'What if someone clicks Approve in the email and in Slack at once?'], answer: 2,
        ask: 'What if someone clicks Approve in the email and in Slack at once?',
        reply: 'It happens constantly: people click both, or two managers on an any-of step click within a second. There must be exactly one decision per step.' },
      { options: ['How are 48-hour escalations triggered, and what happens during a deploy?', 'Who picks the colours for the status badges?', 'Do we localise the approval emails for every customer\'s language and region?'], answer: 0,
        ask: 'How are 48-hour escalations triggered, and what happens during a deploy?',
        reply: 'There is no system today. We deploy several times a day, so whatever fires escalations must survive restarts and deploys.' },
    ], '**What you surfaced:** requests are pinned to the rule version they started with, steps are all-of or any-of with delegation, concurrent clicks produce exactly one decision, and timers survive deploys. Each one becomes a version on the request, a step mode, a version-guarded update with single-use tokens, and durable timer rows.'),
    hints: ['Ask about change, step shape, concurrency and time.'],
    explanation: 'Rule edits, step modes, double clicks and deploys each change a table or a mechanism; button labels and emoji do not. The timed [mock interview](/mock) scores which hidden requirements you find on your own.',
    skills: ['system-design', 'requirements'],
  }),
  retrieve('system-design-crud/concurrency/version-preconditions', quiz({
    slug: 'retrieve-approvals-version',
    title: 'Two clicks, one decision',
    tier: 'core',
    prompt: 'Two managers on an any-of step click Approve within the same second, both having loaded version 3 of the request. What makes exactly one of them win?',
    options: [
      'Read the request, check it is still pending in code, then write the decision',
      'UPDATE ... SET version = 4 WHERE id = ? AND version = 3; the loser\'s update matches no row',
      'Disable the Approve button in the UI as soon as one manager clicks it',
      'Process decisions in the order the email provider delivered the clicks',
    ],
    answer: 1,
    hints: ['Which option still works when both requests reach the database at the same moment?'],
    explanation: 'The version precondition turns "check, then write" into one atomic statement: whoever commits first moves the version to 4, and the other UPDATE changes zero rows, so it answers "already decided". A read-then-write check races; UI disabling only covers one channel; delivery order is not commit order.',
    skills: ['concurrency'],
  })),
  retrieve('auth-flows/account-tokens/single-use-hashed-tokens', quiz({
    slug: 'retrieve-approvals-token',
    title: 'The Approve link in the email',
    prompt: 'The approval email contains a one-click "Approve" link that works without logging in. What should the link carry?',
    options: [
      'The request id and the approver\'s user id, in the query string',
      'A random single-use token, stored hashed with its step, action and an expiry',
      'A long-lived session cookie for the approver, set when the email is opened',
      'The approver\'s password reset token, reused so we keep one token table',
    ],
    answer: 1,
    hints: ['Emails are forwarded and links leak into logs: what limits the damage?'],
    explanation: 'A link that acts on someone\'s behalf is a credential: it must be unguessable, bound to one step and one action, expire, and work once, and you store only its hash. Ids in a query string can be forged; a session cookie cannot travel in an email; reusing reset tokens mixes two purposes.',
    skills: ['auth'],
  })),
  estimateEx({
    slug: 'est-approvals-peak',
    title: 'Estimate the month-end peak',
    tier: 'core',
    prompt: 'From the numbers in the lesson: 300k requests a month, 40% of them in the last 3 days. **Estimate the month-end request rate, in requests per minute.**',
    unit: 'requests/min',
    answer: 28,
    chain: '- 40% of 300,000 = 120,000 requests in 3 days\n- 3 days = 3 × 1,440 = 4,320 minutes\n- 120,000 / 4,320 ≈ 28 requests per minute',
    decides: 'One database handles this easily, so the interview time goes to concurrency, rule versions and timers, where the real risk is; say that out loud instead of designing for scale.',
    skills: ['capacity-estimation'],
  }),
  diagramEx({
    slug: 'diagram-approvals',
    title: 'Draw the approvals engine',
    tier: 'core',
    prompt: 'Draw the engine with the parts below (not every part belongs). Approvers act from email or Slack links that reach one action endpoint. Every decision is a version-guarded update in the workflow database. Reminders and escalations are timer rows that a worker fires, so they survive deploys. Deciding never waits on email or Slack: notifications leave through a queue.',
    parts: [['approver', 'client', 'Approver'], ['actions', 'service', 'Action endpoint'], ['engine', 'service', 'Approval engine'], ['wfdb', 'db', 'Requests, steps, versions'],
      ['timers', 'db', 'Timer rows'], ['sweeper', 'worker', 'Timer worker'], ['events', 'queue', 'Notification events'], ['notify', 'worker', 'Notifier'],
      ['email', 'third-party', 'Email provider'], ['slack', 'third-party', 'Slack'], ['memtimer', 'service', 'In-process setTimeout scheduler']],
    constraints: [
      { rule: 'edge', from: 'approver', to: 'actions', label: 'Clicks from email and Slack reach one action endpoint' },
      { rule: 'path', from: 'actions', to: 'wfdb', label: 'Every click becomes a write in the workflow database' },
      { rule: 'edge', from: 'engine', to: 'wfdb', label: 'The engine records decisions with a version guard' },
      { rule: 'edge', from: 'engine', to: 'timers', label: 'Escalations are timer rows' },
      { rule: 'edge', from: 'sweeper', to: 'timers', label: 'A worker fires due timers' },
      { rule: 'absent', node: 'memtimer', label: 'No timer lives only in a process\'s memory' },
      { rule: 'noPath', from: 'engine', to: 'email', mode: 'sync', label: 'Deciding never waits on email' },
      { rule: 'noPath', from: 'engine', to: 'slack', mode: 'sync', label: 'Deciding never waits on Slack' },
      { rule: 'path', from: 'events', to: 'email', label: 'Notifications still reach email' },
      { rule: 'acyclicSync' },
    ],
    reference: { elements: ['approver', 'actions', 'engine', 'wfdb', 'timers', 'sweeper', 'events', 'notify', 'email', 'slack'], flows: [
      ['approver', 'actions', 'sync', 'click with action token'], ['actions', 'engine', 'sync', 'decide(step, version)'],
      ['engine', 'wfdb', 'sync', 'UPDATE ... WHERE version = ?'], ['engine', 'timers', 'sync', 'create remind/escalate rows'],
      ['sweeper', 'timers', 'sync', 'claim due timers'], ['sweeper', 'engine', 'sync', 'fire (checks current state)'],
      ['engine', 'events', 'async', 'outbox: notify'], ['events', 'notify', 'async', 'consume'],
      ['notify', 'email', 'sync', 'send'], ['notify', 'slack', 'sync', 'post']] },
    hints: ['Follow a double click, then a deploy at hour 47 of an escalation.'],
    explanation: 'Both channels funnel into one endpoint and one version-guarded update, which is what makes a double click produce one decision. Timers are rows a worker claims and fires, and the engine checks the current state when one fires, so a stale or duplicate timer does nothing. Notifications leave through a queue, so an email or Slack outage delays messages but never blocks a decision.',
    skills: ['system-design', 'concurrency'],
  }),
  fnEx({
    slug: 'route-request',
    title: 'Route a request through the rules',
    prompt: "Export `route(definition, request)`. `definition` is `{ version, steps }`; each step is `{ id, when, approvers, mode }` where `when` may set `minAmount` (inclusive), `maxAmount` (exclusive) and `categories`. `request` is `{ amount, category, requester }`. A step applies when every condition it sets holds. For applying steps, in order, remove the requester from the approvers (nobody approves their own request); if none remain, add the error `'no-approvers: ' + id`. Return `{ version, steps: [{ id, mode, approvers }], errors }`.",
    fn: 'route',
    cases: cases(routeRef, [
      [DEF_V1, { amount: 30000, category: 'hardware', requester: 'ana' }],
      [DEF_V1, { amount: 80000, category: 'hardware', requester: 'ana' }],
      [DEF_V2, { amount: 30000, category: 'software', requester: 'ana' }],
      [DEF_V2, { amount: 900, category: 'software', requester: 'sec' }],
      [DEF_V1, { amount: 4999, category: 'travel', requester: 'ana' }],
      [DEF_V1, { amount: 60000, category: 'hardware', requester: 'cfo' }],
      [DEF_V1, { amount: 5000, category: 'hardware', requester: 'ana' }],
      [{ version: 3, steps: [{ id: 'small', when: { maxAmount: 1000 }, approvers: ['lead'], mode: 'any' }, { id: 'big', when: { minAmount: 1000 }, approvers: ['dir'], mode: 'any' }] }, { amount: 1000, category: 'office', requester: 'ana' }],
    ]),
    starter: S('route(definition, request)'),
    solution: SOL_ROUTE,
    hints: ['Treat a missing condition as "no constraint".', 'Filter the requester out before checking for an empty approver list.'],
    explanation: 'Routing is a pure function from (definition version, request) to steps, which is what makes pinning possible: compute once at submit time, store the result with the version, and the request\'s path never changes under it. The CFO requesting $60k shows why self-approval must be handled in routing: their own step has nobody left, which must go to an admin, not silently approve.',
    skills: ['data-transformation'],
  }),
  withFrozen(fnEx({
    slug: 'advance-instance',
    title: 'Advance a request on one decision',
    prompt: "Export `advance(instance, event)`. `instance` is `{ id, version, status, current, steps }` with steps `{ id, mode: 'all' | 'any', approvers, approvedBy }`; `event` is `{ type: 'approve' | 'reject', stepId, actor, expectedVersion }`. Check in order and return `{ instance, result }` (the same instance object when nothing changes):\n\n" +
      "1. status not `'pending'`: `'closed'`. 2. `expectedVersion !== version`: `'stale'`. 3. `stepId` is not the current step: `'wrong-step'`. 4. actor not an approver of it: `'not-allowed'`. 5. actor already in `approvedBy`: `'duplicate'`.\n\n" +
      "Otherwise bump `version`. A reject sets status `'rejected'` (result `'rejected'`). An approve adds the actor to the step's `approvedBy` (without mutating the input); the step completes when its mode is `'any'` or every approver has approved. A completed step moves `current` forward: past the last step, status becomes `'approved'` (result `'approved'`), else `'step-complete'`. An incomplete all-of step gives `'recorded'`.",
    fn: 'advance',
    cases: cases(advanceRef, [
      [INST, ev('approve', 'manager', 'mgr', 3)],
      [INST, ev('approve', 'manager', 'mgr', 2)],
      [{ ...INST, current: 1, version: 4 }, ev('approve', 'finance', 'fin', 4)],
      [{ ...INST, current: 1, version: 5, steps: [INST.steps[0], { ...INST.steps[1], approvedBy: ['fin'] }] }, ev('approve', 'finance', 'fin-lead', 5)],
      [{ ...INST, current: 1, version: 5, steps: [INST.steps[0], { ...INST.steps[1], approvedBy: ['fin'] }] }, ev('approve', 'finance', 'fin', 5)],
      [INST, ev('approve', 'finance', 'fin', 3)],
      [INST, ev('approve', 'manager', 'intern', 3)],
      [INST, ev('reject', 'manager', 'mgr2', 3)],
      [{ ...INST, status: 'rejected' }, ev('approve', 'manager', 'mgr', 3)],
      [{ ...INST, status: 'rejected' }, ev('approve', 'manager', 'mgr', 2)],
      [{ ...INST, steps: [{ ...INST.steps[0], approvedBy: ['ex'] }, INST.steps[1]] }, ev('approve', 'manager', 'ex', 3)],
    ]),
    starter: S('advance(instance, event)'),
    solution: SOL_ADVANCE,
    hints: ['Return early for every guard, in the stated order.', 'Copy the steps array with `map`, replacing only the current step.'],
    explanation: 'Every way a decision can be wrong (closed, stale, out of turn, unauthorized, repeated) is rejected before anything changes, and every accepted decision bumps the version, which is exactly what makes the duplicate email-plus-Slack click harmless. The all-of finance step shows the difference between recording a decision and completing a step.',
    skills: ['reducers', 'immutability'],
    reviewOf: ref(M, 'approvals-answer', 'run-approvals'),
    tier: 'core',
  }), 'advance', advanceRef, [
    [INST, ev('approve', 'manager', 'mgr', 3)],
    [INST, ev('reject', 'manager', 'mgr2', 3)],
    [{ ...INST, current: 1, version: 5, steps: [INST.steps[0], { ...INST.steps[1], approvedBy: ['fin'] }] }, ev('approve', 'finance', 'fin-lead', 5)],
  ]),
  fnEx({
    slug: 'resolve-delegate',
    title: 'Resolve delegation with a cycle guard',
    prompt: "Export `resolveDelegate(user, delegations, now)`. Delegations are `{ from, to, start, end }`, active when `start <= now < end`. Starting from `user`, repeatedly follow the active delegation of the current person (if several, the latest `start` wins, then the alphabetically first `to`). Keep a **visited set**: if the next person was already visited, stop. Return `{ approver, chain, cycle }`: `chain` lists everyone visited in order; `approver` is the last person with no active delegation, or `null` when a cycle was found (`cycle: true`, route to an admin).",
    fn: 'resolveDelegate',
    cases: cases(delegateRef, [
      ['fin', [{ from: 'fin', to: 'fin2', start: 0, end: 100 }], 50],
      ['fin', [{ from: 'fin', to: 'fin2', start: 0, end: 100 }], 100],
      ['a', [{ from: 'a', to: 'b', start: 0, end: 100 }, { from: 'b', to: 'c', start: 10, end: 90 }, { from: 'c', to: 'd', start: 200, end: 300 }], 50],
      ['a', [{ from: 'a', to: 'b', start: 0, end: 100 }, { from: 'b', to: 'a', start: 0, end: 100 }], 50],
      ['a', [{ from: 'a', to: 'x', start: 0, end: 100 }, { from: 'a', to: 'y', start: 20, end: 100 }, { from: 'a', to: 'b', start: 20, end: 100 }], 50],
      ['solo', [], 5],
      ['fin', [{ from: 'fin', to: 'fin2', start: 50, end: 100 }], 50],
    ]),
    starter: S('resolveDelegate(user, delegations, now)'),
    solution: SOL_DELEGATE,
    hints: ['Loop until no active delegation exists; check the visited set before moving.', 'Sort candidates by start descending, then by `to`.'],
    explanation: 'Delegation chains happen (a manager delegates to a deputy who is also out) and so do cycles (two people delegate to each other for the same week). The visited set guarantees termination, and a cycle routes to an admin instead of looping or approving by accident. The chain itself goes into the audit event: "approved by c on behalf of a, via b".',
    skills: ['recursion'],
  }),
  outputEx({
    slug: 'output-duplicate-click',
    title: 'Email, Slack, then web',
    prompt: 'Three clicks arrive for the same request. Predict exactly what is printed.',
    code: code`
      let row = { version: 4, status: 'pending' };
      function decide(expectedVersion, via) {
        if (row.version !== expectedVersion) return via + ': stale (now v' + row.version + ')';
        if (row.status !== 'pending') return via + ': already ' + row.status;
        row = { version: row.version + 1, status: 'approved' };
        return via + ': approved (v' + row.version + ')';
      }
      console.log(decide(4, 'email'));
      console.log(decide(4, 'slack'));
      console.log(decide(5, 'web'));
    `,
    hints: ['Each click carries the version it saw when it was rendered.'],
    explanation: 'The email click wins and moves the row to version 5. The Slack button was rendered at version 4, so it is stale. The web page was reloaded after the approval and carries version 5, so it passes the version check but finds the request already approved. Either way there is exactly one decision.',
    skills: ['idempotency'],
  }),
  matchEx({
    slug: 'match-approvals-parts',
    title: 'Approvals components',
    prompt: 'Match each component with the requirement it serves.',
    pairs: [
      ['Versioned, immutable definitions', 'Rule edits do not change open requests'],
      ['Steps stored on the request at submit', 'A request\'s path never shifts'],
      ['Optimistic `version` column', 'One decision despite concurrent clicks'],
      ['Single-use signed action tokens', 'Safe approve links in email and Slack'],
      ['Durable timer rows', 'Escalations that survive deploys'],
      ['Audit event per transition', 'Explain any decision later'],
    ],
    hints: ['Two components are about rule changes.'],
    explanation: 'Each hidden requirement gets one mechanism; the two pinning components together are what make "rules change while requests are in flight" a non-event.',
  }),
  quiz({
    slug: 'quiz-approvals-senior',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "The approver clicks Approve in the email and in Slack a second apart. How do you guarantee exactly one decision?" Which answer is the senior one?',
    options: [
      'Single-use action tokens plus UPDATE ... WHERE version = ?; the loser sees "already decided".',
      'Disable the Approve button right after the first click in each channel, and dedupe again in the UI if two clicks come through.',
      'Take a distributed lock in a ZooKeeper ensemble around every decision, so only one can run at any time.',
      'Route all email and Slack callbacks through one single worker thread, so decisions can never run in parallel.',
    ],
    answer: 0,
    hints: ['Where must the guarantee live: in the browser, in a lock service, or in the write itself?'],
    explanation: 'The senior answer puts the guarantee in the database write (conditional on the version) and makes the links themselves single-use, then reports the outcome honestly. Disabling buttons does nothing across two channels; a distributed lock service is over-engineering for 30 requests a minute; one worker thread becomes a bottleneck and a single point of failure without making the write itself safe.',
    skills: ['idempotency', 'senior-signals'],
  }),
  parsonsEx({
    slug: 'parsons-action-token',
    title: 'Redeem an action token',
    prompt: 'Arrange the lines into `decideViaToken(db, token, decision, now)`: claim the single-use token (getting its request and version back), then record the decision only if the request is still at that version.',
    lines: [
      'function decideViaToken(db, token, decision, now) {',
      "  const t = db.prepare('UPDATE action_tokens SET used_at = ? WHERE token = ? AND used_at IS NULL RETURNING request_id, version').get(now, token);",
      "  if (!t) return 'already-used';",
      "  const upd = db.prepare('UPDATE requests SET status = ?, version = version + 1 WHERE id = ? AND version = ?').run(decision, t.request_id, t.version);",
      "  return upd.changes === 1 ? 'recorded' : 'stale';",
      '}',
    ],
    distractors: ["  const upd = db.prepare('UPDATE requests SET status = ? WHERE id = ?').run(decision, t.request_id);"],
    hints: ['The token claim must come first: it tells you which request and version you may change.'],
    explanation: 'Claiming the token with `used_at IS NULL` makes the link single-use; the guarded UPDATE makes the decision conditional on nothing having changed since the message was sent. In production both statements run in one transaction with the audit insert. The distractor drops the version guard, so a stale link could overwrite a later decision.',
    skills: ['sql-transactions', 'idempotency'],
  }),
  writtenEx({
    slug: 'written-approvals-mock',
    title: 'Mock: the full approvals answer',
    difficulty: 2,
    prompt: 'Interviewer: **"Design the approvals feature for a spend-management product: admins configure rules (purchases over $5k need manager then finance; over $50k also the CFO), approvers act from web, email, or Slack, requests escalate if nobody responds in 48 hours, and every decision is auditable. 2k tenants, 300k requests a month, spiky at month-end."**\n\nWrite your 45-minute answer in 12 to 15 sentences: requirements (stated and hidden), numbers, data model, routing and versioning, how a decision is recorded, timers, delegation, audit, and what you would deep-dive next.',
    starter: 'Requirements:\n\nNumbers:\n\nData model:\n\nRouting and versions:\n\nRecording a decision:\n\nTimers:\n\nDelegation and audit:\n\nNext deep dive:\n',
    solution:
      'Requirements: rule-based routing by amount and category, approvals from three channels, 48-hour escalation, a full audit trail; hidden: rules change while requests are open, steps can be all-of or any-of, delegation, exactly one decision per step, and timers that survive deploys.\n' +
      'Numbers: 300k a month is about 7 per minute, maybe 30 at month-end, so a single relational database is plenty and the design optimizes for correctness.\n' +
      'Data model: workflow_definitions (tenant, version, steps, immutable once published), requests (amount, category, requester, definition_version, status, current_step, version), step_decisions unique on (request, step, approver) with the acting user, action_tokens, timers, and audit_events.\n' +
      'Routing: on submit, the current definition version is evaluated against the request to produce the steps, which are stored on the request with the version; the requester is removed from every step, and an empty step goes to the tenant admin.\n' +
      'Decisions: every channel ends in the same transaction: redeem the single-use signed token (email or Slack), insert the decision, and UPDATE the request WHERE id = ? AND version = ?; if no row matches, the caller gets "already decided". All-of steps complete when every approver has approved; any-of on the first.\n' +
      'Timers: entering a step inserts durable timer rows for a 24-hour reminder and a 48-hour escalation; a scheduler fires them as events (course 57), and a timer for a step the request already left is ignored.\n' +
      'Delegation: an approver\'s active delegation is resolved through a chain with a cycle guard, and the decision records both the delegate and the approver they acted for. Every transition writes an audit event in the same transaction.\n' +
      'Next deep dive: what happens when an admin changes rules mid-flight, and the month-end "approve all" button.',
    rubric: rubric([
      ['mid-hidden', 'Mid bar: Surfaces mid-flight rule changes, all-of/any-of, delegation, exactly-once decisions, and durable timers.'],
      ['mid-pinning', 'Mid bar: Versions definitions and pins each request to the version it was routed with.'],
      ['mid-optimistic', 'Mid bar: Records decisions with a version-guarded update so concurrent clicks yield one decision.'],
      ['mid-timers', 'Mid bar: Uses durable timer rows for reminders and escalation instead of in-memory timers.'],
      ['senior-tokens-audit', 'Senior bar: Uses single-use action tokens and writes audit events (with delegation chains) in the decision transaction.'],
      ['senior-stale-timers', 'Senior bar: Makes stale or duplicate timer firings harmless by checking the step they were created for.'],
      ['senior-edge-routing', 'Senior bar: Handles self-approval and empty steps in routing by sending them to an admin.'],
    ]),
    hints: ['Low traffic: spend the answer on correctness.'],
    explanation: 'A strong answer acknowledges that load is trivial and invests in the four correctness mechanisms: pinned versions, guarded decisions, durable timers, and transactional audit. Senior answers also close the edge cases (stale timers, self-approval, empty steps) that cause real production incidents in approval systems.' + BAR + REVEAL_ANSWER,
    skills: ['system-design', 'durable-workflows'],
  }),
  fnEx({
    slug: 'run-approvals',
    title: 'Challenge: replay an approvals log',
    difficulty: 3,
    prompt: "Export `runApprovals(definitions, delegations, events)`, replaying an event log through the engine. `definitions` maps a version number to a definition (as in `route`); `delegations` are as in `resolveDelegate`. Include your own `route` and `resolveDelegate` logic. Events, in order:\n\n" +
      "- `{ type: 'submit', at, requestId, amount, category, requester, definitionVersion }`: route against **that** version (pinning). Errors give status `'invalid'`; no applying steps give `'approved'`; otherwise `'pending'` at the first step. A repeated submit of the same id is ignored.\n" +
      "- `{ type: 'decide', at, requestId, actor, decision }` (`'approve'` or `'reject'`): if the request is not pending, count it in `ignored`. The actor is credited as themselves if they are an approver of the current step, otherwise on behalf of the **first** approver (in listed order) whose resolved delegate at `at` is the actor. No match, or an approver already credited on this step, counts as `ignored`. A credited decision appends `{ step, approver, actor, decision }`; a reject ends the request as `'rejected'`; approvals complete steps as in `advance` (any-of / all-of), finishing as `'approved'`.\n\n" +
      "Return an object keyed by request id: `{ status, definitionVersion, step, decisions, ignored }`, where `step` is the current step id while pending, else `null`. Decide events for unknown ids are skipped.\n\nThis is a single-threaded replay of a log, not a workflow engine: concurrent clicks are handled by the version guard from `advance`, and timers belong to course 57.",
    fn: 'runApprovals',
    cases: cases(runRef, [
      [{ 1: DEF_V1, 2: DEF_V2 }, [{ from: 'fin', to: 'fin2', start: 100, end: 200 }], [
        { type: 'submit', at: 1, requestId: 'R1', amount: 30000, category: 'hardware', requester: 'ana', definitionVersion: 1 },
        { type: 'submit', at: 2, requestId: 'R2', amount: 30000, category: 'hardware', requester: 'bo', definitionVersion: 2 },
        { type: 'decide', at: 10, requestId: 'R1', actor: 'mgr', decision: 'approve' },
        { type: 'decide', at: 11, requestId: 'R1', actor: 'mgr', decision: 'approve' },
        { type: 'decide', at: 150, requestId: 'R1', actor: 'fin2', decision: 'approve' },
        { type: 'decide', at: 151, requestId: 'R1', actor: 'fin', decision: 'approve' },
        { type: 'decide', at: 20, requestId: 'R2', actor: 'mgr', decision: 'approve' },
        { type: 'decide', at: 21, requestId: 'R2', actor: 'fin', decision: 'approve' },
        { type: 'decide', at: 22, requestId: 'R2', actor: 'fin-lead', decision: 'approve' },
      ]],
      [{ 1: DEF_V1 }, [], [
        { type: 'submit', at: 1, requestId: 'R3', amount: 900, category: 'travel', requester: 'ana', definitionVersion: 1 },
        { type: 'submit', at: 2, requestId: 'R4', amount: 70000, category: 'hardware', requester: 'cfo', definitionVersion: 1 },
        { type: 'submit', at: 3, requestId: 'R5', amount: 6000, category: 'hardware', requester: 'ana', definitionVersion: 1 },
        { type: 'decide', at: 4, requestId: 'R5', actor: 'fin', decision: 'approve' },
        { type: 'decide', at: 5, requestId: 'R5', actor: 'mgr', decision: 'reject' },
        { type: 'decide', at: 6, requestId: 'R5', actor: 'fin', decision: 'approve' },
        { type: 'decide', at: 7, requestId: 'R9', actor: 'mgr', decision: 'approve' },
        { type: 'submit', at: 8, requestId: 'R5', amount: 1, category: 'x', requester: 'ana', definitionVersion: 1 },
      ]],
      [{ 2: DEF_V2 }, [{ from: 'sec', to: 'sec-deputy', start: 0, end: 1000 }, { from: 'sec-deputy', to: 'sec', start: 0, end: 1000 }], [
        { type: 'submit', at: 1, requestId: 'R6', amount: 100, category: 'software', requester: 'ana', definitionVersion: 2 },
        { type: 'decide', at: 2, requestId: 'R6', actor: 'sec-deputy', decision: 'approve' },
        { type: 'decide', at: 3, requestId: 'R6', actor: 'sec', decision: 'approve' },
      ]],
      [{ 1: DEF_V1 }, [], [
        { type: 'submit', at: 1, requestId: 'R7', amount: 5000, category: 'hardware', requester: 'ana', definitionVersion: 1 },
      ]],
    ]),
    starter: S('runApprovals(definitions, delegations, events)'),
    solution: SOL_RUN,
    hints: ['Keep two maps: the public result per request and the live steps with their `approvedBy` lists.', 'Credit lookup: direct approver first, then `step.approvers.find(a => resolveDelegate(a, delegations, e.at).approver === e.actor)`.', 'A reject or the last completed step sets `step` to `null`.'],
    explanation: 'Replaying a log through the engine is how you answer an auditor ("why was R1 approved?") and how you test the whole design at once. R1 and R2 have the same amount but different pinned versions: v1 needs any finance approver, v2 needs both plus the CFO, so R2 is still waiting for the CFO. The delegate fin2 approves on behalf of fin during the delegation window, and fin\'s later click is a duplicate. The delegation cycle in the last case means sec-deputy cannot act for sec, but sec acting directly still works.',
    skills: ['durable-workflows', 'reducers'],
  }),
  writtenEx({
    slug: 'explain-approvals-pinned',
    title: 'Explain it back: pinned rule versions',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why does each request store the routed steps and the definition version it started with, instead of reading the current rules at every step?',
    solution: 'Rules change while requests are in flight, and finance requires that a request\'s approvers never change under it. So routing runs once at submit, and the request keeps its steps and definition version; a later edit applies only to new requests unless an admin runs an explicit, audited migration.',
    rubric: rubric([
      ['why', 'Gives the why: rules change while requests are in flight.'],
      ['pinned', 'Stores the routed steps and definition version on the request at submit.'],
      ['migration', 'Says edits apply to new requests, with an explicit migration as the only way to move old ones.'],
    ]),
    hints: ['What would an approver see if the rules were re-read after an edit?'],
    explanation: 'Reading current rules at each step means an edit silently re-routes requests that are half approved, which is exactly what finance said must not happen. Pinning plus an explicit migration makes the change visible and reviewable.',
    skills: ['architecture-decisions'],
  }),
]), ['retrieve-approvals-version', 'retrieve-approvals-token', 'clarify-approvals', 'est-approvals-peak', 'diagram-approvals', 'route-request', 'advance-instance', 'resolve-delegate', 'output-duplicate-click', 'quiz-approvals-clarify', 'match-approvals-parts', 'quiz-approvals-senior', 'parsons-action-token', 'written-approvals-mock', 'worked-approvals-answer', 'explain-approvals-pinned', 'card-pinned-version', 'run-approvals']);

// ---------- Lesson B ----------

const approvalsDeepDive = arrange(lesson('approvals-deep-dive', 'Approvals engine: deep dive and follow-up gauntlet', `
## After the 45 minutes

If you have not yet run this case timed, do it first in the [mock interview](/mock): this lesson drills the seams that round probes.

The engine is on the board (Lesson A). The interviewer now digs into lifecycle and timers, SLA reporting, and the gauntlet: rules changed mid-flight, an approver who leaves the company, the month-end spike, and an "approve all" button.

**Recap.** A reliable scheduler stores the next run time and survives restarts; in-memory timers vanish on every deploy ([next-run scheduling](/lesson/background-jobs/scheduling/next-run)). The first item retrieves it before the timer deep dive.

### From the answer, worked: a duplicate click

\`\`\`js
advance(instance, { type: 'approve', stepId: 'manager', actor: 'mgr', expectedVersion: 3 });
// -> result 'step-complete', instance.version 4
advance(instance, { type: 'approve', stepId: 'manager', actor: 'mgr', expectedVersion: 3 });
// -> result 'stale' (the instance is at version 4 now)
\`\`\`

The first call (the email click) records the approval, completes the any-of manager step, and bumps the version to 4. The second call (the Slack click, a second later) still carries version 3, the version it saw when the message was rendered, so it is rejected as **stale** without changing anything. The database enforces the same rule with \`WHERE version = 3\`: only one of the two UPDATEs can match.

### Deep dive 1: a lifecycle reducer that emits effects

The request's lifecycle (draft, pending, approved, rejected, withdrawn) is a pure reducer that returns the new state **and a list of effects** (notify someone, start or cancel timers). The effects are written to an outbox in the same transaction and executed afterwards, so a crash never sends a notification for a transition that rolled back. Timer events come from the durable timer service (course 57 owns its storage, firing and replay); the reducer's job is to **ignore stale timers**: a 48-hour escalation created for step 0 that fires after the request moved to step 1 must do nothing.

### Deep dive 2: SLA reporting

"How long do approvals take, and how often do we breach 48 hours?" is a query over step history: per step, count, open, breached (decided late, or still open past the SLA), and median hours.

### Worked example: a stale timer

\`\`\`js
let s = { status: 'pending', step: 0, assignee: 'mgr', escalations: 0 };
s = approvalReducer(s, { type: 'step-complete', nextAssignee: 'fin' }).state; // now step 1
approvalReducer(s, { type: 'timer', kind: 'escalate', step: 0, to: 'vp' });
// -> state unchanged, effects []
\`\`\`

The manager approved, so the request moved to step 1 and a new set of timers was started for finance (\`start-timers:1\`). The step-0 escalation timer was cancelled, but timer services are at-least-once and cancellation can race with firing, so it may still arrive. Because the timer carries the step it was created for, the reducer sees \`step: 0\` does not match \`step: 1\` and does nothing: no one escalates a step that is already done.
`, [
  quiz({
    slug: 'quiz-approvals-rules-senior',
    title: 'Which answer is senior?',
    difficulty: 2,
    prompt: 'Interviewer: "Finance lowers the CFO threshold from $50k to $25k today. What happens to requests already in flight?" Which answer is the senior one?',
    options: [
      'Open requests keep their pinned version; admins may run an explicit, previewed, audited migration.',
      'All open requests are re-routed against the new rules immediately, so the stricter policy applies everywhere.',
      'Every definition change is event-sourced into a CQRS workflow platform that replays all open requests live.',
      'Rule edits are queued and blocked until every open request has finished, so no request can ever see two sets of rules.',
    ],
    answer: 0,
    hints: ['What should an auditor see for a request submitted yesterday?'],
    explanation: 'The senior answer keeps history explainable (pinning) and still gives finance a safe tool for the case where the new rule must apply retroactively: a previewed migration that records why each request changed. Silent re-routing changes approvers under people and breaks the audit story; blocking edits is unworkable for long-running requests; the event-sourced platform is over-engineering for a versioned row.',
    skills: ['durable-workflows', 'senior-signals'],
  }),
  flashcard({
    slug: 'card-durable-timers',
    front: 'Why can\'t a 48-hour escalation be a `setTimeout` in the API process, and what must the transition do when a timer fires?',
    back: 'Processes restart on every deploy, so in-memory timers vanish. Escalations are **durable timer rows** fired by a scheduler (course 57). Timers can fire late, twice, or after cancellation, so the transition **checks the step the timer was created for** and ignores stale ones.',
    explanation: 'Durable storage makes timers survive; idempotent, step-checked handling makes them safe.',
    skills: ['durable-workflows'],
  }),
  stepsEx({
    slug: 'worked-approvals-deep-dive',
    title: 'Deep dive: an approver leaves the company',
    prompt: 'Interviewer: "Dana, a finance approver, leaves today. She is an approver on 140 open requests." Predict each move.',
    steps: [
      { text: 'HR deactivates Dana. Her open work: 90 requests where finance (any-of: Dana, Raj) is the current step, and 50 where finance is a future step. Dana\'s manager is Lee.',
        question: 'What happens to the 90 current-step requests?',
        options: ['Lee replaces Dana in them, audited', 'They wait until Dana returns from leave next month', 'They are auto-approved'], answer: 0 },
      { text: 'Replace Dana with Lee in every not-yet-completed step, current and future. Raj stays, so any-of steps still have two approvers. Each change is an audit event: "approver replaced: Dana to Lee (departure)", and Lee gets one digest notification, not 140 emails.',
        question: 'One of the requests was submitted by Lee. What now?',
        options: ['Lee cannot approve his own request, so Dana is just removed and Raj remains', 'Lee approves it anyway', 'The request is rejected'], answer: 0 },
      { text: 'Self-approval is never allowed, so Lee is not added to his own request; Raj alone remains. If a step ends up with **nobody** (Dana was the only approver), the request goes to the tenant admin queue instead of silently stalling.',
        question: 'Dana had also delegated to Kim for her vacation next week. What happens to that delegation?',
        options: ['It is deactivated with her account', 'Kim keeps approving as Dana forever, because the delegation never expired', 'Nothing; delegations are independent'], answer: 0 },
      { text: 'Departure ends Dana\'s delegations too; otherwise Kim would keep acting on behalf of someone who is gone. The reassignment is a bulk job over open requests, idempotent (re-running it finds nothing left to change), and it runs on the HR deactivation event.' },
    ],
    hints: ['Current and future steps; never the requester; never an empty step.'],
    explanation: 'The departure follow-up checks whether you think about all the places a person is referenced (current steps, future steps, delegations) and the policy edges (self-approval, empty steps). The mechanism is a bulk, idempotent, audited job.',
    skills: ['durable-workflows'],
  }),
  fnEx({
    slug: 'approval-reducer',
    title: 'The lifecycle reducer with effects',
    prompt: "Export `approvalReducer(state, event)` returning `{ state, effects }`. `state` is `{ status, step, assignee, escalations }` with status `'draft' | 'pending' | 'approved' | 'rejected' | 'withdrawn'`. Unhandled or invalid events return the same state and `[]`.\n\n" +
      "- `submit` `{ assignee }` from draft: pending at step 0, `escalations: 0`; effects `['notify:' + assignee, 'start-timers:0']`.\n" +
      "- `step-complete` `{ nextAssignee }` while pending: `null` means approved (assignee `null`; effects `['notify:requester', 'cancel-timers']`); otherwise step + 1, the new assignee, escalations 0, effects `['notify:' + next, 'start-timers:' + newStep]`.\n" +
      "- `reject` while pending: rejected, assignee `null`, effects `['notify:requester', 'cancel-timers']`.\n" +
      "- `withdraw`: from draft, withdrawn with no effects; from pending, withdrawn, assignee `null`, effects `['notify:' + oldAssignee, 'cancel-timers']`.\n" +
      "- `timer` `{ kind, step, to? }`: only while pending and when `event.step === state.step` (otherwise stale: ignore). `'remind'` gives effects `['remind:' + assignee]`; `'escalate'` sets assignee `to`, increments `escalations`, effects `['notify:' + to]`.",
    fn: 'approvalReducer',
    cases: cases(reducerRef, [
      [{ status: 'draft', step: 0, assignee: null, escalations: 0 }, { type: 'submit', assignee: 'mgr' }],
      [{ status: 'pending', step: 0, assignee: 'mgr', escalations: 0 }, { type: 'step-complete', nextAssignee: 'fin' }],
      [{ status: 'pending', step: 1, assignee: 'fin', escalations: 1 }, { type: 'step-complete', nextAssignee: null }],
      [{ status: 'pending', step: 1, assignee: 'fin', escalations: 0 }, { type: 'timer', kind: 'escalate', step: 0, to: 'vp' }],
      [{ status: 'pending', step: 1, assignee: 'fin', escalations: 0 }, { type: 'timer', kind: 'escalate', step: 1, to: 'fin-lead' }],
      [{ status: 'pending', step: 1, assignee: 'fin', escalations: 0 }, { type: 'timer', kind: 'remind', step: 1 }],
      [{ status: 'approved', step: 1, assignee: null, escalations: 0 }, { type: 'timer', kind: 'remind', step: 1 }],
      [{ status: 'pending', step: 0, assignee: 'mgr', escalations: 0 }, { type: 'withdraw' }],
      [{ status: 'draft', step: 0, assignee: null, escalations: 0 }, { type: 'withdraw' }],
      [{ status: 'rejected', step: 0, assignee: null, escalations: 0 }, { type: 'reject' }],
      [{ status: 'pending', step: 0, assignee: 'mgr', escalations: 0 }, { type: 'reject' }],
      [{ status: 'approved', step: 1, assignee: null, escalations: 0 }, { type: 'step-complete', nextAssignee: null }],
    ]),
    starter: S('approvalReducer(state, event)'),
    solution: SOL_REDUCER,
    hints: ['A `switch` on `event.type` with a guard on `status` at the top of each case.', 'For timers, compare `event.step` with `state.step` before anything else.'],
    explanation: 'Keeping the reducer pure and returning effects separates deciding from doing: the caller writes the new state and the effects to an outbox in one transaction, and a worker sends notifications and schedules timers afterwards. The step check on timer events is the line that makes at-least-once, possibly stale timer delivery harmless; course 57 owns the timer service itself.',
    skills: ['reducers', 'durable-workflows'],
    tier: 'core',
  }),
  fnEx({
    slug: 'sla-report',
    title: 'SLA report per step',
    prompt: 'Export `slaReport(history, slaHours, now)`. `history` rows are `{ requestId, stepId, assignedAt, decidedAt }` (ms; `decidedAt` is `null` while open). For each step id (keys sorted), return `{ count, open, breached, medianHours }`: a row is breached when `(decidedAt ?? now) - assignedAt > slaHours` hours; `medianHours` is the median duration of **decided** rows in hours, rounded to one decimal (mean of the middle two for an even count), or `null` with none decided.',
    fn: 'slaReport',
    cases: cases(slaRef, [
      [[
        { requestId: 'R1', stepId: 'manager', assignedAt: 0, decidedAt: 2 * H },
        { requestId: 'R2', stepId: 'manager', assignedAt: 0, decidedAt: 50 * H },
        { requestId: 'R3', stepId: 'manager', assignedAt: 10 * H, decidedAt: 13 * H },
        { requestId: 'R1', stepId: 'finance', assignedAt: 2 * H, decidedAt: 30 * H },
        { requestId: 'R3', stepId: 'finance', assignedAt: 13 * H, decidedAt: null },
      ], 48, 70 * H],
      [[{ requestId: 'R9', stepId: 'cfo', assignedAt: 0, decidedAt: null }], 48, 10 * H],
      [[
        { requestId: 'A', stepId: 'legal', assignedAt: 0, decidedAt: 1 * H },
        { requestId: 'B', stepId: 'legal', assignedAt: 0, decidedAt: 4 * H },
      ], 2, 5 * H],
      [[{ requestId: 'E', stepId: 'cfo', assignedAt: 0, decidedAt: 48 * H }], 48, 100 * H],
    ]),
    starter: S('slaReport(history, slaHours, now)'),
    solution: SOL_SLA,
    hints: ['Group by step first; collect decided durations for the median.', 'Open rows count as breached once `now` is past the SLA.'],
    explanation: 'The open finance row (R3) has waited 57 hours at report time, so it counts as breached even though it has no decision: leaving open items out of SLA reports hides exactly the worst cases. Medians, not means, keep one 50-hour outlier from making the manager step look slow overall.',
    skills: ['observability', 'data-transformation'],
  }),
  fnEx({
    slug: 'reassign-on-departure',
    title: 'Reassign a departed approver',
    prompt: "Export `reassignOnDeparture(instances, departed, managerOf)`. Instances are `{ id, requester, status, current, steps: [{ id, approvers }] }`. For each **pending** instance, look at every step from `current` onward that lists `departed`. The replacement is `managerOf[departed]` (may be missing); it is usable only if it exists, is not the requester, and is not already on that step. Replace `departed` in place with the replacement if usable, otherwise just remove them. A step left with no approvers adds the instance id to `needsAdmin` (once); otherwise add `{ requestId, stepId, approvers }` to `updates`. Return `{ updates, needsAdmin }`.",
    fn: 'reassignOnDeparture',
    cases: cases(departRef, [
      [[
        { id: 'R1', requester: 'ana', status: 'pending', current: 0, steps: [{ id: 'finance', approvers: ['dana', 'raj'] }, { id: 'cfo', approvers: ['cfo'] }] },
        { id: 'R2', requester: 'lee', status: 'pending', current: 0, steps: [{ id: 'finance', approvers: ['dana', 'raj'] }] },
        { id: 'R3', requester: 'bo', status: 'pending', current: 1, steps: [{ id: 'manager', approvers: ['dana'] }, { id: 'finance', approvers: ['raj'] }] },
        { id: 'R4', requester: 'bo', status: 'approved', current: 1, steps: [{ id: 'finance', approvers: ['dana'] }] },
      ], 'dana', { dana: 'lee' }],
      [[
        { id: 'R5', requester: 'ana', status: 'pending', current: 0, steps: [{ id: 'legal', approvers: ['dana'] }, { id: 'finance', approvers: ['dana', 'lee'] }] },
      ], 'dana', {}],
      [[
        { id: 'R6', requester: 'ana', status: 'pending', current: 0, steps: [{ id: 'finance', approvers: ['raj', 'dana', 'kim'] }] },
      ], 'dana', { dana: 'kim' }],
    ]),
    starter: S('reassignOnDeparture(instances, departed, managerOf)'),
    solution: SOL_DEPART,
    hints: ['`flatMap` lets you replace one approver with zero or one names while keeping order.', 'Completed steps (before `current`) and closed requests are history: leave them alone.'],
    explanation: 'R2 shows the self-approval rule: Lee requested it, so Dana is removed without adding Lee. R5 shows the empty-step rule: with no manager on file, the legal step has nobody left and goes to an admin, while its finance step simply loses Dana. Completed steps and approved requests are never rewritten, because they are history.',
    skills: ['data-transformation', 'authorization'],
  }),
  outputEx({
    slug: 'output-stale-timer',
    title: 'Timers that arrive late',
    prompt: 'Predict exactly what is printed.',
    code: code`
      function onTimer(state, timer) {
        if (state.status !== 'pending' || timer.step !== state.step) return 'ignored ' + timer.kind + '@' + timer.step;
        if (timer.kind === 'escalate') { state.assignee = timer.to; return 'escalated to ' + timer.to; }
        return 'reminded ' + state.assignee;
      }
      const state = { status: 'pending', step: 1, assignee: 'fin' };
      const timers = [
        { kind: 'escalate', step: 0, to: 'vp' },
        { kind: 'remind', step: 1 },
        { kind: 'escalate', step: 1, to: 'fin-lead' },
        { kind: 'remind', step: 1 },
      ];
      for (const tm of timers) console.log(onTimer(state, tm));
    `,
    hints: ['The first timer belongs to a step the request already left.'],
    explanation: 'The step-0 escalation arrives after the request moved on and is ignored. The step-1 reminder goes to fin, the escalation hands the step to fin-lead, and the duplicate reminder now reminds fin-lead. Every timer is evaluated against the current state, never trusted blindly.'
  }),
  spotEx({
    slug: 'spot-missing-version-guard',
    title: 'Two decisions for one step',
    prompt: 'Two approvers in an any-of step click Approve at the same moment. Both get "recorded", two decision rows appear, and the request skips a step. Click the buggy line.',
    code: code`
      function recordDecision(db, id, expectedVersion, decision) {
        const row = db.prepare('SELECT version, status FROM requests WHERE id = ?').get(id);
        if (row.status !== 'pending') return 'closed';
        const res = db.prepare('UPDATE requests SET status = ?, version = version + 1 WHERE id = ?').run(decision, id);
        return res.changes === 1 ? 'recorded' : 'stale';
      }`,
    bugLines: [4],
    hints: ['Where is `expectedVersion` used?'],
    explanation: 'The UPDATE on line 4 never checks the version, so both concurrent writers match the row and both "win"; the earlier SELECT cannot help because both read the same pending row. The guard belongs in the write itself: `... WHERE id = ? AND version = ?` with `expectedVersion`, so exactly one UPDATE changes a row.',
    skills: ['debugging', 'sql-transactions'],
  }),
  matchEx({
    slug: 'match-approvals-gauntlet',
    title: 'Gauntlet: first move',
    prompt: 'Match each follow-up with the first move of a good answer.',
    pairs: [
      ['"Rules changed mid-flight"', 'Keep pins; offer an audited migration'],
      ['"An approver left the company"', 'Reassign open steps, never to the requester'],
      ['"Month-end spike"', 'Digest notifications, queue the fan-out'],
      ['"Add an approve-all button"', 'Per-item checks, partial success'],
      ['"Report on SLA breaches"', 'Per-step history including open items'],
    ],
    hints: ['Each answer protects one correctness property of the engine.'],
    explanation: 'The gauntlet answers reuse the engine\'s rules (pinning, authorization per step, at-least-once side effects) instead of special-casing them.',
  }),
  writtenEx({
    slug: 'written-approvals-bulk',
    title: 'Gauntlet: month-end and "approve all"',
    difficulty: 2,
    prompt: 'Interviewer: **"At month-end a finance lead has 400 pending requests and wants an Approve All button. Design it, and tell me what else month-end stresses."** (6 to 10 sentences.)',
    starter: 'Approve all:\n\nPartial failure:\n\nAudit:\n\nOther month-end stress:\n',
    solution:
      'Approve All is not a special path: the client sends the list of request ids with the version each one had on screen, and the server runs the normal decision for each item, in its own small transaction, checking that the lead is an approver (or delegate) for the current step, that the version still matches, and that the lead is not the requester. The response is per item: approved, step completed, already decided, stale (someone else acted), or not allowed, so the UI can show "392 approved, 6 already decided, 2 need review". One audit event per request, plus a bulk-action id linking them, keeps the trail explainable. I would cap a batch (say 500) and require the list to come from what the user actually saw, not "everything matching a filter", so nobody approves a request they never looked at. Month-end also stresses notifications (thousands of emails and Slack messages in an hour), so notifications go through a queue with per-user digests, and the SLA timers for 3,000 new steps all land at the same time, so the scheduler must handle bursts and reminders should be jittered.',
    rubric: rubric([
      ['mid-normal-path', 'Mid bar: Implements bulk approval as the normal per-item decision with authorization and version checks.'],
      ['mid-per-item', 'Mid bar: Returns per-item results and supports partial success rather than all-or-nothing.'],
      ['mid-audit', 'Mid bar: Writes one audit event per request, linked by a bulk-action id.'],
      ['senior-seen-list', 'Senior bar: Limits bulk actions to explicitly listed, seen items with their versions, and caps batch size.'],
      ['senior-month-end', 'Senior bar: Names other month-end stress (notification fan-out, timer bursts) with a mitigation.'],
    ]),
    hints: ['A bulk action is many normal actions with a shared id.'],
    explanation: 'The follow-up tests whether a convenience feature can bypass the engine\'s guarantees. The strong answer keeps every guarantee per item and reports partial results honestly; the senior details are about consent (approving what you saw) and the other systems month-end loads.' + BAR + REVEAL_DEEP,
    skills: ['idempotency', 'authorization'],
    reviewOf: ref(M, 'approvals-deep-dive', 'written-approvals-migration'),
  }),
  writtenEx({
    slug: 'written-approvals-migration',
    title: 'Senior follow-up: a retroactive rule and an auditor',
    prompt: 'Interviewer: **"Two weeks after launch, finance lowers the CFO threshold from $50k to $25k and insists it apply to every request still open, not just new ones. The same week, an external auditor asks you to prove why request R-981 ($32k, approved last Tuesday) did not need the CFO. Walk me through both."** (8 to 12 sentences.)',
    starter: 'The retroactive rule:\n\nWhat changes for open requests:\n\nSafety and rollback:\n\nThe auditor\'s question:\n\nWhat the design guarantees:\n',
    solution:
      'The retroactive rule: publishing version 7 with the $25k threshold changes nothing for open requests by itself, because each is pinned to the version it was routed with. Finance\'s requirement becomes an explicit migration: select open requests on versions below 7 between $25k and $50k, preview the effect ("38 requests gain a CFO step; 12 of them have already passed finance"), and have a finance admin approve the migration.\n' +
      'For each migrated request, the engine re-routes against version 7, keeps decisions already made for steps that still exist, appends the new CFO step after the current position (never before a completed step), bumps the request version, and writes an audit event "migrated from v6 to v7 by migration M-12, approved by X". Requests whose decision is already in progress keep a consistent path because the version bump makes any in-flight email or Slack link stale, so approvers reload the new state.\n' +
      'Safety: the migration is an idempotent job keyed by (migration id, request id), so a re-run changes nothing, and it can be reversed for requests that have not progressed since by migrating them back.\n' +
      'The auditor: R-981 was submitted on version 6, whose CFO threshold was $50k; its audit trail shows the routed steps stored at submit, each decision with the acting user and any delegation chain, and the definition snapshot for version 6. Replaying its event log through the engine (the replay drill from Lesson A) reproduces "approved" deterministically.\n' +
      'What the design guarantees: history is never rewritten, any change to an open request is a recorded, attributable event, and every outcome can be re-derived from versioned definitions plus the event log.',
    rubric: rubric([
      ['mid-pinned', 'Mid bar: Explains that publishing a new version leaves open requests pinned to their old one.'],
      ['mid-explicit-migration', 'Mid bar: Treats the retroactive rule as an explicit migration over a selected, previewed set of open requests.'],
      ['mid-audit-answer', 'Mid bar: Answers the auditor from the pinned version, stored routed steps, and decision records.'],
      ['senior-merge-rules', 'Senior bar: Specifies how migration merges with progress (keep existing decisions, add steps only after the current one, bump versions to stale old links).'],
      ['senior-idempotent-reversible', 'Senior bar: Makes the migration an idempotent, attributable job with a rollback path.'],
      ['senior-replay', 'Senior bar: Uses deterministic replay of the event log against versioned definitions as proof.'],
    ]),
    hints: ['What does "apply to open requests" do to decisions already made?', 'What evidence would convince an auditor without trusting your word?'],
    explanation: 'This follow-up combines the two hardest properties of workflow engines: change over time and explainability. Senior answers make retroactive change an explicit, reviewable operation with clear merge rules, and treat replay of versioned definitions and events as the proof an auditor can check.' + BAR,
    skills: ['senior-signals', 'durable-workflows'],
  }),
  retrieve('background-jobs/scheduling/persist-next-run', quiz({
    slug: 'retrieve-approvals-timers',
    title: 'Escalations across a deploy',
    tier: 'core',
    prompt: 'An escalation is due 48 hours after a step started, and the team deploys several times a day. Which implementation still fires it on time?',
    options: [
      'setTimeout(escalate, 48 * 3600 * 1000) in the API process that created the step',
      'A timer row with its due time, claimed and fired by a worker that polls for due rows',
      'A cron job that re-reads every open request each night and escalates any that look old',
      'Ask the approver\'s calendar app to send a reminder 48 hours later',
    ],
    answer: 1,
    hints: ['What survives a restart?'],
    explanation: 'A setTimeout dies with the process at the next deploy; the nightly cron is up to a day late; a calendar is not yours to control. A durable row with a due time survives anything, and the worker that fires it checks the request\'s current state first, so a stale timer does nothing.',
    skills: ['durable-workflows'],
  })),
  retrieve('design-follow-ups/change/rollout-is-part-of-design', stepsEx({
    slug: 'followups-approvals',
    title: 'Three follow-ups: change, failure, scale',
    prompt: 'Three follow-ups in the course 61 structures. Predict the strong first move for each.',
    steps: [
      { text: '**Follow-up 1, change.** "We are replacing the routing rules with a new expression language. How do you roll it out?"',
        question: 'What is the safe first step?',
        options: ['Evaluate both engines on new requests and log differences', 'Switch every tenant on the same evening after the regression suite passes', 'Rewrite open requests to the new format first'], answer: 0 },
      { text: 'Shadow evaluation compares old and new routing on real requests without acting on the new one; once the difference rate is zero for a week, switch new requests per tenant behind a flag, and leave open requests on their pinned version. **Follow-up 2, failure.** "Slack is down for two hours at month-end."',
        question: 'What happens to approvals?',
        options: ['Decisions continue by email; Slack messages queue and retry', 'Every pending step is paused until Slack is back, then the escalation timers are reset for all of them', 'Escalations fire because nobody could approve'], answer: 0 },
      { text: 'Decisions never depended on Slack: the email links still work, and the notifier queues Slack posts and retries with backoff. Escalation timers keep their rules, though you might extend them for steps whose only channel was Slack. **Follow-up 3, scale.** "A customer with 50,000 employees joins."',
        question: 'What changes first?',
        options: ['Rule evaluation cost and that tenant\'s share of the workers', 'The database must be sharded right away', 'Nothing, because the load is still tiny'], answer: 0 },
      { text: 'Traffic stays small, but one tenant\'s rules and requests can dominate: cap its share of the timer and notification workers, index rules by tenant, and watch evaluation time per request. Sharding is not the first move at this scale.' },
    ],
    hints: ['Shadow before switching, degrade per channel, and contain the big tenant.'],
    explanation: 'Change answers include the rollout (shadow, flag, rollback), failure answers say what still works, and scale answers name the real constraint, which here is fairness, not load. The [mock interview](/mock) injects follow-ups like these mid-answer.',
    skills: ['system-design', 'senior-signals'],
  })),
  writtenEx({
    slug: 'explain-approvals-timers',
    title: 'Explain it back: durable timers',
    difficulty: 2,
    tier: 'core',
    prompt: 'In 2 to 3 sentences: why are reminders and escalations durable timer rows instead of in-memory timeouts, and what does the worker check when a timer fires?',
    solution: 'Timers must survive deploys, and an in-memory timeout dies with the process, so each reminder or escalation is a row with a due time that a worker claims and fires. When it fires, the worker checks the request\'s current state and step first, so a stale or duplicate firing does nothing.',
    rubric: rubric([
      ['why', 'Gives the why: timers must survive deploys and restarts.'],
      ['rows', 'Stores each timer as a row with a due time, claimed and fired by a worker.'],
      ['stale-check', 'Checks the current state and step when the timer fires, so stale firings are no-ops.'],
    ]),
    hints: ['A deploy at hour 47, and a step that was approved at hour 47.5.'],
    explanation: 'Durable rows make the clock survive; the state check makes the clock harmless when it is late, early or duplicated. Course 57 owns the timer service itself; this case only uses it.',
    skills: ['durable-workflows'],
  }),
]), ['retrieve-approvals-timers', 'quiz-approvals-rules-senior', 'worked-approvals-deep-dive', 'approval-reducer', 'sla-report', 'reassign-on-departure', 'output-stale-timer', 'spot-missing-version-guard', 'match-approvals-gauntlet', 'followups-approvals', 'written-approvals-bulk', 'written-approvals-migration', 'explain-approvals-timers', 'card-durable-timers']);

export default module_(M, 'Case 6: Approval-Workflow Engine', [approvalsAnswer, approvalsDeepDive]);
