import { lesson, module_, quiz, matchEx, reviewEx, branchEx, fnEx, retrieve, code } from '../_lib.mjs';
import { hunt, huntFix, huntTest } from '../_reading.mjs';
import { EXPLAIN_BACKS } from './explain-backs.mjs';

// AI-assisted development (73), module 5: security review of generated auth code, and deciding what not to
// delegate (c20, wave 15).

// ---------------------------------------------------------------- lesson: security review of generated auth code
// Dependencies are injected so every run is deterministic: production passes randomBytes-based newId/newSalt.
export const AUTH = code`
  import { scryptSync, timingSafeEqual } from 'node:crypto';

  function hashPassword(password, salt) {
    return scryptSync(password, salt, 32).toString('hex');
  }

  function safeNext(next) {
    if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//') || next.includes('\\\\')) return '/tasks';
    return next;
  }

  function createAuth({ users, sessions, newId, newSalt }) {
    return {
      signup(body) {
        const email = String(body.email ?? '').trim().toLowerCase();
        if (users.has(email)) return { status: 409 };
        const salt = newSalt();
        users.set(email, { email, role: 'member', salt, hash: hashPassword(String(body.password), salt) });
        return { status: 201 };
      },
      login(body, currentSid) {
        const email = String(body.email ?? '').trim().toLowerCase();
        const user = users.get(email);
        const given = user ? Buffer.from(hashPassword(String(body.password), user.salt), 'hex') : null;
        const ok = user !== undefined && timingSafeEqual(given, Buffer.from(user.hash, 'hex'));
        if (!ok) return { status: 401, error: 'invalid_credentials' };
        if (currentSid) sessions.delete(currentSid);
        const sid = newId();
        sessions.set(sid, { email, role: user.role });
        return { status: 200, cookie: 'sid=' + sid + '; HttpOnly; Secure; SameSite=Lax; Path=/', redirect: safeNext(body.next) };
      },
    };
  }
`;

export const AUTH_SEED = `let n = 0;
const users = new Map();
const sessions = new Map();
const auth = createAuth({ users, sessions, newId: () => 'sid' + (++n), newSalt: () => 'salt' + (++n) });
auth.signup({ email: 'ana@example.test', password: 'correct horse' });
const show = (x) => console.log(JSON.stringify(x));`;

const AUTH_DECOYS = [
  { from: "const email = String(body.email ?? '').trim().toLowerCase();\n      const user = users.get(email);", to: "const email = String(body.email ?? '').toLowerCase().trim();\n      const user = users.get(email);" },
  { rename: ['given', 'candidate'] },
  { from: "if (users.has(email)) return { status: 409 };", to: "if (users.get(email) !== undefined) return { status: 409 };" },
  { from: "return scryptSync(password, salt, 32).toString('hex');", to: "return scryptSync(String(password), salt, 32).toString('hex');" },
];

export const authHunts = await hunt(AUTH, { prelude: AUTH_SEED, skills: ['ai-assisted-dev', 'authorization'], decoys: AUTH_DECOYS }, [
  { slug: 'spot-session-fixation', title: 'A session id planted before login still works after it', skills: ['tokens'],
    from: 'const sid = newId();', to: 'const sid = currentSid ?? newId();',
    prompt: 'An attacker gets a victim to browse with the session cookie `sid=planted`. The victim logs in. Afterwards the attacker\'s `planted` id is a logged-in session for the victim. Click the line that causes it.',
    driver: "const r = auth.login({ email: 'ana@example.test', password: 'correct horse' }, 'planted');\nshow([r.cookie.split(';')[0], sessions.has('planted')]);",
    buggy: '["sid=planted",true]', fixed: '["sid=sid2",false]',
    hints: ['Where does the session id that login hands out come from?'],
    explanation: 'Login must always issue a **new** session id. Reusing the id the browser arrived with lets anyone who planted that id ride the victim\'s login (session fixation). The generated version looks like a convenience ("keep the session if there is one"), and the delete on the line before it makes the code look careful while the reuse undoes it.' },
  { slug: 'spot-open-redirect', title: 'Login sends users to another site', skills: ['injection-defense'],
    from: " || next.startsWith('//') ||", to: ' ||',
    prompt: 'A phishing mail links to `/login?next=//evil.example/fake-login`. After a real login, the browser goes to `evil.example`. Click the line that causes it.',
    driver: "show(['/tasks/7', '//evil.example/fake-login', 'https://evil.example', '/\\\\evil.example'].map(safeNext));",
    buggy: '["/tasks/7","//evil.example/fake-login","/tasks","/tasks"]', fixed: '["/tasks/7","/tasks","/tasks","/tasks"]',
    hints: ['How does a browser read a path that starts with two slashes?'],
    explanation: '`//evil.example/x` starts with `/`, but browsers read it as a protocol-relative URL to another host. A redirect target must be a same-origin path: starts with one `/`, not `//`, and no backslash (some browsers treat `/\\` like `//`). The generated check "starts with /" is the most common open-redirect bug.' },
  { slug: 'spot-role-from-body', title: 'Anyone can sign up as an admin', skills: ['crud-validation'],
    from: "users.set(email, { email, role: 'member',", to: "users.set(email, { email, role: body.role ?? 'member',",
    prompt: 'A user signs up with `{ "email": "eve@example.test", "password": "pw", "role": "admin" }`, logs in, and their session has the admin role. Click the line that causes it.',
    driver: "auth.signup({ email: 'eve@example.test', password: 'pw', role: 'admin' });\nauth.login({ email: 'eve@example.test', password: 'pw' });\nshow([...sessions.values()].map((s) => s.role));",
    buggy: '["admin"]', fixed: '["member"]',
    hints: ['Which field of the stored user comes from the request body?'],
    explanation: 'The role is copied from the request body, so the caller chooses their own privileges (mass assignment). Generated code often maps "body field to column" generously. A signup sets server-decided fields itself; only email and password come from the client.' },
  { slug: 'spot-login-enumeration', title: 'The login error tells attackers which emails have accounts', skills: ['authorization'],
    from: "if (!ok) return { status: 401, error: 'invalid_credentials' };", to: "if (!ok) return { status: 401, error: user ? 'wrong_password' : 'no_such_user' };",
    prompt: 'A script tries thousands of emails with a dummy password and keeps the ones whose login error differs. Click the line that lets it tell registered emails from unregistered ones.',
    driver: "show([auth.login({ email: 'ana@example.test', password: 'x' }).error, auth.login({ email: 'zed@example.test', password: 'x' }).error]);",
    buggy: '["wrong_password","no_such_user"]', fixed: '["invalid_credentials","invalid_credentials"]',
    hints: ['Compare the two failure answers. Should they differ?'],
    explanation: 'Two different errors turn the login form into an account-existence oracle. "Helpful" error messages are a common generated default. The house rule is one answer for every failed login; the email appears only in the user\'s own inbox.' },
  { slug: 'spot-cookie-no-httponly', title: 'Page scripts can read the session cookie', skills: ['tokens'],
    from: "'; HttpOnly; Secure; SameSite=Lax; Path=/'", to: "'; Secure; SameSite=Lax; Path=/'",
    prompt: 'A security scan reports that `document.cookie` on the app\'s pages contains the session id, so any injected script could steal it. Click the line that causes it.',
    driver: "show(auth.login({ email: 'ana@example.test', password: 'correct horse' }).cookie);",
    buggy: '"sid=sid2; Secure; SameSite=Lax; Path=/"', fixed: '"sid=sid2; HttpOnly; Secure; SameSite=Lax; Path=/"',
    hints: ['Which cookie attribute hides a cookie from page scripts?'],
    explanation: 'Without `HttpOnly` the session cookie is visible to JavaScript, so one XSS bug becomes a stolen session. Session cookies are `HttpOnly; Secure; SameSite=Lax` (or Strict) with `Path=/`. Generated cookie strings often drop one attribute, and nothing fails until someone looks.' },
]);

const A = Object.fromEntries(authHunts.map((e) => [e.id, e]));

const authMd = `
## Security review of generated auth code

Assistants learned from a lot of old code, and old code is full of outdated security patterns: \`sha256(password)\`, \`Math.random()\` tokens, "keep the session if there is one", redirects to any path that starts with \`/\`, friendly errors that say which email exists. Generated auth code therefore gets **the same security review as hand-written code**, against the same rules, with extra suspicion where it looks most convenient.

> **Recap.** Login issues a new session id and stores only a hash of it ([Sessions: login and logout](/lesson/auth-flows/sessions-cookies/login-logout)); a redirect goes only to a same-origin path checked after normalization ([Redirects and rate limits](/lesson/auth-flows/web-attacks/redirects-rate-limits)). This lesson checks generated code against those rules.

### The auth review list

1. **Passwords:** a slow salted KDF (scrypt, argon2, bcrypt) with per-user salt; never a plain hash.
2. **Tokens:** from \`crypto.randomBytes\` or \`randomUUID\`, never \`Math.random\`; single use; stored hashed; with an expiry.
3. **Sessions:** a new id at login and privilege change; cookie \`HttpOnly; Secure; SameSite\`; logout deletes the server session.
4. **Answers:** one error for every failed login or reset request, so emails do not leak.
5. **Inputs:** server-decided fields (role, owner, verified) never come from the body; redirect targets are same-origin paths.

### Worked example

The assistant generated a signup and login module (dependencies injected, so it runs deterministically). Read \`login\` with the list: the password is checked with \`scryptSync\` and the record's own salt, and compared with \`timingSafeEqual\` (passwords ✓). Every failure answers \`invalid_credentials\` (answers ✓). The planted session id is deleted and a new id is issued with \`newId()\` (sessions ✓), and the cookie carries \`HttpOnly; Secure; SameSite=Lax; Path=/\`. \`safeNext\` rejects anything that is not a single-slash path without backslashes (inputs ✓). The five hunts below are five ways this exact module came back wrong, each one line long, each one a real vulnerability, and none of them failing a happy-path test.

### Common mistakes

- Reviewing generated auth code for style because "it is a standard pattern".
- Accepting \`startsWith('/')\` as a redirect check.
- Copying a body field into the user record because the column exists.
- Treating a friendly, specific error message as a usability win on a login form.
`;

const fixFixation = huntFix(authHunts, 'spot-session-fixation', {
  slug: 'fix-session-fixation', title: 'Fix: the planted session survives login', difficulty: 2, tier: 'core', exports: ['createAuth', 'safeNext', 'hashPassword'], regression: true,
  skills: ['ai-assisted-dev', 'tokens'],
  prompt: 'This is the generated auth module from the hunt "A session id planted before login still works after it" (it exports `createAuth`, `safeNext` and `hashPassword`). Fix `login` so it always issues a new session id and the id the browser arrived with stops working. Keep everything else as it is.',
  extraTests: [
    { name: 'a second login issues a second, different session', code: `
      let n = 0;
      const sessions = new Map();
      const auth = mod.createAuth({ users: new Map(), sessions, newId: () => 'id' + (++n), newSalt: () => 'salt' });
      auth.signup({ email: 'a@x.test', password: 'pw' });
      const first = auth.login({ email: 'a@x.test', password: 'pw' }).cookie.split(';')[0];
      const second = auth.login({ email: 'a@x.test', password: 'pw' }, first.slice(4)).cookie.split(';')[0];
      assert.notEqual(first, second);
      assert.deepStrictEqual([...sessions.keys()], [second.slice(4)]);` },
  ],
  hints: ['The id handed out at login must never be one the browser supplied.'],
  explanation: 'The fix is to always call `newId()`. The planted id is deleted on the line before, so after the fix no id that existed before login is valid after it. The regression tests replay the other hunts, so the fix keeps the redirect check, the role, the single error and the cookie flags intact.',
});

const testRedirects = await huntTest(authHunts, {
  slug: 'test-safe-next', title: 'Write the tests: redirect targets', difficulty: 2, tier: 'core', subject: 'auth.js', exports: ['createAuth', 'safeNext', 'hashPassword'],
  retrieves: 'auth-flows/web-attacks/safe-redirects', skills: ['ai-assisted-dev', 'testing'],
  bugs: [
    { variant: 'spot-open-redirect', name: 'allows protocol-relative //host targets' },
    { name: 'allows backslash tricks such as /\\evil.example', replace: [" || next.includes('\\\\')) return '/tasks';", ") return '/tasks';"] },
    { name: 'allows absolute URLs', replace: [" || !next.startsWith('/') ||", ' ||'] },
    { name: 'drops the query string of a safe target', replace: ['  return next;\n}', "  return next.split('?')[0];\n}"], hidden: true },
  ],
  prompt: 'Before you accept another generated change to the login module, pin `safeNext(next)`: it returns `next` unchanged when it is a same-origin path (one leading `/`, no `//`, no backslash), and `/tasks` for anything else, including non-strings. Write the tests that would catch a plausible regression.',
  solution: code`
    import { test } from 'node:test';
    import assert from 'node:assert/strict';
    import { safeNext } from './auth.js';

    test('same-origin paths are kept exactly', () => {
      assert.equal(safeNext('/tasks/7'), '/tasks/7');
      assert.equal(safeNext('/tasks?status=done'), '/tasks?status=done');
    });

    test('other hosts fall back to /tasks', () => {
      for (const next of ['//evil.example/x', 'https://evil.example', '/\\\\evil.example', 'evil.example', undefined, 42]) {
        assert.equal(safeNext(next), '/tasks', String(next));
      }
    });
  `,
  hints: ['List the ways a string can point at another host: `//`, a scheme, a backslash.', 'Check that a safe target comes back unchanged, query string included.'],
  explanation: 'Each bug is a check a generated redirect helper tends to drop. A table of hostile targets catches the first three, and a safe target with a query string catches the hidden one, which "cleans up" the path. Pinning the helper with tests means the next generated change to login cannot quietly reopen the redirect.',
});

const reviewReset = reviewEx({
  slug: 'review-generated-reset', title: 'Review: a generated password reset', tier: 'core', skills: ['ai-assisted-dev', 'tokens'],
  prompt: 'The assistant generated this password-reset module ("request a reset link, then set a new password"). Review it against the auth review list. Flag each line that has a problem and tag it.',
  code: code`
    import { createHash } from 'node:crypto';

    export function requestReset(db, email, now) {
      const user = db.users.get(email);
      if (!user) return { status: 404, error: 'no_such_user' };
      const token = Math.random().toString(36).slice(2);
      db.resets.set(token, { email, expires: now + 60 * 60 * 1000 });
      db.mail.send(email, '/reset?token=' + token);
      return { status: 202 };
    }

    export function resetPassword(db, token, password, now) {
      const r = db.resets.get(token);
      if (!r || r.expires < now) return { status: 400, error: 'invalid_token' };
      db.users.get(r.email).hash = createHash('sha256').update(password).digest('hex');
      return { status: 200 };
    }
  `,
  issues: [
    { match: "if (!user) return { status: 404, error: 'no_such_user' };", category: 'security', note: 'A different answer for unknown emails tells anyone which emails have accounts. Answer 202 either way and send mail only when the user exists.' },
    { match: 'Math.random().toString(36)', category: 'security', note: '`Math.random` is not a secure random source and yields short tokens. Use `randomBytes(32).toString(\'base64url\')`.' },
    { match: 'db.resets.set(token,', category: 'security', note: 'The raw token is the key in storage, so anyone who reads the table can reset any account. Store a hash of the token and look it up by hash.' },
    { match: "createHash('sha256').update(password)", category: 'security', note: 'A fast unsalted hash for a password: identical passwords share a hash and GPUs try billions per second. Use the app\'s slow salted KDF (scrypt with a per-user salt).' },
    { match: "return { status: 200 };", category: 'bug', note: 'The token is never deleted, so a reset link works again until it expires. Delete it (and the user\'s other sessions) when the password changes.' },
  ],
  hints: ['Go down the list: passwords, tokens, sessions, answers, inputs.', 'What can someone do with a reset link that was already used?'],
  explanation: 'Every line here appears in real tutorials, which is where generated code learned it. Four of the five issues are security rules from the auth course, and the fifth is a missing step (single use). None of them fails a happy-path test, so the review list is the check.',
});

const quizOutdated = quiz({
  slug: 'quiz-why-outdated-patterns', title: 'Why generated auth code needs extra care', difficulty: 1, skills: ['ai-assisted-dev'],
  prompt: 'Why does generated authentication code often contain patterns such as `sha256(password)` or `Math.random()` tokens?',
  options: [
    'Assistants are designed to weaken security so that demo code stays easy to run',
    'Modern libraries removed the secure functions, so only the old ones still work',
    'It learned from a large body of older code and tutorials that used those patterns',
    'These patterns are still recommended for small apps with fewer than 1,000 users',
  ],
  answer: 2,
  hints: ['Where does an assistant\'s idea of "how login is usually written" come from?'],
  explanation: 'An assistant reproduces what was common in the code it learned from, and much of that code predates current guidance. The secure APIs exist and are easy to use (`scrypt`, `randomBytes`), and no app size makes a fast password hash acceptable. So generated auth code is reviewed against the current rules, line by line.',
});

const quizTiming = quiz({
  slug: 'quiz-token-compare', title: 'Comparing a token', difficulty: 2, skills: ['ai-assisted-dev', 'tokens'],
  prompt: 'A generated API-key check reads `if (req.get(\'x-api-key\') === process.env.API_KEY) next();`. Besides "the key could be missing from the environment", what does a security review flag?',
  options: [
    'Nothing else: comparing two strings with `===` is the standard way to do it',
    'The header name should be in upper case, or Express will not find it',
    '`===` can stop at the first differing character, so timing can leak the key',
    'API keys must be compared with `==`, because headers arrive as `Buffer`',
  ],
  answer: 2,
  hints: ['How long does `===` take when the first character differs, compared with the last?'],
  explanation: 'String equality may return as soon as one character differs, so response timing can reveal how much of a guess is right. Compare hashes, or equal-length buffers with `crypto.timingSafeEqual`, and handle a missing variable by refusing (deny by default). Header lookup with `req.get` is case-insensitive, and headers arrive as strings.',
});

const authReview = lesson('generated-auth-review', 'Security Review of Generated Auth Code', authMd, [
  retrieve('auth-flows/sessions-cookies/rotate-and-hash-session-ids', { ...A['spot-session-fixation'], tier: 'core' }),
  retrieve('auth-flows/web-attacks/safe-redirects', A['spot-open-redirect']),
  A['spot-role-from-body'],
  retrieve('auth-flows/account-tokens/no-account-enumeration', A['spot-login-enumeration']),
  retrieve('auth-flows/sessions-cookies/cookie-attributes', A['spot-cookie-no-httponly']),
  quizOutdated,
  quizTiming,
  fixFixation,
  testRedirects,
  reviewReset,
  EXPLAIN_BACKS['security-and-delegation/generated-auth-review'],
]);

// ---------------------------------------------------------------- lesson: what not to delegate
const delegateMd = `
## Deciding what not to delegate

Delegation is a judgement about **risk**, not about difficulty. An assistant can write a complex parser well and a two-line migration badly; what matters is what happens if the result is wrong and whether you can tell.

> **Recap.** Schema changes are ordered, versioned migrations, and an applied migration is never edited, only followed by a new one ([Migrations](/lesson/fullstack-crud/data-layer/migrations)). That is exactly the kind of change whose design stays with you.

### Three questions before you delegate

1. **Can I check it completely?** Tests you wrote, a type checker, a diff you can read in full. If the only check is "it looks right", keep it.
2. **Can it be undone?** A rename in a branch can; a migration on live data, a deleted bucket, a sent email or a payment cannot.
3. **How far does a mistake reach?** One function, or every user's data, every request, every deploy?

| Delegate (mechanical, checkable, reversible) | Keep (judgement, irreversible, wide reach) |
|---|---|
| Boilerplate from a pattern you showed it | The data model and its constraints |
| Tests from acceptance checks you wrote | Auth boundaries: who may read and write what |
| A rename or extraction under green tests | Migrations on live data, backfills, deletes |
| Converting a fixture or a format | Production operations: deploys, rollbacks, incident calls |
| A first draft of docs you will edit | What to cut when the deadline slips |

### Keep secrets out of prompts

What you paste is data you hand to another system. Never paste secrets (API keys, tokens, connection strings with passwords), customer data or production credentials. Redact first: replace secrets with placeholders, replace real emails with fake ones, and reproduce a bug with fixtures instead of production rows.

### Worked example

You ask for help with a failing nightly job. The log has a connection string \`postgres://app:Hunter2@db.internal/tasks\`, a bearer token in a request dump and three customer emails. Redacted, it reads \`postgres://app:[REDACTED]@db.internal/tasks\`, \`Authorization: Bearer [REDACTED]\`, and \`user1@example.test\` for the first email everywhere it appears. The bug is still visible (the job fails on the third row), and nothing in the prompt can be used against you. The fix the assistant proposes deletes "orphaned" rows: that is an irreversible operation on live data, so you take the diagnosis and write and review the cleanup yourself, with a dry run first.

### Common mistakes

- Delegating by difficulty ("this is easy, let it do it") instead of by risk.
- Letting the assistant pick the data model because it produced one quickly.
- Pasting a whole log or \`.env\` file "for context".
- Running a generated migration or cleanup against production without a dry run and a backup.
`;

const quizMigrations = retrieve('fullstack-crud/data-layer/versioned-migrations', quiz({
  slug: 'quiz-edit-applied-migration', title: 'The assistant edits an applied migration', difficulty: 1, tier: 'core', skills: ['ai-assisted-dev', 'schema-design'],
  prompt: 'To add a `due` column, the assistant edits `003_create_tasks.sql`, which already ran in production, instead of adding a new file. Why do you reject that?',
  options: [
    'Migrations must stay under 100 lines, and this edit makes the file too long',
    'An applied migration never runs again, so production never gets the column',
    'SQL files cannot be edited once they are committed to the repository',
    'The column should be added by hand in production first, then in the file',
  ],
  answer: 1,
  hints: ['How does the migration runner decide which files to run?'],
  explanation: 'The ledger records `003` as applied, so the runner skips it everywhere it already ran: new databases get the column and production does not, and the schemas drift. A schema change is always a new, ordered migration. Designing migrations for live data is also exactly the judgement call you keep rather than delegate.',
}));

const quizDelegate = quiz({
  slug: 'quiz-safe-to-delegate', title: 'Which task do you delegate?', difficulty: 1, skills: ['ai-assisted-dev'],
  prompt: 'Which of these tasks is the safest to hand to an assistant?',
  options: [
    'Choosing whether comments belong to tasks or to projects in the data model',
    'Writing the backfill that rewrites every row of the live `tasks` table',
    'Deciding which roles may read other users\' archived tasks',
    'Turning your written acceptance checks into node:test tests you will run',
  ],
  answer: 3,
  hints: ['For each task: can you check the result completely, and can it be undone?'],
  explanation: 'Tests from checks you wrote are fully reviewable and reversible, and you will see them run. The data model and the access rules are judgement calls whose mistakes reach every feature, and a backfill on live data cannot be undone. Delegate by risk, not by how hard the task looks.',
});

const quizKeep = quiz({
  slug: 'quiz-keep-the-call', title: 'The assistant offers to run it', difficulty: 2, skills: ['ai-assisted-dev'],
  prompt: 'During an incident the assistant suggests: "Run `DELETE FROM sessions WHERE created_at < now() - interval \'1 day\'` in production to free space; it is safe." What do you do?',
  options: [
    'Run it, since the query looks correct and the assistant says it is safe',
    'Ask the assistant to double-check the query, then run it if it agrees',
    'Run it in a transaction and look at the row count before committing',
    'Treat it as a proposal: check what it deletes and decide yourself',
  ],
  answer: 3,
  hints: ['Who is accountable for an irreversible production change?'],
  explanation: 'An irreversible production operation stays your call. Check what the statement would delete (a `SELECT count(*)` with the same WHERE), whether that logs active users out, and whether there is a backup, then decide. A transaction helps only if you know which count is right, and a second opinion from the same tool is not a check.',
});

const quizSecrets = quiz({
  slug: 'quiz-what-to-paste', title: 'What goes into the prompt?', difficulty: 1, skills: ['ai-assisted-dev'],
  prompt: 'A production query is slow. You want help from an assistant. What do you paste?',
  options: [
    'The query, the table schema and the query plan, with real values replaced',
    'The whole production log for the hour, so it has all the context it needs',
    'The `.env` file as well, in case the problem is in the configuration',
    'A few real customer rows that trigger the slow path, exactly as stored',
  ],
  answer: 0,
  hints: ['What does the assistant need to see to explain a slow query?'],
  explanation: 'A slow query is explained by the query, the schema and the plan; none of that needs real data. Logs, `.env` files and customer rows carry secrets and personal data. Redact, or reproduce with fixtures, and paste the smallest thing that shows the problem.',
});

const matchDelegate = matchEx({
  slug: 'match-task-to-reason', title: 'Task to the reason you keep or delegate it', difficulty: 1, skills: ['ai-assisted-dev'],
  prompt: 'Match each task with the reason that decides whether you delegate it.',
  pairs: [
    ['Extract a helper under green tests', 'Fully checked by tests you already trust'],
    ['Backfill a column on the live table', 'Cannot be undone once it has run'],
    ['Decide which roles may delete projects', 'An auth boundary: a mistake reaches every user'],
    ['Paste a failing log into the chat', 'Redact secrets and customer data first'],
    ['Choose the schema for invoices', 'A data-model decision every feature builds on'],
  ],
  explanation: 'The decision follows the three questions: can you check it completely, can it be undone, and how far does a mistake reach. Pasting is a delegation decision too: the data leaves your hands.',
});

const redactEx = fnEx({
  slug: 'redact-for-prompt', title: 'Redact a log before you paste it', difficulty: 2, tier: 'core', fn: 'redactForPrompt', skills: ['ai-assisted-dev', 'regex-basics'],
  prompt: 'Write `redactForPrompt(text)` so a log can be pasted into an assistant safely. Replace: (1) the token after `Bearer ` with `[REDACTED]`; (2) the password in a connection string `scheme://user:password@host` with `[REDACTED]` (keep the user and host); (3) keys that look like `sk_live_…` or `sk_test_…` (letters and digits after the prefix) with `[REDACTED_KEY]`; (4) every email address with `user<N>@example.test`, numbering distinct emails in order of first appearance and reusing the same number for repeats. Everything else stays exactly as it was.',
  starter: code`
    export function redactForPrompt(text) {
      // your code here
    }
  `,
  solution: code`
    export function redactForPrompt(text) {
      const seen = new Map();
      return text
        .replace(/(Bearer )[A-Za-z0-9._~+/=-]+/g, '$1[REDACTED]')
        .replace(/(\\b[a-z][a-z0-9+.-]*:\\/\\/[^:@\\s/]+:)[^@\\s]+@/gi, '$1[REDACTED]@')
        .replace(/\\bsk_(?:live|test)_[A-Za-z0-9]+/g, '[REDACTED_KEY]')
        .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)+/g, (email) => {
          const key = email.toLowerCase();
          if (!seen.has(key)) seen.set(key, 'user' + (seen.size + 1) + '@example.test');
          return seen.get(key);
        });
    }
  `,
  cases: [
    { args: ['GET /tasks Authorization: Bearer eyJhbGciOi.abc-123_x'], expect: 'GET /tasks Authorization: Bearer [REDACTED]' },
    { args: ['connect postgres://app:Hunter2@db.internal/tasks failed'], expect: 'connect postgres://app:[REDACTED]@db.internal/tasks failed' },
    { args: ['stripe key sk_live_51Habc9XYZ and sk_test_0a1b2c used'], expect: 'stripe key [REDACTED_KEY] and [REDACTED_KEY] used' },
    { args: ['row 3: ana@corp.com, row 4: bo.li@mail.co.uk, row 9: ana@corp.com'], expect: 'row 3: user1@example.test, row 4: user2@example.test, row 9: user1@example.test' },
    { args: ['job failed on row 3: duplicate key'], expect: 'job failed on row 3: duplicate key' },
    { args: ['mysql://root:s3cr3t@10.0.0.5:3306/app Bearer abc'], expect: 'mysql://root:[REDACTED]@10.0.0.5:3306/app Bearer [REDACTED]' },
    { args: ['Ana@Corp.com then ana@corp.com'], expect: 'user1@example.test then user1@example.test' },
    { args: [''], expect: '' },
  ],
  hints: ['One `replace` per rule; a capture group keeps the part you must not change (`Bearer `, `scheme://user:`).', 'Do the connection string before the emails, or `user:password@host` looks like an email.', 'For emails, a `Map` from the lower-cased address to its placeholder keeps the numbering stable.'],
  explanation: 'Redaction is mechanical, so it is worth having as code rather than doing by eye each time. Order matters: the connection-string rule runs before the email rule, because `app:Hunter2@db.internal` would otherwise be read as an email. Numbered placeholders keep the log readable (the same customer is still the same customer) without sending anyone\'s real address.',
});

const branchMigration = branchEx({
  slug: 'branch-generated-migration', title: 'The assistant\'s migration plan', tier: 'core', skills: ['ai-assisted-dev', 'schema-design'],
  prompt: 'You asked an assistant to "support due times, not just dates". Work the change one decision at a time.',
  steps: [
    { text: 'The assistant proposes one migration: rename `due` (TEXT, `YYYY-MM-DD`) to `due_at`, convert every value to a UTC timestamp at midnight in place, and update all handlers in the same deploy. The table has 4 million rows in production.',
      question: 'What do you do with the proposal?',
      options: [
        { text: 'Take the design decision back: add `due_at` beside `due`, backfill, switch reads, drop later', correct: true, result: 'You keep the data-model and migration plan yourself and delegate the mechanical parts: the backfill script and the handler changes, each behind its own review.' },
        { text: 'Accept it, since the migration and handlers ship together and stay consistent', result: 'The rename breaks every running instance of the old code mid-deploy, and the in-place conversion cannot be undone if "midnight UTC" turns out to be the wrong day for users west of UTC.' },
        { text: 'Ask the assistant to make the migration faster so the lock is shorter', result: 'A faster irreversible change is still irreversible, and the time-zone question is still unanswered.' },
      ] },
    { text: 'You plan expand, migrate, contract. Next: what should a date-only `due` become as a timestamp?',
      question: 'Who decides the conversion rule?',
      options: [
        { text: 'You, with the product owner: it changes what users see', correct: true, result: 'You decide "end of the day in the user\'s time zone", because the reminder emails and overdue filters depend on it. The assistant implements the rule you wrote, with tests for users in UTC-8 and UTC+10.' },
        { text: 'The assistant, since it already wrote the conversion code', result: 'It picks midnight UTC, the most common default, and Pacific users see every task as overdue a day early.' },
        { text: 'Nobody: store the timestamp at UTC midnight and fix it later', result: '"Later" means a second backfill on live data after users have already been notified wrongly.' },
      ] },
    { text: 'The assistant writes the backfill script and its tests from your rule. It reports "backfilled 4,000,000 rows successfully" from its own run against a copy.',
      question: 'Before running it in production, what do you do?',
      options: [
        { text: 'Run it yourself on a fresh copy, compare counts and spot-check rows, then run in batches with a backup', correct: true, result: 'The copy run shows 3,999,212 converted and 788 NULL `due` values skipped, which the report did not mention. You confirm that NULL should stay NULL, then run the batches.' },
        { text: 'Trust the report and run it in production in one transaction', result: 'You would have run it without knowing about the 788 NULL rows; one long transaction also holds locks on a 4-million-row table.' },
        { text: 'Ask the assistant to run it in production, since it already ran it once', result: 'An irreversible production operation is now running from a tool whose only evidence is its own report.' },
      ] },
  ],
  resolution: 'You kept the three judgement calls (the expand/contract design, the conversion rule, the production run) and delegated the mechanical work (backfill code, tests, handler changes), checking each piece yourself before it touched live data.',
  hints: ['At each step ask: can this be undone, and who can check it completely?'],
  explanation: 'The assistant was useful at every step, as a writer of code you then checked. What it could not own were the decisions with irreversible, wide effects: renaming a live column, choosing what a date means for users, and running a backfill on production.',
});

const delegate = lesson('what-not-to-delegate', 'Keeping the Judgement Calls', delegateMd, [
  quizMigrations,
  quizDelegate,
  quizKeep,
  quizSecrets,
  matchDelegate,
  redactEx,
  branchMigration,
  EXPLAIN_BACKS['security-and-delegation/what-not-to-delegate'],
]);

export default module_('security-and-delegation', 'Security & Delegation', [authReview, delegate]);
