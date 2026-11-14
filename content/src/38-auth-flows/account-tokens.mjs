import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, CLOCK, sha256hex, hmacB64url, b64urlJson, explainBack } from './_auth.mjs';
import { pureFnEx } from '../_crud.mjs';

const M = 'account-tokens';
const b64u = (hex) => Buffer.from(hex, 'hex').toString('base64url');

// ---------- Lesson 1: remember-me ----------

const SEL_HEX = '9f1c2a7b3d4e5f60718293a4';
const VAL_HEX = '00ff10ee20dd30cc40bb50aa60997088a1b2c3d4e5f60718';

const rememberMe = lesson('remember-me', 'Remember-me tokens', `
## Staying logged in for weeks

A session cookie that lasts 30 days is a 30-day bearer secret sitting in a sessions table. "Remember me" is usually built differently: a **separate, long-lived token** whose only power is to start a *new* session when the old one has expired.

The well-known design is the **selector/validator** split:

- **selector**: a random lookup id, stored in plain text and indexed.
- **validator**: a random secret. The database stores only \`sha256(validator)\`.
- The cookie holds \`selector:validator\`.

To log in from the cookie, look up the row by selector, hash the presented validator, and compare in constant time. Splitting the token means the lookup (an indexed equality query) never involves the secret, and a leaked table cannot be replayed.

**Rotate on every use.** After a successful remember-me login, issue a new validator for the same selector. Now a stolen cookie works at most once. If the selector is found but the validator does **not** match, someone is presenting an old validator: either the thief or the real user after the thief rotated it. You cannot tell which, so revoke **all** of that user's remember-me tokens and force a password login.

### Worked example: consuming a token

\`\`\`js
function consume(db, cookie, now, newValidator) {
  const [selector, validator] = cookie.split(':');
  const rec = db.get(selector);
  if (!rec || now >= rec.expiresAt) return { error: 'invalid' };
  const ok = timingSafeEqual(Buffer.from(sha256(validator), 'hex'), Buffer.from(rec.validatorHash, 'hex'));
  if (!ok) { revokeAllFor(rec.userId); return { error: 'theft' }; }
  rec.validatorHash = sha256(newValidator);
  return { userId: rec.userId, cookie: selector + ':' + newValidator };
}
\`\`\`

Find by selector, reject expired rows, and compare **hashes** of equal length in constant time. A mismatch is treated as theft. On success the validator is replaced, so the cookie that was just used is dead.

Remember-me sessions should be treated as **less trusted**: before changing the password, email, or MFA settings, ask for the password again.

### Common mistakes

- Storing the validator in plain text.
- Not rotating, so a stolen cookie works until expiry.
- Extending the expiry on every use, which lets a token live forever.
- Treating a remember-me login exactly like a fresh password login.
`, [
  flashcard({
    slug: 'card-selector-validator',
    front: 'In a selector/validator remember-me token, which part is stored in plain text, and which is hashed?',
    back: 'The **selector** is stored in plain text as an indexed lookup key. The **validator** is stored only as `sha256(validator)` and compared in constant time.',
    explanation: 'The lookup never touches the secret, and a leaked table contains nothing that can be replayed as a cookie.',
    skills: ['tokens', 'authentication'],
  }),
  quiz({
    slug: 'quiz-remember-cookie',
    prompt: 'What should a remember-me cookie contain?',
    options: [
      'A random selector:validator pair; the server stores the selector and a validator hash',
      'The user id and an expiry date, base64-encoded so the browser cannot read or edit them',
      'The user\'s password hash, so the server can re-verify the password on every single visit',
      'The same value as the session id, with a longer Max-Age',
    ],
    answer: 0,
    hints: ['Anything predictable or derived from user data can be forged.'],
    skills: ['tokens'],
    explanation: 'Only random, server-issued secrets are safe. A base64 user id can be forged by anyone, a password hash in a cookie is a gift to attackers, and reusing the session id makes the session itself long-lived.',
  }),
  stepsEx({
    slug: 'worked-remember-rotation',
    title: 'Following a stolen remember-me cookie',
    prompt: 'Ana has a remember-me cookie `s1:v1`. An attacker copies it. Predict what happens.',
    tier: 'core',
    steps: [
      { text: 'Monday: the attacker uses `s1:v1` first. The server finds selector s1, the hash of v1 matches, so it logs the attacker in and rotates: the row now stores hash(v2), and the attacker\'s browser gets `s1:v2`.',
        question: 'Tuesday: Ana\'s browser sends her old cookie `s1:v1`. What does the server see?', options: ['Selector s1 is found, but the hash of v1 no longer matches', 'No row for selector s1: rotation gave it a new selector', 'A valid token: v1 is still the newest validator for s1'], answer: 0 },
      { text: 'Selector s1 exists but hash(v1) no longer matches. A legitimate client always holds the latest validator, so a mismatch means two parties are using the same token.',
        question: 'What should the server do?', options: ['Revoke all of Ana\'s remember-me tokens; ask for her password', 'Accept it and rotate again so that both browsers keep working', 'Reject just this request'], answer: 0 },
      { text: 'Revoking all of Ana\'s tokens kicks the attacker out too, because `s1:v2` is gone. Ana sees "please log in", and an email can tell her a remembered device was signed out for safety.',
        question: 'Without rotation, how long could the attacker have used the stolen cookie?', options: ['Until the token expired, often 30 days', 'Once: a validator can only be presented one time', 'Until Ana next logged in with her password'], answer: 0 },
      { text: 'Rotation is what turns theft into something **detectable**. Without it, attacker and victim share a valid token silently for its whole lifetime.' },
    ],
    hints: ['After rotation, only one party can hold the newest validator.'],
    explanation: 'Rotation plus mismatch detection means a stolen token can be used at most until the real user returns, and that return triggers revocation of everything.',
    skills: ['tokens', 'authentication'],
  }),
  fnEx({
    slug: 'split-token',
    title: 'Split a remember-me cookie',
    difficulty: 1,
    prompt: 'Export `splitToken(cookie)` returning `{ selector, validator }` when `cookie` is exactly two non-empty base64url parts (`/^[A-Za-z0-9_-]+$/`) separated by a single `:`. Otherwise return `null`.',
    fn: 'splitToken',
    cases: [
      { args: ['abc123:xyz_-9'], expect: { selector: 'abc123', validator: 'xyz_-9' } },
      { args: ['abc123'], expect: null },
      { args: ['a:b:c'], expect: null },
      { args: [':b'], expect: null },
      { args: ['ab c:def'], expect: null },
      { args: [''], expect: null },
    ],
    starter: S('splitToken(cookie)'),
    solution: code`
      const PART = /^[A-Za-z0-9_-]+$/;

      export function splitToken(cookie) {
        const parts = String(cookie ?? '').split(':');
        if (parts.length !== 2 || !PART.test(parts[0]) || !PART.test(parts[1])) return null;
        return { selector: parts[0], validator: parts[1] };
      }
    `,
    hints: ['`split(":")` must produce exactly two parts.'],
    explanation: 'Strict parsing rejects junk before any database lookup. Base64url characters never include `:`, so one separator is unambiguous.',
    skills: ['tokens', 'crud-validation'],
  }),
  fnEx({
    slug: 'issue-remember-token',
    title: 'Issue a remember-me token',
    prompt: 'Export `issueRememberToken(selectorHex, validatorHex, userId, now, ttlMs)`. Encode both random byte strings as base64url. Return `{ cookie: "<selector>:<validator>", record: { selector, validatorHash, userId, expiresAt } }` where `validatorHash` is the SHA-256 hex of the base64url validator and `expiresAt = now + ttlMs`.',
    fn: 'issueRememberToken',
    cases: [
      { args: [SEL_HEX, VAL_HEX, 'u1', 1000, 30 * 86400000], expect: { cookie: `${b64u(SEL_HEX)}:${b64u(VAL_HEX)}`, record: { selector: b64u(SEL_HEX), validatorHash: sha256hex(b64u(VAL_HEX)), userId: 'u1', expiresAt: 1000 + 30 * 86400000 } } },
      { args: ['aa'.repeat(12), 'bb'.repeat(24), 'u2', 0, 5000], expect: { cookie: `${b64u('aa'.repeat(12))}:${b64u('bb'.repeat(24))}`, record: { selector: b64u('aa'.repeat(12)), validatorHash: sha256hex(b64u('bb'.repeat(24))), userId: 'u2', expiresAt: 5000 } } },
    ],
    starter: S('issueRememberToken(selectorHex, validatorHex, userId, now, ttlMs)', "import { createHash } from 'node:crypto';"),
    solution: code`
      import { createHash } from 'node:crypto';

      export function issueRememberToken(selectorHex, validatorHex, userId, now, ttlMs) {
        const selector = Buffer.from(selectorHex, 'hex').toString('base64url');
        const validator = Buffer.from(validatorHex, 'hex').toString('base64url');
        const validatorHash = createHash('sha256').update(validator).digest('hex');
        return { cookie: selector + ':' + validator, record: { selector, validatorHash, userId, expiresAt: now + ttlMs } };
      }
    `,
    hints: ['Hash the **encoded** validator string, the same text the cookie will carry back.'],
    explanation: 'The cookie gets the secret; the database gets its hash. Hashing the exact string that will come back in the cookie means verification needs no extra decoding step.',
    skills: ['tokens'],
  }),
  outputEx({
    slug: 'output-timing-safe-length',
    title: 'Comparing buffers of different lengths',
    code: code`
      import { timingSafeEqual } from 'node:crypto';
      const a = Buffer.from('abcd');
      console.log(timingSafeEqual(a, Buffer.from('abcd')));
      console.log(timingSafeEqual(a, Buffer.from('abce')));
      try {
        timingSafeEqual(a, Buffer.from('abc'));
      } catch (err) {
        console.log(err.code);
      }`,
    hints: ['One of the three calls does not return a boolean.'],
    explanation: '`timingSafeEqual` only compares equal-length inputs and throws `ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH` otherwise. Comparing two SHA-256 digests sidesteps this, because digests always have the same length whatever the input.',
    skills: ['tokens'],
  }),
  codeEx({
    slug: 'consume-remember-token',
    title: 'Consume and rotate a remember-me token',
    prompt:
      'Export `consumeRememberToken(db, cookie, now, newValidator)`. `db` is a `Map` from selector to `{ selector, validatorHash, userId, expiresAt }`.\n\n' +
      "- Malformed cookie (not `selector:validator`) or unknown selector: `{ error: 'invalid' }`.\n" +
      "- `now >= expiresAt`: delete the record, return `{ error: 'expired' }`.\n" +
      "- Validator hash mismatch (compare SHA-256 digests with `timingSafeEqual`): delete **every** record of that user, return `{ error: 'theft' }`.\n" +
      "- Success: replace `validatorHash` with the hash of `newValidator` (keep `expiresAt`), return `{ userId, cookie: selector + ':' + newValidator }`.",
    starter: S('consumeRememberToken(db, cookie, now, newValidator)', "import { createHash, timingSafeEqual } from 'node:crypto';"),
    solution: code`
      import { createHash, timingSafeEqual } from 'node:crypto';

      const sha = (s) => createHash('sha256').update(s).digest();

      export function consumeRememberToken(db, cookie, now, newValidator) {
        const parts = String(cookie ?? '').split(':');
        if (parts.length !== 2 || !parts[0] || !parts[1]) return { error: 'invalid' };
        const [selector, validator] = parts;
        const rec = db.get(selector);
        if (!rec) return { error: 'invalid' };
        if (now >= rec.expiresAt) { db.delete(selector); return { error: 'expired' }; }
        if (!timingSafeEqual(sha(validator), Buffer.from(rec.validatorHash, 'hex'))) {
          for (const [k, r] of db) if (r.userId === rec.userId) db.delete(k);
          return { error: 'theft' };
        }
        rec.validatorHash = sha(newValidator).toString('hex');
        return { userId: rec.userId, cookie: selector + ':' + newValidator };
      }
    `,
    tests: [
      t('success rotates the validator', `${has('consumeRememberToken')}
        const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex');
        const db = new Map([['s1', { selector: 's1', validatorHash: h('v1'), userId: 'u1', expiresAt: 1000 }]]);
        assert.deepStrictEqual(mod.consumeRememberToken(db, 's1:v1', 10, 'v2'), { userId: 'u1', cookie: 's1:v2' });
        assert.equal(db.get('s1').validatorHash, h('v2'));
        assert.equal(db.get('s1').expiresAt, 1000, 'expiry is not extended');
        assert.deepStrictEqual(mod.consumeRememberToken(db, 's1:v2', 20, 'v3'), { userId: 'u1', cookie: 's1:v3' });`),
      t('reuse of an old validator revokes every token of that user', `${has('consumeRememberToken')}
        const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex');
        const db = new Map([
          ['s1', { selector: 's1', validatorHash: h('v2'), userId: 'u1', expiresAt: 1000 }],
          ['s2', { selector: 's2', validatorHash: h('w1'), userId: 'u1', expiresAt: 1000 }],
          ['s3', { selector: 's3', validatorHash: h('x1'), userId: 'u2', expiresAt: 1000 }]]);
        assert.deepStrictEqual(mod.consumeRememberToken(db, 's1:v1', 10, 'v9'), { error: 'theft' });
        assert.deepStrictEqual([...db.keys()], ['s3']);`),
      t('expired, unknown, and malformed tokens', `${has('consumeRememberToken')}
        const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex');
        const db = new Map([['s1', { selector: 's1', validatorHash: h('v1'), userId: 'u1', expiresAt: 1000 }]]);
        assert.deepStrictEqual(mod.consumeRememberToken(db, 'nope:v1', 10, 'v2'), { error: 'invalid' });
        assert.deepStrictEqual(mod.consumeRememberToken(db, 'garbage', 10, 'v2'), { error: 'invalid' });
        assert.deepStrictEqual(mod.consumeRememberToken(db, undefined, 10, 'v2'), { error: 'invalid' });
        assert.deepStrictEqual(mod.consumeRememberToken(db, 's1:v1', 1000, 'v2'), { error: 'expired' });
        assert.equal(db.size, 0);`),
    ],
    hints: ['Hash the presented validator to a Buffer; decode the stored hex to a Buffer; both are 32 bytes.', 'Deleting from a Map while iterating it with for...of is safe in JavaScript.'],
    explanation: 'Comparing two 32-byte digests means `timingSafeEqual` never throws, whatever validator an attacker sends. The theft branch removes every token of the user, which is the only safe response when you cannot tell victim from thief.',
    skills: ['tokens', 'authentication'],
  }),
  parsonsEx({
    slug: 'parsons-validator-check',
    title: 'Check a validator safely',
    prompt: 'Arrange the lines into `validatorMatches(record, validator)`.',
    lines: [
      'function validatorMatches(record, validator) {',
      "  const presented = createHash('sha256').update(validator).digest();",
      "  const stored = Buffer.from(record.validatorHash, 'hex');",
      '  if (presented.length !== stored.length) return false;',
      '  return timingSafeEqual(presented, stored);',
      '}',
    ],
    distractors: ['  return record.validatorHash === validator;'],
    groups: [[2, 3]],
    hints: ['The length guard must come right before the constant-time comparison.'],
    explanation: 'Hash, decode, guard the length, compare. The distractor compares a plain validator with a stored hash, which never matches, and it uses a timing-leaky `===`.',
    skills: ['tokens'],
  }),
  spotEx({
    slug: 'spot-expiry-reversed',
    title: 'Immortal tokens',
    prompt: 'QA reports that a remember-me token issued 90 days ago (TTL 30 days) still logs in, while tokens issued a minute ago are rejected as expired. Click the buggy line.',
    code: code`
      function checkRecord(rec, presentedHash, now) {
        if (!rec) return 'invalid';
        if (rec.expiresAt > now) return 'expired';
        if (presentedHash !== rec.validatorHash) return 'theft';
        return 'ok';
      }`,
    bugLines: [3],
    hints: ['When should a token be considered expired?'],
    explanation: 'Line 3 has the comparison backwards: it rejects tokens whose expiry is still in the future and accepts those already past it. It should be `if (now >= rec.expiresAt) return "expired";`.',
    skills: ['debugging', 'tokens'],
  }),
  matchEx({
    slug: 'match-remember-fields',
    title: 'Why each field exists',
    prompt: 'Match each stored field of a remember-me record with its purpose.',
    pairs: [
      ['`selector`', 'Indexed lookup without touching the secret'],
      ['`validatorHash`', 'Leaked rows cannot be replayed'],
      ['`expiresAt`', 'Bounds the token lifetime'],
      ['`userId`', 'Whose session to create, and whose tokens to revoke'],
    ],
    explanation: 'Each field answers one question: how to find the row, how to check the secret without storing it, when to stop honoring it, and who it belongs to.',
    skills: ['tokens'],
  }),
  fnEx({
    slug: 'prune-tokens',
    title: 'Prune expired tokens',
    difficulty: 1,
    prompt: 'Export `pruneTokens(records, now)` where `records` is an object from selector to `{ userId, expiresAt }`. Return `{ kept, removed }`: `kept` is a new object without records whose `expiresAt <= now`, and `removed` is how many were dropped.',
    fn: 'pruneTokens',
    cases: [
      { args: [{ a: { userId: 'u1', expiresAt: 10 }, b: { userId: 'u2', expiresAt: 50 }, c: { userId: 'u1', expiresAt: 30 } }, 30], expect: { kept: { b: { userId: 'u2', expiresAt: 50 } }, removed: 2 } },
      { args: [{}, 5], expect: { kept: {}, removed: 0 } },
    ],
    starter: S('pruneTokens(records, now)'),
    solution: code`
      export function pruneTokens(records, now) {
        const entries = Object.entries(records);
        const live = entries.filter(([, r]) => r.expiresAt > now);
        return { kept: Object.fromEntries(live), removed: entries.length - live.length };
      }
    `,
    hints: ['`Object.entries` + `filter` + `Object.fromEntries`.'],
    explanation: 'Expired tokens are rejected on use anyway, but a periodic purge keeps the table small and removes rows that would otherwise sit around as targets in a leak.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'remember-me-service',
    title: 'Challenge: sessions plus remember-me with step-up',
    difficulty: 3,
    prompt:
      'Export `createAuth({ clock, randomToken, rememberTtlMs, reauthMs })`. `randomToken()` returns a fresh base64url string (no `:`). Keep sessions and remember-me records in memory (validators stored as SHA-256 hex). Return:\n\n' +
      '- `loginWithPassword(userId, remember)`: create a session `{ userId, method: "password", authAt: now }` with id `randomToken()`. If `remember`, also issue a remember-me token: selector `randomToken()`, then validator `randomToken()`, expiring at `now + rememberTtlMs`. Return `{ sid }` or `{ sid, rememberCookie: "selector:validator" }`.\n' +
      '- `resume(rememberCookie)`: on a valid, unexpired token, rotate the validator (new `randomToken()`), create a session `{ userId, method: "remember", authAt: null }` with id `randomToken()` (rotate first, then create the session), and return `{ sid, rememberCookie }`. Return `{ error: "invalid" }` for malformed/unknown/expired and `{ error: "theft" }` on a validator mismatch, after revoking all of that user\'s remember-me tokens.\n' +
      '- `canDoSensitive(sid)`: `true` only for an existing password session with `now - authAt < reauthMs`.\n' +
      '- `tokenCount(userId)`: how many remember-me records the user has.',
    starter: S('createAuth({ clock, randomToken, rememberTtlMs, reauthMs })', "import { createHash, timingSafeEqual } from 'node:crypto';"),
    solution: code`
      import { createHash, timingSafeEqual } from 'node:crypto';

      const sha = (s) => createHash('sha256').update(s).digest();

      export function createAuth({ clock, randomToken, rememberTtlMs, reauthMs }) {
        const sessions = new Map();
        const tokens = new Map();
        const newSession = (userId, method, authAt) => {
          const sid = randomToken();
          sessions.set(sid, { userId, method, authAt });
          return sid;
        };
        return {
          loginWithPassword(userId, remember) {
            const now = clock.now();
            const sid = newSession(userId, 'password', now);
            if (!remember) return { sid };
            const selector = randomToken();
            const validator = randomToken();
            tokens.set(selector, { userId, validatorHash: sha(validator).toString('hex'), expiresAt: now + rememberTtlMs });
            return { sid, rememberCookie: selector + ':' + validator };
          },
          resume(cookie) {
            const parts = String(cookie ?? '').split(':');
            if (parts.length !== 2 || !parts[0] || !parts[1]) return { error: 'invalid' };
            const [selector, validator] = parts;
            const rec = tokens.get(selector);
            if (!rec) return { error: 'invalid' };
            if (clock.now() >= rec.expiresAt) { tokens.delete(selector); return { error: 'invalid' }; }
            if (!timingSafeEqual(sha(validator), Buffer.from(rec.validatorHash, 'hex'))) {
              for (const [k, r] of tokens) if (r.userId === rec.userId) tokens.delete(k);
              return { error: 'theft' };
            }
            const next = randomToken();
            rec.validatorHash = sha(next).toString('hex');
            const sid = newSession(rec.userId, 'remember', null);
            return { sid, rememberCookie: selector + ':' + next };
          },
          canDoSensitive(sid) {
            const s = sessions.get(sid);
            return Boolean(s && s.method === 'password' && clock.now() - s.authAt < reauthMs);
          },
          tokenCount(userId) {
            let n = 0;
            for (const r of tokens.values()) if (r.userId === userId) n++;
            return n;
          },
        };
      }
    `,
    tests: [
      t('password login with and without remember-me', `${has('createAuth')} ${CLOCK}
        const clock = makeClock(0); let n = 0;
        const auth = mod.createAuth({ clock, randomToken: () => 't' + (++n), rememberTtlMs: 1000, reauthMs: 300 });
        assert.deepStrictEqual(auth.loginWithPassword('u1', false), { sid: 't1' });
        assert.deepStrictEqual(auth.loginWithPassword('u1', true), { sid: 't2', rememberCookie: 't3:t4' });
        assert.equal(auth.tokenCount('u1'), 1);
        assert.equal(auth.canDoSensitive('t1'), true);
        clock.set(300); assert.equal(auth.canDoSensitive('t1'), false, 'password is no longer recent');
        assert.equal(auth.canDoSensitive('missing'), false);`),
      t('resume rotates and creates a less-trusted session', `${has('createAuth')} ${CLOCK}
        const clock = makeClock(0); let n = 0;
        const auth = mod.createAuth({ clock, randomToken: () => 't' + (++n), rememberTtlMs: 1000, reauthMs: 300 });
        const { rememberCookie } = auth.loginWithPassword('u1', true);
        clock.set(50);
        const r = auth.resume(rememberCookie);
        assert.deepStrictEqual(r, { sid: 't5', rememberCookie: 't2:t4' });
        assert.equal(auth.canDoSensitive(r.sid), false, 'remember-me sessions need step-up');
        assert.deepStrictEqual(auth.resume('t2:t4'), { sid: 't7', rememberCookie: 't2:t6' });
        clock.set(1000); assert.deepStrictEqual(auth.resume('t2:t6'), { error: 'invalid' }, 'expired');
        assert.equal(auth.tokenCount('u1'), 0);`),
      t('reusing a rotated cookie revokes everything', `${has('createAuth')} ${CLOCK}
        const clock = makeClock(0); let n = 0;
        const auth = mod.createAuth({ clock, randomToken: () => 't' + (++n), rememberTtlMs: 1000, reauthMs: 300 });
        const first = auth.loginWithPassword('u1', true).rememberCookie;
        auth.loginWithPassword('u1', true);
        auth.loginWithPassword('u2', true);
        const stolenUse = auth.resume(first);
        assert.ok(stolenUse.sid);
        assert.deepStrictEqual(auth.resume(first), { error: 'theft' });
        assert.equal(auth.tokenCount('u1'), 0);
        assert.equal(auth.tokenCount('u2'), 1);
        assert.deepStrictEqual(auth.resume(stolenUse.rememberCookie), { error: 'invalid' });
        assert.deepStrictEqual(auth.resume('no-colon'), { error: 'invalid' });`),
    ],
    hints: ['Call `randomToken()` in exactly the documented order; the tests depend on it.', 'Store `authAt: null` for remember-me sessions so step-up checks fail naturally.'],
    explanation: 'This combines the three remember-me rules: hashed validators, rotation with theft detection, and reduced trust. The step-up check is what stops a stolen remember-me cookie from being enough to change the account password or email.',
    skills: ['tokens', 'authentication'],
  }),
  fnEx({
    slug: 'classify-remember',
    title: 'Classify a remember-me attempt',
    reviewOf: ref(M, 'remember-me', 'remember-me-service'),
    prompt: "Export `classifyAttempt(record, presentedHash, now)` where `record` is `{ validatorHash, expiresAt }` or `null`. Return `'unknown'` (no record), `'expired'` (`now >= expiresAt`), `'theft'` (hash differs), or `'ok'`, in that order of checks. (This pure version is what an audit log or metrics pipeline would record.)",
    fn: 'classifyAttempt',
    cases: [
      { args: [null, 'aa', 1], expect: 'unknown' },
      { args: [{ validatorHash: 'aa', expiresAt: 10 }, 'aa', 10], expect: 'expired' },
      { args: [{ validatorHash: 'aa', expiresAt: 10 }, 'bb', 10], expect: 'expired' },
      { args: [{ validatorHash: 'aa', expiresAt: 10 }, 'bb', 5], expect: 'theft' },
      { args: [{ validatorHash: 'aa', expiresAt: 10 }, 'aa', 5], expect: 'ok' },
    ],
    starter: S('classifyAttempt(record, presentedHash, now)'),
    solution: code`
      export function classifyAttempt(record, presentedHash, now) {
        if (!record) return 'unknown';
        if (now >= record.expiresAt) return 'expired';
        if (presentedHash !== record.validatorHash) return 'theft';
        return 'ok';
      }
    `,
    hints: ['An expired record is reported as expired even if the hash is also wrong.'],
    explanation: 'Checking expiry before the hash means an old token from a long-forgotten device is not misreported as theft. Classifying attempts separately from acting on them makes alerting on "theft" events straightforward.',
    skills: ['tokens'],
  }),
  explainBack({
    slug: 'explain-selector-validator',
    title: 'Explain it: selector, validator, rotation',
    prompt: 'explain why a remember-me token is split into a selector and a validator, and how rotating the validator on every use turns cookie theft into something the server can detect.',
    points: [
      ['split-roles', 'The selector finds the row without touching the secret; only a hash of the validator is stored, so a leaked table cannot be replayed.'],
      ['theft-signal', 'After rotation only one party holds the newest validator; a known selector with a stale validator means two parties share the token, so revoke them all.'],
    ],
    answer: 'The selector is a lookup key, so the server finds the row without comparing secrets, and it stores only a hash of the validator, which a leaked table cannot replay. Each use issues a new validator; if a known selector later arrives with a stale validator, two parties share the token, so revoke all of them.',
    explanation: 'Splitting lookup from proof keeps the secret out of storage; rotation makes reuse visible.',
    skills: ['tokens', 'authentication'],
  }),
]);

// ---------- Lesson 2: password reset ----------

const TOK1 = '5a'.repeat(32);
const resetRef = (userId, hex, now, ttl) => {
  const token = b64u(hex);
  return { token, record: { tokenHash: sha256hex(token), userId, expiresAt: now + ttl, usedAt: null } };
};

const resetTokens = lesson('reset-tokens', 'Password reset tokens', `
## The most attacked flow in the app

A password reset link is a **temporary password delivered by email**. Anyone holding the link can take over the account, so reset tokens deserve the same care as passwords.

The rules:

1. **Random and long.** 32 bytes from \`randomBytes\`, base64url-encoded. Never derive a token from the user id, the email, or the time.
2. **Hashed at rest.** Store \`sha256(token)\`; the email carries the token itself.
3. **Short-lived.** 15 to 60 minutes.
4. **Single-use.** Mark it used, and invalidate every other outstanding token for that user when one is redeemed or a new one is requested.
5. **Uniform response.** "If an account exists for that address, we sent a link." Same status, same body, whether or not the email is registered.
6. **Clean up afterwards.** A successful reset revokes the user's sessions and remember-me tokens. Whoever forced the reset may already be logged in.

Tokens in URLs can leak through the \`Referer\` header and through caches, so the reset page sends \`Referrer-Policy: no-referrer\` and \`Cache-Control: no-store\`.

### Worked example: redeeming a token

\`\`\`js
function redeem(tokens, token, now) {
  const rec = tokens.get(sha256(token));
  if (!rec || rec.usedAt !== null || now >= rec.expiresAt) return null;
  rec.usedAt = now;
  return rec.userId;
}
\`\`\`

The lookup uses the **hash** of what the link carried. Three checks reject unknown, used, and expired tokens, all with the same \`null\`, so the caller cannot tell them apart. The token is marked used **before** returning, so a second click (or a replay) fails.

In this lesson, sending email is a simulated \`sendEmail(to, link)\` function, and the store is a \`Map\` keyed by token hash.

### Common mistakes

- Revealing whether the email exists ("No account with that email").
- Keeping old tokens valid after a new one is issued.
- Consuming the token *before* validating the new password, so a weak password burns the link.
- Forgetting to revoke sessions after the reset.
`, [
  quiz({
    slug: 'quiz-unknown-email-reset',
    prompt: 'Someone submits "forgot password" for an email that has no account. What should the API return?',
    options: [
      'The same 202 and message as for a real account, and no email is sent',
      '404 "No account with that email", so the user can correct a typo',
      '400 "Please sign up first", with a link to the signup page',
      'A reset link anyway, so the response time matches a real account',
    ],
    answer: 0,
    hints: ['The response must not help an attacker list your users.'],
    skills: ['authentication'],
    explanation: 'An identical response prevents account enumeration. Sending a link to an unregistered address would spam strangers. If timing differences matter, do the email sending asynchronously in both cases.',
  }),
  flashcard({
    slug: 'card-reset-hash',
    front: 'Why is a password reset token stored as `sha256(token)` rather than as the token itself?',
    back: 'Anyone with database read access (a backup, a leak, a SQL injection) could otherwise reset any pending account. A fast hash is enough because the token is 256 random bits.',
    explanation: 'Reset tokens are bearer credentials for account takeover. Like session ids, they are stored hashed and only the email carries the real value.',
    skills: ['tokens'],
  }),
  fnEx({
    slug: 'reset-link',
    title: 'Build the reset link',
    difficulty: 1,
    prompt: 'Export `resetLink(baseUrl, tokenHex)` that encodes the token bytes as base64url and returns the absolute URL of `/reset-password` on `baseUrl`\'s origin with a `token` query parameter. Use the `URL` class.',
    fn: 'resetLink',
    cases: [
      { args: ['https://app.example.com', TOK1], expect: `https://app.example.com/reset-password?token=${b64u(TOK1)}` },
      { args: ['https://app.example.com/some/page?x=1', 'fbff'.repeat(8)], expect: `https://app.example.com/reset-password?token=${b64u('fbff'.repeat(8))}` },
    ],
    starter: S('resetLink(baseUrl, tokenHex)'),
    solution: code`
      export function resetLink(baseUrl, tokenHex) {
        const url = new URL('/reset-password', baseUrl);
        url.searchParams.set('token', Buffer.from(tokenHex, 'hex').toString('base64url'));
        return url.href;
      }
    `,
    hints: ['`new URL("/reset-password", base)` resolves against the origin and drops the base path and query.'],
    explanation: 'Resolving an absolute path against the base keeps only the origin, so a configured base URL with a path cannot produce a wrong link. base64url needs no escaping inside a query string.',
    skills: ['tokens'],
  }),
  fnEx({
    slug: 'create-reset-record',
    title: 'Create a reset record',
    prompt: 'Export `createResetRecord(userId, tokenHex, now, ttlMs)` returning `{ token, record }`: `token` is the base64url encoding of the bytes; `record` is `{ tokenHash, userId, expiresAt, usedAt: null }` where `tokenHash` is the SHA-256 hex of `token`.',
    fn: 'createResetRecord',
    cases: [
      { args: ['u1', TOK1, 1000, 1800000], expect: resetRef('u1', TOK1, 1000, 1800000) },
      { args: ['u7', '01'.repeat(32), 0, 900000], expect: resetRef('u7', '01'.repeat(32), 0, 900000) },
    ],
    starter: S('createResetRecord(userId, tokenHex, now, ttlMs)', "import { createHash } from 'node:crypto';"),
    solution: code`
      import { createHash } from 'node:crypto';

      export function createResetRecord(userId, tokenHex, now, ttlMs) {
        const token = Buffer.from(tokenHex, 'hex').toString('base64url');
        const tokenHash = createHash('sha256').update(token).digest('hex');
        return { token, record: { tokenHash, userId, expiresAt: now + ttlMs, usedAt: null } };
      }
    `,
    hints: ['Hash the base64url text, which is what the link will carry back.'],
    explanation: 'The token leaves in the email and only its hash stays behind. `usedAt: null` is the single-use flag that redemption will set.',
    skills: ['tokens'],
  }),
  stepsEx({
    slug: 'worked-reset-redeem',
    title: 'Completing a password reset',
    prompt: 'Ana clicks her reset link and submits a new password. Walk through the server side.',
    tier: 'core',
    steps: [
      { text: 'Hash the token from the form and look it up. Found: `{ userId: "u1", expiresAt: 10:30, usedAt: null }`. It is 10:12.',
        question: 'Her new password is "abc". The policy needs 12 characters. What happens to the token?', options: ['Nothing: reject the password, keep the token usable', 'Mark it used anyway, so a failed attempt cannot be retried', 'Delete all of her reset tokens'], answer: 0 },
      { text: 'Validate the new password **before** consuming the token. Otherwise a typo burns the link and Ana has to request another email. She retries with a long passphrase, which passes.',
        question: 'What is the right order for the remaining writes?', options: ['Set the hash, mark the token used, revoke sessions and other tokens', 'Revoke sessions first, then decide whether to set the password', 'Mark the token used, email Ana a notice, and set the new hash on her next login'], answer: 0 },
      { text: 'Store the new password hash, set `usedAt`, delete her other reset tokens, and revoke all her sessions and remember-me tokens. In a real database these writes go in one transaction.',
        question: 'Ten minutes later, someone replays the same link. What do they get?', options: ['The generic "invalid or expired link" error', 'A chance to set another password', 'A different error saying the link was already used'], answer: 0 },
      { text: 'Used, expired, and unknown tokens all get the same generic error, so a replay learns nothing. The attacker who may have been logged in as Ana has also lost their session.' },
    ],
    hints: ['A validation failure should not cost the user their link.'],
    explanation: 'Validate, then perform every write together, then make the link worthless. Revoking sessions is the step most often forgotten, and it is the one that evicts an attacker.',
    skills: ['authentication', 'tokens'],
  }),
  codeEx({
    slug: 'request-reset',
    title: 'Handle "forgot password"',
    prompt:
      'Export `requestReset(deps, email)`. `deps` is `{ users, tokens, now, newToken, sendEmail, baseUrl, ttlMs }`: `users` maps lower-case email to `{ id }`; `tokens` is a `Map` from token hash to `{ tokenHash, userId, expiresAt, usedAt }`; `newToken()` returns a base64url token.\n\n' +
      '- Normalize the email (`trim().toLowerCase()`).\n' +
      '- If the user exists: delete their existing token records, store a new one (`expiresAt = now + ttlMs`, `usedAt: null`, keyed by SHA-256 hex of the token), and call `sendEmail(email, baseUrl + "/reset-password?token=" + token)`.\n' +
      "- **Always** return `{ status: 202, body: { message: 'If that account exists, we sent a reset link.' } }`.",
    starter: S('requestReset(deps, email)', "import { createHash } from 'node:crypto';"),
    solution: code`
      import { createHash } from 'node:crypto';

      const RESPONSE = { status: 202, body: { message: 'If that account exists, we sent a reset link.' } };

      export function requestReset({ users, tokens, now, newToken, sendEmail, baseUrl, ttlMs }, email) {
        const normalized = String(email ?? '').trim().toLowerCase();
        const user = users.get(normalized);
        if (user) {
          for (const [k, r] of tokens) if (r.userId === user.id) tokens.delete(k);
          const token = newToken();
          const tokenHash = createHash('sha256').update(token).digest('hex');
          tokens.set(tokenHash, { tokenHash, userId: user.id, expiresAt: now + ttlMs, usedAt: null });
          sendEmail(normalized, baseUrl + '/reset-password?token=' + token);
        }
        return { status: RESPONSE.status, body: { ...RESPONSE.body } };
      }
    `,
    tests: [
      t('known user gets a stored token and an email', `${has('requestReset')}
        const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex');
        const sent = []; const tokens = new Map();
        const deps = { users: new Map([['ana@x.com', { id: 'u1' }]]), tokens, now: 100, newToken: () => 'tokA', sendEmail: (to, link) => sent.push([to, link]), baseUrl: 'https://app.test', ttlMs: 1000 };
        const res = mod.requestReset(deps, ' Ana@X.com');
        assert.deepStrictEqual(res, { status: 202, body: { message: 'If that account exists, we sent a reset link.' } });
        assert.deepStrictEqual(sent, [['ana@x.com', 'https://app.test/reset-password?token=tokA']]);
        assert.deepStrictEqual([...tokens.entries()], [[h('tokA'), { tokenHash: h('tokA'), userId: 'u1', expiresAt: 1100, usedAt: null }]]);
        assert.ok(!tokens.has('tokA'), 'raw token is not a key');`),
      t('a new request replaces only the old tokens of this user', `${has('requestReset')}
        const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex');
        const tokens = new Map([['old-ana', { tokenHash: 'old-ana', userId: 'u1', expiresAt: 999, usedAt: null }], ['old-ben', { tokenHash: 'old-ben', userId: 'u2', expiresAt: 999, usedAt: null }]]);
        const deps = { users: new Map([['ana@x.com', { id: 'u1' }]]), tokens, now: 0, newToken: () => 'tokB', sendEmail: () => {}, baseUrl: 'https://app.test', ttlMs: 10 };
        mod.requestReset(deps, 'ana@x.com');
        assert.deepStrictEqual([...tokens.keys()].sort(), [h('tokB'), 'old-ben'].sort());`),
      t('unknown emails look identical and send nothing', `${has('requestReset')}
        const sent = []; const tokens = new Map();
        const deps = { users: new Map(), tokens, now: 0, newToken: () => 'x', sendEmail: (...a) => sent.push(a), baseUrl: 'https://app.test', ttlMs: 10 };
        assert.deepStrictEqual(mod.requestReset(deps, 'ghost@x.com'), { status: 202, body: { message: 'If that account exists, we sent a reset link.' } });
        assert.equal(sent.length, 0); assert.equal(tokens.size, 0);`),
    ],
    hints: ['Build the response once and return it from every path.', 'Delete only records whose `userId` matches the requesting user.'],
    explanation: 'The single response is the enumeration defense; the per-user cleanup keeps only the newest link valid. Keying by hash means the token exists in plain form only inside the email.',
    skills: ['authentication', 'tokens'],
  }),
  parsonsEx({
    slug: 'parsons-redeem',
    title: 'Redeem a reset token',
    prompt: 'Arrange the lines into `redeem(tokens, token, now)`, which returns the user id for a valid token (marking it used) or `null`.',
    lines: [
      'function redeem(tokens, token, now) {',
      "  const rec = tokens.get(createHash('sha256').update(token).digest('hex'));",
      '  if (!rec || rec.usedAt !== null) return null;',
      '  if (now >= rec.expiresAt) return null;',
      '  rec.usedAt = now;',
      '  return rec.userId;',
      '}',
    ],
    distractors: ['  const rec = tokens.get(token);'],
    hints: ['The map is keyed by hash, never by the raw token.', 'Mark the record used before returning the user id.'],
    explanation: 'Lookup by hash, reject missing or used, reject expired, then consume. The distractor looks up the raw token, which never matches a hash key.',
    skills: ['tokens'],
  }),
  codeEx({
    slug: 'redeem-reset',
    title: 'Complete the reset',
    prompt:
      'Export `redeemReset(deps, token, newPassword)`. `deps` is `{ tokens, now, hash, setPassword, revokeSessions }`; `tokens` maps SHA-256 hex of the token to `{ tokenHash, userId, expiresAt, usedAt }`.\n\n' +
      "1. If `token` is not a string, or no record matches its hash, or the record is used, or `now >= expiresAt`: return `{ status: 400, body: { error: 'invalid-or-expired' } }`.\n" +
      "2. If `newPassword` has fewer than 12 code points: return `{ status: 422, body: { error: 'weak-password' } }` and leave the token usable.\n" +
      '3. Otherwise call `setPassword(userId, hash(newPassword))`, set `usedAt = now`, delete the user\'s **other** token records, call `revokeSessions(userId)`, and return `{ status: 200, body: { ok: true } }`.',
    starter: S('redeemReset(deps, token, newPassword)', "import { createHash } from 'node:crypto';"),
    solution: code`
      import { createHash } from 'node:crypto';

      export function redeemReset({ tokens, now, hash, setPassword, revokeSessions }, token, newPassword) {
        const invalid = { status: 400, body: { error: 'invalid-or-expired' } };
        if (typeof token !== 'string') return invalid;
        const key = createHash('sha256').update(token).digest('hex');
        const rec = tokens.get(key);
        if (!rec || rec.usedAt !== null || now >= rec.expiresAt) return invalid;
        if (typeof newPassword !== 'string' || [...newPassword].length < 12) return { status: 422, body: { error: 'weak-password' } };
        setPassword(rec.userId, hash(newPassword));
        rec.usedAt = now;
        for (const [k, r] of tokens) if (k !== key && r.userId === rec.userId) tokens.delete(k);
        revokeSessions(rec.userId);
        return { status: 200, body: { ok: true } };
      }
    `,
    tests: [
      t('a valid token resets once', `${has('redeemReset')}
        const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex');
        const tokens = new Map([[h('good'), { tokenHash: h('good'), userId: 'u1', expiresAt: 100, usedAt: null }], [h('older'), { tokenHash: h('older'), userId: 'u1', expiresAt: 100, usedAt: null }], [h('ben'), { tokenHash: h('ben'), userId: 'u2', expiresAt: 100, usedAt: null }]]);
        const log = [];
        const deps = { tokens, now: 50, hash: (p) => 'H(' + p + ')', setPassword: (u, hh) => log.push(['set', u, hh]), revokeSessions: (u) => log.push(['revoke', u]) };
        assert.deepStrictEqual(mod.redeemReset(deps, 'good', 'a long passphrase'), { status: 200, body: { ok: true } });
        assert.deepStrictEqual(log, [['set', 'u1', 'H(a long passphrase)'], ['revoke', 'u1']]);
        assert.equal(tokens.get(h('good')).usedAt, 50);
        assert.equal(tokens.has(h('older')), false, 'other tokens of u1 removed');
        assert.equal(tokens.has(h('ben')), true, 'other users untouched');
        assert.deepStrictEqual(mod.redeemReset(deps, 'good', 'another long one'), { status: 400, body: { error: 'invalid-or-expired' } });`),
      t('weak passwords do not burn the token', `${has('redeemReset')}
        const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex');
        const tokens = new Map([[h('good'), { tokenHash: h('good'), userId: 'u1', expiresAt: 100, usedAt: null }]]);
        let sets = 0; const deps = { tokens, now: 50, hash: (p) => p, setPassword: () => sets++, revokeSessions: () => {} };
        assert.deepStrictEqual(mod.redeemReset(deps, 'good', 'short'), { status: 422, body: { error: 'weak-password' } });
        assert.deepStrictEqual(mod.redeemReset(deps, 'good', '\\u{1F600}'.repeat(11)), { status: 422, body: { error: 'weak-password' } }, 'counts code points');
        assert.equal(sets, 0); assert.equal(tokens.get(h('good')).usedAt, null);
        assert.equal(mod.redeemReset(deps, 'good', 'twelve chars').status, 200);`),
      t('unknown, expired, and non-string tokens', `${has('redeemReset')}
        const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex');
        const tokens = new Map([[h('old'), { tokenHash: h('old'), userId: 'u1', expiresAt: 100, usedAt: null }]]);
        const deps = { tokens, now: 100, hash: (p) => p, setPassword: () => { throw new Error('must not be called'); }, revokeSessions: () => {} };
        for (const tok of ['old', 'nope', undefined, 42, h('old')])
          assert.deepStrictEqual(mod.redeemReset(deps, tok, 'a long passphrase'), { status: 400, body: { error: 'invalid-or-expired' } });
        assert.deepStrictEqual(mod.redeemReset(deps, 'nope', 'short'), { status: 400, body: { error: 'invalid-or-expired' } }, 'check the token before the password');`),
    ],
    hints: ['Check the token fully before looking at the password.', 'Use `[...newPassword].length` to count code points.'],
    explanation: 'Ordering is the whole design: token validity first (one generic error), password strength second (token kept), then all the writes. Passing the stored hash itself as a token fails, which proves the lookup hashes what it receives.',
    skills: ['authentication', 'tokens'],
  }),
  spotEx({
    slug: 'spot-invalidate-filter',
    title: 'One reset breaks another',
    prompt: 'After Ana requests a password reset, Ben\'s pending reset link (requested a minute earlier) stops working, and Ana\'s older links still work. Click the buggy line.',
    code: code`
      function issueReset(records, userId, tokenHash, now) {
        const kept = records.filter((r) => r.userId === userId);
        kept.push({ tokenHash, userId, expiresAt: now + 1800000, usedAt: null });
        return kept;
      }`,
    bugLines: [2],
    hints: ['Which records does the filter keep?'],
    explanation: 'Line 2 keeps only the requesting user\'s records and drops everyone else\'s, the exact opposite of the intent. It should be `r.userId !== userId`, which removes Ana\'s old tokens and keeps everyone else\'s.',
    skills: ['debugging', 'tokens'],
  }),
  fillEx({
    slug: 'fill-reset-headers',
    title: 'Protect the token in the URL',
    prompt: 'The reset page receives the token in its URL. Fill in the response headers that keep the token out of `Referer` headers and out of caches.',
    template: "res.setHeader('Referrer-Policy', '___');\nres.setHeader('Cache-Control', '___');",
    blanks: [['no-referrer'], ['no-store']],
    hints: ['Both values start with "no-".'],
    explanation: '`no-referrer` stops the browser from sending the full URL (with the token) to third-party scripts or images on the page. `no-store` keeps proxies and the browser from saving the page in a cache where someone else might find it.',
    skills: ['http-semantics', 'tokens'],
  }),
  codeEx({
    slug: 'reset-service',
    title: 'Challenge: a complete reset service',
    difficulty: 3,
    prompt:
      'Export `createResetService({ users, clock, newToken, sendEmail, setPassword, revokeSessions, baseUrl, ttlMs, maxPerHour })`. `users` maps lower-case email to `{ id }`. Store tokens by SHA-256 hex. Return:\n\n' +
      "- `request(email)`: always `{ status: 202 }`. For a known user: if they already had `maxPerHour` emails sent in the last hour (`now - sentAt < 3600000`), do nothing more. Otherwise invalidate their outstanding tokens, store a new one expiring at `now + ttlMs`, record the send time, and call `sendEmail(email, baseUrl + '/reset-password?token=' + token)`.\n" +
      "- `redeem(token, newPassword)`: `{ status: 400, error: 'invalid-or-expired' }` for unknown, used, superseded, or expired tokens; `{ status: 422, error: 'weak-password' }` for fewer than 12 code points (token kept); otherwise `setPassword(userId, newPassword)`, invalidate all of the user's tokens, `revokeSessions(userId)`, and return `{ status: 200 }`.",
    starter: S('createResetService({ users, clock, newToken, sendEmail, setPassword, revokeSessions, baseUrl, ttlMs, maxPerHour })', "import { createHash } from 'node:crypto';"),
    solution: code`
      import { createHash } from 'node:crypto';

      const sha = (s) => createHash('sha256').update(String(s)).digest('hex');
      const HOUR = 3600000;

      export function createResetService({ users, clock, newToken, sendEmail, setPassword, revokeSessions, baseUrl, ttlMs, maxPerHour }) {
        const tokens = new Map();
        const sends = new Map();
        const dropTokensOf = (userId) => { for (const [k, r] of tokens) if (r.userId === userId) tokens.delete(k); };
        return {
          request(email) {
            const normalized = String(email ?? '').trim().toLowerCase();
            const user = users.get(normalized);
            if (!user) return { status: 202 };
            const now = clock.now();
            const recent = (sends.get(user.id) ?? []).filter((at) => now - at < HOUR);
            if (recent.length >= maxPerHour) { sends.set(user.id, recent); return { status: 202 }; }
            dropTokensOf(user.id);
            const token = newToken();
            tokens.set(sha(token), { userId: user.id, expiresAt: now + ttlMs });
            sends.set(user.id, [...recent, now]);
            sendEmail(normalized, baseUrl + '/reset-password?token=' + token);
            return { status: 202 };
          },
          redeem(token, newPassword) {
            if (typeof token !== 'string') return { status: 400, error: 'invalid-or-expired' };
            const rec = tokens.get(sha(token));
            if (!rec || clock.now() >= rec.expiresAt) return { status: 400, error: 'invalid-or-expired' };
            if (typeof newPassword !== 'string' || [...newPassword].length < 12) return { status: 422, error: 'weak-password' };
            setPassword(rec.userId, newPassword);
            dropTokensOf(rec.userId);
            revokeSessions(rec.userId);
            return { status: 200 };
          },
        };
      }
    `,
    tests: [
      t('request, redeem once, revoke sessions', `${has('createResetService')} ${CLOCK}
        const clock = makeClock(0); let n = 0; const mail = []; const log = [];
        const svc = mod.createResetService({ users: new Map([['ana@x.com', { id: 'u1' }]]), clock, newToken: () => 'tok' + (++n),
          sendEmail: (to, link) => mail.push([to, link]), setPassword: (u, p) => log.push(['set', u, p]), revokeSessions: (u) => log.push(['revoke', u]),
          baseUrl: 'https://app.test', ttlMs: 1000, maxPerHour: 3 });
        assert.deepStrictEqual(svc.request('ANA@x.com'), { status: 202 });
        assert.deepStrictEqual(mail, [['ana@x.com', 'https://app.test/reset-password?token=tok1']]);
        assert.deepStrictEqual(svc.redeem('tok1', 'short'), { status: 422, error: 'weak-password' });
        assert.deepStrictEqual(svc.redeem('tok1', 'new long password'), { status: 200 });
        assert.deepStrictEqual(log, [['set', 'u1', 'new long password'], ['revoke', 'u1']]);
        assert.deepStrictEqual(svc.redeem('tok1', 'new long password'), { status: 400, error: 'invalid-or-expired' });`),
      t('newer requests supersede older links; links expire', `${has('createResetService')} ${CLOCK}
        const clock = makeClock(0); let n = 0;
        const svc = mod.createResetService({ users: new Map([['ana@x.com', { id: 'u1' }]]), clock, newToken: () => 'tok' + (++n),
          sendEmail: () => {}, setPassword: () => {}, revokeSessions: () => {}, baseUrl: 'https://app.test', ttlMs: 1000, maxPerHour: 5 });
        svc.request('ana@x.com'); svc.request('ana@x.com');
        assert.deepStrictEqual(svc.redeem('tok1', 'a long passphrase'), { status: 400, error: 'invalid-or-expired' }, 'superseded');
        clock.set(1000);
        assert.deepStrictEqual(svc.redeem('tok2', 'a long passphrase'), { status: 400, error: 'invalid-or-expired' }, 'expired');
        assert.deepStrictEqual(svc.redeem(undefined, 'a long passphrase'), { status: 400, error: 'invalid-or-expired' });
        assert.deepStrictEqual(svc.redeem('tok-guess', 'short'), { status: 400, error: 'invalid-or-expired' }, 'an invalid token is reported before a weak password');`),
      t('rate limit per user per hour, silently', `${has('createResetService')} ${CLOCK}
        const clock = makeClock(0); let n = 0; const mail = [];
        const svc = mod.createResetService({ users: new Map([['ana@x.com', { id: 'u1' }]]), clock, newToken: () => 'tok' + (++n),
          sendEmail: (to) => mail.push(to), setPassword: () => {}, revokeSessions: () => {}, baseUrl: 'https://app.test', ttlMs: 999999, maxPerHour: 2 });
        for (let i = 0; i < 4; i++) { assert.deepStrictEqual(svc.request('ana@x.com'), { status: 202 }); clock.advance(1000); }
        assert.equal(mail.length, 2);
        assert.equal(svc.redeem('tok2', 'a long passphrase').status, 200, 'the last sent link is the valid one');
        clock.set(3599999); svc.request('ana@x.com');
        assert.equal(mail.length, 2, 'both sends (t=0 and t=1000) are still inside the hour');
        clock.set(3600000); svc.request('ana@x.com');
        assert.equal(mail.length, 3, 'the t=0 send has aged out');
        assert.deepStrictEqual(svc.request('ghost@x.com'), { status: 202 });`),
    ],
    hints: ['Keep two maps: token hash to record, and user id to an array of send times.', 'Superseding is just deleting the user\'s existing token records before storing the new one.'],
    explanation: 'Each rule closes a specific hole: uniform 202s stop enumeration, the hourly cap stops someone from flooding a victim\'s inbox, superseding keeps only the newest link alive, and revoking sessions evicts whoever might have been logged in.',
    skills: ['authentication', 'rate-limiting'],
  }),
  codeEx({
    slug: 'magic-links',
    title: 'Passwordless magic links',
    reviewOf: ref(M, 'reset-tokens', 'reset-service'),
    prompt:
      'A magic link logs a user in without a password, using the same token mechanics as a reset. Export `createMagicLinks({ users, clock, newToken, sendEmail, createSession, ttlMs })`. Store only SHA-256 hex hashes. Return:\n\n' +
      "- `request(email)`: always `{ status: 202 }`; for a known user (lower-cased, trimmed), store a token expiring at `now + ttlMs` and call `sendEmail(email, '/magic?token=' + token)`. Earlier links for that user stay valid until used or expired.\n" +
      "- `consume(token)`: for a stored, unexpired token, delete it and return `{ status: 200, sid: createSession(userId) }`; otherwise `{ status: 400 }`.",
    starter: S('createMagicLinks({ users, clock, newToken, sendEmail, createSession, ttlMs })', "import { createHash } from 'node:crypto';"),
    solution: code`
      import { createHash } from 'node:crypto';

      const sha = (s) => createHash('sha256').update(String(s)).digest('hex');

      export function createMagicLinks({ users, clock, newToken, sendEmail, createSession, ttlMs }) {
        const tokens = new Map();
        return {
          request(email) {
            const normalized = String(email ?? '').trim().toLowerCase();
            const user = users.get(normalized);
            if (user) {
              const token = newToken();
              tokens.set(sha(token), { userId: user.id, expiresAt: clock.now() + ttlMs });
              sendEmail(normalized, '/magic?token=' + token);
            }
            return { status: 202 };
          },
          consume(token) {
            if (typeof token !== 'string') return { status: 400 };
            const key = sha(token);
            const rec = tokens.get(key);
            if (!rec || clock.now() >= rec.expiresAt) return { status: 400 };
            tokens.delete(key);
            return { status: 200, sid: createSession(rec.userId) };
          },
        };
      }
    `,
    tests: [
      t('links log in exactly once', `${has('createMagicLinks')} ${CLOCK}
        const clock = makeClock(0); let n = 0; const mail = [];
        const svc = mod.createMagicLinks({ users: new Map([['ana@x.com', { id: 'u1' }]]), clock, newToken: () => 'm' + (++n), sendEmail: (to, l) => mail.push([to, l]), createSession: (u) => 'sid-' + u, ttlMs: 600 });
        assert.deepStrictEqual(svc.request(' ana@x.com '), { status: 202 });
        assert.deepStrictEqual(mail, [['ana@x.com', '/magic?token=m1']]);
        assert.deepStrictEqual(svc.consume('m1'), { status: 200, sid: 'sid-u1' });
        assert.deepStrictEqual(svc.consume('m1'), { status: 400 });`),
      t('expiry, unknown users, and multiple outstanding links', `${has('createMagicLinks')} ${CLOCK}
        const clock = makeClock(0); let n = 0; const mail = [];
        const svc = mod.createMagicLinks({ users: new Map([['ana@x.com', { id: 'u1' }]]), clock, newToken: () => 'm' + (++n), sendEmail: (to) => mail.push(to), createSession: (u) => 'sid-' + u, ttlMs: 600 });
        assert.deepStrictEqual(svc.request('ghost@x.com'), { status: 202 }); assert.equal(mail.length, 0);
        svc.request('ana@x.com'); svc.request('ana@x.com');
        assert.deepStrictEqual(svc.consume('m2'), { status: 200, sid: 'sid-u1' });
        assert.deepStrictEqual(svc.consume('m1'), { status: 200, sid: 'sid-u1' }, 'older link still valid');
        svc.request('ana@x.com'); clock.set(600);
        assert.deepStrictEqual(svc.consume('m3'), { status: 400 }, 'expired');
        assert.deepStrictEqual(svc.consume(null), { status: 400 });`),
    ],
    hints: ['This is the reset service with `createSession` in place of `setPassword`, and without superseding.'],
    explanation: 'Magic links reuse every reset-token rule (random, hashed, short-lived, single-use, uniform response) but end in a session instead of a password change. The email account becomes the authenticator, which is why magic links usually have even shorter lifetimes than reset links.',
    skills: ['authentication', 'tokens'],
  }),
  explainBack({
    slug: 'explain-reset-rules',
    title: 'Explain it: the rules of a reset link',
    prompt: 'explain what makes a password reset token safe: how it is stored, how long it lives, and what has to happen when it is redeemed.',
    points: [
      ['hashed-short', 'Random, stored only as a hash, short-lived, single-use, with the same response for unknown emails.'],
      ['redeem-effects', 'On redeem: validate the password first, then set it, mark the token used, delete other tokens and revoke sessions.'],
    ],
    answer: 'The token is 256 random bits, stored only as sha256 so a database leak cannot reset accounts, valid for minutes and usable once; unknown emails get the same 202. Redeeming checks the new password first, then sets it, marks the token used, drops other tokens and revokes every session.',
    explanation: 'A reset link is a bearer credential for account takeover, so it gets every protection a session id gets, plus single use. Revoking sessions evicts whoever forced the reset.',
  }),
]);

// ---------- Lesson 3: email verification ----------

const SECRET = 'verify-secret-1';
const signRef = (uid, email, exp, secret) => {
  const body = b64urlJson({ uid, email, exp });
  return `${body}.${hmacB64url(secret, body)}`;
};
function verifyRef(token, secret, now, currentEmail) {
  const parts = String(token).split('.');
  if (parts.length !== 2) return { ok: false, reason: 'malformed' };
  let payload;
  try { payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')); } catch { return { ok: false, reason: 'malformed' }; }
  if (hmacB64url(secret, parts[0]) !== parts[1]) return { ok: false, reason: 'bad-signature' };
  if (now >= payload.exp) return { ok: false, reason: 'expired' };
  if (payload.email !== currentEmail) return { ok: false, reason: 'email-changed' };
  return { ok: true, userId: payload.uid };
}
const TOK_A = signRef('u1', 'ana@x.com', 5000, SECRET);
const forgedBody = b64urlJson({ uid: 'u1', email: 'evil@x.com', exp: 5000 });
const TOK_FORGED = `${forgedBody}.${TOK_A.split('.')[1]}`;
const unsubRef = (uid, list, secret) => `${uid}.${list}.${hmacB64url(secret, `unsubscribe:${uid}:${list}`)}`;

const emailVerification = lesson('email-verification', 'Email verification and email changes', `
## Proving an address belongs to the user

Verification sends a link that only the owner of the inbox can click. You can build the token two ways:

- **Stateful**: a random token stored hashed in a table, like a reset token. Easy to revoke, but it needs storage and cleanup.
- **Stateless**: a **signed** token. The server signs \`{ uid, email, exp }\` with an HMAC secret and checks the signature when the link comes back. No table, and the token is self-contained.

The signed version must bind the token to **the email address it was sent to**. If the user changes their email after requesting verification, the old link must not verify the new address. Checking \`payload.email === user.email\` at click time does exactly that.

## Changing an email address

Never switch the address until the new one is proven:

1. Store the requested address as \`pendingEmail\`. Keep \`email\` unchanged.
2. Send a verification link to the **new** address and a notice to the **old** one ("your email is being changed; if this was not you...").
3. When the link is clicked, check that the token's email still equals \`pendingEmail\`, then promote it.

### Worked example: verifying a signed link

\`\`\`js
function verify(token, secret, now, currentEmail) {
  const [body, mac] = token.split('.');
  const expected = createHmac('sha256', secret).update(body).digest('base64url');
  if (!safeEqual(mac, expected)) return { ok: false, reason: 'bad-signature' };
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
  if (now >= payload.exp) return { ok: false, reason: 'expired' };
  if (payload.email !== currentEmail) return { ok: false, reason: 'email-changed' };
  return { ok: true, userId: payload.uid };
}
\`\`\`

Recompute the MAC over the **body** and compare in constant time; only then trust what the body says. Expiry and the email binding are checked against the decoded payload. Anyone can *read* the body, because base64url is encoding, not encryption, so never put secrets in it.

### Common mistakes

- Signing only the user id, so an old link verifies whatever address the account has now.
- Switching \`email\` before the new address is verified, which lets an attacker with a stolen session lock the owner out.
- Trusting the payload before checking the signature.
- Reusing one HMAC key for several token types without a \`purpose\` field, so a token minted for one flow is accepted by another.
`, [
  quiz({
    slug: 'quiz-bind-email',
    prompt: 'A signed verification token contains only `{ uid, exp }`. Ana requests verification for ana@x.com, then changes her email to typo@x.cm before clicking. What goes wrong?',
    options: [
      'The old link marks typo@x.cm as verified, though nobody proved they own it',
      'Nothing: the uid is enough, because only Ana\'s account can use the link',
      'The link stops working, because changing the email also changes the uid',
      'The signature becomes invalid, because the HMAC covers the account row',
    ],
    answer: 0,
    hints: ['What does the server check the link against at click time?'],
    skills: ['tokens'],
    explanation: 'Without the email in the signed payload, the link proves "some address of user u1 was reachable at some point" and verifies whatever address the account has now. Including the email binds the proof to one specific address.',
  }),
  outputEx({
    slug: 'output-base64url-payload',
    title: 'Signed is not secret',
    code: code`
      const body = Buffer.from(JSON.stringify({ uid: 'u1', email: 'ana@x.com', exp: 5000 })).toString('base64url');
      console.log(body.includes('ana'));
      console.log(Buffer.from(body, 'base64url').toString('utf8'));`,
    hints: ['base64url is an encoding anyone can reverse.'],
    explanation: 'The encoded body does not contain the readable text "ana", but decoding it reveals the full payload. Anyone with the link can read the payload; the HMAC only stops them from **changing** it. Keep secrets out of signed tokens.',
    skills: ['tokens'],
  }),
  fnEx({
    slug: 'sign-verification',
    title: 'Sign a verification token',
    prompt: 'Export `signVerification(uid, email, exp, secret)` returning `<body>.<mac>`: `body` is base64url of `JSON.stringify({ uid, email, exp })` (keys in that order); `mac` is the base64url HMAC-SHA256 of the body string with `secret`.',
    fn: 'signVerification',
    cases: [
      { args: ['u1', 'ana@x.com', 5000, SECRET], expect: TOK_A },
      { args: ['u2', 'ben@x.com', 99, 'other-secret'], expect: signRef('u2', 'ben@x.com', 99, 'other-secret') },
    ],
    starter: S('signVerification(uid, email, exp, secret)', "import { createHmac } from 'node:crypto';"),
    solution: code`
      import { createHmac } from 'node:crypto';

      export function signVerification(uid, email, exp, secret) {
        const body = Buffer.from(JSON.stringify({ uid, email, exp })).toString('base64url');
        const mac = createHmac('sha256', secret).update(body).digest('base64url');
        return body + '.' + mac;
      }
    `,
    hints: ['Sign the encoded body string, not the original object.'],
    explanation: 'Signing the exact encoded bytes means the verifier can check the signature before parsing anything. base64url keeps the token safe to drop into a URL.',
    skills: ['tokens'],
  }),
  fnEx({
    slug: 'verify-verification',
    title: 'Verify a signed link',
    prompt: "Export `verifyVerification(token, secret, now, currentEmail)`. Return `{ ok: true, userId }` or `{ ok: false, reason }` where reason is, in order of checks: `'malformed'` (not exactly two `.`-separated parts, or the body is not base64url JSON), `'bad-signature'` (HMAC mismatch; compare with `timingSafeEqual` after checking lengths), `'expired'` (`now >= exp`), `'email-changed'` (`payload.email !== currentEmail`).",
    fn: 'verifyVerification',
    cases: [
      { args: [TOK_A, SECRET, 100, 'ana@x.com'], expect: verifyRef(TOK_A, SECRET, 100, 'ana@x.com') },
      { args: [TOK_A, SECRET, 5000, 'ana@x.com'], expect: verifyRef(TOK_A, SECRET, 5000, 'ana@x.com') },
      { args: [TOK_A, SECRET, 100, 'new@x.com'], expect: verifyRef(TOK_A, SECRET, 100, 'new@x.com') },
      { args: [TOK_A, 'wrong-secret', 100, 'ana@x.com'], expect: verifyRef(TOK_A, 'wrong-secret', 100, 'ana@x.com') },
      { args: [TOK_FORGED, SECRET, 100, 'evil@x.com'], expect: verifyRef(TOK_FORGED, SECRET, 100, 'evil@x.com') },
      { args: ['not-a-token', SECRET, 100, 'ana@x.com'], expect: { ok: false, reason: 'malformed' } },
      { args: ['bm90IGpzb24.abc', SECRET, 100, 'ana@x.com'], expect: { ok: false, reason: 'malformed' } },
      { args: [TOK_A + 'x', SECRET, 100, 'ana@x.com'], expect: { ok: false, reason: 'bad-signature' } },
      { args: [TOK_A, 'wrong-secret', 5000, 'ana@x.com'], expect: { ok: false, reason: 'bad-signature' } },
      { args: [TOK_A, SECRET, 5000, 'new@x.com'], expect: { ok: false, reason: 'expired' } },
    ],
    starter: S('verifyVerification(token, secret, now, currentEmail)', "import { createHmac, timingSafeEqual } from 'node:crypto';"),
    solution: code`
      import { createHmac, timingSafeEqual } from 'node:crypto';

      export function verifyVerification(token, secret, now, currentEmail) {
        const parts = String(token).split('.');
        if (parts.length !== 2) return { ok: false, reason: 'malformed' };
        const [body, mac] = parts;
        let payload;
        try { payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { return { ok: false, reason: 'malformed' }; }
        const expected = Buffer.from(createHmac('sha256', secret).update(body).digest('base64url'));
        const given = Buffer.from(mac);
        if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: 'bad-signature' };
        if (now >= payload.exp) return { ok: false, reason: 'expired' };
        if (payload.email !== currentEmail) return { ok: false, reason: 'email-changed' };
        return { ok: true, userId: payload.uid };
      }
    `,
    hints: ['Compare the MAC strings as Buffers with a length check first.', 'The forged token swaps in a new body but keeps the old MAC, so the signature check catches it.'],
    explanation: 'Signature first, claims second: an attacker can edit the body (as in the forged case) but cannot produce a matching MAC without the secret. The email check makes the link stop working as soon as the account\'s address no longer matches.',
    skills: ['tokens'],
  }),
  stepsEx({
    slug: 'worked-email-change',
    title: 'Changing an email address safely',
    prompt: 'Ana (ana@x.com, verified) asks to change her email to ana@new.com. Walk through the flow.',
    tier: 'core',
    steps: [
      { text: 'Step one: the request comes from a logged-in session. Because a stolen session could make this request, the server first asks for her password again (step-up).',
        question: 'Password confirmed. What should change in the user record right now?', options: ['Set pendingEmail = ana@new.com only', 'Set email = ana@new.com and emailVerified = false until she clicks', 'Nothing until she clicks'], answer: 0 },
      { text: 'Only `pendingEmail` changes. Login, password resets, and notifications keep going to the proven address. Two emails go out: a verification link to ana@new.com and a security notice to ana@x.com.',
        question: 'Before clicking, Ana changes her mind and requests ana@other.com instead. The first link is clicked later. What happens?', options: ['Rejected: the email in the token no longer matches pendingEmail', 'Accepted: it is still correctly signed and has not expired yet', 'Accepted, and ana@new.com becomes a second verified address'], answer: 0 },
      { text: 'Every link carries the address it was sent to, and redemption requires it to equal the **current** `pendingEmail`. Stale links die automatically, with no revocation table.',
        question: 'The valid link is clicked. Which fields change?', options: ['email ← pendingEmail, pendingEmail ← null, emailVerified ← true', 'Only emailVerified becomes true', 'email ← pendingEmail; pendingEmail stays set'], answer: 0 },
      { text: 'Promotion is a single update: the pending address becomes the real one and is verified, because clicking proved ownership. Many apps also revoke other sessions here, as they would after a password change.' },
    ],
    hints: ['The account\'s working address should never be unproven.'],
    explanation: 'Keeping the old address active until the new one is proven means a typo or an attacker cannot strand the account. Binding links to the pending address makes superseded requests fail without extra state.',
    skills: ['authentication'],
  }),
  parsonsEx({
    slug: 'parsons-verify-token',
    title: 'Verify, then trust',
    prompt: 'Arrange the lines into `readVerified(token, secret)`, which returns the payload of a correctly signed token or `null`. Assume `safeEqual(a, b)` compares strings in constant time.',
    lines: [
      'function readVerified(token, secret) {',
      "  const [body, mac] = token.split('.');",
      "  const expected = createHmac('sha256', secret).update(body).digest('base64url');",
      '  if (!safeEqual(mac, expected)) return null;',
      "  return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));",
      '}',
    ],
    distractors: ["  const expected = createHmac('sha256', secret).update(mac).digest('base64url');"],
    hints: ['Which part of the token is the signed message?'],
    explanation: 'The MAC is computed over the body and compared before the body is parsed or trusted. The distractor computes an HMAC of the signature itself, which never matches.',
    skills: ['tokens'],
  }),
  spotEx({
    slug: 'spot-mac-wrong-part',
    title: 'Every link is "bad-signature"',
    prompt: 'Freshly issued verification links (signed as `body + "." + hmac(body)`) all fail with `bad-signature`. Click the buggy line.',
    code: code`
      function verifyLink(token, secret, now) {
        const parts = token.split('.');
        if (parts.length !== 2) return { ok: false, reason: 'malformed' };
        const expected = hmac(secret, parts[1]);
        if (!safeEqual(expected, parts[1])) return { ok: false, reason: 'bad-signature' };
        const payload = decode(parts[0]);
        if (now >= payload.exp) return { ok: false, reason: 'expired' };
        return { ok: true, userId: payload.uid };
      }`,
    bugLines: [4],
    hints: ['Which part did the signer feed into the HMAC?'],
    explanation: 'The signer computed `hmac(body)`, but line 4 recomputes the HMAC over `parts[1]`, the signature itself. It must be `hmac(secret, parts[0])`. The comparison on line 5 is correct; it just receives the wrong expected value.',
    skills: ['debugging', 'tokens'],
  }),
  pureFnEx({
    slug: 'apply-email-change',
    title: 'Apply a verified email change',
    prompt: "Export `applyEmailChange(user, claims, now)`. `user` is `{ id, email, pendingEmail, emailVerified }`; `claims` (already signature-checked) is `{ uid, email, exp }`. Return `{ ok: false, error }` with error `'wrong-user'` (uid differs from id), `'expired'` (`now >= exp`), or `'stale'` (`claims.email !== user.pendingEmail`, including no pending email), checked in that order. Otherwise return `{ ok: true, user: { id, email: claims.email, pendingEmail: null, emailVerified: true } }` without mutating the input.",
    fn: 'applyEmailChange',
    cases: [
      { args: [{ id: 'u1', email: 'ana@x.com', pendingEmail: 'ana@new.com', emailVerified: true }, { uid: 'u1', email: 'ana@new.com', exp: 100 }, 50], expect: { ok: true, user: { id: 'u1', email: 'ana@new.com', pendingEmail: null, emailVerified: true } } },
      { args: [{ id: 'u1', email: 'ana@x.com', pendingEmail: 'ana@other.com', emailVerified: true }, { uid: 'u1', email: 'ana@new.com', exp: 100 }, 50], expect: { ok: false, error: 'stale' } },
      { args: [{ id: 'u1', email: 'ana@x.com', pendingEmail: null, emailVerified: true }, { uid: 'u1', email: 'ana@new.com', exp: 100 }, 50], expect: { ok: false, error: 'stale' } },
      { args: [{ id: 'u1', email: 'ana@x.com', pendingEmail: 'ana@new.com', emailVerified: true }, { uid: 'u1', email: 'ana@new.com', exp: 100 }, 100], expect: { ok: false, error: 'expired' } },
      { args: [{ id: 'u2', email: 'ben@x.com', pendingEmail: 'ana@new.com', emailVerified: true }, { uid: 'u1', email: 'ana@new.com', exp: 100 }, 50], expect: { ok: false, error: 'wrong-user' } },
      { args: [{ id: 'u2', email: 'ben@x.com', pendingEmail: 'ana@new.com', emailVerified: true }, { uid: 'u1', email: 'ana@new.com', exp: 100 }, 200], expect: { ok: false, error: 'wrong-user' } },
      { args: [{ id: 'u1', email: 'ana@x.com', pendingEmail: 'ana@other.com', emailVerified: true }, { uid: 'u1', email: 'ana@new.com', exp: 100 }, 200], expect: { ok: false, error: 'expired' } },
    ],
    starter: S('applyEmailChange(user, claims, now)'),
    solution: code`
      export function applyEmailChange(user, claims, now) {
        if (claims.uid !== user.id) return { ok: false, error: 'wrong-user' };
        if (now >= claims.exp) return { ok: false, error: 'expired' };
        if (!user.pendingEmail || claims.email !== user.pendingEmail) return { ok: false, error: 'stale' };
        return { ok: true, user: { ...user, email: claims.email, pendingEmail: null, emailVerified: true } };
      }
    `,
    hints: ['A null `pendingEmail` means there is nothing to confirm.'],
    explanation: 'The checks ensure the link belongs to this user, is fresh, and matches the change that is still pending. Returning a new object keeps the function easy to test and fits a repository that writes the result in one update.',
    skills: ['authentication', 'immutability'],
  }),
  fnEx({
    slug: 'can-perform',
    title: 'Limit unverified accounts',
    difficulty: 1,
    prompt: "Export `canPerform(user, action)`. Verified users (`user.emailVerified`) can do anything. Unverified users may only do `'read'`, `'edit-profile'`, `'resend-verification'`, and `'logout'`; return `false` for everything else.",
    fn: 'canPerform',
    cases: [
      { args: [{ emailVerified: true }, 'invite-member'], expect: true },
      { args: [{ emailVerified: false }, 'read'], expect: true },
      { args: [{ emailVerified: false }, 'resend-verification'], expect: true },
      { args: [{ emailVerified: false }, 'invite-member'], expect: false },
      { args: [{ emailVerified: false }, 'send-message'], expect: false },
    ],
    starter: S('canPerform(user, action)'),
    solution: code`
      const UNVERIFIED_OK = new Set(['read', 'edit-profile', 'resend-verification', 'logout']);

      export function canPerform(user, action) {
        return Boolean(user.emailVerified) || UNVERIFIED_OK.has(action);
      }
    `,
    hints: ['An allowlist in a Set keeps the rule readable.'],
    explanation: 'An allowlist fails safe: a new action added later is blocked for unverified accounts until someone deliberately allows it. Blocking messaging and invites stops throwaway accounts from being used for spam.',
    skills: ['authorization'],
  }),
  matchEx({
    slug: 'match-token-designs',
    title: 'Stateful or stateless?',
    prompt: 'Match each property with the token design it describes.',
    pairs: [
      ['Random token, hash stored in a table', 'Stateful: revoke by deleting a row'],
      ['HMAC-signed payload, nothing stored', 'Stateless: valid until exp unless bound to state'],
      ['Payload includes the email address', 'Old links die when the address changes'],
      ['Payload includes a purpose field', 'Tokens cannot cross between flows'],
    ],
    hints: ['Two pairs describe designs; two describe what a payload field buys you.'],
    explanation: 'Stateful tokens are easy to revoke but need storage; stateless tokens need no storage but can only be invalidated by binding them to state that changes, such as the email address. A purpose field stops a verification token being replayed as, say, an unsubscribe token.',
    skills: ['tokens'],
  }),
  codeEx({
    slug: 'verifier-keyring',
    title: 'Challenge: purpose-bound tokens with key rotation',
    difficulty: 3,
    prompt:
      'Export `createVerifier({ keys, activeKid, clock })`. `keys` is an object from key id to secret. Tokens look like `<kid>.<body>.<mac>` where body is base64url of `JSON.stringify({ uid, email, purpose, exp })` and mac is base64url HMAC-SHA256 of `kid + "." + body` using that kid\'s secret. Return:\n\n' +
      '- `issue({ uid, email, purpose, ttlMs })`: sign with `activeKid`, `exp = now + ttlMs`.\n' +
      "- `verify(token, { purpose, currentEmail })`: `{ ok: true, uid }` or `{ ok: false, reason }` with reasons, in order: `'malformed'` (not 3 parts or bad JSON), `'unknown-key'` (kid not in `keys`), `'bad-signature'`, `'expired'` (`now >= exp`), `'wrong-purpose'`, `'email-changed'`. Compare MACs in constant time.\n\n" +
      'Tests rotate keys by mutating the `keys` object, so read it at verify time.',
    starter: S('createVerifier({ keys, activeKid, clock })', "import { createHmac, timingSafeEqual } from 'node:crypto';"),
    solution: code`
      import { createHmac, timingSafeEqual } from 'node:crypto';

      const mac = (secret, data) => createHmac('sha256', secret).update(data).digest('base64url');

      export function createVerifier({ keys, activeKid, clock }) {
        return {
          issue({ uid, email, purpose, ttlMs }) {
            const body = Buffer.from(JSON.stringify({ uid, email, purpose, exp: clock.now() + ttlMs })).toString('base64url');
            const signed = activeKid + '.' + body;
            return signed + '.' + mac(keys[activeKid], signed);
          },
          verify(token, { purpose, currentEmail }) {
            const parts = String(token).split('.');
            if (parts.length !== 3) return { ok: false, reason: 'malformed' };
            const [kid, body, sig] = parts;
            let payload;
            try { payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { return { ok: false, reason: 'malformed' }; }
            if (!Object.hasOwn(keys, kid)) return { ok: false, reason: 'unknown-key' };
            const expected = Buffer.from(mac(keys[kid], kid + '.' + body));
            const given = Buffer.from(sig);
            if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: 'bad-signature' };
            if (clock.now() >= payload.exp) return { ok: false, reason: 'expired' };
            if (payload.purpose !== purpose) return { ok: false, reason: 'wrong-purpose' };
            if (payload.email !== currentEmail) return { ok: false, reason: 'email-changed' };
            return { ok: true, uid: payload.uid };
          },
        };
      }
    `,
    tests: [
      t('issues and verifies', `${has('createVerifier')} ${CLOCK}
        const clock = makeClock(0);
        const v = mod.createVerifier({ keys: { k1: 'secret-one' }, activeKid: 'k1', clock });
        const tok = v.issue({ uid: 'u1', email: 'ana@x.com', purpose: 'verify-email', ttlMs: 1000 });
        assert.equal(tok.split('.')[0], 'k1');
        const { createHmac } = await import('node:crypto');
        const [kid, body, sig] = tok.split('.');
        assert.equal(sig, createHmac('sha256', 'secret-one').update(kid + '.' + body).digest('base64url'), 'mac covers kid and body');
        assert.deepStrictEqual(v.verify(tok, { purpose: 'verify-email', currentEmail: 'ana@x.com' }), { ok: true, uid: 'u1' });
        assert.deepStrictEqual(v.verify(tok, { purpose: 'change-email', currentEmail: 'ana@x.com' }), { ok: false, reason: 'wrong-purpose' });
        assert.deepStrictEqual(v.verify(tok, { purpose: 'verify-email', currentEmail: 'ana@y.com' }), { ok: false, reason: 'email-changed' });
        assert.deepStrictEqual(v.verify(tok, { purpose: 'change-email', currentEmail: 'ana@y.com' }), { ok: false, reason: 'wrong-purpose' }, 'purpose is checked before the email');
        clock.set(1000); assert.deepStrictEqual(v.verify(tok, { purpose: 'verify-email', currentEmail: 'ana@x.com' }), { ok: false, reason: 'expired' });
        assert.deepStrictEqual(v.verify(tok + 'A', { purpose: 'verify-email', currentEmail: 'ana@x.com' }), { ok: false, reason: 'bad-signature' }, 'the signature is checked before expiry');`),
      t('key rotation keeps old tokens valid until the key is removed', `${has('createVerifier')} ${CLOCK}
        const clock = makeClock(0); const keys = { k1: 'secret-one' };
        const oldV = mod.createVerifier({ keys, activeKid: 'k1', clock });
        const oldTok = oldV.issue({ uid: 'u1', email: 'a@x.com', purpose: 'p', ttlMs: 1000 });
        keys.k2 = 'secret-two';
        const newV = mod.createVerifier({ keys, activeKid: 'k2', clock });
        const newTok = newV.issue({ uid: 'u2', email: 'b@x.com', purpose: 'p', ttlMs: 1000 });
        assert.deepStrictEqual(newV.verify(oldTok, { purpose: 'p', currentEmail: 'a@x.com' }), { ok: true, uid: 'u1' });
        assert.deepStrictEqual(newV.verify(newTok, { purpose: 'p', currentEmail: 'b@x.com' }), { ok: true, uid: 'u2' });
        delete keys.k1;
        assert.deepStrictEqual(newV.verify(oldTok, { purpose: 'p', currentEmail: 'a@x.com' }), { ok: false, reason: 'unknown-key' });`),
      t('tampering is detected', `${has('createVerifier')} ${CLOCK}
        const clock = makeClock(0); const keys = { k1: 'secret-one', k2: 'secret-two' };
        const v = mod.createVerifier({ keys, activeKid: 'k1', clock });
        const tok = v.issue({ uid: 'u1', email: 'a@x.com', purpose: 'p', ttlMs: 1000 });
        const [, body, sig] = tok.split('.');
        assert.deepStrictEqual(v.verify('k2.' + body + '.' + sig, { purpose: 'p', currentEmail: 'a@x.com' }), { ok: false, reason: 'bad-signature' }, 'kid swap');
        const evil = Buffer.from(JSON.stringify({ uid: 'admin', email: 'a@x.com', purpose: 'p', exp: 1000 })).toString('base64url');
        assert.deepStrictEqual(v.verify('k1.' + evil + '.' + sig, { purpose: 'p', currentEmail: 'a@x.com' }), { ok: false, reason: 'bad-signature' });
        assert.deepStrictEqual(v.verify('k1.' + body + '.' + sig + 'A', { purpose: 'p', currentEmail: 'a@x.com' }), { ok: false, reason: 'bad-signature' });
        assert.deepStrictEqual(v.verify('k9.' + body + '.' + sig, { purpose: 'p', currentEmail: 'a@x.com' }), { ok: false, reason: 'unknown-key' });
        assert.deepStrictEqual(v.verify('just.two', { purpose: 'p', currentEmail: 'a@x.com' }), { ok: false, reason: 'malformed' });
        assert.deepStrictEqual(v.verify('k1.%%%.' + sig, { purpose: 'p', currentEmail: 'a@x.com' }), { ok: false, reason: 'malformed' });`),
    ],
    hints: ['Sign `kid + "." + body` so the key id itself cannot be swapped.', 'Look up `keys[kid]` inside `verify`, not once at creation.'],
    explanation: 'Putting the key id in the token lets you rotate secrets without breaking links already in inboxes, and signing the kid stops an attacker from pointing a token at a different key. The purpose field stops a token minted for one flow from being accepted by another.',
    skills: ['tokens'],
  }),
  codeEx({
    slug: 'unsubscribe-links',
    title: 'One-click unsubscribe links',
    reviewOf: ref(M, 'email-verification', 'verifier-keyring'),
    prompt:
      'Marketing emails need an unsubscribe link that works without logging in, but must not let anyone unsubscribe other users. Export:\n\n' +
      '- `signUnsubscribe(userId, listId, secret)` returning `<userId>.<listId>.<mac>`, where mac is base64url HMAC-SHA256 of `"unsubscribe:" + userId + ":" + listId`.\n' +
      '- `verifyUnsubscribe(token, secret)` returning `{ userId, listId }` for a valid token, otherwise `null`. Use a constant-time comparison. These links intentionally never expire.\n\n' +
      'Ids contain only letters, digits, `-` and `_`.',
    starter: `import { createHmac, timingSafeEqual } from 'node:crypto';\n\nexport function signUnsubscribe(userId, listId, secret) {\n  // your code here\n}\n\nexport function verifyUnsubscribe(token, secret) {\n  // your code here\n}\n`,
    solution: code`
      import { createHmac, timingSafeEqual } from 'node:crypto';

      const mac = (secret, userId, listId) => createHmac('sha256', secret).update('unsubscribe:' + userId + ':' + listId).digest('base64url');

      export function signUnsubscribe(userId, listId, secret) {
        return userId + '.' + listId + '.' + mac(secret, userId, listId);
      }

      export function verifyUnsubscribe(token, secret) {
        const parts = String(token).split('.');
        if (parts.length !== 3 || !parts[0] || !parts[1]) return null;
        const [userId, listId, sig] = parts;
        const expected = Buffer.from(mac(secret, userId, listId));
        const given = Buffer.from(sig);
        if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
        return { userId, listId };
      }
    `,
    tests: [
      t('signs with a purpose prefix', `assert.equal(typeof mod.signUnsubscribe, 'function', 'export signUnsubscribe');
        assert.equal(mod.signUnsubscribe('u1', 'news', 's3cret'), ${JSON.stringify(unsubRef('u1', 'news', 's3cret'))});`),
      t('verifies and rejects tampering', `assert.equal(typeof mod.verifyUnsubscribe, 'function', 'export verifyUnsubscribe');
        const tok = ${JSON.stringify(unsubRef('u1', 'news', 's3cret'))};
        assert.deepStrictEqual(mod.verifyUnsubscribe(tok, 's3cret'), { userId: 'u1', listId: 'news' });
        assert.equal(mod.verifyUnsubscribe(tok.replace('u1.', 'u2.'), 's3cret'), null, 'other user');
        assert.equal(mod.verifyUnsubscribe(tok.replace('.news.', '.billing.'), 's3cret'), null, 'other list');
        assert.equal(mod.verifyUnsubscribe(tok, 'wrong'), null);
        assert.equal(mod.verifyUnsubscribe('u1.news', 's3cret'), null);
        assert.equal(mod.verifyUnsubscribe(tok + 'x', 's3cret'), null);`),
      t('a verification-style MAC is not accepted', `assert.equal(typeof mod.verifyUnsubscribe, 'function', 'export verifyUnsubscribe');
        const { createHmac } = await import('node:crypto');
        const noPrefix = 'u1.news.' + createHmac('sha256', 's3cret').update('u1:news').digest('base64url');
        assert.equal(mod.verifyUnsubscribe(noPrefix, 's3cret'), null);`),
    ],
    hints: ['The MAC must cover both ids, or one could be swapped.', 'The `unsubscribe:` prefix acts as the purpose field.'],
    explanation: 'This is the same sign-then-verify pattern with a different binding: the MAC covers user, list, and purpose, so editing any of them breaks it. No expiry is a deliberate product choice, because unsubscribe links in old emails must keep working (and mail providers expect that).',
    skills: ['tokens'],
  }),
  explainBack({
    slug: 'explain-signed-links',
    title: 'Explain it: what a signed link proves',
    prompt: 'explain what an HMAC-signed verification link does and does not protect, and why it must carry the email address and a purpose.',
    points: [
      ['integrity-not-secrecy', 'The MAC stops edits to the payload; it does not hide it (base64url is readable).'],
      ['bindings', 'Binding the email kills links once the pending address changes; a purpose stops a token from one flow being accepted by another.'],
    ],
    answer: 'The HMAC proves the server issued exactly this payload, so nobody can edit the uid or expiry, but anyone can read it, because base64url is only an encoding. Signing the email ties the proof to one address, so stale links fail, and a purpose field stops a reset token passing as a verify token.',
    explanation: 'Signed tokens are stateless proofs: their bindings (who, what address, which flow, until when) are their whole security.',
    skills: ['tokens'],
  }),
]);

export default module_(M, 'Remember-Me, Reset & Verification Tokens', [rememberMe, resetTokens, emailVerification]);
