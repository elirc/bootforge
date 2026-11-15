import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, ref, S, has, RES, REPO, CLOCK, TASK, WITH_SCHEMA, INS } from './_task.mjs';

const M = 'auth-ownership';

const CONVENTION = `*(Simulation: \`req\` is a plain object \`{ method, path, params, query, body, headers, user }\`; header names are lowercase. \`res\` is a recorder: \`status\`, \`json\`, \`set\`, \`end\` record and return \`res\`; headers are stored lowercase in \`res.headers\`.)*`;

const SESSIONS_SQL = 'CREATE TABLE sessions(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL);';
const WITH_SESSIONS = `${WITH_SCHEMA} db.exec(${JSON.stringify(SESSIONS_SQL)}); const { createHash } = await import('node:crypto'); const sha = (s) => createHash('sha256').update(s).digest('hex'); const addSession = (userId, token, expiresAt) => db.prepare('INSERT INTO sessions(user_id, token_hash, expires_at) VALUES (?, ?, ?)').run(userId, sha(token), expiresAt);`;
const SHARES_SQL = "CREATE TABLE task_shares(task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, role TEXT NOT NULL CHECK(role IN ('viewer','editor')), PRIMARY KEY(task_id, user_id));";
const WITH_SHARES = `${WITH_SCHEMA} ${INS} db.exec(${JSON.stringify(SHARES_SQL)}); db.exec("INSERT INTO users(id, email, name) VALUES (3, 'cy@x.com', 'Cy')"); const share = (taskId, userId, role) => db.prepare('INSERT INTO task_shares(task_id, user_id, role) VALUES (?, ?, ?)').run(taskId, userId, role);`;
const DAY = 86400000;

// ---------- Lesson 1: authentication ----------

const authentication = lesson('authentication', 'Authenticating Requests', `
## Who is calling?

Until now, tests handed every handler a ready-made \`req.user\`. In the real app, something has to produce it. This project uses **opaque session tokens**:

1. On login, the server generates a long random token, gives it to the client once, and stores only its **SHA-256 hash** in a \`sessions\` table with an expiry time.
2. The client sends \`Authorization: Bearer <token>\` on every request.
3. An auth step hashes the incoming token, looks the hash up, checks the expiry, and sets \`req.user\`.

\`\`\`sql
CREATE TABLE sessions(
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL
);
\`\`\`

Why hash? If the database leaks (a backup, a log, a SQL bug), attackers get hashes, not working tokens. Tokens are long and random, so a fast hash like SHA-256 is enough; slow password hashes (scrypt, covered in *Security & Auth*) are for low-entropy secrets that people choose.

### Worked example: hashing and looking up

\`\`\`js
import { createHash } from 'node:crypto';
const hashToken = (token) => createHash('sha256').update(token).digest('hex');

function findSession(db, token, now) {
  const row = db.prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?')
    .get(hashToken(token));
  if (!row || row.expires_at <= now) return null;
  return { userId: row.user_id };
}
\`\`\`

Line by line: \`createHash('sha256')\` is in Node core, \`update\` feeds the token, \`digest('hex')\` gives 64 hex characters. The query looks up the **hash**, never the raw token. A missing row or a passed expiry both mean "not signed in". Time comes from the injected clock.

## 401 or 403?

- **401 Unauthorized**: we do not know who you are (no token, bad token, expired). Include \`WWW-Authenticate: Bearer\`.
- **403 Forbidden**: we know who you are, and you may not do this. That is the next lesson.

### Common mistakes

- Storing raw tokens in the database.
- Accepting \`Bearer\` with an empty token, or treating the scheme name case-sensitively (\`bearer\` is valid).
- Comparing \`expires_at < now\` when you meant "still valid": an off-by-one in the inequality lets a token live one extra millisecond, a wrong direction lets every token live forever.
- Putting \`userId\` in a query parameter and trusting it instead of the token.
`, [
  quiz({
    slug: 'quiz-hash-tokens',
    prompt: 'Why does the sessions table store `token_hash` instead of the token itself?',
    options: [
      'If the table leaks, the hashes cannot be used to sign in as anyone',
      'Hashes are shorter than the tokens, so the sessions table takes less space',
      'SQLite cannot store random strings',
      'Hashing makes the token expire automatically once its time is up',
    ],
    answer: 0,
    hints: ['Think about a leaked database backup.'],
    explanation: 'A token is a password-equivalent. Storing only its hash means a leak of the table does not hand out working credentials; the server can still verify a presented token by hashing it.',
  }),
  flashcard({
    slug: 'card-401-vs-403',
    front: 'When does the task API answer `401`, and when `403`?',
    back: '`401`: the caller is not authenticated (missing, invalid, or expired token). `403`: the caller is known but not allowed to do this action.',
    explanation: 'A `401` invites the client to sign in again; a `403` says signing in again will not help.',
  }),
  stepsEx({
    slug: 'worked-authenticate',
    title: 'From header to req.user',
    prompt: 'Goal: an auth step that turns `Authorization: Bearer abc123` into `req.user = { id: 1 }`, or answers 401.',
    steps: [
      { text: 'Recap: the router and pipeline from the last module run steps before the handler, and a step can end the request. First, read `req.headers.authorization` and split off the scheme.',
        question: 'Which header value should be accepted?', options: ['`bearer abc123`', '`Bearer`', '`Basic abc123`'], answer: 0 },
      { text: 'The scheme is case-insensitive, so `bearer abc123` is fine. `Bearer` with no token and other schemes are rejected. Next, hash the token with SHA-256 and look up the hash.',
        question: 'The session row exists but `expires_at` is earlier than `now`. What happens?', options: ['Treat the user as signed in', 'Respond 401'], answer: 1 },
      { text: 'An expired session is the same as no session: `401` with `WWW-Authenticate: Bearer`. For a valid one, set `req.user` and let the pipeline continue.',
        question: 'Where should handlers get the user id from after this step?', options: ['`req.user.id`', '`req.body.userId`', '`req.query.userId`'], answer: 0 },
      { text: 'Final shape:\n\n```js\nconst token = parseBearer(req.headers.authorization);\nif (!token) return unauthorized(res);\nconst session = findSession(db, token, clock.now());\nif (!session) return unauthorized(res);\nreq.user = { id: session.userId };\n```\n\nFrom here on, every handler trusts `req.user` and nothing the client claims about itself.' },
    ],
    hints: ['Parse, hash, look up, check expiry, attach.'],
    explanation: 'Authentication is one small step at the front of the pipeline. Everything after it reads identity from `req.user`, which only this step can set.',
    skills: ['authentication', 'tokens'],
  }),
  fnEx({
    slug: 'parse-bearer',
    title: 'Parse a Bearer header',
    prompt: 'Export `parseBearer(header)`. Accept `"Bearer <token>"` with a case-insensitive scheme, one or more spaces, and a token made of `A-Z a-z 0-9 - . _ ~ + /` optionally followed by `=` padding. Return the token, or `null` for anything else (missing header, other schemes, empty token, extra parts).',
    fn: 'parseBearer',
    starter: S('parseBearer(header)'),
    solution: "export function parseBearer(header) {\n  if (typeof header !== 'string') return null;\n  const m = /^bearer +([A-Za-z0-9\\-._~+/]+=*)$/i.exec(header.trim());\n  return m ? m[1] : null;\n}",
    cases: [
      { args: ['Bearer abc123'], expect: 'abc123' },
      { args: ['bearer   tok_9.x-y~z'], expect: 'tok_9.x-y~z' },
      { args: ['Bearer aGVsbG8='], expect: 'aGVsbG8=' },
      { args: ['Bearer'], expect: null },
      { args: ['Bearer '], expect: null },
      { args: ['Basic dXNlcjpwYXNz'], expect: null },
      { args: ['Bearer a b'], expect: null },
      { args: [undefined], expect: null },
    ],
    hints: ['One anchored regex with the `i` flag.', 'Capture the token group and return it.'],
    explanation: 'A strict, anchored pattern rejects empty tokens, extra words, and other schemes in one check. The `i` flag makes the scheme case-insensitive, as HTTP requires, while the token itself stays case-sensitive.',
    skills: ['authentication', 'crud-validation'],
  }),
  codeEx({
    slug: 'hash-token',
    title: 'Hash a token',
    prompt: 'Export `hashToken(token)` returning the SHA-256 hex digest of the token string, using `createHash` from `node:crypto`.',
    starter: S('hashToken(token)'),
    solution: "import { createHash } from 'node:crypto';\nexport function hashToken(token) {\n  return createHash('sha256').update(token).digest('hex');\n}",
    tests: [
      t('matches sha256 hex', `${has('hashToken')} const { createHash } = await import('node:crypto'); for (const s of ['abc', 'tok_123', '']) assert.equal(mod.hashToken(s), createHash('sha256').update(s).digest('hex'));`),
      t('64 lowercase hex chars, deterministic', `${has('hashToken')} const h = mod.hashToken('abc'); assert.match(h, /^[0-9a-f]{64}$/); assert.equal(h, mod.hashToken('abc')); assert.notEqual(h, mod.hashToken('abd'));`),
      t('the token is hashed exactly as given', `${has('hashToken')} const { createHash } = await import('node:crypto'); const sha = (s) => createHash('sha256').update(s).digest('hex'); assert.equal(mod.hashToken(' tok '), sha(' tok ')); assert.notEqual(mod.hashToken(' tok '), mod.hashToken('tok')); assert.notEqual(mod.hashToken('TOK'), mod.hashToken('tok')); assert.equal(typeof mod.hashToken('x'), 'string');`),
    ],
    hints: ['`createHash("sha256").update(token).digest("hex")`', "Hash the token exactly as given: no trimming or lowercasing, since the stored hash was made from the exact bytes."],
    explanation: 'SHA-256 is deterministic, so the server can hash a presented token and find the matching row, but cannot turn a stored hash back into a token. It is fast, which is fine for long random tokens and wrong for passwords.',
    skills: ['tokens'],
  }),
  parsonsEx({
    slug: 'parsons-require-auth',
    title: 'The auth middleware',
    prompt: 'Arrange the lines into `requireAuth(req, res, next)`.',
    lines: [
      'function requireAuth(req, res, next) {',
      '  const token = parseBearer(req.headers.authorization);',
      '  const session = token ? sessions.find(hashToken(token)) : null;',
      '  if (!session || session.expiresAt <= clock.now()) {',
      '    return res.status(401).set("WWW-Authenticate", "Bearer").json(UNAUTHORIZED);',
      '  }',
      '  req.user = { id: session.userId };',
      '  next();',
      '}',
    ],
    distractors: ['  req.user = { id: req.headers["x-user-id"] };'],
    hints: ['The user must come from the session, not from anything the client sends directly.'],
    explanation: 'The token is parsed, hashed, and looked up; missing or expired sessions end the request with 401. Only then is `req.user` set from the session. The distractor trusts a client-controlled header, which would let anyone claim any identity.',
    skills: ['authentication'],
  }),
  codeEx({
    slug: 'create-session',
    title: 'Create a session',
    prompt: `Export \`createSession(db, userId, token, clock)\`. A \`sessions(id, user_id, token_hash UNIQUE, expires_at)\` table exists. Insert a row with the SHA-256 hex hash of \`token\` and \`expires_at = clock.now() + 7 days\` (in milliseconds). Return \`{ expiresAt }\`. Never store the raw token.

(The caller generates the token, for example with \`randomBytes(32).toString('base64url')\`; tests pass fixed tokens so results are deterministic.)`,
    starter: S('createSession(db, userId, token, clock)'),
    solution: "import { createHash } from 'node:crypto';\nconst WEEK = 7 * 24 * 60 * 60 * 1000;\nexport function createSession(db, userId, token, clock) {\n  const expiresAt = clock.now() + WEEK;\n  db.prepare('INSERT INTO sessions(user_id, token_hash, expires_at) VALUES (?, ?, ?)').run(userId, createHash('sha256').update(token).digest('hex'), expiresAt);\n  return { expiresAt };\n}",
    tests: [
      t('stores hash and expiry', `${has('createSession')} ${WITH_SESSIONS} ${CLOCK} const r = mod.createSession(db, 1, 'tok-abc', makeClock(1000)); assert.deepStrictEqual(r, { expiresAt: 1000 + ${7 * DAY} }); assert.deepStrictEqual(plain(db.prepare('SELECT user_id, token_hash, expires_at FROM sessions').get()), { user_id: 1, token_hash: sha('tok-abc'), expires_at: 1000 + ${7 * DAY} });`),
      t('raw token never stored', `${has('createSession')} ${WITH_SESSIONS} ${CLOCK} mod.createSession(db, 2, 'secret-token', makeClock(0)); const dump = JSON.stringify(db.prepare('SELECT * FROM sessions').all()); assert.equal(dump.includes('secret-token'), false);`),
      t('every login adds its own row for that user', `${has('createSession')} ${WITH_SESSIONS} ${CLOCK} mod.createSession(db, 2, 'tok-a', makeClock(5)); assert.deepStrictEqual(mod.createSession(db, 2, 'tok-b', makeClock(6)), { expiresAt: 6 + ${7 * DAY} }); assert.deepStrictEqual(plain(db.prepare('SELECT user_id, token_hash, expires_at FROM sessions ORDER BY id').all()), [{ user_id: 2, token_hash: sha('tok-a'), expires_at: 5 + ${7 * DAY} }, { user_id: 2, token_hash: sha('tok-b'), expires_at: 6 + ${7 * DAY} }]);`),
    ],
    hints: ['7 days = 7 * 24 * 60 * 60 * 1000 ms.', 'Hash before inserting.'],
    explanation: 'The raw token goes back to the client exactly once; the database keeps only the hash and an absolute expiry time computed from the injected clock. A test can then advance the clock by 7 days to prove the session expires.',
    skills: ['tokens', 'authentication'],
  }),
  spotEx({
    slug: 'spot-unhashed-lookup',
    title: 'Every token is rejected',
    prompt: 'Sessions are created with `token_hash = hashToken(token)`, but every request with a valid token gets `401`. Click the buggy line.',
    code: code`
      function findSession(db, header, now) {
        const token = parseBearer(header);
        if (!token) return null;
        const row = db.prepare('SELECT * FROM sessions WHERE token_hash = ?').get(token);
        if (!row || row.expires_at <= now) return null;
        return { userId: row.user_id };
      }`,
    bugLines: [4],
    hints: ['What is stored in token_hash, and what is being compared to it?'],
    explanation: 'Line 4 compares the raw token with the stored hash, so it never matches. It should pass `hashToken(token)`. The bug shows up as 401 on line 5\'s check, but the cause is the lookup value.',
    skills: ['debugging', 'tokens'],
  }),
  codeEx({
    slug: 'require-auth',
    title: 'requireAuth middleware',
    prompt: `Export \`makeRequireAuth({ sessions, clock })\` returning middleware \`(req, res, next)\`.

- \`sessions.find(tokenHash)\` returns \`{ userId, expiresAt }\` or \`null\`, where \`tokenHash\` is the SHA-256 hex of the bearer token (use \`node:crypto\`).
- Missing/malformed \`Authorization\` header (\`Bearer <token>\`, scheme case-insensitive), unknown session, or \`expiresAt <= clock.now()\` → respond \`401\` with header \`WWW-Authenticate: Bearer\` and body \`{ error: { code: 'unauthorized', message: 'sign in required' } }\`. Do not call \`next\`.
- Otherwise set \`req.user = { id: userId }\` and call \`next()\`.

${CONVENTION}`,
    starter: S('makeRequireAuth({ sessions, clock })'),
    solution: `import { createHash } from 'node:crypto';
export function makeRequireAuth({ sessions, clock }) {
  return (req, res, next) => {
    const m = /^bearer +([A-Za-z0-9\\-._~+/]+=*)$/i.exec(String(req.headers.authorization ?? '').trim());
    const session = m ? sessions.find(createHash('sha256').update(m[1]).digest('hex')) : null;
    if (!session || session.expiresAt <= clock.now()) {
      return res.status(401).set('WWW-Authenticate', 'Bearer').json({ error: { code: 'unauthorized', message: 'sign in required' } });
    }
    req.user = { id: session.userId };
    next();
  };
}`,
    tests: [
      t('valid token sets req.user', `${has('makeRequireAuth')} ${RES} ${CLOCK} const { createHash } = await import('node:crypto'); const store = new Map([[createHash('sha256').update('good').digest('hex'), { userId: 7, expiresAt: 5000 }]]); const mw = mod.makeRequireAuth({ sessions: { find: (h) => store.get(h) ?? null }, clock: makeClock(1000) }); const req = { headers: { authorization: 'Bearer good' } }; let nexted = 0; const res = mkRes(); await mw(req, res, () => nexted++); assert.equal(nexted, 1); assert.deepStrictEqual(req.user, { id: 7 }); assert.equal(res.ended, false);`),
      t('missing, bad and expired tokens get 401', `${has('makeRequireAuth')} ${RES} ${CLOCK} const { createHash } = await import('node:crypto'); const store = new Map([[createHash('sha256').update('old').digest('hex'), { userId: 7, expiresAt: 1000 }]]); const mw = mod.makeRequireAuth({ sessions: { find: (h) => store.get(h) ?? null }, clock: makeClock(1000) }); for (const authorization of [undefined, 'Basic x', 'Bearer nope', 'Bearer old']) { const req = { headers: authorization ? { authorization } : {} }; const res = mkRes(); let nexted = false; await mw(req, res, () => { nexted = true; }); assert.equal(nexted, false, String(authorization)); assert.equal(res.statusCode, 401); assert.equal(res.headers['www-authenticate'], 'Bearer'); assert.deepStrictEqual(res.body, { error: { code: 'unauthorized', message: 'sign in required' } }); assert.equal(req.user, undefined); }`),
      t('looks up the hash, not the token', `${has('makeRequireAuth')} ${RES} ${CLOCK} const seen = []; const mw = mod.makeRequireAuth({ sessions: { find: (h) => { seen.push(h); return null; } }, clock: makeClock() }); await mw({ headers: { authorization: 'bearer abc' } }, mkRes(), () => {}); assert.equal(seen.length, 1); assert.match(seen[0], /^[0-9a-f]{64}$/);`),
    ],
    hints: ['Parse the header, hash the token, ask the session store.', 'An expiry equal to now counts as expired.'],
    explanation: 'The middleware is the only place identity is established. Every failure path gives the same 401 (so attackers learn nothing about which check failed), and `next()` runs only after `req.user` is set from a live session.',
    skills: ['authentication', 'tokens'],
  }),
  matchEx({
    slug: 'match-auth-terms',
    title: 'Auth vocabulary',
    prompt: 'Match each term with its meaning in this project.',
    pairs: [
      ['Authentication', 'Finding out who sent the request'],
      ['Authorization', 'Deciding whether that user may do this'],
      ['Bearer token', 'Random secret sent in the Authorization header'],
      ['token_hash', 'SHA-256 digest kept in the sessions table'],
      ['WWW-Authenticate', 'Header on a 401 naming the expected scheme'],
    ],
    hints: ['Two of these sound alike but answer different questions.'],
    explanation: 'Authentication answers "who?", authorization answers "may they?". The bearer token is what the client holds, its hash is what the server stores, and `WWW-Authenticate` tells a client how to authenticate after a 401.',
  }),
  codeEx({
    slug: 'authenticate',
    title: 'Challenge: authenticate against SQLite',
    difficulty: 3,
    prompt: `Export \`authenticate(db, header, clock)\`. Tables: \`users(id, email, name)\` and \`sessions(id, user_id, token_hash, expires_at)\`.

- No valid \`Bearer <token>\` header (case-insensitive scheme; token chars \`A-Za-z0-9-._~+/\` plus optional \`=\` padding) → \`{ error: 'missing_token' }\`.
- No session with \`token_hash\` = SHA-256 hex of the token → \`{ error: 'invalid_token' }\`.
- \`expires_at <= now\` → delete that session row and return \`{ error: 'expired_token' }\`.
- Otherwise return \`{ user: { id, email, name } }\`. **Sliding expiry:** if less than 1 day remains (\`expires_at - now < 86400000\`), update the session's \`expires_at\` to \`now + 7 days\`.

Use parameterized queries only.`,
    starter: S('authenticate(db, header, clock)'),
    solution: `import { createHash } from 'node:crypto';
const DAY = 24 * 60 * 60 * 1000;
export function authenticate(db, header, clock) {
  const m = /^bearer +([A-Za-z0-9\\-._~+/]+=*)$/i.exec(typeof header === 'string' ? header.trim() : '');
  if (!m) return { error: 'missing_token' };
  const hash = createHash('sha256').update(m[1]).digest('hex');
  const row = db.prepare('SELECT s.id AS sid, s.expires_at, u.id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?').get(hash);
  if (!row) return { error: 'invalid_token' };
  const now = clock.now();
  if (row.expires_at <= now) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(row.sid);
    return { error: 'expired_token' };
  }
  if (row.expires_at - now < DAY) {
    db.prepare('UPDATE sessions SET expires_at = ? WHERE id = ?').run(now + 7 * DAY, row.sid);
  }
  return { user: { id: row.id, email: row.email, name: row.name } };
}`,
    tests: [
      t('valid token returns the user', `${has('authenticate')} ${WITH_SESSIONS} ${CLOCK} addSession(2, 'tok-ben', ${10 * DAY}); assert.deepStrictEqual(mod.authenticate(db, 'Bearer tok-ben', makeClock(${DAY})), { user: { id: 2, email: 'ben@x.com', name: 'Ben' } }); assert.equal(db.prepare('SELECT expires_at FROM sessions').get().expires_at, ${10 * DAY});`),
      t('missing and invalid', `${has('authenticate')} ${WITH_SESSIONS} ${CLOCK} addSession(1, 'tok-ana', ${10 * DAY}); const c = makeClock(0); assert.deepStrictEqual(mod.authenticate(db, undefined, c), { error: 'missing_token' }); assert.deepStrictEqual(mod.authenticate(db, 'Token tok-ana', c), { error: 'missing_token' }); assert.deepStrictEqual(mod.authenticate(db, 'Bearer tok-nobody', c), { error: 'invalid_token' }); assert.deepStrictEqual(mod.authenticate(db, "Bearer ' OR '1'='1", c), { error: 'missing_token' });`),
      t('expired sessions are deleted', `${has('authenticate')} ${WITH_SESSIONS} ${CLOCK} addSession(1, 'tok-old', 5000); assert.deepStrictEqual(mod.authenticate(db, 'bearer tok-old', makeClock(5000)), { error: 'expired_token' }); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, 0); assert.deepStrictEqual(mod.authenticate(db, 'bearer tok-old', makeClock(5000)), { error: 'invalid_token' });`),
      t('sliding expiry extends near-expired sessions', `${has('authenticate')} ${WITH_SESSIONS} ${CLOCK} addSession(1, 'tok-ana', ${DAY} + 1000); const now = 2000; const r = mod.authenticate(db, 'Bearer tok-ana', makeClock(now)); assert.equal(r.user.id, 1); assert.equal(db.prepare('SELECT expires_at FROM sessions').get().expires_at, now + ${7 * DAY});`),
    ],
    hints: ['Parse the header, then hash, then one JOIN query to get session and user together.', 'Check expiry before sliding it.', 'Delete the expired row by its session id.'],
    explanation: 'This is the full authentication path against real storage: strict header parsing, hash lookup, expiry with cleanup, and a sliding window so active users stay signed in while idle sessions die. Distinct error reasons are for logs and metrics; the HTTP layer still maps all of them to the same 401.',
    skills: ['authentication', 'tokens'],
  }),
  codeEx({
    slug: 'logout',
    title: 'Log out',
    prompt: `Export \`logout(db, header)\` for \`POST /logout\`. Same tables as before.

- No valid \`Bearer <token>\` header → return \`'missing_token'\`.
- Delete the session whose \`token_hash\` is the SHA-256 hex of the token. Return \`'ok'\` if a row was deleted, \`'not_found'\` otherwise.
- Other sessions (other devices, other users) must stay.`,
    starter: S('logout(db, header)'),
    solution: `import { createHash } from 'node:crypto';
export function logout(db, header) {
  const m = /^bearer +([A-Za-z0-9\\-._~+/]+=*)$/i.exec(typeof header === 'string' ? header.trim() : '');
  if (!m) return 'missing_token';
  const hash = createHash('sha256').update(m[1]).digest('hex');
  return db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash).changes === 1 ? 'ok' : 'not_found';
}`,
    tests: [
      t('deletes only this session', `${has('logout')} ${WITH_SESSIONS} addSession(1, 'laptop', 9e12); addSession(1, 'phone', 9e12); addSession(2, 'ben', 9e12); assert.equal(mod.logout(db, 'Bearer laptop'), 'ok'); assert.deepStrictEqual(db.prepare('SELECT token_hash FROM sessions ORDER BY id').all().map((r) => r.token_hash), [sha('phone'), sha('ben')]);`),
      t('second logout and bad headers', `${has('logout')} ${WITH_SESSIONS} addSession(1, 'laptop', 9e12); assert.equal(mod.logout(db, 'Bearer laptop'), 'ok'); assert.equal(mod.logout(db, 'Bearer laptop'), 'not_found'); assert.equal(mod.logout(db, ''), 'missing_token'); assert.equal(mod.logout(db, 'Bearer'), 'missing_token');`),
      t('scheme is case-insensitive; other schemes are rejected', `${has('logout')} ${WITH_SESSIONS} addSession(1, 'tok1', 9e12); addSession(2, 'tok2', 9e12); assert.equal(mod.logout(db, 'Basic tok1'), 'missing_token'); assert.equal(mod.logout(db, undefined), 'missing_token'); assert.equal(mod.logout(db, 'bearer tok1'), 'ok'); assert.equal(mod.logout(db, 'Bearer tok3'), 'not_found'); assert.deepStrictEqual(db.prepare('SELECT token_hash FROM sessions').all().map((r) => r.token_hash), [sha('tok2')]);`),
    ],
    hints: ['Same parse-and-hash steps as `authenticate`, then a DELETE by hash.', "Check `.changes` from the DELETE: 1 means this session existed (`'ok'`), 0 means it was already gone (`'not_found'`)."],
    explanation: 'Logging out deletes exactly one session row, found by the same hash lookup used to authenticate. Because each device has its own token, signing out on the laptop leaves the phone signed in.',
    skills: ['tokens', 'authentication'],
    reviewOf: ref(M, 'authentication', 'authenticate'),
  }),
]);

// ---------- Lesson 2: ownership ----------

const ownership = lesson('ownership', 'Ownership & Sharing', `
## Signed in is not the same as allowed

Ana is signed in. She requests \`GET /tasks/31\`, which belongs to Ben. Authentication succeeded, so what now? This is **authorization**, and the most common real-world API bug is getting it wrong: checking that a user is logged in but not that the record is theirs (often called IDOR, insecure direct object reference).

The project's rules:

| who | read | update | delete | share |
|---|---|---|---|---|
| owner | yes | yes | yes | yes |
| shared as \`editor\` | yes | yes | no | no |
| shared as \`viewer\` | yes | no | no | no |
| admin (support) | yes | no | yes | no |
| anyone else | no | no | no | no |

Shares live in a table:

\`\`\`sql
CREATE TABLE task_shares(
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('viewer','editor')),
  PRIMARY KEY(task_id, user_id)
);
\`\`\`

## 404 or 403?

If Ana cannot even **read** Ben's task, answer \`404 Not Found\`, exactly as if it did not exist. A \`403\` would confirm that task 31 exists, which leaks information (and lets someone enumerate ids). If she *can* read it but not delete it (she is a viewer), \`403 Forbidden\` is honest and helpful.

### Worked example: scope the query

\`\`\`js
function getOwnedTask(db, userId, id) {
  return db.prepare('SELECT * FROM tasks WHERE id = ? AND owner_id = ?').get(id, userId) ?? null;
}
\`\`\`

Putting \`owner_id = ?\` **in the query** means a task that is not yours is simply not found. There is no second step to forget. The same goes for writes: \`UPDATE tasks SET ... WHERE id = ? AND owner_id = ?\`.

### Common mistakes

- Loading by id only and forgetting the ownership check in one handler out of five.
- Scoping reads but not updates or deletes.
- Answering 403 for records the user cannot see, revealing that they exist.
- Trusting an \`ownerId\` sent in the request body.
`, [
  quiz({
    slug: 'quiz-404-not-403',
    prompt: 'Ana (no share) requests `GET /tasks/31`, which is Ben\'s task. Which response does this API give, and why?',
    options: [
      '404, so Ana cannot learn whether task 31 exists',
      '403, because Ana is signed in but not the owner',
      '401, because Ana needs to sign in as Ben',
      '200 with an empty body',
    ],
    answer: 0,
    hints: ['What would a 403 reveal?'],
    explanation: 'For records a user cannot see at all, "forbidden" and "missing" must look the same. A 403 would confirm the id exists, which helps attackers enumerate other users\' data.',
  }),
  outputEx({
    slug: 'output-policy-table',
    code: code`
      const POLICY = { owner: ['read', 'update', 'delete', 'share'], editor: ['read', 'update'], viewer: ['read'] };
      const can = (role, action) => (POLICY[role] ?? []).includes(action);
      console.log(can('editor', 'update'), can('editor', 'delete'), can('viewer', 'read'), can(undefined, 'read'));
    `,
    hints: ['A missing role falls back to an empty list.'],
    explanation: 'Editors may update but not delete, viewers may read, and a user with no role at all gets `[]`, which allows nothing. Defaulting to "no" is the safe choice for any policy lookup.',
  }),
  stepsEx({
    slug: 'worked-scope-update',
    title: 'Scoping an update',
    prompt: 'Goal: make `PATCH /tasks/:id` safe so that only the owner can change a task, without a separate check that someone might forget.',
    steps: [
      { text: 'Recap: the repository\'s versioned update is `UPDATE tasks SET ... WHERE id = ? AND version = ?`. It knows nothing about users. Ben sends `PATCH /tasks/5` for Ana\'s task 5 with the right version.',
        question: 'What happens with the current query?', options: ['Ben\'s change is saved', 'The update matches no row'], answer: 0 },
      { text: 'The query only checks id and version, so Ben can edit any task whose id he guesses. Add the owner to the WHERE clause: `WHERE id = ? AND version = ? AND owner_id = ?`, passing `req.user.id`.',
        question: 'Now Ben\'s update changes 0 rows. What should the handler answer?', options: ['403 Forbidden', '404 Not Found', '409 Conflict'], answer: 1 },
      { text: 'Ben cannot see task 5, so the answer is `404`, the same as for a missing task. But 0 rows now means three things: missing, not yours, or stale version. To return the right one, load first with `WHERE id = ? AND owner_id = ?` (404 if absent), then compare versions (409), then run the scoped update.',
        question: 'Should the UPDATE keep `owner_id = ?` even after the scoped load?', options: ['Yes, it costs nothing and protects against code changes later', 'No, the load already checked it'], answer: 0 },
      { text: 'Final pattern:\n\n```js\nconst task = db.prepare(\'SELECT * FROM tasks WHERE id = ? AND owner_id = ?\').get(id, userId);\nif (!task) return notFound(res);\nif (task.version !== expected) return conflict(res, task.version);\ndb.prepare(\'UPDATE tasks SET title = ?, version = version + 1 WHERE id = ? AND owner_id = ? AND version = ?\')\n  .run(title, id, userId, expected);\n```' },
    ],
    hints: ['Ownership belongs in the WHERE clause.'],
    explanation: 'Scoping every query by owner makes "not yours" behave exactly like "not found", with no separate check to forget. Keeping the scope in the UPDATE too is cheap defense in depth.',
    skills: ['authorization', 'injection-defense'],
  }),
  fnEx({
    slug: 'can-access',
    title: 'A simple policy',
    prompt: 'Export `canAccess(user, task, action)` for the solo version of the app (no sharing yet). `action` is `"read"`, `"update"`, or `"delete"`. The owner (`user.id === task.ownerId`) may do everything. A user with `role: "admin"` may `read` and `delete` any task, but not `update`. Everyone else may do nothing.',
    fn: 'canAccess',
    starter: S('canAccess(user, task, action)'),
    solution: "export function canAccess(user, task, action) {\n  if (user.id === task.ownerId) return true;\n  if (user.role === 'admin') return action === 'read' || action === 'delete';\n  return false;\n}",
    cases: [
      { args: [{ id: 1 }, { ownerId: 1 }, 'update'], expect: true },
      { args: [{ id: 2 }, { ownerId: 1 }, 'read'], expect: false },
      { args: [{ id: 9, role: 'admin' }, { ownerId: 1 }, 'read'], expect: true },
      { args: [{ id: 9, role: 'admin' }, { ownerId: 1 }, 'update'], expect: false },
      { args: [{ id: 9, role: 'admin' }, { ownerId: 1 }, 'delete'], expect: true },
      { args: [{ id: 1, role: 'admin' }, { ownerId: 1 }, 'update'], expect: true },
    ],
    hints: ['Check ownership first; it allows everything.', "An admin who is not the owner gets `true` only for `'read'` and `'delete'`; every other action, and every other user, gets `false`."],
    explanation: 'Ordering the rules from "most access" to "none" keeps the policy readable. An admin who owns a task is still its owner, which is why the ownership check comes first.',
    skills: ['authorization'],
  }),
  codeEx({
    slug: 'get-owned-task',
    title: 'Load a task scoped to its owner',
    prompt: 'Export `getOwnedTask(db, userId, id)`. Return `{ id, ownerId, title, status }` for the task with that id **only if** `owner_id` is `userId`, otherwise `null`. Do the ownership check in the SQL `WHERE` clause with placeholders.',
    starter: S('getOwnedTask(db, userId, id)'),
    solution: "export function getOwnedTask(db, userId, id) {\n  const row = db.prepare('SELECT id, owner_id, title, status FROM tasks WHERE id = ? AND owner_id = ?').get(id, userId);\n  return row ? { id: row.id, ownerId: row.owner_id, title: row.title, status: row.status } : null;\n}",
    tests: [
      t('owner gets the task', `${has('getOwnedTask')} ${WITH_SCHEMA} ${INS} ins(5, 1, 'Ana task'); assert.deepStrictEqual(mod.getOwnedTask(db, 1, 5), { id: 5, ownerId: 1, title: 'Ana task', status: 'todo' });`),
      t('others get null', `${has('getOwnedTask')} ${WITH_SCHEMA} ${INS} ins(5, 1, 'Ana task'); assert.equal(mod.getOwnedTask(db, 2, 5), null); assert.equal(mod.getOwnedTask(db, 1, 6), null);`),
      t('placeholders bind in the right order', `${has('getOwnedTask')} ${WITH_SCHEMA} ${INS} ins(1, 2, 'Ben task', { status: 'done' }); ins(2, 1, 'Ana task', { status: 'doing' }); assert.deepStrictEqual(mod.getOwnedTask(db, 2, 1), { id: 1, ownerId: 2, title: 'Ben task', status: 'done' }); assert.equal(mod.getOwnedTask(db, 1, 1), null); assert.equal(mod.getOwnedTask(db, 2, 2), null);`),
    ],
    hints: ['`WHERE id = ? AND owner_id = ?`', "Pass the arguments to `.get(...)` in the same order as the placeholders, then map `owner_id` to `ownerId` (or return `null` when no row came back)."],
    explanation: 'With the owner in the WHERE clause, a task that belongs to someone else is indistinguishable from a missing one. The handler can then answer 404 for both without any extra branch.',
    skills: ['authorization'],
  }),
  parsonsEx({
    slug: 'parsons-ownership-guard',
    title: 'Guarding a delete',
    prompt: 'Arrange the lines into a delete handler body that hides other users\' tasks and lets only the owner delete.',
    lines: [
      'const task = repo.get(id);',
      'if (!task || !canAccess(req.user, task, "read")) {',
      '  return sendError(res, 404, "not_found", "task not found");',
      '}',
      'if (!canAccess(req.user, task, "delete")) {',
      '  return sendError(res, 403, "forbidden", "you cannot delete this task");',
      '}',
      'repo.remove(id);',
      'res.status(204).end();',
    ],
    distractors: ['if (!task) return sendError(res, 403, "forbidden", "no");'],
    hints: ['Users who cannot read the task should not learn it exists.'],
    explanation: 'The first guard treats "missing" and "not readable" the same: 404. Only a user who can see the task gets the honest 403 when they lack delete rights. The write happens after both checks.',
    skills: ['authorization'],
  }),
  codeEx({
    slug: 'scoped-get-handler',
    title: 'GET /tasks/:id, scoped',
    prompt: `Export \`makeGetTaskScoped({ repo })\` returning a handler. Use \`req.user\` (\`{ id, role? }\`).

- bad id → \`400\` \`{ error: { code: 'invalid_id', message: 'id must be a positive integer' } }\`
- task missing, **or** the user is neither the owner nor an admin → \`404\` \`{ error: { code: 'not_found', message: 'task not found' } }\` (identical bodies)
- otherwise \`200\` with the task

${CONVENTION}`,
    starter: S('makeGetTaskScoped({ repo })'),
    solution: `export function makeGetTaskScoped({ repo }) {
  return (req, res) => {
    const raw = req.params.id;
    const id = typeof raw === 'string' && /^[1-9]\\d*$/.test(raw) ? Number(raw) : null;
    if (id === null) return res.status(400).json({ error: { code: 'invalid_id', message: 'id must be a positive integer' } });
    const task = repo.get(id);
    if (!task || (task.ownerId !== req.user.id && req.user.role !== 'admin')) {
      return res.status(404).json({ error: { code: 'not_found', message: 'task not found' } });
    }
    res.status(200).json(task);
  };
}`,
    tests: [
      t('owner and admin can read', `${has('makeGetTaskScoped')} ${RES} ${REPO} ${TASK} const repo = mkRepo([task({ id: 1, ownerId: 1 })]); const h = mod.makeGetTaskScoped({ repo }); const a = mkRes(); await h({ params: { id: '1' }, user: { id: 1 }, headers: {} }, a); assert.equal(a.statusCode, 200); const b = mkRes(); await h({ params: { id: '1' }, user: { id: 9, role: 'admin' }, headers: {} }, b); assert.equal(b.statusCode, 200);`),
      t('not yours looks exactly like missing', `${has('makeGetTaskScoped')} ${RES} ${REPO} ${TASK} const repo = mkRepo([task({ id: 1, ownerId: 1 })]); const h = mod.makeGetTaskScoped({ repo }); const a = mkRes(); await h({ params: { id: '1' }, user: { id: 2 }, headers: {} }, a); const b = mkRes(); await h({ params: { id: '2' }, user: { id: 2 }, headers: {} }, b); assert.equal(a.statusCode, 404); assert.deepStrictEqual(a.body, b.body); assert.deepStrictEqual(a.body, { error: { code: 'not_found', message: 'task not found' } });`),
      t('400 for bad id', `${has('makeGetTaskScoped')} ${RES} ${REPO} const repo = mkRepo(); const res = mkRes(); await mod.makeGetTaskScoped({ repo })({ params: { id: '-1' }, user: { id: 1 }, headers: {} }, res); assert.equal(res.statusCode, 400);`),
    ],
    hints: ['Combine "missing" and "not allowed to read" into one condition.', "Validate the id before calling `repo.get`; then `!task || (task.ownerId !== req.user.id && req.user.role !== 'admin')` sends the same 404 for both cases."],
    explanation: 'Merging both cases into one branch with one body guarantees that a response never reveals whether someone else\'s task exists. Comparing status and body in the test is how you would check that in a real test suite, too.',
    skills: ['authorization', 'http-semantics'],
  }),
  spotEx({
    slug: 'spot-unscoped-update',
    title: 'Ben renames Ana\'s task',
    prompt: 'Ben (user 2) sends `PATCH /tasks/5` with a new title and task 5, owned by Ana, gets renamed. Click the buggy line.',
    code: code`
      function renameTask(db, userId, id, title) {
        if (typeof title !== 'string' || !title.trim()) return 'invalid';
        const r = db.prepare('UPDATE tasks SET title = ? WHERE id = ?').run(title.trim(), id);
        return r.changes === 1 ? 'ok' : 'not_found';
      }`,
    bugLines: [3],
    hints: ['`userId` is passed in. Where is it used?'],
    explanation: 'Line 3 updates by id alone, so any signed-in user can rename any task. The query must include the owner: `WHERE id = ? AND owner_id = ?` with `userId`. Then Ben\'s update changes 0 rows and he gets `not_found`.',
    skills: ['authorization', 'debugging'],
  }),
  codeEx({
    slug: 'list-accessible',
    title: 'Tasks I can see',
    prompt: `Export \`listAccessible(db, userId)\`. Tables: \`tasks\` and \`task_shares(task_id, user_id, role)\`. Return every task the user owns or has been shared, as \`{ id, title, access }\` where \`access\` is \`'owner'\`, \`'editor'\`, or \`'viewer'\`, ordered by \`id\`. Use one parameterized query.`,
    starter: S('listAccessible(db, userId)'),
    solution: `export function listAccessible(db, userId) {
  return db.prepare(\`
    SELECT t.id, t.title, CASE WHEN t.owner_id = ? THEN 'owner' ELSE s.role END AS access
    FROM tasks t
    LEFT JOIN task_shares s ON s.task_id = t.id AND s.user_id = ?
    WHERE t.owner_id = ? OR s.user_id IS NOT NULL
    ORDER BY t.id
  \`).all(userId, userId, userId).map((r) => ({ id: r.id, title: r.title, access: r.access }));
}`,
    tests: [
      t('owned and shared tasks', `${has('listAccessible')} ${WITH_SHARES} ins(1, 1, 'Ana 1'); ins(2, 2, 'Ben 2'); ins(3, 2, 'Ben 3'); ins(4, 3, 'Cy 4'); share(2, 1, 'viewer'); share(3, 1, 'editor'); share(4, 2, 'viewer'); assert.deepStrictEqual(mod.listAccessible(db, 1), [{ id: 1, title: 'Ana 1', access: 'owner' }, { id: 2, title: 'Ben 2', access: 'viewer' }, { id: 3, title: 'Ben 3', access: 'editor' }]);`),
      t('nothing shared', `${has('listAccessible')} ${WITH_SHARES} ins(1, 1, 'Ana 1'); share(1, 2, 'viewer'); assert.deepStrictEqual(mod.listAccessible(db, 3), []); assert.deepStrictEqual(mod.listAccessible(db, 2), [{ id: 1, title: 'Ana 1', access: 'viewer' }]);`),
      t('each task once; other users shares do not leak', `${has('listAccessible')} ${WITH_SHARES} ins(1, 1, 'A'); ins(2, 2, 'B'); share(1, 2, 'editor'); share(1, 3, 'viewer'); share(2, 3, 'editor'); assert.deepStrictEqual(mod.listAccessible(db, 1), [{ id: 1, title: 'A', access: 'owner' }]); assert.deepStrictEqual(mod.listAccessible(db, 3), [{ id: 1, title: 'A', access: 'viewer' }, { id: 2, title: 'B', access: 'editor' }]);`),
    ],
    hints: ['LEFT JOIN the shares for this user only (put the user condition in the ON clause).', 'A CASE expression chooses between owner and the share role.'],
    explanation: 'Filtering the join by `s.user_id = ?` in the ON clause keeps unshared tasks as rows with `NULL` share columns, so the WHERE clause can keep owned tasks and shared ones together. The CASE turns ownership into the same `access` vocabulary the policy uses.',
    skills: ['sql-joins', 'authorization'],
  }),
  fnEx({
    slug: 'visible-task-ids',
    title: 'Filter what a user can see',
    prompt: 'The offline sync job has all tasks in memory. Export `visibleTaskIds(user, tasks, shares)`. `tasks` have `id` and `ownerId`; `shares` are `{ taskId, userId, role }`. Return the ids (ascending) of tasks the user may read: tasks they own, tasks shared with them in any role, or every task if `user.role === "admin"`.',
    fn: 'visibleTaskIds',
    starter: S('visibleTaskIds(user, tasks, shares)'),
    solution: "export function visibleTaskIds(user, tasks, shares) {\n  const shared = new Set(shares.filter((s) => s.userId === user.id).map((s) => s.taskId));\n  return tasks\n    .filter((t) => user.role === 'admin' || t.ownerId === user.id || shared.has(t.id))\n    .map((t) => t.id)\n    .sort((a, b) => a - b);\n}",
    cases: [
      { args: [{ id: 1 }, [{ id: 3, ownerId: 1 }, { id: 1, ownerId: 2 }, { id: 2, ownerId: 2 }], [{ taskId: 2, userId: 1, role: 'viewer' }, { taskId: 1, userId: 3, role: 'editor' }]], expect: [2, 3] },
      { args: [{ id: 9, role: 'admin' }, [{ id: 2, ownerId: 1 }, { id: 1, ownerId: 2 }], []], expect: [1, 2] },
      { args: [{ id: 5 }, [{ id: 1, ownerId: 1 }], [{ taskId: 1, userId: 4, role: 'viewer' }]], expect: [] },
    ],
    hints: ['Build a Set of task ids shared with this user first.', "One `filter` over the tasks (admin, owner, or in the shared Set), then map to ids and sort numerically with `(a, b) => a - b`."],
    explanation: 'This is the read rule from the policy, applied to a whole collection: owners, anyone with a share, and admins can read. A Set makes each share lookup constant time, which matters when syncing thousands of tasks.',
    skills: ['authorization', 'data-transformation'],
  }),
  fillEx({
    slug: 'fill-scoped-sql',
    title: 'Scope the delete',
    prompt: 'Complete the query and its parameters so only the owner can delete the task.',
    template: "db.prepare('DELETE FROM tasks WHERE id = ? ___ owner_id = ___')\n  .run(id, ___);",
    blanks: [['AND', 'and'], ['?'], ['req.user.id', 'userId']],
    hints: ['Both conditions must hold. The owner comes from authentication.'],
    explanation: '`AND owner_id = ?` with the authenticated user\'s id means a delete aimed at someone else\'s task matches no row. The value is bound with a placeholder like every other value.',
    skills: ['authorization', 'injection-defense'],
  }),
  fnEx({
    slug: 'authorize',
    title: 'Challenge: the sharing policy',
    difficulty: 3,
    prompt: `Export \`authorize(user, task, shares, action)\`. \`user\` is \`{ id, role? }\`, \`task\` has \`ownerId\`, \`shares\` is an array of \`{ userId, role: 'viewer' | 'editor' }\` for this task, and \`action\` is \`'read' | 'update' | 'delete' | 'share'\`.

Permissions: owner → all four; editor → read, update; viewer → read; \`user.role === 'admin'\` → read, delete. A user may hold several (an admin who is also an editor gets both sets).

Return \`{ allowed: true }\` when permitted. When not permitted, return \`{ allowed: false, status: 404 }\` if the user cannot even \`read\` the task, otherwise \`{ allowed: false, status: 403 }\`.`,
    fn: 'authorize',
    starter: S('authorize(user, task, shares, action)'),
    solution: `const GRANTS = { owner: ['read', 'update', 'delete', 'share'], editor: ['read', 'update'], viewer: ['read'], admin: ['read', 'delete'] };
export function authorize(user, task, shares, action) {
  const roles = [];
  if (task.ownerId === user.id) roles.push('owner');
  const share = shares.find((s) => s.userId === user.id);
  if (share) roles.push(share.role);
  if (user.role === 'admin') roles.push('admin');
  const perms = new Set(roles.flatMap((r) => GRANTS[r] ?? []));
  if (perms.has(action)) return { allowed: true };
  return { allowed: false, status: perms.has('read') ? 403 : 404 };
}`,
    cases: [
      { args: [{ id: 1 }, { ownerId: 1 }, [], 'share'], expect: { allowed: true } },
      { args: [{ id: 2 }, { ownerId: 1 }, [{ userId: 2, role: 'editor' }], 'update'], expect: { allowed: true } },
      { args: [{ id: 2 }, { ownerId: 1 }, [{ userId: 2, role: 'editor' }], 'delete'], expect: { allowed: false, status: 403 } },
      { args: [{ id: 3 }, { ownerId: 1 }, [{ userId: 3, role: 'viewer' }], 'update'], expect: { allowed: false, status: 403 } },
      { args: [{ id: 4 }, { ownerId: 1 }, [{ userId: 2, role: 'editor' }], 'read'], expect: { allowed: false, status: 404 } },
      { args: [{ id: 4 }, { ownerId: 1 }, [], 'delete'], expect: { allowed: false, status: 404 } },
      { args: [{ id: 9, role: 'admin' }, { ownerId: 1 }, [], 'delete'], expect: { allowed: true } },
      { args: [{ id: 9, role: 'admin' }, { ownerId: 1 }, [], 'update'], expect: { allowed: false, status: 403 } },
      { args: [{ id: 9, role: 'admin' }, { ownerId: 1 }, [{ userId: 9, role: 'editor' }], 'update'], expect: { allowed: true } },
    ],
    hints: ['First collect every role the user holds for this task.', 'Union the permissions of those roles.', 'Decide 403 vs 404 by whether `read` is in the union.'],
    explanation: 'Computing the user\'s full permission set first makes every decision a simple membership test and handles overlapping roles naturally. The 403-versus-404 rule then falls out of one question: can this user see the task at all? Users who cannot are told it does not exist.',
    skills: ['authorization'],
  }),
  codeEx({
    slug: 'share-handler',
    title: 'POST /tasks/:id/shares',
    prompt: `Export \`makeShareTask({ repo, users, shares })\` returning a handler. \`req.body\` is \`{ email, role }\`.

- \`repo.get(id)\` (id from \`req.params.id\`, a positive integer string) → task or \`null\`.
- Task missing, or the user is not owner and has no share → \`404\` \`not_found\`. A user with a share who is not the owner → \`403\` \`forbidden\` (only owners may share).
- \`role\` not \`'viewer'\` or \`'editor'\` → \`400\` \`validation_failed\`.
- \`users.findByEmail(email)\` → user or \`null\`; \`null\` → \`404\` \`user_not_found\`. Sharing with yourself → \`400\` \`validation_failed\`.
- Otherwise \`shares.set(taskId, userId, role)\` and respond \`200\` \`{ taskId, userId, role }\`.

\`shares.list(taskId)\` returns \`[{ userId, role }]\`. All errors use \`{ error: { code, message } }\`; messages are up to you. Run the checks in the order listed.

${CONVENTION}`,
    starter: S('makeShareTask({ repo, users, shares })'),
    solution: `export function makeShareTask({ repo, users, shares }) {
  const fail = (res, status, code, message) => res.status(status).json({ error: { code, message } });
  return (req, res) => {
    const raw = req.params.id;
    const id = typeof raw === 'string' && /^[1-9]\\d*$/.test(raw) ? Number(raw) : null;
    const task = id === null ? null : repo.get(id);
    const isOwner = task !== null && task.ownerId === req.user.id;
    const hasShare = task !== null && shares.list(id).some((s) => s.userId === req.user.id);
    if (!task || (!isOwner && !hasShare)) return fail(res, 404, 'not_found', 'task not found');
    if (!isOwner) return fail(res, 403, 'forbidden', 'only the owner can share');
    const { email, role } = req.body ?? {};
    if (role !== 'viewer' && role !== 'editor') return fail(res, 400, 'validation_failed', 'role must be viewer or editor');
    const target = users.findByEmail(email);
    if (!target) return fail(res, 404, 'user_not_found', 'no user with that email');
    if (target.id === req.user.id) return fail(res, 400, 'validation_failed', 'you already own this task');
    shares.set(id, target.id, role);
    res.status(200).json({ taskId: id, userId: target.id, role });
  };
}`,
    tests: [
      t('owner shares', `${has('makeShareTask')} ${RES} ${REPO} ${TASK} const repo = mkRepo([task({ id: 1, ownerId: 1 })]); const list = []; const shares = { list: () => list.filter(() => true), set: (t, u, r) => list.push({ taskId: t, userId: u, role: r }) }; const users = { findByEmail: (e) => ({ 'ben@x.com': { id: 2 }, 'ana@x.com': { id: 1 } })[e] ?? null }; const res = mkRes(); await mod.makeShareTask({ repo, users, shares })({ params: { id: '1' }, user: { id: 1 }, body: { email: 'ben@x.com', role: 'editor' }, headers: {} }, res); assert.equal(res.statusCode, 200); assert.deepStrictEqual(res.body, { taskId: 1, userId: 2, role: 'editor' }); assert.deepStrictEqual(list, [{ taskId: 1, userId: 2, role: 'editor' }]);`),
      t('404 for strangers, 403 for shared non-owners', `${has('makeShareTask')} ${RES} ${REPO} ${TASK} const repo = mkRepo([task({ id: 1, ownerId: 1 })]); const shares = { list: () => [{ userId: 2, role: 'editor' }], set: () => { throw new Error('should not write'); } }; const users = { findByEmail: () => ({ id: 3 }) }; const h = mod.makeShareTask({ repo, users, shares }); const a = mkRes(); await h({ params: { id: '1' }, user: { id: 3 }, body: { email: 'x', role: 'viewer' }, headers: {} }, a); assert.equal(a.statusCode, 404); assert.equal(a.body.error.code, 'not_found'); const b = mkRes(); await h({ params: { id: '1' }, user: { id: 2 }, body: { email: 'x', role: 'viewer' }, headers: {} }, b); assert.equal(b.statusCode, 403); assert.equal(b.body.error.code, 'forbidden'); const c = mkRes(); await h({ params: { id: '7' }, user: { id: 1 }, body: {}, headers: {} }, c); assert.equal(c.statusCode, 404);`),
      t('validation and unknown user', `${has('makeShareTask')} ${RES} ${REPO} ${TASK} const repo = mkRepo([task({ id: 1, ownerId: 1 })]); const shares = { list: () => [], set: () => { throw new Error('should not write'); } }; const users = { findByEmail: (e) => (e === 'ana@x.com' ? { id: 1 } : null) }; const h = mod.makeShareTask({ repo, users, shares }); const a = mkRes(); await h({ params: { id: '1' }, user: { id: 1 }, body: { email: 'ben@x.com', role: 'owner' }, headers: {} }, a); assert.equal(a.statusCode, 400); const b = mkRes(); await h({ params: { id: '1' }, user: { id: 1 }, body: { email: 'zed@x.com', role: 'viewer' }, headers: {} }, b); assert.equal(b.statusCode, 404); assert.equal(b.body.error.code, 'user_not_found'); const c = mkRes(); await h({ params: { id: '1' }, user: { id: 1 }, body: { email: 'ana@x.com', role: 'viewer' }, headers: {} }, c); assert.equal(c.statusCode, 400);`),
    ],
    hints: ['Work out `isOwner` and `hasShare` first; they decide 404 vs 403.', 'Validate the body only after the access checks.'],
    explanation: 'The same read-versus-act distinction as the policy challenge, now inside a handler: strangers get 404, collaborators who lack the right get 403. Checking access before validating the body avoids telling a stranger anything about what a valid share request looks like for this task.',
    skills: ['authorization', 'http-semantics'],
    reviewOf: ref(M, 'ownership', 'authorize'),
  }),
]);

export default module_(M, 'Auth & Ownership', [authentication, ownership]);
