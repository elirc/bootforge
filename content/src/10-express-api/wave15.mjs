// Wave-15 additions to express-api (agent c05): one explain-back per core lesson (tier core), an Express 5
// concept quiz (A-09: the grader stays on Express 4), API tests the learner writes over real HTTP (testEx),
// and one each of the newer formats: a PR review (reviewEx), a debugging path (branchEx) and a trace (traceStateEx).
// Appended to the end of each lesson by withHttpLabs() in http-labs.mjs, after the real-HTTP exercises.
import { code, quiz, outputEx, writtenEx, reviewEx, branchEx, traceStateEx, retrieve } from '../_lib.mjs';
import { testEx } from '../_testing.mjs';
import { pureFnEx } from '../_crud.mjs';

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

// ---------------------------------------------------------------- handler-basics
const handlerBasics = [
  explainBack({
    slug: 'explain-create-app',
    title: 'Explain it: why createApp returns the app',
    skills: ['http-semantics'],
    prompt: 'In 2–3 sentences, explain why the exercises export `createApp(deps)` that **returns** the Express app instead of calling `app.listen(3000)` inside the module, and what `deps` buys you.',
    rubric: [
      ['caller-listens', 'Says the caller (a test, or `server.js` in production) decides where and whether the app listens.'],
      ['inject-deps', 'Says `deps` (the database, the clock) are passed in, so tests can supply a fresh database and a fixed time.'],
      ['no-side-effects', 'Mentions that importing the module then has no side effects (no open port, no shared state between tests).'],
    ],
    solution: 'Returning the app lets whoever imports it decide where it listens: a test starts it on a random local port, and server.js calls listen in production. Passing deps (db, now) in means every test gets its own fresh database and a fixed clock, and importing the module opens no port and shares no state.',
    explanation: 'This is dependency injection at the size of one function. The same shape scales up: a real `server.js` builds the production `deps` (a database pool, `Date.now`, a logger) and calls `createApp(deps).listen(port)`, while every test builds its own.',
  }),
];

// ---------------------------------------------------------------- route-params-and-query
const paramsQuery = [
  explainBack({
    slug: 'explain-validate-params',
    title: 'Explain it: params are untrusted strings',
    skills: ['crud-validation', 'injection-defense'],
    prompt: 'In 2–3 sentences, explain why a handler validates `req.params.id` and `req.query.sort` **before** using them in a SQL query, and why the sort column needs an allowlist when the id can simply be bound with `?`.',
    rubric: [
      ['strings', 'Says params and query values are always strings (or arrays, or missing) chosen by the client.'],
      ['bind-values', 'Says values such as the id are bound as `?` parameters, so their text never becomes SQL.'],
      ['allowlist-identifiers', 'Says a column name cannot be a parameter, so it must match a fixed allowlist before it is joined into the SQL text.'],
    ],
    solution: 'Everything in req.params and req.query is a client-chosen string, so it is checked before use: "3abc" must be a 400, not book 3. A value like the id is bound with ?, so it can never change the SQL; a column name cannot be bound, so sort must equal an entry in a fixed allowlist before it goes into ORDER BY.',
    explanation: 'Two different defences for two different parts of a query: placeholders for values, allowlists for identifiers. The second is the one people forget, because `ORDER BY ${sort}` looks harmless until someone sends `?sort=(SELECT ...)`.',
  }),
];

// ---------------------------------------------------------------- crud-handlers
const crud = [
  explainBack({
    slug: 'explain-create-response',
    title: 'Explain it: what a create answers',
    skills: ['http-semantics'],
    prompt: 'In 2–3 sentences, explain why `POST /todos` answers **201** with a `Location` header and the record **as stored** (read back from the database), rather than 200 with the request body echoed back.',
    rubric: [
      ['created', 'Says 201 Created tells the client a new resource exists, and `Location` names its URL.'],
      ['server-owned-fields', 'Says the stored record has fields the server chose (id, timestamps, defaults, trimmed values) that the request body does not.'],
      ['no-echo', 'Says echoing the body would return client-controlled values (such as `done` or `id`) that were never stored.'],
    ],
    solution: 'A 201 says a new resource now exists, and Location gives its URL so the client can fetch it again. The stored row has what the server decided: the id, the timestamp, done = false and the trimmed title. Echoing req.body would send back client-chosen fields such as id or done that were never saved.',
    explanation: 'The response to a create is a receipt. Reading the row back after the insert guarantees the response matches what a later `GET` returns, which is what clients (and their caches) rely on.',
  }),
  reviewEx({
    slug: 'review-patch-handler',
    title: 'Review a PATCH handler change',
    tier: 'core',
    skills: ['http-semantics', 'authorization'],
    prompt: 'A teammate rewrote `PATCH /todos/:id` so it can also save tags. Review the diff: flag each line that introduces a problem and tag it. (The `tags` table and `req.user` exist; the old version was correct.)',
    before: code`
      app.patch('/todos/:id', requireAuth, (req, res) => {
        const row = db.prepare('SELECT * FROM todos WHERE id = ? AND owner_id = ?').get(req.params.id, req.user.id);
        if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'todo not found' } });
        const title = req.body.title ?? row.title;
        db.prepare('UPDATE todos SET title = ? WHERE id = ?').run(title, row.id);
        res.json({ data: { ...row, title } });
      });
    `,
    after: code`
      app.patch('/todos/:id', requireAuth, (req, res) => {
        const row = db.prepare(\`SELECT * FROM todos WHERE id = \${req.params.id}\`).get();
        if (!row) return res.status(200).json({});
        const title = req.body.title ?? row.title;
        db.prepare('UPDATE todos SET title = ? WHERE id = ?').run(title, row.id);
        for (const tag of req.body.tags ?? []) db.prepare('INSERT INTO tags (todo_id, tag) VALUES (?, ?)').run(row.id, tag);
        res.json({ data: { ...row, title } });
      });
    `,
    issues: [
      { match: 'WHERE id = ${', category: 'security', note: 'The id is pasted into the SQL (injection), and the `owner_id = ?` scope is gone, so any user can edit any todo. Keep both placeholders.' },
      { match: 'status(200).json({})', category: 'bug', note: 'A missing (or not-yours) todo must stay a 404 with the error shape; an empty 200 tells the client the edit worked.' },
      { match: 'for (const tag of', category: 'bug', note: 'The title update and the tag inserts are separate writes with no transaction: a failing tag insert leaves a half-applied PATCH. Wrap them in BEGIN/COMMIT.' },
    ],
    explanation: 'Reviews catch what tests often miss: the old tests still pass for the owner, so only reading the diff shows that the ownership scope disappeared with the placeholder.',
  }),
  branchEx({
    slug: 'debug-empty-body',
    title: 'Debug it: every POST is a 422',
    skills: ['debugging', 'http-semantics'],
    prompt: 'Since this morning\'s refactor, **every** `POST /todos` answers `422 { "error": { "code": "VALIDATION", "message": "title must be a non-empty string ..." } }`, even when the client sends `{"title":"Buy milk"}` with `Content-Type: application/json`. GET routes work.',
    resolution: 'The refactor moved `app.use(express.json())` below `app.use(\'/todos\', todosRouter)`, so the router ran before the body parser and `req.body` was `undefined`. Moving the parser back above the routes fixed it, and a new test that POSTs JSON over real HTTP now guards the order.',
    steps: [
      {
        text: 'The validation message is the one for a missing title. The client sends a correct body; you checked it with `curl -v`.',
        question: 'What do you check first?',
        options: [
          { text: 'Log `req.body` at the top of the handler', correct: true, result: 'It prints `undefined` for every request: the handler never sees a parsed body.' },
          { text: 'Relax the title validation so empty titles are allowed', result: 'Now todos are created with `title: undefined`. The symptom moved; the cause is still there.' },
          { text: 'Restart the server and retry', result: 'The same 422. Nothing in the process state was stale.' },
        ],
      },
      {
        text: '`req.body` is `undefined`, but the request clearly has a JSON body.',
        question: 'What explains a missing `req.body` in Express?',
        options: [
          { text: 'The client must send the body as form data instead', result: 'The browser form now works, but every JSON client is still broken, and the API contract says JSON.' },
          { text: 'The JSON body parser does not run before this route', correct: true, result: 'In `app.js`, `app.use(express.json())` now sits below `app.use(\'/todos\', todosRouter)`.' },
          { text: 'Call `JSON.parse(req.body)` inside the handler', result: '`JSON.parse(undefined)` throws a SyntaxError, so every POST becomes a 500 instead of a 422.' },
        ],
      },
      {
        text: 'Middleware runs in registration order, and the router answers before the parser is reached.',
        question: 'What is the fix?',
        options: [
          { text: 'Add `express.json()` again inside the todos router only', result: 'POST /todos works, but every other router still gets `undefined` bodies, and the duplicate hides the real ordering bug.' },
          { text: 'Read and parse the request stream by hand in the handler', result: 'It works for this one route and duplicates what the parser does, error handling for bad JSON included.' },
          { text: 'Move `app.use(express.json())` above the routes and add a real-HTTP test that POSTs JSON', correct: true, result: 'Every POST is parsed again, and the test fails if the order ever regresses.' },
        ],
      },
    ],
    explanation: 'The fastest path starts by observing the input the handler actually receives, not by changing validation. "Works in one route, fails in all of them after a refactor" usually means an ordering change in the middleware stack.',
  }),
];

// ---------------------------------------------------------------- error-responses
const errorResponses = [
  quiz({
    slug: 'quiz-express5-async',
    difficulty: 2,
    skills: ['error-handling', 'async-control-flow'],
    prompt: 'An app on **Express 5** has an `async` route handler with no wrapper. It awaits a lookup that rejects with `new HttpError(404, \'NOT_FOUND\', \'item 9 not found\')`, and the app has your four-argument error middleware. What does the client get?',
    options: [
      'The 404 from the error middleware: Express 5 forwards the rejection',
      'Nothing until the client times out, exactly as in Express 4 without a wrapper',
      'Express\'s default HTML 500 page, while Node logs an unhandled rejection',
      'A crash: the process exits because no code handles the rejected promise',
    ],
    answer: 0,
    hints: ['What changed in Express 5 is what the router does with the promise a handler returns.'],
    explanation: 'Express 5 checks whether a handler returned a promise and calls `next(err)` when it rejects, so async handlers reach the error middleware without `asyncHandler`. Express 4 ignores the returned promise: the request hangs and Node reports an unhandled rejection. The grader here runs Express 4, which is why the exercises use the wrapper; when you work on an Express 5 codebase, delete it.',
  }),
  explainBack({
    slug: 'explain-error-handler',
    title: 'Explain it: one error handler',
    skills: ['error-contracts', 'error-handling'],
    prompt: 'In 2–3 sentences, explain why routes `throw` an `HttpError` and **one** four-argument error middleware turns errors into responses, and why an unexpected error gets a generic 500 that is logged.',
    rubric: [
      ['one-place', 'Says the error shape and status mapping live in one place, so every route answers errors the same way.'],
      ['expected-vs-bug', 'Distinguishes expected errors (an `HttpError` with its own status) from bugs (anything else).'],
      ['no-leak', 'Says the 500 hides the original message from the client and logs it for the team.'],
    ],
    solution: 'Routes throw and one (err, req, res, next) handler formats the answer, so every endpoint uses the same status mapping and error shape. An HttpError is an expected answer with its own status. Anything else is a bug: it is logged with full detail and the client gets a generic 500 that leaks no SQL or addresses.',
    explanation: 'The handler is the boundary between domain code and HTTP. Keep it boring and complete: bad JSON, `HttpError`, everything else.',
  }),
];

// ---------------------------------------------------------------- middleware-chain
const middlewareChain = [
  await traceStateEx({
    slug: 'trace-run-chain',
    title: 'Trace a middleware chain',
    tier: 'core',
    skills: ['higher-order-functions'],
    prompt: 'This tiny chain runner works like Express: each middleware either calls `next()` or answers and stops. It handles two requests, one without a user and one with. Fill in the values at the checkpoints.',
    code: code`
      const log = [];
      const chain = [
        (req, next) => { log.push('stamp'); next(); },
        (req, next) => { if (req.user) next(); else log.push('401'); },
        (req, next) => { log.push('hello ' + req.user); },
      ];
      function run(req) {
        let i = 0;
        function next() {
          const mw = chain[i];
          i += 1;
          if (mw) mw(req, next);
        }
        next();
      }
      run({ user: null });
      run({ user: 'ada' });
      console.log(log.join(' | '));
    `,
    probes: { 11: ['i'], 18: ['log'] },
    ask: [{ line: 11, visit: 2 }, { line: 11, visit: 3 }, { line: 18 }],
    explanation: '`i` lives inside `run`, so every request starts again at the first middleware (visit 3 sees `i = 0`). The first request stops at the auth gate, which pushes `401` and never calls `next()`, so the handler never runs for it.',
  }),
  explainBack({
    slug: 'explain-middleware-order',
    title: 'Explain it: why middleware order matters',
    skills: ['higher-order-functions'],
    prompt: 'In 2–3 sentences, explain how Express decides which middleware runs for a request, and give one concrete bug caused by registering a middleware in the wrong place.',
    rubric: [
      ['registration-order', 'Says middleware and routes run in the order they were registered, until one answers instead of calling `next()`.'],
      ['concrete-bug', 'Names a concrete misordering and its effect (for example a body parser after the routes leaves `req.body` undefined, or a request logger after an auth gate never logs rejected requests).'],
    ],
    solution: 'Express walks the middleware and routes in registration order; each one either answers, which ends the chain, or calls next(). So order is behaviour: register express.json() after the routes and req.body is undefined in every handler, or put the logger after the auth gate and rejected requests are never logged.',
    explanation: 'Thinking of the stack as a list you read top to bottom answers most "why does this route not see X" questions.',
  }),
];

// ---------------------------------------------------------------- auth-middleware
const auth = [
  explainBack({
    slug: 'explain-401-vs-403',
    title: 'Explain it: 401 or 403',
    skills: ['authorization', 'authentication'],
    prompt: 'In 2–3 sentences, explain when an API answers **401** and when **403**, and why the authentication check runs before the resource is looked up.',
    rubric: [
      ['401-unknown', 'Says 401 means no valid credentials: the server does not know who is calling.'],
      ['403-refused', 'Says 403 means the caller is known but not allowed (wrong role, not the owner), and that a missing ownership check is how one user reads another\'s data.'],
      ['auth-first', 'Says authenticating first means an anonymous caller learns nothing about which ids exist.'],
    ],
    solution: '401 means the server does not know who you are: the token is missing, malformed or unknown, so logging in again can help. 403 means it knows you and refuses: wrong role or not your record. Authentication runs first so an anonymous caller gets the same 401 for every id and cannot probe which records exist.',
    explanation: 'Some APIs answer 404 instead of 403 for records owned by someone else, so that existence is hidden from known users too; that is a convention choice, but 401 always comes first.',
  }),
];

// ---------------------------------------------------------------- routing
const routing = [
  explainBack({
    slug: 'explain-route-order',
    title: 'Explain it: route order, 404 and 405',
    skills: ['http-semantics'],
    prompt: 'In 2–3 sentences, explain why `/projects/archived` must be registered before `/projects/:id`, and when an API answers 405 rather than 404.',
    rubric: [
      ['first-match', 'Says routes match in registration order, and `:id` matches any single segment, including `archived`.'],
      ['405-vs-404', 'Says 405 (with an `Allow` header) means the path exists but not for this method, and 404 means no route matches the path.'],
    ],
    solution: 'Express tries routes in the order they were registered, and the pattern /:id matches any one segment, so if it comes first "archived" is treated as an id and fails the integer check. A 405 with an Allow header says the path exists but not for this method; a 404 says no route matches the path at all.',
    explanation: 'Static before dynamic is the whole rule. A 405 is more useful than a 404 because it tells the client what it can do instead.',
  }),
];

// ---------------------------------------------------------------- rest-integration
const NOTES_APP = code`
  import http from 'node:http';

  // The same contract as the Express apps in this course, on node:http so it starts instantly.
  export function createServer() {
    const notes = new Map();
    let nextId = 1;
    const send = (res, status, body, headers = {}) => {
      res.writeHead(status, { 'content-type': 'application/json', ...headers });
      res.end(JSON.stringify(body));
    };
    return http.createServer(async (req, res) => {
      if (req.method === 'POST' && req.url === '/notes') {
        let raw = '';
        for await (const chunk of req) raw += chunk;
        const title = JSON.parse(raw || '{}').title;
        if (typeof title !== 'string' || title.trim() === '') {
          return send(res, 422, { error: { code: 'VALIDATION', message: 'title is required' } });
        }
        const note = { id: nextId++, title: title.trim() };
        notes.set(note.id, note);
        return send(res, 201, { data: note }, { location: '/notes/' + note.id });
      }
      const match = /^\\/notes\\/(\\d+)$/.exec(req.url);
      if (req.method === 'GET' && match) {
        const note = notes.get(Number(match[1]));
        if (!note) return send(res, 404, { error: { code: 'NOT_FOUND', message: 'note not found' } });
        return send(res, 200, { data: note });
      }
      send(res, 404, { error: { code: 'NOT_FOUND', message: 'no route' } });
    });
  }
`;

const integration = [
  testEx({
    slug: 'test-notes-api-http',
    title: 'Write the API tests: a notes service over real HTTP',
    tier: 'core',
    skills: ['testing', 'http-semantics'],
    subject: 'app.js',
    implementation: NOTES_APP,
    bugs: [
      { name: 'answers 200 instead of 201 on create', replace: ['send(res, 201, { data: note }', 'send(res, 200, { data: note }'] },
      { name: 'no Location header on create', replace: ["{ location: '/notes/' + note.id }", '{}'] },
      { name: 'stores the title untrimmed', replace: ['title: title.trim() }', 'title }'] },
      { name: 'accepts a blank title', replace: ["|| title.trim() === ''", ''] },
      { name: 'a missing id answers 200', replace: ["if (!note) return send(res, 404, { error: { code: 'NOT_FOUND', message: 'note not found' } });", "if (!note) return send(res, 200, { data: null });"], hidden: true },
    ],
    prompt: code`
      Until now the grader wrote the HTTP tests. This time you write them. \`app.js\` exports \`createServer()\`, a notes API with this contract (the house rules of this course):

      - \`POST /notes\` with \`{ "title" }\`: the title is trimmed and must not be empty, else **422** \`VALIDATION\`. Success is **201**, \`Location: /notes/<id>\`, and \`{ "data": { "id", "title" } }\` as stored.
      - \`GET /notes/:id\`: **200** \`{ "data": <note> }\`, or **404** \`NOT_FOUND\`.

      Write \`node:test\` tests that start the server on port 0 on \`127.0.0.1\`, send real requests with \`fetch\`, and close the server at the end of each test (call \`server.closeAllConnections()\` so keep-alive sockets do not hold it open). Check statuses, headers and bodies, not only one of them. Four regressions are listed below; a fifth is hidden.
    `,
    starter: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { createServer } from './app.js';

      // Starts a fresh server, runs fn(baseUrl), and always closes the server.
      async function withServer(fn) {
        const server = createServer().listen(0, '127.0.0.1');
        await new Promise((resolve) => server.once('listening', resolve));
        const base = 'http://127.0.0.1:' + server.address().port;
        try {
          await fn(base);
        } finally {
          const closed = new Promise((resolve) => server.close(resolve));
          server.closeAllConnections();
          await closed;
        }
      }

      test('POST /notes creates a note', async () => {
        await withServer(async (base) => {
          // your requests and assertions here
        });
      });
    `,
    solution: code`
      import { test } from 'node:test';
      import assert from 'node:assert/strict';
      import { createServer } from './app.js';

      async function withServer(fn) {
        const server = createServer().listen(0, '127.0.0.1');
        await new Promise((resolve) => server.once('listening', resolve));
        const base = 'http://127.0.0.1:' + server.address().port;
        try {
          await fn(base);
        } finally {
          const closed = new Promise((resolve) => server.close(resolve));
          server.closeAllConnections();
          await closed;
        }
      }

      const post = (base, body) => fetch(base + '/notes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });

      test('POST /notes answers 201 with Location and the stored, trimmed note', async () => {
        await withServer(async (base) => {
          const res = await post(base, { title: '  Buy milk ' });
          assert.equal(res.status, 201);
          assert.equal(res.headers.get('location'), '/notes/1');
          const body = await res.json();
          assert.deepEqual(body, { data: { id: 1, title: 'Buy milk' } });
          const again = await fetch(base + res.headers.get('location'));
          assert.equal(again.status, 200);
          assert.deepEqual(await again.json(), body);
        });
      });

      test('a blank title is a 422', async () => {
        await withServer(async (base) => {
          const res = await post(base, { title: '   ' });
          assert.equal(res.status, 422);
          assert.equal((await res.json()).error.code, 'VALIDATION');
        });
      });

      test('an unknown id is a 404', async () => {
        await withServer(async (base) => {
          const res = await fetch(base + '/notes/99');
          assert.equal(res.status, 404);
        });
      });
    `,
    hints: [
      'One test per behaviour in the contract: create, blank title, missing id. Each starts its own server, so no test depends on another.',
      'Assert on `res.status`, `res.headers.get(\'location\')` and `await res.json()` together; a test that checks only the status lets the untrimmed title through.',
      'Send `\'  Buy milk \'` (with spaces) and expect `\'Buy milk\'` back, then GET the `Location` URL and compare it with the create response.',
    ],
    explanation: 'Tests over real HTTP check what a client actually sees: the status line, the headers and the parsed body, through the same parser and router the server uses in production. That is what the fake `res` recorders in this course could not show. Starting a server per test on port 0 keeps tests independent and parallel-safe; closing it in `finally` (with `closeAllConnections` for keep-alive sockets) keeps the run from hanging. The hidden regression answers 200 for a missing note: only a test for the 404 path catches it.',
  }),
  explainBack({
    slug: 'explain-http-tests',
    title: 'Explain it: what HTTP tests prove',
    skills: ['testing', 'http-semantics'],
    prompt: 'In 2–3 sentences, explain what a test that starts the real app and sends HTTP requests proves that a unit test of a handler with a fake `res` object does not, and what it costs.',
    rubric: [
      ['wiring', 'Names wiring the unit test cannot see: middleware order, body parsing, routing and status/headers as a client receives them.'],
      ['cost', 'Names a cost: slower tests, a server to start and stop, or harder-to-pinpoint failures.'],
    ],
    solution: 'A real-HTTP test runs the same stack a client hits: routing, middleware order, the JSON parser, error middleware, and the status, headers and body as they arrive over the wire. A fake res only proves the handler logic. The price is speed and setup: each test starts and stops a server, and a failure can come from any layer.',
    explanation: 'Most teams keep both: many fast unit tests for pure logic, and a few HTTP tests per endpoint for the contract.',
  }),
];

// ---------------------------------------------------------------- retrieval openers (owner rule, round 2)
// Ideas owned by earlier courses, re-asked at the start of the lesson that builds on them (prepended by
// withHttpLabs). retrieve() makes them optional and titles them "Retrieve: ...".
const STATUS = 'http-rest/http/status-by-scenario';
const ENVELOPE = 'http-rest/rest-and-urls/one-error-envelope';
const ROWS_TO_DTO = 'arrays-objects/data-shaping/rows-to-dto';
const AWAIT_TRY = 'async-js/foundations/await-inside-try';

const openers = {
  'handler-basics': [
    retrieve(STATUS, quiz({
      slug: 'quiz-missing-todo-answer',
      title: 'The answer for a missing todo',
      prompt: '`GET /todos/9` and there is no todo 9. Which response follows the status rules and the error envelope from HTTP & REST?',
      options: [
        '404 with `{ "error": { "code": "NOT_FOUND", "message": "todo 9 not found" } }`',
        '200 with `{ "data": null }` so the client never sees an error',
        '400 with `{ "error": "not found" }` because the id was wrong',
        '204 with an empty body, since there is nothing to send',
      ],
      answer: 0,
      skills: ['http-semantics', 'error-contracts'],
      hints: ['Was the request malformed, or is the resource simply not there?'],
      explanation: 'The request was well formed and names a resource that does not exist: 404. The body uses the one envelope every failure uses, a machine-readable `code` and a human `message`, so clients parse every error the same way. A 200 with null hides the miss from monitoring, and a 204 says the request succeeded.',
    })),
  ],
  'crud-handlers': [
    retrieve(STATUS, quiz({
      slug: 'quiz-create-answer',
      title: 'The answer for a create',
      prompt: '`POST /todos` succeeded and the database assigned id 7. Which response follows the status rules from HTTP & REST?',
      options: [
        '201, `Location: /todos/7` and the todo as stored',
        '200 with `{ "ok": true }` and no body data',
        '204 with an empty body, because the write worked',
        '202, since the client did not ask for the todo back',
      ],
      answer: 0,
      skills: ['http-semantics'],
      hints: ['A new resource now exists. Which status says so, and how does the client find it again?'],
      explanation: '201 Created says a new resource exists, `Location` names its URL, and the stored record (with its id and server-set fields) is the receipt. 204 suits an update or delete with nothing to return, and 202 means "accepted, not done yet", which is for background work.',
    })),
    retrieve(ROWS_TO_DTO, pureFnEx({
      slug: 'row-to-todo-dto',
      title: 'Map a todo row to the API shape',
      prompt: code`
        A \`todos\` row from SQLite looks like \`{ id, title, done, created_at, owner_id, deleted_at }\`, where \`done\` is \`0\` or \`1\`. Export \`toTodo(row)\` returning the API shape \`{ id, title, done, createdAt }\`: \`done\` as a boolean, \`created_at\` renamed, and the internal \`owner_id\` and \`deleted_at\` left out. Do not mutate the row.
      `,
      fn: 'toTodo',
      cases: [
        { args: [{ id: 1, title: 'Buy milk', done: 0, created_at: '2026-03-01T08:00:00.000Z', owner_id: 7, deleted_at: null }], expect: { id: 1, title: 'Buy milk', done: false, createdAt: '2026-03-01T08:00:00.000Z' } },
        { args: [{ id: 2, title: 'File taxes', done: 1, created_at: '2026-03-02T09:30:00.000Z', owner_id: 3, deleted_at: null }], expect: { id: 2, title: 'File taxes', done: true, createdAt: '2026-03-02T09:30:00.000Z' } },
      ],
      starter: 'export function toTodo(row) {\n  // your code here\n}\n',
      solution: code`
        export function toTodo(row) {
          return { id: row.id, title: row.title, done: row.done === 1, createdAt: row.created_at };
        }
      `,
      skills: ['data-transformation'],
      hints: ['Build the new object field by field; do not spread the row.'],
      explanation: 'Listing the output fields explicitly is what keeps `owner_id` and any column added later out of the API. Spreading the row (`{ ...row, done: ... }`) would leak every internal column, today and after the next migration.',
    })),
  ],
  'error-responses': [
    retrieve(ENVELOPE, quiz({
      slug: 'quiz-envelope-for-errors',
      title: 'One envelope for every failure',
      prompt: 'Three routes fail: a validation error, a missing item and a crash. Which set of bodies follows the one-envelope rule?',
      options: [
        '`{ error: { code: "VALIDATION", ... } }`, `{ error: { code: "NOT_FOUND", ... } }`, `{ error: { code: "INTERNAL", ... } }`',
        '`{ errors: ["qty is required"] }`, `{ message: "not found" }`, the default HTML error page',
        '`{ ok: false }` for all three, with the details only in the server log',
        '`{ error: "VALIDATION" }`, `{ error: { code: "NOT_FOUND" } }`, `{ error: { code: "INTERNAL", stack } }`',
      ],
      answer: 0,
      skills: ['error-contracts'],
      hints: ['A client should be able to read every error with the same three lines of code.'],
      explanation: 'One shape, `{ error: { code, message } }`, for every failure lets a client branch on `code` without knowing which route failed. Mixed shapes force per-route parsing, `{ ok: false }` throws away the reason, and a stack trace in a 500 leaks internals.',
    })),
    retrieve(AWAIT_TRY, outputEx({
      slug: 'output-express4-call',
      title: 'Why Express 4 misses async errors',
      difficulty: 2,
      code: code`
        process.on('unhandledRejection', (err) => console.log('unhandled:', err.message));

        async function handler() {
          throw new Error('db down');
        }

        // Roughly what Express 4 does with a route handler: call it inside try, ignore what it returns.
        function callLikeExpress4(fn) {
          try {
            fn();
            console.log('returned normally');
          } catch (err) {
            console.log('caught:', err.message);
          }
        }

        callLikeExpress4(handler);
      `,
      skills: ['async-control-flow', 'error-handling'],
      hints: ['An async function never throws at its caller. What does it return instead?'],
      explanation: '`handler()` returns a rejected promise instead of throwing, so the `try` block finishes normally and prints `returned normally`. Nobody awaits the promise, so its rejection surfaces later as an unhandled rejection. This is exactly why an Express 4 app needs `asyncHandler` (or Express 5): something has to await the handler and pass the error to `next`.',
    })),
  ],
};

export { openers };

/** Wave-15 additions per lesson id, appended after the real-HTTP exercises. */
export const wave15 = {
  'handler-basics': handlerBasics,
  'route-params-and-query': paramsQuery,
  'crud-handlers': crud,
  'error-responses': errorResponses,
  'middleware-chain': middlewareChain,
  'auth-middleware': auth,
  routing,
  'rest-integration': integration,
};
