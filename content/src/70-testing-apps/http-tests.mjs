import { lesson, module_, codeEx, quiz, outputEx, flashcard, parsonsEx, fillEx, spotEx, matchEx, stepsEx, code } from '../_lib.mjs';
import { ref, t, has, S, testEx, ranQuiz, runWith, APP, APP_NOTE } from './_local.mjs';
import { handlerPathsExtras } from './w16-key-ideas.mjs';

const M = 'http-tests';

// ---------------------------------------------------------------- candidate apps (source strings)
const SEED = "const tasks = new Map([[1, { id: 1, title: 'Write tests', done: false }], [2, { id: 2, title: 'Ship it', done: true }]]);";
const getTaskApp = (o = {}) => `() => { ${SEED} const app = createApp(); app.get('/tasks/:id', (req, res) => { const id = Number(req.params.id); ${o.noIdCheck ? '' : "if (!Number.isInteger(id)) return res.status(400).json({ error: 'invalid id' });"} const task = tasks.get(${o.alwaysFirst ? '1' : 'id'}); ${o.nullBody ? '' : "if (!task) return res.status(404).json({ error: 'task not found' });"} ${o.noType ? 'res.end(task ?? null);' : o.alt ? "res.set('Content-Type', 'application/json; charset=utf-8').set('X-Request-Id', 'r1').json(task);" : o.wrapped ? 'res.json({ task });' : 'res.json(task ?? null);'} }); return app; }`;

const createTaskApp = (o = {}) => {
  const state = `const tasks = new Map(); let nextId = ${o.altIds ? 100 : 1};`;
  const body = `const app = createApp();
    app.get('/tasks', (req, res) => res.json([...tasks.values()]));
    app.get('/tasks/:id', (req, res) => { const task = ${o.getWrong ? '[...tasks.values()][0]' : 'tasks.get(Number(req.params.id))'}; if (!task) return res.status(404).json({ error: 'task not found' }); res.json(task); });
    app.post('/tasks', (req, res) => {
      const raw = ${o.crashNoBody ? 'req.body.title' : 'req.body && req.body.title'};
      const bad = ${o.numericOk ? "raw === undefined || raw === null || String(raw).trim() === ''" : `typeof raw !== 'string' || ${o.blankOk ? "raw === ''" : "raw.trim() === ''"}`};
      ${o.storeInvalid ? "if (bad) { tasks.set(nextId, { id: nextId++, title: String(raw), done: false }); return res.status(400).json({ error: 'title is required' }); }" : `if (bad) return res.status(400).json({ error: '${o.badBody ? 'invalid' : 'title is required'}' });`}
      const task = { id: ${o.sameId ? '1' : o.altIds ? '(nextId += 7)' : 'nextId++'}, title: ${o.noTrim ? 'raw' : o.numericOk ? 'String(raw).trim()' : 'raw.trim()'}, done: false };
      ${o.noPersist ? '' : 'tasks.set(task.id, task);'}
      res.status(${o.status ?? 201})${o.noLocation ? '' : ".set('Location', '/tasks/' + task.id)"}.json(task);
    });
    return app;`;
  return o.shared ? `(() => { ${state} return () => { ${body} }; })()` : `() => { ${state} ${body} }`;
};

const USERS = "const users = { 'tok-ana': { id: 1, name: 'Ana' }, 'tok-ben': { id: 2, name: 'Ben' } };";
const authFn = (o = {}) => `const auth = (req, res, next) => {
      const header = req.headers.authorization || '';
      const token = ${o.anyScheme ? "header.split(' ').pop()" : "header.startsWith('Bearer ') ? header.slice(7) : ''"};
      const user = ${o.anyToken ? "(token ? users[token] || users['tok-ana'] : undefined)" : 'users[token]'};
      if (!user) return res.status(${o.status ?? 401})${o.noChallenge ? '' : ".set('WWW-Authenticate', 'Bearer')"}.json({ error: '${o.message ?? 'unauthenticated'}' });
      req.user = ${o.alwaysAna ? "users['tok-ana']" : 'user'};
      next();
    };`;
const meApp = (o = {}) => `() => { ${USERS} ${authFn(o)} const app = createApp(); ${o.open ? "app.get('/me', (req, res) => res.json(users['tok-ana']));" : `app.get('/me', auth, (req, res) => res${o.alt ? ".set('Cache-Control', 'no-store')" : ''}.json({ id: req.user.id, name: req.user.name }));`} return app; }`;

const notesApp = (o = {}) => `() => { ${USERS} ${authFn(o.alt ? { message: 'login required' } : {})}
    const notes = new Map([[1, { id: 1, userId: 1, text: 'Ana note' }], [2, { id: 2, userId: 2, text: 'Ben note' }]]);
    const app = createApp();
    app.get('/notes/:id', auth, (req, res) => { const note = notes.get(Number(req.params.id)); if (!note) return res.status(404).json({ error: 'note not found' }); if (note.userId !== req.user.id) return res.status(403).json({ error: 'forbidden' }); res.json(note); });
    const deleteAuth = ${o.openDelete ? '(req, res, next) => { req.user = { id: 0 }; next(); }' : o.anonAsOwner ? '(req, res, next) => { if (req.headers.authorization) return auth(req, res, next); req.user = null; next(); }' : 'auth'};
    app.delete('/notes/:id', deleteAuth, (req, res) => {
      const id = Number(req.params.id);
      const note = notes.get(id);
      if (!note) return ${o.missing204 ? 'res.status(204).end()' : `res.status(404).json({ error: '${o.missingBody ? 'not found' : 'note not found'}' })`};
      ${o.deleteFirst ? 'notes.delete(id);' : ''}
      ${o.noOwnerCheck || o.openDelete ? '' : "if (req.user && note.userId !== req.user.id) return res.status(403).json({ error: 'forbidden' });"}
      ${o.noDelete || o.deleteFirst ? '' : 'notes.delete(id);'}
      ${o.okBody ? 'res.json({ ok: true });' : 'res.status(204).end();'}
    });
    return app; }`;

const signupApp = (o = {}) => `() => { let nextId = ${o.alt ? 1000 : 1}; const app = createApp();
    app.post('/signup', (req, res) => {
      const body = ${o.crash ? 'req.body' : 'req.body || {}'};
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const fields = {};
      if (!email.includes('@')) fields.email = 'must be a valid email';
      if (${o.firstOnly ? 'email.includes(\'@\') && ' : ''}(typeof body.password !== 'string' || body.password.length < ${o.min ?? 8})) fields.password = 'must be at least 8 characters';
      if (Object.keys(fields).length) return res.status(${o.badStatus ?? 400}).json({ error: 'validation failed', fields });
      res.status(201).json({ id: nextId++, email${o.leak ? ', password: body.password' : ''} });
    });
    return app; }`;

const errorsApp = (o = {}) => `() => { const app = createApp();
    app.get('/reports/:id', (req, res) => { if (req.params.id !== '1') throw Object.assign(new Error('report not found'), { status: 404 }); res.json({ id: 1, title: 'Q1' }); });
    app.get('/boom', (req, res) => { throw new Error('connect ECONNREFUSED db.internal:5432'); });
    app.get('/slow-boom', async (req, res) => { ${o.asyncLeak ? "try { await null; throw new Error('timeout talking to db.internal'); } catch (e) { res.status(500).json({ error: e.message }); }" : "await null; throw new Error('timeout talking to db.internal');"} });
    app.use((err, req, res, next) => {
      ${o.alt ? "res.set('X-Content-Type-Options', 'nosniff');" : ''}
      const client = ${o.ignoreStatus ? 'false' : 'Number.isInteger(err.status) && err.status >= 400 && err.status < 500'};
      ${o.genericClient ? "res.status(client ? err.status : 500).json({ error: 'internal error' });" : `res.status(${o.always200 ? '200' : 'client ? err.status : 500'}).json({ error: ${o.leak ? 'err.message' : "client ? err.message : 'internal error'"} });`}
    });
    return app; }`;

const SMALL_APP = "const app = createApp(); const seen = []; app.get('/a', (req, res) => res.json({ a: 1 })); app.post('/b', (req, res) => { seen.push(req.body); res.status(201).json({ n: seen.length }); }); app.get('/count', (req, res) => res.json({ n: seen.length })); app.get('/pair', (req, res) => res.json({ x: 1, y: 2 }));";

// ---------------------------------------------------------------- Lesson 1
const injectRequests = lesson('inject-requests', 'Requests Without a Port', `
## Test the app, skip the network

A handler test in *Project: Task Tracker API* called one handler with a fake \`res\`. That misses everything around the handler: routing, middleware order, body handling, the error handler. The next level up sends a **whole request through the whole app**, in the same process, without opening a port.

This module uses a mini framework written for the course. It is a **simplified model** of Express plus an injection helper, and it behaves like the real pair in the ways tests care about:

~~~js
const app = createApp();
app.use((req, res, next) => { ...; next(); });        // middleware
app.get('/tasks/:id', (req, res) => { ... });        // route with a param
app.use((err, req, res, next) => { ... });           // error middleware (4 arguments)

const res = await inject(app, { method: 'GET', url: '/tasks/7', headers: {}, body: undefined });
// res is { status, headers, body }
~~~

\`req\` has \`method\`, \`url\`, \`path\`, \`params\`, \`query\`, \`headers\` (names lowercased) and \`body\`. \`res\` has \`status(code)\`, \`set(name, value)\`, \`json(payload)\`, \`send(text)\` and \`end()\`. In this mini framework a thrown error or a rejected promise goes to the error middleware; with none registered the answer is a plain 500. (Real frameworks differ on the rejected promise: Express 4 only catches synchronous throws, and an async handler there has to pass its error to \`next\`.) A request no route matches gets 404.

### Worked example

~~~js
test('GET /tasks/:id returns the task', async () => {
  const app = buildApp();                                   // arrange: a fresh app
  const res = await inject(app, { url: '/tasks/1' });       // act: one request
  assert.equal(res.status, 200);                            // assert: status,
  assert.match(res.headers['content-type'], /json/);        // header,
  assert.deepEqual(res.body, { id: 1, title: 'Write tests', done: false }); // and body
});
~~~

Line by line: \`buildApp()\` returns a new app with its own data, so tests cannot leak into each other. \`inject\` is awaited because handlers may be async. Response header names are lowercased, as they are in Node. The body has been through \`JSON.stringify\` and \`JSON.parse\`, so the test sees what a client would see: a \`Date\` arrives as a string and \`undefined\` properties are gone.

> **The real thing this maps to.** With Express: \`await request(app).get('/tasks/1')\` from **supertest**, then \`res.status\`, \`res.headers\`, \`res.body\`. With Fastify: \`await app.inject({ method: 'GET', url: '/tasks/1' })\`, built on **light-my-request**. Both run the real framework without you managing a port.

### Common mistakes

- Forgetting \`await\`: the assertions then run against a pending promise and check nothing.
- Sharing one app (and its data) between tests.
- Asserting only the status. A 200 with the wrong body is still wrong.
- Believing this covers everything. No real socket means no TLS, no proxy, no browser CORS behaviour.
`, [
  quiz({
    slug: 'quiz-why-no-port',
    title: 'Why inject instead of listen?',
    prompt: 'What does running requests in-process (no listening port) give a test suite, compared with starting the server and calling it over HTTP?',
    options: [
      'Coverage of TLS and reverse-proxy configuration',
      'Speed and no port clashes; the middleware still runs',
      'A guarantee that the browser will accept the CORS headers',
      'The ability to skip the error middleware',
    ],
    answer: 1,
    hints: ['What runs in both cases, and what only exists with a real socket?'],
    explanation: 'The whole middleware and routing stack still runs, so most handler bugs are reachable, while tests start instantly and can run in parallel without fighting over ports. Anything that only exists on a real connection (TLS, proxies, browser behaviour) is outside what these tests can see.',
    skills: ['testing', 'test-design'],
  }),
  flashcard({
    slug: 'card-inject-maps-to',
    front: 'What does `await inject(app, { method, url, headers, body })` in this course correspond to in real projects?',
    back: '**supertest** for Express (`await request(app).post("/tasks").set("Authorization", "...").send(body)`) and **`app.inject(...)`** for Fastify (light-my-request). Each returns a response object with the status, headers and parsed body.',
    explanation: 'The idea is the same in every stack: hand the app a request object directly and capture the response, without a socket in between.',
  }),
  outputEx({
    slug: 'output-json-round-trip',
    title: 'What the client receives',
    prompt: '`res.json(payload)` serialises the payload, and the test reads the parsed result. Predict the output.',
    code: code`
      const payload = { id: 1, createdAt: new Date(0), note: undefined, tags: new Set(['a']) };
      const body = JSON.parse(JSON.stringify(payload));
      console.log(typeof body.createdAt);
      console.log('note' in body);
      console.log(JSON.stringify(body.tags));
      console.log(body.createdAt);
    `,
    hints: ['JSON has no Date, no undefined and no Set.'],
    explanation: 'A `Date` is serialised to an ISO string, a property holding `undefined` is dropped, and a `Set` has no enumerable own properties so it becomes `{}`. Asserting on the parsed body tests what clients actually get. Comparing the handler\'s in-memory object would miss all three surprises.',
    skills: ['http-semantics'],
  }),
  codeEx({
    slug: 'inject-handler',
    title: 'Build inject for a single handler',
    prompt: 'Before using the course\'s `inject`, build the core of one. Export `injectHandler(handler, options)` which returns a **promise** of `{ status, headers, body }`.\n\n- `options` (default `{}`) may have `method` (default `"GET"`, uppercased), `url` (default `"/"`), `headers` (default `{}`), `body`.\n- Call `handler(req, res)` with `req = { method, url, headers, body }`, where header **names** are lowercased.\n- `res.status(code)` sets the status (default 200) and returns `res`. `res.set(name, value)` stores a response header under the lowercased name and returns `res`.\n- `res.json(payload)` sets `content-type` to `application/json` unless one was already set, then resolves the promise. The resolved `body` must be the payload after a JSON round trip (`JSON.parse(JSON.stringify(payload))`).\n- The handler may be async. If it throws or rejects before responding, resolve with status 500 and body `{ error: "internal error" }`.',
    starter: S('injectHandler(handler, options = {})'),
    solution: code`
      export function injectHandler(handler, options = {}) {
        const { method = 'GET', url = '/', headers = {}, body } = options;
        return new Promise((resolve) => {
          const req = {
            method: method.toUpperCase(),
            url,
            headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])),
            body,
          };
          const res = {
            statusCode: 200,
            headers: {},
            status(code) {
              res.statusCode = code;
              return res;
            },
            set(name, value) {
              res.headers[name.toLowerCase()] = value;
              return res;
            },
            json(payload) {
              if (!('content-type' in res.headers)) res.headers['content-type'] = 'application/json';
              resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(JSON.stringify(payload)) });
              return res;
            },
          };
          const fail = () => res.status(500).json({ error: 'internal error' });
          try {
            Promise.resolve(handler(req, res)).catch(fail);
          } catch {
            fail();
          }
        });
      }
    `,
    tests: [
      t('resolves with status, headers and body', has('injectHandler') + "const res = await mod.injectHandler((req, res) => res.status(201).json({ ok: true })); assert.equal(res.status, 201); assert.deepEqual(res.body, { ok: true }); assert.equal(res.headers['content-type'], 'application/json');"),
      t('status defaults to 200 and options are optional', "const res = await mod.injectHandler((req, res) => res.json({ method: req.method, url: req.url })); assert.equal(res.status, 200); assert.deepEqual(res.body, { method: 'GET', url: '/' });"),
      t('method is uppercased and the body is passed in', "const res = await mod.injectHandler((req, res) => res.json({ m: req.method, title: req.body.title }), { method: 'post', url: '/tasks', body: { title: 'x' } }); assert.deepEqual(res.body, { m: 'POST', title: 'x' });"),
      t('request header names are lowercased', "const res = await mod.injectHandler((req, res) => res.json({ auth: req.headers.authorization, raw: req.headers.Authorization ?? null }), { headers: { Authorization: 'Bearer t' } }); assert.deepEqual(res.body, { auth: 'Bearer t', raw: null });"),
      t('set lowercases names, chains, and json keeps an explicit content type', "const res = await mod.injectHandler((req, res) => res.set('X-Total', '3').set('Content-Type', 'application/problem+json').json({})); assert.equal(res.headers['x-total'], '3'); assert.equal(res.headers['content-type'], 'application/problem+json');"),
      t('the body goes through JSON', "const res = await mod.injectHandler((req, res) => res.json({ at: new Date(0), gone: undefined })); assert.deepEqual(res.body, { at: '1970-01-01T00:00:00.000Z' });"),
      t('async handlers are awaited', "const res = await mod.injectHandler(async (req, res) => { await null; await null; res.status(202).json({ late: true }); }); assert.equal(res.status, 202); assert.deepEqual(res.body, { late: true });"),
      t('a throwing handler becomes a 500', "const res = await mod.injectHandler(() => { throw new Error('secret detail'); }); assert.equal(res.status, 500); assert.deepEqual(res.body, { error: 'internal error' });"),
      t('a rejecting handler becomes a 500', "const res = await mod.injectHandler(async () => { await null; throw new Error('secret detail'); }); assert.equal(res.status, 500); assert.deepEqual(res.body, { error: 'internal error' });"),
    ],
    hints: ['Return `new Promise((resolve) => { ... })` and call `resolve` inside `res.json`.', 'Wrap the handler call in `try/catch` for sync throws, and in `Promise.resolve(...).catch(...)` for rejections.', 'Build `req.headers` with `Object.fromEntries(Object.entries(headers).map(...))`.'],
    explanation: 'An injection helper is a promise wrapped around a response recorder: the promise settles when the handler answers. Lowercasing header names and round-tripping the body make the fake request and response behave like the wire. Catching both sync throws and rejections is what stops a broken handler from hanging the test.',
    skills: ['async-control-flow', 'http-semantics'],
  }),
  fillEx({
    slug: 'fill-inject-post',
    title: 'Send a POST',
    prompt: 'Complete the request so it creates a task as an authenticated user, then asserts the created status.',
    template: code`
      const res = await inject(app, {
        method: '___',
        url: '/tasks',
        ___: { authorization: 'Bearer tok-ana' },
        body: { title: 'Write tests' },
      });
      assert.equal(res.___, 201);
    `,
    blanks: [['POST', 'post'], 'headers', 'status'],
    hints: ['The response object has three fields: status, headers, body.'],
    explanation: 'The request names a method, a URL, headers and a body; the response exposes `status`, `headers` and `body`. 201 Created is the status for a successful create, as covered in the HTTP & REST course.',
    skills: ['http-semantics'],
  }),
  parsonsEx({
    slug: 'parsons-404-test',
    title: 'A not-found test',
    prompt: 'Arrange the lines into a test for an unknown task id.',
    lines: [
      "test('GET /tasks/:id answers 404 for an unknown id', async () => {",
      '  const app = buildApp();',
      "  const res = await inject(app, { url: '/tasks/999' });",
      "  assert.deepEqual([res.status, res.body], [404, { error: 'task not found' }]);",
      '});',
    ],
    distractors: ["  const res = inject(app, { url: '/tasks/999' });"],
    hints: ['The app must exist before the request is sent.', 'One of the request lines would compare against a promise.'],
    explanation: 'Arrange a fresh app, act with one awaited request, assert status and body together. The distractor drops `await`, so `res` would be a promise and `res.status` would be `undefined`: the assertion would fail for the wrong reason.',
    skills: ['testing'],
  }),
  testEx({
    slug: 'test-get-task',
    title: 'Write the test: GET /tasks/:id',
    reviewOf: ref(M, 'inject-requests', 'test-create-task'),
    prelude: APP,
    call: 'mod.verify(candidate, inject)',
    signature: 'verify(buildApp, inject)',
    prompt: 'Candidate: `buildApp()` returns a fresh app that always starts with two tasks: `{ id: 1, title: "Write tests", done: false }` and `{ id: 2, title: "Ship it", done: true }`.\n\nContract for `GET /tasks/:id`:\n\n- a known id answers 200 with the task as the JSON body and a `content-type` containing `json`;\n- an id that is not an integer (for example `abc`) answers 400 with `{ error: "invalid id" }`;\n- an unknown integer id answers 404 with `{ error: "task not found" }`.\n\nExport `verify(buildApp, inject)`.',
    note: APP_NOTE,
    solution: code`
      import assert from 'node:assert/strict';

      export async function verify(buildApp, inject) {
        const app = buildApp();

        const one = await inject(app, { url: '/tasks/1' });
        assert.equal(one.status, 200);
        assert.match(String(one.headers['content-type']), /json/);
        assert.deepEqual(one.body, { id: 1, title: 'Write tests', done: false });

        const two = await inject(app, { url: '/tasks/2' });
        assert.equal(two.status, 200);
        assert.deepEqual(two.body, { id: 2, title: 'Ship it', done: true });

        const missing = await inject(app, { url: '/tasks/999' });
        assert.equal(missing.status, 404);
        assert.deepEqual(missing.body, { error: 'task not found' });

        const invalid = await inject(app, { url: '/tasks/abc' });
        assert.equal(invalid.status, 400);
        assert.deepEqual(invalid.body, { error: 'invalid id' });
      }
    `,
    candidates: [
      ['accepts the reference app', getTaskApp(), true],
      ['accepts an app that sends a charset and an extra header', getTaskApp({ alt: true }), true],
      ['detects an app that always returns task 1', getTaskApp({ alwaysFirst: true }), false],
      ['detects 200 with a null body for an unknown id', getTaskApp({ nullBody: true }), false],
      ['detects a missing id check (abc answers 404)', getTaskApp({ noIdCheck: true }), false],
      ['detects a response without a JSON content type', getTaskApp({ noType: true }), false],
      ['detects a body wrapped in { task }', getTaskApp({ wrapped: true }), false],
    ],
    hints: [
      'Request both seeded tasks: an app that always answers with task 1 passes a test that only asks for task 1.',
      'For each response assert the exact status and the whole body with `assert.deepEqual`.',
      'Add the two error paths (`/tasks/999`, `/tasks/abc`) and one header check on a successful response.',
    ],
    explanation: 'Three response classes (found, not found, invalid) need at least one request each, and "found" needs two different ids to rule out a hard-coded answer. Comparing whole bodies catches the wrapped response; the header assertion catches a handler that bypassed `res.json`. Every assertion goes through the public HTTP surface, so the test survives any rewrite of the handler.',
    skills: ['testing', 'http-semantics'],
  }),
  quiz({
    slug: 'quiz-header-names',
    title: 'Reading a response header',
    prompt: 'A handler calls `res.set("Location", "/tasks/3")`. How does a test read that header from the injected response in this course (and from a Node/supertest response)?',
    options: ['`res.headers.location`', '`res.headers.Location`', '`res.body.location`', '`res.location()`'],
    answer: 0,
    hints: ['HTTP header names are case-insensitive, so a library has to pick one spelling.'],
    explanation: 'Header names are case-insensitive on the wire, and Node exposes them lowercased. Reading `res.headers.Location` gives `undefined`, and an assertion written as "is not equal to something else" would then pass by accident.',
    skills: ['http-semantics'],
  }),
  spotEx({
    slug: 'spot-missing-await',
    title: 'The test that cannot fail',
    prompt: 'The create handler is broken and answers 400 for every request, yet this test is green. Click the line that makes the test blind.',
    code: code`
      test('creating a task does not fail validation', async () => {
        const app = buildApp();
        const res = inject(app, { method: 'POST', url: '/tasks', body: { title: 'x' } });
        assert.notEqual(res.status, 400);
        assert.notEqual(res.status, 500);
      });
    `,
    bugLines: [3],
    hints: ['What is the type of `res` on line 4?'],
    explanation: 'Without `await`, `res` is a pending promise and `res.status` is `undefined`, which is indeed not 400 and not 500. Awaiting the request fixes the blindness. Asserting the status you expect (`assert.equal(res.status, 201)`) instead of statuses you do not expect would also have exposed it at once.',
    skills: ['debugging', 'async-control-flow'],
  }),
  codeEx({
    slug: 'expect-response',
    title: 'A response assertion that explains itself',
    prompt: 'When a status assertion fails, the most useful thing to see is the response body. Export `expectResponse(res, expected)` where `res` is `{ status, headers, body }` and `expected` may contain any of:\n\n- `status`: if it differs, throw an `AssertionError` (use `assert.fail`) with exactly the message `expected status S, got G: BODY`, where `BODY` is `JSON.stringify(res.body)`.\n- `headers`: an object; each listed header must equal the response header of the same name, **ignoring the case of the name**. Headers not listed are ignored.\n- `body`: must be deep-equal to `res.body`.\n\nCheck status first, then headers, then body. Parts missing from `expected` are not checked. Return `res` when everything matches.',
    starter: "import assert from 'node:assert/strict';\n\n" + S('expectResponse(res, expected)'),
    solution: code`
      import assert from 'node:assert/strict';

      export function expectResponse(res, expected) {
        if ('status' in expected && res.status !== expected.status) {
          assert.fail('expected status ' + expected.status + ', got ' + res.status + ': ' + JSON.stringify(res.body));
        }
        for (const [name, value] of Object.entries(expected.headers ?? {})) {
          assert.equal(res.headers[name.toLowerCase()], value, 'header ' + name);
        }
        if ('body' in expected) assert.deepStrictEqual(res.body, expected.body);
        return res;
      }
    `,
    tests: [
      t('returns the response when everything matches', has('expectResponse') + "const res = { status: 201, headers: { location: '/tasks/3', 'content-type': 'application/json' }, body: { id: 3 } }; assert.equal(mod.expectResponse(res, { status: 201, headers: { Location: '/tasks/3' }, body: { id: 3 } }), res);"),
      t('a wrong status reports the body', "const res = { status: 400, headers: {}, body: { error: 'title is required' } }; assert.throws(() => mod.expectResponse(res, { status: 201 }), { name: 'AssertionError', message: 'expected status 201, got 400: {\"error\":\"title is required\"}' });"),
      t('status is checked before the body', "const res = { status: 500, headers: {}, body: { error: 'internal error' } }; assert.throws(() => mod.expectResponse(res, { status: 200, body: { id: 1 } }), { message: /^expected status 200, got 500/ });"),
      t('a wrong header fails', "const res = { status: 200, headers: { 'cache-control': 'no-store' }, body: null }; assert.throws(() => mod.expectResponse(res, { headers: { 'Cache-Control': 'max-age=60' } }), { name: 'AssertionError' }); assert.throws(() => mod.expectResponse(res, { headers: { ETag: 'abc' } }), { name: 'AssertionError' });"),
      t('unlisted headers and parts are ignored', "const res = { status: 204, headers: { 'x-extra': '1' }, body: undefined }; mod.expectResponse(res, {}); mod.expectResponse(res, { status: 204 }); mod.expectResponse(res, { headers: {} });"),
      t('the body is compared deeply', "const res = { status: 200, headers: {}, body: { items: [{ id: 1 }] } }; mod.expectResponse(res, { body: { items: [{ id: 1 }] } }); assert.throws(() => mod.expectResponse(res, { body: { items: [{ id: 2 }] } }), { name: 'AssertionError' });"),
      t('an expected undefined body is checked', "assert.throws(() => mod.expectResponse({ status: 200, headers: {}, body: { leaked: true } }, { body: undefined }), { name: 'AssertionError' });"),
    ],
    hints: ['Use `"status" in expected` and `"body" in expected` so that an expected value of `undefined` still counts.', 'Response header names are already lowercase; lowercase the expected name before the lookup.', '`assert.fail(message)` throws an AssertionError with exactly that message.'],
    explanation: 'A failing status assertion that prints the body ("got 400: title is required") usually tells you the cause without a debugger. Small custom assertions like this are worth writing once per project. Checking with `in` matters: "the body must be undefined" is a real expectation for a 204.',
    skills: ['testing', 'error-handling'],
  }),
  matchEx({
    slug: 'match-supertest-vocabulary',
    title: 'Same idea, real API',
    prompt: 'Match each part of an injected request in this course with the supertest call that does the same job.',
    pairs: [
      ['`inject(app, { url: "/tasks" })`', 'request(app).get("/tasks")'],
      ['`headers: { authorization: "..." }`', '.set("Authorization", "...")'],
      ['`body: { title: "x" }`', '.send({ title: "x" })'],
      ['`assert.equal(res.status, 201)`', '.expect(201)'],
    ],
    hints: ['supertest builds the request with chained calls.'],
    explanation: 'supertest spells the same four things as a chain: the method and URL, `set` for a header, `send` for the body, and `expect` (or a plain assertion on `res.status`) for the check. Knowing the mapping means the test designs in this module transfer directly.',
  }),
  testEx({
    slug: 'test-create-task',
    title: 'Challenge: write the tests for POST /tasks',
    difficulty: 3,
    prelude: APP,
    call: 'mod.verify(candidate, inject)',
    signature: 'verify(buildApp, inject)',
    prompt: 'Candidate: `buildApp()` returns a fresh app with **no** tasks. Each app has its own data.\n\nContract:\n\n- `POST /tasks` with body `{ title }` (a string that is not blank) answers **201** with `{ id, title, done: false }`, where `title` is trimmed and `id` is a number unique within the app, and sets a `Location` header of `/tasks/<id>`.\n- A missing, non-string or blank (whitespace-only) title answers 400 with `{ error: "title is required" }` and stores nothing.\n- `GET /tasks/:id` answers 200 with the stored task, or 404.\n- `GET /tasks` answers 200 with an array of all stored tasks.\n\nExport `verify(buildApp, inject)`. Prove the task was really stored by reading it back through the API.',
    note: APP_NOTE,
    solution: code`
      import assert from 'node:assert/strict';

      export async function verify(buildApp, inject) {
        const app = buildApp();
        const post = (body) => inject(app, { method: 'POST', url: '/tasks', body });

        const created = await post({ title: '  Write tests ' });
        assert.equal(created.status, 201);
        assert.equal(created.body.title, 'Write tests');
        assert.equal(created.body.done, false);
        assert.equal(typeof created.body.id, 'number');
        assert.equal(created.headers.location, '/tasks/' + created.body.id);

        const fetched = await inject(app, { url: '/tasks/' + created.body.id });
        assert.equal(fetched.status, 200);
        assert.deepEqual(fetched.body, created.body);

        const second = await post({ title: 'Ship it' });
        assert.equal(second.status, 201);
        assert.notEqual(second.body.id, created.body.id);
        const fetchedSecond = await inject(app, { url: '/tasks/' + second.body.id });
        assert.deepEqual(fetchedSecond.body, second.body);

        for (const body of [{}, { title: '   ' }, { title: 42 }, undefined]) {
          const bad = await post(body);
          assert.equal(bad.status, 400);
          assert.deepEqual(bad.body, { error: 'title is required' });
        }

        const list = await inject(app, { url: '/tasks' });
        assert.equal(list.status, 200);
        assert.deepEqual(list.body, [created.body, second.body]);

        const other = await inject(buildApp(), { url: '/tasks' });
        assert.deepEqual(other.body, []);
      }
    `,
    candidates: [
      ['accepts the reference app', createTaskApp(), true],
      ['accepts an app whose ids do not start at 1', createTaskApp({ altIds: true }), true],
      ['detects 200 instead of 201', createTaskApp({ status: 200 }), false],
      ['detects a missing Location header', createTaskApp({ noLocation: true }), false],
      ['detects a task that is never stored', createTaskApp({ noPersist: true }), false],
      ['detects a blank title being accepted', createTaskApp({ blankOk: true }), false],
      ['detects an untrimmed title', createTaskApp({ noTrim: true }), false],
      ['detects every task getting id 1', createTaskApp({ sameId: true }), false],
      ['detects an invalid task that is stored anyway', createTaskApp({ storeInvalid: true }), false],
      ['detects a numeric title being accepted', createTaskApp({ numericOk: true }), false],
      ['detects a crash (500) when there is no body', createTaskApp({ crashNoBody: true }), false],
      ['detects the wrong error body for a 400', createTaskApp({ badBody: true }), false],
      ['detects GET /tasks/:id always answering with the first task', createTaskApp({ getWrong: true }), false],
      ['detects data shared between apps', createTaskApp({ shared: true }), false],
    ],
    hints: [
      'After each POST, send a GET for the `Location` path and compare its body with the POST response body. Do it for two tasks.',
      'Create two tasks and compare their ids; send several invalid bodies (missing, blank, wrong type, no body at all).',
      'Finish with `GET /tasks` on this app (exactly the valid tasks) and on a second `buildApp()` (empty).',
    ],
    explanation: 'A create endpoint has two halves: the response and the state it leaves behind. Reading the task back through `GET` proves the second half without reaching into the app\'s internals, and the final list proves invalid requests stored nothing. The second `buildApp()` call catches module-level state, the kind of leak that makes suites order-dependent.',
    skills: ['testing', 'crud-validation'],
  }),
  stepsEx({
    slug: 'steps-request-through-app',
    title: 'Worked example: follow one request through the app',
    prompt: 'Trace an injected request through middleware, a route and the error handler.',
    steps: [
      {
        text: 'The app:\n\n~~~js\napp.use((req, res, next) => { req.startedAt = 5; next(); });\napp.get("/reports/:id", (req, res) => {\n  if (req.params.id !== "1") throw Object.assign(new Error("report not found"), { status: 404 });\n  res.json({ id: 1 });\n});\napp.use((err, req, res, next) => res.status(err.status ?? 500).json({ error: err.message }));\n~~~\n\nThe test sends `inject(app, { url: "/reports/2" })`. The first layer is ordinary middleware.',
        question: 'What does the first middleware do with this request?',
        options: ['Sets a field and calls next()', 'Sends the response', 'Skips itself because the URL does not match', 'Throws'],
        answer: 0,
      },
      {
        text: 'It has no path, so it runs for every request, sets `req.startedAt` and calls `next()`.\n\nThe route `/reports/:id` matches with `req.params.id === "2"`. The handler compares it with `"1"`.',
        question: 'What happens inside the route handler?',
        options: ['It responds 200', 'It calls next() with no argument and returns', 'It throws an error carrying status 404', 'Nothing; the promise never settles'],
        answer: 2,
      },
      {
        text: 'It throws. The framework catches the error and skips ahead to the next layer that takes **four** arguments: the error middleware. Ordinary layers in between would be skipped.',
        question: 'What does the test receive?',
        options: ['A rejected promise carrying the thrown error object', 'status 404, body { error: "report not found" }', 'status 500, body { error: "internal error" }', 'status 200 with an empty body'],
        answer: 1,
      },
      {
        text: '`inject` resolves with `{ status: 404, headers: { "content-type": "application/json" }, body: { error: "report not found" } }`. The promise resolves even for error statuses; HTTP errors are responses, not exceptions.\n\nOne injected request exercised the middleware, the router, the handler and the error handler together. A direct handler call would have ended with an uncaught throw.',
      },
    ],
    hints: ['Error middleware is recognised by its four parameters.'],
    explanation: 'This is what the in-process request buys over calling a handler directly: the pieces are tested in the order and combination production uses. It is also why the test asserts on the response and never needs `assert.throws`: the framework has already turned the throw into a response.',
    skills: ['http-semantics', 'error-contracts'],
  }),
]);

// ---------------------------------------------------------------- Lesson 2
const handlerPaths = lesson('handler-paths', 'Auth, Validation and Error Paths', `
## Most of an endpoint is not the happy path

Count the ways a protected "delete my note" endpoint can answer: no credentials, bad credentials, a note that does not exist, somebody else's note, and finally success. Four of the five are refusals, and each refusal has a second half that is easy to forget: **nothing changed**. A handler that answers 403 after deleting the note passes any test that only looks at the status.

A workable checklist per endpoint:

1. **Authentication**: no token, malformed token, unknown token.
2. **Validation**: missing body, wrong types, boundary values, several bad fields at once.
3. **Authorization**: a valid user acting on someone else's resource.
4. **Not found** and other state errors.
5. **Unexpected failure**: the handler throws; the client must get a clean 500 without internals.
6. **Success**: response *and* resulting state.

The status codes and the error-body shape come from the *HTTP & REST* and *API Design & Data Contracts* courses; here the job is proving an app follows them.

### Worked example

~~~js
test('a member cannot delete another member\\'s note', async () => {
  const app = buildApp();                                   // Ana owns note 1, Ben owns note 2
  const asAna = { authorization: 'Bearer tok-ana' };
  const asBen = { authorization: 'Bearer tok-ben' };

  const res = await inject(app, { method: 'DELETE', url: '/notes/2', headers: asAna });
  assert.equal(res.status, 403);
  assert.deepEqual(res.body, { error: 'forbidden' });

  const still = await inject(app, { url: '/notes/2', headers: asBen });
  assert.equal(still.status, 200);                          // the refusal changed nothing
});
~~~

Line by line: the two header objects make "who is asking" readable. The first request is the refusal; status and body are both exact. The second request is the part most suites skip: it asks, as the owner, whether the note survived. A handler that deletes first and checks ownership second fails here and nowhere else.

> **The real thing this maps to.** The same test in supertest is \`await request(app).delete('/notes/2').set('Authorization', 'Bearer tok-ana')\` followed by a second request. Test runners offer \`test.each\` / \`it.each\` for running one test body over a table of cases, which suits the refusal paths well.

### Common mistakes

- \`assert.ok(res.status >= 400)\`: any error passes, including the 404 you get from a typo in the URL.
- Testing a refusal without checking the data afterwards.
- Never testing the "handler throws" path, so the first production 500 leaks a stack trace or a connection string.
- One giant test for every path: the first failure hides the rest. Use one test (or one table row) per path.
`, [
  quiz({
    slug: 'quiz-refusal-second-half',
    title: 'The second half of a refusal',
    prompt: 'A test sends `DELETE /notes/2` as a user who does not own note 2 and asserts the status is 403. Which broken handler does that test still accept?',
    options: [
      'One that answers 200 for other people\'s notes',
      'One that deletes the note and then answers 403',
      'One that answers 401 when a valid token is sent',
      'One that answers 404 for every note',
    ],
    answer: 1,
    hints: ['The test looks at the response. What does it not look at?'],
    explanation: 'The response is correct, so a status-only test passes while the data is gone. A refusal test needs a follow-up read proving nothing changed. The other three handlers all produce a status other than 403 and are caught.',
    skills: ['authorization', 'test-design'],
  }),
  await ranQuiz({
    slug: 'quiz-unhandled-throw-status',
    title: 'A handler throws',
    prompt: 'In this module\'s mini framework, a route handler throws and the app has **no** error middleware. What does `await inject(app, { url: "/boom" })` give the test?',
    options: ['The promise rejects with the thrown error', 'A response with status 404', 'A response with status 500', 'A response with status 200 and no body'],
    answer: 2,
    run: async () => {
      const res = await runWith(APP, "const app = createApp(); app.get('/boom', () => { throw new Error('x'); }); return inject(app, { url: '/boom' });")();
      return `A response with status ${res.status}`;
    },
    hints: ['HTTP failures are responses.'],
    explanation: 'The framework catches the throw and, finding no error middleware, answers a plain 500 with `{ error: "internal error" }`. The test therefore asserts on `res.status`, and `assert.rejects` would be the wrong tool. Real frameworks do the same for an error a handler throws synchronously. A rejected promise from an async handler is a separate case: this mini framework forwards it to the error path, but not every framework version does (in Express 4 an async handler must pass its error to `next` itself), so test the async failure path of a real app explicitly.',
    skills: ['error-contracts'],
  }),
  testEx({
    slug: 'test-auth-me',
    title: 'Write the test: GET /me',
    reviewOf: ref(M, 'handler-paths', 'test-delete-note'),
    prelude: APP,
    call: 'mod.verify(candidate, inject)',
    signature: 'verify(buildApp, inject)',
    prompt: 'Candidate: `buildApp()` returns an app that knows two tokens: `tok-ana` is `{ id: 1, name: "Ana" }` and `tok-ben` is `{ id: 2, name: "Ben" }`.\n\nContract for `GET /me`:\n\n- with the header `Authorization: Bearer <known token>` it answers 200 with that user\'s `{ id, name }`;\n- with no header, an unknown token, or a scheme other than `Bearer` (for example `Basic tok-ana`), it answers **401** with `{ error: "unauthenticated" }` and a `WWW-Authenticate: Bearer` response header.\n\nExport `verify(buildApp, inject)`.',
    note: APP_NOTE,
    solution: code`
      import assert from 'node:assert/strict';

      export async function verify(buildApp, inject) {
        const app = buildApp();
        const me = (authorization) => inject(app, { url: '/me', headers: authorization === undefined ? {} : { authorization } });

        const ana = await me('Bearer tok-ana');
        assert.equal(ana.status, 200);
        assert.deepEqual(ana.body, { id: 1, name: 'Ana' });

        const ben = await me('Bearer tok-ben');
        assert.equal(ben.status, 200);
        assert.deepEqual(ben.body, { id: 2, name: 'Ben' });

        for (const header of [undefined, 'Bearer nope', 'Basic tok-ana', 'tok-ana']) {
          const res = await me(header);
          assert.equal(res.status, 401);
          assert.deepEqual(res.body, { error: 'unauthenticated' });
          assert.equal(res.headers['www-authenticate'], 'Bearer');
        }
      }
    `,
    candidates: [
      ['accepts the reference app', meApp(), true],
      ['accepts an app that also sends Cache-Control', meApp({ alt: true }), true],
      ['detects a route with no authentication at all', meApp({ open: true }), false],
      ['detects any token being accepted', meApp({ anyToken: true }), false],
      ['detects every valid token mapping to Ana', meApp({ alwaysAna: true }), false],
      ['detects a missing WWW-Authenticate header', meApp({ noChallenge: true }), false],
      ['detects 403 where 401 is required', meApp({ status: 403 }), false],
      ['detects a scheme that is not checked', meApp({ anyScheme: true }), false],
    ],
    hints: [
      'Log in as both users: one success case cannot tell "the right user" from "always Ana".',
      'Loop over the refusals: no header, an unknown token, and a known token under the wrong scheme.',
      'For each refusal assert status, body and the `www-authenticate` header (lowercase name).',
    ],
    explanation: 'Authentication has one way to succeed and several ways to fail, and each failure shape has a matching bug: no check, a check that accepts anything, a check that ignores the scheme. Two successful identities catch the hard-coded user. 401 means "I do not know who you are" and carries a challenge header; 403 is for a known user who is not allowed, which the next exercise tests.',
    skills: ['testing', 'authentication'],
  }),
  fillEx({
    slug: 'fill-401-assertions',
    title: 'Assert an unauthenticated response',
    prompt: 'Complete the assertions for a request sent without credentials.',
    template: code`
      const res = await inject(app, { url: '/me' });
      assert.equal(res.status, ___);
      assert.equal(res.headers['___'], 'Bearer');
      assert.deepEqual(res.___, { error: 'unauthenticated' });
    `,
    blanks: ['401', ['www-authenticate'], 'body'],
    hints: ['Response header names are lowercase.'],
    explanation: '401 says the request lacks valid credentials, and the `WWW-Authenticate` header tells the client which scheme to use. Asserting all three parts (status, header, body) fixes the error contract clients depend on.',
    skills: ['http-semantics'],
  }),
  ...handlerPathsExtras,
  testEx({
    slug: 'test-delete-note',
    title: 'Challenge: write the tests for DELETE /notes/:id',
    difficulty: 3,
    prelude: APP,
    call: 'mod.verify(candidate, inject)',
    signature: 'verify(buildApp, inject)',
    prompt: 'Candidate: `buildApp()` returns a fresh app. Tokens: `tok-ana` is user 1, `tok-ben` is user 2. It starts with note 1 (owned by Ana) and note 2 (owned by Ben).\n\n`GET /notes/:id` (given, and correct in every candidate) answers 200 with the note for its owner, 403 for another user, 404 when the note does not exist, 401 without a valid Bearer token.\n\nContract for `DELETE /notes/:id`:\n\n- without a valid Bearer token: 401, and nothing is deleted;\n- unknown note: 404 with `{ error: "note not found" }`;\n- a note owned by someone else: 403 with `{ error: "forbidden" }`, and the note still exists;\n- the owner: **204** with no body (`undefined`), and the note is gone afterwards.\n\nExport `verify(buildApp, inject)`. Every refusal needs its "nothing changed" check.',
    note: APP_NOTE,
    solution: code`
      import assert from 'node:assert/strict';

      export async function verify(buildApp, inject) {
        const app = buildApp();
        const asAna = { authorization: 'Bearer tok-ana' };
        const asBen = { authorization: 'Bearer tok-ben' };
        const del = (id, headers = {}) => inject(app, { method: 'DELETE', url: '/notes/' + id, headers });
        const get = (id, headers) => inject(app, { url: '/notes/' + id, headers });

        const anonymous = await del(1);
        assert.equal(anonymous.status, 401);
        assert.equal((await get(1, asAna)).status, 200);

        const missing = await del(999, asAna);
        assert.equal(missing.status, 404);
        assert.deepEqual(missing.body, { error: 'note not found' });

        const forbidden = await del(2, asAna);
        assert.equal(forbidden.status, 403);
        assert.deepEqual(forbidden.body, { error: 'forbidden' });
        assert.equal((await get(2, asBen)).status, 200);

        const ok = await del(1, asAna);
        assert.equal(ok.status, 204);
        assert.equal(ok.body, undefined);
        assert.equal((await get(1, asAna)).status, 404);
        assert.equal((await get(2, asBen)).status, 200);
      }
    `,
    candidates: [
      ['accepts the reference app', notesApp(), true],
      ['accepts an app with a different 401 message', notesApp({ alt: true }), true],
      ['detects a delete with no ownership check', notesApp({ noOwnerCheck: true }), false],
      ['detects a note deleted before the 403 is sent', notesApp({ deleteFirst: true }), false],
      ['detects a 204 that deletes nothing', notesApp({ noDelete: true }), false],
      ['detects 200 with a body instead of 204', notesApp({ okBody: true }), false],
      ['detects a delete that is allowed when no token is sent', notesApp({ anonAsOwner: true }), false],
      ['detects an unknown note answered with 204', notesApp({ missing204: true }), false],
      ['detects the wrong error body for an unknown note', notesApp({ missingBody: true }), false],
      ['detects a delete that needs no token', notesApp({ openDelete: true }), false],
    ],
    hints: [
      'Write two small helpers, `del(id, headers)` and `get(id, headers)`, so each path is two lines.',
      'After the 403, read note 2 as Ben and expect 200. After the 401, read note 1 as Ana.',
      'After the successful delete, read the note again as its owner and expect 404; assert `body` is `undefined` for the 204.',
    ],
    explanation: 'The handler that deletes before it checks ownership returns exactly the right response, so only the follow-up read catches it. The same follow-up after the success case catches the opposite bug, a 204 that deleted nothing. Refusals and successes both get a state check: authorization tests are about data as much as status codes.',
    skills: ['testing', 'authorization'],
  }),
  spotEx({
    slug: 'spot-wrong-url-passes',
    title: 'Green for the wrong reason',
    prompt: 'The route is `POST /tasks`. Someone deletes the title validation from the handler, and this test stays green. Click the line that sends the request somewhere the validation never ran.',
    code: code`
      test('rejects a task without a title', async () => {
        const app = buildApp();
        const res = await inject(app, { method: 'POST', url: '/task', body: {} });
        assert.ok(res.status >= 400);
        assert.ok(res.body.error);
      });
    `,
    bugLines: [3],
    hints: ['Which status does a request get when no route matches?'],
    explanation: 'Line 3 posts to `/task`, which matches no route, so the framework answers 404 with an `error` field and both loose assertions pass. The test never reached the handler. Fixing the URL is the change; writing `assert.equal(res.status, 400)` and comparing the exact body would have exposed the typo on the first run.',
    skills: ['debugging', 'testing'],
  }),
  quiz({
    slug: 'quiz-exact-status',
    title: 'How exact should a status assertion be?',
    prompt: 'A validation test asserts `res.status >= 400 && res.status < 500`. Which regression does that assertion fail to notice?',
    options: [
      'The handler starts answering 500',
      'The handler starts answering 201 for invalid input',
      'A 401 is sent before validation ever runs',
      'The handler stops responding',
    ],
    answer: 2,
    hints: ['Which of these statuses is still inside the accepted range?'],
    explanation: 'A 401 from a newly added auth middleware is "some 4xx", so the test keeps passing while it no longer exercises validation at all. An exact status plus the exact error body pins the test to the path it is named after.',
    skills: ['http-semantics', 'test-design'],
  }),
  testEx({
    slug: 'test-signup-validation',
    title: 'Write the test: signup validation',
    prelude: APP,
    call: 'mod.verify(candidate, inject)',
    signature: 'verify(buildApp, inject)',
    prompt: 'Candidate: `buildApp()` returns a fresh app with `POST /signup`, body `{ email, password }`.\n\nContract:\n\n- `email` must be a string containing `@` (after trimming); `password` must be a string of **at least 8** characters.\n- Valid input answers 201 with `{ id, email }`, where the email is trimmed and lowercased. The response must **not** contain the password.\n- Invalid input answers 400 with `{ error: "validation failed", fields }`, where `fields` has one entry per invalid field: `email: "must be a valid email"` and/or `password: "must be at least 8 characters"`. All invalid fields are reported together.\n- A request with no body at all is invalid input (both fields), not a server error.\n\nExport `verify(buildApp, inject)`.',
    note: APP_NOTE,
    solution: code`
      import assert from 'node:assert/strict';

      export async function verify(buildApp, inject) {
        const app = buildApp();
        const signup = (body) => inject(app, { method: 'POST', url: '/signup', body });
        const EMAIL = 'must be a valid email';
        const PASSWORD = 'must be at least 8 characters';

        const ok = await signup({ email: '  Kai@Example.test ', password: '12345678' });
        assert.equal(ok.status, 201);
        assert.deepEqual(Object.keys(ok.body).sort(), ['email', 'id']);
        assert.equal(ok.body.email, 'kai@example.test');

        const short = await signup({ email: 'kai@example.test', password: '1234567' });
        assert.equal(short.status, 400);
        assert.deepEqual(short.body, { error: 'validation failed', fields: { password: PASSWORD } });

        const both = await signup({ email: 'nope', password: 'x' });
        assert.equal(both.status, 400);
        assert.deepEqual(both.body, { error: 'validation failed', fields: { email: EMAIL, password: PASSWORD } });

        const empty = await signup(undefined);
        assert.equal(empty.status, 400);
        assert.deepEqual(empty.body, { error: 'validation failed', fields: { email: EMAIL, password: PASSWORD } });
      }
    `,
    candidates: [
      ['accepts the reference app', signupApp(), true],
      ['accepts an app whose ids start at 1000', signupApp({ alt: true }), true],
      ['detects validation that stops at the first bad field', signupApp({ firstOnly: true }), false],
      ['detects a 7-character password being accepted', signupApp({ min: 7 }), false],
      ['detects a crash (500) when there is no body', signupApp({ crash: true }), false],
      ['detects the password echoed in the response', signupApp({ leak: true }), false],
      ['detects 422 where the contract says 400', signupApp({ badStatus: 422 }), false],
    ],
    hints: [
      'Test the password boundary from both sides: 8 characters is accepted, 7 is rejected.',
      'Send one request where both fields are bad and compare the whole `fields` object.',
      'Send a request with no `body` option, and check the keys of the 201 body, not just the email.',
    ],
    explanation: 'The boundary pair (7 and 8 characters) is the technique from *Testing & Code Quality* applied through HTTP. Comparing the whole `fields` object catches a validator that stops at the first error, and listing the keys of the success body catches a leaked password, which no positive assertion about `email` would notice. The no-body request covers the input most handlers forget.',
    skills: ['testing', 'crud-validation'],
  }),
  parsonsEx({
    slug: 'parsons-refusal-table',
    title: 'A table of refusals',
    prompt: 'Arrange the lines into a table-driven test that checks every unauthenticated variant.',
    lines: [
      "const refusals = [undefined, 'Bearer nope', 'Basic tok-ana'];",
      'for (const authorization of refusals) {',
      '  const headers = authorization ? { authorization } : {};',
      "  const res = await inject(app, { url: '/me', headers });",
      '  assert.equal(res.status, 401);',
      '}',
    ],
    hints: ['The headers object is built from the loop variable, then used by the request.'],
    explanation: 'One loop body, one row per way of being unauthenticated. Adding a new variant is a one-word change, which is why refusal paths suit tables. In a real runner this would be `test.each(refusals)` so each row reports separately.',
    skills: ['testing'],
  }),
  codeEx({
    slug: 'run-cases',
    title: 'Run a table of request cases',
    prompt: 'Export `async runCases(app, inject, cases)`. Each case is `{ name, request, status, body }` where `request` is passed to `inject(app, request)` as is, `status` is the expected status, and `body` (optional) is the expected body.\n\nRun the cases **one after another, in order** (later cases may depend on what earlier ones created). Return an array of failure strings, in case order, empty when all pass:\n\n- wrong status: `NAME: expected status S, got G`\n- right status but a `body` was given and is not deep-equal: `NAME: body differs`\n\nA case reports at most one failure. Keep going after a failure.',
    starter: "import assert from 'node:assert/strict';\n\nexport async function runCases(app, inject, cases) {\n  // your code here\n}\n",
    solution: code`
      import assert from 'node:assert/strict';

      export async function runCases(app, inject, cases) {
        const failures = [];
        for (const c of cases) {
          const res = await inject(app, c.request);
          if (res.status !== c.status) {
            failures.push(c.name + ': expected status ' + c.status + ', got ' + res.status);
          } else if ('body' in c) {
            try {
              assert.deepStrictEqual(res.body, c.body);
            } catch {
              failures.push(c.name + ': body differs');
            }
          }
        }
        return failures;
      }
    `,
    tests: [
      t('all passing cases give no failures', has('runCases') + APP + SMALL_APP + "assert.deepEqual(await mod.runCases(app, inject, [{ name: 'a', request: { url: '/a' }, status: 200, body: { a: 1 } }, { name: 'missing', request: { url: '/nope' }, status: 404 }]), []);"),
      t('reports a wrong status', APP + SMALL_APP + "assert.deepEqual(await mod.runCases(app, inject, [{ name: 'a is created', request: { url: '/a' }, status: 201 }]), ['a is created: expected status 201, got 200']);"),
      t('reports a differing body only when the status is right', APP + SMALL_APP + "assert.deepEqual(await mod.runCases(app, inject, [{ name: 'body', request: { url: '/a' }, status: 200, body: { a: 2 } }, { name: 'both', request: { url: '/a' }, status: 500, body: { a: 2 } }]), ['body: body differs', 'both: expected status 500, got 200']);"),
      t('cases run in order against shared state', APP + SMALL_APP + "assert.deepEqual(await mod.runCases(app, inject, [{ name: 'empty', request: { url: '/count' }, status: 200, body: { n: 0 } }, { name: 'first', request: { method: 'POST', url: '/b', body: { x: 1 } }, status: 201, body: { n: 1 } }, { name: 'second', request: { method: 'POST', url: '/b', body: { x: 2 } }, status: 201, body: { n: 2 } }, { name: 'count', request: { url: '/count' }, status: 200, body: { n: 2 } }]), []);"),
      t('continues after a failure and keeps case order', APP + SMALL_APP + "assert.deepEqual(await mod.runCases(app, inject, [{ name: 'one', request: { url: '/a' }, status: 404 }, { name: 'two', request: { url: '/a' }, status: 200 }, { name: 'three', request: { url: '/nope' }, status: 200 }]), ['one: expected status 404, got 200', 'three: expected status 200, got 404']);"),
      t('an expected body of undefined is still compared', APP + SMALL_APP + "assert.deepEqual(await mod.runCases(app, inject, [{ name: 'no body', request: { url: '/a' }, status: 200, body: undefined }]), ['no body: body differs']);"),
      t('key order in a body does not matter', APP + SMALL_APP + "assert.deepEqual(await mod.runCases(app, inject, [{ name: 'pair', request: { url: '/pair' }, status: 200, body: { y: 2, x: 1 } }, { name: 'not the pair', request: { url: '/pair' }, status: 200, body: { x: 1, y: 3 } }]), ['not the pair: body differs']);"),
      t('requests are awaited one at a time', "const order = []; const slowInject = async (app, request) => { order.push('start ' + request.url); await null; await null; order.push('end ' + request.url); return { status: 200, headers: {}, body: null }; }; await mod.runCases({}, slowInject, [{ name: 'a', request: { url: '/1' }, status: 200 }, { name: 'b', request: { url: '/2' }, status: 200 }]); assert.deepEqual(order, ['start /1', 'end /1', 'start /2', 'end /2']);"),
    ],
    hints: ['Use `for (const c of cases)` with `await` inside; `Promise.all` or `map` would start every request at once.', 'Check the status first and only compare bodies when the status matched.', 'Use `"body" in c` to tell "no body expected" from "expected body is undefined".'],
    explanation: 'A case table keeps each path to one readable row and makes gaps obvious. Running the rows sequentially matters for stateful apps: create-then-read only works in order. Collecting all failures (not stopping at the first) is what a test runner\'s `each` gives you for free.',
    skills: ['async-control-flow', 'testing'],
  }),
  testEx({
    slug: 'test-error-middleware',
    title: 'Write the test: the error handler',
    prelude: APP,
    call: 'mod.verify(candidate, inject)',
    signature: 'verify(buildApp, inject)',
    prompt: 'Candidate: `buildApp()` returns an app with an error middleware and three routes that exist to exercise it:\n\n- `GET /reports/1` answers 200 with `{ id: 1, title: "Q1" }`; any other id **throws** an error with `status: 404` and message `report not found`;\n- `GET /boom` throws an unexpected error whose message contains internal details;\n- `GET /slow-boom` is async and **rejects** with an unexpected error after an `await`.\n\nContract of the error middleware:\n\n- an error with an integer `status` from 400 to 499 answers that status with `{ error: <its message> }`;\n- any other error answers **500** with exactly `{ error: "internal error" }`. Internal messages never reach the client. This holds for thrown and for rejected errors.\n\nExport `verify(buildApp, inject)`.',
    note: APP_NOTE,
    solution: code`
      import assert from 'node:assert/strict';

      export async function verify(buildApp, inject) {
        const app = buildApp();

        const ok = await inject(app, { url: '/reports/1' });
        assert.equal(ok.status, 200);
        assert.deepEqual(ok.body, { id: 1, title: 'Q1' });

        const missing = await inject(app, { url: '/reports/2' });
        assert.equal(missing.status, 404);
        assert.deepEqual(missing.body, { error: 'report not found' });

        for (const url of ['/boom', '/slow-boom']) {
          const res = await inject(app, { url });
          assert.equal(res.status, 500);
          assert.deepEqual(res.body, { error: 'internal error' });
        }
      }
    `,
    candidates: [
      ['accepts the reference app', errorsApp(), true],
      ['accepts an app that adds a security header to errors', errorsApp({ alt: true }), true],
      ['detects internal messages leaking in 500 responses', errorsApp({ leak: true }), false],
      ['detects client errors flattened to 500', errorsApp({ ignoreStatus: true }), false],
      ['detects errors answered with status 200', errorsApp({ always200: true }), false],
      ['detects a leak on the async path only', errorsApp({ asyncLeak: true }), false],
      ['detects a 404 that hides its message', errorsApp({ genericClient: true }), false],
    ],
    hints: [
      'There are three error sources: a thrown client error, a thrown unexpected error, and a rejected promise. Request all three.',
      'For the 500s compare the whole body with `{ error: "internal error" }`; that is what proves nothing leaked.',
      'Include the 200 path, so a suite that fails everything cannot pass.',
    ],
    explanation: 'The error handler is the code that runs on your worst day, and it is rarely executed in development. Requesting a route that throws on purpose is the only way to see what clients would receive. Exact body comparison on the 500 is a security check as much as a correctness check: the mutant that leaks `err.message` would hand out hostnames.',
    skills: ['testing', 'error-contracts'],
  }),
  flashcard({
    slug: 'card-what-inject-misses',
    front: 'Name three things an in-process (injected) request test cannot tell you.',
    back: 'Anything that lives on a real connection or in a real client: TLS and certificates, reverse-proxy / load-balancer behaviour (timeouts, body-size limits, header rewriting), and what a **browser** does with the response (CORS enforcement, cookies\' `Secure`/`SameSite` handling). Those need a deployed environment or an end-to-end test.',
    explanation: 'Knowing the blind spots of a test level is what lets you choose a different level for those risks instead of assuming they are covered.',
    skills: ['test-design'],
  }),
  stepsEx({
    slug: 'steps-enumerate-paths',
    title: 'Worked example: list the paths before writing tests',
    prompt: 'Plan the test cases for `PATCH /notes/:id` (owner may change `text`, 1 to 500 characters).',
    steps: [
      {
        text: 'Start from the outside in. Before the handler runs, the auth middleware decides whether there is a user.',
        question: 'Which response do the unauthenticated cases expect?',
        options: ['400', '401', '403', '404'],
        answer: 1,
      },
      {
        text: '**401** for no token and for an unknown token (two rows).\n\nNext, validation of the body. The rule is "text: a string of 1 to 500 characters".',
        question: 'Which body lengths are the most valuable test inputs?',
        options: ['10 and 100', '0, 1, 500 and 501', '250 only', '2, 250, 499 and 502'],
        answer: 1,
      },
      {
        text: 'The boundaries: **0** and **501** must be rejected with 400, **1** and **500** accepted. Add "text is a number" and "no body" (two more 400 rows).\n\nThen the resource checks: the note may not exist, or may belong to someone else.',
        question: 'After the 403 case, what else must the test do?',
        options: ['Nothing more', 'Send the same request again and compare', 'Read the note back as its owner', 'Restart the app'],
        answer: 2,
      },
      {
        text: 'Read it back as the owner: a refusal must leave the data alone. The same read-back after the **200** success case proves the new text was stored.\n\nThe plan: 2 auth rows, 4 boundary rows, 2 malformed rows, not-found, forbidden + unchanged, success + changed. Eleven small cases, each named after one path.',
      },
    ],
    hints: ['Walk the request in the order the server handles it: who are you, is the input valid, may you, does it exist, do it.'],
    explanation: 'Enumerating paths in the order the server evaluates them gives a checklist that is hard to get from staring at the handler. Most rows are refusals, and that is normal. The boundary rows reuse the boundary-value technique from *Testing & Code Quality*.',
    skills: ['test-design'],
  }),
]);

export default module_(M, 'HTTP Handler Tests', [injectRequests, handlerPaths]);
