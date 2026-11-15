// Wave 17: browser-side defenses (CSP and nonces, CORS with credentials, security headers and clickjacking)
// and server-side request forgery (SSRF) defense. Real Express exercises run through the grader's `inject`.
import { lesson, module_, codeEx, fnEx, quiz, fillEx, spotEx, code } from '../_lib.mjs';

const C = 'security-auth/browser-security';
const t = (name, body) => ({ name, code: body });
const has = (name) => `assert.equal(typeof mod.${name}, 'function', 'export a function named ${name}');\n`;
const EXPRESS = "const express = (await import('express')).default;\n";

// ---------------------------------------------------------------- Lesson 1: CSP and nonces
const csp = lesson('csp-and-nonces', 'Content Security Policy and Nonces', `
## A second wall behind escaping

Escaping (earlier in this course) stops untrusted text from becoming markup. **Content Security Policy** is the second wall: a response header that tells the browser which scripts it may run, so an injection that slips through still does nothing.

~~~text
Content-Security-Policy: script-src 'nonce-q8Zt2LmW0pXc7Rk1' 'strict-dynamic'; object-src 'none'; base-uri 'none'
~~~

A policy is a list of **directives** separated by \`;\`. Each directive is a name and a list of **sources**. \`script-src\` controls scripts; when it is missing, the browser falls back to \`default-src\`. Keywords are written in single quotes (\`'self'\`, \`'none'\`); hosts and schemes are not.

### Nonces

A **nonce** is a random value the server makes **for each response**. It goes in the header and on every inline script tag the server itself wrote:

~~~js
app.use((req, res, next) => {
  const nonce = randomBytes(16).toString('base64');       // 1. fresh per response
  res.locals.nonce = nonce;                                // 2. the template reads it
  res.set('Content-Security-Policy',
    "script-src 'nonce-" + nonce + "'; object-src 'none'"); // 3. the browser checks it
  next();
});
// template: <script nonce="<%= nonce %>">start()</script>
~~~

Line 1 makes 128 random bits. Line 2 hands them to the template, which puts \`nonce="..."\` on the scripts the server meant to send. Line 3 tells the browser to run only scripts carrying that value. An attacker who injects \`<script>steal()</script>\` cannot know this response's nonce, so the browser refuses to run it.

### Keywords that undo the protection

- \`'unsafe-inline'\` lets every inline script and \`onclick=\` attribute run. When a nonce or hash is also present, browsers ignore it (it is only there for very old browsers).
- \`'unsafe-eval'\` re-enables \`eval\` and \`new Function\`.

Start with \`Content-Security-Policy-Report-Only\` to see what would break, then enforce.

### Common mistakes

- Making the nonce once at startup: every response shares it, so an attacker can read it from any page and reuse it.
- Building the header from unchecked input: a "nonce" containing \`' 'unsafe-inline\` adds sources to your policy.
- Setting the header twice with \`res.set\`: the second call replaces the first.
- Treating CSP as a reason to stop escaping. It limits the damage; it does not fix the injection.
`, [
  quiz({
    slug: 'quiz-csp-blocks',
    prompt: "A page is served with `Content-Security-Policy: script-src 'nonce-r4nd0m'`. An XSS bug injects `<script>steal()</script>` into the HTML. What happens?",
    options: [
      'The browser refuses to run it, because it carries no matching nonce',
      'The script runs, because CSP only governs scripts loaded from other URLs',
      'The server strips the tag before sending, because of the header',
      'The script runs once, then CSP blocks it on the next page load',
    ],
    answer: 0,
    explanation: 'With a nonce source, the browser runs an inline script only when its `nonce` attribute matches the header. The injected tag has none, so it is blocked (and reported, if you configured reporting). CSP is enforced by the browser, not the server, and it applies to inline scripts as well as script URLs.',
    skills: ['injection-defense'],
  }),
  fnEx({
    slug: 'build-csp',
    title: 'Serialize a policy',
    difficulty: 2,
    fn: 'buildCsp',
    prompt:
      'Export `buildCsp(directives)`. `directives` is an object whose keys are directive names and whose values are arrays of sources. Return the header value: each directive is its name followed by its sources, separated by single spaces; directives are joined with `"; "` in the object\'s key order. A directive with an empty source list is written as its name alone (for example `upgrade-insecure-requests`). An empty object gives `""`.',
    starter: 'export function buildCsp(directives) {\n  // your code here\n}\n',
    solution: code`
      export function buildCsp(directives) {
        return Object.entries(directives)
          .map(([name, sources]) => [name, ...sources].join(' '))
          .join('; ');
      }
    `,
    cases: [
      { args: [{ 'default-src': ["'self'"], 'script-src': ["'self'", "'nonce-abc'"] }], expect: "default-src 'self'; script-src 'self' 'nonce-abc'" },
      { args: [{ 'upgrade-insecure-requests': [], 'object-src': ["'none'"] }], expect: "upgrade-insecure-requests; object-src 'none'" },
      { args: [{}], expect: '', label: 'edge: no directives' },
      { args: [{ 'img-src': ["'self'", 'https:', 'data:'] }], expect: "img-src 'self' https: data:", label: 'one directive, three sources' },
      { args: [{ 'base-uri': ["'none'"], 'frame-ancestors': ["'none'"], 'form-action': ["'self'"] }], expect: "base-uri 'none'; frame-ancestors 'none'; form-action 'self'", label: 'keeps key order' },
    ],
    hints: [
      'Object.entries gives [name, sources] pairs in key order.',
      'Join [name, ...sources] with a space: an empty source list then leaves the name alone, with no trailing space.',
    ],
    explanation: 'Putting the name in the same array as its sources means one `join(\' \')` handles both the normal case and the bare-name directive without a trailing space. Directives are then joined with `"; "`. Generating the header from data, instead of concatenating strings by hand in several places, keeps the policy reviewable in one spot.',
    reviewOf: `${C}/csp-and-nonces/inline-allowed`,
    skills: ['injection-defense'],
  }),
  fnEx({
    slug: 'strict-policy',
    title: 'A strict nonce policy',
    difficulty: 2,
    fn: 'strictPolicy',
    prompt:
      "Export `strictPolicy(nonce)` returning the header value `script-src 'nonce-<nonce>' 'strict-dynamic'; object-src 'none'; base-uri 'none'`.\n\nThe nonce is spliced into a security header, so check it first: it must be a string of at least 16 characters from `A-Z a-z 0-9 + / _ -`, optionally ending in up to two `=`. For anything else, return `null` instead of a policy.",
    starter: 'export function strictPolicy(nonce) {\n  // your code here\n}\n',
    solution: code`
      export function strictPolicy(nonce) {
        if (typeof nonce !== 'string' || !/^[A-Za-z0-9+/_-]{16,}={0,2}$/.test(nonce)) return null;
        return "script-src 'nonce-" + nonce + "' 'strict-dynamic'; object-src 'none'; base-uri 'none'";
      }
    `,
    cases: [
      { args: ['q8Zt2LmW0pXc7Rk1'], expect: "script-src 'nonce-q8Zt2LmW0pXc7Rk1' 'strict-dynamic'; object-src 'none'; base-uri 'none'" },
      { args: ['abc'], expect: null },
      { args: ["q8Zt2LmW0pXc7Rk1' 'unsafe-inline"], expect: null, label: 'quotes and spaces cannot inject sources' },
      { args: ['AAAAAAAAAAAAAAAAAAAAAA=='], expect: "script-src 'nonce-AAAAAAAAAAAAAAAAAAAAAA==' 'strict-dynamic'; object-src 'none'; base-uri 'none'", label: 'base64 padding is allowed' },
      { args: [12345678901234567], expect: null, label: 'edge: not a string' },
      { args: ['q8Zt2LmW0pXc7Rk1;'], expect: null, label: 'a semicolon would start a new directive' },
    ],
    hints: [
      'Validate before you build anything; the regex in the prompt describes the whole string, so anchor it with ^ and $.',
      "Return null on a failed test, otherwise concatenate: \"script-src 'nonce-\" + nonce + \"' 'strict-dynamic'; object-src 'none'; base-uri 'none'\".",
    ],
    explanation: "A nonce that contains a quote and a space would close the `'nonce-…'` source and add new ones, so a policy builder must reject anything outside the base64 alphabet. `'strict-dynamic'` lets a trusted (nonced) script load further scripts, which keeps bundlers working without allowlisting hosts; `object-src 'none'` and `base-uri 'none'` close two old ways around script-src.",
    skills: ['injection-defense'],
  }),
  codeEx({
    slug: 'nonce-per-response',
    title: 'A fresh nonce per response (real Express)',
    difficulty: 2,
    prompt:
      'Using the real `express`, export `makeApp(makeNonce)`. `makeNonce()` returns a new nonce string each time it is called (in production it would be `crypto.randomBytes(16).toString(\'base64\')`).\n\n' +
      '- A middleware runs for every request: it calls `makeNonce()` **once**, stores the result in `res.locals.nonce`, and sets `Content-Security-Policy` to `script-src \'nonce-<nonce>\'; object-src \'none\'; base-uri \'none\'`.\n' +
      '- `GET /` answers with `res.send(\'<script nonce="<nonce>">start()</script>\')`.\n\n' +
      'The header and the tag must carry the same nonce, and two requests must get different ones.',
    starter: "import express from 'express';\n\nexport function makeApp(makeNonce) {\n  const app = express();\n  // your code here\n  return app;\n}\n",
    solution: code`
      import express from 'express';

      export function makeApp(makeNonce) {
        const app = express();
        app.use((req, res, next) => {
          const nonce = makeNonce();
          res.locals.nonce = nonce;
          res.set('Content-Security-Policy', "script-src 'nonce-" + nonce + "'; object-src 'none'; base-uri 'none'");
          next();
        });
        app.get('/', (req, res) => {
          res.send('<script nonce="' + res.locals.nonce + '">start()</script>');
        });
        return app;
      }
    `,
    tests: [
      t('the header and the script tag carry the same nonce', has('makeApp') + "let n = 0;\nconst app = mod.makeApp(() => 'nonceAAAAAAAAAAA' + (++n));\nconst r = await inject(app, { method: 'GET', url: '/' });\nassert.equal(r.status, 200);\nassert.equal(r.headers['content-security-policy'], \"script-src 'nonce-nonceAAAAAAAAAAA1'; object-src 'none'; base-uri 'none'\");\nassert.equal(r.body, '<script nonce=\"nonceAAAAAAAAAAA1\">start()</script>');"),
      t('each request gets its own nonce', "let n = 0;\nconst app = mod.makeApp(() => 'nonceBBBBBBBBBBB' + (++n));\nconst a = await inject(app, { method: 'GET', url: '/' });\nconst b = await inject(app, { method: 'GET', url: '/' });\nassert.notEqual(a.headers['content-security-policy'], b.headers['content-security-policy'], 'two responses shared one nonce');\nassert.ok(b.body.includes('nonce=\"nonceBBBBBBBBBBB2\"'), 'the second response should use the second nonce');\nassert.equal(n, 2, 'call makeNonce once per request (and not when the app is created)');"),
      t('the policy has no unsafe-inline and closes object-src and base-uri', "const app = mod.makeApp(() => 'nonceCCCCCCCCCCCC');\nconst r = await inject(app, { method: 'GET', url: '/' });\nconst p = r.headers['content-security-policy'] || '';\nassert.ok(!p.includes('unsafe-inline'), 'no unsafe-inline');\nassert.match(p, /object-src 'none'/);\nassert.match(p, /base-uri 'none'/);\nassert.match(r.headers['content-type'] || '', /text\\/html/);"),
    ],
    hints: [
      'Anything computed inside makeApp but outside the middleware is shared by every request. The nonce must be made inside the middleware.',
      "In the middleware: const nonce = makeNonce(); res.locals.nonce = nonce; res.set('Content-Security-Policy', \"script-src 'nonce-\" + nonce + \"'; object-src 'none'; base-uri 'none'\"); next();",
    ],
    explanation: 'The middleware runs once per request, so a nonce made there is unique to the response; `res.locals` is Express\'s per-response bag that templates read. A nonce made when the app starts would be the same on every page, and an attacker could read it from one response and put it on an injected script. Note the quotes: the source is `\'nonce-…\'` in single quotes, like the other keywords.',
    skills: ['injection-defense'],
  }),
  fillEx({
    slug: 'fill-csp-header',
    title: 'Complete a strict policy',
    difficulty: 1,
    prompt: "Complete the header. Scripts may run only with this response's nonce `q8Zt2LmW0pXc7Rk1`, plugins (`<object>`, `<embed>`) are not allowed at all, and no other site may put the page in a frame.",
    template: "Content-Security-Policy: script-src ___; object-src ___; base-uri 'none'; frame-ancestors ___",
    blanks: [["'nonce-q8Zt2LmW0pXc7Rk1'"], ["'none'"], ["'none'", "'self'"]],
    hints: ['Keyword sources, including nonces, are written inside single quotes.'],
    explanation: "A nonce source is `'nonce-<value>'`, quotes included. `object-src 'none'` disables plugins entirely. `frame-ancestors 'none'` forbids every framing page; `'self'` would still allow your own pages, which also keeps other sites out, so both are accepted here.",
    skills: ['injection-defense'],
  }),
  spotEx({
    slug: 'spot-static-nonce',
    title: 'Spot the bug: the nonce that never changes',
    difficulty: 2,
    prompt: 'Security review: the CSP nonce in every response for the last week has been the same value, so an attacker could read it from any page and put it on an injected script. Which line causes it?',
    code: code`
      import { randomBytes } from 'node:crypto';

      let cached = null;

      export function csp(req, res, next) {
        const nonce = (cached ??= randomBytes(16).toString('base64'));
        res.locals.nonce = nonce;
        res.set('Content-Security-Policy', "script-src 'nonce-" + nonce + "'; object-src 'none'");
        next();
      }
    `,
    bugLines: [6],
    hints: ['How many times does `??=` call randomBytes over the life of the process?'],
    explanation: "Line 6 makes a nonce on the first request and caches it in a module variable, so every later response reuses it until the process restarts. A nonce only works if it is unpredictable per response: `const nonce = randomBytes(16).toString('base64');` with no cache.",
    skills: ['injection-defense'],
  }),
  quiz({
    slug: 'quiz-unsafe-inline',
    difficulty: 2,
    prompt: "A team ships `Content-Security-Policy: script-src 'self' 'unsafe-inline'` so that old `onclick=` attributes keep working. What does that do to the XSS protection?",
    options: [
      'Injected inline scripts and handlers run again, so XSS is not stopped',
      'Only inline event handlers run; injected script tags are still blocked',
      'Inline code runs only when it was served from the same origin as the page',
      'The browser asks the user before it runs each inline script on the page',
    ],
    answer: 0,
    explanation: "`'unsafe-inline'` allows every inline `<script>` and every event-handler attribute, which is exactly what an injection produces, so the policy no longer stops XSS (it still limits script URLs to `'self'`). The fix is to move handlers into script files with `addEventListener` and use nonces. If a nonce or hash is also listed, modern browsers ignore `'unsafe-inline'`.",
    skills: ['injection-defense'],
  }),
  fnEx({
    slug: 'inline-allowed',
    title: 'Challenge: would this inline script run?',
    difficulty: 3,
    fn: 'inlineScriptAllowed',
    prompt:
      'Export `inlineScriptAllowed(policy, nonce)`: would a browser run an inline `<script>` under the CSP header value `policy`? `nonce` is the tag\'s `nonce` attribute, or `null` when the tag has none.\n\n' +
      '1. Split `policy` on `;`, trim each part and skip empty ones. A directive\'s name is its first whitespace-separated token, lowercased; the rest are its sources. If a name appears twice, only the **first** counts.\n' +
      '2. Use `script-src`; if it is absent, use `default-src`. If both are absent, scripts are not restricted: return `true`.\n' +
      "3. Return `true` if `nonce` is a non-empty string and the sources include `'nonce-<nonce>'` exactly.\n" +
      "4. Otherwise return `true` if the sources include `'unsafe-inline'` **and** contain no nonce source (starting `'nonce-`) and no hash source (starting `'sha256-`, `'sha384-` or `'sha512-`): browsers ignore `'unsafe-inline'` when one is present.\n" +
      '5. Otherwise return `false`.',
    starter: 'export function inlineScriptAllowed(policy, nonce) {\n  // your code here\n}\n',
    solution: code`
      export function inlineScriptAllowed(policy, nonce) {
        const directives = new Map();
        for (const part of policy.split(';')) {
          const tokens = part.trim().split(/\\s+/).filter(Boolean);
          if (!tokens.length) continue;
          const name = tokens[0].toLowerCase();
          if (!directives.has(name)) directives.set(name, tokens.slice(1));
        }
        const sources = directives.get('script-src') ?? directives.get('default-src');
        if (!sources) return true;
        if (typeof nonce === 'string' && nonce && sources.includes("'nonce-" + nonce + "'")) return true;
        const hasNonceOrHash = sources.some((s) => /^'(nonce|sha256|sha384|sha512)-/.test(s));
        return sources.includes("'unsafe-inline'") && !hasNonceOrHash;
      }
    `,
    cases: [
      { args: ["script-src 'nonce-abc'", 'abc'], expect: true },
      { args: ["script-src 'nonce-abc'", 'xyz'], expect: false },
      { args: ["script-src 'self' 'unsafe-inline'", null], expect: true, label: 'unsafe-inline without nonce' },
      { args: ["script-src 'unsafe-inline' 'nonce-abc'", null], expect: false, label: 'unsafe-inline ignored next to a nonce' },
      { args: ["script-src 'sha256-xyz=' 'unsafe-inline'", null], expect: false, label: 'unsafe-inline ignored next to a hash' },
      { args: ["default-src 'self'", 'abc'], expect: false, label: 'falls back to default-src' },
      { args: ["img-src *; style-src 'self'", null], expect: true, label: 'no script restriction at all' },
      { args: ["default-src 'unsafe-inline'; script-src 'self'", null], expect: false, label: 'script-src wins over default-src' },
      { args: ["  Script-Src   'nonce-abc'  ;", 'abc'], expect: true, label: 'names are case-insensitive, spacing is loose' },
      { args: ["script-src 'nonce-abc'; script-src 'unsafe-inline'", null], expect: false, label: 'the first duplicate directive counts' },
      { args: ["script-src 'nonce-'", ''], expect: false, label: 'edge: empty nonce' },
    ],
    hints: [
      'Parse first into a Map from directive name to its sources, keeping only the first occurrence of each name.',
      "Pick sources = script-src ?? default-src. With a list in hand: exact nonce match wins; otherwise 'unsafe-inline' counts only when no source starts with 'nonce- or 'sha256-/'sha384-/'sha512-.",
      "A regex such as /^'(nonce|sha256|sha384|sha512)-/ finds the sources that switch 'unsafe-inline' off.",
    ],
    explanation: "This is the decision a browser makes for each inline script. The fallback from `script-src` to `default-src` is why a policy with only `default-src 'self'` still blocks inline code. The rule that a nonce or hash disables `'unsafe-inline'` is what lets a site ship both for compatibility: old browsers use `'unsafe-inline'`, new ones enforce the nonce. Real browsers also handle hashes of the script text, `'strict-dynamic'` and reporting, which this model leaves out.",
    skills: ['injection-defense'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2: CORS with credentials
const cors = lesson('cors-credentials', 'CORS with Credentials and Preflight', `
## What CORS is (and is not)

The **same-origin policy** stops a page on \`https://evil.test\` from reading responses from \`https://api.example.com\`. **CORS** is how the API opts out, per origin, with response headers. It controls what a **browser page may read**. It is not access control: curl, a server or a script ignores it, and requests from a disallowed origin still reach your handlers.

### Credentials need an exact origin

When the frontend calls \`fetch(url, { credentials: 'include' })\`, the browser sends cookies, and it only lets the page read the reply if the response says:

~~~text
Access-Control-Allow-Origin: https://app.example.com      (the exact origin, never *)
Access-Control-Allow-Credentials: true
Vary: Origin
~~~

\`*\` with credentials is refused by the browser on purpose: "any site may read this user's private data" is never what you meant. Reflecting whatever \`Origin\` arrives is the same mistake in disguise. Compare against an allowlist of **full origins**; \`endsWith('example.com')\` also matches \`https://evilexample.com\`. \`Vary: Origin\` stops a shared cache from serving one origin's answer to another.

### Preflight

A cross-origin request that is not "simple" is preceded by an \`OPTIONS\` **preflight**. Simple means: method GET, HEAD or POST; only safelisted headers; and a \`Content-Type\` of form data or \`text/plain\`. So a \`PUT\`, an \`Authorization\` header or a JSON body all trigger one.

~~~js
if (req.method === 'OPTIONS' && req.get('Access-Control-Request-Method')) {
  if (!allowed) return res.sendStatus(403);                   // 1. no allow headers at all
  res.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE');
  res.set('Access-Control-Allow-Headers', 'Content-Type');    // 2. what the page may send
  res.set('Access-Control-Max-Age', '600');                   // 3. cache the answer 10 min
  return res.sendStatus(204);
}
~~~

Line 1 answers an unknown origin without any allow headers, so the browser never sends the real request. Lines 2 and 3 list what an allowed origin may send and let the browser cache the preflight.

### Common mistakes

- \`Access-Control-Allow-Origin: *\` plus \`credentials: 'include'\`: the browser blocks the read.
- Echoing \`req.headers.origin\` without checking it.
- Suffix or substring origin checks.
- Believing CORS protects a state-changing endpoint. A plain form POST from another site is a simple request and still arrives with cookies: that is CSRF, and it needs CSRF defenses.
`, [
  quiz({
    slug: 'quiz-star-credentials',
    prompt: "The API answers with `Access-Control-Allow-Origin: *`, and the frontend calls `fetch(url, { credentials: 'include' })`. What happens?",
    options: [
      'The browser blocks the read: a credentialed reply needs an exact origin',
      'It works, because * matches every origin, including the frontend itself',
      'The browser sends the request without cookies and lets the page read the reply',
      'The server rejects it with 403, because * is not valid with any cookie',
    ],
    answer: 0,
    explanation: 'For a credentialed request the browser requires `Access-Control-Allow-Origin` to name the exact requesting origin and `Access-Control-Allow-Credentials: true`. A wildcard is refused so a server cannot accidentally expose every user\'s private data to every site. The request itself was still sent; CORS only decides whether the page may read the answer.',
    skills: ['http-semantics'],
  }),
  quiz({
    slug: 'quiz-preflight-trigger',
    prompt: 'Which of these makes the browser send an `OPTIONS` preflight first?',
    options: [
      'A cross-origin fetch PUT request with a JSON body',
      'A cross-origin GET for an image in an <img> tag',
      'A same-origin POST with a JSON body to /api/notes',
      'A cross-origin form POST with text/plain content',
    ],
    answer: 0,
    explanation: 'Preflight applies to cross-origin requests that are not simple. PUT is not a simple method, and `application/json` is not a simple content type, so the browser asks first with OPTIONS. Same-origin requests never preflight, and a form POST with `text/plain` is simple, which is exactly why CORS does not stop CSRF.',
    skills: ['http-semantics'],
  }),
  fnEx({
    slug: 'needs-preflight',
    title: 'Does this request need a preflight?',
    difficulty: 2,
    fn: 'needsPreflight',
    prompt:
      'Export `needsPreflight(method, headers)` for a **cross-origin** request. `headers` maps header names (any case) to values. Return `true` when the browser would send a preflight first:\n\n' +
      '- the method, uppercased, is not `GET`, `HEAD` or `POST`; or\n' +
      '- any header name, lowercased, is not one of `accept`, `accept-language`, `content-language`, `content-type`; or\n' +
      '- there is a `content-type` whose media type (the part before any `;`, trimmed and lowercased) is not `application/x-www-form-urlencoded`, `multipart/form-data` or `text/plain`.\n\n' +
      'Otherwise return `false`. (Browsers have a few more rules, such as header value lengths; leave them out.)',
    starter: 'export function needsPreflight(method, headers) {\n  // your code here\n}\n',
    solution: code`
      const SIMPLE_METHODS = ['GET', 'HEAD', 'POST'];
      const SAFE_HEADERS = ['accept', 'accept-language', 'content-language', 'content-type'];
      const SIMPLE_TYPES = ['application/x-www-form-urlencoded', 'multipart/form-data', 'text/plain'];

      export function needsPreflight(method, headers) {
        if (!SIMPLE_METHODS.includes(method.toUpperCase())) return true;
        for (const [name, value] of Object.entries(headers)) {
          const key = name.toLowerCase();
          if (!SAFE_HEADERS.includes(key)) return true;
          if (key === 'content-type' && !SIMPLE_TYPES.includes(String(value).split(';')[0].trim().toLowerCase())) return true;
        }
        return false;
      }
    `,
    cases: [
      { args: ['GET', {}], expect: false },
      { args: ['PUT', {}], expect: true },
      { args: ['POST', { 'Content-Type': 'application/json' }], expect: true, label: 'a JSON body' },
      { args: ['POST', { 'content-type': 'text/plain; charset=utf-8' }], expect: false, label: 'parameters after the media type' },
      { args: ['GET', { Authorization: 'Bearer abc' }], expect: true, label: 'a non-safelisted header' },
      { args: ['post', { Accept: 'application/json' }], expect: false, label: 'method and header names in any case' },
      { args: ['DELETE', { Accept: '*/*' }], expect: true, label: 'a non-simple method' },
      { args: ['POST', { 'Content-Type': 'Multipart/Form-Data; boundary=x' }], expect: false, label: 'media type compared case-insensitively' },
      { args: ['HEAD', { 'X-Requested-With': 'fetch' }], expect: true, label: 'a custom header' },
    ],
    hints: [
      'Three independent reasons to preflight; return true as soon as one applies.',
      "Lowercase each header name before comparing; for content-type, compare value.split(';')[0].trim().toLowerCase() with the three simple types.",
    ],
    explanation: 'A simple request is one an old HTML form could already send, so the browser sends it directly; anything else might surprise a server that predates CORS, so the browser asks permission first. Header names are case-insensitive, and the media type ignores parameters such as `charset`. This is why a JSON API almost always sees a preflight for writes.',
    skills: ['http-semantics'],
  }),
  fnEx({
    slug: 'cors-headers',
    title: 'CORS headers for a credentialed API',
    difficulty: 2,
    fn: 'corsHeaders',
    prompt:
      "Export `corsHeaders(origin, allowlist)` returning the CORS response headers (lowercase names) for an API that uses cookies.\n\n- Always include `vary: 'Origin'`.\n- When `origin` is a string that **exactly** equals an entry of `allowlist`, also include `'access-control-allow-origin': origin` and `'access-control-allow-credentials': 'true'`.\n- Never answer `*`, and never echo an origin that is not listed. `origin` may be `null` (no Origin header).",
    starter: 'export function corsHeaders(origin, allowlist) {\n  // your code here\n}\n',
    solution: code`
      export function corsHeaders(origin, allowlist) {
        const headers = { vary: 'Origin' };
        if (typeof origin === 'string' && allowlist.includes(origin)) {
          headers['access-control-allow-origin'] = origin;
          headers['access-control-allow-credentials'] = 'true';
        }
        return headers;
      }
    `,
    cases: [
      { args: ['https://app.example.com', ['https://app.example.com']], expect: { vary: 'Origin', 'access-control-allow-origin': 'https://app.example.com', 'access-control-allow-credentials': 'true' } },
      { args: ['https://evil.test', ['https://app.example.com']], expect: { vary: 'Origin' } },
      { args: [null, ['https://app.example.com']], expect: { vary: 'Origin' }, label: 'edge: no Origin header' },
      { args: ['https://app.example.com.evil.test', ['https://app.example.com']], expect: { vary: 'Origin' }, label: 'a listed origin as a prefix' },
      { args: ['http://app.example.com', ['https://app.example.com']], expect: { vary: 'Origin' }, label: 'the scheme is part of the origin' },
      { args: ['https://admin.example.com', ['https://app.example.com', 'https://admin.example.com']], expect: { vary: 'Origin', 'access-control-allow-origin': 'https://admin.example.com', 'access-control-allow-credentials': 'true' }, label: 'second allowlist entry' },
      { args: ['https://evilexample.com', ['https://example.com']], expect: { vary: 'Origin' }, label: 'a listed origin as a suffix' },
    ],
    hints: [
      'Start from { vary: \'Origin\' } and add the two allow headers only for an exact allowlist match.',
      "allowlist.includes(origin) is an exact comparison; startsWith, endsWith and includes on the origin string are not.",
    ],
    explanation: 'An origin is scheme + host + port, compared as a whole string: prefix and suffix checks let `app.example.com.evil.test` and `evilexample.com` through. `Vary: Origin` goes on every response, including refusals, so a cache never serves the allowed answer to another origin. Echoing the origin for listed entries only is how one API serves several frontends with credentials.',
    reviewOf: `${C}/cors-credentials/cors-middleware`,
    skills: ['http-semantics', 'authorization'],
  }),
  codeEx({
    slug: 'cors-middleware',
    title: 'Challenge: CORS middleware with preflight (real Express)',
    difficulty: 3,
    prompt:
      'Using the real `express`, export `makeApp(allowlist)` with one CORS middleware installed before the routes.\n\n' +
      '- Every response gets `Vary: Origin`.\n' +
      '- If the `Origin` request header exactly matches an allowlist entry, set `Access-Control-Allow-Origin` to it and `Access-Control-Allow-Credentials: true`.\n' +
      '- A **preflight** is an `OPTIONS` request with an `Access-Control-Request-Method` header. From an allowed origin, answer `204` with the headers above plus `Access-Control-Allow-Methods: GET, POST, PATCH, DELETE`, `Access-Control-Allow-Headers: Content-Type` and `Access-Control-Max-Age: 600`. From any other origin, answer `403` with no `Access-Control-*` headers. A preflight never reaches the routes.\n' +
      "- Route: `GET /me` answers `200` with `{ user: 'ada' }`.\n\n" +
      'A GET from a disallowed origin still reaches `/me` and gets `200`, just without the allow headers: CORS decides what the browser lets a page read, not who may call the server.',
    starter: "import express from 'express';\n\nexport function makeApp(allowlist) {\n  const app = express();\n  // your CORS middleware here\n  app.get('/me', (req, res) => res.json({ user: 'ada' }));\n  return app;\n}\n",
    solution: code`
      import express from 'express';

      export function makeApp(allowlist) {
        const app = express();
        app.use((req, res, next) => {
          const origin = req.get('Origin');
          const allowed = typeof origin === 'string' && allowlist.includes(origin);
          res.vary('Origin');
          const preflight = req.method === 'OPTIONS' && req.get('Access-Control-Request-Method');
          if (preflight && !allowed) return res.sendStatus(403);
          if (allowed) {
            res.set('Access-Control-Allow-Origin', origin);
            res.set('Access-Control-Allow-Credentials', 'true');
          }
          if (preflight) {
            res.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE');
            res.set('Access-Control-Allow-Headers', 'Content-Type');
            res.set('Access-Control-Max-Age', '600');
            return res.sendStatus(204);
          }
          next();
        });
        app.get('/me', (req, res) => res.json({ user: 'ada' }));
        return app;
      }
    `,
    tests: [
      t('an allowed origin may read /me with credentials', has('makeApp') + "const app = mod.makeApp(['https://app.example.com']);\nconst r = await inject(app, { method: 'GET', url: '/me', headers: { origin: 'https://app.example.com' } });\nassert.equal(r.status, 200);\nassert.deepStrictEqual(r.json, { user: 'ada' });\nassert.equal(r.headers['access-control-allow-origin'], 'https://app.example.com');\nassert.equal(r.headers['access-control-allow-credentials'], 'true');\nassert.match(r.headers.vary || '', /Origin/i);"),
      t('another origin reaches the route but gets no allow headers', "const app = mod.makeApp(['https://app.example.com']);\nfor (const origin of ['https://evil.test', 'https://app.example.com.evil.test', 'https://evilapp.example.com']) {\n  const r = await inject(app, { method: 'GET', url: '/me', headers: { origin } });\n  assert.equal(r.status, 200, origin);\n  assert.equal(r.headers['access-control-allow-origin'], undefined, 'no allow-origin for ' + origin);\n  assert.equal(r.headers['access-control-allow-credentials'], undefined, 'no allow-credentials for ' + origin);\n  assert.match(r.headers.vary || '', /Origin/i, 'Vary: Origin on every response');\n}"),
      t('a preflight from an allowed origin gets 204 and the allow lists', "const app = mod.makeApp(['https://app.example.com']);\nconst r = await inject(app, { method: 'OPTIONS', url: '/me', headers: { origin: 'https://app.example.com', 'access-control-request-method': 'PATCH', 'access-control-request-headers': 'content-type' } });\nassert.equal(r.status, 204);\nassert.equal(r.headers['access-control-allow-origin'], 'https://app.example.com');\nassert.equal(r.headers['access-control-allow-credentials'], 'true');\nassert.equal(r.headers['access-control-allow-methods'], 'GET, POST, PATCH, DELETE');\nassert.equal(r.headers['access-control-allow-headers'], 'Content-Type');\nassert.equal(r.headers['access-control-max-age'], '600');"),
      t('a preflight from another origin gets 403 and no Access-Control headers', "const app = mod.makeApp(['https://app.example.com']);\nconst r = await inject(app, { method: 'OPTIONS', url: '/me', headers: { origin: 'https://evil.test', 'access-control-request-method': 'DELETE' } });\nassert.equal(r.status, 403);\nconst ac = Object.keys(r.headers).filter((h) => h.startsWith('access-control-'));\nassert.deepStrictEqual(ac, [], 'unexpected headers: ' + ac.join(', '));"),
      t('a preflight never reaches the routes, even for an unknown path', "const app = mod.makeApp(['https://app.example.com']);\nconst r = await inject(app, { method: 'OPTIONS', url: '/no-such-route', headers: { origin: 'https://app.example.com', 'access-control-request-method': 'POST' } });\nassert.equal(r.status, 204);"),
    ],
    hints: [
      'Work out `allowed` once (exact allowlist match), set Vary, then branch: preflight from a stranger, preflight from a friend, or an ordinary request.',
      'A refused preflight must return before any Access-Control header is set. An accepted one sets the allow headers and ends with res.sendStatus(204) instead of calling next().',
      "res.vary('Origin') adds the Vary header; req.get('Origin') and req.get('Access-Control-Request-Method') read request headers in any case.",
    ],
    explanation: 'The middleware decides once whether the origin is trusted, then answers a preflight itself, because Express would otherwise route OPTIONS to its default handler (or a 404). Refusing an unknown origin with no allow headers is enough: the browser never sends the real request. Ordinary requests still run the route, which is the point most often misunderstood about CORS: it protects what a page may read, while authentication and authorization decide who may act. Packages such as `cors` implement the same rules with more options.',
    skills: ['http-semantics', 'authorization'],
  }),
  fillEx({
    slug: 'fill-cors-preflight',
    title: 'Answer a credentialed preflight',
    difficulty: 1,
    prompt: 'The frontend at `https://app.example.com` sends a preflight for a PATCH with `credentials: \'include\'`. Fill in the allow headers so the browser lets the real request through, and keep caches from mixing origins.',
    template: 'HTTP/1.1 204 No Content\nAccess-Control-Allow-Origin: ___\nAccess-Control-Allow-Credentials: ___\nAccess-Control-Allow-Methods: GET, PATCH\nVary: ___',
    blanks: [['https://app.example.com'], ['true'], ['Origin', 'origin']],
    hints: ['With credentials, the allow-origin value must be the exact requesting origin.'],
    explanation: 'A credentialed request needs the exact origin (not `*`) and `Access-Control-Allow-Credentials: true`; any other value, including `True`, is treated as absent. `Vary: Origin` tells caches that the answer depends on the Origin request header.',
    skills: ['http-semantics'],
  }),
  spotEx({
    slug: 'spot-cors-suffix',
    title: 'Spot the bug: the origin check',
    difficulty: 2,
    prompt: 'A page on `https://evilexample.com` can read signed-in users\' data from this API, with their cookies. Which line lets it?',
    code: code`
      const SITE = 'example.com';

      export function cors(req, res, next) {
        const origin = req.get('Origin');
        res.vary('Origin');
        if (origin && origin.endsWith(SITE)) {
          res.set('Access-Control-Allow-Origin', origin);
          res.set('Access-Control-Allow-Credentials', 'true');
        }
        next();
      }
    `,
    bugLines: [6],
    hints: ["Does 'https://evilexample.com' end with 'example.com'?"],
    explanation: "Line 6 checks a suffix, and `https://evilexample.com` ends with `example.com`, so the middleware echoes the attacker's origin with credentials allowed. Compare the whole origin against a list: `if (origin && ALLOWED.includes(origin))` with `ALLOWED = ['https://example.com', 'https://app.example.com']`.",
    skills: ['http-semantics'],
  }),
  quiz({
    slug: 'quiz-cors-not-authz',
    difficulty: 2,
    prompt: 'A teammate says: "Our CORS allowlist means only our frontend can call `DELETE /notes/:id`." What is wrong with that?',
    options: [
      'CORS limits what a browser page may read; curl or a server ignores it',
      'Nothing; the server rejects every request whose Origin is not in the list',
      'CORS only applies to GET, so DELETE is never covered by the allowlist',
      'It is right, but only after the browser has cached the preflight answer',
    ],
    answer: 0,
    explanation: 'CORS headers are instructions to browsers about reading responses. Any non-browser client can send DELETE with whatever Origin it likes, so the handler still needs authentication and an ownership check. Even in browsers, simple cross-site requests are sent before CORS is consulted, which is why CSRF needs its own defense.',
    skills: ['authorization'],
  }),
]);

// ---------------------------------------------------------------- Lesson 3: security headers and clickjacking
const headers = lesson('security-headers', 'Security Headers and Clickjacking', `
## Headers that cost one line each

A handful of response headers close whole classes of attack. Libraries such as \`helmet\` set them for Express; knowing what each one does lets you configure it rather than copy it.

| header | value | stops |
|---|---|---|
| \`X-Content-Type-Options\` | \`nosniff\` | the browser guessing that an upload is HTML or script |
| \`Strict-Transport-Security\` | \`max-age=31536000; includeSubDomains\` | downgrades to plain HTTP after the first HTTPS visit |
| \`Referrer-Policy\` | \`strict-origin-when-cross-origin\` | full URLs (with tokens in them) leaking to other sites |
| \`Content-Security-Policy\` | \`frame-ancestors 'none'\` | clickjacking |
| (remove) \`X-Powered-By\` | | advertising your framework and version |

### Clickjacking

An attacker's page loads your "delete account" page in an invisible iframe and puts a "Win a prize" button on top of your real button. The user clicks yours. The defense is to tell the browser who may frame you:

~~~js
function securityHeaders(req, res, next) {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Content-Security-Policy', "frame-ancestors 'none'"); // 1. modern browsers
  res.set('X-Frame-Options', 'DENY');                            // 2. older browsers
  res.removeHeader('X-Powered-By');                              // 3. Express adds it
  next();
}
~~~

Line 1 forbids every framing page (\`'self'\` would allow only your own origin, and you can list partner origins). Line 2 is the older header with the same meaning; when both are present, modern browsers obey \`frame-ancestors\` and ignore \`X-Frame-Options\`. Line 3 removes the header Express sets on every response (\`app.disable('x-powered-by')\` does the same).

HSTS is only honoured over HTTPS, and \`includeSubDomains\` commits every subdomain to HTTPS too, so roll it out with a short \`max-age\` first.

### Common mistakes

- Mounting the header middleware after the routes, so the routes' responses never get the headers.
- Setting a second \`Content-Security-Policy\` with \`res.set\`, which replaces the first policy instead of adding to it (\`res.append\` adds a second header; the browser enforces both).
- \`X-Frame-Options: ALLOW-FROM\`: no current browser supports it. Use \`frame-ancestors\` with an origin.
- Sending HSTS from a development server on plain HTTP and expecting it to do something.
`, [
  quiz({
    slug: 'quiz-clickjacking',
    prompt: 'An attacker\'s page loads your account-settings page in an invisible iframe on top of a "Win a prize" button. Which header setting stops this?',
    options: [
      "Content-Security-Policy: frame-ancestors 'none'",
      'Access-Control-Allow-Origin: https://settings.your.app',
      "Content-Security-Policy: script-src 'self'",
      'Strict-Transport-Security: max-age=31536000',
    ],
    answer: 0,
    explanation: "`frame-ancestors` says which pages may embed yours; `'none'` means no one, so the browser refuses to render it inside the attacker's iframe. CORS governs reading responses with fetch, `script-src` governs scripts, and HSTS forces HTTPS; none of them stops framing.",
    skills: ['http-semantics'],
  }),
  quiz({
    slug: 'quiz-hsts',
    prompt: 'What does `Strict-Transport-Security: max-age=31536000; includeSubDomains` tell a browser that received it over HTTPS?',
    options: [
      'Connect only over HTTPS to this host and its subdomains for a year',
      'Encrypt cookies for this host and its subdomains for a year',
      'Redirect every HTTP visitor to HTTPS on the server side for a year',
      "Trust this site's certificate for a year, even after it expires",
    ],
    answer: 0,
    explanation: 'HSTS is a promise the browser remembers: for `max-age` seconds it rewrites `http://` to `https://` before sending anything, so a network attacker cannot downgrade the connection. `includeSubDomains` extends that to every subdomain. It does nothing for certificates or cookies, and the server-side redirect is a separate thing you still need for first visits.',
    skills: ['http-semantics'],
  }),
  codeEx({
    slug: 'security-headers-mw',
    title: 'A security-headers middleware (real Express)',
    difficulty: 2,
    prompt:
      "Export `securityHeaders(options = {})` returning an Express middleware. `options.frame` is `'deny'` (the default) or `'sameorigin'`; any other value throws an `Error` when `securityHeaders` is called, so a typo fails at startup instead of leaving pages unprotected.\n\n" +
      'For every request the middleware sets:\n\n' +
      '- `X-Content-Type-Options: nosniff`\n' +
      '- `Referrer-Policy: strict-origin-when-cross-origin`\n' +
      "- `Content-Security-Policy: frame-ancestors 'none'` and `X-Frame-Options: DENY` for `'deny'`, or `frame-ancestors 'self'` and `SAMEORIGIN` for `'sameorigin'`\n\n" +
      'It removes the `X-Powered-By` header that Express adds, then calls `next()`. The tests mount it with the real `express` in front of a route.',
    starter: 'export function securityHeaders(options = {}) {\n  // validate options.frame, then return (req, res, next) => { ... }\n}\n',
    solution: code`
      const FRAME = {
        deny: ["frame-ancestors 'none'", 'DENY'],
        sameorigin: ["frame-ancestors 'self'", 'SAMEORIGIN'],
      };

      export function securityHeaders(options = {}) {
        const frame = options.frame ?? 'deny';
        if (!Object.hasOwn(FRAME, frame)) throw new Error('unknown frame option: ' + frame);
        const [csp, xfo] = FRAME[frame];
        return (req, res, next) => {
          res.set('X-Content-Type-Options', 'nosniff');
          res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
          res.set('Content-Security-Policy', csp);
          res.set('X-Frame-Options', xfo);
          res.removeHeader('X-Powered-By');
          next();
        };
      }
    `,
    tests: [
      t('default: framing denied by both headers', has('securityHeaders') + EXPRESS + "const app = express();\napp.use(mod.securityHeaders());\napp.get('/', (req, res) => res.send('ok'));\nconst r = await inject(app, { method: 'GET', url: '/' });\nassert.equal(r.body, 'ok');\nassert.equal(r.headers['x-content-type-options'], 'nosniff');\nassert.equal(r.headers['referrer-policy'], 'strict-origin-when-cross-origin');\nassert.equal(r.headers['content-security-policy'], \"frame-ancestors 'none'\");\nassert.equal(r.headers['x-frame-options'], 'DENY');"),
      t("frame: 'sameorigin' allows only the site itself", EXPRESS + "const app = express();\napp.use(mod.securityHeaders({ frame: 'sameorigin' }));\napp.get('/', (req, res) => res.send('ok'));\nconst r = await inject(app, { method: 'GET', url: '/' });\nassert.equal(r.headers['content-security-policy'], \"frame-ancestors 'self'\");\nassert.equal(r.headers['x-frame-options'], 'SAMEORIGIN');"),
      t('X-Powered-By is removed and the route still runs', EXPRESS + "const app = express();\napp.use(mod.securityHeaders());\napp.get('/x', (req, res) => res.json({ ran: true }));\nconst r = await inject(app, { method: 'GET', url: '/x' });\nassert.deepStrictEqual(r.json, { ran: true });\nassert.equal(r.headers['x-powered-by'], undefined, 'remove X-Powered-By');"),
      t('an unknown frame option throws at setup', "assert.throws(() => mod.securityHeaders({ frame: 'allow-from https://a.test' }));\nassert.throws(() => mod.securityHeaders({ frame: 'DENY ' }));\nassert.throws(() => mod.securityHeaders({ frame: 'constructor' }));"),
    ],
    hints: [
      'Do the option check in securityHeaders itself, before returning the middleware, so a bad option throws immediately.',
      "A lookup table { deny: [\"frame-ancestors 'none'\", 'DENY'], sameorigin: [\"frame-ancestors 'self'\", 'SAMEORIGIN'] } with Object.hasOwn rejects typos and prototype names alike.",
      "Inside the middleware: four res.set calls, res.removeHeader('X-Powered-By'), then next().",
    ],
    explanation: "Express sets `X-Powered-By` in its own first middleware, so removing it in a later one works (as does `app.disable('x-powered-by')`). Sending both `frame-ancestors` and `X-Frame-Options` covers modern and old browsers. Validating options when the middleware is built turns a configuration typo into a startup crash, which is far better than a silently unprotected site; `Object.hasOwn` keeps names like `constructor` from passing the check.",
    skills: ['http-semantics'],
  }),
  fnEx({
    slug: 'audit-headers',
    title: 'Audit a response',
    difficulty: 2,
    fn: 'auditHeaders',
    prompt:
      'Export `auditHeaders(headers)`. `headers` maps lowercase header names to values. Return the **sorted** array of problem ids:\n\n' +
      "- `'nosniff'`: `x-content-type-options` is not `nosniff` (compare case-insensitively);\n" +
      "- `'framing'`: `content-security-policy` has no `frame-ancestors` directive **and** `x-frame-options` is not `DENY` or `SAMEORIGIN` (case-insensitive);\n" +
      "- `'hsts'`: `strict-transport-security` is missing, or its `max-age` is below `15552000` seconds (180 days);\n" +
      "- `'powered-by'`: an `x-powered-by` header is present.",
    starter: 'export function auditHeaders(headers) {\n  // your code here\n}\n',
    solution: code`
      export function auditHeaders(headers) {
        const problems = [];
        if (String(headers['x-content-type-options'] ?? '').toLowerCase() !== 'nosniff') problems.push('nosniff');
        const csp = String(headers['content-security-policy'] ?? '');
        const hasFa = csp.split(';').some((d) => d.trim().toLowerCase().startsWith('frame-ancestors'));
        const xfo = String(headers['x-frame-options'] ?? '').trim().toUpperCase();
        if (!hasFa && xfo !== 'DENY' && xfo !== 'SAMEORIGIN') problems.push('framing');
        const m = /max-age=(\\d+)/i.exec(String(headers['strict-transport-security'] ?? ''));
        if (!m || Number(m[1]) < 15552000) problems.push('hsts');
        if (headers['x-powered-by'] !== undefined) problems.push('powered-by');
        return problems.sort();
      }
    `,
    cases: [
      { args: [{ 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'self'; frame-ancestors 'none'", 'strict-transport-security': 'max-age=31536000; includeSubDomains' }], expect: [] },
      { args: [{}], expect: ['framing', 'hsts', 'nosniff'] },
      { args: [{ 'x-powered-by': 'Express', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'strict-transport-security': 'max-age=31536000' }], expect: ['powered-by'], label: 'X-Frame-Options alone covers framing' },
      { args: [{ 'content-security-policy': "default-src 'self'", 'x-content-type-options': 'NoSniff', 'strict-transport-security': 'max-age=86400' }], expect: ['framing', 'hsts'], label: 'a CSP without frame-ancestors; short HSTS' },
      { args: [{ 'content-security-policy': "frame-ancestors 'self'", 'x-content-type-options': 'nosniff', 'strict-transport-security': 'max-age=15552000' }], expect: [], label: 'boundary: exactly 180 days' },
      { args: [{ 'x-frame-options': 'ALLOW-FROM https://a.test', 'x-content-type-options': 'nosniff', 'strict-transport-security': 'Max-Age=63072000' }], expect: ['framing'], label: 'ALLOW-FROM is not supported' },
      { args: [{ 'x-frame-options': 'sameorigin', 'x-content-type-options': 'nosniff', 'strict-transport-security': 'includeSubDomains' }], expect: ['hsts'], label: 'HSTS without max-age' },
    ],
    hints: [
      'Check the four rules independently, push an id for each failure, and sort at the end.',
      "For framing, look for a directive that starts with frame-ancestors after splitting the CSP on ';' (any CSP is not enough). For HSTS, /max-age=(\\d+)/i and a >= comparison with 15552000.",
    ],
    explanation: "A CSP header protects against framing only if it actually contains `frame-ancestors`, which is the most common false sense of safety. `X-Frame-Options` values other than DENY and SAMEORIGIN are ignored by current browsers. A short HSTS `max-age` is fine for a first rollout but leaves visitors exposed after it lapses, which is why audits flag anything under about six months.",
    reviewOf: `${C}/security-headers/can-frame`,
    skills: ['http-semantics'],
  }),
  fnEx({
    slug: 'can-frame',
    title: 'Challenge: may this page be framed?',
    difficulty: 3,
    fn: 'canFrame',
    prompt:
      'Export `canFrame(headers, parentOrigin, pageOrigin)`: would a modern browser let a page from `parentOrigin` frame a response from `pageOrigin` with these (lowercase-named) `headers`?\n\n' +
      "1. If `content-security-policy` has a `frame-ancestors` directive (split on `;`, names case-insensitive, first occurrence counts), it decides alone and `x-frame-options` is ignored. Sources: `'none'` anywhere means `false`; `'self'` allows `parentOrigin === pageOrigin`; `*` allows everyone; any other source is an origin that allows a `parentOrigin` equal to it (ignore one trailing `/` on the source).\n" +
      '2. Otherwise, `x-frame-options` (trimmed, case-insensitive): `DENY` means `false`; `SAMEORIGIN` allows `parentOrigin === pageOrigin`; any other value is ignored, which means allowed.\n' +
      '3. With neither header, framing is allowed.\n\n' +
      '(Real browsers also accept scheme sources and wildcard hosts such as `https://*.example.com`; leave those out.)',
    starter: 'export function canFrame(headers, parentOrigin, pageOrigin) {\n  // your code here\n}\n',
    solution: code`
      export function canFrame(headers, parentOrigin, pageOrigin) {
        const csp = String(headers['content-security-policy'] ?? '');
        for (const part of csp.split(';')) {
          const tokens = part.trim().split(/\\s+/).filter(Boolean);
          if (!tokens.length || tokens[0].toLowerCase() !== 'frame-ancestors') continue;
          const sources = tokens.slice(1);
          if (sources.includes("'none'")) return false;
          return sources.some((s) => s === '*' || (s === "'self'" ? parentOrigin === pageOrigin : s.replace(/\\/$/, '') === parentOrigin));
        }
        const xfo = String(headers['x-frame-options'] ?? '').trim().toUpperCase();
        if (xfo === 'DENY') return false;
        if (xfo === 'SAMEORIGIN') return parentOrigin === pageOrigin;
        return true;
      }
    `,
    cases: [
      { args: [{ 'content-security-policy': "frame-ancestors 'none'" }, 'https://app.test', 'https://app.test'], expect: false },
      { args: [{ 'content-security-policy': "frame-ancestors 'self'" }, 'https://app.test', 'https://app.test'], expect: true },
      { args: [{ 'content-security-policy': "frame-ancestors 'self'" }, 'https://evil.test', 'https://app.test'], expect: false, label: "'self' from another origin" },
      { args: [{ 'content-security-policy': "default-src 'self'; frame-ancestors https://partner.test/", 'x-frame-options': 'DENY' }, 'https://partner.test', 'https://app.test'], expect: true, label: 'frame-ancestors overrides X-Frame-Options' },
      { args: [{ 'x-frame-options': ' sameorigin ' }, 'https://evil.test', 'https://app.test'], expect: false, label: 'SAMEORIGIN, other origin' },
      { args: [{ 'x-frame-options': 'SAMEORIGIN' }, 'https://app.test', 'https://app.test'], expect: true, label: 'SAMEORIGIN, same origin' },
      { args: [{ 'x-frame-options': 'ALLOW-FROM https://partner.test' }, 'https://evil.test', 'https://app.test'], expect: true, label: 'an unsupported value is ignored' },
      { args: [{}, 'https://evil.test', 'https://app.test'], expect: true, label: 'no headers' },
      { args: [{ 'content-security-policy': 'Frame-Ancestors *', 'x-frame-options': 'DENY' },'https://evil.test', 'https://app.test'], expect: true, label: 'wildcard, name in any case' },
      { args: [{ 'content-security-policy': "script-src 'self'", 'x-frame-options': 'deny' }, 'https://app.test', 'https://app.test'], expect: false, label: 'a CSP without frame-ancestors falls through' },
      { args: [{ 'content-security-policy': "frame-ancestors https://partner.test; frame-ancestors *" }, 'https://evil.test', 'https://app.test'], expect: false, label: 'first directive counts' },
      { args: [{ 'content-security-policy': "frame-ancestors https://partner.test 'none'" }, 'https://partner.test', 'https://app.test'], expect: false, label: "'none' anywhere wins" },
    ],
    hints: [
      'Find the first frame-ancestors directive; if there is one, return from inside that branch and never look at X-Frame-Options.',
      "Inside it: 'none' → false; otherwise some source must be '*', or 'self' with equal origins, or an origin equal to parentOrigin after dropping one trailing '/'.",
      'Without the directive, uppercase and trim X-Frame-Options: DENY → false, SAMEORIGIN → same origin only, anything else → true.',
    ],
    explanation: 'The precedence rule is the important part: when `frame-ancestors` is present, browsers ignore `X-Frame-Options`, so a CSP that lists a partner allows the partner even though the legacy header says DENY. A CSP without the directive is no protection at all, which is why the function falls through to the old header. Unsupported legacy values such as `ALLOW-FROM` are ignored, leaving the page frameable: exactly the false sense of safety an audit should catch.',
    skills: ['http-semantics'],
  }),
  fillEx({
    slug: 'fill-security-headers',
    title: 'Fill in the baseline headers',
    difficulty: 1,
    prompt: 'Complete the baseline: the browser must never guess content types, only the site\'s own pages may frame it, and HTTPS-only must also cover every subdomain.',
    template: "X-Content-Type-Options: ___\nContent-Security-Policy: frame-ancestors ___\nStrict-Transport-Security: max-age=31536000; ___",
    blanks: [['nosniff'], ["'self'"], ['includeSubDomains', 'includesubdomains']],
    hints: ["Keyword sources such as self are quoted in CSP; header option names like includeSubDomains are not."],
    explanation: "`nosniff` stops MIME sniffing, `frame-ancestors 'self'` allows framing by your own origin only, and `includeSubDomains` extends HSTS to every subdomain. Quote `'self'`: unquoted, `self` would be read as a host name.",
    skills: ['http-semantics'],
  }),
  spotEx({
    slug: 'spot-csp-overwrite',
    title: 'Spot the bug: the policy that vanished',
    difficulty: 2,
    prompt: "After a refactor, injected inline scripts run again: the responses' `Content-Security-Policy` header only says `frame-ancestors 'none'`. Which line causes it?",
    code: code`
      export function headers(req, res, next) {
        res.set('X-Content-Type-Options', 'nosniff');
        res.set('Content-Security-Policy', "script-src 'nonce-" + res.locals.nonce + "'; object-src 'none'");
        res.set('X-Frame-Options', 'DENY');
        res.set('Content-Security-Policy', "frame-ancestors 'none'");
        next();
      }
    `,
    bugLines: [5],
    hints: ['What does `res.set` do when the header already has a value?'],
    explanation: "`res.set` replaces a header, so line 5 throws away the script policy set on line 3. Either merge the directives into one policy, or change line 5 to `res.append('Content-Security-Policy', \"frame-ancestors 'none'\")`: the browser enforces every CSP header it receives, so two policies both apply.",
    skills: ['injection-defense'],
  }),
  quiz({
    slug: 'quiz-xfo-vs-csp',
    difficulty: 2,
    prompt: "A response carries both `X-Frame-Options: DENY` and `Content-Security-Policy: frame-ancestors https://partner.example`. A page on `https://partner.example` frames it in a current browser. What happens?",
    options: [
      'It loads: frame-ancestors overrides X-Frame-Options in modern browsers',
      'It is blocked: DENY always wins over any other framing header in a reply',
      'It is blocked: the browser applies whichever header came first in the reply',
      'It loads only if the partner page sends its own frame-ancestors header too',
    ],
    answer: 0,
    explanation: 'The CSP specification says a `frame-ancestors` directive takes precedence, and browsers then ignore `X-Frame-Options`. Keeping `DENY` for old browsers is still reasonable, but the two should agree, or old and new browsers behave differently.',
    skills: ['http-semantics'],
  }),
]);

// ---------------------------------------------------------------- Lesson 4: SSRF defense
const ssrf = lesson('ssrf-defense', 'SSRF: Fetching URLs Safely', `
## When your server fetches a URL for a user

Link previews, webhooks, "import from URL" and image proxies all make your **server** fetch an address a user typed. **Server-side request forgery** (SSRF) is abusing that: the user supplies an address only your server can reach.

- \`http://169.254.169.254/latest/meta-data/\`: the cloud metadata service, which can hand out credentials.
- \`http://localhost:9200/\` or \`http://10.0.3.7/admin\`: internal services that trust anything on the private network.

A string blocklist ("reject localhost") fails: \`new URL('http://0x7f000001/').hostname\` is \`127.0.0.1\`, and \`2130706433\` and \`127.1\` mean the same address. Defend in layers instead:

1. **Allowlist** the scheme (\`https:\`) and the exact host names you mean to call. Reject URLs with a username or password, and odd ports.
2. **Resolve** the name and reject it if **any** address is private: \`0.0.0.0/8\`, \`10.0.0.0/8\`, \`100.64.0.0/10\`, \`127.0.0.0/8\`, \`169.254.0.0/16\`, \`172.16.0.0/12\`, \`192.168.0.0/16\`, and in IPv6 \`::1\`, \`::\`, \`fc00::/7\`, \`fe80::/10\` and IPv4-mapped \`::ffff:a.b.c.d\`.
3. **Do not follow redirects** blindly: a public URL can answer \`302 Location: http://169.254.169.254/\`.
4. Put a **timeout** on the fetch and a limit on the response size.

### Worked example: the private-range check

~~~js
function isPrivateIPv4(ip) {
  const [a, b] = ip.split('.').map(Number);         // 1. only the first two octets matter
  return a === 10 || a === 127 || a === 0 ||
    (a === 172 && b >= 16 && b <= 31) ||            // 2. /12 is 172.16 - 172.31
    (a === 192 && b === 168) || (a === 169 && b === 254) ||
    (a === 100 && b >= 64 && b <= 127);             // 3. carrier-grade NAT
}
~~~

Line 1 parses the octets as numbers, so \`'172.32.0.1'\` cannot match a \`startsWith('172.')\` shortcut. Line 2 is the range people get wrong: \`/12\` covers sixteen second octets, 16 to 31. Line 3 is shared address space that some clouds use internally.

**DNS rebinding.** If you check the lookup and then let \`fetch\` resolve the name again, an attacker who controls the DNS can answer "public" to your check and "private" to the fetch. Production code connects to the address it checked (for example through a custom \`lookup\` on an \`http.Agent\`) or sends traffic through an egress proxy that applies the same rules. The exercises inject \`lookup\` and \`fetch\`, so no network is used.

### Common mistakes

- Checking only the first resolved address.
- \`url.includes('partner.test')\` or \`endsWith\` as the host check.
- Following redirects, or checking the URL before redirects and never after.
- Showing the fetched body or error text to the user, which turns a blind SSRF into a readable one.
`, [
  quiz({
    slug: 'quiz-ssrf-target',
    prompt: 'A "preview this link" feature fetches any URL a user pastes, from your server. Why is `http://169.254.169.254/latest/meta-data/` a dangerous thing to paste?',
    options: [
      'It is the cloud metadata service, reachable only from inside your server',
      'It is a malformed address that crashes the HTTP client when it is fetched',
      "It points at the user's own router, so the fetch leaks their home network",
      'It is a public tracker address that records every server which requests it',
    ],
    answer: 0,
    explanation: '`169.254.169.254` is the link-local address where cloud providers serve instance metadata, which can include temporary credentials. It is unreachable from the internet but reachable from your server, and that asymmetry is what SSRF exploits. Your server is the one making the request, so the user\'s network is not involved.',
    skills: ['injection-defense'],
  }),
  fnEx({
    slug: 'is-private-ipv4',
    title: 'Private IPv4 ranges',
    difficulty: 2,
    fn: 'isPrivateIPv4',
    prompt:
      'Export `isPrivateIPv4(ip)` for a dotted-quad string such as `"10.1.2.3"` (you may assume it is well formed). Return `true` when it is in a range a server-side fetch must never reach: `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10` (100.64 to 100.127), `127.0.0.0/8`, `169.254.0.0/16`, `172.16.0.0/12` (172.16 to 172.31) or `192.168.0.0/16`. Otherwise return `false`.',
    starter: 'export function isPrivateIPv4(ip) {\n  // your code here\n}\n',
    solution: code`
      export function isPrivateIPv4(ip) {
        const [a, b] = ip.split('.').map(Number);
        return a === 0 || a === 10 || a === 127 ||
          (a === 100 && b >= 64 && b <= 127) ||
          (a === 169 && b === 254) ||
          (a === 172 && b >= 16 && b <= 31) ||
          (a === 192 && b === 168);
      }
    `,
    cases: [
      { args: ['10.1.2.3'], expect: true },
      { args: ['8.8.8.8'], expect: false },
      { args: ['172.16.0.1'], expect: true, label: 'start of 172.16/12' },
      { args: ['172.31.255.255'], expect: true, label: 'end of 172.16/12' },
      { args: ['172.32.0.1'], expect: false, label: 'just past 172.16/12' },
      { args: ['192.168.1.1'], expect: true, label: '192.168/16' },
      { args: ['192.169.0.1'], expect: false, label: 'just past 192.168/16' },
      { args: ['169.254.169.254'], expect: true, label: 'metadata service' },
      { args: ['127.0.0.1'], expect: true, label: 'loopback' },
      { args: ['100.64.0.1'], expect: true, label: 'start of 100.64/10' },
      { args: ['100.128.0.1'], expect: false, label: 'just past 100.64/10' },
      { args: ['0.0.0.0'], expect: true, label: '0/8' },
      { args: ['11.0.0.1'], expect: false, label: 'a public neighbour of 10/8' },
      { args: ['172.15.0.1'], expect: false, label: 'just before 172.16/12' },
    ],
    hints: [
      'Compare numbers, not string prefixes: "100.128.0.1".startsWith("10") is true.',
      'const [a, b] = ip.split(".").map(Number); then one boolean expression with a clause per range, using b >= 16 && b <= 31 for 172.16/12.',
    ],
    explanation: 'Each range is defined by its first one or two octets, so parsing them as numbers makes every check exact. String prefixes are the classic bug: `startsWith("10")` also matches 100.x and 101.x, and `startsWith("172.")` blocks public 172.32 and up while the real range is only 172.16 to 172.31. The list covers loopback, the private networks, link-local (which includes cloud metadata) and carrier-grade NAT.',
    skills: ['injection-defense'],
  }),
  fnEx({
    slug: 'is-private-address',
    title: 'Private addresses, IPv4 and IPv6',
    difficulty: 2,
    fn: 'isPrivateAddress',
    prompt:
      'Export `isPrivateAddress(address)` for an address as `dns.lookup` returns it (no brackets). Fail closed: anything that is not an IP address at all is `true`.\n\n' +
      '- IPv4: the ranges of the previous exercise (0/8, 10/8, 100.64/10, 127/8, 169.254/16, 172.16/12, 192.168/16).\n' +
      '- IPv6 (compare lowercased): `::` and `::1` are private; so is any address whose first group starts with `fc` or `fd` (`fc00::/7`) or with `fe8`, `fe9`, `fea` or `feb` (`fe80::/10`).\n' +
      '- IPv4-mapped IPv6: `::ffff:` followed by a dotted IPv4 (`::ffff:10.0.0.5`) or by two hex groups (`::ffff:7f00:1` is `127.0.0.1`) is private exactly when that IPv4 is.\n' +
      '- Every other IPv6 address is public.\n\n' +
      "You may import `isIP` from `'node:net'` (it returns 4, 6 or 0).",
    starter: "import { isIP } from 'node:net';\n\nexport function isPrivateAddress(address) {\n  // your code here\n}\n",
    solution: code`
      import { isIP } from 'node:net';

      function privateV4(ip) {
        const [a, b] = ip.split('.').map(Number);
        return a === 0 || a === 10 || a === 127 ||
          (a === 100 && b >= 64 && b <= 127) ||
          (a === 169 && b === 254) ||
          (a === 172 && b >= 16 && b <= 31) ||
          (a === 192 && b === 168);
      }

      export function isPrivateAddress(address) {
        const kind = isIP(address);
        if (kind === 4) return privateV4(address);
        if (kind !== 6) return true;
        const a = address.toLowerCase();
        if (a === '::' || a === '::1') return true;
        const dotted = /^::ffff:(\\d+\\.\\d+\\.\\d+\\.\\d+)$/.exec(a);
        if (dotted) return privateV4(dotted[1]);
        const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(a);
        if (hex) {
          const hi = parseInt(hex[1], 16);
          const lo = parseInt(hex[2], 16);
          return privateV4([hi >> 8, hi & 255, lo >> 8, lo & 255].join('.'));
        }
        return /^f[cd]/.test(a) || /^fe[89ab]/.test(a);
      }
    `,
    cases: [
      { args: ['10.0.0.5'], expect: true },
      { args: ['2606:4700::1111'], expect: false },
      { args: ['::1'], expect: true, label: 'IPv6 loopback' },
      { args: ['FD12:3456::1'], expect: true, label: 'unique local, upper case' },
      { args: ['fe80::1'], expect: true, label: 'link-local' },
      { args: ['febf::1'], expect: true, label: 'end of fe80::/10' },
      { args: ['fec0::1'], expect: false, label: 'just past fe80::/10' },
      { args: ['::ffff:169.254.169.254'], expect: true, label: 'mapped metadata address' },
      { args: ['::ffff:7f00:1'], expect: true, label: 'mapped loopback in hex' },
      { args: ['::ffff:808:808'], expect: false, label: 'mapped public address in hex' },
      { args: ['::ffff:8.8.4.4'], expect: false, label: 'mapped public dotted' },
      { args: ['localhost'], expect: true, label: 'not an IP: fail closed' },
      { args: ['93.184.216.34'], expect: false, label: 'public IPv4' },
      { args: ['::'], expect: true, label: 'unspecified' },
    ],
    hints: [
      'Branch on isIP(address): 4 → the IPv4 rules, 0 → true, 6 → the IPv6 rules on the lowercased string.',
      'For ::ffff:7f00:1, each hex group is two octets: hi >> 8 and hi & 255, then lo >> 8 and lo & 255. Rebuild the dotted string and reuse the IPv4 check.',
      'The remaining IPv6 checks are prefixes of the first group: /^f[cd]/ and /^fe[89ab]/.',
    ],
    explanation: "Attackers reach the same internal host through many spellings, so the check works on what the resolver returned and covers both families. IPv4-mapped IPv6 addresses are the classic bypass: a filter that only understands IPv4 sees `::ffff:7f00:1` as harmless IPv6, while the socket connects to 127.0.0.1. Treating anything unparseable as private keeps a surprise input from being waved through.",
    skills: ['injection-defense'],
  }),
  fnEx({
    slug: 'check-target-url',
    title: 'Allowlist a fetch target',
    difficulty: 2,
    fn: 'checkTargetUrl',
    prompt:
      "Export `checkTargetUrl(raw, allowHosts)` returning the first rule that `raw` breaks, as a string, or `'ok'`. `allowHosts` is an array of lowercase host names. Check in this order:\n\n" +
      "1. `'invalid'`: `raw` is not a string or `new URL(raw)` throws;\n" +
      "2. `'scheme'`: the protocol is not `https:`;\n" +
      "3. `'credentials'`: the URL has a username or a password;\n" +
      "4. `'port'`: the URL names a port (`url.port` is not `''`; the default port 443 normalizes to `''`);\n" +
      "5. `'host'`: the hostname, with one trailing `.` removed, is not exactly an entry of `allowHosts`.",
    starter: 'export function checkTargetUrl(raw, allowHosts) {\n  // your code here\n}\n',
    solution: code`
      export function checkTargetUrl(raw, allowHosts) {
        let url;
        try {
          if (typeof raw !== 'string') return 'invalid';
          url = new URL(raw);
        } catch {
          return 'invalid';
        }
        if (url.protocol !== 'https:') return 'scheme';
        if (url.username || url.password) return 'credentials';
        if (url.port !== '') return 'port';
        const host = url.hostname.replace(/\\.$/, '');
        if (!allowHosts.includes(host)) return 'host';
        return 'ok';
      }
    `,
    cases: [
      { args: ['https://api.partner.test/v1/items', ['api.partner.test']], expect: 'ok' },
      { args: ['http://api.partner.test/', ['api.partner.test']], expect: 'scheme' },
      { args: ['not a url', ['api.partner.test']], expect: 'invalid', label: 'unparseable' },
      { args: ['https://api.partner.test.evil.test/', ['api.partner.test']], expect: 'host', label: 'allowed name as a prefix' },
      { args: ['https://evil.test/?next=https://api.partner.test', ['api.partner.test']], expect: 'host', label: 'allowed name in the query' },
      { args: ['https://user:pw@api.partner.test/', ['api.partner.test']], expect: 'credentials', label: 'user and password' },
      { args: ['https://api.partner.test@evil.test/', ['api.partner.test']], expect: 'credentials', label: 'allowed name as the username' },
      { args: ['https://api.partner.test:8443/', ['api.partner.test']], expect: 'port', label: 'explicit port' },
      { args: ['https://API.Partner.Test./x', ['api.partner.test']], expect: 'ok', label: 'case and trailing dot' },
      { args: ['https://api.partner.test:443/', ['api.partner.test']], expect: 'ok', label: 'default port normalizes away' },
      { args: ['file:///etc/passwd', ['api.partner.test']], expect: 'scheme', label: 'file scheme' },
      { args: ['https://evilapi.partner.test/', ['api.partner.test']], expect: 'host', label: 'allowed name as a suffix' },
      { args: [42, ['api.partner.test']], expect: 'invalid', label: 'edge: not a string' },
    ],
    hints: [
      'Let new URL do the parsing; then every rule reads one property: protocol, username/password, port, hostname.',
      "Return early in the given order. For the host, compare url.hostname.replace(/\\.$/, '') with allowHosts.includes, never with includes or endsWith on the raw string.",
    ],
    explanation: "Parsing with the WHATWG `URL` class gives the same view of the URL that the HTTP client will use, which is what defeats tricks like `https://api.partner.test@evil.test/` (the allowed name is only the username). The hostname is already lowercased and its IPv4 forms normalized, so an exact comparison against the allowlist is both simple and strict. Rejecting credentials and explicit ports removes two more ways to aim the request somewhere unexpected.",
    reviewOf: `${C}/ssrf-defense/safe-fetch`,
    skills: ['crud-validation', 'injection-defense'],
  }),
  codeEx({
    slug: 'safe-fetch',
    title: 'Challenge: an SSRF-safe fetcher',
    difficulty: 3,
    prompt:
      'Export `async safeFetch(raw, { allowHosts, lookup, fetchImpl })` for a server-side link fetcher. The network is injected so the rules can be tested offline: `lookup(hostname)` resolves to an array of `{ address, family }` (like `dns.promises.lookup(host, { all: true })`), and `fetchImpl(url, init)` behaves like `fetch`.\n\n' +
      "1. Apply the `checkTargetUrl` rules from the previous exercise (https only, no credentials, no explicit port, exact allowlisted host). If one fails, throw `new Error('blocked: ' + reason)` without calling `lookup` or `fetchImpl`.\n" +
      "2. `await lookup(hostname)`. If the list is empty, or **any** address is private by the `isPrivateAddress` rules (IPv4 ranges, `::`, `::1`, `fc00::/7`, `fe80::/10`, and IPv4-mapped `::ffff:` forms), throw `new Error('blocked: private address')`.\n" +
      "3. Call `fetchImpl(url.href, { redirect: 'manual' })` exactly once.\n" +
      "4. If the response status is 300 to 399, throw `new Error('blocked: redirect')`; otherwise return the response.\n\n" +
      'Checking the lookup and then letting `fetch` resolve the name again leaves a gap (DNS rebinding); production code pins the connection to the checked address. That part is out of scope here.',
    starter: "import { isIP } from 'node:net';\n\nexport async function safeFetch(raw, { allowHosts, lookup, fetchImpl }) {\n  // your code here\n}\n",
    solution: code`
      import { isIP } from 'node:net';

      function privateV4(ip) {
        const [a, b] = ip.split('.').map(Number);
        return a === 0 || a === 10 || a === 127 ||
          (a === 100 && b >= 64 && b <= 127) ||
          (a === 169 && b === 254) ||
          (a === 172 && b >= 16 && b <= 31) ||
          (a === 192 && b === 168);
      }

      function isPrivateAddress(address) {
        const kind = isIP(address);
        if (kind === 4) return privateV4(address);
        if (kind !== 6) return true;
        const a = address.toLowerCase();
        if (a === '::' || a === '::1') return true;
        const dotted = /^::ffff:(\\d+\\.\\d+\\.\\d+\\.\\d+)$/.exec(a);
        if (dotted) return privateV4(dotted[1]);
        const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(a);
        if (hex) {
          const hi = parseInt(hex[1], 16);
          const lo = parseInt(hex[2], 16);
          return privateV4([hi >> 8, hi & 255, lo >> 8, lo & 255].join('.'));
        }
        return /^f[cd]/.test(a) || /^fe[89ab]/.test(a);
      }

      function check(raw, allowHosts) {
        let url;
        try {
          if (typeof raw !== 'string') return ['invalid'];
          url = new URL(raw);
        } catch {
          return ['invalid'];
        }
        if (url.protocol !== 'https:') return ['scheme'];
        if (url.username || url.password) return ['credentials'];
        if (url.port !== '') return ['port'];
        const host = url.hostname.replace(/\\.$/, '');
        if (!allowHosts.includes(host)) return ['host'];
        return ['ok', url, host];
      }

      export async function safeFetch(raw, { allowHosts, lookup, fetchImpl }) {
        const [verdict, url, host] = check(raw, allowHosts);
        if (verdict !== 'ok') throw new Error('blocked: ' + verdict);
        const addresses = await lookup(host);
        if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) throw new Error('blocked: private address');
        const res = await fetchImpl(url.href, { redirect: 'manual' });
        if (res.status >= 300 && res.status <= 399) throw new Error('blocked: redirect');
        return res;
      }
    `,
    tests: [
      t('fetches an allowlisted public host once, without following redirects', has('safeFetch') + "const calls = [];\nconst reply = { status: 200, ok: true };\nconst got = await mod.safeFetch('https://api.partner.test/v1/items?x=1', {\n  allowHosts: ['api.partner.test'],\n  lookup: async (h) => { calls.push(['lookup', h]); return [{ address: '93.184.216.34', family: 4 }]; },\n  fetchImpl: async (u, init) => { calls.push(['fetch', u, init && init.redirect]); return reply; },\n});\nassert.equal(got, reply, 'return the response object');\nassert.deepStrictEqual(calls, [['lookup', 'api.partner.test'], ['fetch', 'https://api.partner.test/v1/items?x=1', 'manual']]);"),
      t('a URL that breaks a rule is blocked before any lookup or fetch', "let touched = 0;\nconst deps = { allowHosts: ['api.partner.test'], lookup: async () => { touched++; return [{ address: '93.184.216.34', family: 4 }]; }, fetchImpl: async () => { touched++; return { status: 200 }; } };\nfor (const [raw, reason] of [['https://evil.test/', 'host'], ['http://api.partner.test/', 'scheme'], ['https://api.partner.test@evil.test/', 'credentials'], ['https://api.partner.test:8080/', 'port'], ['nope', 'invalid'], ['https://api.partner.test.evil.test/', 'host']]) {\n  await assert.rejects(mod.safeFetch(raw, deps), (e) => e.message === 'blocked: ' + reason, raw + ' should be blocked: ' + reason);\n}\nassert.equal(touched, 0, 'lookup and fetch must not run for a rejected URL');"),
      t('any private resolved address blocks the fetch, not just the first', "let fetched = 0;\nconst mk = (addrs) => ({ allowHosts: ['api.partner.test'], lookup: async () => addrs, fetchImpl: async () => { fetched++; return { status: 200 }; } });\nfor (const addrs of [[{ address: '93.184.216.34', family: 4 }, { address: '10.0.0.7', family: 4 }], [{ address: '169.254.169.254', family: 4 }], [{ address: '172.20.1.1', family: 4 }]]) {\n  await assert.rejects(mod.safeFetch('https://api.partner.test/', mk(addrs)), /blocked: private address/, JSON.stringify(addrs));\n}\nassert.equal(fetched, 0);"),
      t('IPv6 and IPv4-mapped private addresses are blocked too, and so is an empty answer', "let fetched = 0;\nconst mk = (addrs) => ({ allowHosts: ['api.partner.test'], lookup: async () => addrs, fetchImpl: async () => { fetched++; return { status: 200 }; } });\nfor (const address of ['::1', 'fd00::5', 'fe80::1', '::ffff:10.0.0.5', '::ffff:7f00:1']) {\n  await assert.rejects(mod.safeFetch('https://api.partner.test/', mk([{ address, family: 6 }])), /blocked: private address/, address);\n}\nawait assert.rejects(mod.safeFetch('https://api.partner.test/', mk([])), /blocked: private address/, 'empty lookup');\nassert.equal(fetched, 0);\nconst ok = await mod.safeFetch('https://api.partner.test/', mk([{ address: '2606:4700::1111', family: 6 }]));\nassert.equal(ok.status, 200, 'a public IPv6 address is fine');"),
      t('a redirect response is refused, other statuses are returned', "const mk = (status) => ({ allowHosts: ['api.partner.test'], lookup: async () => [{ address: '93.184.216.34', family: 4 }], fetchImpl: async () => ({ status, headers: { location: 'http://169.254.169.254/' } }) });\nfor (const s of [301, 302, 307, 308]) await assert.rejects(mod.safeFetch('https://api.partner.test/', mk(s)), /blocked: redirect/, String(s));\nassert.equal((await mod.safeFetch('https://api.partner.test/', mk(404))).status, 404);\nassert.equal((await mod.safeFetch('https://api.partner.test/', mk(500))).status, 500);"),
    ],
    hints: [
      'Three gates in order: the URL rules, the resolved addresses, the response status. Each gate throws before the next one runs.',
      'Use addresses.some(...) so one private address anywhere in the answer blocks the request; an empty list is blocked too.',
      "Pass { redirect: 'manual' } so fetch hands you the 3xx response instead of following it, then throw for 300 to 399.",
    ],
    explanation: "Each gate closes a different hole: the allowlist stops arbitrary hosts, the address check stops allowlisted names that resolve inward (or a compromised DNS record), and refusing redirects stops a public page from bouncing the server to the metadata service after the checks have passed. Checking every resolved address matters because a name can have several, and the client may pick any. The remaining gap, a second DNS answer at connect time, is closed in production by connecting to the checked address or by an egress proxy.",
    skills: ['injection-defense', 'crud-validation'],
  }),
  fillEx({
    slug: 'fill-private-ranges',
    title: 'Name the private ranges',
    difficulty: 1,
    prompt: 'Fill in the prefix lengths of the private IPv4 ranges a server-side fetch must refuse.',
    template: '10.0.0.0/___\n172.16.0.0/___\n192.168.0.0/___\n169.254.0.0/___   (link-local, includes 169.254.169.254)',
    blanks: [['8'], ['12'], ['16'], ['16']],
    hints: ['172.16.0.0 to 172.31.255.255 shares its first 12 bits.'],
    explanation: '`10/8` fixes the first octet, `192.168/16` and `169.254/16` fix two, and `172.16/12` fixes the first octet plus the top four bits of the second, which is why it spans 172.16 to 172.31.',
    skills: ['injection-defense'],
  }),
  spotEx({
    slug: 'spot-ssrf-redirect',
    title: 'Spot the bug: the open door after the checks',
    difficulty: 2,
    prompt: "An allowlisted partner has an open redirect. A user previews `https://partner.test/out?to=http://169.254.169.254/latest/meta-data/` and the preview shows the server's cloud credentials. Which line lets the request through?",
    code: code`
      export async function preview(raw, deps) {
        const url = new URL(raw);
        if (url.protocol !== 'https:' || !deps.allowHosts.includes(url.hostname)) throw new Error('blocked');
        const addresses = await deps.lookup(url.hostname);
        if (!addresses.length || addresses.some((a) => deps.isPrivateAddress(a.address))) throw new Error('blocked');
        const res = await deps.fetchImpl(url.href, { redirect: 'follow' });
        return res.text();
      }
    `,
    bugLines: [6],
    hints: ['Every check runs on the first URL. What happens when that URL answers 302?'],
    explanation: "Line 6 lets `fetch` follow the redirect, so the request ends up at an address that none of the earlier checks saw. Use `{ redirect: 'error' }` (reject any redirect) or `'manual'` and run every check again on the `Location` before following it.",
    skills: ['injection-defense'],
  }),
  quiz({
    slug: 'quiz-dns-rebinding',
    difficulty: 2,
    prompt: 'A fetcher checks that `api.partner.test` resolves to a public address, then calls `fetch(url)`, which resolves the name again. What can an attacker who controls that name\'s DNS do?',
    options: [
      'Answer public for the check and private for the fetch: DNS rebinding',
      'Nothing: the second lookup is cached, so it always returns the same address',
      'Make the fetch slow, but never change which address the server connects to',
      'Read the response, because DNS replies are forwarded to the client as well',
    ],
    answer: 0,
    explanation: 'Two lookups can give two answers, and a zero TTL makes the resolver ask again. The defense is to connect to the address you checked (pin it through a custom `lookup` on the HTTP agent) or to route all outbound fetches through a proxy that enforces the same rules at connect time.',
    skills: ['injection-defense'],
  }),
]);

export default module_('browser-security', 'Browser Security and SSRF', [csp, cors, headers, ssrf]);
