import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: urls-and-query-strings ----------

const urlsLesson = lesson(
  'urls-and-query-strings',
  'URLs & Query Strings',
  `
## Taking a URL apart without regex

Node (and every browser) ships two classes that make URL handling a solved problem — never parse URLs with string hacking:

\`\`\`js
const u = new URL('https://api.shop.io:8080/products/42?color=red&page=2#reviews');
u.protocol   // 'https:'
u.hostname   // 'api.shop.io'
u.port       // '8080'
u.pathname   // '/products/42'
u.search     // '?color=red&page=2'
u.hash       // '#reviews'
u.searchParams.get('page')   // '2'   ← a STRING, always
\`\`\`

Line by line: the constructor validates and splits the URL once; every component is then a property. The big one is \`searchParams\` — a \`URLSearchParams\` object with \`get\`, \`getAll\`, \`set\`, \`append\`, and \`toString()\`. Two facts to tattoo somewhere:

1. **Every query value is a string.** \`?page=2\` gives you \`'2'\`, not \`2\`. Parse and validate before doing math.
2. \`URLSearchParams\` handles **encoding** for you: \`set('q', 'coffee mug')\` serializes as \`q=coffee+mug\`, and \`get\` decodes it back. Hand-building query strings with \`+\` concatenation is how you get broken links and injection bugs.

### Worked example: pagination with guardrails

\`\`\`js
const params = new URLSearchParams('page=3&perPage=500');
let page = Number.parseInt(params.get('page') ?? '', 10);
if (Number.isNaN(page) || page < 1) page = 1;        // default & floor
let perPage = Number.parseInt(params.get('perPage') ?? '', 10);
if (Number.isNaN(perPage) || perPage < 1) perPage = 20;
if (perPage > 100) perPage = 100;                     // clamp the ceiling!
\`\`\`

Defaults for missing values, a floor of 1, and a ceiling on \`perPage\` — without the clamp, \`?perPage=1000000\` lets any client ask your database for a million rows.

### Common mistakes

- Doing arithmetic on query values without parsing (\`'2' + 1\` → \`'21'\`).
- Forgetting \`get\` returns \`null\` for missing params — feed \`?? ''\` into parseInt rather than the literal string \`'null'\`.
`,
  [
    quiz({
      slug: 'quiz-url-parts',
      prompt: 'In `https://api.shop.io/products?color=red&page=2`, what is the query string?',
      options: ['`/products`', '`color=red&page=2` (after the `?`)', '`api.shop.io`', '`https:`'],
      answer: 1,
      explanation:
        'Everything after the `?` is the query string: ampersand-separated `name=value` pairs carrying options. The path (`/products`) names the resource; the query refines the request (filtering, paging, sorting).',
    }),
    quiz({
      slug: 'quiz-query-types',
      prompt: 'A request arrives with `?page=2`. What is `searchParams.get("page") + 1`?',
      options: ['`3`', "`'21'`", '`NaN`', 'A TypeError'],
      answer: 1,
      explanation:
        "Query values are ALWAYS strings. `'2' + 1` triggers string concatenation, giving `'21'` — the classic silent pagination bug. Parse first: `Number.parseInt(params.get('page'), 10) + 1` is `3`.",
    }),
    quiz({
      slug: 'quiz-encoding',
      prompt: "You need `q=coffee mug&size=XL` in a URL. What is the correct, safe way to build it?",
      options: [
        "`'?q=' + query + '&size=' + size` — plain string concatenation already produces a valid, correctly encoded URL",
        'Use `URLSearchParams` (or `encodeURIComponent`) so spaces, `&`, and `=` inside values are escaped',
        'Replace spaces with underscores first',
        'URLs cannot carry spaces at all, even encoded',
      ],
      answer: 1,
      explanation:
        "If a VALUE contains `&` or `=` (a search for 'fish&chips'), naive concatenation corrupts the whole query string — the server sees extra parameters. `URLSearchParams` escapes every value correctly (space → `+`, `&` → `%26`) and decodes on the way back out.",
    }),
    outputEx({
      slug: 'output-url-parse',
      code: code`
        const u = new URL('https://api.shop.io:8080/products/42?color=red#reviews');
        console.log(u.hostname);
        console.log(u.port);
        console.log(u.pathname);
        console.log(u.searchParams.get('color'));
        console.log(u.searchParams.get('missing'));
      `,
      explanation:
        '`hostname` excludes the port (`host` would include it), `pathname` is just the path, and `searchParams.get` returns the decoded value — or `null` for a parameter that is not there. That trailing `null` is why defensive code writes `params.get(x) ?? fallback`.',
    }),
    outputEx({
      slug: 'output-searchparams-build',
      difficulty: 2,
      code: code`
        const params = new URLSearchParams();
        params.set('q', 'coffee mug');
        params.set('page', '2');
        params.append('tag', 'sale');
        params.append('tag', 'new');
        console.log(params.toString());
        console.log(params.getAll('tag').join(','));
      `,
      hints: ['set replaces; append adds another entry under the same name. Spaces serialize as +.'],
      explanation:
        "`set` writes one value per name; `append` allows repeats — which is how multi-value params like `tag=sale&tag=new` exist. `toString()` percent-encodes everything (space becomes `+` in query strings), and `getAll` is the only way to see every value of a repeated name (`get` returns just the first).",
    }),
    ...variants(
      [
        { slug: 'protocol-of', fn: 'protocolOf', desc: "returns the protocol WITHOUT the trailing colon: `'https://x.io/a'` → `'https'`", cases: [{ args: ['https://x.io/a'], expect: 'https' }, { args: ['http://localhost:3000/'], expect: 'http' }, { args: ['ftp://files.x.io/a.txt'], expect: 'ftp', label: 'non-http protocol' }], sol: "export function protocolOf(urlString) {\n  return new URL(urlString).protocol.slice(0, -1);\n}", nudge: "Let URL do the parsing; its protocol property is nearly what you need.", hint: "URL's .protocol includes the ':' — slice it off.", why: "The URL class reports `'https:'` with the colon (matching the URL grammar). `slice(0, -1)` drops the last character; knowing this quirk saves everyone the `if (protocol === 'https')` bug that never fires." },
        { slug: 'hostname-of', fn: 'hostnameOf', desc: "returns the hostname (no port): `'https://api.x.io:8080/a'` → `'api.x.io'`", cases: [{ args: ['https://api.x.io:8080/a'], expect: 'api.x.io' }, { args: ['https://shop.example.com/'], expect: 'shop.example.com' }, { args: ['http://LOCALHOST:3000/x'], expect: 'localhost', label: 'URL lowercases the hostname' }], sol: 'export function hostnameOf(urlString) {\n  return new URL(urlString).hostname;\n}', nudge: "URL has two similar properties, one with the port and one without.", hint: 'hostname vs host: hostname excludes the port.', why: '`host` is `api.x.io:8080`, `hostname` is just `api.x.io`. Pick deliberately: certificate checks want hostname, connection pooling keys on host.' },
        { slug: 'path-of', fn: 'pathOf', desc: "returns the pathname: `'https://x.io/users/42?f=1'` → `'/users/42'`", cases: [{ args: ['https://x.io/users/42?f=1'], expect: '/users/42' }, { args: ['https://x.io'], expect: '/' }], sol: 'export function pathOf(urlString) {\n  return new URL(urlString).pathname;\n}', hint: '.pathname — note a bare domain still has pathname "/".', why: "Even `https://x.io` has a pathname of `'/'` — the URL class normalizes it. Routers match against exactly this property, with the query already stripped." },
        { slug: 'is-secure', fn: 'isSecure', desc: "returns `true` when the URL uses https: `'https://x.io'` → `true`, `'http://x.io'` → `false`", cases: [{ args: ['https://x.io'], expect: true }, { args: ['http://x.io'], expect: false }, { args: ['HTTPS://x.io/a'], expect: true, label: 'the scheme is case-insensitive' }], sol: "export function isSecure(urlString) {\n  return new URL(urlString).protocol === 'https:';\n}", nudge: "Ask the parsed URL for its scheme rather than checking how the string starts.", hint: "Compare .protocol to 'https:' — WITH the colon.", why: "Comparing against `'https:'` (colon included) is the correct form; comparing to `'https'` silently never matches. Auth cookies and tokens should only ever travel over URLs where this returns true." },
        { slug: 'origin-of', fn: 'originOf', desc: "returns the origin (protocol + host, no path): `'https://api.x.io:8080/users?a=1'` → `'https://api.x.io:8080'`", cases: [{ args: ['https://api.x.io:8080/users?a=1'], expect: 'https://api.x.io:8080' }, { args: ['http://localhost:3000/health'], expect: 'http://localhost:3000' }], sol: 'export function originOf(urlString) {\n  return new URL(urlString).origin;\n}', hint: '.origin is precomputed for you.', why: 'Origin = scheme + host + port, the security boundary of the web: CORS, cookies, and postMessage all compare origins. The URL class computes it so you never assemble it by hand.' },
        { slug: 'query-string-of', fn: 'queryStringOf', desc: "returns the raw query string without the leading `?`, or `''` when there is none: `'https://x.io/a?p=1&q=2'` → `'p=1&q=2'`", cases: [{ args: ['https://x.io/a?p=1&q=2'], expect: 'p=1&q=2' }, { args: ['https://x.io/a'], expect: '' }, { args: ['https://x.io/a?q=a%20b#frag'], expect: 'q=a%20b', label: 'the fragment is not part of the query' }], sol: "export function queryStringOf(urlString) {\n  return new URL(urlString).search.replace(/^\\?/, '');\n}", nudge: "URL exposes the query with its leading '?', or an empty string when there is none.", hint: ".search includes the '?' (or is '' entirely) — strip the prefix.", why: "`.search` is `'?p=1&q=2'` or the empty string; `.searchParams.toString()` would also work and re-encodes canonically. Either way you avoid `split('?')[1]`, which returns `undefined` (not `''`) for query-less URLs." },
        { slug: 'is-valid-url', fn: 'isValidUrl', desc: "returns `true` when the string parses as an absolute URL, `false` otherwise (hint: the `URL` constructor THROWS on invalid input): `'https://x.io'` → `true`, `'not a url'` → `false`", cases: [{ args: ['https://x.io'], expect: true }, { args: ['not a url'], expect: false }, { args: ['/users/42'], expect: false }], sol: 'export function isValidUrl(s) {\n  try {\n    new URL(s);\n    return true;\n  } catch {\n    return false;\n  }\n}', nudge: "The URL constructor rejects bad input by throwing; turn that into a boolean.", hint: 'try/catch around the constructor.', why: 'The URL constructor is also a validator: it throws a TypeError on anything that is not an absolute URL (including bare paths like `/users/42`, which lack a scheme). try/catch converts throw-or-not into a clean boolean — a standard idiom.' },
        { slug: 'file-name-of', fn: 'fileNameOf', desc: "returns the last path segment: `'https://cdn.x.io/img/logo.png?v=2'` → `'logo.png'`; a path of just `'/'` → `''`", cases: [{ args: ['https://cdn.x.io/img/logo.png?v=2'], expect: 'logo.png' }, { args: ['https://x.io/'], expect: '' }, { args: ['https://x.io/docs/guide'], expect: 'guide' }], sol: "export function fileNameOf(urlString) {\n  const segments = new URL(urlString).pathname.split('/');\n  return segments[segments.length - 1];\n}", nudge: "Use only the path part of the URL, so the query and host stay out of it, then take the last piece.", hint: 'Parse, take pathname, split on /, last element.', why: 'Working from `pathname` (not the raw string) means the query string and hash are already gone — `logo.png?v=2` is the bug this approach avoids. The last element after splitting a path ending in `/` is the empty string, which matches the spec here.' },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}(urlString)\` that ${p.desc}. Use the \`URL\` class — no string surgery.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(urlString) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'get-param',
      title: 'Read one query parameter',
      prompt:
        "Export `getParam(urlString, name)` returning the (decoded) value of the query parameter, or `null` when absent. `getParam('https://x.io/s?q=coffee+mug', 'q')` → `'coffee mug'`.",
      fn: 'getParam',
      cases: [
        { args: ['https://x.io/s?q=coffee+mug', 'q'], expect: 'coffee mug' },
        { args: ['https://x.io/s?page=2', 'page'], expect: '2' },
        { args: ['https://x.io/s', 'q'], expect: null },
      ],
      difficulty: 2,
      starter: 'export function getParam(urlString, name) {\n  // your code here\n}\n',
      solution: 'export function getParam(urlString, name) {\n  return new URL(urlString).searchParams.get(name);\n}',
      hints: ["Parsed URLs expose the query as an object you can ask for one parameter by name.", 'Parse the URL, then `.searchParams.get(name)` — it already returns null for misses.'],
      explanation:
        '`get` both decodes (`coffee+mug` → `coffee mug`) and handles absence (returns `null`) — two chores you never want to hand-roll. Notice the returned `\'2\'` for page: still a string, as always.',
    }),
    fnEx({
      slug: 'get-all-params',
      title: 'Repeated parameters',
      prompt:
        "Export `getAllParams(urlString, name)` returning ALL values of a repeated parameter as an array (empty array when absent). `'https://x.io/s?tag=a&tag=b'` with `'tag'` → `['a', 'b']`.",
      fn: 'getAllParams',
      cases: [
        { args: ['https://x.io/s?tag=a&tag=b', 'tag'], expect: ['a', 'b'] },
        { args: ['https://x.io/s?tag=solo', 'tag'], expect: ['solo'] },
        { args: ['https://x.io/s', 'tag'], expect: [] },
      ],
      difficulty: 2,
      starter: 'export function getAllParams(urlString, name) {\n  // your code here\n}\n',
      solution: 'export function getAllParams(urlString, name) {\n  return new URL(urlString).searchParams.getAll(name);\n}',
      hints: ["A parameter can repeat. The usual lookup returns only the first value; there is a method that returns them all.", '`getAll`, not `get` — `get` silently returns only the first value.'],
      explanation:
        'Multi-select filters (`?tag=sale&tag=new`) arrive as repeated parameters. `get` would quietly hand you only `\'sale\'` — a bug that ships because it half-works. `getAll` returns every value, and an empty array (not null) when none exist, which iterates safely.',
    }),
    fnEx({
      slug: 'build-query',
      title: 'Object → query string',
      prompt:
        "Export `buildQuery(params)` that turns a flat object into an encoded query string (no leading `?`) using `URLSearchParams`. `{ q: 'coffee mug', page: 2 }` → `'q=coffee+mug&page=2'`. Keys keep the object's order. Empty object → `''`.",
      fn: 'buildQuery',
      cases: [
        { args: [{ q: 'coffee mug', page: 2 }], expect: 'q=coffee+mug&page=2' },
        { args: [{ 'a&b': 'x=y' }], expect: 'a%26b=x%3Dy' },
        { args: [{}], expect: '' },
      ],
      difficulty: 2,
      starter: 'export function buildQuery(params) {\n  // your code here\n}\n',
      solution: 'export function buildQuery(params) {\n  return new URLSearchParams(params).toString();\n}',
      hints: ["There is a built-in that encodes key/value pairs for you; do not join strings yourself.", 'URLSearchParams accepts a plain object directly; toString() does the encoding.'],
      explanation:
        'One constructor call encodes everything: spaces become `+`, and the second test shows the real payoff — an `&` or `=` INSIDE a key or value gets percent-escaped (`%26`, `%3D`) instead of corrupting the string\'s structure. Numbers are stringified automatically.',
    }),
    fnEx({
      slug: 'add-param',
      title: 'Add a parameter to a URL',
      prompt:
        "Export `addParam(urlString, name, value)` returning the full URL string with that query parameter set (replacing any existing value for the name). `addParam('https://x.io/users', 'page', '2')` → `'https://x.io/users?page=2'`.",
      fn: 'addParam',
      cases: [
        { args: ['https://x.io/users', 'page', '2'], expect: 'https://x.io/users?page=2' },
        { args: ['https://x.io/users?page=1', 'page', '2'], expect: 'https://x.io/users?page=2' },
        { args: ['https://x.io/s?q=a', 'sort', 'name'], expect: 'https://x.io/s?q=a&sort=name' },
      ],
      difficulty: 2,
      starter: 'export function addParam(urlString, name, value) {\n  // your code here\n}\n',
      solution: code`
        export function addParam(urlString, name, value) {
          const u = new URL(urlString);
          u.searchParams.set(name, value);
          return u.toString();
        }
      `,
      hints: ["Parse the URL, change its query parameters, and serialise it again. Replacing differs from adding a second value.", 'Parse → set → toString. `set` replaces, `append` would duplicate.'],
      explanation:
        'The parse→mutate→serialize round trip is the safe way to edit URLs: the class keeps the `?` vs `&` bookkeeping, encoding, and ordering correct. `set` (replace) is what pagination links want — `append` would yield `?page=1&page=2`.',
    }),
    fnEx({
      slug: 'merge-query',
      title: 'Merge parameters into a URL',
      prompt:
        "Export `mergeQuery(urlString, params)` that sets every entry of the `params` object onto the URL's query (overwriting clashes, keeping other existing parameters) and returns the URL string. `mergeQuery('https://x.io/a?page=1&q=t', { page: '2', sort: 'name' })` → `'https://x.io/a?page=2&q=t&sort=name'`.",
      fn: 'mergeQuery',
      cases: [
        { args: ['https://x.io/a?page=1&q=t', { page: '2', sort: 'name' }], expect: 'https://x.io/a?page=2&q=t&sort=name' },
        { args: ['https://x.io/a', { q: 'hi' }], expect: 'https://x.io/a?q=hi' },
        { args: ['https://x.io/a?keep=1', {}], expect: 'https://x.io/a?keep=1' },
      ],
      difficulty: 2,
      starter: 'export function mergeQuery(urlString, params) {\n  // your code here\n}\n',
      solution: code`
        export function mergeQuery(urlString, params) {
          const u = new URL(urlString);
          for (const [name, value] of Object.entries(params)) {
            u.searchParams.set(name, value);
          }
          return u.toString();
        }
      `,
      hints: ['Loop Object.entries(params), calling set for each.', 'set keeps the position of an existing param — new ones append at the end.'],
      explanation:
        'This is the engine behind "change one filter, keep the rest" UI links: existing parameters survive, overridden ones update in place, new ones append. Note the updated `page` stays FIRST in the output — `set` preserves the original position of a replaced parameter.',
    }),
    fnEx({
      slug: 'has-param',
      title: 'Is a parameter present?',
      prompt:
        "Export `hasParam(urlString, name)` → `true` when the query parameter exists at all, even with an empty value. `'https://x.io/s?q='` with `'q'` → `true`; `'https://x.io/s'` with `'q'` → `false`.",
      fn: 'hasParam',
      cases: [
        { args: ['https://x.io/s?q=', 'q'], expect: true },
        { args: ['https://x.io/s?q=hi', 'q'], expect: true },
        { args: ['https://x.io/s', 'q'], expect: false },
      ],
      difficulty: 2,
      starter: 'export function hasParam(urlString, name) {\n  // your code here\n}\n',
      solution: 'export function hasParam(urlString, name) {\n  return new URL(urlString).searchParams.has(name);\n}',
      hints: ["'?q=' has a q parameter whose value is empty. Test presence, not truthiness.", '`searchParams.has` — presence, not value.'],
      explanation:
        '`has` answers presence; `get` answers value. The difference shows with `?q=`: present with an empty value — `has` says true while `get` returns `\'\'`. Some APIs treat a present-but-empty param differently from an absent one (e.g. `?fields=` meaning "no fields"), so the distinction earns its own method.',
    }),
    fnEx({
      slug: 'remove-param',
      title: 'Remove a parameter',
      prompt:
        "Export `removeParam(urlString, name)` returning the URL string with that query parameter deleted (all its values); other parameters survive. A URL left with no parameters loses its `?` entirely.",
      fn: 'removeParam',
      cases: [
        { args: ['https://x.io/s?q=a&page=2', 'page'], expect: 'https://x.io/s?q=a' },
        { args: ['https://x.io/s?q=a', 'q'], expect: 'https://x.io/s' },
        { args: ['https://x.io/s?tag=a&tag=b&q=x', 'tag'], expect: 'https://x.io/s?q=x' },
      ],
      difficulty: 2,
      starter: 'export function removeParam(urlString, name) {\n  // your code here\n}\n',
      solution: code`
        export function removeParam(urlString, name) {
          const u = new URL(urlString);
          u.searchParams.delete(name);
          return u.toString();
        }
      `,
      hints: ["Change the parsed URL's searchParams, not the string; URL drops the '?' itself when nothing is left.", 'Parse → searchParams.delete(name) → toString.'],
      explanation:
        '`delete` removes EVERY entry under the name (see the repeated `tag` case) and the URL class tidies up after itself — when the last parameter goes, so does the dangling `?`. Hand-rolled string surgery gets both of those wrong on the first try.',
    }),
    fnEx({
      slug: 'resolve-url',
      title: 'Resolve a path against a base',
      prompt:
        "Export `resolveUrl(base, path)` using the two-argument `URL` constructor — `new URL(path, base)` — to resolve a (possibly relative) path against a base URL, returning the full string. `resolveUrl('https://api.x.io/v1/users', '/health')` → `'https://api.x.io/health'`.",
      fn: 'resolveUrl',
      cases: [
        { args: ['https://api.x.io/v1/users', '/health'], expect: 'https://api.x.io/health' },
        { args: ['https://api.x.io/v1/', 'users'], expect: 'https://api.x.io/v1/users' },
        { args: ['https://api.x.io/v1/users', 'https://other.io/x'], expect: 'https://other.io/x' },
      ],
      difficulty: 2,
      starter: 'export function resolveUrl(base, path) {\n  // your code here\n}\n',
      solution: 'export function resolveUrl(base, path) {\n  return new URL(path, base).toString();\n}',
      hints: ["Let URL resolve the relative path against the base; the base goes in the second argument.", 'The URL constructor takes (relativeOrAbsolute, base).'],
      explanation:
        "The second constructor argument makes URL a resolver with browser-identical rules: a leading `/` replaces the whole path, a bare name appends to the directory, and an absolute URL ignores the base entirely (third case — a classic open-redirect gotcha to be aware of). API clients use this to combine a configured base URL with endpoint paths.",
    }),
    fnEx({
      slug: 'parse-pagination',
      title: 'Pagination with defaults & clamping',
      prompt: code`
        Export \`parsePagination(queryString)\` taking a raw query string (no \`?\`, may be \`''\`) and returning \`{ page, perPage }\` as NUMBERS:
        - \`page\`: from the \`page\` param; default 1; anything non-numeric or < 1 → 1.
        - \`perPage\`: from the \`perPage\` param; default 20; non-numeric or < 1 → 20; **clamped to at most 100**.
        Parse with \`Number.parseInt(value, 10)\` via \`new URLSearchParams(queryString)\`.
      `,
      fn: 'parsePagination',
      cases: [
        { args: ['page=3&perPage=50'], expect: { page: 3, perPage: 50 } },
        { args: [''], expect: { page: 1, perPage: 20 } },
        { args: ['page=abc&perPage=0'], expect: { page: 1, perPage: 20 } },
        { args: ['perPage=100000'], expect: { page: 1, perPage: 100 } },
        { args: ['page=-2'], expect: { page: 1, perPage: 20 } },
      ],
      difficulty: 2,
      starter: 'export function parsePagination(queryString) {\n  // your code here\n}\n',
      solution: code`
        export function parsePagination(queryString) {
          const params = new URLSearchParams(queryString);
          let page = Number.parseInt(params.get('page') ?? '', 10);
          if (Number.isNaN(page) || page < 1) page = 1;
          let perPage = Number.parseInt(params.get('perPage') ?? '', 10);
          if (Number.isNaN(perPage) || perPage < 1) perPage = 20;
          if (perPage > 100) perPage = 100;
          return { page, perPage };
        }
      `,
      hints: [
        "get() can return null — feed `?? ''` into parseInt so you get NaN, not a crash.",
        'Validate each number: NaN or below 1 falls back to the default.',
        'The ceiling on perPage is separate from the default — clamp AFTER defaulting.',
      ],
      explanation:
        'Every list endpoint you ever build runs this exact gauntlet: default the missing, floor the nonsense, cap the greedy. The `perPage` ceiling is a genuine security control — without it, `?perPage=10000000` is a one-line denial-of-service on your database. Parse, validate, clamp: in that order.',
    }),
    fnEx({
      slug: 'parse-sort',
      title: 'Parse a sort parameter',
      prompt:
        "Export `parseSort(value)` for sort params in the `'-'`-prefix convention: `'name'` → `{ field: 'name', dir: 'asc' }`, `'-createdAt'` → `{ field: 'createdAt', dir: 'desc' }`. `null`, `undefined`, or `''` → `null`.",
      fn: 'parseSort',
      cases: [
        { args: ['name'], expect: { field: 'name', dir: 'asc' } },
        { args: ['-createdAt'], expect: { field: 'createdAt', dir: 'desc' } },
        { args: [''], expect: null },
        { args: [null], expect: null },
      ],
      difficulty: 2,
      starter: 'export function parseSort(value) {\n  // your code here\n}\n',
      solution: code`
        export function parseSort(value) {
          if (typeof value !== 'string' || value === '') return null;
          if (value.startsWith('-')) {
            return { field: value.slice(1), dir: 'desc' };
          }
          return { field: value, dir: 'asc' };
        }
      `,
      hints: ['Guard the empty cases first.', "startsWith('-') decides the direction; slice(1) removes the prefix."],
      explanation:
        'The `-prefix` convention (`?sort=-createdAt` for newest-first) is widespread — JSON:API standardized it. Converting the string into a `{ field, dir }` object at the edge means the sorting code deeper in never re-parses strings; it consumes structured data.',
    }),
    codeEx({
      slug: 'build-list-url',
      title: 'Challenge: canonical list URL',
      prompt: code`
        Export \`buildListUrl(base, options)\` where \`base\` is an absolute URL with no query string and \`options\` is \`{ page, perPage, filters }\` (all optional; \`filters\` is a flat object).
        Build the URL's query in this exact order:
        1. \`page\` — always present; default 1
        2. \`perPage\` — always present; default 20, clamped to at most 100
        3. each filter, in **alphabetical key order**, skipping entries whose value is \`null\`, \`undefined\`, or \`''\`
        Return the full URL string.

        Example: \`buildListUrl('https://api.shop.io/products', { page: 2, filters: { color: 'red', brand: 'acme' } })\` →
        \`'https://api.shop.io/products?page=2&perPage=20&brand=acme&color=red'\`
      `,
      difficulty: 3,
      starter: 'export function buildListUrl(base, options) {\n  // your code here\n}\n',
      solution: code`
        export function buildListUrl(base, options) {
          const { page = 1, perPage = 20, filters = {} } = options;
          const u = new URL(base);
          u.searchParams.set('page', String(page));
          u.searchParams.set('perPage', String(Math.min(perPage, 100)));
          for (const key of Object.keys(filters).sort()) {
            const value = filters[key];
            if (value === null || value === undefined || value === '') continue;
            u.searchParams.set(key, value);
          }
          return u.toString();
        }
      `,
      tests: [
        {
          name: 'filters sorted alphabetically',
          code: "assert.equal(typeof mod.buildListUrl, 'function', 'export buildListUrl'); assert.equal(mod.buildListUrl('https://api.shop.io/products', { page: 2, filters: { color: 'red', brand: 'acme' } }), 'https://api.shop.io/products?page=2&perPage=20&brand=acme&color=red');",
        },
        { name: 'all defaults', code: "assert.equal(mod.buildListUrl('https://api.shop.io/products', {}), 'https://api.shop.io/products?page=1&perPage=20');" },
        { name: 'perPage clamped', code: "assert.equal(mod.buildListUrl('https://x.io/a', { perPage: 5000 }), 'https://x.io/a?page=1&perPage=100');" },
        { name: 'empty filter values skipped', code: "assert.equal(mod.buildListUrl('https://x.io/a', { filters: { q: '', status: 'open' } }), 'https://x.io/a?page=1&perPage=20&status=open');" },
        { name: 'encodes filter values', code: "assert.equal(mod.buildListUrl('https://x.io/a', { filters: { q: 'coffee mug' } }), 'https://x.io/a?page=1&perPage=20&q=coffee+mug');" },
      ],
      hints: [
        'Destructure options with defaults: `const { page = 1, perPage = 20, filters = {} } = options;`',
        'Set page and perPage first, then loop `Object.keys(filters).sort()`.',
        'Skip null/undefined/empty-string filter values — but 0 would be legitimate.',
      ],
      explanation:
        'Deterministic ordering (fixed params first, filters alphabetized) makes URLs *canonical*: the same logical query always serializes identically, so caches hit, logs group, and tests compare equal. Skipping empty values keeps UI-generated URLs clean — a blank search box should not emit `q=`. This function is the mirror image of `parsePagination`: one builds what the other guards against.',
    }),
  ]
);

// ---------- Lesson: rest-resource-design ----------

const restDesignLesson = lesson(
  'rest-resource-design',
  'Designing Resource URLs',
  `
## Nouns, not verbs

REST URL design has one core move: model your data as **resources** (nouns), let the **method** carry the verb. The grid for one resource:

| intent            | method + route        |
|-------------------|-----------------------|
| list users        | \`GET /users\`        |
| read one          | \`GET /users/42\`     |
| create            | \`POST /users\`       |
| replace           | \`PUT /users/42\`     |
| partial update    | \`PATCH /users/42\`   |
| delete            | \`DELETE /users/42\`  |

Conventions that make APIs guessable:

- **Plural nouns** for collections: \`/users\`, not \`/user\`. The collection route and the item route share a prefix: \`/users\` and \`/users/42\`.
- **No verbs in paths.** \`/getUsers\`, \`/users/42/delete\` — the method already says it. A verb in the URL is usually a sign something is modeled wrong.
- **Nest for ownership, one level:** \`/posts/10/comments\` reads "comments OF post 10". Deeper nesting (\`/users/1/posts/10/comments/5\`) gets brittle — once a resource has its own ID, you can address it top-level: \`/comments/5\`.
- **Filters, sorting, paging live in the query string**, never in the path: \`GET /users?role=admin&page=2\`, not \`/users/admins/page/2\`.

### Worked example

\`\`\`js
// "give me page 2 of the active projects of team 7, newest first"
GET /teams/7/projects?status=active&page=2&sort=-createdAt
\`\`\`

Read it inside-out: the *path* pins down which collection (projects belonging to team 7); the *query* refines the view of it (filter, page, order). Identity in the path, options in the query — that split answers 90% of design questions.

### Common mistakes

- \`POST /users/42\` to update — POST on an ITEM route is nonstandard; use PUT/PATCH.
- Encoding filters into the path (\`/users/active\`) — now \`/users/:id\` and \`/users/active\` collide. (Is "active" an ID?)
`,
  [
    quiz({
      slug: 'quiz-plural-nouns',
      prompt: 'Which route follows REST conventions for reading a single product?',
      options: ['`GET /getProduct?id=42`', '`GET /products/42`', '`POST /product/fetch` with `{ id: 42 }`', '`GET /product/42`'],
      answer: 1,
      explanation:
        'Plural collection noun + item id: `/products/42`. The verb lives in the method (GET), not the path. The singular `/product/42` half-works but breaks the symmetry with the collection route `/products` — pick plural and stay consistent.',
    }),
    quiz({
      slug: 'quiz-no-verbs',
      prompt: 'A code review flags the route `POST /orders/42/cancel`. Under strict resource thinking, what is the most RESTful redesign?',
      options: [
        'Keep it — verbs are fine for actions',
        'Model the cancellation as data: `PATCH /orders/42` with `{ status: "cancelled" }` (or POST to a sub-resource like /orders/42/cancellation)',
        '`DELETE /orders/42` — cancelling is deleting',
        '`GET /orders/42/cancel` so it is idempotent',
      ],
      answer: 1,
      explanation:
        'Cancelling is a state change on the order — express it as data with PATCH, or as creating a cancellation sub-resource. DELETE would claim the order ceases to exist (it does not; cancelled orders still show in history), and GET must never mutate. (Pragmatic APIs do ship action routes — but know which rule you are bending.)',
    }),
    quiz({
      slug: 'quiz-nesting',
      prompt: 'Which URL best expresses "the comments of post 10"?',
      options: ['`/comments?post=10`', '`/posts/10/comments`', 'Both are reasonable; nesting expresses ownership most directly', '`/posts/comments/10`'],
      answer: 2,
      explanation:
        'Both occur in good APIs: nesting (`/posts/10/comments`) makes the ownership relationship part of the resource identity; a top-level collection with a filter (`/comments?post=10`) scales better when comments are also addressed independently. `/posts/comments/10` is the one that means nothing — is 10 a post or a comment?',
    }),
    quiz({
      slug: 'quiz-deep-nesting',
      prompt: 'You find yourself writing `GET /users/1/posts/10/comments/5/reactions/9`. What is the standard advice?',
      options: [
        'Fine — more context is always better',
        'Once a resource has a globally unique ID, address it top-level: `GET /reactions/9`. Nest at most one level',
        'Use query params instead: `GET /?type=reaction&id=9`',
        'Collapse the IDs: `GET /reactions/1-10-5-9`',
      ],
      answer: 1,
      explanation:
        "Comment 5's identity does not depend on knowing it came via user 1 and post 10 — the extra path segments add places to be wrong (what if post 10 is not comment 5's post?) and force clients to carry context they may not have. One level of nesting for listing within a parent, flat routes for direct access.",
    }),
    quiz({
      slug: 'quiz-filter-placement',
      prompt: 'Where do the "only admins, sorted by name, page 3" options belong for the users collection?',
      options: [
        '`GET /users/admins/by-name/3`',
        '`GET /users?role=admin&sort=name&page=3`',
        '`POST /users/search` with a JSON body, always',
        '`GET /admin-users-page-3`',
      ],
      answer: 1,
      explanation:
        'Views of a collection — filtering, sorting, paging — are query parameters on the collection route. Path segments would make every combination its own route and collide with `/users/:id` (is "admins" an id?). POST /search is a pragmatic escape hatch for giant queries, not the default.',
    }),
    quiz({
      slug: 'quiz-post-on-item',
      prompt: 'Which method + route pair is conventionally WRONG?',
      options: [
        '`POST /users` to create',
        '`PATCH /users/42` to update the email',
        '`POST /users/42` to update the email',
        '`DELETE /users/42` to remove',
      ],
      answer: 2,
      explanation:
        'POST targets the collection to create a member; updates to an existing item are PUT (full) or PATCH (partial). `POST /users/42` is the odd one: the resource already exists, so "create" semantics do not apply.',
    }),
    ...variants(
      [
        { slug: 'quiz-url-comment', q: 'The URL for comment 5 of post 10 (nested style)?', options: ['/posts/10/comments/5', '/comments/5/posts/10', '/posts/comments/10/5', '/post/10/comment/5'], a: 0, why: 'Parent collection, parent id, child collection, child id — the nesting order mirrors ownership, and both nouns stay plural.' },
        { slug: 'quiz-url-create-nested', q: 'The route to CREATE a comment on post 10?', options: ['POST /posts/10/comments', 'POST /comments/10', 'PUT /posts/10/comments', 'POST /posts/10/comments/new'], a: 0, why: 'POST to the (nested) collection — the server will assign the new comment its ID. `/new` is a verb-ish leftover from server-rendered forms, not an API resource.' },
        { slug: 'quiz-url-list-filtered', q: "List a user 7's unread notifications?", options: ['GET /users/7/notifications?read=false', 'GET /users/7/unread-notifications', 'GET /notifications/unread/7', 'POST /users/7/notifications/filter-unread'], a: 0, why: 'The collection is `/users/7/notifications`; "unread" is a view of it, so it rides in the query string. A dedicated `/unread-notifications` route would multiply endlessly (unread? archived? flagged?).' },
      ],
      (p) =>
        quiz({
          slug: p.slug,
          title: 'Design the route',
          prompt: p.q,
          options: p.options,
          answer: p.a,
          difficulty: 1,
          explanation: p.why,
        })
    ),
    quiz({
      slug: 'quiz-versioning',
      prompt: 'Where do most production APIs put their version?',
      options: [
        'In the path: `/v1/users` — simple, visible, cache- and log-friendly',
        'In a query param: `/users?version=1`',
        'They re-release on a new domain per version',
        'Versioning is unnecessary if you design the resources well from day one',
      ],
      answer: 0,
      explanation:
        'Header-based versioning (`Accept: application/vnd.api.v1+json`) is the purist answer, but the path prefix won in practice: it is visible in logs, trivially routable, and impossible to forget. Either way, the point stands — breaking changes need SOME versioning seam, because you cannot update every client the day you deploy.',
    }),
    quiz({
      slug: 'quiz-singleton',
      prompt: 'Your API needs "the currently authenticated user\'s own profile". Which route is the common convention?',
      options: [
        '`GET /users/me` (or `GET /me`) — a singleton alias resolved from the auth token',
        '`GET /users?id=self`',
        '`POST /whoami` with the token in the body',
        'The client should remember its own user id from login and always call `/users/:id`',
      ],
      answer: 0,
      explanation:
        "`/me` (or `/users/me`) is a singleton resource: the identity comes from the Authorization header, not the path. Making clients track their own id (option 4) works until the token is all they have — right after login. The alias also lets the server enforce 'you can only see yourself' naturally.",
    }),
    quiz({
      slug: 'quiz-405',
      prompt: 'A client sends `PATCH /health` but that route only supports GET. The most precise status code?',
      options: ['400 Bad Request', '404 Not Found', '405 Method Not Allowed', '501 Not Implemented'],
      answer: 2,
      explanation:
        'The PATH exists, the METHOD is not supported on it — that is exactly 405 Method Not Allowed (ideally with an `Allow: GET` header listing what works). 404 would lie about the resource existing; 400 would blame the request body.',
    }),
    fnEx({
      slug: 'pluralize-resource',
      title: 'Pluralize a resource name',
      prompt:
        "Export `pluralizeResource(noun)` for route building: ends with `'y'` → replace with `'ies'` (`'category'` → `'categories'`); already ends with `'s'` → unchanged; otherwise append `'s'`.",
      fn: 'pluralizeResource',
      cases: [
        { args: ['user'], expect: 'users' },
        { args: ['category'], expect: 'categories' },
        { args: ['users'], expect: 'users' },
        { args: ['box'], expect: 'boxs' },
      ],
      difficulty: 2,
      starter: 'export function pluralizeResource(noun) {\n  // your code here\n}\n',
      solution: code`
        export function pluralizeResource(noun) {
          if (noun.endsWith('s')) return noun;
          if (noun.endsWith('y')) return noun.slice(0, -1) + 'ies';
          return noun + 's';
        }
      `,
      hints: ["Three rules, and order matters: a noun already ending in 's' must not get another one.", 'Three cases, checked with endsWith; order matters — check the s-case first.'],
      explanation:
        "Yes, `'box'` → `'boxs'` is wrong English — deliberately. Real pluralizers (Rails' Inflector) carry hundreds of rules and still keep an exceptions table; route helpers settle for cheap-and-predictable because a route named `/boxs` is merely ugly, while an *unpredictable* route name breaks clients. Know where approximation is acceptable.",
    }),
    fnEx({
      slug: 'action-route',
      title: 'Action → concrete route',
      prompt:
        "Export `actionRoute(action, resource, id)` returning `{ method, path }` for the five CRUD actions with a CONCRETE id substituted: `actionRoute('get', 'users', 42)` → `{ method: 'GET', path: '/users/42' }`; `'list'` and `'create'` ignore the id and target `'/users'`. Actions: list→GET collection, get→GET item, create→POST collection, update→PATCH item, remove→DELETE item. Unknown action → `null`.",
      fn: 'actionRoute',
      cases: [
        { args: ['get', 'users', 42], expect: { method: 'GET', path: '/users/42' } },
        { args: ['list', 'users', null], expect: { method: 'GET', path: '/users' } },
        { args: ['create', 'todos', null], expect: { method: 'POST', path: '/todos' } },
        { args: ['update', 'todos', 'a1'], expect: { method: 'PATCH', path: '/todos/a1' } },
        { args: ['remove', 'todos', 7], expect: { method: 'DELETE', path: '/todos/7' } },
        { args: ['teleport', 'todos', 7], expect: null },
      ],
      difficulty: 2,
      starter: 'export function actionRoute(action, resource, id) {\n  // your code here\n}\n',
      solution: code`
        export function actionRoute(action, resource, id) {
          const collection = \`/\${resource}\`;
          const item = \`/\${resource}/\${id}\`;
          const table = {
            list: { method: 'GET', path: collection },
            get: { method: 'GET', path: item },
            create: { method: 'POST', path: collection },
            update: { method: 'PATCH', path: item },
            remove: { method: 'DELETE', path: item },
          };
          return table[action] ?? null;
        }
      `,
      hints: ['Same table as crudRoutes, but with the real id baked into the item path.', 'Build both paths once, then look the action up.'],
      explanation:
        'This is `crudRoutes` one step closer to the wire: instead of the `:id` placeholder, the actual id is interpolated, producing something a client could send right now. API client libraries generate requests from exactly this kind of action table — the convention is so regular that the code writes itself.',
    }),
    fnEx({
      slug: 'is-conventional-route',
      title: 'Route convention linter',
      prompt: code`
        Export \`isConventionalRoute(path)\` → \`true\` when a path follows the course conventions:
        - starts with \`'/'\`
        - every ODD-positioned segment (1st, 3rd, ... — the resource names) is all lowercase letters (a-z only)
        - no segment equals one of the verbs \`'get'\`, \`'create'\`, \`'update'\`, \`'delete'\`, \`'new'\`, \`'edit'\`
        - \`'/'\` alone is conventional.
        \`'/users/42/posts'\` → \`true\`; \`'/getUsers'\` → \`false\` (uppercase); \`'/users/42/edit'\` → \`false\` (verb).
      `,
      fn: 'isConventionalRoute',
      cases: [
        { args: ['/users/42/posts'], expect: true },
        { args: ['/getUsers'], expect: false },
        { args: ['/users/42/edit'], expect: false },
        { args: ['users'], expect: false },
        { args: ['/'], expect: true },
        { args: ['/api2/users'], expect: false },
      ],
      difficulty: 3,
      starter: 'export function isConventionalRoute(path) {\n  // your code here\n}\n',
      solution: code`
        export function isConventionalRoute(path) {
          if (!path.startsWith('/')) return false;
          const segments = path.split('/').filter((s) => s !== '');
          const verbs = ['get', 'create', 'update', 'delete', 'new', 'edit'];
          for (let i = 0; i < segments.length; i++) {
            if (verbs.includes(segments[i])) return false;
            if (i % 2 === 0 && !/^[a-z]+$/.test(segments[i])) return false;
          }
          return true;
        }
      `,
      hints: [
        'Split into non-empty segments; even INDEXES (0, 2, ...) are the resource positions.',
        'Two checks per segment: the verb ban applies to all, the lowercase-letters rule only to resource positions.',
        'The regex /^[a-z]+$/ tests "all lowercase letters".',
      ],
      explanation:
        'Index parity does the heavy lifting again: positions 0, 2, 4... are resource names (held to naming rules), odd positions are ids (anything goes — `42`, `a1`, uuids). Encoding your team\'s conventions as an executable check like this — run in CI against the route table — is how conventions survive contact with deadlines.',
    }),
    fnEx({
      slug: 'route-for',
      title: 'routeFor',
      prompt:
        "Export `routeFor(resource, id)` where `resource` is a plural noun: with only a resource → the collection route `'/users'`; with an id (string or number) → the item route `'/users/42'`. An id of `null`/`undefined` means collection.",
      fn: 'routeFor',
      cases: [
        { args: ['users'], expect: '/users' },
        { args: ['users', 42], expect: '/users/42' },
        { args: ['products', 'abc-1'], expect: '/products/abc-1' },
        { args: ['orders', null], expect: '/orders' },
      ],
      difficulty: 2,
      starter: 'export function routeFor(resource, id) {\n  // your code here\n}\n',
      solution: code`
        export function routeFor(resource, id) {
          if (id === null || id === undefined) return \`/\${resource}\`;
          return \`/\${resource}/\${id}\`;
        }
      `,
      hints: ['Check the id against null AND undefined (or `id == null`).', 'Template literals assemble the path.'],
      explanation:
        'The null/undefined check (not truthiness!) matters because an id of `0` is legitimate and must produce `/users/0`, not the collection route. Client SDKs are full of this exact helper — it guarantees every call site builds paths the same way.',
    }),
    fnEx({
      slug: 'nested-route',
      title: 'Nested routes',
      prompt:
        "Export `nestedRoute(parent, parentId, child, childId)` building one-level-nested routes: `nestedRoute('posts', 10, 'comments')` → `'/posts/10/comments'`; with a `childId` → `'/posts/10/comments/5'`. `childId` of `null`/`undefined` means the child collection.",
      fn: 'nestedRoute',
      cases: [
        { args: ['posts', 10, 'comments'], expect: '/posts/10/comments' },
        { args: ['posts', 10, 'comments', 5], expect: '/posts/10/comments/5' },
        { args: ['teams', 'alpha', 'projects', null], expect: '/teams/alpha/projects' },
      ],
      difficulty: 2,
      starter: 'export function nestedRoute(parent, parentId, child, childId) {\n  // your code here\n}\n',
      solution: code`
        export function nestedRoute(parent, parentId, child, childId) {
          const base = \`/\${parent}/\${parentId}/\${child}\`;
          if (childId === null || childId === undefined) return base;
          return \`\${base}/\${childId}\`;
        }
      `,
      hints: ["Build the parent part first; the child id is added only when one is given.", 'Build the three-segment base first, then conditionally append the child id.'],
      explanation:
        'The parent id is mandatory — a nested collection is meaningless without knowing WHOSE children you want — while the child id is optional exactly like in routeFor. Building the base once and appending keeps the two return paths from drifting apart.',
    }),
    fnEx({
      slug: 'is-item-route',
      title: 'Collection or item?',
      prompt:
        "Export `isItemRoute(path)` → `true` when the path addresses a single item, i.e. it has an EVEN number of non-empty segments (`'/users/42'` → 2 segments → `true`; `'/users'` → 1 → `false`; `'/posts/10/comments/5'` → 4 → `true`; `'/posts/10/comments'` → 3 → `false`). `'/'` (0 segments) → `false`.",
      fn: 'isItemRoute',
      cases: [
        { args: ['/users/42'], expect: true },
        { args: ['/users'], expect: false },
        { args: ['/posts/10/comments/5'], expect: true },
        { args: ['/posts/10/comments'], expect: false },
        { args: ['/'], expect: false },
      ],
      difficulty: 2,
      starter: 'export function isItemRoute(path) {\n  // your code here\n}\n',
      solution: code`
        export function isItemRoute(path) {
          const segments = path.split('/').filter((s) => s !== '');
          return segments.length > 0 && segments.length % 2 === 0;
        }
      `,
      hints: ['Split into non-empty segments first.', 'Conventional REST paths alternate collection/id — items have even length.'],
      explanation:
        'In the strict `/collection/id/collection/id` convention, the segment count\'s parity tells you what kind of thing the path names. The `length > 0` guard keeps `/` (the root, zero segments — even!) from being misclassified as an item. Real routers are more flexible, but this parity rule is a great consistency linter for your own API.',
    }),
    fnEx({
      slug: 'parse-route-chain',
      title: 'Parse a route into resources',
      prompt: code`
        Export \`parseRoute(path)\` that reads a conventional REST path as alternating collection/id pairs and returns an array of \`{ resource, id }\` — \`id: null\` when a trailing collection has none.
        - \`'/posts/10/comments/5'\` → \`[{ resource: 'posts', id: '10' }, { resource: 'comments', id: '5' }]\`
        - \`'/posts/10/comments'\` → \`[{ resource: 'posts', id: '10' }, { resource: 'comments', id: null }]\`
        - \`'/'\` → \`[]\`
        Ids stay strings.
      `,
      fn: 'parseRoute',
      cases: [
        { args: ['/posts/10/comments/5'], expect: [{ resource: 'posts', id: '10' }, { resource: 'comments', id: '5' }] },
        { args: ['/posts/10/comments'], expect: [{ resource: 'posts', id: '10' }, { resource: 'comments', id: null }] },
        { args: ['/users'], expect: [{ resource: 'users', id: null }] },
        { args: ['/'], expect: [] },
      ],
      difficulty: 3,
      starter: 'export function parseRoute(path) {\n  // your code here\n}\n',
      solution: code`
        export function parseRoute(path) {
          const segments = path.split('/').filter((s) => s !== '');
          const chain = [];
          for (let i = 0; i < segments.length; i += 2) {
            chain.push({ resource: segments[i], id: segments[i + 1] ?? null });
          }
          return chain;
        }
      `,
      hints: [
        'Split into non-empty segments, then walk them two at a time (`i += 2`).',
        'The id partner may not exist for the last pair — `segments[i + 1] ?? null`.',
      ],
      explanation:
        'Striding the segment array in steps of two converts the path grammar (collection, id, collection, id, ...) into structured data. `segments[i + 1] ?? null` gracefully handles the odd-length case where the final collection has no id. Keeping ids as strings is deliberate — path segments are text, and `\'007\'` must not silently become `7`.',
    }),
    fnEx({
      slug: 'where-does-it-go',
      title: 'Path or query?',
      prompt:
        "Export `whereDoesItGo(kind)` returning `'path'` or `'query'` for a piece of request data: `'identity'` → `'path'`; `'filter'`, `'sort'`, `'pagination'`, `'search'` → `'query'`. Anything else → `'query'` (when unsure, the query string is the safe home).",
      fn: 'whereDoesItGo',
      cases: [
        { args: ['identity'], expect: 'path' },
        { args: ['filter'], expect: 'query' },
        { args: ['sort'], expect: 'query' },
        { args: ['pagination'], expect: 'query' },
        { args: ['search'], expect: 'query' },
        { args: ['anything-else'], expect: 'query' },
      ],
      difficulty: 1,
      starter: 'export function whereDoesItGo(kind) {\n  // your code here\n}\n',
      solution: "export function whereDoesItGo(kind) {\n  return kind === 'identity' ? 'path' : 'query';\n}",
      hints: ['Only one kind of data earns a path segment.'],
      explanation:
        "The entire placement rule compresses to one comparison: identity (WHICH resource) goes in the path; everything describing HOW you want it (filtered, sorted, paged, searched) goes in the query. If you internalize one thing from this lesson, make it this function's one-liner.",
    }),
    codeEx({
      slug: 'crud-routes',
      title: 'Challenge: the full CRUD route table',
      prompt: code`
        Export \`crudRoutes(resource)\` (plural noun in, e.g. \`'users'\`) returning the five standard endpoints:
        \`\`\`
        {
          list:   { method: 'GET',    path: '/users' },
          get:    { method: 'GET',    path: '/users/:id' },
          create: { method: 'POST',   path: '/users' },
          update: { method: 'PATCH',  path: '/users/:id' },
          remove: { method: 'DELETE', path: '/users/:id' },
        }
        \`\`\`
        The \`:id\` is a literal placeholder string (routers substitute it later).
      `,
      difficulty: 3,
      starter: 'export function crudRoutes(resource) {\n  // your code here\n}\n',
      solution: code`
        export function crudRoutes(resource) {
          const collection = \`/\${resource}\`;
          const item = \`/\${resource}/:id\`;
          return {
            list: { method: 'GET', path: collection },
            get: { method: 'GET', path: item },
            create: { method: 'POST', path: collection },
            update: { method: 'PATCH', path: item },
            remove: { method: 'DELETE', path: item },
          };
        }
      `,
      tests: [
        {
          name: 'users route table',
          code: "assert.equal(typeof mod.crudRoutes, 'function', 'export crudRoutes'); assert.deepStrictEqual(mod.crudRoutes('users'), { list: { method: 'GET', path: '/users' }, get: { method: 'GET', path: '/users/:id' }, create: { method: 'POST', path: '/users' }, update: { method: 'PATCH', path: '/users/:id' }, remove: { method: 'DELETE', path: '/users/:id' } });",
        },
        { name: 'works for any resource', code: "assert.deepStrictEqual(mod.crudRoutes('todos').remove, { method: 'DELETE', path: '/todos/:id' });" },
        { name: 'create targets the collection', code: "assert.deepStrictEqual(mod.crudRoutes('posts').create, { method: 'POST', path: '/posts' });" },
      ],
      hints: [
        'Compute the collection path and the item path once, then reference them five times.',
        'Only list and create use the collection path.',
      ],
      explanation:
        'Five endpoints, two distinct paths — computing `collection` and `item` once makes the symmetry visible and typo-proof. This table IS the REST convention; code generators and frameworks like Rails produce exactly this mapping from a single resource name, and in the next course you will feed tables like this into a router.',
    }),
  ]
);

// ---------- Lesson: json-apis ----------

const jsonApisLesson = lesson(
  'json-apis',
  'JSON APIs: Envelopes & Safe Serialization',
  `
## Consistent shapes in, consistent shapes out

A JSON API lives or dies on predictability. Two conventions carry most of the weight:

**1. Envelopes.** Successful responses wrap their payload: \`{ "data": ... }\`. Errors ALWAYS look the same: \`{ "error": { "code": "NOT_FOUND", "message": "user 42 not found" } }\`. One error shape means clients write ONE error handler. The \`code\` is a stable machine-readable token (screaming snake case by convention); the \`message\` is for humans and may change freely.

**2. Serialize deliberately.** Your database rows contain things clients must never see:

\`\`\`js
const row = {
  id: 7,
  name: 'Ada',
  email: 'ada@x.io',
  passwordHash: '$2b$10$N9qo8uLOickgx2ZMRZoMye...',   // NEVER ship this
  failedLogins: 3,                                      // internal
};

function userToPublic(u) {
  return { id: u.id, name: u.name, email: u.email };   // allow-list!
}
\`\`\`

Walk through it: the public shape is built by **picking** the allowed fields, not by deleting the bad ones. An allow-list fails safe — when someone adds a \`resetToken\` column next sprint, it stays private by default. A deny-list (\`delete u.passwordHash\`) fails open: every new sensitive column leaks until someone remembers.

### Common mistakes

- Returning raw DB rows "temporarily". The leak always outlives the TODO comment.
- Error bodies that vary per endpoint (\`{ msg }\` here, \`{ error: "string" }\` there) — clients end up with a zoo of handlers.
- Forgetting \`JSON.stringify\` silently DROPS \`undefined\` values — a field can vanish from the wire without an error.
`,
  [
    quiz({
      slug: 'quiz-envelope-why',
      prompt: 'Why do APIs wrap success payloads in `{ "data": ... }` instead of returning the bare array `[...]`?',
      options: [
        'JSON cannot serialize bare arrays',
        'The envelope leaves room to add siblings later (like `meta` for pagination) without breaking every client',
        'It compresses better',
        'Browsers block bare-array responses',
      ],
      answer: 1,
      explanation:
        'A bare array is a dead end: the day you need to return a total count alongside the items, you must break the shape. `{ data: [...] }` can grow `{ data, meta }` compatibly. (Bare top-level arrays also had a historical XSSI security issue in old browsers — one more reason the convention stuck.)',
    }),
    quiz({
      slug: 'quiz-leak',
      prompt: 'Which strategy for keeping `passwordHash` out of API responses is safest long-term?',
      options: [
        '`delete user.passwordHash` before res.json(user)',
        'Build the response by PICKING allowed fields into a new object (allow-list)',
        'Rename the column to something clients will not guess',
        'Rely on the frontend to not display it',
      ],
      answer: 1,
      explanation:
        'Deny-lists (delete the known-bad) fail open: the next sensitive column — resetToken, stripeCustomerId, internalNotes — leaks by default. An allow-list serializer fails closed: new columns stay private until someone consciously exposes them. "Sent to the client" means fully public; the frontend is not a security boundary.',
    }),
    quiz({
      slug: 'quiz-error-code-vs-message',
      prompt: 'In `{ error: { code: "NOT_FOUND", message: "user 42 not found" } }`, why have BOTH `code` and `message`?',
      options: [
        'Redundancy in case one is lost in transit',
        '`code` is a stable token for machines to branch on; `message` is for humans and may be reworded or localized freely',
        '`code` is required by the JSON specification',
        'The message is only for development builds',
      ],
      answer: 1,
      explanation:
        'Clients write `if (body.error.code === "NOT_FOUND")` — that string is a contract and must never change. The message is documentation for a human reading logs or a UI fallback; improving its wording should never break a client. Branching on message text is the bug this convention prevents.',
    }),
    outputEx({
      slug: 'output-stringify-drops',
      code: code`
        const user = { id: 7, name: 'Ada', nickname: undefined, lastLogin: null };
        console.log(JSON.stringify(user));
        const roundTrip = JSON.parse(JSON.stringify(user));
        console.log('nickname' in roundTrip);
        console.log('lastLogin' in roundTrip);
      `,
      difficulty: 2,
      hints: ['JSON has null but no undefined — stringify treats them very differently.'],
      explanation:
        '`JSON.stringify` silently OMITS properties whose value is `undefined` (JSON has no such value), while `null` survives as `null`. After the round trip, `nickname` is gone entirely (`false`) but `lastLogin` is still present (`true`). APIs exploit this: set a field to undefined to drop it from the wire, null to explicitly send "empty".',
    }),
    fnEx({
      slug: 'ok-envelope',
      title: 'Success envelope',
      prompt: 'Export `ok(data)` returning the success envelope `{ data }`. `ok([1, 2])` → `{ data: [1, 2] }`.',
      fn: 'ok',
      cases: [
        { args: [[1, 2]], expect: { data: [1, 2] } },
        { args: [{ id: 7 }], expect: { data: { id: 7 } } },
        { args: [null], expect: { data: null } },
      ],
      difficulty: 1,
      starter: 'export function ok(data) {\n  // your code here\n}\n',
      solution: 'export function ok(data) {\n  return { data };\n}',
      hints: ['Shorthand property: `{ data }`.'],
      explanation:
        'Trivial on purpose: routing every success through one function is what makes the envelope *consistent*. `{ data }` is shorthand for `{ data: data }` — and note `null` is a valid payload (`{ data: null }`), distinct from having no data key at all.',
    }),
    fnEx({
      slug: 'make-error',
      title: 'Error envelope',
      prompt:
        "Export `makeError(code, message)` returning `{ error: { code, message } }`. `makeError('NOT_FOUND', 'user 42 not found')` → `{ error: { code: 'NOT_FOUND', message: 'user 42 not found' } }`.",
      fn: 'makeError',
      cases: [
        { args: ['NOT_FOUND', 'user 42 not found'], expect: { error: { code: 'NOT_FOUND', message: 'user 42 not found' } } },
        { args: ['VALIDATION', 'name is required'], expect: { error: { code: 'VALIDATION', message: 'name is required' } } },
      ],
      difficulty: 1,
      starter: 'export function makeError(code, message) {\n  // your code here\n}\n',
      solution: 'export function makeError(code, message) {\n  return { error: { code, message } };\n}',
      hints: ['Nest the two fields under an `error` key.'],
      explanation:
        'The twin of `ok` — every error, from every endpoint, flows through here, which is precisely how an API ends up with one error shape instead of twelve. The nesting under `error` lets clients distinguish success from failure with a single `if (body.error)`.',
    }),
    ...variants(
      [
        { slug: 'err-not-found', fn: 'notFoundError', argNames: '(resource, id)', desc: "builds the standard not-found error: `notFoundError('users', 42)` → `{ error: { code: 'NOT_FOUND', message: 'users 42 not found' } }`", cases: [{ args: ['users', 42], expect: { error: { code: 'NOT_FOUND', message: 'users 42 not found' } } }, { args: ['todos', 'a1'], expect: { error: { code: 'NOT_FOUND', message: 'todos a1 not found' } } }, { args: ['orders', 0], expect: { error: { code: 'NOT_FOUND', message: 'orders 0 not found' } }, label: 'id 0 still appears' }], sol: "export function notFoundError(resource, id) {\n  return { error: { code: 'NOT_FOUND', message: `${resource} ${id} not found` } };\n}", nudge: "The code never changes; only the message is built from the two arguments.", hint: 'Template literal for the message; the code is fixed.', why: 'Parameterizing the resource and id keeps not-found messages uniform across every endpoint — grep-able in logs, predictable for clients. The code stays the same constant no matter which resource missed.' },
        { slug: 'err-validation', fn: 'validationError', argNames: '(fields)', desc: "builds a validation error from an array of field names: `validationError(['name', 'email'])` → `{ error: { code: 'VALIDATION', message: 'invalid fields: name, email' } }`", cases: [{ args: [['name', 'email']], expect: { error: { code: 'VALIDATION', message: 'invalid fields: name, email' } } }, { args: [['qty']], expect: { error: { code: 'VALIDATION', message: 'invalid fields: qty' } } }, { args: [['a', 'b', 'c']], expect: { error: { code: 'VALIDATION', message: 'invalid fields: a, b, c' } }, label: 'three fields' }], sol: "export function validationError(fields) {\n  return { error: { code: 'VALIDATION', message: `invalid fields: ${fields.join(', ')}` } };\n}", nudge: "The message lists every field name, separated by a comma and a space.", hint: "join(', ') turns the array into the message tail.", why: "`join(', ')` formats one field or many with no special-casing. Real APIs often also include a structured `fields` array alongside the message — the human-readable summary plus machine-readable detail." },
        { slug: 'err-unauthorized', fn: 'unauthorizedError', argNames: '()', desc: "takes no arguments and builds the fixed 401 body: `{ error: { code: 'UNAUTHORIZED', message: 'authentication required' } }`", cases: [{ args: [], expect: { error: { code: 'UNAUTHORIZED', message: 'authentication required' } } }], sol: "export function unauthorizedError() {\n  return { error: { code: 'UNAUTHORIZED', message: 'authentication required' } };\n}", hint: 'No parameters — the body is always identical.', why: 'Auth errors should be deliberately information-free: no hint whether the user exists, whether the token was close, or what went wrong internally. A fixed body is a security feature, not laziness.' },
        { slug: 'err-conflict', fn: 'conflictError', argNames: '(field, value)', desc: "builds a duplicate-value conflict: `conflictError('email', 'a@x.io')` → `{ error: { code: 'CONFLICT', message: \"email 'a@x.io' is already taken\" } }`", cases: [{ args: ['email', 'a@x.io'], expect: { error: { code: 'CONFLICT', message: "email 'a@x.io' is already taken" } } }, { args: ['slug', 'intro'], expect: { error: { code: 'CONFLICT', message: "slug 'intro' is already taken" } } }], sol: "export function conflictError(field, value) {\n  return { error: { code: 'CONFLICT', message: `${field} '${value}' is already taken` } };\n}", hint: 'Single quotes around the value inside the template literal.', why: 'The 409-paired body tells the client exactly which field collided so the UI can highlight it. Quoting the value makes messages unambiguous even when the value contains spaces.' },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}${p.argNames}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}${p.argNames === '()' ? '()' : p.argNames} {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'is-error-response',
      title: 'Detect an error envelope',
      prompt:
        "Export `isErrorResponse(body)` → `true` when `body` is an object (not null) with an `error` property that is itself a non-null object. `{ error: { code: 'X', message: 'y' } }` → `true`; `{ data: [] }` → `false`; `null` → `false`.",
      fn: 'isErrorResponse',
      cases: [
        { args: [{ error: { code: 'X', message: 'y' } }], expect: true },
        { args: [{ data: [] }], expect: false },
        { args: [null], expect: false },
        { args: [{ error: null }], expect: false },
      ],
      difficulty: 2,
      starter: 'export function isErrorResponse(body) {\n  // your code here\n}\n',
      solution: code`
        export function isErrorResponse(body) {
          return (
            typeof body === 'object' &&
            body !== null &&
            typeof body.error === 'object' &&
            body.error !== null
          );
        }
      `,
      hints: ["typeof null is 'object', so an object check alone is not enough, for the body or for its error field.", "Remember typeof null === 'object' — guard null explicitly, twice."],
      explanation:
        'The infamous `typeof null === \'object\'` bug must be guarded at BOTH levels: the body itself and the error property. This predicate is what a client SDK runs on every response before deciding which path — resolve with data or reject with the error.',
    }),
    fnEx({
      slug: 'pick-fields',
      title: 'Allow-list picker',
      prompt:
        "Export `pickFields(obj, fields)` returning a new object with only the listed fields — fields missing from `obj` are skipped entirely (not set to undefined). `pickFields({ a: 1, b: 2 }, ['a', 'z'])` → `{ a: 1 }`.",
      fn: 'pickFields',
      cases: [
        { args: [{ a: 1, b: 2 }, ['a', 'z']], expect: { a: 1 } },
        { args: [{ id: 7, name: 'Ada', passwordHash: 'x' }, ['id', 'name']], expect: { id: 7, name: 'Ada' } },
        { args: [{ a: 1 }, []], expect: {} },
      ],
      difficulty: 2,
      starter: 'export function pickFields(obj, fields) {\n  // your code here\n}\n',
      solution: code`
        export function pickFields(obj, fields) {
          const out = {};
          for (const field of fields) {
            if (field in obj) out[field] = obj[field];
          }
          return out;
        }
      `,
      hints: ['Loop the FIELD list, not the object — that is what makes it an allow-list.', 'The `in` check keeps absent fields truly absent.'],
      explanation:
        'Iterating over `fields` (the allow-list) rather than the object is the structural difference between fail-closed and fail-open: unknown object properties can never sneak through. The `in` guard distinguishes "absent" from "present but undefined" — without it you would create keys the source never had.',
    }),
    fnEx({
      slug: 'user-to-public',
      title: 'Serialize a user safely',
      prompt:
        "Export `userToPublic(user)` returning ONLY `{ id, name, email }` from a full user row — whatever else the row contains (passwordHash, failedLogins, internal flags) must not appear.",
      fn: 'userToPublic',
      cases: [
        { args: [{ id: 7, name: 'Ada', email: 'ada@x.io', passwordHash: '$2b$10$abc', failedLogins: 3 }], expect: { id: 7, name: 'Ada', email: 'ada@x.io' } },
        { args: [{ id: 8, name: 'Bob', email: 'bob@x.io', resetToken: 'SECRET' }], expect: { id: 8, name: 'Bob', email: 'bob@x.io' } },
        { args: [{ email: 'c@x.io', role: 'admin', id: 9, name: 'Cy', isAdmin: true }], expect: { id: 9, name: 'Cy', email: 'c@x.io' }, label: 'other fields in any order are dropped' },
      ],
      difficulty: 2,
      starter: 'export function userToPublic(user) {\n  // your code here\n}\n',
      solution: code`
        export function userToPublic(user) {
          return { id: user.id, name: user.name, email: user.email };
        }
      `,
      hints: ["Think allow-list, not deny-list: a field nobody thought of must not leak.", 'Build the new object from the three allowed fields — do not copy-then-delete.'],
      explanation:
        'Three explicit property reads, one new object: nothing else CAN leak, including the `resetToken` in the second test that did not exist when the function was written — that is the allow-list guarantee. Every resource in a real API gets a serializer exactly like this, usually in its own file.',
    }),
    fnEx({
      slug: 'users-to-public',
      title: 'Serialize a list',
      prompt:
        'Export `usersToPublic(users)` mapping an array of full user rows through the same `{ id, name, email }` projection. Empty array → empty array.',
      fn: 'usersToPublic',
      cases: [
        { args: [[{ id: 1, name: 'Ada', email: 'a@x.io', passwordHash: 'p' }, { id: 2, name: 'Bob', email: 'b@x.io', passwordHash: 'q' }]], expect: [{ id: 1, name: 'Ada', email: 'a@x.io' }, { id: 2, name: 'Bob', email: 'b@x.io' }] },
        { args: [[]], expect: [] },
        { args: [[{ id: 3, name: 'Cy', email: 'c@x.io', apiKey: 'k', role: 'admin' }]], expect: [{ id: 3, name: 'Cy', email: 'c@x.io' }], label: 'secret fields never leak' },
      ],
      difficulty: 2,
      starter: 'export function usersToPublic(users) {\n  // your code here\n}\n',
      solution: code`
        export function usersToPublic(users) {
          return users.map((u) => ({ id: u.id, name: u.name, email: u.email }));
        }
      `,
      hints: ["Apply the single-user projection to every row.", 'One `.map` with the projection arrow — parenthesize the returned object literal.'],
      explanation:
        'List endpoints reuse the item serializer via `.map` — same projection, applied n times, so the collection can never leak what the item does not. The `({ ... })` parentheses around the arrow body are required; without them the braces parse as a function block.',
    }),
    fnEx({
      slug: 'redact-fields',
      title: 'Redact for logging',
      prompt:
        "Export `redactFields(obj, fields)` returning a new object where each listed field that EXISTS in `obj` has its value replaced by `'[REDACTED]'`; other fields pass through, and listed-but-absent fields are not added. `redactFields({ user: 'ada', password: 'hunter2' }, ['password'])` → `{ user: 'ada', password: '[REDACTED]' }`.",
      fn: 'redactFields',
      cases: [
        { args: [{ user: 'ada', password: 'hunter2' }, ['password']], expect: { user: 'ada', password: '[REDACTED]' } },
        { args: [{ a: 1 }, ['missing']], expect: { a: 1 } },
        { args: [{ token: 't', note: 'hi' }, ['token', 'note']], expect: { token: '[REDACTED]', note: '[REDACTED]' } },
      ],
      difficulty: 2,
      starter: 'export function redactFields(obj, fields) {\n  // your code here\n}\n',
      solution: code`
        export function redactFields(obj, fields) {
          const out = { ...obj };
          for (const field of fields) {
            if (field in out) out[field] = '[REDACTED]';
          }
          return out;
        }
      `,
      hints: ["Return a copy, and change only the listed fields that are actually present.", 'Copy with spread, then overwrite the listed fields that exist.'],
      explanation:
        'Redaction differs from picking: logs want to show a field EXISTED (so you can debug "was a password sent?") without storing its value. Spread-then-overwrite keeps the operation non-destructive — the original object, still needed by the handler, is untouched. This pairs with the Authorization-scrubbing quiz from the headers lesson.',
    }),
    fnEx({
      slug: 'safe-json-parse',
      title: 'Parse untrusted JSON',
      prompt:
        "Export `safeJsonParse(text)` that tries `JSON.parse` and returns `{ ok: true, value }` on success or `{ ok: false, error: 'invalid json' }` on any parse failure (never throws).",
      fn: 'safeJsonParse',
      cases: [
        { args: ['{"a":1}'], expect: { ok: true, value: { a: 1 } } },
        { args: ['[1,2]'], expect: { ok: true, value: [1, 2] } },
        { args: ['{oops'], expect: { ok: false, error: 'invalid json' } },
        { args: ['null'], expect: { ok: true, value: null } },
      ],
      difficulty: 2,
      starter: 'export function safeJsonParse(text) {\n  // your code here\n}\n',
      solution: code`
        export function safeJsonParse(text) {
          try {
            return { ok: true, value: JSON.parse(text) };
          } catch {
            return { ok: false, error: 'invalid json' };
          }
        }
      `,
      hints: ["JSON.parse throws on bad input. Catch the error and return a result object either way.", 'try/catch around JSON.parse; return a result object from each branch.'],
      explanation:
        "Request bodies are attacker-controlled text, and `JSON.parse` throws on garbage — unhandled, that throw becomes a 500 where a 400 belongs. The `{ ok, value } | { ok, error }` result shape (a \"result type\") lets callers branch with an `if` instead of their own try/catch. Note `'null'` parses successfully to `null` — ok: true with a null value is not an error.",
    }),
    quiz({
      slug: 'quiz-big-ids',
      prompt: 'Many JSON APIs send numeric database IDs as STRINGS (`"id": "9007199254740993"`). Why?',
      options: [
        'Strings compress better than numbers',
        'JavaScript numbers lose precision above 2^53 - 1 — a 64-bit ID parsed as a JS number can silently change value',
        'JSON does not support numbers that large syntactically',
        'It is purely stylistic',
      ],
      answer: 1,
      explanation:
        'JSON allows arbitrarily large number literals, but `JSON.parse` in JavaScript produces IEEE-754 doubles: 9007199254740993 parses as 9007199254740992. An off-by-one in an ID is a catastrophic, silent bug — Twitter hit exactly this with tweet IDs and added `id_str`. Sending IDs as strings sidesteps the whole class of problem.',
    }),
    fnEx({
      slug: 'list-envelope',
      title: 'List envelope with count',
      prompt:
        'Export `listEnvelope(items)` returning `{ data: items, meta: { count } }` where `count` is the array length. `listEnvelope([\'a\'])` → `{ data: [\'a\'], meta: { count: 1 } }`.',
      fn: 'listEnvelope',
      cases: [
        { args: [['a']], expect: { data: ['a'], meta: { count: 1 } } },
        { args: [[]], expect: { data: [], meta: { count: 0 } } },
        { args: [[1, 2, 3]], expect: { data: [1, 2, 3], meta: { count: 3 } } },
      ],
      difficulty: 1,
      starter: 'export function listEnvelope(items) {\n  // your code here\n}\n',
      solution: 'export function listEnvelope(items) {\n  return { data: items, meta: { count: items.length } };\n}',
      hints: ['data plus a meta object carrying the length.'],
      explanation:
        'The simplest useful `meta`: clients get the count without measuring the array, and the shape has room to grow (page, totalPages) without breaking anyone — the envelope payoff from the first quiz, in action.',
    }),
    fnEx({
      slug: 'meta-for',
      title: 'Compute pagination meta',
      prompt:
        'Export `metaFor(total, page, perPage)` returning `{ page, perPage, total, totalPages }` with `totalPages = Math.ceil(total / perPage)`. `metaFor(45, 2, 20)` → `{ page: 2, perPage: 20, total: 45, totalPages: 3 }`.',
      fn: 'metaFor',
      cases: [
        { args: [45, 2, 20], expect: { page: 2, perPage: 20, total: 45, totalPages: 3 } },
        { args: [0, 1, 20], expect: { page: 1, perPage: 20, total: 0, totalPages: 0 } },
        { args: [40, 1, 20], expect: { page: 1, perPage: 20, total: 40, totalPages: 2 } },
      ],
      difficulty: 2,
      starter: 'export function metaFor(total, page, perPage) {\n  // your code here\n}\n',
      solution: code`
        export function metaFor(total, page, perPage) {
          return { page, perPage, total, totalPages: Math.ceil(total / perPage) };
        }
      `,
      hints: ["A partly filled last page still counts as a page.", 'Math.ceil — 45 items at 20 per page is 3 pages, not 2.25.'],
      explanation:
        '`Math.ceil` is the right rounding because a partial page is still a page a user must be able to reach. The 0-total case falls out correctly (`ceil(0) === 0`). Extracting meta construction into its own function keeps the pagination challenge below honest — one source of truth for the math.',
    }),
    fnEx({
      slug: 'strip-empty-fields',
      title: 'Drop null/undefined fields',
      prompt:
        "Export `stripEmptyFields(obj)` returning a new object without the properties whose value is `null` or `undefined` (other falsy values — `0`, `''`, `false` — stay). `{ a: 1, b: null, c: undefined, d: 0 }` → `{ a: 1, d: 0 }`.",
      fn: 'stripEmptyFields',
      cases: [
        { args: [{ a: 1, b: null, d: 0 }], expect: { a: 1, d: 0 } },
        { args: [{ s: '', f: false }], expect: { s: '', f: false } },
        { args: [{}], expect: {} },
      ],
      difficulty: 2,
      starter: 'export function stripEmptyFields(obj) {\n  // your code here\n}\n',
      solution: code`
        export function stripEmptyFields(obj) {
          const out = {};
          for (const [key, value] of Object.entries(obj)) {
            if (value !== null && value !== undefined) out[key] = value;
          }
          return out;
        }
      `,
      hints: ['Loop entries, copy everything except the two "empty" values.', 'The idiomatic single check is `value != null` (loose, on purpose).'],
      explanation:
        'Sparse JSON ("only send what has a value") keeps payloads small and makes PATCH semantics clearer — an absent field means "do not touch", null would mean "clear it". The explicit two-value check (or the idiomatic `!= null`) protects `0`, `\'\'`, and `false`, which are real data.',
    }),
    outputEx({
      slug: 'output-stringify-pretty',
      difficulty: 1,
      code: code`
        const body = { data: { id: 7, tags: ['a'] } };
        console.log(JSON.stringify(body));
        const pretty = JSON.stringify(body, null, 2);
        console.log(pretty.includes('\\n'));
      `,
      explanation:
        'The one-argument form produces the compact single-line wire format (no spaces at all). The third argument (indent = 2) pretty-prints across multiple lines — hence `true` — which is for logs and humans, never for responses: the extra whitespace is wasted bandwidth to a machine client.',
    }),
    codeEx({
      slug: 'paginated-response',
      title: 'Challenge: paginated envelope',
      prompt: code`
        Export \`paginatedResponse(items, page, perPage)\` that slices the full \`items\` array down to the requested page and wraps it:
        \`\`\`
        {
          data: [...the page's items...],
          meta: { page, perPage, total, totalPages }
        }
        \`\`\`
        - \`total\` is \`items.length\`; \`totalPages\` is \`Math.ceil(total / perPage)\` (0 when total is 0).
        - Page 1 starts at index 0; a page beyond the data returns an empty \`data\` array (meta still correct).
      `,
      difficulty: 3,
      starter: 'export function paginatedResponse(items, page, perPage) {\n  // your code here\n}\n',
      solution: code`
        export function paginatedResponse(items, page, perPage) {
          const total = items.length;
          const totalPages = Math.ceil(total / perPage);
          const start = (page - 1) * perPage;
          return {
            data: items.slice(start, start + perPage),
            meta: { page, perPage, total, totalPages },
          };
        }
      `,
      tests: [
        {
          name: 'page 2 of 5 items, perPage 2',
          code: "assert.equal(typeof mod.paginatedResponse, 'function', 'export paginatedResponse'); assert.deepStrictEqual(mod.paginatedResponse(['a', 'b', 'c', 'd', 'e'], 2, 2), { data: ['c', 'd'], meta: { page: 2, perPage: 2, total: 5, totalPages: 3 } });",
        },
        { name: 'page past the end', code: "assert.deepStrictEqual(mod.paginatedResponse(['a', 'b'], 9, 2), { data: [], meta: { page: 9, perPage: 2, total: 2, totalPages: 1 } });" },
        { name: 'empty collection', code: 'assert.deepStrictEqual(mod.paginatedResponse([], 1, 20), { data: [], meta: { page: 1, perPage: 20, total: 0, totalPages: 0 } });' },
        { name: 'exact fit', code: "assert.deepStrictEqual(mod.paginatedResponse([1, 2, 3, 4], 2, 2), { data: [3, 4], meta: { page: 2, perPage: 2, total: 4, totalPages: 2 } });" },
      ],
      hints: [
        'The start index is `(page - 1) * perPage` — page numbers are 1-based, indexes 0-based.',
        '`slice` past the end returns `[]` with no error, which handles the overshoot case for free.',
        '`Math.ceil(0 / perPage)` is already 0 — no special case needed.',
      ],
      explanation:
        'This marries the envelope convention with the pagination math: `data` carries the window, `meta` tells the client where it stands (`totalPages` is what renders the page buttons). The 1-based→0-based conversion `(page - 1) * perPage` is THE off-by-one to internalize, and `slice`\'s forgiving out-of-range behavior turns the overshoot case into a non-event. Combined with `parsePagination` from earlier, you now have both halves of every list endpoint.',
    }),
  ]
);

// ---------- Lesson: request-validation ----------

const validationLesson = lesson(
  'request-validation',
  'Validating Request Bodies',
  `
## The gate every POST walks through

Never trust a request body. It comes from the network; it can be anything — missing fields, wrong types, 10-megabyte strings, extra fields you never asked for. Every write endpoint starts with the same move: **validate, and return 400 with specific errors before touching any data.**

The workhorse pattern is a **field spec**: a plain object describing each field, and a validator that compares the body against it, accumulating errors:

\`\`\`js
const spec = {
  name:  { required: true,  type: 'string', maxLength: 50 },
  email: { required: true,  type: 'string', maxLength: 100 },
  age:   { required: false, type: 'number' },
};

validateBody({ name: 'Ada' }, spec)
// → [{ field: 'email', message: 'email is required' }]
validateBody({ name: 'Ada', email: 42 }, spec)
// → [{ field: 'email', message: 'email must be a string' }]
\`\`\`

Walk through the first call: \`name\` passes all three checks; \`email\` is required and absent → one error; \`age\` is optional and absent → no error. Key behaviors: the validator returns **ALL errors at once** (a form wants every red field highlighted, not one per round trip), each error names its field, and an empty array means "proceed".

### Common mistakes

- Returning on the FIRST error. Accumulate instead — \`errors.push(...)\`, return the array.
- Treating \`required\` and type checks as one: an absent optional field is fine; a present-but-wrong-type field is not.
- Validating with truthiness: \`if (!body.age)\` rejects a legitimate age of \`0\`. Check \`undefined\`/type explicitly.
`,
  [
    quiz({
      slug: 'quiz-all-errors',
      prompt: 'A signup form POSTs a body with three invalid fields. What should the 400 response contain?',
      options: [
        'The first error found — fail fast',
        'All three errors, each naming its field — the client fixes everything in one round trip',
        'Just the count: `{ errors: 3 }`',
        'A generic "bad request" with no details',
      ],
      answer: 1,
      explanation:
        'Fail-fast is for programmers; forms are for humans. Returning one error at a time forces the user through submit→fix→submit loops, discovering one problem per trip. Accumulating errors (each with a field name) lets the UI light up every invalid input at once.',
    }),
    quiz({
      slug: 'quiz-why-server-validates',
      prompt: 'The frontend already validates the form in JavaScript. Why must the server validate again?',
      options: [
        'Frontend validation is usually buggy',
        'Anyone can bypass the frontend entirely — curl, scripts, and attackers talk straight to the API',
        'To keep the response times consistent',
        'It does not need to — duplicate validation is waste',
      ],
      answer: 1,
      explanation:
        'The browser is the polite client. `curl -X POST api.x.io/users -d \'{"role":"admin"}\'` never ran your React validators. Client-side validation is UX (instant feedback); server-side validation is security and data integrity. You need both, and only one of them is optional.',
    }),
    quiz({
      slug: 'quiz-zero-falsy',
      prompt: 'Your validator uses `if (!body.quantity) errors.push("quantity is required")`. A customer orders with `quantity: 0`... wait, but also `quantity: 2` works. What orders break?',
      options: [
        'None — the check is fine',
        'Any body where quantity is 0 — falsy, so it is wrongly reported as missing (same trap for empty string and false)',
        'Only bodies missing quantity entirely',
        'Bodies where quantity is a string',
      ],
      answer: 1,
      explanation:
        "`!0` is `true`, so `quantity: 0` fails the 'required' check despite being present. The falsy family — 0, '', false, NaN — are all legitimate VALUES a client may send. Required means 'not undefined' (`body.quantity === undefined`), nothing more.",
    }),
    outputEx({
      slug: 'output-typeof-body',
      code: code`
        const body = { name: 'Ada', age: '36', active: true };
        console.log(typeof body.name);
        console.log(typeof body.age);
        console.log(typeof body.missing);
        console.log(body.age === 36);
      `,
      explanation:
        "`typeof` is the validator's main tool: strings and booleans report themselves, an absent property reports `'undefined'`. The sting is in line 4: the client sent age as the STRING `'36'`, so a strict comparison against the number 36 is false — exactly the kind of type mismatch `type: 'number'` specs exist to catch.",
    }),
    quiz({
      slug: 'quiz-400-vs-422',
      prompt: 'Some APIs answer invalid bodies with 400, others with 422 Unprocessable Entity. What is the practical guidance?',
      options: [
        '422 is wrong — it belongs to WebDAV only',
        'Either is defensible (400 = malformed/invalid request, 422 = well-formed but semantically invalid). Pick ONE and be consistent across the API',
        '400 for GET requests, 422 for POST requests',
        'Use 500 so clients always retry',
      ],
      answer: 1,
      explanation:
        'The distinction (unparseable vs parseable-but-wrong) is real but subtle, and clients mostly just check "is it 4xx with an error body". What actually hurts clients is inconsistency — validation failing with 400 on one endpoint and 422 on another. This course standardizes on 400.',
    }),
    fnEx({
      slug: 'is-non-empty-string',
      title: 'The workhorse predicate',
      prompt:
        "Export `isNonEmptyString(v)` → `true` only when `v` is a string whose trimmed length is > 0. `'  hi '` → `true`; `'   '` → `false`; `42` → `false`.",
      fn: 'isNonEmptyString',
      cases: [
        { args: ['  hi '], expect: true },
        { args: ['   '], expect: false },
        { args: [42], expect: false },
        { args: [''], expect: false },
        { args: [null], expect: false },
      ],
      difficulty: 1,
      starter: 'export function isNonEmptyString(v) {\n  // your code here\n}\n',
      solution: "export function isNonEmptyString(v) {\n  return typeof v === 'string' && v.trim().length > 0;\n}",
      hints: ['Type check first (so .trim() cannot crash), then trimmed length.'],
      explanation:
        'The && short-circuit is load-bearing: when `v` is 42, the right side never runs, so `.trim()` cannot throw. Whitespace-only strings counting as empty matches what users mean — a name of three spaces is not a name. This predicate appears in virtually every validator you will write.',
    }),
    fnEx({
      slug: 'normalize-strings',
      title: 'Trim every string field',
      prompt:
        'Export `normalizeStrings(body)` returning a new object where every string value is trimmed; non-string values pass through unchanged. `{ name: "  Ada ", age: 36 }` → `{ name: "Ada", age: 36 }`.',
      fn: 'normalizeStrings',
      cases: [
        { args: [{ name: '  Ada ', age: 36 }], expect: { name: 'Ada', age: 36 } },
        { args: [{ a: ' x ', b: ' y' }], expect: { a: 'x', b: 'y' } },
        { args: [{ n: 5, f: true }], expect: { n: 5, f: true } },
      ],
      difficulty: 2,
      starter: 'export function normalizeStrings(body) {\n  // your code here\n}\n',
      solution: code`
        export function normalizeStrings(body) {
          const out = {};
          for (const [key, value] of Object.entries(body)) {
            out[key] = typeof value === 'string' ? value.trim() : value;
          }
          return out;
        }
      `,
      hints: ["Return a new object; trim only values whose type is string.", 'Loop entries; a ternary applies trim only to strings.'],
      explanation:
        'Normalization runs BEFORE validation in a typical pipeline, so `"  "` correctly fails a required-name check and `" a@x.io "` does not get stored with padding (which would break login later — `"a@x.io" !== " a@x.io"`). The typeof guard keeps numbers and booleans from being coerced.',
    }),
    fnEx({
      slug: 'parse-bool-param',
      title: 'Parse a boolean query value',
      prompt:
        "Query values are strings, so booleans arrive as text. Export `parseBoolParam(value)`: `'true'` → `true`, `'false'` → `false`, anything else (including `null`, `'1'`, `'TRUE'`) → `null` (meaning \"not provided / invalid\").",
      fn: 'parseBoolParam',
      cases: [
        { args: ['true'], expect: true },
        { args: ['false'], expect: false },
        { args: [null], expect: null },
        { args: ['1'], expect: null },
        { args: ['TRUE'], expect: null },
      ],
      difficulty: 2,
      starter: 'export function parseBoolParam(value) {\n  // your code here\n}\n',
      solution: code`
        export function parseBoolParam(value) {
          if (value === 'true') return true;
          if (value === 'false') return false;
          return null;
        }
      `,
      hints: ["Only two exact spellings are valid; every other input, including different casing, means invalid.", 'Exact string comparisons; everything else is null.'],
      explanation:
        "Three-state results matter for filters: `?done=true` filters to done, `?done=false` filters to not-done, and no param at all means \"don't filter\" — collapsing the third state into `false` would make those last two indistinguishable. Being strict (rejecting `'TRUE'`, `'1'`) keeps the API contract documentable.",
    }),
    fnEx({
      slug: 'validate-id-param',
      title: 'Validate an :id path param',
      prompt:
        "Path params are strings too. Export `validateIdParam(raw)` — parse with `Number.parseInt(raw, 10)`; when the result is an integer ≥ 1 AND the raw string is exactly its decimal form (so `'7x'` and `'07'` fail), return `{ ok: true, id: <number> }`; otherwise `{ ok: false, error: 'invalid id' }`.",
      fn: 'validateIdParam',
      cases: [
        { args: ['7'], expect: { ok: true, id: 7 } },
        { args: ['0'], expect: { ok: false, error: 'invalid id' } },
        { args: ['7x'], expect: { ok: false, error: 'invalid id' } },
        { args: ['07'], expect: { ok: false, error: 'invalid id' } },
        { args: ['abc'], expect: { ok: false, error: 'invalid id' } },
      ],
      difficulty: 2,
      starter: 'export function validateIdParam(raw) {\n  // your code here\n}\n',
      solution: code`
        export function validateIdParam(raw) {
          const id = Number.parseInt(raw, 10);
          if (Number.isNaN(id) || id < 1 || String(id) !== raw) {
            return { ok: false, error: 'invalid id' };
          }
          return { ok: true, id };
        }
      `,
      hints: [
        "parseInt is permissive — '7x' parses to 7, '07' to 7.",
        'The round-trip check `String(id) === raw` rejects anything that was not a clean decimal.',
      ],
      explanation:
        "`parseInt`'s leniency is a liability for IDs: `'7x'` → 7 would make `/users/7x` silently serve user 7, and `'07'` vs `'7'` would be two URLs for one resource (bad for caching and security filters). The round-trip comparison `String(parsed) === raw` is a compact way to demand canonical form. The `{ ok, ... }` result feeds a 400-or-continue branch in the handler.",
    }),
    fnEx({
      slug: 'errors-by-field',
      title: 'Group errors for the UI',
      prompt:
        "Export `errorsByField(errors)` — given an array of `{ field, message }` objects, return an object mapping each field to the array of its messages, in order. `[{ field: 'a', message: 'm1' }, { field: 'a', message: 'm2' }, { field: 'b', message: 'm3' }]` → `{ a: ['m1', 'm2'], b: ['m3'] }`.",
      fn: 'errorsByField',
      cases: [
        { args: [[{ field: 'a', message: 'm1' }, { field: 'a', message: 'm2' }, { field: 'b', message: 'm3' }]], expect: { a: ['m1', 'm2'], b: ['m3'] } },
        { args: [[]], expect: {} },
        { args: [[{ field: 'email', message: 'email is required' }]], expect: { email: ['email is required'] } },
      ],
      difficulty: 2,
      starter: 'export function errorsByField(errors) {\n  // your code here\n}\n',
      solution: code`
        export function errorsByField(errors) {
          const grouped = {};
          for (const { field, message } of errors) {
            if (!grouped[field]) grouped[field] = [];
            grouped[field].push(message);
          }
          return grouped;
        }
      `,
      hints: ["Group the messages by their field, keeping the order they arrived in.", 'The group-by pattern: create the array on first sight of a key, then push.'],
      explanation:
        'The flat error array is ideal for producing; the grouped shape is ideal for consuming — a form component asks "errors for THIS input?" with one property access. Group-by (initialize-on-first-sight, then push) is the same pattern as the status-family counter, producing arrays instead of counts.',
    }),
    fnEx({
      slug: 'missing-fields',
      title: 'Find missing required fields',
      prompt:
        "Export `missingFields(body, required)` — given a body object and an array of required field names, return the names that are `undefined` in the body (in the order of the `required` list). Present-but-falsy values (0, '', false, null) are NOT missing.",
      fn: 'missingFields',
      cases: [
        { args: [{ name: 'Ada' }, ['name', 'email']], expect: ['email'] },
        { args: [{ qty: 0, note: '' }, ['qty', 'note']], expect: [] },
        { args: [{}, ['a', 'b']], expect: ['a', 'b'] },
        { args: [{ a: null }, ['a']], expect: [] },
      ],
      difficulty: 2,
      starter: 'export function missingFields(body, required) {\n  // your code here\n}\n',
      solution: code`
        export function missingFields(body, required) {
          return required.filter((field) => body[field] === undefined);
        }
      `,
      hints: ['Filter the required list by a strict undefined check.', 'Explicitly `=== undefined` — NOT truthiness.'],
      explanation:
        'One `filter` with `=== undefined` implements "required" correctly: `0`, `\'\'`, `false`, and even `null` are present values (whether null is *valid* is a separate, type-level question). Filtering the `required` list also gives you deterministic error ordering for free.',
    }),
    fnEx({
      slug: 'type-errors',
      title: 'Check field types',
      prompt: code`
        Export \`typeErrors(body, types)\` where \`types\` maps field names to expected typeof strings (e.g. \`{ age: 'number', name: 'string' }\`).
        For each spec'd field that is PRESENT (not undefined) but whose \`typeof\` differs, produce the message \`'<field> must be a <type>'\`.
        Absent fields produce nothing (required-ness is someone else's job). Return the array of messages in spec order.
      `,
      fn: 'typeErrors',
      cases: [
        { args: [{ age: '36' }, { age: 'number' }], expect: ['age must be a number'] },
        { args: [{ age: 36, name: 'Ada' }, { age: 'number', name: 'string' }], expect: [] },
        { args: [{}, { age: 'number' }], expect: [] },
        { args: [{ active: 'yes', age: 1 }, { active: 'boolean', age: 'number' }], expect: ['active must be a boolean'] },
      ],
      difficulty: 2,
      starter: 'export function typeErrors(body, types) {\n  // your code here\n}\n',
      solution: code`
        export function typeErrors(body, types) {
          const errors = [];
          for (const [field, type] of Object.entries(types)) {
            const value = body[field];
            if (value !== undefined && typeof value !== type) {
              errors.push(\`\${field} must be a \${type}\`);
            }
          }
          return errors;
        }
      `,
      hints: [
        'Object.entries(types) gives [field, expectedType] pairs.',
        'Skip undefined values — absent is not a TYPE error.',
      ],
      explanation:
        'Separating concerns makes validators composable: this function answers only "of the fields that showed up, are they the right type?" An absent optional field is silently fine here, and an absent *required* field is `missingFields`\'s problem. The two layers combine cleanly in the challenge.',
    }),
    fnEx({
      slug: 'too-long-fields',
      title: 'Enforce max lengths',
      prompt:
        "Export `tooLong(body, maxLengths)` where `maxLengths` maps field names to limits (e.g. `{ name: 50 }`). For each spec'd field present as a string whose `.length` exceeds the limit, produce `'<field> must be at most <n> characters'`. Non-string or absent values produce nothing. Return messages in spec order.",
      fn: 'tooLong',
      cases: [
        { args: [{ name: 'abcdef' }, { name: 5 }], expect: ['name must be at most 5 characters'] },
        { args: [{ name: 'abc' }, { name: 5 }], expect: [] },
        { args: [{ name: 42 }, { name: 5 }], expect: [] },
        { args: [{ a: 'xxxx', b: 'yyyy' }, { a: 3, b: 10 }], expect: ['a must be at most 3 characters'] },
      ],
      difficulty: 2,
      starter: 'export function tooLong(body, maxLengths) {\n  // your code here\n}\n',
      solution: code`
        export function tooLong(body, maxLengths) {
          const errors = [];
          for (const [field, max] of Object.entries(maxLengths)) {
            const value = body[field];
            if (typeof value === 'string' && value.length > max) {
              errors.push(\`\${field} must be at most \${max} characters\`);
            }
          }
          return errors;
        }
      `,
      hints: ["Check only the fields that have a limit, and only when the value is a string.", 'Only strings have meaningful lengths here — guard with typeof first.'],
      explanation:
        "Length limits are not pedantry: they protect your database column sizes and stop the 10MB-string memory attack. Checking `typeof value === 'string'` first means a numeric value does not crash on `.length` — the type layer will flag it instead. Each validator stays in its lane.",
    }),
    fnEx({
      slug: 'validate-enum',
      title: 'Allowed values only',
      prompt:
        "Export `validateEnum(value, field, allowed)` — when `value` is undefined or appears in the `allowed` array, return `null`; otherwise return the message `'<field> must be one of: a, b, c'` (the allowed values joined with `', '`).",
      fn: 'validateEnum',
      cases: [
        { args: ['open', 'status', ['open', 'closed']], expect: null },
        { args: ['pending', 'status', ['open', 'closed']], expect: 'status must be one of: open, closed' },
        { args: [null, 'status', ['open', 'closed']], expect: 'status must be one of: open, closed' },
      ],
      difficulty: 2,
      starter: 'export function validateEnum(value, field, allowed) {\n  // your code here\n}\n',
      solution: code`
        export function validateEnum(value, field, allowed) {
          if (value === undefined || allowed.includes(value)) return null;
          return \`\${field} must be one of: \${allowed.join(', ')}\`;
        }
      `,
      hints: ['undefined (absent) passes; anything else must be in the list.', 'Note null does NOT pass — it is a present value that is not in the list.'],
      explanation:
        'Enums ("one of these exact values") guard status fields, roles, and sort directions. The subtle line: `undefined` means the field was omitted (fine — required-ness is separate), but `null` was actively SENT and is not an allowed value, so it fails. Echoing the allowed list in the message turns the error into documentation.',
    }),
    fnEx({
      slug: 'validate-range',
      title: 'Numeric range check',
      prompt:
        "Export `validateRange(value, field, min, max)` — `null` when `value` is undefined, or is a number within `[min, max]` inclusive. `'<field> must be a number'` when present but not a number (NaN counts as not a number). `'<field> must be between <min> and <max>'` when a number out of range.",
      fn: 'validateRange',
      cases: [
        { args: [5, 'qty', 1, 10], expect: null },
        { args: [0, 'qty', 1, 10], expect: 'qty must be between 1 and 10' },
        { args: ['5', 'qty', 1, 10], expect: 'qty must be a number' },
        { args: [10, 'qty', 1, 10], expect: null },
      ],
      difficulty: 2,
      starter: 'export function validateRange(value, field, min, max) {\n  // your code here\n}\n',
      solution: code`
        export function validateRange(value, field, min, max) {
          if (value === undefined) return null;
          if (typeof value !== 'number' || Number.isNaN(value)) {
            return \`\${field} must be a number\`;
          }
          if (value < min || value > max) {
            return \`\${field} must be between \${min} and \${max}\`;
          }
          return null;
        }
      `,
      hints: [
        'Three gates in order: absent → fine; wrong type → type message; out of range → range message.',
        "typeof NaN is 'number' — add the Number.isNaN check.",
      ],
      explanation:
        'The gate ORDER is the design: you cannot range-check a string, so the type gate must come first, and `NaN` (which typeof calls a number but which fails every comparison) must be caught with it. Inclusive bounds (`<` and `>`, not `<=`/`>=`) match the "between 1 and 10" phrasing — both endpoints valid.',
    }),
    fnEx({
      slug: 'clean-body',
      title: 'Strip unknown fields',
      prompt:
        "Export `cleanBody(body, allowedFields)` returning a new object containing only the allowed fields that are present (not undefined) in the body — the mass-assignment defense. `cleanBody({ name: 'Ada', role: 'admin' }, ['name', 'email'])` → `{ name: 'Ada' }`.",
      fn: 'cleanBody',
      cases: [
        { args: [{ name: 'Ada', role: 'admin' }, ['name', 'email']], expect: { name: 'Ada' } },
        { args: [{ name: 'Ada', email: 'a@x.io' }, ['name', 'email']], expect: { name: 'Ada', email: 'a@x.io' } },
        { args: [{ isAdmin: true }, ['name']], expect: {} },
      ],
      difficulty: 2,
      starter: 'export function cleanBody(body, allowedFields) {\n  // your code here\n}\n',
      solution: code`
        export function cleanBody(body, allowedFields) {
          const out = {};
          for (const field of allowedFields) {
            if (body[field] !== undefined) out[field] = body[field];
          }
          return out;
        }
      `,
      hints: ["Walk the allowed field names, not the body's keys, so unknown fields cannot get through.", 'Same allow-list loop as pickFields — applied to input instead of output.'],
      explanation:
        'This is `pickFields` pointed at the INPUT side, and it closes a real vulnerability: mass assignment. If your update handler does `Object.assign(user, body)`, a client adding `"isAdmin": true` to the JSON promotes themselves — unless unknown fields were stripped first. GitHub was famously hit by exactly this in 2012.',
    }),
    ...variants(
      [
        {
          slug: 'validate-new-todo',
          fn: 'validateNewTodo',
          desc: "validates a new-todo body against: `title` required, string, maxLength 100; `done` optional, boolean. Error messages, in check order: `'title is required'`, `'title must be a string'`, `'title must be at most 100 characters'`, `'done must be a boolean'`",
          cases: [
            { args: [{ title: 'ship it' }], expect: [] },
            { args: [{}], expect: ['title is required'] },
            { args: [{ title: 7 }], expect: ['title must be a string'] },
            { args: [{ title: 'ok', done: 'yes' }], expect: ['done must be a boolean'] },
            { args: [{ title: 7, done: 1 }], expect: ['title must be a string', 'done must be a boolean'] },
          ],
          sol: code`
            export function validateNewTodo(body) {
              const errors = [];
              if (body.title === undefined) {
                errors.push('title is required');
              } else if (typeof body.title !== 'string') {
                errors.push('title must be a string');
              } else if (body.title.length > 100) {
                errors.push('title must be at most 100 characters');
              }
              if (body.done !== undefined && typeof body.done !== 'boolean') {
                errors.push('done must be a boolean');
              }
              return errors;
            }
          `,
          nudge: "Check each field in a fixed order and stop at that field's first failure; an optional field is checked only when present.",
          hint: 'Per field: an if/else-if ladder (required → type → length), pushing at most one error per field.',
          why: 'The else-if ladder per field reports the FIRST applicable problem only — "title is required" and "title must be a string" can never both fire, which keeps messages sensible. Optional fields skip the required rung and start at the type check, guarded by `!== undefined`.',
        },
        {
          slug: 'validate-login',
          fn: 'validateLogin',
          desc: "validates a login body: `email` required, string, must contain `'@'`; `password` required, string. Messages in check order: `'email is required'`, `'email must be a string'`, `'email must contain @'`, `'password is required'`, `'password must be a string'`",
          cases: [
            { args: [{ email: 'a@x.io', password: 'pw' }], expect: [] },
            { args: [{ password: 'pw' }], expect: ['email is required'] },
            { args: [{ email: 'nope', password: 'pw' }], expect: ['email must contain @'] },
            { args: [{}], expect: ['email is required', 'password is required'] },
            { args: [{ email: 5, password: 5 }], expect: ['email must be a string', 'password must be a string'] },
          ],
          sol: code`
            export function validateLogin(body) {
              const errors = [];
              if (body.email === undefined) {
                errors.push('email is required');
              } else if (typeof body.email !== 'string') {
                errors.push('email must be a string');
              } else if (!body.email.includes('@')) {
                errors.push('email must contain @');
              }
              if (body.password === undefined) {
                errors.push('password is required');
              } else if (typeof body.password !== 'string') {
                errors.push('password must be a string');
              }
              return errors;
            }
          `,
          nudge: "Two fields, each checked in order: presence, type, then the format rule. Report at most one error per field.",
          hint: 'Two independent ladders; the email one has a third rung for the @ check.',
          why: "The `@` check is deliberately crude — real email validation is famously impossible with simple rules, and the pragmatic standard is 'contains @, then send a confirmation email'. The structure to notice: each field's ladder is independent, so both fields can report errors in one pass.",
        },
        {
          slug: 'validate-new-user',
          fn: 'validateNewUser',
          desc: "validates a new-user body: `name` required, string, maxLength 50; `email` required, string, must contain `'@'`; `age` optional, number, between 13 and 120 inclusive. Messages in check order: `'name is required'` / `'name must be a string'` / `'name must be at most 50 characters'`, then email's (`'email is required'` / `'email must be a string'` / `'email must contain @'`), then `'age must be a number'` / `'age must be between 13 and 120'`",
          cases: [
            { args: [{ name: 'Ada', email: 'a@x.io' }], expect: [] },
            { args: [{ name: 'Ada', email: 'a@x.io', age: 36 }], expect: [] },
            { args: [{ email: 'bad' }], expect: ['name is required', 'email must contain @'] },
            { args: [{ name: 'Ada', email: 'a@x.io', age: 7 }], expect: ['age must be between 13 and 120'] },
            { args: [{ name: 'Ada', email: 'a@x.io', age: 'old' }], expect: ['age must be a number'] },
          ],
          sol: code`
            export function validateNewUser(body) {
              const errors = [];
              if (body.name === undefined) {
                errors.push('name is required');
              } else if (typeof body.name !== 'string') {
                errors.push('name must be a string');
              } else if (body.name.length > 50) {
                errors.push('name must be at most 50 characters');
              }
              if (body.email === undefined) {
                errors.push('email is required');
              } else if (typeof body.email !== 'string') {
                errors.push('email must be a string');
              } else if (!body.email.includes('@')) {
                errors.push('email must contain @');
              }
              if (body.age !== undefined) {
                if (typeof body.age !== 'number' || Number.isNaN(body.age)) {
                  errors.push('age must be a number');
                } else if (body.age < 13 || body.age > 120) {
                  errors.push('age must be between 13 and 120');
                }
              }
              return errors;
            }
          `,
          nudge: "Same check ladder as before, three times. The optional age is validated only when it is provided.",
          hint: 'Three ladders: two required fields, one optional (wrap it in `if (body.age !== undefined)`).',
          why: 'Three fields, three independent ladders, one accumulated array — the full shape of a production validator in miniature. The optional `age` wraps its whole ladder in a presence check, so omitting it is fine but sending nonsense is not. After writing this by hand, schema libraries like zod will feel like well-earned sugar.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}(body)\` that ${p.desc}. Return ALL applicable errors as an array of strings; a valid body returns \`[]\`.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(body) {\n  const errors = [];\n  // your code here\n  return errors;\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    codeEx({
      slug: 'validate-body-generic',
      title: 'Challenge: spec-driven validateBody',
      prompt: code`
        Export \`validateBody(body, specs)\` — the generic engine behind every validator above.
        \`specs\` maps field names to \`{ required, type, maxLength }\` (each key optional).
        For each field IN SPEC ORDER, apply this ladder and record at most one error per field as \`{ field, message }\`:

        1. \`required: true\` and the value is \`undefined\` → \`'<field> is required'\` (an absent optional field: skip remaining checks, no error)
        2. value present and \`type\` given and \`typeof value !== type\` → \`'<field> must be a <type>'\`
        3. value present, is a string, \`maxLength\` given, and longer → \`'<field> must be at most <n> characters'\`

        Valid body → \`[]\`.
      `,
      difficulty: 3,
      starter: 'export function validateBody(body, specs) {\n  // your code here\n}\n',
      solution: code`
        export function validateBody(body, specs) {
          const errors = [];
          for (const [field, spec] of Object.entries(specs)) {
            const value = body[field];
            if (value === undefined) {
              if (spec.required) errors.push({ field, message: \`\${field} is required\` });
              continue;
            }
            if (spec.type !== undefined && typeof value !== spec.type) {
              errors.push({ field, message: \`\${field} must be a \${spec.type}\` });
              continue;
            }
            if (
              spec.maxLength !== undefined &&
              typeof value === 'string' &&
              value.length > spec.maxLength
            ) {
              errors.push({ field, message: \`\${field} must be at most \${spec.maxLength} characters\` });
            }
          }
          return errors;
        }
      `,
      tests: [
        {
          name: 'missing required field',
          code: "assert.equal(typeof mod.validateBody, 'function', 'export validateBody'); assert.deepStrictEqual(mod.validateBody({}, { name: { required: true, type: 'string' } }), [{ field: 'name', message: 'name is required' }]);",
        },
        {
          name: 'wrong type',
          code: "assert.deepStrictEqual(mod.validateBody({ age: 'old' }, { age: { type: 'number' } }), [{ field: 'age', message: 'age must be a number' }]);",
        },
        {
          name: 'too long',
          code: "assert.deepStrictEqual(mod.validateBody({ name: 'abcdef' }, { name: { type: 'string', maxLength: 3 } }), [{ field: 'name', message: 'name must be at most 3 characters' }]);",
        },
        {
          name: 'absent optional field is fine',
          code: "assert.deepStrictEqual(mod.validateBody({}, { nickname: { type: 'string', maxLength: 10 } }), []);",
        },
        {
          name: 'multiple fields, one error each, spec order',
          code: "assert.deepStrictEqual(mod.validateBody({ name: 42, email: 'x'.repeat(200) }, { name: { required: true, type: 'string' }, email: { required: true, type: 'string', maxLength: 100 } }), [{ field: 'name', message: 'name must be a string' }, { field: 'email', message: 'email must be at most 100 characters' }]);",
        },
        {
          name: 'valid body passes',
          code: "assert.deepStrictEqual(mod.validateBody({ name: 'Ada', age: 36 }, { name: { required: true, type: 'string', maxLength: 50 }, age: { type: 'number' } }), []);",
        },
      ],
      hints: [
        'Loop Object.entries(specs); for each field run the ladder and `continue` after recording an error.',
        'Handle the undefined case first — it either errors (required) or skips (optional), but never falls through to type checks.',
        'Return `{ field, message }` objects, not bare strings.',
      ],
      explanation:
        'This is the generalization the three hand-written validators were building toward: the SPEC is data, the engine is generic, and adding a field to an endpoint means editing an object literal, not writing new code. The `continue` statements encode "at most one error per field": each field exits the ladder at its first failure. Structured `{ field, message }` errors (rather than strings) are what lets a frontend attach each message to its input. This engine, grown up, is zod/Joi/ajv — and now you know what they do inside.',
    }),
    codeEx({
      slug: 'process-registration',
      title: 'Challenge: the full POST gate',
      prompt: code`
        Tie the whole lesson together. Export \`processRegistration(body)\` that:
        1. Validates: \`name\` required string (max 50); \`email\` required string containing \`'@'\`; \`role\` optional, one of \`'user'\` or \`'admin'\`.
           Messages (check order per field, at most one each): \`'name is required'\` / \`'name must be a string'\` / \`'name must be at most 50 characters'\`; \`'email is required'\` / \`'email must be a string'\` / \`'email must contain @'\`; \`'role must be one of: user, admin'\`.
        2. Invalid → return \`{ ok: false, errors }\` (the string array).
        3. Valid → return \`{ ok: true, user: { name, email, role } }\` where \`role\` defaults to \`'user'\` and name/email are TRIMMED. Unknown body fields must not appear.
      `,
      difficulty: 3,
      starter: 'export function processRegistration(body) {\n  // your code here\n}\n',
      solution: code`
        export function processRegistration(body) {
          const errors = [];
          if (body.name === undefined) {
            errors.push('name is required');
          } else if (typeof body.name !== 'string') {
            errors.push('name must be a string');
          } else if (body.name.length > 50) {
            errors.push('name must be at most 50 characters');
          }
          if (body.email === undefined) {
            errors.push('email is required');
          } else if (typeof body.email !== 'string') {
            errors.push('email must be a string');
          } else if (!body.email.includes('@')) {
            errors.push('email must contain @');
          }
          if (body.role !== undefined && !['user', 'admin'].includes(body.role)) {
            errors.push('role must be one of: user, admin');
          }
          if (errors.length > 0) return { ok: false, errors };
          return {
            ok: true,
            user: {
              name: body.name.trim(),
              email: body.email.trim(),
              role: body.role ?? 'user',
            },
          };
        }
      `,
      tests: [
        {
          name: 'happy path with defaults and trimming',
          code: "assert.equal(typeof mod.processRegistration, 'function', 'export processRegistration'); assert.deepStrictEqual(mod.processRegistration({ name: '  Ada ', email: ' a@x.io ' }), { ok: true, user: { name: 'Ada', email: 'a@x.io', role: 'user' } });",
        },
        { name: 'explicit role kept', code: "assert.deepStrictEqual(mod.processRegistration({ name: 'Ada', email: 'a@x.io', role: 'admin' }), { ok: true, user: { name: 'Ada', email: 'a@x.io', role: 'admin' } });" },
        { name: 'collects all errors', code: "assert.deepStrictEqual(mod.processRegistration({ email: 'bad', role: 'root' }), { ok: false, errors: ['name is required', 'email must contain @', 'role must be one of: user, admin'] });" },
        { name: 'unknown fields stripped', code: "assert.deepStrictEqual(mod.processRegistration({ name: 'Ada', email: 'a@x.io', isAdmin: true }), { ok: true, user: { name: 'Ada', email: 'a@x.io', role: 'user' } });" },
        { name: 'wrong types reported', code: "assert.deepStrictEqual(mod.processRegistration({ name: 9, email: 9 }), { ok: false, errors: ['name must be a string', 'email must be a string'] });" },
      ],
      hints: [
        'Validate first (accumulate), return early on errors, only THEN build the clean user.',
        'Building `user` from named fields IS the clean-body step — `isAdmin: true` never gets a chance.',
        'Default the role with `?? \'user\'` and trim at the end, when you know the values are strings.',
      ],
      explanation:
        'This is the shape of every production POST handler: validate everything, bail with ALL the errors, then construct the stored object explicitly — validated, trimmed, defaulted, and allow-listed in a single literal. Order matters: trimming before type-checking would crash on a numeric name, so normalization happens only after validation proves the types. The `{ ok, ... }` result keeps the function pure and testable; the next course turns results like this into 400/201 responses.',
    }),
  ]
);

export default module_('rest-and-urls', 'REST & URLs', [
  urlsLesson,
  restDesignLesson,
  jsonApisLesson,
  validationLesson,
]);
