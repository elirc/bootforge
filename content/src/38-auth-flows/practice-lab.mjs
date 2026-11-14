import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Web Security & Auth course, practiced through different teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course. **Answer it in your head (or out loud) before you flip.** Pulling the answer out of memory is the practice; rereading notes feels productive but builds much weaker memories.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or it was wrong. The card comes back tomorrow.
- **Got it**: you produced it with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *Why does a remember-me token have both a selector and a validator?*

1. Commit to an answer first, for example: "so the server can look the token up without comparing the secret in the query, and store only a hash of the secret."
2. Flip and compare. The back also mentions that a leaked table cannot be replayed.
3. You had the core idea but missed one consequence, so **Got it** is honest. If you had only recognized the answer after flipping, that would be **Again**.

### Common mistakes

- Flipping immediately. With no committed answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized. Recognition is not recall.
- Rushing through the deck. Ten honest cards beat forty skimmed ones.
`, [
  flashcard({ slug: 'card-scrypt-params', front: 'What do scrypt\'s `N`, `r`, and `p` parameters control?', back: '`N` is the cost (a power of two; time and memory scale with it), `r` is the block size (memory per step), and `p` is parallelism. A typical production setting is `N = 2**17, r = 8, p = 1`.', explanation: 'Memory-hardness is what makes scrypt expensive to attack with GPUs, and every parameter is stored in the record so old hashes keep verifying.', skills: ['authentication'] }),
  flashcard({ slug: 'card-rehash-moment', front: 'When can a server upgrade a password hash to stronger parameters?', back: 'Only right after a **successful login**, because that is the only time it sees the plaintext. Weak legacy hashes can instead be **wrapped** (scrypt over the old digest) in a batch job.', explanation: 'Verify first, then rehash. Rehashing on a failed attempt would replace the real password with a wrong one.', skills: ['authentication'] }),
  flashcard({ slug: 'card-host-prefix', front: 'What does the `__Host-` cookie prefix force?', back: 'The browser accepts the cookie only if it is `Secure`, has `Path=/`, and has **no** `Domain` attribute.', explanation: 'The prefix makes the browser enforce safe settings, so a subdomain or an HTTP page cannot overwrite the session cookie.', skills: ['http-semantics'] }),
  flashcard({ slug: 'card-two-timeouts', front: 'What is the difference between an idle timeout and an absolute timeout?', back: 'Idle counts from the **last request** (`lastSeenAt`); absolute counts from **login** (`createdAt`). Constant activity defeats an idle timeout but never an absolute one.', explanation: 'Absolute timeouts bound how long a stolen session can be kept alive, so rotation must preserve `createdAt`.', skills: ['authentication'] }),
  flashcard({ slug: 'card-dummy-hash', front: 'Why does a login handler verify against a dummy hash when the email is unknown?', back: 'So unknown and known emails take the same time. Returning early for unknown users lets attackers enumerate accounts by timing.', explanation: 'Uniform messages hide which part failed; uniform work hides it from a stopwatch.', skills: ['authentication'] }),
  flashcard({ slug: 'card-remember-theft', front: 'A remember-me selector is found but the validator does not match. What should the server do?', back: 'Treat it as **theft**: revoke all of that user\'s remember-me tokens and require a password login.', explanation: 'With rotation, a legitimate client always holds the newest validator, so a mismatch means two parties share the token.', skills: ['tokens'] }),
  flashcard({ slug: 'card-reset-rules', front: 'List four rules for password reset tokens.', back: 'Random (32 bytes) and stored hashed; short-lived; single-use, with older tokens invalidated; same response whether or not the email exists. After a reset, revoke sessions.', explanation: 'A reset link is a temporary password delivered by email, so it gets the same protection as a password.', skills: ['tokens'] }),
  flashcard({ slug: 'card-oauth-state-nonce', front: 'What is the difference between OAuth `state` and OIDC `nonce`?', back: '`state` ties the **callback** to the browser that started the flow (stops login CSRF). `nonce` ties the **ID token** to that login request (stops token replay).', explanation: 'Both are random values the client stores and checks, but they protect different messages.', skills: ['authentication'] }),
  flashcard({ slug: 'card-pkce', front: 'How is a PKCE `code_challenge` computed with the S256 method?', back: '`base64url(sha256(code_verifier))`, without padding. The verifier is 43 to 128 random unreserved characters, revealed only at the token endpoint.', explanation: 'A stolen authorization code is useless without the verifier, which never travels through the browser redirect.', skills: ['authentication'] }),
  flashcard({ slug: 'card-totp-replay', front: 'How does TOTP verification stay tolerant of clock drift but reject replays?', back: 'Accept the current step ±1 (the window), and accept only steps **strictly greater** than the stored `lastUsedStep`.', explanation: 'The window absorbs drift and slow typing; `lastUsedStep` makes each code usable once.', skills: ['authentication'] }),
  flashcard({ slug: 'card-mass-assignment', front: 'What is mass assignment, and how do you defend against it?', back: 'Copying a whole request body into a record, so an attacker can add fields like `role: "admin"`. Defend by copying only an allowlist of fields, as `pickAllowed(body, ["title", "done"])` does.', explanation: 'The client decides which keys appear in the body, so the server must decide which keys it accepts.', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-escape-on-output', front: 'Where should HTML escaping happen: when input arrives, or when it is rendered?', back: 'When it is rendered, for the specific output context. Store the raw text. Escaping on input corrupts data for other contexts (JSON, SQL, email) and is easy to double-escape.', explanation: 'Validate on the way in; escape on the way out, matched to where the text ends up.', skills: ['injection-defense'] }),
  flashcard({ slug: 'card-idor', front: 'User A changes `/api/invoices/1041` to `/api/invoices/1042` and sees user B\'s invoice. What is the bug called, and what is the fix?', back: 'An insecure direct object reference (IDOR), a broken ownership check. Scope every lookup by the authenticated user, for example `WHERE id = ? AND owner_id = ?`, and treat a missing or foreign record the same way.', explanation: 'Ids in URLs are guessable. Access depends on who is asking, not on knowing the id.', skills: ['authorization'] }),
  flashcard({ slug: 'card-parameterized', front: 'Why do parameterized queries stop SQL injection, and what can a `?` placeholder not hold?', back: 'The SQL text and the values travel separately, so a value can never change the query\'s structure. A placeholder can hold **values** only, not identifiers such as column names. Those need an allowlist.', explanation: '`ORDER BY ?` binds a constant, not a column, so sort columns must come from a fixed menu.', skills: ['injection-defense'] }),
  flashcard({ slug: 'card-csrf', front: 'Why does CSRF work, and what are two defenses?', back: 'The browser attaches cookies to any request to your site, even one triggered by another site. Defend with a per-session CSRF token that the attacker cannot read, and with `SameSite` cookies.', explanation: 'CSRF abuses the browser\'s automatic credentials, so the defense requires something the attacker\'s page cannot supply.', skills: ['authentication'] }),
  flashcard({ slug: 'card-open-redirect', front: 'Why is `//evil.example` dangerous as a post-login `?next=` value, even though it starts with `/`?', back: 'A leading `//` is a protocol-relative URL, so the browser goes to `evil.example`. Accept only paths that start with a single `/`, with no second slash or backslash.', explanation: 'Open redirects make phishing links look like they come from your domain.', skills: ['injection-defense'] }),
  flashcard({ slug: 'card-csp-nonce', front: 'How does a nonce-based `script-src` stop an XSS payload that slipped past escaping?', back: 'The server sends a fresh random nonce per response and puts it only on its own `<script nonce="...">` tags. Injected scripts and inline handlers have no nonce, so the browser refuses to run them.', explanation: "CSP is the second layer. `'unsafe-inline'` or a wildcard source switches the protection off.", skills: ['injection-defense'] }),
  flashcard({ slug: 'card-cors-not-csrf', front: 'Does a missing or strict CORS policy protect a cookie-authenticated API from CSRF?', back: 'No. A cross-site form POST is a simple request: it is sent with cookies and runs without any preflight. CORS only decides whether the calling page may **read** the response.', explanation: 'Use CSRF tokens and SameSite cookies for unwanted sends; use an exact origin allowlist for permitted reads.', skills: ['http-semantics'] }),
  flashcard({ slug: 'card-ssrf-checks', front: 'Name four checks before your server fetches a user-supplied webhook URL.', back: 'Only `https:` on the default port and no credentials; resolve the host and block **every** private, loopback, link-local or metadata address; connect to the checked address; do not follow redirects (or re-check each hop).', explanation: 'SSRF defence reasons about where the packets go, not about how the hostname looks.', skills: ['injection-defense'] }),
  flashcard({ slug: 'card-proto-pollution', front: 'How can `JSON.parse` plus a deep merge give every object an `isAdmin` property?', back: 'JSON.parse turns `"__proto__"` into an ordinary own key; a naive merge then writes into `target["__proto__"]`, which is `Object.prototype`. Skip `__proto__`, `constructor` and `prototype`, and merge own keys only.', explanation: 'Keys are input too. Use `Map` or `Object.create(null)` for user-keyed lookups.', skills: ['injection-defense'] }),
  flashcard({ slug: 'card-passkey-storage', front: 'What does a server store for a passkey, and why is a leak of it harmless for login?', back: 'The credential id, the **public** key, the signature counter and the user id. A public key can verify a signature but never produce one.', explanation: "Passkeys move the secret to the user's device; recovery flows become the weakest path.", skills: ['authentication'] }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled, and you put them in order. It isolates **program structure**: what has to happen first, what belongs inside a block, and where values are returned. In auth code, order is often the whole point: verify before you upgrade, check the signature before you trust a claim, validate state before you read the code.

Some problems include **distractors**: plausible lines that do not belong. Leave them out.

### Worked example

Goal: \`consumeResetToken(tokens, token, now)\`. Scrambled:

\`\`\`js
  rec.usedAt = now;
function consumeResetToken(tokens, token, now) {
  if (!rec || rec.usedAt !== null || now >= rec.expiresAt) return null;
  return rec.userId;
  const rec = tokens.get(sha256(token));
}
\`\`\`

Reasoning: the signature comes first and the brace last. You cannot check \`rec\` before looking it up, so the lookup is second. The guard comes next. The token must be marked used **before** returning the user id, otherwise the function returns before the write happens.

### Common mistakes

- Ignoring indentation, which shows nesting.
- Putting a security check after the code it is supposed to protect.
- Choosing a distractor that "works" but skips a check, such as an \`===\` comparison instead of a constant-time one.
`, [
  parsonsEx({
    slug: 'parsons-hash-record',
    title: 'Hash a new password',
    prompt: 'Arrange the lines into `hashPassword(password, randomBytes)`, which returns `scrypt$N$r$p$salt$hash` with a fresh 16-byte salt.',
    lines: [
      'function hashPassword(password, randomBytes) {',
      '  const salt = randomBytes(16);',
      '  const key = scryptSync(password.normalize("NFKC"), salt, 32, { N: 1024, r: 8, p: 1 });',
      "  return ['scrypt', 1024, 8, 1, salt.toString('hex'), key.toString('hex')].join('$');",
      '}',
    ],
    distractors: ["  const salt = Buffer.from('static-salt');"],
    hints: ['A salt must be unique per record.'],
    explanation: 'A fresh salt, then the key, then a self-describing record. A static salt (the distractor) makes equal passwords hash equally across users, which defeats the purpose of salting.',
    skills: ['authentication'],
  }),
  parsonsEx({
    slug: 'parsons-session-get',
    title: 'Look up a session with two timeouts',
    prompt: 'Arrange the lines into `getSession(sessions, sid, now, policy)`.',
    lines: [
      'function getSession(sessions, sid, now, policy) {',
      '  const key = sha256(sid);',
      '  const s = sessions.get(key);',
      '  if (!s) return null;',
      '  if (now - s.createdAt >= policy.absoluteMs || now - s.lastSeenAt >= policy.idleMs) {',
      '    sessions.delete(key);',
      '    return null;',
      '  }',
      '  return { ...s, lastSeenAt: now };',
      '}',
    ],
    hints: ['Hash first; the map is keyed by hash.', 'Expired sessions are deleted before returning null.'],
    explanation: 'The raw id is hashed before any lookup, both timeouts are checked against their own reference timestamps, and expired sessions are cleaned up on sight. Only a live session gets a refreshed `lastSeenAt`.',
    skills: ['authentication'],
  }),
  parsonsEx({
    slug: 'parsons-login-uniform',
    title: 'A login with no enumeration leak',
    prompt: 'Arrange the lines into `login(deps, email, password)`, returning a new session id or `null`.',
    lines: [
      'function login({ users, verify, dummyHash, createSession }, email, password) {',
      '  const user = users.get(email.trim().toLowerCase());',
      '  const ok = verify(password, user ? user.hash : dummyHash);',
      '  if (!user || !ok) return null;',
      '  return createSession(user.id);',
      '}',
    ],
    distractors: ['  if (!user) return null;'],
    hints: ['Verify must run whether or not the user exists.'],
    explanation: 'Verification always runs, against the real hash or the dummy, so both failure paths take the same time. The distractor returns early for unknown users, which is the timing leak.',
    skills: ['authentication'],
  }),
  parsonsEx({
    slug: 'parsons-rotate-validator',
    title: 'Rotate a remember-me validator',
    prompt: 'Arrange the lines into `rotate(db, selector, validator, newValidator)`, which returns the new cookie or `null` (revoking everything on a mismatch).',
    lines: [
      'function rotate(db, selector, validator, newValidator) {',
      '  const rec = db.get(selector);',
      '  if (!rec) return null;',
      '  if (!hashesMatch(sha256(validator), rec.validatorHash)) {',
      '    revokeAllFor(db, rec.userId);',
      '    return null;',
      '  }',
      '  rec.validatorHash = sha256(newValidator);',
      "  return selector + ':' + newValidator;",
      '}',
    ],
    hints: ['A mismatch is handled before anything is changed.'],
    explanation: 'Look up, check, and only then rotate. The mismatch branch revokes every token of the user because a stale validator means the token was copied.',
    skills: ['tokens'],
  }),
  parsonsEx({
    slug: 'parsons-pkce-check',
    title: 'Server-side PKCE check',
    prompt: 'Arrange the lines into `pkceOk(stored, verifier)`, where `stored` holds the `challenge` and `method` saved with the authorization code.',
    lines: [
      'function pkceOk(stored, verifier) {',
      "  if (stored.method !== 'S256' || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return false;",
      "  const computed = createHash('sha256').update(verifier).digest('base64url');",
      '  return safeEqual(computed, stored.challenge);',
      '}',
    ],
    distractors: ['  return verifier === stored.challenge;'],
    hints: ['Reject unsupported methods and malformed verifiers before hashing.'],
    explanation: 'The server refuses the weak `plain` method, validates the verifier format, hashes it, and compares with the stored challenge. Comparing the verifier directly with the challenge (the distractor) can never succeed with S256.',
    skills: ['authentication'],
  }),
  parsonsEx({
    slug: 'parsons-hotp',
    title: 'HOTP in six lines',
    prompt: 'Arrange the lines into `hotp(key, counter)` returning a 6-digit code.',
    lines: [
      'function hotp(key, counter) {',
      '  const buf = Buffer.alloc(8);',
      '  buf.writeBigUInt64BE(BigInt(counter));',
      "  const mac = createHmac('sha1', key).update(buf).digest();",
      '  const o = mac[mac.length - 1] & 0x0f;',
      '  const bin = ((mac[o] & 0x7f) << 24) | (mac[o + 1] << 16) | (mac[o + 2] << 8) | mac[o + 3];',
      "  return String(bin % 1000000).padStart(6, '0');",
      '}',
    ],
    distractors: ['  return String(bin % 1000000);'],
    hints: ['Codes like 012345 must keep their leading zero.'],
    explanation: 'Counter bytes, HMAC, offset from the last byte, 31-bit chunk, then modulo and padding. Without `padStart` (the distractor), about one code in ten would be too short.',
    skills: ['authentication'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show a nearly finished program with a few blanks. Each blank is one decision, which is often exactly where auth bugs live: the encoding of a salt, the comparison operator in a replay check, the attribute that makes a cookie Secure.

Type exactly what belongs in each blank. Extra spaces do not matter, and in code blanks a trailing semicolon is ignored.

### Worked example

\`\`\`js
const salt = Buffer.from(saltHex, ___);
\`\`\`

The salt is stored as hex text. Without an encoding argument, \`Buffer.from\` treats the string as UTF-8 and produces the bytes of the characters \`'0'\`, \`'1'\`, and so on, so every derived key is wrong. The blank is \`'hex'\` (either quote style is accepted).

### Common mistakes

- Typing a whole expression when the blank is one token.
- Mixing up similar names: \`base64\` is not \`base64url\`, and \`no-store\` is not \`no-cache\`.
- Forgetting that code blanks are case-sensitive: \`HS256\` is not \`hs256\`.
`, [
  fillEx({
    slug: 'fill-salt-encoding',
    title: 'Decode the stored salt',
    prompt: 'Complete the verification code so the stored hex salt and hash are decoded correctly and compared safely.',
    template: "const salt = Buffer.from(saltHex, ___);\nconst expected = Buffer.from(hashHex, 'hex');\nconst actual = scryptSync(password, salt, expected.___, { N, r, p });\nreturn ___(actual, expected);",
    blanks: [["'hex'", '"hex"'], ['length'], ['timingSafeEqual', 'crypto.timingSafeEqual']],
    hints: ['The derived key must be exactly as long as the stored one.'],
    explanation: 'Hex decoding recovers the real salt bytes, deriving `expected.length` bytes guarantees equal lengths, and `timingSafeEqual` compares without leaking timing.',
    skills: ['authentication'],
  }),
  fillEx({
    slug: 'fill-session-cookie',
    title: 'A hardened session cookie',
    prompt: 'Complete the Set-Cookie value for a session id that scripts cannot read, is HTTPS-only, and is not sent on cross-site subrequests.',
    template: "'__Host-sid=' + sid + '; Path=/; ___; ___; SameSite=___'",
    blanks: [['HttpOnly'], ['Secure'], ['Lax', 'Strict']],
    hints: ['Two flags and one SameSite value.'],
    explanation: '`HttpOnly` hides the cookie from `document.cookie`, `Secure` keeps it off plain HTTP (and is required by the `__Host-` prefix), and `SameSite=Lax` (or `Strict`) blocks most cross-site request forgery.',
    skills: ['http-semantics', 'authentication'],
  }),
  fillEx({
    slug: 'fill-throttle-status',
    title: 'Throttled login response',
    prompt: 'Complete the response for a login attempt made during a lockout delay.',
    template: "return { status: ___, headers: { '___': String(Math.ceil((nextAllowedAt - now) / 1000)) } };",
    blanks: [['429'], ['retry-after', 'Retry-After']],
    hints: ['Too Many Requests, plus a header saying when to come back.'],
    explanation: '429 tells the client it is being rate limited, and `Retry-After` gives the wait in seconds. Answering before running the password check also saves the server from doing scrypt work for an attacker.',
    skills: ['rate-limiting', 'http-semantics'],
  }),
  fillEx({
    slug: 'fill-reset-page-headers',
    title: 'Keep the reset token private',
    prompt: 'The reset page has the token in its URL. Fill in the header values.',
    template: "res.setHeader('Referrer-Policy', '___');\nres.setHeader('Cache-Control', '___');",
    blanks: [['no-referrer'], ['no-store']],
    hints: ['Both values start with "no-".'],
    explanation: 'Without `no-referrer`, any third-party resource on the page receives the full URL, token included. `no-store` keeps the page out of shared and browser caches.',
    skills: ['tokens', 'http-semantics'],
  }),
  fillEx({
    slug: 'fill-hmac-verify',
    title: 'Verify a signed link',
    prompt: 'Complete the verification of a `body.mac` token signed with HMAC-SHA256.',
    template: "const [body, mac] = token.split('.');\nconst expected = createHmac('___', secret).update(___).digest('base64url');",
    blanks: [['sha256'], ['body']],
    hints: ['The MAC was computed over the first part of the token.'],
    explanation: 'Recompute the MAC with the same algorithm over the same bytes the signer used, the encoded body, and compare it with the received MAC in constant time before trusting the payload.',
    skills: ['tokens'],
  }),
  fillEx({
    slug: 'fill-authorize-params',
    title: 'An authorization request',
    prompt: 'Fill in the parameter values for an authorization-code request with PKCE.',
    template: "url.searchParams.set('response_type', '___');\nurl.searchParams.set('code_challenge_method', '___');\nurl.searchParams.set('scope', 'openid email');",
    blanks: [['code'], ['S256']],
    hints: ['The flow is named after what comes back in the redirect.'],
    explanation: '`response_type=code` selects the authorization-code flow, and `S256` tells the server to hash the verifier with SHA-256. The `openid` scope is what turns OAuth into OIDC and produces an ID token.',
    skills: ['authentication'],
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom. Read the code, trace the example in your head, and click the line that **causes** the bug, not the line where the wrong value finally shows up.

Auth bugs are often silent: nothing crashes, the happy path works, and the hole only appears when someone tries an attack. Practicing on symptoms like "the old link still works" or "the code works twice" trains you to ask what the code allows, not just what it does.

### Worked example

\`\`\`js
function checkState(session, params) {
  const expected = session.oauthState;
  if (params.get('state') == expected) return true;
  return false;
}
\`\`\`

Symptom: a callback with **no** state parameter is accepted for a user who never started a sign-in. Trace it: \`session.oauthState\` is \`undefined\`, and \`params.get('state')\` returns \`null\`. \`null == undefined\` is \`true\`. The bug is on line 3: compare with \`===\` **and** reject a missing expected value.

### Common mistakes

- Clicking the \`return\` line where the bad result leaves the function, instead of the comparison that produced it.
- Selecting several lines when only one must change.
`, [
  spotEx({
    slug: 'spot-verify-current-params',
    title: 'Old users locked out',
    prompt: 'After raising N from 1024 to 2048, **every user created before the change** fails to log in with the correct password. New users are fine. Click the buggy line.',
    code: code`
      function verifyPassword(password, record, current) {
        const [alg, , , , saltHex, hashHex] = record.split('$');
        if (alg !== 'scrypt') return false;
        const expected = Buffer.from(hashHex, 'hex');
        const actual = scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length, current);
        return timingSafeEqual(actual, expected);
      }`,
    bugLines: [5],
    hints: ['Which parameters produced the old records?'],
    explanation: 'Line 5 derives the key with the **current** parameters instead of the N, r, and p stored in the record, so old records never match. The destructuring on line 2 also skips those fields; the fix is to parse them and pass `{ N, r, p }` from the record.',
    skills: ['debugging', 'authentication'],
  }),
  spotEx({
    slug: 'spot-logout-path',
    title: 'Logout does not log out',
    prompt: 'The session cookie was set with `Path=/`. After clicking logout on `/account/settings`, the browser still sends the cookie on every request. The server session is destroyed correctly. Click the buggy line.',
    code: code`
      function logoutResponse() {
        return {
          status: 204,
          setCookie: 'sid=; Max-Age=0; Path=/account; HttpOnly; Secure',
        };
      }`,
    bugLines: [4],
    hints: ['Browsers identify a cookie by name, domain, and path together.'],
    explanation: 'Line 4 deletes a cookie named `sid` with `Path=/account`, which is a different cookie from the one set with `Path=/`. The deletion must repeat the original path (and domain) exactly.',
    skills: ['debugging', 'http-semantics'],
  }),
  spotEx({
    slug: 'spot-rotation-createdat',
    title: 'Sessions that never expire',
    prompt: 'Absolute timeout is 8 hours, and sessions are rotated every 15 minutes. Monitoring shows sessions that are **three days old** and still valid. Click the buggy line.',
    code: code`
      function rotate(sessions, oldKey, newKey, now) {
        const s = sessions.get(oldKey);
        if (!s) return false;
        sessions.delete(oldKey);
        sessions.set(newKey, { userId: s.userId, createdAt: now, lastSeenAt: now });
        return true;
      }`,
    bugLines: [5],
    hints: ['Which timestamp does the absolute timeout measure from?'],
    explanation: 'Line 5 resets `createdAt` to `now` on every rotation, so the absolute timeout restarts every 15 minutes and never fires. Rotation must copy `createdAt: s.createdAt`.',
    skills: ['debugging', 'authentication'],
  }),
  spotEx({
    slug: 'spot-reset-not-single-use',
    title: 'A reset link that works forever',
    prompt: 'A password reset link can be used **again and again** until it expires, each time setting a new password. Click the buggy line.',
    code: code`
      function redeem(tokens, token, now, newHash, setPassword) {
        const rec = tokens.get(sha256(token));
        if (!rec || now >= rec.expiresAt) return false;
        setPassword(rec.userId, newHash);
        return true;
      }`,
    bugLines: [3],
    hints: ['Which condition is missing from the validity check?'],
    explanation: 'Line 3 checks existence and expiry but never whether the token was already used. It should also reject `rec.usedAt !== null`, and the function must set `rec.usedAt = now` after a successful reset. The guard is the line to fix.',
    skills: ['debugging', 'tokens'],
  }),
  spotEx({
    slug: 'spot-email-change-switch',
    title: 'Locked out by a typo',
    prompt: 'A user mistypes their new email address in "change email". From then on, login, password reset, and notifications all go to the mistyped address, and the user is locked out. Click the buggy line.',
    code: code`
      function requestEmailChange(user, newEmail, sendLink) {
        const updated = { ...user, email: newEmail, emailVerified: false };
        sendLink(newEmail);
        return updated;
      }`,
    bugLines: [2],
    hints: ['When should the working address actually change?'],
    explanation: 'Line 2 switches `email` before the new address is proven. It should only set `pendingEmail: newEmail` and keep the verified address in place until the link sent to the new address is clicked.',
    skills: ['debugging', 'authentication'],
  }),
  spotEx({
    slug: 'spot-alg-from-header',
    title: 'Unsigned tokens accepted',
    prompt: 'A pentester sends an ID token with header `{"alg":"none"}` and an empty signature. Your app accepts it as valid. Click the buggy line.',
    code: code`
      function signatureOk(token, key) {
        const [h, p, sig] = token.split('.');
        const header = JSON.parse(Buffer.from(h, 'base64url').toString());
        if (header.alg === 'none') return sig === '';
        const expected = createHmac('sha256', key).update(h + '.' + p).digest('base64url');
        return safeEqual(sig, expected);
      }`,
    bugLines: [4],
    hints: ['Who should decide which algorithm is acceptable?'],
    explanation: 'Line 4 lets the token\'s own header choose "no signature", so any forged token passes. The algorithm must be pinned by your configuration: `if (header.alg !== "HS256") return false;`.',
    skills: ['debugging', 'tokens'],
  }),
  spotEx({
    slug: 'spot-aud-missing',
    title: 'Logged in with another app\'s token',
    prompt: 'An attacker runs a different app on the same identity provider. They take an ID token issued to **their** app for a victim and present it to yours, and your app logs them in as the victim. Click the buggy line.',
    code: code`
      function checkClaims(c, { issuer, clientId, nonce, now }) {
        if (c.iss !== issuer) return false;
        if (c.aud === undefined) return false;
        if (now >= c.exp) return false;
        if (c.nonce !== nonce) return false;
        return true;
      }`,
    bugLines: [3],
    hints: ['A valid signature proves who issued the token, not whom it was for.'],
    explanation: 'Line 3 only checks that `aud` exists. It must check that `aud` includes your `clientId`; otherwise any token the provider issued to any app is accepted.',
    skills: ['debugging', 'tokens'],
  }),
  spotEx({
    slug: 'spot-totp-millis',
    title: 'Codes never match',
    prompt: 'Every TOTP code users type is rejected, even with perfectly synced clocks. HOTP itself passes the RFC test vectors. Click the buggy line.',
    code: code`
      function currentCode(secret, nowMs) {
        const counter = Math.floor(nowMs / 30);
        return hotp(secret, counter);
      }`,
    bugLines: [2],
    hints: ['What unit does TOTP use for time?'],
    explanation: 'Line 2 divides milliseconds by 30, producing a counter 1000 times too large. TOTP uses Unix **seconds**: `Math.floor(nowMs / 1000 / 30)`.',
    skills: ['debugging', 'authentication'],
  }),
  spotEx({
    slug: 'spot-escape-order', title: 'Double-escaped output',
    prompt: '`escapeHtml("<b>")` returns `"&amp;lt;b&amp;gt;"`, which the page displays as `&lt;b&gt;`. Click the buggy line.',
    code: code`
      function escapeHtml(s) {
        return s
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;")
          .replaceAll('"', "&quot;")
          .replaceAll("&", "&amp;");
      }`,
    bugLines: [6],
    hints: ['Which replacement re-escapes the output of the others?'],
    explanation: 'The `&` replacement on line 6 runs last, so it turns the `&` in `&lt;` into `&amp;`. It must move to the start of the chain so later entities are left alone.',
    skills: ['debugging', 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-redirect-includes', title: 'Redirected to a look-alike',
    prompt: 'After login, `?next=https://evil.example/?myapp.example` sends the user to evil.example. Click the buggy line.',
    code: code`
      function safeRedirect(target) {
        if (typeof target !== "string") return "/";
        if (target.includes("myapp.example")) return target;
        if (target.startsWith("/") && !target.startsWith("//")) return target;
        return "/";
      }`,
    bugLines: [3],
    hints: ['Can an attacker put your domain name anywhere in their URL?'],
    explanation: 'Line 3 trusts any URL that mentions the domain, and an attacker controls the whole string. Dropping that line leaves only the strict relative-path rule, the safe default for post-login redirects. (A complete guard also rejects backslashes and control characters such as tab, which browsers strip, so `/\\t/evil.example` is not as local as it looks.)',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-fail-open-role', title: 'A typo grants everything',
    prompt: 'A user whose role was mistyped as `"superuser"` can delete any post. `rolePerms` has only `admin`, `editor`, and `viewer`. Click the buggy line.',
    code: code`
      function can(user, permission, rolePerms) {
        if (!Array.isArray(user.roles)) return false;
        for (const role of user.roles) {
          if (!rolePerms[role]) return true;
          if (rolePerms[role].includes(permission)) return true;
        }
        return false;
      }`,
    bugLines: [4],
    hints: ['What should an unknown role grant?'],
    explanation: 'Line 4 treats an unknown role as "allow everything". Authorization must fail closed: an unknown role should be skipped with `continue` so it grants nothing.',
    skills: ['debugging', 'authorization'],
  }),
  spotEx({
    slug: 'spot-owner-from-body', title: 'Editing someone else\'s note',
    prompt: 'User A edits user B\'s note by sending `{ "ownerId": "B", "title": "pwned" }`. Auth middleware sets `req.userId`. Click the buggy line.',
    code: code`
      function updateNote(req, res) {
        const note = notes.find((n) => n.id === req.params.id);
        if (!note || note.ownerId !== req.body.ownerId) return res.status(404).json({ error: "not found" });
        note.title = req.body.title;
        return res.json(note);
      }`,
    bugLines: [3],
    hints: ['Who controls `req.body`?'],
    explanation: 'Line 3 compares the owner with a value the attacker supplies, so they can claim any owner. It must compare with `req.userId`, which comes from the verified session.',
    skills: ['debugging', 'authorization'],
  }),
  spotEx({
    slug: 'spot-sql-concat', title: 'Everyone is Ada',
    prompt: 'Searching for the name `x\' OR \'1\'=\'1` returns the first user, and searching for `O\'Brien` throws a SQL syntax error. Click the buggy line.',
    code: code`
      function getUserByName(db, name) {
        const sql = "SELECT id, name FROM users WHERE name = '" + name + "'";
        const row = db.prepare(sql).get();
        return row ? { ...row } : null;
      }`,
    bugLines: [2],
    hints: ['Where does the user input end up?'],
    explanation: 'The damage happens when line 3 runs the query, but the cause is line 2, which splices the input into the SQL text. Use a placeholder, `WHERE name = ?`, and pass `name` to `.get(name)`.',
    skills: ['debugging', 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-csrf-fail-open', title: 'Forms without tokens accepted',
    prompt: 'A cross-site form that omits the CSRF field entirely is accepted. Click the buggy line.',
    code: code`
      function verifyCsrf(sessionId, key, submitted) {
        if (!submitted) return true;
        const expected = csrfTokenFor(sessionId, key);
        return submitted === expected;
      }`,
    bugLines: [2],
    hints: ['What should happen when the token is missing?'],
    explanation: 'Line 2 fails open: a missing token is treated as valid, which is exactly what an attacker\'s form sends. A missing, empty, or non-string token must return `false`.',
    skills: ['debugging', 'authentication'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: an attack and its defense, a token and where it is stored, a claim and what it proves. Seeing them side by side helps you tell apart things that are easy to confuse, like \`state\` and \`nonce\`, or idle and absolute timeouts.

### Worked example

Match each token to how the server stores it:

- session id → \`sha256(sid)\` as the lookup key
- password → a scrypt record with salt and parameters
- remember-me validator → \`sha256(validator)\` next to a plain selector

Start with the pair you are surest of. A password needs a **slow** hash, so it must be the scrypt record. The other two are random secrets that a fast hash is enough for; the selector detail decides the last one.

### Common mistakes

- Guessing early. Place the pairs you are sure of first; each one narrows the rest.
- Matching on a shared keyword instead of the actual meaning.
`, [
  matchEx({
    slug: 'match-attack-defense',
    title: 'Attacks and defenses',
    prompt: 'Match each attack with the defense from this course that stops it.',
    pairs: [
      ['Session fixation', 'Issue a new session id at login'],
      ['User enumeration by timing', 'Verify against a dummy hash'],
      ['Login CSRF in OAuth', 'Random state checked on callback'],
      ['Intercepted authorization code', 'PKCE code_verifier'],
      ['Replayed TOTP code', 'Accept only steps after lastUsedStep'],
      ['Stolen remember-me cookie', 'Rotate the validator on every use'],
    ],
    hints: ['Two of these are OAuth-specific.'],
    explanation: 'Each defense targets one specific attack. Knowing which is which helps in reviews: a flow without `state` is open to login CSRF even if it uses PKCE, and vice versa.',
    skills: ['authentication'],
  }),
  matchEx({
    slug: 'match-storage',
    title: 'How each secret is stored',
    prompt: 'Match each secret with how the server stores it.',
    pairs: [
      ['Password', 'scrypt record with salt and parameters'],
      ['Session id', 'SHA-256 digest used as the lookup key'],
      ['Password reset token', 'SHA-256 digest with expiry and usedAt'],
      ['TOTP secret', 'Retrievable bytes, since codes must be computed'],
      ['Recovery codes', 'SHA-256 digests, each removed after use'],
    ],
    hints: ['Only one of these must be readable by the server in its original form.'],
    explanation: 'Low-entropy passwords need a slow hash; high-entropy random tokens only need a fast one. The TOTP secret is the exception: the server must compute codes from it, so it is stored retrievably (ideally encrypted at rest).',
    skills: ['tokens', 'authentication'],
  }),
  matchEx({
    slug: 'match-claims',
    title: 'ID token claims',
    prompt: 'Match each ID token claim with the question it answers.',
    pairs: [
      ['`iss`', 'Which provider issued this?'],
      ['`aud`', 'Which client is it meant for?'],
      ['`sub`', 'Which user, stably, at that provider?'],
      ['`exp`', 'Until when may it be accepted?'],
      ['`nonce`', 'Does it belong to this login request?'],
    ],
    explanation: 'A valid ID token must answer all five correctly for your app, right now. Identify users with `iss` plus `sub`, never with email alone.',
    skills: ['tokens'],
  }),
  matchEx({
    slug: 'match-status-codes',
    title: 'Auth responses',
    prompt: 'Match each situation with the right response.',
    pairs: [
      ['Wrong password', '401 with a generic message'],
      ['Too many login attempts', '429 with Retry-After'],
      ['Forgot-password for any email', '202 with the same message every time'],
      ['Logout', '204 plus a clearing Set-Cookie'],
      ['Weak new password on reset', '422, token stays usable'],
    ],
    hints: ['One of these responds identically whether or not the account exists.'],
    explanation: 'Consistent, non-revealing responses are part of the security design: they stop enumeration, tell clients when to retry, and avoid burning a reset link on a validation error.',
    skills: ['http-semantics', 'authentication'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. It is one of the fastest ways to learn a new kind of problem, as long as you stay active.

At each checkpoint, **predict the next step before you reveal it**. Predicting and then checking is far stronger than reading passively.

### Worked example

This lesson's exercises *are* the worked examples. Each one traces a complete auth flow from this course, from the first request to the final state. Try this on each:

1. Read the step and picture the data: what is in the cookie, the database row, the URL?
2. Answer the checkpoint before revealing the next step.
3. When you are wrong, find the exact rule you missed (for example "verify before upgrade") and say it out loud.

### Common mistakes

- Clicking through without predicting.
- Reading only the final code. The decisions along the way are what you are meant to learn.
`, [
  stepsEx({
    slug: 'worked-full-login',
    title: 'A login from start to finish',
    prompt: 'Ana (MFA enabled, record `scrypt$1024$...`, current policy N = 2048) signs in. Follow the request through every layer.',
    steps: [
      { text: 'The handler normalizes `" Ana@X.com"` to `ana@x.com`, checks the throttle for `ana@x.com|<ip>` (no delay active), and verifies the password against her record using the record\'s N = 1024.',
        question: 'Verification succeeds. What happens to the hash?', options: ['It is rehashed with N = 2048 and saved', 'Nothing: a stored hash never changes once it is written', 'It is deleted until MFA passes'], answer: 0 },
      { text: 'A successful verify plus `needsRehash` triggers a login-time upgrade. The throttle state for her key is cleared.',
        question: 'Ana has MFA enabled. Does she get a session cookie now?', options: ['No: the login state becomes mfa-pending', 'Yes: MFA is checked on the next request', 'Yes, but only with SameSite=Strict'], answer: 0 },
      { text: 'The state machine moves to `mfa-pending` with `attempts: 0`. No session is issued yet. She types a code; the server tries steps current ±1, skipping any step at or before `lastUsedStep`.',
        question: 'The code matches step current - 1. What must be stored?', options: ['lastUsedStep = current - 1, so the code cannot be replayed', 'Nothing: the session alone is proof enough', 'The six-digit code itself, in plain text'], answer: 0 },
      { text: 'With `lastUsedStep` updated, the state becomes `authenticated`. Now the server creates a **fresh** session (never one from the request), stores `sha256(sid)`, and sends `__Host-sid=<sid>; Path=/; HttpOnly; Secure; SameSite=Lax`.' },
    ],
    hints: ['Each layer finishes its job before the next begins.'],
    explanation: 'Password verification, opportunistic rehash, MFA with replay protection, and a fresh hashed session form one pipeline. Skipping any stage (for example issuing the session before MFA) undoes the protection of the others.',
    skills: ['authentication'],
  }),
  stepsEx({
    slug: 'worked-reset-flow',
    title: 'Password reset under attack',
    prompt: 'An attacker knows Ana\'s email and is logged into her account with a stolen session. Ana notices and resets her password.',
    steps: [
      { text: 'Ana submits "forgot password". The server deletes her outstanding reset tokens, stores `sha256(token)` with a 30-minute expiry, and emails her the link. The response is the same 202 it gives for any email.',
        question: 'The attacker also requests a reset for Ana a minute later. What happens to Ana\'s link?', options: ['It is superseded; only the newest works', 'Both links keep working until each one expires', 'The attacker\'s request fails with a 429 for that email'], answer: 0 },
      { text: 'Only the newest token is valid, but that link went to **Ana\'s** inbox too. The attacker cannot read it. Ana uses the latest email and submits a strong new password.',
        question: 'What must happen besides storing the new password hash?', options: ['Mark it used, drop other tokens, revoke sessions', 'Only mark the token used, so the link cannot be replayed', 'Email Ana a notice and keep her sessions, so she stays logged in'], answer: 0 },
      { text: 'Revoking sessions is what evicts the attacker, who was already logged in. Without that step the reset changes the password but leaves the intruder inside.',
        question: 'The attacker replays an old link from Ana\'s inbox that they somehow obtained. Response?', options: ['The same generic "invalid or expired link" error', 'A message saying that the link was already used', 'A new link, sent to the email address on file'], answer: 0 },
      { text: 'Used, superseded, expired, and unknown tokens all get one generic error. The flow ends with a new password, no valid reset links, and no sessions other than the one Ana creates by logging in again.' },
    ],
    hints: ['Think about what the attacker already has, not just what they could steal.'],
    explanation: 'A reset is a recovery from possible compromise, so it must clean up everything an attacker might hold: other reset links, sessions, and remember-me tokens.',
    skills: ['tokens', 'authentication'],
  }),
  stepsEx({
    slug: 'worked-oidc-signin',
    title: 'Sign in with an identity provider',
    prompt: 'app.test (a single-page app with a small backend) adds "Sign in with ExampleID" using the authorization-code flow with PKCE and OIDC.',
    steps: [
      { text: 'Before redirecting, the app generates three random values: `state`, `nonce`, and a `code_verifier`. It stores all three in the user\'s pre-login session and sends `state`, `nonce`, and `code_challenge = base64url(sha256(verifier))` with `code_challenge_method=S256`.',
        question: 'Which of the three values never appears in the browser redirect?', options: ['The code_verifier, kept in the session', 'The state, which the callback checks', 'The nonce, which ends up in the ID token'], answer: 0 },
      { text: 'Only the challenge travels in the redirect; the verifier is revealed later over the back channel. The provider authenticates the user and redirects to `/callback?code=...&state=...`.',
        question: 'What does the callback check before calling /token?', options: ['state matches the stored value (then delete it)', 'That the code is at least 32 characters', 'Nothing: the provider already validated everything'], answer: 0 },
      { text: 'State matches and is deleted. The backend POSTs the code, redirect URI, and **verifier** to /token. The provider hashes the verifier and compares it with the stored challenge, then returns an access token and an ID token.',
        question: 'The ID token signature is valid. Which claims must still be checked?', options: ['iss, aud, exp/iat, and nonce', 'Only exp', 'None; the signature covers everything'], answer: 0 },
      { text: 'After `iss`, `aud`, time, and `nonce` checks pass, the app looks up the identity `iss|sub`. Found: log in that user. Not found and the email belongs to an existing account: ask the user to log in with their password and link the provider explicitly, never auto-link by email. Finally the app issues its **own** session cookie.' },
    ],
    hints: ['state, nonce, and the verifier each protect a different message.'],
    explanation: 'State protects the callback, PKCE protects the code, nonce protects the ID token, and `iss` + `sub` protects account linking. A complete integration uses all four.',
    skills: ['authentication'],
  }),
  stepsEx({
    slug: 'worked-mfa-enroll',
    title: 'Enrolling an authenticator app',
    prompt: 'Ben turns on two-factor authentication. Walk through enrollment and his first login with it.',
    steps: [
      { text: 'Ben re-enters his password (step-up for a sensitive change). The server generates a 20-byte secret, stores `mfa: { status: "pending", secret }`, and shows a QR code of `otpauth://totp/BootForge:ben%40x.com?secret=...&issuer=BootForge`.',
        question: 'Ben scans it. Is MFA now active?', options: ['No: he must first confirm with a code', 'Yes: scanning the QR code is enough to switch it on', 'Yes, once he has downloaded his recovery codes'], answer: 0 },
      { text: 'He types the code shown in his app. It matches the current step, so the server sets `status: "enabled"` and records that step as `lastUsedStep`, so the setup code cannot be reused. It also shows ten recovery codes **once** and stores only their SHA-256 hashes.',
        question: 'Ben logs out and back in 10 seconds later, typing the same code (same 30 s step). Result?', options: ['Rejected: that step is not later than lastUsedStep', 'Accepted: it is still inside the ±1 window', 'Accepted, because it is a new login session'], answer: 0 },
      { text: 'Replay protection rejects it. Ben waits for the next code and gets in. A month later he loses his phone and logs in with a recovery code typed as `abcd efgh`.',
        question: 'How should the server handle that input?', options: ['Normalize it (no spaces or dashes, upper-case), hash, match, delete', 'Compare the raw text with the stored plain-text codes', 'Reject it: recovery codes must be typed with the dash'], answer: 0 },
      { text: 'The normalized code matches one stored hash, which is removed so it cannot work twice. Ben is told he has nine codes left and is prompted to enroll a new authenticator, which repeats the pending-then-confirm flow.' },
    ],
    hints: ['Trust the secret only after the user proves their app computes it.'],
    explanation: 'Enrollment is two-phase, the first accepted code counts toward replay protection, and recovery codes are hashed, normalized, and single-use. Each rule prevents a specific lockout or bypass.',
    skills: ['authentication'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
