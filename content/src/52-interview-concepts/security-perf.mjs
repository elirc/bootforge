import { lesson, module_, quiz, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, writtenEx, code } from '../_lib.mjs';
import { drill, tested, ref } from './_kit.mjs';

const M = 'security-perf';

// ---------------------------------------------------------------- Lesson 1

const security = lesson('security', 'Web Security Essentials', `
## Security questions every web developer gets

You do not need to be a security specialist to pass these questions, but you must know the common attacks, the standard defense for each, and **why** the defense works. The big four:

| attack | what happens | standard defense |
|---|---|---|
| **XSS** | attacker-controlled text runs as script in your page | escape output by context, a Content Security Policy, avoid raw HTML |
| **CSRF** | another site makes the victim's browser send an authenticated request | \`SameSite\` cookies, CSRF tokens, checking \`Origin\` |
| **SQL injection** | input changes the structure of a query | parameterized queries, allowlists for identifiers |
| **Open redirect** | your login page forwards users to an attacker's site | allow only relative paths or known hosts |

Add to that: hash passwords with a slow, salted algorithm (bcrypt, scrypt, argon2), never encrypt them; verify signatures with constant-time comparison; and keep secrets out of client code.

### Worked example: escaping at the boundary

\`\`\`js
const escape = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const comment = '<img src=x onerror="stealCookies()">';
el.innerHTML = '<p>' + escape(comment) + '</p>';
// <p>&lt;img src=x onerror=&quot;stealCookies()&quot;&gt;</p>
\`\`\`

1. \`&\` is replaced first, otherwise the \`&\` in \`&lt;\` would be escaped again.
2. After escaping, the browser shows the comment as text. The \`<img>\` tag never exists, so its \`onerror\` never runs.
3. Escape where data **enters HTML**, not when it enters your database: the same text may later go into JSON, a URL, or a CSV, which need different encodings.
4. Even better, use APIs that never parse HTML (\`textContent\`) or a framework that escapes by default.

### Common mistakes

- "We validate input, so we are safe from XSS." Validation helps, but output encoding is the real defense.
- Building SQL with string concatenation, even for "trusted" values like a sort column.
- Comparing secrets with \`===\`, which can leak timing information.
- Accepting a JWT's \`alg\` header at face value, including \`"none"\`.
- Storing passwords with fast hashes like SHA-256, or encrypted so that they can be decrypted.
`, [
  flashcard({
    slug: 'card-xss-types', title: 'Kinds of XSS',
    front: 'Name the three kinds of XSS.',
    back: '**Stored**: the payload is saved (a comment) and served to other users. **Reflected**: the payload comes from the request (a search query) and is echoed back. **DOM-based**: client-side JavaScript writes untrusted data into the page, such as `innerHTML = location.hash`.',
    explanation: 'All three share the fix: never let untrusted text be parsed as HTML or script. Escape by context, prefer `textContent`, and add a CSP as defense in depth.',
  }),
  flashcard({
    slug: 'card-samesite', title: 'SameSite cookies',
    front: 'How does `SameSite=Lax` help against CSRF?',
    back: 'The browser does not send the cookie on cross-site subrequests or cross-site POSTs, so a form on `evil.com` posting to your site arrives without the session cookie. It is still sent on top-level GET navigations, so GET must never change state.',
    explanation: '`SameSite=Strict` blocks even top-level navigations from other sites. Many apps combine Lax cookies with CSRF tokens or `Origin` checks for defense in depth.',
  }),
  quiz({
    slug: 'quiz-password-storage', title: 'Storing passwords',
    prompt: 'How should a server store user passwords?',
    options: ['A slow, salted password hash such as bcrypt, scrypt, or argon2', 'AES-256 encryption, with the key kept in an environment variable', 'SHA-256 of the password', 'Base64 encoding'],
    answer: 0,
    hints: ['If the database leaks, what makes guessing expensive?'],
    explanation: 'Password hashes are deliberately slow and use a unique salt per user, so a leaked database cannot be cracked with fast lookups. Encryption is reversible by anyone who gets the key, plain SHA-256 is far too fast to resist guessing, and base64 is just an encoding.',
    skills: ['authentication'],
  }),
  matchEx({
    slug: 'match-attacks', title: 'Attack and defense',
    pairs: [
      ['Stored XSS in comments', 'Escape output by context and add a CSP'],
      ['CSRF on a transfer form', 'SameSite cookies plus a CSRF token'],
      ['SQL injection in a search box', 'Parameterized queries'],
      ['Open redirect after login', 'Allow only relative paths or known hosts'],
      ['Clickjacking', 'frame-ancestors or X-Frame-Options'],
      ['Leaked password database', 'Slow salted hashing such as argon2'],
    ],
    hints: ['Each defense targets one specific mechanism.'],
    explanation: 'Interviewers often ask for an attack and then its defense. Being able to pair them, and explain the mechanism (what the browser or database does differently), is the core skill.',
  }),
  stepsEx({
    slug: 'worked-csrf', title: 'Anatomy of a CSRF attack',
    prompt: 'Follow a cross-site request forgery against a bank that uses cookie sessions.',
    steps: [
      { text: 'Ada logs in to `bank.example`. The server responds with `Set-Cookie: session=abc` and sets no `SameSite` attribute. Later, in another tab, she opens `evil.example`, which contains a hidden form that auto-submits `POST https://bank.example/transfer` with `to=mallory&amount=500`.',
        question: 'Does Ada\'s browser attach the bank session cookie to that POST?',
        options: ['It depends on the browser\'s default for a cookie with no SameSite', 'Yes, in every browser: cookies always follow requests to bank.example', 'No, browsers never send cookies to a site that is open in another tab'], answer: 0 },
      { text: 'It depends on the browser. Chromium-based browsers (Chrome, Edge) have treated a cookie with no `SameSite` as `SameSite=Lax` since 2020, which keeps it off cross-site POSTs, with one gap: for two minutes after the cookie is set they still send it on top-level cross-site POSTs (a compatibility exception), so a fresh login is exposed. Firefox and Safari do not apply that default, so there the cookie rides along, the bank sees a valid session and performs the transfer. The attacker never saw the cookie; they only made the browser use it.',
        question: 'Which defense stops this most simply in every modern browser?',
        options: ['Set SameSite=Lax explicitly on the session cookie', 'Serve every page over HTTPS with an HSTS header', 'Mark the session cookie HttpOnly so scripts cannot read it'], answer: 0 },
      { text: 'An explicit `SameSite=Lax` (or `Strict`) keeps the cookie off cross-site POSTs in every current browser, and the two-minute exception does not apply to it, so the forged request arrives unauthenticated. Always set the attribute yourself rather than relying on a browser default. `HttpOnly` stops JavaScript reading the cookie (an XSS defense), and HTTPS stops eavesdropping, but neither stops the browser from sending it.',
        question: 'What extra defense also covers older browsers and attacks from a sibling subdomain, which counts as same-site?',
        options: ['A per-session token the server checks on each state-changing request', 'Renaming the session cookie on every login so attackers cannot guess it', 'A longer session expiry so that users need to log in less often'], answer: 0 },
      { text: 'A **CSRF token** is a random value embedded in the bank\'s own forms (or sent in a header by its JavaScript). `evil.example` cannot read it, so its forged request lacks the token and is rejected. Checking the `Origin` header is another cheap layer.' },
    ],
    hints: ['The attacker does not steal the cookie; they borrow it.'],
    explanation: 'CSRF works because browsers attach cookies automatically. Every defense either stops the cookie being sent cross-site (an explicit SameSite attribute; Chromium\'s Lax default is a safety net, not a guarantee) or requires something a different origin cannot know (a token).',
    skills: ['authentication'],
  }),
  tested({
    slug: 'html-tag', title: 'An auto-escaping html template tag',
    prompt: [
      'Export a tagged template function `html` and a helper `raw`.',
      '- In `` html`<p>${value}</p>` ``, every interpolated value is HTML-escaped (`&`, `<`, `>`, `"`, `\'` become `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;`). The literal template parts are left as written.',
      '- `null` and `undefined` render as an empty string. Arrays render each item escaped and joined with no separator.',
      '- `raw(markup)` marks trusted markup: the tag inserts it unescaped. Return any object you like from `raw`, as long as `html` recognizes it. Values produced by `html` itself should be usable inside another `html` call without double escaping, so have `html` return a `raw` value whose `toString()` gives the markup.',
    ].join('\n'),
    fn: 'html', params: 'strings, ...values',
    starter: 'export function raw(markup) {\n  // your code here\n}\n\nexport function html(strings, ...values) {\n  // your code here\n}\n',
    sol: code`
      class Raw {
        constructor(markup) { this.markup = String(markup); }
        toString() { return this.markup; }
      }
      const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
      const render = (v) => {
        if (v === null || v === undefined) return '';
        if (v instanceof Raw) return v.markup;
        if (Array.isArray(v)) return v.map(render).join('');
        return escape(v);
      };
      export function raw(markup) {
        return new Raw(markup);
      }
      export function html(strings, ...values) {
        let out = strings[0];
        values.forEach((v, i) => { out += render(v) + strings[i + 1]; });
        return new Raw(out);
      }`,
    tests: [
      ['escapes interpolated values', `const name = '<img src=x onerror="alert(1)">'; assert.equal(String(mod.html\`<p>Hi \${name}</p>\`), '<p>Hi &lt;img src=x onerror=&quot;alert(1)&quot;&gt;</p>');`],
      ['escapes quotes inside attributes', `const t = "it's \\"fine\\" & ok"; assert.equal(String(mod.html\`<a title="\${t}">x</a>\`), '<a title="it&#39;s &quot;fine&quot; &amp; ok">x</a>');`],
      ['null, numbers and arrays', `assert.equal(String(mod.html\`<b>\${null}\${undefined}\${0}</b>\`), '<b>0</b>'); const items = ['<a>', 'b']; assert.equal(String(mod.html\`<ul>\${items.map((i) => mod.html\`<li>\${i}</li>\`)}</ul>\`), '<ul><li>&lt;a&gt;</li><li>b</li></ul>');`],
      ['raw markup is trusted', `assert.equal(String(mod.html\`<div>\${mod.raw('<hr>')}</div>\`), '<div><hr></div>');`],
    ],
    hints: ['Interleave `strings[i]` with the rendered `values[i]`.', 'Use a small class for trusted markup so you can test it with `instanceof`.', 'Escape `&` before the other characters.'],
    why: 'Making escaping the default and trust the explicit exception is the design behind React\'s JSX and libraries like lit-html. Returning a trusted wrapper lets templates nest without double escaping, while plain strings from users are always escaped. Raw markup becomes a visible, greppable decision instead of an accident.',
    skills: ['injection-defense'],
  }),
  drill({
    slug: 'safe-redirect', title: 'Block open redirects',
    prompt: 'Export `isSafeRedirect(target, allowedHosts)`. Return `true` only for: a relative path that starts with a single `/` (not `//` and not `/\\`) and contains no backslashes; or an absolute `https:` URL whose hostname is exactly one of `allowedHosts`. Reject anything with leading or trailing whitespace, any other scheme (`javascript:`, `http:`, `data:`), and anything that does not parse.',
    fn: 'isSafeRedirect', params: 'target, allowedHosts',
    sol: code`
      export function isSafeRedirect(target, allowedHosts) {
        if (typeof target !== 'string' || target !== target.trim() || target === '') return false;
        if (target.startsWith('/')) return !target.startsWith('//') && !target.includes('\\\\');
        let url;
        try { url = new URL(target); } catch { return false; }
        return url.protocol === 'https:' && allowedHosts.includes(url.hostname);
      }`,
    cases: [
      [['/dashboard?tab=2', ['shop.example']], true],
      [['https://shop.example/orders', ['shop.example']], true],
      [['//evil.example/phish', ['shop.example']], false],
      [['/\\evil.example', ['shop.example']], false],
      [['https://shop.example.evil.example/', ['shop.example']], false],
      [['http://shop.example/', ['shop.example']], false],
      [['javascript:alert(1)', ['shop.example']], false],
      [[' /dashboard', ['shop.example']], false],
      [['dashboard', ['shop.example']], false],
    ],
    hints: ['Handle relative paths first: one leading slash, no backslashes.', 'For absolute URLs, parse with `new URL` and compare `hostname` exactly.'],
    why: 'Browsers treat `//host` and `/\\host` as links to another site, so "starts with a slash" alone is not enough. Exact hostname comparison stops look-alikes such as `shop.example.evil.example`, which a `startsWith` or `includes` check would allow. Open redirects matter because they make phishing links look trustworthy.',
    skills: ['crud-validation', 'injection-defense'],
  }),
  spotEx({
    slug: 'spot-sql-injection', title: 'The search that dumps the table',
    prompt: 'Searching for `x\' OR \'1\'=\'1` returns every user, including private accounts. Click the line that makes this possible.',
    code: code`
      function searchUsers(db, term, limit) {
        const size = Math.min(Number(limit) || 20, 100);
        const sql = "SELECT id, name FROM users WHERE is_public = 1 AND name LIKE '%" + term + "%' LIMIT ?";
        return db.prepare(sql).all(size);
      }`,
    bugLines: [3],
    hints: ['Which value is placed into the SQL text itself?'],
    explanation: 'Line 3 concatenates `term` into the SQL, so a quote in the input ends the string literal and the rest becomes SQL: `OR \'1\'=\'1\'` makes the condition always true. Bind it as a parameter instead: `... AND name LIKE ? LIMIT ?` with `.all("%" + term + "%", size)`. The limit is already parameterized correctly.',
    skills: ['debugging', 'injection-defense'],
  }),
  tested({
    slug: 'order-by', title: 'A safe ORDER BY builder',
    prompt: 'Column names cannot be bound as SQL parameters, so they need an allowlist. Export `buildOrderBy(sort, allowed)`. `sort` is a comma-separated list of `field` or `field:asc` / `field:desc` (direction case-insensitive). Return `"ORDER BY name DESC, id ASC"`-style SQL, or `""` if `sort` is empty or missing. Throw `Error("invalid sort field: <field>")` for a field not in `allowed`, and `Error("invalid sort direction: <dir>")` for any other direction.',
    fn: 'buildOrderBy', params: 'sort, allowed',
    sol: code`
      export function buildOrderBy(sort, allowed) {
        if (!sort) return '';
        const parts = sort.split(',').map((item) => {
          const [field, dir = 'asc'] = item.trim().split(':');
          if (!allowed.includes(field)) throw new Error('invalid sort field: ' + field);
          const d = dir.toLowerCase();
          if (d !== 'asc' && d !== 'desc') throw new Error('invalid sort direction: ' + dir);
          return field + ' ' + d.toUpperCase();
        });
        return 'ORDER BY ' + parts.join(', ');
      }`,
    tests: [
      ['single and multiple fields', `assert.equal(mod.buildOrderBy('name', ['name', 'id']), 'ORDER BY name ASC'); assert.equal(mod.buildOrderBy('name:DESC, id', ['name', 'id']), 'ORDER BY name DESC, id ASC');`],
      ['empty sort', `assert.equal(mod.buildOrderBy('', ['id']), ''); assert.equal(mod.buildOrderBy(undefined, ['id']), '');`],
      ['rejects unknown fields, including injection attempts', `assert.throws(() => mod.buildOrderBy('password', ['name']), { message: 'invalid sort field: password' }); assert.throws(() => mod.buildOrderBy('name; DROP TABLE users', ['name']), /invalid sort field/);`],
      ['rejects bad directions', `assert.throws(() => mod.buildOrderBy('name:sideways', ['name']), { message: 'invalid sort direction: sideways' });`],
    ],
    hints: ['Split on commas, then on `:`.', 'Check membership in `allowed` before using a field.'],
    why: 'Parameters protect values, but identifiers such as column names and directions must be part of the SQL text. An allowlist is the only safe way to put them there: the output can only contain strings you wrote yourself. It also prevents sorting by sensitive columns like `password`, which can leak data through ordering.',
    skills: ['injection-defense', 'crud-validation'],
  }),
  tested({
    slug: 'jwt', title: 'Challenge: sign and verify an HS256 JWT', difficulty: 3,
    prompt: [
      'Using `node:crypto`, export `signJwt(payload, secret)` and `verifyJwt(token, secret, nowSec)`.',
      '- A token is `base64url(header) + "." + base64url(payload) + "." + signature`, where the header is the JSON `{"alg":"HS256","typ":"JWT"}` and the signature is the base64url HMAC-SHA256 of the first two parts joined by `.`.',
      '- `verifyJwt` throws `Error("malformed token")` unless there are exactly 3 parts and the header and payload decode to JSON objects; `Error("unsupported alg")` unless the header `alg` is `HS256`; `Error("bad signature")` if the signature does not match (compare with `timingSafeEqual`); `Error("token expired")` if `exp` exists and `exp <= nowSec`; `Error("token not yet valid")` if `nbf` exists and `nbf > nowSec`. Otherwise it returns the payload object.',
    ].join('\n'),
    fn: 'verifyJwt', params: 'token, secret, nowSec',
    starter: "import { createHmac, timingSafeEqual } from 'node:crypto';\n\nexport function signJwt(payload, secret) {\n  // your code here\n}\n\nexport function verifyJwt(token, secret, nowSec) {\n  // your code here\n}\n",
    pre: `const { createHmac } = await import('node:crypto'); const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'); const sig = (data, secret) => createHmac('sha256', secret).update(data).digest('base64url'); const make = (header, payload, secret) => { const d = b64(header) + '.' + b64(payload); return d + '.' + sig(d, secret); };`,
    sol: code`
      import { createHmac, timingSafeEqual } from 'node:crypto';

      const enc = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
      const sign = (data, secret) => createHmac('sha256', secret).update(data).digest('base64url');

      export function signJwt(payload, secret) {
        const data = enc({ alg: 'HS256', typ: 'JWT' }) + '.' + enc(payload);
        return data + '.' + sign(data, secret);
      }

      function decode(part) {
        try {
          const value = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
          return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
        } catch {
          return null;
        }
      }

      export function verifyJwt(token, secret, nowSec) {
        const parts = typeof token === 'string' ? token.split('.') : [];
        if (parts.length !== 3) throw new Error('malformed token');
        const header = decode(parts[0]);
        const payload = decode(parts[1]);
        if (!header || !payload) throw new Error('malformed token');
        if (header.alg !== 'HS256') throw new Error('unsupported alg');
        const expected = Buffer.from(sign(parts[0] + '.' + parts[1], secret));
        const actual = Buffer.from(parts[2]);
        if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) throw new Error('bad signature');
        if (payload.exp !== undefined && payload.exp <= nowSec) throw new Error('token expired');
        if (payload.nbf !== undefined && payload.nbf > nowSec) throw new Error('token not yet valid');
        return payload;
      }`,
    tests: [
      ['signJwt produces a standard token', `assert.equal(typeof mod.signJwt, 'function', 'export signJwt'); const t = mod.signJwt({ sub: 'u1', exp: 2000 }, 's3cret'); assert.equal(t, make({ alg: 'HS256', typ: 'JWT' }, { sub: 'u1', exp: 2000 }, 's3cret'));`],
      ['verifies a valid token', `const t = make({ alg: 'HS256', typ: 'JWT' }, { sub: 'u1', role: 'admin', exp: 2000 }, 'k'); assert.deepStrictEqual(mod.verifyJwt(t, 'k', 1000), { sub: 'u1', role: 'admin', exp: 2000 });`],
      ['rejects a tampered payload or wrong secret', `const t = make({ alg: 'HS256', typ: 'JWT' }, { sub: 'u1', role: 'user' }, 'k'); const [h, , s] = t.split('.'); const forged = h + '.' + b64({ sub: 'u1', role: 'admin' }) + '.' + s; assert.throws(() => mod.verifyJwt(forged, 'k', 0), { message: 'bad signature' }); assert.throws(() => mod.verifyJwt(t, 'other', 0), { message: 'bad signature' }); assert.throws(() => mod.verifyJwt(t.slice(0, -2), 'k', 0), { message: 'bad signature' });`],
      ['rejects alg none and malformed tokens', `const none = b64({ alg: 'none', typ: 'JWT' }) + '.' + b64({ sub: 'u1' }) + '.'; assert.throws(() => mod.verifyJwt(none, 'k', 0), { message: 'unsupported alg' }); assert.throws(() => mod.verifyJwt('a.b', 'k', 0), { message: 'malformed token' }); assert.throws(() => mod.verifyJwt('###.###.###', 'k', 0), { message: 'malformed token' });`],
      ['checks exp and nbf', `const t = make({ alg: 'HS256', typ: 'JWT' }, { exp: 100, nbf: 50 }, 'k'); assert.throws(() => mod.verifyJwt(t, 'k', 100), { message: 'token expired' }); assert.throws(() => mod.verifyJwt(t, 'k', 49), { message: 'token not yet valid' }); assert.deepStrictEqual(mod.verifyJwt(t, 'k', 50), { exp: 100, nbf: 50 });`],
    ],
    hints: ['`createHmac("sha256", secret).update(data).digest("base64url")` gives the signature.', 'Check the header `alg` yourself before trusting anything else.', '`timingSafeEqual` throws on different lengths, so compare lengths first.'],
    why: 'The order of checks is the security: structure first, then a fixed algorithm (never the one the token asks for, which is how `alg: none` attacks work), then the signature, and only then the claims. Constant-time comparison avoids leaking how many signature bytes matched. Remember that a JWT payload is only encoded, not encrypted: anyone can read it, so never put secrets in it.',
    skills: ['tokens', 'authentication'],
  }),
  tested({
    slug: 'verify-signature', title: 'Verify a webhook signature',
    prompt: 'A payment provider sends webhooks with an `X-Signature` header: the lowercase hex HMAC-SHA256 of the raw body, keyed with a shared secret. Export `verifySignature(rawBody, signatureHex, secret)` returning `true` or `false`. Never throw: return `false` for a missing, wrongly sized, or non-hex signature. Compare with `crypto.timingSafeEqual`.',
    fn: 'verifySignature', params: 'rawBody, signatureHex, secret',
    starter: "import { createHmac, timingSafeEqual } from 'node:crypto';\n\nexport function verifySignature(rawBody, signatureHex, secret) {\n  // your code here\n}\n",
    pre: `const { createHmac } = await import('node:crypto'); const hex = (body, secret) => createHmac('sha256', secret).update(body).digest('hex');`,
    sol: code`
      import { createHmac, timingSafeEqual } from 'node:crypto';

      export function verifySignature(rawBody, signatureHex, secret) {
        if (typeof signatureHex !== 'string' || !/^[0-9a-f]{64}$/.test(signatureHex)) return false;
        const expected = createHmac('sha256', secret).update(rawBody).digest();
        const actual = Buffer.from(signatureHex, 'hex');
        return actual.length === expected.length && timingSafeEqual(actual, expected);
      }`,
    tests: [
      ['accepts a correct signature', `const body = '{"id":"evt_1","amount":500}'; assert.equal(mod.verifySignature(body, hex(body, 'whsec'), 'whsec'), true);`],
      ['rejects a modified body or wrong secret', `const body = '{"amount":500}'; const s = hex(body, 'whsec'); assert.equal(mod.verifySignature('{"amount":900}', s, 'whsec'), false); assert.equal(mod.verifySignature(body, s, 'other'), false);`],
      ['never throws on junk signatures', `const body = 'x'; for (const bad of [undefined, '', 'abc', 'zz'.repeat(32), hex(body, 'k').slice(0, 62)]) assert.equal(mod.verifySignature(body, bad, 'k'), false);`],
    ],
    hints: ['Validate the signature format before decoding it.', 'Compare buffers of equal length with `timingSafeEqual`.'],
    why: 'Verifying an HMAC proves the body came from someone holding the secret and was not modified, the same guarantee as the JWT signature check in the challenge. Validating the hex format first means junk input returns `false` instead of crashing the webhook handler. Compute the HMAC over the raw bytes you received: re-serializing parsed JSON can change whitespace and break the signature.',
    skills: ['tokens'],
    reviewOf: ref(M, 'security', 'jwt'),
  }),
  writtenEx({
    slug: 'explain-xss-csrf', title: 'Explain XSS vs CSRF', difficulty: 2,
    prompt: 'An interviewer asks: "What is the difference between XSS and CSRF, and how do you defend against each?" Write your spoken answer.',
    starter: 'XSS:\n\nCSRF:\n\nKey difference:\n',
    solution: 'XSS (cross-site scripting) is when attacker-controlled content runs as JavaScript inside my site\'s pages, for example a comment containing an img tag with an onerror handler that the page inserts with innerHTML. Because the script runs on my origin, it can do anything the user can: read the DOM, call my APIs with the user\'s cookies, steal tokens in localStorage. Defenses: escape output for the context (HTML, attribute, URL, JS), prefer textContent and frameworks that escape by default, sanitize when HTML is truly needed, add a Content Security Policy, and use HttpOnly cookies so script cannot read the session.\n\nCSRF (cross-site request forgery) is when another site makes the user\'s browser send a request to my site, and the browser automatically attaches my cookies, so the request looks authenticated. The attacker cannot read the response; they just cause a state change, such as a transfer. Defenses: SameSite=Lax or Strict cookies, CSRF tokens on state-changing requests, checking the Origin header, and never changing state on GET.\n\nKey difference: XSS runs the attacker\'s code inside my origin; CSRF abuses the browser\'s automatic credentials from outside it. If I have XSS, CSRF tokens do not help, because the injected script can read the token.',
    rubric: [
      { id: 'xss', label: 'Defines XSS as untrusted content executing as script in the site\'s own origin, with an example.' },
      { id: 'xss-defense', label: 'Gives XSS defenses: contextual output escaping or safe APIs, plus CSP or HttpOnly as defense in depth.' },
      { id: 'csrf', label: 'Defines CSRF as another site causing the browser to send an authenticated request using automatic cookies.' },
      { id: 'csrf-defense', label: 'Gives CSRF defenses: SameSite cookies, CSRF tokens, Origin checks, no state changes on GET.' },
      { id: 'contrast', label: 'States the core difference (code inside the origin vs forged requests from outside) or that XSS defeats CSRF tokens.' },
    ],
    hints: ['Where does the attacker\'s code run in each case?'],
    explanation: 'Candidates often blur the two. The crisp distinction, inside the origin versus borrowing credentials from outside, plus the observation that XSS defeats CSRF defenses, is what makes this answer stand out.',
  }),
]);

// ---------------------------------------------------------------- Lesson 2

const performance = lesson('performance', 'Performance & Caching', `
## Performance questions are measurement questions

"How would you make this faster?" is really "how would you find out why it is slow?" Strong answers start with **measuring**, then pick the right layer: the network, the server, the database, the main thread, or rendering.

### Vocabulary to have ready

- **Core Web Vitals**: **LCP** (Largest Contentful Paint, loading), **INP** (Interaction to Next Paint, responsiveness), **CLS** (Cumulative Layout Shift, visual stability).
- **Percentiles**: report p50, p95, and p99 latency, not averages. One 10-second request hides inside an average but shows up at p99.
- **Long tasks**: main-thread work over 50 ms blocks input. Split work into smaller slices so the browser can respond in between.
- **Caching layers**: browser cache, CDN, application cache (memoization, an LRU in memory, Redis), and database buffers. Every cache needs an eviction and invalidation story.

### Worked example: an LRU cache with a Map

\`\`\`js
class LRUCache {
  constructor(capacity) { this.capacity = capacity; this.map = new Map(); }
  get(key) {
    if (!this.map.has(key)) return undefined;
    const value = this.map.get(key);
    this.map.delete(key);          // move to the "most recent" end
    this.map.set(key, value);
    return value;
  }
  set(key, value) {
    this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.capacity) {
      this.map.delete(this.map.keys().next().value); // oldest = first key
    }
  }
}
\`\`\`

1. A JavaScript \`Map\` remembers insertion order, so its first key is the least recently used one.
2. \`get\` re-inserts the key to mark it recent. Both operations are O(1).
3. \`set\` deletes first so updating an existing key also refreshes its position.
4. In other languages you would build the same thing from a hash map plus a doubly linked list, and interviewers may ask for that version.

### Common mistakes

- Optimizing before measuring, or measuring only on a fast laptop.
- Using averages to judge latency.
- Caching without a size limit or expiry, which turns a cache into a memory leak.
- Checking \`if (cache.get(key))\` and treating falsy values as misses.
`, [
  flashcard({
    slug: 'card-web-vitals', title: 'Core Web Vitals',
    front: 'What do LCP, INP, and CLS measure?',
    back: '**LCP**: how long until the largest content element (often the hero image or heading) renders. **INP**: how quickly the page responds visually to user interactions. **CLS**: how much visible content unexpectedly shifts around.',
    explanation: 'Each maps to typical fixes: LCP to faster servers, preloading, and smaller images; INP to shorter main-thread tasks; CLS to reserving space for images, ads, and fonts.',
  }),
  flashcard({
    slug: 'card-percentiles', title: 'Why percentiles',
    front: 'Why report p95 or p99 latency instead of the average?',
    back: 'Averages hide the slow tail. If 1% of requests take 10 s, the average barely moves, but p99 shows it, and heavy users hit that tail often because a page makes many requests.',
    explanation: 'Service-level objectives are usually written in percentiles, such as "p95 under 300 ms".',
  }),
  quiz({
    slug: 'quiz-lcp-fix', title: 'Improving LCP',
    prompt: 'A product page\'s LCP element is a 2 MB hero image that is discovered late because JavaScript inserts it after loading. Which change most directly improves LCP?',
    options: ['Serve a properly sized, compressed image in the initial HTML, with a preload or high fetch priority', 'Add more event listeners to the page', 'Minify the CSS of the footer', 'Increase the cache lifetime of the analytics script'],
    answer: 0,
    hints: ['LCP is about when the largest element appears.'],
    explanation: 'LCP waits for the hero image, so the fix is to make it smaller (right size, modern format, compression) and discoverable early (in the HTML, preloaded or with `fetchpriority="high"`). The other changes do not touch the LCP element.',
  }),
  matchEx({
    slug: 'match-perf-techniques', title: 'Technique and problem',
    pairs: [
      ['Code splitting', 'A huge JavaScript bundle delays the first interaction'],
      ['Lazy-loading images', 'Offscreen images compete with visible content'],
      ['A CDN', 'Users far from the origin server see slow responses'],
      ['Memoization', 'The same expensive calculation repeats with the same inputs'],
      ['Virtualization', 'Thousands of DOM rows make scrolling slow'],
      ['A database index', 'A filtered query scans the whole table'],
    ],
    hints: ['Each technique removes one specific kind of waste.'],
    explanation: 'Interviewers like candidates who match a fix to a measured symptom instead of listing every technique they know. Each pair here is a symptom you would see in a profile or trace, and the targeted fix for it.',
  }),
  tested({
    slug: 'lru-cache', title: 'An LRU cache class',
    prompt: 'Export `class LRUCache` with `constructor(capacity)`, `get(key)` (returns the value and marks the key most recently used, or `undefined`), `set(key, value)` (inserts or updates and marks it most recent, evicting the least recently used entry when over capacity), `has(key)` (does **not** change recency), and a `size` getter. All operations should be O(1).',
    fn: 'LRUCache', starter: 'export class LRUCache {\n  constructor(capacity) {\n    // your code here\n  }\n}\n',
    sol: code`
      export class LRUCache {
        constructor(capacity) {
          this.capacity = capacity;
          this.map = new Map();
        }
        get(key) {
          if (!this.map.has(key)) return undefined;
          const value = this.map.get(key);
          this.map.delete(key);
          this.map.set(key, value);
          return value;
        }
        set(key, value) {
          this.map.delete(key);
          this.map.set(key, value);
          if (this.map.size > this.capacity) this.map.delete(this.map.keys().next().value);
        }
        has(key) {
          return this.map.has(key);
        }
        get size() {
          return this.map.size;
        }
      }`,
    tests: [
      ['evicts the least recently used entry', `const c = new mod.LRUCache(2); c.set('a', 1); c.set('b', 2); c.get('a'); c.set('c', 3); assert.equal(c.has('b'), false); assert.equal(c.get('a'), 1); assert.equal(c.get('c'), 3); assert.equal(c.size, 2);`],
      ['updating a key refreshes it', `const c = new mod.LRUCache(2); c.set('a', 1); c.set('b', 2); c.set('a', 10); c.set('c', 3); assert.equal(c.get('a'), 10); assert.equal(c.has('b'), false);`],
      ['has does not change recency', `const c = new mod.LRUCache(2); c.set('a', 1); c.set('b', 2); c.has('a'); c.set('c', 3); assert.equal(c.has('a'), false); assert.equal(c.has('b'), true);`],
      ['falsy values are real hits', `const c = new mod.LRUCache(1); c.set('zero', 0); assert.equal(c.get('zero'), 0); assert.equal(c.get('missing'), undefined);`],
    ],
    hints: ['A `Map` iterates keys in insertion order.', 'To mark a key as recent, delete it and set it again.', 'The least recently used key is `map.keys().next().value`.'],
    why: 'The Map\'s insertion order doubles as the recency list, so every operation is a constant number of hash operations. Keeping `has` free of side effects matters in practice: a monitoring check should not keep entries alive. This simple version is the base for the TTL challenge later in this lesson.',
    skills: ['caching'],
    reviewOf: ref(M, 'performance', 'ttl-lru'),
  }),
  parsonsEx({
    slug: 'parsons-lru-get', title: 'The get method of an LRU',
    prompt: 'Arrange the lines into the `get` method of a Map-based LRU cache.',
    lines: [
      'get(key) {',
      '  if (!this.map.has(key)) return undefined;',
      '  const value = this.map.get(key);',
      '  this.map.delete(key);',
      '  this.map.set(key, value);',
      '  return value;',
      '}',
    ],
    distractors: ['  if (!this.map.get(key)) return undefined;'],
    hints: ['You must read the value before deleting the key.'],
    explanation: 'The method checks membership with `has`, reads the value, then deletes and re-inserts the key to move it to the most-recent end. The distractor uses `get` for the check, which treats cached falsy values such as `0` or `""` as misses.',
    skills: ['caching'],
  }),
  drill({
    slug: 'latency-summary', title: 'Summarize latencies with percentiles',
    prompt: 'Export `latencySummary(samples)` for an array of request durations in ms. Return `{ p50, p95, p99, max }` using the **nearest-rank** method: sort ascending; the p-th percentile is the value at 1-based rank `Math.ceil(p / 100 * n)`. Return `null` for an empty array. Do not modify the input.',
    fn: 'latencySummary', params: 'samples',
    sol: code`
      export function latencySummary(samples) {
        if (samples.length === 0) return null;
        const sorted = [...samples].sort((a, b) => a - b);
        const at = (p) => sorted[Math.max(1, Math.ceil((p / 100) * sorted.length)) - 1];
        return { p50: at(50), p95: at(95), p99: at(99), max: sorted[sorted.length - 1] };
      }`,
    cases: [
      [[[120, 80, 95, 110, 3000]], { p50: 110, p95: 3000, p99: 3000, max: 3000 }],
      [[[5]], { p50: 5, p95: 5, p99: 5, max: 5 }],
      [[[]], null],
      [[[10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200]], { p50: 100, p95: 190, p99: 200, max: 200 }],
      [[[9, 1, 8, 2, 7, 3]], { p50: 3, p95: 9, p99: 9, max: 9 }],
    ],
    hints: ['Sort a copy numerically with `(a, b) => a - b`.', 'Convert the 1-based rank to an index by subtracting 1.'],
    why: 'The first case is the lesson: the average of those five samples is 681 ms, which describes none of them, while p50 = 110 and p95 = 3000 show a fast typical request and a terrible tail. Sorting numerically matters, since the default sort compares strings and puts 3000 before 80.',
    skills: ['observability'],
  }),
  tested({
    slug: 'memoize-ttl', title: 'Memoize with an expiry',
    prompt: 'Export `memoizeWithTtl(fn, ttlMs, now)`. Cache results keyed by `JSON.stringify(args)`. A cached entry is reused while `now() - storedAt < ttlMs`; after that, call `fn` again and store the fresh result. If `fn` throws, cache nothing and let the error propagate.',
    fn: 'memoizeWithTtl', params: 'fn, ttlMs, now',
    pre: `let t = 0; const now = () => t;`,
    sol: code`
      export function memoizeWithTtl(fn, ttlMs, now) {
        const cache = new Map();
        return (...args) => {
          const key = JSON.stringify(args);
          const hit = cache.get(key);
          if (hit && now() - hit.storedAt < ttlMs) return hit.value;
          const value = fn(...args);
          cache.set(key, { value, storedAt: now() });
          return value;
        };
      }`,
    tests: [
      ['reuses results within the TTL', `let calls = 0; const f = mod.memoizeWithTtl((x) => { calls++; return x * 2; }, 1000, now); f(2); t = 999; assert.equal(f(2), 4); assert.equal(calls, 1);`],
      ['refetches after the TTL', `let calls = 0; const f = mod.memoizeWithTtl((x) => ++calls, 1000, now); f('a'); t = 1000; assert.equal(f('a'), 2); t = 1500; assert.equal(f('a'), 2); t = 2000; assert.equal(f('a'), 3);`],
      ['keys on all arguments', `let calls = 0; const f = mod.memoizeWithTtl((a, b) => { calls++; return a + b; }, 100, now); f(1, 2); f(1, 3); f(1, 2); assert.equal(calls, 2);`],
      ['errors are not cached', `let calls = 0; const f = mod.memoizeWithTtl(() => { calls++; if (calls === 1) throw new Error('flaky'); return 'ok'; }, 100, now); assert.throws(() => f(), /flaky/); assert.equal(f(), 'ok'); assert.equal(f(), 'ok'); assert.equal(calls, 2);`],
    ],
    hints: ['Store `{ value, storedAt }` per key.', 'Only write to the cache after `fn` returns successfully.'],
    why: 'A TTL bounds how stale a cached answer can get, which is the usual trade-off for data like exchange rates or feature flags. Not caching errors matters: caching a transient failure would keep serving it for the whole TTL. Injecting `now` keeps the behavior testable without waiting for real time.',
    skills: ['memoization', 'caching'],
  }),
  drill({
    slug: 'plan-slices', title: 'Break up long tasks',
    prompt: 'To keep the main thread responsive, work is split into slices that each stay within a time budget. Export `planSlices(durations, budgetMs)`: walk the task durations in order and group consecutive task **indexes** into slices whose total duration is at most `budgetMs`. Start a new slice when adding the next task would exceed the budget. A single task longer than the budget gets a slice of its own.',
    fn: 'planSlices', params: 'durations, budgetMs',
    sol: code`
      export function planSlices(durations, budgetMs) {
        const slices = [];
        let current = [];
        let total = 0;
        durations.forEach((d, i) => {
          if (current.length > 0 && total + d > budgetMs) {
            slices.push(current);
            current = [];
            total = 0;
          }
          current.push(i);
          total += d;
        });
        if (current.length > 0) slices.push(current);
        return slices;
      }`,
    cases: [
      [[[10, 20, 15, 30, 5], 50], [[0, 1, 2], [3, 4]]],
      [[[80, 10, 10], 50], [[0], [1, 2]]],
      [[[10, 70, 10], 50], [[0], [1], [2]]],
      [[[], 50], []],
      [[[25, 25, 25, 25], 50], [[0, 1], [2, 3]]],
    ],
    hints: ['Track the running total of the current slice.', 'Only close a slice if it already has at least one task.'],
    why: 'Browsers treat main-thread work over 50 ms as a long task that delays input, which hurts INP. Splitting work into budgeted slices, and yielding between them with `setTimeout`, `scheduler.yield`, or `requestIdleCallback`, lets clicks and typing be handled in the gaps. An oversized task still runs alone, which is the signal to break that task itself apart.',
  }),
  spotEx({
    slug: 'spot-unbounded-cache', title: 'The cache that ate the server',
    prompt: 'A server memoizes user lookups. Memory grows steadily for days until the process crashes, even though only about 1,000 users are active at a time. Click the line that causes the growth.',
    code: code`
      const cache = new Map();
      async function getUser(id) {
        if (cache.has(id)) return cache.get(id);
        const user = await db.findUser(id);
        cache.set(id, user);
        return user;
      }`,
    bugLines: [5],
    hints: ['Is anything ever removed from the cache?'],
    explanation: 'Every user ever seen is stored forever, so the cache grows without bound and also serves stale data after profile changes. Replace the plain `Map` insert with a bounded LRU and an expiry (TTL), and invalidate an entry when that user is updated.',
    skills: ['debugging', 'caching'],
  }),
  tested({
    slug: 'ttl-lru', title: 'Challenge: an LRU cache with TTL and eviction events', difficulty: 3,
    prompt: [
      'Export `createCache({ capacity, ttlMs, now, onEvict = () => {} })` returning `{ get, set, delete, size }`:',
      '- `set(key, value)` stores the value with expiry `now() + ttlMs` and marks it most recently used (an update replaces the old value without calling `onEvict`). If the cache now holds more than `capacity` entries, evict the least recently used one and call `onEvict(key, value, "capacity")`.',
      '- `get(key)` returns the value and marks it most recent. If the entry has expired (`now() >= expiresAt`), remove it, call `onEvict(key, value, "expired")`, and return `undefined`.',
      '- `delete(key)` removes an entry and returns `true` if it existed (no `onEvict`).',
      '- `size()` first removes every expired entry (calling `onEvict` with `"expired"` for each), then returns the number of entries.',
    ].join('\n'),
    fn: 'createCache', params: '{ capacity, ttlMs, now, onEvict = () => {} }',
    pre: `let t = 0; const now = () => t; const log = []; const onEvict = (k, v, why) => log.push([k, v, why]);`,
    sol: code`
      export function createCache({ capacity, ttlMs, now, onEvict = () => {} }) {
        const map = new Map();
        const expire = (key, entry) => {
          map.delete(key);
          onEvict(key, entry.value, 'expired');
        };
        return {
          get(key) {
            const entry = map.get(key);
            if (!entry) return undefined;
            if (now() >= entry.expiresAt) {
              expire(key, entry);
              return undefined;
            }
            map.delete(key);
            map.set(key, entry);
            return entry.value;
          },
          set(key, value) {
            map.delete(key);
            map.set(key, { value, expiresAt: now() + ttlMs });
            if (map.size > capacity) {
              const [oldKey, oldEntry] = map.entries().next().value;
              map.delete(oldKey);
              onEvict(oldKey, oldEntry.value, 'capacity');
            }
          },
          delete(key) {
            return map.delete(key);
          },
          size() {
            const t = now();
            for (const [key, entry] of [...map]) if (t >= entry.expiresAt) expire(key, entry);
            return map.size;
          },
        };
      }`,
    tests: [
      ['capacity eviction respects recency', `const c = mod.createCache({ capacity: 2, ttlMs: 1000, now, onEvict }); c.set('a', 1); c.set('b', 2); c.get('a'); c.set('c', 3); assert.deepStrictEqual(log, [['b', 2, 'capacity']]); assert.equal(c.get('a'), 1); assert.equal(c.get('c'), 3);`],
      ['entries expire', `const c = mod.createCache({ capacity: 5, ttlMs: 100, now, onEvict }); c.set('a', 1); t = 99; assert.equal(c.get('a'), 1); t = 100; assert.equal(c.get('a'), undefined); assert.deepStrictEqual(log, [['a', 1, 'expired']]); assert.equal(c.get('a'), undefined); assert.equal(log.length, 1);`],
      ['set refreshes expiry and does not report updates', `const c = mod.createCache({ capacity: 5, ttlMs: 100, now, onEvict }); c.set('a', 1); t = 90; c.set('a', 2); t = 150; assert.equal(c.get('a'), 2); assert.deepStrictEqual(log, []);`],
      ['size prunes expired entries', `const c = mod.createCache({ capacity: 5, ttlMs: 100, now, onEvict }); c.set('a', 1); t = 50; c.set('b', 2); t = 120; assert.equal(c.size(), 1); assert.deepStrictEqual(log, [['a', 1, 'expired']]); assert.equal(c.delete('b'), true); assert.equal(c.delete('b'), false); assert.equal(c.size(), 0);`],
      ['the default onEvict is optional', `const c = mod.createCache({ capacity: 1, ttlMs: 10, now }); c.set('a', 1); c.set('b', 2); assert.equal(c.get('a'), undefined); assert.equal(c.get('b'), 2);`],
    ],
    hints: ['Store `{ value, expiresAt }` in a Map, and use delete-then-set for recency.', 'Check expiry lazily in `get`, and sweep everything in `size`.', 'The least recently used entry is `map.entries().next().value`.'],
    why: 'Real caches combine two eviction policies: capacity (LRU) bounds memory, and TTL bounds staleness. Checking expiry lazily on read avoids timers per entry, while an explicit sweep keeps counts honest. The `onEvict` hook is how production caches report hit, miss, and eviction metrics, or close resources held by an entry.',
    skills: ['caching'],
  }),
  writtenEx({
    slug: 'explain-slow-page', title: 'The page is slow: where do you start?', difficulty: 2,
    prompt: 'An interviewer asks: "Users say the dashboard is slow. Walk me through how you would find and fix the problem." Write your spoken answer covering how you measure, where you look, and how you confirm a fix.',
    starter: 'Clarify and measure:\n\nWhere I would look:\n\nFixes I would expect:\n\nConfirming:\n',
    solution: 'Clarify and measure: slow how, for whom? Initial load, a specific interaction, or everything; all users or one region or device? I would look at real-user data first (Core Web Vitals: LCP, INP, CLS, plus API latency percentiles by endpoint), then reproduce with the browser Performance panel and network tab, throttled to a mid-range phone.\n\nWhere I would look, by layer:\n- Network: large bundles or images, many sequential requests (waterfalls), missing compression or caching, no CDN.\n- Server and API: slow endpoints at p95, traced down to database queries (missing indexes, N+1) or slow downstream calls.\n- Main thread: long tasks from heavy JavaScript, expensive re-renders, layout thrashing.\n- Rendering: huge DOM lists, layout shifts from images without dimensions.\n\nFixes I would expect to match the evidence: code splitting and lazy loading, image optimization, caching headers, parallelizing requests, adding indexes or batching queries, caching hot data, memoizing or virtualizing in the UI.\n\nConfirming: compare before and after on the same measurements, watch p75/p95 in real-user monitoring after release, and add a performance budget or alert so it does not regress.',
    rubric: [
      { id: 'clarify', label: 'Clarifies what "slow" means (load vs interaction, which users or devices) before fixing anything.' },
      { id: 'measure', label: 'Measures with real tools or data: RUM or Web Vitals, Performance panel, network waterfall, API percentiles.' },
      { id: 'layers', label: 'Considers several layers: network, server or database, main-thread JavaScript, and rendering.' },
      { id: 'targeted-fixes', label: 'Proposes fixes tied to specific findings rather than a generic list.' },
      { id: 'verify', label: 'Explains how to confirm the improvement and prevent regressions (before/after metrics, budgets, alerts).' },
    ],
    hints: ['Clarify, measure, locate the layer, fix, verify.'],
    explanation: 'This is the performance question in its purest form. Interviewers listen for a disciplined loop: define the problem, measure, find the bottleneck layer, fix that, and prove it, not a recital of optimizations.',
  }),
]);

export default module_(M, 'Security & Performance', [security, performance]);
