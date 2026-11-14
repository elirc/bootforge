// Wave 15 round 2 (agent c08): reinforcement pass for Web Security & Auth.
// - Retrieval openers for ideas owned by earlier courses (http-rest, express-api, sql-data, dom-browser), each with a
//   recap of two sentences that links the owner lesson; this course then teaches only its own angle.
// - Spaced retrievals inside the course for the eight auth ideas nothing asked for again (PKCE and state, ID-token
//   checks, MFA recovery, passkeys, session rotation, rehash on login, prototype pollution, markdown escaping).
// - One new-format core item per module (review, estimate, branch, trace; authorization and web-attacks already had one).
// - Items ported from the archived security-auth course where auth-flows had no equivalent.
// - Stronger tests for mutation survivors and "never mutate" prompts.
import { createHmac } from 'node:crypto';
import { quiz, outputEx, spotEx, fnEx, codeEx, reviewEx, branchEx, traceStateEx, retrieve, code } from '../_lib.mjs';

const L = (path, label) => `[${label}](/lesson/${path})`;

// ---------------------------------------------------------------- lesson text: recaps that link the owner

export const PREPEND = {
  'untrusted-input/allowlist-validation': `> **Retrieve first (courses 5 and 9).** Guarding a boundary with allowlists (${L('errors-modules/errors/defensive-coding', 'Errors & Modules: defensive coding')}) and validating a request body with explicit rules (${L('http-rest/rest-and-urls/request-validation', 'HTTP & REST: request validation')}) are taught earlier; the first two items check them. This lesson adds the security angle: the *keys* of a body are input too.\n\n`,
  'password-storage/scrypt-basics': `> **Retrieve first (courses 8 and 15).** SHA-256 is for fingerprints and scrypt for passwords (${L('node-core/node-patterns/crypto-and-ids', 'Node.js Core: crypto and ids')}), and a login compares a scrypt key with \`timingSafeEqual\` (${L('fullstack-crud/api-patterns/auth-tokens', 'Full-Stack CRUD: auth tokens')}); the first two items check them. This lesson goes deeper: the self-describing record, choosing the cost, and parsing a record safely.\n\n`,
  'sessions-cookies/session-store': `> **Retrieve first (course 15).** A cookie session is a random id that names a server-side record, and logout deletes that record: ${L('fullstack-crud/api-patterns/cookie-sessions', 'Full-Stack CRUD: cookie sessions')} builds it end to end, and the first item checks it. Here you harden the store: hashed keys, idle and absolute timeouts, rotation and revocation.\n\n`,
  'untrusted-input/escape-csp': `> **Retrieve first (course 34).** Escaping by output context (text, attribute, URL) and allowlisting URL schemes is owned by ${L('dom-browser/rendering/escaping-contexts', 'Browser & DOM: escaping by context')}; the first two items check it. This lesson adds the server side: rich text that is escaped first and allowed second, and a Content-Security-Policy as the second layer.\n\n`,
  'sessions-cookies/cookie-headers': `> **Retrieve first (course 9).** Credentials travel in a header or an HttpOnly cookie, never the URL, and \`HttpOnly\`, \`Secure\` and \`SameSite\` each block one attack (${L('http-rest/client-and-browser/cookies-cors-csrf', 'HTTP & REST: cookies, CORS and CSRF')}); the first two items check it. Here you parse, serialize, scope and delete cookies the way browsers do.\n\n`,
  'authorization/ownership-and-guards': `> **Retrieve first (course 10).** Authentication middleware sets \`req.user\` or answers 401, and authorization then checks the resource: that middleware shape is ${L('express-api/middleware-and-routing/auth-middleware', 'Express API: auth middleware')}, and the first two items rebuild it. This lesson goes one level deeper, into the query: scope every lookup by the owner.\n\n`,
  'web-attacks/csrf-cors': `> **Retrieve first (courses 9 and 10).** Cookie flags and "CORS decides who may read, not who may send" are taught in ${L('http-rest/client-and-browser/cookies-cors-csrf', 'HTTP & REST: cookies, CORS and CSRF')}, and the CORS middleware itself in ${L('express-api/middleware-and-routing/production-middleware', 'Express API: production middleware')}; the first three items check them. This lesson builds the defences: a per-session CSRF token checked in constant time, and the exact-match origin check written by hand.\n\n`,
};

// ---------------------------------------------------------------- core sets per lesson (explicit; other items become extra)

export const CORE = {
  'untrusted-input/allowlist-validation': ['quiz-allowlist-vs-blocklist', 'pick-allowed', 'safe-merge', 'review-profile-patch', 'explain-untrusted-keys'],
  'untrusted-input/escape-csp': ['quiz-csp-second-layer', 'render-markdown', 'csp-problems', 'explain-escape-csp'],
  'password-storage/scrypt-basics': ['quiz-cost-parameter', 'worked-record-design', 'verify-phc', 'est-scrypt-memory', 'explain-self-describing-record'],
  'sessions-cookies/login-logout': ['quiz-uniform-error', 'worked-login-handler', 'simulate-logins', 'branch-logout-shared-computer', 'explain-uniform-login'],
  'account-tokens/reset-tokens': ['quiz-unknown-email-reset', 'worked-reset-redeem', 'magic-links', 'review-reset-tokens', 'explain-reset-rules'],
  'oauth-oidc/pkce-oidc': ['quiz-pkce-purpose', 'worked-id-token', 'verify-logout-token', 'review-oauth-callback', 'explain-id-token-checks'],
  'mfa-totp/mfa-flows': ['quiz-confirm-enrollment', 'worked-window-replay', 'verify-window', 'trace-totp-window', 'explain-mfa-flows'],
  'web-attacks/sql-injection': ['quiz-second-order', 'sort-users-allowlist', 'fix-second-order', 'explain-parameters'],
};

// ---------------------------------------------------------------- existing items wrapped as retrievals

export const RETRIEVE = {
  'untrusted-input/allowlist-validation': {
    'is-valid-username': 'errors-modules/errors/guard-the-boundary',
    'quiz-trust-boundary': 'http-rest/rest-and-urls/validate-request-bodies',
  },
  'untrusted-input/escape-csp': { 'escape-html': 'dom-browser/rendering/escape-by-context', 'output-escape-demo': 'dom-browser/rendering/escape-by-context' },
  'password-storage/scrypt-basics': {
    'derive-key-hex': 'node-core/node-patterns/hash-ids-passwords',
    'verify-password': 'fullstack-crud/api-patterns/password-and-token-basics',
  },
  'sessions-cookies/cookie-headers': { 'spot-samesite-none': 'http-rest/client-and-browser/session-cookie-flags' },
  'sessions-cookies/session-store': { 'session-store-impl': 'fullstack-crud/api-patterns/cookie-session-flow' },
  'authorization/ownership-and-guards': {
    'require-auth-mw': 'express-api/middleware-and-routing/authn-then-authz',
    'require-role-mw': 'express-api/middleware-and-routing/middleware-order',
  },
  'web-attacks/sql-injection': {
    'get-user-by-name': 'sql-data/mutations-and-modeling/parameterize-allowlist',
    'output-injection-compose': 'sql-data/mutations-and-modeling/parameterize-allowlist',
  },
  'web-attacks/csrf-cors': {
    'quiz-samesite': 'http-rest/client-and-browser/session-cookie-flags',
    'quiz-cors-not-csrf': 'http-rest/client-and-browser/cors-is-not-auth',
  },
};

// ---------------------------------------------------------------- new items

const reviewProfilePatch = reviewEx({
  slug: 'review-profile-patch',
  title: 'Review: "simplify the profile endpoints"',
  tier: 'core',
  skills: ['crud-validation', 'injection-defense'],
  prompt: 'A teammate opened a PR titled "Simplify the profile endpoints: less boilerplate". Review it as you would at work: flag each line that opens a hole and tag it. Leave the lines that are fine alone.',
  before: code`
    router.patch('/me', requireAuth, async (req, res) => {
      const changes = pickAllowed(req.body, ['displayName', 'bio']);
      const user = await users.update(req.userId, changes);
      res.json(toPublic(user));
    });
    router.patch('/me/settings', requireAuth, async (req, res) => {
      const settings = await settingsStore.get(req.userId);
      safeMerge(settings, req.body);
      await settingsStore.put(req.userId, settings);
      res.json(settings);
    });
  `,
  after: code`
    router.patch('/me', requireAuth, async (req, res) => {
      const user = await users.update(req.userId, { ...req.body });
      res.json(user);
    });
    router.patch('/me/settings', requireAuth, async (req, res) => {
      const settings = await settingsStore.get(req.userId);
      deepMerge(settings, JSON.parse(req.rawBody));
      await settingsStore.put(req.userId, settings);
      res.json(settings);
    });
    function deepMerge(target, source) {
      for (const key in source) {
        if (typeof source[key] === 'object') deepMerge(target[key] ??= {}, source[key]);
        else target[key] = source[key];
      }
    }
  `,
  issues: [
    { match: '{ ...req.body }', category: 'security', note: 'Mass assignment: a body with `role: "admin"` or `emailVerified: true` is written straight to the user row. Copy only the allowlisted fields, as the old `pickAllowed` did.' },
    { match: 'res.json(user);', category: 'security', note: 'The raw row goes out, `password_hash` and all. Keep mapping it through `toPublic` (an explicit response DTO).' },
    { match: 'for (const key in source)', category: 'security', note: 'Prototype pollution: `for...in` with no key guard walks into `__proto__` from the parsed JSON and writes onto `Object.prototype`. Use own keys and skip `__proto__`, `constructor` and `prototype` (the old `safeMerge`).' },
  ],
  hints: ['The old version called two helpers. What did each of them protect?', 'Three lines in the new code open a hole; the store calls are fine.'],
  explanation: 'Each "simplification" removed a security boundary that looked like boilerplate: the allowlist on the way in, the DTO on the way out, and the key guard inside the merge. All three are about the shape of data, not its values, which is why value validation alone never catches them.',
});

const renderMarkdown = fnEx({
  slug: 'render-markdown',
  title: 'Render comment markdown: escape first, then allow',
  tier: 'core',
  difficulty: 2,
  skills: ['injection-defense', 'crud-validation'],
  fn: 'renderInline',
  prompt: code`
    Comments support a tiny markdown subset. Export \`renderInline(text)\` that returns safe HTML:

    1. **Escape everything first** with the five-entity escaper (\`&\` first, then \`<\`, \`>\`, \`"\`, \`'\` → \`&amp;\` \`&lt;\` \`&gt;\` \`&quot;\` \`&#39;\`).
    2. Then turn \`**text**\` (no \`*\` inside) into \`<strong>text</strong>\`.
    3. Then turn \`[label](url)\` (label without \`]\`, url without \`)\` or whitespace) into \`<a href="url" rel="nofollow">label</a>\`
       **only** when the url starts with \`https://\` or \`http://\` (case-insensitive) or is a site path that starts with one \`/\` (not \`//\`).
       Any other url (\`javascript:\`, \`data:\`, \`//host\`) renders as the label alone.

    Because escaping ran first, the url and label are already safe inside an attribute and in text.
  `,
  cases: [
    { args: ['Hello **world**'], expect: 'Hello <strong>world</strong>' },
    { args: ['<script>alert(1)</script>'], expect: '&lt;script&gt;alert(1)&lt;/script&gt;' },
    { args: ['**<b>** & "q"'], expect: '<strong>&lt;b&gt;</strong> &amp; &quot;q&quot;' },
    { args: ['see [docs](https://x.test/a?b=1&c=2)'], expect: 'see <a href="https://x.test/a?b=1&amp;c=2" rel="nofollow">docs</a>' },
    { args: ['[home](/tasks/7) and [old](HTTP://x.test)'], expect: '<a href="/tasks/7" rel="nofollow">home</a> and <a href="HTTP://x.test" rel="nofollow">old</a>' },
    { args: ['[win](JavaScript:steal)'], expect: 'win' },
    { args: ['[evil](//evil.example) [pic](data:text/html,x)'], expect: 'evil pic' },
    { args: ["[it's](https://x.test/\"onmouseover=x)"], expect: '<a href="https://x.test/&quot;onmouseover=x" rel="nofollow">it&#39;s</a>' },
    { args: ['[a b](https://x.test/a b)'], expect: '[a b](https://x.test/a b)' },
    { args: ['no markup'], expect: 'no markup' },
  ],
  starter: code`
    export function renderInline(text) {
      // 1. escape all five characters  2. **bold**  3. [label](url) with a scheme allowlist
    }
  `,
  solution: code`
    function escapeHtml(s) {
      return s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
    }

    function allowed(url) {
      const lower = url.toLowerCase();
      if (lower.startsWith('https://') || lower.startsWith('http://')) return true;
      return url.startsWith('/') && !url.startsWith('//');
    }

    export function renderInline(text) {
      return escapeHtml(text)
        .replace(/\\*\\*([^*]+)\\*\\*/g, '<strong>$1</strong>')
        .replace(/\\[([^\\]]+)\\]\\(([^)\\s]+)\\)/g, (_, label, url) => (allowed(url) ? '<a href="' + url + '" rel="nofollow">' + label + '</a>' : label));
    }
  `,
  hints: [
    'Escape the whole string before you look for any markup. Markup characters (`*`, `[`, `]`, `(`, `)`) survive escaping, so the patterns still match.',
    'Decide the link with an allowlist of schemes, never a blocklist: `JavaScript:` with a capital J must fail too.',
  ],
  explanation: 'Escape-then-allow inverts the usual bug. If you convert markdown first and escape afterwards you destroy your own tags; if you never escape, any `<img onerror>` in a comment runs. Escaping first makes every character inert, and the few patterns you then turn back into tags carry only text that is already escaped. The link rule is the same scheme allowlist as safe redirects: `javascript:` and `data:` URLs execute, `//host` leaves the site.',
});

const quizPolicyChoice = quiz({
  slug: 'quiz-policy-choice',
  title: 'Which password policy?',
  tier: 'extra',
  skills: ['password-hashing', 'authentication'],
  prompt: 'You are writing the signup password rules for a CRUD app. Which policy follows current guidance (NIST SP 800-63B)?',
  options: [
    'At least 8 characters with an uppercase letter, a digit and a symbol, changed every 90 days',
    'At least 12 characters, no composition rules, checked against breached passwords, with login attempts rate-limited',
    'At least 6 characters, because hashing with scrypt makes short passwords safe to store',
    'Any length, but the password must not contain the username and must differ from the last five passwords used',
  ],
  answer: 1,
  explanation: 'Length and a breached-password check stop the guesses attackers actually make; composition rules and forced rotation push people to `Password1!` and `Password2!`. Slow hashing protects a stolen database, not a weak password against online guessing, so the rate limit is part of the policy too.',
});

const quizRevocation = quiz({
  slug: 'quiz-revocation',
  title: 'Log out a stolen laptop, now',
  tier: 'extra',
  skills: ['tokens', 'authorization'],
  prompt: "A user reports their laptop stolen. Which auth design lets you end that device's access the moment you act, and why?",
  options: [
    "Signed tokens: re-signing that user's token with a fresh secret invalidates the stolen copy at once",
    'Server-side sessions: deleting the session record makes the next request fail its lookup',
    'Both behave the same, since each one is checked against the server on every request',
    'Neither: a stolen device keeps its access until the user changes the password on another device',
  ],
  answer: 1,
  explanation: 'Ported from Security & Auth (archived). A session resolves every request through a server-side lookup, so deleting the record is revocation. A stateless signed token verifies offline against a key: there is nothing to delete, so it works until `exp`, and rotating the signing key logs out every user at once. Real systems blend the two: short-lived access tokens plus a revocable refresh token or session.',
});

const quizHmacPurpose = quiz({
  slug: 'quiz-hmac-purpose',
  title: 'What does the key add?',
  tier: 'extra',
  skills: ['hashing', 'data-integrity'],
  prompt: 'A webhook sender includes `sha256(body)` with each delivery so receivers can check integrity. An attacker who can modify traffic can still forge messages. Why, and what fixes it?',
  options: [
    'SHA-256 is too weak for signatures; switching to a longer digest such as SHA-512 fixes it',
    'Anyone can compute a plain hash of a new body; an HMAC with a shared secret fixes it',
    'The digest travels in hex, which is guessable; sending it base64url-encoded fixes it',
    'Hashing the body twice, or together with a timestamp, would make the digest unforgeable',
  ],
  answer: 1,
  explanation: 'Ported from Security & Auth (archived). A plain digest travels with the message, so whoever rewrites the message rewrites the digest to match: integrity without authenticity. The HMAC key is what the attacker lacks, which is why Stripe, GitHub and Slack sign webhooks with HMAC and why this course signs verification links the same way. Neither a hash nor an HMAC is a password store; that is scrypt\'s job.',
});

const quizKeyRotation = quiz({
  slug: 'quiz-key-rotation',
  title: 'Rotate the link-signing key',
  tier: 'extra',
  skills: ['tokens', 'data-integrity'],
  prompt: 'Verification links look like `<kid>.<body>.<mac>`, live 24 hours, and the keys come from configuration (`LINK_KEYS={"k2":"…"}`). It is time for the scheduled rotation to a new key `k3`. Which rollout keeps every link working?',
  options: [
    'Replace k2 with k3 in the config; users with an older link can simply ask for a new one',
    'Add k3, sign new links with k3, keep verifying k2 for 24 hours, then delete k2',
    'Keep both keys forever and sign each new link with a key picked at random, so neither key wears out',
    'Commit k3 next to k2 in the source, so every server instance picks it up with the next deploy',
  ],
  answer: 1,
  explanation: 'The key id in the token tells the verifier which secret to use, so two keys can be live at once: new links use the new key, old links verify until they expire, and then the old key goes. Keys live in configuration, never in code or git history. If a key leaks, you skip the overlap and remove it at once, accepting that its links break.',
});

const branchLogout = branchEx({
  slug: 'branch-logout-shared-computer',
  title: 'Logged out, still logged in',
  tier: 'core',
  skills: ['authentication', 'debugging'],
  prompt: 'Support ticket: on a library computer, Ana clicked **Log out** and walked away. The next visitor opened the app and was inside her account. Work it out.',
  steps: [
    {
      text: 'Logs: `POST /logout` answered **204** with `Set-Cookie: __Host-sid=; Max-Age=0; Path=/api`. Forty seconds later `GET /account` arrived carrying **Ana\'s session id** and got **200**.',
      question: 'What do you check first?',
      options: [
        { text: 'What the logout handler does to the server-side session', correct: true, result: 'It only sends the clearing cookie. The sessions table still holds Ana\'s row, so her id is still a valid key.' },
        { text: 'Add `Cache-Control: no-store` to the account pages', result: 'The Back button no longer shows a cached page, but the log shows a fresh request with her id succeeding. The session itself is alive.' },
        { text: 'Shorten the idle timeout to five minutes', result: 'The window shrinks, but anyone at that computer within five minutes still gets in. The cause is untouched.' },
        { text: 'Switch the cookie to `SameSite=Strict`', result: 'SameSite governs cross-site sends. This was the same site in the same browser, so nothing changes.' },
      ],
    },
    {
      text: 'The handler never deletes the session. Also, the clearing cookie says `Path=/api`, while the login set `Path=/`, so the browser kept the original cookie.',
      question: 'Which fix closes the hole for good?',
      options: [
        { text: 'Fix the `Path` on the clearing cookie and ship', result: 'Ana\'s browser now drops the cookie, but any copied id (another tab, a proxy log, malware) keeps working until the session expires.' },
        { text: 'Delete the server-side session in `/logout`, and clear the cookie with the same attributes it was set with', correct: true, result: 'The old id no longer resolves to anything: replaying it returns 401, whoever holds a copy.' },
        { text: 'Rotate the cookie-signing secret', result: 'Every user in the system is logged out, and the next logout is just as broken.' },
        { text: 'Clear the cookie from the page with `document.cookie`', result: 'The cookie is HttpOnly: scripts cannot touch it, and the server session stays alive anyway.' },
      ],
    },
    {
      text: 'The fix is ready. The old test only checked that `/logout` answers 204, and it was green the whole time.',
      question: 'Which regression test do you add?',
      options: [
        { text: 'Log in, log out, then replay the old cookie and expect 401', correct: true, result: 'The test fails on the old handler and passes on the new one.' },
        { text: 'Assert that `/logout` sets a `Max-Age=0` cookie', result: 'It already did, with the wrong Path, and a correct cookie alone never proved the session was gone.' },
        { text: 'Ask QA to click Log out in two browsers before each release', result: 'Manual checks get skipped under deadline; nothing stops the next refactor from bringing the bug back.' },
      ],
    },
  ],
  resolution: 'Logout now deletes the session row and clears `__Host-sid` with `Path=/` (the attributes it was set with). A test replays the pre-logout cookie and expects 401.',
  explanation: 'Logout is a server-side event. The cookie is only the client\'s copy of a key; if the key still opens the door, deleting one copy changes nothing. A cookie is also identified by name, domain and path, so a deletion with another `Path` deletes nothing.',
});

const quizRehashRetrieve = retrieve('auth-flows/password-storage/params-stored-rehash', quiz({
  slug: 'quiz-rehash-at-login',
  title: 'The login handler meets an old record',
  skills: ['password-hashing', 'authentication'],
  prompt: "Ana logs in. Her stored record is `scrypt$1024$8$1$<salt>$<hash>`, but the app's current cost is N = 16384. Where in this handler does the upgrade belong?",
  options: [
    'Before verifying: rehash with N = 16384 first so the comparison uses the current cost',
    'After the verify succeeds: rehash the password she just sent with N = 16384 and save it',
    'Nowhere in the handler: a nightly job rehashes all stored records to the new cost',
    'At the next password reset, because only a reset is allowed to change the stored hash',
  ],
  answer: 1,
  explanation: 'Retrieves password storage. The record carries its own N, so verification uses N = 1024, and only after it succeeds does the server hold a plaintext it knows is correct. That is the one moment it can rehash; a nightly job has no plaintexts, and rehashing before verifying would let a wrong password overwrite the real record.',
}));

const reviewResetTokens = reviewEx({
  slug: 'review-reset-tokens',
  title: 'Review: password reset, first draft',
  tier: 'core',
  skills: ['tokens', 'authentication'],
  prompt: 'This is the first draft of the password-reset service. It works in the happy path. Flag every line that would fail a security review and tag it.',
  code: code`
    export async function requestReset(email) {
      const user = await users.findByEmail(email);
      if (!user) return { status: 404, body: { error: 'No account with that email' } };
      const token = Math.random().toString(36).slice(2);
      await resetTokens.insert({ userId: user.id, token, expiresAt: Date.now() + 7 * 24 * 3600 * 1000 });
      await mailer.send(email, 'https://app.test/reset?token=' + token);
      return { status: 202, body: { ok: true } };
    }

    export async function redeemReset(token, newPassword) {
      const row = await resetTokens.findByToken(token);
      if (!row || row.expiresAt < Date.now()) return { status: 400 };
      await users.setPassword(row.userId, newPassword);
      return { status: 204 };
    }
  `,
  issues: [
    { match: 'status: 404', category: 'security', note: 'Account enumeration: answer 202 with the same body whether or not the email exists, and send nothing.' },
    { match: 'Math.random()', category: 'security', note: '`Math.random` is not a cryptographic generator and 36-base slices are short. Use `randomBytes(32).toString(\'base64url\')`.' },
    { match: 'resetTokens.insert', category: 'security', note: 'The raw token is stored (a database leak hands out working links) and it lives a week. Store `sha256(token)` and expire it within an hour.' },
    { match: 'users.setPassword', category: 'security', note: 'The token is never marked used, so the link works again; other reset tokens and the user\'s sessions also survive the reset. Mark it used, delete the rest, revoke sessions.' },
  ],
  hints: ['Read each line asking "what does an attacker learn or keep?"', 'Four lines; one of them is in the redeem function.'],
  explanation: 'A reset link is a password: it must be unguessable, stored only as a hash, short-lived and single-use, and requesting one must not reveal who has an account. Redeeming it is a sensitive change, so it ends every other way into the account.',
});

const reviewOauthCallback = reviewEx({
  slug: 'review-oauth-callback',
  title: 'Review: "Sign in with Acme ID" callback',
  tier: 'core',
  skills: ['oauth', 'authentication'],
  prompt: 'The OAuth/OIDC callback below shipped behind a feature flag. Flag every line that a security review must stop, and tag it.',
  code: code`
    app.get('/auth/callback', async (req, res) => {
      const { code, state } = req.query;
      if (!state) return res.status(400).send('missing state');
      const tokens = await provider.exchange({ code, redirectUri: REDIRECT_URI });
      const claims = decodeJwtPayload(tokens.id_token);
      let user = await users.findByEmail(claims.email);
      if (!user) user = await users.create({ email: claims.email, name: claims.name });
      await sessions.startFor(req, res, user.id);
      res.redirect(req.query.next ?? '/');
    });
  `,
  issues: [
    { match: 'if (!state)', category: 'security', note: 'Presence is not proof: compare `state` with the value stored in this browser\'s session before the redirect, then delete it. Otherwise anyone can inject their own code (login CSRF).' },
    { match: 'provider.exchange', category: 'security', note: 'No `code_verifier`: without PKCE an intercepted code can be redeemed by someone else.' },
    { match: 'decodeJwtPayload', category: 'security', note: 'Decoding is not verifying. Check the signature with the issuer\'s keys, then `iss`, `aud`, `exp` and the `nonce` stored for this login.' },
    { match: 'findByEmail', category: 'security', note: 'Accounts are linked by email, which another provider (or an unverified address) can claim. Link by `(iss, sub)`.' },
    { match: 'res.redirect(req.query.next', category: 'security', note: 'Open redirect after login. Run `next` through the same-site path check (or keep it in the session with the state).' },
  ],
  hints: ['Walk the flow: state, code exchange, ID token, account link, redirect.', 'Five lines; starting the session is fine here.'],
  explanation: 'Every step of the callback consumes something the browser handed back, so every step needs its own check: the state ties the callback to this browser, PKCE ties the code to this client, the ID token checks tie the identity to this login, `(iss, sub)` ties it to one account, and the redirect target is just more input.',
});

const promoteSession = retrieve('auth-flows/sessions-cookies/rotate-and-hash-session-ids', codeEx({
  slug: 'promote-session',
  title: 'New session id after the MFA step',
  difficulty: 2,
  skills: ['sessions', 'authentication'],
  prompt: code`
    Passing the second factor is a privilege change, so the session id changes too. \`sessions\` is a \`Map\` from
    \`sha256hex(sid)\` to \`{ userId, stage, createdAt, lastSeenAt }\`. Export \`promoteSession(sessions, sid, { newId, now })\`:

    - If there is no record for \`sid\`, or its \`stage\` is not \`'mfa-pending'\`, return \`null\` and change nothing.
    - Otherwise delete the old entry, store \`{ ...record, stage: 'authenticated', lastSeenAt: now }\` under the hash of a fresh id
      from \`newId()\`, and return that raw id (it goes into the new cookie).
  `,
  starter: code`
    import { createHash } from 'node:crypto';

    export function promoteSession(sessions, sid, { newId, now }) {
      // your code here
    }
  `,
  solution: code`
    import { createHash } from 'node:crypto';

    const hash = (sid) => createHash('sha256').update(String(sid)).digest('hex');

    export function promoteSession(sessions, sid, { newId, now }) {
      const key = hash(sid);
      const rec = sessions.get(key);
      if (!rec || rec.stage !== 'mfa-pending') return null;
      const fresh = newId();
      sessions.delete(key);
      sessions.set(hash(fresh), { ...rec, stage: 'authenticated', lastSeenAt: now });
      return fresh;
    }
  `,
  tests: [
    { name: 'moves the session to a new id and marks it authenticated', code: `
      const { createHash } = await import('node:crypto');
      const h = (s) => createHash('sha256').update(s).digest('hex');
      const sessions = new Map([[h('old-sid'), { userId: 'u1', stage: 'mfa-pending', createdAt: 10, lastSeenAt: 20 }]]);
      const out = mod.promoteSession(sessions, 'old-sid', { newId: () => 'new-sid', now: 99 });
      assert.equal(out, 'new-sid');
      assert.equal(sessions.has(h('old-sid')), false, 'the pre-MFA id must stop working');
      assert.deepStrictEqual(sessions.get(h('new-sid')), { userId: 'u1', stage: 'authenticated', createdAt: 10, lastSeenAt: 99 });
      assert.equal(sessions.has('new-sid'), false, 'store the hash of the id, never the raw id');
      assert.equal(sessions.size, 1);` },
    { name: 'refuses unknown and already-authenticated sessions without touching the map', code: `
      const { createHash } = await import('node:crypto');
      const h = (s) => createHash('sha256').update(s).digest('hex');
      const rec = { userId: 'u2', stage: 'authenticated', createdAt: 1, lastSeenAt: 2 };
      const sessions = new Map([[h('done'), rec]]);
      let minted = 0;
      const newId = () => { minted++; return 'x'; };
      assert.equal(mod.promoteSession(sessions, 'done', { newId, now: 5 }), null);
      assert.equal(mod.promoteSession(sessions, 'nope', { newId, now: 5 }), null);
      assert.equal(minted, 0, 'do not mint an id you will not use');
      assert.deepStrictEqual([...sessions.keys()], [h('done')]);
      assert.equal(sessions.get(h('done')), rec);` },
  ],
  hints: ['Look up by the hash of the cookie value, exactly as the session store lesson did.', 'Delete the old key before (or right after) writing the new one; the old id must not survive.'],
  explanation: 'Retrieves the session-store lesson: issue a new id whenever privilege changes, and keep only hashes server-side. An id captured or planted before the MFA step (on a shared machine, or by session fixation) is worthless after it, because the authenticated session lives under a new key.',
}));

const traceTotpWindow = await traceStateEx({
  slug: 'trace-totp-window',
  title: 'Trace the window and the replay guard',
  tier: 'core',
  skills: ['authentication'],
  prompt: 'The server is at TOTP step 1000 and accepts one step either side. `lastUsedStep` starts at 998. Five codes arrive, each already matched to its step. Work out the values at each checkpoint, then the final result.',
  code: code`
    const current = 1000;
    let lastUsedStep = 998;
    const results = [];
    for (const step of [1000, 1000, 999, 1001, 1002]) {
      const inWindow = Math.abs(step - current) <= 1;
      const fresh = step > lastUsedStep;
      const ok = inWindow && fresh;
      if (ok) lastUsedStep = step;
      results.push(ok);
    }
    console.log(results.join(','), lastUsedStep);
  `,
  probes: { 8: ['step', 'inWindow', 'fresh', 'ok'], 11: ['results', 'lastUsedStep'] },
  ask: [{ line: 8, visit: 2 }, { line: 8, visit: 3 }, { line: 11 }],
  explanation: 'The window forgives clock drift; the replay guard makes each step usable once. The second `1000` is a replay (not newer than the last used step), and `999` is inside the window but older than a step already used, so it fails too. `1002` is fresh but outside the window.',
});

const spotProtoRetrieve = retrieve('auth-flows/untrusted-input/prototype-pollution', spotEx({
  slug: 'spot-view-settings-proto',
  title: 'After one settings save, everyone is an admin',
  skills: ['injection-defense', 'debugging'],
  prompt: 'The note handler is correctly scoped to the owner. Yet after one user saved the body `{"__proto__": {"isAdmin": true}}`, **every** user passes `if (user.isAdmin)`. Click the line that has to change.',
  code: code`
    const DEFAULTS = { theme: 'light', pageSize: 20 };
    function merge(target, source) {
      for (const key of Object.keys(source)) {
        if (source[key] && typeof source[key] === 'object') merge(target[key] ??= {}, source[key]);
        else target[key] = source[key];
      }
      return target;
    }
    router.put('/notes/:id/view', requireAuth, (req, res) => {
      const note = notes.findOwned(req.params.id, req.userId);
      if (!note) return res.status(404).end();
      note.view = merge(merge({}, DEFAULTS), JSON.parse(req.rawBody));
      notes.save(note);
      res.json(note.view);
    });`,
  bugLines: [3, 4],
  hints: ['`JSON.parse` turns `"__proto__"` into an ordinary own key. What is `target["__proto__"]`?'],
  explanation: 'Retrieves prototype pollution. `Object.keys` does return the own key `__proto__`, and `target["__proto__"]` is `Object.prototype`, so the recursive merge writes `isAdmin` onto every object. Skip `__proto__`, `constructor` and `prototype` in the loop (line 3), or merge into `Object.create(null)`. The ownership check was fine: authorization cannot save you from a merge that rewrites the whole process.',
}));

const quizSecondOrder = quiz({
  slug: 'quiz-second-order',
  title: 'The value was parameterized once',
  tier: 'core',
  skills: ['injection-defense'],
  prompt: "Signup stores the display name `x' OR '1'='1` with a parameterized INSERT. Months later, a reporting job runs `\"SELECT * FROM orders WHERE customer = '\" + user.name + \"'\"`. What happens?",
  options: [
    'Nothing: the value was bound when it was stored, so the database keeps it escaped for good',
    "The report's WHERE clause is rewritten and it returns every customer's orders",
    'The signup INSERT failed at the time, because the quote broke that statement',
    'The report fails with a syntax error, but it cannot return or change any rows',
  ],
  answer: 1,
  explanation: 'Second-order injection. A placeholder protects one statement; it does not change the value, which is stored exactly as typed. When later code reads it back and concatenates it, the stored quote ends the literal and `OR \'1\'=\'1\'` runs. Data from your own database is still user data: bind it in every query.',
});

const DB_SETUP = (seed) => `
const { DatabaseSync } = await import('node:sqlite');
const db = new DatabaseSync(':memory:');
db.exec(${JSON.stringify(seed)});
`;
const SHOP_SEED = `
CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
INSERT INTO users (id, name) VALUES (1, 'Ada'), (2, 'O''Brien'), (3, 'x'' OR ''1''=''1');
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer TEXT NOT NULL, total INTEGER NOT NULL);
INSERT INTO orders (id, customer, total) VALUES (1, 'Ada', 10), (2, 'O''Brien', 25), (3, 'Ada', 7), (4, 'grace', 99);
`.trim();

const fixSecondOrder = codeEx({
  slug: 'fix-second-order',
  title: 'Fix the second-order injection',
  tier: 'core',
  difficulty: 2,
  skills: ['injection-defense'],
  prompt: `\`ordersForUser(db, userId)\` reads the user's stored \`name\`, then lists that customer's orders. The first query is parameterized; the second trusts the stored name. User 3 signed up as \`x' OR '1'='1\`, and user 2 is \`O'Brien\`.

Fix \`ordersForUser\` so it returns that user's orders as \`{ id, total }\` objects in \`id\` order, \`[]\` for an unknown user, and never builds SQL from the stored name.

Tables: \`users(id, name)\` with rows 1 Ada, 2 O'Brien, 3 \`x' OR '1'='1\`; \`orders(id, customer, total)\` with rows (1, Ada, 10), (2, O'Brien, 25), (3, Ada, 7), (4, grace, 99).

*(Real SQL: your function receives an open \`node:sqlite\` \`DatabaseSync\` handle on an in-memory database seeded as shown.)*`,
  starter: code`
    export function ordersForUser(db, userId) {
      const user = db.prepare('SELECT name FROM users WHERE id = ?').get(userId);
      if (!user) return [];
      return db
        .prepare("SELECT id, total FROM orders WHERE customer = '" + user.name + "' ORDER BY id")
        .all()
        .map((r) => ({ ...r }));
    }
  `,
  solution: code`
    export function ordersForUser(db, userId) {
      const user = db.prepare('SELECT name FROM users WHERE id = ?').get(userId);
      if (!user) return [];
      return db
        .prepare('SELECT id, total FROM orders WHERE customer = ? ORDER BY id')
        .all(user.name)
        .map((r) => ({ ...r }));
    }
  `,
  tests: [
    { name: "Ada's orders, in id order", code: `${DB_SETUP(SHOP_SEED)}
db.exec('PRAGMA reverse_unordered_selects = ON');
assert.deepStrictEqual(mod.ordersForUser(db, 1), [{ id: 1, total: 10 }, { id: 3, total: 7 }]);` },
    { name: "O'Brien's apostrophe is data, not a syntax error", code: `${DB_SETUP(SHOP_SEED)}
assert.deepStrictEqual(mod.ordersForUser(db, 2), [{ id: 2, total: 25 }]);` },
    { name: 'the stored payload matches nobody', code: `${DB_SETUP(SHOP_SEED)}
assert.deepStrictEqual(mod.ordersForUser(db, 3), [], 'a name read back from the database must still be bound');` },
    { name: 'an unknown user has no orders', code: `${DB_SETUP(SHOP_SEED)}
assert.deepStrictEqual(mod.ordersForUser(db, 9), []);` },
  ],
  hints: ['The first query is already right. Do the same for the second: a `?` and `.all(user.name)`.'],
  explanation: 'The bug survived because the team reasoned "names were validated and parameterized at signup". Storage is not sanitization: the value comes back byte for byte. Binding at every query, not at the boundary, is the rule that holds for input that took a detour through your own tables.',
});

const orderByClause = fnEx({
  slug: 'order-by-clause',
  title: 'A ?sort= parameter with direction',
  tier: 'extra',
  difficulty: 2,
  skills: ['injection-defense', 'crud-validation'],
  fn: 'orderByClause',
  prompt: code`
    List endpoints accept \`?sort=-joined,name\`. Export \`orderByClause(sort)\` returning the SQL \`ORDER BY\` clause, built only from your own literals:

    - Split \`sort\` (a string; anything else counts as empty) on commas and trim each part. A leading \`-\` means \`DESC\`, otherwise \`ASC\`.
    - Map public names to columns with \`{ name: 'name', age: 'age', joined: 'created_at' }\` (own keys only). Skip unknown names and names already used.
    - Use at most the first **two** valid keys. With none, use \`name ASC\`.
    - Always end with \`id\` as the tie-breaker: \`'ORDER BY created_at DESC, name ASC, id'\`.
  `,
  cases: [
    { args: ['-joined,name'], expect: 'ORDER BY created_at DESC, name ASC, id' },
    { args: ['age'], expect: 'ORDER BY age ASC, id' },
    { args: [' -age , joined '], expect: 'ORDER BY age DESC, created_at ASC, id' },
    { args: ['name; DROP TABLE users'], expect: 'ORDER BY name ASC, id' },
    { args: ['password_hash,-age'], expect: 'ORDER BY age DESC, id' },
    { args: ['age,-age,name'], expect: 'ORDER BY age ASC, name ASC, id' },
    { args: ['name,age,joined'], expect: 'ORDER BY name ASC, age ASC, id' },
    { args: ['constructor,toString'], expect: 'ORDER BY name ASC, id' },
    { args: [''], expect: 'ORDER BY name ASC, id' },
    { args: [['age']], expect: 'ORDER BY name ASC, id' },
  ],
  starter: code`
    const COLUMNS = { name: 'name', age: 'age', joined: 'created_at' };

    export function orderByClause(sort) {
      // only literals from COLUMNS and 'ASC'/'DESC' may reach the result
    }
  `,
  solution: code`
    const COLUMNS = { name: 'name', age: 'age', joined: 'created_at' };

    export function orderByClause(sort) {
      const parts = typeof sort === 'string' ? sort.split(',').map((p) => p.trim()) : [];
      const used = new Set();
      const terms = [];
      for (const part of parts) {
        const desc = part.startsWith('-');
        const key = desc ? part.slice(1) : part;
        if (!Object.hasOwn(COLUMNS, key) || used.has(key)) continue;
        used.add(key);
        terms.push(COLUMNS[key] + (desc ? ' DESC' : ' ASC'));
        if (terms.length === 2) break;
      }
      if (terms.length === 0) terms.push('name ASC');
      return 'ORDER BY ' + terms.join(', ') + ', id';
    }
  `,
  hints: ['The caller picks keys from your menu; the SQL text comes only from the menu\'s values.', '`Object.hasOwn` keeps `constructor` and `toString` from counting as columns.'],
  explanation: 'Placeholders cannot carry identifiers or `ASC`/`DESC`, so a sort parameter is mapped, never interpolated: the request chooses among strings you wrote. A public-name map also lets you rename columns (`joined` → `created_at`) without breaking clients, and the `id` tie-breaker keeps pages stable.',
});

const quizStateLoginCsrf = retrieve('auth-flows/oauth-oidc/code-flow-pkce-state', quiz({
  slug: 'quiz-oauth-login-csrf',
  title: 'Login CSRF through the OAuth callback',
  skills: ['oauth', 'tokens'],
  prompt: 'An attacker starts "Sign in with Acme" with **their own** Acme account, stops at `https://app.test/auth/callback?code=…&state=…`, and gets a victim to open that link. Without a defence, the victim is now signed in to the attacker\'s account and saves their card details there. What stops it?',
  options: [
    'SameSite=Lax on the session cookie, because the callback is a request that starts on another site',
    "Comparing `state` with the value saved in this browser's session before the redirect, then deleting it",
    'A CORS allowlist on `/auth/callback`, so that only the provider\'s origin can ever call it',
    'Rejecting any authorization code that is shorter than 32 characters or older than one minute',
  ],
  answer: 1,
  explanation: 'Retrieves the OAuth lesson. The victim\'s browser never started this flow, so its session has no matching `state`: the callback must refuse. (PKCE bound to the session also breaks it, since the victim\'s session has no verifier for that code.) SameSite does not help: Lax cookies are sent on top-level navigations, and the attack needs no cookie anyway. CORS governs reads by scripts, not navigations.',
}));

const quizPasskeyOrigin = retrieve('auth-flows/mfa-totp/passkeys-origin-bound', quiz({
  slug: 'quiz-passkey-origin',
  title: 'The Origin check, built into passkeys',
  skills: ['authentication'],
  prompt: 'A CSRF defence can check the `Origin` header the browser adds. What plays the same role in a passkey login, so an assertion collected on a phishing site is useless at the real one?',
  options: [
    'The server compares the User-Agent of the assertion with the one it saw when the passkey was registered',
    'The browser writes the page origin into `clientDataJSON`, the signature covers it, and the server checks it and the rpId',
    'The passkey is sent only with SameSite=Strict cookies, so a phishing site cannot attach it to a request',
    'The private key is kept on the server, which refuses to sign challenges for unknown origins',
  ],
  answer: 1,
  explanation: 'Retrieves the passkeys lesson. The browser, not the page, reports the origin, and the authenticator only offers credentials for the matching rpId. A phishing page on another origin gets either no credential or an assertion whose signed origin the real server rejects. Unlike a six-digit code, there is nothing a user can be tricked into retyping.',
}));

const outputMarkdownLinks = retrieve('auth-flows/untrusted-input/markdown-escape-then-allow', outputEx({
  slug: 'output-markdown-link-schemes',
  title: 'Which comment links survive?',
  skills: ['injection-defense'],
  code: code`
    const ALLOWED = ['https:', 'http:', 'mailto:'];
    function linkHref(url) {
      try {
        return ALLOWED.includes(new URL(url, 'https://app.test').protocol) ? url : '#';
      } catch {
        return '#';
      }
    }
    console.log(linkHref('https://docs.test/a'));
    console.log(linkHref('JavaScript:alert(1)'));
    console.log(linkHref('/help'));
    console.log(linkHref('data:text/html,<b>hi</b>'));
  `,
  hints: ['`new URL` lower-cases the scheme, and a relative path resolves against the base.'],
  explanation: 'Retrieves the markdown rule from module 1, the same scheme allowlist that guards redirects: a link href is checked against the schemes you allow, after the URL parser has normalized it (`JavaScript:` becomes `javascript:`). The relative `/help` resolves to `https:` on your own site, so it is kept.',
}));

const quizRecoveryLimits = retrieve('auth-flows/mfa-totp/mfa-recovery-and-reauth', quiz({
  slug: 'quiz-recovery-code-limits',
  title: 'Rate-limit the back door too',
  skills: ['rate-limiting', 'authentication'],
  prompt: 'An attacker has Ana\'s password and is stuck at the MFA prompt. The app also accepts any of her 10 recovery codes there. Which design holds?',
  options: [
    'Recovery codes skip the attempt limit, because users who lost their phone are already frustrated',
    'Codes are hashed and deleted on use, and recovery attempts count in the same lockout as TOTP attempts',
    'Codes are stored encrypted so support can read one out over the phone to a user who proves their name',
    'A recovery code is accepted only in the same 30-second window as the TOTP code it replaces',
  ],
  answer: 1,
  explanation: 'Retrieves MFA flows. Recovery codes are a second way past the second factor, so they need the same defences as the first: hashed at rest, single-use, and under the same attempt counter and lockout. A support desk that can read codes out is the classic bypass.',
}));

const quizJwksFromIss = retrieve('auth-flows/oauth-oidc/verify-id-token-link-by-sub', quiz({
  slug: 'quiz-jwks-from-token',
  title: 'The token tells you where its key is',
  skills: ['oauth', 'injection-defense'],
  prompt: "An ID token's header says `{ \"alg\": \"RS256\", \"jku\": \"https://keys.attacker.example/jwks\" }` and its `iss` is your real provider. Your verifier fetches the key set from `jku`, verifies the signature, then checks `iss`, `aud`, `exp` and `nonce`. What is wrong?",
  options: [
    'Nothing, as long as the fetch of the key set has a timeout and only accepts HTTPS URLs',
    'The key set must come from the issuer you configured, chosen before reading the token; following `jku` is SSRF and lets the attacker pick the key',
    'The claims are checked in the wrong order: `iss` must be compared before the signature is verified, then everything else',
    'RS256 is deprecated for ID tokens, so the verifier should insist on HS256 with the client secret instead',
  ],
  answer: 1,
  explanation: 'Retrieves ID-token verification. Your server fetched a URL the attacker wrote (SSRF), then trusted a key the attacker owns, so the signature check passes and `iss`, `aud` and `nonce` can all be forged to match. Pin the issuer and its JWKS URL in configuration, select keys by `kid` from that set only, and pin the algorithm.',
}));

const quizCredentialTransport = retrieve('http-rest/http/credentials-in-headers', quiz({
  slug: 'quiz-credential-transport',
  title: 'The session id in the URL',
  skills: ['http-semantics', 'sessions'],
  prompt: 'A magic-link login lands on `/dashboard?session=7f3a…`, and the app keeps reading the session from the query string on every page. Why move it into a cookie (or an Authorization header)?',
  options: [
    'Query strings are capped at 255 characters, which is too short for a long random session id',
    'URLs end up in browser history, server and proxy logs and Referer headers, so the credential leaks',
    'Cookies are encrypted by the browser, while a query string is sent in clear even over HTTPS',
    'Servers cannot read query strings on POST requests, so the next form submit would log the user out',
  ],
  answer: 1,
  explanation: 'Retrieves HTTP & REST. A URL is copied everywhere: history, bookmarks, access logs, analytics, and the `Referer` of every link the page follows. A credential in a header or an HttpOnly cookie stays out of all of them.',
}));

const quizCorsDefaults = retrieve('express-api/middleware-and-routing/production-defaults', quiz({
  slug: 'quiz-cors-middleware-placement',
  title: 'Where the CORS policy lives',
  skills: ['http-semantics'],
  prompt: 'Where does an Express API\'s CORS policy belong, and what must each allowed response carry?',
  options: [
    'In each route the frontend calls, copying the same headers so that each team can adjust its own',
    'In one middleware registered before every route, echoing only allowlisted origins with `Vary: Origin`',
    'In the reverse proxy alone, answering `Access-Control-Allow-Origin: *` so cookies work everywhere',
    'In the error handler, because browsers check CORS headers only on responses that failed',
  ],
  answer: 1,
  explanation: 'Retrieves Express production middleware. One middleware before the routes answers preflights and decorates every response the same way; `Vary: Origin` keeps caches from serving one origin\'s answer to another. A wildcard origin cannot be combined with credentials at all.',
}));

/** New items per lesson (appended in this order; retrieval items are moved to the front). */
export const ADDED = {
  'untrusted-input/allowlist-validation': [reviewProfilePatch],
  'untrusted-input/escape-csp': [renderMarkdown],
  'password-storage/upgrades-policy': [quizPolicyChoice],
  'sessions-cookies/cookie-headers': [quizCredentialTransport],
  'sessions-cookies/session-store': [quizRevocation],
  'sessions-cookies/login-logout': [quizRehashRetrieve, branchLogout],
  'account-tokens/reset-tokens': [reviewResetTokens],
  'account-tokens/email-verification': [quizHmacPurpose, quizKeyRotation],
  'authorization/ownership-and-guards': [spotProtoRetrieve],
  'oauth-oidc/pkce-oidc': [reviewOauthCallback],
  'mfa-totp/mfa-flows': [promoteSession, traceTotpWindow],
  'web-attacks/sql-injection': [quizSecondOrder, fixSecondOrder, orderByClause],
  'web-attacks/csrf-cors': [quizCorsDefaults, quizStateLoginCsrf, quizPasskeyOrigin],
  'web-attacks/redirects-rate-limits': [outputMarkdownLinks, quizRecoveryLimits],
  'web-attacks/ssrf': [quizJwksFromIss],
};

// ---------------------------------------------------------------- stronger tests (mutation survivors, NO_MUTATE)

const deepFreeze = `const deepFreeze = (o) => { if (o && typeof o === 'object') { Object.values(o).forEach(deepFreeze); Object.freeze(o); } return o; };`;
const cases = (fn, name, rows) => ({
  name,
  code: rows.map(([args, expect]) => `assert.deepStrictEqual(mod.${fn}(...${JSON.stringify(args)}), ${JSON.stringify(expect)});`).join('\n'),
});
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const hs256 = (claims) => {
  const head = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64(claims);
  return head + '.' + createHmac('sha256', 'shared-hs256-key').update(head).digest('base64url');
};
const PASSKEY_PEM = '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA6kpsY+KcUgq+9VB7Ey7F+ZVHdq6+vnuSQh7qaRRG0iw=\n-----END PUBLIC KEY-----\n';
const RECOVERY = ['9ac2197d9258257b1ae8463e4214e4cd0a578bc1517f2415928b91be4283fc48', 'e7ccbaa3a408d10bb093b9bb3e08f568de1947e13ffe894e6ea207bafb5f5cff', '8b8330025b1380fbb9e1595297ed273a1599622a78c5bbc2f65190ef26f9215e'];
const POSTS = `
CREATE TABLE posts (id INTEGER PRIMARY KEY, title TEXT NOT NULL);
INSERT INTO posts (id, title) VALUES (1, 'Intro to SQL'), (2, 'SQL injection explained'), (3, 'Cooking with Node'), (4, 'Advanced SQL tricks');
`.trim();

export const EXTRA_TESTS = {
  'untrusted-input/allowlist-validation/pick-allowed': [{
    name: 'leaves a frozen body untouched and returns a new object',
    code: `${deepFreeze}
const body = deepFreeze({ title: 'x', role: 'admin' });
const got = mod.pickAllowed(body, ['title']);
assert.deepStrictEqual(got, { title: 'x' });
assert.notStrictEqual(got, body);
assert.deepStrictEqual(body, { title: 'x', role: 'admin' });`,
  }],
  'untrusted-input/allowlist-validation/parse-quantity': [cases('parseQuantity', 'the smallest allowed quantity is 1', [[['1'], 1], [['999'], 999]])],
  'untrusted-input/allowlist-validation/validate-registration': [cases('validateRegistration', 'ages 13 and 120 are inside the range, 121 is not', [
    [[{ username: 'ada', email: 'a@x.test', age: 13 }], { ok: true, value: { username: 'ada', email: 'a@x.test', age: 13 } }],
    [[{ username: 'ada', email: 'a@x.test', age: 120 }], { ok: true, value: { username: 'ada', email: 'a@x.test', age: 120 } }],
    [[{ username: 'ada', email: 'a@x.test', age: 121 }], { ok: false, errors: ['age'] }],
  ])],
  'sessions-cookies/cookie-headers/cookie-jar': [{
    name: 'Max-Age=0 deletes the cookie, so one that comes back counts as newly stored',
    code: `const jar = mod.createCookieJar();
const opts = { now: 0, secure: true };
jar.receive('a=1', opts);
jar.receive('b=1', opts);
jar.receive('a=; Max-Age=0', opts);
assert.equal(jar.header({ path: '/', now: 0, secure: true }), 'b=1');
jar.receive('a=2', opts);
assert.equal(jar.header({ path: '/', now: 0, secure: true }), 'b=1; a=2', 'a deleted cookie loses its old place in the order');`,
  }],
  'account-tokens/remember-me/prune-tokens': [{
    name: 'leaves frozen records untouched and returns new objects',
    code: `${deepFreeze}
const records = deepFreeze({ a: { userId: 'u1', expiresAt: 10 }, b: { userId: 'u2', expiresAt: 50 } });
const got = mod.pruneTokens(records, 10);
assert.deepStrictEqual(got, { kept: { b: { userId: 'u2', expiresAt: 50 } }, removed: 1 });
assert.notStrictEqual(got.kept, records);
assert.deepStrictEqual(Object.keys(records), ['a', 'b']);`,
  }],
  'account-tokens/email-verification/verifier-keyring': [{
    name: 'reasons come in the documented order',
    code: `const clock = { t: 0, now() { return this.t; } };
const v = mod.createVerifier({ keys: { k1: 'secret-1' }, activeKid: 'k1', clock });
const token = v.issue({ uid: 'u1', email: 'a@x.io', purpose: 'verify', ttlMs: 1000 });
clock.t = 5000;
assert.deepStrictEqual(v.verify(token, { purpose: 'reset', currentEmail: 'b@x.io' }), { ok: false, reason: 'expired' }, 'expired is reported before wrong-purpose');
clock.t = 0;
assert.deepStrictEqual(v.verify(token, { purpose: 'reset', currentEmail: 'b@x.io' }), { ok: false, reason: 'wrong-purpose' }, 'wrong-purpose is reported before email-changed');`,
  }],
  'authorization/roles-permissions/satisfies-requirement': [cases('satisfies', 'a null requirement fails closed instead of throwing', [
    [[{ roles: ['admin'] }, null, { admin: ['read'] }], false],
  ])],
  'oauth-oidc/pkce-oidc/verify-id-token': [{
    name: 'iat is reported before nonce',
    code: `const opts = { key: 'shared-hs256-key', issuer: 'https://id.example.com', clientId: 'app-123', nonce: 'n-0S6_WzA2Mj', now: 1500 };
const token = ${JSON.stringify(hs256({ iss: 'https://id.example.com', sub: 'user-42', aud: 'app-123', exp: 2000, iat: 1600, nonce: 'other' }))};
assert.deepStrictEqual(mod.verifyIdToken(token, opts), { ok: false, reason: 'iat' });`,
  }],
  'mfa-totp/mfa-flows/enrollment': [{
    name: 'frozen users are never mutated',
    code: `${deepFreeze}
const user = deepFreeze({ id: 'u1', mfa: { status: 'pending', secret: 'S' } });
assert.equal(mod.startEnrollment(user, 'NEW').mfa.secret, 'NEW');
const out = mod.confirmEnrollment(user, '123456', 100, () => 5);
assert.deepStrictEqual(out, { user: { id: 'u1', mfa: { status: 'enabled', secret: 'S', lastUsedStep: 5, enabledAt: 100 } } });
assert.deepStrictEqual(user, { id: 'u1', mfa: { status: 'pending', secret: 'S' } });`,
  }],
  'mfa-totp/mfa-flows/use-recovery-code': [{
    name: 'a frozen user is never mutated',
    code: `${deepFreeze}
const user = deepFreeze({ id: 'u1', recoveryHashes: ${JSON.stringify(RECOVERY)} });
const out = mod.useRecoveryCode(user, 'JKLM-NPQR');
assert.equal(out.ok, true);
assert.equal(out.remaining, 2);
assert.equal(user.recoveryHashes.length, 3);`,
  }],
  'mfa-totp/passkeys/verify-assertion': [{
    name: 'malformed is reported before wrong-type, and wrong-type before challenge',
    code: `const cred = { id: 'cred-1', publicKeyPem: ${JSON.stringify(PASSKEY_PEM)}, signCount: 7 };
const expected = { challenge: 'ch-7Qx', origin: 'https://app.test', rpId: 'app.test' };
const authData = 'd8831c869830cf84ecc2092736621c41f0e6eefd7c4d137f268a893fa75d68ad0500000008';
const created = (challenge) => JSON.stringify({ type: 'webauthn.create', challenge, origin: 'https://app.test' });
assert.deepStrictEqual(mod.verifyAssertion(cred, { clientDataJSON: created('ch-7Qx'), authenticatorData: 'abcd', signature: 'x' }, expected), { ok: false, reason: 'malformed' });
assert.deepStrictEqual(mod.verifyAssertion(cred, { clientDataJSON: created('ch-old'), authenticatorData: authData, signature: 'x' }, expected), { ok: false, reason: 'wrong-type' });`,
  }],
  'web-attacks/sql-injection/search-titles': [{
    name: 'results stay in id order even when the table scan runs backwards',
    code: `${DB_SETUP(POSTS)}
db.exec('PRAGMA reverse_unordered_selects = ON');
assert.deepStrictEqual(mod.searchTitles(db, 'SQL'), ['Intro to SQL', 'SQL injection explained', 'Advanced SQL tricks']);`,
  }],
  'web-attacks/ssrf/check-webhook-url': [cases('checkWebhookUrl', 'credentials are reported before the port; the edges of 100.64/10 and 224/4 are blocked', [
    [['https://u:p@hooks.test:8443/x', {}], { ok: false, reason: 'credentials' }],
    [['https://100.127.0.1/hook', {}], { ok: false, reason: 'blocked-address' }],
    [['https://224.0.0.1/hook', {}], { ok: false, reason: 'blocked-address' }],
  ])],
};

/** Applies PREPEND, ADDED, CORE, RETRIEVE and EXTRA_TESTS to the built course spec (mutates and returns it). */
export function applyReinforcement(course) {
  const used = new Set();
  const touched = new Set();
  for (const m of course.modules) for (const l of m.lessons) {
    const key = `${m.id}/${l.id}`;
    if (PREPEND[key]) { l.explanation = PREPEND[key] + l.explanation.replace(/^\s*\n/, ''); touched.add(`p:${key}`); }
    if (ADDED[key]) { l.exercises = [...l.exercises, ...ADDED[key]]; touched.add(`a:${key}`); }
    const wraps = RETRIEVE[key];
    if (wraps) {
      for (const slug of Object.keys(wraps)) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`auth-flows: no exercise ${key}/${slug} to wrap`);
      l.exercises = l.exercises.map((e) => (wraps[e.id] ? retrieve(wraps[e.id], { ...e, tier: undefined }) : e));
      touched.add(`r:${key}`);
    }
    if (CORE[key]) {
      for (const slug of CORE[key]) if (!l.exercises.some((e) => e.id === slug)) throw new Error(`auth-flows: no exercise ${key}/${slug} to mark core`);
      for (const ex of l.exercises) {
        if (CORE[key].includes(ex.id)) ex.tier = 'core';
        else if (ex.retrieves) ex.tier = 'extra';
        else ex.tier = ex.difficulty === 3 ? 'challenge' : 'extra';
      }
      touched.add(`c:${key}`);
    }
    for (const ex of l.exercises) {
      const extra = EXTRA_TESTS[`${key}/${ex.id}`];
      if (extra) { ex.tests = [...ex.tests, ...extra]; used.add(`${key}/${ex.id}`); }
    }
    // Retrieval items open the lesson.
    if (l.exercises.some((e) => e.retrieves)) l.exercises = [...l.exercises.filter((e) => e.retrieves), ...l.exercises.filter((e) => !e.retrieves)];
  }
  const unused = Object.keys(EXTRA_TESTS).filter((k) => !used.has(k));
  if (unused.length) throw new Error(`auth-flows: EXTRA_TESTS for unknown exercises: ${unused.join(', ')}`);
  for (const [tag, table] of [['p', PREPEND], ['a', ADDED], ['r', RETRIEVE], ['c', CORE]])
    for (const key of Object.keys(table)) if (!touched.has(`${tag}:${key}`)) throw new Error(`auth-flows: no lesson ${key}`);
  return course;
}
