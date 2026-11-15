import { createHash, createHmac } from 'node:crypto';
import { lesson, module_, codeEx, fnEx, quiz, outputEx, writtenEx, code } from '../_lib.mjs';
import { t, rubric, ref, DB, USABLE, schema, S } from './_cc.mjs';

const M = 'api-platform';

const sha = (s) => createHash('sha256').update(s).digest('hex');
const sign = (secret, ts, body) => `t=${ts},v1=${createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex')}`;

const KEY_SQL =
  "CREATE TABLE api_keys(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, env TEXT NOT NULL CHECK(env IN ('live','test')), prefix TEXT NOT NULL UNIQUE, secret_hash TEXT NOT NULL, scopes TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER, revoked_at INTEGER, last_used_at INTEGER); " +
  'CREATE TABLE api_requests(id INTEGER PRIMARY KEY AUTOINCREMENT, key_id TEXT NOT NULL REFERENCES api_keys(id), at INTEGER NOT NULL, status INTEGER NOT NULL);';
const WH_SQL =
  "CREATE TABLE subscriptions(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, url TEXT NOT NULL, events TEXT NOT NULL, secret TEXT NOT NULL, version TEXT NOT NULL DEFAULT 'v2' CHECK(version IN ('v1','v2')), active INTEGER NOT NULL DEFAULT 1); " +
  'CREATE TABLE events(id TEXT PRIMARY KEY, type TEXT NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL); ' +
  "CREATE TABLE deliveries(id INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT NOT NULL REFERENCES events(id), subscription_id TEXT NOT NULL REFERENCES subscriptions(id), status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','delivered','dead')), attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at INTEGER NOT NULL, last_status INTEGER, UNIQUE(event_id, subscription_id)); " +
  'CREATE TABLE delivery_attempts(id INTEGER PRIMARY KEY AUTOINCREMENT, delivery_id INTEGER NOT NULL REFERENCES deliveries(id), at INTEGER NOT NULL, status INTEGER);';

const KEY_DOC = code`
  \`\`\`sql
  CREATE TABLE api_keys(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL,
    env TEXT NOT NULL CHECK(env IN ('live','test')),
    prefix TEXT NOT NULL UNIQUE,              -- public, indexed, shown in the dashboard
    secret_hash TEXT NOT NULL,                -- sha256 hex of the secret part
    scopes TEXT NOT NULL,                     -- JSON array, e.g. ["orders:read"]
    created_at INTEGER NOT NULL, expires_at INTEGER, revoked_at INTEGER, last_used_at INTEGER);
  CREATE TABLE api_requests(id INTEGER PRIMARY KEY AUTOINCREMENT,
    key_id TEXT NOT NULL REFERENCES api_keys(id), at INTEGER NOT NULL, status INTEGER NOT NULL);
  \`\`\`

  A key looks like \`bf_<env>_<prefix>_<secret>\`: env is \`live\` or \`test\`, prefix is 8 characters \`[a-z0-9]\`, secret is at least 24 characters \`[A-Za-z0-9]\`.
`;
const WH_DOC = code`
  \`\`\`sql
  CREATE TABLE subscriptions(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, url TEXT NOT NULL,
    events TEXT NOT NULL,                     -- JSON array of patterns: "order.created", "order.*", "*"
    secret TEXT NOT NULL,                     -- signing secret (encrypted at rest in production)
    version TEXT NOT NULL DEFAULT 'v2' CHECK(version IN ('v1','v2')),
    active INTEGER NOT NULL DEFAULT 1);
  CREATE TABLE events(id TEXT PRIMARY KEY, type TEXT NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL);
  CREATE TABLE deliveries(id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id TEXT NOT NULL REFERENCES events(id),
    subscription_id TEXT NOT NULL REFERENCES subscriptions(id),
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','delivered','dead')),
    attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at INTEGER NOT NULL, last_status INTEGER,
    UNIQUE(event_id, subscription_id));
  CREATE TABLE delivery_attempts(id INTEGER PRIMARY KEY AUTOINCREMENT,
    delivery_id INTEGER NOT NULL REFERENCES deliveries(id), at INTEGER NOT NULL, status INTEGER);
  \`\`\`
`;

const SEC1 = 'abcdefghijklmnopqrstuvwx1234';
const SEC2 = 'ZYXWVUTSRQPONMLKJIHGFEDCBA00';
const SEC3 = 'revokedrevokedrevokedrevoked';
const KEY1 = `bf_live_a1b2c3d4_${SEC1}`;
const KEY2 = `bf_test_zz99yy88_${SEC2}`;
const KEY3 = `bf_live_r3v0k3d0_${SEC3}`;
const KEY_SEED =
  "const seedKey = db.prepare('INSERT INTO api_keys(id, owner_id, env, prefix, secret_hash, scopes, created_at, expires_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'); " +
  `seedKey.run('k1', 'acme', 'live', 'a1b2c3d4', '${sha(SEC1)}', '["orders:read"]', 0, null, null); ` +
  `seedKey.run('k2', 'acme', 'test', 'zz99yy88', '${sha(SEC2)}', '["*"]', 0, 1000, null); ` +
  `seedKey.run('k3', 'globex', 'live', 'r3v0k3d0', '${sha(SEC3)}', '["orders:read"]', 0, null, 50);`;
const KY = `${DB} ${schema(KEY_SQL)} ${KEY_SEED}`;
const KEY_SEED_DOC =
  `The tests create this schema and seed keys: \`k1\` (owner acme, live, prefix \`a1b2c3d4\`, scopes \`["orders:read"]\`, full key \`${KEY1}\`), \`k2\` (acme, test, prefix \`zz99yy88\`, scopes \`["*"]\`, expires at 1000, full key \`${KEY2}\`) and \`k3\` (globex, live, prefix \`r3v0k3d0\`, **revoked** at 50, full key \`${KEY3}\`).`;

const WH_SEED =
  "const seedSub = db.prepare('INSERT INTO subscriptions(id, owner_id, url, events, secret, version, active) VALUES (?, ?, ?, ?, ?, ?, ?)'); " +
  "seedSub.run('s1', 'acme', 'https://acme.test/hook', '[\"order.*\"]', 'whsec_acme', 'v2', 1); " +
  "seedSub.run('s2', 'globex', 'https://globex.test/wh', '[\"order.created\",\"customer.updated\"]', 'whsec_globex', 'v1', 1); " +
  "seedSub.run('s3', 'acme', 'https://acme.test/all', '[\"*\"]', 'whsec_all', 'v2', 0);";
const WH = `${DB} ${schema(WH_SQL)} ${WH_SEED}`;
const WH_SEED_DOC =
  'The tests create this schema and seed subscriptions: `s1` (acme, `https://acme.test/hook`, events `["order.*"]`, secret `whsec_acme`, v2, active), `s2` (globex, `https://globex.test/wh`, `["order.created","customer.updated"]`, secret `whsec_globex`, v1, active) and `s3` (acme, `["*"]`, **inactive**).';

const MATCH_FN = code`
  const matches = (pattern, type) => pattern === '*' || pattern === type || (pattern.endsWith('.*') && type.startsWith(pattern.slice(0, -1)));
`;
const SIGN_FN = code`
  import { createHmac } from 'node:crypto';
  const signWebhook = (secret, timestamp, body) => 't=' + timestamp + ',v1=' + createHmac('sha256', secret).update(timestamp + '.' + body).digest('hex');
`;
const V1_DOC = code`
  - \`v2\` (current): \`{ id, type, data }\` exactly as stored.
  - \`v1\` (legacy, order events only): \`{ id, event: type, order_id: data.orderId, amount: (data.amountCents / 100).toFixed(2), currency: data.currency, customer_email: data.customer.email }\`.
`;

const ORDER_PAYLOAD = { orderId: 'o_42', amountCents: 1999, currency: 'EUR', customer: { id: 'c_7', email: 'ana@x.io' } };

// ---------- Lesson 1 ----------

const keys = lesson(
  'api-keys-limits',
  'API keys and per-key rate limits',
  `
## What you already know

- **Web Security & Auth Fundamentals**: *Hashes and Digests* ("sha256Hex") and *HMAC, Salts, and Safe Comparison* ("constantTimeEqual"). API keys are stored like password-reset tokens: hashed, compared in constant time.
- **System Design Case Studies**: "A token bucket per key" and "Seconds until the next token" in the rate-limiter case study. Here the bucket is restated and attached to API keys and plans.
- **API Design & Data Contracts**: "Rate-limit headers" and "Compute Retry-After".
- **Multi-tenant tracker module** (this course): scoping by owner, plans and quotas.

## The system

Your CRUD product opens a **public API** and **webhooks** so customers can integrate: they create API keys in a dashboard, call \`/v1/orders\`, and receive events when orders change.

**Functional:** create, list, rotate and revoke keys; scopes per key; per-key rate limits by plan; usage reports; webhook subscriptions with a delivery log, retries and a dead-letter queue; versioned payloads.
**Non-functional:** a leaked database must not leak working keys; one customer's script must not starve others; webhook delivery must survive receivers being down for hours.

### Anatomy of an API key

\`bf_live_a1b2c3d4_<secret>\`: the **prefix** is public and unique, so the server looks the key up by an indexed column, the dashboard can show "key a1b2c3d4", and secret scanners can recognize leaked keys in public repos. The **secret** is long and random; only its SHA-256 hash is stored. A fast hash is fine (unlike passwords) because a 24+ character random secret cannot be brute-forced.

> These exercises run **real SQLite** (\`node:sqlite\`, in memory). The schema:

${KEY_DOC}

### Worked example: authenticate a key

\`\`\`js
import { createHash, timingSafeEqual } from 'node:crypto';
const m = /^bf_(live|test)_([a-z0-9]{8})_([A-Za-z0-9]{24,})$/.exec(key);
if (!m) return null;
const row = db.prepare('SELECT id, secret_hash FROM api_keys WHERE prefix = ?').get(m[2]);
if (!row) return null;
const presented = Buffer.from(createHash('sha256').update(m[3]).digest('hex'), 'hex');
const stored = Buffer.from(row.secret_hash, 'hex');
return timingSafeEqual(presented, stored) ? row.id : null;
\`\`\`

Line by line: the format check rejects junk before touching the database. The prefix finds at most one candidate row through its UNIQUE index. Hashing the presented secret and comparing with \`timingSafeEqual\` means the response time does not reveal how many leading characters matched. Both buffers are 32 bytes, as \`timingSafeEqual\` requires.

### Common mistakes

- Storing raw keys (or "encrypting" them with a key that sits next to the database).
- Looking keys up by \`WHERE secret = ?\`: it forces storing the secret, and comparison timing leaks.
- Rate limiting by IP address for an authenticated API (many customers share NATs; one customer uses many IPs).
- No way to rotate a key without downtime.
`,
  [
    quiz({
      slug: 'quiz-hash-keys',
      prompt: 'Why is a plain SHA-256 hash acceptable for API key secrets when passwords need a slow hash like bcrypt or scrypt?',
      options: [
        'API secrets are long random strings, so brute-forcing the hash is infeasible; passwords are short and guessable, so the hash must be slow',
        'SHA-256 is slower than bcrypt',
        'API keys never leak',
        'Passwords are longer than API keys',
      ],
      answer: 0,
      hints: ['What does an attacker do with a stolen hash?'],
      skills: ['tokens'],
      explanation:
        'With a stolen password hash, an attacker tries likely passwords; slowness limits how many guesses per second. A 24-character random secret has far too many possibilities to guess at any speed, and a fast hash keeps every API request cheap to authenticate.',
    }),
    quiz({
      slug: 'quiz-key-prefix',
      prompt: 'What does the public prefix in `bf_live_a1b2c3d4_<secret>` buy you?',
      options: [
        'An indexed lookup without storing the secret, a safe way to show and log which key was used, and a pattern secret scanners can detect',
        'It makes the key shorter',
        'It replaces the need for hashing the secret',
        'It encrypts the secret',
      ],
      answer: 0,
      hints: ['How would you find the row if you only store hashes?'],
      skills: ['tokens', 'system-design'],
      explanation:
        'Without a prefix you would need to hash and look up by the hash (fine) but could not show users which key is which, or recognize your keys in leaked code. The env tag (live/test) also stops test keys from touching production data.',
    }),
    quiz({
      slug: 'quiz-bucket-memory',
      prompt: 'The API has 20,000 active keys. Each token bucket stores two numbers (tokens and last refill time), about 64 bytes with overhead. Roughly how much memory do all buckets need?',
      options: ['About 1.3 MB', 'About 13 KB', 'About 130 MB', 'About 1.3 GB'],
      answer: 0,
      hints: ['20,000 x 64 bytes.'],
      skills: ['capacity-estimation', 'rate-limiting'],
      explanation:
        '20,000 x 64 bytes is about 1.3 MB: trivial for one process. The hard part is not memory but sharing: with 10 API servers, each keeping its own buckets lets a key make 10 times its limit. That is the distributed-counter problem from the rate-limiter case study (a shared store, or splitting the limit per node).',
    }),
    outputEx({
      slug: 'output-token-bucket',
      code: code`
        let tokens = 3;
        let last = 0;
        const capacity = 3;
        const perSec = 1;
        for (const t of [0, 0, 0, 0, 1500, 1600, 4000]) {
          tokens = Math.min(capacity, tokens + ((t - last) / 1000) * perSec);
          last = t;
          const ok = tokens >= 1;
          if (ok) tokens -= 1;
          console.log(t, ok ? 'allow' : 'deny', tokens.toFixed(1));
        }
      `,
      hints: ['The bucket starts full with 3 tokens.', 'It refills 1 token per second, capped at 3.'],
      skills: ['rate-limiting'],
      explanation:
        'Three requests at t=0 drain the bucket; the fourth is denied. By 1500 ms it has refilled 1.5 tokens, so one request passes (0.5 left); at 1600 only 0.6 is available and the request is denied. By 4000 it would hold 3.0 (capped), so the last request passes leaving 2.0.',
    }),
    fnEx({
      slug: 'parse-key',
      title: 'Parse an API key',
      prompt: code`
        Export \`parseKey(key)\`: if \`key\` is a string matching \`bf_<env>_<prefix>_<secret>\` (env \`live\` or \`test\`; prefix exactly 8 chars of \`[a-z0-9]\`; secret 24 or more chars of \`[A-Za-z0-9]\`), return \`{ env, prefix, secret }\`; otherwise \`null\`.
      `,
      fn: 'parseKey',
      cases: [
        { args: [KEY1], expect: { env: 'live', prefix: 'a1b2c3d4', secret: SEC1 } },
        { args: [KEY2], expect: { env: 'test', prefix: 'zz99yy88', secret: SEC2 } },
        { args: [`bf_prod_a1b2c3d4_${SEC1}`], expect: null },
        { args: [`bf_live_A1B2C3D4_${SEC1}`], expect: null },
        { args: ['bf_live_a1b2c3d4_short'], expect: null },
        { args: [`bf_live_a1b2c3d4_${SEC1} `], expect: null },
        { args: [`Bearer ${KEY1}`], expect: null },
        { args: [null], expect: null },
      ],
      starter: S('parseKey(key)'),
      solution: code`
        const KEY = /^bf_(live|test)_([a-z0-9]{8})_([A-Za-z0-9]{24,})$/;
        export function parseKey(key) {
          if (typeof key !== 'string') return null;
          const m = KEY.exec(key);
          return m ? { env: m[1], prefix: m[2], secret: m[3] } : null;
        }
      `,
      hints: ['One anchored regex with three capture groups.', 'Check the type before running the regex.'],
      skills: ['regex-basics', 'crud-validation'],
      explanation:
        'Strict parsing rejects garbage cheaply, before any database work, and the anchors stop "Bearer <key>" or trailing whitespace from sneaking through as different strings that might be logged or matched inconsistently. The header parsing (stripping "Bearer ") belongs in the HTTP layer.',
    }),
    codeEx({
      slug: 'create-api-key',
      title: 'Issue an API key',
      prompt:
        'The tests create the schema above (no seed rows).\n\n' +
        "Export `createApiKey(db, { id, ownerId, env, prefix, secret, scopes, now, ttlMs = null })` (`prefix` and `secret` are injected random strings): build the full key `bf_<env>_<prefix>_<secret>`; throw `Error('invalid key material')` if it does not match the key format; insert the row with `secret_hash` = SHA-256 hex of the **secret part**, `scopes` as JSON, `created_at = now`, `expires_at = now + ttlMs` or `null`. Return the full key (shown to the user once, never stored).",
      starter: S('createApiKey(db, { id, ownerId, env, prefix, secret, scopes, now, ttlMs = null })'),
      solution: code`
        import { createHash } from 'node:crypto';
        const KEY = /^bf_(live|test)_([a-z0-9]{8})_([A-Za-z0-9]{24,})$/;
        export function createApiKey(db, { id, ownerId, env, prefix, secret, scopes, now, ttlMs = null }) {
          const key = 'bf_' + env + '_' + prefix + '_' + secret;
          if (!KEY.test(key)) throw new Error('invalid key material');
          db.prepare('INSERT INTO api_keys(id, owner_id, env, prefix, secret_hash, scopes, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
            id,
            ownerId,
            env,
            prefix,
            createHash('sha256').update(secret).digest('hex'),
            JSON.stringify(scopes),
            now,
            ttlMs === null ? null : now + ttlMs,
          );
          return key;
        }
      `,
      tests: [
        t('stores the hash, returns the key once', `${DB} ${schema(KEY_SQL)} const { createHash } = await import('node:crypto'); assert.equal(typeof mod.createApiKey, 'function', 'export createApiKey'); const key = mod.createApiKey(db, { id: 'k1', ownerId: 'acme', env: 'live', prefix: 'a1b2c3d4', secret: '${SEC1}', scopes: ['orders:read'], now: 100 }); assert.equal(key, '${KEY1}'); assert.deepStrictEqual(plain(db.prepare('SELECT owner_id, env, prefix, secret_hash, scopes, created_at, expires_at, revoked_at FROM api_keys').get()), { owner_id: 'acme', env: 'live', prefix: 'a1b2c3d4', secret_hash: createHash('sha256').update('${SEC1}').digest('hex'), scopes: '["orders:read"]', created_at: 100, expires_at: null, revoked_at: null }); assert.ok(!JSON.stringify(plain(db.prepare('SELECT * FROM api_keys').all())).includes('${SEC1}'), 'secret must not be stored'); mod.createApiKey(db, { id: 'k2', ownerId: 'acme', env: 'test', prefix: 'zz99yy88', secret: '${SEC2}', scopes: ['*'], now: 100, ttlMs: 50 }); assert.equal(db.prepare("SELECT expires_at FROM api_keys WHERE id = 'k2'").get().expires_at, 150);`),
        t('rejects bad material and duplicate prefixes', `${DB} ${schema(KEY_SQL)} assert.throws(() => mod.createApiKey(db, { id: 'x', ownerId: 'a', env: 'prod', prefix: 'a1b2c3d4', secret: '${SEC1}', scopes: [], now: 1 }), /invalid key material/); assert.throws(() => mod.createApiKey(db, { id: 'x', ownerId: 'a', env: 'live', prefix: 'a1b2', secret: '${SEC1}', scopes: [], now: 1 }), /invalid key material/); assert.throws(() => mod.createApiKey(db, { id: 'x', ownerId: 'a', env: 'live', prefix: 'a1b2c3d4', secret: 'tooshort', scopes: [], now: 1 }), /invalid key material/); mod.createApiKey(db, { id: 'k1', ownerId: 'a', env: 'live', prefix: 'a1b2c3d4', secret: '${SEC1}', scopes: [], now: 1 }); assert.throws(() => mod.createApiKey(db, { id: 'k2', ownerId: 'a', env: 'live', prefix: 'a1b2c3d4', secret: '${SEC2}', scopes: [], now: 1 }), /UNIQUE/); assert.equal(count('api_keys'), 1);`),
        t("scopes are JSON, a ttl of 0 expires at now, and a duplicate id is refused", `${DB} ${schema(KEY_SQL)} const key = mod.createApiKey(db, { id: 'k7', ownerId: 'o', env: 'test', prefix: '0000aaaa', secret: 'S'.repeat(30), scopes: ['orders:read', 'orders:write'], now: 5, ttlMs: 0 }); assert.equal(key, 'bf_test_0000aaaa_' + 'S'.repeat(30)); assert.deepStrictEqual(plain(db.prepare("SELECT env, scopes, created_at, expires_at, last_used_at FROM api_keys WHERE id = 'k7'").get()), { env: 'test', scopes: JSON.stringify(['orders:read', 'orders:write']), created_at: 5, expires_at: 5, last_used_at: null }); assert.throws(() => mod.createApiKey(db, { id: 'k8', ownerId: 'o', env: 'live', prefix: '0000aaab', secret: 'short-secret!', scopes: [], now: 1 }), /invalid key material/); assert.throws(() => mod.createApiKey(db, { id: 'k7', ownerId: 'o', env: 'live', prefix: '0000aaac', secret: 'T'.repeat(24), scopes: [], now: 1 }), /UNIQUE|PRIMARY/); assert.equal(count('api_keys'), 1);`),
      ],
      hints: ['Validate the assembled key with the parseKey regex.', "Hash only the secret part: createHash('sha256').update(secret).digest('hex')."],
      skills: ['tokens', 'crud-validation'],
      explanation:
        'The full key exists only in the response that creates it; the database holds a hash. If a customer loses the key, they rotate it, because nobody, including support, can read it back. The UNIQUE prefix makes lookups unambiguous; a real issuer retries with a fresh random prefix on the rare collision.',
    }),
    codeEx({
      slug: 'authenticate-key',
      title: 'Authenticate a request key',
      prompt:
        KEY_SEED_DOC +
        "\n\nExport `authenticate(db, key, now)`: parse the key (format above), look the row up **by prefix**, compare the SHA-256 of the presented secret with `secret_hash` using `crypto.timingSafeEqual`, and reject revoked keys (`revoked_at` not null) and expired keys (`expires_at <= now`). Also require the key's env to match the row. On success set `last_used_at = now` and return `{ keyId, ownerId, scopes }` (scopes parsed); otherwise return `null`.",
      starter: S('authenticate(db, key, now)'),
      solution: code`
        import { createHash, timingSafeEqual } from 'node:crypto';
        const KEY = /^bf_(live|test)_([a-z0-9]{8})_([A-Za-z0-9]{24,})$/;
        export function authenticate(db, key, now) {
          const m = typeof key === 'string' ? KEY.exec(key) : null;
          if (!m) return null;
          const row = db.prepare('SELECT id, owner_id, env, secret_hash, scopes, expires_at, revoked_at FROM api_keys WHERE prefix = ?').get(m[2]);
          if (!row || row.env !== m[1]) return null;
          const presented = createHash('sha256').update(m[3]).digest();
          const stored = Buffer.from(row.secret_hash, 'hex');
          if (stored.length !== presented.length || !timingSafeEqual(presented, stored)) return null;
          if (row.revoked_at !== null) return null;
          if (row.expires_at !== null && row.expires_at <= now) return null;
          db.prepare('UPDATE api_keys SET last_used_at = ? WHERE id = ?').run(now, row.id);
          return { keyId: row.id, ownerId: row.owner_id, scopes: JSON.parse(row.scopes) };
        }
      `,
      tests: [
        t('valid keys', `${KY} assert.equal(typeof mod.authenticate, 'function', 'export authenticate'); assert.deepStrictEqual(plain(mod.authenticate(db, '${KEY1}', 500)), { keyId: 'k1', ownerId: 'acme', scopes: ['orders:read'] }); assert.equal(db.prepare("SELECT last_used_at FROM api_keys WHERE id = 'k1'").get().last_used_at, 500); assert.deepStrictEqual(plain(mod.authenticate(db, '${KEY2}', 999)), { keyId: 'k2', ownerId: 'acme', scopes: ['*'] });`),
        t('rejections', `${KY} assert.equal(mod.authenticate(db, '${KEY2}', 1000), null, 'expired'); assert.equal(mod.authenticate(db, '${KEY3}', 1), null, 'revoked'); assert.equal(mod.authenticate(db, 'bf_live_a1b2c3d4_${SEC2}', 1), null, 'wrong secret'); assert.equal(mod.authenticate(db, 'bf_test_a1b2c3d4_${SEC1}', 1), null, 'wrong env'); assert.equal(mod.authenticate(db, 'bf_live_00000000_${SEC1}', 1), null, 'unknown prefix'); assert.equal(mod.authenticate(db, 'garbage', 1), null); assert.equal(mod.authenticate(db, undefined, 1), null); assert.equal(db.prepare("SELECT last_used_at FROM api_keys WHERE id = 'k2'").get().last_used_at, null, 'failed attempts do not touch last_used_at');`),
        t("env and prefix must both match, last_used_at moves forward, and revoked stays revoked", `${KY} assert.deepStrictEqual(plain(mod.authenticate(db, 'bf_test_zz99yy88_ZYXWVUTSRQPONMLKJIHGFEDCBA00', 0)), { keyId: 'k2', ownerId: 'acme', scopes: ['*'] }); assert.equal(mod.authenticate(db, 'bf_live_zz99yy88_ZYXWVUTSRQPONMLKJIHGFEDCBA00', 0), null, 'env must match'); assert.notEqual(mod.authenticate(db, 'bf_live_a1b2c3d4_abcdefghijklmnopqrstuvwx1234', 10), null); assert.equal(mod.authenticate(db, 'bf_live_a1b2c3d4_abcdefghijklmnopqrstuvwx1234', 20).keyId, 'k1'); assert.equal(db.prepare("SELECT last_used_at FROM api_keys WHERE id = 'k1'").get().last_used_at, 20); assert.equal(mod.authenticate(db, 'bf_live_a1b2c3d4_abcdefghijklmnopqrstuvwx1234x', 30), null, 'a longer secret is a different secret'); assert.equal(db.prepare("SELECT last_used_at FROM api_keys WHERE id = 'k1'").get().last_used_at, 20); assert.equal(mod.authenticate(db, 'bf_live_r3v0k3d0_revokedrevokedrevokedrevoked', 49), null, 'revoked keys stay revoked whatever the time');`),
      ],
      hints: ['Follow the worked example, then add the env, revoked and expiry checks.', 'digest() without an encoding returns a Buffer.', 'Only update last_used_at after every check passes.'],
      skills: ['tokens', 'authorization'],
      explanation:
        'Every failure returns the same null, so callers respond with one generic 401 and attackers learn nothing about which part was wrong. Revocation and expiry are checked on every request, so a revoked key stops working immediately. last_used_at powers the dashboard\'s "unused for 90 days, delete?" prompt.',
    }),
    fnEx({
      slug: 'has-scope',
      title: 'Scope checks with wildcards',
      prompt: code`
        Export \`hasScope(scopes, required)\`: \`required\` looks like \`'orders:read'\`. Return \`true\` if \`scopes\` contains \`required\` exactly, the resource wildcard (\`'orders:*'\`), or the global wildcard \`'*'\`. Everything else is \`false\`.
      `,
      fn: 'hasScope',
      cases: [
        { args: [['orders:read'], 'orders:read'], expect: true },
        { args: [['orders:*'], 'orders:write'], expect: true },
        { args: [['*'], 'customers:delete'], expect: true },
        { args: [['orders:read'], 'orders:write'], expect: false },
        { args: [['orders:read'], 'customers:read'], expect: false },
        { args: [['orders'], 'orders:read'], expect: false },
        { args: [['orders:*'], 'ordersx:read'], expect: false },
        { args: [[], 'orders:read'], expect: false },
      ],
      starter: S('hasScope(scopes, required)'),
      solution: code`
        export function hasScope(scopes, required) {
          const resource = required.split(':')[0];
          return scopes.includes(required) || scopes.includes(resource + ':*') || scopes.includes('*');
        }
      `,
      hints: ['Build the resource wildcard from the part before the colon.', 'Exact string comparisons only; no prefix matching.'],
      skills: ['authorization'],
      explanation:
        'Scopes are the API-key version of the role matrix from Web Security & Auth: least privilege per integration. Building the wildcard string and comparing exactly avoids the classic prefix bug where "orders:*" also grants "ordersx:read".',
    }),
    codeEx({
      slug: 'rotate-key',
      title: 'Rotate a key with a grace period',
      prompt:
        KEY_SEED_DOC +
        "\n\nExport `rotateKey(db, { oldId, newId, prefix, secret, now, graceMs })`, in one transaction: the old key must exist and not be revoked (`Error('not found')`); create the new key with the same owner, env and scopes (hashing the secret as before; `Error('invalid key material')` for a bad prefix/secret); set the old key's `expires_at` to `now + graceMs`, or keep its current `expires_at` if that is earlier. Return the new full key.",
      starter: S('rotateKey(db, { oldId, newId, prefix, secret, now, graceMs })'),
      solution: code`
        import { createHash } from 'node:crypto';
        const KEY = /^bf_(live|test)_([a-z0-9]{8})_([A-Za-z0-9]{24,})$/;
        export function rotateKey(db, { oldId, newId, prefix, secret, now, graceMs }) {
          db.exec('BEGIN');
          try {
            const old = db.prepare('SELECT owner_id, env, scopes, expires_at, revoked_at FROM api_keys WHERE id = ?').get(oldId);
            if (!old || old.revoked_at !== null) throw new Error('not found');
            const key = 'bf_' + old.env + '_' + prefix + '_' + secret;
            if (!KEY.test(key)) throw new Error('invalid key material');
            db.prepare('INSERT INTO api_keys(id, owner_id, env, prefix, secret_hash, scopes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
              newId,
              old.owner_id,
              old.env,
              prefix,
              createHash('sha256').update(secret).digest('hex'),
              old.scopes,
              now,
            );
            const grace = now + graceMs;
            const expires = old.expires_at === null ? grace : Math.min(old.expires_at, grace);
            db.prepare('UPDATE api_keys SET expires_at = ? WHERE id = ?').run(expires, oldId);
            db.exec('COMMIT');
            return key;
          } catch (err) {
            db.exec('ROLLBACK');
            throw err;
          }
        }
      `,
      tests: [
        t('new key inherits, old key winds down', `${KY} const { createHash } = await import('node:crypto'); assert.equal(typeof mod.rotateKey, 'function', 'export rotateKey'); const key = mod.rotateKey(db, { oldId: 'k1', newId: 'k4', prefix: 'n3wk3y00', secret: '${SEC2}', now: 100, graceMs: 3600 }); assert.equal(key, 'bf_live_n3wk3y00_${SEC2}'); assert.deepStrictEqual(plain(db.prepare("SELECT owner_id, env, scopes, secret_hash, created_at, expires_at FROM api_keys WHERE id = 'k4'").get()), { owner_id: 'acme', env: 'live', scopes: '["orders:read"]', secret_hash: createHash('sha256').update('${SEC2}').digest('hex'), created_at: 100, expires_at: null }); assert.equal(db.prepare("SELECT expires_at FROM api_keys WHERE id = 'k1'").get().expires_at, 3700); mod.rotateKey(db, { oldId: 'k2', newId: 'k5', prefix: 'n3wk3y01', secret: '${SEC1}', now: 100, graceMs: 5000 }); assert.equal(db.prepare("SELECT expires_at FROM api_keys WHERE id = 'k2'").get().expires_at, 1000, 'earlier expiry kept'); assert.equal(db.prepare("SELECT env FROM api_keys WHERE id = 'k5'").get().env, 'test');`),
        t('refuses revoked, unknown and bad material', `${KY} assert.throws(() => mod.rotateKey(db, { oldId: 'k3', newId: 'k9', prefix: 'n3wk3y00', secret: '${SEC1}', now: 1, graceMs: 1 }), /not found/); assert.throws(() => mod.rotateKey(db, { oldId: 'zz', newId: 'k9', prefix: 'n3wk3y00', secret: '${SEC1}', now: 1, graceMs: 1 }), /not found/); assert.throws(() => mod.rotateKey(db, { oldId: 'k1', newId: 'k9', prefix: 'BAD', secret: '${SEC1}', now: 1, graceMs: 1 }), /invalid key material/); assert.throws(() => mod.rotateKey(db, { oldId: 'k1', newId: 'k9', prefix: 'zz99yy88', secret: '${SEC1}', now: 1, graceMs: 1 }), /UNIQUE/); ${USABLE} assert.equal(count('api_keys'), 3); assert.equal(db.prepare("SELECT expires_at FROM api_keys WHERE id = 'k1'").get().expires_at, null);`),
        t("a zero grace expires the old key at once, and a failed insert leaves the old key alone", `${KY} const key = mod.rotateKey(db, { oldId: 'k1', newId: 'k6', prefix: 'n3wk3y02', secret: 'Q'.repeat(24), now: 500, graceMs: 0 }); assert.equal(key, 'bf_live_n3wk3y02_' + 'Q'.repeat(24)); assert.equal(db.prepare("SELECT expires_at FROM api_keys WHERE id = 'k1'").get().expires_at, 500); assert.deepStrictEqual(plain(db.prepare("SELECT owner_id, env, prefix, expires_at, revoked_at FROM api_keys WHERE id = 'k6'").get()), { owner_id: 'acme', env: 'live', prefix: 'n3wk3y02', expires_at: null, revoked_at: null }); assert.throws(() => mod.rotateKey(db, { oldId: 'k2', newId: 'k6', prefix: 'n3wk3y03', secret: 'Q'.repeat(24), now: 600, graceMs: 10 }), /UNIQUE|PRIMARY/); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.equal(db.prepare("SELECT expires_at FROM api_keys WHERE id = 'k2'").get().expires_at, 1000, 'the failed rotation must not shorten k2');`),
      ],
      hints: ['Copy owner, env and scopes from the old row.', 'Math.min of the existing expiry and now + graceMs (null means no expiry yet).'],
      skills: ['tokens', 'sql-transactions'],
      explanation:
        'Rotation without a grace period breaks every running integration the moment the new key is issued. With overlap, the customer deploys the new key, both keys work for a while, and the old one expires on its own. The transaction guarantees there is never a moment with the new key missing or the old one extended by mistake.',
    }),
    fnEx({
      slug: 'take-token',
      title: 'One token-bucket step',
      prompt: code`
        Restating the token bucket from the rate-limiter case study. Export \`takeToken(state, now, { capacity, refillPerSec })\` where \`state\` is \`{ tokens, last }\` or \`null\` for a new key (a new bucket starts full at \`now\`).
        Refill: \`tokens = min(capacity, tokens + (now - last) / 1000 * refillPerSec)\`. If at least 1 token is available, take one. Return \`{ allowed, state: { tokens, last: now }, retryAfterMs }\` where \`retryAfterMs\` is 0 when allowed, else \`Math.ceil((1 - tokens) / refillPerSec * 1000)\`.
      `,
      fn: 'takeToken',
      cases: [
        { args: [null, 0, { capacity: 3, refillPerSec: 1 }], expect: { allowed: true, state: { tokens: 2, last: 0 }, retryAfterMs: 0 } },
        { args: [{ tokens: 0, last: 0 }, 500, { capacity: 3, refillPerSec: 1 }], expect: { allowed: false, state: { tokens: 0.5, last: 500 }, retryAfterMs: 500 } },
        { args: [{ tokens: 0.5, last: 500 }, 1000, { capacity: 3, refillPerSec: 1 }], expect: { allowed: true, state: { tokens: 0, last: 1000 }, retryAfterMs: 0 } },
        { args: [{ tokens: 2, last: 0 }, 10000, { capacity: 3, refillPerSec: 1 }], expect: { allowed: true, state: { tokens: 2, last: 10000 }, retryAfterMs: 0 } },
        { args: [{ tokens: 0.25, last: 0 }, 0, { capacity: 10, refillPerSec: 2 }], expect: { allowed: false, state: { tokens: 0.25, last: 0 }, retryAfterMs: 375 } },
      ],
      starter: S('takeToken(state, now, { capacity, refillPerSec })'),
      solution: code`
        export function takeToken(state, now, { capacity, refillPerSec }) {
          let tokens = state === null ? capacity : Math.min(capacity, state.tokens + ((now - state.last) / 1000) * refillPerSec);
          if (tokens >= 1) return { allowed: true, state: { tokens: tokens - 1, last: now }, retryAfterMs: 0 };
          return { allowed: false, state: { tokens, last: now }, retryAfterMs: Math.ceil(((1 - tokens) / refillPerSec) * 1000) };
        }
      `,
      hints: ['A null state means a full bucket.', 'Cap the refill at capacity before taking a token.'],
      skills: ['rate-limiting'],
      explanation:
        'The bucket allows bursts up to capacity and a steady rate of refillPerSec, which matches how real integrations behave (a sync job fires a burst, then idles). retryAfterMs feeds the Retry-After header so well-behaved clients wait exactly long enough instead of hammering the API.',
    }),
    fnEx({
      slug: 'key-limiter',
      title: 'Per-key limits by plan',
      prompt: code`
        Export \`runLimiter(plans, requests)\`: \`plans\` maps plan names to \`{ capacity, refillPerSec }\`; \`requests\` is \`[{ keyId, plan, at }]\` in time order. Keep one token bucket per **key** (restated: a new bucket starts full; refill \`min(capacity, tokens + elapsed / 1000 * refillPerSec)\`; take 1 token if at least 1 is available), using the capacity and rate of the plan given on each request. Return one result per request: \`{ keyId, allowed, remaining }\` where \`remaining\` is \`Math.floor(tokens)\` after the request. Unknown plans throw \`Error('unknown plan')\`.
      `,
      fn: 'runLimiter',
      cases: [
        {
          args: [
            { free: { capacity: 2, refillPerSec: 1 }, pro: { capacity: 5, refillPerSec: 10 } },
            [
              { keyId: 'k1', plan: 'free', at: 0 },
              { keyId: 'k1', plan: 'free', at: 0 },
              { keyId: 'k1', plan: 'free', at: 0 },
              { keyId: 'k2', plan: 'pro', at: 0 },
              { keyId: 'k1', plan: 'free', at: 1000 },
              { keyId: 'k2', plan: 'pro', at: 100 },
            ],
          ],
          expect: [
            { keyId: 'k1', allowed: true, remaining: 1 },
            { keyId: 'k1', allowed: true, remaining: 0 },
            { keyId: 'k1', allowed: false, remaining: 0 },
            { keyId: 'k2', allowed: true, remaining: 4 },
            { keyId: 'k1', allowed: true, remaining: 0 },
            { keyId: 'k2', allowed: true, remaining: 4 },
          ],
        },
        {
          args: [{ free: { capacity: 2, refillPerSec: 1 }, pro: { capacity: 5, refillPerSec: 10 } }, [{ keyId: 'k', plan: 'free', at: 0 }, { keyId: 'k', plan: 'free', at: 0 }, { keyId: 'k', plan: 'pro', at: 200 }]],
          expect: [{ keyId: 'k', allowed: true, remaining: 1 }, { keyId: 'k', allowed: true, remaining: 0 }, { keyId: 'k', allowed: true, remaining: 1 }],
        },
        { args: [{ free: { capacity: 2, refillPerSec: 1 }, pro: { capacity: 5, refillPerSec: 10 } }, [{ keyId: 'a', plan: 'free', at: 0 }, { keyId: 'a', plan: 'free', at: 0 }, { keyId: 'a', plan: 'free', at: 0 }, { keyId: 'b', plan: 'pro', at: 0 }, { keyId: 'a', plan: 'free', at: 1500 }, { keyId: 'a', plan: 'free', at: 1600 }]], expect: [{ keyId: 'a', allowed: true, remaining: 1 }, { keyId: 'a', allowed: true, remaining: 0 }, { keyId: 'a', allowed: false, remaining: 0 }, { keyId: 'b', allowed: true, remaining: 4 }, { keyId: 'a', allowed: true, remaining: 0 }, { keyId: 'a', allowed: false, remaining: 0 }], label: 'a partly refilled bucket allows one request and keeps the fraction' },
      ],
      starter: S('runLimiter(plans, requests)'),
      solution: code`
        export function runLimiter(plans, requests) {
          const buckets = new Map();
          return requests.map(({ keyId, plan, at }) => {
            if (!Object.hasOwn(plans, plan)) throw new Error('unknown plan');
            const { capacity, refillPerSec } = plans[plan];
            const b = buckets.get(keyId);
            let tokens = b ? Math.min(capacity, b.tokens + ((at - b.last) / 1000) * refillPerSec) : capacity;
            const allowed = tokens >= 1;
            if (allowed) tokens -= 1;
            buckets.set(keyId, { tokens, last: at });
            return { keyId, allowed, remaining: Math.floor(tokens) };
          });
        }
      `,
      hints: ['A Map from keyId to { tokens, last }.', 'Look up the plan on every request so an upgrade takes effect immediately.'],
      skills: ['rate-limiting'],
      explanation:
        'Limits per key (not per IP) are fair to customers behind shared NATs and stop one customer\'s runaway script from using everyone\'s capacity. Reading the plan on each request means an upgrade raises the cap at once (the last case: two free requests, then 200 ms on pro refills 2 tokens).',
    }),
    codeEx({
      slug: 'usage-report',
      title: 'Usage per key per day',
      prompt:
        KEY_SEED_DOC +
        '\n\nExport `usageReport(db, { from, to })`: for `api_requests` with `from <= at < to`, return `[{ keyId, day, requests, errors }]` grouped by key and UTC day (`at / 86400000`), ordered by keyId then day, where `errors` counts statuses `>= 400`. Use one aggregate query.',
      starter: S('usageReport(db, { from, to })'),
      solution: code`
        export function usageReport(db, { from, to }) {
          return db
            .prepare(
              'SELECT key_id AS keyId, at / 86400000 AS day, COUNT(*) AS requests, SUM(CASE WHEN status >= 400 THEN 1 ELSE 0 END) AS errors ' +
                'FROM api_requests WHERE at >= ? AND at < ? GROUP BY key_id, day ORDER BY key_id, day',
            )
            .all(from, to)
            .map((r) => ({ keyId: r.keyId, day: r.day, requests: r.requests, errors: r.errors }));
        }
      `,
      tests: [
        t('groups by key and day', `${KY} assert.equal(typeof mod.usageReport, 'function', 'export usageReport'); const D = 86400000; const ins = db.prepare('INSERT INTO api_requests(key_id, at, status) VALUES (?, ?, ?)'); for (const [k, at, s] of [['k1', 5, 200], ['k1', 9, 429], ['k1', D + 1, 200], ['k2', 3, 500], ['k2', 4, 201], ['k1', 2 * D, 200]]) ins.run(k, at, s); assert.deepStrictEqual(plain(mod.usageReport(db, { from: 0, to: 2 * D })), [{ keyId: 'k1', day: 0, requests: 2, errors: 1 }, { keyId: 'k1', day: 1, requests: 1, errors: 0 }, { keyId: 'k2', day: 0, requests: 2, errors: 1 }]); assert.deepStrictEqual(plain(mod.usageReport(db, { from: D, to: 3 * D })).map((r) => [r.keyId, r.day]), [['k1', 1], ['k1', 2]]);`),
        t("status 400 is an error and 399 is not; from is inclusive, to exclusive", `${KY} const ins = db.prepare('INSERT INTO api_requests(key_id, at, status) VALUES (?, ?, ?)'); for (const [k, at, s] of [['k3', 100, 399], ['k3', 101, 400], ['k3', 99, 500], ['k3', 200, 503]]) ins.run(k, at, s); assert.deepStrictEqual(plain(mod.usageReport(db, { from: 100, to: 200 })), [{ keyId: 'k3', day: 0, requests: 2, errors: 1 }]);`),
        t("rows sort by key id, then day; an empty range is empty", `${KY} const ins = db.prepare('INSERT INTO api_requests(key_id, at, status) VALUES (?, ?, ?)'); for (const [k, at, s] of [['k2', 259200000, 200], ['k1', 259200005, 404], ['k1', 345600000, 200]]) ins.run(k, at, s); assert.deepStrictEqual(plain(mod.usageReport(db, { from: 0, to: 432000000 })), [{ keyId: 'k1', day: 3, requests: 1, errors: 1 }, { keyId: 'k1', day: 4, requests: 1, errors: 0 }, { keyId: 'k2', day: 3, requests: 1, errors: 0 }]); assert.deepStrictEqual(plain(mod.usageReport(db, { from: 0, to: 0 })), []);`),
      ],
      hints: ['GROUP BY key_id, at / 86400000.', 'SUM(CASE WHEN status >= 400 THEN 1 ELSE 0 END) counts errors.'],
      skills: ['sql-aggregation', 'observability'],
      explanation:
        'Usage reports drive billing, plan upgrades ("you hit your limit 300 times this week") and support ("your integration is getting 429s"). At real volumes the raw request log would feed a daily summary table, exactly as in the reporting module.',
    }),
  ],
);

// ---------- Lesson 2 ----------

const webhooks = lesson(
  'webhooks-delivery',
  'Webhook subscriptions, delivery log, retries and DLQ',
  `
## What you already know

- **Web Security & Auth Fundamentals**: "hmacSign", "hmacVerify" and "constantTimeEqual" in *HMAC, Salts, and Safe Comparison*.
- **Events, Queues & Real-Time Apps**: *Retries, attempts & dead letters* ("Schedule the next retry", "Redrive dead letters") and *Idempotency, priority & concurrency*.
- **System Design Fundamentals**: the outbox pattern and at-least-once delivery. Webhooks are an outbox whose consumers are other companies' servers.
- **API Design & Data Contracts**: *Versioning & Payload Migration* ("v2 -> v1: the down-migration", "Challenge: the migration chain").

## Delivery as data

Publishing an event writes an \`events\` row and one \`deliveries\` row per matching, active subscription, in one transaction. A worker sends due deliveries, logs every attempt, and either marks them delivered (2xx), schedules a retry with exponential backoff, or after too many failures marks them **dead** (the dead-letter queue). Customers see the delivery log in the dashboard and can **redrive** dead deliveries once their endpoint is fixed.

The schema:

${WH_DOC}

## Signatures

Each request carries \`webhook-signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>">\` computed with the subscription's secret. Receivers recompute it, compare in constant time, and reject timestamps outside a tolerance window (replay protection). Each request also carries \`webhook-id\` (the event id) so receivers can dedupe: delivery is at-least-once.

## Versioned payloads

Each subscription pins a payload version, so you can evolve the event schema without breaking old integrations:

${V1_DOC}

### Worked example: sign a delivery

\`\`\`js
import { createHmac } from 'node:crypto';
const body = JSON.stringify({ id: 'evt_1', type: 'order.created', data: { orderId: 'o_42' } });
const ts = Math.floor(now / 1000);
const sig = createHmac('sha256', secret).update(ts + '.' + body).digest('hex');
const headers = { 'webhook-id': 'evt_1', 'webhook-signature': 't=' + ts + ',v1=' + sig };
\`\`\`

Line by line: the body is serialized **once** and the exact bytes are signed, because a receiver re-serializing parsed JSON might produce different bytes. The timestamp is part of the signed string, so an attacker cannot replay an old request with a fresh timestamp.

### Common mistakes

- Sending the webhook inline in the API request (a slow receiver slows your API; a crash loses the event).
- Retrying forever, or retrying immediately in a tight loop.
- Signing a different serialization than the one sent.
- Receivers that do slow work before responding, causing timeouts and duplicate deliveries.
`,
  [
    quiz({
      slug: 'quiz-signature-timestamp',
      prompt: 'Why does the webhook signature cover a timestamp, and why do receivers reject old timestamps?',
      options: [
        'So a captured request cannot be replayed later: changing the timestamp breaks the signature, and an old one falls outside the tolerance window',
        'Timestamps make HMAC faster',
        'To order webhooks correctly',
        'Because HTTP requires a timestamp header',
      ],
      answer: 0,
      hints: ['What could someone do with a copy of a valid signed request?'],
      skills: ['tokens', 'reliability'],
      explanation:
        'Without a timestamp, a valid signed "order.paid" request intercepted once could be replayed forever. Binding the time into the signature and enforcing a window (say 5 minutes) limits replays to that window; deduping by webhook-id closes the rest.',
    }),
    outputEx({
      slug: 'output-backoff',
      code: code`
        const delaySec = (attempt) => Math.min(60 * 2 ** (attempt - 1), 3600);
        const delays = [1, 2, 3, 4, 5, 6, 7, 8].map(delaySec);
        console.log(delays.join(' '));
        console.log('total', delays.reduce((a, b) => a + b, 0));
      `,
      hints: ['The delay doubles from 60 seconds and is capped at one hour.'],
      skills: ['reliability'],
      explanation:
        '60, 120, 240, 480, 960, 1920, then capped at 3600 twice. Eight retries span 10,980 seconds (about 3 hours), which covers a typical outage or deploy at the receiver without hammering it while it is down.',
    }),
    fnEx({
      slug: 'sign-webhook',
      title: 'Sign a webhook body',
      prompt: code`
        Export \`signWebhook(secret, timestamp, body)\` returning \`'t=<timestamp>,v1=<hex>'\` where hex is the HMAC-SHA256 (\`node:crypto\`) of the string \`timestamp + '.' + body\` with \`secret\` as the key.
      `,
      fn: 'signWebhook',
      cases: [
        { args: ['whsec_acme', 1760000000, '{"id":"evt_1"}'], expect: sign('whsec_acme', 1760000000, '{"id":"evt_1"}') },
        { args: ['whsec_globex', 1760000000, '{"id":"evt_1"}'], expect: sign('whsec_globex', 1760000000, '{"id":"evt_1"}') },
        { args: ['whsec_acme', 1760000001, '{"id":"evt_1"}'], expect: sign('whsec_acme', 1760000001, '{"id":"evt_1"}') },
        { args: ['s', 0, ''], expect: sign('s', 0, '') },
      ],
      starter: S('signWebhook(secret, timestamp, body)'),
      solution: code`
        import { createHmac } from 'node:crypto';
        export function signWebhook(secret, timestamp, body) {
          return 't=' + timestamp + ',v1=' + createHmac('sha256', secret).update(timestamp + '.' + body).digest('hex');
        }
      `,
      hints: ["createHmac('sha256', secret).update(text).digest('hex')", 'The signed text is timestamp, a dot, then the exact body.'],
      skills: ['tokens'],
      explanation:
        'This is "hmacSign" from Web Security & Auth with a timestamp folded in. Each subscription has its own secret, so a leaked secret affects one customer, and the same body signed at a different second produces a completely different signature.',
    }),
    fnEx({
      slug: 'verify-webhook',
      title: 'Verify a webhook on the receiver',
      prompt: code`
        Export \`verifyWebhook(secret, header, body, nowSec, toleranceSec)\`: parse \`header\` as \`t=<digits>,v1=<64 hex chars>\` (anything else is \`false\`), reject when \`|nowSec - t| > toleranceSec\`, recompute the signature of \`t + '.' + body\` and compare the hex digests with \`crypto.timingSafeEqual\`. Return a boolean.
      `,
      fn: 'verifyWebhook',
      cases: [
        { args: ['whsec_acme', sign('whsec_acme', 1000, '{"a":1}'), '{"a":1}', 1100, 300], expect: true },
        { args: ['whsec_acme', sign('whsec_acme', 1000, '{"a":1}'), '{"a":2}', 1100, 300], expect: false },
        { args: ['whsec_other', sign('whsec_acme', 1000, '{"a":1}'), '{"a":1}', 1100, 300], expect: false },
        { args: ['whsec_acme', sign('whsec_acme', 1000, '{"a":1}'), '{"a":1}', 1301, 300], expect: false },
        { args: ['whsec_acme', sign('whsec_acme', 1000, '{"a":1}'), '{"a":1}', 700, 300], expect: true },
        { args: ['whsec_acme', sign('whsec_acme', 1000, '{"a":1}').replace('t=1000', 't=1001'), '{"a":1}', 1001, 300], expect: false },
        { args: ['whsec_acme', 'v1=abc', '{"a":1}', 1000, 300], expect: false },
        { args: ['whsec_acme', 't=1000,v1=xyz', '{"a":1}', 1000, 300], expect: false },
      ],
      starter: S('verifyWebhook(secret, header, body, nowSec, toleranceSec)'),
      solution: code`
        import { createHmac, timingSafeEqual } from 'node:crypto';
        export function verifyWebhook(secret, header, body, nowSec, toleranceSec) {
          const m = /^t=(\\d+),v1=([0-9a-f]{64})$/.exec(header);
          if (!m) return false;
          const ts = Number(m[1]);
          if (Math.abs(nowSec - ts) > toleranceSec) return false;
          const expected = createHmac('sha256', secret).update(ts + '.' + body).digest();
          return timingSafeEqual(expected, Buffer.from(m[2], 'hex'));
        }
      `,
      hints: ['An anchored regex extracts t and v1.', 'Check the time window before computing the HMAC.', 'Compare Buffers of equal length with timingSafeEqual.'],
      skills: ['tokens'],
      explanation:
        'The receiver-side check is "hmacVerify" plus replay protection. Tampering with the body, the secret or the timestamp all fail, and a stale request fails even with a valid signature. The strict header format guarantees both buffers are 32 bytes, so timingSafeEqual never throws.',
    }),
    fnEx({
      slug: 'next-attempt',
      title: 'Schedule the next delivery attempt',
      prompt: code`
        Export \`nextAttemptAt(attempts, now, { baseMs, capMs, maxAttempts })\`: \`attempts\` is the number of failed attempts so far (at least 1). Return \`null\` when \`attempts >= maxAttempts\` (the delivery is dead), otherwise \`now + Math.min(baseMs * 2 ** (attempts - 1), capMs)\`.
      `,
      fn: 'nextAttemptAt',
      cases: [
        { args: [1, 1000, { baseMs: 60000, capMs: 3600000, maxAttempts: 8 }], expect: 61000 },
        { args: [3, 0, { baseMs: 60000, capMs: 3600000, maxAttempts: 8 }], expect: 240000 },
        { args: [7, 0, { baseMs: 60000, capMs: 3600000, maxAttempts: 8 }], expect: 3600000 },
        { args: [8, 0, { baseMs: 60000, capMs: 3600000, maxAttempts: 8 }], expect: null },
        { args: [2, 5, { baseMs: 10, capMs: 15, maxAttempts: 3 }], expect: 20 },
        { args: [3, 5, { baseMs: 10, capMs: 15, maxAttempts: 3 }], expect: null },
      ],
      starter: S('nextAttemptAt(attempts, now, { baseMs, capMs, maxAttempts })'),
      solution: code`
        export function nextAttemptAt(attempts, now, { baseMs, capMs, maxAttempts }) {
          if (attempts >= maxAttempts) return null;
          return now + Math.min(baseMs * 2 ** (attempts - 1), capMs);
        }
      `,
      hints: ['Check the attempt budget first.', 'Exponential delay, capped.'],
      skills: ['reliability'],
      explanation:
        'This is "Schedule the next retry" from Events, Queues & Real-Time Apps. Real senders also add jitter so thousands of deliveries that failed together (a receiver outage) do not all retry in the same second; it is left out here to keep the schedule deterministic.',
    }),
    codeEx({
      slug: 'matching-subscriptions',
      title: 'Match events to subscriptions',
      prompt:
        WH_SEED_DOC +
        "\n\nExport `matchingSubscriptions(db, type)`: ids (ascending) of **active** subscriptions with at least one pattern matching the event type: `'*'` matches everything, an exact string matches itself, and `'order.*'` matches any type starting with `'order.'`.",
      starter: S('matchingSubscriptions(db, type)'),
      solution:
        MATCH_FN +
        '\n' +
        code`
          export function matchingSubscriptions(db, type) {
            return db
              .prepare('SELECT id, events FROM subscriptions WHERE active = 1 ORDER BY id')
              .all()
              .filter((s) => JSON.parse(s.events).some((p) => matches(p, type)))
              .map((s) => s.id);
          }
        `,
      tests: [
        t('patterns and active flag', `${WH} assert.equal(typeof mod.matchingSubscriptions, 'function', 'export matchingSubscriptions'); assert.deepStrictEqual(mod.matchingSubscriptions(db, 'order.created'), ['s1', 's2']); assert.deepStrictEqual(mod.matchingSubscriptions(db, 'order.refunded'), ['s1']); assert.deepStrictEqual(mod.matchingSubscriptions(db, 'customer.updated'), ['s2']); assert.deepStrictEqual(mod.matchingSubscriptions(db, 'orderx.created'), []); assert.deepStrictEqual(mod.matchingSubscriptions(db, 'invoice.paid'), []); db.exec('UPDATE subscriptions SET active = 1'); assert.deepStrictEqual(mod.matchingSubscriptions(db, 'invoice.paid'), ['s3']);`),
        t("order.* needs the dot, and ids come back ascending", `${WH} db.prepare('INSERT INTO subscriptions(id, owner_id, url, events, secret) VALUES (?, ?, ?, ?, ?)').run('a0', 'x', 'u', JSON.stringify(['order', 'customer.*']), 'k'); assert.deepStrictEqual(mod.matchingSubscriptions(db, 'order'), ['a0']); assert.deepStrictEqual(mod.matchingSubscriptions(db, 'order.created'), ['s1', 's2']); assert.deepStrictEqual(mod.matchingSubscriptions(db, 'customer.updated'), ['a0', 's2']);`),
        t("deactivating removes a subscription, and * matches any type", `${WH} db.exec("UPDATE subscriptions SET active = 0 WHERE id = 's1'; UPDATE subscriptions SET active = 1 WHERE id = 's3'"); assert.deepStrictEqual(mod.matchingSubscriptions(db, 'order.created'), ['s2', 's3']); assert.deepStrictEqual(mod.matchingSubscriptions(db, 'x'), ['s3']);`),
      ],
      hints: ['Load active subscriptions, parse each events array in JS.', "'order.*' matches when the type starts with 'order.' (keep the dot)."],
      skills: ['event-driven'],
      explanation:
        'Keeping the dot in the prefix check is what stops "order.*" from matching "orderx.created". At large scale you would index subscriptions by event type (or expand wildcards at subscribe time) instead of scanning every subscription per event.',
    }),
    codeEx({
      slug: 'enqueue-event',
      title: 'Publish an event into the delivery log',
      prompt:
        WH_SEED_DOC +
        "\n\nExport `enqueueEvent(db, { eventId, type, payload, now })`, in one transaction: insert the event (`payload` as JSON). If an event with that id already exists, change nothing and return 0 (publishing is idempotent). Otherwise insert one `deliveries` row per matching active subscription (pattern rules from the previous exercise) with `status 'pending'`, `attempts 0`, `next_attempt_at = now`, and return how many were created.",
      starter: S('enqueueEvent(db, { eventId, type, payload, now })'),
      solution:
        MATCH_FN +
        '\n' +
        code`
          export function enqueueEvent(db, { eventId, type, payload, now }) {
            db.exec('BEGIN');
            try {
              const r = db.prepare('INSERT OR IGNORE INTO events(id, type, payload, created_at) VALUES (?, ?, ?, ?)').run(eventId, type, JSON.stringify(payload), now);
              let n = 0;
              if (r.changes === 1) {
                const subs = db.prepare('SELECT id, events FROM subscriptions WHERE active = 1 ORDER BY id').all();
                const ins = db.prepare('INSERT INTO deliveries(event_id, subscription_id, next_attempt_at) VALUES (?, ?, ?)');
                for (const s of subs) {
                  if (JSON.parse(s.events).some((p) => matches(p, type))) {
                    ins.run(eventId, s.id, now);
                    n++;
                  }
                }
              }
              db.exec('COMMIT');
              return n;
            } catch (err) {
              db.exec('ROLLBACK');
              throw err;
            }
          }
        `,
      tests: [
        t('fans out once per event', `${WH} assert.equal(typeof mod.enqueueEvent, 'function', 'export enqueueEvent'); assert.equal(mod.enqueueEvent(db, { eventId: 'evt_1', type: 'order.created', payload: { orderId: 'o1' }, now: 100 }), 2); assert.equal(mod.enqueueEvent(db, { eventId: 'evt_1', type: 'order.created', payload: { orderId: 'o1' }, now: 200 }), 0); assert.equal(mod.enqueueEvent(db, { eventId: 'evt_2', type: 'order.shipped', payload: {}, now: 300 }), 1); assert.equal(mod.enqueueEvent(db, { eventId: 'evt_3', type: 'invoice.paid', payload: {}, now: 300 }), 0); assert.deepStrictEqual(plain(db.prepare('SELECT event_id, subscription_id, status, attempts, next_attempt_at FROM deliveries ORDER BY id').all()), [{ event_id: 'evt_1', subscription_id: 's1', status: 'pending', attempts: 0, next_attempt_at: 100 }, { event_id: 'evt_1', subscription_id: 's2', status: 'pending', attempts: 0, next_attempt_at: 100 }, { event_id: 'evt_2', subscription_id: 's1', status: 'pending', attempts: 0, next_attempt_at: 300 }]); assert.equal(count('events'), 3); assert.equal(db.prepare("SELECT payload FROM events WHERE id = 'evt_1'").get().payload, '{\"orderId\":\"o1\"}');`),
        t("a reactivated catch-all subscription gets a delivery, and the event row is stored", `${WH} db.exec("UPDATE subscriptions SET active = 1 WHERE id = 's3'"); assert.equal(mod.enqueueEvent(db, { eventId: 'e9', type: 'customer.updated', payload: { id: 'c', tags: ['a'] }, now: 7 }), 2); assert.deepStrictEqual(plain(db.prepare('SELECT subscription_id, status, next_attempt_at FROM deliveries ORDER BY subscription_id').all()), [{ subscription_id: 's2', status: 'pending', next_attempt_at: 7 }, { subscription_id: 's3', status: 'pending', next_attempt_at: 7 }]); assert.deepStrictEqual(plain(db.prepare("SELECT type, created_at FROM events WHERE id = 'e9'").get()), { type: 'customer.updated', created_at: 7 }); assert.deepStrictEqual(JSON.parse(db.prepare("SELECT payload FROM events WHERE id = 'e9'").get().payload), { id: 'c', tags: ['a'] });`),
        t("a failed fan-out rolls back the event so it can be published again", `${WH} db.exec("CREATE TRIGGER no_dlv BEFORE INSERT ON deliveries WHEN NEW.subscription_id = 's2' BEGIN SELECT RAISE(ABORT, 'queue down'); END"); assert.throws(() => mod.enqueueEvent(db, { eventId: 'e1', type: 'order.created', payload: {}, now: 1 }), /queue down/); db.exec('BEGIN'); db.exec('ROLLBACK'); assert.equal(count('events'), 0); assert.equal(count('deliveries'), 0); db.exec('DROP TRIGGER no_dlv'); assert.equal(mod.enqueueEvent(db, { eventId: 'e1', type: 'order.created', payload: {}, now: 2 }), 2);`),
      ],
      hints: ['INSERT OR IGNORE on events tells you (via changes) whether this is a new event.', 'Insert deliveries only for a new event, in the same transaction.'],
      skills: ['idempotency', 'event-driven'],
      explanation:
        'The event and its deliveries commit together, the transactional outbox from System Design Fundamentals applied to webhooks. Idempotent publishing matters because the code that publishes (an order service) may itself retry; the event id makes the second publish a no-op instead of a duplicate notification to every customer.',
    }),
    codeEx({
      slug: 'deliver-due',
      title: 'The delivery worker',
      prompt:
        WH_SEED_DOC +
        '\n\nExport `deliverDue(db, { now, send, maxAttempts, baseMs, capMs })`. For each `pending` delivery with `next_attempt_at <= now`, in id order:\n' +
        "- build the request `{ url, headers, body }`: `body = JSON.stringify({ id: eventId, type, data: payload })`; headers `'webhook-id'` (the event id) and `'webhook-signature'` (the signature format from this lesson with timestamp `Math.floor(now / 1000)` and the subscription's secret);\n" +
        '- call `send(request)`; it returns an HTTP status, or throws (treat as status `null`);\n' +
        '- in one transaction: insert a `delivery_attempts` row `(delivery_id, at, status)`, increment `attempts`, set `last_status`; a 2xx status marks it `delivered`; otherwise schedule `next_attempt_at = now + min(baseMs * 2^(attempts - 1), capMs)` using the new attempts count, or mark it `dead` once attempts reaches `maxAttempts`.\n' +
        'Return `{ delivered, retried, dead }` counts for this run.',
      starter: S('deliverDue(db, { now, send, maxAttempts, baseMs, capMs })'),
      solution:
        SIGN_FN +
        '\n' +
        code`
          export function deliverDue(db, { now, send, maxAttempts, baseMs, capMs }) {
            const due = db
              .prepare(
                'SELECT d.id, d.attempts, d.event_id, e.type, e.payload, s.url, s.secret FROM deliveries d JOIN events e ON e.id = d.event_id JOIN subscriptions s ON s.id = d.subscription_id ' +
                  "WHERE d.status = 'pending' AND d.next_attempt_at <= ? ORDER BY d.id",
              )
              .all(now);
            const out = { delivered: 0, retried: 0, dead: 0 };
            for (const d of due) {
              const body = JSON.stringify({ id: d.event_id, type: d.type, data: JSON.parse(d.payload) });
              const headers = { 'webhook-id': d.event_id, 'webhook-signature': signWebhook(d.secret, Math.floor(now / 1000), body) };
              let status = null;
              try {
                status = send({ url: d.url, headers, body });
              } catch {
                status = null;
              }
              const attempts = d.attempts + 1;
              db.exec('BEGIN');
              try {
                db.prepare('INSERT INTO delivery_attempts(delivery_id, at, status) VALUES (?, ?, ?)').run(d.id, now, status);
                if (status !== null && status >= 200 && status < 300) {
                  db.prepare("UPDATE deliveries SET status = 'delivered', attempts = ?, last_status = ? WHERE id = ?").run(attempts, status, d.id);
                  out.delivered++;
                } else if (attempts >= maxAttempts) {
                  db.prepare("UPDATE deliveries SET status = 'dead', attempts = ?, last_status = ? WHERE id = ?").run(attempts, status, d.id);
                  out.dead++;
                } else {
                  const next = now + Math.min(baseMs * 2 ** (attempts - 1), capMs);
                  db.prepare('UPDATE deliveries SET attempts = ?, last_status = ?, next_attempt_at = ? WHERE id = ?').run(attempts, status, next, d.id);
                  out.retried++;
                }
                db.exec('COMMIT');
              } catch (err) {
                db.exec('ROLLBACK');
                throw err;
              }
            }
            return out;
          }
        `,
      tests: [
        t('signs, delivers, retries, dead-letters', `${WH} const { createHmac } = await import('node:crypto'); assert.equal(typeof mod.deliverDue, 'function', 'export deliverDue'); db.exec("INSERT INTO events VALUES ('evt_1', 'order.created', '{\\"orderId\\":\\"o1\\"}', 0); INSERT INTO deliveries(event_id, subscription_id, next_attempt_at) VALUES ('evt_1', 's1', 0), ('evt_1', 's2', 0)"); const seen = []; const send = (req) => { seen.push(req); if (req.url.includes('globex')) throw new Error('ECONNREFUSED'); return 200; }; const cfg = { send, maxAttempts: 2, baseMs: 1000, capMs: 5000 }; assert.deepStrictEqual(mod.deliverDue(db, { now: 5000, ...cfg }), { delivered: 1, retried: 1, dead: 0 }); const body = '{\"id\":\"evt_1\",\"type\":\"order.created\",\"data\":{\"orderId\":\"o1\"}}'; assert.equal(seen[0].body, body); assert.equal(seen[0].url, 'https://acme.test/hook'); assert.deepStrictEqual(seen[0].headers, { 'webhook-id': 'evt_1', 'webhook-signature': 't=5,v1=' + createHmac('sha256', 'whsec_acme').update('5.' + body).digest('hex') }); assert.deepStrictEqual(plain(db.prepare('SELECT status, attempts, next_attempt_at, last_status FROM deliveries ORDER BY id').all()), [{ status: 'delivered', attempts: 1, next_attempt_at: 0, last_status: 200 }, { status: 'pending', attempts: 1, next_attempt_at: 6000, last_status: null }]); assert.deepStrictEqual(mod.deliverDue(db, { now: 5999, ...cfg }), { delivered: 0, retried: 0, dead: 0 }, 'not due yet'); assert.deepStrictEqual(mod.deliverDue(db, { now: 6000, ...cfg }), { delivered: 0, retried: 0, dead: 1 }); assert.equal(db.prepare('SELECT status FROM deliveries WHERE id = 2').get().status, 'dead'); assert.deepStrictEqual(plain(db.prepare('SELECT delivery_id, at, status FROM delivery_attempts ORDER BY id').all()), [{ delivery_id: 1, at: 5000, status: 200 }, { delivery_id: 2, at: 5000, status: null }, { delivery_id: 2, at: 6000, status: null }]);`),
        t('non-2xx statuses retry with backoff', `${WH} db.exec("INSERT INTO events VALUES ('e', 'order.created', '{}', 0); INSERT INTO deliveries(event_id, subscription_id, next_attempt_at) VALUES ('e', 's1', 0)"); const cfg = { send: () => 503, maxAttempts: 5, baseMs: 1000, capMs: 3000 }; const nexts = []; let now = 0; for (let i = 0; i < 4; i++) { mod.deliverDue(db, { now, ...cfg }); const d = db.prepare('SELECT next_attempt_at, last_status FROM deliveries').get(); nexts.push(d.next_attempt_at - now); now = d.next_attempt_at; } assert.deepStrictEqual(nexts, [1000, 2000, 3000, 3000]); assert.equal(db.prepare('SELECT last_status FROM deliveries').get().last_status, 503); assert.deepStrictEqual(mod.deliverDue(db, { now, send: () => 204, maxAttempts: 5, baseMs: 1000, capMs: 3000 }), { delivered: 1, retried: 0, dead: 0 });`),
        t("only due pending rows are sent, in id order, and a 3xx is not a success", `${WH} db.exec("INSERT INTO events VALUES ('e1', 'order.created', '{}', 0), ('e2', 'order.paid', '{}', 0); INSERT INTO deliveries(event_id, subscription_id, next_attempt_at) VALUES ('e1', 's2', 100), ('e1', 's1', 0); INSERT INTO deliveries(event_id, subscription_id, status, next_attempt_at) VALUES ('e2', 's1', 'delivered', 0)"); const urls = []; const cfg = { send: (r) => { urls.push(r.url); return 301; }, maxAttempts: 3, baseMs: 10, capMs: 100 }; assert.deepStrictEqual(mod.deliverDue(db, { now: 50, ...cfg }), { delivered: 0, retried: 1, dead: 0 }); assert.deepStrictEqual(urls, ['https://acme.test/hook']); assert.deepStrictEqual(plain(db.prepare('SELECT id, status, attempts, next_attempt_at, last_status FROM deliveries ORDER BY id').all()), [{ id: 1, status: 'pending', attempts: 0, next_attempt_at: 100, last_status: null }, { id: 2, status: 'pending', attempts: 1, next_attempt_at: 60, last_status: 301 }, { id: 3, status: 'delivered', attempts: 0, next_attempt_at: 0, last_status: null }]); urls.length = 0; mod.deliverDue(db, { now: 100, ...cfg }); assert.deepStrictEqual(urls, ['https://globex.test/wh', 'https://acme.test/hook'], 'delivery 1 goes before delivery 2');`),
      ],
      hints: ['JOIN deliveries to events and subscriptions to get the payload, url and secret.', 'Treat a thrown send as status null.', 'Each delivery\'s bookkeeping (attempt row + delivery update) is one transaction.'],
      skills: ['reliability', 'event-driven'],
      explanation:
        'The delivery log turns "did the customer get the webhook?" from guesswork into a query, and the attempt rows are what the dashboard shows. Exponential backoff gives a struggling receiver room to recover; the dead state stops infinite retries and hands control back to the customer through redrive.',
    }),
    fnEx({
      slug: 'version-payload',
      title: 'Render a payload for a pinned version',
      prompt: 'Events are stored as `{ id, type, data }` where order events have `data = { orderId, amountCents, currency, customer: { id, email } }`. Export `versionPayload(event, version)`:\n\n' + V1_DOC + "\n\nThrow `Error('unsupported version')` for anything else.",
      fn: 'versionPayload',
      cases: [
        { args: [{ id: 'evt_1', type: 'order.created', data: ORDER_PAYLOAD }, 'v2'], expect: { id: 'evt_1', type: 'order.created', data: ORDER_PAYLOAD } },
        { args: [{ id: 'evt_1', type: 'order.created', data: ORDER_PAYLOAD }, 'v1'], expect: { id: 'evt_1', event: 'order.created', order_id: 'o_42', amount: '19.99', currency: 'EUR', customer_email: 'ana@x.io' } },
        { args: [{ id: 'evt_2', type: 'order.refunded', data: { orderId: 'o_1', amountCents: 500, currency: 'USD', customer: { id: 'c', email: 'b@x' } } }, 'v1'], expect: { id: 'evt_2', event: 'order.refunded', order_id: 'o_1', amount: '5.00', currency: 'USD', customer_email: 'b@x' } },
      ],
      starter: S('versionPayload(event, version)'),
      solution: code`
        export function versionPayload(event, version) {
          if (version === 'v2') return { id: event.id, type: event.type, data: event.data };
          if (version === 'v1') {
            const d = event.data;
            return { id: event.id, event: event.type, order_id: d.orderId, amount: (d.amountCents / 100).toFixed(2), currency: d.currency, customer_email: d.customer.email };
          }
          throw new Error('unsupported version');
        }
      `,
      hints: ['v2 is the stored shape.', 'v1 is a down-migration: rename keys, flatten the customer, format the amount.'],
      skills: ['data-transformation'],
      explanation:
        'Pinning a version per subscription is how payment and commerce platforms evolve webhooks without breaking anyone: the internal event has one current shape, and adapters render older shapes on the way out ("v2 -> v1: the down-migration" from API Design). Old versions are retired with deprecation notices, not silently.',
    }),
    codeEx({
      slug: 'redrive-dead',
      title: 'Redrive dead deliveries',
      prompt:
        WH_SEED_DOC +
        "\n\nThe customer fixed their endpoint. Export `redriveDead(db, { subscriptionId, now })`: move that subscription's `dead` deliveries back to `pending` with `attempts = 0` and `next_attempt_at = now` (attempt history is kept). Return how many were redriven. Other subscriptions and other statuses are untouched.",
      starter: S('redriveDead(db, { subscriptionId, now })'),
      solution: code`
        export function redriveDead(db, { subscriptionId, now }) {
          return db
            .prepare("UPDATE deliveries SET status = 'pending', attempts = 0, next_attempt_at = ? WHERE subscription_id = ? AND status = 'dead'")
            .run(now, subscriptionId).changes;
        }
      `,
      tests: [
        t('only that subscription\'s dead letters', `${WH} assert.equal(typeof mod.redriveDead, 'function', 'export redriveDead'); db.exec("INSERT INTO events VALUES ('e1', 'order.created', '{}', 0), ('e2', 'order.created', '{}', 0), ('e3', 'order.created', '{}', 0); INSERT INTO deliveries(event_id, subscription_id, status, attempts, next_attempt_at) VALUES ('e1', 's1', 'dead', 8, 10), ('e2', 's1', 'delivered', 1, 10), ('e3', 's1', 'dead', 8, 10), ('e1', 's2', 'dead', 8, 10); INSERT INTO delivery_attempts(delivery_id, at, status) VALUES (1, 10, 500)"); assert.equal(mod.redriveDead(db, { subscriptionId: 's1', now: 99 }), 2); assert.deepStrictEqual(plain(db.prepare('SELECT status, attempts, next_attempt_at FROM deliveries ORDER BY id').all()), [{ status: 'pending', attempts: 0, next_attempt_at: 99 }, { status: 'delivered', attempts: 1, next_attempt_at: 10 }, { status: 'pending', attempts: 0, next_attempt_at: 99 }, { status: 'dead', attempts: 8, next_attempt_at: 10 }]); assert.equal(count('delivery_attempts'), 1); assert.equal(mod.redriveDead(db, { subscriptionId: 's1', now: 100 }), 0);`),
        t("redriven rows restart their attempts at now; other subscriptions keep theirs", `${WH} db.exec("INSERT INTO events VALUES ('e1', 'order.created', '{}', 0); INSERT INTO deliveries(event_id, subscription_id, status, attempts, next_attempt_at, last_status) VALUES ('e1', 's2', 'dead', 5, 10, 500), ('e1', 's1', 'dead', 5, 10, 500)"); assert.equal(mod.redriveDead(db, { subscriptionId: 's2', now: 1234 }), 1); assert.deepStrictEqual(plain(db.prepare('SELECT subscription_id, status, attempts, next_attempt_at FROM deliveries ORDER BY id').all()), [{ subscription_id: 's2', status: 'pending', attempts: 0, next_attempt_at: 1234 }, { subscription_id: 's1', status: 'dead', attempts: 5, next_attempt_at: 10 }]);`),
        t("pending rows are not reset, and an unknown subscription redrives nothing", `${WH} db.exec("INSERT INTO events VALUES ('e1', 'order.created', '{}', 0); INSERT INTO deliveries(event_id, subscription_id, status, attempts, next_attempt_at) VALUES ('e1', 's1', 'pending', 3, 500)"); assert.equal(mod.redriveDead(db, { subscriptionId: 's1', now: 1 }), 0); assert.deepStrictEqual(plain(db.prepare('SELECT status, attempts, next_attempt_at FROM deliveries').get()), { status: 'pending', attempts: 3, next_attempt_at: 500 }); assert.equal(mod.redriveDead(db, { subscriptionId: 'nope', now: 1 }), 0);`),
      ],
      hints: ["Pick the rows by both the subscription and the dead status, then reset only the retry bookkeeping on them.", 'One UPDATE filtered by subscription and status.'],
      skills: ['reliability'],
      explanation:
        'This is "Redrive dead letters" from Events, Queues & Real-Time Apps exposed as a customer-facing button. Resetting attempts gives the redriven deliveries a full retry budget, and keeping the attempt rows preserves the evidence of the outage.',
    }),
    codeEx({
      slug: 'webhook-challenge',
      title: 'Challenge: the webhook platform',
      difficulty: 3,
      prompt:
        'Export `createWebhookPlatform(db, { now, maxAttempts, baseMs, capMs })` for an empty `node:sqlite` database with foreign keys on (`now()` is a clock in ms).\n\n' +
        '- `init()`: create the four webhook tables exactly as documented.\n' +
        "- `subscribe({ id, ownerId, url, events, secret, version = 'v2' })`; `deactivate(id)`.\n" +
        '- `publish(eventId, type, payload)`: as in `enqueueEvent` (idempotent, one delivery per matching active subscription, due at `now()`); returns the number of deliveries created.\n' +
        "- `deliver(send)`: as in `deliverDue`, except the body is `JSON.stringify(versionPayload(event, subscription.version))` (rules restated in this lesson), and deliveries of **inactive** subscriptions are skipped (left pending). Returns `{ delivered, retried, dead }`.\n" +
        '- `deliveries(subscriptionId)`: `[{ eventId, status, attempts }]` in id order.\n' +
        '- `redrive(subscriptionId)`: as in `redriveDead` with `now()`; returns the count.',
      starter: S('createWebhookPlatform(db, { now, maxAttempts, baseMs, capMs })'),
      solution:
        SIGN_FN +
        '\n' +
        MATCH_FN +
        '\n' +
        code`
          function versionPayload(event, version) {
            if (version === 'v2') return { id: event.id, type: event.type, data: event.data };
            const d = event.data;
            return { id: event.id, event: event.type, order_id: d.orderId, amount: (d.amountCents / 100).toFixed(2), currency: d.currency, customer_email: d.customer.email };
          }
          export function createWebhookPlatform(db, { now, maxAttempts, baseMs, capMs }) {
            const tx = (fn) => {
              db.exec('BEGIN');
              try {
                const result = fn();
                db.exec('COMMIT');
                return result;
              } catch (err) {
                db.exec('ROLLBACK');
                throw err;
              }
            };
            return {
              init() {
                db.exec(
                  "CREATE TABLE subscriptions(id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, url TEXT NOT NULL, events TEXT NOT NULL, secret TEXT NOT NULL, version TEXT NOT NULL DEFAULT 'v2' CHECK(version IN ('v1','v2')), active INTEGER NOT NULL DEFAULT 1); " +
                    'CREATE TABLE events(id TEXT PRIMARY KEY, type TEXT NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL); ' +
                    "CREATE TABLE deliveries(id INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT NOT NULL REFERENCES events(id), subscription_id TEXT NOT NULL REFERENCES subscriptions(id), status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','delivered','dead')), attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at INTEGER NOT NULL, last_status INTEGER, UNIQUE(event_id, subscription_id)); " +
                    'CREATE TABLE delivery_attempts(id INTEGER PRIMARY KEY AUTOINCREMENT, delivery_id INTEGER NOT NULL REFERENCES deliveries(id), at INTEGER NOT NULL, status INTEGER);',
                );
              },
              subscribe({ id, ownerId, url, events, secret, version = 'v2' }) {
                db.prepare('INSERT INTO subscriptions(id, owner_id, url, events, secret, version) VALUES (?, ?, ?, ?, ?, ?)').run(id, ownerId, url, JSON.stringify(events), secret, version);
              },
              deactivate(id) {
                db.prepare('UPDATE subscriptions SET active = 0 WHERE id = ?').run(id);
              },
              publish(eventId, type, payload) {
                return tx(() => {
                  const at = now();
                  if (db.prepare('INSERT OR IGNORE INTO events VALUES (?, ?, ?, ?)').run(eventId, type, JSON.stringify(payload), at).changes === 0) return 0;
                  let n = 0;
                  for (const s of db.prepare('SELECT id, events FROM subscriptions WHERE active = 1 ORDER BY id').all()) {
                    if (JSON.parse(s.events).some((p) => matches(p, type))) {
                      db.prepare('INSERT INTO deliveries(event_id, subscription_id, next_attempt_at) VALUES (?, ?, ?)').run(eventId, s.id, at);
                      n++;
                    }
                  }
                  return n;
                });
              },
              deliver(send) {
                const at = now();
                const due = db
                  .prepare(
                    'SELECT d.id, d.attempts, d.event_id, e.type, e.payload, s.url, s.secret, s.version FROM deliveries d JOIN events e ON e.id = d.event_id JOIN subscriptions s ON s.id = d.subscription_id ' +
                      "WHERE d.status = 'pending' AND d.next_attempt_at <= ? AND s.active = 1 ORDER BY d.id",
                  )
                  .all(at);
                const out = { delivered: 0, retried: 0, dead: 0 };
                for (const d of due) {
                  const body = JSON.stringify(versionPayload({ id: d.event_id, type: d.type, data: JSON.parse(d.payload) }, d.version));
                  const headers = { 'webhook-id': d.event_id, 'webhook-signature': signWebhook(d.secret, Math.floor(at / 1000), body) };
                  let status = null;
                  try {
                    status = send({ url: d.url, headers, body });
                  } catch {
                    status = null;
                  }
                  const attempts = d.attempts + 1;
                  tx(() => {
                    db.prepare('INSERT INTO delivery_attempts(delivery_id, at, status) VALUES (?, ?, ?)').run(d.id, at, status);
                    if (status !== null && status >= 200 && status < 300) {
                      db.prepare("UPDATE deliveries SET status = 'delivered', attempts = ?, last_status = ? WHERE id = ?").run(attempts, status, d.id);
                      out.delivered++;
                    } else if (attempts >= maxAttempts) {
                      db.prepare("UPDATE deliveries SET status = 'dead', attempts = ?, last_status = ? WHERE id = ?").run(attempts, status, d.id);
                      out.dead++;
                    } else {
                      db.prepare('UPDATE deliveries SET attempts = ?, last_status = ?, next_attempt_at = ? WHERE id = ?').run(attempts, status, at + Math.min(baseMs * 2 ** (attempts - 1), capMs), d.id);
                      out.retried++;
                    }
                  });
                }
                return out;
              },
              deliveries(subscriptionId) {
                return db
                  .prepare('SELECT event_id, status, attempts FROM deliveries WHERE subscription_id = ? ORDER BY id')
                  .all(subscriptionId)
                  .map((r) => ({ eventId: r.event_id, status: r.status, attempts: r.attempts }));
              },
              redrive(subscriptionId) {
                return db.prepare("UPDATE deliveries SET status = 'pending', attempts = 0, next_attempt_at = ? WHERE subscription_id = ? AND status = 'dead'").run(now(), subscriptionId).changes;
              },
            };
          }
        `,
      tests: [
        t('fan-out, versions and signatures', `${DB} const { createHmac } = await import('node:crypto'); assert.equal(typeof mod.createWebhookPlatform, 'function', 'export createWebhookPlatform'); let clock = 10000; const p = mod.createWebhookPlatform(db, { now: () => clock, maxAttempts: 3, baseMs: 1000, capMs: 10000 }); p.init(); p.subscribe({ id: 's1', ownerId: 'acme', url: 'https://acme.test/hook', events: ['order.*'], secret: 'whsec_acme' }); p.subscribe({ id: 's2', ownerId: 'globex', url: 'https://globex.test/wh', events: ['order.created'], secret: 'whsec_globex', version: 'v1' }); const data = ${JSON.stringify(ORDER_PAYLOAD)}; assert.equal(p.publish('evt_1', 'order.created', data), 2); assert.equal(p.publish('evt_1', 'order.created', data), 0); assert.equal(p.publish('evt_2', 'order.shipped', data), 1); const got = []; assert.deepStrictEqual(p.deliver((req) => { got.push(req); return 200; }), { delivered: 3, retried: 0, dead: 0 }); const v1 = got.find((r) => r.url.includes('globex')); assert.deepStrictEqual(JSON.parse(v1.body), { id: 'evt_1', event: 'order.created', order_id: 'o_42', amount: '19.99', currency: 'EUR', customer_email: 'ana@x.io' }); assert.equal(v1.headers['webhook-signature'], 't=10,v1=' + createHmac('sha256', 'whsec_globex').update('10.' + v1.body).digest('hex')); assert.deepStrictEqual(JSON.parse(got[0].body), { id: 'evt_1', type: 'order.created', data }); assert.equal(got[0].headers['webhook-id'], 'evt_1'); assert.deepStrictEqual(plain(p.deliveries('s1')), [{ eventId: 'evt_1', status: 'delivered', attempts: 1 }, { eventId: 'evt_2', status: 'delivered', attempts: 1 }]); assert.deepStrictEqual(p.deliver(() => 200), { delivered: 0, retried: 0, dead: 0 });`),
        t('retries, dead letters, redrive, inactive', `${DB} let clock = 0; const p = mod.createWebhookPlatform(db, { now: () => clock, maxAttempts: 2, baseMs: 1000, capMs: 10000 }); p.init(); p.subscribe({ id: 's1', ownerId: 'a', url: 'https://a.test', events: ['*'], secret: 'x' }); p.subscribe({ id: 's2', ownerId: 'b', url: 'https://b.test', events: ['*'], secret: 'y' }); p.publish('e1', 'order.created', {}); p.deactivate('s2'); assert.equal(p.publish('e2', 'order.created', {}), 1); assert.deepStrictEqual(p.deliver(() => 500), { delivered: 0, retried: 2, dead: 0 }); clock = 999; assert.deepStrictEqual(p.deliver(() => 500), { delivered: 0, retried: 0, dead: 0 }); clock = 1000; assert.deepStrictEqual(p.deliver(() => { throw new Error('down'); }), { delivered: 0, retried: 0, dead: 2 }); assert.deepStrictEqual(plain(p.deliveries('s1')), [{ eventId: 'e1', status: 'dead', attempts: 2 }, { eventId: 'e2', status: 'dead', attempts: 2 }]); assert.deepStrictEqual(plain(p.deliveries('s2')), [{ eventId: 'e1', status: 'pending', attempts: 0 }], 'inactive subscription is skipped'); clock = 5000; assert.equal(p.redrive('s1'), 2); assert.deepStrictEqual(p.deliver(() => 202), { delivered: 2, retried: 0, dead: 0 }); assert.equal(count('delivery_attempts'), 6);`),
        t("backoff is capped, redrive uses now(), and a deactivated subscription gets nothing new", `${DB} let clock = 0; const p = mod.createWebhookPlatform(db, { now: () => clock, maxAttempts: 4, baseMs: 1000, capMs: 1500 }); p.init(); p.subscribe({ id: 'a', ownerId: 'o', url: 'https://a.test', events: ['invoice.paid'], secret: 's' }); assert.equal(p.publish('e1', 'invoice.paid', { n: 1 }), 1); assert.equal(p.publish('e2', 'order.created', {}), 0); const runs = []; for (const t of [0, 1000, 2500, 4000]) { clock = t; runs.push(p.deliver(() => 503)); } assert.deepStrictEqual(runs, [{ delivered: 0, retried: 1, dead: 0 }, { delivered: 0, retried: 1, dead: 0 }, { delivered: 0, retried: 1, dead: 0 }, { delivered: 0, retried: 0, dead: 1 }]); clock = 9000; assert.equal(p.redrive('a'), 1); assert.equal(db.prepare('SELECT next_attempt_at FROM deliveries').get().next_attempt_at, 9000); p.deactivate('a'); assert.equal(p.publish('e3', 'invoice.paid', {}), 0); assert.deepStrictEqual(p.deliver(() => 200), { delivered: 0, retried: 0, dead: 0 }); assert.deepStrictEqual(plain(p.deliveries('a')), [{ eventId: 'e1', status: 'pending', attempts: 0 }]);`),
      ],
      hints: [
        'Reuse matches(), signWebhook() and versionPayload() as module-level helpers.',
        'deliver(): join deliveries, events and subscriptions, filter s.active = 1, then the deliverDue bookkeeping per row.',
        'Read now() once per deliver() call so every signature in a run shares a timestamp.',
      ],
      skills: ['system-design', 'reliability'],
      explanation:
        'This is the core of a production webhook system: an outbox-style delivery log written atomically with the event, signed and versioned requests, exponential backoff, a dead-letter state with customer-driven redrive, and a full attempt history. Every piece is a durable row, so a worker crash loses nothing and support can answer "what happened to my webhook?" with a query.',
    }),
    codeEx({
      slug: 'webhook-receiver',
      title: 'A receiver that survives at-least-once delivery',
      reviewOf: ref(M, 'webhooks-delivery', 'webhook-challenge'),
      prompt:
        'Now switch sides: you are the **customer** receiving these webhooks (plain JS, no database).\n\n' +
        "Export `createWebhookReceiver({ secret, nowSec, toleranceSec, handle })` returning `{ receive(request), processed() }`. `request` is `{ headers, body }` with the `webhook-id` and `webhook-signature` headers from this lesson. `receive` returns an HTTP-style result:\n" +
        '- `{ status: 401 }` if the signature header is malformed, does not verify, or its timestamp is outside `toleranceSec` of `nowSec()` (restated: header `t=<digits>,v1=<64 hex>`, HMAC-SHA256 of `t + \'.\' + body`, constant-time compare);\n' +
        "- `{ status: 200, duplicate: true }` if this `webhook-id` was already processed (do not call `handle`);\n" +
        '- otherwise call `handle(JSON.parse(body))`; if it throws return `{ status: 500 }` (not marked processed, so the sender retries); else mark the id processed and return `{ status: 200, duplicate: false }`.\n' +
        '`processed()` returns how many distinct ids were processed.',
      starter: S('createWebhookReceiver({ secret, nowSec, toleranceSec, handle })'),
      solution: code`
        import { createHmac, timingSafeEqual } from 'node:crypto';
        export function createWebhookReceiver({ secret, nowSec, toleranceSec, handle }) {
          const seen = new Set();
          const verify = (header, body) => {
            const m = /^t=(\\d+),v1=([0-9a-f]{64})$/.exec(header ?? '');
            if (!m) return false;
            const ts = Number(m[1]);
            if (Math.abs(nowSec() - ts) > toleranceSec) return false;
            return timingSafeEqual(createHmac('sha256', secret).update(ts + '.' + body).digest(), Buffer.from(m[2], 'hex'));
          };
          return {
            receive({ headers, body }) {
              if (!verify(headers['webhook-signature'], body)) return { status: 401 };
              const id = headers['webhook-id'];
              if (seen.has(id)) return { status: 200, duplicate: true };
              try {
                handle(JSON.parse(body));
              } catch {
                return { status: 500 };
              }
              seen.add(id);
              return { status: 200, duplicate: false };
            },
            processed: () => seen.size,
          };
        }
      `,
      tests: [
        t('verifies and dedupes', `const { createHmac } = await import('node:crypto'); const sign = (secret, ts, body) => 't=' + ts + ',v1=' + createHmac('sha256', secret).update(ts + '.' + body).digest('hex'); assert.equal(typeof mod.createWebhookReceiver, 'function', 'export createWebhookReceiver'); let now = 1000; const handled = []; const r = mod.createWebhookReceiver({ secret: 'whsec_acme', nowSec: () => now, toleranceSec: 300, handle: (e) => handled.push(e.id) }); const body = JSON.stringify({ id: 'evt_1', type: 'order.created', data: {} }); const req = { headers: { 'webhook-id': 'evt_1', 'webhook-signature': sign('whsec_acme', 990, body) }, body }; assert.deepStrictEqual(r.receive(req), { status: 200, duplicate: false }); assert.deepStrictEqual(r.receive(req), { status: 200, duplicate: true }); assert.deepStrictEqual(handled, ['evt_1']); assert.equal(r.processed(), 1);`),
        t('rejects forgeries, replays and handler failures', `const { createHmac } = await import('node:crypto'); const sign = (secret, ts, body) => 't=' + ts + ',v1=' + createHmac('sha256', secret).update(ts + '.' + body).digest('hex'); let now = 1000; let fail = true; const r = mod.createWebhookReceiver({ secret: 'whsec_acme', nowSec: () => now, toleranceSec: 300, handle: () => { if (fail) throw new Error('db down'); } }); const body = '{\"id\":\"evt_2\"}'; assert.deepStrictEqual(r.receive({ headers: { 'webhook-id': 'evt_2', 'webhook-signature': sign('wrong', 1000, body) }, body }), { status: 401 }); assert.deepStrictEqual(r.receive({ headers: { 'webhook-id': 'evt_2', 'webhook-signature': sign('whsec_acme', 1000, body) }, body: '{\"id\":\"evt_3\"}' }), { status: 401 }); assert.deepStrictEqual(r.receive({ headers: { 'webhook-id': 'evt_2', 'webhook-signature': sign('whsec_acme', 600, body) }, body }), { status: 401 }, 'too old'); assert.deepStrictEqual(r.receive({ headers: { 'webhook-id': 'evt_2' }, body }), { status: 401 }); const good = { headers: { 'webhook-id': 'evt_2', 'webhook-signature': sign('whsec_acme', 1000, body) }, body }; assert.deepStrictEqual(r.receive(good), { status: 500 }); assert.equal(r.processed(), 0); fail = false; assert.deepStrictEqual(r.receive(good), { status: 200, duplicate: false }); assert.equal(r.processed(), 1);`),
        t("the tolerance edge is accepted, beyond it is not, a truncated signature is malformed, and ids count separately", "const { createHmac } = await import('node:crypto'); const sign = (secret, ts, body) => 't=' + ts + ',v1=' + createHmac('sha256', secret).update(ts + '.' + body).digest('hex'); const now = 5000; const r = mod.createWebhookReceiver({ secret: 'k', nowSec: () => now, toleranceSec: 60, handle: () => {} }); const b1 = JSON.stringify({ id: 'a' }); const b2 = JSON.stringify({ id: 'b' }); assert.deepStrictEqual(r.receive({ headers: { 'webhook-id': 'a', 'webhook-signature': sign('k', 4940, b1) }, body: b1 }), { status: 200, duplicate: false }, 'exactly at the tolerance edge is accepted'); assert.deepStrictEqual(r.receive({ headers: { 'webhook-id': 'b', 'webhook-signature': sign('k', 5061, b2) }, body: b2 }), { status: 401 }, 'a future timestamp beyond tolerance is rejected'); assert.deepStrictEqual(r.receive({ headers: { 'webhook-id': 'b', 'webhook-signature': sign('k', 5060, b2).slice(0, -1) }, body: b2 }), { status: 401 }, 'a signature must be 64 hex characters'); assert.deepStrictEqual(r.receive({ headers: { 'webhook-id': 'b', 'webhook-signature': sign('k', 5060, b2) }, body: b2 }), { status: 200, duplicate: false }); assert.equal(r.processed(), 2);"),
      ],
      hints: ['Verify first; an unverified request must not touch your dedupe set.', 'Mark the id processed only after handle succeeds.'],
      skills: ['idempotency', 'tokens'],
      explanation:
        'Seeing the receiver side explains the sender\'s design: signatures and timestamps let customers trust the request, webhook-id lets them dedupe at-least-once delivery, and a 500 from a failed handler is exactly what makes the sender\'s retry schedule useful. In production the seen-set lives in the receiver\'s database, written in the same transaction as the side effect.',
    }),
    writtenEx({
      slug: 'review-webhook-pr',
      title: 'Design review: public API and webhooks PR',
      format: 'pr-review',
      difficulty: 2,
      skills: ['system-design', 'reliability'],
      prompt: code`
        A PR launches the public API and webhooks for 3,000 customer integrations:

        \`\`\`js
        // auth middleware
        const row = await db.get('SELECT * FROM api_keys WHERE key = ?', req.get('x-api-key'));
        if (!row) return res.status(401).json({ error: 'invalid key ' + req.get('x-api-key') });

        // rate limit: 100 requests per minute per IP, counters in this process's memory
        // order update handler
        await db.run('UPDATE orders SET status = ? WHERE id = ?', req.body.status, req.params.id);
        for (const sub of await db.all('SELECT * FROM webhooks WHERE owner_id = ?', row.owner_id)) {
          try {
            await fetch(sub.url, { method: 'POST', body: JSON.stringify(order) });   // 10 s timeout
          } catch (e) {
            setTimeout(() => fetch(sub.url, { method: 'POST', body: JSON.stringify(order) }), 1000);
          }
        }
        res.json(order);
        \`\`\`

        The API runs on 6 servers behind a load balancer. Write a review: defects with concrete failure scenarios, and the design you would accept.
      `,
      starter: 'Defects:\n\nAccepted design:\n\nTests I would require:\n',
      solution: code`
        Defects:
        1. Raw keys in the database (WHERE key = ?): a leaked backup hands out working keys for 3,000 integrations. Store a public prefix plus SHA-256 of the secret, look up by prefix, compare with timingSafeEqual; support expiry, revocation, scopes, rotation with a grace period, last_used_at.
        2. The 401 echoes the presented key into the response (and likely the logs). Return a generic error and log only the prefix.
        3. Authorization: the update handler does not scope the order to row.owner_id or check a scope like orders:write; any key can update any order by id.
        4. Rate limiting per IP in process memory: customers behind shared NATs throttle each other, one customer spreading over IPs evades it, and with 6 servers each key effectively gets 6x the limit. Limit per key and plan with a token bucket in a shared store (or split the budget per node), return 429 with Retry-After and rate-limit headers.
        5. Webhooks sent inline in the request: a slow receiver (10 s timeout each) blocks the API response; several subscriptions multiply it. A crash after the UPDATE loses the events entirely. Write events and deliveries in the same transaction as the order update (outbox) and deliver from a worker.
        6. Retry is one setTimeout in memory: lost on deploy, no backoff, no limit, no log. Persist deliveries with attempts, next_attempt_at using exponential backoff with jitter and a cap, a dead state after N attempts, a delivery log and a redrive button.
        7. No signature, no timestamp, no event id, no versioning: receivers cannot verify the sender, cannot reject replays, cannot dedupe at-least-once delivery, and any payload change breaks integrations. Sign t.body with HMAC-SHA256 per subscription secret, send webhook-id, pin a payload version per subscription.
        8. No event filtering: every subscription gets every change; subscriptions should declare event patterns.
        Accepted design: keys = prefix + hashed secret with scopes; per-key token buckets by plan in a shared store; handlers scope by owner; the order update, its event and its deliveries commit together; a worker sends signed, versioned payloads with backoff, logs attempts, dead-letters after N failures; customers see logs and redrive.
        Tests: a leaked DB dump cannot authenticate; a key cannot update another owner's order; per-key limit holds across servers; a crash between commit and send still delivers; signature verification and replay rejection; retries follow the schedule and stop at the cap; duplicate publish creates no duplicate deliveries.
      `,
      rubric: rubric([
        ['key-storage', 'Requires hashed secrets with a public prefix, constant-time comparison, and no echoing of keys in responses or logs.'],
        ['authz-scopes', 'Flags the missing owner scoping and scopes on the update handler.'],
        ['rate-limits', 'Explains why per-IP in-memory limits fail across NATs and 6 servers, and proposes per-key, per-plan buckets in a shared store with 429 and Retry-After.'],
        ['outbox-delivery', 'Moves webhooks out of the request into an atomically written delivery log processed by a worker.'],
        ['retries-dlq', 'Requires persisted retries with exponential backoff and a cap, a dead-letter state, attempt logs and redrive.'],
        ['signing-versioning', 'Requires HMAC signatures with timestamps, an event id for dedupe, event filters and versioned payloads.'],
      ]),
      hints: ['Ask what a database backup is worth to an attacker.', 'What happens to the setTimeout retry during a deploy?'],
      explanation:
        'A public API platform turns internal shortcuts into other companies\' outages. Every defect in this PR maps to an exercise in this module: hashed prefixed keys, scopes, per-key buckets, the delivery log written with the event, backoff and dead letters, and signed, versioned payloads.',
    }),
  ],
);

export default module_(M, 'Case study: webhooks and public API platform', [keys, webhooks]);
