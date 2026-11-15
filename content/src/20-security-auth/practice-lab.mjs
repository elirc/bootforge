import { lesson, module_, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';

// Practice Lab: the whole Web Security & Auth course, practiced through the wave-7 teaching methods.

const recall = lesson('recall-deck', 'Recall Deck', `
## How to use a recall deck

Each card asks one question from this course. **Answer it in your head (or out loud) before you flip.**
Pulling the answer out of memory is the practice. Rereading notes feels productive, but it builds much weaker memories than retrieval does.

After you flip, rate yourself honestly:

- **Again**: you could not produce the answer, or you got it wrong. The card comes back tomorrow.
- **Got it**: you produced the answer with some effort.
- **Easy**: instant and confident.

### Worked example

Card: *What does a valid token signature prove, and what does it not prove?*

1. Commit to an answer first, for example "it proves the token is safe to use".
2. Flip: a valid signature proves the token was issued by someone holding the key and was not edited. It does **not** prove the token is unexpired, unrevoked, or that the user may do the requested action.
3. Your answer missed the second half, so press **Again**. In security, the half you forget is usually where the bug is.

### Common mistakes

- Flipping immediately. If you never commit to an answer, there was no retrieval.
- Rating "Got it" for an answer you only recognized after flipping. Recognition is not recall.
- Learning the defense without the attack. Each card makes more sense when you can say what goes wrong without it.
`, [
  flashcard({ slug: 'card-allowlist', front: 'Why is allowlist validation preferred over blocklist filtering?', back: 'An allowlist says exactly what is valid (for example `/^[a-z0-9_]{3,20}$/`) and rejects everything else. A blocklist tries to list every bad input, and attackers only need one encoding or character you forgot.', explanation: 'The set of good inputs is small and known. The set of bad inputs is open-ended.', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-attacker-controls', front: 'Which parts of an HTTP request can an attacker set to arbitrary values?', back: 'All of them: the path, query string, body, headers (including `Host` and custom `x-` headers), and cookies. Nothing that arrives in the request is trusted until the server checks it.', explanation: 'Browsers and forms are only one way to send requests. A script can send any bytes it wants.', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-typeof-first', front: 'Why should a validator check `typeof value === "string"` before testing a regex?', back: 'JSON bodies can carry arrays, numbers, or objects. `regex.test(["ada"])` coerces the array to the string `"ada"` and passes, so a non-string slips through.', explanation: 'Type checks come first because later checks assume a type they never verified.', skills: ['crud-validation', 'type-narrowing'] }),
  flashcard({ slug: 'card-mass-assignment', front: 'What is mass assignment, and how do you defend against it?', back: 'Copying a whole request body into a record, so an attacker can add fields like `role: "admin"`. Defend by copying only an allowlist of fields, as `pickAllowed(body, ["title", "done"])` does.', explanation: 'The client decides which keys appear in the body, so the server must decide which keys it accepts.', skills: ['crud-validation'] }),
  flashcard({ slug: 'card-escape-on-output', front: 'Where should HTML escaping happen: when input arrives, or when it is rendered?', back: 'When it is rendered, for the specific output context. Store the raw text. Escaping on input corrupts data for other contexts (JSON, SQL, email) and is easy to double-escape.', explanation: 'Validate on the way in; escape on the way out, matched to where the text ends up.', skills: ['injection-defense'] }),
  flashcard({ slug: 'card-ampersand-first', front: 'In a sequential HTML escaper, why must `&` be replaced first?', back: 'The other replacements produce entities that contain `&`. If `<` became `&lt;` first, replacing `&` afterwards would turn it into `&amp;lt;`, which displays literally as `&lt;`.', explanation: 'Order matters whenever one replacement\'s output contains another replacement\'s input.', skills: ['injection-defense'] }),
  flashcard({ slug: 'card-javascript-href', front: 'Why is escaping alone not enough for a user-supplied link in `href`?', back: '`javascript:alert(1)` contains no characters that need escaping, yet it runs code when clicked. You also need a scheme allowlist: `http://`, `https://`, or a site-relative `/path`.', explanation: 'Escaping protects the HTML syntax. It cannot judge what a URL will do.', skills: ['injection-defense'] }),
  flashcard({ slug: 'card-hash-properties', front: 'Name three properties that make SHA-256 useful for integrity checks.', back: '**Deterministic** (same input, same digest), **one-way** (you cannot recover the input), and the **avalanche effect** (a one-character change produces a completely different digest). Finding collisions is also infeasible.', explanation: 'Together these mean a matching digest is strong evidence the content is unchanged.' }),
  flashcard({ slug: 'card-hash-not-encryption', front: 'Why can\'t you "decrypt" a password hash to help a user recover their password?', back: 'Hashing is one-way, not encryption. There is no key and no way back. The right flow is a password **reset** that lets the user set a new password.', explanation: 'If a system can show you your old password, it is storing it in a recoverable form, which is a red flag.', skills: ['authentication'] }),
  flashcard({ slug: 'card-hmac-vs-hash', front: 'Why does a webhook use HMAC-SHA256 instead of a plain `sha256(body)`?', back: 'Anyone can compute `sha256` of a modified body, so a plain hash proves nothing about who sent it. An HMAC needs the shared secret key, so only the real sender can produce a valid tag.', explanation: 'The key turns an integrity check into an authenticity check.', skills: ['tokens'] }),
  flashcard({ slug: 'card-salt', front: 'What problem does a per-user salt solve?', back: 'Without salts, two users with the same password get the same hash, and attackers can use precomputed tables. A unique salt per user makes every hash different and forces attackers to crack each one separately.', explanation: 'Salts are not secret. They are stored next to the hash, as in the `salt:hash` record format.', skills: ['authentication'] }),
  flashcard({ slug: 'card-slow-kdf', front: 'Why is a fast hash like SHA-256 the wrong tool for storing passwords, even with a salt?', back: 'Attackers with a leaked database can try billions of guesses per second. Password storage needs a deliberately slow, tunable function such as `scrypt`, bcrypt, or Argon2.', explanation: 'Speed is good for checksums and bad for anything an attacker can brute-force offline.', skills: ['authentication'] }),
  flashcard({ slug: 'card-constant-time', front: 'Why compare secret tags in constant time instead of with `===`?', back: 'A comparison that stops at the first mismatch takes slightly longer when more leading characters match. By timing many requests, an attacker can recover a valid tag one character at a time. Use `crypto.timingSafeEqual` (after checking lengths).', explanation: 'Constant-time comparison removes the timing signal that leaks how close a guess was.', skills: ['tokens'] }),
  flashcard({ slug: 'card-token-readable', front: 'A signed token carries its payload as base64url JSON. Who can read the claims?', back: 'Anyone who has the token. base64url is an encoding, not encryption. Never put secrets such as passwords in a signed token.', explanation: 'Signing protects integrity, not confidentiality.', skills: ['tokens'] }),
  flashcard({ slug: 'card-signature-proves', front: 'What does a valid token signature prove, and what must you still check?', back: 'It proves the token came from a key holder and was not altered. You must still check expiry (`exp <= now` means expired), revocation, and whether this user is authorized for this action.', explanation: 'Verification is the first gate, not the last one.', skills: ['tokens', 'authorization'] }),
  flashcard({ slug: 'card-session-vs-token', front: 'A laptop is stolen. Which design lets you cut off its access immediately: server-side sessions or stateless signed tokens?', back: 'Server-side sessions: delete the session record and the next request fails. Stateless tokens stay valid until they expire unless every verifier also checks a revocation denylist.', explanation: 'Stateless tokens trade instant revocation for not needing a lookup on every request.', skills: ['authentication', 'tokens'] }),
  flashcard({ slug: 'card-rotate-on-login', front: 'Why issue a new session id at login?', back: 'To defeat **session fixation**. If an attacker planted a known session id before login, rotating means that id never becomes authenticated. Remove the old entry and create a new one.', explanation: 'Any change in privilege, such as logging in, is a reason to rotate the session id.', skills: ['authentication'] }),
  flashcard({ slug: 'card-cookie-flags', front: 'What do `HttpOnly`, `Secure`, and `SameSite=Lax` each do on a session cookie?', back: '`HttpOnly`: page JavaScript cannot read it, which limits XSS theft. `Secure`: sent only over HTTPS. `SameSite=Lax`: not sent on cross-site POSTs or subrequests, which blunts CSRF.', explanation: 'Each flag closes a different path to stealing or misusing the cookie.', skills: ['authentication'] }),
  flashcard({ slug: 'card-authn-vs-authz', front: 'What is the difference between authentication and authorization, and which status codes go with each?', back: 'Authentication answers "who are you?"; failing it is **401**. Authorization answers "may you do this?"; failing it is **403** (or 404 to hide that the resource exists).', explanation: 'A valid session only proves identity. Every action still needs its own permission check.', skills: ['authorization'] }),
  flashcard({ slug: 'card-idor', front: 'User A changes `/api/invoices/1041` to `/api/invoices/1042` and sees user B\'s invoice. What is the bug called, and what is the fix?', back: 'An insecure direct object reference (IDOR), a broken ownership check. Scope every lookup by the authenticated user, for example `WHERE id = ? AND owner_id = ?`, and treat a missing or foreign record the same way.', explanation: 'Ids in URLs are guessable. Access depends on who is asking, not on knowing the id.', skills: ['authorization'] }),
  flashcard({ slug: 'card-owner-from-session', front: 'Where should an update handler get the owner id it scopes by?', back: 'From the authenticated identity, such as `req.userId` set by auth middleware. Never from the request body or query, which the attacker controls.', explanation: 'Taking the owner from the body lets an attacker simply claim to be someone else.', skills: ['authorization'] }),
  flashcard({ slug: 'card-deny-default', front: 'A user has the role `"superuser"`, which is not in the role-to-permission table. What should a permission check return?', back: '`false`. Unknown roles grant nothing. Authorization should fail closed: when in doubt, deny.', explanation: 'Failing open turns every typo or stale role into an accidental privilege grant.', skills: ['authorization'] }),
  flashcard({ slug: 'card-parameterized', front: 'Why do parameterized queries stop SQL injection, and what can a `?` placeholder not hold?', back: 'The SQL text and the values travel separately, so a value can never change the query\'s structure. A placeholder can hold **values** only, not identifiers such as column names. Those need an allowlist.', explanation: '`ORDER BY ?` binds a constant, not a column, so sort columns must come from a fixed menu.', skills: ['injection-defense'] }),
  flashcard({ slug: 'card-csrf', front: 'Why does CSRF work, and what are two defenses?', back: 'The browser attaches cookies to any request to your site, even one triggered by another site. Defend with a per-session CSRF token that the attacker cannot read, and with `SameSite` cookies.', explanation: 'CSRF abuses the browser\'s automatic credentials, so the defense requires something the attacker\'s page cannot supply.', skills: ['authentication'] }),
  flashcard({ slug: 'card-open-redirect', front: 'Why is `//evil.example` dangerous as a post-login `?next=` value, even though it starts with `/`?', back: 'A leading `//` is a protocol-relative URL, so the browser goes to `evil.example`. Accept only paths that start with a single `/`, with no second slash, no backslash and no control characters (the URL parser deletes tab and newline, so `/` + tab + `/evil.example` also becomes `//evil.example`).', explanation: 'Open redirects make phishing links look like they come from your domain. A sturdier check resolves the target with `new URL(target, base)`, requires the same origin, and redirects to its pathname, search and hash.' }),
]);

const parsons = lesson('parsons', 'Parsons Problems', `
## Arrange the lines

A Parsons problem gives you every line of a correct solution, scrambled. Your job is to put them in order.
In security code, **order is often the defense itself**: type checks run before regexes, signatures are verified before claims are trusted, and a lockout check runs before the password result counts.

Some problems include **distractors**: plausible lines that do not belong. In this lab they are usually the insecure version of a line, so leaving them out is the lesson.

### Worked example

Goal: verify a signed token. Scrambled:

\`\`\`js
  if (sig !== expected) return null;
function verify(token, key) {
  const [body, sig] = token.split(".");
  return JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
}
  const expected = createHmac("sha256", key).update(body).digest("base64url");
\`\`\`

Reasoning: the signature must be checked **before** the payload is parsed and returned. So split first, recompute the expected signature from the body, reject a mismatch, and only then decode. Returning the payload earlier would trust unverified data.

### Common mistakes

- Trusting data before checking it. If a line reads claims or roles, ask whether verification has already happened.
- Picking the distractor because it looks shorter. Insecure code is often simpler, which is why it gets written.
- Ignoring guards that protect later lines from crashing, such as a \`typeof\` check before a string method.
`, [
  parsonsEx({
    slug: 'parsons-username', title: 'Username allowlist', difficulty: 1,
    prompt: 'Arrange the lines into `isValidUsername(value)`: a string of 3 to 20 lowercase letters, digits, or underscores. Non-strings are invalid.',
    lines: ['function isValidUsername(value) {', '  if (typeof value !== "string") return false;', '  return /^[a-z0-9_]{3,20}$/.test(value);', '}'],
    distractors: ['  return /[a-z0-9_]{3,20}/.test(value);'],
    hints: ['Without anchors, the regex only needs to match somewhere inside the string.'],
    explanation: 'The type check rejects arrays and numbers that a regex would coerce. The anchored pattern must match the whole string. The unanchored distractor accepts `"ada<script>"` because `"ada"` matches inside it.',
    skills: ['crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-parse-quantity', title: 'Parse a quantity field',
    prompt: 'Arrange the lines into `parseQuantity(raw)`: accept only strings of 1 to 3 digits whose value is at least 1, and return the number. Return `null` for anything else.',
    lines: ['function parseQuantity(raw) {', '  if (typeof raw !== "string" || !/^\\d{1,3}$/.test(raw)) return null;', '  const n = Number(raw);', '  return n >= 1 ? n : null;', '}'],
    hints: ['Check the shape of the string before converting it.'],
    explanation: 'The guard rejects non-strings and anything that is not 1 to 3 digits, such as `"-1"` or `"1e3"`. Only then is the string converted, and the final check rejects `"0"` and `"000"`.',
    skills: ['crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-pick-allowed', title: 'Block mass assignment',
    prompt: 'Arrange the lines into `pickAllowed(body, allowed)`: return a new object with only the allowed keys that are own properties of `body`.',
    lines: ['function pickAllowed(body, allowed) {', '  const out = {};', '  for (const key of allowed) {', '    if (Object.hasOwn(body, key)) out[key] = body[key];', '  }', '  return out;', '}'],
    distractors: ['  const out = { ...body };'],
    hints: ['Start from an empty object and add only what the allowlist names.'],
    explanation: 'Looping over the allowlist means the server decides which keys exist in the result. Starting from a copy of the body (the distractor) would keep extra keys like `role: "admin"`.',
    skills: ['crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-safe-redirect', title: 'Safe post-login redirect',
    prompt: 'Arrange the lines into `safeRedirect(target)`: return `target` only when it is a string starting with a single `/`, containing no backslash and no ASCII control character. Otherwise return `"/"`.',
    lines: ['function safeRedirect(target) {', '  if (typeof target !== "string" || !target.startsWith("/")) return "/";', '  if (target.startsWith("//") || target.includes("\\\\") || /[\\x00-\\x1f\\x7f]/.test(target)) return "/";', '  return target;', '}'],
    hints: ['The second check calls string methods, so something must guarantee a string first.'],
    explanation: 'The first guard rejects non-strings and absolute URLs, which also protects the second line from calling methods on a non-string. The second rejects protocol-relative `//evil.example`, backslash tricks, and control characters: the browser deletes tab, CR and LF while parsing, so `/` + tab + `/evil.example` would become `//evil.example`. Only safe relative paths reach the return.',
  }),
  parsonsEx({
    slug: 'parsons-sha256', title: 'A SHA-256 hex digest', difficulty: 1,
    prompt: 'Arrange the lines into `sha256Hex(text)`, which returns the lowercase hex SHA-256 digest of a UTF-8 string.',
    lines: ['function sha256Hex(text) {', '  return createHash("sha256")', '    .update(text, "utf8")', '    .digest("hex");', '}'],
    hints: ['You feed data in before you ask for the result.'],
    explanation: '`createHash` picks the algorithm, `update` feeds the data, and `digest` finishes and encodes the result. Calling `digest` ends the hash, so it must come last.',
  }),
  parsonsEx({
    slug: 'parsons-verify-password', title: 'Verify a salted password',
    prompt: 'Arrange the lines into `verifyPassword(password, stored)`: `stored` is `"salt:hash"`, where `hash` is the hex of `scryptSync(password, salt, 64)`. Reject a stored key that is not 64 bytes, then recompute scrypt with the stored salt and compare the bytes in constant time.',
    lines: ['function verifyPassword(password, stored) {', '  const [salt, hash] = stored.split(":");', '  const expected = Buffer.from(hash, "hex");', '  if (expected.length !== 64) return false;', '  return timingSafeEqual(scryptSync(password, salt, 64), expected);', '}'],
    distractors: ['  return scryptSync(password, salt, 64).toString("hex") === hash;', '  const attempt = createHash("sha256").update(salt + ":" + password).digest("hex");'],
    hints: ['The attempt must be derived exactly the way the stored key was made, with the stored salt.', '`timingSafeEqual` throws on Buffers of different lengths, so the length guard comes before it.'],
    explanation: 'The stored record carries its own salt, so verification splits it out and re-runs scrypt with it. `timingSafeEqual` reads every byte, while the `===` distractor stops at the first mismatch and leaks timing. The SHA-256 distractor is a fast hash, which lets anyone holding a stolen table test billions of guesses per second.',
    skills: ['authentication', 'password-storage'],
  }),
  parsonsEx({
    slug: 'parsons-constant-time', title: 'Constant-time comparison',
    prompt: 'Arrange the lines into `constantTimeEqual(a, b)`: return `false` for different lengths. Otherwise XOR every character pair into an accumulator with no early exit, and return whether it stayed 0.',
    lines: ['function constantTimeEqual(a, b) {', '  if (a.length !== b.length) return false;', '  let diff = 0;', '  for (let i = 0; i < a.length; i++) {', '    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);', '  }', '  return diff === 0;', '}'],
    distractors: ['    if (a[i] !== b[i]) return false;'],
    hints: ['The whole point is to never stop early inside the loop.'],
    explanation: 'XOR is 0 only for equal characters, and `|=` remembers any difference, so the loop always runs to the end. The distractor returns at the first mismatch, which leaks timing information.',
    skills: ['tokens'],
  }),
  parsonsEx({
    slug: 'parsons-sign-token', title: 'Sign a token',
    prompt: 'Arrange the lines into `signToken(payload, key)`: encode the payload as base64url JSON, compute the base64url HMAC-SHA256 of that encoded body, and return `body + "." + sig`.',
    lines: ['function signToken(payload, key) {', '  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");', '  const sig = createHmac("sha256", key).update(body).digest("base64url");', '  return body + "." + sig;', '}'],
    distractors: ['  const sig = createHash("sha256").update(body).digest("base64url");'],
    hints: ['Which function needs the secret key?'],
    explanation: 'The body is encoded first because the signature covers the exact encoded text. The HMAC requires `key`, so only the server can produce it. The plain-hash distractor can be recomputed by anyone who edits the body.',
    skills: ['tokens'],
  }),
  parsonsEx({
    slug: 'parsons-verify-token', title: 'Verify before you trust',
    prompt: 'Arrange the lines into `verifyToken(token, key)`: require exactly two parts, recompute the signature, return `null` on a mismatch, and only then decode the payload.',
    lines: ['function verifyToken(token, key) {', '  const parts = token.split(".");', '  if (parts.length !== 2) return null;', '  const [body, sig] = parts;', '  const expected = createHmac("sha256", key).update(body).digest("base64url");', '  if (sig !== expected) return null;', '  return JSON.parse(Buffer.from(body, "base64url").toString("utf8"));', '}'],
    hints: ['Decoding is the last step. Nothing about the payload is trusted before the signature check.'],
    explanation: 'Structure is checked first, then the signature is recomputed over the encoded body and compared. The payload is decoded only after the check passes. A production version would also compare in constant time and catch JSON errors.',
    skills: ['tokens'],
  }),
  parsonsEx({
    slug: 'parsons-authenticate', title: 'The token gate',
    prompt: 'Arrange the lines into `authenticate(token, key, now)`: return `{ ok: false, reason: "bad-signature" }` when verification fails, `{ ok: false, reason: "expired" }` when `exp <= now`, else `{ ok: true, userId: payload.sub }`.',
    lines: ['function authenticate(token, key, now) {', '  const payload = verifyToken(token, key);', '  if (payload === null) return { ok: false, reason: "bad-signature" };', '  if (typeof payload.exp === "number" && payload.exp <= now) return { ok: false, reason: "expired" };', '  return { ok: true, userId: payload.sub };', '}'],
    distractors: ['  const payload = decodePayload(token.split(".")[0]);'],
    hints: ['Which line gets claims without checking the signature?'],
    explanation: 'The payload comes from `verifyToken`, so a forged token returns `null` and stops at the first guard. Expiry is checked next with the injected clock. The distractor decodes claims without verifying them, so anyone could forge a `sub`.',
    skills: ['tokens', 'authentication'],
  }),
  parsonsEx({
    slug: 'parsons-rotate-session', title: 'Rotate the session at login',
    prompt: 'Arrange the lines into `rotateSession(store, oldId, newId, now, ttlMs)`: if `oldId` exists, return a new store without it, where `newId` maps to the same user with a fresh expiry. Otherwise return the store unchanged.',
    lines: ['function rotateSession(store, oldId, newId, now, ttlMs) {', '  const session = store[oldId];', '  if (!session) return store;', '  const { [oldId]: removed, ...rest } = store;', '  return { ...rest, [newId]: { userId: session.userId, expiresAt: now + ttlMs } };', '}'],
    distractors: ['  return { ...store, [newId]: { userId: session.userId, expiresAt: now + ttlMs } };'],
    hints: ['The old id must stop working.'],
    explanation: 'Destructuring with a computed key removes `oldId` from the copy, and the new id is added to that copy. The distractor spreads the whole store, so the old id, possibly planted by an attacker, stays valid.',
    skills: ['authentication', 'immutability'],
  }),
  parsonsEx({
    slug: 'parsons-require-role', title: 'requireRole middleware',
    prompt: 'Arrange the lines into `makeRequireRole(role)`: no `req.user` responds 401, a user without the role responds 403, otherwise call `next()`.',
    lines: ['function makeRequireRole(role) {', '  return (req, res, next) => {', '    if (!req.user) return res.status(401).json({ error: "unauthorized" });', '    if (!req.user.roles.includes(role)) return res.status(403).json({ error: "forbidden" });', '    return next();', '  };', '}'],
    hints: ['The role check reads `req.user.roles`, so `req.user` must exist first.'],
    explanation: 'Authentication is checked before authorization. That gives the right status codes and keeps the role check from crashing on a missing user. Only a request that passes both reaches `next()`.',
    skills: ['authorization'],
  }),
  parsonsEx({
    slug: 'parsons-find-owned', title: 'Ownership-scoped lookup',
    prompt: 'Arrange the lines into `findOwned(items, id, ownerId)`: return a copy of the item with that id only when it belongs to `ownerId`. Missing and foreign items both return `null`.',
    lines: ['function findOwned(items, id, ownerId) {', '  const item = items.find((it) => it.id === id);', '  if (!item || item.ownerId !== ownerId) return null;', '  return { ...item };', '}'],
    distractors: ['  if (!item) return null;'],
    hints: ['Finding the item is not the same as being allowed to see it.'],
    explanation: 'One guard handles both "not found" and "not yours" the same way, so a response never reveals whether a foreign id exists. The distractor only checks existence, which is exactly the IDOR bug.',
    skills: ['authorization'],
  }),
  parsonsEx({
    slug: 'parsons-param-login', title: 'Injection-proof login',
    prompt: 'Arrange the lines into `login(db, username, password)`: look up the account with a parameterized query, derive the attempt with scrypt and the row\'s salt in JavaScript, compare it with the stored key using `safeEqual` (a length check plus `timingSafeEqual`), and return the id on a match or `null`.',
    lines: ['function login(db, username, password) {', '  const row = db.prepare("SELECT id, salt, password_hash FROM accounts WHERE username = ?").get(username);', '  if (!row) return null;', '  const attempt = scryptSync(password, row.salt, 64);', '  return safeEqual(attempt, Buffer.from(row.password_hash, "hex")) ? row.id : null;', '}'],
    distractors: ['  const row = db.prepare("SELECT id, salt, password_hash FROM accounts WHERE username = \'" + username + "\'").get();'],
    hints: ['User input should travel as a bound value, never as SQL text.'],
    explanation: 'The `?` placeholder sends `username` separately from the SQL, so `x\' OR \'1\'=\'1` is just an odd name. The concatenated distractor lets the input rewrite the query. The scrypt call uses the row\'s salt, so a missing row must be handled first.',
    skills: ['injection-defense', 'authentication'],
  }),
  parsonsEx({
    slug: 'parsons-sliding-limit', title: 'Sliding-window limiter',
    prompt: 'Arrange the lines into `slidingLimit(timestamps, now, limit, windowMs)`: keep timestamps with `t > now - windowMs`. If fewer than `limit` remain, allow and record `now`; otherwise block without recording.',
    lines: ['function slidingLimit(timestamps, now, limit, windowMs) {', '  const live = timestamps.filter((t) => t > now - windowMs);', '  if (live.length < limit) return { allowed: true, timestamps: [...live, now] };', '  return { allowed: false, timestamps: live };', '}'],
    distractors: ['  return { allowed: false, timestamps: [...live, now] };'],
    hints: ['Blocked requests should not count against future requests.'],
    explanation: 'Old timestamps are pruned first, then the remaining count decides. Only allowed requests are recorded. The distractor records blocked requests too, so a client that keeps retrying stays locked out forever.',
    skills: ['rate-limiting'],
  }),
]);

const fill = lesson('fill-in', 'Fill in the Blanks', `
## Complete the code

Completion problems show nearly finished security code with a few blanks. Each blank is one decision, and in security code a single token often decides between safe and exploitable: \`^\` and \`$\` on a regex, \`<=\` instead of \`<\` on an expiry, \`?\` instead of string concatenation.

Type exactly what belongs in each blank. Code blanks are case-sensitive and ignore extra spaces. Prose blanks (marked as text) ignore case.

### Worked example

\`\`\`js
const row = db.prepare("SELECT id FROM users WHERE name = ___").get(name);
\`\`\`

The value is passed separately to \`.get(name)\`, so the SQL needs a placeholder where the value goes. The blank is \`?\`. Writing \`'" + name + "'\` instead would put attacker-controlled text inside the SQL itself.

### Common mistakes

- Filling a blank with something that *works* for normal input but is unsafe for hostile input. Test your answer against an attacker's value, not just a typical one.
- Mixing up similar names, such as \`createHash\` and \`createHmac\`, or \`base64\` and \`base64url\`.
- Getting boundaries backwards on expiry checks. Write the rule in words first ("expired at or after exp"), then pick the operator.
`, [
  fillEx({
    slug: 'fill-anchors', title: 'Anchor the pattern', difficulty: 1,
    prompt: 'Complete the regex so the **whole** string must be 3 to 20 lowercase letters, digits, or underscores.',
    template: 'const USERNAME = /___[a-z0-9_]{3,20}___/;',
    blanks: [['^'], ['$']],
    hints: ['One anchor pins the start, the other pins the end.'],
    explanation: '`^` and `$` force the match to cover the entire string. Without them, `"ada<script>"` passes because `"ada"` matches inside it.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-typeof-guard', title: 'Check the type first', difficulty: 1,
    prompt: 'Complete the guard so arrays and numbers from a JSON body are rejected before the regex runs.',
    template: 'function isValidSlug(value) {\n  if (___ value !== "string") return false;\n  return /^[a-z0-9-]{1,40}$/.test(value);\n}',
    blanks: [['typeof']],
    hints: ['Which operator returns a type name as a string?'],
    explanation: '`regex.test` converts its argument to a string, so `["my-post"]` would pass. The `typeof` guard makes sure only real strings reach the pattern.',
    skills: ['crud-validation', 'type-narrowing'],
  }),
  fillEx({
    slug: 'fill-has-own', title: 'Own properties only',
    prompt: 'Complete `pickAllowed` so it copies an allowed key only when the body really has it as its own property.',
    template: 'for (const key of allowed) {\n  if (Object.___(body, key)) out[key] = body[key];\n}',
    blanks: [['hasOwn']],
    hints: ['A static `Object` method checks own properties without looking up the prototype chain.'],
    explanation: '`Object.hasOwn` ignores inherited properties such as `toString`, so only keys the client actually sent and the server allows are copied.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-escape-entities', title: 'HTML entities',
    prompt: 'Complete the first two replacements of an HTML escaper, in the order they must run.',
    template: 'return s\n  .replaceAll("&", "___")\n  .replaceAll("<", "___")\n  .replaceAll(">", "&gt;");',
    blanks: [['&amp;'], ['&lt;']],
    hints: ['The ampersand entity is named "amp".'],
    explanation: '`&` becomes `&amp;` first, so the entities produced later are not escaped again. `<` becomes `&lt;`, which the browser shows as a literal less-than sign instead of opening a tag.',
    skills: ['injection-defense'],
  }),
  fillEx({
    slug: 'fill-sha256', title: 'A hex digest', difficulty: 1,
    prompt: 'Complete the call so it returns the SHA-256 digest as lowercase hex.',
    template: 'const digest = createHash("___").update(text).digest("___");',
    blanks: [['sha256'], ['hex']],
    hints: ['The algorithm name is lowercase with no dash.'],
    explanation: '`createHash("sha256")` selects the algorithm and `digest("hex")` returns 64 hex characters. The same input always produces the same digest.',
  }),
  fillEx({
    slug: 'fill-base64url', title: 'URL-safe encoding', difficulty: 1,
    prompt: 'Complete the encoding so the result is safe in URLs and cookies: `-` and `_` instead of `+` and `/`, with no padding.',
    template: 'const segment = Buffer.from(json, "utf8").toString("___");',
    blanks: [['base64url']],
    hints: ['It is the URL-safe variant of base64.'],
    explanation: '`base64url` swaps the characters that have meaning in URLs and drops `=` padding. It is an encoding, not encryption: anyone can decode it.',
    skills: ['tokens'],
  }),
  fillEx({
    slug: 'fill-hmac', title: 'Keyed signature',
    prompt: 'Complete the call so only a holder of `key` can produce the tag.',
    template: 'const tag = create___("sha256", key).update(message).digest("hex");',
    blanks: [['Hmac']],
    hints: ['A plain hash takes no key. Which function takes one?'],
    explanation: '`createHmac` mixes the secret key into the hash, so a valid tag proves the sender knew the key. `createHash` takes no key and would let anyone forge tags.',
    skills: ['tokens'],
  }),
  fillEx({
    slug: 'fill-xor-accumulate', title: 'No early exit',
    prompt: 'Complete the loop body so every character difference is remembered without stopping early.',
    template: 'let diff = 0;\nfor (let i = 0; i < a.length; i++) {\n  diff ___ a.charCodeAt(i) ^ b.charCodeAt(i);\n}\nreturn diff === 0;',
    blanks: [['|=']],
    hints: ['Bitwise OR keeps every bit that was ever set.'],
    explanation: '`diff |= x` keeps any nonzero bit from earlier pairs, so a single mismatch makes the result nonzero. The loop always runs to the end, so timing does not reveal where the first mismatch was.',
    skills: ['tokens'],
  }),
  fillEx({
    slug: 'fill-token-split', title: 'Token structure',
    prompt: 'A token is `body.signature`. Complete the structure check.',
    template: 'const parts = token.split("___");\nif (parts.length !== ___) return null;',
    blanks: [['.'], ['2']],
    hints: ['Base64url never contains the separator character.'],
    explanation: 'Splitting on `.` gives the encoded body and the signature. Anything other than exactly two parts is malformed and rejected before any crypto runs.',
    skills: ['tokens'],
  }),
  fillEx({
    slug: 'fill-exp-check', title: 'Expired at the boundary',
    prompt: 'A token is expired when its `exp` is at or before `now`. Complete the check.',
    template: 'function isExpired(payload, now) {\n  return typeof payload.exp === "number" && payload.exp ___ now;\n}',
    blanks: [['<=']],
    hints: ['"At or before" includes equality.'],
    explanation: 'With `<=`, a token whose `exp` equals `now` is already expired. Using `<` would accept it for one extra moment. The injected `now` lets a test hit that exact boundary.',
    skills: ['tokens'],
  }),
  fillEx({
    slug: 'fill-cookie-flags', title: 'Session cookie flags',
    prompt: 'Complete the header so page JavaScript cannot read the cookie and the cookie is sent only over HTTPS.',
    template: 'Set-Cookie: sid=9f2c; ___; ___; SameSite=Lax; Path=/',
    blanks: [['HttpOnly', 'httponly'], ['Secure', 'secure']],
    hints: ['One flag hides the cookie from `document.cookie`.'],
    explanation: '`HttpOnly` keeps scripts, including injected ones, from reading the session id. `Secure` stops the browser from sending it over plain HTTP, where it could be intercepted.',
    skills: ['authentication'],
  }),
  fillEx({
    slug: 'fill-create-session', title: 'Add a session immutably',
    prompt: 'Complete `createSession` so it returns a new store with the session added and an expiry `ttlMs` after `now`.',
    template: 'function createSession(store, sessionId, userId, now, ttlMs) {\n  return { ___store, [sessionId]: { userId, expiresAt: now ___ ttlMs } };\n}',
    blanks: [['...'], ['+']],
    hints: ['Copy the old entries, then add the new one.'],
    explanation: 'Spreading copies existing sessions into a new object, and the computed key adds the new one. The expiry is an absolute time, `now + ttlMs`, so later checks only compare against the clock.',
    skills: ['authentication', 'immutability'],
  }),
  fillEx({
    slug: 'fill-status-codes', title: '401 or 403?',
    prompt: 'Fill in the status codes: no session at all, then a logged-in user without the needed role.',
    template: 'if (!req.user) return res.status(___).json({ error: "unauthorized" });\nif (!req.user.roles.includes("admin")) return res.status(___).json({ error: "forbidden" });',
    blanks: [['401'], ['403']],
    hints: ['One code means "who are you?", the other "not allowed".'],
    explanation: '401 says the request is not authenticated. 403 says the user is known but lacks permission. Using the right code tells the client whether to log in or to stop trying.',
    skills: ['authorization', 'http-semantics'],
  }),
  fillEx({
    slug: 'fill-owner-source', title: 'Owner from the session',
    prompt: 'Auth middleware sets `req.userId`. Complete the update so it is scoped by the authenticated user, not a value the client sends.',
    template: 'const ownerId = req.___;\nconst note = findOwned(notes, req.params.id, ownerId);\nif (!note) return res.status(404).json({ error: "not found" });',
    blanks: [['userId']],
    hints: ['The body and query are attacker-controlled.'],
    explanation: '`req.userId` comes from a verified session, so the client cannot change it. Scoping by a body field would let an attacker claim any owner id.',
    skills: ['authorization'],
  }),
  fillEx({
    slug: 'fill-placeholder', title: 'Bind the value',
    prompt: 'Complete the parameterized query.',
    template: 'const row = db.prepare("SELECT id, name FROM users WHERE name = ___").get(___);',
    blanks: [['?'], ['name']],
    hints: ['The value travels in the call, not in the SQL text.'],
    explanation: 'The `?` placeholder marks where a value goes, and `.get(name)` supplies it separately. The database never parses the value as SQL, so `O\'Brien` and `x\' OR \'1\'=\'1` are both just names.',
    skills: ['injection-defense'],
  }),
  fillEx({
    slug: 'fill-like-concat', title: 'Wildcards in SQL, term bound',
    prompt: 'Complete the LIKE so the `%` wildcards live in the SQL and the search term is still a bound value.',
    template: 'SELECT title FROM posts WHERE title LIKE \'%\' ___ ? ___ \'%\' ORDER BY id',
    blanks: [['||'], ['||']],
    hints: ['SQLite concatenates strings with a two-character operator.'],
    explanation: '`||` concatenates inside SQL, so the database builds `%term%` from the bound value. The term never becomes part of the SQL text.',
    skills: ['injection-defense'],
  }),
  fillEx({
    slug: 'fill-vocab-input', title: 'Input handling vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Accepting only values that match an exact expected pattern is ___ validation. Copying only permitted fields from a request body defends against mass ___. Escaping must match the output ___, such as HTML text, an attribute, or a URL.',
    blanks: [['allowlist', 'whitelist'], ['assignment'], ['context']],
    hints: ['These terms come from the Input Validation module.'],
    explanation: 'Allowlists define what is valid. Mass assignment is the bug of trusting every key in a body. Escaping is context-specific: HTML text, attributes, and URLs each need different treatment.',
    skills: ['crud-validation'],
  }),
  fillEx({
    slug: 'fill-vocab-crypto', title: 'Crypto vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word (use the usual abbreviation where there is one).',
    template: 'A unique random value stored next to each password hash is a ___. A keyed hash that proves a message came from a key holder is an ___. Comparing secrets without stopping at the first mismatch prevents ___ attacks.',
    blanks: [['salt'], ['hmac'], ['timing']],
    hints: ['These come from the Hashing & Crypto Basics module.'],
    explanation: 'Salts make identical passwords hash differently. HMAC adds a secret key to a hash for authenticity. Constant-time comparison removes the timing signal that leaks how much of a guess was right.',
    skills: ['authentication'],
  }),
  fillEx({
    slug: 'fill-vocab-sessions', title: 'Session and access vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word.',
    template: 'Issuing a new session id at login defends against session ___. Checking what a known user may do is called ___. Reading another user\'s record by changing an id in the URL is an insecure direct object ___.',
    blanks: [['fixation'], ['authorization', 'authorisation'], ['reference']],
    hints: ['These come from the Tokens & Sessions and Authorization modules.'],
    explanation: 'Rotation stops a planted session id from becoming authenticated. Authorization decides permissions after authentication identifies the user. IDOR is the classic missing ownership check.',
    skills: ['authentication', 'authorization'],
  }),
  fillEx({
    slug: 'fill-vocab-attacks', title: 'Attack vocabulary', mode: 'text',
    prompt: 'Fill each blank with one word (use the usual abbreviation where there is one).',
    template: 'A hidden form on another site that submits to your site with the victim\'s cookies is ___. A ?next= parameter that sends users to any website is an open ___. Trying thousands of passwords against one account is a brute ___ attack.',
    blanks: [['csrf', 'xsrf'], ['redirect'], ['force']],
    hints: ['These come from the Classic Vulnerabilities module.'],
    explanation: 'CSRF abuses automatic cookies, open redirects abuse a trusted domain to send users elsewhere, and brute force is stopped by rate limits and lockouts rather than by stronger hashing alone.',
  }),
]);

const spot = lesson('spot-the-bug', 'Spot the Bug', `
## Find the faulty line

Each snippet comes with a symptom: an attacker's input and what it achieved, or a legitimate request that fails. Trace the attacker's input through the code and click the line that lets it through.

Security bugs rarely crash. The code works for normal input and fails only for hostile input. Your best tool is to run the exact attack string through each line in your head.

### Worked example

\`\`\`js
function isValidSlug(value) {
  if (typeof value !== "string") return false;
  return /[a-z0-9-]{1,40}/.test(value);
}
\`\`\`

Symptom: \`isValidSlug("post<script>")\` returns \`true\`. Trace it: the type check passes, then the regex looks for 1 to 40 allowed characters **anywhere** in the string, and \`"post"\` matches. The bug is line 3: the pattern needs \`^\` and \`$\` anchors.

### Common mistakes

- Clicking the line where the damage happens, such as the database call or the render, instead of the check that should have stopped it.
- Assuming a check exists because a function has "safe" or "verify" in its name. Read what it actually compares.
- For two-line bugs, clicking only one. Some fixes need two lines swapped or both changed.
`, [
  spotEx({
    slug: 'spot-unanchored', title: 'A script in the username', difficulty: 1,
    prompt: '`isValidUsername("ada<script>")` returns `true`. Click the buggy line.',
    code: code`
      function isValidUsername(value) {
        if (typeof value !== "string") return false;
        return /[a-z0-9_]{3,20}/.test(value);
      }`,
    bugLines: [3],
    hints: ['Does the pattern have to match the whole string?'],
    explanation: 'Without `^` and `$`, the regex is satisfied by `"ada"` inside the input. Line 3 needs `/^[a-z0-9_]{3,20}$/` so every character must be allowed.',
    skills: ['debugging', 'crud-validation'],
  }),
  spotEx({
    slug: 'spot-array-coerced', title: 'An array passes as a username',
    prompt: 'A JSON body `{ "username": ["ada"] }` passes validation, and later code crashes calling `.toLowerCase()` on an array. Click the buggy line.',
    code: code`
      function isValidUsername(value) {
        const ok = /^[a-z0-9_]{3,20}$/.test(value);
        return ok;
      }`,
    bugLines: [2],
    hints: ['What does `regex.test` do with a non-string argument?'],
    explanation: '`test` converts `["ada"]` to the string `"ada"`, which matches. Line 2 must check `typeof value === "string"` before testing, for example `typeof value === "string" && /.../.test(value)`.',
    skills: ['debugging', 'type-narrowing'],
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
    slug: 'spot-href-includes', title: 'A javascript: link gets through',
    prompt: 'A profile link `javascript:alert("http://")` is rendered as a clickable `href`. Click the buggy line.',
    code: code`
      function safeHref(url) {
        if (url.includes("http://") || url.includes("https://")) return url;
        if (url.startsWith("/") && !url.startsWith("//")) return url;
        return "#";
      }`,
    bugLines: [2],
    hints: ['Where in the string does the scheme have to appear?'],
    explanation: '`includes` matches the scheme anywhere, so a `javascript:` URL with "http://" inside passes. Line 2 must check that the URL **starts with** an allowed scheme, compared case-insensitively.',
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
    explanation: 'Line 3 trusts any URL that mentions the domain, and an attacker controls the whole string. Dropping that line leaves only the strict relative-path rule, which is the safe default for post-login redirects.',
    skills: ['debugging'],
  }),
  spotEx({
    slug: 'spot-unsalted', title: 'Same password, same hash',
    prompt: 'Users with different salts but the same password `hunter2` get identical hash parts in their records, so cracking one cracks all of them. Click the buggy line.',
    code: code`
      function hashPassword(password) {
        const salt = randomBytes(16).toString("hex");
        const hash = scryptSync(password, "app-salt", 64).toString("hex");
        return salt + ":" + hash;
      }`,
    bugLines: [3],
    hints: ['Is the random salt actually part of what gets hashed?'],
    explanation: 'A fresh salt is generated on line 2 and stored on line 4, but line 3 derives the key with the fixed string `"app-salt"`, so every user with the same password gets the same key. Line 3 must pass the per-user salt: `scryptSync(password, salt, 64)`.',
    skills: ['debugging', 'password-storage'],
  }),
  spotEx({
    slug: 'spot-slice-colon', title: 'Nobody can log in',
    prompt: '`verifyPassword("hunter2", hashPassword("hunter2"))` returns `false` for the correct password. Click the buggy line.',
    code: code`
      function verifyPassword(password, stored) {
        const sep = stored.indexOf(":");
        const salt = stored.slice(0, sep);
        const expected = Buffer.from(stored.slice(sep), "hex");
        const attempt = scryptSync(password, salt, 64);
        return attempt.length === expected.length && timingSafeEqual(attempt, expected);
      }`,
    bugLines: [4],
    hints: ['Does the text passed to `Buffer.from` include the separator?'],
    explanation: '`stored.slice(sep)` starts at the colon. Hex decoding stops at the first character that is not a hex digit, so `expected` is an empty Buffer, the length check fails and every login is refused. Line 4 needs `stored.slice(sep + 1)`.',
    skills: ['debugging', 'authentication'],
  }),
  spotEx({
    slug: 'spot-early-exit', title: 'Timing leak',
    prompt: 'Results are always correct, but an attacker notices that response times grow with the number of matching leading characters in a guessed tag. Click the buggy line.',
    code: code`
      function constantTimeEqual(a, b) {
        if (a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) {
          if (a[i] !== b[i]) return false;
        }
        return true;
      }`,
    bugLines: [4],
    hints: ['When does the loop stop?'],
    explanation: 'Line 4 exits at the first mismatch, so a guess with more correct leading characters takes longer. Accumulating differences with `diff |= a.charCodeAt(i) ^ b.charCodeAt(i)` and checking once at the end removes the signal.',
    skills: ['debugging', 'tokens'],
  }),
  spotEx({
    slug: 'spot-hmac-prefix', title: 'An empty tag verifies',
    prompt: '`hmacVerify("pay 5", key, "")` returns `true`, so a webhook with an empty signature header is accepted. Click the buggy line.',
    code: code`
      function hmacVerify(message, key, tag) {
        if (typeof tag !== "string") return false;
        const expected = createHmac("sha256", key).update(message).digest("hex");
        return expected.startsWith(tag);
      }`,
    bugLines: [4],
    hints: ['Which strings does every string start with?'],
    explanation: 'Every string starts with `""`, and also with any correct prefix, so short guesses pass. Line 4 must compare the whole tag, ideally in constant time after checking lengths.',
    skills: ['debugging', 'tokens'],
  }),
  spotEx({
    slug: 'spot-hash-signature', title: 'Forged tokens accepted',
    prompt: 'An attacker who never saw the key changes the token payload to `{"sub":"admin"}`, recomputes the signature, and `verifyToken` accepts it. Click the buggy line.',
    code: code`
      function verifyToken(token, key) {
        const [body, sig] = token.split(".");
        const expected = createHash("sha256").update(body).digest("base64url");
        if (sig !== expected) return null;
        return JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
      }`,
    bugLines: [3],
    hints: ['Where does `key` get used?'],
    explanation: 'Line 3 uses a plain hash, which anyone can compute, and never uses `key`. It must be `createHmac("sha256", key)` so that only key holders can produce a valid signature.',
    skills: ['debugging', 'tokens'],
  }),
  spotEx({
    slug: 'spot-warn-only', title: 'Bad signatures still pass',
    prompt: 'A token with a tampered body logs "bad signature", but `verifyToken` still returns the forged payload. Click the buggy line.',
    code: code`
      function verifyToken(token, key) {
        const [body, sig] = token.split(".");
        const expected = createHmac("sha256", key).update(body).digest("base64url");
        if (sig !== expected) console.warn("bad signature");
        return JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
      }`,
    bugLines: [4],
    hints: ['What happens after the warning?'],
    explanation: 'Line 4 notices the mismatch but keeps going, so the forged payload is returned. A failed check must stop the request: `if (sig !== expected) return null;`.',
    skills: ['debugging', 'tokens'],
  }),
  spotEx({
    slug: 'spot-exp-boundary', title: 'One moment too long',
    prompt: 'Tokens are expired when `exp <= now`. `authenticate(token, key, 5000)` accepts a token whose `exp` is exactly `5000`. Click the buggy line.',
    code: code`
      function authenticate(token, key, now) {
        const payload = verifyToken(token, key);
        if (payload === null) return { ok: false, reason: "bad-signature" };
        if (payload.exp < now) return { ok: false, reason: "expired" };
        return { ok: true, userId: payload.sub };
      }`,
    bugLines: [4],
    hints: ['Evaluate `5000 < 5000`.'],
    explanation: 'With `<`, a token is still accepted at its exact expiry time. Line 4 needs `<=` to match the contract. The injected clock is what lets a test check this exact moment.',
    skills: ['debugging', 'tokens'],
  }),
  spotEx({
    slug: 'spot-logout-noop', title: 'Logout does nothing',
    prompt: 'After a user logs out, `getUser(newStore, sid, now)` still returns their user id. Click the buggy line.',
    code: code`
      function destroySession(store, sessionId) {
        const { [sessionId]: removed, ...rest } = store;
        return store;
      }`,
    bugLines: [3],
    hints: ['Which object is missing the session?'],
    explanation: 'Line 2 correctly builds `rest` without the session, but line 3 returns the original `store`, so the session lives on. Returning `rest` makes logout take effect.',
    skills: ['debugging', 'authentication'],
  }),
  spotEx({
    slug: 'spot-fixation', title: 'The planted session survives',
    prompt: 'An attacker plants session id `s-evil` in the victim\'s browser. After the victim logs in and the session is rotated to `s-new`, `s-evil` still works and gives the attacker access. Click the buggy line.',
    code: code`
      function rotateSession(store, oldId, newId, now, ttlMs) {
        const session = store[oldId];
        if (!session) return store;
        return { ...store, [newId]: { userId: session.userId, expiresAt: now + ttlMs } };
      }`,
    bugLines: [4],
    hints: ['Is the old id removed from the new store?'],
    explanation: 'Spreading the whole store on line 4 keeps `oldId`, so the planted id stays valid. The old entry must be removed first, for example `const { [oldId]: _, ...rest } = store;` and then spread `rest`.',
    skills: ['debugging', 'authentication'],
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
    slug: 'spot-status-swap', title: 'Wrong status codes',
    prompt: 'A request with no session gets `403`, and a logged-in viewer hitting an admin route gets `401`, which makes the client show a login screen. Click the buggy lines.',
    code: code`
      function makeRequireRole(role) {
        return (req, res, next) => {
          if (!req.user) return res.status(403).json({ error: "forbidden" });
          if (!req.user.roles.includes(role)) return res.status(401).json({ error: "unauthorized" });
          return next();
        };
      }`,
    bugLines: [3, 4],
    hints: ['Which status means "not authenticated"?'],
    explanation: 'The two responses are swapped. Line 3 handles a missing user and should send 401. Line 4 handles a known user without the role and should send 403.',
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
  spotEx({
    slug: 'spot-lockout-order', title: 'Lockout bypassed',
    prompt: 'After 3 failures the account is blocked for 60 seconds, but an attacker who guesses the right password **during** the block still gets `status: "ok"`. Click the buggy lines.',
    code: code`
      function loginStep(state, ok, now) {
        if (ok) return { state: { fails: 0, blockedUntil: 0 }, status: "ok" };
        if (now < state.blockedUntil) return { state, status: "blocked" };
        const fails = state.fails + 1;
        const blockedUntil = fails >= 3 ? now + 60000 : 0;
        return { state: { fails, blockedUntil }, status: "fail" };
      }`,
    bugLines: [2, 3],
    hints: ['While blocked, should a correct password count?'],
    explanation: 'The success check on line 2 runs before the block check on line 3, so guessing keeps working during the lockout. Swapping them makes the block apply to every attempt, correct or not.',
    skills: ['debugging', 'rate-limiting'],
  }),
]);

const matching = lesson('matching', 'Matching', `
## Connect the ideas

Matching exercises ask you to link related ideas: an attack and its defense, a crypto primitive and its job, a cookie flag and the threat it blocks. Security vocabulary is full of near-twins (hash and HMAC, 401 and 403, encoding and encryption), and seeing them side by side is the fastest way to tell them apart.

### Worked example

Match each attack with its primary defense:

- SQL injection → parameterized queries
- Stored XSS → escaping on output for the HTML context
- CSRF → a per-session token the attacker's page cannot read

Start with the pair you are surest of. Injection and "parameterized" share the idea of keeping data out of code, so place that first. XSS is about rendering, so it pairs with escaping. CSRF is left with the token.

### Common mistakes

- Matching by surface words. "Token" appears in CSRF tokens, bearer tokens, and session tokens, and each does a different job.
- Picking a defense that helps a little instead of the one that addresses the root cause. Rate limiting does not fix injection.
`, [
  matchEx({
    slug: 'match-attack-defense', title: 'Attacks and defenses',
    prompt: 'Match each attack with its primary defense.',
    pairs: [['SQL injection', 'Parameterized queries'], ['Stored XSS', 'Escape on output for the context'], ['CSRF', 'Per-session token plus SameSite cookies'], ['Open redirect', 'Accept only single-slash relative paths'], ['Online password guessing', 'Rate limits and account lockout'], ['Mass assignment', 'Copy only allowlisted fields']],
    hints: ['Ask what each attack abuses: SQL parsing, HTML rendering, automatic cookies, redirects, attempts, or body keys.'],
    explanation: 'Each defense removes the specific thing the attack abuses: values are bound instead of parsed, text is escaped before rendering, a secret token proves the form came from your page, redirects stay on your site, guesses are capped, and only known fields are accepted.',
    skills: ['injection-defense'],
  }),
  matchEx({
    slug: 'match-output-context', title: 'Untrusted data by context', difficulty: 2,
    prompt: 'Match each place untrusted text ends up with the treatment it needs.',
    pairs: [['HTML text between tags', 'Escape & < > before inserting'], ['A quoted HTML attribute', 'Also escape both quote characters'], ['An href value', 'Scheme allowlist, then escape'], ['A SQL value', 'Bind it to a ? placeholder'], ['A SQL column name', 'Pick from a fixed menu of columns']],
    hints: ['Placeholders can hold values but not identifiers.'],
    explanation: 'Every output context has its own syntax, so each needs its own defense. Attributes need quotes escaped, URLs need a scheme check because `javascript:` contains nothing to escape, and SQL identifiers cannot be bound, so they must come from an allowlist.',
    skills: ['injection-defense'],
  }),
  matchEx({
    slug: 'match-entities', title: 'HTML entities', difficulty: 1,
    prompt: 'Match each character with the entity `escapeHtml` replaces it with.',
    pairs: [['`&`', '&amp;'], ['`<`', '&lt;'], ['`>`', '&gt;'], ['`"`', '&quot;'], ["`'`", '&#39;']],
    explanation: 'These five replacements, with `&` first, make text safe inside HTML elements and quoted attributes. The browser displays each entity as the original character instead of interpreting it as markup.',
    skills: ['injection-defense'],
  }),
  matchEx({
    slug: 'match-crypto-tools', title: 'The right crypto tool',
    prompt: 'Match each tool with the job it is designed for.',
    pairs: [['SHA-256 digest', 'Detect that a file changed'], ['HMAC-SHA256', 'Prove a webhook came from the key holder'], ['scrypt with a per-user salt', 'Store passwords'], ['timingSafeEqual', 'Compare a secret tag safely'], ['base64url', 'Encode bytes for a URL, with no secrecy']],
    hints: ['Only one of these is deliberately slow.'],
    explanation: 'A digest detects changes, an HMAC adds a secret key for authenticity, a slow salted KDF resists offline guessing, `timingSafeEqual` hides timing differences, and base64url only changes the representation of bytes.',
    skills: ['authentication'],
  }),
  matchEx({
    slug: 'match-hash-properties', title: 'Hash properties',
    prompt: 'Match each hash property with what it means in practice.',
    pairs: [['deterministic', 'The same input always gives the same digest'], ['one-way', 'The input cannot be recovered from the digest'], ['avalanche effect', 'One changed character changes the whole digest'], ['collision resistance', 'Two inputs with one digest are infeasible to find']],
    explanation: 'Determinism lets you recompute and compare. One-wayness is why hashes are not reversible encryption. The avalanche effect makes small tampering obvious, and collision resistance means a matching digest is strong evidence of matching content.',
  }),
  matchEx({
    slug: 'match-encodings', title: 'Encodings of "hi"', difficulty: 2,
    prompt: 'Match each expression with its result.',
    pairs: [['`Buffer.from("hi").toString("hex")`', '6869'], ['`Buffer.from("hi").toString("base64")`', 'aGk='], ['`Buffer.from("hi").toString("base64url")`', 'aGk'], ['length of a SHA-256 hex digest', '64'], ['`Buffer.from("aGk", "base64url").toString()`', 'hi']],
    hints: ['base64url drops the padding.'],
    explanation: 'Hex writes each byte as two characters, so `"hi"` becomes `6869`. Base64 pads to a multiple of four with `=`, and base64url drops that padding. SHA-256 produces 32 bytes, which is 64 hex characters. Decoding reverses the encoding, which is why encoding is not secrecy.',
    skills: ['tokens'],
  }),
  matchEx({
    slug: 'match-token-claims', title: 'Token claims and fields',
    prompt: 'Match each claim or field with its purpose.',
    pairs: [['`sub`', 'The user the token is about'], ['`exp`', 'Time after which the token is rejected'], ['`jti`', 'Unique token id used for revocation'], ['`kid`', 'Which key in the keyring signed it'], ['`role`', 'Input to an authorization check']],
    explanation: '`sub` identifies the user, `exp` bounds the lifetime, `jti` lets a denylist revoke one token, and `kid` lets verifiers pick the right key during rotation. A `role` claim is only trustworthy after the signature is verified, and it still feeds a separate permission check.',
    skills: ['tokens'],
  }),
  matchEx({
    slug: 'match-cookie-attrs', title: 'Cookie attributes',
    prompt: 'Match each cookie attribute with what it does.',
    pairs: [['HttpOnly', 'Page scripts cannot read the cookie'], ['Secure', 'Sent only over HTTPS'], ['SameSite=Lax', 'Withheld from cross-site POSTs'], ['Max-Age', 'How long the browser keeps it'], ['Path=/', 'Sent for every path on the site']],
    explanation: '`HttpOnly` limits theft by injected scripts, `Secure` prevents sending over plain HTTP, and `SameSite=Lax` blunts CSRF. `Max-Age` and `Path` control lifetime and scope rather than security directly.',
    skills: ['authentication'],
  }),
  matchEx({
    slug: 'match-session-ops', title: 'Session operations',
    prompt: 'Match each session operation with the reason it exists.',
    pairs: [['rotate the id at login', 'Defeat session fixation'], ['destroy on logout', 'End access immediately'], ['check now < expiresAt', 'Reject stale sessions'], ['prune expired entries', 'Keep the store small'], ['list sessions for a user', 'Show a manage devices screen']],
    explanation: 'Rotation stops planted ids from gaining privileges, destruction makes logout real, expiry checks bound a stolen session\'s usefulness, pruning is housekeeping, and listing live sessions lets users revoke a lost device.',
    skills: ['authentication'],
  }),
  matchEx({
    slug: 'match-status-situations', title: 'Status codes in auth', difficulty: 2,
    prompt: 'Match each situation with the status code a well-designed API returns.',
    pairs: [['No session cookie or bad token', '401'], ['Logged in, but missing the required role', '403'], ['Asking for another user\'s note by id', '404'], ['Too many login attempts this minute', '429'], ['Username contains forbidden characters', '400']],
    hints: ['One of these hides whether the resource exists at all.'],
    explanation: '401 asks the client to authenticate and 403 refuses a known user. Returning 404 for a foreign resource avoids confirming that it exists. 429 signals rate limiting, and 400 rejects malformed input.',
    skills: ['authorization', 'http-semantics'],
  }),
  matchEx({
    slug: 'match-rate-limiters', title: 'Throttling strategies',
    prompt: 'Match each strategy with how it behaves.',
    pairs: [['fixed window', 'Counter resets at each window boundary'], ['sliding window', 'Counts allowed requests in the last windowMs'], ['account lockout', 'Blocks one account after repeated failures'], ['per-tenant limit', 'Quota depends on the customer\'s plan']],
    explanation: 'Fixed windows are simple but allow bursts around boundaries. Sliding windows smooth that out by looking back exactly one window. Lockouts target guessing against one account, and per-tenant limits keep one customer from starving the others.',
    skills: ['rate-limiting'],
  }),
  matchEx({
    slug: 'match-systems-practices', title: 'Security at scale',
    prompt: 'Match each practice from the systems view with the problem it solves.',
    pairs: [['keyring with kid and verify-only keys', 'Rotate signing keys without logging everyone out'], ['gateway strips x-user- headers', 'Clients cannot spoof internal identity'], ['tenant id in every query', 'One customer never sees another\'s rows'], ['pruning the revocation denylist', 'Keep revocation checks fast'], ['hash-chained audit log', 'Make tampering with history detectable']],
    explanation: 'A keyring lets old tokens verify while new ones use a new key. Stripping identity headers at the edge keeps internal trust from being spoofed. Tenant scoping enforces isolation in data access. Pruning drops entries the expiry check already covers, and chaining hashes means editing any past entry breaks every later link.',
    skills: ['system-design', 'authorization'],
  }),
]);

const worked = lesson('worked-examples', 'Worked Examples', `
## Learn from a solved problem

A worked example walks through an expert solution one step at a time. Studying worked examples is one of the fastest ways to learn a new kind of problem, as long as you stay active.

At each checkpoint, **predict the next step before you reveal it**. In this course, many checkpoints ask what an attacker's input does. Run the hostile value through the code in your head before you answer.

### Worked example

This lesson's exercises *are* the worked examples. They follow the course: validating and escaping input, hashing and signing, tokens and sessions, authorization, and the classic attacks. Try this on each one:

1. Read the step.
2. Answer the checkpoint: what should happen next, or what does the attack achieve?
3. Lock it in, then compare with the next step.

### Common mistakes

- Clicking through without predicting. If you skip the predictions, you won't learn much from the example.
- Only testing the happy path in your head. Every step deserves the question "what would an attacker send here?"
`, [
  stepsEx({
    slug: 'worked-username-validator', title: 'Building a username validator', difficulty: 1,
    prompt: 'Goal: `isValidUsername(value)` accepts 3 to 20 lowercase letters, digits, or underscores, and rejects everything else, including non-strings from JSON bodies.',
    steps: [
      { text: 'First draft: `return /[a-z0-9_]{3,20}/.test(value);`.',
        question: 'What does this return for `"ada<script>"`?', options: ['true', 'false'], answer: 0 },
      { text: 'The pattern matches `"ada"` inside the string. Anchor it so the whole string must match: `/^[a-z0-9_]{3,20}$/`.',
        question: 'What does the anchored version return for `["ada"]` (an array from a JSON body)?', options: ['true, because test() converts it to "ada"', 'false', 'It throws'], answer: 0 },
      { text: '`test` converts its argument to a string, so the array passes. Add a type guard before the regex.',
        question: 'Should the validator also trim or lowercase the input before testing?', options: ['No, reject it; silently changing the value surprises the user', 'Yes, always fix up input'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction isValidUsername(value) {\n  if (typeof value !== "string") return false;\n  return /^[a-z0-9_]{3,20}$/.test(value);\n}\n```\n\nType check first, then an anchored allowlist. Normalizing is a separate, deliberate step (as with emails), not a hidden side effect of validation.' },
    ],
    hints: ['Try a hostile value at every step.'],
    explanation: 'Anchors make the allowlist cover the whole string, and the type guard blocks non-strings that a regex would coerce. Rejecting bad input is clearer than quietly rewriting it.',
    skills: ['crud-validation'],
  }),
  stepsEx({
    slug: 'worked-escape-comment', title: 'Rendering a comment safely',
    prompt: 'Goal: render a stored comment `{ author, body }` as `<p><b>AUTHOR</b>: BODY</p>`, where both fields are raw user text.',
    steps: [
      { text: 'Naive version: `"<p><b>" + c.author + "</b>: " + c.body + "</p>"`. A user posts the body `<img src=x onerror=alert(1)>`.',
        question: 'What happens when another user views the page?', options: ['The script runs in their browser', 'The text is shown literally'], answer: 0 },
      { text: 'The browser parses the body as HTML, so the `onerror` handler runs: stored XSS. Escape each field at render time with `escapeHtml`.',
        question: 'Inside `escapeHtml`, which replacement must run first?', options: ['`&` to `&amp;`', '`<` to `&lt;`', 'The order does not matter'], answer: 0 },
      { text: '`&` goes first so the `&` inside later entities is not escaped twice. Next question: where should this happen?',
        question: 'Should you escape the comment when saving it to the database instead?', options: ['No, store raw text and escape on output for the context', 'Yes, escape once on input and never again'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction renderComment(c) {\n  return "<p><b>" + escapeHtml(c.author) + "</b>: " + escapeHtml(c.body) + "</p>";\n}\n```\n\nThe stored data stays raw and reusable (JSON APIs, emails), and every HTML rendering escapes it.' },
    ],
    hints: ['Every user-controlled field needs escaping, including the author name.'],
    explanation: 'Escaping turns markup characters into entities, so the browser displays them instead of executing them. Doing it on output keeps stored data clean and lets each context apply the escaping it needs.',
    skills: ['injection-defense'],
  }),
  stepsEx({
    slug: 'worked-safe-link', title: 'A profile link that cannot run code',
    prompt: 'Goal: `renderLink({ url, text })` returns `<a href="HREF">TEXT</a>` for a user\'s website link, safely.',
    steps: [
      { text: 'Start by escaping both fields: `escapeHtml(url)` and `escapeHtml(text)`.',
        question: 'Is the url `javascript:alert(document.cookie)` now safe?', options: ['No, it has nothing to escape and still runs when clicked', 'Yes, escaping made it harmless'], answer: 0 },
      { text: 'Escaping protects the HTML syntax but cannot judge what a URL does. Add a scheme allowlist: keep the url only if it starts with `http://` or `https://`, or is a `/path`. Otherwise use `#`.',
        question: 'Should the scheme check be case-sensitive?', options: ['No, `JavaScript:` and `HTTPS://` must be handled too', 'Yes'], answer: 0 },
      { text: 'Browsers treat schemes case-insensitively, so compare a lowercased copy. One more case: `//evil.example/x` starts with `/`.',
        question: 'Should `//evil.example/x` count as a site-relative path?', options: ['No, a double slash is protocol-relative and leaves the site', 'Yes'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction safeHref(url) {\n  const lower = url.toLowerCase();\n  if (lower.startsWith("https://") || lower.startsWith("http://")) return url;\n  if (url.startsWith("/") && !url.startsWith("//")) return url;\n  return "#";\n}\n\nfunction renderLink(link) {\n  return \'<a href="\' + escapeHtml(safeHref(link.url)) + \'">\' + escapeHtml(link.text) + "</a>";\n}\n```' },
    ],
    hints: ['Escaping and URL validation solve different problems.'],
    explanation: 'URLs need both a scheme allowlist, to block `javascript:` and similar, and attribute escaping, to keep quotes from breaking out of `href`. Case-insensitive comparison and the `//` check close the common bypasses.',
    skills: ['injection-defense'],
  }),
  stepsEx({
    slug: 'worked-password-storage', title: 'Why passwords need salt and slowness',
    prompt: 'Goal: decide how to store passwords, starting from `sha256(password)`.',
    steps: [
      { text: 'With plain `sha256(password)`, two users who both chose `hunter2` get the same stored hash.',
        question: 'What can an attacker with the leaked table do?', options: ['Crack it once and know every account with that password, and use precomputed tables', 'Nothing, because hashes are one-way'], answer: 0 },
      { text: 'Identical hashes reveal shared passwords, and common passwords can be looked up in precomputed tables. Add a unique random salt per user and store `salt:sha256(salt + ":" + password)`.',
        question: 'Does the salt need to be kept secret?', options: ['No, it is stored next to the hash', 'Yes, or the scheme fails'], answer: 0 },
      { text: 'Salts only need to be unique. Now each hash must be attacked separately. But SHA-256 is fast.',
        question: 'Why is a fast hash still a problem?', options: ['Attackers can test billions of guesses per second against each salted hash', 'Fast hashes produce collisions'], answer: 0 },
      { text: 'The answer is a deliberately slow, tunable key-derivation function such as `scrypt` (in `node:crypto`), bcrypt, or Argon2, still with a per-user salt. Verification recomputes with the stored salt and compares in constant time.\n\n```js\nconst salt = randomBytes(16).toString("hex");\nconst record = salt + ":" + scryptSync(password, salt, 64).toString("hex");\n```\n\nThis is the format the course exercises store.' },
    ],
    hints: ['Think about an attacker who already has the database.'],
    explanation: 'Salts defeat shared hashes and precomputed tables, and a slow KDF makes each guess expensive. Together they turn a database leak from instant cracking into a costly per-user search.',
    skills: ['authentication'],
  }),
  stepsEx({
    slug: 'worked-signed-cookie', title: 'Signing a cookie value',
    prompt: 'Goal: `sign(value, key)` returns `value + "." + tag`, and `unsign(signed, key)` returns the value only if the tag verifies. Values may contain dots.',
    steps: [
      { text: 'The tag is the HMAC-SHA256 hex of `value` under `key`. Signing is simple: `value + "." + tag(value, key)`.',
        question: 'For `"cart.v2.abc123"` (value `"cart.v2"`, tag `"abc123"`), which split finds the tag correctly?', options: ['Split on the last dot', 'Split on the first dot'], answer: 0 },
      { text: 'Hex tags never contain dots, but values can, so `lastIndexOf(".")` is the reliable separator. Then recompute the tag for the value part.',
        question: 'A user edits the cookie to `"cart.v3.abc123"`. What does `unsign` return?', options: ['null, because the tag for "cart.v3" differs', '"cart.v3"'], answer: 0 },
      { text: 'Any edit to the value changes its HMAC, and the user cannot compute a new one without the key. A signed value is still readable, though.',
        question: 'Can the user read the value `"cart.v2"` in their cookie?', options: ['Yes, signing does not hide it', 'No, the HMAC encrypts it'], answer: 0 },
      { text: 'Final version:\n\n```js\nconst tag = (v, key) => createHmac("sha256", key).update(v).digest("hex");\n\nfunction sign(value, key) {\n  return value + "." + tag(value, key);\n}\n\nfunction unsign(signed, key) {\n  const sep = signed.lastIndexOf(".");\n  if (sep === -1) return null;\n  const value = signed.slice(0, sep);\n  return signed.slice(sep + 1) === tag(value, key) ? value : null;\n}\n```\n\nIn production, compare the tags with `timingSafeEqual`.' },
    ],
    hints: ['Signing detects edits. It does not hide data.'],
    explanation: 'The HMAC binds the value to the server\'s key, so edits are detected. Splitting on the last dot handles values that contain dots. Signing gives integrity, not secrecy, so never sign secrets into a cookie expecting them to stay hidden.',
    skills: ['tokens'],
  }),
  stepsEx({
    slug: 'worked-token-gate', title: 'From token to authenticated user',
    prompt: 'Goal: `authenticate(token, key, now)` returns `{ ok: true, userId }` only for a well-formed, correctly signed, unexpired token.',
    steps: [
      { text: 'The token is `body.sig`. Step one is structure: split on `.` and require exactly two parts.',
        question: 'What comes next: decoding the payload, or checking the signature?', options: ['Checking the signature', 'Decoding the payload to read `sub`'], answer: 0 },
      { text: 'Nothing in the payload is trusted until the signature is verified. Recompute the HMAC of the encoded body under `key` and compare it with `sig` in constant time.',
        question: 'The signature is valid and `exp` is 5000. With `now = 5000`, is the token accepted?', options: ['No, exp <= now means expired', 'Yes, it expires after 5000'], answer: 0 },
      { text: 'Expiry is checked with the injected clock, and the boundary counts as expired. Only then is `sub` returned as the user id.',
        question: 'Does `{ ok: true }` mean the user may delete any post?', options: ['No, authorization is a separate check', 'Yes, the token is valid'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction authenticate(token, key, now) {\n  const payload = verifyToken(token, key); // structure + signature + JSON\n  if (payload === null) return { ok: false, reason: "bad-signature" };\n  if (typeof payload.exp === "number" && payload.exp <= now) {\n    return { ok: false, reason: "expired" };\n  }\n  return { ok: true, userId: payload.sub };\n}\n```\n\nAuthentication ends here. Each route still decides what this user may do.' },
    ],
    hints: ['Verify, then check expiry, then trust the claims.'],
    explanation: 'The order is the defense: structure, signature, then expiry, and only then are claims used. A valid token identifies the user but grants nothing by itself, so authorization stays a separate step.',
    skills: ['tokens', 'authentication'],
  }),
  stepsEx({
    slug: 'worked-session-lifecycle', title: 'A session from login to logout',
    prompt: 'Goal: trace a session store `{ sid: { userId, expiresAt } }` through login, use, and logout, with `ttlMs = 1000`.',
    steps: [
      { text: 'Before login, the browser already has session `s1` for an anonymous visitor: `{ s1: { userId: null, expiresAt: 900 } }`. At `now = 100` the user logs in as `u7`.',
        question: 'What should happen to `s1` at login?', options: ['Replace it with a new id, such as `s2`, and delete `s1`', 'Set `s1.userId = "u7"`'], answer: 0 },
      { text: 'Rotating defeats fixation: if an attacker planted `s1`, it never becomes authenticated. The store becomes `{ s2: { userId: "u7", expiresAt: 1100 } }`.',
        question: 'At `now = 1100`, what does `getUser(store, "s2", now)` return?', options: ['null, because now >= expiresAt', '"u7"'], answer: 0 },
      { text: 'At exactly `expiresAt`, the session is expired. Suppose instead the user logs out at `now = 500`.',
        question: 'What must `destroySession` return?', options: ['A new store without `s2`', 'The same store, with a logout flag set in the cookie'], answer: 0 },
      { text: 'Removing the record makes logout immediate: the next request with `s2` finds nothing. Summary:\n\n```js\nlet store = rotateSession(store0, "s1", "s2", 100, 1000);\ngetUser(store, "s2", 500);   // "u7"\nstore = destroySession(store, "s2");\ngetUser(store, "s2", 600);   // null\n```\n\nServer-side records are what make instant logout and revocation possible.' },
    ],
    hints: ['Every privilege change gets a new session id.'],
    explanation: 'Rotation at login, an expiry check that counts the boundary as expired, and deletion on logout together give a session that cannot be fixed by an attacker and cannot outlive its user\'s intent.',
    skills: ['authentication', 'immutability'],
  }),
  stepsEx({
    slug: 'worked-delete-handler', title: '401, 403, or 404 for a delete',
    prompt: 'Goal: `DELETE /notes/:id`. Owners may delete their own notes, admins may delete any note, and nobody may learn whether someone else\'s note exists.',
    steps: [
      { text: 'First gate: authentication. A request with no valid session gets `401`.',
        question: 'User `u1` (not an admin) asks to delete note `n9`, which belongs to `u2`. What should the response be?', options: ['404, the same as a missing note', '403 forbidden', '200 and delete it'], answer: 0 },
      { text: 'Returning 404 for "not yours" and "does not exist" alike stops attackers from probing which ids exist. The ownership rule is `user.id === note.ownerId`.',
        question: 'An admin `u3` deletes `n9`. Which check lets them through?', options: ['An override: roles is an array that includes "admin"', 'The same ownership check'], answer: 0 },
      { text: 'The admin override is a second, explicit condition. Note that `ownerId` comes from the stored note and `user.id` from the session, never from the request body.',
        question: 'Where should the user id come from?', options: ['`req.userId` set by auth middleware', '`req.body.userId`'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction deleteNote(req, res) {\n  if (!req.userId) return res.status(401).json({ error: "unauthorized" });\n  const note = notes.find((n) => n.id === req.params.id);\n  const isAdmin = Array.isArray(req.roles) && req.roles.includes("admin");\n  if (!note || (note.ownerId !== req.userId && !isAdmin)) {\n    return res.status(404).json({ error: "not found" });\n  }\n  notes.splice(notes.indexOf(note), 1);\n  return res.status(204).end();\n}\n```' },
    ],
    hints: ['Authenticate first, then authorize against the stored record.'],
    explanation: 'Authentication failures get 401. Ownership is checked against the stored record using the session identity, with an explicit admin override. Treating foreign and missing notes the same way hides which ids exist.',
    skills: ['authorization', 'http-semantics'],
  }),
  stepsEx({
    slug: 'worked-fix-injection', title: 'Fixing an injectable login',
    prompt: 'Goal: fix `db.prepare("SELECT id FROM accounts WHERE username = \'" + u + "\' AND password_hash = \'" + h + "\'").get()`.',
    steps: [
      { text: 'An attacker submits the username `admin\' --`.',
        question: 'What does the SQL become?', options: ['`... WHERE username = \'admin\' --\' AND password_hash = ...`, so the password check is commented out', 'A syntax error that blocks the attack'], answer: 0 },
      { text: '`--` starts a SQL comment, so the attacker logs in as admin with no password. Doubling quotes is fragile. The real fix is a placeholder: `WHERE username = ?` with `.get(u)`.',
        question: 'With the placeholder, what does `O\'Brien` do?', options: ['Matches the user named O\'Brien', 'Causes a syntax error'], answer: 0 },
      { text: 'Bound values are never parsed as SQL, so apostrophes are just characters. Also move the password check into JavaScript: fetch `salt, password_hash` by username, derive the attempt with scrypt and that salt, and compare in constant time.',
        question: 'A new feature lets users sort by a column from `?sort=`. Can `ORDER BY ?` bind it?', options: ['No, placeholders hold values, not column names; use an allowlist', 'Yes, placeholders work anywhere'], answer: 0 },
      { text: 'Final version:\n\n```js\nfunction login(db, username, password) {\n  const row = db.prepare("SELECT id, salt, password_hash FROM accounts WHERE username = ?").get(username);\n  if (!row) return null;\n  const expected = Buffer.from(row.password_hash, "hex");\n  const attempt = scryptSync(password, row.salt, 64);\n  return attempt.length === expected.length && timingSafeEqual(attempt, expected) ? row.id : null;\n}\n\nconst col = ["name", "age"].includes(sort) ? sort : "name"; // identifiers: allowlist\n```' },
    ],
    hints: ['Run the attacker\'s exact string through the concatenation.'],
    explanation: 'Concatenation lets input change the query\'s structure. Placeholders keep values out of the SQL text entirely, and identifiers, which cannot be bound, come from a fixed menu.',
    skills: ['injection-defense', 'authentication'],
  }),
  stepsEx({
    slug: 'worked-csrf-defense', title: 'Stopping a cross-site form',
    prompt: 'Goal: protect `POST /transfer` on bank.example from a hidden form on evil.example.',
    steps: [
      { text: 'The victim is logged in to bank.example. evil.example auto-submits a form to `https://bank.example/transfer`.',
        question: 'Without any defenses, does the browser attach the bank session cookie?', options: ['Yes, cookies go with every request to their site', 'No, the request came from another site'], answer: 0 },
      { text: 'That automatic cookie is the whole attack. Defense one: a CSRF token derived from the session, `HMAC(key, "csrf:" + sessionId)`, embedded in the bank\'s own forms.',
        question: 'Can evil.example include the right token in its form?', options: ['No, it cannot read the bank\'s pages or compute the HMAC', 'Yes, it can copy it from the cookie'], answer: 0 },
      { text: 'The server recomputes the expected token and compares. A missing token must fail.',
        question: 'What should `verifyCsrf` return when the field is missing entirely?', options: ['false (fail closed)', 'true, since there is nothing to compare'], answer: 0 },
      { text: 'Defense two: mark the session cookie `SameSite=Lax`, so the browser withholds it on cross-site POSTs.\n\n```js\nfunction verifyCsrf(sessionId, key, submitted) {\n  if (typeof submitted !== "string" || submitted.length === 0) return false;\n  return submitted === csrfTokenFor(sessionId, key);\n}\n```\n\nThe two layers back each other up.' },
    ],
    hints: ['CSRF works because the browser adds credentials automatically.'],
    explanation: 'The attacker can make the browser send a request but cannot read your pages, so a session-bound token proves the form came from you. Failing closed on a missing token and adding SameSite cookies close the remaining gaps.',
    skills: ['authentication'],
  }),
  stepsEx({
    slug: 'worked-lockout-trace', title: 'Tracing a brute-force lockout',
    prompt: 'Goal: trace `loginStep(state, ok, now)` from `{ fails: 0, blockedUntil: 0 }`. Three failures block for 60000 ms. While blocked, every attempt is rejected and not counted. Success resets the state.',
    steps: [
      { text: 'Failures at `now = 1000` and `now = 2000` give `{ fails: 1, blockedUntil: 0 }`, then `{ fails: 2, blockedUntil: 0 }`.',
        question: 'A third failure arrives at `now = 3000`. What is the new state?', options: ['`{ fails: 3, blockedUntil: 63000 }`', '`{ fails: 3, blockedUntil: 0 }`'], answer: 0 },
      { text: 'The third failure reaches the threshold, so `blockedUntil = now + 60000 = 63000`. At `now = 10000` the attacker tries the **correct** password.',
        question: 'What status comes back?', options: ['"blocked", with the state unchanged', '"ok", and the state resets'], answer: 0 },
      { text: 'The block check runs first, so even a correct password is rejected during the lockout. Otherwise the lockout would only slow down wrong guesses, not right ones.',
        question: 'At `now = 63000` the real user enters the correct password. What happens?', options: ['"ok", and the state resets to `{ fails: 0, blockedUntil: 0 }`', '"blocked"'], answer: 0 },
      { text: '`63000 < 63000` is false, so the block has ended and success resets everything.\n\n```js\nfunction loginStep(state, ok, now) {\n  if (now < state.blockedUntil) return { state, status: "blocked" };\n  if (ok) return { state: { fails: 0, blockedUntil: 0 }, status: "ok" };\n  const fails = state.fails + 1;\n  const blockedUntil = fails >= 3 ? now + 60000 : 0;\n  return { state: { fails, blockedUntil }, status: "fail" };\n}\n```' },
    ],
    hints: ['The order of the first two checks is the security property.'],
    explanation: 'Checking the block before the password result means no attempt, right or wrong, gets through during a lockout. The injected clock makes each transition exact and testable.',
    skills: ['rate-limiting'],
  }),
  stepsEx({
    slug: 'worked-key-rotation', title: 'Rotating a signing key',
    prompt: 'Goal: replace signing key `k2` with `k3` without logging out users whose 1-hour tokens were signed with `k2`. The keyring is `{ k1: revoked, k2: primary }` and tokens carry `kid.body.sig`.',
    steps: [
      { text: '`rotateKeyring(keyring, "k3", secret)` adds `k3` as `primary`.',
        question: 'What happens to `k2`?', options: ['It becomes verify-only', 'It is deleted immediately', 'It stays primary'], answer: 0 },
      { text: 'Verify-only keys still verify existing tokens but are never used to sign new ones. Any previous verify-only key becomes revoked, and `k1` stays revoked.',
        question: 'A token signed by `k2` arrives 10 minutes after rotation. Is it accepted?', options: ['Yes, k2 is verify-only', 'No, only the primary key verifies'], answer: 0 },
      { text: 'Old tokens keep working until they expire, so nobody is logged out. The `kid` in the token tells the verifier which key to use.',
        question: 'When is it safe to revoke `k2`?', options: ['After the longest token lifetime (1 hour) has passed since rotation', 'Right away'], answer: 0 },
      { text: 'After one token lifetime, no live token can still depend on `k2`, so the next rotation (or a manual step) revokes it. Rotating with a `kid` that already exists must throw, because old tokens would become ambiguous.\n\n```js\nconst next = rotateKeyring({ k1: { key: a, status: "revoked" }, k2: { key: b, status: "primary" } }, "k3", c);\n// { k1: revoked, k2: verify-only, k3: primary }\n```' },
    ],
    hints: ['New tokens and old tokens need different things from the keyring.'],
    explanation: 'A keyring separates signing (primary) from verifying (primary plus verify-only). Demoting the old key instead of deleting it lets existing tokens expire naturally, and the `kid` tells the verifier which key to use.',
    skills: ['tokens', 'system-design'],
  }),
]);

export default module_('practice-lab', 'Practice Lab', [recall, parsons, fill, spot, matching, worked]);
