import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, writtenEx, code } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';
import { t, ref, S, has, realThing, DEFER } from './_local.mjs';

const M = 'guards';

// ---------- Lesson 1: protected routes and redirect-back ----------

const RESOLVE_RETURN_SOLUTION = `export function resolveReturnTo(search, origin) {
  const raw = new URLSearchParams(search).get('returnTo');
  if (!raw) return '/';
  let url;
  try {
    url = new URL(raw, origin);
  } catch {
    return '/';
  }
  if (url.origin !== origin) return '/';
  if (url.pathname === '/login') return '/';
  return url.pathname + url.search + url.hash;
}`;

const FOLLOW_SOLUTION = `export function followRedirects(start, step, maxHops = 5) {
  const visited = [start];
  let path = start;
  for (;;) {
    const result = step(path);
    if (!result || !result.redirect) return { path, hops: visited.length - 1, visited };
    if (visited.includes(result.redirect)) throw new Error('redirect loop: ' + [...visited, result.redirect].join(' -> '));
    if (visited.length - 1 >= maxHops) throw new Error('too many redirects');
    path = result.redirect;
    visited.push(path);
  }
}`;

const protectedRoutes = lesson('protected-routes', 'Protected Routes and Redirect-Back', `
## A guard is a loader that says "not here"

A **protected route** is one that only signed-in users may see. In a router with loaders, the guard is not a special feature. It is a check at the start of loading: if there is no user, return a **redirect** to the login page instead of data. Because it runs before rendering, the protected screen never flashes.

A good guard also remembers where the user was going. Someone who opens a deep link to \`/teams/7/billing?tab=invoices\`, gets sent to the login page and then lands on the home page has lost their place. So the guard puts the original location into the login URL, usually as a \`returnTo\` search param, and the login flow sends the user back there.

### Worked example: guard and return

~~~js
function requireUser(user, location) {
  if (user) return null;                                      // allowed: no redirect
  const target = location.pathname + location.search;        // '/teams/7/billing?tab=invoices'
  return { redirect: '/login?returnTo=' + encodeURIComponent(target) };
}
// -> { redirect: '/login?returnTo=%2Fteams%2F7%2Fbilling%3Ftab%3Dinvoices' }
~~~

Line by line: a signed-in user passes. Otherwise the full location, **path and search**, is the place to come back to. It must be encoded as one value: without \`encodeURIComponent\`, the inner \`?tab=invoices\` would be read as a second param of the login URL and be lost.

### \`returnTo\` is attacker-controlled

After login the app redirects to whatever \`returnTo\` says, and anybody can craft a link \`/login?returnTo=https://evil.example/login\`. The victim logs in on the real site and is then sent to a look-alike that asks for the password "again". This is an **open redirect**, and **Web Security & Auth Fundamentals** (lesson "CSRF, Redirects, and Rate Limits") owns the vulnerability and the prefix-based check. This lesson applies it to a router with a second technique: **resolve** the value against your own origin with \`new URL(value, origin)\`, accept it only if the resulting origin is yours, and then redirect to the path you **rebuilt** from the parsed URL, never to the raw string.

### Redirect loops

Two more rules keep guards from chasing their own tail: the login route itself must not be guarded, and \`returnTo\` must not point at the login page. A router should also cap how many redirects it follows.

${realThing('React Router: the guard is a `redirect("/login?...")` returned or thrown from a `loader` (or a wrapper route component that renders `<Navigate>`). Next.js App Router: `redirect()` from `next/navigation` in a server component or layout, or a request-level check that runs before the route. The `returnTo` param is sometimes called `next`, `redirect` or `callbackUrl`.')}

### Common mistakes

- Saving only \`pathname\` in \`returnTo\`, so filters and tabs in the search string are lost.
- Redirecting to the raw \`returnTo\` after a string check that misses \`//host\`, backslashes or \`javascript:\` URLs.
- Guarding \`/login\` itself, or allowing \`returnTo=/login\`: an endless loop.
- Doing the check in an effect, after the protected page has already rendered once.
`, [
  quiz({
    slug: 'quiz-guard-where',
    prompt: 'Where should the "is the user signed in?" check for a protected route run, to avoid flashing the protected screen?',
    options: ['During loading, before rendering', 'In an effect of the page component', 'In the click handler of each link', 'In the page footer component'],
    answer: 0,
    hints: ['What runs before rendering in a router with loaders?'],
    explanation: 'A check that runs during loading can return a redirect before anything is rendered. An effect runs after the first render, so the protected UI appears briefly. Link handlers are bypassed by typing the URL.',
  }),
  fnEx({
    slug: 'login-redirect',
    title: 'Build the login redirect',
    difficulty: 1,
    prompt: 'Export `loginRedirect(location)`. `location` is `{ pathname, search }` (`search` is `""` or starts with `?`). Return `"/login?returnTo="` followed by the URL-encoded `pathname + search`.',
    fn: 'loginRedirect',
    starter: S('loginRedirect(location)'),
    solution: "export function loginRedirect(location) {\n  return '/login?returnTo=' + encodeURIComponent(location.pathname + location.search);\n}",
    cases: [
      { args: [{ pathname: '/teams/7', search: '' }], expect: '/login?returnTo=%2Fteams%2F7' },
      { args: [{ pathname: '/teams/7/billing', search: '?tab=invoices&year=2026' }], expect: '/login?returnTo=%2Fteams%2F7%2Fbilling%3Ftab%3Dinvoices%26year%3D2026' },
      { args: [{ pathname: '/', search: '' }], expect: '/login?returnTo=%2F' },
      { args: [{ pathname: '/search', search: '?q=a%20b' }], expect: '/login?returnTo=%2Fsearch%3Fq%3Da%2520b' },
    ],
    hints: ['The whole target is **one** value of the login URL\'s query.', '`encodeURIComponent` encodes `/`, `?`, `&` and `=`.'],
    explanation: 'Encoding the target as a single component keeps its own `?` and `&` from being parsed as part of the login URL. An already-encoded `%20` becomes `%2520`, which decodes back to `%20` exactly once on the way out.',
  }),
  fnEx({
    slug: 'require-user',
    title: 'The guard itself',
    prompt: `Export \`requireUser(user, location)\`. \`location\` is \`{ pathname, search }\`.

- A truthy \`user\` → \`null\` (allowed).
- No user → \`{ redirect }\` to \`/login?returnTo=<encoded pathname + search>\`.
- Exception: when the location is the root (\`pathname === '/'\` with an empty search), redirect to plain \`/login\`. A \`returnTo\` of \`/\` is the default anyway.`,
    fn: 'requireUser',
    starter: S('requireUser(user, location)'),
    solution: `export function requireUser(user, location) {
  if (user) return null;
  if (location.pathname === '/' && !location.search) return { redirect: '/login' };
  return { redirect: '/login?returnTo=' + encodeURIComponent(location.pathname + location.search) };
}`,
    cases: [
      { args: [{ id: 1 }, { pathname: '/teams/7', search: '' }], expect: null },
      { args: [null, { pathname: '/teams/7', search: '' }], expect: { redirect: '/login?returnTo=%2Fteams%2F7' } },
      { args: [null, { pathname: '/teams/7', search: '?tab=a' }], expect: { redirect: '/login?returnTo=%2Fteams%2F7%3Ftab%3Da' } },
      { args: [null, { pathname: '/', search: '' }], expect: { redirect: '/login' } },
      { args: [null, { pathname: '/', search: '?ref=mail' }], expect: { redirect: '/login?returnTo=%2F%3Fref%3Dmail' } },
    ],
    hints: ['Return `null` first for a signed-in user.', 'The root-without-search case is the only one with no `returnTo`.'],
    explanation: 'The guard has two outcomes: nothing (carry on loading) or a redirect. Keeping the search string in `returnTo` is what brings the user back to the exact view they asked for.',
    skills: ['authentication'],
  }),
  outputEx({
    slug: 'output-url-resolution',
    title: 'What does the URL parser make of it?',
    prompt: '`new URL(value, base)` resolves a possibly relative value against a base. What does this print?',
    code: code`
      const origin = 'https://app.example';
      for (const value of ['/teams/7?tab=a', '//evil.example/x', 'https://evil.example', 'teams']) {
        const url = new URL(value, origin);
        console.log(url.origin === origin, url.pathname);
      }
    `,
    hints: ['A value that starts with `//` keeps the scheme of the base but names a new host.'],
    explanation: 'A root-relative path stays on the app\'s origin. `//evil.example/x` is protocol-relative: it inherits `https:` and points at another host, and an absolute URL obviously does too. A bare `teams` resolves to `/teams` on the app\'s origin. Comparing `url.origin` catches both foreign forms without any string tricks.',
    skills: ['injection-defense'],
  }),
  fnEx({
    slug: 'resolve-return-to',
    title: 'Go back safely after login',
    prompt: `Export \`resolveReturnTo(search, origin)\`. \`search\` is the login page's search string, for example \`'?returnTo=%2Fteams%2F7'\`; \`origin\` is the app's origin, for example \`'https://app.example'\`. Return the path to navigate to after a successful login:

- No \`returnTo\` param, or an empty one → \`'/'\`.
- Resolve the value with \`new URL(value, origin)\`. If that throws, or the resulting \`origin\` differs from the app's → \`'/'\`.
- If the resolved pathname is \`/login\` → \`'/'\` (no loop).
- Otherwise return \`pathname + search + hash\` **of the parsed URL** (not the raw value).`,
    fn: 'resolveReturnTo',
    starter: S('resolveReturnTo(search, origin)'),
    solution: RESOLVE_RETURN_SOLUTION,
    cases: [
      { args: ['?returnTo=%2Fteams%2F7%3Ftab%3Da', 'https://app.example'], expect: '/teams/7?tab=a' },
      { args: ['', 'https://app.example'], expect: '/' },
      { args: ['?returnTo=', 'https://app.example'], expect: '/' },
      { args: ['?returnTo=https%3A%2F%2Fevil.example%2Flogin', 'https://app.example'], expect: '/' },
      { args: ['?returnTo=%2F%2Fevil.example%2Fx', 'https://app.example'], expect: '/' },
      { args: ['?returnTo=%2F%5Cevil.example', 'https://app.example'], expect: '/' },
      { args: ['?returnTo=javascript%3Aalert(1)', 'https://app.example'], expect: '/' },
      { args: ['?returnTo=%2Flogin%3FreturnTo%3D%252Flogin', 'https://app.example'], expect: '/' },
      { args: ['?returnTo=https%3A%2F%2Fapp.example%2Fdocs%23api', 'https://app.example'], expect: '/docs#api' },
      { args: ['?utm=x&returnTo=%2Fa%2Fb', 'https://app.example'], expect: '/a/b' },
      { args: ['?returnTo=https%3A%2F%2Fapp.example.evil.test%2F', 'https://app.example'], expect: '/' },
      { args: ['?returnTo=%2F%2Fevil.example', 'https://app.example'], expect: '/' },
      { args: ['?returnTo=%5C%5Cevil.example%2Fx', 'https://app.example'], expect: '/' },
      { args: ['?returnTo=%2F%09%2Fevil.example%2Fx', 'https://app.example'], expect: '/' },
      { args: ['?returnTo=http%3A%2F%2Fapp.example%2Fx', 'https://app.example'], expect: '/' },
      { args: ['?returnTo=https%3A%2F%2Fapp.example%3A8443%2Fx', 'https://app.example'], expect: '/' },
      { args: ['?returnTo=https%3A%2F%2Fapp.example%40evil.example%2Fx', 'https://app.example'], expect: '/' },
      { args: ['?returnTo=%2Fa%2F..%2Flogin', 'https://app.example'], expect: '/' },
    ],
    hints: ['`new URLSearchParams(search).get("returnTo")` gives the decoded value or `null`.', 'Wrap `new URL(raw, origin)` in `try/catch` and compare `url.origin` with `origin`.', 'Return the pieces of the parsed `url`, so whatever odd spelling the raw string used is normalised away.'],
    explanation: 'Resolving against your own origin lets the URL parser decide where the value really points, including the protocol-relative `//host` form, the backslash form browsers treat as a slash, and non-HTTP schemes (whose origin is `null`). The origin is scheme, host **and** port, so `http://` on the same host or another port is foreign too, and a tab or newline hidden in the value (which URL parsers strip) cannot smuggle a `//host` past the check. Rebuilding the target from `pathname + search + hash` guarantees the redirect stays on the current origin. The open-redirect vulnerability itself is covered in Web Security & Auth Fundamentals.',
    skills: ['injection-defense', 'authentication'],
    reviewOf: ref(M, 'protected-routes', 'follow-redirects'),
  }),
  spotEx({
    slug: 'spot-pathname-only',
    title: 'Back from login, the filters are gone',
    prompt: 'A signed-out user opens `/invoices?status=overdue&year=2026`. After logging in they land on `/invoices` with no filters. Click the faulty line.',
    code: code`
      function requireUser(user, location) {
        if (user) return null;
        const target = location.pathname;
        const returnTo = encodeURIComponent(target);
        return { redirect: '/login?returnTo=' + returnTo };
      }
    `,
    bugLines: [3],
    hints: ['Which part of the URL carries the filters?'],
    explanation: 'Line 3 saves only the path. The search string holds the filters, so the target must be `location.pathname + location.search`. The encoding on line 4 is correct.',
  }),
  spotEx({
    slug: 'spot-login-loop',
    title: 'The login page never appears',
    prompt: 'A signed-out visitor gets a "too many redirects" error on every URL, including `/login`. The guard below is applied to every navigation. Click the faulty line.',
    code: code`
      function guard(user, location) {
        const isPublic = location.pathname === '/signup';
        if (user || isPublic) return null;
        const target = encodeURIComponent(location.pathname + location.search);
        return { redirect: '/login?returnTo=' + target };
      }
    `,
    bugLines: [2],
    hints: ['Where does the redirect send the visitor, and is that place allowed?'],
    explanation: 'Line 2 lists `/signup` as public but not `/login`. A signed-out visitor on `/login` is redirected to `/login` again, forever. The redirect target itself must always pass the guard.',
    skills: ['debugging', 'authentication'],
  }),
  fillEx({
    slug: 'fill-safe-return',
    title: 'The origin check',
    prompt: 'Complete the check that keeps a post-login redirect on your own site.',
    template: "const url = new ___(raw, origin);\nif (url.___ !== origin) return '/';\nreturn url.pathname + url.___ + url.hash;",
    blanks: [['URL'], ['origin'], ['search']],
    hints: ['Parse first, then compare, then rebuild.'],
    explanation: 'The `URL` constructor resolves the raw value against the app\'s origin. Only values whose resolved origin equals the app\'s are accepted, and the redirect target is rebuilt from the parsed parts.',
    skills: ['injection-defense'],
  }),
  parsonsEx({
    slug: 'parsons-require-user',
    title: 'Arrange the guard',
    prompt: 'Arrange `requireUser` so a signed-out user is sent to login and comes back to the same view.',
    lines: [
      'function requireUser(user, location) {',
      '  if (user) return null;',
      '  const target = location.pathname + location.search;',
      "  return { redirect: '/login?returnTo=' + encodeURIComponent(target) };",
      '}',
    ],
    distractors: ["  return { redirect: '/login?returnTo=' + target };"],
    hints: ['The target contains `?` and `&` of its own.'],
    explanation: 'Signed-in users pass. Otherwise the full target is encoded as one query value. The distractor leaves it unencoded, so the target\'s own search params would be split off as params of the login URL.',
  }),
  flashcard({
    slug: 'card-open-redirect',
    front: 'What is an open redirect, and why is a `returnTo` param a classic place for one?',
    back: 'The app redirects to a URL taken from the request without checking where it points. `returnTo` is read from the address bar, so an attacker can send a link to the real login page that forwards the victim to a hostile site afterwards.',
    explanation: 'The link looks trustworthy because it really is on your domain. Only values that resolve to your own origin may be followed. Web Security & Auth Fundamentals covers the attack in depth.',
    skills: ['injection-defense'],
  }),
  stepsEx({
    slug: 'steps-redirect-back',
    title: 'Worked example: deep link, login, and back',
    prompt: 'A signed-out user opens `/teams/7/billing?tab=invoices`. Follow the round trip.',
    steps: [
      { text: 'The router matches the URL and starts loading. The guard sees no user.', question: 'What does the guard return?', options: ['A redirect to `/login` with `returnTo`', 'An error for the nearest route error boundary', 'The billing data, hidden by CSS', 'A redirect to the home page `/`'], answer: 0 },
      { text: 'The result is `{ redirect: "/login?returnTo=%2Fteams%2F7%2Fbilling%3Ftab%3Dinvoices" }`. The router navigates to the login page, which is public. The user signs in.', question: 'What does the login flow read to decide where to go next?', options: ['The `Referer` header', 'The `returnTo` search param', 'The browser history length', 'A hard-coded dashboard path'], answer: 1 },
      { text: 'It reads `returnTo` and gets `/teams/7/billing?tab=invoices` after decoding. Before using it, the value is resolved against the app\'s origin.', question: 'The resolved origin equals the app\'s origin. What is the redirect target?', options: ['The raw `returnTo` string, exactly as received', 'The rebuilt path, search and hash', 'Always `/`, to be safe', 'The full absolute URL'], answer: 1 },
      { text: 'The app navigates to the rebuilt `/teams/7/billing?tab=invoices`. This time the guard sees a user and returns `null`, the loaders run, and the user is on the exact tab they asked for. Had `returnTo` pointed at another origin, the target would have been `/`.' },
    ],
    hints: ['The guard writes `returnTo`; the login flow reads and checks it.'],
    explanation: 'Redirect-back is two halves: the guard encodes the location into the login URL, and the login flow validates and follows it. The validation half is the one with security consequences.',
    skills: ['authentication'],
  }),
  codeEx({
    slug: 'follow-redirects',
    title: 'Challenge: follow redirects without looping',
    difficulty: 3,
    prompt: `Export \`followRedirects(start, step, maxHops = 5)\`. \`step(path)\` is the router's "load this path" function: it returns \`{ redirect: '/other' }\` or a non-redirect value (\`null\`, data, ...).

- Call \`step\` for \`start\`; while it answers with a redirect, move to that path and call \`step\` again.
- Return \`{ path, hops, visited }\`: the final path, how many redirects were followed, and every path in order (starting with \`start\`).
- If a redirect points at a path **already visited**, throw \`new Error('redirect loop: ' + chain)\` where \`chain\` is the visited paths plus the repeated one joined with \`' -> '\`. Do not call \`step\` for the repeated path.
- If following another redirect would exceed \`maxHops\`, throw \`new Error('too many redirects')\`.`,
    starter: 'export function followRedirects(start, step, maxHops = 5) {\n  // your code here\n}\n',
    solution: FOLLOW_SOLUTION,
    tests: [
      t('no redirect', `${has('followRedirects')} assert.deepStrictEqual(mod.followRedirects('/a', () => null), { path: '/a', hops: 0, visited: ['/a'] }); assert.deepStrictEqual(mod.followRedirects('/a', () => ({ data: 1 })), { path: '/a', hops: 0, visited: ['/a'] });`),
      t('follows a chain', `${has('followRedirects')} const table = { '/old': '/new', '/new': '/newest' }; assert.deepStrictEqual(mod.followRedirects('/old', (p) => (table[p] ? { redirect: table[p] } : null)), { path: '/newest', hops: 2, visited: ['/old', '/new', '/newest'] });`),
      t('guard then login', `${has('followRedirects')} const step = (p) => (p.startsWith('/login') ? null : { redirect: '/login?returnTo=' + encodeURIComponent(p) }); assert.deepStrictEqual(mod.followRedirects('/teams/7', step), { path: '/login?returnTo=%2Fteams%2F7', hops: 1, visited: ['/teams/7', '/login?returnTo=%2Fteams%2F7'] });`),
      t('detects a self-redirect', `${has('followRedirects')} let calls = 0; assert.throws(() => mod.followRedirects('/login', () => { calls++; return { redirect: '/login' }; }), (e) => e.message === 'redirect loop: /login -> /login'); assert.equal(calls, 1, 'step must not be called again for a repeated path');`),
      t('detects a two-step loop', `${has('followRedirects')} const table = { '/a': '/b', '/b': '/a' }; assert.throws(() => mod.followRedirects('/a', (p) => ({ redirect: table[p] })), (e) => e.message === 'redirect loop: /a -> /b -> /a');`),
      t('detects a loop that does not go back to the start', `${has('followRedirects')} const table = { '/a': '/b', '/b': '/c', '/c': '/b' }; const calls = []; assert.throws(() => mod.followRedirects('/a', (p) => { calls.push(p); return { redirect: table[p] }; }, 50), (e) => e.message === 'redirect loop: /a -> /b -> /c -> /b'); assert.deepStrictEqual(calls, ['/a', '/b', '/c']);`),
      t('caps the number of hops', `${has('followRedirects')} let n = 0; const calls = []; assert.throws(() => mod.followRedirects('/p0', (p) => { calls.push(p); return { redirect: '/p' + (++n) }; }, 3), /too many redirects/); assert.deepStrictEqual(calls, ['/p0', '/p1', '/p2', '/p3']);`),
      t('exactly maxHops is allowed', `${has('followRedirects')} const table = { '/a': '/b', '/b': '/c' }; assert.equal(mod.followRedirects('/a', (p) => (table[p] ? { redirect: table[p] } : null), 2).hops, 2);`),
    ],
    hints: ['Keep a `visited` array that starts with `start`; the number of hops so far is `visited.length - 1`.', 'After each `step`, a non-redirect result ends the loop with the answer.', 'For a redirect, check "already visited" first, then the hop limit, and only then move on and record the new path.'],
    explanation: 'Remembering every visited path turns an endless loop into a readable error that names the cycle, which is the difference between a five-minute fix and an afternoon with the network tab. The hop limit is the backstop for chains that never repeat (for example redirects that add a counter to the URL). Browsers apply the same kind of limit to HTTP redirects.',
    skills: ['error-handling'],
  }),
]);

// ---------- Lesson 2: roles and server truth ----------

const ACCESS_SRC = `// Given: the access decision for a matched chain (root first).
function accessDecision(matches, user) {
  for (const match of matches) {
    if (!match.roles) continue;
    if (!user) return { type: 'login' };
    if (!match.roles.some((role) => user.roles.includes(role))) return { type: 'forbidden', routeId: match.id };
  }
  return { type: 'allow' };
}
`;

const LOAD_GUARDED_SOLUTION = `${ACCESS_SRC}
export async function loadGuarded(matches, loaders, user) {
  const decision = accessDecision(matches, user);
  if (decision.type === 'login') return { type: 'redirect', to: '/login' };
  if (decision.type === 'forbidden') return { type: 'error', status: 403, routeId: decision.routeId };
  const active = matches.filter((m) => loaders[m.id]);
  const values = await Promise.all(active.map((m) => loaders[m.id]({ user })));
  const data = {};
  active.forEach((m, i) => { data[m.id] = values[i]; });
  return { type: 'data', data };
}
`;

const roles = lesson('roles-server-truth', 'Role Gates and Why the Server Decides', `
## Three answers, not two

"Signed in or not" is the first gate. Most apps need a second: **which** signed-in users may open a route. A route can list the roles it accepts, and the decision for a navigation then has three outcomes:

| situation | outcome | HTTP analogue |
|---|---|---|
| route has no role requirement | allow | 200 |
| requirement, but no user | go to login | 401 |
| user lacks every accepted role | forbidden screen | 403 |

With nested routes the requirement is **inherited**: a child of \`/admin\` is as protected as \`/admin\` itself, so the check runs over the whole matched chain, root first.

### Worked example: checking a chain

~~~js
const matches = [
  { id: 'root' },
  { id: 'admin', roles: ['admin', 'owner'] },
  { id: 'payroll', roles: ['owner'] },
];
accessDecision(matches, { roles: ['admin'] });
// root: no requirement              -> continue
// admin: user has 'admin'           -> continue
// payroll: needs 'owner', user has not -> { type: 'forbidden', routeId: 'payroll' }
~~~

Line by line: a route without \`roles\` is skipped; a route with \`roles\` needs a user who holds **at least one** of them; the first failing route decides the answer. An anonymous visitor hitting any requirement gets \`login\`, never \`forbidden\`, because we do not yet know who they are.

### The client guard is UX. The server check is the security.

Everything above runs in the browser, on a machine the user controls. They can edit the JavaScript, set \`user.roles = ['owner']\` in the console, or skip the app and call the API with \`curl\`. A client-side guard therefore protects nothing. What it does is useful, though: it avoids showing links that lead to a "forbidden" page and sends people to the login page at the right moment.

The protection is on the **server**: every endpoint, loader or action that returns or changes protected data checks the session and the role itself, every time, no matter what the UI would have allowed. **Web Security & Auth Fundamentals** owns authentication and authorization checks; the rule to take from this lesson is that hiding a route is not one of them.

One trap is specific to routers. Loaders of a chain run **in parallel**. A check inside the parent's loader does not stop the child's loader from running and returning data, so each loader (or a step in front of all of them) must enforce access.

${realThing('React Router: role checks live in `loader`s (often through a shared helper such as a `requireRole` function) and the forbidden case is a thrown `Response` with status 403 rendered by the route\'s error boundary. Next.js App Router: checks in server components, layouts, route handlers and **every server action**; `notFound()` and similar helpers render the matching screen. Libraries call this RBAC (role-based access control).')}

### Common mistakes

- Hiding a nav item and calling it authorization.
- Sending the protected data to the browser and hiding it with a condition in the component. It is in the response for anyone to read.
- Putting the check in a parent loader and assuming child loaders are covered.
- Sending signed-out users to a "forbidden" page instead of the login page.
`, [
  quiz({
    slug: 'quiz-hide-is-not-authz',
    prompt: 'The "Payroll" nav link is hidden for non-admins and the `/admin/payroll` route has a client-side role guard. The API endpoint `GET /api/payroll` has no check. Who can read payroll data?',
    options: ['Any signed-in user, via the API', 'Only admins, thanks to the route guard', 'Nobody, because the link is hidden', 'Only users who know the route path'],
    answer: 0,
    hints: ['Which of the three protections runs on a machine the user does not control?'],
    explanation: 'The link and the route guard run in the browser and can be bypassed by calling the endpoint directly. Without a server-side check, the data is available to anyone with a session. Client guards are user experience; authorization happens on the server.',
    skills: ['authorization'],
  }),
  fnEx({
    slug: 'access-decision',
    title: 'Decide access for a chain',
    prompt: `Export \`accessDecision(matches, user)\`. \`matches\` is the chain root-first; a match may have \`roles\`, a non-empty array of accepted roles. \`user\` is \`null\` or \`{ roles: [...] }\`.

Walk the chain from the root:

- a match without \`roles\` passes;
- a match with \`roles\` and no user → return \`{ type: 'login' }\`;
- a match with \`roles\` none of which the user holds → return \`{ type: 'forbidden', routeId }\`;
- if every match passes → \`{ type: 'allow' }\`.`,
    fn: 'accessDecision',
    starter: S('accessDecision(matches, user)'),
    solution: `export function accessDecision(matches, user) {
  for (const match of matches) {
    if (!match.roles) continue;
    if (!user) return { type: 'login' };
    if (!match.roles.some((role) => user.roles.includes(role))) return { type: 'forbidden', routeId: match.id };
  }
  return { type: 'allow' };
}`,
    cases: [
      { args: [[{ id: 'root' }, { id: 'home' }], null], expect: { type: 'allow' } },
      { args: [[{ id: 'root' }, { id: 'admin', roles: ['admin', 'owner'] }], null], expect: { type: 'login' } },
      { args: [[{ id: 'root' }, { id: 'admin', roles: ['admin', 'owner'] }], { roles: ['member'] }], expect: { type: 'forbidden', routeId: 'admin' } },
      { args: [[{ id: 'root' }, { id: 'admin', roles: ['admin', 'owner'] }, { id: 'users' }], { roles: ['member', 'admin'] }], expect: { type: 'allow' } },
      { args: [[{ id: 'root' }, { id: 'admin', roles: ['admin', 'owner'] }, { id: 'payroll', roles: ['owner'] }], { roles: ['admin'] }], expect: { type: 'forbidden', routeId: 'payroll' } },
      { args: [[{ id: 'root' }, { id: 'admin', roles: ['admin'] }, { id: 'payroll', roles: ['owner'] }], { roles: ['owner'] }], expect: { type: 'forbidden', routeId: 'admin' } },
      { args: [[{ id: 'root' }, { id: 'app', roles: ['member'] }], { roles: [] }], expect: { type: 'forbidden', routeId: 'app' } },
    ],
    hints: ['Loop over the matches; `continue` when there is no requirement.', 'Check "no user" before looking at the user\'s roles.', '`roles.some(...)` expresses "holds at least one accepted role".'],
    explanation: 'The requirement of every route in the chain must hold, which is how a child inherits its parent\'s protection: an owner who is not an admin still fails at the `admin` level. Anonymous visitors are told to log in rather than "forbidden", because their roles are unknown until they do.',
    skills: ['authorization'],
    reviewOf: ref(M, 'roles-server-truth', 'load-guarded'),
  }),
  fnEx({
    slug: 'guard-view',
    title: 'Do not flash the wrong screen',
    difficulty: 1,
    prompt: 'Export `guardView(auth)`. `auth.status` is `"loading"` (the session is still being checked), `"anonymous"` or `"authenticated"`. Return `"spinner"`, `"redirect"` or `"content"` respectively.',
    fn: 'guardView',
    starter: S('guardView(auth)'),
    solution: "export function guardView(auth) {\n  if (auth.status === 'loading') return 'spinner';\n  return auth.status === 'authenticated' ? 'content' : 'redirect';\n}",
    cases: [
      { args: [{ status: 'loading' }], expect: 'spinner' },
      { args: [{ status: 'anonymous' }], expect: 'redirect' },
      { args: [{ status: 'authenticated', user: { id: 1 } }], expect: 'content' },
      { args: [{ status: 'loading', user: null }], expect: 'spinner' },
    ],
    hints: ['"Not known yet" is a third state, not the same as "signed out".'],
    explanation: 'While the session check is in flight the answer is unknown. Treating "unknown" as "signed out" bounces signed-in users to the login page on every reload; treating it as "signed in" flashes protected UI. A third state with a neutral screen avoids both.',
    skills: ['state-management'],
  }),
  pureFnEx({
    slug: 'visible-nav',
    title: 'Filter the navigation by role',
    prompt: `Export \`visibleNav(items, user)\`. Each item is \`{ label, to?, roles?, children? }\`. Return a new tree with only the items the user may see:

- an item with \`roles\` is visible when \`user\` holds at least one of them (\`user\` may be \`null\`);
- an item without \`roles\` is visible to everyone;
- \`children\` are filtered the same way, recursively; a visible item keeps a \`children\` array only if it had one;
- a **group** (an item with \`children\` but no \`to\`) whose children are all filtered out is dropped.

Do not modify the input.`,
    fn: 'visibleNav',
    starter: S('visibleNav(items, user)'),
    solution: `export function visibleNav(items, user) {
  const held = user ? user.roles : [];
  const out = [];
  for (const item of items) {
    if (item.roles && !item.roles.some((role) => held.includes(role))) continue;
    if (!item.children) {
      out.push({ ...item });
      continue;
    }
    const children = visibleNav(item.children, user);
    if (children.length === 0 && !item.to) continue;
    out.push({ ...item, children });
  }
  return out;
}`,
    cases: [
      { args: [[{ label: 'Home', to: '/' }, { label: 'Admin', to: '/admin', roles: ['admin'] }], null], expect: [{ label: 'Home', to: '/' }] },
      { args: [[{ label: 'Home', to: '/' }, { label: 'Admin', to: '/admin', roles: ['admin'] }], { roles: ['admin'] }], expect: [{ label: 'Home', to: '/' }, { label: 'Admin', to: '/admin', roles: ['admin'] }] },
      { args: [[{ label: 'Settings', children: [{ label: 'Billing', to: '/billing', roles: ['owner'] }, { label: 'Profile', to: '/profile' }] }], { roles: ['member'] }], expect: [{ label: 'Settings', children: [{ label: 'Profile', to: '/profile' }] }] },
      { args: [[{ label: 'Finance', children: [{ label: 'Payroll', to: '/payroll', roles: ['owner'] }] }, { label: 'Home', to: '/' }], { roles: ['member'] }], expect: [{ label: 'Home', to: '/' }] },
      { args: [[{ label: 'Team', to: '/team', children: [{ label: 'Invite', to: '/team/invite', roles: ['admin'] }] }], { roles: ['member'] }], expect: [{ label: 'Team', to: '/team', children: [] }] },
      { args: [[{ label: 'Admin', roles: ['admin'], children: [{ label: 'Users', to: '/admin/users' }] }], { roles: ['member'] }], expect: [] },
    ],
    hints: ['Treat a missing user as a user with no roles.', 'Check the item\'s own `roles` first; a hidden parent hides its whole subtree.', 'Recurse into `children`, then drop the item only if it is a pure group (no `to`) that ended up empty.'],
    explanation: 'The menu is a convenience derived from the same role data the guards use, so users are not offered links that end in a "forbidden" screen. It is filtered recursively and without touching the input (the tests freeze it). None of this is a security control: the routes and, above all, the server endpoints behind them still check access.',
    skills: ['recursion', 'immutability'],
  }),
  codeEx({
    slug: 'server-check',
    title: 'The check that counts',
    prompt: `The client already guards \`/admin/payroll\`. Now write the **server** side. Export \`getPayroll(req, db)\` and return \`{ status, body }\`:

- no \`req.user\` → \`{ status: 401, body: { error: 'unauthenticated' } }\`;
- \`req.user.roles\` does not include \`'owner'\` → \`{ status: 403, body: { error: 'forbidden' } }\`;
- otherwise \`{ status: 200, body: { rows } }\` where \`rows\` are the entries of \`db.payroll\` whose \`orgId\` equals \`req.user.orgId\`.

*(Simulation: \`req\` is a plain object \`{ user, query }\` and \`db.payroll\` is an array of \`{ orgId, name, salary }\`. Tests call the function directly, the way an attacker calls an endpoint without your UI.)*`,
    starter: S('getPayroll(req, db)'),
    solution: `export function getPayroll(req, db) {
  if (!req.user) return { status: 401, body: { error: 'unauthenticated' } };
  if (!req.user.roles.includes('owner')) return { status: 403, body: { error: 'forbidden' } };
  return { status: 200, body: { rows: db.payroll.filter((row) => row.orgId === req.user.orgId) } };
}`,
    tests: [
      t('anonymous caller gets 401', `${has('getPayroll')} const db = { payroll: [{ orgId: 1, name: 'Ana', salary: 10 }] }; assert.deepStrictEqual(mod.getPayroll({ user: null, query: {} }, db), { status: 401, body: { error: 'unauthenticated' } });`),
      t('wrong role gets 403 and no rows', `${has('getPayroll')} const db = { payroll: [{ orgId: 1, name: 'Ana', salary: 10 }] }; const res = mod.getPayroll({ user: { id: 2, orgId: 1, roles: ['member', 'admin'] }, query: {} }, db); assert.deepStrictEqual(res, { status: 403, body: { error: 'forbidden' } });`),
      t('owner sees only their organisation', `${has('getPayroll')} const db = { payroll: [{ orgId: 1, name: 'Ana', salary: 10 }, { orgId: 2, name: 'Bo', salary: 20 }, { orgId: 1, name: 'Cy', salary: 30 }] }; const res = mod.getPayroll({ user: { id: 1, orgId: 1, roles: ['owner'] }, query: {} }, db); assert.equal(res.status, 200); assert.deepStrictEqual(res.body.rows.map((r) => r.name), ['Ana', 'Cy']);`),
      t('client-supplied claims are ignored', `${has('getPayroll')} const db = { payroll: [{ orgId: 1, name: 'Ana', salary: 10 }, { orgId: 2, name: 'Bo', salary: 20 }] }; assert.equal(mod.getPayroll({ user: { id: 3, orgId: 2, roles: ['member'] }, query: { role: 'owner', orgId: '1' } }, db).status, 403); const res = mod.getPayroll({ user: { id: 4, orgId: 2, roles: ['owner'] }, query: { orgId: '1' } }, db); assert.deepStrictEqual(res.body.rows.map((r) => r.name), ['Bo']);`),
    ],
    hints: ['Authenticate first (401), then authorize (403), then load.', 'Roles and the organisation come from `req.user`, which the server established from the session. Nothing in `req.query` is trusted.'],
    explanation: 'The function repeats every decision the client guard made, because the client guard is not in the request path when someone calls the endpoint directly. It also scopes the rows by the organisation of the authenticated user, ignoring any `orgId` the caller supplies. Authorization checks are covered in depth in Web Security & Auth Fundamentals.',
    skills: ['authorization'],
  }),
  spotEx({
    slug: 'spot-data-in-payload',
    title: 'Salaries in the network tab',
    prompt: 'Members cannot see the salary column on screen, yet a member can read every salary in the browser\'s network tab. The loader below runs on the server. Click the faulty line.',
    code: code`
      async function teamLoader({ user, params }, db) {
        if (!user) return { redirect: '/login' };
        const members = await db.members.where({ teamId: params.teamId });
        const showSalary = user.roles.includes('owner');
        return { members, showSalary };
      }
    `,
    bugLines: [5],
    hints: ['What exactly is sent to the browser?', 'A flag tells the UI what to draw. It does not remove data.'],
    explanation: 'Line 5 returns the full member rows, salaries included, and only a flag asking the UI not to show them. Whatever a loader returns is in the response. The loader must drop the field for users who may not see it, for example by mapping the rows to a safe shape when `showSalary` is false.',
    skills: ['debugging', 'authorization'],
  }),
  matchEx({
    slug: 'match-guard-outcomes',
    title: 'Who gets what?',
    prompt: 'The `/admin/payroll` route accepts the role `owner`. Match each visitor to the right response.',
    pairs: [
      ['signed-out visitor', 'redirect to the login page'],
      ['signed-in member', 'a "forbidden" screen (403)'],
      ['signed-in owner', 'the payroll page (200)'],
      ['session check still running', 'a neutral loading screen'],
      ['owner opening `/admin/payrol`', 'a "not found" screen (404)'],
    ],
    hints: ['"Who are you?" comes before "may you?".'],
    explanation: 'Unknown identity leads to login; known identity without the role leads to forbidden. While the session is being checked the app shows neither. A mistyped path is a routing miss, not an access question.',
    skills: ['authorization', 'http-semantics'],
  }),
  flashcard({
    slug: 'card-parallel-loader-guard',
    front: 'A parent route\'s loader checks the user\'s role. Why does that not protect the child route\'s loader?',
    back: 'Loaders of a matched chain run in parallel. The child\'s loader has already started (and may return data) while the parent\'s check is still running. Each loader, or a step that runs before all of them, must enforce access.',
    explanation: 'Parallel loading removes the ordering that a "check in the layout" silently relies on. Access checks belong next to the data they protect.',
    skills: ['authorization', 'async-control-flow'],
  }),
  stepsEx({
    slug: 'steps-bypass',
    title: 'Worked example: walking around a client guard',
    prompt: 'A member wants the payroll numbers. The app has a hidden nav link and a client-side role guard, and nothing else.',
    steps: [
      { text: 'The "Payroll" link is hidden for members. The member types `/admin/payroll` into the address bar.', question: 'What stops them at this point?', options: ['The client-side route guard', 'The hidden navigation link', 'The browser\'s same-origin policy', 'The server'], answer: 0 },
      { text: 'The route guard runs in the member\'s browser and shows the "forbidden" screen. The member opens the dev tools and looks at how the page would have loaded its data: `GET /api/payroll`.', question: 'They request that URL directly with their session cookie. What decides the outcome?', options: ['The client-side route guard, again', 'The API handler\'s own checks', 'The hidden nav link', 'The router\'s ranking'], answer: 1 },
      { text: 'No client code is involved in that request. Only the server handler stands between the member and the data.', question: 'The handler has no role check. What does the member receive?', options: ['A 403 from the framework', 'The payroll rows', 'An empty list', 'A redirect to login'], answer: 1 },
      { text: 'The server sends the rows: it authenticates the session and does nothing else. The fix is in the handler: check the role and scope the query on the server, for every request. The client guard stays, because it is good UX, but it is not part of the security of the system.' },
    ],
    hints: ['Ask at each step: on whose machine does this code run?'],
    explanation: 'Each client-side layer can be skipped by going one level closer to the server. The only check an attacker cannot remove is the one in the code that reads the data.',
    skills: ['authorization'],
  }),
  codeEx({
    slug: 'load-guarded',
    title: 'Challenge: check access before any loader runs',
    difficulty: 3,
    prompt: `Loaders of a chain run in parallel, so a check inside one loader cannot protect another. Export \`async loadGuarded(matches, loaders, user)\` that decides access for the **whole chain first**:

- \`accessDecision(matches, user)\` (given in the starter) says \`login\`, \`forbidden\` or \`allow\`.
- \`login\` → resolve to \`{ type: 'redirect', to: '/login' }\`. **No loader may be called.**
- \`forbidden\` → resolve to \`{ type: 'error', status: 403, routeId }\`. **No loader may be called.**
- \`allow\` → call every loader of the chain **in parallel** as \`loaders[id]({ user })\` (routes without a loader are skipped) and resolve to \`{ type: 'data', data }\` keyed by route id.`,
    starter: `${ACCESS_SRC}
export async function loadGuarded(matches, loaders, user) {
  // your code here
}
`,
    solution: LOAD_GUARDED_SOLUTION,
    tests: [
      t('anonymous: redirect, zero loaders called', `${has('loadGuarded')} let calls = 0; const loaders = { root: async () => { calls++; return 'r'; }, admin: async () => { calls++; return 'a'; }, payroll: async () => { calls++; return 'secret'; } }; const out = await mod.loadGuarded([{ id: 'root' }, { id: 'admin', roles: ['admin'] }, { id: 'payroll' }], loaders, null); assert.deepStrictEqual(out, { type: 'redirect', to: '/login' }); assert.equal(calls, 0, 'no loader may run for a visitor who is not allowed in');`),
      t('wrong role: 403, zero loaders called (even unprotected children)', `${has('loadGuarded')} const called = []; const mk = (id) => async () => { called.push(id); return id; }; const out = await mod.loadGuarded([{ id: 'root' }, { id: 'admin', roles: ['admin'] }, { id: 'payroll' }], { root: mk('root'), admin: mk('admin'), payroll: mk('payroll') }, { roles: ['member'] }); assert.deepStrictEqual(out, { type: 'error', status: 403, routeId: 'admin' }); assert.deepStrictEqual(called, []);`),
      t('allowed: data keyed by id, user passed to loaders', `${has('loadGuarded')} const user = { roles: ['admin'] }; const out = await mod.loadGuarded([{ id: 'root' }, { id: 'admin', roles: ['admin'] }, { id: 'users' }], { root: async () => 'shell', users: async (arg) => arg.user.roles.join() }, user); assert.deepStrictEqual(out, { type: 'data', data: { root: 'shell', users: 'admin' } });`),
      t('allowed loaders run in parallel', `${has('loadGuarded')} ${DEFER} const started = []; const d = { root: defer(), leaf: defer() }; const loaders = { root: () => { started.push('root'); return d.root.promise; }, leaf: () => { started.push('leaf'); return d.leaf.promise; } }; const run = mod.loadGuarded([{ id: 'root' }, { id: 'leaf' }], loaders, null); await tick(); assert.deepStrictEqual(started, ['root', 'leaf']); d.leaf.resolve(2); d.root.resolve(1); assert.deepStrictEqual(await run, { type: 'data', data: { root: 1, leaf: 2 } });`),
      t('public chain works for anonymous visitors', `${has('loadGuarded')} assert.deepStrictEqual(await mod.loadGuarded([{ id: 'root' }, { id: 'home' }], { home: async () => 'hi' }, null), { type: 'data', data: { home: 'hi' } });`),
    ],
    hints: ['Call `accessDecision` first and return early for `login` and `forbidden`, before touching `loaders`.', 'For `allow`, filter the matches to those with a loader, call them all inside `map`, and await `Promise.all`.', 'Build the data object from the filtered matches and the resolved values by index.'],
    explanation: 'Deciding access for the whole chain before starting any loader restores the guarantee that parallel loading takes away: an unprotected child under a protected parent never runs for a visitor who fails the parent\'s requirement. In a real app this function runs on the server (or each loader calls the same check), since anything decided only in the browser can be skipped.',
    skills: ['authorization', 'async-control-flow'],
  }),
  parsonsEx({
    slug: 'parsons-access',
    title: 'Arrange the access decision',
    prompt: 'Arrange the loop of `accessDecision(matches, user)`.',
    lines: [
      'for (const match of matches) {',
      '  if (!match.roles) continue;',
      "  if (!user) return { type: 'login' };",
      '  const ok = match.roles.some((role) => user.roles.includes(role));',
      "  if (!ok) return { type: 'forbidden', routeId: match.id };",
      '}',
      "return { type: 'allow' };",
    ],
    distractors: ['  const ok = match.roles.every((role) => user.roles.includes(role));'],
    hints: ['`user.roles` cannot be read before you know there is a user.', 'A route lists the roles it **accepts**; holding one is enough.'],
    explanation: 'Routes without a requirement are skipped, anonymous visitors are sent to login, and a user needs one of the accepted roles. The distractor uses `every`, which would demand that an admin also be an owner.',
    skills: ['authorization'],
  }),
  writtenEx({
    slug: 'review-client-only-guard',
    title: 'Review: an admin page behind a client guard',
    difficulty: 2,
    format: 'pr-review',
    skills: ['authorization'],
    prompt: `Review this pull request, "Add admin audit-log page".

~~~js
// routes.js
{ id: 'audit', path: 'admin/audit', roles: ['admin'], loader: auditLoader }

// loaders.js (runs in the browser)
export async function auditLoader() {
  const res = await fetch('/api/audit-log?orgId=' + currentUser.orgId);
  return res.json();
}

// server/api.js
app.get('/api/audit-log', requireSession, async (req, res) => {
  res.json(await db.auditLog.where({ orgId: req.query.orgId }));
});

// Nav.jsx
{user.roles.includes('admin') && <NavLink to="/admin/audit">Audit log</NavLink>}
~~~

The description says: "Only admins can see the page: the route has \`roles: ['admin']\` and the link is hidden for everyone else." Write your review: what is wrong, how it can be exploited, what to change, and which tests you would ask for.`,
    starter: 'Findings:\n\nHow it can be exploited:\n\nRequested changes:\n\nTests:\n',
    solution: `Findings: the only role check is in the browser (route \`roles\` and the hidden link). The API endpoint checks that a session exists (\`requireSession\`) but not the role, and it takes \`orgId\` from the query string instead of from the session.

How it can be exploited: any signed-in member can request \`/api/audit-log?orgId=<their org>\` directly and read the audit log, because no client code is involved in that request. Worse, by changing \`orgId\` they can read the audit log of any other organisation (an IDOR across tenants).

Requested changes: in the handler, return 403 unless \`req.user.roles\` includes \`admin\`; ignore \`req.query.orgId\` and scope the query with \`req.user.orgId\` from the session. Keep the client guard and the hidden link, since they are good UX, but the description should not call them access control.

Tests: call the endpoint directly (not through the UI) as (1) no session → 401, (2) a member → 403, (3) an admin → 200 with only their organisation's rows, (4) an admin passing another organisation's \`orgId\` → still only their own rows.`,
    rubric: [
      { id: 'client-only', label: 'States that the route `roles` and the hidden nav link run in the browser and do not protect the data.' },
      { id: 'missing-role-check', label: 'Identifies that the API handler checks only for a session, not for the admin role.' },
      { id: 'orgid-from-query', label: 'Identifies that `orgId` comes from the query string and allows reading another organisation\'s log.' },
      { id: 'server-fix', label: 'Asks for a server-side role check (403) and for scoping by the session\'s organisation.' },
      { id: 'direct-tests', label: 'Requests tests that call the endpoint directly as anonymous, member and admin, including a foreign `orgId`.' },
    ],
    hints: ['Trace one request from a member who skips the UI entirely.', 'Which values in the handler come from the client?'],
    explanation: 'The review turns on one question: which checks still run when the client is not your code? Here none of the role logic does, and the tenant scope is supplied by the caller. A client guard is worth keeping for the experience, but a claim of "only admins can see it" has to be backed by the handler.',
    reviewOf: ref(M, 'roles-server-truth', 'load-guarded'),
  }),
]);

export default module_(M, 'Guards and Auth-Aware Routing', [protectedRoutes, roles]);
