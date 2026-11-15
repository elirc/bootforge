import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';
import { createHmac } from 'node:crypto';

// Token test vectors are computed at BUILD TIME with the same recipe the
// reference solutions use — fixed payloads and fixed keys, fully reproducible.
const enc = (obj) => Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
const sigOf = (body, key) => createHmac('sha256', key).update(body).digest('base64url');
const makeToken = (payload, key) => {
  const body = enc(payload);
  return body + '.' + sigOf(body, key);
};

const KEY = 'token-key-1';
const WRONG_KEY = 'token-key-2';
const P_ALICE = { sub: 'user-1', role: 'viewer', exp: 2000 };
const P_ADMIN = { sub: 'user-9', role: 'admin', exp: 2000 };
const TOKEN_ALICE = makeToken(P_ALICE, KEY);
// A classic forgery attempt: swap in an admin payload but keep the old signature.
const TOKEN_TAMPERED = enc(P_ADMIN) + '.' + TOKEN_ALICE.split('.')[1];

// ---------- Lesson: signed-tokens ----------

const tokensLesson = lesson(
  'signed-tokens',
  'Build a Signed Token',
  `
## Claims the server can hand out and trust back

A stateless auth token is a small JSON object of **claims** — \`{ "sub": "user-1", "exp": 2000 }\` — that the server gives the client, and the client presents on later requests. Since the client stores it, the client can edit it; what stops \`"role": "viewer"\` from becoming \`"role": "admin"\` is a **signature**. We will build the two-part scheme at the heart of JWTs (real JWTs add a header section — same mechanics, one more segment):

\`\`\`text
base64url(JSON payload) + '.' + HMAC-SHA256(base64url payload, key)
\`\`\`

### Worked example: verifying

\`\`\`js
export function verifyToken(token, key) {
  const parts = token.split('.');                 // 1. structure
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = createHmac('sha256', key)      // 2. recompute signature
    .update(body).digest('base64url');
  if (sig !== expected) return null;              // 3. reject forgeries
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;                                  // 4. malformed JSON
  }
}
\`\`\`

Line 1 checks structure before anything else. Line 2 re-signs the body with the server's key — verification is recomputation, exactly like the cookie exercise. Line 3 is the security decision: any byte of the payload changed, or a signature minted without the key, and the comparison fails. Only after the signature passes do we parse (line 4): parse failures on a VERIFIED token mean corruption, not attack, but both return the same \`null\`.

### Common mistakes

- Decoding the payload and trusting it **before** checking the signature — the #1 token bug; base64url is readable and writable by everyone.
- Putting secrets in the payload: it is encoded, not encrypted.
- Verifying the signature but forgetting to check \`exp\` — a stolen token should not work forever.
`,
  [
    quiz({
      slug: 'quiz-token-readable',
      title: 'Who can read a token?',
      prompt: 'A signed token carries its payload as base64url-encoded JSON. The signature is valid. Who can READ the claims inside?',
      options: [
        'Only the server that holds the signing key, since the payload is signed',
        'Only the user the token was issued to',
        'Anyone holding it: base64url is an encoding, not encryption',
        'Nobody; the payload is hashed',
      ],
      answer: 2,
      skills: ['tokens'],
      explanation:
        'Paste any JWT into a base64url decoder and the claims appear in plain text — no key needed. The HMAC guarantees integrity and authenticity (nobody without the key can mint or alter one), but confidentiality is simply not part of the design. That is why tokens carry ids and roles, never passwords or personal secrets.',
    }),
    quiz({
      slug: 'quiz-signature-proves',
      title: 'What does a valid signature prove?',
      prompt: 'A request arrives with a token whose signature verifies under your key. Which claim can you NOT yet make?',
      options: [
        'The payload has not been modified since signing',
        'The token was produced by a holder of the signing key',
        'The token has not expired and has not been revoked',
        'The payload parses as the JSON that was originally signed',
      ],
      answer: 2,
      skills: ['tokens'],
      explanation:
        'A signature is frozen at signing time: it proves origin and integrity forever, which is exactly the problem — "forever" is too long. Expiry needs an explicit exp claim checked against the current time, and revocation (logout, compromised account) needs server-side state like a denylist or short-lived tokens plus refresh. Signature checking is necessary, never sufficient.',
    }),
    outputEx({
      slug: 'output-decode-payload',
      title: 'Encoded, not hidden',
      code: code`
        const payload = { sub: 'user-7', role: 'viewer' };
        const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
        console.log(body);
        const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
        console.log(decoded.sub, decoded.role);
      `,
      skills: ['tokens'],
      hints: ['base64url of a JSON string, then a perfect round-trip back.'],
      explanation:
        'The encoded body looks opaque but decodes with one line of code anyone can run — no key involved in either direction. This round-trip is the plumbing of every token exercise that follows; the security lives entirely in the signature segment we attach next.',
    }),
    ...variants(
      [
        {
          slug: 'encode-payload',
          fn: 'encodePayload',
          desc: 'encodes a claims object as the body segment of a token: `JSON.stringify` it, then base64url-encode the JSON text',
          cases: [
            { args: [{ sub: 'user-1' }], expect: enc({ sub: 'user-1' }) },
            { args: [{ sub: 'user-2', role: 'admin' }], expect: enc({ sub: 'user-2', role: 'admin' }) },
            { args: [{}], expect: enc({}) },
          ],
          starter: 'export function encodePayload(payload) {\n  // JSON.stringify, then Buffer -> base64url\n}\n',
          sol: code`
            export function encodePayload(payload) {
              return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
            }
          `,
          hints: ['Two steps: stringify the object, then encode the resulting TEXT.', "Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url')."],
          why: "Tokens travel in headers and URLs, so the JSON is base64url-encoded to survive transport — '{}' becomes 'e30'. Note key order matters to the bytes: {a:1,b:2} and {b:2,a:1} are the same object but different JSON strings, hence different encodings and different signatures. Real token code signs the exact string it encoded, never a re-serialization.",
        },
        {
          slug: 'decode-payload',
          fn: 'decodePayload',
          desc: 'decodes a token body segment back to its claims object: base64url-decode to text, `JSON.parse` it, and return the object — or `null` if the text is not valid JSON (wrap the parse in try/catch)',
          cases: [
            { args: [enc({ sub: 'user-1' })], expect: { sub: 'user-1' } },
            { args: [enc({ sub: 'user-2', role: 'admin' })], expect: { sub: 'user-2', role: 'admin' } },
            { args: [Buffer.from('not json', 'utf8').toString('base64url')], expect: null },
            { args: ['!!!!'], expect: null },
          ],
          starter: 'export function decodePayload(body) {\n  // decode, then JSON.parse inside try/catch\n}\n',
          sol: code`
            export function decodePayload(body) {
              try {
                return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
              } catch {
                return null;
              }
            }
          `,
          hints: ['Buffer.from tolerates junk input (it skips invalid characters) — JSON.parse is where failures throw.', 'Return null from the catch — callers need one uniform "bad token" answer.'],
          why: 'Decoding handles data from the least trusted place imaginable — a client-supplied header — so it must never throw on garbage. Buffer.from silently skips characters outside the base64url alphabet, which is why the parse step is where malformed input actually fails; the try/catch converts that into a calm null the caller can branch on.',
        },
        {
          slug: 'sign-token',
          fn: 'signToken',
          desc: "builds a complete signed token: encode the payload (JSON → base64url), compute the HMAC-SHA256 of that ENCODED body under `key` with `digest('base64url')`, and return `body + '.' + signature`",
          cases: [
            { args: [P_ALICE, KEY], expect: TOKEN_ALICE },
            { args: [P_ADMIN, KEY], expect: makeToken(P_ADMIN, KEY) },
            { args: [{ sub: 'user-3' }, WRONG_KEY], expect: makeToken({ sub: 'user-3' }, WRONG_KEY) },
          ],
          starter: "import { createHmac } from 'node:crypto';\n\nexport function signToken(payload, key) {\n  // encode, sign the ENCODED body, join with '.'\n}\n",
          sol: code`
            import { createHmac } from 'node:crypto';

            export function signToken(payload, key) {
              const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
              const sig = createHmac('sha256', key).update(body).digest('base64url');
              return body + '.' + sig;
            }
          `,
          hints: ["Sign the base64url BODY string, not the raw JSON — the verifier recomputes from what it receives.", "digest('base64url') keeps the signature URL-safe like the body."],
          why: 'Signing the encoded body (rather than the raw JSON) means the verifier can recompute the signature from exactly the bytes it received, without re-serializing anything. The dot works as a separator because base64url\'s alphabet contains no dots — structure by construction, the same trick the slug validator used.',
        },
        {
          slug: 'verify-token',
          fn: 'verifyToken',
          desc: "verifies and opens a token: split on `'.'` (must be exactly two parts), recompute the base64url HMAC-SHA256 of the body under `key`, and return the parsed payload object only if the signature matches — `null` for bad structure, bad signature, or unparseable JSON",
          cases: [
            { args: [TOKEN_ALICE, KEY], expect: P_ALICE },
            { args: [TOKEN_TAMPERED, KEY], expect: null },
            { args: [TOKEN_ALICE, WRONG_KEY], expect: null },
            { args: ['garbage-no-dot', KEY], expect: null },
          ],
          starter: code`
            import { createHmac } from 'node:crypto';

            export function verifyToken(token, key) {
              // 1. split '.', expect exactly 2 parts
              // 2. recompute the signature over the body
              // 3. only then decode + JSON.parse (try/catch)
            }
          `,
          sol: code`
            import { createHmac } from 'node:crypto';

            export function verifyToken(token, key) {
              const parts = token.split('.');
              if (parts.length !== 2) return null;
              const [body, sig] = parts;
              const expected = createHmac('sha256', key).update(body).digest('base64url');
              if (sig !== expected) return null;
              try {
                return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
              } catch {
                return null;
              }
            }
          `,
          hints: ['Check the signature BEFORE parsing — never do work on unverified data.', 'The tampered test case has a legitimate-looking payload with a stale signature: recomputation catches it.'],
          why: "The second test case is the attack this function exists for: an attacker re-encoded the payload with role 'admin' but could not mint a new signature, so the recomputed HMAC no longer matches. Order matters — signature first, parse second — so unverified bytes never reach your JSON parser or your business logic. All failure modes collapse to one null: no oracle for attackers.",
        },
        {
          slug: 'is-expired',
          fn: 'isExpired',
          desc: 'checks a verified payload\'s expiry against an INJECTED clock: return `true` when the payload has a numeric `exp` claim and `exp <= now`; a payload with no `exp` (or a non-numeric one) never expires — return `false`. Time arrives as the `now` parameter; never call `Date.now()`',
          cases: [
            { args: [{ sub: 'u', exp: 1000 }, 999], expect: false },
            { args: [{ sub: 'u', exp: 1000 }, 1000], expect: true },
            { args: [{ sub: 'u', exp: 1000 }, 1001], expect: true },
            { args: [{ sub: 'u' }, 5], expect: false },
            { args: [{ sub: 'u', exp: '1000' }, 2000], expect: false },
          ],
          starter: 'export function isExpired(payload, now) {\n  // numeric exp and exp <= now\n}\n',
          sol: code`
            export function isExpired(payload, now) {
              return typeof payload.exp === 'number' && payload.exp <= now;
            }
          `,
          hints: ["The clock is a parameter, so never call Date.now(); compare the payload's exp with the now you were given.", 'Two conditions joined by && — the type guard keeps a string "1000" from comparing weirdly.'],
          why: 'Injecting now as a parameter is what makes expiry logic testable — the same discipline real codebases use so tests do not depend on the wall clock. The boundary is exp <= now: a token expiring "at 1000" is already invalid at 1000. The type guard matters because claims come from JSON an attacker shaped; a string exp must not accidentally pass a loose comparison.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          hints: p.hints,
          explanation: p.why,
          skills: ['tokens', 'hashing', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
        })
    ),
    fnEx({
      slug: 'bearer-gate',
      title: 'Bearer header gate with a role check',
      difficulty: 2,
      skills: ['tokens', 'authorization'],
      reviewOf: 'security-auth/tokens-sessions/signed-tokens/authenticate-token',
      prompt: code`
        An admin-only route receives the raw \`Authorization\` header. Export \`bearerGate(header, key, now, requiredRole)\`
        that returns the HTTP outcome, checking in this order:

        - \`header\` is not a string of the form \`'Bearer <token>'\` (exact scheme, one space, nonempty token) →
          \`{ status: 401, error: 'missing_token' }\`.
        - The token fails verification (two parts, HMAC-SHA256 base64url signature over the body under \`key\`, JSON payload) →
          \`{ status: 401, error: 'invalid_token' }\`.
        - The verified payload has a numeric \`exp\` with \`exp <= now\` → \`{ status: 401, error: 'expired_token' }\`.
        - The verified payload's \`role\` is not \`requiredRole\` → \`{ status: 403, error: 'forbidden' }\`.
        - Otherwise → \`{ status: 200, userId: payload.sub }\`.
      `,
      fn: 'bearerGate',
      cases: [
        { args: ['Bearer ' + makeToken({ sub: 'user-9', role: 'admin', exp: 5000 }, KEY), KEY, 4000, 'admin'], expect: { status: 200, userId: 'user-9' } },
        { args: ['Bearer ' + makeToken({ sub: 'user-1', role: 'viewer', exp: 5000 }, KEY), KEY, 4000, 'admin'], expect: { status: 403, error: 'forbidden' } },
        { args: [null, KEY, 4000, 'admin'], expect: { status: 401, error: 'missing_token' } },
        { args: ['Basic dXNlcjpwYXNz', KEY, 4000, 'admin'], expect: { status: 401, error: 'missing_token' } },
        { args: ['Bearer ', KEY, 4000, 'admin'], expect: { status: 401, error: 'missing_token' } },
        { args: ['Bearer ' + TOKEN_TAMPERED, KEY, 1, 'admin'], expect: { status: 401, error: 'invalid_token' } },
        { args: ['Bearer ' + makeToken({ sub: 'user-1', role: 'viewer', exp: 5000 }, KEY), KEY, 5000, 'admin'], expect: { status: 401, error: 'expired_token' } },
      ],
      starter: code`
        import { createHmac } from 'node:crypto';

        export function bearerGate(header, key, now, requiredRole) {
          // 1) parse the header  2) verify  3) expiry  4) role
        }
      `,
      solution: code`
        import { createHmac } from 'node:crypto';

        function verify(token, key) {
          const parts = token.split('.');
          if (parts.length !== 2) return null;
          const [body, sig] = parts;
          const expected = createHmac('sha256', key).update(body).digest('base64url');
          if (sig !== expected) return null;
          try {
            return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
          } catch {
            return null;
          }
        }

        export function bearerGate(header, key, now, requiredRole) {
          if (typeof header !== 'string' || !header.startsWith('Bearer ') || header.length === 7) {
            return { status: 401, error: 'missing_token' };
          }
          const payload = verify(header.slice(7), key);
          if (payload === null) return { status: 401, error: 'invalid_token' };
          if (typeof payload.exp === 'number' && payload.exp <= now) return { status: 401, error: 'expired_token' };
          if (payload.role !== requiredRole) return { status: 403, error: 'forbidden' };
          return { status: 200, userId: payload.sub };
        }
      `,
      hints: [
        "Strip the 'Bearer ' prefix (7 characters) only after checking that the header is a string that starts with it and has something after it.",
        'The tampered token claims role admin, so verify the signature before reading role or exp.',
        'Expired beats forbidden: a stale identity gets 401 (log in again), not 403.',
      ],
      explanation:
        'The verification core is the same as in the challenge, but the inputs and outputs change. The token now arrives inside an HTTP header that may be absent or use another scheme, and the result maps onto status codes, with 401 for "we do not know who you are" and 403 for "we know, and the answer is no". Order matters at both ends: the forged token claims to be admin, so trusting role before the signature would let it in, and an expired viewer token reports expired_token rather than forbidden because a stale identity must not be authorized at all.',
    }),
    fnEx({
      slug: 'authenticate-token',
      title: 'Challenge: the full token gate',
      difficulty: 3,
      skills: ['tokens', 'authorization'],
      prompt: code`
        Export \`authenticate(token, key, now)\` — everything a request's auth middleware
        must decide, in one pure function:

        - Verify the token (two-part structure, HMAC-SHA256 base64url signature over the
          body, JSON payload) under \`key\`. Any failure → \`{ ok: false, reason: 'invalid' }\`.
        - If the verified payload has a numeric \`exp\` and \`exp <= now\` →
          \`{ ok: false, reason: 'expired' }\`.
        - Otherwise → \`{ ok: true, userId: payload.sub }\`.

        Note the order: a token that is BOTH forged and expired is 'invalid' — you cannot
        trust any claim, including exp, before the signature passes.
      `,
      fn: 'authenticate',
      cases: [
        { args: [makeToken({ sub: 'user-1', exp: 5000 }, KEY), KEY, 4000], expect: { ok: true, userId: 'user-1' } },
        { args: [makeToken({ sub: 'user-1', exp: 5000 }, KEY), KEY, 5000], expect: { ok: false, reason: 'expired' } },
        { args: [makeToken({ sub: 'user-2' }, KEY), KEY, 999999], expect: { ok: true, userId: 'user-2' } },
        { args: [TOKEN_TAMPERED, KEY, 1], expect: { ok: false, reason: 'invalid' } },
        { args: [makeToken({ sub: 'user-1', exp: 5000 }, WRONG_KEY), KEY, 4000], expect: { ok: false, reason: 'invalid' } },
        { args: ['not-a-token', KEY, 0], expect: { ok: false, reason: 'invalid' } },
      ],
      starter: code`
        import { createHmac } from 'node:crypto';

        export function authenticate(token, key, now) {
          // verify first; only a VERIFIED payload's exp can be trusted
        }
      `,
      solution: code`
        import { createHmac } from 'node:crypto';

        function verify(token, key) {
          const parts = token.split('.');
          if (parts.length !== 2) return null;
          const [body, sig] = parts;
          const expected = createHmac('sha256', key).update(body).digest('base64url');
          if (sig !== expected) return null;
          try {
            return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
          } catch {
            return null;
          }
        }

        export function authenticate(token, key, now) {
          const payload = verify(token, key);
          if (payload === null) return { ok: false, reason: 'invalid' };
          if (typeof payload.exp === 'number' && payload.exp <= now) {
            return { ok: false, reason: 'expired' };
          }
          return { ok: true, userId: payload.sub };
        }
      `,
      hints: [
        'Compose the two previous exercises: verify, then the expiry check, then success.',
        "Signature failure and expiry are DIFFERENT reasons — 'invalid' means untrusted, 'expired' means trusted but stale.",
        'Case two is the boundary: exp === now counts as expired.',
      ],
      explanation:
        'This is the decision every authenticated request passes through, built from parts you already wrote. The two failure reasons are genuinely different animals: an expired-but-genuine token belongs to a real user whose client should refresh, while an invalid token is noise or an attack and deserves no detail at all. Checking expiry only after verification is non-negotiable — exp inside a forged token is attacker-controlled data.',
    }),
  ]
);

// ---------- Lesson: session-stores ----------

const sessionsLesson = lesson(
  'session-stores',
  'Sessions as Pure Functions',
  `
## The server remembers

The alternative to stateless tokens is the **server-side session**: login creates a record on the server — \`sessionId → { userId, expiresAt }\` — and the browser holds only the random session id in a cookie. The id carries no claims; every request is resolved by looking it up. The payoff is **instant revocation**: delete the record and the session is dead *now*, no waiting for an expiry. The cost is state the server must manage: creation, expiry, rotation, logout.

That management logic is just data transformation, so we will write it as **pure functions over a plain object** — each takes a store and returns a NEW store, with time injected as a parameter. (Session ids arrive as parameters too: real systems mint them with \`crypto.randomBytes\`, and injecting them is how deterministic tests — and these exercises — tame that randomness.)

### Worked example

\`\`\`js
export function createSession(store, sessionId, userId, now, ttlMs) {
  return {
    ...store,                                      // copy existing sessions
    [sessionId]: { userId, expiresAt: now + ttlMs } // add the new one
  };
}
\`\`\`

The spread copies the old store so the original is untouched — callers holding the previous state are never surprised. The new entry computes its own deadline once, at creation; checks later compare \`now >= expiresAt\` against an injected clock.

### Common mistakes

- Mutating the store in place and returning it — tests pass, concurrent readers break.
- Treating a session as live when \`now === expiresAt\` — the deadline itself is already dead here.
- Reusing the same session id across login (session fixation) — rotation exists precisely to break that.
`,
  [
    quiz({
      slug: 'quiz-revocation',
      title: 'Logout, immediately',
      prompt: 'A user reports their laptop stolen. Which auth design lets you terminate that device\'s access THE MOMENT you act, and why?',
      options: [
        'Signed tokens — re-signing the secret key logs out one user',
        'Server-side sessions: delete the record and the next request fails',
        'Both behave identically on revocation',
        'Neither; a stolen device keeps its access until the user\'s password is changed',
      ],
      answer: 1,
      skills: ['tokens', 'authorization'],
      explanation:
        'Sessions resolve every request through a server-side lookup, so deleting the record IS revocation. A pure stateless token verifies offline against a key — nothing to delete — so it keeps working until exp; and rotating the signing key logs out every user at once, not one. Real systems often blend the approaches: short-lived tokens plus a revocable refresh token, i.e., state where it matters.',
    }),
    quiz({
      slug: 'quiz-session-fixation',
      title: 'Rotate on login',
      prompt: 'An attacker lures a victim to log in through a browser where the attacker has already planted a known session id. Why must login REPLACE the session id rather than upgrade the existing one?',
      options: [
        'Replacing the id makes the cookie smaller',
        'An id planted before login would otherwise become a logged-in session id',
        'Old ids expire faster than new ones',
        'Rotation is only needed when the password was weak or had been reused elsewhere',
      ],
      answer: 1,
      skills: ['tokens'],
      explanation:
        "Session fixation inverts the usual theft: the attacker doesn't steal your id, they hand you THEIRS and wait for you to make it valuable by logging in. The fix is structural — any privilege boundary (login, role elevation) mints a brand-new id and kills the old record, so whatever id existed before the boundary is worthless after it. You will implement exactly this in rotateSession.",
    }),
    quiz({
      slug: 'quiz-cookie-flags',
      title: 'The cookie flags',
      prompt: 'A session cookie is set with `HttpOnly; Secure; SameSite=Lax`. Which protection does `HttpOnly` specifically provide?',
      options: [
        'The cookie is encrypted on disk',
        'The cookie is only sent over HTTPS',
        'Page JavaScript cannot read it, so XSS cannot steal the session id',
        'The browser refuses to send the cookie on any request started by another site',
      ],
      answer: 2,
      skills: ['tokens', 'injection-defense'],
      explanation:
        'Each flag counters a different theft route: HttpOnly hides the cookie from script (blunting XSS-based session theft), Secure keeps it off plaintext HTTP, and SameSite restricts cross-site sending (the CSRF angle, coming in the final module). HttpOnly is why session ids belong in cookies rather than localStorage, which ANY script on the page can read.',
    }),
    ...variants(
      [
        {
          slug: 'create-session', vocab: ['immutability'],
          fn: 'createSession',
          desc: 'adds a session to the store WITHOUT mutating it: given a store object (sessionId → `{ userId, expiresAt }`), return a new store that also maps `sessionId` to `{ userId, expiresAt: now + ttlMs }`',
          cases: [
            { args: [{}, 'sess-1', 'user-1', 1000, 5000], expect: { 'sess-1': { userId: 'user-1', expiresAt: 6000 } } },
            {
              args: [{ 'sess-1': { userId: 'user-1', expiresAt: 6000 } }, 'sess-2', 'user-2', 2000, 1000],
              expect: { 'sess-1': { userId: 'user-1', expiresAt: 6000 }, 'sess-2': { userId: 'user-2', expiresAt: 3000 } },
            },
            { args: [{ a: { userId: 'u1', expiresAt: 10 }, b: { userId: 'u2', expiresAt: 20 } }, 'c', 'u3', 0, 30], expect: { a: { userId: 'u1', expiresAt: 10 }, b: { userId: 'u2', expiresAt: 20 }, c: { userId: 'u3', expiresAt: 30 } }, label: 'keeps every existing session' },
          ],
          starter: 'export function createSession(store, sessionId, userId, now, ttlMs) {\n  // spread the old store, add the new entry\n}\n',
          sol: code`
            export function createSession(store, sessionId, userId, now, ttlMs) {
              return { ...store, [sessionId]: { userId, expiresAt: now + ttlMs } };
            }
          `,
          hints: ["Return a brand-new object: copy every existing session, then add the new one. The deadline is now + ttlMs.", 'Computed property name [sessionId] inside an object spread does it in one expression.'],
          why: 'The expiry is computed once, at creation — storage holds an absolute deadline, not a ttl, so later checks need only compare against the current time. Returning a fresh object instead of assigning into the argument is the pure-function discipline that makes every later exercise (and real concurrent code) predictable.',
        },
        {
          slug: 'get-user',
          fn: 'getUser',
          desc: 'resolves a session id to its user, respecting expiry: return the `userId` when the session exists and `now < expiresAt`; return `null` for a missing session OR an expired one (`now >= expiresAt` is expired)',
          cases: [
            { args: [{ 'sess-1': { userId: 'user-1', expiresAt: 6000 } }, 'sess-1', 5999], expect: 'user-1' },
            { args: [{ 'sess-1': { userId: 'user-1', expiresAt: 6000 } }, 'sess-1', 6000], expect: null },
            { args: [{ 'sess-1': { userId: 'user-1', expiresAt: 6000 } }, 'sess-2', 100], expect: null },
            { args: [{}, 'sess-1', 0], expect: null },
          ],
          starter: 'export function getUser(store, sessionId, now) {\n  // missing and expired look identical from outside: null\n}\n',
          sol: code`
            export function getUser(store, sessionId, now) {
              const session = store[sessionId];
              if (!session || now >= session.expiresAt) return null;
              return session.userId;
            }
          `,
          hints: ['Look up, then one combined guard: absent OR now >= expiresAt → null.', "const s = store[sessionId]; return !s || now >= s.expiresAt ? null : s.userId;"],
          why: 'This lookup runs on every authenticated request, so its edge is the one that matters: at exactly expiresAt the session is dead — deadlines are exclusive. Collapsing "never existed" and "expired" into the same null is deliberate; callers get one answer ("not authenticated") and attackers learn nothing about which ids were once real.',
        },
        {
          slug: 'destroy-session', vocab: ['immutability'],
          fn: 'destroySession',
          desc: 'logs out one session immutably: return a new store without `sessionId`; if the id is absent, return an equivalent store unchanged (destructuring with a computed key, or copy-and-delete, both work)',
          cases: [
            { args: [{ 'sess-1': { userId: 'user-1', expiresAt: 6000 }, 'sess-2': { userId: 'user-2', expiresAt: 7000 } }, 'sess-1'], expect: { 'sess-2': { userId: 'user-2', expiresAt: 7000 } } },
            { args: [{ 'sess-1': { userId: 'user-1', expiresAt: 6000 } }, 'sess-9'], expect: { 'sess-1': { userId: 'user-1', expiresAt: 6000 } } },
            { args: [{}, 'sess-1'], expect: {} },
          ],
          starter: 'export function destroySession(store, sessionId) {\n  // a new store, minus one key\n}\n',
          sol: code`
            export function destroySession(store, sessionId) {
              const { [sessionId]: removed, ...rest } = store;
              return rest;
            }
          `,
          hints: ["Never use delete on the argument: build a new store that has every key except sessionId.", 'Rest destructuring with a computed key pulls one entry out and gathers the rest: const { [id]: _, ...rest } = store.'],
          why: 'This IS logout under the session model — one record removed, and the very next request with that cookie resolves to null. The computed-key rest destructure is the idiomatic immutable delete; it also handles the missing-id case for free, since destructuring an absent key just yields undefined and the rest is a full copy.',
        },
        {
          slug: 'prune-expired', vocab: ['immutability'],
          fn: 'pruneExpired',
          desc: 'sweeps the store: return a new store keeping only sessions with `expiresAt > now`. Stores grow forever without a sweep — this is the cleanup job',
          cases: [
            {
              args: [{ a: { userId: 'u1', expiresAt: 1000 }, b: { userId: 'u2', expiresAt: 9000 }, c: { userId: 'u1', expiresAt: 5000 } }, 5000],
              expect: { b: { userId: 'u2', expiresAt: 9000 } },
            },
            { args: [{ a: { userId: 'u1', expiresAt: 1000 } }, 500], expect: { a: { userId: 'u1', expiresAt: 1000 } } },
            { args: [{}, 100], expect: {} },
          ],
          starter: 'export function pruneExpired(store, now) {\n  // Object.entries -> filter -> Object.fromEntries\n}\n',
          sol: code`
            export function pruneExpired(store, now) {
              return Object.fromEntries(
                Object.entries(store).filter(([, session]) => session.expiresAt > now)
              );
            }
          `,
          hints: ['entries → filter → fromEntries is the standard immutable object filter.', 'Keep strictly greater: expiresAt === now is already expired, matching getUser.'],
          why: 'getUser already treats expired sessions as dead, so the sweep changes no observable behavior — it reclaims memory. The boundary (c expires AT 5000 and is pruned AT 5000) deliberately matches getUser\'s now >= expiresAt rule; two functions disagreeing about the same instant is exactly the kind of bug security reviews hunt for.',
        },
        {
          slug: 'rotate-session', vocab: ['immutability'], reviewOf: 'security-auth/tokens-sessions/session-stores/session-reducer',
          fn: 'rotateSession',
          desc: 'rotates a session id at login (the fixation defense): if `oldId` exists in the store, return a new store where the old entry is REMOVED and `newId` maps to the same `userId` with a fresh `expiresAt: now + ttlMs`; if `oldId` is absent, return the store unchanged',
          cases: [
            {
              args: [{ 'pre-login': { userId: 'guest', expiresAt: 9000 } }, 'pre-login', 'fresh-1', 1000, 5000],
              expect: { 'fresh-1': { userId: 'guest', expiresAt: 6000 } },
            },
            {
              args: [{ a: { userId: 'u1', expiresAt: 4000 }, b: { userId: 'u2', expiresAt: 8000 } }, 'a', 'c', 2000, 1000],
              expect: { b: { userId: 'u2', expiresAt: 8000 }, c: { userId: 'u1', expiresAt: 3000 } },
            },
            { args: [{ a: { userId: 'u1', expiresAt: 4000 } }, 'zz', 'c', 0, 100], expect: { a: { userId: 'u1', expiresAt: 4000 } } },
          ],
          starter: 'export function rotateSession(store, oldId, newId, now, ttlMs) {\n  // remove oldId, add newId with the same user and a fresh deadline\n}\n',
          sol: code`
            export function rotateSession(store, oldId, newId, now, ttlMs) {
              const session = store[oldId];
              if (!session) return store;
              const { [oldId]: removed, ...rest } = store;
              return { ...rest, [newId]: { userId: session.userId, expiresAt: now + ttlMs } };
            }
          `,
          hints: ['Three steps: look up oldId (bail if absent), remove it, add newId with a recomputed expiry.', 'The new entry copies userId but NOT the old expiresAt — rotation refreshes the deadline.'],
          why: 'This is the session-fixation defense from the quiz made concrete: after rotation, any id that existed before login resolves to nothing, so a planted id dies the moment it would have become valuable. Minting a fresh deadline (rather than copying the old one) is standard — login is a natural point to restart the clock.',
        },
        {
          slug: 'sessions-for-user',
          fn: 'sessionsForUser',
          desc: 'lists a user\'s LIVE sessions for a "manage devices" screen: return the alphabetically sorted array of session ids whose entry has this `userId` and `expiresAt > now`',
          cases: [
            {
              args: [{ b: { userId: 'u1', expiresAt: 9000 }, a: { userId: 'u1', expiresAt: 9000 }, c: { userId: 'u2', expiresAt: 9000 }, d: { userId: 'u1', expiresAt: 100 } }, 'u1', 5000],
              expect: ['a', 'b'],
            },
            { args: [{ a: { userId: 'u1', expiresAt: 9000 } }, 'u2', 0], expect: [] },
            { args: [{}, 'u1', 0], expect: [] },
          ],
          starter: 'export function sessionsForUser(store, userId, now) {\n  // filter entries by user AND liveness, map to ids, sort\n}\n',
          sol: code`
            export function sessionsForUser(store, userId, now) {
              return Object.entries(store)
                .filter(([, s]) => s.userId === userId && s.expiresAt > now)
                .map(([id]) => id)
                .sort();
            }
          `,
          hints: ['Both conditions in one filter: right user AND still live.', 'Sort the result — object key order is an implementation detail you should never expose.'],
          why: 'The "active sessions" page on every serious service is this query: which live session records belong to this account. Excluding expired entries matters (a dead session is not a device), and sorting makes output deterministic rather than dependent on insertion order — important for tests and for humans comparing lists.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          hints: p.hints,
          explanation: p.why,
          skills: ['tokens', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
        })
    ),
    fnEx({
      slug: 'session-reducer',
      title: 'Challenge: the session reducer',
      difficulty: 3,
      skills: ['tokens', 'authorization'],
      prompt: code`
        Export \`sessionReducer(store, action, now)\` — the whole session lifecycle as one
        pure state machine. It returns the next store (never mutating the input):

        - \`{ type: 'login', sessionId, userId, ttlMs }\` → add
          \`{ userId, expiresAt: now + ttlMs }\` under \`sessionId\`.
        - \`{ type: 'logout', sessionId }\` → remove that session (absent id: no change).
        - \`{ type: 'logout-all', userId }\` → remove EVERY session belonging to that user
          ("log out everywhere").
        - \`{ type: 'touch', sessionId, ttlMs }\` → if the session exists AND is live
          (\`expiresAt > now\`), extend it to \`expiresAt: now + ttlMs\`; otherwise no change
          (touching must never resurrect an expired session).
        - Any other action type → return the store unchanged (fail closed).
      `,
      fn: 'sessionReducer',
      cases: [
        { args: [{}, { type: 'login', sessionId: 's1', userId: 'u1', ttlMs: 5000 }, 1000], expect: { s1: { userId: 'u1', expiresAt: 6000 } } },
        {
          args: [{ s1: { userId: 'u1', expiresAt: 6000 }, s2: { userId: 'u2', expiresAt: 7000 } }, { type: 'logout', sessionId: 's1' }, 2000],
          expect: { s2: { userId: 'u2', expiresAt: 7000 } },
        },
        {
          args: [{ s1: { userId: 'u1', expiresAt: 6000 }, s2: { userId: 'u2', expiresAt: 7000 }, s3: { userId: 'u1', expiresAt: 8000 } }, { type: 'logout-all', userId: 'u1' }, 2000],
          expect: { s2: { userId: 'u2', expiresAt: 7000 } },
        },
        {
          args: [{ s1: { userId: 'u1', expiresAt: 6000 } }, { type: 'touch', sessionId: 's1', ttlMs: 9000 }, 5000],
          expect: { s1: { userId: 'u1', expiresAt: 14000 } },
        },
        {
          args: [{ s1: { userId: 'u1', expiresAt: 6000 } }, { type: 'touch', sessionId: 's1', ttlMs: 9000 }, 6000],
          expect: { s1: { userId: 'u1', expiresAt: 6000 } },
        },
        { args: [{ s1: { userId: 'u1', expiresAt: 6000 } }, { type: 'self-destruct' }, 0], expect: { s1: { userId: 'u1', expiresAt: 6000 } } },
      ],
      starter: code`
        export function sessionReducer(store, action, now) {
          // switch on action.type; every branch returns a NEW store (or the old one unchanged)
        }
      `,
      solution: code`
        export function sessionReducer(store, action, now) {
          switch (action.type) {
            case 'login':
              return { ...store, [action.sessionId]: { userId: action.userId, expiresAt: now + action.ttlMs } };
            case 'logout': {
              const { [action.sessionId]: removed, ...rest } = store;
              return rest;
            }
            case 'logout-all':
              return Object.fromEntries(
                Object.entries(store).filter(([, s]) => s.userId !== action.userId)
              );
            case 'touch': {
              const session = store[action.sessionId];
              if (!session || session.expiresAt <= now) return store;
              return { ...store, [action.sessionId]: { ...session, expiresAt: now + action.ttlMs } };
            }
            default:
              return store;
          }
        }
      `,
      hints: [
        'Each case is one of the drills you already wrote — compose them under a switch.',
        'touch has TWO guards: the session must exist and must still be live. Case five hits the boundary (expiresAt === now is dead).',
        'The default case returns the store untouched — unknown actions must not corrupt auth state.',
      ],
      explanation:
        'Centralizing the lifecycle in a reducer means every session transition flows through one audited function — the same architecture Redux uses for UI state, applied to auth. The subtle rule is touch-cannot-resurrect: extending an EXPIRED session would quietly undo a logout-by-timeout, so liveness is checked before extending. Failing closed on unknown actions keeps a typo from becoming a security event.',
    }),
  ]
);

export default module_('tokens-sessions', 'Tokens & Sessions', [tokensLesson, sessionsLesson]);
