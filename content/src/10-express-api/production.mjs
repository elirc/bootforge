// Two "ship it" lessons for express-api (agent c05, wave 15 round 2; rv-reinforce-a gaps 2 and 3):
//   structured-logs        one JSON log line per request, a request id on the response and in error bodies,
//                          redacting tokens and personal data
//   production-middleware  body limits (413), a CORS allowlist, security headers; compression as a concept
// Both are graded over real HTTP (httpEx) and use no packages beyond Express: helmet, cors and compression do the
// same jobs in real apps, and the lesson text says so.
import { lesson, quiz, outputEx, fnEx, matchEx, writtenEx, reviewEx, spotEx, httpEx, code, retrieve } from '../_lib.mjs';
import { pureFnEx } from '../_crud.mjs';

const MIDDLEWARE_ORDER = 'express-api/middleware-and-routing/middleware-order';
const CORS_IS_NOT_AUTH = 'http-rest/client-and-browser/cors-is-not-auth';

/** "In 2–3 sentences, explain …" with a short model answer; core in its lesson. */
const explainBack = ({ slug, title, prompt, rubric, solution, explanation, skills }) =>
  writtenEx({
    slug, title, prompt, solution, explanation, skills,
    rubric: rubric.map(([id, label]) => ({ id, label })),
    difficulty: 2,
    tier: 'core',
    starter: '',
    hints: ['Name the mechanism first, then say what goes wrong without it.'],
  });

const indent = (text, pad = '  ') => text.split('\n').map((l) => (l ? pad + l : l)).join('\n');

// ================================================================ structured-logs

/** Raw-test opening: deps with a request-id counter, a clock that moves 7 ms per call and a line sink. */
const openLogs = (extra = '') => code`
  assert.equal(typeof mod.createApp, 'function', 'export a function named createApp');
  let n = 0;
  let t = 1000;
  const lines = [];
  const deps = { nextId: () => 'req-' + (++n), clock: () => (t += 7), write: (line) => lines.push(line)${extra ? ', ' + extra : ''} };
  const client = await http.listen(await mod.createApp(deps));
  // 'finish' fires when the response is handed to the OS; give it a moment before reading the lines.
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
  const parsed = () => lines.map((line, i) => {
    assert.equal(typeof line, 'string', 'deps.write takes one string per line');
    assert.ok(!line.includes('\\n'), 'line ' + (i + 1) + ' spans several lines; write one JSON object per line');
    try { return JSON.parse(line); } catch { assert.fail('line ' + (i + 1) + ' is not JSON: ' + line); }
  });
`;

const LOG_ROUTES = code`
  app.get('/todos', (req, res) => {
    res.json({ data: todos });
  });

  app.post('/todos', (req, res) => {
    const title = req.body?.title;
    if (typeof title !== 'string' || title.trim() === '') {
      return res.status(422).json({ error: { code: 'VALIDATION', message: 'title is required' } });
    }
    const todo = { id: todos.length + 1, title: title.trim() };
    todos.push(todo);
    res.status(201).json({ data: todo });
  });
`;

const ACCESS_LOG = code`
  // First middleware: one request id per request, and one JSON line once the status is final.
  app.use((req, res, next) => {
    const incoming = req.get('X-Request-Id');
    const id = incoming !== undefined && VALID_ID.test(incoming) ? incoming : deps.nextId();
    const started = deps.clock();
    req.id = id;
    res.set('X-Request-Id', id);
    res.on('finish', () => {
      deps.write(JSON.stringify({
        level: 'info', requestId: id, method: req.method, path: req.path,
        status: res.statusCode, durationMs: deps.clock() - started,
      }));
    });
    next();
  });
`;

const LOGS_SOLUTION = [
  "import express from 'express';",
  '',
  '// A client may send its own id (a gateway or a mobile app often does); reuse it only when it looks like one.',
  'const VALID_ID = /^[A-Za-z0-9._-]{8,64}$/;',
  '',
  'export function createApp(deps) {',
  '  const app = express();',
  '  const todos = [];',
  '',
  indent(ACCESS_LOG),
  '',
  '  app.use(express.json());',
  '',
  indent(LOG_ROUTES),
  '',
  '  return app;',
  '}',
].join('\n');

const HTTP_ERROR = code`
  class HttpError extends Error {
    constructor(status, code, message) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }
`;

const ERROR_ROUTES = code`
  app.get('/todos', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.toLowerCase() : '';
    res.json({ data: todos.filter((t) => t.title.toLowerCase().includes(q)) });
  });

  app.post('/todos', (req, res) => {
    const title = req.body?.title;
    if (typeof title !== 'string' || title.trim() === '') throw new HttpError(422, 'VALIDATION', 'title is required');
    const todo = { id: todos.length + 1, title: title.trim() };
    todos.push(todo);
    res.status(201).json({ data: todo });
  });

  app.post('/imports', (req, res) => {
    // A bug in a dependency: the message names a server path the client must never see.
    throw new Error('disk full at /var/data/imports');
  });
`;

/** The starter of the second exercise: a teammate logged every header to debug auth, and errors carry no id. */
const ERRORS_STARTER = [
  "import express from 'express';",
  '',
  'const VALID_ID = /^[A-Za-z0-9._-]{8,64}$/;',
  '',
  HTTP_ERROR,
  '',
  'export function createApp(deps) {',
  '  const app = express();',
  '  const todos = [];',
  '',
  indent(ACCESS_LOG.replace(
    'status: res.statusCode, durationMs: deps.clock() - started,',
    'status: res.statusCode, durationMs: deps.clock() - started,\n    headers: req.headers, // added while debugging a login problem',
  )),
  '',
  '  app.use(express.json());',
  '',
  indent(ERROR_ROUTES),
  '',
  '  app.use((err, req, res, next) => {',
  '    if (err instanceof HttpError) return res.status(err.status).json({ error: { code: err.code, message: err.message } });',
  "    res.status(500).json({ error: { code: 'INTERNAL', message: 'internal server error' } });",
  '  });',
  '',
  '  return app;',
  '}',
].join('\n');

const ERRORS_SOLUTION = [
  "import express from 'express';",
  '',
  'const VALID_ID = /^[A-Za-z0-9._-]{8,64}$/;',
  "// Query keys whose values are credentials. Tokens end up in URLs more often than anyone admits.",
  'const SECRET_KEY = /^(token|apikey|api_key|password)$/i;',
  "const redactQuery = (query) => Object.fromEntries(Object.entries(query).map(([k, v]) => [k, SECRET_KEY.test(k) ? '[REDACTED]' : v]));",
  '',
  HTTP_ERROR,
  '',
  'export function createApp(deps) {',
  '  const app = express();',
  '  const todos = [];',
  '',
  indent(ACCESS_LOG.replace(
    'status: res.statusCode, durationMs: deps.clock() - started,',
    'status: res.statusCode, durationMs: deps.clock() - started, query: redactQuery(req.query),',
  )),
  '',
  '  app.use(express.json());',
  '',
  indent(ERROR_ROUTES),
  '',
  '  app.use((err, req, res, next) => {',
  '    if (err instanceof HttpError) {',
  '      return res.status(err.status).json({ error: { code: err.code, message: err.message, requestId: req.id } });',
  '    }',
  "    // The details go to the log under the request id; the client gets the id and nothing else.",
  "    deps.write(JSON.stringify({ level: 'error', requestId: req.id, method: req.method, path: req.path, message: err.message }));",
  "    res.status(500).json({ error: { code: 'INTERNAL', message: 'internal server error', requestId: req.id } });",
  '  });',
  '',
  '  return app;',
  '}',
].join('\n');

const REDACT_OUTPUT = code`
  const SECRET = /authorization|cookie|password|token/i;
  function redact(value) {
    if (Array.isArray(value)) return value.map(redact);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, SECRET.test(k) ? '[REDACTED]' : redact(v)]));
    }
    return value;
  }
  const entry = {
    path: '/login',
    body: { email: 'ada@example.com', password: 'hunter2' },
    headers: { Authorization: 'Bearer abc', accept: 'application/json' },
    tokens: ['t1', 't2'],
  };
  console.log(JSON.stringify(redact(entry)));
`;

export const structuredLogs = lesson(
  'structured-logs',
  'Structured Logs and Request Ids',
  `
## One request, one id, one JSON line

> **Retrieve from Middleware Chains.** middleware runs in registration order, and the access log needs the **final** status, so it registers first and writes on \`res.on('finish')\` ([Middleware Chains](/lesson/express-api/middleware-and-routing/middleware-chain)). This lesson turns that log line into something you can search during an incident.

A plain line such as \`POST /orders 500 912ms\` is easy to read and hard to query. Production log tools (Loki, CloudWatch, Datadog, \`jq\` on a file) filter by **field**, so each request writes **one JSON object on one line**:

\`\`\`js
const VALID_ID = /^[A-Za-z0-9._-]{8,64}$/;

app.use((req, res, next) => {
  const incoming = req.get('X-Request-Id');
  const id = incoming !== undefined && VALID_ID.test(incoming) ? incoming : deps.nextId(); // 1
  const started = deps.clock();                                                            // 2
  req.id = id;
  res.set('X-Request-Id', id);                                                             // 3
  res.on('finish', () => {                                                                 // 4
    deps.write(JSON.stringify({ level: 'info', requestId: id, method: req.method,
      path: req.path, status: res.statusCode, durationMs: deps.clock() - started }));
  });
  next();
});
\`\`\`

1. **The id.** A gateway or a mobile client may already have sent one; reusing it lets you follow one request across services. It is client input, so it is reused only when it matches a short, safe pattern; anything else gets a fresh id.
2. **The clock** is injected (\`deps.clock\`), so tests can check \`durationMs\` exactly.
3. **The response header** lets the client, or a support ticket, quote the id.
4. **The line** is written once the status is final, as one \`JSON.stringify\` call: no newlines inside, one object per request.

### The id belongs on errors too

When a request fails, the error body carries the same id: \`{ "error": { "code": "INTERNAL", "message": "internal server error", "requestId": "req-41" } }\`. The client sees no stack trace or SQL, but support can find the one log line, and the logged error, with that id. The error handler writes the details (\`level: 'error'\`, the message) under the id; the client gets only the id.

### Redact before you write

Logs are copied to other systems, kept for months and read by more people than the database is. So a log line never contains:

- the \`Authorization\` header, cookies, passwords, API keys or tokens (also in **query strings**: \`?token=...\` happens);
- personal data you do not need: mask an email as \`a***@example.com\`, or leave it out.

Log an allowlist of fields (method, path, status, duration, user id) rather than \`req.headers\` or \`req.body\` wholesale. Key-based redaction (replace the value of any key that looks secret) is the safety net, not the plan: it misses an email stored under a harmless key.

### Common mistakes

- Logging \`req.headers\` "to debug a login problem" and forgetting it: every bearer token is now in the log index.
- Writing the line before \`next()\`: the status is still the default 200.
- Trusting any incoming \`X-Request-Id\`: a 50 KB or crafted value bloats or forges log lines.
- Pretty-printing (\`JSON.stringify(entry, null, 2)\`): one entry becomes ten lines and the log tool can no longer parse it.
`,
  [
    retrieve(MIDDLEWARE_ORDER, quiz({
      slug: 'quiz-log-placement',
      title: 'Where the access log goes',
      prompt: 'A global auth gate is registered first, then the access-log middleware, then the routes. Which requests never get a log line?',
      options: [
        'Requests the auth gate rejects with 401, unknown paths included',
        'Requests that reach a route and succeed with 200 or 201',
        'Only requests for paths that no route matches',
        'None: Express runs every middleware for every request',
      ],
      answer: 0,
      skills: ['observability'],
      hints: ['A gate that answers does not call `next()`.'],
      explanation: 'Middleware runs in registration order, and a gate that answers ends the chain, so the logger after it never sees rejected requests: exactly the ones you want during an attack. The access log goes first.',
    })),
    quiz({
      slug: 'quiz-structured-why',
      title: 'Which log line helps in an incident',
      prompt: 'Since 14:00, 2% of `POST /orders` answer 500. You need to know which requests, how slow they were and whether one client is behind them. Which access-log line lets you answer that fastest?',
      options: [
        '`{"level":"info","requestId":"r-81f2","method":"POST","path":"/orders","status":500,"durationMs":912}`',
        '`POST /orders 500 912ms`',
        '`Error: something went wrong in orders`',
        '`{"msg":"POST /orders failed","at":"14:02"}`',
      ],
      answer: 0,
      difficulty: 2,
      skills: ['observability'],
      hints: ['Which line can a log tool filter by status and path without a regex?'],
      explanation: 'A JSON object per line can be filtered by field (`status = 500 AND path = "/orders"`), sorted by `durationMs` and grouped by `requestId`. The plain-text line holds the same facts, but every query needs a regex, and the other two lose the status and the timing.',
    }),
    quiz({
      slug: 'quiz-client-request-id',
      title: 'Reusing the caller\'s request id',
      prompt: 'Why does the middleware check an incoming `X-Request-Id` against `/^[A-Za-z0-9._-]{8,64}$/` before reusing it?',
      options: [
        'It is client input: a 50 KB or crafted value would bloat or forge log lines',
        'Express rejects any request whose X-Request-Id header is not a UUID',
        'Reusing a caller\'s id would give every request from that caller one id',
        'Request ids must come from the database sequence to be unique',
      ],
      answer: 0,
      skills: ['observability'],
      hints: ['Who chooses the value of a request header?'],
      explanation: 'A request header is whatever the caller sends. Reusing a gateway\'s id is useful for tracing across services, but only when it looks like an id: short, and free of spaces, quotes and control characters. Anything else is replaced with a fresh one.',
    }),
    outputEx({
      slug: 'output-redact-headers',
      title: 'What key-based redaction misses',
      difficulty: 2,
      code: REDACT_OUTPUT,
      skills: ['observability', 'privacy-engineering'],
      hints: ['The regex is tested against **keys**, at every level.', '`tokens` is a key too, and `email` is not.'],
      explanation: 'Every key that matches the regex has its whole value replaced: `password`, `Authorization` (the `i` flag ignores case) and even the `tokens` array. The email survives, because its key is harmless. That is the limit of key-based redaction: it is a safety net for secrets, and personal data still needs an explicit rule (mask or omit it).',
    }),
    pureFnEx({
      slug: 'redact-log-fields',
      title: 'Redact a log entry',
      prompt: code`
        Export \`redact(entry)\`, which returns a **new** log entry safe to write (never mutate the input):

        - a key named \`authorization\`, \`cookie\`, \`password\`, \`token\` or \`apiKey\` (any case) has its value replaced by \`'[REDACTED]'\`, whatever the value is;
        - a key named \`email\` (any case) whose value is a string like \`ada@example.com\` becomes \`a***@example.com\` (first character, \`***\`, then everything from the \`@\`);
        - nested objects and arrays are redacted the same way; other values are copied as they are.
      `,
      fn: 'redact',
      cases: [
        { args: [{ path: '/login', body: { email: 'ada@example.com', password: 'hunter2' } }], expect: { path: '/login', body: { email: 'a***@example.com', password: '[REDACTED]' } } },
        { args: [{ headers: { Authorization: 'Bearer abc', Accept: 'application/json', Cookie: 'sid=1' } }], expect: { headers: { Authorization: '[REDACTED]', Accept: 'application/json', Cookie: '[REDACTED]' } } },
        { args: [{ users: [{ id: 1, EMAIL: 'grace@example.org' }, { id: 2, token: { value: 't' } }] }], expect: { users: [{ id: 1, EMAIL: 'g***@example.org' }, { id: 2, token: '[REDACTED]' }] } },
        { args: [{ status: 200, durationMs: 12, tags: ['a', 'b'], apikey: 'k1', note: null }], expect: { status: 200, durationMs: 12, tags: ['a', 'b'], apikey: '[REDACTED]', note: null } },
        { args: [{ tokenCount: 3, passwordHint: 'blue' }], expect: { tokenCount: 3, passwordHint: 'blue' } },
      ],
      starter: 'export function redact(entry) {\n  // your code here\n}\n',
      solution: code`
        const SECRET = new Set(['authorization', 'cookie', 'password', 'token', 'apikey']);
        const maskEmail = (email) => email.includes('@') ? email[0] + '***' + email.slice(email.indexOf('@')) : '***';

        export function redact(value) {
          if (Array.isArray(value)) return value.map(redact);
          if (value === null || typeof value !== 'object') return value;
          return Object.fromEntries(Object.entries(value).map(([key, v]) => {
            const name = key.toLowerCase();
            if (SECRET.has(name)) return [key, '[REDACTED]'];
            if (name === 'email' && typeof v === 'string') return [key, maskEmail(v)];
            return [key, redact(v)];
          }));
        }
      `,
      skills: ['observability', 'privacy-engineering'],
      hints: ['Recurse: arrays map, objects rebuild through `Object.entries` and `Object.fromEntries`, everything else is returned as it is.', 'Compare the lower-cased key to an exact set of names: `tokenCount` is not a secret.'],
      explanation: 'Rebuilding the entry with `Object.fromEntries` gives a new object at every level, so the original (frozen in the tests) is never touched. Matching exact lower-cased key names catches `Authorization` and `EMAIL` without redacting innocent keys like `tokenCount`. Masking keeps the email useful for support (which domain, which first letter) without storing the address.',
    }),
    fnEx({
      slug: 'usable-request-id',
      title: 'Is this request id safe to reuse?',
      prompt: code`
        Export \`isUsableRequestId(value)\`: \`true\` when \`value\` is a string of 8 to 64 characters made only of letters, digits, \`.\`, \`_\` and \`-\`; otherwise \`false\` (including \`undefined\` and non-strings).
      `,
      fn: 'isUsableRequestId',
      cases: [
        { args: ['abc-123-def'], expect: true },
        { args: ['0f8fad5b-d9cb-469f-a165-70867728950e'], expect: true },
        { args: ['short'], expect: false },
        { args: ['12345678'], expect: true },
        { args: ['1234567'], expect: false },
        { args: ['x'.repeat(64)], expect: true },
        { args: ['x'.repeat(65)], expect: false },
        { args: ['has spaces in it'], expect: false },
        { args: ['id"},"level":"admin'], expect: false },
        { args: [12345678], expect: false },
      ],
      starter: 'export function isUsableRequestId(value) {\n  // your code here\n}\n',
      solution: code`
        export function isUsableRequestId(value) {
          return typeof value === 'string' && /^[A-Za-z0-9._-]{8,64}$/.test(value);
        }
      `,
      skills: ['observability', 'crud-validation'],
      hints: ['Anchor the pattern at both ends (`^` and `$`), or a valid prefix lets anything through.'],
      explanation: 'An anchored character class with a length range is the whole rule. Without `^` and `$`, `id"},"level":"admin` would pass because it contains a valid run of characters, and a crafted id could then add fake fields to a log line written by string concatenation.',
    }),
    spotEx({
      slug: 'spot-log-line-status',
      title: 'Every log line says 200',
      prompt: 'Every access-log line says `"status":200`, even for requests that clearly failed with 422 or 404. Click the line that causes it.',
      code: code`
        app.use((req, res, next) => {
          const id = deps.nextId();
          const started = deps.clock();
          res.set('X-Request-Id', id);
          deps.write(JSON.stringify({ requestId: id, path: req.path, status: res.statusCode, durationMs: deps.clock() - started }));
          next();
        });
      `,
      bugLines: [5],
      skills: ['observability'],
      hints: ['When is `res.statusCode` read, compared with when a route sets it?'],
      explanation: 'Line 5 writes the line on the way in, before any route has answered, so `res.statusCode` is still the default 200 (and `durationMs` is always about 0). Wrap the write in `res.on(\'finish\', () => ...)` so it runs once the response is done.',
    }),
    httpEx({
      slug: 'http-json-access-log',
      title: 'Real Express: a JSON access log with request ids',
      tier: 'core',
      skills: ['observability', 'higher-order-functions'],
      prompt: code`
        The starter has \`GET /todos\` and \`POST /todos\`. Add one app-level middleware, before everything else, so that:

        - each request gets an id: the incoming \`X-Request-Id\` header when it is 8 to 64 characters of letters, digits, \`.\`, \`_\` or \`-\`; otherwise \`deps.nextId()\` (call it only when you need a new id);
        - **every** response, Express's default 404 included, carries that id in an \`X-Request-Id\` header;
        - once each response has finished, \`deps.write(line)\` is called exactly once with one line of JSON: \`{ "level": "info", "requestId", "method", "path", "status", "durationMs" }\`. \`path\` is \`req.path\` (no query string), \`status\` is the final status, and \`durationMs\` is the difference of two \`deps.clock()\` calls: one when the request arrives, one when it finishes.

        Do not change the routes.
      `,
      starter: [
        "import express from 'express';",
        '',
        'export function createApp(deps) {',
        '  const app = express();',
        '  const todos = [];',
        '',
        '  // your middleware here',
        '',
        '  app.use(express.json());',
        '',
        indent(LOG_ROUTES),
        '',
        '  return app;',
        '}',
      ].join('\n'),
      solution: LOGS_SOLUTION,
      tests: [
        { name: 'one JSON line per request, with the final status and the duration', code: openLogs() + '\n' + code`
          await client.get('/todos?page=2');
          await client.post('/todos', { json: {} });
          await client.post('/todos', { json: { title: 'Buy milk' } });
          await client.get('/nope');
          await settle();
          assert.deepStrictEqual(parsed(), [
            { level: 'info', requestId: 'req-1', method: 'GET', path: '/todos', status: 200, durationMs: 7 },
            { level: 'info', requestId: 'req-2', method: 'POST', path: '/todos', status: 422, durationMs: 7 },
            { level: 'info', requestId: 'req-3', method: 'POST', path: '/todos', status: 201, durationMs: 7 },
            { level: 'info', requestId: 'req-4', method: 'GET', path: '/nope', status: 404, durationMs: 7 },
          ]);
          await client.close();
        ` },
        { name: 'every response carries X-Request-Id, the default 404 included', code: openLogs() + '\n' + code`
          const a = await client.get('/todos');
          const b = await client.get('/nope');
          assert.deepStrictEqual([a.headers['x-request-id'], b.headers['x-request-id']], ['req-1', 'req-2']);
          assert.equal(b.status, 404);
          await client.close();
        ` },
        { name: 'a usable incoming id is reused; anything else is replaced', code: openLogs() + '\n' + code`
          const kept = await client.get('/todos', { headers: { 'x-request-id': 'gw-7f3a-91c2' } });
          const short = await client.get('/todos', { headers: { 'x-request-id': 'abc' } });
          const spaced = await client.get('/todos', { headers: { 'x-request-id': 'has spaces in it' } });
          const long = await client.get('/todos', { headers: { 'x-request-id': 'x'.repeat(65) } });
          const edge = await client.get('/todos', { headers: { 'x-request-id': '12345678' } });
          await settle();
          assert.deepStrictEqual([kept, short, spaced, long, edge].map((r) => r.headers['x-request-id']), ['gw-7f3a-91c2', 'req-1', 'req-2', 'req-3', '12345678']);
          assert.deepStrictEqual(parsed().map((l) => l.requestId), ['gw-7f3a-91c2', 'req-1', 'req-2', 'req-3', '12345678']);
          assert.equal(n, 3, 'call deps.nextId() only when the incoming id is missing or unusable');
          await client.close();
        ` },
        { name: 'the routes still work', code: openLogs() + '\n' + code`
          const created = await client.post('/todos', { json: { title: '  Water plants ' } });
          assert.deepStrictEqual([created.status, created.json], [201, { data: { id: 1, title: 'Water plants' } }]);
          assert.deepStrictEqual((await client.get('/todos')).json, { data: [{ id: 1, title: 'Water plants' }] });
          await client.close();
        ` },
      ],
      hints: [
        'One `app.use((req, res, next) => { ... })` registered before `express.json()`: pick the id, read the clock, set the header, register a `finish` listener, call `next()`.',
        'The status and the second clock reading only exist when the response is done: `res.on(\'finish\', () => deps.write(JSON.stringify({ ... })))`.',
        '`const id = incoming !== undefined && /^[A-Za-z0-9._-]{8,64}$/.test(incoming) ? incoming : deps.nextId();`',
      ],
      explanation: 'The middleware runs first for every request, so even the default 404 gets an id and a line. Writing in the `finish` listener gives the real status and an end time, and one `JSON.stringify` per request keeps each entry on one parseable line. Reusing a well-formed incoming id lets you follow one request from the gateway through every service; validating it first keeps a client from choosing what goes into your logs. The most common wrong answer writes the line before `next()`, so every line says 200 with a duration of 0.',
    }),
    httpEx({
      slug: 'http-error-with-request-id',
      title: 'Real Express: request ids on errors, secrets out of the log',
      tier: 'core',
      skills: ['observability', 'error-contracts'],
      prompt: code`
        Start from the access log (the starter has it, plus an \`HttpError\` class, a crashing \`POST /imports\` and a simple error handler). A teammate also added \`headers: req.headers\` to the log line while debugging a login problem. Make it production-safe:

        1. Every error body includes the request id: \`{ "error": { "code", "message", "requestId" } }\`, for an \`HttpError\` (its own status, code and message) and for the generic **500** (\`INTERNAL\`, \`internal server error\`).
        2. An unexpected error (not an \`HttpError\`) also writes one JSON line \`{ "level": "error", "requestId", "method", "path", "message": <err.message> }\`. The client never sees that message.
        3. The access line no longer contains any headers. Instead it has \`query\`: a copy of \`req.query\` in which the values of the keys \`token\`, \`apiKey\`, \`api_key\` and \`password\` (any case) are \`'[REDACTED]'\`.

        Everything else (ids, statuses, \`durationMs\`, the routes) stays as it is.
      `,
      starter: ERRORS_STARTER,
      solution: ERRORS_SOLUTION,
      tests: [
        { name: 'an HttpError body carries the request id', code: openLogs() + '\n' + code`
          const res = await client.post('/todos', { json: { title: ' ' }, headers: { 'x-request-id': 'support-ticket-42' } });
          assert.equal(res.status, 422);
          assert.deepStrictEqual(res.json, { error: { code: 'VALIDATION', message: 'title is required', requestId: 'support-ticket-42' } });
          await client.close();
        ` },
        { name: 'an unexpected error: generic 500 with the id, details only in an error line', code: openLogs() + '\n' + code`
          const res = await client.post('/imports', { json: {} });
          await settle();
          assert.equal(res.status, 500);
          assert.deepStrictEqual(res.json, { error: { code: 'INTERNAL', message: 'internal server error', requestId: 'req-1' } });
          assert.ok(!res.text.includes('/var/data'), 'the error message leaked to the client');
          const all = parsed();
          const errors = all.filter((l) => l.level === 'error');
          assert.deepStrictEqual(errors, [{ level: 'error', requestId: 'req-1', method: 'POST', path: '/imports', message: 'disk full at /var/data/imports' }]);
          assert.equal(all.filter((l) => l.level === 'info').length, 1, 'the access line is still written once');
          await client.close();
        ` },
        { name: 'access lines carry the redacted query and no headers', code: openLogs() + '\n' + code`
          await client.post('/todos', { json: { title: 'Buy milk' } });
          await client.get('/todos?q=milk&token=secret-token-123&apiKey=k-9&Password=hunter2&api_key=k-10', { headers: { authorization: 'Bearer secret-bearer-456', cookie: 'sid=secret-cookie-789' } });
          await settle();
          const [, list] = parsed();
          assert.deepStrictEqual(list, {
            level: 'info', requestId: 'req-2', method: 'GET', path: '/todos', status: 200, durationMs: 7,
            query: { q: 'milk', token: '[REDACTED]', apiKey: '[REDACTED]', Password: '[REDACTED]', api_key: '[REDACTED]' },
          });
          for (const secret of ['secret-token-123', 'secret-bearer-456', 'secret-cookie-789', 'hunter2', 'k-9', 'k-10']) {
            assert.ok(!lines.join('\\n').includes(secret), 'a secret reached the log: ' + secret);
          }
          await client.close();
        ` },
        { name: 'ids, statuses and routes are unchanged', code: openLogs() + '\n' + code`
          const created = await client.post('/todos', { json: { title: 'Buy milk' } });
          const found = await client.get('/todos?q=MILK');
          const missing = await client.get('/nope');
          await settle();
          assert.deepStrictEqual([created.status, found.json, missing.status], [201, { data: [{ id: 1, title: 'Buy milk' }] }, 404]);
          assert.deepStrictEqual(parsed().map((l) => [l.requestId, l.status, l.durationMs, l.query]), [['req-1', 201, 7, {}], ['req-2', 200, 7, { q: 'MILK' }], ['req-3', 404, 7, {}]]);
          const all = await client.get('/todos');
          const none = await client.get('/todos?q=bread');
          assert.deepStrictEqual([all.status, all.json, none.json], [200, { data: [{ id: 1, title: 'Buy milk' }] }, { data: [] }], 'GET /todos with no q lists everything; a q that matches nothing lists nothing');
          await client.close();
        ` },
      ],
      hints: [
        'The access middleware already stores the id on `req.id`; the error handler can read it from there.',
        'Delete the `headers` field. Build `query` with `Object.fromEntries(Object.entries(req.query).map(([k, v]) => [k, SECRET.test(k) ? \'[REDACTED]\' : v]))`.',
        'In the error handler: `HttpError` → its status with `requestId: req.id`; otherwise `deps.write(JSON.stringify({ level: \'error\', requestId: req.id, method: req.method, path: req.path, message: err.message }))`, then the generic 500 with the id.',
      ],
      explanation: 'The request id is the bridge between what a client sees and what the server recorded: the client gets a code, a safe message and the id; the log gets the real message under the same id. Redaction works on an allowlist first (log the query, not the headers) and a denylist second (credential keys in the query). The most common wrong answer leaves `headers: req.headers` in place because the tests "only check the status": every bearer token and session cookie then sits in the log index, readable by everyone with log access.',
    }),
    reviewEx({
      slug: 'review-logging-change',
      title: 'Review a logging change',
      skills: ['observability', 'privacy-engineering'],
      prompt: 'A teammate wants better logs for the login endpoint. Review the diff: flag each line that introduces a problem and tag it.',
      before: code`
        app.post('/login', (req, res) => {
          const user = users.verify(req.body.email, req.body.password);
          if (!user) return res.status(401).json({ error: { code: 'BAD_CREDENTIALS', message: 'wrong email or password', requestId: req.id } });
          res.json({ data: { token: sessions.create(user.id) } });
        });
      `,
      after: code`
        app.post('/login', (req, res) => {
          deps.write(JSON.stringify({ level: 'info', requestId: req.id, body: req.body }));
          const user = users.verify(req.body.email, req.body.password);
          if (!user) return res.status(401).json({ error: { code: 'BAD_CREDENTIALS', message: 'wrong email or password', requestId: req.id } });
          const token = sessions.create(user.id);
          deps.write('login ok for ' + user.email + ' token=' + token);
          res.json({ data: { token } });
        });
      `,
      issues: [
        { match: 'body: req.body', category: 'security', note: 'The request body holds the password: every login attempt writes it to the log. Log the outcome and the user id, never the body.' },
        { match: "'login ok for '", category: 'security', note: 'A live session token (and the email) in a log line: anyone with log access can act as that user. It is also plain text, so the log tool cannot filter it by field.' },
      ],
      explanation: 'Login handlers are where secrets are densest, so they are where "temporary" debug logging does the most damage. A safe line is `{ level, requestId, event: "login", userId, outcome }`.',
    }),
    explainBack({
      slug: 'explain-request-ids',
      title: 'Explain it: request ids and safe logs',
      skills: ['observability'],
      prompt: 'In 2–3 sentences, explain why an API puts one request id on the response header, in error bodies and in a single JSON log line per request, and why that line must never contain tokens or passwords.',
      rubric: [
        ['find-the-line', 'Says the id a client or support quotes from an error finds the exact log line (status, duration, error) for that request.'],
        ['fields', 'Says one JSON object per line can be filtered by field (status, path, requestId) instead of searched with a regex.'],
        ['redact-why', 'Says logs are copied to other tools and kept for months, so a logged token or password is a leaked credential.'],
      ],
      solution: 'The id ties what a client saw to what the server recorded: support asks for the requestId from the error body and finds the one JSON line with its status, duration and error. JSON lines filter by field. Logs are shipped to other tools and kept for months, so a logged token or password is a leaked credential.',
      explanation: 'Correlation and redaction are the two halves of useful logs: you must be able to find a request, and finding it must not hand out anyone\'s credentials.',
    }),
  ],
);

// ================================================================ production-middleware

const SECURITY_HEADERS = { 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' };

const NOTES_ROUTES = code`
  app.post('/notes', (req, res) => {
    const text = req.body?.text;
    if (typeof text !== 'string' || text.trim() === '') {
      return res.status(422).json({ error: { code: 'VALIDATION', message: 'text is required' } });
    }
    const note = { id: notes.length + 1, text: text.trim() };
    notes.push(note);
    res.status(201).json({ data: note });
  });

  app.get('/notes', (req, res) => {
    res.json({ data: notes });
  });
`;

const HARDENED_HEAD = code`
  app.disable('x-powered-by');

  // First: every response, the default 404 and error responses included, gets the security headers.
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
    next();
  });
`;

const CORS_MIDDLEWARE = code`
  // CORS: echo an allowed Origin exactly, never '*'; answer preflights here, before any route.
  app.use((req, res, next) => {
    const origin = req.get('Origin');
    const allowed = origin !== undefined && deps.allowedOrigins.includes(origin);
    res.vary('Origin');
    if (allowed) res.set('Access-Control-Allow-Origin', origin);
    if (req.method === 'OPTIONS' && origin !== undefined && req.get('Access-Control-Request-Method') !== undefined) {
      if (allowed) {
        res.set({
          'Access-Control-Allow-Methods': 'GET, POST, DELETE',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          'Access-Control-Max-Age': '600',
        });
      }
      return res.status(204).end();
    }
    next();
  });
`;

const LIMIT_ERRORS = code`
  app.use((err, req, res, next) => {
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'request body must be at most 1kb' } });
    }
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { code: 'BAD_JSON', message: 'request body is not valid JSON' } });
    }
    res.status(500).json({ error: { code: 'INTERNAL', message: 'internal server error' } });
  });
`;

const PROD_STARTER = [
  "import express from 'express';",
  '',
  'export function createApp(deps) {',
  '  const app = express();',
  '  const notes = [];',
  '',
  '  app.use(express.json());',
  '',
  indent(NOTES_ROUTES),
  '',
  '  app.use((err, req, res, next) => {',
  "    if (err.type === 'entity.parse.failed') {",
  "      return res.status(400).json({ error: { code: 'BAD_JSON', message: 'request body is not valid JSON' } });",
  '    }',
  "    res.status(500).json({ error: { code: 'INTERNAL', message: 'internal server error' } });",
  '  });',
  '',
  '  return app;',
  '}',
].join('\n');

const HARDENED = (withCors) => [
  "import express from 'express';",
  '',
  'export function createApp(deps) {',
  '  const app = express();',
  '  const notes = [];',
  '',
  indent(HARDENED_HEAD),
  '',
  ...(withCors ? [indent(CORS_MIDDLEWARE), ''] : []),
  "  // A body over 1kb is refused before it is read into memory: express.json() reports it as entity.too.large.",
  "  app.use(express.json({ limit: '1kb' }));",
  '',
  indent(NOTES_ROUTES),
  '',
  indent(LIMIT_ERRORS),
  '',
  '  return app;',
  '}',
].join('\n');

/** A JSON body of exactly `bytes` bytes: {"text":"aaa…"} (the wrapper is 11 bytes). */
const BODY_OF = 'const bodyOf = (bytes) => JSON.stringify({ text: \'a\'.repeat(bytes - 11) });';
const HEADER_CHECK = `const secure = (res, label) => { for (const [k, v] of Object.entries(${JSON.stringify(SECURITY_HEADERS)})) assert.equal(res.headers[k], v, label + ': header ' + k); assert.equal(res.headers['x-powered-by'], undefined, label + ': X-Powered-By should be gone'); };`;
const ORIGINS = "allowedOrigins: ['https://app.example.com', 'http://localhost:5173']";
const openProd = (extra = '') => code`
  assert.equal(typeof mod.createApp, 'function', 'export a function named createApp');
  const client = await http.listen(await mod.createApp({ ${extra} }));
  ${BODY_OF}
  ${HEADER_CHECK}
  const corsKeys = (res) => Object.keys(res.headers).filter((k) => k.startsWith('access-control-')).sort();
`;

const CORS_OUTPUT = code`
  const allowed = new Set(['https://app.example.com', 'http://localhost:5173']);
  function corsHeaders(origin) {
    const headers = { Vary: 'Origin' };
    if (origin !== undefined && allowed.has(origin)) headers['Access-Control-Allow-Origin'] = origin;
    return headers;
  }
  for (const origin of ['https://app.example.com', 'https://app.example.com/', 'http://localhost:5173', 'https://app.example.com.evil.test', undefined]) {
    console.log(String(origin), '->', corsHeaders(origin)['Access-Control-Allow-Origin'] ?? 'none');
  }
`;

export const productionMiddleware = lesson(
  'production-middleware',
  'Production Middleware: Limits, CORS, Security Headers',
  `
## The middleware every public API needs

> **Retrieve from Middleware Chains.** middleware runs in registration order, so anything that must cover **every** response (the default 404 and error responses too) is registered first ([Middleware Chains](/lesson/express-api/middleware-and-routing/middleware-chain)). Here are the three pieces that go there, and one that usually does not.

> **Retrieve from course 9.** CORS only decides which origins' pages may read your responses in a browser; it is not authentication ([HTTP & REST: cookies, CORS and CSRF](/lesson/http-rest/client-and-browser/cookies-cors-csrf)). The first CORS item re-asks that; here you write the server side of it.

\`\`\`js
app.disable('x-powered-by');                                 // 1
app.use((req, res, next) => {                                // 2
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
  next();
});
app.use(cors(deps.allowedOrigins));                          // 3: your own middleware, below
app.use(express.json({ limit: '1kb' }));                     // 4
// ... routes ...
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'request body must be at most 1kb' } });
  // ... BAD_JSON, HttpError, 500 ...
});
\`\`\`

1. **No banner.** Express announces itself with \`X-Powered-By: Express\`; turning it off tells scanners less.
2. **Security headers** are instructions to browsers: \`nosniff\` (do not guess another content type), \`X-Frame-Options: DENY\` (no other site may frame this), \`Referrer-Policy: no-referrer\` (do not leak URLs to the next site). Behind HTTPS you add \`Strict-Transport-Security\`, and a JSON API can send \`Content-Security-Policy: default-src 'none'\`. The \`helmet\` package sets all of these; writing them once by hand shows there is no magic.
3. **CORS.** A browser page on \`https://app.example.com\` may read responses from your API only if the response says \`Access-Control-Allow-Origin: https://app.example.com\`. The server compares the \`Origin\` header to an **allowlist**, echoes an exact match, never sends \`*\` with credentials, and adds \`Vary: Origin\` so caches keep one answer per origin. A **preflight** (an \`OPTIONS\` request carrying \`Access-Control-Request-Method\`) asks permission before a \`DELETE\` or a JSON \`POST\`; the middleware answers it with **204** and the allowed methods and headers. CORS is enforced **by the browser**: \`curl\` and other servers ignore it, so it never replaces authentication.
4. **A body limit.** Without one, a client can send a 500 MB "JSON" body and the parser will try to hold it. With \`limit: '1kb'\`, a larger body is refused before it is read, and the error handler turns \`entity.too.large\` into a JSON **413**.

### Compression: a concept, usually not your middleware

Gzip or Brotli shrinks large text responses (a 2 MB JSON export becomes about 200 KB), at the cost of CPU on every response. Most deployments compress at the edge (the reverse proxy or CDN), not in Node; when the app does it (the \`compression\` package), it skips small bodies (under about 1 KB the headers cost more than the savings), skips already-compressed content (images, zip files), and sends \`Vary: Accept-Encoding\`. Responses that mix secrets with attacker-controlled text are the classic case not to compress (the BREACH attack).

### Common mistakes

- \`Access-Control-Allow-Origin: *\` together with \`Access-Control-Allow-Credentials: true\` (browsers refuse it), or echoing **any** Origin, which allows every site.
- Comparing origins with \`startsWith\` or \`includes\`: \`https://app.example.com.evil.test\` passes.
- Answering a disallowed origin with 403 and thinking the API is protected: only browsers ever see CORS headers.
- Registering the header middleware after the routes: answered requests never reach it, and the 404 page goes out bare.
`,
  [
    retrieve(MIDDLEWARE_ORDER, quiz({
      slug: 'quiz-headers-first',
      title: 'Where the security headers go',
      prompt: 'The security-header middleware must also cover Express\'s default 404 and the 400 for malformed JSON. Where is it registered?',
      options: [
        'First, before `express.json()` and the routes',
        'After the routes, next to the 404 handler',
        'Inside each route handler, just before `res.json`',
        'Only in the error-handling middleware',
      ],
      answer: 0,
      skills: ['http-semantics'],
      hints: ['A request that a route answers never reaches middleware registered after it.'],
      explanation: 'Middleware runs in registration order and stops at the first one that answers. Headers set in the first middleware are already on the response when a route, the 404 or the error handler sends it. Anywhere later, some responses go out without them.',
    })),
    retrieve(CORS_IS_NOT_AUTH, quiz({
      slug: 'quiz-cors-who-enforces',
      tier: 'core',
      title: 'Who enforces CORS?',
      prompt: 'Your API sends `Access-Control-Allow-Origin` only for `https://app.example.com`. Someone with a stolen token runs `curl -H "Origin: https://evil.test" -H "Authorization: Bearer <token>" https://api.example.com/admin/users`. What happens?',
      options: [
        'The API refuses with 403, because that Origin is not on the allowlist',
        'The API answers as usual: CORS is a browser rule, so only auth protects it',
        'curl receives the response but cannot read its body without the CORS header',
        'The TLS handshake fails, because the Origin does not match the certificate',
      ],
      answer: 1,
      difficulty: 2,
      skills: ['http-semantics', 'authorization'],
      hints: ['Which program reads `Access-Control-Allow-Origin` and decides whether a page may see the response?'],
      explanation: 'CORS headers are instructions to **browsers** about which pages may read a response. curl, scripts and other servers ignore them, and a CORS middleware answers a disallowed origin normally (only without the header). So CORS protects your users\' browsers from other sites; it never replaces checking the token on every route.',
    })),
    outputEx({
      slug: 'output-cors-decision',
      title: 'Which origins get the header',
      difficulty: 2,
      code: CORS_OUTPUT,
      skills: ['http-semantics'],
      hints: ['`Set.has` compares the whole string exactly.', 'An `Origin` header is scheme, host and port: it never ends with a slash.'],
      explanation: 'Only exact matches get the header. `https://app.example.com/` (with a slash) is not an origin a browser ever sends, and `https://app.example.com.evil.test` is a different host that merely starts with the allowed one: a `startsWith` check would have let it in. With no `Origin` (curl, server-to-server) there is nothing to allow.',
    }),
    quiz({
      slug: 'quiz-vary-origin',
      title: 'Why Vary: Origin',
      prompt: 'Your CORS middleware echoes the allowed `Origin` into `Access-Control-Allow-Origin`. Why does it also send `Vary: Origin`?',
      options: [
        'So a shared cache does not hand one origin\'s header to another origin',
        'Browsers ignore Access-Control-Allow-Origin unless Vary is also present',
        'It asks the browser to keep sending the Origin header on later requests',
        'Vary: Origin turns off every kind of caching for that response',
      ],
      answer: 0,
      skills: ['http-semantics', 'caching'],
      hints: ['The response differs depending on a request header. Who else stores responses?'],
      explanation: 'The response now depends on the request\'s `Origin`. Without `Vary: Origin`, a CDN or proxy can cache the answer given to `http://localhost:5173` and serve it to `https://app.example.com`, whose page is then blocked. `Vary` tells caches to keep one copy per origin; it does not disable caching.',
    }),
    quiz({
      slug: 'quiz-compression-when',
      title: 'When compression does not pay',
      prompt: 'Your app compresses responses with gzip. Which response gains the least from it?',
      options: [
        'A 300-byte JSON error body',
        'A 2 MB JSON export of 20,000 rows',
        'A 400 KB server-rendered HTML report',
        'A 150 KB JavaScript bundle',
      ],
      answer: 0,
      skills: ['http-semantics'],
      hints: ['Compression has a fixed cost per response. What is there to save in 300 bytes?'],
      explanation: 'Repetitive text compresses to a fraction of its size, so the export, the HTML and the bundle all shrink a lot. A 300-byte body has almost nothing to save, and the CPU time and headers cost more than the bytes saved, which is why compression middleware has a size threshold (about 1 KB) and most teams compress at the reverse proxy anyway.',
    }),
    matchEx({
      slug: 'match-security-headers',
      title: 'What each security header tells the browser',
      prompt: 'Match each response header with what it tells the browser.',
      pairs: [
        ['`X-Content-Type-Options: nosniff`', 'Use the declared content type; never guess another'],
        ['`X-Frame-Options: DENY`', 'No other site may show this page in a frame'],
        ['`Referrer-Policy: no-referrer`', 'Do not send this URL to the next site visited'],
        ['`Strict-Transport-Security: max-age=31536000`', 'Use only HTTPS for this host for a year'],
        ['`Content-Security-Policy: default-src \'none\'`', 'Load no scripts, styles or frames from this response'],
      ],
      skills: ['http-semantics'],
      explanation: 'Each header closes one browser behaviour an attacker could use: content sniffing (a "JSON" response run as HTML), clickjacking through frames, URLs with tokens leaking in the Referer, downgrade to plain HTTP, and injected scripts. A JSON API sends them too, because a browser may still open its URLs directly.',
    }),
    pureFnEx({
      slug: 'cors-headers-for',
      title: 'The CORS decision as a pure function',
      prompt: code`
        Export \`corsHeadersFor(request, allowlist)\`. \`request\` is \`{ method, origin, requestMethod }\` (\`origin\` and \`requestMethod\` may be missing); \`allowlist\` is an array of origins. Return an object of response headers:

        - always \`Vary: 'Origin'\`;
        - when \`origin\` exactly equals an allowlist entry: \`'Access-Control-Allow-Origin': origin\`;
        - when the request is a preflight (\`method\` is \`'OPTIONS'\` and both \`origin\` and \`requestMethod\` are present) **and** the origin is allowed, also \`'Access-Control-Allow-Methods': 'GET, POST, DELETE'\`, \`'Access-Control-Allow-Headers': 'Content-Type, Authorization'\` and \`'Access-Control-Max-Age': '600'\`.

        Never mutate the arguments.
      `,
      fn: 'corsHeadersFor',
      cases: [
        { args: [{ method: 'GET', origin: 'https://app.example.com' }, ['https://app.example.com']], expect: { Vary: 'Origin', 'Access-Control-Allow-Origin': 'https://app.example.com' } },
        { args: [{ method: 'GET', origin: 'https://evil.test' }, ['https://app.example.com']], expect: { Vary: 'Origin' } },
        { args: [{ method: 'GET' }, ['https://app.example.com']], expect: { Vary: 'Origin' } },
        { args: [{ method: 'OPTIONS', origin: 'http://localhost:5173', requestMethod: 'DELETE' }, ['https://app.example.com', 'http://localhost:5173']], expect: { Vary: 'Origin', 'Access-Control-Allow-Origin': 'http://localhost:5173', 'Access-Control-Allow-Methods': 'GET, POST, DELETE', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '600' } },
        { args: [{ method: 'OPTIONS', origin: 'https://evil.test', requestMethod: 'DELETE' }, ['https://app.example.com']], expect: { Vary: 'Origin' } },
        { args: [{ method: 'OPTIONS', origin: 'https://app.example.com' }, ['https://app.example.com']], expect: { Vary: 'Origin', 'Access-Control-Allow-Origin': 'https://app.example.com' } },
        { args: [{ method: 'GET', origin: 'https://app.example.com.evil.test' }, ['https://app.example.com']], expect: { Vary: 'Origin' } },
      ],
      starter: 'export function corsHeadersFor(request, allowlist) {\n  // your code here\n}\n',
      solution: code`
        export function corsHeadersFor({ method, origin, requestMethod }, allowlist) {
          const headers = { Vary: 'Origin' };
          const allowed = origin !== undefined && allowlist.includes(origin);
          if (!allowed) return headers;
          headers['Access-Control-Allow-Origin'] = origin;
          if (method === 'OPTIONS' && requestMethod !== undefined) {
            headers['Access-Control-Allow-Methods'] = 'GET, POST, DELETE';
            headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization';
            headers['Access-Control-Max-Age'] = '600';
          }
          return headers;
        }
      `,
      skills: ['http-semantics'],
      hints: ['Decide `allowed` once, with an exact comparison (`includes` on the array, not on a string).', 'A plain `OPTIONS` without `requestMethod` is not a preflight: it gets only the origin header.'],
      explanation: 'Separating the decision from Express makes every branch testable in one line each: allowed or not, preflight or not. The middleware then only copies these headers onto `res` and answers 204 for a preflight. `Array.prototype.includes` compares whole strings, so the look-alike host fails, as it must.',
    }),
    httpEx({
      slug: 'http-body-limit-and-headers',
      title: 'Real Express: a body limit and security headers',
      tier: 'core',
      skills: ['http-semantics', 'crud-validation'],
      prompt: code`
        The starter is a small notes API with an error handler for malformed JSON. Harden it:

        - JSON bodies of up to **1kb** (1,024 bytes) are accepted; a larger body is refused before it is parsed with **413** \`{ "error": { "code": "PAYLOAD_TOO_LARGE", "message": "request body must be at most 1kb" } }\`. (\`express.json({ limit })\` reports it to the error handler with \`err.type === 'entity.too.large'\`.)
        - **Every** response, including Express's default 404, the 413 and the 400 for bad JSON, has \`X-Content-Type-Options: nosniff\`, \`X-Frame-Options: DENY\` and \`Referrer-Policy: no-referrer\`, and no \`X-Powered-By\` header.

        Keep the routes and the \`BAD_JSON\` and 500 behaviour.
      `,
      starter: PROD_STARTER,
      solution: HARDENED(false),
      tests: [
        { name: 'a 1,024-byte body is accepted; 1,025 bytes is a JSON 413', code: openProd() + '\n' + code`
          const ok = await client.post('/notes', { body: bodyOf(1024), headers: { 'content-type': 'application/json' } });
          assert.equal(ok.status, 201, 'exactly 1kb is within the limit');
          const big = await client.post('/notes', { body: bodyOf(1025), headers: { 'content-type': 'application/json' } });
          assert.equal(big.status, 413);
          assert.deepStrictEqual(big.json, { error: { code: 'PAYLOAD_TOO_LARGE', message: 'request body must be at most 1kb' } });
          const huge = await client.post('/notes', { body: bodyOf(200000), headers: { 'content-type': 'application/json' } });
          assert.equal(huge.status, 413);
          assert.deepStrictEqual((await client.get('/notes')).json?.data?.length, 1, 'only the 1kb note was stored');
          await client.close();
        ` },
        { name: 'security headers on success, 404, 413 and bad-JSON responses', code: openProd() + '\n' + code`
          secure(await client.post('/notes', { json: { text: 'hi' } }), 'POST /notes 201');
          secure(await client.get('/notes'), 'GET /notes 200');
          secure(await client.get('/nope'), 'GET /nope 404');
          secure(await client.post('/notes', { body: bodyOf(5000), headers: { 'content-type': 'application/json' } }), '413');
          const bad = await client.post('/notes', { body: '{"text": ', headers: { 'content-type': 'application/json' } });
          assert.deepStrictEqual([bad.status, bad.json], [400, { error: { code: 'BAD_JSON', message: 'request body is not valid JSON' } }]);
          secure(bad, 'bad JSON 400');
          await client.close();
        ` },
        { name: 'the routes are unchanged', code: openProd() + '\n' + code`
          assert.equal((await client.post('/notes', { json: { text: ' ' } })).status, 422);
          const created = await client.post('/notes', { json: { text: '  Ship it ' } });
          assert.deepStrictEqual([created.status, created.json], [201, { data: { id: 1, text: 'Ship it' } }]);
          await client.close();
        ` },
      ],
      hints: [
        'Two changes at the top (`app.disable(\'x-powered-by\')` and a middleware that sets three headers), one in the parser options, one in the error handler.',
        'The header middleware must run before `express.json()`: a refused body never reaches anything registered after the parser.',
        '`app.use(express.json({ limit: \'1kb\' }));` and, in the error handler, `if (err.type === \'entity.too.large\') return res.status(413).json({ ... });`',
      ],
      explanation: 'A size limit is the cheapest denial-of-service defence an API has: the parser stops reading at 1,024 bytes instead of buffering whatever arrives, and the error handler turns that into a JSON 413 like every other error. Setting the security headers in the first middleware puts them on every response, because each response object already carries them by the time a route, the 404 or the error handler sends it. The most common wrong answer adds the headers in the routes only: the 404 and error responses then go out without them.',
    }),
    httpEx({
      slug: 'http-cors-allowlist',
      title: 'Real Express: a CORS allowlist and preflights',
      tier: 'core',
      skills: ['http-semantics', 'authorization'],
      prompt: code`
        Start from your hardened notes API (the starter has it). Add a CORS middleware driven by \`deps.allowedOrigins\` (an array of origins such as \`https://app.example.com\`):

        - Every response sends \`Vary: Origin\` (other \`Vary\` values may be there too).
        - When the request's \`Origin\` header **exactly** equals an allowed origin, the response has \`Access-Control-Allow-Origin: <that origin>\`. Any other origin, or none, gets no \`Access-Control-Allow-Origin\` at all (never \`*\`), and the request is otherwise handled as usual.
        - A **preflight** (\`OPTIONS\` with both \`Origin\` and \`Access-Control-Request-Method\`) is answered by the middleware with **204** and no body. For an allowed origin it also sends \`Access-Control-Allow-Methods: GET, POST, DELETE\`, \`Access-Control-Allow-Headers: Content-Type, Authorization\` and \`Access-Control-Max-Age: 600\`; for any other origin it sends no \`Access-Control-*\` header.
        - The security headers and the 413 limit keep working, preflights included.
      `,
      starter: HARDENED(false),
      solution: HARDENED(true),
      tests: [
        { name: 'an allowed origin gets its own origin back, with Vary: Origin', code: openProd(ORIGINS) + '\n' + code`
          const res = await client.get('/notes', { headers: { origin: 'https://app.example.com' } });
          assert.equal(res.status, 200);
          assert.equal(res.headers['access-control-allow-origin'], 'https://app.example.com');
          assert.match(String(res.headers.vary ?? ''), /\\bOrigin\\b/i);
          const local = await client.post('/notes', { json: { text: 'hi' }, headers: { origin: 'http://localhost:5173' } });
          assert.deepStrictEqual([local.status, local.headers['access-control-allow-origin']], [201, 'http://localhost:5173']);
          await client.close();
        ` },
        { name: 'other origins get no Allow-Origin, but the request still runs', code: openProd(ORIGINS) + '\n' + code`
          for (const origin of ['https://evil.test', 'https://app.example.com.evil.test', 'https://app.example.com/', 'http://app.example.com']) {
            const res = await client.post('/notes', { json: { text: 'from ' + origin }, headers: { origin } });
            assert.equal(res.status, 201, origin + ': CORS does not block the server; only browsers read the header');
            assert.equal(res.headers['access-control-allow-origin'], undefined, origin + ' must not be allowed');
            assert.match(String(res.headers.vary ?? ''), /\\bOrigin\\b/i, origin + ': Vary: Origin');
          }
          const none = await client.get('/notes');
          assert.equal(none.headers['access-control-allow-origin'], undefined, 'no Origin, no CORS header');
          assert.match(String(none.headers.vary ?? ''), /\\bOrigin\\b/i);
          await client.close();
        ` },
        { name: 'preflights: 204, the full set for an allowed origin, nothing for others', code: openProd(ORIGINS) + '\n' + code`
          const ok = await client.request('OPTIONS', '/notes', { headers: { origin: 'https://app.example.com', 'access-control-request-method': 'DELETE', 'access-control-request-headers': 'content-type' } });
          assert.equal(ok.status, 204);
          assert.equal(ok.text, '');
          assert.deepStrictEqual(corsKeys(ok), ['access-control-allow-headers', 'access-control-allow-methods', 'access-control-allow-origin', 'access-control-max-age']);
          assert.deepStrictEqual([ok.headers['access-control-allow-origin'], ok.headers['access-control-allow-methods'], ok.headers['access-control-allow-headers'], ok.headers['access-control-max-age']],
            ['https://app.example.com', 'GET, POST, DELETE', 'Content-Type, Authorization', '600']);
          secure(ok, 'preflight');
          const denied = await client.request('OPTIONS', '/notes', { headers: { origin: 'https://evil.test', 'access-control-request-method': 'DELETE' } });
          assert.equal(denied.status, 204);
          assert.deepStrictEqual(corsKeys(denied), [], 'a disallowed preflight gets no Access-Control-* header');
          await client.close();
        ` },
        { name: 'an OPTIONS without Access-Control-Request-Method is not a preflight', code: openProd(ORIGINS) + '\n' + code`
          const res = await client.request('OPTIONS', '/notes', { headers: { origin: 'https://app.example.com' } });
          assert.notEqual(res.status, 204, 'only preflights are answered by the CORS middleware');
          assert.equal(res.headers['access-control-allow-methods'], undefined);
          assert.equal(res.headers['access-control-allow-origin'], 'https://app.example.com');
          await client.close();
        ` },
        { name: 'the allowlist comes from deps; limits and headers still hold', code: openProd("allowedOrigins: ['https://admin.example.com']") + '\n' + code`
          const app = await client.get('/notes', { headers: { origin: 'https://app.example.com' } });
          assert.equal(app.headers['access-control-allow-origin'], undefined, 'read the allowlist from deps.allowedOrigins');
          const admin = await client.get('/notes', { headers: { origin: 'https://admin.example.com' } });
          assert.equal(admin.headers['access-control-allow-origin'], 'https://admin.example.com');
          const big = await client.post('/notes', { body: bodyOf(2048), headers: { 'content-type': 'application/json', origin: 'https://admin.example.com' } });
          assert.equal(big.status, 413);
          secure(big, '413 with CORS');
          secure(await client.get('/nope'), '404');
          await client.close();
        ` },
      ],
      hints: [
        'One middleware after the security headers and before `express.json()`: read `req.get(\'Origin\')`, decide `allowed` with `deps.allowedOrigins.includes(origin)`, call `res.vary(\'Origin\')`.',
        'A preflight is `req.method === \'OPTIONS\'` with both headers present. Answer it with `res.status(204).end()` and do not call `next()`.',
        'Set the three `Access-Control-Allow-*`/`Max-Age` headers only when the origin is allowed; the Allow-Origin header goes on every allowed response, preflight or not.',
      ],
      explanation: 'The server never blocks anything with CORS: it only tells browsers which origins\' pages may read its responses, so a disallowed origin gets a normal answer without the header and the browser hides it from the page. Echoing an exact match (never `*`, never a prefix check) and sending `Vary: Origin` keeps caches from mixing origins. Answering preflights in the middleware, before the routes, keeps Express\'s automatic `OPTIONS` reply from answering them without the CORS headers. The most common wrong answer reflects whatever `Origin` arrives, which allows every website on the internet; the second is a `startsWith` check that lets `app.example.com.evil.test` in.',
    }),
    reviewEx({
      slug: 'review-cors-config',
      title: 'Review a "fix CORS" change',
      skills: ['http-semantics', 'authorization'],
      prompt: 'The frontend team was blocked by CORS errors, and this change "fixes" them. Review the diff: flag each line that introduces a problem and tag it.',
      before: code`
        app.disable('x-powered-by');
        app.use(securityHeaders);
        app.use(corsAllowlist(['https://app.example.com']));
        app.use(express.json({ limit: '100kb' }));
        app.use(accessLog);
      `,
      after: code`
        app.disable('x-powered-by');
        app.use(securityHeaders);
        app.use((req, res, next) => {
          res.set('Access-Control-Allow-Origin', req.get('Origin') ?? '*');
          res.set('Access-Control-Allow-Credentials', 'true');
          next();
        });
        app.use(express.json({ limit: '50mb' }));
        app.use(accessLog);
      `,
      issues: [
        { match: "req.get('Origin') ?? '*'", category: 'security', note: 'Reflecting any Origin, together with Allow-Credentials, lets every website read your users\' authenticated responses. Echo only allowlisted origins.' },
        { match: "limit: '50mb'", category: 'performance', note: 'A 50 MB JSON limit lets any client make the server buffer and parse huge bodies; the CORS errors had nothing to do with the limit.' },
      ],
      explanation: 'CORS errors are usually fixed by adding the frontend\'s exact origin to the allowlist (and answering preflights), not by allowing everything. The unrelated limit change rode along in the same diff, which is exactly what review is for.',
    }),
    explainBack({
      slug: 'explain-production-defaults',
      title: 'Explain it: limits, CORS and security headers',
      skills: ['http-semantics'],
      prompt: 'In 2–3 sentences, explain what a body size limit, a CORS allowlist and security headers each protect, and why CORS headers do not stop someone calling your API with curl.',
      rubric: [
        ['limit', 'Says the limit answers 413 before a huge body is buffered and parsed, protecting memory and CPU.'],
        ['cors-browser', 'Says CORS only tells browsers which other sites\' pages may read responses; curl and servers ignore it, so every route still checks auth.'],
        ['headers', 'Names what a security header prevents in the browser (content sniffing, framing, leaking URLs in the Referer).'],
      ],
      solution: 'A body limit answers 413 before a huge upload is buffered and parsed. CORS only tells browsers which other sites\' pages may read your responses; curl and servers ignore it, so every route still checks auth. Security headers such as nosniff and X-Frame-Options: DENY stop browsers sniffing content or framing the app.',
      explanation: 'All three are cheap, run before any route, and protect different things: the server\'s resources, your users\' browsers from other sites, and the browser\'s handling of your responses.',
    }),
  ],
);
