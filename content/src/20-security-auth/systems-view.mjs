import { lesson, codeEx, fnEx, quiz, outputEx, writtenEx, variants, code } from '../_lib.mjs';
import { createHash, createHmac } from 'node:crypto';

// ---------- Lesson: systems-view ----------
// Gateways, keyrings, tenants, and audit logs are SIMULATED as pure functions
// over plain objects. The tenant-scoping drill runs REAL SQL in an in-memory
// node:sqlite database. Token vectors are computed at BUILD TIME with the same
// recipe the reference solutions use: fixed payloads, fixed keys.

const ID = 'security-auth/classic-vulns/systems-view';

const enc = (obj) => Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
const sig = (kid, body, key) => createHmac('sha256', key).update(kid + '.' + body).digest('base64url');
const tok = (payload, kid, key) => {
  const body = enc(payload);
  return kid + '.' + body + '.' + sig(kid, body, key);
};
const sha256hex = (s) => createHash('sha256').update(s).digest('hex');

const KEYRING = {
  k3: { key: 'key-three', status: 'primary' },
  k2: { key: 'key-two', status: 'verify-only' },
  k1: { key: 'key-one', status: 'revoked' },
};
const P_ACME = { sub: 'user-7', tenant: 'acme', exp: 5000 };
const T_K3 = tok(P_ACME, 'k3', 'key-three');
const T_K2 = tok({ sub: 'user-8', tenant: 'acme', exp: 5000 }, 'k2', 'key-two');
const T_K1 = tok({ sub: 'user-9', tenant: 'acme', exp: 5000 }, 'k1', 'key-one');
const T_UNKNOWN = tok(P_ACME, 'k9', 'key-nine');
// forgery: admin-ish payload with a signature copied from a real token
const T_TAMPERED = 'k3.' + enc({ sub: 'user-1', tenant: 'globex', exp: 5000 }) + '.' + T_K3.split('.')[2];
// right kid, wrong key (an attacker guessing)
const T_WRONGKEY = tok(P_ACME, 'k3', 'not-the-key');
const T_GLOBEX = tok({ sub: 'user-2', tenant: 'globex', exp: 5000 }, 'k3', 'key-three');
const T_EXPIRED = tok({ sub: 'user-7', tenant: 'acme', exp: 1000 }, 'k3', 'key-three');
const T_NOEXP = tok({ sub: 'svc-1', tenant: 'acme' }, 'k2', 'key-two');

const TOKEN_MD =
  'Token format (the two-part token from *Build a Signed Token*, plus a key id in front):\n\n```text\nkid + "." + base64url(JSON payload) + "." + base64url(HMAC-SHA256(kid + "." + body, key))\n```\n\nwhere `body` is the base64url payload segment. The kid is covered by the signature, so an attacker cannot point a token at a different key.';
const KEYRING_MD =
  "A keyring maps each kid to `{ key, status }`, where status is `'primary'` (signs new tokens and verifies), `'verify-only'` (verifies tokens issued before the last rotation) or `'revoked'` (accepted for nothing).";

const VERIFY_SRC = code`
  function verifyWithKeyring(token, keyring) {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [kid, body, signature] = parts;
    const entry = Object.hasOwn(keyring, kid) ? keyring[kid] : undefined;
    if (!entry || entry.status === 'revoked') return null;
    const expected = createHmac('sha256', entry.key).update(kid + '.' + body).digest('base64url');
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    try {
      const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
      return payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : null;
    } catch {
      return null;
    }
  }
`;

const NOTES_SEED = `
CREATE TABLE notes (id INTEGER PRIMARY KEY, tenant_id TEXT NOT NULL, title TEXT NOT NULL);
INSERT INTO notes (id, tenant_id, title) VALUES
  (1, 'acme', 'Acme roadmap'),
  (2, 'globex', 'Globex salaries'),
  (3, 'acme', 'Acme on-call');
`.trim();
const DB_SETUP = `
process.removeAllListeners('warning');
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec(${JSON.stringify(NOTES_SEED)});
`;

const GENESIS = '0'.repeat(64);
const appendAuditRef = (log, event) => {
  const prev = log.length ? log[log.length - 1].hash : GENESIS;
  return [...log, { event, prev, hash: sha256hex(prev + JSON.stringify(event)) }];
};
const LOG2 = appendAuditRef(appendAuditRef([], { actor: 'u1', action: 'login' }), { actor: 'u1', action: 'export' });
const LOG3 = appendAuditRef(LOG2, { actor: 'admin', action: 'delete-user' });
const LOG3_EDITED = LOG3.map((e, i) => (i === 1 ? { ...e, event: { actor: 'u1', action: 'view' } } : e));
const LOG3_DROPPED = [LOG3[0], LOG3[2]];

const systemsLesson = lesson(
  'systems-view',
  'Systems view: security and auth at scale',
  `
## Security when there are many services

In this course you secured one server: you validated input, verified a signed token, checked roles and ownership, and rate-limited logins. Real products run dozens of services behind an **API gateway**, serve many customer organizations (**tenants**) from shared databases, and must rotate keys without logging everyone out. The core techniques are the same. What changes is *where* each check happens and *what happens when a secret has to change*. (The gateway, keyrings and audit logs here are **simulated** with pure functions. The tenant-scoping drill runs real SQL against \`node:sqlite\`.)

- **Verify once at the edge, and never trust identity from outside.** The gateway verifies the bearer token (\`authenticate\` from *Build a Signed Token*) and forwards the identity to internal services as headers like \`x-user-id\`. That only works if the gateway first **deletes** any such headers the client sent. Otherwise anyone can type \`x-user-id: admin\`.
- **Keys rotate.** A signing key has to be replaced on a schedule or after a leak. Tokens carry a **key id** (\`kid\`), and verifiers keep a **keyring**: one primary key signs new tokens, and the previous key stays *verify-only* until every token it signed has expired.
- **Tenants are isolated by the data layer.** Every query is scoped with \`tenant_id = ?\` taken from the verified token, the same idea as the ownership checks from *Ownership and Guard Middleware*, raised from "this user's note" to "this organization's data".
- **Limits are per tenant.** A per-tenant rate limit (the \`fixedWindow\` from *CSRF, Redirects, and Rate Limits*, keyed by tenant) stops one noisy customer from exhausting capacity for everyone else.
- **Evidence is tamper-evident.** An audit log built as a hash chain (from *Hashes and Digests*) makes silent edits detectable.

### Worked example: verifying with a keyring

~~~js
function verifyWithKeyring(token, keyring) {
  const [kid, body, signature, extra] = token.split('.');
  if (!signature || extra !== undefined) return null;            // 1. exactly 3 parts
  const entry = keyring[kid];
  if (!entry || entry.status === 'revoked') return null;         // 2. known, usable key
  const expected = createHmac('sha256', entry.key)
    .update(kid + '.' + body).digest('base64url');               // 3. kid is signed too
  if (signature !== expected) return null;                       //    (use timingSafeEqual)
  return JSON.parse(Buffer.from(body, 'base64url').toString());  // 4. only now parse
}
~~~

Step 1 rejects anything that is not exactly three segments. Step 2 looks up the key named by the token. An unknown kid or a revoked key fails closed, which is how a leaked key is shut off everywhere at once. Step 3 signs \`kid + '.' + body\`, so changing the kid to point at a different key breaks the signature. Step 4 parses only after the signature check, the rule from the signed-token lesson. In real code, wrap the parse in try/catch and compare signatures in constant time (\`constantTimeEqual\` from *HMAC, Salts, and Safe Comparison*).

### Common mistakes

- Forwarding client-supplied \`x-user-id\` or \`x-tenant-id\` headers through the gateway untouched.
- Rotating a key by deleting the old one, which logs out every user at once. Or keeping old keys forever, so a leaked key never stops working.
- Reading the tenant id from the request body or URL instead of the verified token.
- One global rate limit, so a single tenant's traffic spike becomes everyone's outage.
`,
  [
    quiz({
      slug: 'quiz-gateway-headers',
      prompt:
        'The gateway verifies tokens and adds `x-user-id` for internal services, which trust that header. What must the gateway also do for this to be safe?',
      options: [
        'Delete any identity headers (such as x-user-id) that arrived from the client before adding its own',
        'Nothing; internal services are on a private network',
        'Lowercase all headers',
        'Base64-encode the x-user-id value',
      ],
      answer: 0,
      skills: ['system-design', 'authorization'],
      hints: ['What happens when a client sends `x-user-id: admin` and the gateway only adds headers?'],
      explanation:
        'Trusting a header is only safe if the gateway is the sole author of that header. A client can send any header, so the gateway must strip inbound identity headers and then set them from the verified token. It is the trust-boundary rule from the first module of this course: data crossing the boundary is untrusted until verified.',
    }),
    quiz({
      slug: 'quiz-key-rotation',
      prompt:
        'Tokens live for 1 hour. You rotate the signing key from k2 to k3 at 12:00. What should happen to k2?',
      options: [
        'Keep k2 verify-only until at least 13:00 (when the last k2 tokens expire), then revoke it',
        'Delete k2 at 12:00',
        'Keep k2 as a primary key forever',
        'Re-sign all existing tokens with k3',
      ],
      answer: 0,
      skills: ['system-design', 'tokens'],
      hints: ['Some users received a k2-signed token at 11:59.'],
      explanation:
        'Deleting k2 at once would invalidate every token issued in the last hour, logging everyone out. Keeping it forever means a leaked k2 never stops working. Verify-only for exactly one token lifetime is the overlap that makes rotation invisible to users. After a known leak, you revoke immediately and accept the forced re-login.',
    }),
    quiz({
      slug: 'quiz-tenant-source',
      prompt:
        'In a multi-tenant API, `GET /notes/42` must return the note only if it belongs to the caller\'s organization. Where should the tenant id in the query come from?',
      options: [
        'The verified token (or the gateway header derived from it), added to every query as `AND tenant_id = ?`',
        'A `tenantId` query parameter the client sends',
        'The note itself: load it, then return it',
        'The client\'s IP address',
      ],
      answer: 0,
      skills: ['system-design', 'authorization'],
      hints: ['Which of these can the attacker not edit?'],
      explanation:
        'Anything in the URL, body or query string is attacker-controlled, and asking for note 42 with another tenant\'s id is the IDOR attack from *Ownership and Guard Middleware* at organization scale. The verified token is the only source the client cannot forge. Scoping in the SQL itself means a forgotten check in one handler cannot leak another tenant\'s rows.',
    }),
    quiz({
      slug: 'quiz-revocation-scale',
      prompt:
        'Stateless signed tokens are verified by 50 services without a database lookup. A user\'s laptop is stolen. What is a common way to cut off their token quickly?',
      options: [
        'Short token lifetimes plus a small denylist of revoked token ids (jti) that every verifier checks until those tokens expire',
        'Change the user\'s password; old tokens stop working automatically',
        'Nothing can be done until the token expires',
        'Delete the user from the database',
      ],
      answer: 0,
      skills: ['system-design', 'tokens'],
      hints: ['A signature stays valid until exp. What extra check could each verifier do cheaply?'],
      explanation:
        'A valid signature stays valid until the token expires, so stateless tokens need help to be revoked. Short lifetimes bound the damage, and a denylist of revoked jtis covers the gap. The denylist stays small because an entry can be removed once its token has expired anyway. This is the revocation trade-off from *Sessions as Pure Functions*, at fleet scale.',
    }),
    outputEx({
      slug: 'output-strip-headers',
      code: code`
        const inbound = { Host: 'acme.app.test', 'X-User-Id': 'admin', authorization: 'Bearer t', 'x-tenant-id': 'globex', Accept: 'json' };
        const safe = Object.fromEntries(
          Object.entries(inbound)
            .map(([k, v]) => [k.toLowerCase(), v])
            .filter(([k]) => !k.startsWith('x-user-') && !k.startsWith('x-tenant-')),
        );
        console.log(Object.keys(safe).join(','));
        console.log({ ...safe, 'x-user-id': 'user-7', 'x-tenant-id': 'acme' }['x-user-id']);
      `,
      skills: ['system-design'],
      hints: ['Keys are lowercased first, so `X-User-Id` becomes `x-user-id` and is filtered out.'],
      explanation:
        'Lowercasing before filtering matters: HTTP header names are case-insensitive, so a filter that only checks `x-user-id` would let `X-User-Id: admin` through. After stripping, the gateway adds identity from the verified token, so internal services see `user-7` no matter what the client claimed.',
    }),
    outputEx({
      slug: 'output-rotation-trace',
      code: code`
        let ring = { k1: 'primary' };
        const rotate = (ring, kid) => {
          const next = {};
          for (const [k, s] of Object.entries(ring)) next[k] = s === 'primary' ? 'verify-only' : 'revoked';
          next[kid] = 'primary';
          return next;
        };
        ring = rotate(ring, 'k2');
        console.log(JSON.stringify(ring));
        ring = rotate(ring, 'k3');
        console.log(JSON.stringify(ring));
      `,
      skills: ['tokens'],
      hints: ['Each rotation demotes primary to verify-only and verify-only to revoked.'],
      explanation:
        'After the first rotation, k1 still verifies older tokens while k2 signs new ones. After the second, k1 is revoked, k2 is verify-only and k3 is primary. At any moment at most two keys are accepted, which bounds how long a leaked old key stays useful.',
    }),
    ...variants(
      [
        {
          slug: 'sign-with-kid',
          title: 'Sign with the primary key',
          fn: 'signWithKid',
          prompt: `Export \`signWithKid(payload, keyring)\` that signs \`payload\` with the keyring's single \`'primary'\` key, using its kid. If no key is primary, throw an Error.\n\n${TOKEN_MD}\n\n${KEYRING_MD}\n\nImport \`createHmac\` from \`node:crypto\`.`,
          starter: "import { createHmac } from 'node:crypto';\n\nexport function signWithKid(payload, keyring) {\n  // find the primary kid, encode the payload, sign kid + '.' + body\n}\n",
          solution: code`
            import { createHmac } from 'node:crypto';
            export function signWithKid(payload, keyring) {
              const kid = Object.keys(keyring).find((k) => keyring[k].status === 'primary');
              if (!kid) throw new Error('no primary key');
              const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
              const signature = createHmac('sha256', keyring[kid].key).update(kid + '.' + body).digest('base64url');
              return kid + '.' + body + '.' + signature;
            }
          `,
          cases: [
            { args: [P_ACME, KEYRING], expect: T_K3 },
            { args: [{ sub: 'svc-1', tenant: 'acme' }, { k2: { key: 'key-two', status: 'primary' } }], expect: tok({ sub: 'svc-1', tenant: 'acme' }, 'k2', 'key-two') },
          ],
          hint: 'Find the primary kid with Object.keys(...).find. The HMAC input is the kid, a dot, and the body, not the body alone.',
          why: 'Only the primary key signs, so every new token moves to the new key the moment rotation happens, while older tokens keep verifying. Including the kid in the signed bytes binds the token to its key: changing the kid header to point at a weaker or revoked key breaks the signature. Throwing when there is no primary key fails loudly at startup instead of issuing unsigned tokens.',
          skills: ['tokens'],
        },
        {
          slug: 'verify-with-keyring',
          title: 'Verify against a keyring',
          fn: 'verifyWithKeyring',
          reviewOf: `${ID}/gateway-auth`,
          prompt: `Export \`verifyWithKeyring(token, keyring)\` returning the payload object, or \`null\` if anything is wrong: not exactly 3 segments, unknown kid, revoked key, signature mismatch, or a body that is not a JSON object. Accept tokens signed by \`'primary'\` and \`'verify-only'\` keys. Compare signatures with \`timingSafeEqual\` (check lengths first).\n\n${TOKEN_MD}\n\n${KEYRING_MD}`,
          starter: "import { createHmac, timingSafeEqual } from 'node:crypto';\n\nexport function verifyWithKeyring(token, keyring) {\n  // structure -> key lookup -> signature -> parse\n}\n",
          solution: `import { createHmac, timingSafeEqual } from 'node:crypto';\nexport ${VERIFY_SRC}\n`,
          cases: [
            { args: [T_K3, KEYRING], expect: P_ACME },
            { args: [T_K2, KEYRING], expect: { sub: 'user-8', tenant: 'acme', exp: 5000 } },
            { args: [T_K1, KEYRING], expect: null },
            { args: [T_UNKNOWN, KEYRING], expect: null },
            { args: [T_TAMPERED, KEYRING], expect: null },
            { args: [T_WRONGKEY, KEYRING], expect: null },
            { args: ['k3.only-two', KEYRING], expect: null },
            { args: ['constructor.e30.x', KEYRING], expect: null },
          ],
          hint: 'Look the kid up with Object.hasOwn so a kid like "constructor" cannot find a prototype property. Check the signature before parsing.',
          hint2: "Order: split into exactly 3 parts, look the kid up with Object.hasOwn, reject a revoked key, recompute the HMAC over kid + \".\" + body, compare with timingSafeEqual on equal-length buffers, and only then JSON.parse the body.",
          why: 'This is `verifyToken` from *Build a Signed Token* with one extra lookup: the kid selects the key, and the key\'s status decides whether it may verify at all. Revoked and unknown kids fail closed, which is how one keyring update shuts off a leaked key across every service. The `constructor` case is a reminder that lookups by attacker-chosen names should use own properties only.',
          skills: ['tokens', 'system-design'],
        },
        {
          slug: 'rotate-keyring',
          title: 'Rotate a keyring',
          fn: 'rotateKeyring',
          prompt:
            "Export `rotateKeyring(keyring, newKid, newKey)` returning a NEW keyring (do not mutate the input): the current `'primary'` becomes `'verify-only'`, any current `'verify-only'` becomes `'revoked'`, revoked keys stay revoked, and `newKid` is added as `{ key: newKey, status: 'primary' }`. If `newKid` already exists, throw an Error (reusing a kid would make old tokens ambiguous).",
          starter: 'export function rotateKeyring(keyring, newKid, newKey) {\n  // copy every entry with its new status, then add the new primary\n}\n',
          solution: code`
            export function rotateKeyring(keyring, newKid, newKey) {
              if (Object.hasOwn(keyring, newKid)) throw new Error('kid already used: ' + newKid);
              const next = {};
              for (const [kid, entry] of Object.entries(keyring)) {
                const status = entry.status === 'primary' ? 'verify-only' : 'revoked';
                next[kid] = { ...entry, status };
              }
              next[newKid] = { key: newKey, status: 'primary' };
              return next;
            }
          `,
          cases: [
            {
              args: [KEYRING, 'k4', 'key-four'],
              expect: {
                k3: { key: 'key-three', status: 'verify-only' },
                k2: { key: 'key-two', status: 'revoked' },
                k1: { key: 'key-one', status: 'revoked' },
                k4: { key: 'key-four', status: 'primary' },
              },
            },
            { args: [{ a: { key: 'A', status: 'primary' } }, 'b', 'B'], expect: { a: { key: 'A', status: 'verify-only' }, b: { key: 'B', status: 'primary' } } },
            { args: [{}, 'first', 'F'], expect: { first: { key: 'F', status: 'primary' } } },
          ],
          hint: 'Primary becomes verify-only, and everything else becomes revoked. Build a fresh object and spread each entry.',
          why: 'The rotation keeps exactly one key of overlap: tokens signed just before the rotation still verify with the demoted key, and the key from two rotations ago stops working. Scheduling rotations at least one token lifetime apart means no valid token is ever orphaned. Returning a new object (the immutable-update habit from *Roles and Permissions*) lets a deploy compare old and new keyrings before applying them.',
          skills: ['tokens', 'immutability'],
        },
        {
          slug: 'strip-identity-headers',
          title: 'Strip spoofable identity headers',
          fn: 'stripIdentityHeaders',
          prompt:
            "Export `stripIdentityHeaders(headers)` returning a NEW object with every header name lowercased, and with every header whose lowercased name starts with `x-user-` or `x-tenant-` removed. These are the internal identity headers only the gateway may set. Keep all other headers and their values.",
          starter: 'export function stripIdentityHeaders(headers) {\n  // lowercase names, drop x-user-* and x-tenant-*\n}\n',
          solution: code`
            export function stripIdentityHeaders(headers) {
              const out = {};
              for (const [name, value] of Object.entries(headers)) {
                const k = name.toLowerCase();
                if (k.startsWith('x-user-') || k.startsWith('x-tenant-')) continue;
                out[k] = value;
              }
              return out;
            }
          `,
          cases: [
            { args: [{ 'X-User-Id': 'admin', Accept: 'json' }], expect: { accept: 'json' } },
            { args: [{ 'x-tenant-id': 'globex', 'X-USER-ROLE': 'owner', authorization: 'Bearer t' }], expect: { authorization: 'Bearer t' } },
            { args: [{ 'x-username-hint': 'ada', 'x-request-id': 'r1' }], expect: { 'x-username-hint': 'ada', 'x-request-id': 'r1' } },
            { args: [{}], expect: {} },
          ],
          hint: 'Lowercase first, then check the prefix. Note that `x-username-hint` does not start with `x-user-`.',
          why: 'Header names are case-insensitive in HTTP, so the filter has to compare lowercased names or `X-USER-ROLE: owner` slips through. Matching on the prefix with its trailing dash removes the whole family of internal identity headers without catching unrelated names like `x-username-hint`. This one function is what makes "internal services trust the gateway headers" safe.',
          skills: ['system-design', 'crud-validation'],
        },
        {
          slug: 'can-access-tenant',
          title: 'Tenant access with support grants',
          fn: 'canAccessTenant',
          prompt:
            "Export `canAccessTenant(auth, tenantId, now)`. `auth` is the verified identity `{ tenantId, role, grants }`, where `grants` is an optional array of `{ tenantId, until }`. Return `true` if `auth.tenantId === tenantId`. Otherwise, return `true` only if `auth.role === 'support'` AND there is a grant for `tenantId` with `now < until` (time-limited, customer-approved support access). Everything else is `false`.",
          starter: 'export function canAccessTenant(auth, tenantId, now) {\n  // own tenant, or support with a live grant\n}\n',
          solution: code`
            export function canAccessTenant(auth, tenantId, now) {
              if (auth.tenantId === tenantId) return true;
              if (auth.role !== 'support') return false;
              return (auth.grants ?? []).some((g) => g.tenantId === tenantId && now < g.until);
            }
          `,
          cases: [
            { args: [{ tenantId: 'acme', role: 'member' }, 'acme', 0], expect: true },
            { args: [{ tenantId: 'acme', role: 'admin' }, 'globex', 0], expect: false },
            { args: [{ tenantId: 'staff', role: 'support', grants: [{ tenantId: 'globex', until: 2000 }] }, 'globex', 1999], expect: true },
            { args: [{ tenantId: 'staff', role: 'support', grants: [{ tenantId: 'globex', until: 2000 }] }, 'globex', 2000], expect: false },
            { args: [{ tenantId: 'staff', role: 'support', grants: [{ tenantId: 'globex', until: 2000 }] }, 'initech', 10], expect: false },
            { args: [{ tenantId: 'acme', role: 'member', grants: [{ tenantId: 'globex', until: 9999 }] }, 'globex', 10], expect: false },
          ],
          hint: 'An admin of one tenant is still not allowed into another. Grants only count for the support role, and expire at `until`.',
          hint2: "Same tenant: allow. Different tenant: allow only when role is 'support' and some grant names this tenant with now < until.",
          why: 'Tenant isolation is the outermost authorization check: being an admin inside acme gives no rights in globex. Support access is the controlled exception, and it is scoped to one tenant, limited in time with an injected `now`, and tied to a role. The last case shows why the role check matters: a grant that somehow appears on a member\'s identity must not open the door.',
          skills: ['authorization', 'system-design'],
        },
        {
          slug: 'tenant-rate-limit',
          title: 'Per-tenant rate limits',
          fn: 'tenantRateLimit',
          prompt:
            "Export `tenantRateLimit(state, tenantId, plan, now, plans)`. `plans` maps a plan name to `{ limit, windowMs }`. `state` maps tenant id to `{ windowStart, count }` and may be missing a tenant. Apply the `fixedWindow` rule from *CSRF, Redirects, and Rate Limits* to THIS tenant only: `windowStart = now - (now % windowMs)`; a new window starts `{ windowStart, count: 1 }` and is allowed; in the current window, allow only while `count < limit` (and increment); otherwise block and leave the state unchanged. Return `{ allowed, state }` with a NEW state object. Other tenants' entries are copied unchanged. An unknown plan blocks the request.",
          starter: 'export function tenantRateLimit(state, tenantId, plan, now, plans) {\n  // look up the plan, then fixedWindow on state[tenantId]\n}\n',
          solution: code`
            export function tenantRateLimit(state, tenantId, plan, now, plans) {
              const p = Object.hasOwn(plans, plan) ? plans[plan] : undefined;
              if (!p) return { allowed: false, state };
              const windowStart = now - (now % p.windowMs);
              const cur = state[tenantId];
              if (!cur || cur.windowStart !== windowStart) {
                return { allowed: true, state: { ...state, [tenantId]: { windowStart, count: 1 } } };
              }
              if (cur.count < p.limit) {
                return { allowed: true, state: { ...state, [tenantId]: { windowStart, count: cur.count + 1 } } };
              }
              return { allowed: false, state };
            }
          `,
          cases: [
            {
              args: [{}, 'acme', 'free', 100, { free: { limit: 2, windowMs: 1000 }, pro: { limit: 5, windowMs: 1000 } }],
              expect: { allowed: true, state: { acme: { windowStart: 0, count: 1 } } },
            },
            {
              args: [{ acme: { windowStart: 0, count: 2 }, globex: { windowStart: 0, count: 1 } }, 'acme', 'free', 900, { free: { limit: 2, windowMs: 1000 }, pro: { limit: 5, windowMs: 1000 } }],
              expect: { allowed: false, state: { acme: { windowStart: 0, count: 2 }, globex: { windowStart: 0, count: 1 } } },
            },
            {
              args: [{ acme: { windowStart: 0, count: 2 }, globex: { windowStart: 0, count: 2 } }, 'globex', 'pro', 900, { free: { limit: 2, windowMs: 1000 }, pro: { limit: 5, windowMs: 1000 } }],
              expect: { allowed: true, state: { acme: { windowStart: 0, count: 2 }, globex: { windowStart: 0, count: 3 } } },
            },
            {
              args: [{ acme: { windowStart: 0, count: 2 } }, 'acme', 'free', 1500, { free: { limit: 2, windowMs: 1000 } }],
              expect: { allowed: true, state: { acme: { windowStart: 1000, count: 1 } } },
            },
            {
              args: [{}, 'acme', 'enterprise', 5, { free: { limit: 2, windowMs: 1000 } }],
              expect: { allowed: false, state: {} },
            },
          ],
          hint: 'It is fixedWindow applied to state[tenantId], with limit and windowMs coming from plans[plan]. Spread the state to build the new object.',
          why: 'Keying the limiter by tenant is what isolates noisy neighbors: in the second and third cases acme is blocked while globex, on a bigger plan, keeps going. Limits that come from the plan turn rate limiting into a product feature, not only a defense. An unknown plan fails closed, the same rule as the authorization lessons: when in doubt, deny.',
          skills: ['rate-limiting', 'system-design'],
        },
        {
          slug: 'prune-denylist',
          title: 'Keep the revocation denylist small',
          fn: 'pruneDenylist',
          prompt:
            'Every verifier checks a denylist of revoked token ids: an array of `{ jti, exp }`, where `exp` is the revoked token\'s own expiry. Export `pruneDenylist(denylist, now)` returning a new array with only the entries whose token could still be presented, `exp > now`, in their original order. An entry whose `exp <= now` is safe to drop, because the expiry check already rejects that token.',
          starter: 'export function pruneDenylist(denylist, now) {\n  // keep entries whose token has not expired yet\n}\n',
          solution: code`
            export function pruneDenylist(denylist, now) {
              return denylist.filter((e) => e.exp > now);
            }
          `,
          cases: [
            { args: [[{ jti: 'a', exp: 100 }, { jti: 'b', exp: 500 }, { jti: 'c', exp: 300 }], 300], expect: [{ jti: 'b', exp: 500 }] },
            { args: [[{ jti: 'a', exp: 100 }], 99], expect: [{ jti: 'a', exp: 100 }] },
            { args: [[], 1], expect: [] },
          ],
          hint: 'The boundary matches isExpired from *Build a Signed Token*: a token with exp <= now is already rejected.',
          why: 'The denylist only has to cover the window between revocation and natural expiry. After that, the exp check does the job. Pruning by the token\'s own exp keeps the list small enough to copy to every gateway, which is what makes "short-lived tokens plus a denylist" practical at scale. The boundary matches the `exp <= now` rule exactly, so no token is ever unprotected.',
          skills: ['tokens'],
        },
        {
          slug: 'secrets-due',
          title: 'Find secrets due for rotation',
          fn: 'secretsDue',
          prompt:
            'Export `secretsDue(secrets, now, maxAgeMs)` where each secret is `{ name, createdAt }`. Return the sorted names of secrets whose age (`now - createdAt`) is `>= maxAgeMs`. A rotation job runs this daily and opens a ticket for each name.',
          starter: 'export function secretsDue(secrets, now, maxAgeMs) {\n  // filter by age, map to names, sort\n}\n',
          solution: code`
            export function secretsDue(secrets, now, maxAgeMs) {
              return secrets.filter((s) => now - s.createdAt >= maxAgeMs).map((s) => s.name).sort();
            }
          `,
          cases: [
            { args: [[{ name: 'stripe-key', createdAt: 0 }, { name: 'db-password', createdAt: 500 }, { name: 'jwt-k3', createdAt: 100 }], 1000, 900], expect: ['jwt-k3', 'stripe-key'] },
            { args: [[{ name: 'a', createdAt: 10 }], 10, 0], expect: ['a'] },
            { args: [[{ name: 'fresh', createdAt: 999 }], 1000, 90], expect: [] },
          ],
          nudge: "A secret's age is now - createdAt. Keep the ones whose age has reached the limit, then sort their names.",
          hint: 'The age at exactly maxAgeMs counts as due (>=). Sort the names for a stable report.',
          why: 'Rotation only happens reliably when something checks for it. An injected `now` makes the job testable at the exact boundary, the same discipline as `isExpired`. Rotating on a schedule limits how long a quietly leaked secret stays useful, and it keeps the rotation process practiced, so an emergency rotation after a known leak is routine instead of a scramble.',
          skills: ['system-design'],
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: p.prompt,
          fn: p.fn,
          difficulty: 2,
          starter: p.starter,
          solution: p.solution,
          cases: p.cases,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
          skills: p.skills,
          reviewOf: p.reviewOf,
        })
    ),
    codeEx({
      slug: 'find-note-scoped',
      title: 'Tenant-scoped query (real SQL)',
      difficulty: 2,
      skills: ['authorization', 'injection-defense'],
      prompt: `Export \`findNote(db, auth, id)\` returning \`{ id, title }\` for the note with that id ONLY if it belongs to \`auth.tenantId\`, else \`null\`. Scope in the SQL itself with parameters: \`SELECT id, title FROM notes WHERE id = ? AND tenant_id = ?\`. Asking for another tenant's note must look exactly like asking for a note that does not exist (the 404-not-403 rule from *Ownership and Guard Middleware*).\n\nTable \`notes\` (\`id INTEGER PRIMARY KEY, tenant_id TEXT, title TEXT\`), seeded with: (1, 'acme', 'Acme roadmap'), (2, 'globex', 'Globex salaries'), (3, 'acme', 'Acme on-call').\n\n*(This exercise executes REAL SQL: your function receives an open \`node:sqlite\` \`DatabaseSync\` handle on an in-memory database.)*`,
      starter: code`
        export function findNote(db, auth, id) {
          // one parameterized query scoped by tenant_id
        }
      `,
      solution: code`
        export function findNote(db, auth, id) {
          const row = db.prepare('SELECT id, title FROM notes WHERE id = ? AND tenant_id = ?').get(id, auth.tenantId);
          return row ? { ...row } : null;
        }
      `,
      tests: [
        {
          name: "acme can read its own note",
          code: `
            assert.equal(typeof mod.findNote, 'function', 'export a function named findNote');
            ${DB_SETUP}
            assert.deepStrictEqual(mod.findNote(db, { tenantId: 'acme' }, 3), { id: 3, title: 'Acme on-call' });
          `,
        },
        {
          name: "acme asking for globex's note gets null, same as a missing note",
          code: `
            assert.equal(typeof mod.findNote, 'function', 'export a function named findNote');
            ${DB_SETUP}
            assert.equal(mod.findNote(db, { tenantId: 'acme' }, 2), null);
            assert.equal(mod.findNote(db, { tenantId: 'acme' }, 99), null);
          `,
        },
        {
          name: 'globex reads its note; an injection-shaped tenant id matches nothing',
          code: `
            assert.equal(typeof mod.findNote, 'function', 'export a function named findNote');
            ${DB_SETUP}
            assert.deepStrictEqual(mod.findNote(db, { tenantId: 'globex' }, 2), { id: 2, title: 'Globex salaries' });
            assert.equal(mod.findNote(db, { tenantId: "x' OR '1'='1" }, 2), null);
          `,
        },
      ],
      hints: [
        'Two placeholders, two values: .get(id, auth.tenantId).',
        'Do not load the note and compare the tenant afterwards. Let the WHERE clause do it.',
      ],
      explanation:
        'Putting `tenant_id = ?` in the query means the database never returns another tenant\'s row to application code, so a forgotten if-check in a handler cannot leak it. Cross-tenant and nonexistent ids both return null, so an attacker learns nothing from probing ids. The injection-shaped tenant id stays a literal value because it is a bound parameter, the lesson from *SQL Injection and Parameterized Queries*.',
    }),
    codeEx({
      slug: 'append-audit',
      title: 'Append to a hash-chained audit log',
      difficulty: 2,
      skills: ['system-design'],
      prompt: code`
        Export appendAudit(log, event) returning a NEW array with one entry added: { event, prev, hash }.

        - prev is the previous entry's hash, or '0'.repeat(64) for the first entry.
        - hash is the SHA-256 hex digest of prev + JSON.stringify(event).

        This is the hash chain from *Hashes and Digests*, used as a tamper-evident audit trail for admin actions.
        Import createHash from node:crypto.
      `,
      starter: code`
        import { createHash } from 'node:crypto';

        export function appendAudit(log, event) {
          // link to the previous hash, hash prev + JSON, return a new array
        }
      `,
      solution: code`
        import { createHash } from 'node:crypto';
        export function appendAudit(log, event) {
          const prev = log.length ? log[log.length - 1].hash : '0'.repeat(64);
          const hash = createHash('sha256').update(prev + JSON.stringify(event)).digest('hex');
          return [...log, { event, prev, hash }];
        }
      `,
      tests: [
        {
          name: 'first entry links to the all-zero genesis hash',
          code: `
            assert.equal(typeof mod.appendAudit, 'function', 'export a function named appendAudit');
            const log = mod.appendAudit([], { actor: 'u1', action: 'login' });
            assert.deepStrictEqual(log, ${JSON.stringify(LOG2.slice(0, 1))});
          `,
        },
        {
          name: 'later entries chain to the previous hash',
          code: `
            assert.equal(typeof mod.appendAudit, 'function', 'export a function named appendAudit');
            const log = mod.appendAudit(${JSON.stringify(LOG2)}, { actor: 'admin', action: 'delete-user' });
            assert.deepStrictEqual(log, ${JSON.stringify(LOG3)});
          `,
        },
        {
          name: 'does not mutate the input log',
          code: `
            assert.equal(typeof mod.appendAudit, 'function', 'export a function named appendAudit');
            const before = ${JSON.stringify(LOG2)};
            const out = mod.appendAudit(before, { actor: 'x', action: 'y' });
            assert.equal(before.length, 2);
            assert.equal(out.length, 3);
          `,
        },
      ],
      hints: ['prev comes from log.at(-1)?.hash, with 64 zeros as the fallback.', 'Hash the string prev + JSON.stringify(event), and spread the old log into a new array.'],
      explanation:
        'Each entry\'s hash covers the previous hash, so changing or deleting any entry breaks every link after it. An attacker who edits one record would have to recompute the rest of the chain, and publishing the latest hash somewhere separate (another system, a daily report) makes even that detectable. Real audit systems add signatures and write-once storage, but the chain is the core idea.',
    }),
    fnEx({
      slug: 'verify-audit-chain',
      title: 'Detect tampering in an audit log',
      difficulty: 2,
      fn: 'verifyAuditChain',
      skills: ['system-design'],
      prompt:
        "Export `verifyAuditChain(log)` returning the index of the FIRST invalid entry, or `-1` if the whole chain is valid. Entry i is valid when its `prev` equals the previous entry's `hash` (or `'0'.repeat(64)` for i = 0) AND its `hash` equals SHA-256 hex of `prev + JSON.stringify(event)`. Import `createHash` from `node:crypto`.",
      starter: "import { createHash } from 'node:crypto';\n\nexport function verifyAuditChain(log) {\n  // walk the entries, checking the link and the recomputed hash\n}\n",
      solution: code`
        import { createHash } from 'node:crypto';
        export function verifyAuditChain(log) {
          let prev = '0'.repeat(64);
          for (let i = 0; i < log.length; i++) {
            const e = log[i];
            const expected = createHash('sha256').update(e.prev + JSON.stringify(e.event)).digest('hex');
            if (e.prev !== prev || e.hash !== expected) return i;
            prev = e.hash;
          }
          return -1;
        }
      `,
      cases: [
        { args: [LOG3], expect: -1 },
        { args: [LOG3_EDITED], expect: 1 },
        { args: [LOG3_DROPPED], expect: 1 },
        { args: [[]], expect: -1 },
      ],
      hints: ['Track the expected prev, starting at 64 zeros.', 'An edited event fails the hash check. A deleted entry fails the link check on the next entry.'],
      explanation:
        'The two checks catch different attacks: recomputing the hash catches an edited event (index 1 in the edited log), and checking the link catches a deleted entry (the entry after the gap no longer points at its predecessor). Returning the first bad index tells an investigator where the trustworthy history ends.',
    }),
    writtenEx({
      slug: 'review-multitenant-auth',
      title: 'Design review: multi-tenant auth',
      difficulty: 2,
      format: 'pr-review',
      skills: ['system-design', 'authorization'],
      prompt: code`
        A B2B SaaS app (1,200 customer organizations, 30 internal services, one shared Postgres database) proposes:

        1. "The gateway verifies the JWT and appends x-user-id and x-tenant-id. Services trust these headers."
           (The gateway passes all other client headers through unchanged.)
        2. "Services read the tenant from the ?org= query parameter so the frontend can switch organizations."
        3. "We sign tokens with one HMAC secret stored in each service's config file. If it leaks, we change it
           everywhere in one deploy." Tokens are valid for 30 days.
        4. "A single global rate limit of 5,000 requests/second protects the API."
        5. "Admin actions are logged to the same table as application logs; admins can edit rows to fix typos."

        Review the design. For each point, describe a concrete attack or failure, and propose a fix using
        techniques from this course.
      `,
      starter: 'Point 1:\n\nPoint 2:\n\nPoint 3:\n\nPoint 4:\n\nPoint 5:\n',
      solution: code`
        Point 1: if the gateway only appends, a client can send its own x-user-id: <victim> or x-tenant-id: <other org>,
        and depending on header merge order a service may read the forged value. Fix: the gateway strips every inbound
        x-user-* and x-tenant-* header (case-insensitively) and then sets them from the verified token. Services accept
        these headers only from the gateway, for example by checking the network path or a gateway-signed header.

        Point 2: ?org= is attacker-controlled, so any user can read another organization's data by changing it (IDOR
        at tenant scale). Fix: the tenant comes from the verified token. Switching orgs issues a new token after a
        membership check. Every query is scoped with AND tenant_id = ? using parameters, and cross-tenant ids return
        404.

        Point 3: one shared secret in 30 config files has a large leak surface, and changing it logs everyone out.
        30-day tokens mean a stolen token works for a month. Fix: a kid in the token header and a keyring (primary
        plus verify-only for one token lifetime, then revoked), secrets in a secret manager with scheduled rotation,
        short-lived access tokens (for example 15 minutes) with refresh, and a jti denylist pruned at expiry for
        emergencies.

        Point 4: one tenant's traffic spike or script can use all 5,000 rps and cause an outage for 1,199 others.
        Fix: per-tenant limits keyed by tenant id with plan-based quotas (fixed or sliding window), plus a global
        safety limit.

        Point 5: editable logs prove nothing, because an insider can erase their tracks. Fix: a separate append-only
        audit log with hash chaining (each entry hashes prev + event), the latest hash anchored outside the database,
        and corrections recorded as new entries, never edits.
      `,
      rubric: [
        { id: 'header-spoofing', label: 'Identifies client-supplied identity headers as spoofable and requires the gateway to strip them before setting its own.' },
        { id: 'tenant-from-token', label: 'Rejects the ?org= parameter as the tenant source and scopes every query by the tenant from the verified token.' },
        { id: 'key-rotation', label: 'Proposes kid plus keyring rotation with a verify-only overlap, managed secrets, and shorter token lifetimes or a denylist.' },
        { id: 'per-tenant-limits', label: 'Replaces the global limit with per-tenant (plan-based) limits to contain noisy neighbors.' },
        { id: 'tamper-evident-audit', label: 'Requires an append-only, hash-chained audit log where corrections are new entries.' },
      ],
      hints: ['For each point, ask what an authenticated but malicious customer could do.', 'Point 3 has two issues: how the key changes, and how long tokens live.'],
      explanation:
        'Every point is a single-server habit that fails at multi-tenant scale. Appending headers without stripping turns trust into spoofing. A client-chosen tenant id turns ownership checks into IDOR. One static secret turns a leak into either an outage or a month of exposure. A global limit turns one customer\'s spike into everyone\'s outage. Editable logs turn audits into fiction. The fixes reuse this course\'s techniques: strip and verify at the boundary, scope by verified identity, rotate keys with kids, rate-limit per key, and chain hashes.',
    }),
    fnEx({
      slug: 'gateway-auth',
      title: 'Challenge: the API gateway auth step',
      difficulty: 3,
      fn: 'gateway',
      skills: ['system-design', 'tokens'],
      prompt: `Export \`gateway(req, keyring, now)\` performing everything an API gateway decides before forwarding a request to an internal service. \`req\` is \`{ host, headers }\`. Steps, in order:\n\n1. Strip inbound identity headers: lowercase every header name and drop names starting with \`x-user-\` or \`x-tenant-\`.\n2. The \`authorization\` header must be \`Bearer <token>\` ("Bearer" exactly, one space). Missing or malformed → \`{ status: 401, error: 'missing' }\`.\n3. Verify the token with the keyring (format below). Any failure → \`{ status: 401, error: 'invalid' }\`.\n4. If the payload has a numeric \`exp\` and \`exp <= now\` → \`{ status: 401, error: 'expired' }\`.\n5. The request's tenant is the first DNS label of \`host\` (\`acme.app.test\` → \`acme\`). If \`payload.tenant\` differs → \`{ status: 403, error: 'wrong-tenant' }\`.\n6. Otherwise → \`{ status: 200, headers }\`, where \`headers\` is the stripped header object plus \`'x-user-id': payload.sub\` and \`'x-tenant-id'\` set to the tenant.\n\n${TOKEN_MD}\n\n${KEYRING_MD} Accept primary and verify-only keys, reject revoked and unknown kids, and compare signatures in constant time.`,
      starter: code`
        import { createHmac, timingSafeEqual } from 'node:crypto';

        export function gateway(req, keyring, now) {
          // strip -> bearer -> verify (kid + keyring) -> exp -> tenant -> forward
        }
      `,
      solution: code`
        import { createHmac, timingSafeEqual } from 'node:crypto';
        ${VERIFY_SRC}
        export function gateway(req, keyring, now) {
          const headers = {};
          for (const [name, value] of Object.entries(req.headers)) {
            const k = name.toLowerCase();
            if (!k.startsWith('x-user-') && !k.startsWith('x-tenant-')) headers[k] = value;
          }
          const m = /^Bearer (\\S+)$/.exec(headers.authorization ?? '');
          if (!m) return { status: 401, error: 'missing' };
          const payload = verifyWithKeyring(m[1], keyring);
          if (!payload) return { status: 401, error: 'invalid' };
          if (typeof payload.exp === 'number' && payload.exp <= now) return { status: 401, error: 'expired' };
          const tenant = req.host.split('.')[0];
          if (payload.tenant !== tenant) return { status: 403, error: 'wrong-tenant' };
          return { status: 200, headers: { ...headers, 'x-user-id': payload.sub, 'x-tenant-id': tenant } };
        }
      `,
      cases: [
        {
          args: [{ host: 'acme.app.test', headers: { Authorization: 'Bearer ' + T_K3, 'X-User-Id': 'admin', Accept: 'json' } }, KEYRING, 4000],
          expect: { status: 200, headers: { authorization: 'Bearer ' + T_K3, accept: 'json', 'x-user-id': 'user-7', 'x-tenant-id': 'acme' } },
        },
        {
          args: [{ host: 'acme.app.test', headers: { authorization: 'Bearer ' + T_NOEXP, 'x-tenant-id': 'globex' } }, KEYRING, 999999],
          expect: { status: 200, headers: { authorization: 'Bearer ' + T_NOEXP, 'x-user-id': 'svc-1', 'x-tenant-id': 'acme' } },
        },
        { args: [{ host: 'acme.app.test', headers: { accept: 'json' } }, KEYRING, 0], expect: { status: 401, error: 'missing' } },
        { args: [{ host: 'acme.app.test', headers: { authorization: 'Basic abc' } }, KEYRING, 0], expect: { status: 401, error: 'missing' } },
        { args: [{ host: 'acme.app.test', headers: { authorization: 'Bearer ' + T_TAMPERED } }, KEYRING, 0], expect: { status: 401, error: 'invalid' } },
        { args: [{ host: 'acme.app.test', headers: { authorization: 'Bearer ' + T_K1 } }, KEYRING, 0], expect: { status: 401, error: 'invalid' } },
        { args: [{ host: 'acme.app.test', headers: { authorization: 'Bearer ' + T_EXPIRED } }, KEYRING, 1000], expect: { status: 401, error: 'expired' } },
        { args: [{ host: 'acme.app.test', headers: { authorization: 'Bearer ' + T_GLOBEX } }, KEYRING, 0], expect: { status: 403, error: 'wrong-tenant' } },
        { args: [{ host: 'globex.app.test', headers: { authorization: 'Bearer ' + T_GLOBEX, 'X-USER-ROLE': 'owner' } }, KEYRING, 0], expect: { status: 200, headers: { authorization: 'Bearer ' + T_GLOBEX, 'x-user-id': 'user-2', 'x-tenant-id': 'globex' } } },
      ],
      hints: [
        'Build it from earlier drills: stripIdentityHeaders, then verifyWithKeyring, then the exp rule from isExpired.',
        'Order matters: a forged token must be "invalid" even if it is also expired or for the wrong tenant.',
        'The tenant comes from the host, and the token must agree with it. Never take the tenant from a client header.',
      ],
      explanation:
        'This is the edge of a multi-service system in one pure function. Stripping first means no client-supplied identity survives. Verifying the signature before reading any claim means exp and tenant are only trusted once they are authentic. Checking the token\'s tenant against the host stops a valid acme token from being replayed against globex. Forwarded headers are rebuilt from verified data only, so every internal service can trust them. A real gateway adds denylist checks and per-tenant rate limits at this same point.',
    }),
  ]
);

export default systemsLesson;
