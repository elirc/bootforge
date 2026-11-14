import { lesson, module_, matchEx, code } from '../_lib.mjs';
import { hunt, checkedQuiz, traceViz, annotateViz, fence } from '../_reading.mjs';
import { finishLesson } from './finish.mjs';

const AUTH = code`
  // auth.js: sessions, roles and permissions for a project tracker
  const ROLE_PERMS = {
    viewer: ['task:read'],
    member: ['task:read', 'task:create', 'task:update:own'],
    admin: ['task:read', 'task:create', 'task:update:any', 'task:delete'],
  };
  const SESSION_TTL_MS = 30 * 60 * 1000;

  function sessionUser(sessions, token, now) {
    const s = sessions.get(token);
    if (!s) return null;
    if (now - s.lastSeen > SESSION_TTL_MS) {
      sessions.delete(token);
      return null;
    }
    s.lastSeen = now;
    return s.user;
  }

  function can(user, action, resource = null) {
    if (!user) return false;
    const perms = ROLE_PERMS[user.role] ?? [];
    if (action === 'task:update') {
      if (perms.includes('task:update:any')) return resource.projectId === user.projectId;
      return perms.includes('task:update:own') && resource.ownerId === user.id;
    }
    return perms.includes(action) && (resource === null || resource.projectId === user.projectId);
  }

  function useResetToken(tokens, token, now) {
    const t = tokens.get(token);
    if (!t || t.usedAt !== null || now > t.expiresAt) return { ok: false };
    t.usedAt = now;
    return { ok: true, userId: t.userId };
  }
`;
const PEOPLE = `const MIN = 60 * 1000;
const ana = { id: 1, role: 'member', projectId: 'p1' };
const bob = { id: 2, role: 'admin', projectId: 'p1' };
const eve = { id: 3, role: 'admin', projectId: 'p2' };
const vic = { id: 4, role: 'viewer', projectId: 'p1' };
const task = { id: 10, ownerId: 1, projectId: 'p1' };
const sessions = () => new Map([['tok-ana', { user: ana, lastSeen: 0 }]]);
const tokens = () => new Map([['reset-1', { userId: 1, expiresAt: 15 * MIN, usedAt: null }]]);`;

const authMd = `
## Auth code: read it like an attacker

> **Recap** from [Auth middleware](/lesson/express-api/middleware-and-routing/auth-middleware): authentication answers who the user is, and authorization then checks what this user may do to this resource. This lesson reads the second half, where one operator can open the door.

Session checks, permission functions and reset tokens are short, and each line is a security decision. Reading them, ask for **every** branch: *who could reach this with the wrong identity, the wrong role, the wrong project, or at the wrong time?*

- **Units:** TTLs in milliseconds vs seconds vs minutes. \`30 * 60\` is 30 minutes only if the clock is in seconds.
- **Scope:** "admin" almost always means "admin **of this project/tenant**". A role check without a scope check is a cross-tenant hole.
- **Combining conditions:** \`&&\` vs \`||\` in a permission check is the difference between "member and owner" and "member or owner".
- **One-time things stay one-time:** reset and invite tokens must be marked used, and checked before use.
- **Unknown values fail closed:** an unknown role should get *no* permissions, not crash or get all of them.

### Worked example

${annotateViz({
  title: 'auth.js',
  code: AUTH,
  regions: [
    { lines: [2, 6], kind: 'note', label: 'Role → permissions', note: '`update:own` vs `update:any` is the core of "members edit their own, admins edit everything in the project".' },
    { lines: [7, 7], kind: 'risk', label: 'TTL in milliseconds', note: '`now` is a millisecond clock, so the constant must be too.' },
    { lines: [9, 18], kind: 'flow', label: 'Sliding session', note: 'Expired → delete and reject; otherwise refresh `lastSeen`.' },
    { lines: [20, 28], kind: 'risk', label: 'Permission check', note: 'Unknown roles get `[]`. Every grant is also scoped to the user\'s project.' },
    { lines: [30, 35], kind: 'state', label: 'Reset token', note: 'Missing, used, or expired → reject. Mark it used **before** returning success.' },
  ],
})}

${await traceViz({
  title: 'Who may update task 10?',
  code: AUTH + '\n\n' + PEOPLE + "\nfor (const u of [ana, bob, eve, vic]) console.log(u.id, u.role, u.projectId, can(u, 'task:update', task));",
  probes: { 23: ['user.id', 'perms'], 25: ['resource.ownerId', 'user.id'] },
  notes: {
    23: ['Ana: a member, so no `update:any`. The ownership rule on line 25 decides.', 'Bob: an admin with `update:any`, and the task is in his project p1, so he is allowed.', 'Eve: also `update:any`, but she is in project p2, so the project check on line 24 denies her.', 'Vic: a viewer, with no update permission at all.'],
    25: ['Ana has `update:own` and owns the task: allowed.', 'Vic lacks `update:own`: denied.'],
  },
})}

### Common mistakes

- TTL constants in the wrong unit, so sessions expire after 1.8 seconds, or after 50 days.
- Admin checks without a project/tenant check.
- \`||\` where \`&&\` was meant in a permission rule.
- Tokens that are checked but never marked as used (replayable password resets).
- \`ROLE_PERMS[user.role].includes(...)\` crashing on an unknown role, or worse, defaulting to admin.
`;

// Decoys (D-02): harmless edits, a different set per hunt variant, so a hunt can't be solved by diffing.
const AUTH_DECOYS = [
  { from: "  viewer: ['task:read'],\n  member: ['task:read', 'task:create', 'task:update:own'],", to: "  member: ['task:read', 'task:create', 'task:update:own'],\n  viewer: ['task:read']," },
  { from: 'if (!s) return null;', to: 'if (s === undefined) return null;' },
  { rename: ['t', 'record'] },
  { from: 'return perms.includes(action) && (resource === null || resource.projectId === user.projectId);', to: 'return (resource === null || resource.projectId === user.projectId) && perms.includes(action);' },
];

const authHunts = await hunt(AUTH, { prelude: PEOPLE, skills: ['authorization'], decoys: AUTH_DECOYS }, [
  { slug: 'spot-ttl-units', title: 'Logged out after two seconds', skills: ['authentication'],
    from: 'const SESSION_TTL_MS = 30 * 60 * 1000;', to: 'const SESSION_TTL_MS = 30 * 60;',
    prompt: 'After a deploy, users are logged out almost immediately: a request 5 minutes after the last one finds the session expired, although sessions should last 30 minutes. Click the line that causes it.',
    driver: "const s = sessions();\nconsole.log(sessionUser(s, 'tok-ana', 5 * MIN)?.id ?? 'expired', s.size);", buggy: 'expired 0', fixed: '1 1',
    hints: ['`now` is in milliseconds. How long is `30 * 60` milliseconds?'],
    explanation: '`30 * 60` is the number of **seconds** in 30 minutes, but the session clock is in milliseconds, so the TTL is 1.8 seconds. Names like `_MS` exist precisely so readers can check the unit. Here the name was right and the value wrong.' },
  { slug: 'spot-admin-unscoped', title: 'Admins of other projects can edit our tasks',
    from: "if (perms.includes('task:update:any')) return resource.projectId === user.projectId;", to: "if (perms.includes('task:update:any')) return true;",
    prompt: 'Eve is an admin of project **p2**, but she was able to edit a task in project **p1**. Click the line that causes it.',
    driver: "console.log(can(eve, 'task:update', task), can(bob, 'task:update', task), can(eve, 'task:read', task));", buggy: 'true true false', fixed: 'false true false',
    hints: ['Compare the admin branch of the update rule with the general rule at the end of `can`.'],
    explanation: '"Admin" was checked, but "admin of *which* project" was not. The read rule at the bottom still scopes by project, which is why Eve can\'t read the task she can edit. Every grant needs a scope.' },
  { slug: 'spot-or-owner', title: 'Members can edit everyone\'s tasks',
    from: "return perms.includes('task:update:own') && resource.ownerId === user.id;", to: "return perms.includes('task:update:own') || resource.ownerId === user.id;",
    prompt: 'Ana (a member) edited a task owned by Bob. Members should only edit their own tasks. Click the line that causes it.',
    driver: "console.log(can(ana, 'task:update', { ...task, ownerId: 2 }), can(vic, 'task:update', task), can(ana, 'task:update', task));", buggy: 'true false true', fixed: 'false false true',
    hints: ['Read the condition out loud with "and" and then with "or".'],
    explanation: 'With `||`, having the `update:own` permission is enough on its own, so every member can edit every task. The rule is "has the permission **and** owns the task". Viewers are unaffected in this example only because they don\'t own the task; a viewer who owned one could edit it.' },
  { slug: 'spot-token-reuse', title: 'Reset links work forever', skills: ['authentication'],
    from: 'if (!t || t.usedAt !== null || now > t.expiresAt) return { ok: false };', to: 'if (!t || now > t.expiresAt) return { ok: false };',
    prompt: 'A password-reset link from an old email (already used once) can be used again to change the password, as long as it is within 15 minutes. Click the line that causes it.',
    driver: "const tk = tokens();\nconsole.log(useResetToken(tk, 'reset-1', 1 * MIN).ok, useResetToken(tk, 'reset-1', 2 * MIN).ok, useResetToken(tk, 'reset-1', 20 * MIN).ok);", buggy: 'true true false', fixed: 'true false false',
    hints: ['`usedAt` is set after a successful use. Is it ever checked?'],
    explanation: 'The function marks the token as used but never refuses a used token, so the "single-use" token is reusable until it expires. One-time credentials need both halves: check `usedAt`, and set it. (In a real database, do both in one conditional `UPDATE … WHERE used_at IS NULL` to prevent races.)' },
  { slug: 'spot-unknown-role', title: 'A new role crashes the API', skills: ['error-handling'],
    from: 'const perms = ROLE_PERMS[user.role] ?? [];', to: 'const perms = ROLE_PERMS[user.role];',
    prompt: 'Product added a "guest" role in the admin UI before the backend knew about it. Every request from a guest now returns **500** instead of being denied. Click the line that causes it.',
    driver: "try { console.log(can({ id: 9, role: 'guest', projectId: 'p1' }, 'task:read', task)); } catch (e) { console.log('500:', e.message); }", buggy: "500: Cannot read properties of undefined (reading 'includes')", fixed: 'false',
    hints: ['What is `ROLE_PERMS["guest"]`?'],
    explanation: 'An unknown role has no entry, so `perms` is `undefined` and `.includes` throws. The original falls back to an empty list: unknown roles **fail closed** (no permissions) instead of crashing. Never let a missing configuration entry turn into "allow" or "500".' },
]);

const authLesson = lesson('sessions-permissions', 'Sessions, Roles & Permission Checks', authMd, [
  ...authHunts,
  await checkedQuiz({
    slug: 'quiz-permission-matrix', title: 'Fill in the permission matrix', difficulty: 2, skills: ['code-reading', 'authorization'],
    prompt: 'Using the **original** `can`, what does this print?\n\n' + fence(code`
      const other = { id: 11, ownerId: 2, projectId: 'p1' };
      console.log([
        can(ana, 'task:create'),
        can(vic, 'task:create'),
        can(ana, 'task:update', other),
        can(bob, 'task:delete', other),
        can(eve, 'task:delete', other),
        can(null, 'task:read'),
      ].join(' '));
    `),
    run: { title: 'six checks', code: AUTH + '\n\n' + PEOPLE + "\nconst other = { id: 11, ownerId: 2, projectId: 'p1' };\nconsole.log([can(ana, 'task:create'), can(vic, 'task:create'), can(ana, 'task:update', other), can(bob, 'task:delete', other), can(eve, 'task:delete', other), can(null, 'task:read')].join(' '));", probes: { 23: ['user.id', 'action'] } },
    options: ['true false false true false false', 'true false true true true false', 'false false false true false false', 'true false false false false false'],
    answer: 'true false false true false false',
    hints: ['Without a resource, only the permission list matters.', 'Eve has `task:delete`, but the general rule also checks the project.'],
    explanation: 'Members may create, viewers may not. Ana doesn\'t own task 11, so she can\'t update it. Bob (admin of p1) may delete it, while Eve (admin of p2) may not, because the general rule scopes by project. A missing user is always denied.',
  }),
  matchEx({
    slug: 'match-auth-smells', title: 'Auth code smells', skills: ['code-reading', 'authorization'],
    prompt: 'Match each line to the attack or failure it enables.',
    pairs: [
      ['`if (user.role === "admin") return true;`', 'Admins of one tenant act in another'],
      ['`const TTL = 30 * 60; // ms`', 'Sessions expire almost immediately'],
      ['`hasPerm || isOwner`', 'Anyone with the permission edits anything'],
      ['Token checked, `usedAt` never compared', 'Replayed password-reset links'],
      ['`ROLE_PERMS[role].includes(p)`', 'Unknown roles cause 500 errors'],
    ],
    explanation: 'Each smell is a single line, and each is a real incident category. Reading auth code slowly, one branch at a time, is cheaper than the incident.',
  }),
]);
await finishLesson(authLesson, 'crud-auth/sessions-permissions', { hunts: authHunts, retrieves: { 'spot-admin-unscoped': 'express-api/middleware-and-routing/authn-then-authz' } });

export default module_('crud-auth', 'Auth & Permission Logic', [authLesson]);
