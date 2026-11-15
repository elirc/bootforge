import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Security Architecture course, through different teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course, in course order: threat modeling, authorization, keys and secrets, abuse and SSRF, then operator access and compliance. **Say the answer out loud before you flip.** In the interview you will be asked "How would you secure this?" with no notes, so out-loud retrieval is the closest practice to the real thing.

After you flip, rate yourself honestly:

- **Again**: you could not produce it, or it was wrong. It comes back soon.
- **Got it**: you produced it with some effort.
- **Easy**: instant and complete, the way you would want to say it to an interviewer.

### Worked example

Card: *Until when must an old token signing key stay verifiable?*

1. Commit first: "Until it stops signing plus one token lifetime, because the last token it signed lives that long."
2. Flip and compare. The back says \`signUntil + tokenTtl\` and adds that the new key must be published before it signs.
3. You had the main rule but not the publishing half, so **Got it** is fair, not **Easy**. Note the missing half; it is exactly the follow-up an interviewer asks.

### Common mistakes

- Flipping before committing to an answer. Recognition feels like knowing, but it is not recall.
- Answering with a buzzword ("use a KMS") instead of the mechanism and its trade-off.
- Rating **Easy** when you needed the card to remember the second half of the answer.
- Skipping the cards from the module you found easiest; the interview will not skip it.
`, [
  flashcard({ slug: 'card-lab-boundary', front: 'What makes an arrow on a data-flow diagram worth discussing in a threat model?', back: 'It **crosses a trust boundary** (internet to edge, app to data tier, your system to a third party). Each crossing arrow needs authentication, authorization, validation, and encryption in transit, and arrows into stores need authorization even from inside.', explanation: 'Crossing arrows are the agenda; internal arrows mostly need least privilege.' }),
  flashcard({ slug: 'card-lab-stride-flow', front: 'Which STRIDE categories apply to a data flow, and which to a log store?', back: 'A data flow: **Tampering, Information disclosure, Denial of service**. A log store adds **Repudiation**, because whoever can edit the log can deny what they did.', explanation: 'STRIDE-per-element keeps a five-minute threat model short.' }),
  flashcard({ slug: 'card-lab-deny-overrides', front: 'What does "deny overrides, default deny" mean for a policy engine?', back: 'If any matching rule denies, the answer is deny; otherwise any matching allow wins; if nothing matches, deny. Conditions on **missing** attributes are false, so absent data never grants access.', explanation: 'This combination makes overlays like legal holds safe and unmatched requests fail closed.' }),
  flashcard({ slug: 'card-lab-rebac-visited', front: 'Why does a relationship-based permission check need a visited set?', back: 'Groups can contain each other and folders can form cycles, so the graph search would loop forever. A visited set of `object#relation` pairs makes each pair expand once, and the check terminates.', explanation: 'A hanging permission check takes down every page that calls it.' }),
  flashcard({ slug: 'card-lab-revocation', front: 'How do you estimate how long a revoked user keeps access?', back: 'Add the stale windows of every layer between the source of truth and the check (session cache, decision cache, policy cache, replica lag). Push invalidation shrinks a layer to its push lag; **token claims cannot be pushed**, only shortened or removed.', explanation: 'A number is a better answer than "eventually consistent".' }),
  flashcard({ slug: 'card-lab-dual-user', front: 'What are the steps of a dual-user database credential rotation?', back: 'Set a new password on the user the app is **not** using, verify it, switch the app to it, wait for old connections to drain, and only then rotate the other user.', explanation: 'At every moment the app holds a credential known to work.' }),
  flashcard({ slug: 'card-lab-dek-kek', front: 'In envelope encryption, what are the DEK and the KEK, and why does the split matter?', back: 'The **DEK** (data key) encrypts the field locally; the **KEK** (master key) lives in the KMS and only wraps DEKs. Bulk data never reaches the KMS, unwrapped DEKs can be cached briefly, and rotating the KEK only rewraps DEKs.', explanation: 'Per-tenant DEKs also enable crypto-shredding (course 58).' }),
  flashcard({ slug: 'card-lab-tokenization', front: 'How does tokenization differ from field encryption?', back: 'Tokenization replaces the value with a random token, and only a guarded vault maps tokens back; most systems never hold the value or any key. Field encryption keeps ciphertext in place, so any system with the key can decrypt.', explanation: 'Tokenization shrinks how many systems are in scope; encryption protects data where it lives.' }),
  flashcard({ slug: 'card-lab-ssrf-layers', front: 'Name the layers of an SSRF defense, strongest first.', back: '**Network isolation** with an egress proxy; then application checks at fetch time (scheme and port allowlist, resolve DNS and reject if any address is private, connect to the checked address, re-check every redirect, size and time caps); then platform hardening (token-required metadata service, least-privilege roles, isolated file processing).', explanation: 'The network layer still holds when the application check has a bug.' }),
  flashcard({ slug: 'card-lab-pci', front: 'What puts a system in PCI scope, and what is the biggest lever to shrink it?', back: 'Storing, processing, or transmitting card data (the CDE), or being **connected** to a system that does. The biggest lever: collect cards with the provider\'s hosted fields so your systems only see tokens, then segment what remains.', explanation: 'A simplified model; the assessor confirms real scope.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you the lines of a correct solution, scrambled. In this course the lines are security checks, and order is the logic: filter to entry points before checking their controls, normalize before hashing, validate the whole address before converting it, keep only failures before counting accounts.

Some problems include **distractors**: plausible lines that do not belong, usually the subtle security bug (a check that inverts, a hash of the raw value, a count that ignores duplicates). Leave them out.

### Worked example

Goal: find the unauthenticated entry points of a diagram. Scrambled:

\`\`\`js
  const open = entries.filter((f) => !f.controls.includes('authn'));
function unauthenticatedEntries(dfd) {
  const entries = dfd.flows.filter((f) => external.has(f.from));
  return open.map((f) => f.id);
\`\`\`

Reasoning: the signature first. \`entries\` needs the set of external elements, so that set is built before it. \`open\` filters \`entries\`, so it comes after, and the return maps \`open\`. A distractor like \`entries.filter((f) => f.controls.includes('authn'))\` would return the **protected** entries, the opposite of the question.

### Common mistakes

- Placing a line before the variable it reads exists.
- Picking the distractor that looks tidier but inverts the security rule.
- Ignoring indentation, which shows what is inside a loop.
- Arranging lines by how the code "reads" instead of by what each line needs from the previous ones.
`, [
  parsonsEx({
    slug: 'parsons-lab-unauth-entries',
    title: 'Unauthenticated entry points',
    prompt: 'Arrange the lines into `unauthenticatedEntries(dfd)`: ids of flows from external elements that lack `authn`.',
    lines: [
      'function unauthenticatedEntries(dfd) {',
      '  const external = new Set();',
      "  for (const e of dfd.elements) if (e.type === 'external') external.add(e.id);",
      '  const entries = dfd.flows.filter((f) => external.has(f.from));',
      "  const open = entries.filter((f) => !f.controls.includes('authn'));",
      '  return open.map((f) => f.id);',
      '}',
    ],
    distractors: ["  const open = entries.filter((f) => f.controls.includes('authn'));"],
    hints: ['Build the external set before filtering flows by it.'],
    explanation: 'The set of external elements is filled first, entry flows are those starting at one, and the unauthenticated ones are those without `authn`. The distractor returns the protected entries instead.',
  }),
  parsonsEx({
    slug: 'parsons-lab-deny-overrides',
    title: 'Deny overrides, default deny',
    prompt: 'Arrange the lines into `decide(rules, ctx)` returning `\'allow\'` or `\'deny\'`.',
    lines: [
      'function decide(rules, ctx) {',
      '  const hits = rules.filter((r) => r.match(ctx));',
      "  const deny = hits.find((r) => r.effect === 'deny');",
      "  if (deny) return 'deny';",
      "  return hits.some((r) => r.effect === 'allow') ? 'allow' : 'deny';",
      '}',
    ],
    distractors: ["  if (deny) return 'allow';"],
    hints: ['A matching deny must win before allows are considered.'],
    explanation: 'Matching rules are collected, a deny short-circuits, and only then does an allow count; no match falls to deny. The distractor turns every deny into an allow.',
  }),
  parsonsEx({
    slug: 'parsons-lab-find-by-email',
    title: 'Look up a user by blind index',
    prompt: 'Arrange the lines into `findByEmail(db, email, key)`, which finds a user whose email column is encrypted and indexed by `email_bidx`.',
    lines: [
      'function findByEmail(db, email, key) {',
      "  const normalized = email.normalize('NFKC').trim().toLowerCase();",
      "  const bidx = createHmac('sha256', key).update(normalized).digest('hex');",
      "  const row = db.prepare('SELECT id FROM users WHERE email_bidx = ?').get(bidx);",
      '  return row ? row.id : null;',
      '}',
    ],
    distractors: ["  const bidx = createHmac('sha256', key).update(email).digest('hex');"],
    hints: ['The lookup must hash exactly what was hashed at write time.'],
    explanation: 'Normalize, HMAC, query the index, return the id. The distractor hashes the raw input, so `Ana@Example.com` never matches the stored index.',
  }),
  parsonsEx({
    slug: 'parsons-lab-parse-v4',
    title: 'Parse an IPv4 address, failing closed',
    prompt: 'Arrange the lines into `parseV4(s)`: return the address as a number, or `null` if it is not four decimal parts of 0-255.',
    lines: [
      'function parseV4(s) {',
      "  const parts = s.split('.');",
      '  const ok = parts.length === 4 && parts.every((p) => /^[0-9]{1,3}$/.test(p) && Number(p) <= 255);',
      '  if (!ok) return null;',
      '  return parts.reduce((n, p) => n * 256 + Number(p), 0);',
      '}',
    ],
    distractors: ['  const ok = parts.length === 4 || parts.every((p) => /^[0-9]{1,3}$/.test(p) && Number(p) <= 255);'],
    hints: ['Both conditions must hold for the address to be valid.'],
    explanation: 'Split, validate every part, refuse anything invalid, then convert. The distractor accepts an address when either condition holds, so `2130706433` (one part) would pass validation.',
  }),
  parsonsEx({
    slug: 'parsons-lab-distinct-accounts',
    title: 'Distinct accounts from one IP',
    prompt: 'Arrange the lines into `distinctAccounts(attempts, ip, from, windowMs)`: how many different accounts failed from `ip` in the window starting at `from`.',
    lines: [
      'function distinctAccounts(attempts, ip, from, windowMs) {',
      '  const inWindow = attempts.filter((a) => a.t >= from && a.t < from + windowMs);',
      '  const fromIp = inWindow.filter((a) => a.ip === ip && !a.ok);',
      '  const accounts = fromIp.map((a) => a.account);',
      '  return new Set(accounts).size;',
      '}',
    ],
    distractors: ['  return accounts.length;'],
    hints: ['One user retrying is not many accounts.'],
    explanation: 'Window, then this IP\'s failures, then their accounts, then the distinct count. The distractor counts attempts, which flags a user mistyping their own password as a stuffing source.',
  }),
  parsonsEx({
    slug: 'parsons-lab-last-use',
    title: 'How long since a grant was used?',
    prompt: 'Arrange the lines into `lastUseAge(usage, user, role, now)`: milliseconds since the most recent use, or `null` if never used.',
    lines: [
      'function lastUseAge(usage, user, role, now) {',
      '  const mine = usage.filter((u) => u.user === user && u.role === role);',
      '  if (mine.length === 0) return null;',
      '  const last = Math.max(...mine.map((u) => u.at));',
      '  return now - last;',
      '}',
    ],
    distractors: ['  const last = Math.min(...mine.map((u) => u.at));'],
    hints: ['"Most recent" is the largest timestamp.'],
    explanation: 'Filter to this grant\'s uses, handle the never-used case, take the latest timestamp, and subtract. The distractor uses the oldest use, which makes every long-lived, actively used grant look stale.',
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the missing piece

Each problem is almost-finished code or a sentence with a few blanks. Each blank is **one decision**: a word in a security rule, an operator, a cipher mode, or an array method. These are the details that turn a plausible answer into a correct one: \`some\` or \`every\`, \`+\` or \`max\`, "connected" or "out of scope".

Prose blanks are case-insensitive and accept common variants. Code blanks are case-sensitive; spacing does not matter.

### Worked example

\`\`\`js
if (resolvedIps.___((ip) => isPrivate(ip))) return { ok: false, reason: 'private ip' };
const res = fetchHop(current, ips[___]);
\`\`\`

Reasoning: a name may resolve to several addresses and the client could use any of them, so **one** private answer is enough to refuse: \`some\`. Then connect to an address that was checked, the first one: \`0\`. Writing \`every\` would let a name with one public and one internal address through.

### Common mistakes

- Filling a whole expression where one token is asked for.
- Choosing a value that runs but weakens the rule (\`every\` instead of \`some\`, \`>\` instead of \`>=\`).
- Not reading the surrounding lines, which usually decide the answer.
- Guessing a term from memory instead of asking what property the sentence is about (integrity, deniability, connectivity).
`, [
  fillEx({
    slug: 'fill-lab-boundary',
    title: 'Crossing arrows',
    mode: 'text',
    prompt: 'Fill each blank with the missing word.',
    template: 'An arrow that crosses a trust ___ needs authentication, authorization, validation, and ___ in transit. Arrows into a data ___ need authorization even from inside the network.',
    blanks: [['boundary'], ['encryption', 'tls'], ['store']],
    hints: ['Boundaries, transport protection, and the element type that holds assets.'],
    explanation: 'Crossing arrows answer four questions, and stores need authorization from any caller because a compromised internal service should not read everything.',
  }),
  fillEx({
    slug: 'fill-lab-stride',
    title: 'Name the STRIDE category',
    mode: 'text',
    prompt: 'Fill each blank with a STRIDE category.',
    template: 'Changing an invoice amount in transit is ___. A user plausibly denying they approved a payment is ___. Reading another tenant\'s documents through a missing check is information ___.',
    blanks: [['tampering'], ['repudiation'], ['disclosure']],
    hints: ['Integrity, deniability, confidentiality.'],
    explanation: 'Tampering attacks integrity, repudiation exploits missing records, and information disclosure attacks confidentiality. The mitigations follow: signatures, audit logs, and access control.',
  }),
  fillEx({
    slug: 'fill-lab-new-enemy',
    title: 'Consistency tokens',
    mode: 'text',
    prompt: 'Fill each blank.',
    template: 'Showing a removed user content written after their removal is the "___ enemy" problem. If a document was written at permission version 6, its checks must run on a snapshot at version ___ or later.',
    blanks: [['new'], ['6', 'six']],
    hints: ['The token is the version the content was written at.'],
    explanation: 'A consistency token records the permission version at write time; a replica older than that must not answer, or a removed user can see new content.',
  }),
  fillEx({
    slug: 'fill-lab-revocation-sum',
    title: 'Worst-case revocation',
    prompt: 'Complete the worst-case revocation window: windows of stacked caches add up, and a push-invalidated layer is stale for whichever is shorter, its push lag or its TTL.',
    template: 'const windowOf = (l) => (l.push ? Math.___(l.pushLagMs, l.ttlMs) : l.ttlMs);\nconst worst = layers.reduce((s, l) => s ___ windowOf(l), 0);',
    blanks: [['min'], ['+']],
    hints: ['Push can only make a layer fresher, never staler.'],
    explanation: 'A pushed layer is stale for at most `min(pushLag, ttl)`, and stacked layers add because each can refill from a stale layer below.',
  }),
  fillEx({
    slug: 'fill-lab-gcm',
    title: 'AES-GCM with an auth tag',
    prompt: 'Complete the decryption so a tampered ciphertext is rejected.',
    template: "const d = createDecipheriv('aes-256-___', key, iv);\nd.___(tag);\nconst plain = Buffer.concat([d.update(data), d.final()]);",
    blanks: [['gcm'], ['setAuthTag']],
    hints: ['An authenticated mode, and the call that gives it the tag.'],
    explanation: 'GCM authenticates the ciphertext; setting the tag before `final()` makes a flipped bit throw instead of returning altered plaintext. In tests the key and IV are fixed; in production each encryption gets a random IV.',
  }),
  fillEx({
    slug: 'fill-lab-ssrf',
    title: 'Refuse any private answer',
    prompt: 'Complete the fetch-time checks.',
    template: "if (resolvedIps.___((ip) => isPrivate(ip))) return { ok: false, reason: 'private ip' };\nconst res = fetchHop(current, ips[___]);",
    blanks: [['some'], ['0']],
    hints: ['One private address is enough to refuse; connect to an address you checked.'],
    explanation: '`some` refuses a name if any answer is internal, and passing the checked address to the fetch prevents DNS from changing between check and connect.',
  }),
  fillEx({
    slug: 'fill-lab-pci',
    title: 'Scope vocabulary',
    mode: 'text',
    prompt: 'Fill each blank.',
    template: 'PCI scope covers systems that handle card data and systems ___ to them. Collecting cards with the provider\'s hosted ___ means our servers only ever see a ___.',
    blanks: [['connected'], ['fields', 'field', 'page', 'pages'], ['token']],
    hints: ['Connectivity, hosted collection, and what replaces the card number.'],
    explanation: 'Connected systems are in scope too, which is why shared logging matters, and hosted collection replaces card numbers with tokens before they reach you.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the line that causes the symptom

Each problem gives a symptom (an input and the wrong result) and a short function. Click the line that **causes** the problem, which may not be the line where it shows up.

In this course the bugs are the ones that turn a security control into a false sense of safety: a check on the wrong direction, a missing attribute that matches, a version comparison that is backwards, the wrong key, an inverted filter, an off-by-one in an IP range, and a review that compares the wrong field.

### Worked example

Symptom: Ben reviewed his own break-glass session and nothing was flagged.

\`\`\`js
function reviewIssues(session) {
  const issues = [];
  if (!session.review) issues.push('unreviewed');
  else if (session.review.reviewer === session.id) issues.push('self-reviewed');
  return issues;
}
\`\`\`

Reasoning: the self-review rule exists, so the question is why it never fires. Line 4 compares the reviewer (a person) with the session **id**, which is never a person's name. It must compare with \`session.user\`. The cause is line 4, even though the symptom is "nothing flagged".

### Common mistakes

- Clicking the line where the wrong value is returned instead of where it was computed.
- Stopping at the first suspicious line without checking it explains the exact symptom.
- Missing that a computed variable is never used, which often means the wrong one is used instead.
`, [
  spotEx({
    slug: 'spot-lab-where-data-goes',
    title: 'The audit log is missing from the data map',
    prompt: '`whereDataGoes(dfd, \'email\')` lists `api` and `worker`, but not the audit log or the partner that actually receive email. Click the buggy line.',
    code: code`
      function whereDataGoes(dfd, data) {
        const receivers = new Set();
        for (const f of dfd.flows) {
          if (f.data.includes(data)) receivers.add(f.from);
        }
        return [...receivers].sort();
      }`,
    bugLines: [4],
    hints: ['Who receives a flow: its source or its destination?'],
    explanation: 'Line 4 records the sender of each flow. Receivers are `f.to`; as written, stores and third parties that only receive the data never appear, which hides exactly the places a privacy review cares about.',
    skills: ['debugging', 'threat-modeling'],
  }),
  spotEx({
    slug: 'spot-lab-missing-tenant',
    title: 'An unscoped service reads unscoped rows',
    prompt: 'A background service account has no `tenantId`. It can read every legacy record that also has no `tenantId`, because the tenant rule allows it. Click the buggy line.',
    code: code`
      function sameTenant(ctx) {
        const a = ctx.subject.tenantId;
        const b = ctx.resource.tenantId;
        return a === b;
      }`,
    bugLines: [4],
    hints: ['What is `undefined === undefined`?'],
    explanation: 'Line 4 treats two missing tenant ids as equal, so missing data grants access. It must fail closed: `a !== undefined && a === b`. Policies should never match on absent attributes.',
    skills: ['debugging', 'authorization'],
  }),
  spotEx({
    slug: 'spot-lab-token-direction',
    title: 'The fresh replica refuses, the stale one answers',
    prompt: 'For content stamped with permission version 6, a replica at version 9 refuses to answer while a replica at version 4 answers (and lets a removed user see the content). Click the buggy line.',
    code: code`
      function checkAtVersion(live, replicaVersion, token, key) {
        if (replicaVersion > token) return null;
        return live.has(key);
      }`,
    bugLines: [2],
    hints: ['Which replicas are too old to answer?'],
    explanation: 'Line 2 refuses replicas that are **newer** than the token. The rule is the opposite: refuse when `replicaVersion < token`, because an older replica may not have seen the removal.',
    skills: ['debugging', 'consistency'],
  }),
  spotEx({
    slug: 'spot-lab-wrong-key',
    title: 'Every field decrypts to null',
    prompt: 'With the correct master keys, `decryptField` returns `null` for every record. Click the buggy line.',
    code: code`
      function decryptField(record, keks) {
        const kek = keks[record.kekId];
        const dek = open(kek, record.wrappedDek);
        const plain = open(kek, record.blob);
        return plain ? plain.toString('utf8') : null;
      }`,
    bugLines: [4],
    hints: ['`dek` is computed. Is it used?'],
    explanation: 'Line 4 decrypts the field with the master key instead of the unwrapped data key, so GCM rejects it every time. It must be `open(dek, record.blob)`. The unused `dek` variable on line 3 is the clue.',
    skills: ['debugging', 'secrets-management'],
  }),
  spotEx({
    slug: 'spot-lab-pii-audit',
    title: 'The PII audit flags the wrong columns',
    prompt: 'A PII audit flags the encrypted `ssn_enc` column, which is fine, and misses the plaintext `notes` column whose samples contain phone numbers. Click the buggy line.',
    code: code`
      function piiAudit(columns, samples, patterns) {
        const findings = [];
        for (const col of columns) {
          const values = samples[col.name] ?? [];
          const looksPii = values.some((v) => patterns.some((p) => p.test(v)));
          if (looksPii && col.encrypted) findings.push(col.name);
        }
        return findings;
      }`,
    bugLines: [6],
    hints: ['Which columns are the problem: encrypted ones or plaintext ones?'],
    explanation: 'Line 6 flags PII-looking columns that **are** encrypted. The finding that matters is PII sitting in plaintext: `looksPii && !col.encrypted`. Free-text columns like notes are where PII hides most often.',
    skills: ['debugging', 'privacy-engineering'],
  }),
  spotEx({
    slug: 'spot-lab-172-range',
    title: 'A public address is blocked',
    prompt: '`isPrivateV4(\'172.32.0.1\')` returns `true`, so a legitimate public webhook target is refused. `172.31.255.255` is correctly private. Click the buggy line.',
    code: code`
      function isPrivateV4(ip) {
        const [a, b] = ip.split('.').map(Number);
        if (a === 10 || a === 127) return true;
        if (a === 169 && b === 254) return true;
        if (a === 172 && b >= 16 && b <= 32) return true;
        if (a === 192 && b === 168) return true;
        return false;
      }`,
    bugLines: [5],
    hints: ['172.16.0.0/12 covers which second octets?'],
    explanation: 'Line 5 includes 32. A /12 starting at 172.16 covers second octets 16 through 31 only, so the bound must be `b <= 31`. Off-by-one range bugs are why production code uses a CIDR library or `net.BlockList`.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-lab-self-review',
    title: 'Self-review goes unnoticed',
    prompt: 'Ben opened break-glass session `bg2` and then reviewed it himself. `reviewIssues` returns no issues. Click the buggy line.',
    code: code`
      function reviewIssues(session) {
        const issues = [];
        if (!session.review) issues.push('unreviewed');
        else if (session.review.reviewer === session.id) issues.push('self-reviewed');
        return issues;
      }`,
    bugLines: [4],
    hints: ['Who should the reviewer be compared with?'],
    explanation: 'Line 4 compares the reviewer with the session id (`bg2`), which never matches a person. It must compare with `session.user`. A review control that silently passes self-review gives auditors false evidence.',
    skills: ['debugging', 'authorization'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect related ideas

Matching problems pair items from two columns. They train the associations you lean on when an interviewer jumps topics: this question calls for that first move, this symptom points to that fix, this risk is reduced by that control.

### Worked example

Left: "Logged out after every key rotation", "Encrypted email cannot be searched", "KMS called for every row".
Right: "Cache unwrapped data keys briefly", "Verify the old key one token lifetime longer", "Blind index on the normalized value".

Reasoning: logouts at rotation mean the old key stopped verifying too soon; unsearchable encrypted fields need an equality index; per-row KMS calls need data key caching. Start with the pair you are surest of; the rest gets easier. Then reread each pair as a sentence ("X is fixed by Y") to check it.

### Common mistakes

- Matching on a shared word ("key") instead of the actual relationship.
- Not rereading the finished set as sentences.
- Guessing the last pair by elimination without checking that it makes sense. If it reads wrong, an earlier pair is wrong too.
`, [
  matchEx({
    slug: 'match-lab-first-move',
    title: 'Interviewer question to first move',
    prompt: 'Match each interviewer question with the strongest first move.',
    pairs: [
      ['"How would you secure this?"', 'Walk the trust boundaries on the diagram'],
      ['"How do permissions work for sharing?"', 'Relationship tuples with inheritance rules'],
      ['"How fast does revoking access take effect?"', 'Add up the cache windows per layer'],
      ['"Where is authorization enforced?"', 'Coarse at the gateway, resource-level in services'],
    ],
    hints: ['Each question has a structure you can lead with.'],
    explanation: 'Each first move gives the rest of the answer its shape: boundaries organize the threat model, tuples organize sharing, the window sum organizes revocation, and layering organizes placement.',
  }),
  matchEx({
    slug: 'match-lab-secret-fixes',
    title: 'Secrets symptom to fix',
    prompt: 'Match each secrets or encryption problem with its fix.',
    pairs: [
      ['Password committed in an env file', 'Move it to a secrets manager and rotate'],
      ['Users logged out after every key rotation', 'Verify the old key one token lifetime longer'],
      ['A KMS call on every row read', 'Cache unwrapped data keys briefly'],
      ['Encrypted email cannot be searched', 'Blind index on the normalized value'],
      ['The master key must be rotated', 'Rewrap data keys without touching data'],
    ],
    hints: ['Storage, schedule, budget, search, rotation.'],
    explanation: 'Each fix targets one mechanism from the keys module. The rotation and rewrap answers are the ones interviewers push on, because they show you understand why the key hierarchy exists.',
  }),
  matchEx({
    slug: 'match-lab-abuse-ssrf',
    title: 'Edge risk to defense',
    prompt: 'Match each abuse or SSRF scenario with the defense that addresses it.',
    pairs: [
      ['One IP fails on 40 accounts in minutes', 'Score distinct accounts per source'],
      ['A real user on a new phone', 'Low friction, step-up only if risky'],
      ['Webhook target redirects internally', 'Re-check every redirect hop'],
      ['Name resolves public, then private', 'Connect to the checked address'],
      ['Renderer fetches embedded image URLs', 'No-network sandbox, prefetch safely'],
    ],
    hints: ['Some rows are about who is calling you, others about whom you call.'],
    explanation: 'Abuse defenses score inbound behavior and respond in proportion; SSRF defenses constrain outbound fetches at every hop and at the network layer.',
  }),
  matchEx({
    slug: 'match-lab-governance',
    title: 'Governance need to mechanism',
    prompt: 'Match each governance need with the mechanism that meets it.',
    pairs: [
      ['On-call needs prod data at 3 a.m.', 'Approved just-in-time grant'],
      ['Support must see a customer workspace', 'Consented, time-boxed impersonation'],
      ['No one to approve during an outage', 'Break-glass that alerts and is reviewed'],
      ['Access piles up over the years', 'Usage-driven access reviews'],
      ['Shared logs pull systems into PCI scope', 'Separate redacted pipeline for the CDE'],
    ],
    hints: ['Who needs access, how urgently, and who checks afterward?'],
    explanation: 'Operator access is designed around normal paths, emergency paths, and review loops; compliance scope is reduced by keeping sensitive data out of shared systems.',
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through a solution one step at a time. At each checkpoint, **predict the next step before you reveal it**, as if you were the candidate. A wrong prediction shows exactly which habit needs work: finding the risky arrow, adding up a window, scheduling a rotation, or checking a hop.

### Worked example

Prompt: "A redirect chain goes from a public image host to \`http://169.254.169.254/\`."

1. Predict: is the first hop fine? Yes: public address, allowed scheme.
2. Predict: what happens at the redirect? Re-resolve the new host and run every check again; the metadata address is link-local, so the fetch stops **before** connecting.
3. The prediction step is where you rehearse the rule "every hop is a new request" until it is automatic.

### Common mistakes

- Clicking through without predicting, which turns practice into reading.
- Checking only whether your answer matched, not whether your reasoning did.
- Skimming the final step. It usually holds the wrap-up an interviewer listens for: the number, the trade-off, or the next risk.
`, [
  stepsEx({
    slug: 'worked-lab-export-review',
    title: 'Reviewing a bulk export feature',
    prompt: 'A teammate proposes `GET /workspaces/:id/export`, which zips every document in a workspace. The gateway checks the token; the export worker reads the documents database with a shared admin role. Review it like an interviewer would.',
    steps: [
      { text: 'Threat model first: the endpoint is an internet-facing entry point that reaches the most sensitive store, every document in a workspace.',
        question: 'What is the most likely serious bug?', options: ['A user exports a workspace they do not belong to, because only the token is checked', 'The zip file is too small', 'The export button is the wrong color'], answer: 0 },
      { text: 'The gateway knows the caller but not workspace membership. The service must check that the caller may export *this* workspace, through the shared permission check, and the worker should use a role limited to reading that tenant\'s documents.',
        question: 'An admin removes the user mid-export. What should happen?', options: ['The export re-checks permission at a recent version before delivering, so a removed user does not receive it', 'Nothing; the export already started', 'The workspace is deleted'], answer: 0 },
      { text: 'Exports are high-risk, so they bypass the decision cache and check at a version at least as new as the request. A removed user mid-export gets nothing.',
        question: 'What should be logged?', options: ['Who exported which workspace, when, and the size, with an alert on unusual volume', 'Nothing, to save storage', 'The full contents of the export'], answer: 0 },
      { text: 'Log the export event (not its contents) and alert on spikes. Summary for the review: "Resource-level authorization in the service, a scoped worker role, a fresh check before delivery, and audited exports with anomaly alerts." Four comments, each tied to a module of this course.' },
    ],
    hints: ['Entry point and asset, authorization, revocation, audit.'],
    explanation: 'A review uses the whole course: threat modeling finds the risky entry point, authorization placement fixes the check, consistency handles mid-flight revocation, and audit logging supports investigation.',
    skills: ['threat-modeling', 'authorization'],
  }),
  stepsEx({
    slug: 'worked-lab-jwt-rotation',
    title: 'Scheduling a signing key rotation',
    prompt: 'Interviewer: **"Access tokens live 15 minutes. Verifiers cache the public key set for up to 10 minutes. Plan rotating the signing key starting at 12:00."**',
    steps: [
      { text: 'At 12:00, publish the new key (`k2`) in the key set without signing with it.',
        question: 'When can the signer switch to k2?', options: ['12:10, after every verifier\'s cache has refreshed', '12:00, immediately', '12:15, right after the 15-minute token lifetime ends'], answer: 0 },
      { text: 'Verifiers may hold a key set fetched at 11:59:59 until 12:09:59, so the switch waits for the 10-minute cache: k2 signs from 12:10, and k1 stops signing at exactly 12:10, leaving no gap.',
        question: 'Until when must k1 remain verifiable?', options: ['12:25: the last k1 token, signed just before 12:10, lives 15 minutes', '12:10', '12:15'], answer: 0 },
      { text: 'k1 verifies until at least 12:25, then it can be removed from the key set. The checks: no moment without a signer, no token that stops verifying before it expires, no key signing before it is published.',
        question: 'The old key leaked. What changes?', options: ['Switch as fast as caches allow and accept that some valid sessions are logged out', 'Nothing; keep the same schedule', 'Keep signing with k1 until 12:25, then switch every service to k2 at the same moment'], answer: 0 },
      { text: 'For a leak, compress the schedule and accept logouts: stop accepting k1 early, because every minute it verifies is a minute stolen tokens work. Saying both schedules, and the cost of the emergency one, is the complete answer.' },
    ],
    hints: ['Publish, wait for caches, switch, verify one token lifetime longer.'],
    explanation: 'The four timestamps come straight from two numbers (cache time and token lifetime). The leak variant shows the trade-off between availability (no logouts) and exposure (stolen tokens still valid).',
    skills: ['secrets-management'],
  }),
  stepsEx({
    slug: 'worked-lab-redirect-chain',
    title: 'Checking a redirect chain hop by hop',
    prompt: 'An "import image from URL" request starts at `https://cdn.example.net/cat.png`. Walk the fetcher through the chain.',
    steps: [
      { text: 'Hop 0: parse the URL (https, port 443, no credentials), resolve `cdn.example.net` to `93.184.216.34`, which is public. Fetch from exactly that address.',
        question: 'The response is `302 Location: /img/cat-large.png`. What does the fetcher do?', options: ['Resolve the relative location against the current URL, re-resolve the host, and run every check again', 'Follow it without checks because it is the same host that already passed validation on the first request', 'Fail: redirects are never allowed'], answer: 0 },
      { text: 'Hop 1: `https://cdn.example.net/img/cat-large.png`. Same host, but DNS is resolved again; this time it returns `10.0.0.12`.',
        question: 'What happens now?', options: ['Refuse with "private ip" before connecting', 'Connect, since the host already passed on hop 0', 'Retry the first address'], answer: 0 },
      { text: 'The fetch stops with `private ip` at hop 1 and nothing internal is contacted. This is DNS rebinding: a name that answered public first and internal next. Re-resolving and re-checking every hop is what caught it.',
        question: 'What else should the system do with this event?', options: ['Log the rejection and alert on repeated private-address rejections', 'Silently return a placeholder image and forget it, so the user is not bothered', 'Add the address to an allowlist'], answer: 0 },
      { text: 'Log the rejection with the URL and reason; repeated ones are probes or misconfigurations worth a look. And the network layer, an egress proxy that cannot reach `10.0.0.0/8`, would have blocked the connection even if this check had a bug.' },
    ],
    hints: ['Every hop is a new request.'],
    explanation: 'The example exercises the whole fetcher contract: parse, resolve, check, pin, re-resolve on each hop, stop before connecting, and log. The closing line restates why the network layer comes first in the design.',
    skills: ['threat-modeling', 'crud-validation'],
  }),
  stepsEx({
    slug: 'worked-lab-access-review',
    title: 'Running a usage-driven access review',
    prompt: 'Quarterly review. Grants: Ana `prod-db-admin` (writes last week), Ben `prod-db-admin` (only reads in 90 days), Dee `support-console` (last used 200 days ago), Gus `support-console` (left the company), Eli `prod-db-admin` (granted 10 days ago, not used yet).',
    steps: [
      { text: 'Apply the strongest rule first: people who left lose everything.',
        question: 'What happens to Gus?', options: ['Revoke: he is no longer active', 'Keep: the account used it recently', 'Recertify next quarter'], answer: 0 },
      { text: 'Gus is revoked regardless of usage. Next, grants unused for the whole window are revoked, unless they are too new to judge.',
        question: 'What about Dee and Eli?', options: ['Revoke Dee (unused for months); keep Eli in the grace period', 'Revoke both', 'Keep both'], answer: 0 },
      { text: 'Dee loses the console; Eli\'s brand-new grant gets a grace period so a new joiner is not revoked before their first use.',
        question: 'Ben holds a write-capable role but only reads. What is the right call?', options: ['Downgrade him to a read-only role', 'Revoke all of his access', 'Promote him to a broader admin role'], answer: 0 },
      { text: 'Ben moves to read-only, and Ana keeps her role (if it was reviewed recently, otherwise she is recertified). The output is a short list each owner can act on in minutes, which is why usage-driven reviews actually get done.' },
    ],
    hints: ['Left the company, unused, over-privileged, due for review, keep.'],
    explanation: 'The rules apply in a fixed precedence, and each produces an action rather than a question for the owner. The grace period and the downgrade option are what keep reviews from causing collateral damage.',
    skills: ['authorization'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
