import { lesson, module_, codeEx, fnEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { t, has, ref, S, FAKE, CLOCK } from './_api.mjs';

const M = 'client-design';

// ---------- build-time references ----------
function joinUrlRef(baseUrl, path, query = {}) {
  const url = (baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl) + '/' + (path.startsWith('/') ? path.slice(1) : path);
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) for (const v of value) params.append(key, String(v));
    else params.append(key, String(value));
  }
  const qs = params.toString();
  return qs ? url + '?' + qs : url;
}
function redactUrlRef(url, names) {
  const u = new URL(url);
  for (const n of names) if (u.searchParams.has(n)) u.searchParams.set(n, 'REDACTED');
  return u.href;
}

// ---------- Lesson 1: clients with an injectable transport ----------

const transportSeam = lesson('transport-seam', 'Clients with an injectable transport', `
## Why wrap a third-party API at all?

Your app will talk to payment providers, email services, CRMs, and shipping APIs. You could sprinkle \`fetch\` calls all over the codebase, but then every caller repeats the base URL, the headers, the JSON parsing, and the error handling. When the provider changes something, you hunt through dozens of files.

A **client module** is one place that knows how to talk to one provider. The rest of your app calls \`payments.createCharge(...)\` and never sees HTTP.

## The transport seam

The most useful design decision is to make the thing that actually sends bytes **injectable**. In this course a *transport* is any async function with this shape:

\`\`\`js
// request:  { method, url, headers, body }   headers lowercase, body a string or absent
// response: { status, headers, body }         headers lowercase, body a string
const transport = async (request) => response;
\`\`\`

In production the transport wraps \`fetch\`. In tests it is a **fake** that records requests and returns scripted responses. Nothing in this course touches the network: every provider, clock, and timer is a deterministic plain-JS fake, which is exactly how you should test real integrations too.

### Worked example: a tiny client

\`\`\`js
export function createClient({ baseUrl, transport }) {
  return {
    async get(path) {
      const res = await transport({ method: 'GET', url: baseUrl + path, headers: { accept: 'application/json' } });
      if (res.status < 200 || res.status > 299) throw new Error('GET ' + path + ' failed with ' + res.status);
      return res.body ? JSON.parse(res.body) : null;
    },
  };
}

// In a test:
const calls = [];
const fake = async (req) => { calls.push(req); return { status: 200, headers: {}, body: '{"id":"cus_1"}' }; };
const client = createClient({ baseUrl: 'https://api.test', transport: fake });
await client.get('/customers/cus_1');   // { id: 'cus_1' }
calls[0].url;                            // 'https://api.test/customers/cus_1'
\`\`\`

Line by line: the client builds a plain request object, **awaits** the transport, checks the status range, and parses JSON only when there is a body. The test never opens a socket, yet it checks both what was sent (\`calls\`) and what came back.

### Common mistakes

- Forgetting \`await\` on the transport. You get a Promise, and \`res.status\` is \`undefined\`.
- Treating every response as JSON. A 204 has no body, and a proxy error page is HTML.
- Building URLs with string concatenation and ending up with \`//\` or unescaped query values.
- Letting provider details (status codes, field names) leak into the rest of the app.
`, [
  quiz({
    slug: 'quiz-why-seam',
    prompt: 'Why does the client take a `transport` function instead of calling `fetch` directly?',
    options: [
      'Tests can pass a fake that records requests and returns scripted responses, with no network',
      'fetch is not available in Node',
      'A transport function is faster than fetch',
      'Providers require a custom transport layer in their terms of service before they issue production API keys',
    ],
    answer: 0,
    hints: ['Think about what a unit test needs to control.'],
    explanation: 'Injecting the transport is a seam: production passes a real HTTP sender, tests pass a fake. The client logic (URLs, headers, parsing, errors) is then fully testable and deterministic.',
  }),
  flashcard({
    slug: 'card-transport-shape',
    front: 'In this course, what goes into a transport and what comes out?',
    back: 'In: `{ method, url, headers, body }` with lowercase header names and a string body (or none). Out: a Promise of `{ status, headers, body }`, again with a string body that the client parses.',
    explanation: 'Keeping both sides as plain data makes requests easy to assert on and responses easy to script.',
  }),
  stepsEx({
    slug: 'worked-get-user',
    title: 'Testing a client call with a fake',
    prompt: 'You are testing `client.get("/users/7")` with a fake transport. Predict each step.',
    steps: [
      { text: 'The fake transport is `async (req) => { calls.push(req); return { status: 200, headers: {}, body: \'{"id":7,"name":"Ana"}\' }; }`. The client is created with `baseUrl: "https://api.test"`.',
        question: 'What URL does the fake record?', options: ['`https://api.test/users/7`', '`/users/7`', '`https://api.test//users/7`'], answer: 0 },
      { text: 'The client concatenates the base URL and the path, so `calls[0].url` is `https://api.test/users/7`. The fake resolves with status 200.',
        question: 'What does `client.get` return?', options: ['The object `{ id: 7, name: "Ana" }`', 'The string body', 'The whole response object, headers included'], answer: 0 },
      { text: 'The client parses the JSON body and returns the object. Callers never see the status or headers. Now change the fake to return `{ status: 404, headers: {}, body: \'{"error":"not found"}\' }`.',
        question: 'What happens now?', options: ['`client.get` rejects with an error that mentions 404', 'It returns `{ error: "not found" }` as an ordinary value', 'It returns `null`'], answer: 0 },
      { text: 'A non-2xx status makes the client throw, so the caller gets a rejected Promise instead of a confusing error object posing as data. One fake, three assertions: the request shape, the happy path, and the failure path.' },
    ],
    hints: ['The client is a thin translator between your app and HTTP.'],
    explanation: 'A fake transport lets you check the outgoing request and script any response. Testing the error path is as easy as the happy path, which is rarely true against a real sandbox.',
  }),
  fnEx({
    slug: 'join-url',
    title: 'Join a base URL, a path, and a query',
    prompt: 'Export `joinUrl(baseUrl, path, query = {})`. Put exactly one `/` between base and path (the base may end with one `/`, the path may start with one). Skip query entries whose value is `null` or `undefined`, repeat the key for array values, and encode with `URLSearchParams`. Add `?` only when there is at least one parameter.',
    fn: 'joinUrl',
    cases: [
      ['https://api.example.com', '/users', {}],
      ['https://api.example.com/v2/', 'charges', { limit: 10, starting_after: null }],
      ['https://api.example.com/v2/', '/search', { q: 'red shoes & socks', tag: ['a', 'b'], page: null }],
      ['https://api.example.com/', 'users/42', { active: false }],
    ].map((args) => ({ args, expect: joinUrlRef(...args) })),
    starter: S('joinUrl(baseUrl, path, query = {})'),
    solution: code`
      export function joinUrl(baseUrl, path, query = {}) {
        const base = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
        const rest = path.startsWith('/') ? path.slice(1) : path;
        const params = new URLSearchParams();
        for (const [key, value] of Object.entries(query)) {
          if (value === undefined || value === null) continue;
          if (Array.isArray(value)) for (const v of value) params.append(key, String(v));
          else params.append(key, String(value));
        }
        const qs = params.toString();
        return qs ? base + '/' + rest + '?' + qs : base + '/' + rest;
      }
    `,
    hints: ['Trim one slash from each side, then add exactly one back.', '`URLSearchParams` escapes `&` and spaces for you; `append` lets a key repeat.'],
    explanation: 'Normalizing the slash avoids both `//users` and `v2users`, which are classic bugs when base URLs come from config. Skipping `null` lets callers pass optional filters without building the query by hand, and `false` is still sent because it is a real value.',
    skills: ['http-semantics'],
  }),
  fnEx({
    slug: 'build-request',
    title: 'Build a request object',
    prompt: "Export `buildRequest(method, url, body, extraHeaders = {})` returning `{ method, url, headers }` plus `body` when one is given. Uppercase the method. Headers always include `accept: 'application/json'`; when `body` is not `undefined`, add `content-type: 'application/json'` and set `body` to `JSON.stringify(body)`. Then copy `extraHeaders` with **lowercased** names, overriding the defaults. Omit the `body` key entirely when there is no body.",
    fn: 'buildRequest',
    cases: [
      { args: ['get', 'https://api.test/users'], expect: { method: 'GET', url: 'https://api.test/users', headers: { accept: 'application/json' } } },
      { args: ['POST', 'https://api.test/charges', { amount: 500 }, { 'Idempotency-Key': 'k1' }], expect: { method: 'POST', url: 'https://api.test/charges', headers: { accept: 'application/json', 'content-type': 'application/json', 'idempotency-key': 'k1' }, body: '{"amount":500}' } },
      { args: ['patch', 'https://api.test/users/1', { name: 'Ana' }, { Accept: 'application/vnd.test+json' }], expect: { method: 'PATCH', url: 'https://api.test/users/1', headers: { accept: 'application/vnd.test+json', 'content-type': 'application/json' }, body: '{"name":"Ana"}' } },
    ],
    starter: S('buildRequest(method, url, body, extraHeaders = {})'),
    solution: code`
      export function buildRequest(method, url, body, extraHeaders = {}) {
        const headers = { accept: 'application/json' };
        if (body !== undefined) headers['content-type'] = 'application/json';
        for (const [name, value] of Object.entries(extraHeaders)) headers[name.toLowerCase()] = value;
        const request = { method: method.toUpperCase(), url, headers };
        if (body !== undefined) request.body = JSON.stringify(body);
        return request;
      }
    `,
    hints: ['Set defaults first, then let the extra headers overwrite them.', 'HTTP header names are case-insensitive, so normalize them to lowercase.'],
    explanation: 'One function owns the request shape, so every call sends consistent headers. Lowercasing names means `Accept` and `accept` cannot both end up in the object with different values.',
    skills: ['http-semantics'],
  }),
  fnEx({
    slug: 'merge-headers',
    title: 'Merge header layers',
    prompt: 'Clients combine headers from several layers: client defaults, per-request options, and auth. Export `mergeHeaders(...sources)`. Process the sources left to right. Lowercase every name, let later values win, and treat a value of `null` as "remove this header".',
    fn: 'mergeHeaders',
    cases: [
      { args: [{ Accept: 'application/json' }, { 'X-Trace': 'abc' }], expect: { accept: 'application/json', 'x-trace': 'abc' } },
      { args: [{ 'User-Agent': 'app/1.0', accept: 'text/plain' }, { Accept: 'application/json' }], expect: { 'user-agent': 'app/1.0', accept: 'application/json' } },
      { args: [{ authorization: 'Bearer x', accept: 'application/json' }, { Authorization: null }], expect: { accept: 'application/json' } },
      { args: [], expect: {} },
    ],
    starter: S('mergeHeaders(...sources)'),
    solution: code`
      export function mergeHeaders(...sources) {
        const out = {};
        for (const source of sources) {
          for (const [name, value] of Object.entries(source)) {
            const key = name.toLowerCase();
            if (value === null) delete out[key];
            else out[key] = value;
          }
        }
        return out;
      }
    `,
    hints: ['Normalize the name before you look it up or delete it.', "Loop over each source's entries with `const key = name.toLowerCase()`: if the value is `null`, `delete out[key]`; otherwise `out[key] = value`."],
    explanation: 'Layered headers are how real clients stay configurable: defaults, then call options, then auth. A `null` removal lets a single call opt out of a default, such as dropping auth for a public endpoint.',
    skills: ['data-transformation'],
  }),
  codeEx({
    slug: 'parse-body',
    title: 'Parse a response body defensively',
    prompt: "Export `parseBody(response)`. Return `null` when `response.status` is 204 or the body is `''`. Otherwise read `response.headers['content-type']` (it may be missing or include `; charset=utf-8`). If it contains `application/json` or the media type ends with `+json`, return `JSON.parse(body)`, throwing an Error whose message starts with `'invalid JSON'` if parsing fails. Any other type throws `new Error('unexpected content-type: ' + type)`, with `type` being `''` when the header is missing.",
    starter: S('parseBody(response)'),
    solution: code`
      export function parseBody(response) {
        if (response.status === 204 || response.body === '') return null;
        const type = response.headers['content-type'] ?? '';
        const media = type.split(';')[0].trim().toLowerCase();
        if (media !== 'application/json' && !media.endsWith('+json')) throw new Error('unexpected content-type: ' + type);
        try {
          return JSON.parse(response.body);
        } catch (err) {
          throw new Error('invalid JSON: ' + err.message);
        }
      }
    `,
    tests: [
      t('parses JSON bodies', `${has('parseBody')}
        assert.deepStrictEqual(mod.parseBody({ status: 200, headers: { 'content-type': 'application/json' }, body: '{"id":1}' }), { id: 1 });
        assert.deepStrictEqual(mod.parseBody({ status: 200, headers: { 'content-type': 'application/json; charset=utf-8' }, body: '[1,2]' }), [1, 2]);
        assert.deepStrictEqual(mod.parseBody({ status: 422, headers: { 'content-type': 'application/problem+json' }, body: '{"title":"bad"}' }), { title: 'bad' });`),
      t('empty bodies are null', `${has('parseBody')}
        assert.equal(mod.parseBody({ status: 204, headers: {}, body: '' }), null);
        assert.equal(mod.parseBody({ status: 200, headers: { 'content-type': 'application/json' }, body: '' }), null);`),
      t('rejects HTML and broken JSON', `${has('parseBody')}
        assert.throws(() => mod.parseBody({ status: 502, headers: { 'content-type': 'text/html' }, body: '<h1>Bad gateway</h1>' }), /unexpected content-type: text\\/html/);
        assert.throws(() => mod.parseBody({ status: 200, headers: {}, body: 'hello' }), /^Error: unexpected content-type: $/);
        assert.throws(() => mod.parseBody({ status: 200, headers: { 'content-type': 'application/json' }, body: '{"id":' }), /^Error: invalid JSON/);`),
    ],
    hints: ['Strip any `; charset=...` parameter before comparing the media type.', 'Wrap `JSON.parse` in try/catch so the error says what went wrong.'],
    explanation: 'A gateway in front of the provider can answer with an HTML error page, and a 204 has no body at all. Checking the content type first turns a confusing `Unexpected token <` into a clear message, and `+json` covers vendor types like `application/problem+json`.',
    skills: ['error-handling', 'http-semantics'],
  }),
  codeEx({
    slug: 'client-get',
    title: 'A client with one method',
    prompt: "Export `createClient({ baseUrl, transport })` returning `{ get(path) }`. `get` sends `{ method: 'GET', url: baseUrl + path, headers: { accept: 'application/json' } }` through the transport and awaits it. For a 2xx status, return the parsed JSON body (or `null` when the body is empty). Otherwise throw an Error with message `'GET ' + path + ' failed with ' + status` and a `status` property.",
    starter: S('createClient({ baseUrl, transport })'),
    solution: code`
      export function createClient({ baseUrl, transport }) {
        return {
          async get(path) {
            const res = await transport({ method: 'GET', url: baseUrl + path, headers: { accept: 'application/json' } });
            if (res.status < 200 || res.status > 299) {
              const err = new Error('GET ' + path + ' failed with ' + res.status);
              err.status = res.status;
              throw err;
            }
            return res.body ? JSON.parse(res.body) : null;
          },
        };
      }
    `,
    tests: [
      t('sends the request and parses the body', `${has('createClient')}${FAKE}
        const tr = fakeTransport([res(200, { id: 'cus_1' })]);
        const client = mod.createClient({ baseUrl: 'https://api.test', transport: tr });
        assert.deepStrictEqual(await client.get('/customers/cus_1'), { id: 'cus_1' });
        assert.deepStrictEqual(tr.calls, [{ method: 'GET', url: 'https://api.test/customers/cus_1', headers: { accept: 'application/json' } }]);`),
      t('empty 2xx body is null', `${has('createClient')}${FAKE}
        const client = mod.createClient({ baseUrl: 'https://api.test', transport: fakeTransport([{ status: 204, headers: {}, body: '' }]) });
        assert.equal(await client.get('/ping'), null);`),
      t('non-2xx throws with status', `${has('createClient')}${FAKE}
        const client = mod.createClient({ baseUrl: 'https://api.test', transport: fakeTransport([res(404, { error: 'nope' }), res(500, {})]) });
        await assert.rejects(client.get('/x'), (err) => err.status === 404 && err.message === 'GET /x failed with 404');
        await assert.rejects(client.get('/y'), (err) => err.status === 500);`),
    ],
    hints: ['`await` the transport before reading `status`.', 'Attach the status to the Error object so callers can branch on it.'],
    explanation: 'This is the whole client pattern in miniature: build a request, send it through an injected transport, then translate the response into either data or an exception. Every later exercise adds to this skeleton.',
    skills: ['async-control-flow', 'error-handling'],
  }),
  parsonsEx({
    slug: 'parsons-request-method',
    title: 'The shared request method',
    prompt: 'Arrange the lines into the private `request(method, path, body)` that every client method calls. It sends JSON when there is a body, throws on non-2xx, and parses the reply.',
    lines: [
      'async function request(method, path, body) {',
      "  const headers = { accept: 'application/json' };",
      "  if (body !== undefined) headers['content-type'] = 'application/json';",
      '  const res = await transport({ method, url: baseUrl + path, headers, body: body === undefined ? undefined : JSON.stringify(body) });',
      '  if (res.status < 200 || res.status > 299) throw new HttpError(res);',
      '  return res.body ? JSON.parse(res.body) : null;',
      '}',
    ],
    distractors: ['  const res = transport({ method, url: baseUrl + path, headers, body });'],
    hints: ['The headers object must exist before you add to it.', 'One of the transport lines forgets two things.'],
    explanation: 'Headers are built first, the request is sent and awaited, the status is checked, and only then is the body parsed. The distractor neither awaits the Promise nor serializes the body, so `res.status` would be undefined and an object would be sent as `[object Object]`.',
    skills: ['async-control-flow'],
  }),
  spotEx({
    slug: 'spot-missing-await',
    title: 'Every call fails',
    prompt: '`getUser(7)` always throws `Error: HTTP undefined`, even though the fake transport returns status 200. Click the buggy line.',
    code: code`
      async function getUser(id) {
        const res = transport({ method: 'GET', url: base + '/users/' + id, headers: {} });
        if (res.status !== 200) throw new Error('HTTP ' + res.status);
        return JSON.parse(res.body);
      }`,
    bugLines: [2],
    hints: ['What type of value does an async transport return?'],
    explanation: 'Line 2 stores a Promise in `res` because the call is not awaited. A Promise has no `status` property, so line 3 sees `undefined` and throws. The symptom shows up on line 3, but the cause is the missing `await` on line 2.',
    skills: ['async-control-flow', 'debugging'],
  }),
  outputEx({
    slug: 'output-fake-calls',
    title: 'What the fake recorded',
    code: code`
      const calls = [];
      const transport = async (req) => {
        calls.push(req.method + ' ' + req.url);
        return { status: 200, headers: {}, body: '{"id":7}' };
      };
      async function main() {
        const a = await transport({ method: 'GET', url: '/users/7' });
        console.log(JSON.parse(a.body).id);
        await transport({ method: 'DELETE', url: '/users/7' });
        console.log(calls);
      }
      main();
      console.log('started');`,
    hints: ['`main()` runs synchronously until its first `await`.'],
    explanation: '`main()` calls the transport, which records `GET /users/7` immediately, then pauses at `await`. Control returns to the top level, which prints `started`. The rest of `main` resumes afterward, printing `7` and then both recorded calls in order.',
  }),
  codeEx({
    slug: 'route-transport',
    title: 'A routing fake transport',
    format: 'test-writing',
    prompt: "Scripted fakes answer in order. A **routing** fake answers by request instead, which is handy when call order does not matter. Export `createRouteTransport(routes)`. `routes` maps keys like `'GET /users/1'` to `{ status, body }` where `body` is a plain value. Return an async transport that matches on the method and the URL's **pathname** (ignore the host and query), and answers `{ status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }`. Unmatched requests get status 404 with body `{ error: 'no route for <METHOD> <pathname>' }`. Expose `transport.calls`, an array of `'<METHOD> <pathname>'` strings.",
    starter: S('createRouteTransport(routes)'),
    solution: code`
      export function createRouteTransport(routes) {
        const calls = [];
        const transport = async (req) => {
          const key = req.method + ' ' + new URL(req.url).pathname;
          calls.push(key);
          const route = routes[key];
          const status = route ? route.status : 404;
          const body = route ? route.body : { error: 'no route for ' + key };
          return { status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
        };
        transport.calls = calls;
        return transport;
      }
    `,
    tests: [
      t('matches by method and pathname', `${has('createRouteTransport')}
        const tr = mod.createRouteTransport({ 'GET /users/1': { status: 200, body: { id: 1 } }, 'DELETE /users/1': { status: 204, body: null } });
        const a = await tr({ method: 'GET', url: 'https://api.test/users/1?expand=org', headers: {} });
        assert.deepStrictEqual(a, { status: 200, headers: { 'content-type': 'application/json' }, body: '{"id":1}' });
        const b = await tr({ method: 'DELETE', url: 'https://api.test/users/1', headers: {} });
        assert.equal(b.status, 204);
        assert.deepStrictEqual(tr.calls, ['GET /users/1', 'DELETE /users/1']);`),
      t('unmatched requests are 404', `${has('createRouteTransport')}
        const tr = mod.createRouteTransport({ 'GET /users/1': { status: 200, body: {} } });
        const r = await tr({ method: 'POST', url: 'https://api.test/users/1', headers: {} });
        assert.equal(r.status, 404);
        assert.deepStrictEqual(JSON.parse(r.body), { error: 'no route for POST /users/1' });
        assert.deepStrictEqual(tr.calls, ['POST /users/1']);`),
      { name: "misses are recorded and named by method and pathname", code: "assert.equal(typeof mod.createRouteTransport, 'function', 'export a function named createRouteTransport');\nconst tr = mod.createRouteTransport({ 'POST /items': { status: 201, body: { ok: true } } });\nconst miss = await tr({ method: 'GET', url: 'https://x.test/items?page=2', headers: {} });\nassert.equal(miss.status, 404);\nassert.deepStrictEqual(JSON.parse(miss.body), { error: 'no route for GET /items' });\nconst hit = await tr({ method: 'POST', url: 'http://other.host/items', headers: {} });\nassert.equal(hit.status, 201);\nassert.deepStrictEqual(JSON.parse(hit.body), { ok: true });\nassert.deepStrictEqual(tr.calls, ['GET /items', 'POST /items']);" },
    ],
    hints: ['`new URL(req.url).pathname` drops the host and query string.', 'Functions are objects, so you can attach `calls` to the transport itself.'],
    explanation: 'A fake that explains *why* it did not match (`no route for POST /users/1`) saves debugging time when a test fails. Recording calls lets a test assert that a cached client did **not** make a second request.',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'api-client',
    title: 'Challenge: a complete JSON client',
    difficulty: 3,
    prompt:
      'Export `createApiClient({ baseUrl, transport, defaultHeaders = {}, userAgent })` and a class `ApiError extends Error`.\n\n' +
      'The client has `get(path, query)`, `post(path, body, headers)`, `patch(path, body, headers)`, and `delete(path)`.\n\n' +
      "- **URL**: exactly one `/` between `baseUrl` and `path`; `query` entries that are `null`/`undefined` are skipped (use `URLSearchParams`).\n" +
      "- **Headers**, later layers win, all names lowercased: `accept: 'application/json'`, then `user-agent` (only if `userAgent` is given), then `defaultHeaders`, then per-call `headers`. Add `content-type: 'application/json'` and a JSON `body` only when a body is passed. Requests without a body have no `body` key.\n" +
      "- **Response**: 2xx returns the parsed JSON, or `null` for an empty body. Otherwise throw `new ApiError(...)` with properties `status`, `method`, `path`, and `body` (parsed JSON when possible, else the raw text), and message `METHOD path -> status`, e.g. `POST /charges -> 402`.",
    starter: 'export class ApiError extends Error {\n  // your code here\n}\n\n' + S('createApiClient({ baseUrl, transport, defaultHeaders = {}, userAgent })'),
    solution: code`
      export class ApiError extends Error {
        constructor({ status, method, path, body }) {
          super(method + ' ' + path + ' -> ' + status);
          this.name = 'ApiError';
          this.status = status;
          this.method = method;
          this.path = path;
          this.body = body;
        }
      }

      const lower = (h) => Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), v]));

      export function createApiClient({ baseUrl, transport, defaultHeaders = {}, userAgent }) {
        const base = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
        async function request(method, path, { query = {}, body, headers = {} } = {}) {
          const params = new URLSearchParams();
          for (const [k, v] of Object.entries(query)) if (v !== null && v !== undefined) params.append(k, String(v));
          const qs = params.toString();
          const url = base + '/' + (path.startsWith('/') ? path.slice(1) : path) + (qs ? '?' + qs : '');
          const merged = { accept: 'application/json' };
          if (userAgent) merged['user-agent'] = userAgent;
          Object.assign(merged, lower(defaultHeaders), lower(headers));
          const req = { method, url, headers: merged };
          if (body !== undefined) {
            merged['content-type'] = 'application/json';
            req.body = JSON.stringify(body);
          }
          const res = await transport(req);
          let parsed = res.body;
          try { parsed = res.body ? JSON.parse(res.body) : null; } catch { parsed = res.body; }
          if (res.status < 200 || res.status > 299) throw new ApiError({ status: res.status, method, path, body: parsed });
          return parsed;
        }
        return {
          get: (path, query) => request('GET', path, { query }),
          post: (path, body, headers) => request('POST', path, { body, headers }),
          patch: (path, body, headers) => request('PATCH', path, { body, headers }),
          delete: (path) => request('DELETE', path),
        };
      }
    `,
    tests: [
      t('GET with query and header layers', `${has('createApiClient')}${FAKE}
        const tr = fakeTransport([res(200, { data: [] })]);
        const c = mod.createApiClient({ baseUrl: 'https://api.test/v1/', transport: tr, userAgent: 'shop/2.0', defaultHeaders: { 'X-Tenant': 'acme', Accept: 'application/vnd.test+json' } });
        assert.deepStrictEqual(await c.get('/orders', { limit: 2, after: null }), { data: [] });
        assert.deepStrictEqual(tr.calls[0], { method: 'GET', url: 'https://api.test/v1/orders?limit=2', headers: { accept: 'application/vnd.test+json', 'user-agent': 'shop/2.0', 'x-tenant': 'acme' } });`),
      t('POST and PATCH send JSON; per-call headers win', `${has('createApiClient')}${FAKE}
        const tr = fakeTransport([res(201, { id: 'ch_1' }), res(200, { id: 'ch_1', note: 'x' })]);
        const c = mod.createApiClient({ baseUrl: 'https://api.test', transport: tr, defaultHeaders: { 'x-tenant': 'acme' } });
        assert.deepStrictEqual(await c.post('charges', { amount: 500 }, { 'Idempotency-Key': 'k1', 'X-Tenant': 'beta' }), { id: 'ch_1' });
        assert.deepStrictEqual(tr.calls[0], { method: 'POST', url: 'https://api.test/charges', headers: { accept: 'application/json', 'x-tenant': 'beta', 'idempotency-key': 'k1', 'content-type': 'application/json' }, body: '{"amount":500}' });
        await c.patch('/charges/ch_1', { note: 'x' });
        assert.equal(tr.calls[1].method, 'PATCH');
        assert.equal(tr.calls[1].body, '{"note":"x"}');
        assert.equal('user-agent' in tr.calls[0].headers, false, 'no user-agent unless configured');`),
      t('DELETE with 204 returns null and sends no body', `${has('createApiClient')}${FAKE}
        const tr = fakeTransport([{ status: 204, headers: {}, body: '' }]);
        const c = mod.createApiClient({ baseUrl: 'https://api.test', transport: tr });
        assert.equal(await c.delete('/charges/ch_1'), null);
        assert.equal('body' in tr.calls[0], false);`),
      t('errors carry status, method, path, and body', `${has('createApiClient')}${has('ApiError')}${FAKE}
        const tr = fakeTransport([res(402, { error: { code: 'card_declined' } }), { status: 502, headers: { 'content-type': 'text/html' }, body: '<h1>Bad gateway</h1>' }]);
        const c = mod.createApiClient({ baseUrl: 'https://api.test', transport: tr });
        await assert.rejects(c.post('/charges', { amount: 1 }), (err) => err instanceof mod.ApiError && err instanceof Error && err.status === 402 && err.method === 'POST' && err.path === '/charges' && err.body.error.code === 'card_declined' && err.message === 'POST /charges -> 402');
        await assert.rejects(c.get('/x'), (err) => err.status === 502 && err.body === '<h1>Bad gateway</h1>');`),
    ],
    hints: ['Write one private `request(method, path, options)` and make the four methods one-liners.', 'Merge headers in layers with `Object.assign`, lowercasing each layer first.', 'Parse the body in a try/catch before deciding success or failure, so error bodies are available too.'],
    explanation: 'All four methods share a single request path, so URL building, header layering, and error translation exist in one place. A typed `ApiError` with the parsed body lets callers react to provider error codes like `card_declined`, while the raw text fallback keeps gateway HTML pages debuggable.',
    skills: ['http-semantics', 'error-handling'],
  }),
  codeEx({
    slug: 'send-result',
    title: 'Result objects instead of exceptions',
    reviewOf: `api-integrations/${M}/transport-seam/api-client`,
    prompt:
      'Some teams prefer clients that never throw. Export `async send(transport, request)` that returns one of:\n\n' +
      "- `{ ok: true, status, data }` for 2xx, where `data` is the parsed JSON body or `null` if empty.\n" +
      "- `{ ok: false, kind: 'network', message }` when the transport itself throws (use the error's message).\n" +
      "- `{ ok: false, kind: 'http', status, code, message }` for other statuses. If the body is JSON shaped like `{ error: { code, message } }`, use those; otherwise `code` is `null` and `message` is `'HTTP ' + status`.",
    starter: S('send(transport, request)').replace('export function', 'export async function'),
    solution: code`
      export async function send(transport, request) {
        let res;
        try {
          res = await transport(request);
        } catch (err) {
          return { ok: false, kind: 'network', message: err.message };
        }
        let data = null;
        try { data = res.body ? JSON.parse(res.body) : null; } catch { data = null; }
        if (res.status >= 200 && res.status <= 299) return { ok: true, status: res.status, data };
        const e = data && typeof data.error === 'object' && data.error !== null ? data.error : null;
        return { ok: false, kind: 'http', status: res.status, code: e?.code ?? null, message: e?.message ?? 'HTTP ' + res.status };
      }
    `,
    tests: [
      t('success', `${has('send')}${FAKE}
        assert.deepStrictEqual(await mod.send(fakeTransport([res(200, { id: 1 })]), { method: 'GET', url: 'u', headers: {} }), { ok: true, status: 200, data: { id: 1 } });
        assert.deepStrictEqual(await mod.send(fakeTransport([{ status: 204, headers: {}, body: '' }]), {}), { ok: true, status: 204, data: null });`),
      t('network failures', `${has('send')}${FAKE}
        assert.deepStrictEqual(await mod.send(fakeTransport([new Error('ECONNREFUSED')]), {}), { ok: false, kind: 'network', message: 'ECONNREFUSED' });`),
      t('http failures with and without provider details', `${has('send')}${FAKE}
        assert.deepStrictEqual(await mod.send(fakeTransport([res(402, { error: { code: 'card_declined', message: 'Your card was declined.' } })]), {}), { ok: false, kind: 'http', status: 402, code: 'card_declined', message: 'Your card was declined.' });
        assert.deepStrictEqual(await mod.send(fakeTransport([{ status: 503, headers: { 'content-type': 'text/html' }, body: '<p>down</p>' }]), {}), { ok: false, kind: 'http', status: 503, code: null, message: 'HTTP 503' });
        assert.deepStrictEqual(await mod.send(fakeTransport([res(400, { error: 'bad' })]), {}), { ok: false, kind: 'http', status: 400, code: null, message: 'HTTP 400' });`),
    ],
    hints: ['Only the transport call goes in the first try/catch.', 'Check that `error` is a non-null object before reading `code` from it.'],
    explanation: 'A result object makes every failure mode visible in the return type, so callers cannot forget to handle one. Separating `network` from `http` matters: a refused connection never reached the provider, while a 402 is a real answer about the request.',
    skills: ['error-handling'],
  }),
]);

// ---------- Lesson 2: auth headers, API keys, and tokens ----------

const authHeaders = lesson('auth-headers', 'Auth headers, API keys and tokens', `
## How providers know it is you

Almost every third-party API authenticates your server with a secret. The common shapes:

| scheme | header |
|---|---|
| API key in a custom header | \`x-api-key: k_live_123\` |
| Bearer token | \`authorization: Bearer eyJhbGci...\` |
| HTTP Basic | \`authorization: Basic base64(user:password)\` |
| OAuth client credentials | a Bearer token you first fetch from a token endpoint, then cache until it expires |

Some providers also accept a key as a **query parameter** (\`?api_key=...\`). Avoid it when you have a choice: URLs end up in access logs, proxy logs, error trackers, and browser history. If you must use one, **redact** it before logging.

## Short-lived tokens

With client credentials you POST your client id and secret to a token endpoint and receive \`{ access_token, expires_in }\`. Fetching a new token per request is slow and may hit the provider's limits, so cache it. Refresh a little **before** it expires (a "skew" of 30 to 60 seconds), because clocks differ and a request that leaves at 59.9 seconds may arrive after expiry.

### Worked example: a cached token provider

\`\`\`js
function createTokenProvider({ fetchToken, clock, skewMs = 60000 }) {
  let cached = null;
  return async function getToken() {
    if (cached && clock.now() < cached.expiresAt - skewMs) return cached.token;
    const r = await fetchToken();                       // { accessToken, expiresIn } in seconds
    cached = { token: r.accessToken, expiresAt: clock.now() + r.expiresIn * 1000 };
    return cached.token;
  };
}
\`\`\`

The clock is injected (a fake in tests), \`expiresIn\` is converted from **seconds** to milliseconds, and the skew is **subtracted** so the token is replaced early, never late.

### Common mistakes

- Logging full request URLs or headers that contain secrets.
- Mixing up seconds and milliseconds in \`expires_in\`.
- Adding the skew instead of subtracting it.
- Several concurrent requests all fetching a new token at the same moment (a stampede). One shared in-flight fetch fixes it.
- Mutating the caller's request object to add the auth header.
`, [
  quiz({
    slug: 'quiz-key-in-query',
    prompt: 'A provider accepts the API key either as `?api_key=...` or as an `x-api-key` header. Why prefer the header?',
    options: [
      'URLs are written to access logs, proxies, and error trackers, so a key in the query leaks easily',
      'Headers are encrypted by HTTPS but query strings are sent in plain text, so anyone on the network can read the key',
      'Query strings cannot contain more than 32 characters',
      'Providers rate-limit query-string keys more aggressively',
    ],
    answer: 0,
    hints: ['HTTPS protects both in transit. Think about where URLs are stored afterward.'],
    explanation: 'TLS encrypts the whole request, query included, so transit is not the issue. The problem is everything that records URLs later: server logs, monitoring tools, and stack traces. Headers are rarely logged by default.',
  }),
  flashcard({
    slug: 'card-bearer-basic',
    front: 'How do you build the `authorization` header for Bearer and for Basic auth?',
    back: 'Bearer: `"Bearer " + token`. Basic: `"Basic " + base64(username + ":" + password)`, for example `Buffer.from("u:p").toString("base64")`.',
    explanation: 'Basic is encoding, not encryption, so it is only safe over HTTPS. Some providers use Basic with the API key as the username and an empty password.',
  }),
  stepsEx({
    slug: 'worked-basic-header',
    title: 'Building a Basic auth header',
    prompt: 'A provider documents: "Authenticate with HTTP Basic, using your secret key as the username and no password." Your key is `sk_test_abc`. Build the header.',
    steps: [
      { text: 'Basic auth joins the username and password with a colon before encoding.',
        question: 'What string gets encoded?', options: ['`sk_test_abc:`', '`sk_test_abc`', '`:sk_test_abc`'], answer: 0 },
      { text: 'The password is empty, so the string is `sk_test_abc:` with a trailing colon. Leaving out the colon is a common reason for a 401.',
        question: 'Which call encodes it?', options: ['`Buffer.from("sk_test_abc:").toString("base64")`', '`encodeURIComponent("sk_test_abc:")`', '`JSON.stringify("sk_test_abc:")`'], answer: 0 },
      { text: 'Base64 gives `c2tfdGVzdF9hYmM6`.',
        question: 'What is the final header value?', options: ['`Basic c2tfdGVzdF9hYmM6`', '`Bearer c2tfdGVzdF9hYmM6`', '`c2tfdGVzdF9hYmM6`'], answer: 0 },
      { text: 'The header is `authorization: Basic c2tfdGVzdF9hYmM6`. Anyone who sees it can decode the key, so never log it. Redact the header to `Basic ***` in logs.' },
    ],
    hints: ['Basic always encodes `username:password`, even when the password is empty.'],
    explanation: 'The colon separates the two parts, and base64 makes the pair safe to put in a header. Base64 is reversible, so a Basic header is as sensitive as the key itself.',
  }),
  fnEx({
    slug: 'auth-headers',
    title: 'Headers for each auth scheme',
    prompt: "Export `authHeaders(auth)`. Return `{ authorization: 'Bearer ' + token }` for `{ type: 'bearer', token }`; `{ authorization: 'Basic ' + base64(username + ':' + password) }` for `{ type: 'basic', username, password }`; `{ [header lowercased]: key }` for `{ type: 'apiKey', header, key }`; and `{}` for `null` or `{ type: 'none' }`.",
    fn: 'authHeaders',
    cases: [
      { args: [{ type: 'bearer', token: 'tok_1' }], expect: { authorization: 'Bearer tok_1' } },
      { args: [{ type: 'basic', username: 'sk_test_abc', password: '' }], expect: { authorization: 'Basic ' + Buffer.from('sk_test_abc:').toString('base64') } },
      { args: [{ type: 'basic', username: 'ana', password: 'p:w' }], expect: { authorization: 'Basic ' + Buffer.from('ana:p:w').toString('base64') } },
      { args: [{ type: 'apiKey', header: 'X-API-Key', key: 'k_live_9' }], expect: { 'x-api-key': 'k_live_9' } },
      { args: [null], expect: {} },
      { args: [{ type: 'none' }], expect: {} },
    ],
    starter: S('authHeaders(auth)'),
    solution: code`
      export function authHeaders(auth) {
        if (!auth || auth.type === 'none') return {};
        if (auth.type === 'bearer') return { authorization: 'Bearer ' + auth.token };
        if (auth.type === 'basic') {
          const encoded = Buffer.from(auth.username + ':' + auth.password).toString('base64');
          return { authorization: 'Basic ' + encoded };
        }
        if (auth.type === 'apiKey') return { [auth.header.toLowerCase()]: auth.key };
        return {};
      }
    `,
    hints: ['A `switch` on `auth.type` or a chain of `if`s both work.', 'Keep the trailing colon when the password is empty.'],
    explanation: 'Centralizing auth means switching a provider from API keys to OAuth touches one function. Note that a colon inside the password is fine: only the first colon separates username from password.',
    skills: ['tokens'],
  }),
  fnEx({
    slug: 'redact-url',
    title: 'Redact secrets from a URL',
    prompt: "Export `redactUrl(url, names)`. For each query parameter name in `names` that is present, replace its value with `'REDACTED'` using `URL` and `searchParams.set`. Leave other parameters alone and return `url.href`.",
    fn: 'redactUrl',
    cases: [
      ['https://api.test/v1/geo?q=Paris&api_key=abc123', ['api_key']],
      ['https://api.test/v1/geo?q=Paris', ['api_key', 'token']],
      ['https://api.test/feed?token=t1&page=2&sig=zz', ['token', 'sig']],
    ].map((args) => ({ args, expect: redactUrlRef(...args) })),
    starter: S('redactUrl(url, names)'),
    solution: code`
      export function redactUrl(url, names) {
        const u = new URL(url);
        for (const name of names) {
          if (u.searchParams.has(name)) u.searchParams.set(name, 'REDACTED');
        }
        return u.href;
      }
    `,
    hints: ['Only set a parameter that already exists, or you will add new ones.', "`const u = new URL(url)`; for each name, `if (u.searchParams.has(name)) u.searchParams.set(name, 'REDACTED')`; then return `u.href`."],
    explanation: 'Redaction belongs in the one place that logs requests, so no caller can forget it. Checking `has` first keeps the URL unchanged when there is nothing to hide.',
    skills: ['tokens'],
  }),
  fnEx({
    slug: 'redact-headers',
    title: 'Redact secrets from headers',
    prompt: "Export `redactHeaders(headers)` returning a new object with lowercased names. For `authorization`, keep the scheme and hide the rest: `'Bearer abc'` becomes `'Bearer ***'`; a value with no space becomes `'***'`. Replace the values of `x-api-key`, `cookie`, and `set-cookie` with `'***'`. Copy everything else unchanged.",
    fn: 'redactHeaders',
    cases: [
      { args: [{ Authorization: 'Bearer eyJabc', Accept: 'application/json' }], expect: { authorization: 'Bearer ***', accept: 'application/json' } },
      { args: [{ authorization: 'opaque-token', 'X-Api-Key': 'k_live_1' }], expect: { authorization: '***', 'x-api-key': '***' } },
      { args: [{ Cookie: 'sid=1', 'content-type': 'application/json' }], expect: { cookie: '***', 'content-type': 'application/json' } },
      { args: [{}], expect: {} },
    ],
    starter: S('redactHeaders(headers)'),
    solution: code`
      const SECRET = ['x-api-key', 'cookie', 'set-cookie'];

      export function redactHeaders(headers) {
        const out = {};
        for (const [name, value] of Object.entries(headers)) {
          const key = name.toLowerCase();
          if (key === 'authorization') {
            const space = value.indexOf(' ');
            out[key] = space === -1 ? '***' : value.slice(0, space) + ' ***';
          } else if (SECRET.includes(key)) {
            out[key] = '***';
          } else {
            out[key] = value;
          }
        }
        return out;
      }
    `,
    hints: ['Lowercase the name before comparing it.', 'The scheme is everything before the first space.'],
    explanation: 'Keeping the scheme (`Bearer`, `Basic`) in logs is useful when debugging a 401, while the secret part stays hidden. Returning a new object means the real request still carries the real header.',
    skills: ['tokens', 'observability'],
  }),
  matchEx({
    slug: 'match-auth-schemes',
    title: 'Auth schemes',
    prompt: 'Match each credential style with how it is sent.',
    pairs: [
      ['API key header', 'x-api-key: k_live_123'],
      ['Bearer token', 'authorization: Bearer <token>'],
      ['HTTP Basic', 'authorization: Basic <base64 of user:pass>'],
      ['OAuth client credentials', 'POST id and secret to a token endpoint, then send a Bearer token'],
      ['Query-string key', '?api_key=... (redact before logging)'],
    ],
    hints: ['Client credentials is a two-step process.'],
    explanation: 'Keys and Basic credentials are long-lived secrets sent on every call. Client credentials trades them for a short-lived Bearer token, which limits the damage if a single request leaks.',
  }),
  codeEx({
    slug: 'with-auth',
    title: 'Wrap a transport with auth',
    prompt: "Export `withAuth(transport, getToken)`. Return a new transport that awaits `getToken()` for **every** request and forwards a copy of the request whose headers include `authorization: 'Bearer ' + token`. Do not mutate the caller's request or headers object.",
    starter: S('withAuth(transport, getToken)'),
    solution: code`
      export function withAuth(transport, getToken) {
        return async (request) => {
          const token = await getToken();
          return transport({ ...request, headers: { ...request.headers, authorization: 'Bearer ' + token } });
        };
      }
    `,
    tests: [
      t('adds the header on each call', `${has('withAuth')}${FAKE}
        const inner = fakeTransport([res(200, {}), res(200, {})]);
        let n = 0;
        const tr = mod.withAuth(inner, async () => 'tok' + (++n));
        await tr({ method: 'GET', url: 'https://api.test/a', headers: { accept: 'application/json' } });
        await tr({ method: 'GET', url: 'https://api.test/b', headers: {} });
        assert.deepStrictEqual(inner.calls[0], { method: 'GET', url: 'https://api.test/a', headers: { accept: 'application/json', authorization: 'Bearer tok1' } });
        assert.equal(inner.calls[1].headers.authorization, 'Bearer tok2');`),
      t('returns the response and does not mutate the request', `${has('withAuth')}${FAKE}
        const inner = fakeTransport([res(201, { id: 9 })]);
        const tr = mod.withAuth(inner, async () => 't');
        const req = { method: 'POST', url: 'u', headers: { accept: 'application/json' }, body: '{}' };
        const r = await tr(req);
        assert.equal(r.status, 201);
        assert.deepStrictEqual(req.headers, { accept: 'application/json' });
        assert.equal(inner.calls[0].body, '{}');`),
      { name: "a fresh token per call; frozen requests keep their other headers", code: "assert.equal(typeof mod.withAuth, 'function', 'export a function named withAuth');\nconst seen = [];\nconst inner = async (req) => { seen.push(req); return { status: 200, headers: {}, body: '' }; };\nlet n = 0;\nconst t = mod.withAuth(inner, async () => 'tok' + (++n));\nconst req = Object.freeze({ method: 'GET', url: 'https://api.test/a', headers: Object.freeze({ accept: 'application/json' }) });\nawait t(req);\nawait t(req);\nassert.deepStrictEqual(seen.map((r) => r.headers), [{ accept: 'application/json', authorization: 'Bearer tok1' }, { accept: 'application/json', authorization: 'Bearer tok2' }]);\nassert.equal(seen[0].url, 'https://api.test/a');\nassert.equal(seen[0].method, 'GET');" },
    ],
    hints: ['Spread the request, then spread its headers into a new headers object.', "In the returned async function, `const token = await getToken()`, then return `transport({ ...req, headers: { ...req.headers, authorization: 'Bearer ' + token } })`."],
    explanation: 'A transport wrapper is middleware for outgoing calls: auth, logging, and retries can each be one layer. Copying instead of mutating matters because callers often reuse a request object when retrying.',
    skills: ['higher-order-functions', 'tokens'],
  }),
  parsonsEx({
    slug: 'parsons-token-cache',
    title: 'Cache a client-credentials token',
    prompt: 'Arrange the lines of `getToken()`. It reuses the cached token until `skewMs` before expiry, otherwise fetches a new one. `fetchToken()` resolves to `{ accessToken, expiresIn }` with `expiresIn` in seconds.',
    lines: [
      'async function getToken() {',
      '  if (cached && clock.now() < cached.expiresAt - skewMs) return cached.token;',
      '  const result = await fetchToken();',
      '  cached = { token: result.accessToken, expiresAt: clock.now() + result.expiresIn * 1000 };',
      '  return cached.token;',
      '}',
    ],
    distractors: ['  cached = { token: result.accessToken, expiresAt: clock.now() + result.expiresIn };'],
    hints: ['The clock counts milliseconds.'],
    explanation: 'The fast path returns early while the token is still comfortably valid. The distractor forgets to convert seconds to milliseconds, so a one-hour token would be treated as expiring after 3.6 seconds and refetched constantly.',
    skills: ['caching', 'tokens'],
  }),
  spotEx({
    slug: 'spot-token-skew',
    title: '401s right before expiry',
    prompt: 'Tokens last one hour. For the last half minute of every hour, calls fail with 401 `token expired`. Click the buggy line.',
    code: code`
      let cached = null;
      async function getToken(now) {
        const skewMs = 30000;
        if (cached && now < cached.expiresAt + skewMs) return cached.token;
        const t = await fetchToken();
        cached = { token: t.accessToken, expiresAt: now + t.expiresIn * 1000 };
        return cached.token;
      }`,
    bugLines: [4],
    hints: ['Should the cache stop early or late?'],
    explanation: 'Line 4 adds the skew, so the cached token is used for 30 seconds **after** it expired. Subtracting the skew (`cached.expiresAt - skewMs`) refreshes it 30 seconds early instead.',
    skills: ['debugging', 'tokens'],
  }),
  codeEx({
    slug: 'token-provider',
    title: 'A token provider with invalidate',
    prompt: 'Export `createTokenProvider({ fetchToken, clock, skewMs = 60000 })` returning `{ getToken(), invalidate() }`. `fetchToken()` resolves to `{ accessToken, expiresIn }` (seconds). `getToken()` returns the cached token while `clock.now() < expiresAt - skewMs`, otherwise fetches and caches a new one. `invalidate()` clears the cache so the next `getToken()` fetches.',
    starter: S('createTokenProvider({ fetchToken, clock, skewMs = 60000 })'),
    solution: code`
      export function createTokenProvider({ fetchToken, clock, skewMs = 60000 }) {
        let cached = null;
        return {
          async getToken() {
            if (cached && clock.now() < cached.expiresAt - skewMs) return cached.token;
            const r = await fetchToken();
            cached = { token: r.accessToken, expiresAt: clock.now() + r.expiresIn * 1000 };
            return cached.token;
          },
          invalidate() {
            cached = null;
          },
        };
      }
    `,
    tests: [
      t('caches until skew before expiry', `${has('createTokenProvider')}${CLOCK}
        const clock = makeClock(0); let n = 0;
        const p = mod.createTokenProvider({ fetchToken: async () => ({ accessToken: 't' + (++n), expiresIn: 3600 }), clock });
        assert.equal(await p.getToken(), 't1');
        clock.advance(3_539_999);
        assert.equal(await p.getToken(), 't1', 'still valid 1 ms before the skew point');
        clock.advance(1);
        assert.equal(await p.getToken(), 't2', 'refreshed at expiresAt - skew');
        assert.equal(n, 2);`),
      t('custom skew and invalidate', `${has('createTokenProvider')}${CLOCK}
        const clock = makeClock(1000); let n = 0;
        const p = mod.createTokenProvider({ fetchToken: async () => ({ accessToken: 'x' + (++n), expiresIn: 10 }), clock, skewMs: 2000 });
        assert.equal(await p.getToken(), 'x1');
        clock.advance(7999);
        assert.equal(await p.getToken(), 'x1');
        p.invalidate();
        assert.equal(await p.getToken(), 'x2');
        clock.advance(8000);
        assert.equal(await p.getToken(), 'x3');`),
      { name: "refreshes exactly at expiresAt - skewMs", code: "assert.equal(typeof mod.createTokenProvider, 'function', 'export a function named createTokenProvider');\nlet now = 0;\nlet calls = 0;\nconst p = mod.createTokenProvider({ fetchToken: async () => ({ accessToken: 't' + (++calls), expiresIn: 120 }), clock: { now: () => now } });\nassert.equal(await p.getToken(), 't1');\nnow = 59999;\nassert.equal(await p.getToken(), 't1');\nnow = 60000;\nassert.equal(await p.getToken(), 't2', 'refresh once now reaches expiresAt - skewMs');\nnow = 100000;\nassert.equal(await p.getToken(), 't2', 'the new expiry counts from the refresh time');\nassert.equal(calls, 2);" },
    ],
    hints: ['Store the absolute expiry time, not the remaining lifetime.', '`invalidate` is for when the provider rejects a token early, for example after a key rotation.'],
    explanation: 'Converting `expiresIn` into an absolute `expiresAt` once makes the freshness check a single comparison against the injected clock. `invalidate` exists because tokens can be revoked before they expire, and the only signal you get is a 401.',
    skills: ['caching', 'tokens'],
  }),
  codeEx({
    slug: 'refresh-on-401',
    title: 'Challenge: single-flight refresh on 401',
    difficulty: 3,
    prompt:
      'Export `createAuthedTransport({ transport, fetchToken })`. `fetchToken()` resolves to a token string. Return a transport that:\n\n' +
      "1. Gets the current token, calling `fetchToken` only when none is cached. **Concurrent** callers must share one in-flight fetch (one call to `fetchToken`, not one per request).\n" +
      "2. Sends a copy of the request with `authorization: 'Bearer ' + token` (do not mutate the original).\n" +
      "3. If the response is 401, drops the cached token **only if it is still the token this request used** (another request may have refreshed already), gets a token again (shared fetch), and retries **once**. A second 401 is returned as is.\n\n" +
      'If `fetchToken` rejects, the request rejects, and the next request tries again.',
    starter: S('createAuthedTransport({ transport, fetchToken })'),
    solution: code`
      export function createAuthedTransport({ transport, fetchToken }) {
        let token = null;
        let inflight = null;
        function current() {
          if (token) return Promise.resolve(token);
          if (!inflight) {
            inflight = Promise.resolve()
              .then(fetchToken)
              .then(
                (t) => { token = t; inflight = null; return t; },
                (err) => { inflight = null; throw err; },
              );
          }
          return inflight;
        }
        const sendWith = (req, tok) => transport({ ...req, headers: { ...req.headers, authorization: 'Bearer ' + tok } });
        return async (req) => {
          const used = await current();
          const first = await sendWith(req, used);
          if (first.status !== 401) return first;
          if (token === used) token = null;
          const fresh = await current();
          return sendWith(req, fresh);
        };
      }
    `,
    tests: [
      t('concurrent first calls share one fetch', `${has('createAuthedTransport')}${FAKE}
        let fetches = 0;
        const inner = fakeTransport([res(200, { n: 1 }), res(200, { n: 2 }), res(200, { n: 3 })]);
        const tr = mod.createAuthedTransport({ transport: inner, fetchToken: async () => { fetches++; await new Promise((r) => setImmediate(r)); return 'T1'; } });
        const out = await Promise.all([1, 2, 3].map((i) => tr({ method: 'GET', url: '/r' + i, headers: {} })));
        assert.equal(fetches, 1);
        assert.deepStrictEqual(out.map((r) => r.status), [200, 200, 200]);
        assert.ok(inner.calls.every((c) => c.headers.authorization === 'Bearer T1'));`),
      t('401 refreshes and retries once', `${has('createAuthedTransport')}
        const tokens = ['old', 'new']; let fetches = 0; const seen = [];
        const inner = async (req) => { seen.push(req.headers.authorization); return { status: req.headers.authorization === 'Bearer new' ? 200 : 401, headers: {}, body: '' }; };
        const tr = mod.createAuthedTransport({ transport: inner, fetchToken: async () => tokens[fetches++] });
        const req = { method: 'GET', url: '/a', headers: { accept: 'x' } };
        const r = await tr(req);
        assert.equal(r.status, 200);
        assert.deepStrictEqual(seen, ['Bearer old', 'Bearer new']);
        assert.deepStrictEqual(req.headers, { accept: 'x' }, 'request not mutated');
        await tr({ method: 'GET', url: '/b', headers: {} });
        assert.equal(fetches, 2, 'new token is cached');`),
      t('a second 401 is returned, not retried forever', `${has('createAuthedTransport')}
        let fetches = 0; let sends = 0;
        const tr = mod.createAuthedTransport({ transport: async () => { sends++; return { status: 401, headers: {}, body: '' }; }, fetchToken: async () => 'k' + (++fetches) });
        const r = await tr({ method: 'GET', url: '/a', headers: {} });
        assert.equal(r.status, 401);
        assert.equal(sends, 2);
        assert.equal(fetches, 2);`),
      t('concurrent 401s trigger a single refresh', `${has('createAuthedTransport')}
        let fetches = 0;
        const inner = async (req) => { await new Promise((r) => setImmediate(r)); return { status: req.headers.authorization === 'Bearer v1' ? 401 : 200, headers: {}, body: '' }; };
        const tr = mod.createAuthedTransport({ transport: inner, fetchToken: async () => 'v' + (++fetches) });
        const out = await Promise.all([tr({ method: 'GET', url: '/1', headers: {} }), tr({ method: 'GET', url: '/2', headers: {} })]);
        assert.deepStrictEqual(out.map((r) => r.status), [200, 200]);
        assert.equal(fetches, 2, 'one initial fetch + one refresh');`),
      t('a failed fetch is not cached', `${has('createAuthedTransport')}${FAKE}
        let n = 0;
        const tr = mod.createAuthedTransport({ transport: fakeTransport([res(200, {})]), fetchToken: async () => { n++; if (n === 1) throw new Error('token endpoint down'); return 'ok'; } });
        await assert.rejects(tr({ method: 'GET', url: '/a', headers: {} }), /token endpoint down/);
        const r = await tr({ method: 'GET', url: '/a', headers: {} });
        assert.equal(r.status, 200);`),
    ],
    hints: ['Keep two variables: the cached token and the in-flight Promise.', 'Clear the in-flight Promise in both the success and the failure handler.', 'Compare the cached token with the one this request used before dropping it.'],
    explanation: 'Sharing one in-flight Promise stops a stampede of token requests when many calls start at once or all hit a 401 together. The "only drop it if it is still mine" check stops a slow request from throwing away a token that another request just refreshed. Retrying exactly once avoids a loop when the credentials themselves are wrong.',
    skills: ['async-control-flow', 'tokens'],
  }),
  codeEx({
    slug: 'single-flight',
    title: 'Single-flight wrapper',
    reviewOf: `api-integrations/${M}/auth-headers/refresh-on-401`,
    prompt: 'Export `singleFlight(fn)`. It returns a function that calls `fn()` and returns its Promise. While that Promise is pending, further calls return **the same** Promise without calling `fn` again. Once it settles (resolve or reject), the next call starts a fresh `fn()`.',
    starter: S('singleFlight(fn)'),
    solution: code`
      export function singleFlight(fn) {
        let pending = null;
        return () => {
          if (!pending) {
            pending = Promise.resolve()
              .then(fn)
              .finally(() => { pending = null; });
          }
          return pending;
        };
      }
    `,
    tests: [
      t('shares one pending call', `${has('singleFlight')}
        let calls = 0;
        const load = mod.singleFlight(async () => { calls++; await new Promise((r) => setImmediate(r)); return 'config-' + calls; });
        const [a, b, c] = await Promise.all([load(), load(), load()]);
        assert.deepStrictEqual([a, b, c], ['config-1', 'config-1', 'config-1']);
        assert.equal(calls, 1);
        assert.equal(await load(), 'config-2', 'a new call after settling');`),
      t('rejections are shared and then cleared', `${has('singleFlight')}
        let calls = 0;
        const load = mod.singleFlight(async () => { calls++; if (calls === 1) throw new Error('boom'); return 'ok'; });
        const results = await Promise.allSettled([load(), load()]);
        assert.deepStrictEqual(results.map((r) => r.status), ['rejected', 'rejected']);
        assert.equal(calls, 1);
        assert.equal(await load(), 'ok');`),
      { name: "settled calls are not reused; wrappers are independent", code: "assert.equal(typeof mod.singleFlight, 'function', 'export a function named singleFlight');\nlet calls = 0;\nconst releases = [];\nconst fn = () => { calls++; return new Promise((r) => releases.push(r)); };\nconst tick = () => new Promise((r) => setImmediate(r));\nconst once = mod.singleFlight(fn);\nconst a = once();\nconst b = once();\nassert.equal(a, b, 'the same Promise while pending');\nawait tick();\nassert.equal(calls, 1);\nreleases[0]('x');\nassert.equal(await a, 'x');\nawait tick();\nconst c = once();\nawait tick();\nassert.equal(calls, 2, 'a settled call is not reused');\nreleases[1]('y');\nassert.equal(await c, 'y');\nconst other = mod.singleFlight(fn);\nconst d = other();\nawait tick();\nassert.equal(calls, 3, 'each wrapper has its own pending call');\nreleases[2]('z');\nassert.equal(await d, 'z');" },
    ],
    hints: ['`finally` runs after both resolve and reject.', "Keep `let pending = null`. If it is set, return it; otherwise set `pending = fn().finally(() => { pending = null; })` and return `pending`."],
    explanation: 'Single-flight is the general form of the token-refresh trick. It also protects slow config loads and cache fills. Clearing the shared Promise on rejection is what lets the system recover instead of caching a failure forever.',
    skills: ['async-control-flow'],
  }),
]);

export default module_(M, 'Designing API Clients', [transportSeam, authHeaders]);
