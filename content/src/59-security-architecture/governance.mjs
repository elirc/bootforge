import { lesson, module_, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { ref, S, fromSrc, casesFrom } from './_sec.mjs';

const M = 'governance';
const HOUR = 3600000;
const DAY = 86400000;

// ---------- Lesson 1: operator access ----------

const GRANT_SRC = code`
  export function grantActive(grants, user, scope, now) {
    const live = grants.filter((g) => g.user === user && g.start <= now && now < g.end);
    const valid = live.filter((g) => g.revokedAt === null || now < g.revokedAt);
    const approved = valid.filter((g) => g.approvedBy && g.approvedBy !== user);
    const hit = approved.find((g) => g.scope === scope || (g.scope.endsWith(':*') && scope.startsWith(g.scope.slice(0, -1))));
    return hit ? hit.id : null;
  }
`;
const grantRef = fromSrc(GRANT_SRC, 'grantActive');
const GRANTS = [
  { id: 'g1', user: 'sam', scope: 'tenant:42:read', start: 0, end: 4 * HOUR, approvedBy: 'lee', revokedAt: null },
  { id: 'g2', user: 'sam', scope: 'tenant:7:*', start: 2 * HOUR, end: 3 * HOUR, approvedBy: 'lee', revokedAt: null },
  { id: 'g3', user: 'kai', scope: 'tenant:42:*', start: 0, end: 8 * HOUR, approvedBy: 'kai', revokedAt: null },
  { id: 'g4', user: 'kai', scope: 'tenant:42:read', start: 0, end: 8 * HOUR, approvedBy: 'lee', revokedAt: HOUR },
  { id: 'g5', user: 'ivy', scope: 'tenant:9:export', start: 0, end: HOUR, approvedBy: 'lee', revokedAt: null },
];

const IMPERSONATE_SRC = code`
  export function impersonationAllowed(req, consent, now) {
    if (!req.ticket) return { allowed: false, reason: 'no ticket' };
    if (!consent || consent.customer !== req.customer || consent.revoked) return { allowed: false, reason: 'no consent' };
    if (now < consent.grantedAt || now >= consent.expiresAt) return { allowed: false, reason: 'consent expired' };
    if (!consent.modes.includes(req.mode)) return { allowed: false, reason: 'mode not consented' };
    if (req.mode === 'act' && req.agentRole !== 'support-lead') return { allowed: false, reason: 'role' };
    return { allowed: true, audit: { agent: req.agent, customer: req.customer, mode: req.mode, ticket: req.ticket, at: now, expiresAt: consent.expiresAt } };
  }
`;
const impersonateRef = fromSrc(IMPERSONATE_SRC, 'impersonationAllowed');
const CONSENT = { customer: 'cust-9', grantedAt: 1000, expiresAt: 1000 + 2 * HOUR, modes: ['view'], revoked: false };
const REQ = { agent: 'sam', agentRole: 'support', customer: 'cust-9', mode: 'view', ticket: 'SUP-311' };

const GLASS_SRC = code`
  export function breakGlass(events, now, { maxSessionMs, reviewSlaMs }) {
    const sessions = new Map();
    for (const e of events) {
      if (e.type === 'open') sessions.set(e.id, { id: e.id, user: e.user, openAt: e.at, closeAt: null, review: null });
      else if (e.type === 'close') sessions.get(e.id).closeAt = e.at;
      else if (e.type === 'review' && !sessions.get(e.id).review) sessions.get(e.id).review = { reviewer: e.reviewer, at: e.at };
    }
    const out = [];
    for (const s of sessions.values()) {
      const issues = [];
      const end = s.closeAt ?? now;
      if (end - s.openAt > maxSessionMs) issues.push('open too long');
      if (s.closeAt !== null && !s.review && now - s.closeAt > reviewSlaMs) issues.push('unreviewed');
      if (s.review && s.review.reviewer === s.user) issues.push('self-reviewed');
      if (s.review && s.closeAt !== null && s.review.at - s.closeAt > reviewSlaMs) issues.push('late review');
      if (issues.length) out.push({ id: s.id, issues });
    }
    return out;
  }
`;
const glassRef = fromSrc(GLASS_SRC, 'breakGlass');
const GLASS_EVENTS = [
  { type: 'open', id: 'bg1', user: 'ana', at: 0 },
  { type: 'close', id: 'bg1', at: HOUR },
  { type: 'review', id: 'bg1', reviewer: 'lee', at: 5 * HOUR },
  { type: 'open', id: 'bg2', user: 'ben', at: 2 * HOUR },
  { type: 'close', id: 'bg2', at: 9 * HOUR },
  { type: 'review', id: 'bg2', reviewer: 'ben', at: 10 * HOUR },
  { type: 'open', id: 'bg3', user: 'cy', at: 3 * HOUR },
  { type: 'close', id: 'bg3', at: 4 * HOUR },
  { type: 'open', id: 'bg4', user: 'dee', at: 20 * HOUR },
  { type: 'open', id: 'bg5', user: 'eli', at: 30 * HOUR },
  { type: 'close', id: 'bg5', at: 31 * HOUR },
  { type: 'review', id: 'bg5', reviewer: 'lee', at: 60 * HOUR },
];

const REVIEW_SRC = code`
  export function accessReview(grants, usage, people, now, { unusedMs, reviewEveryMs, writeRoles }) {
    const result = { revoke: [], downgrade: [], recertify: [], keep: [] };
    for (const g of grants) {
      const key = g.user + ':' + g.role;
      const uses = usage.filter((u) => u.user === g.user && u.role === g.role && u.at > now - unusedMs);
      const inGrace = g.grantedAt > now - unusedMs;
      if (!people[g.user]?.active) result.revoke.push(key);
      else if (uses.length === 0 && !inGrace) result.revoke.push(key);
      else if (writeRoles.includes(g.role) && uses.length > 0 && !uses.some((u) => u.action === 'write')) result.downgrade.push(key);
      else if (g.lastReviewedAt === null || now - g.lastReviewedAt > reviewEveryMs) result.recertify.push(key);
      else result.keep.push(key);
    }
    for (const list of Object.values(result)) list.sort();
    return result;
  }
`;
const reviewRef = fromSrc(REVIEW_SRC, 'accessReview');
const NOW = 400 * DAY;
const AR_GRANTS = [
  { user: 'ana', role: 'prod-db-admin', grantedAt: 10 * DAY, lastReviewedAt: 350 * DAY },
  { user: 'ben', role: 'prod-db-admin', grantedAt: 20 * DAY, lastReviewedAt: 350 * DAY },
  { user: 'cy', role: 'billing-read', grantedAt: 30 * DAY, lastReviewedAt: 200 * DAY },
  { user: 'dee', role: 'support-console', grantedAt: 5 * DAY, lastReviewedAt: 380 * DAY },
  { user: 'eli', role: 'prod-db-admin', grantedAt: 390 * DAY, lastReviewedAt: null },
  { user: 'fay', role: 'billing-read', grantedAt: 40 * DAY, lastReviewedAt: 390 * DAY },
  { user: 'gus', role: 'support-console', grantedAt: 50 * DAY, lastReviewedAt: 390 * DAY },
];
const AR_USAGE = [
  { user: 'ana', role: 'prod-db-admin', at: 395 * DAY, action: 'write' },
  { user: 'ben', role: 'prod-db-admin', at: 380 * DAY, action: 'read' },
  { user: 'ben', role: 'prod-db-admin', at: 390 * DAY, action: 'read' },
  { user: 'cy', role: 'billing-read', at: 385 * DAY, action: 'read' },
  { user: 'dee', role: 'support-console', at: 200 * DAY, action: 'write' },
  { user: 'fay', role: 'billing-read', at: 398 * DAY, action: 'read' },
  { user: 'gus', role: 'support-console', at: 399 * DAY, action: 'write' },
];
const AR_PEOPLE = { ana: { active: true }, ben: { active: true }, cy: { active: true }, dee: { active: true }, eli: { active: true }, fay: { active: true }, gus: { active: false } };
const AR_OPTS = { unusedMs: 90 * DAY, reviewEveryMs: 180 * DAY, writeRoles: ['prod-db-admin', 'support-console'] };

const operatorAccess = lesson('operator-access', 'Least privilege for humans: support access and break-glass', `
## The people with access are part of the architecture

Most security answers focus on attackers outside. Interviewers at product companies increasingly ask about the **insiders by design**: support agents, on-call engineers, and admins. **"How do support engineers access customer data?"** and **"How does an engineer get into production at 3 a.m.?"** are architecture questions with concrete answers.

- **Just-in-time (JIT) access** instead of standing access: an engineer requests a scoped grant ("read tenant 42's data for ticket SUP-311, two hours"), someone else approves it, and it expires on its own. Standing admin roles are the exception, reviewed often.
- **Consent-based impersonation** for support: the customer grants a time-boxed, revocable consent ("support may view my account for 2 hours"); acting on the customer's behalf (changing settings) needs a stronger mode and a senior role. Every session is audited with agent, customer, ticket, and time.
- **Break-glass**: an emergency path that bypasses approval when there is no time, and is therefore **rare, time-boxed, loud** (it pages someone), and **always reviewed** afterward by someone other than the user.
- **Access reviews**: periodically, owners recertify who has what. Grants unused for months are revoked; people who left lose everything; admin roles used only for reads get downgraded.

Audit trails underpin all of this. Course 48 (Project: Inventory Manager, the reports-audit module's hash chain) and course 20's audit append cover how to make a log tamper-evident; this lesson is about **what gets logged and reviewed**, not re-building the chain.

> **How this comes up in the interview**
> - "How do support engineers see customer data?" Masked by default, consented and time-boxed impersonation, everything audited.
> - "What about emergencies?" Break-glass that is fast but loud and reviewed.
> - "How do you keep access from piling up?" JIT grants that expire, plus periodic reviews driven by usage data.

### Worked example: is this grant active right now?

\`\`\`js
function grantActive(grants, user, scope, now) {
  const live = grants.filter((g) => g.user === user && g.start <= now && now < g.end);
  const valid = live.filter((g) => g.revokedAt === null || now < g.revokedAt);
  const approved = valid.filter((g) => g.approvedBy && g.approvedBy !== user);  // no self-approval
  const hit = approved.find((g) => g.scope === scope ||
    (g.scope.endsWith(':*') && scope.startsWith(g.scope.slice(0, -1))));       // tenant:42:* covers tenant:42:read
  return hit ? hit.id : null;
}
\`\`\`

Line by line: keep the user's grants whose time window contains \`now\` (end exclusive), drop revoked ones, drop self-approved ones, then match the scope exactly or by a trailing wildcard. Returning the grant id (not just \`true\`) lets every access log entry point at the approval that allowed it. Times are injected numbers.

### Common mistakes

- Standing production access for the whole on-call rotation "because incidents happen".
- Letting the requester approve their own grant, or approving by an automated rule with no human for sensitive scopes.
- Break-glass with no alert and no review, which makes it the normal path within a month.
- Impersonation that the customer cannot see or revoke.
`, [
  quiz({
    slug: 'quiz-jit-access',
    prompt: 'What is the main advantage of just-in-time access grants over a standing "production admin" role?',
    options: [
      'Access exists only while a task needs it, approved and scoped, so less is lying around',
      'Engineers no longer need to authenticate before using production tools',
      'Audit logs and access reviews become unnecessary, because every grant expires on its own',
      'It removes the need for an on-call rotation during incidents',
    ],
    answer: 0,
    hints: ['Think about what an attacker with a stolen laptop can do on an ordinary Tuesday.'],
    explanation: 'Standing access is available all the time, including to an attacker with a stolen session. JIT grants shrink the window and attach every access to a reason and an approver, which also makes reviews meaningful.',
    skills: ['authorization'],
  }),
  flashcard({
    slug: 'card-break-glass',
    front: 'What four properties should a break-glass access path have?',
    back: '**Rare** (only for real emergencies), **time-boxed** (expires on its own), **loud** (alerts or pages someone when used), and **always reviewed** afterward by someone other than the person who used it.',
    explanation: 'Break-glass trades approval for speed, so it must compensate with visibility and review.',
  }),
  stepsEx({
    slug: 'worked-support-access',
    title: 'How support engineers access customer data',
    prompt: 'Interviewer: **"Your B2B SaaS has a support team. How do support engineers access customer data?"**',
    steps: [
      { text: 'Start with the default: support tools show customer accounts with sensitive fields masked, and agents can see metadata (plan, recent errors) without seeing content.',
        question: 'A customer reports a bug that only shows up in their workspace. What does the agent need?', options: ['A time-boxed, customer-consented view of the workspace, tied to the ticket', 'Permanent admin rights to every workspace, so tickets are never blocked', 'The customer\'s password'], answer: 0 },
      { text: 'The customer (or their admin) grants consent from their settings: view-only, two hours, revocable. The agent starts an impersonation session that references the ticket; the session banner says it is an impersonation.',
        question: 'The agent needs to change a setting on the customer\'s behalf. What changes?', options: ['A stronger "act" mode that the consent must include, limited to senior support', 'Nothing; view consent covers it', 'The agent asks an engineer to edit the database directly, outside the support tool'], answer: 0 },
      { text: 'Acting is a separate mode in the consent and needs a senior support role. Every action in either mode is logged with agent, customer, ticket, and time, and the customer can see the access history.',
        question: 'How do you catch misuse?', options: ['Review impersonation logs, alert on sessions without tickets or outside hours, and run periodic access reviews', 'Trust that agents follow policy', 'Disable logging to protect agent privacy'], answer: 0 },
      { text: 'Close with the system view: "Masked by default, consented and time-boxed impersonation, a stronger mode for acting, everything audited and visible to the customer, and reviews that look for unusual patterns. Engineers who need raw data go through just-in-time grants, not the support tool."' },
    ],
    hints: ['Default, consent, modes, audit, review.'],
    explanation: 'Each layer limits a different risk: masking limits casual exposure, consent and time boxes limit scope, modes separate viewing from acting, and audit plus review catch misuse. Showing the customer their own access history is a strong trust signal for enterprise buyers.',
    skills: ['authorization'],
  }),
  fnEx({
    slug: 'grant-active',
    title: 'Is a just-in-time grant active?',
    prompt: 'Export `grantActive(grants, user, scope, now)`. Grants are `{ id, user, scope, start, end, approvedBy, revokedAt }`. A grant applies when it belongs to `user`, `start <= now < end`, it is not revoked (`revokedAt` is null or later than `now`), it has an approver who is **not** the user, and its scope equals `scope` or ends with `:*` and `scope` starts with the part before the `*` (`tenant:42:*` covers `tenant:42:read`). Return the id of the first applicable grant, or `null`.',
    fn: 'grantActive',
    cases: casesFrom(grantRef, [
      [GRANTS, 'sam', 'tenant:42:read', HOUR],
      [GRANTS, 'sam', 'tenant:42:read', 4 * HOUR],
      [GRANTS, 'sam', 'tenant:7:export', 2.5 * HOUR],
      [GRANTS, 'sam', 'tenant:70:read', 2.5 * HOUR],
      [GRANTS, 'kai', 'tenant:42:read', 30 * 60000],
      [GRANTS, 'kai', 'tenant:42:read', 2 * HOUR],
      [GRANTS, 'ivy', 'tenant:9:export', 0],
    ]),
    starter: S('grantActive(grants, user, scope, now)'),
    solution: GRANT_SRC,
    hints: ['Filter by user and time window first, then revocation, then approval, then find a scope match.', 'Strip the `*` with `slice(0, -1)` and keep the trailing colon, so `tenant:7:*` does not match `tenant:70:read`.'],
    explanation: 'Each filter encodes a rule an auditor will ask about: expiry, revocation, separation of duties, and scope. Kai\'s self-approved wildcard grant never applies, and his properly approved grant stops working the moment it is revoked at one hour. Keeping the colon in the wildcard prefix is what stops `tenant:7:*` from also covering tenant 70.',
    skills: ['authorization'],
    reviewOf: ref(M, 'operator-access', 'access-review'),
  }),
  fnEx({
    slug: 'impersonation-allowed',
    title: 'May support impersonate this customer?',
    prompt: 'Export `impersonationAllowed(req, consent, now)`. `req` is `{ agent, agentRole, customer, mode, ticket }` with `mode` `\'view\'` or `\'act\'`; `consent` is `{ customer, grantedAt, expiresAt, modes, revoked }` or `null`. Check in order and return the first failure as `{ allowed: false, reason }`:\n\n' +
      '1. No ticket: `\'no ticket\'`.\n2. No consent, consent for another customer, or revoked: `\'no consent\'`.\n3. `now` outside `[grantedAt, expiresAt)`: `\'consent expired\'`.\n4. `mode` not in `modes`: `\'mode not consented\'`.\n5. `act` mode by an agent whose role is not `\'support-lead\'`: `\'role\'`.\n\n' +
      'Otherwise return `{ allowed: true, audit: { agent, customer, mode, ticket, at: now, expiresAt } }` (`expiresAt` from the consent).',
    fn: 'impersonationAllowed',
    cases: casesFrom(impersonateRef, [
      [REQ, CONSENT, 2000],
      [{ ...REQ, ticket: '' }, CONSENT, 2000],
      [REQ, null, 2000],
      [{ ...REQ, customer: 'cust-1' }, CONSENT, 2000],
      [REQ, CONSENT, 1000 + 2 * HOUR],
      [{ ...REQ, mode: 'act' }, CONSENT, 2000],
      [{ ...REQ, mode: 'act' }, { ...CONSENT, modes: ['view', 'act'] }, 2000],
      [{ ...REQ, mode: 'act', agentRole: 'support-lead' }, { ...CONSENT, modes: ['view', 'act'] }, 2000],
      [REQ, { ...CONSENT, revoked: true }, 2000],
    ]),
    starter: S('impersonationAllowed(req, consent, now)'),
    solution: IMPERSONATE_SRC,
    hints: ['Early returns in the stated order keep the reasons predictable.', "The consent check covers three cases at once: no consent, consent for another customer, or revoked consent. The time window is `grantedAt <= now < expiresAt`, and only `'act'` needs the `support-lead` role."],
    explanation: 'The audit record is part of the success result on purpose: an allowed impersonation with no audit entry should be impossible by construction. Consent is tied to one customer, a time box, and specific modes, and acting needs both the customer\'s consent and a senior role.',
    skills: ['authorization'],
  }),
  fnEx({
    slug: 'break-glass-findings',
    title: 'Review break-glass sessions',
    prompt: 'Export `breakGlass(events, now, { maxSessionMs, reviewSlaMs })`. Events (in time order) are `{ type: \'open\', id, user, at }`, `{ type: \'close\', id, at }`, and `{ type: \'review\', id, reviewer, at }` (only the first review of a session counts). For each session, in the order opened, collect issues in this order:\n\n' +
      '- `\'open too long\'`: from open to close (or to `now` if still open) exceeds `maxSessionMs`.\n' +
      '- `\'unreviewed\'`: closed, no review, and more than `reviewSlaMs` has passed since closing.\n' +
      '- `\'self-reviewed\'`: the reviewer is the session\'s user.\n' +
      '- `\'late review\'`: closed and reviewed more than `reviewSlaMs` after closing.\n\n' +
      'Return `[{ id, issues }]` for sessions with at least one issue.',
    fn: 'breakGlass',
    cases: casesFrom(glassRef, [[GLASS_EVENTS, 40 * HOUR, { maxSessionMs: 4 * HOUR, reviewSlaMs: 24 * HOUR }], [GLASS_EVENTS.slice(0, 8), 21 * HOUR, { maxSessionMs: 4 * HOUR, reviewSlaMs: 24 * HOUR }]]),
    starter: S('breakGlass(events, now, { maxSessionMs, reviewSlaMs })'),
    solution: GLASS_SRC,
    hints: ['Build a map of sessions from the events first, then evaluate each.', 'A session still open is measured up to `now`.'],
    explanation: 'Break-glass is only safe if its use is reviewed, so the checker looks for exactly the failure modes that erode it: sessions left open, reviews that never happen or happen days late, and people reviewing themselves. Ben\'s seven-hour session reviewed by Ben would pass a naive "has a review" check.',
    skills: ['authorization'],
  }),
  outputEx({
    slug: 'output-grant-timeline',
    title: 'A grant over time',
    code: code`
      const HOUR = 3600000;
      const grant = { id: 'g7', user: 'sam', scope: 'tenant:42:*', start: HOUR, end: 3 * HOUR, approvedBy: 'lee', revokedAt: 2.5 * HOUR };
      function active(g, user, scope, now) {
        if (g.user !== user || now < g.start || now >= g.end) return false;
        if (g.revokedAt !== null && now >= g.revokedAt) return false;
        if (!g.approvedBy || g.approvedBy === user) return false;
        return g.scope === scope || (g.scope.endsWith(':*') && scope.startsWith(g.scope.slice(0, -1)));
      }
      for (const h of [0.5, 1, 2, 2.5, 3]) {
        console.log('t=' + h + 'h tenant:42:read ' + active(grant, 'sam', 'tenant:42:read', h * HOUR));
      }
      console.log('t=2h tenant:43:read ' + active(grant, 'sam', 'tenant:43:read', 2 * HOUR));`,
    hints: ['The window is `[start, end)` and revocation ends it early.'],
    explanation: 'The grant starts at 1 h, so 0.5 h is false. It applies at 1 h and 2 h. It was revoked at 2.5 h, before its natural end at 3 h, so both 2.5 h and 3 h are false. The wildcard covers tenant 42 only, so tenant 43 is false.',
  }),
  parsonsEx({
    slug: 'parsons-grant-filter',
    title: 'Filter to the applicable grant',
    prompt: 'Arrange the lines into `grantActive(grants, user, scope, now)` (exact scope match only).',
    lines: [
      'function grantActive(grants, user, scope, now) {',
      '  const live = grants.filter((g) => g.user === user && g.start <= now && now < g.end);',
      '  const valid = live.filter((g) => g.revokedAt === null || now < g.revokedAt);',
      '  const approved = valid.filter((g) => g.approvedBy && g.approvedBy !== user);',
      '  const hit = approved.find((g) => g.scope === scope);',
      '  return hit ? hit.id : null;',
      '}',
    ],
    distractors: ['  const approved = valid.filter((g) => g.approvedBy);'],
    hints: ['Each line filters the result of the previous one.'],
    explanation: 'Each stage narrows the previous list: in the time window, not revoked, properly approved, matching scope. The distractor accepts any approver, including the requester, which breaks separation of duties.',
    skills: ['authorization'],
  }),
  spotEx({
    slug: 'spot-stale-by-granted',
    title: 'A daily-used grant flagged as stale',
    prompt: 'The access review lists `ana:prod-db-admin` as stale, although Ana used that role yesterday. Her grant is three years old. Click the buggy line.',
    code: code`
      function staleGrants(grants, lastUsed, now, unusedMs) {
        const out = [];
        for (const g of grants) {
          const key = g.user + ':' + g.role;
          const seen = lastUsed[key] ?? null;
          if (seen === null || now - g.grantedAt > unusedMs) out.push(key);
        }
        return out.sort();
      }`,
    bugLines: [6],
    hints: ['Which timestamp says whether a grant is still used?'],
    explanation: 'Line 6 measures the age of the grant instead of the time since last use, so every old grant looks stale. It should compare `now - seen > unusedMs`. Flagging busy, legitimate grants teaches reviewers to rubber-stamp the list, which is worse than no review.',
    skills: ['debugging', 'authorization'],
  }),
  matchEx({
    slug: 'match-operator-controls',
    title: 'Control to the risk it reduces',
    prompt: 'Match each operator-access control with the risk it reduces most.',
    pairs: [
      ['Just-in-time grants with expiry', 'Standing access waiting to be misused'],
      ['Approver must differ from requester', 'One person granting themselves access'],
      ['Customer consent for impersonation', 'Support browsing accounts without cause'],
      ['Alert on break-glass use', 'Emergency access becoming routine'],
      ['Periodic access review', 'Permissions piling up over years'],
    ],
    hints: ['Each control targets a specific way access goes wrong.'],
    explanation: 'Naming the risk each control addresses shows that the controls are designed, not collected. It also tells the interviewer which ones you would keep if you could only afford a few.',
  }),
  fillEx({
    slug: 'fill-operator-terms',
    title: 'Operator access vocabulary',
    mode: 'text',
    prompt: 'Fill each blank with the missing word.',
    template: 'Access granted only for the duration of a task is just-in-___ access. Every break-glass session must be ___ afterward by someone else. Support may view a customer\'s workspace only with the customer\'s ___.',
    blanks: [['time'], ['reviewed', 'audited'], ['consent', 'permission', 'approval']],
    hints: ['Time-boxed, reviewed, consented.'],
    explanation: 'Just-in-time grants, after-the-fact review of emergency access, and customer consent are the three ideas that make operator access defensible to customers and auditors.',
    skills: ['authorization'],
  }),
  writtenEx({
    slug: 'written-3am-access',
    title: 'Mock answer: production access at 3 a.m.',
    difficulty: 2,
    prompt: 'Interviewer: **"It is 3 a.m. An on-call engineer needs to query the production database to debug an incident affecting one large customer. Walk me through how they get access in your design."** Write your spoken answer (6 to 10 sentences).',
    starter: 'Normal path:\n\nWhen the normal path is too slow:\n\nWhat is logged and who sees it:\n\nAfterward:\n',
    solution:
      'Nobody has standing access to production data, including on-call. The engineer requests a just-in-time grant through the access tool: scope is read access to that customer\'s tenant, duration two hours, linked to the incident ticket. A second on-call engineer or the incident commander approves it from their phone, which usually takes a minute or two at 3 a.m. because the incident has already paged them. The grant issues short-lived database credentials through a bastion or query proxy that records every query, with sensitive columns masked unless the grant includes them. If nobody can approve in time, there is a break-glass path: it grants the same scoped access immediately, pages the security on-call, and opens a mandatory review ticket. Either way the grant expires on its own, and the engineer cannot extend it without a new approval. The next business day, someone other than the engineer reviews the session log against the incident timeline, and the customer\'s admin can see that support accessed their data for an incident if our contract promises that. If we see break-glass used more than rarely, that is a signal the normal approval path is too slow and needs fixing.',
    rubric: [
      { id: 'mid-no-standing', label: 'Mid bar: states that there is no standing production data access, even for on-call.' },
      { id: 'mid-jit-scoped', label: 'Mid bar: describes a scoped, time-boxed, approved grant tied to the incident.' },
      { id: 'mid-recorded', label: 'Mid bar: routes access through a proxy or bastion that records queries.' },
      { id: 'mid-break-glass', label: 'Mid bar: includes a break-glass path for when approval is not possible, with alerts.' },
      { id: 'senior-review-loop', label: 'Senior bar: requires an independent review afterward and treats frequent break-glass use as a process signal.' },
      { id: 'senior-customer-visibility', label: 'Senior bar: considers customer-facing visibility or contractual commitments about operator access.' },
    ],
    hints: ['Request, approve, access, expire, review.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. Treating break-glass frequency as a signal and thinking about what the customer is told are what make the process sustainable.',
    skills: ['authorization'],
  }),
  fnEx({
    slug: 'access-review',
    title: 'Challenge: a usage-driven access review',
    difficulty: 3,
    prompt:
      'Export `accessReview(grants, usage, people, now, { unusedMs, reviewEveryMs, writeRoles })`. Grants are `{ user, role, grantedAt, lastReviewedAt }` (`lastReviewedAt` may be null); usage events are `{ user, role, at, action }` with `action` `\'read\'` or `\'write\'`; `people` maps users to `{ active }`. For each grant (key `user:role`), the **window** is uses of that user and role with `at > now - unusedMs`. Apply the first matching rule:\n\n' +
      '1. The user is missing from `people` or not active: **revoke**.\n' +
      '2. No uses in the window and the grant is older than the window (`grantedAt <= now - unusedMs`): **revoke**. (Newer grants get a grace period.)\n' +
      '3. The role is in `writeRoles`, there are uses in the window, and none is a write: **downgrade**.\n' +
      '4. Never reviewed, or `now - lastReviewedAt > reviewEveryMs`: **recertify**.\n' +
      '5. Otherwise **keep**.\n\n' +
      'Return `{ revoke, downgrade, recertify, keep }`, each a sorted list of keys.',
    fn: 'accessReview',
    cases: casesFrom(reviewRef, [
      [AR_GRANTS, AR_USAGE, AR_PEOPLE, NOW, AR_OPTS],
      [AR_GRANTS, AR_USAGE, { ...AR_PEOPLE, gus: { active: true } }, NOW, { ...AR_OPTS, reviewEveryMs: 30 * DAY }],
      [[{ user: 'x', role: 'r', grantedAt: 0, lastReviewedAt: 0 }], [], {}, DAY, AR_OPTS],
    ]),
    starter: S('accessReview(grants, usage, people, now, { unusedMs, reviewEveryMs, writeRoles })'),
    solution: REVIEW_SRC,
    hints: ['Compute the window uses and the grace flag first, then walk the rules with `else if`.', '`people[g.user]?.active` handles a missing person.', 'Sort each list at the end.'],
    explanation: 'Driving reviews from usage turns a rubber-stamp exercise into a short, defensible list: Gus left, so his access goes; Dee has not used the support console in months; Ben holds a write-capable database role but only reads, so he gets a read role instead; Cy\'s grant is due for recertification. Eli\'s brand-new grant is protected by the grace period so a new joiner is not revoked before their first use.',
    skills: ['authorization'],
  }),
]);

// ---------- Lesson 2: compliance scope ----------

const PCI_SRC = code`
  export function pciScope(systems, flows) {
    const cde = new Set(systems.filter((s) => s.handlesCard).map((s) => s.id));
    for (const f of flows) if (f.data === 'pan') cde.add(f.to);
    const connected = new Set();
    for (const f of flows) {
      if (cde.has(f.from) && !cde.has(f.to)) connected.add(f.to);
      if (cde.has(f.to) && !cde.has(f.from)) connected.add(f.from);
    }
    const ids = systems.map((s) => s.id);
    return {
      cde: ids.filter((id) => cde.has(id)).sort(),
      connected: ids.filter((id) => connected.has(id)).sort(),
      outOfScope: ids.filter((id) => !cde.has(id) && !connected.has(id)).sort(),
    };
  }
`;
const pciRef = fromSrc(PCI_SRC, 'pciScope');

const PCI_SYSTEMS = [
  { id: 'checkout', handlesCard: true },
  { id: 'payments-svc', handlesCard: true },
  { id: 'card-vault', handlesCard: true },
  { id: 'orders-db', handlesCard: false },
  { id: 'logging', handlesCard: false },
  { id: 'admin-portal', handlesCard: false },
  { id: 'analytics', handlesCard: false },
  { id: 'email-svc', handlesCard: false },
];
const PCI_FLOWS = [
  { from: 'browser', to: 'checkout', data: 'pan' },
  { from: 'checkout', to: 'payments-svc', data: 'pan' },
  { from: 'payments-svc', to: 'card-vault', data: 'pan' },
  { from: 'payments-svc', to: 'provider', data: 'pan' },
  { from: 'checkout', to: 'orders-db', data: 'other' },
  { from: 'checkout', to: 'logging', data: 'other' },
  { from: 'payments-svc', to: 'logging', data: 'other' },
  { from: 'admin-portal', to: 'payments-svc', data: 'other' },
  { from: 'orders-db', to: 'analytics', data: 'other' },
  { from: 'orders-db', to: 'email-svc', data: 'other' },
];

const EVIDENCE_SRC = code`
  export function evidenceGaps(controls, artifacts, { fromDay, toDay }) {
    const LEN = { daily: 1, weekly: 7, monthly: 30, quarterly: 90 };
    const gaps = [];
    for (const c of controls) {
      const len = LEN[c.frequency];
      const have = new Set(artifacts
        .filter((a) => a.control === c.id && a.day >= fromDay && a.day < toDay)
        .map((a) => Math.floor((a.day - fromDay) / len)));
      const missing = [];
      for (let k = 0; fromDay + k * len < toDay; k++) if (!have.has(k)) missing.push(k);
      if (missing.length) gaps.push({ control: c.id, missing });
    }
    const unowned = controls.filter((c) => !c.owner).map((c) => c.id);
    return { gaps, unowned };
  }
`;
const evidenceRef = fromSrc(EVIDENCE_SRC, 'evidenceGaps');
const CONTROLS = [
  { id: 'access-review', frequency: 'quarterly', owner: 'security' },
  { id: 'backup-restore-test', frequency: 'monthly', owner: 'platform' },
  { id: 'vuln-scan', frequency: 'weekly', owner: '' },
  { id: 'oncall-handoff', frequency: 'daily', owner: 'sre' },
];
const ARTIFACTS = [
  { control: 'access-review', day: 10 },
  { control: 'access-review', day: 100 },
  { control: 'backup-restore-test', day: 5 },
  { control: 'backup-restore-test', day: 35 },
  { control: 'backup-restore-test', day: 125 },
  { control: 'backup-restore-test', day: 170 },
  ...Array.from({ length: 26 }, (_, i) => ({ control: 'vuln-scan', day: i * 7 + 2 })).filter((a) => a.day < 60 || a.day > 90),
  ...Array.from({ length: 180 }, (_, i) => ({ control: 'oncall-handoff', day: i })).filter((a) => a.day !== 44),
];

const VENDOR_SRC = code`
  export function vendorFindings(vendors) {
    const out = [];
    for (const v of vendors) {
      const issues = [];
      const pii = v.receives.includes('pii');
      const pan = v.receives.includes('pan');
      if (pii && !v.dpa) issues.push('no DPA');
      if (pan && !v.pciAoc) issues.push('no PCI attestation');
      if ((pii || pan || v.receives.includes('secrets')) && !v.soc2) issues.push('no SOC 2 report');
      if (issues.length) out.push({ name: v.name, issues });
    }
    return out;
  }
`;
const vendorRef = fromSrc(VENDOR_SRC, 'vendorFindings');
const VENDORS = [
  { name: 'payment-provider', receives: ['pan', 'pii'], dpa: true, soc2: true, pciAoc: true },
  { name: 'email-provider', receives: ['pii'], dpa: true, soc2: true, pciAoc: false },
  { name: 'log-saas', receives: ['logs', 'pii'], dpa: false, soc2: true, pciAoc: false },
  { name: 'ci-runner', receives: ['secrets'], dpa: false, soc2: false, pciAoc: false },
  { name: 'status-page', receives: ['public'], dpa: false, soc2: false, pciAoc: false },
  { name: 'call-center', receives: ['pan', 'pii'], dpa: false, soc2: false, pciAoc: false },
];

const SCOPE_CHANGE_SRC = code`
  function scope(systems, flows) {
    const cde = new Set(systems.filter((s) => s.handlesCard).map((s) => s.id));
    for (const f of flows) if (f.data === 'pan') cde.add(f.to);
    const connected = new Set();
    for (const f of flows) {
      if (cde.has(f.from) && !cde.has(f.to)) connected.add(f.to);
      if (cde.has(f.to) && !cde.has(f.from)) connected.add(f.from);
    }
    const ids = new Set(systems.map((s) => s.id));
    return { cde: new Set([...cde].filter((id) => ids.has(id))), connected: new Set([...connected].filter((id) => ids.has(id))) };
  }

  export function scopeAfterChange(systems, flows, changes) {
    let sys = systems.map((s) => ({ ...s }));
    let fl = flows.map((f) => ({ ...f }));
    for (const c of changes) {
      if (c.op === 'add-flow') fl.push({ from: c.from, to: c.to, data: c.data });
      else if (c.op === 'remove-flow') fl = fl.filter((f) => !(f.from === c.from && f.to === c.to));
      else if (c.op === 'tokenize') {
        sys = sys.map((s) => (s.id === c.system ? { ...s, handlesCard: false } : s));
        fl = fl.map((f) => (f.data === 'pan' && (f.from === c.system || f.to === c.system) ? { ...f, data: 'token' } : f));
      }
    }
    const before = scope(systems, flows);
    const after = scope(sys, fl);
    const inScope = (s, id) => s.cde.has(id) || s.connected.has(id);
    const ids = systems.map((s) => s.id);
    return {
      entered: ids.filter((id) => !inScope(before, id) && inScope(after, id)).sort(),
      left: ids.filter((id) => inScope(before, id) && !inScope(after, id)).sort(),
      downgraded: ids.filter((id) => before.cde.has(id) && !after.cde.has(id) && after.connected.has(id)).sort(),
      cdeBefore: before.cde.size,
      cdeAfter: after.cde.size,
      scopeBefore: before.cde.size + before.connected.size,
      scopeAfter: after.cde.size + after.connected.size,
    };
  }
`;
const scopeChangeRef = fromSrc(SCOPE_CHANGE_SRC, 'scopeAfterChange');

const compliance = lesson('compliance-scope', 'Answering compliance follow-ups: PCI scope, SOC 2 evidence, GDPR', `
## Compliance questions are architecture questions

In senior loops at companies selling to businesses, the interviewer may ask **"How do you keep PCI scope small?"**, **"We need SOC 2. What changes?"**, or **"How does this design handle GDPR?"** You are not expected to recite regulations. You are expected to show that compliance follows from architecture choices, and that you design to keep it cheap. Everything in this lesson is a **simplified model for reasoning, not legal advice**: real scope is decided with your assessor or counsel.

**PCI DSS scope** is roughly every system that stores, processes, or transmits cardholder data (the **cardholder data environment**, CDE), plus systems **connected** to it. Every in-scope system needs the full set of controls and assessment, so scope is cost. The biggest lever is **not touching card numbers at all**: the payment provider's hosted fields or redirect pages collect the card, and your systems only ever see a **token**. Network segmentation keeps the remaining CDE small.

**SOC 2** asks whether your controls exist *and* operated over a period (a Type II report covers months). Architecturally that means **evidence that produces itself**: access reviews recorded in a tool, deploy approvals in the pull request history, backup restore tests with logs. The failure mode is a control that exists on paper with gaps in its evidence.

**GDPR-style privacy** shows up as a data map (where personal data lives and flows), **processors** (vendors) under signed data processing agreements, and data subject rights. Deletion across systems is course 58's erasure lesson and residency is 58's multi-region lesson; cite them rather than redesigning them here.

> **How this comes up in the interview**
> - "How do you keep PCI scope small?" Hosted fields and tokens, segmentation, and a scope graph that shows what is connected.
> - "We need SOC 2." Automate evidence for the controls you already need; find gaps before the auditor does.
> - "What about vendors?" A data map with agreements and reports for every vendor that receives personal or card data.

### Worked example: scope as a graph

\`\`\`js
function pciScope(systems, flows) {
  const cde = new Set(systems.filter((s) => s.handlesCard).map((s) => s.id));
  for (const f of flows) if (f.data === 'pan') cde.add(f.to);       // receiving card data puts you in
  const connected = new Set();
  for (const f of flows) {
    if (cde.has(f.from) && !cde.has(f.to)) connected.add(f.to);     // CDE talks to you
    if (cde.has(f.to) && !cde.has(f.from)) connected.add(f.from);   // you talk to the CDE
  }
  // ... return cde, connected, and everything else as out of scope
}
\`\`\`

Line by line: start with systems that handle card data, add any system that receives a flow carrying it, then mark every system with a flow to or from the CDE as connected. In the checkout design used here, the logging cluster is connected because the payment service ships logs to it, and the admin portal is connected because it calls the payment service. That is why "we'll just send everything to the central log cluster" quietly pulls it into scope.

### Common mistakes

- Treating compliance as a checklist done at the end instead of a design input.
- Shipping full request bodies from payment services into shared logs, pulling log storage into scope.
- Writing policies with no automated evidence, then scrambling for screenshots before the audit.
- Making legal claims in an interview ("this makes us compliant"). Say what the design does to scope and evidence.
`, [
  quiz({
    slug: 'quiz-hosted-fields',
    prompt: 'Why does collecting card details with the payment provider\'s hosted fields shrink your PCI scope?',
    options: [
      'Card numbers go from the browser to the provider; your servers only see a token',
      'Hosted fields encrypt your own database automatically at rest',
      'PCI DSS does not apply to any company that uses a payment provider',
      'Tokens are shorter than card numbers, so they need less storage space',
    ],
    answer: 0,
    hints: ['What data do your systems still touch?'],
    explanation: 'Scope follows the data. If your servers never store, process, or transmit card numbers, most of your systems leave the cardholder data environment. Using a provider does not remove all obligations, which is why the explanation of scope stays modest.',
    skills: ['privacy-engineering'],
  }),
  flashcard({
    slug: 'card-soc2-types',
    front: 'What is the difference between a SOC 2 Type I and a Type II report?',
    back: '**Type I**: controls are designed appropriately at a point in time. **Type II**: controls **operated effectively over a period** (often several months), backed by evidence such as review records, approvals, and logs.',
    explanation: 'Type II is why evidence must be produced continuously and automatically, not assembled at audit time.',
  }),
  stepsEx({
    slug: 'worked-pci-scope',
    title: 'Keeping PCI scope small',
    prompt: 'Interviewer: **"Our checkout service receives card numbers from the browser and forwards them to the payment service, which calls the provider. Everything logs to a shared cluster. How do you keep PCI scope small?"**',
    steps: [
      { text: 'Draw the scope graph: checkout, the payment service, and the card vault touch card numbers, so they are the cardholder data environment. Anything that talks to them is connected.',
        question: 'Which shared system is quietly in scope?', options: ['The logging cluster, because checkout and the payment service ship logs to it', 'The marketing website', 'Employee laptops that never touch production, because they could reach the card form'], answer: 0 },
      { text: 'The log cluster, the orders database (written by checkout), and the admin portal (calls the payment service) are all connected. That is a lot of infrastructure to assess and harden.',
        question: 'What is the biggest single reduction?', options: ['Use the provider\'s hosted fields so checkout only receives a token', 'Add more firewalls around the log cluster, so the card numbers in the logs stay safe', 'Encrypt the orders database'], answer: 0 },
      { text: 'With hosted fields, card numbers go from the browser to the provider. Checkout handles tokens only, so it leaves the CDE, and the orders database is no longer connected to anything that handles cards.',
        question: 'What remains to do for the payment service and vault?', options: ['Segment them on their own network, send them a separate log pipeline that never receives card data, and restrict admin access', 'Nothing; the provider takes over all obligations', 'Merge them into checkout'], answer: 0 },
      { text: 'Segment what is left, give it its own log pipeline with redaction, and put admin access through just-in-time grants. Close with: "Scope went from most of the platform to two services, which is cheaper to secure and to assess. I would confirm the final scope with our assessor." The next challenge computes these before-and-after sets.' },
    ],
    hints: ['Graph, the hidden connected systems, the big lever, then what remains.'],
    explanation: 'The answer treats scope as a graph and reduces it structurally: stop touching card data, then segment what still does. It avoids legal certainty ("confirm with our assessor"), which is the right tone in an interview.',
    skills: ['privacy-engineering', 'threat-modeling'],
  }),
  fnEx({
    slug: 'pci-scope',
    title: 'Compute PCI scope',
    prompt: 'Export `pciScope(systems, flows)`. Systems are `{ id, handlesCard }`; flows are `{ from, to, data }` where `data` is `\'pan\'` (card numbers), `\'token\'`, or `\'other\'`, and endpoints may be outside `systems` (the browser, the provider). This is a simplified model.\n\n' +
      '- The **CDE** is every system with `handlesCard`, plus every system that receives a `\'pan\'` flow.\n' +
      '- A system is **connected** if it is not in the CDE and has any flow to or from a CDE system.\n' +
      '- Everything else in `systems` is **out of scope**.\n\n' +
      'Return `{ cde, connected, outOfScope }`, each a sorted list of ids from `systems`.',
    fn: 'pciScope',
    cases: casesFrom(pciRef, [[PCI_SYSTEMS, PCI_FLOWS], [PCI_SYSTEMS.map((s) => (s.id === 'checkout' ? { ...s, handlesCard: false } : s)), PCI_FLOWS.map((f) => (f.to === 'checkout' || f.from === 'checkout') && f.data === 'pan' ? { ...f, data: 'token' } : f)], [[{ id: 'a', handlesCard: false }, { id: 'b', handlesCard: false }, { id: 'c', handlesCard: false }], [{ from: 'browser', to: 'a', data: 'pan' }, { from: 'a', to: 'b', data: 'other' }, { from: 'provider', to: 'c', data: 'token' }]]]),
    starter: S('pciScope(systems, flows)'),
    solution: PCI_SRC,
    hints: ['Build the CDE set first; connected depends on it.', 'Only report ids that are in `systems`.'],
    explanation: 'Before the change, six of eight systems are in scope: three handle card data and three (logging, orders database, admin portal) are connected. Tokenizing at checkout moves checkout to connected and the orders database out of scope entirely, along with everything downstream of it.',
    skills: ['privacy-engineering', 'threat-modeling'],
    reviewOf: ref(M, 'compliance-scope', 'scope-after-change'),
  }),
  fnEx({
    slug: 'evidence-gaps',
    title: 'Find gaps in control evidence',
    prompt: 'Export `evidenceGaps(controls, artifacts, { fromDay, toDay })`. Controls are `{ id, frequency, owner }` with frequency `daily`, `weekly`, `monthly`, or `quarterly` (1, 7, 30, 90 days in this toy model). Artifacts are `{ control, day }`. Split `[fromDay, toDay)` into buckets of the control\'s length starting at `fromDay` (the last may be partial): bucket `k` covers `[fromDay + k * len, fromDay + (k + 1) * len)`. A bucket with no artifact for the control inside `[fromDay, toDay)` is missing.\n\n' +
      'Return `{ gaps, unowned }`: `gaps` lists `{ control, missing }` (bucket indexes, ascending) for controls with missing buckets, in input order; `unowned` lists ids of controls with an empty or missing owner, in input order.',
    fn: 'evidenceGaps',
    cases: casesFrom(evidenceRef, [[CONTROLS, ARTIFACTS, { fromDay: 0, toDay: 180 }], [CONTROLS, ARTIFACTS, { fromDay: 90, toDay: 180 }], [[{ id: 'w', frequency: 'weekly', owner: '' }, { id: 'd', frequency: 'daily', owner: 'ops' }], [{ control: 'w', day: 13 }, { control: 'd', day: 0 }, { control: 'd', day: 2 }, { control: 'd', day: 9 }], { fromDay: 0, toDay: 10 }]]),
    starter: S('evidenceGaps(controls, artifacts, { fromDay, toDay })'),
    solution: EVIDENCE_SRC,
    hints: ['A bucket index is `Math.floor((day - fromDay) / len)`.', 'Loop `k` while `fromDay + k * len < toDay`.'],
    explanation: 'This is how a Type II period goes wrong: the monthly restore test skipped two months, the weekly scan stopped for a month, the daily handoff missed a day, and the scanner has no owner, which is usually why it stopped. Finding these from your own records months before the audit is the point of automating evidence.',
    skills: ['observability'],
  }),
  fnEx({
    slug: 'vendor-findings',
    title: 'Review vendors that receive data',
    prompt: 'Export `vendorFindings(vendors)`. Each vendor is `{ name, receives, dpa, soc2, pciAoc }` where `receives` lists data kinds such as `\'pii\'`, `\'pan\'`, `\'secrets\'`, `\'logs\'`, `\'public\'`. For each vendor, in input order, collect issues in this order: `\'no DPA\'` (receives `pii` without a data processing agreement), `\'no PCI attestation\'` (receives `pan` without `pciAoc`), `\'no SOC 2 report\'` (receives `pii`, `pan`, or `secrets` without `soc2`). Return `[{ name, issues }]` for vendors with issues.',
    fn: 'vendorFindings',
    cases: casesFrom(vendorRef, [[VENDORS], [VENDORS.slice(0, 2)]]),
    starter: S('vendorFindings(vendors)'),
    solution: VENDOR_SRC,
    hints: ['Compute `pii` and `pan` booleans once per vendor.'],
    explanation: 'Vendors that receive personal or card data extend your scope: the log SaaS receives PII through unredacted logs and has no DPA, the CI runner holds production secrets with no assurance report, and the call center takes card numbers over the phone with nothing at all. The status page receives only public data, so it raises no findings, which is the point of classifying what each vendor receives.',
    skills: ['privacy-engineering'],
  }),
  outputEx({
    slug: 'output-pci-scope',
    title: 'What is in scope?',
    code: code`
      const handles = new Set(['checkout', 'payments']);
      const flows = [
        ['browser', 'checkout', 'pan'], ['checkout', 'payments', 'pan'], ['payments', 'vault', 'pan'],
        ['checkout', 'orders-db', 'other'], ['payments', 'logs', 'other'], ['orders-db', 'reports', 'other'],
      ];
      const cde = new Set(handles);
      for (const [, to, data] of flows) if (data === 'pan') cde.add(to);
      const connected = new Set();
      for (const [from, to] of flows) {
        if (cde.has(from) && !cde.has(to)) connected.add(to);
        if (cde.has(to) && !cde.has(from)) connected.add(from);
      }
      connected.delete('browser');
      console.log('cde: ' + [...cde].sort().join(', '));
      console.log('connected: ' + [...connected].sort().join(', '));
      console.log('reports in scope: ' + (cde.has('reports') || connected.has('reports')));`,
    hints: ['The vault receives card numbers; the reports system only talks to the orders database.'],
    explanation: 'The vault joins the CDE because it receives card numbers. The orders database and the log store are connected because CDE systems write to them. The reports system only reads from the orders database, which is not itself in the CDE, so in this simplified model it is out of scope. The browser is removed because it is not one of our systems.',
  }),
  parsonsEx({
    slug: 'parsons-connected',
    title: 'Systems connected to the CDE',
    prompt: 'Arrange the lines into `connectedSystems(cde, flows)`: the sorted ids outside the CDE set that have a flow to or from it.',
    lines: [
      'function connectedSystems(cde, flows) {',
      '  const touching = flows.filter((f) => cde.has(f.from) !== cde.has(f.to));',
      '  const ends = touching.flatMap((f) => [f.from, f.to]);',
      '  const outside = ends.filter((id) => !cde.has(id));',
      '  return [...new Set(outside)].sort();',
      '}',
    ],
    distractors: ['  const touching = flows.filter((f) => cde.has(f.from) && cde.has(f.to));'],
    hints: ['A flow touches the boundary when exactly one end is in the CDE.'],
    explanation: 'Keep flows with exactly one end in the CDE, collect both ends, drop the CDE side, and deduplicate. The distractor keeps flows inside the CDE, which by definition connect nothing new.',
    skills: ['privacy-engineering'],
  }),
  spotEx({
    slug: 'spot-connected-direction',
    title: 'The jump host is out of scope?',
    prompt: 'The admin jump host opens connections **into** the payment service (`{ from: \'jump-host\', to: \'payments-svc\' }`), yet the scope report lists it as out of scope. Systems that the CDE sends data to are reported correctly. Click the buggy line.',
    code: code`
      function pciScope(systems, flows) {
        const cde = new Set(systems.filter((s) => s.handlesCard).map((s) => s.id));
        for (const f of flows) if (f.data === 'pan') cde.add(f.to);
        const connected = new Set();
        for (const f of flows) {
          if (cde.has(f.from) && !cde.has(f.to)) connected.add(f.to);
        }
        const ids = systems.map((s) => s.id);
        return { cde: ids.filter((id) => cde.has(id)), connected: ids.filter((id) => connected.has(id)) };
      }`,
    bugLines: [6],
    hints: ['Connectivity works in both directions.'],
    explanation: 'Line 6 only follows flows **out of** the CDE. A system that connects into the CDE (an admin host, a monitoring poller) is just as connected; the condition must also add `f.from` when `f.to` is in the CDE. Jump hosts are exactly the systems assessors look at first.',
    skills: ['debugging', 'privacy-engineering'],
  }),
  matchEx({
    slug: 'match-audit-evidence',
    title: 'Auditor question to evidence',
    prompt: 'Match each auditor question with the evidence that answers it.',
    pairs: [
      ['Who had production access last quarter?', 'Access review records and grant logs'],
      ['Are changes reviewed before release?', 'Pull request approvals linked to deploys'],
      ['Can you restore from backup?', 'Logged restore tests with results'],
      ['Which vendors process personal data?', 'Data map with signed processing agreements'],
      ['How quickly is a user\'s data deleted?', 'Erasure runbook and completion records'],
    ],
    hints: ['Evidence is a record that a control operated, not a policy that says it should.'],
    explanation: 'Each answer is a system-generated record. If your architecture produces these as a side effect of normal work (tools, not spreadsheets), audits become a query instead of a project.',
  }),
  writtenEx({
    slug: 'written-soc2-changes',
    title: 'Mock answer: "we need SOC 2"',
    difficulty: 2,
    reviewOf: ref(M, 'compliance-scope', 'written-prove-no-access'),
    prompt: 'Interviewer: **"We are starting to sell to enterprises, and their security teams ask for a SOC 2 report. What changes in our architecture and in how we operate?"** Write your spoken answer (6 to 10 sentences). Avoid legal claims; focus on systems and evidence.',
    starter: 'Controls we probably need already:\n\nWhere evidence will come from:\n\nArchitecture changes:\n\nWhat I would do first:\n',
    solution:
      'Most of what SOC 2 asks for are controls we should have anyway, so the work is mostly making them consistent and producing evidence automatically. Access: single sign-on for every internal tool, just-in-time grants for production, and quarterly access reviews recorded in a tool rather than a spreadsheet. Change management: every production change goes through a pull request with an approval, and deploys are linked to those pull requests, so the evidence is the history itself. Operations: monitored backups with scheduled restore tests whose results are logged, an incident process with postmortems, and vulnerability scanning on a schedule with owners. Vendors: a data map of which vendors receive personal data, with agreements and their reports on file. Architecturally, I would centralize audit logs from admin actions and production access in a store with restricted write access and long retention, because many controls rely on it. A Type II report covers a period of months, so I would start collecting evidence early and run an internal readiness check to find gaps before the observation window. First steps: pick a compliance tool or a simple evidence repository, assign an owner per control, and fix the gaps that also matter for real security, like standing admin access.',
    rubric: [
      { id: 'mid-controls-list', label: 'Mid bar: names concrete control areas (access, change management, backups, incidents, vendors).' },
      { id: 'mid-evidence-automated', label: 'Mid bar: explains that evidence should come from systems (pull requests, grant logs, restore test logs).' },
      { id: 'mid-audit-logs', label: 'Mid bar: centralizes audit logs with restricted write access and retention.' },
      { id: 'mid-no-legal-claims', label: 'Mid bar: avoids legal certainty and focuses on what the system does.' },
      { id: 'senior-period', label: 'Senior bar: accounts for the Type II observation period and runs a readiness check early.' },
      { id: 'senior-ownership', label: 'Senior bar: assigns owners per control and prioritizes gaps that also reduce real risk.' },
    ],
    hints: ['Controls you need anyway, evidence from systems, then sequencing.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior framing treats compliance as a byproduct of good operations, sequenced around the observation period, with owners.',
    skills: ['observability', 'privacy-engineering'],
  }),
  writtenEx({
    slug: 'written-prove-no-access',
    title: 'Senior follow-up: prove nobody can read it',
    difficulty: 3,
    prompt: 'Interviewer: **"An enterprise customer\'s auditor asks you to demonstrate that no single engineer can read their users\' bank account numbers in production without an approved, logged reason. Walk me through the controls and the evidence you would show."** Write your spoken answer (8 to 12 sentences). Be honest about any gap.',
    starter: 'Where the data lives and how it is protected:\n\nPreventive controls:\n\nDetective controls:\n\nEvidence I would show:\n\nGaps and how I would close them:\n',
    solution:
      'I would start with where the data is: bank account numbers are tokenized at ingestion, and only the vault service can detokenize, through a role that no human account holds. The database stores tokens, so a database dump or an engineer with read access to the main database sees nothing useful. Preventive controls: detokenization for humans goes through the support tool\'s reveal action, which requires a ticket reference and a just-in-time grant approved by a second person; there is no standing role that allows it. Infrastructure access to the vault itself, including its keys in the KMS, is limited to a small group, requires approval, and uses short-lived credentials. Separation of duties means the people who can approve grants cannot also change the vault\'s access policy without review. Detective controls: every detokenize call, human or service, is logged with caller, reason, and time to an audit store that the vault team cannot edit, and alerts fire on reveal volume spikes or reveals without matching tickets. The evidence I would show is the access policy as code with its review history, the grant records with approver names for the period, a sample of reveal events joined to their tickets, the KMS key policy, and the quarterly access review sign-offs. I would also demonstrate it live: an engineer without a grant attempts a reveal and is denied, and the denial appears in the audit log. The honest gap to name is the small break-glass group with direct vault access; I would show that their use is alerted and reviewed, and if they have never been reviewed I would say so and give a date to fix it.',
    rubric: [
      { id: 'mid-tokenized', label: 'Mid bar: explains that the data is tokenized or encrypted so ordinary database access reveals nothing.' },
      { id: 'mid-preventive', label: 'Mid bar: describes preventive controls (no standing role, approved just-in-time grants, ticket reason).' },
      { id: 'mid-detective', label: 'Mid bar: describes detective controls (immutable audit log, alerts on unusual reveals).' },
      { id: 'senior-separation-of-duties', label: 'Senior bar: addresses separation of duties for the people who administer the vault, keys, and access policy.' },
      { id: 'senior-evidence-set', label: 'Senior bar: lists concrete evidence artifacts for the period and offers a live demonstration of a denied attempt.' },
      { id: 'senior-honest-gap', label: 'Senior bar: names a real residual gap (break-glass or key administrators) and how it is controlled or will be fixed.' },
    ],
    hints: ['Data protection, then prevent, detect, prove.', 'Who administers the thing that enforces the rule?'],
    explanation: 'Auditors and senior interviewers both probe the same weak point: the administrators of the control itself. Checking every Mid bar item is a solid mid-level answer; the Senior bar items cover separation of duties, concrete evidence including a live denial, and honesty about the remaining gap.',
    skills: ['privacy-engineering', 'senior-signals'],
  }),
  fnEx({
    slug: 'scope-after-change',
    title: 'Challenge: how does a change move PCI scope?',
    difficulty: 3,
    prompt:
      'Export `scopeAfterChange(systems, flows, changes)` using the scope rules from `pciScope` (CDE = `handlesCard` systems plus receivers of `\'pan\'` flows; connected = non-CDE systems with a flow to or from the CDE; only ids in `systems` count). Apply `changes` in order to **copies** of the inputs:\n\n' +
      '- `{ op: \'add-flow\', from, to, data }` adds a flow.\n' +
      '- `{ op: \'remove-flow\', from, to }` removes every flow from `from` to `to`.\n' +
      '- `{ op: \'tokenize\', system }` sets that system\'s `handlesCard` to false and turns every `\'pan\'` flow into or out of it into a `\'token\'` flow.\n\n' +
      'Return `{ entered, left, downgraded, cdeBefore, cdeAfter, scopeBefore, scopeAfter }`: ids that became in scope (CDE or connected), ids that left scope, ids that moved from the CDE to connected (all sorted), and the CDE and total in-scope counts before and after.',
    fn: 'scopeAfterChange',
    cases: casesFrom(scopeChangeRef, [
      [PCI_SYSTEMS, PCI_FLOWS, [{ op: 'tokenize', system: 'checkout' }]],
      [PCI_SYSTEMS, PCI_FLOWS, [{ op: 'add-flow', from: 'card-vault', to: 'analytics', data: 'other' }]],
      [PCI_SYSTEMS, PCI_FLOWS, [{ op: 'tokenize', system: 'checkout' }, { op: 'remove-flow', from: 'checkout', to: 'logging' }, { op: 'add-flow', from: 'payments-svc', to: 'email-svc', data: 'pan' }]],
      [PCI_SYSTEMS, PCI_FLOWS, []],
    ]),
    starter: S('scopeAfterChange(systems, flows, changes)'),
    solution: SCOPE_CHANGE_SRC,
    hints: ['Write a `scope(systems, flows)` helper that returns CDE and connected sets, and call it on the original and the changed copies.', 'Copy with `map((x) => ({ ...x }))` before applying changes, so the inputs are untouched.', 'An id is in scope if it is in either set.'],
    explanation: 'Treating scope as a function of the architecture lets you price a change before making it. Tokenizing checkout removes the orders database from scope and downgrades checkout to connected; a nightly export from the vault to analytics pulls analytics into scope; and an engineer who adds a card-number flow to the email service makes it part of the CDE. Saying "that change adds N systems to scope" in a design review is a concrete argument that reviewers remember.',
    skills: ['privacy-engineering', 'threat-modeling'],
  }),
]);

export default module_(M, 'Operator Access, Audit, and Compliance Scope', [operatorAccess, compliance]);
