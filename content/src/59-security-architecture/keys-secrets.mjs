import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, fromSrc, casesFrom } from './_sec.mjs';

const M = 'keys-secrets';
const MIN = 60000;

// ---------- Lesson 1: secret rotation ----------

const GAPS_SRC = code`
  export function rotationGaps(keys, { tokenTtl, publishLag = 0, from, to }) {
    const spans = keys
      .map((k) => [k.signFrom, k.signUntil === null ? Infinity : k.signUntil])
      .sort((a, b) => a[0] - b[0]);
    const noSigner = [];
    let cur = from;
    for (const [s, e] of spans) {
      if (cur >= to) break;
      if (s > cur) noSigner.push([cur, Math.min(s, to)]);
      cur = Math.max(cur, e);
    }
    if (cur < to) noSigner.push([cur, to]);
    const earlyExpiry = [];
    for (const k of keys) {
      if (k.verifyUntil === null) continue;
      if (k.signUntil === null) earlyExpiry.push({ kid: k.kid, gapMs: null });
      else if (k.verifyUntil < k.signUntil + tokenTtl) earlyExpiry.push({ kid: k.kid, gapMs: k.signUntil + tokenTtl - k.verifyUntil });
    }
    const unpublished = keys.filter((k) => k.signFrom < k.verifyFrom + publishLag).map((k) => k.kid);
    return { noSigner, earlyExpiry, unpublished };
  }
`;
const gapsRef = fromSrc(GAPS_SRC, 'rotationGaps');

const KEYRING_OK = [
  { kid: 'k1', verifyFrom: 0, signFrom: 10 * MIN, signUntil: 100 * MIN, verifyUntil: 120 * MIN },
  { kid: 'k2', verifyFrom: 90 * MIN, signFrom: 100 * MIN, signUntil: null, verifyUntil: null },
];
const KEYRING_BAD = [
  { kid: 'k1', verifyFrom: 0, signFrom: 10 * MIN, signUntil: 100 * MIN, verifyUntil: 105 * MIN },
  { kid: 'k2', verifyFrom: 101 * MIN, signFrom: 102 * MIN, signUntil: 200 * MIN, verifyUntil: 230 * MIN },
  { kid: 'k3', verifyFrom: 150 * MIN, signFrom: 210 * MIN, signUntil: null, verifyUntil: 400 * MIN },
];

const DUAL_SRC = code`
  export function dualUserCheck(steps, active) {
    let draining = null;
    const verified = new Set([active]);
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      if (s.op === 'set-password' || s.op === 'revoke') {
        if (s.user === active) return { ok: false, step: i, rule: 'touches active user' };
        if (s.user === draining) return { ok: false, step: i, rule: 'old connections still use it' };
        verified.delete(s.user);
      } else if (s.op === 'verify') {
        verified.add(s.user);
      } else if (s.op === 'switch') {
        if (!verified.has(s.user)) return { ok: false, step: i, rule: 'switch before verify' };
        draining = active;
        active = s.user;
      } else if (s.op === 'wait-drain') {
        draining = null;
      }
    }
    return { ok: true, active };
  }
`;
const dualRef = fromSrc(DUAL_SRC, 'dualUserCheck');

const GOOD_RUNBOOK = [
  { op: 'set-password', user: 'app_b' },
  { op: 'verify', user: 'app_b' },
  { op: 'switch', user: 'app_b' },
  { op: 'wait-drain' },
  { op: 'set-password', user: 'app_a' },
];

const INVENTORY_SRC = code`
  export function secretInventory(secrets, now, policy) {
    const out = [];
    for (const s of secrets) {
      const issues = [];
      if (!policy.allowedLocations.includes(s.location)) issues.push('bad location');
      if (now - s.rotatedAt > policy.maxAgeMs) issues.push('overdue');
      if (!s.owner) issues.push('no owner');
      if (issues.length) out.push({ name: s.name, issues });
    }
    return out;
  }
`;
const inventoryRef = fromSrc(INVENTORY_SRC, 'secretInventory');
const DAY = 86400000;
const SECRETS = [
  { name: 'db-app-password', location: 'secrets-manager', rotatedAt: 10 * DAY, owner: 'platform' },
  { name: 'stripe-api-key', location: 'env-file-in-repo', rotatedAt: 80 * DAY, owner: 'payments' },
  { name: 'webhook-signing', location: 'secrets-manager', rotatedAt: 5 * DAY, owner: '' },
  { name: 'legacy-ftp', location: 'container-image', rotatedAt: 0, owner: null },
  { name: 'jwt-signing', location: 'kms', rotatedAt: 95 * DAY, owner: 'identity' },
];

const PLAN_SRC = code`
  export function planRotation(keys, { now, tokenTtl, overlap, newKid }) {
    const signing = keys.filter((k) => k.signFrom <= now && (k.signUntil === null || now < k.signUntil));
    if (!signing.length) throw new Error('no active signer');
    const current = signing.reduce((a, b) => (b.signFrom > a.signFrom ? b : a));
    const switchAt = now + overlap;
    const out = [];
    for (const k of keys) {
      if (k.verifyUntil !== null && k.verifyUntil <= now) continue;
      if (k === current) {
        const mustVerify = switchAt + tokenTtl;
        out.push({ ...k, signUntil: switchAt, verifyUntil: k.verifyUntil === null ? mustVerify : Math.max(k.verifyUntil, mustVerify) });
      } else {
        out.push({ ...k });
      }
    }
    out.push({ kid: newKid, verifyFrom: now, signFrom: switchAt, signUntil: null, verifyUntil: null });
    return out.sort((a, b) => a.signFrom - b.signFrom);
  }
`;

const rotation = lesson('secret-rotation', 'Secrets management and zero-downtime rotation', `
## Where secrets live, and how they change

Secrets interviews ask two things: **"How do you store API keys and passwords?"** and **"How do you rotate them without downtime?"**

**Storage.** Secrets live in a secrets manager or KMS, are fetched at runtime by a service identity with narrowly scoped access, and are never in the repository, the container image, or CI logs. **Secret sprawl** (the same password copied into five config files) is what makes rotation scary, so the first step is an inventory: where each secret lives, who owns it, and when it was last rotated. Better still are **short-lived credentials**: a workload identity that exchanges for a database credential valid for an hour removes most rotation work.

**Rotation with overlapping validity.** You cannot switch every verifier and signer at the same instant, so rotation is a schedule:

1. **Publish** the new key for verification (the \`kid\` appears in the key set). Wait until verifiers' caches have it.
2. **Switch** signing to the new key.
3. **Keep verifying** the old key until every token it signed has expired: \`verifyUntil >= signUntil + tokenTtl\`.
4. **Retire** the old key.

Courses 20 (the keyring drills \`sign-with-kid\`, \`verify-with-keyring\`, \`rotate-keyring\`) and 38 (\`verifier-keyring\`) built how a verifier picks a key by \`kid\`. This lesson checks the **schedule**: are there moments with no signer, tokens that stop verifying before they expire, or keys used before anyone can verify them?

Databases get the **dual-user pattern**: two database users (\`app_a\`, \`app_b\`). Change the password of the one the app is *not* using, verify it, switch the app to it, wait for old connections to drain, and only then touch the first user. Webhook secrets get a similar overlap: sign with both secrets for a while so receivers can switch on their own schedule.

> **How this comes up in the interview**
> - "Where do your secrets live?" A secrets manager, runtime fetch by service identity, an inventory with owners.
> - "How do you rotate without downtime?" Overlap: publish, switch, keep verifying for one token lifetime, retire.
> - "What if a key leaks?" The same schedule compressed: switch immediately and accept that some sessions are logged out.

### Worked example: tokens that stop verifying too early

\`\`\`js
for (const k of keys) {
  if (k.verifyUntil === null) continue;                    // verifies forever: fine
  if (k.signUntil === null) report(k.kid, null);           // signs forever but stops verifying
  else if (k.verifyUntil < k.signUntil + tokenTtl)         // last token outlives verification
    report(k.kid, k.signUntil + tokenTtl - k.verifyUntil);
}
\`\`\`

Line by line: a key that verifies forever cannot cause early expiry. A key that still signs with no end date but has a verification end date will eventually issue tokens nobody can verify. Otherwise the last token this key signs is issued just before \`signUntil\` and lives \`tokenTtl\` more, so verification must last at least that long. With a 15-minute token lifetime, a key that stops signing at 10:00 must verify until 10:15; if it is retired at 10:05, users signed in between 9:50 and 10:00 are logged out early. Times in these drills are injected numbers (milliseconds), never the real clock.

### Common mistakes

- Switching signing and publishing the new key at the same moment, so verifiers with a cached key set reject new tokens.
- Retiring the old key at the switch instead of one token lifetime later.
- Rotating the password of the database user the app is currently connected as.
- Treating rotation as a yearly ceremony instead of an automated, routine operation; the first rotation should not happen during an incident.
`, [
  quiz({
    slug: 'quiz-secret-storage',
    prompt: 'Where should a service\'s production database password come from?',
    options: [
      'A secrets manager, fetched at runtime by the service\'s own identity',
      'An environment file committed to the repository',
      'Baked into the container image at build time',
      'A shared, access-restricted spreadsheet the on-call team keeps current',
    ],
    answer: 0,
    hints: ['Which option can be rotated and audited without a rebuild?'],
    explanation: 'A secrets manager gives access control, audit, and rotation without redeploying. Repositories, images, and spreadsheets copy the secret into places you cannot revoke or audit, which is exactly how secret sprawl starts.',
    skills: ['secrets-management'],
  }),
  flashcard({
    slug: 'card-overlap-rule',
    front: 'When rotating a token signing key, until when must the old key stay verifiable?',
    back: 'Until **signUntil + tokenTtl**: the last token it signed was issued just before it stopped signing and stays valid for one more token lifetime.',
    explanation: 'Also publish the new key for verification before it starts signing, so verifiers\' caches are ready.',
  }),
  stepsEx({
    slug: 'worked-webhook-secret',
    title: 'Rotating a webhook signing secret',
    prompt: 'Interviewer: **"You sign outgoing webhooks with a shared secret per customer. A customer asks you to rotate it. How do you do that without breaking their receiver?"**',
    steps: [
      { text: 'The receiver verifies each delivery with the secret it has. If you switch secrets instantly, every delivery fails until the customer deploys the new secret.',
        question: 'What should deliveries look like during the transition?', options: ['Carry two signatures, one per secret, so either verifies', 'Be paused until the customer confirms the new secret by email', 'Be sent unsigned'], answer: 0 },
      { text: 'Generate the new secret, show it to the customer once, and start sending a signature header with **both** signatures (for example `v1=<old>,v1=<new>`). The customer\'s receiver keeps working with the old secret and can switch whenever it deploys.',
        question: 'When can you stop signing with the old secret?', options: ['When the customer confirms, or after a stated grace period such as 7 days', 'Immediately after generating the new one, so the leaked secret stops working at once', 'Never'], answer: 0 },
      { text: 'End the overlap on confirmation or after a grace period you announced, then delete the old secret. Track it per customer: "secret 2 active since day X; secret 1 expires day Y".',
        question: 'What changes if the old secret leaked?', options: ['Shorten the overlap to hours and tell the customer it is urgent', 'Nothing; keep the 7-day grace period', 'Keep signing with the leaked secret only, until every customer has the new one'], answer: 0 },
      { text: 'A leak compresses the same schedule: the overlap protects availability, but its length is a security trade-off. Saying both halves ("normally a week; for a leak, hours, and we accept some failed deliveries that we retry later") is the complete answer. Course 42 covers how receivers verify signatures.' },
    ],
    hints: ['Both secrets valid at once, then a deliberate end to the overlap.'],
    explanation: 'Zero-downtime rotation always means a period where both credentials are valid. The design questions are how long that overlap is, who ends it, and how a leak changes that trade-off.',
    skills: ['secrets-management'],
  }),
  fnEx({
    slug: 'rotation-gaps',
    title: 'Audit a key rotation schedule',
    prompt: 'Export `rotationGaps(keys, { tokenTtl, publishLag = 0, from, to })`. Each key is `{ kid, verifyFrom, signFrom, signUntil, verifyUntil }` in milliseconds; `signUntil` and `verifyUntil` may be `null`, meaning open-ended. A key **signs** at `t` when `signFrom <= t < signUntil`. Return:\n\n' +
      '- `noSigner`: the `[start, end]` intervals inside `[from, to)` where no key signs, in time order.\n' +
      '- `earlyExpiry`: in input order, keys with a non-null `verifyUntil` that is earlier than `signUntil + tokenTtl`, as `{ kid, gapMs }` (`gapMs` is the shortfall). A key with `signUntil: null` but a non-null `verifyUntil` gets `gapMs: null`.\n' +
      '- `unpublished`: kids of keys that start signing before `verifyFrom + publishLag` (verifiers may not have them yet).',
    fn: 'rotationGaps',
    cases: casesFrom(gapsRef, [
      [KEYRING_OK, { tokenTtl: 15 * MIN, publishLag: 5 * MIN, from: 10 * MIN, to: 300 * MIN }],
      [KEYRING_BAD, { tokenTtl: 15 * MIN, publishLag: 5 * MIN, from: 10 * MIN, to: 300 * MIN }],
      [[{ kid: 'solo', verifyFrom: 0, signFrom: 0, signUntil: 50, verifyUntil: 60 }], { tokenTtl: 10, from: 0, to: 100 }],
    ]),
    starter: S('rotationGaps(keys, { tokenTtl, publishLag = 0, from, to })'),
    solution: GAPS_SRC,
    hints: ['For `noSigner`, sort signing spans by start and sweep a cursor forward.', 'Treat a `null` end as `Infinity` while sweeping; the gaps you return are clipped to `to`.'],
    explanation: 'The healthy keyring publishes k2 ten minutes before it signs and keeps k1 verifiable twenty minutes after it stops signing, so every list is empty. The broken keyring shows every failure: two windows with no signer (2 and 10 minutes), k1 retired 10 minutes early, k2 signing a minute after being published, and k3 that will eventually stop verifying its own fresh tokens.',
    skills: ['secrets-management'],
    reviewOf: ref(M, 'secret-rotation', 'plan-rotation'),
  }),
  fnEx({
    slug: 'dual-user-rotation',
    title: 'Check a database credential runbook',
    prompt: 'Export `dualUserCheck(steps, active)` for the dual-user pattern. `active` is the database user the app connects as at the start (for example `\'app_a\'`). Steps are `{ op, user? }` with `op` one of `set-password`, `verify`, `switch`, `wait-drain`, `revoke`. Walk them in order and return the **first** violation as `{ ok: false, step: <index>, rule }`:\n\n' +
      '- `set-password` or `revoke` on the active user: `\'touches active user\'`.\n' +
      '- `set-password` or `revoke` on the previous user after a `switch` and before `wait-drain`: `\'old connections still use it\'`.\n' +
      '- `switch` to a user that has not been verified since its last `set-password` (the starting active user counts as verified): `\'switch before verify\'`.\n\n' +
      'A `switch` makes the old active user the draining one; `wait-drain` clears it. With no violation, return `{ ok: true, active }`.',
    fn: 'dualUserCheck',
    cases: casesFrom(dualRef, [
      [GOOD_RUNBOOK, 'app_a'],
      [[{ op: 'set-password', user: 'app_a' }], 'app_a'],
      [[{ op: 'set-password', user: 'app_b' }, { op: 'switch', user: 'app_b' }], 'app_a'],
      [[{ op: 'set-password', user: 'app_b' }, { op: 'verify', user: 'app_b' }, { op: 'switch', user: 'app_b' }, { op: 'revoke', user: 'app_a' }], 'app_a'],
      [[...GOOD_RUNBOOK, { op: 'verify', user: 'app_a' }, { op: 'switch', user: 'app_a' }, { op: 'wait-drain' }], 'app_a'],
    ]),
    starter: S('dualUserCheck(steps, active)'),
    solution: DUAL_SRC,
    hints: ['Track three things: the active user, the draining user, and which users are verified.', 'Setting a password un-verifies that user.'],
    explanation: 'The pattern works because at every moment the app holds a credential that is known to work, and nobody changes a credential that live connections still use. The checker turns the runbook into rules you can say out loud: never touch the active user, verify before switching, and drain before reusing the old one.',
    skills: ['secrets-management'],
  }),
  fnEx({
    slug: 'secret-inventory',
    title: 'Inventory secret sprawl',
    prompt: 'Export `secretInventory(secrets, now, policy)`. Each secret is `{ name, location, rotatedAt, owner }`; `policy` is `{ maxAgeMs, allowedLocations }`. For each secret, in input order, collect issues in this order: `\'bad location\'` (location not allowed), `\'overdue\'` (`now - rotatedAt > maxAgeMs`), `\'no owner\'` (owner is empty or missing). Return `[{ name, issues }]` for secrets with at least one issue.',
    fn: 'secretInventory',
    cases: casesFrom(inventoryRef, [
      [SECRETS, 100 * DAY, { maxAgeMs: 90 * DAY, allowedLocations: ['secrets-manager', 'kms'] }],
      [SECRETS, 20 * DAY, { maxAgeMs: 30 * DAY, allowedLocations: ['secrets-manager', 'kms', 'env-file-in-repo'] }],
    ]),
    starter: S('secretInventory(secrets, now, policy)'),
    solution: INVENTORY_SRC,
    hints: ['Collect issues per secret, then keep only secrets that have some.'],
    explanation: 'An inventory turns "we should rotate secrets" into a worklist: the payments API key sits in the repository, the FTP password is baked into an image with no owner, and the webhook secret has nobody to page when it needs rotating. Ownership is the issue people forget, and it decides whether rotation ever happens.',
    skills: ['secrets-management'],
  }),
  outputEx({
    slug: 'output-early-expiry',
    title: 'When the old key retires too soon',
    code: code`
      const MIN = 60000;
      const tokenTtl = 15 * MIN;
      const keys = [
        { kid: 'k1', signUntil: 600 * MIN, verifyUntil: 605 * MIN },
        { kid: 'k2', signUntil: 900 * MIN, verifyUntil: 915 * MIN },
        { kid: 'k3', signUntil: 1200 * MIN, verifyUntil: 1260 * MIN },
      ];
      for (const k of keys) {
        const lastExpiry = k.signUntil + tokenTtl;
        const shortMin = (lastExpiry - k.verifyUntil) / MIN;
        console.log(k.kid + ': ' + (shortMin > 0 ? 'logs users out ' + shortMin + ' min early' : 'ok'));
      }`,
    hints: ['Compare `signUntil + tokenTtl` with `verifyUntil`.'],
    explanation: 'k1 stops verifying 5 minutes after it stops signing, but its last tokens live 15 minutes, so users are logged out 10 minutes early. k2 verifies exactly one token lifetime past its last signature, and k3 keeps a comfortable margin.',
  }),
  parsonsEx({
    slug: 'parsons-early-expiry',
    title: 'Early-expiry report',
    prompt: 'Arrange the lines into `earlyExpiry(keys, tokenTtl)`: report keys whose verification ends before their last token expires, ignoring open-ended keys.',
    lines: [
      'function earlyExpiry(keys, tokenTtl) {',
      '  return keys',
      '    .filter((k) => k.signUntil !== null && k.verifyUntil !== null)',
      '    .map((k) => ({ kid: k.kid, gapMs: k.signUntil + tokenTtl - k.verifyUntil }))',
      '    .filter((r) => r.gapMs > 0);',
      '}',
    ],
    distractors: ['    .map((k) => ({ kid: k.kid, gapMs: k.signFrom + tokenTtl - k.verifyUntil }))'],
    hints: ['The second filter reads a field the map creates.'],
    explanation: 'First drop open-ended keys, then compute each key\'s shortfall from its last signing moment, then keep the positive ones. The distractor measures from `signFrom`, which would only protect tokens issued in the key\'s first minutes.',
    skills: ['secrets-management'],
  }),
  spotEx({
    slug: 'spot-retire-at-switch',
    title: 'Logged out after every rotation',
    prompt: 'Right after every key rotation, some users are logged out: tokens signed by the old key in the minutes before the switch stop verifying at the switch, although they are valid for 15 more minutes. Click the buggy line.',
    code: code`
      function rotate(current, now, overlap, tokenTtl, newKid) {
        const switchAt = now + overlap;
        const next = { kid: newKid, verifyFrom: now, signFrom: switchAt, signUntil: null, verifyUntil: null };
        const old = { ...current, signUntil: switchAt, verifyUntil: switchAt };
        return [old, next];
      }`,
    bugLines: [4],
    hints: ['How long must the old key keep verifying after its last signature?'],
    explanation: 'Line 4 ends verification at the same moment signing ends. The old key must verify until `switchAt + tokenTtl`, one full token lifetime after its last signature. Note that `tokenTtl` is passed in and never used, which is the clue.',
    skills: ['secrets-management', 'debugging'],
  }),
  fillEx({
    slug: 'fill-rotation-terms',
    title: 'Rotation vocabulary',
    mode: 'text',
    prompt: 'Fill each blank with the missing word.',
    template: 'A signing key must stay verifiable until it stops signing plus one token ___. Publish the new key before it signs so verifiers\' ___ can refresh. Databases rotate with ___ users so one always works.',
    blanks: [['lifetime', 'ttl', 'life'], ['caches', 'cache'], ['two', 'dual', '2']],
    hints: ['Think about the last token, cached key sets, and the dual-user pattern.'],
    explanation: 'Overlap covers the last token\'s lifetime, publishing early covers cached key sets, and two database users let you change one credential while the other carries traffic.',
    skills: ['secrets-management'],
  }),
  matchEx({
    slug: 'match-rotation-approach',
    title: 'Secret to rotation approach',
    prompt: 'Match each kind of secret with the rotation approach that avoids downtime.',
    pairs: [
      ['Token signing key', 'Publish new kid first, verify old until tokens expire'],
      ['Database password', 'Two database users: switch, then drain'],
      ['Webhook signing secret', 'Send signatures from both secrets for a while'],
      ['Service cloud credentials', 'Short-lived credentials from workload identity'],
      ['Customer API key', 'Issue a second key; customer revokes the first'],
    ],
    hints: ['Who holds the other side of each secret?'],
    explanation: 'Every approach keeps two valid credentials for a while; they differ in who controls the switch. Short-lived credentials avoid most rotation entirely, which is why they are the strongest answer where available.',
  }),
  writtenEx({
    slug: 'written-store-rotate',
    title: 'Mock answer: storing and rotating secrets',
    difficulty: 2,
    prompt: 'Interviewer: **"Your service talks to Postgres, Stripe, and an email provider. How do you store those credentials, and how do you rotate them without downtime?"** Write your spoken answer (6 to 10 sentences).',
    starter: 'Where they live and who can read them:\n\nDatabase credential rotation:\n\nThird-party API key rotation:\n\nInventory and ownership:\n',
    solution:
      'All three credentials live in a secrets manager, encrypted with a KMS key, and the service fetches them at startup and on a refresh interval using its own workload identity, which only has access to its own secrets. Nothing goes in the repository, the image, or environment files on developer laptops. For Postgres I would prefer short-lived credentials issued per instance if the platform supports it; otherwise I use the dual-user pattern: change the password of the user the app is not using, verify a connection, switch the app to that user through a config refresh, wait for old connections to drain, and only then rotate the other user. For Stripe and the email provider, most providers allow two active keys, so I create a new key, store it as the current version, let instances pick it up, watch error rates, and revoke the old key after a day. Every secret has an owner and a rotation schedule in an inventory, and rotation is automated so it is routine rather than an incident. If a key leaks, the same steps run immediately with a shorter overlap, and we accept a brief error spike.',
    rubric: [
      { id: 'mid-secrets-manager', label: 'Mid bar: stores credentials in a secrets manager or KMS-backed store, fetched at runtime, never in code or images.' },
      { id: 'mid-scoped-access', label: 'Mid bar: restricts each service to its own secrets through its identity.' },
      { id: 'mid-db-rotation', label: 'Mid bar: describes a zero-downtime database rotation (dual users or short-lived credentials).' },
      { id: 'mid-provider-overlap', label: 'Mid bar: uses two active provider keys with an overlap before revoking the old one.' },
      { id: 'senior-inventory-owner', label: 'Senior bar: adds an inventory with owners and automated, routine rotation.' },
      { id: 'senior-leak-path', label: 'Senior bar: explains how the plan compresses for a leaked key and what cost is accepted.' },
    ],
    hints: ['Storage, then rotation per credential type, then ownership.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior signal is treating rotation as an automated, owned process with a known emergency path.',
    skills: ['secrets-management'],
  }),
  codeEx({
    slug: 'plan-rotation',
    title: 'Challenge: plan a gap-free key rotation',
    difficulty: 3,
    prompt:
      'Export `planRotation(keys, { now, tokenTtl, overlap, newKid })` returning a **new** keyring (do not mutate the input) in the key shape from `rotationGaps`.\n\n' +
      '1. The **current signer** is the key signing at `now` (latest `signFrom` if several). If none, throw `Error(\'no active signer\')`.\n' +
      '2. `switchAt = now + overlap`. Add `{ kid: newKid, verifyFrom: now, signFrom: switchAt, signUntil: null, verifyUntil: null }`: published now, signing after the overlap.\n' +
      '3. The current signer stops signing at `switchAt` and verifies until at least `switchAt + tokenTtl` (keep a later existing `verifyUntil`; replace `null`).\n' +
      '4. Drop keys whose `verifyUntil` is not null and `<= now` (already retired). Keep the others unchanged.\n' +
      '5. Return the keys sorted by `signFrom`.\n\n' +
      'The tests check the result with a reference `rotationGaps` using `publishLag = overlap`: all three lists must be empty from `now` onward.',
    starter: S('planRotation(keys, { now, tokenTtl, overlap, newKid })'),
    solution: PLAN_SRC,
    tests: [
      t('a gap-free plan from a healthy keyring', `${has('planRotation')}
        const MIN = 60000;
        ${GAPS_SRC.replace('export function', 'function')}
        const keys = [
          { kid: 'k0', verifyFrom: 0, signFrom: 0, signUntil: 50 * MIN, verifyUntil: 70 * MIN },
          { kid: 'k1', verifyFrom: 40 * MIN, signFrom: 50 * MIN, signUntil: null, verifyUntil: null },
        ];
        const now = 100 * MIN;
        const plan = mod.planRotation(keys, { now, tokenTtl: 15 * MIN, overlap: 10 * MIN, newKid: 'k2' });
        assert.deepStrictEqual(plan.map((k) => k.kid), ['k1', 'k2']);
        assert.deepStrictEqual(rotationGaps(plan, { tokenTtl: 15 * MIN, publishLag: 10 * MIN, from: now, to: now + 300 * MIN }),
          { noSigner: [], earlyExpiry: [], unpublished: [] });`),
      t('exact handoff fields', `${has('planRotation')}
        const MIN = 60000;
        const keys = [{ kid: 'k1', verifyFrom: 0, signFrom: 0, signUntil: null, verifyUntil: null }];
        const plan = mod.planRotation(keys, { now: 30 * MIN, tokenTtl: 15 * MIN, overlap: 5 * MIN, newKid: 'k2' });
        assert.deepStrictEqual(plan, [
          { kid: 'k1', verifyFrom: 0, signFrom: 0, signUntil: 35 * MIN, verifyUntil: 50 * MIN },
          { kid: 'k2', verifyFrom: 30 * MIN, signFrom: 35 * MIN, signUntil: null, verifyUntil: null },
        ]);
        assert.equal(keys[0].signUntil, null, 'the input keyring must not be mutated');`),
      t('keeps a later verifyUntil and handles a scheduled successor', `${has('planRotation')}
        const MIN = 60000;
        ${GAPS_SRC.replace('export function', 'function')}
        const keys = [
          { kid: 'a', verifyFrom: 0, signFrom: 20 * MIN, signUntil: 200 * MIN, verifyUntil: 500 * MIN },
          { kid: 'old', verifyFrom: 0, signFrom: 0, signUntil: 10 * MIN, verifyUntil: 20 * MIN },
        ];
        const plan = mod.planRotation(keys, { now: 100 * MIN, tokenTtl: 15 * MIN, overlap: 10 * MIN, newKid: 'b' });
        assert.deepStrictEqual(plan.find((k) => k.kid === 'a'), { kid: 'a', verifyFrom: 0, signFrom: 20 * MIN, signUntil: 110 * MIN, verifyUntil: 500 * MIN });
        assert.equal(plan.some((k) => k.kid === 'old'), false, 'retired keys are dropped');
        const gaps = rotationGaps(plan, { tokenTtl: 15 * MIN, publishLag: 10 * MIN, from: 100 * MIN, to: 1000 * MIN });
        assert.deepStrictEqual(gaps, { noSigner: [], earlyExpiry: [], unpublished: [] });
        assert.throws(() => mod.planRotation([{ kid: 'z', verifyFrom: 0, signFrom: 500 * MIN, signUntil: null, verifyUntil: null }], { now: 0, tokenTtl: 1, overlap: 1, newKid: 'y' }), /no active signer/);`),
    ],
    hints: ['Find the current signer with a filter, then pick the latest `signFrom` with `reduce`.', 'Copy every key you keep (`{ ...k }`) so the input is untouched.', 'Handing off at exactly `switchAt` (old `signUntil`, new `signFrom`) leaves no signing gap.'],
    explanation: 'The plan encodes the whole rotation in four timestamps: publish now, switch after the overlap that verifiers need to fetch the new key, keep verifying the old key one token lifetime past the switch, and drop what is already retired. Grading with `rotationGaps` rather than one exact answer checks the property that matters: from now on, someone can always sign, and every token verifies until it expires.',
    skills: ['secrets-management'],
  }),
]);

// ---------- Lesson 2: envelope encryption, tokenization, blind indexes ----------

const CRYPTO_HELPERS = code`
  function seal(key, iv, plaintext) {
    const c = createCipheriv('aes-256-gcm', key, iv);
    const data = Buffer.concat([c.update(plaintext), c.final()]);
    return { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
  }

  function open(key, blob) {
    try {
      const d = createDecipheriv('aes-256-gcm', key, Buffer.from(blob.iv, 'base64'));
      d.setAuthTag(Buffer.from(blob.tag, 'base64'));
      return Buffer.concat([d.update(Buffer.from(blob.data, 'base64')), d.final()]);
    } catch {
      return null;
    }
  }
`;

const ENVELOPE_SRC = "import { createCipheriv, createDecipheriv } from 'node:crypto';\n\n" + CRYPTO_HELPERS + '\n\n' + code`
  export function envelopeEncrypt(plaintext, { kek, kekId, dek, dekIv, dataIv }) {
    return {
      kekId,
      wrappedDek: seal(kek, dekIv, dek),
      blob: seal(dek, dataIv, Buffer.from(plaintext, 'utf8')),
    };
  }

  export function envelopeDecrypt(record, keks) {
    const kek = keks[record.kekId];
    if (!kek) return null;
    const dek = open(kek, record.wrappedDek);
    if (!dek) return null;
    const plain = open(dek, record.blob);
    return plain ? plain.toString('utf8') : null;
  }
`;

const REWRAP_SRC = "import { createCipheriv, createDecipheriv } from 'node:crypto';\n\n" + CRYPTO_HELPERS + '\n\n' + code`
  export function rewrapAll(records, { oldKekId, oldKek, newKekId, newKek, ivFor }) {
    let rewrapped = 0;
    let skipped = 0;
    const failed = [];
    const out = records.map((r, i) => {
      if (r.kekId !== oldKekId) {
        skipped++;
        return r;
      }
      const dek = open(oldKek, r.wrappedDek);
      if (!dek) {
        failed.push(r.id);
        return r;
      }
      rewrapped++;
      return { ...r, kekId: newKekId, wrappedDek: seal(newKek, ivFor(i), dek) };
    });
    return { records: out, rewrapped, skipped, failed };
  }
`;

// Test-side helpers (plain strings so they can be embedded in test bodies).
const TEST_CRYPTO = "const { createCipheriv, createDecipheriv, createHmac } = await import('node:crypto');\n" + CRYPTO_HELPERS + '\n';

const REDACT_SRC = code`
  export function redact(value, classification, { unknown = 'keep' } = {}) {
    if (Array.isArray(value)) return value.map((v) => redact(v, classification, { unknown }));
    if (value === null || typeof value !== 'object') return value;
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const cls = classification[k];
      if (cls === 'secret') out[k] = '[REDACTED]';
      else if (cls === 'pii') out[k] = '[PII]';
      else if (v !== null && typeof v === 'object') out[k] = redact(v, classification, { unknown });
      else if (cls === 'public') out[k] = v;
      else out[k] = unknown === 'redact' ? '[REDACTED]' : v;
    }
    return out;
  }
`;

const envelope = lesson('envelope-encryption', 'Envelope encryption, tokenization, and blind indexes', `
## Protecting fields, not just disks

"How do you store PII?" is rarely answered by "the disk is encrypted". Disk encryption protects a stolen drive; it does nothing against a leaked database dump, an over-broad analytics export, or a log line. Field-level techniques do:

- **Envelope encryption.** Each record (or tenant) gets a random **data encryption key (DEK)** that encrypts the field. The DEK is stored next to the ciphertext, **wrapped** (encrypted) by a **key encryption key (KEK)** that lives in a KMS and never leaves it. Reading means one KMS call to unwrap the DEK, then local decryption. Benefits: the KMS never sees bulk data, you can cache unwrapped DEKs for a few minutes to stay within the KMS call budget, and **rotating the KEK only rewraps DEKs**: the data itself is not re-encrypted.
- **Per-tenant keys** give isolation (one tenant's key cannot decrypt another's data) and make **crypto-shredding** possible: destroy a tenant's key and their data becomes unreadable everywhere, backups included. Course 58 (Production Architecture, the erasure lesson's \`createShredder\` drill) builds that; here it is a design option to name.
- **Blind index.** Encrypted fields cannot be searched. Store \`HMAC(normalize(value), indexKey)\` in an indexed column and look up by computing the same HMAC. It supports **equality only**, and it leaks which rows share a value.
- **Tokenization.** Replace the value with a random token everywhere; only a small, heavily guarded vault maps tokens back. Most systems handle only tokens, which shrinks what is in scope for audits (the compliance lesson uses this).
- **Redaction** at the logging edge keeps PII out of logs, traces, and error reports, where it otherwise spreads silently.

These drills use **real AES-256-GCM and HMAC-SHA256 from node:crypto**, but with fixed test keys and IVs (\`Buffer.alloc(32, 1)\`, \`Buffer.alloc(12, 2)\`) so results are deterministic. That is a **test-only** device: reusing an IV with the same GCM key in production breaks its security. Real code uses \`randomBytes(12)\` per encryption and keys from a KMS.

> **How this comes up in the interview**
> - "How do you store SSNs or phone numbers?" Field encryption with envelope keys, a blind index for lookup, tokenization if most systems never need the value.
> - "How do you rotate the master key?" Rewrap DEKs under the new KEK; data stays as is.
> - "Can support search by email?" Blind index on a normalized email; full value shown only through an audited path.

### Worked example: decrypting an envelope

\`\`\`js
function envelopeDecrypt(record, keks) {
  const kek = keks[record.kekId];              // which master key wrapped this DEK?
  if (!kek) return null;
  const dek = open(kek, record.wrappedDek);    // in production: one KMS Decrypt call
  if (!dek) return null;                       // wrong key or tampered wrapper
  const plain = open(dek, record.blob);        // local AES-GCM with the DEK
  return plain ? plain.toString('utf8') : null;
}
\`\`\`

Line by line: the record names its KEK by id, so old and new KEKs can coexist during rotation. The wrapped DEK is opened with the KEK; GCM's authentication tag makes a tampered or mismatched wrapper fail instead of producing garbage. Only then is the field itself decrypted with the DEK. Each blob has the shape \`{ iv, tag, data }\` in base64.

### Common mistakes

- Encrypting every field with one application-wide key from an environment variable: no isolation, no rotation story.
- Calling the KMS for every row read instead of caching unwrapped DEKs briefly.
- Building a blind index without normalizing, so \`Ana@Example.com\` and \`ana@example.com\` never match.
- Redacting by a denylist of field names and leaking a new field the next week; for logs, prefer an allowlist of fields known to be safe.
`, [
  quiz({
    slug: 'quiz-why-envelope',
    prompt: 'Why do systems encrypt data with a per-record data key that is itself encrypted by a KMS master key, instead of sending every field to the KMS?',
    options: [
      'Bulk data stays out of the KMS, and rotating the master key only rewraps small data keys',
      'KMS services cannot encrypt anything longer than 16 bytes of input data',
      'Data keys make the ciphertext shorter than the original plaintext value',
      'It removes the need for authentication tags on the stored ciphertext',
    ],
    answer: 0,
    hints: ['Think about KMS calls, latency, and rotation cost.'],
    explanation: 'Envelope encryption keeps the expensive, audited KMS operation small (wrap or unwrap a 32-byte key) and lets the application do bulk encryption locally. Rotation then touches only wrapped keys, not terabytes of data.',
    skills: ['secrets-management', 'privacy-engineering'],
  }),
  flashcard({
    slug: 'card-blind-index',
    front: 'What does a blind index allow, and what does it leak?',
    back: 'It allows **equality lookup** on an encrypted field (store `HMAC(normalize(value), key)` and search by the same HMAC). It leaks **which rows share a value** (and so value frequency); it cannot do prefix or range search.',
    explanation: 'Use a separate key for the index, and avoid blind indexes on low-cardinality fields like gender or country, where frequency gives the values away.',
  }),
  stepsEx({
    slug: 'worked-phone-numbers',
    title: 'Storing phone numbers support can search',
    prompt: 'Interviewer: **"Users\' phone numbers are PII. Support needs to find a user by phone number, but a database dump should be useless. How do you store them?"**',
    steps: [
      { text: 'Requirements: confidentiality at rest beyond disk encryption, exact-match lookup by support, and the full number shown only when needed.',
        question: 'How do you make a dump useless?', options: ['Encrypt the field with a data key wrapped by a KMS master key', 'Base64-encode the field', 'Store it in a separate table with stricter database permissions'], answer: 0 },
      { text: 'The `phone` column holds `{ iv, tag, data }` encrypted with a per-tenant DEK; the wrapped DEK sits in a keys table and the master key stays in the KMS. A dump without KMS access is ciphertext.',
        question: 'How can support search if the column is encrypted?', options: ['A blind index: HMAC of the normalized number in its own indexed column', 'Decrypt every row and compare', 'Search the ciphertext with LIKE, since equal numbers encrypt the same way'], answer: 0 },
      { text: 'Normalize first (E.164, digits only), then `HMAC-SHA256(normalized, indexKey)`. Lookup computes the same value and hits the index. The index key is separate from the encryption keys.',
        question: 'Support opens a user. What should they see?', options: ['A masked number, with full reveal behind a reason and an audit log entry', 'The full number always, since support needs to call the customer back quickly', 'Nothing at all'], answer: 0 },
      { text: 'Default to `***-***-4821`; revealing calls a decrypt path that requires a ticket reason and writes an audit event. Logs pass through redaction so the number never reaches log storage. Per-tenant DEKs also mean a tenant\'s data can be crypto-shredded on offboarding, the mechanism course 58 drills.' },
    ],
    hints: ['Encryption for the dump, blind index for search, masking and audit for people.'],
    explanation: 'Each technique answers one requirement: envelope encryption defeats the dump, the blind index restores exact search, and masked display plus audited reveal limits what people see. Naming what each one does not solve (the index leaks equality) is what makes the answer credible.',
    skills: ['privacy-engineering', 'secrets-management'],
  }),
  codeEx({
    slug: 'envelope-encrypt',
    title: 'Envelope encryption with AES-256-GCM',
    prompt:
      'Export `envelopeEncrypt(plaintext, { kek, kekId, dek, dekIv, dataIv })` and `envelopeDecrypt(record, keks)` using `node:crypto` AES-256-GCM.\n\n' +
      '- A **blob** is `{ iv, tag, data }`, each a base64 string (the IV, the GCM auth tag, the ciphertext).\n' +
      '- `envelopeEncrypt` returns `{ kekId, wrappedDek, blob }`: `wrappedDek` is the DEK bytes encrypted with `kek` and `dekIv`; `blob` is the UTF-8 plaintext encrypted with `dek` and `dataIv`.\n' +
      '- `envelopeDecrypt` looks up `keks[record.kekId]`, unwraps the DEK, decrypts the blob, and returns the string, or `null` if the KEK is unknown, a tag does not verify, or anything else fails.\n\n' +
      'Keys and IVs are injected Buffers (`Buffer.alloc(32, n)`, `Buffer.alloc(12, n)`) so tests are deterministic. Fixed IVs are a test-only device: production code generates a random IV for every encryption.',
    starter: "import { createCipheriv, createDecipheriv } from 'node:crypto';\n\nexport function envelopeEncrypt(plaintext, { kek, kekId, dek, dekIv, dataIv }) {\n  // your code here\n}\n\nexport function envelopeDecrypt(record, keks) {\n  // your code here\n}\n",
    solution: ENVELOPE_SRC,
    tests: [
      t('round trip', `${has('envelopeEncrypt')}${has('envelopeDecrypt')}
        const kek = Buffer.alloc(32, 1);
        const rec = mod.envelopeEncrypt('555-0142', { kek, kekId: 'kek-1', dek: Buffer.alloc(32, 2), dekIv: Buffer.alloc(12, 3), dataIv: Buffer.alloc(12, 4) });
        assert.equal(rec.kekId, 'kek-1');
        for (const b of [rec.wrappedDek, rec.blob]) for (const f of ['iv', 'tag', 'data']) assert.equal(typeof b[f], 'string', 'blob fields are base64 strings');
        assert.equal(mod.envelopeDecrypt(rec, { 'kek-1': kek }), '555-0142');`),
      t('ciphertexts hide their inputs', `${has('envelopeEncrypt')}
        const dek = Buffer.alloc(32, 2);
        const rec = mod.envelopeEncrypt('555-0142', { kek: Buffer.alloc(32, 1), kekId: 'kek-1', dek, dekIv: Buffer.alloc(12, 3), dataIv: Buffer.alloc(12, 4) });
        assert.notEqual(rec.wrappedDek.data, dek.toString('base64'));
        assert.notEqual(Buffer.from(rec.blob.data, 'base64').toString('utf8'), '555-0142');
        assert.equal(rec.blob.iv, Buffer.alloc(12, 4).toString('base64'));`),
      t('tampering and wrong keys return null', `${has('envelopeEncrypt')}${has('envelopeDecrypt')}
        const kek = Buffer.alloc(32, 1);
        const rec = mod.envelopeEncrypt('ssn 123-45-6789', { kek, kekId: 'kek-1', dek: Buffer.alloc(32, 2), dekIv: Buffer.alloc(12, 3), dataIv: Buffer.alloc(12, 4) });
        assert.equal(mod.envelopeDecrypt(rec, { 'kek-1': kek }), 'ssn 123-45-6789');
        const bytes = Buffer.from(rec.blob.data, 'base64'); bytes[0] ^= 1;
        assert.equal(mod.envelopeDecrypt({ ...rec, blob: { ...rec.blob, data: bytes.toString('base64') } }, { 'kek-1': kek }), null);
        assert.equal(mod.envelopeDecrypt({ ...rec, wrappedDek: { ...rec.wrappedDek, tag: Buffer.alloc(16, 9).toString('base64') } }, { 'kek-1': kek }), null);
        assert.equal(mod.envelopeDecrypt(rec, { 'kek-1': Buffer.alloc(32, 7) }), null);
        assert.equal(mod.envelopeDecrypt(rec, {}), null);`),
    ],
    hints: ['Write `seal(key, iv, bytes)` returning `{ iv, tag, data }` and `open(key, blob)` returning bytes or null.', '`decipher.final()` throws when the tag does not verify: catch it and return null.', 'The DEK is already bytes; the plaintext needs `Buffer.from(text, \'utf8\')`.'],
    explanation: 'Two GCM operations make the envelope: the small one protects the DEK under the master key, the big one protects the data under the DEK. GCM\'s tag is what turns a wrong key or a flipped byte into a clean `null` instead of silently returning garbage, which matters when a decrypted field feeds business logic.',
    skills: ['secrets-management', 'privacy-engineering'],
    reviewOf: ref(M, 'envelope-encryption', 'rewrap-all'),
  }),
  codeEx({
    slug: 'blind-index',
    title: 'A blind index for encrypted emails',
    prompt: 'Export `blindIndex(value, key)`: normalize the value with `value.normalize(\'NFKC\').trim().toLowerCase()`, then return the HMAC-SHA256 of the normalized string under `key`, as lowercase hex. Use `createHmac` from `node:crypto`.',
    starter: "import { createHmac } from 'node:crypto';\n\nexport function blindIndex(value, key) {\n  // your code here\n}\n",
    solution: code`
      import { createHmac } from 'node:crypto';

      export function blindIndex(value, key) {
        const normalized = value.normalize('NFKC').trim().toLowerCase();
        return createHmac('sha256', key).update(normalized).digest('hex');
      }
    `,
    tests: [
      t('matches HMAC-SHA256 of the normalized value', `${has('blindIndex')}
        const { createHmac } = await import('node:crypto');
        const key = Buffer.alloc(32, 5);
        const expected = createHmac('sha256', key).update('ana@example.com').digest('hex');
        assert.equal(mod.blindIndex('ana@example.com', key), expected);
        assert.match(mod.blindIndex('x', key), /^[0-9a-f]{64}$/);`),
      t('normalization makes variants match', `${has('blindIndex')}
        const key = Buffer.alloc(32, 5);
        const a = mod.blindIndex('  Ana@Example.COM ', key);
        assert.equal(a, mod.blindIndex('ana@example.com', key));
        assert.equal(mod.blindIndex('\\uFF21na@example.com', key), a, 'fullwidth letters normalize under NFKC');`),
      t('different values or keys differ', `${has('blindIndex')}
        const k1 = Buffer.alloc(32, 5);
        const k2 = Buffer.alloc(32, 6);
        assert.notEqual(mod.blindIndex('ana@example.com', k1), mod.blindIndex('ann@example.com', k1));
        assert.notEqual(mod.blindIndex('ana@example.com', k1), mod.blindIndex('ana@example.com', k2));`),
    ],
    hints: ['Normalize first; the HMAC of two different spellings will never match.', '`createHmac(\'sha256\', key).update(s).digest(\'hex\')`'],
    explanation: 'The HMAC key is what separates a blind index from a plain hash: without it, anyone with the dump could hash candidate emails and match them. Normalization is part of the contract, so it must be identical at write time and at lookup time; a single forgotten lowercase makes users unfindable.',
    skills: ['privacy-engineering'],
  }),
  codeEx({
    slug: 'token-vault',
    title: 'A tokenization vault',
    prompt:
      'Export `createTokenVault(nextToken, { detokenizeRoles })` returning `{ tokenize, detokenize, auditLog }`.\n\n' +
      '- `tokenize(value)` returns the existing token for a value seen before, otherwise a new token from `nextToken()` (called once per distinct value).\n' +
      '- `detokenize(token, role)` records `{ token, role, ok }` in the audit log (`ok` is whether the role is in `detokenizeRoles`), then throws `Error(\'forbidden\')` for other roles. For an allowed role it returns the value, or `null` for an unknown token.\n' +
      '- `auditLog()` returns a copy of the entries in order.',
    starter: S('createTokenVault(nextToken, { detokenizeRoles })'),
    solution: code`
      export function createTokenVault(nextToken, { detokenizeRoles }) {
        const byValue = new Map();
        const byToken = new Map();
        const audit = [];
        return {
          tokenize(value) {
            if (byValue.has(value)) return byValue.get(value);
            const token = nextToken();
            byValue.set(value, token);
            byToken.set(token, value);
            return token;
          },
          detokenize(token, role) {
            const ok = detokenizeRoles.includes(role);
            audit.push({ token, role, ok });
            if (!ok) throw new Error('forbidden');
            return byToken.has(token) ? byToken.get(token) : null;
          },
          auditLog() {
            return audit.map((e) => ({ ...e }));
          },
        };
      }
    `,
    tests: [
      t('stable tokens per value', `${has('createTokenVault')}
        let n = 0;
        const vault = mod.createTokenVault(() => 'tok_' + (++n), { detokenizeRoles: ['payments'] });
        assert.equal(vault.tokenize('4111111111111111'), 'tok_1');
        assert.equal(vault.tokenize('5500000000000004'), 'tok_2');
        assert.equal(vault.tokenize('4111111111111111'), 'tok_1');
        assert.equal(n, 2, 'nextToken is called once per distinct value');`),
      t('detokenize is role-gated and audited', `${has('createTokenVault')}
        let n = 0;
        const vault = mod.createTokenVault(() => 'tok_' + (++n), { detokenizeRoles: ['payments'] });
        const tok = vault.tokenize('4111111111111111');
        assert.equal(vault.detokenize(tok, 'payments'), '4111111111111111');
        assert.throws(() => vault.detokenize(tok, 'support'), /forbidden/);
        assert.equal(vault.detokenize('tok_99', 'payments'), null);
        assert.deepStrictEqual(vault.auditLog(), [
          { token: 'tok_1', role: 'payments', ok: true },
          { token: 'tok_1', role: 'support', ok: false },
          { token: 'tok_99', role: 'payments', ok: true },
        ]);`),
      t('the audit log cannot be edited from outside', `${has('createTokenVault')}
        const vault = mod.createTokenVault(() => 't', { detokenizeRoles: ['ops'] });
        vault.tokenize('x');
        vault.detokenize('t', 'ops');
        const copy = vault.auditLog();
        copy[0].ok = false;
        copy.push({ fake: true });
        assert.deepStrictEqual(vault.auditLog(), [{ token: 't', role: 'ops', ok: true }]);`),
    ],
    hints: ['Two maps: value to token and token to value.', 'Audit before deciding, so denied attempts are recorded too.'],
    explanation: 'With a vault, every system except the vault stores only tokens, so a breach of the order database leaks nothing useful. Deterministic tokens (same value, same token) let systems join and deduplicate on the token, at the cost of revealing that two records share a value. Auditing denied attempts matters as much as successful ones: they are how you notice someone probing.',
    skills: ['privacy-engineering', 'closures'],
  }),
  codeEx({
    slug: 'redact-logs',
    title: 'Redact a log payload',
    prompt:
      'Export `redact(value, classification, { unknown = \'keep\' } = {})`, returning a redacted **copy** (never mutate the input). `classification` maps field names to `\'secret\'`, `\'pii\'`, or `\'public\'`. For every object key, at any depth (including objects inside arrays):\n\n' +
      '- `secret` -> `\'[REDACTED]\'`; `pii` -> `\'[PII]\'` (whatever the value is, even an object);\n' +
      '- otherwise, if the value is a non-null object or array, redact it recursively;\n' +
      '- otherwise a `public` value is kept, and an unclassified primitive is kept when `unknown` is `\'keep\'` or becomes `\'[REDACTED]\'` when `unknown` is `\'redact\'` (allowlist mode).\n\n' +
      'Primitives at the top level are returned unchanged.',
    starter: S("redact(value, classification, { unknown = 'keep' } = {})"),
    solution: REDACT_SRC,
    tests: [
      t('nested objects and arrays', `${has('redact')}
        const cls = { password: 'secret', email: 'pii', address: 'pii', plan: 'public', id: 'public' };
        const input = { id: 7, email: 'ana@example.com', password: 'hunter2', profile: { plan: 'pro', address: { city: 'Lyon' } },
          sessions: [{ id: 1, email: 'old@example.com' }, { id: 2 }] };
        assert.deepStrictEqual(mod.redact(input, cls), { id: 7, email: '[PII]', password: '[REDACTED]', profile: { plan: 'pro', address: '[PII]' },
          sessions: [{ id: 1, email: '[PII]' }, { id: 2 }] });`),
      t('does not mutate the input', `${has('redact')}
        const input = { user: { email: 'a@b.c', tags: ['x'] } };
        const out = mod.redact(input, { email: 'pii' });
        assert.deepStrictEqual(out, { user: { email: '[PII]', tags: ['x'] } });
        assert.equal(input.user.email, 'a@b.c');
        assert.notEqual(out.user.tags, input.user.tags, 'arrays are copied too');`),
      t('allowlist mode redacts unclassified fields', `${has('redact')}
        const cls = { id: 'public', status: 'public', email: 'pii' };
        const input = { id: 3, status: 'failed', email: 'x@y.z', card_last4: '4242', meta: { status: 'retrying', debug: 'token=abc' } };
        assert.deepStrictEqual(mod.redact(input, cls, { unknown: 'redact' }),
          { id: 3, status: 'failed', email: '[PII]', card_last4: '[REDACTED]', meta: { status: 'retrying', debug: '[REDACTED]' } });
        assert.equal(mod.redact('plain', cls), 'plain');`),
    ],
    hints: ['Handle arrays first, then primitives, then objects key by key.', 'Classification is checked before recursion, so a `pii` object is replaced whole.'],
    explanation: 'Redaction belongs at the logging edge, one function every log call goes through. The allowlist mode shows why it is safer for logs: a new `card_last4` or `debug` field is hidden by default instead of leaking until someone adds it to a denylist.',
    skills: ['privacy-engineering', 'immutability'],
  }),
  outputEx({
    slug: 'output-gcm-tamper',
    title: 'GCM notices a flipped bit',
    code: code`
      import { createCipheriv, createDecipheriv } from 'node:crypto';
      const key = Buffer.alloc(32, 7);
      const iv = Buffer.alloc(12, 1); // fixed IV: test-only, never in production
      const c = createCipheriv('aes-256-gcm', key, iv);
      const data = Buffer.concat([c.update('phone=555-0142', 'utf8'), c.final()]);
      const tag = c.getAuthTag();
      function tryOpen(bytes) {
        try {
          const d = createDecipheriv('aes-256-gcm', key, iv);
          d.setAuthTag(tag);
          return Buffer.concat([d.update(bytes), d.final()]).toString('utf8');
        } catch {
          return 'rejected';
        }
      }
      console.log('ciphertext bytes:', data.length, 'tag bytes:', tag.length);
      console.log('original:', tryOpen(data));
      const flipped = Buffer.from(data);
      flipped[3] ^= 1;
      console.log('one bit flipped:', tryOpen(flipped));`,
    hints: ['GCM is a stream mode: the ciphertext is as long as the plaintext, plus a separate 16-byte tag.'],
    explanation: 'The 14-character plaintext becomes 14 bytes of ciphertext plus a 16-byte authentication tag. Decrypting the original works; flipping a single bit makes `final()` throw, which the helper turns into "rejected". Without the tag check, the attacker\'s edit would decrypt to a silently different phone number.',
  }),
  parsonsEx({
    slug: 'parsons-envelope-decrypt',
    title: 'Open an envelope',
    prompt: 'Arrange the lines into `envelopeDecrypt(record, keks)`. `open(key, blob)` returns bytes or null.',
    lines: [
      'function envelopeDecrypt(record, keks) {',
      '  const kek = keks[record.kekId];',
      '  if (!kek) return null;',
      '  const dek = open(kek, record.wrappedDek);',
      '  if (!dek) return null;',
      '  const plain = open(dek, record.blob);',
      "  return plain ? plain.toString('utf8') : null;",
      '}',
    ],
    distractors: ['  const plain = open(kek, record.blob);'],
    hints: ['Which key decrypts the data itself?'],
    explanation: 'The master key opens only the wrapped data key, and the data key opens the field. The distractor tries the master key on the data, which fails (and would mean the master key had been used for bulk data, defeating the envelope).',
    skills: ['secrets-management'],
  }),
  spotEx({
    slug: 'spot-blind-index-normalize',
    title: 'Support cannot find the user',
    prompt: 'A user signed up as `Ana@Example.com`. Support searches for `ana@example.com` and gets no result, although the user exists. Click the buggy line.',
    code: code`
      import { createHmac } from 'node:crypto';
      function blindIndex(email, key) {
        const normalized = email.trim();
        return createHmac('sha256', key).update(normalized).digest('hex');
      }
      function findUser(db, email, key) {
        return db.prepare('SELECT id FROM users WHERE email_bidx = ?').get(blindIndex(email, key));
      }`,
    bugLines: [3],
    hints: ['Two spellings of the same email must produce the same index.'],
    explanation: 'Line 3 trims but does not lowercase, so the stored index (from `Ana@Example.com`) and the lookup index (from `ana@example.com`) are HMACs of different strings. Normalization is part of the index contract; changing it later means re-indexing every row.',
    skills: ['privacy-engineering', 'debugging'],
  }),
  matchEx({
    slug: 'match-pii-techniques',
    title: 'Technique to what it buys',
    prompt: 'Match each data-protection technique with what it gives you.',
    pairs: [
      ['Envelope encryption', 'A database dump is useless without the KMS'],
      ['Per-tenant data keys', 'One tenant can be crypto-shredded'],
      ['Blind index', 'Exact-match search on an encrypted field'],
      ['Tokenization vault', 'Most systems never hold the real value'],
      ['Log redaction', 'PII stays out of logs and traces'],
      ['Disk encryption', 'A stolen drive is unreadable'],
    ],
    hints: ['Each technique defends against a different loss.'],
    explanation: 'The techniques stack because each covers a different leak: dumps, tenant offboarding, search, system sprawl, logs, and physical theft. Saying which threat each one answers keeps the design from becoming "encrypt everything" with no reasoning.',
  }),
  writtenEx({
    slug: 'written-support-emails',
    title: 'Mock answer: where can support see full emails?',
    difficulty: 2,
    reviewOf: ref(M, 'envelope-encryption', 'written-kms-outage'),
    prompt: 'Interviewer: **"Support agents need to find customers and occasionally contact them. Where in your system can support staff see a customer\'s full email address, and how do you enforce that?"** Write your spoken answer (6 to 10 sentences).',
    starter: 'Default view:\n\nSearching:\n\nRevealing the full value:\n\nEverywhere else (logs, exports, analytics):\n',
    solution:
      'By default support sees a masked email such as a***@example.com in the admin tool, which is enough to confirm identity on a call. Search works on the full email through a blind index, so an agent can type the address the customer gives them and find the account without the tool ever listing emails. Revealing the full value is a separate action that requires a ticket reference, is limited to the support role, and writes an audit event with agent, customer, reason, and time; we review those events weekly. Sending email to the customer goes through our mail system by user id, so agents rarely need to copy the address at all. The email column itself is encrypted with a per-tenant data key, so database dumps and replicas used for analytics do not contain it in plain text. Logs and error reports pass through redaction, so the full address never lands in log storage. Analytics gets a pseudonymous user id instead. So the only place the full email appears to staff is that audited reveal action.',
    rubric: [
      { id: 'mid-masked-default', label: 'Mid bar: shows a masked value by default in the support tool.' },
      { id: 'mid-search-without-listing', label: 'Mid bar: supports search by exact email without exposing all emails (blind index or equivalent).' },
      { id: 'mid-audited-reveal', label: 'Mid bar: makes full reveal an explicit, role-limited, audited action.' },
      { id: 'mid-logs', label: 'Mid bar: keeps full emails out of logs through redaction.' },
      { id: 'senior-reduce-need', label: 'Senior bar: removes the need to see the value (send by user id, pseudonymous analytics ids).' },
      { id: 'senior-review-loop', label: 'Senior bar: closes the loop with periodic review of reveal events.' },
    ],
    hints: ['Default, search, reveal, and everywhere else.'],
    explanation: 'Checking every Mid bar item is a solid mid-level answer; a senior answer also checks the Senior bar items. The senior move is reducing how often anyone needs the value, and reviewing the audit trail instead of only writing it.',
    skills: ['privacy-engineering'],
  }),
  writtenEx({
    slug: 'written-kms-outage',
    title: 'Senior follow-up: the KMS is down',
    difficulty: 3,
    prompt: 'Interviewer: **"Your design encrypts customer fields with data keys wrapped by a cloud KMS. The KMS in your region has a 30-minute outage. What still works, what breaks, and what would you change in the design?"** Write your spoken answer (8 to 12 sentences).',
    starter: 'What keeps working and why:\n\nWhat breaks:\n\nDesign changes:\n\nTrade-offs I accept:\n',
    solution:
      'What keeps working depends on caching: any instance that already unwrapped a tenant\'s data key keeps decrypting and encrypting locally, because the bulk crypto never touches the KMS. So reads and writes for active tenants continue as long as their cached data keys have not expired, which argues for a cache lifetime of tens of minutes rather than seconds, bounded in memory and never written to disk. What breaks is anything needing a fresh unwrap or a new key: a tenant whose key is not cached, new instances starting during the outage with empty caches, new tenant sign-up, and any scheduled KEK rotation. Autoscaling during the outage is the dangerous part: new instances cannot read encrypted fields, so I would make readiness checks fail closed for encrypted paths and avoid scaling events that churn the whole fleet. Design changes: extend the cache lifetime with a hard cap, pre-warm caches for active tenants on startup, and generate new tenant keys ahead of time by keeping a small pool of pre-wrapped data keys. For stronger resilience, use multi-region KMS keys so a second region can unwrap, accepting more key management complexity. I would not fall back to plaintext or a local master key, because that turns a 30-minute availability problem into a permanent confidentiality problem. I would also degrade gracefully: pages that do not need decrypted fields keep working, and masked values can be shown from a precomputed display column. Finally I would add an alert on KMS error rate and a game day that rehearses exactly this outage.',
    rubric: [
      { id: 'mid-cache-keeps-working', label: 'Mid bar: explains that cached, unwrapped data keys keep local crypto working during the outage.' },
      { id: 'mid-what-breaks', label: 'Mid bar: identifies what needs the KMS: uncached tenants, new instances, new keys, rotation.' },
      { id: 'mid-no-plaintext-fallback', label: 'Mid bar: refuses to fall back to plaintext or an unprotected local key.' },
      { id: 'senior-fleet-churn', label: 'Senior bar: anticipates that new instances (autoscaling, deploys) are the dangerous case and plans for it.' },
      { id: 'senior-static-stability', label: 'Senior bar: proposes concrete resilience (longer bounded caches, pre-wrapped key pool, multi-region keys) with their trade-offs.' },
      { id: 'senior-degrade-and-rehearse', label: 'Senior bar: degrades features gracefully and rehearses the outage with alerts and a game day.' },
    ],
    hints: ['Which operations need the KMS, and which only need a cached key?', 'What happens to instances that start during the outage?'],
    explanation: 'This follow-up tests whether you understand envelope encryption operationally, not only cryptographically. Checking every Mid bar item is a solid mid-level answer; the Senior bar items show static-stability thinking: what keeps working with no control plane, what churns, and which trade-offs you will not make.',
    skills: ['secrets-management', 'senior-signals'],
  }),
  codeEx({
    slug: 'rewrap-all',
    title: 'Challenge: rotate the master key without touching data',
    difficulty: 3,
    prompt:
      'Export `rewrapAll(records, { oldKekId, oldKek, newKekId, newKek, ivFor })`. Records are `{ id, kekId, wrappedDek, blob }` as produced by `envelopeEncrypt` (blobs are `{ iv, tag, data }` base64, AES-256-GCM). Return `{ records, rewrapped, skipped, failed }` **without mutating** the input:\n\n' +
      '1. A record not under `oldKekId` is **skipped** and returned as is.\n' +
      '2. Otherwise unwrap its DEK with `oldKek`. If that fails (bad tag), add its `id` to `failed` and return it unchanged.\n' +
      '3. Otherwise rewrap the same DEK under `newKek` with IV `ivFor(index)` (the record\'s index in `records`) and return a copy with `kekId: newKekId` and the new `wrappedDek`. The data `blob` must be left exactly as it was: no data is re-encrypted.\n\n' +
      'The injected `ivFor` keeps tests deterministic; every IV under one key must be unique, which production code gets from `randomBytes(12)`.',
    starter: "import { createCipheriv, createDecipheriv } from 'node:crypto';\n\nexport function rewrapAll(records, { oldKekId, oldKek, newKekId, newKek, ivFor }) {\n  // your code here\n}\n",
    solution: REWRAP_SRC,
    tests: [
      t('rewraps, skips, and reports failures', `${has('rewrapAll')}
        ${TEST_CRYPTO}
        const oldKek = Buffer.alloc(32, 1);
        const newKek = Buffer.alloc(32, 2);
        const mk = (id, n, kek, kekId, text) => {
          const dek = Buffer.alloc(32, 10 + n);
          return { id, kekId, wrappedDek: seal(kek, Buffer.alloc(12, 40 + n), dek), blob: seal(dek, Buffer.alloc(12, 80 + n), Buffer.from(text, 'utf8')) };
        };
        const records = [mk('r1', 1, oldKek, 'v1', 'alpha'), mk('r2', 2, oldKek, 'v1', 'beta'), mk('r3', 3, newKek, 'v2', 'gamma'), mk('r4', 4, oldKek, 'v1', 'delta')];
        records.push({ ...mk('r5', 5, oldKek, 'v1', 'eps'), wrappedDek: { ...mk('r5', 5, oldKek, 'v1', 'eps').wrappedDek, tag: Buffer.alloc(16, 0).toString('base64') } });
        const before = JSON.parse(JSON.stringify(records));
        const r = mod.rewrapAll(records, { oldKekId: 'v1', oldKek, newKekId: 'v2', newKek, ivFor: (i) => Buffer.alloc(12, 200 + i) });
        assert.equal(r.rewrapped, 3);
        assert.equal(r.skipped, 1);
        assert.deepStrictEqual(r.failed, ['r5']);
        assert.deepStrictEqual(JSON.parse(JSON.stringify(records)), before, 'input records are not mutated');
        assert.deepStrictEqual(r.records.map((x) => x.kekId), ['v2', 'v2', 'v2', 'v2', 'v1']);`),
      t('data blobs are untouched and decrypt under the new key', `${has('rewrapAll')}
        ${TEST_CRYPTO}
        const oldKek = Buffer.alloc(32, 1);
        const newKek = Buffer.alloc(32, 2);
        const records = ['north', 'south'].map((text, n) => {
          const dek = Buffer.alloc(32, 20 + n);
          return { id: 'x' + n, kekId: 'v1', wrappedDek: seal(oldKek, Buffer.alloc(12, 50 + n), dek), blob: seal(dek, Buffer.alloc(12, 90 + n), Buffer.from(text, 'utf8')) };
        });
        const r = mod.rewrapAll(records, { oldKekId: 'v1', oldKek, newKekId: 'v2', newKek, ivFor: (i) => Buffer.alloc(12, 200 + i) });
        r.records.forEach((rec, i) => {
          assert.deepStrictEqual(rec.blob, records[i].blob, 'the data blob must not change');
          assert.notDeepStrictEqual(rec.wrappedDek, records[i].wrappedDek);
          assert.equal(open(oldKek, rec.wrappedDek), null, 'the old KEK no longer opens the new wrapper');
          const dek = open(newKek, rec.wrappedDek);
          assert.equal(open(dek, rec.blob).toString('utf8'), ['north', 'south'][i]);
          assert.equal(rec.wrappedDek.iv, Buffer.alloc(12, 200 + i).toString('base64'));
        });`),
      t("empty input, and records under another key are skipped as they are", "const opts = { oldKekId: 'v1', oldKek: Buffer.alloc(32, 1), newKekId: 'v2', newKek: Buffer.alloc(32, 2), ivFor: () => Buffer.alloc(12, 7) }; assert.deepStrictEqual(mod.rewrapAll([], opts), { records: [], rewrapped: 0, skipped: 0, failed: [] }); const rec = { id: 'a', kekId: 'v9', wrappedDek: { iv: 'aa', tag: 'bb', data: 'cc' }, blob: { iv: 'dd', tag: 'ee', data: 'ff' } }; const before = JSON.stringify(rec); const r = mod.rewrapAll([rec], opts); assert.deepStrictEqual(r.records, [rec]); assert.equal(r.skipped, 1); assert.equal(r.rewrapped, 0); assert.deepStrictEqual(r.failed, []); assert.equal(JSON.stringify(rec), before, 'do not mutate the input');"),
    ],
    hints: ['Reuse `seal`/`open` helpers like the envelope exercise.', 'Map over the records with their index; return the original object for skipped and failed ones.', 'Spread the record (`{ ...r, ... }`) so the blob object is carried over untouched.'],
    explanation: 'This is why envelope encryption makes key rotation cheap: rotating the master key touches 60-byte wrappers, not terabytes of data, and can run as a background job that is safe to rerun (already-rewrapped records are simply skipped). Failures are reported rather than thrown, so one corrupted wrapper does not stop the batch, and someone investigates it.',
    skills: ['secrets-management', 'immutability'],
  }),
]);

export default module_(M, 'Secrets, Keys, and Encryption', [rotation, envelope]);
