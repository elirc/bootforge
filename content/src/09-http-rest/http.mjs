import { lesson, module_, codeEx, fnEx, quiz, outputEx, variants, code } from '../_lib.mjs';

// ---------- Lesson: requests-and-responses ----------

const requestsLesson = lesson(
  'requests-and-responses',
  'Anatomy of a Request & Response',
  `
## What actually goes over the wire

Every HTTP exchange is two messages. The client sends a **request**; the server answers with a **response**. Strip away the networking and each one is startlingly simple.

A request has four parts:

- **method** — the verb: \`GET\`, \`POST\`, \`PUT\`, \`PATCH\`, \`DELETE\`, ...
- **path** — which resource: \`/users/42\`
- **headers** — key/value metadata: \`content-type: application/json\`
- **body** — the payload (often absent; \`GET\` requests normally have none)

A response has three: a **status code** (\`200\`, \`404\`, ...), **headers**, and a **body**.

In this course we model requests as plain JavaScript objects so every exercise is a pure function — no network needed:

\`\`\`js
const req = {
  method: 'POST',
  path: '/users',
  headers: { 'content-type': 'application/json' },
  body: { name: 'Ada' },
};
\`\`\`

Line by line: \`method\` is always stored **uppercase** by convention. \`path\` starts with \`/\`. Header names are stored **lowercase** — HTTP header names are case-insensitive (\`Content-Type\` and \`content-type\` are the same header), and lowercasing on the way in means you can look them up with plain property access. \`body\` holds the parsed payload, or \`null\` when there is none.

### Common mistakes

- Treating header names as case-sensitive. \`req.headers['Content-Type']\` misses \`'content-type'\` — normalize to lowercase once, at the edge.
- Assuming every request has a body. \`GET\` and \`DELETE\` usually don't; always handle \`body: null\`.
`,
  [
    quiz({
      slug: 'quiz-request-parts',
      prompt: 'Which of these is NOT part of an HTTP *request*?',
      options: ['The method', 'The path', 'The status code', 'The headers'],
      answer: 2,
      explanation:
        'Status codes belong to the response — they are the server\'s verdict on the request. A request carries a method, a path, headers, and (sometimes) a body; it cannot know its own outcome in advance.',
    }),
    quiz({
      slug: 'quiz-header-case',
      prompt: 'A client sends the header `Content-Type: application/json`. Your server stores headers lowercased. Is any information lost?',
      options: [
        'Yes — `Content-Type` and `content-type` are two different headers to the server',
        'No — HTTP header *names* are case-insensitive, so lowercasing is safe',
        'Yes — the value must also be lowercased to match',
        'Only if the request is HTTPS',
      ],
      answer: 1,
      explanation:
        'The HTTP spec says header names are case-insensitive, so `Content-Type`, `content-type`, and `CONTENT-TYPE` are the same header. Normalizing names to lowercase at the edge is exactly what real frameworks (including Node and Express) do. Header *values* keep their case — `application/json` stays as sent.',
    }),
    quiz({
      slug: 'quiz-get-body',
      prompt: 'Your `req` object for an incoming `GET /users` request — what is in `req.body`?',
      options: [
        'An empty object `{}` — every request has a body',
        '`null` (or similar "nothing") — GET requests normally carry no body',
        'The query string',
        'The list of users being fetched',
      ],
      answer: 1,
      explanation:
        'GET requests ask for data; they do not send a payload. In our simulation that is `body: null`. (The users being fetched arrive in the *response* body — the request only names what it wants via the path.)',
    }),
    outputEx({
      slug: 'output-request-fields',
      code: code`
        const req = {
          method: 'POST',
          path: '/orders',
          headers: { 'content-type': 'application/json', authorization: 'Bearer abc123' },
          body: { item: 'coffee', qty: 2 },
        };
        console.log(req.method + ' ' + req.path);
        console.log(req.headers['content-type']);
        console.log(req.body.qty);
      `,
      explanation:
        'A request object is just an object: `req.method + \' \' + req.path` prints the request line (`POST /orders`), header lookup is plain bracket access with the lowercase name, and the parsed body is a normal object you can reach into (`req.body.qty` → 2).',
    }),
    outputEx({
      slug: 'output-response-shape',
      difficulty: 1,
      code: code`
        const response = {
          status: 404,
          headers: { 'content-type': 'application/json' },
          body: { error: 'not found' },
        };
        console.log(response.status);
        console.log(typeof response.body);
        console.log(response.body.error);
      `,
      explanation:
        'Responses mirror requests but swap method/path for a status code. `response.status` is the number 404, the body is a plain object (so `typeof` says `object`), and the error message is one property access away.',
    }),
    ...variants(
      [
        {
          slug: 'make-request',
          title: 'Build a request object',
          fn: 'makeRequest',
          desc: "takes `(method, path)` and returns `{ method, path, headers: {}, body: null }`, with the method uppercased (e.g. `makeRequest('get', '/users')` → `{ method: 'GET', path: '/users', headers: {}, body: null }`)",
          cases: [
            { args: ['get', '/users'], expect: { method: 'GET', path: '/users', headers: {}, body: null } },
            { args: ['POST', '/orders'], expect: { method: 'POST', path: '/orders', headers: {}, body: null } },
            { args: ['delete', '/users/9'], expect: { method: 'DELETE', path: '/users/9', headers: {}, body: null } },
          ],
          sol: "export function makeRequest(method, path) {\n  return { method: method.toUpperCase(), path, headers: {}, body: null };\n}",
          nudge: "Four fields, and only the method needs changing before it goes into the object.",
          hint: 'Return an object literal; call `.toUpperCase()` on the method.',
          why: 'Normalizing the method to uppercase at construction time means every later comparison (`req.method === \'GET\'`) is simple and safe. Fresh empty headers and a null body are the correct defaults for "no metadata, no payload yet".',
        },
        {
          slug: 'build-get',
          title: 'GET request builder',
          fn: 'buildGet',
          desc: "takes a path and returns a complete GET request object: `{ method: 'GET', path, headers: {}, body: null }`",
          cases: [
            { args: ['/users'], expect: { method: 'GET', path: '/users', headers: {}, body: null } },
            { args: ['/users/42'], expect: { method: 'GET', path: '/users/42', headers: {}, body: null } },
            { args: ['/'], expect: { method: 'GET', path: '/', headers: {}, body: null }, label: 'root path' },
          ],
          sol: "export function buildGet(path) {\n  return { method: 'GET', path, headers: {}, body: null };\n}",
          nudge: "Only the path varies; method, headers and body are always the same for this builder.",
          hint: 'Hard-code the method; the path is the only variable part.',
          why: 'Specialized builders like this read better at call sites than `makeRequest(\'GET\', ...)` everywhere. A GET has no body by definition, so `body: null` is baked in rather than left to the caller.',
        },
        {
          slug: 'build-post',
          title: 'POST request builder',
          fn: 'buildPost',
          desc: "takes `(path, body)` and returns `{ method: 'POST', path, headers: { 'content-type': 'application/json' }, body }` — a POST carrying JSON",
          cases: [
            { args: ['/users', { name: 'Ada' }], expect: { method: 'POST', path: '/users', headers: { 'content-type': 'application/json' }, body: { name: 'Ada' } } },
            { args: ['/logs', { level: 'warn' }], expect: { method: 'POST', path: '/logs', headers: { 'content-type': 'application/json' }, body: { level: 'warn' } } },
            { args: ['/orders', { items: [] }], expect: { method: 'POST', path: '/orders', headers: { 'content-type': 'application/json' }, body: { items: [] } }, label: 'body passes through as given' },
          ],
          sol: "export function buildPost(path, body) {\n  return {\n    method: 'POST',\n    path,\n    headers: { 'content-type': 'application/json' },\n    body,\n  };\n}",
          nudge: "Compare with buildGet: what does a POST carry that a GET does not, and what must the request say about it?",
          hint: "A POST that sends JSON must *say so* — set the 'content-type' header.",
          why: 'When a request carries a body, the `content-type` header tells the server how to parse it. Forgetting it is a classic bug: the server sees bytes it does not know how to decode. Baking the header into the builder makes it impossible to forget.',
        },
        {
          slug: 'request-summary',
          title: 'Request line summary',
          fn: 'requestSummary',
          desc: "takes a request object and returns the string `'METHOD path'`, e.g. `'GET /users/42'`",
          cases: [
            { args: [{ method: 'GET', path: '/users/42', headers: {}, body: null }], expect: 'GET /users/42' },
            { args: [{ method: 'DELETE', path: '/sessions/9', headers: {}, body: null }], expect: 'DELETE /sessions/9' },
            { args: [{ method: 'PATCH', path: '/users/7?fields=name', headers: { accept: 'application/json' }, body: { name: 'Ada' } }], expect: 'PATCH /users/7?fields=name', label: 'headers and body are ignored' },
          ],
          sol: 'export function requestSummary(req) {\n  return `${req.method} ${req.path}`;\n}',
          nudge: "You only need two fields of the request, joined by one space.",
          hint: 'Template literal with the two fields, separated by one space.',
          why: "`'METHOD path'` is the standard one-line way to talk about a request — it is what access logs print and what you will write in every log middleware later. A template literal keeps it readable.",
        },
        {
          slug: 'with-header',
          title: 'Add a header (immutably)',
          fn: 'withHeader',
          desc: 'takes `(req, name, value)` and returns a NEW request object with the header added under the lowercased name; existing headers are kept',
          cases: [
            { args: [{ method: 'GET', path: '/a', headers: {}, body: null }, 'Accept', 'application/json'], expect: { method: 'GET', path: '/a', headers: { accept: 'application/json' }, body: null } },
            { args: [{ method: 'GET', path: '/a', headers: { accept: 'text/html' }, body: null }, 'X-Trace', '7'], expect: { method: 'GET', path: '/a', headers: { accept: 'text/html', 'x-trace': '7' }, body: null } },
            { args: [{ method: 'POST', path: '/b', headers: { accept: 'text/html' }, body: { a: 1 } }, 'ACCEPT', 'application/json'], expect: { method: 'POST', path: '/b', headers: { accept: 'application/json' }, body: { a: 1 } }, label: 'mixed-case name replaces the existing header' },
          ],
          sol: "export function withHeader(req, name, value) {\n  return {\n    ...req,\n    headers: { ...req.headers, [name.toLowerCase()]: value },\n  };\n}",
          nudge: "Return a new request and a new headers object; the input request must not change.",
          hint: 'Spread the request, then spread its headers and add the new entry with a computed key.',
          why: 'Two spreads build a new outer object AND a new headers object, so the original request is untouched — the immutable-update pattern from the objects course. The computed key `[name.toLowerCase()]` enforces the lowercase-names convention at the single point where headers enter.',
        },
        {
          slug: 'with-body',
          title: 'Attach a body',
          fn: 'withBody',
          desc: "takes `(req, body)` and returns a new request object with that body and the header `'content-type': 'application/json'` added (other fields and headers preserved)",
          cases: [
            { args: [{ method: 'POST', path: '/u', headers: {}, body: null }, { a: 1 }], expect: { method: 'POST', path: '/u', headers: { 'content-type': 'application/json' }, body: { a: 1 } } },
            { args: [{ method: 'PUT', path: '/u/1', headers: { authorization: 'Bearer t' }, body: null }, { name: 'Ada' }], expect: { method: 'PUT', path: '/u/1', headers: { authorization: 'Bearer t', 'content-type': 'application/json' }, body: { name: 'Ada' } } },
            { args: [{ method: 'PATCH', path: '/u/2', headers: { 'content-type': 'text/plain', accept: 'application/json' }, body: 'old' }, { done: true }], expect: { method: 'PATCH', path: '/u/2', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: { done: true } }, label: 'replaces an existing body and content-type' },
          ],
          sol: "export function withBody(req, body) {\n  return {\n    ...req,\n    headers: { ...req.headers, 'content-type': 'application/json' },\n    body,\n  };\n}",
          nudge: "Two things change together: the body and a header announcing its format. Everything else is copied.",
          hint: 'Same double-spread as withHeader, but set both the body and the content-type header.',
          why: 'Body and content-type travel together: whenever you attach a JSON payload you must also declare it. Doing both in one helper keeps the invariant in one place instead of relying on every caller to remember.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'get-header',
          title: 'Case-insensitive header lookup',
          fn: 'getHeader',
          desc: "takes `(req, name)` and returns the header value, looking the name up case-insensitively (headers in `req.headers` are stored lowercase, but callers may ask with any casing). Return `null` when the header is absent. e.g. `getHeader(req, 'Content-Type')` finds `'content-type'`",
          cases: [
            { args: [{ method: 'GET', path: '/', headers: { 'content-type': 'application/json' }, body: null }, 'Content-Type'], expect: 'application/json' },
            { args: [{ method: 'GET', path: '/', headers: { accept: 'text/html' }, body: null }, 'ACCEPT'], expect: 'text/html' },
            { args: [{ method: 'GET', path: '/', headers: {}, body: null }, 'authorization'], expect: null },
          ],
          sol: "export function getHeader(req, name) {\n  return req.headers[name.toLowerCase()] ?? null;\n}",
          nudge: "Stored names are lowercase, but callers may ask for 'Content-Type'. Make the two sides match before the lookup.",
          hint: 'Lowercase the name before looking it up; `?? null` for the miss case.',
          why: 'Because headers were normalized to lowercase when stored, lookup only needs to lowercase the *asked* name. `?? null` converts the `undefined` of a missing property into an explicit `null`, which is easier for callers to test against.',
        },
        {
          slug: 'has-body',
          title: 'Does this request carry a payload?',
          fn: 'hasBody',
          desc: 'takes a request and returns `true` when `req.body` is neither `null` nor `undefined` (an empty object `{}` still counts as a body)',
          cases: [
            { args: [{ method: 'POST', path: '/u', headers: {}, body: { a: 1 } }], expect: true },
            { args: [{ method: 'GET', path: '/u', headers: {}, body: null }], expect: false },
            { args: [{ method: 'POST', path: '/u', headers: {}, body: {} }], expect: true },
          ],
          sol: 'export function hasBody(req) {\n  return req.body !== null && req.body !== undefined;\n}',
          nudge: "Only null and undefined mean no body; {} and '' are still bodies.",
          hint: 'Two strict checks — or the idiomatic `req.body != null`.',
          why: 'The check is about *presence*, not truthiness: `{}` is a real (if empty) payload, and a truthiness test would also wrongly reject a body of `0` or `""`. Comparing against null and undefined precisely captures "nothing was sent".',
        },
        {
          slug: 'is-json-request',
          title: 'Is the body JSON?',
          fn: 'isJsonRequest',
          desc: "takes a request and returns `true` when its `content-type` header (lowercase key) *starts with* `'application/json'` — this must also accept `'application/json; charset=utf-8'`. Missing header → `false`",
          cases: [
            { args: [{ method: 'POST', path: '/u', headers: { 'content-type': 'application/json' }, body: {} }], expect: true },
            { args: [{ method: 'POST', path: '/u', headers: { 'content-type': 'application/json; charset=utf-8' }, body: {} }], expect: true },
            { args: [{ method: 'POST', path: '/u', headers: { 'content-type': 'text/html' }, body: null }], expect: false },
            { args: [{ method: 'GET', path: '/u', headers: {}, body: null }], expect: false },
          ],
          sol: "export function isJsonRequest(req) {\n  const ct = req.headers['content-type'];\n  return typeof ct === 'string' && ct.startsWith('application/json');\n}",
          nudge: "The header can carry extra parameters after the media type, and it may be missing entirely.",
          hint: 'Read the header, guard against it being missing, then `startsWith`.',
          why: "Content-type values often carry parameters after a semicolon (`; charset=utf-8`), so an equality check against 'application/json' is too strict — `startsWith` handles both forms. The `typeof` guard stops `undefined.startsWith` from throwing when the header is absent.",
        },
        {
          slug: 'is-write-request',
          title: 'Read or write?',
          fn: 'isWrite',
          desc: "takes a request and returns `true` when its method is one of `'POST'`, `'PUT'`, `'PATCH'`, `'DELETE'` (the methods that change server state), else `false`",
          cases: [
            { args: [{ method: 'POST', path: '/u', headers: {}, body: {} }], expect: true },
            { args: [{ method: 'GET', path: '/u', headers: {}, body: null }], expect: false },
            { args: [{ method: 'DELETE', path: '/u/1', headers: {}, body: null }], expect: true },
            { args: [{ method: 'HEAD', path: '/u', headers: {}, body: null }], expect: false },
          ],
          sol: "export function isWrite(req) {\n  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);\n}",
          nudge: "Four methods change server state. Check whether this request's method is one of them.",
          hint: 'Put the write methods in an array and use `.includes`.',
          why: "An array + `.includes` beats a chain of `===` comparisons: the set of write methods reads as data, and adding one later is a one-token change. You will use exactly this check in middleware that, say, blocks writes for read-only users.",
        },
        {
          slug: 'path-segments',
          title: 'Split a path into segments',
          fn: 'pathSegments',
          desc: "takes a request and returns its path split into non-empty segments, e.g. path `'/users/42/posts'` → `['users', '42', 'posts']`; path `'/'` → `[]`",
          cases: [
            { args: [{ method: 'GET', path: '/users/42/posts', headers: {}, body: null }], expect: ['users', '42', 'posts'] },
            { args: [{ method: 'GET', path: '/', headers: {}, body: null }], expect: [] },
            { args: [{ method: 'GET', path: '/health', headers: {}, body: null }], expect: ['health'] },
          ],
          sol: "export function pathSegments(req) {\n  return req.path.split('/').filter((s) => s !== '');\n}",
          nudge: "Splitting '/users/42' on '/' gives an empty string first. Which pieces should you keep?",
          hint: "Split on '/' — then throw away the empty strings the leading slash produces.",
          why: "Splitting `'/users/42'` on `'/'` yields `['', 'users', '42']` — the leading slash creates an empty first piece. Filtering empties fixes that (and also handles trailing slashes). Routers are built on exactly this segment array, as you will see in the next course.",
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.title,
          prompt: `Export a function \`${p.fn}\` that ${p.desc}. Header names in \`req.headers\` are always stored lowercase.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(req${p.fn === 'getHeader' ? ', name' : ''}) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'normalize-headers',
      title: 'Normalize raw headers',
      prompt:
        'Export `normalizeHeaders(raw)` that takes a headers object with arbitrary-case names and possibly-padded values and returns a new object with every name lowercased and every value trimmed. `{ "Content-Type": " application/json " }` → `{ "content-type": "application/json" }`.',
      fn: 'normalizeHeaders',
      cases: [
        { args: [{ 'Content-Type': ' application/json ' }], expect: { 'content-type': 'application/json' } },
        { args: [{ ACCEPT: 'text/html', 'X-Trace': ' 7' }], expect: { accept: 'text/html', 'x-trace': '7' } },
        { args: [{}], expect: {} },
      ],
      difficulty: 2,
      starter: 'export function normalizeHeaders(raw) {\n  // your code here\n}\n',
      solution: code`
        export function normalizeHeaders(raw) {
          const out = {};
          for (const [name, value] of Object.entries(raw)) {
            out[name.toLowerCase()] = value.trim();
          }
          return out;
        }
      `,
      hints: ['Loop with `Object.entries`, writing into a fresh object.', 'Lowercase each key, trim each value.'],
      explanation:
        'This is the "normalize at the edge" function every server runs once per request, and the reason the rest of the codebase gets to assume lowercase names. Building a fresh object (instead of mutating the input) keeps the raw data available for debugging.',
    }),
    quiz({
      slug: 'quiz-path-vs-query',
      prompt: 'In the request `GET /users/42?fields=name`, which part is the `path` in our request objects?',
      options: ['`/users/42?fields=name`', '`/users/42`', '`/users`', '`?fields=name`'],
      answer: 1,
      difficulty: 1,
      explanation:
        'The path identifies the resource: `/users/42`. The query string (`?fields=name` onward) is a separate component carrying options *about* the request — frameworks parse it into a separate `query` object, which a later lesson covers in depth.',
    }),
    fnEx({
      slug: 'parse-request-line',
      title: 'Parse a request line',
      prompt:
        "The first line of a raw HTTP request looks like `'GET /users/42 HTTP/1.1'`. Export `parseRequestLine(line)` that returns `{ method, path, version }` — e.g. `{ method: 'GET', path: '/users/42', version: 'HTTP/1.1' }`.",
      fn: 'parseRequestLine',
      cases: [
        { args: ['GET /users/42 HTTP/1.1'], expect: { method: 'GET', path: '/users/42', version: 'HTTP/1.1' } },
        { args: ['POST /orders HTTP/1.1'], expect: { method: 'POST', path: '/orders', version: 'HTTP/1.1' } },
        { args: ['DELETE / HTTP/2'], expect: { method: 'DELETE', path: '/', version: 'HTTP/2' } },
      ],
      difficulty: 2,
      starter: 'export function parseRequestLine(line) {\n  // your code here\n}\n',
      solution: code`
        export function parseRequestLine(line) {
          const [method, path, version] = line.split(' ');
          return { method, path, version };
        }
      `,
      hints: ['The three parts are separated by single spaces.', 'Destructure the result of `split(\' \')` into three names.'],
      explanation:
        'The request line is rigidly `METHOD SP PATH SP VERSION`, so one split plus array destructuring does the whole job. This is genuinely how the first line of every HTTP/1.1 request is parsed — the protocol was designed to be this easy to read.',
    }),
    fnEx({
      slug: 'parse-header-line',
      title: 'Parse a header line',
      prompt:
        "A raw header line looks like `'Content-Type: application/json'`. Export `parseHeaderLine(line)` returning `{ name, value }` where `name` is lowercased and both parts are trimmed. Only split on the FIRST colon — values may contain colons (think `'Referer: https://x.io'`).",
      fn: 'parseHeaderLine',
      cases: [
        { args: ['Content-Type: application/json'], expect: { name: 'content-type', value: 'application/json' } },
        { args: ['Referer: https://example.com/a'], expect: { name: 'referer', value: 'https://example.com/a' } },
        { args: ['X-Count:  3 '], expect: { name: 'x-count', value: '3' } },
      ],
      difficulty: 2,
      starter: 'export function parseHeaderLine(line) {\n  // your code here\n}\n',
      solution: code`
        export function parseHeaderLine(line) {
          const i = line.indexOf(':');
          return {
            name: line.slice(0, i).trim().toLowerCase(),
            value: line.slice(i + 1).trim(),
          };
        }
      `,
      hints: [
        "`split(':')` would break URLs in values — find the first colon's index instead.",
        '`indexOf` + two `slice` calls, then trim both and lowercase the name.',
      ],
      explanation:
        "`'Referer: https://x.io'` contains two colons, so `split(':')` would shred the value. `indexOf` finds only the first colon; slicing around it keeps the value intact. Lowercasing the name (but not the value) applies the case-insensitivity rule exactly where it belongs.",
    }),
    fnEx({
      slug: 'parse-raw-request',
      title: 'Challenge: parse a whole raw request',
      prompt: code`
        Export \`parseRawRequest(raw)\`. The input is a raw HTTP request as one string:
        the request line, then zero or more header lines, then a blank line, then the (possibly empty) body.
        Lines are separated by \`\\n\`, and the blank line separating headers from body is \`\\n\\n\`.

        Return \`{ method, path, headers, body }\` where \`headers\` maps lowercased trimmed names to trimmed values, and \`body\` is the raw body string — or \`null\` when the body is empty.

        Example: \`'POST /users HTTP/1.1\\nContent-Type: application/json\\n\\n{"name":"Ada"}'\` →
        \`{ method: 'POST', path: '/users', headers: { 'content-type': 'application/json' }, body: '{"name":"Ada"}' }\`
      `,
      fn: 'parseRawRequest',
      cases: [
        {
          args: ['POST /users HTTP/1.1\nContent-Type: application/json\n\n{"name":"Ada"}'],
          expect: { method: 'POST', path: '/users', headers: { 'content-type': 'application/json' }, body: '{"name":"Ada"}' },
        },
        {
          args: ['GET /health HTTP/1.1\n\n'],
          expect: { method: 'GET', path: '/health', headers: {}, body: null },
        },
        {
          args: ['GET / HTTP/1.1\nAccept: text/html\nX-Trace: 9\n\n'],
          expect: { method: 'GET', path: '/', headers: { accept: 'text/html', 'x-trace': '9' }, body: null },
        },
      ],
      difficulty: 3,
      starter: 'export function parseRawRequest(raw) {\n  // your code here\n}\n',
      solution: code`
        export function parseRawRequest(raw) {
          const splitAt = raw.indexOf('\\n\\n');
          const head = raw.slice(0, splitAt);
          const body = raw.slice(splitAt + 2);
          const lines = head.split('\\n');
          const [method, path] = lines[0].split(' ');
          const headers = {};
          for (const line of lines.slice(1)) {
            const i = line.indexOf(':');
            headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
          }
          return { method, path, headers, body: body === '' ? null : body };
        }
      `,
      hints: [
        "First cut the string in two at the blank line: `indexOf('\\n\\n')`.",
        'The head splits into lines: line 0 is the request line, the rest are header lines.',
        'Reuse your parse-request-line and parse-header-line logic; empty body string becomes null.',
      ],
      explanation:
        'This challenge composes the two parsers you just wrote. The key structural insight is the blank line: everything before it is metadata (one request line + header lines), everything after is opaque payload. Splitting at the FIRST `\\n\\n` matters because a body could itself contain blank lines. Mapping the empty string to `null` keeps the "no body" convention consistent with the rest of the course.',
    }),
  ]
);

// ---------- Lesson: methods-and-semantics ----------

const methodsLesson = lesson(
  'methods-and-semantics',
  'Methods: Safety & Idempotency',
  `
## Five verbs, two properties

REST APIs lean on five methods, and two properties of each method matter more than anything else:

- **Safe** — the request changes nothing on the server. You can fire it a million times and the data is identical. \`GET\`, \`HEAD\`, \`OPTIONS\` are safe.
- **Idempotent** — doing it **twice leaves the server in the same state as doing it once**. All safe methods are idempotent, and so are \`PUT\` and \`DELETE\`. \`POST\` and \`PATCH\` are not guaranteed to be.

| method | meaning | safe | idempotent |
|--------|---------|------|------------|
| GET    | read a resource          | yes | yes |
| POST   | create / do a thing      | no  | **no** |
| PUT    | replace a resource whole | no  | yes |
| PATCH  | modify part of it        | no  | no |
| DELETE | remove it                | no  | yes |

### Worked example: why idempotency pays your salary

\`\`\`js
// PUT /users/42  { name: 'Ada', role: 'admin' }   — run twice: user 42 is... the same
// DELETE /users/42                                 — run twice: user 42 is... still gone
// POST /orders   { item: 'coffee' }                — run twice: TWO orders. Oops.
\`\`\`

Line by line: \`PUT\` sends the **entire new state**, so repeating it just rewrites the same state. \`DELETE\` twice: the second call finds nothing to delete (it may answer 404), but the *server state* is identical — that is all idempotency promises. \`POST\` twice creates two resources: this is why a flaky network + an automatic retry on POST double-charges credit cards, and why payment APIs demand idempotency keys.

### Common mistakes

- Thinking idempotent means "same response every time". It means same *server state* — the second DELETE may return 404 instead of 204 and still be idempotent.
- Using GET for anything that mutates. Crawlers, prefetchers, and retries all assume GET is harmless.
`,
  [
    quiz({
      slug: 'quiz-retry-post',
      prompt: 'A payment request times out — you never saw the response. Which request is DANGEROUS to blindly retry?',
      options: [
        '`GET /balance`',
        '`PUT /users/42` with the full profile',
        '`POST /payments` with the amount',
        '`DELETE /carts/7`',
      ],
      answer: 2,
      explanation:
        'POST is not idempotent: if the first request actually succeeded (the timeout hit on the way back), retrying creates a second payment. GET is safe, and PUT/DELETE are idempotent — repeating them converges to the same server state. This is why payment APIs require idempotency keys on POST.',
    }),
    quiz({
      slug: 'quiz-put-vs-patch',
      prompt: 'You want to change ONLY the email on a user record, leaving the other fields alone. Which method states that intent?',
      options: ['`PUT`', '`PATCH`', '`POST`', '`UPDATE`'],
      answer: 1,
      explanation:
        'PATCH means "apply this partial modification"; PUT means "here is the complete replacement state". Sending only `{ email }` with PUT would, strictly, replace the whole user with a record that has nothing but an email. (And `UPDATE` is SQL, not HTTP — there is no such method.)',
    }),
    quiz({
      slug: 'quiz-safe-methods',
      prompt: 'Which set lists exactly the SAFE methods (no server state change)?',
      options: [
        'GET, POST',
        'GET, HEAD, OPTIONS',
        'GET, PUT, DELETE',
        'All methods are safe if the server is bug-free',
      ],
      answer: 1,
      explanation:
        'Safe methods are the read-only ones: GET (read), HEAD (read headers only), OPTIONS (ask what is allowed). PUT and DELETE change state — they are idempotent, which is weaker than safe. Every safe method is idempotent, but not vice versa.',
    }),
    quiz({
      slug: 'quiz-delete-twice',
      prompt: 'You `DELETE /users/42`. It returns 204. You send the exact same request again and get 404. Was DELETE idempotent here?',
      options: [
        'No — the second response differs from the first one, so the DELETE endpoint is not idempotent',
        'Yes — idempotency is about server STATE, and user 42 is equally gone after one or two calls',
        'No — the second call should also return 204',
        'Only if the server uses soft deletes',
      ],
      answer: 1,
      explanation:
        'Idempotency promises the same resulting server state, not the same response. After one DELETE or five, user 42 does not exist — state identical. The 404 on the second call is just the server reporting "nothing here", which is accurate.',
    }),
    quiz({
      slug: 'quiz-get-mutation',
      prompt: 'A teammate adds `GET /users/42/delete` to the API — visiting the URL deletes the user. What is the strongest objection?',
      options: [
        'The URL is too long',
        'GET must be safe: crawlers, browser prefetch, and proxies may fire GETs without a human asking — and silently delete data',
        'DELETE is faster than GET',
        'It should be POST because deletes need a body',
      ],
      answer: 1,
      explanation:
        'The whole web infrastructure assumes GET is harmless: link prefetchers, crawlers, and some proxies issue GETs freely. A state-changing GET WILL eventually be triggered by a machine. (This really happened: the Google Web Accelerator in 2005 followed "delete" links on web apps and wiped user data.) Use DELETE.',
    }),
    outputEx({
      slug: 'output-idempotency-table',
      code: code`
        const idempotent = ['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE'];
        for (const m of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
          console.log(m + ': ' + (idempotent.includes(m) ? 'retry-safe' : 'DANGER'));
        }
      `,
      explanation:
        'The loop checks each of the five REST verbs against the idempotent set. POST and PATCH are the two that come out as DANGER — the two you must never blindly retry. This table is worth memorizing; everything else in this lesson derives from it.',
    }),
    ...variants(
      [
        { slug: 'scenario-fetch-profile', scenario: 'Fetch a user profile to display it', answer: 'GET', why: 'Reading data with no side effects is exactly what GET is for — safe and cacheable.' },
        { slug: 'scenario-replace-doc', scenario: 'Save a document editor\'s "Save" button — the client sends the complete new document', answer: 'PUT', why: 'The client has the full replacement state, so PUT /documents/:id is the honest verb: repeat-safe and total.' },
        { slug: 'scenario-toggle-flag', scenario: 'Change just the `done` flag on one todo, sending only that field', answer: 'PATCH', why: 'A partial modification — one field out of many — is PATCH. PUT would claim you are sending the whole todo.' },
        { slug: 'scenario-new-order', scenario: 'Submit a brand-new order; the server will assign its ID', answer: 'POST', why: 'Creation where the SERVER picks the identity is POST to the collection. (If the client chose the ID, PUT to that URL would also be defensible.)' },
        { slug: 'scenario-remove-comment', scenario: 'Remove a comment by its ID', answer: 'DELETE', why: 'DELETE /comments/:id says exactly what happens — and being idempotent, a nervous double-click does no extra harm.' },
        { slug: 'scenario-upsert-settings', scenario: "Save a user's settings page — the client always sends ALL the settings, and saving twice should be harmless", answer: 'PUT', why: '"Full state, repeat-safe" is the definition of PUT. The double-save requirement rules out POST (not idempotent), and sending all fields rules out PATCH (partial).' },
        { slug: 'scenario-trigger-export', scenario: 'Kick off a one-time CSV export job; each call should start a NEW job with its own ID', answer: 'POST', why: 'Actions that create a new thing per call — jobs, emails, payments — are POST by nature: each invocation has a distinct effect, which is exactly what non-idempotent means.' },
      ],
      (p) =>
        quiz({
          slug: p.slug,
          title: 'Choose the method',
          prompt: `Which HTTP method fits this intent?\n\n> ${p.scenario}`,
          options: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
          answer: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].indexOf(p.answer),
          difficulty: 1,
          explanation: p.why,
        })
    ),
    ...variants(
      [
        {
          slug: 'is-idempotent',
          fn: 'isIdempotent',
          desc: "returns `true` for the idempotent methods GET, HEAD, OPTIONS, PUT, DELETE and `false` for POST and PATCH. Accept any casing (`'post'` → `false`)",
          cases: [
            { args: ['GET'], expect: true },
            { args: ['post'], expect: false },
            { args: ['PUT'], expect: true },
            { args: ['Delete'], expect: true },
            { args: ['PATCH'], expect: false },
          ],
          sol: "export function isIdempotent(method) {\n  return ['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE'].includes(method.toUpperCase());\n}",
          nudge: "Normalise the casing first, then check membership in a fixed list.",
          hint: 'Uppercase the input, then check membership in the idempotent set.',
          why: 'Normalizing case first means one clean membership check. Retry logic in HTTP clients does literally this: "is the method idempotent? then I may retry on timeout."',
        },
        {
          slug: 'is-safe',
          fn: 'isSafe',
          desc: "returns `true` only for the safe (read-only) methods GET, HEAD, OPTIONS — any casing accepted",
          cases: [
            { args: ['GET'], expect: true },
            { args: ['head'], expect: true },
            { args: ['PUT'], expect: false },
            { args: ['OPTIONS'], expect: true },
            { args: ['DELETE'], expect: false },
          ],
          sol: "export function isSafe(method) {\n  return ['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase());\n}",
          hint: 'Same shape as isIdempotent, smaller set.',
          why: 'Safe is a strictly smaller set than idempotent: PUT and DELETE mutate (not safe) but converge (idempotent). Caches use exactly this predicate — only safe requests are cacheable.',
        },
        {
          slug: 'can-have-body',
          fn: 'canHaveBody',
          desc: "returns `true` for methods that conventionally carry a request body (POST, PUT, PATCH) and `false` for GET, HEAD, OPTIONS, DELETE — any casing",
          cases: [
            { args: ['POST'], expect: true },
            { args: ['get'], expect: false },
            { args: ['PATCH'], expect: true },
            { args: ['DELETE'], expect: false },
          ],
          sol: "export function canHaveBody(method) {\n  return ['POST', 'PUT', 'PATCH'].includes(method.toUpperCase());\n}",
          hint: 'The body-carrying methods are the ones that send new state to the server.',
          why: 'GET/DELETE bodies are technically possible but so unconventional that proxies and servers may drop them — APIs put inputs for those methods in the path and query string instead. The three state-sending verbs are where payloads belong.',
        },
        {
          slug: 'needs-idempotency-key',
          fn: 'needsIdempotencyKey',
          desc: 'returns `true` exactly when the method is NOT idempotent (POST, PATCH, any casing) — those are the requests that need an idempotency key before being retried',
          cases: [
            { args: ['POST'], expect: true },
            { args: ['patch'], expect: true },
            { args: ['PUT'], expect: false },
            { args: ['GET'], expect: false },
          ],
          sol: "export function needsIdempotencyKey(method) {\n  return ['POST', 'PATCH'].includes(method.toUpperCase());\n}",
          nudge: "This is the opposite question to isIdempotent for the same methods.",
          hint: 'It is the complement of isIdempotent over the common methods.',
          why: 'An idempotency key is a client-generated unique ID sent with a POST so the server can detect "I already processed this exact attempt" on a retry. Only non-idempotent methods need the mechanism — the others are retry-safe by design.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}(method)\` that ${p.desc}.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(method) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'choose-method',
      title: 'Intent → method',
      prompt:
        "Export `chooseMethod(intent)` mapping an intent string to its HTTP method: `'read'` → `'GET'`, `'create'` → `'POST'`, `'replace'` → `'PUT'`, `'update'` → `'PATCH'`, `'delete'` → `'DELETE'`. Any other intent → `null`.",
      fn: 'chooseMethod',
      cases: [
        { args: ['read'], expect: 'GET' },
        { args: ['create'], expect: 'POST' },
        { args: ['replace'], expect: 'PUT' },
        { args: ['update'], expect: 'PATCH' },
        { args: ['delete'], expect: 'DELETE' },
        { args: ['teleport'], expect: null },
      ],
      difficulty: 2,
      starter: 'export function chooseMethod(intent) {\n  // your code here\n}\n',
      solution: code`
        export function chooseMethod(intent) {
          const map = {
            read: 'GET',
            create: 'POST',
            replace: 'PUT',
            update: 'PATCH',
            delete: 'DELETE',
          };
          return map[intent] ?? null;
        }
      `,
      hints: ['A lookup object beats an if/else chain.', 'Missing key gives `undefined` — turn it into `null` with `??`.'],
      explanation:
        'A plain object as a lookup table is the cleanest encoding of a fixed mapping: the data IS the logic. `map[intent] ?? null` handles the unknown-intent case in one token. Notice the five intents are precisely the five CRUD-ish verbs — this mapping is the skeleton of every REST API you will design.',
    }),
    fnEx({
      slug: 'describe-method',
      title: 'Method property card',
      prompt:
        "Export `describeMethod(method)` returning `{ safe, idempotent, hasBody }` (three booleans) for the method, any casing. Safe: GET/HEAD/OPTIONS. Idempotent: safe ones plus PUT/DELETE. hasBody: POST/PUT/PATCH. e.g. `describeMethod('put')` → `{ safe: false, idempotent: true, hasBody: true }`.",
      fn: 'describeMethod',
      cases: [
        { args: ['GET'], expect: { safe: true, idempotent: true, hasBody: false } },
        { args: ['post'], expect: { safe: false, idempotent: false, hasBody: true } },
        { args: ['PUT'], expect: { safe: false, idempotent: true, hasBody: true } },
        { args: ['PATCH'], expect: { safe: false, idempotent: false, hasBody: true } },
        { args: ['delete'], expect: { safe: false, idempotent: true, hasBody: false } },
      ],
      difficulty: 2,
      starter: 'export function describeMethod(method) {\n  // your code here\n}\n',
      solution: code`
        export function describeMethod(method) {
          const m = method.toUpperCase();
          return {
            safe: ['GET', 'HEAD', 'OPTIONS'].includes(m),
            idempotent: ['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE'].includes(m),
            hasBody: ['POST', 'PUT', 'PATCH'].includes(m),
          };
        }
      `,
      hints: ["Three yes/no questions about one method: make one list per property and check the method against each.", 'Normalize the case once, then build the object from three membership checks.'],
      explanation:
        'Each property is an independent membership test against its set — uppercasing once at the top avoids repeating `.toUpperCase()` three times. Returning the whole property card at once is how documentation generators and API linters model methods internally.',
    }),
    codeEx({
      slug: 'request-lint',
      title: 'Challenge: lint a request',
      prompt: code`
        Export \`lintRequest(req)\` that inspects a request object \`{ method, path, body }\` and returns an array of warning strings, in this order (include each only when its rule fires):

        1. method not uppercase → \`'method should be uppercase'\`
        2. (uppercased) method not one of GET/HEAD/OPTIONS/POST/PUT/PATCH/DELETE → \`'unknown method'\`
        3. a SAFE method (GET/HEAD/OPTIONS, after uppercasing) with a non-null body → \`'safe requests should not have a body'\`
        4. POST/PUT/PATCH (after uppercasing) with a null body → \`'this method usually carries a body'\`
        5. path does not start with '/' → \`'path should start with /'\`

        A clean request returns \`[]\`.
      `,
      difficulty: 3,
      starter: 'export function lintRequest(req) {\n  // your code here\n}\n',
      solution: code`
        export function lintRequest(req) {
          const warnings = [];
          const upper = req.method.toUpperCase();
          const known = ['GET', 'HEAD', 'OPTIONS', 'POST', 'PUT', 'PATCH', 'DELETE'];
          if (req.method !== upper) warnings.push('method should be uppercase');
          if (!known.includes(upper)) warnings.push('unknown method');
          if (['GET', 'HEAD', 'OPTIONS'].includes(upper) && req.body !== null) {
            warnings.push('safe requests should not have a body');
          }
          if (['POST', 'PUT', 'PATCH'].includes(upper) && req.body === null) {
            warnings.push('this method usually carries a body');
          }
          if (!req.path.startsWith('/')) warnings.push('path should start with /');
          return warnings;
        }
      `,
      tests: [
        { name: 'clean GET passes', code: "assert.equal(typeof mod.lintRequest, 'function', 'export lintRequest'); assert.deepStrictEqual(mod.lintRequest({ method: 'GET', path: '/users', body: null }), []);" },
        { name: 'lowercase method flagged', code: "assert.deepStrictEqual(mod.lintRequest({ method: 'get', path: '/users', body: null }), ['method should be uppercase']);" },
        { name: 'GET with body flagged', code: "assert.deepStrictEqual(mod.lintRequest({ method: 'GET', path: '/users', body: { a: 1 } }), ['safe requests should not have a body']);" },
        { name: 'POST without body flagged', code: "assert.deepStrictEqual(mod.lintRequest({ method: 'POST', path: '/users', body: null }), ['this method usually carries a body']);" },
        { name: 'several problems stack in order', code: "assert.deepStrictEqual(mod.lintRequest({ method: 'yeet', path: 'users', body: null }), ['method should be uppercase', 'unknown method', 'path should start with /']);" },
        { name: 'clean POST passes', code: "assert.deepStrictEqual(mod.lintRequest({ method: 'POST', path: '/users', body: { name: 'Ada' } }), []);" },
      ],
      hints: [
        'Build a warnings array and push into it; each rule is one `if`.',
        'Uppercase the method once into a separate variable — rule 1 compares the original against it, rules 2-4 use it.',
        'Order of the `if` statements determines order of the warnings — follow the prompt exactly.',
      ],
      explanation:
        'A linter is just a pipeline of independent predicates pushing messages into an accumulator — the same accumulate-errors shape you will reuse for request validation later in this course. Computing `upper` once serves two purposes: rule 1 detects casing by comparing original vs normalized, and every other rule works on the normalized form so `\'yeet\'` and `\'YEET\'` are judged the same.',
    }),
    codeEx({
      slug: 'idempotency-key-layer',
      title: 'Challenge: idempotency keys for safe retries',
      prompt: code`
        Clients retry when a response is lost. That is harmless for idempotent methods, but a retried \`POST /payments\` charges twice. Payment APIs fix this with an **Idempotency-Key** header: the server remembers the first response for each key and **replays** it for retries instead of running the handler again.

        Export \`createIdempotencyLayer(handler)\`. \`handler(req)\` is a plain synchronous function returning \`{ status, body }\`. Return a function \`handle(req)\`, where \`req\` is \`{ method, path, key, body }\` and \`key\` may be \`undefined\`. Rules:

        1. **Idempotent methods** (GET, HEAD, OPTIONS, PUT, DELETE, any casing) always call \`handler(req)\` and return its result. Repeating them is already safe.
        2. **POST or PATCH without a key** also call the handler every time. A duplicate is the client's risk.
        3. **POST or PATCH with a key seen for the first time**: call the handler and return its response. **Store** it under the key, together with a fingerprint of the request (uppercased method, path and body; \`JSON.stringify([method, path, body])\` works), **unless the status is 500 or higher**. A server error must not be stored, so a later retry gets a real second attempt.
        4. **Same key, same fingerprint**: do NOT call the handler. Return \`{ status, body, replayed: true }\` built from the stored response.
        5. **Same key, different fingerprint** (another body, path or method): do NOT call the handler. Return \`{ status: 422, body: { error: 'idempotency key reused with a different request' } }\`.

        Each layer keeps its own store, so two layers never share keys.
      `,
      difficulty: 3,
      starter: code`
        export function createIdempotencyLayer(handler) {
          // keep a store of key -> { fingerprint, response } in this closure
          return function handle(req) {
            // your code here
          };
        }
      `,
      solution: code`
        const IDEMPOTENT = ['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE'];

        export function createIdempotencyLayer(handler) {
          const store = new Map();
          return function handle(req) {
            const method = req.method.toUpperCase();
            if (IDEMPOTENT.includes(method) || req.key === undefined) return handler(req);
            const fingerprint = JSON.stringify([method, req.path, req.body]);
            const seen = store.get(req.key);
            if (seen) {
              if (seen.fingerprint !== fingerprint) {
                return { status: 422, body: { error: 'idempotency key reused with a different request' } };
              }
              return { status: seen.response.status, body: seen.response.body, replayed: true };
            }
            const response = handler(req);
            if (response.status < 500) store.set(req.key, { fingerprint, response });
            return response;
          };
        }
      `,
      tests: [
        {
          name: 'a retried POST with the same key runs the handler once and replays',
          code: `
            assert.equal(typeof mod.createIdempotencyLayer, 'function', 'export createIdempotencyLayer');
            let calls = 0;
            const handle = mod.createIdempotencyLayer((req) => { calls++; return { status: 201, body: { id: calls, amount: req.body.amount } }; });
            const req = { method: 'POST', path: '/payments', key: 'k1', body: { amount: 50 } };
            assert.deepStrictEqual(handle(req), { status: 201, body: { id: 1, amount: 50 } });
            assert.deepStrictEqual(handle({ ...req }), { status: 201, body: { id: 1, amount: 50 }, replayed: true });
            assert.deepStrictEqual(handle({ ...req }), { status: 201, body: { id: 1, amount: 50 }, replayed: true });
            assert.equal(calls, 1, 'the handler must run exactly once for one key');
          `,
        },
        {
          name: 'POST without a key runs every time',
          code: `
            let calls = 0;
            const handle = mod.createIdempotencyLayer(() => { calls++; return { status: 201, body: { id: calls } }; });
            const req = { method: 'POST', path: '/orders', key: undefined, body: { item: 'tea' } };
            assert.deepStrictEqual(handle(req), { status: 201, body: { id: 1 } });
            assert.deepStrictEqual(handle(req), { status: 201, body: { id: 2 } });
          `,
        },
        {
          name: 'idempotent methods bypass the store even when they carry a key',
          code: `
            let calls = 0;
            const handle = mod.createIdempotencyLayer(() => { calls++; return { status: 200, body: { n: calls } }; });
            assert.deepStrictEqual(handle({ method: 'put', path: '/users/1', key: 'p', body: { name: 'Ada' } }), { status: 200, body: { n: 1 } });
            assert.deepStrictEqual(handle({ method: 'PUT', path: '/users/1', key: 'p', body: { name: 'Ada' } }), { status: 200, body: { n: 2 } });
            assert.deepStrictEqual(handle({ method: 'GET', path: '/users/1', key: 'p', body: null }), { status: 200, body: { n: 3 } });
            assert.deepStrictEqual(handle({ method: 'delete', path: '/users/1', key: 'p', body: null }), { status: 200, body: { n: 4 } });
          `,
        },
        {
          name: 'reusing a key for a different request is rejected with 422',
          code: `
            let calls = 0;
            const handle = mod.createIdempotencyLayer(() => { calls++; return { status: 201, body: { id: calls } }; });
            handle({ method: 'POST', path: '/payments', key: 'k', body: { amount: 50 } });
            const err = { status: 422, body: { error: 'idempotency key reused with a different request' } };
            assert.deepStrictEqual(handle({ method: 'POST', path: '/payments', key: 'k', body: { amount: 99 } }), err);
            assert.deepStrictEqual(handle({ method: 'POST', path: '/refunds', key: 'k', body: { amount: 50 } }), err);
            assert.deepStrictEqual(handle({ method: 'PATCH', path: '/payments', key: 'k', body: { amount: 50 } }), err);
            assert.equal(calls, 1, 'mismatched requests must not reach the handler');
          `,
        },
        {
          name: 'method casing does not change the fingerprint',
          code: `
            let calls = 0;
            const handle = mod.createIdempotencyLayer(() => { calls++; return { status: 200, body: { v: calls } }; });
            handle({ method: 'patch', path: '/carts/7', key: 'c', body: { qty: 2 } });
            assert.deepStrictEqual(handle({ method: 'PATCH', path: '/carts/7', key: 'c', body: { qty: 2 } }), { status: 200, body: { v: 1 }, replayed: true });
          `,
        },
        {
          name: '5xx responses are not stored, so a retry really runs again',
          code: `
            const statuses = [503, 201];
            let calls = 0;
            const handle = mod.createIdempotencyLayer(() => ({ status: statuses[calls++], body: { attempt: calls } }));
            const req = { method: 'POST', path: '/payments', key: 'r', body: { amount: 5 } };
            assert.deepStrictEqual(handle(req), { status: 503, body: { attempt: 1 } });
            assert.deepStrictEqual(handle(req), { status: 201, body: { attempt: 2 } });
            assert.deepStrictEqual(handle(req), { status: 201, body: { attempt: 2 }, replayed: true });
            assert.equal(calls, 2);
          `,
        },
        {
          name: '4xx responses ARE stored and replayed',
          code: `
            let calls = 0;
            const handle = mod.createIdempotencyLayer(() => { calls++; return { status: 400, body: { error: 'card declined' } }; });
            const req = { method: 'POST', path: '/payments', key: 'd', body: { amount: 1 } };
            handle(req);
            assert.deepStrictEqual(handle(req), { status: 400, body: { error: 'card declined' }, replayed: true });
            assert.equal(calls, 1);
          `,
        },
        {
          name: 'separate layers keep separate stores',
          code: `
            let calls = 0;
            const make = () => mod.createIdempotencyLayer(() => { calls++; return { status: 201, body: {} }; });
            const a = make();
            const b = make();
            const req = { method: 'POST', path: '/x', key: 'same', body: 1 };
            a(req);
            assert.deepStrictEqual(b(req), { status: 201, body: {} }, 'a new layer must not see keys from another layer');
            assert.equal(calls, 2);
          `,
        },
      ],
      skills: ['http-semantics', 'closures'],
      hints: [
        'Handle the pass-through cases first: an idempotent method, or no key, simply returns `handler(req)`.',
        'Keep a `Map` from key to `{ fingerprint, response }` in the closure, and compare fingerprints before you call the handler.',
        'Store only after the handler runs, and only when `status < 500`. Replays return a new object with `replayed: true` added.',
      ],
      explanation:
        'Idempotency is about server state, and this layer makes a non-idempotent POST behave idempotently for one key: the first request does the work and retries replay its result. Fingerprinting the whole request stops a buggy client from reusing a key for a different payment, which would otherwise silently return the wrong receipt (Stripe answers that case with an error as well). Not storing 5xx responses ties this to retry semantics: a server error means "try again", so the next attempt must reach the handler, while a 4xx is a final answer and is replayed. Real systems also put a TTL on keys and lock a key while its first request is still running.',
    }),
  ]
);

// ---------- Lesson: status-codes ----------

const statusLesson = lesson(
  'status-codes',
  'Status Codes',
  `
## The server's one-number verdict

Every response starts with a three-digit status code. The FIRST digit is the family — learn the families and you can read any code you have never seen:

- **2xx — success.** \`200 OK\`, \`201 Created\` (something new exists, typically after POST), \`204 No Content\` (success, nothing to say — typical for DELETE).
- **3xx — redirection.** \`301 Moved Permanently\`, \`302 Found\` (temporary), \`304 Not Modified\` (your cache is still good).
- **4xx — the CLIENT messed up.** \`400 Bad Request\` (malformed input), \`401 Unauthorized\` (really means *unauthenticated* — who are you?), \`403 Forbidden\` (I know who you are — you may not), \`404 Not Found\`, \`409 Conflict\` (duplicate email, version clash), \`429 Too Many Requests\`.
- **5xx — the SERVER messed up.** \`500 Internal Server Error\` (unhandled exception), \`502 Bad Gateway\` / \`503 Service Unavailable\` (something behind the load balancer is down).

### Worked example: picking a code

\`\`\`js
// POST /users { email: 'taken@x.io' }
// → body invalid?            400
// → no/bad credentials?      401
// → valid user, no rights?   403
// → email already exists?    409
// → insert threw?            500
// → all good, row inserted?  201 (+ the new user in the body)
\`\`\`

Read it top to bottom: that IS the order a well-built handler checks things — validate, authenticate, authorize, check conflicts, do the work. Each failure mode has its own code so clients can react differently (retry? re-login? show a form error?).

### Common mistakes

- Returning 200 with \`{ "error": "..." }\` in the body. Clients, caches, and monitoring all key off the status code — make it tell the truth.
- Mixing up 401 (not logged in → authenticate) and 403 (logged in, not allowed → no point retrying).
`,
  [
    quiz({
      slug: 'quiz-401-vs-403',
      prompt: 'A logged-in regular user calls `DELETE /admin/users/7` and is not an admin. Which status?',
      options: ['400', '401', '403', '404'],
      answer: 2,
      explanation:
        'The user IS authenticated (we know who they are) but lacks permission — that is 403 Forbidden. 401 would tell the client "authenticate and try again", which is wrong advice here: logging in again will not help.',
    }),
    quiz({
      slug: 'quiz-301-vs-302',
      prompt: 'Your API moved from `/v1/users` to `/v2/users` forever, and you want clients and caches to remember that. Which redirect?',
      options: ['301 Moved Permanently', '302 Found', '304 Not Modified', '307 with a Retry-After header'],
      answer: 0,
      explanation:
        '301 is the permanent redirect — caches and clients may remember the new location and skip asking again. 302 says "temporarily elsewhere, keep using the old URL", and 304 is not a redirect at all (it means "your cached copy is still valid").',
    }),
    quiz({
      slug: 'quiz-200-error-body',
      prompt: 'An endpoint returns `200 OK` with body `{ "error": "user not found" }`. What is the main problem?',
      options: [
        'Nothing — the body explains the error',
        'Status codes are machine-readable truth: caches may store this "success", monitoring sees no errors, and generic clients treat it as OK',
        'It should be 500 because an error occurred',
        'The body should be a string, not an object',
      ],
      answer: 1,
      explanation:
        'Everything between the two apps — caches, proxies, load balancers, dashboards, retry logic, `fetch` wrappers — reads the status code, not your body. A lying 200 means errors get cached, alerting stays green, and every client needs bespoke error-sniffing. The correct code here is 404.',
    }),
    outputEx({
      slug: 'output-status-families',
      code: code`
        function family(code) {
          return Math.floor(code / 100) + 'xx';
        }
        console.log(family(201));
        console.log(family(404));
        console.log(family(503));
        console.log(family(301));
      `,
      explanation:
        'Integer-dividing by 100 isolates the first digit: 201→2, 404→4, 503→5, 301→3. The family carries the broad meaning (success / client error / server error / redirect) even for codes you have never met.',
    }),
    ...variants(
      [
        { slug: 'pick-created', scenario: 'POST /users succeeds and a new row was inserted. The response includes the new user.', options: [200, 201, 204, 302], answer: 1, why: '201 Created is the precise success code for "a new resource now exists". Plain 200 is not wrong, but 201 tells the client something 200 does not.' },
        { slug: 'pick-no-content', scenario: 'DELETE /sessions/9 succeeds. There is nothing useful to put in the response body.', options: [200, 201, 204, 404], answer: 2, why: '204 No Content is success with an intentionally empty body — the standard answer for a successful DELETE.' },
        { slug: 'pick-bad-input', scenario: "POST /users arrives with body { \"email\": 42 } — email must be a string.", options: [400, 401, 404, 500], answer: 0, why: 'Malformed or invalid input is 400 Bad Request: the client can fix the request and try again. It is not a 500 — the server did nothing wrong.' },
        { slug: 'pick-missing-auth', scenario: 'GET /me arrives with no Authorization header at all.', options: [400, 401, 403, 404], answer: 1, why: '401 Unauthorized (really: unauthenticated) — the server does not know who is asking. The response invites the client to authenticate and retry.' },
        { slug: 'pick-forbidden', scenario: 'An authenticated intern calls GET /payroll/all. Only HR may do that.', options: [401, 403, 404, 422], answer: 1, why: 'Identity is known, permission is lacking: 403 Forbidden. Re-authenticating will not change the outcome, which is exactly what 403 signals.' },
        { slug: 'pick-not-found', scenario: 'GET /users/999 — no user with id 999 exists.', options: [204, 400, 404, 410], answer: 2, why: "404 Not Found: the path was understood but names nothing that exists. (204 would claim success; 400 would blame the request's shape, which was fine.)" },
        { slug: 'pick-conflict', scenario: 'POST /users with an email that already belongs to another account.', options: [400, 403, 409, 500], answer: 2, why: '409 Conflict is for requests that are well-formed but collide with current server state — duplicate keys, version mismatches, already-processed transfers.' },
        { slug: 'pick-server-bug', scenario: 'A handler throws `TypeError: cannot read properties of undefined` and nothing catches it.', options: [400, 404, 500, 503], answer: 2, why: 'An unhandled exception is a server-side bug: 500 Internal Server Error. The client sent a reasonable request and can do nothing differently.' },
        { slug: 'pick-rate-limit', scenario: 'A client has sent 1,000 requests in a minute; your limit is 100.', options: [403, 409, 429, 503], answer: 2, why: '429 Too Many Requests is purpose-built for rate limiting, usually with a Retry-After header telling the client when to come back.' },
        { slug: 'pick-dependency-down', scenario: 'Your API is fine, but the database behind it is down for maintenance and nothing can be served.', options: [404, 429, 500, 503], answer: 3, why: '503 Service Unavailable means "temporarily cannot serve — try later". It signals operational trouble rather than a code bug (500), and load balancers treat it as a health signal.' },
      ],
      (p) =>
        quiz({
          slug: p.slug,
          title: 'Pick the status code',
          prompt: `What status code should this response carry?\n\n> ${p.scenario}`,
          options: p.options.map((o) => String(o)),
          answer: p.answer,
          difficulty: 1,
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'categorize-code',
      title: 'Code → family name',
      prompt:
        "Export `categorize(code)` returning `'informational'` for 100-199, `'success'` for 200-299, `'redirect'` for 300-399, `'client-error'` for 400-499, `'server-error'` for 500-599, and `'unknown'` for anything else.",
      fn: 'categorize',
      cases: [
        { args: [204], expect: 'success' },
        { args: [301], expect: 'redirect' },
        { args: [404], expect: 'client-error' },
        { args: [503], expect: 'server-error' },
        { args: [101], expect: 'informational' },
        { args: [700], expect: 'unknown' },
        { args: [42], expect: 'unknown' },
      ],
      difficulty: 2,
      starter: 'export function categorize(code) {\n  // your code here\n}\n',
      solution: code`
        export function categorize(code) {
          const names = {
            1: 'informational',
            2: 'success',
            3: 'redirect',
            4: 'client-error',
            5: 'server-error',
          };
          return names[Math.floor(code / 100)] ?? 'unknown';
        }
      `,
      hints: ['`Math.floor(code / 100)` gives you the first digit.', 'Map digit → name with a lookup object; `?? \'unknown\'` for everything off the map.'],
      explanation:
        'Dividing by 100 and flooring turns 404 into 4 — the family digit — and then a five-entry lookup object does the naming. This single function is why you never need to memorize individual codes to roughly understand a response.',
    }),
    fnEx({
      slug: 'status-text',
      title: 'Status text lookup',
      prompt: code`
        Export \`statusText(code)\` returning the standard reason phrase for these codes, and \`'Unknown'\` for any other:
        200 'OK', 201 'Created', 204 'No Content', 301 'Moved Permanently', 304 'Not Modified',
        400 'Bad Request', 401 'Unauthorized', 403 'Forbidden', 404 'Not Found', 409 'Conflict',
        429 'Too Many Requests', 500 'Internal Server Error', 503 'Service Unavailable'.
      `,
      fn: 'statusText',
      cases: [
        { args: [200], expect: 'OK' },
        { args: [201], expect: 'Created' },
        { args: [204], expect: 'No Content' },
        { args: [404], expect: 'Not Found' },
        { args: [409], expect: 'Conflict' },
        { args: [429], expect: 'Too Many Requests' },
        { args: [500], expect: 'Internal Server Error' },
        { args: [599], expect: 'Unknown' },
      ],
      difficulty: 2,
      starter: 'export function statusText(code) {\n  // your code here\n}\n',
      solution: code`
        export function statusText(code) {
          const texts = {
            200: 'OK',
            201: 'Created',
            204: 'No Content',
            301: 'Moved Permanently',
            304: 'Not Modified',
            400: 'Bad Request',
            401: 'Unauthorized',
            403: 'Forbidden',
            404: 'Not Found',
            409: 'Conflict',
            429: 'Too Many Requests',
            500: 'Internal Server Error',
            503: 'Service Unavailable',
          };
          return texts[code] ?? 'Unknown';
        }
      `,
      hints: ['One lookup object, number keys are fine.', 'Finish with `?? \'Unknown\'`.'],
      explanation:
        'Number keys in an object literal are coerced to strings and back transparently, so `texts[404]` just works. Typing this table out once is also the best memorization drill there is — these thirteen codes cover 99% of real API traffic.',
    }),
    ...variants(
      [
        {
          slug: 'is-success',
          fn: 'isSuccess',
          desc: 'returns `true` for codes 200-299 inclusive',
          cases: [
            { args: [200], expect: true },
            { args: [204], expect: true },
            { args: [199], expect: false },
            { args: [301], expect: false },
          ],
          sol: 'export function isSuccess(code) {\n  return code >= 200 && code <= 299;\n}',
          nudge: "Success means the 2xx family; check both ends of the range.",
          hint: 'A range check with two comparisons.',
          why: 'Range checks beat listing codes: new 2xx codes you never anticipated still classify correctly. This is exactly what `fetch`\'s `response.ok` does.',
        },
        {
          slug: 'is-client-error',
          fn: 'isClientError',
          desc: 'returns `true` for codes 400-499 inclusive',
          cases: [
            { args: [404], expect: true },
            { args: [400], expect: true },
            { args: [500], expect: false },
            { args: [399], expect: false },
          ],
          sol: 'export function isClientError(code) {\n  return code >= 400 && code <= 499;\n}',
          hint: 'Same shape, 400s.',
          why: 'Client errors mean "fix your request" — retrying unchanged is pointless. Distinguishing this family from 5xx drives real retry policies: 4xx → give up, 5xx → maybe retry.',
        },
        {
          slug: 'is-server-error',
          fn: 'isServerError',
          desc: 'returns `true` for codes 500-599 inclusive',
          cases: [
            { args: [500], expect: true },
            { args: [503], expect: true },
            { args: [499], expect: false },
            { args: [200], expect: false },
          ],
          sol: 'export function isServerError(code) {\n  return code >= 500 && code <= 599;\n}',
          hint: 'Same shape, 500s.',
          why: 'Server errors are the family worth alerting on: the client did nothing wrong. Monitoring systems count exactly this predicate to compute error rates.',
        },
      ],
      (p) =>
        fnEx({
          slug: p.slug,
          title: p.fn,
          prompt: `Export a function \`${p.fn}(code)\` that ${p.desc}, else \`false\`.`,
          fn: p.fn,
          cases: p.cases,
          difficulty: 2,
          starter: `export function ${p.fn}(code) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'pick-status',
      title: 'Situation → status',
      prompt: code`
        Export \`pickStatus(situation)\` mapping a situation string to its status code:
        'ok' → 200, 'created' → 201, 'no-content' → 204, 'bad-input' → 400, 'unauthenticated' → 401,
        'forbidden' → 403, 'not-found' → 404, 'conflict' → 409, 'rate-limited' → 429, 'server-error' → 500.
        Unknown situation → 500 (when in doubt, it's our bug).
      `,
      fn: 'pickStatus',
      cases: [
        { args: ['created'], expect: 201 },
        { args: ['no-content'], expect: 204 },
        { args: ['bad-input'], expect: 400 },
        { args: ['unauthenticated'], expect: 401 },
        { args: ['forbidden'], expect: 403 },
        { args: ['not-found'], expect: 404 },
        { args: ['conflict'], expect: 409 },
        { args: ['rate-limited'], expect: 429 },
        { args: ['mystery'], expect: 500 },
      ],
      difficulty: 2,
      starter: 'export function pickStatus(situation) {\n  // your code here\n}\n',
      solution: code`
        export function pickStatus(situation) {
          const map = {
            ok: 200,
            created: 201,
            'no-content': 204,
            'bad-input': 400,
            unauthenticated: 401,
            forbidden: 403,
            'not-found': 404,
            conflict: 409,
            'rate-limited': 429,
            'server-error': 500,
          };
          return map[situation] ?? 500;
        }
      `,
      hints: ['Lookup object again — keys with dashes need quotes.', 'The fallback is 500, not null: an unrecognized situation is itself a server-side surprise.'],
      explanation:
        'Defaulting the unknown case to 500 encodes a real principle: if the server cannot even classify what happened, that is by definition an internal error. Note which keys need quoting in the object literal — any key containing a dash.',
    }),
    fnEx({
      slug: 'should-retry',
      title: 'Retryable?',
      prompt:
        'Export `shouldRetry(code)` — `true` only for statuses worth automatically retrying: 429, 502, 503, 504. Everything else (including 400, 401, 404, 500, and all 2xx) → `false`. (500 is debatable in real systems; for this exercise treat it as NOT retryable — a bug will not fix itself.)',
      fn: 'shouldRetry',
      cases: [
        { args: [429], expect: true },
        { args: [503], expect: true },
        { args: [502], expect: true },
        { args: [504], expect: true },
        { args: [500], expect: false },
        { args: [404], expect: false },
        { args: [200], expect: false },
      ],
      difficulty: 2,
      starter: 'export function shouldRetry(code) {\n  // your code here\n}\n',
      solution: 'export function shouldRetry(code) {\n  return [429, 502, 503, 504].includes(code);\n}',
      hints: ["Retrying helps only when the failure is temporary. Which of the listed statuses mean try again later?", 'The retryable set: rate limiting plus the "something behind the proxy hiccuped" trio.'],
      explanation:
        '429/502/503/504 all describe *transient* conditions — overload, a restarting upstream, a timeout — that genuinely may pass. 400/404 will fail identically forever, and a 500 usually means a bug that retries only amplify. Every production HTTP client has a function shaped exactly like this.',
    }),
    codeEx({
      slug: 'status-summary',
      title: 'Challenge: traffic report',
      prompt: code`
        Export \`summarizeStatuses(codes)\` that takes an array of status codes from an access log and returns a summary object:
        \`{ total, families, errorRate }\` where
        - \`total\` is the number of codes,
        - \`families\` counts codes per family label ('2xx', '3xx', '4xx', '5xx' — only include families that occur),
        - \`errorRate\` is the fraction of codes that are 400-599, rounded to 2 decimals with \`Math.round(x * 100) / 100\`.
        Empty input → \`{ total: 0, families: {}, errorRate: 0 }\`.
      `,
      difficulty: 3,
      starter: 'export function summarizeStatuses(codes) {\n  // your code here\n}\n',
      solution: code`
        export function summarizeStatuses(codes) {
          if (codes.length === 0) return { total: 0, families: {}, errorRate: 0 };
          const families = {};
          let errors = 0;
          for (const code of codes) {
            const fam = Math.floor(code / 100) + 'xx';
            families[fam] = (families[fam] ?? 0) + 1;
            if (code >= 400 && code <= 599) errors++;
          }
          const errorRate = Math.round((errors / codes.length) * 100) / 100;
          return { total: codes.length, families, errorRate };
        }
      `,
      tests: [
        {
          name: 'mixed log',
          code: "assert.equal(typeof mod.summarizeStatuses, 'function', 'export summarizeStatuses'); assert.deepStrictEqual(mod.summarizeStatuses([200, 200, 404, 500]), { total: 4, families: { '2xx': 2, '4xx': 1, '5xx': 1 }, errorRate: 0.5 });",
        },
        { name: 'all success', code: "assert.deepStrictEqual(mod.summarizeStatuses([200, 201, 204]), { total: 3, families: { '2xx': 3 }, errorRate: 0 });" },
        { name: 'empty log', code: 'assert.deepStrictEqual(mod.summarizeStatuses([]), { total: 0, families: {}, errorRate: 0 });' },
        { name: 'rounding to 2 decimals', code: "assert.deepStrictEqual(mod.summarizeStatuses([200, 200, 500]), { total: 3, families: { '2xx': 2, '5xx': 1 }, errorRate: 0.33 });" },
      ],
      hints: [
        'Guard the empty array first (division by zero → NaN).',
        'The family label is `Math.floor(code / 100) + \'xx\'`; count into an object with `?? 0`.',
        'Count errors in the same loop; compute the rate once at the end.',
      ],
      explanation:
        'This is the count-into-an-object pattern applied to real ops work — every dashboard "requests by status family" panel is this loop. One pass collects both the family tally and the error count; the rate is computed once, at the end, and rounded only for presentation (the same round-at-the-edge discipline as money formatting).',
    }),
  ]
);

// ---------- Lesson: headers-and-content ----------

const headersLesson = lesson(
  'headers-and-content',
  'Headers, Content Types & Auth',
  `
## Metadata that makes the web work

Headers are where requests and responses describe *themselves*. Four you will touch daily:

- **Content-Type** — "here is what MY body is": \`application/json; charset=utf-8\`. Sent by whoever is sending a body.
- **Accept** — "here is what I can digest": the client's wish list for the RESPONSE body, e.g. \`application/json, text/html\`.
- **Authorization** — credentials. The dominant scheme is Bearer tokens: \`Authorization: Bearer eyJhbGc...\` — the word \`Bearer\`, one space, the token.
- **Cache-Control** — caching rules as comma-separated directives: \`max-age=60, no-cache\` (some are flags, some have \`=value\`).

### Worked example: pulling a Bearer token apart

\`\`\`js
const value = 'Bearer abc123';
const [scheme, token] = value.split(' ');
if (scheme === 'Bearer' && token) {
  // token === 'abc123' — look it up, find the user
}
\`\`\`

Line by line: the header value is \`scheme SP credentials\`. Splitting on the space gives both halves; you must check the scheme really is \`Bearer\` (a \`Basic dXNlcjpwYXNz\` header would otherwise slip through) and that a token actually followed. Every auth middleware you will ever write starts with these four lines.

### Common mistakes

- Comparing content types with \`===\` and getting burned by \`'; charset=utf-8'\` suffixes — match the media type prefix.
- Forgetting Content-Type describes *the body it travels with*, while Accept is a wish about *the other party's reply*.
`,
  [
    quiz({
      slug: 'quiz-ct-vs-accept',
      prompt: 'A client POSTs JSON and wants JSON back. Which header combination states that?',
      options: [
        '`Content-Type: application/json` and `Accept: application/json`',
        '`Accept: application/json` on its own — it covers both directions',
        '`Content-Type: application/json` twice',
        '`Body-Type: json` and `Response-Type: json`',
      ],
      answer: 0,
      explanation:
        'Content-Type describes the body being sent (the request body, here); Accept expresses what the sender wants back. They answer different questions, so a JSON-in, JSON-out request carries both. (Body-Type and Response-Type do not exist.)',
    }),
    quiz({
      slug: 'quiz-bearer-shape',
      prompt: 'Which is a correctly formed Bearer authorization header value?',
      options: [
        '`Bearer: abc123`',
        '`Bearer abc123`',
        '`abc123`',
        '`Authorization abc123`',
      ],
      answer: 1,
      explanation:
        "The format is the scheme word `Bearer`, a single space, then the token — no colon inside the value (the colon separates the header NAME from the value: `Authorization: Bearer abc123`). A bare token with no scheme is also malformed; servers should reject it.",
    }),
    quiz({
      slug: 'quiz-cache-directives',
      prompt: 'What is the difference between `Cache-Control: no-cache` and `Cache-Control: no-store`?',
      options: [
        'None — they are synonyms',
        '`no-cache` means "you may store it but must revalidate before using it"; `no-store` means "never write this down at all"',
        '`no-store` is for browsers, `no-cache` is for proxies',
        '`no-cache` disables cookies',
      ],
      answer: 1,
      explanation:
        'Despite the name, `no-cache` ALLOWS caching — it only forces a revalidation check with the server before each reuse. `no-store` is the strict one: nothing may be persisted (use it for sensitive data). The misleading naming makes this a favorite interview question.',
    }),
    quiz({
      slug: 'quiz-response-content-type',
      prompt: 'Your server responds with a JSON body. Which header should the RESPONSE carry so the client parses it correctly?',
      options: [
        '`Accept: application/json`',
        '`Content-Type: application/json`',
        '`Authorization: application/json`',
        'None — clients sniff the body',
      ],
      answer: 1,
      explanation:
        'Content-Type always describes the body it travels WITH — on a response, that is the response body. Accept would be meaningless here (it expresses a wish about a future reply). Body-sniffing exists but is unreliable and a known security footgun; declare your type.',
    }),
    quiz({
      slug: 'quiz-auth-sensitivity',
      prompt: 'Why do production systems scrub the `Authorization` header from request logs?',
      options: [
        'It is too long for log storage',
        'It contains live credentials — anyone who reads the log can replay them as that user',
        'Logging it violates the HTTP specification',
        'It changes on every single request, so logging it gives you nothing useful to search for',
      ],
      answer: 1,
      explanation:
        'A Bearer token IS the credential — possession equals authentication. A log file full of Authorization headers is a log file full of working logins for whoever reads it (including attackers who breach the logging system). Scrub it, along with cookies and API keys, before anything is persisted.',
    }),
    outputEx({
      slug: 'output-split-auth',
      code: code`
        const value = 'Bearer tok_42';
        const parts = value.split(' ');
        console.log(parts.length);
        console.log(parts[0]);
        console.log(parts[1]);
      `,
      explanation:
        "Splitting `'Bearer tok_42'` on the space yields exactly two parts: the scheme and the credentials. Destructuring those two positions is the entire mechanical core of Bearer parsing — the rest is validation.",
    }),
    fnEx({
      slug: 'parse-auth-header',
      title: 'Parse an Authorization value',
      prompt:
        "Export `parseAuthHeader(value)` that parses an Authorization header VALUE like `'Bearer abc123'` into `{ scheme: 'Bearer', token: 'abc123' }`. Return `null` when the input is not a string, has no space, or either part is empty. Exactly one space separates the parts; extra parts mean malformed → `null`.",
      fn: 'parseAuthHeader',
      cases: [
        { args: ['Bearer abc123'], expect: { scheme: 'Bearer', token: 'abc123' } },
        { args: ['Basic dXNlcg=='], expect: { scheme: 'Basic', token: 'dXNlcg==' } },
        { args: ['abc123'], expect: null },
        { args: ['Bearer '], expect: null },
        { args: ['Bearer a b'], expect: null },
        { args: [null], expect: null },
      ],
      difficulty: 2,
      starter: 'export function parseAuthHeader(value) {\n  // your code here\n}\n',
      solution: code`
        export function parseAuthHeader(value) {
          if (typeof value !== 'string') return null;
          const parts = value.split(' ');
          if (parts.length !== 2 || parts[0] === '' || parts[1] === '') return null;
          return { scheme: parts[0], token: parts[1] };
        }
      `,
      hints: [
        'Guard the type first — headers can be absent.',
        "Split on ' ' and insist on exactly two non-empty parts.",
      ],
      explanation:
        'Auth parsing must be strict: anything that is not exactly `scheme SP credentials` is attacker-adjacent input and should be rejected, not guessed at. Checking `parts.length !== 2` catches both the missing-space and the extra-space cases in one condition. Returning `null` (rather than throwing) lets the caller turn it into a clean 401.',
    }),
    fnEx({
      slug: 'extract-bearer',
      title: 'Headers → Bearer token',
      prompt:
        "Export `extractBearerToken(headers)` that takes a headers object (lowercase keys) and returns the Bearer token from the `authorization` header, or `null` when the header is missing, the scheme is not exactly `'Bearer'`, or the token is empty. e.g. `{ authorization: 'Bearer t1' }` → `'t1'`; `{ authorization: 'Basic t1' }` → `null`.",
      fn: 'extractBearerToken',
      cases: [
        { args: [{ authorization: 'Bearer t1' }], expect: 't1' },
        { args: [{ authorization: 'Basic dXNlcg==' }], expect: null },
        { args: [{}], expect: null },
        { args: [{ authorization: 'Bearer' }], expect: null },
        { args: [{ 'content-type': 'application/json' }], expect: null },
      ],
      difficulty: 2,
      starter: 'export function extractBearerToken(headers) {\n  // your code here\n}\n',
      solution: code`
        export function extractBearerToken(headers) {
          const value = headers.authorization;
          if (typeof value !== 'string') return null;
          const parts = value.split(' ');
          if (parts.length !== 2 || parts[0] !== 'Bearer' || parts[1] === '') return null;
          return parts[1];
        }
      `,
      hints: [
        'Read `headers.authorization`, guard against absence.',
        "Scheme must equal 'Bearer' exactly — a Basic header is not a bug, it's just not yours to handle.",
      ],
      explanation:
        'This narrows the general parser to the one scheme your API accepts. Each early `return null` is one distinct failure mode (missing header, wrong scheme, empty token) and all of them will map to the same 401 later — the function answers only "is there a usable token?", keeping HTTP concerns out of it.',
    }),
    fnEx({
      slug: 'parse-content-type',
      title: 'Parse a Content-Type value',
      prompt:
        "Export `parseContentType(value)` splitting a Content-Type value into `{ mediaType, charset }`. `'application/json; charset=utf-8'` → `{ mediaType: 'application/json', charset: 'utf-8' }`; no charset parameter → `charset: null`. Trim whitespace around both parts; lowercase the media type.",
      fn: 'parseContentType',
      cases: [
        { args: ['application/json; charset=utf-8'], expect: { mediaType: 'application/json', charset: 'utf-8' } },
        { args: ['text/html'], expect: { mediaType: 'text/html', charset: null } },
        { args: ['Application/JSON'], expect: { mediaType: 'application/json', charset: null } },
        { args: ['text/plain;charset=ascii'], expect: { mediaType: 'text/plain', charset: 'ascii' } },
      ],
      difficulty: 2,
      starter: 'export function parseContentType(value) {\n  // your code here\n}\n',
      solution: code`
        export function parseContentType(value) {
          const [first, ...params] = value.split(';');
          const mediaType = first.trim().toLowerCase();
          let charset = null;
          for (const p of params) {
            const [name, v] = p.trim().split('=');
            if (name === 'charset') charset = v;
          }
          return { mediaType, charset };
        }
      `,
      hints: [
        "Split on ';' — the media type is the first piece, parameters follow.",
        "Each parameter is 'name=value'; you only care about charset.",
      ],
      explanation:
        'Content-Type is a media type plus optional `;name=value` parameters. Splitting on the semicolon separates them; rest-destructuring collects however many parameters exist. Media types are case-insensitive (hence the lowercase), while charset values are conventionally left as-is. This parser is why `startsWith` hacks become unnecessary.',
    }),
    fnEx({
      slug: 'accepts-json',
      title: 'Will the client take JSON?',
      prompt:
        "Export `acceptsJson(acceptValue)` — given an Accept header value (comma-separated media types, possibly with `;q=` parameters), return `true` when the client accepts JSON: some entry's media type (the part before any `;`, trimmed) is `'application/json'` or `'*/*'`. A missing header (`null`/`undefined`) means the client accepts anything → `true`.",
      fn: 'acceptsJson',
      cases: [
        { args: ['application/json'], expect: true },
        { args: ['text/html, application/json;q=0.9'], expect: true },
        { args: ['text/html, */*;q=0.1'], expect: true },
        { args: ['text/html, text/plain'], expect: false },
        { args: [null], expect: true },
      ],
      difficulty: 2,
      starter: 'export function acceptsJson(acceptValue) {\n  // your code here\n}\n',
      solution: code`
        export function acceptsJson(acceptValue) {
          if (acceptValue === null || acceptValue === undefined) return true;
          return acceptValue
            .split(',')
            .map((part) => part.trim().split(';')[0].trim())
            .some((type) => type === 'application/json' || type === '*/*');
        }
      `,
      hints: [
        'No Accept header means "no preference" — that is a yes.',
        "Split on commas, strip each entry's ;q=... tail, then use .some().",
      ],
      explanation:
        'The absent-header default is the subtle part: per the HTTP spec, no Accept header means the client accepts anything. The pipeline split→map(strip params)→some(match) handles arbitrarily long accept lists, and `*/*` ("anything") must count as a JSON yes. Real content negotiation also ranks by q-values — the challenge below gets you closer.',
    }),
    fnEx({
      slug: 'parse-cache-control',
      title: 'Parse Cache-Control directives',
      prompt:
        "Export `parseCacheControl(value)` turning a Cache-Control value into an object: flag directives become `true`, `name=value` directives get their value (as a number when it is numeric). `'max-age=60, no-cache'` → `{ 'max-age': 60, 'no-cache': true }`. Trim whitespace; empty string → `{}`.",
      fn: 'parseCacheControl',
      cases: [
        { args: ['max-age=60, no-cache'], expect: { 'max-age': 60, 'no-cache': true } },
        { args: ['no-store'], expect: { 'no-store': true } },
        { args: ['public, max-age=3600, s-maxage=7200'], expect: { public: true, 'max-age': 3600, 's-maxage': 7200 } },
        { args: [''], expect: {} },
      ],
      difficulty: 2,
      starter: 'export function parseCacheControl(value) {\n  // your code here\n}\n',
      solution: code`
        export function parseCacheControl(value) {
          const result = {};
          for (const part of value.split(',')) {
            const directive = part.trim();
            if (directive === '') continue;
            const eq = directive.indexOf('=');
            if (eq === -1) {
              result[directive] = true;
            } else {
              const name = directive.slice(0, eq);
              const raw = directive.slice(eq + 1);
              const num = Number(raw);
              result[name] = Number.isNaN(num) ? raw : num;
            }
          }
          return result;
        }
      `,
      hints: [
        'Split on commas, trim each directive, skip empties.',
        'A directive either has an = (name/value) or not (boolean flag).',
        'Convert numeric values with Number(), keeping non-numeric ones as strings.',
      ],
      explanation:
        'Cache-Control is a tiny key/value language: flags (`no-cache`) and assignments (`max-age=60`). Representing flags as `true` and parsing numbers makes downstream questions trivial (`cc[\'max-age\'] > 0`). The empty-string skip guards against trailing commas — parse defensively, format strictly.',
    }),
    fnEx({
      slug: 'max-age-of',
      title: 'Read max-age from headers',
      prompt:
        "Export `maxAgeOf(headers)` — given a headers object (lowercase keys), return the numeric `max-age` value from the `cache-control` header, or `null` when the header is missing or carries no `max-age=<number>` directive. `{ 'cache-control': 'public, max-age=300' }` → `300`.",
      fn: 'maxAgeOf',
      cases: [
        { args: [{ 'cache-control': 'public, max-age=300' }], expect: 300 },
        { args: [{ 'cache-control': 'max-age=0' }], expect: 0 },
        { args: [{ 'cache-control': 'no-store' }], expect: null },
        { args: [{}], expect: null },
      ],
      difficulty: 2,
      starter: 'export function maxAgeOf(headers) {\n  // your code here\n}\n',
      solution: code`
        export function maxAgeOf(headers) {
          const value = headers['cache-control'];
          if (typeof value !== 'string') return null;
          for (const part of value.split(',')) {
            const directive = part.trim();
            if (directive.startsWith('max-age=')) {
              const num = Number(directive.slice('max-age='.length));
              return Number.isNaN(num) ? null : num;
            }
          }
          return null;
        }
      `,
      hints: [
        'Guard the missing header, then scan the comma-separated directives.',
        "Find the one starting with 'max-age=' and Number() what follows.",
      ],
      explanation:
        'Three distinct "no answer" cases (missing header, no max-age directive, non-numeric value) all collapse into `null`, giving callers one condition to test. Note `max-age=0` must come back as `0`, not null — another reason the guards check types and NaN rather than truthiness.',
    }),
    ...variants(
      [
        {
          slug: 'has-header',
          fn: 'hasHeader',
          desc: "takes `(headers, name)` and returns `true` when the header exists — lookup is case-insensitive on `name` (stored keys are lowercase)",
          cases: [
            { args: [{ 'content-type': 'text/html' }, 'Content-Type'], expect: true },
            { args: [{}, 'accept'], expect: false },
            { args: [{ accept: 'text/html' }, 'ACCEPT'], expect: true },
          ],
          sol: "export function hasHeader(headers, name) {\n  return name.toLowerCase() in headers;\n}",
          nudge: "The question is whether the key exists, not whether its value is truthy, and stored keys are lowercase.",
          hint: 'The `in` operator checks key existence; lowercase the name first.',
          why: "`in` tests key presence without caring about the value — important because a header can legitimately hold an empty string, which a truthiness check would misreport as 'absent'.",
        },
        {
          slug: 'merge-headers',
          fn: 'mergeHeaders',
          desc: 'takes `(base, extra)` — two header objects — and returns a NEW object with all entries from both; on a clash, `extra` wins',
          cases: [
            { args: [{ accept: 'text/html' }, { 'x-trace': '1' }], expect: { accept: 'text/html', 'x-trace': '1' } },
            { args: [{ accept: 'text/html' }, { accept: 'application/json' }], expect: { accept: 'application/json' } },
            { args: [{}, {}], expect: {} },
          ],
          sol: 'export function mergeHeaders(base, extra) {\n  return { ...base, ...extra };\n}',
          nudge: "Return a new object holding both sets; when a name appears in both, extra's value wins.",
          hint: 'Two spreads; the later one wins conflicts.',
          why: 'Spread order IS the precedence rule: later spreads overwrite earlier keys. This one-liner is how API clients layer default headers under per-request overrides.',
        },
        {
          slug: 'remove-header',
          fn: 'removeHeader',
          desc: 'takes `(headers, name)` and returns a NEW headers object without that header (name matched case-insensitively); the rest are kept',
          cases: [
            { args: [{ accept: 'text/html', 'x-debug': '1' }, 'X-Debug'], expect: { accept: 'text/html' } },
            { args: [{ accept: 'text/html' }, 'authorization'], expect: { accept: 'text/html' } },
            { args: [{ authorization: 'Bearer t', accept: '*/*', 'x-id': '9' }, 'Authorization'], expect: { accept: '*/*', 'x-id': '9' }, label: 'mixed-case name removes the stored lowercase header' },
          ],
          sol: "export function removeHeader(headers, name) {\n  const { [name.toLowerCase()]: _removed, ...rest } = headers;\n  return rest;\n}",
          nudge: "Return a copy without one key, and do not use delete on the input. Remember stored names are lowercase.",
          hint: 'Rest-destructuring with a computed key peels one property off immutably.',
          why: 'The computed-key + rest destructure (`{ [key]: _removed, ...rest }`) is the immutable "delete" idiom — no mutation, no `delete` operator. Proxies do this to strip hop-by-hop headers like `connection` before forwarding.',
        },
        {
          slug: 'format-headers',
          fn: 'formatHeaders',
          desc: "takes a headers object and returns the wire format: one `'name: value'` line per header, sorted by name alphabetically, joined with `'\\n'`. Empty object → `''`",
          cases: [
            { args: [{ 'content-type': 'application/json', accept: 'text/html' }], expect: 'accept: text/html\ncontent-type: application/json' },
            { args: [{}], expect: '' },
            { args: [{ host: 'api.example.com' }], expect: 'host: api.example.com' },
          ],
          sol: code`
            export function formatHeaders(headers) {
              return Object.entries(headers)
                .sort((a, b) => a[0].localeCompare(b[0]))
                .map(([name, value]) => \`\${name}: \${value}\`)
                .join('\\n');
            }
          `,
          nudge: "Turn the object into name/value pairs, put them in alphabetical order, then format each line.",
          hint: 'Object.entries → sort by key → map to "name: value" → join.',
          why: 'Object key order is technically insertion order, so sorting makes the output deterministic — vital for tests, caching keys, and request signing (AWS signature v4 sorts headers for exactly this reason).',
        },
        {
          slug: 'with-json-headers',
          fn: 'withJsonHeaders',
          desc: "takes a headers object and returns a new one with `'content-type': 'application/json'` and `'accept': 'application/json'` added (existing entries kept; these two overwrite on clash)",
          cases: [
            { args: [{}], expect: { 'content-type': 'application/json', accept: 'application/json' } },
            { args: [{ authorization: 'Bearer t' }], expect: { authorization: 'Bearer t', 'content-type': 'application/json', accept: 'application/json' } },
            { args: [{ accept: 'text/html' }], expect: { accept: 'application/json', 'content-type': 'application/json' } },
          ],
          sol: "export function withJsonHeaders(headers) {\n  return {\n    ...headers,\n    'content-type': 'application/json',\n    accept: 'application/json',\n  };\n}",
          nudge: "Keep the existing headers, but the two JSON headers must win if they clash. Order of spreading decides that.",
          hint: 'Spread the input first so the JSON pair wins.',
          why: 'A JSON API client sets both directions in one helper: "I send JSON, I want JSON." Placing the literals after the spread makes them authoritative over whatever was there.',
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
          starter: `export function ${p.fn}(/* ... */) {\n  // your code here\n}\n`,
          solution: p.sol,
          hints: [p.nudge, p.hint, p.hint2].filter(Boolean),
          explanation: p.why,
        })
    ),
    fnEx({
      slug: 'build-headers',
      title: 'Header builder',
      prompt: code`
        Export \`buildHeaders(options)\` taking \`{ json, token, maxAge }\` (each optional) and returning a headers object:
        - \`json: true\` → add \`'content-type': 'application/json'\`
        - \`token\` (non-empty string) → add \`'authorization': 'Bearer <token>'\`
        - \`maxAge\` (a number) → add \`'cache-control': 'max-age=<maxAge>'\`
        Nothing requested → \`{}\`.
      `,
      fn: 'buildHeaders',
      cases: [
        { args: [{ json: true }], expect: { 'content-type': 'application/json' } },
        { args: [{ token: 'abc' }], expect: { authorization: 'Bearer abc' } },
        { args: [{ json: true, token: 't1', maxAge: 60 }], expect: { 'content-type': 'application/json', authorization: 'Bearer t1', 'cache-control': 'max-age=60' } },
        { args: [{}], expect: {} },
        { args: [{ maxAge: 0 }], expect: { 'cache-control': 'max-age=0' } },
      ],
      difficulty: 2,
      starter: 'export function buildHeaders(options) {\n  // your code here\n}\n',
      solution: code`
        export function buildHeaders(options) {
          const headers = {};
          if (options.json === true) headers['content-type'] = 'application/json';
          if (typeof options.token === 'string' && options.token !== '') {
            headers.authorization = \`Bearer \${options.token}\`;
          }
          if (typeof options.maxAge === 'number') {
            headers['cache-control'] = \`max-age=\${options.maxAge}\`;
          }
          return headers;
        }
      `,
      hints: [
        'Start from an empty object and add conditionally — three independent ifs.',
        'Careful with maxAge: 0 is a valid value, so test the TYPE, not truthiness.',
      ],
      explanation:
        'The maxAge case is the trap: `if (options.maxAge)` silently drops `max-age=0` (an explicitly-uncacheable directive!) because 0 is falsy. Checking `typeof === \'number\'` honors every legitimate value. Options-object in, headers-object out is the standard shape for config builders.',
    }),
    fnEx({
      slug: 'negotiate-content',
      title: 'Challenge: content negotiation',
      prompt: code`
        Export \`negotiate(acceptValue, available)\`.
        - \`acceptValue\`: an Accept header value — comma-separated entries, each optionally carrying \`;q=...\` parameters, e.g. \`'text/html, application/json;q=0.9, */*;q=0.1'\`.
        - \`available\`: array of media types the server can produce, in the server's preference order.

        Walk the client's entries IN ORDER (ignore q-values for ranking — client order wins):
        - a concrete entry that appears in \`available\` → return it;
        - a \`'*/*'\` entry → return \`available[0]\`;
        - a partial wildcard like \`'text/*'\` → return the first available type whose prefix before the \`/\` matches.

        No entry matches → return \`null\`. A \`null\`/\`undefined\`/empty \`acceptValue\` means "anything" → \`available[0] ?? null\`.
      `,
      fn: 'negotiate',
      cases: [
        { args: ['application/json', ['application/json', 'text/html']], expect: 'application/json' },
        { args: ['text/html, application/json;q=0.9', ['application/json']], expect: 'application/json' },
        { args: ['*/*', ['text/csv', 'application/json']], expect: 'text/csv' },
        { args: ['text/*', ['application/json', 'text/plain']], expect: 'text/plain' },
        { args: ['image/png', ['application/json']], expect: null },
        { args: [null, ['application/json']], expect: 'application/json' },
        { args: ['', []], expect: null },
      ],
      difficulty: 3,
      starter: 'export function negotiate(acceptValue, available) {\n  // your code here\n}\n',
      solution: code`
        export function negotiate(acceptValue, available) {
          if (acceptValue === null || acceptValue === undefined || acceptValue === '') {
            return available[0] ?? null;
          }
          const wanted = acceptValue
            .split(',')
            .map((part) => part.trim().split(';')[0].trim())
            .filter((t) => t !== '');
          for (const want of wanted) {
            if (want === '*/*') return available[0] ?? null;
            if (want.endsWith('/*')) {
              const prefix = want.slice(0, want.indexOf('/'));
              const hit = available.find((a) => a.startsWith(prefix + '/'));
              if (hit) return hit;
            } else if (available.includes(want)) {
              return want;
            }
          }
          return null;
        }
      `,
      hints: [
        'First normalize: split on commas, strip ;q= tails, trim, drop empties.',
        "Three kinds of entry: exact type, '*/*', and 'type/*' — handle each inside one loop over the client's list.",
        "For 'text/*', compare the part before the slash against each available type's prefix.",
      ],
      explanation:
        'Content negotiation is a double preference list: the client ranks what it wants, the server ranks what it has. Walking the client list outermost gives the client first say; wildcards defer to server preference (`available[0]`). Real negotiation also sorts by q-values before walking — the structure stays identical, only the ordering step is added. Express\'s `res.format()` and the `negotiator` npm package implement exactly this dance.',
    }),
  ]
);

export default module_('http', 'Speaking HTTP', [
  requestsLesson,
  methodsLesson,
  statusLesson,
  headersLesson,
]);
