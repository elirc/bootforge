import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, CLOCK, sha256hex, explainBack } from './_auth.mjs';
import { pureFnEx } from '../_crud.mjs';

const M = 'sessions-cookies';

// ---------- Lesson 1: cookie headers ----------

const cookieHeaders = lesson('cookie-headers', 'Cookie headers and attributes', `
## Two headers, two directions

Cookies travel in two different headers, and they look nothing alike:

- The server sends **\`Set-Cookie\`**, one header per cookie: \`sid=abc123; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=3600\`. Everything after the first \`;\` is an **attribute** telling the browser how to store and send the cookie.
- The browser sends back **\`Cookie\`**, one header holding only \`name=value\` pairs: \`sid=abc123; theme=dark\`. Attributes are never echoed back, so the server cannot tell from a request whether a cookie was marked Secure.

HttpOnly, Secure, and SameSite each close a different theft route (script access, plain-HTTP sniffing, cross-site sending). Here you implement the header mechanics yourself, because session code is only as safe as the cookie that carries the session id. The CSRF lesson later in the course builds on SameSite.

## Attributes that matter for auth

| attribute | effect |
|---|---|
| \`HttpOnly\` | JavaScript (\`document.cookie\`) cannot read it, which limits XSS session theft |
| \`Secure\` | sent only over HTTPS |
| \`SameSite=Lax\` | not sent on cross-site subrequests (blocks most CSRF); \`None\` requires \`Secure\` |
| \`Path\` | sent only for matching paths |
| \`Max-Age\` | lifetime in seconds; \`0\` deletes the cookie; omitted means "until the browser closes" |
| \`__Host-\` prefix | browser enforces Secure, \`Path=/\`, and no \`Domain\` |

### Worked example: parsing a Cookie header

\`\`\`js
function parseCookies(header) {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const name = part.slice(0, i).trim();
    if (!(name in out)) out[name] = part.slice(i + 1).trim();
  }
  return out;
}
\`\`\`

Split on \`;\`. For each piece, split at the **first** \`=\` only, because values may contain \`=\` (base64 padding, for example). Skip pieces with no name. Keep the first occurrence of a name: browsers send the most specific path first, so the first one is usually the one you want.

### Common mistakes

- \`part.split('=')\` truncates values that contain \`=\`.
- Deleting a cookie with a different \`Path\` or \`Domain\` than it was set with. The browser treats that as a different cookie, so the old one survives.
- \`SameSite=None\` without \`Secure\`. Browsers reject the whole cookie.
- Putting unencoded spaces, commas, or semicolons in values. Encode with \`encodeURIComponent\`.
`, [
  quiz({
    slug: 'quiz-cookie-direction',
    prompt: 'The server sent `Set-Cookie: sid=abc; Path=/; HttpOnly; Secure; Max-Age=600`. What does the browser send on the next HTTPS request?',
    options: ['Cookie: sid=abc', 'Cookie: sid=abc; Path=/; HttpOnly; Secure', 'Set-Cookie: sid=abc', 'Cookie: sid=abc; Max-Age=600'],
    answer: 0,
    hints: ['Attributes are instructions for the browser, not data for the server.'],
    skills: ['authentication', 'http-semantics'],
    explanation: 'The Cookie request header carries only name=value pairs. The attributes stay inside the browser, which uses them to decide whether to send the cookie at all.',
  }),
  outputEx({
    slug: 'output-naive-split',
    title: 'The = inside a value',
    code: code`
      const header = 'sid=YWJj==; theme=dark';
      const naive = header.split('; ').map((p) => p.split('='));
      console.log(naive[0]);
      const i = 'sid=YWJj=='.indexOf('=');
      console.log('sid=YWJj=='.slice(i + 1));`,
    hints: ['`split("=")` splits at every `=`, not just the first.'],
    explanation: 'Splitting on every `=` breaks the base64 padding into empty strings, so `naive[0][1]` is just `YWJj`. Splitting at the first `=` with `indexOf` and `slice` keeps the whole value.',
    skills: ['http-semantics'],
  }),
  stepsEx({
    slug: 'worked-parse-cookie',
    title: 'Parsing a messy Cookie header',
    prompt: 'Goal: turn `" a=1;b=x%20y; ;=bad; a=2; token=e30="` into `{ a: "1", b: "x y", token: "e30=" }`.',
    tier: 'core',
    steps: [
      { text: 'Split on `;` and trim each piece: `["a=1", "b=x%20y", "", "=bad", "a=2", "token=e30="]`.',
        question: 'What should happen to `""` and `"=bad"`?', options: ['Skip both; neither has a name', 'Store them under an empty name', 'Throw an error'], answer: 0 },
      { text: 'A piece with no `=` or with `=` at index 0 has no name, so we skip it. Headers in the wild are messy, and a parser that throws turns one bad cookie into a 500 for every request.',
        question: '`a` appears twice. Which value wins?', options: ['The first, "1"', 'The last, "2"', 'Both, as an array'], answer: 0 },
      { text: 'Keep the first occurrence. Browsers order cookies with the longest matching path first, so the first one is the most specific. Now decode values: `x%20y` becomes `x y`.',
        question: 'What should happen if a value is `%E0%A4%A` (broken percent-encoding)?', options: ['Keep the raw, undecoded text as the cookie value', 'Throw a URIError so the request fails with a 400', 'Drop the whole header and treat the user as logged out'], answer: 0 },
      { text: 'Wrap `decodeURIComponent` in try/catch and fall back to the raw text. Result: `{ a: "1", b: "x y", token: "e30=" }`. Splitting at the first `=` kept the trailing `=` of `e30=`.' },
    ],
    hints: ['A parser of untrusted input should skip garbage, not crash on it.'],
    explanation: 'Each rule handles a real-world case: missing names, duplicates, encoded values, and broken encodings. Together they make a parser that never throws on attacker-controlled input.',
    skills: ['http-semantics'],
  }),
  fnEx({
    slug: 'parse-cookies',
    title: 'Parse a Cookie header',
    prompt: 'Export `parseCookies(header)` returning a plain object of name to value. Split on `;`, trim pieces, split each at the **first** `=`, skip pieces without a name, keep the **first** occurrence of a name, strip one pair of surrounding double quotes from a value, and decode with `decodeURIComponent` (keep the raw value if decoding throws). An empty or missing header gives `{}`.',
    fn: 'parseCookies',
    cases: [
      { args: ['sid=abc123; theme=dark'], expect: { sid: 'abc123', theme: 'dark' } },
      { args: [' a=1;b=x%20y; ;=bad; a=2; token=e30='], expect: { a: '1', b: 'x y', token: 'e30=' } },
      { args: ['q="hello world"; broken=%E0%A4%A'], expect: { q: 'hello world', broken: '%E0%A4%A' } },
      { args: [''], expect: {} },
      { args: ['flag'], expect: {} },
      { args: ['empty=; x=1'], expect: { empty: '', x: '1' } },
      { args: ['q=""; r="a"'], expect: { q: '', r: 'a' } },
    ],
    starter: S('parseCookies(header)'),
    solution: code`
      export function parseCookies(header) {
        const out = {};
        for (const raw of String(header ?? '').split(';')) {
          const part = raw.trim();
          const i = part.indexOf('=');
          if (i <= 0) continue;
          const name = part.slice(0, i).trim();
          if (Object.hasOwn(out, name)) continue;
          let value = part.slice(i + 1).trim();
          if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
          try { value = decodeURIComponent(value); } catch { /* keep raw */ }
          out[name] = value;
        }
        return out;
      }
    `,
    hints: ['`indexOf("=")` returns -1 for no `=` and 0 for a missing name; skip both.', 'Use `Object.hasOwn(out, name)` to keep the first occurrence.'],
    explanation: 'Splitting at the first `=` preserves base64 padding, the first-wins rule matches browser ordering, and the try/catch keeps one malformed value from crashing every request that carries it.',
    skills: ['http-semantics', 'crud-validation'],
  }),
  fnEx({
    slug: 'serialize-cookie',
    title: 'Serialize a Set-Cookie header',
    prompt:
      "Export `serializeCookie(name, value, opts = {})` returning a Set-Cookie header value. Start with `name=` + `encodeURIComponent(value)`, then add attributes in this order when present: `Max-Age=<opts.maxAge>`, `Expires=<new Date(opts.expires).toUTCString()>`, `Domain=<opts.domain>`, `Path=<opts.path>`, `HttpOnly` (if `opts.httpOnly`), `Secure` (if `opts.secure`), `SameSite=<opts.sameSite>`. Join with `'; '`.\n\nIf `name` does not match `/^[A-Za-z0-9_-]+$/`, return `null`.",
    fn: 'serializeCookie',
    cases: [
      { args: ['sid', 'abc123', { path: '/', httpOnly: true, secure: true, sameSite: 'Lax' }], expect: 'sid=abc123; Path=/; HttpOnly; Secure; SameSite=Lax' },
      { args: ['theme', 'dark mode', { maxAge: 3600 }], expect: 'theme=dark%20mode; Max-Age=3600' },
      { args: ['__Host-sid', 'x;y', { maxAge: 0, path: '/', secure: true }], expect: '__Host-sid=x%3By; Max-Age=0; Path=/; Secure' },
      { args: ['a', 'b', { expires: 0, domain: 'example.com' }], expect: 'a=b; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Domain=example.com' },
      { args: ['bad name', 'v', {}], expect: null },
      { args: ['plain', 'v'], expect: 'plain=v' },
    ],
    starter: S('serializeCookie(name, value, opts = {})'),
    solution: code`
      export function serializeCookie(name, value, opts = {}) {
        if (!/^[A-Za-z0-9_-]+$/.test(name)) return null;
        const parts = [name + '=' + encodeURIComponent(value)];
        if (opts.maxAge !== undefined) parts.push('Max-Age=' + opts.maxAge);
        if (opts.expires !== undefined) parts.push('Expires=' + new Date(opts.expires).toUTCString());
        if (opts.domain) parts.push('Domain=' + opts.domain);
        if (opts.path) parts.push('Path=' + opts.path);
        if (opts.httpOnly) parts.push('HttpOnly');
        if (opts.secure) parts.push('Secure');
        if (opts.sameSite) parts.push('SameSite=' + opts.sameSite);
        return parts.join('; ');
      }
    `,
    hints: ['Build an array of parts and join at the end.', '`maxAge: 0` and `expires: 0` are real values; test with `!== undefined`, not truthiness.'],
    explanation: 'Encoding the value keeps a stray `;` from being read as an attribute separator, which would let input inject attributes. Checking `!== undefined` matters because 0 is the most important Max-Age of all: it deletes the cookie.',
    skills: ['http-semantics'],
  }),
  fnEx({
    slug: 'clear-cookie',
    title: 'Delete a cookie properly',
    difficulty: 1,
    prompt: "Export `clearCookie(name, { path = '/', domain, secure, sameSite } = {})` returning a Set-Cookie value that deletes the cookie: `name=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`, then `Domain=` (if given), `Path=<path>`, `Secure` (if true), `SameSite=` (if given), joined with `'; '`.",
    fn: 'clearCookie',
    cases: [
      { args: ['sid'], expect: 'sid=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/' },
      { args: ['__Host-sid', { secure: true, sameSite: 'Lax' }], expect: '__Host-sid=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; Secure; SameSite=Lax' },
      { args: ['pref', { path: '/app', domain: 'example.com' }], expect: 'pref=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Domain=example.com; Path=/app' },
    ],
    starter: S("clearCookie(name, { path = '/', domain, secure, sameSite } = {})"),
    solution: code`
      export function clearCookie(name, { path = '/', domain, secure, sameSite } = {}) {
        const parts = [name + '=', 'Max-Age=0', 'Expires=Thu, 01 Jan 1970 00:00:00 GMT'];
        if (domain) parts.push('Domain=' + domain);
        parts.push('Path=' + path);
        if (secure) parts.push('Secure');
        if (sameSite) parts.push('SameSite=' + sameSite);
        return parts.join('; ');
      }
    `,
    hints: ['The Path and Domain must match the ones used when the cookie was set.'],
    explanation: 'Browsers identify a cookie by name, domain, and path together. A deletion with the wrong path creates nothing and deletes nothing, which is a common "logout does not log me out" bug. The 1970 Expires covers very old clients that ignore Max-Age.',
    skills: ['http-semantics', 'authentication'],
  }),
  parsonsEx({
    slug: 'parsons-session-cookie',
    title: 'Issue a session cookie',
    prompt: 'Arrange the lines into `sessionCookie(sid)`, which returns a hardened `__Host-` session cookie that expires after 8 hours. Attributes go in the order Max-Age, Path, then the flags.',
    lines: [
      'function sessionCookie(sid) {',
      "  const parts = ['__Host-sid=' + encodeURIComponent(sid)];",
      "  parts.push('Max-Age=' + 8 * 60 * 60);",
      "  parts.push('Path=/');",
      "  parts.push('HttpOnly', 'Secure', 'SameSite=Lax');",
      "  return parts.join('; ');",
      '}',
    ],
    distractors: ["  parts.push('Domain=example.com');"],
    hints: ['The `__Host-` prefix has three requirements. One of the lines breaks them.'],
    explanation: 'A `__Host-` cookie must be Secure, have `Path=/`, and have no Domain, so the Domain line is the distractor (the browser would reject the cookie). Max-Age is in seconds, so eight hours is 28800.',
    skills: ['authentication', 'http-semantics'],
  }),
  spotEx({
    slug: 'spot-samesite-none',
    title: 'The embedded widget loses its session',
    prompt: 'Your app is embedded in a partner site, so its session cookie must be sent cross-site. Chrome **rejects the cookie entirely**, and the console says it was blocked. Click the buggy line.',
    code: code`
      function widgetSessionCookie(sid) {
        return [
          'wsid=' + encodeURIComponent(sid),
          'Path=/',
          'HttpOnly',
          'SameSite=None',
        ].join('; ');
      }`,
    bugLines: [6],
    hints: ['One attribute has a hard requirement on another.'],
    explanation: 'Browsers reject `SameSite=None` cookies that are not also `Secure`. The fix belongs on line 6: `"SameSite=None; Secure"` (or a separate `"Secure"` entry next to it). Nothing else in the cookie is wrong.',
    skills: ['debugging', 'http-semantics'],
  }),
  fnEx({
    slug: 'validate-cookie-options',
    title: 'Lint cookie options',
    prompt:
      'Export `cookieProblems(name, opts)` returning an array of problem codes, in this order, for a cookie the server is about to set:\n\n' +
      "1. name starts with `__Host-`: `'host-needs-secure'` if not `opts.secure`; `'host-needs-root-path'` if `opts.path !== '/'`; `'host-forbids-domain'` if `opts.domain` is set;\n" +
      "2. name starts with `__Secure-` and not `opts.secure`: `'secure-prefix-needs-secure'`;\n" +
      "3. `opts.sameSite === 'None'` and not `opts.secure`: `'samesite-none-needs-secure'`;\n" +
      "4. `opts.maxAge` is defined but not a non-negative integer: `'bad-max-age'`.",
    fn: 'cookieProblems',
    cases: [
      { args: ['__Host-sid', { secure: true, path: '/', httpOnly: true }], expect: [] },
      { args: ['__Host-sid', { path: '/app', domain: 'example.com' }], expect: ['host-needs-secure', 'host-needs-root-path', 'host-forbids-domain'] },
      { args: ['__Secure-pref', { sameSite: 'None' }], expect: ['secure-prefix-needs-secure', 'samesite-none-needs-secure'] },
      { args: ['sid', { maxAge: -5 }], expect: ['bad-max-age'] },
      { args: ['sid', { maxAge: 1.5, secure: true, sameSite: 'None' }], expect: ['bad-max-age'] },
      { args: ['sid', { maxAge: 0 }], expect: [] },
    ],
    starter: S('cookieProblems(name, opts)'),
    solution: code`
      export function cookieProblems(name, opts) {
        const out = [];
        if (name.startsWith('__Host-')) {
          if (!opts.secure) out.push('host-needs-secure');
          if (opts.path !== '/') out.push('host-needs-root-path');
          if (opts.domain) out.push('host-forbids-domain');
        }
        if (name.startsWith('__Secure-') && !opts.secure) out.push('secure-prefix-needs-secure');
        if (opts.sameSite === 'None' && !opts.secure) out.push('samesite-none-needs-secure');
        if (opts.maxAge !== undefined && !(Number.isInteger(opts.maxAge) && opts.maxAge >= 0)) out.push('bad-max-age');
        return out;
      }
    `,
    hints: ['Check each rule independently and push in the listed order.', '`Number.isInteger(1.5)` is false.'],
    explanation: 'These are the rules browsers enforce silently: a cookie that breaks them is simply dropped, which shows up as "login works locally but not in production." Checking them on the server turns a silent failure into a clear error.',
    skills: ['http-semantics', 'crud-validation'],
  }),
  fnEx({
    slug: 'path-matches',
    title: 'Does the cookie path match?',
    prompt: 'Export `pathMatches(cookiePath, requestPath)` implementing the RFC 6265 path-match rule: true if the paths are equal, or if `cookiePath` is a prefix of `requestPath` **and** either `cookiePath` ends with `/` or the next character of `requestPath` after the prefix is `/`.',
    fn: 'pathMatches',
    cases: [
      { args: ['/', '/anything'], expect: true },
      { args: ['/app', '/app'], expect: true },
      { args: ['/app', '/app/settings'], expect: true },
      { args: ['/app', '/application'], expect: false },
      { args: ['/app/', '/app/x'], expect: true },
      { args: ['/app/', '/app'], expect: false },
      { args: ['/admin', '/'], expect: false },
    ],
    starter: S('pathMatches(cookiePath, requestPath)'),
    solution: code`
      export function pathMatches(cookiePath, requestPath) {
        if (cookiePath === requestPath) return true;
        if (!requestPath.startsWith(cookiePath)) return false;
        return cookiePath.endsWith('/') || requestPath[cookiePath.length] === '/';
      }
    `,
    hints: ['A plain `startsWith` would match `/app` against `/application`.'],
    explanation: 'Path matching works on whole segments, not raw prefixes, so `/app` does not leak into `/application`. Path is a scoping convenience, not a security boundary: any page on the same origin can still reach the cookie by other means.',
    skills: ['http-semantics'],
  }),
  matchEx({
    slug: 'match-attributes',
    title: 'Cookie attributes',
    prompt: 'Match each attribute with what it does.',
    pairs: [
      ['`HttpOnly`', 'Hidden from document.cookie'],
      ['`Secure`', 'Only sent over HTTPS'],
      ['`SameSite=Strict`', 'Never sent on cross-site requests'],
      ['`Max-Age=0`', 'Deletes the cookie now'],
      ['`__Host-` prefix', 'Forces Secure, Path=/ and no Domain'],
      ['No Max-Age or Expires', 'Lives until the browser session ends'],
    ],
    hints: ['Start with the two attributes that concern lifetime.'],
    explanation: 'HttpOnly and Secure restrict who sees the cookie, SameSite restricts when it is sent, the prefix makes the browser enforce safe settings, and Max-Age (or its absence) controls lifetime.',
    skills: ['http-semantics', 'authentication'],
  }),
  codeEx({
    slug: 'cookie-jar',
    title: 'Challenge: a browser cookie jar (simulated)',
    difficulty: 3,
    prompt:
      'Simulate how a browser stores and sends cookies for **one host**. Export `createCookieJar()` returning:\n\n' +
      '- `receive(setCookie, { now, secure })`: parse a Set-Cookie value. The first `name=value` is the cookie; attributes are case-insensitive: `Max-Age=<seconds>`, `Path=<path>` (default `/`), `Secure`, `HttpOnly`. Ignore a cookie with `Secure` if `secure` is false. A cookie is identified by name + path; a new one replaces the old. `Max-Age` of 0 or less deletes it. With a positive Max-Age it expires at `now + seconds * 1000`; without one it never expires here.\n' +
      '- `header({ path, now, secure })`: the Cookie request header, `name=value` pairs joined by `"; "`. Include only cookies that path-match (RFC 6265 rule), have not expired (`now < expiresAt`), and are not Secure when `secure` is false. Order by longer cookie path first, then by the time the cookie was first stored. Return `""` if none.\n' +
      '- `script({ path, now, secure })`: what `document.cookie` would show: like `header`, but without HttpOnly cookies.',
    starter: S('createCookieJar()'),
    solution: code`
      function pathMatches(cookiePath, requestPath) {
        if (cookiePath === requestPath) return true;
        if (!requestPath.startsWith(cookiePath)) return false;
        return cookiePath.endsWith('/') || requestPath[cookiePath.length] === '/';
      }

      export function createCookieJar() {
        const cookies = new Map();
        let seq = 0;
        function visible({ path, now, secure }, includeHttpOnly) {
          return [...cookies.values()]
            .filter((c) => pathMatches(c.path, path))
            .filter((c) => c.expiresAt === null || now < c.expiresAt)
            .filter((c) => secure || !c.secure)
            .filter((c) => includeHttpOnly || !c.httpOnly)
            .sort((a, b) => b.path.length - a.path.length || a.seq - b.seq)
            .map((c) => c.name + '=' + c.value)
            .join('; ');
        }
        return {
          receive(setCookie, { now, secure }) {
            const [first, ...attrs] = setCookie.split(';').map((s) => s.trim());
            const eq = first.indexOf('=');
            if (eq <= 0) return;
            const c = { name: first.slice(0, eq), value: first.slice(eq + 1), path: '/', secure: false, httpOnly: false, maxAge: null };
            for (const attr of attrs) {
              const [k, ...rest] = attr.split('=');
              const key = k.trim().toLowerCase();
              const val = rest.join('=').trim();
              if (key === 'max-age') c.maxAge = Number(val);
              else if (key === 'path' && val.startsWith('/')) c.path = val;
              else if (key === 'secure') c.secure = true;
              else if (key === 'httponly') c.httpOnly = true;
            }
            if (c.secure && !secure) return;
            const id = c.name + '|' + c.path;
            if (c.maxAge !== null && c.maxAge <= 0) { cookies.delete(id); return; }
            const old = cookies.get(id);
            cookies.set(id, { name: c.name, value: c.value, path: c.path, secure: c.secure, httpOnly: c.httpOnly,
              expiresAt: c.maxAge === null ? null : now + c.maxAge * 1000, seq: old ? old.seq : seq++ });
          },
          header(req) { return visible(req, true); },
          script(req) { return visible(req, false); },
        };
      }
    `,
    tests: [
      t('stores, sends, and replaces cookies', `${has('createCookieJar')}
        const jar = mod.createCookieJar();
        jar.receive('sid=one; Path=/; HttpOnly; Secure', { now: 0, secure: true });
        jar.receive('theme=dark', { now: 0, secure: true });
        assert.equal(jar.header({ path: '/', now: 1, secure: true }), 'sid=one; theme=dark');
        jar.receive('sid=two; path=/; httponly; secure', { now: 5, secure: true });
        assert.equal(jar.header({ path: '/x', now: 6, secure: true }), 'sid=two; theme=dark', 'replacement keeps its original position');
        assert.equal(jar.script({ path: '/', now: 6, secure: true }), 'theme=dark', 'HttpOnly hidden from scripts');`),
      t('Secure cookies need HTTPS both ways', `${has('createCookieJar')}
        const jar = mod.createCookieJar();
        jar.receive('a=1; Secure', { now: 0, secure: false });
        assert.equal(jar.header({ path: '/', now: 0, secure: true }), '', 'Secure cookie set over http is ignored');
        jar.receive('b=2; Secure', { now: 0, secure: true });
        jar.receive('c=3', { now: 0, secure: false });
        assert.equal(jar.header({ path: '/', now: 0, secure: false }), 'c=3');
        assert.equal(jar.header({ path: '/', now: 0, secure: true }), 'b=2; c=3');`),
      t('Max-Age expiry and deletion', `${has('createCookieJar')}
        const jar = mod.createCookieJar();
        jar.receive('s=1; Max-Age=10', { now: 1000, secure: true });
        assert.equal(jar.header({ path: '/', now: 10999, secure: true }), 's=1');
        assert.equal(jar.header({ path: '/', now: 11000, secure: true }), '');
        const jar2 = mod.createCookieJar();
        jar2.receive('k=v', { now: 0, secure: true });
        jar2.receive('k=; Max-Age=0', { now: 1, secure: true });
        assert.equal(jar2.header({ path: '/', now: 2, secure: true }), '');
        jar2.receive('short=1; Max-Age=1', { now: 0, secure: true });
        assert.equal(jar2.header({ path: '/', now: 500, secure: true }), 'short=1', 'Max-Age=1 lives for one second');
        jar2.receive('=noname; Path=/', { now: 0, secure: true });
        assert.equal(jar2.header({ path: '/', now: 500, secure: true }), 'short=1', 'a cookie without a name is ignored');`),
      t('path matching and ordering', `${has('createCookieJar')}
        const jar = mod.createCookieJar();
        jar.receive('a=root', { now: 0, secure: true });
        jar.receive('a=app; Path=/app', { now: 0, secure: true });
        jar.receive('b=deep; Path=/app/admin', { now: 0, secure: true });
        assert.equal(jar.header({ path: '/app/admin/users', now: 0, secure: true }), 'b=deep; a=app; a=root');
        assert.equal(jar.header({ path: '/application', now: 0, secure: true }), 'a=root');
        jar.receive('a=; Max-Age=0; Path=/app', { now: 1, secure: true });
        assert.equal(jar.header({ path: '/app', now: 1, secure: true }), 'a=root', 'only the /app cookie was deleted');`),
    ],
    hints: ['Key the store by `name + "|" + path`, and remember when each cookie was first stored.', 'Build `header` and `script` from one filter-sort-map helper with an `includeHttpOnly` flag.'],
    explanation: 'This jar reproduces the rules that cause most real cookie bugs: Secure cookies ignored over HTTP, deletions that must match the path, and two same-named cookies with different paths both being sent. Knowing what the browser actually does lets you debug "logout did not log me out" in minutes.',
    skills: ['http-semantics', 'closures'],
  }),
  fnEx({
    slug: 'cookies-for-request',
    title: 'Which stored cookies go out?',
    reviewOf: ref(M, 'cookie-headers', 'cookie-jar'),
    prompt:
      'A browser has stored cookie records `{ name, value, path, secure, httpOnly, expiresAt }` (`expiresAt` is ms or `null`). Export `cookiesFor(cookies, req)` where `req` is `{ path, secure, now, fromScript }`. Return the string a request (or `document.cookie` when `fromScript` is true) would see: cookies that path-match (RFC 6265), are unexpired (`now < expiresAt`), are not Secure on an insecure request, and are not HttpOnly when `fromScript`. Order by longer path first, then by array order. Join `name=value` with `"; "`.',
    fn: 'cookiesFor',
    cases: (() => {
      const jar = [
        { name: 'sid', value: 's1', path: '/', secure: true, httpOnly: true, expiresAt: null },
        { name: 'theme', value: 'dark', path: '/', secure: false, httpOnly: false, expiresAt: 5000 },
        { name: 'cart', value: '3', path: '/shop', secure: false, httpOnly: false, expiresAt: null },
      ];
      return [
        { args: [jar, { path: '/shop/item', secure: true, now: 0, fromScript: false }], expect: 'cart=3; sid=s1; theme=dark' },
        { args: [jar, { path: '/shop/item', secure: true, now: 0, fromScript: true }], expect: 'cart=3; theme=dark' },
        { args: [jar, { path: '/', secure: false, now: 0, fromScript: false }], expect: 'theme=dark' },
        { args: [jar, { path: '/shopping', secure: true, now: 6000, fromScript: false }], expect: 'sid=s1' },
        { args: [jar, { path: '/', secure: true, now: 5000, fromScript: false }], expect: 'sid=s1' },
        { args: [[], { path: '/', secure: true, now: 0, fromScript: false }], expect: '' },
      ];
    })(),
    starter: S('cookiesFor(cookies, req)'),
    solution: code`
      const matches = (cp, rp) => cp === rp || (rp.startsWith(cp) && (cp.endsWith('/') || rp[cp.length] === '/'));

      export function cookiesFor(cookies, req) {
        return cookies
          .map((c, i) => ({ c, i }))
          .filter(({ c }) => matches(c.path, req.path))
          .filter(({ c }) => c.expiresAt === null || req.now < c.expiresAt)
          .filter(({ c }) => req.secure || !c.secure)
          .filter(({ c }) => !(req.fromScript && c.httpOnly))
          .sort((a, b) => b.c.path.length - a.c.path.length || a.i - b.i)
          .map(({ c }) => c.name + '=' + c.value)
          .join('; ');
      }
    `,
    hints: ['Keep each cookie\'s original index so the sort can fall back to array order.'],
    explanation: 'Four independent filters decide visibility, and a two-key sort decides order. The `fromScript` case shows exactly what HttpOnly buys you: an XSS payload reading `document.cookie` never sees the session id.',
    skills: ['http-semantics', 'data-transformation'],
  }),
  explainBack({
    slug: 'explain-session-cookie-flags',
    title: 'Explain it: the hardened session cookie',
    prompt: 'explain what `HttpOnly`, `Secure` and `SameSite=Lax` each protect on a session cookie, and why a logout cookie must repeat the original `Path`.',
    points: [
      ['three-routes', 'Names a different threat per flag: script reads (HttpOnly), plain-HTTP sniffing (Secure), cross-site sending (SameSite).'],
      ['path-identity', 'A cookie is identified by name, domain and path, so a deletion with another Path deletes nothing.'],
    ],
    answer: 'HttpOnly hides the cookie from document.cookie, so an XSS payload cannot read the session id; Secure keeps it off plain HTTP; SameSite=Lax stops the browser from attaching it to cross-site form posts. The browser keys cookies by name, domain and path, so a logout with another Path leaves the old one alive.',
    explanation: 'Each attribute closes one route; together they are the baseline for any session cookie. Mismatched deletion cookies are the most common "logout does not log me out" bug.',
    skills: ['authentication', 'http-semantics'],
  }),
]);

// ---------- Lesson 2: server-side sessions ----------

const sessionStore = lesson('session-store', 'Server-side sessions done right', `
## Beyond a Map of ids

A server-side session is a record keyed by a random id that the cookie carries: create it at login, look it up on every request, destroy it at logout. A production session store needs four properties.

1. **Unguessable ids.** At least 128 bits from \`randomBytes\`, encoded as base64url.
2. **Hashed at rest.** Store \`sha256(sid)\` as the key, not the sid itself. If the sessions table leaks (a backup, a log, a SQL injection), the attacker gets hashes they cannot present as cookies. SHA-256 is fine here, unlike for passwords, because a 128-bit random id cannot be brute-forced.
3. **Two timeouts.** An **idle timeout** (say 30 minutes since the last request) ends abandoned sessions. An **absolute timeout** (say 12 hours since login) ends every session eventually, even one an attacker keeps alive.
4. **Rotation.** Issue a new id at login and whenever privileges change, so an id planted before login (session fixation) is worthless afterwards.

Updating \`lastSeenAt\` on every request means a database write per request. Most stores **throttle the touch**: only write if the last update is older than a minute.

### Worked example: a lookup with both timeouts

\`\`\`js
function lookup(sessions, sid, now, { idleMs, absoluteMs }) {
  const key = sha256(sid);
  const s = sessions.get(key);
  if (!s) return null;
  if (now - s.createdAt >= absoluteMs || now - s.lastSeenAt >= idleMs) {
    sessions.delete(key);
    return null;
  }
  s.lastSeenAt = now;
  return s;
}
\`\`\`

Hash first, so the raw id never touches storage. Check the absolute limit against \`createdAt\`, which never changes, and the idle limit against \`lastSeenAt\`, which every request refreshes. Expired sessions are deleted on sight, and a live one gets its \`lastSeenAt\` bumped.

### Common mistakes

- Looking up by the raw sid after storing by hash, or the reverse.
- Resetting \`createdAt\` on rotation, which quietly turns the absolute timeout into another idle timeout.
- Rotating without invalidating the old id.
- Forgetting to revoke other sessions when a password changes.
`, [
  flashcard({
    slug: 'card-hash-session-id',
    front: 'Why store `sha256(sessionId)` instead of the session id itself?',
    back: 'A leaked sessions table then contains only hashes, which cannot be sent as cookies. A fast hash is enough because the id is 128+ random bits and cannot be brute-forced.',
    explanation: 'This is the same idea as password hashing, but cheaper. The input is high-entropy, so no slow KDF is needed.',
    skills: ['authentication', 'tokens'],
  }),
  quiz({
    slug: 'quiz-idle-vs-absolute',
    prompt: 'An attacker steals a session cookie and sends a request every 5 minutes to keep it alive. Which control eventually kills the session?',
    options: ['The absolute timeout, measured from createdAt, which never moves', 'The idle timeout, measured from the last request (lastSeenAt)', 'The HttpOnly flag on the session cookie', 'Rotating the session id on every single request'],
    answer: 0,
    hints: ['Which timestamp does the attacker keep refreshing?'],
    skills: ['authentication'],
    explanation: 'Constant activity keeps refreshing lastSeenAt, so the idle timeout never fires. createdAt never moves, so the absolute timeout ends the session no matter how active it is.',
  }),
  stepsEx({
    slug: 'worked-session-lookup',
    title: 'Tracing a session through time',
    prompt: 'Policy: idle 30 min, absolute 8 h. A session was created at 09:00. Predict its state at each request.',
    tier: 'core',
    steps: [
      { text: 'Requests arrive at 09:10, 09:35, and 10:00. Each one is within 30 minutes of the previous, so each lookup succeeds and sets `lastSeenAt` to the request time.',
        question: 'The next request comes at 10:45. What happens?', options: ['Rejected: 45 minutes idle exceeds 30', 'Accepted: under 8 hours since creation', 'Accepted and createdAt resets'], answer: 0 },
      { text: 'Idle time is measured from `lastSeenAt` (10:00), so 10:45 is 45 minutes idle. The session is deleted and the user logs in again at 10:46, getting a **new** session created at 10:46.',
        question: 'The user stays busy (a request every 10 min) all day. When does that session end?', options: ['18:46: eight hours after the new 10:46 login', 'Never, as long as requests keep arriving', '17:00, eight hours after the first login at 09:00'], answer: 0 },
      { text: 'The absolute timeout counts from `createdAt` = 10:46, so at 18:46 the session ends even though the user was active a moment ago. That inconvenience is the price of bounding a stolen cookie\'s lifetime.',
        question: 'At 14:00 the user changes their role to admin, and the session id is rotated. What should the new session\'s createdAt be?', options: ['10:46, kept from the old session', '14:00, because a new id means a new session', 'Unset until the next request touches it'], answer: 0 },
      { text: 'Rotation changes the **id**, not the session\'s age. Keeping `createdAt` means rotation cannot be used to extend a session past its absolute limit.' },
    ],
    hints: ['Each timeout has its own reference timestamp.'],
    explanation: 'Idle timeouts follow activity; absolute timeouts follow login time. Rotation replaces the identifier while preserving age, so the absolute bound still holds.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'session-key',
    title: 'Hash a session id for storage',
    difficulty: 1,
    prompt: 'Export `sessionKey(sid)` returning the SHA-256 hex digest of the session id string. This is the value used as the storage key.',
    fn: 'sessionKey',
    cases: [
      { args: ['p2V9mE0qkR4aT7wXyZ1bCg'], expect: sha256hex('p2V9mE0qkR4aT7wXyZ1bCg') },
      { args: ['another-session-id'], expect: sha256hex('another-session-id') },
    ],
    starter: S('sessionKey(sid)', "import { createHash } from 'node:crypto';"),
    solution: code`
      import { createHash } from 'node:crypto';

      export function sessionKey(sid) {
        return createHash('sha256').update(sid).digest('hex');
      }
    `,
    hints: ['`createHash("sha256").update(x).digest("hex")`.'],
    explanation: 'One fast hash turns a bearer secret into a lookup key that is useless if leaked. Every read and write must go through the same function.',
    skills: ['tokens'],
  }),
  fnEx({
    slug: 'new-session-id',
    title: 'Encode random bytes as a session id',
    difficulty: 1,
    prompt: 'Export `toSessionId(randomHex)` that decodes hex bytes and returns them as **base64url** (no padding). If fewer than 16 bytes are supplied, return `null`; 128 bits is the minimum. (Real code passes `randomBytes(32).toString("hex")` or uses the bytes directly.)',
    fn: 'toSessionId',
    cases: [
      { args: ['00112233445566778899aabbccddeeff'], expect: Buffer.from('00112233445566778899aabbccddeeff', 'hex').toString('base64url') },
      { args: ['fb'.repeat(32)], expect: Buffer.from('fb'.repeat(32), 'hex').toString('base64url') },
      { args: ['00112233445566778899aabbccddee'], expect: null },
    ],
    starter: S('toSessionId(randomHex)'),
    solution: code`
      export function toSessionId(randomHex) {
        const bytes = Buffer.from(randomHex, 'hex');
        if (bytes.length < 16) return null;
        return bytes.toString('base64url');
      }
    `,
    hints: ['`Buffer#toString("base64url")` uses `-` and `_` and drops padding.'],
    explanation: 'base64url output is safe in cookies and URLs without escaping. The second case (0xfb bytes) produces `-` and `_` characters that plain base64 would write as `+` and `/`.',
    skills: ['tokens'],
  }),
  fnEx({
    slug: 'session-status',
    title: 'Classify a session',
    prompt: "Export `sessionStatus(session, now, { idleMs, absoluteMs })` returning `'missing'` (session is null), `'revoked'` (`session.revoked` is true), `'absolute-expired'` (`now - createdAt >= absoluteMs`), `'idle-expired'` (`now - lastSeenAt >= idleMs`), or `'active'`, checking in that order.",
    fn: 'sessionStatus',
    cases: [
      { args: [{ createdAt: 0, lastSeenAt: 100, revoked: false }, 200, { idleMs: 1000, absoluteMs: 5000 }], expect: 'active' },
      { args: [{ createdAt: 0, lastSeenAt: 100, revoked: false }, 1100, { idleMs: 1000, absoluteMs: 5000 }], expect: 'idle-expired' },
      { args: [{ createdAt: 0, lastSeenAt: 4900, revoked: false }, 5000, { idleMs: 1000, absoluteMs: 5000 }], expect: 'absolute-expired' },
      { args: [{ createdAt: 0, lastSeenAt: 0, revoked: true }, 1, { idleMs: 1000, absoluteMs: 5000 }], expect: 'revoked' },
      { args: [null, 1, { idleMs: 1000, absoluteMs: 5000 }], expect: 'missing' },
      { args: [{ createdAt: 0, lastSeenAt: 0, revoked: false }, 9999, { idleMs: 1000, absoluteMs: 5000 }], expect: 'absolute-expired' },
      { args: [{ createdAt: 0, lastSeenAt: 0, revoked: true }, 9999, { idleMs: 1000, absoluteMs: 5000 }], expect: 'revoked' },
    ],
    starter: S('sessionStatus(session, now, { idleMs, absoluteMs })'),
    solution: code`
      export function sessionStatus(session, now, { idleMs, absoluteMs }) {
        if (!session) return 'missing';
        if (session.revoked) return 'revoked';
        if (now - session.createdAt >= absoluteMs) return 'absolute-expired';
        if (now - session.lastSeenAt >= idleMs) return 'idle-expired';
        return 'active';
      }
    `,
    hints: ['Order matters when a session fails several checks at once (see the last case).'],
    explanation: 'A precise status is useful for logs and metrics, even though the user only ever sees "please log in again." Checking the absolute limit before the idle one gives the more fundamental reason when both apply.',
    skills: ['authentication'],
  }),
  codeEx({
    slug: 'session-store-impl',
    title: 'A hashed session store with two timeouts',
    prompt:
      'Export `createSessionStore({ clock, newId, idleMs, absoluteMs })`. `newId()` returns a fresh random id; `clock.now()` returns ms. Store records in a `Map` keyed by **sha256 hex of the id**. Return:\n\n' +
      '- `create(userId)`: store `{ userId, createdAt, lastSeenAt }` (both now) and return the raw id.\n' +
      '- `get(sid)`: return `{ userId, createdAt, lastSeenAt }` (a copy, with `lastSeenAt` updated to now) or `null`. Expired sessions (absolute checked from createdAt, idle from lastSeenAt, using `>=`) are deleted and return `null`.\n' +
      '- `destroy(sid)`: delete and return whether something was deleted.\n' +
      '- `keys()`: an array of the stored keys (for tests).',
    starter: S('createSessionStore({ clock, newId, idleMs, absoluteMs })', "import { createHash } from 'node:crypto';"),
    solution: code`
      import { createHash } from 'node:crypto';

      const hash = (sid) => createHash('sha256').update(String(sid)).digest('hex');

      export function createSessionStore({ clock, newId, idleMs, absoluteMs }) {
        const sessions = new Map();
        return {
          create(userId) {
            const sid = newId();
            const now = clock.now();
            sessions.set(hash(sid), { userId, createdAt: now, lastSeenAt: now });
            return sid;
          },
          get(sid) {
            if (typeof sid !== 'string') return null;
            const key = hash(sid);
            const s = sessions.get(key);
            if (!s) return null;
            const now = clock.now();
            if (now - s.createdAt >= absoluteMs || now - s.lastSeenAt >= idleMs) {
              sessions.delete(key);
              return null;
            }
            s.lastSeenAt = now;
            return { ...s };
          },
          destroy(sid) { return sessions.delete(hash(sid)); },
          keys() { return [...sessions.keys()]; },
        };
      }
    `,
    tests: [
      t('stores only hashed ids', `${has('createSessionStore')} ${CLOCK}
        const { createHash } = await import('node:crypto');
        let n = 0; const store = mod.createSessionStore({ clock: makeClock(0), newId: () => 'sid-' + (++n), idleMs: 1000, absoluteMs: 10000 });
        const sid = store.create('u1');
        assert.equal(sid, 'sid-1');
        assert.deepStrictEqual(store.keys(), [createHash('sha256').update('sid-1').digest('hex')]);
        assert.ok(!store.keys().includes('sid-1'), 'raw id must not be a key');`),
      t('get refreshes lastSeenAt and enforces idle timeout', `${has('createSessionStore')} ${CLOCK}
        const clock = makeClock(0); let n = 0;
        const store = mod.createSessionStore({ clock, newId: () => 'sid-' + (++n), idleMs: 1000, absoluteMs: 10000 });
        const sid = store.create('u1');
        clock.set(900); assert.deepStrictEqual(store.get(sid), { userId: 'u1', createdAt: 0, lastSeenAt: 900 });
        clock.set(1800); assert.deepStrictEqual(store.get(sid), { userId: 'u1', createdAt: 0, lastSeenAt: 1800 });
        clock.set(2800); assert.equal(store.get(sid), null, 'idle for exactly idleMs');
        assert.equal(store.keys().length, 0, 'expired session deleted');`),
      t('absolute timeout wins over activity', `${has('createSessionStore')} ${CLOCK}
        const clock = makeClock(0); let n = 0;
        const store = mod.createSessionStore({ clock, newId: () => 'sid-' + (++n), idleMs: 1000, absoluteMs: 3000 });
        const sid = store.create('u1');
        for (const t of [800, 1600, 2400]) { clock.set(t); assert.ok(store.get(sid)); }
        clock.set(3000); assert.equal(store.get(sid), null);`),
      t('destroy and unknown ids', `${has('createSessionStore')} ${CLOCK}
        let n = 0; const store = mod.createSessionStore({ clock: makeClock(0), newId: () => 'sid-' + (++n), idleMs: 1000, absoluteMs: 3000 });
        const a = store.create('u1'); const b = store.create('u2');
        assert.equal(store.destroy(a), true); assert.equal(store.destroy(a), false);
        assert.equal(store.get(a), null); assert.equal(store.get('nope'), null); assert.equal(store.get(undefined), null);
        assert.equal(store.get(b).userId, 'u2');`),
    ],
    hints: ['Write a `hash(sid)` helper and call it in every method.', 'Return `{ ...s }` so callers cannot mutate the stored record.'],
    explanation: 'Every method hashes the id before touching the map, so the raw secret only ever exists in the cookie. The two timeouts use different reference points, which is why steady activity cannot outlive the absolute limit.',
    skills: ['authentication', 'tokens'],
  }),
  parsonsEx({
    slug: 'parsons-throttled-touch',
    title: 'Throttle lastSeenAt writes',
    prompt: 'Arrange the lines into `touch(db, key, session, now)`, which writes a new `lastSeenAt` at most once per minute and returns the (possibly updated) session.',
    lines: [
      'function touch(db, key, session, now) {',
      '  if (now - session.lastSeenAt < 60_000) {',
      '    return session;',
      '  }',
      '  const updated = { ...session, lastSeenAt: now };',
      '  db.save(key, updated);',
      '  return updated;',
      '}',
    ],
    distractors: ['  session.createdAt = now;'],
    hints: ['Exit early when the last write is recent.', 'Which timestamp must never change after creation?'],
    explanation: 'The early return skips the write for most requests, which cuts session writes from one per request to at most one per minute. The idle timeout loses up to a minute of precision, which is an acceptable trade. Touching `createdAt` (the distractor) would destroy the absolute timeout.',
    skills: ['authentication', 'immutability'],
  }),
  spotEx({
    slug: 'spot-raw-key-lookup',
    title: 'Sessions that vanish instantly',
    prompt: 'Right after `create("u1")` returns an id, `get(id)` returns `null` for every session. Click the buggy line.',
    code: code`
      function createStore(newId) {
        const sessions = new Map();
        return {
          create(userId) {
            const sid = newId();
            sessions.set(sha256(sid), { userId });
            return sid;
          },
          get(sid) {
            const s = sessions.get(sid);
            return s ?? null;
          },
        };
      }`,
    bugLines: [10],
    hints: ['Compare how keys are computed in `create` and in `get`.'],
    explanation: 'Line 6 stores under `sha256(sid)`, but line 10 looks up the raw `sid`, which is never a key. Every read and write must go through the same key function: `sessions.get(sha256(sid))`.',
    skills: ['debugging', 'tokens'],
  }),
  pureFnEx({
    slug: 'revoke-others',
    title: 'Log out other devices',
    prompt: 'Export `revokeOthers(sessions, userId, keepKey)`. `sessions` is an array of `{ key, userId }`. Return a new array without that user\'s sessions, except the one whose key is `keepKey` (the device the user is on). Other users\' sessions are untouched. Keep the original order.',
    fn: 'revokeOthers',
    cases: [
      { args: [[{ key: 'a', userId: 'u1' }, { key: 'b', userId: 'u2' }, { key: 'c', userId: 'u1' }], 'u1', 'c'], expect: [{ key: 'b', userId: 'u2' }, { key: 'c', userId: 'u1' }] },
      { args: [[{ key: 'a', userId: 'u1' }, { key: 'b', userId: 'u1' }], 'u1', null], expect: [] },
      { args: [[{ key: 'a', userId: 'u2' }], 'u1', 'x'], expect: [{ key: 'a', userId: 'u2' }] },
    ],
    starter: S('revokeOthers(sessions, userId, keepKey)'),
    solution: code`
      export function revokeOthers(sessions, userId, keepKey) {
        return sessions.filter((s) => s.userId !== userId || s.key === keepKey);
      }
    `,
    hints: ['Keep a session if it belongs to someone else OR it is the current one.'],
    explanation: 'This runs after a password change or a "sign out everywhere" click. Passing `null` as `keepKey` revokes all of the user\'s sessions, which is right after a password reset done while logged out.',
    skills: ['authentication', 'data-transformation'],
  }),
  fnEx({
    slug: 'session-limit',
    title: 'Enforce a session limit',
    prompt: 'Export `toEvict(sessions, userId, max)`. `sessions` is an array of `{ key, userId, lastSeenAt }`. If the user has more than `max` sessions, return the keys of their **least recently seen** sessions (oldest first) so that exactly `max` remain. Otherwise return `[]`.',
    fn: 'toEvict',
    cases: [
      { args: [[{ key: 'a', userId: 'u1', lastSeenAt: 50 }, { key: 'b', userId: 'u1', lastSeenAt: 10 }, { key: 'c', userId: 'u2', lastSeenAt: 1 }, { key: 'd', userId: 'u1', lastSeenAt: 30 }], 'u1', 1], expect: ['b', 'd'] },
      { args: [[{ key: 'a', userId: 'u1', lastSeenAt: 5 }], 'u1', 3], expect: [] },
      { args: [[{ key: 'a', userId: 'u1', lastSeenAt: 5 }, { key: 'b', userId: 'u1', lastSeenAt: 1 }, { key: 'c', userId: 'u1', lastSeenAt: 9 }], 'u1', 2], expect: ['b'] },
    ],
    starter: S('toEvict(sessions, userId, max)'),
    solution: code`
      export function toEvict(sessions, userId, max) {
        const mine = sessions.filter((s) => s.userId === userId).sort((a, b) => a.lastSeenAt - b.lastSeenAt);
        return mine.slice(0, Math.max(0, mine.length - max)).map((s) => s.key);
      }
    `,
    hints: ['Filter to the user, sort by lastSeenAt ascending, take the excess from the front.'],
    explanation: 'Evicting by least recent activity keeps the devices the user actually uses. Session limits bound how many stolen sessions can coexist and keep per-user storage predictable.',
    skills: ['authentication', 'data-transformation'],
  }),
  matchEx({
    slug: 'match-session-events',
    title: 'Events and session actions',
    prompt: 'Match each event with the session action it should trigger.',
    pairs: [
      ['Successful login', 'Issue a brand-new session id'],
      ['User becomes admin', 'Rotate the id, keep createdAt'],
      ['Password changed', 'Revoke all other sessions'],
      ['Logout button', 'Destroy this session and clear the cookie'],
      ['Request after 45 idle minutes', 'Delete as idle-expired'],
    ],
    hints: ['Session fixation is defeated by one of these.'],
    explanation: 'A fresh id at login defeats fixation; rotation on privilege change limits what an earlier leaked id can do; revoking other sessions after a password change evicts an attacker who caused the change.',
    skills: ['authentication'],
  }),
  codeEx({
    slug: 'rotate-with-grace',
    title: 'Challenge: rotation with a grace window',
    difficulty: 3,
    prompt:
      'Rotating a session id breaks requests that are already in flight with the old cookie. Production stores keep the old id valid for a short **grace window**.\n\n' +
      '`sessions` is a `Map` from sha256-hex key to `{ userId, createdAt, lastSeenAt, replacedBy?, graceUntil? }`. Export:\n\n' +
      '- `rotate(sessions, sid, { now, newId, graceMs })`: if the session is missing or already rotated, return `null`. Otherwise create a new record under the new id\'s key, copying `userId` and **`createdAt`**, with `lastSeenAt: now`; mark the old record with `replacedBy: <newKey>` and `graceUntil: now + graceMs`; return the new raw id.\n' +
      '- `resolve(sessions, sid, now)`: return the live record for this cookie or `null`. A plain record is returned as is. A rotated record returns the record it was replaced by while `now < graceUntil`; once the grace window has passed, delete the old record and return `null`.',
    starter: `import { createHash } from 'node:crypto';\n\nexport function rotate(sessions, sid, { now, newId, graceMs }) {\n  // your code here\n}\n\nexport function resolve(sessions, sid, now) {\n  // your code here\n}\n`,
    solution: code`
      import { createHash } from 'node:crypto';

      const hash = (sid) => createHash('sha256').update(String(sid)).digest('hex');

      export function rotate(sessions, sid, { now, newId, graceMs }) {
        const oldKey = hash(sid);
        const old = sessions.get(oldKey);
        if (!old || old.replacedBy) return null;
        const fresh = newId();
        const newKey = hash(fresh);
        sessions.set(newKey, { userId: old.userId, createdAt: old.createdAt, lastSeenAt: now });
        sessions.set(oldKey, { ...old, replacedBy: newKey, graceUntil: now + graceMs });
        return fresh;
      }

      export function resolve(sessions, sid, now) {
        const key = hash(sid);
        const rec = sessions.get(key);
        if (!rec) return null;
        if (!rec.replacedBy) return rec;
        if (now < rec.graceUntil) return sessions.get(rec.replacedBy) ?? null;
        sessions.delete(key);
        return null;
      }
    `,
    tests: [
      t('rotation creates a new record and keeps createdAt', `assert.equal(typeof mod.rotate, 'function', 'export rotate');
        const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex');
        const sessions = new Map([[h('old'), { userId: 'u1', createdAt: 100, lastSeenAt: 500 }]]);
        const fresh = mod.rotate(sessions, 'old', { now: 1000, newId: () => 'new', graceMs: 30 });
        assert.equal(fresh, 'new');
        assert.deepStrictEqual(sessions.get(h('new')), { userId: 'u1', createdAt: 100, lastSeenAt: 1000 });
        assert.deepStrictEqual(sessions.get(h('old')), { userId: 'u1', createdAt: 100, lastSeenAt: 500, replacedBy: h('new'), graceUntil: 1030 });`),
      t('old id works only during the grace window', `assert.equal(typeof mod.resolve, 'function', 'export resolve');
        const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex');
        const sessions = new Map([[h('old'), { userId: 'u1', createdAt: 0, lastSeenAt: 0 }]]);
        mod.rotate(sessions, 'old', { now: 1000, newId: () => 'new', graceMs: 30 });
        assert.equal(mod.resolve(sessions, 'old', 1029).lastSeenAt, 1000, 'served by the new record');
        assert.equal(mod.resolve(sessions, 'new', 1029).userId, 'u1');
        assert.equal(mod.resolve(sessions, 'old', 1030), null);
        assert.equal(sessions.has(h('old')), false, 'old record cleaned up');
        assert.equal(mod.resolve(sessions, 'new', 2000).userId, 'u1');
        assert.equal(mod.resolve(sessions, 'ghost', 0), null);`),
      t('cannot rotate twice or rotate a missing session', `assert.equal(typeof mod.rotate, 'function', 'export rotate');
        const { createHash } = await import('node:crypto'); const h = (s) => createHash('sha256').update(s).digest('hex');
        const sessions = new Map([[h('old'), { userId: 'u1', createdAt: 0, lastSeenAt: 0 }]]);
        assert.equal(mod.rotate(sessions, 'old', { now: 5, newId: () => 'n1', graceMs: 30 }), 'n1');
        assert.equal(mod.rotate(sessions, 'old', { now: 6, newId: () => 'n2', graceMs: 30 }), null, 'no forks from an old id');
        assert.equal(mod.rotate(sessions, 'missing', { now: 6, newId: () => 'n3', graceMs: 30 }), null);
        assert.equal(sessions.size, 2);`),
    ],
    hints: ['Mark the old record instead of deleting it immediately.', 'Refusing to rotate an already-rotated record stops one stolen old id from spawning new sessions.'],
    explanation: 'The grace window trades a few seconds of overlap for robustness against concurrent requests. Copying `createdAt` keeps the absolute timeout intact, and refusing a second rotation of the old id means an attacker holding it cannot fork the session.',
    skills: ['authentication', 'tokens'],
  }),
  fnEx({
    slug: 'resolve-session',
    title: 'Follow a rotated session',
    reviewOf: ref(M, 'session-store', 'rotate-with-grace'),
    prompt:
      'Session records are stored as a plain object `records` from key to `{ userId, expiresAt, replacedBy?, graceUntil? }`. Export `liveKey(records, key, now)` returning the key of the record that should serve a request carrying `key`, or `null`:\n\n' +
      '- unknown key, or `now >= expiresAt`: `null`;\n' +
      '- no `replacedBy`: the key itself;\n' +
      '- `replacedBy` and `now < graceUntil`: the replacement key, if that record exists and is unexpired, else `null`;\n' +
      '- `replacedBy` and the grace window has passed: `null`.\n\n' +
      'Follow at most **one** hop.',
    fn: 'liveKey',
    cases: (() => {
      const recs = {
        k1: { userId: 'u1', expiresAt: 100, replacedBy: 'k2', graceUntil: 20 },
        k2: { userId: 'u1', expiresAt: 100, replacedBy: 'k3', graceUntil: 60 },
        k3: { userId: 'u1', expiresAt: 100 },
        k4: { userId: 'u2', expiresAt: 10 },
        k5: { userId: 'u3', expiresAt: 100, replacedBy: 'gone', graceUntil: 50 },
      };
      return [
        { args: [recs, 'k3', 50], expect: 'k3' },
        { args: [recs, 'k1', 10], expect: 'k2' },
        { args: [recs, 'k1', 20], expect: null },
        { args: [recs, 'k4', 10], expect: null },
        { args: [recs, 'k5', 1], expect: null },
        { args: [recs, 'zz', 1], expect: null },
        { args: [recs, 'k3', 100], expect: null },
      ];
    })(),
    starter: S('liveKey(records, key, now)'),
    solution: code`
      export function liveKey(records, key, now) {
        const live = (k) => Object.hasOwn(records, k) && now < records[k].expiresAt;
        if (!live(key)) return null;
        const rec = records[key];
        if (!rec.replacedBy) return key;
        if (now >= rec.graceUntil) return null;
        return live(rec.replacedBy) ? rec.replacedBy : null;
      }
    `,
    hints: ['Write a small `live(k)` helper: exists and unexpired.', 'k1 points to k2, which points to k3, but only one hop is followed.'],
    explanation: 'Following a single hop keeps lookups cheap and stops chains of old ids from staying useful. Every hop target is checked for liveness on its own, because a replacement can expire or be revoked independently.',
    skills: ['tokens'],
  }),
  explainBack({
    slug: 'explain-two-timeouts',
    title: 'Explain it: two timeouts and a hashed key',
    prompt: 'explain why a session store needs both an idle and an absolute timeout, and why it stores `sha256(sid)` instead of the raw id.',
    points: [
      ['reference-points', 'Idle counts from lastSeenAt (activity refreshes it); absolute counts from createdAt, which never moves, so a kept-alive stolen cookie still dies.'],
      ['hash-at-rest', 'A leaked table of hashes cannot be replayed as cookies; a fast hash is enough because the id has 128+ random bits.'],
    ],
    answer: 'The idle timeout ends abandoned sessions, but an attacker who keeps sending requests refreshes lastSeenAt forever; the absolute timeout counts from createdAt, which never moves, so every session ends. Storing sha256(sid) means a leaked sessions table holds nothing a browser can present.',
    explanation: 'Two reference timestamps bound a session two ways. Hashing at rest is the password-storage idea made cheap by the id\'s entropy.',
    skills: ['authentication', 'tokens'],
  }),
]);

// ---------- Lesson 3: login and logout handlers ----------

const SID_COOKIE = '__Host-sid=SID; Path=/; HttpOnly; Secure; SameSite=Lax';
const CLEAR_SID = '__Host-sid=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax';
function delayRef(failures, { free, baseMs, maxMs }) {
  return failures < free ? 0 : Math.min(baseMs * 2 ** (failures - free), maxMs);
}
function simulateRef(events, policy) {
  let failures = 0, next = 0;
  return events.map(({ t: now, ok }) => {
    if (now < next) return 'throttled';
    if (ok) { failures = 0; next = 0; return 'ok'; }
    failures++; next = now + delayRef(failures, policy);
    return 'fail';
  });
}

const loginLogout = lesson('login-logout', 'Login and logout handlers', `
## A login handler is small, but every line matters

A login endpoint does four things: validate the request, find the user, verify the password, and create a session. Each step can leak information or open an attack if done carelessly. In this lesson handlers are **plain functions over fake requests and stores**, so the logic runs in tests without a server.

### Do not reveal which part was wrong

"Unknown email" vs "wrong password" tells an attacker which emails have accounts (**user enumeration**). Return one message for both: *Invalid email or password*.

Timing leaks the same thing. If unknown emails return immediately but known ones run scrypt for 100 ms, a stopwatch tells the difference. The fix is to **verify against a dummy hash** when the user does not exist, so both paths do the same work.

### Slow down guessing

Lock out by **account + IP** with an increasing delay: the first few failures are free, then each one doubles the wait (1 s, 2 s, 4 s...) up to a cap. While a delay is active, answer \`429 Too Many Requests\` with \`Retry-After\` **without running verify**. Never lock an account permanently on failures alone, or anyone can lock anyone out.

### Worked example

\`\`\`js
function login({ users, verify, dummyHash, createSession }, { email, password }) {
  const user = users.get(email.trim().toLowerCase());
  const ok = verify(password, user ? user.hash : dummyHash);
  if (!user || !ok) return { status: 401, body: { error: 'Invalid email or password' } };
  const sid = createSession(user.id);
  return { status: 200, setCookie: '__Host-sid=' + sid + '; Path=/; HttpOnly; Secure; SameSite=Lax' };
}
\`\`\`

The email is normalized before lookup. \`verify\` always runs, against the real hash or the dummy. Both failure kinds share one response. Only a verified user gets a session, and it is a **new** session, never one supplied by the client.

**Logout** destroys the server-side session and sends a deletion cookie with the same name, path, and attributes. Both halves matter: clearing only the cookie leaves a stolen copy valid.

### Common mistakes

- Returning early for unknown users (a timing leak).
- Throttling by IP only, which an attacker with many IPs ignores, or by account only, which lets anyone lock out a victim forever.
- Logout that clears the cookie but leaves the session alive on the server.
`, [
  quiz({
    slug: 'quiz-uniform-error',
    prompt: 'Which pair of login responses avoids user enumeration?',
    options: [
      'Both cases return the same 401 with "Invalid email or password" as the message',
      'Unknown email returns 404 "No such user"; wrong password returns 401 "Wrong password"',
      'Unknown email returns 200 with an empty body, and a wrong password returns 401',
      'Both return 500 to confuse attackers',
    ],
    answer: 0,
    hints: ['Could an attacker tell the two cases apart from the response?'],
    skills: ['authentication'],
    explanation: 'If any visible detail differs (status, message, or timing), an attacker can probe which emails are registered and target them. One status and one message remove the signal from the response body; a dummy hash removes it from timing.',
  }),
  outputEx({
    slug: 'output-backoff',
    title: 'Exponential backoff schedule',
    code: code`
      const delay = (failures) => failures < 3 ? 0 : Math.min(1000 * 2 ** (failures - 3), 8000);
      for (let f = 1; f <= 7; f++) console.log(f, delay(f));`,
    hints: ['The first two failures are free.'],
    explanation: 'Failures 1 and 2 cost nothing, so a user with a typo is not punished. From the third, the wait doubles (1 s, 2 s, 4 s) until the cap of 8 s. An attacker guessing passwords is limited to a handful of tries per minute per account and IP.',
    skills: ['rate-limiting', 'authentication'],
  }),
  stepsEx({
    slug: 'worked-login-handler',
    title: 'Building a safe login handler',
    prompt: 'Goal: a `login(deps, body)` that leaks nothing about which emails exist.',
    tier: 'core',
    steps: [
      { text: 'First draft: `const user = users.get(email); if (!user) return fail(); if (!verify(pw, user.hash)) return fail();`. Both paths return the same message.',
        question: 'Is the response now indistinguishable for unknown and known emails?', options: ['No: unknown emails skip the slow scrypt verify entirely', 'Yes: the status and the message are identical', 'Yes, as long as the response is served over HTTPS'], answer: 0 },
      { text: 'Unknown emails return in microseconds, while known ones spend about 100 ms in scrypt. Fix: always run verify, against `user ? user.hash : dummyHash`. The dummy is a real scrypt record of a random password, created at startup.',
        question: 'A request arrives with `email: "  Ana@X.com "`. The stored key is `ana@x.com`. What should the handler do?', options: ['Trim and lowercase it, then look it up', 'Treat it as an unknown email and run the dummy verify', 'Reject it with a 400 because the email has spaces'], answer: 0 },
      { text: 'Normalize first so the same person always maps to one account. Then check that the body has non-empty strings; a missing field is a 400, not a 401, because the request itself is malformed.',
        question: 'Verification succeeds. Which session id should be used?', options: ['A new one from createSession', 'The sid already in the request cookie, if any', 'The user id, so each user has exactly one session'], answer: 0 },
      { text: 'Always issue a fresh session at login. Reusing an id that arrived before authentication is exactly the **session fixation** attack. The finished handler validates, normalizes, verifies (dummy or real), responds uniformly, and issues a new session.' },
    ],
    hints: ['Look for differences in work done, not just in messages.'],
    explanation: 'A safe handler equalizes both the message and the work for unknown and known users, normalizes identity before lookup, and never reuses a pre-login session id.',
    skills: ['authentication'],
  }),
  fnEx({
    slug: 'login-delay',
    title: 'Compute the lockout delay',
    difficulty: 1,
    prompt: 'Export `loginDelayMs(failures, { free, baseMs, maxMs })`: `0` while `failures < free`; otherwise `baseMs * 2 ** (failures - free)`, capped at `maxMs`.',
    fn: 'loginDelayMs',
    cases: [
      { args: [0, { free: 3, baseMs: 1000, maxMs: 60000 }], expect: 0 },
      { args: [2, { free: 3, baseMs: 1000, maxMs: 60000 }], expect: 0 },
      { args: [3, { free: 3, baseMs: 1000, maxMs: 60000 }], expect: 1000 },
      { args: [5, { free: 3, baseMs: 1000, maxMs: 60000 }], expect: 4000 },
      { args: [20, { free: 3, baseMs: 1000, maxMs: 60000 }], expect: 60000 },
      { args: [1, { free: 0, baseMs: 250, maxMs: 1000 }], expect: 500 },
    ],
    starter: S('loginDelayMs(failures, { free, baseMs, maxMs })'),
    solution: code`
      export function loginDelayMs(failures, { free, baseMs, maxMs }) {
        if (failures < free) return 0;
        return Math.min(baseMs * 2 ** (failures - free), maxMs);
      }
    `,
    hints: ['`Math.min(..., maxMs)` applies the cap.'],
    explanation: 'Free attempts protect real users from typos; doubling makes sustained guessing slow; the cap keeps a victim of someone else\'s guessing from being locked out for hours.',
    skills: ['rate-limiting'],
  }),
  codeEx({
    slug: 'login-handler',
    title: 'Write the login handler',
    prompt:
      'Export `login(deps, body)`. `deps` is `{ users, verify, dummyHash, createSession }`: `users` is a `Map` from lower-case email to `{ id, hash }`; `verify(password, hash)` returns a boolean; `createSession(userId)` returns a new sid.\n\n' +
      "- If `body.email` or `body.password` is not a non-empty string: return `{ status: 400, body: { error: 'Email and password are required' } }`.\n" +
      '- Normalize the email with `trim().toLowerCase()`. **Always** call `verify` exactly once: with the user\'s hash, or with `dummyHash` if the user is unknown.\n' +
      "- Unknown user or failed verify: `{ status: 401, body: { error: 'Invalid email or password' } }`.\n" +
      "- Success: `{ status: 200, body: { userId }, setCookie: '__Host-sid=<sid>; Path=/; HttpOnly; Secure; SameSite=Lax' }`.",
    starter: S('login(deps, body)'),
    solution: code`
      const isText = (v) => typeof v === 'string' && v.length > 0;

      export function login({ users, verify, dummyHash, createSession }, body) {
        if (!body || !isText(body.email) || !isText(body.password))
          return { status: 400, body: { error: 'Email and password are required' } };
        const user = users.get(body.email.trim().toLowerCase());
        const ok = verify(body.password, user ? user.hash : dummyHash);
        if (!user || !ok) return { status: 401, body: { error: 'Invalid email or password' } };
        const sid = createSession(user.id);
        return { status: 200, body: { userId: user.id }, setCookie: '__Host-sid=' + sid + '; Path=/; HttpOnly; Secure; SameSite=Lax' };
      }
    `,
    tests: [
      t('successful login issues a hardened cookie', `${has('login')}
        const users = new Map([['ana@x.com', { id: 'u1', hash: 'H(ana-pw)' }]]);
        const deps = { users, dummyHash: 'H(dummy)', verify: (pw, h) => h === 'H(' + pw + ')', createSession: (id) => 'sid-for-' + id };
        assert.deepStrictEqual(mod.login(deps, { email: '  Ana@X.com ', password: 'ana-pw' }),
          { status: 200, body: { userId: 'u1' }, setCookie: ${JSON.stringify(SID_COOKIE.replace('SID', 'sid-for-u1'))} });`),
      t('unknown user and wrong password look identical', `${has('login')}
        const users = new Map([['ana@x.com', { id: 'u1', hash: 'H(ana-pw)' }]]);
        const seen = []; let sessions = 0;
        const deps = { users, dummyHash: 'H(dummy)', verify: (pw, h) => { seen.push(h); return h === 'H(' + pw + ')'; }, createSession: () => { sessions++; return 'x'; } };
        const a = mod.login(deps, { email: 'ana@x.com', password: 'nope' });
        const b = mod.login(deps, { email: 'bob@x.com', password: 'nope' });
        assert.deepStrictEqual(a, { status: 401, body: { error: 'Invalid email or password' } });
        assert.deepStrictEqual(b, a);
        assert.deepStrictEqual(seen, ['H(ana-pw)', 'H(dummy)'], 'verify runs once per attempt, with the dummy hash for unknown users');
        assert.equal(sessions, 0);`),
      t('a known password never works through the dummy path', `${has('login')}
        const deps = { users: new Map(), dummyHash: 'H(dummy)', verify: (pw, h) => h === 'H(' + pw + ')', createSession: () => 'x' };
        assert.equal(mod.login(deps, { email: 'ghost@x.com', password: 'dummy' }).status, 401);
        assert.equal(mod.login(deps, { email: 'g@x.com', password: 'x' }).status, 401, 'a one-character password is present, so this is a 401, not a 400');`),
      t('malformed bodies are 400', `${has('login')}
        let calls = 0; const deps = { users: new Map(), dummyHash: 'd', verify: () => { calls++; return false; }, createSession: () => 'x' };
        for (const body of [{}, { email: 'a@x.com' }, { email: '', password: 'p' }, { email: 'a@x.com', password: 42 }, null])
          assert.deepStrictEqual(mod.login(deps, body), { status: 400, body: { error: 'Email and password are required' } });
        assert.equal(calls, 0);`),
    ],
    hints: ['Validate shape first; 400 responses do not need to run verify.', 'Even when `verify` returns true for the dummy hash, an unknown user must still fail.'],
    explanation: 'The handler does the same visible work and returns the same response for every kind of bad credential. Checking `!user || !ok` covers the edge case where someone guesses the dummy password: without a user, it can never succeed.',
    skills: ['authentication'],
  }),
  parsonsEx({
    slug: 'parsons-logout',
    title: 'Assemble the logout handler',
    prompt: 'Arrange the lines into `logout(deps, req)`, which destroys the server session (if any) and always clears the cookie.',
    lines: [
      'function logout({ destroySession }, req) {',
      "  const sid = parseCookies(req.headers.cookie ?? '')['__Host-sid'];",
      '  if (sid) {',
      '    destroySession(sid);',
      '  }',
      "  return { status: 204, setCookie: '__Host-sid=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax' };",
      '}',
    ],
    distractors: ["  if (!sid) return { status: 401 };"],
    hints: ['Logout should be safe to call twice.'],
    explanation: 'Logout is idempotent: with or without a session it ends in the same logged-out state, so it never needs to fail. Destroying the server record matters more than clearing the cookie, because a copied cookie would otherwise stay valid.',
    skills: ['authentication'],
  }),
  spotEx({
    slug: 'spot-early-return',
    title: 'Which emails are registered?',
    prompt: 'A pentest report says: "Login responses for unregistered emails arrive in ~2 ms; registered emails take ~120 ms, so we enumerated all accounts." Messages are identical. Click the buggy line.',
    code: code`
      function login({ users, verify }, { email, password }) {
        const user = users.get(email.trim().toLowerCase());
        if (!user) return { status: 401, body: { error: 'Invalid email or password' } };
        const ok = verify(password, user.hash);
        if (!ok) return { status: 401, body: { error: 'Invalid email or password' } };
        return { status: 200, body: { userId: user.id } };
      }`,
    bugLines: [3],
    hints: ['Which path skips the expensive step?'],
    explanation: 'Line 3 returns before the slow `verify`, so unknown emails respond about 60x faster. The fix is to remove the early return and verify against a dummy hash when `user` is undefined, then fail if either check failed.',
    skills: ['debugging', 'authentication'],
  }),
  pureFnEx({
    slug: 'record-attempt',
    title: 'Track failed attempts immutably',
    prompt: 'Export `recordAttempt(state, key, success, now, windowMs)`. `state` maps key to `{ failures, firstAt }`. Return a **new** state object (do not mutate). On success, remove the key. On failure: if an entry exists and `now - firstAt < windowMs`, increment `failures`; otherwise start a new entry `{ failures: 1, firstAt: now }`.',
    fn: 'recordAttempt',
    cases: [
      { args: [{}, 'ana|1.2.3.4', false, 100, 60000], expect: { 'ana|1.2.3.4': { failures: 1, firstAt: 100 } } },
      { args: [{ 'ana|1.2.3.4': { failures: 2, firstAt: 100 } }, 'ana|1.2.3.4', false, 500, 60000], expect: { 'ana|1.2.3.4': { failures: 3, firstAt: 100 } } },
      { args: [{ 'ana|1.2.3.4': { failures: 2, firstAt: 100 } }, 'ana|1.2.3.4', false, 60100, 60000], expect: { 'ana|1.2.3.4': { failures: 1, firstAt: 60100 } } },
      { args: [{ a: { failures: 4, firstAt: 1 }, b: { failures: 1, firstAt: 2 } }, 'a', true, 10, 60000], expect: { b: { failures: 1, firstAt: 2 } } },
    ],
    starter: S('recordAttempt(state, key, success, now, windowMs)'),
    solution: code`
      export function recordAttempt(state, key, success, now, windowMs) {
        const next = { ...state };
        if (success) { delete next[key]; return next; }
        const prev = state[key];
        next[key] = prev && now - prev.firstAt < windowMs
          ? { failures: prev.failures + 1, firstAt: prev.firstAt }
          : { failures: 1, firstAt: now };
        return next;
      }
    `,
    hints: ['Copy with spread first, then change only the copy.'],
    explanation: 'A fixed window forgets old failures, so a user who mistyped yesterday starts fresh today. Returning a new object keeps the function pure and easy to test; in production the same logic sits on top of Redis or a database row.',
    skills: ['rate-limiting', 'immutability'],
  }),
  codeEx({
    slug: 'logout-handler',
    title: 'Write the logout handler',
    prompt:
      "Export `logout(deps, req)` where `deps` is `{ destroySession(sid) }` and `req.headers.cookie` may be missing. Find the `__Host-sid` cookie (split at the first `=`), call `destroySession` with its value if present and non-empty, and **always** return `{ status: 204, setCookie: '__Host-sid=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax' }`.",
    starter: S('logout(deps, req)'),
    solution: code`
      export function logout({ destroySession }, req) {
        const header = req?.headers?.cookie ?? '';
        let sid = '';
        for (const part of header.split(';')) {
          const p = part.trim();
          const i = p.indexOf('=');
          if (i > 0 && p.slice(0, i) === '__Host-sid') { sid = p.slice(i + 1); break; }
        }
        if (sid) destroySession(sid);
        return { status: 204, setCookie: '__Host-sid=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax' };
      }
    `,
    tests: [
      t('destroys the session from the cookie', `${has('logout')}
        const destroyed = [];
        const res = mod.logout({ destroySession: (s) => destroyed.push(s) }, { headers: { cookie: 'theme=dark; __Host-sid=abc=; other=1' } });
        assert.deepStrictEqual(destroyed, ['abc=']);
        assert.deepStrictEqual(res, { status: 204, setCookie: ${JSON.stringify(CLEAR_SID)} });`),
      t('is idempotent without a cookie', `${has('logout')}
        const destroyed = [];
        for (const req of [{ headers: {} }, { headers: { cookie: 'theme=dark' } }, { headers: { cookie: '__Host-sid=' } }])
          assert.deepStrictEqual(mod.logout({ destroySession: (s) => destroyed.push(s) }, req), { status: 204, setCookie: ${JSON.stringify(CLEAR_SID)} });
        assert.deepStrictEqual(destroyed, []);`),
      t('does not confuse similar names', `${has('logout')}
        const destroyed = [];
        mod.logout({ destroySession: (s) => destroyed.push(s) }, { headers: { cookie: 'x__Host-sid=evil; __Host-sidx=nope' } });
        assert.deepStrictEqual(destroyed, []);`),
    ],
    hints: ['Compare the cookie name exactly, not with `includes`.'],
    explanation: 'Destroying the server record is what actually logs the user out; the clearing cookie just tidies the browser. Matching the name exactly avoids acting on a lookalike cookie such as `x__Host-sid`.',
    skills: ['authentication', 'http-semantics'],
  }),
  fnEx({
    slug: 'to-http',
    title: 'Map login outcomes to HTTP',
    prompt:
      'Export `toHttp(outcome)` mapping a login outcome to a response:\n\n' +
      "- `{ type: 'ok', sid }` → `{ status: 200, headers: { 'set-cookie': '__Host-sid=<sid>; Path=/; HttpOnly; Secure; SameSite=Lax' }, body: { ok: true } }`\n" +
      "- `{ type: 'invalid' }` → `{ status: 401, headers: {}, body: { error: 'Invalid email or password' } }`\n" +
      "- `{ type: 'throttled', retryAfterSec }` → `{ status: 429, headers: { 'retry-after': String(retryAfterSec) }, body: { error: 'Too many attempts' } }`\n" +
      "- `{ type: 'bad-request' }` → `{ status: 400, headers: {}, body: { error: 'Email and password are required' } }`",
    fn: 'toHttp',
    cases: [
      { args: [{ type: 'ok', sid: 'abc' }], expect: { status: 200, headers: { 'set-cookie': SID_COOKIE.replace('SID', 'abc') }, body: { ok: true } } },
      { args: [{ type: 'invalid' }], expect: { status: 401, headers: {}, body: { error: 'Invalid email or password' } } },
      { args: [{ type: 'throttled', retryAfterSec: 8 }], expect: { status: 429, headers: { 'retry-after': '8' }, body: { error: 'Too many attempts' } } },
      { args: [{ type: 'bad-request' }], expect: { status: 400, headers: {}, body: { error: 'Email and password are required' } } },
    ],
    starter: S('toHttp(outcome)'),
    solution: code`
      export function toHttp(outcome) {
        switch (outcome.type) {
          case 'ok':
            return { status: 200, headers: { 'set-cookie': '__Host-sid=' + outcome.sid + '; Path=/; HttpOnly; Secure; SameSite=Lax' }, body: { ok: true } };
          case 'throttled':
            return { status: 429, headers: { 'retry-after': String(outcome.retryAfterSec) }, body: { error: 'Too many attempts' } };
          case 'bad-request':
            return { status: 400, headers: {}, body: { error: 'Email and password are required' } };
          default:
            return { status: 401, headers: {}, body: { error: 'Invalid email or password' } };
        }
      }
    `,
    hints: ['A `switch` on `outcome.type` keeps each response in one place.'],
    explanation: 'Separating "what happened" from "how to say it over HTTP" keeps the login logic testable and the wire format consistent. `Retry-After` tells well-behaved clients exactly when to try again.',
    skills: ['http-semantics', 'error-contracts'],
  }),
  fillEx({
    slug: 'fill-status-codes',
    title: 'Status codes for auth endpoints',
    prompt: 'Fill in the status codes.',
    template: "// missing password field\nreturn { status: ___ };\n// wrong password or unknown email\nreturn { status: ___ };\n// too many failed attempts\nreturn { status: ___, headers: { 'retry-after': '30' } };\n// logout finished, nothing to return\nreturn { status: ___ };",
    blanks: [['400'], ['401'], ['429'], ['204']],
    hints: ['One of these means "No Content".'],
    explanation: '400 means the request itself is malformed, 401 means the credentials did not authenticate, 429 means slow down (paired with Retry-After), and 204 means success with an empty body.',
    skills: ['http-semantics'],
  }),
  codeEx({
    slug: 'login-service',
    title: 'Challenge: login service with throttling',
    difficulty: 3,
    prompt:
      'Export `createLoginService({ users, verify, dummyHash, createSession, clock, free = 3, baseMs = 1000, maxMs = 60000 })`. `users` maps lower-case email to `{ id, hash }`. Return `{ attempt({ email, password, ip }) }`:\n\n' +
      '- Normalize the email (`trim().toLowerCase()`); the throttle key is `email + "|" + ip`.\n' +
      '- If `clock.now()` is before the key\'s `nextAllowedAt`: return `{ status: 429, retryAfterSec: Math.ceil((nextAllowedAt - now) / 1000) }` **without** calling verify.\n' +
      '- Otherwise call verify exactly once (dummy hash for unknown users).\n' +
      '- Failure: increment the key\'s failures, set `nextAllowedAt = now + delay`, where delay is `0` while `failures < free`, else `min(baseMs * 2 ** (failures - free), maxMs)`. Return `{ status: 401 }`.\n' +
      '- Success: clear the key\'s state and return `{ status: 200, sid: createSession(user.id) }`.',
    starter: S('createLoginService({ users, verify, dummyHash, createSession, clock, free = 3, baseMs = 1000, maxMs = 60000 })'),
    solution: code`
      export function createLoginService({ users, verify, dummyHash, createSession, clock, free = 3, baseMs = 1000, maxMs = 60000 }) {
        const throttle = new Map();
        return {
          attempt({ email, password, ip }) {
            const normalized = String(email).trim().toLowerCase();
            const key = normalized + '|' + ip;
            const now = clock.now();
            const st = throttle.get(key) ?? { failures: 0, nextAllowedAt: 0 };
            if (now < st.nextAllowedAt) return { status: 429, retryAfterSec: Math.ceil((st.nextAllowedAt - now) / 1000) };
            const user = users.get(normalized);
            const ok = verify(password, user ? user.hash : dummyHash);
            if (!user || !ok) {
              const failures = st.failures + 1;
              const delay = failures < free ? 0 : Math.min(baseMs * 2 ** (failures - free), maxMs);
              throttle.set(key, { failures, nextAllowedAt: now + delay });
              return { status: 401 };
            }
            throttle.delete(key);
            return { status: 200, sid: createSession(user.id) };
          },
        };
      }
    `,
    tests: [
      t('free attempts, then exponential delays', `${has('createLoginService')} ${CLOCK}
        const clock = makeClock(0); let calls = 0;
        const svc = mod.createLoginService({ users: new Map([['ana@x.com', { id: 'u1', hash: 'H(pw)' }]]), dummyHash: 'H(?)',
          verify: (p, h) => { calls++; return h === 'H(' + p + ')'; }, createSession: (id) => 's-' + id, clock });
        const bad = { email: 'ana@x.com', password: 'x', ip: '1.1.1.1' };
        assert.deepStrictEqual(svc.attempt(bad), { status: 401 });
        assert.deepStrictEqual(svc.attempt(bad), { status: 401 });
        assert.deepStrictEqual(svc.attempt(bad), { status: 401 }, 'third failure sets a 1 s delay');
        assert.deepStrictEqual(svc.attempt(bad), { status: 429, retryAfterSec: 1 });
        assert.equal(calls, 3, 'throttled attempts do not run verify');
        clock.set(1000); assert.deepStrictEqual(svc.attempt(bad), { status: 401 });
        clock.set(1500); assert.deepStrictEqual(svc.attempt(bad), { status: 429, retryAfterSec: 2 });
        clock.set(3000); assert.deepStrictEqual(svc.attempt({ ...bad, password: 'pw' }), { status: 200, sid: 's-u1' });
        assert.deepStrictEqual(svc.attempt(bad), { status: 401 }, 'success reset the counter');`),
      t('keys combine normalized email and ip', `${has('createLoginService')} ${CLOCK}
        const clock = makeClock(0);
        const svc = mod.createLoginService({ users: new Map(), dummyHash: 'd', verify: () => false, createSession: () => 's', clock, free: 1, baseMs: 5000 });
        assert.deepStrictEqual(svc.attempt({ email: 'Ana@x.com ', password: 'a', ip: '1.1.1.1' }), { status: 401 });
        assert.deepStrictEqual(svc.attempt({ email: 'ana@x.com', password: 'a', ip: '1.1.1.1' }), { status: 429, retryAfterSec: 5 });
        assert.deepStrictEqual(svc.attempt({ email: 'ana@x.com', password: 'a', ip: '2.2.2.2' }), { status: 401 }, 'other ip is separate');
        assert.deepStrictEqual(svc.attempt({ email: 'ben@x.com', password: 'a', ip: '1.1.1.1' }), { status: 401 }, 'other account is separate');`),
      t('unknown users use the dummy hash and the cap applies', `${has('createLoginService')} ${CLOCK}
        const clock = makeClock(0); const seen = [];
        const svc = mod.createLoginService({ users: new Map(), dummyHash: 'DUMMY', verify: (p, h) => { seen.push(h); return true; }, createSession: () => 's', clock, free: 0, baseMs: 1000, maxMs: 4000 });
        for (let i = 0; i < 5; i++) { assert.equal(svc.attempt({ email: 'x@x.com', password: 'p', ip: 'i' }).status, 401); clock.advance(60000); }
        assert.ok(seen.every((h) => h === 'DUMMY'));
        assert.deepStrictEqual(svc.attempt({ email: 'x@x.com', password: 'p', ip: 'i' }), { status: 401 });
        assert.deepStrictEqual(svc.attempt({ email: 'x@x.com', password: 'p', ip: 'i' }), { status: 429, retryAfterSec: 4 }, 'capped at maxMs');`),
    ],
    hints: ['Keep a Map from key to `{ failures, nextAllowedAt }`.', 'Check the throttle before touching users or verify.'],
    explanation: 'Throttling per email-and-IP pair slows a guesser on one account without letting a stranger lock the real owner out from their own network. Answering 429 before running verify also saves the CPU an attacker would otherwise burn in scrypt.',
    skills: ['authentication', 'rate-limiting'],
  }),
  fnEx({
    slug: 'simulate-logins',
    title: 'Trace a sequence of login attempts',
    reviewOf: ref(M, 'login-logout', 'login-service'),
    prompt:
      "Export `simulateLogins(events, { free, baseMs, maxMs })` for a single throttle key. `events` is an array of `{ t, ok }` (time in ms, whether the password was right). Return an array of outcomes: `'throttled'` if `t` is before the current `nextAllowedAt`; otherwise `'ok'` (reset failures and delay) or `'fail'` (increment failures, set `nextAllowedAt = t + delay` using the same delay rule as `loginDelayMs`).",
    fn: 'simulateLogins',
    cases: [
      { args: [[{ t: 0, ok: false }, { t: 1, ok: false }, { t: 2, ok: false }, { t: 3, ok: true }, { t: 1002, ok: true }], { free: 3, baseMs: 1000, maxMs: 8000 }], expect: simulateRef([{ t: 0, ok: false }, { t: 1, ok: false }, { t: 2, ok: false }, { t: 3, ok: true }, { t: 1002, ok: true }], { free: 3, baseMs: 1000, maxMs: 8000 }) },
      { args: [[{ t: 0, ok: false }, { t: 100, ok: false }, { t: 1100, ok: false }, { t: 2000, ok: false }, { t: 3100, ok: false }], { free: 1, baseMs: 500, maxMs: 1000 }], expect: simulateRef([{ t: 0, ok: false }, { t: 100, ok: false }, { t: 1100, ok: false }, { t: 2000, ok: false }, { t: 3100, ok: false }], { free: 1, baseMs: 500, maxMs: 1000 }) },
      { args: [[{ t: 5, ok: true }], { free: 3, baseMs: 1000, maxMs: 8000 }], expect: ['ok'] },
    ],
    starter: S('simulateLogins(events, { free, baseMs, maxMs })'),
    solution: code`
      export function simulateLogins(events, { free, baseMs, maxMs }) {
        let failures = 0;
        let nextAllowedAt = 0;
        return events.map(({ t, ok }) => {
          if (t < nextAllowedAt) return 'throttled';
          if (ok) { failures = 0; nextAllowedAt = 0; return 'ok'; }
          failures++;
          const delay = failures < free ? 0 : Math.min(baseMs * 2 ** (failures - free), maxMs);
          nextAllowedAt = t + delay;
          return 'fail';
        });
      }
    `,
    hints: ['Keep two variables across the map: failures and nextAllowedAt.', 'A throttled attempt changes nothing, not even the failure count.'],
    explanation: 'Replaying events through the policy shows how it behaves over time without a server or a clock. Note that throttled attempts do not count as failures, so an attacker hammering during a delay gains nothing and loses nothing.',
    skills: ['rate-limiting', 'reducers'],
  }),
  explainBack({
    slug: 'explain-uniform-login',
    title: 'Explain it: a login that leaks nothing',
    prompt: 'explain how a login handler avoids user enumeration through both its responses and its timing, and why it issues a brand-new session id on success.',
    points: [
      ['same-response', 'Unknown email and wrong password return the same status and message.'],
      ['same-work', 'Verify always runs once, against a dummy hash for unknown users, so timing matches.'],
      ['fresh-session', 'A new id at login defeats session fixation (an id planted before login is worthless).'],
    ],
    answer: 'Both failure kinds return the same 401 and message, and verify always runs once, against a dummy scrypt hash when the email is unknown, so neither the body nor a stopwatch reveals which emails exist. Success creates a new session id, so an id an attacker planted before login never becomes authenticated.',
    explanation: 'Enumeration leaks through every observable difference, timing included. Session fixation is defeated by never promoting a pre-login id.',
  }),
]);

export default module_(M, 'Cookies, Sessions & Login', [cookieHeaders, sessionStore, loginLogout]);
