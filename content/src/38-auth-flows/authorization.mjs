// Merged from security-auth (archived in wave 15): authorization, RBAC and IDOR.
import { lesson, module_, codeEx, fnEx, quiz, outputEx, reviewEx, variants, code } from '../_lib.mjs';
import { explainBack } from './_auth.mjs';

// Shared role→permission table used across prompts and test cases.
const RP = { admin: ['delete', 'read', 'write'], editor: ['read', 'write'], viewer: ['read'] };

const RP_MD = `
The role→permission table used throughout this lesson:

\`\`\`js
const rolePerms = {
  admin:  ['delete', 'read', 'write'],
  editor: ['read', 'write'],
  viewer: ['read'],
};
\`\`\`
`;

// ---------- Lesson: roles-permissions ----------

const rolesLesson = lesson(
  'roles-permissions',
  'Roles and Permissions',
  `
## Who may do what

The previous modules answered *who is this?*: a verified session, token or passkey resolved to a user. **Authorization** answers the separate question *what may they do?*, and conflating the two is a top-ten web vulnerability: a request can be perfectly authenticated and still have no business deleting that record.

The workhorse model is **role-based access control (RBAC)**: users hold roles (\`['editor']\`), a table maps roles to permissions (\`editor → ['read', 'write']\`), and code asks about permissions, not roles — so adding a "moderator" role later means editing one table, not every handler.

### Worked example

\`\`\`js
export function can(user, permission, rolePerms) {
  if (!Array.isArray(user.roles)) return false;        // 1. no roles, no access
  return user.roles.some(
    (role) => (rolePerms[role] ?? []).includes(permission)  // 2. any role grants it
  );
}
\`\`\`

Line 1 is **deny by default**: a user object with no roles array — malformed, legacy, or attacker-shaped — gets \`false\`, not a crash and not access. Line 2 unions across roles with \`some\`, and the \`?? []\` handles an unknown role the same way: it grants nothing. Every unrecognized input fails *closed*.

### Common mistakes

- Checking roles in handlers (\`if (user.role === 'admin')\`) instead of permissions — the table was supposed to be the single source of truth.
- Failing open: \`rolePerms[role].includes(...)\` throws on an unknown role, and a throw in the wrong place can be worse than false.
- Trusting a role that came from the CLIENT (a token claim is fine — it is signed; a body field is not).
`,
  [
    quiz({
      slug: 'quiz-authn-vs-authz',
      title: 'Two different questions',
      prompt: 'A request carries a valid session for user `u7`, who then calls `DELETE /api/posts/123` — a post belonging to someone else — and it succeeds. Which control failed?',
      options: [
        'Authentication: a session for u7 should have been rejected for this URL',
        'Authorization: nothing checked whether u7 may delete that particular post',
        'Encryption — the request should have been HTTPS',
        'Validation: the post id should have been checked as an integer before the lookup',
      ],
      answer: 1,
      skills: ['authorization'],
      explanation:
        'Authentication did its job perfectly: the server knows this is u7. The missing check is authorization — the per-request decision of whether THIS identity may perform THIS action on THIS resource. The two are independent layers; "logged in" must never be treated as shorthand for "allowed".',
    }),
    quiz({
      slug: 'quiz-fail-closed',
      title: 'Unknown role arrives',
      prompt: 'A permission check encounters a user whose role `"superuser"` is not in the rolePerms table (a typo during manual database edits). What should the check do?',
      options: [
        'Grant everything, because "superuser" sounds like the most powerful role there is',
        'Throw an exception that bubbles up as a 500 for every request this user makes',
        'Treat the unknown role as granting no permissions whatsoever (deny by default)',
        'Automatically add the role to the table with default permissions',
      ],
      answer: 2,
      skills: ['authorization'],
      explanation:
        'Deny by default (fail closed) is the cardinal rule of authorization: anything unrecognized grants nothing. Granting on name matching is obviously catastrophic, but the throw is subtly bad too — it turns a data problem into an outage, and exception paths have a way of being caught somewhere that continues anyway. The `?? []` in the worked example is this quiz in code form.',
    }),
    outputEx({
      slug: 'output-permission-union',
      title: 'Permissions union across roles',
      code: code`
        const rolePerms = { editor: ['read', 'write'], viewer: ['read'] };
        const user = { roles: ['viewer', 'editor'] };
        const perms = new Set(user.roles.flatMap((r) => rolePerms[r] ?? []));
        console.log([...perms].sort().join(','));
        console.log(perms.has('delete'));
      `,
      skills: ['authorization'],
      hints: ['flatMap gathers every role\'s list; the Set removes the overlap.'],
      explanation:
        "The user's effective permissions are the union of their roles' grants — 'read' appears in both lists but the Set keeps one. 'delete' belongs to no role this user holds, so the membership check prints false. Union-of-grants (never intersection) is how multi-role users work in practice.",
    }),
    ...variants(
      [
        {
          slug: 'can-permission',
          fn: 'can',
          desc: `checks a PERMISSION through the role table: return \`true\` when any of the user's roles grants \`permission\` according to \`rolePerms\` (an object mapping role → array of permissions). Unknown roles grant nothing; a user without a roles array can do nothing`,
          extra: '\n' + RP_MD,
          cases: [
            { args: [{ roles: ['viewer'] }, 'read', RP], expect: true },
            { args: [{ roles: ['viewer'] }, 'write', RP], expect: false },
            { args: [{ roles: ['viewer', 'editor'] }, 'write', RP], expect: true },
            { args: [{ roles: ['ghost'] }, 'read', RP], expect: false },
            { args: [{}, 'read', RP], expect: false },
          ],
          starter: 'export function can(user, permission, rolePerms) {\n  // some role grants it; unknown roles grant nothing\n}\n',
          sol: code`
            export function can(user, permission, rolePerms) {
              if (!Array.isArray(user.roles)) return false;
              return user.roles.some((role) => (rolePerms[role] ?? []).includes(permission));
            }
          `,
          hints: ['some() across the roles; look each role up in the table.', 'rolePerms[role] ?? [] makes an unknown role contribute nothing instead of throwing.'],
          why: "Handlers asking `can(user, 'write', table)` instead of `hasRole(user, 'editor')` is the architectural payoff of RBAC: the mapping from job titles to capabilities lives in ONE table, so policy changes are data edits, not code hunts. The ghost-role case is the fail-closed quiz made executable — unknown roles are inert, not errors and never grants.",
        },
        {
          slug: 'allowed-actions', reviewOf: 'auth-flows/authorization/roles-permissions/satisfies-requirement',
          fn: 'allowedActions',
          desc: `computes a user's complete effective permission set: the union of the permissions granted by each of their roles, deduplicated, sorted alphabetically. No roles array, unknown roles, empty roles — all contribute nothing`,
          extra: '\n' + RP_MD,
          cases: [
            { args: [{ roles: ['editor', 'viewer'] }, RP], expect: ['read', 'write'] },
            { args: [{ roles: ['admin'] }, RP], expect: ['delete', 'read', 'write'] },
            { args: [{ roles: ['ghost'] }, RP], expect: [] },
            { args: [{}, RP], expect: [] },
          ],
          starter: 'export function allowedActions(user, rolePerms) {\n  // flatMap the grants, dedupe with a Set, sort\n}\n',
          sol: code`
            export function allowedActions(user, rolePerms) {
              if (!Array.isArray(user.roles)) return [];
              const perms = new Set(user.roles.flatMap((role) => rolePerms[role] ?? []));
              return [...perms].sort();
            }
          `,
          hints: ['flatMap over roles, Set for dedupe, spread + sort for a stable answer.'],
          why: "This is the query behind every \"what buttons do I show?\" API: the UI asks once for the effective set instead of probing permission by permission. Dedup matters because roles overlap ('read' is granted twice to an editor+viewer), and sorting keeps the answer deterministic — the same user always serializes the same way.",
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.${p.extra ?? ''}`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: p.starter,
          solution: p.sol,
          hints: p.hints,
          explanation: p.why,
          skills: ['authorization', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
        })
    ),
    codeEx({
      slug: 'add-role-immutable',
      title: 'Grant a role, immutably',
      difficulty: 2,
      skills: ['authorization', 'immutability', 'data-integrity'],
      prompt: code`
        Export \`addRole(user, role)\` — return a NEW user object whose \`roles\` array
        includes \`role\`:

        - Never mutate the input user or its roles array.
        - If the user already holds the role, the returned roles contain it once (no duplicates).
        - If the user has no \`roles\` array, the result has \`roles: [role]\`.
        - All other properties of the user are preserved.
      `,
      starter: code`
        export function addRole(user, role) {
          // spread the user; build a fresh roles array
        }
      `,
      solution: code`
        export function addRole(user, role) {
          const roles = Array.isArray(user.roles) ? user.roles : [];
          return { ...user, roles: roles.includes(role) ? [...roles] : [...roles, role] };
        }
      `,
      tests: [
        {
          name: 'adds a new role and keeps other properties',
          code: `
            assert.equal(typeof mod.addRole, 'function', 'export a function named addRole');
            const got = mod.addRole({ id: 'u1', roles: ['viewer'] }, 'editor');
            assert.deepStrictEqual(got, { id: 'u1', roles: ['viewer', 'editor'] });
          `,
        },
        {
          name: 'granting an already-held role does not duplicate it',
          code: `
            assert.equal(typeof mod.addRole, 'function', 'export a function named addRole');
            const got = mod.addRole({ id: 'u1', roles: ['viewer'] }, 'viewer');
            assert.deepStrictEqual(got.roles, ['viewer']);
          `,
        },
        {
          name: 'a user without a roles array gets one',
          code: `
            assert.equal(typeof mod.addRole, 'function', 'export a function named addRole');
            assert.deepStrictEqual(mod.addRole({ id: 'u2' }, 'viewer'), { id: 'u2', roles: ['viewer'] });
          `,
        },
        {
          name: 'the input user and its roles array are not mutated',
          code: `
            assert.equal(typeof mod.addRole, 'function', 'export a function named addRole');
            const original = { id: 'u1', roles: ['viewer'] };
            const got = mod.addRole(original, 'editor');
            assert.notStrictEqual(got, original, 'return a NEW object, not the input');
            assert.deepStrictEqual(original, { id: 'u1', roles: ['viewer'] }, 'the input must be unchanged');
            assert.notStrictEqual(got.roles, original.roles, 'the roles array must be a new array too');
          `,
        },
      ],
      hints: [
        'Normalize first: const roles = Array.isArray(user.roles) ? user.roles : [].',
        'Spread both levels — { ...user } alone still SHARES the inner roles array with the input.',
      ],
      explanation:
        'Granting a role is a privilege change — the kind of operation you want in audit logs and state snapshots, which only works when updates produce new values instead of silently editing shared ones. The two-level spread is the crux: `{ ...user }` is a shallow copy, so without a fresh roles array, pushing onto the copy would mutate the original user everywhere it is referenced.',
    }),
    fnEx({
      slug: 'satisfies-requirement',
      title: 'Challenge: a requirement interpreter',
      difficulty: 3,
      skills: ['authorization'],
      prompt:
        code`
          Route configs often declare access rules as data:
          \`{ requirement: { anyRole: ['admin', 'editor'] } }\`. Export
          \`satisfies(user, requirement, rolePerms)\` that interprets one requirement object:

          - \`{ role: 'x' }\` → the user holds that role.
          - \`{ anyRole: [...] }\` → the user holds AT LEAST ONE listed role.
          - \`{ allRoles: [...] }\` → the user holds EVERY listed role.
          - \`{ permission: 'x' }\` → some role of the user grants that permission in \`rolePerms\`.
          - Anything else (empty object, unknown key, null) → \`false\` — fail closed.

          Treat a missing/non-array \`user.roles\` as no roles. Check the keys in the order
          listed above; each requirement object carries exactly one meaningful key.
        ` + '\n' + RP_MD,
      fn: 'satisfies',
      cases: [
        { args: [{ roles: ['editor'] }, { role: 'editor' }, RP], expect: true },
        { args: [{ roles: ['viewer'] }, { anyRole: ['admin', 'editor'] }, RP], expect: false },
        { args: [{ roles: ['viewer', 'editor'] }, { anyRole: ['admin', 'editor'] }, RP], expect: true },
        { args: [{ roles: ['viewer', 'editor'] }, { allRoles: ['viewer', 'editor'] }, RP], expect: true },
        { args: [{ roles: ['viewer'] }, { allRoles: ['viewer', 'editor'] }, RP], expect: false },
        { args: [{ roles: ['editor'] }, { permission: 'write' }, RP], expect: true },
        { args: [{ roles: ['viewer'] }, { permission: 'delete' }, RP], expect: false },
        { args: [{ roles: ['admin'] }, {}, RP], expect: false },
        { args: [{ roles: ['admin'] }, { superpower: 'yes' }, RP], expect: false },
        { args: [{}, { role: 'viewer' }, RP], expect: false },
      ],
      starter: code`
        export function satisfies(user, requirement, rolePerms) {
          // normalize roles, then branch on which requirement key is present
          // remember: anything unrecognized is false
        }
      `,
      solution: code`
        export function satisfies(user, requirement, rolePerms) {
          const roles = Array.isArray(user.roles) ? user.roles : [];
          if (!requirement || typeof requirement !== 'object') return false;
          if (typeof requirement.role === 'string') {
            return roles.includes(requirement.role);
          }
          if (Array.isArray(requirement.anyRole)) {
            return requirement.anyRole.some((r) => roles.includes(r));
          }
          if (Array.isArray(requirement.allRoles)) {
            return requirement.allRoles.every((r) => roles.includes(r));
          }
          if (typeof requirement.permission === 'string') {
            return roles.some((r) => (rolePerms[r] ?? []).includes(requirement.permission));
          }
          return false;
        }
      `,
      hints: [
        'Normalize roles once at the top; every branch then works with a plain array.',
        'anyRole is some(), allRoles is every() — and every() on [] is true, which is why fail-closed needs the explicit shape checks.',
        'The final return false IS the security property: an unrecognized requirement must deny.',
      ],
      explanation:
        'Declaring access rules as data and interpreting them in one function means every route\'s policy is auditable in one place — grep the route table, not every handler. The dangerous edge hides in `every()`: it returns true on an empty array, so a sloppy interpreter would turn `{}` or `{ allRoles: undefined }` into an all-access pass. The explicit shape checks plus the terminal `false` close that hole: whatever a config typo produces, the answer is no.',
    }),
    explainBack({
      slug: 'explain-rbac-deny',
      title: 'Explain it: permissions, not roles',
      prompt: 'explain why handlers should ask "may this user write?" through a role-to-permission table instead of checking role names, and what "deny by default" means for unknown roles or a missing roles array.',
      points: [
        ['one-table', 'Handlers ask about permissions; the role-to-permission table is the single place policy changes.'],
        ['fail-closed', 'Unknown roles, missing or malformed roles grant nothing (false), never an error that might be caught and ignored, and never access.'],
      ],
      answer: 'If handlers check permissions, the mapping from roles to capabilities lives in one table, so adding a moderator role is a data change, not a hunt through every route. Deny by default means anything unrecognized, such as a typo\'d role or a user without a roles array, grants nothing and returns false instead of throwing.',
      explanation: 'RBAC pays off only when the table is the single source of truth, and it stays safe only when every unknown input fails closed.',
      skills: ['authorization'],
    }),
  ]
);

// ---------- Lesson: ownership-and-guards ----------

const RES =
  'const res = { statusCode: 200, body: undefined, status(c){ this.statusCode = c; return this; }, json(b){ this.body = b; return this; } };';

const CONV =
  '\n\n*(Simulation convention, as in the Express course: `req` is a plain object; `res` is a recorder — `statusCode` default 200, `body` default undefined, chainable `status(code)` / `json(body)`. A middleware `(req, res, next)` either calls `next()` exactly once or responds via `res` and does NOT call `next`.)*';

const ownershipLesson = lesson(
  'ownership-and-guards',
  'Ownership and Guard Middleware',
  `
## The other axis of authorization

Roles answer *vertical* questions — can editors delete? But most real data is private per user, and the question is *horizontal*: user A and user B hold the same role, so what stops A from reading B's orders? When nothing does, that bug is an **IDOR** (Insecure Direct Object Reference): change \`/orders/42\` to \`/orders/43\` in the URL bar and someone else's order appears. IDORs are consistently among the most-reported real-world vulnerabilities, and the defense is a rule, not a trick: **every data access is scoped by the authenticated identity** — the one the server established from the session or token, never an id the client typed into a body or query.

### Worked example

\`\`\`js
export function findOwned(items, id, ownerId) {
  const item = items.find((it) => it.id === id);
  if (!item || item.ownerId !== ownerId) return null;  // one combined gate
  return { ...item };
}
\`\`\`

The gate merges "does not exist" and "exists but is not yours" into a single \`null\` on purpose. If the two cases returned different answers (404 vs 403), an attacker could sweep ids and map which ones exist — returning the same answer leaks nothing. The copy on the way out keeps callers from mutating the store through the reference.

### Common mistakes

- Reading the owner from the request: \`WHERE owner = req.body.userId\` is attacker-controlled scoping.
- Checking ownership on read but not on UPDATE and DELETE.
- "Security" by unguessable ids alone — ids leak (logs, referrers, support tickets); scoping must hold even when ids are known.
`,
  [
    quiz({
      slug: 'quiz-idor',
      title: 'The URL-bar attack',
      prompt: 'Logged-in user A fetches `/api/invoices/1041` (their invoice), then manually requests `/api/invoices/1042` — user B\'s invoice — and receives it. What is the vulnerability, and the fix?',
      options: [
        'Session hijacking: A\'s session was accepted for B\'s invoice; rotate session ids',
        'IDOR: the lookup skipped the owner check; scope every query by the signed-in user',
        'SQL injection; fix with parameterized queries',
        'Nothing is wrong: knowing an invoice id is meant to imply permission to read it',
      ],
      answer: 1,
      skills: ['authorization'],
      explanation:
        'The handler trusted possession of an id as proof of access — but ids are sequential, guessable, and leaked constantly. The fix belongs in the data access itself (find by id AND owner), so there is no code path that fetches first and remembers to check later. IDOR needs no tools and no skill, which is exactly why it is so common.',
    }),
    quiz({
      slug: 'quiz-identity-source',
      title: 'Where does the owner id come from?',
      prompt: 'An update handler runs `db.update(noteId, { ...changes }) WHERE owner = ?`. Which source for the `owner` value actually provides security?',
      options: [
        '`req.body.ownerId`, because the client knows who they are and sends it with every request',
        'req.query.user — visible and easy to debug',
        '`req.userId`, set by the auth middleware from the verified session or token',
        'A hidden form field that the server rendered into the page, since the user never sees or edits it',
      ],
      answer: 2,
      skills: ['authorization'],
      explanation:
        'Bodies, query strings, and hidden fields are all composed by the client — scoping by them means asking the attacker whose data they would like. The entire value of the auth middleware is that req.userId was derived from a VERIFIED credential on the server; it is the only identity input the client cannot simply set to someone else.',
    }),
    quiz({
      slug: 'quiz-404-vs-403',
      title: '403 or 404 for someone else\'s resource?',
      prompt: 'User A requests `/api/notes/n42`, which exists but belongs to user B. Many well-designed APIs return 404 here rather than 403. What is the reasoning?',
      options: [
        'It began as a typo in an early framework and became the convention that every client now expects',
        'A 404 skips the ownership query, so it is cheaper to compute and cannot be used to slow the API down',
        'A 403 confirms that n42 exists, so an attacker sweeping ids learns which are real',
        'A 403 would make the browser drop the session cookie and log the user out of every tab',
      ],
      answer: 2,
      skills: ['authorization'],
      explanation:
        'Status codes are an information channel: a 403/404 split hands attackers an existence oracle for every id they probe. Collapsing both cases to 404 (as GitHub does for private repos) spends a little debuggability to buy real opacity. Either convention can be defensible — what matters is choosing deliberately and never leaking existence by accident.',
    }),
    ...variants(
      [
        {
          slug: 'find-owned',
          fn: 'findOwned',
          desc: 'performs an ownership-scoped lookup: given an array of items (each with `id` and `ownerId`), return a plain copy (`{ ...item }`) of the item with this `id` — but only when its `ownerId` equals the given `ownerId`. Missing item and foreign item BOTH return `null`',
          cases: [
            {
              args: [[{ id: 'n1', ownerId: 'u1', title: 'mine' }, { id: 'n2', ownerId: 'u2', title: 'theirs' }], 'n1', 'u1'],
              expect: { id: 'n1', ownerId: 'u1', title: 'mine' },
            },
            { args: [[{ id: 'n1', ownerId: 'u1', title: 'mine' }, { id: 'n2', ownerId: 'u2', title: 'theirs' }], 'n2', 'u1'], expect: null },
            { args: [[{ id: 'n1', ownerId: 'u1', title: 'mine' }], 'n9', 'u1'], expect: null },
          ],
          starter: "export function findOwned(items, id, ownerId) {\n  // find by id, then the ownership gate — one null for both failures\n}\n",
          sol: code`
            export function findOwned(items, id, ownerId) {
              const item = items.find((it) => it.id === id);
              if (!item || item.ownerId !== ownerId) return null;
              return { ...item };
            }
          `,
          hints: ['Combine the two failures with ||: absent or foreign, same null.'],
          why: 'Scoping at the lookup means no handler can forget the check — there is simply no function that fetches without it. The identical null for "absent" and "foreign" implements the existence-hiding rule from the quiz, and returning a copy keeps the store from being mutated through the returned reference.',
        },
        {
          slug: 'can-modify',
          fn: 'canModify',
          desc: "decides write access with an admin override: return `true` when `user.id === resource.ownerId`, OR when `user.roles` (if it is an array) includes `'admin'`. Everyone else: `false`",
          cases: [
            { args: [{ id: 'u1', roles: ['viewer'] }, { id: 'n1', ownerId: 'u1' }], expect: true },
            { args: [{ id: 'u2', roles: ['viewer'] }, { id: 'n1', ownerId: 'u1' }], expect: false },
            { args: [{ id: 'u2', roles: ['admin'] }, { id: 'n1', ownerId: 'u1' }], expect: true },
            { args: [{ id: 'u2' }, { id: 'n1', ownerId: 'u1' }], expect: false },
          ],
          starter: "export function canModify(user, resource) {\n  // owner OR admin — guard the roles shape\n}\n",
          sol: code`
            export function canModify(user, resource) {
              if (user.id === resource.ownerId) return true;
              return Array.isArray(user.roles) && user.roles.includes('admin');
            }
          `,
          hints: ['Two clauses joined by OR; the role clause needs the Array.isArray guard.'],
          why: 'Most write rules in real apps are exactly this two-clause shape: the horizontal rule (you own it) plus a vertical override (admins may act on anything). Writing it as one named function gives the policy a home — handlers ask canModify and never re-derive the rule, so when the policy changes it changes everywhere at once.',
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
          skills: ['authorization', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
        })
    ),
    codeEx({
      slug: 'require-auth-mw',
      title: 'requireAuth middleware',
      difficulty: 2,
      skills: ['authorization', 'higher-order-functions'],
      prompt: `Export \`makeRequireAuth(sessions)\` — a factory taking a plain object mapping session ids to user ids. The returned middleware reads \`req.cookies.sid\`:\n\n- If the sid exists in \`sessions\`, set \`req.userId\` to the mapped user id and call \`next()\`.\n- Otherwise respond \`401\` with \`{ error: 'unauthorized' }\` and do NOT call \`next\` (a missing \`sid\` is just another unknown sid).${CONV}`,
      starter: code`
        export function makeRequireAuth(sessions) {
          return (req, res, next) => {
            // look up req.cookies.sid; attach req.userId or reject 401
          };
        }
      `,
      solution: code`
        export function makeRequireAuth(sessions) {
          return (req, res, next) => {
            const sid = req.cookies.sid;
            if (sid !== undefined && Object.hasOwn(sessions, sid)) {
              req.userId = sessions[sid];
              return next();
            }
            return res.status(401).json({ error: 'unauthorized' });
          };
        }
      `,
      tests: [
        {
          name: 'a known sid attaches req.userId and passes control on',
          code: `
            assert.equal(typeof mod.makeRequireAuth, 'function', 'export a function named makeRequireAuth');
            const mw = mod.makeRequireAuth({ 's1': 'user-1' });
            ${RES}
            const req = { cookies: { sid: 's1' } };
            let called = false;
            mw(req, res, () => { called = true; });
            assert.equal(called, true, 'next() must be called for a valid session');
            assert.equal(req.userId, 'user-1', 'req.userId must carry the resolved identity');
            assert.equal(res.statusCode, 200, 'res must be untouched on the pass branch');
            assert.equal(res.body, undefined, 'res must be untouched on the pass branch');
          `,
        },
        {
          name: 'an unknown sid is rejected with 401 and next is NOT called',
          code: `
            assert.equal(typeof mod.makeRequireAuth, 'function', 'export a function named makeRequireAuth');
            const mw = mod.makeRequireAuth({ 's1': 'user-1' });
            ${RES}
            let called = false;
            mw({ cookies: { sid: 'forged' } }, res, () => { called = true; });
            assert.equal(called, false, 'next must NOT be called on rejection');
            assert.equal(res.statusCode, 401);
            assert.deepStrictEqual(res.body, { error: 'unauthorized' });
          `,
        },
        {
          name: 'a request with no sid cookie is rejected with 401',
          code: `
            assert.equal(typeof mod.makeRequireAuth, 'function', 'export a function named makeRequireAuth');
            const mw = mod.makeRequireAuth({ 's1': 'user-1' });
            ${RES}
            let called = false;
            mw({ cookies: {} }, res, () => { called = true; });
            assert.equal(called, false);
            assert.equal(res.statusCode, 401);
            assert.deepStrictEqual(res.body, { error: 'unauthorized' });
          `,
        },
      ],
      hints: [
        'Factory pattern: the sessions store is captured in the closure; the middleware itself is (req, res, next).',
        'Both failure shapes (missing cookie, unknown sid) take the same 401 path.',
        'Respond XOR next — the tests assert the negative space on both branches.',
      ],
      explanation:
        'This middleware is the bridge between the session module and everything downstream: it converts "has a cookie" into the only identity fact handlers may use, req.userId. Rejecting unknown and missing sids identically avoids telling probers whether a sid was ever real. The factory shape (store injected, middleware returned) is what makes it testable without a server.',
    }),
    codeEx({
      slug: 'require-role-mw',
      title: 'requireRole middleware',
      difficulty: 2,
      skills: ['authorization', 'higher-order-functions'],
      prompt: `Export \`makeRequireRole(role)\` — a factory returning a middleware that assumes an earlier middleware may have attached \`req.user\` (an object with a \`roles\` array):\n\n- No \`req.user\` → \`401\` with \`{ error: 'unauthorized' }\` (not authenticated).\n- \`req.user\` present but \`roles\` is not an array containing \`role\` → \`403\` with \`{ error: 'forbidden' }\` (authenticated, not allowed).\n- Otherwise call \`next()\`.${CONV}`,
      starter: code`
        export function makeRequireRole(role) {
          return (req, res, next) => {
            // 401 when unauthenticated, 403 when unauthorized, next() when allowed
          };
        }
      `,
      solution: code`
        export function makeRequireRole(role) {
          return (req, res, next) => {
            if (!req.user) {
              return res.status(401).json({ error: 'unauthorized' });
            }
            if (!Array.isArray(req.user.roles) || !req.user.roles.includes(role)) {
              return res.status(403).json({ error: 'forbidden' });
            }
            return next();
          };
        }
      `,
      tests: [
        {
          name: 'a user holding the role passes through untouched',
          code: `
            assert.equal(typeof mod.makeRequireRole, 'function', 'export a function named makeRequireRole');
            const mw = mod.makeRequireRole('editor');
            ${RES}
            let called = false;
            mw({ user: { id: 'u1', roles: ['viewer', 'editor'] } }, res, () => { called = true; });
            assert.equal(called, true, 'next() must be called when the role is held');
            assert.equal(res.statusCode, 200, 'res must be untouched on the pass branch');
            assert.equal(res.body, undefined, 'res must be untouched on the pass branch');
          `,
        },
        {
          name: 'no req.user → 401 unauthorized, next not called',
          code: `
            assert.equal(typeof mod.makeRequireRole, 'function', 'export a function named makeRequireRole');
            const mw = mod.makeRequireRole('editor');
            ${RES}
            let called = false;
            mw({}, res, () => { called = true; });
            assert.equal(called, false);
            assert.equal(res.statusCode, 401);
            assert.deepStrictEqual(res.body, { error: 'unauthorized' });
          `,
        },
        {
          name: 'authenticated but lacking the role → 403 forbidden, next not called',
          code: `
            assert.equal(typeof mod.makeRequireRole, 'function', 'export a function named makeRequireRole');
            const mw = mod.makeRequireRole('admin');
            ${RES}
            let called = false;
            mw({ user: { id: 'u1', roles: ['viewer'] } }, res, () => { called = true; });
            assert.equal(called, false);
            assert.equal(res.statusCode, 403);
            assert.deepStrictEqual(res.body, { error: 'forbidden' });
          `,
        },
        {
          name: 'a user with a malformed roles value is forbidden, not crashed',
          code: `
            assert.equal(typeof mod.makeRequireRole, 'function', 'export a function named makeRequireRole');
            const mw = mod.makeRequireRole('admin');
            ${RES}
            let called = false;
            mw({ user: { id: 'u1', roles: 'admin' } }, res, () => { called = true; });
            assert.equal(called, false);
            assert.equal(res.statusCode, 403);
            assert.deepStrictEqual(res.body, { error: 'forbidden' });
          `,
        },
      ],
      hints: [
        '401 and 403 are different statements: "I do not know you" vs "I know you, and no".',
        'Guard the roles shape — the last test hands you roles as a STRING, which must 403, not throw.',
      ],
      explanation:
        'The 401/403 split carries real meaning: 401 invites the client to authenticate (attach a credential and retry), 403 says a verified identity lacks the privilege — retrying will not help. The malformed-roles test encodes fail-closed at the HTTP layer: a corrupt identity object degrades to "forbidden", never to a 500 and never to access. Chained after requireAuth, these two middlewares reproduce the classic guard stack of real Express apps.',
    }),
    codeEx({
      slug: 'delete-note-handler',
      title: 'Delete with an admin override',
      difficulty: 2,
      skills: ['authorization', 'crud-validation'],
      reviewOf: 'auth-flows/authorization/ownership-and-guards/update-note-handler',
      prompt: `Export \`makeDeleteNote(notes)\`: a factory over an injected array of notes \`{ id, ownerId, title }\` that returns a handler \`(req, res)\`. An earlier middleware set \`req.user\` to the verified identity \`{ id, roles }\`; the note id is \`req.params.id\`.\n\n- The caller may delete the note when they own it (\`ownerId === req.user.id\`) OR when \`req.user.roles\` is an ARRAY containing \`'admin'\`.\n- Then remove the note from the injected array (mutate it, as a database delete would) and respond \`200\` with \`{ deleted: <id> }\`.\n- A missing note, or one the caller may not delete, gets \`404\` with \`{ error: 'not found' }\`, and the array stays unchanged.\n- Privilege comes ONLY from \`req.user\`. Anything in \`req.query\` or \`req.body\` (for example \`?role=admin\`) is attacker-controlled and must be ignored.${CONV}`,
      starter: code`
        export function makeDeleteNote(notes) {
          return (req, res) => {
            // find the note, decide owner-or-admin from req.user, then remove it or answer 404
          };
        }
      `,
      solution: code`
        export function makeDeleteNote(notes) {
          return (req, res) => {
            const index = notes.findIndex((n) => n.id === req.params.id);
            const note = notes[index];
            const isAdmin = Array.isArray(req.user.roles) && req.user.roles.includes('admin');
            if (!note || (note.ownerId !== req.user.id && !isAdmin)) {
              return res.status(404).json({ error: 'not found' });
            }
            notes.splice(index, 1);
            return res.status(200).json({ deleted: note.id });
          };
        }
      `,
      tests: [
        {
          name: 'the owner deletes their own note',
          code: `
            assert.equal(typeof mod.makeDeleteNote, 'function', 'export a function named makeDeleteNote');
            const notes = [{ id: 'n1', ownerId: 'u1', title: 'a' }, { id: 'n2', ownerId: 'u2', title: 'b' }];
            const handler = mod.makeDeleteNote(notes);
            ${RES}
            handler({ user: { id: 'u1', roles: ['viewer'] }, params: { id: 'n1' }, query: {}, body: {} }, res);
            assert.equal(res.statusCode, 200);
            assert.deepStrictEqual(res.body, { deleted: 'n1' });
            assert.deepStrictEqual(notes.map((n) => n.id), ['n2'], 'only n1 is removed');
          `,
        },
        {
          name: "an admin may delete someone else's note",
          code: `
            assert.equal(typeof mod.makeDeleteNote, 'function', 'export a function named makeDeleteNote');
            const notes = [{ id: 'n1', ownerId: 'u1', title: 'a' }, { id: 'n2', ownerId: 'u2', title: 'b' }];
            const handler = mod.makeDeleteNote(notes);
            ${RES}
            handler({ user: { id: 'boss', roles: ['editor', 'admin'] }, params: { id: 'n2' }, query: {}, body: {} }, res);
            assert.equal(res.statusCode, 200);
            assert.deepStrictEqual(res.body, { deleted: 'n2' });
            assert.deepStrictEqual(notes.map((n) => n.id), ['n1']);
          `,
        },
        {
          name: "a non-owner without admin gets 404 and nothing is deleted",
          code: `
            assert.equal(typeof mod.makeDeleteNote, 'function', 'export a function named makeDeleteNote');
            const notes = [{ id: 'n1', ownerId: 'u1', title: 'a' }];
            const handler = mod.makeDeleteNote(notes);
            ${RES}
            handler({ user: { id: 'u2', roles: ['editor'] }, params: { id: 'n1' }, query: {}, body: {} }, res);
            assert.equal(res.statusCode, 404);
            assert.deepStrictEqual(res.body, { error: 'not found' });
            assert.equal(notes.length, 1, 'the note must still exist');
          `,
        },
        {
          name: 'an unknown id gets the same 404',
          code: `
            assert.equal(typeof mod.makeDeleteNote, 'function', 'export a function named makeDeleteNote');
            const notes = [{ id: 'n1', ownerId: 'u1', title: 'a' }];
            const handler = mod.makeDeleteNote(notes);
            ${RES}
            handler({ user: { id: 'u1', roles: [] }, params: { id: 'nope' }, query: {}, body: {} }, res);
            assert.equal(res.statusCode, 404);
            assert.deepStrictEqual(res.body, { error: 'not found' });
            assert.equal(notes.length, 1, 'nothing may be removed for an unknown id');
          `,
        },
        {
          name: 'an admin claim in the query string or body grants nothing',
          code: `
            assert.equal(typeof mod.makeDeleteNote, 'function', 'export a function named makeDeleteNote');
            const notes = [{ id: 'n1', ownerId: 'u1', title: 'a' }];
            const handler = mod.makeDeleteNote(notes);
            ${RES}
            handler({ user: { id: 'u2', roles: ['viewer'] }, params: { id: 'n1' }, query: { role: 'admin' }, body: { roles: ['admin'], ownerId: 'u2' } }, res);
            assert.equal(res.statusCode, 404);
            assert.equal(notes.length, 1, 'request input must never grant privilege');
          `,
        },
        {
          name: 'a malformed roles value fails closed',
          code: `
            assert.equal(typeof mod.makeDeleteNote, 'function', 'export a function named makeDeleteNote');
            const notes = [{ id: 'n1', ownerId: 'u1', title: 'a' }];
            const handler = mod.makeDeleteNote(notes);
            ${RES}
            handler({ user: { id: 'u2', roles: 'admin' }, params: { id: 'n1' }, query: {}, body: {} }, res);
            assert.equal(res.statusCode, 404, "roles must be an array: the STRING 'admin' also has .includes('admin')");
            assert.equal(notes.length, 1);
          `,
        },
      ],
      hints: [
        'Use findIndex so you can both test for the note and splice it out.',
        "Compute isAdmin as Array.isArray(req.user.roles) && req.user.roles.includes('admin'); a string also has an includes method.",
        'Decide before you mutate: the 404 path must leave the array exactly as it was.',
      ],
      explanation:
        'Compared with the update challenge, the gate gains a second way in (the admin override) and the write becomes a removal, but the rules stay the same: privilege is read only from the verified req.user, never from query or body, and a forbidden note looks exactly like a missing one. The Array.isArray check matters because "admin".includes("admin") is true, so a corrupted roles string would otherwise grant admin. Checking permission before splicing keeps the failure path free of side effects.',
    }),
    codeEx({
      slug: 'update-note-handler',
      title: 'Challenge: ownership-scoped update',
      difficulty: 3,
      skills: ['authorization', 'crud-validation'],
      prompt: `Export \`makeUpdateNote(notes)\` — a factory over an injected array of note objects \`{ id, ownerId, title, body }\`, returning a handler \`(req, res)\`. The request carries \`req.userId\` (set by requireAuth), \`req.params.id\`, and \`req.body\`:\n\n- Find the note with \`id === req.params.id\`. If it does not exist OR its \`ownerId !== req.userId\`, respond \`404\` with \`{ error: 'not found' }\` — same answer for both, no existence leaks.\n- Otherwise copy ONLY the fields \`title\` and \`body\` from \`req.body\` onto the note (each only when present as an own property — mass-assignment defense), then respond \`200\` with \`res.json({ ...note })\`.${CONV}`,
      starter: code`
        export function makeUpdateNote(notes) {
          return (req, res) => {
            // 1. find by req.params.id
            // 2. the ownership gate -> one 404 for missing AND foreign
            // 3. allowlisted field copy, then 200 with a copy of the note
          };
        }
      `,
      solution: code`
        export function makeUpdateNote(notes) {
          return (req, res) => {
            const note = notes.find((n) => n.id === req.params.id);
            if (!note || note.ownerId !== req.userId) {
              return res.status(404).json({ error: 'not found' });
            }
            for (const key of ['title', 'body']) {
              if (Object.hasOwn(req.body, key)) note[key] = req.body[key];
            }
            return res.status(200).json({ ...note });
          };
        }
      `,
      tests: [
        {
          name: 'the owner updates their note',
          code: `
            assert.equal(typeof mod.makeUpdateNote, 'function', 'export a function named makeUpdateNote');
            const notes = [{ id: 'n1', ownerId: 'u1', title: 'old', body: 'text' }];
            const handler = mod.makeUpdateNote(notes);
            ${RES}
            handler({ userId: 'u1', params: { id: 'n1' }, body: { title: 'new' } }, res);
            assert.equal(res.statusCode, 200);
            assert.deepStrictEqual(res.body, { id: 'n1', ownerId: 'u1', title: 'new', body: 'text' });
            assert.equal(notes[0].title, 'new', 'the stored note must be updated');
          `,
        },
        {
          name: "someone else's note returns 404 and stays unchanged",
          code: `
            assert.equal(typeof mod.makeUpdateNote, 'function', 'export a function named makeUpdateNote');
            const notes = [{ id: 'n1', ownerId: 'u1', title: 'old', body: 'text' }];
            const handler = mod.makeUpdateNote(notes);
            ${RES}
            handler({ userId: 'u2', params: { id: 'n1' }, body: { title: 'hacked' } }, res);
            assert.equal(res.statusCode, 404, 'foreign notes answer 404, not 403 — no existence leak');
            assert.deepStrictEqual(res.body, { error: 'not found' });
            assert.equal(notes[0].title, 'old', 'the note must be untouched');
          `,
        },
        {
          name: 'an unknown id returns the same 404',
          code: `
            assert.equal(typeof mod.makeUpdateNote, 'function', 'export a function named makeUpdateNote');
            const handler = mod.makeUpdateNote([]);
            ${RES}
            handler({ userId: 'u1', params: { id: 'nope' }, body: { title: 'x' } }, res);
            assert.equal(res.statusCode, 404);
            assert.deepStrictEqual(res.body, { error: 'not found' });
          `,
        },
        {
          name: 'mass assignment is blocked: ownerId in the body is ignored',
          code: `
            assert.equal(typeof mod.makeUpdateNote, 'function', 'export a function named makeUpdateNote');
            const notes = [{ id: 'n1', ownerId: 'u1', title: 'old', body: 'text' }];
            const handler = mod.makeUpdateNote(notes);
            ${RES}
            handler({ userId: 'u1', params: { id: 'n1' }, body: { title: 'new', ownerId: 'mallory', id: 'n99' } }, res);
            assert.equal(res.statusCode, 200);
            assert.equal(notes[0].ownerId, 'u1', 'ownerId must never come from the body');
            assert.equal(notes[0].id, 'n1', 'id must never come from the body');
            assert.equal(notes[0].title, 'new');
          `,
        },
        {
          name: 'a body with only "body" updates just that field',
          code: `
            assert.equal(typeof mod.makeUpdateNote, 'function', 'export a function named makeUpdateNote');
            const notes = [{ id: 'n1', ownerId: 'u1', title: 'keep', body: 'old' }];
            const handler = mod.makeUpdateNote(notes);
            ${RES}
            handler({ userId: 'u1', params: { id: 'n1' }, body: { body: 'new text' } }, res);
            assert.equal(res.statusCode, 200);
            assert.deepStrictEqual(res.body, { id: 'n1', ownerId: 'u1', title: 'keep', body: 'new text' });
          `,
        },
      ],
      hints: [
        'This is findOwned + pickAllowed + a recorder response, composed.',
        'The ownership gate comes BEFORE any field copying — reject first, then work.',
        "Iterate the allowlist ['title', 'body'], not Object.keys(req.body) — the body is the untrusted side.",
      ],
      explanation:
        'One handler, three defenses from three lessons: identity comes from req.userId (set by verified auth, not the body), the lookup is ownership-gated with a non-leaking 404, and the write copies only allowlisted fields so `ownerId: "mallory"` in the body is dead on arrival. This layered shape — authenticate, scope, allowlist — is the skeleton of every safe mutation endpoint you will ever write.',
    }),
    reviewEx({
      slug: 'review-invoice-endpoint',
      title: 'Review: "simplify the invoice lookup, add PATCH"',
      prompt: 'A teammate opens a PR titled **"Simplify invoice lookup and add PATCH /api/invoices/:id"**. `requireAuth` sets `req.userId` from the verified session. Flag every line that introduces a problem and tag it.',
      before: code`
        router.get('/api/invoices/:id', requireAuth, async (req, res) => {
          const invoice = await db.get('SELECT * FROM invoices WHERE id = ? AND owner_id = ?', req.params.id, req.userId);
          if (!invoice) return res.status(404).json({ error: 'not found' });
          res.json(invoice);
        });
      `,
      after: code`
        router.get('/api/invoices/:id', requireAuth, async (req, res) => {
          const invoice = await db.get('SELECT * FROM invoices WHERE id = ?', req.params.id);
          if (!invoice) return res.status(404).json({ error: 'not found' });
          res.json(invoice);
        });

        router.patch('/api/invoices/:id', requireAuth, async (req, res) => {
          const invoice = await db.get('SELECT * FROM invoices WHERE id = ? AND owner_id = ?', req.params.id, req.userId);
          if (!invoice) return res.status(403).json({ error: 'forbidden' });
          await db.update('invoices', req.params.id, { ...req.body });
          res.json({ ...invoice, ...req.body });
        });
      `,
      issues: [
        { match: "WHERE id = ?', req.params.id);", category: 'security', note: 'The "simplification" dropped the owner scope: any logged-in user can read any invoice by changing the id (IDOR). Keep `AND owner_id = ?` with `req.userId`.' },
        { match: 'status(403)', category: 'security', note: 'A 403 for "exists but not yours" next to a 404 for "missing" is an existence oracle. Answer 404 for both, like the GET handler.' },
        { match: '{ ...req.body }', category: 'security', note: 'Mass assignment: the client can set `owner_id`, `total` or `paid`. Copy an allowlist of editable fields.' },
      ],
      hints: ['Compare the GET query before and after.', 'What can a client put in the PATCH body?'],
      explanation: 'All three are authorization bugs that tests written by the author rarely catch, because the author only ever requests their own invoices. A review checklist for any handler: where does the identity come from, is every query scoped by it, does "not yours" look like "missing", and which fields may the body change?',
      skills: ['authorization', 'code-reading'],
    }),
    explainBack({
      slug: 'explain-idor',
      title: 'Explain it: scoping every query',
      prompt: 'explain what an IDOR is, why the owner id must come from the verified session rather than the request, and why "not yours" usually answers 404.',
      points: [
        ['scope-query', 'IDOR: fetching by id without an owner check; scope every read, update and delete by the authenticated user\'s id.'],
        ['identity-source', 'Bodies, query strings and hidden fields are client-controlled; only `req.userId` from verified auth is trustworthy.'],
        ['no-oracle', 'Answering 404 for both missing and foreign ids stops attackers learning which ids exist.'],
      ],
      answer: 'An IDOR is a handler that loads /invoices/42 by id alone, so changing the number shows someone else\'s data. Every query must be scoped by req.userId, which comes from the verified session, because anything in the body or URL is chosen by the client. Answering 404 for "not yours" hides which ids exist.',
      explanation: 'Horizontal access control is a rule applied at every data access, not a check bolted onto a few routes.',
      skills: ['authorization'],
    }),
  ]
);

export default module_('authorization', 'Authorization and IDOR', [rolesLesson, ownershipLesson]);
