import { writtenEx } from '../_lib.mjs';
import { t, has } from './_sec.mjs';
import { DIAG, REVIEW_PII, DEBUG_STUFFING, EST_SMS, QUIZ } from './added.mjs';
import { UPGRADES } from './senior.mjs';
import tenantIsolation from './tenant-isolation.mjs';

// Wave 15 core shape for Security Architecture (c17b). Each core lesson's core set: the lesson's quiz, one code
// item, one design item (a diagram, a diff review, a debugging session or the lesson's written mock answer), an
// explain-back that states one key idea and its "why", and the derived prediction item. applyCore(course) adds the
// new multi-tenancy lesson to the authorization module, the new items, the core picks, the retrievals that open the
// authorization module, the senior "upgrade this answer" items and the mutation-test cases.

const explain = ({ slug, title, prompt, solution, rubric, hints, explanation, skills }) => {
  if (solution.length < 200 || solution.length > 350) throw new Error(`security-architecture ${slug}: model answer is ${solution.length} characters (200-350)`);
  if (rubric.length < 2 || rubric.length > 3) throw new Error(`security-architecture ${slug}: 2-3 rubric bullets`);
  return writtenEx({ slug, title, prompt, solution, rubric, hints, explanation, skills, starter: '', difficulty: 2, tier: 'core' });
};
const r = (id, label) => ({ id, label });

const EXPLAIN_BACKS = {
  'threat-modeling/trust-boundaries': explain({
    slug: 'explain-trust-boundaries', title: 'Explain: trust boundaries on the diagram',
    prompt: 'In 2–3 sentences, explain what a trust boundary is on a design diagram and what every arrow that crosses one needs.',
    solution: 'A trust boundary is where the level of trust changes: internet to edge, app to data, your system to a vendor or another tenant. Every arrow that crosses one needs authentication, authorization and input validation on the receiving side, plus encryption in transit. Security follow-ups start from that walk.',
    rubric: [r('definition', 'Defines a trust boundary as a change in trust level, with examples.'),
      r('controls', 'Says each crossing needs authentication, authorization, validation and TLS.'),
      r('why-diagram', 'Says security questions start from the diagram you drew, so the crossings are where to look.')],
    hints: ['Where does untrusted data enter?'], explanation: 'Walking the crossings is the fastest structured answer to "how would you secure this?".', skills: ['threat-modeling'],
  }),
  'threat-modeling/stride-lite': explain({
    slug: 'explain-stride-lite', title: 'Explain: STRIDE in five minutes',
    prompt: 'In 2–3 sentences, explain how you threat-model a design in five minutes with STRIDE, and why you keep only the top two threats.',
    solution: 'Walk the elements and crossings asking the six STRIDE questions: spoofing, tampering, repudiation, information disclosure, denial of service and elevation of privilege. Rank what you find by likelihood times impact and keep the top two for the design, because a list of everything fixes nothing.',
    rubric: [r('stride', 'Names the six STRIDE categories applied to elements and crossings.'),
      r('rank', 'Ranks by likelihood and impact and keeps the top threats.'),
      r('why-structure', 'Says a fast, structured, prioritized pass is the senior signal (an unranked list prioritizes nothing).')],
    hints: ['What do you do with twenty threats?'], explanation: 'Structure plus a ranking turns a security discussion into two concrete design changes.', skills: ['threat-modeling'],
  }),
  'authorization/authz-models': explain({
    slug: 'explain-authz-models', title: 'Explain: RBAC, ABAC and relationships',
    prompt: 'In 2–3 sentences, explain when RBAC, ABAC and relationship-based access each fit, and what usually forces the move away from RBAC.',
    solution: 'RBAC fits fixed job functions (admin, billing). ABAC adds attributes such as tenant, department or record state to the decision. Relationship-based access fits sharing: "editor of this document" via groups and folders. Sharing features force the move, because roles per resource explode into hundreds of roles.',
    rubric: [r('fit', 'Matches each model to its use: fixed roles, attributes, sharing relationships.'),
      r('role-explosion', 'Names role explosion from per-resource roles as the sign to move.'),
      r('why-sharing', 'Says sharing features are what force the choice.')],
    hints: ['What does a role named editor-project-17 tell you?'], explanation: 'Interviewers ask which model and why; the answer follows from whether access depends on the user, the attributes or the relationship to the resource.', skills: ['authorization'],
  }),
  'authorization/authz-placement': explain({
    slug: 'explain-authz-placement', title: 'Explain: where authorization runs',
    prompt: 'In 2–3 sentences, explain where authorization checks should run in a multi-service design, and why lists and exports need special care.',
    solution: 'The gateway can check identity and coarse scopes, but only the service that owns the data can check fine-grained permissions, so enforcement lives there with one shared policy. Lists, search and exports must filter by permission inside the query, or results and counts leak what the user may not see.',
    rubric: [r('placement', 'Puts fine-grained checks in the data-owning service; the gateway does coarse checks only.'),
      r('lists', 'Filters lists, search and exports by permission inside the query.'),
      r('why-gateway', 'Says gateway-only checks fail on internal calls and list endpoints leak.')],
    hints: ['Which checks need the document itself?'], explanation: 'Centralize the policy, distribute the enforcement, and treat every list as a set of authorization decisions.', skills: ['authorization'],
  }),
  'authorization/tenant-isolation': explain({
    slug: 'explain-tenant-isolation', title: 'Explain: tenant isolation on every path',
    prompt: 'In 2–3 sentences, explain where cross-tenant leaks happen even with a scoped repository, and what a second layer adds.',
    solution: 'Leaks come from paths that bypass the repository: global unique indexes, hand-written report and admin queries, cache keys, search queries, exports and jobs without the tenant id. Row-level security under a non-owner role adds a second layer: a forgotten filter returns nothing instead of every tenant.',
    rubric: [r('bypasses', 'Names the bypasses: indexes, reports or admin queries, caches, search, exports or jobs.'),
      r('second-layer', 'Explains row-level security as defense in depth (with a non-owner role).'),
      r('why-incidents', 'Says cross-tenant incidents come from side paths, not the main scoped query.')],
    hints: ['Which code does not go through the repository?'], explanation: 'Tenant isolation is a property of every copy and every path, not of one function.', skills: ['multi-tenancy'],
  }),
  'keys-secrets/secret-rotation': explain({
    slug: 'explain-rotation', title: 'Explain: rotation with overlap',
    prompt: 'In 2–3 sentences, explain how to rotate a secret or signing key without downtime, and where secrets should live.',
    solution: 'Run two keys at once: publish the new one so verifiers accept it, switch signing, and retire the old one only after the longest token or cache lifetime has passed. Secrets come from a secrets manager at runtime, never from code, images or CI logs, so a leak is a rotation, not an outage.',
    rubric: [r('overlap', 'Describes overlapping validity: publish, switch, retire after the lifetime.'),
      r('storage', 'Keeps secrets in a secrets manager, out of code, images and logs.'),
      r('why-leak', 'Says rotation after a leak must not cause an outage.')],
    hints: ['What happens to tokens signed a minute before the switch?'], explanation: 'Overlap is the whole trick; the retire time is set by the longest-lived thing signed with the old key.', skills: ['secrets'],
  }),
  'keys-secrets/envelope-encryption': explain({
    slug: 'explain-envelope', title: 'Explain: envelope encryption and blind indexes',
    prompt: 'In 2–3 sentences, explain envelope encryption and how a blind index lets you search an encrypted field.',
    solution: 'Each value is encrypted with a data key, and the data key is stored wrapped by a master key that never leaves the KMS, so bulk data stays out of the KMS and rotating the master key only rewraps small keys. A blind index stores an HMAC of the normalized value for exact-match search.',
    rubric: [r('envelope', 'Explains data keys wrapped by a KMS master key.'),
      r('blind-index', 'Explains a blind index as an HMAC of the normalized value for equality search.'),
      r('why-pii', 'Says it meets PII and per-tenant key requirements without sending all data through the KMS.')],
    hints: ['What does rotating the master key touch?'], explanation: 'Envelope encryption is how real systems encrypt at scale; the blind index answers "but support needs to search".', skills: ['encryption'],
  }),
  'abuse-edge/account-abuse': explain({
    slug: 'explain-progressive-friction', title: 'Explain: progressive friction',
    prompt: 'In 2–3 sentences, explain why login abuse is defended with layered, progressive friction instead of one wall, and name the layers.',
    solution: 'Credential stuffing uses real passwords from other breaches, spread thinly across many IPs, so no single rule stops it without hurting real users. Layer rate limits, a risk score (accounts per IP, new device, reputation), then CAPTCHA, then MFA or an email code, raising friction only as risk rises.',
    rubric: [r('why-one-wall', 'Says one wall either misses spread-out attacks or blocks real users.'),
      r('layers', 'Names the layers: rate limits, risk signals, CAPTCHA, MFA or email codes.'),
      r('progressive', 'Raises friction with the risk score rather than for everyone.')],
    hints: ['What does a per-IP limit do against 12,000 IPs?'], explanation: 'Abuse is a constant cost; the design keeps it cheap for users and expensive for attackers.', skills: ['abuse-prevention'],
  }),
  'abuse-edge/ssrf': explain({
    slug: 'explain-egress-control', title: 'Explain: egress control for user URLs',
    prompt: 'In 2–3 sentences, explain why fetching a user-supplied URL needs more than a check when the URL is saved.',
    solution: 'DNS answers change and targets redirect, so a URL that resolved to a public address at registration can reach an internal service or the cloud metadata endpoint at delivery. Check the resolved address on every request and redirect hop, and send from an egress proxy that cannot reach internal ranges.',
    rubric: [r('rebinding', 'Says DNS can change and redirects can point inside after the first check.'),
      r('every-request', 'Re-checks the resolved IP on every request and redirect hop.'),
      r('why-depth', 'Adds a network-level egress proxy as defense in depth.')],
    hints: ['What can change between registration and delivery?'], explanation: 'SSRF defense has to hold at the moment of the request, which is why the network layer matters.', skills: ['security'],
  }),
  'governance/operator-access': explain({
    slug: 'explain-operator-access', title: 'Explain: least privilege for humans',
    prompt: 'In 2–3 sentences, explain how operator access to customer data should work, and why reads are audited too.',
    solution: 'Engineers get just-in-time grants tied to a ticket, scoped to one customer, approved by someone else and expiring in hours, with break-glass for emergencies that is reviewed afterwards. Reads are audited as well as writes, because customers and regulators ask who looked at their data.',
    rubric: [r('jit', 'Describes just-in-time, scoped, approved, expiring access with reviewed break-glass.'),
      r('reads', 'Audits sensitive reads, not only writes.'),
      r('why-customers', 'Says enterprise customers and regulators ask who accessed their data.')],
    hints: ['What would a customer\'s security review ask?'], explanation: 'Standing admin access is the risk; scoped, time-boxed and visible access is the design.', skills: ['security'],
  }),
  'governance/compliance-scope': explain({
    slug: 'explain-compliance-scope', title: 'Explain: shrinking compliance scope',
    prompt: 'In 2–3 sentences, explain how design choices shrink PCI scope, and where SOC 2 evidence should come from.',
    solution: 'Scope follows the card number: any system that stores, processes or transmits it, or connects to one that does, is in scope. Hosted fields and tokens keep the number at the provider, shrinking scope to almost nothing. SOC 2 evidence comes from systems (access reviews, CI logs), not spreadsheets.',
    rubric: [r('scope-rule', 'States that scope follows the card data and its connected systems.'),
      r('tokenize', 'Uses hosted fields or tokenization to keep card data out.'),
      r('why-cost', 'Says scope drives audit cost, and system-generated evidence keeps audits cheap.')],
    hints: ['Which systems ever see the card number?'], explanation: 'The cheapest compliance is the scope you designed out.', skills: ['compliance'],
  }),
};

// New items, inserted before the lesson's first written item.
const ADDED = {
  'threat-modeling/trust-boundaries': [DIAG.fileSharing],
  'keys-secrets/envelope-encryption': [REVIEW_PII],
  'abuse-edge/account-abuse': [DEBUG_STUFFING, EST_SMS, QUIZ.spendCap],
  'governance/compliance-scope': [DIAG.pciScope],
};

const OPENERS = {
  'authorization/authz-models': {
    items: [QUIZ.idor, QUIZ.permissions],
    recap: '**What you already know.** Every request is authorized on the server by scoping the query to what the caller owns, and handlers call one permission function instead of checking role names ([Web Security & Auth: authorization](/lesson/auth-flows/authorization/ownership-and-guards), [roles and permissions](/lesson/auth-flows/authorization/roles-permissions)). This lesson is about what sits behind that function when access depends on attributes and on sharing.\n\n',
  },
};

// Core picks: one code item, plus the lesson's written mock answer where that is the design item.
const CORE = {
  'threat-modeling/trust-boundaries': ['boundary-crossings'],
  'threat-modeling/stride-lite': ['prioritize-threats', 'written-top-risks'],
  'authorization/authz-models': ['expand-userset', 'written-shared-docs-permissions'],
  'authorization/authz-placement': ['filter-authorized', 'written-where-enforced'],
  'keys-secrets/secret-rotation': ['rotation-gaps', 'written-store-rotate'],
  'keys-secrets/envelope-encryption': ['envelope-encrypt'],
  'abuse-edge/account-abuse': ['stuffing-detector'],
  'abuse-edge/ssrf': ['allowed-target', 'written-import-from-url'],
  'governance/operator-access': ['grant-active', 'written-3am-access'],
  'governance/compliance-scope': ['pci-scope'],
};

const DB = "process.removeAllListeners('warning');";
const EXTRA_TESTS = {
  'threat-modeling/stride-lite/threat-model': [
    t('a log store keeps repudiation in its threats', `${has('threatModel')} assert.deepStrictEqual(mod.threatModel({ zones: { a: 0 }, elements: [{ id: 'log', type: 'store', zone: 'a', isLog: true, impact: 5, controls: ['integrity', 'encryption', 'rate-limit'] }], flows: [] }), [{ target: 'log', category: 'R', risk: 20 }]);`)],
  'authorization/authz-models/parse-tuple': [
    t('a type with an empty name is not a typed id', `${has('parseTuple')} assert.equal(mod.parseTuple('doc:plan#viewer@user:'), null); assert.equal(mod.parseTuple('doc:plan#viewer@:ana'), null);`)],
  'authorization/authz-models/abac-check': [
    t('gte and lte include the boundary', `${has('abacCheck')} assert.deepStrictEqual(mod.abacCheck([{ id: 'a', effect: 'allow', action: 'read', when: [{ attr: 'subject.level', op: 'gte', value: 2 }, { attr: 'subject.age', op: 'lte', value: 30 }] }], { subject: { level: 2, age: 30 }, action: 'read' }), { decision: 'allow', by: 'a' });`)],
  'authorization/authz-models/rebac-check': [
    t('a tuple-to-userset rewrite follows only this object\'s tuples', `${has('check')}
      const tuples = [{ object: 'doc:b', relation: 'parent', user: 'folder:x' }, { object: 'folder:x', relation: 'viewer', user: 'user:ana' }];
      const rewrites = { doc: { viewer: ['this', { from: 'parent', computed: 'viewer' }] } };
      assert.equal(mod.check(tuples, rewrites, 'doc:a', 'viewer', 'user:ana'), false);
      assert.equal(mod.check(tuples, rewrites, 'doc:b', 'viewer', 'user:ana'), true);`)],
  'authorization/authz-placement/check-at-version': [
    t('a replica exactly at the token version answers', `${has('checkAtVersion')} assert.deepStrictEqual(mod.checkAtVersion([{ v: 1, op: 'add', object: 'd', relation: 'r', user: 'u' }], 1, 1, 'd', 'r', 'u'), { allowed: true, at: 1 });`)],
  'authorization/authz-placement/revocation-window': [
    t('pushing gains nothing when its lag is not below the TTL; meeting the SLA exactly counts', `${has('revocationWindow')}
      assert.deepStrictEqual(mod.revocationWindow({ layers: [{ name: 'x', ttlMs: 1000, push: false, pushLagMs: 5000 }] }, 10), { worstCaseMs: 1000, dominant: 'x', meetsSla: false, switchToPush: [], worstAfterMs: 1000, meetsAfter: false });
      assert.deepStrictEqual(mod.revocationWindow({ layers: [{ name: 'a', ttlMs: 1000, push: false, pushLagMs: null }] }, 1000), { worstCaseMs: 1000, dominant: 'a', meetsSla: true, switchToPush: [], worstAfterMs: 1000, meetsAfter: true });`)],
  'keys-secrets/secret-rotation/rotation-gaps': [
    t('coverage that reaches the end exactly has no gap', `${has('rotationGaps')} assert.deepStrictEqual(mod.rotationGaps([{ kid: 'a', verifyFrom: 0, signFrom: 0, signUntil: 50, verifyUntil: 100 }, { kid: 'b', verifyFrom: 0, signFrom: 60, signUntil: null, verifyUntil: null }], { tokenTtl: 10, from: 0, to: 50 }), { noSigner: [], earlyExpiry: [], unpublished: [] });`)],
  'keys-secrets/secret-rotation/dual-user-rotation': [
    t('touching the active user is reported first', `${has('dualUserCheck')} assert.deepStrictEqual(mod.dualUserCheck([{ op: 'switch', user: 'app_a' }, { op: 'set-password', user: 'app_a' }], 'app_a'), { ok: false, step: 1, rule: 'touches active user' });`)],
  'keys-secrets/secret-rotation/plan-rotation': [
    t('a signer that starts exactly now, a key that expires exactly now, and frozen input', `${has('planRotation')}
      const keys = Object.freeze([Object.freeze({ kid: 'k1', verifyFrom: 0, signFrom: 100, signUntil: null, verifyUntil: null }), Object.freeze({ kid: 'old', verifyFrom: 0, signFrom: 0, signUntil: 100, verifyUntil: 100 })]);
      assert.deepStrictEqual(mod.planRotation(keys, { now: 100, tokenTtl: 10, overlap: 5, newKid: 'k2' }), [
        { kid: 'k1', verifyFrom: 0, signFrom: 100, signUntil: 105, verifyUntil: 115 },
        { kid: 'k2', verifyFrom: 100, signFrom: 105, signUntil: null, verifyUntil: null }]);`)],
  'keys-secrets/envelope-encryption/redact-logs': [
    t('works on frozen input', `${has('redact')} const v = Object.freeze({ a: Object.freeze({ token: 's', n: 1 }), list: Object.freeze([Object.freeze({ email: 'x' })]) });
      assert.deepStrictEqual(mod.redact(v, { token: 'secret', email: 'pii', n: 'public' }), { a: { token: '[REDACTED]', n: 1 }, list: [{ email: '[PII]' }] });`)],
  'abuse-edge/account-abuse/risk-score': [
    t('the thresholds are inclusive', `${has('riskScore')} assert.deepStrictEqual(mod.riskScore({ distinctAccountsIp1h: 20, failedLoginsIp1h: 10, newDevice: false, impossibleTravel: false, ipReputation: 'good', breachedPassword: false }), { score: 60, reasons: ['many accounts from one ip', 'many failures from one ip'] });`)],
  'abuse-edge/account-abuse/friction-for': [
    t('each band starts at its threshold', `${has('frictionFor')} const plain = { mfaEnrolled: true, trustedDevice: false };
      assert.equal(mod.frictionFor(30, plain), 'captcha'); assert.equal(mod.frictionFor(60, plain), 'mfa'); assert.equal(mod.frictionFor(85, plain), 'block');`)],
  'abuse-edge/account-abuse/evaluate-logins': [
    t('an attempt exactly one hour earlier is outside the window', `${has('evaluateLogins')}
      const attempts = [{ t: 0, ip: 'i', account: 'a', device: 'd', passwordOk: false, bot: false }, { t: 3600000, ip: 'i', account: 'b', device: 'd', passwordOk: true, bot: false }];
      const res = mod.evaluateLogins(attempts, { score: (s) => ({ score: s.failedLoginsIp1h > 0 ? 90 : 0 }), friction: (s) => (s >= 85 ? 'block' : 'allow'), reputation: {}, mfa: [] });
      assert.deepStrictEqual(res, { outcomes: [{ friction: 'allow', outcome: 'failed' }, { friction: 'allow', outcome: 'success' }], takeovers: 0, legitChallenged: 0 });`)],
  'abuse-edge/ssrf/is-private-ip': [
    t('an octet of 255 is valid', `${has('isPrivateIp')} assert.equal(mod.isPrivateIp('8.8.8.255'), false);`)],
  'abuse-edge/ssrf/allowed-target': [
    t('checks run in order: scheme before credentials, host before DNS', `${has('allowedTarget')}
      assert.deepStrictEqual(mod.allowedTarget('ftp://u:p@example.com/x', ['93.184.216.34'], { ports: [443, 80] }, () => false), { ok: false, reason: 'scheme' });
      assert.deepStrictEqual(mod.allowedTarget('https://files.internal/x', [], { ports: [443], denyHosts: ['internal'] }, () => false), { ok: false, reason: 'host' });`)],
  'governance/operator-access/grant-active': [
    t('a grant revoked exactly now is no longer active', `${has('grantActive')} assert.equal(mod.grantActive([{ id: 'g', user: 'u', scope: 's', start: 0, end: 100, approvedBy: 'm', revokedAt: 50 }], 'u', 's', 50), null);`)],
  'governance/operator-access/impersonation-allowed': [
    t('consent starts at its grant time', `${has('impersonationAllowed')} assert.deepStrictEqual(mod.impersonationAllowed({ agent: 'a', agentRole: 'support', customer: 'c', mode: 'view', ticket: 'T' }, { customer: 'c', grantedAt: 10, expiresAt: 20, modes: ['view'], revoked: false }, 10), { allowed: true, audit: { agent: 'a', customer: 'c', mode: 'view', ticket: 'T', at: 10, expiresAt: 20 } });`)],
  'governance/operator-access/break-glass-findings': [
    t('limits reached exactly are not findings', `${has('breakGlass')}
      const events = [{ type: 'open', id: 'a', user: 'x', at: 0 }, { type: 'close', id: 'a', at: 10 }, { type: 'open', id: 'b', user: 'y', at: 0 }, { type: 'close', id: 'b', at: 5 }, { type: 'review', id: 'b', reviewer: 'z', at: 25 }];
      assert.deepStrictEqual(mod.breakGlass(events, 30, { maxSessionMs: 10, reviewSlaMs: 20 }), []);`)],
  'governance/operator-access/access-review': [
    t('a grant exactly at the grace boundary is not in grace; one read-only use downgrades', `${has('accessReview')}
      const grants = [{ user: 'u', role: 'r', grantedAt: 0, lastReviewedAt: null }, { user: 'w', role: 'admin', grantedAt: 0, lastReviewedAt: 90 }];
      const usage = [{ user: 'w', role: 'admin', at: 95, action: 'read' }];
      assert.deepStrictEqual(mod.accessReview(grants, usage, { u: { active: true }, w: { active: true } }, 100, { unusedMs: 100, reviewEveryMs: 1000, writeRoles: ['admin'] }), { revoke: ['u:r'], downgrade: ['w:admin'], recertify: [], keep: [] });`)],
  'governance/compliance-scope/evidence-gaps': [
    t('an artifact on the end day does not fill the last period', `${has('evidenceGaps')} assert.deepStrictEqual(mod.evidenceGaps([{ id: 'scan', frequency: 'weekly', owner: 'sec' }], [{ control: 'scan', day: 1 }, { control: 'scan', day: 10 }], { fromDay: 0, toDay: 10 }), { gaps: [{ control: 'scan', missing: [1] }], unowned: [] });`)],
  'governance/compliance-scope/scope-after-change': [
    t('tokenizing one system leaves other card flows alone', `${has('scopeAfterChange')} ${DB}
      const res = mod.scopeAfterChange([{ id: 'a', handlesCard: true }, { id: 'b', handlesCard: true }, { id: 'c', handlesCard: false }], [{ from: 'browser', to: 'a', data: 'pan' }, { from: 'b', to: 'c', data: 'pan' }], [{ op: 'tokenize', system: 'a' }]);
      assert.equal(res.cdeBefore, 3); assert.equal(res.cdeAfter, 2);`)],
};

export function applyCore(course) {
  const authz = course.modules.find((m) => m.id === 'authorization');
  if (!authz) throw new Error('security-architecture: no authorization module');
  if (!authz.lessons.some((l) => l.id === tenantIsolation.id)) authz.lessons = [...authz.lessons, tenantIsolation];
  const used = new Set();
  const seen = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    const added = ADDED[key] ?? [];
    if (added.length) {
      const at = l.exercises.findIndex((e) => e.type === 'written');
      const i = at < 0 ? l.exercises.length : at;
      l.exercises = [...l.exercises.slice(0, i), ...added, ...l.exercises.slice(i)];
    }
    if (EXPLAIN_BACKS[key]) l.exercises = [...l.exercises, EXPLAIN_BACKS[key]];
    l.exercises = [...l.exercises, ...(UPGRADES[key] ?? [])];
    for (const slug of CORE[key] ?? []) {
      const ex = l.exercises.find((e) => e.id === slug);
      if (!ex) throw new Error(`security-architecture: no exercise ${key}/${slug} to mark core`);
      ex.tier = 'core';
    }
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${key}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra]; used.add(`${key}/${ex.id}`); }
    }
    const opener = OPENERS[key];
    if (opener) {
      l.exercises = [...opener.items, ...l.exercises];
      l.explanation = opener.recap + l.explanation.replace(/^\s+/, '');
    }
    const ids = new Set();
    for (const ex of l.exercises) { if (ids.has(ex.id)) throw new Error(`security-architecture: duplicate ${key}/${ex.id}`); ids.add(ex.id); }
    seen.add(key);
  }
  for (const key of [...Object.keys(ADDED), ...Object.keys(CORE), ...Object.keys(EXPLAIN_BACKS), ...Object.keys(OPENERS), ...Object.keys(UPGRADES)])
    if (!seen.has(key)) throw new Error(`security-architecture: unknown lesson ${key}`);
  const unused = Object.keys(EXTRA_TESTS).filter((k) => !used.has(k));
  if (unused.length) throw new Error(`security-architecture: EXTRA_TESTS for unknown exercises: ${unused.join(', ')}`);
  return course;
}
