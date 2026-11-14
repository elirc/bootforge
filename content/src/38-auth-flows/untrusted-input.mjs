// Merged from security-auth (archived in wave 15): input-validation, plus prototype pollution and CSP (B-12).
import { lesson, module_, codeEx, fnEx, quiz, outputEx, spotEx, variants, code } from '../_lib.mjs';
import { domEx } from '../_dom.mjs';
import { explainBack } from './_auth.mjs';

// ---------- Lesson: allowlist-validation ----------

const allowlistLesson = lesson(
  'allowlist-validation',
  'Allowlists, Mass Assignment and Prototype Pollution',
  `
## Decide what is allowed, reject everything else

Every value that crosses into your server — body fields, query params, headers, cookies, URL segments — was composed by software you do not control. Validation is the first defense, and the only durable way to do it is an **allowlist**: describe exactly what a valid value looks like and reject everything that does not match. A blocklist ("reject anything containing \`<script>\`") loses the moment an attacker finds the variant you did not think of (\`<SCRIPT>\`, \`<img onerror=…>\`, a null byte).

### Worked example

\`\`\`js
export function isValidUsername(value) {
  if (typeof value !== 'string') return false;   // 1. right type
  return /^[a-z0-9_]{3,20}$/.test(value);        // 2. exact shape
}
\`\`\`

Line 1 handles the case JSON makes easy to forget: \`req.body.username\` can be a number, an array, or an object — \`42\`, \`["a"]\`, \`{"$gt": ""}\`. Checking the type first means the regex never sees a non-string. Line 2 is the allowlist itself: the \`^\` and \`$\` anchors pin the pattern to the WHOLE string, the character class names the only legal characters, and \`{3,20}\` bounds the length. Nothing about \`<\`, quotes, or SQL appears anywhere — hostile input fails simply because it is not on the list.

### Common mistakes

- **Forgetting anchors**: \`/[a-z0-9_]+/.test('ada<script>')\` is \`true\` — it found a match *somewhere*. Always anchor with \`^…$\`.
- **Validating after using**: validate at the boundary, before the value touches a query, a file name, or a template.
- **Trusting field names**: a request body can contain *extra* keys (\`role: "admin"\`). Copy allowed fields out; never spread a raw body into your data.

## Untrusted keys: mass assignment and prototype pollution

Keys are input too. **Mass assignment** is \`db.update(id, { ...req.body })\`: the client adds \`role: "admin"\` and your code writes it. The fix is to iterate an allowlist of field names and copy only those.

**Prototype pollution** is the JavaScript-specific version. \`JSON.parse('{"__proto__": {"isAdmin": true}}')\` creates an object with an *own* key named \`__proto__\`. A naive deep merge then does \`target['__proto__']['isAdmin'] = true\`, and \`target['__proto__']\` is \`Object.prototype\`. From then on **every** object in the process has \`isAdmin === true\`.

\`\`\`js
const BLOCKED = new Set(['__proto__', 'constructor', 'prototype']);
function merge(target, source) {
  for (const key of Object.keys(source)) {      // own keys only
    if (BLOCKED.has(key)) continue;              // never walk into a prototype
    const value = source[key];
    target[key] = isPlainObject(value) ? merge(isPlainObject(target[key]) ? target[key] : {}, value) : value;
  }
  return target;
}
\`\`\`

Other defences: use \`Map\` or \`Object.create(null)\` for lookup tables keyed by user input, validate the body against a schema that rejects unknown keys, and freeze nothing you do not own. \`Object.hasOwn(obj, key)\` instead of \`obj[key] !== undefined\` keeps inherited values from counting as present.
`,
  [
    quiz({
      slug: 'quiz-allowlist-vs-blocklist',
      title: 'Allowlist or blocklist?',
      prompt: 'Why is allowlist validation ("value must match this exact shape") preferred over blocklist filtering ("reject values containing known-bad substrings")?',
      options: [
        'Allowlists are faster to execute, because the first matching rule ends the check for most inputs',
        'An allowlist describes the one legal shape, so input nobody anticipated is rejected',
        'Blocklists cannot be written as regular expressions, so they miss anything that needs pattern matching',
        'A blocklist can only inspect strings, while an allowlist can also validate numbers and dates',
      ],
      answer: 1,
      skills: ['crud-validation'],
      explanation:
        'The sets are asymmetric: valid input is small and fully known to you, while malicious input is unbounded and inventive. An allowlist makes the unknown fail closed — a payload you never imagined is rejected because it is not on the list. A blocklist fails open: every encoding trick or new attack string you did not enumerate sails through.',
    }),
    quiz({
      slug: 'quiz-trust-boundary',
      title: 'What can an attacker control?',
      prompt: 'Which parts of an incoming HTTP request can an attacker set to arbitrary values?',
      options: [
        'Only the request body',
        'Only the query string and the body; the URL path is fixed by the page the user is on',
        'The body, query string, URL path, headers and cookies',
        'The body and query string, but not headers or cookies, which the browser sets itself',
      ],
      answer: 2,
      skills: ['crud-validation'],
      explanation:
        'A request is just bytes composed by the client, and curl or a 5-line script can set any of them — including cookies, Content-Type, and "browser-controlled" headers. Client-side validation is a UX nicety that an attacker never runs. The server must therefore validate everything it reads from the request, wherever it appears.',
    }),
    outputEx({
      slug: 'output-regex-anchors',
      title: 'Anchors decide everything',
      code: code`
        const loose = /[a-z0-9_]+/;
        const strict = /^[a-z0-9_]+$/;
        console.log(loose.test('ada<script>'));
        console.log(strict.test('ada<script>'));
        console.log(strict.test('ada_99'));
      `,
      skills: ['crud-validation'],
      hints: ['An unanchored regex asks "does a match exist ANYWHERE in the string?"'],
      explanation:
        'The unanchored pattern finds `ada` inside the hostile string and happily reports true — the rest of the string is never examined. With `^` and `$` the pattern must consume the entire string, so one `<` makes it fail. This two-character difference is one of the most common real-world validation bugs.',
    }),
    ...variants(
      [
        {
          slug: 'is-valid-username',
          fn: 'isValidUsername',
          desc: 'validates a username: it must be a string of 3-20 characters, using only lowercase letters, digits, and underscores. Return `true` or `false` — and remember JSON bodies can carry non-strings',
          cases: [
            { args: ['ada_99'], expect: true },
            { args: ['Ada'], expect: false },
            { args: ['ab'], expect: false },
            { args: ['abcdefghijklmnopqrstu'], expect: false },
            { args: ['ada<script>'], expect: false },
            { args: [42], expect: false },
          ],
          starter: 'export function isValidUsername(value) {\n  // type check, then one anchored regex\n}\n',
          sol: code`
            export function isValidUsername(value) {
              if (typeof value !== 'string') return false;
              return /^[a-z0-9_]{3,20}$/.test(value);
            }
          `,
          hints: ['Check typeof first — regexes coerce, and /x/.test(42) will not throw.', 'Anchor the pattern: /^[a-z0-9_]{3,20}$/.'],
          why: 'The typeof guard stops numbers and objects before the regex coerces them to strings. The anchored character class with a length bound is the whole policy in one expression: nothing about attacks appears, yet every attack string fails because it is simply not a 3-20 character lowercase word.',
        },
        {
          slug: 'parse-quantity',
          fn: 'parseQuantity',
          desc: 'parses a quantity field that arrives as a string: accept only 1-3 digit strings whose value is at least 1, and return the number; return `null` for everything else (including actual numbers — the transport gives you strings)',
          cases: [
            { args: ['42'], expect: 42 },
            { args: ['007'], expect: 7 },
            { args: ['0'], expect: null },
            { args: ['1000'], expect: null },
            { args: ['12.5'], expect: null },
            { args: [' 9'], expect: null },
            { args: [9], expect: null },
          ],
          starter: 'export function parseQuantity(raw) {\n  // validate the STRING first, convert after\n}\n',
          sol: code`
            export function parseQuantity(raw) {
              if (typeof raw !== 'string' || !/^\\d{1,3}$/.test(raw)) return null;
              const n = Number(raw);
              return n >= 1 ? n : null;
            }
          `,
          hints: ['Validate the string shape BEFORE converting — Number(" 9") is 9 and Number("") is 0, both silently.', '/^\\d{1,3}$/ then a range check on the converted number.'],
          why: 'Number() is full of quiet coercions: whitespace is trimmed, the empty string becomes 0, and "12.5" converts happily. Validating the raw string with an anchored digit pattern first means the conversion can no longer surprise you, and the range check enforces the business rule (no zero-quantity orders) separately from the format rule.',
        },
        {
          slug: 'pick-allowed', reviewOf: 'auth-flows/untrusted-input/allowlist-validation/validate-registration', tier: 'core',
          fn: 'pickAllowed',
          desc: 'defends against mass assignment: given a request body object and an array of allowed field names, return a NEW object containing only the allowed keys that are actually present on the body (own properties). `pickAllowed({ title: "x", admin: true }, ["title", "done"])` → `{ title: "x" }`',
          cases: [
            { args: [{ title: 'x', admin: true, id: 9 }, ['title', 'done']], expect: { title: 'x' } },
            { args: [{}, ['a']], expect: {} },
            { args: [{ a: 1, b: 2 }, ['a', 'b']], expect: { a: 1, b: 2 } },
            { args: [{ role: 'admin', name: 'Mallory' }, ['name']], expect: { name: 'Mallory' } },
          ],
          starter: 'export function pickAllowed(body, allowed) {\n  // copy ONLY the allowlisted keys that exist on body\n}\n',
          sol: code`
            export function pickAllowed(body, allowed) {
              const out = {};
              for (const key of allowed) {
                if (Object.hasOwn(body, key)) out[key] = body[key];
              }
              return out;
            }
          `,
          hints: ['Iterate the ALLOWLIST, not the body — the body is the untrusted side.', 'Object.hasOwn distinguishes "absent" from "present with a falsy value".'],
          why: 'Mass assignment is the bug where `{ ...body }` or an ORM update lets a client set `role: "admin"` because the field happened to exist on the model. Iterating the allowlist inverts control: the attacker can add any keys they like and none of them are ever read. Object.hasOwn keeps legitimately falsy values like `done: false`.',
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
          skills: ['crud-validation', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
          tier: p.tier,
        })
    ),
    fnEx({
      slug: 'validate-registration',
      title: 'Challenge: full payload validator',
      difficulty: 3,
      skills: ['crud-validation', 'data-integrity'],
      prompt: code`
        Export \`validateRegistration(body)\` — the complete gate for a signup payload.

        Rules, in this order of reporting:
        - If body is not a plain object (null, array, or non-object) → \`{ ok: false, errors: ['body'] }\`.
        - Every key other than \`username\`, \`email\`, \`age\` adds the error \`'unexpected:<key>'\`.
        - \`username\` must be a string matching \`/^[a-z0-9_]{3,20}$/\`, else add \`'username'\`.
        - \`email\` must be a string that, after trimming and lowercasing, matches \`/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/\`, else add \`'email'\`.
        - \`age\` is OPTIONAL; when present it must be an integer from 13 to 120, else add \`'age'\`.
        - Any errors → \`{ ok: false, errors }\` with errors sorted alphabetically.
        - Otherwise → \`{ ok: true, value }\` where value has the validated \`username\`, the normalized (trimmed, lowercased) \`email\`, and \`age\` only when it was provided.
      `,
      fn: 'validateRegistration',
      cases: [
        { args: [{ username: 'ada_99', email: 'Ada@Example.com', age: 30 }], expect: { ok: true, value: { username: 'ada_99', email: 'ada@example.com', age: 30 } } },
        { args: [{ username: 'grace', email: 'g@x.test' }], expect: { ok: true, value: { username: 'grace', email: 'g@x.test' } } },
        { args: [{ username: 'Ada!', email: 'a@x.test', role: 'admin' }], expect: { ok: false, errors: ['unexpected:role', 'username'] } },
        { args: [{ username: 'ada', email: 'a@x.test', age: 12 }], expect: { ok: false, errors: ['age'] } },
        { args: [{ username: 'ada', email: 'a@x.test', age: '30' }], expect: { ok: false, errors: ['age'] } },
        { args: [null], expect: { ok: false, errors: ['body'] } },
        { args: [[1, 2]], expect: { ok: false, errors: ['body'] } },
        { args: [{ username: 'ada', email: 'nope' }], expect: { ok: false, errors: ['email'] } },
      ],
      starter: code`
        export function validateRegistration(body) {
          // 1. reject non-objects outright
          // 2. collect 'unexpected:<key>' for unknown fields
          // 3. validate username, email (normalize it), optional age
          // 4. errors -> { ok: false, errors: sorted }; clean -> { ok: true, value }
        }
      `,
      solution: code`
        export function validateRegistration(body) {
          if (typeof body !== 'object' || body === null || Array.isArray(body)) {
            return { ok: false, errors: ['body'] };
          }
          const errors = [];
          for (const key of Object.keys(body)) {
            if (!['username', 'email', 'age'].includes(key)) errors.push('unexpected:' + key);
          }
          if (typeof body.username !== 'string' || !/^[a-z0-9_]{3,20}$/.test(body.username)) {
            errors.push('username');
          }
          const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
          if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) errors.push('email');
          if (Object.hasOwn(body, 'age') && (!Number.isInteger(body.age) || body.age < 13 || body.age > 120)) {
            errors.push('age');
          }
          if (errors.length) return { ok: false, errors: errors.sort() };
          const value = { username: body.username, email };
          if (Object.hasOwn(body, 'age')) value.age = body.age;
          return { ok: true, value };
        }
      `,
      hints: [
        'Arrays pass typeof === "object" — Array.isArray needs its own check.',
        'Unknown keys: iterate Object.keys(body) and compare against the allowlist of three names.',
        'Optional age: Object.hasOwn decides whether to validate it AND whether to copy it into value.',
      ],
      explanation:
        'This combines every drill in the lesson: a type gate, per-field allowlist shapes, unknown-key rejection (mass-assignment defense), normalization of the email, and a complete sorted error report. Building `value` from named fields — rather than spreading the body — means a hostile payload can never smuggle a field through, even if a future developer adds one to the database schema.',
    }),
    outputEx({
      slug: 'output-proto-pollution',
      title: 'One request pollutes every object',
      code: code`
        const payload = JSON.parse('{"theme":"dark","__proto__":{"isAdmin":true}}');
        function naiveMerge(target, source) {
          for (const key in source) {
            const value = source[key];
            if (value && typeof value === 'object') {
              target[key] = target[key] || {};
              naiveMerge(target[key], value);
            } else {
              target[key] = value;
            }
          }
          return target;
        }
        const settings = naiveMerge({}, payload);
        console.log(Object.keys(payload));
        console.log(settings.theme, ({}).isAdmin);
        delete Object.prototype.isAdmin;
      `,
      skills: ['injection-defense', 'crud-validation'],
      hints: ['JSON.parse makes `__proto__` an ordinary own key. What is `target["__proto__"]` on a plain object?'],
      explanation:
        'JSON.parse creates an own property literally named `__proto__`, so `Object.keys` lists it. The merge then reads `target["__proto__"]`, which on a plain object is `Object.prototype`, and writes `isAdmin` onto it. A brand-new empty object now reports `isAdmin === true`. (The last line undoes the damage so the demo leaves no trace.)',
    }),
    codeEx({
      slug: 'safe-merge',
      title: 'A deep merge that cannot be polluted',
      difficulty: 2,
      tier: 'core',
      skills: ['injection-defense', 'crud-validation'],
      prompt: code`
        User settings arrive as JSON and are deep-merged into the stored settings. Export \`safeMerge(target, source)\`:

        - Copy every **own** enumerable key of \`source\` onto \`target\` (use \`Object.keys\`, not \`for...in\`).
        - Skip the keys \`__proto__\`, \`constructor\` and \`prototype\` entirely.
        - When the source value is a plain object (not null, not an array), merge it recursively into \`target[key]\`, first replacing \`target[key]\` with \`{}\` if it is not a plain object.
        - Any other value (arrays included) replaces \`target[key]\`.
        - Return \`target\`.
      `,
      starter: code`
        export function safeMerge(target, source) {
          // own keys only, skip the three dangerous names, recurse into plain objects
        }
      `,
      solution: code`
        const BLOCKED = new Set(['__proto__', 'constructor', 'prototype']);
        const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

        export function safeMerge(target, source) {
          for (const key of Object.keys(source)) {
            if (BLOCKED.has(key)) continue;
            const value = source[key];
            if (isPlainObject(value)) {
              if (!isPlainObject(target[key])) target[key] = {};
              safeMerge(target[key], value);
            } else {
              target[key] = value;
            }
          }
          return target;
        }
      `,
      tests: [
        {
          name: 'merges nested settings',
          code: `
            assert.equal(typeof mod.safeMerge, 'function', 'export a function named safeMerge');
            const got = mod.safeMerge({ theme: 'light', notify: { email: true } }, { notify: { sms: false }, lang: 'en' });
            assert.deepStrictEqual(got, { theme: 'light', notify: { email: true, sms: false }, lang: 'en' });
            assert.deepStrictEqual(mod.safeMerge({ tags: ['a', 'b'] }, { tags: ['c'] }), { tags: ['c'] }, 'arrays replace, they are not merged');
            assert.deepStrictEqual(mod.safeMerge({ notify: 'off' }, { notify: { sms: true } }), { notify: { sms: true } });
          `,
        },
        {
          name: 'a __proto__ payload does not reach Object.prototype',
          code: `
            assert.equal(typeof mod.safeMerge, 'function', 'export a function named safeMerge');
            try {
              const got = mod.safeMerge({}, JSON.parse('{"theme":"dark","__proto__":{"pollutedA":true}}'));
              assert.equal(({}).pollutedA, undefined, 'Object.prototype was polluted');
              assert.deepStrictEqual(Object.keys(got), ['theme']);
            } finally { delete Object.prototype.pollutedA; }
          `,
        },
        {
          name: 'a constructor.prototype payload is ignored too',
          code: `
            assert.equal(typeof mod.safeMerge, 'function', 'export a function named safeMerge');
            try {
              const got = mod.safeMerge({}, JSON.parse('{"constructor":{"prototype":{"pollutedB":true}},"ok":1}'));
              assert.equal(({}).pollutedB, undefined, 'Object.prototype was polluted through constructor.prototype');
              assert.deepStrictEqual(got, { ok: 1 });
            } finally { delete Object.prototype.pollutedB; }
          `,
        },
        {
          name: 'inherited keys of the source are not copied',
          code: `
            assert.equal(typeof mod.safeMerge, 'function', 'export a function named safeMerge');
            const source = Object.create({ inherited: 'nope' });
            source.own = 2;
            assert.deepStrictEqual(mod.safeMerge({}, source), { own: 2 });
          `,
        },
      ],
      hints: [
        '`Object.keys(source)` lists own keys only; JSON.parse makes `__proto__` one of them, so it still needs the skip.',
        'Skip `constructor` as well: `target.constructor.prototype` is `Object.prototype` too.',
        'Recurse only into plain objects: `v !== null && typeof v === "object" && !Array.isArray(v)`.',
      ],
      explanation:
        'Pollution needs two things: a key that names a prototype, and a merge that walks into it. Skipping the three names closes the first; iterating own keys stops inherited junk from being copied. In real code, prefer validating the body against a schema with no unknown keys, and use `Map` or `Object.create(null)` for user-keyed lookup tables.',
    }),
    spotEx({
      slug: 'spot-merge-proto',
      title: 'Everyone is an admin now',
      prompt: 'After one user saved their settings with the body `{"__proto__": {"isAdmin": true}}`, **every** object in the server process reports `isAdmin === true`, so every user passes the admin check. Click the line that has to change.',
      code: code`
        function applySettings(user, patch) {
          for (const key in patch) {
            const value = patch[key];
            if (value && typeof value === 'object') {
              user[key] = user[key] || {};
              applySettings(user[key], value);
            } else {
              user[key] = value;
            }
          }
          return user;
        }`,
      bugLines: [2],
      hints: ['Which keys does the loop visit, and is any of them skipped?'],
      explanation: 'Line 2 visits every key, including the own `__proto__` key JSON.parse created, and line 5 then hands `Object.prototype` to the recursive call. The fix belongs in the loop: `for (const key of Object.keys(patch)) { if (key === "__proto__" || key === "constructor" || key === "prototype") continue; ...`.',
      skills: ['debugging', 'injection-defense'],
    }),
    explainBack({
      slug: 'explain-untrusted-keys',
      title: 'Explain it: keys are input too',
      prompt: 'explain why copying a request body with `{ ...req.body }` or a naive deep merge is dangerous even when every value is validated, and what to do instead.',
      points: [
        ['mass-assignment', 'Extra keys such as `role` or `ownerId` get written (mass assignment); copy only allowlisted field names.'],
        ['pollution', 'A `__proto__` or `constructor` key lets a merge write onto Object.prototype; skip those keys and iterate own keys only.'],
      ],
      answer: 'The attacker chooses the keys, not just the values: { ...req.body } writes role or ownerId if they are sent, and a deep merge follows __proto__ or constructor.prototype into Object.prototype, changing every object. Iterate an allowlist of field names, and skip those three keys in any merge.',
      explanation: 'Value validation without key validation leaves both holes open. Schema validation that rejects unknown keys fixes them at the boundary.',
      skills: ['crud-validation', 'injection-defense'],
    }),
  ]
);

// ---------- Lesson: escape-normalize ----------

const escapeLesson = lesson(
  'escape-csp',
  'Escape on Output, CSP as the Second Layer',
  `
## Validation says no; escaping makes yes safe

Some fields can't be allowlisted down to a tame character set — a comment, a display name, a bio legitimately contain \`<\`, \`&\`, and quotes. For those, the defense moves to the OUTPUT side: when user text is placed into an HTML page, every character that HTML could interpret as markup must be converted to its entity. This is **escaping**, and it happens at render time, in the context where the text is used.

### Worked example

\`\`\`js
export function escapeHtml(s) {
  return s
    .replaceAll('&', '&amp;')   // FIRST — & is the escape character itself
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
\`\`\`

Order matters on line one: if \`<\` were replaced first, the \`&\` inside the freshly produced \`&lt;\` would then be re-escaped into \`&amp;lt;\`, corrupting the output. Escaping \`&\` first means every later replacement's output is left alone. The five characters cover both text content (\`< > &\`) and double- or single-quoted attribute values (\`" '\`).

Alongside escaping sits **normalization**: trimming whitespace, lowercasing emails, collapsing runs of spaces — transforming input into one canonical form *before* validating or storing it, so that \`" Ada@Example.COM "\` and \`"ada@example.com"\` are the same account, not two.

### Common mistakes

- Escaping at INPUT time, then escaping again at render → visible \`&amp;amp;\` artifacts. Store raw, escape at output.
- Escaping \`&\` last (or not at all).
- "Sanitizing" by deleting \`<script>\` substrings — \`<scr<script>ipt>\` survives one pass of deletion as \`<script>\`. Escape; don't surgically remove.

## CSP: the second layer

Escaping is the defense. A **Content-Security-Policy** header is the safety net for the one template that forgets. A strict policy says which scripts may run at all:

\`\`\`text
Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-r4nd0mPerRequest';
  object-src 'none'; base-uri 'none'; frame-ancestors 'none'
\`\`\`

The server generates a fresh random **nonce** per response and puts it on its own inline scripts (\`<script nonce="r4nd0mPerRequest">\`). An injected \`<script>\` or \`<img onerror=...>\` has no nonce, so the browser refuses to run it. \`'unsafe-inline'\` in \`script-src\` switches that protection off, and a wildcard such as \`*\` or \`https:\` lets any host serve scripts. \`object-src 'none'\` blocks plugins, \`base-uri 'none'\` stops an injected \`<base>\` from re-pointing relative script URLs, and \`frame-ancestors\` controls who may frame you (clickjacking). Roll a new policy out with \`Content-Security-Policy-Report-Only\` first and watch the reports.

In the browser, the same rule applies to DOM code: put untrusted text in with \`textContent\`, never \`innerHTML\`.
`,
  [
    quiz({
      slug: 'quiz-escape-order',
      title: 'Which replacement goes first?',
      prompt: 'When writing an HTML escaper with sequential replacements, why must `&` be replaced before `<`, `>`, and the quotes?',
      options: [
        'Because `&` is the most dangerous character: left unescaped, it lets an attacker open a script tag on its own',
        'The other replacements produce entities that contain `&`, and a later pass would escape those again',
        'The order makes no difference',
        'Browsers decode `&` entities before they parse tags and attributes, so the escaper has to work in the same order',
      ],
      answer: 1,
      skills: ['injection-defense'],
      explanation:
        'The ampersand is the escape mechanism itself: every entity starts with it. Replace `<` first and you produce `&lt;`; a later ampersand pass then mangles that into `&amp;lt;`, which renders as the literal text `&lt;`. Escaping `&` first means the ampersands you introduce later are already final.',
    }),
    quiz({
      slug: 'quiz-csp-second-layer',
      title: 'Why send a CSP if you escape?',
      prompt: 'Every template in your app escapes user text. A colleague asks why you also send `Content-Security-Policy: script-src \'self\' \'nonce-r4nd0m\'; object-src \'none\'; base-uri \'none\'`. What is the best answer?',
      options: [
        'It replaces escaping: once a CSP is sent, templates can safely skip the escaper',
        'One missed escape still cannot run a script that the policy did not allow',
        'It encrypts the page so that injected scripts cannot read the session cookie',
        'It blocks SQL injection in the database layer as well as XSS in the browser',
      ],
      answer: 1,
      skills: ['injection-defense'],
      hints: ['Defense in depth: what happens on the day one template forgets to escape?'],
      explanation: 'Escaping is the primary defense; CSP is the second layer for the bug you have not found yet. With a nonce-based `script-src`, an injected `<script>` or `onerror=` handler has no nonce, so the browser refuses to run it. CSP does nothing for SQL, and it never makes skipping the escaper safe.',
    }),
    quiz({
      slug: 'quiz-store-raw',
      title: 'Escape on the way in, or the way out?',
      prompt: 'A comment system must display user comments in HTML. Where should HTML escaping happen?',
      options: [
        'Escape before saving to the database, so the database is always safe',
        'Escape at render time, in the template, and store the text exactly as sent',
        'Escape in the browser with client-side JavaScript before the form is submitted',
        'Both before saving and at render time, for defense in depth',
      ],
      answer: 1,
      skills: ['injection-defense'],
      explanation:
        'Escaping is context-specific: text destined for HTML, for a JSON API, for a CSV export, and for a push notification each need different treatment. Escaping at storage time bakes in one context, double-escapes the HTML path the moment a framework also escapes (showing users literal &amp;), and leaves other outputs unprotected. Store raw; encode per output context.',
    }),
    outputEx({
      slug: 'output-escape-demo',
      title: 'An escaper at work',
      code: code`
        const escapeHtml = (s) => s
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;')
          .replaceAll('"', '&quot;')
          .replaceAll("'", '&#39;');
        console.log(escapeHtml('<b>"Fish & Chips"</b>'));
        console.log(escapeHtml('plain text'));
      `,
      skills: ['injection-defense'],
      hints: ['Walk each character through the five replacements, in order.'],
      explanation:
        'Each markup-significant character becomes its entity: the tags turn into `&lt;b&gt;`…, the quotes into `&quot;`, and the ampersand into `&amp;`. A browser renders those entities as the original characters — the user SEES `<b>"Fish & Chips"</b>` as text, but no element is created. Text with nothing to escape passes through untouched.',
    }),
    ...variants(
      [
        {
          slug: 'escape-html',
          fn: 'escapeHtml',
          desc: "escapes text for safe inclusion in HTML: replace `&` with `&amp;`, `<` with `&lt;`, `>` with `&gt;`, `\"` with `&quot;`, and `'` with `&#39;` — ampersand first",
          cases: [
            { args: ['<script>alert(1)</script>'], expect: '&lt;script&gt;alert(1)&lt;/script&gt;' },
            { args: ['Fish & "Chips"'], expect: 'Fish &amp; &quot;Chips&quot;' },
            { args: ["it's"], expect: 'it&#39;s' },
            { args: ['no specials'], expect: 'no specials' },
            { args: ['5 &lt; 7'], expect: '5 &amp;lt; 7' },
          ],
          starter: "export function escapeHtml(s) {\n  // five replaceAll calls — mind the order\n}\n",
          sol: code`
            export function escapeHtml(s) {
              return s
                .replaceAll('&', '&amp;')
                .replaceAll('<', '&lt;')
                .replaceAll('>', '&gt;')
                .replaceAll('"', '&quot;')
                .replaceAll("'", '&#39;');
            }
          `,
          hints: ['replaceAll, not replace — replace with a string only swaps the first occurrence.', 'The & replacement must come first; see the last test case.'],
          why: 'The final case is the proof of ordering: input that already contains `&lt;` is raw text that HAPPENS to look like an entity, so a correct escaper re-escapes its ampersand. Doing & last would leave it alone — and an attacker could then smuggle entities (or break out of a later decoding step) through your escaper.',
        },
        {
          slug: 'normalize-email',
          fn: 'normalizeEmail',
          desc: 'canonicalizes an email address: for a string input, trim it and lowercase it, then return it only if it matches `/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/`; return `null` for non-strings or anything that fails the shape',
          cases: [
            { args: [' Ada@Example.COM '], expect: 'ada@example.com' },
            { args: ['x@y.test'], expect: 'x@y.test' },
            { args: ['not-an-email'], expect: null },
            { args: ['a b@x.test'], expect: null },
            { args: [42], expect: null },
          ],
          starter: 'export function normalizeEmail(raw) {\n  // normalize FIRST, then validate the normalized form\n}\n',
          sol: code`
            export function normalizeEmail(raw) {
              if (typeof raw !== 'string') return null;
              const email = raw.trim().toLowerCase();
              return /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) ? email : null;
            }
          `,
          hints: ['Order: trim and lowercase first, then test — validating the raw value would reject " x@y.test " that normalization would have fixed.'],
          why: 'Email is an identity key: if signup stores "Ada@Example.com" and login compares against "ada@example.com", the user is locked out — or worse, two accounts exist for one mailbox and a password reset goes to the "other" one. Canonicalize once at the boundary and every later comparison becomes trivial.',
        },
        {
          slug: 'strip-controls',
          fn: 'stripControls',
          desc: 'removes ASCII control characters from text while keeping newlines and tabs: strip character codes 0-8, 11-31, and 127; keep `\\n` (10) and `\\t` (9). Control characters corrupt logs and terminals and never belong in user text',
          cases: [
            { args: ['a\u0000b'], expect: 'ab' },
            { args: ['line1\nline2'], expect: 'line1\nline2' },
            { args: ['bell\u0007!'], expect: 'bell!' },
            { args: ['a\r\nb'], expect: 'a\nb' },
            { args: ['del\u007f'], expect: 'del' },
          ],
          starter: 'export function stripControls(s) {\n  // one character-class regex with the g flag\n}\n',
          sol: code`
            export function stripControls(s) {
              return s.replace(/[\\u0000-\\u0008\\u000b-\\u001f\\u007f]/g, '');
            }
          `,
          hints: ['Build the ranges so they skip \\u0009 (tab) and \\u000a (newline): 0-8, then 0b-1f, plus 7f.'],
          why: 'Control characters are a quiet injection channel: a null byte can truncate strings in C-based layers, and ESC sequences let attacker text recolor or rewrite a terminal when an operator cats a log. Stripping them (while keeping the two whitespace controls humans actually type) removes the channel without mangling legitimate text.',
        },
        {
          slug: 'safe-filename',
          fn: 'safeFilename',
          desc: 'validates an upload filename with an allowlist: accept only names that start with a letter or digit, contain at most 100 characters from `[a-zA-Z0-9._-]`, and do NOT contain `..` anywhere. Return the name if valid, else `null`. (Rejecting beats rewriting — a transformed name surprises the user.)',
          cases: [
            { args: ['report.pdf'], expect: 'report.pdf' },
            { args: ['photo_2024-01.jpg'], expect: 'photo_2024-01.jpg' },
            { args: ['../../etc/passwd'], expect: null },
            { args: ['a..b'], expect: null },
            { args: ['.htaccess'], expect: null },
            { args: ['notes v2.txt'], expect: null },
          ],
          starter: 'export function safeFilename(name) {\n  // anchored allowlist regex + an explicit ".." check\n}\n',
          sol: code`
            export function safeFilename(name) {
              if (typeof name !== 'string') return null;
              if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(name)) return null;
              if (name.includes('..')) return null;
              return name;
            }
          `,
          hints: ['Two separate rules: the character/shape allowlist, and the ".." ban (dots are individually legal, so "a..b" passes the regex).', 'Requiring the FIRST character to be alphanumeric also kills dotfiles like .htaccess.'],
          why: 'Path traversal is the classic upload attack: a filename of `../../etc/cron.d/evil` escapes the upload directory when naively joined. The allowlist already excludes `/` and `\\`, and the explicit `..` ban closes the remaining trick. Rejecting invalid names (rather than silently rewriting them) keeps behavior predictable and auditable.',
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
          skills: ['injection-defense', 'crud-validation', ...(p.vocab || [])],
          reviewOf: p.reviewOf,
        })
    ),
    fnEx({
      slug: 'render-link',
      title: 'Safe link renderer',
      difficulty: 2,
      skills: ['injection-defense', 'crud-validation'],
      reviewOf: 'auth-flows/untrusted-input/escape-csp/render-comment',
      tier: 'core',
      prompt: code`
        Users can add a "website" link to their profile. Export \`renderLink(link)\` where link is \`{ url, text }\` (raw strings).
        Return \`<a href="HREF">TEXT</a>\` with no extra whitespace, where:

        - HREF is the url only when it starts with \`http://\` or \`https://\` (scheme compared case-insensitively) or is a
          site-relative path starting with a single \`/\` (not \`//\`). Any url containing a backslash or a control character
          (codes 0–31 and 127; browsers strip tab and newline, so \`/<tab>/evil.example\` acts like \`//evil.example\`)
          becomes \`#\`, and so does any other url, such as \`javascript:\`, \`data:\`, \`//evil.example\` or one with leading spaces.
        - Both HREF and TEXT are escaped with the five-entity HTML escaper (\`&\` first, then \`<\`, \`>\`, \`"\`, \`'\`), because
          escaping matters inside an attribute too.
      `,
      fn: 'renderLink',
      cases: [
        { args: [{ url: 'https://example.com/a?x=1&y=2', text: 'Docs' }], expect: '<a href="https://example.com/a?x=1&amp;y=2">Docs</a>' },
        { args: [{ url: 'javascript:alert(1)', text: '<b>win</b>' }], expect: '<a href="#">&lt;b&gt;win&lt;/b&gt;</a>' },
        {
          args: [{ url: 'https://x.example/" onmouseover="steal()', text: 'hi' }],
          expect: '<a href="https://x.example/&quot; onmouseover=&quot;steal()">hi</a>',
        },
        { args: [{ url: ' JavaScript:alert(1)', text: 'x' }], expect: '<a href="#">x</a>' },
        { args: [{ url: '/settings', text: "Tom's page" }], expect: '<a href="/settings">Tom&#39;s page</a>' },
        { args: [{ url: '//evil.example', text: 'x' }], expect: '<a href="#">x</a>' },
        { args: [{ url: '/\t/evil.example', text: 'x' }], expect: '<a href="#">x</a>' },
        { args: [{ url: '/\\evil.example', text: 'x' }], expect: '<a href="#">x</a>' },
        { args: [{ url: 'HTTPS://EXAMPLE.COM', text: 'x' }], expect: '<a href="HTTPS://EXAMPLE.COM">x</a>' },
      ],
      starter: code`
        function escapeHtml(s) {
          // your escaper here
        }

        export function renderLink(link) {
          // 1) allowlist the url scheme (else '#')  2) escape href and text  3) assemble
        }
      `,
      solution: code`
        function escapeHtml(s) {
          return s
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
            .replaceAll("'", '&#39;');
        }

        function safeHref(url) {
          if (/[\\x00-\\x1f\\x7f\\\\]/.test(url)) return '#';
          const lower = url.toLowerCase();
          if (lower.startsWith('https://') || lower.startsWith('http://')) return url;
          if (url.startsWith('/') && !url.startsWith('//')) return url;
          return '#';
        }

        export function renderLink(link) {
          return '<a href="' + escapeHtml(safeHref(link.url)) + '">' + escapeHtml(link.text) + '</a>';
        }
      `,
      hints: [
        'Escaping alone does not stop javascript:alert(1), which contains no special characters. The scheme needs an allowlist.',
        'Lowercase a copy of the url for the scheme check, but output the original url.',
        'The third case breaks out of the attribute with a double quote, which is why the href is escaped as well.',
      ],
      explanation:
        'The comment challenge put untrusted text into element content, where escaping is the whole defense. An href is a different context and needs two defenses: escaping stops quote breakout (the onmouseover payload), and a scheme allowlist stops javascript: URLs, which are dangerous without containing any special characters. Allowlisting http(s) and single-slash paths, rather than blocklisting "javascript:", also rejects case and whitespace tricks such as " JavaScript:" and protocol-relative //evil.example.',
    }),
    fnEx({
      slug: 'render-comment',
      title: 'Challenge: safe comment renderer',
      difficulty: 3,
      skills: ['injection-defense'],
      prompt: code`
        Export \`renderComment(comment)\` where comment is \`{ author, body }\` (both strings, stored raw).
        Return the HTML string:

            <article><h3>AUTHOR</h3><p>BODY</p></article>

        with AUTHOR and BODY escaped using the full five-entity HTML escaper
        (\`&\` → \`&amp;\` first, then \`<\` → \`&lt;\`, \`>\` → \`&gt;\`, \`"\` → \`&quot;\`, \`'\` → \`&#39;\`).
        No whitespace beyond what the template shows. Write the escaper yourself inside the module.
      `,
      fn: 'renderComment',
      cases: [
        { args: [{ author: 'Ada', body: 'Great post' }], expect: '<article><h3>Ada</h3><p>Great post</p></article>' },
        {
          args: [{ author: 'Mallory<img src=x>', body: 'click <a href="evil">here</a> & win' }],
          expect: '<article><h3>Mallory&lt;img src=x&gt;</h3><p>click &lt;a href=&quot;evil&quot;&gt;here&lt;/a&gt; &amp; win</p></article>',
        },
        { args: [{ author: 'A&B', body: '5 &lt; 7?' }], expect: '<article><h3>A&amp;B</h3><p>5 &amp;lt; 7?</p></article>' },
      ],
      starter: code`
        function escapeHtml(s) {
          // your escaper here
        }

        export function renderComment(comment) {
          // build the article string from ESCAPED author and body
        }
      `,
      solution: code`
        function escapeHtml(s) {
          return s
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
            .replaceAll("'", '&#39;');
        }

        export function renderComment(comment) {
          return '<article><h3>' + escapeHtml(comment.author) + '</h3><p>' + escapeHtml(comment.body) + '</p></article>';
        }
      `,
      hints: [
        'Escape each field independently, then assemble — never escape the assembled template (your own tags would be destroyed).',
        'The third case proves the & ordering: stored text "5 &lt; 7?" must come out as "5 &amp;lt; 7?".',
      ],
      explanation:
        'The structure of the defense: YOUR markup is written as literal, trusted template text; THEIR text passes through the escaper on its way in. The already-escaped-looking body in case three is the subtle one — it is raw text that merely resembles an entity, so a correct renderer re-escapes it; a renderer that tried to be clever and skip "already escaped" text would be exploitable.',
    }),
    fnEx({
      slug: 'csp-problems',
      title: 'Review a Content-Security-Policy',
      difficulty: 2,
      tier: 'core',
      skills: ['injection-defense'],
      prompt: code`
        Before a release you lint the CSP header. Export \`cspProblems(header)\` returning the problem codes that apply, in this order:

        1. \`'no-script-src'\`: neither \`script-src\` nor \`default-src\` is present.
        2. \`'unsafe-inline'\`: the effective script sources (\`script-src\`, else \`default-src\`) contain \`'unsafe-inline'\` and no \`'nonce-…'\` or \`'sha256-…'\` source (browsers ignore unsafe-inline when a nonce or hash is present).
        3. \`'unsafe-eval'\`: the effective script sources contain \`'unsafe-eval'\`.
        4. \`'wildcard-script'\`: the effective script sources contain \`*\`, \`https:\`, \`http:\` or \`data:\`.
        5. \`'object-src'\`: the effective object sources (\`object-src\`, else \`default-src\`) are not exactly \`'none'\`.
        6. \`'base-uri'\`: \`base-uri\` (it has no fallback) is missing or is neither \`'none'\` nor \`'self'\`.

        Directives are separated by \`;\`; the first token is the name (case-insensitive), the rest are sources (compare them lower-cased). If a directive appears twice, the first one wins.
      `,
      fn: 'cspProblems',
      cases: [
        { args: ["default-src 'self'; script-src 'self' 'nonce-r4nd0m'; object-src 'none'; base-uri 'none'"], expect: [] },
        { args: ["script-src 'self' 'unsafe-inline'"], expect: ['unsafe-inline', 'object-src', 'base-uri'] },
        { args: ["default-src 'self'; script-src 'self' 'nonce-abc' 'unsafe-inline'; object-src 'none'; base-uri 'self'"], expect: [] },
        { args: ["default-src *; object-src 'none'; base-uri 'none'"], expect: ['wildcard-script'] },
        { args: ["img-src 'self'"], expect: ['no-script-src', 'object-src', 'base-uri'] },
        { args: ["default-src 'none'; script-src 'self' https: 'unsafe-eval'; base-uri 'none'"], expect: ['unsafe-eval', 'wildcard-script'] },
        { args: ["SCRIPT-SRC 'self'; Object-Src 'NONE'; base-uri 'none'"], expect: [] },
        { args: ["script-src 'self'; script-src *; object-src 'none'; base-uri 'none'"], expect: [] },
        { args: ["default-src 'self'; script-src 'self' 'sha256-abc=' 'unsafe-inline'; object-src 'self'; base-uri https://cdn.example"], expect: ['object-src', 'base-uri'] },
      ],
      starter: code`
        export function cspProblems(header) {
          // parse into a Map of directive -> sources (first wins), then run the six checks in order
        }
      `,
      solution: code`
        export function cspProblems(header) {
          const directives = new Map();
          for (const part of header.split(';')) {
            const [name, ...sources] = part.trim().split(/\\s+/).filter(Boolean);
            if (!name) continue;
            const key = name.toLowerCase();
            if (!directives.has(key)) directives.set(key, sources.map((s) => s.toLowerCase()));
          }
          const script = directives.get('script-src') ?? directives.get('default-src');
          const object = directives.get('object-src') ?? directives.get('default-src');
          const base = directives.get('base-uri');
          const problems = [];
          if (!script) problems.push('no-script-src');
          const s = script ?? [];
          const hasNonceOrHash = s.some((x) => x.startsWith("'nonce-") || x.startsWith("'sha256-"));
          if (s.includes("'unsafe-inline'") && !hasNonceOrHash) problems.push('unsafe-inline');
          if (s.includes("'unsafe-eval'")) problems.push('unsafe-eval');
          if (s.some((x) => ['*', 'https:', 'http:', 'data:'].includes(x))) problems.push('wildcard-script');
          if (!(object && object.length === 1 && object[0] === "'none'")) problems.push('object-src');
          if (!(base && base.length === 1 && ["'none'", "'self'"].includes(base[0]))) problems.push('base-uri');
          return problems;
        }
      `,
      hints: [
        'Build a Map first; `Map#has` makes "first one wins" a one-line rule.',
        'The effective script list is `script-src ?? default-src`; `base-uri` has no fallback.',
        'A nonce or a sha256 hash disables unsafe-inline in modern browsers, so only flag it when neither is there.',
      ],
      explanation:
        'This is the review a CSP evaluator does: is there a script policy at all, can injected inline script or eval run, can any host serve script, and are the two classic bypasses (plugins via object-src, an injected <base>) closed? Lowercasing sources makes `\'NONE\'` count, and first-wins matches how browsers treat a repeated directive.',
    }),
    domEx({
      slug: 'render-comments-dom',
      title: 'Render comments with textContent',
      html: '<ul id="comments"></ul>',
      prompt: 'Export `renderComments(comments)`. Replace the contents of `#comments` with one `<li>` per comment `{ author, body }`: a `<strong>` holding the author, followed by the text `: ` and the body. Build the nodes with `createElement` and `textContent` (or text nodes) so that markup in a comment shows as text and never becomes an element. Calling it again replaces the old list.',
      solution: code`
        export function renderComments(comments) {
          const list = document.querySelector('#comments');
          const items = comments.map(({ author, body }) => {
            const li = document.createElement('li');
            const strong = document.createElement('strong');
            strong.textContent = author;
            li.append(strong, ': ' + body);
            return li;
          });
          list.replaceChildren(...items);
        }
      `,
      tests: [
        { name: 'renders one item per comment', code: `
          assert.equal(typeof mod.renderComments, 'function', 'export a function named renderComments');
          mod.renderComments([{ author: 'Ada', body: 'Great post' }, { author: 'Grace', body: 'Agreed' }]);
          const items = getAllByRole('listitem');
          assert.equal(items.length, 2);
          assert.equal(items[0].textContent, 'Ada: Great post');
          assert.equal(items[0].querySelector('strong').textContent, 'Ada');` },
        { name: 'markup in a comment stays text', code: `
          assert.equal(typeof mod.renderComments, 'function', 'export a function named renderComments');
          mod.renderComments([{ author: '<b>Mallory</b>', body: '<img src=x onerror="window.pwned = 1">' }]);
          assert.equal(document.querySelector('#comments img') === null, true, 'the payload became an <img> element');
          assert.equal(document.querySelector('#comments b') === null, true, 'the author became markup');
          assert.equal(getByRole('listitem').textContent, '<b>Mallory</b>: <img src=x onerror="window.pwned = 1">');` },
        { name: 'rendering again replaces the list', code: `
          assert.equal(typeof mod.renderComments, 'function', 'export a function named renderComments');
          mod.renderComments([{ author: 'A', body: '1' }, { author: 'B', body: '2' }]);
          mod.renderComments([{ author: 'C', body: '3' }]);
          assert.equal(getAllByRole('listitem').length, 1);` },
      ],
      hints: ['`li.append(strong, ": " + body)` adds an element and a text node in one call.', '`replaceChildren(...items)` clears and fills the list at once.'],
      explanation: 'In DOM code the safe sink is `textContent` (or text nodes): the browser stores the characters as text, so there is nothing to escape and nothing to forget. `innerHTML` with user text is the DOM version of an unescaped template, and it is exactly what a CSP nonce policy is there to catch.',
      skills: ['injection-defense', 'dom-events'],
    }),
    explainBack({
      slug: 'explain-escape-csp',
      title: 'Explain it: escaping first, CSP second',
      prompt: 'explain why HTML escaping happens at output time in the template, and what a nonce-based Content-Security-Policy adds on top of it.',
      points: [
        ['output-context', 'Store raw text; escape per output context at render time (escaping on input double-escapes and misses other contexts).'],
        ['csp-net', 'CSP is the safety net: an injected script without the per-response nonce does not run, even if one template forgot to escape.'],
      ],
      answer: 'Text is stored raw and escaped when it is rendered, because each context (HTML, attributes, JSON, CSV) needs different handling and escaping on input double-escapes. A strict CSP with a fresh nonce per response is the second layer: if one template forgets, the injected script has no nonce and the browser refuses it.',
      explanation: 'Escaping prevents the injection; CSP limits the damage of the injection you missed. Neither replaces the other.',
      skills: ['injection-defense'],
    }),
  ]
);

export default module_('untrusted-input', 'Untrusted Input: Validate, Escape, CSP', [allowlistLesson, escapeLesson]);
