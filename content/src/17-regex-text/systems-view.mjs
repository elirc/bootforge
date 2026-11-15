import { lesson, fnEx, quiz, outputEx, writtenEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: systems-view ----------
// Log pipelines and URL routers are SIMULATED here as plain functions over
// strings: no real log shipper, gateway, or metrics backend is involved.

const ID = 'regex-text/text-algorithms/systems-view';

const ACCESS_FORMAT =
  'Access-log line format (one request per line, single spaces): `METHOD PATH STATUS DURATIONms`, for example `GET /api/users/42 200 35ms`. METHOD is uppercase letters, PATH starts with `/` and contains no spaces, STATUS is exactly 3 digits, DURATION is digits followed by `ms`.';

const parseAccessSrc = code`
  function parseAccess(line) {
    const m = /^([A-Z]+) (\\/\\S*) (\\d{3}) (\\d+)ms$/.exec(line.trim());
    return m ? { method: m[1], path: m[2], status: Number(m[3]), ms: Number(m[4]) } : null;
  }
`;
const normalizeSrc = code`
  function normalizePath(path) {
    return path
      .split('/')
      .map((seg) => (/^\\d+$/.test(seg) || /^[0-9a-f]{8,}$/i.test(seg) && /\\d/.test(seg) ? ':id' : seg))
      .join('/');
  }
`;

const systemsLesson = lesson(
  'systems-view',
  'Systems view: text processing at scale',
  `
## Regex in the request path and the log pipeline

Every production system is wrapped in text. Requests arrive as a request line and a URL; services write log lines; a log shipper parses those lines into fields; a metrics system counts them per route. The regex skills from this course are exactly what runs at each of those steps, just millions of times per minute. (Everything in this lesson is a **simulation** in plain functions: no real gateway or log backend is involved, but the logic is the logic those systems run.)

Three places it shows up:

1. **Routing.** A gateway or an Express app (you met \`app.get('/users/:id')\` in *Express APIs*) compiles each route pattern into a regex with named groups, tries the routes in order, and hands the captured params to a handler. That is *Named Groups & Backreferences* plus escaping.
2. **Log parsing.** In *CSV & Log Lines* you wrote \`parseLogLine\` for one line. A log pipeline runs that same anchored pattern over every line, drops or counts lines that do not match, and turns the rest into structured records.
3. **Metrics labels.** Dashboards group requests by route. Raw paths like \`/users/41\` and \`/users/42\` would make a separate series per user (called *high cardinality*), so the pipeline **normalizes** paths into templates like \`/users/:id\`. It is a \`replace\`, like the slug pipelines from *Slugs & Cleanup Pipelines*.

### Worked example: compiling a route pattern

~~~js
function matchRoute(pattern, path) {
  const source = pattern
    .split('/')
    .map((seg) => seg.startsWith(':')
      ? '(?<' + seg.slice(1) + '>[^/]+)'                 // 1. param -> named group
      : seg.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&'))     // 2. literal -> escaped
    .join('/');
  const m = new RegExp('^' + source + '$').exec(path);  // 3. anchor both ends
  return m ? { ...m.groups } : null;                     // 4. params or no match
}
matchRoute('/users/:id', '/users/42');      // { id: '42' }
matchRoute('/users/:id', '/users/42/x');    // null
~~~

Step 1 turns \`:id\` into a named group that stops at the next slash, because \`[^/]+\` cannot cross a segment. Step 2 escapes literal segments so a dot in \`/v1.0/\` means a dot and not "any character". Step 3 anchors the pattern; without \`^...$\`, \`/users/42/x\` would match too, and a request could reach the wrong handler. Step 4 copies the groups into a plain object, or returns \`null\` (no object at all) when there is no match.

### Why this matters at scale

- A regex that backtracks badly (nested quantifiers like \`(a+)+\`) is a **denial-of-service bug** when it runs on attacker-controlled input in a hot path. That attack is called ReDoS. Prefer anchored patterns with simple character classes, like the ones above.
- Parse once, early, into structure. Downstream services should consume fields, not re-run regexes on the raw line.
- Redact secrets **before** a line leaves the process. Once a token reaches a shared log index, many people can read it.

### Common mistakes

- Unanchored route or log patterns that match a substring and send traffic or data to the wrong place.
- Using raw paths, user ids, or request ids as metric labels. The series count explodes.
- Routes tried in the wrong order: \`/users/:id\` listed before \`/users/me\` captures \`me\` as an id.
- Forgetting to escape literal segments that contain \`.\`, \`+\` or \`(\`.
`,
  [
    quiz({
      slug: 'quiz-metric-cardinality',
      prompt:
        'A team labels its request-latency metric with the raw URL path (`/orders/918273`, `/orders/918274`, ...). The metrics bill and query times explode. What is the standard fix?',
      options: [
        'Normalize each path to its route template (`/orders/:id`) before using it as a label',
        'Sample only 1% of requests',
        'Store the paths in a bigger database',
        'Lowercase the paths',
      ],
      answer: 0,
      skills: ['system-design', 'observability'],
      hints: ['How many distinct label values does each design create?'],
      explanation:
        'Each distinct label value creates a separate time series. Raw paths give one series per order id, which is unbounded. Rewriting numeric and id-like segments to `:id` collapses them into one series per route. It is a regex replace like the cleanup pipelines earlier in this course, applied to keep a metrics system affordable.',
    }),
    quiz({
      slug: 'quiz-redos',
      prompt:
        'A log-ingest service validates every incoming line with `/^(\\w+\\s?)+$/`. One crafted 40-character line pins a CPU core for minutes. Why?',
      options: [
        'Nested quantifiers let the engine try exponentially many ways to split the input before failing (ReDoS)',
        'The `^` anchor makes the regex slow',
        '`\\w` does not match spaces',
        'Regexes cannot handle lines longer than 32 characters',
      ],
      answer: 0,
      skills: ['system-design', 'regex-basics'],
      hints: ['Count the ways `(\\w+\\s?)+` could divide `aaaa...a!` into groups.'],
      explanation:
        'With `(\\w+\\s?)+`, a run of word characters can be divided between the inner `+` and the outer `+` in exponentially many ways. When the line fails to match at the end, the backtracking engine tries them all. In a hot path that is a denial-of-service hole. The fix is a pattern with a single unambiguous way to match, such as `/^\\w+(\\s\\w+)*$/`, or a length limit before matching.',
    }),
    quiz({
      slug: 'quiz-route-order',
      prompt:
        'A router tries routes in order and uses the first match: `[/users/:id, /users/me]`. What happens to `GET /users/me`?',
      options: [
        'It matches `/users/:id` with `id = "me"`, so the `/users/me` handler never runs',
        'It matches `/users/me`, because literal routes always win over parameter routes',
        'It matches both and runs both handlers',
        'It is a 404',
      ],
      answer: 0,
      skills: ['system-design'],
      hints: ['Does `[^/]+` match the text `me`?'],
      explanation:
        'First-match routing is order-sensitive, and a param segment matches any non-slash text, including `me`. Gateways and frameworks like Express behave this way, so specific literal routes must come before parameterized ones. Some routers sort by specificity automatically. With plain first-match, you have to order the table yourself.',
    }),
    quiz({
      slug: 'quiz-parse-once',
      prompt:
        'Five downstream services each need the status code and route from every log line. Where should the regex parsing happen?',
      options: [
        'Once, at ingest: parse each line into a structured record that all consumers read',
        'In every consumer, so each can use its own regex',
        'In the dashboard, when someone views a chart',
        'Nowhere; search the raw log text with substring checks whenever a question comes up',
      ],
      answer: 0,
      skills: ['system-design', 'observability'],
      hints: ['How many times is the same line parsed in each design, and how many regexes must stay in sync?'],
      explanation:
        'Parsing at ingest runs each line through one regex once and produces fields every consumer can trust. Parsing in each consumer multiplies the CPU cost by five and creates five slightly different patterns that drift apart. That is why modern services log structured key=value or JSON lines in the first place.',
    }),
    outputEx({
      slug: 'output-status-tally',
      code: code`
        const log = 'GET /a 200 5ms\\nGET /b 500 9ms\\nPOST /a 201 7ms\\nbad line\\nGET /c 503 2ms';
        const tally = {};
        for (const m of log.matchAll(/^[A-Z]+ \\S+ (\\d)\\d\\d \\d+ms$/gm)) {
          const cls = m[1] + 'xx';
          tally[cls] = (tally[cls] ?? 0) + 1;
        }
        console.log(tally);
      `,
      skills: ['observability', 'capture-groups'],
      hints: ['The `m` flag makes `^` and `$` match at each line. The group captures only the first digit of the status.'],
      explanation:
        "With the `m` flag, each line is matched separately. `bad line` does not fit the anchored shape, so it is skipped. The capture group holds only the first status digit, which buckets 200 and 201 into `2xx` and 500 and 503 into `5xx`. Status-class counts like `{ '2xx': 2, '5xx': 2 }` are the first panel of almost every service dashboard.",
    }),
    outputEx({
      slug: 'output-route-groups',
      code: code`
        const route = /^\\/orgs\\/(?<org>[^/]+)\\/repos\\/(?<repo>[^/]+)$/;
        const params = (path) => JSON.stringify(route.exec(path)?.groups ?? null);
        console.log(params('/orgs/acme/repos/api'));
        console.log(params('/orgs/acme/repos/api/issues'));
        console.log(params('/orgs/acme/repos/'));
      `,
      skills: ['system-design', 'capture-groups'],
      hints: ['`[^/]+` needs at least one non-slash character, and `$` forbids anything after it.'],
      explanation:
        "The first path fits exactly, so the named groups give the router its params. The second has an extra segment, and the `$` anchor rejects it, so `exec` returns null and the helper prints `null`. The third has an empty repo segment, and `[^/]+` requires at least one character. A router built from anchored named-group patterns either hands a handler complete params or does not match at all.",
    }),
    ...variants(
      [
        {
          slug: 'parse-access-line',
          title: 'Parse an access-log line',
          fn: 'parseAccessLine',
          prompt: `Export \`parseAccessLine(line)\` returning \`{ method, path, status, ms }\` (status and ms as numbers), or \`null\` if the line does not fit the format. Ignore leading and trailing whitespace. This is \`parseLogLine\` from *CSV & Log Lines*, now as the first stage of a log pipeline: lines that do not parse must be rejected, not half-read.\n\n${ACCESS_FORMAT}`,
          starter: 'export function parseAccessLine(line) {\n  // one anchored regex with four captures\n}\n',
          solution: code`
            export function parseAccessLine(line) {
              const m = /^([A-Z]+) (\\/\\S*) (\\d{3}) (\\d+)ms$/.exec(line.trim());
              return m ? { method: m[1], path: m[2], status: Number(m[3]), ms: Number(m[4]) } : null;
            }
          `,
          cases: [
            { args: ['GET /api/users/42 200 35ms'], expect: { method: 'GET', path: '/api/users/42', status: 200, ms: 35 } },
            { args: ['  POST /login 401 120ms  '], expect: { method: 'POST', path: '/login', status: 401, ms: 120 } },
            { args: ['GET /x 2000 5ms'], expect: null },
            { args: ['get /x 200 5ms'], expect: null },
            { args: ['GET /x 200 5ms extra'], expect: null },
            { args: ['GET x 200 5ms'], expect: null },
          ],
          hint: 'Anchor with ^ and $ after trimming. Capture ([A-Z]+), (\\/\\S*), (\\d{3}), (\\d+) and convert the numbers.',
          why: 'Anchoring both ends turns the regex into a format check and an extractor at once. A line with an extra field or a 4-digit status cannot sneak through as a partial match. Converting status and ms to numbers here, once, means every downstream consumer gets typed fields, which is the parse-at-ingest principle from the lesson.',
          skills: ['observability', 'text-parsing'],
        },
        {
          slug: 'normalize-route',
          title: 'Normalize paths for metrics',
          fn: 'normalizePath',
          prompt:
            "Export `normalizePath(path)` that rewrites id-like path segments to `:id` so they can be used as metric labels. A segment is id-like if it is all digits, OR it is 8+ hex characters (`0-9a-f`, any case) containing at least one digit. Other segments are unchanged. `/users/42/posts` → `/users/:id/posts`, `/files/9f86d081aa` → `/files/:id`, `/feedface` → `/feedface` (no digit, so it is a word, not an id).",
          starter: "export function normalizePath(path) {\n  // split on '/', test each segment, join back\n}\n",
          solution: code`
            export function normalizePath(path) {
              return path
                .split('/')
                .map((seg) => (/^\\d+$/.test(seg) || (/^[0-9a-f]{8,}$/i.test(seg) && /\\d/.test(seg)) ? ':id' : seg))
                .join('/');
            }
          `,
          cases: [
            { args: ['/users/42/posts'], expect: '/users/:id/posts' },
            { args: ['/files/9f86d081aa'], expect: '/files/:id' },
            { args: ['/feedface'], expect: '/feedface' },
            { args: ['/v2/orders/7/items/1003'], expect: '/v2/orders/:id/items/:id' },
            { args: ['/health'], expect: '/health' },
            { args: ['/a/ABCDEF0123'], expect: '/a/:id' },
          ],
          hint: 'Test each segment with two anchored regexes. `v2` is not all digits and is shorter than 8 characters, so it stays.',
          why: 'Normalizing per segment with anchored tests is what keeps `/v2/` as a version while `7` and `1003` become `:id`. The "must contain a digit" rule stops ordinary hex-looking words like `feedface` from being collapsed. Real pipelines tune these rules carefully, because every wrongly kept id becomes a new metric series.',
          skills: ['observability', 'regex-replace'],
        },
        {
          slug: 'match-route',
          title: 'Compile and match a route pattern',
          fn: 'matchRoute',
          prompt:
            "Export `matchRoute(pattern, path)`. Pattern segments starting with `:` are params that match one non-empty segment (no `/`). All other segments must match literally, and regex metacharacters in them (for example `.`) are literal. The whole path must match. Return an object of params (`{}` when the pattern has none), or `null`. `matchRoute('/users/:id', '/users/42')` → `{ id: '42' }`. This is what `app.get('/users/:id')` did for you in *Express APIs*.",
          starter: 'export function matchRoute(pattern, path) {\n  // build a regex: params -> named groups, literals -> escaped; anchor it\n}\n',
          solution: code`
            export function matchRoute(pattern, path) {
              const source = pattern
                .split('/')
                .map((seg) => (seg.startsWith(':') ? '(?<' + seg.slice(1) + '>[^/]+)' : seg.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&')))
                .join('/');
              const m = new RegExp('^' + source + '$').exec(path);
              return m ? { ...m.groups } : null;
            }
          `,
          cases: [
            { args: ['/users/:id', '/users/42'], expect: { id: '42' } },
            { args: ['/orgs/:org/repos/:repo', '/orgs/acme/repos/api'], expect: { org: 'acme', repo: 'api' } },
            { args: ['/users/:id', '/users/42/extra'], expect: null },
            { args: ['/users/:id', '/users/'], expect: null },
            { args: ['/v1.0/status', '/v1x0/status'], expect: null },
            { args: ['/v1.0/status', '/v1.0/status'], expect: {} },
          ],
          hint: 'Map each segment: `:name` becomes `(?<name>[^/]+)`, and literals get escaped with a replace. Then use `new RegExp("^" + source + "$")`.',
          why: "Named groups make the params fall out by name, `[^/]+` keeps a param inside one segment, and escaping stops `/v1.0/` from matching `/v1x0/`. The anchors make the match exact, so a longer path is not routed to a shorter pattern's handler. `{ ...m.groups }` also handles the no-param case, because spreading `undefined` gives `{}`.",
          skills: ['system-design', 'capture-groups'],
        },
        {
          slug: 'route-table',
          title: 'First-match route table',
          fn: 'routeRequest',
          prompt:
            "Export `routeRequest(routes, method, path)`. `routes` is an ordered array of `{ name, method, pattern }` using the same pattern rules as `matchRoute` (`:param` is one non-empty segment; literals are literal; the whole path must match). Return `{ name, params }` for the FIRST route whose method equals `method` and whose pattern matches, or `null` if none do (the gateway answers 404).",
          starter: 'export function routeRequest(routes, method, path) {\n  // compile each pattern, return the first route that matches\n}\n',
          solution: code`
            function compile(pattern) {
              const source = pattern
                .split('/')
                .map((seg) => (seg.startsWith(':') ? '(?<' + seg.slice(1) + '>[^/]+)' : seg.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&')))
                .join('/');
              return new RegExp('^' + source + '$');
            }
            export function routeRequest(routes, method, path) {
              for (const r of routes) {
                if (r.method !== method) continue;
                const m = compile(r.pattern).exec(path);
                if (m) return { name: r.name, params: { ...m.groups } };
              }
              return null;
            }
          `,
          cases: [
            { args: [[{ name: 'me', method: 'GET', pattern: '/users/me' }, { name: 'user', method: 'GET', pattern: '/users/:id' }], 'GET', '/users/me'], expect: { name: 'me', params: {} } },
            { args: [[{ name: 'me', method: 'GET', pattern: '/users/me' }, { name: 'user', method: 'GET', pattern: '/users/:id' }], 'GET', '/users/7'], expect: { name: 'user', params: { id: '7' } } },
            { args: [[{ name: 'user', method: 'GET', pattern: '/users/:id' }, { name: 'me', method: 'GET', pattern: '/users/me' }], 'GET', '/users/me'], expect: { name: 'user', params: { id: 'me' } } },
            { args: [[{ name: 'user', method: 'GET', pattern: '/users/:id' }, { name: 'update', method: 'PUT', pattern: '/users/:id' }], 'PUT', '/users/3'], expect: { name: 'update', params: { id: '3' } } },
            { args: [[{ name: 'user', method: 'GET', pattern: '/users/:id' }], 'DELETE', '/users/3'], expect: null },
          ],
          hint: 'Reuse your matchRoute compiler. Skip routes with the wrong method, and return on the first regex match.',
          why: 'This is the dispatch loop inside a gateway or framework router. The third case shows the ordering trap from the quiz: with the param route first, `me` is captured as an id. Checking the method first is cheap and also lets one path serve different handlers for GET and PUT.',
          skills: ['system-design'],
        },
        {
          slug: 'parse-logfmt',
          title: 'Parse structured logfmt lines',
          fn: 'parseLogfmt',
          prompt:
            'Many services log in *logfmt*: space-separated `key=value` pairs, where a value containing spaces is wrapped in double quotes. Export `parseLogfmt(line)` returning an object of string values. Keys are `[A-Za-z_][\\w.]*`. A value is either `"..."` (no escaped quotes, quotes removed) or a run of non-space characters. Ignore any text that is not a pair. `level=info msg="user login" user=42` → `{ level: "info", msg: "user login", user: "42" }`. This builds on `parseKeyValue` from *CSV & Log Lines*.',
          starter: 'export function parseLogfmt(line) {\n  // matchAll over key=value pairs; the value is quoted OR unquoted\n}\n',
          solution: code`
            export function parseLogfmt(line) {
              const out = {};
              for (const m of line.matchAll(/([A-Za-z_][\\w.]*)=(?:"([^"]*)"|(\\S*))/g)) {
                out[m[1]] = m[2] !== undefined ? m[2] : m[3];
              }
              return out;
            }
          `,
          cases: [
            { args: ['level=info msg="user login" user=42'], expect: { level: 'info', msg: 'user login', user: '42' } },
            { args: ['ts=1000 http.status=503 route=/orders/:id'], expect: { ts: '1000', 'http.status': '503', route: '/orders/:id' } },
            { args: ['msg="" ok=true'], expect: { msg: '', ok: 'true' } },
            { args: ['no pairs here'], expect: {} },
          ],
          nudge: "Each pair is a key, '=', and either a quoted value or a run of non-spaces. Match all pairs with one global regex.",
          hint: 'Use alternation in a non-capturing group: `(?:"([^"]*)"|(\\S*))`. Exactly one of the two captures is defined.',
          why: 'Alternation with two captures handles both value shapes in one pass. Whichever branch matched holds the value and the other is `undefined`. Structured formats like logfmt exist so this parse is trivial and unambiguous at ingest, instead of every consumer guessing at free text.',
          skills: ['observability', 'capture-groups'],
        },
        {
          slug: 'redact-secrets',
          title: 'Redact secrets before shipping logs',
          fn: 'redactSecrets',
          prompt:
            'Export `redactSecrets(line)` that hides secrets before a log line leaves the service. (1) For keys `password`, `token`, `secret` or `api_key` (any case) followed by `=`, replace the value (a run of non-space characters) with `[REDACTED]`, keeping the key and `=`. (2) Replace `Bearer <credential>` (any case for "Bearer") with `Bearer [REDACTED]`. Leave everything else unchanged. Keys must be whole words, so `mytoken=abc` is not redacted.',
          starter: 'export function redactSecrets(line) {\n  // two replaces: sensitive key=value pairs, then bearer credentials\n}\n',
          solution: code`
            export function redactSecrets(line) {
              return line
                .replace(/\\b(password|token|secret|api_key)=\\S+/gi, '$1=[REDACTED]')
                .replace(/\\b(bearer) \\S+/gi, '$1 [REDACTED]');
            }
          `,
          cases: [
            { args: ['login user=ada password=hunter2 ok'], expect: 'login user=ada password=[REDACTED] ok' },
            { args: ['TOKEN=abc.def api_key=K1'], expect: 'TOKEN=[REDACTED] api_key=[REDACTED]' },
            { args: ['auth: Bearer eyJhbGciOi.x.y from 10.0.0.1'], expect: 'auth: Bearer [REDACTED] from 10.0.0.1' },
            { args: ['mytoken=abc user=1'], expect: 'mytoken=abc user=1' },
            { args: ['nothing secret here'], expect: 'nothing secret here' },
          ],
          hint: 'Capture the key so `$1` keeps its original case. `\\b` before the key rules out `mytoken`.',
          why: 'Redaction has to happen in the process that writes the line, because a log index is shared and kept for a long time. The `\\b` word boundary stops false positives like `mytoken`, while `$1` keeps the original key text, so the line stays readable. Note the last case: the plain word "secret" is left alone because it is not followed by `=`.',
          skills: ['system-design', 'regex-replace'],
        },
        {
          slug: 'trace-lines',
          title: 'Follow one request across services',
          fn: 'traceLines',
          prompt:
            'Every service in a request path logs the same request id as `req=<id>`. Export `traceLines(lines, id)` returning the lines that contain exactly `req=<id>`, in order. The id must be followed by a space or the end of the line (so `req=ab1` does not match `req=ab12`), and must be preceded by the start of the line or a space. Ids may contain regex metacharacters like `.`, which must be literal.',
          starter: 'export function traceLines(lines, id) {\n  // escape the id, build a bounded pattern, filter\n}\n',
          solution: code`
            export function traceLines(lines, id) {
              const safe = id.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&');
              const re = new RegExp('(^| )req=' + safe + '( |$)');
              return lines.filter((l) => re.test(l));
            }
          `,
          cases: [
            { args: [['gw req=ab1 GET /x', 'api req=ab12 db', 'db req=ab1 query', 'api req=zz9'], 'ab1'], expect: ['gw req=ab1 GET /x', 'db req=ab1 query'] },
            { args: [['a req=r.1 x', 'b req=rx1 y'], 'r.1'], expect: ['a req=r.1 x'] },
            { args: [['xreq=k1 bad', 'req=k1'], 'k1'], expect: ['req=k1'] },
            { args: [[], 'k1'], expect: [] },
          ],
          hint: '`\\b` alone is not enough after an id ending in a dot. Use `( |$)` and `(^| )` as explicit boundaries.',
          why: 'Correlating one request across gateway, API, and database logs is the plain-text ancestor of distributed tracing. Exact boundaries matter: a substring match on `ab1` would pull in `ab12` and mix two unrelated requests. Escaping the id comes from the same discipline as route literals: data must never be treated as pattern syntax.',
          skills: ['observability', 'regex-basics'],
        },
        {
          slug: 'match-host',
          title: 'Virtual-host routing with wildcards',
          fn: 'matchHost',
          prompt:
            "A load balancer picks a backend by Host header. Export `matchHost(pattern, host)` returning a boolean. Matching is case-insensitive. A leading `*.` in the pattern matches exactly ONE extra DNS label (letters, digits, hyphens; at least one character). All other characters are literal, so dots are real dots. `*.example.com` matches `api.example.com` but not `example.com` or `a.b.example.com`.",
          starter: 'export function matchHost(pattern, host) {\n  // escape the pattern, turn a leading *. into one label, anchor it\n}\n',
          solution: code`
            export function matchHost(pattern, host) {
              let source = pattern.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&');
              source = source.replace(/^\\\\\\*\\\\\\./, '[a-z0-9-]+\\\\.');
              return new RegExp('^' + source + '$', 'i').test(host);
            }
          `,
          cases: [
            { args: ['*.example.com', 'api.example.com'], expect: true },
            { args: ['*.example.com', 'example.com'], expect: false },
            { args: ['*.example.com', 'a.b.example.com'], expect: false },
            { args: ['*.example.com', 'API.Example.COM'], expect: true },
            { args: ['example.com', 'exampleXcom'], expect: false },
            { args: ['shop.example.com', 'shop.example.com'], expect: true },
          ],
          nudge: "Build a regex from the pattern. Escape dots and other special characters before you give '*.' its meaning.",
          hint: 'Escape everything first, then replace the escaped prefix `\\*\\.` with `[a-z0-9-]+\\.`. Use the `i` flag.',
          why: "Escaping first and then re-enabling just the wildcard is a safe way to build a regex from a config string, because nothing else in the pattern can act as syntax. `[a-z0-9-]+` cannot cross a dot, which is what limits the wildcard to one label (TLS wildcard certificates have the same rule). The anchors stop `example.com.evil.net` from matching.",
          skills: ['system-design', 'regex-basics'],
        },
        {
          slug: 'parse-duration',
          title: 'Parse timeout settings from config',
          fn: 'parseDuration',
          prompt:
            "Service configs write timeouts as text: `250ms`, `2s`, `1.5s`, `3m`. Export `parseDuration(text)` returning the number of milliseconds, or `null` for anything invalid. Accept optional surrounding whitespace, a non-negative decimal number (`1`, `1.5`; not `.5` or `1.`), and a unit of exactly `ms`, `s` or `m`. Round the result to the nearest whole millisecond.",
          starter: 'export function parseDuration(text) {\n  // one anchored regex: number group + unit group\n}\n',
          solution: code`
            export function parseDuration(text) {
              const m = /^\\s*(\\d+(?:\\.\\d+)?)(ms|s|m)\\s*$/.exec(text);
              if (!m) return null;
              const factor = { ms: 1, s: 1000, m: 60000 }[m[2]];
              return Math.round(Number(m[1]) * factor);
            }
          `,
          cases: [
            { args: ['250ms'], expect: 250 },
            { args: [' 1.5s '], expect: 1500 },
            { args: ['3m'], expect: 180000 },
            { args: ['2'], expect: null },
            { args: ['.5s'], expect: null },
            { args: ['10 s'], expect: null },
            { args: ['5h'], expect: null },
          ],
          nudge: "Split the text into a number and a unit, check both, and convert with a factor per unit.",
          hint: 'Capture the number and the unit as two groups and anchor with `$`, so `5ms` cannot be read as `5m` plus junk. A lookup table maps each unit to its factor.',
          why: 'A unitless `2` is rejected on purpose: if a service guesses whether `2` means seconds or milliseconds, it can end up with a timeout 1000 times wrong. Anchoring forces the whole value to be one number plus one known unit, so a typo fails loudly at startup instead of quietly at 3 a.m. Timeouts are the first line of reliability, so their config deserves strict parsing.',
          skills: ['reliability', 'validation'],
        },
        {
          slug: 'slow-routes',
          title: 'Find slow routes in a log batch',
          fn: 'slowRoutes',
          reviewOf: `${ID}/route-metrics`,
          prompt: `Export \`slowRoutes(lines, thresholdMs)\` returning a sorted array of distinct route keys \`"METHOD /normalized/path"\` for which at least one parsed request took MORE than \`thresholdMs\`. Skip lines that do not parse. Normalize paths with the rule from \`normalizePath\`: a segment that is all digits, or 8+ hex characters containing a digit, becomes \`:id\`.\n\n${ACCESS_FORMAT}`,
          starter: 'export function slowRoutes(lines, thresholdMs) {\n  // parse, filter by ms, normalize, dedupe with a Set, sort\n}\n',
          solution: code`
            ${parseAccessSrc}
            ${normalizeSrc}
            export function slowRoutes(lines, thresholdMs) {
              const keys = new Set();
              for (const line of lines) {
                const r = parseAccess(line);
                if (r && r.ms > thresholdMs) keys.add(r.method + ' ' + normalizePath(r.path));
              }
              return [...keys].sort();
            }
          `,
          cases: [
            { args: [['GET /users/1 200 900ms', 'GET /users/2 200 20ms', 'POST /orders 201 50ms', 'GET /health 200 1ms'], 100], expect: ['GET /users/:id'] },
            { args: [['GET /a 200 101ms', 'garbage 999999ms', 'POST /b/77 500 300ms', 'GET /a 200 100ms'], 100], expect: ['GET /a', 'POST /b/:id'] },
            { args: [['GET /a 200 100ms'], 100], expect: [] },
          ],
          nudge: "Parse each line, skip the ones that fail, normalise the path, and keep each slow route key once.",
          hint: 'Reuse parseAccessLine and normalizePath as helpers. A Set dedupes route keys, and `.sort()` gives a stable result.',
          why: 'This is a small version of a "slowest endpoints" report: parse, filter, normalize, dedupe. Normalizing before deduping is what makes `/users/1` and `/users/2` count as one route. The threshold is strict (`>`), so exactly 100ms with threshold 100 is not slow. The full route-metrics challenge adds per-route counts, errors, and maximums.',
          skills: ['observability', 'text-parsing'],
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: p.prompt,
          fn: p.fn,
          difficulty: 2,
          starter: p.starter,
          solution: p.solution,
          cases: p.cases,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
          skills: p.skills,
          reviewOf: p.reviewOf,
        })
    ),
    writtenEx({
      slug: 'review-log-pipeline',
      title: 'Design review: a regex log pipeline',
      difficulty: 2,
      format: 'pr-review',
      skills: ['system-design', 'observability'],
      prompt: code`
        You are reviewing a design doc for "ingest-v2", a service that receives about 50,000 access-log lines per
        second from 40 API servers and powers the latency dashboard. The doc proposes:

        1. Each line is validated with /(.*\\s?)+(\\d{3}).*ms/ and then the fields are re-extracted in each of the
           four consumer services (dashboard, alerting, billing, audit) with their own regexes.
        2. The latency metric is labeled with the raw request path, e.g. /orders/918273/items/55.
        3. Lines are shipped as-is; "we will redact secrets later in the search index".
        4. Lines that fail validation are silently dropped.

        Write a review: identify the problems, propose concrete changes (patterns, where parsing happens, labels,
        redaction, malformed-line handling), and explain the impact at this scale. Refer to techniques from this course.
      `,
      starter: 'Problems:\n\nProposed changes:\n\nImpact at 50k lines/s:\n',
      solution: code`
        Problems:
        - The validation regex is unanchored and has a nested quantifier ((.*\\s?)+). On a near-miss line the
          backtracking engine can take exponential time, so one hostile or corrupted line can stall a core (ReDoS).
          It also accepts garbage, since unanchored .* matches almost anything.
        - Parsing four more times downstream multiplies CPU cost and creates four patterns that will drift apart,
          so billing and the dashboard may disagree about the same line.
        - Raw paths as labels create one time series per order and item id. Cardinality is unbounded and the metrics
          backend will slow down or cost a lot.
        - Shipping unredacted lines puts tokens and passwords into transport, buffers, and the index, where many
          people can read them. "Later" redaction is too late.
        - Silently dropping malformed lines hides breakage: a format change on one server would look like a traffic drop.

        Proposed changes:
        - Parse once at ingest with one anchored, linear pattern such as ^([A-Z]+) (\\/\\S*) (\\d{3}) (\\d+)ms$, and emit
          structured records (or have services log logfmt/JSON) that every consumer reads.
        - Normalize paths to route templates (digit and hex-id segments become :id) before labeling, or better,
          have the router log its matched route pattern.
        - Redact in the producing service: \\b(password|token|secret|api_key)=\\S+ and Bearer credentials,
          before the line is written.
        - Count malformed lines per source server as a metric and alert on a spike. Keep a small sample for debugging.

        Impact: one linear-time regex per line at 50k/s is cheap. Exponential backtracking or five times the parsing
        is not. Bounded labels keep dashboards fast, and early redaction shrinks the blast radius of a leak.
      `,
      rubric: [
        { id: 'redos', label: 'Identifies the nested-quantifier, unanchored regex as a ReDoS and correctness risk and proposes an anchored linear pattern.' },
        { id: 'parse-once', label: 'Recommends parsing once at ingest into structured fields instead of re-parsing in each consumer.' },
        { id: 'cardinality', label: 'Explains that raw paths make unbounded metric cardinality and proposes normalizing to route templates.' },
        { id: 'redact-early', label: 'Moves secret redaction into the producing service, before lines leave the process.' },
        { id: 'malformed-visible', label: 'Makes malformed lines visible (a counter or alert per source) instead of silently dropping them.' },
      ],
      hints: ['Go through the four numbered points. Each one has a concrete flaw.', 'For each fix, name the regex technique from this course that implements it.'],
      explanation:
        'Each flaw in this doc is small at 10 lines per second and serious at 50,000. Unanchored nested quantifiers become a denial-of-service hole. Duplicate parsing becomes inconsistent numbers. Raw-path labels become a metrics outage. Late redaction becomes a credential leak. The fixes are the techniques this course taught: anchored patterns, parse once, replace-based normalization, and redaction with captures, placed at the right point in the pipeline.',
    }),
    fnEx({
      slug: 'route-metrics',
      title: 'Challenge: per-route metrics from raw logs',
      difficulty: 3,
      fn: 'routeMetrics',
      skills: ['system-design', 'observability'],
      prompt: `Build the core of a metrics pipeline. Export \`routeMetrics(lines)\` that:\n\n1. parses each line (skip lines that do not parse, but count them);\n2. normalizes the path (a segment that is all digits, or 8+ hex characters containing a digit, becomes \`:id\`);\n3. aggregates per route key \`"METHOD /normalized/path"\` into \`{ route, count, errors, maxMs }\`, where \`errors\` counts statuses >= 500.\n\nReturn \`{ routes, malformed }\`: \`routes\` sorted by \`route\` ascending, \`malformed\` the number of lines skipped. This combines \`parseAccessLine\`, \`normalizePath\`, and the counting patterns from *Normalizing & Comparing Text*.\n\n${ACCESS_FORMAT}`,
      starter: code`
        export function routeMetrics(lines) {
          // parse -> normalize -> aggregate in a Map -> sort
        }
      `,
      solution: code`
        ${parseAccessSrc}
        ${normalizeSrc}
        export function routeMetrics(lines) {
          const byRoute = new Map();
          let malformed = 0;
          for (const line of lines) {
            const r = parseAccess(line);
            if (!r) { malformed++; continue; }
            const route = r.method + ' ' + normalizePath(r.path);
            const agg = byRoute.get(route) ?? { route, count: 0, errors: 0, maxMs: 0 };
            agg.count++;
            if (r.status >= 500) agg.errors++;
            agg.maxMs = Math.max(agg.maxMs, r.ms);
            byRoute.set(route, agg);
          }
          const routes = [...byRoute.values()].sort((a, b) => (a.route < b.route ? -1 : a.route > b.route ? 1 : 0));
          return { routes, malformed };
        }
      `,
      cases: [
        {
          args: [['GET /users/1 200 30ms', 'GET /users/2 503 90ms', 'POST /orders 201 45ms', 'oops', 'GET /users/3 200 12ms']],
          expect: {
            routes: [
              { route: 'GET /users/:id', count: 3, errors: 1, maxMs: 90 },
              { route: 'POST /orders', count: 1, errors: 0, maxMs: 45 },
            ],
            malformed: 1,
          },
        },
        {
          args: [['GET /files/9f86d081aa 500 7ms', 'GET /files/abc 200 3ms', 'GET /files/1234abcd99 499 70ms', 'GET /x 200 5ms trailing']],
          expect: {
            routes: [
              { route: 'GET /files/:id', count: 2, errors: 1, maxMs: 70 },
              { route: 'GET /files/abc', count: 1, errors: 0, maxMs: 3 },
            ],
            malformed: 1,
          },
        },
        { args: [[]], expect: { routes: [], malformed: 0 } },
        {
          args: [['DELETE /a/5 204 1ms', 'GET /a/5 200 2ms', '  GET /a/6 200 9ms  ']],
          expect: {
            routes: [
              { route: 'DELETE /a/:id', count: 1, errors: 0, maxMs: 1 },
              { route: 'GET /a/:id', count: 2, errors: 0, maxMs: 9 },
            ],
            malformed: 0,
          },
        },
      ],
      hints: [
        'Write parseAccess and normalizePath as helpers first. They are the two earlier drills.',
        'A Map from route key to an aggregate object lets you update count, errors and maxMs in one pass.',
        'Sort with a comparator on `route`. 499 is not an error, but 500 is.',
      ],
      explanation:
        'This is the data path behind a service dashboard, built from this course\'s parts: an anchored parser rejects malformed lines and counts them, normalization keeps the key space bounded, and a single-pass Map aggregation produces the per-route numbers. Counting malformed lines instead of dropping them silently means a log-format change shows up as a number, not as missing traffic. Sorting by route makes the output deterministic for dashboards and tests.',
    }),
  ]
);

export default systemsLesson;
